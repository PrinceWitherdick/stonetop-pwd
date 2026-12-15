import { getSetting, setSetting } from "../settings.js";
import { info, error } from "../utils/logger.js";
import { ensurePackIndex } from "../utils/pack-index.js";
import { invalidateLocationSummaryIndex } from "../locations/location-tooltips.js";
import { makeRewriter, remapPageData, managedHash, managedContentHash, carryOverPageState, planPageRefresh, planSourceRestamp } from "./journal-sync-core.js";
import { compendiumSourceOf } from "../utils/foundry-compat.js";
import { progressSlice, progressSubSlice } from "../utils/progress-slice.js";
import { makePaintYielder } from "../utils/paint-yield.js";
import { countOf } from "../utils/plural.js";
import { SEEDED_FOLDER_COLORS, rawFolderColor, planSeededFolderColorUpdates, seededFolderColorSignature } from "./seeded-folder-colors.js";
import { isOurCompendiumRef, seededSourceKeys, compendiumRefTail } from "../migration/compat.js";
import { SYSTEM_ID, JOURNAL_PACK } from "../system-id.js";

// On a fresh world, copy the system's "Stonetop" JournalEntry compendium (the
// gazetteer — Locations, Lore, the bundled Journals, and the bestiary codex) into
// the world's Journal sidebar so the GM has it ready to browse and edit without
// manually importing the pack. The bestiary codex (~160 `bestiary`-page reference
// entries) is seeded too, so monsters turn up in the world's journal search and the
// GM can edit their questions in place.
//
// Runs once per world, guarded by the `seedingComplete` world setting, GM-only.
// `importJournalPack` recreates the compendium's folder tree — the four gazetteer
// trees (Lore, Places, Bestiary, Reference) at the sidebar root, keeping their
// organisation. They sit at the top level (not under a wrapper folder) so the deepest
// tree, the Bestiary codex, stays within Foundry's folder-render depth. An older scheme
// grouped them under a "The World" folder; unnestSeededWorldRootOnce migrates those.
//
// Cross-links between the imported journals are then rewritten from their
// `@UUID[Compendium…]` form to point at the freshly-created world copies, so a GM
// browsing the seeded journals stays inside the world. Links that target things we
// do NOT seed — the monster stat-block (Actor) and arcana (Item) compendiums —
// stay pointed at the compendium, where they live.

// The fresh-start orientation journal. Its compendium source is hidden from
// players (`ownership.default: 0`); once seeded we open up the world copy to
// OBSERVER so every player can read it — and `_openSettingOverviewOnce` (in
// hooks/Ready.js) pops it open for each user the first time they connect.
const SETTING_OVERVIEW_NAME = "Setting Overview";

// The name of the retired top-level wrapper folder that older seeds grouped the four
// gazetteer trees under. Kept only so unnestSeededWorldRootOnce can find and remove it in
// worlds seeded under that scheme; new seeds place the trees at the sidebar root.
const WORLD_FOLDER_NAME = "The World";

// Where each phase of the seed sits on the step's overall bar, for the first-load setup
// window (hooks/WorldSetup.js). The import dominates the wall clock; the two per-entry
// passes that follow are the part that can actually report motion, so they get the tail.
// Boundaries rather than widths, so the three visibly tile 0–1 (see progressSlice).
const SEED_PHASES = {
	import: [0, 0.55],
	remap:  [0.55, 0.85],
	stamp:  [0.85, 1],
};

/**
 * Whether this world still owes the gazetteer/journal import. The seed's own guard, lifted
 * out so the first-load setup window (hooks/WorldSetup.js) can list only the work that is
 * really coming without restating the conditions.
 */
export function needsJournalSeed() {
	return !!game.user?.isGM && !getSetting("seedingComplete");
}

