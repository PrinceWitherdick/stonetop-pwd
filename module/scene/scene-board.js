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
import { boardMetrics } from "../utils/relmap-geometry.js";
import { notifyNear } from "../utils/detached-window.js";
import { actsForDocument, isActingPrimaryGM } from "../utils/primary-gm.js";
import {
	getMapPage, getRelationshipMap, hasLegacyBoard, listMapPages, ownershipLevels, readGraph, relationshipMapName,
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
 * @param {{left: number, top: number, right: number, bottom: number}|null} [extent]  how far what is
 *        drawn reaches, in board pixels round the sheet's top left (`planExtent`). Without one, the sheet.
 * @returns {{x: number, y: number, scale: number}}
 */
export function sheetFrame(dims, board, extent = null) {
	const rect = dims?.sceneRect ?? {
		x: dims?.sceneX ?? 0, y: dims?.sceneY ?? 0, width: dims?.sceneWidth ?? board.width, height: dims?.sceneHeight ?? board.height,
	};
	const scale = Math.min(rect.width / board.width, rect.height / board.height) || 1;
	const laid = {
		x: rect.x + (rect.width - board.width * scale) / 2,
		y: rect.y + (rect.height - board.height * scale) / 2,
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
		x: place(rect.x + rect.width / 2, board.width * smaller, room.x - extent.left * smaller, room.x + room.width - extent.right * smaller),
		y: place(rect.y + rect.height / 2, board.height * smaller, room.y - extent.top * smaller, room.y + room.height - extent.bottom * smaller),
		scale: smaller,
	};
}

/** How far past the canvas, in canvas pixels, a reach may run before the sheet is drawn smaller for it. */
const FRAME_SLACK_PX = 0.5;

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
	const board = boardMetrics(Object.keys(graph?.nodes ?? {}).length);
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
	const writes = [];
	for (const scene of globalThis.game?.scenes?.contents ?? []) {
		const said = sceneBoardOf(scene);
		if (!said || (entryId && said.entry !== entryId)) continue;
		if (!scene.canUserModify?.(user, "update") || !actsForDocument(scene)) continue;
		const update = sceneSync(scene, { owner });
		if (!update) continue;
		writes.push(Promise.resolve()
			.then(() => scene.update(update))
			.catch(err => console.warn("Stonetop | relationship map: a Scene could not follow its map", err)));
	}
	await Promise.all(writes);
	return writes.length;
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
	const writes = [];
	for (const scene of globalThis.game?.scenes?.contents ?? []) {
		const said = sceneBoardOf(scene);
		if (said?.entry !== entry.id || said.page || !scene.canUserModify?.(user, "update")) continue;
		writes.push(Promise.resolve()
			.then(() => scene.update({ [`flags.${SYSTEM_ID}.${SCENE_BOARD_FLAG}.page`]: page.id }))
			.catch(err => console.warn("Stonetop | relationship map: a Scene could not be pointed at its board's page", err)));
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
	notifyNear(null, kind, globalThis.game?.i18n?.localize?.(key) ?? key);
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
	const key = `${entry.id}.${page?.id ?? ""}`;
	// ⚠ ONE SCENE PER BOARD, HOWEVER FAST THE PRESSES. A double-click, or a second press while the
	// server is still making the first Scene, found no Scene yet and made another: the same press is
	// handed the same answer instead.
	if (MAKING.has(key)) return MAKING.get(key);
	const run = (async () => {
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
	})();
	MAKING.set(key, run);
	try {
		return await run;
	} finally {
		MAKING.delete(key);
	}
}

/** Shows of a board on a Scene still under way on this client, by board. See `showBoardOnScene`. */
const MAKING = new Map();
