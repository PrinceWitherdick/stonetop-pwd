import { describe, it, expect, beforeEach, vi } from "vitest";
import { readRepo as read } from "../fakes/css.js";
import { systemHandlebars } from "../fakes/hbs.js";

// The plan, printed on Running the journey (dialogs/expedition-plan-steps.js `_runSheet`), and the
// GM's own Die of Fate tables standing in for the book's on the steps that roll them. Travel keeps
// the sheet current in place: new states, the next stretch opened, nothing closed.

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));
let boundCard = null;
vi.mock("../../module/dialogs/expedition-card.js", () => ({
	cardForTrip: () => boundCard,
	hasToolkit:  () => true,
}));
vi.mock("../../module/utils/foundry-compat.js", async importOriginal => ({
	...(await importOriginal()),
	enrichHTML: async value => value,
}));

const { ExpeditionDialog } = await import("../../module/dialogs/ExpeditionDialog.js");
const { FATE_TABLES, fateTableList } = await import("../../module/data/fate-tables.js");
const { journeyKey } = await import("../../module/utils/travel-route.js");
const { buildChroniclePages } = await import("../../module/utils/chronicle-core.js");

let store;
const JOURNEY = { origin: "stonetop", destination: "lygos" };
const leg = (fromName, toName) => ({ fromName, toName, time: "2 days" });
const ROUTE = { legs: [leg("Stonetop", "Marshedge"), leg("Marshedge", "Lygos")] };
const WAYPOINTS = [
	{ id: "o", kind: "poi", name: "Stonetop", routeKey: "poi:Stonetop" },
	{ id: "l1", kind: "leg", name: "Stonetop to Marshedge", routeKey: "leg:Stonetop>Marshedge" },
	{ id: "m", kind: "poi", name: "Marshedge", routeKey: "poi:Marshedge" },
	{ id: "l2", kind: "leg", name: "Marshedge to Lygos", routeKey: "leg:Marshedge>Lygos" },
	{ id: "d", kind: "poi", name: "Lygos", routeKey: "poi:Lygos" },
];

function dialog(trip = {}) {
	const full = { id: "trip-1", title: "To Lygos", createdAt: 0, journey: JOURNEY, ...trip };
	store.expeditionAnswers = { currentId: full.id, list: [full] };
	const d = Object.create(ExpeditionDialog.prototype);
	d._step = 5;
	d._rolls = {};
	d.render = vi.fn();
	return d;
}
const reachedAt = n => ({ progress: { reached: n, key: journeyKey(JOURNEY) } });
const planned = (extra = {}) => ({ plan: { why: "The Hillfolk", waypoints: WAYPOINTS, ...extra } });

beforeEach(() => {
	store = { expeditionAnswers: {} };
	boundCard = null;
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
});