export async function seedCompendiumJournalsOnce({ onProgress } = {}) {
	if (!needsJournalSeed()) return;

	const packs = game.packs.filter(
		p => p.documentName === "JournalEntry"
			&& p.metadata?.packageName === SYSTEM_ID
	);

	// compendium entry uuid → freshly-imported world entry uuid. The generators'
	// cross-links all target whole entries, so an entry-level map is enough and we
	// don't depend on import preserving ids. Entry names are unique within a pack,
	// so name is a safe join key.
	const linkMap = new Map();
	const created = [];

	// Each pack owns an equal slice of the import share, and reports where it is within it.
	const packBounds = progressSubSlice(SEED_PHASES.import, packs.length);

	onProgress?.({ fraction: 0, detail: "Reading the Stonetop compendium" });
	for (const [i, pack] of packs.entries()) {
		try {
			const docs = await importJournalPack(pack, null, {
				onProgress: progressSlice(onProgress, packBounds(i)),
			});
			if (!Array.isArray(docs)) continue;
			await ensurePackIndex(pack.collection);
			const worldUuidByName = new Map(docs.map(d => [d.name, d.uuid]));
			for (const idx of pack.index) {
				const worldUuid = worldUuidByName.get(idx.name);
				if (worldUuid) linkMap.set(`Compendium.${pack.collection}.JournalEntry.${idx._id}`, worldUuid);
			}
			created.push(...docs);
		} catch (err) {
			error(`Failed to seed journals from ${pack.collection}:`, err);
		}
	}

	await remapCrossLinks(created, linkMap, { onProgress: progressSlice(onProgress, SEED_PHASES.remap) });
	// Record the baseline fingerprint of each seeded entry (after the link remap, so
	// it matches what's stored) plus the version it was seeded at. Future loads use
	// this to tell a pristine entry — safe to refresh to a newer shipped version —
	// from one the GM has edited. See planJournalSync.
	await stampJournalBaselines(created, { onProgress: progressSlice(onProgress, SEED_PHASES.stamp) });
	await setSetting("journalSyncVersion", game.system.version);
	await openSettingOverviewToPlayers(created);

	// The seeded world journals carry the same `flags.stonetop.summary` as their
	// compendium source; drop the cached tooltip index so it rebuilds and the
	// rewritten (world-uuid) cross-links get their hover summaries.
	invalidateLocationSummaryIndex();

	// Set the flag regardless of partial failures: a retry would re-import the
	// packs that already succeeded and duplicate them, which is worse than a gap.
	await setSetting("seedingComplete", true);

	if (created.length) {
		info(`Seeded ${created.length} journal entries from compendiums into the world.`);
		ui.notifications?.info(`Stonetop: imported ${created.length} journal entries into your world.`);
	}
}

// One-time un-nest of the seeded "The World" wrapper. Earlier versions grouped the four
// gazetteer trees (Bestiary, Lore, Places, Reference) under a single top-level "The World"
// JournalEntry folder. That extra level pushed the deepest tree — the Bestiary codex, nested
// The World > Bestiary > section > region > entry — past Foundry's folder-render depth, so
// its region folders and their entries silently stopped showing (in the sidebar AND the
// compendium). We now seed the four trees at the sidebar root instead, one level shallower.
// For worlds seeded under the old scheme, lift each of "The World"'s children up to the root
// and delete the now-empty wrapper. GM-only; guarded by `worldRootUnnested` so it runs once
// and never fights a GM who later makes their own "The World" folder. A fresh world seeded
// under the new scheme has no such folder, so this is a no-op that just records the flag.
export async function unnestSeededWorldRootOnce() {
	if (!game.user?.isGM) return;
	if (getSetting("worldRootUnnested")) return;

	const world = (game.folders ?? []).find(f =>
		f.type === "JournalEntry" && f.name === WORLD_FOLDER_NAME && !f.folder
	);
	if (world) {
		try {
			// Reparent every direct child to the root FIRST, so the wrapper is empty when we
			// delete it — never relying on Foundry's folder-delete content handling.
			const children = (game.folders ?? []).filter(
				f => f.type === "JournalEntry" && (f.folder?.id ?? null) === world.id
			);
			if (children.length) {
				await Folder.updateDocuments(children.map(f => ({ _id: f.id, folder: null })));
			}
			await world.delete();
			info(`Un-nested ${countOf(children.length, "gazetteer tree")} from the "${WORLD_FOLDER_NAME}" folder.`);
		} catch (err) {
			error(`Failed to un-nest the seeded "${WORLD_FOLDER_NAME}" folder:`, err);
			return; // leave the flag unset so the next load retries
		}
	}
	await setSetting("worldRootUnnested", true);
}

