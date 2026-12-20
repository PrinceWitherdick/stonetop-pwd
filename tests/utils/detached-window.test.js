// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Window } from "happy-dom";
import {
	attachApp, canDetach, detachApp, guardDialogClose, hereRenderOptions, hostDocument, hostGuest, hostReloaded,
	hostWindow, isDetaching, noteReaderIn, notifyNear, placeGuest, readerWindow, releaseHost, trackReaderWindow,
} from "../../module/utils/detached-window.js";

// OUR AppV1 WINDOWS IN v14's DETACHED WINDOWS. Core's manager is faked with the few members the module
// uses of it, and with core's own rules for them: a window is closed by `checkEmpty` only once nothing
// is registered against it. Each detached window is a real second document (a second happy-dom
// Window), so what is asserted about moving an element is what a browser does with one.

/** A browser window core opened, with a document of its own. */
function popup(id, { width = 800, height = 600 } = {}) {
	const page = new Window({ width, height });
	const listeners = {};
	return {
		id, page, document: page.document, innerWidth: width, innerHeight: height, closed: false,
		close: vi.fn(function close() { this.closed = true; }),
		focus: vi.fn(),
		addEventListener: vi.fn((type, fn) => { (listeners[type] ??= []).push(fn); }),
		removeEventListener: vi.fn(),
		/** What the browser would do: tell every listener of `type`. */
		fire(type) { for (const fn of listeners[type] ?? []) fn(); },
	};
}

/** Core's DetachedWindowManager, as far as the module reaches into it. */
function fakeManager() {
	const windows = new Map();
	return {
		windows,
		openWindow: vi.fn(async ({ id }) => {
			const win = popup(id);
			windows.set(id, { window: win, applications: new Map() });
			return win;
		}),
		checkEmpty(win) {
			if (win?.id && !windows.get(win.id)?.applications?.size) win.close();
		},
		querySelectorAll: () => [],
	};
}

/** A V1 window on the main page: its element in a jQuery-shaped wrapper, as core holds it. */
function v1App({ appId = 7, title = "The Court" } = {}) {
	const el = document.createElement("div");
	el.className = "app window-app stonetop-relmap-app";
	el.innerHTML = '<header class="window-header"><h4 class="window-title">Map</h4>'
		+ '<a class="header-button close">Close</a></header><section class="window-content"></section>';
	document.body.append(el);
	return {
		appId, title, rendered: true, el,
		element: Object.assign([el], { jquery: "3.7" }),
		position: { left: 40, top: 30, width: 900, height: 700 },
		close: vi.fn(),
	};
}

let manager, foundryWas;
beforeEach(() => {
	foundryWas = globalThis.foundry;
	manager = fakeManager();
	globalThis.foundry = { ...foundryWas, applications: { ...foundryWas?.applications, detached: manager } };
	document.body.innerHTML = "";
	noteReaderIn(globalThis.window);
});
afterEach(() => {
	globalThis.foundry = foundryWas;
});

describe("which window an element is in", () => {
	it("is the main one for an element on the main page, and for none at all", () => {
		const el = document.createElement("div");
		document.body.append(el);
		expect(hostWindow(el)).toBe(globalThis);
		expect(hostWindow(null)).toBe(globalThis);
		expect(hostDocument(el)).toBe(document);
	});

	it("is the detached one once the element has been moved into it", () => {
		const win = popup("w1");
		const el = win.document.createElement("div");
		win.document.body.append(el);
		expect(hostWindow(el)).toBe(win.document.defaultView);
		expect(hostDocument(el)).toBe(win.document);
	});
});

