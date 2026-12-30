// The Scene's board as drawn: board-graphics.js and the canvas layer, against a stand-in PIXI. Not
// what the board looks like (that needs a real canvas, and the live checks), but the bookkeeping the
// drawing turns on: which Graphics it draws with and how it fills, a picture that arrives after the
// board is gone, a chip's own picture loaded and baked at the size it is seen at, where the sheet is
// laid before the type is rastered, a face kept on the canvas while it is carried, and the computer's
// light or dark followed and let go of.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadChipImage } from "../../module/utils/chip-image.js";

// ── A stand-in PIXI, just wide enough ───────────────────────────────────────────────────────────

const point = () => ({ x: 0, y: 0, set(x, y = x) { this.x = x; this.y = y; } });

class FakeDisplay {
	constructor() {
		this.position = point();
		this.scale = point();
		this.pivot = point();
		this.children = [];
		this.parent = null;
		this.alpha = 1;
		this.visible = true;
		this._destroyed = false;
	}
	get destroyed() { return this._destroyed; }
	destroy() { this._destroyed = true; }
}

class FakeContainer extends FakeDisplay {
	addChild(child) { this.children.push(child); child.parent = this; return child; }
	addChildAt(child, index) { this.children.splice(index, 0, child); child.parent = this; return child; }
	getChildIndex(child) { return this.children.indexOf(child); }
	removeChild(child) { this.children = this.children.filter(one => one !== child); return child; }
	removeChildren() { const out = this.children; this.children = []; return out; }
}

/** Every drawing call recorded, chainable, as Graphics' are. */
class FakeGraphics extends FakeDisplay {
	constructor() {
		super();
		this.calls = [];
	}
	clear() { this.calls = []; return this; }
}
for (const name of [
	"beginFill", "endFill", "beginTextureFill", "lineStyle", "moveTo", "lineTo", "quadraticCurveTo",
	"drawRect", "drawRoundedRect", "drawCircle", "drawEllipse", "drawPolygon", "drawShape",
]) {
	FakeGraphics.prototype[name] = function (...args) { this.calls.push([name, ...args]); return this; };
}
class FakeSmoothGraphics extends FakeGraphics {}

/** Every PIXI.Text made, so a test can count what a paint set again. */
const madeTexts = [];
class FakeText extends FakeDisplay {
	constructor(text, style) {
		super();
		this.text = text;
		this.style = style;
		this.angle = 0;
		this.resolution = 1;
		madeTexts.push(this);
	}
}
class FakeTextStyle {
	constructor(look) { Object.assign(this, look); }
	toFontString() { return `${this.fontSize}px ${this.fontFamily}`; }
}

const madeTextures = [];
function fakeTexture(source = null, { width = 64, height = 64 } = {}) {
	return {
		valid: true, width, height,
		baseTexture: { resource: { source }, destroy: vi.fn() },
		destroy: vi.fn(),
	};
}

const PIXI_FAKE = {
	Container: FakeContainer,
	Graphics: FakeGraphics,
	smooth: { SmoothGraphics: FakeSmoothGraphics },
	Sprite: class extends FakeDisplay { constructor(texture) { super(); this.texture = texture; } },
	Texture: { from: source => { const t = fakeTexture(source, source); madeTextures.push(t); return t; } },
	Text: FakeText,
	TextStyle: FakeTextStyle,
	TextMetrics: {
		measureText: text => ({ width: String(text).length * 6 }),
		measureFont: () => ({ ascent: 10, descent: 3, fontSize: 13 }),
	},
	LINE_CAP: { ROUND: "round" },
	LINE_JOIN: { ROUND: "round", BEVEL: "bevel" },
};

let BoardGraphics;
let chipRasterPx;
let chipSilhouette;
let createRelmapCanvasLayer;
let installSceneBoardHooks;
let showsOtherBoard;
let outlineCanvasOnly;
let outlineAsCore;

/** Core's InteractionLayer, as far as the layer leans on it: a container, which holds the hand. */
class FakeInteractionLayer extends FakeContainer {
	static get layerOptions() { return {}; }
	async _draw() {}
	async _tearDown() {}
}

/** Core's MouseInteractionManager, as the hand under Tokens makes one: what it was given, kept. */
class FakeMouseManager {
	constructor(object, layer, permissions, callbacks) {
		Object.assign(this, { object, layer, permissions, callbacks });
	}
	activate() {
		this.object.eventMode = "static";
		return this;
	}
}

let schemeListeners;

beforeAll(async () => {
	globalThis.PIXI = PIXI_FAKE;
	globalThis.foundry.canvas = {
		layers: { InteractionLayer: FakeInteractionLayer },
		interaction: { MouseInteractionManager: FakeMouseManager },
	};
	vi.doMock("../../module/dialogs/RelationshipMapWindow.js", () => ({ openRelationshipMap: vi.fn() }));
	({ BoardGraphics, chipRasterPx, chipSilhouette } = await import("../../module/scene/board-graphics.js"));
	({ createRelmapCanvasLayer, installSceneBoardHooks, outlineAsCore, outlineCanvasOnly, showsOtherBoard } = await import("../../module/scene/RelmapCanvasLayer.js"));
});

afterAll(() => {
	delete globalThis.PIXI;
	delete globalThis.foundry.canvas;
});

beforeEach(() => {
	schemeListeners = new Set();
	globalThis.matchMedia = () => ({
		matches: false,
		addEventListener: (type, fn) => { if (type === "change") schemeListeners.add(fn); },
		removeEventListener: (type, fn) => { if (type === "change") schemeListeners.delete(fn); },
	});
});

afterEach(() => {
	delete globalThis.matchMedia;
	delete globalThis.Image;
	delete globalThis.document;
	delete globalThis.canvas;
	delete globalThis.HTMLVideoElement;
	delete globalThis.game.video;
	madeTextures.length = 0;
	madeTexts.length = 0;
	vi.useRealTimers();
});

// ── Drawing smooth ──────────────────────────────────────────────────────────────────────────────

describe("drawing smooth on a canvas core draws without antialiasing", () => {
	it("draws every layer with SmoothGraphics by name", () => {
		const board = new BoardGraphics();
		for (const layer of [board.ground, board.lines, board.heads, board.groupFills, board.movingLines]) {
			expect(layer).toBeInstanceOf(FakeSmoothGraphics);
		}
	});

	// ⚠ SmoothGraphics smooths a stroke always and a fill only when asked (`beginFill`'s third argument).
	it("asks for a smooth edge on every fill", () => {
		const board = new BoardGraphics();
		const chip = board._chipBox(0, 0, 40, 12, { color: 0xffffff, alpha: 1 }, 6);
		expect(chip.calls.find(call => call[0] === "beginFill")).toEqual(["beginFill", 0xffffff, 1, true]);
		board.style = { head: () => ({ size: 8, colour: { color: 0, alpha: 1 }, opacity: 1 }) };
		board.lit = null;
		const heads = new FakeSmoothGraphics();
		board._headsInto(heads, [{ heads: [{ x: 10, y: 10, angle: 0 }] }]);
		expect(heads.calls.find(call => call[0] === "beginFill")?.[3]).toBe(true);
	});
});

// ── Words typed on a line ───────────────────────────────────────────────────────────────────────

describe("words typed on one line of a drawn board", () => {
	function typedOn() {
		const board = new BoardGraphics();
		board.plan = { edges: [] };
		board.style = { captionLitWeight: 700 };
		board._drawStrokes = vi.fn();
		board._drawPicked = vi.fn();
		board._caption = vi.fn(edge => Object.assign(new FakeDisplay(), { words: edge.caption.text }));
		const [before, old, after] = ["x", "e", "y"].map(id => {
			const t = board.captions.addChild(new FakeDisplay());
			board._captionTexts.set(id, t);
			return t;
		});
		return { board, before, old, after };
	}

	it("sets that one caption again in its old place, and no other", () => {
		const { board, before, old, after } = typedOn();
		board.sayLine({ id: "e", caption: { text: "owes" } });
		const [first, made, last] = board.captions.children;
		expect([first, last]).toEqual([before, after]);
		expect(made.words).toBe("owes");
		expect(board._captionTexts.get("e")).toBe(made);
		expect(board._caption).toHaveBeenCalledTimes(1);
		expect(old.destroyed).toBe(true);
		expect(before.destroyed || after.destroyed).toBe(false);
		// The stroke is re-cut for the words.
		expect(board._drawStrokes).toHaveBeenCalled();
	});

	it("takes the caption off where its words are all rubbed out", () => {
		const { board, old } = typedOn();
		board.sayLine({ id: "e", caption: null });
		expect(board._captionTexts.has("e")).toBe(false);
		expect(board.captions.children).not.toContain(old);
		expect(old.destroyed).toBe(true);
	});
});

// ── Pictures that arrive late ───────────────────────────────────────────────────────────────────

describe("a picture arriving after the board is gone", () => {
	it("frees a video's copy that finishes loading into a destroyed board", async () => {
		globalThis.HTMLVideoElement = class {};
		const video = new globalThis.HTMLVideoElement();
		let arrive;
		globalThis.foundry.canvas.loadTexture = () => new Promise(resolve => { arrive = resolve; });
		const clone = fakeTexture(Object.assign(new globalThis.HTMLVideoElement(), { pause: vi.fn() }));
		globalThis.game.video = { cloneTexture: vi.fn(async () => clone) };
		const board = new BoardGraphics();
		const loading = board._texture("actor.webm", { still: true });
		board.destroy();
		arrive(fakeTexture(video));
		expect(await loading).toBeNull();
		expect(clone.baseTexture.destroy).toHaveBeenCalled();
		expect(board._owned.size).toBe(0);
		delete globalThis.foundry.canvas.loadTexture;
	});

	it("keeps a copy that arrives while the board stands, and frees it with the board", async () => {
		globalThis.HTMLVideoElement = class {};
		const clone = fakeTexture(Object.assign(new globalThis.HTMLVideoElement(), { pause: vi.fn() }));
		globalThis.foundry.canvas.loadTexture = async () => fakeTexture(new globalThis.HTMLVideoElement());
		globalThis.game.video = { cloneTexture: async () => clone };
		const board = new BoardGraphics();
		expect(await board._texture("actor.webm", { still: true })).toBe(clone);
		expect(board._owned.has(clone)).toBe(true);
		board.destroy();
		expect(clone.baseTexture.destroy).toHaveBeenCalled();
		delete globalThis.foundry.canvas.loadTexture;
	});

	it("bakes no chip for a board destroyed while its picture loaded", async () => {
		let image;
		globalThis.Image = class { set src(value) { this._src = value; image = this; } };
		const board = new BoardGraphics();
		const baking = board._tinted("sigil.png", { color: 0xff0000, alpha: 1 }, 11);
		board.destroy();
		image.naturalWidth = 32;
		image.naturalHeight = 32;
		image.onload();
		expect(await baking).toBeNull();
		expect(madeTextures).toHaveLength(0);
	});
});

// 2026-12-21: only the chips a draw drew were walked, so a chip taken off everybody (or worn in another
// colour now) kept every size it was ever baked at until the Scene went.
describe("chip pictures a full draw no longer wants", () => {
	it("frees the sizes no longer drawn, and every size of a chip not drawn at all", async () => {
		const board = new BoardGraphics();
		const kept = fakeTexture();
		const smaller = fakeTexture();
		const gone = fakeTexture();
		for (const texture of [kept, smaller, gone]) board._owned.add(texture);
		board._tints = new Map([
			["worn", new Map([[64, Promise.resolve(kept)], [32, Promise.resolve(smaller)]])],
			["taken off", new Map([[64, Promise.resolve(gone)]])],
		]);
		board._tintsDrawn = new Map([["worn", new Set([64])]]);
		board._dropTints();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect([...board._tints.keys()]).toEqual(["worn"]);
		expect([...board._tints.get("worn").keys()]).toEqual([64]);
		expect(smaller.baseTexture.destroy).toHaveBeenCalled();
		expect(gone.baseTexture.destroy).toHaveBeenCalled();
		expect(kept.baseTexture.destroy).not.toHaveBeenCalled();
		expect([...board._owned]).toEqual([kept]);
	});

	it("frees nothing after a relayout, which keeps every other chip's sprite standing", () => {
		const board = new BoardGraphics();
		const tint = fakeTexture();
		board._tints = new Map([["worn", new Map([[64, Promise.resolve(tint)]])]]);
		board._tintsDrawn = null;
		board._dropTints();
		expect(board._tints.get("worn").size).toBe(1);
	});
});

// ── A chip's own picture ────────────────────────────────────────────────────────────────────────

/** A 2D canvas that records what is drawn on it. */
function fakeCanvasDocument() {
	const drawn = [];
	const ctx = {
		drawImage: (...args) => drawn.push(["drawImage", ...args.slice(1)]),
		fillRect: (...args) => drawn.push(["fillRect", ctx.globalCompositeOperation, ctx.fillStyle, ...args]),
		measureText: text => ({ width: String(text).length * 6 }),
	};
	globalThis.document = {
		createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
	};
	return drawn;
}

