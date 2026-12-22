// A board's Scene put back where this reader had it zoomed and panned, after a reload (scene/scene-view.js):
// over a fake settings store, as tests/utils/window-restore.test.js drives the windows'. This client is in
// world "w1"; anything under another key belongs to somewhere else.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	SCENE_VIEWS_KEPT, _resetSceneViews, centredView, installSceneViewRestore, onBoardDrawn, onScenePan, onSceneReady, recordWith, savedView,
} from "../../module/scene/scene-view.js";

const MODULE = "stonetop-pwd";
let store;
let had;

/** A Scene, showing a board or not. */
const sceneOf = (id, board = true) => ({
	id,
	flags: board ? { [MODULE]: { board: { entry: "map1", page: "p1" } } } : {},
});

/** Core's canvas, with that Scene drawn. */
const canvasOf = scene => ({ scene, loading: false, pan: vi.fn() });

beforeEach(() => {
	vi.useFakeTimers();
	_resetSceneViews();
	store = { restoreWindowsOnReload: true, sceneViews: {} };
	had = globalThis.game;
	globalThis.game = {
		...globalThis.game,
		world: { id: "w1" },
		scenes: { get: id => (id === "gone" ? undefined : { id }) },
		settings: {
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
});

afterEach(() => {
	vi.useRealTimers();
	globalThis.game = had;
});

describe("a board's Scene after a reload", () => {
	it("is put back where this reader last had it, on its first draw", () => {
		store.sceneViews = { w1: { s1: { x: 1200, y: 800, scale: 1.5, at: 1 } } };
		const canvas = canvasOf(sceneOf("s1"));
		expect(onSceneReady(canvas)).toBe(true);
		expect(canvas.pan).toHaveBeenCalledWith({ x: 1200, y: 800, scale: 1.5 });
	});

	// From then on core keeps the view itself, and a Scene drawn again (Grow Scene to fit) keeps it.
	it("is left to core on every draw after the first", () => {
		store.sceneViews = { w1: { s1: { x: 1200, y: 800, scale: 1.5, at: 1 } } };
		onSceneReady(canvasOf(sceneOf("s1")));
		const again = canvasOf(sceneOf("s1"));
		expect(onSceneReady(again)).toBe(false);
		expect(again.pan).not.toHaveBeenCalled();
	});

	it("is left alone on a Scene that shows no board, with nothing saved, or with the setting off", () => {
		store.sceneViews = { w1: { s1: { x: 1, y: 2, scale: 1 }, plain: { x: 1, y: 2, scale: 1 } } };
		const plain = canvasOf(sceneOf("plain", false));
		expect(onSceneReady(plain)).toBe(false);
		expect(onSceneReady(canvasOf(sceneOf("unsaved")))).toBe(false);
		store.restoreWindowsOnReload = false;
		expect(onSceneReady(canvasOf(sceneOf("s1")))).toBe(false);
		expect(plain.pan).not.toHaveBeenCalled();
	});

	it("reads only this world's views", () => {
		store.sceneViews = { w2: { s1: { x: 1, y: 2, scale: 1 } } };
		expect(onSceneReady(canvasOf(sceneOf("s1")))).toBe(false);
	});
});

describe("a board's Scene opened with nothing saved", () => {
	// A cast drawn up and right of the sheet's middle; the screen 1668 x 1290, the stage's pivot drawn at
	// its middle; the clear room right of the Scene controls, left of the sidebar, above the hotbar.
	const box = { left: 600, top: 200, right: 1000, bottom: 600 };
	const screen = { x: 834, y: 645 };
	const room = { left: 96, top: 0, width: 1448, height: 916 };
	const staged = scene => ({ ...canvasOf(scene), stage: { scale: { x: 0.5 }, position: screen } });
	const opts = { drawn: () => box, room: () => room };

	it("puts what is drawn in the middle of the clear room, at the zoom it has", () => {
		const view = centredView(box, { scale: 0.5, screen, room });
		expect(view).toEqual({ x: 828, y: 774, scale: 0.5 });
		// The box's middle, drawn through that view, lands on the room's.
		expect(screen.x + (800 - view.x) * 0.5).toBe(room.left + room.width / 2);
		expect(screen.y + (400 - view.y) * 0.5).toBe(room.top + room.height / 2);
	});

	it("has no view without a box, a zoom or a room", () => {
		expect(centredView(null, { scale: 0.5, screen, room })).toBeNull();
		expect(centredView(box, { scale: 0, screen, room })).toBeNull();
		expect(centredView(box, { scale: 0.5, screen, room: { ...room, width: 0 } })).toBeNull();
	});

	it("opens centred on its first draw, the setting on or off", () => {
		const canvas = staged(sceneOf("fresh"));
		expect(onSceneReady(canvas, opts)).toBe(true);
		expect(canvas.pan).toHaveBeenCalledWith({ x: 828, y: 774, scale: 0.5 });
		store.restoreWindowsOnReload = false;
		store.sceneViews = { w1: { other: { x: 1, y: 2, scale: 1 } } };
		const off = staged(sceneOf("other"));
		expect(onSceneReady(off, opts)).toBe(true);
		expect(off.pan).toHaveBeenCalledWith({ x: 828, y: 774, scale: 0.5 });
	});

	it("is put back where it was saved rather than centred, and left to core after its first draw", () => {
		store.sceneViews = { w1: { s1: { x: 1200, y: 800, scale: 1.5, at: 1 } } };
		const canvas = staged(sceneOf("s1"));
		onSceneReady(canvas, opts);
		expect(canvas.pan).toHaveBeenCalledWith({ x: 1200, y: 800, scale: 1.5 });
		const again = staged(sceneOf("fresh2"));
		onSceneReady(again, opts);
		const later = staged(sceneOf("fresh2"));
		expect(onSceneReady(later, opts)).toBe(false);
		expect(later.pan).not.toHaveBeenCalled();
	});

	it("keeps an initial view the GM set on the Scene, and leaves a Scene with no board alone", () => {
		const set = staged({ ...sceneOf("set"), initial: { x: 400, y: 300, scale: 1 } });
		expect(onSceneReady(set, opts)).toBe(false);
		expect(set.pan).not.toHaveBeenCalled();
		const plain = staged(sceneOf("plain", false));
		expect(onSceneReady(plain, opts)).toBe(false);
		expect(plain.pan).not.toHaveBeenCalled();
	});

	it("is left to core while nothing is drawn yet", () => {
		const canvas = staged(sceneOf("empty"));
		expect(onSceneReady(canvas, { drawn: () => null, room: () => room })).toBe(false);
		expect(canvas.pan).not.toHaveBeenCalled();
	});

	// ⚠ Marked drawn at canvasReady: no canvasReady after it would try again.
	it("is centred once its board is drawn, where nothing was drawn when it was ready", () => {
		let now = null;
		const canvas = staged(sceneOf("late"));
		expect(onSceneReady(canvas, { drawn: () => now, room: () => room })).toBe(false);
		expect(onBoardDrawn(canvas)).toBe(false);
		now = box;
		expect(onBoardDrawn(canvas)).toBe(true);
		expect(canvas.pan).toHaveBeenCalledWith({ x: 828, y: 774, scale: 0.5 });
		// Once: every repaint after it leaves the view to the reader.
		expect(onBoardDrawn(canvas)).toBe(false);
	});

	it("is not centred after the reader has panned it themselves, nor on another Scene", () => {
		let now = null;
		const canvas = staged(sceneOf("late"));
		onSceneReady(canvas, { drawn: () => now, room: () => room });
		onScenePan(canvas, { x: 1, y: 2, scale: 1 });
		now = box;
		expect(onBoardDrawn(canvas)).toBe(false);
		const other = staged(sceneOf("late2"));
		now = null;
		onSceneReady(other, { drawn: () => now, room: () => room });
		onSceneReady(staged(sceneOf("late3")), opts);
		now = box;
		expect(onBoardDrawn(other)).toBe(false);
		expect(other.pan).not.toHaveBeenCalled();
	});

	it("answers core's hooks nothing, so a Scene it leaves alone stops no other canvasReady handler", () => {
		// Core fires canvasReady with `Hooks.call`, which stops at the first handler that answers false.
		const handlers = {};
		const hadHooks = globalThis.Hooks;
		globalThis.Hooks = { on: (name, fn) => { handlers[name] = fn; } };
		try {
			installSceneViewRestore(opts);
			expect(handlers.canvasReady(staged(sceneOf("plain", false)))).toBeUndefined();
			expect(handlers.canvasPan(staged(sceneOf("plain", false)), { x: 1, y: 2, scale: 1 })).toBeUndefined();
		} finally {
			globalThis.Hooks = hadHooks;
		}
	});
});

describe("a board's Scene panned", () => {
	it("is remembered once the pan has rested, beside every other world's", () => {
		store.sceneViews = { w2: { s9: { x: 5, y: 5, scale: 1, at: 1 } } };
		const canvas = canvasOf(sceneOf("s1"));
		onSceneReady(canvas);
		onScenePan(canvas, { x: 100.04, y: 200, scale: 0.123456 });
		onScenePan(canvas, { x: 300, y: 400, scale: 2 });
		expect(store.sceneViews.w1).toBeUndefined();
		vi.advanceTimersByTime(500);
		expect(store.sceneViews.w1.s1).toMatchObject({ x: 300, y: 400, scale: 2 });
		expect(store.sceneViews.w2).toEqual({ s9: { x: 5, y: 5, scale: 1, at: 1 } });
	});

	// ⚠ CORE PANS TO THE SCENE'S INITIAL VIEW AS IT DRAWS: saved, that would write over the view about to
	// be put back.
	it("is not remembered while the Scene is being drawn, nor before its first draw is done", () => {
		store.sceneViews = { w1: { s1: { x: 1200, y: 800, scale: 1.5, at: 1 } } };
		const canvas = canvasOf(sceneOf("s1"));
		onScenePan(canvas, { x: 0, y: 0, scale: 1 });
		onSceneReady(canvas);
		canvas.loading = true;
		onScenePan(canvas, { x: 0, y: 0, scale: 1 });
		vi.advanceTimersByTime(1000);
		expect(store.sceneViews.w1.s1).toMatchObject({ x: 1200, y: 800, scale: 1.5 });
	});

	it("is not remembered on a Scene with no board, or with the setting off", () => {
		const plain = canvasOf(sceneOf("plain", false));
		onSceneReady(plain);
		onScenePan(plain, { x: 1, y: 2, scale: 1 });
		const board = canvasOf(sceneOf("s1"));
		onSceneReady(board);
		store.restoreWindowsOnReload = false;
		onScenePan(board, { x: 1, y: 2, scale: 1 });
		vi.advanceTimersByTime(1000);
		expect(store.sceneViews).toEqual({});
	});
});

describe("the record of Scenes' views", () => {
	it("keeps the most recently moved, and drops a Scene since deleted", () => {
		const many = {};
		for (let i = 0; i < SCENE_VIEWS_KEPT + 5; i++) many[`s${i}`] = { x: i, y: i, scale: 1, at: i };
		many.gone = { x: 0, y: 0, scale: 1, at: 1e9 };
		store.sceneViews = { w1: many };
		const mine = recordWith("new", { x: 1, y: 1, scale: 1 }, { now: 2e9 }).w1;
		expect(Object.keys(mine)).toHaveLength(SCENE_VIEWS_KEPT);
		expect(mine.new).toEqual({ x: 1, y: 1, scale: 1, at: 2e9 });
		expect(mine.gone).toBeUndefined();
		// The oldest went.
		expect(mine.s0).toBeUndefined();
		expect(mine[`s${SCENE_VIEWS_KEPT + 4}`]).toBeDefined();
	});

	it("saves a view trimmed, and nothing with a part that is not a number", () => {
		expect(savedView({ x: 1.26, y: 2.24, scale: 0.123456 })).toEqual({ x: 1.3, y: 2.2, scale: 0.1235 });
		expect(savedView({ x: 1, y: 2 })).toBeNull();
		expect(savedView({ x: "a", y: 2, scale: 1 })).toBeNull();
		expect(savedView(null)).toBeNull();
	});
});
