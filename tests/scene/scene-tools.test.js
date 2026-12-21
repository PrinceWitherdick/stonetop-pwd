// @vitest-environment happy-dom
// Map tools: the map window's footer for a board on a Scene (scene/SceneToolsWindow.js), the layer's
// side of it (RelmapCanvasLayer `toolsState`, `pickTool`, `addSomeone`, `setCaptionsShown`), and the
// "Add someone" flow the window and the Scene now share (dialogs/add-someone.js).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Handlebars from "handlebars";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PICKED_ASIDE } from "../../module/dialogs/PersonPickerDialog.js";

const MODULE = "stonetop-pwd";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const TOOLS_TEMPLATE = "templates/dialogs/scene-tools.hbs";
const WINDOW_TEMPLATE = "templates/dialogs/relationship-map.hbs";

let SceneToolsWindow;
let toggleSceneTools;
let createRelmapCanvasLayer;
let addSomeone;
let weightRuns;

/** Core's InteractionLayer, as far as the layer's constructor leans on it. */
class FakeInteractionLayer {
	static get layerOptions() { return {}; }
}

beforeAll(async () => {
	globalThis.PIXI = { Container: class {}, Graphics: class {} };
	globalThis.foundry.canvas = { layers: { InteractionLayer: FakeInteractionLayer } };
	({ SceneToolsWindow, toggleSceneTools } = await import("../../module/scene/SceneToolsWindow.js"));
	({ createRelmapCanvasLayer } = await import("../../module/scene/RelmapCanvasLayer.js"));
	({ addSomeone } = await import("../../module/dialogs/add-someone.js"));
	({ weightRuns } = await import("../../module/relmap/relmap-footer.js"));
});

afterAll(() => {
	delete globalThis.PIXI;
	delete globalThis.foundry.canvas;
});

/** This browser's dial record, as `game.settings` keeps it. */
let stored;
beforeEach(() => {
	stored = {};
	globalThis.game.settings = {
		get: (_module, key) => stored[key],
		set: (_module, key, value) => { stored[key] = value; return Promise.resolve(value); },
	};
});
afterEach(() => {
	delete globalThis.game.settings;
	delete globalThis.game.actors;
	delete globalThis.game.user;
	delete globalThis.game.activeTool;
	delete globalThis.ui.controls;
});

/** A board page, as `readGraph` reads one. */
function boardDoc(nodes = {}) {
	const flag = { version: 1, nodes, edges: {}, groups: {} };
	return {
		id: "p1",
		getFlag: (module, key) => (module === MODULE && key === "relationshipMap" ? flag : undefined),
	};
}

// ── The markup ──────────────────────────────────────────────────────────────────────────────────

