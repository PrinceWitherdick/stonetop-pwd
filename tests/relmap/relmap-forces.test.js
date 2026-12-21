import { describe, it, expect, beforeEach } from "vitest";
import {
	RELMAP_PULL_BASE, RELMAP_PULL_MAX, RELMAP_PULL_MIN, RELMAP_PULL_SETTING, ForcesSession, RelmapForces, getPull, readPull,
	outOfOutline, outlineExits, rememberPull, stepPull,
} from "../../module/relmap/relmap-forces.js";
import { pullNowWords } from "../../module/relmap/relmap-bar-words.js";
import {
	RELMAP_BOARD_ASPECT, RELMAP_CAPTION_PX, RELMAP_LABEL_CLEAR_PX, RELMAP_NODE_PX, RELMAP_REACH_MAX, boardMetrics,
	captionRoomPx, edgeCurve, groupShapes, labelSize, nodeRadiusPct, personReach, plateReach,
} from "../../module/utils/relmap-geometry.js";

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
	// 2026-12-20: at three hundred ticks the web glided on for seconds after it had plainly arrived.
	it("comes to rest in about three seconds of frames from a cold start, and sooner from a nudge", () => {
		const forces = new RelmapForces(board([[10, 10], [90, 80], [50, 50], [20, 70]], [[0, 1], [1, 2], [2, 3]]), sheet(4));
		expect(run(forces)).toBeLessThanOrEqual(185);
		forces.setPull(RELMAP_PULL_MAX);
		expect(run(forces)).toBeLessThanOrEqual(165);
	});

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

	// 2026-12-20: the Pull turned down lengthened the lines, but the web as a whole stood barely wider at
	// 0% than at 100%, and in the window's view every Pull from 25% to 100% settled the same: the pull to
	// fill the view set its size. Below 100% the whole web, and the box it is aimed at, are drawn larger.
	for (const view of [null, { left: 0, top: 0, right: 1300, bottom: 1100 }]) {
		it(`opens the whole web out as the Pull goes down, ${view ? "in the window's view" : "with no view"}`, () => {
			const n = 12;
			const spots = Array.from({ length: n }, (_, i) => [50 + 20 * Math.cos(i * 2.4), 50 + 20 * Math.sin(i * 2.4)]);
			const ties = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 4], [0, 4], [7, 8], [8, 9], [2, 7], [10, 11]];
			/** Mean distance from the web's middle, in board pixels. */
			const spreadAt = pull => {
				const forces = new RelmapForces(board(spots, ties), sheet(n), { pull });
				if (view) forces.setView(view);
				run(forces);
				const all = [...forces.nodes.values()];
				const cx = all.reduce((s, p) => s + p.x, 0) / n; const cy = all.reduce((s, p) => s + p.y, 0) / n;
				return all.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / n;
			};
			const base = spreadAt(RELMAP_PULL_BASE);
			const half = spreadAt(50);
			const none = spreadAt(RELMAP_PULL_MIN);
			expect(half).toBeGreaterThan(base * 1.3);
			expect(none).toBeGreaterThan(half * 1.3);
			expect(none).toBeGreaterThan(base * 2);
		});
	}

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

