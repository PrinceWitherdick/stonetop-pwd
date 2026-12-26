import { SYSTEM_ID } from "../system-id.js";
import { autoOpenUserId, ownerUsers } from "../hooks/DeathsDoorPrompt.js";
import { THRALL_MARK, hasThrallMark, isOutOfPlay, isUnliving, slowToHeal } from "../actors/character/deaths-door-actor.js";
import { crewExists, effectiveCrewSize } from "../utils/crew.js";
import { CREW_SUPPLIES_LABEL, CREW_SUPPLIES_SLUG, FOLLOWERS_SUPPLIES_LABEL, crewSuppliesHeld, followerFoodWhose, crewSuppliesLeaving } from "../actors/character/supply-cost.js";
import { followerSuppliesHeld, followerSuppliesLeaving, followerSupplySets } from "../actors/character/follower-supplies.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";
import { followerInPartyFlags, followerMouths, partyFollowers, partyMouths } from "../actors/character/follower-party.js";
import { followerDetailBase, followerDetailFlags, orderedCustomFollowers, ownedBeastSlugs, partyFollowersOf } from "../actors/character/follower-roster.js";
import { BEAST_CATALOG } from "../data/beasts.js";
import { initiateActive } from "../actors/character/initiates.js";
import { ANIMAL_COMPANION_MOVE } from "../actors/character/animal-companion.js";
// Now is the server's clock (serverNow): a camp goes cold CAMP_STALE_MS after it opened, and the clients
// that stamp and read that time can sit hours apart on their own clocks.
import { deletionTarget, serverNow } from "../utils/foundry-compat.js";
import { asArray, playsCharacter } from "../utils/playbook-actors.js";
import { sameGround } from "../tutorial/practice.js";
import { postMoveToChat, redrawLoggedCard, rolledTotalCard } from "../utils/chat.js";
import { capitalizeFirst } from "../utils/strings.js";
import { touchesFlag } from "../utils/touches-flag.js";
import {
	A_SAFE_PLACE, BREAK_BREAD, CAMP_FLAG, CAMP_OWED_FLAG, CAMP_STATE, CAMP_STATUS, HAD_ALL_ALONG, HOME_FIRES, SETTLE_REFUSAL,
	campLedger, campShareUpdate, campState, count, freezeCampPlan, isFurLinedBedrollName, isSettledRecord, messKitAllAlong, newCampRecord,
	preparationCardRealised, readCampRecord, readOwedCamps, rollsBedroll, rollsBreakBread, suppliesAllAlong, followersBreakBread,
} from "./camp-rules.js";
import { ownsLearnedMoveNamed, ownsMoveNamed } from "../actors/character/owns-move.js";
import { PREPARATION_ARCANA, preparationHeld } from "../actors/character/roll-boosts.js";
import { walkItOffChoice } from "../actors/character/walk-it-off.js";
import { CLEARS_ON, markedTracks, snapshotTracksClearedBy } from "../actors/character/background-tracks.js";
import { campSummaryRows, hadAllAlongRows, settleRefusalText } from "./camp-view.js";
import { campFollowerShare } from "./camp-followers.js";
import { setFollowerHp } from "../actors/character/follower-hp.js";
import { countOf } from "../utils/plural.js";

/**
 * THE CAMP'S DOCUMENTS: who is sitting at the fire, the choices they make there, and the moment
 * the camp is settled and every share is paid. The arithmetic is camp-rules.js and the words are
 * camp-view.js; this file reads and writes the actors.
 *
 * Three rules hold every write here together.
 *
 *  1. A character's part of the camp is written to that character only, by a client that owns
 *     them. No write in this file reaches into one character's pack on another player's behalf.
 *  2. The host's record is the camp's authority: whether it is open, settled or broken up, and,
 *     once settled, the frozen plan.
 *  3. Each share of a settled camp is paid by exactly ONE client, elected the way Death's Door
 *     elects whose screen its walkthrough opens on: the player the character is assigned to, then
 *     any logged-in player who owns them, then a GM. Every client runs the same election over the
 *     same user list, so they agree without talking to each other, and the share's `applied` mark
 *     stops a client that turns up later from paying it twice.
 *
 * Nothing here needs a socket. Foundry sends every actor update to every connected client, so the
 * host's settle reaches every machine as an ordinary updateActor, and the elected one pays.
 */

const FLAG_PATH = `flags.${SYSTEM_ID}.${CAMP_FLAG}`;
const OWED_PATH = `flags.${SYSTEM_ID}.${CAMP_OWED_FLAG}`;

/**
 * The flag, on a Ravenous Thrall, keeping the 1d4 rolled for a camp as `{campId, uses}`. Apart from
 * the camp record because Send them away removes that record whole, and bringing them back to the
 * same fire must not roll the bill again.
 */
export const CAMP_HUNGER_FLAG = "campHunger";
const HUNGER_PATH = `flags.${SYSTEM_ID}.${CAMP_HUNGER_FLAG}`;

/** Have What You Need's name in the ledger, for the marks and uses it moves at the fire. */
const HAVE_WHAT_YOU_NEED = "Have What You Need";

/**
 * MAGPIE (the Seeker): "When you Have What You Need, you can produce something strange, specific, maybe
 * even valuable or a little bit magical, but if you do, tell us where you got it and 2 of the following".
 * One row for a Have What You Need card, for a character with Magpie learned: it points at the move
 * and leaves its list of 4 on the move, where it is printed.
 *
 * @returns {{label: string, value: string}[]}  the row, or none
 */
export function magpieReminderRows(actor) {
	if (!ownsLearnedMoveNamed(actor, "Magpie")) return [];
	return [{
		label: "Magpie",
		value: "You can produce something strange, specific, maybe even valuable or a little bit magical. If you do, tell us where you got it and pick 2 from Magpie's list.",
	}];
}

/** The message flag a camp's join card carries: `{campId, hostId}`, the camp its button leads to. */
export const CAMP_CARD_FLAG = "campJoin";

/** The fields a seated character may change on their own record. `offer` is a map by purse. */
const CHOICE_FIELDS = new Set(["offer", "followers", "eats", "messKit", "benefit", "debility", "bedroll", "peaceful", "ready", "properMeal", "hearthAsh", "precaution"]);

/**
 * How far back through the chat log a camp's cards are looked for. A join card is posted the
 * moment a camp opens and the camp lasts minutes, so it is always near the bottom; walking a
 * world's whole log on every settle would be paying for cards that are long over.
 */
const CARD_REFRESH_WINDOW = 200;

function characters() {
	return (game.actors?.contents ?? []).filter(a => a?.type === "character");
}

/** A character's part of a camp, or null. */
export function campRecordOf(actor) {
	return readCampRecord(actor?.getFlag?.(SYSTEM_ID, CAMP_FLAG));
}

/** Where a camp stands (CAMP_STATE), read off its host. */
export function stateOfCamp({ campId, hostId } = {}, now = serverNow()) {
	return campState(campRecordOf(game.actors?.get(hostId)), { campId, hostId }, now);
}

/** Whether a character can sit at a camp at all. Whoever has left play cannot (deaths-door-actor.js#isOutOfPlay). */
export function canCamp(actor) {
	return actor?.type === "character" && !isOutOfPlay(actor);
}

