// Wheel-zoom and drag-pan over a BOARD: an element with a fixed notional size that the reader
// moves around inside a window, the way utils/image-zoom-window.js moves a picture.
//
// WHY IT IS NOT THAT FILE. ImageZoomWindow is a window wrapped around a picture, and it carries
// things a board does not want (`pickPoint`, `watchPoints`, an overlay sized onto a photograph) and
// wants one thing it does not have: somewhere to put a diagram that has no natural size to learn
// from an image `load` event. It is also load-bearing for the travel maps and the book reader, so
// this is a NEW file over the same arithmetic rather than a refactor of that one. The two share
// utils/image-zoom.js, which is where the interesting half lives and is already pure and tested.
// ImageZoomWindow adopting this is a follow-up and an explicit non-goal here.
//
// THE ONE REAL DIFFERENCE, and it is deliberate. ImageZoomWindow sets an explicit pixel WIDTH and
// refuses a CSS transform, because scaling a bitmap resamples it and a flowchart zoomed into would
// go soft exactly when the reader wanted the small print. A board is not a bitmap. Its portraits,
// its strokes and its text are all redrawn by the browser at whatever scale they are given, so a
// transform costs no sharpness, composites instead of forcing a re-layout of every node on every
// frame of a drag, and scales the WHOLE diagram uniformly — which is what zooming a mind map has to
// mean. Fixed-size nodes on a shrinking board would pile into an unreadable heap the moment anyone
// zoomed out to see the whole web.

import {
	anchoredOffset, centreOffset, clampPan, clampZoom, fitScale, stepZoom, wheelNotches,
} from "./image-zoom.js";
import { GLIDE_WINDOW_MS, glideStep, throwVelocity, worthGliding } from "./pan-glide.js";
import { prefersReducedMotion } from "./reduced-motion.js";
import { hostWindow } from "./detached-window.js";
import { HostFrame } from "./host-frame.js";

export class ZoomPanSurface {
	/**
	 * @param {object} spec
	 * @param {HTMLElement} spec.view     The window the board is seen through. Events land here.
	 * @param {HTMLElement} spec.content  The board itself, positioned and scaled by this class.
	 * @param {number} spec.naturalWidth  The board's notional size, in CSS pixels at 1:1.
	 * @param {number} spec.naturalHeight
	 * @param {string} [spec.controls]    Selector for children a LEFT press must NOT pan from.
	 * @param {string} [spec.menus]       Selector for children a RIGHT press must not pan from
	 *                                    either: chrome floating OVER the board, which a reader
	 *                                    aims at rather than drags. They keep the browser's own
	 *                                    menu too, where the host has left one. Everything else
	 *                                    pans on a right drag, `controls` included: that is the
	 *                                    whole point of the right button.
	 * @param {number} [spec.zoomStep]    What ONE wheel notch multiplies the scale by. Defaults to
	 *                                    the shared `ZOOM_STEP`, which is sized for reading a
	 *                                    flowchart: a fifth each way, so a fitted picture reaches
	 *                                    full size in a handful of notches. A board being ARRANGED
	 *                                    rather than read wants a gentler one -- see the relationship
	 *                                    map, where a notch that size overshoots the size the reader
	 *                                    was aiming for every time.
	 * @param {Function} [spec.onChange]  Called after every paint, for a caller that has its own
	 *                                    pixel-sized furniture to keep in step.
	 * @param {object} [spec.bounds]      The part of the board that has anything on it, as
	 *                                    `{left, top, right, bottom}` in the board's own pixels at
	 *                                    1:1, and free to reach past the board's own box on any side.
	 *                                    It is what `fit` frames and what the pan keeps a sliver of
	 *                                    in the window. Absent, it is the board itself. See
	 *                                    `setNaturalSize`.
	 * @param {Function} [spec.yields]    `ev => boolean`: a LEFT press this surface leaves alone,
	 *                                    for a caller with a gesture of its own on open board (the
	 *                                    relationship map's selection box, on a Shift press). Asked
	 *                                    after the glide is caught, so the press still stops a
	 *                                    sliding board.
	 */
	constructor({
		view, content, naturalWidth, naturalHeight, controls = "", menus = "", zoomStep = 0, onChange = null,
		bounds = null, yields = null,
	} = {}) {
		this._view = view ?? null;
		this._content = content ?? null;
		this._naturalWidth = Number(naturalWidth) || 0;
		this._naturalHeight = Number(naturalHeight) || 0;
		this._bounds = readBox(bounds);
		this._yields = typeof yields === "function" ? yields : null;
		this._controls = controls;
		this._menus = menus;
		// Zero, absent and nonsense all mean "the shared default", which `stepZoom` supplies rather
		// than this constructor: one place decides what an unusable step falls back to.
		this._zoomStep = Number(zoomStep) || 0;
		this._onChange = onChange;

		this._scale = 1;
		// The board's top-left corner measured from the viewport's. Negative on either axis is
		// ordinary: a board larger than the window, or one dragged up and to the left.
		this._offset = { x: 0, y: 0 };
		// True while the board is sized and centred to the window, which is how it opens. The first
		// deliberate zoom or drag turns it off, so a reader who has put a corner where they want it
		// and then drags the window bigger gets more of that corner rather than being yanked out.
		this._fitting = true;

		// The viewport's size, REMEMBERED rather than asked for. Every paint derives its numbers
		// from these two, and reading them back off the element in the same breath makes the browser
		// flush the layout it was just handed — once per wheel notch, and once per pointermove for
		// as long as a drag lasts, which is 60-120 forced reflows a second.
		this._viewW = 0;
		this._viewH = 0;

		this._pan = null;
		// The frame a pending pan is waiting on, so many pointer moves collapse into one paint. A
		// HostFrame because the map can be popped out and back in while one is pending, and a frame
		// has to be cancelled in the window it was asked of (utils/host-frame.js).
		this._paintFrame = new HostFrame(() => this._host());
		// The tail of the pointer's journey, for reading the speed off a release. Trimmed to the
		// window utils/pan-glide.js reads, so a minute-long drag keeps a dozen samples and not
		// several thousand.
		this._marks = [];
		// The throw still being paid out, `{ velocity, at }`, and the frame it is waiting on.
		this._glide = null;
		this._glideFrame = new HostFrame(() => this._host());
		// Whether the press now under way was made to CATCH a sliding board. See `_onCaughtClick`.
		this._caught = false;
		// The same question with the button forgotten, for a caller with a gesture of its own on
		// this element. See `caughtGlide`.
		this._caughtGlide = false;
		this._observer = null;
		this._bound = null;
		// Whether the board's fixed width/height/origin have been written. See `_sizeContent`.
		this._sized = false;
	}

