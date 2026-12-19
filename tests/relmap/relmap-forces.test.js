import { describe, it, expect, beforeEach } from "vitest";
import {
	RELMAP_PULL_BASE, RELMAP_PULL_MAX, RELMAP_PULL_MIN, RELMAP_PULL_SETTING, ForcesSession, RelmapForces, getPull, readPull,
	rememberPull, stepPull,
} from "../../module/relmap/relmap-forces.js";
import { pullNowWords } from "../../module/relmap/relmap-bar-words.js";
import { RELMAP_REACH_MAX, boardMetrics } from "../../module/utils/relmap-geometry.js";

// Arrange: the board laid out by its lines, on one reader's screen until they keep it. What this suite
// holds is the arithmetic the window leans on -- that the web comes to rest, that the Pull dial means
// something, that somebody held stays under the hand, that the board changing under the forces is taken
// in, and that Keep writes exactly the people who moved.

const sheet = n => boardMetrics(n);

/** People at the given spots, lines between the given pairs, groups of the given members. */
function board(spots, ties = [], groups = []) {
	const nodes = {};
	spots.forEach(([x, y], i) => { nodes[`n${i}`] = { x, y }; });
	const edges = {};
	ties.forEach(([a, b], i) => { edges[`e${i}`] = { a: `n${a}`, b: `n${b}` }; });
	const gs = {};
	groups.forEach((members, i) => { gs[`g${i}`] = { members: Object.fromEntries(members.map(m => [`n${m}`, true])) }; });
	return { nodes, edges, groups: gs };
}

const run = forces => { let n = 0; while (forces.tick() && n < 5000) n++; return n; };

/** Distance between two people in board pixels. */
function apart(forces, a, b) {
	const s = forces.spots();
	const { width, height } = forces.sheet;
	return Math.hypot((s[a].x - s[b].x) / 100 * width, (s[a].y - s[b].y) / 100 * height);
}

describe("readPull", () => {
	it("keeps a whole step between the ends, and the base for anything unreadable", () => {
		expect(readPull(125)).toBe(125);
		expect(readPull(130)).toBe(125);
		expect(readPull(-50)).toBe(RELMAP_PULL_MIN);
		expect(readPull(9000)).toBe(RELMAP_PULL_MAX);
		for (const junk of [null, undefined, "", "lots", NaN]) expect(readPull(junk)).toBe(RELMAP_PULL_BASE);
	});
});

describe("the Pull dial's words", () => {
	// One builder for the readout a render lays down, the readout a press repaints, and what is announced.
	// Ahead of "the reader's Pull", which stands a `game` with no i18n in for the rest of this file.
	it("says the Pull in one set of words, on the readout and out loud", () => {
		expect(pullNowWords(125)).toBe("Pull: 125%");
	});
});

describe("the reader's Pull", () => {
	let stored;
	let sets;
	beforeEach(() => {
		stored = {};
		sets = [];
		globalThis.game = {
			settings: {
				get: (ns, key) => stored[key],
				set: (ns, key, value) => { sets.push([key, value]); stored[key] = value; return Promise.resolve(value); },
			},
		};
	});

	it("is the base when nothing is kept, and the base when the setting is missing", () => {
		expect(getPull()).toBe(RELMAP_PULL_BASE);
		globalThis.game.settings.get = () => { throw new Error("not registered"); };
		expect(getPull()).toBe(RELMAP_PULL_BASE);
	});

	it("is remembered stepped and held to the ends, and only written when it changes", () => {
		expect(rememberPull(160)).toBe(150);
		expect(stored[RELMAP_PULL_SETTING]).toBe(150);
		rememberPull(150);
		expect(sets).toHaveLength(1);
		expect(rememberPull(999)).toBe(RELMAP_PULL_MAX);
	});

	// Read off the pressed button by one reader for every view (the window's Arrange bar and the Scene's),
	// as the weight dials' `stepWeight` reads theirs.
	it("steps by the button pressed: an arrow one step, the readout back to the base", () => {
		const press = step => stepPull({ dataset: { relmapStep: String(step) } });
		expect(press(1)).toEqual({ was: RELMAP_PULL_BASE, next: RELMAP_PULL_BASE + 25 });
		expect(press(-1)).toEqual({ was: RELMAP_PULL_BASE + 25, next: RELMAP_PULL_BASE });
		press(1);
		expect(press(0)).toEqual({ was: RELMAP_PULL_BASE + 25, next: RELMAP_PULL_BASE });
		// A press that is not on the dial is the readout's: back to the base, and no further.
		expect(stepPull(null)).toEqual({ was: RELMAP_PULL_BASE, next: RELMAP_PULL_BASE });
	});
});

