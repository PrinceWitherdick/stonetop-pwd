// The paper sheets' own worn ink, as the printed pages draw it: the speckled bar over a heading,
// the playbook's distressed title, the chewed frame round a number, the blot behind an
// Introductions step's number, the frame a character's name is written in.
//
// Copied from the user's PDFs into assets/print/ by scripts/extract-print-ornaments.py. Each is black on transparent and is drawn as an <img>, never a background,
// so it prints whatever the reader's "Background graphics" box says (STYLEGUIDE.md section 15).
// Paths are relative to the print frame's <base>, the system's folder (print-document.js).
//
// PURE: strings only, so the page builders that use it still run under vitest with no DOM.

import { escHtml } from "../utils/strings.js";
import { isShippedPlaybookSlug } from "../playbooks/playbook-catalog.js";

const DIR = "assets/print";

/**
 * The bars the book draws, by the width they were cut for: a column's, a half-page's, the whole
 * spread's. Each kind has several, worn differently; a page cycles through them as the book does,
 * so two bars side by side are never the same bar.
 */
const BARS = { column: 4, half: 3, full: 3 };

/** A stable small number from words, so a heading gets the same bar on every print. */
function pick(key, count) {
	let h = 0;
	for (const ch of String(key ?? "")) h = (h * 31 + ch.codePointAt(0)) >>> 0;
	return (h % count) + 1;
}

/**
 * A heading's bar as markup: `kind` is the width it spans (column, half, full), `key` the words it
 * heads, which choose which of that kind's bars it is.
 */
export function barHtml(kind = "column", key = "") {
	const count = BARS[kind] ?? BARS.column;
	const name = BARS[kind] ? kind : "column";
	return `<img class="stonetop-print-bar stonetop-print-bar--${name}" src="${DIR}/bars/${name}-${pick(key, count)}.webp" alt="">`;
}

/** A playbook's title art (every book playbook's was copied), or null for a homebrew playbook. */
export function titleArt(slug) {
	return isShippedPlaybookSlug(slug) ? `${DIR}/titles/${slug}.webp` : null;
}

/**
 * The frames the Blessed's spread draws round its numbers (every book playbook draws the same),
 * by what each holds. A frame for anything else takes the stat frame of its shape: a number with
 * a label above it and one below, as a follower's frames have.
 */
const FRAMES = new Set(["strength", "dexterity", "intelligence", "wisdom", "constitution", "charisma",
	"damage", "hp", "armor", "xp", "level"]);

/** A number frame's art by what it frames ("strength", "hp"), the narrow or wide stat frame otherwise. */
export function frameArt(name, { wide = false } = {}) {
	const key = String(name ?? "").toLowerCase();
	if (FRAMES.has(key)) return `${DIR}/frames/${key}.webp`;
	return `${DIR}/frames/${wide ? "xp" : "strength"}.webp`;
}

/** The black blot an Introductions step's number is printed on. */
export const BADGE_ART = `${DIR}/badge.webp`;

/** The frame a character's name is written in on the cover ("I am called..."). */
export const CALLED_ART = `${DIR}/called.webp`;

/** The steading playbook's whole-page frames and bars (assets/print/steading/). */
export const steadingArt = name => `${DIR}/steading/${escHtml(name)}.webp`;

/**
 * The inserts' round marks (Book I pp.143-147; assets/print/inserts/): the head and shoulders
 * beside a follower, an initiate and each of a Crew's Individuals, and the paw beside an Animal
 * Companion's name.
 */
export const INSERT_MARKS = Object.freeze({ portrait: `${DIR}/inserts/portrait.webp`, paw: `${DIR}/inserts/paw.webp` });
