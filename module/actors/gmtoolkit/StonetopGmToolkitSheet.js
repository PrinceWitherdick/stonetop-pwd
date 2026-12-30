// Sheet for the "gmToolkit" Actor subtype — the GM's own sheet, the screen-side companion to
// the GM playbook (the "Playbook - GM" spread). Its job is the one the paper playbook does:
// hold the things a GM reaches for mid-sentence, on one surface, in the book's own order.
//
// MODERN LAYOUT ONLY. Every other actor sheet in this system can be rendered in the
// pre-redesign CLASSIC layout as well (see module/utils/sheet-layout.js and the
// `classicLayout*` settings), because those sheets existed before the icon rail and people
// had learned where things were. This one is new, so it has no "as it was" to preserve and
// there is nothing to toggle: no `layoutClasses()` in `classes`, no `stonetop.classicLayout`
// in the context, no `{{#if}}` branches in the template, and `settings.js` deliberately has
// no `classicLayoutGmToolkit` key. `isClassicLayout` answers false for an unregistered key,
// so nothing has to be excluded for that to hold.
//
// `mountTabRail` is still called unconditionally, which is not a contradiction: the helper is
// also the cleanup path that sweeps stale rails off the frame, and a guarded call is the one
// way to strand a live rail there (tests/actors/classic-layout.test.js says so for the other
// three sheets, and the reasoning is the same here).
//
// Almost everything here is reference, so this class has no global edit mode, no header
// edit/lock toggle, and no `_updateObject` work beyond the base class. The one exception is the
// "I wonder..." tab, which a GM authors: its writes go straight to `actor.system.wonders` through
// gm-wonder-tab.js rather than through the form, so the absence of an edit mode still holds.
import { stripHeaderChrome } from "../../utils/sheet-chrome.js";
import { mountTabRail } from "../../utils/tab-rail.js";
import { withSheetSizeMemory } from "../../utils/sheet-size.js";
import { withWriting } from "../../utils/writing.js";
import { withSectionEditing } from "../../utils/section-editing.js";
import { showsPreferencesTab, withPreferencesTab } from "../../utils/preferences-tab.js";
import { buildPreferenceGroups } from "../../utils/sheet-preferences.js";
import { gmMoveSections, gmMoveByName } from "../../gm-toolkit/gm-moves.js";
import { bookPageCites } from "../../gm-toolkit/book-ref.js";
import { moveBlurb } from "../../gm-toolkit/gm-move-blurb.js";
import { GmMoveDrawer } from "../../gm-toolkit/gm-move-drawer.js";
import { postGmMove } from "../../gm-toolkit/random-gm-move.js";
import { toggleDisclosure } from "../../utils/disclosure.js";
import { gmDiagrams } from "../../gm-toolkit/gm-diagrams.js";
import { openImageZoom } from "../../utils/image-zoom-window.js";
import { runImportBookArtMacro } from "../../book2-art/macro.js";
import { withGmPrepTabs } from "./gm-prep-tabs.js";
import { withGmWonderTab } from "./gm-wonder-tab.js";
import { withGmEncountersTab } from "./gm-encounters-tab.js";
import { withGmExpeditionsTab } from "./gm-expeditions-tab.js";
import {
	PREP_TAB_GROUP, PREP_INITIAL_VIEW, PREP_SWITCHER_SELECTOR, PREP_PANES_SELECTOR, PREP_RAIL_TAB, PREP_VIEWS,
	prepViewsContext, syncPrepSwitcher, wirePrepSwitcherKeys, wirePrepIntros,
} from "./gm-prep-views.js";
import { gmLoveLettersContext, wireGmLoveLetters, watchLoveLetters } from "./gm-letters-tab.js";
import { gmCustomMovesContext, wireGmCustomMoves, watchSendableMoves } from "./gm-custom-moves-tab.js";
import { wireOpenFolds } from "../../utils/open-folds.js";
import { localizedHomefrontSections } from "../../gm-toolkit/homefront-view.js";
import { localizedRunningReference } from "../../gm-toolkit/gm-agenda-view.js";
import { readCurrentSeason, currentSeasonView, isCurrentSeasonChange } from "../../seasons/current-season.js";
import { localize } from "../../utils/i18n.js";
import { localizedOnce } from "../../utils/localized-once.js";
import { getStonetopSteadingActor, stonetopSteadingHeaderButton } from "../../utils/world.js";
import { rulebookIconRows, openRulebook } from "../../books/rulebook-icons.js";
import { callStruggleAsOne, gmStruggleCall } from "../../struggle/struggle-flow.js";

/**
 * What counts as a foldable section heading on this sheet — see `_wireSectionCollapse`.
 * Two shapes: the move groups' own `<h3>`, and the proximity / Hazards headings on the
 * Threats tab, which reuse the steading's heading class along with the rest of that markup.
 */
const HEADING_SELECTOR = ".stonetop-move-group-title, .steading-residents-heading";

/**
 * The GM moves, localized once.
 *
 * The catalog is a module constant and the rest is i18n keys, so the finished list never differs
 * between renders — and this sheet re-renders on every prep-page write in the world, which is a
 * lot of rebuilding for a list of static reference text.
 *
 * Lazy rather than a top-level constant because `game.i18n` is not ready at import time; never
 * invalidated because the language cannot change without a reload. `localizedOnce` is what makes
 * "not ready yet" safe rather than permanent, and freezes the result — see its header.
 */
