import { describe, it, expect, beforeEach, vi } from "vitest";
import { readRepo as read } from "../fakes/css.js";

// Plan an Expedition and Run an Expedition are ONE window on ONE trip that changes which step list
// it walks (`_mode`). Chart a Course and The route are the same step objects in both lists, so they
// read and write one stored answer. A reload comes back in the mode it was in; the hotbar macro
// always opens Run (hooks/Ready.js).

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));

// open() goes through openOrFocus; here it always mints, so the factory's restore is what is tested.
vi.mock("../../module/utils/open-or-focus.js", () => ({ openOrFocus: (_id, factory) => factory() }));

const { ExpeditionDialog } = await import("../../module/dialogs/ExpeditionDialog.js");
const { patchWalkthroughResume } = await import("../../module/dialogs/walkthrough-resume.js");

const HBS = read("templates/dialogs/expedition.hbs");
const RUN_KEYS  = ["intro", "chart", "journey", "outfit", "requisition", "running", "playermoves", "home"];
const PLAN_KEYS = ["planStart", "chart", "journey", "waypoints", "encounters", "fateTables", "cast", "planReview"];

let store;

function dialog({ mode, trip = { id: "trip-1", title: "", createdAt: 0 } } = {}) {
	store.expeditionAnswers = { currentId: trip.id, list: [trip] };
	const d = Object.create(ExpeditionDialog.prototype);
	d._step = 0;
	d._rolls = {};
	if (mode) d._mode = mode;
	d.render = vi.fn();
	d._closeMapWindows = vi.fn(() => Promise.resolve());
	return d;
}

