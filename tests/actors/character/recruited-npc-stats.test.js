// A FOLLOWER RECRUITED FROM AN NPC GIVES THAT NPC THE FOLLOWER'S STATS (recruited-npc-stats.js).
//
// The recruited NPC holds the follower's HP (follower-fate.js#linkedFollowerNpc), but was left with
// "Give them stats" off and a 0 ceiling, so its sheet read "5 / 0" while the card said 6 (found live,
// 2026-12-10). What these guard: the fill writes only the stats a follower fights with, never the
// villager's identity; it keeps what the GM set unless the recruitment itself overwrites; the player's
// client asks the GM's to write a GM's NPC; and ownership is granted add-only, once per recruitment.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SYSTEM_ID } from "../../../module/system-id.js";
import { RECRUITED_OWNERSHIP_FLAG, recruitedNpcStatsPlan } from "../../../module/data/follower-actor.js";
import {
	RECRUITED_NPC_STATS_QUERY, fillRecruitedNpc, handleRecruitedNpcStatsQuery, recruitedNpc,
} from "../../../module/actors/character/recruited-npc-stats.js";
import { applyCustomFollower } from "../../../module/actors/character/dialogs/CreateFollowerDialog.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const read = rel => readFileSync(resolve(HERE, "../../..", rel), "utf8");
const S = SYSTEM_ID;
const OWNER_FLAG = `flags.${S}.${RECRUITED_OWNERSHIP_FLAG}`;

// A GM-made villager, "Give them stats" off: the NPC as the live bug found it.
function villager(over = {}) {
	return {
		documentName: "Actor", type: "npc", uuid: "Actor.vil", name: "HPT Villager", img: "worlds/art/vil.webp",
		isOwner: true, ownership: { default: 0, gm: 3 }, flags: {},
		system: {
			hasStats: false, pronouns: "she", occupation: "farmer", traits: "kind", instinct: "To mind the goats",
			tags: "", notes: "<p>GM notes</p>",
			attributes: { hp: { value: 0, max: 0 }, armor: { value: 0, source: "" }, damage: { value: "", rollFormula: "" } },
		},
		update: vi.fn(async () => {}),
		...over,
	};
}

// The card's snapshot follower, as NpcToFollowerDialog's follower draws it.
const card = (over = {}) => ({
	name: "Bryn the Bold", img: "worlds/art/other.webp", pronoun: "they", typeLabel: "follower",
	tags: ["loyal"], instinct: "To brawl", notes: "card notes", moves: ["Shove"],
	hp: { value: 6, max: 6 }, armor: 1, armorSource: "", damage: "d6", damageRoll: "d6",
	sourceUuid: "Actor.vil", actorUuid: "", ...over,
});

