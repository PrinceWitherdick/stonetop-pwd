// A GATHERED-BUNDLE TAB on the GM Toolkit: a named card holding POINTERS to documents, with the
// GM's own notes on it and a Completed fold at the foot of the list. TWO tabs run on this one
// engine — Encounters (gm-encounters-tab.js) and Expeditions (gm-expeditions-tab.js) — and
// every word below is true of both.
//
// THE PROSE STILL SAYS "ENCOUNTER". This was written as the Encounters tab and became shared
// when the Expeditions tab wanted the same card; the comments were left as they stood rather
// than half-translated, because what they document is the CARD, and every hard-won sentence
// about stale reads, off-by-one reorders and lost carets is about that card whichever tab drew
// it. Read "encounter" as "the named bundle this tab holds" throughout.
//
// A HELD OBJECT, NOT A MIXIN, and that is forced rather than chosen: a mixin can be applied to
// a class only once — a second application silently overwrites the first's members — and this
// sheet needs two of these tabs at the same time. So it is a plain object the sheet HOLDS, one
// per tab, exactly the way it already holds an ActorListStore. Everything that differs between
// the two lives in the config handed to the constructor: where the list is stored, which panel
// it draws into, which i18n block names it, and what extra buttons its card carries.
//
// EVERY LISTENER IS PANEL-SCOPED for exactly that reason. Both tabs print the SAME card markup
// with the SAME class names (one card, one stylesheet, one place to fix a hover), so a
// delegated click on an expedition card would otherwise be claimed by the encounters engine as
// well, and each would act on an id the other's list has never heard of. `owns()` is the one
// gate, and every handler on this object goes through it.
//
// The tab this was written for: what has been gathered for one session or one scene, in
// named bundles — the monsters, the read-aloud page, the battle map, the treasure table, the
// arcanum somebody is about to find.
//
// TWO LISTS OUT OF ONE ARRAY. What is still to come is at the top of the tab; what has been run is
// filed into the Completed fold at its foot, and the tick on a card is what sends it there. The
// storage stays ONE flat array — the array is the order, an encounter's own `used` flag is the
// lane it renders in — and the split is made once, in `addContext`, off that flag.
// Nothing else in this file asks the DOM which list a click came from, and the card partial reads
// the same flag to decide which way its one two-state button points, so the two cannot disagree.
//
// The consequence worth remembering when touching anything positional here: an INDEX in the array
// is no longer a place on screen. `nudge` and `reorder` both have to reason
// about the lane as well, or a card moves in storage and nowhere a GM can see.
//
// STORAGE IS THE TOOLKIT'S OWN, like the "I wonder..." list beside it and unlike the Threats and
// Sites tabs, whose JournalEntryPages stayed on the steading (gm-prep-tabs.js says so at length).
// It is a flat array at `cfg.path` on the toolkit actor, and `this.sheet.actor` is the right
// document. On the toolkit rather than on the User for the same reason the toolkit is a
// singleton: a world has one set of prepared encounters whoever is running it, and a second GM
// opening their own toolkit should see the same list.
//
// WHAT IS STORED IS A POINTER, NEVER A COPY. Each collected row is a uuid plus the two things
// that stay useful once that uuid resolves to nothing (see `encountersField`). Compendium uuids
// are kept WHOLE, which is the deliberate opposite of RosterDialog's actor drop: that one
// discards a pack uuid and keeps the bare name, and is right to, because a Condemned row names a
// person in this world. Here the bestiary, the arcana and the journals ARE packs, so a list that
// could not point into one would be a list of almost nothing.
//
// TWO KINDS OF WRITE, the same split the wonder tab makes and for the same reason:
//
//   STRUCTURAL (add, collect, move, remove, mark complete) re-renders. The list changed shape.
//
//   TEXT (renaming an encounter, an entry's note, the notes box) does NOT, and passes
//   `{ render: false }`. These save on `change`, which fires on BLUR, and an actor update
//   re-renders every sheet showing that actor — which would tear out the node that just took
//   focus. The cost is that a second GM does not see the typing until something else redraws
//   their copy. On a shared list that is slightly more visible than it is for wonders, and it is
//   still the right trade on a sheet only GMs can open.
//
// WRITES ARE SERIALIZED, which is not belt-and-braces here either. Dropping a document while a
// note box has focus fires `change` (one async write) and then `drop` (a second) with nothing
// between them. Both would read `actor.system.encounters` before either landed, and the second to
// finish would win: the note just typed would vanish with no error. The queue that prevents it is
// ActorListStore (actor-list-store.js), shared with the "I wonder..." tab.
//
// NOTHING TO UNWIRE. This object registers no world hooks, because the storage is the sheet's own
// actor and core's `Document#_onUpdate -> app.render` already keeps a second GM's open toolkit in
// step. That is exactly what `{ render: false }` above gives up, and it is why there is no
// teardown call here to pair with the sheet's `close()`.
import { wireDocumentDropZone } from "../../utils/card-drop-zone.js";
import { confirmOutcome } from "../../utils/ask-with-buttons.js";
import { placeActors } from "../../utils/token-drop.js";
import { deployLayout } from "../../fight/deploy-layout.js";
import { displaceTokens, enrichHTML } from "../../utils/foundry-compat.js";
import { worldActorsBySource, resolveDeployableActor } from "../../utils/deployable-actor.js";
import { isFightTabEnabled } from "../../settings.js";
import { escHtml, joinNames, stripHtmlToText, isDefaultImg } from "../../utils/strings.js";
import { isBestiaryPlaceholderImg } from "../../bestiary/monster-portrait.js";
import { moveWithin, insertionIndexIn } from "../../utils/list-reorder.js";
import { localize, format } from "../../utils/i18n.js";
import { openBundleNotesDialog } from "./bundle-notes-dialog.js";
import { ActorListStore } from "./actor-list-store.js";
import { localizedOnce } from "../../utils/localized-once.js";
import { isArcanumData } from "../../item/createArcanum.js";

/**
 * How much of a note rides on a shut encounter's head.
 *
 * The CLIPPING is the CSS's job (one line, ellipsis, whatever the row's width turns out to be);
 * this only keeps a thousand-word note out of the flex row, where its untruncated width would be
 * the row's flex basis. Generous on purpose, so the ellipsis a GM sees is the one the column
 * width drew rather than one this number drew at a fixed count of characters.
 */
const NOTE_PEEK_CHARS = 240;

/**
 * A note's prose as the one clipped line that rides on a shut row.
 *
 * A plain slice rather than the system's word-boundary truncator (`truncateValue`): that one
 * signs its cut with an ellipsis, and the ellipsis here has to be the CSS's — drawn where the
 * column actually ran out. Two of them, one mid-string and one at the column edge, would read as
 * a note with something missing out of its middle.
 *
 * Kept as a function only so `NOTE_PEEK_CHARS` is applied in one place; the block-boundary
 * spacing this used to do for itself now lives in `stripHtmlToText`, where every one-line
 * consumer gets it.
 */
function notePeek(html) {
	return stripHtmlToText(html).slice(0, NOTE_PEEK_CHARS);
}

/**
 * Reordering an encounter among its siblings.
 *
 * The ONE custom drag type this tab needs, because an encounter is the one thing on it that is
 * not a document. Everything else — dragging a collected row out to the canvas, moving it to
 * another encounter, reordering it in place — rides core's own `{type, uuid}` payload (see
 * `wireDrag`). Named like the four that already exist (`FOLLOWER_DRAG_TYPE` and
 * friends).
 */
export const STONETOP_ENCOUNTER_DRAG_TYPE = "StonetopEncounter";

/**
 * The same, for the Expeditions tab.
 *
 * A type of its OWN rather than the one above, so a card dragged off one tab cannot be let go
 * of in the other: the two are stored in different arrays, and a cross-tab drop would name an
 * id the receiving list has never heard of — a reorder that writes nothing and reads as broken.
 */
export const STONETOP_EXPEDITION_DRAG_TYPE = "StonetopExpeditionCard";

/**
 * What this tab collects, and the only place that list is written down.
 *
 * One table serves three readers that must never disagree: the drop filter (a payload whose type
 * is not a key here is refused), the row's icon, and the kind label under the name. Keyed by
 * `documentName`, which is what core's drag payload carries in `type`.
 *
 * Deploy filters on `"Actor"` directly rather than on a flag here, because "can a token be made
 * of it" is a fact about the canvas and not about this table.
 */
export const BUNDLE_DOC_TYPES = Object.freeze({
	Actor:            { icon: "fas fa-user",            labelKey: "stonetop.gmToolkit.encounters.kind.actor" },
	Item:             { icon: "fas fa-gem",             labelKey: "stonetop.gmToolkit.encounters.kind.item" },
	JournalEntry:     { icon: "fas fa-book",            labelKey: "stonetop.gmToolkit.encounters.kind.journal" },
	// A page has no window worth showing, so it opens its PARENT at itself.
	JournalEntryPage: {
		icon: "fas fa-file-lines", labelKey: "stonetop.gmToolkit.encounters.kind.page",
		open: doc => doc.parent?.sheet?.render(true, { pageId: doc.id }),
	},
	// VIEWED rather than configured, which is what a GM means by opening a battle map. A Scene in
	// a pack cannot be viewed, so it falls back to its sheet like everything else.
	Scene: {
		icon: "fas fa-map", labelKey: "stonetop.gmToolkit.encounters.kind.scene",
		open: doc => (doc.pack ? null : doc.view?.()),
	},
	RollTable:        { icon: "fas fa-dice-d6",        labelKey: "stonetop.gmToolkit.encounters.kind.table" },
	Macro:            { icon: "fas fa-code",            labelKey: "stonetop.gmToolkit.encounters.kind.macro" },
});

/**
 * Bumped whenever anything a note could LINK to is renamed, which the enriched-notes cache below
 * checks alongside the prose it was built from.
 *
 * The prose alone is not enough to key on. `enrichHTML` resolves an @UUID link to the target's
 * CURRENT name, so renaming a linked monster leaves a byte-identical `notes` string enriching to
 * different HTML -- and the cache went on serving the old name for the rest of the session while
 * every other surface in the world showed the new one. A counter rather than a targeted
 * invalidation because a rename is rare and re-enriching a handful of notes is cheap, whereas
 * working out which notes mention which document means parsing them.
 *
 * Registered in stonetop.js, so a sheet that is never opened costs nothing.
 */
let _notesGeneration = 0;
export function bumpBundleNotesGeneration() {
	_notesGeneration += 1;
}
/** The current generation, for another cache of a card's enriched notes (Plan an Expedition's). */
export const bundleNotesGeneration = () => _notesGeneration;

/** The glyph for a type this build does not know, so an unknown row still draws. */
const UNKNOWN_KIND = Object.freeze({ icon: "fas fa-circle-question", labelKey: "stonetop.gmToolkit.encounters.kind.unknown" });

