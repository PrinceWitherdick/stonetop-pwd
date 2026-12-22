// @vitest-environment happy-dom
// A hover's tooltip over a Scene's board, shown by core's tooltip off an anchor of the module's own.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasTip } from "../../module/scene/canvas-tip.js";

/** Core's TooltipManager, as far as the tip leans on it. */
class FakeTooltip {
	static TOOLTIP_ACTIVATION_MS = 500;
	constructor() {
		this.element = null;
		this.shown = [];
	}
	activate(element, { text }) {
		this.element = element;
		const { left, top, width, height } = element.style;
		this.shown.push({ text, at: { left, top, width, height } });
	}
	deactivate() { this.element = null; }
}

describe("the Scene's tooltip", () => {
	let tooltip;
	let tip;
	beforeEach(() => {
		vi.useFakeTimers();
		tooltip = new FakeTooltip();
		tip = new CanvasTip({ tooltip: () => tooltip, doc: () => document });
	});
	afterEach(() => {
		tip.destroy();
		vi.useRealTimers();
	});

	const box = { left: 10, top: 20, width: 30, height: 40 };

	// ⚠ CORE WAITS ONLY ON ITS OWN ELEMENTS: `activate` shows at once, so the wait is the tip's.
	it("waits as core does before it shows, over the thing rested on", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(499);
		expect(tooltip.shown).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(tooltip.shown).toEqual([{ text: "Ordga", at: { left: "10px", top: "20px", width: "30px", height: "40px" } }]);
		expect(tip.isUp).toBe(true);
		// An anchor nobody can see or press.
		const anchor = tooltip.element;
		expect(anchor.isConnected).toBe(true);
		expect(anchor.style.pointerEvents).toBe("none");
		expect(anchor.style.visibility).toBe("hidden");
	});

	it("moves to the next thing at once while up, and is left alone on the same one", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(500);
		tip.show("face:a", "Ordga", () => box);
		expect(tooltip.shown).toHaveLength(1);
		tip.show("line:e", "owes her 40gp", () => ({ ...box, left: 200 }));
		expect(tooltip.shown.at(-1)).toEqual({ text: "owes her 40gp", at: { left: "200px", top: "20px", width: "30px", height: "40px" } });
	});

	it("never comes up for a hover that has moved on, or for nothing", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(300);
		tip.hide();
		vi.advanceTimersByTime(1000);
		expect(tooltip.shown).toEqual([]);
		// Nothing to say, or nowhere on the screen to say it.
		tip.show("face:b", "", () => box);
		tip.show("face:c", "Simon", () => null);
		vi.advanceTimersByTime(1000);
		expect(tooltip.shown).toEqual([]);
	});

	it("comes down when the hover ends, and leaves a tip core shows for anything else", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(500);
		tip.hide();
		expect(tooltip.element).toBeNull();
		const other = document.createElement("button");
		tooltip.element = other;
		tip.hide();
		expect(tooltip.element).toBe(other);
	});

	// Core took the tip away (the pointer went over the sidebar): rested on again, it comes back.
	it("shows again for the same thing once core has taken it down", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(500);
		tooltip.deactivate();
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(500);
		expect(tooltip.shown).toHaveLength(2);
	});

	it("takes its anchor off the page when the board goes", () => {
		tip.show("face:a", "Ordga", () => box);
		vi.advanceTimersByTime(500);
		const anchor = tooltip.element;
		tip.destroy();
		expect(anchor.isConnected).toBe(false);
		expect(tooltip.element).toBeNull();
	});
});
