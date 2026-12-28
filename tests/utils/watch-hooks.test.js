import { describe, expect, it, vi } from "vitest";
import { watchHooks } from "../../module/utils/watch-hooks.js";

// What a window listens to only while it is open. A hook left behind goes on redrawing a closed window.
describe("watchHooks", () => {
	it("hooks each pair in order, and takes every one off by its own id", () => {
		let next = 0;
		const hooks = { on: vi.fn(() => ++next), off: vi.fn() };
		const made = () => {};
		const changed = () => {};
		const stop = watchHooks([["createItem", made], ["updateItem", changed], ["updateItem", made]], hooks);
		expect(hooks.on.mock.calls).toEqual([["createItem", made], ["updateItem", changed], ["updateItem", made]]);
		expect(hooks.off).not.toHaveBeenCalled();
		stop();
		expect(hooks.off.mock.calls).toEqual([["createItem", 1], ["updateItem", 2], ["updateItem", 3]]);
	});
});
