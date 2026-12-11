import { describe, it, expect } from "vitest";
import {
	normalizePlan, planHasContent, routeWaypoints, syncWaypointsFromRoute, offRouteIds, waypointStates,
	planWithRowField, planWithRow, planWithoutRow, planWithRowMoved, planWithChallenge,
} from "../../module/dialogs/expedition-plan.js";
import { mergeLogs } from "../../module/utils/expedition-log-core.js";
import {
	FATE_TABLES, tableCoverage, fateTableFromPlan, seedRowsFromBook, tableIsRollable, tableCopy,
} from "../../module/data/fate-tables.js";
import { escHtml } from "../../module/utils/strings.js";

// Plan an Expedition's stored prep (module/dialogs/expedition-plan.js). The plan lives on the trip in
// the expedition log, so every list row carries an id (mergeLogs merges id-bearing lists row by row)
// and nothing but a row's own remove button deletes one.

const leg = (fromName, toName, time = "2 days") => ({ fromName, toName, time });
const TWO_LEGS = { legs: [leg("Stonetop", "Marshedge"), leg("Marshedge", "Lygos", "10 days")] };
const counter = () => { let n = 0; return () => `id${++n}`; };

describe("normalizePlan", () => {
	it("gives four empty fields for nothing at all", () => {
		expect(normalizePlan(undefined)).toEqual({ why: "", waypoints: [], encounters: [], fateTables: [] });
		expect(normalizePlan("junk")).toEqual({ why: "", waypoints: [], encounters: [], fateTables: [] });
	});

	it("survives a non-array list, a null row and a row with no id, with a stable stand-in id", () => {
		const raw = { waypoints: [null, { name: "Marshedge" }], encounters: "nope", fateTables: [{ use: "bogus", die: 7, rows: [{ text: "x", span: 99 }, null] }] };
		const a = normalizePlan(raw), b = normalizePlan(raw);
		expect(a.encounters).toEqual([]);
		expect(a.waypoints.map(w => w.id)).toEqual(["plan-wp-0", "plan-wp-1"]);
		expect(b.waypoints.map(w => w.id)).toEqual(a.waypoints.map(w => w.id));
		expect(a.waypoints[0]).toMatchObject({ kind: "poi", name: "", challengeIds: [], done: false, routeKey: "" });
		// A die no table can name is a d6; a span is clamped to the largest die (a d20), not the
		// table's own, so trying a d12 and going back to a d6 keeps what was written.
		expect(a.fateTables[0]).toMatchObject({ id: "plan-table-0", use: "other", die: 6, rollTable: "", rows: [{ text: "x", span: 20 }, { text: "", span: 1 }] });
	});

	it("keeps text as typed and kind 'leg' only for that exact string", () => {
		const p = normalizePlan({ waypoints: [{ id: "a", kind: "Leg", name: "  padded  ", challengeIds: ["c1", 3, ""] }] });
		expect(p.waypoints[0]).toMatchObject({ kind: "poi", name: "  padded  ", challengeIds: ["c1"] });
	});
});

describe("planHasContent", () => {
	it("is false for blanks and true for any written word", () => {
		expect(planHasContent(undefined)).toBe(false);
		expect(planHasContent({ why: "  ", waypoints: [{ id: "a" }], encounters: [{ id: "e" }] })).toBe(false);
		expect(planHasContent({ why: "The Hillfolk" })).toBe(true);
		expect(planHasContent({ encounters: [{ id: "e", title: "Crinwin" }] })).toBe(true);
		expect(planHasContent({ fateTables: [{ id: "t", rows: [{ text: "rain" }] }] })).toBe(true);
	});
});

describe("routeWaypoints", () => {
	it("gives poi, leg, poi, leg, poi with the documented keys", () => {
		expect(routeWaypoints(TWO_LEGS)).toEqual([
			{ kind: "poi", routeKey: "poi:Stonetop", name: "Stonetop", time: "" },
			{ kind: "leg", routeKey: "leg:Stonetop>Marshedge", name: "Stonetop to Marshedge", time: "2 days" },
			{ kind: "poi", routeKey: "poi:Marshedge", name: "Marshedge", time: "" },
			{ kind: "leg", routeKey: "leg:Marshedge>Lygos", name: "Marshedge to Lygos", time: "10 days" },
			{ kind: "poi", routeKey: "poi:Lygos", name: "Lygos", time: "" },
		]);
	});

	it("gives nothing for no route or a legless one", () => {
		expect(routeWaypoints(null)).toEqual([]);
		expect(routeWaypoints({ legs: [] })).toEqual([]);
	});
});