// Import every entry in a journal pack into the world, recreating the folder
// subtree the entries use so the world mirrors the compendium's layout. The trees
// seed at the sidebar root (`rootParentId` is null). Folder resolution is best-effort
// — anything it can't place falls back to that root rather than failing the whole
// seed. Returns the created entries.
async function importJournalPack(pack, rootParentId = null, { onProgress } = {}) {
	const seed = await pack.getDocuments();
	if (!seed.length) return [];

	const packFolders = new Map();
	for (const f of pack.folders ?? []) packFolders.set(f.id, f);

	// Recreate a compendium folder (and its ancestors) in the world, memoised.
	// A null parent (compendium top-level folder, or an entry filed loose) maps
	// to `rootParentId` (the sidebar root), so the trees land at the top level.
	const worldFolderId = new Map();
	async function resolveFolder(cf) {
		const id = cf?.id ?? null; // `cf` is a Folder doc (or null)
		if (!id) return rootParentId;
		if (worldFolderId.has(id)) return worldFolderId.get(id);
		const folder = packFolders.get(id);
		if (!folder) return rootParentId;
		const parentId = await resolveFolder(folder.folder);
		// Reuse an existing world folder of the same name/parent (e.g. from an
		// earlier partial seed) instead of creating a duplicate.
		const existing = (game.folders ?? []).find(f =>
			f.type === "JournalEntry" && f.name === folder.name && (f.folder?.id ?? null) === parentId
		);
		const wf = existing ?? await Folder.create({
			name: folder.name, type: "JournalEntry", folder: parentId,
			sort: folder.sort ?? 0, color: rawFolderColor(folder),
		});
		worldFolderId.set(id, wf.id);
		return wf.id;
	}

	// Skip entries already present in the world (matched on the compendium source
	// `fromCompendium` stamps), so the seed is idempotent: if an earlier run only
	// imported some packs/entries — e.g. a partial failure — re-running imports just
	// the missing ones rather than duplicating what's already there. Matched without the
	// package id, so a world seeded under an older system id is not re-imported wholesale.
	const alreadySeeded = seededSourceKeys(game.journal);

	// fromCompendium prepares each doc for world creation (drops the id, stamps
	// `_stats.compendiumSource`) exactly as core's importAll does; we keep sort so
	// the seeded entries retain their authored order, and place them by folder.
	const data = [];
	for (const [i, d] of seed.entries()) {
		if (alreadySeeded.has(compendiumRefTail(d.uuid))) continue;
		const obj = game.journal.fromCompendium(d, { clearSort: false });
		obj.folder = await resolveFolder(d.folder);
		data.push(obj);
		// Folder resolution is the awaited part of this loop, so this is where the pack's
		// slice actually advances. The bulk create that follows is one round trip and
		// reports as the slice's last tick.
		onProgress?.({ fraction: (i + 1) / seed.length, detail: `Preparing ${data.length} journal entries` });
	}
	if (!data.length) return [];
	onProgress?.({ fraction: 1, detail: `Creating ${data.length} journal entries` });
	return JournalEntry.createDocuments(data);
}

// Grant players read access to the seeded Setting Overview journal so the
// fresh-start auto-open (hooks/Ready.js) can show it to them. Edits the world
// copy only; the compendium source stays GM-only.
async function openSettingOverviewToPlayers(entries) {
	const overview = entries.find(e => e.name === SETTING_OVERVIEW_NAME);
	if (!overview) return;
	const observer = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
	if (overview.ownership?.default >= observer) return;
	try {
		await overview.update({ "ownership.default": observer });
	} catch (err) {
		error(`Failed to grant players access to "${SETTING_OVERVIEW_NAME}":`, err);
	}
}

// Rewrite @UUID links that target a seeded journal so they open the world copy.
// Links to documents we didn't import (bestiary, arcana) aren't in `linkMap`, so
// the replacer leaves them as compendium links.
async function remapCrossLinks(entries, linkMap, { onProgress } = {}) {
	if (!linkMap.size) return;
	const rewrite = makeRewriter(linkMap);
	for (const [i, entry] of entries.entries()) {
		onProgress?.({ fraction: i / entries.length, detail: `Linking cross-references (${i + 1} of ${entries.length})` });
		const updates = [];
		for (const page of entry.pages ?? []) {
			// Structured "location" pages keep their cross-links in system.sections
			// (prose bodies, Q&A, and grouped Dangers), not text.content; text pages in
			// text.content. `remapPageData` rewrites both in place — clone first, then
			// only write back the pages it actually changed.
			const obj = page.toObject();
			const before = JSON.stringify(page.type === "location" ? obj.system : obj.text);
			remapPageData(obj, rewrite);
			const after = JSON.stringify(page.type === "location" ? obj.system : obj.text);
			if (after === before) continue;
			updates.push(page.type === "location"
				? { _id: page.id, "system.sections": obj.system.sections }
				: { _id: page.id, "text.content": obj.text.content });
		}
		if (updates.length) {
			try { await entry.updateEmbeddedDocuments("JournalEntryPage", updates); }
			catch (err) { error(`Failed to remap cross-links in "${entry.name}":`, err); }
		}
	}
}

