import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GEAR_COLUMNS_SWEEP, MOVED_CATALOG_GEAR, settleGearColumns } from "../../module/migration/gear-columns.js";
import { oncePerVersion } from "../../module/migration/once-per-version.js";
import { isOtherThing } from "../../module/utils/inventory-item-data.js";
import { buildLiveCharacter, makeLiveItem } from "../fakes/LiveCharacter.js";

// Gear listed in another column than the one it was marked in gives its undefined ◇ or □ back to the pool they
// came from, and what is under Other Things keeps no mark, since nothing there can be un-marked.

const SETTING = "repairSweepVersions";
const realGame = globalThis.game;

let stored;
beforeEach(() => {
	stored = {};
	globalThis.game = {
		...realGame,
		system: { version: "1.9.2" },
		settings: {
			get: (_ns, key) => (key === SETTING ? stored : undefined),
			set: (_ns, key, value) => { if (key === SETTING) stored = value; return Promise.resolve(value); },
		},
	};
});
afterEach(() => { globalThis.game = realGame; });

const gear = (name, system) => makeLiveItem({ name, type: "move", system: { moveType: "inventory-custom", ...system } });

function pc({ items = [], ...inventory } = {}) {
	return buildLiveCharacter({ slug: "the-heavy", name: "The Heavy", items, flags: { inventory: { regularPool: 1, smallPool: 1, ...inventory } } });
}
const settle = actor => settleGearColumns({ actors: [actor] });

describe("marks on gear that moved column", () => {
	it("gives a Lantern marked as a □ its □ back, and leaves it carried", async () => {
		const { actor, char: character } = pc({ checked: { lantern: true }, drawn: { lantern: 1 } });
		expect(await settle(actor)).toBe(1);
		expect(character._inventory.smallPool).toBe(2);
		expect(character._inventory.regularPool).toBe(1);
		expect(character._inventory.checked.lantern).toBe(true);
		expect(character._inventory.drawn).not.toHaveProperty("lantern");
		await character.toggleCarriedItem("lantern", false, { weight: 1 });
		expect(character._inventory.regularPool).toBe(1);
	});

	it("gives a horse's ◇ back and clears the mark nobody can reach, with every pool in one write", async () => {
		const barrow = gear("Old anvil", { inventoryColumn: "small", note: "<em>immobile</em>" });
		const cart = gear("My cart", { inventoryColumn: "other" });
		const { actor, char: character } = pc({
			items: [barrow, cart],
			checked: { horse: true, rope: true, [barrow._id]: true, [cart._id]: true },
			drawn: { horse: 3, rope: 1, [barrow._id]: 1, [cart._id]: 2 },
		});
		await settle(actor);
		expect(character._inventory.regularPool).toBe(6);
		expect(character._inventory.smallPool).toBe(2);
		expect(character._inventory.checked).toEqual({ horse: false, rope: true, [barrow._id]: false, [cart._id]: false });
		expect(character._inventory.drawn).toEqual({ rope: 1 });
	});

	it("gives nothing back for a mark that drew nothing", async () => {
		const { actor, char: character } = pc({ checked: { horse: true } });
		await settle(actor);
		expect(character._inventory.regularPool).toBe(1);
		expect(character._inventory.checked.horse).toBe(false);
	});

	it("never runs again in a world that has run it, where a Lantern's draw is a ◇", async () => {
		await oncePerVersion(GEAR_COLUMNS_SWEEP, () => settleGearColumns({ actors: [] }));
		game.system.version = "1.9.3";
		const { actor, char: character } = pc({ checked: { lantern: true }, drawn: { lantern: 1 } });
		expect(await settle(actor)).toBe(0);
		expect(character._inventory.smallPool).toBe(1);
	});

	it("names each row by the column the catalog lists it in now", () => {
		const catalog = new Map(JSON.parse(readFileSync("data/inventory-items.json", "utf8")).map(i => [i.slug, i]));
		for (const { key, to } of MOVED_CATALOG_GEAR) {
			const row = catalog.get(key);
			expect(row, key).toBeTruthy();
			expect(isOtherThing({ column: row.column, note: row.tags }) ? "other" : row.column, key).toBe(to);
		}
	});
});

describe("a repair that moves owned gear", () => {
	it("settles only what is listed somewhere else afterwards", async () => {
		const flask = gear("Flask", { inventoryColumn: "regular", weight: 1 });
		const rope = gear("Rope", { inventoryColumn: "regular", weight: 1 });
		const { char: character } = pc({ items: [flask, rope], checked: { [flask._id]: true, [rope._id]: true }, drawn: { [flask._id]: 1, [rope._id]: 1 } });
		const before = character.gearColumns();
		expect(character.movedGearData(before)).toBeNull();
		flask.system.inventoryColumn = "small";
		await character._actor.update(character.movedGearData(before));
		expect(character._inventory.regularPool).toBe(2);
		expect(character._inventory.drawn).toEqual({ [rope._id]: 1 });
		expect(character._inventory.checked[flask._id]).toBe(true);
	});
});
