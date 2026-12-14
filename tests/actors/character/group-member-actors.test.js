import { afterEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ID } from "../../../module/system-id.js";
import {
	GROUP_MEMBER_DRAG_TYPE, groupMemberDragPayload, memberActorData, memberActorFor, memberActorRefresh,
	memberActorsOf, memberHpToRow, memberRowHp, memberStatsPlan, rowsToMemberActors, syncGroupMemberActors,
} from "../../../module/actors/character/group-member-actors.js";
import { GROUP_MEMBER_FLAG, apartSignature, groupsApartHere, memberCard, memberRowOf, membersApartOn } from "../../../module/actors/character/group-member-rows.js";
import { groupFollowerStanding, withoutMembersApart } from "../../../module/utils/crew.js";
import { rosterGroupFor } from "../../../module/fight/group-hits.js";
import { followerRoster } from "../../../module/fight/fight-vitals.js";
import { followerSwarm } from "../../../module/fight/follower-fight.js";
import { withRosterShift } from "../../../module/actors/character/follower-roster-shifts.js";
import { ROSTER_FATE_OPTION } from "../../../module/fight/group-hits.js";
import { followerCardFor } from "../../../module/actors/character/follower-masters.js";

/**
 * ONE MEMBER OF A GROUP FOLLOWER, ON THE MAP (group-member-actors.js). A group card dragged onto the map places
 * the group; a roster row places that one member as an NPC of their own, whose HP is the row's both ways. The
 * NPC is never the group's (followerCardFor), so the fight and the group's pool never read it as the crew.
 */

/** Rook, a Marshal with a crew of four (Hywel named, with a Person) and a warband of three. */
const rook = (over = {}) => ({
	type: "character", uuid: "Actor.rook", name: "Rook",
	flags: { [SYSTEM_ID]: {
		crew: { size: 4, individuals: [{ name: "Hywel", personUuid: "Actor.hywel" }], individualsHp: {}, memberHp: [null, 2, null] },
		customFollowers: { wb: { name: "The Wolves", isGroup: true, groupSize: 3, hpMax: 5, memberHp: [5, 3, 5] } },
		...over,
	} },
});

/** A member's own NPC for `ref`, stats on at `hp` of `max`. */
const madeNpc = (ref, { hp = 6, max = 6, uuid = "Actor.m1", hasStats = true } = {}) => ({
	type: "npc", uuid, name: "Crew member 3",
	system: { hasStats, attributes: { hp: { value: hp, max } } },
	flags: { [SYSTEM_ID]: { [GROUP_MEMBER_FLAG]: { characterUuid: "Actor.rook", slug: "", stamp: 0, ...ref } } },
});

/** Hywel's Person (crew-people.js), linked from the crew row by `personUuid`. */
const hywel = (over = {}) => ({
	type: "npc", uuid: "Actor.hywel", name: "Hywel",
	system: { hasStats: true, attributes: { hp: { value: 6, max: 6 } } },
	flags: { [SYSTEM_ID]: { crewMember: { characterUuid: "Actor.rook", made: true } } },
	...over,
});

afterEach(() => { delete globalThis.fromUuidSync; });

