// The map's bars and boards' strip over a Scene's canvas (module/scene/scene-bars.js): where they stand,
// and the words in their buttons kept on their capitals there, outside a window. The live audit
// (text-centring, at 1x, 1.25x and 1.5x) measured both rules below; these hold them in place.

import { describe, expect, it } from "vitest";
import { readCss } from "../fakes/css.js";

const CSS = readCss();

describe("the bars over a Scene's canvas", () => {
	it("are a layer over the canvas that takes no presses of its own, only its bars' and strip's", () => {
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \{[^}]*position: fixed;[^}]*z-index: calc\(var\(--z-index-canvas, 0\) \+ 1\);[^}]*pointer-events: none;/);
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars :is\(\.stonetop-relmap-tiebar, \.stonetop-relmap-groupbar, \.stonetop-relmap-personbar, \.stonetop-relmap-forcebar\) \{\s*pointer-events: auto;/);
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \.stonetop-relmap-scene-boards \{[^}]*pointer-events: auto;/);
	});

	// ⚠ Outside a window core fixes every button at 28px: Put back and Keep read 1.5px low in it.
	it("lets Arrange's presses take their own height, as the window does", () => {
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \.stonetop-relmap-forcebar \.stonetop-relmap-tool \{\s*height: auto;\s*min-height: 0;/);
	});

	// ⚠ And the boards' tabs read 1.8px low in it.
	it("lets a board's tab take its own height, and trims its name to its capitals", () => {
		expect(CSS).toMatch(/\.stonetop-relmap-scene-bars \.stonetop-relmap-scene-boards \.stonetop-relmap-page \{\s*height: auto;\s*min-height: 0;/);
		expect(CSS).toMatch(/@supports \(text-box: trim-both cap alphabetic\) \{\s*\.stonetop-relmap-scene-boards \.stonetop-relmap-page > span \{\s*display: block;\s*text-box: trim-both cap alphabetic;\s*padding-block: calc\(\(1lh - 1cap\) \/ 2\);/);
	});
});
