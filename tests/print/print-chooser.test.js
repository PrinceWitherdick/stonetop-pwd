import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";

// The Print Sheets chooser (module/print/open-print.js). A follower is not offered under People:
// its character's inserts print it (insert-pages.js#buildInserts), and the user's call was that
// nobody wants a follower's sheet without its character's.

const picked = vi.hoisted(() => ({ calls: [], onPick: null }));
vi.mock("../../module/dialogs/PersonPickerDialog.js", () => ({
	pickPerson: async opts => { picked.calls.push(opts); await picked.onPick?.(opts); return null; },
}));
const windows = vi.hoisted(() => []);
vi.mock("../../module/print/PrintWindow.js", () => ({
	PrintWindow: class {
		constructor(documents, options) {
			Object.assign(this, { documents, options, rendered: false, position: { left: 40, top: 30, width: 900, height: 700 } });
			windows.push(this);
		}
		render() { this.rendered = true; }
		close() { this.rendered = false; }
	},
}));

const { openPrint } = await import("../../module/print/open-print.js");

const actor = (id, type, flags = {}, system = {}) => ({
	id, uuid: `Actor.${id}`, name: id, type, img: "", system,
	flags: { [SYSTEM_ID]: flags },
	testUserPermission: () => true,
});

let priorGame, priorFromUuid;
beforeEach(() => {
	priorGame = global.game; priorFromUuid = global.fromUuidSync;
	picked.calls = []; picked.onPick = null; windows.length = 0;
});
afterEach(() => { global.game = priorGame; global.fromUuidSync = priorFromUuid; });

describe("the Print Sheets chooser", () => {
	it("lists the people who are nobody's follower, and not those who are", async () => {
		const cadi = actor("cadi", "character", { customFollowers: { abc: { actorUuid: "Actor.maeve" } } });
		const actors = [
			cadi,
			actor("maeve", "npc", {}, { occupation: "Hunter" }),
			actor("hound", "npc", { followerOrigin: { characterUuid: "Actor.cadi", ftype: "animal-companion", slug: "" } }),
			actor("tovia", "npc", {}, { occupation: "Midwife" }),
		];
		global.game = { user: { id: "u" }, actors: Object.assign([...actors], { contents: actors, get: id => actors.find(a => a.id === id) }) };
		global.fromUuidSync = uuid => actors.find(a => a.uuid === uuid) ?? null;
		// The hound's card must stand on Cadi for the stamp to count.
		cadi.flags[SYSTEM_ID].animalCompanion = { type: "wolf", details: {} };

		await openPrint();
		const groups = Object.fromEntries(picked.calls[0].groups.map(g => [g.key, g.people.map(p => p.name)]));
		expect(groups).toEqual({ characters: ["cadi"], people: ["tovia"] });
	});

	// The chooser stays open after "Preview", so the reader can change the ticks and look again.
	// Each press replaces the preview where it stood rather than stacking a second one over it.
	it("previews each answer in one window, replaced in place, and stays open", async () => {
		const actors = [actor("cadi", "character"), actor("tovia", "npc")];
		global.game = { user: { id: "u" }, actors: Object.assign([...actors], { contents: actors, get: id => actors.find(a => a.id === id) }) };
		global.fromUuidSync = () => null;
		picked.onPick = async opts => {
			expect(opts.cancelLabel).toBe("Close");
			await opts.onChoose(["cadi"]);
			await opts.onChoose(["cadi", "tovia"]);
		};

		const win = await openPrint();
		expect(windows.map(w => w.documents.map(a => a.id))).toEqual([["cadi"], ["cadi", "tovia"]]);
		expect(windows[0].rendered).toBe(false);
		expect(windows[1].options).toMatchObject({ left: 40, top: 30, width: 900, height: 700 });
		expect(win).toBe(windows[1]);
	});
});

// Arcana and treasures are items: a row is the item's UUID, so a shipped arcanum is printed from
// its compendium without being brought into the world.
describe("the chooser's cards", () => {
	const ARCANA_PACK = "stonetop-pwd.stonetop-arcana";
	const entry = (id, slug, name, major = false) => ({ _id: id, uuid: `Compendium.${ARCANA_PACK}.Item.${id}`, name, img: "", flags: { stonetop: { slug, major } } });
	const packIndex = [entry("a1", "azure-hand", "Azure Hand", true), entry("c1", "carvings-in-a-cave", "Carvings in a cave")];
	const worldItem = (id, extra) => ({ id, uuid: `Item.${id}`, documentName: "Item", type: "move", img: "", testUserPermission: () => true, ...extra });
	// Shared at Observer, as every homebrew card is, so sheets can resolve it: not a player's to print.
	const homebrew = worldItem("h1", { name: "Glass Eye", system: { moveType: "arcanum" }, flags: { stonetop: { slug: "glass-eye" } }, testUserPermission: (_u, need) => need === "OBSERVER" });
	const sapphire = worldItem("t1", { name: "A sapphire", system: { moveType: "inventory", isTreasure: true }, flags: { stonetop: {} }, folder: { name: "Aratis the Lawkeeper" } });
	const pennant = worldItem("t2", { name: "The Red Pennant", system: { moveType: "inventory", isTreasure: true }, flags: { stonetop: {} }, testUserPermission: () => false });

	function world(user, actors = []) {
		const items = [homebrew, sapphire, pennant];
		global.game = {
			user,
			actors: Object.assign([...actors], { contents: actors, get: id => actors.find(a => a.id === id) }),
			items: Object.assign([...items], { get: id => items.find(i => i.id === id) }),
			packs: { get: name => (name === ARCANA_PACK ? { index: packIndex, indexFields: new Set(), getIndex: async () => packIndex } : null) },
		};
		global.fromUuidSync = () => null;
	}

	it("offers a GM every arcanum, the pack's and the world's own, and the treasures they can open", async () => {
		world({ id: "gm", isGM: true });
		await openPrint();
		const groups = Object.fromEntries(picked.calls[0].groups.map(g => [g.key, g.people.map(p => [p.name, p.id, p.hint])]));
		expect(groups.arcana).toEqual([
			["Azure Hand", "Compendium.stonetop-pwd.stonetop-arcana.Item.a1", "Major arcanum"],
			["Carvings in a cave", "Compendium.stonetop-pwd.stonetop-arcana.Item.c1", "Minor arcanum"],
			["Glass Eye", "Item.h1", "Minor arcanum"],
		]);
		expect(groups.treasures).toEqual([["A sapphire", "Item.t1", "Aratis the Lawkeeper"]]);
	});

	it("offers a player only the cards their character holds, identified or not", async () => {
		const player = { id: "p1", isGM: false };
		const pc = { id: "pc", type: "character", name: "Aerin", img: "", system: {}, flags: { "stonetop-pwd": { arcana: { owned: ["azure-hand", "carvings-in-a-cave"], identified: ["carvings-in-a-cave"] } } }, testUserPermission: u => u === player };
		world(player, [pc]);
		await openPrint();
		const arcana = picked.calls[0].groups.find(g => g.key === "arcana").people.map(p => p.name);
		expect(arcana).toEqual(["Azure Hand", "Carvings in a cave"]);
	});

	it("looks a chosen card up by its UUID and previews it", async () => {
		world({ id: "gm", isGM: true });
		const priorFromUuid = global.fromUuid;
		global.fromUuid = async uuid => (uuid === "Item.t1" ? sapphire : null);
		picked.onPick = opts => opts.onChoose(["Item.t1"]);
		try {
			await openPrint();
			expect(windows.at(-1).documents).toEqual([sapphire]);
		} finally { global.fromUuid = priorFromUuid; }
	});
});
