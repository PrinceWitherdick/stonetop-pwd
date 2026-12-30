// The Actor behind a follower card.
//
// A follower is flag data on a character, but what it describes is a creature at the table: it
// stands on the map, takes damage, and is ordered about. So every follower gets an `npc` Actor
// made for it — the same Actor the canvas drop has always found or built
// (module/hooks/FollowerDrop.js), except that it is now made when the follower is ADDED rather
// than only when somebody first drags them onto a scene.
//
// ONE place decides all three parts of that, because they have to agree:
//
//   • WHO a follower already is (followerActorFromLink), so nothing creates a second copy of a
//     creature that exists — the drop, the card's Tokenizer pip, and this sweep all ask here.
//   • What making one MEANS (createFollowerActor): the folder, the provenance stamp, and the
//     ownership, which is the character's own — your follower's NPC is yours, whoever's client
//     happened to make it.
//   • That the actor goes on MATCHING the card (syncFollowerActors). Making it once was not
//     enough: a follower renamed, re-tagged or given a portrait after their NPC existed kept the
//     name, face and numbers it was born with — most visibly as the token dropped on a scene.
//
// Never a one-shot. Followers arrive from a dozen places (the walkthrough, a converted monster
// or NPC, a possession, an arcana summon, the onboarding dialog's animal companion / crew /
// initiates), and a "followersMigrated" flag would strand every follower written after the pass
// that set it — the mistake migrateSteadingPeople carries a paragraph about. Instead the sweep is
// cheap enough to run on every render and does nothing in the steady state.

import {
	CARD_FIELD_PATHS, FOLLOWER_FOLDER, followerActorFields, followerActorMoves, followerCardStamp,
	followerNpcActorData, followerPortraitFrame, holdsNothing, isFollowerMarkerImg, recruitedNpcStatsPlan,
} from "../../data/follower-actor.js";
import { ensureNamedActorFolder } from "../steading/steading-people.js";
import { isPractice, onLeadersGround, practiceFolder } from "../../tutorial/practice.js";
import { deletionEntry } from "../../utils/foundry-compat.js";
import { resolvedFlags } from "./StonetopFlags.js";
import { followerOwnershipFrom } from "./shared-sheets.js";
import { rectEq, sameSrc } from "../../utils/portrait-frame.js";
import { isDefaultImg } from "../../utils/strings.js";
import { SYSTEM_ID } from "../../system-id.js";

/**
 * The Actor folder followers-turned-actors are filed in, created on demand. A player can't
 * create folders, so they just land at the sidebar root — an unfiled actor beats no actor. A
 * practice character's go in the Tutorial's own folder, and put none in the campaign's sidebar.
 *
 * @param {Actor|null} [leader]  the character whose follower is being filed
 */
export const ensureFollowerFolder = async (leader = null) =>
	(isPractice(leader) ? practiceFolder("Actor") : ensureNamedActorFolder(FOLLOWER_FOLDER));

/** A world Actor for a uuid, or null. World only: fromUuidSync hands back a bare index stub for
 *  a compendium entry, which is not a document anything here can act on. */
export function worldActorFromUuid(uuid) {
	if (!uuid) return null;
	try {
		const doc = globalThis.fromUuidSync?.(String(uuid));
		return doc?.documentName === "Actor" && !doc.pack ? doc : null;
	} catch (_) {
		return null;
	}
}

/**
 * The Actor that IS this follower, if one exists yet — never one made on the spot.
 *
 * Two steps, and the drop resolves the same two before it falls through to creating: the actor
 * already made for this card (`actorUuid`, written back onto it the first time one was made),
 * else the NPC they were recruited from, because "a follower is first an NPC" (Book I, p.475)
 * and that person already exists at the table. A `sourceUuid` pointing anywhere else — a
 * bestiary monster, the compendium item behind a possession-follower — is provenance rather than
 * identity: that entry is a template for its kind, while this follower is one individual with
 * their own name, tags and hit points.
 *
 * Synchronous, because the sheet has to answer while it builds a card.
 *
 * @param {{actorUuid?: string, sourceUuid?: string}} link  a follower's stored links
 */
export function followerActorFromLink({ actorUuid, sourceUuid } = {}) {
	const linked = worldActorFromUuid(actorUuid);
	if (linked) return linked;
	const source = worldActorFromUuid(sourceUuid);
	return source?.type === "npc" ? source : null;
}

