import { describe, it, expect } from "vitest";
import { ownRule, readCss } from "../fakes/css.js";

// A CHIP'S OWN IMAGE (a clan's sigil) in place of a glyph: drawn as a mask in the chip's colour, centred
// on the capitals beside it, and kept visible in forced colours. utils/relmap-chip-pill.js#chipIconHtml.

const CSS = readCss();
const rule = selector => ownRule(CSS, selector);
const declared = (block, prop) => block?.match(new RegExp(`(?:^|[;{\\s])${prop}:\\s*([^;]+);`))?.[1]?.trim() ?? null;

describe("a chip's own image", () => {
	// ⚠ AN IMAGE TAKES NO HEIGHT IN THE LINE: its margins pull its box to a line through its middle and
	// that line is lifted half a cap off the baseline, so it centres on the capitals and leaves the
	// pill's trimmed line box as it was. The glyph rule's margin shorthand would undo the first half.
	it("centres a chip's own image on its capitals, filled with the chip's colour", () => {
		const img = rule(".stonetop-relmap-chip-img");
		expect(declared(img, "--relmap-chip-img-size")).toBe("round(1em, 1px)");
		expect(declared(img, "width")).toBe("var(--relmap-chip-img-size)");
		expect(declared(img, "height")).toBe("var(--relmap-chip-img-size)");
		expect(declared(img, "background-color")).toBe("currentColor");
		expect(declared(img, "mask-size")).toBe("contain");
		for (const block of [img, rule(".stonetop-relmap-chip > .stonetop-relmap-chip-img")]) {
			expect(declared(block, "margin-block")).toBe("calc(var(--relmap-chip-img-size) / -2)");
		}
		expect(declared(rule(".stonetop-relmap-chip > .stonetop-relmap-chip-img"), "vertical-align")).toBe("0.5cap");
		expect(declared(rule(".stonetop-suggestion-menu-icon > .stonetop-relmap-chip-img"), "margin-block"))
			.toBe("calc(var(--relmap-chip-img-size) / -2)");
	});

	// ⚠ FORCED COLOURS REPAINT EVERY BACKGROUND IN `Canvas`, and the silhouette is only a background
	// seen through its mask: let off the forcing, it is filled with the colour forced words take, and
	// outranks the ink `.stonetop-relmap-chip > i` paints on it. Not `currentColor`, which is the unforced
	// theme colour once the forcing is let off.
	it("keeps a chip's own image visible in forced colours, in the colour its pill's words are forced to", () => {
		const forced = CSS.match(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g) ?? [];
		const block = forced.find(one => one.includes(".stonetop-relmap-chip-img"));
		expect(block).toBeTruthy();
		expect(block).toMatch(/\.stonetop-relmap-chip-img,\s*\.stonetop-relmap-chip > \.stonetop-relmap-chip-img \{/);
		expect(declared(block, "forced-color-adjust")).toBe("none");
		expect(declared(block, "background-color")).toBe("CanvasText");
		expect(block).not.toMatch(/currentColor/);
		// After the ink rule it has to outrank at the same weight.
		expect(CSS.indexOf(block)).toBeGreaterThan(CSS.indexOf(".stonetop-relmap-chip > i {"));
	});

});

describe("the captions on the board", () => {
	it("paints people over the captions: the caption layers carry no z-index", () => {
		const layers = CSS.match(/\.stonetop-relmap-labels,\s*\.stonetop-relmap-labels-lit \{[^}]*\}/)?.[0] ?? "";
		expect(layers).toBeTruthy();
		expect(layers.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/z-index/);
	});

	// A group's name is raised (1); the lit copies have to clear it, and a selected face (2) after them.
	it("lifts the lit captions over the group names and the people", () => {
		const name = Number(declared(rule(".stonetop-relmap-group-name"), "z-index"));
		const selected = Number(declared(rule(".stonetop-relmap-node.is-selected"), "z-index"));
		const lit = Number(declared(rule(".stonetop-relmap-labels-lit"), "z-index"));
		expect(lit).toBeGreaterThan(name);
		expect(lit).toBeGreaterThanOrEqual(selected);
	});
});
