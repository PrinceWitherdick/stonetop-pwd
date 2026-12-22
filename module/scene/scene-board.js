// A Scene that shows one board of a map: the mark on the Scene that says which, making one, and where
// on it the board is laid.
//
// THE SCENE HOLDS NO MAP. It carries the ids of a map and one of its boards, nothing else: the people
// and the lines stay where they always were, on the map's journal page, and the Scene draws that page
// live. So the window and the Scene are two views of one board, an edit in either shows in both, and
// deleting the Scene loses nothing.
//
// THE SHEET IS FITTED TO THE SCENE. A board's sheet grows with its cast (utils/relmap-geometry.js
// `boardMetrics`) and everybody on it is stored in percentages of that sheet, so the Scene keeps its
// size and lays the sheet across it at whatever scale fills it. A board that gains people is drawn a
// little smaller, which is what the window does too when it is fitted. Nobody has to resize anything,
// and no Scene update (which would redraw every client's canvas) is ever written for an edit.

import { SYSTEM_ID } from "../system-id.js";
import { boardMetricsOf } from "../utils/relmap-geometry.js";
import { notifyNear } from "../utils/detached-window.js";
import { localize } from "../utils/i18n.js";
import { actsForDocument, isActingPrimaryGM } from "../utils/primary-gm.js";
import { createOnce } from "../utils/create-once.js";
import { ownershipLevels } from "../utils/foundry-compat.js";
import {
	getMapPage, getRelationshipMap, hasLegacyBoard, listMapPages, readGraph, relationshipMapName,
} from "../relmap/relmap-doc.js";

/** The Scene flag naming the board a Scene shows: `{entry, page}`. */
export const SCENE_BOARD_FLAG = "board";

/** A Scene's board flag as stored, whatever is in it. */
function boardFlagOf(scene) {
	return scene?.getFlag?.(SYSTEM_ID, SCENE_BOARD_FLAG) ?? scene?.flags?.[SYSTEM_ID]?.[SCENE_BOARD_FLAG];
}

/** Core's Scene document class. */
function sceneClass() {
	return globalThis.Scene ?? globalThis.CONFIG?.Scene?.documentClass;
}

/** Which board a Scene shows, as `{entry, page}` ids, or null for a Scene that shows none. */
export function sceneBoardOf(scene) {
	const said = boardFlagOf(scene);
	if (!said || typeof said !== "object" || typeof said.entry !== "string" || !said.entry) return null;
	return { entry: said.entry, page: typeof said.page === "string" && said.page ? said.page : null };
}

/**
 * The board a Scene shows, resolved for THIS reader: the map, the document its graph is read from and
 * written to, and the page. Null where the Scene shows no board, or one this reader may not look at.
 *
 * ⚠ NEVER ANOTHER BOARD OF THE SAME MAP. The window falls back to the first board when the one asked
 * for has gone; a Scene that did that would quietly start showing (and writing to) a board nobody put
 * on it. A Scene whose board has gone, or been hidden from this reader, shows nothing.
 */
export function boardForScene(scene) {
	const said = sceneBoardOf(scene);
	if (!said) return null;
	const entry = getRelationshipMap(said.entry);
	if (!entry) return null;
	// A map still on version 1 carries its one board on the entry.
	if (!said.page && hasLegacyBoard(entry)) return { entry, page: null, doc: entry };
	const pageId = said.page ?? convertedPageOf(entry)?.id ?? null;
	const page = pageId ? getMapPage(entry, pageId) : null;
	return page ? { entry, page, doc: page } : null;
}

/**
 * The page a version 1 map's board was carried onto, for a Scene put on that map before it was.
 *
 * ⚠ THE CONVERSION TAKES THE BOARD OFF THE ENTRY (relmap-doc.js `ensureFirstMapPage`), so a Scene made
 * for a version 1 map names no page and, the first time anybody opened the map in its window, would
 * have found nothing to draw ever again. The board went onto the map's first page, made at that
 * moment; any page added since comes after it. Read off every page, not only those this reader may
 * see, so a reader who may not see it is told nothing rather than shown the next one.
 */
export function convertedPageOf(entry) {
	if (!entry || hasLegacyBoard(entry)) return null;
	return listMapPages(entry)[0] ?? null;
}

/** Every Scene showing this board, in the world's order: a version 1 map's Scene counts for its first page. */
export function scenesForBoard(entryId, pageId = null) {
	const scenes = globalThis.game?.scenes?.contents ?? [];
	return scenes.filter(scene => {
		const said = sceneBoardOf(scene);
		if (said?.entry !== entryId) return false;
		if ((said.page ?? null) === (pageId ?? null)) return true;
		if (said.page || !pageId) return false;
		return convertedPageOf(getRelationshipMap(entryId))?.id === pageId;
	});
}

