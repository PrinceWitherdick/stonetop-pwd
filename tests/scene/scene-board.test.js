// The Scene's board: the pure parts. What the canvas draws is built by board-plan.js from the same
// geometry the window uses; what it looks like is read off the stylesheet by board-style.js; which
// board a Scene shows, and where on it the sheet lies, is scene-board.js.

import { afterEach, describe, expect, it } from "vitest";
import { normalizeGraph } from "../../module/relmap/relmap-store.js";
import { boardMetrics, curveWithGap, edgeCurve, gapCuts, gapPath, gapRuns } from "../../module/utils/relmap-geometry.js";
import { boardPlan, litLines, planExtent, sayOnPlan } from "../../module/scene/board-plan.js";
import { cssColour, cssDashes, cssPx } from "../../module/scene/board-style.js";
import {
	convertedPageOf, sameFrame, sceneBoardOf, sceneDataFor, sceneHasBackground, sceneRename, scenesForBoard, sheetFrame,
	toBoard,
} from "../../module/scene/scene-board.js";
import { graphOf } from "../fakes/relmap-graph.js";

const MODULE = "stonetop-pwd";
const sceneWith = flag => ({ flags: { [MODULE]: flag === undefined ? {} : { board: flag } } });

describe("a line's painted pieces, as numbers and as a path", () => {
	const curve = edgeCurve({ from: { left: 10, top: 20 }, to: { left: 90, top: 80 }, bow: 0.2 });

	it("is the curve itself where nothing is cut out of it", () => {
		expect(gapCuts(curve, {})).toBeNull();
		expect(gapPath(curve, null)).toBe(curve.d);
		expect(gapRuns(curve, null)).toEqual([{ from: curve.from, control: curve.control, to: curve.to }]);
	});

	it("gives the canvas the same two pieces the window's path is written from", () => {
		const cuts = gapCuts(curve, { t: 0.5, span: 10, boardWidthPx: 1200 });
		expect(cuts).toHaveLength(2);
		const inPath = gapPath(curve, cuts).match(/-?\d+(?:\.\d+)?/g).map(Number);
		const inRuns = gapRuns(curve, cuts).flatMap(run => [run.from, run.control, run.to]).flatMap(p => [p.left, p.top]);
		expect(inRuns).toHaveLength(inPath.length);
		inRuns.forEach((value, i) => expect(value).toBeCloseTo(inPath[i], 1));
		expect(curveWithGap(curve, { t: 0.5, span: 10, boardWidthPx: 1200 })).toBe(gapPath(curve, cuts));
	});

	it("is nothing where there is no curve", () => {
		expect(gapCuts(null)).toEqual([]);
		expect(gapPath(null, [])).toBe("");
		expect(gapRuns(null, [])).toEqual([]);
	});
});

