import { describe, it, expect } from "vitest";
import { declared, declarations, readCss, readRepo } from "../fakes/css.js";
import { PRINT_WRITTEN_STYLES } from "../../module/print/print-options.js";

/**
 * styles/stonetop-print.css, the print document's own stylesheet (STYLEGUIDE.md section 15).
 *
 * It breaks the main stylesheet's rules on purpose: paper is black on white at a physical size, in
 * the book's faces, in a document that wears no `.stonetop`. So the main guards do not read it,
 * and these hold the rules it has instead. The one that matters most is the first: a browser
 * prints NO background unless its reader ticks "Background graphics", so anything the page needs
 * that is painted as one prints as a hole, and only on paper, where nobody is looking at a diff.
 */

const CSS = readCss("styles/stonetop-print.css");
const MAIN = readCss();

/** The stylesheet with every `@media screen { … }` block taken out: what reaches paper. */
function onPaper(css) {
	let out = "";
	let i = 0;
	for (;;) {
		const at = css.indexOf("@media screen", i);
		if (at === -1) return out + css.slice(i);
		out += css.slice(i, at);
		let depth = 0;
		let j = css.indexOf("{", at);
		for (; j < css.length; j++) {
			if (css[j] === "{") depth++;
			else if (css[j] === "}" && --depth === 0) break;
		}
		i = j + 1;
	}
}

