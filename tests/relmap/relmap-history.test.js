import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
	RELMAP_COALESCE_MS, RELMAP_HISTORY_MAX, RelmapHistory, describeWrite, forgetAllHistory,
	flushHeldEdits, forgetHistory, historyFor, holdEditsBack, ontoGone, stepBoard, stepPatch, writeToBoard,
} from "../../module/relmap/relmap-history.js";
import {
	addChipPatch, addEdgePatch, addNodePatch, dropEdgePatch, dropNodePatch, edgePatch, nodeChipsPatch,
	nodePatch, normalizeGraph, relmapPath,
} from "../../module/relmap/relmap-store.js";

// TAKING A CHANGE BACK ON THE RELATIONSHIP MAP.
//
// The thing this file is really holding is the decision at the head of relmap-history.js: an undo
// here is a REVERSING WRITE of leaf paths, not a saved copy of the board written back over
// everybody else's evening. So most of what is asserted below is about a step recorded against one
// board and applied against a DIFFERENT one — the board as four people at a table left it while the
// reader was deciding to press undo.

const PREFIX = relmapPath();

/** Two people and one line between them. */
function graph(over = {}) {
	return normalizeGraph({
		nodes: {
			elena: { uuid: "Actor.a1", name: "Elena", img: "e.webp", x: 20, y: 30 },
			stefan: { uuid: "Actor.b2", name: "Stefan", img: "s.webp", x: 70, y: 30 },
		},
		// ⚠ THE LINE CARRIES A SIZE OF ITS OWN, which is not decoration in a fixture. Putting a
		// rubbed-out line back is a deep comparison against every field an edge has, so a field
		// added to the store and forgotten in `addEdgePatch` fails HERE -- the line comes back
		// looking right and set in the ordinary size, with nothing else in the suite to notice.
		edges: { link1: { a: "elena", b: "stefan", label: "exes", ink: "rose", size: 18 } },
		...over,
	});
}

/** What the board looks like once a patch has landed on it, near enough for these tests: the
 * document's own merge, spelled out. Only the `-=` deletion form, which is what this suite's core
 * generation produces; the v14 form has its own test below. */
function afterPatch(graph, patch) {
	const next = foundry.utils.deepClone(graph);
	for (const [key, value] of Object.entries(patch)) {
		const parts = key.slice(`${PREFIX}.`.length).split(".");
		const leaf = parts[parts.length - 1];
		if (leaf.startsWith("-=")) {
			delete next[parts[0]][leaf.slice(2)];
			continue;
		}
		if (parts.length === 1) { next[parts[0]] = value; continue; }
		const [kind, id, field] = parts;
		next[kind][id] ??= {};
		next[kind][id][field] = value;
	}
	return normalizeGraph(next);
}

/** `afterPatch` for leaves at any depth (a person's chips, `nodes.<id>.chips.<chip>`), as core merges them. */
function mergePatch(graph, patch) {
	const next = foundry.utils.deepClone(graph);
	for (const [key, value] of Object.entries(patch ?? {})) {
		const parts = key.slice(`${PREFIX}.`.length).split(".");
		const leaf = parts.pop();
		let at = next;
		for (const part of parts) at = at[part] ??= {};
		if (leaf.startsWith("-=")) delete at[leaf.slice(2)];
		else at[leaf] = value;
	}
	return normalizeGraph(next);
}

describe("what one write does, and what would put it back", () => {
	it("puts a moved portrait back where it was found", () => {
		const before = graph();
		const patch = nodePatch("elena", { x: 80, y: 90 });
		const change = describeWrite(before, patch);
		const after = afterPatch(before, patch);
		expect(after.nodes.elena.x).toBe(80);

		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.nodes.elena.x).toBe(20);
		expect(back.nodes.elena.y).toBe(30);
		// And nobody else was touched on the way.
		expect(back.nodes.stefan).toEqual(before.nodes.stefan);
	});

	// THE TEST THE WHOLE DESIGN EXISTS FOR. A step that saved the graph would put this board back
	// as it was including Stefan, who somebody else moved in the meantime.
	it("leaves alone what somebody else changed while the reader was deciding", () => {
		const before = graph();
		const change = describeWrite(before, nodePatch("elena", { x: 80, y: 90 }));
		// Elena moved, and then somebody at the far end of the table moved Stefan and drew a line.
		let live = afterPatch(before, nodePatch("elena", { x: 80, y: 90 }));
		live = afterPatch(live, nodePatch("stefan", { x: 5, y: 5 }));
		live = afterPatch(live, addEdgePatch("link2", { a: "elena", b: "stefan", label: "rivals" }));

		const back = afterPatch(live, stepPatch(live, change.back));
		expect(back.nodes.elena.x).toBe(20);
		expect(back.nodes.stefan.x).toBe(5);
		expect(back.edges.link2.label).toBe("rivals");
	});

	it("puts a caption back, and only the fields that were written", () => {
		const before = graph();
		const change = describeWrite(before, edgePatch("link1", { label: "friends" }));
		const after = afterPatch(before, edgePatch("link1", { label: "friends" }));

		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.edges.link1.label).toBe("exes");
		expect(back.edges.link1.ink).toBe("rose");
	});
});