describe("RelmapForces", () => {
	it("comes to rest, and stays there", () => {
		const forces = new RelmapForces(board([[10, 10], [90, 80], [50, 50], [20, 70]], [[0, 1], [1, 2], [2, 3]]), sheet(4));
		const ticks = run(forces);
		expect(ticks).toBeGreaterThan(50);
		expect(ticks).toBeLessThan(1000);
		expect(forces.settled).toBe(true);
		const rest = forces.spots();
		expect(forces.tick()).toBe(false);
		expect(forces.spots()).toEqual(rest);
	});

	it("pulls two people with a line between them closer than two without", () => {
		// Two pairs, each standing far apart, only one of them joined.
		const forces = new RelmapForces(board([[10, 20], [90, 20], [10, 80], [90, 80]], [[0, 1]]), sheet(4));
		run(forces);
		expect(apart(forces, "n0", "n1")).toBeLessThan(apart(forces, "n2", "n3"));
	});

	it("draws a web tighter at a stronger Pull, and keeps faces apart however strong", () => {
		const spots = [[10, 10], [80, 15], [50, 85], [15, 60], [70, 55], [40, 35]];
		const ties = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 3]];
		const mean = forces => ties.reduce((sum, [a, b]) => sum + apart(forces, `n${a}`, `n${b}`), 0) / ties.length;
		const weak = new RelmapForces(board(spots, ties), sheet(6), { pull: 50 });
		const strong = new RelmapForces(board(spots, ties), sheet(6), { pull: 200 });
		run(weak);
		run(strong);
		expect(mean(strong)).toBeLessThan(mean(weak));
		for (let i = 0; i < spots.length; i++) {
			for (let j = i + 1; j < spots.length; j++) expect(apart(strong, `n${i}`, `n${j}`)).toBeGreaterThan(140);
		}
	});

	it("parts two people put down on the very same spot", () => {
		const forces = new RelmapForces(board([[50, 50], [50, 50]]), sheet(2));
		run(forces);
		expect(apart(forces, "n0", "n1")).toBeGreaterThan(140);
	});

	it("keeps somebody held under the hand, keeps the web warm round them, and lets go", () => {
		const forces = new RelmapForces(board([[30, 50], [70, 50], [50, 20]], [[0, 1], [1, 2]]), sheet(3));
		run(forces);
		forces.hold("n0", { x: 20, y: 30 });
		for (let i = 0; i < 400; i++) forces.tick();
		expect(forces.settled).toBe(false);
		expect(forces.spotOf("n0")).toEqual({ x: 20, y: 30 });
		expect(forces.held()).toEqual(["n0"]);
		forces.release("n0", { x: 25, y: 35 });
		expect(forces.held()).toEqual([]);
		expect(forces.spotOf("n0")).toEqual({ x: 25, y: 35 });
		run(forces);
		expect(forces.settled).toBe(true);
	});

	it("takes in somebody added and somebody taken off, and starts moving again", () => {
		const first = board([[30, 50], [70, 50]], [[0, 1]]);
		const forces = new RelmapForces(first, sheet(2));
		run(forces);
		const more = board([[30, 50], [70, 50], [50, 50]], [[0, 1], [1, 2]]);
		forces.update(more, sheet(3));
		expect(forces.settled).toBe(false);
		expect(forces.spotOf("n2")).not.toBeNull();
		run(forces);
		forces.update(board([[30, 50]]), sheet(1));
		expect(forces.spotOf("n1")).toBeNull();
		expect(Object.keys(forces.spots())).toEqual(["n0"]);
	});

	it("puts somebody moved in the document where they were moved to", () => {
		const graph = board([[30, 50], [70, 50]], [[0, 1]]);
		const forces = new RelmapForces(graph, sheet(2));
		run(forces);
		forces.update({ ...graph, nodes: { ...graph.nodes, n1: { x: 90, y: 10 } } }, sheet(2));
		expect(forces.spotOf("n1")).toEqual({ x: 90, y: 10 });
		expect(forces.settled).toBe(false);
	});

	it("does not start moving again for a repaint that changed nothing", () => {
		const graph = board([[30, 50], [70, 50]], [[0, 1]]);
		const forces = new RelmapForces(graph, sheet(2));
		run(forces);
		forces.update(graph, sheet(2));
		expect(forces.settled).toBe(true);
	});

	it("keeps everybody at the same place on a sheet that grows", () => {
		const forces = new RelmapForces(board([[30, 40], [70, 60]]), sheet(2));
		const before = forces.spots();
		forces.update(board([[30, 40], [70, 60]]), sheet(40));
		const after = forces.spots();
		expect(after.n0.x).toBeCloseTo(before.n0.x, 1);
		expect(after.n1.y).toBeCloseTo(before.n1.y, 1);
	});

	it("answers for Keep only the people standing somewhere new", () => {
		const forces = new RelmapForces(board([[30, 50], [70, 50], [10, 10]]), sheet(3));
		expect(forces.moved()).toEqual({});
		forces.release("n2", { x: 12, y: 14 });
		expect(forces.moved()).toEqual({ n2: { x: 12, y: 14 } });
	});

	it("never answers a spot out of reach", () => {
		const forces = new RelmapForces(board([[0, 0]]), sheet(1));
		forces.release("n0", { x: 99999, y: -99999 });
		const at = forces.spotOf("n0");
		expect(at.x).toBeLessThanOrEqual(RELMAP_REACH_MAX);
		expect(at.y).toBeGreaterThanOrEqual(-200);
	});

	it("is a steadier web the stronger the springs, without ringing at the top of the dial", () => {
		const forces = new RelmapForces(board([[45, 50], [55, 50]], [[0, 1]]), sheet(2), { pull: RELMAP_PULL_MAX });
		expect(run(forces)).toBeLessThan(1000);
		expect(Number.isFinite(apart(forces, "n0", "n1"))).toBe(true);
	});

	// REVIEW 2026-12-16: a distance above zero but under a millionth of a pixel was given the x axis for a
	// direction and still divided by, which threw one of the two millions of pixels away.
	it("parts two faces a hair's breadth apart by the room between faces, not by millions of pixels", () => {
		const forces = new RelmapForces(board([[30, 50], [70, 50]]), sheet(2));
		const a = forces.nodes.get("n0");
		const b = forces.nodes.get("n1");
		b.x = a.x + 1e-7; b.y = a.y;
		forces.tick();
		const gap = Math.hypot(b.x - a.x, b.y - a.y);
		expect(gap).toBeGreaterThan(100);
		expect(gap).toBeLessThan(400);
		for (const n of [a, b]) expect(Math.abs(n.x)).toBeLessThan(forces.sheet.width * 2);
	});

	// REVIEW 2026-12-16: `this.groups` was replaced without anything being said to have changed.
	it("starts moving again for a group made or changed, and not for the same groups again", () => {
		const loose = board([[20, 50], [80, 50], [50, 20]]);
		const forces = new RelmapForces(loose, sheet(3));
		run(forces);
		const grouped = { ...loose, groups: { g: { members: { n0: true, n1: true } } } };
		forces.update(grouped, sheet(3));
		expect(forces.settled).toBe(false);
		run(forces);
		forces.update(structuredClone(grouped), sheet(3));
		expect(forces.settled).toBe(true);
		forces.update({ ...loose, groups: { g: { members: { n0: true, n2: true } } } }, sheet(3));
		expect(forces.settled).toBe(false);
	});

	// REVIEW 2026-12-16: the middle the web is faintly pulled to stayed in the old sheet's pixels.
	it("moves the middle it pulls towards with a sheet that grows", () => {
		const forces = new RelmapForces(board([[30, 40], [70, 60]]), sheet(2));
		const was = { ...forces._centre };
		const before = { ...forces.sheet };
		forces.update(board([[30, 40], [70, 60]]), sheet(40));
		expect(forces._centre.x).toBeCloseTo(was.x * forces.sheet.width / before.width, 6);
		expect(forces._centre.y).toBeCloseTo(was.y * forces.sheet.height / before.height, 6);
	});

	// REVIEW 2026-12-16: somebody another reader moved was put where they were moved and then carried
	// off by the web, so a Keep wrote this reader's drift over the other reader's move.
	it("holds somebody moved by another reader where they were put, until this reader puts them somewhere", () => {
		const graph = board([[30, 50], [70, 50], [50, 30]], [[0, 1], [1, 2], [0, 2]]);
		const forces = new RelmapForces(graph, sheet(3));
		run(forces);
		forces.update({ ...graph, nodes: { ...graph.nodes, n1: { x: 52, y: 51 } } }, sheet(3));
		run(forces);
		expect(forces.spotOf("n1")).toEqual({ x: 52, y: 51 });
		expect(forces.moved().n1).toBeUndefined();
		// Carried and let go where it was picked up (an abandoned drag): still theirs.
		forces.hold("n1", { x: 10, y: 10 });
		forces.release("n1", { x: 52, y: 51 }, { put: false });
		run(forces);
		expect(forces.spotOf("n1")).toEqual({ x: 52, y: 51 });
		// Put down by this reader: theirs now, and the web may carry them.
		forces.release("n1", { x: 50, y: 50 });
		forces.heat();
		run(forces);
		expect(forces.moved().n1).toBeDefined();
	});
});

