// @vitest-environment happy-dom
// Editing a board from its Scene: what is under a press (scene/board-hits.js), the edits both views of a
// board make the same way (relmap/relmap-edits.js), where the bars are on the screen (scene-bars.js
// `canvasSurface`) and what they show on the board before it is written (`SceneBars#overlay`).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { edgeNear, facesIn, outlineDistance, outlineNear, runDistance } from "../../module/scene/board-hits.js";
import { askLinkTarget, groupFor, inksInUse, linkFor, personFor, personSave, tieInfo } from "../../module/relmap/relmap-edits.js";
import { SceneBars, canvasSurface } from "../../module/scene/scene-bars.js";

const MODULE = "stonetop-pwd";

// ── What is under a press ───────────────────────────────────────────────────────────────────────

describe("what is under a press on a Scene's board", () => {
	const straight = { from: { x: 0, y: 0 }, control: { x: 50, y: 0 }, to: { x: 100, y: 0 } };
	const plan = {
		edges: [
			{ id: "flat", whole: [straight] },
			{ id: "low", whole: [{ from: { x: 0, y: 40 }, control: { x: 50, y: 40 }, to: { x: 100, y: 40 } }] },
		],
		groups: [
			{ id: "box", shape: "box", left: 200, top: 200, right: 300, bottom: 260 },
			{ id: "oval", shape: "oval", cx: 500, cy: 500, rx: 50, ry: 25, left: 450, top: 475, right: 550, bottom: 525 },
		],
		nodes: [{ id: "a", x: 210, y: 210 }, { id: "b", x: 400, y: 400 }],
	};

	it("measures a press against the curve, not against its control point", () => {
		expect(runDistance({ x: 50, y: 3 }, straight)).toBeCloseTo(3);
		const bowed = { from: { x: 0, y: 0 }, control: { x: 50, y: 100 }, to: { x: 100, y: 0 } };
		// The curve's middle is half way to its control point, not at it.
		expect(runDistance({ x: 50, y: 50 }, bowed)).toBeLessThan(1);
		expect(runDistance({ x: 50, y: 100 }, bowed)).toBeGreaterThan(40);
	});

	it("finds the nearest line within reach, and none past it", () => {
		expect(edgeNear(plan, { x: 50, y: 4 }, 6)).toBe("flat");
		expect(edgeNear(plan, { x: 50, y: 36 }, 6)).toBe("low");
		expect(edgeNear(plan, { x: 50, y: 20 }, 6)).toBeNull();
	});

	it("finds a group by its outline only: the paper inside it is everybody's", () => {
		expect(outlineNear(plan, { x: 250, y: 202 }, 5)).toBe("box");
		expect(outlineNear(plan, { x: 250, y: 230 }, 5)).toBeNull();
		expect(outlineNear(plan, { x: 552, y: 500 }, 5)).toBe("oval");
		expect(outlineDistance({ x: 500, y: 520 }, plan.groups[1])).toBeCloseTo(5);
		expect(outlineNear(plan, { x: 500, y: 500 }, 5)).toBeNull();
	});

	it("takes whoever's face is inside a box, drawn either way round", () => {
		expect(facesIn(plan, { left: 450, top: 450, right: 150, bottom: 150 })).toEqual(["a", "b"]);
		expect(facesIn(plan, { left: 150, top: 150, right: 300, bottom: 300 })).toEqual(["a"]);
	});
});

// ── The edits both views make ───────────────────────────────────────────────────────────────────

