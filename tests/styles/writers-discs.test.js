// Who else is writing in a note written together (styles/stonetop.css, after the notes editor box;
// module/utils/writing.js).
//
// Core draws each writer as a disc of their own colour, lettered in black at 10px. A dark colour
// swallows the letter, the dark pages lose it altogether, and 10px is under the floor. So the page's
// own surface is laid over the disc's middle, the colour is left as a ring, and the letter is in
// the page's ink at the floor size. Each of those is one declaration, and losing any one of them
// puts an unreadable letter back with nothing logged.

import { describe, expect, it } from "vitest";
import { declared, ownRule, readCss, stripComments } from "../fakes/css.js";

const CSS = stripComments(readCss());
const DISC = ".stonetop prose-mirror.collaborating menu .concurrent-users .scene-player";

describe("a writer's disc", () => {
	const body = ownRule(CSS, DISC);

	it("is lettered in the page's ink, at the floor size, in the sheet's face", () => {
		expect(body, "no rule for the disc").toBeTruthy();
		expect(declared(body, "color")).toBe("var(--st-text)");
		expect(declared(body, "font-size")).toBe("var(--st-fs-floor)");
		expect(declared(body, "font-family")).toBe("var(--font-stonetop)");
	});

	it("lays the page's own surface over the colour core set inline, leaving a ring", () => {
		const image = declared(body, "background-image");
		expect(image).toContain("var(--st-surface)");
		expect(image).toContain("transparent");
		// The colour is an inline style, so nothing less than this reaches it.
		expect(image).toMatch(/!important$/);
	});

	it("grows with the reader's text size, so the letter never outruns it", () => {
		for (const prop of ["width", "height", "line-height"]) {
			expect(declared(body, prop), prop).toContain("var(--stonetop-font-scale, 1)");
		}
	});
});