describe("where a dialog opens", () => {
	it("needs a core with a detached window manager (v14)", () => {
		expect(canDetach()).toBe(true);
		globalThis.foundry = { ...foundryWas };
		expect(canDetach()).toBe(false);
		expect(hereRenderOptions()).toEqual({});
	});

	it("is the main window when that is where the reader is working", () => {
		expect(readerWindow()).toBe(null);
		expect(hereRenderOptions()).toEqual({});
	});

	it("is the detached window the reader last pressed in", async () => {
		const win = await manager.openWindow({ id: "w1" });
		noteReaderIn(win);
		expect(readerWindow()).toBe(win);
		expect(hereRenderOptions()).toEqual({ window: { windowId: "w1" } });
	});

	it("is the main window for a window core does not manage, or one that has shut", async () => {
		noteReaderIn(popup("stray"));
		expect(hereRenderOptions()).toEqual({});
		const win = await manager.openWindow({ id: "w1" });
		noteReaderIn(win);
		win.closed = true;
		expect(hereRenderOptions()).toEqual({});
	});

	// By the press, not by focus: a host that keeps every page "focused" would otherwise answer the
	// main window for a press made in the detached one.
	it("follows presses in the main window and in every detached window core opens", async () => {
		const hooks = globalThis.Hooks;
		let opened = null;
		globalThis.Hooks = { ...hooks, on: (name, fn) => { if (name === "openDetachedWindow") opened = fn; } };
		try {
			trackReaderWindow();
		} finally {
			globalThis.Hooks = hooks;
		}
		const win = await manager.openWindow({ id: "w1" });
		opened("w1", win);
		win.document.body.dispatchEvent(new win.page.PointerEvent("pointerdown", { bubbles: true }));
		expect(readerWindow()).toBe(win);
		document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
		expect(readerWindow()).toBe(null);
	});
});