// Stamp each seeded entry with the fingerprint + version of the content we wrote, so
// later loads can tell a pristine entry from a GM-edited one (see managedHash).
async function stampJournalBaselines(entries, { onProgress } = {}) {
	const version = game.system.version;
	for (const [i, entry] of entries.entries()) {
		onProgress?.({ fraction: i / entries.length, detail: `Fingerprinting journals (${i + 1} of ${entries.length})` });
		try { await entry.setFlag(SYSTEM_ID, "journalSync", { hash: managedHash(entry.toObject()), version }); }
		catch (err) { error(`Failed to fingerprint seeded journal "${entry.name}":`, err); }
	}
}

// Tint the seeded gazetteer's four top-level trees (Bestiary, Lore, Places, Reference)
// so they read apart at a glance in the Journal sidebar. Only folders still at the default
// (uncoloured) are touched, so a GM who has recoloured one keeps their choice — the "unless
// the user changed it from the default" guard. Fresh worlds don't need this: the seed copies
// the compendium folder colours as it imports (resolveFolder), so those already match. This
// path is for worlds seeded before the colours shipped.
//
// GM-only; a no-op until the world has been seeded. Re-runs whenever the shipped colour
// scheme changes (guarded by the `seededFolderColorsSignature` world setting) so newly
// added or re-tinted categories reach already-seeded worlds — safe to repeat because it
// only ever colours still-default folders.
export async function syncSeededFolderColors() {
	if (!game.user?.isGM) return;
	if (!getSetting("seedingComplete")) return;
	// The recolour below matches each category by its TOP-LEVEL name, so it can only find the
	// gazetteer trees once unnestSeededWorldRootOnce has lifted them out of the retired "The
	// World" wrapper. That migration runs just before this in the ready chain but swallows its
	// own failures, so on a load where it did not complete the trees are still nested: a run
	// here would match nothing yet stamp the signature below, freezing the old colours in for
	// good (the next load's un-nest succeeds, but this early-returns on the matching signature).
	// Wait for the un-nest to record success; it retries next load on failure, and this follows.
	if (!getSetting("worldRootUnnested")) return;
	const signature = seededFolderColorSignature();
	const previous = getSetting("seededFolderColorsSignature");
	if (previous === signature) return;

	// Colours we applied under the previous scheme (parsed from the stored "Name=#hex|…"
	// signature): a folder still holding one of these is ours to re-tint; any other
	// non-default colour is the GM's own and left alone.
	const ownedColors = new Set(
		String(previous ?? "").split("|").map(part => part.split("=")[1]).filter(Boolean)
	);
	const updates = planSeededFolderColorUpdates(game.folders, SEEDED_FOLDER_COLORS, ownedColors);
	if (updates.length) {
		try {
			await Folder.updateDocuments(updates);
			info(`Coloured ${countOf(updates.length, "seeded gazetteer folder")}.`);
		} catch (err) {
			error("Failed to colour seeded gazetteer folders:", err);
			return; // leave the signature unstamped so the next load retries
		}
	}
	await setSetting("seededFolderColorsSignature", signature);
}

// The merged journal compendium every seeded/imported world entry originates from.
const JOURNAL_PACK_ID = JOURNAL_PACK;

// Restore the `_stats.compendiumSource` stamp on world journals imported from our pack
// without it — a GM who deleted the world journals and re-imported the compendium another
// way (dropping the compiled pack's documents straight in) ends up with un-stamped copies.
// The render-time enhancers already recognise these by their baked `flags.stonetop` (see
// isStonetopJournalEntry), but the managed update channel + cross-link remap still key on
// the source stamp, so put it back. `compendiumSource` is a writable (non-server-managed)
// `_stats` field, so a plain update sticks. GM-only; idempotent — a no-op once every entry
// is stamped, so it's safe to run every load ahead of planJournalSync.
export async function restampSeededJournalSources() {
	if (!game.user?.isGM) return;
	const pack = game.packs.get(JOURNAL_PACK_ID);
	if (!pack) return;
	let updates;
	try {
		updates = planSourceRestamp(
			game.journal ?? [], (await ensurePackIndex(pack.collection))?.index ?? [], pack.collection);
	} catch (err) {
		error("Failed to index the journal pack for re-stamping:", err);
		return;
	}
	if (!updates.length) return;
	try {
		await JournalEntry.updateDocuments(updates);
		info(`Restored the compendium-source stamp on ${countOf(updates.length, "imported journal")}.`);
	} catch (err) {
		error("Failed to restamp imported journal sources:", err);
	}
}

