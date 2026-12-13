// What a follower's token offers in a fight: the orders their character rolls for them, and the
// swarm die their numbers earn. Both need the same answer first — whose follower is this, and which
// of their cards does it stand for (actors/character/follower-masters.js) — so both live here, with
// the same answer read the other way: which token in the fight a card stands for.
//
// ── ORDERS ──────────────────────────────────────────────────────────────────────────────────────
// A follower has no moves of their own to roll. When a character directs one to do something that
// would trigger a player move, "they trigger the move. If the move involves rolling, you roll for
// them" — Order Followers, Book I p.462 — and instead of +STAT the roll takes +1 if a tag or move of
// theirs applies, +2 if they are also exceptional, or disadvantage if a tag of theirs is in the way.
//
// So a follower's ring buttons are not the follower's rolls: they are the CHARACTER's, made through
// the very dialog their card's own Order button opens. Nothing here rolls anything; it works out
// whose follower the token is and hands that dialog what it weighs.
//
// CLASH AND LET FLY GET BUTTONS OF THEIR OWN. The ring only ever comes up on a token that is in a
// fight, and those are the two things a follower is most often ordered to do in one — Book I p.473
// describes a group follower that "Clashes or Lets Fly", and the crew's card prints exactly that
// pair. On the map every follower gets them, with Order beneath for everything else the dialog
// offers: Defend, Aid, Interfere, Seek Insight, or a move typed in.
//
// WHAT THE FOLLOWER IS is read off the NPC standing on the map, not rebuilt from the card: its name,
// its tags and its `npcMove` items ARE the card's, written there when the actor was made and kept in
// step afterwards by syncFollowerActors. The one thing the actor does not carry is `exceptional`,
// which is read from the character's flags.

import { followerCardFor, followerExceptional } from "../actors/character/follower-masters.js";
import { followerMarkedDead } from "../actors/character/follower-fate.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";
import { isFightTabEnabled } from "../settings.js";
import { fightOnScene } from "./fight-state.js";
import { each } from "./in-battle.js";
import { rollerEngagement } from "./damage-seed.js";
import { opponentsOf } from "./engagements.js";
import { groupTokenInfo, rosterGroupFor } from "./group-hits.js";
import { groupFollowerStanding, withoutMembersApart } from "../utils/crew.js";
import { membersApartOn } from "../actors/character/group-member-rows.js";
import { normalizeTags, pileOnBonus } from "../data/follower-build.js";
import { BEAST_CATALOG } from "../data/beasts.js";
import { damageBlows, sameDie } from "../utils/damage.js";

/**
 * Whether a custom follower's card is only a record now, with nobody to order: one marked Dead by the 0-HP
 * fate (wave 3 audit FOL-9), and a Servant batch that broke free on Send Them Back's 6-, "no longer
 * followers" (Book II p.561; re-check FO-3). The sheet's Order buttons, the map's ring and the sheet's
 * orderFollower all ask this. `flags` is the character's resolved flags. PURE.
 */
export function customFollowerOutOfOrders(flags, ftype, slug) {
	// A companion, initiate or beast marked "Dead" keeps their card as a record too (follower-fate.js).
	if (ftype !== "custom") return followerMarkedDead(flags, ftype, slug ?? "");
	if (!slug) return false;
	const record = flags?.customFollowers?.[slug];
	return !!(record?.dead || record?.brokenFree);
}

/**
 * Whether a card is a follower who takes orders at all.
 *
 * A Loyalty track marks a true follower, and livestock has none: the goat in the pen is not ordered
 * to Clash, and its card carries no Order button either (see `canOrder` on the character sheet).
 * Beasts are the one type that splits both ways, and which of them are followers is the catalog's
 * answer, not a guess from the card.
 */
export function followerTakesOrders({ ftype = "", slug = "" } = {}) {
	if (!ftype) return false;
	if (ftype === "beast") return !!BEAST_CATALOG[slug]?.follower;
	return true;
}

/**
 * A follower's tags as the dialog chips them: the NPC keeps them as one comma-separated line.
 *
 * Through the same normalizer the card's own tags went through when it was built
 * (data/follower-build.js), so a follower with a repeated tag gets the one chip from either door.
 */