describe("boardPlan", () => {
	const graph = normalizeGraph(graphOf(
		[["a", { x: 20, y: 30 }], ["b", { x: 80, y: 30 }], ["c", { x: 50, y: 80 }]],
		[["a", "b", { label: "sworn to", dir: "a-b", ink: "crimson" }], ["b", "c", { dash: "dotted" }]],
	));
	const scales = { head: 1, line: 1, word: 1, name: 1 };

	it("puts everybody on the sheet the window's geometry gives this cast", () => {
		const plan = boardPlan(graph, { scales });
		expect(plan.board).toEqual(boardMetrics(3));
		const a = plan.nodes.find(node => node.id === "a");
		expect(a.x).toBeCloseTo(0.2 * plan.board.width);
		expect(a.y).toBeCloseTo(0.3 * plan.board.height);
	});

	it("draws every line, with its ink, its stroke and its heads", () => {
		const plan = boardPlan(graph, { scales });
		const ab = plan.edges.find(edge => edge.a === "a" && edge.b === "b");
		expect(ab.inkKey).toBe("crimson");
		expect(ab.heads).toHaveLength(1);
		expect(ab.runs.length).toBeGreaterThan(0);
		const bc = plan.edges.find(edge => edge.a === "b");
		expect(bc.dash).toBe("dotted");
		expect(bc.caption).toBeNull();
	});

	it("cuts a caption to what its measure says fits, and breaks the line round it", () => {
		// Ten board pixels a character: "sworn to" is 80 wide, well inside a line half the sheet long.
		const plan = boardPlan(graph, { scales, measure: text => text.length * 10, basePx: 16 });
		const ab = plan.edges.find(edge => edge.a === "a" && edge.b === "b");
		expect(ab.caption.text).toBe("sworn to");
		expect(ab.runs).toHaveLength(2);
		expect(plan.shapes.get(ab.id).paintedPx).toBe(80);
	});

	it("ends a caption in an ellipsis when the line has no room for it", () => {
		const plan = boardPlan(graph, { scales, measure: text => text.length * 200, basePx: 16 });
		const ab = plan.edges.find(edge => edge.a === "a" && edge.b === "b");
		expect(ab.caption.text.endsWith("…")).toBe(true);
	});

	it("asks who somebody is of the caller, so the live actor can win", () => {
		const plan = boardPlan(graph, {
			scales, person: id => ({ name: `Live ${id}`, img: null, missing: id === "c", uuid: "" }),
		});
		expect(plan.nodes.map(node => node.name)).toEqual(["Live a", "Live b", "Live c"]);
		expect(plan.nodes.find(node => node.id === "c").missing).toBe(true);
	});

	describe("words typed on one line (`sayOnPlan`)", () => {
		const measure = text => text.length * 10;
		const planned = () => boardPlan(graph, { scales, measure, basePx: 16 });
		const find = (plan, a) => plan.edges.find(edge => edge.a === a);

		it("puts a caption on a line that had none, at its middle, and breaks the line round it", () => {
			const plan = planned();
			const bc = find(plan, "b");
			const other = { ...find(plan, "a") };
			expect(sayOnPlan(plan, bc.id, "owes", { measure, basePx: 16 })).toBe(bc);
			expect(bc.caption.text).toBe("owes");
			expect(bc.runs).toHaveLength(2);
			expect(plan.shapes.get(bc.id).paintedPx).toBe(40);
			// Nothing else on the board is touched.
			expect(find(plan, "a")).toEqual(other);
		});

		it("re-cuts a caption for the words now typed, where it already sits", () => {
			const plan = planned();
			const ab = find(plan, "a");
			const t = plan.shapes.get(ab.id).anchor.t;
			sayOnPlan(plan, ab.id, "sworn to the crown", { measure, basePx: 16 });
			expect(ab.caption.text).toBe("sworn to the crown");
			expect(plan.shapes.get(ab.id).paintedPx).toBe(180);
			expect(plan.shapes.get(ab.id).anchor.t).toBeCloseTo(t);
		});

		it("heals the line when the words are all rubbed out", () => {
			const plan = planned();
			const ab = find(plan, "a");
			sayOnPlan(plan, ab.id, "", { measure, basePx: 16 });
			expect(ab.caption).toBeNull();
			expect(ab.runs).toEqual(ab.whole);
		});

		it("is nothing for a line the plan does not draw", () => {
			expect(sayOnPlan(planned(), "nobody", "words", { measure })).toBeNull();
		});
	});

	it("lights the lines one person is part of", () => {
		const plan = boardPlan(graph, { scales });
		expect(litLines(plan, "a").size).toBe(1);
		expect(litLines(plan, "b").size).toBe(2);
		expect(litLines(plan, null).size).toBe(0);
	});
});

