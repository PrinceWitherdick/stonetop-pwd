/**
 * Our AppV1 windows in Foundry v14's detached windows: the map popped out into a browser window of
 * its own, and the dialogs it opens following it there.
 *
 * WHY THIS FILE EXISTS AT ALL. v14 gives every ApplicationV2 a "Detach Window" control, which moves
 * the window's element into a second browser window (client/applications/detached/window-manager.mjs).
 * The map and the people chooser are AppV1, which v14 still runs but never offers that control to. So
 * we drive core's own window manager for them: `openWindow` makes the window, copies the stylesheets
 * and fonts across and wires tooltips, links and context menus in it, and we move our element in.
 *
 * WHAT MOVING AN ELEMENT COSTS. Its `ownerDocument` becomes the other window's, and every bare
 * global -- `document`, `window`, `requestAnimationFrame`, `ResizeObserver` -- still belongs to the
 * main one. Anything that listens on the page, measures the viewport or asks for a frame has to ask
 * the element which window it is in: that is `hostWindow`, and every such call in this module goes
 * through it. The PopOut! module on v13 moves elements the same way, so the same care covers it.
 *
 * Three ways a V1 window can be in a detached window:
 *  • the PRIMARY, which owns the window and fills it (the map, through `detachApp`);
 *  • a GUEST, put into a window the reader is working in and centred there (the people chooser,
 *    through `hostGuest`);
 *  • neither, which is every window on v13 and every one the reader opened from the main window.
 */

/** The browser window `node` is in: the main one, or a detached one it has been moved into. */
export function hostWindow(node) {
	const doc = node?.ownerDocument;
	// THE GLOBAL ITSELF for the main page, and not `doc.defaultView`, which in a browser is the same
	// object: a host with no real DOM (the test suite) stubs the globals and never the view.
	if (!doc || doc === globalThis.document) return globalThis;
	return doc.defaultView ?? globalThis;
}

/** The document `node` is in. */
export function hostDocument(node) {
	return node?.ownerDocument ?? globalThis.document;
}

/** Core's detached window manager, on a core that has one (v14 and later). */
function manager() {
	const detached = globalThis.foundry?.applications?.detached;
	return typeof detached?.openWindow === "function" ? detached : null;
}

/** Whether this core can pop a window out into a browser window of its own. */
export function canDetach() {
	return manager() !== null;
}

/** The browser window the reader last pressed a pointer or a key in. See `trackReaderWindow`. */
let pressedIn = null;

/** Note that the reader has just pressed something in `win`. */
export function noteReaderIn(win) {
	pressedIn = win ?? null;
}

/**
 * Follow which browser window the reader is working in: the main one, and every detached one as core
 * opens it. Call once, from `init`.
 *
 * ⚠ BY THE LAST PRESS AND NOT BY FOCUS. Which document has focus is the obvious question and not a
 * dependable one: a host that keeps every page "focused" (a headless browser, and nothing promises
 * the desktop app differs) answers the main window for a press made in the other. A press is always
 * made in exactly one window. Captured, so a handler that stops the event cannot hide it.
 */
export function trackReaderWindow() {
	const watch = win => {
		const doc = win?.document;
		if (!doc?.addEventListener) return;
		const note = () => noteReaderIn(win);
		doc.addEventListener("pointerdown", note, true);
		doc.addEventListener("keydown", note, true);
	};
	watch(globalThis.window);
	globalThis.Hooks?.on?.("openDetachedWindow", (_id, win) => watch(win));
}

/**
 * The detached window the reader is working in, or null when it is the main one.
 *
 * Asked as a dialog opens, so the dialog comes up where the press that opened it was made: a map
 * popped out onto a second screen that answered "Add someone" on the first would send the reader
 * across the desk for every person.
 */
export function readerWindow() {
	const detached = manager();
	const win = pressedIn;
	if (!detached || !win || win === globalThis.window || win.closed || !win.id) return null;
	return detached.windows.get(win.id) ? win : null;
}

/**
 * Render options putting an ApplicationV2 (a DialogV2, a sheet) into the window the reader is working
 * in. Empty on the main window and on v13, which leaves the call exactly as it was.
 */
