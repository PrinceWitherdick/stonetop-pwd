import { FrontOnOpen } from "./front-on-open.js";
import { mayClose, notePristineWork } from "./close-guard.js";
import { attrValue } from "./strings.js";
import { onePress } from "./one-press.js";
import { hostGuest, isDetaching, notifyNear, placeGuest, readerWindow, releaseHost } from "./detached-window.js";

// Minimum gap between progress re-renders. A long job reports once per document — a seeded
// world has several hundred — and each render is a full getData + template + setPosition;
// without this the job spends its wall clock on layout.
const PROGRESS_RENDER_MS = 150;

/**
 * Whether `column` is drawn at all. A column in a sheet tab the reader is not on, or in a minimized
 * window, has no box: it reads 0 down and across while still HOLDING its offset, and an offset written
 * to it is dropped. A stand-in with no layout (the test suite's) counts as drawn.
 */
export function isDrawn(column) {
	return typeof column?.getClientRects !== "function" || column.getClientRects().length > 0;
}

/** Whether `column` has more content than it shows, so it scrolls. */
function scrolls(column) {
	return column.scrollHeight > column.clientHeight || column.scrollWidth > column.clientWidth;
}

/** The one of `holders` ({ column }) that no other of them sits inside, or undefined for none. */
function innermost(holders) {
	return holders.find(h => !holders.some(o => o !== h && h.column.contains?.(o.column)));
}

/** How far down `column` the control `el` stands on screen, or null where `el` has no box. */
function topIn(el, column) {
	const top = el?.getBoundingClientRect?.().top;
	return top == null ? null : top - (column.getBoundingClientRect?.().top ?? 0);
}

/**
 * Base class for Stonetop's authoring dialogs (custom move, love letter, add inventory
 * item, monster builder, love-letter reader). It centralises the two pieces of lifecycle
 * every one of them repeated:
 *
 *  • FrontOnOpen, so a dialog launched from an actor sheet stays above it (below tooltips)
 *    — applied on render, started on activateListeners, stopped on close; and
 *  • the result-dialog protocol below, for a dialog whose caller awaits its answer.
 *
 * It also offers a tiny form-value reader so each dialog's `_save` stops re-declaring the
 * same `root.querySelector(sel)?.value ?? ""`, the throttled re-render every
 * long-running progress panel needs (see renderThrottled), and, for a window that redraws
 * under its reader, the scroll and the keyboard kept through the redraw (see
 * _keptScrollSelector).
 *
 * Subclasses set their own fields AFTER `super(options)`. When a subclass overrides
 * activateListeners / close / _render to add its own behaviour, it MUST call the matching
 * `super.…` so the FrontOnOpen lifecycle still runs.
 */
export class StonetopDialog extends Application {
	constructor(options = {}) {
		super(options);
		this._frontOnOpen = new FrontOnOpen(this);
		// Set by promise(); settled once by _resolveWith on finish, or null on cancel-close.
		// Named _resultResolve, not _resolve: a subclass is free to have a _resolve() METHOD
		// (CallUpDeepOnesDialog does), which a same-named field here would silently shadow.
		this._resultResolve = null;
		// renderThrottled bookkeeping; inert until a subclass calls it.
		this._throttledRenderAt = 0;
		this._throttledRenderTimer = null;
		// The detached browser window this one is in, while it is in one; see utils/detached-window.js.
		this._relmapHost = null;
	}

	// Throttled re-render, for a dialog fed by a per-document progress stream. A trailing
	// timer guarantees the last tick of a burst is drawn, so the panel never freezes one
	// update short of the truth — the reason this lives here rather than being re-written
	// per progress dialog, each with its own idea of whether that tick matters.

	/** Re-render at most every PROGRESS_RENDER_MS, with the final tick of a burst guaranteed. */
	renderThrottled() {
		const wait = PROGRESS_RENDER_MS - (Date.now() - this._throttledRenderAt);
		if (wait <= 0) { this.renderNow(); return; }
		if (this._throttledRenderTimer) return;
		this._throttledRenderTimer = setTimeout(() => { this._throttledRenderTimer = null; this.renderNow(); }, wait);
	}