describe("the edits a window and a Scene make the same way", () => {
	beforeEach(() => {
		globalThis.foundry.utils.randomID ??= () => "id";
	});

	it("offers the board's own colours, most used first, lines then groups", () => {
		const graph = {
			edges: { e1: { ink: "#112233" }, e2: { ink: "#445566" }, e3: { ink: "#445566" }, e4: { ink: "slate" } },
			groups: { g1: { ink: "#778899" } },
		};
		expect(inksInUse(graph)).toEqual(["#445566", "#112233", "#778899"]);
	});

	it("tells the line bar who a line joins and where its words sit", () => {
		const graph = { nodes: { a: { name: "Ann", x: 10 }, b: { name: "Bob", x: 90 } }, edges: { e: { a: "a", b: "b" } } };
		const shape = { anchor: { left: 50, top: 50 }, curve: { from: 1 } };
		const held = tieInfo(graph, shape, "e");
		expect(held.from).toEqual({ name: "Ann", x: 10 });
		expect(held.to).toEqual({ name: "Bob", x: 90 });
		expect(held.at).toBe(shape.anchor);
		expect(held.curve).toBe(shape.curve);
		// A line the paint did not draw is one the bar lets go of.
		expect(tieInfo(graph, null, "e")).toBeNull();
		expect(tieInfo(graph, shape, "gone")).toBeNull();
	});

	it("writes a person bar's Save as one patch, worded by what it changed", () => {
		const graph = { nodes: { a: { name: "Ann", chips: {} } }, edges: {}, chips: { dead: { name: "Dead" } } };
		const labelled = personSave(graph, "a", { fields: { subtitle: "Iron Knight" } });
		expect(Object.keys(labelled.patch).some(key => key.endsWith("nodes.a.subtitle"))).toBe(true);
		expect(labelled.label).toBe(game.i18n.localize("stonetop.relmap.history.editedPerson"));
		// A chip deleted is deleted on the other boards too, once this one is written.
		const dropped = personSave(graph, "a", { drop: ["dead"] });
		expect(dropped.spread).toEqual([["dead", null]]);
		expect(dropped.label).toBe(game.i18n.localize("stonetop.relmap.history.droppedChip"));
		expect(personSave(graph, "a", {})).toBeNull();
		expect(personSave(graph, "a", null)).toBeNull();
	});

	it("draws no line from somebody to themselves or to somebody not on the board", () => {
		const graph = { nodes: { a: {}, b: {} }, edges: {} };
		expect(linkFor(null, graph, "a", "a")).toBeNull();
		expect(linkFor(null, graph, "a", "z")).toBeNull();
		const link = linkFor(null, graph, "a", "b");
		const leaf = name => Object.entries(link.patch).find(([key]) => key.endsWith(`edges.${link.id}.${name}`))?.[1];
		expect(leaf("a")).toBe("a");
		expect(leaf("b")).toBe("b");
	});

	// The window's handle and the Scene's asked this in two copies; one question now, each view speaking
	// in its own way (`notify`).
	it("asks who to draw a line to out of everybody else, and says so when there is nobody", async () => {
		const graph = { nodes: { a: { name: "Ann" }, b: { name: "Bo" }, c: { name: "Cy" } }, edges: {} };
		const notify = vi.fn();
		const pick = vi.fn(async () => "b");
		expect(await askLinkTarget(graph, "a", { pick, notify })).toBe("b");
		expect(pick).toHaveBeenCalledWith({
			from: "Ann", options: [expect.objectContaining({ id: "b", name: "Bo" }), expect.objectContaining({ id: "c", name: "Cy" })],
		});
		// The chooser put away is nobody.
		pick.mockResolvedValueOnce(null);
		expect(await askLinkTarget(graph, "a", { pick, notify })).toBeNull();
		expect(notify).not.toHaveBeenCalled();
		pick.mockClear();
		expect(await askLinkTarget({ nodes: { a: { name: "Ann" } } }, "a", { pick, notify })).toBeNull();
		expect(notify).toHaveBeenCalledWith("info", game.i18n.localize("stonetop.relmap.nobodyToLink"));
		// From somebody no longer on the board: nothing asked, nothing said.
		expect(await askLinkTarget(graph, "gone", { pick, notify })).toBeNull();
		expect(pick).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledTimes(1);
	});

	// A board has each actor on it once, whichever view the actor is dropped on.
	it("seats an actor dropped on the board, and refuses one already on it, saying so", () => {
		const graph = { nodes: { a: { uuid: "Actor.ann", name: "Ann", x: 10, y: 10 } }, edges: {} };
		const notify = vi.fn();
		const seated = personFor(graph, { uuid: "Actor.bo", name: "Bo", img: "" }, { left: 40, top: 50 }, { notify });
		const leaf = name => Object.entries(seated.patch).find(([key]) => key.endsWith(`.${name}`))?.[1];
		expect([leaf("uuid"), leaf("x"), leaf("y")]).toEqual(["Actor.bo", 40, 50]);
		expect(notify).not.toHaveBeenCalled();
		expect(personFor(graph, { uuid: "Actor.ann", name: "Ann" }, { left: 40, top: 50 }, { notify })).toBeNull();
		expect(notify).toHaveBeenCalledWith("info", expect.stringContaining("Ann"));
		// Refused without a word where the view hands over no way to say it.
		expect(personFor(graph, { uuid: "Actor.ann", name: "Ann" }, { left: 40, top: 50 })).toBeNull();
	});

	it("puts a new group in the first colour no other group on the board wears", () => {
		const graph = { nodes: { a: {}, b: {} }, groups: { g: { ink: "rose" } } };
		const made = groupFor(graph, ["a", "b", "a", "gone"]);
		expect(made.members).toEqual(["a", "b"]);
		const ink = Object.entries(made.patch).find(([key]) => key.endsWith(`groups.${made.id}.ink`))?.[1];
		expect(ink).toBeTruthy();
		expect(ink).not.toBe("rose");
		expect(groupFor(graph, ["gone"])).toBeNull();
	});
});

