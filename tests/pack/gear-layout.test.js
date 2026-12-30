import { describe, expect, it } from "vitest";
import { loadInventoryPackDocs } from "../fakes/sourcePack.js";
import { SPECIAL_ITEM_CATALOG } from "../../module/data/special-items.js";
import { BRONZE_ROWS } from "../../module/actors/character/bronze-lines.js";
import { readProvisionsYield } from "../../module/actors/character/provisions.js";
import { insertGearLine } from "../../module/utils/gear-note.js";
import { splitInventoryNote } from "../../module/utils/inventory-item-data.js";
import { trackUnit } from "../../module/utils/resource-checks.js";
import { stripHtmlToText } from "../../module/utils/strings.js";
import { weaponMetaFromNote } from "../../module/data/weapon-from-note.js";

// The gear catalog is laid out as the Book II treasures are: a plain title, the tags and Value in the
// note, and what describes the thing in `system.artifactLore`, below them. The printed Inventory insert
// keeps the paper's own line, which insertGearLine puts back together.

const DOCS = loadInventoryPackDocs();
const st = doc => doc.flags.stonetop;
const bySlug = new Map(DOCS.map(d => [st(d).slug, d]));
const FLORA = new Set(SPECIAL_ITEM_CATALOG.find(g => g.category === "Flora & Herbs").items.map(i => i.slug));

describe("the gear catalog's layout", () => {
	it("keeps a tag line to tags: no sentences, and nothing after the Value", () => {
		const prose = DOCS.filter(d => /[.;]|etc/.test(stripHtmlToText(st(d).note ?? ""))).map(d => st(d).slug);
		expect(prose).toEqual([]);
		const late = DOCS.filter(d => /Value \d+./.test(st(d).note ?? "")).map(d => st(d).slug);
		expect(late).toEqual([]);
	});

	// A copy dragged from the compendium is judged by its tags alone (weapon-from-note.js).
	it("lets no dragged plant or lantern read as a weapon, though its light is tagged with a range", () => {
		expect(st(bySlug.get("brightberry")).note).toBe("<em>hand</em>");
		const armed = DOCS.filter(d => (FLORA.has(st(d).slug) || /lantern|lamp/i.test(d.name)) && weaponMetaFromNote(d.name, st(d).note)).map(d => d.name);
		expect(armed).toEqual([]);
	});

	it("prints each handout item's Value, and the flora's in the text that says what is worth it", () => {
		for (const { slug, value } of SPECIAL_ITEM_CATALOG.flatMap(g => g.items)) {
			const stated = splitInventoryNote(st(bySlug.get(slug)).note).value;
			expect(stated, slug).toBe(FLORA.has(slug) ? null : parseInt(value, 10));
		}
	});

	// Book I pp. 96-97 print the ◇ before the name and the Value in its own column. The Value was once entered as
	// the load, so a Surplus (immobile, no ◇, Value 2) weighed ◇◇. Not listed: the bronze rows, one row each for
	// weapons of several loads.
	it("loads the handout's items with the book's ◇, never with their Value", () => {
		const BOOK = {
			0: ["candle", "small-metal-tool", "glass-vial", "common-trade-tools", "uncommon-trade-tools", "specialized-trade-tools",
				"parchment-sheets", "fine-vellum-sheets", "ink-vial-quills", "spare-parts", "exotic-root", "bezoar", "salt",
				"whisky-skin-fine", "handful-of-silvers", "barrel-whisky-common", "barrel-whisky-fine", "surplus-trade-goods",
				"wheelbarrow", "cart-or-sleigh", "wagon", "dog-follower", "goat", "sheep", "pig", "donkey", "mule", "horse"],
			1: ["mace-or-flail", "battleaxe", "short-sword", "sword", "warhammer", "crossbow", "composite-bow",
				"cuirass-boiled-leather", "vest-brigandine", "lantern", "bullseye-lantern", "block-and-tackle", "instrument",
				"metal-tools", "mirror-hand-held", "slate-and-chalk", "wax-tablet-stylus", "empty-book-parchment",
				"empty-book-vellum", "naphtha", "silver-alloy-dagger", "purse-of-coppers", "purse-of-silvers"],
			2: ["hauberk-iron", "firkin-whisky-fine"],
		};
		for (const [load, slugs] of Object.entries(BOOK)) {
			for (const slug of slugs) {
				const { inventoryColumn, weight } = st(bySlug.get(slug));
				expect(inventoryColumn === "regular" ? weight : 0, slug).toBe(Number(load));
			}
		}
	});

	it("lists the livestock and vehicles as other things, not as small items", () => {
		const other = DOCS.filter(d => st(d).inventoryColumn === "other").map(d => st(d).slug).sort();
		expect(other).toEqual(["cart-or-sleigh", "dog-follower", "donkey", "goat", "horse", "mule", "pig", "sheep", "wagon", "wheelbarrow"]);
	});

	it("gives nothing immobile a ◇", () => {
		const loaded = DOCS.filter(d => /immobile/.test(st(d).note ?? "") && st(d).inventoryColumn !== "small").map(d => st(d).slug);
		expect(loaded).toEqual([]);
	});

	it("opens a description on a capital and ends it as a sentence", () => {
		for (const d of DOCS.filter(x => x.system.artifactLore)) {
			expect(stripHtmlToText(d.system.artifactLore).trim(), st(d).slug).toMatch(/^\p{Lu}.*[.”]$/su);
		}
	});

	// The circles alone do not say what they are. Supplies say it in the note ("4+Prosperity uses"). Words
	// as Book I pp.95-96 and p.142 print them.
	it("says what every circle track counts, after its last circle", () => {
		const track = d => st(d).resource;
		for (const d of DOCS.filter(x => track(x)?.max > 0 && !/uses/.test(st(x).note ?? ""))) {
			expect(track(d).labels, st(d).slug).toHaveLength(track(d).max);
			expect(track(d).labels.at(-1), st(d).slug).toBeTruthy();
			expect(track(d).title, st(d).slug).toBeNull();
		}
		const unit = slug => trackUnit(track(bySlug.get(slug)).labels, track(bySlug.get(slug)).max);
		expect(["oil-lamp", "extra-oil", "lantern", "bullseye-lantern"].map(unit)).toEqual(Array(4).fill("hours"));
		expect(["naphtha", "spare-parts", "whisky", "whisky-skin-fine", "provisions"].map(unit)).toEqual(Array(5).fill("uses"));
	});

	it("leaves no describing clause on a title", () => {
		const trailing = DOCS.filter(d => /, /.test(d.name)).map(d => d.name).sort();
		expect(trailing).toEqual(["Hauberk, cuirass, or scale", "Vest, brigandine, or fancy gambeson"]);
	});

	it("gives a second bronze weapon the row's own name and words", () => {
		for (const [slug, { name, lore }] of Object.entries(BRONZE_ROWS)) {
			expect(bySlug.get(slug).name).toBe(name);
			expect(bySlug.get(slug).system.artifactLore).toBe(lore);
		}
	});

	it("still says what food can be had from a thing, in its description", () => {
		const yields = slug => readProvisionsYield(stripHtmlToText(bySlug.get(slug).system.artifactLore))?.formula ?? null;
		expect(["goat", "sheep", "pig", "brightberry", "snowembers"].map(yields)).toEqual(["6", "6", "1d6+10", "3", "1d4+4"]);
		expect(yields("sleeping-elksheart")).toBeNull();
	});
});

