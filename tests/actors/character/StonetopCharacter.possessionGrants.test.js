import { describe, it, expect, vi } from "vitest";
import { TestCharacterBuilder } from "../../fakes/TestCharacterBuilder.js";
import { FakeActorBuilder } from "../../fakes/FakeActorBuilder.js";
import { FakeInventoryRepository } from "../../fakes/FakeInventoryRepository.js";
import { OutfitItemBuilder } from "../../../module/model/OutfitItem.js";
import { repairAllPossessionGrants } from "../../../module/migration/possession-grant-repair.js";

// A playbook whose Apiary bundles two small + one ◇ regular item, plus a Mastiffs
// possession with no grantsItems (a follower — nothing to materialize).
const PLAYBOOK = {
	slug: "the-blessed",
	name: "The Blessed",
	specialPossessions: {
		options: [
			{
				slug: "apiary",
				label: "Apiary",
				description: "beeswax, honey, ◇ bee smokers, etc.",
				grantsItems: [
					{ name: "Beeswax", column: "small" },
					{ name: "Honey", column: "small" },
					{ name: "Bee smokers", column: "regular", weight: 1 },
				],
			},
			{
				slug: "distillery",
				label: "Distillery",
				description: "skins of fine whisky (○○ uses, grants advantage to Persuade), copper tubes, malt, ◇ firkins, stills, barrels, etc.",
				grantsItems: [
					{
						name: "Skins of fine whisky",
						sourceKey: "Fine whisky (advantage to Persuade)",
						// Deliberately keeps the sourceKey duplicated in aliases — this is the
						// pathological shape that tripped the cross-possession collision guard.
						// Retained so the grantNames de-dupe keeps being exercised by a test.
						aliases: ["Fine whisky (advantage to Persuade)", "Fine whisky"],
						column: "small",
						resource: { max: 2, title: null, labels: [] },
						resourceSuffix: "uses, grants advantage to Persuade",
						legacyUsesFromPossession: true,
					},
					{ name: "Firkins", column: "regular", weight: 1 },
					// Kept at the still-house, not carried (the user's ruling, 2026-10-18).
					{ name: "Stills", column: "small", note: "immobile" },
				],
			},
			{ slug: "mastiffs", label: "Mastiffs" },
			// Grants firkins too — the book's own collision, and what makes "which possession does
			// this untagged firkin belong to?" unanswerable while both are held.
			{
				slug: "carpenters-tools",
				label: "Carpenter's tools",
				grantsItems: [{ name: "Firkins", column: "regular", weight: 1 }, { name: "Nails", column: "small" }],
			},
		],
	},
};

function grantedItem(overrides = {}) {
	const system = {
		moveType: "inventory-custom",
		inventoryColumn: overrides.inventoryColumn ?? "small",
		sourceKey: overrides.sourceKey ?? overrides.name ?? "Beeswax",
	};
	if (!overrides.untagged) system.sourcePossession = overrides.sourcePossession ?? "apiary";
	if (overrides.resource) system.resource = overrides.resource;
	if (overrides.note !== undefined) system.note = overrides.note;
	return {
		_id: overrides._id ?? "id-1",
		type: "move",
		name: overrides.name ?? "Beeswax",
		system,
	};
}

function makeCharacter(items = []) {
	const actor = new FakeActorBuilder()
		.withPlaybook("the-blessed", "The Blessed")
		.withItems(items)
		.build();
	const character = new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
	return { actor, character };
}