export function hereRenderOptions() {
	const win = readerWindow();
	return win ? { window: { windowId: win.id } } : {};
}

/** The element of a window, V1 (a jQuery wrapper) or V2 (the element itself), or null. */
export function elementOf(app) {
	return app?.element?.jquery ? app.element[0] : app?.element ?? null;
}

/**
 * Keep core's header drag and resize handle off a window that cannot use them.
 *
 * ⚠ BOTH ARE BROKEN THERE, NOT MERELY POINTLESS. Core's Draggable listens for the pointer's travel on
 * the MAIN window (applications/ux/draggable.mjs), which never hears a pointer moving in another one:
 * a press on the title bar would arm a drag that then waits for a move in the main window, and act on
 * it there. Swallowed in the capture phase on the window's own element, which runs before the header's
 * listener; the header's buttons answer `click`, which this leaves alone.
 */
function blockFrameDrag(el) {
	const stop = ev => {
		if (ev.target?.closest?.(".window-header, .window-resizable-handle")) ev.stopPropagation();
	};
	el.addEventListener("pointerdown", stop, true);
	return () => el.removeEventListener("pointerdown", stop, true);
}

/** The V1 windows on their way out to a browser window of their own, while it loads. */
const popping = new WeakSet();

/**
 * Whether `app` is on its way out to a browser window of its own: asked for, and still loading.
 *
 * ⚠ A DOUBLE CLICK ON POP OUT FOLDS THE WINDOW. The button sits on the title bar, and core folds a V1
 * window on a double click there (`_onToggleMinimize`), while the browser window from the first click
 * is still loading: the map would arrive folded, its board hidden and nothing there to unfold it with.
 * `DetachableWindow#minimize` asks this, and does not fold a window that is going.
 */
export function isDetaching(app) {
	return popping.has(app);
}

/** A name for a new browser window that no window open now, or left over, is already using. */
let opened = 0;
function freshWindowId(app) {
	const random = globalThis.foundry?.utils?.randomID?.() ?? `${Date.now().toString(36)}${++opened}`;
	return `stonetop-detached-${app.appId}-${random}`;
}

/**
 * Open a V1 window folded down to its title bar back up, at once and with no slide.
 *
 * ⚠ CORE'S `maximize` WILL NOT DO HERE, though it is the same undoing. It slides, and the popup has to
 * be asked for inside the click that wanted it (`detachApp`), which a slide would make it wait past.
 * Popped out folded, the browser window would take the size of the title bar, and the board would stay
 * hidden in it with no way to unfold it (there is no workspace in a detached window to fold into or
 * out of, see `DetachableWindow#minimize`). So this is the end of core's `maximize`
 * (appv1/api/application-v1.mjs), without the animation that leads up to it.
 *
 * False while the window is part way through folding or unfolding (`_minimized` is null then), which
 * is over in a fifth of a second: core's slide owns the element until then.
 *
 * v14 hides a folded V1 window's title-bar buttons, Pop out with them, so it is a caller that asks for
 * this (code calling `detachApp`, or a theme that shows the buttons), not usually the reader's press.
 */
function unfoldNow(app, el) {
	if (!app._minimized) return app._minimized !== null;
	el.classList.remove("minimized");
	el.style.minWidth = "";
	el.style.minHeight = "";
	const content = el.querySelector(".window-content");
	if (content) content.style.display = "";
	app._minimized = false;
	const { width, height } = app.position ?? {};
	if (Number.isFinite(width) && Number.isFinite(height)) app.setPosition?.({ width, height });
	return true;
}

/**
 * Pop a V1 window out into a browser window of its own, sized and placed where it sits now.
 *
 * ⚠ CALLED STRAIGHT FROM THE CLICK, with nothing awaited first. `openWindow` calls `window.open`
 * synchronously, and a browser allows a popup only inside the gesture that asked for it.
 *
 * ONE AT A TIME. A second press while the first window is still loading (a double click, say) is
 * ignored: it would open a second browser window, and whichever loaded last would take the element
 * from the first and leave it standing empty.
 *
 * Resolves to the new window, or null when there is none (no manager, a popup blocker, the window
 * closed while the new one loaded). Core has already told the reader about a blocked popup.
 */