	/** Re-render immediately, cancelling any pending throttled render. Subclasses may extend. */
	renderNow() {
		this._throttledRenderAt = Date.now();
		this._cancelThrottledRender();
		this.render(false);
	}

	_cancelThrottledRender() {
		if (this._throttledRenderTimer) { clearTimeout(this._throttledRenderTimer); this._throttledRenderTimer = null; }
	}

	// Result-dialog protocol: a caller awaits promise(); the dialog collects input and calls
	// _resolveWith(value) to settle it and close. Every exit resolves — a dialog dismissed by
	// Cancel, Escape or the X settles to null rather than leaving its caller awaiting forever.
	// A dialog nobody awaits simply never calls promise(), and these are inert.

	/** Open the dialog; resolves to the value passed to _resolveWith, or null if cancelled. */
	promise() {
		return new Promise(resolve => { this._resultResolve = resolve; this.render(true); });
	}

	/**
	 * Settle promise() with a result and close. `_resultResolve` is cleared first so close()'s
	 * own settle finds nothing and cannot re-resolve to null behind this.
	 *
	 * Settles AFTER the close, and in a `finally`, for exactly the reasons close() does: a
	 * caller queueing a follow-up dialog behind this one gets the floor rather than talking
	 * over the fade-out, and a close that throws still releases whoever was waiting. The two
	 * exits from a result dialog then have the same timing — before, the affirmative path
	 * resolved a beat earlier than Cancel did, which is the kind of difference nothing
	 * notices until something does.
	 *
	 * Async, but no caller awaits it: every call site is an event handler that fires and
	 * forgets, and the value it settles is delivered through promise().
	 */
	async _resolveWith(result) {
		const resolve = this._resultResolve;
		this._resultResolve = null;
		// A finish: the work was used, so the close-guard has nothing to ask.
		try { await this.close({ discard: true }); }
		finally { resolve?.(result); }
	}

	/**
	 * Run `fn` once, ignoring further clicks until it settles, and grey the control meanwhile.
	 *
	 * The dialogs in this system commit through several awaited document writes — a level-up
	 * adds moves and grants possessions, end-of-session walks every player character with a
	 * write apiece — and the window closes only when all of them have landed. That leaves the
	 * button live and inviting for several round trips, and a second click in the gap applies
	 * the whole thing twice.
	 *
	 * Both halves matter and had been written out separately, once each, already disagreeing:
	 * the LATCH is what actually prevents the double apply, and DISABLING the control is what
	 * tells the person their press took. A dialog that latched without disabling still looked
	 * unresponsive and invited the second click it was busy ignoring.
	 *
	 * The control is put BACK only when the work throws. On success the caller has either closed
	 * the window or re-rendered it, so the button is gone or freshly drawn either way; greying it
	 * back in between would offer a second press at the one moment the latch has just let go. A
	 * throw is the case where neither of those happened and the window is still sitting there,
	 * and leaving it dead would give a GM no way to try again but to close and reopen.
	 *
	 * @param {Event|{currentTarget?: HTMLElement}} ev  the click, for the control to grey
	 * @param {Function} fn  the work; awaited, and the latch is released in a `finally`
	 */
	async _guardBusy(ev, fn) {
		return onePress(this, "guard", fn, { control: ev?.currentTarget ?? null, reenable: "onError" });
	}

	/** Override to true for a content-hugging window that re-fits its height each render. */
	get _autoHeight() { return false; }

	/**
	 * Override to settle content whose size the window must then take — growable notes, say.
	 *
	 * Runs after the render and BEFORE the auto-height fit, which is the whole point: content
	 * adjusted after that fit invalidates the measurement it just paid for, and a subclass that
	 * re-measured to correct itself was reflowing the entire window twice per render.
	 */
	_settleContent() {}

	// The reader's place, kept through a redraw. A window whose every control writes a document,
	// and whose every write redraws it on every client (Make Camp, Struggle as One and its setup),
	// replaces its scrolling column with a fresh one sitting at its top and drops the keyboard.
	// Ticking a box halfway down threw the reader back to the banner, and so did anyone else at
	// the table pressing anything. A subclass declares its column and how its controls are named;
	// _render does the rest. Inert, the default, for a window that declares neither.

