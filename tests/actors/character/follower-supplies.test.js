import { describe, expect, it } from "vitest";
import { SYSTEM_ID } from "../../../module/system-id.js";
import {
	followerSuppliesHeld, followerSuppliesLeaving, followerSupplySets, gearLineTicked, isSupplyLine, supplyLinePips, supplyLineUses,
} from "../../../module/actors/character/follower-supplies.js";
import { followerFoodOf, followersOwnSuppliesOf, partyOwnSupplyMouths } from "../../../module/camp/camp-store.js";
import { recoverFollowerPlan, recoverFoodEaters, recoverFoodLimit, recoverFoodOf } from "../../../module/actors/character/follower-rest.js";
import { gearAfterOutfit } from "../../../module/actors/character/follower-outfit.js";
import { followerResetData } from "../../../module/actors/character/homecoming-reset.js";
import { useUpChoices, useUpUpdate } from "../../../module/actors/character/follower-use-up.js";
import { FOLLOWERS_SUPPLIES_LABEL, CREW_SUPPLIES_LABEL } from "../../../module/actors/character/supply-cost.js";

/**
 * A FOLLOWER'S OWN SUPPLIES (follower-supplies.js). A follower carrying Supplies had only a tick on their gear
 * list: nothing counted its uses, and at camp they ate from their PC's pack while carrying food of their own. A
 * ticked supplies line now holds a ◇'s worth of uses (4+Prosperity), a ◇ per member on a custom group's (p.472),
 * kept on the line; the camp, the road and Recover spend them before any pack, shared both ways with the crew's
 * (camp-store.js#followerFoodOf).
 */

const supplies = (over = {}) => ({ label: "Supplies", checked: true, ...over });

describe("which gear lines are supplies, and what they hold", () => {
	it("knows the printed supplies rows by name, past a leading ◇ and any case", () => {
		expect(isSupplyLine("Supplies")).toBe(true);
		expect(isSupplyLine("more supplies")).toBe(true);
		expect(isSupplyLine("◇ Even more supplies")).toBe(true);
		expect(isSupplyLine("Supplies (Lowri)")).toBe(false);
		expect(isSupplyLine("Rope")).toBe(false);
	});

	it("reads an unset count as a full ◇, a number as what is left (capped), and an unticked line as nothing", () => {
		expect(supplyLineUses(supplies(), 5)).toBe(5);
		expect(supplyLineUses(supplies({ uses: 2 }), 5)).toBe(2);
		expect(supplyLineUses(supplies({ uses: 9 }), 5)).toBe(5);
		expect(supplyLineUses(supplies({ checked: false, uses: 3 }), 5)).toBe(0);
		expect(supplyLineUses({ label: "Rope", checked: true }, 5)).toBe(0);
		expect(followerSuppliesHeld([supplies({ uses: 2 }), { label: "More supplies", checked: true }, { label: "Rope", checked: true }], 5)).toBe(7);
	});

	it("draws a pip per use of a ◇ on a ticked supplies line only", () => {
		expect(supplyLinePips(supplies({ uses: 2 }), 4).map(set => set.map(p => p.filled))).toEqual([[true, true, false, false]]);
		expect(supplyLinePips(supplies({ checked: false }), 4)).toBeNull();
		expect(supplyLinePips({ label: "Rope", checked: true }, 4)).toBeNull();
	});
});

describe("a custom group's line, a ◇ per member (p.472)", () => {
	const flags = { customFollowers: {
		posse: { isGroup: true, size: 3, memberDead: [false, true, false] },
		andras: { name: "Andras" },
	} };

	it("counts a ◇ for each member not fallen, and one for anyone else", () => {
		expect(followerSupplySets(flags, "custom", "posse")).toBe(2);
		expect(followerSupplySets(flags, "custom", "andras")).toBe(1);
		expect(followerSupplySets(flags, "initiate", "enfys")).toBe(1);
	});

	it("holds, draws and spends that many ◇ as one count", () => {
		expect(supplyLineUses(supplies(), 4, 2)).toBe(8);
		expect(supplyLineUses(supplies({ uses: 11 }), 4, 2)).toBe(8);
		const pips = supplyLinePips(supplies({ uses: 5 }), 4, 2);
		expect(pips.map(set => set.filter(p => p.filled).length)).toEqual([4, 1]);
		expect(pips[1].map(p => p.index)).toEqual([4, 5, 6, 7]);
		expect(followerSuppliesLeaving([supplies()], 4, 3, 2)).toEqual([supplies({ uses: 3 })]);
	});
});