export async function detachApp(app) {
	const source = globalThis.window;
	const detached = manager();
	const el = elementOf(app);
	if (!detached || !el || app._detachedHost || popping.has(app)) return null;
	if (!unfoldNow(app, el)) return null;
	popping.add(app);
	try {
		return await popOut(app, el, detached, source);
	} finally {
		popping.delete(app);
	}
}

/** The rest of `detachApp`, once it is known the window can go. */
async function popOut(app, el, detached, source) {

	// Where it is on the screen, as core works it out for its own windows (application.mjs `#detach`).
	const box = el.getBoundingClientRect();
	const { innerHeight, outerHeight, innerWidth, outerWidth, screenX, screenY, screen } = source;
	const width = Math.round(box.width);
	const height = Math.round(box.height);
	let top = box.top + outerHeight - innerHeight + screenY - 62;
	top -= Math.max(0, box.top + height - (screen?.height ?? Infinity));
	let left = box.left + screenX + outerWidth - innerWidth;
	left -= Math.max(0, box.left + width - (screen?.width ?? Infinity));

	// ⚠ A NEW NAME EVERY TIME. `window.open` with the name of a window still open navigates THAT window
	// rather than opening another, and the last one can outlive Pop back in: a sheet the reader opened
	// in it keeps it open (`attachApp`). Named the same, the next Pop out would wipe that sheet off the
	// page, and core, waiting for a page load that window had already had, would time out on it.
	const id = freshWindowId(app);
	let win;
	try {
		win = await detached.openWindow({ id, position: { top, left, width, height }, source });
	} catch (err) {
		console.warn("Stonetop | relationship map: could not detach the window", err);
		return null;
	}
	// SHUT, OR REDRAWN FROM SCRATCH, OR ALREADY OUT, while the new window loaded: nothing to move, and
	// the new window would sit there empty.
	if (!app.rendered || elementOf(app) !== el || app._detachedHost) {
		win.close();
		return null;
	}
	win.document.title = app.title;
	// Appending is adopting: the DOM moves a node into the document it is inserted into.
	win.document.body.append(el);
	// Registered with core, so that closing the browser window closes the map with it.
	detached.windows.get(id)?.applications.set(id, app);
	el.classList.add("stonetop-detached-primary");
	app._detachedHost = { win, id, winId: id, primary: true, release: blockFrameDrag(el) };
	watchForReload(win, id);
	return win;
}

/**
 * Put a popped-out V1 window back into the main window, where it was before it left.
 *
 * Its browser window closes, unless a dialog it opened is still standing in it: that one stays where
 * the reader is answering it, and core closes the window when it goes (`checkEmpty`).
 */
export function attachApp(app) {
	if (!app?._detachedHost?.primary) return false;
	const el = elementOf(app);
	if (el) {
		el.classList.remove("stonetop-detached-primary");
		globalThis.document.body.append(el);
	}
	releaseHost(app);
	return true;
}

/**
 * Put a V1 dialog into a detached window the reader is working in, centred there.
 *
 * Called once it has drawn in the main window, in the same task, so the main window never paints it.
 * Its listeners are on its own elements and travel with them.
 */