/**
 * Has this follower been answered for — either by an actor of their own or by the NPC they are?
 *
 * Keyed on the STORED link rather than on whether it still resolves. A card whose actor has been
 * deleted keeps its stale uuid and is deliberately left alone: deleting the NPC is a decision,
 * and a sweep that ran on "does it resolve" would undo it on the next render, which would make
 * the actor impossible to be rid of. Dragging the card onto a scene still makes a fresh one —
 * that is an explicit act, and the drop is where it belongs.
 */
function answeredFor(snapshot, storedUuid) {
	if (String(storedUuid ?? "").trim()) return true;
	return !!followerActorFromLink({ sourceUuid: snapshot?.follower?.sourceUuid });
}

/** The uuid currently stored on a follower's own flags, read live rather than off a snapshot. */
function storedActorUuid(character, detailBase) {
	if (!character || !detailBase) return "";
	const value = foundry.utils.getProperty(resolvedFlags(character), `${detailBase}.actorUuid`);
	return String(value ?? "").trim();
}

/**
 * Make the Actor for one of a character's people (a follower, a named crew member, a group's member put on
 * the map): filed where the character's followers go, owned by exactly the people who own the character,
 * and on the character's own ground. Without the ownership it would belong to whoever's client happened to
 * make it: a GM tidying up a player's sheet would create an NPC that player cannot see, and the token they
 * were ordering about a moment ago would stop opening for them. The one Actor.create in this folder
 * (tests/tutorial/practice-exclusion.test.js).
 *
 * @param {object} data    creation data; a `folder` id in it, resolved once by a batching caller, is kept
 * @param {Actor}  leader  whose they are
 */
export async function createLeadersActor(data, leader) {
	const folder = data.folder ?? (await ensureFollowerFolder(leader))?.id ?? null;
	return Actor.create(onLeadersGround({ ...data, folder, ownership: followerOwnershipFrom(leader) }, leader));
}

/**
 * Make the Actor for one follower snapshot (the character sheet's `_followerDragSnapshot` shape).
 * Returns it, or null when creation was refused — a caller is expected to carry on with the rest.
 *
 * @param {object} snapshot   {ftype, slug, follower: {...}}
 * @param {Actor}  character  whose follower it is
 * @param {object} [opts]
 * @param {string|null} [opts.folder]  folder id, resolved once by a batching caller
 */
export async function createFollowerActor(snapshot, character, { folder = null } = {}) {
	if (!snapshot?.follower || !character) return null;
	const data = followerNpcActorData(snapshot.follower, {
		folder,
		origin: { characterUuid: character.uuid ?? null, ftype: snapshot.ftype ?? null, slug: snapshot.slug ?? null },
	});
	try {
		return await createLeadersActor(data, character);
	} catch (err) {
		console.error("Stonetop | Could not create the actor for follower", snapshot.follower?.name, err);
		return null;
	}
}

// How long a client that is NOT first in line waits before looking again. Two people with the
// same sheet open both see every write to it, so both would otherwise start creating in the same
// instant; staggering them means the later one re-reads the flags and finds the work already
// done. Ranked by user id rather than randomly, so the order is stable — and it is only a
// stagger, not an election: if the first in line never renders this sheet, the next one still
// makes them a beat later, which is what keeps this working at a table with no GM present.
export const MAKER_STAGGER_MS = 500;

const _wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** This client's place in the queue of connected owners: 0 goes first, and waits for nobody. */
export function makerRank(character) {
	const owners = (game.users?.contents ?? [])
		.filter(u => u.active && character?.testUserPermission?.(u, "OWNER"))
		.map(u => u.id)
		.sort();
	const rank = owners.indexOf(game.user?.id);
	return rank < 0 ? 0 : rank;
}

/** Wait this client's turn in the makerRank queue before a sweep writes anything. */
export async function awaitMakerTurn(character) {
	const rank = makerRank(character);
	if (rank > 0) await _wait(rank * MAKER_STAGGER_MS);
}