describe("the label under a person's name", () => {
	// ⚠ ONLY UNDOABLE BECAUSE `normalizeGraph` EMITS IT ON EVERYBODY. `describeWrite` gives up on a
	// field it cannot read the old value of, so a label absent from the read was a write nobody could
	// take back, with nothing anywhere to say so.
	it("takes a label back off, and puts a changed one back as it was", () => {
		const before = graph();
		const written = nodePatch("elena", { subtitle: "Iron Knight" });
		const change = describeWrite(before, written);
		expect(change).toBeTruthy();
		const after = afterPatch(before, written);
		expect(after.nodes.elena.subtitle).toBe("Iron Knight");
		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.nodes.elena.subtitle).toBe("");

		const again = describeWrite(after, nodePatch("elena", { subtitle: "Deceased" }));
		const later = afterPatch(after, nodePatch("elena", { subtitle: "Deceased" }));
		expect(afterPatch(later, stepPatch(later, again.back)).nodes.elena.subtitle).toBe("Iron Knight");
	});

	it("brings somebody's label back with them when their removal is undone", () => {
		const before = afterPatch(graph(), nodePatch("elena", { subtitle: "Deceased" }));
		const patch = dropNodePatch(before, "elena");
		const change = describeWrite(before, patch);
		const gone = afterPatch(before, patch);
		expect(gone.nodes.elena).toBeUndefined();
		const back = afterPatch(gone, stepPatch(gone, change.back));
		expect(back.nodes.elena.subtitle).toBe("Deceased");
	});
});

describe("making and unmaking", () => {
	it("takes a newly added person off again", () => {
		const before = graph();
		const patch = addNodePatch("dam1", { uuid: "Actor.c3", name: "Damon", x: 50, y: 50 });
		const change = describeWrite(before, patch);
		const after = afterPatch(before, patch);
		expect(after.nodes.dam1.name).toBe("Damon");

		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.nodes.dam1).toBeUndefined();
		expect(Object.keys(back.nodes).sort()).toEqual(["elena", "stefan"]);
	});

	// ⚠ THE LINES DRAWN TO THEM SINCE COME OFF TOO. The step names only the person, because when it
	// was recorded that was all there was; the patch is built against the board as it stands.
	it("takes the lines somebody drew to them in the meantime off with them", () => {
		const before = graph();
		const patch = addNodePatch("dam1", { uuid: "Actor.c3", name: "Damon", x: 50, y: 50 });
		const change = describeWrite(before, patch);
		let live = afterPatch(before, patch);
		live = afterPatch(live, addEdgePatch("link9", { a: "dam1", b: "stefan", label: "brothers" }));

		const written = stepPatch(live, change.back);
		expect(Object.keys(written).sort()).toEqual([
			`${PREFIX}.edges.-=link9`, `${PREFIX}.nodes.-=dam1`,
		].sort());
		const back = afterPatch(live, written);
		expect(back.nodes.dam1).toBeUndefined();
		expect(back.edges.link9).toBeUndefined();
		expect(back.edges.link1.label).toBe("exes");
	});

	it("puts a person back whole, with every line that came off with them", () => {
		const before = graph();
		const patch = dropNodePatch(before, "elena");
		const change = describeWrite(before, patch);
		const after = afterPatch(before, patch);
		expect(after.nodes.elena).toBeUndefined();
		expect(after.edges.link1).toBeUndefined();

		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.nodes.elena).toEqual(before.nodes.elena);
		expect(back.edges.link1).toEqual(before.edges.link1);
	});

	it("draws a rubbed-out line again, exactly as it was", () => {
		const before = graph();
		const change = describeWrite(before, dropEdgePatch("link1"));
		const after = afterPatch(before, dropEdgePatch("link1"));

		const back = afterPatch(after, stepPatch(after, change.back));
		expect(back.edges.link1).toEqual(before.edges.link1);
	});

	it("goes forward again as well as back", () => {
		const before = graph();
		const change = describeWrite(before, dropEdgePatch("link1"));
		const after = afterPatch(before, dropEdgePatch("link1"));
		const back = afterPatch(after, stepPatch(after, change.back));

		const again = afterPatch(back, stepPatch(back, change.forward));
		expect(again.edges.link1).toBeUndefined();
	});
});