export function hostGuest(app, win) {
	const detached = manager();
	const el = elementOf(app);
	const entry = win?.id ? detached?.windows.get(win.id) : null;
	if (!el || !entry || app._detachedHost) return false;
	// ⚠ THE FOCUS DOES NOT TRAVEL WITH IT. A dialog gives the focus to its first field as it draws,
	// which is in the main window, and moving the element out of a document takes the focus from it.
	// Nothing would then answer the keys: not the typing it was focused for, not Enter, and not the
	// Escape below, which listens on the dialog's own element. Given back once it has arrived.
	const focused = el.ownerDocument?.activeElement;
	const refocus = focused && focused !== el && el.contains(focused) ? focused : null;
	win.document.body.append(el);
	refocus?.focus?.({ preventScroll: true });
	el.classList.add("stonetop-detached-guest");
	const key = `stonetop-detached-guest-${app.appId}`;
	entry.applications.set(key, app);
	const unblock = blockFrameDrag(el);
	const recentre = () => placeGuest(app);
	win.addEventListener("resize", recentre);
	// ESCAPE PUTS IT AWAY, as core's keyboard manager would in the main window. That manager listens
	// on the main window only, so a dialog in a detached one would otherwise not answer the key at all.
	const dismiss = ev => {
		if (ev.key !== "Escape" || ev.defaultPrevented || ev.isComposing) return;
		ev.preventDefault();
		app.close();
	};
	el.addEventListener("keydown", dismiss);
	app._detachedHost = {
		win, id: key, winId: win.id, primary: false,
		release: () => {
			unblock();
			win.removeEventListener("resize", recentre);
			el.removeEventListener("keydown", dismiss);
		},
	};
	watchForReload(win, win.id);
	placeGuest(app);
	return true;
}

/**
 * Size and centre a guest dialog inside the window it is in.
 *
 * ⚠ NOT CORE'S `setPosition`, which measures and centres against the MAIN window
 * (appv1/api/application-v1.mjs): in a smaller window that puts the dialog half off its edge. The
 * position core keeps is left as it was; the dialog's place on the page is what moves.
 */
export function placeGuest(app, { width, height } = {}) {
	const host = app?._detachedHost;
	const el = elementOf(app);
	if (!host || !el) return app?.position;
	const position = app.position;
	const { innerWidth: vw, innerHeight: vh } = host.win;
	if (Number.isFinite(width)) position.width = width;
	if (height === "auto") el.style.height = "";
	else if (Number.isFinite(height)) position.height = height;
	if (Number.isFinite(position.width)) el.style.width = `${Math.min(position.width, vw)}px`;
	if (height !== "auto" && Number.isFinite(position.height)) el.style.height = `${Math.min(position.height, vh)}px`;
	el.style.maxWidth = `${vw}px`;
	el.style.maxHeight = `${vh}px`;
	el.style.left = `${Math.max(0, (vw - el.offsetWidth) / 2)}px`;
	el.style.top = `${Math.max(0, (vh - el.offsetHeight) / 2)}px`;
	return position;
}

/**
 * Let go of whatever window a V1 window was in, as it closes.
 *
 * A primary's browser window goes with it, unless a dialog of its is still standing there; a guest
 * leaves the window to whoever else is in it, and closes it if that was nobody.
 */
export function releaseHost(app) {
	const host = app?._detachedHost;
	if (!host) return;
	app._detachedHost = null;
	host.release();
	// ⚠ UNREGISTERED BEFORE THE WINDOW SHUTS. Core closes every application still listed against a
	// window that has been closed (`_onWindowClosed`), and one put back is now open in the main window.
	const detached = manager();
	// By the name it had when this one went in: a reloaded window has lost it (`watchForReload`).
	detached?.windows.get(host.winId)?.applications.delete(host.id);
	if (host.win.closed) return;
	if (detached) detached.checkEmpty(host.win);
	else host.win.close();
}

/**
 * How long after a detached window's page goes away to look at whether the window went with it.
 *
 * Longer than core's own look (a second, `_onWindowClosed`), so that one has always been made first:
 * a window closed by this file after a reload would otherwise be found closed by core too, but under
 * no name any more (the reload took `win.id` with it), and core would announce a window closing with
 * no id.
 */
const RELOAD_GRACE_MS = 1500;

/** The browser windows `watchForReload` is already watching. */
const watched = new WeakSet();

/**
 * Notice when a detached window our windows are in is RELOADED (F5) or navigated, and not closed.
 *
 * ⚠ CORE SEES ONLY A CLOSE. Its page in that window says so before it unloads (`beforeunload` in
 * core's harness), and core looks a second later: a window still open is left alone. But the page
 * that was there is gone, and with it every element in it. The browser loads a bare copy of core's
 * page in its place, with none of the styles or wiring `openWindow` gave the first one. A map in it
 * would still count as open, with nothing on the screen anywhere, and could not be opened again.
 *
 * So the map is opened again in the main window, where the reader can see it, and the dead page is
 * closed (`hostReloaded`).
 */
