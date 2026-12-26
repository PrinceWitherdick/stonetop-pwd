// Healer's Arts (The Blessed), as it lands on someone else's Recover.
//
// "When someone Recovers under your care, they recover (extra) HP equal to your WIS. If you also
//  spend 1 Stock, they heal an extra 5 HP and their wounds/injuries are stabilized."
//
// The move belongs to the CARER and the Recover to the PATIENT, who may be different characters with
// different players. So the Recover window asks who is tending them, reads the carer's WIS, and offers
// the Stock out of the carer's own purses (StonetopCharacter#stockSources / #spendStock, the one reader
// and the one payer). "Someone" includes the carer: a Blessed can tend their own Recover.
//
// WHO PAYS, AND WHO DECIDES. "If you also spend 1 Stock": the Stock is the CARER's, and so is the
// choice to spend it. When the patient's player is the one who would be asked anyway (carerStockAnswerer:
// the carer's assigned player, the GM with none of the carer's players online, or the only one there),
// they are the one deciding, and the Stock is spent right there (spendsCarerStockDirectly). Merely owning
// the carer is not enough, at a table where everyone owns every sheet. When not, the patient's
// player can only ASK: a User query goes to the carer's own player (hooks/DeathsDoorPrompt.js#
// autoOpenUserId over the carer's non-GM owners), who is shown who is asking and what it costs and
// answers with their own purse, paid by their own StonetopCharacter#spendStock. With none of the
// carer's players online the ask falls back to the primary GM, who gets the same question. The
// answering side checks that the asker owns the PATIENT and that the carer really has Healer's Arts
// learned, and spends nothing else.
//
// A NO IS NOT A FAILURE. A carer who keeps their Stock (or closes the window, or never answers) still
// tends the Recover: it goes ahead with their WIS and without the 5 HP and the stabilizing, and the
// patient's player and the chat card are told so. With nobody at all to ask, the window says so and
// offers the Recover without the Stock.

import { learnedHolders, ownsLearnedMoveNamed } from "./owns-move.js";
import { payableStockSources, mustAskStockSource, stockReceipt } from "./stock-cost.js";
import { askStockSource } from "./ask-stock-source.js";
import { autoOpenUserId, ownerUsers } from "../../hooks/DeathsDoorPrompt.js";
import { OWNER_ASK_MS, spendOrAskOwner, answerOwnerAsk, tooLate, gmAnswersNote } from "../../utils/owner-ask.js";
import { escHtml } from "../../utils/strings.js";
import { isOutOfPlaySafe, isUnliving, recoveredHpTo } from "./deaths-door-actor.js";
import { expeditionUnderwayFor } from "../../campaign/level-up-at-home.js";
import { DEATHS_DOOR_STATE } from "./deaths-door.js";
import { STONETOP_SCOPE } from "./StonetopFlags.js";
import { sameGround } from "../../tutorial/practice.js";

export const HEALERS_ARTS = "Healer's Arts";
/** The move's price: "If you also spend 1 Stock". */
export const HEALERS_ARTS_STOCK = 1;
/** What that Stock buys: "they heal an extra 5 HP". */
export const HEALERS_ARTS_STOCK_HP = 5;
/** The User query a patient's player sends when they do not own the carer (see the header). */
export const HEALERS_ARTS_QUERY = "stonetop.healersArtsStock";
/** How long the patient's player waits for the carer's answer (utils/owner-ask.js, shared with supply-payer.js). */
export const HEALERS_ARTS_ASK_MS = OWNER_ASK_MS;

/** The characters who can tend a Recover: those with Healer's Arts LEARNED (owns-move.js). */
export function healersArtsCarers(actors) {
	return learnedHolders(actors, HEALERS_ARTS);
}

/**
 * Who could be tending `patient`'s Recover (audit ROAD-8, the user's ruling E11): a Healer's Arts carer in
 * play (isOutOfPlay: not dead or retired) and not dying; and while the patient is away on a trip that has set
 * out and not come home (campaign/level-up-at-home.js#expeditionUnderwayFor), only someone on that trip. A
 * carer at home cannot tend someone on the road, nor a carer on the road someone at home.
 *
 * @param {Actor[]} actors   every character to consider
 * @param {Actor} patient
 * @param {object} [o]
 * @param {object|null} [o.log]  the expedition log (raw or normalized); null reads no trip
 */