describe("board-style parsers", () => {
	it("reads every notation a computed colour comes back in", () => {
		expect(cssColour("rgb(255, 0, 16)")).toEqual({ color: 0xff0010, alpha: 1 });
		expect(cssColour("rgba(0, 0, 0, 0.35)")).toEqual({ color: 0, alpha: 0.35 });
		expect(cssColour("rgb(10 20 30 / 50%)")).toEqual({ color: 0x0a141e, alpha: 0.5 });
		expect(cssColour("color(srgb 1 0 0 / 0.08)")).toEqual({ color: 0xff0000, alpha: 0.08 });
		expect(cssColour("#abc")).toEqual({ color: 0xaabbcc, alpha: 1 });
		expect(cssColour("transparent")).toEqual({ color: 0, alpha: 0 });
		expect(cssColour("none")).toBeNull();
	});

	it("reads a length still wrapped in calc()", () => {
		expect(cssPx("3.5px")).toBe(3.5);
		expect(cssPx("calc(5px)")).toBe(5);
		expect(cssPx("auto", 7)).toBe(7);
	});

	it("reads a dash pattern however it is spelt, and none as a whole stroke", () => {
		expect(cssDashes("calc(0.6px), calc(5px)")).toEqual([0.6, 5]);
		expect(cssDashes("6px, 3px")).toEqual([6, 3]);
		expect(cssDashes("10 6")).toEqual([10, 6]);
		// An odd list repeats, as SVG paints it.
		expect(cssDashes("2px, 3px, 8px")).toEqual([2, 3, 8, 2, 3, 8]);
		expect(cssDashes("none")).toBeNull();
	});
});

describe("scene-board", () => {
	afterEach(() => { delete globalThis.game.scenes; });

	it("reads the board a Scene shows, and nothing from a Scene that shows none", () => {
		expect(sceneBoardOf(sceneWith({ entry: "E1", page: "P1" }))).toEqual({ entry: "E1", page: "P1" });
		expect(sceneBoardOf(sceneWith({ entry: "E1" }))).toEqual({ entry: "E1", page: null });
		expect(sceneBoardOf(sceneWith())).toBeNull();
		expect(sceneBoardOf(sceneWith({ page: "P1" }))).toBeNull();
		expect(sceneBoardOf(null)).toBeNull();
	});

	it("finds the Scenes showing one board, and not another board of the same map", () => {
		const one = sceneWith({ entry: "E1", page: "P1" });
		const two = sceneWith({ entry: "E1", page: "P2" });
		globalThis.game.scenes = { contents: [one, two, sceneWith()] };
		expect(scenesForBoard("E1", "P1")).toEqual([one]);
		expect(scenesForBoard("E1", "P3")).toEqual([]);
	});

	it("fits the sheet inside the Scene, centred, and maps canvas points back onto it", () => {
		const board = { width: 1200, height: 960 };
		const frame = sheetFrame({ sceneRect: { x: 300, y: 200, width: 2400, height: 2400 } }, board);
		expect(frame.scale).toBe(2);
		expect(frame.x).toBe(300);
		expect(frame.y).toBe(200 + (2400 - 1920) / 2);
		expect(toBoard({ x: 300 + 600 * 2, y: frame.y + 480 * 2 }, frame)).toEqual({ x: 600, y: 480 });
	});

	it("counts a version 1 map's Scene as its first page's, once the board has been carried onto it", () => {
		const legacy = sceneWith({ entry: "E1" });
		const page = { id: "P1", name: "One", sort: 0, getFlag: (scope, key) => (scope === MODULE && key === "relationshipMap" ? {} : undefined) };
		const entry = { id: "E1", name: "Old", pages: { contents: [page] }, getFlag: () => ({ version: 2 }), flags: {} };
		globalThis.game.scenes = { contents: [legacy] };
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null), contents: [entry] };
		try {
			expect(convertedPageOf(entry)?.id).toBe(page.id);
			expect(scenesForBoard("E1", "P1")).toEqual([legacy]);
			// Still on version 1, it has no page, and its Scene is the entry's own.
			const still = { ...entry, getFlag: () => ({ version: 1, nodes: {} }) };
			expect(convertedPageOf(still)).toBeNull();
		} finally {
			delete globalThis.game.journal;
		}
	});

	it("follows a rename only while the Scene keeps the name it was made with", () => {
		const entry = { id: "E1", name: "The Vale" };
		const page = { id: "P1", name: "Court" };
		const made = { name: "Vale: Court", flags: { [MODULE]: { board: { entry: "E1", page: "P1", named: "Vale: Court" } } } };
		expect(sceneRename(made, entry, page)).toBe("The Vale: Court");
		expect(sceneRename({ ...made, name: "The GM's own" }, entry, page)).toBeNull();
		expect(sceneRename({ ...made, name: "The Vale: Court", flags: { [MODULE]: { board: { entry: "E1", named: "The Vale: Court" } } } }, entry, page)).toBeNull();
	});

	it("knows a Scene with a picture of its own, on either core", () => {
		expect(sceneHasBackground({ background: { src: "map.webp" } })).toBe(true);
		expect(sceneHasBackground({ background: { src: null } })).toBe(false);
		expect(sceneHasBackground({ levels: [{ background: { src: "" } }, { background: { src: "a.webp" } }] })).toBe(true);
		expect(sceneHasBackground({ levels: [{ background: {} }] })).toBe(false);
	});

	it("makes a Scene the size of the board's sheet, gridless, with no vision, naming the board", () => {
		const flag = { relationshipMap: { nodes: { a: { name: "A", x: 10, y: 10 } } } };
		// A board the table may see: INHERIT, from a map the table owns.
		const entry = { id: "E1", name: "Vale", ownership: { default: 3 } };
		const page = {
			id: "P1", name: "The Court", parent: entry, ownership: { default: -1 },
			getFlag: (scope, key) => (scope === MODULE ? flag[key] : undefined),
		};
		const data = sceneDataFor(entry, page);
		expect(data).toMatchObject({
			name: "Vale: The Court", width: boardMetrics(1).width, height: boardMetrics(1).height,
			grid: { type: 0 }, tokenVision: false, ownership: { default: 1 },
		});
		expect(data.flags[MODULE].board).toEqual({ entry: "E1", page: "P1", named: "Vale: The Court", shared: "1" });
	});
});