describe("which row a member's NPC stands for", () => {
	it("knows a roster row's card", () => {
		expect(memberCard("crew-member")).toEqual({ ftype: "crew", slug: "" });
		expect(memberCard("custom-member", "wb")).toEqual({ ftype: "custom", slug: "wb" });
		expect(memberCard("custom")).toBeNull();
	});

	it("reads a row's HP with nothing stored as full", () => {
		const flags = rook().flags[SYSTEM_ID];
		expect(memberRowHp(flags, { follower: "crew-member", index: 0 }, 6)).toBe(6);
		expect(memberRowHp(flags, { follower: "crew-member", index: 1 }, 6)).toBe(2);
		expect(memberRowHp(flags, { follower: "custom-member", slug: "wb", index: 1 }, 5)).toBe(3);
	});

	it("finds a Person's row by the crew's link, and a made NPC's by the row it remembers", () => {
		const pc = rook();
		const resolve = () => pc;
		expect(memberRowOf(hywel(), { resolve })).toMatchObject({ row: { follower: "crew-individual", index: 0 } });
		expect(memberRowOf(madeNpc({ follower: "crew-member", index: 1 }), { resolve })).toMatchObject({ row: { follower: "crew-member", index: 1 } });
		expect(memberRowOf(madeNpc({ follower: "custom-member", slug: "gone", index: 0 }), { resolve })).toBeNull();
	});

	it("follows its member when someone above them is struck off, and lets go of one struck off", () => {
		const pc = rook();
		const flags = pc.flags[SYSTEM_ID];
		flags.crew.rosterShifts = withRosterShift([], "crew-member", 0);
		const resolve = () => pc;
		expect(memberRowOf(madeNpc({ follower: "crew-member", index: 2 }), { resolve })?.row.index).toBe(1);
		expect(memberRowOf(madeNpc({ follower: "crew-member", index: 0 }), { resolve })).toBeNull();
	});

	it("lets go of a row past the roster's end, as when the crew's size is lowered", () => {
		const pc = rook();
		const resolve = () => pc;
		// Four in the crew, Hywel named: three unnamed rows (0-2). The Wolves are three (0-2).
		expect(memberRowOf(madeNpc({ follower: "crew-member", index: 2 }), { resolve })).not.toBeNull();
		expect(memberRowOf(madeNpc({ follower: "crew-member", index: 3 }), { resolve })).toBeNull();
		expect(memberRowOf(madeNpc({ follower: "custom-member", slug: "wb", index: 3 }), { resolve })).toBeNull();
	});

	it("is never read as the group's own NPC", () => {
		const pc = rook();
		expect(followerCardFor(madeNpc({ follower: "crew-member", index: 1 }), { characters: [pc], resolve: () => pc })).toBeNull();
	});
});

describe("their HP, both ways", () => {
	it("carries a blow on the member's NPC to their row, asking their fate when it drops them", () => {
		const pc = rook();
		const plan = memberHpToRow(madeNpc({ follower: "crew-member", index: 1 }), { system: { attributes: { hp: { value: 0 } } } }, { resolve: () => pc });
		expect(plan.update[`flags.${SYSTEM_ID}.crew.memberHp`]).toEqual([null, 0, null]);
		expect(plan.options[ROSTER_FATE_OPTION]).toEqual({ follower: "crew-member", slug: "", index: 1, name: "Crew member 3" });
	});

	it("writes nothing the row holds already, nor from a member with no stats", () => {
		const pc = rook();
		const resolve = () => pc;
		const changes = hp => ({ system: { attributes: { hp: { value: hp } } } });
		expect(memberHpToRow(madeNpc({ follower: "crew-member", index: 1 }), changes(2), { resolve })).toBeNull();
		// An unset row is full: a token at full is that row already.
		expect(memberHpToRow(madeNpc({ follower: "crew-member", index: 0 }), changes(6), { resolve })).toBeNull();
		expect(memberHpToRow(hywel({ system: { hasStats: false, attributes: { hp: { value: 0, max: 0 } } } }), changes(3), { resolve })).toBeNull();
	});

	it("carries a row written to its member's NPC, and brings a made NPC's remembered row up to date", () => {
		const pc = rook();
		pc.flags[SYSTEM_ID].crew.rosterShifts = withRosterShift([], "crew-member", 0);
		const npc = madeNpc({ follower: "crew-member", index: 2 }, { hp: 6 });
		const writes = rowsToMemberActors(pc, { actors: [npc, hywel()] });
		// Row 2 moved up to row 1, which holds 2 HP; Hywel's row is unset, so full, as his Person is.
		expect(writes).toHaveLength(1);
		expect(writes[0].update["system.attributes.hp.value"]).toBe(2);
		expect(writes[0].update[`flags.${SYSTEM_ID}.${GROUP_MEMBER_FLAG}`]).toMatchObject({ follower: "crew-member", index: 1, stamp: 1 });
	});

	it("lists only the character's own members", () => {
		const pc = rook();
		const other = { ...madeNpc({ follower: "crew-member", index: 1 }), flags: { [SYSTEM_ID]: { [GROUP_MEMBER_FLAG]: { characterUuid: "Actor.bram", follower: "crew-member", index: 1 } } } };
		expect(memberActorsOf(pc, { actors: [other, { type: "npc", flags: {} }] })).toEqual([]);
	});

	it("puts a named crew member's Person first", () => {
		const pc = rook();
		globalThis.fromUuidSync = vi.fn(uuid => (uuid === "Actor.hywel" ? { ...hywel(), documentName: "Actor" } : null));
		expect(memberActorFor(pc, { follower: "crew-individual", slug: "", index: 0 }, { actors: [] })?.uuid).toBe("Actor.hywel");
	});
});