export function recoverCarerActors(actors, patient, { log = null } = {}) {
	const tripOf = id => (id && log ? expeditionUnderwayFor(id, log)?.trip ?? null : null);
	const patientTrip = tripOf(patient?.id);
	return healersArtsCarers(actors).filter(actor => {
		// Nobody of the campaign's tends a practice character, nor spends Stock on one (tutorial/practice.js).
		if (!sameGround(actor, patient)) return false;
		if (isOutOfPlaySafe(actor)) return false;
		if (actor.typedActor?.canFaceDeathsDoor) return false;
		// Both at home, or both on the same trip: a carer at home cannot tend someone on the road, nor
		// a carer on the road someone at home.
		if (actor.id !== patient?.id && tripOf(actor.id) !== patientTrip) return false;
		return true;
	});
}

/** A carer's WIS, as the sheet stores it. */
export function carerWis(actor) {
	return Math.trunc(Number(actor?.system?.stats?.wis?.value) || 0);
}

/**
 * What a Recover heals, with or without someone's care. Pure.
 *
 * THE CARER NEVER TAKES HP AWAY. "(extra) HP equal to your WIS" is written for a Blessed, whose WIS
 * is their best stat; a Versatile or Worldly pick can put the move on a character whose WIS is 0 or
 * less, and reading -1 as "recover one HP fewer" would make being tended worse than being alone.
 * So the WIS adds max(0, WIS). The Stock's 5 is added on top, and the total stops at max HP.
 *
 * @param {object} o
 * @param {number} o.base      4+Prosperity, the Recover's own heal
 * @param {number} o.hp        current HP
 * @param {number} o.max       max HP (the COMPUTED max; see StonetopCharacter#computedMaxHp)
 * @param {number|null} [o.wis]  the carer's WIS, or null when nobody is tending them
 * @param {boolean} [o.stock]  was the carer's Stock spent
 * @param {boolean} [o.slow]   a Thrall with Torment's Blessing (deaths-door-actor.js#slowToHeal), who
 *   recovers only half of all that, rounded up; `halved` then says it cost them anything
 */
export function recoverHeal({ base, hp, max, wis = null, stock = false, slow = false }) {
	const wisBonus = wis === null ? 0 : Math.max(0, Math.trunc(Number(wis) || 0));
	const stockBonus = stock ? HEALERS_ARTS_STOCK_HP : 0;
	const now = Math.trunc(Number(hp) || 0);
	const should = Math.max(now, Math.min(Math.trunc(Number(max) || 0), now + base + wisBonus + stockBonus));
	const newHp = recoveredHpTo(now, should, slow);
	return { base, wis, wisBonus, stockBonus, newHp, gained: newHp - now, halved: newHp < should };
}

/**
 * Out of play (dead, Book I p.245), or a Death's Door fate still to choose (p.244): nothing to Recover
 * (audit ROAD-6). The words why, or null. The sheet's Recover bar and the press-time refusal both ask.
 */
export function recoverOutOfPlayReason(patient) {
	const i18n = globalThis.game?.i18n;
	if (isOutOfPlaySafe(patient)) return i18n?.localize("stonetop.specialMoves.recover.outOfPlayHint");
	if (patient?.typedActor?.deathsDoorState === DEATHS_DOOR_STATE.FATE_PENDING) return i18n?.localize("stonetop.specialMoves.recover.fatePendingHint");
	return null;
}

/**
 * Why `patient` can no longer have the Recover a use of supplies is about to pay for, or null. `self`: their
 * own Recover, refused once it is spent. `tend`: the key of the debility being tended, refused once it is
 * cleared. Either one is refused while they are dying ("can't save themselves", Book I p.240) or Unliving.
 * A Recover for followers alone (neither) is never refused here.
 *
 * The sheet asks it, and so does a payer's spending turn (supply-payer.js#spendPayerSupplies), just before
 * their purse is written, so no use is paid for a Recover that can no longer happen.
 */
export function recoverRefusal(patient, { self = false, tend = null } = {}) {
	if (!patient || (!self && !tend)) return null;
	const i18n = globalThis.game?.i18n;
	const character = patient.typedActor;
	if (self && patient.getFlag?.(STONETOP_SCOPE, "recover.spent")) return i18n?.localize("stonetop.specialMoves.recover.lockedHint");
	if (tend) {
		const debility = character?.debilityChoices?.find(d => d.key === tend);
		if (!debility?.marked) return i18n?.format("stonetop.specialMoves.recover.tend.alreadyTended", { debility: debility?.name ?? tend });
	}
	if (character?.canFaceDeathsDoor) return i18n?.format("stonetop.specialMoves.dyingHint", { move: character.zeroHpMove?.name ?? "Death's Door" });
	const gone = recoverOutOfPlayReason(patient);
	if (gone) return gone;
	if (isUnliving(patient)) return i18n?.localize("stonetop.specialMoves.recover.unlivingHint");
	return null;
}

/**
 * The readout's breakdown: "4+Prosperity = 4, +2 Healer's Arts (Gwynn's WIS), +5 Healer's Arts
 * (1 Stock)". A WIS that adds nothing says why, so a tended Recover that heals no more reads as the
 * rule rather than as a bug.
 */
