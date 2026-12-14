import { GEAR_TERMS } from "../data/gear-terms.js";
import { findGearTerm, isUprightTerm } from "./gear-term-tooltips.js";
import { escHtml, lowercaseFirst, stripHtmlToText } from "./strings.js";

// Quick-insert tag chips for the Add-Item dialog. Each chip drops its `insert`
// text into the freeform note field (comma-separated); `wrapGearNoteTerms` later
// wraps the qualities in <em> so they render italic, and the sheet hangs the shared
// gear-term tooltips on them and on the counts. The tooltip on the chip itself is GEAR_TERMS' own wording.
//
// `insert` stays plain here (no markup) so the note field reads cleanly while the
// player edits it; the <em> wrapping happens once, on save.
export const GEAR_NOTE_CHIPS = [
	// Range — how far the item reaches.
	{ group: "range", insert: "hand",  term: "hand" },
	{ group: "range", insert: "close", term: "close" },
	{ group: "range", insert: "reach", term: "reach" },
	{ group: "range", insert: "near",  term: "near" },
	{ group: "range", insert: "far",   term: "far" },
	// Qualities — how the item behaves.
	{ group: "tag", insert: "thrown",   term: "thrown" },
	{ group: "tag", insert: "reload",   term: "reload" },
	{ group: "tag", insert: "forceful", term: "forceful" },
	{ group: "tag", insert: "messy",    term: "messy" },
	{ group: "tag", insert: "area",     term: "area" },
	{ group: "tag", insert: "slow",     term: "slow" },
	{ group: "tag", insert: "awkward",  term: "awkward" },
	{ group: "tag", insert: "dangerous", term: "dangerous" },
	{ group: "tag", insert: "grabby",   term: "grabby" },
	// Bonuses — numeric modifiers. "x piercing" scales with the steading's
	// Prosperity at render time (see _transformPiercingNote).
	{ group: "bonus", insert: "+1 damage",  term: "damage" },
	{ group: "bonus", insert: "x piercing", term: "piercing" },
	{ group: "bonus", insert: "+1 armor",   term: "armor" },
	// Qualities of the thing itself, the vocabulary Book II's treasures are written in
	// ("fragile, magical", "beautiful, indestructible"). Not weapon tags, so they sit apart.
	{ group: "quality", insert: "fragile",        term: "fragile" },
	{ group: "quality", insert: "crude",          term: "crude" },
	{ group: "quality", insert: "warm",           term: "warm" },
	{ group: "quality", insert: "cumbersome",     term: "cumbersome" },
	{ group: "quality", insert: "magical",        term: "magical" },
	{ group: "quality", insert: "beautiful",      term: "beautiful" },
	{ group: "quality", insert: "indestructible", term: "indestructible" },
];

/**
 * The chip list decorated with the tooltip text pulled from GEAR_TERMS, so the
 * dialog can render `data-tooltip` without re-deriving it. Chips whose term has
 * no entry (should not happen) fall back to no tooltip.
 */
export function gearNoteChips() {
	return GEAR_NOTE_CHIPS.map(c => ({ ...c, tooltip: GEAR_TERMS[c.term] ?? "" }));
}

/**
 * Wrap each comma-separated part of a freeform note in <em> when it is a
 * recognised quality ("close", "fragile"), leaving prose untouched, and what the book
 * sets upright with it: a count ("+1 damage", "2 piercing") and "ignores armor", as
 * the shipped gear has them. Idempotent-ish: a part that already contains markup
 * won't match findGearTerm, so it is left as typed.
 *
 * "x piercing" is saved as `x <em>piercing</em>`, because _transformPiercingNote
 * matches that exact shape to swap in the steading's live Prosperity.
 *
 * The note renders RAW on the sheet (triple-stache {{{note}}}), so every part of
 * the player's input is HTML-escaped here; only the <em> tags this function itself
 * emits are live markup. Otherwise a note like `<img onerror=…>` would execute on
 * render. (Whitespace lead/trail come from a \s* match, so they need no escaping.)
 *
 * @param {string} note
 * @returns {string}
 */