describe("the Map tools window's markup", () => {
	const render = Handlebars.compile(read(TOOLS_TEMPLATE));
	const data = (over = {}) => ({
		...weightRuns({ name: 100, word: 120, line: 50, head: 300 }),
		weightGroup: "How heavily", drawnHead: "Drawn", editHead: "Edit",
		labelsLabel: "Hide labels", hideLabels: false,
		canEdit: true, lookOnly: "Look only",
		tools: [
			{ name: "arrange", icon: "fas fa-hand", label: "Move", hint: "Move hint", pressed: true },
			{ name: "lines", icon: "fas fa-bezier-curve", label: "Draw lines", hint: "Lines hint", pressed: false },
		],
		forcesOn: false, forcesLabel: "Arrange", forcesHint: "Arrange hint",
		undoNothing: "Nothing", redoNothing: "Nothing again",
		addLabel: "Add someone", addHint: "Add hint",
		...over,
	});
	const dom = html => { const div = document.createElement("div"); div.innerHTML = html; return div; };

	it("draws all four dials, names first, with the captions box after the rule", () => {
		const root = dom(render(data()));
		const order = [...root.querySelectorAll(".stonetop-relmap-scene-tools-dialrow, .stonetop-relmap-foot-check")]
			.map(el => el.querySelector("[data-relmap-weight]")?.dataset.relmapWeight ?? "box");
		expect(order).toEqual(["name", "box", "word", "line", "head"]);
		// Each dial says where it stands, and goes dead at its ends.
		const now = key => root.querySelector(`[data-relmap-weight="${key}"][data-relmap-step="0"]`);
		expect(now("word").textContent).toBe("120%");
		expect(root.querySelector('[data-relmap-weight="line"][data-relmap-step="-1"]').disabled).toBe(true);
		expect(root.querySelector('[data-relmap-weight="head"][data-relmap-step="1"]').disabled).toBe(true);
		expect(now("name").getAttribute("aria-disabled")).toBe("true");
	});

	it("offers the board's tools to an editor, and says so to a reader who may only look", () => {
		const editor = dom(render(data()));
		const actions = [...editor.querySelectorAll("[data-relmap-action]")].map(el => el.dataset.relmapAction);
		for (const action of ["tool", "undo", "redo", "forces", "add", "hidelabels", "weight"]) {
			expect(actions).toContain(action);
		}
		expect(editor.querySelector('[data-relmap-tool="arrange"]').getAttribute("aria-pressed")).toBe("true");
		const looker = dom(render(data({ canEdit: false })));
		const left = [...looker.querySelectorAll("[data-relmap-action]")].map(el => el.dataset.relmapAction);
		expect(left).not.toContain("undo");
		expect(left).not.toContain("add");
		expect(left).toContain("weight");
		expect(left).not.toContain("window");
		expect(looker.textContent).toContain("Look only");
	});

	it("puts Grow Scene to fit to the right of Arrange, for whoever may change the Scene", () => {
		const row = dom(render(data({ canGrow: true, growLabel: "Grow", growHint: "Grow hint" })))
			.querySelector(".stonetop-relmap-scene-tools-row--arrange");
		expect([...row.children].map(el => el.dataset.relmapAction)).toEqual(["forces", "grow"]);
		const grow = row.querySelector("[data-relmap-action='grow']");
		expect(grow.getAttribute("aria-label")).toBe("Grow hint");
		expect(grow.hasAttribute("aria-pressed")).toBe(false);
		expect(dom(render(data({ canGrow: false }))).querySelector("[data-relmap-action='grow']")).toBeNull();
	});

	// The dial's buttons are the footer's, so the same painter and press serve both: ONE partial
	// (templates/dialogs/partials/relationship-map-dial.hbs), drawn by both templates, with the footer's
	// glyph and tooltips asked for there and left off here.
	it("draws each dial with the window footer's own partial, less its glyph and tooltip", () => {
		const PARTIAL = /\{\{> "stonetop\.relationship-map-dial"([^}]*)\}\}/g;
		const invoked = file => [...read(file).matchAll(PARTIAL)].map(m => m[1].trim());
		expect(invoked(WINDOW_TEMPLATE)).toEqual(["mark=true tips=true", "mark=true tips=true"]);
		expect(invoked(TOOLS_TEMPLATE)).toEqual([""]);
		// And neither template keeps a copy of the dial's buttons of its own.
		for (const file of [WINDOW_TEMPLATE, TOOLS_TEMPLATE]) {
			expect(read(file)).not.toMatch(/class="stonetop-relmap-heft-(?:step|now)" data-relmap-action="weight"/);
		}
		const root = dom(render(data()));
		expect(root.querySelector(".stonetop-relmap-heft-mark")).toBeNull();
		expect(root.querySelectorAll(".stonetop-relmap-heft-dial")).toHaveLength(4);
	});

	it("shows no hover tooltip on anything", () => {
		expect(read(TOOLS_TEMPLATE)).not.toMatch(/data-tooltip/);
		expect(render(data())).not.toMatch(/data-tooltip/);
	});
});

// ── The window ──────────────────────────────────────────────────────────────────────────────────

