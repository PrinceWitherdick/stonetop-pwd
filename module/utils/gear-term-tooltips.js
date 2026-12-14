import { GEAR_TERMS, PIERCING_STEADING_NOTE } from "../data/gear-terms.js";
import { getHoverDescriptionSetting } from "../settings.js";
import { isInJournalEditor, JOURNAL_EDITOR_SELECTOR } from "./journal-editor-guard.js";
import { replaceTextMatches } from "./text-nodes.js";

/**
 * Given a single raw tag string (e.g. "+1 damage", "x piercing", "○ low ammo", "forceful"),
 * return the tooltip description string, or null if not a known gear term.
 *
 * `omitSteadingNote` drops the Prosperity clause from the piercing tooltip — used
 * on the bestiary sheet, where a monster's "x piercing" doesn't scale with the
 * steading's Prosperity.
 */
export function findGearTerm(rawText, { omitSteadingNote = false } = {}) {
	// Strip inventory/resource symbols, then normalise whitespace.
	const text = rawText.replace(/[○◇□]/g, "").trim().toLowerCase();

	if (GEAR_TERMS[text]) return GEAR_TERMS[text];

	// Parameterised patterns
	if (/^[+]?\d+\s+armor$/.test(text)) return GEAR_TERMS.armor;
	if (/^[x\d]+\s*piercing$/.test(text))                   return GEAR_TERMS.piercing + (omitSteadingNote ? "" : PIERCING_STEADING_NOTE);
	if (/^[+]?\d+\s+damage$/.test(text))                    return GEAR_TERMS.damage;
	if (/^\d*\s*hours?$/.test(text))                        return GEAR_TERMS.hours;
	if (/^\d+\s*uses?$/.test(text))                         return GEAR_TERMS.uses;

	return null;
}

/**
 * Wrap the text content of a single <em> element with tooltip spans.
 * Handles three patterns:
 *   - Single term:        <em>forceful</em>
 *   - Comma-separated:    <em>close, messy</em>  or  <em>(close, messy)</em>
 *   - Slash-separated:    <em>near/far</em>
 */
function processEm(em) {
	// Skip any <em> that already contains child elements — those are complex HTML
	// structures (PBTA partials, nested formatting) we should not modify.
	if (em.childElementCount > 0) return;

	const rawText = em.textContent.trim();

	// Strip outer parens if present
	const hasParen = rawText.startsWith("(") && rawText.endsWith(")");
	const inner    = hasParen ? rawText.slice(1, -1) : rawText;

	// Determine separator (comma takes priority over slash)
	const sep = inner.includes(",") ? "," : inner.includes("/") ? "/" : null;

	// ── Single term ────────────────────────────────────────────────────────────
	if (!sep) {
		const desc = findGearTerm(inner);
		if (desc) {
			em.classList.add("stonetop-gear-term");
			em.dataset.tooltip = desc;
		}
		return;
	}

	// ── Multi-term (comma or slash separated) ──────────────────────────────────
	const parts    = inner.split(sep);
	// Resolve all terms in one pass — avoids calling findGearTerm twice per part.
	const resolved = parts.map(p => ({ raw: p, trimmed: p.trim(), desc: findGearTerm(p.trim()) }));
	if (!resolved.some(r => r.desc !== null)) return;

	const fragment = document.createDocumentFragment();
	if (hasParen) fragment.appendChild(document.createTextNode("("));

	resolved.forEach(({ raw: part, trimmed, desc }, i) => {
		const leading = part.match(/^\s*/)[0];

		if (desc) {
			if (leading) fragment.appendChild(document.createTextNode(leading));
			const span = document.createElement("span");
			span.className       = "stonetop-gear-term";
			span.dataset.tooltip = desc;
			span.textContent     = trimmed;
			fragment.appendChild(span);
		} else {
			fragment.appendChild(document.createTextNode(part));
		}

		if (i < resolved.length - 1) fragment.appendChild(document.createTextNode(sep));
	});

	if (hasParen) fragment.appendChild(document.createTextNode(")"));
	em.replaceChildren(fragment);
}

// The terms the book leaves upright in a tag list, so no <em> marks them: what is counted ("+1 damage",
// "2 piercing", "5 hours") and "ignores armor".
const UPRIGHT = String.raw`\+?\d+\s+(?:armor|damage)|[x\d]+\s+piercing|\d+\s+(?:hours?|uses?)|ignores armor`;

// In running text, only as a whole item of a list, between its commas and brackets: "take 2 damage and
// flee" is a sentence, not a tag.
const UPRIGHT_TERM = new RegExp(String.raw`(?<=(?:^|[(,;])\s*)(?:${UPRIGHT})(?=\s*(?:$|[),;]))`, "gi");
const WHOLE_UPRIGHT_TERM = new RegExp(`^(?:${UPRIGHT})$`, "i");

/** Whether `tag`, one whole item of a tag list, is a term the book sets upright. */
export const isUprightTerm = tag => WHOLE_UPRIGHT_TERM.test(tag);

// The editor fragment is the shared JOURNAL_EDITOR_SELECTOR, so it can't drift from the guard.
const SKIP_UPRIGHT = `.stonetop-gear-term, em, a, button, input, select, textarea, code, pre, ${JOURNAL_EDITOR_SELECTOR}`;

/**
 * Walk every <em> inside `target`, and the upright terms between them, and apply gear-term tooltips.
 * Safe to call multiple times; already-processed elements are skipped.
 *
 * Gated by the `hoverDescriptionsGearTags` setting (and the hover-descriptions master toggle), so every
 * caller honours the one switch. Pass a list to do several elements on one read of it: core builds a
 * document for each read of a client setting, and a character sheet has a tag line per gear row.
 * @param {Element|Iterable<Element>} target
 */
export function applyGearTermTooltips(target) {
	if (!getHoverDescriptionSetting("hoverDescriptionsGearTags")) return;
	for (const el of target.nodeType ? [target] : target) explainTerms(el);
}

function explainTerms(rootElement) {
	rootElement.querySelectorAll("em").forEach(em => {
		if (em.dataset.gearProcessed) return;
		// Leave <em>s inside a live editor untouched — wrapping the term there bakes the
		// tooltip span into the saved source (see journal-editor-guard.js).
		if (isInJournalEditor(em)) return;
		em.dataset.gearProcessed = "1";
		processEm(em);
	});
	replaceTextMatches(rootElement, {
		skip: SKIP_UPRIGHT,
		regex: UPRIGHT_TERM,
		render: ([text]) => {
			const span = document.createElement("span");
			span.className       = "stonetop-gear-term stonetop-gear-term--no-italic";
			span.dataset.tooltip = findGearTerm(text);
			span.textContent     = text;
			return span;
		},
	});
}