describe("spending them", () => {
	it("eats from the last supplies line first, so a full ◇ stays at the head", () => {
		const gear = [supplies(), { label: "Rope", checked: true }, { label: "More supplies", checked: true, uses: 3 }];
		const after = followerSuppliesLeaving(gear, 4, 5);
		expect(after.map(g => g.uses)).toEqual([4, undefined, 1]);
		expect(followerSuppliesHeld(after, 4)).toBe(5);
		expect(after[1]).toEqual({ label: "Rope", checked: true });
	});

	it("refills a supplies line ticked when empty, and keeps the count on an untick and a tick", () => {
		expect(gearLineTicked(supplies({ checked: false, uses: 0 }), true)).toEqual({ label: "Supplies", checked: true });
		expect(gearLineTicked(supplies({ checked: false, uses: 2 }), true)).toEqual({ label: "Supplies", checked: true, uses: 2 });
		expect(gearLineTicked(supplies({ uses: 2 }), false)).toEqual({ label: "Supplies", checked: false, uses: 2 });
	});
});

describe("the writers of a follower's gear list carry the count", () => {
	const items = [{ slug: "supplies", name: "Supplies" }, { slug: "rope", name: "Rope" }];

	it("Outfit keeps what a line still carried holds, and packs a line newly ticked full", () => {
		expect(gearAfterOutfit([supplies({ uses: 1 })], items, { supplies: true })).toEqual([supplies({ uses: 1 })]);
		expect(gearAfterOutfit([supplies({ checked: false, uses: 1 })], items, { supplies: true })).toEqual([supplies()]);
		expect(gearAfterOutfit([supplies({ uses: 1 })], items, { supplies: false })).toEqual([{ label: "Supplies", checked: false }]);
	});

	it("the homecoming reset puts the food down with the tick", () => {
		const flags = { customFollowers: { f1: { gear: [supplies({ uses: 1 }), { label: "Rope", checked: true }] } } };
		expect(followerResetData(flags, "custom", "f1")[`flags.${SYSTEM_ID}.customFollowers.f1.gear`])
			.toEqual([{ label: "Supplies", checked: false }, { label: "Rope", checked: false }]);
	});

	it("Use up their resources offers and takes a follower's own uses", () => {
		const card = { ftype: "custom", slug: "f1", ownSupplyPerSet: 4, ownSupplySets: 1, gear: [{ ...supplies({ uses: 3 }), index: 0, supplyPips: supplyLinePips(supplies({ uses: 3 }), 4) }] };
		expect(useUpChoices(card).find(c => c.key === "supplies")).toMatchObject({ left: 3 });
		const flags = { customFollowers: { f1: { gear: [supplies({ uses: 3 })] } } };
		const out = useUpUpdate(card, flags, { key: "supplies", count: 2 }, SYSTEM_ID);
		expect(out.update[`flags.${SYSTEM_ID}.customFollowers.f1.gear`]).toEqual([supplies({ uses: 1 })]);
		expect(out.what).toBe("2 uses of Supplies lost (1 left)");
	});

	it("Use up their resources offers a supplies line once, by the use, never again as a piece of gear", () => {
		const line = supplies({ uses: 3 });
		const card = { ftype: "custom", slug: "f1", ownSupplyPerSet: 4, ownSupplySets: 1, gear: [
			{ ...line, index: 0, supplyPips: supplyLinePips(line, 4) },
			{ label: "Rope", checked: true, index: 1 },
		] };
		const choices = useUpChoices(card);
		expect(choices.find(c => c.key === "supplies")).toMatchObject({ left: 3 });
		expect(choices.find(c => c.key === "gear").items).toEqual([{ ref: "detail:1", label: "Rope" }]);
	});

	it("Use up their resources counts a group's ◇ per member", () => {
		const line = supplies({ uses: 6 });
		const card = { ftype: "custom", slug: "posse", ownSupplyPerSet: 4, ownSupplySets: 2, gear: [{ ...line, index: 0, supplyPips: supplyLinePips(line, 4, 2) }] };
		expect(useUpChoices(card).find(c => c.key === "supplies")).toMatchObject({ left: 6 });
		const flags = { customFollowers: { posse: { isGroup: true, size: 2, gear: [line] } } };
		expect(useUpUpdate(card, flags, { key: "supplies", count: 5 }, SYSTEM_ID).update[`flags.${SYSTEM_ID}.customFollowers.posse.gear`])
			.toEqual([supplies({ uses: 1 })]);
	});
});