describe("popping a map out and back in", () => {
	it("moves the element into a window of its own, which closing closes the map with", async () => {
		const app = v1App();
		const win = await detachApp(app);
		expect(manager.openWindow).toHaveBeenCalledWith(expect.objectContaining({ id: win.id }));
		expect(win.id).toMatch(/^stonetop-detached-7-./);
		expect(app.el.ownerDocument).toBe(win.document);
		expect(win.document.body.contains(app.el)).toBe(true);
		expect(document.body.contains(app.el)).toBe(false);
		expect(app.el.classList.contains("stonetop-detached-primary")).toBe(true);
		expect(win.document.title).toBe("The Court");
		// Registered, so core closes the map when the reader closes the browser window.
		expect(manager.windows.get(win.id).applications.get(win.id)).toBe(app);
		expect(app._detachedHost).toMatchObject({ win, primary: true });
	});

	it("does not pop out twice, nor without a manager", async () => {
		const app = v1App();
		await detachApp(app);
		expect(await detachApp(app)).toBe(null);
		expect(manager.openWindow).toHaveBeenCalledTimes(1);
		globalThis.foundry = { ...foundryWas };
		expect(await detachApp(v1App({ appId: 8 }))).toBe(null);
	});

	it("leaves a map shut while its window loaded where it was, and shuts the empty window", async () => {
		const app = v1App();
		let opened;
		manager.openWindow.mockImplementationOnce(async ({ id }) => {
			opened = popup(id);
			app.rendered = false;
			return opened;
		});
		expect(await detachApp(app)).toBe(null);
		expect(opened.close).toHaveBeenCalled();
		expect(app.el.ownerDocument).toBe(document);
		expect(app._detachedHost ?? null).toBe(null);
	});

	it("comes to nothing when the popup is blocked", async () => {
		const app = v1App();
		manager.openWindow.mockRejectedValueOnce(new Error("blocked"));
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		expect(await detachApp(app)).toBe(null);
		warn.mockRestore();
		expect(document.body.contains(app.el)).toBe(true);
	});

	it("goes back to the main page, unregistered before its window shuts", async () => {
		const app = v1App();
		const win = await detachApp(app);
		expect(attachApp(app)).toBe(true);
		expect(app.el.ownerDocument).toBe(document);
		expect(document.body.contains(app.el)).toBe(true);
		expect(app.el.classList.contains("stonetop-detached-primary")).toBe(false);
		// ⚠ Still registered when the window shut, core would close the map it just put back.
		expect(manager.windows.get(win.id).applications.size).toBe(0);
		expect(win.close).toHaveBeenCalled();
		expect(app._detachedHost).toBe(null);
		expect(attachApp(app)).toBe(false);
	});

	it("leaves its window open while a dialog of its is still standing there", async () => {
		const app = v1App();
		const win = await detachApp(app);
		manager.windows.get(win.id).applications.set("dialog", {});
		attachApp(app);
		expect(win.close).not.toHaveBeenCalled();
	});

	it("does not offer the title bar as a drag handle while it is out", async () => {
		const app = v1App();
		const header = app.el.querySelector(".window-header");
		const dragged = vi.fn();
		header.addEventListener("pointerdown", dragged);
		const win = await detachApp(app);
		header.dispatchEvent(new win.page.PointerEvent("pointerdown", { bubbles: true }));
		expect(dragged).not.toHaveBeenCalled();
		attachApp(app);
		header.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
		expect(dragged).toHaveBeenCalledTimes(1);
	});

	it("lets go of its window as it closes", async () => {
		const app = v1App();
		const win = await detachApp(app);
		releaseHost(app);
		expect(manager.windows.get(win.id).applications.size).toBe(0);
		expect(win.close).toHaveBeenCalled();
		expect(app._detachedHost).toBe(null);
	});

	// `window.open` with the name of a window still open navigates that one, and the last can outlive
	// Pop back in while a sheet stands in it.
	it("opens a browser window of a new name every time", async () => {
		const app = v1App();
		const first = await detachApp(app);
		manager.windows.get(first.id).applications.set("sheet", {});
		attachApp(app);
		const second = await detachApp(app);
		expect(second).not.toBe(null);
		expect(second.id).not.toBe(first.id);
		expect(first.close).not.toHaveBeenCalled();
	});

	it("opens one browser window for a double press", async () => {
		const app = v1App();
		const first = detachApp(app);
		// Going, so a double click's fold on the title bar is refused (`RelmapDialog#minimize`).
		expect(isDetaching(app)).toBe(true);
		const [one, two] = await Promise.all([first, detachApp(app)]);
		expect(isDetaching(app)).toBe(false);
		expect(one).not.toBe(null);
		expect(two).toBe(null);
		expect(manager.openWindow).toHaveBeenCalledTimes(1);
		expect(app._detachedHost.win).toBe(one);
		// And may go again once that one has landed and come back.
		attachApp(app);
		expect(await detachApp(app)).not.toBe(null);
	});

	it("leaves the window where it is if it went somewhere else while the new one loaded", async () => {
		const app = v1App();
		const elsewhere = { win: popup("other"), primary: true, release: vi.fn() };
		let opened;
		manager.openWindow.mockImplementationOnce(async ({ id }) => {
			opened = popup(id);
			app._detachedHost = elsewhere;
			return opened;
		});
		expect(await detachApp(app)).toBe(null);
		expect(opened.close).toHaveBeenCalled();
		expect(app._detachedHost).toBe(elsewhere);
		expect(app.el.ownerDocument).toBe(document);
	});

	// Popped out folded, the browser window would take the title bar's size and the board would stay
	// hidden in it, with no workspace there to unfold it into.
	it("unfolds a minimised window, at once, before it goes", async () => {
		const app = v1App();
		const content = app.el.querySelector(".window-content");
		app.el.classList.add("minimized");
		app.el.style.minWidth = "100px";
		content.style.display = "none";
		app._minimized = true;
		app.setPosition = vi.fn();
		const win = await detachApp(app);
		expect(win).not.toBe(null);
		expect(app._minimized).toBe(false);
		expect(app.el.classList.contains("minimized")).toBe(false);
		expect(app.el.style.minWidth).toBe("");
		expect(content.style.display).toBe("");
		expect(app.setPosition).toHaveBeenCalledWith({ width: 900, height: 700 });
		expect(app.setPosition.mock.invocationCallOrder[0]).toBeLessThan(manager.openWindow.mock.invocationCallOrder[0]);
	});

	it("waits out a fold or unfold already under way", async () => {
		const app = v1App();
		app._minimized = null;
		expect(await detachApp(app)).toBe(null);
		expect(manager.openWindow).not.toHaveBeenCalled();
	});
});

