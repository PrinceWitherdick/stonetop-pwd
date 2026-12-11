// Giving the NPCs followers were recruited from the stats they hold (actors/character/recruited-npc-stats.js).
//
// A follower recruited from an existing NPC used to leave that NPC with "Give them stats" off and a 0 HP
// ceiling while it held the follower's HP, so its sheet read "5 / 0". New recruits are filled as they are
// made, and the GM's character-sheet sync fills one whenever the sheet is open; this reaches the followers
// recruited before that whose leader's sheet the GM has not opened since.
//
// Fill only (data/follower-actor.js#recruitedNpcStatsPlan): a stat the NPC holds is the GM's and is kept.
// The follower's owners are granted OWNER on the NPC, add-only, once per recruitment.
//
// Primary GM only (Ready.js), once per version: idempotent, and once a world is filled it finds nothing.
// Guarded by tests/migration/recruited-npc-stats.test.js.

import { recruitedNpcStatsPlan } from "../data/follower-actor.js";
import { recruitedOwnershipGrant } from "../actors/character/follower-actors.js";
import { recruitedNpc } from "../actors/character/recruited-npc-stats.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";

export const RECRUITED_NPC_STATS_SWEEP = "recruitedNpcStats";

/**
 * Fill every recruited NPC in the world from its follower's card.
 *
 * @param {object} [o]
 * @param {Iterable<Actor>} [o.actors]  the world's actors
 * @param {Function} [o.snapshotOf]    (character, ftype, slug) => the card's drag snapshot, for the tests
 * @returns {Promise<{npcs: number}>}  how many NPCs were written
 */
export async function fillRecruitedNpcs({
	actors = globalThis.game?.actors ?? [],
	snapshotOf = (character, ftype, slug) => character.sheet?.followerDragSnapshot?.(ftype, slug),
} = {}) {
	let npcs = 0;
	for (const character of actors ?? []) {
		if (character?.type !== "character") continue;
		// One character whose cards cannot be built (a broken playbook link) must not stop the rest.
		try {
			for (const slug of Object.keys(readableFlags(character)?.customFollowers ?? {})) {
				const npc = recruitedNpc(character, "custom", slug);
				if (!npc) continue;
				const snapshot = await snapshotOf(character, "custom", slug);
				if (!snapshot?.follower) continue;
				const plan = recruitedNpcStatsPlan(npc, snapshot.follower, recruitedOwnershipGrant(character));
				if (!plan) continue;
				// Quiet in the ledger: the card wrote this, nobody sat down at the NPC's sheet.
				await npc.update(plan, { stonetopLedger: true });
				npcs += 1;
			}
		} catch (err) {
			console.error(`Stonetop | could not give ${character.name}'s recruited followers' NPCs their stats`, err);
		}
	}
	return { npcs };
}