/**
 * A Ghost or a Revenant: at the fire, but no mouth, and the night buys them nothing. The rule is
 * Death's Door's (deaths-door-actor.js#isUnliving), since Recover, Convalesce and magical healing
 * ask it too; named here as well for the camp's own readers.
 */
export { isUnliving };

/**
 * Fed by the prayer beads (camp-rules.js#FASTING_NEEDS): their back realised (`vitals.prayerBeads`, from
 * campVitalsFor) and at least 1 Preparation held, read live. Shared by Make Camp and road rations.
 */
export function fastsTonight(actor, vitals) {
	return !!vitals?.prayerBeads && preparationHeld(actor) >= 1;
}

/** Every camp in the world that can still be joined, as `{campId, hostId, hostName}`. */
export function openCamps(now = serverNow()) {
	const camps = [];
	for (const actor of characters()) {
		const record = campRecordOf(actor);
		if (!record || record.host !== actor.id || !canCamp(actor)) continue;
		if (campState(record, { campId: record.id, hostId: actor.id }, now) !== CAMP_STATE.OPEN) continue;
		camps.push({ campId: record.id, hostId: actor.id, hostName: actor.name });
	}
	return camps;
}

/** The characters sitting at a camp, whatever state the camp is in. */
export function campActors(campId) {
	if (!campId) return [];
	return characters().filter(a => canCamp(a) && campRecordOf(a)?.id === campId);
}

/**
 * The debilities a character has marked right now, named from what they published on joining.
 * Which ones are marked is read live: a debility cleared by Recover while the camp sits open must
 * not stay on offer. A marked Walk It Off box counts, since it is cleared as a debility is.
 */
function markedDebilities(actor, vitals) {
	const marked = actor?.system?.attributes?.debilities?.options ?? {};
	const named  = new Map((vitals?.debilities ?? []).map(d => [d.key, d.name]));
	const walkItOff = walkItOffChoice(actor);
	return Object.keys(marked)
		.filter(key => marked[key]?.value)
		.map(key => ({ key, name: named.get(key) ?? capitalizeFirst(key) }))
		.concat(walkItOff?.marked ? [{ key: walkItOff.key, name: walkItOff.name }] : []);
}

/** One character at the fire, in the shape camp-rules.js reads (its CampMember). */
export function campMember(actor, hostId) {
	const record = campRecordOf(actor);
	// Read once: the purses' caps and Have What You Need's fresh ◆ both need it, and it reads the steading.
	const usesPerSupply = usesPerSupplyOf(actor);
	const food = followersOwnSuppliesOf(actor, usesPerSupply);
	return {
		actorId:          actor.id,
		name:             actor.name,
		img:              actor.img ?? "",
		isHost:           actor.id === hostId,
		record,
		resources:        packResources(actor, { usesPerSupply }),
		hpValue:          count(actor.system?.attributes?.hp?.value),
		// The published max is the computed one. The stored field is a mirror that only moves when
		// the owner's sheet renders, so it is the fallback, not the source.
		maxHp:            record?.vitals.maxHp || count(actor.system?.attributes?.hp?.max),
		activeDebilities: markedDebilities(actor, record?.vitals),
		unliving:         isUnliving(actor),
		// The card's back as it stood when they sat down, the Preparation read live.
		fasting:          fastsTonight(actor, record?.vitals),
		// At 0 HP with their 0-HP move still to face: the night restores them no HP (camp-rules.js
		// #freezeCampPlan). Read live, so one brought back up mid-camp heals as anyone does.
		dying:            !!actor.typedActor?.canFaceDeathsDoor,
		// Read live, like the debilities: a move learned or switched off mid-camp counts as it is now.
		breaksBread:      ownsLearnedMoveNamed(actor, BREAK_BREAD),
		hearthCha:        ownsLearnedMoveNamed(actor, HOME_FIRES) ? Math.trunc(Number(actor.system?.stats?.cha?.value) || 0) : null,
		safePlace:        ownsLearnedMoveNamed(actor, A_SAFE_PLACE),
		// The crew's own supplies, which pay its mouths first (camp-rules.js#crewBill), read live like the pack.
		crew:             { held: food.held, label: food.label },
		// The tracks were named on sitting down (campVitalsFor); whether one is marked is read live.
		clearsTonight:    markedTracks(record?.vitals.clears, actor.getFlag?.(SYSTEM_ID, "background.setupResources")),
		pack:             packFor(actor, usesPerSupply),
		// A Thrall's Marks that reach the fire, read live like the moves.
		slowToHeal:       slowToHeal(actor),
		ravenous:         hasThrallMark(actor, THRALL_MARK.RAVENOUS),
		nightmarish:      hasThrallMark(actor, THRALL_MARK.QUICKSILVER_DREAMS),
	};
}

/**
 * A Ravenous Thrall's "extra 1d4 provisions or uses of supplies", rolled as they sit down and posted
 * as its own die, so the table watches it land and every window reads the same bill off their record.
 * Rolled once for the camp: a roll per render would give every reader a different bill, and so would
 * a roll per sit-down, which a GM's Send them away and Bring them would make into a re-roll. So the
 * roll is kept (CAMP_HUNGER_FLAG) and handed back when the Thrall sits down at the SAME camp again.
 * 0, and no die, for anyone without the Mark. A Mark taken while already seated counts from their
 * next camp.
 *
 * @returns {Promise<{uses: number, kept: object|null}>}  `kept` is the flag to write beside the
 *          record, or null when nothing new was rolled
 */
async function rollHunger(actor, campId) {
	if (!hasThrallMark(actor, THRALL_MARK.RAVENOUS)) return { uses: 0, kept: null };
	const before = actor.getFlag?.(SYSTEM_ID, CAMP_HUNGER_FLAG);
	if (before?.campId && before.campId === campId) return { uses: count(before.uses), kept: null };
	const roll = await new Roll("1d4").evaluate();
	await roll.toMessage({
		speaker: ChatMessage.getSpeaker({ actor }),
		flavor:  rolledTotalCard(roll, "Ravenous", "extra provisions or uses of supplies", "at the camp"),
	});
	const uses = count(roll.total);
	return { uses, kept: { campId: String(campId), uses } };
}

/**
 * The uses a character can feed the camp from, read live: only the printed supplies rows they are
 * CARRYING (provisions count marked or not), each purse capped at its current size
 * (StonetopCharacter#spendablePurseResources, supply-cost.js). A supplies row nobody marked is food
 * left at home. An actor without its typed character reads as stored.
 * `carriedOnly: false` is for the write that pays an agreed share (StonetopCharacter#spendablePurseResources).
 * `usesPerSupply` is the size of a ◆ when the caller already read it (usesPerSupplyOf).
 * Exported for the days on the road (dialogs/RoadRationsDialog.js), which feed from the same packs.
 */
export function packResources(actor, { carriedOnly = true, usesPerSupply = null } = {}) {
	const stored = actor.getFlag?.(SYSTEM_ID, "inventory.resources") ?? {};
	try {
		return actor.typedActor?.spendablePurseResources?.({ carriedOnly, per: usesPerSupply ?? undefined }) ?? stored;
	} catch {
		return stored;
	}
}