// compendium-entry uuid → world-entry uuid, drawn from journals already seeded into
// the world (each stamped with its `compendiumSource`). Mirrors the map the seed
// builds during import, so the update path rewrites new content's links the same way.
// A GM's duplicate is left out, so links keep going to the copy that was seeded.
function buildWorldLinkMap() {
	const map = new Map();
	for (const j of game.journal ?? []) {
		const src = compendiumSourceOf(j);
		if (isOurCompendiumRef(src) && !isWorldDuplicate(j)) map.set(src, j.uuid);
	}
	return map;
}

// A journal the GM duplicated from a seeded one. Core's Duplicate keeps the original's
// `_stats.compendiumSource` and adds `_stats.duplicateSource` naming the world original
// (ClientDocument#clone's addSource), so without this the copy reads as a seeded entry: an
// untouched one would be refreshed and renamed back to the shipped name. Seeding never clones a
// world journal, so no entry we made carries the mark.
// Guarded by journal-version-sync.test.js "leaves a GM's duplicate of a seeded journal alone".
function isWorldDuplicate(entry) {
	return String(entry?._stats?.duplicateSource ?? "").startsWith("JournalEntry.");
}

/**
 * Whether the journal update channel has anything to do this load. The sync's own guard,
 * lifted out for the same reason needsJournalSeed is: the first-load setup window
 * (hooks/WorldSetup.js) decides whether to open on it, and a second copy of these conditions
 * would be a second thing to keep in step.
 *
 * Deliberately NOT folded into pendingSetupWork(): that reports the one-time content IMPORTS
 * a world still owes, and this is per-version maintenance an already-seeded world does
 * forever. They answer different questions and are gated separately.
 *
 * Only the active GM runs it. Two GMs loading after the same release would otherwise each plan
 * against the old pages and write over each other (journal-version-sync.test.js "is a job for
 * one GM"). Core names no active GM before its users are known, and then any GM may.
 */
export function needsJournalSync() {
	const activeGM = game.users?.activeGM;
	return !!game.user?.isGM
		&& (!activeGM || !!activeGM.isSelf)
		&& !!getSetting("seedingComplete")
		&& getSetting("journalSyncVersion") !== game.system?.version;
}

// Every entry the journal pack ships, keyed by its package-id-free identity so a world seeded
// under an older system id still matches its source (see compendiumRefTail).
//
// One bulk read in place of a `fromUuid` per world entry. The sync walks ~240 seeded entries
// on the GM's first load after EVERY version bump, including the majority of releases that
// change no journal content at all, and it does it on the awaited ready path. Returning an
// empty map on failure is not a silent loss: the caller falls back to resolving that entry's
// source on its own, which is what this replaced.
async function shippedJournalsByTail() {
	const pack = game.packs.get(JOURNAL_PACK_ID);
	if (!pack) return new Map();
	try {
		const docs = await pack.getDocuments();
		return new Map(docs.map(doc => [compendiumRefTail(doc.uuid), doc]).filter(([tail]) => tail));
	} catch (err) {
		error("Failed to read the journal pack for the version sync:", err);
		return new Map();
	}
}

// One entry's baseline stamp as update data, so a few hundred of them can go in a single
// call. A DOTTED key, which is what makes this equivalent to setFlag: it merges into the
// entry's existing flags rather than replacing the whole `flags` object and taking the
// reader's checkbox state (`flags.stonetop.checks`) with it. The hyphen in the scope is safe
// here because this is a string key, not a property access.
//
// `hash` is the entry as it stands; `shipped` is the managedContentHash of what ships, kept
// apart because a refresh can leave the two pages arrays in different orders (planPageRefresh).
// `name` is the entry's shipped name, which no fingerprint covers: it tells a release that
// renamed the entry from a GM who did (planJournalSync).
function stampUpdate(entry, hash, version, shipped, name) {
	return { _id: entry.id, [`flags.${SYSTEM_ID}.journalSync`]: { hash, version, shipped, name } };
}

// What an edited entry was last told about: the shipped fingerprint it was compared with, paired
// with the baseline it was compared over. Written beside the baseline (`journalSync.kept`), never
// over it, so the entry still reads as edited and is still never refreshed. Paired so a `kept` left
// from an earlier edit, under a baseline since re-stamped, is never mistaken for this one's.
function keptStampUpdate(entry, baseHash, shippedHash) {
	return { _id: entry.id, [`flags.${SYSTEM_ID}.journalSync.kept`]: { base: baseHash, shipped: shippedHash } };
}