describe("recruitedNpcStatsPlan", () => {
	it("gives a stats-off NPC at 0/0 the card's HP, armor and damage, and turns its stats on", () => {
		expect(recruitedNpcStatsPlan(villager(), card())).toEqual({
			"system.hasStats": true,
			"system.attributes.hp.max": 6,
			"system.attributes.hp.value": 6,
			"system.attributes.armor.value": 1,
			"system.attributes.damage.value": "d6",
			"system.attributes.damage.rollFormula": "d6",
		});
	});

	it("keeps the HP the card box last mirrored: the live case, 4 of 0, becomes 4 of 6", () => {
		const npc = villager();
		npc.system.attributes.hp.value = 4;
		const plan = recruitedNpcStatsPlan(npc, card({ hp: { value: 4, max: 6 } }));
		expect(plan["system.attributes.hp.max"]).toBe(6);
		expect(plan["system.attributes.hp.value"]).toBe(4);
	});

	it("keeps a follower who is down at 0", () => {
		expect(recruitedNpcStatsPlan(villager(), card({ hp: { value: 0, max: 6 } }))["system.attributes.hp.value"]).toBe(0);
	});

	it("falls back to the NPC's own HP, then to full, when the card holds no current", () => {
		const npc = villager();
		npc.system.attributes.hp.value = 3;
		expect(recruitedNpcStatsPlan(npc, card({ hp: { value: null, max: 6 } }))["system.attributes.hp.value"]).toBe(3);
		expect(recruitedNpcStatsPlan(villager(), card({ hp: { max: 6 } }))["system.attributes.hp.value"]).toBe(6);
	});

	it("keeps every stat a statted NPC already holds, and is null once there is nothing left", () => {
		const npc = villager();
		npc.system.hasStats = true;
		Object.assign(npc.system.attributes, {
			hp: { value: 5, max: 8 }, armor: { value: 2, source: "leather" }, damage: { value: "d8", rollFormula: "d8" },
		});
		expect(recruitedNpcStatsPlan(npc, card())).toBeNull();
	});

	it("keeps the GM's damage while the card says something else, and fills only what is empty", () => {
		const npc = villager();
		npc.system.attributes.damage = { value: "d8", rollFormula: "" };
		const plan = recruitedNpcStatsPlan(npc, card());
		expect(plan["system.attributes.damage.value"]).toBeUndefined();
		expect(plan["system.attributes.damage.rollFormula"]).toBe("d6");
	});

	it("never writes the villager's identity, moves, ownership or the follower stamp", () => {
		const keys = Object.keys(recruitedNpcStatsPlan(villager(), card()));
		for (const key of keys) {
			expect(key).toMatch(/^system\.(hasStats|attributes\.(hp|armor|damage)\.)/);
		}
		expect(keys.some(k => /name|img|pronouns|occupation|traits|instinct|tags|notes|ownership|followerCard/.test(k))).toBe(false);
	});

	it("takes a group's pooled HP as the ceiling", () => {
		const plan = recruitedNpcStatsPlan(villager(), card({ isGroup: true, hp: { value: 9, max: 12 } }));
		expect(plan["system.attributes.hp.max"]).toBe(12);
		expect(plan["system.attributes.hp.value"]).toBe(9);
	});

	// The armor clause is part of the armor: left off, the NPC fought at 2 against iron and the damage
	// card never offered the box that takes it away.
	describe("the armor clause", () => {
		const ironShy = () => card({ armor: "2 (0 vs. iron)" });

		it("fills the clause and its source beside the armor", () => {
			const plan = recruitedNpcStatsPlan(villager(), ironShy());
			expect(plan["system.attributes.armor.value"]).toBe(2);
			expect(plan["system.attributes.armor.conditional"]).toBe(2);
			expect(plan["system.attributes.armor.conditionalSource"]).toBe("vs. iron");
		});

		it("keeps a clause the GM set, filling only", () => {
			const npc = villager();
			npc.system.attributes.armor = { value: 3, source: "", conditional: 1, conditionalSource: "vs. silver" };
			const plan = recruitedNpcStatsPlan(npc, ironShy());
			expect(plan?.["system.attributes.armor.conditional"]).toBeUndefined();
			expect(plan?.["system.attributes.armor.conditionalSource"]).toBeUndefined();
		});

		it("on the recruitment's write, takes the card's clause, and clears one the card does not have", () => {
			const npc = villager();
			npc.system.attributes.armor = { value: 3, source: "", conditional: 1, conditionalSource: "vs. silver" };
			const plan = recruitedNpcStatsPlan(npc, ironShy(), { overwrite: true });
			expect(plan["system.attributes.armor.conditional"]).toBe(2);
			expect(plan["system.attributes.armor.conditionalSource"]).toBe("vs. iron");

			const cleared = recruitedNpcStatsPlan(npc, card({ armor: 3 }), { overwrite: true });
			expect(cleared["system.attributes.armor.conditional"]).toBe(0);
			expect(cleared["system.attributes.armor.conditionalSource"]).toBe("");
		});

		it("writes no clause where neither the card nor the NPC has one", () => {
			const plan = recruitedNpcStatsPlan(villager(), card(), { overwrite: true });
			expect(Object.keys(plan).some(k => k.includes("conditional"))).toBe(false);
		});
	});

	describe("overwrite (the recruitment's own write)", () => {
		const statted = () => {
			const npc = villager();
			npc.system.hasStats = true;
			Object.assign(npc.system.attributes, {
				hp: { value: 8, max: 8 }, armor: { value: 2, source: "leather" }, damage: { value: "d8", rollFormula: "1d8+1" },
			});
			return npc;
		};

		it("puts the numbers the player confirmed over the NPC's", () => {
			const plan = recruitedNpcStatsPlan(statted(), card({ hp: { value: 6, max: 6 }, armor: 0, damage: "d6" }), { overwrite: true });
			expect(plan).toEqual({
				"system.attributes.hp.max": 6,
				"system.attributes.hp.value": 6,
				"system.attributes.armor.value": 0,
				"system.attributes.damage.value": "d6",
				"system.attributes.damage.rollFormula": "d6",
			});
		});

		it("erases nothing for a blank on the card, and leaves the die alone while the damage is unchanged", () => {
			const plan = recruitedNpcStatsPlan(statted(), card({ hp: { value: 8, max: 8 }, armor: 2, damage: "d8", damageRoll: "d8" }), { overwrite: true });
			// armorSource is blank on the card: "leather" stays. "1d8+1" rolls the same "d8": it stays.
			expect(plan).toBeNull();
		});
	});

	describe("ownership", () => {
		const grant = { owners: { p1: 3, gm: 3 }, ownerFrom: "Actor.pc" };

		it("grants the character's owners OWNER, add-only, and stamps whom it was for", () => {
			const npc = villager({ ownership: { default: 0, gm: 3, p2: 2 } });
			const plan = recruitedNpcStatsPlan(npc, card(), { owners: { p1: 3, p2: 1, gm: 3, default: 2 }, ownerFrom: "Actor.pc" });
			expect(plan["ownership.p1"]).toBe(3);
			// Never lowered, never the default level, never re-given what is held.
			expect(plan["ownership.p2"]).toBeUndefined();
			expect(plan["ownership.default"]).toBeUndefined();
			expect(plan["ownership.gm"]).toBeUndefined();
			expect(plan[OWNER_FLAG]).toEqual(["Actor.pc"]);
		});

		it("is given once per recruitment: a GM who takes it back later is not overruled", () => {
			const npc = villager({ flags: { [S]: { [RECRUITED_OWNERSHIP_FLAG]: "Actor.pc" } } });
			npc.system.hasStats = true;
			npc.system.attributes = { hp: { value: 6, max: 6 }, armor: { value: 1, source: "" }, damage: { value: "d6", rollFormula: "d6" } };
			expect(recruitedNpcStatsPlan(npc, card(), grant)).toBeNull();
			// Recruited again by another character: theirs is a new recruitment.
			expect(recruitedNpcStatsPlan(npc, card(), { ...grant, ownerFrom: "Actor.other" })).toEqual({
				"ownership.p1": 3, [OWNER_FLAG]: ["Actor.pc", "Actor.other"],
			});
		});

		it("settles when two characters follow the one NPC: each is stamped once, and then nothing is written", () => {
			const npc = villager();
			npc.system.hasStats = true;
			npc.system.attributes = { hp: { value: 6, max: 6 }, armor: { value: 1, source: "" }, damage: { value: "d6", rollFormula: "d6" } };
			const apply = plan => { for (const [k, v] of Object.entries(plan ?? {})) foundry.utils.setProperty(npc, k, v); };
			apply(recruitedNpcStatsPlan(npc, card(), grant));
			apply(recruitedNpcStatsPlan(npc, card(), { owners: { p2: 3 }, ownerFrom: "Actor.b" }));
			expect(foundry.utils.getProperty(npc, OWNER_FLAG)).toEqual(["Actor.pc", "Actor.b"]);
			// Each character's sync again, in either order: nothing left to write.
			expect(recruitedNpcStatsPlan(npc, card(), grant)).toBeNull();
			expect(recruitedNpcStatsPlan(npc, card(), { owners: { p2: 3 }, ownerFrom: "Actor.b" })).toBeNull();
		});
	});
});