/**
 * The crew's own supplies on a character (`crew.supplies`, one ◇ per member: the Crew insert, Book I
 * p.144), as the Followers tab draws them: the roster's sets, each capped at the size of a ◇ now.
 * `held` is what they hold, and `leaving(n)` the write that leaves them holding `n`
 * (supply-cost.js#crewSuppliesLeaving). Read off the flags, so a crew drawn from a borrowed Crew
 * insert (StonetopCharacter#crewSource) reads the same; whether that crew eats at all is the record's
 * `crewMouths`, counted from the party on sitting down (partyOwnSupplyMouths). One source of followerFoodOf.
 */
function crewSuppliesOf(actor, usesPerSupply) {
	const crew = readableFlags(actor ?? {})?.crew ?? null;
	const named = Array.isArray(crew?.individuals) ? crew.individuals.length : 0;
	const size = crew ? effectiveCrewSize(crew.size, named) : 0;
	const perSet = count(usesPerSupply) || 4;
	const stored = Array.isArray(crew?.supplies) ? crew.supplies : [];
	return {
		held:    crewSuppliesHeld(stored, size, perSet),
		leaving: left => ({ [`flags.${SYSTEM_ID}.crew.supplies`]: crewSuppliesLeaving(stored, size, perSet, left) }),
	};
}

/**
 * A character's followers off the flags, `{ftype, slug, name}`: the crew and custom ones outright, built-in ones by
 * their details, in the card order the roster draws them (follower-roster.js#followerRoster). As the roster does: the
 * crew only once it exists (utils/crew.js#crewExists), so a stray record with no crew (`{supplies: []}`) bills no
 * mouths; a companion only with its move and type (companionBase), an initiate only while the background picks them
 * (initiates.js#initiateActive), a beast only while it is still owned (ownedBeastSlugs); none marked dead on their
 * details (follower-fate.js#followerDeadPath); and no custom follower that broke free. Guarded by
 * tests/actors/character/follower-supplies.test.js.
 */
function followersFromFlags(actor, flags) {
	const companion = flags?.animalCompanion;
	const hasCompanion = !!companion?.details && !companion.details.dead && !!companion.type && ownsMoveNamed(actor, ANIMAL_COMPANION_MOVE);
	return [
		...(hasCompanion ? [{ ftype: "animal-companion", slug: "", name: companion.name || "Animal Companion" }] : []),
		...(crewExists(flags?.crew) ? [{ ftype: "crew", slug: "", name: flags.crew.name || "Crew" }] : []),
		...Object.entries(flags?.initiateDetails ?? {}).filter(([slug, d]) => initiateActive(flags, slug) && !d?.dead).map(([slug]) => ({ ftype: "initiate", slug, name: "Initiate" })),
		...ownedBeastSlugs(flags).filter(slug => flags?.beastDetails?.[slug] && !flags.beastDetails[slug].dead).map(slug => ({ ftype: "beast", slug, name: BEAST_CATALOG[slug]?.name ?? "Beast" })),
		...orderedCustomFollowers(flags).filter(([, f]) => !f?.dead && !f?.brokenFree).map(([slug, f]) => ({ ftype: "custom", slug, name: f?.name || "Follower" })),
	];
}

/**
 * THE FOOD A CHARACTER'S FOLLOWERS BROUGHT WITH THEM (Book I p.472-473): the crew's Supplies (crewSuppliesOf)
 * and every other follower's supplies lines (follower-supplies.js, a ◇ per member on a custom group's), as one
 * purse that pays for followers before any pack, at Make Camp, on the road and when they Recover.
 *
 * Shared both ways, after p.472's "don't worry about ... which member is carrying exactly how many uses of
 * supplies": everyone eats their own first, then the rest is taken a use at a time from whoever holds the most
 * (ties to the crew, then card order), so a hungry initiate eats from the crew's surplus as the crew eats from
 * hers, and a one-person follower's last use goes only once nobody holds more.
 *
 * `sources` are the followers, `{key: "<ftype>:<slug>", ftype, name, held, mouths, leaving(left)}`, the crew last.
 * `party` (the default) counts only those travelling with the party; false counts every follower. `eating` adds
 * followers by source key whatever their toggle: Recover passes the ones it heals, who may have stayed home, so
 * they eat what they carry, while a follower who stayed home and is not being healed brought nothing along.
 * `followers` is the roster when it was read (follower-roster.js#partyFollowersOf), else the flags'.
 * `eaten(left, own)` says whose food goes when the purse is left holding `left`, `[{key, name, n}]`, and
 * `leaving(left, own)` is the write for it; `own` maps a source key to how many of its own are eating first
 * (default: its share of what is eaten by mouths, so a whole trip's bill shares out as each day's would). Guarded by
 * tests/actors/character/follower-supplies.test.js.
 */
export function followerFoodOf(actor, usesPerSupply = usesPerSupplyOf(actor), { followers = null, party = true, eating = null } = {}) {
	const flags = readableFlags(actor ?? {});
	const perSet = count(usesPerSupply) || 4;
	const fromFlags = followersFromFlags(actor, flags);
	const named = new Map(fromFlags.map(f => [`${f.ftype}:${f.slug}`, f.name]));
	const eats = new Set(eating ?? []);
	const alongside = f => eats.has(`${f.ftype}:${f.slug ?? ""}`);
	const list = Array.isArray(followers)
		? followers.filter(f => f?.ftype && !f.dead && (!party || f.party || alongside(f)))
		: fromFlags.filter(f => !party || followerInPartyFlags(flags, f.ftype, f.slug) || alongside(f));
	const sources = [];
	for (const f of list) {
		const slug = f.slug ?? "";
		const key = `${f.ftype}:${slug}`;
		if (sources.some(s => s.key === key)) continue;
		const mouths = followerMouths(flags, f);
		const name = String(f.name ?? "").trim() || named.get(key) || "A follower";
		if (f.ftype === "crew") {
			if (!crewExists(flags?.crew)) continue;
			const crew = crewSuppliesOf(actor, perSet);
			sources.push({ key, ftype: "crew", name, held: crew.held, mouths, leaving: crew.leaving });
			continue;
		}
		const base = followerDetailBase(f.ftype, slug);
		const gear = base ? followerDetailFlags(flags, f.ftype, slug).gear : null;
		const sets = followerSupplySets(flags, f.ftype, slug);
		const carries = Array.isArray(gear);
		sources.push({
			key, ftype: f.ftype, name, mouths,
			held:    carries ? followerSuppliesHeld(gear, perSet, sets) : 0,
			leaving: left => (carries ? { [`flags.${SYSTEM_ID}.${base}.gear`]: followerSuppliesLeaving(gear, perSet, left, sets) } : {}),
		});
	}
	sources.sort((a, b) => (a.ftype === "crew") - (b.ftype === "crew"));
	const held = sources.reduce((sum, s) => sum + s.held, 0);
	// The mouths it pays for first. With no crew along and nobody carrying food, none: they eat from the pack as
	// they always have, without an empty purse beside it.
	const bills = held > 0 || sources.some(s => s.ftype === "crew");
	const crewOnly = sources.every(s => s.ftype === "crew" || (!s.held && !(bills && s.mouths)));
	// What each source holds once the purse is left with `left`.
	// Without `own`, each eats their share of what goes by their mouths, so a bill of several days (the road's
	// `crewMealUses × days`) or one a mess kit lowered is eaten from everyone's own, not one meal of it.
	const allMouths = sources.reduce((sum, s) => sum + s.mouths, 0);
	const after = (left, own) => {
		let eat = Math.max(0, held - count(left));
		const bill = eat;
		const rest = sources.map(s => s.held);
		sources.forEach((s, i) => {
			const share = own ? count(own[s.key]) : (allMouths ? Math.floor((bill * s.mouths) / allMouths) : 0);
			const n = Math.min(rest[i], share, eat);
			rest[i] -= n;
			eat -= n;
		});
		// Ties to the crew, whose grid is the book's own purse for this (the Crew insert, p.144), then card order.
		const rank = sources.map((s, i) => i).sort((a, b) => (sources[b].ftype === "crew") - (sources[a].ftype === "crew"));
		while (eat > 0) {
			const i = rank.reduce((most, j) => (rest[j] > rest[most] ? j : most), rank[0]);
			if (i == null || rest[i] <= 0) break;
			rest[i] -= 1;
			eat -= 1;
		}
		return rest;
	};
	return {
		sources,
		held,
		label: crewOnly ? CREW_SUPPLIES_LABEL : FOLLOWERS_SUPPLIES_LABEL,
		mouths: bills ? sources.reduce((sum, s) => sum + s.mouths, 0) : 0,
		eaten: (left, own = null, names = null) => {
			const rest = after(left, own);
			return sources.map((s, i) => ({ key: s.key, name: names?.get(s.key) || s.name, n: s.held - rest[i] })).filter(e => e.n > 0);
		},
		leaving: (left, own = null) => {
			const rest = after(left, own);
			const update = {};
			sources.forEach((s, i) => { if (rest[i] !== s.held) Object.assign(update, s.leaving(rest[i])); });
			return update;
		},
	};
}