describe("the run sheet", () => {
	it("marks where the party is, and opens what is next on the first build", async () => {
		const sheet = await dialog(planned())._runSheet(ROUTE);
		expect(sheet.hasPlan).toBe(true);
		expect(sheet.waypoints.map(w => [w.id, w.state])).toEqual([
			["o", "next"], ["l1", "next"], ["m", "next"], ["l2", "ahead"], ["d", "ahead"],
		]);
		expect(sheet.waypoints.filter(w => w.open).map(w => w.id)).toEqual(["o", "l1", "m"]);
		expect(sheet.waypoints[1].stateWord).toBe("next");
	});

	it("reads one leg along", async () => {
		const sheet = await dialog({ ...planned(), ...reachedAt(1) })._runSheet(ROUTE);
		expect(sheet.waypoints.map(w => w.state)).toEqual(["walked", "walked", "walked", "next", "next"]);
		expect(sheet.waypoints[0].stateWord).toBe("travelled");
	});

	it("leaves a done row shut when seeding the folds", async () => {
		const ws = WAYPOINTS.map(w => (w.id === "l1" ? { ...w, done: true } : w));
		const sheet = await dialog(planned({ waypoints: ws }))._runSheet(ROUTE);
		expect(sheet.waypoints.filter(w => w.open).map(w => w.id)).toEqual(["o", "m"]);
	});

	it("prints a weather table and leaves the perilous one to its step", async () => {
		const d = dialog(planned({ fateTables: [
			{ id: "p", use: "perilous", title: "Bog", rows: [{ text: "Sinkhole", span: 6 }] },
			{ id: "w", use: "weather", title: "", rows: [{ text: "Fog", span: 3 }, { text: "Sun", span: 3 }] },
		] }));
		const sheet = await d._runSheet(ROUTE);
		expect(sheet.tables.map(t => t.id)).toEqual(["w"]);
		expect(sheet.tables[0].title).toBe("The weather they hoped for");
		expect(sheet.tables[0].html).toContain('data-fate-row="1"');
		const running = d._steps.find(s => s.key === "running");
		expect((await d._stepFateTable(running)).key).toBe("plan:p");
		expect(fateTableList(await d._stepFateTable(running))).toContain("Sinkhole");
	});

	it("is only the empty state for a trip never planned", async () => {
		const sheet = await dialog()._runSheet(ROUTE);
		expect(sheet).toEqual({ hasPlan: false, canEdit: true });
		const hb = systemHandlebars();
		hb.registerHelper("localize", k => String(k));
		const html = hb.compile('{{> "stonetop.expedition-run-sheet" runSheet=this.sheet}}')({ sheet });
		expect(html).toContain("stonetop.expedition.plan.sheet.empty");
		expect(html.match(/<button/g)).toHaveLength(1);
		expect(html).not.toContain("stonetop-exp-plan-wps");
	});

	it("saves a tick with no render", async () => {
		const d = dialog(planned());
		await d._savePlanField("waypoints", "m", "done", true);
		expect(store.expeditionAnswers.list[0].plan.waypoints.find(w => w.id === "m").done).toBe(true);
		expect(d.render).not.toHaveBeenCalled();
	});
});

describe("travel, in place", () => {
	/** Just enough DOM for `_refreshRunSheetStates`: rows with a class list, a dataset, two parts. */
	function fakeSheet(states, open = []) {
		const rows = Object.entries(states).map(([id, state]) => {
			const classes = new Set([`is-${state}`, ...(open.includes(id) ? ["is-open"] : [])]);
			const head = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
			const word = { textContent: "" };
			return {
				dataset: { planId: id, state },
				classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: c => classes.has(c) },
				classes,
				head,
				querySelector: sel => (sel === ".stonetop-exp-plan-wp-head" ? head : sel === ".stonetop-exp-plan-wp-state" ? word : null),
				word,
			};
		});
		const sheet = { querySelectorAll: () => rows };
		return { root: { querySelector: sel => (sel === ".stonetop-exp-plan-sheet" ? sheet : null) }, rows };
	}

	it("re-stamps the rows and opens the newly next ones without closing another", () => {
		const d = dialog({ ...planned(), ...reachedAt(1) });
		const { root, rows } = fakeSheet({ o: "next", l1: "next", m: "next", l2: "ahead", d: "ahead" }, ["o", "m"]);
		d._refreshRunSheetStates(root, ROUTE);
		const byId = Object.fromEntries(rows.map(r => [r.dataset.planId, r]));
		expect(byId.l2.classes.has("is-next")).toBe(true);
		expect(byId.l2.classes.has("is-open")).toBe(true);
		expect(byId.l2.head.attrs["aria-expanded"]).toBe("true");
		expect(byId.d.classes.has("is-open")).toBe(true);
		// What the GM had open stays open, walked or not.
		expect(byId.o.classes.has("is-open")).toBe(true);
		expect(byId.m.classes.has("is-open")).toBe(true);
		expect(byId.o.classes.has("is-walked")).toBe(true);
		expect(byId.o.word.textContent).toBe("travelled");
		expect(d._runSheetOpen.has("l2")).toBe(true);
	});
});

