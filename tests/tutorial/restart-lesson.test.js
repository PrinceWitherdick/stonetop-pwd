import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";
import { PROGRESS_FLAG, stepsDone } from "../../module/tutorial/lessons.js";
import { practiceFlags } from "../../module/tutorial/practice.js";
import { progress, restartLesson, setLessonOpen } from "../../module/tutorial/tutorial-play.js";

// A lesson played again starts from what is already on the screen, as one just opened does. Its first
// step sends a learner to the practice field, and nothing says they arrived when they never left.

describe("a lesson started again", () => {
	const saved = { game: globalThis.game, ui: globalThis.ui };

	beforeEach(() => {
		vi.stubGlobal("Hooks", { callAll: vi.fn(), on: vi.fn() });
		vi.stubGlobal("canvas", { scene: { id: "field", flags: practiceFlags("field") } });
		globalThis.ui = { windows: {} };
		globalThis.game = {
			...saved.game,
			user: { id: "u1", update: vi.fn(async () => {}), getFlag: (scope, key) => (scope === SYSTEM_ID && key === PROGRESS_FLAG ? { fight: ["field", "tab", "engage"] } : null) },
		};
	});
	afterEach(() => {
		setLessonOpen(null);
		vi.unstubAllGlobals();
		Object.assign(globalThis, saved);
	});

	it("ticks a first step already met, and no other", async () => {
		setLessonOpen("fight");
		expect(stepsDone(progress(), "fight")).toHaveLength(3);
		await restartLesson("fight");
		expect(stepsDone(progress(), "fight")).toEqual(["field"]);
	});
});