describe("at camp and on the road, beside the crew's", () => {
	/** A character whose flags are `flags`, read as the camp reads them. */
	const pc = flags => ({ id: "pc", name: "Rook", flags: { [SYSTEM_ID]: flags }, getFlag: () => undefined });

	it("pays a travelling follower's meal from their own line, and counts them among those fed first", () => {
		const actor = pc({ customFollowers: { f1: { name: "Andras", party: true, gear: [supplies({ uses: 2 })] } } });
		const own = followersOwnSuppliesOf(actor, 4);
		expect(own).toMatchObject({ held: 2, label: FOLLOWERS_SUPPLIES_LABEL, mouths: 1 });
		expect(partyOwnSupplyMouths(actor)).toBe(1);
		expect(own.leaving(1)).toEqual({ [`flags.${SYSTEM_ID}.customFollowers.f1.gear`]: [supplies({ uses: 1 })] });
	});

	it("takes no food from a follower who stays home or is fallen, and bills nobody when no one carries any", () => {
		const actor = pc({ customFollowers: {
			home: { party: false, gear: [supplies()] },
			fallen: { party: true, dead: true, gear: [supplies()] },
			empty: { party: true, gear: [supplies({ uses: 0 })] },
		} });
		expect(followersOwnSuppliesOf(actor, 4)).toMatchObject({ held: 0, label: CREW_SUPPLIES_LABEL, mouths: 0 });
		expect(partyOwnSupplyMouths(actor)).toBe(0);
	});

	it("takes no food from a Servant batch that broke free, as the roster no longer counts them (Book II p.561)", () => {
		const actor = pc({ customFollowers: { freed: { name: "The Freed", party: true, brokenFree: true, gear: [supplies()] } } });
		expect(followersOwnSuppliesOf(actor, 4)).toMatchObject({ held: 0, mouths: 0 });
	});

	it("lets a follower who feeds themselves carry food for the others without eating any", () => {
		const actor = pc({ customFollowers: {
			empty: { party: true, gear: [supplies({ uses: 0 })] },
			mule: { party: true, beastSlug: "mule-follower", gear: [supplies()] },
		} });
		const food = followersOwnSuppliesOf(actor, 4);
		expect(food).toMatchObject({ held: 4, label: FOLLOWERS_SUPPLIES_LABEL, mouths: 1 });
		expect(food.leaving(3)).toEqual({ [`flags.${SYSTEM_ID}.customFollowers.mule.gear`]: [supplies({ uses: 3 })] });
	});

	it("feeds each follower their own use first, then takes from whoever holds the most", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 2, supplies: [4, 4], party: true },
			customFollowers: { f1: { party: true, gear: [supplies({ uses: 3 })] } },
		});
		const own = followersOwnSuppliesOf(actor, 4);
		expect(own.held).toBe(11);
		// Three eaten: Andras's one, then two from the crew's last set.
		const update = own.leaving(8);
		expect(update[`flags.${SYSTEM_ID}.customFollowers.f1.gear`]).toEqual([supplies({ uses: 2 })]);
		expect(update[`flags.${SYSTEM_ID}.crew.supplies`]).toEqual([4, 2]);
	});

	it("shares both ways: the crew's surplus feeds a follower who brought nothing", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 2, supplies: [4, 4], party: true },
			customFollowers: { f1: { party: true, gear: [{ label: "Rope", checked: true }] } },
		});
		const food = followersOwnSuppliesOf(actor, 4);
		expect(food).toMatchObject({ held: 8, label: FOLLOWERS_SUPPLIES_LABEL, mouths: 3 });
		expect(food.leaving(5)).toEqual({ [`flags.${SYSTEM_ID}.crew.supplies`]: [4, 1] });
	});

	it("counts a custom group's mouths, and its line a ◇ per member", () => {
		const actor = pc({ customFollowers: { posse: { isGroup: true, size: 3, party: true, gear: [supplies({ uses: 5 })] } } });
		const food = followersOwnSuppliesOf(actor, 4);
		expect(food).toMatchObject({ held: 5, label: FOLLOWERS_SUPPLIES_LABEL, mouths: 3 });
		expect(food.leaving(2)).toEqual({ [`flags.${SYSTEM_ID}.customFollowers.posse.gear`]: [supplies({ uses: 2 })] });
	});

	it("takes a hungry follower's meal from whoever holds the most, not from the first on the sheet", () => {
		// The 12-12 run: Hob ate Enfys's last use while The Posse still held 8.
		const actor = pc({ customFollowers: {
			enfys: { name: "Enfys", party: true, order: 1, gear: [supplies({ uses: 2 })] },
			posse: { name: "The Posse", isGroup: true, size: 3, party: true, order: 2, gear: [supplies({ uses: 11 })] },
			hob: { name: "Hob", party: true, order: 3, gear: [] },
		} });
		const food = followersOwnSuppliesOf(actor, 4);
		expect(food).toMatchObject({ held: 13, mouths: 5 });
		// Five eaten: Enfys her one, the Posse their three, and Hob's from the Posse's eight, not Enfys's last.
		expect(food.leaving(8)).toEqual({
			[`flags.${SYSTEM_ID}.customFollowers.enfys.gear`]: [supplies({ uses: 1 })],
			[`flags.${SYSTEM_ID}.customFollowers.posse.gear`]: [supplies({ uses: 7 })],
		});
		expect(food.eaten(8)).toEqual([{ key: "custom:enfys", name: "Enfys", n: 1 }, { key: "custom:posse", name: "The Posse", n: 4 }]);
	});

	it("levels shared meals a use at a time, ties going to the crew", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 1, supplies: [4], party: true },
			customFollowers: { mule: { name: "Mule", party: true, beastSlug: "mule-follower", gear: [supplies({ uses: 4 })] } },
		});
		const food = followerFoodOf(actor, 4);
		// The crew's one eats its own (3 left beside the mule's 4); then 3 more: the mule, then the tie to the crew, then the mule.
		expect(food.eaten(4, { "crew:": 1 })).toEqual([{ key: "custom:mule", name: "Mule", n: 2 }, { key: "crew:", name: "The Wolves", n: 2 }]);
	});

	it("eats everyone's own across a trip of several days, not one meal of it", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 3, supplies: [4, 4, 4], party: true },
			customFollowers: { enfys: { name: "Enfys", party: true, gear: [supplies({ uses: 4 })] } },
		});
		const food = followersOwnSuppliesOf(actor, 4);
		expect(food).toMatchObject({ held: 16, mouths: 4 });
		// Three days of four mouths: Enfys eats her three, the crew its nine.
		expect(food.eaten(4)).toEqual([{ key: "custom:enfys", name: "Enfys", n: 3 }, { key: "crew:", name: "The Wolves", n: 9 }]);
		expect(food.leaving(4)[`flags.${SYSTEM_ID}.customFollowers.enfys.gear`]).toEqual([supplies({ uses: 1 })]);
	});

	it("takes no food from an initiate the background no longer gives, or a follower marked dead on their card", () => {
		const initiates = { enfys: { gear: [supplies()] }, olwin: { dead: true, gear: [supplies()] } };
		const vessel = pc({ background: { selected: "vessel", choices: { enfys: true, olwin: true } }, initiateDetails: initiates });
		expect(followerFoodOf(vessel, 4, { party: false }).sources).toEqual([]);
		const initiate = pc({ background: { selected: "initiate", choices: { enfys: true, olwin: true } }, initiateDetails: initiates });
		expect(followerFoodOf(initiate, 4, { party: false }).sources.map(s => s.key)).toEqual(["initiate:enfys"]);
		// A companion's card with no type or move behind it is no companion (follower-roster.js#companionBase).
		const stray = pc({ animalCompanion: { details: { gear: [supplies()] } } });
		expect(followerFoodOf(stray, 4, { party: false }).sources).toEqual([]);
	});

	it("bills no crew for a stray crew record with no crew", () => {
		const actor = pc({ crew: { supplies: [] }, customFollowers: { f1: { party: true, gear: [supplies({ uses: 2 })] } } });
		expect(followerFoodOf(actor, 4)).toMatchObject({ held: 2, mouths: 1 });
		expect(followerFoodOf(actor, 4).sources.map(s => s.key)).toEqual(["custom:f1"]);
	});

	it("leaves out a crew that stays home, food and mouths alike", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 2, supplies: [4, 4], party: false },
			customFollowers: { f1: { party: true, gear: [supplies({ uses: 1 })] } },
		});
		expect(followersOwnSuppliesOf(actor, 4)).toMatchObject({ held: 1, mouths: 1 });
	});
});