const PAPER = onPaper(CSS);
const rules = css => [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map(m => ({ selector: m[1].trim(), body: m[2] }));

describe("nothing the page needs is a background", () => {
	it("finds the preview block, and rules outside it", () => {
		expect(CSS).toContain("@media screen");
		expect(PAPER.length).toBeLessThan(CSS.length);
		expect(rules(PAPER).length).toBeGreaterThan(60);
	});

	it("paints no background, shadow or mask outside the on-screen preview", () => {
		for (const { selector, body } of rules(PAPER)) {
			expect(/(^|[;\s])(background(-\w+)?|box-shadow|mask(-\w+)?|-webkit-mask(-\w+)?)\s*:/.test(body), selector).toBe(false);
		}
	});

	// A rule finer than a pixel is the one thing drawn as generated content: an empty `::after`
	// with a border on it, scaled (the stylesheet's "Hairlines" says why). Nothing else, so no
	// mark, glyph or picture arrives that way, where a reader cannot see it is missing.
	it("draws nothing as generated content but an empty hairline", () => {
		const generated = rules(PAPER).filter(r => /::?(before|after|marker)\b/.test(r.selector));
		expect(generated.length).toBeGreaterThan(0);
		for (const { selector, body } of generated) {
			expect(/::?(before|marker)\b/.test(selector), selector).toBe(false);
			const content = declared(body, "content");
			if (content !== null) expect(content, selector).toBe('""');
			expect(/(^|[;\s])(list-style(-\w+)?|font(-\w+)?)\s*:|url\(|attr\(|counter\(/.test(body), selector).toBe(false);
		}
	});

	it("sizes every mark the page builders draw", () => {
		for (const kind of ["box", "diamond", "circle", "spiral", "arrow"]) {
			const body = declarations(CSS, `.stonetop-print-mark--${kind}`);
			expect(declared(body, "width"), kind).toMatch(/em\)?$|^var\(--stonetop-print-box\)$/);
			expect(declared(body, "vertical-align"), kind).not.toBeNull();
		}
	});
});

// Blink rounds a border to whole CSS pixels and never below one (0.75pt), so the paper's 0.25pt
// and 0.5pt rules printed at 0.75pt as borders: a printout ruled up to three times as heavy as
// the book. They are 1px borders scaled down by a transform instead, which is not rounded.
describe("the paper's thin rules are hairlines", () => {
	const root = declarations(CSS, ":root");

	it("keeps each thin rule as a scale of a pixel, not a length", () => {
		expect(Number(declared(root, "--stonetop-print-rule-fine")) * 0.75).toBeCloseTo(0.25, 2);
		expect(Number(declared(root, "--stonetop-print-rule")) * 0.75).toBeCloseTo(0.5, 2);
	});

	it("never sets a border's width from a thin rule", () => {
		for (const { selector, body } of rules(PAPER)) {
			expect(/border[\w-]*\s*:[^;]*var\(--stonetop-print-rule/.test(body), selector).toBe(false);
		}
	});

	// Squeezed in depth only, at the length it rules: a line drawn longer and scaled down counted
	// its unscaled length as overflow, and every flow on every page read as too full to hold.
	it("draws a hairline as a pixel's border squeezed in depth, no longer or deeper than the line", () => {
		const base = rules(PAPER).find(r => /::after/.test(r.selector) && declared(r.body, "content") === '""');
		expect(declared(base.body, "transform")).toBe("scaleY(var(--stonetop-print-hair))");
		expect(declared(base.body, "height")).toBe("0");
		expect(declared(base.body, "width")).toBe("100%");
		for (const { selector, body } of rules(PAPER).filter(r => /::after/.test(r.selector))) {
			const width = /border(-(top|bottom|left|right))?-width\s*:\s*([^;]+)/.exec(body)?.[3]?.trim();
			if (width) expect(width, selector).toBe("1px");
		}
	});
});

describe("the print stylesheet stands apart from the game's", () => {
	it("reads none of the game's tokens and none of its scopes", () => {
		expect(CSS).not.toMatch(/var\(--st-|var\(--stonetop-(?!print-)|var\(--font-|var\(--color-/);
		for (const { selector } of rules(CSS)) expect(/(^|[\s,>+~])\.(stonetop|vtt)(?![\w-])/.test(selector), selector).toBe(false);
	});

	it("names every class stonetop-print-<part> or a state, and never the print window's", () => {
		const names = new Set(rules(CSS).flatMap(r => [...r.selector.matchAll(/\.([\w-]+)/g)].map(m => m[1])));
		expect(names.size).toBeGreaterThan(40);
		for (const name of names) {
			expect(/^(stonetop-print-[a-z0-9-]+|is-[a-z-]+)$/.test(name) && !name.startsWith("stonetop-print-dialog"), name).toBe(true);
		}
	});

	it("leaves the game's stylesheet no page class to style, only the window's own", () => {
		const names = new Set([...MAIN.matchAll(/\.(stonetop-print-[\w-]+)/g)].map(m => m[1]));
		expect(names.size).toBeGreaterThan(4);
		for (const name of names) expect(name.startsWith("stonetop-print-dialog"), name).toBe(true);
	});

	// Listed there, core would load it into the game page, where its bare `html, body` rules would
	// take the margin off the whole interface.
	it("is not one of the system's own stylesheets", () => {
		const system = JSON.parse(readRepo("system.json"));
		expect(JSON.stringify(system.styles)).not.toContain("stonetop-print");
	});
});

describe("sizes are physical", () => {
	it("sets type in points and ems, never in rem or px", () => {
		for (const { selector, body } of rules(CSS)) {
			const size = declared(body, "font-size");
			if (size) expect(/^(\d*\.?\d+(em|pt)|var\(--stonetop-print-fs\))$/.test(size), `${selector}: ${size}`).toBe(true);
		}
	});

	// Named sizes with the `landscape` keyword: bare dimensions (11in 8.5in) left the print dialog
	// opening in portrait.
	it("has a landscape page for each paper, edge to edge, with the margin inside it", () => {
		expect(CSS).toMatch(/@page\s*\{[^}]*size:\s*letter landscape;[^}]*margin:\s*0;/);
		expect(CSS).toMatch(/@page stonetop-print-a4\s*\{[^}]*size:\s*A4 landscape;[^}]*margin:\s*0;/);
		expect(declared(declarations(CSS, ".stonetop-print-doc--a4 .stonetop-print-page"), "page")).toBe("stonetop-print-a4");
		const page = declarations(CSS, ".stonetop-print-page");
		expect(declared(page, "width")).toBe("var(--stonetop-print-page-w)");
		expect(declared(page, "height")).toBe("var(--stonetop-print-page-h)");
		expect(declared(page, "break-after")).toBe("page");
	});

	// The fit pass stops shrinking at a floor it can still read (tests/print/print-fit.test.js). A
	// rule that then sets its own words well under the body size takes them below that floor
	// without the fit pass knowing.
	it("sets nothing under 0.9 of the body size", () => {
		const sized = rules(CSS)
			.map(r => ({ selector: r.selector, size: declared(r.body, "font-size") }))
			.filter(r => r.size?.endsWith("em"));
		expect(sized.length).toBeGreaterThan(8);
		for (const { selector, size } of sized) {
			// A sub-heading's note is 0.9em of a 1.05em sub-heading, 0.945 of the body.
			const ofBody = selector === ".stonetop-print-heading--sub .stonetop-print-heading-note" ? parseFloat(size) * 1.05 : parseFloat(size);
			expect(ofBody, selector).toBeGreaterThanOrEqual(0.9);
		}
		expect(declared(declarations(CSS, ".stonetop-print-heading"), "font-size")).toBe("1.48em");
		// Any other heading's note is the body's own size, whatever the heading's.
		expect(declared(declarations(CSS, ".stonetop-print-heading-note"), "font-size")).toBe("var(--stonetop-print-fs)");
	});
});

describe("the fit pass has what it measures", () => {
	it("fills a flow's columns one after another at a fixed height", () => {
		const flow = declarations(CSS, ".stonetop-print-flow");
		expect(declared(flow, "column-fill")).toBe("auto");
		expect(declared(flow, "min-height")).toBe("0");
		expect(declared(flow, "flex")).toBe("1 1 0");
	});

	it("reads each page's body size and line height from the properties the fit pass writes", () => {
		const page = declarations(CSS, ".stonetop-print-page");
		expect(declared(page, "font-size")).toBe("var(--stonetop-print-fs)");
		expect(declared(page, "line-height")).toBe("var(--stonetop-print-lh)");
		const fit = readRepo("module/print/print-fit-dom.js");
		expect(fit).toContain('"--stonetop-print-fs"');
		expect(fit).toContain('"--stonetop-print-lh"');
	});

	// An answer printed in an Introductions question's line to write on fills that line; the blank
	// kept under eight answers pushed a Blessed's steps 6-8 off its back page (2026-12-08).
	it("gives an answered Introductions question no line to write on", () => {
		const open = declared(declarations(CSS, ".stonetop-print-ticks--questions .stonetop-print-tick"), "margin-bottom");
		const answered = declared(declarations(CSS, ".stonetop-print-ticks--questions .stonetop-print-tick.is-answered"), "margin-bottom");
		expect(open).toBe("2.07em");
		expect(answered).toMatch(/var\(--stonetop-print-gap\)/);
		expect(parseFloat(answered.replace(/^calc\(/, ""))).toBeLessThan(1);
	});

	it("keeps the preview's scale on screen", () => {
		expect(PAPER).not.toMatch(/(^|[;{\s])(zoom|transform:\s*scale\(var\(--stonetop-print-zoom)/);
		expect(CSS).toMatch(/transform:\s*scale\(var\(--stonetop-print-zoom\)\)/);
	});

	// A `zoom` changes every length in the document, so each step of a window resize re-laid out
	// every page (~100ms a step, the user's trace of 2026-12-08). The scale is a transform, and its
	// properties are not inherited, so setting them restyles the body alone.
	it("scales the preview without laying it out again", () => {
		expect(CSS).not.toMatch(/(^|[;{\s])zoom\s*:/);
		for (const name of ["--stonetop-print-zoom", "--stonetop-print-doc-height"]) {
			const at = CSS.indexOf(`@property ${name}`);
			expect(at, name).toBeGreaterThan(-1);
			expect(CSS.slice(at, CSS.indexOf("}", at)), name).toMatch(/inherits:\s*false/);
		}
		const window = readRepo("module/print/PrintWindow.js");
		expect(window).toContain('body.style.setProperty("--stonetop-print-zoom"');
		expect(window).not.toContain('documentElement.style.setProperty("--stonetop-print-zoom"');
	});

	// The reader can zoom the pages wider than the frame (PrintWindow's zoom bar). Scaled about the
	// body's middle, their left half would land left of the scroll's start, where nothing reaches it;
	// scaled from the corner and centred by a margin that is none once they are wider, they scroll.
	it("scales the preview from its corner, so pages zoomed wider than the frame scroll to both edges", () => {
		const at = CSS.indexOf("@media screen");
		const screen = CSS.slice(at);
		expect(screen).toMatch(/\.stonetop-print-doc\s*\{[^}]*transform-origin:\s*0 0/);
		expect(screen).toMatch(/\.stonetop-print-doc\s*\{[^}]*max\(0px,/);
		expect(screen).not.toMatch(/overflow-x:\s*hidden/);
	});
});

// What a character wrote prints in the book's face and the style the reader picked in the print
// window, so none of the rules that set it may name italic (or another face) of its own: one that
// did would print italics for a reader who asked for upright, and only on paper.
describe("a character's written words", () => {
	const WRITTEN = [".stonetop-print-written", ".stonetop-print-fill", ".stonetop-print-table td"];

	it("read the book's face and the picked style, and nothing else sets them", () => {
		for (const selector of WRITTEN) {
			for (const { selector: s, body } of rules(CSS).filter(r => r.selector.split(",").map(x => x.trim()).includes(selector))) {
				const style = declared(body, "font-style");
				const family = declared(body, "font-family");
				if (style) expect(style, s).toBe("var(--stonetop-print-written-style)");
				if (family) expect(family, s).toBe("var(--stonetop-print-face)");
			}
		}
		const body = declarations(CSS, ".stonetop-print-written");
		expect(declared(body, "font-style")).toBe("var(--stonetop-print-written-style)");
		expect(declared(body, "font-family")).toBe("var(--stonetop-print-face)");
	});

	it("default to the book's italic, declared where the picking classes are", () => {
		const doc = declarations(CSS, ".stonetop-print-doc");
		expect(declared(doc, "--stonetop-print-written-style")).toBe("italic");
	});

	it("have a class for every style the print window offers", () => {
		for (const value of PRINT_WRITTEN_STYLES.filter(v => v !== "italic")) {
			expect(CSS, value).toContain(`.stonetop-print-doc--written-${value}`);
		}
	});
});
