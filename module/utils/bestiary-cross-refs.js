// Enriches read-mode bestiary prose with two passes:
//
//   1. Creature cross-links — wraps any creature name that resolves to a sheet
//      (via the monster-ref index) in <a class="stonetop-monster-ref">, carrying
//      a `data-tooltip` of that creature's concept (hover) and a `data-uuid`
//      (click opens its sheet — handled by the render hook).
//   2. Gear-tag tooltips — wraps known gear terms that appear inside a (...) tag
//      group in <span class="stonetop-gear-term"> with a `data-tooltip`. Limiting
//      to parentheses avoids tagging ordinary prose words ("by hand", "up close").
//
// Both operate on text nodes only and skip content already inside links, code,
// inputs, or a prior wrapper, so the passes compose and re-runs are idempotent.

import { findGearTerm } from "./gear-term-tooltips.js";
import { replaceTextMatches } from "./text-nodes.js";
import {
	buildMonsterRefIndex,
	getMonsterRefRegex,
	lookupMonsterRef,
	creatureDisplayName,
} from "../bestiary/monster-ref-index.js";

// Each pass steps over the other's output, so they compose and a re-run is idempotent.
const SKIP = "a, code, pre, button, textarea, input, select, option, label, "
	+ '[contenteditable]:not([contenteditable="false"]), .stonetop-gear-term, .stonetop-monster-ref';

// ── Pass 1: creature cross-links ───────────────────────────────────────────
function _linkCreatureNames(root, selfNorm) {
	const regex = getMonsterRefRegex();
	if (!regex) return;
	replaceTextMatches(root, {
		skip: SKIP,
		regex,
		render: match => {
			const rec = lookupMonsterRef(match[1]);
			if (!rec) return null;
			if (selfNorm && rec.name.toLowerCase() === selfNorm) return null; // don't self-link
			const a = document.createElement("a");
			a.className = "stonetop-monster-ref";
			a.dataset.uuid = rec.uuid;
			if (rec.concept) a.dataset.tooltip = rec.concept;
			a.textContent = match[0]; // includes any matched trailing "s"
			return a;
		},
	});
}

// ── Pass 2: gear-tag tooltips inside parentheses ───────────────────────────
function _tagGearParens(root) {
	replaceTextMatches(root, {
		skip:   SKIP,
		regex:  /\(([^()]*)\)/g,
		render: match => {
			const parts = match[1].split(",").map(_gearTag);
			if (parts.every(part => typeof part === "string")) return null;
			return ["(", ...parts.flatMap((part, i) => (i ? [",", part] : [part])), ")"];
		},
	});
}

/** One comma-separated part of a paren group: its tooltip span behind its leading space, else the text as it was. */
function _gearTag(raw) {
	const trimmed = raw.trim();
	const desc = findGearTerm(trimmed, { omitSteadingNote: true });
	if (!desc) return raw;
	const span = document.createElement("span");
	// Tags italicise (see .stonetop-gear-term), but "n piercing" stays upright.
	span.className = /piercing\b/i.test(trimmed)
		? "stonetop-gear-term stonetop-gear-term--no-italic"
		: "stonetop-gear-term";
	span.dataset.tooltip = desc;
	span.textContent = trimmed;
	return [raw.match(/^\s*/)[0], span];
}

/** Ensure the creature index is built (and cached). */
export async function ensureMonsterRefIndex() {
	return buildMonsterRefIndex();
}

/**
 * Enrich one prose element in place. Synchronous — call ensureMonsterRefIndex()
 * once beforehand if you want creature links (otherwise only gear tags apply).
 */
export function enrichBestiaryElement(el, { selfName = "", monsterRefs = true, gearTags = true } = {}) {
	if (!el) return;
	if (monsterRefs) _linkCreatureNames(el, creatureDisplayName(selfName).toLowerCase());
	if (gearTags) _tagGearParens(el);
}