/**
 * Whether a Scene has a picture of its own under the board. The board then paints no ground of its own,
 * so the picture shows through. On v14 a Scene's pictures are its levels'; on v13 the Scene's own.
 */
export function sceneHasBackground(scene) {
	const levels = scene?.levels;
	if (levels && typeof levels[Symbol.iterator] === "function") {
		for (const level of levels) if (level?.background?.src) return true;
		return false;
	}
	return !!scene?.background?.src;
}

/** May this reader make a Scene? Core's own answer. */
export function canMakeScene() {
	const user = globalThis.game?.user;
	return !!user && (sceneClass()?.canUserCreate?.(user) ?? !!user.isGM);
}

/**
 * May this reader change this Scene itself (its flags, its size)? Core's own answer: the GM, all but
 * always. Asked by every write the module makes to a Scene and by Grow Scene to fit, in one spelling.
 */
export function canChangeScene(scene, user = globalThis.game?.user) {
	return !!scene?.canUserModify?.(user, "update");
}

/**
 * Has this reader turned the game canvas off (core's "Disable Game Canvas", `core.noCanvas`)? Then no
 * Scene is ever drawn for them, and a Scene made or viewed from here would be one nobody at this screen
 * can see: the map's window hides its Show on a Scene button instead.
 */
export function canvasOff() {
	try {
		return !!globalThis.game?.settings?.get?.("core", "noCanvas");
	} catch (_) {
		return false;
	}
}

/**
 * Where the board's sheet is laid on a Scene: its top-left corner in canvas pixels, and how many canvas
 * pixels one board pixel is. Fitted inside the Scene's own rectangle (not its padding) and centred.
 *
 * ⚠ AND EVERYBODY ON IT KEPT ON THE CANVAS, where `extent` says how far they reach. A person may stand
 * well off the sheet (`clampReach` allows two sheets' width either side), and core masks the whole
 * primary group, this board included, to the padded canvas (`canvas.dimensions.rect`: Canvas#draw sets
 * `masks.canvas` from it), with the padding capped at half the Scene. Whoever stood past it would be
 * cut off and out of reach of a press. So where the sheet laid the usual way would put anyone outside
 * the canvas, the sheet is drawn smaller, by just enough, and moved off the middle no further than it
 * has to. The Scene itself is never resized for it: a Scene update redraws every client's canvas, and
 * this is asked on every repaint.
 *
 * @param {object} dims  `canvas.dimensions`: `sceneRect` (or `sceneX`/`sceneY`/`sceneWidth`/`sceneHeight`),
 *        and `rect`, the whole padded canvas.
 * @param {{width: number, height: number}} board  the sheet, from `boardMetrics`.
 * ⚠ AND MOVED BY THE SCENE'S `shift` (`sceneShiftOf`), so that what was drawn when the Scene was first
 * shown sits in its middle rather than wherever on the sheet it stood. Seated round a ring from its
 * top (relmap-geometry.js `freeSpot`), a small map stood in the top half of its sheet, and so of its Scene.
 *
 * @param {{left: number, top: number, right: number, bottom: number}|null} [extent]  how far what is
 *        drawn reaches, in board pixels round the sheet's top left (`planExtent`). Without one, the sheet.
 * @param {{x: number, y: number}|null} [shift]  how far to move the sheet off the Scene's middle, as
 *        shares of the sheet's width and height. ⚠ SHARES AND NOT PIXELS: past a handful of people the
 *        sheet grows with each one (`boardMetrics`) while the Scene does not, and a shift in pixels
 *        would then move the sheet less and less on the canvas, sliding everybody out from under the
 *        tokens put down round them. People stand at shares of the sheet too, so they stay put.
 * @returns {{x: number, y: number, scale: number}}
 */
