// ONE MEMBER OF A GROUP FOLLOWER, ON THE MAP.
//
// "When a PC directs an individual member of a group, they can trigger moves as if they were a follower
// themselves" (Book I p.471), and they can be in a different place from the rest of the group. A group card
// dragged onto the map places the GROUP (hooks/FollowerDrop.js), whose token carries the pooled HP the group
// fights with. A roster row dragged onto the map places that one member, as an NPC of their own with a LINKED
// token, whose HP IS the row's: a blow on the token lowers the row, the row's box written moves the token.
//
// Whose NPC stands for a member:
//   - a named crew member's Person (crew-people.js, linked by `personUuid` on the row), the same person the
//     relationship map and the NPC sheet already know;
//   - otherwise an NPC made on their first drag, filed in Followers, carrying GROUP_MEMBER_FLAG: whose roster,
//     which row, and the roster's number at that moment (follower-roster-shifts.js#rosterRef), so a member
//     struck off above them does not hand their HP to whoever moves into the slot.
// Neither is stamped `followerOrigin` nor linked from the card (`actorUuid`): follower-masters.js
// #followerCardFor would read them as the GROUP, and the fight, the group's pool mirror and the 0-HP fate
// would all treat one member's token as the whole crew (crew-people.js says the same of a Person).
//
// Only an NPC with "Give them stats" on is kept in step: a Person nobody placed holds no HP of their own.
// Members share the group's max HP, armor and damage (Book I p.469), so a member's NPC takes them from the
// group's card (memberStatsPlan) at every drag and at every render of their character's sheet: a made NPC
// follows the card outright, and a Person keeps any armor or damage the GM gave them (p.472: individuals can
// "load up with different items"), taking the card's where they hold none or still hold what we wrote.
// One client writes each side: the primary GM while one is connected, else the client that answers for the
// character (hooks/DeathsDoorPrompt.js#answersFor), the one a member's fate opens on (ROSTER_FATE_OPTION).
//
// Guarded by tests/actors/character/group-member-actors.test.js.

import { SYSTEM_ID } from "../../system-id.js";
import { readableFlags } from "./StonetopFlags.js";
import { followerFateHpPath, followerHpWriteUpdate, rosterMemberKey, wasStanding } from "./follower-fate.js";
import { resolveRosterRef, rosterRef } from "./follower-roster-shifts.js";
import { CREW_MEMBER_FLAG, crewIndividuals } from "./crew-people.js";
import { followerCardFor } from "./follower-masters.js";
import { ensureFollowerFolder, silent, sweepOnce, worldActorFromUuid } from "./follower-actors.js";
import { followerOwnershipFrom } from "./shared-sheets.js";
import { CARD_FIELD_PATHS, followerActorFields, followerMarkerImg, holdsNothing } from "../../data/follower-actor.js";
import { GROUP_MEMBER_FLAG, apartSignature, groupsApartHere, memberCard, memberOfCharacter, memberRowOf, rowExists } from "./group-member-rows.js";
import { openApplications, redrawWhenFree } from "../../utils/open-windows.js";
import { writtenHp } from "../../utils/written-hp.js";
import { customMemberFallen } from "../../utils/crew.js";
import { answersFor } from "../../hooks/DeathsDoorPrompt.js";
import { isActingPrimaryGM } from "../../utils/primary-gm.js";
import { ROSTER_FATE_OPTION, rosterMemberHp } from "../../fight/group-hits.js";
import { dropActorOnCanvas } from "../../utils/token-drop.js";

/** The drag payload's type for one roster row (FollowerDrop.js's is the whole card's). */
export const GROUP_MEMBER_DRAG_TYPE = "StonetopGroupMember";

const count = v => Math.max(0, Math.trunc(Number(v) || 0));

/** A roster row's HP, read as the fight and the sheet's box read it (fight/group-hits.js#rosterMemberHp). PURE. */
export function memberRowHp(flags, { follower, slug = "", index }, max) {
	const card = memberCard(follower, slug);
	const key = rosterMemberKey(follower, index);
	return card && key ? rosterMemberHp(flags, card, key, count(max)) : count(max);
}

/**
 * Every member NPC of `character`'s rosters, with the row each stands for now: `[{actor, row}]`.
 *
 * @param {Actor} character
 * @param {{actors?: Iterable<Actor>}} [o]  the world's actors, for the tests
 */
export function memberActorsOf(character, { actors = globalThis.game?.actors ?? [] } = {}) {
	const out = [];
	for (const actor of actors ?? []) {
		if (actor?.type !== "npc" || !memberOfCharacter(actor, character)) continue;
		const found = memberRowOf(actor, { character });
		if (found) out.push({ actor, row: found.row });
	}
	return out;
}

