import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRepo } from "../fakes/css.js";

const play = vi.hoisted(() => ({ markSteps: vi.fn(async () => {}) }));
vi.mock("../../module/tutorial/tutorial-play.js", async importOriginal => ({ ...(await importOriginal()), ...play }));

import { TutorialWindow } from "../../module/tutorial/TutorialWindow.js";

// "Carry on" and "Skip this step" finish the step they were drawn beside. The progress moves on at once
// and the window is redrawn a moment later, so a button that asked "which step is it now?" had a double
// click finish the next step too, one the learner never saw.

describe("carrying on from a step", () => {
	let tutorial;
	beforeEach(() => {
		play.markSteps.mockClear();
		tutorial = Object.create(TutorialWindow.prototype);
		vi.spyOn(TutorialWindow.prototype, "_lesson", "get").mockReturnValue({ id: "sheet" });
	});
	afterEach(() => { vi.restoreAllMocks(); });

	it("finishes the button's own step, pressed again before the redraw or not", async () => {
		await tutorial._carryOn("card", { detail: 1 });
		await tutorial._carryOn("card", { detail: 1 });
		expect(play.markSteps.mock.calls).toEqual([["sheet", ["card"]], ["sheet", ["card"]]]);
	});

	it("takes no second half of a double click, which may land on the next step's button", async () => {
		await tutorial._carryOn("debility", { detail: 2 });
		expect(play.markSteps).not.toHaveBeenCalled();
	});

	it("works from the keyboard, whose clicks count none", async () => {
		await tutorial._carryOn("card", { detail: 0 });
		expect(play.markSteps).toHaveBeenCalledTimes(1);
	});

	it("has every such button say its step", () => {
		const buttons = [...readRepo("templates/dialogs/tutorial.hbs").matchAll(/<button[^>]*data-action="carryOn"[^>]*>/g)].map(m => m[0]);
		expect(buttons).toHaveLength(2);
		for (const button of buttons) expect(button).toContain('data-step="{{this.id}}"');
	});
});