// EVERY ONE OF THESE IS THE BOARD MOVING ON UNDER A STEP, and in every one of them the answer is to
// leave that part out rather than write it.
describe("a board that has moved on underneath the step", () => {
	// ⚠ THE ONE THAT WOULD SHOW. A leaf write creates whatever is missing along its path, so putting
	// `nodes.elena.x` back for somebody taken off the map would put a nameless, faceless portrait on
	// the board holding nothing but coordinates.
	it("refuses to half-create somebody who has been taken off the map", () => {
		const before = graph();
		const change = describeWrite(before, nodePatch("elena", { x: 80, y: 90 }));
		const live = afterPatch(before, dropNodePatch(before, "elena"));

		expect(stepPatch(live, change.back)).toBeNull();
	});

	it("leaves out a line whose other end has left the board", () => {
		const before = graph();
		const change = describeWrite(before, dropNodePatch(before, "elena"));
		// Elena went, and then somebody took Stefan off too.
		let live = afterPatch(before, dropNodePatch(before, "elena"));
		live = afterPatch(live, dropNodePatch(live, "stefan"));

		const back = afterPatch(live, stepPatch(live, change.back));
		expect(back.nodes.elena).toEqual(before.nodes.elena);
		expect(back.edges.link1).toBeUndefined();
	});

	// AUDIT 2026-11-02: Elena taken off, put on again by somebody else (a new id), then the removal
	// undone. Re-made, the same actor stood on the board twice. Her line goes onto the Elena standing.
	it("puts nobody on twice: what comes back about them goes onto the one already standing", () => {
		const before = graph();
		const change = describeWrite(before, dropNodePatch(before, "elena"));
		let live = afterPatch(before, dropNodePatch(before, "elena"));
		live = afterPatch(live, addNodePatch("elena2", { uuid: "Actor.a1", name: "Elena", x: 5, y: 5 }));

		const back = afterPatch(live, stepPatch(live, change.back));
		expect(Object.values(back.nodes).filter(node => node.uuid === "Actor.a1")).toHaveLength(1);
		expect(back.nodes.elena).toBeUndefined();
		expect(back.edges.link1).toMatchObject({ a: "elena2", b: "stefan", label: "exes" });
	});

	it("puts back the label and chips of somebody it does not re-make, under none written since", () => {
		const raw = {
			chips: { noble: { name: "Noble" } },
			nodes: {
				elena: { uuid: "Actor.a1", name: "Elena", x: 20, y: 30, subtitle: "Iron Knight", note: "Old", chips: { noble: true } },
				stefan: { uuid: "Actor.b2", name: "Stefan", x: 70, y: 30 },
			},
		};
		const before = graph(raw);
		const change = describeWrite(before, dropNodePatch(before, "elena"));
		let live = mergePatch(before, dropNodePatch(before, "elena"));
		live = mergePatch(live, addNodePatch("elena2", { uuid: "Actor.a1", name: "Elena", x: 5, y: 5, note: "New" }));

		const back = mergePatch(live, stepPatch(live, change.back));
		expect(back.nodes.elena2.subtitle).toBe("Iron Knight");
		expect(back.nodes.elena2.note).toBe("New");
		expect(back.nodes.elena2.chips).toEqual({ noble: true });
	});

	it("has nothing to rub out twice", () => {
		const before = graph();
		const change = describeWrite(before, dropEdgePatch("link1"));
		const live = afterPatch(before, dropEdgePatch("link1"));

		expect(stepPatch(live, change.forward)).toBeNull();
	});

	// Two people pressing Delete on the same person is not an error, and what both of them wanted
	// has happened. There is simply nothing left to put back.
	it("records a deletion of somebody already gone with nothing to restore", () => {
		const before = graph();
		const change = describeWrite(before, dropEdgePatch("gone1"));
		expect(change.forward.drop).toEqual([{ kind: "edges", id: "gone1" }]);
		expect(change.back.make).toEqual([]);
	});
});

