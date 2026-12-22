// Where a reader had a map's Scene zoomed and panned to, brought back after a reload, as a map window's
// board is (utils/window-restore.js).
//
// CORE FORGETS IT. A Scene's view is kept on the Scene in memory alone (`Scene#_viewPosition`, both
// cores), so every Scene opens at its initial view after a reload. A table that has spent the evening
// zoomed into one corner of the web is not done with it on a reload, on the Scene any more than in the
// window.
//
// ONLY ON THE FIRST DRAW OF A SCENE SINCE THIS CLIENT LOADED. From then on core keeps the view itself, for
// a Scene left and come back to, and for one drawn again (Grow Scene to fit): putting the saved one back
// then would undo what the reader did since.
//
// ONLY A SCENE THAT SHOWS A BOARD, and PER CLIENT, nested under the world id as the windows are (window-
// restore.js says why), under the same "Restore Open Windows on Reload" setting.
//
// WITH NOTHING TO PUT BACK, CENTRED: a board's Scene opened for the first time (Show on a Scene) is
// panned so the board as drawn sits in the middle of the clear screen (`centredView`), unless the GM
// gave the Scene an initial view of their own.

import { getBooleanSetting, getObjectSetting, setSettingQuietly, worldKey } from "../settings.js";
import { sceneBoardOf } from "./scene-board.js";

const STATE_SETTING = "sceneViews";
const TOGGLE_SETTING = "restoreWindowsOnReload";

/** How many Scenes' views one world keeps, the most recently moved first: a record written whole on every save. */
export const SCENE_VIEWS_KEPT = 40;

/** How long a pan rests before it is written: a wheel turned or a drag is dozens of pans a second. */
const SAVE_MS = 500;

// The Scenes drawn since this client loaded, by id: core keeps their views from then on.
const drawn = new Set();
// The view waiting out `SAVE_MS`, as `{sceneId, view}`, written by the timer or at unload.
let pending = null;
// A Scene to be opened centred whose board was not drawn yet when it was ready, as `{sceneId, drawn,
// room}`: centred once the board is (`onBoardDrawn`), unless the reader pans first.
let owed = null;
let saveTimer = null;

/** Is the toggle on? */
const restoring = () => getBooleanSetting(TOGGLE_SETTING, true);

