// When a scene Note is created linked to a `threat`, `hazard` or `site` page (via the
// native JournalEntryPage canvas drop from the steading tab or an open card), stamp
// it with its kind's icon, the page's name as its label, and global visibility so
// a revealed pin ignores fog-of-war. This is the ONE seam over core's page-drop
// behaviour; everything else (linking pageId, placement, click-to-open) is core.
//
// WHICH PICTURE EACH KIND WEARS is not decided here: it is two more columns of the one GM-prep
// kind table, beside everything else that varies by kind. This module is the WRITER, and the
// refit below is the reader that brings old pins up to whatever that table now says.
import { STONETOP_SCOPE } from "../actors/character/StonetopFlags.js";
import { systemAssetVariants } from "../migration/compat.js";
import {
	GM_PREP_PIN_ICON_SUFFIXES, GM_PREP_PIN_TEXT_COLOR, gmPrepPageById, gmPrepPinLook,
} from "../journal/gm-prep-page.js";
import { isPlaceMarkerNote, markerTipLift, noteKind, PIN_LIFTED_OPTION, sameColor } from "../utils/map-pins.js";
import { scopedFlag } from "../book2-art/poster-map-catalog.js";
import { sweepSceneNotes } from "./PlaceOfInterestDrop.js";

// Re-offered from their home in the kind table, because StonetopNoteLabels and this module's
// tests already knew to ask this one for them, and a pin's writer is a fair place to ask.
export {
	SITE_PIN_ICON_SUFFIX, SITE_PIN_PAST_ICON_SUFFIX, THREAT_PIN_ICON_SUFFIX, gmPrepPinLook, gmPrepPinTexture,
} from "../journal/gm-prep-page.js";

/** Resolve the threat, hazard or site page a pending Note links to, or null. */
function _linkedGmPrepPage(data, noteDoc) {
	const entryId = data?.entryId ?? noteDoc?.entryId;
	const pageId = data?.pageId ?? noteDoc?.pageId;
	return gmPrepPageById(entryId, pageId);
}

/**
 * Every spelling of every kind's pin glyph, so a pin placed before a system-id rename is still
 * ours. Derived from the kind table, so a fourth kind's picture is claimed the moment it declares
 * one rather than the moment somebody remembers this list.
 */
const _OUR_PIN_ICONS = GM_PREP_PIN_ICON_SUFFIXES.flatMap(suffix => systemAssetVariants(suffix));

/**
 * Is this note wearing one of our prep glyphs, and not one of the book's own markers? A site wears
 * the book's place marker, so the glyph alone claims Gordin's Delve too; `noteKind` tells them apart.
 */
const _isOurPin = (note) => {
	const src = String(note?.texture?.src ?? "");
	return !!src && _OUR_PIN_ICONS.some(path => src.includes(path)) && noteKind(note) !== "book";
};

/**
 * Bring the GM-prep pins already down on this world's scenes up to the current drawing.
 *
 * WHY IT HAD TO EXIST. A pin is textured once, in the preCreate hook below, and nothing has ever
 * gone back to one. That was survivable while all three kinds wore the same torn note; it stopped
 * being survivable the day a site started wearing its own mound, because every site a GM had
 * already dropped would sit there as a threat's note forever, and the tab and the map would be
 * showing two different pictures of the same prep.
 *
 * WHAT IT CLAIMS. Only a pin that resolves to a GM-prep page AND is still wearing one of OUR
 * glyphs. A GM who has pointed a prep pin at art of their own has made a decision, and this pass
 * runs on every load, so stomping it would mean stomping it forever. Silent once they agree.
 *
 * @param {object} [io] Injected world accessors, for tests.
 * @returns {Promise<number>} How many pins were re-drawn.
 */
export async function refitGmPrepPins({
	scenes = globalThis.game?.scenes ?? [],
	isGM = !!globalThis.game?.user?.isGM,
} = {}) {
	if (!isGM) return 0;
	return sweepSceneNotes(scenes, _isOurPin, note => {
		const page = gmPrepPageById(note.entryId, note.pageId);
		if (!page) return null;
		const want = gmPrepPinLook(page.type);
		// Through `sameColor` rather than `===`, because a live Note's tint is a `Color` and not the
		// string this table declares. See map-pins.js: compared directly, "silent once they agree"
		// becomes "rewrites every prep pin on every load".
		// The kind flag, which `noteKind` reads to tell a site's place marker from the book's: a pin
		// placed before preCreate stamped it lacks it, whatever glyph it wears. Written once, then
		// silent ("backfills the kind flag on a pin that already looks right").
		const update = {};
		// A NEW GLYPH TAKES ITS SIZES WITH IT: the mound was drawn at 80 and the place marker at 70.
		// A pin keeping its glyph keeps whatever size the GM gave it.
		if (String(note.texture?.src ?? "") !== want.texture.src) {
			Object.assign(update, { texture: want.texture, iconSize: want.iconSize, fontSize: want.fontSize });
			// AND A POINTER TAKES ITS LIFT. The mound and the torn note were centred on where the GM put
			// them; the place marker is a teardrop, raised by `markerTipLift` until its point stands on
			// the spot (site-scene-pins.js#siteScenePoint). Swapped in where it was, the point would sit
			// below the place. The poster scenes' site pins are put back on their spots by the reconcile
			// as well; this is what reaches a pin on any other scene
			// (ThreatNotePins.test.js, "raises a centred site pin onto the teardrop's point").
			if (Number.isFinite(note.y) && isPlaceMarkerNote({ texture: want.texture }) && !isPlaceMarkerNote(note)) {
				update.y = note.y - markerTipLift("place");
			}
		} else if (!sameColor(note.texture?.tint, want.texture.tint)) {
			update.texture = want.texture;
		}
		if (!scopedFlag(note, page.type)) update.flags = { [STONETOP_SCOPE]: { [page.type]: true } };
		return Object.keys(update).length ? update : null;
	});
}

/**
 * preCreateNote hook: give GM-prep-linked pins the book-note look + global visibility.
 *
 * A dropped site is also raised by `markerTipLift`, so the teardrop's POINT stands where the GM let go and
 * not its middle, as the refit above and site-scene-pins.js#siteScenePoint do. Two notes arrive raised
 * already and are left where they are: one laid by syncSitePin (PIN_LIFTED_OPTION), and a finished pin made
 * again by a paste or an undo, which comes wearing the marker and its kind flag.
 */
export function onPreCreateThreatNote(noteDoc, data, options, _userId) {
	const page = _linkedGmPrepPage(data, noteDoc);
	if (!page) return;
	const look = gmPrepPinLook(page.type);
	const y = noteDoc.y ?? data?.y;
	const lifted = !!options?.[PIN_LIFTED_OPTION] || (isPlaceMarkerNote(data) && !!scopedFlag(data, page.type));
	const raise = !lifted && Number.isFinite(y) && isPlaceMarkerNote({ texture: look.texture });
	noteDoc.updateSource({
		...(raise ? { y: y - markerTipLift("place") } : {}),
		texture: look.texture,
		iconSize: look.iconSize,
		text: page.name,
		fontSize: look.fontSize,
		textAnchor: CONST.TEXT_ANCHOR_POINTS?.BOTTOM ?? 1,
		textColor: GM_PREP_PIN_TEXT_COLOR,
		global: true,
		// The type-specific flag lets the overlay board and any pin cleanup find its kind.
		flags: { [STONETOP_SCOPE]: { [page.type]: true } },
	});
}