describe("syncWaypointsFromRoute", () => {
	it("fills an empty list in route order", () => {
		const rows = syncWaypointsFromRoute([], TWO_LEGS, counter());
		expect(rows.map(r => r.routeKey)).toEqual(routeWaypoints(TWO_LEGS).map(r => r.routeKey));
		expect(rows.map(r => r.id)).toEqual(["id1", "id2", "id3", "id4", "id5"]);
	});

	it("keeps typed text on a second run and adds nothing", () => {
		const first = syncWaypointsFromRoute([], TWO_LEGS, counter());
		first[2] = { ...first[2], description: "Reeds and stilts", name: "Marshedge, the stilt town" };
		const again = syncWaypointsFromRoute(first, TWO_LEGS, counter());
		expect(again).toHaveLength(5);
		expect(again[2]).toMatchObject({ description: "Reeds and stilts", name: "Marshedge, the stilt town" });
	});

	it("inserts a new middle stop between its neighbours and never removes a row the route dropped", () => {
		const first = syncWaypointsFromRoute([], TWO_LEGS, counter());
		const viaFoothills = { legs: [leg("Stonetop", "the Foothills"), leg("the Foothills", "Marshedge"), leg("Marshedge", "Lygos")] };
		const rows = syncWaypointsFromRoute(first, viaFoothills, counter());
		expect(rows.map(r => r.routeKey)).toEqual([
			"poi:Stonetop", "leg:Stonetop>the Foothills", "poi:the Foothills", "leg:the Foothills>Marshedge",
			"leg:Stonetop>Marshedge", "poi:Marshedge", "leg:Marshedge>Lygos", "poi:Lygos",
		]);
	});

	it("leaves a hand-added row where it was", () => {
		const first = syncWaypointsFromRoute([], TWO_LEGS, counter());
		const withOwn = [...first.slice(0, 3), { id: "own", name: "The ford", routeKey: "" }, ...first.slice(3)];
		const rows = syncWaypointsFromRoute(withOwn, TWO_LEGS, counter());
		expect(rows.map(r => r.id)).toEqual(withOwn.map(r => r.id));
	});

	it("gives a present row the route's time only when its own is blank", () => {
		const rows = syncWaypointsFromRoute([
			{ id: "a", kind: "leg", routeKey: "leg:Stonetop>Marshedge", time: "" },
			{ id: "b", kind: "leg", routeKey: "leg:Marshedge>Lygos", time: "a fortnight" },
		], TWO_LEGS, counter());
		expect(rows.find(r => r.id === "a").time).toBe("2 days");
		expect(rows.find(r => r.id === "b").time).toBe("a fortnight");
	});
});

describe("offRouteIds", () => {
	it("names only rows with a key the route lacks", () => {
		const rows = [
			{ id: "on", routeKey: "poi:Marshedge" },
			{ id: "gone", routeKey: "poi:the Foothills" },
			{ id: "own", routeKey: "" },
		];
		expect([...offRouteIds(rows, TWO_LEGS)]).toEqual(["gone"]);
		expect(offRouteIds(rows, null).size).toBe(0);
	});
});