// Per character: the sweep queued last, and per kind, the run still waiting its turn. Every sweep
// that writes to a character or to its followers' actors (this file's two, and crew-people.js's
// two) goes through ONE queue per character, so a render that starts all of them runs them one
// after the other: two passes each building an update from what they read before the other's
// write landed would tread on each other.
//
// A kind still WAITING is not queued twice: the waiting run takes the newer request's function
// (the fresher closure) and answers for both. A kind already RUNNING queues one more run after
// it: the running pass planned before the new edit, so it cannot carry it. That follow-up reads
// the state again once the running pass's writes have landed, so it never makes what the first
// one made (a follower add re-renders the sheet, and so does the write a sweep makes at the end).
//
// The makerRank wait starts when a sweep is QUEUED, not when its turn comes, and every sweep
// queued before it ends shares it: a render that starts four sweeps waits once, as it did when
// they waited side by side, not four times over. A sweep queued after it ended was asked for by a
// newer change, which every connected owner saw at the same moment, so it waits its own turn.
const _sweepQueues = new Map();

/**
 * Run one sweep of `kind` over this character, after any sweep already queued for it, and after
 * this client's turn in the makerRank queue. Resolves to `fn`'s result, or to 0 when the sweep
 * throws, which is logged with `failure`: every sweep is fired and forgotten from a render or a
 * hook, so a throw must never reach its caller. A request for a kind already waiting shares that
 * run (and its result), which now calls this `fn`.
 *
 * @param {Actor}    character
 * @param {string}   kind
 * @param {Function} fn        async () => number, run once this client's turn comes
 * @param {string}   failure   what to log when the sweep throws
 * @returns {Promise<number>}
 */
export function sweepOnce(character, kind, fn, failure = "Stonetop | A follower sweep failed.") {
	const key = character?.id ?? character;
	const queue = _sweepQueues.get(key) ?? { tail: Promise.resolve(), waiting: new Map(), active: 0, turn: null };
	_sweepQueues.set(key, queue);
	const waiting = queue.waiting.get(kind);
	if (waiting) {
		waiting.fn = fn;
		return waiting.run;
	}
	if (!queue.turn || queue.turn.settled) queue.turn = makerTurn(character);
	const pending = { fn, run: null, turn: queue.turn };
	queue.waiting.set(kind, pending);
	queue.active++;
	pending.run = queue.tail.then(async () => {
		try {
			// Still waiting through the makerRank stagger: a request in that wait shares this run,
			// which has not planned yet. Only from here on is a new request a follow-up.
			const turnFailed = await pending.turn.done;
			if (queue.waiting.get(kind) === pending) queue.waiting.delete(kind);
			if (turnFailed) throw turnFailed;
			return await pending.fn();
		} catch (err) {
			console.error(failure, err);
			return 0;
		} finally {
			queue.active--;
			if (!queue.active && _sweepQueues.get(key) === queue) _sweepQueues.delete(key);
		}
	});
	queue.tail = pending.run;
	return pending.run;
}

/**
 * This client's makerRank wait, started now. `done` resolves to null, or to the error makerRank
 * threw (it walks the connected users), which the sweep then logs as its own: held as a value
 * rather than a rejection, because nothing awaits it until the sweep's turn in the queue comes.
 */
function makerTurn(character) {
	const turn = { settled: false, done: null };
	turn.done = (async () => {
		try {
			await awaitMakerTurn(character);
			return null;
		} catch (err) {
			return err;
		} finally {
			turn.settled = true;
		}
	})();
	return turn;
}

/**
 * Whether a sweep of `kind` is queued for this character and has not started yet: it will plan
 * from the state as it is when it starts, so planning it again now is wasted work. A sweep that
 * is already running answers false, because it planned before whatever is asking now.
 */
export function sweepQueued(character, kind) {
	return !!_sweepQueues.get(character?.id ?? character)?.waiting.has(kind);
}

/**
 * Give every follower on this character an Actor, and remember it on the card.
 *
 * Run from the character sheet after it renders, which is the one place a follower card is
 * finished enough to be turned into an actor — the numbers on it come from the playbook, the
 * override layer and the stat passes, not from the raw flags. Every route a follower can arrive
 * by ends in that render, so none of them has to know about this.
 *
 * Returns how many were made, for the tests and for a caller that wants to log.
 *
 * @param {Actor}    character
 * @param {object[]} snapshots  the finished cards' drag snapshots (_followerDragSnapshot)
 */