	/**
	 * The column whose scroll offset a redraw keeps, as a selector (its first match), or null, the
	 * default, for none. An array of selectors keeps each of several columns, every one on its own:
	 * a window whose pages scroll in different columns (Death's Door's walkthrough body, and its rail
	 * sheet's panel column) names them all, and whichever is drawn answers.
	 *
	 * Not core's `scrollY`: core puts those offsets back inside super._render, BEFORE the auto-height
	 * fit at the end of _render below, and that fit measures the window with its height cleared,
	 * which throws the column back to its top. So the offset is read before the redraw and written
	 * back after the fit.
	 */
	get _keptScrollSelector() { return null; }

	/** _keptScrollSelector as a list, however it was declared. */
	_keptScrollSelectors() {
		return [this._keptScrollSelector].flat().filter(Boolean);
	}

	/**
	 * Which page of the window is drawn (a step, a turn), or null, the default, for a window that is
	 * one page. A redraw onto a different page starts it at its top with the keyboard let go, as
	 * opening it there would; only a redraw of the same page keeps the reader's place.
	 */
	get _keptPlaceKey() { return null; }

	/** The attribute that names a control across redraws (`data-camp-focus`), read by _focusSelector; null, the default, for none. */
	get _focusKeyAttribute() { return null; }

	/**
	 * A selector that finds `el`, the control that had the keyboard, again in the fresh draw; null to
	 * let the keyboard go. By default it is `el`'s _focusKeyAttribute value; a window whose controls
	 * are named some other way overrides this instead.
	 *
	 * The keyboard comes back for somebody tabbing through a form, or reading it through a magnifier
	 * that follows focus. A control with no key, or one the fresh draw no longer has, is let go.
	 */
	_focusSelector(el) {
		const attr = this._focusKeyAttribute;
		const key = attr ? el.getAttribute?.(attr) : null;
		return key ? `[${attr}="${attrValue(key)}"]` : null;
	}

	/**
	 * Where the reader is in the window as drawn: each kept column's offsets (down AND across -- a
	 * timeline laid out sideways scrolls left to right), and the control with the keyboard. Null
	 * before the first draw.
	 */
	_readPlace() {
		const before = this.element?.[0];
		if (!before) return null;
		const active = globalThis.document?.activeElement;
		const focused = active && before.contains?.(active) ? this._focusSelector(active) : null;
		// Where the caret is in that control, when it is a text field: focusing a fresh one puts the caret
		// at its start, in front of a word half-typed.
		const caret = focused && Number.isInteger(active.selectionStart)
			? [active.selectionStart, active.selectionEnd, active.selectionDirection ?? "none"] : null;
		const holders = [];
		const columns = this._keptScrollSelectors().map(selector => {
			const column = before.querySelector?.(selector);
			// A hidden column reads 0 both ways, so its place is the last one it was seen at.
			const held = column && !isDrawn(column) ? this._heldOffsets?.get(selector) : null;
			if (focused && !held && column?.contains?.(active)) holders.push({ selector, column });
			return { selector, top: held?.top ?? column?.scrollTop ?? 0, left: held?.left ?? column?.scrollLeft ?? 0 };
		});
		// Where in its column that control stood (see _restorePlace). The column it scrolls with is the
		// innermost kept one holding it that scrolls: Death's Door keeps its outer body AND the choices
		// panel inside it, and on the choices step only the inner one moves.
		const holder = innermost(holders.filter(h => scrolls(h.column))) ?? innermost(holders);
		const top = holder ? topIn(active, holder.column) : null;
		const anchor = top != null ? { selector: holder.selector, top } : null;
		return { columns, focused, caret, anchor };
	}