const sameRow = (a, b) => a.follower === b.follower && (a.slug ?? "") === (b.slug ?? "") && a.index === b.index;

/**
 * The NPC standing for one row, or null: the row's Person first (a named crew member's), else the first NPC
 * made for that row.
 */
export function memberActorFor(character, row, options = {}) {
	if (row?.follower === "crew-individual") {
		const person = worldActorFromUuid(crewIndividuals(character)[row.index]?.personUuid);
		if (person?.type === "npc") return person;
	}
	return memberActorsOf(character, options).find(m => sameRow(m.row, row))?.actor ?? null;
}

/**
 * A member NPC's HP written: the character update that carries it to the row, with the member's fate asked
 * (ROSTER_FATE_OPTION) when it drops them from standing, or null when it is not a member's NPC or the row
 * holds it already. `{character, update, options}`.
 */
export function memberHpToRow(actor, changes, { resolve = worldActorFromUuid } = {}) {
	const written = writtenHp(changes);
	if (written == null || actor?.system?.hasStats !== true) return null;
	const found = memberRowOf(actor, { resolve });
	if (!found) return null;
	const { character, row } = found;
	const flags = readableFlags(character);
	const value = Math.max(0, Math.trunc(written));
	const path = followerFateHpPath(row.follower, row.slug, row.index);
	const before = foundry.utils.getProperty(flags ?? {}, path);
	const max = count(actor.system?.attributes?.hp?.max);
	const unset = before == null || before === "";
	// An unset row is full: a token at full is that row already.
	if (unset ? max > 0 && value >= max : Number(before) === value) return null;
	const update = followerHpWriteUpdate(flags, row.follower, row.slug, row.index, value);
	const fate = value === 0 && wasStanding(before)
		? { follower: row.follower, slug: row.slug ?? "", index: row.index, name: String(actor.name ?? "") }
		: null;
	return { character, update, options: { ...silent(), ...(fate ? { [ROSTER_FATE_OPTION]: fate } : {}) } };
}

/**
 * A character's roster written: each member NPC (stats on) whose HP is not its row's, with the HP to write, and
 * a made NPC's remembered row brought up to the roster's number so the cut log never runs past it.
 * `[{actor, update}]`.
 */
export function rowsToMemberActors(character, options = {}) {
	const flags = readableFlags(character);
	const out = [];
	for (const { actor, row } of memberActorsOf(character, options)) {
		const update = {};
		if (actor.system?.hasStats === true) {
			const hp = actor.system?.attributes?.hp ?? {};
			const value = memberRowHp(flags, row, hp.max);
			if (Number(hp.value) !== value) update["system.attributes.hp.value"] = value;
		}
		const ref = actor.flags?.[SYSTEM_ID]?.[GROUP_MEMBER_FLAG];
		if (ref) {
			const now = rosterRef(flags, row);
			if (ref.follower !== now.follower || ref.index !== now.index || ref.stamp !== now.stamp) {
				update[`flags.${SYSTEM_ID}.${GROUP_MEMBER_FLAG}`] = { ...ref, follower: now.follower, index: now.index, stamp: now.stamp };
			}
		}
		if (Object.keys(update).length) out.push({ actor, update });
	}
	return out;
}

/** Whether this client keeps `character`'s members in step: the primary GM, else whoever answers for them. */
function keepsInStep(character) {
	return globalThis.game?.users?.activeGM ? isActingPrimaryGM() : answersFor(character);
}

/** Whether a character update can have moved a roster row's HP (or the roster itself). */
function touchesRoster(changes) {
	const scoped = changes?.flags?.[SYSTEM_ID];
	return !!scoped && typeof scoped === "object" && ["crew", "customFollowers", "-=crew", "-=customFollowers"].some(k => k in scoped);
}

/**
 * `updateActor`: a member NPC's HP written goes to their row; a character's roster written goes to their member
 * NPCs. Returns whether this client wrote anything.
 */
export async function onUpdateActorGroupMember(actor, changes, _options = {}, _userId = null) {
	try {
		if (actor?.type === "npc") {
			const plan = memberHpToRow(actor, changes);
			if (!plan || !keepsInStep(plan.character)) return false;
			await plan.character.update(plan.update, plan.options);
			return true;
		}
		if (actor?.type === "character" && touchesRoster(changes) && keepsInStep(actor)) {
			const writes = rowsToMemberActors(actor).filter(w => w.actor.isOwner);
			for (const { actor: npc, update } of writes) await npc.update(update, silent());
			return writes.length > 0;
		}
	} catch (err) {
		console.error("Stonetop | Could not keep a group member's HP in step with their roster row:", err);
	}
	return false;
}

