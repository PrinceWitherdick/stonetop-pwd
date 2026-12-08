import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { declarations, declared, readCss } from "../fakes/css.js";

/**
 * Libre Caslon Text's line box, centred on its capitals in the font itself.
 *
 * The face ships ascent 970 / descent 260 (upm 1000) with an 'H' 781.25 tall, so a line box's middle
 * sat 0.036em above the middle of the capitals and every box that centres a line box (buttons, inputs,
 * icon rows) showed its words high. It was patched element by element with 0.048em lifts. The fix now
 * lives in every Libre Caslon Text @font-face: ascent-override / descent-override keep the sum (so no
 * `line-height: normal` box changes height) and make ascent - descent equal the H's height.
 *
 * Measured offline (core foundry2.css + stonetop.css, Chromium): a flex-centred `line-height: normal`
 * line across 10-24px went from 0.61px high on average to 0.03px; the native Dialog footer buttons from
 * up to 1.77px high to within 0.4px; no text-centring audit finding left at roots 12-24.
 */

const CSS = readCss();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// The H's height in font units, as Chromium measures it (canvas actualBoundingBoxAscent at 1000px).
const H_HEIGHT = 781.25;

const caslonFaces = [...CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)]
	.map(m => m[1])
	.filter(body => /font-family:\s*"Libre Caslon Text"/.test(body));

/** hhea ascent, descent (positive) and unitsPerEm, read from the TTF itself. */
function vertical(file) {
	const b = fs.readFileSync(file);
	const tables = {};
	for (let i = 0; i < b.readUInt16BE(4); i++) {
		const o = 12 + i * 16;
		tables[b.toString("latin1", o, o + 4)] = b.readUInt32BE(o + 8);
	}
	return { upm: b.readUInt16BE(tables.head + 18), ascent: b.readInt16BE(tables.hhea + 4), descent: -b.readInt16BE(tables.hhea + 6) };
}

const percent = (body, prop) => parseFloat(declared(body, prop));

describe("the Libre Caslon Text @font-face rules", () => {
	it("are all found (regular, bold, italic and the upright-bracket italic)", () => {
		expect(caslonFaces).toHaveLength(4);
	});

	it.each(caslonFaces.map((body, i) => [i, body]))("face %i centres its line box on its capitals", (_, body) => {
		const file = body.match(/url\("\.\.\/([^"]+)"\)/)[1];
		const { upm, ascent, descent } = vertical(path.join(ROOT, file));
		const a = percent(body, "ascent-override");
		const d = percent(body, "descent-override");
		// Same total height as the file's own metrics, so line-height: normal boxes keep their size.
		expect(a + d).toBeCloseTo(((ascent + descent) / upm) * 100, 6);
		// Ascent minus descent is the capital H, so the line box's middle is the capitals' middle.
		expect(a - d).toBeCloseTo((H_HEIGHT / upm) * 100, 6);
	});
});

// IM Fell English, the same fix (2026-11-11). Both files: ascent 1854, descent 744 (upm 2048), and
// Chromium draws the H 0.6875em tall, so a line box's middle sat 0.073em under the capitals' middle and
// every flex-centred button showed its words 1.5-2px high at a 20px UI font. Measured after, with
// caps-nudge-probe.mjs: a line-height: normal row's caps 0.002em from its middle (were 0.081em).
const IM_FELL_H_EM = 0.6875;
const fellFaces = [...CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)]
	.map(m => m[1])
	.filter(body => /font-family:\s*"IM Fell English"/.test(body));

describe("the IM Fell English @font-face rules", () => {
	it("are all found (regular, italic and the upright-bracket italic)", () => {
		expect(fellFaces).toHaveLength(3);
	});

	it.each(fellFaces.map((body, i) => [i, body]))("face %i centres its line box on its capitals", (_, body) => {
		const file = body.match(/url\("\.\.\/([^"]+)"\)/)[1];
		const { upm, ascent, descent } = vertical(path.join(ROOT, file));
		const a = percent(body, "ascent-override");
		const d = percent(body, "descent-override");
		expect(a + d).toBeCloseTo(((ascent + descent) / upm) * 100, 6);
		expect(a - d).toBeCloseTo(IM_FELL_H_EM * 100, 6);
	});

	it("no longer needs the deep caps nudge it carried before (settings.js)", () => {
		const settings = fs.readFileSync(path.join(ROOT, "module/settings.js"), "utf8");
		expect(settings).toMatch(/"im-fell-english":\s*"0\.012em"/);
	});
});