	/** Wire the listeners and put the board in the middle. */
	attach() {
		if (!this._view || !this._content) return this;
		// ONE table, read by both `attach` and `destroy`. Spelled out twice, a gesture added to one
		// list and not the other leaks a listener on every window that is opened and closed.
		// Not passive: the whole point is to preventDefault the page scroll and zoom instead.
		this._bound = [
			["wheel", this._onWheel.bind(this), { passive: false }],
			["pointerdown", this._onPanStart.bind(this)],
			["pointermove", this._onPanMove.bind(this)],
			["pointerup", this._onPanEnd.bind(this)],
			["pointercancel", this._onPanCancel.bind(this)],
			["lostpointercapture", this._onPanLost.bind(this)],
			["dblclick", this._onDoubleClick.bind(this)],
			["contextmenu", this._onContextMenu.bind(this)],
			// ⚠ CAPTURE, and the only listener here that is. It has to reach the click BEFORE the
			// board's own handlers do, since its whole job is to take that one click away from
			// them. See `_onCaughtClick`.
			["click", this._onCaughtClick.bind(this), { capture: true }],
		];
		for (const [type, handler, opts] of this._bound) {
			this._view.addEventListener(type, handler, opts);
		}

		// The board's own size never changes, so it is written ONCE here rather than on every
		// frame of every pan (see `apply`).
		this._sizeContent();

		// A board has no `load` event to wait for — its size is a constant this class was handed —
		// so unlike a picture it can be measured and fitted at once.
		this._watchViewportSize();
		this.fit();
		return this;
	}

	/** Take every listener back off. Safe to call twice, and on a surface that never attached. */
	destroy() {
		this._observer?.disconnect();
		this._observer = null;
		this._paintFrame.cancel();
		this._stopGlide();
		if (this._view && this._bound) {
			// ⚠ THE OPTIONS GO BACK TOO. `removeEventListener` matches on the CAPTURE flag as well
			// as the type and the function, so dropping the third argument here would leave the
			// capturing click listener wired to a dead surface on every window that is closed.
			for (const [type, handler, opts] of this._bound) {
				this._view.removeEventListener(type, handler, opts);
			}
		}
		this._bound = null;
		this._pan = null;
		this._marks = [];
		this._sized = false;
	}

	get scale() { return this._scale; }
	get offset() { return { ...this._offset }; }
	/**
	 * Whether the press now under way was made to CATCH a sliding board.
	 *
	 * For a caller with a gesture of its own on this same element, so that a press meaning only
	 * "stop" does not also perform it. This surface answers the question for itself by swallowing
	 * the click a caught press derives (`_onCaughtClick`), but that can only cover the left button
	 * and only the click -- a gesture read off the pointerup, as utils/relmap-drag.js reads its
	 * right press, has to ask outright. Written by every `_onPanStart`, so it is about THIS press
	 * and is cleared by the next one whether or not that one catches anything.
	 */
	get caughtGlide() { return this._caughtGlide; }
	/**
	 * The viewport's own size, from the measurement this surface already keeps up to date.
	 *
	 * Here so that chrome placing itself over the board does not have to measure the viewport
	 * for itself. `_measure` is the one place that touches the DOM for this and a ResizeObserver
	 * keeps it fresh, so asking costs nothing -- while a `getBoundingClientRect` on every painted
	 * frame of a pan is a forced layout of the whole board per frame.
	 */
	get viewSize() { return { width: this._viewW, height: this._viewH }; }
	/**
	 * Where the reader has put the board, for putting it back after a reload (utils/window-restore.js):
	 * the scale, and the point of the board at the window's top-left corner, in the board's own pixels
	 * at 1:1. Null while the board is still fitted, which is how it opens anyway.
	 *
	 * ⚠ THE CORNER AND NOT THE MIDDLE. A minimized window measures as nothing, and a middle worked
	 * out of a viewport of no size is the corner by another name -- so a window saved while minimized
	 * would come back pushed half a window down and to the right. The corner needs no size at all, and
	 * the window is put back at the size it had, so the two read the same.
	 */
	get placement() {
		if (this._fitting) return null;
		const s = this._scale;
		return { scale: s, left: -this._offset.x / s, top: -this._offset.y / s };
	}

