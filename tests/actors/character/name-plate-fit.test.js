import { describe, it, expect, afterEach } from "vitest";
import { Window } from "happy-dom";
import { readRepo, readCss, declarations } from "../../fakes/css.js";
import {
	chooseNamePlateFit, fitNamePlate,
	NAME_SIZE_VAR, NAME_MIN_VAR, NAME_INLINE_MIN_VAR, INLINE_CLASS,
} from "../../../module/actors/character/name-plate-fit.js";

// The character header's name plate shrinks until it ends on the portrait's bottom edge, because a
// narrow sheet wraps the playbook's flavour text above it onto more lines and used to push the plate
// out under the portrait (name-plate-fit.js). What breaks is silent every way:
//
//  • the fit writes --st-pc-name-size and toggles .is-name-inline on the header; if the stylesheet
//    stops reading either, a good size is computed and nothing uses it.
//  • the floors are read back OUT of the CSS. Missing, the fit leaves the name at 40px: the
//    overhang it exists to remove.
//  • the order of the two steps: the label goes inline only once the name is at its stacked floor,
//    and the inline name never grows past that floor, so the name only ever gets smaller as the
//    room shrinks, instead of jumping back to 40px when the label moves.

const CSS = readCss();
const SHEET = readRepo("module/actors/character/StonetopCharacterSheet.js");
const block = selector => declarations(CSS, selector);

// A plate modelled on the real one: a 14px label row above a line 1.1× the name, plus 17px of
// padding and frame. The label beside the name drops the label row.
const plateHeight = (size, inline) => (inline ? 0 : 14) + size * 1.1 + 17;
const overhangWithin = (room, height = plateHeight) => (size, inline) => height(size, inline) - room;
const FLOORS = { max: 40, stackedFloor: 28, inlineFloor: 24 };

describe("chooseNamePlateFit", () => {
	it("leaves a plate that already fits unfitted", () => {
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(80) })).toEqual({ size: null, inline: false });
	});

	it("shrinks the name first, keeping the label above it", () => {
		// 70px of room: 14 + 1.1s + 17 <= 70 → s <= 35.45.
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(70) })).toEqual({ size: 35, inline: false });
	});

	it("moves the label beside the name only once the stacked floor is not enough", () => {
		// 55px: stacked needs s <= 21.8 (below 28); inline fits up to 34, but is held at 28.
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(55) })).toEqual({ size: 28, inline: true });
		// 50px: inline needs s <= 30 → still 28; 45px: s <= 25.45 → 25.
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(45) })).toEqual({ size: 25, inline: true });
	});

	it("stops at the inline floor and lets the plate overhang", () => {
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(20) })).toEqual({ size: 24, inline: true });
	});

	// The label beside a read-only name takes its width, and a name on one line stacked can wrap
	// to two inline. Left at the inline floor, the plate would end lower than it began.
	it("keeps the label above when the name beside it wraps and nothing fits", () => {
		const wrapsInline = (size, inline) => inline ? size * 1.1 * 2 + 17 : plateHeight(size, false);
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(40, wrapsInline) })).toEqual({ size: 28, inline: false });
	});

	// The Lightbearer's candle and the Judge's scales stand in the row at 50px. Once the plate is
	// shorter than that, a smaller name no longer lowers the row, so it is not made smaller.
	it("does not shrink the name past where it stops lowering the row", () => {
		const besideGlyph = (size, inline) => Math.max(plateHeight(size, inline), 50);
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(45, besideGlyph) })).toEqual({ size: 28, inline: true });
		// The inline plate passes 50px above 30: a row that size still comes down with the name.
		const tallGlyph = (size, inline) => Math.max(plateHeight(size, inline), 44);
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(40, tallGlyph) })).toEqual({ size: 25, inline: true });
	});

	it("confirms the last answer in two layouts when it still holds, and finds the new one when not", () => {
		for (const room of [70, 55, 45]) {
			const last = chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(room) });
			let probes = 0;
			const overhangAt = (s, i) => { probes++; return overhangWithin(room)(s, i); };
			expect(chooseNamePlateFit({ ...FLOORS, overhangAt, last }), `at ${room}px`).toEqual(last);
			expect(probes, `at ${room}px`).toBeLessThanOrEqual(2);
		}
		// Overhanging, the least overhang is measured again: the floors and a halving of the five
		// inline rungs.
		const over = chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(20) });
		let probes = 0;
		const overhangAt = (s, i) => { probes++; return overhangWithin(20)(s, i); };
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt, last: over })).toEqual(over);
		expect(probes).toBeLessThanOrEqual(6);
		const tight = chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(45) });
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(70), last: tight })).toEqual({ size: 35, inline: false });
		expect(chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(80), last: tight })).toEqual({ size: null, inline: false });
	});

	it("never grows the name as the room shrinks", () => {
		let last = Infinity;
		for (let room = 90; room >= 20; room -= 0.5) {
			const { size } = chooseNamePlateFit({ ...FLOORS, overhangAt: overhangWithin(room) });
			const s = size ?? FLOORS.max;
			expect(s, `at ${room}px of room`).toBeLessThanOrEqual(last);
			last = s;
		}
	});
});

