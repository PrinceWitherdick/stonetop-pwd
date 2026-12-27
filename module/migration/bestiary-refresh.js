// Bring the monsters seeded into the world up to the bestiary pack.
//
// SeedActors.js copies every stat block into the Actors sidebar once, when the world is set up, and
// nothing revisits the copies. Two readers then PREFER the world copy over the pack: Deploy and Start
// a Fight reuse it (utils/deployable-actor.js), and the monster browser lets it hide the pack's row
// (dialogs/catalog/MonsterSource.js). So a correction to a stat block never reached a seeded world:
// 90 monster moves kept a core icon that does not exist (fixed in the pack 2026-08-16), the Specter
// kept "lacks vitals", and any later fix to HP, armor or damage would have been hidden the same way.
//
// THE SAME RULE AS THE HELD MOVES (move-refresh.js): a field is brought up to date only while it
// still holds a value the pack itself shipped at some earlier commit (listed by
// scripts/gen-superseded-fields.js from git history), so a GM's edit to a monster is never touched.
// A monster is matched to its pack entry by the compendium source the seed stamped on it, and its
// moves by id (the seed keeps them), else by name. One the GM deleted is not put back, and one they
// added is never matched. The exception is a stat block that RETIRED a move (see monsterRefresh): a copy
// still holding it as shipped loses it, and gains the moves that came in its place. Current HP is play,
// not the stat block: it moves with max HP only on a monster that is unhurt.

import { BESTIARY_PACK, SYSTEM_ID } from "../system-id.js";
import { compendiumSourceOf, deletionUpdate } from "../utils/foundry-compat.js";
import {
	valueHash, sameValue, valueAt as at, matchingMove, compendiumSourceParts, loadGenerated, SUPERSEDED_FORMAT,
} from "./superseded-values.js";
import { hashString, stableStringify } from "../hooks/journal-sync-core.js";
import { SweepFailures } from "./sweep-failures.js";
import { decidedPaths } from "../actors/monster/monster-choice-plan.js";

/**
 * The stat-block fields refreshed on a monster. Not `hp.value`, which is play (see above).
 *
 * The NAME is one of them, on the sheet and on its token. A stat block that printed several kinds of one
 * creature was split into an actor per kind (the Monk, the Guard: see ADDED_MONSTERS in hooks/SeedActors.js),
 * and the actor that was there became one of the kinds. Its world copy has to become that kind too, or
 * the browser lists "The Guard" beside "The Guard (Loyalist)" with nothing to say which guard the first is.
 */
export const MONSTER_PATHS = [
	"name", "prototypeToken.name",
	"system.attributes.hp.max", "system.attributes.armor.value", "system.attributes.armor.source",
	"system.attributes.damage.value", "system.attributes.damage.rollFormula", "system.attributes.instinct.value",
	"system.concept", "system.organization", "system.size", "system.tags", "system.qualities", "system.count",
	"system.entry", "system.notes", "system.creatureType",
];

/** The fields refreshed on each of a monster's moves. */
export const MONSTER_MOVE_PATHS = ["name", "img", "system.description", "system.rollFormula"];

/** A value's hash, exactly: 0 and false are values on a stat block, not absences. PURE. */
export const statHash = value => valueHash(value, { top: false });

/**
 * The updates bringing one document's fields up to `entry`, as `{ path: value }`, or null. PURE.
 *
 * @param {object} held      the world's copy
 * @param {object} entry     the pack's
 * @param {string[]} paths   the fields to compare
 * @param {object} [former]  `{ [path]: hash[] }`, every earlier shipped value
 */
export function fieldRefresh(held, entry, paths, former = {}) {
	const update = {};
	for (const path of paths) {
		const was = at(held, path);
		const now = at(entry, path);
		if (sameValue(was, now, { top: false })) continue;
		if (former?.[path]?.includes(statHash(was))) update[path] = structuredClone(now ?? null);
	}
	return Object.keys(update).length ? update : null;
}

/**
 * Whether a held move is a RETIRED one nobody touched: every refreshed field still holds a value the move
 * shipped with. All of them, not the name alone: most of these moves shipped with no description, so a GM
 * who wrote one left the name as it was, and the move is about to be deleted. PURE.
 *
 * @param {object} move       the world monster's move
 * @param {object} [retired]  `former.retired`: `{ [itemId]: { [path]: hash[] } }`
 */
export function isRetiredAsShipped(move, retired = {}) {
	const shipped = retired[move._id ?? move.id];
	return !!shipped && MONSTER_MOVE_PATHS.every(path => shipped[path]?.includes(statHash(at(move, path))));
}

/** The pack id a world monster was seeded from, or null. PURE. */
export function bestiarySourceId(actor) {
	const source = compendiumSourceParts(compendiumSourceOf(actor));
	return source?.pack === BESTIARY_PACK.split(".").pop() && source.type === "Actor" ? source.id : null;
}