	/**
	 * Put the board back where `placement` said it was. Returns whether it could: a placement with any
	 * part that is not a number leaves the board as it is.
	 *
	 * Measured first, because a window that has only just been put at its size has not told the
	 * ResizeObserver yet, and the clamp in `apply` would hold the board against the size it had a
	 * moment ago.
	 */
	place(placement) {
		const scale = Number(placement?.scale);
		const left = Number(placement?.left);
		const top = Number(placement?.top);
		if (!(scale > 0) || !Number.isFinite(left) || !Number.isFinite(top)) return false;
		this._stopGlide();
		this._measure();
		this._fitting = false;
		this._scale = clampZoom(scale);
		this._offset = { x: -left * this._scale, y: -top * this._scale };
		this.apply();
		return true;
	}
	/**
	 * The board this surface is showing has become a different SIZE.
	 *
	 * Not a thing a picture ever does, which is why the size arrived in the constructor and is
	 * otherwise treated as a constant. A DOM board can: the relationship map's sheet grows with the
	 * number of people on it, so somebody else adding a portrait can change it under an open window.
	 *
	 * Only re-fits when the reader has not placed the board themselves. Somebody who has zoomed
	 * into a corner to read it keeps their corner; re-fitting under them would throw away the very
	 * thing they were looking at, which is the rule the whole live-update path is built on.
	 */
	setNaturalSize(width, height, bounds) {
		const w = Number(width) || 0;
		const h = Number(height) || 0;
		const resized = !!w && !!h && (w !== this._naturalWidth || h !== this._naturalHeight);
		// ⚠ `undefined` IS "NOT SAID", AND NOT "BACK TO THE BOARD". A caller that only knows the size
		// must not throw away the bounds another call set; `null` is how a caller says there are none.
		const box = bounds === undefined ? this._bounds : readBox(bounds);
		const reboxed = !sameBox(box, this._bounds);
		if (!resized && !reboxed) return;
		if (resized) {
			this._naturalWidth = w;
			this._naturalHeight = h;
			this._sized = false;
		}
		this._bounds = box;
		// ⚠ A NEW SHEET RE-FITS, BUT A NEW EDGE ONLY RE-FITS WHEN SOMETHING HAS GONE OUT OF SIGHT. The
		// board changing size moves everything on it, so a fitted board is fitted again. The bounds
		// changing is usually one portrait just put down on paper the reader could see, and re-fitting
		// for that would shrink and re-centre the whole board under them after every drop past the
		// sheet -- the map fighting the hand arranging it. So the view stays put, unless that drop
		// (or somebody else's) landed where this window cannot show it.
		if (this._fitting && (resized || !this._boxInView())) this.fit();
		else this.apply();
	}

	/**
	 * What `fit` frames and the pan holds a sliver of: the bounds a caller set, or the board itself.
	 * In the board's own pixels at 1:1.
	 */
	_box() {
		return this._bounds ?? { left: 0, top: 0, right: this._naturalWidth, bottom: this._naturalHeight };
	}

	/** Whether all of `_box` is inside the window at the scale and pan painted now. */
	_boxInView() {
		const box = this._box();
		const s = this._scale;
		// A pixel of give, so a box fitted exactly edge to edge is not taken for one spilling out.
		return this._offset.x + box.left * s >= -1
			&& this._offset.y + box.top * s >= -1
			&& this._offset.x + box.right * s <= this._viewW + 1
			&& this._offset.y + box.bottom * s <= this._viewH + 1;
	}

	/**
	 * Follow the window as it is dragged bigger, rather than snapping once it is let go.
	 *
	 * AppV1 only reports a resize on mouse-UP, so hanging the re-fit off that leaves the board the
	 * old size for the whole drag and then jumps — which reads as the window being broken until you
	 * release it. A ResizeObserver follows it frame by frame and also catches the resizes AppV1
	 * never reports at all (a maximise, a setPosition from code).
	 */
	_watchViewportSize() {
		this._measure();
		// The observer of the window the board is in: one from the main window does not follow an
		// element in a window the map has been popped out into.
		const Observer = this._host().ResizeObserver;
		if (!Observer) return;
		this._observer?.disconnect();
		// Measured FIRST and unconditionally: the remembered size is what clampPan bounds a drag
		// against, so it has to keep up whether or not the board is re-fitting.
		this._observer = new Observer(() => {
			this._measure();
			if (this._fitting) this.fit();
			// ⚠ AND A PLACED BOARD IS CLAMPED AGAIN. Its corner is kept, but a window shrunk under it
			// (or put back from a maximise) can leave the whole board out of sight until the next pan
			// or zoom happened to clamp it. `apply` is where the clamp lives.
			else this.apply();
		});
		this._observer.observe(this._view);
	}

