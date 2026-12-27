import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { addNewMonsters, ADDED_MONSTERS } from "../../module/hooks/SeedActors.js";
import { monsterRefresh, movesInBookOrder, refreshSeededMonsters, statHash } from "../../module/migration/bestiary-refresh.js";
import { SUPERSEDED_BESTIARY } from "../../module/migration/data/superseded-bestiary.js";
import { MONSTER_ART_KINDS, withMonsterKinds } from "../../module/book2-art/reapply.js";
import { BOOK2_ART_APPLY_MANIFEST } from "../../module/book2-art/manifest.js";
import { bestiarySuperseded } from "../../scripts/lib/superseded-history.js";
import { loadPackDocs } from "../fakes/sourcePack.js";
import { addedPackWorld } from "../fakes/addedPack.js";

// Monsters the pack gained after a world imported its own. The import is latched, so these reach an
// established world's Actors sidebar only through ADDED_MONSTERS: once each, beside their section.
//
// The first batch is the split of the stat blocks that print several kinds of one creature (the Monk's
// three sects, the Guard's Ex-Claws, Loyalists and New Recruits). Each was one blended actor and is now
// one actor per kind, named "<Creature> (<Kind>)" so the kinds sort together in the flat list rather
// than a folder per family. The actor that was there kept its id and became the first kind, which is
// what the second half of this file is about.

const shipped = loadPackDocs("stonetop-bestiary").filter(d => d.type === "monster");
const byName = name => shipped.find(d => d.name === name);

// How many stat blocks the import brought before anything was added to the pack.
const FIRST_IMPORT = 212;

const [{ sweep, ids: [EMPTY_SKY, UNMOVED] }] = ADDED_MONSTERS;
const { uuid, worldDoc: worldActor, getDocs, world, saveGlobals } = addedPackWorld({
	pack: "stonetop-bestiary", type: "Actor", collection: "actors", seededSetting: "bestiaryActorsSeeded",
	docs: packDoc => [
		packDoc("monk", "Monk (Whitefang)", "p-peoples"), packDoc(EMPTY_SKY, "Monk (Empty Sky)", "p-peoples"),
		packDoc(UNMOVED, "Monk (Unmoved Mountain)", "p-peoples"), packDoc("drake", "Fire Drake", "p-regions"),
	],
});

let store, created, restore;
const setWorld = ({ actors, ...rest } = {}) => { ({ store, created } = world({ docs: actors, ...rest })); };

beforeEach(() => { restore = saveGlobals(); });
afterEach(() => { restore(); vi.restoreAllMocks(); });

describe("ADDED_MONSTERS", () => {
	it("names every stat block the pack has gained since the first import (else an established world never gets it)", () => {
		const ids = ADDED_MONSTERS.flatMap(batch => batch.ids);
		const known = new Set(shipped.map(d => d._id));
		expect(ids.filter(id => !known.has(id))).toEqual([]);
		expect(new Set(ids).size).toBe(ids.length);
		expect(shipped.length - ids.length, "a new stat block belongs in a new ADDED_MONSTERS batch").toBe(FIRST_IMPORT);
		expect(new Set(ADDED_MONSTERS.map(batch => batch.sweep)).size).toBe(ADDED_MONSTERS.length);
	});
});