function watchForReload(win, id) {
	if (!win?.addEventListener || !id || watched.has(win)) return;
	watched.add(win);
	// Heard on the page as it was, which is the one the listener was added to; a reloaded page has no
	// listener, and does not need one, because it is closed (below).
	win.addEventListener("pagehide", () => {
		globalThis.setTimeout(() => {
			if (!win.closed) hostReloaded(win, id);
		}, RELOAD_GRACE_MS);
	});
}

/**
 * A detached window's page went and the window stayed: see `watchForReload`.
 *
 * Exported for the test suite; nothing else calls it.
 */
export function hostReloaded(win, id) {
	const detached = manager();
	const entry = detached?.windows.get(id);
	const ours = [...(entry?.applications.values() ?? [])].filter(app => app?._detachedHost?.win === win);
	// Every guest of ours there is closed: what it was showing is gone. AT ONCE, with no slide, see
	// `DetachableWindow#close`.
	const guests = ours.filter(app => !app._detachedHost.primary);
	for (const app of guests) app._detachedHost.lost = true;
	const primary = ours.find(app => app._detachedHost.primary);
	if (!primary || !entry) {
		for (const app of guests) app.close?.();
		return;
	}
	// A WINDOW OF OURS IS CLOSED, and core told as it would have been had the reader closed it: what
	// else it held (a sheet that followed the map out) lost its page too. Core's own windows are core's.
	primary._detachedHost.lost = true;
	win.close();
	detached.windows.delete(id);
	for (const app of [...entry.applications.values()]) if (app !== primary) app?.close?.();
	globalThis.Hooks?.callAll?.("closeDetachedWindow", id, win);
	reopen(primary);
}

/**
 * Shut a window whose page was reloaded away, and open it again, drawn from scratch, in the main window.
 *
 * ⚠ NOT MERELY PUT BACK (`attachApp`), though its element outlives the page and could be. The browser
 * strips every listener off every node of a page it unloads, and the element was one of them: put
 * back, it showed a title bar whose buttons, drag and close no longer answered, over a board that a
 * render would wire again but whose frame core draws only once, as a window opens. Opened again, it
 * is a window like any other, at the place in the main window it had before it went.
 */
async function reopen(app) {
	try {
		await app.close?.({ animate: false });
		if (!app.rendered) await app.render?.(true);
	} catch (err) {
		console.warn("Stonetop | relationship map: could not bring the window back from its reloaded page", err);
	}
}

/**
 * Show a notice where the reader will see it: in the browser window `near` is in, when that is a
 * detached one (v14), and on the main screen otherwise.
 *
 * ⚠ CORE SHOWS EVERY NOTICE ON THE MAIN SCREEN. `ui.notifications` keeps one list, on the main page,
 * and v14 does not copy it into detached windows: somebody working on a map popped out onto a second
 * screen would never see the map tell them anything. So the notice is made by core as ever (it logs,
 * queues, times out and clicks away exactly as it would) and its element is then moved into the
 * detached window, into a list of the same id, which core's stylesheet (copied there by core) places
 * as it does on the main page.
 *
 * A notice still waiting its turn behind five others has no element yet; it shows on the main screen
 * when its turn comes.
 *
 * @param {object|HTMLElement|null} near  An application (V1 or V2) or an element of one. Null (or
 *        one with no element) means the window the reader last pressed in (`readerWindow`).
 * @param {"info"|"warn"|"error"|"success"} level  Which of `ui.notifications`' methods to call.
 * @param {string} message  As `ui.notifications`' methods take it.
 * @param {object} [options]  As `ui.notifications`' methods take them.
 * @returns {object|undefined}  Core's notification, as its method returned it.
 */
