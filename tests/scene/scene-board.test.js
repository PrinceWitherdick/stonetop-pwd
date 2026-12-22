// The Scene's board: the pure parts. What the canvas draws is built by board-plan.js from the same
// geometry the window uses; what it looks like is read off the stylesheet by board-style.js; which
// board a Scene shows, and where on it the sheet lies, is scene-board.js.

import { afterEach, describe, expect, it } from "vitest";
import { normalizeGraph } from "../../module/relmap/relmap-store.js";
import { boardMetrics, edgeCurve, gapCuts, gapPath, gapRuns } from "../../module/utils/relmap-geometry.js";
import { boardPlan, litLines, planChange, planExtent, sayOnPlan } from "../../module/scene/board-plan.js";
import { cssColour, cssDashes, cssPx } from "../../module/scene/board-style.js";
import {
	convertedPageOf, followTheBoard, grownSceneSize, sameFrame, sceneBoardOf, sceneDataFor, sceneHasBackground, sceneRename, sceneShiftOf, scenesForBoard,
	scenePlacesAnything, sheetFrame, shiftToCentre,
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

	// ⚠ `groupShapes` hands back an outline and no words: a name read off it was every chip left empty.
	it("names each group's chip by the group's own name, or as unnamed", () => {
		const grouped = normalizeGraph({
			...graphOf([["a", { x: 20, y: 30 }], ["b", { x: 80, y: 30 }]]),
			groups: { g1: { name: "Kin", members: { a: true } }, g2: { name: "", members: { b: true } } },
		});
		const plan = boardPlan(grouped, { scales, unnamed: "A group" });
		const byId = Object.fromEntries(plan.groups.map(group => [group.id, group.name]));
		expect(byId.g1).toMatchObject({ text: "Kin", unnamed: false });
		expect(byId.g2).toMatchObject({ text: "A group", unnamed: true });
	});

	describe("what changed between two plans of a board (`planChange`)", () => {
		const measure = text => text.length * 10;
		const planOf = (people, links = [["a", "b", { label: "owes" }]]) => boardPlan(normalizeGraph(graphOf(people, links)), { scales, measure, basePx: 16 });
		const ANN = ["a", { name: "Ann", x: 20, y: 30 }];
		const BO = ["b", { name: "Bo", x: 80, y: 30 }];

		it("counts nobody and no words where only places changed", () => {
			const moved = planOf([["a", { name: "Ann", x: 30, y: 40 }], BO]);
			expect(planChange(planOf([ANN, BO]), moved)).toEqual({ people: [], words: false });
		});

		it("names the people who look different, by their label, side or name", () => {
			const was = planOf([ANN, BO]);
			expect(planChange(was, planOf([["a", { name: "Ann", x: 20, y: 30, subtitle: "Squire" }], BO])).people).toEqual(["a"]);
			expect(planChange(was, planOf([ANN, ["b", { name: "Bo", x: 80, y: 30, side: "left" }]])).people).toEqual(["b"]);
		});

		it("says the words changed for a caption that says something else", () => {
			const was = planOf([ANN, BO]);
			expect(planChange(was, planOf([ANN, BO], [["a", "b", { label: "fears" }]])).words).toBe(true);
			expect(planChange(was, planOf([ANN, BO], [["a", "b", {}]])).words).toBe(true);
		});

		it("is no change it can name for another board: somebody or a line come or gone", () => {
			const was = planOf([ANN, BO]);
			expect(planChange(was, planOf([ANN, BO, ["c", { x: 50, y: 80 }]]))).toBeNull();
			expect(planChange(was, planOf([ANN, BO], []))).toBeNull();
			expect(planChange(null, was)).toBeNull();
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
		expect(data.flags[MODULE].board).toEqual({ entry: "E1", page: "P1", named: "Vale: The Court", shared: "1", shift: null });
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

	it("lays the sheet off the Scene's middle by the Scene's shift, so what is drawn sits in its middle", () => {
		// Two people in the top half of the sheet, as Add someone seats a small map (round a ring from its top).
		const drawn = { left: 446, top: 217, right: 746, bottom: 317 };
		const shift = shiftToCentre(board, drawn);
		// 4 and 213 board pixels, as shares of the 1200 × 960 sheet.
		expect(shift).toEqual({ x: 0.00333, y: 0.22188 });
		const frame = sheetFrame(dims, board, null, shift);
		expect(frame.x).toBeCloseTo(604, 1);
		expect(frame.y).toBeCloseTo(713, 1);
		expect(frame.scale).toBe(1);
		// The middle of what is drawn on the middle of the Scene's own rectangle, to the rounded pixel.
		expect(frame.y + ((drawn.top + drawn.bottom) / 2) * frame.scale).toBeCloseTo(500 + 960 / 2, 0);
		expect(frame.x + ((drawn.left + drawn.right) / 2) * frame.scale).toBeCloseTo(600 + 1200 / 2, 0);
	});

	it("still keeps everybody on the canvas when the sheet is laid off the middle", () => {
		const extent = { left: -2400, top: 0, right: 1200, bottom: 960 };
		const frame = sheetFrame(dims, board, extent, { x: 0, y: 200 / 960 });
		expect(frame.x + extent.left * frame.scale).toBeGreaterThanOrEqual(-1e-6);
		expect(frame.x + extent.right * frame.scale).toBeLessThanOrEqual(2400 + 1e-6);
		// Up and down there was room: moved by the shift, at the scale it is drawn.
		expect(frame.y + (board.height * frame.scale) / 2).toBeCloseTo(500 + 960 / 2 + 200 * frame.scale);
	});

	// ⚠ Past a handful of people the sheet grows with each one, and the Scene does not.
	it("keeps everybody where they were on the Scene as the sheet grows, the shift being a share of it", () => {
		const shift = { x: 0.25, y: 0.1 };
		const wide = { x: 0, y: 0, width: 4000, height: 1000 };
		const onScene = (people, at) => {
			const sheet = boardMetrics(people);
			const frame = sheetFrame({ sceneRect: wide }, sheet, null, shift);
			return { x: frame.x + at.x * sheet.width * frame.scale, y: frame.y + at.y * sheet.height * frame.scale };
		};
		const at = { x: 0.3, y: 0.6 };
		const ten = onScene(10, at);
		const eleven = onScene(11, at);
		expect(boardMetrics(11).width).toBeGreaterThan(boardMetrics(10).width);
		expect(eleven.x).toBeCloseTo(ten.x, 1);
		expect(eleven.y).toBeCloseTo(ten.y, 1);
	});

	it("says whether anything is put down on a Scene already, leaving out the level every Scene has", () => {
		const empty = { tokens: { size: 0 }, drawings: { size: 0 }, notes: { size: 0 } };
		expect(scenePlacesAnything(empty)).toBe(false);
		expect(scenePlacesAnything(null)).toBe(false);
		expect(scenePlacesAnything({ ...empty, drawings: { size: 1 } })).toBe(true);
		expect(scenePlacesAnything({ walls: { size: 3 } })).toBe(true);
		// What the Scene says it embeds, where it says: core's v14 levels are left out, v13's templates asked.
		class Scene14 { static metadata = { embedded: { Token: "tokens", Level: "levels" } }; }
		const v14 = Object.assign(new Scene14(), { tokens: { size: 0 }, levels: { size: 1 } });
		expect(scenePlacesAnything(v14)).toBe(false);
		class Scene13 { static metadata = { embedded: { Token: "tokens", MeasuredTemplate: "templates" } }; }
		const v13 = Object.assign(new Scene13(), { tokens: { size: 0 }, templates: { size: 1 } });
		expect(scenePlacesAnything(v13)).toBe(true);
	});

	it("has no shift for nothing drawn", () => {
		expect(shiftToCentre(board, null)).toBeNull();
		expect(shiftToCentre(board, { left: 5, top: 5, right: 5, bottom: 9 })).toBeNull();
	});

	it("reads a Scene's shift: none on a Scene made before there was one, to be measured on a new one", () => {
		const flagged = board => ({ flags: { [MODULE]: { board } } });
		expect(sceneShiftOf(flagged({ entry: "E1" }))).toEqual({ x: 0, y: 0 });
		expect(sceneShiftOf(flagged({ entry: "E1", shift: null }))).toBeNull();
		expect(sceneShiftOf(flagged({ entry: "E1", shift: { x: 4, y: 214 } }))).toEqual({ x: 4, y: 214 });
		expect(sceneShiftOf(flagged({ entry: "E1", shift: { x: "a" } }))).toBeNull();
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

	describe("growing the Scene to fit", () => {
		// Core's gridless padding: half the Scene each side, rounded up to whole 100px grid spaces.
		const dimensionsOf = (width, height) => {
			const x = Math.ceil((0.5 * width) / 100) * 100;
			const y = Math.ceil((0.5 * height) / 100) * 100;
			return { sceneRect: { x, y, width, height }, rect: { x: 0, y: 0, width: width + 2 * x, height: height + 2 * y } };
		};
		const scaleAt = (size, sheet, extent) => sheetFrame(dimensionsOf(size.width, size.height), sheet, extent).scale;

		it("asks nothing of a Scene whose board is drawn full size", () => {
			const extent = { left: -300, top: -200, right: 1500, bottom: 1200 };
			expect(grownSceneSize({ width: 1200, height: 960 }, board, extent, dimensionsOf)).toBeNull();
		});

		// A board held small by something a bigger Scene does not change is never offered a resize that
		// would redraw the canvas for everybody and leave the board as it was.
		it("offers no size that would not draw the board any bigger", () => {
			const fixed = () => ({ sceneRect: { x: 0, y: 0, width: 600, height: 480 }, rect: { x: 0, y: 0, width: 600, height: 480 } });
			expect(grownSceneSize({ width: 600, height: 480 }, board, null, fixed)).toBeNull();
		});

		it("never shrinks a Scene made bigger than its board", () => {
			expect(grownSceneSize({ width: 3000, height: 2400 }, board, null, dimensionsOf)).toBeNull();
		});

		it("grows a Scene to its board's new size once the cast has grown", () => {
			const grown = { width: 1800, height: 1440 };
			const size = grownSceneSize({ width: 1200, height: 960 }, grown, null, dimensionsOf);
			expect(size).toEqual({ width: 1800, height: 1440 });
			expect(scaleAt(size, grown, null)).toBeCloseTo(1);
		});

		it("grows it, in proportion, until somebody far off the sheet is drawn full size too", () => {
			const extent = { left: -2400, top: 0, right: 1200, bottom: 960 };
			const scene = { width: 1200, height: 960 };
			expect(scaleAt(scene, board, extent)).toBeLessThan(0.7);
			const size = grownSceneSize(scene, board, extent, dimensionsOf);
			expect(scaleAt(size, board, extent)).toBeGreaterThanOrEqual(0.999);
			expect(size.width / size.height).toBeCloseTo(scene.width / scene.height, 2);
			// And no bigger than it has to be: a little smaller would not do.
			const less = { width: Math.round(size.width * 0.98), height: Math.round(size.height * 0.98) };
			expect(scaleAt(less, board, extent)).toBeLessThan(0.999);
		});
	});

	describe("what else is on the Scene, moved with the board", () => {
		const from = { x: 1580, y: 650, scale: 0.68 };
		const to = { x: 2340, y: 1020, scale: 1.02 };
		const onBoard = (p, f) => ({ x: (p.x - f.x) / f.scale, y: (p.y - f.y) / f.scale });

		it("keeps a token's middle on the same spot of the board, and its size", () => {
			const scene = { grid: { size: 100 }, tokens: [{ id: "t1", x: 2000, y: 700, width: 2, height: 1 }] };
			const { tokens } = followTheBoard(scene, from, to);
			const was = onBoard({ x: 2100, y: 750 }, from);
			const now = onBoard({ x: tokens[0].x + 100, y: tokens[0].y + 50 }, to);
			expect(now.x).toBeCloseTo(was.x, 0);
			expect(now.y).toBeCloseTo(was.y, 0);
			expect(Object.keys(tokens[0]).sort()).toEqual(["_id", "_movementHistory", "x", "y"]);
			// Cleared as core's own reposition clears it: a path walked at the old coordinates.
			expect(tokens[0]._movementHistory).toBeNull();
		});

		// On a hex Scene core sizes a token by the grid's sizeX/sizeY, not by squares of grid.size.
		it("takes a token's size as core does, so its middle holds on a hex Scene too", () => {
			const token = { id: "t1", x: 2000, y: 700, width: 1, height: 1, getSize: () => ({ width: 116, height: 100 }) };
			const { tokens } = followTheBoard({ grid: { size: 100 }, tokens: [token] }, from, to);
			const was = onBoard({ x: 2058, y: 750 }, from);
			const now = onBoard({ x: tokens[0].x + 58, y: tokens[0].y + 50 }, to);
			expect(now.x).toBeCloseTo(was.x, 0);
			expect(now.y).toBeCloseTo(was.y, 0);
		});

		it("clears what core clears when it moves lights, sounds and regions", () => {
			const scene = {
				lights: [{ id: "l", x: 1580, y: 650 }],
				sounds: [{ id: "s", x: 1580, y: 650 }],
				notes: [{ id: "n", x: 1580, y: 650 }],
				regions: [{ id: "r", shapes: [] }],
			};
			const moved = followTheBoard(scene, from, to);
			expect(moved.lights[0]._movementHistory).toBeNull();
			expect(moved.sounds[0]._movementHistory).toBeNull();
			expect(moved.notes[0]).not.toHaveProperty("_movementHistory");
			expect(moved.regions[0]._shapeConstraints).toBeNull();
		});

		it("grows tiles and drawings with the board, and takes walls along at both ends", () => {
			const scene = {
				tiles: [{ id: "a", x: 1580, y: 650, width: 68, height: 34 }],
				drawings: [{ id: "d", x: 1580, y: 650, shape: { width: 68, height: 68, points: [0, 0, 68, 34] } }],
				walls: [{ id: "w", c: [1580, 650, 1648, 650] }],
			};
			const out = followTheBoard(scene, from, to);
			expect(out.tiles[0]).toEqual({ _id: "a", x: 2340, y: 1020, width: 102, height: 51 });
			expect(out.drawings[0]).toEqual({
				_id: "d", x: 2340, y: 1020, "shape.width": 102, "shape.height": 102, "shape.points": [0, 0, 102, 51],
			});
			expect(out.walls[0]).toEqual({ _id: "w", c: [2340, 1020, 2442, 1020] });
		});

		it("moves a region's shapes by their origin, whether they move themselves (v14) or are plain data (v13)", () => {
			const moved = [];
			const v14 = {
				origin: { x: 1580, y: 650 },
				clone() { return { move: p => moved.push(p), toObject: () => ({ type: "cone" }) }; },
				move() {},
			};
			const scene = { regions: [{ id: "r", shapes: [v14, { type: "polygon", points: [1580, 650, 1648, 684] }, { type: "circle", x: 1580, y: 650, radius: 40 }] }] };
			const [region] = followTheBoard(scene, from, to).regions;
			expect(moved).toEqual([{ x: 2340, y: 1020 }]);
			expect(region.shapes[1].points).toEqual([2340, 1020, 2408, 1054]);
			expect(region.shapes[2]).toEqual({ type: "circle", x: 2340, y: 1020, radius: 40 });
		});

		it("writes nothing for a collection the Scene has none of", () => {
			expect(followTheBoard({ tokens: [], walls: [] }, from, to)).toEqual({});
		});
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

	// What a Scene opens centred on (scene-view.js): a cast to one side of its sheet, not the sheet.
	it("reaches only as far as what is drawn, with the sheet left out, and the sheet with nothing drawn", () => {
		const plan = {
			board,
			nodes: [{ x: 700, y: 100 }, { x: 900, y: 400 }],
			groups: [{ shape: "box", left: 650, top: 60, right: 1000, bottom: 300 }],
		};
		expect(planExtent(plan, { r: 50, sheet: false })).toEqual({ left: 650, top: 50, right: 1000, bottom: 450 });
		expect(planExtent({ board, nodes: [], groups: [] }, { sheet: false })).toEqual({ left: 0, top: 0, right: 1200, bottom: 960 });
	});
});
