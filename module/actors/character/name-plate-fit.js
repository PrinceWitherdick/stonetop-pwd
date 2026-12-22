// The character header's name plate, shrunk until it ends on the portrait's bottom edge.
//
// The plate sits under the playbook's title and flavour text, beside a fixed-size portrait. On a
// narrow sheet that text wraps onto more lines, and the plate used to be pushed down past the
// portrait's foot (by 30px at the 800px minimum with a 16px UI font, more for a two-line title).
// So the plate gives up height: first the name shrinks, then, if that is not enough, the
// "I am called..." label moves onto the name's line and the name shrinks further. Past both floors
// the plate stops shrinking and is left to overhang where it overhangs least, so the name stays a
// display name.
//
// The floors live in the stylesheet (on .stonetop-sheet-header); the fitted size is written there
// as a custom property the name's rule reads, with its unfitted 40px as the fallback, so a plate
// that already fits leaves nothing behind. tests/actors/character/name-plate-fit.test.js.

import { largestFitting } from "../../utils/largest-fitting.js";
import { keepNameFitted, releaseNameFit } from "../../utils/sheet-chrome.js";

export const NAME_SIZE_VAR = "--st-pc-name-size";
export const NAME_MIN_VAR = "--st-pc-name-min-size";
export const NAME_INLINE_MIN_VAR = "--st-pc-name-inline-min-size";
export const INLINE_CLASS = "is-name-inline";
const SLOT = "_stonetopNamePlateFit";

/**
 * The largest plate that fits. The sizes form one ladder, roomiest first: the name from `max` down
 * to the stacked floor with the label above it, then from the stacked floor down to the inline
 * floor with the label beside it. Going down it, the plate nearly always only gets shorter, so it
 * is bisected (largestFitting).
 *
 * The inline rungs start at the stacked floor, never back at `max`: the name only grows as the
 * room does, instead of jumping back to full size the moment the label goes inline.
 *
 * Past the last rung nothing fits, and the plate is left where it overhangs least (lowestOverhang).
 * That is not always the last rung: the label beside a read-only name takes its width and can wrap
 * it onto a second line, and the Lightbearer's candle or the Judge's scales hold the row at 50px
 * whatever the name does.
 *
 * @param {object} o
 * @param {number} o.max          the unfitted size
 * @param {number} o.stackedFloor the smallest size with the label above the name
 * @param {number} o.inlineFloor  the smallest size with the label beside it
 * @param {(size: number, inline: boolean) => number} o.overhangAt how far the row ends past the
 *   portrait at that size, in px; zero or less fits
 * @param {{size: number|null, inline: boolean}} [o.last] the last answer, tried first: on a redraw
 *   or the next frame of a drag it nearly always still holds, and two layouts confirm it
 * @returns {{size: number|null, inline: boolean}} `size: null` means it fits unfitted
 */
export function chooseNamePlateFit({ max, stackedFloor, inlineFloor, overhangAt, last = null }) {
	const stackedMin = Math.min(stackedFloor, max);
	const inlineMin = Math.min(inlineFloor, stackedMin);
	const ladder = [];
	for (let size = max; size >= stackedMin; size--) ladder.push({ size, inline: false });
	for (let size = stackedMin; size >= inlineMin; size--) ladder.push({ size, inline: true });
	const from = last?.size == null ? 0 : ladder.findIndex(r => r.size === last.size && r.inline === last.inline);
	const { step, fits } = largestFitting(ladder, ({ size, inline }) => overhangAt(size, inline) <= 0, Math.max(from, 0));
	const rung = fits ? step : lowestOverhang(ladder, overhangAt);
	return rung === ladder[0] ? { size: null, inline: false } : rung;
}

// Two rows within this of each other are the same height: a row's bottom is a sum of line boxes.
const SAME_ROW = 0.5;

/**
 * Where nothing fits, the rung that overhangs least, the largest name of any that tie. The stacked
 * plate is lowest at its floor. The inline plate is lowest at its floor too, but can be as low a
 * few sizes up (a row held by the 50px glyph), so the largest inline rung as low as the floor is
 * found by halving: a smaller name never wraps where a larger one did not. And if the inline plate
 * is no lower than the stacked floor (a name wrapped by the label beside it), the label stays above.
 */