export function followerTags(raw) {
	return normalizeTags(raw);
}

/** A follower's own moves: the NPC move items the card's Moves lines became. */
function followerMoves(actor) {
	const items = each(actor?.items);
	return items
		.filter(item => item?.type === "npcMove")
		.map(item => String(item?.name ?? "").trim())
		.filter(Boolean);
}

/**
 * Everything ordering this token's follower takes, or null when it is not a follower, is livestock,
 * or the character it follows cannot be found.
 *
 * @param {Actor} actor  the token's actor
 * @param {{character: Actor, ftype: string, slug: string}|null} card  followerCardFor's answer
 * @returns {null|{character: Actor, ftype: string, slug: string,
 *   follower: {name: string, tags: string[], moves: string[], exceptional: boolean}}}
 */
export function followerOrderInfo(actor, card) {
	if (!card || !followerTakesOrders(card)) return null;
	if (customFollowerOutOfOrders(readableFlags(card.character), card.ftype, card.slug)) return null;
	// Whatever the type, exceptional is read at the card's own detail path, the one the sheet's
	// control writes to. Book I p.462 gates the crew and the animal companion behind a move, but lets
	// the GM call ANY outstanding follower exceptional, so no type is left out here. An initiate the
	// insert prints "Exceptional" (Seren) is so until that toggle says otherwise; the default is playbook
	// data this cannot read synchronously, so the sheet's orderFollower, which this is handed to, settles it.
	// The crew's comes from Heroes to the Last's pick instead, never a stored toggle (followerExceptional).
	return {
		...card,
		follower: {
			name:        String(actor?.name ?? "").trim(),
			tags:        followerTags(actor?.system?.tags),
			moves:       followerMoves(actor),
			exceptional: followerExceptional(card.character, card.ftype, card.slug),
		},
	};
}

/**
 * Open the Order Followers dialog for one follower, on the move a button named.
 *
 * Goes through the character sheet's own `orderFollower`, which is the single door the Followers
 * tab's buttons use as well — so a follower ordered from the map is ordered exactly as they are from
 * their card, down to the Readiness a 7+ Defend holds.
 *
 * @param {object} info      followerOrderInfo's answer
 * @param {string|null} moveKey  the move to start on, or null for the dialog's own default
 */
export async function openFollowerOrder(info, moveKey = null) {
	const sheet = info?.character?.sheet;
	if (typeof sheet?.orderFollower !== "function") return null;
	// `fromMap`: the sheet reads the tags and moves off the card, which is what the token's are kept in
	// step with, so an edit made on the NPC alone cannot give the two doors different chips.
	return sheet.orderFollower({ ...info.follower, moveKey: moveKey || null, fromMap: true }, { ftype: info.ftype, slug: info.slug });
}

// ── THE SWARM DIE ───────────────────────────────────────────────────────────────────────────────
// A group follower's token carries one member's die, because the abstraction it fights under gives a
// group "HP/armor as per a single individual member". That is the right number for one of them and
// the wrong one for all of them: several attackers on a SINGLE foe "roll one attacker's damage, +1
// per each additional attacker" (Followers in Fights, Book I p.473). Without this the crew hits like
// one crewman, which is the number their own card tells them not to use.
//
// DAMAGE ONLY. The armor half of "+1 damage and +1 armor" belongs to the OTHER rule — the optional
// group-vs-group abstraction, which pays by how far one side outnumbers the other, not by how many
// pile on. The two agree only against a single foe. See data/follower-build.js, where both live.

/**
 * The swarm die a group follower's token earns, or null for a follower who is one body.
 *
 * It opens at the members still STANDING and not fighting apart as their own tokens, exactly as the card's own
 * Swarm row does — the roster is
 * the only count either of them can know. Send in fewer than all of them and the damage window, which
 * opens on every roll, is where that comes back off.
 *
 * @param {Actor} actor  the token's actor
 * @param {{character: Actor, ftype: string, slug: string}|null} card  followerCardFor's answer
 * @returns {null|{formula: string, standing: number, bonus: number}}
 */