/**
 * The shipped fingerprint an edited entry was last compared with: its `kept` one, or the one its
 * baseline was stamped with. A baseline stamped before `shipped` was recorded is its own: those
 * stamps were all taken of pages laid out in shipped order, so the entry's hash is the shipped one.
 */
function lastShippedHash(baseline) {
	if (baseline?.kept?.base === baseline?.hash && baseline?.kept?.shipped) return baseline.kept.shipped;
	return baseline?.shipped ?? baseline?.hash;
}

// On a system-version bump, roll newly-shipped journal content into the world — but
// only for entries the GM hasn't touched. An entry is "pristine" when its current
// content fingerprint still equals the baseline we stamped when we last wrote it; a
// mismatch means the GM edited it, so we leave it and just point them at the
// compendium for the latest. Pristine entries whose shipped content actually changed
// are refreshed in place; the rest only have their version stamp bumped.
//
// Runs GM-only, once per version (guarded by the `journalSyncVersion` setting). Does
// nothing until the world has been seeded — fresh installs go through the seed path.
//
// Two halves, so the setup window can decide whether to open at all: planJournalSync reads
// and compares without writing anything, and applyJournalSync does the writes. Most releases
// change no journal content, and on those the plan has nothing to refresh, so the window stays
// shut and the apply is one batched stamp write. See hooks/WorldSetup.js.

/**
 * The read-only half of the version sync: compare every seeded entry with what this version
 * ships and decide what to do with it. Writes nothing.
 *
 * `refresh` are pristine entries whose shipped content changed, `stamps` are baseline writes
 * only (content already right, or a legacy entry adopting a baseline), and `keptEdits` names
 * entries the GM edited AND whose shipped content moved on since they were last compared. An
 * edited entry whose shipped content has not changed is in none of them: it is missing nothing
 * new, so there is nothing to tell the GM about. Each one named gets a `kept` stamp (in `stamps`)
 * recording what it was compared with, so the next release names it only if it changes again.
 *
 * `legacyEdits` names entries seeded before baselines existed whose world copy differs from
 * what ships. Left alone like an edit, but kept out of `keptEdits`: with no baseline there is
 * no telling whether THIS version changed them, and they would otherwise be announced as
 * "also changed" on every release for as long as the world lives.
 *
 * Reports `{ fraction, detail }` per entry when given `onProgress`.
 *
 * @returns {Promise<{version: string, refresh: object[], stamps: object[], keptEdits: string[], legacyEdits: string[]} | null>}
 *          null when the sync has nothing to do this load.
 */