describe("StonetopCharacter — special possession item grants", () => {
	it("selecting a bundling possession creates its items in the right columns, tagged to the source", async () => {
		const { actor, character } = makeCharacter();
		await character.selectPossession("apiary");

		expect(actor.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
		const [docType, payload] = actor.createEmbeddedDocuments.mock.calls[0];
		expect(docType).toBe("Item");
		expect(payload.map(p => p.name)).toEqual(["Beeswax", "Honey", "Bee smokers"]);

		const smoker = payload.find(p => p.name === "Bee smokers");
		expect(smoker.system.inventoryColumn).toBe("regular");
		expect(smoker.system.weight).toBe(1);
		expect(smoker.system.sourcePossession).toBe("apiary");
		expect(smoker.system.sourceLabel).toBe("Apiary");

		const honey = payload.find(p => p.name === "Honey");
		expect(honey.system.inventoryColumn).toBe("small");
		expect(honey.system).not.toHaveProperty("weight");
	});

	it("does not recreate items the actor already has (idempotent re-select / re-onboard)", async () => {
		const { actor, character } = makeCharacter([
			grantedItem({ _id: "a", name: "Beeswax" }),
			grantedItem({ _id: "b", name: "Honey" }),
		]);
		await character.selectPossession("apiary");

		const [, payload] = actor.createEmbeddedDocuments.mock.calls[0];
		expect(payload.map(p => p.name)).toEqual(["Bee smokers"]);
	});

	it("uses a stable source key and carries resource data for renamed grant labels", async () => {
		const { actor, character } = makeCharacter();
		await character.selectPossession("distillery");

		const [, payload] = actor.createEmbeddedDocuments.mock.calls[0];
		const whisky = payload.find(p => p.system.sourceKey === "Fine whisky (advantage to Persuade)");
		expect(whisky.name).toBe("Skins of fine whisky");
		expect(whisky.system.resource).toEqual({ max: 2, title: null, labels: [] });
	});

	it("creates nothing for a possession with no grantsItems", async () => {
		const { actor, character } = makeCharacter();
		await character.selectPossession("mastiffs");
		expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("deselecting removes exactly the items it granted, leaving others alone", async () => {
		const { actor, character } = makeCharacter([
			grantedItem({ _id: "a", name: "Beeswax", sourcePossession: "apiary" }),
			grantedItem({ _id: "b", name: "Bee smokers", sourcePossession: "apiary", inventoryColumn: "regular" }),
			grantedItem({ _id: "c", name: "Parchment", sourcePossession: "scribes-tools" }),
			{ _id: "d", type: "move", name: "A write-in", system: { moveType: "inventory-custom", inventoryColumn: "small" } },
		]);
		await character.deselectPossession("apiary");

		expect(actor.deleteEmbeddedDocuments).toHaveBeenCalledTimes(1);
		const [docType, ids] = actor.deleteEmbeddedDocuments.mock.calls[0];
		expect(docType).toBe("Item");
		expect(ids.sort()).toEqual(["a", "b"]);
	});

	// Every world older than the day MoveModel declared `sourcePossession` carries its granted
	// gear untagged — the field was stripped on the way into the document — so a tag-only
	// match would tear down nothing and strand the gear on the sheet for good.
	it("deselecting also removes untagged legacy gear the possession's grants name", async () => {
		const { actor, character } = makeCharacter([
			grantedItem({ _id: "a", name: "Beeswax", untagged: true }),
			grantedItem({ _id: "b", name: "Bee smokers", untagged: true, inventoryColumn: "regular" }),
			{ _id: "d", type: "move", name: "A write-in", system: { moveType: "inventory-custom", inventoryColumn: "small" } },
		]);
		await character.deselectPossession("apiary");

		const [, ids] = actor.deleteEmbeddedDocuments.mock.calls[0];
		expect(ids.sort()).toEqual(["a", "b"]);
	});

	// The gear the possession names is claimed by COLUMN + name, not by name alone. A player's
	// hand-written small "Bee smokers" is not the Apiary's ◇ regular one — and a name-only match
	// deleted it out from under them the moment the Apiary was unticked. The grant names in the
	// book make this ordinary rather than exotic: Nails, Wire, Ink, Herbs, Seeds, Barrels.
	it("leaves a hand-written item alone when it sits in the other column", async () => {
		const { actor, character } = makeCharacter([
			// Same name as the Apiary's ◇ regular grant, written by hand into Small Items.
			{ _id: "mine", type: "move", name: "Bee smokers", system: { moveType: "inventory-custom", inventoryColumn: "small" } },
			grantedItem({ _id: "a", name: "Beeswax", untagged: true }),
		]);
		await character.deselectPossession("apiary");

		const [, ids] = actor.deleteEmbeddedDocuments.mock.calls[0];
		expect(ids).toEqual(["a"]);
		expect(ids).not.toContain("mine");
	});

	// Two HELD possessions granting the same name make an untagged item ambiguous, so neither
	// claims it: guessing a parent is how an item ends up rendered under one possession and
	// deleted by the other. Carpenter's tools and the Distillery both grant firkins.
	it("leaves untagged gear alone when two held possessions both grant that name", async () => {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems([
				{ _id: "firkins", type: "move", name: "Firkins", system: { moveType: "inventory-custom", inventoryColumn: "regular" } },
			])
			.withFlag("possessions.selected", ["carpenters-tools", "distillery"])
			.build();
		const character = new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
		await character.deselectPossession("distillery");

		const deleted = actor.deleteEmbeddedDocuments.mock.calls.flatMap(([, ids]) => ids);
		expect(deleted).not.toContain("firkins");
	});

	// The other side of the same coin: once the rival is gone the name is unambiguous again, so
	// the survivor DOES tear its own legacy gear down. Adopting on the way in and disowning on the
	// way out have to be the same rule, or a sheet fills up with orphans.
	it("claims that same gear once it is the only holder granting the name", async () => {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems([
				{ _id: "firkins", type: "move", name: "Firkins", system: { moveType: "inventory-custom", inventoryColumn: "regular" } },
			])
			.withFlag("possessions.selected", ["distillery"])
			.build();
		const character = new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
		await character.deselectPossession("distillery");

		const deleted = actor.deleteEmbeddedDocuments.mock.calls.flatMap(([, ids]) => ids);
		expect(deleted).toContain("firkins");
	});

	it("deselecting a possession that granted nothing deletes nothing", async () => {
		const { actor, character } = makeCharacter([
			{ _id: "d", type: "move", name: "A write-in", system: { moveType: "inventory-custom", inventoryColumn: "small" } },
		]);
		await character.deselectPossession("apiary");
		expect(actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("marks a bundling possession applied on select so its gear isn't recreated later", async () => {
		const { actor, character } = makeCharacter();
		await character.selectPossession("apiary");
		expect(actor.setFlag).toHaveBeenCalledWith(
			"stonetop-pwd", "possessionGrantsApplied", { apiary: true },
		);
	});
});

// The ready-time back-fill for characters whose grant-bearing possessions were
// selected before bundled-gear grants existed.
describe("StonetopCharacter — ensurePossessionGrants back-fill", () => {
	function makeSelected(selectedSlugs, { applied, items = [] } = {}) {
		const builder = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems(items)
			.withFlag("possessions.selected", selectedSlugs);
		if (applied) builder.withFlag("possessionGrantsApplied", applied);
		const actor = builder.build();
		const character = new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
		return { actor, character };
	}

	it("materializes gear for a selected possession that was never granted", async () => {
		const { actor, character } = makeSelected(["apiary"]);
		await character.ensurePossessionGrants();

		expect(actor.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
		const [, payload] = actor.createEmbeddedDocuments.mock.calls[0];
		expect(payload.map(p => p.name)).toEqual(["Beeswax", "Honey", "Bee smokers"]);
		expect(actor.setFlag).toHaveBeenCalledWith(
			"stonetop-pwd", "possessionGrantsApplied", { apiary: true },
		);
	});

	it("does nothing for a possession already marked applied (respects deletions)", async () => {
		const { actor, character } = makeSelected(["apiary"], { applied: { apiary: true } });
		await character.ensurePossessionGrants();
		expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("only marks — creates nothing — when the gear is already present", async () => {
		const { actor, character } = makeSelected(["apiary"], {
			items: [
				grantedItem({ _id: "a", name: "Beeswax" }),
				grantedItem({ _id: "b", name: "Honey" }),
				grantedItem({ _id: "c", name: "Bee smokers", inventoryColumn: "regular" }),
			],
		});
		await character.ensurePossessionGrants();
		expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
		expect(actor.setFlag).toHaveBeenCalledWith(
			"stonetop-pwd", "possessionGrantsApplied", { apiary: true },
		);
	});

	it("marks — but creates nothing for — selected possessions that grant no items", async () => {
		// A grant-less selected possession still gets recorded, so the pre-playbook bail can
		// short-circuit next load instead of re-resolving the playbook every world load.
		const { actor, character } = makeSelected(["mastiffs"]);
		await character.ensurePossessionGrants();
		expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
		expect(actor.setFlag).toHaveBeenCalledWith(
			"stonetop-pwd", "possessionGrantsApplied", { mastiffs: true },
		);
	});

	// A PRESELECTED possession is held without ever being selected (only onboarding selects it),
	// so a Judge dropped on a blank sheet with onboarding closed had Scribe's tools ticked and
	// locked and no Parchment, Ink or Notebook.
	describe("preselected possessions", () => {
		const JUDGE = {
			slug: "the-judge",
			name: "The Judge",
			specialPossessions: {
				preselected: ["scribes-tools"],
				options: [
					{
						slug: "scribes-tools",
						label: "Scribe's tools",
						grantsItems: [
							{ name: "Parchment", column: "small" },
							{ name: "Notebook", column: "small" },
						],
					},
					{ slug: "apiary", label: "Apiary", grantsItems: [{ name: "Beeswax", column: "small" }] },
				],
			},
		};
		function makeJudge({ flags = {}, items = [] } = {}) {
			let builder = new FakeActorBuilder().withPlaybook("the-judge", "The Judge").withItems(items);
			for (const [k, v] of Object.entries(flags)) builder = builder.withFlag(k, v);
			const actor = builder.build();
			const character = new TestCharacterBuilder(actor).addPlaybook(JUDGE).build();
			return { actor, character };
		}
		const created = actor => actor.createEmbeddedDocuments.mock.calls.flatMap(([, docs]) => docs.map(d => d.name));

		it("gives a character with only the playbook set its preselected gear", async () => {
			const { actor, character } = makeJudge();
			await character.ensurePossessionGrants();
			expect(created(actor)).toEqual(["Parchment", "Notebook"]);
			expect(created(actor)).not.toContain("Beeswax");
			expect(actor.getFlag("stonetop-pwd", "possessionGrantsApplied")).toEqual({ "scribes-tools": true });
		});

		it("does not resurrect preselected gear the player deleted", async () => {
			const { actor, character } = makeJudge({ items: [grantedItem({ _id: "p", name: "Parchment", sourcePossession: "scribes-tools" })] });
			await character.ensurePossessionGrants();
			// The Notebook is deleted by hand after the first run; the second run must leave it gone.
			actor.createEmbeddedDocuments.mockClear();
			await character.ensurePossessionGrants();
			expect(actor.createEmbeddedDocuments).not.toHaveBeenCalled();
		});

		it("does not resolve the playbook in the steady state", async () => {
			const { character } = makeJudge();
			await character.ensurePossessionGrants();
			const spy = vi.spyOn(character, "playbook");
			await character.ensurePossessionGrants();
			expect(spy).not.toHaveBeenCalled();
		});

		it("walks them again after a change of playbook, which clears the marker", async () => {
			const { actor, character } = makeJudge({
				flags: { possessionGrantsApplied: {}, possessionGrantsPreselected: "the-fox" },
			});
			await character.ensurePossessionGrants();
			expect(created(actor)).toEqual(["Parchment", "Notebook"]);
			expect(actor.getFlag("stonetop-pwd", "possessionGrantsPreselected")).toBe("the-judge");
		});
	});
});

// Granted gear renders inside its possession's card (grouped ◇ then small), not the
// Items / Small Items columns — but still feeds the load / small-item accounting.
describe("StonetopCharacter — possession gear renders in the card, not the columns", () => {
	function buildWithApiary({ checked = {} } = {}) {
		const items = [
			grantedItem({ _id: "beeswax", name: "Beeswax", inventoryColumn: "small" }),
			grantedItem({ _id: "honey",   name: "Honey",   inventoryColumn: "small" }),
			grantedItem({ _id: "smoker",  name: "Bee smokers", inventoryColumn: "regular" }),
		];
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems(items)
			.withFlag("possessions.selected", ["apiary"])
			.withFlag("inventory.checked", checked)
			.build();
		return new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
	}

	it("groups granted gear on the possession (◇ regular first, then small) and keeps it out of the columns", async () => {
		const snap = await buildWithApiary().buildSnapshot();
		const apiary = snap.inventory.possessions.items.find(p => p.slug === "apiary");
		expect(apiary.description).toBe("");
		expect(apiary.grantedRegular.map(i => i.name)).toEqual(["Bee smokers"]);
		expect(apiary.grantedSmall.map(i => i.name)).toEqual(["Beeswax", "Honey"]);
		// Not duplicated into the shared Items / Small Items columns.
		expect(snap.inventory.outfit.regularItems.some(i => i.name === "Bee smokers")).toBe(false);
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "Beeswax")).toBe(false);
	});

	it("pulls older untagged grant-matching write-ins into their active possession card", async () => {
		const items = [
			grantedItem({ _id: "beeswax", name: "Beeswax", inventoryColumn: "small", untagged: true }),
			grantedItem({ _id: "smoker", name: "Bee smokers", inventoryColumn: "regular", untagged: true }),
			grantedItem({ _id: "chalk", name: "Chalk", inventoryColumn: "small", untagged: true }),
		];
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems(items)
			.withFlag("possessions.selected", ["apiary"])
			.build();
		const snap = await new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		const apiary = snap.inventory.possessions.items.find(p => p.slug === "apiary");

		expect(apiary.grantedRegular.map(i => i.name)).toEqual(["Bee smokers"]);
		expect(apiary.grantedSmall.map(i => i.name)).toEqual(["Beeswax"]);
		expect(snap.inventory.outfit.regularItems.some(i => i.name === "Bee smokers")).toBe(false);
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "Beeswax")).toBe(false);
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "Chalk")).toBe(true);
	});

	it("renders Distillery uses on the whisky grant, not the possession header", async () => {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems([
				grantedItem({
					_id: "whisky",
					name: "Fine whisky",
					untagged: true,
				}),
			])
			.withFlag("possessions.selected", ["distillery"])
			.withFlag("possessions.uses", { distillery: 1 })
			.build();
		const snap = await new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		const distillery = snap.inventory.possessions.items.find(p => p.slug === "distillery");
		const whisky = distillery.grantedSmall.find(i => i.slug === "whisky");

		expect(distillery.resource).toBeNull();
		expect(distillery.usesLabel).toBeNull();
		// Reads "Skins of fine whisky (○○ uses, grants advantage to Persuade)" on the card:
		// name, then the ○ track, then the suffix — matching the book's phrasing.
		expect(whisky.name).toBe("Skins of fine whisky");
		expect(whisky.resourceSuffix).toBe("uses, grants advantage to Persuade");
		expect(whisky.resource.max).toBe(2);
		expect(whisky.resource.current).toBe(1);
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "Fine whisky")).toBe(false);
	});

	it("adopts an untagged legacy item named with the grant's full sourceKey (redundant alias)", async () => {
		// The Distillery whisky grant lists its sourceKey verbatim in `aliases` too, so the
		// name "Fine whisky (advantage to Persuade)" appears twice in grantNames. It must not
		// read as a cross-possession collision and get dropped into the Small Items column.
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems([
				grantedItem({
					_id: "whisky",
					name: "Fine whisky (advantage to Persuade)",
					untagged: true,
				}),
			])
			.withFlag("possessions.selected", ["distillery"])
			.withFlag("possessions.uses", { distillery: 2 })
			.build();
		const snap = await new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		const distillery = snap.inventory.possessions.items.find(p => p.slug === "distillery");
		const whisky = distillery.grantedSmall.find(i => i.slug === "whisky");

		expect(whisky).toBeDefined();
		expect(whisky.name).toBe("Skins of fine whisky");
		expect(whisky.resourceSuffix).toBe("uses, grants advantage to Persuade");
		expect(whisky.resource.max).toBe(2);
		expect(whisky.resource.current).toBe(2);
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "Fine whisky (advantage to Persuade)")).toBe(false);
	});

	// The Distillery's stills are the still-house's (the user's ruling, 2026-10-18): drawn on the card
	// with their `immobile` note and no mark, never eating the small allowance, and not in the Outfit.
	it("draws gear kept at home unmarked with its note, outside the small allowance and the Outfit", async () => {
		const build = checked => {
			const actor = new FakeActorBuilder()
				.withPlaybook("the-blessed", "The Blessed")
				.withItems([
					grantedItem({ _id: "stills", name: "Stills", sourcePossession: "distillery", note: "<em>immobile</em>" }),
					grantedItem({ _id: "malt", name: "Malt", sourcePossession: "distillery" }),
				])
				.withFlag("possessions.selected", ["distillery"])
				.withFlag("inventory.checked", checked)
				.build();
			return new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		};
		const bare = await build({});
		// A mark stored before the ruling counts for nothing now.
		const snap = await build({ stills: true });
		const distillery = snap.inventory.possessions.items.find(p => p.slug === "distillery");
		const stills = distillery.grantedSmall.find(i => i.slug === "stills");
		expect(stills).toMatchObject({ stashed: true, checked: false, note: "<em>immobile</em>" });
		expect(distillery.grantedSmall.find(i => i.slug === "malt")).toMatchObject({ stashed: false, note: null });
		expect(snap.inventory.outfit.smallPoolCap).toBe(bare.inventory.outfit.smallPoolCap);
		// The malt, carried, still does.
		expect((await build({ malt: true })).inventory.outfit.smallPoolCap).toBe(bare.inventory.outfit.smallPoolCap - 1);
		expect(snap.inventory.outfit.possessionSmall.map(r => r.slug)).toEqual(["malt"]);
	});

	// A homebrew possession can keep ◇ gear at home; what it is worth worn must not count off an old mark.
	it("counts nothing from ◇ gear kept at home, one marked before included", async () => {
		const build = async note => {
			const suit = grantedItem({ _id: "suit", name: "Firkins", sourcePossession: "distillery", inventoryColumn: "regular", note });
			suit.system.armor = { base: 2 };
			const actor = new FakeActorBuilder()
				.withPlaybook("the-blessed", "The Blessed")
				.withItems([suit])
				.withFlag("possessions.selected", ["distillery"])
				.withFlag("inventory.checked", { suit: true })
				.build();
			const snap = await new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
			return [snap.vitals.armor, snap.inventory.possessions.items.find(p => p.slug === "distillery").grantedRegular[0].checked];
		};
		expect(await build("")).toEqual([2, true]);
		expect(await build("<em>immobile</em>")).toEqual([0, false]);
	});

	it("makes the stills with their note when the Distillery is taken, and adds it to stills made before", async () => {
		const fresh = makeCharacter();
		await fresh.character.selectPossession("distillery");
		const [, payload] = fresh.actor.createEmbeddedDocuments.mock.calls[0];
		expect(payload.find(p => p.name === "Stills").system.note).toBe("<em>immobile</em>");

		const old = makeCharacter([grantedItem({ _id: "stills", name: "Stills", sourcePossession: "distillery" })]);
		expect(await old.character.repairPossessionGrants()).toBe(1);
		expect(old.actor.items[0].system.note).toBe("<em>immobile</em>");
		expect(await old.character.repairPossessionGrants()).toBe(0);
	});

	it("a checked ◇ gear item in the card still counts toward load", async () => {
		const bare    = await buildWithApiary().buildSnapshot();
		const carried = await buildWithApiary({ checked: { smoker: true } }).buildSnapshot();
		expect(carried.inventory.outfit.load.totalMarks).toBe(bare.inventory.outfit.load.totalMarks + 1);
	});

	// The write-in and possession buckets have to be a PARTITION of the character's custom
	// items. Written as two independent predicates they left a gap: gear tagged to a
	// possession that isn't drawing a card satisfied neither, so it rendered in no section at
	// all — still on the actor, still costing nothing, simply invisible.
	describe("gear with no possession card to live in falls back to the columns", () => {
		function buildTagged(sourcePossession, selected = []) {
			const actor = new FakeActorBuilder()
				.withPlaybook("the-blessed", "The Blessed")
				.withItems([grantedItem({ _id: "beeswax", name: "Beeswax", sourcePossession, inventoryColumn: "small" })])
				.withFlag("possessions.selected", selected)
				.build();
			return new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		}

		it("when the possession has since been deselected", async () => {
			const snap = await buildTagged("apiary", []);
			expect(snap.inventory.possessions.items.find(p => p.slug === "apiary").grantedSmall).toEqual([]);
			expect(snap.inventory.outfit.smallItems.some(i => i.name === "Beeswax")).toBe(true);
		});

		// A slug left behind by a playbook change: still "selected", but this playbook has no
		// such option, so _buildPossessionsSnapshot never walks it and never drains its bucket.
		it("when the slug isn't a possession this playbook has at all", async () => {
			const snap = await buildTagged("scribes-tools", ["scribes-tools"]);
			expect(snap.inventory.outfit.smallItems.some(i => i.name === "Beeswax")).toBe(true);
		});

		// Belt and braces on the other side: an ACTIVE possession still claims its own gear,
		// so the fallback can't be swallowing everything.
		it("but an active possession still keeps its gear on its card", async () => {
			const snap = await buildTagged("apiary", ["apiary"]);
			expect(snap.inventory.possessions.items.find(p => p.slug === "apiary").grantedSmall.map(i => i.name))
				.toEqual(["Beeswax"]);
			expect(snap.inventory.outfit.smallItems.some(i => i.name === "Beeswax")).toBe(false);
		});
	});

	it("plain write-ins (no source possession) still render in the columns", async () => {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withItems([
				{ _id: "w1", type: "move", name: "A write-in", system: { moveType: "inventory-custom", inventoryColumn: "small" } },
			])
			.build();
		const snap = await new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build().buildSnapshot();
		expect(snap.inventory.outfit.smallItems.some(i => i.name === "A write-in")).toBe(true);
	});
});