describe("waypointStates", () => {
	const rows = syncWaypointsFromRoute([{ id: "own", name: "The ford" }], TWO_LEGS, counter());
	const states = reached => Object.fromEntries([...waypointStates(rows, TWO_LEGS, reached)].map(([id, s]) => [rows.find(r => r.id === id).routeKey || id, s]));

	it("at the start: origin, first leg and its place are next", () => {
		expect(states(0)).toEqual({
			"poi:Stonetop": "next", "leg:Stonetop>Marshedge": "next", "poi:Marshedge": "next",
			"leg:Marshedge>Lygos": "ahead", "poi:Lygos": "ahead", own: "",
		});
	});

	it("one leg along", () => {
		expect(states(1)).toEqual({
			"poi:Stonetop": "walked", "leg:Stonetop>Marshedge": "walked", "poi:Marshedge": "walked",
			"leg:Marshedge>Lygos": "next", "poi:Lygos": "next", own: "",
		});
	});

	it("arrived", () => {
		const s = states(2);
		expect(Object.values(s).filter(v => v === "walked")).toHaveLength(5);
		expect(s.own).toBe("");
	});

	it("set out but no leg travelled: the origin is behind them", () => {
		const s = waypointStates(rows, TWO_LEGS, 0, { setOut: true });
		expect(s.get(rows.find(r => r.routeKey === "poi:Stonetop").id)).toBe("walked");
	});
});

describe("tableCoverage", () => {
	it("counts faces of written rows only", () => {
		expect(tableCoverage({ rows: [{ text: "a", span: 2 }, { text: "", span: 3 }, { text: "b", span: 2 }] })).toEqual({ faces: 4, die: 6, short: true, over: false });
		expect(tableCoverage({ rows: [{ text: "a", span: 4 }, { text: "b", span: 4 }] })).toEqual({ faces: 8, die: 6, short: false, over: true });
		expect(tableCoverage({ rows: [] })).toEqual({ faces: 0, die: 6, short: false, over: false });
	});

	it("measures against the table's own die", () => {
		expect(tableCoverage({ die: 12, rows: [{ text: "a", span: 4 }, { text: "b", span: 4 }] })).toMatchObject({ faces: 8, short: true, over: false });
		expect(tableCoverage({ die: 12, rows: [{ text: "a", span: 12 }] })).toMatchObject({ short: false, over: false });
	});
});

