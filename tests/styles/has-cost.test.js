import { describe, it, expect } from "vitest";
import { declarations, declared, readCss, stripComments } from "../fakes/css.js";

// WHERE `:has()` MAY STAND. It is live: the browser goes back over it as the page changes, and how much
// it has to go back over is decided by the selector, not by whether the rule ever matches. Two shapes
// cost the whole page or the whole window, and neither shows in anything but a stutter:
//
//  • ASKED OF SOMETHING THAT HOLDS EVERYTHING (`body:has(…)`, a window root `:has(…) > .part`): any
//    change anywhere inside restyles what is under it. One such rule, for the side a tooltip's text sits
//    on, made every tooltip, chat card and token HUD restyle the whole page for the rest of the session.
//  • WITH A TAIL THAT NAMES NO CLASS (`.x:has(…) > *`, `… > :first-child`): every element inside the
//    anchor has to be tried against it, so one added row restyled a whole sheet.
//
// Measured in Chromium with a character sheet open and 100 chat cards: 51ms and 4,676 elements for one
// added element with the first, 0.4ms and 1 without. The fix is a class put on where the thing is known,
// or a tail that names the class it means. STYLEGUIDE.md section 12.

const CSS = stripComments(readCss());

/** Split on commas (or whatever `at` finds) that no bracket holds. */
function splitOutside(text, isBreak) {
	const parts = [""];
	let depth = 0;
	for (const ch of text) {
		if ("([".includes(ch)) depth++;
		if (")]".includes(ch)) depth--;
		if (!depth && isBreak(ch)) parts.push("");
		else parts[parts.length - 1] += ch;
	}
	return parts.map(p => p.trim()).filter(Boolean);
}

/** Every selector in the sheet that asks `:has()`, as its compounds: `[".a:has(> .b)", ".c"]`. */
const ASKING = [...CSS.matchAll(/(?:^|[{};])([^{};]*:has\([^{};]*)\{/g)]
	.flatMap(m => splitOutside(m[1], ch => ch === ","))
	.filter(sel => sel.includes(":has("))
	.map(sel => ({ sel: sel.replace(/\s+/g, " "), parts: splitOutside(sel, ch => /[\s>+~]/.test(ch)) }));

/** A compound without what its brackets hold, except an `:is()` or `:where()`, which names the element. */
const nameOf = part => part.replace(/:(?:has|not)\((?:[^()]|\([^()]*\))*\)/g, "");

/** Core's containers of the whole page or of a window, or of the whole of our own. */
const HOLDS_EVERYTHING = /^(?:html|body|:root)|#(?:interface|sidebar|chat|ui-[a-z]+|hud|board)\b(?!-)|\.(?:window-app|application|app|vtt|game)\b(?!-)/;

describe("a rule asking :has()", () => {
	it("is found by the scan", () => {
		expect(ASKING.length).toBeGreaterThan(100);
		expect(HOLDS_EVERYTHING.test("body")).toBe(true);
		expect(HOLDS_EVERYTHING.test(":is(.window-app, .application)")).toBe(true);
		expect(HOLDS_EVERYTHING.test(".stonetop-app-row")).toBe(false);
	});

	it("never asks it of the page, or of a window for something inside it", () => {
		const bad = ASKING.filter(({ parts }) => parts.some(part => part.includes(":has(") && HOLDS_EVERYTHING.test(nameOf(part))));
		expect(bad.map(b => b.sel)).toEqual([]);
	});

	it("names what it styles past the :has(), never everything there", () => {
		const bad = ASKING.filter(({ parts }) => {
			const asked = parts.findLastIndex(part => part.includes(":has("));
			const last = parts.at(-1);
			return asked < parts.length - 1 && !/[.#[]/.test(nameOf(last)) && !/^[a-z]/i.test(last);
		});
		expect(bad.map(b => b.sel)).toEqual([]);
	});
});

// Each card is moved on every frame of a pan or zoom, and a filter's blur is drawn again each time.
describe("a threat card riding the map", () => {
	it("casts its shadow without a filter, round the card's own corners", () => {
		const card = declarations(CSS, ".stonetop-threat-overlay-card");
		expect(declared(card, "filter")).toBeNull();
		expect(declared(card, "box-shadow")).toBeTruthy();
		expect(declared(card, "border-radius")).toBe(declared(declarations(CSS, ".stonetop .threat-card"), "border-radius"));
	});
});