// ── Outfit: "You can select ... Any of your special possessions" ─────────────────
// The sheet's load counts possession gear (grantsItems bundles and chosen gear), but the Outfit
// window used to list only the columns, treasures and arcana. So a Fox with the Burglar's kit
// marked saw 0 load in Outfit and landed heavy on the sheet, and the kit could be neither marked
// nor unmarked there: its old marks survived every Outfit, because both stores merge.
describe("StonetopCharacter: Outfit lists and writes special-possession gear", () => {
	const KIT_AND_WEAPONS = {
		slug: "the-heavy",
		name: "The Heavy",
		specialPossessions: {
			options: [
				{
					slug: "burglars-kit",
					label: "<strong>Burglar's kit</strong>",
					grantsItems: [
						{ name: "Grappling hook", column: "regular", weight: 1 },
						{ name: "Lockpicks", column: "small" },
					],
				},
				{
					slug: "weapons-of-war",
					label: "Weapons of war",
					choices: {
						gear: true,
						options: [
							{ slug: "sword",      label: "◇ Sword, iron (<em>close</em>, +1 damage)" },
							{ slug: "long-spear", label: "◇◇ Long spear, fine steel (<em>reach</em>, 2 piercing)" },
							{ slug: "shield",     label: "A shield, bearing ___'s crest", shield: true },
						],
					},
				},
			],
		},
	};

	function build({ checked = {}, carried = {} } = {}) {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-heavy", "The Heavy")
			.withItems([
				grantedItem({ _id: "hook", name: "Grappling hook", sourcePossession: "burglars-kit", inventoryColumn: "regular" }),
				grantedItem({ _id: "picks", name: "Lockpicks", sourcePossession: "burglars-kit", inventoryColumn: "small" }),
			])
			.withFlag("possessions.selected", ["burglars-kit", "weapons-of-war"])
			.withFlag("possessions.subChoices", { "weapons-of-war": ["sword", "long-spear", "shield"] })
			.withFlag("possessions.choiceTexts", { "weapons-of-war:shield": "Aratis" })
			.withFlag("possessions.choiceCarried", carried)
			.withFlag("inventory.checked", checked)
			.build();
		return { actor, character: new TestCharacterBuilder(actor).addPlaybook(KIT_AND_WEAPONS).build() };
	}

	it("carries granted and chosen gear into the Outfit snapshot, each row keyed by where its mark lives", async () => {
		const { character } = build({ checked: { hook: true }, carried: { "weapons-of-war:long-spear": true } });
		const { outfit } = (await character.buildSnapshot()).inventory;

		expect(outfit.possessionRegular).toEqual([
			{ slug: "hook", name: "Grappling hook", note: "Burglar's kit", weight: 1, checked: true },
			{ slug: "weapons-of-war:sword", name: "Sword, iron (close, +1 damage)", note: "Weapons of war", weight: 1, checked: false },
			{ slug: "weapons-of-war:long-spear", name: "Long spear, fine steel (reach, 2 piercing)", note: "Weapons of war", weight: 2, checked: true },
		]);
		// No ◇, so the small column; the fill-in blank reads with what the player wrote into it.
		expect(outfit.possessionSmall).toEqual([
			{ slug: "picks", name: "Lockpicks", note: "Burglar's kit", weight: 1, checked: false },
			{ slug: "weapons-of-war:shield", name: "A shield, bearing Aratis's crest", note: "Weapons of war", weight: 0, checked: false },
		]);
		// And the load those rows stand for is the load the sheet shows.
		expect(outfit.load.totalMarks).toBe(3);
	});

	it("applyOutfit sends a gear choice's mark to choiceCarried and an item's to inventory.checked, and unmarking clears both", async () => {
		const { character } = build({ checked: { hook: true, picks: true }, carried: { "weapons-of-war:long-spear": true } });

		await character.applyOutfit({
			hook: false, picks: true,
			"weapons-of-war:sword": true, "weapons-of-war:long-spear": false, "weapons-of-war:shield": false,
		}, 0, 0);

		const { outfit } = (await character.buildSnapshot()).inventory;
		const marks = Object.fromEntries([...outfit.possessionRegular, ...outfit.possessionSmall].map(r => [r.slug, r.checked]));
		expect(marks).toEqual({
			hook: false, picks: true,
			"weapons-of-war:sword": true, "weapons-of-war:long-spear": false, "weapons-of-war:shield": false,
		});
		expect(outfit.load.totalMarks).toBe(1);
		// A composite key never lands in the item store, where nothing would read it.
		expect(Object.keys(character._inventory.checked).some(k => k.includes(":"))).toBe(false);
	});
});