export function wrapGearNoteTerms(note) {
	if (!note) return "";
	return note.split(",").map(part => {
		const trimmed = part.trim();
		if (!trimmed) return part;
		const lead  = part.match(/^\s*/)[0];
		const trail = part.match(/\s*$/)[0];
		// Always a lowercase "x", whatever case was typed: it is a marker, not the player's word.
		if (/^x\s+piercing$/i.test(trimmed)) return `${lead}x <em>piercing</em>${trail}`;
		if (findGearTerm(trimmed) && !isUprightTerm(trimmed)) return `${lead}<em>${escHtml(trimmed)}</em>${trail}`;
		return escHtml(part);
	}).join(",");
}

/**
 * Build a resource track for a uses/ammo circle count. A plain uses track is
 * `max` unlabelled circles; ammunition mirrors the shipped bows/crossbows, tagging
 * the last two circles "low ammo" / "all out" (or just "all out" for a single one).
 * Lives here beside the other gear-note helpers so any gear authoring path can reuse it.
 *
 * @param {number}  uses    circle count
 * @param {boolean} isAmmo  label the track as ammunition
 * @returns {{ max:number, title:null, labels:string[] }}
 */
export function buildUsesResource(uses, isAmmo) {
	const labels = new Array(uses).fill("");
	if (isAmmo) {
		if (uses >= 2) { labels[uses - 2] = "low ammo"; labels[uses - 1] = "all out"; }
		else { labels[0] = "all out"; }
	}
	return { max: uses, title: null, labels };
}

/**
 * A track's circle labels, typed one line per circle. Labels are POSITIONAL (label i sits
 * after circle i), so a blank line is a circle with no label and is kept: that is how the
 * missive's pouch puts "uses, Value 2" after its ninth circle and not its first. Only the
 * blank lines after the last label are dropped, since they say nothing.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function circleLabelsFromLines(text) {
	const lines = String(text ?? "").split(/\r?\n/).map(s => s.trim());
	while (lines.length && !lines.at(-1)) lines.pop();
	return lines;
}

/** The inverse of circleLabelsFromLines, for a form to open on. */
export function circleLabelsToLines(labels) {
	return circleLabelsFromLines((Array.isArray(labels) ? labels : []).join("\n")).join("\n");
}

/** A description this long is a paragraph, not a clause the insert could set in its brackets. */
const INSERT_CLAUSE_MAX = 60;

/**
 * A piece of gear's tags with its short description in front of them, as the book's Inventory insert
 * sets a line: "recover 1d6 extra HP when you Make Camp", "enough to last 1 full night; reach, area".
 * `more` is a description too long for the brackets. Read by the Outfit window and the insert. PURE.
 *
 * @param {{note?: string|null, isCustom?: boolean, artifact?: {lore?: string}}} item
 * @param {string} [saidIn=""]  a name printed beside the note: what it already says is left out
 * @returns {{note: string, more: string}}
 */
export function noteWithDescription(item, saidIn = "") {
	// A write-in or a treasure is nothing the insert prints: its tags as they stand.
	if (item?.isCustom) return { note: item.note ?? "", more: "" };
	const named = text => saidIn.toLowerCase().includes(stripHtmlToText(text).trim().toLowerCase());
	const tags = String(item?.note ?? "").split(/,\s*/).filter(tag => tag && !named(tag)).join(", ");
	const lore = String(item?.artifact?.lore ?? "").trim();
	const text = lore.replace(/^<p>|<\/p>$/g, "");
	if (!text || /<\/?p>/.test(text) || stripHtmlToText(text).length > INSERT_CLAUSE_MAX) return { note: tags, more: lore };
	const open = text.replace(/(?<!\betc)\.$/, "");
	const clause = named(open) ? "" : lowercaseFirst(open);
	return { note: [clause, tags].filter(Boolean).join("; "), more: "" };
}

/**
 * A piece of catalog gear as the book's Inventory insert prints it: "Hatchet, iron (hand, thrown, x
 * piercing)". The catalog keeps the plain name, the tags and the description apart; here they go back
 * on one line under the insert's own name, and nothing that name already says is said twice. PURE.
 *
 * @param {{name?: string, insertName?: string|null, note?: string|null, artifact?: {lore?: string}}} item
 * @returns {{name: string, note: string, more: string}}
 */
export function insertGearLine(item) {
	return { name: item?.insertName ?? item?.name ?? "", ...noteWithDescription(item, item?.insertName ?? "") };
}