export function notifyNear(near, level, message, options) {
	const notes = globalThis.ui?.notifications;
	// Handed on exactly as given, so a caller with no options calls core exactly as it did before.
	const notice = options === undefined ? notes?.[level]?.(message) : notes?.[level]?.(message, options);
	const node = near?.nodeType ? near : elementOf(near);
	const doc = node?.isConnected ? node.ownerDocument : readerWindow()?.document;
	const el = notice?.element;
	if (!el || !doc || doc === globalThis.document || !doc.body || doc.defaultView?.closed) return notice;
	let list = doc.getElementById("notifications");
	if (!list) {
		list = doc.createElement("ol");
		list.id = "notifications";
		doc.body.prepend(list);
	}
	list.prepend(el);
	return notice;
}

/**
 * Whether a close is core's Escape, pressed somewhere `app` (V1 or V2) is not.
 *
 * Core's dismiss key closes every window open (client-keybindings.mjs), and it listens on the MAIN
 * window only, so for a window whose element is in another document it is always a key pressed
 * somewhere else: on the canvas, to let go of a token, with the map popped out onto the other screen
 * precisely so it stays open beside the table. Such a window is closed by its own Close, by an Escape
 * pressed in it (a guest's `hostGuest` listener, a DialogV2's own), or by its browser window closing.
 *
 * ONE QUESTION FOR BOTH KINDS, asked of where the element is rather than of our bookkeeping, and asked
 * the same way: ahead of the whole `close` chain, by a wrapper on the instance's own `close`, which
 * `DetachableWindow` puts on our V1 windows as they are made and `guardDialogClose` on a DialogV2
 * (whose class is core's) as it is drawn. Tested in tests/utils/detached-window.test.js and
 * tests/utils/stonetop-dialog-detached.test.js.
 */
export function isEscapeFromElsewhere(app, options) {
	return !!options?.closeKey && hostDocument(elementOf(app)) !== globalThis.document;
}

/** The ApplicationV2 windows whose `close` `guardDialogClose` has already wrapped. */
const guarded = new WeakSet();

/**
 * Keep core's Escape, pressed in the main window, off this system's own ApplicationV2 dialogs standing
 * in a detached window: the rename, New map and confirmation questions a popped-out map asks there,
 * and core's Create Actor dialog when the map asks for it.
 *
 * ⚠ CORE'S DISMISS CLOSES EVERY FRAMED ApplicationV2, wherever it is (client-keybindings.mjs, "close
 * open UI windows"), and core listens for it on the main window only. Escape on the canvas, to let go
 * of a token, would throw away the question the reader was answering on the other screen. Our V1
 * windows refuse the same close the same way (`DetachableWindow`); a DialogV2 is core's class, so its
 * instance's `close` is wrapped as each one is drawn. Escape pressed IN the dialog
 * is the dialog's own (DialogV2 `_onKeyDown`), and still closes it.
 *
 * Only windows wearing this system's dialog class (`stonetop`, which `themedDialogClasses` gives every
 * one): a sheet or a core window is core's to close. Call once, from `init`.
 */
export function guardDialogClose() {
	globalThis.Hooks?.on?.("renderApplicationV2", app => {
		if (!app || guarded.has(app) || !elementOf(app)?.classList?.contains("stonetop")) return;
		guarded.add(app);
		const close = app.close;
		app.close = function guardedClose(options = {}, ...rest) {
			if (isEscapeFromElsewhere(this, options)) return Promise.resolve(this);
			return close.call(this, options, ...rest);
		};
	});
}

/**
 * A V1 window that can stand in a detached browser window: how it opens, is placed, folds, is raised
 * and closes there. `StonetopDialog` is built on it, so any of this system's AppV1 windows can be put
 * in one; which of them follow the reader there is `_followsReader`. Everything here reads
 * `_detachedHost`, which only this file writes. Tested in tests/utils/stonetop-dialog-detached.test.js.
 *
 * CORE'S ESCAPE FROM ANOTHER WINDOW (`isEscapeFromElsewhere`) IS REFUSED AHEAD OF EVERY `close` IN THE
 * CHAIN, by a wrapper on the instance's own `close`, which runs before any class's: a subclass whose
 * `close` tears something down is never torn down and left open, and none of them has to ask.
 */
