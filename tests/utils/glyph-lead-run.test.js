// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { wrapStonetopGlyphsInEl } from "../../module/utils/glyphs.js";

// An arcanum consequence reads "<li>□ Lose 1d6 HP…": the □ IS that item's marker, so the spiral
// bullet must go (CSS keys on `--lead`). Only a run that opens the item counts; a glyph later in
// the line, or one written inside punctuation, is prose and keeps its spiral.
function render(html) {
	const root = document.createElement("div");
	root.innerHTML = html;
	wrapStonetopGlyphsInEl(root);
	return [...root.querySelectorAll("li")].map(li => !!li.querySelector(".stonetop-glyph-run--lead"));
}

describe("wrapStonetopGlyphsInEl: a glyph that opens its list item", () => {
	it("marks the run leading an item, past any whitespace before it", () => {
		expect(render("<ul><li>□ Lose 1d6 HP</li><li>\n\t○ mark one</li></ul>")).toEqual([true, true]);
	});

	it("leaves a glyph mid-line, or inside punctuation, unmarked", () => {
		expect(render("<ul><li>Carry a ◇ item</li><li>(□) a small item</li><li><strong>Name</strong> □</li></ul>"))
			.toEqual([false, false, false]);
	});

	// Rich-text markup: the paragraph that opens the item stands in for it.
	it("marks a run leading the paragraph that leads its item", () => {
		expect(render("<ul><li><p>□ Lose 1d6 HP</p></li><li><p>Intro</p><p>□ later</p></li></ul>"))
			.toEqual([true, false]);
	});

	// In a flex item the run and the words after it are put in one element, which must not hide that it leads.
	it("marks a run leading a flex item, and not one behind an icon there", () => {
		const root = document.createElement("div");
		root.innerHTML = '<ul><li style="display: flex">□ Lose 1d6 HP</li><li style="display: flex"><p style="display: flex">□ Lose</p></li>'
			+ '<li style="display: flex"><i></i>□ Lose</li></ul>';
		document.body.append(root);
		wrapStonetopGlyphsInEl(root);
		expect(root.querySelectorAll("stonetop-text-run")).toHaveLength(3);
		expect([...root.querySelectorAll("li")].map(li => !!li.querySelector(".stonetop-glyph-run--lead"))).toEqual([true, true, false]);
		root.remove();
	});

	it("is idempotent across a second walk", () => {
		const root = document.createElement("div");
		root.innerHTML = "<ul><li>□ Lose 1d6 HP</li></ul>";
		wrapStonetopGlyphsInEl(root);
		wrapStonetopGlyphsInEl(root);
		expect(root.querySelectorAll(".stonetop-glyph-run--lead")).toHaveLength(1);
		expect(root.querySelectorAll(".stonetop-glyph")).toHaveLength(1);
	});
});