// ── The bars over the canvas ────────────────────────────────────────────────────────────────────

describe("the bars over a Scene's canvas", () => {
	afterEach(() => {
		delete globalThis.canvas;
	});

	it("find the board on the screen through the canvas's own transform", () => {
		globalThis.canvas = {
			stage: {
				scale: { x: 2 },
				worldTransform: { apply: ({ x, y }) => ({ x: x * 2 + 10, y: y * 2 + 20 }) },
			},
		};
		const surface = canvasSurface(() => ({ frame: { x: 100, y: 50, scale: 0.5 }, board: { width: 1000, height: 800 } }));
		expect(surface.offset).toEqual({ x: 210, y: 120 });
		expect(surface.painted()).toEqual({ width: 1000, height: 800 });
		expect(surface.viewSize.width).toBe(globalThis.innerWidth ?? 0);
		// Nothing drawn yet, nothing to float over.
		expect(canvasSurface(() => null).offset).toBeNull();
		expect(canvasSurface(() => null).painted()).toBeNull();
	});

	it("show a label being changed, and words being typed on a line, before either is written", () => {
		const bars = new SceneBars({ plan: () => null, frame: () => null, repaint: vi.fn() });
		const graph = {
			nodes: { a: { name: "Ann", subtitle: "" } },
			edges: { e: { a: "a", b: "a", label: "old" } },
			groups: {}, chips: {},
		};
		bars.personDraft.draft = { id: "a", change: { fields: { subtitle: "Squire" } } };
		bars._saying = { id: "e", said: "new words" };
		// The words show only while the line's bar is on that line.
		bars.tie = { id: "e" };
		const shown = bars.overlay(graph);
		expect(shown.nodes.a.subtitle).toBe("Squire");
		expect(shown.edges.e.label).toBe("new words");
		expect(graph.edges.e.label).toBe("old");
		bars.tie = { id: "" };
		expect(bars.overlay(graph).edges.e.label).toBe("old");
	});

	// The person bar's change, shown on that person alone (the layer's `sayPerson`), not a whole repaint.
	it("show a person bar's change on the person that bar holds", () => {
		const host = { plan: () => null, frame: () => null, repaint: vi.fn(), sayPerson: vi.fn() };
		const bars = new SceneBars(host);
		bars.person = { id: "a" };
		bars.personDraft.preview("a", { fields: { subtitle: "Squire" } });
		expect(host.sayPerson).toHaveBeenCalledWith("a");
		expect(host.repaint).not.toHaveBeenCalled();
	});

	it("take hold of a line drawn a moment ago on the first paint that has it in", () => {
		const bars = new SceneBars({ plan: () => null, frame: () => null });
		bars.openTie = vi.fn();
		bars.openGroup = vi.fn();
		bars.takeWhenDrawn("edge", "e1");
		bars.refresh();
		expect(bars.openTie).toHaveBeenCalledWith("e1");
		bars.refresh();
		expect(bars.openTie).toHaveBeenCalledTimes(1);
		bars.takeWhenDrawn("group", "g1");
		bars.refresh();
		expect(bars.openGroup).toHaveBeenCalledWith("g1", { focusName: true });
	});

	it("are a layer wearing the window's classes, just over the canvas, with the window's own bars in it", async () => {
		const host = {
			plan: () => null, frame: () => null, canEdit: () => true,
			doc: () => null, entry: () => null, graph: () => null, stored: () => null,
		};
		const canvasEl = document.createElement("canvas");
		canvasEl.id = "board";
		document.body.append(canvasEl);
		const bars = new SceneBars(host);
		try {
			expect(await bars.mount()).toBe(true);
			expect(canvasEl.nextElementSibling).toBe(bars.root);
			expect(bars.root.classList.contains("stonetop-relmap-app")).toBe(true);
			expect(bars.root.classList.contains("stonetop-relmap-scene-bars")).toBe(true);
			// The window template's root, so its `.stonetop-relmap …` rules reach these bars; and in it a
			// room of the layer's own, never the board's viewport, whose look would have to be undone.
			const map = bars.root.querySelector(":scope > .stonetop-relmap");
			expect(map).not.toBeNull();
			expect(bars.root.querySelector(".stonetop-relmap-view")).toBeNull();
			const view = map.querySelector(":scope > .stonetop-relmap-scene-room");
			// And the bars are handed that room as the box they are kept in.
			for (const bar of bars.bars) expect(bar._view).toBe(view);
			for (const sel of [".stonetop-relmap-tiebar", ".stonetop-relmap-groupbar", ".stonetop-relmap-personbar", ".stonetop-relmap-forcebar"]) {
				expect(view.querySelector(sel)).not.toBeNull();
			}
			// Nothing else of the window's: no board, no footer.
			expect(bars.root.querySelector(".stonetop-relmap-foot")).toBeNull();
			expect(bars.tie.el).toBe(view.querySelector(".stonetop-relmap-tiebar"));
			// Asked again, the same layer.
			await bars.mount();
			expect(document.querySelectorAll(".stonetop-relmap-scene-bars")).toHaveLength(1);
		} finally {
			bars.destroy();
			canvasEl.remove();
		}
		expect(document.querySelector(".stonetop-relmap-scene-bars")).toBeNull();
		expect(MODULE).toBe("stonetop-pwd");
	});
});