/**
 * What a roster row carries when it is dragged (the sheet's dragstart reads it off the row and the card). PURE.
 *
 * @param {object} p
 * @param {string} p.characterUuid
 * @param {{follower: string, slug?: string, index: number, stamp?: number|null}} p.ref  rosterRef's answer
 * @param {string} p.name     the row's name ("Hywel", "Crew member 4")
 * @param {string} [p.groupName]  the group's, added to an unnamed member's ("Crew member 4 (The Wolves)")
 * @param {string} [p.img]  the member's STORED face, "" for none (never the roster's drawn placeholder)
 * @param {object|null} [p.portraitFrame]  its crop (roster-portraits.js#readRosterPortrait)
 * @param {{value: number, max: number}} p.hp  the row's box
 * @param {object} [p.group]  the group card's drag snapshot `follower` (armor and its source, damage)
 */
export function groupMemberDragPayload({ characterUuid, ref, name, groupName = "", img = "", portraitFrame = null, hp, group = {} }) {
	const named = ref.follower === "crew-individual";
	const label = String(name ?? "").trim();
	return {
		type: GROUP_MEMBER_DRAG_TYPE,
		characterUuid,
		follower: ref.follower,
		slug: ref.slug ?? "",
		index: ref.index,
		stamp: ref.stamp ?? null,
		name: !named && groupName ? `${label} (${groupName})` : label,
		img: String(img ?? ""),
		portraitFrame: img ? (portraitFrame ?? null) : null,
		hp: { value: count(hp?.value), max: count(hp?.max) },
		armor: group.armor ?? 0,
		armorSource: group.armorSource ?? "",
		damage: group.damage ?? "",
		damageRoll: group.damageRoll ?? "",
		occupation: groupName ? `one of ${groupName}` : "",
	};
}

// The stats members share with their group (p.469), beside max HP; current HP is the row's. Each moves as one:
// a GM's own armor 3 must not pick up the card's "thick hides" as its source.
const MEMBER_STATS = Object.freeze([
	Object.freeze(["armor", "armorSource", "armorConditional", "armorConditionalSource"]),
	Object.freeze(["damage", "damageRoll"]),
]);

// On a Person, the armor and damage memberStatsPlan last wrote. Without it, the d6 a drag filled in looks like
// the GM's own, and Veteran Crew's d8 never reaches a named member already placed.
const MEMBER_STATS_FLAG = "groupMemberStats";
const sameStat = (a, b) => String(a ?? "") === String(b ?? "");

/**
 * The update that gives a member's NPC their group's stats, or null: the card's max HP, and its armor (with its
 * source and any "0 vs. iron" clause) and damage. A made NPC (GROUP_MEMBER_FLAG) takes them outright; a Person
 * takes armor and damage where they hold none (follower-actor.js#holdsNothing) or still hold what this last wrote
 * (MEMBER_STATS_FLAG), so only a GM's own stays. `value` is the row's HP under the new max, written when the
 * NPC's differs. PURE.
 *
 * @param {Actor} actor
 * @param {object} group  the group card's numbers: `armor`, `armorSource`, `damage`, `damageRoll` as the card
 *   prints them (a drag payload, or a card snapshot's `follower`)
 * @param {{hpMax?: number, value?: number|null}} [o]
 */
export function memberStatsPlan(actor, group = {}, { hpMax = 0, value = null } = {}) {
	if (!actor) return null;
	const made = !!actor.flags?.[SYSTEM_ID]?.[GROUP_MEMBER_FLAG];
	const get = path => foundry.utils.getProperty(actor, path);
	const fields = followerActorFields(group);
	const update = {};
	const max = count(hpMax);
	if (max > 0 && Number(get("system.attributes.hp.max")) !== max) update["system.attributes.hp.max"] = max;
	const wrote = made ? {} : (actor.flags?.[SYSTEM_ID]?.[MEMBER_STATS_FLAG] ?? {});
	for (const keys of MEMBER_STATS) {
		const [lead] = keys;
		if (!made) {
			const held = get(CARD_FIELD_PATHS[lead]);
			const ours = Object.hasOwn(wrote, lead) && sameStat(wrote[lead], held);
			if (!ours && (!holdsNothing(lead, held) || holdsNothing(lead, fields[lead]))) continue;
		}
		for (const key of keys) {
			const want = fields[key];
			const held = get(CARD_FIELD_PATHS[key]);
			if (want === held || (holdsNothing(key, want) && holdsNothing(key, held))) continue;
			update[CARD_FIELD_PATHS[key]] = want;
			if (!made && key === lead) update[`flags.${SYSTEM_ID}.${MEMBER_STATS_FLAG}.${key}`] = want;
		}
	}
	if (value != null && Number(get("system.attributes.hp.value")) !== value) update["system.attributes.hp.value"] = value;
	return Object.keys(update).length ? update : null;
}

