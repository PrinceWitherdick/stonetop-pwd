// Player-authored custom-move descriptions are authored as PLAIN TEXT (v1 / Tier
// 0). They render RAW on the sheet (triple-stache `{{{ }}}`) and in chat, so they
// must never carry live markup — otherwise a player could inject script into the
// GM's / other players' browsers. formatCustomMoveDescription escapes the text (via
// the shared, audited escHtml) and wraps it into paragraphs for storage;
// customMoveDescriptionToPlainText reverses that — including every entity escHtml can
// emit — so the edit form shows the author's plain text, not stored HTML, and the
// pair round-trips losslessly.
//
// Only for text written HERE. A description written in Foundry's own editor can hold more than the text
// box shows (headings, numbering, tables, links), so a save goes through savedCustomMoveDescription,
// which leaves one nobody touched as it is stored.
//
// The one piece of formatting allowed is the book's own: a move's trigger in bold italic. It is
// typed as asterisks (***trigger***, **bold**, *italic*) and turned into tags AFTER escaping, so
// the only markup that can ever come out is <strong> and <em> around already-escaped text.
//
// And the book's lists: lines that open with a dash and a space ("- It warns you") become a <ul>,
// which is what a move's "pick 1" is ticked from wherever it is posted (utils/chat.js
// #pickableMoveDescription). Lines above them in the same block stay their paragraph.

import { escHtml } from "./strings.js";

// Longest run first, so ***x*** is bold italic rather than *(**x**)*. A run never spans a line.
//
// A run opens only on an asterisk with no letter or asterisk before it and a non-space after,
// and closes only on one with a non-space before and no letter or asterisk after, as Markdown
// reads `_`. So the asterisks in "d6 * 2, or d4 * 3" stay multiplication, not an italic span.
// Bold may hold a single asterisk, so "**When you *really* try**" nests: the bold wraps the
// still-asterisked italic, and the italic pass then finds it inside.
const _OPEN = String.raw`(?<![\p{L}\p{N}_*])`;
const _CLOSE = String.raw`(?![\p{L}\p{N}_*])`;
const _run = (marks, body) => new RegExp(`${_OPEN}${marks}(?=[^\\s*])(${body}?)(?<=\\S)${marks}${_CLOSE}`, "gu");
const _EMPHASIS = [
	[_run(String.raw`\*\*\*`, String.raw`[^*\n]+`), "<strong><em>$1</em></strong>"],
	[_run(String.raw`\*\*`, String.raw`(?:[^*\n]|\*(?!\*))+`), "<strong>$1</strong>"],
	[_run(String.raw`\*`, String.raw`[^*\n]+`), "<em>$1</em>"],
];

function _emphasis(escaped) {
	return _EMPHASIS.reduce((out, [re, tag]) => out.replace(re, tag), escaped);
}

const _LIST_LINE = /^- +(?=\S)/;

/** One blank-line-separated block: its lines as a paragraph, each run of dashed lines as a list. */
function _block(block) {
	const out = [];
	let lines = [];
	let items = [];
	const flush = () => {
		if (lines.length) out.push(`<p>${lines.map(line => _emphasis(escHtml(line))).join("<br>")}</p>`);
		if (items.length) out.push(`<ul>${items.map(item => `<li>${_emphasis(escHtml(item))}</li>`).join("")}</ul>`);
		lines = [];
		items = [];
	};
	for (const line of block.split("\n")) {
		if (_LIST_LINE.test(line)) { items.push(line.replace(_LIST_LINE, "").trimEnd()); continue; }
		// A plain line after a list starts the next paragraph.
		if (items.length) flush();
		lines.push(line);
	}
	flush();
	return out.join("");
}

/**
 * One line, escaped, with the asterisks' emphasis and nothing else: never a paragraph or a list, so
 * a line that opens with a dash keeps it (playbooks/playbook-text.js, whose labels sit inside a row).
 */
export function formatCustomMoveInline(raw) {
	return _emphasis(escHtml(String(raw ?? "").replace(/\n+/g, " ").trim()));
}

export function formatCustomMoveDescription(raw) {
	const text = String(raw ?? "").trim();
	if (!text) return "";
	return text.split(/\n{2,}/).map(_block).join("");
}

/**
 * The description an edit saves: `stored` as it stands while `typed` is still what the box showed for
 * it, else `typed` formatted. tests/utils/custom-move-text.test.js guards it.
 *
 * @param {string} typed     the text box's value
 * @param {string} [stored]  the description of the item being edited
 */
export function savedCustomMoveDescription(typed, stored = "") {
	const plain = (text) => String(text ?? "").replace(/\r\n?/g, "\n").trim();
	return stored && plain(typed) === plain(customMoveDescriptionToPlainText(stored))
		? stored
		: formatCustomMoveDescription(typed);
}

/**
 * One list item's own text as its dashed line. Foundry's editor puts a <p> inside every item, and a
 * line break left there would end the item, and with it the list, when the text is read back.
 */
function _dashedLine(inner) {
	const text = inner.replace(/<\/?p\b[^>]*>/gi, "\n").trim().replace(/\s*\n\s*/g, " ");
	return text ? `\n- ${text}` : "";
}

export function customMoveDescriptionToPlainText(html) {
	// Deliberately NOT stripHtmlToText: this round-trips into a textarea, so the line structure
	// is the point — the shared helper collapses every run of whitespace to a single space.
	return String(html ?? "")
		// Emphasis back to the asterisks it was typed as, in either nesting order.
		.replace(/<strong>\s*<em>([\s\S]*?)<\/em>\s*<\/strong>/gi, "***$1***")
		.replace(/<em>\s*<strong>([\s\S]*?)<\/strong>\s*<\/em>/gi, "***$1***")
		.replace(/<strong>([\s\S]*?)<\/strong>/gi, "**$1**")
		.replace(/<em>([\s\S]*?)<\/em>/gi, "*$1*")
		.replace(/<\s*br\s*\/?>/gi, "\n")
		// A list back to its dashed lines, and none of the source's own line breaks between them. An
		// item's text stops at the next list tag, so a list inside an item gives lines of its own, and
		// closing that one does not end the list around it.
		.replace(/<\/[uo]l\s*>\s*(?=<\/li\b)/gi, "")
		.replace(/(<\/li\s*>|<[uo]l\b[^>]*>)\s+/gi, "$1")
		.replace(/<li\b[^>]*>([\s\S]*?)(?=<\/?(?:li|ul|ol)\b|$)/gi, (_, inner) => _dashedLine(inner))
		.replace(/<\/[uo]l\s*>/gi, "\n\n")
		// A table row to its own line, its cells a space apart. The editor puts a <p> in every cell too.
		.replace(/\s*(?:<\/p\s*>\s*)?<\/t[dh]\s*>\s*(?=<t[dh]\b)/gi, " ")
		.replace(/\s*(?:<\/p\s*>\s*)?<\/t[dh]\s*>\s*<\/tr\s*>\s*/gi, "\n")
		.replace(/(<(?:table|thead|tbody|tfoot|tr)\b[^>]*>|<\/(?:thead|tbody|tfoot)\s*>)\s+/gi, "$1")
		.replace(/<\/\s*(?:p|h[1-6]|blockquote|table)\s*>/gi, "\n\n")
		.replace(/<[^>]*>/g, "")
		// Not one escHtml writes, but Foundry's editor does.
		.replace(/&nbsp;|&#160;|&#xa0;/gi, " ")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#x27;/g, "'")
		.replace(/&amp;/g, "&") // must be last: reverses the escape applied first
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}