describe("everybody on the board kept on the canvas", () => {
	const board = { width: 1200, height: 960 };
	// A Scene the sheet's own size, padded by half the sheet each side, as `sceneDataFor` makes it.
	const dims = {
		sceneRect: { x: 600, y: 500, width: 1200, height: 960 },
		rect: { x: 0, y: 0, width: 2400, height: 1960 },
	};

	it("lays the sheet as it always has while everybody reaches no further than the canvas", () => {
		const extent = { left: -500, top: -400, right: 1700, bottom: 1400 };
		expect(sheetFrame(dims, board, extent)).toEqual(sheetFrame(dims, board));
		expect(sheetFrame(dims, board, extent)).toEqual({ x: 600, y: 500, scale: 1 });
	});

	it("draws the sheet smaller, and slides it no further than it has to, for somebody far off it", () => {
		// Somebody two sheets out to the left (`clampReach`'s far end), the rest on the sheet.
		const extent = { left: -2400, top: 0, right: 1200, bottom: 960 };
		const frame = sheetFrame(dims, board, extent);
		expect(frame.scale).toBeCloseTo(2400 / 3600);
		// Their face is on the canvas's left edge, and the sheet's right edge no further than its right.
		expect(frame.x + extent.left * frame.scale).toBeCloseTo(0);
		expect(frame.x + extent.right * frame.scale).toBeLessThanOrEqual(2400 + 1e-6);
		// Up and down there was room, so the sheet stays centred on the Scene that way.
		expect(frame.y + (board.height * frame.scale) / 2).toBeCloseTo(500 + 960 / 2);
	});

	it("knows a frame that has not moved", () => {
		expect(sameFrame({ x: 1, y: 2, scale: 1 }, { x: 1.001, y: 2, scale: 1 })).toBe(true);
		expect(sameFrame({ x: 1, y: 2, scale: 1 }, { x: 1, y: 2, scale: 0.9 })).toBe(false);
		expect(sameFrame(null, { x: 1, y: 2, scale: 1 })).toBe(false);
	});

	it("reaches as far as the faces and the outlines do, and at least the sheet", () => {
		const plan = {
			board,
			nodes: [{ x: -300, y: 100 }, { x: 600, y: 1500 }],
			groups: [{ shape: "oval", left: 1000, top: -80, right: 1400, bottom: 200 }],
		};
		expect(planExtent(plan, { r: 50 })).toEqual({ left: -350, top: -80, right: 1400, bottom: 1550 });
		expect(planExtent({ board, nodes: [], groups: [] })).toEqual({ left: 0, top: 0, right: 1200, bottom: 960 });
	});
});
