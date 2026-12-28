import { vi } from "vitest";

/**
 * A world that has imported a pack already, for the tests of what the pack gained since
 * (module/hooks/added-pack-docs.js): the treasures' and the monsters'.
 *
 * `docs` is a function because each caller builds its documents with the `packDoc` this returns.
 *
 * @param {object} o
 * @param {string} o.pack           the pack's short id, "stonetop-items"
 * @param {"Item"|"Actor"} o.type
 * @param {"items"|"actors"} o.collection  the world collection on `game`
 * @param {string} o.seededSetting  the world setting the import latches
 * @param {(packDoc: Function) => object[]} o.docs  what the pack holds
 */
export function addedPackWorld({ pack, type, collection, seededSetting, docs }) {
	const uuid = (id, system = "stonetop-pwd") => `Compendium.${system}.${pack}.${type}.${id}`;
	const packDoc = (id, name, folder) => ({ id, uuid: uuid(id), name, folder: { id: folder }, sort: 5 });
	/** A world copy of pack document `id`, in world folder `folder`. */
	const worldDoc = (id, folder, system) => ({ name: id, folder: folder ? { id: folder } : null, _stats: { compendiumSource: uuid(id, system) } });
	const held = docs(packDoc);
	// An index row's `folder` is an id, a document's the folder itself.
	const rowOf = ({ id, folder, ...doc }) => ({ ...doc, _id: id, folder: folder.id });
	const getDocs = vi.fn(async ({ _id__in }) => held.filter(d => _id__in.includes(d.id)));

	/** Set the globals. Answers `{ store, created }`: the settings, and the spy on the documents made. */
	function world({ docs: worldDocs = [], settings = {}, activeGM = "gm" } = {}) {
		const store = { [seededSetting]: true, repairSweepVersions: {}, ...settings };
		const created = vi.fn(async data => data);
		getDocs.mockClear();
		globalThis.game = {
			user: { id: "gm", isGM: true }, users: { activeGM: { id: activeGM }, find: () => null },
			settings: { get: (_ns, key) => store[key], set: async (_ns, key, value) => { store[key] = value; }, settings: new Map() },
			packs: { get: id => (id === `stonetop-pwd.${pack}` ? { index: held.map(rowOf), getIndex: async () => {}, getDocuments: getDocs } : undefined) },
			[collection]: Object.assign([...worldDocs], { fromCompendium: d => ({ name: d.name, sort: d.sort, _stats: { compendiumSource: d.uuid } }) }),
			system: { id: "stonetop-pwd", version: "1.9.2" },
		};
		globalThis[type] = { createDocuments: created };
		globalThis.ui = { notifications: { info: vi.fn() } };
		globalThis.CONST = { ...globalThis.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };
		return { store, created };
	}

	/** The globals `world` sets, as they are now; answers the function that puts them back. */
	function saveGlobals() {
		const saved = { game: globalThis.game, [type]: globalThis[type], ui: globalThis.ui, CONST: globalThis.CONST };
		return () => { Object.assign(globalThis, saved); };
	}

	return { uuid, worldDoc, getDocs, world, saveGlobals };
}