export async function ensureFollowerActors(character, snapshots = []) {
	// Cheap scan first, and in this order: the steady state is "every follower has one", and the
	// price of that answer on every render must be one walk of a handful of snapshots — not a
	// permission lookup and a user sweep.
	const missing = (snapshots ?? []).filter(s => s?.detailBase && !answeredFor(s, s.follower?.actorUuid));
	if (!missing.length) return 0;
	if (!character?.isOwner) return 0;
	// A world whose GM revoked the permission this system grants players
	// (hooks/Ready.js#_ensurePlayerActorCreationGrant) leaves the followers to whoever can — the
	// GM, next time they have the sheet open. Silent: a player who cannot create actors can do
	// nothing about it, and a notification on every render would be noise, not news.
	if (!Actor.canUserCreate(game.user)) return 0;

	return sweepOnce(character, "follower-actors", async () => {
		// One folder for the batch: every create would otherwise ask after it again, and the
		// first of them is what makes it.
		const folder = (await ensureFollowerFolder(character))?.id ?? null;

		// Re-read each link off the document rather than trusting the snapshot: it was taken
		// before this pass's turn came (sweepOnce), and the whole point of that wait is to let
		// another client's writes land first.
		const made = new Map();
		for (const snapshot of missing) {
			if (answeredFor(snapshot, storedActorUuid(character, snapshot.detailBase))) continue;
			const actor = await createFollowerActor(snapshot, character, { folder });
			if (actor) made.set(snapshot.detailBase, actor);
		}
		if (!made.size) return 0;

		// One update for the lot, built from what is on the document NOW — the creates above
		// awaited, and a follower's HP or Loyalty may well have been clicked in the meantime.
		// Only the actorUuid keys are written, so nothing else can be trodden on, and they are
		// written to SYSTEM_ID: resolvedFlags above is what READS a world not yet cut over from
		// the legacy scope, but everything in this system writes to the current one.
		const update = {};
		const lost = [];
		for (const [base, actor] of made) {
			// Claimed while this pass was still creating — the check before each create above
			// cannot cover the ones made before it. Take our own copy back out rather than write
			// over their link: two clients each keeping the NPC they made is the duplicate this
			// is all here to avoid, and an unwritten one is worse still, since nothing would
			// point at it and the sidebar would just quietly grow. Safe to delete: we made it a
			// moment ago and it was never linked to anything.
			if (storedActorUuid(character, base)) lost.push(actor);
			else update[`flags.${SYSTEM_ID}.${base}.actorUuid`] = actor.uuid;
		}
		for (const actor of lost) {
			await actor.delete?.().catch(err =>
				console.warn("Stonetop | Could not remove a duplicate follower actor.", err));
		}
		if (Object.keys(update).length) await character.update(update);
		return Object.keys(update).length;
	}, "Stonetop | Could not make this character's follower actors.");
}

/**
 * Every write this sweep makes, marked as the machine's rather than a person's.
 *
 * `stonetopLedger` is the ledgers' own kill switch (StonetopActor#_preUpdate and the two
 * descendant hooks read it), and this sweep is exactly what it is for: NpcLedger watches all
 * thirteen fields the card governs, plus move adds and removes, so without this a follower
 * RENAMED ON A CHARACTER SHEET would file a column of "Name changed", "Tags changed", "Move
 * added:" entries against their NPC — in the voice of whichever client's render happened to win
 * the makerRank stagger, as though somebody had sat down and typed them. The card is the author
 * here; the NPC's log is for what people do to the NPC.
 *
 * A FUNCTION, and never a shared constant, because Foundry writes to the options object it is
 * handed: Document#update does `operation.parent = this.parent; operation.pack = this.pack;`
 * before it does anything else, and the two embedded-document calls do the same. A frozen object
 * therefore throws TypeError on the first write in strict mode (which every ES module is), and a
 * merely shared one would carry one actor's `parent` into the next actor's call. Every other
 * ledger-silenced call site in this system passes a fresh literal for the same reason.
 */
export const silent = () => ({ stonetopLedger: true });

/** The stamp: what the card last dictated to this actor, or null for one made before it existed. */
const cardStamp = (actor) => actor?.flags?.[SYSTEM_ID]?.[STAMP_KEY] ?? null;
const STAMP_KEY = "followerCard";

