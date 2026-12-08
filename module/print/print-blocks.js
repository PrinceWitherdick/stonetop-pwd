// The BLOCK vocabulary the inserts and the steading are written in, one small set of models that a
// single template draws (templates/print/partials/blocks.hbs): a heading, prose, a list of ticks, a
// row of number frames, labelled lines, a table, a box. Every page builder that writes blocks
// imports them from here, so a block means the same thing wherever it is printed.
//
// PURE, as the builders are: strings and plain objects, no Foundry and no DOM.

import { markHtml, markRow, printHtml, printText } from "./print-text.js";
import { escHtml } from "../utils/strings.js";
import { barHtml, frameArt } from "./print-ornaments.js";

/** A note this long is a sentence, and is set under its heading and not beside it in the heading's own line. */
const LONG_NOTE = 48;

/** An empty line to write on. */
export const BLANK_LINE = '<span class="stonetop-print-fill stonetop-print-fill--line"></span>';
/**
 * A line to write on that is a list row's whole text ("G ____", a Resource of the steading's own),
 * which the paper runs to the column's edge. Marked here, where it is known: a stylesheet cannot
 * tell a line alone in its row from one with words after it ("____ (discuss with GM)").
 */
export const BLANK_ROW = '<span class="stonetop-print-fill stonetop-print-fill--line stonetop-print-fill--row"></span>';

/** Every container below takes blocks, arrays of blocks and nulls, and keeps the blocks. */
export const flat = blocks => blocks.flat().filter(Boolean);

/**
 * A heading, with a short note beside it ("Pick 1.") or a long one as a paragraph beneath. The
 * second comes back as two blocks, which every container flattens.
 */
export const heading = (text, aside = "", opts = {}) => {
	// A page's own heading (`big`) keeps even a long note beside it, as the steading's pages do.
	const long = !opts.big && String(aside).length > LONG_NOTE;
	// A heading proper wears the book's bar over it; a sub-heading does not.
	const block = { isHeading: true, html: printText(text), note: aside && !long ? printHtml(aside) : "", bar: opts.sub ? "" : barHtml("column", text), ...opts };
	return long ? [block, { isNote: true, html: printHtml(aside) }] : block;
};
export const sub = (text, aside = "") => heading(text, aside, { sub: true });
export const prose = html => ({ isProse: true, html: printHtml(html) });
/**
 * Prose written here, with marks already drawn in it ("mark a number of ◇ below"): kept as it is,
 * since `prose` strips every tag a description may not carry, the marks' <img> among them.
 */
export const markedProse = html => ({ isProse: true, html });
export const note = html => ({ isNote: true, html });
export const rule = () => ({ isRule: true });
export const ticks = (options, opts = {}) => ({ isTicks: true, options, ...opts });
/** A row of number frames; one that names no art of its own wears the stat frame of its width. */
export const octs = items => ({ isOcts: true, items: items.map(i => ({ art: frameArt(i.frame ?? "", { wide: !!i.isWide }), ...i })) });
export const lines = rows => ({ isLines: true, rows: rows.filter(r => r) });
export const table = (head, rows) => ({ isTable: true, head, rows });
export const box = blocks => ({ isBox: true, blocks: flat(blocks) });
/** An entry: blocks that move as one. `danger` sets it as a monster's stat block (monster-pages.js). */
export const entry = (blocks, opts = {}) => ({ isEntry: true, blocks: flat(blocks), ...opts });

/** Start a new column at this block (the first of them, for a heading that came back as two). */
export const columnBreak = block => (Array.isArray(block) ? [{ ...block[0], breakColumn: true }, ...block.slice(1)] : { ...block, breakColumn: true });

/** `count` empty rows to write on, each behind `mark`. */
export const blanks = (count, mark = "") => ticks(Array.from({ length: count }, () => ({ marks: mark, html: BLANK_ROW })));

/** One tick in a list: a box (ticked when `on`) seated for `label`, then the label as print markup. */
export const tick = (label, on, kind = "box") => ({ marks: markHtml(kind, !!on, label), html: printHtml(label) });

/** A labelled line, its value in the character's own hand. `value` empty leaves a line to write on. */
export const line = (label, value) => ({ label, value: value == null ? "" : String(value) });

/**
 * Whether a track has a word for every circle ("low ammo", "all out"), and so prints as a line of
 * labelled circles; any other prints as a row of bare circles.
 */
export const isLabelledTrack = track => !!track && track.labels?.length === track.max && track.labels.every(Boolean);

/** Plain words as a bulleted list. */
export const bulletList = items => prose(`<ul>${items.map(i => `<li>${escHtml(i)}</li>`).join("")}</ul>`);

/** HTML (already escaped) in the character's own hand. */
export const writtenHtml = html => `<span class="stonetop-print-written">${html}</span>`;

/** A row of marks set inline in a line of words, kept together as one run. */
export const marksHtml = rowHtml => `<span class="stonetop-print-marks">${rowHtml}</span>`;

/** A follower's Loyalty circles, `length` of them (3 when it has none of its own). */
// Empty circles: Loyalty is spent and regained in play (print-text.js#markRow).
export const loyaltyMarks = length => marksHtml(markRow("circle", length || 3));

/** A follower's Loyalty: its label, then its circles. */
export const loyaltyNote = length => note(`<strong>Loyalty</strong> ${loyaltyMarks(length)}`);

/** A page of blocks in four columns across the sheet, as the NPC cards and the monsters print. */
export const page = (owner, title, blocks) => ({ kind: "single", owner, inserts: [{ title, wide: true, blocks: flat(blocks) }] });