describe("a chip first defined by the step being undone", () => {
	const wearDead = id => ({ ...addChipPatch("dead", { name: "Dead" }), ...nodeChipsPatch(id, ["dead"]) });

	it("is rubbed out with the step when only the people it put it on wear it", () => {
		const before = graph();
		const change = describeWrite(before, wearDead("elena"));
		const live = mergePatch(before, wearDead("elena"));
		const back = mergePatch(live, stepPatch(live, change.back));
		expect(back.chips.dead).toBeUndefined();
		expect(back.nodes.elena.chips).toEqual({});
	});

	// REVIEW 2026-11-08: the Dead chip defined by a seating, then kept current on somebody else.
	// Undoing the seating took it off them too.
	it("stays on whoever has been given it since, and only comes off the people the step put it on", () => {
		const before = graph();
		const change = describeWrite(before, wearDead("elena"));
		let live = mergePatch(before, wearDead("elena"));
		live = mergePatch(live, nodeChipsPatch("stefan", ["dead"]));
		const back = mergePatch(live, stepPatch(live, change.back));
		expect(back.chips.dead).toMatchObject({ name: "Dead" });
		expect(back.nodes.elena.chips).toEqual({});
		expect(back.nodes.stefan.chips).toEqual({ dead: true });
	});
});

describe("what it refuses to record at all", () => {
	// A half-invertible step is an undo button that does most of what it says, which is worse than
	// one that was never offered.
	it("refuses a patch that reaches outside this map's flag", () => {
		expect(describeWrite(graph(), { name: "Elsewhere" })).toBeNull();
		expect(describeWrite(graph(), { "flags.core.sheetClass": "x" })).toBeNull();
	});

	it("refuses a write of a whole half of the graph", () => {
		expect(describeWrite(graph(), { [`${PREFIX}.nodes`]: {} })).toBeNull();
	});

	it("refuses a field this map does not keep", () => {
		expect(describeWrite(graph(), { [`${PREFIX}.nodes.elena.wat`]: 1 })).toBeNull();
	});

	it("refuses an id it would never have written", () => {
		expect(describeWrite(graph(), { [`${PREFIX}.nodes.Actor.a1.x`]: 1 })).toBeNull();
	});

	it("has nothing to say about an empty patch", () => {
		expect(describeWrite(graph(), {})).toBeNull();
		expect(describeWrite(graph(), null)).toBeNull();
	});
});

// The two live cores spell a deletion differently, and a reader that knows only one of them reads
// the other as an ordinary write of `null` — which an undo would then put INTO the document.
describe("both spellings of a deletion", () => {
	const generation = globalThis.game?.release?.generation;
	beforeEach(() => { globalThis.game = { ...globalThis.game, release: { generation: 14 } }; });
	afterEach(() => {
		if (globalThis.game?.release) globalThis.game.release.generation = generation;
	});

	it("reads a v14 ForcedDeletion as a deletion and not as a write", () => {
		const before = graph();
		const patch = dropEdgePatch("link1");
		const [[key, value]] = Object.entries(patch);
		expect(key).toBe(`${PREFIX}.edges.link1`);
		expect(value).toBeInstanceOf(foundry.data.operators.ForcedDeletion);

		const change = describeWrite(before, patch);
		expect(change.forward.drop).toEqual([{ kind: "edges", id: "link1" }]);
		expect(change.back.make[0].data.label).toBe("exes");
	});

	it("reads a v13 -= leaf the same way", () => {
		globalThis.game.release.generation = 13;
		const change = describeWrite(graph(), dropEdgePatch("link1"));
		expect(change.forward.drop).toEqual([{ kind: "edges", id: "link1" }]);
		expect(change.back.make[0].data.label).toBe("exes");
	});
});

