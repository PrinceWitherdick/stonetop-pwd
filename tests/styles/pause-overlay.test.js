import { describe, it, expect } from "vitest";
import { readCss, ownRule, declared } from "../fakes/css.js";
import { contrastRatio } from "../fakes/contrast.js";

// The Game Paused overlay (core's #pause, restyled in the stylesheet's "Game Paused overlay"
// rule). It is drawn over the map, and the Stonetop maps are pale parchment: with core's band
// taken away, core's lavender caption could barely be read on them. The band is a part-clear umber
// wash, so its contrast depends on what lies under it; `contrastRatio` lays it over white, the
// palest map there could be, so this is the worst case. 4.5:1 is WCAG AA for body text, more than
// the 3:1 a caption this large and bold needs, kept for the table's low-vision player.

const CSS = readCss();
const pause = ownRule(CSS, "#pause");
const caption = ownRule(CSS, "#pause figcaption");

describe("the Game Paused overlay", () => {
	it("paints a band behind the spiral and caption", () => {
		expect(declared(pause, "background")).toContain("var(--stonetop-pause-ground)");
	});

	it("letters the caption in its own colour, not core's lavender", () => {
		expect(declared(caption, "color")).toBe("var(--stonetop-pause-lettering)");
	});

	it("keeps the caption readable on the band laid over the palest map", () => {
		const ground = declared(pause, "--stonetop-pause-ground");
		const lettering = declared(pause, "--stonetop-pause-lettering");
		expect(contrastRatio(lettering, ground)).toBeGreaterThanOrEqual(4.5);
	});
});