/** A view as it is saved, trimmed so the record stays small: null for one with any part not a number. */
export function savedView(view) {
	const x = Number(view?.x);
	const y = Number(view?.y);
	const scale = Number(view?.scale);
	if (!(scale > 0) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
	const trim = (n, places) => Math.round(n * 10 ** places) / 10 ** places;
	return { x: trim(x, 1), y: trim(y, 1), scale: trim(scale, 4) };
}

/** This world's saved views, by Scene id. */
function savedHere() {
	const mine = getObjectSetting(STATE_SETTING)[worldKey()];
	return mine && typeof mine === "object" && !Array.isArray(mine) ? mine : {};
}

/** The view saved for one Scene, or null. */
export function sceneViewFor(sceneId) {
	return savedView(savedHere()[sceneId]);
}

/**
 * The whole record with one Scene's view put in, as the newest: every other world's as it was, and this
 * world's kept to `SCENE_VIEWS_KEPT`, dropping the views moved longest ago and any of a Scene since
 * deleted.
 */
export function recordWith(sceneId, view, { now = Date.now(), exists = id => !!globalThis.game?.scenes?.get?.(id) } = {}) {
	const all = { ...getObjectSetting(STATE_SETTING) };
	const mine = { ...savedHere(), [sceneId]: { ...view, at: now } };
	const kept = Object.entries(mine)
		.filter(([id, one]) => id === sceneId || (savedView(one) && exists(id)))
		.sort(([, a], [, b]) => (Number(b.at) || 0) - (Number(a.at) || 0))
		.slice(0, SCENE_VIEWS_KEPT);
	all[worldKey()] = Object.fromEntries(kept);
	return all;
}

/** Write the view waiting, now. */
function writePending() {
	clearTimeout(saveTimer);
	saveTimer = null;
	const want = pending;
	pending = null;
	if (!want || !restoring()) return;
	setSettingQuietly(STATE_SETTING, recordWith(want.sceneId, want.view), "Stonetop | could not save the Scene's view");
}

/**
 * The canvas panned or zoomed: remembered for a board's Scene, once the rest of the pan has settled.
 * ⚠ NOT WHILE THE SCENE IS BEING DRAWN, nor before it has been drawn once (`onSceneReady`): core pans to
 * the Scene's initial view as it draws, and saved, that would write over the very view about to be put
 * back.
 */
export function onScenePan(canvas = globalThis.canvas, position = null) {
	const scene = canvas?.scene;
	// The reader's own pan, before the board came to be centred on: theirs, and not undone.
	if (owed?.sceneId === scene?.id && !canvas?.loading && drawn.has(scene?.id)) owed = null;
	if (!scene?.id || canvas.loading || !drawn.has(scene.id) || !sceneBoardOf(scene) || !restoring()) return;
	const view = savedView(position ?? scene._viewPosition);
	if (!view) return;
	pending = { sceneId: scene.id, view };
	clearTimeout(saveTimer);
	saveTimer = setTimeout(writePending, SAVE_MS);
}

/**
 * THE VIEW THAT PUTS WHAT IS DRAWN IN THE MIDDLE OF THE ROOM, at the zoom the canvas has now.
 *
 * Core opens a Scene on the middle of its canvas (`Canvas#initializeCanvasPosition`), and a board's sheet
 * is laid in the middle of its Scene (scene-board.js `sheetFrame`). But a cast standing to one side of
 * its sheet, as one laid out by hand most often does, then opened off to that side; and core centres on
 * the middle of the whole screen, with the Scene controls on one side and the sidebar on the other. So
 * what is drawn is centred, in the room core's interface leaves clear (scene-bars.js `clearArea`).
 *
 * Core pans by setting the stage's pivot, the canvas point drawn at the stage's position (the middle
 * of the screen): to draw the box's middle at the room's instead, the pivot is moved by the screen
 * distance between the two, in canvas pixels.
 *
 * @param {{left: number, top: number, right: number, bottom: number}} box  what is drawn, in canvas pixels.
 * @param {object} at
 * @param {number} at.scale  the canvas's zoom.
 * @param {{x: number, y: number}} at.screen  where the stage's pivot is drawn, in screen pixels.
 * @param {{left: number, top: number, width: number, height: number}} at.room  the clear room on screen.
 * @returns {{x: number, y: number, scale: number}|null}
 */
export function centredView(box, { scale, screen, room } = {}) {
	const nums = [box?.left, box?.top, box?.right, box?.bottom, screen?.x, screen?.y, room?.left, room?.top];
	if (!(scale > 0) || !(room?.width > 0) || !(room?.height > 0) || !nums.every(Number.isFinite)) return null;
	const roomX = room.left + room.width / 2;
	const roomY = room.top + room.height / 2;
	return {
		x: (box.left + box.right) / 2 - (roomX - screen.x) / scale,
		y: (box.top + box.bottom) / 2 - (roomY - screen.y) / scale,
		scale,
	};
}

/** Has the Scene an initial view of its own, set in its configuration? Then core's opening is the GM's choice. */
function hasInitialView(scene) {
	const initial = scene?.initial ?? scene?._source?.initial;
	return Number.isFinite(initial?.x) && Number.isFinite(initial?.y);
}

/**
 * A Scene drawn: on its first draw since this client loaded, a board's Scene is put back where this
 * reader last had it; or, with nothing saved (a Scene just made by Show on a Scene, a first visit, the
 * setting off) and no initial view set on the Scene, opened with what is drawn in the middle of the
 * room (`centredView`). Answers whether it was panned.
 *
 * @param {object} canvas  core's canvas, its Scene drawn.
 * @param {object} [opts]
 * @param {() => object|null} [opts.drawn]  what the board draws, in canvas pixels (the layer's `drawnBox`).
 * @param {() => object|null} [opts.room]  the clear room on screen (`clearArea`).
 */
export function onSceneReady(canvas = globalThis.canvas, { drawn: drawnBox = null, room = null } = {}) {
	const scene = canvas?.scene;
	if (owed?.sceneId !== scene?.id) owed = null;
	if (!scene?.id || drawn.has(scene.id)) return false;
	drawn.add(scene.id);
	if (!sceneBoardOf(scene) || typeof canvas.pan !== "function") return false;
	const saved = restoring() ? sceneViewFor(scene.id) : null;
	if (saved) {
		canvas.pan(saved);
		return true;
	}
	if (hasInitialView(scene) || !drawnBox || !room) return false;
	// ⚠ NOTHING DRAWN YET (the look not read, or the draw queued behind `settle`) IS OWED, NOT DROPPED:
	// the Scene is already marked drawn, so no canvasReady after this one would try it again.
	owed = { sceneId: scene.id, drawn: drawnBox, room };
	return onBoardDrawn(canvas);
}

/**
 * The board drawn on the canvas (the layer's repaint): a Scene whose centring was owed since it was
 * ready is centred now. Answers whether it was panned.
 */
export function onBoardDrawn(canvas = globalThis.canvas) {
	if (!owed || owed.sceneId !== canvas?.scene?.id || typeof canvas.pan !== "function") return false;
	const view = centredView(owed.drawn(), {
		scale: canvas.stage?.scale?.x,
		screen: canvas.stage?.position,
		room: owed.room(),
	});
	if (!view) return false;
	owed = null;
	canvas.pan(view);
	return true;
}

/**
 * The hooks, once, at init.
 *
 * @param {object} [opts]  how a Scene with no saved view finds what to centre (`onSceneReady`).
 */
export function installSceneViewRestore(opts = {}) {
	// ⚠ IN BRACES, ANSWERING NOTHING: core fires canvasReady with `Hooks.call`, which stops at the first
	// handler that answers false, and `onSceneReady` answers false on every Scene it leaves alone. Every
	// canvasReady handler after this one, another system's or module's included, went unheard on those Scenes.
	Hooks.on("canvasReady", canvas => { onSceneReady(canvas, opts); });
	Hooks.on("canvasPan", (canvas, position) => { onScenePan(canvas, position); });
	// Client settings live in localStorage, so a write from `beforeunload` lands as the page tears down.
	globalThis.window?.addEventListener?.("beforeunload", writePending);
}

/** For the tests: as a client that has just loaded. */
export function _resetSceneViews() {
	drawn.clear();
	clearTimeout(saveTimer);
	saveTimer = null;
	pending = null;
	owed = null;
}