describe("the stack itself", () => {
	const change = () => describeWrite(graph(), nodePatch("elena", { x: 80 }));

	it("keeps at least the twenty states that were asked for", () => {
		expect(RELMAP_HISTORY_MAX).toBeGreaterThanOrEqual(20);
	});

	it("drops the oldest once it is full, and never grows past the cap", () => {
		const history = new RelmapHistory({ max: 3 });
		for (const label of ["a", "b", "c", "d"]) history.record({ ...change(), label });
		expect(history.depth).toBe(3);
		expect(history.undoLabel).toBe("d");
		history.commitUndo();
		history.commitUndo();
		history.commitUndo();
		expect(history.canUndo).toBe(false);
	});

	it("moves a change across on an undo, and back again on a redo", () => {
		const history = new RelmapHistory();
		history.record({ ...change(), label: "moving someone" });
		expect(history.canUndo).toBe(true);
		expect(history.canRedo).toBe(false);

		history.commitUndo();
		expect(history.canUndo).toBe(false);
		expect(history.canRedo).toBe(true);
		expect(history.redoLabel).toBe("moving someone");

		history.commitRedo();
		expect(history.canUndo).toBe(true);
		expect(history.canRedo).toBe(false);
	});

	// A change made after an undo is a new branch, and there is no longer one "again" to put back.
	it("forgets what was undone the moment a new change is made", () => {
		const history = new RelmapHistory();
		history.record({ ...change(), label: "a" });
		history.commitUndo();
		expect(history.canRedo).toBe(true);
		history.record({ ...change(), label: "b" });
		expect(history.canRedo).toBe(false);
	});

	it("has nothing to hand back when it is empty", () => {
		const history = new RelmapHistory();
		expect(history.peekUndo()).toBeNull();
		expect(history.peekRedo()).toBeNull();
		expect(history.commitUndo()).toBeNull();
		expect(history.undoLabel).toBe("");
	});
});

// ⚠ ONE BOARD OPEN IN TWO VIEWS (the steading sheet's tab and the map window) IS ONE HISTORY, so the
// word that it has moved, and the one-step-at-a-time guard, are the history's and not a window's.
describe("every view of one board", () => {
	const change = () => describeWrite(graph(), nodePatch("elena", { x: 80 }));

	it("tells every listener when either stack moves, and stops telling one that has left", () => {
		const history = new RelmapHistory();
		const here = vi.fn();
		const there = vi.fn();
		history.subscribe(here);
		const leave = history.subscribe(there);
		history.record({ ...change(), label: "a" });
		expect(here).toHaveBeenCalledTimes(1);
		expect(there).toHaveBeenCalledWith(history);
		history.commitUndo();
		history.commitRedo();
		expect(here).toHaveBeenCalledTimes(3);
		leave();
		history.clear();
		expect(here).toHaveBeenCalledTimes(4);
		expect(there).toHaveBeenCalledTimes(3);
	});

	it("says nothing when nothing moved", () => {
		const history = new RelmapHistory();
		const told = vi.fn();
		history.subscribe(told);
		history.commitUndo();
		history.commitRedo();
		history.record({});
		expect(told).not.toHaveBeenCalled();
	});

	it("takes one step at a time, from whichever view asks", async () => {
		const history = new RelmapHistory();
		let land;
		const first = history.step(() => new Promise(done => { land = done; }));
		expect(history.stepping).toBe(true);
		const second = vi.fn(async () => true);
		expect(await history.step(second)).toBe(false);
		expect(second).not.toHaveBeenCalled();
		land(true);
		expect(await first).toBe(true);
		expect(history.stepping).toBe(false);
		expect(await history.step(second)).toBe(true);
	});

	it("lets go of the guard when a step fails", async () => {
		const history = new RelmapHistory();
		await expect(history.step(async () => { throw new Error("refused"); })).rejects.toThrow("refused");
		expect(history.stepping).toBe(false);
		expect(await history.step(async () => true)).toBe(true);
	});
});