/** A roster's followers by followerFoodOf source key, for `eaten`'s `names`. PURE. */
export function followerNameMap(roster) {
	return new Map((Array.isArray(roster) ? roster : []).map(f => [`${f.ftype}:${f.slug ?? ""}`, f.name]));
}

/** The followers' food at Make Camp and on the road: followerFoodOf for those travelling with the party. */
export function followersOwnSuppliesOf(actor, usesPerSupply = usesPerSupplyOf(actor), followers = null) {
	return followerFoodOf(actor, usesPerSupply, { followers });
}

/** How many of partyFollowerMouths the followers' own food pays for first (followerFoodOf's `mouths`). */
export function partyOwnSupplyMouths(actor, followers = null) {
	return followerFoodOf(actor, usesPerSupplyOf(actor), { followers }).mouths;
}

/**
 * Where a meal is paid from, for the write that pays it (camp-rules.js#purseSpendUpdate): every purse
 * the pack holds (`carriedOnly: false`, packResources) with the crew's own supplies beside them, and
 * the write for each, the followers' own food going to `crew.supplies` and their supplies lines
 * (followerFoodOf). Make Camp's share and the days on the road (dialogs/RoadRationsDialog.js) pay through this one place.
 * `food` is that purse, for saying whose food the write eats (`food.eaten`). `followers` is the roster the window
 * showed that purse from (the road's), so the write pays the same followers; left out, the flags' (Make Camp's,
 * whose window reads them too, campMember).
 */
export function mealSpendTarget(actor, followers = null) {
	const character = actor.typedActor;
	const food = followersOwnSuppliesOf(actor, usesPerSupplyOf(actor), followers);
	return {
		food,
		resources:    { ...packResources(actor, { carriedOnly: false }), [CREW_SUPPLIES_SLUG]: food.held },
		resourceData: (slug, n) => (slug === CREW_SUPPLIES_SLUG ? food.leaving(n) : character.inventoryResourceData(slug, n)),
	};
}

/** The uses in one ◆ of supplies for this character (StonetopCharacter#getUsesPerSupply), or null. */
function usesPerSupplyOf(actor) {
	try {
		return actor.typedActor?.getUsesPerSupply?.() ?? null;
	} catch {
		// No readable steading: the rules fall back to the book's default of 4.
		return null;
	}
}

/**
 * What Have What You Need can draw on in a character's pack, read live off the flags, since a mark
 * spent at the fire must show on every reader's window at once.
 */
function packFor(actor, usesPerSupply = usesPerSupplyOf(actor)) {
	return {
		undefinedMarks: count(actor.getFlag?.(SYSTEM_ID, "inventory.regularPool")),
		checked:        actor.getFlag?.(SYSTEM_ID, "inventory.checked") ?? {},
		usesPerSupply,
	};
}

/** Everyone at a camp, as CampMembers. */
export function campMembers(campId, hostId) {
	return campActors(campId).map(actor => campMember(actor, hostId));
}

/** The one user whose client pays this character's share of a settled camp, or null for nobody. */
export function campWriterId(actor) {
	return autoOpenUserId(ownerUsers(actor));
}

/** Whether THIS client is the one that pays this character's share. */
export function isCampWriter(actor) {
	const me = game.user?.id;
	return !!me && !!actor && campWriterId(actor) === me;
}

/**
 * Whether `user` plays this character, as opposed to merely being allowed to edit it. The rule is
 * playbook-actors.js#playsCharacter, since a Struggle, an asking card and the end of a session ask it
 * too; named here as well for the camp's own readers.
 */
export { playsCharacter };

/**
 * The living characters this user plays and can write, which are the ones they can bring to `host`'s
 * camp: a practice character to a practice camp only, and the party's to the party's (tutorial/practice.js).
 */
export function myCampCharacters(host) {
	return characters().filter(a => canCamp(a) && a.isOwner && playsCharacter(a) && sameGround(a, host));
}

/**
 * The numbers a character publishes on sitting down, from their own character model. Only a
 * client that owns them can build that, which is exactly who sits them down: their player, or a
 * GM bringing them along.
 *
 * A model that fails to build still lets them sit. The stored max stands in, and nothing counts
 * as carried, which errs toward a bedroll left unrolled rather than one rolled that is not there.
 *
 * The sheet's numbers and the gear they were built from come from ONE pass
 * (StonetopCharacter#snapshotWithGear), so the gear picture is not built a second time for the
 * fur-lined bedroll.
 */
