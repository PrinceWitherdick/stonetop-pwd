// Where a relationship map LIVES: one JournalEntry per map, in a folder of its own.
//
// WHY A JOURNAL ENTRY AND NOT A WORLD SETTING. The expedition log is a world setting and this map
// cannot be, because the table decided every player edits these. `Setting.canUserCreate` requires
// SETTINGS_MODIFY, which is an assistant-GM right, so a player writing a world setting is refused
// by the server no matter what the window lets them click. A document they OWN is different:
// JournalEntry inherits `update: "OWNER"` from the base document, so an entry whose default
// ownership is OWNER can be written by anybody at the table — and the server broadcasts the change
// to every other client for free, which is the whole live-repaint story with no socket of ours.
//
// THE ONE ASYMMETRY, and it is a real one: CREATING a JournalEntry needs JOURNAL_CREATE, which is
// TRUSTED by default. So a plain player can edit every map in the world and cannot make a new one.
// That is gated honestly (`canCreateRelationshipMap`) rather than papered over by quietly widening
// the permission — journal creation reaches far beyond this feature, and a system that grants it
// behind the GM's back to ship a mind map has overstepped.
//
// ── AND WHY EACH BOARD IS A PAGE ────────────────────────────────────────────────────────────────
//
// One map is several NAMED BOARDS, and each board is a JournalEntryPage of that entry carrying its
// own graph. A page is its own board outright: its own people, its own lines, its own layout. The
// same person may sit on two pages at once, in different places, with different lines drawn to
// them, because "the Millers at home" and "who owes the smith money" are different pictures and
// forcing them onto one sheet is the crowding the whole feature's views exist to escape.
//
// PAGES ARE WHERE THE ASYMMETRY ABOVE STOPS. `BaseJournalEntryPage.metadata.permissions` is
// `{create: "OWNER", delete: "OWNER"}` and update inherits "OWNER" from the base document; a page's
// own ownership is INHERIT, so `getUserLevel` defers to the entry, and the entry is owned by the
// whole table. The server tests exactly that (`canUserModify(user, "create")` on the page, with its
// parent set) — so a plain PLAYER who cannot make a new map can add, rename and delete the pages of
// every map they already have. That is not a workaround; it is the reason to store a board this way
// rather than as another object inside the entry's own flag.
//
// WHAT ELSE COMES FREE with a real document, and would otherwise have had to be built: a name that
// core validates and the sidebar search can find, a `sort` that orders the strip, a delete that is
// a delete rather than a nested `-=` inside an object-typed flag (which the two live cores disagree
// about — see utils/foundry-compat.js), and a change broadcast per board, so a table working on
// two pages at once is not repainting each other's.

import { SYSTEM_ID } from "../system-id.js";
import { localize } from "../utils/i18n.js";
import { clipText } from "../utils/strings.js";
import { deletionEntry } from "../utils/foundry-compat.js";
import { moveWithin, insertionIndexIn } from "../utils/list-reorder.js";
// A cycle, and a safe one: scene-board.js reads this file only inside its functions, never as it loads.
import { pinScenesToPage } from "../scene/scene-board.js";
import {
	RELMAP_FLAG, RELMAP_VERSION, addEdgesPatch, edgePatch, emptyGraph, normalizeGraph, relmapFlagPath,
	relmapPath, storableGraph,
} from "./relmap-store.js";
import { RELMAP_PARTY_FLAG, RELMAP_PARTY_MARK, partyBoardPlan } from "./relmap-party.js";
import { RELMAP_VILLAGE_FLAG, RELMAP_VILLAGE_MARK, villageBoardPlan } from "./relmap-village.js";
import { seatPatch, withDeadArrivals } from "./relmap-dead.js";

/** The folder every map is filed under. Its own colour: not the Chronicle's, and not one of the
 * seeded gazetteer tints, whose signature-checked scheme is a different lane entirely. */
export const RELMAP_FOLDER_NAME = "Relationship Maps";
export const RELMAP_FOLDER_COLOR = "#7E6BA8";

/** The registered sheet id stamped onto every map so the sidebar opens the board and not a blank
 * prose entry. Kept beside the creator that writes it; the registration reads the same constant. */
export const RELMAP_SHEET_CLASS = `${SYSTEM_ID}.StonetopRelationshipMapSheet`;

/**
 * The maps folder if this world has one, or null.
 *
 * READ-ONLY, and separate from `ensure` for the reason chronicle-journals.js gives: a player
 * opening a map must never conjure a folder just by asking. `Folder.canUserCreate` is role-gated
 * on its own, so for most of the table the create would fail anyway, noisily, in the middle of
 * something else.
 */
export function findRelationshipMapFolder() {
	return (game.folders?.contents ?? [])
		.find(f => f.type === "JournalEntry" && f.name === RELMAP_FOLDER_NAME) ?? null;
}

/**
 * Find or create the maps folder.
 *
 * Returns null rather than throwing when this user may not create folders, so the caller can file
 * the map at the root instead. A map in the wrong place is a tidiness problem; a thrown error in
 * the middle of "add a map" is a broken button.
 */
export async function ensureRelationshipMapFolder() {
	const existing = findRelationshipMapFolder();
	if (existing) return existing;
	if (!globalThis.Folder?.canUserCreate?.(game.user)) return null;
	return await Folder.create({
		name: RELMAP_FOLDER_NAME, type: "JournalEntry", color: RELMAP_FOLDER_COLOR,
	}) ?? null;
}

/**
 * Every relationship map in this world.
 *
 * Found by the FLAG, not by folder membership. A GM who drags a map into another folder, or renames
 * the folder, or files it beside the front it belongs to, has not stopped it being a map — and a
 * lookup that went by folder would quietly lose it. The folder is filing, the flag is identity.
 */
export function listRelationshipMaps({ sorted = true } = {}) {
	const maps = (game.journal?.contents ?? []).filter(entry => !!entry.getFlag?.(SYSTEM_ID, RELMAP_FLAG));
	// A walk over every board for its data (relmap-faces.js `everyBoard`) has no use for the order.
	return sorted ? maps.sort((a, b) => a.name.localeCompare(b.name)) : maps;
}

/**
 * Is there a map in this world at all?
 *
 * Separate from {@link listRelationshipMaps} because the callers that only want the yes/no are on
 * a render path -- the steading sheet builds its context on every write to the actor, a season
 * turning included -- and the list pays a full walk of the journal plus a `localeCompare` sort to
 * answer a question the first hit settles.
 */
export function hasRelationshipMap() {
	return (game.journal?.contents ?? []).some(entry => !!entry.getFlag?.(SYSTEM_ID, RELMAP_FLAG));
}

/** One map by id, or null when it is not one of ours. */
export function getRelationshipMap(id) {
	const entry = game.journal?.get?.(id) ?? null;
	return entry?.getFlag?.(SYSTEM_ID, RELMAP_FLAG) ? entry : null;
}

