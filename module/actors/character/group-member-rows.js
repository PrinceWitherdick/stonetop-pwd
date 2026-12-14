// WHICH ROSTER ROW A MEMBER'S NPC STANDS FOR, and which members stand apart from their group on a scene.
//
// Split from group-member-actors.js so the fight can ask without importing the drop and sync code, which imports
// the fight back (fight/group-hits.js#ROSTER_FATE_OPTION).
//
// "Foes that are engaged by individual PCs aren't really part of a group" (Book I p.416), and p.472 decides who
// was carrying what "if one of the crew members gets separated from the group". So a member with a token of
// their own on the fight's scene is fought as themselves: the group token's headcount and its lone blows leave
// them out (fight/fight-vitals.js#followerRoster, fight/group-hits.js#rosterGroupFor) until their token goes.
// The card's Group Fight section counts them out the same way on the scene being viewed (groupsApartHere).
//
// Guarded by tests/actors/character/group-member-actors.test.js.

import { SYSTEM_ID } from "../../system-id.js";
import { readableFlags } from "./StonetopFlags.js";
import { isShiftingRow, resolveRosterRef } from "./follower-roster-shifts.js";
import { CREW_MEMBER_FLAG, crewIndividuals } from "./crew-people.js";
import { worldActorFromUuid } from "./follower-actors.js";
import { isCrewMemberRow, isCustomMemberRow, rosterMemberKey } from "./follower-fate.js";
import { crewAnonymousCount, customGroupSize } from "../../utils/crew.js";
import { followerCardMemo } from "./follower-masters.js";

/** The flag a member's own NPC carries: `{characterUuid, follower, slug, index, stamp}`. */
export const GROUP_MEMBER_FLAG = "groupMember";

const crewIndividualsOf = flags => (Array.isArray(flags?.crew?.individuals) ? flags.crew.individuals : []);

/** The card a roster row belongs to: `{ftype, slug}`, or null for a row that is no roster's. PURE. */
export function memberCard(follower, slug = "") {
	if (isCrewMemberRow(follower)) return { ftype: "crew", slug: "" };
	if (isCustomMemberRow(follower) && slug) return { ftype: "custom", slug: String(slug) };
	return null;
}

/**
 * The roster still has this row: its index is within the rows the card draws (utils/crew.js#groupFollowerMembers
 * walks the same counts), fallen members included, and a custom follower is still a group. PURE.
 */
export function rowExists(flags, row) {
	if (row.follower === "crew-individual") return row.index < crewIndividualsOf(flags).length;
	if (row.follower === "crew-member") return !!flags?.crew && row.index < crewAnonymousCount(flags.crew);
	const follower = flags?.customFollowers?.[row.slug];
	return !!follower?.isGroup && row.index < customGroupSize(follower);
}

/**
 * The roster row an NPC stands for now, `{character, row: {follower, slug, index}}`, or null: not a member's
 * NPC, their character gone, or their row struck off since.
 *
 * @param {Actor} actor
 * @param {{resolve?: Function, character?: Actor}} [o]  `character` skips the lookup when the caller has it
 */
export function memberRowOf(actor, { resolve = worldActorFromUuid, character = null } = {}) {
	if (actor?.type !== "npc") return null;
	const scoped = actor.flags?.[SYSTEM_ID] ?? {};
	const person = scoped[CREW_MEMBER_FLAG];
	if (person?.characterUuid && actor.uuid) {
		const owner = character?.uuid === person.characterUuid ? character : resolve(person.characterUuid);
		if (owner?.type !== "character") return null;
		const index = crewIndividuals(owner).findIndex(r => r?.personUuid === actor.uuid);
		return index >= 0 ? { character: owner, row: { follower: "crew-individual", slug: "", index } } : null;
	}
	const ref = scoped[GROUP_MEMBER_FLAG];
	if (!ref?.characterUuid || !isShiftingRow(ref.follower)) return null;
	const owner = character?.uuid === ref.characterUuid ? character : resolve(ref.characterUuid);
	if (owner?.type !== "character") return null;
	const flags = readableFlags(owner);
	const now = resolveRosterRef(flags, ref);
	if (!now) return null;
	const row = { follower: now.follower, slug: ref.slug ?? "", index: now.index };
	return rowExists(flags, row) ? { character: owner, row } : null;
}