export function followerSwarm(actor, card, {
	engagement = rollerEngagement, targets,
	scene = actor?.token?.parent ?? globalThis.canvas?.scene ?? null, apartOn = membersApartOn,
} = {}) {
	if (!card) return null;
	const base = String(actor?.system?.attributes?.damage?.rollFormula ?? "").trim();
	if (!base) return null;
	// Less the members fighting as their own tokens on the group's scene (p.416), as the Swarm row counts them.
	const flags = readableFlags(card.character);
	const roster = withoutMembersApart(groupFollowerStanding(flags, card), flags, card, apartOn(scene, card.character, card));
	// Nobody to pile on with: a follower who is one person, or a group with one left standing.
	if (!(Number(roster?.standing) > 1)) return null;
	if (!atSingleFoe(actor, { engagement, targets })) return null;
	const { bonus, rollFor } = pileOnBonus(roster.standing);
	return { formula: rollFor(base), standing: roster.standing, bonus };
}

/**
 * How many foes a follower's blow is aimed at, as far as can be told before the dice: the roller's own targets
 * on the map, a group token counted as several (group-hits.js), else who the fighter is fighting, each counted
 * as its bodies; 1 when nothing says otherwise (the table says who it hits).
 *
 * BY WHO THE BLOW IS AT, NOT BY THE ENGAGEMENT (audit FGT-5). A crew trading blows with a horde AND swinging at
 * the ogre beside it is fighting that ogre as "a single foe" (p.473: "roll one attacker's damage, +1 for each
 * additional attacker"); the group-against-group +N (p.416) is for its blows at the horde, which count as many
 * here because the horde is (a fighter's own bodies, damage-seed.js#groupBlowSeed takes the exchange's seed for
 * them). Read off the engagement alone, the crew's blow at the ogre got neither bonus. A targeted token is
 * counted by the fight's own bodies when the fight has it (a GM headcount's warband included), else as several
 * for a group token.
 *
 * @param {Actor} actor  the follower's token actor in the fight, else their character
 * @param {object} [o]
 * @param {Iterable<Token>} [o.targets]  this user's targets
 * @param {Function} [o.engagement]  damage-seed.js#rollerEngagement (for the tests)
 */
export function foeBodiesAt(actor, { targets = globalThis.game?.user?.targets ?? [], engagement = rollerEngagement } = {}) {
	const place = engagement(actor);
	const bodiesOfId = id => Math.max(1, Number((place?.fighters ?? []).find(f => f.id === id)?.bodies) || 1);
	// The fight's own count for a targeted token, by the combatant standing on it.
	const idByToken = new Map([...(place?.combatants?.values?.() ?? [])].map(c => [c?.token?.uuid, c?.id]).filter(([uuid]) => uuid));
	const aimedBodies = token => {
		const id = idByToken.get(token?.document?.uuid ?? token?.uuid);
		if (id) return bodiesOfId(id);
		return groupTokenInfo(token.actor) || (rosterGroupFor(token.actor)?.size ?? 0) > 1 ? 2 : 1;
	};
	const aimed = [...(targets ?? [])].filter(token => token?.actor);
	let bodies = 1;
	if (aimed.length) bodies = aimed.reduce((n, token) => n + aimedBodies(token), 0);
	else if (place?.entry) {
		const ids = opponentsOf(place.entry);
		if (ids.length) bodies = ids.reduce((n, id) => n + bodiesOfId(id), 0);
	}
	return bodies;
}

/**
 * Whether a group follower's blow is "at a single foe" (p.473), and so rolls one attacker's die +1 for each other
 * (audit FOE-3, FOE-6): the token's swarm die and an ordered Clash or Let Fly ask the same. See foeBodiesAt.
 */
export function atSingleFoe(actor, options = {}) {
	return foeBodiesAt(actor, options) <= 1;
}

/**
 * Both of the above, for the fight ring, which wants them together and should not go looking for the
 * same character twice on one click.
 *
 * @param {Actor} actor  the token's actor
 * @param {object} [options]  passed through to followerCardFor (injectable for tests)
 * @param {Function} [options.engagement]  the token's place in the fight, for the swarm die (the ring's cached one)
 * @returns {{order: object|null, swarm: object|null}}
 */