/** May this user make a new map? Editing needs only OWNER; creating needs TRUSTED. */
export function canCreateRelationshipMap() {
	// Through globalThis, because these document classes are globals that may simply not be there:
	// this is read while a sheet builds its context, which happens on clients and in suites where
	// the world is only half up, and a bare reference throws a ReferenceError rather than answering
	// no. Nobody can create a map before JournalEntry exists, so absent means false.
	return !!globalThis.JournalEntry?.canUserCreate?.(game.user);
}

/**
 * May this user change THIS map, or THIS board of it? The question every control is gated on.
 *
 * ⚠ TAKES EITHER DOCUMENT, the way `readGraph` does and for a related reason. Asked of the ENTRY it
 * means "may I add and remove BOARDS", which is what the page strip's tools need; asked of a PAGE it
 * means "may I put people on THIS board", which is what everything on the board itself needs. They
 * are not the same question now that a board carries its own ownership, and the server answers the
 * second one: an update to a page is checked against the PAGE. A shown board inherits the map's
 * ownership, so on the ordinary map the two agree and every player who can see a board can edit it.
 * They part company the moment a GM reaches for core's own ownership dialog on a page, and a window
 * that asked only the entry would then offer a player every tool over a board whose every write the
 * server refuses.
 */
export function canEditRelationshipMap(doc) {
	return !!doc?.isOwner;
}

/**
 * Make a new map, owned by everybody, with its first page already on it.
 *
 * ONE create call carrying all five things: the mark that makes it a map, its first board, the
 * ownership that lets the table edit it, the sheet class that makes the sidebar row open the board,
 * and the folder. Written together because a map that arrives without any one of them is subtly
 * broken in a way nobody notices until a player tries to move a portrait — and a map that arrives
 * with no page at all is a board the FIRST person to open it has to conjure, which for a plain
 * player watching a GM's screen share is a window that sits blank until somebody else clicks.
 */
export async function createRelationshipMap(name) {
	if (!canCreateRelationshipMap()) return null;
	const folder = await ensureRelationshipMapFolder();
	const title = name || RELMAP_FOLDER_NAME;
	return await globalThis.JournalEntry.create({
		name: title,
		folder: folder?.id ?? null,
		ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
		pages: [mapPageData(title, emptyGraph(), 0)],
		flags: {
			core: { sheetClass: RELMAP_SHEET_CLASS },
			// The MARK, not a graph: on the entry this flag says only "this is a map". See
			// RELMAP_FLAG in relmap-store.js, which is the one place the two meanings are written
			// down together.
			[SYSTEM_ID]: { [RELMAP_FLAG]: { version: RELMAP_VERSION } },
		},
	}) ?? null;
}

/*
 * ⚠ A WHOLE MAP IS NEVER RENAMED OR DELETED FROM HERE, and there is deliberately no call for either.
 * A Stonetop world has ONE map, made during setup (relmap/relmap-make.js), and the table works in
 * its pages, which the strip's own pen and trash name and rub out (`renameMapPage`,
 * `deleteMapPage`). The title-bar buttons that once did it for the whole map were taken out at the
 * user's request, because a second map is not something this system offers.
 */

/** The longest a map's name is kept, as its Scene's name is made from it (scene/scene-board.js). */
export const RELMAP_MAP_NAME_MAX = 60;

/** A map's name, made safe to name a Scene with: trimmed, shortened, and never blank, since core's
 * `name` field refuses an empty one outright and would throw rather than answer. */
export function relationshipMapName(raw) {
	const want = clipText(String(raw ?? "").trim(), RELMAP_MAP_NAME_MAX).trim();
	return want || localize("stonetop.relmap.untitled");
}

// ── The pages a map is made of ──────────────────────────────────────────────────────────────────

/**
 * The longest a page may be named.
 *
 * Core would take very much more — `name` is a plain StringField — but the strip these are drawn
 * in is one row of tabs across the top of a board, and one page called after a paragraph pushes
 * every other page off the end of it. Trimmed on the way in rather than refused, exactly as a
 * link's caption is: silently losing the tail of a name is kinder than rejecting the save.
 */
export const RELMAP_PAGE_NAME_MAX = 40;

/**
 * The gap left between one page's `sort` and the next.
 *
 * Core's own spacing for sortable documents, and the reason to leave a gap at all is that a page
 * dropped between two others wants a number to land on without renumbering the strip.
 */
const PAGE_SORT_STEP = 100000;

/** Is this page one of ours, rather than a prose page somebody filed on the same entry? */
export function isMapPage(page) {
	return !!page?.getFlag?.(SYSTEM_ID, RELMAP_FLAG);
}

/**
 * A map's boards, in the order the strip draws them.
 *
 * BY THE FLAG, for the reason `listRelationshipMaps` goes by the flag: a GM is perfectly entitled
 * to file a page of ordinary prose on a map — notes about the village, a scrap of read-aloud — and
 * a strip that drew a tab for it would offer a board that is not one. What makes a page a board is
 * carrying a graph.
 *
 * SORTED BY `sort` AND THEN BY NAME. The tie-break is not decoration: `sort` is only unique because
 * this file keeps it so, and two pages created in the same second by two people at opposite ends of
 * the table can land on the same number. Object order would then differ per client, and the two
 * readers would be looking at strips in different orders while talking to each other about "the
 * third tab".
 */
export function listMapPages(entry) {
	return (entry?.pages?.contents ?? [])
		.filter(isMapPage)
		.sort((a, b) => ((Number(a.sort) || 0) - (Number(b.sort) || 0))
			|| String(a.name ?? "").localeCompare(String(b.name ?? "")));
}

// ── Which boards the players may look at ────────────────────────────────────────────────────────
//
// A board is hidden or shown one page at a time, and it is CORE'S OWN OWNERSHIP that says which,
// rather than a flag of ours. A flag would have been a line shorter and wrong in three ways: the
// server enforces ownership and refuses a hidden board's write outright, where a flag only asks our
// own window nicely; core's journal sheet, its search and its content links all already read
// ownership, so a page our board called hidden would still turn up in the sidebar under a flag; and
// a GM who reaches for the ownership dialog on a page is entitled to have it mean what it says.
//
// HIDDEN IS `default: NONE`, AND SHOWN IS `default: INHERIT`. Shown is not OBSERVER: the map entry
// is owned by everybody at the table (see `createRelationshipMap`), and a board that inherits that
// is a board the players may EDIT, which is most of the point of a map they share. A flat OBSERVER
// would have quietly turned every board the GM revealed read-only.
//
// ⚠ THE MAKER KEEPS THEIR OWN BOARD, and it costs us nothing to arrange: core's server writes
// `ownership[creator] = OWNER` into every document as it is created, whatever the default beside it
// says. So a player pressing "+" on a map they may edit gets a board they can still see, hidden
// from the rest of the table until the GM shows it. Without that, a new page would vanish the
// instant it was made, which is the shape this defaulting would otherwise have taken for everybody
// but the GM.
//
// ⚠ AND IT IS UI-LEVEL HIDING, stated honestly here rather than discovered later. Foundry ships
// every world JournalEntry to every client in full, pages and all, and gates only what is DRAWN, so
// a determined player at a console can read a hidden board. That is true of every hidden thing in
// Foundry and is not something a system can fix from this side. It is a screen, not a vault.