describe("when they Recover", () => {
	const pc = flags => ({ id: "pc", name: "Rook", flags: { [SYSTEM_ID]: flags }, getFlag: () => undefined });
	const body = (id, extra = {}) => ({ id, name: id, from: 1, max: 6, row: { follower: "custom", slug: id.split(":")[1] }, ...extra });

	it("pays a follower's Recover from their own line first, wherever the party is", () => {
		const actor = pc({ customFollowers: {
			andras: { party: false, gear: [supplies({ uses: 2 })] },
			bryn: { party: true, gear: [] },
		} });
		const hurt = [body("custom:andras"), body("custom:bryn")];
		const plan = recoverFollowerPlan(actor, hurt, { foodHeld: (a, healing) => recoverFoodOf(a, healing, 4).held });
		expect(plan).toMatchObject({ foodHeld: 2, foodPays: 2 });
		const food = recoverFoodOf(actor, plan.healing, 4);
		// Andras eats his own, and his second use feeds Bryn.
		expect(food.leaving(0, recoverFoodEaters(plan.healing))).toEqual({ [`flags.${SYSTEM_ID}.customFollowers.andras.gear`]: [supplies({ uses: 0 })] });
	});

	it("eats nothing carried by a follower who stayed home and is not being healed", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 1, supplies: [4], party: false },
			customFollowers: { andras: { party: true, gear: [] } },
		});
		const hurt = [body("custom:andras")];
		const plan = recoverFollowerPlan(actor, hurt, { foodHeld: (a, healing) => recoverFoodOf(a, healing, 4).held });
		expect(plan).toMatchObject({ foodHeld: 0, foodPays: 0 });
		// Healing one of the crew, though, opens the crew's own grid.
		const member = { id: "crew::anon:0", name: "Wolf", from: 1, max: 6, row: { follower: "crew", slug: "" }, card: { ftype: "crew", slug: "" } };
		expect(recoverFoodOf(actor, [member], 4).held).toBe(4);
	});

	it("keeps food left at home apart from the party's, so a window can count it by who is ticked", () => {
		const actor = pc({ customFollowers: {
			andras: { name: "Andras", party: false, gear: [supplies({ uses: 2 })] },
			bryn: { party: false, gear: [] },
			cole: { party: true, gear: [supplies({ uses: 1 })] },
		} });
		const hurt = [body("custom:andras"), body("custom:bryn"), body("custom:cole")];
		expect(recoverFoodLimit(actor, hurt, 4)).toEqual({ party: 1, home: [{ key: "custom:andras", name: "Andras", held: 2 }] });
		// The press agrees: Bryn alone has only Cole's use to eat.
		expect(recoverFoodOf(actor, [hurt[1]], 4).held).toBe(1);
	});

	it("files a group's member under their group's card", () => {
		expect(recoverFoodEaters([
			{ id: "crew::anon:0", card: { ftype: "crew", slug: "" } },
			{ id: "crew::anon:1", card: { ftype: "crew", slug: "" } },
			{ id: "custom:posse:member:0", card: { ftype: "custom", slug: "posse" } },
			{ id: "initiate:enfys" },
		])).toEqual({ "crew:": 2, "custom:posse": 1, "initiate:enfys": 1 });
	});

	it("eats a follower's own food before another's", () => {
		const actor = pc({
			crew: { name: "The Wolves", size: 1, supplies: [4] },
			customFollowers: { andras: { gear: [supplies({ uses: 1 })] } },
		});
		const food = followerFoodOf(actor, 4, { party: false });
		expect(food.held).toBe(5);
		expect(food.leaving(4, { "custom:andras": 1 })).toEqual({ [`flags.${SYSTEM_ID}.customFollowers.andras.gear`]: [supplies({ uses: 0 })] });
		expect(food.leaving(4, { "crew:": 1 })).toEqual({ [`flags.${SYSTEM_ID}.crew.supplies`]: [3] });
	});
});
