import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";
import { fillRecruitedNpcs, RECRUITED_NPC_STATS_SWEEP } from "../../module/migration/recruited-npc-stats.js";

// A follower recruited from an NPC before the fill existed left that NPC with stats off and a 0 HP ceiling
// while it held the follower's HP, so its sheet read "5 / 0". The primary GM's once-per-version sweep fills
// those, fill only (migration/recruited-npc-stats.js).

const S = SYSTEM_ID;
const npc = (uuid, attributes, extra = {}) => ({
	documentName: "Actor", type: "npc", uuid, name: uuid, isOwner: true, ownership: { default: 0 }, flags: {},
	system: { hasStats: false, attributes },
	update: vi.fn(async () => {}),
	...extra,
});
const bare = () => ({ hp: { value: 3, max: 0 }, armor: { value: 0, source: "" }, damage: { value: "", rollFormula: "" } });
const leader = (name, customFollowers) => ({
	type: "character", name, uuid: `Actor.${name}`, ownership: { default: 2, p1: 3 }, flags: { [S]: { customFollowers } },
});
const follower = (over = {}) => ({ hp: { value: 3, max: 6 }, armor: 1, damage: "d6", damageRoll: "d6", ...over });
// Every custom card of a character, as one build gives them.
const cards = character => new Map(Object.keys(character.flags[S].customFollowers).map(slug => [`custom:${slug}`, { follower: follower() }]));

let docs;
let user;
beforeEach(() => {
	docs = new Map();
	globalThis.fromUuidSync = vi.fn(uuid => docs.get(uuid) ?? null);
	// The sweep runs on the primary GM's client (Ready.js), which may grant ownership.
	user = game.user;
	game.user = { id: "gm", isGM: true };
});
afterEach(() => {
	delete globalThis.fromUuidSync;
	game.user = user;
});

describe("giving recruited followers' NPCs their stats", () => {
	it("has a stable sweep key", () => {
		expect(RECRUITED_NPC_STATS_SWEEP).toBe("recruitedNpcStats");
	});

	it("fills a stats-off NPC, grants its follower's owner, and leaves a statted one", async () => {
		const plain = npc("Actor.plain", bare());
		const statted = npc("Actor.statted", { hp: { value: 8, max: 8 }, armor: { value: 2, source: "" }, damage: { value: "d8", rollFormula: "d8" } },
			{ flags: { [S]: { recruitedOwnershipFrom: "Actor.Aeliana" } }, ownership: { default: 0, p1: 3 } });
		statted.system.hasStats = true;
		docs.set(plain.uuid, plain);
		docs.set(statted.uuid, statted);
		const aeliana = leader("Aeliana", { a: { sourceUuid: "Actor.plain" }, b: { sourceUuid: "Actor.statted" } });

		const result = await fillRecruitedNpcs({ actors: [aeliana], snapshotsOf: async c => cards(c) });
		expect(result).toEqual({ npcs: 1 });
		const [[update, options]] = plain.update.mock.calls;
		expect(update).toMatchObject({
			"system.hasStats": true, "system.attributes.hp.max": 6, "system.attributes.hp.value": 3, "ownership.p1": 3,
		});
		expect(update["ownership.default"]).toBeUndefined();
		expect(options).toEqual({ stonetopLedger: true });
		expect(statted.update).not.toHaveBeenCalled();
	});

	it("skips a card with an actor made for it, and anything but a character", async () => {
		const plain = npc("Actor.plain", bare());
		docs.set(plain.uuid, plain);
		docs.set("Actor.own", { documentName: "Actor", type: "npc", uuid: "Actor.own" });
		const snapshotsOf = vi.fn(async c => cards(c));
		const owned = leader("Cadi", { a: { sourceUuid: "Actor.plain", actorUuid: "Actor.own" } });

		expect(await fillRecruitedNpcs({ actors: [owned, { type: "npc" }], snapshotsOf })).toEqual({ npcs: 0 });
		expect(snapshotsOf).not.toHaveBeenCalled();
		expect(plain.update).not.toHaveBeenCalled();
	});

	it("carries on past a character whose cards cannot be built", async () => {
		const plain = npc("Actor.plain", bare());
		docs.set(plain.uuid, plain);
		const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
		const broken = leader("Broken", { a: { sourceUuid: "Actor.plain" } });
		const fine = leader("Fine", { b: { sourceUuid: "Actor.plain" } });
		const snapshotsOf = vi.fn(async (character) => {
			if (character === broken) throw new Error("no playbook");
			return cards(character);
		});

		expect(await fillRecruitedNpcs({ actors: [broken, fine], snapshotsOf })).toEqual({ npcs: 1 });
		expect(quiet).toHaveBeenCalled();
		quiet.mockRestore();
	});
});
