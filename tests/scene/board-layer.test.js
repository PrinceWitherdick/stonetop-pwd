// The Scene's board as drawn: board-graphics.js and the canvas layer, against a stand-in PIXI. Not
// what the board looks like (that needs a real canvas, and the live checks), but the bookkeeping the
// drawing turns on: which Graphics it draws with and how it fills, a picture that arrives after the
// board is gone, a chip's own picture loaded and baked at the size it is seen at, where the sheet is
// laid before the type is rastered, a face kept on the canvas while it is carried, and the computer's
// light or dark followed and let go of.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
	"drawRect", "drawRoundedRect", "drawCircle", "drawEllipse", "drawPolygon",
]) {
	FakeGraphics.prototype[name] = function (...args) { this.calls.push([name, ...args]); return this; };
}
class FakeSmoothGraphics extends FakeGraphics {}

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
	LINE_CAP: { ROUND: "round" },
	LINE_JOIN: { ROUND: "round" },
};

let BoardGraphics;
let chipRasterPx;
let chipSilhouette;
let loadChipImage;
let createRelmapCanvasLayer;
let installSceneBoardHooks;
let showsOtherBoard;

/** Core's InteractionLayer, as far as the layer leans on it. */
class FakeInteractionLayer {
	static get layerOptions() { return {}; }
	async _draw() {}
	async _tearDown() {}
}

let schemeListeners;

beforeAll(async () => {
	globalThis.PIXI = PIXI_FAKE;
	globalThis.foundry.canvas = { layers: { InteractionLayer: FakeInteractionLayer } };
	vi.doMock("../../module/dialogs/RelationshipMapWindow.js", () => ({ openRelationshipMap: vi.fn() }));
	({ BoardGraphics, chipRasterPx, chipSilhouette, loadChipImage } = await import("../../module/scene/board-graphics.js"));
	({ createRelmapCanvasLayer, installSceneBoardHooks, showsOtherBoard } = await import("../../module/scene/RelmapCanvasLayer.js"));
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

// ── A chip's own picture ────────────────────────────────────────────────────────────────────────

/** A 2D canvas that records what is drawn on it. */
function fakeCanvasDocument() {
	const drawn = [];
	const ctx = {
		drawImage: (...args) => drawn.push(["drawImage", ...args.slice(1)]),
		fillRect: (...args) => drawn.push(["fillRect", ctx.globalCompositeOperation, ctx.fillStyle, ...args]),
	};
	globalThis.document = {
		createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
	};
	return drawn;
}

describe("a chip's own picture", () => {
	it("is rastered for the closest anybody can zoom in, within bounds", () => {
		expect(chipRasterPx(11, 4)).toBe(44);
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
				clear: vi.fn(), draw: vi.fn(), measure: () => 10,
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
		expect(showsOtherBoard(flag({ named: "The Vale" }))).toBe(false);
		expect(showsOtherBoard(flag({ named: "The Vale", shared: "1" }))).toBe(false);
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
