import { describe, it, expect } from "vitest";
import { readRepo, readCss, declarations } from "../fakes/css.js";

// The NPC header's name is shrunk to fit the column it has (utils/sheet-chrome.js
// fitDisplayName) instead of wrapping and pushing the pronouns/traits under it down the header.
// That fit is a contract between JS and CSS held together by two custom property NAMES, and
// every way it breaks is silent:
//
//  • the JS writes --st-npc-name-size onto the header, and the stylesheet has to be the thing
//    that reads it. If the consuming declaration is renamed or dropped, the fit computes a
//    perfectly good size and nothing anywhere uses it.
//  • the floor is read back OUT of the CSS (--st-npc-name-min-size). With no such declaration
//    the helper reads an empty string, and its `floor > 0` guard then leaves the name at full
//    size — i.e. exactly the unfitted behaviour it exists to replace.
//  • the shared .stonetop-name-field rule sets `font-size: … !important`. The NPC rule wins on
//    specificity, but only while it is ALSO !important; dropped, the fitted size is overridden
//    by the very declaration it is meant to replace.

const CSS = readCss();
const SHEET = readRepo("module/actors/npc/StonetopNpcSheet.js");
const CHROME = readRepo("module/utils/sheet-chrome.js");

/** Everything an exact selector declares, across every rule that names it — see fakes/css.js. */
const block = (selector) => declarations(CSS, selector);

const SIZE_VAR = "--st-npc-name-size";
const MIN_VAR = "--st-npc-name-min-size";

describe("NPC header name fit", () => {
	it("asks for the custom properties the stylesheet actually declares", () => {
		// The sheet is the only caller, and it names both variables inline.
		expect(SHEET).toContain(`sizeVar: "${SIZE_VAR}"`);
		expect(SHEET).toContain(`minVar:  "${MIN_VAR}"`);
	});

	it("declares the floor the fit reads back out of the CSS", () => {
		const header = block(".stonetop-npc-header");
		expect(header, ".stonetop-npc-header rule").toBeTruthy();
		expect(header).toMatch(new RegExp(`${MIN_VAR}\\s*:\\s*var\\(--st-fs-name-floor\\)`));
		// One floor for every header's name, the character's included (name-plate-fit.js).
		expect(block(":root")).toMatch(/--st-fs-name-floor:\s*28px/);
	});

	it("consumes the fitted size on the name field, with the unfitted size as its fallback", () => {
		const field = block(".stonetop-npc-header .stonetop-name-field");
		expect(field, ".stonetop-npc-header .stonetop-name-field rule").toBeTruthy();
		const decl = field.match(/font-size\s*:\s*([^;]+);/)?.[1] ?? "";
		expect(decl).toContain(`var(${SIZE_VAR}`);
		// A name that already fits leaves no variable behind at all, so the fallback is what
		// every unfitted NPC name is set at.
		expect(decl).toMatch(new RegExp(`var\\(${SIZE_VAR}\\s*,\\s*var\\(--font-size-display\\)\\s*\\)`));
		// Beats the shared .stonetop-name-field rule, which declares font-size !important.
		expect(decl).toContain("!important");
	});

	it("keeps the shared rule it has to outrank !important, so the override stays necessary", () => {
		// If this ever stops being !important, the NPC rule's own !important can go too — but
		// silently leaving both is not the failure; silently dropping only ours is.
		expect(block(".stonetop-name-field")).toMatch(/font-size\s*:[^;]*!important/);
	});

	it("fits against the column the pronouns sit in, and that column has a height to fit", () => {
		// The fit's whole stopping condition is "the column is no longer overflowing", read off
		// that column's own min-height. Point it at a box with no min-height and `columnFits`
		// answers true forever (nothing to keep to), so a long name never shrinks and pushes the
		// pronouns/traits down past the portrait.
		expect(SHEET).toContain(`column:  ".stonetop-npc-header-text"`);
		const column = block(".stonetop-npc-header-text");
		expect(column, ".stonetop-npc-header-text rule").toBeTruthy();
		expect(column).toMatch(/min-height\s*:\s*var\(--st-npc-portrait-size\)/);
		// Pronouns/traits read straight under the name (the user's call, 12-19), not pinned to
		// the column's foot, where a short name left them stranded at the bottom of the header.
		expect(column).toMatch(/justify-content\s*:\s*flex-start/);
	});

	it("releases the resize observer when the sheet closes", () => {
		// It watches an element that is destroyed on every re-render; the sheet drops it on both
		// paths, and close() is the one that has to be spelled out.
		expect(CHROME).toContain("releaseNameFit(sheet);");
		expect(SHEET).toMatch(/async close\(options\)\s*\{[\s\S]*releaseNameFit\(this\)/);
	});
});

// The monster header fits its name the same way (the user's call, 12-19: the two headers behave
// alike). It used to clamp a long name at two lines with an ellipsis instead.
describe("monster header name fit", () => {
	const MONSTER = readRepo("module/actors/monster/StonetopMonsterSheet.js");
	const TEMPLATE = readRepo("templates/actor/monster.hbs");

	it("asks for the custom properties the stylesheet declares and consumes", () => {
		expect(MONSTER).toContain(`sizeVar: "--st-monster-name-size"`);
		expect(MONSTER).toContain(`minVar:  "--st-monster-name-min-size"`);
		expect(block(".stonetop-monster-header")).toMatch(/--st-monster-name-min-size\s*:\s*var\(--st-fs-name-floor\)/);
		const decl = block(".stonetop-monster-header .stonetop-name-field").match(/font-size\s*:\s*([^;]+);/)?.[1] ?? "";
		expect(decl).toMatch(/var\(--st-monster-name-size\s*,\s*var\(--font-size-display\)\s*\)/);
		expect(decl).toContain("!important");
	});

	it("wraps the name text in the element the fit counts lines of", () => {
		expect(MONSTER).toContain(`text:    ".stonetop-monster-name-text"`);
		expect(TEMPLATE).toContain(`<span class="stonetop-monster-name-text">{{actor.name}}</span>`);
	});

	it("fits against a column with the portrait's height", () => {
		expect(MONSTER).toContain(`column:  ".stonetop-monster-header .sheet-header__fields"`);
		const column = block(".stonetop-monster-header:not(.stonetop-monster-header--no-portrait) .sheet-header__fields");
		expect(column).toMatch(/min-height\s*:\s*var\(--st-monster-portrait-size\)/);
	});

	// With the portrait hidden the column has no min-height. That must read as "fits", or every
	// long name shrank to the 28px floor where it only needed to wrap (the NPC column is floored
	// in every case, so it never meets this).
	it("lets a name wrap at full size when there is no portrait height to keep to", () => {
		expect(block(".stonetop-monster-header .sheet-header__fields") ?? "").not.toMatch(/min-height/);
		expect(CHROME).toMatch(/if \(!\(limit > 0\)\) return true;/);
	});

	it("no longer clamps the name, which would hide what the fit is measuring", () => {
		expect(block(".stonetop-monster-namewrap .stonetop-name-field")).not.toMatch(/line-clamp/);
	});

	it("releases the resize observer when the sheet closes", () => {
		expect(MONSTER).toMatch(/async close\(options\)\s*\{[\s\S]*?releaseNameFit\(this\)/);
	});
});
