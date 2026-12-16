import { describe, it, expect } from "vitest";
import { declared, ownRule, readCss } from "../fakes/css.js";

/**
 * RULE: the player's note on an arcanum card (A6) sits as far in from the card's sides as the card's
 * text does. The note is a child of the card itself, not of `.stonetop-arcanum-body`, so it gets none
 * of the body's side padding: without its own, its dashed rule and text ran into the card's border.
 * Its bottom padding keeps it off the footer's rule.
 */
const CSS = readCss();
const sides = padding => {
	const [top, right = top, , left = right] = padding.split(" ");
	return { top, right, left };
};

describe("an arcanum card's note", () => {
	it("repeats the card body's side padding", () => {
		const body = sides(declared(ownRule(CSS, ".stonetop-arcanum-body"), "padding"));
		const notes = declared(ownRule(CSS, ".stonetop-arcanum-notes"), "padding");
		expect(notes).not.toBeNull();
		const own = sides(notes);
		expect({ left: own.left, right: own.right }).toEqual({ left: body.left, right: body.right });
	});
});