/** Core's ownership numbers, with the literals behind them. Read through a function rather than
 * held at module scope because this module is loaded by suites where `CONST` is not up yet, and a
 * bare reference there throws a ReferenceError rather than answering. */
export function ownershipLevels() {
	return globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS
		?? { INHERIT: -1, NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };
}

/**
 * Is this board hidden from the players?
 *
 * ⚠ READ OFF THE RECORDED OWNERSHIP AND NOT THROUGH `testUserPermission`, because the only reader
 * ever asked this is a GM, and a GM tests as OWNER over everything in the world. Asked the
 * permission question instead, the eye would report every board visible and the GM would have no
 * way at all to tell which ones the table can actually see.
 */
export function isMapPageHidden(page) {
	const levels = ownershipLevels();
	return (page?.ownership?.default ?? levels.INHERIT) === levels.NONE;
}

/**
 * May THIS reader look at this board?
 *
 * Fails open for a document that cannot answer: a map still on version 1 is the ENTRY itself, whose
 * own ownership has already been tested by everything that got this far.
 */
export function canSeeMapPage(page, user = undefined) {
	return page?.testUserPermission?.(user ?? game?.user, "OBSERVER") ?? true;
}

/**
 * The boards this reader may look at, in strip order.
 *
 * ⚠ THIS AND `listMapPages` ARE NOT INTERCHANGEABLE, and the split is the load-bearing part of the
 * whole feature. Everything a reader SEES goes through this one; everything the document layer
 * REASONS about goes through the raw one. `ensureFirstMapPage` asking this would find no pages on a
 * map whose every board is hidden, helpfully make a fresh one, and sweep the entry's flags on the
 * way past.
 */
export function listVisibleMapPages(entry) {
	return listMapPages(entry).filter(page => canSeeMapPage(page));
}

/** May this user hide and show boards? Only a GM. Core's own sanitizer refuses an `ownership`
 * change from anybody else outright, so the button offered to a player would be a button that
 * throws on the server; and it is the right rule on its own terms besides. */
export function canHideMapPages() {
	return !!game?.user?.isGM;
}

/**
 * Hide this board from the players, or show it to them.
 *
 * Writes nothing when the board is already the way it is being asked for, so a GM pressing the eye
 * twice does not broadcast the same state to the whole table twice over.
 *
 * ⚠ THE OBJECT AND NOT A DOTTED KEY. `ownership` is an ObjectField, whose update merges rather than
 * replaces, so this changes `default` and leaves every per-user grant beside it standing. Which
 * matters most for the grant core wrote itself: the player who made the board keeps it.
 */
export async function setMapPageHidden(page, hidden) {
	if (!page || !canHideMapPages()) return false;
	if (isMapPageHidden(page) === !!hidden) return false;
	const levels = ownershipLevels();
	await page.update({ ownership: { default: hidden ? levels.NONE : levels.INHERIT } });
	return true;
}

/** One page of a map by id, or null when it is not a board of this map, or not one this reader may
 * look at. Never falls back to another page: a caller asking for a named page and being handed a
 * different one silently is how a write meant for one board lands on another. */
export function getMapPage(entry, pageId) {
	return listVisibleMapPages(entry).find(page => page.id === pageId) ?? null;
}

/**
 * WHAT A READER IS STANDING ON IN ONE COLLECTION, and the one place its four shapes are told apart.
 *
 * `{ pages, page, doc, kind }`: the maps this reader may look at, the one they are on, the document
 * that board is read from and written to, and which shape this is --
 *
 *  • "page": an ordinary map. `doc` is its page.
 *  • "legacy": a map still on version 1, whose whole board is the entry's own flag and is perfectly
 *    readable and editable. `doc` is the ENTRY, and the flag is the same shape there, so the legacy
 *    board needs no second code path anywhere.
 *  • "unshared": the collection has maps and none of them is this reader's to see. `doc` is null.
 *  • "none": the collection has no maps in it at all. `doc` is null.
 *
 * Falls back to the first page when the id names nothing, which is the honest answer to a page
 * being deleted at the far end of the table while this reader was looking at it.
 *
 * ⚠ AND ONLY EVER TO A BOARD THIS READER MAY LOOK AT. It is the reader's handle, so it walks the
 * visible strip: a player whose GM has just hidden the board under them falls through to the next
 * one they can see, exactly as they would if it had been deleted, rather than to a board that is
 * not theirs to read.
 *
 * ⚠ NULL WHERE THERE IS NO BOARD, AND NEVER THE ENTRY. On anything but a version 1 map the entry's
 * flag is only the mark that says it is a collection, and carries the party's and the village's own
 * marks beside it. A board resolving to it is a board every write in the window lands on: a portrait
 * nudged a moment before the last map was rubbed out, or before the GM hid the only map a player could
 * see, was written into that flag, `hasLegacyBoard` turned true, and the next open carried a nameless
 * face onto a fresh page every player could see. With nothing to resolve to, a write has nowhere to go.
 *
 * ONE WALK OF THE STRIP. This is what every read and every write in the window goes through, so it
 * is asked several times per render and again on every repaint; the entry's own flag is only read
 * for a reader with no page at all.
 */
export function resolveMapBoard(entry, pageId = null) {
	if (!entry) return { pages: [], page: null, doc: null, kind: "none" };
	const all = listMapPages(entry);
	const pages = all.filter(page => canSeeMapPage(page));
	const page = pages.find(one => one.id === pageId) ?? pages[0] ?? null;
	if (page) return { pages, page, doc: page, kind: "page" };
	if (all.length) return { pages, page: null, doc: null, kind: "unshared" };
	if (hasLegacyBoard(entry)) return { pages, page: null, doc: entry, kind: "legacy" };
	return { pages, page: null, doc: null, kind: "none" };
}

/** The document whose flag holds the board in front of the reader, or null where there is none. See
 * `resolveMapBoard`, which is the rule; this is the one answer out of it most callers want. */
export function mapBoardDoc(entry, pageId = null) {
	return resolveMapBoard(entry, pageId).doc;
}

/**
 * Does this map still carry its board ON THE ENTRY, from before boards were pages?
 *
 * The one way to tell a version 1 map, whose whole board is the entry's own flag and is perfectly
 * readable and editable, from a collection whose maps have all been rubbed out. Neither has a page;
 * only the first has anything on the entry to draw on or to carry onto a page (`ensureFirstMapPage`),
 * and only the first resolves to a board (`resolveMapBoard`). A converted or newly made collection
 * carries the mark and its `partyBoard`/`villageBoard`/`arranged` answers, and never `nodes` or `edges`.
 */
