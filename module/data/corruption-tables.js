// The corruption "gifts" and "marks" tables (Stonetop Book II, "The Things Below",
// p. 432, both on the "Corrupted being" page) and a pure calculator that folds a set of picks onto an existing
// monster's stats to produce a corrupted being (or an emanation).
//
// A corrupted being starts with the original NPC/monster's stats, then gains up to 3
// gifts and up to 3 marks and the "corrupted" tag (p. 432). Gifts are mostly mechanical
// (extra HP/armor, harder attacks, granted moves); marks are mostly narrative (added
// tags, special qualities, behavior notes). Kept Foundry-free so applyCorruption() is
// unit-testable in isolation, like computeMonster() in monster-builder.js.

import { bumpDamage } from "./bump-damage.js";
import { normalizeTags } from "./follower-build.js";
import { byId as _byId } from "./table-utils.js";

// ── Gifts (1d12) — p. 432 ─────────────────────────────────────────────────────
// Pick or roll up to 3. Mechanical deltas: hpDelta / armorSet / dieSteps / damageBonus /
// addTags (attack tags); flavor: tag (a monster tag), quality (a special quality line),
// move (a granted monsterMove).
export const GIFTS = [
	{ id: 1,  label: "A terrifying presence / aura / gaze", tag: "terrifying",
	  move: { name: "Loose its terrible presence", description: "Its aura, gaze, or presence is disturbing enough that facing it can require steeling yourself." } },
	{ id: 2,  label: "An ability to pass unnoticed (in certain conditions)", tag: "stealthy",
	  move: { name: "Pass unnoticed", description: "Go unseen and unheard, at least in certain conditions." } },
	{ id: 3,  label: "Immunity to certain harms (poison, disease, fire, cold, drowning…)",
	  quality: "immune to certain harms (poison, disease, fire, cold, drowning, etc.)" },
	{ id: 4,  label: "Mind games / false sensations, inflicted on others",
	  move: { name: "Play mind games", description: "Inflict false sensations, illusions, or confusion on others." } },
	{ id: 5,  label: "Minion(s) / spirit(s) / creature(s), always lurking or called up",
	  move: { name: "Call up its minions", description: "Lesser creatures or spirits are always lurking, or can be called up as needed." } },
	{ id: 6,  label: "Regeneration / rejuvenation / immortality", tag: "hardy",
	  move: { name: "Refuse to die", description: "Regenerate, rejuvenate, heal its wounds, and get back up." } },
	{ id: 7,  label: "Serendipity / luck / hexes / misfortune, bestowed on others",
	  move: { name: "Bestow luck or misfortune", description: "Grant serendipity and luck, or lay hexes and misfortune, on others." } },
	{ id: 8,  label: "Some power to torment / bind / harm at range",
	  move: { name: "Reach out to torment", description: "Torment, bind, or harm a victim from a distance." } },
	{ id: 9,  label: "Transformation / mutation / growth",
	  move: { name: "Transform and grow", description: "Transform, mutate, or grow, reshaping itself or its victims." } },
	{ id: 10, label: "Uncanny insight / inexplicable knowledge",
	  move: { name: "Reveal uncanny insight", description: "Show inexplicable knowledge or uncanny insight into someone or something." } },
	{ id: 11, label: "Unnatural resilience (Armor 4 except vs. bronze, +4 HP)", tag: "hardy",
	  armorSet: 4, hpDelta: 4, quality: "unnatural resilience: Armor 4, but 0 vs. bronze",
	  // A being already above Armor 4 keeps its own armor, so its line must not claim Armor 4.
	  qualityIfArmorKept: "unnatural resilience: 0 vs. bronze" },
	{ id: 12, label: "Vicious / terrible / mighty physical attacks", tag: "vicious",
	  damageBonus: 2, addTags: ["forceful"] },
];

// ── Marks (1d12), p. 432 (beside the gifts on the corrupted-being page) ─────────
// Pick or roll up to 3. Mostly narrative: added tags, special qualities, and notes on
// how the being has changed. Two are mechanical enough to be qualities (contagion, bronze).
export const MARKS = [
	{ id: 1,  label: "Contagion / pollution / transmission of their corruption",
	  quality: "its corruption is contagious, spread by touch, blood, or proximity" },
	{ id: 2,  label: "Compulsions (per whispers and visions)",
	  note: "subject to compulsions, per whispers and visions" },
	{ id: 3,  label: "Intolerance (to something natural / pure / sacred)",
	  note: "intolerant of something natural, pure, or sacred" },
	{ id: 4,  label: "Nightmares / visions / hallucinations",
	  note: "plagued by nightmares, visions, or hallucinations" },
	{ id: 5,  label: "Physical mutations (scales, reptilian eyes, claws, warped limbs…)",
	  note: "physically mutated: scales, reptilian eyes, claws, warped limbs, etc." },
	{ id: 6,  label: "Some sort of taboo (can't cross a line of salt, can't lie…)",
	  note: "bound by a taboo (can't cross a line of salt, can't lie, etc.)" },
	{ id: 7,  label: "Strange appetites / needs / fascinations",
	  note: "driven by strange appetites, needs, or fascinations" },
	{ id: 8,  label: "Unhealthy / unnatural appearance",
	  note: "an unhealthy, unnatural appearance" },
	{ id: 9,  label: "Unwholesome presence (puts children / natural beasts on edge)",
	  note: "an unwholesome presence that puts children and natural beasts on edge" },
	{ id: 10, label: "Unnatural signs (no shadow, no reflection, aura of cold…)",
	  note: "marked by unnatural signs: no shadow, no reflection, an aura of cold, etc." },
	{ id: 11, label: "Vulnerability to bronze (its touch burns, its presence distracts)",
	  quality: "vulnerable to bronze: its touch burns, its presence distracts" },
	{ id: 12, label: "Wounds that heal slowly (but they regain HP normally)",
	  note: "its wounds heal slowly, though it regains HP normally" },
];

