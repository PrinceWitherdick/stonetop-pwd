import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WHEEL_REST_MS, ZOOM_VAR, anchoredScroll, clampScale, wireWheelZoom } from "../../module/utils/wheel-zoom-scroll.js";

// WHEEL-ZOOM ON A REAL SCROLL BOX (the timeline's column). How big a notch is belongs to
// utils/image-zoom.js and is tested there; what is checked here is that the speck under the cursor
// stays under it, that the scale lands on the box for the stylesheet, and which wheels are not zooms.

/**
 * A scroll box with a picture in it `gutter` pixels in from the scroll origin, as the timeline's
 * canvas pads its content. The picture's rect follows the offsets, as a browser's would.
 */
function fakeBox({ w = 400, h = 300, gutter = 100, ui = 1, picture: size = null } = {}) {
	let fn = null;
	// What is listened for on the page while a gesture is on.
	const page = new Map();
	const props = new Map();
	const el = {
		clientWidth: w, clientHeight: h, clientLeft: 0, clientTop: 0, offsetWidth: w,
		scrollLeft: 0, scrollTop: 0,
		style: { setProperty: (k, v) => props.set(k, v) },
		// `ui`: the window drawn that many times its laid-out size, as a UI scale draws it.
		getBoundingClientRect: () => ({ left: 50, top: 20, width: w * ui, height: h * ui }),
		querySelector: () => picture,
		addEventListener: (type, f) => { if (type === "wheel") fn = f; },
		removeEventListener: () => { fn = null; },
		prop: k => props.get(k),
		wheel(ev) {
			const full = { clientX: 0, clientY: 0, deltaMode: 0, preventDefault: vi.fn(), ...ev };
			fn?.(full);
			return full;
		},
		get wired() { return fn !== null; },
		page,
		ownerDocument: { addEventListener: (type, f) => page.set(type, f), removeEventListener: type => page.delete(type) },
	};
	const picture = {
		style: {},
		getBoundingClientRect: () => ({ ...size, left: 50 + ui * (gutter - el.scrollLeft), top: 20 + ui * (gutter - el.scrollTop) }),
	};
	el.picture = picture;
	return el;
}

describe("anchoredScroll", () => {
	it("keeps the point under the cursor where it was", () => {
		// Cursor 200px in, box scrolled 300, picture corner at 100: the speck is 400px into the
		// picture at 1x. Doubled, it is 800 in, so the box must scroll to 100 + 800 - 200.
		expect(anchoredScroll({ scroll: 300, pointer: 200, originBefore: 100, originAfter: 100, from: 1, to: 2 }))
			.toBe(700);
	});

	it("follows a corner that moved with the size", () => {
		expect(anchoredScroll({ scroll: 0, pointer: 100, originBefore: 50, originAfter: 80, from: 1, to: 1 }))
			.toBe(30);
	});

	it("leaves the offset alone for a nonsense scale", () => {
		expect(anchoredScroll({ scroll: 42, pointer: 10, from: 0, to: 2 })).toBe(42);
	});
});

describe("clampScale", () => {
	it("holds the range and turns nonsense into 1", () => {
		expect(clampScale(9, 0.25, 4)).toBe(4);
		expect(clampScale(0.1, 0.25, 4)).toBe(0.25);
		expect(clampScale(Number.NaN, 0.25, 4)).toBe(1);
		expect(clampScale(-1, 0.25, 4)).toBe(1);
	});
});

