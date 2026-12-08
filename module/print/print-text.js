// Text for the PRINT document (module/print/print-document.js): the sheet's own HTML made safe
// and plain enough for paper, and the book's marks drawn as pictures.
//
// Paper has no links, no tooltips and no buttons, and the print frame loads neither core's
// stylesheet nor Font Awesome, so anything a sheet draws with those arrives here as bare markup and
// leaves as words. Everything below is string work on purpose: the page builders run under vitest
// with no DOM, and the frame is written as one `srcdoc` string.

import { escHtml, htmlToPlainText } from "../utils/strings.js";

/**
 * The marks, each a picture the system already ships. Drawn as `<img>` and inline `<svg>`, never as
 * a background: a browser's "Background graphics" print option is off by default and drops every
 * background-image, which would print a playbook with no boxes to tick. Paths are relative to the
 * frame's `<base>`, the system's own folder (print-document.js).
 */
const MARK_ART = {
	box:       "assets/icons/steading/checkbox.svg",
	boxOn:     "assets/icons/steading/checkbox-checked.svg",
	diamond:   "assets/icons/playbooks/diamond.svg",
	diamondOn: "assets/icons/playbooks/diamond_selected.svg",
	spiral:    "assets/icons/steading/check-spiral.svg",
};

/** The glyph characters the packs write marks with, to the mark each one is: `[kind, on]`. */
const GLYPH_MARKS = new Map([
	["◇", ["diamond", false]],
	["◆", ["diamond", true]],
	["○", ["circle", false]],
	["□", ["box", false]],
]);
const GLYPH_RE = new RegExp(`[${[...GLYPH_MARKS.keys()].join("")}]`, "g");
/** A glyph from the packs as its drawn mark, seated for prose. */
const glyphMark = ch => markHtml(...GLYPH_MARKS.get(ch), PROSE);

/**
 * Whether words read as lowercase: a lowercase letter, no capital and no figure. Such words have
 * their middle at half the x-height, lower than the capitals' middle a mark is otherwise seated on.
 */
function isLowercase(words) {
	const text = htmlToPlainText(words);
	return /\p{Ll}/u.test(text) && !/\d/.test(text) && text === text.toLowerCase();
}

/**
 * Where a mark sits against the words beside it (styles/stonetop-print.css, "Marks").
 *  - `beside` given: on the middle of THOSE words, the capitals' or, for lowercase words, the
 *    x-height's (`--low`).
 *  - "prose": a mark inside running text, where capitals and lowercase both stand beside it, is
 *    seated between the two (`--mid`).
 */
function seatClass(beside) {
	if (beside === PROSE) return " stonetop-print-mark--mid";
	return isLowercase(beside) ? " stonetop-print-mark--low" : "";
}
const PROSE = Symbol("prose");

/**
 * One mark as markup. `kind` is box, diamond, circle or spiral; `on` fills or ticks it; `beside`
 * is the words it stands next to, which decide its seat (seatClass).
 *
 * A circle has no art of its own in the system (the sheet draws its hold circles in CSS), nor has
 * the arrow Book II sets before a monster's moves, so those two are inline SVG.
 */
export function markHtml(kind, on = false, beside = "") {
	const seat = seatClass(beside);
	if (kind === "arrow") {
		return `<svg class="stonetop-print-mark stonetop-print-mark--arrow${seat}" viewBox="0 0 10 10" aria-hidden="true">`
			+ '<path d="M1 0.6 9.6 5 1 9.4 3.2 5Z" fill="currentColor"/></svg>';
	}
	if (kind === "circle") {
		return `<svg class="stonetop-print-mark stonetop-print-mark--circle${seat}" viewBox="0 0 12 12" aria-hidden="true">`
			+ `<circle cx="6" cy="6" r="4.7" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.1"/></svg>`;
	}
	const src = (on && MARK_ART[`${kind}On`]) || MARK_ART[kind] || MARK_ART.box;
	return `<img class="stonetop-print-mark stonetop-print-mark--${kind}${seat}" src="${src}" alt="">`;
}

