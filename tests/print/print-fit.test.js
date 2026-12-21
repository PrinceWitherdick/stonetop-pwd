import { describe, it, expect } from "vitest";
import { CARD_STEPS, FIT_FLOOR, FIT_STEPS, largestFitting } from "../../module/print/print-fit.js";
import { declared, declarations, readCss } from "../fakes/css.js";

// Which size and leading a printed page is set in (module/print/print-fit.js). The measuring needs
// a browser and is checked there (z:/tmp/foundry-verify/print/print-verify.mjs); the choosing
// does not.

describe("FIT_STEPS", () => {
	// The paper's own setting first: ACaslon 8pt on 9.6pt is Libre Caslon 6.75pt at 1.42.
	it("starts at the paper's size and leading", () => {
		expect(FIT_STEPS[0]).toEqual({ size: 6.75, leading: 1.42, air: 1, gap: 1, margin: 27 });
	});

	// The user's order: leading goes before size, and each step holds no less than the one before.
	it("gives up leading before size, and never grows either", () => {
		for (let i = 1; i < FIT_STEPS.length; i++) {
			const [was, now] = [FIT_STEPS[i - 1], FIT_STEPS[i]];
			expect(now.size).toBeLessThanOrEqual(was.size);
			expect(now.leading).toBeLessThanOrEqual(was.leading);
			expect(now.air).toBeLessThanOrEqual(was.air);
			expect(now.gap).toBeLessThanOrEqual(was.gap);
			expect(now.margin).toBeLessThanOrEqual(was.margin);
			// The space between moves goes last of all, once the floor is reached.
			if (now.gap < was.gap) expect(was.size).toBe(FIT_FLOOR);
			// Size goes only once the leading is as tight as it gets.
			if (now.size < was.size) expect(was.leading).toBe(Math.min(...FIT_STEPS.map(s => s.leading)));
			// The margin goes only once the book's sizes are spent: the book's 7.7pt, 6.5pt here.
			if (now.margin < was.margin) expect(was.size).toBe(6.5);
		}
	});

	// A printout nobody can read is worse than one that runs on to another page. 6.25pt is the
	// user's call (2026-12-08), over a move or two alone on a continuation page.
	it("keeps the floor at a size that is still read", () => {
		expect(FIT_FLOOR).toBeGreaterThanOrEqual(6.25);
		expect(Math.min(...FIT_STEPS.map(s => s.leading))).toBeGreaterThanOrEqual(1.2);
	});

	it("starts where the stylesheet starts, so the first layout is not thrown away", () => {
		const root = declarations(readCss("styles/stonetop-print.css"), ":root");
		expect(declared(root, "--stonetop-print-fs")).toBe(`${FIT_STEPS[0].size}pt`);
		expect(declared(root, "--stonetop-print-lh")).toBe(String(FIT_STEPS[0].leading));
		expect(declared(root, "--stonetop-print-margin")).toBe(`${FIT_STEPS[0].margin}pt`);
	});

	// A home printer reaches about a quarter inch from the paper's edge, and no nearer.
	it("never narrows the margin past a printer's reach", () => {
		expect(Math.min(...FIT_STEPS.map(s => s.margin))).toBeGreaterThanOrEqual(18);
	});

	// tests/fixtures/print/card-sizes.json was measured at these steps; a card that needs less
	// room is dealt a bigger card, never a smaller type.
	it("fits a card at the book's sizes only", () => {
		expect(CARD_STEPS.at(-1)).toEqual({ size: 6.5, leading: 1.24, air: 0, gap: 0.5, margin: 27 });
		expect(Math.min(...CARD_STEPS.map(s => s.size))).toBe(6.5);
	});
});

describe("largestFitting", () => {
	const steps = FIT_STEPS;
	/** A page that holds its words from the `from`th step on. */
	const probe = from => { const tried = []; return { tried, fits: s => { tried.push(s); return steps.indexOf(s) >= from; } }; };

	it("keeps the first step when the page holds its words there", () => {
		const { tried, fits } = probe(0);
		expect(largestFitting(steps, fits)).toEqual({ step: steps[0], fits: true });
		expect(tried).toEqual([steps[0]]);
	});

	it.each(steps.map((_, i) => i).slice(1))("finds step %i when that is the first that fits", from => {
		expect(largestFitting(steps, probe(from).fits)).toEqual({ step: steps[from], fits: true });
	});

	it("answers the last step and says it does not fit, for the caller to continue on a new page", () => {
		expect(largestFitting(steps, probe(steps.length).fits)).toEqual({ step: steps.at(-1), fits: false });
	});

	// Each probe is a whole layout of the page.
	it("lays the page out once when it fits, and no more than four times in all", () => {
		for (let from = 0; from <= steps.length; from++) {
			const { tried, fits } = probe(from);
			largestFitting(steps, fits);
			expect(tried.length).toBeLessThanOrEqual(4);
		}
	});

	// A caller that refits on every frame starts from its last answer: two probes when it holds.
	it("confirms a starting step in two probes, and still finds the answer when it has moved", () => {
		for (let at = 1; at < steps.length; at++) {
			const { tried, fits } = probe(at);
			expect(largestFitting(steps, fits, at)).toEqual({ step: steps[at], fits: true });
			expect(tried).toEqual([steps[at], steps[at - 1]]);
			for (let from = 0; from <= steps.length; from++) {
				expect(largestFitting(steps, probe(at).fits, from), `answer ${at} from ${from}`).toEqual({ step: steps[at], fits: true });
			}
		}
		expect(largestFitting(steps, probe(steps.length).fits, 3)).toEqual({ step: steps.at(-1), fits: false });
	});

	it("has nothing to say about no steps", () => {
		expect(largestFitting([], () => true)).toEqual({ step: null, fits: false });
	});
});