export function DetachableWindow(Base) {
	return class extends Base {
		constructor(...args) {
			super(...args);
			/** The detached browser window this one is in, while it is in one (`detachApp`, `hostGuest`). */
			this._detachedHost = null;
			const close = this.close;
			this.close = function guardedClose(options = {}, ...rest) {
				if (isEscapeFromElsewhere(this, options)) return Promise.resolve();
				return close.call(this, options, ...rest);
			};
		}

		/**
		 * Whether this window opens in the detached browser window the reader is working in, when they
		 * are working in one (Foundry v14: a relationship map popped out).
		 *
		 * ⚠ NO BY DEFAULT, unlike the module this came from, where every window was the map's. Most of
		 * this system's windows are opened by something other than a press in a popped-out map (a chat
		 * card, a socket call to every player, a sheet in the main window), and one of those landing in a
		 * map's browser window on another screen would never be seen. The windows the map itself asks
		 * with (the people chooser, the content picker's prompts) say yes.
		 */
		get _followsReader() { return false; }

		async _render(force, options) {
			// Asked BEFORE the render, while the press that opened this is still the last thing that
			// happened; and only as it opens, since a window already somewhere stays there.
			const guestIn = this.rendered || this._detachedHost || !this._followsReader ? null : readerWindow();
			await super._render(force, options);
			if (guestIn && this.rendered && !this._detachedHost) hostGuest(this, guestIn);
		}

		/**
		 * Placed by core in the main window, or by us in a detached one.
		 *
		 * A window that owns its detached window fills it, so there is nothing to place, and the position
		 * core holds stays the one it had in the main window: what it goes back to when it is re-attached,
		 * and what a reload reopens it at. A dialog standing in somebody else's is centred in it.
		 */
		setPosition(position = {}) {
			const host = this._detachedHost;
			if (!host) return super.setPosition?.(position);
			if (host.primary) return this.position;
			return placeGuest(this, position);
		}

		/**
		 * Not in a detached window, where there is no workspace to fold it down into, nor on its way to
		 * one (`isDetaching` says how a fold gets asked for then).
		 */
		async minimize() {
			if (this._detachedHost || isDetaching(this)) return;
			return super.minimize?.();
		}

		/** In a detached window, raising it means raising that window. */
		async maximize() {
			if (this._detachedHost) { this._detachedHost.win.focus?.(); return; }
			return super.maximize?.();
		}

		/**
		 * In a detached window, raising it means raising that window.
		 *
		 * ⚠ AND NOTHING MORE FOR THE WINDOW THAT FILLS IT. Core raises a window on every press inside it
		 * (Draggable's `pointerdown`), and a map raised over the sheet or the question it had just opened
		 * in its own browser window would bury them behind a board as big as the window, with no title bar
		 * of theirs left to reach. It stays beneath everything else there (styles:
		 * `.stonetop-detached-primary`), as core keeps a detached window's own primary ApplicationV2
		 * (application.mjs `bringToFront`).
		 */
		bringToTop() {
			this._detachedHost?.win.focus?.();
			if (this._detachedHost?.primary) return undefined;
			return super.bringToTop?.();
		}

		async close(options = {}) {
			// AT ONCE, NOT WITH CORE'S SLIDE, for a window that owns its detached window or whose detached
			// window has gone: the browser window closing is all the leaving there is to see, and a slide on
			// a page that has been shut is not something to count on finishing -- one that never did would
			// leave this window CLOSING for good. Core's close removes the element only at the end of the
			// slide, so without it the element is removed here.
			const host = this._detachedHost;
			const instant = !!host && (host.primary || host.win.closed || !!host.lost);
			const el = instant ? elementOf(this) : null;
			try {
				return await super.close(instant ? { ...options, animate: false } : options);
			} finally {
				// Only once it has actually shut: core ignores a close that lands mid-render.
				if (host && this._state === this.constructor.RENDER_STATES?.CLOSED) {
					el?.remove();
					releaseHost(this);
				}
			}
		}
	};
}