/**
 * Is this field still ours to write?
 *
 * The same three-state rule `tokenFollowsPortrait` (utils/portrait-token-frame.js) applies to a
 * token, raised one level and generalised:
 *   • the actor holds exactly what the card last gave it — it was following, so it follows on;
 *   • the actor holds nothing at all — an empty field has nothing to lose.
 * Anything else was typed on the NPC's own sheet, and the card does not overrule it.
 *
 * `img` keeps a wider first test, because a portrait has stand-ins a blank string doesn't: a stock
 * placeholder or one of our category discs is exactly as empty as an empty field, and is what an
 * actor made before the stamp existed is wearing — which is the case the whole sweep began with.
 *
 * An actor with no stamp therefore only takes fields it is missing. That is deliberate: for a
 * value it already holds there is no way to tell "the card changed since" from "a GM typed this",
 * and guessing wrong overwrites somebody's work. The first pass plants the stamp, and from then on
 * every change follows.
 */
function fieldFollowsCard(actor, key, stamped) {
	const current = foundry.utils.getProperty(actor, CARD_FIELD_PATHS[key]);
	if (key === "img") {
		return isDefaultImg(current) || isFollowerMarkerImg(current) || sameSrc(current, stamped);
	}
	if (holdsNothing(key, current)) return true;
	return current === stamped;
}

/** Equal for our purposes: a portrait ignores the cache-buster stamp, everything else is strict. */
const _sameValue = (key, a, b) => (key === "img" ? sameSrc(a, b) : a === b);

/** The same picture cut to the same rect. Float-tolerant, because the rect made a box round trip. */
const _sameFrame = (a, b) => !!a && !!b && sameSrc(a.src, b.src) && rectEq(a.rect, b.rect);

/** Shallow equality over two stamps, so an unchanged one is never re-written. */
function _stampEq(a, b) {
	if (!a || !b) return false;
	const keys = new Set([...Object.keys(a.fields ?? {}), ...Object.keys(b.fields ?? {})]);
	for (const key of keys) if (a.fields?.[key] !== b.fields?.[key]) return false;
	return (a.moves ?? []).join("\u0000") === (b.moves ?? []).join("\u0000");
}

/**
 * What this one actor needs to catch up with its card: an update object, the moves to add, and the
 * `npcMove` items to take away. Null when it is already in step.
 */
function followerActorPlan(actor, follower) {
	const fields = followerActorFields(follower);
	const moves  = followerActorMoves(follower);
	const stamp  = cardStamp(actor);
	const update = {};

	for (const [key, value] of Object.entries(fields)) {
		const path = CARD_FIELD_PATHS[key];
		if (!fieldFollowsCard(actor, key, stamp?.fields?.[key])) continue;
		if (_sameValue(key, foundry.utils.getProperty(actor, path), value)) continue;
		update[path] = value;
	}

	// A ceiling the card just lowered cannot leave the token reading 6/4. Only ever downward:
	// healing a follower back to full because their sheet re-rendered is not this sweep's business.
	if (update[CARD_FIELD_PATHS.hpMax] !== undefined) {
		const current = Number(foundry.utils.getProperty(actor, "system.attributes.hp.value") ?? 0);
		if (current > fields.hpMax) update["system.attributes.hp.value"] = fields.hpMax;
	}

	// The frame goes with the picture it was measured on, so a face arriving without one takes the
	// old rect away rather than leaving an orphan behind — the same atomic pair the card's own
	// clear handler writes.
	//
	// Weighed on its own rather than only when `img` moves, because RE-CROPPING a portrait is a
	// change to the rect and nothing else: the src is identical, so the field loop above skips it,
	// `update` stays empty, and the stamp — which carries the fields and the moves, never the frame
	// — compares equal too, so the whole plan came back null and the NPC wore the first crop for
	// good. Gated on the picture still being the card's to write, so a face typed on the NPC's own
	// sheet keeps the crop that was measured on it.
	if (fieldFollowsCard(actor, "img", stamp?.fields?.img)) {
		const frame = followerPortraitFrame(follower);
		const held  = actor.flags?.[SYSTEM_ID]?.portraitFrame ?? null;
		if (frame && !_sameFrame(frame, held)) update[`flags.${SYSTEM_ID}.portraitFrame`] = frame;
		else if (!frame && held) {
			const [frameKey, frameVal] = deletionEntry(`flags.${SYSTEM_ID}.portraitFrame`);
			update[frameKey] = frameVal;
		}
	}

	// Moves are documents, not fields, so they are reconciled by name rather than overwritten. Only
	// the ones the card LOST are removed, and only if the card put them there: a GM move written on
	// the NPC is never in the stamp, so it is never in this list.
	const have    = new Map(_npcMoves(actor).map(i => [i.name, i]));
	const add     = moves.filter(m => !have.has(m));
	const dropped = (stamp?.moves ?? []).filter(m => !moves.includes(m));
	const remove  = dropped.map(m => have.get(m)?.id).filter(Boolean);

	// Through followerCardStamp, which is also what creation writes: the stamp is a flag object and
	// Foundry merges one of those, so it has to carry every key or a dropped one lives forever.
	const next = followerCardStamp(fields, moves);
	if (!_stampEq(stamp, next)) update[`flags.${SYSTEM_ID}.${STAMP_KEY}`] = next;

	if (!Object.keys(update).length && !add.length && !remove.length) return null;
	return { update, add, remove };
}