beforeEach(() => {
	store = { expeditionAnswers: {}, walkthroughResume: {} };
	global.game = {
		i18n:  global.game.i18n,
		world: { id: "world-a" },
		user:  { isGM: true },
		settings: {
			settings: new Map([["stonetop-pwd.expeditionAnswers", { scope: "world" }]]),
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
	global.ui = { windows: {}, notifications: { warn: () => {}, info: () => {} } };
});

describe("the two step lists", () => {
	it("walks the run list when no mode was ever set", () => {
		expect(dialog()._steps.map(s => s.key)).toEqual(RUN_KEYS);
		expect(ExpeditionDialog.prototype._steps.map(s => s.key)).toEqual(RUN_KEYS);
	});

	it("walks the eight prep steps in plan mode", () => {
		expect(dialog({ mode: "plan" })._steps.map(s => s.key)).toEqual(PLAN_KEYS);
	});

	it("shares Chart a Course and The route by identity, so there is one stored answer", () => {
		const run = dialog()._steps, plan = dialog({ mode: "plan" })._steps;
		const find = (list, key) => list.find(s => s.key === key);
		expect(find(plan, "chart").qa).toBe(find(run, "chart").qa);
		expect(find(plan, "journey").journey).toBe(find(run, "journey").journey);
		expect(find(plan, "chart").body).not.toBe(find(run, "chart").body);
	});

	it("keeps every key unique within each list, and ends each on one final step", () => {
		for (const mode of [undefined, "plan"]) {
			const keys = dialog({ mode })._steps.map(s => s.key);
			expect(new Set(keys).size).toBe(keys.length);
			expect(dialog({ mode })._steps.filter(s => s.isFinal)).toHaveLength(1);
		}
	});

	it("titles the window for the mode", () => {
		expect(dialog().title).toBe("Run an Expedition");
		expect(dialog({ mode: "plan" }).title).toBe("Plan an Expedition");
	});
});

describe("coming back after a reload", () => {
	it("lands on the saved plan step in plan mode", () => {
		patchWalkthroughResume("expedition", { open: true, mode: "plan", stepKey: "waypoints", step: 3 });
		const d = dialog();
		d._restoreStep();
		expect(d._planning).toBe(true);
		expect(d._steps[d._step].key).toBe("waypoints");
	});

	it("lands in run mode for a record with no mode", () => {
		patchWalkthroughResume("expedition", { open: true, stepKey: "running", step: 5 });
		const d = dialog({ mode: "plan" });
		d._restoreStep();
		expect(d._planning).toBe(false);
		expect(d._steps[d._step].key).toBe("running");
	});

	it("carries the mode in the record while planning, and clears it back in Run", () => {
		expect(dialog({ mode: "plan" })._resumeExtras()).toMatchObject({ mode: "plan" });
		expect(Object.keys(dialog()._resumeExtras())).toEqual(["movesRailCollapsed"]);
		patchWalkthroughResume("expedition", { open: true, mode: "plan" });
		const extras = dialog()._resumeExtras();
		expect("mode" in extras && extras.mode === undefined).toBe(true);
	});
});

describe("changing mode", () => {
	it("lands on Running the journey when the trip is under way", async () => {
		const d = dialog({ mode: "plan", trip: { id: "t", title: "", setOut: { season: "summer" } } });
		d._step = 4;
		await d._setMode("run");
		expect(d._planning).toBe(false);
		expect(d._steps[d._step].key).toBe("running");
		expect(d._closeMapWindows).toHaveBeenCalled();
		expect(d.render).toHaveBeenCalled();
	});

	it("lands on the top of the run list for a trip still at home, and on a named step when asked", async () => {
		const d = dialog({ mode: "plan" });
		await d._setMode("run");
		expect(d._step).toBe(0);
		await d._setMode("plan", { stepKey: "waypoints" });
		expect(d._steps[d._step].key).toBe("waypoints");
	});

	it("does nothing when already there", async () => {
		const d = dialog();
		d._step = 3;
		await d._setMode("run");
		expect(d._step).toBe(3);
		expect(d.render).not.toHaveBeenCalled();
	});
});

describe("opening", () => {
	it("opens run mode from the top over a record left in plan mode", () => {
		patchWalkthroughResume("expedition", { open: true, mode: "plan", stepKey: "encounters", step: 4 });
		const d = ExpeditionDialog.open({ mode: "run" });
		expect(d._planning).toBe(false);
		expect(d._step).toBe(0);
	});

	// The hotbar macro forces Run; it must land where the window's own switch would (`_setMode`).
	it("opens run mode on Running the journey over a plan record whose trip is under way", () => {
		store.expeditionAnswers = { currentId: "t", list: [{ id: "t", title: "", setOut: { season: "summer" } }] };
		patchWalkthroughResume("expedition", { open: true, mode: "plan", stepKey: "encounters", step: 4 });
		const d = ExpeditionDialog.open({ mode: "run" });
		expect(d._planning).toBe(false);
		expect(d._steps[d._step].key).toBe("running");
	});

	it("opens in the restored mode and step when none is asked for", () => {
		patchWalkthroughResume("expedition", { open: true, mode: "plan", stepKey: "encounters", step: 4 });
		const d = ExpeditionDialog.open();
		expect(d._planning).toBe(true);
		expect(d._steps[d._step].key).toBe("encounters");
	});

	it("refuses a player", () => {
		game.user.isGM = false;
		expect(ExpeditionDialog.open({ mode: "plan" })).toBeNull();
	});
});

// The card's name and the trip's title are one name: the card side is trimmed, so the trip is too.
describe("renaming from the card", () => {
	it("trims the title it writes to the trip", async () => {
		store.expeditionAnswers = { currentId: "t", list: [{ id: "t", title: "Old", createdAt: 0 }] };
		await ExpeditionDialog.renameTrip("t", "  The Wandering Tower ");
		expect(store.expeditionAnswers.list[0].title).toBe("The Wandering Tower");
	});
});

describe("the template's gates", () => {
	it("draws the exploration moves rail unless planning", () => {
		const at = HBS.indexOf("{{#unless this.hideMovesRail}}");
		expect(at).toBeGreaterThan(-1);
		expect(HBS.indexOf('class="stonetop-moves-sidebar', at)).toBeGreaterThan(at);
		expect(HBS.indexOf("{{/unless}}", HBS.indexOf("stonetop-guide-moves-list"))).toBeGreaterThan(-1);
	});

	it("keeps the switcher, the delete and New out of the plan's bar", () => {
		const from = HBS.indexOf("{{#unless this.expedition.planning}}");
		const to = HBS.indexOf("{{/unless}}", from);
		const gated = HBS.slice(from, to);
		for (const cls of ["stonetop-exp-switch", "stonetop-exp-delete", "stonetop-exp-new"]) expect(gated).toContain(cls);
		expect(gated).not.toContain("stonetop-exp-title");
	});

	it("offers Run this expedition on the plan's last step", () => {
		const from = HBS.indexOf("{{#if this.planning}}{{#if isLast}}");
		expect(HBS.slice(from, HBS.indexOf("{{else if isLast}}", from))).toContain("stonetop-exp-plan-run");
	});
});