/**
 * The arcanum, which core insists is an Item and this tab does not.
 *
 * NOT A KEY IN `BUNDLE_DOC_TYPES`: that table is keyed by `documentName` because it is what
 * the drop filter matches core's drag payload against, and an arcanum arrives as `"Item"` like
 * every other. It is promoted in `resolveBundleEntry`, which is the only place holding the
 * document that can tell them apart. Same shape as the entry it would have had, so the row's
 * icon and label are read off it without a branch.
 */
const ARCANUM_KIND = Object.freeze({ icon: "fas fa-wand-sparkles", labelKey: "stonetop.gmToolkit.encounters.kind.arcanum" });

/**
 * The same table with its labels already localized, built on the first render and held.
 *
 * Seven constant keys, and this sheet re-renders on every threat, hazard and site write ANYWHERE
 * in the world -- so a GM with six encounters of five rows was paying thirty `localize` lookups
 * each time another client ticked a doom track. The prep tab next door holds `threatReference` the
 * same way and says so for the same reason. Never invalidated, because the language cannot change
 * without a reload; `localizedOnce` is what makes it safe to build before i18n is ready.
 */
const bundleKinds = localizedOnce(() => {
	const kinds = {};
	for (const [type, kind] of Object.entries(BUNDLE_DOC_TYPES)) {
		kinds[type] = { icon: kind.icon, typeLabel: localize(kind.labelKey) };
	}
	kinds._unknown = { icon: UNKNOWN_KIND.icon, typeLabel: localize(UNKNOWN_KIND.labelKey) };
	kinds._arcanum = { icon: ARCANUM_KIND.icon, typeLabel: localize(ARCANUM_KIND.labelKey) };
	return kinds;
});

/**
 * THE SHUT CARD'S BREAKDOWN — what an encounter holds, counted by kind, in the order it prints.
 *
 * A single "12 gathered" says how MUCH work is in a bundle and nothing about what KIND: twelve
 * monsters and twelve journal pages wear the same badge, and reading a column of shut cards is
 * the whole reason a GM shuts them. Counted by kind, a shut row says "three monsters, a map, a
 * page" without being opened.
 *
 * SEPARATE FROM `BUNDLE_DOC_TYPES`, which is keyed by `documentName` because that is what
 * core's drag payload carries. This list is not a one-to-one relabelling of it:
 *
 *  - A JournalEntry and a JournalEntryPage are ONE tally. A page dragged out of the shipped pack
 *    and the entry it lives in are the same fact to a GM reading a shut row ("there is something
 *    to read aloud here"), and splitting them would put two book glyphs side by side on most
 *    cards.
 *  - An ARCANUM is not an Item, whatever core says. Arcana are `move` Items carrying
 *    `system.moveType === "arcanum"` (see `isArcanumData`), and on this tab they are the thing a
 *    party is about to FIND — quite unlike the sword and the bag of coin the gem glyph means.
 *    That split can only be made once the row's document has resolved, which is why the tally
 *    kind is settled in `resolveBundleEntry` rather than read off the stored `type`.
 *
 * `unknown` is last, and is here rather than dropped so the chips always add up to the number of
 * rows in the body: a card whose badges say five over a list six long reads as a bug.
 */
export const BUNDLE_TALLY_KINDS = Object.freeze([
	{ key: "actor",   icon: BUNDLE_DOC_TYPES.Actor.icon, deployable: true },
	{ key: "item",    icon: BUNDLE_DOC_TYPES.Item.icon },
	{ key: "arcanum", icon: ARCANUM_KIND.icon },
	{ key: "journal", icon: BUNDLE_DOC_TYPES.JournalEntry.icon },
	{ key: "scene",   icon: BUNDLE_DOC_TYPES.Scene.icon },
	{ key: "table",   icon: BUNDLE_DOC_TYPES.RollTable.icon },
	{ key: "macro",   icon: BUNDLE_DOC_TYPES.Macro.icon },
	{ key: "unknown", icon: UNKNOWN_KIND.icon },
]);

/**
 * Every kind a bundle takes, glyph and plural name, for the empty pane's "drop any of these" row.
 *
 * `unknown` is left off: it is how a row this build cannot name is COUNTED, not something a GM can
 * drag in. Held like `bundleKinds`, because it is constant and the sheet repaints often.
 */
const acceptedKinds = localizedOnce(() => BUNDLE_TALLY_KINDS
	.filter(kind => kind.key !== "unknown")
	.map(kind => ({ key: kind.key, icon: kind.icon, label: localize(`stonetop.gmToolkit.encounters.tally.other.${kind.key}`) })));

/**
 * Which tally a row falls under, from its stored `type` alone. Arcana are settled on top of this
 * by `resolveBundleEntry`, which is the only place that has the document to ask.
 */
const TALLY_BY_DOC_TYPE = Object.freeze({
	Actor:            "actor",
	Item:             "item",
	JournalEntry:     "journal",
	JournalEntryPage: "journal",
	Scene:            "scene",
	RollTable:        "table",
	Macro:            "macro",
});

/**
 * ONE ENCOUNTER'S CONTENTS, GATHERED BY KIND: `{key, icon, count, label, tip, entries}` in the
 * order above, with every kind the encounter does not hold left OUT of the array entirely.
 *
 * ONE GROUPING, READ TWICE. The badges on the shut head and the cards in the open body are the
 * same fact at two sizes -- "what is in this, by kind" -- so they are one array and not two
 * passes that can disagree about what an arcanum is. The head iterates it for `{count, icon,
 * tip}`; the body iterates it for `{label, count, icon, entries}`.
 *
 * Empty kinds are dropped rather than drawn empty. Eight greyed chips (or eight empty cards) is a
 * column of furniture a GM reads past to find the two that are not, and the shut row has one line
 * in which to say what this encounter is.
 *
 * THE ORDER WITHIN A GROUP IS THE STORED ORDER, which is what keeps every reorder honest: the
 * array on the actor is still one flat list, this is a stable partition of it, and so "the row
 * above this one in its card" is always also "the row before it among its kind in storage".
 * `nudgeWithinGroup` is the other half of that, and says the rest.
 *
 * Localized at the call rather than held like `bundleKinds`: this runs once per CARD, not once
 * per row, and only for the two or three kinds a card actually holds.
 *
 * THE NOUNS ARE THE ENCOUNTERS BLOCK'S, on both tabs, and deliberately not `cfg.i18n`: "three
 * monsters, a map" is a fact about what was gathered and not about which tab gathered it, and
 * a second copy of these sixteen strings is sixteen chances for one tab to call a JournalEntry
 * a page and the other a journal.
 */
export function groupBundleEntries(entries = []) {
	const byKind = new Map();
	for (const entry of entries) {
		const key = entry?.tally || "unknown";
		if (!byKind.has(key)) byKind.set(key, []);
		byKind.get(key).push(entry);
	}
	const groups = [];
	for (const kind of BUNDLE_TALLY_KINDS) {
		const rows = byKind.get(kind.key);
		if (!rows?.length) continue;
		// The tally's OWN nouns, not `kind` -- that one is the capitalised label a row used to
		// print beside its name, and "1 Actor" beside "3 monsters and NPCs" reads as two lists.
		const label = localize(`stonetop.gmToolkit.encounters.tally.${rows.length === 1 ? "one" : "other"}.${kind.key}`);
		groups.push({
			key:     kind.key,
			icon:    kind.icon,
			count:   rows.length,
			// Whether "put these on the map" belongs on this card's heading. Read off the kind's
			// own row rather than named here, so this stays kind-agnostic and the next per-kind
			// affordance is a field on the table instead of a second `key === ...` in the grouper.
			// `deploy` still filters on `"Actor"` itself rather than trusting a flag --
			// this decides where the BUTTON is drawn, not what it acts on.
			canDeploy: !!kind.deployable,
			label,
			// The CARD's heading is always the plural, whatever it holds: it names a group and the
			// count is printed at the far end of the same strip, so "MAP 1" would be the singular
			// arguing with the number beside it. `label` stays count-aware for the badge tooltip,
			// where it is the whole of the sentence ("1 map").
			title:   localize(`stonetop.gmToolkit.encounters.tally.other.${kind.key}`),
			tip:     format("stonetop.gmToolkit.encounters.tallyTip", { count: rows.length, label }),
			entries: rows,
		});
	}
	return groups;
}

/**
 * Where a row goes when it is nudged one place inside its OWN card, expressed as the flat array
 * the actor stores. Returns null for a no-op, like every other reorder primitive here.
 *
 * WHY THIS IS NOT `moveWithin`. The body draws one card per kind, so an index in the stored array
 * is no longer a place on screen -- the same break `nudge` had to reason about when the
 * Completed fold split one array into two lanes. alt+Down on a monster whose next STORED row is a
 * map would swap two rows in two different cards and move nothing a GM can see, which reads
 * exactly like a key that did nothing.
 *
 * `groupIds` is the ids of the card the row is actually in, IN THE ORDER IT IS DRAWN, read off
 * the DOM by the caller. Reading it there rather than re-deriving the kinds is what keeps this
 * pure and keeps arcana right: the render already decided which card each row is in, having had
 * the resolved document to ask, and this cannot then disagree with it.
 *
 * TAKEN OUT FIRST, then aimed, for the reason `moveEntry` spells out: "after the neighbour" is
 * one index further along once the row has been removed, and which of the two is right otherwise
 * depends on which way the row travelled. A last-in-its-card row moving down aims at nothing and
 * lands at the end of the whole array, which is also the end of its own kind.
 */
export function nudgeWithinGroup(rows, groupIds, entryId, delta) {
	const at = groupIds.indexOf(entryId);
	const to = at + delta;
	if (at < 0 || to < 0 || to >= groupIds.length) return null;   // already at the end of its card
	const from = rows.findIndex(r => r.id === entryId);
	if (from < 0) return null;
	const without = rows.filter((_, i) => i !== from);
	const beforeId = delta < 0 ? groupIds[to] : (groupIds[to + 1] ?? null);
	const next = [...without];
	next.splice(insertionIndexIn(without, beforeId, without.length), 0, rows[from]);
	return next.every((x, i) => x === rows[i]) ? null : next;
}

/**
 * One collected row, in the shape the schema and the sheet agree on.
 *
 * `keepId: false` mints a new id, which is what the collect path wants; every other path keeps
 * the one already there. Same shape and same reasoning as `normalizeWonder`.
 */
export function normalizeEntry(e = {}, { keepId = true } = {}) {
	return {
		id:   (keepId && e?.id) ? e.id : foundry.utils.randomID(),
		uuid: typeof e?.uuid === "string" ? e.uuid : "",
		type: typeof e?.type === "string" ? e.type : "",
		name: typeof e?.name === "string" ? e.name : "",
		note: typeof e?.note === "string" ? e.note : "",
	};
}

