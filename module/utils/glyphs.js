import { replaceTextMatches, TEXT_RUN_TAG } from "./text-nodes.js";
import { stripHtmlToText } from "./strings.js";

/**
 * Every glyph we draw, and the modifier class its shape is drawn from.
 *
 * ONE table, and `_GLYPH_CHARS` derived from it — the two used to be independent lists of the
 * same nine characters, a string here and a seven-branch if/else in `_glyphSpan`. Adding a
 * glyph to one and not the other gives either a matched glyph with no modifier class or a
 * styled one that never matches, silently, with no test that could catch it.
 *
 * Insertion order IS the character order of `_GLYPH_CHARS`, which `_GLYPH_RE` is built from.
 */
const _GLYPH_MODIFIERS = new Map([
	["○", "stonetop-glyph--circle"],
	["●", "stonetop-glyph--circle-filled"],
	["◇", "stonetop-glyph--diamond"],
	["◆", "stonetop-glyph--diamond-selected"],
	["□", "stonetop-glyph--checkbox"],
	["☐", "stonetop-glyph--checkbox"],
	["■", "stonetop-glyph--checkbox-checked"],
	["☑", "stonetop-glyph--checkbox-checked"],
	["▶", "stonetop-glyph--arrow"],
]);

const _GLYPH_CHARS = [..._GLYPH_MODIFIERS.keys()].join("");

/**
 * A run of glyphs TOGETHER WITH THE PUNCTUATION IT WAS WRITTEN IN — "(□).", "◇◇◇,", the "○○○)"
 * of "(Loyalty ○○○)" — rather than the bare run.
 *
 * The punctuation comes along because each glyph is drawn as an inline-block, and CSS Text
 * gives an atomic inline a soft wrap opportunity on both sides "even when adjacent to a
 * character that would normally suppress them" — a word joiner and an &nbsp; are both powerless
 * there. Have What You Need's "small item/slot (□)." would break after the "(" and strand the
 * square at the head of the next line. Matching the cluster lets `render` put the whole thing
 * in one `white-space: nowrap` wrapper, which is the only thing that does suppress it.
 *
 * Deliberately punctuation and not `\S*`: absorbing whole neighbouring words would also swallow
 * their legitimate break opportunities (the "/" of "item/slot") into the nowrap span.
 */
const _GLYPH_RE = new RegExp(`[([{"'‘“]*[${_GLYPH_CHARS}]+[)\\]}.,;:!?"'’”]*`, "g");

/**
 * Display-only glyphs: a run wrapped in `<span class="stonetop-glyph-label">…</span>` (a follower's
 * "Loyalty ○○○" printed in its stat block, the Oversized Codex's "(else, it's ◇◇ at most)") is drawn
 * as a glyph but is never a checkbox and never counted for any box index.
 *
 * Every counter and injector reads the text through maskGlyphLabels, which swaps the ○ ◇ □ inside
 * such a span for private-use stand-ins of the SAME length, so string offsets found in the masked
 * text hold in the original. unmaskGlyphLabels puts the glyphs back (a plain character swap, so it
 * works on any string cut from masked text, tags or no tags).
 */
