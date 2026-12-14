import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { addNewTreasures, ADDED_TREASURES } from "../../module/hooks/SeedItems.js";

// Treasures the pack gained after a world imported its own. The import is latched, so these reach an
// established world's Items sidebar only through ADDED_TREASURES: once each, beside their section.

const TREASURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "packs", "src", "stonetop-items", "treasures-and-wonders");
const shipped = readdirSync(TREASURES, { recursive: true })
	.filter(f => f.endsWith(".json") && !path.basename(f).startsWith("_"))
	.map(f => JSON.parse(readFileSync(path.join(TREASURES, f), "utf8")))
	.filter(d => d.type === "move");

// How many treasures the import brought before the first batch (release 1.9.1).
const FIRST_IMPORT = 168;

const [{ sweep, ids: [TORC, VIALS] }] = ADDED_TREASURES;
const PACK = "stonetop-pwd.stonetop-items";
const uuid = (id, system = "stonetop-pwd") => `Compendium.${system}.stonetop-items.Item.${id}`;
const packDoc = (id, name, folder) => ({ id, uuid: uuid(id), name, folder: { id: folder }, sort: 5, flags: { stonetop: { isTreasure: true } } });
const worldItem = (id, folder, system) => ({ name: id, folder: folder ? { id: folder } : null, _stats: { compendiumSource: uuid(id, system) } });

const DOCS = [
	packDoc("barrow1", "A spear", "p-barrow"), packDoc(TORC, "A fine torc of aetherium", "p-barrow"),
	packDoc("forge1", "An oversized ring", "p-forge"), packDoc(VIALS, "1d6 glass vials", "p-forge"),
	{ id: "rope", uuid: uuid("rope"), name: "Rope", folder: { id: "p-gear" }, flags: { stonetop: {} } },
];

let store, created, saved;
function world({ items = [], settings = {}, activeGM = "gm" } = {}) {
	store = { treasureItemsSeeded: true, repairSweepVersions: {}, ...settings };
	created = vi.fn(async data => data);
	const collection = Object.assign([...items], { fromCompendium: d => ({ name: d.name, sort: d.sort, _stats: { compendiumSource: d.uuid } }) });
	globalThis.game = {
		user: { id: "gm", isGM: true }, users: { activeGM: { id: activeGM }, find: () => null },
		settings: { get: (_ns, key) => store[key], set: async (_ns, key, value) => { store[key] = value; }, settings: new Map() },
		packs: { get: id => (id === PACK ? { getDocuments: async () => DOCS } : undefined) },
		items: collection, system: { id: "stonetop-pwd", version: "1.9.2" },
	};
	globalThis.Item = { createDocuments: created };
	globalThis.ui = { notifications: { info: vi.fn() } };
	globalThis.CONST = { ...saved.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };
}

beforeEach(() => { saved = { game: globalThis.game, Item: globalThis.Item, ui: globalThis.ui, CONST: globalThis.CONST }; });
afterEach(() => { Object.assign(globalThis, saved); vi.restoreAllMocks(); });

describe("ADDED_TREASURES", () => {
	it("names every treasure the pack has gained since the first import (else an established world never gets it)", () => {
		const ids = ADDED_TREASURES.flatMap(batch => batch.ids);
		const known = new Set(shipped.map(d => d._id));
		expect(ids.filter(id => !known.has(id))).toEqual([]);
		expect(new Set(ids).size).toBe(ids.length);
		expect(shipped.length - ids.length, "a new treasure belongs in a new ADDED_TREASURES batch").toBe(FIRST_IMPORT);
		expect(new Set(ADDED_TREASURES.map(batch => batch.sweep)).size).toBe(ADDED_TREASURES.length);
	});
});

describe("addNewTreasures", () => {
	it("files each beside its section, wherever the GM keeps it, hidden from players", async () => {
		world({ items: [worldItem("barrow1", "my-loot"), worldItem("forge1", null)] });
		expect(await addNewTreasures()).toEqual(["A fine torc of aetherium", "1d6 glass vials"]);
		expect(created).toHaveBeenCalledWith([
			{ name: "A fine torc of aetherium", sort: 5, folder: "my-loot", ownership: { default: 0 }, _stats: { compendiumSource: uuid(TORC) } },
			{ name: "1d6 glass vials", sort: 5, folder: null, ownership: { default: 0 }, _stats: { compendiumSource: uuid(VIALS) } },
		]);
		expect(globalThis.ui.notifications.info).toHaveBeenCalledOnce();
	});

	it("offers a batch once: one the GM deleted is not brought back, even by a later release", async () => {
		world({ items: [worldItem("barrow1", "f")] });
		await addNewTreasures();
		expect(store.repairSweepVersions[sweep]).toBe("1.9.2");
		globalThis.game.system.version = "2.0.0";
		expect(await addNewTreasures()).toEqual([]);
		expect(created).toHaveBeenCalledOnce();
	});

	it("adds nothing to a section the GM cleared out", async () => {
		world({ items: [worldItem("forge1", "f")] });
		expect(await addNewTreasures()).toEqual(["1d6 glass vials"]);
	});

	it("only records the batch where the treasures are already there, under any system id", async () => {
		world({ items: [worldItem("barrow1", "f"), worldItem(TORC, "f", "stonetop_pwd"), worldItem(VIALS, "f")] });
		expect(await addNewTreasures()).toEqual([]);
		expect(created).not.toHaveBeenCalled();
		expect(store.repairSweepVersions[sweep]).toBe("1.9.2");
	});

	it("waits for the first import, and for the primary GM", async () => {
		world({ items: [worldItem("barrow1", "f")], settings: { treasureItemsSeeded: false } });
		expect(await addNewTreasures()).toEqual([]);
		expect(store.repairSweepVersions[sweep]).toBeUndefined();
		world({ items: [worldItem("barrow1", "f")], activeGM: "other" });
		expect(await addNewTreasures()).toEqual([]);
		expect(created).not.toHaveBeenCalled();
	});

	it("tries again next load when the write fails", async () => {
		world({ items: [worldItem("barrow1", "f")] });
		vi.spyOn(console, "error").mockImplementation(() => {});
		created.mockRejectedValueOnce(new Error("locked"));
		expect(await addNewTreasures()).toEqual([]);
		expect(store.repairSweepVersions[sweep]).toBeUndefined();
		expect(await addNewTreasures()).toEqual(["A fine torc of aetherium"]);
	});
});