export async function planJournalSync({ onProgress } = {}) {
	if (!needsJournalSync()) return null;
	const version = game.system.version;

	const rewrite = makeRewriter(buildWorldLinkMap());
	const shipped = await shippedJournalsByTail();
	const entries = (game.journal ?? []).filter(e => isOurCompendiumRef(compendiumSourceOf(e)) && !isWorldDuplicate(e));
	const refresh = [], stamps = [], keptEdits = [], legacyEdits = [];
	// Prefetching the pack took every await out of this loop, which is the point, but it also
	// means the loop would hold the main thread from the first entry to the last and nothing
	// could draw a frame. The yield goes at the TOP of the body because the branches below
	// `continue`, and those are exactly the cheap-and-common ones a bottom-of-body yield would
	// skip. See paint-yield.js.
	const yieldToPaint = makePaintYielder();

	for (const [index, entry] of entries.entries()) {
		onProgress?.({
			fraction: (index + 1) / entries.length,
			detail: `Checking ${index + 1} of ${entries.length}`,
		});
		await yieldToPaint();
		const src = compendiumSourceOf(entry);
		const source = shipped.get(compendiumRefTail(src)) ?? await fromUuid(src);
		if (!source) continue; // entry dropped from the pack this version — leave the world copy

		// The newly-shipped content, with its links remapped to this world's copies.
		const srcData = source.toObject();
		const newPages = (srcData.pages ?? []).map(p => remapPageData(p, rewrite));
		// `newHash` is only for a `kept` or `shipped` stamped before managedContentHash existed;
		// content is compared with `newContent`, which follows `sort`, not the pages array.
		const newHash = managedHash({ pages: newPages });
		const newContent = managedContentHash({ pages: newPages });

		const worldData = entry.toObject();
		const worldHash = managedHash(worldData);
		const worldContent = managedContentHash(worldData);
		const baseline = entry.getFlag(SYSTEM_ID, "journalSync");
		// Holding exactly what ships, which settles it whatever the baseline says: there is no edit
		// of the GM's to keep. This is what recovers an entry whose refresh landed but whose stamp
		// did not, which would otherwise read as edited and never be refreshed again
		// (journal-version-sync.test.js "takes back an entry whose refresh landed unstamped").
		const holdsShipped = worldContent === newContent;
		// GM-edited: fingerprint drifted from what we last wrote. Hands off. Only worth a mention
		// when this version ships something other than what the entry was last compared with;
		// otherwise the GM is missing nothing, and saying "kept your edits" on every release is noise.
		if (baseline?.hash && baseline.hash !== worldHash && !holdsShipped) {
			const seen = lastShippedHash(baseline);
			if (seen !== newContent && seen !== newHash) {
				keptEdits.push(entry.name);
				stamps.push(keptStampUpdate(entry, baseline.hash, newContent));
			}
			continue;
		}

		// No baseline yet (seeded before this feature shipped): only adopt one if the
		// world copy still matches the shipped content — otherwise we can't tell an edit
		// from version drift, so we never risk clobbering it.
		if (!baseline?.hash) {
			if (holdsShipped) stamps.push(stampUpdate(entry, worldHash, version, newContent, srcData.name));
			else legacyEdits.push(entry.name);
			continue;
		}

		// Pristine. If the shipped content is unchanged, just bump the version stamp, unless this
		// release renamed the entry. The shipped name it was last stamped with tells: the entry's
		// own name may be the GM's, which only a content refresh puts back. A baseline from before
		// names were stamped has none, and is taken as unrenamed. A refresh that failed after its
		// pages landed is re-stamped with a name other than the shipped one, so this also finishes it
		// (journal-version-sync.test.js "finishes a rename that failed after the pages landed").
		const renamed = baseline.name !== undefined && baseline.name !== srcData.name;
		if (holdsShipped && !renamed) { stamps.push(stampUpdate(entry, worldHash, version, newContent, srcData.name)); continue; }

		// Pristine and the shipped version differs → the apply refreshes it.
		refresh.push({ entry, srcData, newPages, newContent, baseline });
	}

	return { version, refresh, stamps, keptEdits, legacyEdits };
}

/** What the sync says about the changed journals it left alone because they hold the GM's edits. */
export function keptEditsText(n) {
	return `kept your edits in ${n} (the latest is in the compendium)`;
}

/**
 * The writing half of the version sync: refresh what the plan said to refresh, stamp the
 * baselines, and record this version as done.
 *
 * Reports `{ fraction, detail }` per refreshed entry when given `onProgress`.
 *
 * Returns `{ stamped }`. False means the pass deliberately left this version unrecorded so the
 * next load retries it, which the caller has to know about: a row that ticks itself off green
 * after a write that did not land is worse than no row. That covers a refresh that threw as
 * well as a failed stamp write: the entry's baseline is re-stamped over whatever part of the
 * refresh landed, so it is still pristine and the retry finishes the job, where recording the
 * version would leave it stale until the next release.
 *
 * `notify: false` drops the summary toast, for a caller whose window already says the same.
 *
 * @returns {Promise<{stamped: boolean, updated: string[], failed: string[]}>}
 */
