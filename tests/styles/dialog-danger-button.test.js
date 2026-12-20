import { describe, it, expect } from "vitest";
import { readCss, readRepo, stripComments } from "../fakes/css.js";

// THE RED CONFIRM, and the two things about it that fail silently.
//
// A Stonetop dialog paints EVERY button in its body as the slate primary pill — one rule, near the
// top of the stylesheet, scoped to `.stonetop-themed` window content. That is right for a confirm
// and wrong for the one confirm that destroys work nobody can get back: deleting a relationship
// map page takes its whole cast and every line drawn between them, and beside a plain "Keep this
// page" the two buttons looked identical.
//
// ⚠ WHY THIS FILE EXISTS. Both halves of the fix are invisible when they break.
//
// The CSS half is decided by ORDER. The slate rule is (0,4,1) and the danger rule matches it
// exactly, so the danger rule only wins because it sits later in the file. Move it up — sorting
// the stylesheet, or filing it beside the other `--danger` buttons a few thousand lines down and
// then moving THOSE — and the button goes back to slate with nothing logged.
//
// The JS half is a string. DialogV2 sets a footer button's className verbatim from `class` in its
// config; misspell it and the button renders perfectly, in slate, and no test that checks the
// dialog's behaviour notices.

const CSS = readCss();

const SLATE = ":is(.application, .window-app).stonetop-themed .window-content button:not([type=checkbox])";
const DANGER = "button.stonetop-dialog-btn--danger";

describe("the destructive confirm in a Stonetop dialog", () => {
	it("is painted from the red family, not by a colour typed at the rule", () => {
		const at = CSS.indexOf(DANGER);
		expect(at).toBeGreaterThan(-1);
		const body = CSS.slice(CSS.indexOf("{", at), CSS.indexOf("}", at));
		// The same three tokens every other destructive control in the system reads. Named
		// rather than spelled: the high-contrast mode re-points these, and a literal would
		// leave this one button behind at 4-point-something to one.
		expect(body).toMatch(/background:\s*var\(--st-red-bg\)/);
		expect(body).toMatch(/border:\s*1px solid var\(--st-red-border\)/);
		expect(body).toMatch(/color:\s*var\(--st-red-text\)/);
	});

	it("says so on hover too", () => {
		expect(CSS).toContain(`${DANGER}:hover`);
		const at = CSS.indexOf(`${DANGER}:hover`);
		const body = CSS.slice(CSS.indexOf("{", at), CSS.indexOf("}", at));
		// Border and ink restated, not just the fill: the slate hover rule above sets its own
		// border-color, and inheriting THAT under a red fill is the one combination neither
		// palette accounts for.
		expect(body).toMatch(/background:\s*var\(--st-red-bg-hover\)/);
		expect(body).toMatch(/border-color:\s*var\(--st-red-border\)/);
		expect(body).toMatch(/color:\s*var\(--st-red-text\)/);
	});

	it("sits after the slate rule it has to beat, which is the only reason it wins", () => {
		const slate = CSS.indexOf(SLATE);
		expect(slate).toBeGreaterThan(-1);
		expect(CSS.indexOf(DANGER)).toBeGreaterThan(slate);
	});

	it("reaches our own dialogs and the allowlisted core windows alike", () => {
		// `.stonetop` is what a DialogV2 of ours carries; `.stonetop-themed` is the marker on the
		// core windows we skin. A destructive confirm belongs in red in either.
		const at = CSS.indexOf(DANGER);
		const prelude = CSS.slice(CSS.lastIndexOf("*/", at) + 2, at);
		expect(prelude).toContain(".stonetop,");
		expect(prelude).toContain(".stonetop-themed");
	});
});

describe("the relationship map's page delete", () => {
	const SRC = stripComments(readRepo("module/dialogs/RelationshipMapWindow.js"));
	// The window asks its "are you sure"s through one shell, the map's own question shared with its
	// Scene (utils/reader-asks.js `confirmDialog`, which the window's `_confirm` hands on to), so the
	// red is decided in one place and asked for by name. Both halves are still checked, just where they
	// now live: the shell, and the caller that passes `danger`.
	const ASKS = stripComments(readRepo("module/utils/reader-asks.js"));
	const SHELL = ASKS.slice(ASKS.indexOf("async function confirmDialog("), ASKS.indexOf("export async function browseChipImage("));

	it("wears the danger class on the button that commits it", () => {
		// confirmOutcome hands a `className` on its yes button to DialogV2 as that button's `class`
		// (tests/utils/ask-with-buttons.test.js).
		expect(SHELL).toMatch(/yes: \{[^}]{0,200}className: "stonetop-dialog-btn--danger"/);
	});

	it("leaves the button that keeps the page alone", () => {
		// One red button in the footer, or the colour stops meaning anything. The keep button is
		// the whole rest of the shell's question, and none of it may mention danger.
		const at = SHELL.indexOf("no: {");
		expect(at).toBeGreaterThan(-1);
		expect(SHELL.slice(at)).not.toContain("danger");
	});

	it("is asked for by the confirm that destroys work, and not by the other", () => {
		// Dropping a board is gone for good; taking somebody off a board is an undo away, so it is
		// not red.
		const asks = (from, to) => SRC.slice(SRC.indexOf(from), SRC.indexOf(to));
		expect(SRC).not.toContain("async _removeMap(");
		expect(asks("async _removePage(", "One text field")).toContain("danger: true");
		expect(asks("async _removePerson(", "The bar")).not.toContain("danger");
	});
});