/**
 * What refreshing one seeded monster writes: `{ actor, items }`, the actor update and the embedded
 * move updates, plus `deletes` (move ids) when a retired move is still held as shipped, and `creates`
 * (the pack's own move data) for the moves that came to the stat block in its place; or null. PURE.
 *
 * A RETIRED MOVE is one the pack once shipped on this stat block and no longer does, under its id or its
 * name (`former.retired`, generated from the history). The book never printed it (the Crinwin's "Choke
 * with sinewy fingers"), or prints it for another KIND of the creature, which has an actor of its own
 * (ADDED_MONSTERS in hooks/SeedActors.js), or prints it as one of several to pick, and the sheet asks
 * (data/monster-choices.js). A copy still holding it with every field as it shipped is a copy nobody
 * touched, and loses it; one the GM renamed, wrote on or gave another die is theirs and stays.
 *
 * A MOVE IS ADDED ONLY ON THE PASS THAT RETIRES ONE. Splitting the Monk took three moves off the actor
 * that became the Whitefang monk and gave it two of its own, and a copy that only lost the three would
 * be a monk with one move. That pass happens once: after it the retired moves are gone, so a move the
 * GM later deletes is not put back, which is this file's rule for moves. And only a move that CAME in
 * the retired ones' place is added (`former.came`, from the history: one never shipped beside them). A
 * copy missing any other printed move once had it, so the GM deleted it.
 *
 * @param {object} held     the world monster
 * @param {object} entry    its pack entry, items included
 * @param {object} former   SUPERSEDED_BESTIARY[entry._id]: `{ paths, items: { [itemId]: paths }, retired: { [itemId]: paths }, came: itemId[] }`
 */
export function monsterRefresh(held, entry, former = {}) {
	if (!held || !entry) return null;
	// A field the GM decided is theirs even where it lands on a value the pack once shipped: an
	// Adventurer given "armor and a shield" holds Armor 2, which was the pack's own guess before the
	// choice existed. See actors/monster/monster-choice-plan.js.
	const decided = decidedPaths(held);
	const actor = fieldRefresh(held, entry, MONSTER_PATHS.filter(path => !decided.has(path)), former.paths) ?? {};
	// An unhurt monster stays unhurt at its new size; a hurt one keeps its wounds, and only comes down
	// to a smaller max it would otherwise sit above (MonsterModel does not clamp).
	const maxPath = "system.attributes.hp.max";
	if (maxPath in actor) {
		const hp = Number(at(held, "system.attributes.hp.value"));
		const max = Number(actor[maxPath]);
		if (hp === Number(at(held, maxPath)) || hp > max) actor["system.attributes.hp.value"] = max;
	}
	const packMoves = entry.items ?? [];
	const items = [];
	const deletes = [];
	for (const move of held.items ?? []) {
		const id = move._id ?? move.id;
		if (isRetiredAsShipped(move, former.retired)) { deletes.push(id); continue; }
		const source = matchingMove(packMoves, move);
		if (!source) continue;
		const update = fieldRefresh(move, source, MONSTER_MOVE_PATHS, former.items?.[source._id]);
		if (update) items.push({ _id: id, ...update });
	}
	const creates = [];
	if (deletes.length) {
		const kept = (held.items ?? []).filter(move => !deletes.includes(move._id ?? move.id));
		for (const move of packMoves) {
			// A move renamed in the pack under its old id is matched by id; the rest are new.
			if (former.came?.includes(move._id) && !matchingMove(kept, move)) creates.push(structuredClone(move));
		}
	}
	if (!Object.keys(actor).length && !items.length && !deletes.length) return null;
	return { actor: Object.keys(actor).length ? actor : null, items, ...(deletes.length ? { deletes } : {}), ...(creates.length ? { creates } : {}) };
}

/**
 * A monster's moves in the order the book prints them: the pack's order for every move the pack has
 * (matched by id, else by name), then any the GM added, as they stood. PURE.
 *
 * A move the refresh adds lands at the END of the actor's items, which is where Foundry puts anything
 * new, so the Whitefang monk's own two moves came after the one it kept and the sheet (which lists
 * moves as they are stored, on purpose) no longer read as the stat block does.
 *
 * @param {object[]} held  the monster's moves, as data
 * @param {object[]} pack  the pack entry's moves
 * @returns {object[]} `held`, reordered
 */
export function movesInBookOrder(held, pack) {
	const left = [...held];
	const ordered = [];
	for (const move of pack) {
		const held = matchingMove(left, move);
		if (held) ordered.push(...left.splice(left.indexOf(held), 1));
	}
	return [...ordered, ...left];
}

/**
 * Take a monster's retired moves off and put the moves that came in their place on, in the book's order.
 *
 * An actor's items cannot be reordered in place, so every move from the first one out of place on is taken
 * off with the retired and put back as it is, under its own id: nothing that points at a move (the live
 * armor boost's `moveId`) is left dangling, and whatever the GM wrote on a move goes back with it. The
 * pack's go on under the pack's ids, so the next refresh matches them by id like the rest.
 *
 * Between the delete and the create those moves are nowhere but here, and a dropped connection would
 * lose them, the GM's own included. So they are written down on the actor first, and `putBackMoves`
 * finishes the job on the next load.
 */
