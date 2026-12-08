import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { printItemMenuEntries, printMenuEntries } from "../../module/print/print-actor-menu.js";
import { PRINT_MACRO, _ensurePrintMacro } from "../../module/hooks/Ready.js";
import { SYSTEM_ID } from "../../module/system-id.js";
import { readRepo } from "../fakes/css.js";

// The ways into the print window that are not a sheet's own button: the Actors sidebar's menu
// (module/print/print-actor-menu.js) and the macro (hooks/Ready.js#_ensurePrintMacro).

let priorGame, priorMacro, priorConst;
beforeEach(() => {
	priorGame = global.game; priorMacro = global.Macro; priorConst = global.CONST;
	global.CONST = { ...priorConst, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } };
});
afterEach(() => { global.game = priorGame; global.Macro = priorMacro; global.CONST = priorConst; });

describe("Print... on an actor's sidebar menu", () => {
	const actors = {
		pc: { type: "character", testUserPermission: () => true },
		hidden: { type: "character", testUserPermission: () => false },
		steading: { type: "stonetop", testUserPermission: () => true },
		npc: { type: "npc", testUserPermission: () => true },
		monster: { type: "monster", testUserPermission: () => true },
		toolkit: { type: "gmToolkit", testUserPermission: () => true },
	};
	const row = id => ({ dataset: { entryId: id } });
	const shown = (entry, target) => (entry.visible ?? entry.condition)(target);

	it("is offered for a sheet the user can open and the print document has pages for", () => {
		global.game = { user: { id: "u" }, actors: { get: id => actors[id] ?? null } };
		const [entry] = printMenuEntries();
		expect(entry.name ?? entry.label).toBe("Print...");
		expect(["pc", "steading", "npc", "monster"].map(id => shown(entry, row(id)))).toEqual([true, true, true, true]);
		expect(["hidden", "toolkit", "nobody"].map(id => shown(entry, row(id)))).toEqual([false, false, false]);
	});
});

describe("the Print Sheets macro", () => {
	function world({ macros = [], seeded = false } = {}) {
		const list = [...macros];
		const stored = { printMacroSeeded: seeded };
		global.Macro = { create: vi.fn(async data => { list.push({ ...data, update: vi.fn() }); }) };
		global.game = {
			macros: list,
			settings: { get: (scope, key) => (scope === SYSTEM_ID ? stored[key] : undefined), set: vi.fn(async (_s, key, value) => { stored[key] = value; }) },
		};
		return { list, stored };
	}

	it("is the pack's own macro: same name, icon and one-line command", () => {
		const packed = JSON.parse(readRepo("packs/src/stonetop-macros/print-sheets.json"));
		expect({ name: packed.name, img: packed.img, command: packed.command }).toEqual({ ...PRINT_MACRO });
		expect(packed._key).toBe(`!macros!${packed._id}`);
		expect(readRepo("assets/icons/macros/ATTRIBUTION.md")).toContain("| print-sheets.svg | scroll-unfurled | Lorc |");
		expect(readRepo("module/hooks/Ready.js")).toContain("game.stonetop.openPrint = ");
	});

	// A macro is created visible to its maker alone, and a player may print their own sheet.
	it("is seeded once, into the directory and shared with the players", async () => {
		const { list, stored } = world();
		await _ensurePrintMacro();
		expect(global.Macro.create).toHaveBeenCalledTimes(1);
		expect(list[0]).toMatchObject({ ...PRINT_MACRO, type: "script", scope: "global", ownership: { default: 2 } });
		expect(stored.printMacroSeeded).toBe(true);
	});

	it("stays gone once a GM has deleted it", async () => {
		world({ seeded: true });
		await _ensurePrintMacro();
		expect(global.Macro.create).not.toHaveBeenCalled();
	});

	it("keeps an existing copy's icon and sharing up to date, and makes no second one", async () => {
		const mine = { name: "Print!", command: PRINT_MACRO.command, img: "old.svg", ownership: { default: 0 }, update: vi.fn() };
		world({ macros: [mine] });
		await _ensurePrintMacro();
		expect(global.Macro.create).not.toHaveBeenCalled();
		expect(mine.update).toHaveBeenCalledWith({ img: PRINT_MACRO.img, "ownership.default": 2 });
	});
});

describe("Print... on an item's sidebar menu", () => {
	const items = {
		arcanum: { documentName: "Item", type: "move", system: { moveType: "arcanum" }, flags: { stonetop: { slug: "x" } }, testUserPermission: () => true },
		treasure: { documentName: "Item", type: "move", system: { moveType: "inventory", isTreasure: true }, flags: { stonetop: {} }, testUserPermission: () => true },
		hidden: { documentName: "Item", type: "move", system: { moveType: "inventory", isTreasure: true }, flags: { stonetop: {} }, testUserPermission: () => false },
		gear: { documentName: "Item", type: "move", system: { moveType: "inventory" }, flags: { stonetop: {} }, testUserPermission: () => true },
		move: { documentName: "Item", type: "move", system: { moveType: "basic" }, flags: { stonetop: {} }, testUserPermission: () => true },
	};
	const row = id => ({ dataset: { entryId: id } });
	const shown = (entry, target) => (entry.visible ?? entry.condition)(target);

	it("is offered for an arcanum or treasure the user can open, and for no other item", () => {
		global.game = { user: { id: "u" }, actors: [], items: { get: id => items[id] ?? null } };
		const [entry] = printItemMenuEntries();
		expect(entry.name ?? entry.label).toBe("Print...");
		expect(Object.keys(items).map(id => shown(entry, row(id)))).toEqual([true, true, false, false, false]);
	});
});