	/** The one place that touches the DOM for the viewport's size. */
	_measure() {
		if (!this._view) return;
		this._viewW = this._view.clientWidth;
		this._viewH = this._view.clientHeight;
	}

	/** The board's painted size in window pixels, at the current scale. */
	painted() {
		return {
			width: this._naturalWidth * this._scale,
			height: this._naturalHeight * this._scale,
		};
	}

	/** Size the board to the window and centre it, until somebody zooms or drags. */
	fit() {
		if (!this._view) return;
		// A board being put back where it belongs is not one that should still be drifting.
		this._stopGlide();
		this._fitting = true;
		// THE BOUNDS AND NOT THE BOARD, which are the same box until somebody stands off the sheet.
		// The offset is still the BOARD's top-left corner, so the box's own corner is taken back off
		// the centring: a box starting left of the board puts the board right of where it centres.
		const box = this._box();
		const boxW = box.right - box.left;
		const boxH = box.bottom - box.top;
		this._scale = fitScale({
			imageWidth: boxW,
			imageHeight: boxH,
			viewWidth: this._viewW,
			viewHeight: this._viewH,
		});
		const at = centreOffset({
			paintedWidth: boxW * this._scale, paintedHeight: boxH * this._scale,
			viewWidth: this._viewW, viewHeight: this._viewH,
		});
		this._offset = {
			x: Math.round(at.x - box.left * this._scale),
			y: Math.round(at.y - box.top * this._scale),
		};
		this.apply();
	}

	/** Zoom, keeping `anchor` (a point in viewport coordinates) over the same speck of board. */
	zoomTo(scale, anchor = null) {
		const from = this._scale;
		const to = clampZoom(scale);
		// After the early return: a zoom that lands on the scale the board is already at moved
		// nothing, so it is no more a deliberate placement than a press that never dragged.
		if (to === from) return;
		// A zoom picks a point and holds it under the cursor. A throw still paying out would drag
		// that point straight back off it, so the throw ends here.
		this._stopGlide();
		this._fitting = false;
		this._scale = to;
		const x = anchor?.x ?? this._viewW / 2;
		const y = anchor?.y ?? this._viewH / 2;
		this._offset = {
			x: anchoredOffset({ offset: this._offset.x, pointer: x, from, to }),
			y: anchoredOffset({ offset: this._offset.y, pointer: y, from, to }),
		};
		this.apply();
		// ⚠ AND A PAN UNDER WAY STARTS AGAIN FROM HERE. A pan rebuilds the offset from the one it was
		// pressed at plus the travel since (`_onPanMove` says why), so a zoom in the middle of one, which
		// has just moved the offset to hold a point under the cursor, was thrown away by the very next
		// move and the board jumped. Re-based on where the pointer last was, the next move carries on
		// from the board as the zoom left it.
		if (this._pan) {
			this._pan.x = this._pan.lastX;
			this._pan.y = this._pan.lastY;
			this._pan.offsetX = this._offset.x;
			this._pan.offsetY = this._offset.y;
		}
	}

	/** Paint the current scale and position. */
	apply() {
		if (!this._content || !this._naturalWidth) return;
		// Clamped here rather than in the pan handler, so a zoom-out that leaves the board off in a
		// corner is caught as well as a drag that does.
		//
		// ⚠ A SLIVER OF THE BOUNDS, NOT OF THE BOARD. With somebody standing well off the sheet, the
		// board's own box is not the edge of what there is to see, and holding the pan to it would
		// refuse to let the reader bring that person into the middle of the window. So the clamp is
		// asked about the bounds' corner on screen, and the answer taken back to the board's.
		const box = this._box();
		const s = this._scale;
		this._offset = {
			x: clampPan({ offset: this._offset.x + box.left * s, painted: (box.right - box.left) * s, view: this._viewW })
				- box.left * s,
			y: clampPan({ offset: this._offset.y + box.top * s, painted: (box.bottom - box.top) * s, view: this._viewH })
				- box.top * s,
		};
		// TRANSFORM ONLY. The other three are constants of the board this surface was handed, so
		// re-setting a width that cannot have changed is three needless style invalidations on every
		// frame of a drag. A pan reaches this once per PAINTED frame rather than once per pointer
		// event (see `_schedule`) — a 125Hz mouse delivers more moves than the browser paints, and
		// each surplus one would cost the whole `onChange` chain behind this as well as the write.
		if (!this._sized) this._sizeContent();
		this._content.style.transform =
			`translate(${this._offset.x}px, ${this._offset.y}px) scale(${this._scale})`;
		this._onChange?.(this);
	}

	/**
	 * The board's fixed size and origin, written once.
	 *
	 * Lazily as well as from `attach`, so a surface driven without one (a fit or a zoom before the
	 * listeners are wired) still paints against a sized board rather than a collapsed one.
	 */
	_sizeContent() {
		if (!this._content || !this._naturalWidth) return;
		const style = this._content.style;
		style.width = `${this._naturalWidth}px`;
		style.height = `${this._naturalHeight}px`;
		style.transformOrigin = "0 0";
		this._sized = true;
	}