export function sheetFrame(dims, board, extent = null, shift = null) {
	const rect = dims?.sceneRect ?? {
		x: dims?.sceneX ?? 0, y: dims?.sceneY ?? 0, width: dims?.sceneWidth ?? board.width, height: dims?.sceneHeight ?? board.height,
	};
	const dx = (Number(shift?.x) || 0) * board.width;
	const dy = (Number(shift?.y) || 0) * board.height;
	const scale = Math.min(rect.width / board.width, rect.height / board.height) || 1;
	const laid = {
		x: rect.x + (rect.width - board.width * scale) / 2 + dx * scale,
		y: rect.y + (rect.height - board.height * scale) / 2 + dy * scale,
		scale,
	};
	const room = dims?.rect;
	const spanX = extent ? extent.right - extent.left : 0;
	const spanY = extent ? extent.bottom - extent.top : 0;
	if (!room || !(room.width > 0 && room.height > 0) || !(spanX > 0 && spanY > 0)) return laid;
	const fits = frame => frame.x + extent.left * frame.scale >= room.x - FRAME_SLACK_PX
		&& frame.x + extent.right * frame.scale <= room.x + room.width + FRAME_SLACK_PX
		&& frame.y + extent.top * frame.scale >= room.y - FRAME_SLACK_PX
		&& frame.y + extent.bottom * frame.scale <= room.y + room.height + FRAME_SLACK_PX;
	if (fits(laid)) return laid;
	const smaller = Math.min(scale, room.width / spanX, room.height / spanY);
	// Centred on the Scene where that still keeps everybody on the canvas, otherwise slid only as far
	// as it takes. The bounds cannot cross: at this scale the reach is no wider than the room.
	const place = (centre, size, lo, hi) => Math.min(Math.max(centre - size / 2, lo), hi);
	return {
		x: place(rect.x + rect.width / 2 + dx * smaller, board.width * smaller, room.x - extent.left * smaller, room.x + room.width - extent.right * smaller),
		y: place(rect.y + rect.height / 2 + dy * smaller, board.height * smaller, room.y - extent.top * smaller, room.y + room.height - extent.bottom * smaller),
		scale: smaller,
	};
}

/**
 * How far a Scene lays its board's sheet off its middle, in shares of the sheet (`sheetFrame`): null where it
 * is still to be measured, on the Scene's first draw with somebody on it (`shiftToCentre`).
 *
 * ⚠ NONE FOR A SCENE MADE BEFORE THERE WAS ONE: its tokens, drawings and notes were put down round the
 * board where it was laid then, and moving it under them would leave them beside the wrong people.
 */