describe("the drag and the NPC it makes", () => {
	const ref = { follower: "custom-member", slug: "wb", index: 1, stamp: 0 };

	it("names an unnamed member with their group, and a named one as they are", () => {
		const payload = groupMemberDragPayload({ characterUuid: "Actor.rook", ref, name: "Member 2", groupName: "The Wolves", hp: { value: 3, max: 5 }, group: { armor: 1, damage: "d6" } });
		expect(payload).toMatchObject({ type: GROUP_MEMBER_DRAG_TYPE, name: "Member 2 (The Wolves)", hp: { value: 3, max: 5 }, armor: 1, damage: "d6" });
		expect(groupMemberDragPayload({ characterUuid: "Actor.rook", ref: { follower: "crew-individual", index: 0 }, name: "Hywel", groupName: "Crew", hp: { value: 6, max: 6 } }).name).toBe("Hywel");
	});

	it("makes a linked, statted NPC that remembers its row, and stamps nothing that makes it the group's", () => {
		const payload = groupMemberDragPayload({ characterUuid: "Actor.rook", ref, name: "Member 2", groupName: "The Wolves", hp: { value: 3, max: 5 } });
		const data = memberActorData(payload, { characterUuid: "Actor.rook", ref, ownership: { u1: 3 } });
		expect(data).toMatchObject({ type: "npc", name: "Member 2 (The Wolves)", ownership: { u1: 3 }, prototypeToken: { actorLink: true } });
		expect(data.system).toMatchObject({ hasStats: true, attributes: { hp: { value: 3, max: 5 } } });
		expect(data.flags[SYSTEM_ID][GROUP_MEMBER_FLAG]).toEqual({ characterUuid: "Actor.rook", ...ref });
		expect(data.flags[SYSTEM_ID]).not.toHaveProperty("followerOrigin");
	});

	it("wears the member's stored face and its crop, or the follower marker when they have none", () => {
		const frame = { src: "people/hywel.webp", rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.5 } };
		const framed = memberActorData(groupMemberDragPayload({ characterUuid: "Actor.rook", ref, name: "Member 2", img: "people/hywel.webp", portraitFrame: frame, hp: { value: 3, max: 5 } }), { characterUuid: "Actor.rook", ref });
		expect(framed).toMatchObject({ img: "people/hywel.webp", prototypeToken: { texture: { src: "people/hywel.webp" } } });
		expect(framed.flags[SYSTEM_ID].portraitFrame).toEqual(frame);
		const faceless = memberActorData(groupMemberDragPayload({ characterUuid: "Actor.rook", ref, name: "Member 2", portraitFrame: frame, hp: { value: 3, max: 5 } }), { characterUuid: "Actor.rook", ref });
		expect(faceless.img).not.toBe("");
		expect(faceless.flags[SYSTEM_ID]).not.toHaveProperty("portraitFrame");
	});

	it("readies a Person for the map without renaming them", () => {
		const person = hywel({ system: { hasStats: false, attributes: { hp: { value: 0, max: 0 } } }, prototypeToken: { actorLink: true } });
		expect(memberActorRefresh(person, { name: "Hywel (Crew)", hp: { max: 6 } }, 4)).toEqual({
			"system.hasStats": true, "system.attributes.hp.max": 6, "system.attributes.hp.value": 4,
		});
	});
});