describe("fateTableFromPlan", () => {
	const faces = t => t.rows.map(r => r.faces);

	it("spans 3+2+1 give faces 1-3, 4-5, 6", () => {
		const t = fateTableFromPlan({ id: "t", rows: [{ text: "a", span: 3 }, { text: "b", span: 2 }, { text: "c", span: 1 }] });
		expect(faces(t)).toEqual([[1, 2, 3], [4, 5], [6]]);
		expect(t.key).toBe("plan:t");
	});

	it("stretches the last row of a table covering four faces to 6", () => {
		const t = fateTableFromPlan({ rows: [{ text: "a", span: 2 }, { text: "b", span: 2 }] });
		expect(faces(t)).toEqual([[1, 2], [3, 4, 5, 6]]);
	});

	it("drops a seventh face", () => {
		const t = fateTableFromPlan({ rows: [{ text: "a", span: 3 }, { text: "b", span: 3 }, { text: "c", span: 1 }] });
		expect(faces(t)).toEqual([[1, 2, 3], [4, 5, 6]]);
	});

	it("gives null for an all-blank table", () => {
		expect(fateTableFromPlan({ rows: [{ text: " " }] })).toBeNull();
		expect(fateTableFromPlan(undefined)).toBeNull();
	});

	it("escapes a row's text and the title", () => {
		const t = fateTableFromPlan({ title: "<b>Mine</b>", rows: [{ text: "<b>x</b>", span: 6 }] }, { escape: escHtml });
		expect(t.title).toBe("&lt;b&gt;Mine&lt;/b&gt;");
		expect(t.rows[0].text).toBe("&lt;b&gt;x&lt;/b&gt;");
		expect(fateTableFromPlan({ rows: [{ text: "x" }] }, { escape: escHtml, fallbackTitle: "A perilous leg" }).title).toBe("A perilous leg");
	});

	it("takes each row's tone from its first face, reproducing the book's tables", () => {
		for (const use of ["perilous", "camp"]) {
			const t = fateTableFromPlan({ rows: seedRowsFromBook(FATE_TABLES[use]) });
			expect(t.rows.map(r => r.tone)).toEqual(FATE_TABLES[use].rows.map(r => r.tone));
			expect(faces(t)).toEqual(FATE_TABLES[use].rows.map(r => r.faces));
		}
	});

	// A supplement's wider table is rolled on the die it names, not squeezed onto a d6.
	it("rolls a d12 table on a d12: faces to 12, the formula said, tones in thirds", () => {
		const t = fateTableFromPlan({ die: 12, rows: [{ text: "a", span: 4 }, { text: "b", span: 4 }, { text: "c", span: 2 }] });
		expect(t.formula).toBe("1d12");
		expect(faces(t)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
		expect(t.rows.map(r => r.tone)).toEqual(["bad", "mixed", "good"]);
	});

	it("keeps a d6 table's formula the book's", () => {
		expect(fateTableFromPlan({ rows: [{ text: "a", span: 6 }] }).formula).toBe("1d6");
	});

	it("drops the faces a smaller die never reaches, without forgetting the spans", () => {
		const table = { die: 4, rows: [{ text: "a", span: 3 }, { text: "b", span: 3 }] };
		expect(faces(fateTableFromPlan(table))).toEqual([[1, 2, 3], [4]]);
		expect(normalizePlan({ fateTables: [table] }).fateTables[0].rows.map(r => r.span)).toEqual([3, 3]);
	});
});

// Which table a step rolls is decided by resolvedTableFor (tests/utils/fate-table-sources.test.js).
describe("tableIsRollable", () => {
	it("needs a written row or a linked Roll Table", () => {
		expect(tableIsRollable({ rows: [{ text: " " }] })).toBe(false);
		expect(tableIsRollable({ rows: [{ text: "x" }] })).toBe(true);
		expect(tableIsRollable({ rows: [], rollTable: "RollTable.x" })).toBe(true);
	});
});

describe("tableCopy", () => {
	it("copies everything but the id", () => {
		const copy = tableCopy({ id: "w1", use: "camp", title: "T", die: 12, rollTable: "RollTable.x", rows: [{ text: "a", span: 2 }] });
		expect(copy).toEqual({ use: "camp", title: "T", die: 12, rollTable: "RollTable.x", rows: [{ text: "a", span: 2 }] });
	});
});

describe("list operations", () => {
	const plan = { waypoints: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] };

	it("sets one field of one row", () => {
		const p = planWithRowField(plan, "waypoints", "b", "notes", "wolves");
		expect(p.waypoints.map(w => w.notes)).toEqual(["", "wolves", ""]);
		expect(planWithRowField(plan, "waypoints", "b", "id", "z").waypoints[1].id).toBe("b");
		expect(planWithRowField(plan, "bogus", "b", "notes", "x")).toEqual(normalizePlan(plan));
	});

	it("adds, removes and moves rows", () => {
		expect(planWithRow(plan, "encounters", { id: "e", title: "Crinwin" }).encounters).toEqual([{ id: "e", title: "Crinwin", text: "", used: false }]);
		expect(planWithoutRow(plan, "waypoints", "b").waypoints.map(w => w.id)).toEqual(["a", "c"]);
		expect(planWithRowMoved(plan, "waypoints", "c", -1).waypoints.map(w => w.id)).toEqual(["a", "c", "b"]);
		expect(planWithRowMoved(plan, "waypoints", "a", -1).waypoints.map(w => w.id)).toEqual(["a", "b", "c"]);
	});

	it("toggles a challenge id on a waypoint", () => {
		const on = planWithChallenge(plan, "a", "ch1", true);
		expect(on.waypoints[0].challengeIds).toEqual(["ch1"]);
		expect(planWithChallenge(on, "a", "ch1", true).waypoints[0].challengeIds).toEqual(["ch1"]);
		expect(planWithChallenge(on, "a", "ch1", false).waypoints[0].challengeIds).toEqual([]);
	});
});

describe("mergeLogs over a plan", () => {
	it("keeps a waypoint each of two GMs added to the same trip", () => {
		const trip = { id: "t1", title: "To Marshedge", plan: normalizePlan({ waypoints: [{ id: "w0", name: "Stonetop" }] }) };
		const base = { currentId: "t1", list: [trip] };
		const add = (id, name) => ({ currentId: "t1", list: [{ ...trip, plan: planWithRow(trip.plan, "waypoints", { id, name }) }] });
		const merged = mergeLogs(base, add("w1", "Ours"), add("w2", "Theirs"));
		expect(merged.list[0].plan.waypoints.map(w => w.id).sort()).toEqual(["w0", "w1", "w2"]);
	});
});