// 2026-12-20: Arrange drew linked people together until only the 150px between faces was left, and every
// caption on the line between them was cut to its ellipsis -- even at a Pull of 0, where the faint pull
// to the middle still drew everybody in. A linked pair is now kept far enough apart for its words.
describe("RelmapForces: room for a line's caption", () => {
	// The words, 32px clear at each end, a face (half at each end), and the 8px of slack.
	const NEED = 2 * RELMAP_LABEL_CLEAR_PX + RELMAP_NODE_PX + 8;

	/** Two people with one line between them saying `label`. */
	const pair = (label, spots = [[45, 50], [55, 50]]) => {
		const graph = board(spots, [[0, 1]]);
		if (label !== undefined) graph.edges.e0.label = label;
		return graph;
	};

	/** Centre-to-centre distance in board pixels, unrounded. */
	const gap = (forces, a = "n0", b = "n1") => {
		const p = forces.nodes.get(a); const q = forces.nodes.get(b);
		return Math.hypot(q.x - p.x, q.y - p.y);
	};

	/** The room the painted line between two people gives its caption, as the board works it out. */
	const roomOnLine = forces => {
		const s = forces.spots();
		const { width } = forces.sheet;
		const curve = edgeCurve({
			from: { left: s.n0.x, top: s.n0.y }, to: { left: s.n1.x, top: s.n1.y },
			aspect: RELMAP_BOARD_ASPECT, r: nodeRadiusPct(RELMAP_NODE_PX, width),
		});
		return captionRoomPx(curve, { boardWidthPx: width });
	};

	for (const pull of [RELMAP_PULL_MIN, 50, RELMAP_PULL_BASE]) {
		it(`leaves a measured caption room to be shown whole, at a Pull of ${pull}`, () => {
			const forces = new RelmapForces(pair("Owes a debt to"), sheet(2), { pull, captionPx: () => 200 });
			run(forces);
			expect(gap(forces)).toBeGreaterThanOrEqual(200 + NEED - 0.5);
			expect(roomOnLine(forces)).toBeGreaterThanOrEqual(200);
		});
	}

	// 2026-12-20: with the words kept whole at every Pull, the dial did next to nothing from 100% up. Past
	// 120% the words now give way, evenly, until at the top a pair is held only by the faces' own room.
	it("gives the words less and less room past a Pull of 120%, and none at the top of the dial", () => {
		const roomAt = pull => new RelmapForces(pair("Owes a debt to"), sheet(2), { pull, captionPx: () => 200 }).links[0].room;
		expect(roomAt(RELMAP_PULL_BASE)).toBe(200 + NEED);
		expect(roomAt(125)).toBeCloseTo(200 * (75 / 80) + NEED, 6);
		expect(roomAt(150)).toBeCloseTo(200 * (50 / 80) + NEED, 6);
		expect(roomAt(RELMAP_PULL_MAX)).toBe(150);
	});

	it("draws a pair closer, and cuts their words, at the top of the dial", () => {
		const forces = new RelmapForces(pair("Owes a debt to"), sheet(2), { pull: RELMAP_PULL_MAX, captionPx: () => 200 });
		run(forces);
		expect(gap(forces)).toBeLessThan(200 + NEED);
		expect(gap(forces)).toBeGreaterThanOrEqual(150 - 0.5);
	});

	it("shortens every spring as the Pull goes up, to the faces' own room at the top", () => {
		const restAt = pull => new RelmapForces(pair(), sheet(2), { pull }).links[0].rest;
		expect(restAt(RELMAP_PULL_MIN)).toBeCloseTo(230 * 2, 6);
		expect(restAt(50)).toBeCloseTo(230 * 1.5, 6);
		expect(restAt(RELMAP_PULL_BASE)).toBe(230);
		expect(restAt(150)).toBeCloseTo(190, 6);
		expect(restAt(RELMAP_PULL_MAX)).toBeCloseTo(150, 6);
		// Never shorter than a caption's floor, or it would sit pressed against it.
		const kept = new RelmapForces(pair("Owes a debt to"), sheet(2), { pull: 150, captionPx: () => 200 }).links[0];
		expect(kept.rest).toBe(kept.room);
	});

	it("takes a new Pull in at once: the floors and lengths, and the web moving again", () => {
		const forces = new RelmapForces(pair("Owes a debt to"), sheet(2), { captionPx: () => 200 });
		run(forces);
		const was = gap(forces);
		forces.setPull(RELMAP_PULL_MAX);
		expect(forces.links[0]).toMatchObject({ room: 150 });
		expect(forces.settled).toBe(false);
		run(forces);
		expect(gap(forces)).toBeLessThan(was);
		// And back down: the words get their room again.
		forces.setPull(RELMAP_PULL_BASE);
		run(forces);
		expect(gap(forces)).toBeGreaterThanOrEqual(200 + NEED - 0.5);
	});

	it("estimates a caption nobody measured, and leaves room for the estimate", () => {
		const said = "Sworn to protect at all costs";
		const forces = new RelmapForces(pair(said), sheet(2), { pull: RELMAP_PULL_MIN });
		run(forces);
		const estimate = labelSize(said, 100, Infinity, null, 0, RELMAP_CAPTION_PX).w;
		expect(estimate).toBeGreaterThan(150);
		expect(gap(forces)).toBeGreaterThanOrEqual(estimate + NEED - 0.5);
	});

	it("estimates too where the measurer answers nothing", () => {
		const forces = new RelmapForces(pair("Rivals"), sheet(2), { captionPx: () => null });
		const estimate = labelSize("Rivals", 100, Infinity, null, 0, RELMAP_CAPTION_PX).w;
		expect(forces.links[0].room).toBeCloseTo(Math.max(150, estimate + NEED), 6);
	});

	it("holds a pair apart only as far as 500px of words, however long the caption", () => {
		const forces = new RelmapForces(pair("A very long caption"), sheet(2), { captionPx: () => 800 });
		expect(forces.links[0].room).toBe(500 + NEED);
		run(forces);
		expect(gap(forces)).toBeGreaterThanOrEqual(500 + NEED - 0.5);
		expect(gap(forces)).toBeLessThan(800 + NEED);
	});

	it("keeps the faces' own room and spring length for a line with nothing written on it", () => {
		for (const label of [undefined, ""]) {
			const forces = new RelmapForces(pair(label), sheet(2), { captionPx: () => 300 });
			expect(forces.links[0]).toMatchObject({ room: 150, rest: 230 });
		}
	});

	it("goes by the longest caption between the same two people", () => {
		const graph = board([[45, 50], [55, 50]], [[0, 1], [1, 0]]);
		graph.edges.e0.label = "short";
		graph.edges.e1.label = "long";
		const forces = new RelmapForces(graph, sheet(2), { captionPx: edge => (edge.label === "long" ? 300 : 100) });
		expect(forces.links).toHaveLength(1);
		expect(forces.links[0].room).toBe(300 + NEED);
	});

	it("parts two linked faces on one spot by their caption's room in a single tick", () => {
		const forces = new RelmapForces(pair("Married"), sheet(2), { captionPx: () => 200 });
		const a = forces.nodes.get("n0"); const b = forces.nodes.get("n1");
		b.x = a.x; b.y = a.y;
		forces.tick();
		expect(gap(forces)).toBeGreaterThanOrEqual(200 + NEED - 0.5);
	});

	it("starts moving again for a caption written while it runs, and parts the pair for it", () => {
		const widths = { "": 0, Allies: 60, "Allies since the war of the crowns": 320 };
		const opts = { captionPx: edge => widths[edge.label] };
		const forces = new RelmapForces(pair("Allies"), sheet(2), opts);
		run(forces);
		const was = gap(forces);
		forces.update(pair("Allies since the war of the crowns"), sheet(2));
		expect(forces.settled).toBe(false);
		run(forces);
		expect(gap(forces)).toBeGreaterThan(was);
		expect(gap(forces)).toBeGreaterThanOrEqual(320 + NEED - 0.5);
		// The same caption again is no change.
		forces.update(pair("Allies since the war of the crowns"), sheet(2));
		expect(forces.settled).toBe(true);
	});

	it("leaves somebody another reader put where they were, and moves the other the whole way", () => {
		const graph = pair("Owes a debt to", [[30, 50], [70, 50]]);
		const forces = new RelmapForces(graph, sheet(2), { captionPx: () => 200 });
		run(forces);
		const near = forces.spotOf("n0");
		forces.update({ ...graph, nodes: { ...graph.nodes, n1: { x: near.x + 2, y: near.y } } }, sheet(2));
		run(forces);
		expect(forces.spotOf("n1")).toEqual({ x: near.x + 2, y: near.y });
		expect(gap(forces)).toBeGreaterThanOrEqual(200 + NEED - 0.5);
	});

	it("is handed the measurer by a session", () => {
		const session = new ForcesSession(pair("Rivals"), sheet(2), {
			captionPx: () => 250, host: () => null, paint: () => {}, rest: () => {},
		});
		expect(session.sim.links[0].room).toBe(250 + NEED);
	});
});