describe("insertGearLine", () => {
	const line = slug => {
		const d = bySlug.get(slug);
		const { name, note, more } = insertGearLine({ name: d.name, insertName: st(d).insertName, note: st(d).note, artifact: { lore: d.system.artifactLore } });
		return `${name}${note ? ` (${stripHtmlToText(note)})` : ""}${more ? " +" : ""}`;
	};

	it("sets the paper's line for gear whose title or description moved", () => {
		expect(["hatchet", "javelins", "rope", "mallet", "knife-dagger", "sack", "bedroll", "mess-kit", "extra-oil", "firewood"].map(line)).toEqual([
			"Hatchet, iron (hand, thrown, x piercing)",
			"Javelins, a few, iron (thrown, x piercing, +1 damage)",
			"Rope, ~25 ft",
			"Mallet, iron and/or wood (hand)",
			"Knife or dagger, iron (hand)",
			"Sack (empty)",
			"Bedroll (recover 1d6 extra HP when you Make Camp)",
			"Mess kit (requires fire & water; makes Supplies last longer)",
			"Extra oil (for lamp/lantern, useless as a weapon)",
			"Firewood (enough to last 1 full night; reach, area)",
		]);
	});

	it("keeps a paragraph out of the brackets, and leaves a write-in alone", () => {
		expect(line("hartwood")).toBe("Hartwood +");
		expect(insertGearLine({ name: "A map", isCustom: true, note: "fragile", artifact: { lore: "<p>To a barrow.</p>" } }))
			.toEqual({ name: "A map", note: "fragile", more: "" });
	});
});
