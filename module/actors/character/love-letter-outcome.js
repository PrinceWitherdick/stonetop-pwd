// What came of a love letter: the roll, the tier it landed on, and what was picked from the
// letter's list. Kept on the letter itself (LOVE_LETTER_OUTCOME_FLAG) so the Moves tab's Past
// letters fold can show it for as long as the letter is kept, whatever happens to the chat log.
//
// The outcome is READ OFF THE LETTER'S CHAT CARD, not off the roll. The card is where a result
// goes on changing after the dice: a GM's Shift Up/Down, a Burn Brightly, and every option ticked
// on its list all land there. So resolving records the card as it stands, and syncLoveLetterOutcome
// records it again on each later change, for as long as the card exists.
//
// Guarded by tests/actors/character/love-letter-outcome.test.js.

import { STONETOP_SCOPE } from "./StonetopFlags.js";
import { isLoveLetter, isResolvedLoveLetter, isDraftLoveLetter, LOVE_LETTER_OUTCOME_FLAG } from "./love-letters.js";
import { cardCountedTier, cardTotal, outcomeTier } from "../../utils/counted-tier.js";
import { TIER_KEYS, TIER_LABELS, pickLeadText } from "../../utils/move-results.js";
import { normalizeRollType } from "../../utils/roll-types.js";
import { speakerActor } from "../../utils/speaker-actor.js";

// The flag holds { messageId, at, total?, tier?, picks? }: `at` is the card's timestamp; the last three are
// only on a rolled letter's outcome.
const OUTCOME_PATH = `flags.${STONETOP_SCOPE}.${LOVE_LETTER_OUTCOME_FLAG}`;

// The flag the roll card keeps its ticked options under (stonetop.js#_chatWireRollCardPicks).
const PICKS_FLAG = "pickChecked";

/** The outcome recorded on a letter, or null. */
export function loveLetterOutcome(item) {
	const outcome = item?.flags?.[STONETOP_SCOPE]?.[LOVE_LETTER_OUTCOME_FLAG];
	return outcome && typeof outcome === "object" ? outcome : null;
}

const pickCount = (item, tier) => Math.max(0, Math.trunc(Number(item?.system?.moveResults?.[tier]?.pick)) || 0);
const pickPool = (item) => (Array.isArray(item?.system?.pickOptions) ? item.system.pickOptions.filter(Boolean) : []);

// The options taken from the letter's list, as the card shows them ticked. The card's boxes are
// indexed in the pool's own order (roll-engine.js#pickListsHtml: a shared pool renders once).
// A card nobody has ticked shows every box ticked when the tier grants the whole list
// (pick-tally.js#grantsWholeList), and none otherwise; a tier that picks nothing has no list.
function pickedOptions(item, message, tier) {
	const pool = pickPool(item);
	const count = pickCount(item, tier);
	if (!pool.length || !count) return [];
	const saved = message?.getFlag?.(STONETOP_SCOPE, PICKS_FLAG) ?? [];
	if (!saved.length) return count >= pool.length ? pool : [];
	return pool.filter((_, index) => !!saved[index]);
}

/**
 * The outcome a letter's chat card shows right now. A letter with a roll gets the card's total,
 * the tier that total counts as (a 6- treated as a 7-9 is a 7-9), and the ticked options; a
 * read-aloud letter gets only when it was read.
 */
export function loveLetterOutcomeFromCard(item, message) {
	const outcome = { messageId: message?.id ?? null, at: Number(message?.timestamp) || Date.now() };
	const total = normalizeRollType(item?.system?.rollType) ? cardTotal(message) : null;
	if (total == null) return outcome;
	const tier = outcomeTier(cardCountedTier(message, total, STONETOP_SCOPE));
	return { ...outcome, total, tier, picks: pickedOptions(item, message, tier) };
}

/**
 * The newest chat card posted for this letter: stamped with the letter's name (StonetopItem#roll)
 * and spoken by its character. `skip` is the ids of the cards that were already in the log, so a
 * resolve finds the card it just posted and never an earlier roll of a resent letter.
 */
export function findLoveLetterCard(item, actor, { messages = globalThis.game?.messages?.contents ?? [], skip = null } = {}) {
	for (let i = messages.length - 1; i >= 0; i--) {
		const message = messages[i];
		if (skip?.has(message?.id)) continue;
		if (message?.getFlag?.(STONETOP_SCOPE, "move") !== item?.name) continue;
		if (message?.speaker?.actor !== actor?.id) continue;
		return message;
	}
	return null;
}

/** The update that records `outcome` on a letter (null clears it). */
export function loveLetterOutcomeUpdate(outcome) {
	// Cleared by key removal: a merged-in null would leave the old picks behind it.
	return outcome ? { [OUTCOME_PATH]: outcome } : { [`flags.${STONETOP_SCOPE}.-=${LOVE_LETTER_OUTCOME_FLAG}`]: null };
}