/** Whether `actor` names `character` as the roster it is a member of, without resolving anything. */
export function memberOfCharacter(actor, character) {
	const scoped = actor?.flags?.[SYSTEM_ID] ?? {};
	const uuid = scoped[CREW_MEMBER_FLAG]?.characterUuid ?? scoped[GROUP_MEMBER_FLAG]?.characterUuid;
	return !!uuid && uuid === character?.uuid;
}

/** The group (`"<ftype>:<slug>"`) and roster key a token's NPC stands for as a member of `character`'s, or null. */
function apartKeyOf(actor, character) {
	if (actor?.type !== "npc" || !memberOfCharacter(actor, character)) return null;
	const row = memberRowOf(actor, { character })?.row;
	const card = row ? memberCard(row.follower, row.slug) : null;
	const key = card ? rosterMemberKey(row.follower, row.index) : null;
	return key ? { id: `${card.ftype}:${card.slug ?? ""}`, key } : null;
}

/**
 * The roster keys (utils/crew.js#groupFollowerMembers: `named:i`, `anon:i`, `member:i`) of a group's members who
 * have a token of their own on `scene`. Read through each token's world actor, linked or not. Never throws.
 *
 * @param {Scene|null} scene
 * @param {Actor} character
 * @param {{ftype: string, slug?: string}} card  the group: the crew, or a custom group
 * @param {{actorOf?: (token: object) => Actor|null}} [o]  for the tests
 * @returns {Set<string>}
 */
export function membersApartOn(scene, character, card, { actorOf = token => globalThis.game?.actors?.get?.(token?.actorId) ?? null } = {}) {
	const keys = new Set();
	if (!scene?.tokens || !character || !card?.ftype) return keys;
	const group = `${card.ftype}:${card.slug ?? ""}`;
	try {
		for (const token of scene.tokens) {
			const member = apartKeyOf(actorOf(token), character);
			if (member?.id === group) keys.add(member.key);
		}
	} catch (err) {
		console.warn("Stonetop | could not read which group members stand apart on this scene", err);
	}
	return keys;
}

/**
 * The members standing apart from each of a character's groups on `scene` (default: the one on the canvas), as
 * the card's Group Fight section counts them: only while the group's own token is on that scene too, since the
 * group fights there and nowhere else (fight/fight-vitals.js#followerRoster reads the same scene off the
 * combatant). `Map<"<ftype>:<slug>", Set<roster key>>`, groups with nobody apart left out. One pass over the
 * scene's tokens. Never throws.
 *
 * @param {Actor} character
 * @param {{scene?: Scene|null, actorOf?: (token: object) => Actor|null, cardFor?: (actor: Actor) => object|null}} [o]
 */
export function groupsApartHere(character, {
	scene = globalThis.canvas?.scene ?? null,
	actorOf = token => globalThis.game?.actors?.get?.(token?.actorId) ?? null,
	cardFor = null,
} = {}) {
	const out = new Map();
	if (!scene?.tokens || !character?.uuid) return out;
	try {
		const flags = readableFlags(character);
		if (!flags?.crew && !Object.values(flags?.customFollowers ?? {}).some(f => f?.isGroup)) return out;
		// The group's token is found as the Fight tab finds it: its stamp, or the card's link for a recruited group.
		const cardOf = cardFor ?? followerCardMemo({ characters: [character] });
		const placed = new Set();
		const apart = new Map();
		for (const token of scene.tokens) {
			const actor = actorOf(token);
			if (actor?.type !== "npc") continue;
			if (memberOfCharacter(actor, character)) {
				const member = apartKeyOf(actor, character);
				if (member) apart.set(member.id, (apart.get(member.id) ?? new Set()).add(member.key));
				continue;
			}
			const card = cardOf(actor);
			if (card?.character?.uuid === character.uuid && (card.ftype === "crew" || card.ftype === "custom")) placed.add(`${card.ftype}:${card.slug ?? ""}`);
		}
		for (const [id, keys] of apart) if (placed.has(id)) out.set(id, keys);
	} catch (err) {
		console.warn("Stonetop | could not read which group members stand apart on this scene", err);
	}
	return out;
}

/** groupsApartHere's answer as a string, so a sheet can tell whether it changed since it was drawn. PURE. */
export function apartSignature(apart) {
	return [...(apart ?? new Map())].map(([id, keys]) => `${id}=${[...keys].sort().join(",")}`).sort().join(";");
}
