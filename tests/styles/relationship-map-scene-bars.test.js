// The map's bars and boards' strip over a Scene's canvas (module/scene/scene-bars.js): where they stand,
// and the words in their buttons kept on their capitals there, outside a window. The live audit
// (text-centring, at 1x, 1.25x and 1.5x) measured Put back, Keep and a board's tab low under core's
// fixed button height; these hold the fixes in place.

import { describe, expect, it } from "vitest";
import { declarations, readCss } from "../fakes/css.js";

const CSS = readCss();

describe("the bars over a Scene's canvas", () => {
	it("are a layer over the canvas that takes no presses of its own, only its bars' and strip's", () => {
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \{[^}]*position: fixed;[^}]*z-index: calc\(var\(--z-index-canvas, 0\) \+ 1\);[^}]*pointer-events: none;/);
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars :is\(\.stonetop-relmap-tiebar, \.stonetop-relmap-groupbar, \.stonetop-relmap-personbar, \.stonetop-relmap-forcebar\) \{\s*pointer-events: auto;/);
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \.stonetop-relmap-scene-boards \{[^}]*pointer-events: auto;/);
	});

	// ⚠ THE WINDOW'S ROOT, NOT ITS VIEWPORT. The layer holds the window template's root class, so the
	// `.stonetop-relmap …` rules reach these bars, but a room of its own in place of the board's
	// viewport: nothing of that one (its page ground, clipping, grab cursor) is to be overridden back.
	it("holds the window's root, a block here, and a room of its own rather than the board's viewport", () => {
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars > \.stonetop-relmap \{\s*display: block;/);
		expect(declarations(CSS, ".stonetop-relmap-scene-room")).toMatch(/position:\s*absolute/);
		expect(CSS).not.toMatch(/\.stonetop-relmap-scene-bars \.stonetop-relmap-view\b/);
	});

	// ⚠ Outside a window core fixes every button's height: Put back and Keep read 1.5px low in it, and
	// the boards' tabs 1.8px. One reset for the whole layer, at a bare button's weight, so a control
	// that names its own height keeps it.
	it("lets every button take its own height, as the window does, at a bare button's weight", () => {
		expect(CSS).toMatch(/:where\(\.stonetop-relmap-scene-bars\) button \{\s*height: auto;\s*min-height: 0;\s*\}/);
		// No patch per button left over from before the reset.
		expect(CSS).not.toMatch(/\.stonetop-relmap-scene-bars [^{]*\.stonetop-relmap-(?:tool|page) \{/);
	});

	it("trims a board's tab name to its capitals, with the shared trim pair", () => {
		expect(declarations(CSS, ".stonetop-relmap-scene-boards .stonetop-relmap-page > span"))
			.toMatch(/display:\s*block;\s*text-box:\s*trim-both cap alphabetic;\s*padding-top:\s*var\(--st-trim-top\);\s*padding-bottom:\s*var\(--st-trim-bottom\);/);
	});
});