export async function campVitalsFor(actor) {
	const storedMax = count(actor?.system?.attributes?.hp?.max);
	try {
		const { snapshot, gear } = (await actor.typedActor?.snapshotWithGear?.()) ?? {};
		const furBedroll = carriesFurBedroll(gear);
		const outfit   = snapshot?.inventory?.outfit?.regularItems ?? [];
		const carried  = slug => !!outfit.find(item => item.slug === slug)?.checked;
		return {
			maxHp:      count(snapshot?.vitals?.hp?.max) || storedMax,
			// The fur-lined bedroll counts as a bedroll too, on reading (camp-rules.js#readVitals).
			bedroll:    carried("bedroll"),
			furBedroll,
			messKit:    carried("mess-kit"),
			// The prayer beads' back realised (camp-rules.js#preparationCardRealised): with Preparation held, no meal.
			prayerBeads: preparationCardRealised(snapshot?.arcana, PREPARATION_ARCANA),
			debilities: (snapshot?.debilities ?? []).map(d => ({ key: d.key, name: d.name })),
			// Auspicious Birth's circle, which Make Camp clears.
			clears:     snapshotTracksClearedBy(snapshot, CLEARS_ON.MAKE_CAMP).map(t => ({ key: t.key, name: t.name })),
		};
	} catch (err) {
		console.warn(`Stonetop | Make Camp: could not read ${actor?.name}'s sheet, so the stored max HP stands in`, err);
		return { maxHp: storedMax, bedroll: false, furBedroll: false, messKit: false, prayerBeads: false, debilities: [], clears: [] };
	}
}

/**
 * Whether the fur-lined bedroll (a Book II treasure) is carried. A treasure is not on the outfit
 * list: dropped on the sheet it is a write-in keyed by its item id, so this asks every gear store
 * (`gear`, StonetopCharacter#_gearSources' `{ items, marks }`, the one answer to "what is carried")
 * and knows it by name. No gear to read errs toward it not being there.
 */
function carriesFurBedroll(gear) {
	return !!gear?.items?.some(item => gear.marks?.[item.slug] && isFurLinedBedrollName(item.name));
}

/**
 * The mouths a character brings besides their own: every living follower they have marked as
 * travelling with the party, a group follower counting as its members still with it (a member
 * marked fallen eats nothing; one who is only down still eats). Only where the count starts; the
 * player changes it at the fire.
 *
 * Every kind of follower counts (follower-party.js) but an animal that feeds itself: pack animals graze
 * and the Ranger's wolf fends for itself (Book I p.304, follower-party.js#followerFeedsItself), while a
 * hound still eats. `followers` are the character's party followers
 * (follower-roster.js#partyFollowersOf), which reads which built-in followers a character
 * HAS. Without them (no sheet to read) the flags alone can still answer for custom followers and a
 * crew; the companion, initiates and beasts need the playbook to be known at all.
 */
export function partyFollowerMouths(actor, followers = null) {
	const flags = readableFlags(actor ?? {});
	if (Array.isArray(followers)) return partyMouths(flags, partyFollowers(followers));
	const custom = Object.entries(flags?.customFollowers ?? {})
		.filter(([slug, f]) => followerInPartyFlags(flags, "custom", slug) && !f?.dead)
		.reduce((sum, [slug]) => sum + followerMouths(flags, { ftype: "custom", slug }), 0);
	const crew = crewExists(flags?.crew) && followerInPartyFlags(flags, "crew")
		? followerMouths(flags, { ftype: "crew", slug: "" }) : 0;
	return custom + crew;
}

/**
 * The settled camps this character hosted whose plans may still owe somebody a share: the ones set
 * aside under CAMP_OWED_FLAG, and the one on their own camp record, while it is settled.
 */
function owedCamps(host) {
	const camps  = readOwedCamps(host?.getFlag?.(SYSTEM_ID, CAMP_OWED_FLAG));
	const record = campRecordOf(host);
	// The plan, not the status: a Break up landing just after the settle must not cost anyone their share.
	if (record && record.host === host.id && record.plan && isSettledRecord(record)) {
		camps.push({ id: record.id, plan: record.plan });
	}
	return camps;
}

/** A settled camp's plan cut down to the shares still unpaid, or null once every one is paid. */
function unpaidPart({ id, plan }) {
	const unpaid = plan.filter(entry => {
		const theirs = campRecordOf(game.actors?.get(entry?.actorId));
		return theirs?.id === id && !theirs.applied;
	});
	return unpaid.length ? { id, plan: unpaid } : null;
}

/** Sit a character down at a camp: one write of a whole fresh record. */
async function sitDown(actor, { campId, hostId }) {
	// Every follower travelling with them, built-in or custom (follower-roster.js); read
	// alongside the vitals, as neither waits on the other.
	const [vitals, party] = await Promise.all([campVitalsFor(actor), partyFollowersOf(actor)]);
	// A host walking away from their own unsettled camp breaks it up, and this write replaces the record
	// that said so. The new one names it, along with every camp the old one named, so their cards and
	// windows go on saying they broke up (campState) however many fires this character moves between.
	const now   = serverNow();
	const last  = campRecordOf(actor);
	const broke = last && last.host === actor.id && last.id !== campId
		&& [CAMP_STATE.OPEN, CAMP_STATE.CANCELLED].includes(campState(last, { campId: last.id, hostId: actor.id }, now));
	const left  = [...(last?.leftCamps ?? []), ...(broke ? [last.id] : [])];
	const hunger = await rollHunger(actor, campId);
	const record = newCampRecord({
		id:                 campId,
		hostId,
		actorId:            actor.id,
		now,
		vitals,
		followers:          partyFollowerMouths(actor, party),
		crewMouths:         partyOwnSupplyMouths(actor, party),
		hpValue:            actor.system?.attributes?.hp?.value,
		activeDebilityKeys: markedDebilities(actor, vitals).map(d => d.key),
		unliving:           isUnliving(actor),
		leftCamps:          left,
		hunger:             hunger.uses,
	});
	const update = { [FLAG_PATH]: record };
	if (hunger.kept) update[HUNGER_PATH] = hunger.kept;
	// The fresh record replaces the one a settled camp's plan is kept on. Whatever of that plan is
	// still owed to somebody (a player who was away when it settled, with no GM on to pay for them)
	// moves aside in the same write, and a camp paid in full is let go.
	const kept = readOwedCamps(actor.getFlag?.(SYSTEM_ID, CAMP_OWED_FLAG));
	const owed = owedCamps(actor).map(unpaidPart).filter(Boolean);
	if (owed.length || kept.length) update[OWED_PATH] = owed;
	// Bookkeeping, not an event in the character's life: the ledger hears about the camp when the
	// share is paid, as "via Make Camp", and not about every stepper on the way there.
	await actor.update(update, { stonetopLedger: true });
	return record;
}

/** Open a new camp with this character as its host. */
export async function hostCamp(actor) {
	const camp = { campId: foundry.utils.randomID(), hostId: actor.id };
	await sitDown(actor, camp);
	return camp;
}

/**
 * Sit this character down at an existing camp. Whatever camp they were at before, they have left.
 * Every client's watch (onUpdateActorCamp) redraws the camp cards when anybody sits down, this
 * client included, so the Join button this character just used comes back as "Open the camp".
 */
export async function joinCamp(actor, camp) {
	await sitDown(actor, camp);
}

/**
 * Take a character away from the fire: the GM's undo for bringing the wrong one to it. Their whole
 * record goes with them, so bringing them back seats them fresh. Never the host, whose camp would be
 * left with nobody to settle it; breaking the camp up is its own button.
 *
 * ⚠ AND ONLY WHILE THE CAMP IS OPEN. A settled camp's plan counts everyone who was at the fire, and
 * each share is paid against that character's own record (applyCampShares), so a record taken away
 * after the settle is a share never paid: the food they were counted for never leaves their pack, and
 * the night never heals them. The window queues this behind Make Camp, so a GM pressing both in one
 * breath would do exactly that.
 */