// ── Repair: gear made before its grant was corrected ────────────────────────────
// The Tannery cuirass was made as {modifier: 1} from 1.3.2 to 1.6.0. The grant now says
// {base: 1}, but gear is made once and never revisited, so those cuirasses went on stacking on a
// hauberk (3 armor with a base-2 hauberk) and reading as armored by modifier alone.
describe("StonetopCharacter: repairPossessionGrants", () => {
	const FOX = {
		slug: "the-fox",
		name: "The Fox",
		specialPossessions: {
			options: [
				{
					slug: "tannery",
					label: "Tannery",
					grantsItems: [{ name: "Boiled leather cuirass (1 armor)", column: "regular", weight: 1, armor: { base: 1 } }],
				},
				{
					slug: "burglars-kit",
					label: "Burglar's kit",
					grantsItems: [{
						name: "Lantern", sourceKey: "Lantern (close, area)", column: "regular", weight: 1,
						resource: { max: 5, title: null, labels: [] }, resourceSuffix: "hours, close, area",
					}],
				},
			],
		},
	};
	const HAUBERK = new OutfitItemBuilder()
		.withSlug("hauberk").withName("Hauberk").withWeight(2).withInventoryColumn("regular")
		.withArmor({ base: 2 }).build();

	const oldCuirass = (overrides = {}) => ({
		_id: "cuirass", type: "move", name: "Boiled leather cuirass (1 armor)",
		system: {
			moveType: "inventory-custom", inventoryColumn: "regular", weight: 1, armor: { modifier: 1 },
			sourcePossession: "tannery", sourceKey: "Boiled leather cuirass (1 armor)", ...overrides,
		},
	});
	const oldLantern = () => ({
		_id: "lantern", type: "move", name: "Lantern (close, area)",
		system: {
			moveType: "inventory-custom", inventoryColumn: "regular", weight: 1,
			resource: { max: 6, title: null, labels: [] },
			sourcePossession: "burglars-kit", sourceKey: "Lantern (close, area)",
		},
	});

	function build(items, { resources = {}, checked = { hauberk: true, cuirass: true }, selected = ["tannery", "burglars-kit"], applied } = {}) {
		const builder = new FakeActorBuilder()
			.withPlaybook("the-fox", "The Fox")
			.withItems(items)
			.withFlag("possessions.selected", selected)
			.withFlag("inventory.checked", checked)
			.withFlag("inventory.resources", resources);
		if (applied) builder.withFlag("possessionGrantsApplied", applied);
		const actor = builder.build();
		const character = new TestCharacterBuilder(actor)
			.addPlaybook(FOX)
			.withInventoryRepo(new FakeInventoryRepository([HAUBERK]))
			.build();
		return { actor, character };
	}

	it("turns an old {modifier: 1} cuirass into {base: 1}, so it no longer stacks with a base-2 hauberk", async () => {
		const { actor, character } = build([oldCuirass()]);
		expect((await character.buildSnapshot()).vitals.armor).toBe(3);

		expect(await character.repairPossessionGrants()).toBe(1);

		expect(actor.items[0].system.armor).toEqual({ base: 1 });
		expect((await character.buildSnapshot()).vitals.armor).toBe(2);
	});

	it("is idempotent: a second run finds nothing to write", async () => {
		const { actor, character } = build([oldCuirass()]);
		await character.repairPossessionGrants();
		expect(await character.repairPossessionGrants()).toBe(0);
		expect(actor.updateEmbeddedDocuments).toHaveBeenCalledTimes(1);
		// Quiet in the ledger (#21b logs item edits): a repair to match the playbook is not one.
		expect(actor.updateEmbeddedDocuments.mock.calls[0][2]).toEqual({ stonetopLedger: true });
	});

	it("leaves the marks and a track's count alone, clamping the count only when the track shrank past it", async () => {
		const checked = { hauberk: true, cuirass: true, lantern: true };
		const { character } = build([oldCuirass(), oldLantern()], { checked, resources: { lantern: 3 } });
		await character.repairPossessionGrants();
		expect(character._inventory.checked).toEqual(checked);
		expect(character._inventory.resources.lantern).toBe(3);

		const full = build([oldLantern()], { resources: { lantern: 6 } });
		await full.character.repairPossessionGrants();
		expect(full.actor.items[0].system.resource).toEqual({ max: 5, title: null, labels: [] });
		expect(full.character._inventory.resources.lantern).toBe(5);
	});

	// 1.3.2 to 1.3.5.1 made the cuirass with no tag at all: MoveModel stripped `sourcePossession`.
	it("adopts untagged gear that one held possession's grant answers to, then repairs it", async () => {
		const legacy = oldCuirass({ sourcePossession: undefined, sourceKey: undefined });
		const { actor, character } = build([legacy]);
		expect(await character.repairPossessionGrants()).toBe(1);
		expect(actor.items[0].system).toMatchObject({
			armor: { base: 1 }, sourcePossession: "tannery", sourceKey: "Boiled leather cuirass (1 armor)", sourceLabel: "Tannery",
		});
		expect((await character.buildSnapshot()).vitals.armor).toBe(2);
		// Tagged now, so the next run has nothing to write.
		expect(await character.repairPossessionGrants()).toBe(0);
	});

	it("leaves untagged gear alone that matches no grant, the wrong column, or a possession not held", async () => {
		const stranger = oldCuirass({ sourcePossession: undefined, sourceKey: undefined });
		const notMine  = build([{ ...stranger, name: "Studded jerkin" }]);
		expect(await notMine.character.repairPossessionGrants()).toBe(0);
		const small    = build([{ ...stranger, system: { ...stranger.system, inventoryColumn: "small" } }]);
		expect(await small.character.repairPossessionGrants()).toBe(0);
		const unheld   = build([stranger], { selected: ["burglars-kit"] });
		expect(await unheld.character.repairPossessionGrants()).toBe(0);
		for (const { actor } of [notMine, small, unheld]) {
			expect(actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
			expect(actor.items[0].system.armor).toEqual({ modifier: 1 });
		}
	});

	it("leaves an untagged name two held possessions both grant, and a hand-written second copy, alone", async () => {
		const firkins = { name: "Firkins", column: "regular", weight: 2 };
		const pb = {
			...FOX,
			specialPossessions: { options: [
				...FOX.specialPossessions.options,
				{ slug: "carpenters-tools", label: "Carpenter's tools", grantsItems: [firkins] },
				{ slug: "distillery", label: "Distillery", grantsItems: [firkins] },
			] },
		};
		const legacyFirkins = { _id: "firkins", type: "move", name: "Firkins", system: { moveType: "inventory-custom", inventoryColumn: "regular", weight: 1 } };
		const both = build([structuredClone(legacyFirkins)], { selected: ["carpenters-tools", "distillery"] });
		expect(await both.character.repairPossessionGrants(pb)).toBe(0);
		expect(both.actor.items[0].system).toEqual(legacyFirkins.system);

		// Held alone, the Distillery's 1 ◇ firkins is adopted and brought up to the book's ◇◇.
		const alone = build([structuredClone(legacyFirkins)], { selected: ["distillery"] });
		expect(await alone.character.repairPossessionGrants(pb)).toBe(1);
		expect(alone.actor.items[0].system).toMatchObject({ weight: 2, sourcePossession: "distillery" });

		// A tagged cuirass already stands for the grant: a hand-written second one stays the player's.
		const copy = { ...oldCuirass({ sourcePossession: undefined, sourceKey: undefined }), _id: "copy" };
		const twice = build([oldCuirass({ armor: { base: 1 } }), copy]);
		expect(await twice.character.repairPossessionGrants()).toBe(0);
		expect(twice.actor.items.find(i => i._id === "copy").system.armor).toEqual({ modifier: 1 });
	});

	it("runs as part of ensurePossessionGrants when that resolves the playbook", async () => {
		// burglars-kit not yet applied, so the back-fill resolves the playbook and repairs too.
		const { actor, character } = build([oldCuirass()], { applied: { tannery: true } });
		await character.ensurePossessionGrants();
		expect(actor.items[0].system.armor).toEqual({ base: 1 });
	});

	it("the world sweep repairs every character and counts the ones it wrote to", async () => {
		const broken = build([oldCuirass()]);
		const fine = build([oldCuirass({ armor: { base: 1 } })]);
		const actors = [
			{ type: "character", typedActor: broken.character },
			{ type: "character", typedActor: fine.character },
			{ type: "npc", typedActor: { repairPossessionGrants: () => { throw new Error("not a character"); } } },
		];
		expect(await repairAllPossessionGrants({ actors })).toBe(1);
		expect(broken.actor.items[0].system.armor).toEqual({ base: 1 });
	});
});

// What the sheet asks about before a possession is un-ticked (StonetopCharacterSheet#_onPossessionCheck).
describe("StonetopCharacter.possessionRemovalStakes", () => {
	it("is empty for a possession with no picks, no marked uses and no gear", async () => {
		const { character } = makeCharacter();
		expect(await character.possessionRemovalStakes("mastiffs"))
			.toEqual({ label: "Mastiffs", picks: 0, uses: 0, items: [], isEmpty: true });
	});

	it("counts the picks, the marked uses and the gear it put on the sheet", async () => {
		const actor = new FakeActorBuilder()
			.withPlaybook("the-blessed", "The Blessed")
			.withFlag("possessions", { selected: ["apiary"], subChoices: { apiary: ["a", "b"] }, uses: { apiary: 1 } })
			.withItems([grantedItem({ _id: "a", name: "Beeswax", sourcePossession: "apiary" })])
			.build();
		const character = new TestCharacterBuilder(actor).addPlaybook(PLAYBOOK).build();
		expect(await character.possessionRemovalStakes("apiary"))
			.toEqual({ label: "Apiary", picks: 2, uses: 1, items: ["Beeswax"], isEmpty: false });
	});
});
