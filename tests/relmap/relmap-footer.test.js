// @vitest-environment happy-dom
// The footer's Undo pair and live region, as the map window and a Scene's Map tools both paint them
// (relmap/relmap-footer.js). Two copies of this had been written, byte for byte, one in each window.

import { describe, expect, it, vi } from "vitest";
import { announce, paintHistoryPair, watchHistory, weightDials } from "../../module/relmap/relmap-footer.js";
import { RelmapHistory } from "../../module/relmap/relmap-history.js";

/** The two buttons and the live region, as either window's markup carries them. */
function footer() {
	const root = document.createElement("div");
	root.innerHTML = `<button data-relmap-action="undo"></button><button data-relmap-action="redo"></button>`
		+ `<div class="stonetop-relmap-live"></div>`;
	return root;
}

/** A history with one change on it, called `label`. */
function oneChange(label) {
	const history = new RelmapHistory();
	history.record({ forward: { nodes: {} }, back: { nodes: {} }, label });
	return history;
}

describe("the Undo pair, from any view of a board", () => {
	it("offers what a press would take back, and nothing it cannot", () => {
		const root = footer();
		paintHistoryPair(root, oneChange("moving Elena"));
		const undo = root.querySelector("[data-relmap-action='undo']");
		const redo = root.querySelector("[data-relmap-action='redo']");
		expect(undo.disabled).toBe(false);
		expect(undo.getAttribute("aria-label")).toContain("moving Elena");
		expect(redo.disabled).toBe(true);
		expect(redo.getAttribute("aria-label")).toBe(game.i18n.localize("stonetop.relmap.history.forwardNothing"));
	});

	// Nothing the forces do is in the history until Keep, so the step on top is somebody else's change.
	it("stands both down with Arrange on, and says why", () => {
		const root = footer();
		paintHistoryPair(root, oneChange("moving Elena"), { forced: true });
		for (const button of root.querySelectorAll("button")) {
			expect(button.disabled).toBe(true);
			expect(button.getAttribute("aria-label")).toBe(game.i18n.localize("stonetop.relmap.forces.noUndo"));
		}
	});

	it("leaves the hover tooltip off where the view shows none", () => {
		const root = footer();
		paintHistoryPair(root, oneChange("moving Elena"), { tip: false });
		expect(root.querySelector("[data-relmap-action='undo']").dataset.tooltipText).toBeUndefined();
		expect(root.querySelector("[data-relmap-action='undo']").dataset.tooltip).toBeUndefined();
		paintHistoryPair(root, oneChange("moving Elena"));
		expect(root.querySelector("[data-relmap-action='undo']").dataset.tooltip).toContain("moving Elena");
		expect(root.querySelector("[data-relmap-action='redo']").dataset.tooltipText).toBeTruthy();
	});

	// The "yours alone" paragraph stands on a line of its own, and the reader's typed words in the
	// change's name stay text even though the tooltip around them is HTML.
	it("sets the yours-alone paragraph on its own line, with the change's name escaped", () => {
		const root = footer();
		paintHistoryPair(root, oneChange("moving <b>Ordga</b>"));
		const undo = root.querySelector("[data-relmap-action='undo']");
		const said = game.i18n.format("stonetop.relmap.history.backHint", { what: "moving <b>Ordga</b>" });
		const yours = game.i18n.localize("stonetop.relmap.history.backYours");
		expect(undo.dataset.tooltipText).toBeUndefined();
		expect(undo.dataset.tooltip).toBe(`${said.replace("<b>", "&lt;b&gt;").replace("</b>", "&lt;/b&gt;")}<br><br>${yours}`);
		expect(undo.getAttribute("aria-label")).toBe(`${said} ${yours}`);
	});

	it("listens to one history at a time, and moves over to another board's", () => {
		const listener = vi.fn();
		const one = new RelmapHistory();
		const two = new RelmapHistory();
		const watching = watchHistory(null, one, listener);
		expect(watchHistory(watching, one, listener)).toBe(watching);
		const moved = watchHistory(watching, two, listener);
		one.clear();
		expect(listener).not.toHaveBeenCalled();
		two.clear();
		expect(listener).toHaveBeenCalledTimes(1);
		expect(watchHistory(moved, null, listener)).toBeNull();
		two.clear();
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("speaks through the view's live region, and nowhere without one", () => {
		const root = footer();
		announce(root, "Names at 120%");
		expect(root.querySelector(".stonetop-relmap-live").textContent).toBe("Names at 120%");
		expect(() => announce(null, "nothing")).not.toThrow();
	});
});

// The "yours alone" paragraph is the same on every dial, so it is one string, and it stands on a line
// of its own under what the dial says for itself, a blank line between them.
describe("the weight dials' hover help", () => {
	it("puts the shared paragraph on its own line under each dial's own words", () => {
		const yours = game.i18n.localize("stonetop.relmap.weightYours");
		for (const dial of weightDials()) {
			const own = game.i18n.localize(`stonetop.relmap.weights.${dial.key}.hint`);
			expect(dial.hint).toBe(`${own}<br><br>${yours}`);
			expect(own).not.toContain("yours alone");
		}
	});
});