// ⚠ WITHOUT THIS, TYPING FILLS THE HISTORY: the tie bar writes a caption within a breath of the
// last keystroke, so one phrase is half a dozen writes and twenty steps of real work fall off the
// end of the stack while somebody names a line.
describe("a burst that the reader means as one change", () => {
	let clock;
	const history = () => new RelmapHistory({ now: () => clock });
	const typed = (label) => ({
		...describeWrite(graph(), edgePatch("link1", { label })),
		label: "changing a line",
		coalesce: "edge:link1",
	});

	beforeEach(() => { clock = 1000; });

	it("folds writes to the same thing into one step", () => {
		const stack = history();
		stack.record(typed("f"));
		clock += 200;
		stack.record(typed("fri"));
		clock += 200;
		stack.record(typed("friends"));
		expect(stack.depth).toBe(1);
	});

	// The point of folding is that one press gets back to before the burst STARTED.
	it("keeps the state from before the burst, and replays all of it forward", () => {
		const before = graph();
		const stack = history();
		stack.record(typed("f"));
		clock += 200;
		stack.record(typed("friends"));

		const after = afterPatch(before, edgePatch("link1", { label: "friends" }));
		const back = afterPatch(after, stepPatch(after, stack.peekUndo().back));
		expect(back.edges.link1.label).toBe("exes");

		const again = afterPatch(back, stepPatch(back, stack.peekUndo().forward));
		expect(again.edges.link1.label).toBe("friends");
	});

	// ⚠ A COALESCE KEY NAMES A GESTURE, NOT A FIELD. The tie bar keys every press on a line as
	// `edge:<id>`, so recolouring a line and then dashing it within a breath is ONE step made of two
	// DIFFERENT fields. An undo that remembered only the first write's `back` put the colour back,
	// left the dashes standing, and told the reader it had taken the whole change back.
	it("puts back every field the burst touched, and not only the first", () => {
		const before = graph();
		const stack = history();
		const one = edgePatch("link1", { ink: "slate" });
		stack.record({ ...describeWrite(before, one), coalesce: "edge:link1" });
		const mid = afterPatch(before, one);
		clock += 200;
		const two = edgePatch("link1", { dash: "dotted" });
		stack.record({ ...describeWrite(mid, two), coalesce: "edge:link1" });
		const after = afterPatch(mid, two);
		expect(stack.depth).toBe(1);

		const back = afterPatch(after, stepPatch(after, stack.peekUndo().back));
		expect(back.edges.link1.ink).toBe(before.edges.link1.ink);
		expect(back.edges.link1.dash).toBe(before.edges.link1.dash);

		const again = afterPatch(back, stepPatch(back, stack.peekUndo().forward));
		expect(again.edges.link1.ink).toBe("slate");
		expect(again.edges.link1.dash).toBe("dotted");
	});

	// And the field written twice INSIDE the burst still goes back the whole way, which is what
	// says the fold keeps the EARLIEST value rather than merely the latest one it has not seen.
	it("goes back past every value a field held during the burst", () => {
		const before = graph();
		const stack = history();
		let at = before;
		for (const ink of ["green", "ochre", "crimson"]) {
			const patch = edgePatch("link1", { ink });
			stack.record({ ...describeWrite(at, patch), coalesce: "edge:link1" });
			at = afterPatch(at, patch);
			clock += 200;
		}
		expect(stack.depth).toBe(1);
		const back = afterPatch(at, stepPatch(at, stack.peekUndo().back));
		expect(back.edges.link1.ink).toBe("rose");
	});

	it("starts a new step once the reader has stopped for a moment", () => {
		const stack = history();
		stack.record(typed("f"));
		clock += RELMAP_COALESCE_MS + 1;
		stack.record(typed("friends"));
		expect(stack.depth).toBe(2);
	});

	it("never folds two different things together", () => {
		const stack = history();
		stack.record(typed("f"));
		stack.record({ ...typed("x"), coalesce: "edge:link2" });
		expect(stack.depth).toBe(2);
	});

	// A drag passes no key at all, because a drag is one gesture already and two deliberate drags a
	// second apart are two changes.
	it("never folds a change that did not ask to be folded", () => {
		const stack = history();
		const moved = () => ({
			...describeWrite(graph(), nodePatch("elena", { x: 80 })), label: "moving someone",
		});
		stack.record(moved());
		stack.record(moved());
		expect(stack.depth).toBe(2);
	});

	// ⚠ A CHANGE AFTER AN UNDO IS A STEP OF ITS OWN. Caption a line, nudge somebody, undo the nudge,
	// recolour the line inside the caption's breath: folded into the caption, one press would take back
	// the caption and the colour together, where without the undo the nudge kept them two steps. And the
	// nudge left on the redo stack would be a step the reader already took back.
	it("never folds a change made after an undo into the step below it", () => {
		const stack = history();
		const caption = stack.record(typed("f"));
		clock += 200;
		stack.record({ ...describeWrite(graph(), nodePatch("elena", { x: 80 })), coalesce: "node:elena" });
		stack.commitUndo();
		expect(stack.canRedo).toBe(true);
		clock += 200;
		stack.record(typed("friends"));
		expect(stack.depth).toBe(2);
		expect(stack.peekUndo()).not.toBe(caption);
		expect(stack.canRedo).toBe(false);
	});
});