export async function applyJournalSync(plan, { onProgress, notify = true } = {}) {
	if (!plan) return { stamped: true, updated: [], failed: [] };
	const { version, refresh, stamps, keptEdits, legacyEdits = [] } = plan;
	const updated = [], failed = [];

	for (const [index, { entry, srcData, newPages, newContent, baseline }] of refresh.entries()) {
		onProgress?.({
			fraction: (index + 1) / refresh.length,
			detail: `Updating ${entry.name} (${index + 1} of ${refresh.length})`,
		});
		// Refresh the entry's pages in place, carrying over reader state (checkbox ticks) the
		// content hash doesn't track so updating the content doesn't wipe a player's progress.
		// A page that is still shipped keeps its id, so links and scene pins to it keep working
		// (planPageRefresh; journal-version-sync.test.js "keeps the id of every page").
		//
		// The update replaces each top-level field whole (`recursive: false`), so a key the
		// release dropped from a page's `system` or flags does not linger, as it would not on a
		// recreated page. The new pages go in before the dropped ones go, so a write that fails
		// part-way never leaves the entry with no pages.
		//
		// The baseline is the entry as it stands after the writes, never the shipped pages: kept
		// pages stay where they were and created ones go at the end, so the two can differ in
		// order. A write that fails part-way is re-stamped the same way, over whatever landed:
		// the entry was pristine when planned, so any change since is ours, and the next load
		// finishes the refresh instead of reading a half-written entry as a GM edit
		// (journal-version-sync.test.js "finishes a refresh that failed part-way").
		//
		// This branch keeps its own inline stamp rather than joining the batch: it has just
		// rewritten the entry's pages, and a baseline that lands separately from the content
		// it describes would read as a GM edit on the next load and freeze the entry out of
		// the update channel for good.
		try {
			const oldPages = entry.toObject().pages ?? [];
			const plan = planPageRefresh(carryOverPageState(newPages, oldPages), oldPages);
			// keepId honours the shipped ids planPageRefresh kept; a page it left without one
			// gets a fresh id here, since a keepId create is not promised to mint the missing ones.
			const toCreate = plan.create.map(p => (p._id ? p : { ...p, _id: foundry.utils.randomID() }));
			if (toCreate.length) await entry.createEmbeddedDocuments("JournalEntryPage", toCreate, { keepId: true });
			if (plan.update.length) await entry.updateEmbeddedDocuments("JournalEntryPage", plan.update, { recursive: false });
			if (plan.delete.length) await entry.deleteEmbeddedDocuments("JournalEntryPage", plan.delete);
			if (entry.name !== srcData.name) await entry.update({ name: srcData.name });
			await entry.setFlag(SYSTEM_ID, "journalSync", { hash: managedHash(entry.toObject()), version, shipped: newContent, name: srcData.name });
			updated.push(entry.name);
		} catch (err) {
			error(`Failed to refresh seeded journal "${entry.name}":`, err);
			failed.push(entry.name);
			// The pages may all have landed, and then the next load finds the content right and
			// only re-stamps it. A rename still owed is left visible to it by stamping a name that
			// is not the shipped one, which planJournalSync reads as a release that renamed it.
			try {
				const landed = managedHash(entry.toObject());
				const restamp = {};
				if (landed !== baseline?.hash) restamp[`flags.${SYSTEM_ID}.journalSync.hash`] = landed;
				if (entry.name !== srcData.name) restamp[`flags.${SYSTEM_ID}.journalSync.name`] = entry.name;
				if (Object.keys(restamp).length) await entry.update(restamp);
			} catch (stampErr) {
				error(`Failed to re-stamp the part-refreshed journal "${entry.name}":`, stampErr);
			}
		}
	}

	// Report and invalidate BEFORE the stamp write, because these describe work the loop above
	// has already done and committed: pages rewritten, links remapped, edits kept. The stamps are
	// only baselines for the NEXT run, so whether they land says nothing about any of it — and
	// failing to invalidate would leave the cached summaries pointing at page data that no longer
	// exists for the rest of the session, which is a wrong tooltip rather than a retryable one.
	if (updated.length) invalidateLocationSummaryIndex(); // links/summaries may have moved
	if (updated.length || keptEdits.length) {
		const parts = [];
		if (updated.length) parts.push(`updated ${countOf(updated.length, "journal")}`);
		if (keptEdits.length) parts.push(keptEditsText(keptEdits.length));
		if (notify) ui.notifications?.info(`Stonetop: ${parts.join("; ")}.`);
	}
	if (updated.length || keptEdits.length || legacyEdits.length || failed.length) {
		info(`Journal sync → v${version}. Updated: [${updated.join(", ")}]. Skipped (edited): [${keptEdits.join(", ")}]. `
			+ `Skipped (no baseline, differs): [${legacyEdits.join(", ")}]. Failed: [${failed.join(", ")}].`);
	}

	if (stamps.length) {
		try {
			await JournalEntry.updateDocuments(stamps);
		} catch (err) {
			// Leave journalSyncVersion unstamped so the next load retries the whole pass, the
			// same contract every other seed here keeps. Re-running is free: the entries that
			// did land re-hash to the same value and simply get stamped again.
			error("Failed to stamp seeded journal baselines:", err);
			return { stamped: false, updated, failed };
		}
	}

	// A refresh that threw leaves the version unrecorded too; see the doc comment above.
	if (failed.length) return { stamped: false, updated, failed };

	await setSetting("journalSyncVersion", version);
	return { stamped: true, updated, failed };
}