const sameOutcome = (a, b) => a?.messageId === b?.messageId && (a?.total ?? null) === (b?.total ?? null)
	&& (a?.tier ?? null) === (b?.tier ?? null) && JSON.stringify(a?.picks ?? []) === JSON.stringify(b?.picks ?? []);

/**
 * Keep a letter's recorded outcome in step with its card (the updateChatMessage hook). Every
 * client hears the change, so exactly one writes: the card's author when they are here and own the
 * character (a player ticking their own options), else the active GM.
 */
export async function syncLoveLetterOutcome(message) {
	const actor = speakerActor(message);
	if (actor?.type !== "character") return;
	const item = [...(actor.items ?? [])].find(i => isLoveLetter(i) && loveLetterOutcome(i)?.messageId === message.id);
	if (!item) return;
	const author = message.author;
	const writer = author?.active && actor.testUserPermission?.(author, "OWNER") ? author : globalThis.game?.users?.activeGM;
	if (!writer || writer.id !== globalThis.game?.user?.id) return;
	const outcome = loveLetterOutcomeFromCard(item, message);
	if (sameOutcome(outcome, loveLetterOutcome(item))) return;
	try {
		await item.update(loveLetterOutcomeUpdate(outcome));
	} catch (err) {
		console.error("Stonetop | Love letter: could not record the outcome", err);
	}
}

/**
 * Letters resolved before outcomes were recorded: give each the outcome its card still shows, if
 * the card is still in the log. Run once by the active GM at ready; a letter whose card is gone
 * stays as it is, and is shown as resolved with no outcome.
 */
export async function backfillLoveLetterOutcomes(actors = globalThis.game?.actors ?? []) {
	if (!globalThis.game?.users?.activeGM?.isSelf) return;
	for (const actor of actors) {
		if (actor?.type !== "character") continue;
		for (const item of actor.items ?? []) {
			if (!isLoveLetter(item) || !isResolvedLoveLetter(item) || isDraftLoveLetter(item) || loveLetterOutcome(item)) continue;
			const card = findLoveLetterCard(item, actor);
			if (!card) continue;
			try {
				await item.update(loveLetterOutcomeUpdate(loveLetterOutcomeFromCard(item, card)));
			} catch (err) {
				console.error("Stonetop | Love letter: could not record a past outcome", err);
			}
		}
	}
}

/**
 * Every sent letter in the world, for the GM's "All letters" list in the writing window: one
 * group per character that has any, in `actors` order, each with its letters newest first as
 * { item, resolved, outcome } (`outcome` is loveLetterOutcomeView's, null while it waits or when
 * none was recorded). Drafts are left out: the window lists those on their own.
 *
 * Read off the sheets each time, never copied, so the list cannot fall out of step with them.
 */
export function allLoveLetters(actors = globalThis.game?.actors ?? []) {
	const groups = [];
	// When a letter was last in play: answered, else sent, else (before the sent stamp) written.
	const when = row => Number(row.outcome?.at ?? row.item.flags?.[STONETOP_SCOPE]?.loveLetterSentAt ?? row.item._stats?.createdTime) || 0;
	for (const actor of actors) {
		if (actor?.type !== "character") continue;
		const letters = [...(actor.items ?? [])]
			.filter(item => isLoveLetter(item) && !isDraftLoveLetter(item))
			.map(item => ({ item, resolved: isResolvedLoveLetter(item), outcome: loveLetterOutcomeView(item) }))
			.sort((a, b) => when(b) - when(a));
		if (letters.length) groups.push({ actor, letters });
	}
	return groups;
}

/**
 * The outcome as the Moves tab prints it, or null for a letter with none recorded:
 * { rolled, tier, tierLabel, total, text, picks, at }. `text` is the rolled tier's own words from
 * the letter ("Pick 1 from the list below. …"); `labels` is pickLeadText's wording, the reader
 * window's own unless handed in.
 */
export function loveLetterOutcomeView(item, labels = null) {
	const L = key => globalThis.game?.i18n?.localize?.(`stonetop.character.moves.loveLetter.${key}`);
	labels ??= { pick: L("pickLabel") ?? "Pick", fromList: L("pickFromList") ?? "from the list below" };
	const outcome = loveLetterOutcome(item);
	if (!outcome) return null;
	const at = Number(outcome.at) || null;
	if (!TIER_KEYS.includes(outcome.tier)) return { rolled: false, at, picks: [] };
	const row = item?.system?.moveResults?.[outcome.tier] ?? {};
	const lead = pickLeadText(row.pick, pickPool(item).length > 0, labels);
	const prose = String(row.value ?? "").trim();
	return {
		rolled: true,
		tier: outcome.tier,
		tierLabel: TIER_LABELS[outcome.tier],
		total: outcome.total ?? null,
		text: lead && prose ? `${lead}. ${prose}` : lead || prose,
		picks: Array.isArray(outcome.picks) ? outcome.picks.map(String) : [],
		at,
	};
}
