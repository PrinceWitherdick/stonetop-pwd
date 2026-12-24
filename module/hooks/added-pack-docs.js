// Documents a pack gained after worlds had already imported theirs: the treasures (SeedItems.js) and the
// monsters (SeedActors.js). Each import is latched, so a new document reaches an established world's
// sidebar only through a batch.
//
// One batch per release, `{ sweep, ids }`, each under a sweep key of its own that is never reused: a world
// is offered a batch ONCE, so a document the GM then deletes stays deleted.

import { getSetting } from "../settings.js";
import { info, error } from "../utils/logger.js";
import { compendiumRefTail } from "../migration/compat.js";
import { oncePerVersion, sweepVersion } from "../migration/once-per-version.js";
import { ensurePackIndex } from "../utils/pack-index.js";
import { compendiumSourceOf } from "../utils/foundry-compat.js";
import { isActingPrimaryGM } from "../utils/primary-gm.js";

/**
 * Put the documents of every batch this world has not had yet into its sidebar, each beside the others of
 * its section. A fresh world's import has just brought them all, so it only records the batch.
 *
 * @param {object} o
 * @param {{sweep: string, ids: string[]}[]} o.batches
 * @param {string} o.seededSetting  the world setting the import latches
 * @param {string} o.packId
 * @param {() => Iterable} o.collection  the world's documents (a function: `game` is not there at import)
 * @param {(data: object[]) => Promise<object[]>} o.create
 * @param {(row: object) => boolean} [o.keep]  which of the pack's index rows are of this kind
 * @param {string[]} [o.fields]  the index fields `keep` reads
 * @param {string} o.noun     "monster"
 * @param {string} o.sidebar  "Actors"
 * @returns {Promise<string[]>} the names added
 */
export async function addNewPackDocs({ batches, seededSetting, packId, collection, create, keep = () => true, fields = [], noun, sidebar }) {
	// Not imported yet (or the import failed and will be retried): that import brings these too.
	if (!isActingPrimaryGM() || !getSetting(seededSetting)) return [];
	// ANY version's stamp, not this one's, which oncePerVersion alone would rerun every release.
	const owed = batches.filter(batch => !sweepVersion(batch.sweep));
	if (!owed.length) return [];
	const added = [];
	try {
		// The index says which are missing and where they go; only those are read whole.
		const pack = await ensurePackIndex(packId, fields);
		if (!pack) return [];
		const rows = [...pack.index].filter(keep);
		for (const { sweep, ids } of owed) {
			await oncePerVersion(sweep, async () => {
				const folderOf = missingDocs(rows, new Set(ids), collection());
				if (!folderOf.size) return;
				const docs = new Map((await pack.getDocuments({ _id__in: [...folderOf.keys()] })).map(d => [d.id, d]));
				const data = [...folderOf].filter(([id]) => docs.has(id)).map(([id, folder]) => seededWorldData(collection(), docs.get(id), folder));
				added.push(...(await create(data)).map(doc => doc.name));
			});
		}
	} catch (err) {
		// The batch is left unstamped, so the next load tries again.
		error(`Failed to add the new ${noun}s to the world:`, err);
	}
	if (added.length) {
		info(`Added ${added.length} new ${noun}(s) to the ${sidebar} sidebar: ${added.join("; ")}`);
		ui.notifications?.info(`Stonetop: added new ${noun}s to your ${sidebar} sidebar: ${added.join("; ")}.`);
	}
	return added;
}

// The pack documents in `ids` the sidebar does not hold, as `id -> world folder id`, in the pack's order.
// Each goes where the GM keeps the rest of its section, whatever they have renamed or moved; a section the
// GM has cleared out gains nothing, since a folder is never made here. An index row's `folder` is an id.
function missingDocs(rows, ids, collection) {
	const sectionOf = new Map(rows.map(row => [compendiumRefTail(row.uuid), row.folder ?? null]));
	const held = new Set();
	const folders = new Map(); // pack section id -> Map(world folder id -> how many of the section it holds)
	for (const doc of collection) {
		const tail = compendiumRefTail(compendiumSourceOf(doc));
		if (!sectionOf.has(tail)) continue;
		held.add(tail);
		const section = sectionOf.get(tail);
		if (!folders.has(section)) folders.set(section, new Map());
		const counts = folders.get(section);
		const folder = doc.folder?.id ?? null;
		counts.set(folder, (counts.get(folder) ?? 0) + 1);
	}
	const missing = new Map();
	for (const row of rows) {
		const counts = folders.get(row.folder ?? null);
		if (!ids.has(row._id) || !counts || held.has(compendiumRefTail(row.uuid))) continue;
		const [folder] = [...counts].reduce((most, next) => (next[1] > most[1] ? next : most));
		missing.set(row._id, folder);
	}
	return missing;
}

/**
 * A pack document as a world one in `folder`, as the imports and the batches both file them.
 * `fromCompendium` drops the id and stamps `_stats.compendiumSource`; the sort is kept so the authored
 * order is. GM-only: players must not find the loot list or the bestiary in their sidebar.
 */
export function seededWorldData(collection, doc, folder) {
	const obj = collection.fromCompendium(doc, { clearSort: false });
	obj.folder = folder;
	obj.ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
	return obj;
}