const _GLYPH_LABEL_RE = /<span\b[^>]*\bclass\s*=\s*["'][^"']*\bstonetop-glyph-label\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi;
const _LABEL_MASK   = new Map([["○", "\uE000"], ["◇", "\uE001"], ["□", "\uE002"]]);
const _LABEL_UNMASK = new Map([..._LABEL_MASK].map(([glyph, stand]) => [stand, glyph]));

/** `html` with the ○ ◇ □ inside every `.stonetop-glyph-label` span swapped for same-length stand-ins. */
export function maskGlyphLabels(html) {
	const text = String(html ?? "");
	if (!text.includes("stonetop-glyph-label")) return text;
	return text.replace(_GLYPH_LABEL_RE, span => span.replace(/[○◇□]/g, ch => _LABEL_MASK.get(ch)));
}

/** Undo maskGlyphLabels on any string cut from masked text. */
export function unmaskGlyphLabels(text) {
	return String(text ?? "").replace(/[\uE000-\uE002]/g, ch => _LABEL_UNMASK.get(ch));
}

/**
 * Wrap standalone mark/charge tracks (runs of ◇ or ○) in a block span so CSS can drop
 * them onto their own centered line, matching the printed cards. Only two shapes count
 * as tracks: a run trailing a sentence at the end of a paragraph (e.g. "…maximum of 3):
 * ◇◇◇</p>") and a run leading the text (e.g. the unlock line "○○○○ When you make the
 * last mark…"). Runs sitting inline with a label — "(Loyalty ○○○)", "□ STORM'S FURY
 * ○○○○", "Casting penalty ○○○○○", "(it's ○○ at most)" — are followed by ), </strong>,
 * <br>, or more text, never </p>, so they are left untouched.
 *
 * Call this on raw description HTML BEFORE any per-glyph processing (checkbox markers,
 * wrapStonetopGlyphsInEl) so the glyphs end up inside the centered wrapper.
 */
export function centerArcanumTracks(html) {
	if (!html) return html;
	// A display-only label run (maskGlyphLabels) is never a track, so never centred either.
	return unmaskGlyphLabels(maskGlyphLabels(html)
		.replace(/\s([◇○]{2,})\s*(<\/p>)/g, ' <span class="stonetop-arcanum-track">$1</span>$2')
		.replace(/^(\s*)([◇○]{2,})\s+/, '$1<span class="stonetop-arcanum-track">$2</span> '));
}

/**
 * Every container that renders *authored* text which may carry literal ◇/○/□/▶ — playbook
 * possession descriptions and `choices` labels, arcana card bodies, lore, the handful of
 * moves written with marks, follower/crew gear lines, catalog traits. One list rather than
 * a per-surface copy: these classes drift into new templates, and a container missing from
 * a list renders the raw fallback-font character instead of the styled glyph.
 *
 * Everything here must be **display-only**. A `<textarea>`'s value is a text node, so
 * wrapping one would corrupt the saved text — that is why this is a selector list and not
 * a blanket pass over the sheet. (Editable answers always live in a sibling <textarea> or
 * <input>; an <input>'s value is an attribute, so listing its wrapper stays safe.)
 *
 * Surfaces with no editable prose at all — the Outfit dialog, the steading sheet, the
 * onboarding FAQ popup, journal pages — skip this and call wrapStonetopGlyphsInEl on their
 * whole root instead, which covers strictly more.
 */
export const GLYPH_TEXT_CONTAINERS = [
	// Character sheet
	".stonetop-item-description",                            // moves, possessions, bundled gear
	".stonetop-arcanum-body",                                // front/back/unlock/requirements (read view; the editor is a separate template)
	".stonetop-invocation-desc",
	".stonetop-lore-description",
	".stonetop-lore-option-desc",
	".stonetop-sub-choice-text",                             // possession `choices` checklist (edit mode)
	".stonetop-possession-choice-gear .stonetop-inv-label",  // the chosen weapons' rows (play mode)
	".stonetop-crew-gear-label",                             // the Marshal's authored crew inventory
	".stonetop-follower-gear-name",                          // write-in follower gear — display span, never the edit <input>
	// Character onboarding
	".stonetop-onboarding-card-desc",
	".stonetop-onboarding-card-inline-desc",
	".stonetop-onboarding-lore-desc",
	".stonetop-onboarding-lore-pick-text",
	".stonetop-onboarding-lore-text-label",
	".stonetop-onboarding-suboption-label",
	".stonetop-onboarding-arcana-front-body",
	// Dialogs
	".stonetop-special-pick-traits",                         // Add Special Item catalog traits
	// (Hover panels are NOT here. A move's basic-move panel, cross-reference tooltip and word
	// tooltip hold no editable prose at all, so they take the whole-root pass this list's
	// docblock sends such surfaces to — see utils/move-hover.js.)
	// Chat cards
	".stonetop-chat-move-description",
	".stonetop-roll-card-description",
	".stonetop-arcanum-chat-card",
].join(", ");

/**
 * Redraw literal glyphs as styled ones across every known display-only container under
 * `root`. Each element is wrapped once — re-running on an already-processed tree is a
 * no-op, so this is safe to call from an activateListeners that may fire more than once.
 *
 * @param {HTMLElement} root  Sheet/dialog/message root. `root` itself is never matched,
 *                            only its descendants (same as the querySelectorAll it replaced).
 */
export function wrapGlyphTextContainers(root) {
	if (!root) return;
	for (const el of root.querySelectorAll(GLYPH_TEXT_CONTAINERS)) {
		if (el.dataset.glyphsWrapped) continue;
		el.dataset.glyphsWrapped = "1";
		wrapStonetopGlyphsInEl(el);
	}
}

/**
 * One `.stonetop-glyph` span for `glyph`, carrying the modifier its shape is drawn from.
 * `next` is the character that follows it in the same cluster, read only for the joined test.
 */
function _glyphSpan(glyph, next) {
	const span = document.createElement("span");
	span.className = "stonetop-glyph";
	const modifier = _GLYPH_MODIFIERS.get(glyph);
	if (modifier) span.classList.add(modifier);
	// A diamond directly followed by another diamond in the same run is
	// "joined": the journal CSS drops its trailing gap so a "◇◇" load track
	// reads as one unit — the gap only opens up before the following text.
	const isDiamond     = glyph === "◇" || glyph === "◆";
	const nextIsDiamond = next === "◇" || next === "◆";
	if (isDiamond && nextIsDiamond) span.classList.add("stonetop-glyph--joined");
	span.textContent = glyph;
	return span;
}

/**
 * Redraw every literal ◇/◆/○/●/□/☐/■/☑/▶ under `container` as a styled glyph.
 *
 * Each glyph becomes its own span, and the whole cluster the regex matched — the glyphs plus
 * the punctuation they were written in — goes inside one `.stonetop-glyph-run`, which is
 * `white-space: nowrap`. Without that wrapper the spans are atomic inlines with a wrap
 * opportunity on either side, so "(□)." breaks after the "(" and a "◇◇◇" track splits down the
 * middle; see `_GLYPH_RE` for why no character-level trick closes that opportunity.
 *
 * Re-running is a no-op: the glyph spans are skipped, and the punctuation left as text inside
 * the wrapper no longer holds a glyph for the regex to match.
 */
export function wrapStonetopGlyphsInEl(container) {
	const runs = [];
	replaceTextMatches(container, {
		skip:  ".stonetop-glyph, .stonetop-move-ref",
		regex: _GLYPH_RE,
		render: (match) => {
			const cluster = [...match[0]];
			const run = document.createElement("span");
			run.className = "stonetop-glyph-run";
			let literal = "";
			const flushLiteral = () => {
				if (!literal) return;
				run.appendChild(document.createTextNode(literal));
				literal = "";
			};
			cluster.forEach((ch, i) => {
				if (!_GLYPH_CHARS.includes(ch)) { literal += ch; return; }
				flushLiteral();
				run.appendChild(_glyphSpan(ch, cluster[i + 1]));
			});
			flushLiteral();
			runs.push(run);
			return run;
		},
	});
	runs.forEach(_markIfLeading);
}

/**
 * Tag a glyph run that OPENS its list item ("<li>□ Lose 1d6 HP…") as `--lead`: that item already
 * has a marker of its own, so CSS drops the spiral bullet that would otherwise sit beside it, the
 * same way it does for the sheet's injected arcanum checkboxes. Done here, once the walk has placed
 * the run, because `:first-child` ignores text nodes and so cannot tell this from "Carry a ◇ item"
 * in CSS alone; the CSS then matches it as `li > .--lead` or `li > p:first-child > .--lead`, each with
 * or without the text run between. Only a run that starts with the glyph itself counts; "(□)" at the
 * head of an item is prose. Asked only of the runs this walk made, so a re-walk that wraps nothing
 * costs nothing.
 */
function _markIfLeading(run) {
	if (!run.firstChild?.classList?.contains("stonetop-glyph") || !_opensParent(run)) return;
	// In a flex or grid item the run and the words after it share one element (text-nodes.js).
	const textRun = run.parentElement?.localName === TEXT_RUN_TAG ? run.parentElement : null;
	if (textRun && !_opensParent(textRun)) return;
	// Text through the rich-text editor reads "<li><p>□ …</p></li>": the paragraph that opens the
	// item stands in for it.
	const parent = (textRun ?? run).parentElement;
	const item = parent?.tagName === "P" && _opensParent(parent) ? parent.parentElement : parent;
	if (item?.tagName === "LI") run.classList.add("stonetop-glyph-run--lead");
}

/** Nothing but whitespace before `node` in its parent. */
function _opensParent(node) {
	let before = node.previousSibling;
	while (before?.nodeType === Node.TEXT_NODE && !before.data.trim()) before = before.previousSibling;
	return !before;
}

/**
 * Rewrite every glyph matched by `runRe` into an indexed, selectable checkbox.
 *
 * `runRe` may match a single glyph or a whole run; each glyph inside a match gets its own
 * checkbox and its own sequential index, assigned in document order. Distinct `context`
 * values keep the indices of different markers in one description from colliding.
 *
 * ONE implementation on purpose. The arcana sheet (CharacterArcana) and the onboarding
 * dialog both paint these boxes, and the index a box is given is the key its checked state
 * is persisted under -- so the two must agree glyph for glyph or a mark made during
 * onboarding lands on a different box once the sheet opens. They differ only in how a box
 * reports itself checked and in the class it wears, which is what the options carry.
 *
 * A match's boxes go inside one `.stonetop-glyph-run` wrapper (styles/stonetop.css), the same
 * one the display glyphs take: a checkbox is an atomic inline too, so without it a track
 * sitting in a line of prose can wrap between two of its own circles.
 *
 * @param {string} html                  the description to rewrite
 * @param {RegExp} runRe                 a GLOBAL pattern matching one glyph kind
 * @param {object} opts
 * @param {string} opts.slug             the arcanum, written to `data-arcanum-slug`
 * @param {string} opts.context          which marker on the card ("front", "unlock", ...)
 * @param {string} opts.cssClass         class(es) for the input
 * @param {(index: number) => boolean} opts.isChecked  is the box at this index marked?
 * @returns {{html: string, count: number}} the rewritten html and how many boxes it now has
 */
export function injectGlyphCheckboxes(html, runRe, { slug, context, cssClass, isChecked }) {
	if (!html) return { html, count: 0 };
	let index = 0;
	// Glyphs inside a display-only label (maskGlyphLabels) are skipped and take no index.
	const processed = maskGlyphLabels(html).replace(runRe, run =>
		`<span class="stonetop-glyph-run">${[...run].map(() => {
			const i = index++;
			return `<input type="checkbox" class="${cssClass}" data-arcanum-slug="${slug}"`
				+ ` data-context="${context}" data-index="${i}"${isChecked(i) ? " checked" : ""}>`;
		}).join("")}</span>`
	);
	return { html: unmaskGlyphLabels(processed), count: index };
}

/**
 * The index injectGlyphCheckboxes gives the □ printed nearest before `label` (□ counted one per
 * glyph, in document order), or -1 when the text prints neither. Finding a box by the words it
 * marks rather than by a bare index survives edits to the text around it.
 *
 * `adjacent` accepts only a box printed right before the words, with nothing between but markup,
 * space and a ▶. Without it, words printed with no box of their own resolve to whatever box came
 * earlier: on a card whose text predates a box, the box of the line above.
 */
export function boxIndexBefore(html, label, { adjacent = false } = {}) {
	const text = maskGlyphLabels(html);
	const at = label ? text.indexOf(label) : -1;
	if (at < 0) return -1;
	const box = text.lastIndexOf("□", at);
	if (box < 0) return -1;
	if (adjacent && !/^[\s▶]*$/.test(text.slice(box + 1, at).replace(/<[^>]*>/g, ""))) return -1;
	return (text.slice(0, box).match(/□/g) || []).length;
}

/**
 * Is the □ belonging to the named back-side mystery ticked?
 *
 * A mystery's box is identified by its printed LABEL, not by a hard-coded index: the □ printed
 * nearest before the label (boxIndexBefore; the text reads "□ GREATER CONDUIT"), whose state is
 * stored as `slug:back:index`. That survives edits to the back text that a bare index would not.
 *
 * Shared by the Redwood Effigy's Conduit slots, the armor unlocks (the Rune-laden Scales' PROOF
 * AGAINST HARM), Death's Door and the summon gates.
 */
export function backBoxChecked(backDescription, slug, label, boxStates) {
	const index = boxIndexBefore(backDescription, label);
	return index >= 0 && !!boxStates[`${slug}:back:${index}`];
}

/**
 * The words a glyph marks: `text` (masked by maskGlyphLabels or not) from offset `at` up to the
 * first match of `stopRe` (or the end), as plain text with any display glyphs put back, trimmed.
 * Callers tidy the end as their row needs.
 */
export function glyphLabelAt(text, at, stopRe) {
	const rest = String(text ?? "").slice(at);
	const stop = rest.search(stopRe);
	return unmaskGlyphLabels(stripHtmlToText(stop < 0 ? rest : rest.slice(0, stop))).trim();
}

/**
 * The first ○ track (a run of 2+) starting at or after `offset` in masked `html`: `at` its offset,
 * `from` the index injectGlyphCheckboxes gives its first ○ (every ○ of each earlier run of 2+
 * counted), and its `length`. Null when there is none.
 */
export function circleRunAfter(html, offset) {
	let from = 0;
	for (const m of String(html ?? "").matchAll(/○{2,}/g)) {
		if (m.index >= offset) return { at: m.index, from, length: m[0].length };
		from += m[0].length;
	}
	return null;
}