export function followerRingInfo(actor, { engagement = rollerEngagement, ...options } = {}) {
	if (actor?.type !== "npc") return { order: null, swarm: null };
	const card = followerCardFor(actor, options);
	if (!card) return { order: null, swarm: null };
	return { order: followerOrderInfo(actor, card), swarm: followerSwarm(actor, card, { engagement }) };
}

// ── A FOLLOWER'S OTHER BLOWS ──────────────────────────────────────────────────────────────────────────
// The NPC sheet's and the ring's one damage button rolls the follower's `rollFormula`, the first die their card
// prints. A follower whose card prints a second attack had no way to deal it: Halix's "ghostly touch d4 (hand,
// ignores armor) or host's weapon d6 (tags vary)" (Book II p.565), and the cloak's storm spirit, whose lightning
// is one of its moves, "Fling lightning from a raging storm, d10+3 (far, forceful, reload)". Each gets a button
// of its own, read by the reader a monster's buttons use (utils/damage.js#damageBlows), so its name, die, tags and
// armor clause ride the blow (round-2 audit, the summons' second blows). Its die is matched by utils/damage.js#sameDie.

/**
 * A follower NPC's printed blows other than the one its damage button rolls: the damage line's other attacks,
 * then each move that prints a die of its own (not a move that costs or gains HP, "lose 1d4 HP"). PURE but for
 * the actor read.
 *
 * @param {Actor} actor  the follower's NPC
 * @returns {Array<{formula: string, title: string, keywords: string, rollMode: string, weapon: object|null}>}
 */
export function followerExtraBlows(actor) {
	if (actor?.type !== "npc") return [];
	const printed = actor.system?.attributes?.damage ?? {};
	const out = [];
	let primaryTaken = false;
	for (const blow of damageBlows(printed.value)) {
		if (!blow.formula) continue;
		// The first blow printing the button's die IS the button.
		if (!primaryTaken && sameDie(blow.formula, printed.rollFormula)) { primaryTaken = true; continue; }
		out.push(blow);
	}
	const items = each(actor.items);
	for (const item of items) {
		if (item?.type !== "npcMove") continue;
		const name = String(item.name ?? "");
		if (/\bHP\b/.test(name)) continue;
		const blow = damageBlows(name).find(b => b.formula);
		if (blow) out.push(blow);
	}
	return out;
}

// ── THE CARD'S TOKEN ────────────────────────────────────────────────────────────────────────────
// The way back: a card's damage rolled from the character's sheet swings as the follower's token when
// there is one in the fight (combat/attack-flow.js#rollFollowerDamageAt), so it is aimed, seeded and
// recorded exactly as the same blow from the token's own ring.

/**
 * The follower's own actor, when the card has exactly one token in the fight on the canvas scene, else
 * null: no fight, the Fight tab off, the follower not in it, or a group split into several tokens, where
 * which of them swung is anybody's guess.
 *
 * @param {Actor} character  whose card it is
 * @param {{ftype: string, slug?: string}} card
 * @param {object} [options]
 * @param {Scene|null} [options.scene]
 * @param {Function} [options.cardFor]  followerCardFor (injectable for tests)
 * @returns {Actor|null}  the token's actor (its own, for an unlinked token)
 */
export function followerInFight(character, { ftype = "", slug = "" } = {}, { scene = globalThis.canvas?.scene ?? null, cardFor = followerCardFor } = {}) {
	if (!isFightTabEnabled() || !character?.uuid || !ftype || !scene) return null;
	const combat = fightOnScene(scene);
	if (!combat) return null;
	const mine = [...(combat.combatants ?? [])].filter(c => {
		if (c?.sceneId !== scene.id || c.actor?.type !== "npc") return false;
		const card = cardFor(c.actor, { characters: [character] });
		return card?.character?.uuid === character.uuid && card.ftype === ftype && (card.slug ?? "") === (slug ?? "");
	});
	return mine.length === 1 ? mine[0].actor : null;
}