/** A member's own NPC, as Actor.create takes it. PURE. */
export function memberActorData(payload, { characterUuid, ref, folder = null, ownership = {} }) {
	const consts = globalThis.CONST ?? {};
	const img = payload.img || followerMarkerImg("");
	const stats = followerActorFields(payload);
	return {
		name: payload.name || "Group member",
		type: "npc",
		img,
		folder,
		ownership,
		system: {
			occupation: payload.occupation ?? "",
			hasStats: true,
			attributes: {
				hp: { value: payload.hp.value, max: payload.hp.max },
				// Parsed as a follower NPC's are, so "2 (0 vs. iron)" is armor 2 with its clause, not 0.
				armor: {
					value: Number(stats.armor) || 0,
					source: stats.armorSource,
					...(holdsNothing("armorConditional", stats.armorConditional) ? {} : { conditional: stats.armorConditional, conditionalSource: stats.armorConditionalSource }),
				},
				damage: { value: stats.damage, rollFormula: stats.damageRoll },
			},
		},
		prototypeToken: {
			name: payload.name || "Group member",
			actorLink: true,
			displayName: consts.TOKEN_DISPLAY_MODES?.HOVER ?? 30,
			disposition: consts.TOKEN_DISPOSITIONS?.FRIENDLY ?? 1,
			texture: { src: img },
		},
		// The crop rides as a follower NPC's does (data/follower-actor.js#followerNpcActorData), on its own face only.
		flags: { [SYSTEM_ID]: { [GROUP_MEMBER_FLAG]: { characterUuid, ...ref }, ...(payload.img && payload.portraitFrame ? { portraitFrame: payload.portraitFrame } : {}) } },
	};
}

/**
 * The update that readies an NPC already standing for the row to be placed: stats on, the group's stats and the
 * row's HP (memberStatsPlan), a linked token. A made NPC also takes the row's current name. Null when it is
 * ready. PURE.
 */
export function memberActorRefresh(actor, payload, value) {
	const update = { ...(memberStatsPlan(actor, payload, { hpMax: payload.hp?.max, value }) ?? {}) };
	const set = (path, want) => { if (foundry.utils.getProperty(actor, path) !== want) update[path] = want; };
	set("system.hasStats", true);
	set("prototypeToken.actorLink", true);
	if (actor.flags?.[SYSTEM_ID]?.[GROUP_MEMBER_FLAG] && payload.name) {
		set("name", payload.name);
		set("prototypeToken.name", payload.name);
	}
	return Object.keys(update).length ? update : null;
}

/**
 * Keep every placed member's NPC (stats on) on their group's card: memberStatsPlan off the finished cards' drag
 * snapshots (the sheet's `_followerDragSnapshot`, whose group `hp.max` is one member's), from the character
 * sheet's post-render beside the follower syncs, so Veteran Crew's "+2 max HP each" or a new damage die reaches
 * a member already on the map. Only what this client owns. Returns how many NPCs it wrote.
 *
 * @param {Actor} character
 * @param {object[]} snapshots
 * @param {{actors?: Iterable<Actor>}} [o]  the world's actors, for the tests
 */
export function syncGroupMemberActors(character, snapshots = [], { actors } = {}) {
	return sweepOnce(character, "group-member-sync", async () => {
		const byCard = new Map((snapshots ?? []).filter(s => s?.follower).map(s => [`${s.ftype}:${s.slug ?? ""}`, s.follower]));
		if (![...byCard.values()].some(f => f.isGroup)) return 0;
		const flags = readableFlags(character);
		let wrote = 0;
		for (const { actor, row } of memberActorsOf(character, actors ? { actors } : {})) {
			if (!actor.isOwner || actor.system?.hasStats !== true) continue;
			const card = memberCard(row.follower, row.slug);
			const group = card ? byCard.get(`${card.ftype}:${card.slug}`) : null;
			if (!group) continue;
			const hpMax = count(group.hp?.max) || count(actor.system?.attributes?.hp?.max);
			const plan = memberStatsPlan(actor, group, { hpMax, value: memberRowHp(flags, row, hpMax) });
			if (!plan) continue;
			await actor.update(plan, silent());
			wrote += 1;
		}
		return wrote;
	}, "Stonetop | Could not keep a group member's NPC on their group's stats.");
}