describe("fitNamePlate on a header", () => {
	const saved = {};
	afterEach(() => {
		for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
	});

	/** A header whose row ends `rowTop + plateHeight(size, inline)`, with a portrait ending at 200. */
	const build = ({ rowTop, withBlock = true }) => {
		const win = new Window();
		const doc = win.document;
		doc.body.innerHTML = `<div class="app"><div class="stonetop-sheet-header">
			<img class="stonetop-portrait">
			<div class="sheet-header__fields">
				${withBlock ? `<div class="stonetop-playbook-block"></div>` : ""}
				<div class="stonetop-name-called-row"><span class="stonetop-name-field">Elowen</span></div>
			</div></div></div>`;
		const header = doc.querySelector(".stonetop-sheet-header");
		const sizeNow = () => parseFloat(header.style.getPropertyValue(NAME_SIZE_VAR)) || 40;
		const rect = (top, bottom) => ({ top, bottom, height: bottom - top, left: 0, right: 0, width: 0 });
		doc.querySelector(".stonetop-portrait").getBoundingClientRect = () => rect(20, 200);
		doc.querySelector(".stonetop-name-called-row").getBoundingClientRect =
			() => rect(rowTop, rowTop + plateHeight(sizeNow(), header.classList.contains(INLINE_CLASS)));
		for (const k of ["getComputedStyle", "ResizeObserver", "document"]) if (!(k in saved)) saved[k] = globalThis[k];
		globalThis.getComputedStyle = el => el.classList.contains("stonetop-name-field")
			? { fontSize: "40px" }
			: { getPropertyValue: name => ({ [NAME_MIN_VAR]: "28px", [NAME_INLINE_MIN_VAR]: "24px" })[name] ?? "" };
		const observed = [];
		globalThis.ResizeObserver = class { observe(el) { observed.push(el); } disconnect() { this.gone = true; } };
		return { sheet: { element: [doc.querySelector(".app")] }, header, observed };
	};

	it("writes nothing when the plate already ends on the portrait", () => {
		const { sheet, header } = build({ rowTop: 110 });
		fitNamePlate(sheet);
		expect(header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("");
		expect(header.classList.contains(INLINE_CLASS)).toBe(false);
	});

	it("writes the fitted size, and the inline class when it took that step", () => {
		const a = build({ rowTop: 130 });  // 70px of room → 35px, stacked
		fitNamePlate(a.sheet);
		expect(a.header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("35px");
		expect(a.header.classList.contains(INLINE_CLASS)).toBe(false);

		const b = build({ rowTop: 155 });  // 45px → 25px, inline
		fitNamePlate(b.sheet);
		expect(b.header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("25px");
		expect(b.header.classList.contains(INLINE_CLASS)).toBe(true);
	});

	it("watches the text above the plate, and drops the last render's watcher", () => {
		const { sheet, header, observed } = build({ rowTop: 130 });
		fitNamePlate(sheet);
		expect(observed).toEqual([header.querySelector(".stonetop-playbook-block")]);
		const first = sheet._stonetopNamePlateFit;
		fitNamePlate(sheet);
		expect(first.gone).toBe(true);
	});

	// The name is set in a webfont, and a plate measured before it arrives is measured in the
	// fallback (sheet-chrome.js#keepNameFitted, shared with the NPC and monster headers).
	it("fits again once the name's webfont is in, and only once", async () => {
		const { sheet, header } = build({ rowTop: 130 });
		let ready;
		globalThis.document = { fonts: { check: () => false, status: "loading", ready: new Promise(r => { ready = r; }) } };
		fitNamePlate(sheet);
		expect(header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("35px");
		header.style.setProperty(NAME_SIZE_VAR, "1px");  // stands in for a fit made in the fallback face
		ready();
		await new Promise(r => setTimeout(r, 0));
		expect(header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("35px");
	});

	it("does nothing with no playbook block above the plate", () => {
		const { sheet, header } = build({ rowTop: 190, withBlock: false });
		fitNamePlate(sheet);
		expect(header.style.getPropertyValue(NAME_SIZE_VAR)).toBe("");
		expect(sheet._stonetopNamePlateFit).toBeNull();
	});
});

describe("the stylesheet and the sheet hold up their end", () => {
	// That the name's rule reads the fitted size, with 40px as the fallback, is held by
	// tests/styles/name-plate-font-scale.test.js.

	it("declares both floors on the header the fit reads them from", () => {
		const header = block(".stonetop-sheet-header");
		expect(header).toMatch(new RegExp(`${NAME_MIN_VAR}:\\s*var\\(--st-fs-name-floor\\)`));
		expect(header).toMatch(new RegExp(`${NAME_INLINE_MIN_VAR}:\\s*var\\(--st-fs-name-inline-floor\\)`));
	});

	it("puts the label on the name's line under the inline class", () => {
		const rule = block(`.stonetop-sheet-header.${INLINE_CLASS} .stonetop-name-called-inner`);
		expect(rule).toMatch(/display:\s*flex/);
		expect(rule).toMatch(/align-items:\s*baseline/);
		// One line, so the padding is split evenly. The stacked plate's 4px over 7px, left in
		// place, sat the name's capitals ~2.5px high (measured with the text-centring audit at
		// 1x/1.25x/1.5x; evened, within 1px). Same sum, so the plate shrinks by the label alone.
		expect(rule).toMatch(/padding-top:\s*5\.5px/);
		expect(rule).toMatch(/padding-bottom:\s*5\.5px/);
	});

	// Height above the plate is what the plate pays for. These two were slack: a filled title row
	// held to the empty drop box's 48px (its line is 42px), and the flavour text's bottom margin
	// stacked on the column's own 4px gap. Together, the 10px that kept a 40px name from fitting
	// at 960px and wider with a 16px UI font.
	it("keeps the space above the plate to what it needs", () => {
		expect(block(".stonetop-playbook-drop-zone")).not.toMatch(/min-height/);
		expect(block(".stonetop-playbook-drop-zone.empty")).toMatch(/min-height:\s*48px/);
		expect(block(".stonetop-playbook-description")).toMatch(/margin:\s*4px 0 0;/);
	});

	it("fits on every render and lets go of the observer on close", () => {
		expect(SHEET).toContain("fitNamePlate(this);");
		expect(SHEET).toMatch(/async close\(options\)\s*\{[\s\S]*?releaseNamePlate\(this\)/);
	});
});