describe("a member's NPC keeps their group's stats (p.469)", () => {
	const group = { armor: "1", armorSource: "thick hides", damage: "d8", damageRoll: "1d8" };

	it("gives a Person placed for the first time the group's armor and damage, not only HP", () => {
		const person = hywel({ system: { hasStats: false, attributes: { hp: { value: 0, max: 0 } } }, prototypeToken: { actorLink: true } });
		const stamp = `flags.${SYSTEM_ID}.groupMemberStats`;
		expect(memberActorRefresh(person, { name: "Hywel", hp: { max: 8 }, ...group }, 8)).toEqual({
			"system.hasStats": true, "system.attributes.hp.max": 8, "system.attributes.hp.value": 8,
			"system.attributes.armor.value": 1, "system.attributes.armor.source": "thick hides",
			"system.attributes.damage.value": "d8", "system.attributes.damage.rollFormula": "1d8",
			[`${stamp}.armor`]: 1, [`${stamp}.damage`]: "d8",
		});
	});

	it("keeps a Person's own armor and damage, and still follows the group's max HP", () => {
		const person = hywel({ system: { hasStats: true, attributes: { hp: { value: 6, max: 6 }, armor: { value: 2, source: "shield" }, damage: { value: "d6", rollFormula: "1d6+1" } } } });
		expect(memberStatsPlan(person, group, { hpMax: 8, value: 6 })).toEqual({ "system.attributes.hp.max": 8 });
	});

	// Live run 12-12: Glaw, placed at d6, stayed d6 after Veteran Crew's d8, the drag's own d6 read as the GM's.
	it("moves a Person's armor and damage on with the card while they still hold what the card gave them", () => {
		const stamp = `flags.${SYSTEM_ID}.groupMemberStats`;
		const person = hywel({
			system: { hasStats: true, attributes: { hp: { value: 6, max: 6 }, armor: { value: 3, source: "" }, damage: { value: "d6", rollFormula: "1d6" } } },
			flags: { [SYSTEM_ID]: { crewMember: { characterUuid: "Actor.rook", made: true }, groupMemberStats: { armor: 1, damage: "d6" } } },
		});
		// Damage is still the card's d6, so it follows to d8; armor 3 is not the 1 the card gave, so the GM's stays,
		// source and all (no "thick hides" on it).
		expect(memberStatsPlan(person, group, { hpMax: 8, value: 8 })).toEqual({
			"system.attributes.hp.max": 8, "system.attributes.hp.value": 8,
			"system.attributes.damage.value": "d8", "system.attributes.damage.rollFormula": "1d8",
			[`${stamp}.damage`]: "d8",
		});
	});

	it("brings a made NPC fully onto the card: Veteran Crew's max, a new die, armor taken off", () => {
		const npc = madeNpc({ follower: "crew-member", index: 0 }, { hp: 6, max: 6 });
		npc.system.attributes.armor = { value: 1, source: "thick hides" };
		npc.system.attributes.damage = { value: "d6", rollFormula: "1d6" };
		expect(memberStatsPlan(npc, { armor: "0", damage: "d8", damageRoll: "1d8" }, { hpMax: 8, value: 8 })).toEqual({
			"system.attributes.hp.max": 8, "system.attributes.hp.value": 8,
			"system.attributes.armor.value": 0, "system.attributes.armor.source": "",
			"system.attributes.damage.value": "d8", "system.attributes.damage.rollFormula": "1d8",
		});
		expect(memberStatsPlan(npc, { armor: "1", armorSource: "thick hides", damage: "d6", damageRoll: "1d6" }, { hpMax: 6, value: 6 })).toBeNull();
	});

	it("reads an armor clause as a follower NPC does, not as 0", () => {
		const ref = { follower: "custom-member", slug: "wb", index: 0, stamp: 0 };
		const payload = groupMemberDragPayload({ characterUuid: "Actor.rook", ref, name: "Member 1", hp: { value: 5, max: 5 }, group: { armor: "2 (0 vs. iron)", damage: "d6", damageRoll: "1d6" } });
		const data = memberActorData(payload, { characterUuid: "Actor.rook", ref });
		expect(data.system.attributes.armor.value).toBe(2);
		expect(data.system.attributes.damage).toEqual({ value: "d6", rollFormula: "1d6" });
	});

	it("writes placed members from the sheet's cards on a render, and leaves alone those not placed or not its own", async () => {
		const pc = rook();
		globalThis.fromUuidSync = vi.fn(() => null);
		const placed = { ...madeNpc({ follower: "crew-member", index: 1 }, { hp: 2, max: 6 }), isOwner: true, update: vi.fn() };
		const notPlaced = { ...madeNpc({ follower: "crew-member", index: 0 }, { uuid: "Actor.m2", hasStats: false }), isOwner: true, update: vi.fn() };
		const notMine = { ...madeNpc({ follower: "crew-member", index: 2 }, { uuid: "Actor.m3" }), isOwner: false, update: vi.fn() };
		const snapshots = [{ ftype: "crew", slug: "", follower: { isGroup: true, hp: { value: 8, max: 8 }, armor: "1", damage: "d6", damageRoll: "1d6" } }];
		const wrote = await syncGroupMemberActors(pc, snapshots, { actors: [placed, notPlaced, notMine] });
		expect(wrote).toBe(1);
		expect(placed.update).toHaveBeenCalledWith(expect.objectContaining({ "system.attributes.hp.max": 8, "system.attributes.armor.value": 1 }), expect.anything());
		expect(notPlaced.update).not.toHaveBeenCalled();
		expect(notMine.update).not.toHaveBeenCalled();
	});
});