// A sensible default stat block for an emanation created from scratch (no source monster),
// modeled on the book's examples (Hand of Daagon, Voice of the Eternal Maw, p. 437):
// solitary, terrifying, Armor 4 (resilience) 0 vs. bronze, a d10 attack that ignores armor.
export const EMANATION_BASE = {
	hp: 19,
	armorValue: 4,
	armorSource: "resilience",
	damageValue: "d10 (ignores armor)",
	rollFormula: "d10",
	tags: ["solitary", "terrifying"],
	qualities: "Armor 0 vs. bronze",
	instinct: "",
};

// The bronze clause the resilience gift and the emanation base both carry. A stat block says it
// once: the base already IS that resilience, so taking the gift on top must not print it twice.
const _BRONZE_ARMOR = /\b0 vs\.? bronze\b/i;

/** Split a tag line (array or comma string) into a clean, lowercased, de-duped list.
 *  Reuses the shared normalizeTags (trim + case-insensitive de-dup) and lowercases the
 *  result, since corrupted-being tags are matched and stored lowercase. */
const _normTags = (tags) => normalizeTags(tags).map(t => t.toLowerCase());

/**
 * Fold corruption picks onto a base stat block, producing the corrupted being's stats.
 *
 * @param {object} base  the source monster's stats: { hp, armorValue, armorSource,
 *   damageValue, rollFormula, tags (array|string), qualities (string), instinct }
 * @param {object} picks { gifts: number[], marks: number[], addEmanation?: boolean }
 * @returns {{
 *   hp:number, armorValue:number, armorSource:string,
 *   damageValue:string, rollFormula:string,
 *   tags:string[], qualities:string[], notes:string[],
 *   moves:{name:string, description:string}[]
 * }}
 */
export function applyCorruption(base = {}, picks = {}) {
	// Each gift or mark counts once however often its id is passed ("11" and 11 are one pick),
	// so a repeated id can't stack +4 HP or +2 damage twice.
	const defs = (table, ids) => [...new Set([...(ids ?? [])].map(String))].map(id => _byId(table, id)).filter(Boolean);
	const giftDefs = defs(GIFTS, picks.gifts);
	const markDefs = defs(MARKS, picks.marks);

	let hp = Number(base.hp) || 0;
	let armorValue = Number(base.armorValue) || 0;
	let armorSource = String(base.armorSource ?? "");
	let dieSteps = 0;
	let damageBonus = 0;
	const addTags = [];
	const extraTags = [];
	const qualities = [];
	const notes = [];
	const moves = [];

	for (const g of giftDefs) {
		if (g.hpDelta) hp += g.hpDelta;
		let quality = g.quality;
		if (typeof g.armorSet === "number") {
			if (g.armorSet > armorValue) {
				armorValue = g.armorSet;
				if (!/resil/i.test(armorSource)) armorSource = armorSource ? `${armorSource}, resilience` : "resilience";
			} else if (g.qualityIfArmorKept) {
				// The being's own armor already meets the gift's: only the bronze clause is new.
				quality = g.qualityIfArmorKept;
			}
		}
		if (g.dieSteps) dieSteps += g.dieSteps;
		if (g.damageBonus) damageBonus += g.damageBonus;
		if (Array.isArray(g.addTags)) addTags.push(...g.addTags);
		if (g.tag) extraTags.push(g.tag);
		if (quality) qualities.push(quality);
		if (g.move) moves.push(g.move);
	}
	for (const m of markDefs) {
		if (m.tag) extraTags.push(m.tag);
		if (m.quality) qualities.push(m.quality);
		if (m.note) notes.push(m.note);
		if (m.move) moves.push(m.move);
	}

	const dmg = bumpDamage(base.damageValue, base.rollFormula, { dieSteps, damageBonus, addTags });

	// Tag line: base tags + gift/mark tags + always "corrupted" (+ "emanation" when asked).
	const tags = _normTags([
		..._normTags(base.tags),
		...extraTags,
		"corrupted",
		...(picks.addEmanation ? ["emanation"] : []),
	]);

	// Qualities: base quality lines (split on ; or newline) + gift/mark quality lines.
	const allQualities = String(base.qualities ?? "").split(/[;\n]/).map(s => s.trim()).filter(Boolean);
	for (const q of qualities) {
		if (allQualities.some(x => x.toLowerCase() === q.toLowerCase())) continue;
		if (_BRONZE_ARMOR.test(q) && allQualities.some(x => _BRONZE_ARMOR.test(x))) continue;
		allQualities.push(q);
	}

	return {
		hp: Math.max(1, hp),
		armorValue,
		armorSource,
		damageValue: dmg.damageValue,
		rollFormula: dmg.rollFormula,
		tags,
		qualities: allQualities,
		notes,
		moves,
	};
}