describe("the step's own Die of Fate table", () => {
	it("falls back to the book's when the plan's table has no written rows", async () => {
		const d = dialog(planned({ fateTables: [{ id: "c", use: "camp", rows: [{ text: "  " }] }] }));
		const camp = d._steps.find(s => s.key === "playermoves");
		expect(await d._stepFateTable(camp)).toBe(FATE_TABLES.camp);
		expect(await d._stepFateTableAndSource(camp)).toMatchObject({ source: "book" });
	});

	it("escapes the GM's words before they are printed as trusted HTML", async () => {
		const d = dialog(planned({ fateTables: [{ id: "c", use: "camp", title: "<i>x</i>", rows: [{ text: "<script>alert(1)</script>", span: 6 }] }] }));
		const camp = d._steps.find(s => s.key === "playermoves");
		const table = await d._stepFateTable(camp);
		const html = fateTableList(table);
		expect(html).not.toContain("<script>");
		expect(html).toContain("&lt;script&gt;");
		expect(table.title).toBe("&lt;i&gt;x&lt;/i&gt;");
	});

	// The world's own tables (the Die of Fate tables window) stand between the trip's and the book's.
	it("rolls the world's table when the trip has none, and the trip's over the world's", async () => {
		store.worldFateTables = { tables: [{ id: "w", use: "camp", title: "Wider nights", die: 12, rows: [{ text: "Owlbears", span: 12 }] }] };
		const camp = dialog(planned())._steps.find(s => s.key === "playermoves");
		const world = await dialog(planned())._stepFateTableAndSource(camp);
		expect(world.source).toBe("world");
		expect(world.table.formula).toBe("1d12");
		const mine = await dialog(planned({ fateTables: [{ id: "c", use: "camp", rows: [{ text: "Quiet", span: 6 }] }] }))._stepFateTableAndSource(camp);
		expect(mine).toMatchObject({ source: "plan" });
	});

	it("reads a linked Roll Table at roll time, and falls through when it is gone", async () => {
		const camp = dialog(planned())._steps.find(s => s.key === "playermoves");
		const rollTable = { documentName: "RollTable", name: "Night Noises", formula: "1d8",
			results: [{ range: [1, 4], name: "", description: "<p>An owl</p>" }, { range: [5, 8], name: "Wolves", description: "" }] };
		globalThis.fromUuid = async uuid => (uuid === "RollTable.n" ? rollTable : null);
		const linked = dialog(planned({ fateTables: [{ id: "c", use: "camp", rollTable: "RollTable.n", rows: [] }] }));
		const { table, source } = await linked._stepFateTableAndSource(camp);
		expect(source).toBe("plan");
		expect(table.formula).toBe("1d8");
		expect(table.rows.map(r => r.text)).toEqual(["An owl", "Wolves"]);
		const gone = dialog(planned({ fateTables: [{ id: "c", use: "camp", rollTable: "RollTable.gone", rows: [] }] }));
		expect(await gone._stepFateTable(camp)).toBe(FATE_TABLES.camp);
	});
});

describe("the Chronicle", () => {
	it("compiles no page for a trip holding only a plan", () => {
		const trip = { id: "t", title: "To Lygos", createdAt: 0, plan: { why: "x", encounters: [{ id: "e", title: "Crinwin" }] } };
		expect(buildChroniclePages({ expeditions: [trip] })).toEqual([]);
		// And the same trip with one answer of its own does compile, so the empty result above is
		// the plan being ignored and not the compiler refusing every trip.
		expect(buildChroniclePages({ expeditions: [{ ...trip, home: { notes: "Back by Midsummer" } }] }).length).toBe(1);
	});

	it("leaves the Chronicle's expedition page compiler untouched", () => {
		expect(read("module/utils/chronicle-core.js")).not.toMatch(/\.plan\b/);
	});
});