describe("the Map tools window", () => {
	/** The window over its own rendered markup, and a layer stood in for. */
	function toolsFor(state = {}) {
		const doc = boardDoc();
		const layer = {
			state: {
				key: "m.p1.true", name: "The Court", canEdit: true, canGrow: true, doc, captionsHidden: false, forcesOn: false,
				tools: [
					{ name: "arrange", icon: "a", label: "stonetop.relmap.sceneTools.hand", hint: "stonetop.relmap.scene.arrange", pressed: true },
					{ name: "lines", icon: "l", label: "stonetop.relmap.lineTool", hint: "stonetop.relmap.scene.lines", pressed: false },
				],
				...state,
			},
			toolsState() { return this.state; },
			pickTool: vi.fn(),
			setForces: vi.fn(),
			growSceneToFit: vi.fn(),
			stepHistory: vi.fn(),
			addSomeone: vi.fn(),
			openWindow: vi.fn(),
			setCaptionsShown: vi.fn(),
		};
		const app = new SceneToolsWindow({ layer: () => layer });
		const host = document.createElement("div");
		host.innerHTML = Handlebars.compile(read(TOOLS_TEMPLATE))(app.getData());
		app.element = [host];
		return { app, layer, root: host.querySelector(".stonetop-relmap-scene-tools") };
	}

	// ⚠ AppV1 keeps its render state in `_state`: a method of that name made every render throw.
	it("leaves AppV1's own fields alone", () => {
		for (const name of ["_state", "_element", "position", "options"]) {
			expect(Object.getOwnPropertyNames(SceneToolsWindow.prototype)).not.toContain(name);
		}
	});

	it("is titled just Map tools, and opens the map from its title bar", () => {
		const { app, layer } = toolsFor();
		expect(app.title).toBe("Map tools");
		const open = app._getHeaderButtons().find(b => b.class === "stonetop-relmap-scene-tools-open");
		expect(open).toMatchObject({ label: "Open map", icon: "fas fa-book-open" });
		open.onclick();
		expect(layer.openWindow).toHaveBeenCalled();
	});

	it("sends each press where the same press goes from the window or the Scene controls", () => {
		const { app, layer, root } = toolsFor();
		const press = sel => app._press(root.querySelector(sel).dataset.relmapAction, root.querySelector(sel));
		press('[data-relmap-tool="lines"]');
		expect(layer.pickTool).toHaveBeenCalledWith("lines");
		press("[data-relmap-action='forces']");
		expect(layer.setForces).toHaveBeenCalledWith(true);
		press("[data-relmap-action='grow']");
		expect(layer.growSceneToFit).toHaveBeenCalled();
		press("[data-relmap-action='add']");
		expect(layer.addSomeone).toHaveBeenCalled();
		app._press("undo");
		app._press("redo");
		expect(layer.stepHistory.mock.calls).toEqual([["back"], ["forward"]]);
	});

	it("moves a dial in this browser's record, and paints it at once", () => {
		const { app, root } = toolsFor();
		const heavier = root.querySelector('[data-relmap-weight="word"][data-relmap-step="1"]');
		app._press("weight", heavier);
		expect(stored.relmapWeights.word).toBe(110);
		expect(root.querySelector('[data-relmap-weight="word"][data-relmap-step="0"]').textContent).toBe("110%");
		// The readout puts it back.
		app._press("weight", root.querySelector('[data-relmap-weight="word"][data-relmap-step="0"]'));
		expect(stored.relmapWeights.word).toBe(100);
		expect(root.querySelector(".stonetop-relmap-live").textContent).toContain("100%");
	});

	it("paints what changed on the Scene without rendering again", () => {
		const { app, layer, root } = toolsFor();
		app._renderedFor = layer.state.key;
		Object.defineProperty(app, "rendered", { get: () => true });
		app.render = vi.fn();
		layer.state = {
			...layer.state, forcesOn: true, captionsHidden: true,
			tools: layer.state.tools.map(tool => ({ ...tool, pressed: tool.name === "lines" })),
		};
		stored.relmapWeights = { name: 150 };
		app.follow();
		expect(app.render).not.toHaveBeenCalled();
		expect(root.querySelector('[data-relmap-tool="lines"]').getAttribute("aria-pressed")).toBe("true");
		expect(root.querySelector('[data-relmap-tool="arrange"]').getAttribute("aria-pressed")).toBe("false");
		expect(root.querySelector("[data-relmap-action='forces']").getAttribute("aria-pressed")).toBe("true");
		expect(root.querySelector("[data-relmap-action='hidelabels']").checked).toBe(true);
		expect(root.querySelector('[data-relmap-weight="name"][data-relmap-step="0"]').textContent).toBe("150%");
		// With Arrange on, Undo stands down and says why, as the window's does.
		expect(root.querySelector("[data-relmap-action='undo']").getAttribute("aria-label"))
			.toBe(game.i18n.localize("stonetop.relmap.forces.noUndo"));
		// Said to a screen reader, never as a hover tooltip.
		expect(root.querySelector("[data-relmap-action='undo']").dataset.tooltipText).toBeUndefined();
		expect(root.querySelector("[data-relmap-action='redo']").dataset.tooltipText).toBeUndefined();
	});

	it("renders again for another board, and goes away when there is none", () => {
		const { app, layer } = toolsFor();
		app._renderedFor = layer.state.key;
		Object.defineProperty(app, "rendered", { get: () => true });
		app.render = vi.fn();
		app.close = vi.fn();
		layer.state = { ...layer.state, key: "m.p2.true" };
		app.follow();
		expect(app.render).toHaveBeenCalled();
		layer.state = { ...layer.state, doc: null };
		app.follow();
		expect(app.close).toHaveBeenCalled();
	});

	it("is one window: the button puts it away again", () => {
		const first = toggleSceneTools(() => null);
		expect(first).toBeInstanceOf(SceneToolsWindow);
		Object.defineProperty(first, "rendered", { get: () => true });
		first.close = vi.fn(SceneToolsWindow.prototype.close);
		expect(toggleSceneTools(() => null)).toBeNull();
		expect(first.close).toHaveBeenCalled();
	});
});