function lowestOverhang(ladder, overhangAt) {
	const inline = ladder.filter(r => r.inline);
	const stackedFloor = ladder[ladder.length - inline.length - 1];
	const least = overhangAt(inline.at(-1).size, true);
	if (overhangAt(stackedFloor.size, false) <= least + SAME_ROW) return stackedFloor;
	// The floor itself is known to qualify, so only the rungs above it are searched.
	const above = largestFitting(inline.slice(0, -1), r => overhangAt(r.size, true) <= least + SAME_ROW);
	return above.fits ? above.step : inline.at(-1);
}

/** Let go of the plate's observer: before each render's fit, and when the sheet closes. */
export function releaseNamePlate(sheet) {
	releaseNameFit(sheet, SLOT);
}

/**
 * Fit the plate on a rendered character sheet, and keep it fitted while the sheet is resized.
 * Call after every render: each one builds a new header, so the last observer is dropped here.
 * @param {Application} sheet  uses `element`; keeps its observer on `_stonetopNamePlateFit`
 */
export function fitNamePlate(sheet) {
	releaseNamePlate(sheet);

	const header = sheet.element?.[0]?.querySelector(".stonetop-sheet-header");
	if (!header) return;
	const clear = () => {
		header.style.removeProperty(NAME_SIZE_VAR);
		header.classList.remove(INLINE_CLASS);
	};

	// The text above the plate is what pushes it down, so with no playbook block (a limited view,
	// or no playbook yet) there is nothing to fit.
	const above = header.querySelector(".stonetop-playbook-block");
	const portrait = header.querySelector(".stonetop-portrait");
	// The row, not the plate: the Lightbearer's candle and the Judge's scales stand beside the
	// plate at a fixed 50px, so the row can be the taller of the two.
	const row = header.querySelector(".stonetop-name-called-row");
	const field = row?.querySelector(".stonetop-name-field");
	if (!above || !portrait || !row || !field) return;

	const apply = (size, inline) => {
		header.style.setProperty(NAME_SIZE_VAR, `${size}px`);
		header.classList.toggle(INLINE_CLASS, inline);
	};

	const refit = () => {
		clear();
		const pic = portrait.getBoundingClientRect();
		// A hidden or minimised sheet measures zero; the observer calls back when it shows again.
		if (!pic.height) return;
		// Sub-pixel: the row's bottom is a sum of line boxes and can land a hair over. The portrait
		// is a fixed size and does not move while the plate is tried at each size.
		const foot = pic.bottom + 0.5;
		const max = parseFloat(getComputedStyle(field).fontSize);
		const style = getComputedStyle(header);
		const stackedFloor = parseFloat(style.getPropertyValue(NAME_MIN_VAR));
		const inlineFloor = parseFloat(style.getPropertyValue(NAME_INLINE_MIN_VAR));
		// No floors declared: leave the name alone rather than shrink it without limit.
		if (!(max > 0) || !(stackedFloor > 0) || !(inlineFloor > 0)) return;
		// The last answer is kept on the sheet, past the render that found it: a redraw (any
		// change to the actor) builds a new header with the same text above the plate.
		const fit = chooseNamePlateFit({
			max, stackedFloor, inlineFloor, last: sheet._stonetopNamePlateLast,
			overhangAt: (s, i) => { apply(s, i); return row.getBoundingClientRect().bottom - foot; },
		});
		sheet._stonetopNamePlateLast = fit;
		if (fit.size === null) clear(); else apply(fit.size, fit.inline);
	};

	// The block above changes height when the window is resized, when the Sheet Text Size changes
	// and when its webfonts arrive, and never because of the plate, so watching it cannot loop.
	// Its width counts too: the read-only name can wrap.
	keepNameFitted(sheet, {
		slot: SLOT, refit, fontEl: field, watch: above,
		sizeKey: () => `${above.offsetWidth}x${above.offsetHeight}`,
	});
}