describe("the room the bars are kept in", () => {
	it("is the screen right of the controls, left of the sidebar and above the hotbar", async () => {
		const { clearArea } = await import("../../module/scene/scene-bars.js");
		const rects = {
			"#scene-controls": { left: 16, right: 88, top: 16, bottom: 892, width: 72, height: 876 },
			"#sidebar": { left: 1552, right: 1600, top: 0, bottom: 1000, width: 48, height: 1000 },
			"#hotbar": { left: 418, right: 1182, top: 924, bottom: 984, width: 764, height: 60 },
		};
		const doc = { querySelector: sel => (rects[sel] ? { getBoundingClientRect: () => rects[sel] } : null) };
		expect(clearArea(doc, { innerWidth: 1600, innerHeight: 1000 })).toEqual({ left: 96, top: 0, width: 1448, height: 916 });
		// Without a hotbar, down to the screen's foot.
		delete rects["#hotbar"];
		expect(clearArea(doc, { innerWidth: 1600, innerHeight: 1000 }).height).toBe(1000);
		// A screen too small to leave room: all of it.
		expect(clearArea(doc, { innerWidth: 250, innerHeight: 150 })).toEqual({ left: 0, top: 0, width: 250, height: 150 });
	});

	it("is what the bars measure from", () => {
		globalThis.canvas = { stage: { scale: { x: 1 }, worldTransform: { apply: ({ x, y }) => ({ x, y }) } } };
		try {
			const surface = canvasSurface(() => ({ frame: { x: 300, y: 200, scale: 1 }, board: { width: 10, height: 10 } }),
				() => ({ left: 96, top: 0, width: 1448, height: 916 }));
			expect(surface.offset).toEqual({ x: 204, y: 200 });
			expect(surface.viewSize).toEqual({ width: 1448, height: 916 });
		} finally {
			delete globalThis.canvas;
		}
	});

	// The top of the room Arrange lays the web out in (the layer's `_forcesView`).
	it("is measured below Arrange's bar and the board tabs, whichever reaches further down", () => {
		const bars = new SceneBars({ plan: () => null, frame: () => null });
		const shown = bottom => ({ hidden: false, getBoundingClientRect: () => ({ bottom, height: 30 }) });
		const tabs = shown(44);
		bars.root = { querySelector: sel => (sel === ".stonetop-relmap-scene-boards" ? tabs : null) };
		bars.forceBar = shown(60);
		expect(bars.floatsBottom()).toBe(60);
		tabs.getBoundingClientRect = () => ({ bottom: 80, height: 30 });
		expect(bars.floatsBottom()).toBe(80);
		bars.forceBar.hidden = true;
		tabs.hidden = true;
		expect(bars.floatsBottom()).toBeNull();
	});
});