/** `dropCanvasData`: claim a roster row's payload and leave every other drop to whoever wants it. */
export function onDropGroupMember(canvas, data, event) {
	if (data?.type !== GROUP_MEMBER_DRAG_TYPE) return;
	placeGroupMember(canvas, data, event);
	return false;
}

/** Find or make the row's NPC, ready it, and put its token down. Exported, and awaitable, for the tests. */
export async function placeGroupMember(canvas, data, event) {
	if (!canvas?.scene) return;
	if (!game.user.can("TOKEN_CREATE")) {
		ui.notifications.warn("You don't have permission to create tokens on this scene.");
		return;
	}
	// Refused here, as FollowerDrop.js does, before anything is made: core drops nothing outside the scene.
	if (canvas.dimensions?.rect && !canvas.dimensions.rect.contains(data.x, data.y)) return;
	try {
		const character = worldActorFromUuid(data.characterUuid);
		if (character?.type !== "character") return;
		const flags = readableFlags(character);
		const now = resolveRosterRef(flags, { follower: data.follower, slug: data.slug ?? "", index: data.index, stamp: data.stamp });
		const row = now ? { follower: now.follower, slug: data.slug ?? "", index: now.index } : null;
		if (!row || !rowExists(flags, row)) {
			ui.notifications.warn(`${data.name || "That member"} is no longer on the roster.`);
			return;
		}
		// Marked fallen (utils/crew.js#customMemberFallen): kept on the roster for the group's floor, not alive to place.
		if (row.follower === "custom-member" && customMemberFallen(flags?.customFollowers?.[row.slug], row.index)) {
			ui.notifications.warn(`${data.name || "That member"} has fallen and can't be placed on the map.`);
			return;
		}
		const value = memberRowHp(flags, row, data.hp?.max);
		let actor = memberActorFor(character, row);
		if (actor) {
			const update = memberActorRefresh(actor, data, value);
			if (update && actor.isOwner) await actor.update(update, silent());
		} else {
			if (!Actor.canUserCreate(game.user)) {
				ui.notifications.warn(`You don't have permission to create actors, so ${data.name || "this member"} can't be placed on the map. Ask your GM to place them.`);
				return;
			}
			const ref = rosterRef(flags, row);
			actor = await Actor.create(memberActorData({ ...data, hp: { value, max: data.hp?.max ?? value } }, {
				characterUuid: character.uuid, ref, folder: (await ensureFollowerFolder())?.id ?? null, ownership: followerOwnershipFrom(character),
			}));
			if (!actor) return;
			ui.notifications.info(`Created the NPC “${actor.name}” for ${character.name}'s follower.`);
		}
		await dropActorOnCanvas(canvas, actor, data, event);
	} catch (err) {
		console.error("Stonetop | Failed to place a group member on the canvas", err);
		ui.notifications.error("Couldn't place that member on the map (see the console for details).");
	}
}

/** Whether an NPC is a group member's own (group-member-rows.js#memberRowOf's flags) or a crew or custom group's. */
function inGroupFight(actor) {
	if (actor?.type !== "npc") return false;
	const scoped = actor.flags?.[SYSTEM_ID] ?? {};
	if (scoped[GROUP_MEMBER_FLAG]?.characterUuid || scoped[CREW_MEMBER_FLAG]?.characterUuid) return true;
	const card = followerCardFor(actor);
	return card?.ftype === "crew" || card?.ftype === "custom";
}

/**
 * `createToken`, `deleteToken` and `canvasReady`: a token placed or taken off the scene being viewed can move a
 * member apart from their group or back, which the card's Group Fight counts read (group-member-rows.js
 * #groupsApartHere). Each open character sheet whose answer changed since it was drawn (`_groupApartSignature`,
 * kept by its getData) redraws; the rest are left alone. A token on another scene changes nothing here.
 */
export function onTokenGroupMember(token) {
	if (token?.parent && token.parent !== globalThis.canvas?.scene) return;
	try {
		const sheets = openApplications().filter(app => app?.rendered && app.actor?.type === "character" && typeof app._groupApartSignature === "string");
		// Only a member's own NPC or a group's token can change the answer: a monster dropped rescans no sheet's scene.
		if (!sheets.length || (token && !inGroupFight(globalThis.game?.actors?.get?.(token.actorId)))) return;
		for (const app of sheets) {
			if (apartSignature(groupsApartHere(app.actor)) !== app._groupApartSignature) redrawWhenFree(app);
		}
	} catch (err) {
		console.warn("Stonetop | could not redraw a sheet for a group member placed apart", err);
	}
}