describe("a member standing apart is fought as themselves (p.416)", () => {
	const scene = (...actorIds) => ({ tokens: actorIds.map(actorId => ({ actorId })) });

	it("finds the members of one group with a token of their own on the scene", () => {
		const pc = rook();
		const actors = {
			m1: madeNpc({ follower: "crew-member", index: 1 }, { uuid: "Actor.m1" }),
			m2: madeNpc({ follower: "custom-member", slug: "wb", index: 0 }, { uuid: "Actor.m2" }),
			hywel: hywel(),
		};
		const actorOf = token => actors[token.actorId] ?? null;
		expect([...membersApartOn(scene("m1", "m2", "hywel", "stranger"), pc, { ftype: "crew", slug: "" }, { actorOf })].sort()).toEqual(["anon:1", "named:0"]);
		expect([...membersApartOn(scene("m1", "m2"), pc, { ftype: "custom", slug: "wb" }, { actorOf })]).toEqual(["member:0"]);
		expect(membersApartOn(null, pc, { ftype: "crew" }, { actorOf }).size).toBe(0);
	});

	it("counts them apart on the card only on a scene where their group's token is too", () => {
		const pc = rook();
		const crewToken = { type: "npc", flags: { [SYSTEM_ID]: { followerOrigin: { characterUuid: "Actor.rook", ftype: "crew", slug: "" } } } };
		const actors = {
			crew: crewToken,
			m1: madeNpc({ follower: "crew-member", index: 1 }, { uuid: "Actor.m1" }),
			m2: madeNpc({ follower: "custom-member", slug: "wb", index: 0 }, { uuid: "Actor.m2" }),
		};
		const actorOf = token => actors[token.actorId] ?? null;
		const cardFor = actor => (actor === crewToken ? { character: pc, ftype: "crew", slug: "" } : null);
		const here = groupsApartHere(pc, { scene: scene("crew", "m1", "m2"), actorOf, cardFor });
		// The warband's token is not on this scene, so its member there is not "apart" from a fight it is not in.
		expect([...here.keys()]).toEqual(["crew:"]);
		expect([...here.get("crew:")]).toEqual(["anon:1"]);
		expect(apartSignature(here)).toBe("crew:=anon:1");
		expect(groupsApartHere(pc, { scene: scene("m1"), actorOf, cardFor }).size).toBe(0);
		expect(groupsApartHere(pc, { scene: null, actorOf, cardFor }).size).toBe(0);
	});

	it("takes them out of the group's standing and size", () => {
		const flags = rook().flags[SYSTEM_ID];
		const card = { ftype: "crew", slug: "" };
		const tally = groupFollowerStanding(flags, card);
		expect(withoutMembersApart(tally, flags, card, new Set(["named:0"]))).toEqual({ standing: tally.standing - 1, size: tally.size - 1 });
		expect(withoutMembersApart(tally, flags, card, new Set())).toBe(tally);
	});

	it("leaves them out of the fight's headcount for the group token", () => {
		const pc = rook();
		const combatant = { scene: { id: "s1" }, actor: { flags: { [SYSTEM_ID]: { followerOrigin: { characterUuid: "Actor.rook", ftype: "crew", slug: "" } } } } };
		const whole = followerRoster(combatant, { resolve: () => pc, apartOn: () => new Set() });
		const apart = followerRoster(combatant, { resolve: () => pc, apartOn: () => new Set(["anon:0"]) });
		expect(apart).toEqual({ standing: whole.standing - 1, size: whole.size - 1 });
	});

	it("never lands a lone blow on the group token on them", () => {
		const pc = rook();
		globalThis.fromUuidSync = vi.fn(uuid => (uuid === "Actor.rook" ? pc : null));
		const token = { type: "npc", uuid: "Actor.crew", system: { attributes: { hp: { value: 6, max: 6 } } },
			flags: { [SYSTEM_ID]: { followerOrigin: { characterUuid: "Actor.rook", ftype: "crew", slug: "" } } } };
		const resolve = uuid => (uuid === "Actor.rook" ? pc : null);
		const whole = rosterGroupFor(token, { resolve, scene: null, apartOn: () => new Set() });
		const apart = rosterGroupFor(token, { resolve, scene: null, apartOn: () => new Set(["named:0"]) });
		expect(whole?.members[0].key).toBe("named:0");
		expect(apart.members.map(m => m.key)).not.toContain("named:0");
		expect(apart.standing).toBe(whole.standing - 1);
	});

	it("keeps a group of two on its roster when one stands apart: the one left in the token takes the blows", () => {
		const pc = rook({ customFollowers: { duo: { name: "The Pair", isGroup: true, groupSize: 2, hpMax: 5, memberHp: [5, 4] } } });
		const token = { type: "npc", uuid: "Actor.duo", system: { attributes: { hp: { value: 5, max: 5 } } },
			flags: { [SYSTEM_ID]: { followerOrigin: { characterUuid: "Actor.rook", ftype: "custom", slug: "duo" } } } };
		const resolve = uuid => (uuid === "Actor.rook" ? pc : null);
		const one = rosterGroupFor(token, { resolve, scene: null, apartOn: () => new Set(["member:0"]) });
		expect(one).toMatchObject({ size: 1, standing: 1, members: [{ key: "member:1" }] });
		expect(rosterGroupFor(token, { resolve, scene: null, apartOn: () => new Set(["member:0", "member:1"]) })).toBe(null);
	});

	it("leaves them out of the group token's swarm die, as the card's Swarm row does", () => {
		const pc = rook();
		const token = { type: "npc", system: { attributes: { damage: { rollFormula: "d6" } } } };
		const card = { character: pc, ftype: "crew", slug: "" };
		const at = { engagement: () => null, targets: [] };
		const whole = followerSwarm(token, card, { ...at, apartOn: () => new Set() });
		const apart = followerSwarm(token, card, { ...at, apartOn: () => new Set(["anon:0"]) });
		expect(apart.standing).toBe(whole.standing - 1);
	});
});