// 2026-12-20: people with no line were held out at the edge of everybody's push, about a thousand pixels
// from the web whatever the Pull, and a tighter web only left them further adrift. They are now drawn in
// to a ring round the web, one spring's length past how far its members stand on average.
describe("RelmapForces: people with no line", () => {
	// A web of four in the middle, and two people with no line far out at the corners.
	const ties = [[0, 1], [1, 2], [2, 3], [3, 0]];
	const spots = [[45, 45], [55, 45], [55, 55], [45, 55], [2, 2], [98, 98]];

	/** The web's middle and spread, as `_pullLoose` reads them, and how far each loose person is from it. */
	function ring(forces) {
		const linked = ["n0", "n1", "n2", "n3"].map(id => forces.nodes.get(id));
		const cx = linked.reduce((a, n) => a + n.x, 0) / 4;
		const cy = linked.reduce((a, n) => a + n.y, 0) / 4;
		const spread = linked.reduce((a, n) => a + Math.hypot(n.x - cx, n.y - cy), 0) / 4;
		const out = ["n4", "n5"].map(id => { const n = forces.nodes.get(id); return Math.hypot(n.x - cx, n.y - cy); });
		return { spread, out };
	}

	it("draws somebody with no line in to just round the web", () => {
		const forces = new RelmapForces(board(spots, ties), sheet(6));
		const before = ring(forces).out;
		run(forces);
		const { spread, out } = ring(forces);
		for (let i = 0; i < out.length; i++) {
			expect(out[i]).toBeLessThan(before[i] - 150);
			// At the ring, give or take: the push spaces them round it, and a little of it holds them out.
			expect(out[i]).toBeLessThan(spread + 230 + 120);
		}
	});

	it("draws them closer as the Pull goes up", () => {
		const at = pull => { const f = new RelmapForces(board(spots, ties), sheet(6), { pull }); run(f); return ring(f).out; };
		const loose = at(RELMAP_PULL_BASE);
		const tight = at(RELMAP_PULL_MAX);
		for (let i = 0; i < loose.length; i++) expect(tight[i]).toBeLessThan(loose[i]);
	});

	it("leaves the linked alone: nobody with a line is drawn in by it", () => {
		const forces = new RelmapForces(board(spots, ties), sheet(6));
		expect([...forces._loose].sort()).toEqual(["n4", "n5"]);
	});

	it("stops drawing somebody in once they have a line", () => {
		const graph = board(spots, ties);
		const forces = new RelmapForces(graph, sheet(6));
		forces.update({ ...graph, edges: { ...graph.edges, extra: { a: "n4", b: "n0" } } }, sheet(6));
		expect([...forces._loose]).toEqual(["n5"]);
	});

	it("gathers a board with no lines at all round its own middle, faces kept apart", () => {
		const forces = new RelmapForces(board([[5, 5], [95, 5], [5, 95], [95, 95], [50, 50]]), sheet(5));
		run(forces);
		const list = [...forces.nodes.values()];
		for (const n of list) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
		for (let i = 0; i < list.length; i++) {
			for (let j = i + 1; j < list.length; j++) {
				expect(Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y)).toBeGreaterThanOrEqual(150 - 0.5);
			}
		}
		const span = Math.max(...list.map(n => n.x)) - Math.min(...list.map(n => n.x));
		expect(span).toBeLessThan(forces.sheet.width * 0.9);
	});

	it("leaves somebody with no line where another reader put them", () => {
		const graph = board(spots, ties);
		const forces = new RelmapForces(graph, sheet(6));
		run(forces);
		forces.update({ ...graph, nodes: { ...graph.nodes, n5: { x: 99, y: 2 } } }, sheet(6));
		run(forces);
		expect(forces.spotOf("n5")).toEqual({ x: 99, y: 2 });
	});
});