/** A mark set inside a running line of words, seated for prose (seatClass). */
export function inlineMark(kind, on = false) {
	return markHtml(kind, on, PROSE);
}

/**
 * A row of `max` marks with the first `current` filled.
 *
 * A printout fills what a character CHOSE and leaves empty what they SPEND: a
 * move taken twice prints two ticks, but a hold, a possession's uses, gear marked at Outfit and
 * a follower's Loyalty print as empty rows, since they change within a session and a pencil is
 * what tracks them. Callers for those pass no `current`.
 */
export function markRow(kind, max, current = 0) {
	const count = Math.max(0, Math.min(40, Number(max) || 0));
	let out = "";
	for (let i = 0; i < count; i++) out += markHtml(kind, i < current);
	return out;
}

// Tags a description may keep. Everything else is unwrapped (its words stay) or, for the
// controls below, dropped whole.
const KEPT_TAGS = new Set(["p", "strong", "em", "b", "i", "u", "s", "ul", "ol", "li", "br", "span", "sup", "sub", "h3", "h4", "h5"]);
const DROPPED_WHOLE = /<(button|select|textarea|script|style|svg)\b[\s\S]*?<\/\1>/gi;

/**
 * HTML from a sheet (a move's description, a background's blurb) as the print document shows it.
 *
 *  - content links and inline rolls become their labels: paper cannot follow either;
 *  - every tag loses its attributes, and a tag paper has no use for loses itself and keeps its
 *    words, so nothing interactive or scripted can ride a description into the frame;
 *  - the ◇ ○ □ the packs write become the drawn marks, since the print faces have no such glyphs;
 *  - a list item gets the book's spiral bullet.
 *
 * @param {string} html
 * @returns {string}
 */
export function printHtml(html) {
	let out = String(html ?? "");
	if (!out) return "";
	// @UUID[...]{Label} and friends: the label, or nothing where the link has none.
	out = out.replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, (_m, label) => label ?? "");
	// [[/r 1d6]]{Label} and [[1d6]]: the label, else the formula.
	out = out.replace(/\[\[\/?\w*\s*([^\]]*)\]\](?:\{([^}]*)\})?/g, (_m, formula, label) => label ?? formula.trim());
	out = out.replace(DROPPED_WHOLE, "");
	// Notes a GM typed carry structure the pages have no block for. Each keeps its sense in one
	// they do: a big heading as a small one, a quotation as a paragraph, a table as a line a row.
	out = out.replace(/<(\/?)h[12](?=[\s>])[^>]*>/gi, "<$1h3>").replace(/<(\/?)blockquote(?=[\s>])[^>]*>/gi, "<$1p>")
		.replace(/<\/t[dh]>\s*(?=<t[dh][\s>])/gi, ": ").replace(/<\/tr>/gi, "<br>");
	// A Font Awesome icon is an empty <i>: with no icon font in the frame it would print nothing
	// and still hold its space.
	out = out.replace(/<i\b[^>]*\bclass\s*=\s*["'][^"']*\bfa[srldb]?\b[^"']*["'][^>]*>\s*<\/i>/gi, "");
	out = out.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (_m, slash, tag) => {
		const name = tag.toLowerCase();
		return KEPT_TAGS.has(name) ? `<${slash}${name}>` : "";
	});
	out = replaceInText(out, text => text.replace(GLYPH_RE, glyphMark));
	// The bullet is the first thing on the item's first line, so an item that wraps its words in
	// a paragraph gives the paragraph up: the bullet would otherwise sit on a line of its own.
	out = out.replace(/<li>\s*<p>/g, "<li>").replace(/<\/p>\s*<\/li>/g, "</li>");
	out = out.replace(/<li>/g, `<li>${markHtml("spiral", false, PROSE)}`);
	return out;
}

/** Plain text as print markup: escaped, with the marks drawn. */
export function printText(text) {
	return escHtml(String(text ?? "")).replace(GLYPH_RE, glyphMark);
}

/** `fn` applied to the text between tags, leaving the tags themselves alone. */
function replaceInText(html, fn) {
	return html.replace(/(<[^>]*>)|([^<]+)/g, (_m, tag, text) => tag ?? fn(text));
}
