// How a printed page is made to hold its words: the settings it may be set in, and which of them
// to use. PURE, so the choice is tested without a browser (tests/print/print-fit.test.js); the
// measuring is print-fit-dom.js.
//
// The paper playbook was fitted by hand, one playbook at a time. Ours is fitted per character,
// because a character brings words of its own: answers, written-in instincts, moves from another
// playbook, a homebrew playbook with twice the moves.

/**
 * The settings to try, roomiest first: a body size in points and a line height (unitless, of
 * that size). Each holds at least as much as the one before it.
 *
 * The first is the paper's. The book sets Adobe Caslon Pro at 8pt on a 9.6pt line; Libre Caslon
 * Text, which we print in, is wider and taller for its size, and at 6.75pt matches the book's 8pt
 * in both the width of a line and the height of a capital (measured over the Blessed's two pages).
 * 9.6 / 6.75 is the 1.42.
 *
 * A page that will not hold its words gives up leading first, which a reader barely sees, then
 * size, to 6.5pt (about the book's 7.7pt). Past that it gives up the paper's margin, to 18pt (a
 * quarter inch, which a home printer still reaches), which is room for a move more on each half. Then size again, to
 * a floor of 6.25pt (about the book's 7.4pt): below it the page is no longer read, so past it the
 * words run on to another page instead. The user's call (2026-12-08): a move or two alone on a
 * continuation page is worse than smaller type and narrower margins.
 *
 * `air` goes with the leading: the share of the paper's extra space under a heading's bar and
 * round the spread's Stats frames that a step keeps (--stonetop-print-air, styles/stonetop-print.css). The book's spacing
 * at the book's size; none once the leading is tight, so a long list of moves is not sent to
 * another page for the sake of a few points over the Moves bar.
 *
 * `gap` is the share of the paper's space between one move, entry or Introductions step and the
 * next that a step keeps (--stonetop-print-gap). All of it until the floor; then a last step
 * halves it, so that a spread a move too long keeps the move rather than sending it alone to a
 * continuation page. A page that fitted before is set as it was.
 *
 * `margin` is the page's margin in points (--stonetop-print-margin), the paper's 27pt until the
 * leading and the book's sizes are spent. It is the page's, so a page whose halves are fitted
 * apart takes the narrowest either asks for (print-fit-dom.js#fitPage).
 */
const BOOK_STEPS = [
	{ size: 6.75, leading: 1.42, air: 1, gap: 1, margin: 27 },
	{ size: 6.75, leading: 1.36, air: 1, gap: 1, margin: 27 },
	{ size: 6.75, leading: 1.3, air: 0.5, gap: 1, margin: 27 },
	{ size: 6.75, leading: 1.24, air: 0, gap: 1, margin: 27 },
	{ size: 6.5, leading: 1.24, air: 0, gap: 1, margin: 27 },
];

/** A page's steps: the book's, then its margin, then 6.25pt. */
export const FIT_STEPS = Object.freeze([
	...BOOK_STEPS,
	{ size: 6.5, leading: 1.24, air: 0, gap: 1, margin: 18 },
	{ size: 6.25, leading: 1.24, air: 0, gap: 1, margin: 18 },
	{ size: 6.25, leading: 1.24, air: 0, gap: 0.5, margin: 18 },
].map(Object.freeze));

/**
 * The steps a card's face is fitted at. A card has no margin of its own to give up and no page to
 * run on to: one that does not fit at 6.5pt is dealt a bigger card instead
 * (card-pages.js#CARD_SIZES), measured at these steps (tests/fixtures/print/card-sizes.json).
 */
export const CARD_STEPS = Object.freeze([
	...BOOK_STEPS,
	{ size: 6.5, leading: 1.24, air: 0, gap: 0.5, margin: 27 },
].map(Object.freeze));

/** The smallest body size a page is set in. */
export const FIT_FLOOR = FIT_STEPS.at(-1).size;

/**
 * The roomiest step the page holds.
 *
 * `fits(step)` lays the page out at that step and says whether everything is on it. A later step
 * never holds less, so the answer is found by halving: four layouts at most for FIT_STEPS' eight,
 * and one for a page that fits as it stands, which is nearly all of them.
 *
 * @param {object[]} steps  roomiest first (FIT_STEPS)
 * @param {(step: object) => boolean} fits
 * @returns {{step: object|null, fits: boolean}} the step to leave the page at, and whether it
 *   holds everything there. `fits: false` only at the last step: the caller continues on a new page.
 */
export function largestFitting(steps, fits) {
	if (!steps.length) return { step: null, fits: false };
	if (fits(steps[0])) return { step: steps[0], fits: true };
	// steps[lo] does not fit. steps[hi] does, or hi is past the end and nothing has yet.
	let lo = 0;
	let hi = steps.length;
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1;
		if (fits(steps[mid])) hi = mid; else lo = mid;
	}
	return hi < steps.length ? { step: steps[hi], fits: true } : { step: steps.at(-1), fits: false };
}
