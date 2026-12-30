import { describe, it, expect } from "vitest";
import { declarations, declared, readCss, readRepo, stripComments } from "../fakes/css.js";
import { MAP_HINT_CLASS, markMapToolHints } from "../../module/scene/relmap-tool-hints.js";

// THE MAP TOOLS WINDOW: the footer's controls, stacked for a narrow window beside the canvas.
//
// Every button in it is one the footer already measured centred (`.stonetop-relmap-tool`, `.stonetop-relmap-heft-*`,
// `.stonetop-relmap-add`, `.stonetop-relmap-history`), so what this holds true is what is NEW: how the rows space what
// they hold, and the dial's name, which is the one piece of writing here that is not the footer's.
// Measured live in a browser at 1x, 1.25x and 1.5x as well; this keeps the rules that made it so.

const CSS = readCss();
const TEMPLATE = stripComments(readRepo("templates/dialogs/scene-tools.hbs"));

describe("the Map tools window's rows", () => {
	it("spaces each row of tools by its gap alone, with core's button margin taken off", () => {
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-row"), "display")).toBe("flex");
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-row"), "gap")).toBeTruthy();
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-row > button"), "margin")).toBe("0");
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-foot .stonetop-relmap-history > button"), "margin")).toBe("0");
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-foot > button"), "margin")).toBe("0");
	});

	it("lays the three picks out in even columns, and Arrange and Grow in even halves under them", () => {
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-row--picks"), "grid-template-columns")).toBe("repeat(3, 1fr)");
		// One column per button there is: Arrange alone fills the row, Arrange and Grow share it evenly.
		const arrange = declarations(CSS, ".stonetop-relmap-scene-tools-row--arrange");
		expect(declared(arrange, "grid-template-columns")).toBeNull();
		expect(declared(arrange, "grid-auto-flow")).toBe("column");
		expect(declared(arrange, "grid-auto-columns")).toBe("1fr");
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-row--arrange > button"), "width")).toBe("100%");
		const button = declarations(CSS, ".stonetop-relmap-scene-tools-row--picks > button");
		expect(declared(button, "width")).toBe("100%");
		// ⚠ Still `.stonetop-relmap-tool`'s inline-grid, whose trimmed label it centres: never flex.
		expect(declared(button, "display") ?? "").not.toMatch(/flex/);
	});

	it("puts Undo and Redo in the foot, left of Add someone", () => {
		const foot = TEMPLATE.slice(TEMPLATE.indexOf('class="stonetop-relmap-scene-tools-foot"'));
		expect(foot).toMatch(/data-relmap-action="undo"[\s\S]*data-relmap-action="redo"[\s\S]*data-relmap-action="add"/);
		expect(TEMPLATE.indexOf('data-relmap-action="undo"')).toBeGreaterThan(TEMPLATE.indexOf('class="stonetop-relmap-scene-tools-foot"'));
		expect(TEMPLATE.indexOf('data-relmap-action="add"')).toBeGreaterThan(TEMPLATE.indexOf('class="stonetop-relmap-scene-tools-foot"'));
		expect(TEMPLATE).not.toContain('data-relmap-action="window"');
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools-foot > .stonetop-relmap-add"), "margin-inline-start")).toBe("auto");
	});

	// Draw lines, Group and Arrange are on the Scene controls' bar as well as in Map tools.
	it("hides none of the map's tools on the Scene controls' bar", () => {
		expect(CSS).not.toMatch(/#scene-controls-tools[^{]*data-tool="(lines|group|forces)"[^{]*\{[^}]*display\s*:\s*none/);
	});

	// Core sets a tooltip opening to the right flush right; the map's wrapped hints read from the left,
	// and only a tooltip opened from the bar while the map's tools are on it (core hands a tooltip the
	// `data-tooltip-class` of what it opened from, or of anything holding that).
	it("sets the map's tool hints flush left, and no other tooltip", () => {
		expect(declared(declarations(CSS, `#tooltip.${MAP_HINT_CLASS}.text-right`), "text-align")).toBe("left");
		expect(CSS).not.toMatch(/[,}]\s*#tooltip\.text-right/);

		const bar = { dataset: {} };
		const doc = { getElementById: id => (id === "scene-controls-tools" ? bar : null) };
		markMapToolHints(true, doc);
		expect(bar.dataset.tooltipClass).toBe(MAP_HINT_CLASS);
		markMapToolHints(false, doc);
		expect(bar.dataset).toEqual({});
		// Somebody else's class on the bar is not ours to take off.
		bar.dataset.tooltipClass = "another-module";
		markMapToolHints(false, doc);
		expect(bar.dataset.tooltipClass).toBe("another-module");
		expect(() => markMapToolHints(true, { getElementById: () => null })).not.toThrow();
	});

	it("marks the bar whenever core draws its Scene controls", () => {
		expect(readRepo("module/scene/RelmapCanvasLayer.js"))
			.toMatch(/Hooks\.on\("renderSceneControls", \(\) => \{[^}]*markMapToolHints\(globalThis\.ui\?\.controls\?\.control\?\.name === RELMAP_LAYER\)/);
	});

	it("centres each dial's row on its middle", () => {
		const row = declarations(CSS, ".stonetop-relmap-scene-tools-dialrow");
		expect(declared(row, "display")).toBe("grid");
		expect(declared(row, "align-items")).toBe("center");
	});

	// ⚠ A TRIMMED NAME IS A BLOCK, NEVER A FLEX OR GRID BOX: a trim on a box that lays out children
	// trims nothing the row can see.
	it("trims a dial's name to its capitals, as a block and not a flex or grid box", () => {
		const name = declarations(CSS, ".stonetop-relmap-scene-tools-name");
		expect(name).toMatch(/text-box\s*:\s*trim-both cap alphabetic/);
		// The shared trim pair, not the formula written out again (see the --st-trim-top block).
		expect(name).toMatch(/padding-top\s*:\s*var\(--st-trim-top\)/);
		expect(name).toMatch(/padding-bottom\s*:\s*var\(--st-trim-bottom\)/);
		expect(declared(name, "display") ?? "").not.toMatch(/flex|grid/);
		// A grid item of its row, which is what makes the span a block.
		expect(TEMPLATE).toMatch(/<div class="stonetop-relmap-scene-tools-dialrow"[^>]*>\s*<span class="stonetop-relmap-scene-tools-name">/);
	});

	it("draws its tools with the footer's own buttons", () => {
		for (const action of ["tool", "undo", "redo", "forces", "add"]) {
			expect(TEMPLATE).toMatch(new RegExp(`class="stonetop-relmap-tool[^"]*"[^>]*data-relmap-action="${action}"`));
		}
		expect(TEMPLATE).toMatch(/<label class="stonetop-relmap-foot-check"/);
	});
});

// The window wears the map window's classes, whose content well has no padding of core's
// (`.stonetop.stonetop-relmap-app .window-content`), so the 12px all round is the panel's own.
describe("the Map tools window's margin", () => {
	it("is 12px from the frame, with core's own content padding taken off", () => {
		expect(declared(declarations(CSS, ".stonetop.stonetop-relmap-app .window-content"), "padding")).toBe("0");
		expect(declared(declarations(CSS, ".stonetop-relmap-scene-tools"), "padding")).toBe("12px");
		expect(readRepo("module/scene/SceneToolsWindow.js")).toMatch(/classes: \["stonetop", "stonetop-relmap-app", "stonetop-relmap-scene-tools-app"\]/);
	});
});