export function sceneShiftOf(scene) {
	const said = boardFlagOf(scene);
	if (!said || !("shift" in said)) return { x: 0, y: 0 };
	const x = Number(said.shift?.x);
	const y = Number(said.shift?.y);
	return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

/**
 * The shift that puts what is drawn in the middle of the sheet, and so of the Scene: from the middle of
 * `box`, what the board draws in board pixels (board-graphics.js `extent({sheet: false})`), to the
 * sheet's, as shares of the sheet's width and height. Rounded, to well under a pixel on any sheet, so
 * what is written is a short number. Null for nothing drawn.
 */
export function shiftToCentre(board, box) {
	const nums = [box?.left, box?.top, box?.right, box?.bottom, board?.width, board?.height];
	if (!nums.every(Number.isFinite) || !(box.right > box.left) || !(box.bottom > box.top)) return null;
	if (!(board.width > 0) || !(board.height > 0)) return null;
	const share = (offset, size) => Math.round((offset / size) * SHIFT_STEPS) / SHIFT_STEPS;
	return {
		x: share(board.width / 2 - (box.left + box.right) / 2, board.width),
		y: share(board.height / 2 - (box.top + box.bottom) / 2, board.height),
	};
}

/** What a shift is rounded to, per share of the sheet (`shiftToCentre`). */
const SHIFT_STEPS = 1e5;

/**
 * Whether anything is already put down on a Scene: tokens, drawings, notes, tiles, walls, lights,
 * sounds, regions (and templates where core still has them). A Scene that holds any of them is never
 * measured for a shift (RelmapCanvasLayer.js `_shift`): they were put down round the board where it
 * was laid, and centring it now would slide it out from under them. Core's levels are left out: every
 * Scene has one.
 */
export function scenePlacesAnything(scene) {
	const kinds = Object.values(scene?.constructor?.metadata?.embedded ?? {});
	const asked = kinds.length ? kinds.filter(kind => kind !== "levels") : PLACEABLE_COLLECTIONS;
	return asked.some(kind => (scene?.[kind]?.size ?? scene?.[kind]?.length ?? 0) > 0);
}

/** What `scenePlacesAnything` looks through where the Scene does not say what it embeds. */
const PLACEABLE_COLLECTIONS = ["tokens", "drawings", "notes", "tiles", "walls", "lights", "sounds", "regions"];

/** How far past the canvas, in canvas pixels, a reach may run before the sheet is drawn smaller for it. */
const FRAME_SLACK_PX = 0.5;

/**
 * HOW BIG A SCENE MUST GROW FOR ITS BOARD TO BE DRAWN FULL SIZE, one board pixel to one canvas pixel,
 * with everybody on it still on the canvas: the size its Grow Scene to fit button writes. Null where
 * it is drawn full size (or larger) already, or where growing the Scene would not draw it any bigger. Never smaller than the Scene is now, in either direction.
 *
 * THE SCENE GROWS IN PROPORTION, its own shape kept. `sheetFrame` lays the sheet at whatever scale
 * fills the Scene, and the padding round it is a share of the Scene, so every scale in the frame is in
 * proportion to the Scene's size: growing it by the share the board is drawn too small brings it to
 * full size, somebody far off the sheet included. And core's own resize (`autoReposition`) moves the
 * tokens, walls, drawings and notes by that same proportion, so they stay where they were on the map.
 * Core rounds the padding to whole grid spaces, so the answer is checked against the Scene's real
 * dimensions and grown again by what is left (once is all but always enough).
 *
 * @param {{width: number, height: number}} scene  the Scene's own size now.
 * @param {{width: number, height: number}} board  the sheet, from `boardMetrics`.
 * @param {object|null} extent  how far what is drawn reaches (`sheetFrame`).
 * @param {(width: number, height: number) => object} dimensionsOf  core's dimensions for this Scene
 *        at another size, as `canvas.dimensions` would be.
 * @param {{x: number, y: number}|null} [shift]  the Scene's shift (`sceneShiftOf`).
 * @returns {{width: number, height: number}|null}
 */
export function grownSceneSize(scene, board, extent, dimensionsOf, shift = null) {
	const scaleAt = (width, height) => sheetFrame(dimensionsOf(width, height), board, extent, shift).scale;
	let { width, height } = scene;
	let scale = scaleAt(width, height);
	if (!(scale > 0) || scale >= 1 - FULL_SIZE_SLACK) return null;
	let grow = 1;
	// The last size that did draw the board bigger: a size that did not is never offered, since
	// accepting it would resize the Scene for everybody and leave the board as it was.
	let best = null;
	for (let tries = 0; tries < 6 && scale < 1 - FULL_SIZE_SLACK; tries++) {
		grow /= scale;
		width = Math.max(scene.width, Math.ceil(scene.width * grow));
		height = Math.max(scene.height, Math.ceil(scene.height * grow));
		const now = scaleAt(width, height);
		// A Scene that grew without the board growing with it is no nearer: stop rather than run away.
		if (!(now > scale)) break;
		scale = now;
		best = { width, height };
		grow = Math.max(width / scene.width, height / scene.height);
	}
	return best;
}

/** How far short of full size a board may be drawn and still be full size: a thousandth, unseen. */
const FULL_SIZE_SLACK = 1e-3;

/**
 * WHAT ELSE IS ON THE SCENE, MOVED WITH THE BOARD from where one frame laid it to where another does:
 * the embedded part of the update that grows a Scene (`grownSceneSize`), so a token put down beside a
 * face is beside it still.
 *
 * ⚠ NOT CORE'S `autoReposition`. That scales every position by how much the Scene grew, which is the
 * board's own growth only where nothing was rounded or slid: core rounds the padding to whole grid
 * spaces, and `sheetFrame` slides the sheet to keep somebody far off it on the canvas. Measured live,
 * a token beside a face came out 90 board pixels off it. This moves everything by the board's own
 * change instead, canvas point to board point to canvas point.
 *
 * A token, a note, a light, a sound and a template keep their middle on the same spot of the board and
 * their size (a token is its grid spaces, and the grid is not changed). Walls follow at both ends.
 * Tiles and drawings are marks on the board, so they grow with it. A region's shapes are moved as core
 * moves them, by their origin, and not resized: v14 has ten kinds of them.
 *
 * Every collection that is written is written whole, as core writes them, and each only where the
 * Scene has any.
 *
 * @param {Scene} scene
 * @param {{x: number, y: number, scale: number}} from  the frame the board is laid at now.
 * @param {{x: number, y: number, scale: number}} to  the frame it will be laid at.
 * @returns {object}  collections for the Scene's update.
 */
export function followTheBoard(scene, from, to) {
	const r = to.scale / from.scale;
	const at = (x, y) => ({ x: to.x + (x - from.x) * r, y: to.y + (y - from.y) * r });
	const point = (x, y) => {
		const p = at(x, y);
		return { x: Math.round(p.x), y: Math.round(p.y) };
	};
	const list = name => [...(scene?.[name] ?? [])];
	const grid = Number(scene?.grid?.size) || 100;
	const update = {};
	const put = (name, each) => {
		const docs = list(name);
		if (docs.length) update[name] = docs.map(each);
	};
	// A TOKEN'S SIZE AS CORE TAKES IT (`TokenDocument#getSize`): on a hex Scene that is the grid's
	// `sizeX`/`sizeY` and core's hex rounding, not squares of `grid.size`, or its middle lands off.
	put("tokens", t => {
		const size = typeof t.getSize === "function" ? t.getSize() : null;
		const halfW = (size?.width ?? (Number(t.width) || 1) * grid) / 2;
		const halfH = (size?.height ?? (Number(t.height) || 1) * grid) / 2;
		const mid = at(t.x + halfW, t.y + halfH);
		return { _id: t.id, x: Math.round(mid.x - halfW), y: Math.round(mid.y - halfH), _movementHistory: null };
	});
	// THE CLEARED HISTORIES AND CONSTRAINTS ARE CORE'S OWN (v14 Scene#repositionObjects): a path walked or
	// a shape constrained at the old coordinates means nothing at the new. v13 drops what its schema
	// does not have, so writing them there is harmless.
	for (const name of ["lights", "sounds"]) put(name, d => ({ _id: d.id, ...point(d.x, d.y), _movementHistory: null }));
	for (const name of ["notes", "templates"]) put(name, d => ({ _id: d.id, ...point(d.x, d.y) }));
	put("tiles", t => ({
		_id: t.id, ...point(t.x, t.y), width: Math.round(t.width * r), height: Math.round(t.height * r),
	}));
	put("drawings", d => ({
		_id: d.id, ...point(d.x, d.y),
		"shape.width": Math.round((d.shape?.width ?? 0) * r),
		"shape.height": Math.round((d.shape?.height ?? 0) * r),
		"shape.points": (d.shape?.points ?? []).map(n => Math.round(n * r)),
	}));
	put("walls", w => {
		const [x1, y1, x2, y2] = w.c;
		const a = point(x1, y1);
		const b = point(x2, y2);
		return { _id: w.id, c: [a.x, a.y, b.x, b.y] };
	});
	put("regions", region => ({
		_id: region.id,
		shapes: [...(region.shapes ?? [])].map(shape => movedShape(shape, point)),
		_shapeConstraints: null,
	}));
	return update;
}

/**
 * One region shape moved so its origin lands where the board takes it. v14's shapes say where they
 * are (`origin`) and move themselves (`move`), which is how core moves them; v13's are rectangles,
 * circles and ellipses at `x, y`, and polygons that are only their points.
 */
function movedShape(shape, point) {
	if (typeof shape?.move === "function" && shape.origin && typeof shape.clone === "function") {
		const copy = shape.clone();
		copy.move(point(shape.origin.x, shape.origin.y));
		return copy.toObject();
	}
	const data = typeof shape?.toObject === "function" ? shape.toObject() : { ...shape };
	const pts = Array.isArray(data.points) ? data.points : null;
	const ox = Number.isFinite(data.x) ? data.x : pts?.[0];
	const oy = Number.isFinite(data.y) ? data.y : pts?.[1];
	if (!Number.isFinite(ox) || !Number.isFinite(oy)) return data;
	const to = point(ox, oy);
	const dx = to.x - ox;
	const dy = to.y - oy;
	if (Number.isFinite(data.x)) data.x += dx;
	if (Number.isFinite(data.y)) data.y += dy;
	if (pts) data.points = pts.map((n, i) => n + (i % 2 ? dy : dx));
	return data;
}

/** Are two frames the same, to well under a pixel? */
export function sameFrame(a, b) {
	return !!a && !!b && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.scale - b.scale) < 1e-6;
}

