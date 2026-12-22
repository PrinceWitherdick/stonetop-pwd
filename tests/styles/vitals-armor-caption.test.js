import { describe, it, expect } from "vitest";
import { readCss, readRepo, stripComments, ownRule, declared } from "../fakes/css.js";

// The NPC and monster headers' Hit Points + Armor boxes. The armor source ("brigandine, shield")
// used to be a line inside the Armor box, under its number. That made Armor taller, the row
// stretched Hit Points to match, and Hit Points stood half empty under its value. The source is now
// a caption under the whole row (.stonetop-vitals-armor-caption), so both boxes hold only a label
// and a number and are always the same height.
//
// Two things keep it that way:
//   - the caption sits OUTSIDE the row of boxes in both templates, in edit and play mode;
//   - it takes no width of its own (`width: 0; min-width: 100%`), so a long source wraps within
//     the boxes' span instead of widening the bar and squeezing the name column beside it.

const CSS = readCss();

/** The `<div>` depth at each caption, counted from inside the Armor cell's opening tag. */
function depthsBelowArmorCell(template) {
	const src = stripComments(readRepo(template));
	const armorAt = src.indexOf("cell--attr-armor");
	expect(armorAt, `${template} has no Armor cell`).toBeGreaterThan(-1);
	const depths = [];
	let at = src.indexOf("stonetop-vitals-armor-caption", armorAt);
	while (at > -1) {
		const between = src.slice(armorAt, at);
		const opens = (between.match(/<div\b/g) || []).length;
		const closes = (between.match(/<\/div>/g) || []).length;
		depths.push(closes - opens);
		at = src.indexOf("stonetop-vitals-armor-caption", at + 1);
	}
	return { src, depths };
}

describe.each([
	["templates/actor/npc.hbs"],
	["templates/actor/monster.hbs"]
])("%s: the armor source is a caption under the boxes", (template) => {
	it("puts every caption outside the row of boxes, still inside the stat bar", () => {
		const { depths } = depthsBelowArmorCell(template);
		expect(depths.length, "no caption found").toBeGreaterThanOrEqual(2);
		// From inside the Armor cell's tag: closing its inner wrapper, the cell and the row,
		// against the one inner wrapper opened, leaves 2. Less is inside the row (or a box);
		// more has left the stat bar.
		for (const d of depths) expect(d).toBe(2);
	});

	it("leaves no armor source field inside the Armor box", () => {
		const { src } = depthsBelowArmorCell(template);
		const cell = src.slice(src.indexOf("cell--attr-armor"), src.indexOf("stonetop-vitals-armor-caption"));
		expect(cell).not.toContain("armor.source");
	});
});

describe("the caption's width", () => {
	const rule = ownRule(CSS, ".sheet-attributes-top .stonetop-vitals-armor-caption");

	it("takes none of its own, so it cannot widen the stat bar", () => {
		expect(rule, "the caption rule is gone").toBeTruthy();
		expect(declared(rule, "width")).toBe("0");
		expect(declared(rule, "min-width")).toBe("100%");
	});
});