async function swapMoves(actor, { deletes, creates }, packMoves) {
	const kept = actor.items.filter(i => i.type === "monsterMove" && !deletes.includes(i.id)).map(i => i.toObject());
	const ordered = movesInBookOrder([...kept, ...creates], packMoves);
	let stay = 0;
	while (stay < kept.length && ordered[stay]._id === kept[stay]._id) stay++;
	const out = ordered.slice(stay);
	await actor.update({ [MOVES_OUT_PATH]: out });
	await actor.deleteEmbeddedDocuments("Item", [...deletes, ...kept.slice(stay).map(m => m._id)]);
	await actor.createEmbeddedDocuments("Item", out, { keepId: true });
	await actor.update(deletionUpdate(MOVES_OUT_PATH));
}

/** Where `swapMoves` writes down the moves it has taken off, for as long as they are off. */
const MOVES_OUT_FLAG = "movesOut";
const MOVES_OUT_PATH = `flags.${SYSTEM_ID}.${MOVES_OUT_FLAG}`;

/**
 * Put back the moves an interrupted `swapMoves` left off a monster. With a move still on it that the
 * refresh would delete, the delete never happened, so nothing is missing and the refresh simply runs
 * again. A retired move the GM edited is no such sign: it stays on through the swap.
 *
 * @returns {Promise<boolean>} whether the monster was written to
 */
async function putBackMoves(actor, retired = {}) {
	const out = actor.flags?.[SYSTEM_ID]?.[MOVES_OUT_FLAG];
	if (!Array.isArray(out)) return false;
	const untouched = actor.items.some(i => isRetiredAsShipped(i, retired));
	const missing = untouched ? [] : out.filter(move => !actor.items.some(i => i.id === move._id));
	if (missing.length) await actor.createEmbeddedDocuments("Item", missing, { keepId: true });
	await actor.update(deletionUpdate(MOVES_OUT_PATH));
	return true;
}

/**
 * Refresh every monster seeded from the bestiary pack. Per version, from Ready. Throws when the pack
 * cannot be read, so the gate retries on the next load.
 *
 * @param {object} [options]
 * @param {Iterable} [options.actors]
 * @param {(ids: string[]) => Promise<object[]>} [options.getEntries]  the pack's documents (tests)
 * @param {object} [options.superseded]  the former values (tests); the generated data otherwise
 * @returns {Promise<number>} how many monsters were written to
 */
export async function refreshSeededMonsters({ actors = globalThis.game?.actors ?? [], getEntries = null, superseded = null } = {}) {
	// Monsters only: an actor of another kind carrying a bestiary source (an NPC built off a stat
	// block) has a schema of its own, and is not a seeded copy of the pack's.
	const seeded = [...actors].filter(actor => actor?.type === "monster")
		.map(actor => ({ actor, id: bestiarySourceId(actor) })).filter(s => s.id);
	if (!seeded.length) return 0;
	const former = superseded ?? await loadGenerated(() => import("./data/superseded-bestiary.js"), {
		formatKey: "SUPERSEDED_FORMAT", expected: SUPERSEDED_FORMAT, exportName: "SUPERSEDED_BESTIARY",
		stale: "the superseded-bestiary data is out of date; seeded monsters are left as they are",
	});
	const ids = [...new Set(seeded.map(s => s.id))].filter(id => former[id]);
	if (!ids.length) return 0;
	const entries = await (getEntries ?? readPack)(ids);
	const byId = new Map(entries.map(e => [e._id, e]));
	let written = 0;
	const failures = new SweepFailures("refreshing seeded monsters");
	for (const { actor, id } of seeded) {
		await failures.attempt(actor.name, async () => {
			const putBack = await putBackMoves(actor, former[id]?.retired);
			const r = monsterRefresh(actor, byId.get(id), former[id] ?? {});
			if (!r) { if (putBack) written += 1; return; }
			if (r.actor) await actor.update(r.actor);
			if (r.items.length) await actor.updateEmbeddedDocuments("Item", r.items);
			if (r.creates) await swapMoves(actor, r, byId.get(id).items);
			else if (r.deletes) await actor.deleteEmbeddedDocuments("Item", r.deletes);
			written += 1;
		});
	}
	failures.throwIfAny();
	return written;
}

async function readPack(ids) {
	const pack = globalThis.game?.packs?.get(BESTIARY_PACK);
	if (!pack) throw new Error(`the ${BESTIARY_PACK} pack is not available`);
	const docs = await pack.getDocuments({ _id__in: ids });
	return docs.map(d => d.toObject());
}

/**
 * A fingerprint of everything refreshed on a stat block, as the generator saw it, so a pack edit
 * made since the data was generated is caught (tests/migration/superseded-data-fresh.test.js). PURE.
 */
export function monsterFingerprint(entry) {
	const fields = Object.fromEntries(MONSTER_PATHS.map(p => [p, statHash(at(entry, p))]));
	const moves = (entry.items ?? []).map(m => [m._id, ...MONSTER_MOVE_PATHS.map(p => statHash(at(m, p)))]);
	return hashString(stableStringify({ fields, moves }));
}