/** A point on the canvas, in the sheet's board pixels. */
export function toBoard(point, frame) {
	return { x: (point.x - frame.x) / frame.scale, y: (point.y - frame.y) / frame.scale };
}

/** What a Scene made for a board is called: the map's name, and the board's where it has one. */
function sceneNameFor(entry, page = null) {
	const map = relationshipMapName(entry?.name ?? "");
	return page?.name && page.name !== map ? `${map}: ${page.name}` : map;
}

// ── Who may go to a board's Scene ───────────────────────────────────────────────────────────────
//
// THE SCENE FOLLOWS THE BOARD: whoever may look at the board (OBSERVER on its page, the window's own
// test, `canSeeMapPage`) may go to its Scene, LIMITED and no more, which is what puts it in their Scene
// navigation and lets them view it; nobody else may. A board made hidden (relmap-doc.js `mapPageData`)
// has a Scene only the GM and the board's maker can find, and showing the board shows the Scene.
//
// ⚠ UNTIL THE GM CHOOSES OTHERWISE. What the module last wrote is kept on the Scene's flag (`shared`,
// as `ownershipKey` spells it), the way `named` keeps the name, and the Scene is only brought into step
// with its board while its ownership still reads that. A GM who has made the Scene private, or shared
// it with one player, has a Scene whose ownership reads something else, and it is theirs.
//
// Written by the active GM alone: core refuses an ownership change from anybody else.

