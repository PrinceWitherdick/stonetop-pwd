import { describe, expect, it } from "vitest";
import { undrawnWrite } from "../../module/utils/undrawn-write.js";
import { readRepo } from "../fakes/css.js";

// A write nobody's sheet draws: `render: false` keeps the writer's own sheets still, and `stonetopQuiet`
// everybody else's, whose repaint for a `render: false` write is a hook in stonetop.js.
describe("undrawnWrite", () => {
	it("asks no sheet to redraw, in an object of its own each time", () => {
		expect(undrawnWrite()).toEqual({ render: false, stonetopQuiet: true });
		expect(undrawnWrite()).not.toBe(undrawnWrite());
	});

	it("is left alone by the repaint other clients make for a write that drew nothing", () => {
		const hook = readRepo("stonetop.js").match(/if \(options\?\.render !== false \|\| userId === game\.user\?\.id\) return;[\s\S]*?\n\}\);/)?.[0];
		expect(hook).toContain("if (options?.stonetopQuiet) return;");
		expect(hook.indexOf("stonetopQuiet")).toBeLessThan(hook.indexOf("app?.render?.(false)"));
	});

	it.each([
		"module/dialogs/IntroductionsDialog.js",
		"module/actors/character/deaths-door-actor.js",
		"module/utils/ledger-core.js",
	])("is what %s writes with, never a bare render: false", file => {
		const src = readRepo(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
		expect(src).toContain("undrawnWrite()");
		expect(src).not.toMatch(/render:\s*false/);
	});
});