	/**
	 * Put the reader back in the fresh draw: the offsets first, then the keyboard, with
	 * `preventScroll` so focusing a control never moves the column the line before just placed.
	 */
	_restorePlace(place) {
		if (!place) return;
		const after = this.element?.[0];
		const drawn = new Map();
		for (const { selector, top, left } of place.columns ?? []) {
			// ⚠ ZERO IS PUT BACK TOO. A fresh column does not always start at 0: the timeline's opens past
			// its drag gutter (utils/drag-scroll.js), so a reader who had scrolled right up to the edge
			// would otherwise be thrown a whole gutter by somebody else's write.
			const column = after?.querySelector?.(selector);
			if (!column) continue;
			drawn.set(selector, column);
			this._putOffsets(selector, column, { top, left });
		}
		const control = place.focused ? after?.querySelector?.(place.focused) : null;
		control?.focus?.({ preventScroll: true });
		if (place.caret && Number.isInteger(control?.selectionStart)) control.setSelectionRange(...place.caret);
		// The same offset is not always the same view: a line above the control that the press added
		// or took away (Undeath's dispersal note goes when the tether is destroyed) moves the control
		// itself, out from under the pointer. Shift the column by however far it moved. Measured from the
		// column's own top, not the screen's: an auto-height window that grows is moved back on screen by
		// setPosition, and that move is not the reader's to scroll by.
		const was = place.anchor?.top;
		const column = was != null ? drawn.get(place.anchor.selector) : null;
		const now = column?.contains?.(control) && isDrawn(column) ? topIn(control, column) : null;
		if (now != null && now !== was) column.scrollTop += now - was;
	}

	/**
	 * Write `offsets` into `column`, the one `selector` found: now if it is drawn, or the moment it is
	 * if not. A hidden column drops the write, so a redraw behind a tab the reader is not on (or a
	 * minimized window) would otherwise hand them the start of the column when they come back to it.
	 */
	_putOffsets(selector, column, offsets) {
		(this._heldOffsets ??= new Map()).set(selector, offsets);
		this._offsetsWaiters ??= new Map();
		this._offsetsWaiters.get(selector)?.disconnect();
		this._offsetsWaiters.delete(selector);
		const write = () => {
			column.scrollTop = offsets.top;
			column.scrollLeft = offsets.left;
		};
		if (isDrawn(column)) { write(); return; }
		if (typeof globalThis.ResizeObserver !== "function") return;
		const waiter = new globalThis.ResizeObserver(() => {
			if (!isDrawn(column)) return;
			waiter.disconnect();
			if (this._offsetsWaiters.get(selector) === waiter) this._offsetsWaiters.delete(selector);
			write();
		});
		waiter.observe(column);
		this._offsetsWaiters.set(selector, waiter);
	}

	/** Stop every wait for a hidden column to be drawn (_putOffsets). */
	_stopOffsetsWaiters() {
		for (const waiter of this._offsetsWaiters?.values() ?? []) waiter.disconnect();
		this._offsetsWaiters?.clear();
	}

	/**
	 * Keep `_heldOffsets` on wherever the reader scrolls each kept column, so a redraw while it is
	 * hidden still knows their place. Once per column: a sheet tab carries the SAME column through
	 * its own repaints (utils/mounted-panel-slot.js).
	 */
	_trackOffsets() {
		const root = this.element?.[0];
		for (const selector of this._keptScrollSelectors()) {
			const column = root?.querySelector?.(selector);
			if (!column?.addEventListener || this._trackedColumns?.has(column)) continue;
			(this._trackedColumns ??= new WeakSet()).add(column);
			column.addEventListener("scroll", () => {
				if (isDrawn(column)) (this._heldOffsets ??= new Map()).set(selector, { top: column.scrollTop, left: column.scrollLeft });
			}, { passive: true });
		}
	}

	/**
	 * Hand a reload's view (`options.view`, utils/window-restore.js) to the window's
	 * `_takeRestoredView`, once per view: a window whose own _render must take it before a gate of its
	 * own (one that stays shut with nothing to show) calls this first, and the base's call that follows
	 * is then a no-op rather than a second restore.
	 */
	_offerRestoredView(options) {
		const view = options?.view;
		if (!view || this._offeredView === view) return;
		this._offeredView = view;
		this._takeRestoredView?.(view);
	}

	/**
	 * Whether this window opens in the detached browser window the reader is working in, when they
	 * are working in one (Foundry v14: a relationship map popped out, utils/detached-window.js).
	 *
	 * ⚠ NO BY DEFAULT, unlike the module this came from, where every window was the map's. Most of
	 * this system's windows are opened by something other than a press in a popped-out map (a chat
	 * card, a socket call to every player, a sheet in the main window), and one of those landing in a
	 * map's browser window on another screen would never be seen. The windows the map itself asks
	 * with (the people chooser, the content picker's prompts) say yes.
	 */
	get _followsReader() { return false; }