export async function sendAwayFromCamp(actor, { campId, hostId } = {}) {
	if (!actor || actor.id === hostId || campRecordOf(actor)?.id !== campId) return;
	if (stateOfCamp({ campId, hostId }) !== CAMP_STATE.OPEN) return;
	await actor.unsetFlag(SYSTEM_ID, CAMP_FLAG);
}

/**
 * Whether an update written by somebody else's client has taken a character this user plays away
 * from a camp: a GM sending them away, or bringing them to another fire. That player's window closes
 * when their last character goes, and this is what lets it say why.
 */
export function takenFromCamp(actor, campId, userId) {
	return !!userId && userId !== game.user?.id && playsCharacter(actor) && campRecordOf(actor)?.id !== campId;
}

/**
 * Write some of a seated character's own choices. Keys are record fields, and `offer.<slug>` for
 * one purse; anything else throws, because a typo here would write a field nothing ever reads.
 */
export async function setCampChoices(actor, patch = {}) {
	const update = {};
	for (const [key, value] of Object.entries(patch)) {
		if (!CHOICE_FIELDS.has(key.split(".")[0])) throw new Error(`Stonetop | Make Camp: "${key}" is not a camp choice`);
		update[`${FLAG_PATH}.${key}`] = value;
	}
	if (Object.keys(update).length) await actor.update(update, { stonetopLedger: true });
}

/**
 * HAVE WHAT YOU NEED at the fire (Book I p.78): one undefined ◇ becomes a supplies row, full, or a
 * mess kit the character is now cooking with. Through the same StonetopCharacter#toggleCarriedItem
 * as ticking the item on the Inventory tab, so the ◇ is recorded as drawn from the undefined pool
 * and un-ticking it later gives the ◇ back. Load is unchanged: the mark only moves.
 *
 * The table hears about it in chat, because the move lets the GM or any player veto it.
 *
 * @param {Actor}  actor
 * @param {string} what  HAD_ALL_ALONG
 * @returns {Promise<{ok: boolean, row?: string, uses?: number}>}
 */
export async function haveWhatYouNeedAtCamp(actor, what) {
	const record = campRecordOf(actor);
	const character = actor?.typedActor;
	if (!record || !character || stateOfCamp({ campId: record.id, hostId: record.host }) !== CAMP_STATE.OPEN) return { ok: false };
	const member = campMember(actor, record.host);
	if (what === HAD_ALL_ALONG.MESS_KIT) {
		if (!messKitAllAlong(member)) return { ok: false };
		await character.toggleCarriedItem(HAD_ALL_ALONG.MESS_KIT, true, { weight: 1, stonetopMove: HAVE_WHAT_YOU_NEED });
		// Published on the record, like a mess kit packed before the camp began, and put to use.
		await actor.update({ [`${FLAG_PATH}.vitals.messKit`]: true, [`${FLAG_PATH}.messKit`]: true }, { stonetopLedger: true });
		postMoveToChat(actor, "Have What You Need", [...hadAllAlongRows(what), ...magpieReminderRows(actor)]);
		return { ok: true };
	}
	const supplies = suppliesAllAlong(member);
	if (!supplies.ok) return { ok: false };
	// The row's uses ride on the same write as its mark, and are the move's too, so the ledger names
	// it (`{ stonetopMove }`).
	await character.toggleCarriedItem(supplies.row, true, { weight: 1, uses: supplies.uses, stonetopMove: HAVE_WHAT_YOU_NEED });
	postMoveToChat(actor, "Have What You Need", [...hadAllAlongRows(what, supplies), ...magpieReminderRows(actor)]);
	return { ok: true, row: supplies.row, uses: supplies.uses };
}

/**
 * Break a camp up without anyone eating. Nothing is spent and nothing is gained.
 *
 * ⚠ ONLY WHILE IT IS OPEN, asked at the moment of writing. Both ways in wait on a confirm first, and a
 * camp somebody else settled during that wait was eaten at: writing "broken up" over it would have its
 * card unsay the meal. Answers whether it broke the camp up.
 */
export async function breakCamp(host) {
	const record = campRecordOf(host);
	if (!record || record.host !== host.id || stateOfCamp({ campId: record.id, hostId: host.id }) !== CAMP_STATE.OPEN) return false;
	await host.update({ [`${FLAG_PATH}.status`]: CAMP_STATUS.CANCELLED }, { stonetopLedger: true });
	return true;
}

/** The camps this client is settling right now, by id. */
const settling = new Set();

/**
 * The `settleAsk` tokens this client wrote and has not heard back about. When the settling client
 * cannot settle one, it writes `settleRefused` with the token, and only the client that asked says so.
 */
const myAsks = new Set();

/**
 * Whether this client may settle or break up a camp: a GM, or the host's own player. Owning the host
 * is not enough, since a table that shares every sheet makes every player an owner of every character
 * (playsCharacter).
 */
export function managesCamp(host, user = game.user) {
	return !!host && !!user && (!!user.isGM || playsCharacter(host, user));
}

/**
 * Settle the camp: freeze the plan onto the host, then say what happened.
 *
 * Only the host's owner or a GM may ask for it, since only they can write the host. ONE CLIENT
 * SETTLES: the one elected to pay the host's share (isCampWriter), which is the host's own player
 * whenever they are on. Anybody else pressing Make Camp writes a fresh `settleAsk` onto the host,
 * and the elected client settles from that update (onUpdateActorCamp). With two settlers, the
 * host's player and a GM pressing in the same moment would each still see the camp open, each roll
 * the bedrolls, and each write a plan and post a summary. `settling` stops the elected client
 * answering its own press and somebody else's request both.
 *
 * The shares are NOT paid here. The plan landing on the host is an updateActor on every client,
 * and the client elected for each character pays that character's share from it
 * (applyCampShares), this one included.
 *
 * @param {object} camp  `{campId, hostId}`
 * @param {object} [o]
 * @param {boolean} [o.asked]  settling from somebody else's `settleAsk`, whose client already asked
 *        whether they may (managesCamp); the elected client need not play the host itself
 * @returns {Promise<{ok: true, plan: object[]|null} | {ok: false, reason: string, busy?: true}>}  `plan`
 *          is null when the settle was handed to the elected client; `reason` is a SETTLE_REFUSAL, and
 *          `busy` says this client is already settling it
 */
export async function settleCamp(camp, { asked = false } = {}) {
	const { campId, hostId } = camp ?? {};
	const host = game.actors?.get(hostId);
	if (!host || stateOfCamp(camp) !== CAMP_STATE.OPEN) return { ok: false, reason: SETTLE_REFUSAL.CLOSED };
	if (!asked && !managesCamp(host)) return { ok: false, reason: SETTLE_REFUSAL.NOT_YOURS };
	const ledger = campLedger(campMembers(campId, hostId));
	if (!ledger.canSettle) return { ok: false, reason: SETTLE_REFUSAL.SHORT };
	if (!isCampWriter(host)) {
		const ask = foundry.utils.randomID();
		myAsks.add(ask);
		await host.update({ [`${FLAG_PATH}.settleAsk`]: ask, [`${FLAG_PATH}.settleRefused`]: null }, { stonetopLedger: true });
		return { ok: true, plan: null };
	}
	if (settling.has(campId)) return { ok: false, reason: SETTLE_REFUSAL.CLOSED, busy: true };
	settling.add(campId);
	try {
		return await settleHere(camp, host, ledger);
	} finally {
		settling.delete(campId);
	}
}