/** Core's users, or the ones given. */
function usersOf(users) {
	return Array.from(users ?? globalThis.game?.users ?? []);
}

/**
 * The level a reader with no grant of their own has on a document: its own default, or, where that is
 * INHERIT, its parent's, as core's `getUserLevel` walks it.
 */
function defaultLevel(doc) {
	const levels = ownershipLevels();
	for (let at = doc; at; at = at.parent) {
		const level = at.ownership?.default;
		if (level !== undefined && level !== null && level !== levels.INHERIT) return level;
	}
	return levels.NONE;
}

/**
 * Who may go to the Scene of a board, as a Scene's `ownership`: LIMITED by default where a reader with
 * no grant of their own may look at the board, NONE where not, and a key of their own for every player
 * the board treats otherwise. GMs see every Scene and are left out.
 *
 * @param {Document} doc  the board's document: its page, or a version 1 map's entry.
 * @param {Iterable<User>} [users]  everybody in the world; core's users where not given.
 */
export function boardSceneOwnership(doc, users = undefined) {
	const levels = ownershipLevels();
	const shown = defaultLevel(doc) >= levels.OBSERVER;
	const ownership = { default: shown ? levels.LIMITED : levels.NONE };
	for (const user of usersOf(users)) {
		if (!user?.id || user.isGM) continue;
		const sees = !!doc?.testUserPermission?.(user, "OBSERVER");
		if (sees !== shown) ownership[user.id] = sees ? levels.LIMITED : levels.NONE;
	}
	return ownership;
}

/**
 * A Scene's ownership as one string, for telling whether it is still what the module wrote: the
 * default, then every key of its own that says something else, in order.
 *
 * ⚠ GMS' KEYS ARE LEFT OUT. Core's server stamps the creator OWNER on every document it makes, so the
 * GM who pressed the button has a key the module never wrote, and a GM sees every Scene whatever their
 * key says. So are keys that only repeat the default, which change nothing either.
 */
export function ownershipKey(ownership, users = undefined) {
	const levels = ownershipLevels();
	const gms = new Set(usersOf(users).filter(user => user?.isGM).map(user => user.id));
	const base = ownership?.default ?? levels.NONE;
	const own = Object.entries(ownership ?? {})
		.filter(([id, level]) => id !== "default" && !gms.has(id) && level !== base)
		.map(([id, level]) => `${id}:${level}`)
		.sort();
	return [String(base), ...own].join("|");
}

/**
 * What a board's Scene had written for it before the module kept a record (`shared`): open to the
 * whole table. A Scene with no record still reading that is taken as the module's to keep in step.
 */
function unrecordedKey() {
	return ownershipKey({ default: ownershipLevels().LIMITED }, []);
}

/**
 * The ownership to write to a board's Scene now, and the record to keep of it, or null to leave it:
 * because it is already in step, or because it no longer reads what the module last wrote.
 *
 * ⚠ EVERY KEY SPELT OUT. `ownership` is an ObjectField, whose update merges: a player's key the board no
 * longer needs is written back to the default rather than left to grant what it used to.
 *
 * @returns {{ownership: object, shared: string}|null}
 */
export function sceneOwnershipUpdate(scene, doc, users = undefined) {
	const all = usersOf(users);
	const said = boardFlagOf(scene);
	const now = ownershipKey(scene?.ownership, all);
	const recorded = typeof said?.shared === "string" ? said.shared : unrecordedKey();
	if (now !== recorded) return null;
	const want = boardSceneOwnership(doc, all);
	const shared = ownershipKey(want, all);
	if (shared === now) return null;
	const gms = new Set(all.filter(user => user?.isGM).map(user => user.id));
	const ownership = { ...want };
	for (const id of Object.keys(scene?.ownership ?? {})) {
		if (id !== "default" && !(id in ownership) && !gms.has(id)) ownership[id] = want.default;
	}
	return { ownership, shared };
}

/**
 * The data a Scene for one board is made with.
 *
 * THE SHEET'S OWN SIZE, so a board shows at one board pixel to one canvas pixel the day it is put on a
 * Scene: a face is the size a token is on a hundred-pixel grid, and the type is set where it reads.
 * GRIDLESS, because a grid over a web of people is noise. NO VISION, because a map nobody can see
 * without a token on it is a blank Scene. The ground is painted by the board itself, in each reader's
 * own theme, so no background is set here. AS MUCH PADDING AS CORE ALLOWS, half the sheet each side,
 * so somebody put down on the paper round the sheet is still on the canvas without the sheet having
 * to be drawn smaller for them (`sheetFrame`).
 */