describe("wireWheelZoom", () => {
	const wire = (el, scale = 1, extra = {}) => {
		const state = { scale };
		const off = wireWheelZoom(el, {
			content: ".picture",
			get: () => state.scale,
			set: s => { state.scale = s; },
			step: 2,
			...extra,
		});
		return { state, off };
	};

	it("paints the host's scale onto a fresh box straight away", () => {
		const el = fakeBox();
		wire(el, 1.5);
		expect(el.prop(ZOOM_VAR)).toBe("1.5");
	});

	it("zooms in on a wheel UP, about the cursor", () => {
		const el = fakeBox({ gutter: 100 });
		el.scrollLeft = 300;
		el.scrollTop = 100;
		const { state } = wire(el);
		// Cursor 200 across and 50 down inside the box (whose corner is at 50, 20).
		const ev = el.wheel({ deltaY: -100, clientX: 250, clientY: 70 });
		expect(ev.preventDefault).toHaveBeenCalled();
		expect(state.scale).toBe(2);
		expect(el.prop(ZOOM_VAR)).toBe("2");
		// Across: 400px into the picture at 1x, 800 at 2x, so 100 + 800 - 200.
		expect(el.scrollLeft).toBe(700);
		// Down: 50px into the picture at 1x, 100 at 2x, so 100 + 100 - 50.
		expect(el.scrollTop).toBe(150);
	});

	it("keeps the same speck under the cursor when the window is drawn at a UI scale", () => {
		// The case above drawn twice its size: the cursor is 400 across and 100 down on screen, which
		// is the same 200 and 50 laid out, and the scroll offsets are laid out either way.
		const el = fakeBox({ gutter: 100, ui: 2 });
		el.scrollLeft = 300;
		el.scrollTop = 100;
		wire(el);
		el.wheel({ deltaY: -100, clientX: 450, clientY: 120 });
		expect(el.scrollLeft).toBe(700);
		expect(el.scrollTop).toBe(150);
	});

	it("zooms out on a wheel DOWN", () => {
		const el = fakeBox();
		const { state } = wire(el, 2);
		el.wheel({ deltaY: 100 });
		expect(state.scale).toBe(1);
	});

	it("stops at the ends of the range without moving the box", () => {
		const el = fakeBox();
		el.scrollLeft = 123;
		const { state } = wire(el, 4, { max: 4 });
		const ev = el.wheel({ deltaY: -100, clientX: 250 });
		expect(state.scale).toBe(4);
		expect(el.scrollLeft).toBe(123);
		// Still eaten: a wheel at the end of the zoom must not fall through to scrolling the column.
		expect(ev.preventDefault).toHaveBeenCalled();
	});

	it("leaves a sideways wheel to scroll", () => {
		const el = fakeBox();
		const { state } = wire(el);
		const ev = el.wheel({ deltaY: 0, deltaX: 100 });
		expect(ev.preventDefault).not.toHaveBeenCalled();
		expect(state.scale).toBe(1);
	});

	it("spends a frame's worth of wheel events as one zoom", () => {
		vi.useFakeTimers();
		const frames = [];
		globalThis.requestAnimationFrame = fn => frames.push(fn);
		globalThis.cancelAnimationFrame = vi.fn();
		try {
			const el = fakeBox();
			const { state } = wire(el);
			el.wheel({ deltaY: -100 });
			el.wheel({ deltaY: -100 });
			// Nothing laid out until the frame, and one frame for both.
			expect(state.scale).toBe(1);
			expect(frames).toHaveLength(1);
			frames[0]();
			vi.advanceTimersByTime(WHEEL_REST_MS);
			expect(state.scale).toBe(4);
			expect(el.prop(ZOOM_VAR)).toBe("4");
		} finally {
			vi.useRealTimers();
			delete globalThis.requestAnimationFrame;
			delete globalThis.cancelAnimationFrame;
		}
	});

	it("drops a frame still owed when it comes off", () => {
		globalThis.requestAnimationFrame = () => 7;
		globalThis.cancelAnimationFrame = vi.fn();
		try {
			const el = fakeBox();
			const { off } = wire(el);
			el.wheel({ deltaY: -100 });
			off();
			expect(globalThis.cancelAnimationFrame).toHaveBeenCalledWith(7);
		} finally {
			delete globalThis.requestAnimationFrame;
			delete globalThis.cancelAnimationFrame;
		}
	});

	// A NEW `zoom` LAYS THE WHOLE PICTURE OUT AGAIN, 85ms on a long timeline: while the wheel turns the
	// picture is shown at its new size with a transform, and laid out once when the wheel rests.
	describe("while the wheel is turning", () => {
		let frames;
		const drawFrame = () => frames.shift()?.();
		beforeEach(() => {
			vi.useFakeTimers();
			frames = [];
			globalThis.requestAnimationFrame = fn => frames.push(fn);
			globalThis.cancelAnimationFrame = () => { frames = []; };
		});
		afterEach(() => {
			vi.useRealTimers();
			delete globalThis.requestAnimationFrame;
			delete globalThis.cancelAnimationFrame;
		});

		it("draws the size with a transform and lays nothing out", () => {
			const el = fakeBox({ gutter: 100 });
			el.scrollLeft = 300;
			const { state } = wire(el);
			// Level with the picture's own top, so nothing is asked of the offset down.
			el.wheel({ deltaY: -100, clientX: 250, clientY: 120 });
			drawFrame();
			expect(state.scale).toBe(1);
			expect(el.prop(ZOOM_VAR)).toBe("1");
			expect(el.scrollLeft).toBe(300);
			// The offset it will settle at is 700 (see the case about the cursor above), so 400 to the left.
			expect(el.picture.style.transform).toBe("translate(-400px, 0px) scale(2)");
			// Notches a frame apart are one gesture: nothing settles between them.
			vi.advanceTimersByTime(WHEEL_REST_MS - 1);
			el.wheel({ deltaY: 100, clientX: 250, clientY: 120 });
			drawFrame();
			vi.advanceTimersByTime(WHEEL_REST_MS - 1);
			expect(state.scale).toBe(1);
			expect(el.picture.style.transform).toBe("translate(0px, 0px) scale(1)");
		});

		it("lays it out once the wheel rests, with the same speck under the cursor and no transform left", () => {
			const el = fakeBox({ gutter: 100 });
			el.scrollLeft = 300;
			const { state } = wire(el);
			for (let i = 0; i < 2; i++) {
				el.wheel({ deltaY: -100, clientX: 250, clientY: 20 });
				drawFrame();
			}
			vi.advanceTimersByTime(WHEEL_REST_MS);
			expect(state.scale).toBe(4);
			expect(el.prop(ZOOM_VAR)).toBe("4");
			// 400 into the picture at 1x, 1600 at 4x.
			expect(el.scrollLeft).toBe(100 + 1600 - 200);
			expect(el.picture.style).toEqual({ transform: "", transformOrigin: "", willChange: "" });
		});

		it("divides by the size it was resting at, which scales the pixels inside the picture", () => {
			const el = fakeBox({ gutter: 0 });
			el.scrollLeft = 300;
			wire(el, 2);
			el.wheel({ deltaY: -100, clientX: 250, clientY: 20 });
			drawFrame();
			// 500 in at 2x is 1000 at 4x: the box will scroll from 300 to 800.
			expect(el.picture.style.transform).toBe("translate(-250px, 0px) scale(2)");
		});

		it("shows no further than the zoomed box will scroll to", () => {
			const el = fakeBox({ gutter: 0, picture: { width: 800, height: 600 } });
			Object.assign(el, { scrollWidth: 800, scrollHeight: 600, scrollLeft: 400, scrollTop: 300 });
			wire(el);
			el.wheel({ deltaY: 100, clientX: 50, clientY: 20 });
			drawFrame();
			// At half size the picture fits the box exactly, so it can only be shown from its corner.
			expect(el.picture.style.transform).toBe("translate(400px, 300px) scale(0.5)");
		});

		it("begins nothing when the scale is already at the end of its range", () => {
			const el = fakeBox();
			wire(el, 4);
			el.wheel({ deltaY: -100 });
			drawFrame();
			expect(el.picture.style).toEqual({});
			expect(el.page.size).toBe(0);
		});

		it("settles at once for a host about to measure the box, and for a press", () => {
			const el = fakeBox();
			const { state, off } = wire(el);
			el.wheel({ deltaY: -100 });
			drawFrame();
			off.settle();
			expect(state.scale).toBe(2);
			el.wheel({ deltaY: -100 });
			drawFrame();
			el.page.get("pointerdown")();
			expect(state.scale).toBe(4);
			expect(el.page.size).toBe(0);
		});

		// A sheet redrawing takes the timeline out of the document: a frame run after that measures nothing.
		it("spends a notch still waiting for its frame when a host settles it", () => {
			const el = fakeBox({ gutter: 100 });
			el.scrollLeft = 300;
			const { state, off } = wire(el);
			el.wheel({ deltaY: -100, clientX: 250, clientY: 20 });
			off.settle();
			expect(state.scale).toBe(2);
			expect(el.scrollLeft).toBe(700);
			expect(frames).toHaveLength(0);
			vi.advanceTimersByTime(WHEEL_REST_MS * 2);
			expect(state.scale).toBe(2);
			expect(el.scrollLeft).toBe(700);
		});

		it("hands the host the size already shown when it comes off mid-gesture", () => {
			const el = fakeBox();
			const { state, off } = wire(el);
			el.wheel({ deltaY: -100 });
			drawFrame();
			off();
			expect(state.scale).toBe(2);
			vi.advanceTimersByTime(WHEEL_REST_MS * 2);
			expect(state.scale).toBe(2);
		});

		it("settles for a key that is one, never for a held modifier repeating itself", () => {
			const el = fakeBox();
			const { state } = wire(el);
			el.wheel({ deltaY: -100 });
			drawFrame();
			for (const key of ["Control", "Shift", "Alt", "Meta"]) el.page.get("keydown")({ key });
			expect(state.scale).toBe(1);
			el.page.get("keydown")({ key: "ArrowRight" });
			expect(state.scale).toBe(2);
			expect(el.page.size).toBe(0);
		});

		// A sticky head is laid out at the edge and then carried off it by the transform.
		it("moves each pinned head back to its edge, and leaves none moved once it settles", () => {
			const el = fakeBox({ gutter: 0 });
			Object.assign(el, { scrollLeft: 300, scrollTop: 100 });
			const [top, left] = [{ style: {} }, { style: {} }];
			el.picture.querySelectorAll = sel => ({ ".top": [top], ".left": [left] })[sel];
			wire(el, 1, { pinTop: ".top", pinLeft: ".left" });
			el.wheel({ deltaY: -100, clientX: 250, clientY: 70 });
			drawFrame();
			// Shown from (800, 250) at twice the size: 400 and 125 of the picture's own pixels in, where
			// the layout has them 300 and 100 in.
			expect(top.style.translate).toBe("0px 25px");
			expect(left.style.translate).toBe("100px");
			vi.advanceTimersByTime(WHEEL_REST_MS);
			expect([top.style.translate, left.style.translate]).toEqual(["", ""]);
		});

		// The timeline pads its column for the Ages' strip, and a sticky `left: 0` rests past the padding.
		it("holds a pinned head inside the box's own padding", () => {
			const el = fakeBox({ gutter: 60 });
			el.scrollLeft = 300;
			el.ownerDocument.defaultView = { getComputedStyle: () => ({ paddingLeft: "60px", paddingTop: "0px" }) };
			const left = { style: {} };
			el.picture.querySelectorAll = () => [left];
			wire(el, 1, { pinLeft: ".left" });
			el.wheel({ deltaY: -100, clientX: 110, clientY: 20 });
			drawFrame();
			// The cursor is on the edge itself, 300 into the picture before and after: 600 drawn at twice
			// the size is where 300 was, so the head has nowhere to go.
			expect(left.style.translate).toBe("0px");
		});

		it("tells the host of each size drawn, for what it draws over the picture by measuring", () => {
			const el = fakeBox();
			const onPreview = vi.fn(() => expect(el.picture.style.transform).toContain("scale(2)"));
			wire(el, 1, { onPreview });
			el.wheel({ deltaY: -100 });
			drawFrame();
			expect(onPreview).toHaveBeenCalledTimes(1);
		});

		// The layout rounds each row to whole pixels where the drawing does not, so a thing well down the
		// picture lands off where it was shown.
		it("settles on the thing under the cursor, wherever the layout put it", () => {
			const el = fakeBox({ gutter: 0 });
			Object.assign(el, { scrollLeft: 300, scrollTop: 100 });
			let shown = true;
			const row = {
				getBoundingClientRect: () => (shown
					? { left: 50, top: 60, width: 400, height: 100 }
					// 12px higher than it was drawn, at the offset the box is really at.
					: { left: 50, top: 60 - 12 + (250 - el.scrollTop), width: 400, height: 100 }),
			};
			el.ownerDocument.elementFromPoint = () => row;
			el.picture.contains = node => node === row;
			wire(el, 1, { set: () => { shown = false; } });
			el.wheel({ deltaY: -100, clientX: 250, clientY: 70 });
			drawFrame();
			vi.advanceTimersByTime(WHEEL_REST_MS);
			expect(el.scrollTop).toBe(250 - 12);
		});

		it("keeps what a throw still gliding scrolled meanwhile", () => {
			const el = fakeBox({ gutter: 100 });
			el.scrollLeft = 300;
			wire(el);
			el.wheel({ deltaY: -100, clientX: 250, clientY: 20 });
			drawFrame();
			el.scrollLeft += 30;
			vi.advanceTimersByTime(WHEEL_REST_MS);
			expect(el.scrollLeft).toBe(730);
		});
	});

	it("comes back off", () => {
		const el = fakeBox();
		const { off } = wire(el);
		expect(el.wired).toBe(true);
		off();
		expect(el.wired).toBe(false);
	});
});