	async _render(force, options) {
		// A reload's reopening draw carries the window's typed work back: a window that keeps any takes
		// it with `_takeRestoredView` before its first draw.
		if (!this.rendered) this._offerRestoredView(options);
		const page = this._keptPlaceKey;
		// Undefined before the first draw, which has no place to keep anyway.
		const samePage = this._drawnPlaceKey === undefined || page === this._drawnPlaceKey;
		// The last page's held places, too, so a redraw of the new one while hidden cannot hand them back.
		if (!samePage) this._heldOffsets?.clear();
		const place = samePage ? this._readPlace() : null;
		// Asked BEFORE the render, while the press that opened this is still the last thing that
		// happened; and only as it opens, since a window already somewhere stays there.
		const guestIn = this.rendered || this._relmapHost || !this._followsReader ? null : readerWindow();
		await super._render(force, options);
		if (guestIn && this.rendered && !this._relmapHost) hostGuest(this, guestIn);
		this._drawnPlaceKey = page;
		// What the window opened with, for the close-guard (utils/close-guard.js); a no-op after the first.
		notePristineWork(this);
		this._frontOnOpen.apply();
		this._settleContent();
		// Auto-height dialogs re-fit their height after each render so the window hugs the
		// current content (AppV1 caps the result via CSS max-height).
		if (this._autoHeight) this.setPosition({ height: "auto" });
		// After the fit, which is why this is not core's `scrollY` (see _keptScrollSelector).
		this._restorePlace(place);
		this._trackOffsets();
	}

	activateListeners(html) {
		super.activateListeners(html);
		this._frontOnOpen.start();
	}

	/**
	 * Placed by core in the main window, or by us in a detached one.
	 *
	 * A window that owns its detached window fills it, so there is nothing to place, and the position
	 * core holds stays the one it had in the main window: what it goes back to when it is re-attached,
	 * and what a reload reopens it at. A dialog standing in somebody else's is centred in it.
	 */
	setPosition(position = {}) {
		const host = this._relmapHost;
		if (!host) return super.setPosition?.(position);
		if (host.primary) return this.position;
		return placeGuest(this, position);
	}

	/**
	 * Not in a detached window, where there is no workspace to fold it down into, nor on its way to one
	 * (`isDetaching` says how a fold gets asked for then).
	 */
	async minimize() {
		if (this._relmapHost || isDetaching(this)) return;
		return super.minimize?.();
	}

	/** In a detached window, raising it means raising that window. */
	async maximize() {
		if (this._relmapHost) { this._relmapHost.win.focus?.(); return; }
		return super.maximize?.();
	}

	/**
	 * In a detached window, raising it means raising that window.
	 *
	 * ⚠ AND NOTHING MORE FOR THE WINDOW THAT FILLS IT. Core raises a window on every press inside it
	 * (Draggable's `pointerdown`), and a map raised over the sheet or the question it had just opened
	 * in its own browser window would bury them behind a board as big as the window, with no title bar
	 * of theirs left to reach. It stays beneath everything else there (styles: `.stonetop-relmap-detached`),
	 * as core keeps a detached window's own primary ApplicationV2 (application.mjs `bringToFront`).
	 */
	bringToTop() {
		this._relmapHost?.win.focus?.();
		if (this._relmapHost?.primary) return undefined;
		return super.bringToTop?.();
	}

	/**
	 * Whether this close is core's Escape, pressed somewhere this window is not.
	 *
	 * Core's dismiss key closes every window open (client-keybindings.mjs), and it listens on the MAIN
	 * window only, so for a window in a detached one it is always a key pressed somewhere else: on the
	 * canvas, to let go of a token, with the map popped out onto the other screen precisely so it
	 * stays open beside the table. Such a window is closed by its own Close or by its browser window
	 * closing. A GUEST dialog is also put away by an Escape pressed inside it (`hostGuest` in
	 * utils/detached-window.js); a popped-out MAP is not, since the board takes Escape for its own
	 * (letting go of a drag, a bar, a half-drawn line) and nothing there closes the map on it.
	 */
	_isEscapeFromElsewhere(options) {
		return !!options?.closeKey && !!this._relmapHost;
	}