export function sceneDataFor(entry, page = null) {
	const graph = readGraph(page ?? entry);
	const board = boardMetricsOf(graph);
	const name = sceneNameFor(entry, page);
	// THE TABLE MAY GO TO IT AS THEY MAY OPEN THE BOARD it shows (`boardSceneOwnership`): a Scene for a
	// shared board that only the GM could reach would be a Show on a Scene button that does nothing for
	// a player, and one for a hidden board that the whole table could reach would put its name in their
	// Scene navigation.
	const ownership = boardSceneOwnership(page ?? entry);
	return {
		name,
		width: board.width,
		height: board.height,
		padding: SCENE_PADDING,
		grid: { type: 0 },
		tokenVision: false,
		navigation: true,
		ownership,
		flags: {
			[SYSTEM_ID]: {
				[SCENE_BOARD_FLAG]: {
					entry: entry.id, page: page?.id ?? null, named: name, shared: ownershipKey(ownership),
					// To be measured on its first draw with somebody on it (`sceneShiftOf`).
					shift: null,
				},
			},
		},
	};
}

/** A board's Scene's padding: the most core allows (BaseScene's `padding` field, both cores). */
const SCENE_PADDING = 0.5;

/**
 * What to write to one board's Scene to bring it into step with its map, or null for nothing: the page
 * a version 1 map's board went onto (`convertedPageOf`), a new name where the map or the board was
 * renamed (`sceneRename`), and, with `owner`, who may go to it (`sceneOwnershipUpdate`).
 *
 * Read off EVERY page, hidden or not: whoever writes this is the GM, or a reader who may change Scenes.
 *
 * @param {Scene} scene
 * @param {object} [opts]
 * @param {boolean} [opts.owner]  this client may change the Scene's ownership (the active GM).
 * @param {Iterable<User>} [opts.users]
 * @returns {object|null}  an update for `scene.update`.
 */
export function sceneSync(scene, { owner = false, users = undefined } = {}) {
	const said = sceneBoardOf(scene);
	const entry = said ? getRelationshipMap(said.entry) : null;
	if (!entry) return null;
	const update = {};
	const flag = `flags.${SYSTEM_ID}.${SCENE_BOARD_FLAG}`;
	let page = null;
	if (said.page) {
		page = entry.pages?.get?.(said.page) ?? null;
		if (!page) return null;
	} else if (!hasLegacyBoard(entry)) {
		page = convertedPageOf(entry);
		if (!page) return null;
		update[`${flag}.page`] = page.id;
	}
	const name = sceneRename(scene, entry, page);
	if (name) {
		update.name = name;
		update[`${flag}.named`] = name;
	}
	const shared = owner ? sceneOwnershipUpdate(scene, page ?? entry, users) : null;
	if (shared) {
		update.ownership = shared.ownership;
		update[`${flag}.shared`] = shared.shared;
	}
	return Object.keys(update).length ? update : null;
}

/**
 * Bring every Scene showing a map's boards (or every board's, with no `entryId`) into step with them
 * (`sceneSync`). By one client only, and one that may change Scenes: the primary GM while one is
 * connected (`actsForDocument`), who alone may change who can go to a Scene.
 *
 * ⚠ AND AGAIN WHEN A GM ARRIVES. With no GM connected, a map renamed or a board shown goes unanswered:
 * a player may not change a Scene. So the GM who becomes the active one runs this over every Scene
 * once (RelmapCanvasLayer.js `installSceneBoardHooks`), and catches up whatever changed while nobody
 * could write it.
 *
 * @returns {Promise<number>}  how many Scenes were written to.
 */
export async function syncScenes({ entryId = null } = {}) {
	const user = globalThis.game?.user;
	if (!user) return 0;
	const owner = isActingPrimaryGM();
	return writeScenes(scene => {
		const said = sceneBoardOf(scene);
		if (!said || (entryId && said.entry !== entryId)) return null;
		if (!canChangeScene(scene, user) || !actsForDocument(scene)) return null;
		return sceneSync(scene, { owner });
	}, "a Scene could not follow its map");
}

/**
 * Point every Scene put on a version 1 map at the page its board has just been carried onto, AT THE
 * CONVERSION (relmap-doc.js `ensureFirstMapPage`), while that page is certainly the board's: a page
 * added in front of it later would otherwise be what `convertedPageOf` finds. Only the Scenes this
 * reader may change; the rest are pinned by the GM (`syncScenes`), or by the layer when one is viewed.
 *
 * Never throws: a Scene that cannot be written leaves the conversion standing.
 *
 * @returns {Promise<number>}  how many Scenes were pointed at the page.
 */