// 2026-12-20: Arrange laid the web out wherever the push took it, faces and lines off the edge of the
// window. It now lays it out in what the window shows (`setView`), as far as the faces' and words' room
// allows, and settles into the new view after a pan or a zoom.
describe("RelmapForces: what the window shows", () => {
	// Ten people in a loose ring of lines, two pairs, and two with no line: fourteen, spread over the sheet.
	const ties = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 0], [10, 11]];
	const spots = [
		[10, 10], [30, 5], [60, 8], [90, 12], [95, 40], [88, 80], [60, 95], [30, 90], [5, 70], [8, 40],
		[50, 50], [55, 52], [20, 50], [80, 50],
	];
	const graph = () => board(spots, ties);
	const MARGIN = { side: 72, top: 48, bottom: 110 };

	/** Who stands outside `view` taken in by the margin, give or take `slack` pixels. */
	function outside(forces, view, slack = 4) {
		return [...forces.nodes.values()].filter(n => n.x < view.left + MARGIN.side - slack
			|| n.x > view.right - MARGIN.side + slack
			|| n.y < view.top + MARGIN.top - slack
			|| n.y > view.bottom - MARGIN.bottom + slack).length;
	}

	const middleOf = forces => {
		const list = [...forces.nodes.values()];
		return { x: list.reduce((a, n) => a + n.x, 0) / list.length, y: list.reduce((a, n) => a + n.y, 0) / list.length };
	};

	it("lays everybody out inside a view with room for them", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		const view = { left: 200, top: 100, right: 1500, bottom: 1200 };
		forces.setView(view);
		run(forces);
		expect(outside(forces, view)).toBe(0);
	});

	it("follows the view when it moves, and settles into it", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		forces.setView({ left: 0, top: 0, right: 1300, bottom: 1100 });
		run(forces);
		const moved = { left: 600, top: 400, right: 1900, bottom: 1500 };
		expect(forces.setView(moved)).toBe(true);
		expect(forces.settled).toBe(false);
		run(forces);
		const at = middleOf(forces);
		expect(Math.abs(at.x - 1250)).toBeLessThan(120);
		expect(Math.abs(at.y - 930)).toBeLessThan(120);
		expect(outside(forces, moved)).toBe(0);
	});

	it("takes a view moved a few pixels for the same one, and does not stir the web for it", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		forces.setView({ left: 200, top: 100, right: 1500, bottom: 1200 });
		run(forces);
		expect(forces.setView({ left: 205, top: 96, right: 1508, bottom: 1203 })).toBe(false);
		expect(forces.settled).toBe(true);
	});

	it("stops squeezing where the view is too small: nobody crushed, the rest spills evenly past it", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		const view = { left: 700, top: 500, right: 1100, bottom: 800 };
		forces.setView(view);
		const aim = forces._aim(forces.nodes.size);
		// Aimed past the view rather than into it: every person still gets a spring's length of room.
		expect(aim.hw * aim.hh * 4).toBeGreaterThanOrEqual(14 * 230 * 230 - 1);
		run(forces);
		const list = [...forces.nodes.values()];
		for (let i = 0; i < list.length; i++) {
			for (let j = i + 1; j < list.length; j++) {
				expect(Math.hypot(list[i].x - list[j].x, list[i].y - list[j].y)).toBeGreaterThanOrEqual(150 - 0.5);
			}
		}
		// Round the view's middle, not off to one side.
		const at = middleOf(forces);
		expect(Math.abs(at.x - 900)).toBeLessThan(150);
		expect(Math.abs(at.y - (500 + 48 + 800 - 110) / 2)).toBeLessThan(150);
	});

	it("lets a higher Pull squeeze the web into a smaller view", () => {
		const aimAt = pull => {
			const forces = new RelmapForces(graph(), sheet(14), { pull });
			forces.setView({ left: 700, top: 500, right: 1100, bottom: 800 });
			const aim = forces._aim(forces.nodes.size);
			return aim.hw * aim.hh;
		};
		expect(aimAt(RELMAP_PULL_MAX)).toBeLessThan(aimAt(RELMAP_PULL_BASE));
	});

	it("keeps to the middle of a view too small to hold its own margin", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		forces.setView({ left: 1000, top: 1000, right: 1100, bottom: 1100 });
		expect(forces._view).toEqual({ left: 1050, top: 1019, right: 1050, bottom: 1019 });
	});

	it("goes back to the layout's own middle with no view, and ignores a view that is not one", () => {
		const forces = new RelmapForces(graph(), sheet(14));
		expect(forces.setView({ left: 0, top: 0, right: Number.NaN, bottom: 10 })).toBe(false);
		expect(forces._view).toBeNull();
		forces.setView({ left: 0, top: 0, right: 1300, bottom: 1100 });
		expect(forces.setView(null)).toBe(true);
		expect(forces._aim(14)).toBeNull();
	});

	it("is handed the view by a session as it starts, and told of a new one after", () => {
		const session = new ForcesSession(graph(), sheet(14), {
			view: { left: 0, top: 0, right: 1300, bottom: 1100 }, host: () => null, paint: () => {}, rest: () => {},
		});
		expect(session.sim._view).toEqual({ left: 72, top: 48, right: 1228, bottom: 990 });
		session.run();
		session.setView({ left: 600, top: 400, right: 1900, bottom: 1500 });
		expect(session.sim._view.left).toBe(672);
		expect(session.sim.settled).toBe(true);
	});
});

