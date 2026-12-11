// A FOLLOWER RECRUITED FROM AN NPC GIVES THAT NPC THE FOLLOWER'S STATS.
//
// A player who drops a GM's villager on their sheet (NpcToFollowerDialog) gets a custom follower whose
// `sourceUuid` is that NPC, and the NPC is from then on the follower's HP holder
// (follower-fate.js#linkedFollowerNpc). It used to be left as it was: "Give them stats" off and a 0 HP
// ceiling, so its sheet read "5 / 0" and its token "2/0" while the card said 6 (found live, 2026-12-10).
// The fill itself is the pure data/follower-actor.js#recruitedNpcStatsPlan; this file decides who writes it:
//
//   - On recruit (CreateFollowerDialog.js#applyCustomFollower, where every recruitment ends), with the
//     numbers the player just confirmed replacing the NPC's (the user's ruling of 2026-12-11).
//   - For followers recruited before this, fill only: the character sheet's post-render sync on a client
//     that owns the NPC (follower-actors.js#syncFollowerActors) and the primary GM's once-per-version
//     sweep (migration/recruited-npc-stats.js).
//
// The NPC is the GM's, so a player's client asks the primary GM's to write it (RECRUITED_NPC_STATS_QUERY),
// the way follower-hp.js does for its HP. Only a GM's client grants the follower's owners OWNER on it
// (add-only, once per recruitment: the user's ruling of 2026-12-11), since only a GM may change ownership.
//
// Guarded by tests/actors/character/recruited-npc-stats.test.js.

import { followerActorFromLink, recruitedFill, silent, worldActorFromUuid } from "./follower-actors.js";
import { readableFlags } from "./StonetopFlags.js";
import { askGMClient, queryAsker, resolveSync } from "../../utils/foundry-compat.js";
import { isActingPrimaryGM } from "../../utils/primary-gm.js";
import { format } from "../../utils/i18n.js";
import { warn } from "../../utils/logger.js";

/** The query a player's client sends the primary GM's to give a recruited NPC their follower's stats. */
export const RECRUITED_NPC_STATS_QUERY = "stonetop.recruitedNpcStats";

/** The warning when nobody connected can write the NPC. */
export const NO_GM_STATS_KEY = "stonetop.character.followers.npcStats.noGm";

// Writes are quiet in the ledgers (follower-actors.js#silent): the card wrote these, nobody sat down at
// the NPC's sheet.

/** A follower card's finished numbers, off the character's sheet (its drag snapshot), or null. */
export const followerSnapshot = (character, ftype, slug) => character?.sheet?.followerDragSnapshot?.(ftype, slug) ?? null;

/**
 * The world NPC a custom follower was recruited from (its `sourceUuid`), or null: another kind of
 * follower, a card with an actor made for it (`actorUuid`, which is then the follower and not this NPC),
 * or a source that is no world NPC (a monster, a compendium entry).
 *
 * @param {Actor} character
 * @param {string} ftype
 * @param {string} slug
 */
export function recruitedNpc(character, ftype, slug) {
	if (ftype !== "custom" || !slug) return null;
	const details = readableFlags(character)?.customFollowers?.[slug];
	if (!details?.sourceUuid || worldActorFromUuid(details.actorUuid)) return null;
	return followerActorFromLink({ sourceUuid: details.sourceUuid });
}

/**
 * Give the NPC a custom follower was recruited from the stats on its card: directly when this client owns
 * the NPC, else on the primary GM's client. With no GM connected nothing is written and the player is
 * told; the GM's sheet sync fills it later. A GM who is connected but did not write it (a timeout, an
 * error, or a refusal: their copy of the card not in yet) is logged, never reported to the player as
 * "no GM online" (recruited-npc-stats.test.js, "a GM who is there but did not write it").
 *
 * @param {Actor} character
 * @param {{ftype: string, slug: string, follower: object}} snapshot  the card's drag snapshot
 * @param {object} [options]
 * @param {boolean} [options.overwrite]  the recruitment's own write: the card's stats replace the NPC's
 * @param {User|null} [options.gm]      the active GM, for the tests
 * @param {User|null} [options.user]    this client's user, for the tests
 * @returns {Promise<"npc"|"gm"|null>}  where it was written, or null when nothing was
 */
export async function fillRecruitedNpc(character, snapshot, options = {}) {
	const {
		overwrite = false,
		gm = globalThis.game?.users?.activeGM ?? null, user = globalThis.game?.user ?? null,
	} = options;
	if (!character || !snapshot?.follower) return null;
	const npc = recruitedNpc(character, snapshot.ftype, snapshot.slug);
	if (!npc) return null;
	if (npc.isOwner) {
		const plan = recruitedFill(npc, snapshot.follower, character, { overwrite, grant: !!user?.isGM });
		if (!plan) return null;
		await npc.update(plan, silent());
		return "npc";
	}
	// Asked only when the GM would find something to write: the plan is pure, so it costs nothing here.
	if (!recruitedFill(npc, snapshot.follower, character, { overwrite })) return null;
	const done = await askGMClient(gm, RECRUITED_NPC_STATS_QUERY, {
		characterUuid: character.uuid ?? null, npcUuid: npc.uuid ?? null,
		ftype: snapshot.ftype, slug: snapshot.slug ?? "", overwrite: !!overwrite, userId: user?.id ?? null,
	}, { fallback: null, what: "give a recruited follower's NPC their stats" });
	if (done) return "gm";
	if (gm) warn("the GM's client did not give the recruited NPC their stats; their sheet sync fills them later", npc.name);
	else globalThis.ui?.notifications?.warn?.(format(NO_GM_STATS_KEY, { name: npc.name ?? "" }));
	return null;
}

/**
 * The GM's side of RECRUITED_NPC_STATS_QUERY, primary GM only. The asker must own the character, and the
 * NPC must be the one that character's follower `{ftype, slug}` was recruited from. The stats are read
 * from the GM's own copy of the card, never from the query: a player can ask for the fill, not dictate it.
 * `overwrite` is taken from the asker, which lets them push only their own card's stats onto the NPC
 * their follower already is. Answers `{written}`, or null when refused.
 */
export async function handleRecruitedNpcStatsQuery(data, context = {}, deps = {}) {
	const {
		users = globalThis.game?.users, resolve = resolveSync, npcOf = recruitedNpc, snapshotOf = followerSnapshot,
	} = deps;
	if (!isActingPrimaryGM()) return null;
	const asker = queryAsker(data, context, users);
	const character = data?.characterUuid ? resolve(data.characterUuid) : null;
	const npc = data?.npcUuid ? resolve(data.npcUuid) : null;
	if (character?.type !== "character" || !npc || !asker || !character.testUserPermission?.(asker, "OWNER")) return null;
	const linked = npcOf(character, data.ftype, data.slug);
	if (!linked || (linked.uuid ?? linked.id) !== (npc.uuid ?? npc.id)) return null;
	const snapshot = await snapshotOf(character, data.ftype, data.slug);
	if (!snapshot?.follower) return null;
	const plan = recruitedFill(npc, snapshot.follower, character, { overwrite: !!data.overwrite });
	if (plan) await npc.update(plan, silent());
	return { written: !!plan };
}