describe("a group's corner dragged, worked out once for both views", () => {
	const board = { width: 1000, height: 800, r: 30 };
	const graph = () => ({
		nodes: { a: { x: 10, y: 10, name: "A" }, b: { x: 40, y: 30, name: "B" } },
		edges: {},
		groups: { g: { name: "G", members: { a: true, b: true }, shape: "box", ink: "rose", grow: null } },
	});

	it("grows a group outward, and nobody leaves it", async () => {
		const { groupResize, groupResizeState, groupResizeWrite } = await import("../../module/relmap/relmap-edits.js");
		const state = groupResizeState(graph(), board);
		const rect = state.shapes.get("g").outline.rect;
		const resize = groupResize(state, "g", "se", { x: rect.right + 100, y: rect.bottom + 50 });
		expect(resize.leaving).toEqual([]);
		expect(resize.grow.right).toBeGreaterThan(0);
		const write = groupResizeWrite(state, graph(), "g", resize);
		expect(Object.keys(write.patch).some(key => key.endsWith("groups.g.grow"))).toBe(true);
	});

	it("takes out whoever the corner is dragged in across, and refuses to leave nobody in it", async () => {
		const { groupResize, groupResizeState, groupResizeWrite } = await import("../../module/relmap/relmap-edits.js");
		const state = groupResizeState(graph(), board);
		const rect = state.shapes.get("g").outline.rect;
		// The far corner pulled in past B's face, which sits at (400, 240).
		const shrunk = groupResize(state, "g", "se", { x: 300, y: 200 });
		expect(shrunk.leaving).toEqual(["b"]);
		const write = groupResizeWrite(state, graph(), "g", shrunk);
		expect(Object.entries(write.patch).some(([key]) => key.includes("groups.g.members") && key.includes("b"))).toBe(true);
		// Both corners crossed: a group of nobody is refused.
		const none = { ...shrunk, staying: [], leaving: ["a", "b"] };
		expect(groupResizeWrite(state, graph(), "g", none)).toEqual({ empty: true });
		expect(rect).toBeTruthy();
	});

	it("leaves the stored group as it was while showing it at another size", async () => {
		const { groupResize, groupResizeState, groupsResized } = await import("../../module/relmap/relmap-edits.js");
		const state = groupResizeState(graph(), board);
		const rect = state.shapes.get("g").outline.rect;
		const resize = groupResize(state, "g", "se", { x: rect.right + 100, y: rect.bottom + 50 });
		const shown = groupsResized(state, "g", resize).find(shape => shape.id === "g");
		expect(shown.outline.rect.right).toBeGreaterThan(rect.right);
		expect(state.graph.groups.g.grow).toBeNull();
	});
});

describe("the boards' strip over a Scene", () => {
	it("is shown only with another board to go to, marks this one, and goes to the one pressed", async () => {
		const canvasEl = document.createElement("canvas");
		canvasEl.id = "board";
		document.body.append(canvasEl);
		const goToBoard = vi.fn();
		const bars = new SceneBars({
			plan: () => null, frame: () => null, canEdit: () => true, goToBoard,
			doc: () => null, entry: () => null, graph: () => null, stored: () => null,
		});
		try {
			await bars.paintBoards([{ id: "P1", name: "Court" }], "P1", true);
			expect(bars.boardsEl?.hidden ?? true).toBe(true);
			await bars.paintBoards([{ id: "P1", name: "Court" }, { id: "P2", name: "<Docks>" }], "P1", true);
			const tabs = [...bars.boardsEl.querySelectorAll("[data-relmap-page]")];
			expect(bars.boardsEl.hidden).toBe(false);
			expect(tabs.map(tab => tab.textContent)).toEqual(["Court", "<Docks>"]);
			expect(tabs[0].getAttribute("aria-current")).toBe("page");
			tabs[0].click();
			expect(goToBoard).not.toHaveBeenCalled();
			tabs[1].click();
			expect(goToBoard).toHaveBeenCalledWith("P2");
			// With the map's tools put away, gone.
			await bars.paintBoards([], "", false);
			expect(bars.boardsEl.hidden).toBe(true);
		} finally {
			bars.destroy();
			canvasEl.remove();
		}
	});
});