// ── The layer's side ────────────────────────────────────────────────────────────────────────────

describe("a Scene's layer, as the Map tools see it", () => {
	function layerOver({ canEdit = true, nodes = {} } = {}) {
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		const doc = boardDoc(nodes);
		layer.board = { doc, entry: { id: "m", name: "Court map" }, page: { id: "p1", name: "The Court" } };
		Object.defineProperty(layer, "canEdit", { get: () => canEdit });
		layer.writeEdit = vi.fn(async () => true);
		return { layer, doc };
	}

	it("says which board, who may edit it, and which tool is picked in the map's controls", () => {
		globalThis.ui.controls = { control: { name: "stonetopRelmap" } };
		globalThis.game.activeTool = "lines";
		const { layer } = layerOver();
		const state = layer.toolsState();
		expect(state.tools.map(tool => tool.name)).toEqual(["arrange", "lines", "group"]);
		expect(state.tools.find(tool => tool.pressed).name).toBe("lines");
		// Another group of core's up: none of the map's three is picked.
		globalThis.ui.controls = { control: { name: "tokens" } };
		expect(layer.toolsState().tools.some(tool => tool.pressed)).toBe(false);
		// A reader who may only look has the hand alone, and a different key.
		const looker = layerOver({ canEdit: false }).layer.toolsState();
		expect(looker.tools.map(tool => tool.name)).toEqual(["arrange"]);
		expect(looker.key).not.toBe(state.key);
	});

	it("offers Grow Scene to fit to whoever may change the Scene, and renders again when that changes", () => {
		let may = true;
		const was = globalThis.canvas;
		globalThis.canvas = { ...was, scene: { canUserModify: () => may } };
		try {
			const { layer } = layerOver();
			const mayGrow = layer.toolsState();
			expect(mayGrow.canGrow).toBe(true);
			may = false;
			const mayNot = layer.toolsState();
			expect(mayNot.canGrow).toBe(false);
			expect(mayNot.key).not.toBe(mayGrow.key);
		} finally {
			globalThis.canvas = was;
		}
	});

	it("picks a tool through core's controls, with the map's group up", () => {
		const activate = vi.fn();
		globalThis.ui.controls = { activate };
		const { layer } = layerOver();
		layer.pickTool("group");
		expect(activate).toHaveBeenCalledWith({ control: "stonetopRelmap", tool: "group" });
		layer.pickTool("select");
		expect(activate).toHaveBeenCalledTimes(1);
	});

	it("hides and shows the Scene's captions from the Map tools' box", () => {
		const { layer } = layerOver();
		layer.setCaptionsShown(false);
		expect(layer.toolsState().captionsHidden).toBe(true);
		layer.setCaptionsShown(true);
		expect(layer.toolsState().captionsHidden).toBe(false);
	});

	it("adds one person, or several in one write, as one step of the board's history", async () => {
		globalThis.game.user = { isGM: true };
		globalThis.game.actors = { contents: [
			{ uuid: "Actor.a", name: "Ann", type: "npc" }, { uuid: "Actor.b", name: "Bob", type: "npc" }, { uuid: "Actor.c", name: "Cy", type: "npc" },
		] };
		const { layer } = layerOver();
		await layer.addSomeone({ pick: async () => ["Actor.a"] });
		expect(layer.writeEdit).toHaveBeenCalledTimes(1);
		const [onePatch, oneOpts] = layer.writeEdit.mock.calls[0];
		expect(Object.entries(onePatch).some(([key, value]) => key.endsWith(".uuid") && value === "Actor.a")).toBe(true);
		expect(oneOpts.label).toContain("Ann");
		await layer.addSomeone({ pick: async () => ["Actor.b", "Actor.c"] });
		expect(layer.writeEdit).toHaveBeenCalledTimes(2);
		const [manyPatch] = layer.writeEdit.mock.calls[1];
		const uuids = Object.entries(manyPatch).filter(([key]) => key.endsWith(".uuid")).map(([, value]) => value);
		expect(uuids.sort()).toEqual(["Actor.b", "Actor.c"]);
	});

	it("adds nobody for a reader who may only look", async () => {
		const { layer } = layerOver({ canEdit: false });
		const pick = vi.fn();
		expect(await layer.addSomeone({ pick })).toBeNull();
		expect(pick).not.toHaveBeenCalled();
	});
});

