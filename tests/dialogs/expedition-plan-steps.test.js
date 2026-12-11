import { describe, it, expect, beforeEach, vi } from "vitest";
import { readRepo as read } from "../fakes/css.js";
import { systemHandlebars } from "../fakes/hbs.js";

// Plan an Expedition's steps (dialogs/expedition-plan-steps.js): each step's context, built off the
// trip in the expedition log, and the writes, which go through the dialog's own draft. A typed field
// saves with no render, so the caret stays; a structural edit re-renders. GM text is printed escaped.

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));

// The card's half, controlled per test.
let boundCard = null;
let toolkitThere = true;
vi.mock("../../module/dialogs/expedition-card.js", () => ({
	cardForTrip:  () => boundCard,
	hasToolkit:   () => toolkitThere,
	writeCard:    vi.fn(async () => null),
}));
vi.mock("../../module/utils/foundry-compat.js", async importOriginal => ({
	...(await importOriginal()),
	enrichHTML: async value => value,
}));

const { ExpeditionDialog } = await import("../../module/dialogs/ExpeditionDialog.js");
const { FATE_TABLES } = await import("../../module/data/fate-tables.js");
const { newFateTable } = await import("../../module/dialogs/fate-table-editor.js");

let store;
const leg = (fromName, toName, time = "2 days") => ({ fromName, toName, time });
const ROUTE = { legs: [leg("Stonetop", "Marshedge"), leg("Marshedge", "Lygos")] };

function dialog(trip = {}) {
	const full = { id: "trip-1", title: "To Lygos", createdAt: 0, ...trip };
	store.expeditionAnswers = { currentId: full.id, list: [full] };
	const d = Object.create(ExpeditionDialog.prototype);
	d._mode = "plan";
	d._step = 0;
	d._rolls = {};
	d.render = vi.fn();
	d._journeyRoute = () => ROUTE;
	return d;
}
const saved = () => store.expeditionAnswers.list[0].plan;