describe("addNewMonsters", () => {
	it("files each beside its section, wherever the GM keeps it, hidden from players", async () => {
		setWorld({ actors: [worldActor("monk", "my-people"), worldActor("drake", "beasts")] });
		expect(await addNewMonsters()).toEqual(["Monk (Empty Sky)", "Monk (Unmoved Mountain)"]);
		expect(created).toHaveBeenCalledWith([
			{ name: "Monk (Empty Sky)", sort: 5, folder: "my-people", ownership: { default: 0 }, _stats: { compendiumSource: uuid(EMPTY_SKY) } },
			{ name: "Monk (Unmoved Mountain)", sort: 5, folder: "my-people", ownership: { default: 0 }, _stats: { compendiumSource: uuid(UNMOVED) } },
		]);
		expect(globalThis.ui.notifications.info).toHaveBeenCalledOnce();
	});

	it("offers a batch once: one the GM deleted is not brought back, even by a later release", async () => {
		setWorld({ actors: [worldActor("monk", "f")] });
		await addNewMonsters();
		expect(store.repairSweepVersions[sweep]).toBe("1.9.2");
		globalThis.game.system.version = "2.0.0";
		expect(await addNewMonsters()).toEqual([]);
		expect(created).toHaveBeenCalledOnce();
	});

	it("adds nothing to a section the GM cleared out", async () => {
		setWorld({ actors: [worldActor("drake", "beasts")] });
		expect(await addNewMonsters()).toEqual([]);
		expect(created).not.toHaveBeenCalled();
	});

	it("only records the batch where the monsters are already there, under any system id", async () => {
		setWorld({ actors: [worldActor("monk", "f"), worldActor(EMPTY_SKY, "f", "stonetop_pwd"), worldActor(UNMOVED, "f")] });
		expect(await addNewMonsters()).toEqual([]);
		expect(created).not.toHaveBeenCalled();
		expect(getDocs).not.toHaveBeenCalled();
		expect(store.repairSweepVersions[sweep]).toBe("1.9.2");
	});

	it("waits for the first import, and for the primary GM", async () => {
		setWorld({ actors: [worldActor("monk", "f")], settings: { bestiaryActorsSeeded: false } });
		expect(await addNewMonsters()).toEqual([]);
		expect(store.repairSweepVersions[sweep]).toBeUndefined();
		setWorld({ actors: [worldActor("monk", "f")], activeGM: "other" });
		expect(await addNewMonsters()).toEqual([]);
		expect(created).not.toHaveBeenCalled();
	});

	it("tries again next load when the write fails", async () => {
		setWorld({ actors: [worldActor("monk", "f")] });
		vi.spyOn(console, "error").mockImplementation(() => {});
		created.mockRejectedValueOnce(new Error("locked"));
		expect(await addNewMonsters()).toEqual([]);
		expect(store.repairSweepVersions[sweep]).toBeUndefined();
		expect(await addNewMonsters()).toEqual(["Monk (Empty Sky)", "Monk (Unmoved Mountain)"]);
	});
});

describe("one actor per kind", () => {
	// The families, as the book prints their kinds (Book II pp.25, 33, 114, 261, 280, 491, 494).
	const FAMILIES = {
		"Monk": ["Empty Sky", "Unmoved Mountain", "White Crystal", "Whitefang"],
		"Guardian": ["Barrier Pass", "Whitefang"],
		"The Guard": ["Ex-Claw", "Loyalist", "New Recruit"],
		"Caravan Guard": ["Craven", "Professional"],
		"Judge of Aratis": ["Ambitious", "Circumspect", "Stalwart"],
		"Wee Folk": ["Guardian", "Hooligan", "Worker"],
	};

	it.each(Object.entries(FAMILIES))("%s ships as its kinds and not as one blended actor", (family, kinds) => {
		expect(byName(family), `a blended "${family}"`).toBeUndefined();
		const found = shipped.filter(d => d.name.startsWith(`${family} (`)).map(d => d.name).sort();
		expect(found).toEqual(kinds.map(kind => `${family} (${kind})`));
	});

	it("gives every kind of a family the same write-up, which lists them all", () => {
		const entries = loadPackDocs("stonetop-bestiary-journal");
		for (const [family, kinds] of Object.entries(FAMILIES)) {
			const actors = kinds.map(kind => byName(`${family} (${kind})`));
			const entry = new Set(actors.map(a => a.system.entry));
			expect(entry.size, family).toBe(1);
			const page = entries.find(e => [...entry][0].endsWith(`.${e._id}`)).pages[0];
			expect([...page.system.statBlocks].sort(), family)
				.toEqual(actors.map(a => `Compendium.stonetop-pwd.stonetop-bestiary.Actor.${a._id}`).sort());
		}
	});

	it("names each kind's token as its sheet is named", () => {
		for (const [family, kinds] of Object.entries(FAMILIES)) {
			for (const kind of kinds) {
				const actor = byName(`${family} (${kind})`);
				expect(actor.prototypeToken.name).toBe(actor.name);
			}
		}
	});

	// A kind's numbers are its own where the book says so: "+tough, +4 HP" on the Stalwart judge, damage
	// with disadvantage on the Circumspect, mail and a mancatcher at Barrier Pass.
	it("carries the differences the book prints for a kind", () => {
		expect(byName("Judge of Aratis (Stalwart)").system.attributes.hp.max).toBe(12);
		expect(byName("Judge of Aratis (Ambitious)").system.attributes.hp.max).toBe(8);
		expect(byName("Judge of Aratis (Circumspect)").system.attributes.damage.value).toContain("d8 w/disadvantage");
		expect(byName("Guardian (Barrier Pass)").system.attributes.armor).toEqual({ value: 3, source: "bronze shields, mail" });
		expect(byName("Monk (Empty Sky)").system.tags).not.toContain("magical");
		expect(byName("Monk (Whitefang)").system.tags).toContain("magical");
	});
});