export function recoverBreakdown(heal, carerName = "") {
	const parts = [`4+Prosperity = ${heal.base}`];
	if (heal.wis !== null && heal.wis !== undefined) {
		const why = heal.wis < 0 ? ` ${heal.wis}, which never takes HP away` : "";
		parts.push(`+${heal.wisBonus} ${HEALERS_ARTS} (${carerName}'s WIS${why})`);
	}
	if (heal.stockBonus) parts.push(`+${heal.stockBonus} ${HEALERS_ARTS} (${HEALERS_ARTS_STOCK} Stock)`);
	if (heal.halved) parts.push("halved, rounded up (Torment's Blessing)");
	return parts.join(", ");
}

/**
 * Spend the Stock out of `carer`'s purse `sourceKey`, on THIS client. The purse is re-read live, so
 * one emptied since the window opened pays nothing. With no key, a lone purse that is not a Vessel's
 * HP pays, as the sheet's own spend does; a Vessel's HP is only ever taken when it was picked.
 *
 * @returns {Promise<{key: string, label: string, vessel: boolean, standIn: object|null, lost: number, remaining: number|null}|null>}
 */
async function spendCarerStock(carer, sourceKey) {
	const character = carer?.typedActor;
	if (!character?.stockSources) return null;
	const payable = payableStockSources(await character.stockSources(), HEALERS_ARTS_STOCK);
	const source = payable.find(s => s.key === sourceKey)
		?? (!sourceKey && payable.length === 1 && !payable[0].vessel ? payable[0] : null);
	if (!source) return null;
	const speaker = globalThis.ChatMessage?.getSpeaker?.({ actor: carer });
	const { lost } = await character.spendStock(source, HEALERS_ARTS_STOCK, { moveName: HEALERS_ARTS, speaker });
	// Worded HERE, by the live purse, and sent as text: the answer may cross a socket, which keeps
	// data but not methods (stock-cost.js#stockReceipt reads the string).
	return {
		key: source.key, label: source.label, vessel: !!source.vessel, standIn: source.standIn ?? null, lost,
		remaining: source.vessel ? null : source.remaining - HEALERS_ARTS_STOCK,
		receipt: stockReceipt(source, HEALERS_ARTS_STOCK, lost),
	};
}

/**
 * Who decides on `carer`'s Stock for `patient`'s Recover, pressed by `asker`: the carer's player, else the
 * primary GM. Null when nobody is there to answer. The answerer may be the asker, who then spends it straight
 * away (spendsCarerStockDirectly).
 *
 * The carer's players are those who PLAY her, not merely own her (playbook-actors.js#playsCharacter): whoever
 * she is assigned to, or with nobody assigned, her owners with no character of their own. The asker is her
 * player outright when assigned to her, when it is her own Recover, or when nobody else plays her. Otherwise
 * one of her other players online is asked (the assigned one first; DeathsDoorPrompt.js#autoOpenUserId), then
 * the GM, and the asker decides only with neither here: at a table where every player owns every sheet and
 * nobody is assigned, owning the carer does not make the patient's player the one who decides on another
 * player's Blessed's Stock (the same rule as asking a PC, pc-ask-flow.js).
 */
export function carerStockAnswerer(carer, users = globalThis.game?.users, { asker = null, patient = null } = {}) {
	if (!carer) return null;
	const userOf = id => users?.get?.(id) ?? null;
	const owners = ownerUsers(carer).filter(u => !u.isGM && u.id !== asker?.id);
	const assigned = owners.filter(u => u.assigned);
	const others = assigned.length ? assigned : owners.filter(u => !userOf(u.id)?.character);
	const askerAssigned = !!asker?.character && asker.character.id === carer.id;
	const askerPlays = !!asker && !asker.isGM
		&& (askerAssigned || (!asker.character && !assigned.length && !!carer.testUserPermission?.(asker, "OWNER")));
	if (askerPlays && (askerAssigned || !patient || patient.id === carer.id || !others.length)) return asker;
	const playerId = autoOpenUserId(others);
	if (playerId) return userOf(playerId);
	return users?.activeGM ?? (askerPlays ? asker : null);
}

/** Can this user get the carer's Stock spent at all: by deciding on it themselves, or by asking whoever does. */
export function canReachCarerStock(carer, { user = globalThis.game?.user, users = globalThis.game?.users, patient = null } = {}) {
	return !!carerStockAnswerer(carer, users, { asker: user, patient });
}

/**
 * Does THIS user decide on the carer's Stock, and so spend it straight from the Recover window? Only when
 * they are the one who would be asked (carerStockAnswerer): owning the carer is not enough, since at a table
 * where every player owns every sheet the patient's player would spend another player's Blessed's Stock
 * unasked. Everyone else asks.
 */