/**
 * The plan with whose food fed the followers named on each share's followers' purse, `from: [{name, n}]`, for the
 * settled card (camp-view.js#shareRow). Worked out as the share's write will eat it (followersOwnSuppliesOf, off
 * the flags), named off the roster where it can be read. Only where more than the crew's grid is in the purse.
 */
async function withFollowersFoodNamed(plan) {
	return Promise.all(plan.map(async entry => {
		const at = (entry.spend ?? []).findIndex(s => s.slug === CREW_SUPPLIES_SLUG);
		const purse = at >= 0 ? entry.spend[at] : null;
		const actor = purse?.n > 0 && followerFoodWhose(purse.label) === "followers" ? game.actors?.get(entry.actorId) : null;
		if (!actor) return entry;
		try {
			const names = followerNameMap(await partyFollowersOf(actor).catch(() => []));
			const food = followersOwnSuppliesOf(actor, usesPerSupplyOf(actor));
			const from = food.eaten(food.held - purse.n, null, names).map(({ name, n }) => ({ name, n }));
			const spend = entry.spend.map((s, i) => (i === at ? { ...s, from } : s));
			return { ...entry, spend };
		} catch (err) {
			console.warn(`Stonetop | Make Camp: could not say whose food fed ${actor.name}'s followers`, err);
			return entry;
		}
	}));
}

/** The elected client's half of settleCamp: the dice, the plan, and telling the table. */
async function settleHere(camp, host, ledger) {
	// The dice now and their messages last: a plan that then failed to write would otherwise leave
	// bedroll rolls in the log for a night that never happened.
	const rolls  = [];
	const breads = [];
	const followerBreads = [];
	for (const member of ledger.rows) {
		if (rollsBedroll(member, ledger)) rolls.push({ member, roll: await new Roll("1d6").evaluate() });
		// One meal, so one 1d8 each, however many at the fire hold Break Bread.
		if (rollsBreakBread(member, ledger)) breads.push({ member, roll: await new Roll("1d8").evaluate() });
		// And a 1d8 for each follower mouth they feed, when the followers share that proper meal: "each of
		// you recovers 1d8 (extra) HP". One roll of Nd8, each die one follower's (camp-followers.js).
		if (followersBreakBread(member, ledger)) {
			followerBreads.push({ member, roll: await new Roll(`${count(member.record.followers)}d8`).evaluate() });
		}
	}
	// Somebody else may have settled it, or broken it up, while the dice were out.
	if (stateOfCamp(camp) !== CAMP_STATE.OPEN) return { ok: false, reason: SETTLE_REFUSAL.CLOSED };

	const byActor = list => Object.fromEntries(list.map(({ member, roll }) => [member.actorId, roll.total]));
	const eachDie = roll => (roll.dice?.[0]?.results ?? []).filter(r => r.active !== false).map(r => count(r.result));
	const plan = await withFollowersFoodNamed(freezeCampPlan(ledger, {
		bedrolls: byActor(rolls), breads: byActor(breads),
		followerBreads: Object.fromEntries(followerBreads.map(({ member, roll }) => [member.actorId, eachDie(roll)])),
	}));
	await host.update({
		[`${FLAG_PATH}.status`]:    CAMP_STATUS.SETTLED,
		[`${FLAG_PATH}.plan`]:      plan,
		[`${FLAG_PATH}.settledAt`]: serverNow(),
	}, { stonetopLedger: true });

	// Each die is its own message in the log, the way the one-person camp always rolled it: a die the
	// table can watch land, spoken by the character it heals. Made together, in one request, bedrolls
	// first.
	const dice = [
		...rolls.map(die => ({ ...die, flavor: rolledTotalCard(die.roll, "Bedroll", "extra HP") })),
		...breads.map(die => ({ ...die, flavor: rolledTotalCard(die.roll, "Break Bread", "extra HP") })),
		...followerBreads.map(die => ({
			...die,
			flavor: rolledTotalCard(die.roll, "Break Bread", "extra HP for their followers, 1d8 each", `One each: ${eachDie(die.roll).join(", ")}`),
		})),
	];
	const messages = await Promise.all(dice.map(({ member, roll, flavor }) => roll.toMessage({
		speaker: ChatMessage.getSpeaker({ actor: game.actors?.get(member.actorId) }),
		flavor,
	}, { create: false })));
	if (messages.length) await ChatMessage.implementation.createDocuments(messages);
	postMoveToChat(host, "Make Camp", campSummaryRows(ledger, plan));
	return { ok: true, plan };
}

/**
 * The shares this client has claimed and is writing right now, as `campId:actorId`.
 *
 * The `applied` mark is written by the very update that pays a share, so between the write going
 * out and coming back it cannot stop a second attempt; and that update is itself an updateActor
 * that runs this again. The latch covers that gap.
 */
const paying = new Set();

/**
 * Pay every share this host's settled camps still owe that is this client's to pay: the camp on
 * their record, and any set aside when they sat down again (CAMP_OWED_FLAG).
 *
 * Safe to call as often as anything likes: a share already paid, one another client is elected
 * for, or one whose character has since moved on to a different camp is passed over.
 */
export async function applyCampShares(host) {
	for (const camp of owedCamps(host)) {
		for (const entry of camp.plan) {
			const actor  = game.actors?.get(entry?.actorId);
			const theirs = campRecordOf(actor);
			// The flag first: the election tests every user's ownership, and most shares are long paid.
			if (!theirs || theirs.id !== camp.id || theirs.applied || claimedElsewhere(theirs) || !isCampWriter(actor)) continue;
			await payShare(actor, entry, camp.id);
		}
	}
}

/** Whether a user is logged in right now. */
function userActive(userId) {
	return !!asArray(game.users).find(u => u?.id === userId)?.active;
}

/**
 * Whether another client has claimed this share and is still here to pay it (payShare). A claim by
 * somebody who has since logged off is no claim: the share falls to whoever the election picks now.
 */
function claimedElsewhere(record) {
	return !!record?.paidBy && record.paidBy !== game.user?.id && userActive(record.paidBy);
}

/**
 * Pay one character's share, on the client elected for it.
 *
 * Two clients can each believe the election is theirs for a moment (a player connecting just as the
 * camp settles, before the GM's client has heard they are back). So the share is CLAIMED first, with
 * this user's id (`paidBy`), and paid only if that claim still stands once the followers are read.
 * A claim from another client that is still logged in is passed over (claimedElsewhere). Two claims
 * that cross on the wire can still both stand for a moment; this narrows that to one round trip, and
 * the share's numbers are absolute, so a second payment writes the same values rather than doubling.
 *
 * What the pack holds and the HP are read only after that wait, right before the write: the share
 * lands as absolute numbers, and a Recover or a blow during the wait must not be undone by it.
 */