// The collected-row edits, as pure rows -> rows (or null for no write), so the toolkit's own cards
// (GmBundleTab#addEntry and its siblings) and the trip's card written from Plan an Expedition
// (dialogs/expedition-card.js) apply one rule for "where it goes" and "what is a no-op".

/** `rows` with a document collected before `beforeEntryId`, or at the end. */
export function entriesWith(rows, entry, beforeEntryId = null) {
	const entries = [...rows];
	entries.splice(insertionIndexIn(entries, beforeEntryId, entries.length), 0, normalizeEntry(entry, { keepId: false }));
	return entries;
}

/** `rows` with one row's GM note set, or null when there is no such row or the note is unchanged. */
export function entriesWithNote(rows, entryId, note) {
	const n = rows.findIndex(x => x.id === entryId);
	if (n < 0 || rows[n].note === note) return null;
	const entries = [...rows];
	entries[n] = { ...entries[n], note };
	return entries;
}

/** `rows` without one row, or null when it is not there. */
export function entriesWithout(rows, entryId) {
	const entries = rows.filter(x => x.id !== entryId);
	return entries.length === rows.length ? null : entries;
}

/**
 * One encounter, ditto, entries and all.
 *
 * No `keepId` of its own, unlike `normalizeEntry`: an encounter is only ever normalized on the
 * way OUT of storage or with an id already minted for it, so there is no caller that wants a
 * fresh one. Only the collect path mints, and it calls `normalizeEntry` directly.
 */
export function normalizeBundle(enc = {}) {
	return {
		id:      enc?.id || foundry.utils.randomID(),
		name:    typeof enc?.name === "string" ? enc.name : "",
		notes:   typeof enc?.notes === "string" ? enc.notes : "",
		used:    !!enc?.used,
		entries: Array.isArray(enc?.entries) ? enc.entries.map(e => normalizeEntry(e)) : [],
	};
}

/**
 * One prepped expedition (the Expeditions tab, gm-expeditions-tab.js), in the shape the schema and
 * the sheet agree on: `normalizeBundle` and then the one field it does not know about, so a field
 * added to the card reaches both tabs. Here and not in the tab's file because the expedition window
 * writes these cards too (dialogs/expedition-card.js), and the tab's file imports that window.
 *
 * NORMALIZING IS NOT OPTIONAL HERE. Foundry diffs an ArrayField by REPLACEMENT, so every write is
 * the whole list — a normalizer that dropped `tripId` would unbind every OTHER card on the tab the
 * moment any one of them was renamed.
 */
export function normalizeExpedition(row = {}) {
	return {
		...normalizeBundle(row),
		tripId: typeof row?.tripId === "string" ? row.tripId : "",
	};
}

/** Where the expedition cards are stored on the toolkit actor, and their strings. */
export const EXPEDITION_CARDS = Object.freeze({ path: "system.expeditions", i18n: "stonetop.gmToolkit.expeditions" });

// The two reorder primitives now live in utils/list-reorder.js, so the relationship map's board
// strip aims its drops with the same pair rather than a third copy of the splice. Re-exported
// here because this is where the toolkit and its tests have always imported them from.
export { moveWithin, insertionIndexIn };

/**
 * Does the page hold a non-empty text selection that starts or ends inside `el`?
 *
 * For the click-anywhere-on-the-head disclosure: a click that finishes a drag-select is still a
 * `click`, and opening the card under it would throw the selection's context away. Reads the
 * document's own selection, so it is false wherever there is no DOM (and in the unit tests' fakes,
 * which have none).
 */
export function selectionWithin(el) {
	const sel = globalThis.document?.getSelection?.();
	if (!sel || sel.isCollapsed || !String(sel).trim()) return false;
	return !!(el?.contains?.(sel.anchorNode) || el?.contains?.(sel.focusNode));
}

/**
 * Is this picture a stand-in rather than art somebody chose?
 *
 * A row's thumbnail is there to say WHICH monster or WHICH map at a glance, and a stock glyph says
 * nothing of the kind: a column of six identical mystery-men is worse than six kind glyphs, because
 * it looks like information and is not. So every placeholder this world can hand us answers "no
 * art", and the row falls back to its kind-glyph medallion:
 *
 *  - anything in core's `icons/svg/` folder, which is Foundry's generic glyph set (mystery-man,
 *    item-bag, the d20 a new table wears, the dice-target a new macro wears) and never anybody's
 *    portrait;
 *  - the document class's own `DEFAULT_ICON`, read at call time so a core version that moves it is
 *    followed (core's `DEFAULT_TOKEN`, the mystery-man, is in `icons/svg/` and so caught above);
 *  - this system's stand-ins: the people silhouette an art-less NPC is stamped with (`isDefaultImg`
 *    knows it, see utils/person-portrait.js) and the creature-type mark a seeded bestiary monster
 *    wears until book art is imported (`isBestiaryPlaceholderImg`). Both are marks for a KIND of
 *    thing, which is exactly what the medallion already says.
 *
 * Exported for its test: the list is the whole of the logic, and a placeholder that slips through
 * is a regression nobody would see until a world full of seeded monsters opened the tab.
 */