describe("a detached window reloaded out from under the map", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	// Not merely put back: the browser strips the listeners off every node of a page it unloads, the
	// title bar's buttons and drag among them, and core draws a V1 window's frame only as it opens.
	it("opens the map again in the main window, shuts the dead page and everything left in it", async () => {
		const map = v1App({ appId: 1 });
		const order = [];
		map.close = vi.fn(async options => {
			order.push(["close", options, map._detachedHost?.lost]);
			map.rendered = false;
			releaseHost(map);
		});
		map.render = vi.fn(async force => { order.push(["render", force]); map.rendered = true; });
		const win = await detachApp(map);
		const id = win.id;
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		const sheet = { close: vi.fn() };
		manager.windows.get(id).applications.set("sheet", sheet);
		const hooks = globalThis.Hooks;
		const callAll = vi.fn();
		globalThis.Hooks = { ...hooks, callAll };
		try {
			// A reload: the page goes, the window stays, and its name goes with the page.
			win.fire("pagehide");
			delete win.id;
			await vi.advanceTimersByTimeAsync(1500);
		} finally {
			globalThis.Hooks = hooks;
		}
		// Shut at once (its page is gone), and opened again from scratch.
		expect(order).toEqual([["close", { animate: false }, true], ["render", true]]);
		expect(map._detachedHost).toBe(null);
		expect(win.close).toHaveBeenCalled();
		expect(manager.windows.has(id)).toBe(false);
		expect(dialog.close).toHaveBeenCalled();
		expect(dialog._detachedHost.lost).toBe(true);
		expect(sheet.close).toHaveBeenCalled();
		expect(callAll).toHaveBeenCalledWith("closeDetachedWindow", id, win);
	});

	// A close is core's to see to: it closes everything registered against the window.
	it("leaves a window that was closed to core", async () => {
		const map = v1App({ appId: 1 });
		map.render = vi.fn();
		const win = await detachApp(map);
		win.fire("pagehide");
		win.closed = true;
		vi.advanceTimersByTime(1500);
		expect(map.close).not.toHaveBeenCalled();
		expect(map.render).not.toHaveBeenCalled();
		expect(map._detachedHost).not.toBe(null);
		expect(manager.windows.has(win.id)).toBe(true);
	});

	it("closes a dialog of ours in somebody else's window, and leaves the window to them", async () => {
		const win = await manager.openWindow({ id: "core-sheet" });
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		const sheet = { close: vi.fn() };
		manager.windows.get("core-sheet").applications.set("core-sheet", sheet);
		hostReloaded(win, "core-sheet");
		expect(dialog.close).toHaveBeenCalled();
		expect(sheet.close).not.toHaveBeenCalled();
		expect(win.close).not.toHaveBeenCalled();
	});
});

describe("a notice from a popped-out map", () => {
	let uiWas;
	beforeEach(() => {
		uiWas = globalThis.ui;
		const notice = () => ({ element: document.createElement("li") });
		globalThis.ui = { ...uiWas, notifications: { info: vi.fn(notice), warn: vi.fn(notice) } };
	});
	afterEach(() => {
		globalThis.ui = uiWas;
	});

	it("is shown in the browser window the map is in", async () => {
		const map = v1App();
		const win = await detachApp(map);
		const notice = notifyNear(map, "warn", "Already on the map", { console: false });
		expect(globalThis.ui.notifications.warn).toHaveBeenCalledWith("Already on the map", { console: false });
		const list = win.document.getElementById("notifications");
		expect(list?.tagName).toBe("OL");
		expect(notice.element.parentNode).toBe(list);
		// One list, the newest on top, as core keeps its own.
		const next = notifyNear(map, "info", "Again");
		expect(win.document.querySelectorAll("#notifications").length).toBe(1);
		expect(list.firstChild).toBe(next.element);
	});

	it("is left on the main screen for a map in the main window", () => {
		const map = v1App();
		const notice = notifyNear(map, "info", "Hello");
		expect(notice.element.parentNode).toBe(null);
	});

	it("goes where the reader last pressed when there is no window to go by", async () => {
		const win = await manager.openWindow({ id: "w1" });
		noteReaderIn(win);
		const notice = notifyNear(null, "info", "Gone");
		expect(notice.element.ownerDocument).toBe(win.document);
	});

	it("is left to core when core has not drawn it yet", async () => {
		globalThis.ui.notifications.info = vi.fn(() => ({ element: undefined }));
		const map = v1App();
		await detachApp(map);
		expect(() => notifyNear(map, "info", "Queued")).not.toThrow();
	});
});

