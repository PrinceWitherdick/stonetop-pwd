// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureMonsterRefIndex, enrichBestiaryElement } from "../../module/utils/bestiary-cross-refs.js";
import { invalidateMonsterRefIndex } from "../../module/bestiary/monster-ref-index.js";
import { findGearTerm } from "../../module/utils/gear-term-tooltips.js";

// The two passes over a bestiary entry's prose: creature names become links, and gear tags in
// parentheses get their tooltip. Text a pass does not replace is left exactly as it was.

beforeEach(async () => {
	vi.stubGlobal("game", {
		packs: { get: () => undefined },
		actors: [
			{ name: "Crinwin", type: "monster", uuid: "Actor.c", system: { concept: "Nocturnal thieves" } },
			{ name: "Drake", type: "monster", uuid: "Actor.d", system: {} },
		],
	});
	invalidateMonsterRefIndex();
	await ensureMonsterRefIndex();
});
afterEach(() => { vi.unstubAllGlobals(); invalidateMonsterRefIndex(); });

const enrich = (html, options) => {
	const root = document.createElement("div");
	root.innerHTML = html;
	enrichBestiaryElement(root, options);
	return root;
};

describe("creature links", () => {
	it("link a name, its plural's s included, with its concept as the hover", () => {
		const root = enrich("<p>The crinwins flee.</p>");
		const link = root.querySelector("a.stonetop-monster-ref");
		expect([link.textContent, link.dataset.uuid, link.dataset.tooltip]).toEqual(["crinwins", "Actor.c", "Nocturnal thieves"]);
		expect(root.textContent).toBe("The crinwins flee.");
	});

	it("never link a creature to itself, nor inside a link, a button or an editor", () => {
		for (const html of ["<p>A drake.</p>", "<a>Crinwin</a>", "<button>Crinwin</button>", '<div contenteditable="true"><p>Crinwin</p></div>']) {
			expect(enrich(html, { selfName: "Drake" }).innerHTML).toBe(html);
		}
	});
});

describe("gear tags", () => {
	it("tag the known terms of a paren group, keep its commas and spaces, and leave piercing upright", () => {
		const root = enrich("<p>Claws (d8, hand, 2 piercing, whatever)</p>");
		const spans = [...root.querySelectorAll("span.stonetop-gear-term")];
		expect(spans.map(s => s.textContent)).toEqual(["hand", "2 piercing"]);
		expect(spans.map(s => s.classList.contains("stonetop-gear-term--no-italic"))).toEqual([false, true]);
		expect(spans[0].dataset.tooltip).toBe(findGearTerm("hand", { omitSteadingNote: true }));
		expect(root.textContent).toBe("Claws (d8, hand, 2 piercing, whatever)");
	});

	it("leave prose, and a group with no known term, alone", () => {
		for (const html of ["<p>close at hand</p>", "<p>(whatever, else)</p>"]) expect(enrich(html).innerHTML).toBe(html);
	});

	it("run twice, change nothing more", () => {
		const root = enrich("<p>A crinwin (hand)</p>");
		const once = root.innerHTML;
		enrichBestiaryElement(root);
		expect(root.innerHTML).toBe(once);
	});
});