beforeEach(() => {
	store = { expeditionAnswers: {} };
	boundCard = null;
	toolkitThere = true;
	let n = 0;
	globalThis.foundry.utils.randomID = () => `rid${++n}`;
	globalThis.fromUuid = async () => null;
	global.game = {
		i18n: global.game.i18n,
		user: { isGM: true },
		settings: {
			settings: new Map([["stonetop-pwd.expeditionAnswers", { scope: "world" }]]),
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
	global.ui = { notifications: { warn: () => {}, info: () => {}, error: () => {} } };
});

describe("the waypoints step's context", () => {
	const CHART = { picked: [
		{ id: "ch1", group: "challenges", key: "", text: "Wolves on the moor", answer: "" },
		{ id: "rq1", group: "requirements", key: "guide", answer: "" },
	] };

	it("marks rows the route no longer has, and the challenges placed on each", () => {
		const d = dialog({
			chart: CHART,
			plan: { waypoints: [
				{ id: "a", kind: "poi", name: "Stonetop", routeKey: "poi:Stonetop", challengeIds: ["ch1"] },
				{ id: "b", kind: "poi", name: "The Foothills", routeKey: "poi:the Foothills" },
				{ id: "c", kind: "leg", name: "The ford", routeKey: "" },
			] },
		});
		const ctx = d._planWaypointsContext(ROUTE);
		expect(ctx.rows.map(r => r.offRoute)).toEqual([false, true, false]);
		expect(ctx.rows.map(r => r.isLeg)).toEqual([false, false, true]);
		expect(ctx.rows[0].challenges).toEqual([{ id: "ch1", line: "Wolves on the moor", on: true }]);
		expect(ctx.rows[1].challenges[0].on).toBe(false);
		expect(ctx.hasRoute).toBe(true);
		expect(d._steps[ctx.routeStepIndex].key).toBe("journey");
		expect(d._steps[ctx.rows[0].chartStepIndex].key).toBe("chart");
	});
});

describe("writing the plan", () => {
	it("saves one typed field with no render", async () => {
		const d = dialog({ plan: { waypoints: [{ id: "a", name: "Stonetop" }, { id: "b", name: "Marshedge" }] } });
		await d._savePlanField("waypoints", "b", "notes", "Reeds, and something in them");
		expect(saved().waypoints.map(w => w.notes)).toEqual(["", "Reeds, and something in them"]);
		expect(d.render).not.toHaveBeenCalled();
	});

	it("adds, removes and moves rows, and re-renders for each", async () => {
		const d = dialog();
		await d._addPlanRow("waypoints", { kind: "leg" });
		await d._addPlanRow("waypoints", { kind: "poi" });
		expect(saved().waypoints.map(w => w.kind)).toEqual(["leg", "poi"]);
		await d._movePlanRow("waypoints", saved().waypoints[1].id, -1);
		expect(saved().waypoints.map(w => w.kind)).toEqual(["poi", "leg"]);
		await d._removePlanRow("waypoints", saved().waypoints[0].id);
		expect(saved().waypoints.map(w => w.kind)).toEqual(["leg"]);
		expect(d.render).toHaveBeenCalledTimes(4);
	});

	it("fills in from the route and keeps what was typed", async () => {
		const d = dialog({ plan: { waypoints: [{ id: "x", kind: "poi", name: "Marshedge", routeKey: "poi:Marshedge", description: "On stilts" }] } });
		await d._fillWaypoints();
		expect(saved().waypoints.map(w => w.routeKey)).toEqual([
			"poi:Stonetop", "leg:Stonetop>Marshedge", "poi:Marshedge", "leg:Marshedge>Lygos", "poi:Lygos",
		]);
		expect(saved().waypoints.find(w => w.id === "x").description).toBe("On stilts");
	});

	it("toggles a charted challenge on a waypoint, with no render", async () => {
		const d = dialog({ plan: { waypoints: [{ id: "a" }] } });
		await d._tickChallenge("a", "ch1", true);
		expect(saved().waypoints[0].challengeIds).toEqual(["ch1"]);
		await d._tickChallenge("a", "ch1", false);
		expect(saved().waypoints[0].challengeIds).toEqual([]);
		expect(d.render).not.toHaveBeenCalled();
	});

	it("mints the trip on a first edit", async () => {
		store.expeditionAnswers = { currentId: null, list: [] };
		const d = Object.create(ExpeditionDialog.prototype);
		d.render = vi.fn();
		await d._addPlanRow("encounters", { title: "Crinwin" });
		expect(store.expeditionAnswers.list).toHaveLength(1);
		expect(store.expeditionAnswers.list[0].plan.encounters[0].title).toBe("Crinwin");
	});
});

describe("the encounters step", () => {
	it("counts against the book's seven, flags an eighth, and still adds it", async () => {
		const seven = Array.from({ length: 7 }, (_, i) => ({ id: `e${i}`, title: `E${i}` }));
		const d = dialog({ plan: { encounters: seven } });
		expect(d._planEncountersContext()).toMatchObject({ over: false, countLine: "7 of 7 prepared" });
		await d._addPlanRow("encounters", {});
		const ctx = d._planEncountersContext();
		expect(ctx.rows).toHaveLength(8);
		expect(ctx.over).toBe(true);
		expect(ctx.countLine).toBe("The book suggests up to 7. You have 8.");
	});
});

describe("the tables step", () => {
	it("seeds a table from the book's camp table, a row per printed row", async () => {
		const d = dialog();
		await d._mutatePlanTables(tables => [...tables, newFateTable("camp")]);
		const table = saved().fateTables[0];
		expect(table).toMatchObject({ use: "camp", title: FATE_TABLES.camp.title });
		expect(table.rows.map(r => r.span)).toEqual([1, 1, 1, 2, 1]);
		expect(table.rows[0].text).toBe("Something dangerous approaches, inclined to harm.");
	});

	it("labels the rows the die reads, and says when a table is short or replaces the book's", async () => {
		const d = dialog({ plan: { fateTables: [
			{ id: "p", use: "perilous", title: "Mine", rows: [{ text: "a", span: 2 }, { text: "", span: 1 }, { text: "b", span: 2 }] },
			{ id: "p2", use: "perilous", title: "Second", rows: [{ text: "c", span: 6 }] },
		] } });
		const [first, second] = (await d._planTablesContext()).tables;
		expect(first.rows.map(r => r.roll)).toEqual(["1-2", "", "3-4"]);
		expect(first.short).toBe("Covers faces 1 to 4 of the d6. The last result takes the rest when rolled.");
		expect(first.replaces).toContain("Running the journey");
		expect(first.uses.find(u => u.selected).value).toBe("perilous");
		// Only the first table of a use stands in on its step, and the second says so.
		expect(second.replaces).toBe("Another table above is already rolled for this, so this one is not.");
	});

	it("offers every die, and measures a table against the one it names", async () => {
		const d = dialog({ plan: { fateTables: [{ id: "p", use: "perilous", die: 12, rows: [{ text: "a", span: 6 }, { text: "b", span: 4 }] }] } });
		const [table] = (await d._planTablesContext()).tables;
		expect(table.dice.map(o => o.label)).toEqual(["d4", "d6", "d8", "d10", "d12", "d20"]);
		expect(table.dice.find(o => o.selected).value).toBe(12);
		expect(table.short).toBe("Covers faces 1 to 10 of the d12. The last result takes the rest when rolled.");
		expect(table.rows.map(r => r.roll)).toEqual(["1-6", "7-10"]);
		expect(table.rows[0].max).toBe(12);
		expect(table.rollCh).toBe(4);
	});

	it("says which of the world's tables the trip rolls without one of its own", async () => {
		expect((await dialog()._planTablesContext()).worldNote).toContain("rolls the book's");
		store.worldFateTables = { tables: [{ id: "w", use: "camp", rows: [{ text: "x", span: 6 }] }] };
		expect((await dialog()._planTablesContext()).worldNote).toBe("With no table of its own, this trip rolls your world's tables for: Making camp.");
	});

	// The note names what the step rolls (stepTableIds), not every world table of a use: a blank one,
	// or one linked to a Roll Table since deleted with nothing typed under it, leaves the book's.
	it("names only world tables a step rolls", async () => {
		store.worldFateTables = { tables: [
			{ id: "blank", use: "perilous", rows: [{ text: "", span: 1 }] },
			{ id: "dead", use: "perilous", rollTable: "RollTable.gone", rows: [] },
		] };
		expect((await dialog()._planTablesContext()).worldNote).toContain("rolls the book's");
	});
});

describe("the cast step", () => {
	it("groups the bound card's documents as the card does", async () => {
		boundCard = { actor: {}, card: { id: "c1", name: "To Lygos", notes: "", entries: [
			{ id: "e1", uuid: "Actor.a", type: "Actor", name: "Crinwin", note: "" },
			{ id: "e2", uuid: "Scene.s", type: "Scene", name: "The Flats", note: "the map" },
			{ id: "e3", uuid: "Actor.b", type: "Actor", name: "Wolf", note: "" },
		] } };
		const ctx = await dialog()._planCastContext();
		expect(ctx).toMatchObject({ hasCard: true, hasToolkit: true });
		expect(ctx.groups.map(g => [g.key, g.count])).toEqual([["actor", 2], ["scene", 1]]);
		expect(ctx.groups[1].entries[0].note).toBe("the map");
	});

	it("has no groups without a card", async () => {
		toolkitThere = false;
		expect(await dialog()._planCastContext()).toMatchObject({ hasCard: false, hasToolkit: false, groups: [] });
	});
});

describe("the review", () => {
	it("leaves out what is empty, and says so when everything is", async () => {
		expect((await dialog()._planReviewContext(null)).empty).toBe(true);
		const ctx = await dialog({ plan: { why: "The Hillfolk", encounters: [{ id: "e", title: "Crinwin" }], fateTables: [{ id: "t", use: "weather", rows: [] }] } })
			._planReviewContext(ROUTE);
		expect(ctx).toMatchObject({ empty: false, why: "The Hillfolk", route: ["Stonetop to Marshedge to Lygos"], encounters: ["Crinwin"] });
		expect(ctx.tables).toEqual([{ title: "The weather they hoped for", use: "The weather they hoped for" }]);
	});

	// Picking a route writes the route's own sentence into Chart a Course's box (live test 12-10).
	it("prints the route once when the chart's box says the same", async () => {
		const ctx = await dialog({ chart: { route: "  stonetop to marshedge   to Lygos " } })._planReviewContext(ROUTE);
		expect(ctx.route).toEqual(["Stonetop to Marshedge to Lygos"]);
		const own = await dialog({ chart: { route: "By the river, then the old road" } })._planReviewContext(ROUTE);
		expect(own.route).toEqual(["Stonetop to Marshedge to Lygos", "By the river, then the old road"]);
	});

	it("lists the linked documents by name, not by kind", async () => {
		boundCard = { actor: {}, card: { id: "c1", name: "To Lygos", notes: "", entries: [
			{ id: "e1", uuid: "Actor.a", type: "Actor", name: "Crinwin", note: "" },
			{ id: "e2", uuid: "Scene.s", type: "Scene", name: "The Flats", note: "" },
		] } };
		const ctx = await dialog()._planReviewContext(null);
		expect(ctx.cast).toEqual(["Crinwin", "The Flats"]);
		expect(ctx.empty).toBe(false);
	});
});

describe("the step partials", () => {
	const PARTIALS = ["start", "waypoints", "encounters", "tables", "cast", "review"]
		.map(name => [name, read(`templates/dialogs/partials/expedition-plan-${name}.hbs`)]);

	function render(name, context) {
		const hb = systemHandlebars();
		hb.registerHelper("localize", k => String(k));
		hb.registerHelper("eq", (a, b) => a === b);
		return hb.compile(`{{> "stonetop.expedition-plan-${name}" ${Object.keys(context)[0]}=this.ctx}}`)({ ctx: Object.values(context)[0] });
	}

	it("are registered under the names expedition.hbs calls", () => {
		const hbs = read("templates/dialogs/expedition.hbs");
		for (const [name] of PARTIALS) expect(hbs).toContain(`"stonetop.expedition-plan-${name}"`);
		expect(hbs).toContain('"stonetop.expedition-run-sheet"');
	});

	it("print the GM's words escaped", async () => {
		const B = "<b>bold</b>";
		const d = dialog({
			title: B,
			plan: {
				why: B,
				waypoints: [{ id: "a", kind: "leg", name: B, time: B, description: B, impressions: B, questions: B, notes: B }],
				encounters: [{ id: "e", title: B, text: B }],
				fateTables: [{ id: "t", use: "other", title: B, rows: [{ text: B, span: 6 }] }],
			},
		});
		boundCard = { actor: {}, card: { id: "c1", name: B, notes: "", entries: [{ id: "e1", uuid: "Actor.a", type: "Actor", name: B, note: B }] } };
		const html = [
			render("start", { start: await d._planStartContext() }),
			render("waypoints", { wp: d._planWaypointsContext(ROUTE) }),
			render("encounters", { enc: d._planEncountersContext() }),
			render("tables", { tables: await d._planTablesContext() }),
			render("cast", { cast: await d._planCastContext() }),
			render("review", { review: await d._planReviewContext(ROUTE) }),
		];
		for (const out of html) {
			expect(out).not.toContain(B);
		}
		expect(html.join("")).toContain("&lt;b&gt;bold&lt;/b&gt;");
	});

	it("give every icon-only button an aria-label", () => {
		for (const [name, source] of PARTIALS) {
			const buttons = [...source.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)];
			for (const [whole, inner] of buttons) {
				const words = inner.replace(/<i\b[^>]*><\/i>/g, "").replace(/<[^>]+>/g, "").trim();
				if (!words) expect(whole, `${name}: ${whole.slice(0, 80)}`).toMatch(/aria-label="/);
			}
		}
	});
});