describe("core's Escape and our ApplicationV2 dialogs", () => {
	let rendered;
	beforeEach(() => {
		const hooks = globalThis.Hooks;
		globalThis.Hooks = { ...hooks, on: (name, fn) => { if (name === "renderApplicationV2") rendered = fn; } };
		try {
			guardDialogClose();
		} finally {
			globalThis.Hooks = hooks;
		}
	});

	/** A DialogV2 of ours (or not), drawn into `doc`. */
	function dialogV2(doc, cls = "stonetop") {
		const element = doc.createElement("div");
		element.className = `application ${cls}`;
		doc.body.append(element);
		const close = vi.fn(async function close() { return this; });
		const app = { element, close };
		rendered(app, element);
		return { app, close };
	}

	it("leaves one standing in a detached window when Escape was pressed in the main one", async () => {
		const win = popup("w1");
		const { app, close } = dialogV2(win.document);
		expect(await app.close({ closeKey: true })).toBe(app);
		expect(close).not.toHaveBeenCalled();
		// Its own Cancel, its X, and Escape pressed inside it all still close it.
		await app.close();
		expect(close).toHaveBeenCalledTimes(1);
	});

	it("still lets core's Escape close one in the main window", async () => {
		const { app, close } = dialogV2(document);
		await app.close({ closeKey: true });
		expect(close).toHaveBeenCalledWith({ closeKey: true });
	});

	it("leaves windows that are not ours to core", async () => {
		const win = popup("w1");
		const { app, close } = dialogV2(win.document, "sheet");
		await app.close({ closeKey: true });
		expect(close).toHaveBeenCalledWith({ closeKey: true });
	});
});

describe("a dialog following the reader into a detached window", () => {
	async function poppedMap() {
		const map = v1App({ appId: 1 });
		const win = await detachApp(map);
		return { map, win };
	}

	it("is moved in, registered beside the map, and centred in that window", async () => {
		const { win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		dialog.position = { left: 1500, top: 900, width: 1000, height: 520 };
		expect(hostGuest(dialog, win)).toBe(true);
		expect(dialog.el.ownerDocument).toBe(win.document);
		expect(dialog.el.classList.contains("stonetop-detached-guest")).toBe(true);
		expect(manager.windows.get(win.id).applications.get("stonetop-detached-guest-2")).toBe(dialog);
		// Never wider or taller than the window it is in, and placed inside it, whatever the main
		// window's position said.
		expect(dialog.el.style.width).toBe("800px");
		expect(dialog.el.style.height).toBe("520px");
		expect(parseFloat(dialog.el.style.left)).toBeGreaterThanOrEqual(0);
		expect(parseFloat(dialog.el.style.left)).toBeLessThan(800);
		expect(parseFloat(dialog.el.style.top)).toBeLessThan(600);
		// The position core keeps is the main window's, untouched.
		expect(dialog.position.left).toBe(1500);
	});

	it("is re-placed when asked, and fits its content when asked for an auto height", async () => {
		const { win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		placeGuest(dialog, { width: 300, height: "auto" });
		expect(dialog.el.style.width).toBe("300px");
		expect(dialog.el.style.height).toBe("");
		expect(dialog.position.width).toBe(300);
	});

	// It took the focus as it drew, in the main window, and moving it out of that document took it.
	it("arrives with the focus it gave itself", async () => {
		const { win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		const field = document.createElement("input");
		dialog.el.querySelector(".window-content").append(field);
		field.focus();
		expect(document.activeElement).toBe(field);
		hostGuest(dialog, win);
		expect(win.document.activeElement).toBe(field);
	});

	it("closes on Escape, which core's keyboard manager does not hear there", async () => {
		const { win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		const field = win.document.createElement("input");
		dialog.el.querySelector(".window-content").append(field);
		field.dispatchEvent(new win.page.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		expect(dialog.close).toHaveBeenCalledTimes(1);
	});

	it("leaves an Escape something inside it already answered alone", async () => {
		const { win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		const ev = new win.page.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
		ev.preventDefault();
		dialog.el.dispatchEvent(ev);
		expect(dialog.close).not.toHaveBeenCalled();
	});

	it("leaves the window to the map as it closes", async () => {
		const { map, win } = await poppedMap();
		const dialog = v1App({ appId: 2 });
		hostGuest(dialog, win);
		releaseHost(dialog);
		expect(manager.windows.get(win.id).applications.has("stonetop-detached-guest-2")).toBe(false);
		expect(manager.windows.get(win.id).applications.get(win.id)).toBe(map);
		expect(win.close).not.toHaveBeenCalled();
		expect(win.removeEventListener).toHaveBeenCalledWith("resize", expect.any(Function));
	});

	it("is not moved into a window core does not manage", () => {
		const dialog = v1App({ appId: 2 });
		expect(hostGuest(dialog, popup("stray"))).toBe(false);
		expect(dialog.el.ownerDocument).toBe(document);
	});
});