/** This actor's GM-move items. */
function _npcMoves(actor) {
	return [...(actor?.items ?? [])].filter(i => i?.type === "npcMove");
}

/**
 * The ownership a recruited NPC is granted, as recruitedNpcStatsPlan takes it: the character's own
 * (the plan skips its default level: a villager is not opened to the whole table because a PC's
 * sheet is), and the character it is for. Only a GM's client may write it (the user's ruling of
 * 2026-12-11).
 *
 * @param {Actor} character
 */
function recruitedOwnershipGrant(character) {
	return { owners: followerOwnershipFrom(character), ownerFrom: character?.uuid ?? null };
}

/**
 * The world NPC a custom follower was recruited from (its `sourceUuid`), or null: another kind of
 * follower, a card with an actor made for it (`actorUuid`, which is then the follower and not this NPC),
 * or a source that is no world NPC (a monster, a compendium entry). The one rule for "which NPC": the
 * sheet sync reads it off a card's snapshot, recruited-npc-stats.js#recruitedNpc off the stored flags.
 *
 * @param {string} ftype
 * @param {{sourceUuid?: string, actorUuid?: string}} details  the follower's card or stored flags
 */
export function recruitedNpcOf(ftype, details) {
	if (ftype !== "custom" || !details?.sourceUuid || worldActorFromUuid(details.actorUuid)) return null;
	return followerActorFromLink({ sourceUuid: details.sourceUuid });
}

/**
 * What a recruited NPC is given from its follower's card (recruitedNpcStatsPlan), with the ownership
 * grant unless `grant` is false. Every writer goes through here, so the grant rule lives in one place.
 *
 * @param {object} [o]
 * @param {boolean} [o.overwrite]  the card's stats replace the NPC's (the recruitment's own write)
 * @param {boolean} [o.grant]      grant the follower's owners OWNER: only a GM's client may write it
 */
export function recruitedFill(npc, follower, character, { overwrite = false, grant = true } = {}) {
	return recruitedNpcStatsPlan(npc, follower, { overwrite, ...(grant ? recruitedOwnershipGrant(character) : {}) });
}

/** What the sync gives a recruited NPC: fill only, with the ownership grant on a GM's client. */
const recruitedSync = (npc, follower, character) => recruitedFill(npc, follower, character, { grant: !!game.user?.isGM });

/**
 * The two kinds of actor the follower sync keeps in step, each a plan (null when nothing drifted) and
 * the write that applies it, so the scan and the queued pass run one path for both.
 */
const FOLLOWER_SYNCS = {
	// The actor made FOR the card: follows it whole.
	made: {
		plan: (actor, follower) => followerActorPlan(actor, follower),
		async write(actor, plan) {
			if (Object.keys(plan.update).length) await actor.update(plan.update, silent());
			// Removals first: a move renamed on the card is an add and a drop on the same
			// creature's list, and doing it in this order never leaves the two side by side.
			if (plan.remove.length) await actor.deleteEmbeddedDocuments?.("Item", plan.remove, silent());
			if (plan.add.length) {
				await actor.createEmbeddedDocuments?.("Item",
					plan.add.map(m => ({ name: m, type: "npcMove" })), silent());
			}
		},
		failure: "Stonetop | Could not bring this follower's actor back in step.",
	},
	// The NPC a custom follower was recruited from: the stats a follower fights with, fill only.
	recruited: {
		plan: recruitedSync,
		write: (actor, update) => actor.update(update, silent()),
		failure: "Stonetop | Could not give this recruited follower's NPC their stats.",
	},
};

