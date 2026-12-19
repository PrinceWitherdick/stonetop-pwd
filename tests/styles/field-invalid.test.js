// A field that says it is wrong (`aria-invalid="true"`) wears ONE look, from one rule
// (styles/stonetop.css, after the focus-placeholder rule; STYLEGUIDE.md section 7, Fields).
//
// The improvement builder's name and mark fields and the relationship map's chip-image path each
// drew their own, and the two had already drifted apart (a red rule in one, a red rule and an
// outline in the other). A third check written later would have invented a third.

import { describe, expect, it } from "vitest";
import { declared, ownRule, readCss, stripComments } from "../fakes/css.js";

const CSS = stripComments(readCss());
const SHARED = '.stonetop :is(input, select, textarea)[aria-invalid="true"]';

describe("a field marked invalid", () => {
	it("is painted by the one shared rule, in the danger ink", () => {
		const body = ownRule(CSS, SHARED);
		expect(body, "no shared rule").toBeTruthy();
		expect(declared(body, "border-color")).toBe("var(--st-danger-ink)");
		expect(declared(body, "outline")).toBe("1px solid var(--st-danger-ink)");
	});

	it("has no look of a window's own beside it", () => {
		const own = [...CSS.matchAll(/([^{}]*)\{/g)]
			.map(m => m[1].trim())
			.filter(prelude => prelude.includes("aria-invalid") && prelude !== SHARED);
		expect(own).toEqual([]);
	});
});