describe("the actor that was already in a world", () => {
	// A seeded copy is matched to the pack by its compendium source, so the blended "The Guard" a world
	// holds IS the Ex-Claw now. It takes the kind's name, and gives up the move that is the Loyalist's.
	const EX_CLAW = byName("The Guard (Ex-Claw)");
	// As they shipped: a retired move is only taken off a copy whose every field still matches.
	const asShipped = { img: "icons/svg/sword.svg", system: { description: "", rollFormula: "" } };
	const STAND_FIRM = { _id: "pG5vlgSyFRujEJVF", name: "Stand firm in the face of danger", ...asShipped };
	const former = SUPERSEDED_BESTIARY[EX_CLAW._id];
	const MONK = byName("Monk (Whitefang)");
	const MONK_FORMER = SUPERSEDED_BESTIARY[MONK._id];
	const SECT_MOVES = [
		{ _id: "IE3fdmUbOl4C8sKQ", name: "Remain unperturbed" },
		{ _id: "IEoBBhaFSFzOt6zL", name: "Send their mind forth into the spirit world, their body insensate" },
		{ _id: "Ik8unAGmE9JjDZqn", name: "Perform a feat of extreme athleticism or endurance" },
	].map(move => ({ ...move, ...asShipped }));
	const held = name => ({
		name, prototypeToken: { name }, system: EX_CLAW.system,
		items: [...EX_CLAW.items, STAND_FIRM],
	});

	it("takes its kind's name, on the sheet and the token, and loses the other kind's move", () => {
		const r = monsterRefresh(held("The Guard"), EX_CLAW, former);
		expect(r.actor).toEqual({ name: "The Guard (Ex-Claw)", "prototypeToken.name": "The Guard (Ex-Claw)" });
		expect(r.deletes).toEqual([STAND_FIRM._id]);
	});

	// The Whitefang monk lost the three sect moves and gained none, a monk with one move.
	it("gains the moves that are its kind's own, on the pass that takes the others away", () => {
		const kept = MONK.items.find(i => i.name.startsWith("Do something impossible"));
		const old = { name: "Monk", prototypeToken: { name: "Monk" }, system: MONK.system, items: [...SECT_MOVES, kept] };
		const r = monsterRefresh(old, MONK, MONK_FORMER);
		expect(r.deletes).toEqual(SECT_MOVES.map(m => m._id));
		expect(r.creates.map(m => m.name)).toEqual(["Demonstrate their willpower", "Take an extreme, unyielding position, stance, or course of action"]);
		expect(r.creates.every(m => m._id && m.type === "monsterMove")).toBe(true);
	});

	// Holding a retired move is no sign the rest of the copy is as it shipped: a printed move the GM had
	// taken off came back with that pass.
	it("puts back no printed move the GM deleted before that pass", () => {
		const r = monsterRefresh({ ...held("The Guard"), items: [EX_CLAW.items[0], STAND_FIRM] }, EX_CLAW, former);
		expect(r.deletes).toEqual([STAND_FIRM._id]);
		expect(r).not.toHaveProperty("creates");
		// The monk's own two still come, without the third it shipped with and the GM deleted.
		const monk = { name: MONK.name, prototypeToken: { name: MONK.name }, system: MONK.system, items: SECT_MOVES };
		expect(monsterRefresh(monk, MONK, MONK_FORMER).creates.map(m => m._id)).toEqual(MONK_FORMER.came);
	});

	// The added moves land at the end of the actor's items; the sheet lists moves as stored.
	it("leaves the moves in the order the book prints them, the GM's own after", () => {
		const [demonstrate, extreme, impossible] = MONK.items;
		const own = { _id: "gmOwnMove0000001", name: "Ring the great bell" };
		expect(movesInBookOrder([impossible, own, demonstrate, extreme], MONK.items)).toEqual([demonstrate, extreme, impossible, own]);
		// Matched by name where the world's copy of a move has an id of its own.
		const renumbered = { ...extreme, _id: "worldsOwnId00001" };
		expect(movesInBookOrder([impossible, renumbered, demonstrate], MONK.items).map(m => m.name)).toEqual(MONK.items.map(m => m.name));
	});

	it("takes the moves off and puts them back under their own ids, only when the order is wrong", async () => {
		const kept = MONK.items.find(i => i.name.startsWith("Do something impossible"));
		const item = data => ({ ...data, id: data._id, type: "monsterMove", toObject: () => ({ ...data, type: "monsterMove" }) });
		const calls = [];
		const actor = {
			name: "Monk", type: "monster", prototypeToken: { name: "Monk" }, system: MONK.system, flags: {},
			_stats: { compendiumSource: `Compendium.stonetop-pwd.stonetop-bestiary.Actor.${MONK._id}` },
			items: [...SECT_MOVES, kept].map(item),
			update: async u => { calls.push(["update", Object.keys(u)]); },
			updateEmbeddedDocuments: async () => {},
			deleteEmbeddedDocuments: async (_t, ids) => { calls.push(["delete", ids.length]); actor.items = actor.items.filter(i => !ids.includes(i.id)); },
			createEmbeddedDocuments: async (_t, data, opts) => { calls.push(["create", data.map(d => d.name), opts]); actor.items.push(...data.map(item)); },
		};
		const written = await refreshSeededMonsters({ actors: [actor], getEntries: async () => [MONK], superseded: { [MONK._id]: { retired: MONK_FORMER.retired, came: MONK_FORMER.came } } });
		expect(written).toBe(1);
		expect(actor.items.map(i => i.name)).toEqual(MONK.items.map(i => i.name));
		expect(actor.items.map(i => i.id)).toEqual(MONK.items.map(i => i._id));
		// One delete and one create, however many moves were out of place.
		expect(calls.filter(c => c[0] !== "update")).toEqual([["delete", SECT_MOVES.length + 1], ["create", MONK.items.map(i => i.name), { keepId: true }]]);
		// Already in order: a second pass writes nothing at all.
		calls.length = 0;
		expect(await refreshSeededMonsters({ actors: [actor], getEntries: async () => [MONK], superseded: { [MONK._id]: { retired: MONK_FORMER.retired, came: MONK_FORMER.came } } })).toBe(0);
		expect(calls).toEqual([]);
	});

	// Between the delete and the create the moves were in memory alone: a dropped connection lost them,
	// the GM's own among them, and the next load found no retired move and so added nothing.
	// With a retired move the GM wrote on among them, which stays: still being there must not read as
	// "the delete never happened", or the moves taken off beside it are never put back.
	it.each([["delete", false], ["create", false], ["delete", true], ["create", true]])("loses no move when the %s fails (a retired one edited: %s), and finishes on the next load", async (failing, edited) => {
		const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
		const kept = MONK.items.find(i => i.name.startsWith("Do something impossible"));
		const own = { _id: "gmOwnMove0000001", name: "Ring the great bell" };
		const item = data => ({ ...data, id: data._id, type: "monsterMove", toObject: () => ({ ...data, type: "monsterMove" }) });
		const mine = { ...SECT_MOVES[0], system: { description: "<p>Roll +WIS.</p>", rollFormula: "" } };
		const sect = edited ? [mine, ...SECT_MOVES.slice(1)] : SECT_MOVES;
		let down = true;
		const refuse = what => { if (down && what === failing) throw new Error("connection lost"); };
		const actor = {
			name: "Monk", type: "monster", prototypeToken: { name: "Monk" }, system: MONK.system, flags: {},
			_stats: { compendiumSource: `Compendium.stonetop-pwd.stonetop-bestiary.Actor.${MONK._id}` },
			items: [...sect, kept, own].map(item),
			update: async u => {
				for (const [path, value] of Object.entries(u)) {
					const leaf = path.split(".").pop();
					if (path.startsWith("flags.")) actor.flags = leaf === "movesOut" && Array.isArray(value) ? { "stonetop-pwd": { movesOut: value } } : {};
				}
			},
			updateEmbeddedDocuments: async () => {},
			deleteEmbeddedDocuments: async (_t, ids) => { refuse("delete"); actor.items = actor.items.filter(i => !ids.includes(i.id)); },
			createEmbeddedDocuments: async (_t, data) => { refuse("create"); actor.items.push(...data.map(item)); },
		};
		const refresh = () => refreshSeededMonsters({ actors: [actor], getEntries: async () => [MONK], superseded: { [MONK._id]: { retired: MONK_FORMER.retired, came: MONK_FORMER.came } } });
		await expect(refresh()).rejects.toThrow(/Monk/);
		down = false;
		expect(await refresh()).toBe(1);
		const held = actor.items.map(i => i.name);
		if (edited) expect(actor.items.find(i => i.id === mine._id).system).toEqual(mine.system);
		expect([...held].sort()).toEqual([...MONK.items.map(i => i.name), own.name, ...(edited ? [mine.name] : [])].sort());
		if (!edited) expect(held).toEqual([...MONK.items.map(i => i.name), own.name]);
		expect(actor.flags).toEqual({});
		expect(await refresh()).toBe(0);
		quiet.mockRestore();
	});

	it("puts back no move once that pass is done, so one the GM deletes stays deleted", () => {
		const after = { name: MONK.name, prototypeToken: { name: MONK.name }, system: MONK.system, items: MONK.items.slice(0, 1) };
		expect(monsterRefresh(after, MONK, MONK_FORMER)).toBeNull();
	});

	it("keeps a name the GM gave it", () => {
		const r = monsterRefresh(held("Brennan's bullies"), EX_CLAW, former);
		expect(r.actor).toBeNull();
	});

	it("retires only moves the pack no longer ships on that actor", () => {
		const retired = Object.entries(SUPERSEDED_BESTIARY).filter(([, former]) => former.retired);
		expect(retired.length).toBeGreaterThan(0);
		for (const [id, former] of retired) {
			const actor = shipped.find(d => d._id === id);
			for (const moveId of Object.keys(former.retired)) expect(actor.items.some(i => i._id === moveId), `${actor.name}: ${moveId}`).toBe(false);
		}
	});

	// The list is read off the history, so a move dropped from a stat block needs no line anywhere.
	it("lists a move as retired when neither its id nor its name is on the stat block any more", () => {
		const paths = { actor: ["name"], move: ["name"] };
		const now = [{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Pray" }, { _id: "b2", name: "Fast" }] }];
		const was = [{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Chant" }, { _id: "b1", name: "Fast" }, { _id: "c", name: "Kick" }] }];
		const { m } = bestiarySuperseded(was, now, paths);
		expect(m.retired).toEqual({ c: { name: [statHash("Kick")] } });
		expect(Object.keys(m.items)).toEqual(["a"]);
		expect(m).not.toHaveProperty("came");
	});

	it("lists a move as having come in a retired one's place only when it never shipped beside one", () => {
		const paths = { actor: ["name"], move: ["name"] };
		const now = [{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Pray" }, { _id: "b", name: "Fast" }, { _id: "d", name: "Sing" }] }];
		const was = [
			{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Pray" }, { _id: "c", name: "Kick" }] },
			{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Pray" }, { _id: "b", name: "Fast" }, { _id: "c", name: "Kick" }] },
			// The version that dropped the kick says nothing about what stood beside it.
			{ _id: "m", name: "Monk", items: [{ _id: "a", name: "Pray" }, { _id: "b", name: "Fast" }, { _id: "d", name: "Sing" }] },
		];
		expect(bestiarySuperseded(was, now, paths).m.came).toEqual(["d"]);
	});
});

describe("a kind wears its creature's illustration", () => {
	// The art manifest is generated outside this repo with one row per illustrated stat block, so it
	// knows only the actor that was there before the split.
	const rows = withMonsterKinds(BOOK2_ART_APPLY_MANIFEST.monsters);
	const illustrated = new Set(BOOK2_ART_APPLY_MANIFEST.monsters.map(m => m.actorId));

	it("gives every kind of an illustrated creature a row with the same picture and token", () => {
		for (const [first, others] of Object.entries(MONSTER_ART_KINDS)) {
			const source = rows.find(m => m.actorId === first);
			expect(source, first).toBeDefined();
			for (const id of others) {
				const row = rows.find(m => m.actorId === id);
				expect(shipped.some(d => d._id === id), id).toBe(true);
				expect({ out: row.out, tokenOut: row.tokenOut, journalEntryId: row.journalEntryId })
					.toEqual({ out: source.out, tokenOut: source.tokenOut, journalEntryId: source.journalEntryId });
			}
		}
	});

	it("leaves out no added kind whose creature the book illustrates", () => {
		const covered = new Set(Object.values(MONSTER_ART_KINDS).flat());
		for (const id of ADDED_MONSTERS.flatMap(batch => batch.ids)) {
			const actor = shipped.find(d => d._id === id);
			const family = actor.name.replace(/ \([^)]+\)$/, "");
			const first = shipped.find(d => d.name.startsWith(`${family} (`) && illustrated.has(d._id));
			if (first) expect(covered.has(id), actor.name).toBe(true);
		}
	});
});
