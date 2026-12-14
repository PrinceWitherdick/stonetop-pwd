import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Window } from "happy-dom";
import { applyGearTermTooltips } from "../../module/utils/gear-term-tooltips.js";
import { GEAR_TERMS } from "../../module/data/gear-terms.js";

// The hover on a tag. The book sets a quality in italics and a count upright, so the terms come to this
// pass both inside an <em> and between them.
describe("applyGearTermTooltips", () => {
	let window;
	beforeEach(() => {
		window = new Window();
		for (const [k, v] of Object.entries({ document: window.document, NodeFilter: window.NodeFilter, getComputedStyle: window.getComputedStyle.bind(window) })) vi.stubGlobal(k, v);
	});
	afterEach(async () => { vi.unstubAllGlobals(); await window.happyDOM.close(); });

	const hovers = html => {
		const el = window.document.createElement("div");
		el.innerHTML = html;
		applyGearTermTooltips(el);
		applyGearTermTooltips(el);
		return { el, terms: [...el.querySelectorAll(".stonetop-gear-term")].map(t => t.textContent) };
	};

	it("explains the italic tags and the upright counts of one tag line", () => {
		const { el, terms } = hovers("<em>close</em>, <em>fireproof</em>, +1 damage, 2 piercing, Value 1");
		expect(terms).toEqual(["close", "fireproof", "+1 damage", "2 piercing"]);
		const damage = el.querySelectorAll(".stonetop-gear-term")[2];
		expect(damage.dataset.tooltip).toBe(GEAR_TERMS.damage);
		expect(damage.className).toContain("stonetop-gear-term--no-italic");
		expect(el.textContent).toBe("close, fireproof, +1 damage, 2 piercing, Value 1");
	});

	it("explains a list in brackets, and leaves the same words in a sentence alone", () => {
		expect(hovers("torn free (1d8 damage, <em>messy</em>, ignores armor).").terms).toEqual(["messy", "ignores armor"]);
		expect(hovers("<p>They take 1 damage (ignores armor) and will not age.</p>").terms).toEqual(["ignores armor"]);
		expect(hovers("It gains an hour of use (up to 3 hours). Deal +1 damage and flee.").terms).toEqual([]);
	});

	it("does a list of elements, and nothing at all with the hover switched off", () => {
		const items = ["<em>close</em>", "2 piercing"].map(html => Object.assign(window.document.createElement("div"), { innerHTML: html }));
		const count = () => items.map(el => el.querySelectorAll(".stonetop-gear-term").length);
		const get = vi.fn((_ns, key) => key !== "hoverDescriptionsGearTags");
		vi.stubGlobal("game", { settings: { settings: { has: () => true }, get } });
		applyGearTermTooltips(items);
		expect(count()).toEqual([0, 0]);
		vi.stubGlobal("game", undefined);
		applyGearTermTooltips(items);
		expect(count()).toEqual([1, 1]);
	});

	it("has nothing to say of a tag the book never defines", () => {
		expect(hovers("<em>clumsy</em>, <em>ingested</em>").terms).toEqual([]);
	});
});