	/**
	 * Where a pointer event landed, as a percentage of the BOARD.
	 *
	 * The conversion every gesture needs: a drop, a drag, a click on empty board. Returns null off
	 * the board or before the surface has been measured, rather than a percentage outside 0-100
	 * that a caller would have to know to distrust.
	 */
	pointToPercent(ev) {
		const rect = this._view?.getBoundingClientRect?.();
		const { width, height } = this.painted();
		if (!rect || !(width > 0) || !(height > 0)) return null;
		const x = ev.clientX - rect.left - this._offset.x;
		const y = ev.clientY - rect.top - this._offset.y;
		return { left: (x / width) * 100, top: (y / height) * 100 };
	}

	/** How far a travel in window pixels moves something measured in board percentages. */
	deltaToPercent(dx, dy) {
		const { width, height } = this.painted();
		if (!(width > 0) || !(height > 0)) return { left: 0, top: 0 };
		return { left: (dx / width) * 100, top: (dy / height) * 100 };
	}

	/** The other way round: how many window pixels a travel in board percentages is, at the scale painted now. */
	percentToDelta(left, top) {
		const { width, height } = this.painted();
		return { dx: (left / 100) * width, dy: (top / 100) * height };
	}

	/** Where a pointer event landed, relative to the viewport's own top-left. */
	anchorFor(ev) {
		const rect = this._view?.getBoundingClientRect?.();
		if (!rect) return null;
		return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
	}

	_onWheel(ev) {
		// HOW MUCH OF A NOTCH, not which way. A trackpad and a free-spinning wheel send a stream of
		// small deltas where a detent sends one big one, and zooming a whole step per event turns
		// either of those into a board that leaps past the size the reader wanted. `wheelNotches`
		// says the rest.
		const notches = wheelNotches(ev);
		if (!notches) return;
		ev.preventDefault();
		// Before the zoom rather than inside it: a notch that lands on the scale the board is
		// already at (the ends of the range) still means the reader has taken hold of the board.
		this._stopGlide();
		this.zoomTo(stepZoom(this._scale, notches, this._zoomStep), this.anchorFor(ev));
	}

	/**
	 * A drag moves the board, with either button. Pointer capture, so a fast drag that leaves the
	 * window keeps moving it and the pointerup still arrives when the cursor is out over the canvas.
	 *
	 * A LEFT PRESS THAT LANDED ON A CONTROL STARTS NO PAN, and the reason is the capture rather
	 * than politeness. `setPointerCapture` RETARGETS every later event from that pointer —
	 * including the pointerup the browser derives the `click` from — at the capturing element. The
	 * viewport is an ancestor of every node on the board, so capturing here makes the click fire at
	 * the viewport, `closest()` find nothing, and every portrait in the window dead on a click that
	 * never moved a pixel. Releasing the capture on pointerup does not undo it: the click inherits
	 * its target from the already-retargeted pointerup. So the press has to be recognised BEFORE
	 * the capture.
	 *
	 * AND THAT IS EXACTLY WHY THERE IS A RIGHT-DRAG (user, 2026-09-06). The rule above is sound and
	 * it is also, from the reader's chair, the board refusing to move: the controls it steps aside
	 * for are a web of lines laid over the whole diagram, so a press aimed at open paper that lands
	 * a few pixels onto a stroke does nothing at all, and the harder you try the more lines there
	 * are to hit. The right button skips the question. It pans from wherever it is pressed, because
	 * a right press derives no `click` for the retargeting to spoil: what it derives is the
	 * `contextmenu` this surface shuts anyway (see `_onContextMenu`). Only `menus` refuses it, and
	 * only for chrome standing OVER the board — a panel the reader is aiming at, which must not
	 * slide the ground out from under the press that was meant for its buttons.
	 */
	_onPanStart(ev) {
		if (!this._view || this._pan) return;
		// ⚠ BEFORE EVERY GUARD BELOW, and on any button. Catching a sliding board is not a pan and
		// has nothing to do with whether this press is allowed to become one: a hand put down on a
		// moving board stops it, whether it landed on open paper, on a portrait, or on a line. A
		// glide that could only be stopped by pressing the right kind of thing would be a board
		// that ignores you, which is the exact complaint the right-drag below exists to answer.
		const caught = this._stopGlide();
		// ⚠ BUT ONLY A LEFT PRESS ARMS THE FLAG, because only a left press derives the `click` the
		// flag exists to be spent on. A right or middle press derives none (a `contextmenu` and an
		// `auxclick` respectively), so arming on one leaves a `true` with nothing to consume it --
		// and `_onCaughtClick` would then eat the next click that arrives without a press of its
		// own in front of it, which is exactly what a keyboard activation of a portrait or a button
		// on this board is. The write itself is unconditional, so a press that caught nothing still
		// clears whatever the one before it left behind.
		this._caught = caught && ev.button === 0;
		// AND THE SAME ANSWER WITH THE BUTTON FORGOTTEN. The click swallow above can only speak for
		// the left button, but "this press meant stop and nothing else" is true of every button --
		// and the right one now carries a gesture of its own that fires on a press that stayed put,
		// which is exactly what a press made to catch a board is. Written here beside the flag it
		// belongs with, and unconditionally, so a press that caught nothing clears the last one.
		this._caughtGlide = caught;
		const right = ev.button === 2;
		if (ev.button !== 0 && !right) return;
		// ONE BUTTON AT A TIME. A right press while a portrait is already being dragged with the
		// left is not a pan: it would slide the board out from under the drag and leave the two
		// gestures fighting over the same pointer. `buttons` counts everything held, so anything
		// past the single bit for the button that was just pressed means another was already down.
		// A host that reports no `buttons` at all (the tests' fake events) compares false and pans.
		if (ev.buttons > 2) return;
		const refuse = right ? this._menus : this._controls;
		if (refuse && ev.target?.closest?.(refuse)) return;
		// A LEFT PRESS THE CALLER HAS A GESTURE OF ITS OWN FOR. No capture and no preventDefault, for
		// the reason the controls above get none: the caller takes the pointer itself, if and when
		// the press turns out to be a drag.
		if (!right && this._yields?.(ev)) return;
		ev.preventDefault();
		this._pan = {
			id: ev.pointerId,
			x: ev.clientX,
			y: ev.clientY,
			offsetX: this._offset.x,
			offsetY: this._offset.y,
			// Where the pointer last was, for a zoom that has to re-base the pan on it. See `zoomTo`.
			lastX: ev.clientX,
			lastY: ev.clientY,
		};
		// The trail starts at the press, so a flick made of a single move still has two points to
		// take a speed from. Every earlier drag's marks go with it.
		this._marks = [{ t: this._now(), x: ev.clientX, y: ev.clientY }];
		this._view.classList.add("stonetop-zoom-pan--panning");
		this._view.setPointerCapture?.(ev.pointerId);
	}