/**
 * Keep every follower's Actor in step with the card it was made from.
 *
 * Run beside ensureFollowerActors, from the same post-render call, and for the same reason: a
 * follower can be renamed, re-tagged, re-armed or given a portrait from the card, the walkthrough,
 * an NPC or monster conversion, a possession or an arcana summon — and every one of those ends in
 * a render of this sheet, so none of them has to know about this. Making the actor once was not
 * enough; it went on wearing the name, face and numbers it was born with.
 *
 * Only the actor made FOR this card (`actorUuid`) follows the card whole. The NPC a follower was
 * recruited from is a document in their own right: changing the card is not a licence to rewrite
 * the villager they came from, so their name, face, tags, notes and moves are never touched. What
 * they DO take is the stats a follower fights with (HP, armor, damage, "Give them stats"), and only
 * where they hold none, since they hold the follower's HP (data/follower-actor.js#recruitedNpcStatsPlan;
 * tests/actors/character/follower-actors.test.js, "a recruited NPC").
 *
 * Current HP is the one thing the card does not govern: the token takes damage on the map. The
 * ceiling follows, and drags the current value down with it when it is lowered past it.
 *
 * The prototype token comes along for free where the portrait moves: writing `img` is what
 * StonetopActor#_syncPrototypeTokenImage watches, and it carries a token that was following.
 *
 * Returns how many actors were brought back into step.
 *
 * @param {Actor}    character
 * @param {object[]} snapshots  the finished cards' drag snapshots (_followerDragSnapshot)
 */
export async function syncFollowerActors(character, snapshots = []) {
	// No early return on a queued pass: it carries the snapshots it was handed, and these are
	// newer, so sweepOnce hands this call's plan to the waiting pass instead.
	//
	// The cheap scan, as above: the steady state is "every actor already matches its card",
	// and the price of that answer on every render must be one walk of a handful of snapshots.
	//
	// Guarded, and separately from the writes below, because this is where a malformed snapshot
	// lands: followerActorPlan reads every field on the card. The same guard ensureFollowerActors
	// keeps, and for the same reason — both are fired and forgotten from the character sheet's
	// post-render with no `.catch` of their own to fall back on, so a throw here is an unhandled
	// rejection on EVERY render of that sheet, and one nothing on screen connects to the sheet
	// the player is looking at.
	const drifted = [];
	try {
		for (const snapshot of snapshots ?? []) {
			const follower = snapshot?.follower;
			if (!follower) continue;
			const actor = worldActorFromUuid(follower.actorUuid);
			if (!actor) {
				// A custom follower recruited from an NPC: that NPC holds their HP, so it takes the
				// stats a follower fights with, fill only (recruitedSync). Never a query to the GM
				// from here, since this runs on every render: a client that cannot write it skips.
				const source = recruitedNpcOf(snapshot.ftype, follower);
				const sync = FOLLOWER_SYNCS.recruited;
				if (source?.isOwner && sync.plan(source, follower, character)) drifted.push({ actor: source, follower, sync });
				continue;
			}
			if (!actor.isOwner) continue;
			const sync = FOLLOWER_SYNCS.made;
			if (sync.plan(actor, follower, character)) drifted.push({ actor, follower, sync });
		}
	} catch (err) {
		console.error("Stonetop | Could not work out which follower actors need updating.", err);
		return 0;
	}
	// Nothing drifted on THESE cards, but a pass already waiting carries older ones (a rename
	// undone before its turn came) and would write them: hand it this call's empty plan.
	if (!drifted.length && !sweepQueued(character, "follower-sync")) return 0;

	// The same queue the creating sweep waits in, for a sharper version of the same reason.
	// Two people with this sheet open both see every write to it, so both would otherwise
	// reconcile in the same instant, and while writing a field twice is merely wasteful,
	// ADDING a move twice leaves the follower carrying it twice, which nothing takes back.
	// sweepOnce's catch covers makerRank, which walks the connected users and asks the
	// character about each one's permissions before any single actor is in hand.
	return sweepOnce(character, "follower-sync", async () => {
		let moved = 0;
		for (const { actor, follower, sync } of drifted) {
			// Re-planned after the wait rather than trusting the scan above, because the whole
			// point of the wait is to let the other client's writes land first.
			const plan = sync.plan(actor, follower, character);
			if (!plan) continue;
			try {
				await sync.write(actor, plan);
				moved++;
			} catch (err) {
				console.warn(sync.failure, actor?.name, err);
			}
		}
		return moved;
	}, "Stonetop | Could not sync this character's follower actors.");
}