describe("ForcesSession", () => {
	const graph = () => board([[40, 50], [60, 50], [50, 30]], [[0, 1], [1, 2]]);

	/** A browser window whose frames are run by hand, one `step()` at a time. */
	function frames() {
		const queue = new Map();
		let next = 1;
		return {
			requestAnimationFrame: fn => { queue.set(next, fn); return next++; },
			cancelAnimationFrame: id => queue.delete(id),
			step() { const due = [...queue.values()]; queue.clear(); due.forEach(fn => fn()); },
			get waiting() { return queue.size; },
		};
	}

	it("with no frames to ask for, comes to rest at once: painted once, then rested", () => {
		const calls = [];
		const session = new ForcesSession(graph(), sheet(3), {
			host: () => null, paint: () => calls.push("paint"), rest: () => calls.push("rest"),
		});
		session.run();
		expect(calls).toEqual(["paint", "rest"]);
		expect(session.sim.settled).toBe(true);
	});

	it("paints a frame at a time until the web is still, and asks for one frame at a time", () => {
		const host = frames();
		let painted = 0;
		let rested = 0;
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => painted++, rest: () => rested++ });
		session.run();
		session.run();
		expect(host.waiting).toBe(1);
		for (let i = 0; i < 5000 && host.waiting; i++) host.step();
		expect(painted).toBeGreaterThan(1);
		expect(rested).toBe(1);
	});

	it("does nothing after it is stopped, a frame already asked for included", () => {
		const host = frames();
		let painted = 0;
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => painted++, rest: () => {} });
		session.run();
		session.stop();
		host.step();
		session.run();
		expect(painted).toBe(0);
		expect(host.waiting).toBe(0);
	});

	it("for a reader who asked for less motion, is still in one frame unless somebody is carried", () => {
		const host = frames();
		let painted = 0;
		const session = new ForcesSession(graph(), sheet(3), { still: true, host: () => host, paint: () => painted++, rest: () => {} });
		session.hold({ n0: { x: 30, y: 30 } });
		host.step();
		expect(host.waiting).toBe(1);
		session.release();
		host.step();
		expect(painted).toBe(2);
		expect(host.waiting).toBe(0);
	});

	// REVIEW 2026-12-16 (Foundry v14 Pop out): a frame asked of a browser window that has since closed
	// never comes, and `run` refused to ask again while it waited, so the web froze for good.
	it("asks the window the board is in now, giving up a frame waited for in one it has left", () => {
		const popped = frames();
		const main = frames();
		let host = popped;
		let painted = 0;
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => painted++, rest: () => {} });
		session.run();
		expect(popped.waiting).toBe(1);
		// Popped back in: the popped-out window closes with its frame still waited for.
		popped.closed = true;
		host = main;
		session.wake();
		expect(popped.waiting).toBe(0);
		expect(main.waiting).toBe(1);
		main.step();
		expect(painted).toBe(1);
		// A window that is still open but no longer the board's (popped out of a minimised main window).
		host = popped;
		popped.closed = false;
		session.run();
		expect(main.waiting).toBe(0);
		expect(popped.waiting).toBe(1);
	});

	it("runs a frame left behind in the old window as nothing, should it come after all", () => {
		const first = frames();
		const second = frames();
		let host = first;
		let painted = 0;
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => painted++, rest: () => {} });
		// A window that will not cancel: its frame comes anyway.
		first.cancelAnimationFrame = () => {};
		session.run();
		host = second;
		session.run();
		first.step();
		expect(painted).toBe(0);
		second.step();
		expect(painted).toBe(1);
	});

	it("wakes into frames only when the web is moving or a frame was waited for", () => {
		const host = frames();
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => {}, rest: () => {} });
		session.sim.settle();
		session.wake();
		expect(host.waiting).toBe(0);
		session.sim.heat();
		session.wake();
		expect(host.waiting).toBe(1);
	});

	it("comes back on after a stop with the web where it was, for a Keep that did not land", () => {
		const host = frames();
		let painted = 0;
		const session = new ForcesSession(graph(), sheet(3), { host: () => host, paint: () => painted++, rest: () => {} });
		session.place({ n0: { x: 12, y: 14 } });
		session.stop();
		const was = session.sim.spots();
		session.resume();
		expect(host.waiting).toBe(1);
		expect(session.sim.spotOf("n0")).toEqual(was.n0);
		host.step();
		expect(painted).toBe(1);
	});

	it("puts people where they were dropped, held to reach, and lays the web over a graph", () => {
		const session = new ForcesSession(graph(), sheet(3), { host: () => null, paint: () => {}, rest: () => {} });
		const spots = session.place({ n0: { x: RELMAP_REACH_MAX + 50, y: 20 } });
		expect(spots.n0.x).toBe(RELMAP_REACH_MAX);
		const laid = session.withSpots(graph());
		expect(laid.nodes.n1).toMatchObject(session.spotOf("n1"));
	});
});