	/**
	 * From the offset the drag STARTED at plus the total travel, never from the last position plus
	 * a delta: the clamp in `apply` would otherwise eat a pixel off each move, and a drag along an
	 * edge would creep away from the cursor.
	 */
	_onPanMove(ev) {
		if (!this._pan || ev.pointerId !== this._pan.id) return;
		// A MOVE WITH NO BUTTON HELD is a release this surface never heard (an Alt-Tab mid-drag, say).
		// Followed, the board would trail the cursor with nothing held and refuse every new pan.
		// Not a throw: the hand let go some time ago. A host that reports no `buttons` at all (the
		// tests' fake events) compares false and carries on, as in utils/relmap-drag.js.
		if (ev.buttons === 0) { this._onPanLost(ev); return; }
		const dx = ev.clientX - this._pan.x;
		const dy = ev.clientY - this._pan.y;
		this._pan.lastX = ev.clientX;
		this._pan.lastY = ev.clientY;
		// A press that never moved is not a placement: it leaves the board fitted, so a window
		// resized afterwards still re-fits rather than being stuck where a stray click left it.
		if (dx || dy) this._fitting = false;
		this._offset = { x: this._pan.offsetX + dx, y: this._pan.offsetY + dy };
		// ⚠ MARKED PER EVENT, and deliberately NOT inside the coalesced paint below. The speed of a
		// throw is a fact about the hand, not about how often the browser got round to drawing: a
		// trail sampled once per painted frame would read a 125Hz mouse at half its real rate on a
		// good machine and at a quarter of it on a machine that was busy, so the same flick would
		// glide a different distance depending on what else the tab was doing.
		this._mark(ev);
		// ⚠ ONCE PER PAINTED FRAME, not once per pointer event. `apply` says it plainly: a 125Hz
		// mouse delivers more moves than the browser paints, and every surplus one costs the whole
		// `onChange` chain behind it as well as the transform -- on the relationship map that is a
		// board query and a class sweep per event. The node drag beside this (utils/relmap-drag.js)
		// coalesces the same way and for the same reason. Zoom and `fit` stay synchronous: they are
		// one-shot, and a frame's delay on them would be felt.
		this._schedule();
	}

	/**
	 * Paint the pending offset on the next frame, and only once however many moves arrive first.
	 *
	 * Off the frames of the board's own window (`_host`), as utils/relmap-drag.js schedules its own
	 * coalesced paint: one convention for the two things batching against the same board. A host with no `requestAnimationFrame`
	 * paints synchronously rather than not at all.
	 */
	_schedule() {
		const coming = this._paintFrame.ask(() => {
			// The surface may have been torn down between the request and the frame.
			if (this._bound) this.apply();
		});
		if (!coming) this.apply();
	}

	/**
	 * A press taken away by the platform, rather than let go of.
	 *
	 * ⚠ THE FLAGS ARE DROPPED HERE AND NOT IN `_onPanEnd`, AND THAT IS THE WHOLE DIFFERENCE. A
	 * press that ends normally is followed by the very click `_caught` was armed for, so clearing
	 * it on the pointerup would disarm it a moment before it could be spent. A CANCELLED press
	 * derives no click at all -- a touch the platform took for a system gesture, a pen lifted off
	 * the tablet, a window losing the pointer -- so a flag left armed here sits waiting, and the
	 * next click to arrive with no pointer press in front of it is a KEYBOARD activation of a
	 * portrait or a swatch. Swallowing that is the exact fault the left-button restriction in
	 * `_onPanStart` exists to rule out.
	 *
	 * BEFORE THE DELEGATION AND NOT UNDER IT: `_onPanEnd` returns at its first line when the press
	 * was never a pan, which is every press that landed on a control -- and those are the presses
	 * this is most about, since a press aimed at a portrait is how a reader catches a board.
	 */
	_onPanCancel(ev) {
		this._caught = false;
		this._caughtGlide = false;
		this._onPanEnd(ev);
	}

