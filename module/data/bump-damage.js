// Stepping a printed damage line: a die size, a flat bonus, attack tags. Shared by the corrupted being
// (corruption-tables.js) and a stat block's "Choices to make" (actors/monster/monster-choice-plan.js).
// Foundry-free, so it is tested on its own.

import { stepDie, DAMAGE_DIE_RE } from "../utils/damage-die.js";
import { splitMonsterAttackProse } from "../utils/damage.js";
import { normalizeTags } from "./follower-build.js";
import { signedBonus } from "./table-utils.js";

/** Append attack tags into an attack's LAST "(...)" tag list (or add one), de-duping
 *  case-insensitively both against the list and among the new tags themselves. The last list
 *  rather than a trailing one, so "d8 (hand) w/advantage" keeps a single list. */
function _appendTags(prose, addTags) {
	const tags = normalizeTags(addTags ?? []);
	const p = String(prose ?? "").trim();
	if (!tags.length) return p;
	const lists = [...p.matchAll(/\(([^)]*)\)/g)];
	const last = lists[lists.length - 1];
	if (last) {
		const merged = normalizeTags([...last[1].split(","), ...tags]);
		return `${p.slice(0, last.index)}(${merged.join(", ")})${p.slice(last.index + last[0].length)}`;
	}
	return p ? `${p} (${tags.join(", ")})` : `(${tags.join(", ")})`;
}

/** A die expression's parts: count ("" or "2"), size, and a signed bonus that may be spaced. */
const _DIE_PARTS_RE = /^(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?$/i;

/** Step one die expression ("2d6", "d8 - 1", "d10+5") and add to its bonus. The dice count is
 *  kept, the bonus is read only from the expression itself, and the result is printed unspaced. */
function _stepFormula(token, dieSteps, damageBonus) {
	const m = _DIE_PARTS_RE.exec(String(token ?? "").trim());
	if (!m) return String(token ?? "");
	const oldBonus = m[3] ? (m[3] === "-" ? -1 : 1) * parseInt(m[4], 10) : 0;
	return `${m[1]}${stepDie(`d${m[2]}`, dieSteps)}${signedBonus(oldBonus + damageBonus)}`;
}

/**
 * Step a damage line's die and/or bonus and splice in extra attack tags, for EVERY attack the
 * line prints ("trample d10+5 (...), crushing hands d10+5 (...), or hurled object d10+5 (...)"
 * all gain the gift). The line is split with the same reader the stat-block sheet uses
 * (splitMonsterAttackProse), and each attack is rewritten in place, so the book's own separators
 * survive. `rollFormula` is stepped on its own; when it is blank it takes the first printed
 * attack's stepped die. A line with one printed die and a formula beside it is redrawn from the
 * formula, so the shown die always matches the rolled one.
 * @returns {{ damageValue: string, rollFormula: string }}
 */
export function bumpDamage(damageValue = "", rollFormula = "", { dieSteps = 0, damageBonus = 0, addTags = [] } = {}) {
	const rf = String(rollFormula ?? "").trim();
	const dv = String(damageValue ?? "").trim();
	const step = token => _stepFormula(token, dieSteps, damageBonus);
	const rfDie = rf.match(DAMAGE_DIE_RE)?.[0] ?? "";
	const steppedRf = rfDie ? rf.replace(rfDie, step(rfDie)) : rf;

	const attacks = splitMonsterAttackProse(dv);
	const armed = attacks.filter(a => DAMAGE_DIE_RE.test(a));
	if (!armed.length) {
		// No die printed: nothing in the prose to step. A formula-only die is stepped and printed
		// after the words, so the line still says what is rolled; the tags go on the line.
		const prose = rfDie ? (dv ? `${dv} ${steppedRf}` : steppedRf) : dv;
		return { damageValue: _appendTags(prose, addTags), rollFormula: steppedRf };
	}

	const lone = armed.length === 1 && rfDie;
	let out = "";
	let cursor = 0;
	for (const attack of attacks) {
		const at = dv.indexOf(attack, cursor);
		if (at < 0) continue;
		const token = attack.match(DAMAGE_DIE_RE)?.[0];
		let bumped = token ? attack.replace(token, step(lone ? rfDie : token)) : attack;
		// A die-less name ("none", "by weapon") is not an attack and takes no tags; one with its
		// own tag list is.
		if (token || /\([^)]*\)/.test(attack)) bumped = _appendTags(bumped, addTags);
		out += dv.slice(cursor, at) + bumped;
		cursor = at + attack.length;
	}
	out += dv.slice(cursor);
	const newFormula = rfDie ? steppedRf : step(armed[0].match(DAMAGE_DIE_RE)[0]);
	return { damageValue: out, rollFormula: newFormula };
}