export function isPlaceholderArt(src, documentName = "") {
	const bare = typeof src === "string" ? src.trim().replace(/^\//, "") : "";
	if (!bare) return true;
	if (bare.startsWith("icons/svg/")) return true;
	const classDefault = globalThis.CONFIG?.[documentName]?.documentClass?.DEFAULT_ICON;
	if (classDefault && bare === String(classDefault).replace(/^\//, "")) return true;
	return isDefaultImg(bare) || isBestiaryPlaceholderImg(bare);
}

/**
 * The picture a gathered row wears beside its name, or "" when it should wear its kind's glyph.
 *
 * A Scene's is its `thumb`, the small render core keeps for the navigation bar, and never its
 * `background.src`: that is the whole battle map, megabytes of it, and this is a 28px square. Every
 * other kind collected here that has a picture keeps it in `img`. Journals and their pages have
 * neither and fall through to "".
 *
 * Reads only fields a pack INDEX entry carries as well as a full document does (`img` is in every
 * index; `thumb` is in the Scene index), so a pack row on the sync path costs no pack load here
 * either. See `resolveBundleEntry`.
 */
export function bundleEntryImage(doc, documentName = "") {
	if (!doc) return "";
	const src = documentName === "Scene" ? doc.thumb : doc.img;
	return isPlaceholderArt(src, documentName) ? "" : String(src).trim();
}

/**
 * One stored entry, in the shape the row renders from.
 *
 * NEVER DROPS A SLOT — the rule `resolvePersonRow` states on the steading. Every control on a row
 * is addressed by an id read off the rendered node, so a list that silently skipped its missing
 * rows would leave those controls acting on the wrong one.
 *
 * A missing target keeps its CACHED name and stops being draggable, which is the whole reason the
 * name and the type are stored at all: a uuid on its own resolves to nothing and says nothing.
 *
 * `fromUuidSync` FIRST, and `{ strict: false }` on that call is NOT optional. With the default it
 * THROWS for a compendium JournalEntryPage uuid — an embedded document inside a pack, which is
 * exactly what a page dragged out of the shipped journal pack is — and takes the whole render
 * with it. With the flag, that one case answers null and falls through to the async path, while
 * every other kind (any world document; a pack Actor, Item, Scene, RollTable or Macro, whose
 * INDEX entry already carries the name) answers with no await at all. This sheet re-renders on
 * every threat, hazard and site write anywhere in the world, so "no pack load per row per render"
 * is the difference between a tab and a stutter.
 */
export async function resolveBundleEntry(entry) {
	const kinds = bundleKinds();
	const kind = kinds[entry?.type] ?? kinds._unknown;
	const base = {
		id: entry?.id ?? "",
		uuid: entry?.uuid ?? "",
		type: entry?.type ?? "",
		note: entry?.note ?? "",
		name: entry?.name ?? "",
		icon: kind.icon,
		typeLabel: kind.typeLabel,
		// Which badge on the shut card this row is counted under. Settled here and not in the
		// context builder, because the ARCANUM case needs the resolved document and this is the
		// one place that has it — see BUNDLE_TALLY_KINDS.
		tally: TALLY_BY_DOC_TYPE[entry?.type] ?? "unknown",
		// The thumbnail. Empty until the document is in hand: an unresolved row wears the
		// broken-link medallion instead, and the stored row never carries a picture of its own
		// (see `normalizeEntry` -- a cached path would go stale the moment the art changed).
		img: "",
		unresolved: true,
		inPack: false,
	};
	if (!base.uuid) return base;

	let doc = null;
	try {
		doc = globalThis.fromUuidSync?.(base.uuid, { strict: false }) ?? null;
	} catch (_) {
		doc = null;
	}
	if (!doc) doc = await fromUuid(base.uuid).catch(() => null);
	if (!doc) return base;

	// The LIVE name wins whenever there is one, so a renamed monster reads as renamed here. The
	// stored one is a fallback, never a second source of truth.
	//
	// An arcanum can only be told from a sword now that the document is in hand: both arrive as
	// `type: "Item"`. `isArcanumData` reads `type` + `system.moveType`, which a pack INDEX entry
	// carries as happily as a full document does (stonetop.js puts `system.moveType` in
	// CONFIG.Item.compendiumIndexFields), so this costs no pack load on the sync path. A pack
	// whose index somehow lacks it simply counts as an Item, which is what it was before.
	//
	// THE ROW IN THE BODY TURNS WITH IT. A card whose head counts an arcanum over a list calling
	// the same line an Item is a card that disagrees with itself.
	const arcanum = isArcanumData(doc);
	const shown = arcanum ? kinds._arcanum : kind;
	return {
		...base,
		name: doc.name || base.name,
		icon: shown.icon,
		typeLabel: shown.typeLabel,
		tally: arcanum ? "arcanum" : base.tally,
		img: bundleEntryImage(doc, base.type),
		unresolved: false,
		inPack: !!doc.pack,
	};
}

/**
 * A dropped payload as a row to gather: `{ entry }`, `{ refusal }` (the i18n key under the tab's
 * block that says why not), or null for a kind no bundle collects. Shared by the toolkit's tabs
 * and Plan an Expedition's "Who & what they'll meet" (dialogs/expedition-plan-steps.js), so both
 * gather a dropped document the same way.
 *
 * Resolved through `fromUuid` rather than `fromUuidSync`, and here that IS unconditional: this
 * runs once per DROP, not once per render, and a name read off the real document beats one read
 * off an index that may not have loaded. A pack we cannot load still gets a row rather than a
 * silent refusal: the uuid and the type are enough to draw one, and to resolve it later.
 */
export async function bundleEntryFromDrop(data, { unnamed = "" } = {}) {
	if (!BUNDLE_DOC_TYPES[data?.type]) return null;
	const uuid = String(data?.uuid ?? "").trim();
	// Reachable, not defensive: `utils/treasure-drops.js` emits `{type: "Item", data: {…}}` with the
	// item's data embedded and no uuid at all, and there is nothing stable in that to point at.
	if (!uuid) return { refusal: "noUuid" };
	const doc = await fromUuid(uuid).catch(() => null);
	return {
		entry: {
			uuid,
			type: data.type,
			name: doc?.name || String(data?.name ?? "").trim() || unnamed,
			note: "",
		},
	};
}

/**
 * Open what a gathered row points at. False when it is no longer in the world, for the caller to
 * say so in its own words.
 *
 * Per type, off the ONE table that already says what a bundle collects: a kind added there becomes
 * droppable, iconed, labelled AND openable in one edit. A page opens its PARENT at that page, a
 * world Scene is viewed rather than configured, and a type with no `open` (or one whose `open`
 * declines, a Scene inside a pack) falls through to its sheet.
 */
export async function openBundleDoc(uuid) {
	if (!uuid) return false;
	const doc = await fromUuid(uuid).catch(() => null);
	if (!doc) return false;
	const opened = BUNDLE_DOC_TYPES[doc.documentName]?.open?.(doc);
	if (opened == null) doc.sheet?.render(true);
	return true;
}

/**
 * ONE gathered-bundle tab, bound to the sheet it draws on and to the config that says which tab
 * it is.
 *
 * @param {object} sheet   The sheet instance. HELD rather than copied from, because the actor it
 *   points at is the live document and every read has to see the latest one — the same contract
 *   ActorListStore keeps, and for the same reason.
 * @param {object} cfg
 * @param {string} cfg.path        Where the list lives, e.g. `"system.encounters"`.
 * @param {string} cfg.section     The edit-pencil section key. The template reads
 *   `stonetop.edit.<section>` and the sheet's `isSectionEditable` is keyed by the same string; a
 *   typo in either half gives a section that can never be unlocked, with nothing logged.
 * @param {string} cfg.contextKey  Where the two lists are published under `context.stonetop`.
 * @param {string} cfg.panel       The tab panel's selector, e.g. `".tab.encounters"`. THE SCOPE
 *   OF EVERY LISTENER — see `owns` — and the element the drop zone binds onto.
 * @param {string} cfg.i18n        The language-file block naming this tab, e.g.
 *   `"stonetop.gmToolkit.encounters"`. Every string this object shows a GM hangs off it.
 * @param {string} cfg.dragType    The custom drag type for reordering a card among its siblings.
 * @param {(row: object) => object} [cfg.normalize]  One card, in the shape the schema and the
 *   sheet agree on. Defaults to `normalizeBundle`; a tab whose card carries a field of its own
 *   (the Expeditions tab's `tripId`) passes a normalizer that keeps it.
 * @param {Array<{selector: string, run: (tab: GmBundleTab, id: string) => any}>} [cfg.actions]
 *   Extra buttons this tab's card carries, dispatched from the one delegated click handler. Read
 *   AFTER the shared controls, so a tab cannot accidentally shadow the trash.
 * @param {(tab: GmBundleTab) => any} [cfg.onAdd]  What the bar's add button does in place of adding
 *   a card named `newName` (the Expeditions tab adds one and opens Plan an Expedition on it). A card
 *   made by a drop on empty space does not go through it.
 * @param {(tab: GmBundleTab, id: string, key: string, value: any) => any} [cfg.onFieldSaved]  Called
 *   after a card field typed on the sheet is saved (the name), for a tab whose card is mirrored
 *   somewhere else (the Expeditions tab renames the bound trip).
 */
export class GmBundleTab {
	constructor(sheet, cfg) {
		this.sheet = sheet;
		this.cfg = cfg;

		// This tab's list, and the whole protocol for writing to it: the queue that makes each
		// mutation read what the last one left, the whole-array update, and the swallow at the
		// tail that keeps one failed write from wedging every write behind it. Shared with the
		// "I wonder..." tab, which keeps its own list the same way — see actor-list-store.js.
		//
		// NONE OF THIS OBJECT'S STATE IS ON THE SHEET, which is the other half of what makes two
		// of these safe on one sheet: there is no member name here to collide with AppV1's own,
		// or with the other tab's.
		this.store = new ActorListStore(sheet, {
			path: cfg.path,
			normalize: cfg.normalize ?? normalizeBundle,
			writeFailedKey: `${cfg.i18n}.writeFailed`,
		});

		// Which cards are expanded. Reading state, in memory only, like `_cardCollapse` on the
		// prep tabs next door.
		//
		// Deliberately NOT the shared `section-collapse` machinery: `_wireSectionCollapse` binds a
		// CAPTURE-phase click on `.stonetop-section-collapse` and folds by walking
		// HEADING_SELECTOR siblings, so a per-row caret wearing that class would be swallowed
		// before this file saw it and would fold the wrong run of nodes.
		this.openIds = new Set();

		// What a drag that started in this pane carries ("card" | "entry"), for the drop-target cue;
		// null when none is under way. See `noteDragSource`.
		this.dragFrom = null;

		// Each card's enriched notes, keyed by id, against the prose they were built from. Read
		// and pruned by `addContext`; see `notesFor` for why.
		this.notesCache = new Map();

		// Which control claims the caret after the next paint, and whether to select what is in
		// it.
		//
		// A new card is named "New encounter" and the GM's next act is always to type over that,
		// so the add path hands the caret on with the text selected. A REORDER hands it on
		// without selecting: the GM is holding a row and moving it, and alt+ArrowDown three times
		// has to reach the row three times rather than falling to `<body>` after the first.
		//
		// `entryId` addresses a collected row's open button; without one the card's own name box
		// takes it. Two controls rather than one because both reorder paths re-render, and both
		// therefore replace the node the GM was holding.
		//
		// It travels as a stash rather than as a `focus()` call for the reason `_onWonderAdd`
		// gives: the render is kicked off from inside `Document.update`, so by the time the
		// write's await returns the node we would have focused has already been replaced.
		this.focusWant = null;
	}

	/** One of this tab's own strings. */
	t(key) {
		return localize(`${this.cfg.i18n}.${key}`);
	}

	/** One of this tab's own strings, with values in it. */
	f(key, data) {
		return format(`${this.cfg.i18n}.${key}`, data);
	}

	/**
	 * Is this element inside THIS tab's panel?
	 *
	 * The gate on every delegated handler here, and the reason two of these objects can be bound
	 * to one sheet root at once. Both tabs print the same card markup with the same class names,
	 * so without it a click on an expedition card reaches the encounters engine too — which then
	 * looks up an id its own list does not hold. Most of those lookups answer null and do nothing,
	 * which is the worst of the failure modes available: silent, intermittent, and dependent on
	 * which tab happens to be open.
	 *
	 * A missing panel answers FALSE rather than true. The alternative — "no panel, so everything
	 * is mine" — is exactly the state a sheet is in while the other tab is the one on screen.
	 */
	owns(el) {
		return !!el?.closest?.(this.cfg.panel);
	}


	/* ── reading ─────────────────────────────────────────────────────────────── */

	/** Every encounter, normalized. Read fresh on each call — this is the live document. */
	list() {
		return this.store.list();
	}

	/** One encounter by id, or null. */
	card(id) {
		return this.store.get(id);
	}

	/**
	 * Is this tab's pencil on? The one gate on the two destructive buttons.
	 *
	 * A method rather than a read of `stonetop.edit`, because the click handlers run against
	 * the sheet and not against a render's context.
	 */
	editing() {
		return this.sheet.isSectionEditable(this.cfg.section);
	}

	/* ── writing ─────────────────────────────────────────────────────────────── */

	/** Apply `transform` to the list and save the result. See ActorListStore#mutate. */
	mutate(transform, options) {
		return this.store.mutate(transform, options);
	}

	/**
	 * Add an encounter, optionally holding what was just dropped on it.
	 *
	 * The id is minted HERE rather than by the schema, so the caret can be claimed for it
	 * before the write goes out — see `focusWant`.
	 *
	 * `fields` are any of the tab's own card fields to make it with (the Expeditions tab's `tripId`),
	 * so a card is bound in the same write that makes it.
	 *
	 * @returns {Promise<string|null>} the new encounter's id, or null when the write was refused (the
	 *          store has already said so), so a caller does not go on to use a card that is not there.
	 */
	async add(name, { entries = [], fields = {} } = {}) {
		const id = foundry.utils.randomID();
		this.openIds.add(id);
		this.focusWant = { id, select: true };
		const saved = await this.mutate(list => [
			...list,
			// The STORE's normalizer, not the module-level one: `cfg.normalize` is how a tab
			// whose card carries a field of its own (the Expeditions tab's `tripId`) states its
			// default, and reaching past it would mint every new card without that field.
			this.store.normalize({ ...fields, id, name: String(name ?? "").trim(), entries }),
		]);
		if (saved !== false) return id;
		this.openIds.delete(id);
		if (this.focusWant?.id === id) this.focusWant = null;
		return null;
	}

	/**
	 * A new encounter named after the document just dropped on empty space, holding it.
	 *
	 * ONE write, not add-then-add: two would leave a nameless empty encounter on screen if the
	 * second failed, and would re-render the tab twice for one gesture.
	 */
	createFrom(entry) {
		return this.add(entry.name, { entries: [entry] });
	}

	/** Set one field of one encounter. No write at all when the value is unchanged. */
	setField(id, key, value, options) {
		return this.store.setField(id, key, value, options);
	}

	/**
	 * File an encounter into the Completed fold, or lift it back onto the live list.
	 *
	 * RENDERS, and here that is the whole point rather than a cost: the card moves from one
	 * list to the other, which is a thing only a repaint can do.
	 *
	 * COMPLETING ALSO SHUTS THE CARD. What a GM has just finished running is the one thing on
	 * the tab they no longer need open, and leaving eight expanded cards standing in the fold
	 * makes a section that is meant to be a quiet record into the longest thing on the page.
	 * Lifting one back does NOT re-open it, deliberately: the GM asked for it back on the
	 * list, not for its twelve collected rows in their face — and the caret is one click.
	 */
	setUsed(id, used) {
		if (used) this.openIds.delete(id);
		return this.setField(id, "used", !!used, { render: true });
	}

	/** Drop an encounter, and everything gathered into it, for good. */
	removeCard(id) {
		return this.store.remove(id);
	}

	/**
	 * Move an encounter to sit before `overId`, or last when the drop named no neighbour.
	 *
	 * Last is what a drop on empty tab space can unambiguously mean, and it is the only place
	 * a neighbourless drop CAN mean something: there is no "before nothing".
	 *
	 * A DROP THAT CROSSES BETWEEN THE TWO LISTS COMPLETES OR REOPENS THE ENCOUNTER, which is
	 * the only reading a GM can have meant: they took a card out of the Completed fold and put
	 * it down among the ones still to come. Without it the array moved and the card did not —
	 * it re-rendered back into the fold it was dragged out of, and the gesture looked broken
	 * with nothing logged. A crossing INTO the fold shuts the card too, for the reason
	 * `setUsed` spells out -- the tick and the drag file an encounter away the same.
	 *
	 * Which list the drop landed in is read off the NEIGHBOUR'S OWN `used` flag rather than
	 * off the DOM, because that flag is exactly what the context split the two lists by
	 * (`addContext`): the two can never disagree, and there is nothing to keep in
	 * step. A drop that named no neighbour leaves the flag alone — empty tab space belongs to
	 * neither list, so it can only mean "last where you already are".
	 */
	reorder(dragId, overId) {
		return this.mutate(list => {
			const from = list.findIndex(e => e.id === dragId);
			if (from < 0 || dragId === overId) return null;
			const over = overId ? list.find(e => e.id === overId) : null;
			const used = over ? !!over.used : !!list[from].used;
			// Through the SAME primitive the keyboard path uses, including its no-op contract:
			// this used to re-implement the splice and the identity test inline, so a fix to
			// `moveWithin` reached the nudge and not the drag. The destination is computed against
			// a list the row has already been taken OUT of, for the reason spelt out on
			// `moveEntry`, and `moveWithin` then does the removal itself from the original index.
			const without = list.filter((_, i) => i !== from);
			const moved = moveWithin(list, from, insertionIndexIn(without, overId, without.length));
			// The order can be a no-op while the crossing is not: a card dragged out of the fold
			// onto the row directly below its own array slot lands back on the same index and
			// still has to change lists. So the flag is checked separately, and BOTH being
			// unchanged is what keeps a pointless write off the wire.
			const crosses = used !== !!list[from].used;
			if (!moved && !crosses) return null;
			const next = moved ?? [...list];
			if (crosses) {
				const at = next.findIndex(e => e.id === dragId);
				next[at] = { ...next[at], used };
				// Completing SHUTS the card, whichever gesture completed it. The rule and the
				// reasoning are `setUsed`'s; the tick goes through it and this does not
				// (one write moves the card and flips the flag together), so the one line it owns
				// is repeated rather than skipped -- a card dragged into the fold used to land
				// there fully expanded while the identical card ticked into it landed shut.
				if (used) this.openIds.delete(dragId);
			}
			return next;
		});
	}

	/**
	 * Nudge an encounter one place up or down. The keyboard path; same primitive.
	 *
	 * WITHIN ITS OWN LIST, which is why this is not simply `from + delta` any more. The two
	 * lists are one flat array with the completed ones interleaved wherever they happen to
	 * sit, so a step over a neighbour from the OTHER list moved the card in storage and
	 * nowhere on screen: the GM pressed alt+Down, the sheet repainted, and nothing had
	 * changed. The neighbour is found among the rows sharing this one's `used` flag — the same
	 * flag the context splits the lists by — and the flat index to land on is read back off
	 * it.
	 *
	 * Crossing lists is deliberately NOT a thing the keyboard can do. alt+Arrow is a reorder;
	 * completing an encounter is the tick, which is one keystroke away and says what it does.
	 *
	 * The caret is handed on because this RENDERS: every name box is re-emitted, so the input
	 * the GM is holding is replaced and focus falls to `<body>`. Without the stash, moving an
	 * encounter three places cost three manual re-focuses and the second keypress went to the
	 * document instead of the row.
	 */
	nudge(id, delta) {
		this.focusWant = { id };
		return this.mutate(list => {
			const from = list.findIndex(e => e.id === id);
			if (from < 0) return null;
			const group = list.filter(e => !!e.used === !!list[from].used);
			const neighbour = group[group.findIndex(e => e.id === id) + delta];
			if (!neighbour) return null;                          // already at that list's end
			// Against the list this row has already been taken OUT of, for the reason
			// `moveEntry` spells out: "after the neighbour" is one index further along once the
			// row itself is gone, and which of the two is right depends on the direction.
			const without = list.filter((_, i) => i !== from);
			const n = without.findIndex(e => e.id === neighbour.id);
			return moveWithin(list, from, delta < 0 ? n : n + 1);
		});
	}

	/**
	 * Rewrite ONE encounter's collected rows, whatever the edit is.
	 *
	 * Five callers used to hand-roll the same preamble and postamble -- find the encounter,
	 * clone the list, rebuild `next[i].entries` -- which meant any change to how an encounter's
	 * rows are written (an audit stamp, a `used` side effect, a different no-op rule) had to
	 * land in five places or in none. `fn` is handed the rows and returns the new ones, or null
	 * for a no-op, which is the same contract `mutate` itself keeps.
	 */
	mutateEntries(encId, fn, options) {
		return this.mutate(list => {
			const i = list.findIndex(e => e.id === encId);
			if (i < 0) return null;
			const entries = fn(list[i].entries);
			if (!entries) return null;
			const next = [...list];
			next[i] = { ...next[i], entries };
			return next;
		}, options);
	}

	/** Collect a document into an encounter, before `beforeEntryId` or at the end. */
	addEntry(encId, entry, beforeEntryId = null) {
		return this.mutateEntries(encId, rows => entriesWith(rows, entry, beforeEntryId));
	}

	/**
	 * Move a collected row: within its own encounter, or into another one.
	 *
	 * Both in one transform because they are one gesture — the GM drags a row and lets go
	 * somewhere — and splitting them would mean the destination was decided by which handler
	 * happened to claim the drop.
	 */
	moveEntry(fromEncId, entryId, toEncId, beforeEntryId = null) {
		return this.mutate(list => {
			const from = list.findIndex(e => e.id === fromEncId);
			const to   = list.findIndex(e => e.id === toEncId);
			if (from < 0 || to < 0) return null;
			const i = list[from].entries.findIndex(x => x.id === entryId);
			if (i < 0 || entryId === beforeEntryId) return null;   // dropped on itself

			const next  = [...list];
			const moved = next[from].entries[i];
			// TAKEN OUT FIRST, always, even when it is going back into the same list.
			// Computing the destination against an array that still holds the row is the
			// off-by-one every hand-written reorder has: "before the third row" is index 2
			// before the removal and index 3 after it, and which one is right depends on which
			// way the row travelled.
			next[from] = { ...next[from], entries: next[from].entries.filter((_, n) => n !== i) };
			const dest = next[to].entries;                          // the same array when from === to
			const entries = [...dest];
			entries.splice(insertionIndexIn(dest, beforeEntryId, dest.length), 0, moved);
			next[to] = { ...next[to], entries };
			// THE SAME NO-OP CONTRACT `reorder` and `moveWithin` keep, and "dropped on
			// itself" is not the whole of it: dropping a row on the one immediately BELOW it, or on
			// its own encounter's dropzone when it is already last, both put it back where it
			// started. Without this the gesture still wrote the whole array and re-rendered the
			// toolkit on every GM's client, for an order nobody changed.
			if (from === to && entries.every((x, n) => x === list[from].entries[n])) return null;
			return next;
		});
	}

	/**
	 * Nudge a collected row one place up or down inside its own KIND CARD.
	 *
	 * `groupIds` is that card's rows in drawn order, read off the DOM by the keydown handler.
	 * Without one this falls back to the whole encounter, which is the same thing on an
	 * encounter holding a single kind and is what every caller that is not the keyboard wants.
	 * `nudgeWithinGroup` says why the card and not the array is the thing being moved within.
	 *
	 * Hands the caret on for the reason `nudge` gives: this renders, so the open
	 * button the GM is holding is replaced and the next keypress would reach the document.
	 */
	nudgeEntry(encId, entryId, delta, groupIds = null) {
		this.focusWant = { id: encId, entryId };
		return this.mutateEntries(encId, rows =>
			nudgeWithinGroup(rows, groupIds?.length ? groupIds : rows.map(r => r.id), entryId, delta));
	}

	/** Write a collected row's GM note. No render — it saves on blur. */
	setEntryNote(encId, entryId, note) {
		return this.mutateEntries(encId, rows => entriesWithNote(rows, entryId, note), { render: false });
	}

	/** Take one collected row out. */
	removeEntry(encId, entryId) {
		return this.mutateEntries(encId, rows => entriesWithout(rows, entryId));
	}

	/* ── context ─────────────────────────────────────────────────────────────── */

	/**
	 * One encounter's notes, as the enriched HTML the body prints and the one flat line that
	 * rides on the shut row's head — held together against the prose both were built from.
	 *
	 * Enriching is a regex sweep plus content-link resolution, and this sheet re-renders on
	 * every prep write ANYWHERE in the world — a burst of ticks on another client used to
	 * re-enrich the whole list, repeatedly, for prose that was identical every time. The source
	 * string is the key, so an edit still rebuilds on the very next paint.
	 *
	 * THE PEEK IS CACHED WITH IT, not derived at the call: its input is exactly the string
	 * being held, so on a cache hit it can only come out the same, and flattening a long note
	 * is a dozen full-string passes to throw all but 240 characters away.
	 *
	 * Taken off the ENRICHED html rather than the stored source, so a link reads as the name
	 * it was written as: a note typed with an @UUID in it would otherwise put the raw macro
	 * text in the peek, mid-sentence, which is the one place there is no room for it.
	 */
	async notesFor(enc) {
		if (!enc.notes) return { html: "", peek: "" };
		const hit = this.notesCache.get(enc.id);
		if (hit?.src === enc.notes && hit.gen === _notesGeneration) return hit;
		const html = await enrichHTML(enc.notes, { secrets: true });
		const entry = { src: enc.notes, gen: _notesGeneration, html, peek: notePeek(html) };
		this.notesCache.set(enc.id, entry);
		return entry;
	}

	/**
	 * Publish the tab's context. Call from the host's getData.
	 *
	 * ASYNC, unlike the wonder tab's — see `resolveBundleEntry` for what it has to wait on
	 * and, more to the point, for what it manages not to.
	 */
	async addContext(context) {
		const list = this.list();
		// "Deploy and fight" rides beside Deploy on a tab that asks for it, for a GM, with the Fight
		// tab on (a world that switched it off has no Fight tab for the window to fill).
		const fightable = !!this.cfg.fight && !!game.user?.isGM && isFightTabEnabled();
		const cards = await Promise.all(list.map(async enc => {
			// Enriched for every encounter and not only the open ones, because the body is in
			// the DOM either way: expanding is a CSS class this file toggles in place, so that
			// it costs no render and cannot lose a caret (see `activateListeners`).
			const notes = await this.notesFor(enc);
			const entries = await Promise.all(enc.entries.map(resolveBundleEntry));
			return {
				...enc,
				open:        this.openIds.has(enc.id),
				// The flat count is still the number the DELETE confirmation quotes ("and the
				// 12 things gathered into it"), so it stays; `groups` is what both the head's
				// badges and the body's per-kind cards are drawn from.
				entryCount:  enc.entries.length,
				groups:      groupBundleEntries(entries).map(group => ({ ...group, canFight: fightable && group.canDeploy })),
				notesHtml:   notes.html,
				notesPeek:   notes.peek,
				entries,
			};
		}));
		// THE TAB'S TWO LISTS, split HERE and nowhere else. Both print the same card partial,
		// and that card decides which way its one two-state button reads off the very same
		// `used` flag — so the card can never disagree with the list it was printed into, and
		// no click handler has to ask the DOM which section it was pressed in.
		//
		// ONE PASS OVER THE STORED ORDER, so an encounter keeps its place in its own list
		// whichever list that is: the array is the order, the flag is the lane, and completing
		// one moves no other row.
		context.stonetop[this.cfg.contextKey] = {
			active:    cards.filter(enc => !enc.used),
			completed: cards.filter(enc => enc.used),
			// The row of glyphs on the empty state: what this pane will take. Drawn from the same
			// table the badges and the body's eyebrows are, so the promise the empty pane makes
			// cannot name a kind the drop filter refuses.
			accepts:   acceptedKinds(),
		};
		// Rows the list no longer holds, so a session of adding and removing cannot grow the
		// enrich cache without bound.
		const live = new Set(list.map(enc => enc.id));
		for (const id of this.notesCache.keys()) if (!live.has(id)) this.notesCache.delete(id);
		// MERGED, never assigned over: the prep mixin publishes `threats` and `sites` into
		// this same object, the wonder mixin publishes two more, and BOTH bundle tabs publish
		// through this very line — whichever ran last would drop the others' flags, which
		// renders those sections permanently read-only with nothing logged.
		context.stonetop.edit = {
			...(context.stonetop.edit ?? {}),
			[this.cfg.section]: this.sheet.isSectionEditable(this.cfg.section),
		};
	}

	/* ── drops ───────────────────────────────────────────────────────────────── */

	/**
	 * The stored row for a dropped payload, or null for a payload this tab does not collect.
	 *
	 * Resolved through `fromUuid` rather than `fromUuidSync`, and here that IS unconditional:
	 * this runs once per DROP, not once per render, and a name read off the real document
	 * beats one read off an index that may not have loaded. A pack we cannot load still gets a
	 * row rather than a silent refusal — the uuid and the type are enough to draw one, and
	 * enough to resolve it later once the pack is there.
	 */
	async entryFrom(data) {
		const read = await bundleEntryFromDrop(data, { unnamed: this.t("unnamedEntry") });
		if (read?.refusal) this.warn(read.refusal);
		return read?.entry ?? null;
	}

	/**
	 * Every drop that lands anywhere on the tab.
	 *
	 * ONE handler rather than three nested zones, because all four gestures arrive as the same
	 * event and the only thing telling them apart is the payload plus where it landed. Split
	 * across nested zones, "where it landed" becomes "which zone claimed it first", which is a
	 * fact about DOM nesting rather than about what the GM did.
	 *
	 * `preventDefault` has already run, synchronously, before the payload was read — inside
	 * `wireDocumentDropZone`. That order is load-bearing; the helper says why.
	 */
	async onDrop(data, target) {
		const overEncounter = target?.closest?.("[data-encounter-id]")?.dataset?.encounterId ?? null;
		const overEntry     = target?.closest?.("[data-entry-id]")?.dataset?.entryId ?? null;

		// An encounter dragged by its grip. The only gesture here whose subject is not a
		// document, and so the only one needing a drag type of our own.
		if (data.type === this.cfg.dragType) {
			return this.reorder(data.encounterId, overEncounter);
		}
		if (!BUNDLE_DOC_TYPES[data.type]) return;

		// One of OUR OWN rows, dragged from elsewhere on this tab. Core reads only `type` and
		// `uuid` off this payload, so the two extra keys ride along invisibly to every other
		// drop target in Foundry and mean "move me" here and nowhere else.
		if (data.stonetopEntryId) {
			// Dropped on empty tab space: it already lives here, so making a second encounter
			// out of it would be a copy nobody asked for.
			if (!overEncounter) return;
			// AIMED ONLY AMONG ITS OWN KIND. The body draws one card per kind, so a monster let
			// go over a row in the Maps card has no place there to land: honouring that row
			// would move it in storage and draw it somewhere else entirely, which is a gesture
			// that appears to have done nothing. Dropped anywhere but its own card it goes to
			// the END of its own, which is where the dropzone would have put it.
			const before = this.sameEntryKind(data, target) ? overEntry : null;
			return this.moveEntry(data.stonetopEncounterId, data.stonetopEntryId, overEncounter, before);
		}

		const entry = await this.entryFrom(data);
		if (!entry) return;
		// Same rule for something arriving from outside: it is aimed at a row only if that row
		// is in the card it is going to be drawn in.
		const before = this.sameEntryKind({ ...data, stonetopKind: TALLY_BY_DOC_TYPE[data.type] }, target)
			? overEntry : null;
		if (overEncounter) return this.addEntry(overEncounter, entry, before);
		return this.createFrom(entry);
	}

	/**
	 * Was this dropped over the kind card it belongs in?
	 *
	 * True when there is no card under the pointer at all (the dropzone, the body, another
	 * encounter's head), because "not over a row" is already handled by `overEntry` being
	 * null, and true when the payload does not say what kind it is -- a drag that predates
	 * this key, or one from a build that does not send it, should behave as it always did.
	 */
	sameEntryKind(data, target) {
		const over = target?.closest?.("[data-entry-kind]")?.dataset?.entryKind ?? "";
		return !over || !data?.stonetopKind || over === data.stonetopKind;
	}

	/**
	 * Two drags leave this tab, and one delegated listener claims both. Delegated because
	 * every node here is re-emitted on a re-render, and this sheet re-renders for reasons that
	 * have nothing to do with this tab.
	 *
	 * The entry handle emits CORE'S OWN payload, `{type, uuid}` — the same thing
	 * `Document#toDragData` puts on the wire from the sidebar — so the canvas places a token
	 * (importing a pack actor on the way), the hotbar makes a macro, the sidebar directories
	 * import a copy, and this system's own sheets route it exactly as they route a sidebar
	 * drag, with nothing here having to know about any of them. The two `stonetop*` keys ride
	 * ALONGSIDE rather than replacing anything: no core target reads an unknown key, and
	 * `onDrop` uses them to tell "this came from another encounter of mine, move it"
	 * from "this is new, collect it".
	 *
	 * That is one payload doing three jobs, which is why there is no separate grip on a
	 * collected row and only one custom drag type in this file.
	 *
	 * It CANNOT be async: a dragstart that awaits has already lost its `dataTransfer`, which
	 * is the other reason every value here is read off the element rather than resolved.
	 *
	 * The contract for the second branch is what the HANDLE is (draggable, carrying a uuid and
	 * a type), not which row kind it belongs to — the same shape `StonetopSteadingSheet` uses
	 * for its actor handles, and for the same reason its comment gives.
	 */
	wireDrag(root) {
		root.addEventListener("dragstart", ev => {
			if (!this.owns(ev.target)) return;
			const grip = ev.target.closest?.(".stonetop-gm-encounter-grip[draggable='true']");
			if (grip) {
				const encounterId = grip.closest("[data-encounter-id]")?.dataset?.encounterId;
				if (!encounterId) { ev.preventDefault(); return; }
				ev.stopPropagation();
				this.noteDragSource(grip, "card");
				ev.dataTransfer.setData("text/plain", JSON.stringify({ type: this.cfg.dragType, encounterId }));
				ev.dataTransfer.effectAllowed = "move";
				return;
			}

			const handle = ev.target.closest?.("[draggable='true'][data-uuid][data-doc-type]");
			if (!handle) return;
			const { uuid, docType } = handle.dataset;
			if (!uuid || !docType) { ev.preventDefault(); return; }
			ev.stopPropagation();
			this.noteDragSource(handle, "entry");
			ev.dataTransfer.setData("text/plain", JSON.stringify({
				type: docType,
				uuid,
				stonetopEncounterId: handle.closest("[data-encounter-id]")?.dataset?.encounterId ?? "",
				stonetopEntryId:     handle.closest("[data-entry-id]")?.dataset?.entryId ?? "",
				// Which KIND CARD it was drawn in. A third key riding alongside the two above,
				// invisible to every other drop target in Foundry, and read only by the branch
				// in `onDrop` that decides whether the row it was dropped on is a
				// place this row could actually go.
				stonetopKind:        handle.closest("[data-entry-kind]")?.dataset?.entryKind ?? "",
			}));
			ev.dataTransfer.effectAllowed = "copyMove";
		});
	}

	/* ── deploy ──────────────────────────────────────────────────────────────── */

	/**
	 * Put every Actor in this encounter on the map at once.
	 *
	 * Actors ONLY, and everything else is SKIPPED rather than refused: an encounter
	 * deliberately holds the scene, the roll table and the read-aloud page beside the
	 * monsters, and a Deploy that stopped at the first journal page would be a button a GM
	 * could never press.
	 *
	 * ANSWERS WITH WHAT IT DID, for "Deploy and fight" (gm-encounters-tab.js), which starts a fight
	 * with exactly the tokens this placed: `{placed: TokenDocument[], missed, imported, refused}`,
	 * where `refused` names the warning that stopped it before anything was placed.
	 */
	async deploy(id, { beforePlace = null } = {}) {
		const refuse = key => { this.warn(key); return { placed: [], missed: [], imported: 0, refused: key }; };
		const encounter = this.card(id);
		if (!encounter) return { placed: [], missed: [], imported: 0, refused: "missing" };
		if (!globalThis.canvas?.scene) return refuse("noScene");
		// Asked here as well as inside core's own path, which warns per call: one toast for a
		// deploy of eight, rather than eight identical ones.
		if (!game.user?.can?.("TOKEN_CREATE")) return refuse("noTokens");

		const wanted = encounter.entries.filter(e => e.type === "Actor");
		if (!wanted.length) return refuse("nothingToDeploy");

		const actors = [];
		const missed = [];
		let imported = 0;
		// ONE pass over the world's actors for the whole deploy. The lookup below used to scan
		// `game.actors` per entry, and this world seeds ~180 bestiary monsters, so an eight-
		// monster encounter walked ~1,400 actors reading a compendium source off each. Built
		// lazily, because an encounter of world actors never asks for it at all.
		const worldCopy = worldActorsBySource();
		// SEQUENTIAL, and here that is not incidental: each miss may IMPORT, and the next row has
		// to see what the last one imported or the same monster listed twice lands twice. The
		// waiting is `fromUuid` per row, which answers from the pack index without a load for
		// anything already resolved once.
		for (const entry of wanted) {
			const found = await resolveDeployableActor(entry.uuid, worldCopy);
			if (!found) { missed.push(entry.name); continue; }
			if (found.imported) imported += 1;
			actors.push(found.actor);
		}

		// `beforePlace` (Deploy & fight ending the running fight) runs only once there is something to
		// place: run before the checks above, a deploy that then placed nothing had already ended the
		// table's fight for nothing. Before the layout, which reads whether a fight is still going on.
		if (beforePlace && actors.length) await beforePlace();

		// The party on the left, what was deployed on the right (fight/deploy-layout.js). One at a
		// time, off-scene squares counted as missed (utils/token-drop.js#placeActors). Only a GM moves
		// the party: a player allowed to deploy still cannot move other players' tokens.
		const canvas = globalThis.canvas;
		const layout = deployLayout({ canvas, actors, moveParty: !!game.user?.isGM });
		const drop = await placeActors(canvas, actors, i => layout.points[i]);
		missed.push(...drop.missed);
		const placed = drop.dropped.length;
		const placedTokens = drop.dropped.map(d => d.token).filter(token => token?.documentName === "Token");
		// The party steps into line only once there is something to face; a deploy that placed nothing
		// leaves the map as it was.
		if (placed && layout.moves.length) {
			try { await displaceTokens(canvas.scene, layout.moves); } catch (err) { console.error("Stonetop | couldn't line the party up for a deploy", err); }
		}

		if (placed) {
			ui.notifications?.info?.(this.f("deployed", {
				count: placed, name: encounter.name || this.t("removeUnnamed"),
			}));
		}
		// Stated out loud rather than left as a side effect: importing writes new documents
		// into the world's Actors directory, and a GM should never find them there without
		// having been told.
		if (imported) {
			ui.notifications?.info?.(this.f("deployImported", { count: imported }));
		}
		// Through the system's ONE list-joiner, so this reads like every other "you got A, B & C"
		// toast rather than being the one place with a different conjunction.
		if (missed.length) this.warn("deploySkipped", { names: joinNames(missed) });
		return { placed: placedTokens, missed, imported, refused: null };
	}

	/* ── listeners ───────────────────────────────────────────────────────────── */

	/**
	 * Open or shut the card this caret belongs to, IN PLACE.
	 *
	 * Expanding is a CLASS TOGGLE, not a render. The body is in the DOM either way, so there is
	 * nothing to fetch and nothing to rebuild — and a render here would be one that could land
	 * while a note box two rows down had focus. One method because two gestures reach it: the
	 * caret itself, and a click anywhere else on the bare head.
	 */
	toggleCard(toggle) {
		const row = toggle.closest("[data-encounter-id]");
		const id = row?.dataset?.encounterId;
		if (!id) return;
		const collapsed = row.classList.toggle("is-collapsed");
		// Both, and by hand: nothing re-renders here, so the markup's own conditional never runs
		// again and a screen reader would keep reading the state it opened in.
		toggle.setAttribute("aria-expanded", String(!collapsed));
		toggle.setAttribute("aria-label", this.t(collapsed ? "expand" : "collapse"));
		if (collapsed) this.openIds.delete(id); else this.openIds.add(id);
	}

	/**
	 * The tab's interactions, delegated on the sheet root: the add bar, the per-row buttons,
	 * the two text fields, the keyboard reorder, and both halves of the drag.
	 *
	 * Delegated rather than bound per element because every one of these nodes is re-emitted
	 * whenever the tab re-renders, which a structural write does on purpose.
	 */
	activateListeners(root) {
		if (!root) return;

		// Before any of them: this render's name boxes are new nodes, and a caret handed on by
		// the last add is still only in memory.
		this.restoreFocus(root);

		root.addEventListener("click", async ev => {
			// THE ONE GATE. Both tabs print the same classes, so without this an expedition card
			// would be acted on by the encounters engine too. See `owns`.
			if (!this.owns(ev.target)) return;

			if (ev.target.closest(".stonetop-gm-encounter-add-btn")) {
				ev.preventDefault();
				return this.onAdd();
			}

			// The caret: a class toggle, never a render (see `toggleCard`).
			const toggle = ev.target.closest(".stonetop-gm-encounter-toggle");
			if (toggle) {
				ev.preventDefault();
				this.toggleCard(toggle);
				return;
			}

			const notes = ev.target.closest(".stonetop-gm-encounter-notes-edit");
			if (notes) {
				ev.preventDefault();
				const id = this.cardIdFrom(notes);
				const encounter = id ? this.card(id) : null;
				if (!encounter) return;
				// Rendered on save, unlike every other text write on this tab: what changed is
				// in a separate window, so there is no caret on the sheet for a repaint to take
				// away, and the read-only block behind the dialog would otherwise still show
				// the old prose.
				return openBundleNotesDialog(encounter, this.cfg.i18n, html => this.setField(id, "notes", html, { render: true }));
			}

			const deploy = ev.target.closest(".stonetop-gm-encounter-deploy");
			if (deploy) {
				ev.preventDefault();
				const id = this.cardIdFrom(deploy);
				if (id) await this.deploy(id);
				return;
			}

			const used = ev.target.closest(".stonetop-gm-encounter-used");
			if (used) {
				ev.preventDefault();
				const id = this.cardIdFrom(used);
				if (id) await this.setUsed(id, !this.card(id)?.used);
				return;
			}

			// The two destructive buttons, both behind the pencil. The template does not draw
			// them at all while it is off, so this is the second lock and not the first — but a
			// delegated handler outlives the markup it was written against (a re-render lands
			// new nodes under the same listener), and "the button isn't there" is a claim about
			// CSS that this file cannot check.
			const removeEntry = ev.target.closest(".stonetop-gm-encounter-entry-remove");
			if (removeEntry) {
				ev.preventDefault();
				if (!this.editing()) return;
				const encId = this.cardIdFrom(removeEntry);
				const entryId = this.entryIdFrom(removeEntry);
				if (encId && entryId) await this.removeEntry(encId, entryId);
				return;
			}

			const removeEncounter = ev.target.closest(".stonetop-gm-encounter-remove");
			if (removeEncounter) {
				ev.preventDefault();
				if (!this.editing()) return;
				const id = this.cardIdFrom(removeEncounter);
				if (id) await this.onRemove(id);
				return;
			}

			const open = ev.target.closest(".stonetop-gm-encounter-entry-open");
			if (open) {
				ev.preventDefault();
				await this.openEntry(open.dataset.uuid);
				return;
			}

			// WHATEVER ELSE THIS PARTICULAR TAB'S CARD CARRIES — the Expeditions tab's "Run
			// this one", and nothing on the Encounters tab. LAST, after every shared control:
			// a config that named a selector already claimed above would otherwise shadow it,
			// and the one worth not shadowing is the trash.
			for (const action of this.cfg.actions ?? []) {
				const hit = ev.target.closest(action.selector);
				if (!hit) continue;
				ev.preventDefault();
				const id = this.cardIdFrom(hit);
				if (id) await action.run(this, id);
				return;
			}

			// THE REST OF THE HEAD IS THE CARET TOO. A shut card is one row, and the row is what a
			// GM aims at: the note's first line, the badges, the air between them. Every control
			// on the head was claimed above, so what reaches here is the bare head, and the name
			// box and the grip are excluded by name because they have gestures of their own (a
			// caret, a drag) that a click must not also open the card under. The caret stays the one REAL control -- focusable,
			// with its `aria-expanded` -- and this is the mouse's wider way to it.
			//
			// NOT AFTER A SELECTION. A click also ends a drag-select of the peek's words, and a GM
			// copying a line out of a shut card's note should not have the card fly open under the
			// selection they just made: a click that leaves text selected inside this head was a
			// selection, not a press.
			const head = ev.target.closest(".stonetop-gm-encounter-head");
			if (head && !ev.target.closest("input, button, a, .stonetop-gm-encounter-name, .stonetop-gm-encounter-grip")
				&& !selectionWithin(head)) {
				const caret = head.querySelector(".stonetop-gm-encounter-toggle");
				if (caret) this.toggleCard(caret);
			}
		});

		root.addEventListener("keydown", async ev => {
			if (!this.owns(ev.target)) return;
			// alt+Arrow is the keyboard half of the reorder, so a list can still be arranged
			// without a mouse. It rides the same pure index primitives the drag does.
			if (ev.altKey && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) {
				const delta = ev.key === "ArrowUp" ? -1 : 1;
				const entry = ev.target.closest?.(".stonetop-gm-encounter-entry-open");
				if (entry) {
					ev.preventDefault();
					const encId = this.cardIdFrom(entry);
					const entryId = this.entryIdFrom(entry);
					// The rows of the card this one is drawn in, in the order they are drawn.
					// Taken from the DOM rather than re-derived, because the render has already
					// decided which card each row is in and this must not second-guess it.
					const drawn = entry.closest?.(".stonetop-gm-encounter-entries");
					const ids = [...(drawn?.querySelectorAll?.("[data-entry-id]") ?? [])]
						.map(li => li?.dataset?.entryId).filter(Boolean);
					if (encId && entryId) await this.nudgeEntry(encId, entryId, delta, ids);
					return;
				}
				const name = ev.target.closest?.(".stonetop-gm-encounter-name");
				if (name) {
					ev.preventDefault();
					const id = this.cardIdFrom(name);
					if (id) await this.nudge(id, delta);
				}
				return;
			}

			if (ev.key !== "Enter") return;
			// The name box lives inside the sheet's <form>, where an unhandled Enter is
			// IMPLICIT SUBMISSION: core would submit and re-render the whole sheet, which looks
			// exactly like the rename being swallowed. Blurring commits it through the `change`
			// below and needs no write of its own.
			if (ev.target.closest(".stonetop-gm-encounter-name, .stonetop-gm-encounter-entry-note")) {
				ev.preventDefault();
				ev.target.blur();
			}
		});

		// `change`, not `input`: it fires on blur (and on Enter) with the final value, so a
		// sentence is one document write rather than one per keystroke.
		root.addEventListener("change", async ev => {
			if (!this.owns(ev.target)) return;
			const name = ev.target.closest(".stonetop-gm-encounter-name");
			if (name) {
				const id = this.cardIdFrom(name);
				if (!id) return;
				// An emptied box is refused and put back, rather than saved. A row with no name
				// is unreadable and cannot be told apart from a rendering fault; removing an
				// encounter is what the trash is for.
				if (!name.value.trim()) {
					name.value = this.card(id)?.name ?? "";
					return;
				}
				// Two documents (the toolkit, and wherever the tab mirrors the name), neither waiting on the other.
				await Promise.all([this.setField(id, "name", name.value), this.cfg.onFieldSaved?.(this, id, "name", name.value)]);
				return;
			}

			const note = ev.target.closest(".stonetop-gm-encounter-entry-note");
			if (note) {
				const encId = this.cardIdFrom(note);
				const entryId = this.entryIdFrom(note);
				// Emptied on purpose is a real edit here, unlike the name: a note that no longer
				// applies is one a GM clears.
				if (encId && entryId) await this.setEntryNote(encId, entryId, note.value);
			}
		});

		this.wireDrag(root);
		const panel = root.querySelector(this.cfg.panel);
		wireDocumentDropZone(panel, (data, target) => this.onDrop(data, target));
		this.wireDropTarget(panel);
	}

	/**
	 * What a drag that started IN this pane is carrying, while it lasts: "card" (an encounter by
	 * its grip) or "entry" (a gathered row by its name), else null.
	 *
	 * Mid-drag the payload is protected, so the drop-target cue below cannot read it, and the cue
	 * has to differ: a row or a document lands IN the card it is over, while a card dragged by its
	 * grip only takes a place in the list. The source is the one thing that knows, so it says so
	 * here. Cleared by a `dragend` bound to the SOURCE NODE ITSELF, once, rather than to the
	 * root: a drop re-renders this sheet, the source is then out of the page, and a dragend
	 * bubbling from a detached node never reaches a root listener -- a flag cleared there would
	 * stick and mislabel the next drag in from the sidebar. `wireDropTarget` clears it on a drop as
	 * well.
	 *
	 * NEITHER IS GUARANTEED. A node the sheet repaints away mid-drag (another client's write) and
	 * then let go outside the pane fires no `dragend` in Firefox, and no drop reaches the panel. So
	 * the NEXT drag to start anywhere in the document clears it too: a capture listener on the
	 * document runs before the source's own `dragstart`, which is what sets it again when that next
	 * drag is ours. Added from inside this drag's own dispatch, past the document's capture phase,
	 * so it waits for the next one; `once`, so at most one is ever pending.
	 */
	noteDragSource(node, kind) {
		this.dragFrom = kind;
		node?.addEventListener?.("dragend", () => { this.dragFrom = null; }, { once: true });
		globalThis.document?.addEventListener?.("dragstart", () => { this.dragFrom = null; }, { once: true, capture: true });
	}

	/**
	 * Say where a let-go will land, as the drag moves: ONE cue, in one place, at a time.
	 *
	 *  - Over a card, with a document or a row: the card lights (`.is-drop-target` -- its edge and
	 *    its drop strip), because that is the card `onDrop` adds it to.
	 *  - Over the bare pane, with a document from outside: the PANE lights (`.is-drop-new`, which
	 *    lets the system's dashed drop-zone outline through, stonetop.css), because that drop
	 *    starts a NEW card.
	 *  - A card dragged by its grip, or a row of ours let go over bare pane: neither. The first only
	 *    reorders the list and the second does nothing at all (`onDrop`), and a lit card or pane
	 *    would promise a landing that is not going to happen.
	 *
	 * Before this the pane's outline and the card's ring showed together, in two colours, on every
	 * drag: one saying "new card" and one saying "this card" about the same pointer.
	 *
	 * `:hover` does not follow a drag in Chromium, so CSS alone cannot show the card. Listeners on
	 * the panel and not on each card, so a re-render costs nothing to re-wire: the panel is
	 * re-emitted with the sheet, and its listeners go with it. The class is moved only when the
	 * card under the pointer CHANGES, so a dragover firing every few milliseconds touches the DOM a
	 * handful of times per gesture. A drag that carries no `text/plain` (a file, a selection) is not
	 * one the zone will take, and is left unlit. Purely visual: nothing reads these classes back.
	 */
	wireDropTarget(panel) {
		if (!panel?.addEventListener) return;
		let current = null;
		const mark = card => {
			if (card === current) return;
			current?.classList?.remove("is-drop-target");
			current = card ?? null;
			current?.classList?.add("is-drop-target");
		};
		const clear = () => {
			mark(null);
			panel.classList?.remove("is-drop-new");
		};
		panel.addEventListener("dragover", ev => {
			if (!Array.from(ev.dataTransfer?.types ?? []).includes("text/plain")) return clear();
			const card = ev.target?.closest?.("[data-encounter-id]") ?? null;
			const reorder = this.dragFrom === "card";
			mark(reorder ? null : card);
			panel.classList?.toggle("is-drop-new", !card && !this.dragFrom);
		});
		// The containment test the drop-zone helper uses: `dragleave` also fires on crossing onto a
		// child, and only a leave to somewhere outside the pane is the drag going away.
		panel.addEventListener("dragleave", ev => { if (!panel.contains?.(ev.relatedTarget)) clear(); });
		panel.addEventListener("drop", () => { clear(); this.dragFrom = null; });
		panel.addEventListener("dragend", clear);
	}

	/** The encounter an element sits in. */
	cardIdFrom(el) {
		return el?.closest("[data-encounter-id]")?.dataset?.encounterId ?? null;
	}

	/** The collected row an element sits in. */
	entryIdFrom(el) {
		return el?.closest("[data-entry-id]")?.dataset?.entryId ?? null;
	}

	/**
	 * Open what a collected row points at.
	 *
	 * A page opens its PARENT at that page, because a JournalEntryPage has no window of its
	 * own worth showing. A world Scene is VIEWED rather than configured, which is what a GM
	 * means by opening a battle map; a Scene in a pack cannot be viewed, so it falls back to
	 * its sheet like everything else.
	 */
	async openEntry(uuid) {
		if (!(await openBundleDoc(uuid))) this.warn("entryGone");
	}

	/** Add an encounter from the bar, with the caret already handed to its name box. */
	onAdd() {
		return this.cfg.onAdd ? this.cfg.onAdd(this) : this.add(this.t("newName"));
	}

	/**
	 * Delete an encounter, after asking.
	 *
	 * Asked because it is the only irreversible button on the tab, and it is NOT the one a GM
	 * reaches for after running something: that is the tick, which files the encounter down
	 * into the Completed fold, keeps everything gathered into it, and is one click both ways.
	 * So the frequent act stays one click and the final one asks.
	 */
	async onRemove(id) {
		const encounter = this.card(id);
		if (!encounter) return;
		const ok = await confirmOutcome({
			title:   this.t("removeTitle"),
			content: `<p>${this.f("removeBody", {
				name:  escHtml(encounter.name || this.t("removeUnnamed")),
				count: encounter.entries.length,
			})}</p>`,
			yes:     { label: this.t("removeYes"), icon: "fa-trash" },
			no:      { label: this.t("removeNo") },
			classes: ["stonetop-remove-encounter-dialog"],
		});
		if (!ok) return;
		await this.removeCard(id);
	}

	/** One notification path, so every refusal is stated out loud and in the language file. */
	warn(key, data) {
		const full = `${this.cfg.i18n}.${key}`;
		ui.notifications?.warn?.(data ? format(full, data) : localize(full));
	}

	/**
	 * Put the caret into a freshly rendered name box, one-shot.
	 *
	 * Found by SCANNING the name boxes and comparing each one's row, rather than by building
	 * an attribute selector: ids are random but a selector built from one still has to be
	 * escaped, and `CSS.escape` does not exist in the node test environment.
	 */
	restoreFocus(root) {
		const want = this.focusWant;
		if (!want?.id) return;

		const selector = want.entryId
			? ".stonetop-gm-encounter-entry-open"
			: ".stonetop-gm-encounter-name";
		for (const field of root.querySelectorAll(selector)) {
			// Ids are random, so a cross-tab collision is not a real risk; the gate is here so
			// that "this engine only ever touches its own panel" holds without exception.
			if (!this.owns(field)) continue;
			if (this.cardIdFrom(field) !== want.id) continue;
			if (want.entryId && this.entryIdFrom(field) !== want.entryId) continue;
			// CLEARED HERE, on the paint that actually found the control, and not on the way in.
			// Writes are queued, so a render belonging to an EARLIER write can land between the
			// stash and the write that creates the row — the tick then "+ Add" is enough. A
			// stash blanked by that first paint left the new box with neither the caret nor the
			// selection, and the GM typed over whatever had focus before.
			this.focusWant = null;
			field.focus();
			// A new encounter opens named "New encounter" and the GM's next act is to type over
			// it, so the placeholder name is handed over selected rather than left for them to
			// clear. A reorder does not select: the GM is moving a row, not renaming it.
			if (want.select) field.select?.();
			return;
		}
	}

	/**
	 * Save what is being TYPED before the sheet is redrawn under it.
	 *
	 * The two text fields save on blur, and this sheet has a redraw that does not wait for one:
	 * `_wirePrepPageSync` re-renders it on every threat, hazard and site write anywhere in the
	 * world. A GM part-way through renaming an encounter when another client ticks a grim
	 * portent would otherwise watch the name revert, with nothing logged and nothing to undo.
	 *
	 * Reading the DOM here is correct, and is the one case where it is: unwritten keystrokes
	 * live ONLY in the box. The trap this pattern has (a pre-render flush reads the previous
	 * paint, so it can write stale state back over a fresh write) applies to fields a CLICK
	 * already committed to the document; neither of these has one, and `setField`
	 * no-ops on an unchanged value, so a flush with nothing to say costs nothing.
	 *
	 * The notes box needs no flush: it lives in a dialog the sheet's redraw cannot reach.
	 *
	 * SCOPED TO THIS TAB'S PANEL rather than to the sheet root, which is the same rule `owns`
	 * states for the click handlers and matters more here: the search is for whatever has
	 * `:focus`, and the two tabs' boxes wear the same class names. Handed the root, each engine
	 * would find the OTHER tab's focused name box and write its value into its own list.
	 */
	async flushEdits() {
		return this.store.flushFocused(this.sheet.element?.[0]?.querySelector(this.cfg.panel), [
			{
				selector: ".stonetop-gm-encounter-name",
				// Same refusal the `change` handler makes: an emptied name is not saved as one.
				// Nothing is put back here, because the repaint about to happen restores the box.
				required: true,
				save: field => {
					const id = this.cardIdFrom(field);
					return id ? this.setField(id, "name", field.value) : null;
				},
			},
			{
				selector: ".stonetop-gm-encounter-entry-note",
				save: field => {
					const encId = this.cardIdFrom(field);
					const entryId = this.entryIdFrom(field);
					return encId && entryId ? this.setEntryNote(encId, entryId, field.value) : null;
				},
			},
		]);
	}
}