	/**
	 * A pan whose pointer went away without a pointerup: the capture taken off it, or a move made
	 * with no button held (`_onPanMove`). Ended as a cancel, so no throw and no click left armed.
	 *
	 * ⚠ ONLY WHILE A PAN IS LIVE. `lostpointercapture` also fires after every ordinary release,
	 * BETWEEN the pointerup and the click, and dropping `_caught` there would let through the very
	 * click it was armed to swallow. The same rule utils/drag-scroll.js keeps.
	 */
	_onPanLost(ev) {
		if (!this._pan || ev.pointerId !== this._pan.id) return;
		this._caught = false;
		this._caughtGlide = false;
		// A lost capture has nothing left to release; a move with no button held still holds it.
		this._onPanEnd(ev, { thrown: false, release: ev.type !== "lostpointercapture" });
	}

	_onPanEnd(ev, { thrown = ev.type !== "pointercancel", release = true } = {}) {
		if (!this._pan || ev.pointerId !== this._pan.id) return;
		// ⚠ CLEARED BEFORE THE RELEASE. `releasePointerCapture` can fire `lostpointercapture` there
		// and then, and with the pan still set that would end it a second time, as a cancel, and
		// take the throw away from an ordinary let-go.
		this._pan = null;
		if (release) this._view.releasePointerCapture?.(ev.pointerId);
		this._view.classList.remove("stonetop-zoom-pan--panning");
		// The release carries a position of its own, and on a fast flick it is the last few pixels
		// of the throw. `_mark` shrugs off a host that gave us no coordinates to read.
		this._mark(ev);
		// The last move may still be waiting on a frame, and the pointer is gone: paint where it
		// finished rather than leaving the board a few pixels behind where it was let go.
		this._paintNow();
		// A CANCEL IS NOT A THROW. It is the platform taking the gesture away (a system gesture, a
		// pen leaving the tablet, a window losing the pointer), and finishing it off with a flourish
		// the reader never asked for would be the board moving on its own.
		if (!thrown) { this._marks = []; return; }
		this._startGlide(throwVelocity(this._marks, this._now()));
		this._marks = [];
	}

	/** Add one point to the trail a throw is read from, and drop the ones that have aged out. */
	_mark(ev) {
		if (!Number.isFinite(ev?.clientX) || !Number.isFinite(ev?.clientY)) return;
		const t = this._now();
		this._marks.push({ t, x: ev.clientX, y: ev.clientY });
		// Only to keep a long drag from hoarding thousands of points: which of the survivors count
		// is `throwVelocity`'s question, asked again against the moment of the RELEASE. Hence the
		// floor of two, so trimming can never be what decides a throw.
		while (this._marks.length > 2 && t - this._marks[0].t > GLIDE_WINDOW_MS) this._marks.shift();
	}

	/**
	 * The window the board is in, for its frames and its size observer: the main one, or the one the
	 * map has been popped out into. A main window out of sight stops handing out frames, and a
	 * popped-out map is very often the only thing in view. See utils/detached-window.js.
	 */
	_host() {
		return hostWindow(this._view);
	}

	/** The clock the trail and the glide are both timed on. */
	_now() {
		return globalThis.performance?.now?.() ?? Date.now();
	}

	/** Drop any pending frame and paint immediately. */
	_paintNow() {
		if (!this._paintFrame.pending) return;
		this._paintFrame.cancel();
		this.apply();
	}

	/**
	 * Let a thrown board keep going (user, 2026-09-06: "it slides a bit depending on velocity").
	 *
	 * WHAT IT IS FOR, beyond feeling nice. A relationship map is bigger than any window it is ever
	 * seen through, and the way a reader crosses it is a series of drags: grab, haul, let go, grab
	 * again. Without a glide, the reach of one gesture is the width of the window minus wherever the
	 * hand started, so getting from one end of a wide board to the other is four or five hauls, each
	 * one re-grabbing paper that has stopped dead. A throw turns those into one flick and a wait,
	 * and it turns "how far did I move it" into a thing the hand can aim with rather than measure.
	 *
	 * REFUSED OUTRIGHT WHERE LESS MOTION WAS ASKED FOR. Content that keeps moving after the reader
	 * stopped moving it is exactly what that setting is about, and here it costs nothing to honour:
	 * the drag itself is untouched, the board simply stops where it was let go, which is what it did
	 * before this existed.
	 */
	_startGlide(velocity) {
		if (!this._bound || !worthGliding(velocity) || prefersReducedMotion()) return;
		this._glide = { velocity, at: this._now() };
		this._askGlideFrame();
	}

	/** Book the next frame of the slide. */
	_askGlideFrame() {
		if (!this._glideFrame.ask(() => this._glideStep())) {
			// A host with no frames to hang an animation on gets no animation. `_schedule` paints
			// synchronously in the same spot because a pan MUST land where the pointer left it; a
			// glide is the opposite, a thing that only exists as motion, so there is nothing to
			// paint in one go and the board simply stops where it was let go.
			this._stopGlide();
		}
	}