export function spendsCarerStockDirectly(carer, { user = globalThis.game?.user, users = globalThis.game?.users, patient = null } = {}) {
	if (!carer?.isOwner || !user) return false;
	return carerStockAnswerer(carer, users, { asker: user, patient })?.id === user.id;
}

/**
 * Pay Healer's Arts' Stock for `patient`'s Recover out of `carer`'s purse. Here when this user decides
 * for the carer (spendsCarerStockDirectly); otherwise by asking the carer's player, or the GM
 * (HEALERS_ARTS_QUERY, see the header; the ask is utils/owner-ask.js#spendOrAskOwner's). No purse is
 * sent: which one pays is the carer's side's to choose.
 *
 * @returns {Promise<object|null>} the receipt when the Stock was spent; `{declined: true}` when the
 *   carer's side said no or closed the window, plus `unanswered: true` when no answer came at all;
 *   null when it could not be spent (nobody to ask, an empty purse, a refused ask).
 */
export async function payHealersArtsStock({ carer, patient, sourceKey = null }) {
	if (!carer) return null;
	return spendOrAskOwner({
		owner: carer,
		answerer: carerStockAnswerer(carer, globalThis.game?.users, { asker: globalThis.game?.user ?? null, patient }),
		spend: () => spendCarerStock(carer, sourceKey),
		query: HEALERS_ARTS_QUERY,
		data: { carerId: carer.id, patientId: patient?.id ?? null },
		whether: `${carer.name} spends ${HEALERS_ARTS_STOCK} Stock on ${patient?.name ? `${patient.name}'s` : "this"} Recover.`,
		what: "Healer's Arts' Stock",
	});
}

/**
 * The answering side of HEALERS_ARTS_QUERY, on the carer's player's client (or the GM's, when none of
 * them is online; utils/owner-ask.js#answerOwnerAsk keeps it to the primary GM and names the asker):
 * for a player who owns the PATIENT, and a carer who really has Healer's Arts learned, ASK whether to
 * spend the Stock, and out of which purse when there is a choice, then pay through the carer's own
 * StonetopCharacter#spendStock.
 *
 * @returns {Promise<object|null>} as payHealersArtsStock
 */
export async function handleHealersArtsQuery(data, context = {}, { actors = globalThis.game?.actors, users = globalThis.game?.users } = {}) {
	const carer = actors?.get?.(data?.carerId);
	const patient = actors?.get?.(data?.patientId);
	return answerOwnerAsk(data, context, {
		users,
		question: (user, me) => {
			if (!carer || !patient || !carer.isOwner) return null;
			if (!patient.testUserPermission?.(user, "OWNER")) return null;
			if (!ownsLearnedMoveNamed(carer, HEALERS_ARTS)) return null;
			return {
				title: `${HEALERS_ARTS}: ${patient.name}`,
				content: `<p>${escHtml(user.name ?? "A player")} asks: <strong>${escHtml(patient.name)}</strong> is Recovering under `
					+ `<strong>${escHtml(carer.name)}</strong>'s care. Spend ${HEALERS_ARTS_STOCK} of ${escHtml(carer.name)}'s Stock so `
					+ `${escHtml(patient.name)} heals ${HEALERS_ARTS_STOCK_HP} more HP and their wounds are stabilized?</p>`
					+ `<p>Kept, the Recover still goes ahead with ${escHtml(carer.name)}'s WIS.</p>`
					+ gmAnswersNote(me, carer.name),
				yes: { label: `Spend ${HEALERS_ARTS_STOCK} Stock on ${patient.name}`, icon: "fa-mortar-pestle" },
				no:  { label: me?.isGM ? `Keep ${carer.name}'s Stock` : "Keep my Stock" },
			};
		},
		settle: async late => {
			// Which purse, asked exactly as the chat card's Spend button asks it: only when there is a choice,
			// and always when a Vessel's HP is one of them. Leaving it unpaid there is a no as well.
			const payable = payableStockSources((await carer.typedActor?.stockSources?.()) ?? [], HEALERS_ARTS_STOCK);
			if (!payable.length) {
				globalThis.ui?.notifications?.warn?.(`${carer.name} has no Stock left to spend.`);
				return null;
			}
			const source = mustAskStockSource(payable) ? await askStockSource(payable, HEALERS_ARTS_STOCK, HEALERS_ARTS) : payable[0];
			if (!source) return { declined: true };
			if (late()) return tooLate(`Too late: ${patient.name}'s Recover has already gone ahead without the Stock.`);
			return spendCarerStock(carer, source.key);
		},
	});
}