describe("filling a recruited NPC", () => {
	let docs, savedUi, savedGame;

	const pc = (details = { sourceUuid: "Actor.vil" }) => ({
		uuid: "Actor.pc", type: "character", name: "Aeliana",
		ownership: { default: 2, p1: 3 },
		flags: { [S]: { customFollowers: { f1: details } } },
		testUserPermission: user => user?.id === "p1",
	});
	const snap = (over = {}) => ({ ftype: "custom", slug: "f1", follower: card(over) });

	beforeEach(() => {
		docs = new Map();
		globalThis.fromUuidSync = vi.fn(uuid => docs.get(uuid) ?? null);
		savedUi = globalThis.ui;
		savedGame = globalThis.game;
		globalThis.ui = { notifications: { warn: vi.fn() } };
	});
	afterEach(() => {
		globalThis.ui = savedUi;
		globalThis.game = savedGame;
		delete globalThis.fromUuidSync;
	});

	it("finds the NPC only for a custom follower with no actor of its own", () => {
		const npc = villager();
		docs.set("Actor.vil", npc);
		expect(recruitedNpc(pc(), "custom", "f1")).toBe(npc);
		expect(recruitedNpc(pc(), "animal-companion", "")).toBeNull();
		docs.set("Actor.own", { documentName: "Actor", type: "npc", uuid: "Actor.own" });
		expect(recruitedNpc(pc({ sourceUuid: "Actor.vil", actorUuid: "Actor.own" }), "custom", "f1")).toBeNull();
		docs.set("Actor.beast", { documentName: "Actor", type: "monster", uuid: "Actor.beast" });
		expect(recruitedNpc(pc({ sourceUuid: "Actor.beast" }), "custom", "f1")).toBeNull();
	});

	it("writes the NPC directly when this client owns it, quiet in the ledger, with no ownership from a player", async () => {
		const npc = villager();
		docs.set("Actor.vil", npc);
		expect(await fillRecruitedNpc(pc(), snap(), { user: { id: "p1", isGM: false }, gm: null })).toBe("npc");
		const [[update, options]] = npc.update.mock.calls;
		expect(update["system.attributes.hp.max"]).toBe(6);
		expect(Object.keys(update).some(k => k.startsWith("ownership"))).toBe(false);
		expect(options).toEqual({ stonetopLedger: true });
	});

	it("grants the character's owners, never its default level, when the GM's client writes it", async () => {
		const npc = villager();
		docs.set("Actor.vil", npc);
		await fillRecruitedNpc(pc(), snap(), { user: { id: "gm", isGM: true } });
		const [[update]] = npc.update.mock.calls;
		expect(update["ownership.p1"]).toBe(3);
		expect(update["ownership.default"]).toBeUndefined();
		expect(update[OWNER_FLAG]).toEqual(["Actor.pc"]);
	});

	it("asks the GM's client when this one cannot write the NPC, with nothing but where to look", async () => {
		docs.set("Actor.vil", villager({ isOwner: false }));
		const gm = { query: vi.fn(async () => ({ written: true })) };
		expect(await fillRecruitedNpc(pc(), snap(), { overwrite: true, gm, user: { id: "p1" } })).toBe("gm");
		expect(gm.query).toHaveBeenCalledWith(RECRUITED_NPC_STATS_QUERY, {
			characterUuid: "Actor.pc", npcUuid: "Actor.vil", ftype: "custom", slug: "f1", overwrite: true, userId: "p1",
		}, { timeout: 10000 });
	});

	// askGMClient answers null for no GM, a timeout and a refusal alike; only the first is "no GM online".
	it("a GM who is there but did not write it: the player is told nothing", async () => {
		docs.set("Actor.vil", villager({ isOwner: false }));
		for (const query of [vi.fn(async () => null), vi.fn(async () => { throw new Error("timed out"); })]) {
			globalThis.ui.notifications.warn.mockClear();
			expect(await fillRecruitedNpc(pc(), snap(), { gm: { query }, user: { id: "p1" } })).toBeNull();
			expect(query).toHaveBeenCalled();
			expect(globalThis.ui.notifications.warn).not.toHaveBeenCalled();
		}
	});

	it("warns the player and writes nothing with no GM connected", async () => {
		docs.set("Actor.vil", villager({ isOwner: false }));
		expect(await fillRecruitedNpc(pc(), snap(), { gm: null, user: { id: "p1" } })).toBeNull();
		expect(globalThis.ui.notifications.warn).toHaveBeenCalledWith(expect.stringContaining("HPT Villager"));
	});

	it("is a no-op for a follower with no recruited NPC", async () => {
		expect(await fillRecruitedNpc(pc({}), snap(), { gm: null })).toBeNull();
		expect(globalThis.ui.notifications.warn).not.toHaveBeenCalled();
	});

	describe("the GM's side", () => {
		const gmGame = () => ({ ...savedGame, user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" }, get: id => ({ id, isGM: false }) } });
		const ask = (extra = {}, deps = {}) => handleRecruitedNpcStatsQuery(
			{ characterUuid: "Actor.pc", npcUuid: "Actor.vil", ftype: "custom", slug: "f1", userId: "p1", ...extra },
			{}, { snapshotOf: async () => snap(), ...deps });

		it("writes the plan from its own copy of the card, never from stats in the query", async () => {
			globalThis.game = gmGame();
			const npc = villager({ isOwner: true });
			const character = pc();
			docs.set("Actor.vil", npc);
			docs.set("Actor.pc", character);
			const resolveDoc = uuid => docs.get(uuid) ?? null;
			expect(await ask({ hpMax: 99, armor: 9 }, { resolve: resolveDoc })).toEqual({ written: true });
			const [[update, options]] = npc.update.mock.calls;
			expect(update["system.attributes.hp.max"]).toBe(6);
			expect(update["system.attributes.armor.value"]).toBe(1);
			expect(update["ownership.p1"]).toBe(3);
			expect(options).toEqual({ stonetopLedger: true });
		});

		it("refuses a client that is not the primary GM, an asker who does not own the character, and an NPC that is not this card's", async () => {
			const npc = villager();
			docs.set("Actor.vil", npc);
			docs.set("Actor.pc", pc());
			const resolveDoc = uuid => docs.get(uuid) ?? null;
			globalThis.game = { ...savedGame, user: { id: "p1", isGM: false }, users: { activeGM: { id: "gm" }, get: id => ({ id }) } };
			expect(await ask({}, { resolve: resolveDoc })).toBeNull();
			globalThis.game = gmGame();
			expect(await ask({ userId: "p2" }, { resolve: resolveDoc })).toBeNull();
			expect(await ask({}, { resolve: resolveDoc, npcOf: () => ({ uuid: "Actor.other" }) })).toBeNull();
			// A card with an actor made for it: that actor is the follower, not this NPC.
			docs.set("Actor.own", { documentName: "Actor", type: "npc", uuid: "Actor.own" });
			docs.set("Actor.pc", pc({ sourceUuid: "Actor.vil", actorUuid: "Actor.own" }));
			expect(await ask({}, { resolve: resolveDoc })).toBeNull();
			expect(npc.update).not.toHaveBeenCalled();
		});

		it("is registered with the other queries in the init block", () => {
			expect(read("stonetop.js"))
				.toContain("CONFIG.queries[RECRUITED_NPC_STATS_QUERY] = (data, context) => handleRecruitedNpcStatsQuery(data, context);");
		});
	});

	describe("on recruit", () => {
		const recruiter = (snapshot) => ({
			...pc(),
			getFlag: () => ({}),
			update: vi.fn(async function (changes) {
				const [[key, stored]] = Object.entries(changes);
				this.flags[S].customFollowers[key.split(".").pop()] = stored;
			}),
			sheet: { followerDragSnapshot: vi.fn(async (ftype, slug) => (snapshot ? { ...snapshot, slug } : null)) },
		});
		const flush = () => new Promise(r => setTimeout(r, 0));

		it("puts the stats the player confirmed over the NPC's, once", async () => {
			globalThis.game = { ...savedGame, user: { id: "p1", isGM: false }, users: { activeGM: null } };
			const npc = villager();
			npc.system.hasStats = true;
			npc.system.attributes.hp = { value: 8, max: 8 };
			docs.set("Actor.vil", npc);
			const actor = recruiter(snap({ hp: { value: 6, max: 6 } }));
			await applyCustomFollower(actor, { name: "HPT Villager", sourceUuid: "Actor.vil" });
			await flush();
			expect(actor.sheet.followerDragSnapshot).toHaveBeenCalledTimes(1);
			expect(actor.sheet.followerDragSnapshot.mock.calls[0][0]).toBe("custom");
			expect(npc.update).toHaveBeenCalledTimes(1);
			expect(npc.update.mock.calls[0][0]["system.attributes.hp.max"]).toBe(6);
		});

		it("does nothing more for a follower recruited from no NPC", async () => {
			const actor = recruiter(snap());
			await applyCustomFollower(actor, { name: "Wren" });
			await flush();
			expect(actor.sheet.followerDragSnapshot).not.toHaveBeenCalled();
		});
	});
});
