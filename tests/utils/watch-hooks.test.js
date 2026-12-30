import { describe, expect, it, vi } from "vitest";
import { actorPairs, watchHooks } from "../../module/utils/watch-hooks.js";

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

describe("actorPairs", () => {
	it("hears one actor written to or deleted, and never a compendium's copy deleted", () => {
		const heard = { onUpdate: vi.fn(), onDelete: vi.fn() };
		const { updateActor, deleteActor } = Object.fromEntries(actorPairs("pim", heard));
		const pim = { id: "pim" };
		updateActor({ id: "rook" });
		deleteActor({ id: "rook" });
		deleteActor({ id: "pim", pack: "world.people" });
		expect(heard.onUpdate).not.toHaveBeenCalled();
		expect(heard.onDelete).not.toHaveBeenCalled();
		updateActor(pim);
		deleteActor(pim);
		expect(heard.onUpdate).toHaveBeenCalledExactlyOnceWith(pim);
		expect(heard.onDelete).toHaveBeenCalledExactlyOnceWith(pim);
	});
});