	async close(options = {}) {
		if (this._isEscapeFromElsewhere(options)) return;
		// Ask before throwing away what was written, for a window that keeps its work (close-guard.js).
		if (!(await mayClose(this, options))) return;
		this._frontOnOpen.stop();
		this._cancelThrottledRender();
		this._stopOffsetsWaiters();
		// AT ONCE, NOT WITH CORE'S SLIDE, for a window that owns its detached window or whose detached
		// window has gone: the browser window closing is all the leaving there is to see, and a slide on
		// a page that has been shut is not something to count on finishing -- one that never did would
		// leave this window CLOSING for good. Core's close removes the element only at the end of the
		// slide, so without it the element is removed here.
		const host = this._relmapHost;
		const instant = !!host && (host.primary || host.win.closed || !!host.lost);
		const el = instant ? (this.element?.[0] ?? null) : null;
		try {
			return await super.close(instant ? { ...options, animate: false } : options);
		} finally {
			// Only once it has actually shut: core ignores a close that lands mid-render.
			if (host && this._state === this.constructor.RENDER_STATES?.CLOSED) {
				el?.remove();
				releaseHost(this);
			}
			// A close without finishing (Cancel, Escape, X) resolves an open promise() to null.
			// Settled in a finally, AFTER super.close() has run: a caller queueing a follow-up
			// dialog behind this one gets the floor rather than talking over the fade-out, and a
			// close that throws still releases whoever was waiting.
			if (this._resultResolve) { const resolve = this._resultResolve; this._resultResolve = null; resolve(null); }
		}
	}

	/**
	 * Re-render an already-open window. The guard is not optional: AppV1's `render(true)`
	 * force-renders a CLOSED application back onto the page, so a dialog dismissed while an
	 * await was in flight would pop open again on top of whatever the user moved on to.
	 *
	 * `render(true)` rather than renderNow()'s `render(false)`, because a step-based dialog
	 * re-renders to CHANGE step and has to be brought to the front with it.
	 */
	renderIfOpen() {
		if (this.rendered) this.render(true);
	}

	/**
	 * A choice the player made that could not be written down. Log it for whoever has the console
	 * open, tell the player in words they can act on, and put the window back the way the DOCUMENT
	 * says it is — which, the write having failed, is the way it was before they clicked.
	 *
	 * The redraw is the part worth sharing. A dialog that latches a choice while its write is in
	 * flight has to un-latch it on failure, and every one of them then has to remember that the
	 * screen is still showing the latched state. Callers roll their own latch back before calling
	 * this, so all that is left is to say so and repaint.
	 *
	 * `noun` names the thing that did not get recorded, in the player's vocabulary rather than the
	 * schema's ("That fate", "That undeath resolution") — the rest of the sentence is the same
	 * advice whatever failed, and writing it out per dialog only invites it to drift.
	 */
	reportWriteFailure(noun, err) {
		console.error(`Stonetop | Could not apply this ${noun}.`, err);
		notifyNear(this, "error", `That ${noun} could not be recorded. Try it again, or ask your GM to check your permissions.`);
		this.renderIfOpen();
	}

	/**
	 * Options for a dialog that must have one window PER DOCUMENT rather than one window at all.
	 *
	 * AppV1 resolves `Application#element` as `$("#" + this.id)` whenever `_element` is unset, so
	 * two dialogs sharing the single id from defaultOptions both resolve to the FIRST one's frame:
	 * the second's `_replaceHTML` paints its content into the first's window, and the first's
	 * handlers are left bound to nodes nothing will re-render. Two PCs at Death's Door in one
	 * fight is an ordinary evening, and the longer a dialog stays open the easier it is to hit.
	 *
	 * A static rather than something the constructor does, because `this.options` is frozen after
	 * `super()` — the id has to arrive in the options object, before the base class sees it.
	 */
	static perDocumentOptions(prefix, documentId, options = {}) {
		return foundry.utils.mergeObject({ id: `${prefix}-${documentId ?? "unknown"}` }, options);
	}

	/** Read a form field's value by selector from a root element; "" when the field is absent. */
	static readValue(root, selector) {
		return root.querySelector(selector)?.value ?? "";
	}
}
