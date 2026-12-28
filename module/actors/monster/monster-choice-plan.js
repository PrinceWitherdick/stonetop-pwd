// What answering one of a stat block's open decisions writes (data/monster-choices.js has the list).
//
// PURE: it reads a monster as plain data and returns the update, so the suite can ask it directly and
// the sheet (StonetopMonsterSheet) only has to send what it is handed.
//
// THE ANSWER IS KEPT ON THE ACTOR, with the paths it wrote: `flags.<system>.monsterChoices.<key>`.
// Two readers need it. The strip, so an answered line is not asked again. And the per-version refresh
// (migration/bestiary-refresh.js), which resets a field still holding a value the pack once shipped:
// an Adventurer the GM gave "armor and a shield" holds Armor 2, which IS a value the pack once
// shipped, and without the record the next release would quietly set it back to 1.

import { bumpDamage } from "../../data/bump-damage.js";
import { editTagList } from "../../data/follower-build.js";
import { monsterTokenSize } from "../../data/monster-builder.js";
import { monsterChoiceList } from "../../data/monster-choices.js";
import { valueAt } from "../../migration/superseded-values.js";
import { SYSTEM_ID } from "../../system-id.js";
import { escHtml } from "../../utils/strings.js";

/** The flag the answers are kept under. */
export const CHOICES_FLAG = "monsterChoices";

/** The answers a monster holds: `{ [key]: { answer, paths } }`. */
export function choiceAnswers(actor) {
	return actor?.flags?.[SYSTEM_ID]?.[CHOICES_FLAG] ?? {};
}

/**
 * The decisions of pack stat block `packId` still on the strip: not answered or dismissed, or answered
 * but one the book has you settle again (`repeat`, a vortex's size) and not dismissed.
 */
export function pendingChoices(packId, actor) {
	const done = choiceAnswers(actor);
	return monsterChoiceList(packId).filter(choice => !(choice.key in done)
		|| (choice.repeat && done[choice.key]?.answer != null && !done[choice.key].dismissed));
}

/**
 * What dismissing a line stores. A line never answered leaves the stat block as printed; one answered
 * already keeps its answer and the paths it wrote, or the refresh would take those fields back.
 */
export function dismissedAnswer(actor, choice) {
	const held = choiceAnswers(actor)[choice.key];
	return held ? { ...held, dismissed: true } : { answer: null, paths: [] };
}

/**
 * The strip's lines as the template draws them. `drafts` is what the GM has picked, ticked or typed
 * and not set yet, by key: setting one line redraws the sheet, and the others must come back as they
 * stood. A line asked again opens on its last answer.
 */
export function choiceRows(packId, actor, drafts = {}) {
	const held = choiceAnswers(actor);
	return pendingChoices(packId, actor).map(choice => {
		const value = drafts[choice.key] ?? held[choice.key]?.answer ?? null;
		const chosen = new Set([value].flat());
		return {
			...choice,
			answered: choice.key in held,
			value: choice.kind === "text" ? value ?? "" : null,
			options: choice.options?.map(option => ({ ...option, chosen: chosen.has(option.id) })),
		};
	});
}

/** Every field an answered choice wrote, which the refresh must leave as the GM set it. */
export function decidedPaths(actor) {
	return new Set(Object.values(choiceAnswers(actor)).flatMap(a => a?.paths ?? []));
}

const HP = "system.attributes.hp.value";
const HP_MAX = "system.attributes.hp.max";
const ARMOR = "system.attributes.armor.value";
const ARMOR_SOURCE = "system.attributes.armor.source";
const DAMAGE = "system.attributes.damage.value";
const DAMAGE_FORMULA = "system.attributes.damage.rollFormula";
const INSTINCT = "system.attributes.instinct.value";
const TAGS = "system.tags";
const QUALITIES = "system.qualities";

/** The damage line and its formula after one effect's `damage` part, as an update. */
function damageAfter(line, formula, change) {
	if (change.value !== undefined) return { [DAMAGE]: change.value, [DAMAGE_FORMULA]: change.formula ?? formula };
	// A swapped die goes in as the formula, which bumpDamage redraws a line's one printed die from.
	const bumped = bumpDamage(line, change.die ?? formula, { dieSteps: change.step, damageBonus: change.plus, addTags: change.tags });
	return { [DAMAGE]: bumped.damageValue, [DAMAGE_FORMULA]: bumped.rollFormula };
}