// One map is several named boards on several pages, and the reader flicks between them with the tab
// strip. A history shared by all of them would make undo mean "take back whatever I last did,
// wherever I did it".
describe("one history per board", () => {
	beforeEach(() => forgetAllHistory());
	afterEach(() => forgetAllHistory());

	it("hands the same board the same history, and a different board a different one", () => {
		const one = { uuid: "JournalEntry.m1.JournalEntryPage.p1" };
		const two = { uuid: "JournalEntry.m1.JournalEntryPage.p2" };
		expect(historyFor(one)).toBe(historyFor(one));
		expect(historyFor(one)).not.toBe(historyFor(two));
	});

	it("forgets a board that has been rubbed out", () => {
		const page = { uuid: "JournalEntry.m1.JournalEntryPage.p1" };
		const kept = historyFor(page);
		forgetHistory(page);
		expect(historyFor(page)).not.toBe(kept);
	});

	// A handle with no uuid is one nothing could find again; it must not end up sharing a stack with
	// every other such handle under the key `undefined`.
	it("never shares a history between two nameless handles", () => {
		expect(historyFor(null)).not.toBe(historyFor(null));
		expect(historyFor({})).not.toBe(historyFor({}));
	});

	// A write tracked on a nameless handle has to be found by the step that waits for it.
	it("hands one nameless handle the same history each time", () => {
		const handle = {};
		expect(historyFor(handle)).toBe(historyFor(handle));
	});
});

describe("the writes a board is waiting on", () => {
	it("holds each until it lands, from whichever view sent it, and lets it go either way", async () => {
		const history = new RelmapHistory();
		expect(history.landed()).toBeUndefined();
		let land;
		let fail;
		const ok = history.track(new Promise(done => { land = done; }));
		const bad = history.track(new Promise((_, no) => { fail = no; }));
		bad.catch(() => {});
		expect(history.writing).toBe(2);
		const all = history.landed();
		land(true);
		fail(new Error("refused"));
		await all;
		await ok;
		await Promise.resolve();
		expect(history.writing).toBe(0);
	});
});

describe("edits held back by a view, written before any view steps", () => {
	it("writes every view showing the board, in turn, and none showing another", async () => {
		const board = { uuid: "JournalEntry.m.JournalEntryPage.p" };
		const other = { uuid: "JournalEntry.m.JournalEntryPage.q" };
		const wrote = [];
		const views = [
			{ board: () => board, flush: async () => { await Promise.resolve(); wrote.push("first"); } },
			{ board: () => ({ uuid: board.uuid }), flush: async () => wrote.push("second") },
			{ board: () => other, flush: async () => wrote.push("other") },
		];
		const release = views.map(view => holdEditsBack(view));
		try {
			await flushHeldEdits(board, { skip: null });
			expect(wrote).toEqual(["first", "second"]);
			wrote.length = 0;
			await flushHeldEdits(board, { skip: views[0] });
			expect(wrote).toEqual(["second"]);
		} finally {
			release.forEach(off => off());
		}
		wrote.length = 0;
		await flushHeldEdits(board);
		expect(wrote).toEqual([]);
	});
});