export function hasLegacyBoard(entry) {
	const flag = entry?.getFlag?.(SYSTEM_ID, RELMAP_FLAG);
	return !!flag && typeof flag === "object" && (flag.nodes != null || flag.edges != null);
}

/** A page's name, made safe to store: trimmed, shortened, and never blank — core's `name` field
 * refuses a blank one outright, so a caller handing us an empty string would throw rather than
 * being told no. */
export function mapPageName(raw) {
	const want = clipText(String(raw ?? "").trim(), RELMAP_PAGE_NAME_MAX).trim();
	return want || localize("stonetop.relmap.pages.untitled");
}

/** What one page is created from. `text` because a page must be SOME core type and this is the
 * only one that needs nothing else to be valid; nobody ever renders it as prose, since the entry's
 * sheet class bounces every click straight to the board (journal/RelationshipMapEntrySheet.js).
 *
 * `marks` IS TAKEN HERE rather than merged by the caller, and that is not tidiness. A caller that
 * spells its own `flags` out overwrites this whole object, so it has to restate the graph as well
 * as its mark -- and `createPartyPage`, which did, was building the seeded graph twice over with
 * only the second copy surviving. One place builds the scope's object; a caller says what to put
 * beside the board in it.
 *
 * ⚠ A NEW BOARD IS BORN HIDDEN FROM THE PLAYERS, and this is the one place that is decided. What a
 * board is FOR is a picture the GM is still working out: who the party has not met yet, who is
 * lying to whom, which of the villagers answers to something under the hill. A board that arrived
 * shared would show all of that the moment it had a single face on it, which is the wrong way round
 * for the one control this feature adds. So every board starts as the GM's own and is shown with
 * the eye when it is ready. See the ownership section above, including why the maker keeps theirs.
 *
 * `shown: true` is for the one board that is not new: the version 1 conversion, which is moving a
 * board the table could already see and must not take it away from them. */
function mapPageData(name, graph, sort, marks = {}, { shown = false } = {}) {
	const levels = ownershipLevels();
	// ⚠ THE MAKER'S OWN GRANT IS WRITTEN HERE and not left to the server. Core's `_preCreate` adds
	// `ownership[creator] = OWNER` to a document it is handed on its own, which covers the "+" on an
	// open map; it does NOT reach a page created INSIDE its parent's create, which is how a map's
	// first board arrives (`createRelationshipMap`). Left to core, a trusted player making a map
	// would be handed one whose only board they cannot see. Spelt for every page rather than only
	// that one, so the two creation paths land on the same document. Core's sanitizer allows a
	// non-GM to set their OWN key at creation time, and only their own.
	const mine = game?.user?.id;
	return {
		name: mapPageName(name),
		type: "text",
		sort,
		ownership: {
			default: shown ? levels.INHERIT : levels.NONE,
			...(mine ? { [mine]: levels.OWNER } : {}),
		},
		// Without what a read derives (the chip rows), which a carried normalized board still holds.
		flags: { [SYSTEM_ID]: { [RELMAP_FLAG]: storableGraph(graph), ...marks } },
	};
}

/**
 * Give a map its first page if it has none, moving whatever the entry was carrying onto it.
 *
 * THIS IS THE WHOLE OF THE VERSION 1 STORY, and it is deliberately not a world migration. A map is
 * converted the first time somebody who may edit it opens it, one map at a time, as an ordinary
 * write anybody at the table is allowed to make — so a world with forty maps pays for the two its
 * table actually uses, and a GM who never opens the rest never has them rewritten underneath them.
 *
 * IN THIS ORDER, and it matters: the page is created FIRST and the entry is stripped only once it
 * exists. The other way round, a create that failed — a lost connection, a permission lowered
 * between the two calls — would have already thrown the graph away.
 *
 * THE MARK STAYS. `listRelationshipMaps` finds every map in the world by the entry's flag being
 * truthy, so the version is written in the same update that removes the graph; an entry left with
 * an empty object, or with no flag at all, would stop being a map the moment it became one with
 * pages.
 *
 * Returns null, and writes nothing, for a reader who may not edit. They see the entry's own graph
 * instead (`mapBoardDoc` falls back to it), read-only, which is exactly what they had before.
 *
 * ONE KNOWN RACE, and it is left alone deliberately: two people opening the same version 1 map
 * within the same round trip both find no pages and both make one, so the board arrives duplicated
 * across two tabs. It costs one delete to put right, it can only happen to a map made before pages
 * existed, and it can only happen ONCE to any given map. The cure — a deterministic page id so the
 * second create is refused by the server — would leave the losing client rendering a board it
 * cannot see yet, which is a worse thing to be wrong about than a spare tab.
 */
export async function ensureFirstMapPage(entry) {
	if (!entry) return null;
	const already = listMapPages(entry);
	if (already.length) return already[0];
	if (!canEditRelationshipMap(entry)) return null;
	// ⚠ A COLLECTION WITH NO MAPS IN IT IS LEFT THAT WAY. The last map may be rubbed out
	// (`deleteMapPage`), and a collection that grew a fresh empty one on the next open would be a
	// map nobody could be rid of. Only a version 1 map has a board to carry onto a page. This is
	// also what keeps the village's adoption (`syncVillagePage`) from conjuring one.
	if (!hasLegacyBoard(entry)) return null;

	const carried = normalizeGraph(entry.getFlag?.(SYSTEM_ID, RELMAP_FLAG));
	// ⚠ SHOWN, AND THE ONLY BOARD IN THE SYSTEM THAT IS MADE THAT WAY. Every new board starts hidden
	// (see `mapPageData`), but this one is not new: it is the board the whole table has been looking
	// at since before pages existed, being carried onto a page underneath them. Made hidden it would
	// read as the conversion having stolen the map, and for whoever happened to open it first rather
	// than as anybody's decision.
	const made = await entry.createEmbeddedDocuments?.("JournalEntryPage", [
		mapPageData(entry.name, carried, 0, {}, { shown: true }),
	]);
	const page = made?.[0] ?? null;
	if (!page) return null;

	// ⚠ A SCENE PUT ON THE MAP BEFORE THIS names the map and no page, and from here on would find its
	// board as "the first page" (scene-board.js `convertedPageOf`), which a page added in front later
	// would take over. Pointed at this page now, while it is certainly the board, where this reader
	// may change Scenes; the GM catches up the rest. Never in the way of the conversion.
	await pinScenesToPage(entry, page).catch(() => 0);

	// The graph is on the page now, so the copy on the entry is a second truth waiting to be read
	// by something that has not heard about pages. Dropped through `deletionEntry`, because a
	// nested key inside an object-typed flag is removed differently on the two live cores and the
	// v13 spelling is silently ignored on v14 (utils/foundry-compat.js).
	await entry.update(Object.fromEntries([
		[relmapPath("version"), RELMAP_VERSION],
		deletionEntry(relmapPath("nodes")),
		deletionEntry(relmapPath("edges")),
		deletionEntry(relmapPath("shape")),
	]));
	return page;
}