const localizedMoveSections = localizedOnce(() =>
	gmMoveSections().map(section => ({
		key:        section.key,
		title:      localize(section.titleKey),
		note:       localize(section.noteKey),
		collapseId: section.collapseId,
		// The moves, each with its book citation resolved and its book text cut into the part the
		// row shows and the part it grows into (gm-move-blurb.js). A shallow copy per move rather
		// than the frozen table's own objects, because the citation is localized and the table is
		// not allowed to hold localized text (it is imported by the Expedition dialog too, and
		// that module is loaded long before `game.i18n` exists).
		moves:      section.moves.map(move => ({
			...move, pageCites: bookPageCites(move), blurb: moveBlurb(move),
		})),
		// The die beside the note, and the tooltips on both of an entry's controls — the name
		// that posts the move and the blurb that opens the book on it. Carried
		// per-section rather than hung on the context beside the list, so a section stays one
		// self-contained object: the heading partial then needs no `../` walk at all, and the
		// entries need exactly one level of it.
		randomizeTitle: localize("stonetop.gmToolkit.moves.randomize"),
		expandTitle:    localize("stonetop.gmToolkit.moves.expand"),
		postTitle:      localize("stonetop.gmToolkit.moves.post"),
	})));

export function createStonetopGmToolkitSheetClass(Base) {
	// withSheetSizeMemory: reopen at the size this GM last left the toolkit at. This sheet has
	// a fixed default height rather than `height: "auto"`, so the mixin only ever has to
	// restore a size the user actually dragged to (its `_stonetopUserSized` latch), and an
	// untouched toolkit keeps the default forever.
	//
	// withSectionEditing: the fold carets on every tab, plus the per-section edit pencil the
	// Encounters and Wonder tabs carry. NOT Threats or Sites: both had one and lost it, because
	// the only control it ended up locking was the trash while everything around it needed
	// exempting by name — see the note at the head of gm-prep-tabs.js.
	//
	// withGmPrepTabs: the Threats & Dangers tab and the Prep tab's Sites view, both moved here
	// from the steading sheet.
	// Its file header explains the one thing that must not drift: the STORAGE stayed on the
	// steading, so those tabs resolve it rather than using `this.actor`.
	//
	// withGmWonderTab: the "I wonder..." tab, the one authored surface on this sheet. Its storage
	// IS the toolkit's own (`actor.system.wonders`), which is the opposite of the line above and
	// stated here so the two are never confused for one another.
	//
	// withGmEncountersTab / withGmExpeditionsTab: the two gathered-bundle tabs, which are two of
	// the Prep tab's three views now rather than rail tabs of their own (gm-prep-views.js says
	// why). Each still owns its own pane, `.tab.encounters` / `.tab.expeditions`, and that pane is
	// still the scope of every listener and drop zone it binds — which is why folding the two
	// under one rail button cost the engine nothing. Both are thin configs over one engine
	// (gm-bundle-tab.js) which the sheet HOLDS rather than is mixed with, because a mixin can only
	// be applied to a class once. Each mixin adds only its own field and the three entry points
	// below; neither can shadow the other's.
	//
	// withPreferencesTab: the Preferences tab at the foot of the rail, the same one the
	// character sheet carries — same partial, same descriptor module, same client settings. A
	// GM runs a session from this sheet and may never open a character sheet at all, so the one
	// place their own text size lives has to be reachable from here too.
	return class StonetopGmToolkitSheet extends withPreferencesTab(withGmExpeditionsTab(withGmEncountersTab(withGmWonderTab(withGmPrepTabs(withSectionEditing(withSheetSizeMemory(withWriting(Base)))))))) {
		// Read by the mixin's `isSectionEditable`. Constant, not state: this sheet has no global
		// edit wrench, so a section is editable exactly when its own pencil is on.
		_editMode = false;

		// The randomizer beside each GM Moves heading: what it last drew per section (so the next
		// draw from that section can avoid repeating it) and the walk currently running, so a
		// second click can abandon the first. Neither is persisted and neither is on the actor —
		// it is one click's worth of memory, and a "don't repeat" that survived a reload would be
		// a stored preference nobody asked for. Reopening the sheet starts it empty, correctly.
		//
		// ONE PER SHEET rather than per section: the light is tab-wide, and a GM who clicks
		// Homefront's die while Basic's is still travelling is asking for the second answer, not
		// for both. Rows come from the pressed SECTION though, not the whole tab — a light running
		// through Homefront's entries off a click on the Basic die would be showing moves that
		// were never in the draw.
		//
		// The name is checked against AppV1's own members: a property collision there is silent
		// (see the character sheet's notes on `_element`), and `_moveDrawer` collides with nothing
		// in Application, FormApplication or ActorSheet.
		_moveDrawer = new GmMoveDrawer({
			scope: ".stonetop-gm-toolkit-moves",
			group: ".stonetop-move-group",
			row:   ".stonetop-gm-move",
		});

		// The `updateActor` registration that keeps the Homefront tab's "now" mark in step with
		// the steading's clock, or null while unbound. See `_wireSeasonSync`. Null rather than
		// undefined so the `!= null` gate there reads as a state and not as an absence, and
		// checked against Application, FormApplication and ActorSheet's own members, because a
		// property collision with core is silent.
		_seasonSyncHook = null;

		static get defaultOptions() {
			return foundry.utils.mergeObject(super.defaultOptions, {
				// No `...layoutClasses("gmToolkit")` — see the modern-only note at the top.
				// "gm-toolkit" is what the frame rules in stonetop.css hang off; "stonetop" is
				// what gets the window chrome.
				classes:   ["stonetop", "sheet", "actor", "gm-toolkit"],
				// Wide enough that the Moves list reads in its two columns without every gloss
				// wrapping. The column COUNT is fixed at two in stonetop.css, so width here buys
				// line length rather than tracks: this frame spends 60px before the content
				// starts (16px window-content padding + 10px container scrollbar gutter +
				// 24px tab padding + 10px tab gutter), leaving 760px, which is two 368px tracks
				// either side of a 24px gutter — measured, 14 of the 30 glosses take a second
				// line there, against 26 at the 560px floor. Narrower is not broken, only
				// wrappier, and the Threats and Sites tabs want the room regardless.
				width:     820,
				// A DEFINITE height, unlike the NPC's `height: "auto"`. The moves tab is long
				// and its length is fixed (the lists are transcribed, not authored), so an
				// auto-height window would simply open near the full height of the screen every
				// time. A definite frame is also what gives the container something to scroll
				// inside: at `"auto"` the window grows to the content and nothing ever overflows,
				// so the banner would never leave the top of the screen.
				height:    660,
				// Mirrors the CSS floor in stonetop.css. This frame has no `pbta` class, so
				// like the monster and NPC it would otherwise have no floor at all.
				minHeight: 420,
				resizable: true,
				// NOTHING on this sheet is a drop target. ActorSheet's default `dragDrop` entry
				// declares a dragSelector but no DROP selector, which makes the whole
				// `.window-content` accept drops, and the inherited `_onDropItem` then attaches
				// the dropped Item (or a whole Folder's worth) to the actor. On a sheet that
				// renders thirty move cards, dropping a Move onto it is a natural gesture, and
				// the result is invisible: this template iterates `stonetop.moveSections` only,
				// so nothing appears, nothing errors, and there is no UI anywhere to find or
				// delete what just landed. Empty array, not a no-op override, so `DragDrop#bind`
				// never binds at all.
				dragDrop:  [],
				// TWO GROUPS. The rail's, first and on index 0 because everything that asks "which
				// tab" reads `_tabs[0]`; and the Prep tab's view switcher (Encounters / Expeditions /
				// Sites), whose panes sit INSIDE the rail's Prep panel. Core's controller skips a
				// panel whose `data-group` is not its own, so the two never toggle each other's
				// panes. Declared here rather than handled by hand because AppV1 builds each
				// controller once and re-binds it on every render, and a controller keeps its
				// `active` across re-binds — so the chosen view survives every repaint for the life
				// of the sheet with no state of ours. gm-prep-views.js says why the order is fixed.
				//
				// The switcher's nav must NOT carry `sheet-tabs`: the rail's group finds its nav by
				// that class with `querySelector`, and only the rail being first in the form keeps
				// a second match from mattering — a fragile thing to lean on twice.
				tabs: [
					{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "moves" },
					{ navSelector: PREP_SWITCHER_SELECTOR, contentSelector: PREP_PANES_SELECTOR, initial: PREP_INITIAL_VIEW },
				],
				// THE WHOLE SHEET is one scrollport on this frame, and the container is the element
				// that scrolls (stonetop.css) — header banner, tab body and all, so the banner
				// scrolls off the top the way the window title above it never can. Every other
				// actor sheet pins its header and scrolls the active tab instead, which is why
				// this is not `.sheet-body > .tab.active` like the character sheet's.
				//
				// AppV1 only saves and restores offsets for the selectors named here, and it
				// matters more on this sheet than on any other: `_wirePrepPageSync` re-renders it
				// on every threat, hazard and site write, so without this a GM ticking the second
				// of a threat's grim portents is thrown back to the top of the list between ticks.
				//
				// The selector has to resolve from INSIDE the form. `_restoreScrollPositions` is
				// handed the freshly rendered inner form and jQuery's `.find()` searches
				// descendants only, so `.window-content` — an ancestor of the form — saves fine
				// and then silently restores nothing. The container is the outermost element that
				// is still inside it.
				//
				// One scrollport means one offset shared by every tab, and by the Prep tab's three
				// views as well; see the CSS for why that trade is the right one here and the wrong
				// one on the character sheet.
				scrollY:   [".stonetop-gm-toolkit-container"],
			});
		}

		get template() {
			return "systems/stonetop-pwd/templates/actor/gm-toolkit.hbs";
		}

		async _render(force, options) {
			// FIRST, before any work below: a redraw waits on whoever is writing (utils/writing.js).
			// The answer box on the "I wonder..." tab saves as it is typed in, and the prep sync
			// below redraws this sheet on every prep-page write in the world: held here, that
			// redraw no longer takes the box from under a sentence. The flushes further down still
			// stand for the one-line fields, which a redraw is let through for, with the cursor put
			// back where it was.
			if (this._holdRenderForWriting(force, options)) return;
			// Before the paint, so a page written between here and the first render is not
			// missed. Idempotent; see the mixin for why it binds on render rather than in the
			// constructor.
			//
			// Gated on the render actually proceeding, which is the condition AppV1 applies
			// INSIDE `super._render` ("not rendered and not forced, return") and therefore too
			// late to stop these lines. Without the gate, a debounced re-render landing after
			// `close()` re-registers world-wide hooks on a dead sheet — the three JournalEntryPage
			// ones and the season clock's — and the `close()` that would have dropped them has
			// already run, leaving them live for the rest of the session.
			//
			// Both syncs under ONE gate: it is the same condition for the same reason, and a
			// second copy of it is a second thing to remember when a third sync is added.
			if (force || this.rendered) {
				this._wirePrepPageSync();
				// The Homefront tab's "now" mark, kept in step with the steading's clock.
				this._wireSeasonSync();
				// The Prep tab's Love letters and Custom moves views, kept in step with what they list.
				this._wirePrepListSync();
			}
			// Anything half-typed in the "I wonder..." tab, saved before the repaint takes the box
			// away. Those two fields save on blur, and the sync above redraws this sheet on every
			// prep-page write in the WORLD — a redraw no blur precedes. See the mixin.
			await this._flushGmWonderEdits();
			// The Encounters tab has two boxes with the same problem and the same fix: an
			// encounter name and a collected row's note, both saved on blur. See the mixin.
			await this._flushGmEncounterEdits();
			// The Expeditions tab is the same tab again over the same engine, and needs the same
			// flush: its cards carry the same two boxes. Its own call because each engine searches
			// only its OWN panel for the focused field — see `owns` in gm-bundle-tab.js.
			await this._flushGmExpeditionEdits();
			await super._render(force, options);
			stripHeaderChrome(this);
		}

		async close(options = {}) {
			// The same flush, for the close that no blur precedes: Escape shuts an AppV1 window
			// straight from the focused field, so its `change` event never fires.
			await this._flushGmWonderEdits();
			await this._flushGmEncounterEdits();
			await this._flushGmExpeditionEdits();
			this._unwirePrepPageSync();
			this._unwireSeasonSync();
			this._unwirePrepListSync();
			this._unwireGmPrepMasonry();
			return super.close(options);
		}

		/**
		 * Re-render when the steading's season clock moves, so the Homefront tab's "now" mark
		 * follows it.
		 *
		 * A sheet is only told about documents it owns, and this one is not the steading — so
		 * without this, a GM who runs Seasons Change with the toolkit open is left with a Homefront
		 * tab marking the season that just ended, beside a steading header that has already moved
		 * on. Nothing about that looks broken, which is exactly the problem: the mark's whole claim
		 * is that it is live.
		 *
		 * Registered on FIRST RENDER and dropped on close, the shape `_wirePrepPageSync` uses and
		 * for the reason its comment gives. `!= null` rather than a truth test, because a hook id
		 * of 0 is a valid registration a falsy check would re-register on every re-render.
		 *
		 * The FLAG is tested before the steading is resolved, and that order is load-bearing rather
		 * than stylistic: every actor update in the world arrives here — every HP tick on every
		 * character — while `getStonetopSteadingActor` is an unindexed scan of `game.actors`. So
		 * the cheap question goes first, and it is asked through `isCurrentSeasonChange` rather
		 * than by spelling the flag path here: where the clock is kept is `current-season.js`'s
		 * to know, and a sheet that knew it too would keep compiling after the key moved.
		 *
		 * Not `createActor`: a world that gains its first steading while this sheet is open has no
		 * clock to have moved yet, and the mark it would gain is the un-stamped fallback — which
		 * the next render picks up anyway. Watching creation as well would buy one repaint of a
		 * value nobody has set.
		 */
		_wireSeasonSync() {
			if (this._seasonSyncHook != null) return;
			// Debounced for the same reason the prep sync is: `recordCurrentSeason` is one write,
			// but the Seasons Change flow lands it alongside the steading's own updates, and a
			// burst should cost one repaint rather than four.
			const rerender = foundry.utils.debounce(() => { if (this.rendered) this.render(false); }, 100);
			this._seasonSyncHook = Hooks.on("updateActor", (actor, changed) => {
				if (!this.rendered) return;
				if (!isCurrentSeasonChange(changed)) return;
				if (actor?.id !== getStonetopSteadingActor()?.id) return;
				rerender();
			});
		}

		/** Drop the season-clock hook. */
		_unwireSeasonSync() {
			if (this._seasonSyncHook != null) Hooks.off("updateActor", this._seasonSyncHook);
			this._seasonSyncHook = null;
		}

		/**
		 * Re-render when something a Prep tab view lists is written, changed or deleted: a love letter on
		 * any character, or a kept custom move in the world, so the view and its pill follow it. Neither is
		 * this sheet's document, and a sheet is only told about its own, so without this a letter the player
		 * has just answered would sit marked Waiting here until something else repainted the sheet.
		 *
		 * Registered on first render and dropped on close, as the season sync is, and debounced like
		 * it, across every list: a resolve writes the letter twice, and a burst costs one repaint.
		 */
		_wirePrepListSync() {
			if (this._unwatchPrepLists) return;
			const rerender = foundry.utils.debounce(() => { if (this.rendered) this.render(false); }, 100);
			const onChange = () => { if (this.rendered) rerender(); };
			this._unwatchPrepLists = [watchLoveLetters, watchSendableMoves].map(watch => watch(onChange));
		}

		/** Drop those hooks. */
		_unwirePrepListSync() {
			for (const unwatch of this._unwatchPrepLists ?? []) unwatch();
			this._unwatchPrepLists = null;
		}

		// The gear goes, a "Stonetop" shortcut takes its place. Sheet configuration picks an
		// alternate sheet class for a document, and this actor subtype has exactly one — so the
		// gear here only ever offers the sheet already on screen. What a GM actually wants from
		// this header is the jump the character sheet's header already offers: the steading,
		// whose Threats and Sites STORAGE these tabs read (see gm-prep-tabs.js). Built from the
		// shared descriptor in utils/world.js so the label, marker and unset-state class match
		// the same button everywhere else it appears.
		//
		// The two rulebook icons are NOT here: they sit in the sheet's own banner, beside the
		// title, with the rest of what this sheet is (see `stonetop.books` in getData and the
		// header block in gm-toolkit.hbs).
		_getHeaderButtons() {
			const buttons = super._getHeaderButtons().filter(b => b.class !== "configure-sheet");
			buttons.unshift(stonetopSteadingHeaderButton());
			return buttons;
		}

		async getData() {
			const context = await super.getData();
			context.stonetop ??= {};

			// Localized at the boundary rather than in the template, so the sections are one
			// list of plain objects the tests can assert on without a Handlebars environment.
			// Built once for the life of the page — see `localizedMoveSections`.
			context.stonetop.moveSections = localizedMoveSections();

			// The Homefront tab's seven sections, built once for the life of the page in the same
			// way and for the same reason (module/gm-toolkit/homefront-view.js).
			context.stonetop.homefrontSections = localizedHomefrontSections();

			// Which of the year's-work blocks is marked "now". Read LIVE off the steading's clock
			// on every render, and deliberately not stamped onto the frozen section table: a
			// campaign turns its seasons mid-session, and a reference page that has to be reopened
			// to stop naming the wrong one is worse than one that names none. `_wireSeasonSync`
			// is what makes "on every render" mean something when the clock is the thing that
			// moved.
			//
			// Through `currentSeasonView` rather than off `readCurrentSeason` directly, so this
			// mark and the steading header's clock cannot disagree: a world that has recorded no
			// Seasons Change yet is in the season it opened in (DEFAULT_SEASON), and the header
			// already says so. Reading the flag raw would leave the header naming Spring while
			// this tab marked nothing.
			//
			// NO steading is the one case that marks nothing, and an empty string rather than null
			// says so: the value is compared against a season KEY in the template, where null
			// would coerce to the string "null" — matching nothing either way, but reading in the
			// DOM as though something had gone wrong. With no steading there is no campaign clock
			// to be in step with, and inventing a season for one would be the invention.
			const steading = getStonetopSteadingActor();
			context.stonetop.homefrontSeason = steading
				? currentSeasonView(readCurrentSeason(steading)).season
				: "";

			// The Core Loop tab's two figures. Localized and resolved to a servable path at the
			// boundary, same as the move sections, so the template gets plain data and the tests
			// can assert on it without Handlebars. A diagram with no `src` is one this world has
			// not imported; the template draws a placeholder rather than the entry being dropped.
			context.stonetop.diagrams = gmDiagrams();
			// And under them, running the game as reference: agenda, principles, the Line, what not
			// to do, and the first adventure's prep (module/gm-toolkit/gm-agenda-view.js).
			context.stonetop.running = localizedRunningReference();

			// What the shared `section-edit-toggle` partial reads. `editMode` is the GLOBAL edit
			// wrench, which this sheet does not have: the partial hides every pencil while it is
			// on, so leaving it undefined would be read as "on" by an `{{#unless}}` and no pencil
			// would ever draw.
			context.stonetop.canEdit  = this.isEditable;
			context.stonetop.editMode = this._editMode;
			// The Core Loop tab's Import Book Art button asks, because the macro browses and
			// writes files. This sheet is GM-only by ownership, so it is always true in practice.
			context.stonetop.isGM = game.user?.isGM ?? false;
			// The Expeditions view's button onto Struggle as One: "Call for" with nothing under way,
			// "Open" while one is. The struggle is kept on THIS actor (module/struggle/), so every
			// change to it repaints this sheet and the button's words never go stale.
			context.stonetop.struggle = context.stonetop.isGM ? gmStruggleCall() : null;

			// The Preferences tab: this GM's own client settings, grouped, with each row's label,
			// hint and control shape read off its registration rather than restated — the character
			// sheet's copy of the tab is built from this same call. Rebuilt every render, so a value
			// changed in Foundry's settings menu (or on that other copy) is what this one draws.
			//
			// One copy per person is the rule, and for most GMs this sheet is where their copy
			// lands: `showsPreferencesTab` keeps the tab off the player character sheets a GM opens
			// all session, and this is the sheet they were given instead. Not unconditional, all
			// the same — an ASSISTANT gamemaster who also plays keeps their own character in
			// `user.character`, and their copy belongs on that sheet rather than in the world's
			// shared toolkit, so this asks and comes back false for them. Which is exactly why the
			// call asks rather than assuming a GM: the answer is the one rule the character sheet
			// is gated on too, and a sheet that decided for itself is how the two come to disagree.
			context.stonetop.showPreferences = showsPreferencesTab(this.actor);
			context.stonetop.preferences = context.stonetop.showPreferences ? buildPreferenceGroups({ toolkit: true }) : [];

			// The two rulebook icons in the banner, beside the title. Reference this sheet OWES:
			// every move, diagram and homefront heading on it cites the printed page it was
			// transcribed from, and the shortest way from a citation to the page it names is the
			// GM's own copy of the book one click away. Nothing is shipped by them (see
			// module/books/rulebooks.js); an unset book draws dimmed and opens the window that
			// points at a file. Rebuilt per render because "is this book set yet" is exactly what
			// changes between one render and the next.
			context.stonetop.books = rulebookIconRows();

			// The three ASYNC builders, TOGETHER rather than one after the next. They touch
			// disjoint keys on `context.stonetop`, and each can be waiting on a pack load — a
			// bundle row pointing into a compendium needs one to name itself (see
			// `resolveBundleEntry`). Serialized, one tab's pack latency was added to the other's,
			// on a sheet that repaints on every prep write ANYWHERE in the world. `_addGmPrepContext`
			// already runs its own two this way; this is the same move one level up.
			//
			// The `context.stonetop.edit` MERGE both bundle tabs do stays safe: each is a single
			// synchronous statement inside its own microtask, so the two cannot interleave
			// mid-object.
			//
			// The steading is resolved above and handed down rather than looked up again: it is
			// an unindexed `game.actors` scan, and the prep mixin's own note says both its
			// builders sharing one resolution is the point.
			await Promise.all([
				// Both prep tabs. They publish no edit flags — neither has a pencil.
				this._addGmPrepContext(context, steading),
				// The Encounters list, off `actor.system.encounters`, with every collected row
				// resolved to the document it points at.
				this._addGmEncountersContext(context),
				// The Expeditions list, off `actor.system.expeditions`, the same way.
				this._addGmExpeditionsContext(context),
			]);

			// The "I wonder..." list, off `actor.system.wonders`, split into the open questions
			// and the answered ones, plus the book's guidance on keeping it. SYNC, so it stays
			// out of the gather above.
			this._addGmWonderContext(context);

			// The Prep tab's Love letters view: every letter in the world, read off the characters
			// that hold them (gm-letters-tab.js). SYNC, and before the switcher, whose pill counts it.
			// The letters the GM has unfolded stay open through the repaints (wireOpenFolds, in
			// activateListeners): one set for both views, since a fold is known by its document's id.
			this._openFolds ??= new Set();
			context.stonetop.loveLetters = gmLoveLettersContext(undefined, { open: this._openFolds });
			// And its Custom moves view: the world's kept moves (gm-custom-moves-tab.js), the same way.
			context.stonetop.customMoves = gmCustomMovesContext(undefined, { open: this._openFolds });

			// The Prep tab's view switcher, AFTER the gather because its counts are read off what
			// the builders just put on the context — live encounters, live expeditions, sites,
			// letters still waiting — so a pill can never disagree with the pane under it. Every
			// structural write on those panes re-renders (letters through _wireLoveLetterSync), which
			// is what keeps the numbers current.
			//
			// The view comes from core's controller for the switcher's group, which outlives every
			// render; this only stamps the markup to match it, so the first paint already shows
			// the right pane and `aria-selected` is right before core binds anything.
			//
			// `_prepIntroOpen` is which views' pane-bar "?" the GM has opened, kept on the sheet so a
			// repaint draws the full intro the way it was left (gm-prep-views.js#wirePrepIntros).
			this._prepIntroOpen ??= new Set();
			context.stonetop.prep = prepViewsContext(context.stonetop, this._tabs?.[PREP_TAB_GROUP]?.active, this.id, this._prepIntroOpen);

			return context;
		}

		activateListeners(html) {
			super.activateListeners(html);
			// Hang the tab rail off the window's right edge (module/utils/tab-rail.js). Done
			// first so anything below sees the nav in its final home on the frame.
			mountTabRail(this, html);
			// NO mountScrollFrost here, unlike the character and steading sheets. The frosted
			// seam softens text being sliced off as it passes under a PINNED header, and this
			// sheet has none: the banner scrolls away with the content (see `scrollY` above).
			// The helper reads the active TAB's offset, and no tab on this frame scrolls, so
			// mounting it would bind a listener that can never fire and gate a band that can
			// never paint.
			// Folding a section is a reading preference, so this is wired outside any
			// editability guard, exactly as the character and steading sheets wire theirs.
			this._wireSectionCollapse(html, HEADING_SELECTOR);
			// The Preferences tab, from the shared mixin the character sheet takes it from, and
			// outside the same guards for the same reason: nothing on it is actor data, so a GM
			// still owns their own text size on a sheet they cannot edit.
			this._wirePreferences(html);
			// The per-section edit pencil, now Encounters' and Wonder's only. Same class hook the
			// steading used, because the shared `section-edit-toggle` partial emits it and moved
			// here unchanged along with the rest of that markup.
			this._wireSectionEditToggle(html, ".steading-section-edit-toggle");
			// Threats and Sites: doom tracks, prep tools, card collapse, drag-to-scene and the
			// journal threat-seed drop. Self-gated per action, so it goes outside the editable
			// guard the same way the steading wired it.
			this._activateGmPrepListeners(html[0]);
			// The "I wonder..." tab: the add bar, its two text fields, and the three per-row
			// buttons. Delegated on the same root and independent of everything above it.
			this._activateGmWonderListeners(html[0]);
			// The Encounters tab: the add bar, the per-row buttons, the two text fields, the
			// keyboard reorder, and both halves of the drag. Delegated on the same root, and the
			// only thing on this sheet that takes a drop.
			this._activateGmEncountersListeners(html[0]);
			// The Expeditions tab, delegated on the same root. Both bind to it and both print the
			// same class names, so each gates every handler on its own panel (`owns`).
			this._activateGmExpeditionsListeners(html[0]);
			// The Prep tab's view switcher: the arrow keys its tablist owes a keyboard user. The
			// click is core's (the switcher is a tab group of its own; see `tabs` above), and so
			// is the class flip; this only moves focus and asks core's controller to follow it.
			wirePrepSwitcherKeys(html[0], (view) => this._tabs?.[PREP_TAB_GROUP]?.activate(view, { triggerCallback: true }));
			// Each view's pane-bar "?", which shows its full intro in place (no render).
			this._prepIntroOpen ??= new Set();
			wirePrepIntros(html[0], this._prepIntroOpen);
			// The Love letters view: New letter, and its rows (gm-letters-tab.js).
			wireGmLoveLetters(html[0]);
			// The Custom moves view: New move, and each move's Send, Edit and Delete (gm-custom-moves-tab.js).
			wireGmCustomMoves(html[0]);
			// Both views' folds, remembered across the repaints.
			wireOpenFolds(html[0], this._openFolds ??= new Set(), { selector: ".stonetop-fold", key: "fold" });
			// This sheet's own two buttons. Both are delegated rather than bound per element,
			// because both are re-emitted whenever their tab re-renders and either may be absent
			// (the import button depends on which diagrams this world already has).
			this._wireToolkitButtons(html[0]);
		}

		/**
		 * A tab changed without a render — the rail's, or the Prep tab's view switcher.
		 *
		 * Core's controller has already flipped the `active` classes by the time this runs; what it
		 * never touches is ARIA, so the switcher's `aria-selected` and roving `tabindex` are put
		 * back here (gm-prep-views.js). Matched by IDENTITY against the switcher's controller,
		 * never by the name it switched to: "encounters" was a rail tab once, and the rail's own
		 * controller can still be handed that name. The window restore runs this too
		 * (window-restore.js#_applyTabs passes `triggerCallback`), so a reopened sheet's switcher
		 * says which view it is on.
		 *
		 * Nothing to do for the Sites pane's masonry. A grid in a hidden pane measures zero and
		 * leaves its packer unset, and the pane being shown is a 0-to-real-width resize, which is
		 * exactly what the packer's ResizeObserver waits for (gm-prep-masonry.js).
		 */
		_onChangeTab(event, tabs, active) {
			super._onChangeTab?.(event, tabs, active);
			if (tabs && tabs === this._tabs?.[PREP_TAB_GROUP]) {
				syncPrepSwitcher(this.element?.[0]?.querySelector(PREP_SWITCHER_SELECTOR), active);
			}
		}

		/**
		 * A window saved while Encounters and Expeditions were rail tabs of their own: reopen it on
		 * the Prep tab, on that view, rather than on Moves with the GM left to find the new button.
		 * Read by the window restore (window-restore.js#_applyTabs) before it activates anything.
		 */
		_mapSavedTabs(tabs) {
			const [rail] = tabs;
			return PREP_VIEWS.some(view => view.key === rail) ? [PREP_RAIL_TAB, rail] : tabs;
		}

		/**
		 * The Core Loop tab's "Import Book Art" button and the die beside each GM Moves heading.
		 *
		 * ONE delegated listener for both: they are two `closest` checks on the same event on the
		 * same root, and a second `addEventListener` for the second check buys nothing.
		 *
		 * Neither re-renders the sheet. A move goes to CHAT whether it was drawn or clicked, and
		 * the page it came off is reference that never changes; a render would cost a scroll jump for
		 * nothing — the same reasoning the fold in section-editing.js gives for toggling classes
		 * in place, and the same reason the drawn row is lit by a class rather than by re-rendering
		 * the list with the draw marked on it.
		 */
		_wireToolkitButtons(root) {
			root.addEventListener("click", async (ev) => {
				// A rulebook icon in the banner. First, and cheaply: it is the one control on this
				// sheet that lives above the tabs, so it can never be confused with anything below
				// and every other check that ran before it would be asked for nothing.
				const bookIcon = ev.target.closest(".stonetop-gm-toolkit-book");
				if (bookIcon) {
					ev.preventDefault();
					openRulebook(Number(bookIcon.dataset.book));
					return;
				}

				// A page citation never reaches this handler: books/book-cite-links.js takes the press
				// in the capture phase, for every window at once.

				// A diagram, opened big. In OUR zoom window rather than a browser tab: the picture
				// is a page of the GM's own rulebook, and reading it should not mean leaving the
				// game to do it. Keyed by slug, so the two charts of the spread open as two windows
				// and a second click on either raises the one already showing it.
				const diagram = ev.target.closest(".stonetop-gm-diagram-zoom");
				if (diagram) {
					ev.preventDefault();
					openImageZoom({
						src: diagram.dataset.src,
						title: diagram.dataset.caption,
						key: diagram.dataset.slug,
						// A white book page: a dark palette turns it down.
						classes: ["stonetop-image-zoom--book-page"],
					});
					return;
				}

				// Struggle as One, from the Expeditions tab: set one up, or open the one under way.
				if (ev.target.closest(".stonetop-gm-struggle-call")) {
					ev.preventDefault();
					callStruggleAsOne();
					return;
				}

				// The world's Die of Fate tables, from the Expeditions tab.
				if (ev.target.closest(".stonetop-gm-fate-tables")) {
					ev.preventDefault();
					game.stonetop?.openFateTables?.();
					return;
				}

				// Only rendered for a GM in the first place (the macro browses and writes files);
				// asked again here because a delegated handler cannot rely on that.
				if (ev.target.closest(".stonetop-gm-diagram-import")) {
					ev.preventDefault();
					if (game.user?.isGM) runImportBookArtMacro();
					return;
				}

				// An entry's own NAME, posted to chat. The move the GM picked off the list, sent
				// as the card the die sends, so choosing one deliberately and drawing one at
				// random land on the same screen in the same shape.
				const named = ev.target.closest(".stonetop-gm-move-name");
				if (named) {
					ev.preventDefault();
					await this._postNamedMove(named);
					return;
				}

				// An entry's blurb, opening what the book prints under it. Before the
				// randomizer check because both live inside the same move list, and this one is
				// the more specific of the two.
				const toggle = ev.target.closest(".stonetop-gm-move-toggle");
				if (toggle) {
					ev.preventDefault();
					this._toggleMoveBook(toggle);
					return;
				}

				const button = ev.target.closest(".stonetop-section-randomize");
				if (!button) return;
				ev.preventDefault();
				// Draw, walk the light, post — the order and the don't-repeat memory both live
				// in the drawer (gm-move-drawer.js), shared with the expedition walkthrough's rail.
				await this._moveDrawer.draw(button, { speaker: ChatMessage.getSpeaker({ actor: this.actor }) });
			});
		}

		/**
		 * Post the move whose name was clicked, as the card the randomizer posts.
		 *
		 * The SAME card, deliberately, and by the same function: a GM who picks "Hurt someone"
		 * off the list and a GM who draws it are reading it for the same reason a beat later, and
		 * two shapes for one move would mean the second one had to be learned. `postGmMove` also
		 * owns who the card goes to (the GMs, until one presses Share with Players; see its header), which is the part that
		 * must not be re-implemented here.
		 *
		 * Resolved from the row rather than from the render context: the tab does not re-render
		 * between the click and the post, but the context is rebuilt (and re-localized) on every
		 * render this sheet takes, while the DOM the GM actually clicked carries both halves of
		 * the answer already — the section on the button, the printed name on the row.
		 *
		 * No walk, no light. The light exists to answer "which one did it pick?", and a GM who
		 * clicked the row knows.
		 *
		 * Silent on an unknown name or section: `postGmMove` returns null for either, and the
		 * only way to reach one is markup that no longer matches this handler, which a test
		 * catches long before a GM does.
		 */
		async _postNamedMove(button) {
			const key = button.dataset.section ?? "";
			const move = gmMoveByName(key, button.closest(".stonetop-gm-move")?.dataset.move ?? "");
			await postGmMove(key, move, { speaker: ChatMessage.getSpeaker({ actor: this.actor }) });
		}

		/**
		 * Open or shut what Book I prints under one move: its description, the soft/hard line,
		 * its examples of play, and the page they came off.
		 *
		 * A class toggle on the panel's `hidden`, not a re-render. The tab is thirty entries of
		 * static reference text and a render would cost a scroll jump, which is the same reasoning
		 * the fold in section-editing.js gives. It also means the open entry does NOT survive a
		 * re-render, and this sheet re-renders on every prep-page write in the world: a GM who
		 * opens an entry and then edits a threat finds it shut again. Persisting it would mean a
		 * per-entry fold record thirty deep, per user, for a disclosure whose whole purpose is to
		 * be read once and closed.
		 *
		 * TWO parts move together, and that is why the selector names both: the remainder of the
		 * lead paragraph, which lives INSIDE the button and grows the visible sentence in place,
		 * and the panel under it. One call rather than two, so the halves of one blurb cannot end
		 * up in different states.
		 *
		 * The `hidden`/`aria-expanded` pair is moved by utils/disclosure.js, shared with the
		 * Threats tab's type list, because moving one without the other leaves the panel open
		 * while a screen reader is told it is shut and nothing visible says so.
		 */
		_toggleMoveBook(toggle) {
			toggleDisclosure(toggle, ".stonetop-gm-move-rest, .stonetop-gm-move-book");
		}
	};
}
