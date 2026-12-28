import { describe, it, expect, beforeAll } from "vitest";
import {
	buildMonsterRefIndex,
	getMonsterRefRegex,
	lookupMonsterRef,
	invalidateMonsterRefIndex,
	creatureDisplayName,
} from "../../module/bestiary/monster-ref-index.js";

// Minimal fakes for the compendium index + world actors the builder reads.
const COMPENDIUM = [
	{ _id: "aaaaaaaaaaaaaaa1", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa1", type: "monster", name: "Crinwin",            system: { concept: "Small gray vermin." } },
	{ _id: "aaaaaaaaaaaaaaa3", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa3", type: "monster", name: "The Bear of Winter", system: { concept: "A house-sized fae bear-lord." } },
	{ _id: "aaaaaaaaaaaaaaa4", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa4", type: "monster", name: "The Suileach", system: { concept: "The Wurm with Two-Hundred Eyes." } },
	{ _id: "aaaaaaaaaaaaaaa5", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa5", type: "monster", name: "Tcaventes, Shackle and Key", system: { concept: "A mad archon." } },
	{ _id: "aaaaaaaaaaaaaaa6", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa6", type: "monster", name: "Wolf", system: { concept: "Pack hunters." } },
	// A creature the book prints in kinds: one actor per kind, and none bears the family's bare name.
	{ _id: "aaaaaaaaaaaaaaa7", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa7", type: "monster", name: "Wee Folk (Worker)", system: { concept: "Laying up stores." } },
	{ _id: "aaaaaaaaaaaaaaa8", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa8", type: "monster", name: "Wee Folk (Guardian)", system: { concept: "On guard." } },
	// A denylisted family, split the same way, and a kind whose family has an actor of its own.
	{ _id: "aaaaaaaaaaaaaaa9", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaaa9", type: "monster", name: "Monk (Empty Sky)", system: { concept: "Still." } },
	{ _id: "aaaaaaaaaaaaaab1", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaab1", type: "monster", name: "Horned Drake (Young)", system: { concept: "A calf." } },
	{ _id: "aaaaaaaaaaaaaab2", uuid: "Compendium.x.Actor.aaaaaaaaaaaaaab2", type: "monster", name: "Horned Drake", system: { concept: "A behemoth." } },
];

function setGame(actors = []) {
	globalThis.game = {
		packs: {
			// `index` as well as getIndex's return value: the real getIndex resolves to the pack's
			// own index collection, and a caller sharing the pack reads it back off the pack (see
			// utils/pack-index.js) rather than keeping whatever its own call returned.
			get: (id) => id === "stonetop-pwd.stonetop-bestiary"
				? { collection: "x", index: COMPENDIUM, getIndex: async () => COMPENDIUM }
				: null,
		},
		actors,
	};
}

function matchAll(text) {
	const re = getMonsterRefRegex();
	re.lastIndex = 0;
	const out = [];
	let m;
	while ((m = re.exec(text)) !== null) out.push({ text: m[0], name: m[1], rec: lookupMonsterRef(m[1]) });
	return out;
}

describe("creatureDisplayName", () => {
	it("strips the (Bestiary) suffix", () => {
		expect(creatureDisplayName("Crinwin (Bestiary)")).toBe("Crinwin");
		expect(creatureDisplayName("Wolf")).toBe("Wolf");
	});
});

describe("monster reference index", () => {
	beforeAll(async () => {
		invalidateMonsterRefIndex();
		setGame([
			// A world copy of the Wolf monster — should win over the compendium copy.
			{ uuid: "Actor.world-wolf", type: "monster", name: "Wolf", system: { concept: "Your wolves." } },
		]);
		await buildMonsterRefIndex();
	});

	it("prefers a world actor over the compendium copy", () => {
		expect(lookupMonsterRef("Wolf").uuid).toBe("Actor.world-wolf");
		expect(lookupMonsterRef("Wolf").concept).toBe("Your wolves.");
	});

	it("matches names case-insensitively and as simple plurals", () => {
		const hits = matchAll("Two crinwin, then a pack of Crinwins, scattered.");
		expect(hits.map(h => h.text)).toEqual(["crinwin", "Crinwins"]);
		expect(hits.every(h => h.rec?.uuid === "Compendium.x.Actor.aaaaaaaaaaaaaaa1")).toBe(true);
	});

	it("matches a leading-'The' name with or without the article", () => {
		expect(matchAll("the Suileach lurks").map(h => h.text)).toEqual(["the Suileach"]);
		expect(matchAll("a Suileach lurks").map(h => h.text)).toEqual(["Suileach"]);
	});

	it("prefers the longest name (Bear of Winter, not Bear)", () => {
		const hits = matchAll("The Bear of Winter approaches.");
		expect(hits).toHaveLength(1);
		expect(hits[0].rec.uuid).toBe("Compendium.x.Actor.aaaaaaaaaaaaaaa3");
	});

	it("matches a comma-prefix short form (Tcaventes)", () => {
		expect(matchAll("Beware Tcaventes.").map(h => h.rec?.uuid))
			.toEqual(["Compendium.x.Actor.aaaaaaaaaaaaaaa5"]);
	});

	it("does not match a word fragment inside a larger word", () => {
		// "Wolfsbane" / "Crinwinkle" must not produce links.
		expect(matchAll("Wolfsbane grows where the Crinwinkle blooms.")).toEqual([]);
	});

	it("does not match ordinary words that aren't creatures", () => {
		expect(matchAll("It comes from below the hill.")).toEqual([]);
	});

	it("invalidate() forces a rebuild that sees newly added world actors", async () => {
		invalidateMonsterRefIndex();
		setGame([{ uuid: "Actor.new-thing", type: "monster", name: "Grochslon", system: { concept: "Eyeless cave predator." } }]);
		await buildMonsterRefIndex();
		expect(lookupMonsterRef("Grochslon")?.uuid).toBe("Actor.new-thing");
	});
});

describe("a creature shipped as one actor per kind", () => {
	beforeAll(async () => {
		invalidateMonsterRefIndex();
		setGame([]);
		await buildMonsterRefIndex();
	});

	// Prose says "wee folk", and no actor is called that any more.
	it("links the family's bare name to one of its kinds, the first by name", () => {
		expect(lookupMonsterRef("Wee Folk").uuid).toBe("Compendium.x.Actor.aaaaaaaaaaaaaaa8");
		expect(matchAll("The wee folk watched.")[0].rec.name).toBe("Wee Folk (Guardian)");
	});

	it("still links a kind by its full name", () => {
		expect(lookupMonsterRef("Wee Folk (Worker)").uuid).toBe("Compendium.x.Actor.aaaaaaaaaaaaaaa7");
	});

	// "Monk" is on the denylist because it is an ordinary word; splitting the Monk must not undo that.
	it("does not put a denylisted family's bare name back", () => {
		expect(lookupMonsterRef("Monk")).toBeNull();
		expect(matchAll("A monk walked by.")).toEqual([]);
	});

	it("leaves a family name to the actor that bears it", () => {
		expect(lookupMonsterRef("Horned Drake").uuid).toBe("Compendium.x.Actor.aaaaaaaaaaaaaab2");
	});

	// The world's own copy of a kind still takes the click, as every world copy does.
	it("links the family's bare name to the world's copy of a kind, where there is one", async () => {
		invalidateMonsterRefIndex();
		setGame([{ uuid: "Actor.my-worker", type: "monster", name: "Wee Folk (Worker)", system: {} }]);
		await buildMonsterRefIndex();
		expect(lookupMonsterRef("Wee Folk").uuid).toBe("Actor.my-worker");
	});

	// A bracket on a GM's own actor names no family: "boy" and "guard" are ordinary words.
	it("never takes a family from a world actor the pack does not ship", async () => {
		invalidateMonsterRefIndex();
		setGame(["Boy (possessed)", "Guard (Night Watch)"].map((name, i) => ({ uuid: `Actor.own${i}`, type: "monster", name, system: {} })));
		await buildMonsterRefIndex();
		expect(matchAll("A boy ran past the guard.")).toEqual([]);
		expect(lookupMonsterRef("Boy (possessed)").uuid).toBe("Actor.own0");
	});

	// A bracketed name is one a GM types too: their "Wolf (dead)" is not where "wolf" should lead.
	it("leaves it to a pack actor over a world actor's kind", async () => {
		invalidateMonsterRefIndex();
		setGame([{ uuid: "Actor.dead-wolf", type: "monster", name: "Wolf (dead)", system: {} }]);
		await buildMonsterRefIndex();
		expect(lookupMonsterRef("Wolf").uuid).toBe("Compendium.x.Actor.aaaaaaaaaaaaaaa6");
		expect(lookupMonsterRef("Wolf (dead)").uuid).toBe("Actor.dead-wolf");
	});
});
