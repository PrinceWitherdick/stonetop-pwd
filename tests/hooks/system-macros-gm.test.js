import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { _ensureHotbarMacro, _ensureSystemMacros } from "../../module/hooks/Ready.js";
import { SYSTEM_ID } from "../../module/system-id.js";

// The GM's macro pass finds each system macro by name AND command, the same match the re-snap and
// the player pass use. Found by name alone, a GM's own macro that happened to be called "Die of
// Fate" would be adopted as the system one: its icon overwritten, its ownership raised to everyone,
// and ours never created.

const DIE_OF_FATE = {
	name: "Die of Fate",
	img: "systems/stonetop-pwd/assets/icons/macros/die-of-fate.svg",
	command: "game.stonetop?.rollDieOfFate?.()",
	slot: 4, shared: true, playerSlot: 1,
};

function macroDoc(id, data) {
	const doc = { id, ownership: { default: 0 }, ...data };
	doc.update = vi.fn(async patch => {
		for (const [k, v] of Object.entries(patch)) {
			if (k === "ownership.default") doc.ownership.default = v; else doc[k] = v;
		}
	});
	return doc;
}

let priorGame, priorMacro, priorConst;
beforeEach(() => {
	priorGame = global.game;
	priorMacro = global.Macro;
	priorConst = global.CONST;
	global.CONST = { ...priorConst, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } };
});
afterEach(() => {
	global.game = priorGame;
	global.Macro = priorMacro;
	global.CONST = priorConst;
});

function world(macros, settings = {}) {
	const list = Object.assign([...macros], { get: id => list.find(m => m.id === id) });
	const user = {
		hotbar: {},
		toObject() { return { hotbar: { ...user.hotbar } }; },
		async update() {},
		async assignHotbarMacro(m, slot) { if (m) user.hotbar[slot] = m.id; else delete user.hotbar[slot]; },
	};
	let n = 0;
	global.Macro = {
		create: vi.fn(async data => { const doc = macroDoc(`new${++n}`, data); list.push(doc); return doc; }),
		deleteDocuments: vi.fn(async ids => { for (const id of ids) list.splice(list.findIndex(m => m.id === id), 1); }),
	};
	// Past every re-snap, and no compendium or script file to seed the two directory macros from.
	const stored = { systemHotbarLayoutVersion: 999, ...settings };
	global.game = {
		...priorGame, macros: list, user, folders: [], packs: { get: () => undefined },
		settings: { get: (scope, key) => (scope === SYSTEM_ID ? stored[key] : undefined), set: async () => {} },
	};
	return list;
}

describe("_ensureHotbarMacro", () => {
	it("leaves a GM's own same-named macro alone and creates the system one beside it", async () => {
		const theirs = macroDoc("theirs", { name: "Die of Fate", command: "ui.notifications.info('mine')", img: "my.png" });
		world([theirs]);
		await _ensureHotbarMacro(DIE_OF_FATE);

		expect(theirs.update).not.toHaveBeenCalled();
		expect(theirs.img).toBe("my.png");
		expect(theirs.ownership.default).toBe(0);
		expect(global.Macro.create).toHaveBeenCalledTimes(1);
		expect(global.Macro.create.mock.calls[0][0]).toMatchObject({ name: "Die of Fate", command: DIE_OF_FATE.command });
		expect(global.game.user.hotbar).toEqual({ 4: "new1" });
	});

	it("still adopts the system copy and refreshes its drifted icon and ownership", async () => {
		const ours = macroDoc("ours", { name: "Die of Fate", command: DIE_OF_FATE.command, img: "old.svg" });
		world([ours]);
		await _ensureHotbarMacro(DIE_OF_FATE);

		expect(ours.img).toBe(DIE_OF_FATE.img);
		expect(ours.ownership.default).toBe(2);
		expect(global.Macro.create).not.toHaveBeenCalled();
		expect(global.game.user.hotbar).toEqual({ 4: "ours" });
	});
});