/** The open-time pass running for each map on this client, by the map's id. See `seedMap`. */
const SEEDING = new Map();

/**
 * Run a map's open-time pass (its first page, the party's board, the village, the tidy) ONCE AT A
 * TIME PER MAP ON THIS CLIENT, NOT PER WINDOW.
 *
 * ⚠ THE STEADING SHEET'S MAP TAB IS A SECOND WINDOW ONTO THE SAME MAP, and a GM whose saved layout
 * reopens both at load ran two passes over the same unchanged board side by side, each seating the
 * party under fresh ids: everybody twice. So a pass already running for this map is handed back to
 * the second caller to wait on instead of starting another. One that has FINISHED is forgotten,
 * because it has written: a later window runs its own, which finds the people there and adds nobody.
 *
 * The pass itself is the caller's, since it reads the party and the steading through the window that
 * asks; what is kept here is only which map has one under way.
 *
 * @param {string} entryId  the map's id.
 * @param {Function} pass  `() => Promise`, started at once when no pass is running for this map.
 * @returns {Promise}  the pass under way for this map, this caller's or the one already running.
 */
export function seedMap(entryId, pass) {
	const key = String(entryId ?? "");
	const running = SEEDING.get(key);
	if (running) return running;
	let started;
	// A pass that throws before its first await is a failed pass like any other, not a throw out of
	// here that leaves the map marked as seeding for ever.
	try { started = Promise.resolve(pass()); } catch (err) { started = Promise.reject(err); }
	const seeding = started.finally(() => { if (SEEDING.get(key) === seeding) SEEDING.delete(key); });
	SEEDING.set(key, seeding);
	return seeding;
}

/**
 * Add a board to a map.
 *
 * Gated on OWNER and nothing else — which is the point of pages being documents. A player who
 * cannot make a new MAP can make as many boards on this one as the table needs.
 *
 * Sorted AFTER the last page rather than at the end of nothing: a new page belongs on the end of
 * the strip, where the reader pressed the button, and a sort of 0 would put it at the front.
 */
export async function createMapPage(entry, name) {
	if (!canEditRelationshipMap(entry)) return null;
	// ⚠ THE FIRST BOARD BEFORE THE SECOND. A map still on version 1 has its whole board on the
	// ENTRY and no page at all, and adding a second board to it would leave `mapBoardDoc` resolving
	// to the new EMPTY page — the map would look as though pressing "New page" had swept everybody
	// off it. The window converts on open, but that can have failed (it swallows its error on
	// purpose, so a map with no page still opens readable), and this is the one call where a
	// failure downstream is destructive rather than untidy.
	await ensureFirstMapPage(entry);
	const pages = listMapPages(entry);
	const last = pages[pages.length - 1];
	const sort = (Number(last?.sort) || 0) + PAGE_SORT_STEP;
	const made = await entry.createEmbeddedDocuments?.("JournalEntryPage", [
		mapPageData(name, emptyGraph(), sort),
	]);
	return made?.[0] ?? null;
}

/** Rename one board. Nothing is written for a name that came back the same, so a reader who opens
 * the rename box and presses save without typing does not broadcast a change to the whole table. */
export async function renameMapPage(page, name) {
	if (!page) return false;
	const want = mapPageName(name);
	if (want === page.name) return false;
	await page.update({ name: want });
	return true;
}

/**
 * Rub out one board, and everything on it.
 *
 * THE LAST ONE TOO (user, 2026-09-13: "you should be able to delete the last map, but not the
 * collection itself"). Only the page goes; the entry stays, as a collection with no maps in it.
 * No blank map refills it on the next open, because `ensureFirstMapPage` only carries a version 1
 * board. The system's own boards keep their own rules: The Party still arrives the first time there
 * is a party, on a collection that has never had one, and a deleted party or village board stays
 * deleted by its mark on the entry. The caller confirms with the reader; this is the ownership rail
 * underneath that, because the confirm dialog is UI and this is the rule.
 */
export async function deleteMapPage(page) {
	const entry = page?.parent ?? null;
	if (!entry || !canEditRelationshipMap(entry)) return false;
	await entry.deleteEmbeddedDocuments?.("JournalEntryPage", [page.id]);
	return true;
}

// ── Putting the strip in an order ───────────────────────────────────────────────────────────────
//
// WHAT ORDER THE BOARDS ARE IN IS THE TABLE'S, and it is stored where every other thing about a
// board is: on the document, as core's own `sort`. Not per reader. Two people talking to each other
// about "the third tab" have to be looking at the same third tab, which is the same reason
// `listMapPages` breaks a tie on the name rather than leaving object order to decide it.
//
// ⚠ AND IT IS AN EDIT LIKE ANY OTHER, gated on OWNER and not on being the GM. A player who can add,
// rename and delete the boards of a map (see the ownership section at the top of this file) can put
// them in an order too; a strip only the GM could arrange would be the one page tool that stopped
// working for the table the rest of them were built for.

/**
 * The mark on the ENTRY that says this strip has been put in an order by hand.
 *
 * ⚠ IT EXISTS TO STOP THE PARTY BOARD BEING DRAGGED BACK TO THE FRONT. `liftPartyPage` puts that
 * one first on every open, which was safe for exactly as long as nothing could order the strip;
 * once a reader can drag a tab, an unconditional lift is an arrangement undone by the next person
 * to open the map, silently and for everybody. So the first hand-made order writes this, and the
 * lift stands down from then on. It is written for a map the moment its strip is arranged and never
 * cleared: what it records is that the table has an opinion, and dragging the party board back to
 * the front by hand does not make that untrue.
 */
export const RELMAP_ARRANGED_MARK = "pagesArranged";

/** Has this map's strip been put in an order by hand? Read off the ENTRY, so it survives any one
 * page being deleted. */
export function mapPagesArranged(entry) {
	return !!entry?.getFlag?.(SYSTEM_ID, RELMAP_FLAG)?.[RELMAP_ARRANGED_MARK];
}

/**
 * WHERE ONE BOARD LANDS when it is dropped somewhere else on the strip, as `sort` numbers.
 *
 * Pure, and separate from the write, because the arithmetic is the half that can be got wrong and
 * the half a test can hold still.
 *
 * ONE PAGE MOVES AND THE REST ARE LEFT ALONE, which is what the gap between two sorts is for
 * (`PAGE_SORT_STEP`): a board dropped between two others takes the number halfway between them and
 * nothing else on the strip is rewritten. Only when that halfway point has run out of room, which
 * takes seventeen drops into the same gap, is the whole strip renumbered by the step. The other
 * spelling, renumbering every time, is a write per board on every drop, broadcast to every client
 * at the table, for a change that moved one tab.
 *
 * ⚠ THE PAGES HANDED IN ARE THE ONES THE READER CAN SEE, never `listMapPages`. A player cannot
 * write a board the GM has kept back, so a plan that renumbered one would be a drop that half
 * failed. It does mean a hidden board keeps its old number and can end up between two boards a
 * player has just put next to each other, which the GM sees and the player never does; that is the
 * honest cost of boards the two of them are looking at different sets of.
 *
 * @param {Array<JournalEntryPage>} pages  the strip as it stands, in the order it is drawn.
 * @param {string} movedId  the board being dropped.
 * @param {string|null} beforeId  the board it is dropped in FRONT of, or null for the far end.
 * @returns {Array<{page, sort}>}  what to write. Empty when nothing would move.
 */
