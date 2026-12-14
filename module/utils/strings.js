import { isPersonPlaceholderImg } from "./person-portrait.js";

/** Capitalize the first character of a string. */
export function capitalizeFirst(str) {
	return str ? str.charAt(0).toUpperCase() + str.slice(1) : str;
}

/** Lowercase the first character of a string, to run it on inside a sentence. */
export function lowercaseFirst(str) {
	return str ? str.charAt(0).toLowerCase() + str.slice(1) : str;
}

/**
 * Lowercase kebab-case slug: NFKD-decomposes accented letters and drops the combining
 * diacritical marks (U+0300–U+036F), so "Café" → "cafe"; then any remaining run of
 * non-alphanumerics collapses to a single hyphen, with edge hyphens trimmed.
 */
export function slugify(name) {
	let out = "";
	for (const ch of String(name ?? "").normalize("NFKD")) {
		const c = ch.codePointAt(0);
		if (c >= 0x300 && c <= 0x36f) continue; // combining diacritical marks
		out += ch;
	}
	return out.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// The single, audited HTML-escaper for the whole system. Pure (no Foundry/DOM) so it
// is safe to import into unit-testable, Foundry-free modules (artifact-creation-tables,
// custom-move-text). Escapes the five characters that matter for both element and
// attribute contexts; do NOT add ad-hoc copies elsewhere — import this.
const _HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };

