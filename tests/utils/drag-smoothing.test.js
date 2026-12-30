import { describe, expect, it, vi } from "vitest";
import { watchDragSmoothing } from "../../module/utils/drag-smoothing.js";
import { readRepo } from "../fakes/css.js";

// A window dragged by its header is moved with left/top, which repaints it on every frame unless it is a
// layer of its own while it is held. Every big window of ours wants that, not the actor sheets alone.

function fakeWindow(...classes) {
	const header = { addEventListener: vi.fn() };
	const el = {
		dataset: {}, style: {},
		classList: { contains: name => classes.includes(name) },
		querySelector: sel => (sel === ".window-header" ? header : null),
	};
	return { app: { element: [el] }, el, header };
}

describe("watchDragSmoothing", () => {
	const wired = () => {
		const on = {};
		watchDragSmoothing({ on: (name, fn) => { on[name] = fn; } });
		return on;
	};

	it("wires a window of ours as it renders, once however often it does", () => {
		const { app, header } = fakeWindow("stonetop");
		const on = wired();
		on.renderApplication(app);
		on.renderApplication(app);
		expect(header.addEventListener).toHaveBeenCalledTimes(1);
	});

	it("leaves every other window alone", () => {
		const { app, header } = fakeWindow("dialog");
		wired().renderApplication(app);
		expect(header.addEventListener).not.toHaveBeenCalled();
		expect(() => wired().renderApplication({})).not.toThrow();
	});

	it("hears an item sheet, which never fires renderApplication", () => {
		expect(Object.keys(wired())).toEqual(["renderApplication", "renderActorSheet", "renderItemSheet"]);
	});

	it("is started in init", () => {
		expect(readRepo("stonetop.js")).toMatch(/^\s*watchDragSmoothing\(\);/m);
	});
});