/** An effect with what the GM typed put in place of every {text}. */
function withText(effect, text) {
	const fill = v => (typeof v === "string" ? v.replaceAll("{text}", text)
		: Array.isArray(v) ? v.map(fill)
			: v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v);
	return fill(effect);
}

/**
 * What answering `choice` with `answer` writes to `actor`.
 *
 * @param {object} actor   the monster, as data: `system`, `items`
 * @param {object} choice  one entry of its list
 * @param {string|string[]} answer  an option id ("one"), option ids ("many"), or the words typed ("text")
 * @returns {{ update: object, moves: object[], stored: { answer, paths: string[] } } | { error: string }}
 *   `update` is `{ path: value }` for the actor; `moves` are the monsterMove items to create; `stored`
 *   is what to keep under the choice's key. `error` is a sentence for the GM, and nothing is written.
 */
export function planChoice(actor, choice, answer) {
	let effects;
	if (choice.kind === "text") {
		const text = String(answer ?? "").trim();
		if (!text) return { error: "Write something first." };
		effects = [withText(choice.effect, text)];
		answer = text;
	} else {
		const ids = (Array.isArray(answer) ? answer : [answer]).filter(Boolean);
		const picked = choice.options.filter(o => ids.includes(o.id));
		if (!picked.length) return { error: "Pick one first." };
		if (choice.kind === "many" && choice.max && picked.length > choice.max) return { error: `Pick no more than ${choice.max}.` };
		effects = picked.map(o => o.effect ?? {});
		answer = choice.kind === "many" ? picked.map(o => o.id) : picked[0].id;
	}

	const update = {};
	// Each effect works from what the ones before it wrote.
	const read = path => update[path] ?? valueAt(actor, path);
	const editTags = (action, tags) => { update[TAGS] = editTagList(read(TAGS), action, tags.join(",")).join(", "); };
	const instincts = [];
	const moves = [];
	const held = new Set((actor.items ?? []).map(i => String(i.name).trim().toLowerCase()));

	for (const effect of effects) {
		if (effect.hp !== undefined) {
			const was = Number(read(HP) ?? 0);
			const wasMax = Number(read(HP_MAX) ?? 0);
			const max = typeof effect.hp === "string" ? wasMax + Number(effect.hp) : effect.hp;
			// An unhurt monster stays unhurt at its new size; a hurt one keeps its wounds.
			update[HP] = was === wasMax ? max : Math.min(was, max);
			update[HP_MAX] = max;
		}
		if (effect.armor) {
			update[ARMOR] = effect.armor.value;
			update[ARMOR_SOURCE] = effect.armor.source ?? "";
		}
		if (effect.damage) Object.assign(update, damageAfter(read(DAMAGE) ?? "", read(DAMAGE_FORMULA) ?? "", effect.damage));
		if (effect.instinct) instincts.push(effect.instinct);
		if (effect.dropTags) editTags("remove", effect.dropTags);
		if (effect.tags) editTags("add", effect.tags);
		for (const sentence of effect.qualities ?? []) update[QUALITIES] = `${read(QUALITIES) ?? ""}<p>${escHtml(sentence)}</p>`;
		for (const move of effect.moves ?? []) {
			const { name, rollFormula = "" } = typeof move === "string" ? { name: move } : move;
			if (held.has(name.trim().toLowerCase())) continue;
			held.add(name.trim().toLowerCase());
			moves.push({ name, type: "monsterMove", img: "icons/svg/sword.svg", system: { description: "", rollFormula } });
		}
		Object.assign(update, effect.set ?? {});
	}
	if (instincts.length) update[INSTINCT] = instincts.join(", and ");

	// Current HP is play, not the stat block, so it is not a path the refresh would ever touch.
	const paths = Object.keys(update).filter(path => path !== HP);
	return { update, moves, stored: { answer, paths } };
}

/**
 * The footprint a token takes when its monster's size changes, or null to leave it alone: the two sizes
 * stand on the same squares, or the token is not the one `was` gives, so somebody set it by hand.
 *
 * @param {object} token  a prototype token or a placed one
 * @param {string} was    the monster's `system.size` before the answer
 * @param {string} now    and after it
 */
export function tokenFootprint(token, was, now) {
	const held = monsterTokenSize(was);
	const want = monsterTokenSize(now);
	if (want === held || Number(token?.width ?? 1) !== held || Number(token?.height ?? 1) !== held) return null;
	return { width: want, height: want, depth: want };
}

/** The option a die face lands on, or null for a face with none (the choice's `again`). */
export function optionForFace(choice, face) {
	return choice.options?.find(o => o.faces?.includes(face)) ?? null;
}