	_glideStep() {
		// Torn down, or caught, between the request and the frame.
		if (!this._bound || !this._glide) return;
		const now = this._now();
		const { dx, dy, velocity } = glideStep({ velocity: this._glide.velocity, dt: now - this._glide.at });
		this._glide.at = now;
		this._glide.velocity = velocity;

		const wanted = { x: this._offset.x + dx, y: this._offset.y + dy };
		this._offset = { ...wanted };
		this.apply();

		// ⚠ AN AXIS THE CLAMP HELD IS AN AXIS THAT IS DONE. `apply` writes the bounded offset back,
		// so a board that has reached the end of its travel comes out of it somewhere other than
		// where this frame asked for. Kept alive, the glide would spend its whole remaining second
		// grinding against that edge while the reader waits for a board that has already stopped
		// (and, worse, holding the two axes hostage: a throw that runs off the right-hand edge would
		// stop climbing as well). Zeroed per axis, a diagonal throw that reaches one wall keeps
		// sliding along it, which is what every other surface a reader has ever thrown does.
		if (this._offset.x !== wanted.x) this._glide.velocity.x = 0;
		if (this._offset.y !== wanted.y) this._glide.velocity.y = 0;

		if (!worthGliding(this._glide.velocity)) this._stopGlide();
		else this._askGlideFrame();
	}

	/**
	 * End any slide still under way, and say whether there was one.
	 *
	 * The answer is what `_onPanStart` reads to tell a press that CAUGHT the board from a press that
	 * simply landed on a board sitting still, and it is the only way to tell them apart: by the time
	 * the click arrives the glide is long gone.
	 */
	_stopGlide() {
		const running = this._glide !== null;
		this._glideFrame.cancel();
		this._glide = null;
		return running;
	}

	/**
	 * The click that stopped a sliding board opens nothing.
	 *
	 * ⚠ WHY IT IS WORTH TAKING A CLICK AWAY. Stopping a glide is a press, and a press on this board
	 * is also how a portrait is opened, a line is picked up and a tie bar is dismissed. So without
	 * this, reaching out to halt a board mid-slide opens whichever face happened to be sailing under
	 * the cursor at that instant -- a dialog for somebody the reader was not even looking at, from a
	 * gesture that meant "stop". Every surface with momentum on it does the same thing: the tap that
	 * catches the scroll is consumed by the catching.
	 *
	 * `stopImmediatePropagation`, not `stopPropagation`, because the handlers being held off are on
	 * this same element: utils/relmap-drag.js wires its click to the viewport too, and at the target
	 * a plain stopPropagation would not keep the event from the listeners beside this one.
	 *
	 * ONE CLICK ONLY, and only after a LEFT press that actually caught something. The flag is written
	 * by every `_onPanStart`, so a press on a still board clears whatever the last one left behind;
	 * and it is armed only where a click is actually coming, so a right press that stopped the board
	 * cannot leave a `true` behind for the next innocent click to walk into. See `_onPanStart`.
	 */
	_onCaughtClick(ev) {
		if (!this._caught) return;
		this._caught = false;
		ev.stopImmediatePropagation?.();
		ev.preventDefault?.();
	}

	/**
	 * The browser's own menu, kept shut over the board.
	 *
	 * UNCONDITIONAL, and not "only once a right-drag has actually moved something", because the two
	 * cannot be told apart in time. Which end of the press this event arrives on is a PLATFORM
	 * convention: measured in Chromium on Windows it comes after the pointerup, and elsewhere it
	 * comes with the press. So a menu suppressed only once a drag had begun would still flash open
	 * under the cursor on one of them, on every single right press, before the reader had moved a
	 * pixel.
	 *
	 * AND IT DOES NOT LEAN ON THE HOST FOR IT. Foundry disables right-click across the whole
	 * document (`Game#activateListeners`), so inside the app this is belt and braces — but a
	 * surface whose own gesture only works because somebody else's listener happens to be there is
	 * one core release away from flashing a menu on every pan. `menus` is the way out for chrome
	 * that wants its press left alone, and it is the same list that refuses the pan: a menu offered
	 * over a board already sliding would be the worst of both.
	 */
	_onContextMenu(ev) {
		if (this._menus && ev.target?.closest?.(this._menus)) return;
		ev.preventDefault();
	}

	/** The gesture everyone tries first: out to the whole board, in to full size, under the cursor. */
	_onDoubleClick(ev) {
		if (this._controls && ev.target?.closest?.(this._controls)) return;
		ev.preventDefault();
		if (this._fitting) this.zoomTo(1, this.anchorFor(ev));
		else this.fit();
	}
}

/**
 * A box of bounds as the surface keeps it, or null for "the board itself". A box with no area, or
 * with a side that is not a number, is not a box: it would fit the board to nothing.
 */
function readBox(box) {
	if (!box || typeof box !== "object") return null;
	const left = Number(box.left);
	const top = Number(box.top);
	const right = Number(box.right);
	const bottom = Number(box.bottom);
	if (![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top) return null;
	return { left, top, right, bottom };
}

function sameBox(a, b) {
	if (!a || !b) return a === b;
	return a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;
}