describe("a chip's own picture", () => {
	// ⚠ STEPPED: the zoom follows the sheet's scale, which moves with every person stood a little further out.
	it("is rastered for the closest anybody can zoom in, a power of two up, within bounds", () => {
		expect(chipRasterPx(11, 4)).toBe(64);
		expect(chipRasterPx(11, 3)).toBe(64);
		expect(chipRasterPx(8, 4)).toBe(32);
		expect(chipRasterPx(11, 2.9)).toBe(32);
		expect(chipRasterPx(11, 0.5)).toBe(32);
		expect(chipRasterPx(11, 100)).toBe(256);
	});

	it("is fitted whole into the chip's square and painted in its colour", () => {
		const drawn = fakeCanvasDocument();
		const wide = { naturalWidth: 200, naturalHeight: 100 };
		const canvas = chipSilhouette(wide, 64, { color: 0x102030, alpha: 0.5 });
		expect(canvas.width).toBe(64);
		expect(drawn[0]).toEqual(["drawImage", 0, 16, 64, 32]);
		expect(drawn[1]).toEqual(["fillRect", "source-in", "rgba(16, 32, 48, 0.5)", 0, 0, 64, 64]);
	});

	// ⚠ AT THE CHIP'S SIZE, never the picture's: a 4096-pixel sigil is baked 64 pixels a side.
	it("is baked at the size the chip needs, whatever size the picture is", () => {
		const drawn = fakeCanvasDocument();
		const huge = { naturalWidth: 4096, naturalHeight: 4096 };
		expect(chipSilhouette(huge, 64, { color: 0, alpha: 1 }).height).toBe(64);
		expect(drawn[0]).toEqual(["drawImage", 0, 0, 64, 64]);
	});

	it("lays a picture that cannot say its size square, and gives up on one that will not draw", () => {
		const drawn = fakeCanvasDocument();
		chipSilhouette({ naturalWidth: 0, naturalHeight: 0 }, 48, { color: 0, alpha: 1 });
		expect(drawn[0]).toEqual(["drawImage", 0, 0, 48, 48]);
		globalThis.document.createElement = () => ({
			getContext: () => ({ drawImage: () => { throw new Error("broken"); } }),
		});
		expect(chipSilhouette({ naturalWidth: 10, naturalHeight: 10 }, 48, { color: 0, alpha: 1 })).toBeNull();
	});

	it("settles as no icon when the picture fails, and when it never answers", async () => {
		let image;
		globalThis.Image = class { set src(value) { this._src = value; image = this; } };
		const failing = loadChipImage("missing.svg");
		expect(image.crossOrigin).toBe("anonymous");
		image.onerror();
		expect(await failing).toBeNull();

		vi.useFakeTimers();
		const hanging = loadChipImage("slow.svg", { wait: 1000 });
		vi.advanceTimersByTime(1000);
		expect(await hanging).toBeNull();
	});

	it("loads each picture once, and bakes it once per colour and size", async () => {
		fakeCanvasDocument();
		const images = [];
		globalThis.Image = class { set src(value) { this._src = value; images.push(this); } };
		const board = new BoardGraphics();
		const red = board._tinted("sigil.svg", { color: 0xff0000, alpha: 1 }, 11);
		const again = board._tinted("sigil.svg", { color: 0xff0000, alpha: 1 }, 11);
		const blue = board._tinted("sigil.svg", { color: 0x0000ff, alpha: 1 }, 11);
		expect(images).toHaveLength(1);
		Object.assign(images[0], { naturalWidth: 16, naturalHeight: 16 });
		images[0].onload();
		const [one, two, three] = await Promise.all([red, again, blue]);
		expect(one).toBe(two);
		expect(three).not.toBe(one);
		expect(one.width).toBe(chipRasterPx(11, board.imageZoom));
		board.destroy();
		expect(one.baseTexture.destroy).toHaveBeenCalled();
	});
});

// ── How far the board reaches ───────────────────────────────────────────────────────────────────

describe("how far the board as drawn reaches", () => {
	it("takes in the words under the faces and the groups' names", () => {
		const board = new BoardGraphics();
		board.plan = { board: { width: 1000, height: 800 }, nodes: [{ id: "a", x: 500, y: 790 }], groups: [] };
		board.style = { face: { size: 60 } };
		board._nodes.set("a", { children: [{ relmapBox: { left: -80, right: 80, top: 34, bottom: 120 } }] });
		const name = new FakeContainer();
		name.position.set(-40, 10);
		board._groupNameBoxes.set("g", { box: name, w: 100, h: 20 });
		expect(board.extent()).toEqual({ left: -40, top: 0, right: 1000, bottom: 910 });
	});

	// What a Scene opens centred on (scene/scene-view.js): the sheet round them left out.
	it("reaches only as far as what is drawn, with the sheet left out", () => {
		const board = new BoardGraphics();
		board.plan = { board: { width: 1000, height: 800 }, nodes: [{ id: "a", x: 700, y: 200 }], groups: [] };
		board.style = { face: { size: 60 } };
		board._nodes.set("a", { children: [{ relmapBox: { left: -80, right: 80, top: 34, bottom: 120 } }] });
		expect(board.extent({ sheet: false })).toEqual({ left: 620, top: 170, right: 780, bottom: 320 });
	});
});

describe("the link handle on a face", () => {
	/** A board of one person at (500, 300), with the window's handle look: 30px, 33px off the middle each way. */
	function handled() {
		const board = new BoardGraphics();
		board.style = {
			handle: {
				size: 30, dx: 33, dy: -33, reach: 20, borderPx: 1,
				border: { color: 0x333333, alpha: 1 }, ground: { color: 0xffffff, alpha: 0.9 }, glyph: { char: "" },
			},
		};
		const person = new FakeContainer();
		person.position.set(500, 300);
		board._nodes.set("a", person);
		return board;
	}

	it("hangs on the face's corner, and is found within its reach and not past it", () => {
		const board = handled();
		board.setHandle("a");
		expect(board.handleMark.position).toMatchObject({ x: 533, y: 267 });
		expect(board.handleAt({ x: 545, y: 267 })).toBe("a");
		expect(board.handleAt({ x: 555, y: 267 })).toBeNull();
		// A face nobody is drawn for wears no handle.
		board.setHandle("gone");
		expect(board.handle).toBeNull();
		expect(board.handleAt({ x: 533, y: 267 })).toBeNull();
	});

	it("goes with its face when the face is carried, and comes off with a repaint", () => {
		const board = handled();
		board.setHandle("a");
		board.placePerson("a", 100, 100);
		expect(board.handleMark.position).toMatchObject({ x: 133, y: 67 });
		board.clear();
		expect(board.handle).toBeNull();
		expect(board.handleMark.visible).toBe(false);
	});

	// ⚠ ITS LOOK IS THE STYLE'S ALONE: the pointer passing over a row of faces made it again for each.
	it("is made once for its look, and moved and shown from face to face after that", () => {
		const board = handled();
		const other = new FakeContainer();
		other.position.set(100, 100);
		board._nodes.set("b", other);
		board.setHandle("a");
		const [disc] = board.handleMark.children;
		board.setHandle(null);
		expect(board.handleMark.visible).toBe(false);
		board.setHandle("b");
		expect(board.handleMark.visible).toBe(true);
		expect(board.handleMark.children[0]).toBe(disc);
		expect(disc.destroyed).toBe(false);
		expect(board.handleMark.position).toMatchObject({ x: 133, y: 67 });
		// Another look: made again in it.
		board.style = { handle: { ...board.style.handle, size: 40 } };
		board.setHandle("a");
		expect(board.handleMark.children[0]).not.toBe(disc);
		expect(disc.destroyed).toBe(true);
	});
});

// ── A repaint that keeps what it can ────────────────────────────────────────────────────────────

/** A board's look, as board-style.js reads it, with only the numbers the drawing asks for. */
function fakeStyle() {
	const ink = { color: 0x333333, alpha: 1 };
	const face = { fontFamily: "Serif", fontSize: 13, fontWeight: "400", fontStyle: "normal", fontVariant: "normal", letterSpacing: 0 };
	return {
		scales: { head: 1, line: 1, word: 1, name: 1 },
		grounds: null,
		page: { color: 0xffffff, alpha: 1 },
		text: ink,
		quiet: ink,
		panel: { color: 0xffffff },
		ruleStrong: ink,
		captionsDimmed: 0.4,
		captionLitWeight: 700,
		caption: { ...face, fontSize: 12, fill: ink, halo: { color: 0xffffff }, haloPx: 3 },
		face: { size: 60, rimPx: 3, ground: { color: 0xeeeeee, alpha: 1 }, rim: ink },
		faceGlyph: { ...face, char: "?", size: 28, colour: ink },
		missing: { dashed: true, opacity: 0.5 },
		name: { ...face, maxW: 160, padX: 4, lineHeight: 18, ground: { color: 0xffffff, alpha: 1 }, radius: 3, gap: 2 },
		subtitle: { ...face, fontStyle: "italic", uprightStyle: "normal", maxW: 160, padX: 4, lineHeight: 16, ground: null, radius: 3 },
		underGap: 1,
		chip: { ...face, fontSize: 11, height: 14, maxW: 120, padX: 4, borderPx: 1 },
		chipGap: 3,
		chipIconGap: 2,
		chipMore: { ground: ink, border: ink, text: ink },
		chipInk: () => ({ ground: ink, border: ink, text: ink }),
		glyph: () => null,
		groupName: { ...face, maxW: 160, padX: 4, padY: 2, tab: 8, gap: 4, lineHeight: 16, radius: 4, tabRadius: 2, ground: ink, unnamed: { color: ink } },
		groupTab: () => ink,
		group: () => ({ fill: { color: 0, alpha: 0.1 }, width: 2, colour: ink, dashes: null }),
		line: () => ({ width: 3, colour: ink, opacity: 1, dashes: null }),
		head: () => ({ size: 8, colour: ink, opacity: 1 }),
		handle: { size: 30, dx: 33, dy: -33, reach: 20, borderPx: 1, border: ink, ground: ink, glyph: { char: "" } },
	};
}

/** Two people and a line with words on it, planned as the layer plans them, `a` moved by `dx` board px. */
async function plannedBoard({ dx = 0, label = "owes", subtitle = "", chips = null } = {}) {
	const { normalizeGraph } = await import("../../module/relmap/relmap-store.js");
	const { boardPlan } = await import("../../module/scene/board-plan.js");
	const { graphOf } = await import("../fakes/relmap-graph.js");
	const graph = normalizeGraph(graphOf(
		[["a", { name: "Ann", x: 20 + dx, y: 30, subtitle }], ["b", { name: "Bo", x: 80, y: 30 }]],
		[["a", "b", { label }]],
	));
	const plan = boardPlan(graph, { scales: { head: 1, line: 1, word: 1, name: 1 }, measure: text => text.length * 6, basePx: 12 });
	if (chips) plan.nodes[0].chipRows = chips;
	return plan;
}

describe("a repaint that keeps what it can", () => {
	it("takes up every word the last paint set, rather than setting it again", async () => {
		const board = new BoardGraphics();
		const style = fakeStyle();
		const plan = await plannedBoard();
		board.draw(plan, style);
		const set = madeTexts.length;
		expect(set).toBeGreaterThan(0);
		const caption = board._captionTexts.values().next().value;
		board.clear();
		board.draw(await plannedBoard(), style);
		expect(madeTexts.length).toBe(set);
		expect(board._captionTexts.values().next().value).toBe(caption);
		expect(caption.destroyed).toBe(false);
		// A word no longer said is set anew, and the one it replaces destroyed with the paint.
		board.clear();
		board.draw(await plannedBoard({ label: "fears" }), style);
		expect(madeTexts.length).toBe(set + 1);
		expect(caption.destroyed).toBe(true);
	});

	// ⚠ A PIXI.Text is rastered in whatever face the browser had then, and never again by itself.
	it("sets every word again once the faces arrive, rather than keep the stand-in's", async () => {
		const board = new BoardGraphics();
		const style = fakeStyle();
		board.draw(await plannedBoard(), style);
		const set = madeTexts.length;
		board.forgetMeasures();
		expect(board.facesArrived).toBe(true);
		board.clear();
		board.draw(await plannedBoard(), style);
		expect(madeTexts.length).toBe(2 * set);
		expect(board.facesArrived).toBe(false);
	});

	it("moves what is drawn for the same board in new places, and builds only the people who changed", async () => {
		const board = new BoardGraphics();
		const style = fakeStyle();
		board.draw(await plannedBoard(), style);
		const set = madeTexts.length;
		const [ann, bo] = ["a", "b"].map(id => board._nodes.get(id));
		const caption = board._captionTexts.values().next().value;
		const moved = await plannedBoard({ dx: 10 });
		board.relayout(moved);
		expect(madeTexts.length).toBe(set);
		expect(board._nodes.get("a")).toBe(ann);
		expect(ann.position.x).toBe(moved.nodes[0].x);
		expect(caption.position.x).toBe(moved.edges[0].caption.x);
		expect(board.lines.calls.some(call => call[0] === "quadraticCurveTo")).toBe(true);

		// Ann's label changed: Ann alone built again, in her old place, her name taken up again.
		const labelled = await plannedBoard({ dx: 10, subtitle: "Squire" });
		board.relayout(labelled, { people: ["a"] });
		const fresh = board._nodes.get("a");
		expect(fresh).not.toBe(ann);
		expect(ann.destroyed).toBe(true);
		expect(board.people.children).toEqual([fresh, bo]);
		expect(madeTexts.length).toBe(set + 1);
		expect(madeTexts.at(-1).text).toBe("Squire");
		expect(board.plateBox("a").bottom).toBeGreaterThan(0);
	});

	// Setting every word again is 15 to 75ms, and a zoom from far out to close up crosses the steps one
	// after another: done at each it stuttered, and threw every raster but the last away.
	it("sets type for a zoom once it rests, and at once for a paint", async () => {
		vi.useFakeTimers();
		try {
			const board = new BoardGraphics();
			board.setZoom(1);
			board.draw(await plannedBoard(), fakeStyle());
			const word = board.captions.children[0];
			expect(word.resolution).toBe(1);
			board.setZoom(1.5, { settle: true });
			vi.advanceTimersByTime(150);
			board.setZoom(2.5, { settle: true });
			vi.advanceTimersByTime(150);
			expect(board.zoom).toBe(2.5);
			expect([word.resolution, board.resolution]).toEqual([1, 1]);
			vi.advanceTimersByTime(100);
			expect([word.resolution, board.resolution]).toEqual([3, 3]);
			// Back where it began before it rested: nothing to set.
			board.setZoom(1.5, { settle: true });
			board.setZoom(2.5, { settle: true });
			vi.advanceTimersByTime(500);
			expect(word.resolution).toBe(3);
			// A paint sets it now, and a zoom that was waiting does not come after it.
			board.setZoom(1, { settle: true });
			board.setZoom(1.5);
			expect(word.resolution).toBe(2);
			vi.advanceTimersByTime(500);
			expect(word.resolution).toBe(2);
		} finally {
			vi.useRealTimers();
		}
	});

	it("keeps the lit person's captions until the next paint, however often they are lit again", async () => {
		const board = new BoardGraphics();
		board.draw(await plannedBoard(), fakeStyle());
		const set = madeTexts.length;
		board.setLit("a");
		const lit = board.litCaptions.children[0];
		expect(madeTexts.length).toBe(set + 1);
		board.setLit(null);
		expect(board.litCaptions.children).toEqual([]);
		board.setLit("b");
		expect(board.litCaptions.children).toEqual([lit]);
		expect(madeTexts.length).toBe(set + 1);
	});

	it("frees a chip's picture baked at a size the next whole draw no longer asks for, and only then", async () => {
		fakeCanvasDocument();
		const images = [];
		globalThis.Image = class { set src(value) { this._src = value; images.push(this); } };
		const board = new BoardGraphics();
		const style = fakeStyle();
		const chips = [[{ name: "Ally", glyph: "", image: "sigil.svg", inkKey: "red", inkHex: "" }]];
		const loaded = async () => {
			for (const image of images) if (image.onload) Object.assign(image, { naturalWidth: 16, naturalHeight: 16 }).onload();
			await new Promise(resolve => setTimeout(resolve, 0));
		};
		board.imageZoom = 4;
		board.draw(await plannedBoard({ chips }), style);
		await loaded();
		const [close] = madeTextures;
		expect(close.width).toBe(64);
		// A relayout keeps every other chip's sprite standing: nothing is freed.
		board.imageZoom = 1.5;
		board.relayout(await plannedBoard({ chips }), { people: ["a"] });
		await loaded();
		expect(close.baseTexture.destroy).not.toHaveBeenCalled();
		board.clear();
		board.draw(await plannedBoard({ chips }), style);
		await loaded();
		expect(madeTextures.at(-1).width).toBe(32);
		expect(close.baseTexture.destroy).toHaveBeenCalled();
		expect(board._owned.has(close)).toBe(false);
	});
});