// The print document (styles/stonetop-print.css) is a page of its own, so it registers the faces
// again. A second registration with the file's own metrics would put a tick box beside high words
// on paper, where nobody measures.
const PRINT_CSS = readCss("styles/stonetop-print.css");
const printFaces = family => [...PRINT_CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)]
	.map(m => m[1])
	.filter(body => new RegExp(String.raw`font-family:\s*"${family}"`).test(body));

describe("the print stylesheet's faces", () => {
	it("registers Libre Caslon Text as the main stylesheet does, override for override", () => {
		const pairs = faces => faces.map(body => [
			body.match(/url\("\.\.\/([^"]+)"\)/)[1], declared(body, "font-weight"), declared(body, "font-style"),
			declared(body, "unicode-range"), declared(body, "ascent-override"), declared(body, "descent-override"),
		].join(" | "));
		expect(pairs(caslonFaces)).toHaveLength(4);
		expect(pairs(printFaces("Libre Caslon Text"))).toEqual(pairs(caslonFaces));
	});

	// Avara is balanced HERE and not in the main stylesheet, where its titles carry lifts of their
	// own. Ascent 840, descent 320 (upm 1000), and Chromium draws the H 812.5 tall.
	it("centres Avara's line box on its capitals, keeping its height", () => {
		const faces = printFaces("Avara");
		expect(faces).toHaveLength(2);
		for (const body of faces) {
			const a = percent(body, "ascent-override");
			const d = percent(body, "descent-override");
			expect(a + d).toBeCloseTo(116, 6);
			expect(a - d).toBeCloseTo(81.25, 6);
		}
	});

	it("leaves no face to arrive late: a page fitted in a fallback face overflows in the real one", () => {
		const all = [...PRINT_CSS.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]);
		expect(all.length).toBeGreaterThan(5);
		for (const body of all) expect(declared(body, "font-display")).toBe("block");
	});
});

// A face that covers only the brackets (the upright-bracket italics) and is the ONLY face its family
// has at that weight and style IS that weight and style: every other letter is outside its range and
// falls through to the next family. Libre Caslon has no bold italic, so a bold-italic bracket face
// sent every move trigger to the fallback (the printed PDF named Georgia-BoldItalic; the game page,
// measured in Chromium, drew Signika); Avara has no italic, so its bracket faces sent every italic
// Avara word there too. A bracket face only ever sits beside a real face of its weight and style.
describe("an upright-bracket face", () => {
	const faceRules = css => [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]).map(body => ({
		family: declared(body, "font-family"), weight: declared(body, "font-weight"),
		style: declared(body, "font-style"), ranged: !!declared(body, "unicode-range"),
	}));
	it.each([["styles/stonetop.css", CSS], ["styles/stonetop-print.css", PRINT_CSS]])("in %s has a whole face of its weight and style beside it", (_, css) => {
		const rules = faceRules(css);
		const ranged = rules.filter(r => r.ranged);
		expect(ranged.length).toBeGreaterThan(0);
		for (const r of ranged) {
			const whole = rules.some(w => !w.ranged && w.family === r.family && w.weight === r.weight && w.style === r.style);
			expect(whole, `${r.family} ${r.weight} ${r.style}`).toBe(true);
		}
	});
});

describe("what used to compensate for the old metrics", () => {
	it("no longer lifts the Welcome create label or the relationship map's tool labels by hand", () => {
		expect(CSS).not.toContain("--st-relmap-ink-lift");
		expect(declared(declarations(CSS, ".stonetop-welcome-create-label"), "top")).toBeNull();
	});

	it("leaves the roll-mode radio level with its label, and core's 2px drop zeroed", () => {
		expect(declared(declarations(CSS, ".stonetop-roll-mode-option input"), "top")).toBe("0");
	});

	it("gives the native Dialog footer labels no leading for Blink to floor", () => {
		// A bare text node in a flex button cannot be trimmed; with no leading its line box is the
		// font's own, which the @font-face centres. A number here left labels up to 1px high.
		expect(declared(declarations(CSS, ".vtt .stonetop.dialog .dialog-buttons button"), "line-height")).toBe("normal");
	});
});