describe("an edited command", () => {
	it("keeps a macro with our name and icon as ours, and creates no second one", async () => {
		const edited = macroDoc("edited", { name: "Die of Fate", command: "ui.notifications.info('hi')", img: DIE_OF_FATE.img });
		world([edited]);
		await _ensureHotbarMacro(DIE_OF_FATE);

		expect(global.Macro.create).not.toHaveBeenCalled();
		expect(edited.command).toBe("ui.notifications.info('hi')");
		expect(global.game.user.hotbar).toEqual({ 4: "edited" });
	});

	// What it runs is the GM's now, and may be GM-only: sharing it would hand that to every player.
	it("does not open an edited copy to everyone", async () => {
		const edited = macroDoc("edited", { name: "Die of Fate", command: "ui.notifications.info('gm only')", img: DIE_OF_FATE.img });
		world([edited]);
		await _ensureHotbarMacro(DIE_OF_FATE);

		expect(edited.ownership.default).toBe(0);
		expect(edited.update).not.toHaveBeenCalled();
	});
});

describe("_ensureSystemMacros", () => {
	let priorFetch;
	beforeEach(() => { priorFetch = global.fetch; global.fetch = vi.fn(async () => ({ ok: false })); });
	afterEach(() => { global.fetch = priorFetch; });

	// One macro that will not create must not leave every macro after it off the bar.
	it("places the rest when one macro fails to create", async () => {
		world([]);
		const create = global.Macro.create;
		global.Macro.create = vi.fn(async data => {
			if (data.name === "Run an Expedition") throw new Error("create refused");
			return create(data);
		});
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		await _ensureSystemMacros();
		spy.mockRestore();

		const names = global.game.macros.map(m => m.name);
		expect(names).not.toContain("Run an Expedition");
		expect(names).toEqual(expect.arrayContaining(["Welcome to Stonetop", "Die of Fate", "The Chronicle", "End of Session"]));
		// Print Sheets is seeded into the Macro Directory and takes no slot (_ensurePrintMacro).
		expect(names).toContain("Print Sheets");
		expect(Object.values(global.game.user.hotbar)).toHaveLength(names.filter(n => n !== "Print Sheets").length);
	});

	// A new world's GM bar: 1-6 filled with no gap, 7-9 empty, End of Session on the 0 key. Write a Love Letter is not among them: its door is the GM Toolkit's Prep tab now (New letter).
	it("fills a new world's bar 1-6 with no Write a Love Letter, and End of Session on 0", async () => {
		world([]);
		await _ensureSystemMacros();
		const { macros, user } = global.game;
		const at = slot => macros.get(user.hotbar[slot])?.name;
		expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(at)).toEqual([
			"Welcome to Stonetop", "Run an Expedition", "Die of Fate", "Browse Stonetop", "Relationship Map", "The Chronicle",
			undefined, undefined, undefined, "End of Session",
		]);
		expect(macros.map(m => m.name)).not.toContain("Write a Love Letter");
	});

	// Where the Tutorial is switched on (tests/tutorial/tutorial-flag.test.js has it off) it is everybody's, and never moves what a GM has on the bar: with its own slot taken
	// it goes in the first free one.
	it("opens the Tutorial macro to everyone, and puts it in the first free slot when 7 is taken", async () => {
		const own = macroDoc("mine", { name: "My macro", command: "1", img: "" });
		world([own], { tutorialEnabled: true });
		global.game.user.hotbar[7] = "mine";
		await _ensureSystemMacros();
		const { macros, user } = global.game;
		const tutorial = macros.find(m => m.name === "Tutorial");
		expect(tutorial.command).toBe("game.stonetop?.openTutorial?.()");
		expect(tutorial.ownership?.default).toBe(CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER);
		expect(user.hotbar[7]).toBe("mine");
		expect(user.hotbar[8]).toBe(tutorial.id);
	});

	// A legacy macro is kept up where a world already has one, and left where its GM put it.
	it("keeps an older world's Write a Love Letter on its bar where it was", async () => {
		const letter = macroDoc("ll", { name: "Write a Love Letter", command: "game.stonetop?.openLoveLetter?.()", img: "systems/stonetop-pwd/assets/icons/macros/love-letter.svg" });
		world([letter]);
		global.game.user.hotbar[5] = "ll";
		await _ensureSystemMacros();
		expect(global.game.user.hotbar[5]).toBe("ll");
		expect(global.game.macros.filter(m => m.name === "Write a Love Letter")).toHaveLength(1);
	});
});