export function planPageMove(pages, movedId, beforeId = null) {
	const strip = (pages ?? []).filter(page => page?.id);
	const moved = strip.find(page => page.id === movedId);
	if (!moved || movedId === beforeId) return [];
	// Through the system's two reorder primitives, including moveWithin's no-op contract, rather
	// than a third hand-written splice: the destination is computed against a list the board has
	// already been taken OUT of (aiming at the original would land every forward drop one place
	// short), and moveWithin then does the removal itself from the original index.
	const from = strip.findIndex(page => page.id === movedId);
	const without = strip.filter((_, i) => i !== from);
	const index = insertionIndexIn(without, beforeId, without.length);
	// Dropped back where it already was: the two ends of the tab it came from both name it.
	const order = moveWithin(strip, from, index);
	if (!order) return [];

	const sortOf = page => (Number(page?.sort) || 0);
	const before = index > 0 ? sortOf(order[index - 1]) : null;
	const after = index < order.length - 1 ? sortOf(order[index + 1]) : null;
	if (before === null && after === null) return [{ page: moved, sort: 0 }];
	if (before === null) return [{ page: moved, sort: after - PAGE_SORT_STEP }];
	if (after === null) return [{ page: moved, sort: before + PAGE_SORT_STEP }];
	// A gap of two or more has a whole number strictly inside it. A gap of one, of none, or of a
	// pair that only sorted in that order because their names broke the tie, has not.
	if (after - before >= 2) return [{ page: moved, sort: Math.floor((before + after) / 2) }];
	return order
		.map((page, i) => ({ page, sort: i * PAGE_SORT_STEP }))
		.filter(row => sortOf(row.page) !== row.sort);
}

/**
 * Put one board somewhere else on the strip.
 *
 * ONE WRITE FOR THE WHOLE MOVE, through the parent rather than page by page: a renumbered strip
 * arriving as eight separate updates is eight repaints at the far end of the table, with the order
 * visibly wrong in between. `updateEmbeddedDocuments` is one round trip and one broadcast.
 *
 * THE MARK IS WRITTEN AFTER THE MOVE LANDS, the same order `ensureFirstMapPage` keeps: a map marked
 * as arranged by a move that then failed would have lost its party lift for nothing.
 *
 * @returns {Promise<boolean>} whether anything moved.
 */
export async function moveMapPage(entry, movedId, beforeId = null) {
	if (!entry || !canEditRelationshipMap(entry)) return false;
	const rows = planPageMove(listVisibleMapPages(entry), movedId, beforeId);
	if (!rows.length) return false;
	await entry.updateEmbeddedDocuments?.("JournalEntryPage",
		rows.map(row => ({ _id: row.page.id, sort: row.sort })));
	if (!mapPagesArranged(entry)) {
		await entry.update({ [relmapPath(RELMAP_ARRANGED_MARK)]: true });
	}
	return true;
}

/**
 * A board's graph, normalized. Never trusts what it reads: see `normalizeGraph`.
 *
 * TAKES EITHER DOCUMENT, and that is not laziness. On a converted map it is handed a page; on one
 * still on version 1 it is handed the entry, and the flag it reads is the same shape either way.
 * One reader for both is what keeps the legacy map a board somebody can still look at rather than
 * a special case threaded through the window.
 */
export function readGraph(doc) {
	return normalizeGraph(doc?.getFlag?.(SYSTEM_ID, RELMAP_FLAG));
}

/**
 * Only the chips a board defines, for a look across every board that needs nothing else: `readGraph`
 * would lay out every person on it too. Normalized by the same reader (a graph of nothing but chips).
 */
export function readChips(doc) {
	const chips = doc?.getFlag?.(SYSTEM_ID, RELMAP_FLAG)?.chips;
	return chips && typeof chips === "object" ? normalizeGraph({ chips }).chips : {};
}

/**
 * Whether anybody stored on this board stands for `uuid`, read off the flag without normalizing it: the
 * cheap first look before a change to one actor reads a whole board. A person `readGraph` would drop
 * still counts, which only means that board is read and found to need nothing.
 */
export function boardCarries(doc, uuid) {
	const nodes = doc?.getFlag?.(SYSTEM_ID, RELMAP_FLAG)?.nodes;
	if (!uuid || !nodes || typeof nodes !== "object") return false;
	return Object.values(nodes).some(node => node && typeof node === "object" && String(node.uuid ?? "") === uuid);
}

/**
 * Apply one patch built by relmap-store.js.
 *
 * Everything funnels through here so the failure has one voice. A write can fail for a reason the
 * reader can act on (their ownership was lowered while the window was open) and for reasons they
 * cannot, and either way the board they are looking at is now out of step with the world — so the
 * caller is told, rather than left believing the drag landed.
 */
export async function applyPatch(doc, patch) {
	if (!doc || !patch || !Object.keys(patch).length) return false;
	await doc.update(patch);
	return true;
}


/**
 * EVERY BOARD THIS SYSTEM SEATS FOR ITSELF, by the page flag that marks one: role -> flag.
 *
 * ⚠ ONE LIST, because `homeBoard` below has to be able to say "carries no board flag of ITS OWN"
 * and mean it. Spelled there as a hand-written conjunction of the two flags that happen to exist
 * today, that function keeps its stated guarantee only by somebody remembering to add a clause --
 * and the cost of the miss is the whole of Stonetop seated onto a board meant to hold six people.
 * A third board that seats itself should be a row here and nothing else.
 */
const RELMAP_SELF_SEATING = Object.freeze({
	party: RELMAP_PARTY_FLAG,
	village: RELMAP_VILLAGE_FLAG,
});

/**
 * WHICH KIND OF BOARD one page is: "party", "village", or "" for a map's own board.
 *
 * ⚠ ASKED OF THE PAGE, which is both truer and very much cheaper than looking the board up on the
 * entry. The window used to ask `getPartyPage(entry)?.id === page.id` and then the same of the
 * village — walking, filtering and re-sorting the whole strip twice over on every render and every
 * repaint, and a repaint arrives whenever anybody at the table nudges a portrait — to learn
 * something the page was carrying all along.
 *
 * Never of its NAME, for the reason `getPartyPage` gives: a board is renameable like any other, and
 * a table that calls it "Us" must not thereby lose its tools.
 */
export function mapBoardRole(page) {
	return Object.entries(RELMAP_SELF_SEATING)
		.find(([, flag]) => page?.getFlag?.(SYSTEM_ID, flag))?.[0] ?? "";
}


