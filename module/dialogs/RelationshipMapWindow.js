// One relationship map, open.
//
// The board is a fixed-size virtual sheet the reader pans and zooms as a whole
// (utils/zoom-pan-surface.js); the portraits, the lines and the labels are all positioned in
// percentages of it (utils/relmap-geometry.js); and the data is a flag on a JournalEntry every
// player owns (relmap/relmap-doc.js), so a change one person makes reaches everyone else's open
// window through Foundry's own document broadcast with no socket of ours.
//
// WHAT THIS FILE IS CAREFUL ABOUT, in one place, because both are easy to get wrong and neither
// fails loudly:
//
//  • A live update NEVER re-renders the Application. It repaints the board's markup and swaps it
//    in. A render would re-fit the board and throw away the corner the reader had zoomed into,
//    which is the exact state they were using when somebody else's change arrived.
//  • A live update that lands mid-drag, or mid-edit of a label, is BUFFERED rather than applied.
//    Repainting under a drag replaces the element the pointer is holding.

import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { confirmOutcome } from "../utils/ask-with-buttons.js";
import { clipText, escHtml } from "../utils/strings.js";
import { openOrFocus } from "../utils/open-or-focus.js";
import { finitePlace } from "../utils/window-restore.js";
import { openingSize } from "../utils/opening-size.js";
import { deletionTarget, getDragEventData, renderTemplate } from "../utils/foundry-compat.js";
import { openLinkedActorSheet } from "../utils/actor-link.js";
import { documentPortraitFrame, portraitOrNone } from "../utils/portrait-frame.js";
import { format, localize } from "../utils/i18n.js";
import { SYSTEM_ID } from "../system-id.js";
import { touchesFlag } from "../utils/touches-flag.js";
import { ZoomPanSurface } from "../utils/zoom-pan-surface.js";
import { groupPressed, pressStartsBox, pressStartsDraw, wireRelmapDrag } from "../utils/relmap-drag.js";
import {
	RELMAP_BOARD_ASPECT, RELMAP_BOARD_WIDTH, RELMAP_CAPTION_FLOOR_PX, RELMAP_CAPTION_PX,
	RELMAP_GROUP_CORNERS, RELMAP_HEAD_PX, RELMAP_NODE_PX,
	ROUTE_HEAD_PATH, ROUTE_HEAD_VIEWBOX,
	bandPath, boardBounds, boardMetrics,
	captionRoomPx, captionSize, clampReach, clearanceBow, curveWithGap, edgeArrowheads, edgeBow,
	edgeCurve, edgeLabelAnchor, freeSpot, groupShapes, groupsInside, growFor, insideGroupShape, nodeRadiusPct,
	groupFloor, grownRect, personReach, resizeRect, seatAlong, spreadLabels,
} from "../utils/relmap-geometry.js";
import {
	RELMAP_CHIP_ICONS, RELMAP_CHIP_IMAGE_MAX, RELMAP_CHIP_NAME_MAX,
	RELMAP_DASHES, RELMAP_DASH_DEFAULT, RELMAP_DIRS, RELMAP_FLAG, RELMAP_GROUP_DASHES, RELMAP_GROUP_SHAPES, RELMAP_INKS,
	RELMAP_LABEL_MAX, RELMAP_SIDES, RELMAP_SIDE_DEFAULT, RELMAP_SUBTITLE_LINES, RELMAP_SUBTITLE_MAX, RELMAP_SEAT_MIN,
	RELMAP_SIZES, RELMAP_SIZE_MAX, RELMAP_SIZE_MIN,
	addEdgePatch, addGroupPatch, chipPatch, chipsWorn, dropChipPatch, nodeChipsPatch,
	dropEdgePatch, dropGroupPatch, dropNodePatch, edgePatch, fanIndexes,
	groupMembersPatch, groupPatch, nodePatch, pruneDeadPatch, readSeat, seatArrivals, takenSpots, withPersonChange, withSpots,
} from "../relmap/relmap-store.js";
import { RELMAP_INK_ACROSS, RELMAP_INK_PRESETS, inkPaint, normalizeHex }
	from "../relmap/relmap-ink.js";
import { rememberBoard } from "../relmap/relmap-last.js";
import { labelItalicFor, penFor, rememberPen } from "../relmap/relmap-pen.js";
import { getLastSize, rememberSize } from "../relmap/relmap-size.js";
import {
	RELMAP_WEIGHTS, RELMAP_WEIGHT_BASE, RELMAP_WEIGHT_MAX, RELMAP_WEIGHT_MIN, RELMAP_WEIGHT_SPLIT, RELMAP_WEIGHT_STEP,
	getWeights, setWeights, weightScales,
} from "../relmap/relmap-weights.js";
import {
	describeWrite, forgetHistory, historyFor, stepPatch,
} from "../relmap/relmap-history.js";
import { RelmapTieBar, TIE_DIR_ICONS } from "../utils/relmap-tie-bar.js";
import { RelmapGroupBar } from "../utils/relmap-group-bar.js";
import { DRAFT_CHIP_ID, RelmapPersonBar } from "../utils/relmap-person-bar.js";
import { chipPaint } from "../utils/relmap-chip-pill.js";
import { chipElsewhere, chipLibrary, chipWearPatch, spreadChip } from "../relmap/relmap-chips.js";
import { seatPatch } from "../relmap/relmap-dead.js";
import { hasOwnRingArt, partyCharacters } from "../utils/playbook-actors.js";
import {
	applyPatch, canEditRelationshipMap, canHideMapPages, createMapPage, deleteMapPage,
	ensureFirstMapPage, getMapPage, isMapPageHidden, mapPageName, moveMapPage, readGraph, renameMapPage,
	resolveMapBoard, seedMap, setMapPageHidden, syncPartyPage, syncVillagePage,
} from "../relmap/relmap-doc.js";
import { changedSavedFace, everyBoard, writeBoards } from "../relmap/relmap-faces.js";
import { measuringContext } from "../utils/measuring-canvas.js";
import { RELMAP_CHIP_FACE_HOOK } from "../utils/relmap-chip-measure.js";
import { steadingListActors } from "../actors/steading/steading-people.js";
import { getStonetopSteadingActor } from "../utils/world.js";
import { introRegards } from "../relmap/relmap-intros.js";
// ⚠ NOTHING FROM relmap-intro-match.js OR IntroMatchDialog.js. "Match answers to people" was a
// button in this window and is gone; what it wrote (the recorded introduction answers, and the
// player characters' own flags) is no longer reachable from a map.
import { getObjectSetting, isRelationshipMapShown, refuseHiddenFeature } from "../settings.js";
import { playbookSlug } from "../utils/playbook-slug.js";
import { actsForDocument, isPrimaryGM } from "../utils/primary-gm.js";
import { pictureFileName, savePictureFile, takeBoardPicture } from "../utils/board-picture.js";
import { pickPersonToAdd, pickPersonToLink } from "./RelationshipLinkDialog.js";
import { promptForText } from "./content-picker.js";
import { FINE_ZOOM_STEP } from "../utils/image-zoom.js";
import { attachApp, canDetach, detachApp, hereRenderOptions, hostWindow, notifyNear } from "../utils/detached-window.js";
import {
	RELMAP_PULL_BASE, RELMAP_PULL_MAX, RELMAP_PULL_MIN, RELMAP_PULL_STEP, ForcesSession, getPull, rememberPull,
} from "../relmap/relmap-forces.js";
import { prefersReducedMotion } from "../utils/reduced-motion.js";
import { HostFrame } from "../utils/host-frame.js";

// Plain literals, not built from SYSTEM_ID: tests/templates/partial-registration.test.js proves
// every precached template is actually reached by finding its PATH in the JS, and an interpolated
// one is a path that appears nowhere in the source for it to find.
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/relationship-map.hbs";
const BOARD_PARTIAL = "systems/stonetop-pwd/templates/dialogs/partials/relationship-map-board.hbs";

/**
 * The attributes that say what a focusable thing on the board is about: a face, the label under it,
 * its link handle, its bin, a line's caption, a group's name. Read by `_focusKeyIn`, so a repaint
 * can give the keyboard back to the same one.
 */
const FOCUS_KEYS = Object.freeze([
	"data-relmap-open", "data-relmap-subtitle", "data-relmap-handle", "data-relmap-remove",
	"data-relmap-words", "data-relmap-group",
]);

/** How long a burst of remote writes is allowed to coalesce before the board repaints. */
const SYNC_DEBOUNCE_MS = 50;
/** What the chip form says about a chip's own image, by the person bar's word for it (`onBadImage`). */
const CHIP_IMAGE_SAID = Object.freeze({
	type: "stonetop.relmap.chips.imageBad",
	long: "stonetop.relmap.chips.imageLong",
	local: "stonetop.relmap.chips.imageLocal",
	slashes: "stonetop.relmap.chips.imageSlashes",
	chars: "stonetop.relmap.chips.imageChars",
	missing: "stonetop.relmap.chips.imageMissing",
	opaque: "stonetop.relmap.chips.imageOpaque",
	browse: "stonetop.relmap.chips.browseGone",
});

/**
 * Whether an actor update touched anything a face on the map shows: the name, the picture, or the
 * crop the GM framed it with (`portraitFrame`, see utils/portrait-frame.js), set or rubbed out.
 */
function changedFace(changed) {
	if (changedSavedFace(changed)) return true;
	const flags = changed?.flags;
	if (!flags || typeof flags !== "object") return false;
	// The system's whole flag scope rubbed out takes the crop with it, in either core's spelling.
	if (Object.entries(flags).some(([key, value]) => deletionTarget(key, value) === SYSTEM_ID)) return true;
	return touchesFlag(changed, "portraitFrame");
}

/**
 * One stepped dial written after a press: the weights' and the Forces' Pull. `sel` picks the dial's
 * three buttons, told apart by `data-relmap-step` (-1, 0 the readout, 1).
 *
 * AT THE BASE THERE IS NOWHERE TO GO BACK TO, so the readout stops being a button and goes on being a
 * readout. `aria-disabled` and not `disabled`: a screen reader moving through this corner should still
 * meet the number, and a disabled button is skipped by some of them entirely.
 *
 * THE TWO ARROWS GO DEAD AT THE ENDS rather than pressing to no effect. The dial's reader holds the
 * value inside the bounds whatever arrives, so this only tells the reader what that gate is about to do.
 */
function paintDial(root, sel, { pct, min, max, base, now }) {
	const button = step => root.querySelector(`${sel}[data-relmap-step="${step}"]`);
	const readout = button("0");
	if (readout) {
		readout.textContent = `${pct}%`;
		readout.setAttribute("aria-disabled", String(pct === base));
		readout.setAttribute("aria-label", now);
	}
	const down = button("-1");
	if (down) down.disabled = pct <= min;
	const up = button("1");
	if (up) up.disabled = pct >= max;
}

/**
 * What one wheel notch multiplies the board's zoom by, and it is DELIBERATELY GENTLER than the
 * shared `ZOOM_STEP` the picture viewer uses (user, 2026-09-07).
 *
 * The two are doing different jobs. A flowchart is READ: the reader wants it fitted or wants it
 * legible, those are the only two sizes that matter, and a fifth a notch gets between them in a
 * handful of turns. This board is ARRANGED. A GM sizing it to place one portrait beside another,
 * or to bring a corner of a forty-person web to a size they can read the captions on, is aiming at
 * a particular size -- and at a fifth a notch there is no notch that lands on it: the board goes
 * from a little too small to a lot too big and back, which is exactly the complaint.
 *
 * Under a tenth a notch, so it takes roughly two and a half turns of the wheel to do what one used
 * to. The travel is still there for anyone crossing the whole range -- fit to full size is a dozen
 * or so notches, which is one unhurried flick -- and a wheel that is nudged rather than spun now
 * nudges. Fractional deltas (`wheelNotches`) make a trackpad finer still.
 */
const RELMAP_ZOOM_STEP = FINE_ZOOM_STEP;

/**
 * The size, ON SCREEN, that the held line's caption is kept at while the board is zoomed out.
 *
 * What a reader is typing shows on the LINE as well as in the tie bar's box, and the line is where
 * they see how it really looks. A board fitted
 * whole into the window sits under `RELMAP_CAPTION_FLOOR_PX`, which is the zoom the map opens at --
 * so without this, clicking a line on a forty-person map and typing would put the words somewhere
 * three pixels tall. The rest of the board's captions are painted at that zoom too, at whatever
 * size the board is showing them; this is only the one the reader is writing on, held at a size
 * they can actually read it back at. See `_paintCaptionZoom` and `_sayLine`.
 */
const CAPTION_READ_PX = 13;

/** How wide a held group's resize corners are ON SCREEN, at any zoom. See `_paintGrips`. */
const GROUP_GRIP_PX = 16;

/** The chip layout of somebody wearing none (`normalizeGraph` sets `chipLaid` only on a wearer). */
const NO_CHIPS = Object.freeze({ rows: [], hidden: [] });

/**
 * How long after the last arrow key a nudge is written.
 *
 * A held arrow repeats about thirty times a second. Writing each one is thirty document
 * updates, each a round trip broadcast to every client, each repainting the board on all of
 * them — and each repaint replaces the very button the reader is holding the key on, so the
 * focus they were nudging from is gone mid-press. The portrait moves on every key; the
 * document learns about it once the reader stops.
 */
const NUDGE_COMMIT_MS = 250;

/**
 * How many colours of the table's own the palette keeps a slot for.
 *
 * ⚠ IT IS A LIMIT ON THE PALETTE AND NOT ON THE BOARD. A map may be drawn in thirty colours nobody
 * named and every one of them keeps being drawn; this is how many the last row of the palette
 * offers back, and it is `RELMAP_INK_ACROSS` because every block in that palette is laid out at one
 * width -- which is what lets one arrow-key stride carry a reader down through all three. The ones
 * past it are still on the board, still readable, and still reachable through the picker.
 *
 * ⚠ AND FEWER OF THEM REACH IT NOW THAN THE NUMBER SUGGESTS. `_paintCustoms` keeps out any colour
 * the preset grid above already offers, so this row holds only what somebody typed for themselves.
 *
 * ⚠ AND THE SLOTS ARE RENDERED, which is why this is a fixed number rather than however many there
 * happen to be. `RelmapTieBar` writes onto markup a render left standing -- the house rule for
 * every panel over this board -- so the row is printed once and filled in.
 */

/**
 * Which children of the viewport a LEFT press must NOT start a pan from.
 *
 * ⚠ THIS LIST IS THE WHOLE OF WHAT MAKES A CONTROL CLICKABLE IN HERE. A press the surface does not
 * recognise takes a pointer capture, and that capture retargets the later click at the viewport, so
 * the delegated handler never sees it and the control is dead on a dead-centre click that never
 * moved a pixel (utils/zoom-pan-surface.js explains it at length). Anything clickable added inside
 * the viewport has to be named here — including `[data-relmap-action]`, which is in the viewport
 * because the panel that covers an empty board carries a button: "Add someone". That is the press
 * somebody meeting a map that looks broken reaches for, so it is the last one that may quietly do
 * nothing.
 */
const BOARD_CONTROLS =
	"[data-relmap-node], [data-relmap-handle], [data-relmap-remove], [data-relmap-edge], "
	+ "[data-relmap-hit], [data-relmap-open], [data-relmap-action], .stonetop-relmap-tiebar, "
	+ "[data-relmap-group], [data-relmap-group-hit], [data-relmap-grip], .stonetop-relmap-groupbar, .stonetop-relmap-personbar, "
	+ ".stonetop-relmap-forcebar";

/**
 * And which of them a RIGHT press must not start one from either.
 *
 * THE RIGHT BUTTON DRAGS THE BOARD FROM ANYWHERE, which is why this list is nearly empty and the
 * one above is not (user, 2026-09-06: a press aimed at open paper lands on a line, and the board
 * will not move). The lines are the reason: they are laid across the whole diagram and every one of
 * them is a control, so on a crowded map there is barely any paper left to take hold of. A right
 * press asks none of that. It also risks none of it — the retargeting the list above exists to
 * avoid spoils a `click`, and a right press does not make one.
 *
 * WHAT IS LEFT IS THE ONE THING THAT IS NOT THE BOARD. The tie bar floats OVER the diagram on a
 * strip of chrome, and a reader pressing it is aiming at its buttons and its palette: sliding the
 * board out from under that press would move the very thing they were reading while they chose. So
 * the bar refuses the drag, and everything actually drawn on the board gives way to it.
 */
const BOARD_MENUS = ".stonetop-relmap-tiebar, .stonetop-relmap-groupbar, .stonetop-relmap-personbar, .stonetop-relmap-forcebar";

/**
 * ONE GLYPH APIECE FOR THE CORNER OVER THE BOARD, and each is a picture of the thing it resizes
 * rather than of the act of resizing it: a solid triangle, a plain rule, a letter.
 *
 * ⚠ SIMPLE SHAPES ON PURPOSE. These are painted at about fourteen pixels in a strip that fades
 * under the pointer, and a busy glyph at that size reads as a smudge -- which is the one thing the
 * corner exists to fix. Each of the three has to be recognisable at a glance and, more to the
 * point, apart from the other two.
 *
 * Here rather than in `languages/en.json` for the reason every other icon in this window is: an
 * icon is not a translation.
 */
const WEIGHT_ICONS = Object.freeze({
	head: "fas fa-play",
	// ⚠ A DIAGONAL AND NOT A RULE, which was the first answer and was wrong for a reason no
	// amount of staring at the code would have shown: the button immediately to its right is the
	// one that makes this weight SMALLER, and it wears a minus. A horizontal rule beside a minus
	// sign is the same shape twice, a few pixels apart, in a strip the size of a postage stamp. A
	// slash is unmistakably not an operator, and it is also what a line on this board actually
	// looks like -- the strokes run corner to corner between faces, never flat.
	line: "fas fa-slash",
	word: "fas fa-font",
	// A PERSON AND A TAG, because what this dial moves is the writing under a face -- the name and
	// the label under it -- and not the writing along a line, which the `fa-font` beside it has.
	name: "fas fa-user-tag",
});

/**
 * WHAT EACH BUTTON ON THE BAR DOES, AND WHETHER IT IS AN EDIT.
 *
 * A TABLE RATHER THAN A CHAIN, because the permission gate used to be POSITIONAL: a tool was gated
 * by being written below `if (!this.canEdit) return;` and ungated by being written above it, and
 * nothing at the moment a tool was added said which side it belonged on. A tool put on the wrong
 * side is silently gated or silently ungated, and no reader of the code -- and no test -- can tell
 * a button placed there on purpose from one placed there by accident.
 *
 * ONE OF THEM IS NOT AN EDIT and says so outright. It touches nothing in the document: it decides
 * whether the words along the lines are drawn for a moment, which belongs to the reader rather
 * than to the map, and the person most in need of turning a hundred captions down is exactly the
 * player who may only read it.
 */
const TOOLS = Object.freeze({
	hidelabels: { needsEdit: false, run: (app, button) => app._toggleLabels(button) },
	// AND THE OTHER ONE THAT IS NOT AN EDIT. Opening a board in a window of its own writes
	// nothing anywhere, and a reader who may only look wants it more than anybody: they cannot
	// move a portrait to see what is under it, so all they have is more room. Rendered only on a
	// surface that has somewhere to pop out FROM (see `canPopOut`), which today is the steading
	// sheet's tab -- a window offering to open itself would be a button that flashes and does
	// nothing.
	popout: { needsEdit: false, run: app => app._popOut() },
	// ⚠ AND THE THIRD THING THAT IS NOT AN EDIT, which is the three dials on the footer: how heavily
	// the arrowheads, the strokes and the writing are drawn FOR THIS READER. It writes to their own
	// browser and to nothing else -- no document, no other window, nothing anybody else sees -- and
	// the person who needs it most is once again the one who may only look, because they cannot
	// move a portrait to get a better view of anything. See relmap/relmap-weights.js.
	weight: { needsEdit: false, run: (app, button) => app._stepWeight(button) },
	// ⚠ NO "BRING THE PARTY IN" AND NO "BRING THE VILLAGE IN". Both boards still fill themselves on
	// open; what is gone is the pair of buttons that asked for the same pass out loud. They were two
	// controls for something the map already has two plainer answers to -- drag somebody on, or press
	// "Add someone" -- and a bar of tools is worth more when every button on it does something the
	// others do not. The seating passes that remain (`_syncPartyPage`, `_syncVillagePage`) are
	// therefore automatic ONLY, which is why the primary-GM guard on them is now unconditional.
	// ⚠ NO "matchintros". A GM-only button stood in this table and wrote the recorded introduction
	// answers onto the people they were about — an edit twice over, and neither half of it the map:
	// a world setting, and the player characters' own flags. It is gone from the window, and so is
	// the entry that ran it, which is why nothing here reaches relmap-intro-match.js any more.
	// TAKING A CHANGE BACK, AND PUTTING IT FORWARD AGAIN. Behind the editing gate, obviously. They
	// reverse whatever the reader last did on this board, wherever they did it, and they say out
	// loud what they took back. See `_stepHistory`.
	undo: { needsEdit: true, run: app => app._stepHistory("back") },
	redo: { needsEdit: true, run: app => app._stepHistory("forward") },
	add: { needsEdit: true, run: app => app._addPerson() },
	// MAKING SOMEBODY WHO DOES NOT EXIST YET, and seating them. Behind a SECOND gate as well as the
	// edit one: Foundry's ACTOR_CREATE, and NOT isGM (the user's call -- players make the people on
	// their map too). This system grants that permission to players once per world
	// (Ready.js#_ensurePlayerActorCreationGrant), which is what already lets a background's neighbors
	// be made on a player's client; a GM who has since revoked it gets a map where only they may.
	create: { needsEdit: true, needsActorCreate: true, run: app => app._createPerson() },
	// A GROUP ROUND SOME PEOPLE: the selection at once, or a box drawn on the next drag. See `_groupTool`.
	group: { needsEdit: true, run: app => app._groupTool() },
	// DRAWING LINES FROM ANY FACE, not only the small handle on its rim. See `_lineTool`.
	lines: { needsEdit: true, run: app => app._lineTool() },
	// ⚠ NO "droppulled", AND NO "hidepulled" EITHER. Everything the old "Pull in ratings" button
	// left behind is read the way every other line on the board is read now: rubbed out one at a
	// time from the tie bar, with undo behind it. What the checkbox under the board does instead is
	// turn the WORDS off, which is the thing a hundred lines of any origin make unreadable.
	// ARRANGE: the board laid out live by its own lines, on this reader's screen only, until Keep
	// writes it. Gated like an edit because Keep is one, and a reader who may only look has nothing
	// to keep. The Pull dial and Put back write nothing at all. See `_toggleForces`.
	forces: { needsEdit: true, run: app => app._toggleForces() },
	pull: { needsEdit: false, run: (app, button) => app._stepPull(button) },
	forceskeep: { needsEdit: true, run: app => app._keepForces() },
	forcesback: { needsEdit: false, run: app => app._stopForces({ said: "stonetop.relmap.forces.putBack" }) },
	// THE PAGE STRIP'S FOUR, and all four are edits — they make, show, rename and destroy a document.
	// They are in this table rather than beside the strip's own click handler for the reason the
	// table exists at all: a tool gated by where it happens to be written is a tool nobody can tell
	// was gated on purpose. Switching between pages is NOT here, because it is not a tool and not an
	// edit: it is the strip's own value, and a reader who may only look still gets to look at every
	// page they are allowed to (see `showPage`).
	// ⚠ THE PLUS IS GATED ON THE COLLECTION AND NOT ON THE BOARD. A collection whose maps have all been
	// rubbed out has no board to edit, and the plus is the one way back into it. See `canAddMap`.
	pagenew: { needsEdit: false, needsAddMap: true, run: app => app._addPage() },
	// ⚠ `needsEdit` IS NOT THE GATE THAT MATTERS HERE, and it is written all the same. Who may hide
	// a board is a narrower question than who may edit one — only a GM, because core's own sanitizer
	// refuses an ownership change from anybody else — and `_hidePage` asks it. This entry keeps the
	// table's own rule true for the tool: it writes to a document, so it is behind the edit gate,
	// and being behind two gates is not a fault.
	pagehide: { needsEdit: true, run: app => app._hidePage() },
	pagerename: { needsEdit: true, run: app => app._renamePage() },
	pagedelete: { needsEdit: true, run: app => app._removePage() },
});

/** May this reader make a new actor? Foundry's own answer, falling back to isGM where there is no
 * Actor class to ask (the same fallback the character sheet's background neighbors use). */
function mayCreateActors() {
	return globalThis.Actor?.canUserCreate?.(game.user) ?? !!game.user?.isGM;
}

/**
 * The footer's tools that ARM the board rather than act at once: the button's action, the flag that
 * says it is armed, the method that arms or stands it down, and the class the board wears meanwhile
 * (its cursor). The group tool draws a box round people; "Draw lines" makes every face a handle.
 */
const ARMABLE_TOOLS = Object.freeze([
	{ action: "group", armed: "_drawArmed", arm: "_armDraw", boardClass: "is-drawing-group" },
	{ action: "lines", armed: "_linesArmed", arm: "_armLines", boardClass: "is-drawing-lines" },
]);

export class RelationshipMapWindow extends StonetopDialog {
	constructor(entry, options = {}) {
		super(options);
		this._entry = entry;
		this._entryId = entry?.id ?? null;
		// WHICH BOARD OF THIS MAP IS UP. The reader's own: two people at one table can and should be
		// looking at different pages of the same map at the same moment, so this is never written to
		// the document. Null means "whichever page comes first", which is what a map opened from the
		// sidebar wants; the sidebar's own page rows, and a window restored across a reload, both
		// arrive carrying one.
		this._pageId = options.pageId ?? null;
		// Set once the first render has carried a version 1 board onto a page, where there was one, and
		// given the party and the village their boards. See `_ensurePage`.
		this._pagesReady = false;
		// Which of `resolveMapBoard`'s four shapes the last render drew, so a page arriving can tell a
		// collection gaining its first map from one gaining another. Written by `getData`.
		this._boardKind = null;
		// And whether it drew that board as this reader's to edit, for the ownership hook. Written by
		// `getData`; see `_wireSync`.
		this._drewEditable = false;
		// The strip as it was last written, so a repaint can tell a set of pages that has changed
		// from one that has not and leave the reader's focus alone when it has not.
		this._pagesSaid = null;
		// The board whose tab is in the reader's hand, while one is. Empty at every other moment,
		// which is also how the strip's drag handlers tell a tab being moved from an actor being
		// dragged across the row on its way to the board. See `_onPageDragStart`.
		this._dragPage = "";
		// And where that tab would land if it were let go now, as `<page id>:before|after`, so the
		// drop mark is only rewritten when it would say something different. See `_onPageDragOver`.
		this._dragOver = "";
		this._surface = null;
		this._teardownDrag = null;
		/**
		 * Every world hook this window has registered, as `[name, handler]`, for `close` to undo.
		 *
		 * ⚠ A LIST AND NOT A FIELD APIECE. These are GLOBAL listeners: one left registered by a
		 * window that has closed goes on running, holding the whole window and the board it drew
		 * alive, and firing on every journal write at the table for the rest of the session. Five
		 * fields meant five `Hooks.on` calls in one place and five three-line teardowns in another,
		 * with nothing tying a registration to its removal but the reader's attention -- and the
		 * one that gets missed leaks silently and forever.
		 */
		this._hooks = [];
		// Whether the words along the lines are drawn at all. The reader's own, off to begin with,
		// and never written to the map: see `_toggleLabels`.
		this._hideLabels = false;
		// Whose web is lit up right now, or null. Held so that a repaint arriving while the
		// pointer rests on a portrait can put the highlight back where it was.
		this._lit = null;
		// Whose trash can is showing, or "". A right press on a portrait opens one and any ordinary
		// click puts it away; see `_armRemove`. Held on the window for the reason `_lit` is: the
		// board's markup is the window's, and a repaint replaces every portrait on it.
		this._armed = "";
		// The stroke, its click target and its caption, as `_paintPickedLine` last marked them. Held
		// so that taking the mark OFF again is three writes rather than a walk of the whole board.
		this._pickedParts = [];
		// Set while a repaint arrived at a moment it could not be applied. Flushed by whatever was
		// in the way once it is out of the way.
		this._pendingSync = false;
		this._root = null;
		// Whether the reader's last press on the page landed in this window, which is what stands
		// in for focus when Ctrl+Z arrives; see `_wireHistoryKeys`.
		this._pointerWithin = false;
		// The board inside `_root`, remembered by `_boardEl()`, and the root it was found in.
		this._board = null;
		this._boardRoot = null;
		// Set only by a restored window that was minimized when this client last reloaded; see
		// openMinimized.
		this._minimizeOnRender = false;
		// What the next render is to announce once its live region is on screen; see `showPage`.
		this._sayOnRender = null;
		// Which control that same render is to put the reader's focus back onto, as a selector; see
		// `_takeFocusBack`. Null on an ordinary render, which must never move anybody's focus.
		this._focusOnRender = null;
		// The plan `getData` built for the render now in flight, for the listeners wired onto it a
		// moment later. Lives for one render and is taken, never kept: see `_takePlan`.
		this._renderPlan = null;
		// Shut, and by whose arguments — the pair `_render` reads to find out that the render it
		// just finished was for a window nobody is holding any more. See `close`.
		this._closed = false;
		this._closeOptions = null;
		// Where an arrow-key nudge has put a portrait that is not written yet, and the debounced
		// write that will. Held on the instance so `nodeAt` can answer from it: the next key must
		// step on from where the portrait IS, not from the stale spot still in the document.
		//
		// A MAP AND NOT ONE SLOT, because the debounce is one timer for the whole board: a reader
		// who moves one face and tabs to the next inside it has two portraits waiting on the same
		// write, and a single slot would keep whichever was touched last. See `_writeNudge`.
		this._pendingNudge = new Map();
		// Nudges written and not yet back from the server, by portrait. See `_writeNudge`.
		this._landingNudge = new Map();
		// AND THE SAME FOR A CAPTION SLID ALONG ITS LINE BY THE ARROW KEYS, keyed by the link rather
		// than by the person. Its own map and not a second kind of entry in the one above, because
		// the two write different patches to different halves of the graph -- and one map holding
		// both would be one place to ask "is this a node or a line?" on every flush for ever.
		this._pendingSeat = new Map();
		// The history this view's undo buttons are listening to, and how to stop. See `_watchHistory`.
		this._watching = null;
		// WHO THIS READER HAS SELECTED on the board in front of them, to move together. Theirs
		// alone and in memory only, like the lit web beside it: a selection is where somebody's
		// hands are, not a fact about the map, and another player's would be no use to them. The
		// portraits wearing the mark are replaced by every repaint, so the list lives here and
		// `_paintSelection` puts the mark back. See utils/relmap-drag.js for the gestures.
		this._selected = [];
		// A LINE DRAWN A MOMENT AGO, WAITING FOR THE BOARD TO CATCH UP. The bar is placed from the
		// last PAINT (`_drawn`), and a line drawn this instant is in the document but not yet in
		// any paint -- so it cannot be taken hold of until the repaint the write set off arrives.
		// Held here for that one repaint to find. See `_createLink`.
		this._pendingPick = "";
		// THE GROUPS. The bar a group raises, which group is lit by the pointer resting on it, which
		// outline the bar is marked on, a group made a moment ago waiting for the repaint that will
		// draw it (like `_pendingPick` for a line), and whether the group tool is armed to draw a box
		// on the next drag. All this reader's own, none of it written anywhere.
		this._groupBar = null;
		// The bar a person's label raises. See utils/relmap-person-bar.js.
		this._personBar = null;
		// WHAT THAT BAR IS CHANGING AND HAS NOT SAVED, `{id, change}`, painted over the stored board for
		// this reader alone (`_withPersonDraft`), and the one SAVED and not yet back from the server, held
		// on the board until it is so the board does not flash back. See `_savePerson`.
		this._personDraft = null;
		this._landingPerson = null;
		this._personPaint = false;
		// Its one frame, asked of the window the board is in at the time (`_paintPersonDraft`).
		this._personFrame = new HostFrame(() => hostWindow(this._root));
		this._litGroup = null;
		this._pickedGroupParts = [];
		// Its four resize corners, the size they were last drawn at, and one resize's worth of preview.
		this._pickedGrips = [];
		this._gripR = null;
		this._resizePreview = null;
		this._pendingGroupPick = "";
		this._drawArmed = false;
		// THE "DRAW LINES" TOOL, armed: every face is a handle until it is put down. See `_lineTool`.
		this._linesArmed = false;
		// THE GEOMETRY THE MARKUP NOW ON SCREEN WAS BUILT FROM, kept for exactly one reason: the
		// gap cut in each stroke has to be re-cut against the caption that actually painted, and
		// that cannot be known until the caption is in a document. See `_fitGapsToPaint`.
		this._drawn = null;
		// Set while a re-measure is waiting on a webfont that had not arrived; see the same.
		this._awaitingFonts = false;
		this._commitNudge = foundry.utils.debounce(() => this._writeNudge(), NUDGE_COMMIT_MS);
		this._commitSeat = foundry.utils.debounce(() => this._writeSeats(), NUDGE_COMMIT_MS);
	}

	static get defaultOptions() {
		const { width, height } = openingSize({ maxAspect: 1.2 });
		return foundry.utils.mergeObject(super.defaultOptions, {
			classes: ["stonetop", "stonetop-relmap-app"],
			template: TEMPLATE,
			width,
			height,
			resizable: true,
		});
	}

	get entry() {
		// Re-read rather than held: the document this window was opened on can be replaced under it
		// by a re-import, and a stale handle writes into a document nothing is watching.
		return game.journal?.get?.(this._entryId) ?? this._entry ?? null;
	}

	/** Every named board of this map THIS READER MAY LOOK AT, in strip order. Asked afresh, never
	 * held: somebody at the far end of the table adds, renames and reveals these while this window
	 * is open.
	 *
	 * ⚠ THE VISIBLE STRIP AND NOT THE WHOLE ONE. Every board starts hidden from the players and is
	 * shown one at a time with the eye (relmap/relmap-doc.js), so for a player this is a subset and
	 * for a GM it is always the lot. Everything the window draws, counts and steps through comes
	 * from here; the two places that must reason about boards a reader cannot see say so out loud
	 * and reach for `listMapPages` themselves. */
	get mapPages() {
		return this._boardState.pages;
	}

	/** The page this reader is on, or the first one. Null where `boardDoc` below resolves to the entry
	 * (a map still carrying its board there) or to nothing (a player on a collection whose every map is
	 * still the GM's own, or a collection with no maps in it); `_boardState.kind` tells those apart.
	 *
	 * ⚠ OUT OF `resolveMapBoard`, AND NOT A SECOND COPY OF ITS RULE. Which page a reader is on decides
	 * what is written (`boardDoc`), which tab is lit, which board a change repaints and which page the
	 * strip's tools act on. Answered by two copies of "this id, or else the first", a change to either
	 * would have lit one board and written to another. */
	get mapPage() {
		return this._boardState.page;
	}

	/**
	 * ⚠ THE DOCUMENT EVERY READ AND EVERY WRITE IN THIS WINDOW GOES THROUGH, and the whole of what
	 * the board below has to know about pages existing.
	 *
	 * On an ordinary map it is a JournalEntryPage; on one still on version 1, whose graph is on the
	 * entry itself, it is the ENTRY — and the flag is the same shape either way, so nothing
	 * downstream branches. `this.entry` is now only for the three questions that are genuinely
	 * about the MAP rather than about the board: its name, who may edit it, and which document
	 * window-restore reopens.
	 *
	 * ⚠ AND NULL WHERE THERE IS NO BOARD: a collection with no maps in it, or one whose every map is
	 * hidden from this reader. Every read of null is an empty graph and every write to it is refused
	 * (`_write`), which is the whole of what the window should do with a board that is not there. It
	 * used to be the entry, and a nudge flushed after the last map went was written into the
	 * collection's own flag -- which then opened as a version 1 map with a nameless face on it.
	 */
	get boardDoc() {
		return this._boardState.doc;
	}

	/**
	 * WHAT IS UNDER THIS READER, resolved in one walk of the strip: the maps they may look at, the one
	 * they are on, the document it is read from and written to, and which of the four shapes that is.
	 * See `resolveMapBoard`, which is the one place those shapes are told apart.
	 *
	 * ASKED, NEVER HELD, like everything else about pages here: somebody at the far end of the table
	 * adds, deletes and hides maps under an open window. A pass that needs several answers resolves
	 * it once and hands it round, which is what `getData` and `_chrome` do.
	 */
	get _boardState() {
		return resolveMapBoard(this.entry, this._pageId);
	}

	/**
	 * Which page to come back to after a reload, for utils/window-restore.js.
	 *
	 * The same bargain `document` above strikes: the restorer works over document sheets, this is
	 * not one, so what it needs is exposed by name rather than reached for. Which page a board was
	 * on is part of where the window was — a table that leaves this open all session leaves it open
	 * ON something — and it travels back in through the render options, the same way the geometry
	 * does (journal/RelationshipMapEntrySheet.js forwards both).
	 */
	get restorePageId() {
		return this.mapPage?.id ?? null;
	}

	/**
	 * The same entry, under the name a window over a document is expected to expose.
	 *
	 * WHY IT EXISTS. utils/window-restore.js reopens the windows this client had open when it last
	 * reloaded, and the one thing it asks a window for is `document` — the uuid it saves, and the
	 * `doc.sheet` it reopens through. Everything else it tracks is a real DocumentSheet; this board
	 * is a StonetopDialog only because it could not be both a dialog and a registered sheet
	 * (journal/RelationshipMapEntrySheet.js explains at length), so it says so here instead. People
	 * leave this window open for a whole session, which is what makes it worth restoring at all.
	 */
	get document() {
		return this.entry;
	}

	/**
	 * MAY THIS READER CHANGE THE BOARD IN FRONT OF THEM?
	 *
	 * ASKED, NEVER HELD, and asked afresh by everything below including the drag layer's per-gesture
	 * questions: permission can change under an open window.
	 *
	 * ⚠ OF THE BOARD, AND NOT OF THE MAP, now that a board carries its own ownership. The server
	 * checks a page write against the PAGE, so the page is the only document whose answer this can
	 * safely be. On the ordinary map the two agree by construction: a board the players can see is
	 * `INHERIT`, which takes the map's own ownership, and a map is owned by everybody at the table.
	 * SO EVERY PLAYER WHO CAN SEE A BOARD CAN EDIT IT, exactly as the GM can, and that is the whole
	 * of what "shown" means. They part company only where a GM has reached past this window for
	 * core's own ownership dialog and set a page to OBSERVER by hand, and there the honest answer is
	 * a board that reads as read-only rather than one whose every tool is live and whose every write
	 * the server throws away.
	 *
	 * ⚠ AND A READER WITH NO BOARD AT ALL MAY NOT EDIT ONE. A player on a map whose every board is
	 * still the GM's own owns the entry, and so does everybody on a collection whose maps have all been
	 * rubbed out; on both, the entry's flag is only the mark, and every tool enabled over it would
	 * write into a flag drawn nowhere. `boardDoc` is null for both, so there is nothing here to say yes
	 * about. The one board with no page behind it that IS editable is a version 1 map's, whose board
	 * really is on the entry and resolves to it.
	 *
	 * ONE WALK OF THE STRIP, which matters: this is asked several times per render, again on every
	 * repaint, and again on every gesture. A pass that needs it alongside other answers resolves the
	 * board once and asks `_mayEdit`.
	 */
	get canEdit() {
		return this._mayEdit(this._boardState);
	}

	/** `canEdit`, for a board a pass has already resolved. */
	_mayEdit({ doc }) {
		return !!doc && canEditRelationshipMap(doc);
	}

	/**
	 * MAY THIS READER ADD A MAP HERE? Whoever may edit the board in front of them, and on a collection
	 * with no maps in it at all, whoever may edit the collection: the plus is the only way in.
	 *
	 * ⚠ THE BOARD'S OWNERSHIP AND NOT THE COLLECTION'S, ON PURPOSE (the user's call). The public module
	 * offers the plus to whoever owns the collection, which in a Stonetop world is every player, even
	 * while every map in it is still the GM's own. Here a player with nothing shown to them waits for
	 * the GM, which is what the panel over that board tells them (`stonetop.relmap.unsharedHint`).
	 * Deleting and reordering maps are a different question: see `_mayArrangeMaps`.
	 */
	get canAddMap() {
		return this._mayAddMap(this._boardState);
	}

	/** `canAddMap`, for a board a pass has already resolved. */
	_mayAddMap(board) {
		if (board.kind === "none") return canEditRelationshipMap(this.entry);
		return this._mayEdit(board);
	}

	/**
	 * MAY THIS READER PUT THE MAPS IN ORDER, AND RUB ONE OUT?
	 *
	 * ⚠ THE COLLECTION'S OWNERSHIP, AND NOT THE MAP'S, because that is what the document layer asks: a
	 * map is deleted and put in order through its parent (relmap/relmap-doc.js `deleteMapPage` and
	 * `moveMapPage` both ask the entry). Offered off the board in front of the reader alone, a player
	 * holding a map of their own in a collection the GM had since locked saw the trash, confirmed, and
	 * lost that map's undo history to a delete that was then refused. Both tools ask `canEdit` as well,
	 * so a board this reader may only look at is never one they are handed the trash for.
	 */
	_mayArrangeMaps() {
		return canEditRelationshipMap(this.entry);
	}

	/** Picking a tab up and rubbing a map out: an edit to this board AND arranging the collection's maps,
	 * for a board a pass has already resolved. See `_mayArrangeMaps`. */
	_mayArrange(board) {
		return this._mayEdit(board) && this._mayArrangeMaps();
	}

	/** Whether the strip of tabs is shown at all, for a board a pass has already resolved. See `getData`. */
	_showsPages(board) {
		return this._mayAddMap(board) || board.pages.length > 1;
	}

	/** May this reader hide a board from the players, and show it again? Only a GM, and asked afresh
	 * for the reason `canEdit` is: a role can change under an open window. */
	get canHidePages() {
		return canHideMapPages() && canEditRelationshipMap(this.entry);
	}

	async getData() {
		const plan = this._plan();
		// HANDED FORWARD to the listeners this render is about to wire, which want the sheet out of
		// it and would otherwise rebuild the whole thing to get two numbers. See `_takePlan`.
		this._renderPlan = plan;
		// ⚠ THE STRIP AND THE BOARD ON IT, RESOLVED ONCE FOR THE WHOLE PASS. Every one of the eight
		// answers below used to reach `this.mapPages` or `this.mapPage` on its own, and each of those
		// filters the entry's whole page collection and sorts it again. Read here, they are also
		// guaranteed to agree with each other — a page deleted at the far end of the table halfway
		// down this function cannot leave the strip saying one thing and the panel another.
		const board = this._boardState;
		const { pages, page } = board;
		// THE CHROME IS DERIVED ONCE AND SPREAD, rather than spread straight into the return: the
		// same answers are written again by `_paintChrome` after every repaint, and one derivation
		// with two writers is what keeps the two from drifting apart.
		const chrome = this._chrome(plan, board);
		// ⚠ PINNED TO A CONCRETE PAGE, on every render, and this is load-bearing rather than tidy.
		// Null means "whichever board comes first", which is what a map opened from the sidebar
		// starts as — and left null, the delete hook cannot tell "the page this reader was standing
		// on has just been rubbed out" from "some other page has", because by the time it is asked
		// the page is gone and `mapPage` has already fallen through to another one. The reader would
		// be left looking at a board that no longer exists, with every write vanishing. Resolved
		// through `mapPage`, so it also heals an id that has gone stale.
		//
		// ⚠ AND ANYTHING HALF-WRITTEN ON THE BOARD IT WAS PINNED TO GOES, where this pass has landed on a
		// different one without `_leaveBoard` being asked first. Every path that MOVES the reader asks it;
		// this is the render that was not asked for a move and got one anyway -- the entry's ownership
		// lowered, say, so a player can no longer see the page they were typing on. Left alone, the tie
		// bar's flush in `activateListeners` and the nudge's own debounce wrote what was meant for that
		// board onto this one, where its ids name nobody: a caption on no line, a nameless portrait.
		if (this._pageId && page?.id !== this._pageId) this._dropUnwritten();
		this._pageId = page?.id ?? null;
		// AND WHICH OF THE FOUR SHAPES THAT WAS, for the page hooks to tell a collection gaining its
		// first map from one gaining another. See `onPageChange` in `_wireSync`.
		this._boardKind = board.kind;
		// AND REMEMBERED FOR THE NEXT OPEN, so the hotbar macro lands back here rather than asking
		// which map. Per client and skipped when nothing moved, so this stays true to what `showPage`
		// promises a page later: which board somebody is on is theirs, and writes nothing shared.
		rememberBoard(this.entry?.id, this._pageId);
		// THE STRIP IS REMEMBERED AS WELL AS RENDERED, for the reason the person chooser is: the
		// set of pages is exactly the thing somebody at the far end of the table changes while this
		// reader is looking at it, and a repaint has to be able to tell a strip that has changed
		// from one that has not. See `_paintPages`.
		// Asked once for the whole pass, of the board resolved above, rather than by each answer below --
		// the strip's own markup included -- walking the strip again for itself.
		const canEdit = this._mayEdit(board);
		const canAddMap = this._mayAddMap(board);
		const arrange = this._mayArrange(board);
		const showPages = this._showsPages(board);
		const pageTabs = this._pageTabs(pages, this._pageId ?? "", {
			canOrder: arrange, legacy: board.kind === "legacy",
		});
		this._pagesSaid = pageTabs;
		// AND REMEMBERED, for the ownership hook: a board that stops being this reader's to edit wants a
		// different bar and footer, which only a render can draw. See `_wireSync`.
		this._drewEditable = canEdit;
		return {
			// NO `title` HERE. The bar used to open with the map's name, which the window's own
			// title bar was already saying an inch above it; the name the template still needs is
			// the PAGE's, and that is written into the tab strip below.
			canEdit,
			// THE PLUS, which on a collection with no maps in it is offered without the other tools.
			canAddMap,
			// WHICH BOARD OF THIS MAP IS UP, as a strip of named tabs under the bar.
			//
			// SHOWN TO A READER WHO MAY ONLY LOOK ONLY WHEN THERE IS SOMETHING TO CHOOSE BETWEEN. A
			// single tab over a board, with no way to add a second, is a row of chrome that answers
			// a question nobody asked; but the moment a map has two boards, knowing which one you
			// are on is the most important thing on the window, whether or not you may write to it.
			showPages,
			// ⚠ DROPPED IN WHOLE, like the board and the person chooser, and NOT written out here
			// as an `{{#each}}`. Pages are made, renamed and deleted under an open window, and the
			// repaint that keeps up with that can only reach the DOM. One builder, two writers.
			pageTabs,
			// ⚠ AND WHETHER THERE ARE ANY TABS TO BE A TAB LIST OF. A collection whose maps have all been
			// rubbed out gets the plus and no tab, and an empty `tablist` over a `tabpanel` labelled by a
			// tab that does not exist is announced as though something were there. Settled by a render: a
			// collection gaining its first map, or losing its last, renders whole (see `onPageChange`).
			hasPageTabs: showPages && !!pageTabs,
			// Which tab the board below is the panel FOR. Written again by `_paintPages`, because
			// the reader can be moved off a page that has just been deleted elsewhere.
			pagePanelId: this._pageTabId(this._pageId ?? ""),
			pagesLabel: localize("stonetop.relmap.pages.label"),
			// ⚠ HOW TO PUT THE BOARDS IN AN ORDER, SAID ONLY TO THE READERS WHO CANNOT SEE IT. A tab
			// that can be dragged says so to a pointer by the hand it puts under it, and there is
			// nothing to say to anybody else at all: the keyboard's way in (Ctrl and an arrow) is a
			// gesture no tab looks like it has. So it is a sentence on the strip itself, read out
			// when the reader arrives there and silent to everybody else. It hangs off `canEdit`
			// alone, and not off there being two boards to order, because that is the one of the two
			// that always arrives as a full render (see the ownership branch of the entry's hook) --
			// a count that changed under a repaint would leave the sentence behind, saying the wrong
			// thing to exactly the reader who cannot check.
			pageOrderHint: canEdit ? localize("stonetop.relmap.pages.orderHint") : "",
			pageOrderHintId: this._pageOrderHintId(),
			// ⚠ THE HINTS ARE THE LABELS. The three page tools are bare glyphs, and each one's
			// hint is both its tooltip and its `aria-label` -- there is no second, shorter string
			// on the button for it to compete with. (`pages.new` is still localized elsewhere: it
			// names the confirm button of the dialog the "+" opens.)
			pageNewHint: localize("stonetop.relmap.pages.newHint"),
			pageRenameHint: localize("stonetop.relmap.pages.renameHint"),
			pageDeleteHint: localize("stonetop.relmap.pages.deleteHint"),
			// ⚠ THE EYE IS DERIVED, NOT SPELT, and by the same function `_paintPages` writes it
			// from. Everything about that button changes without a render — the GM presses it, or
			// somebody at another GM's screen does — so a render and a repaint deriving it
			// separately would be two spellings of one question with the wrong one right until the
			// next full render. See `_seenTool`.
			...this._seenTool(page),
			// THE LAST MAP MAY BE RUBBED OUT TOO: a collection with no maps in it is an ordinary state
			// (`resolveMapBoard`'s "none"), and nothing refills it on the next open. The collection itself stays.
			canDropPage: arrange && pages.length > 0,
			// ⚠ NO `showMatchIntros`, `matchIntrosLabel` OR `matchIntrosHint`. The three of them
			// dressed one GM-only button on the party's board, and the button is gone. Named here
			// so a key resurrected by accident is recognised as a resurrection rather than as a
			// key the template happens not to use yet.
			board: await this._renderBoard(plan, canEdit),
			addLabel: localize("stonetop.relmap.add"),
			addHint: localize("stonetop.relmap.addHint"),
			// Whoever may create actors, for the reason the `create` entry in TOOLS gives; rendered
			// inside the template's `canEdit` block, so it also needs a board that may be written to.
			canCreatePerson: mayCreateActors(),
			createLabel: localize("stonetop.relmap.create"),
			createHint: localize("stonetop.relmap.createHint"),
			// DRAWING A GROUP, and the bar a group raises. The bar's words arrive here because it has
			// no i18n in it; see utils/relmap-group-bar.js.
			groupLabel: localize("stonetop.relmap.groups.tool"),
			groupHint: localize("stonetop.relmap.groups.toolHint"),
			lineLabel: localize("stonetop.relmap.lineTool"),
			lineHint: localize("stonetop.relmap.lineHint"),
			// FORCES, and the small bar it raises over the board. See `_toggleForces`.
			forcesLabel: localize("stonetop.relmap.forces.tool"),
			forcesHint: localize("stonetop.relmap.forces.toolHint"),
			forceBar: {
				label: localize("stonetop.relmap.forces.bar"),
				pullName: localize("stonetop.relmap.forces.pull"),
				pullHint: localize("stonetop.relmap.forces.pullHint"),
				...this._pullDial(),
				keep: localize("stonetop.relmap.forces.keep"),
				keepHint: localize("stonetop.relmap.forces.keepHint"),
				back: localize("stonetop.relmap.forces.back"),
				backHint: localize("stonetop.relmap.forces.backHint"),
			},
			groupBar: {
				label: localize("stonetop.relmap.groups.bar"),
				name: localize("stonetop.relmap.groups.name"),
				placeholder: localize("stonetop.relmap.groups.placeholder"),
				ink: localize("stonetop.relmap.groups.ink"),
				shape: localize("stonetop.relmap.groups.shape"),
				shapes: RELMAP_GROUP_SHAPES.map(key => ({
					key,
					name: localize(`stonetop.relmap.groups.shapes.${key}`),
					icon: key === "oval" ? "far fa-circle" : "far fa-square",
				})),
				// The stroke, in the line bar's own words and drawn with its own sample: one stroke
				// is one name wherever it is chosen.
				dash: localize("stonetop.relmap.groups.dash"),
				dashes: RELMAP_GROUP_DASHES.map(key => ({ key, name: localize(`stonetop.relmap.dashes.${key}`) })),
				add: localize("stonetop.relmap.groups.addSelected"),
				take: localize("stonetop.relmap.groups.takeSelected"),
				drop: localize("stonetop.relmap.groups.drop"),
			},
			// THE LABEL UNDER A PERSON'S NAME, and the one field its bar holds. One name for both: the
			// bar holds nothing but that field, so the group and the field answer to the same words.
			personBar: {
				label: localize("stonetop.relmap.subtitle.field"),
				placeholder: localize("stonetop.relmap.subtitle.placeholder"),
				maxLength: RELMAP_SUBTITLE_MAX,
				lines: RELMAP_SUBTITLE_LINES,
				hint: format("stonetop.relmap.subtitle.hint", { max: RELMAP_SUBTITLE_LINES }),
				// WHERE THE NAME, LABEL AND CHIPS GO, one radio per side, and whether the label is italic.
				// Nothing on this part of the bar is written until Save.
				where: localize("stonetop.relmap.subtitle.where"),
				// Above first, then below, left and right. The store's list is not reordered.
				sides: ["above", "below", "left", "right"].filter(key => RELMAP_SIDES.includes(key))
					.map(key => ({ key, name: localize(`stonetop.relmap.subtitle.side.${key}`) })),
				italic: localize("stonetop.relmap.subtitle.italic"),
				save: localize("stonetop.relmap.subtitle.save"),
				close: localize("stonetop.relmap.subtitle.close"),
				// THE CHIPS' WORDS. `edit` and `off` are PATTERNS with `{chip}` left in: the bar fills in
				// which chip, and carries no i18n of its own.
				chips: {
					add: localize("stonetop.relmap.chips.add"),
					newChip: localize("stonetop.relmap.chips.newChip"),
					menuHeading: localize("stonetop.relmap.chips.menuHeading"),
					edit: localize("stonetop.relmap.chips.edit"),
					off: localize("stonetop.relmap.chips.off"),
					name: localize("stonetop.relmap.chips.name"),
					namePlaceholder: localize("stonetop.relmap.chips.namePlaceholder"),
					nameMax: RELMAP_CHIP_NAME_MAX,
					colour: localize("stonetop.relmap.chips.colour"),
					colourOwn: localize("stonetop.relmap.chips.colourOwn"),
					icon: localize("stonetop.relmap.chips.icon"),
					preview: localize("stonetop.relmap.chips.preview"),
					save: localize("stonetop.relmap.chips.save"),
					cancel: localize("stonetop.relmap.chips.cancel"),
					delete: localize("stonetop.relmap.chips.delete"),
					// "No icon" leads the grid; its key is the empty icon a chip stores.
					icons: [
						{ key: "", glyph: "fa-ban", name: localize("stonetop.relmap.chips.noIcon") },
						...RELMAP_CHIP_ICONS.map(key => ({ key, glyph: key, name: localize(`stonetop.relmap.chips.icons.${key}`) })),
					],
					// AN ICON OF THE TABLE'S OWN, as a path. Core's file browser shows nothing to somebody who
					// may not browse files (a plain Player, by default), so they get the box without the button
					// (hidden, not left out: the bar asks again each time the form opens).
					// ⚠ NO `maxlength` ON THE BOX: it would cut a long address pasted in without a word, and
					// the half left over could still look like a path. The bar says one is too long instead.
					image: localize("stonetop.relmap.chips.image"),
					imagePlaceholder: localize("stonetop.relmap.chips.imagePlaceholder"),
					browse: localize("stonetop.relmap.chips.browse"),
					canBrowse: game.user?.can?.("FILES_BROWSE") !== false,
				},
			},
			// ⚠ THE VISIBLE NAMES ONLY. What each of these two can actually do, and what it would
			// take back, is written onto the elements by `_paintHistory` — the history is this
			// reader's own and is not part of the document a render was built from. They come up
			// disabled and saying so, which is the truth for a bar that has just appeared.
			// ⚠ AND NOTHING ELSE. The buttons carry no words -- only the two curved arrows --
			// so what a render supplies for them is the name they answer to while they are off.
			undoNothing: localize("stonetop.relmap.history.backNothing"),
			redoNothing: localize("stonetop.relmap.history.forwardNothing"),
			// ⚠ THE TIE BAR'S SHELL, AND ONLY ITS SHELL. Everything about it that depends on WHICH
			// line is open -- which colour the chooser shows, what the two arrow buttons are called, which
			// way they point -- is written by `RelmapTieBar` when it opens, because a render knows
			// nothing about a line the reader has not clicked yet. What is settled here is the part
			// that never changes: the eight colours to choose between, the two kinds of stroke, and the
			// field.
			maxLength: RELMAP_LABEL_MAX,
			labelField: localize("stonetop.relmap.labelField"),
			// The writing box's prompt. It stays while the box is focused (the stylesheet says why),
			// because it is what tells a reader that clicking a line lets them write on it.
			labelHint: localize("stonetop.relmap.labelHint"),
			inkLabel: localize("stonetop.relmap.inkField"),
			dirLabel: localize("stonetop.relmap.dirField"),
			dashLabel: localize("stonetop.relmap.dashField"),
			inks: RELMAP_INKS.map(key => ({ key, name: localize(`stonetop.relmap.inks.${key}`) })),
			// The word the bar puts beside its disc, and its spoken name. A PATTERN and not a
			// finished phrase: which colour it names changes with every line the reader clicks, and
			// `RelmapTieBar` has no i18n in it to build one with -- see `_said` there.
			inkNamed: localize("stonetop.relmap.inkNamed"),
			// THE REST OF THE WHEEL, under the eight: forty colours nobody named, each stored and
			// drawn as exactly what a hex typed into the picker is. See `RELMAP_INK_PRESETS`, which
			// says why they are frozen hexes and what a preset costs against one of the eight.
			//
			// ⚠ NAMED HERE AND NOWHERE ELSE. `RelmapTieBar` has no i18n in it, so a swatch's name has
			// to arrive on the swatch -- and these need one more than anything else in this window
			// does, because the words came off the discs when this became a grid, and a tooltip
			// reading "#0c6d78" is not a name to anybody choosing by reading.
			inkPresets: RELMAP_INK_PRESETS.map(({ key, hex }) => ({
				hex, name: localize(`stonetop.relmap.inkPresets.${key}`),
			})),
			// How wide the palette is laid out, which is the ARROW KEYS as much as the stylesheet:
			// Up and Down step by a row, and this is what a row is. See `RELMAP_INK_ACROSS`.
			inkAcross: RELMAP_INK_ACROSS,
			// THE LAST ROW OF THE PALETTE, and deliberately NOT part of `RELMAP_INKS`: that is the
			// eight this system ships and a test holds it to the eight the stylesheet paints. These
			// are the colours the table has typed for itself on THIS board, which the bar fills in
			// from `inksInUse` -- so what the render supplies is the empty slots and the words.
			inkCustomSlots: [...Array(RELMAP_INK_ACROSS).keys()],
			inkCustomHeading: localize("stonetop.relmap.inkCustomHeading"),
			inkCustomNamed: localize("stonetop.relmap.inkCustomNamed"),
			inkCustomField: localize("stonetop.relmap.inkCustomField"),
			// From `RELMAP_DIRS` and not four buttons written out by hand, which is what the ink and
			// dash groups beside it already do: a direction the store knows and the template does not
			// is a stored answer with no button, and `markChosen` carries a defensive branch for
			// exactly that drift. The two one-way icons are rewritten on open from where the faces
			// actually sit -- see `_nameDirs` -- so these are only what they are BUILT with.
			dirs: RELMAP_DIRS.map(key => ({
				key, icon: TIE_DIR_ICONS[key], name: localize(`stonetop.relmap.dirs.${key}`),
			})),
			// No icon: each of these DRAWS the line it means, from the stylesheet. See the template,
			// and `--st-relmap-dotted` / `--st-relmap-dashed` for the patterns they are drawn with.
			//
			// ⚠ THE ORDER IS `RELMAP_DASHES`' OWN and is read down the panel: whole, broken, barely.
			// A third answer is what turned this row of presses into a chooser -- three 26px squares
			// on a strip that floats over the drawing is a third of the bar spent on the question a
			// table asks least, and the panel costs the width only while it is open.
			dashes: RELMAP_DASHES.map(key => ({
				key, name: localize(`stonetop.relmap.dashes.${key}`),
			})),
			// The spoken name of whichever stroke the open line has, as a PATTERN: which one that is
			// changes with every line the reader clicks, and `RelmapTieBar` has no i18n in it to
			// build a phrase with. The colour's trigger is given its own the same way -- see `_said`.
			dashNamed: localize("stonetop.relmap.dashNamed"),
			// HOW BIG THE WRITING IS, from `RELMAP_SIZES` and not five rows written out by hand, for
			// the reason the inks and the strokes are: a step the store would keep and the template
			// does not offer is an answer a reader can be looking at and cannot choose.
			//
			// ⚠ THE VALUE IS THE NUMBER ITSELF, in board pixels, and it is the same number twice
			// over: the row is marked by it and the sample in that row is SET in it, so what a
			// reader is choosing between is what they are looking at.
			sizeLabel: localize("stonetop.relmap.sizeField"),
			sizes: RELMAP_SIZES.map(({ key, px }) => ({
				px, name: localize(`stonetop.relmap.sizes.${key}`),
			})),
			// The spoken name of whichever size the open line is set in, as a PATTERN, exactly as
			// the colour and the stroke are given theirs. See `_said` in the bar.
			sizeNamed: localize("stonetop.relmap.sizeNamed"),
			// What the trigger shows before a line has been clicked. The bar rewrites it on every
			// open; this is here so the first paint is a number rather than a hole.
			sizeBase: RELMAP_CAPTION_PX,
			// The bounds on a size somebody types, said to the browser as well so the spinner cannot
			// walk out of them. `readSize` is still what holds a TYPED number to them: an input's
			// `min` is a hint to the control, not a promise about its value.
			sizeMin: RELMAP_SIZE_MIN,
			sizeMax: RELMAP_SIZE_MAX,
			sizeOwnLabel: localize("stonetop.relmap.sizeOwnLabel"),
			sizeOwnField: localize("stonetop.relmap.sizeOwnField"),
			tie: {
				label: localize("stonetop.relmap.tie.label"),
				rub: localize("stonetop.relmap.tie.rub"),
			},
			labelsLabel: localize("stonetop.relmap.hideLabels"),
			labelsHint: localize("stonetop.relmap.hideLabelsHint"),
			// ── The three dials on the footer ──────────────────────────────────────────
			// HOW HEAVILY THIS READER WANTS IT DRAWN, in three dials. See `_weightDials`, and
			// relmap/relmap-weights.js for why this is the reader's own and not the map's.
			weightGroup: localize("stonetop.relmap.weightGroup"),
			// IN TWO RUNS, the names dial and then the line's three, with the rule and the captions
			// box between them in the template. See `RELMAP_WEIGHT_SPLIT`.
			...this._weightRuns(),
			// ⚠ AND THE SAME THREE NUMBERS AS PROPERTIES ON THE ROOT, printed by the template
			// rather than written by `_paintWeights` after the fact. `activateListeners` measures
			// the captions the moment this markup lands (`_fitGapsToPaint` reads a real caption's
			// computed size off the document), so a weight that arrived a tick later would leave
			// the whole board cut and gapped for writing of another size until the next repaint.
			weightStyle: this._weightStyle(),
			// EVERY PANEL THAT CAN GO OUT OF DATE UNDER AN OPEN WINDOW, from the one derivation
			// `_paintChrome` writes back after a repaint. See `_chrome`.
			...chrome,
		};
	}

	/**
	 * The three dials on the footer are built from these.
	 *
	 * ONE BUILDER, because there are two writers: this, for the markup a render lays down, and
	 * `_paintWeights`, for the same three readouts after a press. They agree about the words by both
	 * asking `stonetop.relmap.weights.<key>.name` and about the numbers by both asking `getWeights`.
	 *
	 * THE ORDER IS `RELMAP_WEIGHTS`' OWN, which runs from the smallest mark on the board to the
	 * largest -- a speck at the end of one line, a hair the length of the board, then words. See
	 * there; it is the order a reader who has just found they cannot see something reaches in.
	 */
	_weightDials(weights = getWeights()) {
		return RELMAP_WEIGHTS.map(key => {
			const pct = weights[key];
			const name = localize(`stonetop.relmap.weights.${key}.name`);
			return {
				key,
				pct,
				name,
				icon: WEIGHT_ICONS[key],
				// ⚠ ONE HINT PER DIAL AND A NAME PER BUTTON. Three tooltips each explaining that
				// this is the reader's own and touches nobody else's board would be the same
				// paragraph three times over on one line of a footer; what each dial needs to say
				// for itself is which of the three it is.
				hint: localize(`stonetop.relmap.weights.${key}.hint`),
				up: format("stonetop.relmap.weightUp", { name }),
				down: format("stonetop.relmap.weightDown", { name }),
				// THE READOUT IS THE WAY BACK, and it says so rather than being a number that
				// mysteriously responds to a click. Dead at the base, where there is nowhere to go.
				reset: format("stonetop.relmap.weightReset", { name, pct: RELMAP_WEIGHT_BASE }),
				now: format("stonetop.relmap.weightNow", { name, pct }),
				atBase: pct === RELMAP_WEIGHT_BASE,
				atMax: pct === RELMAP_WEIGHT_MAX,
				atMin: pct === RELMAP_WEIGHT_MIN,
			};
		});
	}

	/**
	 * The dials split where the footer draws its rule: up to and including `RELMAP_WEIGHT_SPLIT`, then
	 * the rest. The template puts the rule and the captions box between the two.
	 */
	_weightRuns(weights = getWeights()) {
		const dials = this._weightDials(weights);
		const cut = dials.findIndex(dial => dial.key === RELMAP_WEIGHT_SPLIT) + 1;
		return { weightsBefore: dials.slice(0, cut), weightsAfter: dials.slice(cut) };
	}

	/**
	 * The same three as an inline `style` for the board's root: one custom property apiece, as a
	 * MULTIPLIER rather than a percentage, which is what every `calc()` in the stylesheet wants.
	 *
	 * Every value here is arithmetic on a number `readWeight` has already held to its bounds, so
	 * there is nothing in it a template could need to escape.
	 */
	_weightStyle(weights = getWeights()) {
		const scales = weightScales(weights);
		return [
			// ⚠ THE ARROWHEAD'S BASE SIZE TRAVELS WITH THEM, and not as a convenience. The sheet
			// sizes a head and this file stands it off its rim, and both were spelling the same
			// number -- 22 -- in two languages, with a stylesheet comment asking whoever changed
			// one to remember the other. A head sized by one number and positioned by another
			// lands short of its line or out past the face it points at. So the JS constant is
			// the source and the sheet reads it; the `22px` still in the stylesheet is only the
			// fallback for a board rendered before this property lands.
			`--relmap-head-px:${RELMAP_HEAD_PX}px`,
			...RELMAP_WEIGHTS.map(key => `--relmap-${key}-scale:${scales[key]}`),
		].join(";");
	}

	/**
	 * EVERYTHING ONE PASS OVER THIS MAP HAS TO AGREE ABOUT, worked out once.
	 *
	 * WHAT IT IS FOR IS THE AGREEMENT, not the arithmetic. A render and a repaint each used to ask
	 * the same questions three and four times over -- which lines this reader is looking at, and how
	 * big a sheet that wants -- and every one of those askings was free to answer slightly
	 * differently.
	 *
	 * STILL WORKED OUT FRESH each pass, never held on the window. The graph changes under an open
	 * board, and a cached plan is a board drawn from a map that has moved on, which looks exactly
	 * like the layout being broken.
	 *
	 * ⚠ `plan.graph` IS THE BOARD IN FRONT OF THE READER, and there is no second graph behind it.
	 * There used to be: a filter that dropped the lines an old import had written, so the picture
	 * and the map could differ. Everything the reader can now put away is put away by the
	 * STYLESHEET -- the captions, and nothing else -- which is why one graph does for both. Every
	 * measurement (the fan indexes, `edgeShapes`' clearance dodges, the room each caption has, the
	 * spreader's obstacle list, the cast the partial walks) reads it, so they cannot come apart.
	 */
	_plan(graph = null) {
		const stored = graph ?? this._withLanding(readGraph(this.boardDoc));
		// A PERSON'S LABEL OR CHIPS BEING CHANGED IN THEIR BAR are drawn as changed, on every pass that
		// paints or measures the board, so the outlines and the gaps agree with the words shown.
		const whole = this._withPersonDraft(stored);
		return {
			graph: whole,
			// The board without that change, for the bar to measure what it has changed against.
			stored,
			// THE SHEET GROWS WITH THE CAST, so a portrait's radius is not a constant: it is
			// smaller, as a share of the board, on a board carrying more people.
			board: boardMetrics(Object.keys(whole.nodes).length),
			// ⚠ HOW HEAVILY THIS READER WANTS THE BOARD DRAWN, and it belongs in the plan for
			// exactly the reason everything else here does: the stylesheet paints the strokes, the
			// heads and the writing at these weights, and the arithmetic has to arrive at the same
			// numbers, or a head sits off the end of its line and a caption floats in a hole cut
			// for words of another size. Read fresh each pass rather than held, like the graph
			// beside it: the reader can change it between two paints, and the press that changes it
			// is what asks for the second one.
			scales: weightScales(),
		};
	}

	/**
	 * Everybody on this map as rows for a chooser: by name, in name order.
	 *
	 * ONE BUILDER, and it stays one. This was written twice over -- once for "draw a line to whom"
	 * and once for a chooser since removed -- and the two had already come apart: one listed the
	 * STORED name in whatever order the flag came back in, the other the live actor's name sorted.
	 * Somebody renamed on their sheet appeared under two different names in two lists on the same
	 * board, and the unsorted one was in an order nothing could predict, which on a map of forty
	 * people is a list you have to read all of.
	 */
	_peopleOnMap(graph) {
		return Object.keys(graph?.nodes ?? {})
			.map(id => this._personOnMap(graph, id))
			// By name, then by id: two people can share a name, and object key order is not stable
			// across a flag merge (see relmap-store.js `edgesBetween`).
			.sort((a, b) => (a.name === b.name ? (a.id < b.id ? -1 : 1) : a.name < b.name ? -1 : 1));
	}

	/**
	 * One person on this map as a chooser row: the id the board knows them by, what they are
	 * called, and the sheet behind them where there is one.
	 *
	 * THE ACTOR IS PART OF THE ROW because the chooser sorts by it: the people picker offers the
	 * village's own lists, and a row that carried only a name would land everybody under "Everyone
	 * else". Resolved ONCE here rather than by the name reader and again by the chooser.
	 */
	_personOnMap(graph, id) {
		const node = graph?.nodes?.[id];
		const actor = node?.uuid ? fromUuidSync(node.uuid, { strict: false }) : null;
		return {
			id,
			name: actor?.name || node?.name || localize("stonetop.relmap.someone"),
			actor,
		};
	}

	/** What somebody on the map is called, for a sentence about them. The live actor wins where it
	 * resolves, exactly as the portrait does, so a rename shows up here too. */
	_nameOf(graph, id) {
		return this._personOnMap(graph, id).name;
	}

	/**
	 * How big this map's sheet is, and how small a portrait is on it, for the two callers that want
	 * a clear spot and nothing else.
	 *
	 * STRAIGHT OFF THE GRAPH, not out of a plan. This used to be `this._plan(graph).board`, which
	 * re-read the document and re-ran the visible-graph filter to reach a one-line measurement.
	 * Both callers are an ADD (the button and a sidebar drop), and both want the sheet the WHOLE
	 * cast is measured for -- not the one whatever this reader has put away leaves behind.
	 */
	_boardSize(graph = null) {
		return boardMetrics(Object.keys((graph ?? readGraph(this.boardDoc))?.nodes ?? {}).length);
	}

	/**
	 * The plan THIS render was drawn from, handed forward to the listeners being wired onto it.
	 *
	 * WHY IT IS WORTH KEEPING. `_plan` is not free — it normalizes the whole map through `readGraph`
	 * — and its own doc-block records that building one four times per render was a cost that had to
	 * be paid down. `activateListeners` needs two numbers out of the sheet
	 * and was going back through `_boardSize()` for them, which reads the document again and
	 * rebuilds the whole plan: the fifth build, on the pass that had just finished the first.
	 *
	 * NOT A CACHE, and the difference matters. It is set by `getData` and TAKEN by the listeners
	 * that follow it in the same render, so it is only ever read once and only ever by the pass that
	 * wrote it. A plan held across renders would be a board drawn from a map that has moved on,
	 * which is exactly what `_plan` refuses to do.
	 */
	_takePlan() {
		const plan = this._renderPlan ?? null;
		this._renderPlan = null;
		return plan;
	}

	/**
	 * The board's markup for one graph.
	 *
	 * Separate from `getData` because it is rendered on its own for every live update — see `sync`.
	 */
	async _renderBoard(plan, canEdit = this.canEdit) {
		return renderTemplate(BOARD_PARTIAL, this._boardContext(plan, canEdit));
	}

	/**
	 * Everything the board partial draws, worked out once.
	 *
	 * The three renderers of one line — the stroke, its label and its heads — all take their
	 * numbers from the same `edgeCurve` call here, which is what keeps a label on its own stroke.
	 *
	 * IT NEVER ASKS WHICH VIEW IS UP. `plan.graph` is already the board in front of the reader —
	 * the right cast, at the right seats, with the right lines and no others — so every number
	 * below is measured against what is actually drawn. That is not tidiness: the fan indexes, the
	 * clearance dodges and the spreader's obstacle list all have to agree about which board they
	 * are on, and a ternary per question is three chances for one of them to be looking at a
	 * different one.
	 */
	_boardContext({ graph, stored = graph, board, scales = weightScales() }, canEdit = this.canEdit) {
		const r = board.r;
		const fans = fanIndexes(graph);
		// `canEdit` is handed in by a render that has already resolved the board (`getData`), and asked of a
		// fresh walk of the strip only by a repaint, which has resolved nothing.
		// The right-press hint, added to whatever a face's tooltip already says -- and NOT added on
		// a board this reader may only look at, where it would teach a gesture that does nothing.
		// One sentence, appended rather than woven in, so the three tooltips below stay the three
		// sentences they are.
		// AND SELECTING SEVERAL, which is the same kind of gesture: a modifier on a click, with nothing
		// on the board to suggest it until somebody says so.
		const gesture = canEdit
			? ` ${localize("stonetop.relmap.removeGesture")} ${localize("stonetop.relmap.selectGesture")} ${localize("stonetop.relmap.altGesture")}`
			: "";
		// ⚠ WITH A FULL STOP PUT IN WHERE THE SENTENCE BEFORE IT HAS NONE. Two of the three
		// tooltips below end in one; the third is a bare name, and "The Miller Right-click for the
		// button" is one broken sentence rather than two. Asked of the words rather than of which
		// branch produced them, so a fourth tooltip cannot be added without it.
		const withHint = said => {
			if (!gesture) return said;
			const base = String(said).trim();
			return `${/[.!?]$/.test(base) ? base : `${base}.`}${gesture}`;
		};

		// WHO IS ON THE BOARD, and where: the graph's own people at the graph's own coordinates.
		// Anybody this reader has put away is dropped from the RENDER rather than hidden by
		// the stylesheet, because a portrait nobody can see is still something the lines have to be
		// routed round and the geometry has to measure; and they are all still on the map, coming
		// back the moment the reader unticks the box.
		const nodes = Object.entries(graph.nodes).map(([id, node]) => {
			// The live actor wins where it resolves; the stored name and picture are the fallback
			// that keeps somebody on the map after their actor is deleted or moved out of reach.
			// Through `_personOnMap` and not spelled again here: that function's own doc-block
			// records what the split cost last time, which was one person under two different names
			// in two lists on the same board.
			const { name, actor } = this._personOnMap(graph, id);
			const portrait = portraitOrNone(actor?.img ?? node.img, documentPortraitFrame(actor));
			// A person the map still knows by uuid whose actor no longer resolves. READ TWICE
			// below, and the two readings are a pair: it marks the face, and it is the difference
			// between a tooltip that offers a sheet and one that says why there is not one. A node
			// with NO uuid is a different thing entirely — somebody typed onto the board who never
			// had an actor — and neither reading may catch it.
			const gone = !!node.uuid && !actor;
			// THE LABEL UNDER THE NAME ("Iron Knight", "Deceased"), off THIS MAP'S node and never the
			// actor's: it is what the person is on this board. Folded into the face's sentence too, so a
			// reader who cannot see the chip under it still hears it.
			const subtitle = node.subtitle ?? "";
			// Its lines as a screen reader hears them: "The Iron Knight, Lord of the Vale".
			const spoken = subtitle.split("\n").join(", ");
			// AND THE CHIPS ("Dead"), in the rows they are drawn in, which are the rows every outline
			// reaches round: laid out once by the read (relmap-store.js `normalizeGraph`, `chipLaid`).
			// Spoken with the name too: "Simon, Deceased, Dead". The rows and then the hidden ones are
			// the worn order.
			const laid = node.chipLaid ?? NO_CHIPS;
			const worn = [...laid.rows.flat(), ...laid.hidden];
			const called = [name, spoken, ...worn.map(chip => chip.name)].filter(Boolean).join(", ");
			return {
				id,
				name,
				subtitle,
				// Where the name, label and chips stand round the face, and whether the label is italic.
				side: node.side ?? RELMAP_SIDE_DEFAULT,
				// Said as the exception, so a label with nothing said about it stays italic, as it always was.
				upright: node.italic === false,
				chipRows: laid.rows.map(row => row.map(chipPaint)),
				// "+N" for the chips that did not fit; the face's tooltip names them.
				chipMore: laid.hidden.length
					? { label: format("stonetop.relmap.chips.more", { count: laid.hidden.length }) }
					: null,
				// The button's spoken name REPLACES its visible words, so it says them too, ahead of what
				// a press does: "Iron Knight. Change the label under Lord Elroy".
				subtitleLabel: subtitle
					? `${spoken}. ${format("stonetop.relmap.subtitle.edit", { name })}`
					: format("stonetop.relmap.subtitle.edit", { name }),
				left: node.x,
				top: node.y,
				img: portrait.src,
				imgStyle: portrait.style,
				// A face that came with a rim already drawn on it — the playbook badge a character
				// who never picked a portrait wears. The stylesheet takes this board's own rim off
				// those, because the two land three pixels apart and the face reads as a target.
				// Asked of the resolved `src` and not of the actor, so the same answer covers the
				// picture stored on a node whose actor has since gone.
				ownRing: hasOwnRingArt(portrait.src),
				// A person whose actor has gone. Drawn differently rather than dropped: the links
				// they are part of are still somebody's notes about the story.
				missing: gone,
				// A GONE PERSON SAYS SO IN WORDS. The dashed rim is the mark, but a mark has to be
				// learned, and a reader meeting one of these for the first time has no way to tell
				// a deleted actor from a decoration — so resting on the face spells it out. It also
				// keeps the promise above: this face opens no sheet, and the tooltip stops offering
				// one. Said HERE and not only in the rim so it reaches the reader on a magnifier and
				// the reader on a screen reader by the same route, and so the notice on CLICKING it
				// (`relmap.gone`) is no longer the first anybody hears of it.
				// ⚠ AND THE THIRD GESTURE IS NAMED HERE TOO, on every one of the three sentences
				// above and only for a reader who can act on it. Right-pressing a portrait is what
				// puts the trash can on it, and a gesture with nothing on screen to suggest it is
				// a gesture nobody finds: this tooltip already teaches the click and the drag, so
				// the one route to taking somebody off belongs in the same breath rather than in a
				// note somewhere the reader is not looking. It matters most on the deleted-actor
				// sentence, which is exactly the face somebody is about to want gone.
				tooltip: withHint(gone
					? format("stonetop.relmap.deletedActor", { name: called })
					: actor
						? format("stonetop.relmap.openSheet", { name: called })
						: called),
				linkLabel: format("stonetop.relmap.linkFrom", { name }),
				removeLabel: format("stonetop.relmap.removeLabel", { name }),
			};
		});

		const edges = [];
		const labels = [];
		const heads = [];
		const shapes = edgeShapes(graph, {
			r, fans, spread: true, boardWidthPx: board.width, scales,
		});
		// HELD BACK for the second pass over this same markup. `_fitGapsToPaint` needs the curve, the
		// anchor and the sheet these were worked out on, and re-deriving them from the document would
		// be a second answer to a question that already has one.
		this._drawn = {
			// THE WHOLE SHEET, not just its width, because a caption is placed in the caption
			// layer's own pixels and that space is as tall as the board is, not as wide. Kept for
			// `_fitGapsToPaint`, which re-seats every caption once it can measure one. Its width is
			// read straight off it: a second copy of that number beside it was one more field to
			// keep in step for nothing.
			board,
			// THE TWO PIXEL SIZES THIS PAINT WAS DRAWN AT, resolved once and kept beside the sheet
			// they were resolved against. Four passes re-cut one of these gaps or re-measure one of
			// these captions after the render is over -- a keystroke, a caption dragged along its
			// line, a portrait dragged across the board, and the measuring pass itself -- and each
			// has to use the size the markup in front of it was actually built with. Re-deriving
			// them from the setting would be four more readings of a record the reader is allowed
			// to change between any two of them.
			headPx: RELMAP_HEAD_PX * scales.head,
			basePx: RELMAP_CAPTION_PX * scales.word,
			scales,
			shapes: new Map(shapes.map(shape => [shape.id, shape])),
			painted: null,
			// Each line's markup, indexed by edge id. Walked once by `_fitGapsToPaint` and kept for
			// `_sayLine`, which reaches for one line on every keystroke.
			parts: null,
			// How to measure a caption in the face that actually painted, once there is one on
			// screen to read it off. Filled by `_fitGapsToPaint`; read by `_sayLine`.
			measure: null,
			// ⚠ THE GRAPH THESE SHAPES WERE DRAWN FROM, kept beside them so that anything asking
			// about a line the reader can SEE has one answer rather than two. A second reader that
			// went to the document instead would be reading it at whatever moment it asked, and a
			// repaint is exactly the moment that answer changes -- so the tie bar would come to
			// float over an empty patch of paper for as long as it took the next one to arrive.
			//
			// AND IT SAVES A SECOND `readGraph` PER REPAINT, which normalizes the whole map's
			// worth of nodes and edges into a fresh object; the repaint has already paid for one.
			graph,
			// And the same board without the person bar's unsaved change (`_plan`), for that bar.
			stored,
		};
		for (const shape of shapes) {
			const { id, edge, curve, anchor } = shape;
			// Two portraits stacked on each other have no line between them to draw. The link is
			// still stored, and reappears the moment either is dragged clear.
			if (!curve) continue;
			// Both ends ride on every piece of a line, so that resting on a portrait can light up
			// that person's whole web without asking the graph again. Read off `dataset`, never
			// built into a selector: a stored id goes into a selector as text.
			edges.push({
				// ⚠ NOT THE STORED INK, but how it is DRAWN: one of the eight is a class the
				// stylesheet owns, and a colour of the reader's own is the `custom` class plus the
				// colour itself, written inline because there is no token for it to be. `inkPaint`
				// is the one place that branch is taken -- see relmap-ink.js.
				id, a: edge.a, b: edge.b, d: shape.d, ...inkPaint(edge.ink),
				// HOW the reader broke this stroke, where they broke it: the key itself, and ""
				// for a whole one. A class and not a dash pattern written out here, for the reason
				// the ink is a class -- what a mark RESOLVES to is the stylesheet's business and
				// has to stay retunable under the accessibility skin.
				//
				// ⚠ MEASURED AGAINST THE DEFAULT rather than against a list of the broken ones, so
				// a fourth kind of stroke added to `RELMAP_DASHES` arrives here drawn rather than
				// silently whole. Anything the store did not recognise is already `solid` by then.
				broken: edge.dash && edge.dash !== RELMAP_DASH_DEFAULT ? edge.dash : "",
				// THE WHOLE CURVE, not the broken one the stroke is painted along. What this feeds
				// is the invisible target laid over the line, and cutting the caption's gap out of
				// THAT would leave a dead patch in the middle of every captioned line -- which is
				// the exact spot a reader aims at.
				hit: shape.curve?.d ?? "",
			});
			// The id and the end ride on every head, because the live drag finds these elements
			// again by them: a link may wear two, and each has to go back to its own end.
			for (const head of shape.heads) heads.push({ ...head, id, ...inkPaint(edge.ink) });
			if (anchor) {
				const spot = captionSpot(anchor, board);
				labels.push({
					id, a: edge.a, b: edge.b, text: edge.label,
					// WHERE THE WORDS SIT AND HOW FAR THEY ARE TURNED OVER, in ABSOLUTE board
					// pixels — the only space type can be set in without shearing it, and the space
					// the caption layer's viewBox is in.
					x: spot.x, y: spot.y, angle: anchor.angle,
					// HOW BIG THIS ONE IS SET, where the reader has said, and ZERO on every other
					// line — which is nearly all of them. The template prints the property only for
					// a line that has one, so an ordinary board carries no size markup at all and
					// follows the stylesheet, as every board written before this did.
					px: edge.size,
					// THE TOOLTIP IS THE SENTENCE AND NOTHING ELSE. What it is for is the words the
					// chip could not fit, so on a crowded board it is the only place the whole of a
					// caption can be read; telling the reader what clicking does, on every one of
					// eighty lines, buries that under an instruction they learned the first time.
					tooltip: edge.label,
					// THE ACCESSIBLE NAME STILL SAYS. A screen reader announces a button by this and
					// gets no other clue that it is one, so the instruction the tooltip drops is
					// exactly what a reader who cannot see the chip needs to hear.
					ariaLabel: canEdit
						? format("stonetop.relmap.editLink", { label: edge.label })
						: edge.label,
				});
			}
		}

		// THE GROUPS, outermost first. Their outlines are worked out from where the members stand and
		// kept on `_drawn` beside the lines, for the group bar to sit by and the drag preview to move.
		// At the reader's word weight, which their names are set at: see `groupNestPx`.
		const outlines = groupShapes(graph, board, { wordScale: scales.word });
		this._drawn.groups = new Map(outlines.map(shape => [shape.id, shape]));
		const groups = outlines.map(({ id, group, members, outline }) => {
			const named = group.name || localize("stonetop.relmap.groups.unnamed");
			const who = members.map(member => this._nameOf(graph, member)).join(", ");
			const said = format("stonetop.relmap.groups.says", { name: named, who });
			return {
				id, ...inkPaint(group.ink), d: outline.d,
				dashed: group.dash === "dashed",
				name: group.name, align: outline.name.align,
				nameLeft: outline.name.left, nameTop: outline.name.top,
				tooltip: said,
				ariaLabel: canEdit ? format("stonetop.relmap.groups.edit", { said }) : said,
				// The corners it is resized by, for somebody who may: see `gripsOf`.
				grips: canEdit ? gripsOf(id, outline) : [],
			};
		});

		return {
			nodes, edges, labels, heads, groups,
			unnamedGroup: localize("stonetop.relmap.groups.unnamed"),
			// The caption layer's own coordinate space, which is the board's pixels at 1:1. Sent
			// out rather than written into the stylesheet because the sheet GROWS with the number
			// of people on it (`boardMetrics`), so there is no constant to write.
			boardWidth: board.width,
			boardHeight: board.height,
			canEdit,
			headD: ROUTE_HEAD_PATH,
			headBox: ROUTE_HEAD_VIEWBOX,
			linkHint: localize("stonetop.relmap.linkHint"),
			addSubtitle: localize("stonetop.relmap.subtitle.add"),
		};
	}

	/**
	 * THE BARS THAT FLOAT OVER THE BOARD, the line's and the group's, in that order: every one this
	 * render built, and none it did not.
	 *
	 * ⚠ ONLY ONE IS EVER UP, and this list is how that is kept. Each bar is chrome in the viewport
	 * over one thing on the board, and two standing at once would be two answers to "which thing
	 * am I editing" -- so every way of raising one goes through `_openBar`, which puts the others
	 * down first, and everything the window asks of the bars as a whole (a flush before a re-render
	 * or an undo, a place per frame of a pan, whether a repaint must wait) walks this rather than
	 * naming each bar. A third bar is one more entry here and nothing else.
	 *
	 * A LIST READ OFF THE TWO HANDLES rather than a third thing to keep in step with them: the window
	 * still has to name one bar for what only that bar does (a caption slid along its line, the
	 * selection changing under a group).
	 */
	get _bars() {
		return [this._tieBar, this._groupBar, this._personBar].filter(Boolean);
	}

	/** Raise one bar on one thing, putting every other bar down first. See `_bars`. */
	_openBar(bar, ...open) {
		for (const other of this._bars) if (other !== bar) other.close();
		return bar?.open(...open) ?? false;
	}

	/** Put every bar down, writing what each holds. */
	_closeBars() {
		for (const bar of this._bars) bar.close();
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];

		// Everything below points into the render being replaced.
		this._surface?.destroy();
		this._teardownDrag?.();
		// ⚠ WRITTEN OUT BEFORE IT IS THROWN AWAY. A re-render is not a reason to lose a sentence
		// somebody was in the middle of: `destroy` flushes nothing, so the flush is asked for here,
		// while the old bar still has both the id and the field.
		for (const bar of this._bars) {
			bar.flush();
			bar.destroy();
		}
		this._surface = null;
		this._teardownDrag = null;
		this._tieBar = null;
		this._groupBar = null;
		this._personBar = null;
		// The person bar's unsaved change went with the bar: the board this render drew it on is put back.
		if (this._personDraft) {
			this._personDraft = null;
			this._paintPersonDraft();
		}

		// Adopted BEFORE the early return. Left until after it, a render that somehow produced no
		// viewport would leave this pointing at the PREVIOUS render, and the next live update would
		// paint the board into a node that has already left the document.
		this._root = root;
		// Every element the last render's preview was holding has just been thrown away.
		this._preview = null;

		const view = root.querySelector(".stonetop-relmap-view");
		const board = root.querySelector(".stonetop-relmap-board");
		if (!view || !board) return;

		// The sheet THIS render was drawn on, from the plan `getData` just built. Falling back to a
		// fresh one for a render that somehow reached here without going through `getData` — and
		// for the tests, which call this directly.
		const plan = this._takePlan() ?? this._plan();
		const sheet = plan.board;
		this._surface = new ZoomPanSurface({
			view, content: board,
			naturalWidth: sheet.width,
			naturalHeight: sheet.height,
			// WHAT THE BOARD FRAMES IS WHERE THE PEOPLE ARE, and the sheet with them. Somebody put
			// down off the edge of the sheet is still on the map, and a window that opened on the
			// sheet alone would be hiding them. See `_boundsOf`.
			bounds: this._boundsOf(plan),
			// A SHIFT PRESS ON OPEN PAPER IS THE SELECTION BOX, not a pan. The question is the drag
			// layer's own (`pressStartsBox`), asked in the same words, so the two cannot disagree
			// about a press. `canEdit` last, because it walks the map's pages and nearly every press
			// has already been answered by the Shift key.
			// AND SO IS ANY PLAIN PRESS ON OPEN PAPER WHILE THE GROUP TOOL IS ARMED: that press draws
			// the group's box. Asked of `pressStartsDraw`, which the drag layer asks too.
			yields: ev => (pressStartsBox(ev, { view, board })
				|| (this._drawArmed && pressStartsDraw(ev, { view, board }))) && this.canEdit,
			controls: BOARD_CONTROLS,
			menus: BOARD_MENUS,
			// A gentler wheel than a picture gets, because this board is arranged rather than
			// read. See `RELMAP_ZOOM_STEP`.
			zoomStep: RELMAP_ZOOM_STEP,
			// Every pan and every zoom step, because how big the held line's caption has to be set
			// to stay readable is a question about the scale. See `_paintCaptionZoom`.
			//
			// AND THE BARS COME WITH IT. A bar is chrome in the viewport rather than a thing on the
			// board (utils/relmap-board-bar.js says why), so nothing moves it unless it is told to --
			// and a bar left behind while the board slid out from under it is a bar pointing at
			// somebody else's line.
			onChange: surface => {
				this._paintCaptionZoom(surface);
				for (const bar of this._bars) bar.place();
			},
		}).attach();
		this._paintCaptionZoom(this._surface);

		// AFTER the surface, which it asks for its numbers, and after the board, which it marks.
		this._tieBar = new RelmapTieBar(root, {
			surface: () => this._surface,
			tieAt: id => this._tieAt(id),
			// ONE STEP FOR A BURST OF TYPING, keyed by the line. The bar writes within a breath of
			// the last keystroke, so a caption typed out in full is half a dozen writes; recorded
			// separately they would fill the history and take six presses to undo.
			//
			// ⚠ AND THE PEN IS PICKED UP ON THE WAY PAST. A colour, a stroke or a caption size
			// chosen here is what the NEXT line drawn on this map is born in; nothing already on
			// the board moves. Caught here rather than inside the bar because the bar is a DOM
			// component with no globals and no documents in it -- the same reason `onNudged` is a
			// handler rather than a notification raised there -- and because this is the one place
			// every route to those three passes through: the swatches, the five size steps, the hex
			// field, the number field, and the flush that a closing bar makes. See `_rememberPen`.
			onField: (id, fields) => {
				this._rememberPen(fields);
				return this._write(edgePatch(id, fields), {
					label: localize("stonetop.relmap.history.editedLink"), coalesce: `edge:${id}`,
					onto: { kind: "edges", id },
				});
			},
			// THE KEYSTROKES THEMSELVES, WHICH ARE NOT A WRITE. What the reader is typing goes on
			// the line, here, at once -- while the write above still waits out its delay so the
			// table is not repainted per letter.
			onSaying: (id, said) => this._sayLine(id, said),
			// AND RUBBED OUT FROM THE SAME BAR, which is the one thing the window that used to open
			// here did that a table does mid-sentence. No confirm: see the button in the template.
			onRub: id => this._rubOutLink(id),
			// ⚠ SAID OUT LOUD WHEN A CHOSEN COLOUR HAD TO BE MOVED. A colour quietly swapped for a
			// different one is the board lying about what the reader chose; a colour refused is the
			// choice taken away and nothing given back. So it is deepened, used, and reported -- and
			// the notice NAMES the colour that was actually used, so somebody who wanted that exact
			// hex knows at once that they have not got it, and why. See `deepenInk`.
			onNudged: (chose, used) => notifyNear(this, "info",
				format("stonetop.relmap.inkDeepened", { chose, used }),
			),
			// ⚠ THE COLOURS ALREADY ON THIS BOARD, READ OFF THE BOARD. Not a list remembered per
			// reader in a setting: a table that has settled on one particular purple wants that
			// purple on the next line too, and every client at that table wants the same offer --
			// which is exactly what the map itself already says, with nothing stored to say it
			// twice. It also stays true by itself: a colour the table stops using stops being
			// offered, because the lines drawn in it are gone.
			inksInUse: () => this._inksInUse(),
			// THE BOARD'S MARKUP IS THE WINDOW'S, and this is the fourth mark a repaint has to put
			// back, beside the lit web, the caption mode and the history buttons.
			onPicked: id => this._paintPickedLine(id),
			canEdit: () => this.canEdit,
		});

		// AND THE GROUP'S BAR, beside it. Only one of the two is ever up: see `_bars`.
		this._groupBar = new RelmapGroupBar(root, {
			surface: () => this._surface,
			groupAt: id => this._groupAt(id),
			// ONE STEP FOR A BURST, keyed by the group, as the tie bar keys its writes by the line.
			onField: (id, fields) => this._write(groupPatch(id, fields), {
				label: localize("stonetop.relmap.history.editedGroup"), coalesce: `group:${id}`,
				onto: { kind: "groups", id },
			}),
			onMembers: (id, way) => this._regroup(id, way),
			onDrop: id => this._dropGroup(id),
			onPicked: id => this._paintPickedGroup(id),
			selected: () => this._selected,
			// The tie bar's notice, naming the outline rather than a line. See `deepenInk`.
			onNudged: (chose, used) => notifyNear(this, "info",
				format("stonetop.relmap.groups.inkDeepened", { chose, used }),
			),
			canEdit: () => this.canEdit,
		});

		// AND THE LABEL UNDER A PERSON'S NAME, its side, italics and chips: shown on the board as they are
		// changed, and written as one step on Save.
		this._personBar = new RelmapPersonBar(root, {
			surface: () => this._surface,
			personAt: id => this._personAt(id),
			onPreview: (id, change) => this._previewPerson(id, change),
			onSave: (id, change) => this._savePerson(id, change),
			canEdit: () => this.canEdit,
			// AND THEIR CHIPS: the menu's list, what a new chip is, and the question a Delete asks.
			library: () => chipLibrary(readGraph(this.boardDoc), { doc: this.boardDoc }),
			onNewChip: def => this._newChip(def),
			// A new label starts in the italics the last one saved on this board had.
			italicDefault: () => labelItalicFor(this.entry),
			onDropChip: chipId => this._dropChip(chipId),
			onNudged: (chose, used) => notifyNear(this, "info",
				format("stonetop.relmap.chips.inkDeepened", { chose, used }),
			),
			onNeedName: () => notifyNear(this, "warn", localize("stonetop.relmap.chips.needName")),
			// AN ICON OF THE TABLE'S OWN: core's file browser, and what is said when a path will not do.
			// Asked each time the form opens and on the press, since the right can change under an open board.
			onBrowseImage: (current, pick) => this._browseChipImage(current, pick),
			canBrowse: () => game.user?.can?.("FILES_BROWSE") !== false,
			onBadImage: why => notifyNear(this, "warn",
				format(CHIP_IMAGE_SAID[why] ?? "stonetop.relmap.chips.imageBad", { max: RELMAP_CHIP_IMAGE_MAX }),
			),
		});

		this._teardownDrag = wireRelmapDrag(root, {
			surface: this._surface,
			// Asked per gesture, and for the moving and the Delete key as well, which default to it in the
			// drag layer: ownership can change under an open board, and a drag that writes to a map the
			// reader may no longer edit is a drag that appears to work and is silently thrown away.
			canEdit: () => this.canEdit,
			nodeAt: id => this._nodeAt(id),
			onMove: (id, at) => this._moveNode(id, at),
			onNudge: (id, at) => this._nudgeNode(id, at),
			// ⚠ THE CAPTION'S FOUR HANDLERS, AND THE GEOMETRY IS ALL ON THIS SIDE OF THEM. The drag
			// layer reports where the POINTER is, in board percentages, and this window turns that
			// into a place ON the line (`seatAlong`) — because the curve, the words' width and the
			// hole cut for them are one set of numbers, and a second module working out where a
			// caption sits is exactly how the words and their hole come to disagree.
			// ⚠ NONE WITH FORCES ON, which arms no slide (a press on the words still opens the bar). The
			// line on screen is then this reader's own, drawn where the forces have its two people, and a
			// seat worked out along it is written for a line everybody else sees somewhere else; nor is
			// `_drawn` the line on screen any longer, since the forces move it without a repaint.
			seatAt: id => (this._forces ? null : this._drawn?.shapes?.get(id)?.anchor?.t ?? null),
			onSeatMove: (id, at) => this._slideCaption(id, this._seatUnder(id, at)),
			onSeat: (id, at) => this._seatCaptionAt(id, this._seatUnder(id, at)),
			// A slide that was abandoned — Escape, a lost pointer, a board that stopped being this
			// reader's to edit mid-gesture. The words have been redrawn frame by frame and nothing
			// else is coming to put them back. Null on a real drop, whose write repaints them.
			onSeatEnd: (id, restore) => { if (restore !== null) this._slideCaption(id, restore); },
			onSeatNudge: (id, way) => this._nudgeSeat(id, way),
			onDragMove: (id, at) => this._previewMove(id, at),
			onDragEnd: (id, restore) => this._endPreview(restore && { [id]: restore }),
			// ⚠ SEVERAL PEOPLE AT ONCE. The list is this window's (`_selected`) because the marks
			// are on portraits a repaint replaces; the drag layer asks for it and hands it back. A
			// group drag is one preview, one write and one step of the undo, however many are in it.
			selected: () => this._selected,
			onSelect: (ids, { final = true } = {}) => this._select(ids, { final }),
			nodesIn: rect => this._nodesIn(rect),
			onGroupMove: moves => this._moveNodes(moves),
			onGroupDragMove: moves => this._previewMoves(moves),
			onGroupDragEnd: restore => this._endPreview(restore),
			onGroupNudge: moves => this._nudgeNodes(moves),
			onLink: (a, b) => this._createLink(a, b),
			onLinkFrom: id => this._linkFrom(id),
			// THE HALF-DRAWN LINE, trimmed to the rims here because the radius is this window's.
			linkBand: (from, at, to) => this._linkBand(from, at, to),
			// THE "DRAW LINES" TOOL: every face a handle while it is armed. See `_lineTool`.
			linking: () => this._linesArmed,
			onLinkPicked: id => { if (id) this._announce(format("stonetop.relmap.linePicked", { name: this._nameOf(readGraph(this.boardDoc), id) })); },
			onStopLinking: () => this._armLines(false),
			onOpen: id => this._openPerson(id),
			// A LINE TAKEN HOLD OF, which is the bar and no longer a window: everything a line
			// says is on the bar, and rubbing it out is the last press on it.
			onPickEdge: (id, from) => { this._openBar(this._tieBar, id, { returnTo: from ?? null }); },
			// AND LET GO AGAIN, by a click that landed on bare paper. The board is the surface a
			// reader clicks around on while talking, so letting go has to be as easy as taking
			// hold: an X on the bar would be the only way out of a thing that opens on a click.
			onPickNone: () => { this._closeBars(); },
			// And by Escape on the board while one is up, which otherwise went on to close the window.
			barOpen: () => this._bars.some(bar => bar.isOpen),
			// ⚠ A PRESS OVER, HOWEVER IT ENDED, lets through the repaint `_isBusy` held back for it. The
			// pointerup flush in `activateListeners` cannot answer for all of them: a press let go of off
			// the board never sends this view a pointerup at all. On a timeout like the others, so whatever the release
			// itself writes or opens runs first, on the markup it was pressed on.
			onPressEnd: () => setTimeout(() => this._flushPendingSync(), 0),
			// THE LABEL UNDER SOMEBODY'S NAME, clicked: its bar goes up, and the focus comes back to the
			// label on the way out, FOUND THEN because a repaint replaces it.
			onPickPerson: (id, from) => {
				this._openBar(this._personBar, id, { returnTo: from ? () => this._subtitleEl(id) : null });
			},
			// ⚠ THE GROUPS. A group is moved by carrying its members, so the drag layer asks who they
			// are and then runs the ordinary group move; it never learns where an outline is.
			groupMembers: id => this._groupMembersOf(id),
			// Back to the group's name on the way out, FOUND THEN and not remembered: a repaint while
			// the bar is up replaces the element that was pressed. See `RelmapBoardBar#dismiss`.
			onPickGroup: (id, from, { keyboard = false } = {}) => this._pickGroup(id, {
				returnTo: from ? () => this._groupNameEl(id) : null, focusName: keyboard,
			}),
			onRemoveGroup: id => this._dropGroup(id),
			// AND A GROUP'S CORNERS, which resize it. The layer reports where the pointer is; how much
			// room that gives the group is worked out here, against the outline as painted.
			onResizeMove: (id, corner, at, opts) => this._previewResize(id, this._resizeUnder(id, corner, at, opts)),
			onResize: (id, corner, at, opts) => this._resizeGroup(id, corner, at, opts),
			onResizeEnd: (id, abandoned) => this._endResize(id, abandoned),
			drawing: () => this._drawArmed,
			onDrawn: ids => this._drewGroup(ids),
			onRemove: id => this._removePerson(id),
			// THE MOUSE'S ROUTE TO THAT, and until now there was none: taking somebody off was the
			// Delete key and nothing else, which is a gesture with nothing on screen to suggest it
			// exists. A right press asks for the person's trash can; the next ordinary click
			// anywhere puts it away again.
			onArm: id => this._armRemove(id),
		});

		// The drag layer owns the board; these are the window's own chrome.
		root.querySelectorAll("[data-relmap-action]").forEach(button => {
			button.addEventListener("click", ev => this._onToolClick(ev));
		});
		// ESCAPE ON AN ARMED TOOL ITSELF STANDS IT DOWN. The board's own Escape (relmap-drag.js) is
		// heard on the board only, and right after arming the tool the focus is still on its button:
		// left to bubble, the key reaches core, which closes the whole window instead.
		for (const tool of ARMABLE_TOOLS) {
			root.querySelector(`[data-relmap-action='${tool.action}']`)?.addEventListener("keydown", ev => {
				if (ev.key !== "Escape" || !this[tool.armed]) return;
				ev.preventDefault();
				ev.stopPropagation();
				this[tool.arm](false);
			});
		}

		// WHICH BOARD OF THIS MAP IS UP. Delegated from the strip rather than bound per tab,
		// because `_paintPages` replaces every tab in it whenever somebody at the far end of the
		// table adds or renames one, and handlers bound to the old buttons would go with them —
		// leaving a strip that looks right and does nothing.
		const strip = root.querySelector(".stonetop-relmap-pages-strip");
		strip?.addEventListener("click", ev => {
			const tab = ev.target.closest?.("[data-relmap-page]");
			if (tab) this.showPage(tab.dataset.relmapPage);
		});
		strip?.addEventListener("keydown", ev => this._onPageKey(ev));
		// AND WHAT ORDER THEY ARE IN. Delegated from the strip for the same reason the click is:
		// every tab in it is replaced whenever anybody at the table adds, renames or moves one.
		strip?.addEventListener("dragstart", ev => this._onPageDragStart(ev));
		strip?.addEventListener("dragover", ev => this._onPageDragOver(ev));
		strip?.addEventListener("drop", ev => this._onPageDrop(ev));
		// ⚠ AND THE ABANDONED DRAG. A tab let go of over the board, or over the desktop, never
		// reaches a drop, and the marks it left would sit on the strip for the rest of the session.
		// The drop clears them itself, first thing, because by the time it has repainted the strip
		// the element `dragend` fires on has been replaced and no longer bubbles to anything.
		strip?.addEventListener("dragend", () => this._clearPageDrag());

		// CTRL+Z, CTRL+SHIFT+Z AND CTRL+Y. On the DOCUMENT, not on this window: see
		// `_wireHistoryKeys` for why binding them here was an undo that only sometimes worked.
		this._wireHistoryKeys(root);

		// A repaint held back while a drag or an edit was in the way, let through the moment it
		// clears. Both on a timeout so the handlers that END the obstruction run first: the drag
		// layer ends its press in its own pointerup, which is bound before this one. (A press ended
		// any other way says so itself: see `onPressEnd`.)
		const flush = () => setTimeout(() => this._flushPendingSync(), 0);
		root.addEventListener("focusout", flush);
		view.addEventListener("pointerup", flush);

		// The board is in the document but not yet painted, which is the first and cheapest moment
		// the captions can be measured and their gaps cut to what they really came out at.
		this._fitGapsToPaint();
		this._wireLighting(board);
		this._wireDrop(view);
		this._wireSync();
		// Told whenever this board's history moves, from this view or any other. See `_watchHistory`.
		if (!this._closed) this._watchHistory();
		// What this reader can take back lives on their own machine, not in the markup a render was
		// built from, and a fresh bar comes up with both buttons enabled until it is told otherwise.
		this._paintHistory();
		this._paintTools();
		// ⚠ AND THE FORCES' FRAMES, from the browser window the board is in NOW. A render is what follows
		// a Pop out or a Pop back in, and a frame the forces were waiting on in the window the board has
		// left (closed, or minimised behind the other) would never come: the web stood frozen.
		this._forces?.wake();
		if (this._lit) this._lightPerson(this._lit);
		if (this._litGroup) this._lightGroup(this._litGroup);
		// The selection outlives a render (a resize, say), and its marks do not. Except onto a board
		// this reader may no longer rearrange, which is what an ownership change renders for: a
		// selection is only for moving people, and marks there would promise a move that is refused.
		if (this._selected.length && !this.canEdit) this._selected = [];
		this._paintSelection();
		// A change that arrived WHILE this render was in flight, let through now that there is
		// markup to paint it into. On a timeout for the reason the other two flushes are: this
		// method is still running, and `_state` is not RENDERED until it returns, so a repaint
		// started here would meet the same "not rendered" guard that held the change back.
		setTimeout(() => this._flushPendingSync(), 0);
	}

	// ── Live updates ────────────────────────────────────────────────────────

	/**
	 * Repaint when this map changes anywhere in the world.
	 *
	 * Filtered cheapest-first, because EVERY journal write in the world arrives here.
	 *
	 * Whether a write touched the map's flag is `touchesFlag` (utils/touches-flag.js), which reads
	 * `changed.flags[SYSTEM_ID]` in BRACKETS, never as a dotted path: the system id is hyphenated, so
	 * `changed.flags.stonetop-pwd` parses as a subtraction and throws, inside a global hook,
	 * which takes down every other listener registered on it.
	 */
	_wireSync() {
		if (this._hooks.length) return;
		const repaint = foundry.utils.debounce(() => this.sync(), SYNC_DEBOUNCE_MS);
		// Registered and remembered in one breath, so that a hook added here cannot be forgotten in
		// `close`. See `_hooks`.
		const on = (name, handler) => {
			Hooks.on(name, handler);
			this._hooks.push([name, handler]);
		};
		on("updateJournalEntry", (doc, changed) => {
			if (doc?.id !== this._entryId) return;
			// ⚠ WHO MAY EDIT THIS MAP IS NOT IN THE FLAG, and the window has to learn about it
			// anyway. Ownership decides the bar's tools, the link handles, the drag, the drop and
			// the `is-readonly` class on the root — none of which a repaint can change, because a
			// repaint replaces the board's markup and nothing else. So this one takes the full
			// render the rest of this handler goes out of its way to avoid.
			if (changed?.ownership || changed?.permission) { this.render(); return; }
			if (touchesFlag(changed, RELMAP_FLAG)) repaint();
		});

		// ⚠ AND THE MAP CAN BE DELETED OUT FROM UNDER THIS WINDOW. Nothing else would notice: this
		// is a StonetopDialog rather than a DocumentSheet (journal/RelationshipMapEntrySheet.js
		// explains why), so it is not in `entry.apps` and core's own sweep on delete never reaches
		// it — and the `entry` getter deliberately falls back to the document it was handed, which
		// after a delete is a stale in-memory copy still carrying its last flags and still
		// answering `isOwner`. The board would go on looking live, with every tool enabled, writing
		// into a document that is not there.
		on("deleteJournalEntry", doc => {
			if (doc?.id !== this._entryId) return;
			// ⚠ AND WHAT WAS HALF-WRITTEN GOES WITH IT, before the close can flush it. `_leaveBoard`'s rail
			// cannot see this one: the `entry` getter falls back to the stale copy, whose pages are all
			// still in memory, so the board looks as present as ever -- and the flush went to a document
			// the server no longer has, and came back as a notice telling the reader to check their
			// permissions.
			this._dropUnwritten();
			this.close();
		});

		// ── And the same three questions again, one document down ────────────────────────────
		//
		// The graph lives on a PAGE now, so the writes this window makes all its evening arrive on
		// this hook rather than the one above. The entry's own hook is still wired, and still earns
		// it: ownership, and a map still on version 1 whose board is on the entry itself.
		//
		// FILTERED BY THE PARENT FIRST, because every page write in the world arrives here — a GM
		// typing in a lore entry at the other end of the sidebar included.
		on("updateJournalEntryPage", (page, changed) => {
			if (page?.parent?.id !== this._entryId) return;
			// A NAME OR AN ORDER IS THE STRIP'S BUSINESS, whichever page it happened to. Somebody
			// renaming the board this reader is NOT on still changes what the strip says.
			if ("name" in (changed ?? {}) || "sort" in (changed ?? {})) this._paintPages();
			// ⚠ AND SO IS A BOARD BEING HIDDEN OR SHOWN, which for a player is a tab APPEARING OR
			// VANISHING and not a mark changing on one. Handled here rather than left to the strip's
			// repaint because of the one case that is more than a repaint: the GM hiding the board
			// this player is standing on. `mapPage` falls through to the next one they may see, so
			// what that reader needs is the same full render a deletion gets — a different board is
			// a different shape, a different bar and a different fit. The `_pageId` is dropped
			// first, for the reason the delete path drops it: it names a board that is no longer
			// theirs, and left standing it would pin them to nothing.
			if ("ownership" in (changed ?? {})) {
				// ⚠ A REVEAL IS AS MUCH A RENDER AS A HIDE, and asking "was this a hide of the
				// board they are on" was the wrong question. `_paintPages` can only rewrite a strip
				// that is already there, and the two readers it cannot help are exactly the ones a
				// reveal is for: a player on a map whose every board was the GM's own has no strip
				// AND no board (`showPages` was false and `mapPage` null), and a player on a map
				// with one visible board has no strip either — so the GM presses the eye and the
				// first stays on "there is nothing here for you to see yet" while the second never
				// sees the new tab, both until they close the window and open it again.
				//
				// So the question is asked the other way round, in the two terms the render itself
				// is built from: has the BOARD under this reader changed, or has the strip's being
				// there at all? Either one is a different shape, a different bar and a different
				// fit, and the hide-the-board-I-am-standing-on case above is the first of them.
				const board = this._boardState;
				const moved = (board.page?.id ?? null) !== this._pageId;
				const strip = !!this._root?.querySelector(".stonetop-relmap-pages-strip");
				// ⚠ AND A THIRD: WHETHER THE BOARD IS STILL THIS READER'S TO EDIT. The bar's tools, the footer
				// and the read-only mark are drawn by the render from `canEdit`, so a GM setting this very page
				// to Observer in core's own ownership dialog -- same board, same strip -- left every tool
				// standing over a board whose every press was refused, and the reverse left a reader who had
				// just been given the board with no way to draw on it until they opened the window again.
				const rightsMoved = this._mayEdit(board) !== this._drewEditable;
				if (this.rendered && (moved || strip !== this._showsPages(board) || rightsMoved)) {
					// Only where the board actually changed, and for the reason the delete path
					// drops it: the id names a board that is no longer theirs, and left standing it
					// would pin them to nothing. A strip appearing over the SAME board is not a
					// reason to put out the line this reader was holding.
					if (moved) {
						// While `_pageId` still names the board they belong to. See `_leaveBoard`.
						this._leaveBoard();
						this._pageId = null;
						this._lit = null;
						this._armed = "";
					}
					this.render();
					return;
				}
				this._paintPages(board);
			}
			// A graph is only this window's business when it is the graph being LOOKED AT. Two
			// people at one table working on two pages of the same map must not repaint each other;
			// that is the whole reason a board is its own document rather than another object
			// inside one shared flag.
			if (page.id !== this.mapPage?.id) return;
			if (touchesFlag(changed, RELMAP_FLAG)) repaint();
		});

		// A BOARD ARRIVING OR LEAVING IS A STRIP THAT HAS CHANGED, and one of the two is more than
		// that: the page this reader is standing on can be rubbed out from another client, and a
		// window left pointing at a deleted document would go on looking live while every write it
		// made vanished. `mapPage` falls through to the first surviving page, so what this needs is
		// a full render — the board, its shape and the whole bar all belong to a different page now.
		const onPageChange = (page, gone) => {
			if (page?.parent?.id !== this._entryId) return;
			// ⚠ NOTHING IS DRIVEN FROM A WINDOW THAT IS NOT ON SCREEN. `rendered` is false for a
			// CLOSED window as well as a mid-render one, and a `render()` from here would reopen a
			// board the reader had shut a moment before somebody else touched the map.
			if (!this.rendered) return;
			// The `|| !this._pageId` is a rail rather than an ordinary case: every render pins
			// `_pageId` to the page it drew, so an unpinned window is one that has not rendered yet or
			// had no page under it, and "whichever board comes first" is a board ANY deletion may
			// have changed.
			if (gone && (page.id === this._pageId || !this._pageId)) {
				// The board under this reader has just been rubbed out at the far end of the table.
				// `mapPage` falls through to the first surviving page, and all three of these
				// belonged to the one that is gone — as does anything half-written, which is asked
				// for first, while `_pageId` still names the board it belongs to. It is thrown away
				// rather than written: by now `boardDoc` answers for the page fallen through to, or
				// for nothing once a collection's last map has gone. See `_leaveBoard`.
				this._leaveBoard();
				this._pageId = null;
				this._lit = null;
				this._armed = "";
				this.render();
				return;
			}
			// ⚠ A COLLECTION GAINING ITS FIRST MAP IS A DIFFERENT WINDOW RATHER THAN A NEW TAB, and so is
			// a version 1 board arriving on its page: the strip's tools, the footer and the board all
			// hang off what the reader is standing on, and a repaint can only rewrite markup a render
			// already put there. Asked as whether that has CHANGED since the render, and not as "was
			// this reader on no page", which is also true of a player whose every map is hidden -- who
			// would be rendered whole each time the GM made another hidden map, the party's included,
			// over a window in which nothing they can see had changed.
			const board = this._boardState;
			if (board.kind !== this._boardKind) {
				this.render();
				return;
			}
			this._paintPages(board);
		};
		on("createJournalEntryPage", page => onPageChange(page, false));
		on("deleteJournalEntryPage", page => onPageChange(page, true));

		// ── And the people on it, who are ACTORS and are read live ────────────────────────────────
		//
		// A face's name, picture and crop come off the actor at every paint (`_personOnMap`), but
		// nothing used to ASK for a paint when an actor changed: a character renamed, or given new art,
		// kept their old face and name on an open map until somebody happened to touch the map itself.
		// So a change to anybody standing on the board in front of this reader repaints it, and only
		// that: every actor write in the world arrives here (hit points included), so the fields are
		// asked about first and the board is walked only for a change that could show on a face.
		// ⚠ MID-RENDER COUNTS. A rename landing after `getData` read the actors and before the render
		// finished would otherwise be dropped; asked for, `sync` holds it until the render is done.
		// ⚠ ASKED OF THE LAST PAINT (`_drawn`), not of a fresh `readGraph`: this runs on every face change
		// and every actor made or rubbed out in the world, and normalizing the board for each is the
		// whole cost of a repaint's first step spent on a question the paint already answers. Somebody
		// in the document and not yet in the paint has a repaint already coming, which reads the actor
		// fresh. Read off the document only before anything has been painted.
		const onBoard = actor => {
			const uuid = actor?.uuid;
			if (!uuid || !(this.rendered || this._isMidRender())) return false;
			const graph = this._drawn?.graph ?? readGraph(this.boardDoc);
			return Object.values(graph?.nodes ?? {}).some(node => node.uuid === uuid);
		};
		on("updateActor", (actor, changed) => {
			if (!changedFace(changed)) return;
			if (onBoard(actor)) repaint();
		});
		// Deleted, the face goes to its dashed "no longer in this world" look; restored by an undo, it
		// comes back. Both are the same question about who is on the board.
		on("deleteActor", actor => { if (onBoard(actor)) repaint(); });
		on("createActor", actor => { if (onBoard(actor)) repaint(); });
		// The chips' face has loaded (utils/relmap-chip-measure.js): the pills were packed by the
		// per-character table until now, and are packed again in the face they are drawn in.
		on(RELMAP_CHIP_FACE_HOOK, repaint);
	}

	/**
	 * Redraw the board, WITHOUT touching the zoom or the pan.
	 *
	 * The markup is replaced and the surface is left alone: scale and offset live on the surface,
	 * not in the DOM, so the reader keeps the corner they were looking at. A `render()` here would
	 * re-fit and throw it away — which is the state they were using when the change arrived.
	 *
	 * Deferred rather than dropped when it cannot be applied. A repaint under a live drag replaces
	 * the element the pointer is holding; one that arrives while the window is part-way through a
	 * render has no markup to paint into yet. Both flush the moment the obstruction clears, so
	 * nothing is ever silently lost.
	 *
	 * ⚠ "NOT RENDERED" IS TWO DIFFERENT ANSWERS. AppV1 sets `_state` to RENDERING before it awaits
	 * `getData` and only back to RENDERED after `activateListeners`, so `this.rendered` is false
	 * both for a window that is CLOSED — where the change is genuinely not this window's business
	 * any more — and for one that is mid-render, which is exactly the deferrable case. Dropped, the
	 * change is simply lost until somebody makes another. It matters because this window renders
	 * itself -- switching page does -- rather than only when Foundry makes it.
	 */
	async sync() {
		if (!this._root) return;
		if (!this.rendered) {
			// Mid-render: hold it. The render finishing is what lets it through (`activateListeners`
			// flushes), and a closed window keeps the old behaviour of dropping it on the floor.
			if (this._isMidRender()) this._pendingSync = true;
			return;
		}
		if (this._isBusy()) { this._pendingSync = true; return; }
		this._pendingSync = false;
		return this._repaintBoard();
	}

	/**
	 * Part-way through a render: not RENDERED, and not closed either.
	 *
	 * ⚠ THE STATE IS COMPARED ONLY WHEN THERE IS ONE TO COMPARE. `RENDER_STATES.RENDERING` is 1, and a
	 * truthy number is the whole of the guard: compared as `undefined === undefined` wherever the table is
	 * absent -- under the test harness, or on a future base class that does not carry it -- every closed
	 * window would read as mid-render and start hoarding changes it can never paint.
	 *
	 * OFF THE CLASS THIS WINDOW IS BUILT ON, and not the bare `Application` global, which is an alias core
	 * keeps for AppV1 only until v16. The table is a static on that class.
	 */
	_isMidRender() {
		const rendering = this.constructor.RENDER_STATES?.RENDERING;
		return rendering !== undefined && this._state === rendering;
	}

	/**
	 * The repaint itself, with no question asked about whether now is the moment for one.
	 *
	 * Separate from `sync` because the two callers differ on exactly that. A change from somebody
	 * else arrives whenever it arrives, and has to be held back if it would land under a live
	 * drag. This reader ticking a box in their own window IS the moment, and a deferred one would
	 * be a control that does nothing until they happen to click elsewhere — which is precisely
	 * what would happen, since the box takes focus on the click and a focused field is one of the
	 * things `_isBusy` counts.
	 */
	async _repaintBoard() {
		if (!this._root || !this.rendered) return;
		const board = this._boardEl();
		if (!board) return;
		// Whatever changed is told to the forces first, so the plan below draws the web they now have.
		this._feedForces();
		const plan = this._plan();
		const html = await this._renderBoard(plan);
		// ⚠ WHAT HAD THE FOCUS, taken down AFTER the await and just before the markup goes: the focus can
		// move while the template renders. See `_focusKeyIn`.
		const focused = this._focusKeyIn(board);
		board.innerHTML = html;
		this._refocus(board, focused);
		// The captions exist now, so the gaps cut for them can stop being guesses.
		this._fitGapsToPaint();
		// The sheet itself may have changed size, because somebody else put another person on it.
		// The reader keeps their zoom either way: the surface only re-fits a board nobody has placed.
		// AND ITS BOUNDS WITH IT, since somebody may have been put down off the sheet.
		this._surface?.setNaturalSize(plan.board.width, plan.board.height, this._boundsOf(plan));
		// The lines and labels the preview was holding are gone with the markup.
		this._preview = null;
		this._resizePreview = null;
		// So is every mark the highlight had put on them. The pointer is very likely still resting
		// on the same face, and a repaint that quietly dropped the web it was lighting would look
		// like the highlight failing at the moment somebody else touched the board.
		if (this._lit) this._lightPerson(this._lit);
		// AND SO IS THE TRASH CAN THE READER HAS JUST ASKED FOR, for exactly the same reason: the
		// portrait it was painted on is gone with the rest of the markup, and a can that vanished
		// because somebody at the far end of the table nudged a different portrait would look like
		// the button failing at the moment it was aimed at. `_armRemove` drops it by itself when the
		// repaint is the one that carried that person off — somebody else got there first, and
		// there is nobody left to bin.
		if (this._armed) this._armRemove(this._armed);
		// AND THE SELECTION, for the same reason as the can, and dropping anybody the repaint took
		// off the board: a selection naming somebody who is not there would carry a ghost along
		// with every group drag.
		this._paintSelection();
		// AND SO IS THE MARK ON WHATEVER THE READER IS HOLDING, a line or a group's outline, for the
		// same reason and with one more: a bar itself survives (it is outside the board), so without
		// this it would go on floating over a picture with nothing on it saying what it belongs to.
		// `refresh` also lets go of a line or a group somebody else has just rubbed out. It
		// deliberately does NOT refill the field being typed into -- see the tie bar's own note.
		for (const bar of this._bars) bar.refresh();
		// A LINE DRAWN A MOMENT AGO, now that there is a paint with it in. `_tieAt` answers off
		// `_drawn`, which this repaint has just rebuilt, so this is the first moment the bar can be
		// placed over a line that did not exist when it was drawn. Raised like any other bar, so a
		// group's bar still up from before the line was drawn comes down: see `_bars`.
		if (this._pendingPick) {
			const pick = this._pendingPick;
			this._pendingPick = "";
			this._openBar(this._tieBar, pick);
		}
		// THE GROUPS' OTHER MARKS, for the same reasons as the line's: the group the pointer is
		// resting on, and a group drawn a moment ago that can only be taken hold of now that a paint
		// has it in.
		if (this._litGroup) this._lightGroup(this._litGroup);
		if (this._pendingGroupPick) {
			const pick = this._pendingGroupPick;
			this._pendingGroupPick = "";
			// Back to the new group's own name when the naming is done (Enter, Escape), so the reader
			// is still on the board. See `_groupNameEl`.
			this._pickGroup(pick, { focusName: true, returnTo: () => this._groupNameEl(pick) });
		}
		this._paintChrome(plan);
	}

	/**
	 * WHICH THING ON THE BOARD HAS THE KEYBOARD, by what it is about rather than by the element, which
	 * a repaint throws away. Null when the focus is anywhere else.
	 *
	 * ⚠ WITHOUT THIS EVERY REPAINT DROPPED THE FOCUS ON <body>: the reader's own arrow-key nudge being
	 * written, Enter keeping a label, any change from across the table. The next Delete, Space or arrow
	 * then went to Foundry's canvas, where Delete takes the GM's selected tokens.
	 */
	_focusKeyIn(board) {
		const active = board?.ownerDocument?.activeElement;
		if (!active || active === board || !board.contains?.(active)) return null;
		for (const attr of FOCUS_KEYS) {
			const value = active.getAttribute?.(attr);
			if (value) return { attr, value };
		}
		return null;
	}

	/** Give the keyboard back to the same thing in the new markup, if it is still on the board. */
	_refocus(board, key) {
		if (!key) return;
		for (const el of board.querySelectorAll?.(`[${key.attr}]`) ?? []) {
			if (el.getAttribute?.(key.attr) !== key.value) continue;
			el.focus?.({ preventScroll: true });
			return;
		}
	}

	/**
	 * Lay one measured caption on its line: the words, the rail they sit on, the hole cut for them.
	 *
	 * ⚠ ONE COPY BECAUSE THE TWO CALLERS HAVE TO AGREE. A full pass (`_fitGapsToPaint`) and the
	 * live caption a reader is typing (`_sayLine`) both land here, and `_sayLine` exists to show
	 * exactly what the next paint will show -- the same cut at the same place and a hole in the
	 * stroke cut for exactly that, so that nothing jumps when the write finally comes back round.
	 * Written out twice that promise was kept only by the two copies staying identical, and nothing
	 * checked that they did; the caption size a line can carry was threaded through both by hand.
	 *
	 * ⚠ AND THE CAPTION IS RE-SEATED, which it did not used to be. A caption is a straight run laid
	 * over a bowed line, and WHICH straight run depends on how long the words are: the one whose two
	 * ends land on the stroke either side of the hole (`edgeLabelAnchor`). Cut the sentence shorter
	 * -- or grow it a letter at a time, as somebody typing does -- and that run turns a little and
	 * moves a little, so a caption left at the seat the estimate chose is a caption pointing a few
	 * degrees off the hole now cut for it. It is where ALONG the line it sits that does not move:
	 * the spreader settled that, and `anchor.t` is carried through untouched.
	 *
	 * @param {object} shape The line's geometry, from `edgeShapes`. Its seat and its gap are updated.
	 * @param {object} parts That line's markup, from `indexEdgeParts`.
	 * @param {{text: string, width: number}} fit What `fitCaption` said would fit, and its width.
	 * @returns {number} The painted width, for `_drawn.painted`.
	 */
	_seatCaption(shape, parts, fit) {
		const drawn = this._drawn;
		if (parts.words.textContent !== fit.text) parts.words.textContent = fit.text;
		const size = captionSize(shape.edge.label, shape.curve, {
			boardWidthPx: drawn.board.width, paintedPx: fit.width,
			// AT THE WEIGHTS THIS PAINT WAS BUILT WITH, taken off `_drawn` rather than re-read.
			// See there: a reader who moves the corner between two frames must not have half a
			// board measured one way and half the other.
			px: shape.capPx, basePx: drawn.basePx,
		});
		shape.size = size;
		shape.anchor = edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, shape.anchor.t, size.w)
			?? shape.anchor;
		placeCaption(parts, shape.anchor, drawn.board);
		shape.d = curveWithGap(shape.curve, {
			t: shape.anchor.t, span: size.w, boardWidthPx: drawn.board.width, dir: shape.edge.dir,
			headPx: drawn.headPx,
		});
		parts.line?.setAttribute("d", shape.d);
		return fit.width;
	}

	/**
	 * Fit every caption to the words that are actually in it, now that there is a board to ask.
	 *
	 * WHY THERE IS A SECOND PASS OVER MARKUP THAT WAS JUST BUILT. Three things about a caption are
	 * its own width and nothing else: the words it can hold at all, how far along its line the words
	 * reach, and the hole cut in the stroke for them to sit in (`curveWithGap`). Until this window
	 * opened, that width was a character count times a
	 * constant. The estimate errs large on purpose -- it is what keeps the spreader from packing
	 * two captions that turn out to touch -- and on this face at this size it errs large by about
	 * a fifth. On a chip of two words nobody could see it. On the full sentences a caption now
	 * carries it is a hundred and forty pixels of line rubbed out for words that were never there,
	 * seventy at each end, and the reader sees a sentence floating in a hole far too big for it
	 * with its line picking up again somewhere off in the distance.
	 *
	 * SO THE WORDS ARE MEASURED, in the face the stylesheet actually painted in, against a canvas
	 * rather than against the element (`captionMeasurer` says why). Then: cut to what will fit,
	 * re-railed to what that measured, and the stroke re-broken for exactly that. Nothing here
	 * moves a caption -- where each one SITS was settled by the spreader and stays settled; what
	 * changes is how much room it was given credit for.
	 *
	 * THE ESTIMATE IS STILL WHAT PLACED THEM, and that is right rather than a shortcut: the
	 * spreader has to run before there is anything to measure, and slack in the direction of
	 * "leave a little more room than needed" is the direction a spreader should err in anyway.
	 * What is fixed here is everywhere the slack was visible.
	 */
	_fitGapsToPaint() {
		const drawn = this._drawn;
		const board = this._boardEl();
		if (!drawn?.shapes?.size || !board) return;
		const parts = indexEdgeParts(board);
		// KEPT BEFORE THE EARLY RETURN BELOW, because a board with no caption on it to measure is
		// still a board `_sayLine` will be asked to write one onto. Dies with `_drawn` on the next
		// paint, alongside the markup it points into.
		drawn.parts = parts;
		const measurer = captionMeasurer(parts);
		if (!measurer) return;
		const { font, px, measure } = measurer;
		// What the captions are actually set in, for the zoom at which they stop being worth
		// drawing. Kept with the rest of what this pass measured, and re-asked here rather than
		// once at open: a reader who changes the interface font size changes this too.
		if (px) drawn.captionPx = px;
		// KEPT FOR THE LIVE CAPTION, which re-fits ONE of these on every keystroke and has no
		// business asking the document for a computed style on each -- building a measurer reads
		// one off a real caption. Thrown away with the rest of `_drawn` on the next paint, so it
		// cannot outlive the face it was built from.
		drawn.measure = measure;
		this._paintCaptionZoom(this._surface);
		const painted = new Map();
		for (const [id, shape] of drawn.shapes) {
			if (!shape.curve || !shape.anchor) continue;
			const found = parts.get(id);
			if (!found?.words) continue;
			// WHAT WILL FIT, AND WHAT IT MEASURES. A caption longer than the room its line has is
			// cut here rather than by the stylesheet: SVG has no `text-overflow`, so a caption left
			// uncut would simply run on past both ends of the line it belongs to. The whole
			// sentence is in the tooltip either way.
			//
			// ⚠ MEASURED AT THE SIZE THIS LINE IS SET IN, not at the board's. A line the reader has
			// made bigger fits FEWER words in the same stretch of stroke -- the room is the line's
			// length and does not grow with the type -- so a cut made against the ordinary twelve
			// would run a big caption on past both ends of its line and open a hole far too small
			// for it.
			const said = fitCaption(
				shape.edge.label, shape.labelMax, measureAt(measure, shape.capPx),
			);
			painted.set(id, this._seatCaption(shape, found, said));
		}
		// KEPT FOR THE LIVE DRAG, which re-cuts these same gaps sixty times a second and has no
		// business asking the document for a layout on any of those frames. Measured once here and
		// read from `_beginPreview`, so a dragged line breaks for the same words as a still one.
		drawn.painted = painted;
		// LAST, because the loop above has just written the BROKEN `d` onto every stroke. Where the
		// captions are not being drawn at all those holes have to go again — and the flag is cleared
		// first, so this is not mistaken for a state the board is already in.
		drawn.healed = null;
		this._paintLineGaps();

		// A CAPTION MEASURED IN THE WRONG FACE is a rail cut for the wrong words, and a caption
		// longer than its rail loses the words that fall off the end of it. This all but never fires
		// -- the map is opened out of a world whose sheets have been drawing in this face since it
		// loaded -- but when it does, everything on the board is measured wrong at once.
		//
		// ASKED WITH `check` AND LOADED BY NAME, not left to `ready`. A face nothing has painted
		// with yet is not a PENDING load, so `document.fonts.ready` resolves perfectly happily
		// while the face this board is about to be set in has never been fetched — which is exactly
		// the state a window opening first in a fresh session would be in. `check` asks the only
		// question that matters, and `load` is what makes the answer become yes.
		const fonts = this._root?.ownerDocument?.fonts;
		if (fonts?.check && !fonts.check(font) && !this._awaitingFonts) {
			this._awaitingFonts = true;
			// The flag goes back either way, so a face that never arrives cannot wedge the
			// re-measure off for the rest of the window's life.
			(fonts.load ? fonts.load(font) : fonts.ready)
				.then(() => {
					this._awaitingFonts = false;
					if (this.rendered) this._fitGapsToPaint();
					return null;
				})
				.catch(() => { this._awaitingFonts = false; });
		}
	}

	/**
	 * Put what the reader is typing onto one line, now, without writing anything.
	 *
	 * A caption is words drawn along a stroke, and the box on the tie bar cannot show how it really
	 * looks -- how much of it fits, how big a hole it opens in the line. Left to the write, the
	 * reader would find out only once they had stopped typing and it had come back round. So the
	 * letters land here as well, on the line, as they are typed.
	 *
	 * ⚠ IT WRITES NOTHING AND BROADCASTS NOTHING. One caption in this reader's own window: the
	 * document still waits out TIE_WRITE_DELAY_MS, because a write is a repaint of every board at
	 * the table and a sentence is thirty of them. The next repaint rebuilds this caption from the
	 * document like any other, and the bar puts a half-typed one back afterwards (`refresh`).
	 *
	 * ⚠ AND `shape.edge.label` IS MOVED WITH IT, which is not bookkeeping. `_fitGapsToPaint` and
	 * the drag preview both re-cut this line's gap from that field, and a font arriving or a
	 * portrait moving mid-sentence would otherwise re-cut it for the words the reader has stopped
	 * saying. The graph in `_drawn` is a fresh object built by `readGraph` for this paint, so
	 * nothing outside this window can see the change.
	 *
	 * THE SAME FIT AND THE SAME GAP AS A REAL PAINT, so nothing jumps when the write finally lands
	 * -- a caption cut at the same place by the same measurer, and a hole in the stroke cut for
	 * exactly that. Except when the captions are away entirely: see below.
	 */
	_sayLine(id, said) {
		const drawn = this._drawn;
		const shape = drawn?.shapes?.get(id);
		if (!shape?.curve) return;
		// FOUND IN THE INDEX THE PAINT ALREADY WALKED, and walked afresh only when there is not one.
		// This fires on every keystroke, and re-walking every line's markup on the board to reach
		// one of them was the whole board's work for one caption. The index is kept on `_drawn` and
		// dies with it, so it cannot outlive the markup it points into -- which is the failure a
		// second module keeping its own list of a line's parts has already had once.
		let index = drawn.parts;
		if (!index) {
			const board = this._boardEl();
			if (!board) return;
			index = indexEdgeParts(board);
		}
		let parts = index.get(id);
		shape.edge.label = said;
		// NOTHING WRITTEN ON IT IS NOT A CAPTION OF NO WORDS. A reader who rubs out what they had
		// typed gets back the line they started with -- the words away, the stroke whole -- which
		// is exactly what the next real paint gives them: `edgeShapes` hands a line with no label
		// no seat and no caption at all. Left to fall through, an empty sentence would still be
		// seated, and the halo's own trim would hold a small hole open in the stroke for words
		// that are no longer there.
		if (!said) {
			if (parts?.words) parts.words.textContent = "";
			shape.anchor = null;
			shape.size = null;
			shape.d = shape.unbroken ?? shape.d;
			parts?.line?.setAttribute?.("d", shape.d);
			drawn.painted?.delete(id);
			return;
		}
		// ⚠ A LINE NOBODY HAS WRITTEN ON YET HAS NO CAPTION TO WRITE ONTO, and that is the commonest
		// way into this method rather than a corner of it: draw a line, the bar opens over it, type.
		// A line with no label is given no seat and no `<text>` by the paint (`edgeShapes`, and the
		// `labels` loop in `getData`), so every keystroke found nothing here and returned -- and
		// since the bar's own field is clipped to a pixel, the reader typed a whole word into a
		// window that showed it nowhere until the debounced write came back round.
		//
		// So the caption is MINTED, and the seat taken from the honest middle of the stroke -- the
		// same spot the tie bar is already floating over, which is where a first caption should
		// appear. From the next keystroke on this is an ordinary live caption; the write that
		// follows replaces the whole board's markup with a properly built one.
		if (!parts?.words) {
			parts = mintCaption(this._boardEl(), id, shape, index);
			if (!parts) return;
		}
		shape.anchor ??= shape.mid;
		if (!shape.anchor) return;
		// HOW WIDE THIS ONE MAY GET, worked out here for the same reason: `edgeShapes` only asks it
		// of a line that already had a caption. Asked once and kept on the shape, as that loop
		// keeps it -- it is the line's length, and nothing being typed changes that.
		shape.labelMax ??= Math.round(captionRoomPx(shape.curve, {
			boardWidthPx: drawn.board.width,
		}));
		// ⚠ NOT FITTED AND NOT GAPPED WHILE THE READER HAS THE WORDS TURNED OFF. In that state the
		// board shows this one caption and no other (the stylesheet keeps the held line's, so that
		// whoever is typing can still see what they are typing), and every stroke on it is healed.
		// Cutting a hole under the one visible caption would be the only broken line on the board,
		// and cutting the sentence to fit would hide the tail of what they are writing behind an
		// ellipsis. Zoom does not reach this: a board zoomed out is still drawing every caption.
		const tiny = this._captionsHidden();
		// At the size THIS line is set in, as the full pass measures it: the same cut and the same
		// gap, or the words would jump the moment the write lands. See `_fitGapsToPaint`.
		const fit = (!tiny && drawn.measure)
			? fitCaption(said, shape.labelMax, measureAt(drawn.measure, shape.capPx))
			: { text: said, width: null };
		if (tiny) {
			if (parts.words.textContent !== fit.text) parts.words.textContent = fit.text;
			return;
		}
		// THE SAME SEAT AND THE SAME HOLE A REAL PAINT WOULD CUT, because it is the same code that
		// cuts them (`_seatCaption`) -- including the re-seat as the sentence grows, without which
		// the words would swing out of the hole being cut for them, one letter at a time, in front
		// of whoever is typing.
		//
		// ⚠ SEATED FIRST AND FILED AFTERWARDS, in two statements and not one. Written as
		// `painted?.set(id, this._seatCaption(...))` the optional call swallows its own ARGUMENTS:
		// where nothing has been measured yet -- which is exactly a board whose only line is the one
		// being written on, since `_fitGapsToPaint` gives up on a board with no caption to measure
		// -- the seating never happened at all and the keystroke went nowhere.
		const width = this._seatCaption(shape, parts, fit);
		drawn.painted?.set(id, width);
	}

	/**
	 * The window's chrome outside the board: what each panel says, and whether it shows at all.
	 *
	 * ONE DERIVATION, TWO WRITERS OF IT. `getData` spreads this into the first render's markup and
	 * `_paintChrome` writes the same answers onto the elements afterwards, because a repaint
	 * replaces the board and nothing else -- the chrome has to stay put while the board is panned
	 * and zoomed underneath it. Derived separately in the two places it would be two spellings of
	 * one question, and the wrong one would be right until the moment somebody else touched the map.
	 *
	 * ALL OF IT CAN CHANGE UNDER AN OPEN WINDOW, which is why none of it is left to the render that
	 * first drew it: somebody at the far end of the table taking the last person off the board is
	 * the moment the empty panel is wanted, and somebody rubbing out the last of the lines an old
	 * import left behind is the moment this reader stops having anything to hide.
	 */
	_chrome(plan, board = this._boardState) {
		const nobody = !Object.keys(plan.graph.nodes).length;
		// ⚠ A MAP WITH BOARDS AND NOT ONE OF THEM THIS READER'S TO SEE, which is a different empty
		// from an empty board and has to say so. Every board starts hidden from the players, so this
		// is what a player meets on a map the GM has not shown them any of yet — and told "nobody is
		// on this board yet, add somebody" they would reasonably conclude the map was broken, or
		// theirs to fill in. It is also the state in which the window has nothing to write to (`boardDoc`
		// is null for it), which is why `canEdit` is already false here and the button already gone.
		const unshared = board.kind === "unshared";
		// AND A COLLECTION WITH NO MAPS IN IT AT ALL, which is a third empty: not "nobody on this map"
		// and not "nothing shown to you", but "there is no map here". What rubbing out the last map
		// leaves behind, and what it offers is the way to make one, to whoever may.
		const none = board.kind === "none";
		const addMap = none && this._mayAddMap(board);
		// Of the board handed in, which `getData` has already resolved and a repaint resolves once
		// here, rather than of a fresh walk of the strip per answer. Read twice below, asked once.
		const canEdit = this._mayEdit(board);
		return {
			empty: nobody || unshared || none,
			// ⚠ THE HEADLINE IS DERIVED HERE TOO, though it never changes, because `_paintChrome`
			// WRITES every part of the panel it repaints. Left in `getData` alone, as it was, this
			// came back `undefined` on every repaint and the writer blanked the sentence outright:
			// the empty board would appear carrying only its hint and its button until the next full
			// render. Nothing in a panel may be settled in one of the two writers only.
			emptyLead: localize(
				none ? "stonetop.relmap.pages.noneLead"
					: unshared ? "stonetop.relmap.unsharedLead" : "stonetop.relmap.emptyLead",
			),
			// ⚠ AND SO IS WHAT IT OFFERS, for the same reason and one step further on: whether the
			// reader may add anybody is an ownership question, and ownership changes under an open
			// window.
			emptyHint: localize(
				none ? (addMap ? "stonetop.relmap.pages.noneHint" : "stonetop.relmap.pages.noneHintReadonly")
					: unshared ? "stonetop.relmap.unsharedHint"
						: canEdit ? "stonetop.relmap.emptyHint" : "stonetop.relmap.emptyHintReadonly",
			),
			emptyAction: addMap
				? { action: "pagenew", label: localize("stonetop.relmap.pages.new"), icon: "fa-plus" }
				: canEdit
					? { action: "add", label: localize("stonetop.relmap.add"), icon: "fa-user-plus" }
					: null,
			// ⚠ IN THE CHROME AND NOT ONLY IN `getData`, for the reason everything else here is: a
			// repaint that rebuilt the box from a render's context would tick it back on, or off,
			// under a reader who had just set it the other way. See `_chrome`.
			hideLabels: this._hideLabels,
		};
	}

	/**
	 * One panel over the board: its two sentences and its one button.
	 *
	 * ⚠ THE BUTTON IS THE HALF THAT IS EASY TO MISS. A panel is `inset: 0` and takes no pointer
	 * events; its button is the only thing inside it that opts back in, and so the only thing in the
	 * whole viewport a reader can tab to while it is up. It is WRITTEN rather than merely unhidden
	 * because whether there is one at all changes without a render: an ownership change takes away
	 * the right to add anybody.
	 */
	_paintPanel(panel, { lead, hint, action }) {
		if (!panel) return;
		const words = panel.querySelector(".stonetop-relmap-empty-lead");
		if (words) words.textContent = lead ?? "";
		const said = panel.querySelector(".stonetop-relmap-empty-hint");
		if (said) said.textContent = hint ?? "";
		const cta = panel.querySelector(".stonetop-relmap-empty-cast");
		if (!cta) return;
		cta.hidden = !action;
		if (!action) return;
		cta.dataset.relmapAction = action.action;
		const label = cta.querySelector("span");
		if (label) label.textContent = action.label;
		const icon = cta.querySelector("i");
		if (icon) icon.className = `fas ${action.icon}`;
	}

	/**
	 * That same chrome, written onto the elements a repaint has left standing.
	 *
	 * THE PANEL'S WORDS ARE WRITTEN TOO, not just its `hidden`. A panel that appeared still carrying
	 * the sentence the last render happened to leave in it would be a panel telling the reader about
	 * a situation they are no longer in.
	 */
	_paintChrome(plan) {
		const root = this._root;
		if (!root) return;
		const said = this._chrome(plan);
		this._toggleEmpty(said.empty);
		this._paintPanel(root.querySelector(".stonetop-relmap-empty"), {
			lead: said.emptyLead, hint: said.emptyHint, action: said.emptyAction,
		});
		// THE CAPTIONS BOX, WRITTEN BACK RATHER THAN LEFT ALONE. Nothing but the reader moves it, so
		// on nearly every repaint both of these are already right; they are written anyway because a
		// repaint that left them out would be a state settled in one of the two writers only, which
		// is the fault `emptyLead` above was fixed for. The class is what actually takes the words
		// off the board -- see `_toggleLabels`.
		root.classList?.toggle?.("captions-off", !!said.hideLabels);
		const box = root.querySelector("[data-relmap-action='hidelabels']");
		if (box) box.checked = !!said.hideLabels;
	}

	// ── The pages of one map ────────────────────────────────────────────────

	/**
	 * Give this map its first page, once, before anything is drawn.
	 *
	 * A map written before pages existed keeps its whole board on the entry, and this is where it
	 * is moved onto one — as an ordinary write by whoever opened it, not as a world migration. See
	 * `ensureFirstMapPage`, which does the work and refuses politely for a reader who may only look.
	 *
	 * THE GUARD IS SET BEFORE THE AWAIT, deliberately. A second render starting while the create is
	 * still in flight would otherwise find no pages either and make a second one, and the map would
	 * open with its board duplicated across two tabs.
	 *
	 * Its failure is swallowed and logged rather than thrown: the board behind it is perfectly
	 * readable off the entry, and a window that refuses to open is a worse answer to "the page could
	 * not be created" than a window with one unnamed tab.
	 */
	async _ensurePage() {
		if (this._pagesReady) return;
		this._pagesReady = true;
		// ⚠ ONE PASS PER MAP ON THIS CLIENT, NOT PER WINDOW: the steading sheet's map tab is a second
		// window of this class. A pass already running for this map is waited on instead. See `seedMap`.
		await seedMap(this._entryId ?? this.entry?.id ?? "", () => this._seedPages());
	}

	/** The pass itself, run once per map at a time: see `_ensurePage`. */
	async _seedPages() {
		try { await ensureFirstMapPage(this.entry); }
		catch (err) { console.warn("Stonetop | relationship map could not be given its first page", err); }
		// AND THEN THE PARTY'S OWN BOARD, in the same guarded once-per-window pass and after the
		// first page for the reason `createMapPage` gives. Its own try/catch, so a map that cannot
		// be given a party board still opens with everything else it has.
		try { await this._syncPartyPage(); }
		catch (err) { console.warn("Stonetop | relationship map could not update the party board", err); }
		// AND THE VILLAGE ONTO THE MAP'S OWN BOARD, last and in its own try/catch for the same
		// reason: a steading that cannot be read must not cost the map its party board or its pages.
		try { await this._syncVillagePage(); }
		catch (err) { console.warn("Stonetop | relationship map could not seat the village", err); }
		// AND THE LINES NOTHING CAN BRING BACK, rubbed out of the flag: one end gone in a race between
		// two players, hidden on every read and kept for ever. See `pruneDeadPatch` for why only lines.
		try { await this._pruneDead(); }
		catch (err) { console.warn("Stonetop | relationship map could not tidy its boards", err); }
	}

	/**
	 * One write per board that carries dead lines, by ONE client only, never through the undo: the
	 * primary GM, or with no GM connected one of the board's connected owners (`actsForDocument`).
	 *
	 * ALL SENT AT ONCE, since every board is its own document, through relmap-faces.js `writeBoards`:
	 * a board that refuses is warned about by name and the rest are still tidied. It never throws, so
	 * `_seedPages`' catch is left for anything else going wrong on the way.
	 */
	async _pruneDead() {
		const writes = [];
		// Through `everyBoard`, so a version 1 map, whose board is the entry's own flag, is tidied too.
		for (const page of everyBoard(this.entry ? [this.entry] : [])) {
			if (!page.isOwner || !actsForDocument(page)) continue;
			// ⚠ THE RAW FLAG, not `readGraph`, which has already hidden what is to be rubbed out.
			const raw = page?.getFlag?.(SYSTEM_ID, RELMAP_FLAG);
			if (!raw) continue;
			const prune = pruneDeadPatch(raw);
			if (prune) writes.push([page, prune]);
		}
		await writeBoards(writes, { why: "to tidy away its dead lines" });
	}

	/**
	 * Make or top up the board called "The Party".
	 *
	 * ⚠ THE ONE PLACE THIS WINDOW READS ANYTHING BUT THE MAP, and it is what the whole feature was
	 * asked for: "I don't want to have to manually add the party members. I want them to
	 * automatically be on their own sheet named The Party." So the party seat themselves on a board
	 * of their own, with an arrow for every introduction answer that names another of them.
	 *
	 * ⚠ THE CHRONICLE'S OWN STORE, `introductionsAnswers`, and NOT the PC flags underneath it.
	 * Those flags are where a player types; the primary GM harvests them into this setting, and the
	 * Chronicle's pages are compiled from the setting. Reading the flags instead would draw a line
	 * for an answer still being typed, and the board would show a bond the Chronicle page beside it
	 * does not.
	 *
	 * ⚠ `getObjectSetting` AND NOT `getSetting`, which THROWS on a key a world never registered. A
	 * throw here is not one missing line: it is inside `_render`, so it is a window that will not
	 * open, on a world whose only fault is that it never ran the introductions.
	 *
	 * THROUGH `partyCharacters()`, the same reader every other part of this system uses, so nothing
	 * here can form a second opinion about who the player characters are.
	 *
	 * ⚠ THE PRIMARY GM AND NOBODY ELSE, which is a RACE guard and the one thing here that is not
	 * obvious. This runs unasked, on open, on every client that may edit -- and the ids it mints are
	 * fresh each time. Two people opening the map in the same minute after a new answer was recorded
	 * would each work out the same missing line, mint a different id for it, and both write: two
	 * copies of one answer, and no way afterwards to tell which to rub out. The first page's own
	 * create race is survivable because it costs one duplicate tab once ever; this one would keep
	 * costing, every time the Chronicle grew.
	 *
	 * The same guard the harvest itself runs under (dialogs/IntroductionsDialog.js), and for the
	 * same reason: `introductionsAnswers` is a world setting only the primary GM writes, so the
	 * board that follows it belongs to the same client. A player opening the map sees whatever the
	 * GM's client has already put there, which on any table where the GM has opened the map once is
	 * all of it.
	 */
	async _syncPartyPage() {
		// ⚠ THE GUARD IS UNCONDITIONAL, because the automatic pass is now the only pass. This runs
		// on open on every client that may edit and mints fresh ids, so two people opening the map
		// in the same minute would each write the same missing line under a different id.
		if (!isPrimaryGM()) return null;
		const pcs = this._partyReaders();
		const said = await syncPartyPage(
			this.entry, pcs, introRegards(pcs, getObjectSetting("introductionsAnswers")),
		);
		if (!said) return null;
		// SAID OUT LOUD, and it is worth saying even though nobody asked: a tab appearing by itself,
		// or lines arriving on a board somebody is not looking at, is a change to a shared document
		// that nobody pressed a button for.
		notifyNear(this, "info", format("stonetop.relmap.pages.partySeeded", {
			name: said.page?.name ?? localize("stonetop.relmap.pages.party"),
			people: said.addedPeople,
			lines: said.addedLines,
		}));
		return said;
	}

	/**
	 * The party, in the shape everything that reads the introductions wants them in.
	 *
	 * ONE SPELLING, and through `partyCharacters()` like everything else: three readers with three
	 * ideas of who the player characters are is three boards that disagree. The `slug` is what a
	 * stored question INDEX is an index into, so it travels with them. (It was shared with the
	 * answer matcher until that button was taken off this window; the party board's own seeding is
	 * what reads it now.)
	 */
	_partyReaders() {
		return (partyCharacters() ?? []).map(actor => ({
			id: actor.id, uuid: actor.uuid, name: actor.name, img: actor.img ?? "",
			slug: playbookSlug(actor),
		}));
	}

	/**
	 * Seat the steading's residents on this map's village board.
	 *
	 * ⚠ THE PRIMARY GM ALONE ON THE AUTOMATIC PASS, the guard `_syncPartyPage` explains at length
	 * and for the identical reason: this runs unasked on open on every client that may edit, and it
	 * mints a fresh id per person, so two people opening the map in the same minute would each seat
	 * the whole village under different ids and the board would hold everybody twice. ASKED, it is
	 * one person pressing one button and watching the count come back.
	 *
	 * THE RESIDENTS AND NOBODY ELSE, off the steading's own roster. Neighbours are a different list
	 * on that sheet and are added by hand from the chooser, which is where the reader can see which
	 * list somebody is on before they put them anywhere.
	 */
	async _syncVillagePage() {
		if (!isPrimaryGM()) return null;
		const steading = getStonetopSteadingActor();
		const residents = steadingListActors("residents", steading)
			.map(actor => ({ uuid: actor.uuid, name: actor.name, img: actor.img ?? "" }));
		if (!residents.length) return null;
		const said = await syncVillagePage(this.entry, residents);
		if (!said) return null;
		// SAID OUT LOUD EITHER WAY. A dozen faces arriving on a shared board that somebody else is
		// looking at is a change nobody pressed a button for, and the count is how they know what
		// happened rather than that the map broke.
		notifyNear(this, "info", format("stonetop.relmap.pages.villageSeeded", {
			name: said.page?.name ?? "",
			people: said.addedPeople,
		}));
		return said;
	}

	/** The DOM id of one page's tab. Per WINDOW, not per page: two maps can be open at once, and an
	 * id repeated across two windows is an `aria-labelledby` pointing at the wrong board. */
	_pageTabId(pageId) {
		return `${this.id}-page-${pageId}`;
	}

	/**
	 * THE STRIP, as markup.
	 *
	 * Built here rather than in the template for the reason the board is: it is
	 * written twice — once by the render and once by a repaint, when somebody at the far end of the
	 * table has added or renamed a board — and only one of those two writers can use Handlebars. So
	 * the window builds the string and the template drops it in whole.
	 *
	 * ⚠ WHICH MEANS THE ESCAPING IS OURS. A page name is text somebody at this table typed.
	 *
	 * A MAP STILL ON VERSION 1 GETS ONE TAB NAMED AFTER ITSELF. It has no pages — its board is on
	 * the entry — and an empty strip above a board full of people reads as a window that has lost
	 * something. The tab carries no id, so pressing it does nothing, which is right: there is
	 * nowhere else to go. A reader who may edit will not see this for longer than one render, since
	 * `_ensurePage` is converting the map underneath them as they look at it.
	 *
	 * ROVING TABINDEX, so the strip is ONE tab stop with arrow keys inside it rather than one stop
	 * per board. On a map with eight pages the other spelling puts eight stops between the bar and
	 * the board for every reader who moves by keyboard.
	 *
	 * ⚠ A TAB SAYS THE BOARD'S NAME AND NOTHING ELSE. It briefly carried an eye in front of the
	 * names of the boards the players could see, and that was one mark too many: every board starts
	 * hidden, so what the mark actually did was put a second glyph on a row whose whole job is to
	 * say WHICH BOARD IS UP, competing with the underline that answers that. Where a board stands is
	 * the eye in the tools beside the strip, which is one place and not eight. (This also means the
	 * strip's markup does not change when a board is hidden or shown, which `_paintPages` has to
	 * know: see the note at the top of it.)
	 *
	 * AND A TAB CAN BE PICKED UP AND PUT DOWN SOMEWHERE ELSE, on a map with more than one board, for
	 * a reader who may edit it. `draggable` is written here rather than set on the elements
	 * afterwards for the reason everything else about a tab is: this markup is written twice, and an
	 * attribute added by hand after the render would be missing from every tab a repaint replaced.
	 * The order itself is the table's and not this reader's, so it is stored on the documents (see
	 * `moveMapPage`); the keyboard's way to the same thing is Ctrl and an arrow, in `_onPageKey`.
	 */
	_pageTabs(pages, chosen, { canOrder, legacy } = {}) {
		// WHATEVER THE CALLER DID NOT HAND IN IS READ OFF THE BOARD, RESOLVED ONCE FOR ALL OF IT. A pass that
		// has already resolved the board hands in all four; each used to default to a walk of the strip of
		// its own, so a bare call walked it four times.
		let resolved = null;
		const board = () => (resolved ??= this._boardState);
		pages ??= board().pages;
		chosen ??= board().page?.id ?? "";
		canOrder ??= this._mayArrange(board());
		legacy ??= board().kind === "legacy";
		// The system's one audited escaper (utils/strings.js), not foundry.utils.escapeHTML: same
		// five-character map, and Foundry-free, which is what lets the tests exercise this method.
		const esc = escHtml;
		// ⚠ THE ONE TAB WITH NO BOARD BEHIND IT IS A VERSION 1 MAP'S ALONE, whose board really is on
		// the entry. A collection with no maps in it gets no tab at all: a tab named after the
		// collection would read as a map somebody made, which is exactly what nobody did.
		const rows = pages.length
			? pages.map(page => ({ id: page.id, name: page.name }))
			: legacy
				? [{ id: "", name: this.entry?.name ?? localize("stonetop.relmap.untitled") }]
				: [];
		// It takes two boards to have an order, and the one tab a version 1 map gets is not a board
		// at all -- it names the map, carries no id, and there is nowhere to put it.
		const drag = canOrder && pages.length > 1
			// ⚠ AND THE SENTENCE THAT SAYS HOW, ON EVERY TAB. It hung off the strip, which never takes the
			// focus -- the tabs do, one at a time -- and a screen reader reads out the description of the
			// thing focused and not of its parent, so the one keyboard route to reordering was never
			// announced to the reader it was written for.
			? ` draggable="true" aria-describedby="${esc(this._pageOrderHintId())}"`
			: "";
		return rows.map(row => {
			const on = row.id === chosen;
			return `<button type="button" class="stonetop-relmap-page${on ? " is-current" : ""}"`
				+ ` role="tab" id="${esc(this._pageTabId(row.id))}"`
				+ ` aria-selected="${on ? "true" : "false"}" tabindex="${on ? "0" : "-1"}"${drag}`
				+ ` data-relmap-page="${esc(row.id)}">${esc(row.name)}</button>`;
		}).join("");
	}

	/** The id of the sentence saying how the maps are put in order. See `_pageTabs`. */
	_pageOrderHintId() {
		return `${this.id}-page-order`;
	}

	/**
	 * THE EYE: whether it is there at all, what it shows, and what it says.
	 *
	 * ONE DERIVATION AND TWO WRITERS OF IT, the shape `_chrome` keeps and for the same reason. Every
	 * part of this changes without a render — the GM presses the button, or a second GM presses
	 * theirs, or the reader moves to another board — so a render spelling it one way and a repaint
	 * another would leave the wrong one right until something else forced a full render.
	 *
	 * ⚠ THE GLYPH SAYS WHERE THE BOARD STANDS AND THE HINT SAYS WHAT PRESSING DOES, which is the
	 * only pairing that reads correctly on a control that is both a state and a switch. An open eye
	 * on a shown board, a struck one on a hidden board; the sentence under the pointer names the
	 * outcome, as every button in this system does.
	 */
	_seenTool(page = this.mapPage) {
		const dark = isMapPageHidden(page);
		return {
			// ⚠ THE BUTTON IS ALWAYS IN THE MARKUP AND HIDDEN WHEN IT DOES NOT APPLY, for the reason
			// the delete button beside it is: a repaint can only write onto what a render left
			// standing, and behind an `{{#if}}` this control would exist only on the maps that
			// already had a board when the window last rendered.
			pageHideOn: this.canHidePages && !!page,
			pageHidden: dark,
			pageHideIcon: dark ? "fa-eye-slash" : "fa-eye",
			pageHideHint: localize(
				dark ? "stonetop.relmap.pages.showHint" : "stonetop.relmap.pages.hideHint",
			),
		};
	}

	/**
	 * Write the strip again after a repaint, and only when it has actually changed.
	 *
	 * THE GUARD IS THE POINT, not an optimization. This runs on every repaint — which is every time
	 * anybody at the table moves a portrait — and rewriting the strip's markup destroys the element
	 * the reader may have their keyboard focus on, mid arrow-key walk along the tabs. Compared as
	 * the STRING it was built from.
	 */
	_paintPages(board = this._boardState) {
		// ⚠ THE EYE IS WRITTEN BEFORE THE GUARD, AND THAT IS LOAD-BEARING. Hiding or showing a board
		// leaves the strip's markup untouched — a tab says the board's name and nothing about who
		// can see it (`_pageTabs`) — so the string comparison below returns before anything else
		// runs, and the glyph would go on saying "the table can see this" over a board the GM had
		// just taken back. It was briefly safe under the guard, when a tab carried a mark of its
		// own; the mark is gone and this is what the guard no longer covers.
		// RESOLVED ONCE FOR THE WHOLE PASS, the same hoist `getData` makes and for the same reason.
		// `mapPages` filters the entry's pages by what this reader may see and sorts them, and
		// `mapPage` walks that again; the eye, the tabs, the panel's label and the delete button
		// between them were asking five times over for the same two answers, on a method that runs
		// on every page created, deleted, renamed or shown at the table, per open board. A caller that
		// has just resolved the board for a question of its own hands that one in.
		const { pages, page } = board;
		// The third of them, asked of the board already resolved: it decides whether the tabs can be
		// picked up AND whether there is a board to rub out (`_mayArrange`).
		const mine = this._mayArrange(board);
		this._paintSeen(page);
		const strip = this._root?.querySelector(".stonetop-relmap-pages-strip");
		if (!strip) return;
		const tabs = this._pageTabs(pages, page?.id ?? "", { canOrder: mine, legacy: board.kind === "legacy" });
		if (tabs === this._pagesSaid) return;
		this._pagesSaid = tabs;
		strip.innerHTML = tabs;
		// The board is the panel for whichever tab is now selected, and which tab that is can have
		// changed without a render: somebody else deleting the page this reader was on moves them.
		const view = this._root?.querySelector(".stonetop-relmap-view");
		if (view) view.setAttribute("aria-labelledby", this._pageTabId(page?.id ?? ""));
		// Whether there is a board to rub out at all depends on how many there are, which is exactly
		// what has just changed. The last one may go too.
		const drop = this._root?.querySelector("[data-relmap-action=\"pagedelete\"]");
		if (drop) drop.hidden = !(mine && pages.length > 0);
	}

	/**
	 * Write the eye onto the button a repaint left standing.
	 *
	 * ⚠ CALLED FROM `_paintPages` AHEAD OF ITS GUARD, never under it. The guard compares the strip's
	 * markup, and a tab says the board's name and nothing about who can see it, so hiding or showing
	 * a board changes nothing the guard can notice. See the note at the top of that method.
	 *
	 * IT WRITES THE WHOLE BUTTON EVERY TIME rather than only what changed. Nothing here costs
	 * anything worth counting, and a writer that skipped a part is a part settled in one of the two
	 * writers only, which is the fault `_chrome` carries its own warning about.
	 *
	 * THE HINT IS THE LABEL, so both attributes take the same sentence. A tooltip that said one
	 * thing to a pointer and another to a screen reader would be two controls wearing one glyph.
	 */
	_paintSeen(page = this.mapPage) {
		const eye = this._root?.querySelector("[data-relmap-action=\"pagehide\"]");
		if (!eye) return;
		const said = this._seenTool(page);
		eye.hidden = !said.pageHideOn;
		eye.dataset.tooltip = said.pageHideHint;
		eye.setAttribute("aria-label", said.pageHideHint);
		eye.classList.toggle("is-hidden-board", said.pageHidden);
		const icon = eye.querySelector("i");
		if (icon) icon.className = `fas ${said.pageHideIcon}`;
	}

	/**
	 * Show another board of this map.
	 *
	 * NOT AN EDIT, and not gated: a reader who may only look still gets to look at every page. It
	 * writes nothing anybody else can see, and only this client's own note of where it left off
	 * (relmap/relmap-last.js) — which page somebody is on is theirs, and two people at one table
	 * reading different pages of one map is the ordinary case rather than a conflict.
	 *
	 * A FULL RENDER, unlike the repaint a live change gets, and this is the one place that is right:
	 * a different board is a different sheet with a different shape, so the surface has to be
	 * rebuilt and re-fitted. There is no zoomed-into corner to protect here, because the corner
	 * belonged to the board being left.
	 */
	showPage(id, { said = null } = {}) {
		const want = String(id ?? "");
		if (!want) return;
		// ⚠ ALREADY UP IS NOTHING TO DO ONLY WHEN THERE IS NOTHING TO SAY. The first map added to a
		// collection that had none is the board `mapPage` falls to the moment it exists, so `_addPage`
		// finds it current before it gets here -- and its news, and the focus on its new tab, still
		// have to land. A press on the tab already up stays a press that does nothing.
		if (want === this.mapPage?.id && !said) return;
		const page = getMapPage(this.entry, want);
		if (!page) return;
		// ⚠ FIRST, AND BEFORE `_pageId` MOVES. A nudge or a caption still waiting on its debounce
		// belongs to the board being LEFT, and written a line later it would land on the one being
		// arrived at — moving a portrait on a page the reader never touched, by an id that very
		// likely names nobody there. See `_leaveBoard`.
		this._leaveBoard();
		this._pageId = want;
		// All three point at the board being left, and `_lightPerson` and `_armRemove` would only
		// have to throw what they name away.
		this._lit = null;
		this._armed = "";
		this._pendingSync = false;
		// "Showing the Millers" for an ordinary switch, and whatever the caller has to say instead
		// where arriving at the board is the second half of something else it did. `_addPage` is the
		// one so far, and "the Millers has been added" is news where "showing" is not.
		this._sayOnRender = said ?? format("stonetop.relmap.pages.now", { name: page.name });
		this._focusOnRender = `[data-relmap-page="${want}"]`;
		this.render();
	}

	/**
	 * Move focus along the strip with the arrow keys, and the TAB ITSELF with Ctrl and an arrow.
	 *
	 * MOVES FOCUS ONLY; the space bar or Enter is what actually switches board, because a `<button>`
	 * already does that. The other spelling — selecting on every arrow key — is a render per
	 * keypress, and each render throws away the very element the reader is arrowing from.
	 *
	 * ⚠ CTRL AND AN ARROW IS THE KEYBOARD'S WAY TO REORDER, and it is not a convenience. Dragging a
	 * tab is a gesture a pointer can make and a keyboard cannot, and there is a reader at this table
	 * working at a screen magnifier for whom a drag across a scrolling strip is the hardest thing
	 * the window could ask for. So the drag is one way in and this is the other, both writing the
	 * same order to the same documents. It is CTRL and not Alt, which is the browser's own back and
	 * forward, and the tab keeps its focus across the move so a second press carries on from where
	 * the first left off.
	 */
	_onPageKey(ev) {
		const steps = { ArrowLeft: -1, ArrowRight: 1 };
		const step = steps[ev.key];
		if (step === undefined && ev.key !== "Home" && ev.key !== "End") return;
		const tabs = Array.from(this._root?.querySelectorAll("[data-relmap-page]") ?? []);
		const from = tabs.indexOf(ev.target);
		if (from < 0 || tabs.length < 2) return;
		if (step !== undefined && (ev.ctrlKey || ev.metaKey)) {
			ev.preventDefault();
			// One place along, said as the tab it comes to rest in FRONT of, which is the one
			// spelling that also covers the far end (nothing to be in front of, so: null).
			// Leftwards that is the tab it is passing; rightwards it is the one past that.
			const to = from + step;
			if (to < 0 || to >= tabs.length) return;
			const before = step < 0 ? tabs[to] : tabs[to + 1];
			this._movePage(tabs[from].dataset.relmapPage, before?.dataset?.relmapPage ?? null);
			return;
		}
		ev.preventDefault();
		const to = ev.key === "Home" ? 0
			: ev.key === "End" ? tabs.length - 1
				: (from + step + tabs.length) % tabs.length;
		for (const tab of tabs) tab.tabIndex = -1;
		tabs[to].tabIndex = 0;
		tabs[to].focus?.();
	}

	// ── Putting the boards in an order ──────────────────────────────────────
	//
	// TWO WAYS IN AND ONE WRITER. A tab can be dragged along the strip, or moved with Ctrl and an
	// arrow key, and both come down to the same sentence: this board goes in front of that one.
	// `moveMapPage` (relmap/relmap-doc.js) does the arithmetic and the write; everything here is
	// about the gesture, the mark under the pointer, and what the reader is told afterwards.
	//
	// ⚠ THE ORDER IS THE TABLE'S, not this reader's. It is written to the pages themselves, so a tab
	// dragged here moves on every open window at the table, which is the whole reason it is worth
	// doing: two people talking about "the third tab" have to mean the same one. (Which board a
	// reader is STANDING on stays theirs alone. See `showPage`.)

	/**
	 * Put a board somewhere else on the strip, and say where it landed.
	 *
	 * THE STRIP IS REPAINTED HERE RATHER THAN LEFT TO THE HOOK. The write does broadcast, and every
	 * other client's `updateJournalEntryPage` will repaint their strip from it — but this client's
	 * own hook fires from the same round trip, and a reader who has just dragged a tab must not
	 * watch it snap back for the length of one. `_paintPages` is guarded on the markup, so the
	 * hook's own pass a moment later costs a string comparison and returns.
	 *
	 * AND THE MOVED TAB KEEPS THE FOCUS, which is the whole of the keyboard story: the repaint
	 * replaces every element in the strip, including the one the reader is holding with Ctrl still
	 * down, so without this a second press would arrive at nothing.
	 *
	 * ⚠ AND IT ANSWERS FOR ITS OWN FAILURE, because one of its two callers cannot. The write is a
	 * round trip to the server and can be refused — permission withdrawn mid-session, the page
	 * deleted by someone else — and Ctrl-and-an-arrow does not wait for it (the keyboard must not
	 * block on a network write), so a rejection there had nowhere to go but an unhandled promise,
	 * with the reader left looking at a strip that did not move and told nothing at all. Caught
	 * here rather than at each call site: there are two gestures and one writer, and the writer is
	 * where the sentence "it could not be moved" belongs.
	 */
	async _movePage(movedId, beforeId = null) {
		if (!movedId || !this._mayArrange(this._boardState)) return false;
		try {
			if (!await moveMapPage(this.entry, movedId, beforeId)) return false;
		} catch (err) {
			console.error("Stonetop | could not move the page", err);
			notifyNear(this, "warn", localize("stonetop.relmap.pages.moveFailed"));
			// Said as well as shown: a reader on a magnifier is looking at the tab they just tried
			// to move, not at the corner of the screen a notification appears in.
			this._announce(localize("stonetop.relmap.pages.moveFailed"));
			return false;
		}
		this._paintPages();
		this._focusTab(movedId);
		const pages = this.mapPages;
		const at = pages.findIndex(page => page.id === movedId);
		if (at < 0) return true;
		// WHERE IT IS NOW, in the terms a reader who cannot see the strip can act on: not "moved",
		// which says only that something happened, but which place of how many it came to rest in.
		this._announce(format("stonetop.relmap.pages.moved", {
			name: pages[at].name, index: at + 1, count: pages.length,
		}));
		return true;
	}

	/** Put the keyboard back on one tab after the strip has been rewritten, carrying the roving
	 * tabindex with it: the moved tab is not necessarily the SELECTED one, so the single open stop
	 * has to move to it or the reader's next Tab press would leave the strip entirely. */
	_focusTab(id) {
		const tabs = this._pageTabEls();
		const want = tabs.find(tab => tab.dataset?.relmapPage === id);
		if (!want) return;
		for (const tab of tabs) tab.tabIndex = -1;
		want.tabIndex = 0;
		want.focus?.();
	}

	/**
	 * Take hold of a tab.
	 *
	 * ⚠ THE ID IS REMEMBERED ON THE WINDOW as well as written into the `dataTransfer`, because the
	 * two answer different questions. The transfer is for anybody else who might catch this drag;
	 * the field is how the three handlers below tell OUR drag from an actor being dragged across
	 * the strip on its way to the board, which must not be marked up as though it could be dropped
	 * between two tabs. Something has to be written into the transfer all the same, or Firefox
	 * declines to start the drag at all.
	 */
	_onPageDragStart(ev) {
		const tab = ev.target?.closest?.("[data-relmap-page]");
		this._dragPage = "";
		this._dragOver = "";
		if (!tab || tab.draggable === false || !tab.dataset?.relmapPage) return;
		this._dragPage = tab.dataset.relmapPage;
		if (ev.dataTransfer) {
			ev.dataTransfer.effectAllowed = "move";
			ev.dataTransfer.setData("text/plain", this._dragPage);
		}
		tab.classList?.add?.("is-dragging");
	}

	/**
	 * Where a drop would land, marked on the tab it would land against.
	 *
	 * `preventDefault` is what makes the strip a drop target at all, and it is deliberately NOT
	 * called for a drag that did not start here: an actor crossing the strip on its way to the board
	 * belongs to the board underneath.
	 *
	 * ⚠ THE MARK IS ONLY REWRITTEN WHEN IT WOULD SAY SOMETHING DIFFERENT. This fires continuously
	 * for as long as the pointer is over the strip, and the pointer spends nearly all of that time
	 * on the same half of the same tab; a walk of every tab per event, to take off marks that were
	 * not there and put back the one that was, is a class thrashed sixty times a second under a
	 * reader's hand for no visible change at all.
	 */
	_onPageDragOver(ev) {
		if (!this._dragPage) return;
		const tab = ev.target?.closest?.("[data-relmap-page]");
		if (!tab) return;
		ev.preventDefault();
		if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
		const before = this._dropIsBefore(tab, ev.clientX);
		const spot = `${tab.dataset.relmapPage}:${before ? "before" : "after"}`;
		if (spot === this._dragOver) return;
		this._dragOver = spot;
		for (const other of this._pageTabEls()) {
			other.classList?.remove?.("is-drop-before", "is-drop-after");
		}
		// Nothing is marked on the tab in the reader's own hand: dropping a board onto itself is
		// where it already is, and a mark there would promise a move that cannot happen.
		if (tab.dataset.relmapPage === this._dragPage) return;
		tab.classList?.add?.(before ? "is-drop-before" : "is-drop-after");
	}

	/**
	 * Let go.
	 *
	 * WHICH SIDE OF THE TAB THE POINTER IS ON decides where it lands, rather than which way along
	 * the strip it came from. A tab dropped on the left half of another goes in front of it and on
	 * the right half behind it, which is what the mark drawn under the pointer has been promising
	 * for the whole of the drag; deciding it by direction instead makes the same drop mean two
	 * different things depending on where the reader started.
	 */
	async _onPageDrop(ev) {
		const moved = this._dragPage;
		const tab = ev.target?.closest?.("[data-relmap-page]");
		this._clearPageDrag();
		if (!moved || !tab) return;
		ev.preventDefault();
		const before = this._dropIsBefore(tab, ev.clientX)
			? tab
			: tab.nextElementSibling?.closest?.("[data-relmap-page]") ?? null;
		await this._movePage(moved, before?.dataset?.relmapPage ?? null);
	}

	/** Is the pointer on the front half of this tab? Its middle, and not its edges: a tab is as wide
	 * as its name, so a fixed margin either side would leave the shortest ones with no front half at
	 * all. Rects are unavailable under the test harness, where the answer is "in front", which is
	 * what a drop with no geometry to go on should mean. */
	_dropIsBefore(tab, clientX) {
		const box = tab?.getBoundingClientRect?.();
		if (!box?.width || !Number.isFinite(clientX)) return true;
		return clientX < box.left + (box.width / 2);
	}

	/** Every tab in the strip, as elements. */
	_pageTabEls() {
		return Array.from(this._root?.querySelectorAll("[data-relmap-page]") ?? []);
	}

	/** Put every mark the drag left away again. Called from the drop AND from `dragend`, because a
	 * drag abandoned outside the strip never reaches a drop and would otherwise leave a tab faded
	 * out for the rest of the session. */
	_clearPageDrag() {
		this._dragPage = "";
		this._dragOver = "";
		for (const tab of this._pageTabEls()) {
			tab.classList?.remove?.("is-dragging", "is-drop-before", "is-drop-after");
		}
	}

	/**
	 * Add a board to this map, and go to it.
	 *
	 * OPENED ON, not merely created. A new page appears at the end of a strip the reader may not
	 * even be looking at the end of, and one that is made but not shown is a button whose only
	 * visible effect is a tab lighting up somewhere off-screen.
	 */
	async _addPage() {
		const name = await this._askPageName(
			localize("stonetop.relmap.pages.newTitle"),
			localize("stonetop.relmap.pages.new"),
			"",
		);
		if (name === null) return;
		const page = await createMapPage(this.entry, name);
		if (!page) {
			notifyNear(this, "warn", localize("stonetop.relmap.pages.failed"));
			return;
		}
		// Through the ordinary switch, which already drops the focus and the highlight, lands any
		// unwritten nudge on the board being left, and puts the reader's keyboard focus on the new
		// tab. Only what it SAYS differs: this is news, not navigation.
		this.showPage(page.id, {
			said: format("stonetop.relmap.pages.added", { name: page.name }),
		});
	}

	/**
	 * Hide the board that is up from the players, or show it to them.
	 *
	 * NOT ASKED FIRST, and that is the whole difference between this and the delete beside it.
	 * Nothing is destroyed and nothing is lost: the board, its people and every line on it are
	 * exactly where they were, and one more press puts the map back the way it was. A confirm on a
	 * control whose entire cost is one more click is a confirm a GM learns to dismiss without
	 * reading, which is how the confirms that matter stop working.
	 *
	 * SAID OUT LOUD, because the visible change is small and lands somewhere the presser is not
	 * looking: the glyph swaps, and a mark appears on a tab whose name their eye is not on. What
	 * actually changed is who at the table can see this board, which is worth a sentence.
	 *
	 * ⚠ NOTHING IS RE-RENDERED HERE. The write broadcasts, and the page's own update hook is what
	 * repaints the strip and the eye — one path, whether the board was hidden from this window or
	 * from a second GM's. A render here would race it and throw away the live region this speaks
	 * into.
	 */
	async _hidePage() {
		const page = this.mapPage;
		if (!page || !this.canHidePages) return;
		const dark = !isMapPageHidden(page);
		if (!await setMapPageHidden(page, dark)) return;
		this._announce(format(
			dark ? "stonetop.relmap.pages.hidden" : "stonetop.relmap.pages.shown",
			{ name: page.name },
		));
	}

	/*
	 * ⚠ NO TITLE-BAR BUTTONS. "Rename map" and "Delete map" stood here, acting on the whole
	 * JournalEntry, and were removed at the user's request: a Stonetop world has one map, and the
	 * page strip's own pen and trash (`_renamePage`, `_removePage`) are the naming and rubbing out
	 * this window offers. With the map's rows also out of the Journal sidebar
	 * (hooks/journal-directory-maps.js), nothing renames or deletes a whole map, on purpose.
	 */

	/**
	 * The window's one "are you sure", asked twice: dropping a board, and taking somebody off one.
	 *
	 * ONE SHELL, because both are the same question, asked through the system's own confirm
	 * (utils/ask-with-buttons.js#confirmOutcome), which keeps the parts that must not drift: the
	 * themed classes that give the dialog our chrome at all, and a dismissed window meaning "no"
	 * instead of throwing. The buttons NAME the outcome rather than answering a question the reader
	 * has to hold in their head, and the affirmative one is first, which is this system's order
	 * everywhere. Enter presses it, as it always has here.
	 *
	 * `danger` wears the destructive skin (styles/stonetop.css), which is for dropping a board: that
	 * destroys work nobody can get back, while removing a person is undoable and so is not red.
	 *
	 * @param {{title: string, body: string, confirm: string, cancel: string, danger?: boolean}} q
	 * @returns {Promise<boolean>} Whether the reader pressed the affirmative button.
	 */
	async _confirm({ title, body, confirm, cancel, danger = false }) {
		const go = await confirmOutcome({
			title,
			content: `<p>${escHtml(body)}</p>`,
			yes: { label: confirm, ...(danger ? { className: "stonetop-dialog-btn--danger" } : {}) },
			no: { label: cancel },
			defaultYes: true,
			// Where the reader is working: a map popped out onto a second screen asks there.
			here: true,
		});
		return go === true;
	}

	/**
	 * The title bar's own presses, IN FRONT OF CLOSE, in this order, as one run:
	 *  • SAVE PICTURE, of the map that is up, for everybody, a reader who may only look included: it
	 *    writes nothing to the map. Not on the strip of tabs with the board's own tools, because a
	 *    reader who may only look at a collection of one map gets no strip at all.
	 *  • POP OUT, on a core that can (v14): the map in a browser window of its own, to put on a second
	 *    screen. Core offers its own windows this from their header; the map is AppV1, which core never
	 *    offers it to, so it is offered here, just in front of Close as core's own sits.
	 * Neither is on the steading sheet's tab, whose board is a panel with no title bar
	 * (RelationshipMapPanel): its way out to this window is where they are.
	 */
	_getHeaderButtons() {
		const buttons = super._getHeaderButtons();
		const closeAt = buttons.findIndex(button => button.class === "close");
		buttons.splice(closeAt < 0 ? buttons.length : closeAt, 0, {
			label: localize("stonetop.relmap.window.picture"),
			class: "stonetop-relmap-map-picture",
			icon: "fas fa-camera",
			onclick: () => this._savePicture(),
		}, ...(canDetach() ? [{
			...this._detachControl(),
			class: "stonetop-relmap-map-detach",
			onclick: () => this._toggleDetached(),
		}] : []));
		return buttons;
	}

	/** The pop-out button's words and glyph, for whichever way it would move the window now. */
	_detachControl() {
		return this._relmapHost
			? { label: localize("stonetop.relmap.window.attach"), icon: "fas fa-arrow-down-to-square" }
			: { label: localize("stonetop.relmap.window.detach"), icon: "fas fa-arrow-up-right-from-square" };
	}

	/**
	 * Say the other way on the pop-out button. AppV1 draws its header once, as the window opens, so
	 * the button is rewritten in place rather than redrawn.
	 */
	_paintDetachButton() {
		const button = this.element?.[0]?.querySelector?.(".window-header .stonetop-relmap-map-detach");
		if (!button) return;
		const { label, icon } = this._detachControl();
		button.querySelector("i")?.setAttribute("class", icon);
		for (const node of [...button.childNodes]) if (node.nodeType === 3) node.remove();
		button.append(label);
	}

	/**
	 * Pop the map out into a browser window of its own, or put it back in the main one.
	 *
	 * ⚠ NOTHING IS AWAITED BEFORE `detachApp`: the browser allows the new window only inside the click
	 * that asked for it (utils/detached-window.js).
	 *
	 * THEN DRAWN AGAIN, which is what makes the board work where it now is. Everything the board
	 * listens to beyond its own elements -- the keys for undo, Shift during a resize, Escape during a
	 * drag, the window's size -- was wired to the document it was in, and a render wires it all again
	 * to the one it is in now (utils/detached-window.js says why that is not the same thing).
	 */
	_toggleDetached() {
		if (this._relmapHost) {
			attachApp(this);
			this._paintDetachButton();
			return this.render();
		}
		return detachApp(this).then(win => {
			if (!win) return;
			this._paintDetachButton();
			this.render();
		});
	}

	/**
	 * Save the map that is up as a PNG: the board as this reader sees it (their dials, their theme,
	 * captions on or off), at 1:1 and twice the pixels, cropped to what is on it. See
	 * utils/board-picture.js for how, and for what is left out.
	 *
	 * ONE AT A TIME: a second press while the first is still drawing is not queued, so an impatient
	 * double-click is one file and not two; it is told the first is still being drawn, and the button
	 * says it is busy (`aria-busy`) until it is. Nothing in the drawing waits for ever
	 * (board-picture.js `FETCH_TIMEOUT_MS`), so it is never busy for good.
	 *
	 * NAMED AT THE PRESS: the file is called what the map was called when it was asked for, not what a
	 * rename that landed while the picture was drawn made it.
	 *
	 * A MINIMISED WINDOW IS OPENED OUT FIRST. Its board is not laid out, so it has no size to measure,
	 * and the picture is of the board as the reader would see it open.
	 */
	async _savePicture() {
		if (this._picturing) {
			notifyNear(this, "info", localize("stonetop.relmap.window.pictureBusy"));
			return;
		}
		if (!this._boardEl()) return;
		const name = pictureFileName([this.entry?.name, this.mapPage?.name], localize("stonetop.relmap.window.pictureName"));
		const button = this.element?.[0]?.querySelector?.(".window-header .stonetop-relmap-map-picture");
		this._picturing = true;
		button?.setAttribute("aria-busy", "true");
		button?.setAttribute("aria-disabled", "true");
		try {
			if (this._minimized) await this.maximize();
			const board = this._boardEl();
			if (!board) return;
			const shot = await takeBoardPicture(board);
			if (!shot) {
				notifyNear(this, "info", localize("stonetop.relmap.window.pictureEmpty"));
				return;
			}
			// From the board's own document, which is the popped-out window's for a map popped out.
			savePictureFile(board.ownerDocument, shot.blob, name);
			this._announce(format("stonetop.relmap.window.pictureSaved", { name }));
			if (shot.missing) {
				notifyNear(this, "warn", format("stonetop.relmap.window.pictureMissing", { count: shot.missing }));
			}
		} catch (err) {
			if (err?.reason === "hidden") notifyNear(this, "warn", localize("stonetop.relmap.window.pictureHidden"));
			else if (err?.reason === "too-large") notifyNear(this, "error", localize("stonetop.relmap.window.pictureTooLarge"));
			else {
				console.error("Stonetop | relationship map: could not save a picture of the map", err);
				notifyNear(this, "error", localize("stonetop.relmap.window.pictureFailed"));
			}
		} finally {
			this._picturing = false;
			button?.removeAttribute("aria-busy");
			button?.removeAttribute("aria-disabled");
		}
	}

	/** Rename the board that is up. The box opens on the name it already has, so a reader fixing a
	 * typo edits rather than retypes. */
	async _renamePage() {
		const page = this.mapPage;
		if (!page) return;
		const name = await this._askPageName(
			localize("stonetop.relmap.pages.renameTitle"),
			localize("stonetop.relmap.pages.renameGo"),
			page.name,
		);
		if (name === null) return;
		if (await renameMapPage(page, name)) {
			this._announce(format("stonetop.relmap.pages.renamed", { name: mapPageName(name) }));
		}
	}

	/**
	 * Delete the board that is up, after asking.
	 *
	 * ASKED WITH THE COUNT IN IT, because this is the one control in the window that destroys work
	 * nobody can get back — a page carries its whole cast and every line on it — and the title
	 * alone, over a board of thirty people, understates what is about to happen. The count is in the
	 * BODY of the question, and the button that commits it is the window's only red one.
	 */
	async _removePage() {
		const page = this.mapPage;
		// ⚠ ASKED BEFORE ANYTHING IS FORGOTTEN, and asked of the collection, as `deleteMapPage` will ask
		// it. The trash is offered on the same rule (`_mayArrangeMaps`), but the collection's ownership can
		// be lowered under an open window, and a refusal found only after `forgetHistory` below had run
		// cost the reader this map's undo for a map that was still there.
		if (!page || !this._mayArrangeMaps()) return;
		const people = Object.keys(readGraph(page).nodes).length;
		// RED: it is the one control here that destroys work nobody can get back, and the
		// footer's other button is a plain "keep". The skin comes from `_confirm`'s `danger`, not a
		// colour typed here.
		const ok = await this._confirm({
			title: localize("stonetop.relmap.pages.deleteTitle"),
			body: format(
				people ? "stonetop.relmap.pages.deleteBodyPeople" : "stonetop.relmap.pages.deleteBody",
				{ name: page.name, count: people },
			),
			confirm: localize("stonetop.relmap.pages.deleteConfirm"),
			cancel: localize("stonetop.relmap.pages.deleteCancel"),
			danger: true,
		});
		if (!ok) return;
		// ⚠ SAID BEFORE THE WRITE, and the window is NOT re-rendered here. The delete's own hook is
		// what moves this reader onto a surviving board and renders — one path, whether the page was
		// deleted from this window or from somebody else's — and that render throws away the live
		// region this would otherwise have spoken into. `_render` says it once the new one is up.
		this._sayOnRender = format("stonetop.relmap.pages.deleted", { name: page.name });
		// ⚠ FORGOTTEN BEFORE THE DELETE, not after, because after it the handle has no uuid to
		// forget it by. Every step in it names a page that is about to stop existing, so pressing
		// undo on the board this reader lands on next would write into nothing.
		forgetHistory(page);
		if (await deleteMapPage(page)) return;
		// Refused, so nothing was written and nothing is going to re-render. The announcement must
		// not be left waiting to be said by the next change somebody else makes.
		this._sayOnRender = null;
	}

	/**
	 * One text field, asking for a page's name.
	 *
	 * Through the shared prompt (dialogs/content-picker.js), which is where the rule about how a
	 * DialogV2 must be handed its content lives. This method used to build the window itself and
	 * got that rule wrong, which is a thrown error inside the constructor and a button that
	 * silently does nothing.
	 *
	 * Hands back null for a cancel and a string for a save, so "" — meaning "saved without typing
	 * anything" — stays tellable from "never mind". `mapPageName` is what turns the empty one into
	 * a name a document will accept.
	 */
	async _askPageName(title, confirm, current) {
		return promptForText({
			title,
			buttonLabel: confirm,
			value: current ?? "",
			placeholder: localize("stonetop.relmap.pages.placeholder"),
		});
	}

	/**
	 * Is this a moment a repaint would interrupt?
	 *
	 * A press held on the board is ASKED OF THE DRAG LAYER (`pressing`) rather than a flag mirrored
	 * here. One source of truth: a flag would have to be cleared on every one of the ways a press can
	 * end, and the one that got missed would wedge the board's live updates off for good with no sign
	 * of why. And the whole press, not only the drag it may become: a repaint landing between the
	 * press and the drag threshold replaced the portrait the drag was about to carry. The layer says
	 * when the press is over (`onPressEnd`), which is what lets the held repaint through.
	 */
	_isBusy() {
		if (this._teardownDrag?.pressing?.()) return true;
		// A nudge not written yet is the same kind of obstruction: a repaint would redraw the
		// portrait at the spot the document still holds, undoing the keys already pressed.
		if (this._pendingNudge.size) return true;
		// And a caption slid along its line and not written either, which a repaint would slide
		// back to wherever the last write left it — in front of the reader still pressing the key.
		if (this._pendingSeat.size) return true;
		// ⚠ AND THAT IS ALL OF IT. There used to be a third obstruction here — "a field has focus" —
		// and it could never fire while collecting two exemptions that each undid a false positive
		// it had created for itself. This window carries one form control, the hide-imported-lines
		// box, and it holds no unsaved writing; the board partial carries none at all. What that
		// guard was written to protect is a half-typed
		// sentence, and there is no sentence to half-type here — a caption is edited in a separate
		// dialog, whose focus is outside this window entirely. Meanwhile a repaint replaces only
		// the BOARD's markup, so the two controls it was stopping for were never at risk, and the
		// things that genuinely are (a focused caption, a focused portrait) it never covered.
		//
		// If a text field ever does land on this bar, the guard to add is an affirmative one about
		// UNSAVED WRITING, not a list of tag names with exceptions carved out of it.
		//
		// ⚠ AND ONE DID: the caption field on the tie bar. So here is that guard, asked exactly the
		// way the paragraph above says to ask it -- about writing the document does not have yet,
		// and never about focus. A reader merely resting in that field obstructs nothing, and the
		// bar writes what it holds within a breath of the last keystroke (TIE_WRITE_DELAY_MS), so
		// this can only ever hold a repaint back for that long. AND THE SAME FOR A GROUP'S NAME, which
		// is held back the same breath before it is written: every bar is asked.
		if (this._bars.some(bar => bar.isWriting())) return true;
		return false;
	}

	/** Flush a repaint that arrived while something was in the way. */
	_flushPendingSync() {
		if (this._pendingSync) this.sync();
	}

	_toggleEmpty(empty) {
		const panel = this._root?.querySelector(".stonetop-relmap-empty");
		if (panel) panel.hidden = !empty;
	}

	// ── Editing ─────────────────────────────────────────────────────────────

	/**
	 * EVERY EDIT THIS WINDOW MAKES, and now the only place that remembers one.
	 *
	 * ⚠ THE HISTORY IS TAKEN HERE AND NOWHERE ELSE, for the reason this funnel exists at all: a
	 * write recorded at the call site is a write somebody adds a tenth of later without recording,
	 * and the cost of that miss is an undo button that skips a change — pressing it takes back the
	 * one BEFORE the one the reader is looking at. Recorded here, a new edit is remembered by
	 * having been written.
	 *
	 * `remember: false` is for the undo and the redo themselves, which are the only writes that
	 * must not become steps of their own. See `_stepHistory`.
	 *
	 * @param {object} patch  a patch from relmap/relmap-store.js.
	 * @param {object} [options]
	 * @param {string} [options.announce]  what to say into the live region, for a reader who cannot
	 *        see the board change.
	 * @param {string} [options.label]  what this change is called when the undo button offers to
	 *        take it back. A short noun phrase: "moving someone", "taking Ordga off".
	 * @param {string} [options.coalesce]  a key naming the GESTURE, where several writes are one.
	 *        See RELMAP_COALESCE_MS in relmap/relmap-history.js.
	 * @param {boolean} [options.remember]  whether this is a change to remember at all.
	 * @param {{kind: "nodes"|"edges", id?: string, ids?: string[]}} [options.onto]  the one person or
	 *        line a leaf write is about, where it is about one, or the several (`ids`) a group move is
	 *        about. See below.
	 * @param {object} [options.graph]  the board as the caller has JUST read it, in the same breath
	 *        (nothing awaited in between), so it is not normalized a second time. Read here otherwise.
	 * @returns {Promise<boolean>}  whether the write landed.
	 */
	_write(patch, options) {
		// ⚠ EVERY WRITE IS KEPT UNTIL IT LANDS, and kept HERE because every edit comes through here: a
		// bar's field, a drag, a nudge, a line drawn or rubbed out. The undo needs it as well as the
		// flushes it asks for. Pressing the footer's Undo blurs a bar's field first, and the blur's flush
		// starts the write and marks the words saved; the undo's own flush then had nothing left to
		// write, peeked at the step BEFORE the label, took that back, and then the label landed and
		// emptied the redo stack. Taken in the same breath as the call, before anything is awaited, and
		// kept by the BOARD'S history, so an undo in another window on this board waits for it too.
		const history = this._history;
		return history.track(this._writeNow(patch, options));
	}

	/** The write itself, once `_write` has taken note of it. */
	async _writeNow(patch, { announce = "", label = "", coalesce = "", remember = true, onto = null, graph: read = null, onFail = null } = {}) {
		if (!patch) return false;
		const doc = this.boardDoc;
		// ⚠ NO BOARD, NO WRITE, AND NOTHING SAID. A collection whose maps have all been rubbed out, or one
		// whose every map is hidden from this reader, has nothing to write to (`boardDoc` is null), and a
		// person added from a chooser that outlived its board was otherwise announced as added with
		// nothing written and nothing to say so.
		if (!doc) return false;
		// ⚠ READ BEFORE THE WRITE. What would put a change back can only be worked out from the
		// board as it stands now — after `applyPatch` the old values are gone. The cost is one
		// extra normalize per edit, which is a fraction of what a repaint already does and only
		// happens on a write the reader made by hand -- and none at all where the caller has just read
		// the board itself to decide what to write (`options.graph`).
		const graph = remember || onto ? read ?? readGraph(doc) : null;
		// ⚠ A CHANGE TO SOMEBODY WHO IS NO LONGER THERE IS NOT WRITTEN. `onto` names the person or the line
		// a leaf write is about, and a leaf written after another reader has taken them off makes them
		// again out of that one field: `normalizeGraph` keeps a node that has nothing but coordinates, so a
		// drag landing a moment after the removal stood a blank, nameless portrait on the board for the
		// whole table (and a caption written onto a rubbed-out line left invisible junk and a dead undo
		// step). Asked of the board the write is about to land on, in the same breath.
		// A write about SEVERAL (`ids`, a group moved together) is refused the same way if any one of
		// them has gone; `_moveNodes` leaves the missing out before it asks, so this is a rail.
		if (onto && !(onto.ids ?? [onto.id]).every(id => graph[onto.kind]?.[id])) {
			// ⚠ AND THE REPAINT THAT TOOK THEM OFF IS LET THROUGH. It was most likely held back by this very
			// write (a bar holding words counts as busy), and nothing else would flush it until the focus
			// left the board: the gone face and its open bar stood there, refusing every keystroke.
			this._flushPendingSync();
			return false;
		}
		const change = remember ? describeWrite(graph, patch) : null;
		// Announced BEFORE the write. The write repaints the board and takes the live region's
		// neighbours with it; announcing afterwards can land on a node already replaced.
		if (announce) this._announce(announce);
		try {
			if (!await applyPatch(doc, patch)) return false;
		} catch (err) {
			// `onFail` is for a caller with its own words for the failure and its own repaint to follow
			// (`_keepForces`), and is handed the error instead: reported here as well, the reader was told
			// twice, and the board redrawn under the forces the caller was about to put back.
			if (onFail) onFail(err);
			else this.reportWriteFailure(localize("stonetop.relmap.noun"), err);
			return false;
		}
		// Every view of this board repaints its buttons off the history's own word that it moved.
		if (change) {
			historyFor(doc).record({
				...change,
				label: label || localize("stonetop.relmap.history.change"),
				coalesce,
			});
		}
		return true;
	}

	/**
	 * PICK UP THE PEN A READER JUST DREW WITH, so the next line on this map starts in it.
	 *
	 * ⚠ TWO RECORDS AND THEY ARE NOT THE SAME RECORD, which is the whole of why this is a method
	 * with a name rather than two lines in a closure.
	 *
	 *  • THE MAP'S, and it is what actually decides: the colour, the stroke and the caption size a
	 *    new line is born in, shared by everybody editing that map, exactly as the table asked. It
	 *    reads what is there before writing, so an unchanged choice -- most presses, the choosers
	 *    being painted on every open of the bar -- broadcasts nothing. See relmap/relmap-pen.js.
	 *  • THIS READER'S OWN SIZE, still, and it is not redundant. That one is flat across every
	 *    world (relmap/relmap-size.js), so it is what a reader on a screen magnifier carries onto a
	 *    map nobody has set a size on yet. `penFor` is where the two meet, and the map wins the
	 *    moment anybody at the table has an answer.
	 *
	 * NEITHER IS AWAITED and neither may hold the line up. The write the reader is actually watching
	 * is the one to the line itself, and a pen that failed to stick is not worth a word over a
	 * colour that landed.
	 */
	_rememberPen(fields) {
		rememberPen(this.entry, fields);
		if ("size" in (fields ?? {})) rememberSize(fields.size);
	}

	// ── Taking a change back ────────────────────────────────────────
	//
	// The stacks themselves are in relmap/relmap-history.js, which opens with why an undo on this
	// board is a reversing WRITE rather than a saved copy of the graph, and why the history is this
	// reader's own rather than the table's.

	/**
	 * This board's history. Asked afresh every time, never held: the reader flicks between boards
	 * with the tab strip, and each of them keeps its own.
	 *
	 * ⚠ UNDERSCORED, like every other member this window adds. A public `history` is a name core
	 * could take for something of its own on any Application subclass, and a collision there is
	 * silent — see the property-collision rule this codebase keeps.
	 */
	get _history() {
		return historyFor(this.boardDoc);
	}

	/**
	 * Take one change back, or put it forward again.
	 *
	 * @param {"back"|"forward"} way  which stack to step along. The step itself is stored under the
	 *        same two names, so this is the key as well as the direction.
	 */
	async _stepHistory(way) {
		if (!this.canEdit) return false;
		// ⚠ NOT WITH ARRANGE ON. Nothing the forces do is in the history (it is this reader's screen until
		// Keep), so the step on top is an older change to the whole table's map, and Ctrl+Z pressed to
		// take back the last drag of the layout took back something else entirely, behind the web. The
		// buttons are disabled meanwhile (`_paintHistory`); the keys are told why.
		if (this._forces) {
			this._announce(localize("stonetop.relmap.forces.noUndo"));
			return false;
		}
		// ⚠ ONE STEP AT A TIME, guarded by the HISTORY, which every view of this board shares: see
		// `RelmapHistory#step`. And by this window as well, for a step still in flight on the board
		// the reader has just left by the tab strip: the history in front of them is another one.
		const history = this._history;
		if (this._stepping || history.stepping) return false;
		this._stepping = true;
		try {
			return await history.step(() => this._stepHistoryNow(way));
		} finally {
			this._stepping = false;
		}
	}

	/** The step itself, once it is this window's turn to take one. See `_stepHistory`. */
	async _stepHistoryNow(way) {
		// ⚠ THE TIE BAR IS FLUSHED FIRST, AWAITED, and before the step is even peeked at. It holds a
		// caption the document has not got yet, and that caption is a change like any other:
		// written after this it would land on top of the undo, and merely STARTED here it would
		// record itself a microtask later — emptying the forward stack under a redo already in
		// flight, and leaving the board right while the two stacks were wrong. And a group's name,
		// held back the same way: every bar, one after the other, each awaited before the next.
		for (const bar of this._bars) await bar.flush();
		// AND EVERY WRITE STARTED A MOMENT AGO AND NOT BACK YET, the one the blur of the Undo press
		// itself started included: see `_write`.
		await this._history.landed();
		// ⚠ AND THE ARROW KEYS' MOVES, FOR THE SAME REASON. A nudge or a caption slide is held for a breath
		// after the last key (NUDGE_COMMIT_MS), and an undo pressed inside that breath peeked at the change
		// BEFORE it -- took that one back instead -- and then the nudge landed, recorded itself and emptied
		// the redo stack under the undo that had just been made.
		await Promise.all([this._writeNudge(), this._writeSeats()]);
		const history = this._history;
		const entry = way === "back" ? history.peekUndo() : history.peekRedo();
		const commit = () => (way === "back" ? history.commitUndo() : history.commitRedo());
		if (!entry) {
			notifyNear(this, "info", localize(`stonetop.relmap.history.${way}Nothing`));
			return false;
		}
		const patch = stepPatch(readGraph(this.boardDoc), entry[way]);
		if (!patch) {
			// Everybody this step named has been taken off the board since, so there is nothing
			// left to write. The step is spent either way, so it moves across rather than sitting
			// at the top of the stack refusing to do anything every time it is pressed.
			commit();
			notifyNear(this, "info", localize("stonetop.relmap.history.gone"));
			return false;
		}
		const said = format(`stonetop.relmap.history.${way}Done`, { what: entry.label });
		// `remember: false`: an undo that recorded itself would be a change the next undo takes
		// back, and the button would flip the same edit on and off for ever.
		if (!await this._write(patch, { announce: said, remember: false })) return false;
		commit();
		notifyNear(this, "info", said);
		return true;
	}

	/**
	 * THE KEYSTROKES, TAKEN ON THE DOCUMENT AND NOT ON THIS WINDOW.
	 *
	 * ⚠ WHY NOT ON THE WINDOW, which is where they were and is the obvious place for them: a
	 * keydown only reaches an element the focus is inside of, and NOTHING IN THIS WINDOW EVER TAKES
	 * THE FOCUS FROM A PRESS ON THE BOARD. Every press there is `preventDefault`ed — the pan
	 * surface does it to start a drag, the drag layer does it to claim a portrait or a caption —
	 * and a prevented press is one the browser does not move the focus for. So a reader who moved
	 * somebody, let go, and reached for Ctrl+Z was pressing it with the focus still on whatever
	 * they had touched BEFORE the map (the page body, most often), and the window's own handler
	 * never ran. The undo worked after a press on a tool on the bar, or a tab in the strip, because
	 * those are real buttons that do take focus — which is exactly the "sometimes" in the report.
	 *
	 * ⚠ CAPTURE, so this runs before core's KeyboardManager, which claims Ctrl+Z for its own undo
	 * of the last canvas operation. A bubbling document listener registered at render time is
	 * behind core's, registered at init.
	 *
	 * Torn down with the window and re-wired by every render — a document listener left behind by a
	 * closed window would be one undoing a board nobody is looking at.
	 */
	_wireHistoryKeys(root) {
		this._teardownHistoryKeys?.();
		const doc = root?.ownerDocument ?? globalThis.document;
		if (!doc?.addEventListener) return;
		// WHICH WINDOW THE READER IS WORKING IN, since the focus can no longer be asked. The last
		// press is the answer, and it is tracked on the document because a press that lands in
		// another window has to clear this as surely as one in here sets it.
		const onPoint = ev => { this._pointerWithin = !!this._root?.contains?.(ev.target); };
		const onKey = ev => this._onHistoryKey(ev);
		doc.addEventListener("pointerdown", onPoint, true);
		doc.addEventListener("keydown", onKey, true);
		this._teardownHistoryKeys = () => {
			doc.removeEventListener("pointerdown", onPoint, true);
			doc.removeEventListener("keydown", onKey, true);
			this._teardownHistoryKeys = null;
		};
	}

	/**
	 * Whether a keystroke that landed somewhere else on the page is nonetheless this window's.
	 *
	 * ⚠ THE GUARD THAT KEEPS A DOCUMENT LISTENER HONEST. Bound this wide, the handler sees every
	 * Ctrl+Z anybody presses anywhere — in a character sheet, in the chat box, in another map's
	 * window. It may only claim one of two: a stroke that arrived INSIDE this window, or one that
	 * arrived nowhere in particular (the body, with nothing focused) after a press in here.
	 */
	_ownsKeystroke(target) {
		const root = this._root;
		if (!root) return false;
		if (root.contains?.(target)) return true;
		if (!this._pointerWithin) return false;
		const doc = root.ownerDocument ?? globalThis.document;
		return !target || target === doc || target === doc?.body || target === doc?.documentElement;
	}

	/**
	 * Ctrl+Z, and Ctrl+Shift+Z or Ctrl+Y the other way.
	 *
	 * ⚠ NEVER OUT FROM UNDER A FIELD. The tie bar carries a caption box inside this window, and
	 * Ctrl+Z in a text field is the browser's own undo of what the reader is typing. Taken here, a
	 * reader fixing a typo would instead silently take back a change to the shared board — and
	 * would have no way of telling that was what happened.
	 */
	_onHistoryKey(ev) {
		if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
		const key = String(ev.key ?? "").toLowerCase();
		if (key !== "z" && key !== "y") return;
		// ⚠ A HELD KEY IS NOT A SECOND UNDO. The board's history is a stack of reversing WRITES to
		// a shared document, and a repeat fires every few dozen milliseconds — far faster than one
		// of those completes. Every press is to be a press.
		if (ev.repeat) return;
		if (!this._ownsKeystroke(ev.target)) return;
		if (ev.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
		if (!this.canEdit) return;
		ev.preventDefault();
		// Stopped as well as prevented: this window can sit over a sheet, and an unhandled Ctrl+Z
		// reaching core's own keybindings is core's undo of the last canvas operation.
		ev.stopPropagation();
		this._stepHistory(key === "y" || ev.shiftKey ? "forward" : "back");
	}

	/**
	 * LISTEN TO THIS BOARD'S HISTORY, so the buttons follow every change to it: one made here, and one
	 * made or taken back in another view of the same board (the steading sheet's map tab beside the
	 * map window). Asked on every render, which is what every move to another board is, and moved over
	 * to that board's history when it is a different one. See `RelmapHistory`.
	 */
	_watchHistory() {
		const history = this._history;
		if (this._watching?.history === history) return;
		this._unwatchHistory();
		this._watching = { history, stop: history.subscribe(() => this._paintHistory()) };
	}

	/** And stop, for a view that is closing. */
	_unwatchHistory() {
		this._watching?.stop();
		this._watching = null;
	}

	/**
	 * The two buttons, told what they can do.
	 *
	 * REPAINTED RATHER THAN RENDERED, and DISABLED rather than hidden. What they can do changes on
	 * every edit the reader makes, and a pair of buttons that appeared and vanished as the reader
	 * worked would shuffle every other tool on the bar sideways under the pointer. Disabled, they
	 * hold their place and say why they are off in their own name.
	 */
	_paintHistory() {
		const root = this._root;
		if (!root) return;
		const history = this._history;
		// WITH FORCES ON, both stand down and say why (`_stepHistory`).
		const forced = this._forces ? localize("stonetop.relmap.forces.noUndo") : "";
		this._paintHistoryButton(root.querySelector("[data-relmap-action='undo']"), {
			can: !forced && history.canUndo, what: history.undoLabel, way: "back", said: forced,
		});
		this._paintHistoryButton(root.querySelector("[data-relmap-action='redo']"), {
			can: !forced && history.canRedo, what: history.redoLabel, way: "forward", said: forced,
		});
	}

	/** One of them. The accessible name carries WHAT would be taken back, not just "Undo": a reader
	 * who cannot see the board is exactly the one who needs to be told what a press would change
	 * before they make it. */
	_paintHistoryButton(button, { can, what, way, said: why = "" }) {
		if (!button) return;
		button.disabled = !can;
		// `why` is a reason it stands down that is not an empty history (Forces, for one).
		const said = why || (can
			? format(`stonetop.relmap.history.${way}Hint`, { what })
			: localize(`stonetop.relmap.history.${way}Nothing`));
		// AS TEXT: `what` is the reader's own change, and it carries names anybody at the table can type
		// ("taking Ordga off"). Core draws a plain `data-tooltip` as HTML.
		button.dataset.tooltipText = said;
		button.setAttribute("aria-label", said);
	}

	_announce(message) {
		const live = this._root?.querySelector(".stonetop-relmap-live");
		if (live) live.textContent = message;
	}

	// ── The live drag ────────────────────────────────────────────────
	//
	// A portrait under the pointer is moved by a transform on the one element, which is cheap and
	// leaves the rest of the board alone. Its LINES are not on that element, so without the two
	// methods below they stay pinned to the spot the portrait was picked up from until the pointer
	// is released — the map looking like it has not noticed the drag.
	//
	// WHY NOT SIMPLY REPAINT THE BOARD PER FRAME. It would replace the element the pointer is
	// holding, which is the very thing `sync` refuses to do mid-drag, and it would rebuild every
	// node's markup to move a handful of lines. So the geometry is recomputed for the links that
	// actually moved, and written straight onto the elements already on the board.

	/**
	 * Redraw the links touching one portrait, at a spot it has not been dropped at yet.
	 *
	 * NOT CLAMPED, deliberately, though the write on release is: the point of this is that the line
	 * stays welded to the portrait the reader is holding, and a line that stopped at the board's
	 * edge while the portrait carried on past it would read as the line coming loose. The drop
	 * reconciles the two.
	 */
	_previewMove(id, at) {
		this._previewMoves({ [id]: at });
	}

	/**
	 * The same for SEVERAL portraits carried at once, `{id: {x, y}}`.
	 *
	 * ONE PASS FOR THE WHOLE GROUP, and that is not an economy. A line between two of the people
	 * being carried has both of its ends moving; drawn once per person, it would be drawn first with
	 * one end where it is going and the other where it was, and the reader would watch it swing
	 * between the two every frame. Moved together, it is worked out once with both ends in place.
	 */
	_previewMoves(moves) {
		// ⚠ WITH FORCES ON, WHOEVER IS BEING CARRIED IS HELD IN THE SIMULATION, and the simulation's own
		// frame draws every line -- theirs included -- in one pass. Drawn here as well, the carried lines
		// would be drawn twice a frame from two different pictures of the board.
		if (this._forces) {
			this._forces.hold(moves);
			return;
		}
		this._drawMoves(moves);
	}

	/**
	 * Redraw the lines and outlines of the people in `moves`, at those spots. See `_previewMoves`.
	 *
	 * `onEdge(shape)` and `onGroup(id, outline)` are told each line and outline as it is drawn, for a
	 * caller with a bar to carry along with them (`_paintForces`).
	 */
	_drawMoves(moves, { onEdge = null, onGroup = null } = {}) {
		const ids = Object.keys(moves ?? {});
		if (!ids.length) return;
		// KEYED BY WHO IS MOVING, so a group and a single portrait never share a preview whose
		// `only` covers the wrong lines.
		const key = [...ids].sort().join(" ");
		const preview = this._preview?.key === key ? this._preview : this._beginPreview(ids);
		if (!preview) return;
		// The cached graph is a private copy — `readGraph` normalizes into a fresh object on every
		// call — so moving the node in it costs nothing and is thrown away with the preview.
		for (const id of ids) {
			const node = preview.graph.nodes[id];
			if (!node) continue;
			node.x = moves[id].x;
			node.y = moves[id].y;
		}
		for (const shape of edgeShapes(preview.graph, {
			r: preview.board.r, fans: preview.fans, only: preview.only,
			boardWidthPx: preview.board.width, painted: preview.painted,
			// THE WEIGHTS THE STILL LINES AROUND IT WERE DRAWN AT. A dragged line is redrawn sixty
			// times a second beside lines nobody is touching, and one drawn at a different weight
			// would visibly change size the moment it was picked up.
			scales: preview.scales,
		})) {
			const parts = preview.parts.get(shape.id);
			// A BOARD WITH NO CAPTIONS ON IT HAS NO HOLES IN ITS LINES, and a line being dragged has
			// to agree with the still ones it is dragged past. `_paintLineGaps` cannot do it: that
			// writes what the last repaint worked out, and this line is being recomputed.
			if (parts) {
				redrawEdge(parts, this._drawn?.healed ? { ...shape, d: shape.unbroken } : shape, preview.board);
			}
			onEdge?.(shape);
		}
		// AND EVERY GROUP ANY OF THEM IS IN, whose outline follows its people. Worked out by the same
		// builder the paint uses, so the drop lands exactly where the reader watched it settle.
		if (preview.groupIds.size) {
			const shapes = groupShapes(preview.graph, preview.board, {
				within: preview.groupsWithin, only: preview.groupIds, wordScale: preview.scales?.word,
			});
			for (const { id, outline } of shapes) {
				if (!preview.groupIds.has(id)) continue;
				redrawGroup(preview.groupParts.get(id), id, outline);
				onGroup?.(id, outline);
			}
		}
	}

	/**
	 * The state one drag's worth of previewing needs, gathered ONCE.
	 *
	 * Per drag rather than per frame because all of it is stable for the length of one: the graph
	 * cannot change under a drag (`sync` defers while the board is busy), the fan indexes come from
	 * the graph, and the elements are only replaced by a repaint. Rebuilding it per frame would
	 * re-parse the flag and re-walk the board sixty times a second to learn the same answers.
	 */
	_beginPreview(ids) {
		const board = this._boardEl();
		if (!board) return null;
		const whole = readGraph(this.boardDoc);
		const moving = ids.filter(id => whole.nodes[id]);
		if (!moving.length) return null;
		// ⚠ WHERE THE ARROW KEYS HAVE PUT PEOPLE, AND THE DOCUMENT HAS NOT HEARD YET. Those portraits are
		// painted at their unwritten spots (`_nudgeNode`), so a line from one of them drawn off the
		// document would start where that face USED to be -- and a group walked by the arrow keys is
		// nothing but such lines. The same two maps `nodeAt` answers from, oldest first.
		for (const [id, at] of [...this._landingNudge, ...this._pendingNudge]) {
			const node = whole.nodes[id];
			if (node) { node.x = at.x; node.y = at.y; }
		}
		// ONE PLAN PER GESTURE. `_plan` reads the document when it is not given a graph, and asking
		// it once is the entire point of gathering this here.
		//
		// ⚠ AND IT IS THE PLAN'S GRAPH THAT IS PREVIEWED. The board on screen was drawn through
		// `_plan`, and a drag that measured a graph of its own would fan the pairs apart
		// differently and leave the captions different room: a line would slide to another fan index
		// for the length of the drag, take a different bow past the same face, and snap back on the
		// drop. Same graph in, same geometry out.
		const plan = this._plan(whole);
		const graph = plan.graph;
		this._preview = {
			// Who this preview moves, and the lines `edgeShapes` is to redraw for them: the ones
			// touching any of them.
			key: [...moving].sort().join(" "),
			only: new Set(moving),
			graph,
			fans: fanIndexes(graph),
			// THE WHOLE SHEET, and its radius and width read straight off it. A caption is placed in
			// the caption layer's own pixels and that space is as tall as the board is, not as wide;
			// second copies of two of its numbers beside it were two more fields to keep in step for
			// nothing.
			board: plan.board,
			// AND THE WEIGHTS THE STILL LINES AROUND IT WERE DRAWN AT. Off the plan, so the drag
			// and the repaint that follows it agree; see `_previewMove`.
			scales: plan.scales,
			// WHAT THE CAPTIONS ON SCREEN MEASURED, from the repaint that drew them
			// (`_fitGapsToPaint`). Read here rather than per frame, because reading an element's
			// width forces the browser to lay the board out and doing that sixty times a second is
			// how a drag on a busy board starts to stutter. A caption whose line is being dragged
			// SHORTER is still right, because `captionSize` holds it to the room the line has left;
			// one whose line was too short to fit its words and is being dragged longer may break a
			// few pixels narrow until the drop repaints. One gesture, and nothing is written wrong.
			painted: this._drawn?.painted ?? null,
			// The index the last paint already walked, where there is one. See `_sayLine`.
			parts: this._drawn?.parts ?? indexEdgeParts(board),
			// The groups any of them is in, and those groups' markup, walked once per gesture.
			groupIds: new Set(Object.entries(graph.groups ?? {})
				.filter(([, group]) => moving.some(id => group.members?.[id]))
				.map(([id]) => id)),
			groupsWithin: groupsInside(graph.groups ?? {}),
			groupParts: indexGroupParts(board),
		};
		return this._preview;
	}

	/**
	 * That drag is over.
	 *
	 * `restore` is where the portraits went back to when the drag was ABANDONED — Escape, a lost
	 * pointer, a board that stopped being editable mid-gesture — as `{id: {x, y}}`, one entry for a
	 * lone portrait and everybody at once for a group (for the reason `_previewMoves` gives). The
	 * drag layer puts the portraits back itself by dropping their transform, and the lines have to
	 * follow or they are left hanging where the pointer stopped with nothing coming to correct them.
	 *
	 * On a real drop it is null and the lines are left exactly where they were previewed: the write
	 * is already on its way, and its repaint draws the same geometry over the top with nothing to
	 * see in between. Putting them back first would flash every line to the old spot for a frame.
	 */
	_endPreview(restore = null) {
		// WITH FORCES ON, the carried people are let go: back where they were picked up if the drag was
		// abandoned, and otherwise where the drop puts them (`_moveNodes`, which comes in the same breath).
		if (this._forces) {
			this._forces.release(restore);
			return;
		}
		if (restore) this._previewMoves(restore);
		this._preview = null;
	}

	/**
	 * One arrow key: move the portrait and its lines NOW, and remember to write it.
	 *
	 * The same split a pointer drag makes — the board follows the gesture, the document hears
	 * about it at the end — so that holding an arrow key costs one write rather than one per
	 * repeat, and so that no repaint arrives to take away the button the key is being held on.
	 */
	_nudgeNode(id, at) {
		this._nudgeNodes({ [id]: at });
	}

	/**
	 * The same for SEVERAL portraits at once, `{id: {x, y}}`: an arrow key on a face that is one of a
	 * selection. One preview for all of them (`_previewMoves` says why) and one debounce, so the
	 * write that follows is one write and one step of the undo.
	 */
	_nudgeNodes(moves) {
		const spots = {};
		// WHICH PRESS MOVED THEM, as a key: one person on their own, or the selection walked as one. Kept
		// per person beside the spot, so `_writeNudge` can write each press's people as a step of their
		// own. See there.
		const batch = Object.keys(moves ?? {}).sort();
		const key = batch.length === 1 ? `node:${batch[0]}` : `nodes:${batch.join(",")}`;
		for (const [id, at] of Object.entries(moves ?? {})) {
			// CLAMPED HERE, unlike the drag preview. A drag is bounded by the pointer and its drop
			// reconciles the two; a held arrow key is bounded by nothing, so showing it unclamped
			// would walk the portrait past reach and snap it back the moment the write landed.
			// Clamping to the same rule `nodePatch` applies means what the keys show is what gets
			// written — and it is what stops `nodeAt` handing the next key a spot further out again.
			// REACH AND NOT THE SHEET: a portrait may be walked off the sheet as freely as it may be
			// dragged off it (`RELMAP_REACH_MIN`).
			const spot = { x: clampReach(at.x), y: clampReach(at.y) };
			if (!this._paintNodeAt(id, spot)) continue;
			spots[id] = spot;
			this._pendingNudge.set(id, spot);
			(this._nudgeBatch ??= new Map()).set(id, key);
		}
		if (!Object.keys(spots).length) return;
		this._previewMoves(spots);
		// AND THEIR LABEL'S BAR WITH THEM, which otherwise stayed where they had been until the write came
		// back. `_personAt` reads the unwritten nudge (`_nodeAt`).
		const bar = this._personBar;
		if (bar?.isOpen && bar.id in spots) bar.refresh();
		this._commitNudge();
	}

	/** Write the nudges the reader has stopped making, and let repaints back in. */
	_writeNudge() {
		const pending = [...this._pendingNudge];
		if (!pending.length) return;
		this._pendingNudge.clear();
		this._preview = null;
		// ONE STEP FOR A RUN OF ARROW KEYS, keyed by the portrait. A reader walking somebody across
		// the board pauses several times on the way, and each pause is a write; recorded separately
		// they would be a dozen undos to put one person back where they started. A drag does NOT
		// pass this key: a drag is one gesture already, and two deliberate drags a second apart are
		// two changes.
		//
		// EVERY PORTRAIT WAITING, not just the last one touched. The debounce restarts on each key,
		// so a reader who tabs from one face to the next inside it has moved two people on one
		// timer, and writing only the second would put the first back where the document still has
		// it — in front of somebody who watched themselves move it.
		//
		// ⚠ AND EACH IS HELD AS "LANDING" UNTIL THE SERVER HAS IT (`_moveNodes` holds it, in the same breath
		// as the write). The document does not hear about a write until the round trip is over, and the
		// next arrow key asks where the portrait is (`nodeAt`): answered off the document in that breath, a
		// reader who paused and walked on found the portrait back where the pause had started. Not held
		// here as well: with Arrange on, `_moveNodes` puts the move into the forces instead, and a spot
		// held as landing would be read as somebody moved in the document (`_forcesSource`).
		//
		// ⚠ ONE WRITE PER PRESS THAT MOVED THEM, which is one step of the undo each. A selection walked
		// across the board by the arrow keys is one move of several people, and taking it back one person
		// at a time would leave the group in pieces half way through; so they go in one write, keyed by who
		// moved, sorted, and a run of keys on the same group folds into one step. But two people nudged one
		// after the other inside one wait are two moves, and folded together they would be taken back
		// together, and fold with neither one's own run: each keeps its own key (`node:<id>`), as it would
		// have with a pause between them. `_nudgeBatch` remembers which press last moved each person.
		const batches = new Map();
		for (const [id, at] of pending) {
			const key = this._nudgeBatch?.get(id) ?? `node:${id}`;
			this._nudgeBatch?.delete(id);
			if (!batches.has(key)) batches.set(key, {});
			batches.get(key)[id] = at;
		}
		const writes = [...batches].map(([coalesce, moves]) => this._moveNodes(moves, { coalesce }));
		const write = Promise.all(writes).then(done => done.every(Boolean));
		// A repaint that was held back while the keys were coming lands now.
		this._flushPendingSync();
		return write;
	}

	// ── Sliding a caption along its own line ────────────────────────────────
	//
	// WHAT THE GESTURE IS. The words on a line are placed by the spreader, which puts each caption
	// at the stop nearest the middle of its own line that is clear of everything else on the board
	// (`spreadLabels`). That is the right answer for a board of eighty lines and the wrong one often
	// enough — two ties running the same way, a caption sitting where a reader wants to look, a
	// crossing the words happen to land on — that a reader has to be able to say where a particular
	// sentence goes. So they drag it, and it stays where they put it: `edge.seat`, written once per
	// gesture, honoured by every repaint on every client at the table.
	//
	// ⚠ AND IT NEVER LEAVES ITS LINE, which is the whole reason the pointer's position is turned
	// into a share of the curve rather than into a place on the board. A caption is what its stroke
	// SAYS; carried off the stroke it is a sentence floating between two other people's lines, and a
	// reader would have to guess which of them it belongs to. Slid along, it is unambiguous
	// anywhere.

	/**
	 * Where on one line the pointer is, as the share of the curve a caption would be seated at.
	 *
	 * OFF THE PAINT AND NOT OFF THE DOCUMENT, because it has to agree with the stroke the reader
	 * is aiming at: `_drawn` holds the geometry the markup on screen was actually built from, and a
	 * curve worked out afresh here would be fanned and bowed by a graph read at a different moment.
	 */
	_seatUnder(id, at) {
		const shape = this._drawn?.shapes?.get(id);
		if (!shape?.curve || !at) return null;
		return seatAlong(shape.curve, at, RELMAP_BOARD_ASPECT);
	}

	/**
	 * Put one caption at a seat NOW: the words, the turn, and the hole re-cut in the stroke for them.
	 *
	 * THE SAME THREE WRITES `_seatCaption` MAKES, and deliberately not that method: this one must
	 * not re-measure. A slide happens once per painted frame, measuring a caption forces the browser
	 * to lay the whole board out, and the words themselves have not changed — only where along the
	 * line they sit. What that costs is nothing: `shape.size` is the width the last paint measured
	 * (`_fitGapsToPaint`), which is the number the seat and the gap both come off.
	 *
	 * THROUGH `readSeat` SO THE PAINT AND THE WRITE AGREE. What is stored is rounded and held off
	 * the ends of the line, and a caption painted at the raw pointer's share would step a fraction
	 * when the write came back round. Floored at the minimum first: the store reads a zero as "no
	 * seat at all", so a slide right to the very start of a line would otherwise read as the reader
	 * handing the caption back to the spreader.
	 *
	 * @returns {number|null} the seat actually used, or null when there was nothing to seat.
	 */
	_slideCaption(id, t) {
		const drawn = this._drawn;
		const shape = drawn?.shapes?.get(id);
		if (!shape?.curve || !shape.size || !Number.isFinite(Number(t))) return null;
		// Found in the index the paint already walked, and walked afresh only when there is not one
		// — the same bargain `_sayLine` strikes, and for the same reason: this runs per frame.
		let index = drawn.parts;
		if (!index) {
			const board = this._boardEl();
			if (!board) return null;
			index = indexEdgeParts(board);
		}
		const parts = index.get(id);
		if (!parts?.words) return null;
		const seat = readSeat(Math.max(Number(t), RELMAP_SEAT_MIN));
		const anchor = edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, seat, shape.size.w);
		if (!anchor) return null;
		shape.anchor = anchor;
		placeCaption(parts, anchor, drawn.board);
		shape.d = curveWithGap(shape.curve, {
			t: anchor.t, span: shape.size.w, boardWidthPx: drawn.board.width, dir: shape.edge.dir,
			headPx: drawn.headPx,
		});
		// A BOARD WITH ITS WORDS TURNED OFF HAS NO HOLES IN ITS LINES, and this line has just had one
		// cut. The same guard the live drag keeps (`_previewMove`): `_paintLineGaps` writes what the
		// last repaint worked out, and this stroke has been recomputed since.
		parts.line?.setAttribute?.("d", drawn.healed ? (shape.unbroken ?? shape.d) : shape.d);
		// AND THE BAR COMES WITH IT, where one is open on THIS line: it floats over the caption
		// (`_tieAt`), so a bar left behind is a bar pointing at a patch of paper the words have
		// left. `slideTo` and not `refresh`, which repaints every control on the bar -- see there.
		this._tieBar?.slideTo(id, anchor);
		return seat;
	}

	/**
	 * That is where the caption goes: paint it there and write it down.
	 *
	 * `coalesce` is empty for a drag, which is one gesture and one step of the undo already, and
	 * keyed by the line for the arrow keys, which are a run of presses meaning one move. The same
	 * split `_moveNode` makes for a portrait.
	 */
	async _seatCaptionAt(id, t, { coalesce = "" } = {}) {
		const seat = this._slideCaption(id, t);
		if (!seat) return false;
		return this._write(edgePatch(id, { seat }), {
			label: localize("stonetop.relmap.history.movedCaption"), coalesce, onto: { kind: "edges", id },
		});
	}

	/**
	 * One arrow key on a focused caption: slide it along its line NOW, and remember to write it.
	 *
	 * ⚠ WHICH WAY THE KEY POINTS IS ASKED OF THE LINE, not of the caption's own left and right. The
	 * lines on this board run at every angle, so a fixed mapping would make the arrows mean
	 * something different on every one of them — "Right moves it towards Ordga" on one line and
	 * away on the next, with nothing on screen to say which. Laying the key's own direction against
	 * the direction the line runs on screen means the pair of arrows that POINT along a line are the
	 * pair that move its words, whichever pair that is.
	 *
	 * MEASURED IN BOARD PIXELS, because that is the space the reader's arrow key is in: the board is
	 * taller than it is wide, so a run compared in raw percentages would answer for a line the
	 * reader is not looking at.
	 *
	 * A KEY POINTING SQUARE ACROSS THE LINE DOES NOTHING, and is still swallowed (the drag layer
	 * claims it before we are asked). There is nowhere across a line for a caption to go, and
	 * sliding it along on a key that pointed the other way would be the board inventing an answer.
	 */
	_nudgeSeat(id, { dx = 0, dy = 0, step = 0 } = {}) {
		// NOT WITH FORCES ON, for the reason the drag's `seatAt` gives, and said, since the key is swallowed.
		if (this._forces) {
			this._announce(localize("stonetop.relmap.forces.noSlide"));
			return;
		}
		const drawn = this._drawn;
		const shape = drawn?.shapes?.get(id);
		if (!shape?.curve || !step) return;
		// Where it is RIGHT NOW, which on a line already slid this second is the unwritten seat.
		const at = this._pendingSeat.get(id) ?? shape.anchor?.t ?? shape.mid?.t;
		if (!Number.isFinite(Number(at))) return;
		// The line's own direction where the caption sits, as a short run either side of it.
		const ahead = edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, Math.min(1, at + 0.01));
		const behind = edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, Math.max(0, at - 0.01));
		if (!ahead || !behind) return;
		const along = dx * (ahead.left - behind.left) * drawn.board.width
			+ dy * (ahead.top - behind.top) * drawn.board.height;
		if (!along) return;
		const next = Math.min(1, Math.max(0, Number(at) + (along > 0 ? step : -step)));
		const seat = this._slideCaption(id, next);
		if (!seat) return;
		// The same split a pointer drag makes: the board follows the keys, the document hears about
		// it when they stop. A held arrow repeats about thirty times a second, and each repeat as
		// its own write would be thirty broadcasts to the table and thirty steps to undo.
		this._pendingSeat.set(id, seat);
		this._commitSeat();
	}

	/** Write the caption slides the reader has stopped making, and let repaints back in. */
	_writeSeats() {
		const pending = [...this._pendingSeat];
		if (!pending.length) return;
		this._pendingSeat.clear();
		// ONE STEP FOR A RUN OF ARROW KEYS, keyed by the line, for the reason `_writeNudge` gives:
		// a reader walking a caption along its stroke pauses several times on the way, and each
		// pause recorded separately would be a dozen undos to put one sentence back.
		const writes = pending.map(([id, seat]) => this._seatCaptionAt(id, seat, { coalesce: `seat:${id}` }));
		// A repaint that was held back while the keys were coming lands now.
		this._flushPendingSync();
		return Promise.all(writes);
	}

	/**
	 * Everything half-written on the board being left, written down while it is still the board.
	 *
	 * ⚠ CALLED BEFORE `_pageId` MOVES, every time it moves — a switch of board, a board deleted or
	 * hidden under the reader, and the close. Both of these resolve their target through `boardDoc`,
	 * which answers for whatever page the window points at NOW, so either one flushed a line later
	 * lands on the board being ARRIVED at: a portrait moved on a page the reader never touched, or
	 * a caption filed against an edge that page does not have, leaving a label nothing draws and an
	 * "edited a link" step in the undo of a board with no such link.
	 */
	_leaveBoard() {
		// FORCES BELONG TO THE BOARD BEING LEFT, and nothing they did was kept: a render follows.
		this._stopForces({ repaint: false });
		// THE SELECTION BELONGS TO THE BOARD BEING LEFT. The same person can stand on two boards of
		// one map, under different ids, and a selection carried across would pick up nobody or,
		// worse, somebody the reader never chose on the board they arrive at.
		this._selected = [];
		// ⚠ AND ONLY WHILE THAT BOARD IS STILL THERE TO WRITE TO. A board rubbed out or hidden under the
		// reader has already gone from the strip by the time its hook calls this, so `boardDoc` has
		// fallen through to a board that survives -- or, with a collection's last map gone, to nothing.
		// Flushed there, a nudge would stand a nameless portrait on a map the reader never touched,
		// under an id that names nobody on it. What was waiting is thrown away instead, which is the
		// right amount to write to a board that no longer exists.
		const here = this.boardDoc;
		if (this._pageId ? here?.id !== this._pageId : !here) {
			this._dropUnwritten();
			return;
		}
		this._writeNudge();
		// AND THE CAPTION SLIDES WITH THEM, for the same reason and with the same trap: `boardDoc`
		// answers for whatever page the window points at NOW, so a seat flushed a line later would
		// be filed against a link the board being ARRIVED at does not have.
		this._writeSeats();
		// AND WHATEVER THE BARS HOLD, a caption or a group's half-typed name, onto the board it was
		// typed on. Then the group's bar comes down, as does an armed group tool, because the group
		// it was over is not on the board being arrived at.
		for (const bar of this._bars) bar.flush();
		this._groupBar?.close();
		this._personBar?.close();
		this._pendingGroupPick = "";
		this._pendingPick = "";
		if (this._drawArmed) this._armDraw(false);
		if (this._linesArmed) this._armLines(false);
	}

	/**
	 * Everything half-written on a board that is no longer there, thrown away unwritten.
	 *
	 * The other half of `_leaveBoard`, over the same three things: the portraits and the captions the
	 * arrow keys have moved, and whatever the bars are holding. The render that follows replaces
	 * everything they were drawn on.
	 */
	_dropUnwritten() {
		this._pendingNudge.clear();
		this._landingNudge.clear();
		this._pendingSeat.clear();
		this._preview = null;
		for (const bar of this._bars) bar.discard();
		this._pendingGroupPick = "";
		this._pendingPick = "";
		if (this._drawArmed) this._armDraw(false);
		if (this._linesArmed) this._armLines(false);
	}

	/**
	 * ONTO SOMEBODY STILL ON THE BOARD, and nobody else (`_write`'s `onto`). A patch naming a person who
	 * has been taken off since is NOT dropped by `normalizeGraph`, whatever this used to say here: it
	 * keeps a node that has nothing but coordinates, and the drop brought them back as a blank, nameless
	 * portrait for the whole table.
	 *
	 * ⚠ THE PORTRAIT IS PAINTED HERE, BEFORE THE AWAIT, and that placement is the whole of it.
	 * A drag moves the portrait by the two custom properties the drag layer writes, never by its
	 * `left`/`top`, which go on saying where it was picked up for the length of the gesture. The
	 * drop drops those properties, so between the release and the repaint the write eventually
	 * causes, the portrait is painted from coordinates that are still the OLD ones: it flashes back
	 * to where it came from for a document round trip and a full render, then appears where it was
	 * put. The lines never did this, because `_endPreview` deliberately leaves them where the
	 * pointer left them on a committed drop; the portrait itself was the one thing left behind.
	 *
	 * Writing the spot on first, in the same task as the release (`onMove` is called synchronously
	 * from the drag layer's pointerup, and this runs to the `await` without yielding), means the
	 * old coordinates are never painted at all. The repaint then writes the same numbers over the
	 * top with nothing to see in between — the same bargain the lines already had, and the same one
	 * `_nudgeNode` makes for the arrow keys.
	 *
	 * CLAMPED, so what is painted is what `nodePatch` is about to store. A drop past the edge of
	 * the board is a real gesture (the preview is deliberately unclamped so the lines stay welded
	 * to the cursor), and painting it unclamped here would only move the snap-back later.
	 */
	async _moveNode(id, { x, y }, { coalesce = "" } = {}) {
		return this._moveNodes({ [id]: { x, y } }, { coalesce });
	}

	/**
	 * Move SEVERAL people in one write, `{id: {x, y}}`: a selection dropped together, or a run of
	 * arrow keys on it. One write is one broadcast and ONE STEP OF THE UNDO, which is what a group
	 * moved as one has to be: taken back a person at a time, it would sit in pieces half way.
	 *
	 * EVERYBODY STILL ON THE BOARD, AND NOBODY ELSE, which is `_moveNode`'s `onto` rule asked of each
	 * of them: somebody taken off the map by another reader while the group was in the air is left
	 * off the write rather than stood back up as a nameless face, and the rest still land. Asked in
	 * the same breath as the write (nothing here awaits before `_write` reaches the document), so the
	 * answer cannot go stale between the two.
	 */
	async _moveNodes(moves, { coalesce = "", label: said = "", onFail = null } = {}) {
		// ⚠ WITH FORCES ON, A MOVE IS THIS READER'S OWN UNTIL KEPT, like everything else the forces do: the
		// people go where they were put, on this screen, and the web carries on from there. Keep writes
		// everybody at once (`_keepForces`), which is the one way through here with forces on.
		if (this._forces) return this._placeInForces(moves);
		const doc = this.boardDoc;
		const graph = doc ? readGraph(doc) : null;
		const here = graph?.nodes ?? {};
		let patch = null;
		const ids = [];
		const landing = this._landingNudge;
		const spots = [];
		for (const [id, at] of Object.entries(moves ?? {})) {
			if (!here[id]) continue;
			// Reach and not the sheet: see `RELMAP_REACH_MIN`. The same rule `nodePatch` holds it
			// to, applied here first so what is painted is what is about to be stored.
			const spot = { x: clampReach(at?.x), y: clampReach(at?.y) };
			// ⚠ PAINTED HERE, BEFORE THE AWAIT -- see the paragraph above `_moveNode` for why.
			this._paintNodeAt(id, spot);
			patch = { ...patch, ...nodePatch(id, spot) };
			ids.push(id);
			// HELD AS LANDING until the server has it, a drag's drop as much as an arrow key's: see
			// `_withLanding`. Let go only where no later move has replaced it since.
			landing.set(id, spot);
			spots.push([id, spot]);
		}
		if (!ids.length) return false;
		const label = said || (ids.length === 1
			? localize("stonetop.relmap.history.moved")
			: format("stonetop.relmap.history.movedMany", { count: ids.length }));
		try {
			return await this._write(patch, { label, coalesce, onto: { kind: "nodes", ids }, graph, onFail });
		} finally {
			for (const [id, spot] of spots) if (landing.get(id) === spot) landing.delete(id);
		}
	}

	/**
	 * The board as read, with everybody whose move is still on its way to the server put where it
	 * sends them.
	 *
	 * ⚠ A REPAINT IN THAT BREATH DREW THE DOCUMENT AS IT WAS. A drag's release lets a held repaint
	 * through (another player's write, or a bar's own timed one) before the drop's write has come back,
	 * so the face, its lines and the label bar flashed back to where the drag began. A copy: the graph
	 * read is the caller's.
	 */
	_withLanding(graph, { pending = false } = {}) {
		// WITH FORCES ON, everybody is where the forces have them, underneath any of the above: every
		// repaint, preview and measurement then draws the web this reader is watching move.
		if (this._forces) graph = this._forces.withSpots(graph);
		const moves = pending ? [...(this._landingNudge ?? []), ...(this._pendingNudge ?? [])] : [...(this._landingNudge ?? [])];
		return withSpots(graph, moves);
	}

	/**
	 * Where a portrait is RIGHT NOW. An unwritten nudge is where the portrait actually is, so it
	 * answers first -- and then one written and not yet back from the server, which the document has
	 * not heard about either. Read off the document in that breath, the next arrow key started from
	 * where the portrait had been, and the walk jumped back a step. See `_writeNudge`.
	 *
	 * `graph`, when the caller already read one this breath, saves normalising the board again.
	 */
	_nodeAt(id, graph = null) {
		if (this._pendingNudge.has(id)) return { ...this._pendingNudge.get(id) };
		if (this._landingNudge.has(id)) return { ...this._landingNudge.get(id) };
		// And where the forces have them, which is where they are painted while Forces is on.
		const forced = this._forces?.spotOf(id);
		if (forced) return forced;
		const node = (graph ?? readGraph(this.boardDoc)).nodes[id];
		return node ? { x: node.x, y: node.y } : null;
	}

	/**
	 * The half-drawn line out of `fromId`, as a `d`: from their RIM, not their centre, to the pointer
	 * at `at`, or to the rim of `toId` once it is over them, which is where the line it becomes will
	 * end. Asked once per painted frame of a link drag. See `bandPath`.
	 */
	_linkBand(fromId, at, toId = null) {
		if (!at) return "";
		// The graph the board on screen was drawn from, for both ends: this runs every painted frame of
		// the drag, and normalising the whole board each frame to read two positions is waste.
		const graph = this._drawn?.graph ?? readGraph(this.boardDoc);
		const from = this._nodeAt(fromId, graph);
		if (!from) return "";
		const r = this._drawn?.board?.r ?? nodeRadiusPct();
		const to = toId ? this._nodeAt(toId, graph) : null;
		return bandPath({
			from: { left: from.x, top: from.y },
			to: to ? { left: to.x, top: to.y } : at,
			aspect: RELMAP_BOARD_ASPECT,
			r,
			rTo: to ? r : 0,
		});
	}

	async _openPerson(id) {
		const node = readGraph(this.boardDoc).nodes[id];
		if (!node) return;
		if (!node.uuid) {
			notifyNear(this, "info", format("stonetop.relmap.noSheet", { name: node.name }));
			return;
		}
		// ⚠ `actorUuid`, WHICH IS NOT WHAT THE NODE CALLS IT. `resolveLinkedActor` reads
		// `link.dataset ?? link`, so a hand-built object has to be spelled the way a row's `data-`
		// attributes are, and a key it does not recognise is not an error: it resolves nobody and
		// warns that the person is gone. Every other caller in the system hands it a real element
		// and never meets this. Passing `{uuid}` here made a portrait's sheet unopenable on every
		// map, for every person, including the ones plainly still in the world.
		// RETURNED rather than fired off, so that whoever opened a portrait can wait for the sheet.
		// The drag layer does not, and does not need to; a test cannot tell whether the sheet opened
		// or the warning fired without it, because both happen inside the resolve.
		return openLinkedActorSheet({ actorUuid: node.uuid }, "stonetop.relmap.gone");
	}

	/** The handle CLICKED rather than dragged: ask who, then draw the same line. */
	async _linkFrom(id) {
		const doc = this.boardDoc;
		const graph = readGraph(doc);
		const others = this._peopleOnMap(graph).filter(person => person.id !== id);
		// THROUGH THE SAME READER AS THE ROWS. Built off the stored name instead, the heading called
		// somebody by the name the map remembers while every row beneath it used the name on their
		// sheet — two names for one person in one small window.
		const from = this._nameOf(graph, id);
		if (!others.length) {
			notifyNear(this, "info", localize("stonetop.relmap.nobodyToLink"));
			return;
		}
		const to = await pickPersonToLink({ from, options: others });
		if (to && this._stillOn(doc)) await this._createLink(id, to);
	}

	/**
	 * Is the board a question was asked about still the one in front of this reader?
	 *
	 * ⚠ FOR EVERY EDIT THAT WAITS ON A DIALOG. The chooser and the confirm are not modal: while one is up
	 * the reader can switch tab, and another client can delete or hide the board. `_write` resolves its
	 * board when it writes, so an answer given afterwards went to whichever board was up by then -- people
	 * seated on a map nobody chose them for, at spots worked out on a different one -- or, with no board
	 * left at all, was announced as done with nothing written. The steading sheet's panel and a popped-out
	 * window can be open on the same collection at once, which makes this easier to reach here than
	 * anywhere. The answer is dropped instead, and the reader is told that it was.
	 */
	_stillOn(doc) {
		if (this.boardDoc === doc) return true;
		notifyNear(this, "info", localize("stonetop.relmap.boardMoved"));
		return false;
	}

	/**
	 * The colours of the table's own that this board is already drawn in, most-used first.
	 *
	 * ⚠ READ OFF THE GRAPH AND NOT OFF `_drawn`, which is the one place in this window that says
	 * so. Every other question the bar asks is about the board IN FRONT OF THE READER -- where a
	 * line's middle is, which of two faces is on the left. This one is about the MAP: with the
	 * pulled-in lines put away, `_drawn` would offer only the colours of what is still showing, and
	 * the reader would find their purple missing for a reason nothing on screen explains.
	 *
	 * MOST-USED FIRST, so a board where one colour means "owes money" and another was tried once
	 * offers the first of them first. Ties keep the order the lines were drawn in, which is stable
	 * across clients: `Object.values` walks a graph's edges in insertion order, and every client
	 * reads the same stored object.
	 *
	 * GROUPS COUNT TOO, after the lines: an outline drawn in the table's purple is that purple on
	 * this map as much as a line is, and the next line wanting to match it should find it offered.
	 */
	_inksInUse() {
		const graph = readGraph(this.boardDoc);
		const inked = [...Object.values(graph?.edges ?? {}), ...Object.values(graph?.groups ?? {})];
		const counted = new Map();
		for (const edge of inked) {
			const hex = normalizeHex(edge?.ink);
			if (hex) counted.set(hex, (counted.get(hex) ?? 0) + 1);
		}
		// `sort` is stable, so equal counts come out in the order they were first met.
		return [...counted.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
	}

	/**
	 * One line as the bar needs it: what it stores, who it joins, and where to float.
	 *
	 * ⚠ ASKED OF THE BOARD IN FRONT OF THE READER, not of the document. Where a line's middle is
	 * depends on the bow the geometry gave it and on how far its pair was fanned apart, and neither
	 * of those is in the stored coordinates -- a bar placed from the document would float beside the
	 * stroke rather than over it. `_drawn` is the geometry the last paint actually used.
	 *
	 * NULL FOR A LINE THAT IS NOT DRAWN, which is how the bar learns to let go: somebody else
	 * rubbing it out, or the reader putting the pulled-in lines away.
	 */
	_tieAt(id) {
		const shape = this._drawn?.shapes?.get(id);
		const graph = this._drawn?.graph;
		const edge = graph?.edges?.[id];
		if (!shape || !edge) return null;
		// The caption where there is one, and the honest middle of the stroke where there is not.
		// See `edgeShapes`, which works both out from one curve.
		const at = shape.anchor ?? shape.mid;
		if (!at) return null;
		const from = graph.nodes[edge.a];
		const to = graph.nodes[edge.b];
		// Live names, as the faces show them: a renamed actor's old name on the arrows read as somebody else.
		const names = { a: from ? this._nameOf(graph, edge.a) : "", b: to ? this._nameOf(graph, edge.b) : "" };
		return {
			edge,
			// `x` is what decides which way the two one-way arrows point, and it is the SEAT this
			// view gave them rather than the stored one, for the reason above.
			from: { name: names.a, x: from?.x ?? 0 },
			to: { name: names.b, x: to?.x ?? 0 },
			// The arrow buttons in the two people's own names. A tie set the wrong way round is
			// invisible in the writing and glaring on the board, and "which end did I draw from" is
			// not a thing anybody remembers -- the same reasoning the dialog's family-tie options
			// are named under.
			// Keyed by the four answers themselves (`RELMAP_DIRS`), which is what the buttons carry and
			// what the bar reads: a second set of names re-keyed on arrival was two vocabularies for one
			// four-valued enum.
			said: {
				none: localize("stonetop.relmap.dirs.none"),
				both: localize("stonetop.relmap.dirs.both"),
				"a-b": format("stonetop.relmap.dirToward", { name: names.b }),
				"b-a": format("stonetop.relmap.dirToward", { name: names.a }),
			},
			at,
			// WHERE THE WHOLE STROKE RUNS, and not only where its middle is. `at` is one point, and one
			// point cannot tell the bar which way the line leaves it: a near-vertical link has its top
			// half directly above its own middle, so a bar seated "above the middle" sits across it.
			// Handed over as the drawn curve for the bar to walk. See `place`.
			curve: shape.curve ?? null,
		};
	}

	/**
	 * Draw a line between two people, and hand it straight to the reader to say what it is.
	 *
	 * NOTHING IS ASKED FIRST. This used to open the editor window, which meant the gesture was
	 * drag, release, wait for a window, type, press Save -- five steps to draw one line, on a board
	 * where somebody is drawing six while the table talks. The line exists the moment it is
	 * released, in the map's own pen, saying nothing; the bar opens over it with the caret in the
	 * writing field, which is the same place clicking an existing line lands. So "draw a line and
	 * say what it is" and "click a line and say what it is" are now one gesture with one shape.
	 *
	 * A LINE SAYING NOTHING IS A REAL ANSWER, which is what makes that safe: two people joined by a
	 * line nobody has captioned is exactly what a table draws while working out who knows whom, and
	 * it can be typed on at any point afterwards. Drawn by mistake, it is one press on the undo --
	 * or the trash at the end of the bar that is already open over it.
	 *
	 * IT ARRIVES IN THE MAP'S OWN PEN, though, and not in the shipped defaults: whatever colour,
	 * stroke and caption size were last chosen on this map, by anybody at the table. See
	 * relmap/relmap-pen.js.
	 *
	 * ⚠ AND NO FAMILY TIE IS GUESSED AT. The editor guessed one from the caption as it was typed,
	 * and there is no caption yet at the moment this runs. Left UNSET, which is not the same as
	 * "not family": it is the state "find family ties" looks for, so a line captioned "her mother"
	 * a moment from now is still caught by the one press that catches all of them.
	 */
	async _createLink(a, b) {
		if (a === b) return;
		const doc = this.boardDoc;
		const graph = readGraph(doc);
		if (!graph.nodes[a] || !graph.nodes[b]) return;
		const id = foundry.utils.randomID();
		// ⚠ IN THE PEN THIS MAP IS BEING DRAWN WITH, which is the one thing about a new line that
		// is not the shipped default: its colour, its stroke and its caption size are whichever were
		// last chosen on this map, by anybody at the table. A table that has settled on dotted plum
		// for the rumours would otherwise get slate and solid on every line and have to say it again
		// on the bar afterwards, on a board where six lines are drawn while they talk. See
		// relmap/relmap-pen.js, which is also where the one field NOT remembered -- which way the
		// line is read -- is argued out.
		//
		// The shipped defaults on a map nobody has chosen anything on, which is `addEdgePatch`'s own
		// answer and every line ever drawn before this existed. The size this READER last asked for
		// is the seed for that case alone; `penFor` says why it still gets a say.
		const pen = penFor(this.entry, { size: getLastSize() });
		const written = await this._write(addEdgePatch(id, { a, b, ...pen }), {
			announce: format("stonetop.relmap.linked", {
				a: this._nameOf(graph, a), b: this._nameOf(graph, b),
			}),
			label: localize("stonetop.relmap.history.linked"),
		});
		// ⚠ NOT OPENED HERE, AND THIS IS THE TRAP THIS LINE EXISTS TO NAME. The bar places itself
		// over a line from the last PAINT -- `_tieAt` reads `_drawn`, the geometry the markup on
		// screen was built from -- and the paint standing at this moment was made before this line
		// existed. Asked now, it would find nothing, refuse to open, and the gesture would end with
		// a line drawn and no way to say what it is. So the id is left for the repaint the write
		// has already set off, which is the first moment there is a stroke to float over.
		// ⚠ AND ONLY WHILE THE READER IS STILL ON THAT BOARD. Switched away while the write was out, the
		// first repaint of the board arrived at went looking for a line it does not have, and put down
		// whatever bar the reader had raised there to do it.
		if (written && this._stillOn(doc)) this._pendingPick = id;
	}

	/**
	 * Rub one line off the map.
	 *
	 * ⚠ IT ASKS NOTHING, which is deliberate and is the one destructive gesture in this window that
	 * does not. Taking a PERSON off asks, because the portrait is not all that goes -- every line
	 * touching them goes too, and on a board zoomed into one corner the reader cannot see what they
	 * are agreeing to. A line is the opposite: it is one thing, the reader is
	 * looking straight at it, the bar asking is open ON it, and one press on the undo puts it back
	 * with everything it said. A confirm here would be the modal this bar exists to be rid of, on
	 * the surface a table clicks around on while talking.
	 *
	 * The bar has already let go by the time this runs -- `close` before `onRub` -- so nothing is
	 * left floating over a line that is no longer there.
	 */
	async _rubOutLink(id) {
		if (!readGraph(this.boardDoc).edges[id]) return;
		await this._write(dropEdgePatch(id), {
			announce: localize("stonetop.relmap.unlinked"),
			label: localize("stonetop.relmap.history.unlinked"),
		});
	}

	// ── Groups ──────────────────────────────────────────────────────────────
	//
	// A NAMED OUTLINE ROUND SOME PEOPLE: "The hunters", "The elders". What is stored is the name,
	// the colour, box or oval, and who is in it (relmap-store.js); the outline itself is worked out
	// from where those people stand on every paint, so it follows them when they move and can never
	// be left behind on bare paper. A person can be in several groups, and outlines may nest.

	/**
	 * One group as the bar wants it, off the PAINT: what it is, who is in it, and where on the board
	 * (percentages) its name sits. Null when the last paint drew no such group.
	 */
	_groupAt(id) {
		const shape = this._drawn?.groups?.get(id);
		if (!shape) return null;
		return {
			group: shape.group,
			members: shape.members,
			at: { left: shape.outline.name.left, top: shape.outline.name.top },
		};
	}

	/**
	 * A group's name on the board as it is painted NOW, which is where the focus goes back to once its
	 * bar is let go. Found by walking the board (`indexGroupParts`), never by a selector built out of a
	 * stored id, and asked at that moment because every repaint replaces it.
	 */
	_groupNameEl(id) {
		const board = this._boardEl();
		return board ? indexGroupParts(board).get(id)?.name ?? null : null;
	}

	/**
	 * One person as their label's bar wants them: the node AS STORED, and the point under their name
	 * (board percentages) where the label sits and the bar takes its place, off the PAINT. Null when the
	 * last paint drew nobody of that id.
	 */
	_personAt(id) {
		const graph = this._drawn?.graph;
		const painted = graph?.nodes?.[id];
		const board = this._drawn?.board;
		if (!painted || !board?.height) return null;
		// ⚠ THE PERSON AS STORED, NOT AS PAINTED: the paint carries the bar's own unsaved change
		// (`_withPersonDraft`), and a bar that took that for the stored person would think nothing changed.
		const stored = this._drawn?.stored ?? graph;
		const node = stored?.nodes?.[id] ?? painted;
		// WHERE THEY STAND NOW, an arrow-key nudge not yet written (or not yet back) included: read off
		// the paint alone, Enter on a label just after a nudge opened the bar where they had been.
		const spot = this._nodeAt(id, graph) ?? painted;
		// Under the name as the reader has it sized (`personReach`), which is where the label is drawn;
		// for somebody whose words stand over or beside the face, just under the face itself. By the
		// STORED side, so the bar stays put while the reader tries the sides in it.
		const below = (node.side ?? RELMAP_SIDE_DEFAULT) === RELMAP_SIDE_DEFAULT;
		const drop = below ? personReach(this._drawn?.scales?.name).subTop : RELMAP_NODE_PX / 2 + 4;
		return {
			node,
			at: { left: spot.x, top: spot.y + (drop / board.height) * 100 },
			// The top of the face, for a bar with no room below it to sit above the person instead.
			lift: { left: spot.x, top: spot.y - (RELMAP_NODE_PX / 2 / board.height) * 100 },
			// What a screen reader hears the bar called: WHOSE label it is, by the name as painted.
			label: format("stonetop.relmap.subtitle.bar", { name: this._nameOf(graph, id) }),
			// And the title over the bar: "Label for Lord Elroy".
			title: format("stonetop.relmap.subtitle.title", { name: this._nameOf(graph, id) }),
			// The chips they wear as painted, the bar's change included, in the order the board draws them.
			chips: chipsWorn(painted, graph),
			// The chips this board has as stored: the ones the bar's Delete can reach.
			boardChips: Object.keys(stored?.chips ?? {}),
		};
	}

	// ── Chips ("Dead", "Noble") ─────────────────────────────────────
	//
	// Kept per board and shared between boards by id: see relmap/relmap-chips.js. Put on, taken off and
	// changed in the person bar, shown at once and written with the label on its Save (`_savePerson`).

	/**
	 * What a new chip named in the chip form is: the chip already called that anywhere, or a new one.
	 * Two "Noble"s would be one chip twice in the menu.
	 */
	_newChip(def) {
		const named = def.name.toLocaleLowerCase();
		const twin = chipLibrary(readGraph(this.boardDoc), { doc: this.boardDoc })
			.find(chip => chip.name.toLocaleLowerCase() === named);
		if (!twin) return { id: foundry.utils.randomID(), ...def };
		// The reader chose a colour and an icon for a chip that turns out to exist already: say so,
		// or the form closing on a different-looking chip reads as their choice being ignored.
		if ((twin.ink ?? "") !== (def.ink ?? "") || (twin.icon ?? "") !== (def.icon ?? "")) {
			notifyNear(this, "info", format("stonetop.relmap.chips.usedTwin", { chip: twin.name }));
		}
		return { id: twin.id, name: twin.name, icon: twin.icon, ink: twin.ink };
	}

	/**
	 * Ask whether to delete a chip, saying how far it reaches. Nothing is written: the person bar shows
	 * it gone and `_savePerson` deletes it, off everybody on this board (undoable) and off every other
	 * board that has it (not). False when the reader thought better of it.
	 */
	async _dropChip(chipId) {
		const graph = readGraph(this.boardDoc);
		const chip = graph.chips[chipId];
		if (!chip) return false;
		const elsewhere = chipElsewhere(chipId, { doc: this.boardDoc });
		const body = [format("stonetop.relmap.chips.deleteBody", { chip: chip.name })];
		if (elsewhere) body.push(format("stonetop.relmap.chips.deleteElsewhere", { count: elsewhere }));
		const go = await this._confirm({
			title: format("stonetop.relmap.chips.deleteTitle", { chip: chip.name }),
			body: body.join(" "),
			confirm: localize("stonetop.relmap.chips.deleteYes"),
			cancel: localize("stonetop.relmap.chips.cancel"),
			danger: elsewhere > 0,
		});
		return !!go;
	}

	/**
	 * Core's file browser, for a chip's own icon: opened on `current` (or where it was last), in the
	 * browser window the reader is working in, and `pick` told the path chosen. Nothing is written: the
	 * chip form takes the path as if it had been typed.
	 *
	 * Browsed BEFORE it is drawn, so it can be drawn where the reader is: core's `render` browses first
	 * for a picker that has not, and draws it in the main window, whatever it was asked.
	 */
	async _browseChipImage(current, pick) {
		const FilePicker = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
		if (!FilePicker) return;
		// The bar asks first and hides its button; said here too, for a right taken away in between.
		if (game.user?.can?.("FILES_BROWSE") === false) {
			notifyNear(this, "warn", localize("stonetop.relmap.chips.browseGone"));
			return;
		}
		const where = hereRenderOptions();
		const picker = new FilePicker({ type: "image", current: current ?? "", callback: path => pick(path) });
		try {
			await picker.browse(undefined, { render: false });
			await picker.render({ force: true, ...where });
		} catch (err) {
			console.warn("Stonetop | relationship map: could not open the file browser", err);
		}
	}

	/**
	 * THE PERSON BAR'S CHANGE, SHOWN AND NOT WRITTEN: the board is repainted with it laid over the
	 * stored board (`_withPersonDraft`), for this reader alone. Null puts the board back as stored.
	 */
	_previewPerson(id, change) {
		if (!change && !this._personDraft) return;
		this._personDraft = change && id ? { id, change } : null;
		this._paintPersonDraft();
	}

	/**
	 * One repaint per frame for the bar's change, however many keys were typed in it: through `sync`,
	 * so a press held on the board still holds it back.
	 */
	_paintPersonDraft() {
		// The frames of the window the board is in: a hidden main window stops giving frames out, and
		// a popped-out map is often the only one in view. ⚠ AND ASKED AGAIN OF THE RIGHT ONE when the
		// board has moved since the last was asked for (utils/host-frame.js): a frame asked of a
		// popped-out window that Pop back in has closed never comes, and the bar's changes stopped
		// showing on the board for the rest of the session.
		this._personFrame ??= new HostFrame(() => hostWindow(this._root));
		if (this._personFrame.ask(() => this.sync())) return;
		// A host with no frames at all: the next task, once however many keys come first.
		if (this._personPaint) return;
		this._personPaint = true;
		setTimeout(() => {
			this._personPaint = false;
			this.sync();
		}, 0);
	}

	/** The board with the person bar's change on it: one saved and on its way first, then the open one. */
	_withPersonDraft(graph) {
		let out = graph;
		for (const draft of [this._landingPerson, this._personDraft]) {
			if (draft) out = withPersonChange(out, draft.id, draft.change);
		}
		return out;
	}

	/**
	 * The person bar's Save: the label, the side, the italics and the chips, as ONE write and one step of
	 * the undo. Never folded into the step before it: each Save is a change the reader chose to make.
	 * A chip changed here is then changed on every other board that has it, which is not undone.
	 *
	 * ⚠ HELD ON THE BOARD UNTIL IT LANDS (`_landingPerson`): the bar lets its change go as it closes,
	 * and the board would otherwise flash back to the old label until the server answered.
	 */
	async _savePerson(id, change) {
		if (!change) return false;
		const graph = readGraph(this.boardDoc);
		const { fields = {}, wear = [], off = [], defs = {}, drop = [] } = change;
		const patch = {};
		if (Object.keys(fields).length) Object.assign(patch, nodePatch(id, fields) ?? {});
		if (off.length) Object.assign(patch, nodeChipsPatch(id, [], off) ?? {});
		// A chip deleted: its definition and everybody's leaf for it, on this board.
		const dropped = new Set(drop.filter(chipId => graph.chips[chipId]));
		for (const chipId of dropped) Object.assign(patch, dropChipPatch(graph, chipId) ?? {});
		const worn = new Set();
		for (const chip of wear) {
			// The form's stand-in for a chip with no id yet is never stored: its Save gives it one.
			if (!chip?.id || chip.id === DRAFT_CHIP_ID || dropped.has(chip.id)) continue;
			worn.add(chip.id);
			// Defined on this board as changed, where it has never had it.
			Object.assign(patch, chipWearPatch(graph, id, { ...chip, ...(defs[chip.id] ?? {}) }) ?? {});
		}
		const spread = [];
		for (const [chipId, def] of Object.entries(defs)) {
			if (dropped.has(chipId)) continue;
			if (graph.chips[chipId]) Object.assign(patch, chipPatch(chipId, def) ?? {});
			else if (!worn.has(chipId)) continue;
			spread.push([chipId, def]);
		}
		// And off every other board that has it, once this one is written.
		for (const chipId of dropped) spread.push([chipId, null]);
		if (!Object.keys(patch).length) return false;
		const label = Object.keys(fields).length ? "editedPerson"
			: dropped.size ? "droppedChip"
				: wear.length || off.length ? "editedChips" : "editedChip";
		const landing = { id, change };
		this._landingPerson = landing;
		let written = false;
		try {
			written = await this._write(patch, {
				label: localize(`stonetop.relmap.history.${label}`),
				onto: { kind: "nodes", id }, graph,
			});
		} finally {
			if (this._landingPerson === landing) {
				this._landingPerson = null;
				// Refused or failed, the board goes back to what is stored.
				if (!written) this._paintPersonDraft();
			}
		}
		if (!written) return false;
		// THE ITALICS SAVED ARE WHAT THE NEXT NEW LABEL ON THIS BOARD STARTS IN (`labelItalicFor`). Not
		// awaited, as the line pen is not: it rides alongside the write the reader is looking at.
		if ("italic" in fields) rememberPen(this.entry, { italic: fields.italic });
		for (const [chipId, def] of spread) await spreadChip(chipId, def, { doc: this.boardDoc });
		return written;
	}

	/** A person's label on the board as painted NOW, for the focus to go back to. Walked, not built. */
	_subtitleEl(id) {
		const board = this._boardEl();
		if (!board) return null;
		for (const el of board.querySelectorAll?.("[data-relmap-subtitle]") ?? []) {
			if (el.dataset?.relmapSubtitle === id) return el;
		}
		return null;
	}

	/** Who is in a group, off the paint, for the drag layer to carry. */
	_groupMembersOf(id) {
		return this._drawn?.groups?.get(id)?.members ?? [];
	}

	/** Take hold of one group: its bar goes up, and the tie bar comes down. */
	_pickGroup(id, { returnTo = null, focusName = false } = {}) {
		this._openBar(this._groupBar, id, { returnTo, focusName });
	}

	/**
	 * THE GROUP TOOL ON THE FOOTER.
	 *
	 * With people selected, they become a group at once. With nobody selected, the board is ARMED:
	 * the next drag on open paper draws a box, and whoever is inside it becomes the group. Pressed
	 * again while armed, it stands down. Escape stands it down too (relmap-drag.js).
	 */
	_groupTool() {
		if (this._drawArmed) { this._armDraw(false); return; }
		if (this._linesArmed) this._armLines(false);
		if (this._selected.length) { this._makeGroup(this._selected); return; }
		this._armDraw(true);
		this._announce(localize("stonetop.relmap.groups.drawHint"));
	}

	_armDraw(on) {
		this._drawArmed = !!on;
		this._paintTools();
	}

	/**
	 * THE "DRAW LINES" TOOL ON THE FOOTER (user, 2026-10-07: "more, easier ways to draw these lines").
	 *
	 * While it is armed every face is a handle: a drag from anywhere on one draws a line, and a click
	 * picks somebody and a click on somebody else joins them (relmap-drag.js). It STAYS armed after a
	 * line, so a table can draw several in a row; pressed again, or Escape on the board, puts it down.
	 * It and the group tool are never armed at once, since both claim a plain press.
	 */
	_lineTool() {
		if (this._linesArmed) { this._armLines(false); return; }
		if (this._drawArmed) this._armDraw(false);
		this._armLines(true);
		this._announce(localize("stonetop.relmap.lineHint"));
	}

	// ── Forces ──────────────────────────────────────────────────────────────
	//
	// THE BOARD LAID OUT BY ITS OWN LINES, LIVE: every line pulls its two people together, everybody
	// pushes everybody else away, and the web drifts until the two balance (relmap/relmap-forces.js).
	//
	// ⚠ ON THIS READER'S SCREEN ONLY, UNTIL KEPT. Nothing below writes to the map except `_keepForces`.
	// The people are painted where the forces have them (`_withLanding` puts them there for every
	// repaint and preview), a drag or an arrow key moves somebody within the forces rather than on the
	// map (`_previewMoves`, `_moveNodes`), and Put back, or the Forces button again, drops the lot and
	// draws the board where the document still has it. A reader who set it running on the table's
	// careful layout has lost nothing until they say Keep, and Keep is one step of their undo.
	//
	// AND THE TABLE GOES ON AROUND IT. Another reader's change repaints this board as ever, and the
	// forces take it in (`_feedForces`): somebody added joins the web where they were put, a line drawn
	// pulls its two people together, and somebody MOVED in the document (another reader, or an undo)
	// is put where they were moved to, since that was a deliberate place.

	/** The Forces button on the footer: on, or off and put back. */
	_toggleForces() {
		if (this._forces) { this._stopForces({ said: "stonetop.relmap.forces.putBack" }); return; }
		this._startForces();
	}

	_startForces() {
		const doc = this.boardDoc;
		if (!doc || !this._boardEl()) return;
		// WHAT THE ARROW KEYS HAVE MOVED AND NOT YET WRITTEN goes down first, as a move of its own: it
		// was made before the forces, so it is not the forces' to keep or throw away.
		this._writeNudge();
		const graph = this._forcesSource(doc);
		// The simulation and its frames are the session's (relmap/relmap-forces.js); this window paints.
		this._forces = new ForcesSession(graph, boardMetrics(Object.keys(graph.nodes).length), {
			pull: getPull(),
			// Asked once as the forces start, not every frame.
			still: prefersReducedMotion(),
			host: () => hostWindow(this._root),
			paint: () => this._paintForces(),
			rest: () => this.sync(),
		});
		this._announce(localize("stonetop.relmap.forces.on"));
		this._paintTools();
		// Undo and Redo stand down while it runs: see `_stepHistory`.
		this._paintHistory();
		this._forces.run();
	}

	/**
	 * THE BOARD AS THE FORCES ARE TO READ IT, at the start and at every repaint after (`_feedForces`):
	 * the document, with anybody whose move is still on its way to the server where it sends them.
	 *
	 * ⚠ THE SAME AT BOTH ENDS. Started from the moves on their way and then fed the bare document, the
	 * forces read a person dropped a breath before Forces was pressed as MOVED by somebody else (back to
	 * where the document still had them), and then moved again when the write landed: they jumped back
	 * and forth. NOT `_withLanding`, which with forces on lays the forces' own picture over the top, and
	 * would tell them everybody had been moved to where they already are.
	 */
	_forcesSource(doc) {
		return withSpots(readGraph(doc), [...(this._landingNudge ?? [])]);
	}

	/**
	 * Forces off, with nothing kept: the board is drawn again where the document has it. `said` is
	 * what to tell a screen reader, and `repaint: false` is for a caller about to render anyway.
	 */
	_stopForces({ said = "", repaint = true } = {}) {
		// ⚠ A KEEP STILL WRITING IS NOT TO BRING THESE FORCES BACK if it fails: the reader has stopped
		// them since, or left the board. See `_keepForces`.
		this._keeping = null;
		const forces = this._forces;
		if (!forces) return;
		this._forces = null;
		forces.stop();
		// ⚠ AND THE ARROW KEYS' LAST MOVES WITH THEM, unwritten. With forces on, a nudge is the forces' like
		// any other move, and waits out its breath (`NUDGE_COMMIT_MS`) only to be put INTO them. Left
		// waiting, the timer went off after the forces had stopped, and wrote this reader's private
		// layout onto the map for the whole table, as a step of their undo. Everything the arrow keys
		// moved before Forces was pressed was written as it started (`_startForces`), so all of this is
		// the forces'. `_keepForces` puts it into them before it reads them.
		this._pendingNudge.clear();
		this._nudgeBatch?.clear();
		// The preview was built from the forces' picture of the board.
		this._preview = null;
		if (said) this._announce(localize(said));
		this._paintTools();
		this._paintHistory();
		if (repaint) this.sync();
	}

	/**
	 * KEEP: write everybody the forces have moved, as ONE step of this reader's undo, and stop.
	 *
	 * Stopped FIRST, so the write goes through `_moveNodes` as an ordinary move of several people, and
	 * the portraits stay where they are (`_moveNodes` holds them there until the server has them).
	 *
	 * ⚠ BUT ONLY PAUSED UNTIL THE WRITE HAS LANDED. A write refused (the server, a permission taken away
	 * mid-session) used to leave the forces stopped and the layout thrown away, with nothing written.
	 * Now the same session, web and all, comes back on, and the reader is told: they can try Keep again,
	 * or Put back.
	 */
	async _keepForces() {
		const forces = this._forces;
		if (!forces) return false;
		// THE ARROW KEYS' LAST MOVES, still waiting out their breath, are part of the layout on screen: put
		// into the forces now (with them on, `_writeNudge` writes nothing; see `_moveNodes`).
		this._writeNudge();
		// ⚠ AND THE BOARD AS THE DOCUMENT HAS IT NOW, not as the last repaint read it. A repaint can be held
		// back (a press, a focused field), and somebody another reader moved meanwhile is in the document
		// and not yet in the forces: read from that stale picture, Keep would write this reader's drift
		// over the other reader's move. Fed, they are pinned where they were put, and are not written.
		this._feedForces();
		const moves = forces.moved();
		const count = Object.keys(moves).length;
		const doc = this.boardDoc;
		this._stopForces({ repaint: !count });
		if (!count) {
			this._announce(localize("stonetop.relmap.forces.keptNothing"));
			return false;
		}
		this._keeping = forces;
		this._announce(format(count === 1 ? "stonetop.relmap.forces.keptOne" : "stonetop.relmap.forces.kept", { count }));
		// A refusal is told below, ONCE: in Keep's own words where the forces come back, and as any other
		// failed write where they do not. See `_writeNow`.
		let failed = null;
		const written = await this._moveNodes(moves, {
			label: localize("stonetop.relmap.history.forces"), onFail: err => { failed = err; },
		});
		const mine = this._keeping === forces;
		if (mine) this._keeping = null;
		if (written) return written;
		// THE SAME FORCES BACK, unless the reader has moved on since: started another (the button is
		// free while the write is out), stopped these, left the board, or closed the window.
		if (!mine || this._forces || !doc || this.boardDoc !== doc || this._closed) {
			if (failed && !this._closed) this.reportWriteFailure(localize("stonetop.relmap.noun"), failed);
			else this.sync();
			return false;
		}
		if (failed) console.error("Stonetop | relationship map: Could not keep the forces' layout.", failed);
		this._forces = forces;
		forces.resume();
		this._feedForces();
		this._paintTools();
		this._paintHistory();
		const said = localize("stonetop.relmap.forces.keepFailed");
		this._announce(said);
		notifyNear(this, "warn", said);
		this.sync();
		return false;
	}

	/** Every portrait, line and outline where the forces have them, without a repaint. */
	_paintForces() {
		const forces = this._forces;
		const root = this._root;
		if (!forces || !root) return;
		const spots = forces.sim.spots();
		// SOMEBODY HELD IS LEFT WHERE THEY ARE: the drag layer is carrying them by its own two custom
		// properties over the spot they were picked up from, or the arrow keys have put them somewhere
		// already. Written here as well, they would travel twice as far as the hand.
		const held = new Set(forces.sim.held());
		// Every portrait found in ONE walk of the board a frame, rather than one walk per person.
		const els = new Map();
		for (const el of root.querySelectorAll("[data-relmap-node]")) els.set(el.getAttribute("data-relmap-node"), el);
		for (const [id, at] of Object.entries(spots)) {
			if (!held.has(id)) this._paintNodeAt(id, at, els.get(id) ?? null);
		}
		// AN OPEN TIE OR GROUP BAR GOES WITH ITS LINE OR OUTLINE, as the person bar goes with its person
		// below. Both place themselves off the last PAINT (`_tieAt`, `_groupAt`), and the forces move
		// everything between paints: left to that, a bar hung over the paper its line had left until
		// the web came to rest. Carried from the shapes this frame has just drawn, so nothing is read twice.
		const tieBar = this._tieBar?.isOpen ? this._tieBar : null;
		const groupBar = this._groupBar?.isOpen ? this._groupBar : null;
		this._drawMoves(spots, {
			onEdge: tieBar ? shape => {
				if (shape.id === tieBar.id) tieBar.follow(shape.id, shape.anchor ?? shape.mid, shape.curve);
			} : null,
			onGroup: groupBar ? (id, outline) => {
				if (id === groupBar.id && outline?.name) {
					groupBar.slideTo(id, { left: outline.name.left, top: outline.name.top });
				}
			} : null,
		});
		// THE LIT WEB'S CAPTIONS ARE COPIES, laid over the board at full ink (`_paintLitCaptions`), and
		// the web moves under a pointer resting on somebody: copied again from the captions just moved,
		// or they hang where the web was. One person's lines, so a handful of copies a frame.
		if (this._lit) this._paintLitCaptions(root);
		const bar = this._personBar;
		if (bar?.isOpen && bar.id in spots) bar.follow();
	}

	/**
	 * People put somewhere with Forces on (a drop, an arrow key's write): let go of in the forces where
	 * they were put, and painted there. Nothing is written. Answers true, as a move that landed.
	 */
	_placeInForces(moves) {
		for (const [id, spot] of Object.entries(this._forces.place(moves))) this._paintNodeAt(id, spot);
		return true;
	}

	/**
	 * One portrait painted at a spot, in percentages, without a repaint. `el` where the caller has
	 * already found it. Answers whether they are on the board to paint.
	 */
	_paintNodeAt(id, spot, el = this._root?.querySelector(`[data-relmap-node="${id}"]`)) {
		if (!el) return false;
		el.style.left = `${spot.x}%`;
		el.style.top = `${spot.y}%`;
		return true;
	}

	/** The board as the document now has it, told to the forces, which start moving again if it changed. */
	_feedForces() {
		const forces = this._forces;
		const doc = this.boardDoc;
		if (!forces || !doc) return;
		// Read as the start read it (`_forcesSource` says why it must be the same).
		const graph = this._forcesSource(doc);
		forces.feed(graph, boardMetrics(Object.keys(graph.nodes).length));
	}

	/** The Pull dial in the Forces bar, moved one step, or put back to 100% by its readout. */
	_stepPull(button) {
		const step = Number(button?.dataset?.relmapStep) || 0;
		const now = getPull();
		const next = rememberPull(step === 0 ? RELMAP_PULL_BASE : now + step * RELMAP_PULL_STEP);
		this._paintPull(next);
		if (next === now) return;
		this._announce(format("stonetop.relmap.forces.pullNow", { pct: next }));
		this._forces?.setPull(next);
	}

	/** What the Pull dial says and which of its buttons may be pressed, for the template and the painter. */
	_pullDial(pull = getPull()) {
		return {
			pct: pull,
			atMin: pull <= RELMAP_PULL_MIN,
			atMax: pull >= RELMAP_PULL_MAX,
			atBase: pull === RELMAP_PULL_BASE,
			down: localize("stonetop.relmap.forces.pullDown"),
			up: localize("stonetop.relmap.forces.pullUp"),
			now: format("stonetop.relmap.forces.pullNow", { pct: pull }),
			reset: localize("stonetop.relmap.forces.pullReset"),
		};
	}

	/** The Pull dial written onto the bar after a press. */
	_paintPull(pull = getPull()) {
		const bar = this._root?.querySelector?.(".stonetop-relmap-forcebar");
		if (!bar) return;
		paintDial(bar, "[data-relmap-action='pull']", {
			pct: pull, min: RELMAP_PULL_MIN, max: RELMAP_PULL_MAX, base: RELMAP_PULL_BASE,
			now: format("stonetop.relmap.forces.pullNow", { pct: pull }),
		});
	}

	_armLines(on) {
		this._linesArmed = !!on;
		if (!this._linesArmed) this._teardownDrag?.stopAiming?.();
		this._paintTools();
	}

	/** Each armable tool's pressed state, and the board's cursor while one is armed. */
	_paintTools() {
		const root = this._root;
		if (!root) return;
		const board = root.querySelector?.(".stonetop-relmap");
		for (const tool of ARMABLE_TOOLS) {
			const on = !!this[tool.armed];
			root.querySelector?.(`[data-relmap-action='${tool.action}']`)?.setAttribute?.("aria-pressed", on ? "true" : "false");
			board?.classList?.toggle(tool.boardClass, on);
		}
		// FORCES IS NOT ARMED, it is a mode beside the others: "Draw lines" can be armed while the web
		// moves. So its button and its bar are written here, from its own state.
		const forces = !!this._forces;
		root.querySelector?.("[data-relmap-action='forces']")?.setAttribute?.("aria-pressed", forces ? "true" : "false");
		const forceBar = root.querySelector?.(".stonetop-relmap-forcebar");
		if (forceBar) forceBar.hidden = !forces;
		// ⚠ AND A GROUP'S RESIZE CORNERS GO AWAY WHILE IT RUNS (the stylesheet hides them under this class).
		// A resize is worked out against where the faces stand, which with forces on is this reader's
		// screen alone, and it writes who is in the group and how far its outline reaches for the whole
		// table: a shrink on the forces' layout took out of the group people who, on everybody else's
		// map, were well inside it. `_resizeUnder` refuses one as well, for a press already under way.
		board?.classList?.toggle("is-forced", forces);
	}

	/**
	 * A box drawn with the tool armed has been let go: `ids` is who is inside it, or null when the
	 * draw was abandoned. Either way the tool stands down; one box is one group.
	 */
	_drewGroup(ids) {
		this._armDraw(false);
		if (!ids) return;
		if (!ids.length) {
			this._announce(localize("stonetop.relmap.groups.empty"));
			return;
		}
		this._makeGroup(ids);
	}

	/**
	 * Draw a new group round these people, and hand it to the reader to name.
	 *
	 * NOTHING IS ASKED FIRST, for `_createLink`'s reason: the group exists the moment it is drawn,
	 * nameless, and its bar opens with the caret in the name. Drawn by mistake, it is one undo.
	 *
	 * ITS COLOUR IS THE FIRST OF THE EIGHT NO OTHER GROUP ON THIS BOARD IS WEARING, so two groups
	 * drawn one after the other can be told apart before anybody has chosen anything.
	 */
	async _makeGroup(ids) {
		const graph = readGraph(this.boardDoc);
		const members = [...new Set(ids ?? [])].filter(id => graph.nodes[id]);
		if (!members.length) return;
		const worn = new Set(Object.values(graph.groups ?? {}).map(group => group.ink));
		const ink = RELMAP_INKS.find(key => !worn.has(key)) ?? RELMAP_INKS[0];
		const id = foundry.utils.randomID();
		const written = await this._write(addGroupPatch(id, { members, ink }), {
			announce: format("stonetop.relmap.groups.made", { count: members.length }),
			label: localize("stonetop.relmap.history.grouped"),
			onto: { kind: "nodes", ids: members },
			graph,
		});
		if (!written) return;
		// The selection has become the group, so it is let go: what the reader does next is name it.
		this._select([], { final: false });
		// Opened by the repaint this write sets off, which is the first paint with the outline in it.
		// See `_createLink` for the same trap.
		this._pendingGroupPick = id;
	}

	/**
	 * Put the selected people into a group, or take them out of it. Taking out everybody left in it
	 * rubs the group out instead, in the same single write: an outline round nobody is nothing.
	 */
	async _regroup(id, way) {
		const graph = readGraph(this.boardDoc);
		const group = graph.groups?.[id];
		if (!group) return;
		const chosen = this._selected.filter(member => graph.nodes[member]);
		if (way === "add") {
			const add = chosen.filter(member => !group.members[member]);
			if (!add.length) return;
			await this._write(groupMembersPatch(id, add), {
				announce: format("stonetop.relmap.groups.added", { count: add.length }),
				label: localize("stonetop.relmap.history.groupMembers"),
				onto: { kind: "groups", id },
				graph,
			});
			return;
		}
		const take = chosen.filter(member => group.members[member]);
		if (!take.length) return;
		const left = Object.keys(group.members).filter(member => !take.includes(member));
		// Everybody out is the group rubbed out, and `_dropGroup` lets the bar go the way that needs.
		if (!left.length) {
			await this._dropGroup(id);
			return;
		}
		await this._write(groupMembersPatch(id, [], take), {
			announce: format("stonetop.relmap.groups.taken", { count: take.length }),
			label: localize("stonetop.relmap.history.groupMembers"),
			onto: { kind: "groups", id },
			graph,
		});
	}

	/**
	 * Rub one group out. Nobody in it moves or leaves the board, and the undo puts it back whole.
	 *
	 * ⚠ ITS BAR IS DISCARDED, NOT CLOSED. `close` writes whatever the bar is holding back -- a name
	 * half typed, a colour still waiting in the picker -- and that write would land a moment before
	 * the group goes: a second change recorded for one press, so one undo would bring the group back
	 * without the rest. The bar's own trash button discards for the same reason; this is every other
	 * way in (Delete on the name, taking everybody out).
	 */
	async _dropGroup(id) {
		const graph = readGraph(this.boardDoc);
		if (!graph.groups?.[id]) return;
		if (this._groupBar?.id === id) this._groupBar.discard();
		if (this._litGroup === id) this._lightGroup(null);
		await this._write(dropGroupPatch(id), {
			announce: localize("stonetop.relmap.groups.dropped"),
			label: localize("stonetop.relmap.history.ungrouped"),
			graph,
		});
	}

	/** Mark which outline the group bar is holding, and unmark the last one. */
	_paintPickedGroup(id) {
		for (const el of this._pickedGroupParts ?? []) el.classList?.remove("is-picked");
		this._pickedGroupParts = [];
		// Let go of the last group's corners first, whether or not there is a next: held, every frame
		// of a pan or a zoom kept sizing circles a repaint may already have taken off the board.
		this._pickedGrips = [];
		this._gripR = null;
		const board = id ? this._boardEl() : null;
		if (!board) return;
		const parts = indexGroupParts(board).get(id);
		for (const el of [parts?.group, parts?.name, parts?.gripset]) {
			if (!el) continue;
			el.classList?.add("is-picked");
			this._pickedGroupParts.push(el);
		}
		this._pickedGrips = parts?.grips ?? [];
		this._paintGrips();
	}

	/**
	 * THE RESIZE CORNERS AT ONE SIZE ON SCREEN, whatever the zoom: board pixels chosen to come out at
	 * `GROUP_GRIP_PX` across. Drawn in board pixels they shrank to specks on a board fitted into the
	 * window, which is the zoom it opens at, and this board has a reader on a magnifier. Only the held
	 * group's four, so a zoom step writes four attributes and not one per group. Written only when it
	 * CHANGES, since this runs on every painted frame of a pan as well.
	 */
	_paintGrips() {
		const grips = this._pickedGrips ?? [];
		if (!grips.length) return;
		const scale = Number(this._surface?.scale);
		const r = Math.round(((GROUP_GRIP_PX / 2) / (scale > 0 ? scale : 1)) * 10) / 10;
		if (r === this._gripR) return;
		this._gripR = r;
		for (const grip of grips) grip.setAttribute?.("r", String(r));
	}

	/**
	 * A GROUP'S CORNER DRAGGED (user, 2026-10-12: "We should be able to select it and then drag to
	 * increase or shrink its size"). The shape the group would have with that corner at `at` (board
	 * percentages), and who would still be in it: worked out against the outline as last painted, since
	 * the drag layer defers every repaint while it is busy and that paint is the one the corner was
	 * picked up from.
	 *
	 * ⚠ SHRINKING CAN TAKE PEOPLE OUT (user, same day: "allow the groups to be shrunk so that actors that
	 * were in the group to begin with might not be when they're done shrinking"). A member stays while
	 * their face's centre is inside the shape (`insideGroupShape`), so a corner dragged in across them
	 * leaves them out. `square` is Shift held: a square box, a round oval.
	 *
	 * @returns {{rect: object, grow: object, staying: string[], leaving: string[]}|null}
	 */
	_resizeUnder(id, corner, at, { square = false } = {}) {
		// NOT WITH ARRANGE ON: their corners are hidden then, for the reason `_paintTools` gives. Null is
		// a resize refused, which puts the outline back and writes nothing (`_resizeGroup`).
		if (this._forces) return null;
		const shape = this._drawn?.groups?.get(id);
		const board = this._drawn?.board;
		if (!shape || !board || !at) return null;
		const px = spot => ({ x: (spot.x / 100) * board.width, y: (spot.y / 100) * board.height });
		// The graph as painted, read ONCE: this runs every frame of the drag, and `_nodeAt` without one
		// normalises the whole board again for every member.
		const graph = this._drawn.graph ?? readGraph(this.boardDoc);
		// Never smaller than the biggest of them alone, label and all: see `groupFloor`.
		const min = groupFloor(shape.members.map(member => graph?.nodes?.[member]));
		const asked = resizeRect(shape.outline.rect, corner, px({ x: at.left, y: at.top }), { square, min });
		if (!asked) return null;
		// HELD TO WHAT WILL BE STORED: the offsets are capped (`readGroupGrow`), and the rectangle who
		// stays is judged against has to be the one the outline is drawn on once it is let go.
		const grow = growFor(shape.outline.snug, asked);
		const rect = grownRect(shape.outline.snug, grow);
		const staying = [];
		const leaving = [];
		for (const member of shape.members) {
			const spot = this._nodeAt(member, graph);
			(spot && insideGroupShape(shape.group.shape, rect, px(spot)) ? staying : leaving).push(member);
		}
		return { rect, grow, staying, leaving };
	}

	/**
	 * One frame of a resize: every outline redrawn with this group on its new rectangle. EVERY one and
	 * not only this group's, since a group drawn round this one grows with it. The same builder as the
	 * paint, so the drop lands exactly where the reader watched it settle. And the people who would
	 * still be in it are RINGED in its colour, so a reader shrinking it sees who is about to leave
	 * before letting go (the ring the pointer resting on a group puts on its people).
	 *
	 * `resize` null puts the board back as it is stored, for a resize abandoned or refused.
	 */
	_previewResize(id, resize) {
		// With forces on there is no resize to show (`_resizeUnder`), and the outlines are theirs to draw.
		if (this._forces) return;
		const board = this._boardEl();
		if (!board) return;
		let preview = this._resizePreview;
		if (preview?.id !== id) {
			const plan = this._plan(readGraph(this.boardDoc));
			preview = this._resizePreview = {
				id, graph: plan.graph, board: plan.board, scales: plan.scales,
				within: groupsInside(plan.graph.groups ?? {}), parts: indexGroupParts(board),
				stored: plan.graph.groups?.[id]?.grow ?? null,
			};
		}
		const group = preview.graph.groups?.[id];
		if (!group) return;
		group.grow = resize?.grow ?? preview.stored;
		for (const { id: shown, outline } of groupShapes(preview.graph, preview.board, {
			within: preview.within, wordScale: preview.scales?.word,
		})) {
			redrawGroup(preview.parts.get(shown), shown, outline);
		}
		if (!resize) { this._lightGroup(this._litGroup); return; }
		const root = this._root;
		const { inkKey, inkHex } = inkPaint(group.ink);
		root?.style?.setProperty?.("--relmap-group-ink", inkHex || `var(--st-relmap-ink-${inkKey})`);
		const staying = new Set(resize.staying);
		root?.querySelectorAll?.("[data-relmap-node]")?.forEach?.(el => {
			el.classList?.toggle("is-in-group", staying.has(el.dataset.relmapNode));
		});
	}

	/** That resize is over: put the outlines back when it was abandoned, and let the preview go. */
	_endResize(id, abandoned) {
		if (abandoned) this._previewResize(id, null);
		else this._lightGroup(this._litGroup);
		this._resizePreview = null;
	}

	/**
	 * And let go of: the group keeps that shape, and anybody the corner was dragged in across leaves
	 * it, in ONE write and one step of the undo.
	 *
	 * The offsets are measured again against the people STILL IN IT when anybody left, because the
	 * snug outline is theirs now: measured against the old one, the outline would jump on the repaint.
	 * A resize that would leave NOBODY in the group is refused, since an outline round nobody is
	 * nothing and the group would vanish with it; the Delete on the bar is the way to do that.
	 */
	async _resizeGroup(id, corner, at, { square = false } = {}) {
		const resize = this._resizeUnder(id, corner, at, { square });
		if (!resize) return;
		const graph = readGraph(this.boardDoc);
		const group = graph.groups?.[id];
		if (!group) return;
		if (!resize.staying.length) {
			this._previewResize(id, null);
			this._resizePreview = null;
			this._announce(localize("stonetop.relmap.groups.resizeEmpty"));
			return;
		}
		let { grow } = resize;
		if (resize.leaving.length) {
			const after = foundry.utils.deepClone(graph);
			after.groups[id].members = Object.fromEntries(resize.staying.map(member => [member, true]));
			after.groups[id].grow = null;
			const snug = groupShapes(after, this._drawn.board, {
				only: new Set([id]), wordScale: this._drawn.scales?.word,
			}).find(shape => shape.id === id)?.outline?.snug;
			grow = growFor(snug, resize.rect);
		}
		const was = group.grow;
		const same = Object.keys(grow).every(side => grow[side] === was?.[side]);
		if (same && !resize.leaving.length) return;
		await this._write({
			...(same ? {} : groupPatch(id, { grow })),
			...(groupMembersPatch(id, [], resize.leaving) ?? {}),
		}, {
			announce: resize.leaving.length
				? format("stonetop.relmap.groups.resizedOut", { count: resize.leaving.length })
				: "",
			label: localize("stonetop.relmap.history.resizedGroup"),
			onto: { kind: "groups", id },
			graph,
		});
	}

	/**
	 * Light one group's people, or nobody's: its members' faces are ringed, which is what answers "is
	 * that face inside the box one of them, or only standing there?". NOBODY ELSE IS DIMMED, for the
	 * reason the lit web gives in the stylesheet: a half-faded face reads as somebody taken off the
	 * board. Straight onto the elements, like `_lightPerson`, and put back after every repaint.
	 */
	_lightGroup(id) {
		const root = this._root;
		const shape = id ? this._drawn?.groups?.get(id) : null;
		this._litGroup = shape ? id : null;
		if (!root) return;
		const members = new Set(shape?.members ?? []);
		// The members' ring is drawn in the group's own colour: a token for one of the eight, the hex
		// itself for a colour of the table's own. See `.stonetop-relmap-node.is-in-group`.
		const ink = shape?.group?.ink;
		if (ink) {
			const { inkKey, inkHex } = inkPaint(ink);
			root.style?.setProperty?.("--relmap-group-ink", inkHex || `var(--st-relmap-ink-${inkKey})`);
		}
		root.querySelectorAll?.("[data-relmap-node]")?.forEach?.(el => {
			el.classList?.toggle("is-in-group", !!shape && members.has(el.dataset.relmapNode));
		});
		root.querySelectorAll?.("[data-relmap-group-shape], [data-relmap-group]")?.forEach?.(el => {
			const mine = el.dataset.relmapGroupShape ?? el.dataset.relmapGroup;
			el.classList?.toggle("is-lit", !!shape && mine === id);
		});
	}

	/**
	 * Take somebody off the map, with every line that touched them.
	 *
	 * TWO WAYS IN, one confirm. Delete on a focused portrait, and the trash can a right press puts
	 * on one (`_armRemove`); both land here, because a gesture that removed somebody without asking
	 * would be a different rule for the mouse than for the keyboard on the same board.
	 *
	 * Confirmed, where rubbing out a LINE is not, and the difference is what else goes: a line is
	 * one thing the reader is looking straight at, and a person takes every line touching them with
	 * them — on a board zoomed into one corner, that is a list the reader cannot see. So the count
	 * is IN the question, and nobody learns about those lines afterwards. The undo would put it all
	 * back (`_write` records this as one step), but it is this reader's own and lasts as long as
	 * their window, which is not a thing to spend somebody else's notes on. The buttons NAME the
	 * outcome rather than answering a question the reader has to hold in their head.
	 */
	async _removePerson(id) {
		const doc = this.boardDoc;
		const graph = readGraph(doc);
		const node = graph.nodes[id];
		if (!node) return;
		// The name the face shows, which is the live actor's, not the one stored when they were added.
		const name = this._nameOf(graph, id);
		const links = Object.values(graph.edges).filter(e => e.a === id || e.b === id).length;
		const ok = await this._confirm({
			title: localize("stonetop.relmap.removeTitle"),
			body: links
				? format("stonetop.relmap.removeBodyLinks", { name, count: links })
				: format("stonetop.relmap.removeBody", { name }),
			confirm: format("stonetop.relmap.removeConfirm", { name }),
			cancel: localize("stonetop.relmap.removeCancel"),
		});
		if (!ok || !this._stillOn(doc)) return;
		// READ AGAIN NOW THE ANSWER IS IN, for the reason `_addPerson` gives: a line drawn to them while the
		// question was up is one this removal has to take with it, and somebody else may have taken them
		// off already.
		const now = readGraph(doc);
		if (!now.nodes[id]) return;
		await this._write(dropNodePatch(now, id), {
			announce: format("stonetop.relmap.removed", { name }),
			label: format("stonetop.relmap.history.removed", { name }),
		});
	}

	// ── The bar ─────────────────────────────────────────────────────────────

	async _onToolClick(ev) {
		const tool = TOOLS[ev.currentTarget.dataset.relmapAction];
		if (!tool || (tool.needsEdit && !this.canEdit) || (tool.needsAddMap && !this.canAddMap)) return;
		if (tool.needsActorCreate && !mayCreateActors()) return;
		return tool.run(this, ev.currentTarget);
	}

	async _addPerson() {
		// Who is on a board already, by the actor they stand for: asked before the chooser and again after.
		const uuidsOn = board => new Set(Object.values(board.nodes).map(n => n.uuid).filter(Boolean));
		const doc = this.boardDoc;
		const graph = readGraph(doc);
		const already = uuidsOn(graph);
		// ⚠ ONLY WHO THIS READER CAN SEE (`visible`: Limited or better, everybody for a GM), the same
		// people the Actors sidebar shows them and so the same people they could drag on. Every actor in
		// the world reaches every client, so without this a player's chooser named and pictured the NPCs
		// the GM is keeping back, and let them seat one on a shared board.
		const actors = (game.actors?.contents ?? [])
			.filter(actor => ["character", "npc"].includes(actor.type) && !already.has(actor.uuid)
				&& actor.visible !== false);
		if (!actors.length) {
			notifyNear(this, "info", localize("stonetop.relmap.everyoneAdded"));
			return;
		}
		// THE ACTOR RIDES ALONG on each row, and not only their name: it is what sorts the chooser
		// into the village's own lists (players, residents, neighbours) and what puts each person's
		// face beside their name. See utils/people-groups.js.
		const chosen = await pickPersonToAdd({
			options: actors.map(actor => ({ id: actor.uuid, name: actor.name, actor })),
		});
		// An array, because that window takes as many answers as the reader ticks. Nobody ticked
		// cannot happen (its button is dead until somebody is), so an empty one means backing out.
		// Keyed rather than scanned: a reader adding half the village to a board with the rest of it
		// already on would otherwise walk the candidate list once per person they ticked.
		const byUuid = new Map(actors.map(actor => [actor.uuid, actor]));
		if (!chosen?.length || !this._stillOn(doc)) return;
		// ⚠ READ AGAIN NOW THE ANSWER IS IN. The chooser is not modal, and the table goes on working while
		// it is up: somebody else putting the same person on this board -- or the party's and the village's
		// own seating, on the GM's client -- or seating somebody right where this reader's arrivals were
		// about to go. Seated against the board as it was when the question was asked, those people
		// arrived twice, or on each other's laps.
		const now = readGraph(doc);
		const onBoard = uuidsOn(now);
		const picked = chosen.map(uuid => byUuid.get(uuid)).filter(actor => actor && !onBoard.has(actor.uuid));
		if (!picked.length) return;
		if (picked.length === 1) {
			const [actor] = picked;
			await this._addNodeFor(actor, freeSpot(takenSpots(now), { r: this._boardSize(now).r }));
			return;
		}
		await this._addNodesFor(now, picked);
	}

	/**
	 * Make a new NPC and put them on this board, in one go.
	 *
	 * THE SIDEBAR'S OWN PERSON FLOW, not a second one: the same Resident / Neighbor / Someone else
	 * question, the same worksheet, and a Resident or Neighbor filed on the steading's roster as they
	 * are made. What differs is the end: their sheet is NOT opened over the map (the worksheet has
	 * just asked what it would), and they are seated where "Add someone" would have put them.
	 *
	 * ⚠ THE PERSON EXISTS WHATEVER HAPPENS TO THE BOARD. The worksheet is not modal, so the board can
	 * change or vanish while it is up, and `_stillOn`'s "nothing was changed" would then be a lie: an
	 * actor was made. So that case says what WAS done, and how to finish the job.
	 *
	 * `create` is the seam the tests use; the real flow is imported only when somebody presses the
	 * button, because the window has no other business with the sidebar's creation dialogs.
	 */
	async _createPerson(create = null) {
		if (!mayCreateActors()) return;
		const doc = this.boardDoc;
		create ??= (await import("./create-actor-dialog.js")).createPerson;
		const actor = await create({ openSheet: false });
		if (!actor) return;
		if (this.boardDoc !== doc) {
			notifyNear(this, "info", format("stonetop.relmap.createdNotSeated", { name: actor.name }));
			return;
		}
		// Read again now the worksheet is done, for the reason `_addPerson` gives.
		const now = readGraph(doc);
		await this._addNodeFor(actor, freeSpot(takenSpots(now), { r: this._boardSize(now).r }));
	}

	/**
	 * Seat several people at once, in ONE write.
	 *
	 * NOT A LOOP OVER `_addNodeFor`, and the difference is what the table sees. Six calls is six
	 * document updates, six broadcasts and six repaints on every open window, six lines in the chat
	 * of announcements, and six steps to undo something the reader did once. It is also six seatings
	 * worked out against a board that has not been written yet, so the second arrival lands on the
	 * first: `freeSpot` reads the graph, and the graph does not know about anybody still in flight.
	 *
	 * `seatArrivals` is the same seater the party and village boards fill themselves with, which is
	 * what keeps a newcomer off somebody's lap here too: it sizes the portraits for the board these
	 * people are about to MAKE (the sheet grows with its cast), keeps its own list of what is taken
	 * as it goes, and lays a whole ring out where the board it is filling is empty.
	 */
	async _addNodesFor(graph, actors) {
		const seating = seatArrivals(graph, actors.map(actor => ({
			uuid: actor.uuid, name: actor.name, img: actor.img ?? "",
		})));
		// A dead actor arrives wearing the Dead chip, in the same write (relmap/relmap-dead.js).
		const patch = seatPatch(graph, seating.nodes);
		if (!Object.keys(patch).length) return;
		const count = Object.keys(seating.nodes).length;
		return this._write(patch, {
			announce: format("stonetop.relmap.addedCount", { count }),
			label: format("stonetop.relmap.history.addedCount", { count }),
		});
	}

	async _addNodeFor(actor, spot) {
		const id = foundry.utils.randomID();
		const graph = readGraph(this.boardDoc);
		// A dead actor arrives wearing the Dead chip, in the same write (relmap/relmap-dead.js).
		const patch = seatPatch(graph, {
			[id]: { uuid: actor.uuid, name: actor.name, img: actor.img ?? "", x: spot.left, y: spot.top },
		}, { resolve: () => actor });
		return this._write(Object.keys(patch).length ? patch : null, {
			announce: format("stonetop.relmap.added", { name: actor.name }),
			label: format("stonetop.relmap.history.added", { name: actor.name }),
		});
	}

	// ── The words along the lines ────────────────────────────────────────────

	/**
	 * Take the writing off every line on this board, or put it back.
	 *
	 * WHAT IT IS FOR IS A BOARD NOBODY CAN READ. A village of forty carries a hundred lines, every
	 * one of them captioned, and at the zoom that fits the whole board into the window the words
	 * are a grey thicket over the diagram: the shape of who knows whom -- which is the question a
	 * whole board is being looked at to answer -- is the thing the writing buries. Off, the same
	 * board is a web of coloured strokes between faces, and every caption is still one press away.
	 *
	 * THE READER'S OWN, AND IT WRITES NOTHING. No caption is changed, shortened or rubbed out;
	 * nobody else's window moves; unticking it brings every word straight back. It is the one
	 * control in here that a reader who may only look can reach, and deliberately so -- the person
	 * most in need of quieting a hundred captions is exactly the player who may not touch them.
	 *
	 * ⚠ A CLASS AND NOT A REPAINT, which is the difference between this and the filter it replaced.
	 * The old checkbox took whole LINES out of the picture, and lines are measured: the fans, the
	 * dodges and the room each caption has all had to be worked out again, so it had to repaint.
	 * Words are only painted. The gaps cut in the strokes for them are the one thing a stylesheet cannot put
	 * back -- a gap is a length missing from the path data -- and `_paintLineGaps` writes the
	 * unbroken form that every shape has been carrying all along.
	 *
	 * ⚠ EXCEPT THE LINE THE READER IS HOLDING: the caption is where they see how their typing will
	 * look. A reader who turned the words off and then clicked a line to write on it would see the
	 * words in the bar's box and nowhere on the board.
	 *
	 * ⚠ AND THIS IS THE ONLY WAY THE WORDS GO. Zooming out does not take them: the board paints its
	 * captions at every scale (`_paintCaptionZoom`), so a quiet board is one somebody asked for.
	 */
	_toggleLabels(box) {
		this._hideLabels = !!box?.checked;
		// Said BEFORE the board changes under it, as every other announcement in this window is: a
		// message posted after a repaint can land on markup that has already been thrown away.
		this._announce(localize(`stonetop.relmap.labelsNow.${this._hideLabels ? "on" : "off"}`));
		this._root?.classList?.toggle?.("captions-off", this._hideLabels);
		// The holes in the strokes, healed or cut again. The class alone leaves a board of lines
		// with conspicuous breaks in them for nothing.
		this._paintLineGaps();
	}

	/**
	 * HOW HEAVILY THIS READER WANTS THE BOARD DRAWN, moved one step, or put back to the base.
	 *
	 * Three of these stand on the footer beside the captions box (`.stonetop-relmap-heft`): the
	 * arrowheads, the strokes and the writing, each a percentage of what the stylesheet sets. The
	 * button says which one and which way in its own `data-` attributes; a step of zero is the
	 * readout between the two, which is a press that puts that one back to 100%.
	 *
	 * ⚠ NOTHING HERE TOUCHES THE MAP, and that is the whole shape of this control. It writes to
	 * this reader's browser (relmap/relmap-weights.js says at length why it is not stored on the
	 * board) and it repaints this window. Nobody else's board moves, no history entry is made, and
	 * there is nothing for the undo button to take back -- which is also why it is ungated: a
	 * reader who may only look wants it more than anybody.
	 *
	 * ⚠ THE STYLESHEET IS TOLD FIRST AND THE BOARD IS REDRAWN SECOND, in that order, because the
	 * redraw MEASURES. `_repaintBoard` ends in `_fitGapsToPaint`, which reads a real caption's
	 * computed size off the document to decide how much of each sentence fits and how big a hole to
	 * cut for it; run before the new weight is on the root, every one of those measurements would be
	 * taken at the old size and the whole board would be cut for writing it is no longer set in.
	 *
	 * SAID BEFORE THE BOARD CHANGES UNDER IT, as every other announcement in this window is: a
	 * message posted after a repaint can land on markup that has already been thrown away.
	 */
	async _stepWeight(button) {
		const key = button?.dataset?.relmapWeight;
		if (!RELMAP_WEIGHTS.includes(key)) return;
		const step = Number(button.dataset.relmapStep) || 0;
		const now = getWeights();
		// A STEP OF ZERO IS THE READOUT, and the readout is the way back to the base. Written as a
		// step rather than as a third action because it is the same question about the same one of
		// the three, and a `weightreset` beside `weight` would be a second entry in the tools table
		// that had to be kept in step with this one.
		const want = step === 0 ? RELMAP_WEIGHT_BASE : now[key] + step * RELMAP_WEIGHT_STEP;
		const next = setWeights({ [key]: want });
		if (next[key] === now[key]) return;
		this._announce(format("stonetop.relmap.weightNow", {
			name: localize(`stonetop.relmap.weights.${key}.name`),
			pct: next[key],
		}));
		this._paintWeights(next);
		await this._repaintBoard();
	}

	/**
	 * Write the three weights onto the window: what the stylesheet paints at, and what the corner
	 * says it is painting at.
	 *
	 * ⚠ THE PROPERTIES GO ON THE ROOT AND NOT ON THE BOARD, though only the board is drawn from
	 * them. `_repaintBoard` replaces the board's innerHTML but never the board element itself, so
	 * either would survive a repaint; the root is where `--relmap-say-px` already lives, and one
	 * element carrying every custom property this window sets is one place to look.
	 *
	 * ⚠ AND THE FIRST PAINT DOES NOT COME THROUGH HERE. The properties are printed onto the root by
	 * the template (`weightStyle`), because `activateListeners` measures the captions the moment the
	 * markup lands and anything written after that would be a board measured at one size and painted
	 * at another. This is the writer for every press after it.
	 */
	_paintWeights(weights = getWeights()) {
		const root = this._root;
		if (!root) return;
		const scales = weightScales(weights);
		for (const key of RELMAP_WEIGHTS) {
			root.style?.setProperty?.(`--relmap-${key}-scale`, String(scales[key]));
			const pct = weights[key];
			paintDial(root, `[data-relmap-weight="${key}"]`, {
				pct, min: RELMAP_WEIGHT_MIN, max: RELMAP_WEIGHT_MAX, base: RELMAP_WEIGHT_BASE,
				now: format("stonetop.relmap.weightNow", { name: localize(`stonetop.relmap.weights.${key}.name`), pct }),
			});
		}
	}

	/**
	 * Open the board in front of the reader as a window of its own.
	 *
	 * ⚠ THE PAGE GOES WITH IT. A reader presses this while looking at one particular board of
	 * this map, and a window that opened on whichever page comes first would be a different
	 * picture than the one they were pointing at. `openRelationshipMap` forwards a `pageId` both
	 * to a window it makes and to one already open, which is the same route the Journal sidebar
	 * and window-restore take.
	 *
	 * WRITTEN HERE RATHER THAN ON THE PANEL because it says something true of any surface: bring
	 * up a window on this board. On the window itself that resolves to bringing itself to the
	 * front, which is harmless and is why the button is gated on the CONTEXT rather than on a
	 * method existing. The two boards that result are peers, not a copy and an original -- both
	 * read the same document and both repaint from the same hooks -- exactly as the expedition's
	 * map panel and its popped-out window are.
	 */
	_popOut() {
		const entry = this.entry;
		if (!entry) return null;
		return openRelationshipMap(entry, this._pageId ? { pageId: this._pageId } : {});
	}

	/**
	 * Light up one person's whole web, or nobody's.
	 *
	 * WHAT IT IS FOR IS THE QUESTION A DENSE BOARD CANNOT ANSWER: not "what does this one line
	 * say" but "what does everybody think of her". Resting on a face marks every line and caption
	 * touching it, and the stylesheet quiets the rest. It is what lets a board with two hundred
	 * lines on it still be read a person at a time, and it is the whole of what a crowded board has
	 * now that the captions cycle is gone.
	 *
	 * Written straight onto the elements rather than through a repaint: this fires on every
	 * pointer crossing a portrait, and a repaint per crossing would be a re-render of the whole
	 * board at the speed of a moving mouse.
	 */
	_lightPerson(id) {
		const want = id ?? null;
		const root = this._root;
		if (!root) { this._lit = want; return; }
		// Found by walking and reading `dataset`, never by building a selector out of a stored id:
		// an id goes into a selector as TEXT, and the first one with a colon or a quote in it is a
		// syntax error. `indexEdgeParts` at the foot of this file makes the same choice.
		// SOMEBODY NO LONGER ON THE BOARD IS NOBODY. This is put back after every repaint, and the
		// repaint may be the one that carried away the very person the pointer was resting on:
		// another player taking them off the map. Left alone, the board would dim everything to
		// light up a web that is not there any more. Walked rather than spread into an array: this
		// runs on every change of the lit person, which is dozens a second across a busy board.
		let onBoard = false;
		for (const el of root.querySelectorAll?.("[data-relmap-node]") ?? []) {
			if (el.dataset.relmapNode === want) { onBoard = true; break; }
		}
		this._lit = onBoard ? want : null;
		root.classList.toggle("is-lit", !!this._lit);
		// EVERY STROKE SAYS WHO IT JOINS, in one list and one attribute, whether it joins two
		// people or a whole household. A household's stroke stands for as many ties as it has
		// children, so resting on any one of them lights the parents, the bar, the rail and every
		// sibling; an ordinary line's list is simply its two ends. Two encodings of one idea would
		// be two loops here and a third the day a stroke joins three people some other way.
		//
		// THE STROKES AND THE CAPTIONS, AND NOT THE FACES. Marking the people at the far end of a
		// lit line was what let the stylesheet dim the rest of them, and that dimming is gone: the
		// faces stay at full strength and the quieting is done on the ties alone.
		//
		// Matched on the padded string rather than by splitting it: the list is space-separated ids,
		// which cannot themselves hold a space, so a padded `includes` is the same test without the
		// two arrays per element that `split().filter()` cost — and this sweep visits every stroke
		// AND every caption on the board each time the pointer crosses a face.
		const lit = this._lit;
		const needle = lit ? ` ${lit} ` : "";
		root.querySelectorAll?.("[data-relmap-who]")?.forEach?.(el => {
			el.classList.toggle("is-lit", !!lit && ` ${el.dataset.relmapWho ?? ""} `.includes(needle));
		});
		this._paintLitCaptions(root);
	}

	/**
	 * Show one person's trash can, or nobody's.
	 *
	 * WHAT IT IS FOR. Taking somebody off this map was the Delete key and nothing else — a gesture
	 * with nothing on screen to say it existed, so in practice a board could be added to and never
	 * subtracted from. A right press on a portrait puts a trash can on it (utils/relmap-drag.js
	 * decides what counts as one, and says why it is not built on `contextmenu`); the button is the
	 * mouse's route to the same confirm the key opens.
	 *
	 * ONE AT A TIME, and it is a sweep rather than a remembered element for that reason: the class
	 * moves between at most two nodes on a board of forty, and the sweep is what guarantees there
	 * is never a second can left showing on somebody the reader has stopped pointing at. (The
	 * held-line mark opposite makes the other choice, and says why: it moves between THREE elements
	 * out of two hundred and forty, on every repaint.)
	 *
	 * ⚠ SOMEBODY NO LONGER ON THE BOARD IS NOBODY, exactly as in `_lightPerson`. This is put back
	 * after every repaint, and the repaint may be the one that carried that very person away —
	 * another player taking them off, or this reader's own removal landing. Written back from what
	 * the sweep actually found, so the state can never name a portrait that is not there.
	 *
	 * Straight onto the elements rather than through a repaint: a repaint per right-click would
	 * rebuild the whole board to show one 22px button.
	 */
	_armRemove(id) {
		const want = id ?? "";
		// NOTHING SHOWING AND NOTHING ASKED FOR. Every click anywhere on this board asks for
		// `null`, which is how the can closes, and on all but one of them there was no can open:
		// without this, reading a map would be a sweep of forty portraits per click to take a class
		// off none of them.
		if (!want && !this._armed) return;
		const root = this._root;
		if (!root) { this._armed = want; return; }
		let found = false;
		// Walked and read off `dataset`, never a selector built out of a stored id: an id goes into
		// a selector as TEXT, and the first one carrying a colon or a quote is a syntax error. The
		// same choice `_lightPerson` and `indexEdgeParts` make, for the same reason.
		root.querySelectorAll?.("[data-relmap-node]")?.forEach?.(el => {
			const mine = !!want && el.dataset.relmapNode === want;
			if (mine) found = true;
			el.classList?.toggle("is-arming", mine);
		});
		this._armed = found ? want : "";
	}

	/**
	 * Make exactly these people the selection, and mark them.
	 *
	 * `final` is false for the frames of a selection box still being drawn: the marks follow the box
	 * as it grows, and the count is said out loud once, when it is let go. A screen reader handed a
	 * new number on every frame of a drag would be reading numbers for as long as the drag lasted.
	 */
	_select(ids, { final = true } = {}) {
		const before = this._selected.length;
		this._selected = [...new Set(ids ?? [])];
		this._paintSelection();
		// The group bar's "Add the 2 selected" says how many, so it is told.
		this._groupBar?.selectionChanged();
		if (!final) return;
		const count = this._selected.length;
		if (count) this._announce(format("stonetop.relmap.selection.count", { count }));
		else if (before) this._announce(localize("stonetop.relmap.selection.none"));
	}

	/**
	 * Put the selection's marks on the portraits, and take them off everybody else.
	 *
	 * A SWEEP, like `_armRemove`, and for its reason: every repaint throws the marked portraits away,
	 * so this runs after each one, and it has to be sure nobody is left marked who has stopped being
	 * chosen.
	 *
	 * ⚠ SOMEBODY NO LONGER ON THE BOARD IS DROPPED FROM THE LIST, exactly as `_lightPerson` and
	 * `_armRemove` drop them. The repaint this follows may be the one that carried somebody off, and a
	 * selection still naming them would carry a ghost along with every group drag.
	 */
	_paintSelection() {
		const root = this._root;
		if (!root) return;
		const want = new Set(this._selected);
		const found = [];
		root.querySelectorAll?.("[data-relmap-node]")?.forEach?.(el => {
			const id = el.dataset.relmapNode;
			const mine = want.has(id);
			if (mine) found.push(id);
			el.classList?.toggle("is-selected", mine);
		});
		// Kept in the order they were chosen, which is the order the list was given in.
		if (found.length !== this._selected.length) this._selected = this._selected.filter(id => found.includes(id));
	}

	/**
	 * Who is standing inside a box drawn on the board, in board percentages.
	 *
	 * OFF THE PAINT, like everything else asked about what the reader can see: the box is drawn over
	 * the portraits on screen, and the graph those were drawn from is `_drawn.graph`. A face walked
	 * by the arrow keys and not yet written is where the keys put it, which is where the reader sees
	 * it. ⚠ AND WITH FORCES ON, where the forces have them: they move the faces frame by frame without a
	 * repaint, so `_drawn.graph` is where the web was at the last one, and a box drawn round a face
	 * that had drifted since picked up whoever had drifted into its old spot.
	 */
	_nodesIn({ left, top, right, bottom } = {}) {
		const nodes = this._drawn?.graph?.nodes ?? readGraph(this.boardDoc).nodes;
		const out = [];
		for (const [id, node] of Object.entries(nodes)) {
			const at = this._pendingNudge.get(id) ?? this._landingNudge.get(id) ?? this._forces?.spotOf(id) ?? node;
			if (at.x >= left && at.x <= right && at.y >= top && at.y <= bottom) out.push(id);
		}
		return out;
	}

	/**
	 * What the board frames: the sheet, grown to take in everybody standing off it. In board pixels,
	 * for utils/zoom-pan-surface.js. See `boardBounds`.
	 */
	_boundsOf(plan) {
		// AND EVERY GROUP'S OUTLINE, which stands further out than the faces it is drawn round: a
		// group at the edge of what the reader can pan to would otherwise be cut off at its rim.
		// Off the paint when it was drawn from this very plan, which is every caller but the tests.
		const drawn = this._drawn?.graph === plan?.graph ? this._drawn?.groups : null;
		const scales = weightScales();
		const shapes = drawn
			? [...drawn.values()]
			: plan?.graph?.groups && plan?.board
				? groupShapes(plan.graph, plan.board, { wordScale: scales.word })
				: [];
		const outlines = shapes.map(({ outline }) => outline);
		// AND EVERY LINE AND CAPTION, which a wide fan between two people bows well past both of them.
		// Off the paint for the reason the outlines are; the tests' plans have none.
		const lines = this._drawn?.graph === plan?.graph ? [...(this._drawn?.shapes?.values() ?? [])] : [];
		return boardBounds(Object.values(plan?.graph?.nodes ?? {}), plan?.board, outlines, lines, scales.name);
	}

	/**
	 * Mark which stroke on the board the tie bar is holding, and unmark the last one.
	 *
	 * ON THE WINDOW because the board's markup is the window's: it builds those elements and throws
	 * them away wholesale on every repaint, and `indexEdgeParts` is the one walker that knows which
	 * families a line is made of. The bar had a private copy of that list, which meant the invisible
	 * click target had to be added in two files at once with nothing to fail if one was missed. It
	 * asks for this instead, the way it asks for everything else about the board it cannot know.
	 *
	 * TAKEN OFF THE ELEMENTS IT WAS PUT ON rather than swept off the board. This runs on every
	 * repaint -- every remote edit, every drag end -- and a sweep is a `classList` write per stroke,
	 * per target and per caption on a board that carries eighty of each, to move one class between
	 * three of them. The remembered elements may have been detached by then, which costs nothing.
	 */
	_paintPickedLine(id) {
		for (const el of this._pickedParts ?? []) el.classList?.remove("is-picked");
		this._pickedParts = [];
		const board = id ? this._boardEl() : null;
		if (!board) return;
		// Found by walking and reading `dataset`, never by a selector built out of a stored id -- see
		// `indexEdgeParts` itself, which says why -- and in the index the last paint already walked, where
		// there is one: this runs on every repaint with a line held, straight after that walk.
		const parts = (this._drawn?.parts ?? indexEdgeParts(board)).get(id);
		for (const el of [parts?.line, parts?.hit, parts?.label]) {
			if (!el) continue;
			el.classList?.add("is-picked");
			this._pickedParts.push(el);
		}
	}

	/**
	 * Mark the board when its captions have gone under the size type is legible at.
	 *
	 * ⚠ THE CAPTIONS ARE PAINTED AT EVERY ZOOM. This used to take them away below the floor and it
	 * no longer does: what a line SAYS is said on the line, and a reader who zooms out to see the
	 * shape of the whole web is exactly the reader who wants to see where the writing is. Small
	 * type they can lean into beats a diagram that has silently stopped saying anything.
	 *
	 * WHAT THAT COSTS, AND WHY IT IS AFFORDABLE NOW. Hiding them was once the map's performance fix:
	 * the words were warped onto a `<textPath>` and stroked with a halo, which misses the glyph
	 * cache on every glyph, and the cost is per glyph ON SCREEN — worst at exactly this scale, where
	 * the whole board is in the viewport. Measured then: 5.3 SECONDS of raster at a third size. The
	 * words are set STRAIGHT now, turned to their line's angle, and the same board rasters a tile in
	 * 1.2ms. The floor was carrying a bill that has already been paid. (Do not put the rail back —
	 * see the board partial, and never give the caption layer a `will-change`.)
	 *
	 * SO THE CLASS SAYS ONLY THAT THE TYPE IS TINY, and one rule hangs off it: the held line's
	 * caption is blown up so that whoever is typing can read what they typed. The rule is the
	 * PAINTED SIZE OF THE TYPE and not a zoom number, so it moves with whatever the stylesheet sets
	 * the captions in — `_fitGapsToPaint` has already read that off a real caption.
	 * `RELMAP_CAPTION_FLOOR_PX` is the smallest type that reads as type, and this is the one board
	 * in the system with a reader on a screen magnifier looking at it, so it is generous.
	 */
	_paintCaptionZoom(surface) {
		const root = this._root;
		if (!root?.classList) return;
		const scale = Number(surface?.scale);
		const px = Number(this._drawn?.captionPx) || RELMAP_CAPTION_PX;
		// Unknown scale means treat the type as ordinary: a board that has not been sized yet must
		// not open with one caption blown up over the rest.
		const tiny = scale > 0 && scale * px < RELMAP_CAPTION_FLOOR_PX;
		root.classList.toggle("captions-tiny", tiny);
		// ⚠ AND THE CAPTION THE READER IS HOLDING IS BLOWN UP TO BE READABLE. The line they are
		// holding is where they see how their typing will look -- and a whole
		// board fitted into the window is under this threshold, which is the zoom it OPENS at. Every
		// other caption is painted at the size the board is showing it; this is the size the held
		// one keeps: board pixels chosen to come out at `CAPTION_READ_PX` on screen, so the words
		// stay the same size to read while the board shrinks under them. Above the threshold the
		// variable goes and the caption is set like every other one.
		// ⚠ AT THIS READER'S OWN WEIGHT, which is the one place the words are set from a number
		// rather than from a declaration the stylesheet could multiply for us. `CAPTION_READ_PX` is
		// a size ON SCREEN, chosen so the held caption stays readable while the board shrinks under
		// it; a reader who has asked every board for heavier writing has asked for this one too,
		// and left flat it would be the single caption on the board that ignored the corner.
		const word = Number(this._drawn?.scales?.word) > 0 ? this._drawn.scales.word : 1;
		const say = tiny ? `${Math.round((CAPTION_READ_PX * word / scale) * 10) / 10}px` : "";
		// Written only when it CHANGES. This runs on every painted frame of a pan, where the scale
		// is the one thing that has not moved.
		if (say !== this._sayPx) {
			this._sayPx = say;
			if (say) root.style?.setProperty?.("--relmap-say-px", say);
			else root.style?.removeProperty?.("--relmap-say-px");
		}
		this._paintGrips();
		this._paintLineGaps();
	}

	/**
	 * Heal the holes in the strokes when there is no caption to sit in them.
	 *
	 * Every line is drawn BROKEN, with a length of it cut out exactly where its caption goes
	 * (`curveWithGap`), because the words sit in the line rather than over it. Take the words away —
	 * which only the reader turning the captions off does — and what is left is a web of lines with
	 * conspicuous breaks in them for nothing, which reads as a broken diagram rather than a quiet
	 * one.
	 *
	 * NOT IN `hover` MODE. There the captions are still being painted, one person's at a time, and a
	 * line healed until the pointer arrives would have to break again underneath the caption the
	 * moment it did.
	 *
	 * BY REDRAWING AND NOT BY A CLASS, because a gap is a length missing from the path data and no
	 * stylesheet can put it back. Both forms were worked out at render time and are held on the
	 * shape, so this is a write and never a calculation; and it happens only when the answer
	 * changes, which is when the reader ticks the box and at no other time -- a pan and a zoom reach
	 * this on every painted frame and leave at the early-out below.
	 */
	/**
	 * The board element, looked up ONCE per render rather than per call.
	 *
	 * ⚠ CACHED BECAUSE OF WHERE THIS IS ASKED FROM. Five callers wanted it, and two of them are on
	 * paths that run many times a second: `_paintLineGaps`, which a pan reaches through `onChange`
	 * on every painted frame, and `_isBusy`, inside the hover handler. A `querySelector` per call
	 * on those is a tree walk the render already did.
	 *
	 * KEYED ON `_root` AND NOT SIMPLY ASSIGNED, which is what makes it safe: the cache is thrown
	 * away the moment the root it was found in is not the current one, so a re-render cannot leave
	 * this pointing into a document fragment that has already been replaced. `_repaintBoard` writes
	 * this element's innerHTML and never the element itself, so a repaint keeps it.
	 */
	_boardEl() {
		if (this._boardRoot !== this._root) {
			this._boardRoot = this._root;
			this._board = this._root?.querySelector?.(".stonetop-relmap-board") ?? null;
		}
		return this._board;
	}

	/**
	 * Is the board drawing its captions at all?
	 *
	 * ONE WAY TO ARRIVE HERE, AND IT IS THE READER'S OWN: the words are off because they turned them
	 * off (`_toggleLabels`). Zoom does not answer this any more -- the board paints its captions at
	 * every scale, however small the type gets (`_paintCaptionZoom` says why) -- so a board zoomed
	 * out keeps its gaps cut, its sentences fitted, and its writing on it.
	 *
	 * STILL A QUESTION AND NOT A FLAG READ, and still asked of the ROOT'S CLASSES rather than of the
	 * flag behind them, because the stylesheet is what actually decides: the class IS the state, and
	 * asking anything else invites the paint and the arithmetic to disagree about which board is on
	 * screen. Everything downstream asks here, so there is one answer to change.
	 */
	_captionsHidden() {
		return !!this._root?.classList?.contains?.("captions-off");
	}

	_paintLineGaps() {
		const drawn = this._drawn;
		if (!drawn?.shapes?.size) return;
		// ⚠ THE ANSWER IS WORKED OUT BEFORE THE BOARD IS TOUCHED, because this runs on every
		// painted frame of a pan (through `onChange` -> `_paintCaptionZoom`) and nearly every one
		// of those leaves at the line below with nothing to do. Reading the element and its
		// classes first spent a lookup and a style read per frame to reach an early-out.
		const whole = this._captionsHidden();
		if (drawn.healed === whole) return;
		const board = this._boardEl();
		if (!board) return;
		drawn.healed = whole;
		for (const line of board.querySelectorAll?.("[data-relmap-line]") ?? []) {
			const shape = drawn.shapes.get(line.dataset?.relmapLine);
			if (!shape?.curve) continue;
			// ⚠ `shape.unbroken` AND NOT `shape.curve.d`. Healing a line means putting the caption's
			// hole back, and nothing else: the curve's own `d` runs to the very tip of any
			// arrowhead on it, which is the one place a stroke must not go.
			line.setAttribute("d", whole ? (shape.unbroken ?? shape.curve.d) : (shape.d ?? shape.curve.d));
		}
	}

	/**
	 * Draw the lit person's captions a second time, over the dimmed layer and over the portraits.
	 *
	 * ⚠ WHY THE HIGHLIGHT IS A COPY RATHER THAN A CLASS. Dimming the quiet captions used to be an
	 * `opacity` on each of a hundred `<g>` elements, and opacity on a group costs the browser an
	 * offscreen buffer apiece — a hundred of them, thrown away and rebuilt every time the pointer
	 * crossed onto or off a portrait. One opacity on the layer as a whole costs one.
	 *
	 * So the layer is dimmed entire, and the handful of captions that should stay bright are drawn
	 * AGAIN here, over the top. (What makes a hundred captions affordable at all is that the words
	 * are set STRAIGHT rather than warped onto a rail — see below, and the board partial.)
	 *
	 * A CAPTION IS A GROUP AND ONE `<text>`, which is why there is nothing to unpick here beyond the
	 * attributes below. It used to be words warped along a `<path>` rail, and the copy had to strip
	 * that rail and point back at the original's by id; the rail is gone (warped text that is also
	 * stroked costs a repaint per raster tile, which froze the whole canvas while panning), and with
	 * it went the only part of a caption a clone could not simply carry.
	 *
	 * AND IT IS NOT A TARGET. Every hook a reader could reach it by is stripped: the caption it
	 * copies is still in the layer above, still focusable, still what a click means, and a second
	 * copy of the same button would be announced twice and aimable twice.
	 */
	_paintLitCaptions(root) {
		const lift = root.querySelector?.(".stonetop-relmap-labels-lit");
		if (!lift) return;
		// Cleared first and unconditionally: the previous person's web is never part of this one.
		lift.replaceChildren?.();
		if (!this._lit) return;
		const doc = root.ownerDocument;
		if (!doc?.createElement) return;
		for (const caption of root.querySelectorAll?.(".stonetop-relmap-labels .stonetop-relmap-label") ?? []) {
			if (!caption.classList?.contains?.("is-lit")) continue;
			const copy = caption.cloneNode?.(true);
			if (!copy) continue;
			// Everything that makes the original findable, aimable or announceable.
			for (const el of [copy, ...(copy.querySelectorAll?.("*") ?? [])]) {
				for (const gone of ["id", "tabindex", "role", "aria-label", "data-tooltip", "data-tooltip-text",
					"data-relmap-edge", "data-relmap-who", "data-relmap-words"]) {
					el.removeAttribute?.(gone);
				}
			}
			lift.appendChild?.(copy);
		}
	}

	// ── Resting on a face ───────────────────────────────────────────────────

	/**
	 * Light one person's web while the pointer, or the keyboard, is on them.
	 *
	 * DELEGATED FROM THE BOARD and bound to `pointerover`/`pointerout`, which bubble, rather than
	 * to `mouseenter` on each portrait, which does not: there are forty of them and they are
	 * replaced wholesale by every repaint, so a listener each is forty listeners to lose track of.
	 *
	 * FOCUS COUNTS AS RESTING. The whole board is reachable by keyboard (that is why the handle is
	 * a button and the arrow keys nudge), and a highlight only a mouse can summon would take the one
	 * thing that makes a crowded board readable away from everybody who does not use one.
	 *
	 * NOT WHILE A DRAG IS LIVE. The pointer crosses half the board during one, and re-marking every
	 * line at each crossing is work per frame for a highlight nobody asked for mid-gesture.
	 */
	_wireLighting(board) {
		const at = target => target?.closest?.("[data-relmap-node]")?.dataset?.relmapNode ?? null;
		// ARRIVING READS THE TARGET, LEAVING READS WHERE IT WENT, which is what keeps this from
		// flickering. A pointer crossing from a portrait's face to the name underneath it fires a
		// `pointerout` on the way to the `pointerover` a moment later, and both are inside the same
		// portrait: asking where the pointer WENT answers the same person both times and nothing
		// is repainted. Asking what it LEFT would unlight the board between every pair of events.
		// THE IDENTITY CHECK FIRST, and `_isBusy` only when there is something to do. These fire on
		// every element boundary the pointer crosses inside the board -- a path, a caption, a name
		// -- and the answer is almost always "the same person as a moment ago", which is no work at
		// all. Asking `_isBusy` first put a board lookup and an `activeElement` walk in front of it.
		// AND A GROUP, by resting on its name or its outline: its people are marked, everybody else
		// quieted. The same arrive-by-target, leave-by-destination rule as a face.
		const groupAt = target => groupPressed(target)?.id ?? null;
		const rest = target => {
			const id = at(target);
			const group = groupAt(target);
			if (id === this._lit && group === this._litGroup) return;
			if (this._isBusy()) return;
			if (id !== this._lit) this._lightPerson(id);
			if (group !== this._litGroup) this._lightGroup(group);
		};
		board.addEventListener("pointerover", ev => rest(ev.target));
		board.addEventListener("pointerout", ev => rest(ev.relatedTarget));
		// Focus counts as resting: the whole board is reachable from the keyboard, and `relatedTarget`
		// on a focusout is where the focus is going, which is null when it has left the board.
		board.addEventListener("focusin", ev => rest(ev.target));
		board.addEventListener("focusout", ev => rest(ev.relatedTarget));
	}

	// ── Dropping an actor from the sidebar ──────────────────────────────────

	/**
	 * The one HTML5-drag path in the feature, because the sidebar is the drag SOURCE and there is
	 * no choice about it. Safe here where it is not on a character sheet: this window installs no
	 * capture-phase drop handler for it to fight with.
	 */
	_wireDrop(view) {
		// ⚠ ASKED ON `dragenter`, NOT ON `dragover`. `dragover` fires continuously for as long as the
		// pointer is over the board, and `canEdit` is not a field read: it walks the entry's pages,
		// sorts them by name and asks core for a permission per page. That answer cannot change
		// halfway through one drag, so it is resolved once when the drag arrives. The `drop` handler
		// below still asks fresh, which is the check that actually gates the write.
		let mayDrop = null;
		view.addEventListener("dragenter", () => { mayDrop = this.canEdit; });
		view.addEventListener("dragover", ev => {
			mayDrop ??= this.canEdit;   // a drag that began without an enter still gets one answer
			if (!mayDrop) return;
			ev.preventDefault();
			view.classList.add("is-dropping");
		});
		view.addEventListener("dragleave", () => view.classList.remove("is-dropping"));
		view.addEventListener("drop", async ev => {
			view.classList.remove("is-dropping");
			if (!this.canEdit) return;
			ev.preventDefault();
			// Through the compat helper, which already knows where this moved between cores. The
			// version dance was written out here once and that is one more place to fix it.
			const data = getDragEventData(ev);
			if (data?.type !== "Actor") return;
			const actor = await fromUuid(data.uuid);
			if (!actor) return;
			const graph = readGraph(this.boardDoc);
			if (Object.values(graph.nodes).some(node => node.uuid === actor.uuid)) {
				notifyNear(this, "info", format("stonetop.relmap.alreadyHere", { name: actor.name }));
				return;
			}
			// Where they were dropped: anywhere the reader can see is somewhere a person may stand,
			// on the sheet or off it (`RELMAP_REACH_MIN`). A clear spot only when the surface could
			// not say where the drop landed at all.
			const at = this._surface?.pointToPercent(ev);
			const spot = at && Number.isFinite(at.left) && Number.isFinite(at.top)
				? { left: clampReach(at.left), top: clampReach(at.top) }
				: freeSpot(takenSpots(graph), { r: this._boardSize(graph).r });
			await this._addNodeFor(actor, spot);
		});
	}

	/**
	 * Come up minimized, once there is a window to minimize.
	 *
	 * A restored board is asked for this the instant it is opened (utils/window-restore.js, via the
	 * bouncer sheet), which is before its first render has finished — and `Application#minimize`
	 * returns without doing anything for a window that is not on screen yet, silently, so asking
	 * then would simply lose the state the reader left the window in. Held instead, and applied by
	 * the render below.
	 */
	openMinimized() {
		if (this.rendered) return this.minimize();
		this._minimizeOnRender = true;
		return Promise.resolve();
	}

	/**
	 * Say whatever the render that has just finished was asked to say.
	 *
	 * For the callers that cannot wait for a render to speak for themselves — `showPage`, which
	 * is the only one so far. Cleared before it is said, so a render nobody asked anything of does
	 * not repeat the last thing somebody did.
	 */
	_saySoFar() {
		const said = this._sayOnRender;
		if (!said) return;
		this._sayOnRender = null;
		this._announce(said);
	}

	/**
	 * Put the reader's keyboard focus back on the control they just used.
	 *
	 * AppV1 replaces the window's whole content on a render, so focus goes to the document body —
	 * and switching page is the one thing in this window that renders. Without this, changing board
	 * from the keyboard means tabbing in from the top of the window again every single time, on a
	 * strip the whole point of which is that it is walked along. The announcement is the only
	 * other thing a reader who cannot see the board gets from the press, and an unfocused one is
	 * easy to miss.
	 *
	 * A SELECTOR AND NOT AN ELEMENT, because the element it names was thrown away by the render
	 * that this is putting right. Absent unless something asked, so an ordinary render — a live
	 * update that could not be repainted, a resize — never steals focus from wherever the reader
	 * actually is.
	 */
	_takeFocusBack() {
		const want = this._focusOnRender;
		if (!want) return;
		this._focusOnRender = null;
		this._root?.querySelector(want)?.focus?.();
	}

	async _render(force, options) {
		// A window shut earlier and opened again is this same instance, so the note that it was
		// shut is cleared by the render rather than carried into it. See `close`.
		this._closed = false;
		// BEFORE ANYTHING IS DRAWN, because a map still on version 1 has no page for the strip to
		// name and the board would come up under a tab called after the map itself. Once, and
		// nothing at all on every map made since. See `_ensurePage`.
		await this._ensurePage();
		await super._render(force, options);
		// ⚠ SHUT WHILE THIS WAS DRAWING, and nothing has been torn down. Both awaits above give a
		// close somewhere to land — `_ensurePage` on a version-1 map is a document round trip — and
		// AppV1's `close` returns at once for anything that is not RENDERED, so it neither stopped
		// this render nor unwired the window: THIS render is what wires the window up, a moment from
		// now in `activateListeners`. Left alone, five world hooks, a pan surface, a tie bar and a
		// drag belong to a window nobody holds, and every journal write at the table for the rest of
		// the session repaints a board that is not on screen — once for every sheet ever opened on
		// the steading's map tab.
		if (this._closed) {
			this._teardown();
			// The state is RENDERED now, so the close that could not run can. Straight to the
			// parent, because our own `close` already ran everything it does before this line.
			return super.close(this._closeOptions ?? {});
		}
		// ⚠ UNLESS THIS RENDER DREW NOTHING BECAUSE ANOTHER ONE STILL IS. AppV1 returns at once from a
		// render asked for mid-render, and the first map added to an empty collection asks for exactly
		// that: its own create sets off one render, and `showPage` asks for a second a breath later.
		// Said now, its news would go into a live region about to be replaced and its focus would look
		// for a tab the markup does not have yet; left waiting, the render still drawing says both.
		if (!this.rendered && this._isMidRender()) return;
		// The live region is only NOW the one the reader is on, and so is the control they pressed.
		this._saySoFar();
		this._takeFocusBack();
		// A detached window's title bar is the browser's, and says what the map is called now.
		if (this._relmapHost?.primary) this._relmapHost.win.document.title = this.title;
		if (!this._minimizeOnRender) return;
		this._minimizeOnRender = false;
		await this.minimize();
	}

	/**
	 * Unwire everything a render wired: the pan surface, the drag, the bars, and every world hook
	 * this window registered.
	 *
	 * IDEMPOTENT, AND IT HAS TO BE — two callers reach it. The close is the ordinary one; the other
	 * is a render finishing after a close that could do nothing, which is the only way this window
	 * can be wired up and unheld at the same time. See `_render`.
	 */
	_teardown() {
		this._stopForces({ repaint: false });
		this._surface?.destroy();
		this._surface = null;
		for (const bar of this._bars) bar.destroy();
		this._tieBar = null;
		this._groupBar = null;
		this._personBar = null;
		this._personDraft = null;
		this._teardownDrag?.();
		this._teardownDrag = null;
		// The two document-level listeners the undo keys need. A closed window that kept them would
		// go on taking Ctrl+Z off whoever pressed it next.
		this._teardownHistoryKeys?.();
		// EVERY WORLD HOOK THIS WINDOW REGISTERED, from the list rather than by name: see `_hooks`.
		// Emptied as well as unregistered, so that a window reopened on the same instance wires
		// itself up again rather than meeting `_wireSync`'s already-wired guard and going deaf.
		for (const [name, handler] of this._hooks) Hooks.off(name, handler);
		this._hooks = [];
	}

	async close(options = {}) {
		// FIRST, before anything below is torn down: a map popped out is not closed by an Escape pressed
		// in the main window. See `StonetopDialog#_isEscapeFromElsewhere`.
		if (this._isEscapeFromElsewhere(options)) return;
		// ⚠ READ BACK BY `_render`, and that is why it is a flag on the window rather than a local.
		// A close can arrive while the FIRST render is still in the air, and AppV1 answers it by
		// doing nothing at all — see there for what would otherwise be left running.
		this._closed = true;
		this._closeOptions = options;
		// A nudge or a caption still waiting on its debounce would otherwise go with the window: the
		// last thing somebody typed before closing one is the last thing they expect to have lost.
		// BEFORE the teardown, while the bar still holds both the id and the field.
		this._leaveBoard();
		this._teardown();
		this._unwatchHistory();
		return super.close(options);
	}
}

/**
 * Every link's geometry for one graph, each of them from ONE `edgeCurve` call.
 *
 * WHY IT IS SHARED. The three renderers of a line — the stroke, its label and its arrowheads — have
 * to agree to the pixel, or a label sits off its own stroke. There are now two callers wanting
 * those numbers, the board's markup and the live drag, and the second working them out its own way
 * is exactly how the two would come to disagree.
 *
 * `only` narrows it to the links touching a Set of people being carried (one, or several together),
 * which is all that a drag of them can move: everybody else's lines are where they were, and
 * recomputing them would be work per frame for no pixel changed.
 */
function edgeShapes(graph, {
	r, fans, only = null, spread = false, boardWidthPx = RELMAP_BOARD_WIDTH,
	painted = null, scales = weightScales(),
} = {}) {
	// ⚠ THE READER'S OWN WEIGHTS, TURNED INTO THE TWO PIXEL SIZES THE ARITHMETIC BELOW SPEAKS IN,
	// once for the whole walk. Everything in this file measures in board pixels, and both of these
	// are what the STYLESHEET is painting at on this board -- not what it paints at by default. A
	// walk that used the defaults would place every head at the stand-off a 22-pixel triangle wants
	// while the sheet drew a 33-pixel one, and estimate every plain caption at sixteen while the
	// sheet set it in twenty-four. See relmap/relmap-weights.js.
	const headPx = RELMAP_HEAD_PX * scales.head;
	const basePx = RELMAP_CAPTION_PX * scales.word;
	// Every face on the board, which each line has to get past. Gathered once for the whole
	// walk rather than per link: the list is the same for all of them, and a link's own two ends
	// are recognised by where they are and left out by `clearanceBow` itself.
	const faces = Object.values(graph.nodes).map(node => ({ left: node.x, top: node.y }));
	const out = [];
	for (const [id, edge] of Object.entries(graph.edges)) {
		if (only && !only.has(edge.a) && !only.has(edge.b)) continue;
		const from = graph.nodes[edge.a];
		const to = graph.nodes[edge.b];
		const ends = {
			from: { left: from.x, top: from.y },
			to: { left: to.x, top: to.y },
		};
		// The fan keeps this link off its own twins; the clearance keeps it off everybody else's
		// face. Added rather than either one winning, so a second link between two people is still
		// spread from the first even when both have to dodge the same person.
		// The dodge is measured on the pair's UNFANNED route, so every link between the same two
		// people is bent aside by the same amount and they part company by their fan index alone.
		// `edgeBow` puts the two together, and says why they cannot simply be added.
		const dodge = clearanceBow({ ...ends, avoid: faces, aspect: RELMAP_BOARD_ASPECT, r });
		const curve = edgeCurve({
			...ends,
			// Mirrored when drawn against the pair's id order, so opposite-way twins never coincide.
			bow: edgeBow(fans[id] ?? 0, dodge, { reversed: edge.a > edge.b }),
			aspect: RELMAP_BOARD_ASPECT,
			r,
		});
		// WHERE THIS LINE'S CAPTION BELONGS BEFORE ANY OF THEM ARE SPREAD APART: the middle of the
		// stroke, or the spot along it the reader dragged the words to. `alongT` reads anything
		// unset as the middle, and a stored seat of zero IS unset (`readSeat`) -- so the zero is
		// turned back into no answer here rather than passed on as the very start of the line.
		const seat = Number(edge.seat) > 0 ? edge.seat : undefined;
		// WORKED OUT FOR EVERY LINE and not only the ones with something written on them. It is the
		// caption's anchor where there IS a caption, and it is also where the tie bar floats --
		// which a line with nothing written on it needs just as much, since the bar is the only way
		// to write anything on it. A line whose caption was rubbed out keeps its seat, so the bar
		// opens where the next words will appear rather than back at a middle nobody chose.
		//
		// ⚠ ONE CALL, TWO FIELDS, AND THE SPREADER MOVES ONLY ONE OF THEM. `anchor` is reassigned
		// below (never mutated) when the captions are spread apart, so `mid` keeps the seat this
		// line asked for while `anchor` follows the words wherever they were nudged to. Both are
		// wanted: the bar sits over the caption a reader can see, and falls back to this when there
		// is no caption to sit over.
		const middle = curve ? edgeLabelAnchor(curve, RELMAP_BOARD_ASPECT, seat) : null;
		// HOW LONG THIS CAPTION IS, worked out here rather than with the gap below because the
		// caption's SEAT depends on it: the words are a straight run over a bowed line, and which
		// straight run is the one whose two ends land on the stroke either side of them. See
		// `edgeLabelAnchor`. Kept on the shape, so the seat, the spreader's obstacle box and the
		// hole cut in the stroke are all measured off one number.
		// ⚠ WHAT THIS ONE CAPTION IS ACTUALLY PAINTED IN, and zero where the sheet decides.
		//
		// A line's stored size is what the READER asked for on that line, and the weight is what
		// this reader asked for on every board they open; a caption set in twenty on a board being
		// drawn at 150% comes out at thirty, and thirty is the number every measurement of it has
		// to be made at.
		//
		// ⚠ AND IT IS NOT ROUNDED, WHICH IS THE OPPOSITE OF WHAT `readSize` DOES TO THE STORED
		// NUMBER. That one is rounded because it is what a `font-size` is written from. This is not
		// written anywhere: the template still hands the sheet the line's own stored size and the
		// STYLESHEET multiplies by the weight, so what is actually painted is 18 x 1.1 = 19.8.
		// Rounded here to 20, the canvas would measure a caption a fifth of a pixel wider than the
		// one on screen -- small, and still the wrong number in the one place whose entire job is to
		// be the right one.
		//
		// ⚠ AND A PLAIN LINE STAYS ZERO rather than becoming the base times the weight, which is
		// the one subtle line here. Zero means "whatever the sheet sets", and the measuring pass
		// answers that by reading a real caption's computed size off the document -- which is the
		// only reading that survives an accessibility skin having an opinion about type. Filling it
		// in here would replace a measurement with a guess on every ordinary line on the board. The
		// ESTIMATE, which has no document to ask, is told the same thing a different way: `basePx`.
		const capPx = edge.size > 0 ? edge.size * scales.word : 0;
		const size = curve && edge.label
			? captionSize(edge.label, curve, {
				boardWidthPx, paintedPx: painted?.get(id) ?? null, px: capPx, basePx,
			})
			: null;
		out.push({
			id,
			edge,
			curve,
			size,
			capPx,
			mid: middle,
			anchor: size ? edgeLabelAnchor(curve, RELMAP_BOARD_ASPECT, seat, size.w) : null,
			// The sheet goes through because the head stands off the rim by a PIXEL distance and
			// this board may be any width: see `RELMAP_HEAD_PX`.
			heads: curve
				? edgeArrowheads(curve, RELMAP_BOARD_ASPECT, edge.dir, { boardWidthPx, headPx })
				: [],
		});
	}

	// WHERE THE CAPTIONS SETTLE, and only on a full repaint. `spread` is false for the live drag
	// because that path recomputes ONE person's links per frame and knows nothing about the other
	// captions on the board: re-placing them from a partial view would shuffle chips belonging to
	// links nobody is touching, sixty times a second. The drop's repaint puts them all right, and
	// in between a caption riding the middle of its own moving line is exactly what it looks like.
	if (spread) {
		const anchors = spreadLabels({
			// ⚠ AND THE SIZE EACH ONE IS SET IN, because a caption the reader has made bigger takes
			// more room in the pile. Left out, the spreader would measure every chip at the ordinary
			// twelve, slide the board's quiet captions apart perfectly, and leave the one the table
			// cares about lying across two of them.
			// ⚠ AND THE SEAT THE READER DRAGGED IT TO, where they have. The spreader puts those down
			// first and never moves them (`spreadLabels`); left out, the very next repaint would
			// slide a hand-placed caption back to wherever the board preferred it -- which is the
			// gesture being undone in front of whoever made it.
			labels: out.filter(shape => shape.anchor).map(shape => ({
				id: shape.id, curve: shape.curve, text: shape.edge.label, px: shape.capPx,
				seat: shape.edge.seat,
			})),
			nodes: faces,
			aspect: RELMAP_BOARD_ASPECT,
			r,
			boardWidthPx,
			// What a caption with no size of its own is set in on this board, which is what the
			// spreader has to estimate every plain one at. See `capPx` above.
			basePx,
		});
		for (const shape of out) {
			if (shape.anchor) shape.anchor = anchors.get(shape.id) ?? shape.anchor;
		}
	}

	// WHERE THE LINE GETS OUT OF ITS CAPTION'S WAY, and the last thing done because it depends on
	// where the caption finally settled. Both callers come through here, so a line is broken the
	// same way on a full repaint and under a live drag: without that, dragging a portrait would
	// heal every one of its lines for the length of the gesture and break them again on release.
	for (const shape of out) {
		if (!shape.curve) { shape.d = ""; shape.unbroken = ""; continue; }
		// THE SAME LINE WITH NO HOLE IN IT, kept beside the broken one because the reader turning
		// the captions off puts it back (`_paintLineGaps`). It may not reach for `curve.d` -- that
		// is the run end to end, and an end wearing an arrowhead has to stop short of it.
		shape.unbroken = curveWithGap(shape.curve, { boardWidthPx, dir: shape.edge.dir, headPx });
		if (!shape.anchor) { shape.d = shape.unbroken; continue; }
		// HOW WIDE THIS ONE CAPTION MAY GET, which is its own line's business and not the board's:
		// a long line carries its whole sentence, a short one is still promised a few words. Sent
		// out with the shape because the stylesheet has to paint at exactly the width the gap below
		// was cut for, and the two are only the same number if there is only one of them.
		shape.labelMax = Math.round(captionRoomPx(shape.curve, { boardWidthPx }));
		// THE CAPTION AS IT WAS PAINTED, where anybody has been able to measure it. Counting
		// characters overshoots this font by about a fifth, and every pixel of that overshoot is a
		// pixel of stroke rubbed out for a word that was never there: see `labelSize`. Absent on a
		// first paint, where there is nothing on screen yet to measure -- `_fitGapsToPaint` cuts
		// those gaps again as soon as there is.
		//
		// MEASURED ONCE, ABOVE, because the same number seats the caption: the hole and the words
		// have to be the same stretch of the same line or the words sit beside their own hole.
		shape.d = curveWithGap(shape.curve, {
			t: shape.anchor.t, span: shape.size.w, boardWidthPx, dir: shape.edge.dir, headPx,
		});
	}
	return out;
}

/**
 * Every piece of every line already on the board, found once and filed under its link's id.
 *
 * By one walk into a Map rather than a selector per link: an id goes into a selector as text, and a
 * selector built by hand out of a stored id is a syntax error waiting for the first id with a
 * quote or a colon in it. Reading `dataset` back off the elements asks no such question.
 */
function indexEdgeParts(board) {
	const parts = new Map();
	const partsFor = id => {
		let found = parts.get(id);
		if (!found) parts.set(id, found = { line: null, hit: null, label: null, words: null, heads: {} });
		return found;
	};
	const each = (selector, put) => board.querySelectorAll?.(selector)?.forEach?.(put);
	each("[data-relmap-line]", el => { partsFor(el.dataset.relmapLine).line = el; });
	// The invisible wide stroke a click lands on. Found and moved with the painted one, or a line
	// dragged across the board would leave its target behind at the spot it was picked up from --
	// which is worse than no target, because the reader would be clicking a line that is not there.
	each("[data-relmap-hit]", el => { partsFor(el.dataset.relmapHit).hit = el; });
	each("[data-relmap-edge]", el => { partsFor(el.dataset.relmapEdge).label = el; });
	// The words themselves, which are the whole of a caption: found the same way as everything else
	// here rather than by reaching into the group with a selector built out of a stored id.
	each("[data-relmap-words]", el => { partsFor(el.dataset.relmapWords).words = el; });
	each("[data-relmap-head]", el => { partsFor(el.dataset.relmapHead).heads[el.dataset.relmapEnd] = el; });
	return parts;
}

/**
 * Every group's markup, by id: the outline's three paths (fill, stroke, the wide click target), the
 * corners it is resized by, and its name. Walked and read off `dataset`, never a selector built out of a stored id, for the reason
 * `indexEdgeParts` gives.
 */
function indexGroupParts(board) {
	const parts = new Map();
	const partsFor = id => {
		let found = parts.get(id);
		if (!found) parts.set(id, found = { group: null, paths: [], name: null, gripset: null, grips: [] });
		return found;
	};
	board?.querySelectorAll?.("[data-relmap-group-shape]")?.forEach?.(el => {
		const found = partsFor(el.dataset.relmapGroupShape);
		found.group = el;
		found.paths = [...(el.querySelectorAll?.("path") ?? [])];
	});
	board?.querySelectorAll?.("[data-relmap-gripset]")?.forEach?.(el => {
		const found = partsFor(el.dataset.relmapGripset);
		found.gripset = el;
		found.grips = [...(el.querySelectorAll?.("[data-relmap-grip]") ?? [])];
	});
	board?.querySelectorAll?.("[data-relmap-group]")?.forEach?.(el => { partsFor(el.dataset.relmapGroup).name = el; });
	return parts;
}

/**
 * One group's outline, name and resize corners moved onto `outline` between two paints: a drag
 * carrying its people, or a corner of it dragged. The corners too, or the held group's would be left
 * behind where the last paint put them, and a press on one would start from the old shape.
 */
function redrawGroup(parts, id, outline) {
	if (!parts) return;
	for (const path of parts.paths ?? []) path.setAttribute?.("d", outline.d);
	if (parts.name?.style) {
		parts.name.style.left = `${outline.name.left}%`;
		parts.name.style.top = `${outline.name.top}%`;
	}
	for (const { corner, x, y } of gripsOf(id, outline)) {
		const grip = parts.grips?.find(el => el.dataset?.relmapCorner === corner);
		grip?.setAttribute?.("cx", String(x));
		grip?.setAttribute?.("cy", String(y));
	}
}

/**
 * A group's four resize corners, in board pixels: the corners of the rectangle its outline is drawn
 * on (`outline.rect`), which are the box's own corners and four points on an oval's line.
 */
function gripsOf(id, outline) {
	const rect = outline?.rect;
	if (!rect) return [];
	return Object.entries(RELMAP_GROUP_CORNERS).map(([corner, sides]) => ({
		id, corner, x: Math.round(rect[sides.x] * 10) / 10, y: Math.round(rect[sides.y] * 10) / 10,
	}));
}

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * A caption for a line that has never had one, put on the board now.
 *
 * ONE CALLER AND ONE REASON: `_sayLine`, for the first letter typed onto a line the reader has just
 * drawn. Every other caption on this board is built by the template out of the `labels` list, and
 * that stays the one place a caption is really made -- the write behind this keystroke replaces the
 * whole board's markup a few hundred milliseconds later, and the caption this mints goes with it.
 * What is built here is therefore the SHAPE of one and not the whole of it: the class hooks the
 * stylesheet paints by, the data hooks the index and the click handling find it by, and the size
 * the reader has set on this line. The tooltip and the accessible name are the sentence itself and
 * are built with the rest of the board (see the `labels` loop in `getData`), so a caption half typed
 * carries no stale copy of either.
 *
 * ⚠ IT IS FILED IN THE INDEX IT WAS ASKED FOR, not left for the next walk to find. That index is
 * what `_sayLine` reaches into on every one of the keystrokes that follow this one, and a caption on
 * the board but not in it would be minted again on each of them.
 *
 * @param {HTMLElement|null} board  the board these lines are drawn on.
 * @param {string} id     the link this caption belongs to.
 * @param {object} shape  that line's geometry, from `edgeShapes`.
 * @param {Map} index     the parts index to file the new elements in.
 * @returns {object|null} the line's parts, with `label` and `words` now filled in.
 */
function mintCaption(board, id, shape, index) {
	const layer = board?.querySelector?.(".stonetop-relmap-labels");
	const doc = layer?.ownerDocument;
	if (!doc?.createElementNS) return null;
	const group = doc.createElementNS(SVG_NS, "g");
	group.setAttribute("class", "stonetop-relmap-label");
	group.setAttribute("data-relmap-edge", id);
	// Both ends, as every other piece of a line carries them: resting on a portrait lights that
	// person's whole web, and a caption left out of that would be the one part of the line that
	// stayed dark.
	group.setAttribute("data-relmap-who", `${shape.edge.a} ${shape.edge.b}`);
	const words = doc.createElementNS(SVG_NS, "text");
	words.setAttribute("class", "stonetop-relmap-label-text");
	words.setAttribute("role", "button");
	words.setAttribute("tabindex", "0");
	words.setAttribute("data-relmap-words", id);
	// A CUSTOM PROPERTY AND NOT A `font-size`, for the reason the template gives at length: an
	// inline size is the top of the cascade and would beat the rule that blows the held line's
	// caption up while the board is zoomed too far out to read anything.
	if (shape.edge.size) words.style?.setProperty?.("--relmap-caption-px", `${shape.edge.size}px`);
	group.append(words);
	layer.append(group);
	const found = index.get(id) ?? { line: null, hit: null, label: null, words: null, heads: {} };
	found.label = group;
	found.words = words;
	index.set(id, found);
	return found;
}

/** Where one thing that rides on a line sits, and how far it is turned over. */
function placeOnLine(el, { left, top, angle }) {
	if (!el) return;
	el.style.left = `${left}%`;
	el.style.top = `${top}%`;
	el.style.setProperty("--relmap-turn", `${angle}deg`);
}

/** What a caption that has run out of room ends in. */
const ELLIPSIS = "…";

/**
 * How to measure a caption, given a board that has one on it.
 *
 * A CANVAS AND NOT THE ELEMENT. What is wanted is the advance width of a string in the face the
 * stylesheet ended up painting in, and asking the element costs a layout of the whole board every
 * time — which is unaffordable at the dozens of probes the truncation below takes. A 2D context
 * set to the same font answers the same question with no document work at all; measured against a
 * laid-out caption in this very face, the two agree to a thousandth of a pixel.
 *
 * BUILT FROM A REAL CAPTION rather than from a font written out here. The face comes down the
 * cascade from the dialog, and a copy of it in this file would be a second answer to drift from.
 */
// The scratch canvas the measuring is done on, kept for the life of the page, is the one the tag chips
// are measured on too (utils/measuring-canvas.js `measuringContext`). `ctx.font` is assigned below from
// the live caption's own computed style, which is the part that has to stay read rather than remembered.

/**
 * Whether the reader has set a size on this one caption.
 *
 * ASKED OF THE INLINE STYLE AND NOT OF THE COMPUTED ONE, because the computed answer is the same
 * for a caption that inherited the sheet's size as for one that was given it: the whole point of
 * `--relmap-caption-px` is that it resolves to a `font-size` either way. The template prints the
 * property only where somebody actually chose (see relationship-map-board.hbs), so its PRESENCE is
 * the question, and the attribute is read as well as the declaration because a host with no custom
 * property support in its `CSSStyleDeclaration` still has the markup that was handed to it.
 */
function captionResized(el) {
	if (el.style?.getPropertyValue?.("--relmap-caption-px")) return true;
	return (el.getAttribute?.("style") ?? "").includes("--relmap-caption-px");
}

function captionMeasurer(parts) {
	// ⚠ THE BASE SIZE COMES OFF A CAPTION NOBODY HAS RESIZED, which is what this first walk is for.
	// It used to come off whichever caption the index happened to hold first, and that was wrong in
	// three places at once now that a line can carry a size of its own: one line set in thirty-two
	// made `measure(text, 0)` answer for thirty-two, so every ORDINARY caption on the board was cut
	// to about half the words that fit it, `curveWithGap` opened a hole twice the width the words
	// needed, and `captionPx` -- the size `_paintCaptionZoom` asks about -- said the board was
	// showing writing twice as big as it is.
	//
	// STILL READ OFF A LAID-OUT CAPTION rather than written down here: `_paintCaptionZoom` wants
	// what the sheet actually painted, and the accessibility skin has a say in that. What the walk
	// looks for is one the sheet alone decided -- the board's ORDINARY size, which is what a
	// judgement about the board as a whole has to be left to, rather than whatever one line the
	// reader happened to set large or small.
	//
	// It stops at the first plain caption, which on a real board is the first one it looks at:
	// the property is absent on nearly every line. A board where the reader has sized EVERY line
	// falls back to the number the stylesheet would have used (`RELMAP_CAPTION_PX`, which is the
	// `var()` fallback in the rule itself), because there is no plain caption left to ask.
	let plain = null;
	let any = null;
	for (const found of parts.values()) {
		const words = found?.words;
		const doc = words?.ownerDocument;
		if (!doc?.defaultView?.getComputedStyle || !doc.createElement) continue;
		any ??= words;
		if (!captionResized(words)) { plain = words; break; }
	}
	const words = plain ?? any;
	if (!words) return null;
	const doc = words.ownerDocument;
	const ctx = measuringContext(doc);
	if (!ctx) return null;
	const style = doc.defaultView.getComputedStyle(words);
	// ⚠ COPIED OUT AS PLAIN STRINGS, not read off the live declaration later. `measure` below is
	// kept on `_drawn` for the rest of the paint and probed a dozen times per caption; each read
	// of a `CSSStyleDeclaration` is a question to the layout engine, asked here in among the
	// writes `_fitGapsToPaint` is making to the same document, which is what turns a measure
	// into a forced reflow. Holding the declaration also held the caption, its board and its
	// document alive behind the closure for a paint at a time.
	const { fontStyle, fontWeight, fontSize, fontFamily } = style;
	// The size the captions came out at, which is what tells a board zoomed this far out that its
	// type has gone under the legibility floor. Read here rather than written down twice: the
	// stylesheet owns the number and this is already the one place that asks it -- except where
	// the caption in hand is a resized one, which by then is the only caption there is.
	const read = Number.parseFloat(fontSize);
	const px = plain && read > 0 ? read : RELMAP_CAPTION_PX;
	// BUILT FROM `px` AND NOT FROM `fontSize`, so the face this board is checked for and the size
	// everything is measured at are the same one answer.
	const font = `${fontStyle} ${fontWeight} ${px}px ${fontFamily}`;
	ctx.font = font;
	// The font string goes back with it so the caller can ask whether that face has actually
	// ARRIVED. See `_fitGapsToPaint`: the answer is nearly always yes and the one time it is
	// not, every caption on the board is measured in the wrong face.
	return {
		font,
		px,
		// ⚠ MEASURED AT THE SIZE THE CAPTION IS ACTUALLY SET IN, which is why this takes a size
		// at all. The context above is set to the face and the BOARD'S size; a line the reader
		// has made half again as big has words half again as wide, and a sentence cut and a
		// stroke broken against the wrong number is a caption floating in a hole that does not
		// fit it -- the very failure `paintedPx` exists to have fixed.
		//
		// THE FONT STRING IS ONLY REBUILT WHEN THE SIZE CHANGES. `fitCaption` probes a dozen
		// times per caption, and assigning `ctx.font` re-parses the shorthand on each; a board
		// of a hundred ordinary captions never leaves the size it starts at.
		measure: (text, size = 0) => {
			const want = Number(size) > 0 ? Number(size) : px;
			const wanted = want > 0 && want !== px
				? `${fontStyle} ${fontWeight} ${want}px ${fontFamily}`
				: font;
			if (ctx.font !== wanted) ctx.font = wanted;
			return ctx.measureText(typeof text === "string" ? text : "").width;
		},
	};
}

/**
 * One caption's own measurer: the pass's, bound to the size that line is set in.
 *
 * `fitCaption` takes a function of the words alone, and every caller of it has one line in hand --
 * so the size is bound here rather than threaded through the cutting.
 */
function measureAt(measure, px) {
	return text => measure(text, px);
}

/**
 * The words that fit one caption, and what they measure.
 *
 * CUT HERE AND NOT BY THE STYLESHEET, because there is no `text-overflow` for text on a path: a
 * glyph past the end of its rail is not drawn, and a caption left uncut would lose its last words
 * silently, with no ellipsis to say that it had. The whole sentence stays in the tooltip.
 *
 * By halving rather than by walking back a character at a time: a sentence cut to a short line can
 * be a hundred characters over, and every probe is free — the measurer is a canvas.
 */
function fitCaption(text, roomPx, measure) {
	const said = typeof text === "string" ? text : "";
	const full = measure(said);
	// ⚠ NO ROOM IS NOT NO LIMIT, and reading it as one is how the words used to end up on
	// somebody's face. `captionRoomPx` answers ZERO for a line whose two portraits stand close
	// enough together that nothing can sit between them and still keep its clearance, and a zero
	// taken for "nobody said" put the whole sentence back across both of them. Only a room that is
	// no number at all means as much as it likes; a zero cuts the caption back to its ellipsis,
	// which is still a mark saying there is something written here to open.
	const room = Number.isFinite(Number(roomPx)) ? Math.max(0, Number(roomPx)) : Infinity;
	if (full <= room) return { text: said, width: full };
	// A whole character either way, and never half of an emoji's pair (utils/strings.js).
	const cutAt = n => `${clipText(said, n).trimEnd()}${ELLIPSIS}`;
	let lo = 0;
	let hi = said.length;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (measure(cutAt(mid)) <= room) lo = mid;
		else hi = mid - 1;
	}
	const cut = cutAt(lo);
	return { text: cut, width: measure(cut) };
}

/**
 * Where one caption's words sit, in the caption layer's own space.
 *
 * That layer's viewBox is the board's pixels at 1:1, and an anchor is in the percentages everything
 * on the board is placed in — of the WIDTH across and of the HEIGHT down, which are not the same
 * number on a sheet wider than it is tall.
 */
function captionSpot(anchor, board) {
	return {
		x: Math.round(((anchor.left ?? 0) * (board?.width ?? 0)) / 100),
		y: Math.round(((anchor.top ?? 0) * (board?.height ?? 0)) / 100),
	};
}

/**
 * Put one caption where its line has moved to.
 *
 * TWO WRITES AND NO MEASUREMENT. The words are centred on the anchor (`text-anchor: middle`,
 * `dominant-baseline: central`) and turned to the line's angle THERE, so placing a caption is a
 * point and a turn — the same two numbers the arrowheads ride on, and the same two the chips this
 * replaced rode on.
 *
 * ⚠ STRAIGHT AND NOT ON THE CURVE, and that is a measured decision rather than a simpler one. Text
 * set on a path is warped glyph by glyph, which gives every glyph its own transform and misses the
 * browser's glyph cache every time; with the halo stroked around each warped outline as well, one
 * tile of this board cost 73ms to raster and panning it was a slideshow. Straight, the same words
 * with the same halo cost 1.2ms — sixty times less. Most lines are near enough straight across the
 * stretch one caption covers that the two are hard to tell apart; a strongly bowed line now carries
 * its caption as a chord rather than an arc. See tests/dialogs for the numbers.
 */
function placeCaption({ words }, anchor, board) {
	if (!words?.setAttribute || !anchor) return;
	const { x, y } = captionSpot(anchor, board);
	words.setAttribute("x", x);
	words.setAttribute("y", y);
	words.setAttribute("transform", `rotate(${anchor.angle ?? 0} ${x} ${y})`);
}

const showPart = el => { if (el) el.style.display = ""; };
const hidePart = el => { if (el) el.style.display = "none"; };

/**
 * Move one link's stroke, its label and its heads onto a curve just recomputed.
 *
 * A link whose two portraits have come to sit on top of each other has no curve at all, and is
 * HIDDEN rather than left drawn: that is what a repaint does with it, and a stroke frozen at its
 * last good position while the portraits pile up on it is worse than no stroke. It comes back the
 * moment the drag pulls them apart, without a repaint.
 */
function redrawEdge(parts, { curve, d, anchor, heads: arrows }, board) {
	const { line, hit, label, heads } = parts;
	if (!curve) {
		hidePart(line);
		hidePart(hit);
		hidePart(label);
		for (const head of Object.values(heads)) hidePart(head);
		return;
	}
	if (line) {
		showPart(line);
		// The BROKEN path, not the whole curve: `edgeShapes` has already cut the caption's gap out
		// of it, and writing the whole one here would heal every line under the pointer.
		line.setAttribute("d", d ?? curve.d);
	}
	if (hit) {
		showPart(hit);
		// THE WHOLE CURVE here, and the one place in this function the two differ on purpose: the
		// target is not painted, so it has no gap to keep, and giving it one would put a dead patch
		// in the middle of exactly the stretch a reader aims at.
		hit.setAttribute("d", curve.d);
	}
	if (label && anchor) {
		showPart(label);
		// Written every frame for the same reason the broken `d` above is: the caption sits in the
		// hole cut for it, and a caption left at the last frame's anchor is a caption beside its
		// own line.
		//
		// THE WORDS THEMSELVES ARE LEFT ALONE for the length of the gesture. Re-cutting a sentence
		// to a shortening line means measuring it, and measuring it sixty times a second is the
		// forced layout this whole path exists to avoid. The drop repaints and puts it right.
		placeCaption(parts, anchor, board);
	}
	// Hidden first and then shown, so a head the new geometry has no place for cannot be left
	// behind pointing at nothing. One frame either way: nothing is painted in between.
	for (const head of Object.values(heads)) hidePart(head);
	for (const arrow of arrows) {
		const head = heads[arrow.end];
		if (!head) continue;
		showPart(head);
		placeOnLine(head, arrow);
	}
}

/**
 * Open (or re-focus) one map's window.
 *
 * PER DOCUMENT, via `perDocumentOptions`. AppV1 resolves an Application's element by its id, so two
 * windows sharing one id both resolve to the FIRST one's frame: the second paints into the first's
 * window and the first's handlers are left bound to nodes nothing will re-render. Several named
 * maps is exactly the case that hits this.
 *
 * `where` is the geometry a restored window comes back at, forwarded by the bouncer sheet from
 * utils/window-restore.js. Nothing else passes it: a map opened from the sidebar, a macro or the GM
 * toolkit takes the opening size defaultOptions works out. Only finite numbers are honoured, so a
 * partial snapshot (an auto-height window stores no height) falls back per key rather than pinning
 * the window at NaN.
 *
 * Nothing at all while the world has the map switched off, whichever door was knocked on: the
 * macro, a restored window, an `@UUID` link to the entry. One notice says why, except to a window
 * restored across a reload (`where.restored`, utils/window-restore.js): nobody asked for that one
 * just now, and a GM who left two boards open would be told twice at load. The timeline's restore
 * refuses as quietly (reopenTimelineWindow).
 */
export function openRelationshipMap(entry, where = {}) {
	if (!entry) return null;
	if (where?.restored ? !isRelationshipMapShown() : refuseHiddenFeature("relationshipMap")) return null;
	const geometry = finitePlace(where);
	// WHICH BOARD TO COME UP ON, where the caller knows. Three of them do: a window restored across
	// a reload (utils/window-restore.js saved the page it was left on), a click on one of the map's
	// pages in the Journal sidebar, which is core's own `pageId` option, and a second call while
	// the window is already open. Everything else — the hotbar macro, the GM toolkit, a fresh click
	// on the sidebar row — says nothing and gets the first page.
	const pageId = typeof where?.pageId === "string" ? where.pageId : null;
	// ONE FIXED TITLE, THE SAME OVER EVERY MAP AND EVERY BOARD. The bar used to read the entry's
	// name, which on the map most tables keep is the name of the steading: a window titled
	// "Stonetop", saying nothing about what is in it. What this window IS does not change with the
	// map it holds, and it must not change with whichever of that map's boards is up either, so the
	// title says what it is and the strip an inch below it says which board is showing.
	const options = StonetopDialog.perDocumentOptions("stonetop-relmap", entry.id, {
		title: localize("stonetop.relmap.windowTitle"),
		...geometry,
		...(pageId ? { pageId } : {}),
	});
	const app = openOrFocus(options.id, () => {
		const made = new RelationshipMapWindow(entry, options);
		made.render(true);
		return made;
	});
	// ⚠ AND ON AN ALREADY-OPEN WINDOW THE OPTIONS ARE NOT ENOUGH. `openOrFocus` brings the existing
	// board to the top and hands it back unchanged — it never reaches the constructor — so a reader
	// clicking a second page of a map they already have open would be brought to the front of the
	// page they were already on, which looks exactly like the click doing nothing.
	if (pageId) app?.showPage?.(pageId);
	return app;
}