async function payShare(actor, entry, campId) {
	const key = `${campId}:${actor.id}`;
	if (paying.has(key)) return;
	paying.add(key);
	try {
		const me = game.user?.id ?? "";
		await actor.update({ [`${FLAG_PATH}.paidBy`]: me }, { stonetopLedger: true });
		// The followers the meal fed regain half their max HP in the same write (camp-followers.js). A
		// card that can't be read costs them the heal, never the character's own share.
		// Read only when the meal fed any of them: it looks up the playbook.
		const party = entry?.followersFed > 0 ? await partyFollowersOf(actor) : null;
		const followers = await campFollowerShare(actor, entry, { partyMouths: partyFollowerMouths(actor, party), followers: party })
			.catch(err => {
				console.warn(`Stonetop | Make Camp: could not read ${actor.name}'s followers`, err);
				return { update: {}, rows: [] };
			});
		const claim = campRecordOf(actor);
		if (!claim || claim.id !== campId || claim.applied || claim.paidBy !== me) return;
		const character = actor.typedActor;
		// The crew's own supplies are a purse beside the pack's (camp-rules.js#crewBill), written to the crew.
		const { resources, resourceData } = mealSpendTarget(actor);
		const { update, shortfall } = campShareUpdate(entry, {
			resources,
			hpValue:       actor.system?.attributes?.hp?.value,
			resourceData,
			advantageData: source => character.heldAdvantageData(source),
			disadvantageData: source => character.heldDisadvantageData(source),
			// A Safe Place's Precaution, on the move's own track (MoveResources#usesUpdate).
			trackData:     (move, held) => character.moveResources?.usesUpdate?.(move, held) ?? {},
		});
		await actor.update({ ...update, ...followers.update }, { stonetopMove: "Make Camp" });
		// And a fed follower's NPC, whose HP is theirs while it exists, to its own max: here when this
		// client can write it, else on the GM's client (follower-hp.js#setFollowerHp). The box mirrors it.
		for (const heal of followers.npcHeals ?? []) {
			await setFollowerHp(actor, { follower: heal.ftype, slug: heal.slug }, heal.to, {
				moveName: "Make Camp", raiseOnly: true, link: () => heal.npc, noGmKey: "stonetop.camp.npcHealNoGm",
			}).catch(err => console.warn(`Stonetop | Make Camp: could not heal ${heal.npc?.name}'s NPC`, err));
		}
		if (followers.rows.length) postMoveToChat(actor, "Make Camp", followers.rows);
		if (shortfall > 0) {
			ui.notifications?.warn?.(`By the time the camp was settled, ${actor.name}'s pack held ${countOf(shortfall, "use")} less than was shared from it.`);
		}
	} catch (err) {
		console.error(`Stonetop | Make Camp: could not pay ${actor.name}'s share of the camp`, err);
		ui.notifications?.error?.(`${actor.name}'s share of the camp could not be recorded. Check the sheet before the next roll.`);
	} finally {
		paying.delete(key);
	}
}

/** Pay any settled camp's shares still owed by this client: at startup, or when who is online changes. */
export async function payPendingShares() {
	for (const actor of characters()) await applyCampShares(actor);
}

/**
 * Redraw the join cards of one camp, or of every camp, on this client only.
 *
 * A card's button depends on its camp's state, which lives on an actor, and a chat message does
 * not re-render when an actor changes. Nothing is written: each client redraws its own copy of
 * the log, which is also why a player who could never write the card still sees it close.
 */
export function refreshCampCards(campId = null) {
	const messages = game.messages?.contents ?? [];
	for (const message of messages.slice(-CARD_REFRESH_WINDOW)) {
		const card = message?.getFlag?.(SYSTEM_ID, CAMP_CARD_FLAG);
		if (!card || (campId && card.campId !== campId)) continue;
		redrawLoggedCard(message);
	}
}

/** Whether an actor update wrote, or removed, a character's camp flag. */
export function touchesCamp(changes) {
	return touchesFlag(changes, CAMP_FLAG);
}

/**
 * The world's half of a camp, on every client whether or not its window is open: the cards are
 * redrawn when anybody sits down, gets up, or a camp changes state; a request to settle reaches the
 * one client that settles; and a settled camp gets its shares paid.
 *
 * Every camp card is redrawn rather than only one camp's. The update carries the new record, not
 * the old one, and the old camp's cards (a host who moved to another fire and took an empty camp
 * with them) are exactly the ones that just closed. A choice made at the fire redraws nothing: no
 * card shows one.
 */
export function onUpdateActorCamp(actor, changes) {
	if (actor?.type !== "character" || !touchesCamp(changes)) return;
	// No record's fields when the flag was removed outright, which is a GM sending somebody away. A
	// removal is spelled one of two ways depending on the core (utils/foundry-compat.js#deletionTarget).
	const delta  = changes.flags[SYSTEM_ID][CAMP_FLAG];
	const fields = delta && typeof delta === "object" && !deletionTarget(FLAG_PATH, delta) ? delta : null;
	if (!fields || "id" in fields || "status" in fields) refreshCampCards();
	const record = campRecordOf(actor);
	if (!record || record.host !== actor.id) return;
	// The settling client could not settle what this client asked it to: say why, here only.
	const refused = fields?.settleRefused;
	if (refused?.ask && myAsks.delete(String(refused.ask))) {
		ui.notifications?.warn?.(settleRefusalText(refused.reason));
	}
	const ask = fields && "settleAsk" in fields ? String(fields.settleAsk ?? "") : "";
	if (record.status === CAMP_STATUS.OPEN && !isSettledRecord(record) && ask && isCampWriter(actor)) {
		settleCamp({ campId: record.id, hostId: actor.id }, { asked: true })
			.then(result => answerRefusedAsk(actor, ask, result))
			.catch(err => console.error(`Stonetop | Make Camp: could not settle ${actor.name}'s camp`, err));
	}
	if (isSettledRecord(record)) applyCampShares(actor);
}

/**
 * Tell the client that asked for a settle why this one could not do it, on the host's record. Not
 * when this client is already settling the camp, and not when the camp is over: that client's window
 * closes and says so itself.
 */
async function answerRefusedAsk(host, ask, result) {
	if (!ask || result?.ok || result?.busy || result?.reason === SETTLE_REFUSAL.CLOSED) return;
	await host.update({ [`${FLAG_PATH}.settleRefused`]: { ask, reason: result.reason } }, { stonetopLedger: true });
}

/**
 * A character deleted while seated: no updateActor says so, and the cards of the camp they hosted or
 * sat at must stop offering it.
 */
export function onDeleteActorCamp(actor) {
	if (actor?.type !== "character" || !campRecordOf(actor)) return;
	refreshCampCards();
}

/** Registered once, at module scope in stonetop.js. */
export function registerCampHooks() {
	Hooks.on("updateActor", onUpdateActorCamp);
	Hooks.on("deleteActor", onDeleteActorCamp);
	// A share can be owed to a client that was not there when its camp settled: a player who dropped
	// out mid-camp with no GM on to pay it for them. Their next login pays it.
	Hooks.once("ready", () => { payPendingShares(); });
	// And somebody connecting or dropping out can move a share onto this client, GM or player alike.
	// Every client looks, and each pays only what is now its own.
	Hooks.on("userConnected", () => { payPendingShares(); });
}