// ── The party's own board ───────────────────────────────────────────────────────────────────────

/** This map's party board, or null. Found by the flag and never by the name, because the page is
 * renameable like any other and a table that calls it "Us" must not get a second one. */
export function getPartyPage(entry) {
	return listMapPages(entry).find(page => page.getFlag?.(SYSTEM_ID, RELMAP_PARTY_FLAG)) ?? null;
}

/** Has this map ever been given a party board? Read off the ENTRY, so the answer survives the page
 * being deleted -- which is what makes deleting it stick. */
export function hadPartyPage(entry) {
	return !!entry?.getFlag?.(SYSTEM_ID, RELMAP_FLAG)?.[RELMAP_PARTY_MARK];
}

/**
 * Give this map its party board, or bring the one it has up to date.
 *
 * WHAT IT IS FOR, in the user's own words: "I don't want to have to manually add the party members.
 * I want them to automatically be on their own sheet named The Party." So the board makes itself,
 * seats the party on a ring, and draws an arrow for every introduction answer that names another of
 * them (relmap/relmap-party.js does the working out, and relmap/relmap-intros.js reads the
 * Chronicle).
 *
 * ⚠ IT ONLY EVER ADDS, and never on a board that has been deleted. A page that came back on the
 * next open is a page nobody can be rid of; a page that re-seated itself would throw away the
 * arrangement the table built, which is the only reason it is a page rather than a computed view.
 * See relmap/relmap-party.js, which states all three rules at length.
 *
 * RUN ON OPEN, BY WHOEVER OPENS IT, and gated on OWNER like every other write here. It writes
 * nothing at all when there is nothing new, which is nearly every open: `applyPatch` refuses an
 * empty patch, so the ordinary case costs one read of the flag.
 *
 * THE FIRST PAGE FIRST, for the reason `createMapPage` gives: a map still on version 1 keeps its
 * whole board on the ENTRY, and adding a page to it before converting would leave `mapBoardDoc`
 * resolving to the new one and the map would look as though it had been swept clean.
 *
 * @param {JournalEntry} entry
 * @param {Array<{id, uuid, name, img}>} pcs  the party, from the caller's own reader.
 * @param {Map} regards  from `introRegards`.
 * @returns {Promise<{page, addedPeople, addedLines}|null>}  null when nothing was ADDED — which
 *          includes the pass that only adopts a board's existing lines. That pass does write; what
 *          it has is nothing to say. See `adoptBareLines`.
 */
export async function syncPartyPage(entry, pcs = [], regards = new Map()) {
	if (!entry || !canEditRelationshipMap(entry)) return null;
	const party = (pcs ?? []).filter(pc => pc?.uuid);
	const page = getPartyPage(entry);

	// Nobody to put on it. A world where no character has been made yet gets no empty tab; it gets
	// one the first time somebody opens the map after there IS a party.
	if (!page && (!party.length || hadPartyPage(entry))) return null;
	if (!page) return createPartyPage(entry, party, regards);

	// Where it belongs on the strip, before anything is added to what is on it. Its own write and
	// not part of the top-up below: a map whose board is complete still wants its tab in front, and
	// this is the one thing here that has something to do on a map where nothing has changed.
	await liftPartyPage(entry, page);

	const graph = readGraph(page);
	const plan = partyBoardPlan(graph, party, regards);
	// ONE WRITE for the whole top-up, as leaf paths so it merges with somebody else's concurrent
	// drag rather than replacing the `nodes` object out from under it. A dead newcomer arrives
	// wearing the Dead chip, in the same write (relmap-dead.js `seatPatch`).
	const patch = { ...seatPatch(graph, plan.nodes), ...addEdgesPatch(plan.edges) };
	// The keys onto the lines that had none, in the SAME write: a board whose newcomers landed and
	// whose adoption did not is a board that would be guessed about again on the next open. See
	// `adoptBareLines`.
	for (const [id, origin] of Object.entries(plan.marks)) {
		Object.assign(patch, edgePatch(id, { origin }) ?? {});
	}
	if (!Object.keys(patch).length) return null;
	await applyPatch(page, patch);
	// ⚠ ADOPTION ALONE IS NOT NEWS. Nobody was seated and no line was drawn; what happened is that
	// the board learned which answers its existing lines came from, which is bookkeeping and would
	// otherwise reach the reader as "0 people, 0 lines" on a map they only opened.
	if (!plan.addedPeople && !plan.addedLines) return null;
	return { page, addedPeople: plan.addedPeople, addedLines: plan.addedLines };
}

/**
 * Where the party board sits on the strip: FIRST, in front of every other board.
 *
 * WHY THE FRONT. Every other board is somewhere the table went — a household, a village down the
 * road, who owes whom. This one is who the table IS, and it is the board a map is opened to look
 * at, so it is the tab the eye starts from rather than the one on the end of a strip that scrolls.
 *
 * A whole step in FRONT of the first board rather than a fixed number, so the gap between it and
 * what follows is the same gap every other pair of boards has, and a strip that has already been
 * pushed into negative numbers by this keeps stepping down instead of colliding.
 */
function partySort(pages) {
	const first = pages[0];
	return first ? (Number(first.sort) || 0) - PAGE_SORT_STEP : 0;
}

/**
 * Put the party board back at the front of a strip that has it somewhere else.
 *
 * ⚠ FOR THE MAPS THAT ALREADY HAVE ONE, which is every map made before this was decided: the board
 * used to be created on the END of the strip, so on those maps it sits behind the boards that were
 * made before it. Without this, "the party board is the first tab" would be true of new maps only,
 * and the table that has been using this since the spring would be the one it was never true for.
 *
 * ⚠ IT IS NOT UNDOING AN ARRANGEMENT, which is the rule everything else about this board keeps,
 * and since tabs became draggable that rule needs a guard rather than an observation. It used to
 * read "nothing can order the strip, so there is no order of anybody's to lose"; a reader can now
 * drag the party board to the middle, and a lift that ran anyway would put it back on the next
 * open, on somebody else's client, with nothing on screen to explain it. So the first hand-made
 * order marks the map (`RELMAP_ARRANGED_MARK`) and this stands down for good on that map. What is
 * left is exactly what it was written for: the maps made before the board had a place, whose strips
 * nobody has ever arranged.
 *
 * Writes only when the board is not already first, so the ordinary open costs one comparison.
 */
async function liftPartyPage(entry, page) {
	if (mapPagesArranged(entry)) return false;
	const pages = listMapPages(entry);
	if (!page || pages[0]?.id === page.id) return false;
	await page.update({ sort: partySort(pages) });
	return true;
}

/**
 * The party board, made and seeded in one go, and marked on the entry so it is never made twice.
 *
 * THE MARK IS WRITTEN AFTER THE PAGE EXISTS, and that order is the same one `ensureFirstMapPage`
 * keeps for the same reason: a mark written first, followed by a create that failed, is a map that
 * believes it has a party board and will never make one.
 */