/** Escape a value for safe insertion into HTML (element text or attribute value). */
export function escHtml(v) {
	return String(v ?? "").replace(/[&<>"']/g, (c) => _HTML_ESCAPES[c]);
}

/**
 * At most `max` UTF-16 units of `value`, never cutting a character in half.
 *
 * ⚠ WHY NOT A PLAIN `slice`. Everything past the Basic Multilingual Plane -- every emoji, for a start --
 * is TWO units, and a cut that lands between them keeps the first of the pair alone: a broken
 * character that is stored, broadcast to the table and drawn as a replacement box for good. Every
 * length rule this is used for is counted in units, so the bound is kept and only the stray half goes.
 */
export function clipText(value, max) {
	const text = String(value ?? "");
	if (!(max >= 0) || text.length <= max) return text;
	const cut = text.slice(0, max);
	return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/** `value` with its last character taken off, all of it: two units where that character is two. */
export function dropLastChar(value) {
	return String(value ?? "").replace(/(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S])$/, "");
}

/**
 * Escape a value for literal use inside a RegExp. The one regex-escaper for the system —
 * pure, so Foundry-free modules can import it; do NOT add ad-hoc copies elsewhere.
 * `-` is escaped too, so the result is also safe to drop inside a character class.
 *
 * ⚠ That makes the output unsafe under the `u`/`v` flags: `\-` outside a character class
 * is a legal identity escape in a plain RegExp and a SyntaxError in a unicode one. Every
 * call site is flagless or "g"/"gi"; keep it that way, or escape without `-` there.
 */
export function escapeRegExp(v) {
	return String(v ?? "").replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
}

/**
 * A value safe inside a double-quoted attribute selector, `[data-x="${attrValue(v)}"]`. The one
 * such escaper: pure, so the node tests (which have no `CSS.escape`) can run it. A newline cannot
 * stand in a CSS string, so it goes in as the escape `\a `.
 */
export function attrValue(v) {
	return String(v ?? "").replace(/["\\]/g, "\\$&").replace(/\n/g, "\\a ");
}

/**
 * A signed number as the book prints it: "+2", "+0", "-1".
 *
 * Here rather than beside the roll code because it is not a roll's business: a stat score on the
 * sheet, a modifier on a chat card and a seasonal swing in the chronicle all print the same way,
 * and the one place they can all reach without dragging in the chat/Foundry half of the system is
 * this module. `roll-engine.js` re-exports it under its old name for the callers that had it.
 */
export function sign(n) { return n >= 0 ? `+${n}` : `${n}`; }

/** "+1", "−1", "+0": `sign` with a real minus (U+2212), as the steading's prose prints a figure. */
export function signed(n) {
	return `${n >= 0 ? "+" : "−"}${Math.abs(n)}`;
}

/**
 * A pattern that matches `word` ONLY as a whole word, under Unicode letter boundaries.
 *
 * WHOLE WORDS ONLY, and this is not fussiness. "smothered her at the mill" contains "mother", and a
 * substring match would read that line as a birth; "Pim" matches inside "Pimble", and a guess built
 * on that is a line asserting something nobody said.
 *
 * ⚠ THE BOUNDARY IS `\p{L}` AND NOT `\b`, which is why this exists rather than a caller writing
 * `\b…\b` around {@link escapeRegExp}. `\b` is defined on `\w`, which is ASCII, so it fires in the
 * MIDDLE of any name or word with an accent in it — exactly the words a boundary rule is for.
 *
 * ⚠ AND THE ESCAPE IS NOT {@link escapeRegExp}. That one escapes `-` as well, so its output is safe
 * inside a character class but a SyntaxError under the `u` flag this needs for `\p{L}` — see the
 * warning on it. The set below is the same one minus the hyphen.
 *
 * The one whole-word matcher: relmap-intros.js finds who an introduction answer names, and every
 * reader of a name agreeing about where a word ends is the whole of what keeps one of them from
 * reading a name out of the middle of another.
 *
 * @param {string} word  matched literally; regex metacharacters in it are escaped.
 * @param {string} [flags]  always includes `u`; pass "i" for a case-insensitive match.
 */
export function wholeWordPattern(word, flags = "") {
	const literal = String(word ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(`(?<!\\p{L})${literal}(?!\\p{L})`, `${flags.replace("u", "")}u`);
}

/** A listed or browsed path's file name, lower-cased, with any query or hash and URL escaping taken off. */
export function fileNameOf(path) {
	const last = String(path ?? "").split(/[?#]/)[0].split("/").pop() ?? "";
	try { return decodeURIComponent(last).toLowerCase(); }
	catch { return last.toLowerCase(); }
}

/**
 * A name folded for a loose comparison: case, runs of space and curly apostrophes (a PDF's
 * "Lion’s" for "Lion's") set aside; with `article`, a leading the/a/an/your too. The one such
 * folder, so every path that matches a playbook, move or possession by name agrees on "the same".
 */
export function looseName(name, { article = false } = {}) {
	const folded = String(name ?? "").replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
	return article ? folded.replace(/^(the|a|an|your)\s+/, "") : folded;
}

/**
 * A noun with a plural "s" taken off ("Reminders" is "Reminder"), its case kept: the one singular or
 * plural fold, so a hold of "2 Reminders" and a track called "Reminder" are the same currency
 * wherever a move's words are read (move-tiers.js, move-words.js, homebrew-bundle.js).
 */
export function nounStem(word) {
	return String(word ?? "").trim().replace(/s$/i, "");
}

/** Whether two nouns name the same thing, singular or plural, case, spacing and article aside. */
export function sameNoun(a, b) {
	return nounStem(looseName(a, { article: true })) === nounStem(looseName(b, { article: true }));
}

/**
 * `base`, or `base-2`, `base-3`… the first one not `taken`: the one numeric-suffix uniquer, so every
 * minted key and slug counts the same way, and a stored "-2" stays the "-2" it was minted as.
 * `taken` is a Set or Map (anything with `has`), an array, or a predicate.
 */
export function uniqueSlug(base, taken) {
	const isTaken = typeof taken === "function" ? taken
		: Array.isArray(taken) ? s => taken.includes(s)
		: s => !!taken?.has(s);
	let slug = base;
	for (let n = 2; isTaken(slug); n++) slug = `${base}-${n}`;
	return slug;
}

/** {@link uniqueSlug} over a list: each base made unique against the ones before it. */
export function uniqueSlugs(bases) {
	const used = new Set();
	return bases.map(base => {
		const slug = uniqueSlug(base, used);
		used.add(slug);
		return slug;
	});
}

/** Whether a value holds no words: null, undefined, or only whitespace once stringified. */
export function isBlankText(value) {
	return !String(value ?? "").trim();
}

/**
 * Whether `value` is an object to read keys off: not null and not an array. Loose on purpose: a
 * class instance passes too, as it did in every copy this replaces (a guard over flag data, a stored
 * window view, a merge's three sides).
 */
export function isPlainObject(value) {
	return !!value && typeof value === "object" && !Array.isArray(value);
}

// Join names for display: ["Astor","Halix"] → "Astor & Halix"; three or more use an
// Oxford-free serial comma ("A, B & C"). Blanks are dropped, so a missing name can't leave a
// stray separator behind.
//
// The one list-joiner: every "you got A, B & C" toast in the system reads the same way, which
// it stops doing the moment a second one is written with a different conjunction.
export function joinNames(names) {
	const list = (names ?? []).filter(Boolean);
	if (list.length <= 1) return list[0] ?? "";
	if (list.length === 2) return `${list[0]} & ${list[1]}`;
	return `${list.slice(0, -1).join(", ")} & ${list[list.length - 1]}`;
}

// joinNames undone: "A, B & C" back to ["A","B","C"], each part trimmed, blanks dropped ("" is []).
// A name with its own ", " or " & " in it is cut there too, so nothing new should be stored joined
// and read back with this: keep the list. Its one caller reads a held promise written before its
// names were stored as a list (StonetopCharacter.js#heldSources).
export function splitNames(text) {
	return String(text ?? "").trim().split(/, | & /).map(part => part.trim()).filter(Boolean);
}

/** Rich text with each content link (`@UUID[…]{Label}`) as its label, or as nothing where it has none. */
export function linksToLabels(html) {
	return String(html ?? "").replace(/@\w+\[[^\]]*\](?:\{([^}]*)\})?/g, (_m, label) => label ?? "");
}

// Collapse rich text (an HTML / ProseMirror field) to a single plain-text line for a tooltip or
// a ledger/preview: drop tags (turning a line or block BREAK into a space so words don't glue),
// decode the handful of named entities our authored prose uses, and squeeze whitespace. Returns
// "" for null/blank.
// The one strip-HTML helper — do NOT add ad-hoc copies elsewhere; import this.
export function stripHtmlToText(value) {
	if (value == null) return "";
	return String(value)
		// <br> and the END of a block become a space so words on either side of the break don't
		// glue: two paragraphs would otherwise come back as "…the ford is watched.They cross at
		// dusk…", run together at exactly the place a reader needs the break. Every other tag
		// drops to nothing so an inline tag next to punctuation ("Together</em>,") leaves no gap.
		.replace(/<\s*br\s*\/?>/gi, " ")
		.replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr|td|th|section|article)\s*>/gi, " ")
		.replace(/<[^>]*>/g, "")
		.replace(/&nbsp;/gi, " ")
		.replace(/&mdash;/gi, "—")
		.replace(/&ndash;/gi, "–")
		.replace(/&quot;/gi, '"')
		.replace(/&#39;|&rsquo;/gi, "'")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/\s+/g, " ")
		.trim();
}

// The named entities decodeEntities knows, `&amp;` aside (it goes last, on its own).
const _NAMED_ENTITIES = Object.freeze({
	mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
	nbsp: " ", quot: '"', apos: "'", lt: "<", gt: ">",
});

/**
 * Decode the entities our authored prose carries, PRESERVING typography.
 *
 * NUMERIC forms are decoded alongside the named ones, and the match is case-insensitive. Both
 * matter: move-picks.js used to keep a private decoder purely because it needed `&#8211;`, and
 * its own comment explains the stakes — a tier written `7&#8211;9` that one pattern sees and
 * another does not is "not a missed cap but a WRONG one". `&#x27;` is here because escHtml
 * EMITS it, so anything that escapes text and later reads it back needs to get its apostrophe
 * home again.
 *
 * The one entity decoder — do NOT add ad-hoc copies. There used to be two, and neither was a
 * superset of the other: one knew `&mdash; &ndash; &hellip; &rsquo; &lsquo;` and the other knew
 * `&lt; &gt; &#39;`, so text routed through the wrong one came out with raw entities still in it.
 * Both call sites (the Chronicle's stored qa prompt, the FAQ's section/question labels) produce
 * PLAIN TEXT labels rather than markup, so decoding `&lt;`/`&gt;` here can't inject anything.
 *
 * Every numeric form is decoded (`&#8220;`, `&#x201C;`), not only the ones named above, so a
 * reader that needs one (mark-option-list.js, telling whether a move's words already list an
 * option) has no reason to keep a decoder of its own.
 *
 * `&amp;` (and `&#38;`, the same ampersand) is decoded LAST so a double-encoded source
 * (`&amp;mdash;`) can't decode twice. `&nbsp;` and `&#160;` come back as a plain space.
 *
 * Distinct from {@link stripHtmlToText}, which deliberately flattens `&rsquo;` to an ASCII `'`
 * for one-line tooltips and ledger previews. This one keeps the curly mark.
 */
export function decodeEntities(text) {
	return String(text ?? "")
		.replace(/&#(?:x([0-9a-f]+)|([0-9]+));/gi, (match, hex, dec) => {
			const code = hex ? parseInt(hex, 16) : Number(dec);
			if (code === 38 || !(code > 0 && code <= 0x10ffff)) return match;
			return code === 160 ? " " : String.fromCodePoint(code);
		})
		.replace(/&(mdash|ndash|hellip|rsquo|lsquo|rdquo|ldquo|nbsp|quot|apos|lt|gt);/gi, (_, name) => _NAMED_ENTITIES[name.toLowerCase()])
		.replace(/&amp;|&#38;|&#x26;/gi, "&");
}

/**
 * Authored rich text as plain words to be READ: tags dropped by {@link stripHtmlToText}, then the
 * entities it does not carry (`&hellip;` above all) decoded. For an `aria-label`, or a line a
 * screen reader reads aloud.
 */
export function htmlToPlainText(html) {
	return decodeEntities(stripHtmlToText(html));
}

/**
 * Text as a change-detection hash reads it: entities decoded, runs of whitespace collapsed to one
 * space, trimmed. An editor re-saving the same words (`&#x27;` back as `'`, a reflowed line) then
 * does not read as an edit. Shared by the Chronicle's prose hashes and the timeline's season rows.
 *
 * FROZEN DECODING. Both hashes already sit on pages in running worlds, so this decodes exactly the
 * entities decodeEntities decoded when they were stamped (_decodeHashEntities), and no more: had it
 * followed decodeEntities when that learned every numeric form and `&ldquo;`/`&rdquo;`/`&apos;`, a
 * pristine section holding one of those would hash differently and read as edited by the GM.
 */
export function normaliseEditorText(text) {
	return _decodeHashEntities(text).replace(/\s+/g, " ").trim();
}

/** decodeEntities as it was when the stored hashes were stamped. Never extend it (see above). */
function _decodeHashEntities(text) {
	return String(text ?? "")
		.replace(/&mdash;|&#8212;|&#x2014;/gi, "—")
		.replace(/&ndash;|&#8211;|&#x2013;/gi, "–")
		.replace(/&hellip;|&#8230;/gi, "…")
		.replace(/&rsquo;|&#8217;/gi, "’")
		.replace(/&lsquo;|&#8216;/gi, "‘")
		.replace(/&nbsp;|&#160;/gi, " ")
		.replace(/&quot;|&#34;/gi, '"')
		.replace(/&#39;|&#x27;/gi, "'")
		.replace(/&lt;|&#60;/gi, "<")
		.replace(/&gt;|&#62;/gi, ">")
		.replace(/&amp;|&#38;/gi, "&");
}

// A move outcome's flattened value reads "<lead-in> pick 1: <option> / <option> / …"
// (the source <ul><li> list is collapsed to slash-separated text by the move pipeline).
// This marker finds the "pick N:" / "choose N:" / "select N:" hinge so we can split the
// trailing options back onto their own bulleted lines. The {0,40} keeps the match from
// running past the colon into unrelated prose.
const _PICK_MARKER = /\b(?:pick|choose|select)\b[^:]{0,40}:/i;
// The same hinge, but not across a sentence break. See formatOutcomeDetail's `introOnly` fallback.
const _PROSE_PICK_HINGE = /\b(?:pick|choose|select)\b[^:.;!?]{0,40}:/i;

// Options after the hinge are separated by " / " (from a collapsed <ul>) or by a
// deliberate capitalised "OR" / "; OR". "OR" is matched case-SENSITIVELY so an option's
// own natural-language "or" (and lowercase comma lists) stay intact — those read as prose.
//
// Exported because the post-death chooser splits the same kind of list out of an insert
// option's own prose ("Pick 1: still-warm blood / dying breaths / …"); the two must agree
// about what separates one alternative from the next.
export const PICK_SEPARATOR = /\s+\/\s+|\s*;?\s*\bOR\b\s+/;

/**
 * Split a "…pick N: <option> / <option> / …" outcome into its lead-in and its options, or
 * return null when the text presents no such list (no hinge, or fewer than two options
 * after it). PLAIN TEXT in, plain text out — escaping is the caller's job.
 *
 * The one pick-list parser: {@link formatOutcomeDetail} renders it, and the move card's tier
 * ladder (utils/move-tiers.js) asks the same question to decide whether a tier's options are
 * already listed in the move's own prose above it, and with `rung` set lifts an option list off
 * the end of a rung. Two parsers would disagree the moment one learned a separator the other
 * didn't.
 *
 * @param {string} text
 * @param {{rung?: boolean}} [opts]  `rung`: read the list closing a tier rung (see _RUNG_LIST)
 */
export function splitPickList(text, { rung = false } = {}) {
	const raw = String(text ?? "").trim();
	if (!raw) return null;
	if (rung) return _splitRungList(raw);
	const m = raw.match(_PICK_MARKER);
	if (!m) return null;
	const markerEnd = m.index + m[0].length;
	const intro   = raw.slice(0, markerEnd).trim();
	const rest    = raw.slice(markerEnd).trim().replace(/\.\s*$/, "");
	const options = rest.split(PICK_SEPARATOR).map((s) => s.trim()).filter(Boolean);
	if (options.length < 2) return null;
	return { intro, options };
}

// The `rung` grammar: a list closing one rung of a move's tier ladder (utils/move-tiers.js, the
// Patch of Rainbow Moss's "on a 7-9, pick 1: a; b; c"). Its lead-in names a count, asks, or ends
// "from" ("also pick 2 from:"), and its options may also be ";" apart, a last one "; or" — the
// rung is prose, written as a sentence. Every separator the outcome grammar knows splits here too.
const _RUNG_LIST = /^([\s\S]*\b(?:picks?|chooses?|ask|all\s+(?:\d+|two|three|four))\b[^:]*?|[\s\S]*\bfrom)\s*:\s+([\s\S]+)$/i;
const _RUNG_SEPARATOR = new RegExp(`\\s*;\\s*(?:or\\s+)?|${PICK_SEPARATOR.source}`);

function _splitRungList(raw) {
	const m = raw.match(_RUNG_LIST);
	if (!m) return null;
	const options = m[2].split(_RUNG_SEPARATOR).map(o => o.trim().replace(/[.;,]+$/, "")).filter(Boolean);
	return options.length >= 2 ? { intro: `${m[1].trim()}:`, options } : null;
}

/**
 * A line that ENDS on a colon has nothing left to introduce, so the colon becomes a full stop.
 *
 * Two shapes arrive here and both are the same sentence half-finished. A tier row read back out
 * of a move's own prose keeps the colon its bullets followed ("on a 7-9, pick 1:" — the bullets
 * are printed above the ladder, not in the row), and an `introOnly` lead-in is cut at that same
 * colon on purpose ({@link splitPickList}) and then has its options dropped. Either way what the
 * reader sees is "Pick 1:" and then the row simply stops, as though the card had lost the rest of
 * the line — twelve of the shipped moves read that way, Formidable's weak hit among them.
 *
 * ONLY at the very end, and only after the options are gone: a colon with its list still behind
 * it is doing its job, which is why the branch that prints that list keeps it.
 */
const closeLeadIn = text => String(text).replace(/\s*:\s*$/, ".");

/**
 * Render a move-result outcome string as HTML. When the text presents a "pick N:" list
 * of slash-separated options, the lead-in stays as prose and the options become a
 * spiral-bulleted <ul class="stonetop-roll-result-picks"> — otherwise the text is just
 * HTML-escaped. Pure (no DOM), so both the server-side card builder (roll-engine) and the
 * GM shift-tier reformatter (stonetop.js) can share it. Returns "" for empty input.
 *
 * `introOnly` keeps the lead-in and DROPS the option list: the move card's tier ladder sets
 * it when the very same options are already bulleted in the move's description right above
 * the ladder, so a "pick 1" move doesn't print its list twice.
 */
export function formatOutcomeDetail(text, { introOnly = false } = {}) {
	const raw = String(text ?? "").trim();
	if (!raw) return "";
	const split = splitPickList(raw);
	if (split) {
		if (introOnly) return `<span class="stonetop-roll-result-lead">${escHtml(closeLeadIn(split.intro))}</span>`;
		const items = split.options.map((o) => `<li>${escHtml(o)}</li>`).join("");
		return `<span class="stonetop-roll-result-lead">${escHtml(split.intro)}</span>`
			+ `<ul class="stonetop-roll-result-picks">${items}</ul>`;
	}
	// The options are already on the card, but written as prose ("Choose 1: struggle for control,
	// start acting as compelled, or harm yourself") rather than " / "-separated, so nothing above
	// could split them. They are still the list the boxes hold, and the lead-in is still all this
	// line owes: Urges' weak hit printed its three options out in full under the ladder's "Choose 1."
	//
	// A tighter hinge than _PICK_MARKER: no sentence break between the count and the colon. With no
	// options to confirm the match, the loose one would find "pick 1 seasonal gain. Summer:" in
	// Seasons Change and cut the season line in half.
	if (introOnly) {
		const hinge = raw.match(_PROSE_PICK_HINGE);
		if (hinge) {
			const lead = raw.slice(0, hinge.index + hinge[0].length).trim();
			return `<span class="stonetop-roll-result-lead">${escHtml(closeLeadIn(lead))}</span>`;
		}
	}
	return escHtml(closeLeadIn(raw));
}

/** Ensure miss result labels are visually emphasized in rendered move text. */
export function boldMissText(html) {
	return String(html ?? "").replace(/(<strong>\s*)?\b(on a 6(?:-|\u2212|\u00e2\u02c6\u2019))(\s*<\/strong>)?/gi, (match, open, label, close) => {
		if (open && close) return match;
		return `<strong>${label}</strong>`;
	});
}

/**
 * Strip "... +STAT to ..." option lines from a move description that don't
 * match the chosen stat, for "ask"-type moves (Defy Danger, Interfere) where
 * the player picks one stat from a list of several presented in the text.
 */
export function filterStatOptionLines(html, statKey) {
	if (!statKey) return String(html ?? "");
	const want = String(statKey).toUpperCase();
	return String(html ?? "").replace(/<p>\s*\.\.\.\s*\+([A-Z]{3})\b[^<]*<\/p>/g, (match, stat) =>
		stat === want ? match : ""
	);
}

/**
 * Returns true when `img` is absent or a placeholder rather than real, author-chosen art:
 * one of Foundry's stock defaults (the mystery-man portrait, the item-bag Item icon) or
 * this system's own people silhouette, which art-less NPCs now wear in mystery-man's place
 * (see utils/person-portrait.js). Swapping one placeholder for another must not turn a
 * person with no picture into a person with one, so both answer the same here.
 */
export function isDefaultImg(img) {
	const defaultToken = globalThis.CONST?.DEFAULT_TOKEN ?? "icons/svg/mystery-man.svg";
	return !img
		|| img === "icons/svg/mystery-man.svg"
		|| img === "icons/svg/item-bag.svg"
		|| img === defaultToken
		|| isPersonPlaceholderImg(img);
}

// Mis-decoded UTF-8 sequences seen in the transcribed playbook text → their real
// glyph. Used to clean playbook option text (instincts, costs, tags, choices)
// wherever it is shown or stored, so the onboarding dialog and the character
// sheet normalise identically.
const _PLAYBOOK_GLYPH_FIXES = [
	[[0xe2, 0x2014, 0x2039], [0x25cb]], // circle
	[[0xe2, 0x2014, 0x2021], [0x25c7]], // diamond
	[[0xe2, 0x2014, 0x2020], [0x25c6]], // filled diamond
	[[0xe2, 0x2013, 0x00a1], [0x25a1]], // square
	[[0x00c2, 0x00b7], [0x00b7]],       // middle dot
	[[0xe2, 0x20ac, 0x201d], [0x2014]], // em dash
	[[0xe2, 0x20ac, 0x201c], [0x2013]], // en dash
	[[0xe2, 0x20ac, 0x00a6], [0x2026]], // ellipsis
	[[0xe2, 0x20ac, 0x2122], [0x2019]], // apostrophe
	[[0xe2, 0x20ac, 0x0153], [0x201c]], // opening quote
	[[0xe2, 0x20ac, 0x009d], [0x201d]], // closing quote
].map(([from, to]) => [String.fromCodePoint(...from), String.fromCodePoint(...to)]);

/** Repair mis-decoded glyphs in transcribed playbook text. */
export function normalizePlaybookGlyphs(value) {
	let text = String(value ?? "");
	for (const [from, to] of _PLAYBOOK_GLYPH_FIXES) text = text.replaceAll(from, to);
	return text;
}

// ── Instinct format ─────────────────────────────────────────────────────────
// A character's instinct reads "Word — Description" (e.g. "Delight — To find
// beauty…"). Custom instincts follow the same shape so they sit alongside the
// playbook's suggestions. These compose / split the two halves around the
// shared space-em-dash-space separator.

export const INSTINCT_SEPARATOR = " — ";

/** Reduce a custom instinct's word to a single token (an instinct is one word). */
function oneWord(value) {
	return String(value ?? "").trim().split(/\s+/)[0] ?? "";
}

/**
 * Compose a "Word — Description" instinct value from its two halves. The
 * separator is kept whenever there's a description (even with an empty word) so
 * the value round-trips through {@link parseInstinct} losslessly: a
 * description-only instinct stays a description and never collapses into the word
 * half. A word with no description has no separator.
 */
export function composeInstinct(word, description) {
	const w = oneWord(word);
	const d = String(description ?? "").trim();
	if (!w && !d) return "";
	if (!d) return w;
	return `${w}${INSTINCT_SEPARATOR}${d}`;
}

/** Split a stored instinct value back into { word, description }. */
export function parseInstinct(value) {
	const v = String(value ?? "").trim();
	if (!v) return { word: "", description: "" };
	const idx = v.indexOf(INSTINCT_SEPARATOR);
	if (idx === -1) return { word: v, description: "" };
	return {
		word:        v.slice(0, idx).trim(),
		description: v.slice(idx + INSTINCT_SEPARATOR.length).trim(),
	};
}