// ONE WRITE PATH AND ONE STEP FOR EVERY VIEW OF A BOARD. The window and the Scene layer each had a
// copy of both, and the copies had drifted: the window waited for the writes in the air BEFORE it
// flushed the other views, so a write one of their flushes started was still on its way when the step
// peeked at the stack.
describe("a board's one write path and one step, shared by every view", () => {
	beforeEach(() => forgetAllHistory());
	afterEach(() => forgetAllHistory());

	/** A board whose writes land when the test says so. */
	function board(uuid = "JournalEntry.m.JournalEntryPage.p") {
		const flag = graph();
		const doc = {
			uuid,
			updates: [],
			getFlag: () => flag,
			land: null,
			update(patch) {
				doc.updates.push(patch);
				return new Promise(done => { doc.land = done; });
			},
		};
		return doc;
	}

	it("waits for a write another view's flush starts, after every view has flushed", async () => {
		const doc = board();
		const order = [];
		// A view whose flush only STARTS its write, as a bar's caption does on its blur.
		const off = holdEditsBack({
			board: () => doc,
			flush: () => {
				writeToBoard(doc, nodePatch("elena", { subtitle: "Iron Knight" })).then(() => order.push("landed"));
				order.push("other view flushed");
			},
		});
		vi.spyOn(historyFor(doc), "walk").mockImplementation(async () => {
			order.push("walk");
			return { outcome: "nothing", entry: null };
		});
		try {
			const step = stepBoard(doc, "back", { flush: async () => { order.push("own flushed"); }, write: async () => true });
			await new Promise(done => setTimeout(done, 0));
			expect(order).toEqual(["own flushed", "other view flushed"]);
			doc.land(doc);
			await step;
			expect(order).toEqual(["own flushed", "other view flushed", "landed", "walk"]);
		} finally {
			off();
		}
	});

	it("takes the step through the view's own write, remembering nothing, and commits it", async () => {
		const doc = board();
		doc.update = patch => { doc.updates.push(patch); return Promise.resolve(doc); };
		await writeToBoard(doc, nodePatch("elena", { x: 50 }), { label: "moving Elena" });
		const history = historyFor(doc);
		expect(history.undoLabel).toBe("moving Elena");
		const write = vi.fn(patch => writeToBoard(doc, patch, { remember: false }));
		expect(await stepBoard(doc, "back", { write })).toBe(true);
		expect(write).toHaveBeenCalledTimes(1);
		expect(doc.updates).toHaveLength(2);
		expect(history.canUndo).toBe(false);
		expect(history.canRedo).toBe(true);
	});

	it("keeps every write until it lands, from the moment it is asked for", async () => {
		const doc = board();
		const written = writeToBoard(doc, nodePatch("elena", { x: 50 }));
		expect(historyFor(doc).writing).toBe(1);
		doc.land(doc);
		expect(await written).toBe(true);
		expect(historyFor(doc).writing).toBe(0);
		expect(historyFor(doc).depth).toBe(1);
	});

	// ⚠ A leaf written onto somebody another reader has taken off stands them up again, nameless.
	it("refuses a write onto somebody who has gone, and says so to the view", async () => {
		const doc = board();
		const onGone = vi.fn();
		const onSend = vi.fn();
		expect(await writeToBoard(doc, nodePatch("ghost", { x: 50 }), { onto: { kind: "nodes", id: "ghost" }, onGone, onSend })).toBe(false);
		expect(onGone).toHaveBeenCalledTimes(1);
		expect(onSend).not.toHaveBeenCalled();
		expect(doc.updates).toEqual([]);
		expect(ontoGone(graph(), { kind: "nodes", ids: ["elena", "ghost"] })).toBe(true);
		expect(ontoGone(graph(), { kind: "nodes", ids: ["elena", "stefan"] })).toBe(false);
		expect(ontoGone(graph(), null)).toBe(false);
	});

	it("hands a refused write to the view's own words, or throws it where the view has none", async () => {
		const doc = board();
		const refused = new Error("refused");
		doc.update = () => Promise.reject(refused);
		const onFail = vi.fn();
		expect(await writeToBoard(doc, nodePatch("elena", { x: 50 }), { onFail })).toBe(false);
		expect(onFail).toHaveBeenCalledWith(refused);
		await expect(writeToBoard(doc, nodePatch("elena", { x: 50 }))).rejects.toBe(refused);
		expect(historyFor(doc).canUndo).toBe(false);
	});

	it("writes nothing, and keeps nothing, with no board or no patch", async () => {
		expect(await writeToBoard(null, nodePatch("elena", { x: 50 }))).toBe(false);
		const doc = board();
		expect(await writeToBoard(doc, null)).toBe(false);
		expect(historyFor(doc).writing).toBe(0);
	});
});