// 2026-12-20: squeezed into a small view, people landed inside the outline of a group they were not in,
// and read as its people. Now nobody stands inside a group they have nothing to do with: somebody in no
// group, or in an outer group, is put out the shortest way; two families of groups are moved apart whole;
// two groups that share people are let overlap.
describe("RelmapForces: nobody inside a group they are not in", () => {
	const PLATE = plateReach({}, personReach());

	/** Who stands inside the drawn outline of a group they are not in, by more than two pixels. */
	function strays(forces, groups) {
		const { width, height } = forces.sheet;
		const placed = Object.fromEntries([...forces.nodes].map(([id, p]) => [id, { x: (p.x / width) * 100, y: (p.y / height) * 100 }]));
		const out = [];
		for (const { id: gid, outline } of groupShapes({ nodes: placed, groups }, forces.sheet)) {
			for (const [id, p] of forces.nodes) {
				if (groups[gid].members[id]) continue;
				// Somebody in a group sharing people with this one, nesting in neither, is let be.
				const family = forces._familyOfPerson.get(id);
				const nests = (x, y) => forces._within.get(x)?.includes(y) || forces._within.get(y)?.includes(x);
				const own = Object.keys(groups).filter(g => groups[g].members[id]);
				if (family !== undefined && family === forces._familyOfGroup.get(gid) && !own.every(g => nests(g, gid))) continue;
				const way = outOfOutline(outline, p, PLATE);
				if (way && Math.hypot(way.x, way.y) > 2) out.push(`${id} in ${gid}`);
			}
		}
		return out;
	}
	const members = (...ids) => Object.fromEntries(ids.map(id => [id, true]));

	describe("the way out of one outline", () => {
		const box = { shape: "box", left: 0, top: 0, right: 400, bottom: 300, cx: 200, cy: 150 };
		it("leaves a box through its nearest side, face and name plate clear by the margin", () => {
			const way = outOfOutline(box, { x: 380, y: 150 }, PLATE);
			expect(way).toEqual({ x: 400 - (380 - PLATE.left) + 10, y: 0 });
			// The other sides, longer, after it.
			const all = outlineExits(box, { x: 380, y: 150 }, PLATE);
			expect(all).toHaveLength(4);
			expect(Math.hypot(all[1].x, all[1].y)).toBeGreaterThan(Math.hypot(way.x, way.y));
		});
		it("takes somebody on the very line, to the last bit of a float, for clear of it", () => {
			const at = { x: 400 + PLATE.left + 10 - 1e-9, y: 150 };
			expect(outOfOutline(box, at, PLATE)).toBeNull();
		});
		it("leaves an oval straight out from its middle, as far as it takes", () => {
			const oval = { shape: "oval", cx: 0, cy: 0, rx: 300, ry: 200 };
			const way = outOfOutline(oval, { x: 0, y: 50 }, PLATE);
			expect(way.x).toBeCloseTo(0, 6);
			expect(way.y).toBeGreaterThan(0);
			expect(outOfOutline(oval, { x: 0, y: 50 + way.y }, PLATE)).toBeNull();
			expect(outOfOutline(oval, { x: 0, y: 50 + way.y - 2 }, PLATE)).not.toBeNull();
		});
	});

	for (const shape of ["box", "oval"]) {
		it(`puts somebody with no group out of a ${shape} they were left standing in`, () => {
			const graph = board([[40, 50], [60, 50], [50, 50]]);
			graph.groups = { g: { members: members("n0", "n1"), shape } };
			const forces = new RelmapForces(graph, sheet(3));
			expect(strays(forces, graph.groups)).toEqual(["n2 in g"]);
			run(forces);
			expect(strays(forces, graph.groups)).toEqual([]);
		});
	}

	it("keeps somebody out however small the view they are squeezed into", () => {
		const graph = board([[45, 45], [55, 45], [50, 55], [30, 50], [70, 50]], [[0, 1], [1, 2], [2, 0], [3, 0], [4, 1]]);
		graph.groups = { g: { members: members("n0", "n1", "n2"), shape: "oval" } };
		const forces = new RelmapForces(graph, sheet(5), { pull: RELMAP_PULL_MAX });
		forces.setView({ left: 500, top: 400, right: 800, bottom: 600 });
		run(forces);
		expect(strays(forces, graph.groups)).toEqual([]);
	});

	it("moves two groups that do not nest apart whole, each keeping its own shape", () => {
		const graph = board([[45, 50], [52, 50], [50, 45], [57, 45]]);
		graph.groups = { a: { members: members("n0", "n1"), shape: "box" }, b: { members: members("n2", "n3"), shape: "box" } };
		const forces = new RelmapForces(graph, sheet(4));
		const gap = (p, q) => { const a = forces.nodes.get(p); const b = forces.nodes.get(q); return [b.x - a.x, b.y - a.y]; };
		const [ax, ay] = gap("n0", "n1"); const [bx, by] = gap("n2", "n3");
		forces._keepOutOfGroups([...forces.nodes.values()], [...forces.nodes.keys()]);
		expect(gap("n0", "n1")[0]).toBeCloseTo(ax, 6); expect(gap("n0", "n1")[1]).toBeCloseTo(ay, 6);
		expect(gap("n2", "n3")[0]).toBeCloseTo(bx, 6); expect(gap("n2", "n3")[1]).toBeCloseTo(by, 6);
		run(forces);
		expect(strays(forces, graph.groups)).toEqual([]);
	});

	// 2026-12-20: kept strictly apart, two groups sharing people ("the shield wall" and "read the ground",
	// both holding Coria and Ffion) pulled each other's people to opposite ends of the board, and the group
	// round them both was stretched across it. Two such groups overlap however they are drawn: let be.
	it("lets two groups that share somebody overlap, rather than tear the group round them apart", () => {
		const graph = board([[45, 50], [50, 50], [55, 50], [52, 45], [48, 55]]);
		graph.groups = {
			crew: { members: members("n0", "n1", "n2", "n3", "n4"), shape: "oval" },
			wall: { members: members("n0", "n1", "n3"), shape: "box" },
			ground: { members: members("n1", "n2", "n4"), shape: "oval" },
		};
		const forces = new RelmapForces(graph, sheet(5));
		const before = [...forces.nodes.values()].map(p => ({ x: p.x, y: p.y }));
		forces._keepOutOfGroups([...forces.nodes.values()], [...forces.nodes.keys()]);
		[...forces.nodes.values()].forEach((p, i) => { expect(p.x).toBe(before[i].x); expect(p.y).toBe(before[i].y); });
		expect(forces._familyOfGroup.get("wall")).toBe(forces._familyOfGroup.get("ground"));
		expect(forces._familyOfGroup.get("crew")).toBe(forces._familyOfGroup.get("wall"));
	});

	it("moves a family of groups out of another family whole, keeping each one's shape", () => {
		// n2 well clear of a2, the group inside a: what moves here is the families, and nothing else.
		const graph = board([[45, 50], [52, 50], [48, 85], [50, 48], [56, 48], [53, 53]]);
		graph.groups = {
			a: { members: members("n0", "n1", "n2"), shape: "box" },
			a2: { members: members("n0", "n1"), shape: "oval" },
			b: { members: members("n3", "n4", "n5"), shape: "box" },
		};
		const forces = new RelmapForces(graph, sheet(6));
		const shape = (p, q) => { const a = forces.nodes.get(p); const b = forces.nodes.get(q); return [b.x - a.x, b.y - a.y]; };
		const was = [shape("n0", "n1"), shape("n0", "n2"), shape("n3", "n4"), shape("n3", "n5")];
		forces._keepOutOfGroups([...forces.nodes.values()], [...forces.nodes.keys()]);
		const now = [shape("n0", "n1"), shape("n0", "n2"), shape("n3", "n4"), shape("n3", "n5")];
		now.forEach(([x, y], k) => { expect(x).toBeCloseTo(was[k][0], 6); expect(y).toBeCloseTo(was[k][1], 6); });
		run(forces);
		expect(strays(forces, graph.groups)).toEqual([]);
	});

	it("puts somebody in the outer of two nested groups out of the inner one, and the inner's people stay in both", () => {
		const graph = board([[45, 50], [55, 50], [50, 50], [50, 30]]);
		graph.groups = {
			outer: { members: members("n0", "n1", "n2", "n3"), shape: "box" },
			inner: { members: members("n0", "n1"), shape: "box" },
		};
		const forces = new RelmapForces(graph, sheet(4));
		expect(strays(forces, graph.groups)).toEqual(["n2 in inner"]);
		run(forces);
		expect(strays(forces, graph.groups)).toEqual([]);
	});

	it("never moves a group's own people out of it, nor anybody another reader put where they stand", () => {
		const graph = board([[40, 50], [60, 50], [50, 50]]);
		graph.groups = { g: { members: members("n0", "n1"), shape: "box" } };
		const forces = new RelmapForces(graph, sheet(3));
		forces.update({ ...graph, nodes: { ...graph.nodes, n2: { x: 50, y: 51 } } }, sheet(3));
		run(forces);
		expect(forces.spotOf("n2")).toEqual({ x: 50, y: 51 });
		// And not a reason to give the web more room, which would not move them either (`GROUP_ROOM`).
		expect(forces._keepOutOfGroups([...forces.nodes.values()], [...forces.nodes.keys()])).toBe(false);
	});

	it("says when somebody it may move is still standing in a group when it has done", () => {
		const graph = board([[40, 50], [60, 50], [50, 50]]);
		graph.groups = { g: { members: members("n0", "n1"), shape: "box" } };
		const forces = new RelmapForces(graph, sheet(3));
		// One call moves nobody further than its step, and the way out of this box is longer than that.
		const list = [...forces.nodes.values()]; const ids = [...forces.nodes.keys()];
		expect(forces._keepOutOfGroups(list, ids)).toBe(true);
		run(forces);
		expect(forces._keepOutOfGroups([...forces.nodes.values()], [...forces.nodes.keys()])).toBe(false);
	});

	// 2026-12-20: two groups sharing a person, drawn as ovals, put each other's people out of each other one
	// at a time, each stretching its own oval over the other's people, until the board was thousands of
	// pixels across. Whatever the groups ask, nobody may be carried further than the fence.
	it("never carries the board off, whatever two groups that share somebody ask", () => {
		const spots = [[50, 50], [40, 45], [42, 55], [58, 45], [60, 55], [50, 40], [50, 60], [45, 50], [55, 50]];
		const graph = board(spots, [[0, 1], [0, 3], [1, 3], [2, 4], [7, 8]]);
		graph.groups = {
			a: { members: members("n0", "n1", "n2", "n7"), shape: "oval" },
			b: { members: members("n0", "n3", "n4", "n8"), shape: "oval" },
			c: { members: members("n5", "n6"), shape: "box" },
		};
		const forces = new RelmapForces(graph, sheet(9), { pull: 150 });
		forces.setView({ left: 600, top: 500, right: 900, bottom: 900 });
		let ticks = 0;
		while (forces.tick() && ticks < 2000) ticks++;
		const fence = forces._groupFence(forces.nodes.size);
		const slack = 400;
		for (const p of forces.nodes.values()) {
			expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
			expect(p.x).toBeGreaterThan(fence.left - slack); expect(p.x).toBeLessThan(fence.right + slack);
			expect(p.y).toBeGreaterThan(fence.top - slack); expect(p.y).toBeLessThan(fence.bottom + slack);
		}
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

	// The window starts Arrange with `setView` and runs the forces only where that did not: a new view
	// that ran them and a run after it settled and repainted twice in a host with no frames.
	it("answers whether a new view ran the forces, and runs them once for it", () => {
		const calls = [];
		const session = new ForcesSession(graph(), sheet(3), {
			host: () => null, paint: () => calls.push("paint"), rest: () => calls.push("rest"),
		});
		const view = { left: 0, top: 0, right: 1300, bottom: 1100 };
		expect(session.setView(view)).toBe(true);
		expect(calls).toEqual(["paint", "rest"]);
		expect(session.setView(view)).toBe(false);
		expect(calls).toEqual(["paint", "rest"]);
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
