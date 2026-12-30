// Wheel-zoom for a REAL scroll box: the wheel makes what is in it bigger or smaller about the point
// under the cursor, the way the relationship map's board zooms (user, 2026-10-01: "scrolling should
// zoom in and out on the timeline instead of scroll up and down - match the relationship maps
// behavior"). The drag still moves it about (utils/drag-scroll.js); this only takes the wheel.
//
// WHY NOT utils/zoom-pan-surface.js, for the same reason drag-scroll.js gives: that class scales a
// board with a TRANSFORM inside a window that does not scroll. A transform leaves the layout box
// where it was, so a native scrollport would go on scrolling the unzoomed size, and the timeline's
// sticky season and thread heads would pin in the wrong coordinate space. CSS `zoom` instead scales
// the LAYOUT: the scroll extent grows and shrinks with the picture, the sticky heads still pin to the
// column's edge, and the type is laid out again at the new size rather than resampled, so it stays
// sharp. What this shares with the board is the arithmetic of a notch (utils/image-zoom.js), imported
// whole, so a trackpad nudge is the same fraction of a step here as there.
//
// THE HOST'S STYLESHEET SPENDS THE SCALE, through `ZOOM_VAR` on the scroll box, because only the host
// knows which element is the picture and which is the empty room round it.

import { stepZoom, wheelNotches } from "./image-zoom.js";
import { drawnScale } from "./drawn-scale.js";

/** The custom property the scale is handed to the stylesheet through, unitless. */
export const ZOOM_VAR = "--wheel-zoom";

/**
 * How long the wheel has to rest before the size it was turned to is laid out. Longer than the gap
 * between two notches of a hand turning steadily, or every notch would settle and pay for a layout.
 */
export const WHEEL_REST_MS = 120;

/**
 * Where the box has to be scrolled to after a zoom, so the speck of content under the cursor STAYS
 * under the cursor. One axis; all in the box's scroll coordinates.
 *
 * The picture's top-left corner (`origin`) is measured before AND after, rather than assumed fixed:
 * a picture narrower than its column may be centred in it, and then that corner moves with the size.
 *
 * @param {object} a
 * @param {number} a.scroll        The offset before the zoom.
 * @param {number} a.pointer       The cursor, from the box's visible top-left.
 * @param {number} a.originBefore  The picture's corner, in scroll coordinates, before.
 * @param {number} a.originAfter   The same corner after.
 * @param {number} a.from          The scale before.
 * @param {number} a.to            The scale after.
 */
export function anchoredScroll({ scroll = 0, pointer = 0, originBefore = 0, originAfter = 0, from = 1, to = 1 } = {}) {
	if (!(from > 0) || !(to > 0)) return scroll;
	const unzoomed = (scroll + pointer - originBefore) / from;
	return originAfter + unzoomed * to - pointer;
}

/** A scale inside the host's range; nonsense comes back as 1. */
export function clampScale(scale, min, max) {
	const n = Number(scale);
	if (!Number.isFinite(n) || n <= 0) return 1;
	return Math.min(max, Math.max(min, n));
}

/**
 * Wire wheel-zoom onto a scroll box.
 *
 * The scale is OWNED BY THE HOST, read through `get` and written back through `set`, so it outlives
 * the box: a repaint replaces the box wholesale, and the reader must not be thrown back to 1 by
 * somebody else's entry landing.
 *
 * @param {HTMLElement} el  The element that scrolls.
 * @param {object} opts
 * @param {string}   opts.content  Selector, inside `el`, for the element the scale is put on: its
 *                                 corner is what the anchoring measures.
 * @param {string} [opts.pinTop]   Selector, inside the picture, for what is sticky at `top: 0`.
 * @param {string} [opts.pinLeft]  The same, for `left: 0`. Held at their edges while the wheel turns.
 * @param {() => void} [opts.onPreview]  Told each time the picture is drawn at a new size before that
 *                                 size is laid out: for anything the host draws over it by measuring.
 * @param {() => number} [opts.get]  The current scale.
 * @param {(scale: number) => void} [opts.set]  Told each new scale.
 * @param {number} [opts.step]  What one wheel notch multiplies the scale by.
 * @param {number} [opts.min]
 * @param {number} [opts.max]
 * @returns {(() => void) & {settle: () => void}}  Takes the listener back off. Its `settle` lays out a
 *   zoom still being shown, at once, for a host about to measure the box or replace it.
 */