async function createPartyPage(entry, party, regards) {
	await ensureFirstMapPage(entry);
	const plan = partyBoardPlan(emptyGraph(), party, regards);
	const made = await entry.createEmbeddedDocuments?.("JournalEntryPage", [
		mapPageData(
			localize("stonetop.relmap.pages.party"),
			withDeadArrivals({ ...emptyGraph(), nodes: plan.nodes, edges: plan.edges }),
			partySort(listMapPages(entry)),
			// The mark that says WHICH board this is, written in the same create as the board itself.
			{ [RELMAP_PARTY_FLAG]: true },
		),
	]);
	const page = made?.[0] ?? null;
	if (!page) return null;
	await entry.update({ [relmapPath(RELMAP_PARTY_MARK)]: true });
	return { page, addedPeople: plan.addedPeople, addedLines: plan.addedLines };
}


// ── The village's own board ─────────────────────────────────────────────────────────────────────
//
// The other board that fills itself, and the one that does it to a page the map already had. See
// relmap/relmap-village.js for the four rules it keeps, and why the ledger is one of them.

/** This map's village board, or null. By the flag and never by the name, for the reason the party
 * board's lookup gives: the page is renameable, and a table that calls it "Home" must not get a
 * second one. */
export function getVillagePage(entry) {
	return listMapPages(entry).find(page => page.getFlag?.(SYSTEM_ID, RELMAP_VILLAGE_FLAG)) ?? null;
}

/** Has this map ever been given its village? Off the ENTRY, so the answer survives the board being
 * deleted -- which is what makes deleting it stick. */
export function hadVillagePage(entry) {
	return !!entry?.getFlag?.(SYSTEM_ID, RELMAP_FLAG)?.[RELMAP_VILLAGE_MARK];
}

/**
 * The board a map is CREATED with: the first one that is not a board this system makes for itself.
 *
 * ⚠ NOT `listMapPages(entry)[0]`, WHICH IS THE PARTY'S. That board sorts to the front of the strip
 * on purpose, so "the first page" stopped meaning "the map's own board" the day it did — and a
 * village adopted onto the party's board would seat the whole of Stonetop on the one board that is
 * meant to hold six people.
 *
 * Asked as "carries no board flag of its own" rather than "is not the party's", so a third board
 * that seats itself cannot quietly become the one this adopts.
 */
function homeBoard(entry) {
	return listMapPages(entry).find(page => !selfSeating(page)) ?? null;
}

/** Does this page carry any of the marks that say a board seats itself? */
function selfSeating(page) {
	return !!mapBoardRole(page);
}

/** Who this board has been handed before. Absent, or half-written, reads as nobody. */
function villageSeated(page) {
	const seated = page?.getFlag?.(SYSTEM_ID, RELMAP_VILLAGE_FLAG)?.seated;
	return Array.isArray(seated) ? seated : [];
}

/**
 * Seat the steading's residents on this map's village board, or top up the one it has.
 *
 * WHICH BOARD, which is the whole of what is decided here: the one carrying the flag, and failing
 * that -- on a map that has never had one -- THE FIRST BOARD. That is the board every map is
 * created with and is named after the map, so on the map this was asked for it is the "Stonetop"
 * tab, and on any other map it is that map's own home board. Adoption happens once and is written
 * down, so a map cannot acquire a second village board later.
 *
 * ⚠ IT ADOPTS A BOARD THAT MAY ALREADY HAVE PEOPLE ON IT, which is the point of adopting rather
 * than making one: the residents join whoever the table has already put there, nobody is moved and
 * nobody is taken off. What it must never do is argue about somebody removed on purpose, so every
 * resident it has handed over is written down beside the graph and the automatic pass never offers
 * the same person twice. See relmap/relmap-village.js.
 *
 * RUN ON OPEN, BY WHOEVER OPENS IT, and gated on OWNER like every other write here. It writes
 * nothing at all when there is nothing new, which is nearly every open.
 *
 * @param {JournalEntry} entry
 * @param {Array<{uuid, name, img}>} people  the Residents roster, from the caller's own reader.
 * @returns {Promise<{page, addedPeople}|null>}  null when nobody was SEATED — which includes the
 *          pass that only writes the ledger down. That pass does write; what it has is nothing to
 *          say, and said out loud it is a "0 people seated" toast nobody asked for.
 */
export async function syncVillagePage(entry, people = []) {
	if (!entry || !canEditRelationshipMap(entry)) return null;
	const villagers = (people ?? []).filter(person => person?.uuid);
	// A world whose steading lists no residents yet gets no board marked and nothing written. It
	// gets its village the first time the map is opened after there IS one.
	if (!villagers.length) return null;

	const marked = getVillagePage(entry);
	// Deleted deliberately: that is an answer, and it stands.
	if (!marked && hadVillagePage(entry)) return null;
	// THE MAP'S OWN BOARD, converting a version 1 map first for the reason `createMapPage` gives:
	// such a map keeps its whole board on the ENTRY, so there is no page to adopt until it has one.
	// A map whose home board has been deleted outright adopts nothing: every board it has left is
	// one this system made for a purpose of its own.
	const page = marked ?? (listMapPages(entry).length ? homeBoard(entry) : await ensureFirstMapPage(entry));
	if (!page) return null;

	const seated = villageSeated(page);
	const graph = readGraph(page);
	const plan = villageBoardPlan(graph, villagers, { seated });
	// Nothing new to seat AND nothing new to remember. The second half earns its keep on the pass
	// that adopts a board somebody had already filled in by hand: nobody is added, and what has to
	// be written down is that those residents are accounted for.
	if (!plan.addedPeople && plan.seated.length === seated.length) return null;

	// ONE WRITE for the whole thing, as leaf paths so it merges with somebody else's concurrent drag
	// rather than replacing the `nodes` object out from under it. The ledger rides along in the same
	// write, so a board cannot end up holding people it has no record of handing over.
	const patch = {
		[relmapFlagPath(RELMAP_VILLAGE_FLAG, "seated")]: plan.seated,
		// A villager who has died arrives wearing the Dead chip (relmap-dead.js `seatPatch`).
		...seatPatch(graph, plan.nodes),
	};
	await applyPatch(page, patch);
	// THE MARK AFTER THE BOARD, the order `createPartyPage` keeps and for the same reason: a mark
	// written first, followed by a write that failed, is a map that believes it has seated its
	// village and never will.
	if (!hadVillagePage(entry)) await entry.update({ [relmapPath(RELMAP_VILLAGE_MARK)]: true });
	// ⚠ THE LEDGER GROWING ON ITS OWN IS NOT NEWS. That is the pass that adopts a board somebody had
	// already filled in by hand: nobody was seated, and what was written down is that those
	// residents are accounted for. Reported, it reaches the reader as an unprompted "0 people
	// seated" toast on a map they only opened.
	if (!plan.addedPeople) return null;
	return { page, addedPeople: plan.addedPeople };
}
