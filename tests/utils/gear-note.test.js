import { describe, expect, it } from "vitest";
import { GEAR_TERMS } from "../../module/data/gear-terms.js";
import { gearNoteChips, wrapGearNoteTerms, buildUsesResource } from "../../module/utils/gear-note.js";
import { findGearTerm } from "../../module/utils/gear-term-tooltips.js";

describe("wrapGearNoteTerms", () => {
	it("wraps each recognised comma-separated quality in <em>", () => {
		expect(wrapGearNoteTerms("near, fragile, reload"))
			.toBe("<em>near</em>, <em>fragile</em>, <em>reload</em>");
	});

	// As the shipped gear has them: else changing a treasure's Value restyled its whole tag line.
	it("leaves what the book sets upright as it is: a count, and \"ignores armor\"", () => {
		const upright = "+1 damage, 2 piercing, 2 armor, +1 armor, 5 hours, 1 use, ignores armor";
		expect(wrapGearNoteTerms(upright)).toBe(upright);
	});

	it("saves x piercing in the one shape the steading transform matches", () => {
		expect(wrapGearNoteTerms("x piercing")).toBe("x <em>piercing</em>");
		expect(wrapGearNoteTerms("X piercing")).toBe("x <em>piercing</em>");
	});

	it("leaves prose that isn't a known term untouched", () => {
		const prose = "recover 1d6 extra HP when you Make Camp";
		expect(wrapGearNoteTerms(prose)).toBe(prose);
	});

	it("only wraps the parts that are terms, leaving prose parts alone", () => {
		expect(wrapGearNoteTerms("far, and it looks impressive"))
			.toBe("<em>far</em>, and it looks impressive");
	});

	it("returns an empty string for empty input", () => {
		expect(wrapGearNoteTerms("")).toBe("");
		expect(wrapGearNoteTerms(null)).toBe("");
	});

	it("HTML-escapes prose so raw {{{note}}} rendering can't execute injected markup", () => {
		expect(wrapGearNoteTerms("<img src=x onerror=alert(1)>"))
			.toBe("&lt;img src=x onerror=alert(1)&gt;");
		// A recognised term stays wrapped, but any stray markup around it is escaped.
		expect(wrapGearNoteTerms("near, <script>bad</script>"))
			.toBe("<em>near</em>, &lt;script&gt;bad&lt;/script&gt;");
	});
});

describe("gearNoteChips", () => {
	it("attaches each chip's tooltip from GEAR_TERMS", () => {
		const chips = gearNoteChips();
		const reload = chips.find(c => c.insert === "reload");
		expect(reload.tooltip).toBe(GEAR_TERMS.reload);
		const piercing = chips.find(c => c.insert === "x piercing");
		expect(piercing.tooltip).toBe(GEAR_TERMS.piercing);
	});

	it("gives every chip a tooltip, and each one it inserts is a term the sheet knows", () => {
		for (const chip of gearNoteChips()) {
			expect(chip.tooltip, chip.insert).not.toBe("");
			expect(findGearTerm(chip.insert), chip.insert).not.toBeNull();
		}
	});

	it("groups range, weapon-tag, bonus and quality chips", () => {
		const groups = new Set(gearNoteChips().map(c => c.group));
		expect(groups).toEqual(new Set(["range", "tag", "bonus", "quality"]));
	});

	it("offers the qualities Book II's treasures are written in", () => {
		const quality = gearNoteChips().filter(c => c.group === "quality").map(c => c.insert);
		expect(quality).toEqual(expect.arrayContaining(["fragile", "magical", "beautiful", "indestructible"]));
	});
});

describe("buildUsesResource", () => {
	it("labels the last two circles low-ammo / all-out for a 2-circle ammo track", () => {
		expect(buildUsesResource(2, true))
			.toEqual({ max: 2, title: null, labels: ["low ammo", "all out"] });
	});

	it("puts low-ammo second-to-last on a longer ammo track", () => {
		expect(buildUsesResource(3, true))
			.toEqual({ max: 3, title: null, labels: ["", "low ammo", "all out"] });
	});

	it("marks a single ammo circle all-out", () => {
		expect(buildUsesResource(1, true))
			.toEqual({ max: 1, title: null, labels: ["all out"] });
	});

	it("leaves a plain uses track unlabelled", () => {
		expect(buildUsesResource(3, false))
			.toEqual({ max: 3, title: null, labels: ["", "", ""] });
	});
});
