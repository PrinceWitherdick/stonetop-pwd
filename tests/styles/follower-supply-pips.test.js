import { describe, it, expect } from "vitest";
import { readCss, ownRule } from "../fakes/css.js";

/**
 * The pips under a follower's ticked supplies line (follower-supplies.js): a pip per use of its ◇, and a ◇ per
 * member on a custom group's line.
 *
 * THE LINE TAKES THE WHOLE ROW. The gear list is a grid of narrow columns, and a ◇ of 4+Prosperity pips beside the
 * name overflows one, so the card's `overflow: hidden` cut the last pips off.
 *
 * EACH ◇ WRAPS AS A WHOLE. A group's line holds several ◇; a flex row that wrapped pip by pip split one ◇ across two
 * lines, and the uses no longer read as sets of the crew's grid.
 */

const CSS = readCss();

describe("a follower's supplies pips", () => {
	it("give the supplies line the whole row of the gear grid", () => {
		expect(ownRule(CSS, ".stonetop-follower-gear-item:has(.stonetop-follower-supply-pips)")).toMatch(/grid-column:\s*1\s*\/\s*-1/);
	});

	it("wrap ◇ by ◇, never inside one", () => {
		const row = ownRule(CSS, ".stonetop-follower-supply-pips");
		expect(row).toMatch(/display:\s*flex/);
		expect(row).toMatch(/flex-wrap:\s*wrap/);
		expect(ownRule(CSS, ".stonetop-follower-supply-pips > .stonetop-crew-supply-set")).toMatch(/flex:\s*none/);
	});
});