// ── The shared flow ─────────────────────────────────────────────────────────────────────────────

describe("Add someone, for any view of a board", () => {
	function viewOver(nodes = {}) {
		const doc = boardDoc(nodes);
		return {
			doc,
			stillOn: vi.fn(() => true),
			seatOne: vi.fn(async () => true),
			seatMany: vi.fn(async () => true),
			notify: vi.fn(),
		};
	}

	it("offers only who this reader can see, and nobody already on the board", async () => {
		globalThis.game.user = { isGM: false };
		globalThis.game.actors = { contents: [
			{ uuid: "Actor.on", name: "On", type: "npc" }, { uuid: "Actor.hid", name: "Hid", type: "npc", visible: false }, { uuid: "Actor.new", name: "New", type: "npc" },
		] };
		const view = viewOver({ n1: { uuid: "Actor.on", name: "On", x: 50, y: 50 } });
		const pick = vi.fn(async () => null);
		await addSomeone(view, { pick });
		expect(pick.mock.calls[0][0].options.map(option => option.id)).toEqual(["Actor.new"]);
	});

	it("goes to New person from the chooser, and tells a reader with nobody left who may not make one", async () => {
		globalThis.game.user = { isGM: true };
		globalThis.game.actors = { contents: [{ uuid: "Actor.x", name: "X", type: "npc" }] };
		const view = viewOver();
		const made = { uuid: "Actor.made", name: "Made" };
		await addSomeone(view, { pick: async () => PICKED_ASIDE, create: async () => made });
		expect(view.seatOne).toHaveBeenCalledWith(
			expect.objectContaining({ nodes: expect.any(Object) }), made, expect.objectContaining({ left: expect.any(Number) }));
		globalThis.game.user = { isGM: false };
		globalThis.game.actors = { contents: [] };
		const other = viewOver();
		await addSomeone(other, { pick: vi.fn() });
		expect(other.notify).toHaveBeenCalledWith("info", game.i18n.localize("stonetop.relmap.everyoneAdded"));
	});

	it("seats nobody once the view has moved to another board", async () => {
		globalThis.game.user = { isGM: true };
		globalThis.game.actors = { contents: [{ uuid: "Actor.x", name: "X", type: "npc" }] };
		const view = viewOver();
		view.stillOn = vi.fn(() => false);
		await addSomeone(view, { pick: async () => ["Actor.x"] });
		expect(view.seatOne).not.toHaveBeenCalled();
		expect(view.seatMany).not.toHaveBeenCalled();
	});
});
