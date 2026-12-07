import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { declared, ownRule, readCss, repoPath, specificity } from "../fakes/css.js";

/**
 * A wizard's select and one-line fields grow with their text instead of cutting their words off
 * at the larger Sheet Text Sizes.
 *
 * Core v14 pins a select at `calc(var(--form-field-height) + 1px)` and a text field at
 * `var(--form-field-height)`, both in a cascade layer, so any unlayered rule of ours outranks
 * them. The shared field skin undoes the fixed height and keeps core's as a floor. Measured live at
 * Sheet Text Size 1.6: a select went from 27px with 17px for 21.7px words to 38px, and a text
 * field from 26px to 36px. At 1x they come out 2px and 1px taller than core drew them.
 *
 * A later rule giving one of these fields a fixed `height` again brings the clipping back, so this
 * file fails on one, except where a window sizes a field in `em` to match a neighbour.
 */

const CSS = readCss();

// Rules that set a field's height on purpose, in units that grow with its text.
const SIZED_IN_EM = new Map([
	// The group size box matches the count strip beside it: --group-size-control is 2em.
	[".stonetop-fight-group-size-other .stonetop-cf-input", "var(--group-size-control)"],
]);

// Every class a template or a JS-built string puts on a select or input wearing the field skin.
function fieldClasses() {
	const found = new Set();
	const walk = dir => {
		for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, e.name);
			if (e.isDirectory()) walk(full);
			else if (/\.(hbs|js)$/.test(e.name)) {
				for (const m of fs.readFileSync(full, "utf8").matchAll(/<(?:select|input)\b[^>]*class="([^"]*)"/g)) {
					const cls = m[1].split(/\s+/);
					if (cls.includes("stonetop-cf-input")) cls.forEach(c => c && !/[{}]/.test(c) && found.add(c));
				}
			}
		}
	};
	walk(repoPath("templates"));
	walk(repoPath("module"));
	return [...found];
}

describe("the shared field skin lets a field's height follow its text", () => {
	it("a select, with core's select height as the floor", () => {
		const body = ownRule(CSS, "select.stonetop-cf-input");
		expect(declared(body, "height")).toBe("auto");
		expect(declared(body, "min-height")).toBe("calc(var(--form-field-height) + 1px)");
	});

	it("a text or number field, with core's field height as the floor", () => {
		const body = ownRule(CSS, 'input.stonetop-cf-input:where([type="text"], [type="number"])');
		expect(declared(body, "height")).toBe("auto");
		expect(declared(body, "min-height")).toBe("var(--form-field-height)");
	});

	it("at one class and an element, so a window's own two-class sizing still wins", () => {
		// `:where()` adds nothing; the fake counter would count its attribute selectors, so drop it.
		expect(specificity("input.stonetop-cf-input")).toEqual([0, 1, 1]);
		for (const selector of SIZED_IN_EM.keys()) expect(specificity(selector)[1]).toBeGreaterThanOrEqual(2);
	});
});

describe("no rule pins one of these fields at a fixed height again", () => {
	it("found the fields to check", () => {
		expect(fieldClasses()).toContain("stonetop-cf-input");
		expect(fieldClasses().length).toBeGreaterThan(10);
	});

	it("leaves every rule naming one either auto or sized in em to match a neighbour", () => {
		const classes = fieldClasses();
		const pinned = [];
		for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
			const sel = m[1].trim().replace(/\s+/g, " ");
			const h = declared(m[2], "height");
			if (!h || h === "auto") continue;
			if (!classes.some(c => new RegExp(`\\.${c}(?![\\w-])`).test(sel))) continue;
			if (SIZED_IN_EM.get(sel) === h) continue;
			pinned.push(`${sel} { height: ${h} }`);
		}
		expect(pinned).toEqual([]);
	});

	it("keeps the em sizes it exempts in em, clear of the shared floor", () => {
		expect(declarations(".stonetop-fight-group-size-count-row")).toMatch(/--group-size-control:\s*2em/);
		// min-height outranks height, so the floor would win at a small text size without this.
		for (const selector of SIZED_IN_EM.keys()) expect(declared(declarations(selector), "min-height")).toBe("0");
	});
});

function declarations(selector) {
	return ownRule(CSS, selector) ?? "";
}
