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

import { fillRecruitedNpc, followerSnapshots, recruitedNpc } from "../actors/character/recruited-npc-stats.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";

export const RECRUITED_NPC_STATS_SWEEP = "recruitedNpcStats";

/**
 * Fill every recruited NPC in the world from its follower's card.
 *
 * @param {object} [o]
 * @param {Iterable<Actor>} [o.actors]  the world's actors
 * @param {Function} [o.snapshotsOf]   (character) => its cards' drag snapshots by `${ftype}:${slug}`, for the tests
 * @returns {Promise<{npcs: number}>}  how many NPCs were written
 */
export async function fillRecruitedNpcs({
	actors = globalThis.game?.actors ?? [],
	snapshotsOf = followerSnapshots,
} = {}) {
	let npcs = 0;
	for (const character of actors ?? []) {
		if (character?.type !== "character") continue;
		// One character whose cards cannot be built (a broken playbook link) must not stop the rest.
		try {
			// Checked before the cards are built: most custom followers were never an NPC.
			const slugs = Object.keys(readableFlags(character)?.customFollowers ?? {})
				.filter(slug => recruitedNpc(character, "custom", slug));
			if (!slugs.length) continue;
			// Every card from one build, however many of them were recruited.
			const snapshots = await snapshotsOf(character);
			for (const slug of slugs) {
				const snapshot = snapshots?.get?.(`custom:${slug}`);
				// The recruit's own write path, so the ledger option and the grant rule live in one place.
				// On the primary GM the NPC is owned and the grant allowed, so it is written here ("npc").
				if (await fillRecruitedNpc(character, { ...snapshot, ftype: "custom", slug }) === "npc") npcs += 1;
			}
		} catch (err) {
			console.error(`Stonetop | could not give ${character.name}'s recruited followers' NPCs their stats`, err);
		}
	}
	return { npcs };
}