export function wireWheelZoom(el, { content, pinTop = "", pinLeft = "", onPreview = () => {}, get = () => 1, set = () => {}, step, min = 0.25, max = 4 } = {}) {
	if (!el?.addEventListener) return Object.assign(() => {}, { settle: () => {} });

	const paint = (scale) => el.style?.setProperty?.(ZOOM_VAR, String(scale));
	// Put the scale the host already has on the fresh box at once, BEFORE StonetopDialog gives the
	// reader their scroll offset back: an offset restored onto an unzoomed picture would be clamped.
	paint(clampScale(get(), min, max));

	// The picture's corner in the box's scroll coordinates. Read off the layout, not worked out from
	// the gutter and the padding, so nothing here has to know how the host spaces its content. Rects
	// are on screen and scroll offsets laid out, so the distance is divided by the box's scale `s`.
	const originOf = (target, box, s) => {
		const r = target?.getBoundingClientRect?.();
		if (!r) return { x: 0, y: 0 };
		return {
			x: (r.left - box.left) / s - (el.clientLeft || 0) + el.scrollLeft,
			y: (r.top - box.top) / s - (el.clientTop || 0) + el.scrollTop,
		};
	};

	// ⚠ WHILE THE WHEEL IS TURNING THE PICTURE IS ONLY DRAWN BIGGER, NOT LAID OUT BIGGER. A new `zoom`
	// restyles and lays out everything in the picture: 85ms a frame on a timeline of a hundred entries,
	// and more with every season played. So a gesture is shown with a transform on the picture as it
	// stands (3 to 7ms), and once the wheel has rested WHEEL_REST_MS the scale is laid out for real, once
	// (`settle`). At rest nothing carries a transform, so all the file's header says of `zoom` holds.
	//
	// What the layout would do has to be done by hand meanwhile. A STICKY HEAD is pinned by the layout and
	// then carried off its edge by the transform, so each is moved back to it (`holdPins`). And the offset
	// is held to what the zoomed box will be able to scroll to, or the picture would jump as it settled at
	// an edge.
	//
	// ONE STEP PER PAINTED FRAME, however many wheel events arrive in it: the notches are summed and the
	// cursor remembered, and the frame spends them once.
	let notchesHeld = 0;
	let cursor = { x: 0, y: 0 };
	let frame = null;
	let gesture = null;
	let rest = null;
	const page = el.ownerDocument ?? null;

	/** The gesture begun: everything the preview needs, measured once. */
	const begin = () => {
		const target = content ? el.querySelector?.(content) ?? null : null;
		const box = el.getBoundingClientRect?.() ?? { left: 0, top: 0 };
		// The UI scale, not the wheel's: the zoom is on the content, so the box is drawn as big after.
		const s = drawnScale(el, box);
		const drawn = target?.getBoundingClientRect?.();
		const origin = originOf(target, box, s);
		const from = clampScale(get(), min, max);
		/** How far one axis can scroll with the picture drawn `k` times as big. */
		const reachOf = (size, start, scrollSize, clientSize) => {
			if (![size, scrollSize, clientSize].every(Number.isFinite)) return () => Infinity;
			// The room round the picture is the box's own and does not grow; a box with nothing to scroll
			// says nothing about the far side's, so there it is only what lies before the picture.
			const room = scrollSize > clientSize ? scrollSize - size : start;
			return k => Math.max(0, size * k + room - clientSize);
		};
		const at = { x: el.scrollLeft, y: el.scrollTop };
		const padding = page?.defaultView?.getComputedStyle?.(el);
		const pinsOf = selector => (selector ? [...target?.querySelectorAll?.(selector) ?? []] : []);
		gesture = {
			target, box, s, origin, from, to: from,
			scroll: { ...at },  // where the box really is
			at,                 // where it has to be for what is shown
			tops: pinsOf(pinTop), lefts: pinsOf(pinLeft),
			// Sticky pins INSIDE the box's own padding, which the timeline widens for the Ages' strip.
			edge: { x: Number.parseFloat(padding?.paddingLeft) || 0, y: Number.parseFloat(padding?.paddingTop) || 0 },
			reachX: reachOf(drawn?.width / s, origin.x, el.scrollWidth, el.clientWidth),
			reachY: reachOf(drawn?.height / s, origin.y, el.scrollHeight, el.clientHeight),
		};
		if (target?.style) {
			target.style.transformOrigin = "0 0";
			target.style.willChange = "transform";
		}
		// A press or a key is about to read or move the column (a grab, the scrubber): settled first.
		page?.addEventListener?.("pointerdown", settle, true);
		page?.addEventListener?.("keydown", onKey, true);
	};

	/** A held Ctrl repeats its keydown the whole gesture through, and would lay every notch out. */
	const onKey = (ev) => {
		if (!["Control", "Shift", "Alt", "Meta"].includes(ev?.key)) settle();
	};

	/**
	 * Keep the sticky heads at the edge they are pinned to, the picture drawn `k` times as big: a head
	 * that far past the picture's start on screen is 1/k of it inside, and the layout has it where the
	 * box is really scrolled to.
	 */
	const holdPins = (g, k) => {
		const past = (scroll, axis) => Math.max(0, scroll[axis] + g.edge[axis] - g.origin[axis]) / g.from;
		const off = axis => past(g.at, axis) / k - past(g.scroll, axis);
		const down = `0px ${off("y")}px`;
		const across = `${off("x")}px`;
		for (const pin of g.tops) pin.style.translate = down;
		for (const pin of g.lefts) pin.style.translate = across;
	};

	/** The box scrolled by something else meanwhile (a throw still gliding): what is shown moved with it. */
	const followScroll = (g) => {
		const now = { x: el.scrollLeft, y: el.scrollTop };
		g.at.x += now.x - g.scroll.x;
		g.at.y += now.y - g.scroll.y;
		g.scroll = now;
	};

	/**
	 * How far the thing under the cursor has moved from under it, asked again once the layout has changed.
	 * ⚠ The picture's corner alone does not say: a laid-out row rounds its borders and its lines to whole
	 * pixels where a drawn one does not, and a season twenty rows down landed 20px from where it was shown.
	 * Null along an axis the thing is pinned on, which says nothing of where the picture is.
	 */
	const slipFrom = (g) => {
		const hit = page?.elementFromPoint?.(cursor.x, cursor.y);
		if (!hit || !g.target?.contains?.(hit)) return () => ({ x: null, y: null });
		const { x, y } = cursor;
		const was = hit.getBoundingClientRect();
		const held = pins => pins.some(pin => pin.contains(hit));
		const slip = (free, point, start, size, now, nowSize) =>
			(free && size > 0 ? (now + ((point - start) / size) * nowSize - point) / g.s : null);
		return () => {
			const is = hit.getBoundingClientRect();
			return {
				x: slip(!held(g.lefts), x, was.left, was.width, is.left, is.width),
				y: slip(!held(g.tops), y, was.top, was.height, is.top, is.height),
			};
		};
	};

	/** Lay out the scale the reader has wheeled to, with the same speck still under the cursor. */
	const settle = () => {
		clearTimeout(rest);
		const g = gesture;
		if (!g) return;
		gesture = null;
		page?.removeEventListener?.("pointerdown", settle, true);
		page?.removeEventListener?.("keydown", onKey, true);
		followScroll(g);
		// Asked while the picture still stands as shown, so before the transform comes off.
		const slipped = g.to !== g.from ? slipFrom(g) : null;
		if (g.target?.style) {
			g.target.style.transform = "";
			g.target.style.transformOrigin = "";
			g.target.style.willChange = "";
		}
		for (const pin of [...g.tops, ...g.lefts]) pin.style.translate = "";
		const to = { ...g.at };
		if (g.to !== g.from) {
			// Painted first: a host told the scale may measure, which would lay the old one out again.
			paint(g.to);
			set(g.to);
			// ⚠ MEASURED AFTER THE NEW SCALE IS ON, which forces the layout: a picture narrower than its
			// column may be centred in it, and then its corner has moved with the size. In scroll
			// coordinates, so a nudge scroll anchoring makes during that layout is counted in already.
			const after = originOf(g.target, el.getBoundingClientRect?.() ?? g.box, g.s);
			to.x += after.x - g.origin.x;
			to.y += after.y - g.origin.y;
			// Shown hard against its near edge, it stays there.
			const slip = slipped();
			if (slip.x !== null && g.at.x > 0) to.x = el.scrollLeft + slip.x;
			if (slip.y !== null && g.at.y > 0) to.y = el.scrollTop + slip.y;
		}
		el.scrollLeft = to.x;
		el.scrollTop = to.y;
	};

	const apply = () => {
		frame = null;
		const notches = notchesHeld;
		notchesHeld = 0;
		const from = gesture ? gesture.to : clampScale(get(), min, max);
		const to = clampScale(stepZoom(from, notches, step), min, max);
		// Wheeled against the end of the range, there is nothing to show or to settle.
		if (!gesture && to === from) return;
		if (!gesture) begin();
		const g = gesture;
		if (to !== from) {
			followScroll(g);
			g.to = to;
			const k = to / g.from;
			const along = (scroll, pointer, origin, reach) => Math.min(reach(k), Math.max(0, anchoredScroll({
				scroll, pointer, originBefore: origin, originAfter: origin, from, to,
			})));
			g.at.x = along(g.at.x, (cursor.x - g.box.left) / g.s - (el.clientLeft || 0), g.origin.x, g.reachX);
			g.at.y = along(g.at.y, (cursor.y - g.box.top) / g.s - (el.clientTop || 0), g.origin.y, g.reachY);
			// Inside the picture a pixel is `from` of the box's: the `zoom` it is resting at scales it.
			if (g.target?.style) {
				g.target.style.transform = `translate(${(g.scroll.x - g.at.x) / g.from}px, ${(g.scroll.y - g.at.y) / g.from}px) scale(${k})`;
			}
			holdPins(g, k);
			onPreview();
		}
		clearTimeout(rest);
		rest = setTimeout(settle, WHEEL_REST_MS);
	};

	const onWheel = (ev) => {
		// Sideways only (Shift+wheel, a trackpad swiped across) is not a zoom: that one still scrolls.
		const notches = wheelNotches(ev);
		if (!notches) return;
		ev.preventDefault();
		notchesHeld += notches;
		cursor = { x: ev.clientX, y: ev.clientY };
		if (frame !== null) return;
		// No frames to wait for (a test, a headless page): spend it now, and lay it out.
		if (typeof globalThis.requestAnimationFrame !== "function") {
			apply();
			settle();
			return;
		}
		frame = globalThis.requestAnimationFrame(apply);
	};

	el.addEventListener("wheel", onWheel, { passive: false });
	const unwire = () => {
		el.removeEventListener("wheel", onWheel, { passive: false });
		// A repaint replaces the box: a frame still owed to the old one must not zoom it.
		if (frame !== null) globalThis.cancelAnimationFrame?.(frame);
		frame = null;
		// But a size the reader has already been shown is theirs, and goes to the host.
		settle();
	};
	// A notch still waiting for its frame is spent first: the frame would come after the host has
	// measured, or taken the box out of the document.
	unwire.settle = () => {
		if (frame !== null) {
			globalThis.cancelAnimationFrame?.(frame);
			apply();
		}
		settle();
	};
	return unwire;
}