// ── The layer ───────────────────────────────────────────────────────────────────────────────────

/** A canvas with a Scene showing nothing, the stage at `zoom`. */
function fakeCanvas({ zoom = 1, scene = null } = {}) {
	globalThis.canvas = {
		scene,
		dimensions: {
			sceneRect: { x: 600, y: 480, width: 1200, height: 960 },
			rect: { x: 0, y: 0, width: 2400, height: 1920 },
			scale: { max: 3 },
		},
		primary: new FakeContainer(),
		stage: { scale: { x: zoom } },
		mousePosition: { x: 0, y: 0 },
	};
	return globalThis.canvas;
}

describe("the layer", () => {
	it("follows the computer's light or dark while it is drawn, and lets go when it is torn down", async () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		await layer._draw({});
		expect(schemeListeners.size).toBe(1);
		const queued = vi.spyOn(layer, "queueRefresh");
		[...schemeListeners][0]();
		expect(queued).toHaveBeenCalled();
		await layer._tearDown({});
		expect(schemeListeners.size).toBe(0);
		// A second Scene drawn after it listens once, not twice.
		await layer._draw({});
		await layer._draw({});
		expect(schemeListeners.size).toBe(1);
	});

	// ⚠ The type is rastered as it is made, at the resolution `setZoom` set from the frame.
	it("lays the sheet before it sets the zoom the type is rastered for, and again if the words reach further", () => {
		const scene = { id: "S", flags: { "stonetop-pwd": { board: { entry: "E1", page: "P1" } } }, background: {} };
		fakeCanvas({ zoom: 2, scene });
		const page = {
			id: "P1", ownership: { default: 2 }, sort: 0,
			flags: { "stonetop-pwd": { relationshipMap: { nodes: { a: { name: "A", x: 50, y: 50 } }, edges: {} } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			testUserPermission: () => true,
		};
		const entry = {
			id: "E1", name: "Vale", flags: { "stonetop-pwd": { relationshipMap: { version: 2 } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			pages: { contents: [page], get: id => (id === "P1" ? page : null) },
		};
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null) };
		globalThis.game.user = { id: "u", isGM: false };
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			layer._style = () => ({ scales: { head: 1, line: 1, word: 1, name: 1 }, caption: { fontSize: 12 }, grounds: null, face: { size: 60 } });
			const zooms = [];
			const graphics = {
				destroyed: false, lit: null, position: point(), scale: point(),
				clear: vi.fn(), draw: vi.fn(), measure: () => 10, setGripsShown: vi.fn(),
				setZoom: vi.fn(zoom => zooms.push({ zoom, frame: layer.frame })),
				// The words under the face hang far past the canvas's foot.
				extent: () => ({ left: 0, top: 0, right: 1200, bottom: 3000 }),
			};
			layer.graphics = graphics;
			layer.refresh();
			expect(zooms).toHaveLength(2);
			// Each zoom set for the frame laid just before it, the second for the smaller sheet.
			expect(zooms[0].zoom).toBeCloseTo(2 * zooms[0].frame.scale);
			expect(zooms[1].zoom).toBeCloseTo(2 * zooms[1].frame.scale);
			expect(zooms[1].frame.scale).toBeLessThan(zooms[0].frame.scale);
			expect(graphics.setZoom.mock.invocationCallOrder[0]).toBeLessThan(graphics.draw.mock.invocationCallOrder[0]);
			expect(layer.frame).toBe(zooms[1].frame);
			expect(graphics.scale.x).toBe(layer.frame.scale);
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	// ⚠ A small map stands in the top half of its sheet (Add someone seats round a ring from its top).
	it("lays a new Scene's board with what is drawn in its middle, measured once and written once", () => {
		const update = vi.fn(() => Promise.resolve());
		const flags = shift => ({ "stonetop-pwd": { board: { entry: "E1", page: "P1", ...shift } } });
		const scene = { id: "S", flags: flags({ shift: null }), background: {}, canUserModify: () => true, update };
		fakeCanvas({ scene });
		const page = {
			id: "P1", ownership: { default: 2 }, sort: 0,
			flags: { "stonetop-pwd": { relationshipMap: { nodes: { a: { name: "A", x: 50, y: 25 } }, edges: {} } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			testUserPermission: () => true,
		};
		const entry = {
			id: "E1", name: "Vale", flags: { "stonetop-pwd": { relationshipMap: { version: 2 } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			pages: { contents: [page], get: id => (id === "P1" ? page : null) },
		};
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null) };
		globalThis.game.user = { id: "u", isGM: true };
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			layer._style = () => ({ scales: { head: 1, line: 1, word: 1, name: 1 }, caption: { fontSize: 12 }, grounds: null, face: { size: 60 } });
			// What is drawn: round the one face and the name under it, high on the 1200 × 960 sheet.
			const drawn = { left: 560, top: 210, right: 640, bottom: 290 };
			const graphics = {
				destroyed: false, lit: null, position: point(), scale: point(),
				clear: vi.fn(), draw: vi.fn(), measure: () => 10, setGripsShown: vi.fn(), setZoom: vi.fn(),
				extent: ({ sheet = true } = {}) => (sheet ? { left: 0, top: 0, right: 1200, bottom: 960 } : drawn),
			};
			layer.graphics = graphics;
			layer.refresh();
			const middle = frame => ({ x: frame.x + 600 * frame.scale, y: frame.y + 250 * frame.scale });
			// On the Scene's own middle (600 + 1200 / 2, 480 + 960 / 2), before the Scene opens centred on it.
			const onMiddle = frame => {
				expect(middle(frame).x).toBeCloseTo(1200, 1);
				expect(middle(frame).y).toBeCloseTo(960, 1);
			};
			onMiddle(layer.frame);
			expect(update).toHaveBeenCalledTimes(1);
			// 230 board pixels down, written as a share of the 960 the sheet is high.
			expect(update).toHaveBeenCalledWith({ "flags.stonetop-pwd.board.shift": { x: 0, y: 0.23958 } });
			// Drawn again before the write lands: laid alike, and not written twice.
			layer.refresh();
			onMiddle(layer.frame);
			expect(update).toHaveBeenCalledTimes(1);
			// Once it has landed, somebody moved later moves alone: the sheet stays where it was laid.
			scene.flags = flags({ shift: { x: 0, y: 0.23958 } });
			drawn.top = 600;
			drawn.bottom = 680;
			layer.refresh();
			expect(layer.frame.x).toBe(600);
			expect(layer.frame.y).toBeCloseTo(710, 1);
			// A Scene made before there was a shift keeps its board where it was, under its tokens.
			scene.flags = flags({});
			layer._measured = null;
			layer.refresh();
			expect(layer.frame).toMatchObject({ x: 600, y: 480 });
			expect(update).toHaveBeenCalledTimes(1);
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	/** A layer on a new Scene (`shift: null`) showing one person, high on its 1200 × 960 sheet. */
	const onNewScene = (scene, Layer = createRelmapCanvasLayer()) => {
		const page = {
			id: "P1", ownership: { default: 2 }, sort: 0,
			flags: { "stonetop-pwd": { relationshipMap: { nodes: { a: { name: "A", x: 50, y: 25 } }, edges: {} } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			testUserPermission: () => true,
		};
		const entry = {
			id: "E1", name: "Vale", flags: { "stonetop-pwd": { relationshipMap: { version: 2 } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			pages: { contents: [page], get: id => (id === "P1" ? page : null) },
		};
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null) };
		globalThis.game.user = { id: "u", isGM: true };
		const layer = new Layer();
		layer._style = () => ({ scales: { head: 1, line: 1, word: 1, name: 1 }, caption: { fontSize: 12 }, grounds: null, face: { size: 60 } });
		const drawn = { left: 560, top: 210, right: 640, bottom: 290 };
		layer.graphics = {
			destroyed: false, lit: null, position: point(), scale: point(),
			clear: vi.fn(), draw: vi.fn(), measure: () => 10, setGripsShown: vi.fn(), setZoom: vi.fn(), destroy: vi.fn(),
			extent: ({ sheet = true } = {}) => (sheet ? { left: 0, top: 0, right: 1200, bottom: 960 } : drawn),
		};
		return layer;
	};
	const newSceneFlags = { "stonetop-pwd": { board: { entry: "E1", page: "P1", shift: null } } };

	// ⚠ A board shown on a Scene while still empty is laid unshifted, and tokens may be dropped beside it.
	it("keeps a new Scene's board where it is laid where anything is put down on the Scene already", () => {
		const update = vi.fn(() => Promise.resolve());
		const scene = { id: "S", flags: newSceneFlags, background: {}, canUserModify: () => true, update, tokens: { size: 2 } };
		fakeCanvas({ scene });
		try {
			const layer = onNewScene(scene);
			layer.refresh();
			expect(layer.frame).toMatchObject({ x: 600, y: 480 });
			expect(update).toHaveBeenCalledWith({ "flags.stonetop-pwd.board.shift": { x: 0, y: 0 } });
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	// ⚠ A shift of a player's own, kept unsaved while the GM is elsewhere, would slide the board away
	// from what they drew once the GM visited and found the drawings.
	it("lays the sheet unshifted on a client that does not write the shift, until it is written", () => {
		const update = vi.fn(() => Promise.resolve());
		const scene = { id: "S", flags: newSceneFlags, background: {}, canUserModify: () => false, update };
		fakeCanvas({ scene });
		try {
			const layer = onNewScene(scene);
			layer.refresh();
			expect(layer.frame).toMatchObject({ x: 600, y: 480 });
			expect(update).not.toHaveBeenCalled();
			scene.flags = { "stonetop-pwd": { board: { entry: "E1", page: "P1", shift: { x: 0, y: 0.23958 } } } };
			layer.refresh();
			expect(layer.frame.x).toBe(600);
			expect(layer.frame.y).not.toBe(480);
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	// ⚠ Core's `mousePosition` keeps the last point on the canvas once the pointer has left it.
	it("asks what is under the pointer on a repaint only while the pointer is on the canvas", async () => {
		const listeners = {};
		const view = {
			addEventListener: (type, fn) => { listeners[type] = fn; },
			removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
		};
		const scene = { id: "S", flags: { "stonetop-pwd": { board: { entry: "E1", page: "P1" } } }, background: {} };
		const cnv = fakeCanvas();
		cnv.app = { view };
		try {
			const layer = onNewScene(scene);
			const graphics = layer.graphics;
			await layer._draw({});
			cnv.scene = scene;
			layer.graphics = graphics;
			layer.active = true;
			const asked = vi.spyOn(layer, "onPointerMove").mockImplementation(() => {});
			layer.refresh();
			expect(asked).toHaveBeenCalledTimes(1);
			listeners.pointerleave();
			layer.refresh();
			expect(asked).toHaveBeenCalledTimes(1);
			listeners.pointerenter();
			layer.refresh();
			expect(asked).toHaveBeenCalledTimes(2);
			await layer._tearDown({});
			expect(listeners).toEqual({});
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	// ⚠ A Scene opened from the sidebar is drawn with the pointer off the canvas, and no pointerleave comes.
	it("counts the pointer as off the canvas when the Scene is drawn with it elsewhere", async () => {
		const listeners = {};
		const view = {
			addEventListener: (type, fn) => { listeners[type] = fn; },
			removeEventListener: (type, fn) => { if (listeners[type] === fn) delete listeners[type]; },
			matches: selector => (selector === ":hover" ? false : undefined),
		};
		const scene = { id: "S", flags: { "stonetop-pwd": { board: { entry: "E1", page: "P1" } } }, background: {} };
		const cnv = fakeCanvas();
		cnv.app = { view };
		try {
			const layer = onNewScene(scene);
			const graphics = layer.graphics;
			await layer._draw({});
			cnv.scene = scene;
			layer.graphics = graphics;
			layer.active = true;
			const asked = vi.spyOn(layer, "onPointerMove").mockImplementation(() => {});
			layer.refresh();
			expect(asked).not.toHaveBeenCalled();
			listeners.pointerenter();
			layer.refresh();
			expect(asked).toHaveBeenCalledTimes(1);
			await layer._tearDown({});
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	// ⚠ A REMOTE MOVE, A DROP, KEEP, ARRANGE AT REST: the same words in new places, moved rather than set again.
	it("moves what is drawn where only places and people changed, and draws it all again for other words", () => {
		const scene = { id: "S", flags: { "stonetop-pwd": { board: { entry: "E1", page: "P1" } } }, background: {} };
		fakeCanvas({ scene });
		const map = { nodes: { a: { name: "A", x: 30, y: 50 }, b: { name: "B", x: 70, y: 50 } }, edges: { e: { a: "a", b: "b", label: "owes" } } };
		const page = {
			id: "P1", ownership: { default: 2 }, sort: 0,
			flags: { "stonetop-pwd": { relationshipMap: map } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			testUserPermission: () => true,
		};
		const entry = {
			id: "E1", name: "Vale", flags: { "stonetop-pwd": { relationshipMap: { version: 2 } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			pages: { contents: [page], get: id => (id === "P1" ? page : null) },
		};
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null) };
		globalThis.game.user = { id: "u", isGM: false };
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			const style = { scales: { head: 1, line: 1, word: 1, name: 1 }, caption: { fontSize: 12 }, grounds: null, face: { size: 60 } };
			layer._style = () => style;
			const graphics = {
				destroyed: false, lit: null, plan: null, style: null, captionsHidden: false, position: point(), scale: point(),
				clear: vi.fn(), measure: () => 10, setGripsShown: vi.fn(), setZoom: vi.fn(),
				draw: vi.fn((plan, look) => Object.assign(graphics, { plan, style: look, facesArrived: false })),
				relayout: vi.fn(plan => { graphics.plan = plan; }),
				extent: () => ({ left: 0, top: 0, right: 1200, bottom: 960 }),
			};
			layer.graphics = graphics;
			layer.refresh();
			expect(graphics.draw).toHaveBeenCalledTimes(1);

			map.nodes.a = { ...map.nodes.a, x: 40 };
			layer.refresh();
			expect(graphics.draw).toHaveBeenCalledTimes(1);
			expect(graphics.relayout).toHaveBeenLastCalledWith(layer.plan, { people: [] });

			map.nodes.b = { ...map.nodes.b, name: "Bo" };
			layer.refresh();
			expect(graphics.relayout).toHaveBeenLastCalledWith(layer.plan, { people: ["b"] });

			map.edges.e = { ...map.edges.e, label: "fears" };
			layer.refresh();
			expect(graphics.draw).toHaveBeenCalledTimes(2);
			expect(graphics.clear).toHaveBeenCalledTimes(2);

			// The faces arrived: every word set again in them, though nothing on the board changed.
			graphics.facesArrived = true;
			layer.refresh();
			expect(graphics.draw).toHaveBeenCalledTimes(3);
		} finally {
			delete globalThis.game.journal;
			delete globalThis.game.user;
		}
	});

	it("keeps a carried face on the canvas, where core would mask it out", () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		layer.frame = { x: 600, y: 480, scale: 1 };
		layer.boardStyle = { face: { size: 60 } };
		layer.plan = { board: { width: 1200, height: 960 } };
		layer._preview = vi.fn();
		layer._drag = { id: "a", grab: { x: 0, y: 0 }, spot: null };
		// Far off the canvas to the left and above it.
		layer._onDragLeftMove({ interactionData: { destination: { x: -5000, y: -5000 } } });
		const spot = layer._drag.spot;
		// The face's middle a radius inside the canvas's corner: (0 + 30) - 600 board pixels across.
		expect(spot.x).toBeCloseTo(((30 - 600) / 1200) * 100, 1);
		expect(spot.y).toBeCloseTo(((30 - 480) / 960) * 100, 1);
	});
});

// ── Keeping up with the map ─────────────────────────────────────────────────────────────────────

describe("the hooks that keep a board's Scene in step", () => {
	const MODULE = "stonetop-pwd";

	it("redraws and resets the controls for another board, not for the flag's bookkeeping", () => {
		const flag = board => ({ flags: { [MODULE]: { board } } });
		expect(showsOtherBoard(flag({ page: "P2" }))).toBe(true);
		expect(showsOtherBoard(flag({ entry: "E2", page: "P1" }))).toBe(true);
		expect(showsOtherBoard({ flags: { [MODULE]: { "-=board": null } } })).toBe(true);
		// v14 takes it off as the bare key holding a ForcedDeletion, which has no keys of its own.
		const operatorsWas = globalThis.foundry?.data?.operators;
		class ForcedDeletion {}
		globalThis.foundry ??= {};
		globalThis.foundry.data ??= {};
		globalThis.foundry.data.operators = { ForcedDeletion };
		try {
			expect(showsOtherBoard(flag(new ForcedDeletion()))).toBe(true);
		} finally {
			globalThis.foundry.data.operators = operatorsWas;
		}
		expect(showsOtherBoard(flag({ named: "The Vale" }))).toBe(false);
		expect(showsOtherBoard(flag({ named: "The Vale", shared: "1" }))).toBe(false);
		// Where the board is laid on the Scene, measured once: a repaint, not a reset of everybody's tool.
		expect(showsOtherBoard(flag({ shift: { x: 0, y: 213 } }))).toBe(false);
		expect(showsOtherBoard({ name: "The Vale" })).toBe(false);
	});

	// ⚠ What nobody could write without a GM is caught up by the GM who arrives.
	it("catches every Scene up when a GM becomes the active one, and not for a player", async () => {
		const handlers = new Map();
		const hooksWas = globalThis.Hooks;
		globalThis.Hooks = {
			on: (name, fn) => handlers.set(name, fn),
			once: (name, fn) => handlers.set(name, fn),
		};
		const page = {
			id: "P1", name: "Court", sort: 0, ownership: { default: -1 },
			flags: { [MODULE]: { relationshipMap: { nodes: {}, edges: {} } } },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
		};
		const entry = {
			id: "E1", name: "The Vale", flags: { [MODULE]: { relationshipMap: { version: 2 } } },
			ownership: { default: 3 },
			getFlag(scope, key) { return this.flags[scope]?.[key]; },
			pages: { contents: [page], get: id => (id === "P1" ? page : null) },
		};
		page.parent = entry;
		page.testUserPermission = () => true;
		const scene = {
			id: "S1", name: "Vale: Court", ownership: { default: 1 },
			flags: { [MODULE]: { board: { entry: "E1", page: "P1", named: "Vale: Court", shared: "1" } } },
			canUserModify: () => true,
			update: vi.fn(async () => scene),
		};
		const gm = { id: "gm", isGM: true, active: true };
		const player = { id: "ann", isGM: false, active: true };
		globalThis.game.journal = { get: id => (id === "E1" ? entry : null) };
		globalThis.game.scenes = { contents: [scene] };
		globalThis.game.users = Object.assign([gm, player], { activeGM: gm });
		try {
			installSceneBoardHooks();
			globalThis.game.user = player;
			handlers.get("ready")();
			handlers.get("userConnected")(player, true);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(scene.update).not.toHaveBeenCalled();

			globalThis.game.user = gm;
			handlers.get("userConnected")(player, true);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(scene.update).not.toHaveBeenCalled();
			handlers.get("userConnected")({ id: "gm2", isGM: true }, false);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(scene.update).toHaveBeenCalledWith(expect.objectContaining({ name: "The Vale: Court" }));

			scene.update.mockClear();
			handlers.get("ready")();
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(scene.update).toHaveBeenCalledTimes(1);

			// And a board renamed while a GM is on: followed at once.
			scene.update.mockClear();
			handlers.get("updateJournalEntryPage")(page, { name: "Hall" });
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(scene.update).toHaveBeenCalledTimes(1);
		} finally {
			globalThis.Hooks = hooksWas;
			for (const key of ["journal", "scenes", "users", "user"]) delete globalThis.game[key];
		}
	});
});

// STONETOP: a face is cropped by its actor's portrait frame on the Scene, as the window's `<img>` is,
// rather than showing the whole illustration squeezed into the circle.
describe("a framed portrait on the Scene", () => {
	it("is covered by the frame's part of the picture, centred on it", async () => {
		const { BoardGraphics } = await import("../../module/scene/board-graphics.js");
		const fills = [];
		const g = {
			destroyed: false,
			clear() { return this; },
			beginTextureFill(fill) { fills.push(fill); return this; },
			drawCircle() { return this; },
			endFill() { return this; },
		};
		const texture = { valid: true, width: 400, height: 800 };
		const graphics = Object.create(BoardGraphics.prototype);
		graphics._texture = () => Promise.resolve(texture);
		// PIXI's Matrix as far as this uses it: scale, then translate, in that order.
		class Matrix {
			a = 1; d = 1; tx = 0; ty = 0;
			scale(x, y) { this.a *= x; this.d *= y; this.tx *= x; this.ty *= y; return this; }
			translate(x, y) { this.tx += x; this.ty += y; return this; }
		}
		const had = globalThis.PIXI.Matrix;
		globalThis.PIXI.Matrix = Matrix;
		try {
			graphics._paintPortrait(g, "art.webp", 30, [0.25, 0.1, 0.75, 0.35]);
			await new Promise(resolve => setTimeout(resolve, 0));
		} finally {
			globalThis.PIXI.Matrix = had;
		}
		const { matrix } = fills[0];
		// The crop is 200 x 200 texture pixels, so 60 board pixels across is a scale of 0.3 ...
		expect(matrix.a).toBeCloseTo(0.3);
		// ... and its middle, at (200, 180), lands on the face's middle.
		expect(200 * matrix.a + matrix.tx).toBeCloseTo(0);
		expect(180 * matrix.d + matrix.ty).toBeCloseTo(0);
	});
});

// ── Editing on the Scene ────────────────────────────────────────────────────────────────────────

describe("editing a board from its Scene", () => {
	/** A layer over a drawn board of two people, a line and a group, with its bars stood in for. */
	function editingLayer({ tool = "arrange", canEdit = true } = {}) {
		fakeCanvas();
		globalThis.game.activeTool = tool;
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		// The map's tools picked: what is picked among them counts only then (`_tool`).
		layer.active = true;
		Object.defineProperty(layer, "canEdit", { get: () => canEdit });
		layer.frame = { x: 0, y: 0, scale: 1 };
		layer.boardStyle = { face: { size: 60 } };
		layer.plan = {
			board: { width: 1000, height: 800 },
			nodes: [{ id: "a", x: 100, y: 100 }, { id: "b", x: 500, y: 100 }],
			edges: [{ id: "e", a: "a", b: "b", whole: [{ from: { x: 130, y: 100 }, control: { x: 300, y: 100 }, to: { x: 470, y: 100 } }] }],
			shapes: new Map(),
			groups: [{ id: "g", shape: "box", left: 50, top: 300, right: 400, bottom: 500, members: [] }],
		};
		layer.graphics = {
			// The name, label and chips hang under each face.
			plateBox: () => ({ left: -40, right: 40, top: 34, bottom: 70 }),
			captionAt: () => null,
			groupNameAt: () => null,
			setLit: vi.fn(),
			showBand: vi.fn(),
			showBox: vi.fn(),
			setHandle: vi.fn(),
			handleAt: () => null,
		};
		layer.bars = {
			openTie: vi.fn(), openGroup: vi.fn(), openPerson: vi.fn(), closeAll: vi.fn(), takeWhenDrawn: vi.fn(),
		};
		const press = (x, y, which = "origin") => ({ interactionData: { [which]: { x, y } } });
		return { layer, press };
	}

	afterEach(() => {
		delete globalThis.game.activeTool;
	});

	it("raises the line's bar for a press on its stroke, the group's for its outline, and puts both down on open paper", () => {
		const { layer, press } = editingLayer();
		const ups = [];
		const listenWas = globalThis.addEventListener;
		globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
		const up = () => { for (const fn of ups.splice(0)) fn(); };
		try {
			// ⚠ Raised on the way back up: the browser puts the focus back on the page after the press.
			layer._onClickLeft(press(300, 103));
			expect(layer.bars.openTie).not.toHaveBeenCalled();
			up();
			expect(layer.bars.openTie).toHaveBeenCalledWith("e");
			layer._onClickLeft(press(200, 301));
			up();
			expect(layer.bars.openGroup).toHaveBeenCalledWith("g", { focusName: true });
			// Inside the group is open paper.
			layer._onClickLeft(press(200, 400));
			expect(layer.bars.closeAll).toHaveBeenCalled();
		} finally {
			globalThis.addEventListener = listenWas;
		}
	});

	// ⚠ Core calls a press on the way down, and the same press on the words drags the person.
	it("raises the label's bar for a press on the words under a face only once it comes back up undragged", () => {
		const { layer, press } = editingLayer();
		const ups = [];
		const listenWas = globalThis.addEventListener;
		globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
		const up = () => { for (const fn of ups.splice(0)) fn(); };
		try {
			layer._onClickLeft(press(100, 150));
			expect(layer.bars.openPerson).not.toHaveBeenCalled();
			up();
			expect(layer.bars.openPerson).toHaveBeenCalledWith("a");

			layer.bars.openPerson.mockClear();
			layer._onClickLeft(press(100, 150));
			layer._preview = vi.fn();
			layer.graphics.beginMoving = vi.fn();
			layer._graph = () => ({ nodes: { a: {}, b: {} }, edges: {}, groups: {} });
			layer._onDragLeftStart(press(100, 150));
			up();
			expect(layer.bars.openPerson).not.toHaveBeenCalled();
		} finally {
			globalThis.addEventListener = listenWas;
		}
	});

	it("draws a line from one face dragged onto another, and none dropped on open paper", async () => {
		const { layer, press } = editingLayer({ tool: "lines" });
		layer._link = vi.fn(async () => true);
		expect(layer._canDragLeftStart(null, press(100, 100))).toBe(true);
		expect(layer._canDragLeftStart(null, press(300, 300))).toBe(false);
		layer._onDragLeftStart(press(100, 100));
		layer._onDragLeftMove(press(300, 300, "destination"));
		expect(layer.graphics.showBand).toHaveBeenLastCalledWith(expect.objectContaining({ toFace: false }));
		await layer._onDragLeftDrop({});
		expect(layer._link).not.toHaveBeenCalled();

		layer._onDragLeftStart(press(100, 100));
		layer._onDragLeftMove(press(505, 95, "destination"));
		expect(layer.graphics.showBand).toHaveBeenLastCalledWith(expect.objectContaining({ toFace: true }));
		await layer._onDragLeftDrop({});
		expect(layer._link).toHaveBeenCalledWith("a", "b");
		expect(layer.graphics.showBand).toHaveBeenLastCalledWith(null);
	});

	it("draws a line from one face clicked and then another, once the second press comes back up", () => {
		const { layer, press } = editingLayer({ tool: "lines" });
		layer._link = vi.fn(async () => true);
		const ups = [];
		const listenWas = globalThis.addEventListener;
		globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
		const up = () => { for (const fn of ups.splice(0)) fn(); };
		try {
			layer._onClickLeft(press(100, 100));
			expect(layer._aim).toBe("a");
			layer._onClickLeft(press(500, 100));
			expect(layer._link).not.toHaveBeenCalled();
			up();
			expect(layer._link).toHaveBeenCalledWith("a", "b");
			expect(layer._aim).toBe("");
			// Open paper lets the picked face go.
			layer._onClickLeft(press(100, 100));
			layer._onClickLeft(press(300, 600));
			expect(layer._aim).toBe("");
		} finally {
			globalThis.addEventListener = listenWas;
		}
	});

	// ⚠ Core calls a press on the way down: the press on the second face may be the start of a drag.
	it("draws no line to a second face whose press becomes a drag out of it", () => {
		const { layer, press } = editingLayer({ tool: "lines" });
		layer._link = vi.fn(async () => true);
		const ups = [];
		const listenWas = globalThis.addEventListener;
		globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
		const up = () => { for (const fn of ups.splice(0)) fn(); };
		try {
			layer._onClickLeft(press(100, 100));
			layer._onClickLeft(press(500, 100));
			layer._onDragLeftStart(press(500, 100));
			up();
			expect(layer._link).not.toHaveBeenCalled();
			expect(layer._drag).toEqual(expect.objectContaining({ kind: "band", id: "b" }));
		} finally {
			globalThis.addEventListener = listenWas;
		}
	});

	// THE WINDOW'S LINK HANDLE, on the Scene: hung on the face the pointer rests on, with the hand.
	describe("a face's link handle, with the hand", () => {
		/** The handle as board-graphics hangs it: on `a`'s top right corner, reaching 20px round it. */
		function withHandle(layer) {
			const graphics = layer.graphics;
			graphics.handle = null;
			graphics.setHandle = vi.fn(id => { graphics.handle = id; });
			graphics.handleAt = at => (graphics.handle === "a" && Math.hypot(at.x - 125, at.y - 75) <= 20 ? "a" : null);
			layer.active = true;
			return graphics;
		}
		function listenUps() {
			const ups = [];
			const listenWas = globalThis.addEventListener;
			globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
			return { up: () => { for (const fn of ups.splice(0)) fn(); }, done: () => { globalThis.addEventListener = listenWas; } };
		}

		it("is hung on whoever the pointer rests on, stays up while it is on the handle, and comes down off them", () => {
			const { layer } = editingLayer();
			const graphics = withHandle(layer);
			layer.onPointerMove({ x: 100, y: 100 });
			expect(graphics.setHandle).toHaveBeenLastCalledWith("a");
			// Off the face, on the handle: still theirs, and their web still lit.
			layer.onPointerMove({ x: 126, y: 74 });
			expect(graphics.setHandle).toHaveBeenLastCalledWith("a");
			expect(graphics.setLit).toHaveBeenLastCalledWith("a");
			expect(layer.cursor).toBe("pointer");
			layer.onPointerMove({ x: 300, y: 300 });
			expect(graphics.setHandle).toHaveBeenLastCalledWith(null);
		});

		it("is not hung with Draw lines or Group picked, nor for a reader who may only look", () => {
			for (const tool of ["lines", "group"]) {
				const { layer } = editingLayer({ tool });
				const graphics = withHandle(layer);
				layer.onPointerMove({ x: 100, y: 100 });
				expect(graphics.setHandle).toHaveBeenLastCalledWith(null);
			}
			const { layer } = editingLayer({ canEdit: false });
			const graphics = withHandle(layer);
			layer.onPointerMove({ x: 100, y: 100 });
			expect(graphics.setHandle).toHaveBeenLastCalledWith(null);
		});

		it("draws a line dragged out of it onto another face, and comes down for the drag", async () => {
			const { layer, press } = editingLayer();
			const graphics = withHandle(layer);
			layer._link = vi.fn(async () => true);
			layer.onPointerMove({ x: 100, y: 100 });
			expect(layer._canDragLeftStart(null, press(126, 74))).toBe(true);
			layer._onDragLeftStart(press(126, 74));
			expect(layer._drag).toEqual(expect.objectContaining({ kind: "band", id: "a" }));
			expect(graphics.setHandle).toHaveBeenLastCalledWith(null);
			layer._onDragLeftMove(press(505, 95, "destination"));
			await layer._onDragLeftDrop({});
			expect(layer._link).toHaveBeenCalledWith("a", "b");
		});

		it("draws a line out of a face dragged with Alt held, and moves them without it", () => {
			const { layer, press } = editingLayer();
			withHandle(layer);
			layer.graphics.beginMoving = vi.fn();
			layer._graph = () => ({ nodes: { a: {}, b: {} }, edges: {}, groups: {} });
			layer._onDragLeftStart({ ...press(500, 100), altKey: true });
			expect(layer._drag).toEqual(expect.objectContaining({ kind: "band", id: "b" }));
			layer._drag = null;
			layer._onDragLeftStart(press(500, 100));
			expect(layer._drag).toEqual(expect.objectContaining({ kind: "move", id: "b" }));
		});

		it("asks who to draw a line to when clicked, and not when the press becomes a drag", () => {
			const { layer, press } = editingLayer();
			withHandle(layer);
			layer._linkFrom = vi.fn(async () => true);
			const ups = listenUps();
			try {
				layer.onPointerMove({ x: 100, y: 100 });
				layer._onClickLeft(press(126, 74));
				expect(layer._linkFrom).not.toHaveBeenCalled();
				ups.up();
				expect(layer._linkFrom).toHaveBeenCalledWith("a");
				expect(layer.bars.openPerson).not.toHaveBeenCalled();

				layer._linkFrom.mockClear();
				layer.onPointerMove({ x: 100, y: 100 });
				layer._onClickLeft(press(126, 74));
				layer._onDragLeftStart(press(126, 74));
				ups.up();
				expect(layer._linkFrom).not.toHaveBeenCalled();
			} finally {
				ups.done();
			}
		});

		it("draws the line to whoever is chosen, tells the reader when there is nobody, and drops an answer for a board gone by", async () => {
			const { layer } = editingLayer();
			const doc = { id: "P" };
			layer.board = { doc, entry: {} };
			layer._link = vi.fn(async () => true);
			const info = vi.fn();
			globalThis.ui = { notifications: { info } };
			const pick = vi.fn(async () => "b");
			const relmapDoc = await import("../../module/relmap/relmap-doc.js");
			const read = vi.spyOn(relmapDoc, "readGraph");
			try {
				read.mockReturnValue({ nodes: { a: { name: "Ann" }, b: { name: "Bo" } }, edges: {}, groups: {} });
				await layer._linkFrom("a", { pick });
				expect(pick).toHaveBeenCalledWith({ from: "Ann", options: [expect.objectContaining({ id: "b", name: "Bo" })] });
				expect(layer._link).toHaveBeenCalledWith("a", "b");

				layer._link.mockClear();
				pick.mockImplementationOnce(async () => { layer.board = { doc: { id: "Q" }, entry: {} }; return "b"; });
				await layer._linkFrom("a", { pick });
				expect(layer._link).not.toHaveBeenCalled();
				expect(info).toHaveBeenCalledTimes(1);

				layer.board = { doc, entry: {} };
				pick.mockClear();
				read.mockReturnValue({ nodes: { a: { name: "Ann" } }, edges: {}, groups: {} });
				await layer._linkFrom("a", { pick });
				expect(pick).not.toHaveBeenCalled();
				expect(info).toHaveBeenCalledTimes(2);
			} finally {
				delete globalThis.ui;
				vi.restoreAllMocks();
			}
		});
	});

	it("redraws every line and outline for a face carried with Arrange on, and the carried one's alone without", () => {
		const { layer, press } = editingLayer();
		layer.graphics.beginMoving = vi.fn();
		layer._graph = () => ({ nodes: { a: {}, b: {} }, edges: {}, groups: {} });
		layer._forces = {};
		layer._onDragLeftStart(press(100, 100));
		expect(layer.graphics.beginMoving).toHaveBeenLastCalledWith({ edges: ["e"], groups: ["g"] });
		layer._drag = null;
		layer._forces = null;
		layer._onDragLeftStart(press(100, 100));
		expect(layer.graphics.beginMoving).toHaveBeenLastCalledWith({ edges: expect.anything(), groups: new Set() });
	});

	it("makes a group of whoever's face is inside a box, and tells the reader when nobody is", async () => {
		const { layer, press } = editingLayer({ tool: "group" });
		layer.board = { doc: { id: "P" }, entry: {} };
		const notes = { info: vi.fn() };
		globalThis.ui = { notifications: notes };
		try {
			layer.writeEdit = vi.fn(async () => true);
			const relmapDoc = await import("../../module/relmap/relmap-doc.js");
			vi.spyOn(relmapDoc, "readGraph").mockReturnValue({ nodes: { a: {}, b: {} }, edges: {}, groups: {} });
			layer._onDragLeftStart(press(0, 0));
			layer._onDragLeftMove(press(200, 200, "destination"));
			expect(layer.graphics.showBox).toHaveBeenLastCalledWith({ left: 0, top: 0, right: 200, bottom: 200 });
			await layer._onDragLeftDrop({});
			expect(layer.writeEdit).toHaveBeenCalledTimes(1);
			expect(layer.bars.takeWhenDrawn).toHaveBeenCalledWith("group", expect.any(String));

			layer._onDragLeftStart(press(600, 600));
			layer._onDragLeftMove(press(800, 700, "destination"));
			await layer._onDragLeftDrop({});
			expect(layer.writeEdit).toHaveBeenCalledTimes(1);
			expect(notes.info).toHaveBeenCalled();
		} finally {
			delete globalThis.ui;
			vi.restoreAllMocks();
		}
	});

	// ⚠ A WRITE FROM ACROSS THE TABLE MID-DRAG is held back, not thrown away: a drag that ends writing
	// nothing (a slip, a box round nobody, Escape) still draws it.
	it("draws what somebody else changed mid-drag once the drag ends, whether or not it wrote", async () => {
		const { layer, press } = editingLayer({ tool: "group" });
		globalThis.canvas.scene = {};
		layer._repaint = vi.fn();
		layer._onDragLeftStart(press(600, 600));
		layer.refresh();
		expect(layer._repaint).not.toHaveBeenCalled();
		layer._onDragLeftCancel({});
		expect(layer._repaint).toHaveBeenCalledTimes(1);

		layer._onDragLeftStart(press(600, 600));
		layer.refresh();
		await layer._onDragLeftDrop({});
		expect(layer._repaint).toHaveBeenCalledTimes(2);

		// Nothing changed while it was in the air: nothing owed.
		layer._onDragLeftStart(press(600, 600));
		layer._onDragLeftCancel({});
		expect(layer._repaint).toHaveBeenCalledTimes(2);
	});

	it("puts the words typed on a line onto that line alone, and the whole board only mid-drag", async () => {
		const { layer } = editingLayer();
		const { normalizeGraph } = await import("../../module/relmap/relmap-store.js");
		const { boardPlan } = await import("../../module/scene/board-plan.js");
		const { graphOf } = await import("../fakes/relmap-graph.js");
		const graph = normalizeGraph(graphOf([["a", { x: 20, y: 30 }], ["b", { x: 80, y: 30 }]], [["a", "b", {}]]));
		layer.plan = boardPlan(graph, { scales: { head: 1, line: 1, word: 1, name: 1 }, measure: text => text.length * 10, basePx: 16 });
		layer.boardStyle = { face: { size: 60 }, caption: { fontSize: 16 } };
		layer.graphics.measure = (_font, text) => text.length * 10;
		layer.graphics.sayLine = vi.fn();
		layer.bars.follow = vi.fn();
		const queued = vi.spyOn(layer, "queueRefresh").mockImplementation(() => {});
		const id = layer.plan.edges[0].id;
		layer.sayLine(id, "owes");
		expect(layer.graphics.sayLine).toHaveBeenCalledWith(expect.objectContaining({ id, caption: expect.objectContaining({ text: "owes" }) }));
		expect(queued).not.toHaveBeenCalled();
		// The line's bar rides its words.
		expect(layer.bars.follow).toHaveBeenCalled();
		layer._drag = { kind: "move" };
		layer.sayLine(id, "owes money");
		expect(queued).toHaveBeenCalledTimes(1);
	});

	// ⚠ A PAUSE IN THE TYPING ON THE PERSON BAR: that person built again, and nothing else set again.
	it("shows the person bar's change on that person alone, and the whole board where more changes", async () => {
		const { layer } = editingLayer();
		const { normalizeGraph } = await import("../../module/relmap/relmap-store.js");
		const { graphOf } = await import("../fakes/relmap-graph.js");
		const stored = normalizeGraph(graphOf([["a", { name: "Ann", x: 20, y: 30 }], ["b", { name: "Bo", x: 80, y: 30 }]], [["a", "b", { label: "owes" }]]));
		const style = { scales: { head: 1, line: 1, word: 1, name: 1 }, caption: { fontSize: 12 }, grounds: null, face: { size: 60 } };
		layer.boardStyle = style;
		const graphics = Object.assign(layer.graphics, {
			destroyed: false, style, captionsHidden: false, measure: (_font, text) => text.length * 10,
			position: point(), scale: point(), setZoom: vi.fn(),
			relayout: vi.fn(plan => { graphics.plan = plan; }),
			extent: () => ({ left: 0, top: 0, right: 1000, bottom: 800 }),
		});
		let draft = graph => graph;
		layer.bars.overlay = graph => draft(graph);
		layer.bars.follow = vi.fn();
		layer._shown = { stored, graph: stored };
		graphics.plan = layer._planOf(stored, style, graphics);
		layer.plan = graphics.plan;
		const queued = vi.spyOn(layer, "queueRefresh").mockImplementation(() => {});
		const labelled = id => graph => ({ ...graph, nodes: { ...graph.nodes, [id]: { ...graph.nodes[id], subtitle: "Squire" } } });

		draft = labelled("a");
		layer.sayPerson("a");
		expect(graphics.relayout).toHaveBeenCalledWith(layer.plan, { people: ["a"] });
		expect(layer.plan.nodes.find(node => node.id === "a").subtitle).toBe("Squire");
		expect(layer.bars.follow).toHaveBeenCalled();
		expect(queued).not.toHaveBeenCalled();

		// Somebody else changed too, or a drag in the air: the whole board, soon.
		draft = graph => labelled("b")(labelled("a")(graph));
		layer.sayPerson("a");
		expect(queued).toHaveBeenCalledTimes(1);
		layer._drag = { kind: "move" };
		layer.sayPerson("a");
		expect(queued).toHaveBeenCalledTimes(2);
		expect(graphics.relayout).toHaveBeenCalledTimes(1);
	});

	it("refuses an edit to something another reader has taken off the board since", async () => {
		const { layer } = editingLayer();
		const doc = { uuid: "JournalEntry.E.JournalEntryPage.P" };
		layer.board = { doc };
		const relmapDoc = await import("../../module/relmap/relmap-doc.js");
		const apply = vi.spyOn(relmapDoc, "applyPatch").mockResolvedValue(true);
		try {
			const graph = { nodes: { a: {} }, edges: {}, groups: {}, chips: {} };
			expect(await layer.writeEdit({ x: 1 }, { onto: { kind: "edges", id: "gone" }, graph })).toBe(false);
			expect(apply).not.toHaveBeenCalled();
		} finally {
			vi.restoreAllMocks();
		}
	});

	it("says a change could not be saved, and a move only for a move", async () => {
		const { layer } = editingLayer();
		layer.board = { doc: { uuid: "JournalEntry.E.JournalEntryPage.P2" } };
		const relmapDoc = await import("../../module/relmap/relmap-doc.js");
		vi.spyOn(relmapDoc, "applyPatch").mockRejectedValue(new Error("refused"));
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const error = vi.fn();
		globalThis.ui = { notifications: { error } };
		try {
			const graph = { nodes: { a: {} }, edges: {}, groups: {}, chips: {} };
			vi.spyOn(relmapDoc, "readGraph").mockReturnValue(graph);
			expect(await layer.writeEdit({ x: 1 }, { graph })).toBe(false);
			expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/^That change could not be saved/));
			expect(await layer._writeMove("a", { x: 10, y: 10 })).toBe(false);
			expect(error).toHaveBeenLastCalledWith(expect.stringMatching(/^That move could not be saved/));
			expect(warn).toHaveBeenCalled();
		} finally {
			delete globalThis.ui;
			vi.restoreAllMocks();
		}
	});

	// THE WINDOW'S HAND WITH CORE'S TOKENS PICKED: no map's tools to pick to move somebody or read them.
	describe("under core's Tokens", () => {
		/** The editing layer, put down, with Tokens' Select tool up and the hand hung in it. */
		function underTokens(seams = {}) {
			const out = editingLayer(seams);
			const { layer } = out;
			layer.active = false;
			const tokens = { hover: null };
			Object.assign(globalThis.canvas, { tokens, activeLayer: tokens, controls: { _onLongPress: vi.fn() } });
			globalThis.game.activeTool = "select";
			layer._mountHand();
			const hand = layer._hand.mouseInteractionManager;
			return { ...out, tokens, hand };
		}

		it("lights whoever the pointer rests on, hangs their handle, and says what a press would do", () => {
			const { layer } = underTokens();
			layer.onPointerMove({ x: 100, y: 100 });
			expect(layer.graphics.setLit).toHaveBeenLastCalledWith("a");
			expect(layer.graphics.setHandle).toHaveBeenLastCalledWith("a");
			expect(layer.cursor).toBe("grab");
			// The hand's cursor is the layer's, whichever control is up.
			expect(layer._hand.cursor).toBe("grab");
		});

		it("lights nothing under a token, nor with Target or the ruler, nor under another control", () => {
			const { layer, tokens } = underTokens();
			tokens.hover = {};
			layer.onPointerMove({ x: 100, y: 100 });
			expect(layer.graphics.setLit).toHaveBeenLastCalledWith(null);
			expect(layer.graphics.setHandle).toHaveBeenLastCalledWith(null);
			tokens.hover = null;
			layer.graphics.setLit.mockClear();
			globalThis.game.activeTool = "target";
			layer.onPointerMove({ x: 100, y: 100 });
			expect(layer.graphics.setLit).not.toHaveBeenCalled();
			globalThis.game.activeTool = "select";
			globalThis.canvas.activeLayer = {};
			layer.onPointerMove({ x: 100, y: 100 });
			expect(layer.graphics.setLit).not.toHaveBeenCalled();
		});

		it("is hit on people, lines and groups, and never on open paper", () => {
			const { layer } = underTokens();
			const hit = (x, y) => layer._hand.hitArea.contains(x, y);
			expect(hit(100, 100)).toBe(true);
			// The words under a face, a line's stroke, a group's outline.
			expect(hit(100, 150)).toBe(true);
			expect(hit(300, 103)).toBe(true);
			expect(hit(200, 301)).toBe(true);
			expect(hit(200, 400)).toBe(false);
			// Not under another control, nor with the map's own tools up: core hands those presses on.
			globalThis.game.activeTool = "ruler";
			expect(hit(100, 100)).toBe(false);
			globalThis.game.activeTool = "select";
			layer.active = true;
			expect(hit(100, 100)).toBe(false);
		});

		it("is hit only on a face for a reader who may only look, and hands that reader's single press on", () => {
			const { layer, hand } = underTokens({ canEdit: false });
			const hit = (x, y) => layer._hand.hitArea.contains(x, y);
			expect(hit(100, 100)).toBe(true);
			expect(hit(100, 150)).toBe(false);
			expect(hit(300, 103)).toBe(false);
			const event = { interactionData: { origin: { x: 100, y: 100 } }, stopPropagation: vi.fn() };
			expect(hand.callbacks.clickLeft(event)).toBe(false);
			expect(event.stopPropagation).not.toHaveBeenCalled();
		});

		// ⚠ A PRESS TAKEN GOES NO FURTHER: under Tokens core would also start its select box with it.
		it("moves somebody dragged, as the hand does, and keeps the press from core", () => {
			const { layer, hand } = underTokens();
			layer.graphics.beginMoving = vi.fn();
			layer._graph = () => ({ nodes: { a: {}, b: {} }, edges: {}, groups: {} });
			const event = { interactionData: { origin: { x: 500, y: 100 } }, stopPropagation: vi.fn() };
			hand.callbacks.clickLeft(event);
			expect(event.stopPropagation).toHaveBeenCalled();
			expect(hand.permissions.dragLeftStart(null, event)).toBe(true);
			hand.callbacks.dragLeftStart(event);
			expect(layer._drag).toEqual(expect.objectContaining({ kind: "move", id: "b" }));
			// A right press is core's still, to pan or for a token's HUD.
			expect(hand.permissions.clickRight).toBe(false);
			expect(hand.permissions.clickRight2).toBe(false);
		});

		it("raises a line's bar for a press on it, once the press comes back up", () => {
			const { layer, hand } = underTokens();
			const ups = [];
			const listenWas = globalThis.addEventListener;
			globalThis.addEventListener = (type, fn) => { if (type === "pointerup") ups.push(fn); };
			try {
				hand.callbacks.clickLeft({ interactionData: { origin: { x: 300, y: 103 } }, stopPropagation: vi.fn() });
				for (const fn of ups.splice(0)) fn();
				expect(layer.bars.openTie).toHaveBeenCalledWith("e");
			} finally {
				globalThis.addEventListener = listenWas;
			}
		});

		it("opens somebody's sheet on a double click, for any reader", async () => {
			const actorLink = await import("../../module/utils/actor-link.js");
			const open = vi.spyOn(actorLink, "openLinkedActorSheet").mockImplementation(() => {});
			try {
				const { layer, hand } = underTokens({ canEdit: false });
				layer.plan.nodes[0].uuid = "Actor.A";
				const event = { interactionData: { origin: { x: 100, y: 100 } }, stopPropagation: vi.fn() };
				hand.callbacks.clickLeft2(event);
				expect(open).toHaveBeenCalledWith({ actorUuid: "Actor.A" }, "stonetop.relmap.gone");
				expect(event.stopPropagation).toHaveBeenCalled();
			} finally {
				vi.restoreAllMocks();
			}
		});

		it("puts the bars down for a press on open paper or a token, and not for one on the board", () => {
			const { layer, tokens } = underTokens();
			globalThis.canvas.canvasCoordinatesFromClient = ({ x, y }) => ({ x, y });
			layer._paperPressed({ button: 0, clientX: 300, clientY: 103 });
			expect(layer.bars.closeAll).not.toHaveBeenCalled();
			layer._paperPressed({ button: 0, clientX: 200, clientY: 400 });
			expect(layer.bars.closeAll).toHaveBeenCalledTimes(1);
			tokens.hover = {};
			layer._paperPressed({ button: 0, clientX: 300, clientY: 103 });
			expect(layer.bars.closeAll).toHaveBeenCalledTimes(2);
		});

		it("lets go of all of it when another control or tool is picked", () => {
			const { layer } = underTokens();
			layer.followHand();
			expect(layer.bars.closeAll).not.toHaveBeenCalled();
			globalThis.game.activeTool = "target";
			layer.followHand();
			expect(layer.bars.closeAll).toHaveBeenCalled();
			expect(layer.graphics.setLit).toHaveBeenLastCalledWith(null);
		});

		// ⚠ Core puts every child of a layer it puts down beyond pressing, the hand with them.
		it("keeps the hand pressable when the map's tools are put down", () => {
			const { layer } = underTokens();
			layer.setForces = vi.fn();
			layer.bars.paintBoards = vi.fn();
			layer.interactiveChildren = false;
			layer._deactivate();
			expect(layer.interactiveChildren).toBe(true);
			expect(layer.children).toContain(layer._hand);
		});
	});
});

describe("a drag on the Scene let go", () => {
	// ⚠ Core sends a drag's moves a frame apart: the last stretch arrives with the drop alone.
	it("ends where it was let go, not where the last move reached", async () => {
		fakeCanvas();
		globalThis.game.activeTool = "lines";
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			layer.active = true;
			Object.defineProperty(layer, "canEdit", { get: () => true });
			layer.frame = { x: 0, y: 0, scale: 1 };
			layer.boardStyle = { face: { size: 60 } };
			layer.plan = { board: { width: 1000, height: 800 }, nodes: [{ id: "a", x: 100, y: 100 }, { id: "b", x: 500, y: 100 }], edges: [], groups: [] };
			layer.graphics = { plateBox: () => null, setLit: vi.fn(), showBand: vi.fn(), showBox: vi.fn(), setHandle: vi.fn() };
			layer._link = vi.fn(async () => true);
			layer._onDragLeftStart({ interactionData: { origin: { x: 100, y: 100 } } });
			layer._onDragLeftMove({ interactionData: { destination: { x: 300, y: 100 } } });
			await layer._onDragLeftDrop({ interactionData: { destination: { x: 500, y: 100 } } });
			expect(layer._link).toHaveBeenCalledWith("a", "b");
		} finally {
			delete globalThis.game.activeTool;
		}
	});
});

describe("an actor dropped on a board's Scene", () => {
	function droppingLayer({ active = true } = {}) {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		Object.defineProperty(layer, "canEdit", { get: () => true });
		Object.defineProperty(layer, "active", { get: () => active });
		layer.frame = { x: 0, y: 0, scale: 1 };
		layer.plan = { board: { width: 1000, height: 800 }, nodes: [], edges: [], groups: [] };
		layer.board = { doc: { id: "P" } };
		layer._dropActor = vi.fn();
		return layer;
	}

	it("joins the map where it landed, with the map's tools picked, and makes no token", () => {
		const layer = droppingLayer();
		expect(layer.dropData({ type: "Actor", uuid: "Actor.x", x: 500, y: 200 })).toBe(false);
		expect(layer._dropActor).toHaveBeenCalledWith("Actor.x", { left: 50, top: 25 });
	});

	it("is left to core with any other tools picked, and for anything but an actor", () => {
		expect(droppingLayer({ active: false }).dropData({ type: "Actor", uuid: "Actor.x", x: 1, y: 1 })).toBe(true);
		const layer = droppingLayer();
		expect(layer.dropData({ type: "Item", uuid: "Item.x", x: 1, y: 1 })).toBe(true);
		expect(layer._dropActor).not.toHaveBeenCalled();
	});
});

describe("Ctrl+Z after an edit made under Tokens", () => {
	// ⚠ Core sends Ctrl+Z to the active layer, Tokens there: a person moved with the hand would have
	// taken back a token moved a minute before.
	it("takes the board's edit back until a token is changed after it, and redo follows", () => {
		const cnv = fakeCanvas();
		const tokens = { history: [{ type: "update" }] };
		cnv.tokens = tokens;
		cnv.activeLayer = tokens;
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		Object.defineProperty(layer, "canEdit", { get: () => true });
		layer._underTokens = () => true;
		layer.stepHistory = vi.fn();
		expect(layer.undoKeyUnderTokens()).toBe(false);
		layer.writeEdit({ nodes: {} });
		expect(layer.undoKeyUnderTokens()).toBe(true);
		expect(layer.stepHistory).toHaveBeenLastCalledWith("back");
		expect(layer.redoKey()).toBe(true);
		expect(layer.stepHistory).toHaveBeenLastCalledWith("forward");
		// A token moved since: core's undo has the key again.
		tokens.history.push({ type: "update" });
		expect(layer.undoKeyUnderTokens()).toBe(false);
		expect(layer.redoKey()).toBe(false);
	});

	it("leaves the key to core when another layer than Tokens is up", () => {
		const cnv = fakeCanvas();
		cnv.tokens = { history: [] };
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		Object.defineProperty(layer, "canEdit", { get: () => true });
		layer._underTokens = () => true;
		layer.stepHistory = vi.fn();
		layer.writeEdit({ nodes: {} });
		cnv.activeLayer = { name: "drawings" };
		expect(layer.undoKeyUnderTokens()).toBe(false);
		expect(layer.stepHistory).not.toHaveBeenCalled();
	});
});

describe("Arrange on a board's Scene", () => {
	it("holds Undo back while it runs, as the window does", async () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		layer.board = { doc: { uuid: "JournalEntry.E.JournalEntryPage.P" } };
		layer._forces = { stop: vi.fn() };
		globalThis.ui = { notifications: { info: vi.fn() } };
		try {
			expect(await layer.stepHistory("back")).toBe(false);
			expect(globalThis.ui.notifications.info).toHaveBeenCalled();
		} finally {
			delete globalThis.ui;
		}
	});

	it("carries somebody dragged in the forces, and puts them down there without writing", async () => {
		fakeCanvas();
		globalThis.game.activeTool = "arrange";
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			layer.frame = { x: 0, y: 0, scale: 1 };
			layer.plan = { board: { width: 1000, height: 800 } };
			layer._forces = { hold: vi.fn(), place: vi.fn(), release: vi.fn() };
			layer._preview = vi.fn();
			layer.writeEdit = vi.fn();
			layer._drag = { kind: "move", id: "a", grab: { x: 0, y: 0 }, spot: null, from: { x: 10, y: 10 } };
			layer._onDragLeftMove({ interactionData: { destination: { x: 500, y: 400 } } });
			expect(layer._forces.hold).toHaveBeenCalledWith({ a: { x: 50, y: 50 } });
			expect(layer._preview).not.toHaveBeenCalled();
			await layer._onDragLeftDrop({});
			expect(layer._forces.place).toHaveBeenCalledWith({ a: { x: 50, y: 50 } });
			expect(layer.writeEdit).not.toHaveBeenCalled();
		} finally {
			delete globalThis.game.activeTool;
		}
	});

	it("does not start Arrange with nothing drawn", () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		// Nothing drawn yet: no plan, no board.
		layer.setForces(true);
		expect(layer._forces ?? null).toBeNull();
	});

	// ⚠ ARRANGE ONLY EVER RUNS UNDER THE MAP'S CONTROLS (`_deactivate` puts it back on leaving them), and
	// the Map tools window stays open under Tokens: Arrange started from there brings the controls up.
	it("brings the map's controls up when Arrange starts under another layer's", () => {
		fakeCanvas();
		const activate = vi.fn();
		const uiWas = globalThis.ui;
		globalThis.ui = { controls: { activate } };
		try {
			const Layer = createRelmapCanvasLayer();
			const layer = new Layer();
			layer._startForces = () => { layer._forces = {}; };
			layer.active = false;
			layer.setForces(true);
			expect(activate).toHaveBeenCalledWith({ control: "stonetopRelmap" });
			// Already up: nothing to bring up.
			layer._forces = null;
			layer.active = true;
			activate.mockClear();
			layer.setForces(true);
			expect(activate).not.toHaveBeenCalled();
			// Refused: the controls are left where the reader had them.
			layer._startForces = () => {};
			layer._syncForcesTool = () => {};
			layer._forces = null;
			layer.active = false;
			layer.setForces(true);
			expect(activate).not.toHaveBeenCalled();
		} finally {
			globalThis.ui = uiWas;
		}
	});

	// ⚠ THE CROP COUNTS. A face on the Scene is cut by the portrait frame the GM set, and the Scene went on
	// drawing the old crop after a re-frame, because it asked only about the name and the picture. The
	// window's own question (`changedFace`, relmap/relmap-faces.js) is asked on both now.
	it("redraws a face whose actor is renamed, given new art, re-framed or restored, and for nothing else", () => {
		const handlers = new Map();
		const hooksWas = globalThis.Hooks;
		globalThis.Hooks = { on: (name, fn) => handlers.set(name, fn), once: (name, fn) => handlers.set(name, fn) };
		const canvas = fakeCanvas();
		const actor = { uuid: "Actor.a" };
		canvas.stonetopRelmap = { shows: who => who === actor, queueRefresh: vi.fn() };
		try {
			installSceneBoardHooks();
			const update = handlers.get("updateActor");
			update(actor, { system: { hp: { value: 3 } } });
			update({ uuid: "Actor.z" }, { name: "Somebody else" });
			expect(canvas.stonetopRelmap.queueRefresh).not.toHaveBeenCalled();
			update(actor, { name: "Ann" });
			update(actor, { img: "ann.webp" });
			update(actor, { flags: { "stonetop-pwd": { portraitFrame: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } } } });
			update(actor, { flags: { "stonetop-pwd": { "-=portraitFrame": null } } });
			expect(canvas.stonetopRelmap.queueRefresh).toHaveBeenCalledTimes(4);
			// Deleted, and back again by an undo of the deletion.
			handlers.get("deleteActor")(actor);
			handlers.get("createActor")(actor);
			expect(canvas.stonetopRelmap.queueRefresh).toHaveBeenCalledTimes(6);
		} finally {
			globalThis.Hooks = hooksWas;
		}
	});

	// ⚠ LEFT TO THE LAYER: core deactivates it before `canvasTearDown`, and `_deactivate` puts Arrange back.
	it("is not put back by the hook when the Scene goes, which moves the controls off the map", () => {
		const handlers = new Map();
		const hooksWas = globalThis.Hooks;
		globalThis.Hooks = {
			on: (name, fn) => handlers.set(name, fn),
			once: (name, fn) => handlers.set(name, fn),
		};
		const canvas = fakeCanvas();
		const order = [];
		canvas.stonetopRelmap = { setForces: vi.fn((...args) => order.push(["setForces", ...args])) };
		globalThis.ui = {
			controls: { control: { name: "stonetopRelmap" }, activate: vi.fn(() => order.push(["activate"])) },
		};
		try {
			installSceneBoardHooks();
			handlers.get("canvasTearDown")();
			expect(order).toEqual([["activate"]]);
		} finally {
			globalThis.Hooks = hooksWas;
			delete globalThis.ui;
		}
	});

	// The hand works from the first press, as in the window: core hands a canvas press only to the layer
	// whose controls are picked. ⚠ Picked on core's controls render AFTER `canvasReady`, which is when
	// core rebuilds its controls for the new Scene (Canvas#draw, v13 and v14).
	describe("arriving at a board's Scene", () => {
		const BOARD = { "stonetop-pwd": { board: { entry: "E1", page: "P1" } } };
		let handlers;
		let hooksWas;
		beforeEach(() => {
			handlers = new Map();
			hooksWas = globalThis.Hooks;
			globalThis.Hooks = { on: (name, fn) => handlers.set(name, fn), once: (name, fn) => handlers.set(name, fn) };
			installSceneBoardHooks();
		});
		afterEach(() => {
			globalThis.Hooks = hooksWas;
			delete globalThis.ui;
		});

		/** Core's Scene controls: picked `control`, offering the groups named in `offered`. */
		function fakeControls(control, offered) {
			const controls = {
				control: { name: control },
				controls: Object.fromEntries(offered.map(name => [name, { name }])),
				activate: vi.fn(({ control: to }) => { controls.control = { name: to }; }),
			};
			globalThis.ui = { controls };
			return controls;
		}

		/** Go to `scene`, as core does: tear down, draw, `canvasReady`, then the controls rebuilt. */
		function goTo(scene, controls, offered) {
			handlers.get("canvasTearDown")();
			fakeCanvas({ scene });
			handlers.get("canvasReady")();
			controls.controls = Object.fromEntries(offered.map(name => [name, { name }]));
			handlers.get("renderSceneControls")();
		}

		it("picks the map's controls, once core's controls for the Scene have them", () => {
			const controls = fakeControls("tokens", ["tokens"]);
			fakeCanvas({ scene: { id: "S0", flags: {} } });
			handlers.get("canvasTearDown")();
			fakeCanvas({ scene: { id: "S1", flags: BOARD } });
			handlers.get("canvasReady")();
			// A render with the last Scene's controls still up: nothing to pick yet.
			handlers.get("renderSceneControls")();
			expect(controls.activate).not.toHaveBeenCalled();
			controls.controls = { tokens: {}, stonetopRelmap: {} };
			handlers.get("renderSceneControls")();
			expect(controls.activate).toHaveBeenCalledExactlyOnceWith({ control: "stonetopRelmap" });
			// Once: a reader who goes to Tokens afterwards stays there.
			controls.control = { name: "tokens" };
			handlers.get("renderSceneControls")();
			expect(controls.activate).toHaveBeenCalledTimes(1);
		});

		it("leaves a Scene with no board on what core picks", () => {
			const controls = fakeControls("tokens", ["tokens"]);
			fakeCanvas({ scene: { id: "S0", flags: BOARD } });
			goTo({ id: "S2", flags: {} }, controls, ["tokens"]);
			expect(controls.activate).not.toHaveBeenCalledWith({ control: "stonetopRelmap" });
		});

		// Core redraws a Scene for a new size or grid (Grow Scene to fit among them).
		it("keeps a reader on Tokens when their board's Scene is drawn again, and on the map if they were", () => {
			const scene = { id: "S1", flags: BOARD };
			const controls = fakeControls("tokens", ["tokens", "stonetopRelmap"]);
			fakeCanvas({ scene });
			goTo(scene, controls, ["tokens", "stonetopRelmap"]);
			expect(controls.activate).not.toHaveBeenCalledWith({ control: "stonetopRelmap" });

			controls.control = { name: "stonetopRelmap" };
			goTo(scene, controls, ["tokens", "stonetopRelmap"]);
			expect(controls.activate).toHaveBeenLastCalledWith({ control: "stonetopRelmap" });
		});
	});

	// ⚠ CORE DEACTIVATES THE LAYER BEFORE `canvasTearDown` (Canvas#tearDown), under `canvas.loading`.
	it("is put back without a word when core tears the canvas down, and told when the reader leaves the tools", () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		layer._showForces = vi.fn();
		layer.refresh = vi.fn();
		globalThis.ui = { notifications: { info: vi.fn() } };
		try {
			layer._forces = { stop: vi.fn() };
			globalThis.canvas.loading = true;
			layer._deactivate();
			expect(layer._forces).toBeNull();
			expect(globalThis.ui.notifications.info).not.toHaveBeenCalled();

			layer._forces = { stop: vi.fn() };
			globalThis.canvas.loading = false;
			layer._deactivate();
			expect(globalThis.ui.notifications.info).toHaveBeenCalledTimes(1);
		} finally {
			delete globalThis.ui;
		}
	});

	it("takes nobody's corner while it runs: a resize is worked out on where the faces stand", () => {
		fakeCanvas();
		const Layer = createRelmapCanvasLayer();
		const layer = new Layer();
		layer.frame = { x: 0, y: 0, scale: 1 };
		layer.bars = { group: { isOpen: true, id: "g" } };
		layer.graphics = { gripAt: () => "se" };
		expect(layer._gripAt({ x: 0, y: 0 })).toBe("se");
		layer._forces = {};
		expect(layer._gripAt({ x: 0, y: 0 })).toBeNull();
	});
	// THE WINDOW'S `_forcesView`, ON THE SCENE: the room core's interface leaves clear, less the strip
	// under Arrange's bar and the board tabs, read through the canvas and the board's frame.
	describe("Arrange's view", () => {
		const room = {
			"#scene-controls": { right: 88, width: 40, height: 400 },
			"#sidebar": { left: 1552, width: 48, height: 1000 },
			"#hotbar": { top: 924, width: 600, height: 52 },
		};
		let had;
		beforeEach(() => {
			had = { document: globalThis.document, innerWidth: globalThis.innerWidth, innerHeight: globalThis.innerHeight };
			globalThis.document = { querySelector: sel => (room[sel] ? { getBoundingClientRect: () => room[sel] } : null) };
			globalThis.innerWidth = 1600;
			globalThis.innerHeight = 1000;
		});
		afterEach(() => Object.assign(globalThis, had));

		/** A layer with its board at (200, 100) drawn twice size, on a canvas zoomed to a half and panned. */
		const viewing = (floats = null) => {
			const c = fakeCanvas();
			c.stage.worldTransform = { applyInverse: ({ x, y }) => ({ x: (x - 100) / 0.5, y: (y - 50) / 0.5 }) };
			const layer = new (createRelmapCanvasLayer())();
			layer.frame = { x: 200, y: 100, scale: 2 };
			layer.bars = { floatsBottom: () => floats, paintPull: vi.fn() };
			return layer;
		};

		it("is what the canvas shows clear of core's interface, below Arrange's bar, in board pixels", () => {
			// Screen 96..1544 across and 60..916 down; the canvas at (screen - (100, 50)) / 0.5; the board
			// at (canvas - (200, 100)) / 2.
			expect(viewing(60)._forcesView()).toEqual({ left: -104, top: -40, right: 1344, bottom: 816 });
			// Nothing floating over the top: from the top of the screen.
			expect(viewing(null)._forcesView().top).toBe(-100);
			// A bar reaching past half the room leaves the lower half, rather than nothing.
			expect(viewing(900)._forcesView().top).toBe(((458 - 50) / 0.5 - 100) / 2);
		});

		it("is nothing with no board drawn", () => {
			const layer = viewing(60);
			layer.frame = null;
			expect(layer._forcesView()).toBeNull();
		});

		// The reader's way to lay the web out again where they have panned to, since a pan does not.
		it("is read again when the Pull is stepped", async () => {
			const { getPull } = await import("../../module/relmap/relmap-forces.js");
			const layer = viewing(60);
			const told = [];
			layer._forces = { setView: view => told.push(["view", view]), setPull: pull => told.push(["pull", pull]) };
			const stored = {};
			const settings = globalThis.game.settings;
			globalThis.game.settings = {
				get: (ns, key) => stored[key],
				set: (ns, key, value) => { stored[key] = value; return Promise.resolve(value); },
			};
			try {
				layer._forceAction("pull", { dataset: { relmapStep: "1" } });
				expect(told).toEqual([["view", layer._forcesView()], ["pull", getPull()]]);
				// Unmeasured, the view it has is kept.
				told.length = 0;
				layer.frame = null;
				layer._forceAction("pull", { dataset: { relmapStep: "0" } });
				expect(told.map(([what]) => what)).toEqual(["pull"]);
			} finally {
				globalThis.game.settings = settings;
			}
		});

		// THE WINDOW'S TOOLTIPS, ON THE SCENE: who a face is, a line's whole words, a group and its people.
		describe("tooltips", () => {
			/** A board drawn: A's face at (100, 100), a line's words and a group's name chip somewhere else. */
			const drawn = () => {
				const layer = viewing(null);
				globalThis.canvas.stage.worldTransform.apply = ({ x, y }) => ({ x: x * 0.5 + 100, y: y * 0.5 + 50 });
				layer.boardStyle = { face: { size: 60 } };
				layer.plan = {
					nodes: [{ id: "a", x: 100, y: 100, name: "Ordga", missing: false }],
					edges: [],
					groups: [{ id: "g", members: ["a"], name: { text: "The hunters" } }],
					shapes: new Map([["e", { edge: { label: "owes her forty gold pieces, and knows it" } }]]),
				};
				layer._shown = {
					graph: { nodes: { a: { name: "Ordga", subtitle: "Iron Knight", chipLaid: { rows: [], hidden: [{ name: "Noble" }] } } } },
				};
				layer.graphics = {
					plateBox: () => null,
					captionAt: at => (at.x > 500 && at.x < 600 ? "e" : null),
					captionBox: () => ({ left: 500, top: 0, right: 600, bottom: 20 }),
					groupNameAt: at => (at.x > 700 ? "g" : null),
					groupNameBox: () => ({ left: 700, top: 0, right: 800, bottom: 20 }),
				};
				layer.frame = { x: 0, y: 0, scale: 1 };
				return layer;
			};

			it("says who a face is, as the window's tooltip does, hung over the face on the screen", () => {
				const layer = drawn();
				const tip = layer._tipAt({ x: 100, y: 100 });
				expect(tip.key).toBe("face:a");
				expect(tip.text).toBe("Ordga, Iron Knight, Noble");
				// The face's box, 30 board pixels each way, through the frame and the canvas.
				expect(layer._onScreen(tip.box())).toEqual({ left: 135, top: 85, width: 30, height: 30 });
			});

			it("says the whole of a line's words, and a group's name with who is in it", () => {
				const layer = drawn();
				const line = layer._tipAt({ x: 550, y: 10 });
				expect(line).toMatchObject({ key: "line:e", text: "owes her forty gold pieces, and knows it" });
				expect(line.box()).toEqual({ left: 500, top: 0, right: 600, bottom: 20 });
				const group = layer._tipAt({ x: 750, y: 10 });
				expect(group).toMatchObject({ key: "group:g", text: "The hunters: Ordga" });
			});

			it("says nothing over the open paper, or with nothing drawn", () => {
				const layer = drawn();
				expect(layer._tipAt({ x: 300, y: 300 })).toBeNull();
				layer.plan = null;
				expect(layer._tipAt({ x: 100, y: 100 })).toBeNull();
			});

			it("is taken down by a pan, which moves what it hangs over", () => {
				const layer = drawn();
				layer._tip = { hide: vi.fn() };
				layer.graphics = null;
				layer.onPan();
				expect(layer._tip.hide).toHaveBeenCalled();
			});
		});

		// ⚠ ONLY THEN RUN: with reduced motion the run jumps straight to rest, which must be into the view.
		it("is told once Arrange's bar is up, and only then is the web run", async () => {
			const { ForcesSession } = await import("../../module/relmap/relmap-forces.js");
			const order = [];
			const setView = vi.spyOn(ForcesSession.prototype, "setView").mockImplementation(view => { order.push(["view", view]); });
			const run = vi.spyOn(ForcesSession.prototype, "run").mockImplementation(() => { order.push("run"); });
			try {
				const start = () => {
					const layer = viewing(60);
					Object.defineProperty(layer, "canEdit", { value: true });
					layer.board = { doc: {} };
					layer.plan = {};
					layer._stored = () => ({ nodes: {}, edges: {}, groups: {} });
					let shown;
					layer._showForces = vi.fn(() => new Promise(done => { shown = done; }));
					layer._forcesView = () => "the view";
					layer._startForces();
					return { layer, shown: () => shown() };
				};
				const settle = () => new Promise(done => setTimeout(done, 0));
				const one = start();
				expect(order).toEqual([]);
				one.shown();
				await settle();
				expect(order).toEqual([["view", "the view"], "run"]);
				// Put back before the bar was up: nothing is run.
				order.length = 0;
				const two = start();
				two.layer._forces = null;
				two.shown();
				await settle();
				expect(order).toEqual([]);
			} finally {
				setView.mockRestore();
				run.mockRestore();
			}
		});
	});
});

// What a hover's tooltip hangs off (scene/canvas-tip.js), in board pixels.
describe("where a line's words and a group's name are drawn", () => {
	it("is round the words as they are turned along the line, and round the name chip", () => {
		const g = Object.create(BoardGraphics.prototype);
		g.captionsHidden = false;
		// Words 40 by 10, turned a quarter turn round (100, 50).
		g._captionTexts = new Map([["e", {
			destroyed: false,
			getLocalBounds: () => ({ x: -20, y: -5, width: 40, height: 10 }),
			localTransform: { apply: ({ x, y }) => ({ x: 100 - y, y: 50 + x }) },
		}]]);
		expect(g.captionBox("e")).toEqual({ left: 95, top: 30, right: 105, bottom: 70 });
		expect(g.captionBox("gone")).toBeNull();
		// Captions off: nothing to hang a tip off, as `captionAt` finds nothing.
		g.captionsHidden = true;
		expect(g.captionBox("e")).toBeNull();
		g._groupNameBoxes = new Map([["g", { box: { position: { x: 10, y: 20 } }, w: 80, h: 18 }]]);
		expect(g.groupNameBox("g")).toEqual({ left: 10, top: 20, right: 90, bottom: 38 });
		expect(g.groupNameBox("gone")).toBeNull();
	});
});

describe("an oval group's corners on a Scene", () => {
	// ⚠ NOT THE ELLIPSE'S OWN BOUNDS, which stand √2 further out: the window's handles, and the resize
	// (`groupResize`), are the corners of the rectangle the oval is drawn through.
	it("are the corners of the rectangle it is drawn through, as in the window", async () => {
		const { groupCorners, groupOutline } = await import("../../module/utils/relmap-geometry.js");
		const { outlineGeometry } = await import("../../module/scene/board-plan.js");
		const board = { width: 1000, height: 800 };
		const outline = groupOutline([{ x: 40, y: 40 }, { x: 60, y: 60 }], { board, shape: "oval" });
		const group = { id: "g", ...outlineGeometry(outline, board) };
		expect(group.right).toBeGreaterThan(outline.rect.right + 10);
		const drawn = { plan: { groups: [group] }, picked: { group: "g" }, gripsShown: true, zoom: 1 };
		const ne = groupCorners(outline.rect).find(grip => grip.corner === "ne");
		expect(BoardGraphics.prototype.gripAt.call(drawn, ne)).toBe("ne");
		expect(BoardGraphics.prototype.gripAt.call(drawn, { x: group.right, y: group.top })).toBeNull();
	});
});

// Core outlines every Scene twice: the padded canvas, and the Scene's own rectangle inside it. On a
// board's Scene the paper and the people run on into the padding, so the inner square marked nothing.
describe("a board's Scene outlined at the canvas's edge alone", () => {
	const RECT = { x: 0, y: 0, width: 2000, height: 1600 };
	const canvasWith = (outline, padding = 0.5) => {
		const group = new FakeContainer();
		group.addChild(outline);
		group.addChild(new FakeGraphics());
		return {
			scene: { padding },
			dimensions: { rect: RECT, sceneRect: { x: 500, y: 400, width: 1000, height: 800 }, uiScale: 1.5 },
			interface: group,
		};
	};
	/** Core's two lines: the canvas's edge, then the faint one round the Scene's rectangle. */
	const coreOutline = () => new FakeGraphics()
		.lineStyle({ alpha: 0.75 }).drawShape(RECT)
		.lineStyle({ alpha: 0.25 }).drawShape({ x: 500, y: 400, width: 1000, height: 800 });
	const shapesOf = outline => outline.calls.filter(([name]) => name === "drawShape").map(([, shape]) => shape);

	it("draws the canvas's edge and nothing round the Scene's rectangle", () => {
		const outline = coreOutline();
		const canvas = canvasWith(outline);
		outlineCanvasOnly(canvas);
		expect(outline.visible).toBe(false);
		// The edge, drawn where core's outline stands, and drawn once however often it is asked for.
		outlineCanvasOnly(canvas);
		const edge = canvas.interface.children[1];
		expect(canvas.interface.children).toHaveLength(3);
		expect(shapesOf(edge)).toEqual([RECT]);
		const style = edge.calls.find(([name]) => name === "lineStyle")[1];
		expect(style).toMatchObject({ alpha: 0.75, color: 0, width: 6, alignment: 1 });
	});

	it("leaves a Scene with no padding as core drew it: its rectangle is the canvas's edge", () => {
		const outline = coreOutline();
		const canvas = canvasWith(outline, 0);
		outlineCanvasOnly(canvas);
		expect(outline.visible).toBe(true);
		expect(canvas.interface.children).toHaveLength(2);
	});

	it("leaves the group alone where its first child is not a bare Graphics", () => {
		const container = new FakeContainer();
		expect(() => outlineCanvasOnly(canvasWith(container))).not.toThrow();
		const parent = new FakeGraphics();
		parent.children = [new FakeGraphics()];
		const canvas = canvasWith(parent);
		outlineCanvasOnly(canvas);
		expect(parent.visible).toBe(true);
		expect(canvas.interface.children).toHaveLength(2);
	});

	// A Scene that stops showing a board while it is up is an ordinary Scene again, with no redraw.
	describe("put back as core drew it, once the board goes", () => {
		it("shows core's own outline again, untouched, and takes the system's edge away", () => {
			const outline = coreOutline();
			const before = [...outline.calls];
			const canvas = canvasWith(outline);
			outlineCanvasOnly(canvas);
			const edge = canvas.interface.children[1];
			outlineAsCore(canvas);
			expect(outline.visible).toBe(true);
			expect(outline.calls).toEqual(before);
			expect(canvas.interface.children).toHaveLength(2);
			expect(edge.destroyed).toBe(true);
		});

		it("leaves an outline it never trimmed alone", () => {
			const outline = coreOutline();
			outline.visible = false;
			const canvas = canvasWith(outline);
			outlineAsCore(canvas);
			expect(outline.visible).toBe(false);
			expect(canvas.interface.children).toHaveLength(2);
		});
	});
});
