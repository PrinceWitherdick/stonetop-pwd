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

// The rule cards shown on the pause screen (module/pause-rules/pause-overlay.js). Body text over a
// map, so the bar is 7:1, what High Contrast holds every ink to: the table's low-vision player
// cannot switch this band to a higher contrast, since a HUD keeps one look in every palette.
describe("the rules on the pause screen", () => {
	const band = ownRule(CSS, ".stonetop-pause-rules");
	const rule = ownRule(CSS, ".stonetop-pause-rules-rule");

	it("letters every word at 7:1 or better on its ground over the palest map", () => {
		const ground = declared(band, "--stonetop-pause-ground");
		const inks = ["--stonetop-pause-lettering", "--stonetop-pause-lettering-soft"].map(token => declared(band, token));
		expect(inks.every(Boolean)).toBe(true);
		for (const ink of inks) expect(contrastRatio(ink, ground), ink).toBeGreaterThanOrEqual(7);
		expect(declared(band, "color")).toBe("var(--stonetop-pause-lettering)");
		expect(declared(ownRule(CSS, ".stonetop-pause-rules-next"), "color")).toBe("var(--stonetop-pause-lettering-soft)");
	});

	it("stands core's banner down while it is up, so there is one caption and no pulse", () => {
		expect(declared(ownRule(CSS, ".stonetop-pause-rules ~ #pause"), "display")).toBe("none");
	});

	it("lets the pointer through the band to the map, and takes it on the card", () => {
		expect(declared(band, "pointer-events")).toBe("none");
		expect(declared(ownRule(CSS, ".stonetop-pause-rules-card"), "pointer-events")).toBe("auto");
	});

	it("is centred by its margins, never a translate that could land the words on a half pixel", () => {
		expect(declared(band, "margin-block")).toBe("auto");
		expect(declared(band, "translate")).toBeNull();
		expect(declared(band, "transform")).toBeNull();
	});

	it("stacks every card in one cell, so the band is as tall as the longest and keeps its height", () => {
		expect(declared(ownRule(CSS, ".stonetop-pause-rules-deck"), "display")).toBe("grid");
		expect(declared(rule, "grid-area")).toBe("1 / 1");
		expect(declared(rule, "visibility")).toBe("hidden");
		expect(declared(ownRule(CSS, ".stonetop-pause-rules-rule.is-up"), "visibility")).toBe("visible");
	});

	it("fades by opacity alone, for as long as the script waits", async () => {
		const { FADE_MS, QUICK_FADE_MS } = await import("../../module/pause-rules/pause-overlay.js");
		expect(declared(rule, "transition")).toBe(`opacity ${FADE_MS / 1000}s ease-in-out`);
		expect(declared(ownRule(CSS, ".stonetop-pause-rules.is-quick .stonetop-pause-rules-rule"), "transition-duration")).toBe(`${QUICK_FADE_MS / 1000}s`);
	});

	it("does not fade for a reader who asked for less motion", () => {
		expect(declared(ownRule(CSS, ":root.stonetop-less-motion .stonetop-pause-rules-rule"), "transition")).toBe("none");
	});

	it("sizes its words by the reader's Sheet Text Size", () => {
		for (const selector of [".stonetop-pause-rules-caption", ".stonetop-pause-rules-card"]) {
			expect(declared(ownRule(CSS, selector), "font-size"), selector).toContain("var(--stonetop-font-scale, 1)");
		}
	});
});
