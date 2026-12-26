import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearRing, ringAround, ringBox } from "../../module/tutorial/tutorial-ring.js";

describe("the ring's box", () => {
	it("stands the same whole pixels outside the button on every side", () => {
		expect(ringBox({ left: 10, top: 20, width: 100, height: 30 })).toEqual({ left: 6, top: 16, width: 108, height: 38 });
	});

	it("lands on whole pixels wherever the button does", () => {
		const box = ringBox({ left: 10.4, top: 20.6, width: 99.3, height: 29.5 });
		for (const value of Object.values(box)) expect(Number.isInteger(value)).toBe(true);
		// From the button's rounded left edge (10) to its rounded right edge (110), and the margin either side; 21 to 50 down.
		expect(box).toEqual({ left: 6, top: 17, width: 108, height: 37 });
	});
});

describe("the ring", () => {
	let frames;
	let body;

	/** An element standing where it's told, as far as the ring asks. */
	const element = (box = { left: 10, top: 10, width: 40, height: 20 }) => ({
		isConnected: true,
		box,
		scrollIntoView: vi.fn(),
		getBoundingClientRect() {
			return this.box;
		}
	});

	beforeEach(() => {
		frames = [];
		body = [];
		vi.useFakeTimers();
		globalThis.requestAnimationFrame = vi.fn((fn) => frames.push(fn));
		globalThis.cancelAnimationFrame = vi.fn();
		globalThis.document = {
			createElement: () => {
				const made = { style: {}, attributes: {}, setAttribute: (key, value) => { made.attributes[key] = value; }, remove: vi.fn(() => body.splice(body.indexOf(made), 1)) };
				return made;
			},
			body: { append: (made) => body.push(made) }
		};
	});

	afterEach(() => {
		clearRing();
		vi.useRealTimers();
		for (const key of ["requestAnimationFrame", "cancelAnimationFrame", "document"]) delete globalThis[key];
	});

	it("lies round the button without taking part in the page's reading", () => {
		const target = element();
		const ring = ringAround(target);
		expect(body).toEqual([ring]);
		expect(ring.className).toBe("stonetop-tutorial-ring");
		expect(ring.attributes["aria-hidden"]).toBe("true");
		expect(ring.style).toEqual({ left: "6px", top: "6px", width: "48px", height: "28px" });
		expect(target.scrollIntoView).toHaveBeenCalled();
	});

	it("follows the button as its window is dragged", () => {
		const target = element();
		const ring = ringAround(target);
		target.box = { left: 110, top: 60, width: 40, height: 20 };
		frames.at(-1)();
		expect(ring.style.left).toBe("106px");
		expect(ring.style.top).toBe("56px");
	});

	it("goes when the button leaves the page, another is ringed, or a while passes", () => {
		const first = element();
		const ring = ringAround(first);
		first.isConnected = false;
		frames.at(-1)();
		expect(ring.remove).toHaveBeenCalled();
		expect(body).toEqual([]);

		const second = ringAround(element());
		const third = ringAround(element());
		expect(second.remove).toHaveBeenCalled();
		expect(body).toEqual([third]);
		vi.advanceTimersByTime(12000);
		expect(body).toEqual([]);
	});

	it("goes when the button is folded away to nothing", () => {
		const target = element();
		ringAround(target);
		target.box = { left: 0, top: 0, width: 0, height: 0 };
		frames.at(-1)();
		expect(body).toEqual([]);
	});
});