export async function pinScenesToPage(entry, page) {
	const user = globalThis.game?.user;
	if (!entry?.id || !page?.id || !user) return 0;
	return writeScenes(scene => {
		const said = sceneBoardOf(scene);
		if (said?.entry !== entry.id || said.page || !canChangeScene(scene, user)) return null;
		return { [`flags.${SYSTEM_ID}.${SCENE_BOARD_FLAG}.page`]: page.id };
	}, "a Scene could not be pointed at its board's page");
}

/**
 * Write `updateFor(scene)` to every Scene it answers an update for, all at once, each on its own: a
 * Scene that cannot be written is warned about and leaves the rest standing.
 *
 * @returns {Promise<number>}  how many Scenes were written to.
 */
async function writeScenes(updateFor, failed) {
	const writes = [];
	for (const scene of globalThis.game?.scenes?.contents ?? []) {
		const update = updateFor(scene);
		if (!update) continue;
		writes.push(Promise.resolve()
			.then(() => scene.update(update))
			.catch(err => console.warn(`Stonetop | relationship map: ${failed}`, err)));
	}
	await Promise.all(writes);
	return writes.length;
}

/**
 * What a Scene showing this board should now be called, where it still has the name it was made with
 * and the map or the board has been renamed since: the new name, to write as the Scene's name and as
 * the name it was made with, or null to leave it.
 *
 * ⚠ ONLY A NAME NOBODY CHOSE. The name a Scene was made with is kept on its flag (`named`); a GM who
 * has renamed the Scene themselves has a Scene called something else, and it is theirs.
 */
export function sceneRename(scene, entry, page = null) {
	const said = boardFlagOf(scene);
	if (!said?.named || scene.name !== said.named) return null;
	const name = sceneNameFor(entry, page);
	return name === scene.name ? null : name;
}

/**
 * May this reader go to this Scene? Where they may see it (`visible`, LIMITED or better), and wherever
 * core shows it to them whatever it says: the Scene the GM has made active, which core draws for the
 * whole table and puts in everybody's navigation, and the one they are already on.
 */
export function canGoToScene(scene, user = globalThis.game?.user) {
	if (!scene) return false;
	return !!user?.isGM || !!scene.isView || !!scene.active || scene.visible !== false;
}

/**
 * Of the Scenes showing one board, the one to take this reader to: the one they are on, else the one
 * the table is on, else the first they may go to. A GM may copy a board's Scene, and make the copy
 * private, so the first in the world's order is not always one this reader can reach.
 */
export function sceneToShow(scenes, user = globalThis.game?.user) {
	const open = scenes.filter(scene => canGoToScene(scene, user));
	return open.find(scene => scene.isView) ?? open.find(scene => scene.active) ?? open[0] ?? null;
}

/** Tell this reader something, in their language. */
function say(kind, key) {
	notifyNear(null, kind, localize(key));
}

/**
 * Show a board on a Scene for this reader: the Scene that already shows it, or a new one made for it.
 *
 * @returns {Promise<Scene|null>}  the Scene, now viewed; null where there is none this reader may go to
 *          and they may not make one, or where it could not be made or shown, which they are told.
 */
export async function showBoardOnScene(entry, page = null) {
	if (!entry) {
		say("info", "stonetop.relmap.scene.noBoardUp");
		return null;
	}
	if (canvasOff()) {
		say("info", "stonetop.relmap.scene.noCanvas");
		return null;
	}
	// ⚠ ONE SCENE PER BOARD, HOWEVER FAST THE PRESSES. A double-click, or a second press while the
	// server is still making the first Scene, found no Scene yet and made another: the same press is
	// handed the same answer instead.
	return createOnce(`relmap-scene.${entry.id}.${page?.id ?? ""}`, async () => {
		const shown = scenesForBoard(entry.id, page?.id ?? null);
		let scene = sceneToShow(shown);
		// A Scene this reader may not go to (a GM made it private) is not viewed: core would draw it
		// for them anyway, which is not the GM's to have chosen. They are told instead.
		if (!scene && shown.length) {
			say("info", "stonetop.relmap.scene.notShared");
			return null;
		}
		if (!scene) {
			if (!canMakeScene()) {
				say("info", "stonetop.relmap.scene.cannotMake");
				return null;
			}
			try {
				scene = (await sceneClass().create(sceneDataFor(entry, page))) ?? null;
			} catch (err) {
				console.warn("Stonetop | relationship map: a Scene could not be made for a board", err);
			}
			if (!scene) {
				say("error", "stonetop.relmap.scene.showFailed");
				return null;
			}
		}
		try {
			await scene.view?.();
		} catch (err) {
			console.warn("Stonetop | relationship map: a board's Scene could not be shown", err);
			say("error", "stonetop.relmap.scene.showFailed");
			return null;
		}
		return scene;
	});
}
