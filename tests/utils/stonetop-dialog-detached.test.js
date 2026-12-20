import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StonetopDialog } from "../../module/utils/stonetop-dialog.js";

// THE BASE OF THIS SYSTEM'S AppV1 WINDOWS, in a detached browser window (v14: a relationship map
// popped out, and the dialogs it opens there): how it closes, places itself and
// folds down there. Moving the element in and out is utils/detached-window.js's, and tested there.

const STATES = globalThis.Application.RENDER_STATES;

let closeSpy, foundryWas;
beforeEach(() => {
	// Core's close, as far as these care: it takes the options it was handed and lands on CLOSED.
	closeSpy = vi.spyOn(globalThis.Application.prototype, "close").mockImplementation(async function close() {
		this._state = STATES.CLOSED;
	});
	foundryWas = globalThis.foundry;
});
afterEach(() => {
	closeSpy.mockRestore();
	globalThis.foundry = foundryWas;
});

/** A window of ours in a detached browser window, registered with a fake of core's manager. */
function hosted({ primary = true, closed = false } = {}) {
	const win = { id: "w1", closed, close: vi.fn(), focus: vi.fn() };
	const applications = new Map([["w1", {}]]);
	globalThis.foundry = {
		...foundryWas,
		applications: {
			...foundryWas?.applications,
			detached: {
				openWindow() {},
				windows: new Map([["w1", { window: win, applications }]]),
				checkEmpty: vi.fn(),
			},
		},
	};
	const app = new StonetopDialog();
	// In a document of its own, as an element moved into another browser window is.
	const el = { remove: vi.fn(), ownerDocument: {} };
	app.element = Object.assign([el], { jquery: "3.7" });
	app._state = STATES.RENDERED;
	const release = vi.fn();
	app._detachedHost = { win, id: primary ? "w1" : "guest", winId: "w1", primary, release };
	return { app, win, el, release, applications };
}

describe("closing a window that is in a detached browser window", () => {
	// Core's Escape listens on the main window and closes every window open; this one was popped out
	// to stay open beside the table while the reader works there.
	it("ignores core's Escape, which was pressed somewhere else", async () => {
		const { app, release } = hosted();
		await app.close({ closeKey: true });
		expect(closeSpy).not.toHaveBeenCalled();
		expect(release).not.toHaveBeenCalled();
		expect(app._detachedHost).not.toBe(null);
	});

	it("still answers core's Escape in the main window", async () => {
		const app = new StonetopDialog();
		await app.close({ closeKey: true });
		expect(closeSpy).toHaveBeenCalledWith({ closeKey: true });
	});

	// The browser window going is the leaving; core's slide would end on a page already shut.
	it("shuts at once and lets go of the browser window it owns", async () => {
		const { app, el, release, applications } = hosted();
		await app.close();
		expect(closeSpy).toHaveBeenCalledWith({ animate: false });
		expect(el.remove).toHaveBeenCalled();
		expect(release).toHaveBeenCalled();
		expect(applications.has("w1")).toBe(false);
		expect(app._detachedHost).toBe(null);
	});

	it("slides away as usual from a window it is only a guest in", async () => {
		const { app, el, release } = hosted({ primary: false });
		await app.close();
		expect(closeSpy).toHaveBeenCalledWith({});
		expect(el.remove).not.toHaveBeenCalled();
		expect(release).toHaveBeenCalled();
	});

	it("shuts at once when the browser window it is in has already gone", async () => {
		const { app } = hosted({ primary: false, closed: true });
		await app.close();
		expect(closeSpy).toHaveBeenCalledWith({ animate: false });
	});

	// Reloaded out from under it: the page it was on is gone, and a slide there might never end.
	it("shuts at once when the page it was on has been reloaded away", async () => {
		const { app, el } = hosted({ primary: false });
		app._detachedHost.lost = true;
		await app.close();
		expect(closeSpy).toHaveBeenCalledWith({ animate: false });
		expect(el.remove).toHaveBeenCalled();
	});

	// Core ignores a close that lands mid-render; the window is still there and still in its window.
	it("keeps hold of the browser window when core did not actually close", async () => {
		const { app, release } = hosted();
		closeSpy.mockImplementationOnce(async () => {});
		app._state = STATES.RENDERING;
		await app.close();
		expect(release).not.toHaveBeenCalled();
		expect(app._detachedHost).not.toBe(null);
	});
});

describe("placing a window that is in a detached browser window", () => {
	it("leaves one that fills its own window where core last put it", () => {
		const { app } = hosted();
		app.position = { left: 40, top: 30, width: 900, height: 700 };
		expect(app.setPosition({ left: 0 })).toEqual({ left: 40, top: 30, width: 900, height: 700 });
	});

	it("does not fold down there, and raising it raises the browser window", async () => {
		const { app, win } = hosted();
		const minimize = vi.fn();
		globalThis.Application.prototype.minimize = minimize;
		try {
			await app.minimize();
			expect(minimize).not.toHaveBeenCalled();
			await app.maximize();
			expect(win.focus).toHaveBeenCalledTimes(1);
		} finally {
			delete globalThis.Application.prototype.minimize;
		}
	});

	// Core raises a window on every press in it. The map fills its browser window, so raised, it would
	// bury the sheets and questions it had just opened there.
	it("is never raised over the windows it opened in its own browser window", () => {
		const { app, win } = hosted();
		const bringToTop = vi.fn();
		globalThis.Application.prototype.bringToTop = bringToTop;
		try {
			app.bringToTop();
			expect(bringToTop).not.toHaveBeenCalled();
			expect(win.focus).toHaveBeenCalledTimes(1);
			// A guest there is raised among the others as usual.
			const guest = hosted({ primary: false }).app;
			guest.bringToTop();
			expect(bringToTop).toHaveBeenCalledTimes(1);
		} finally {
			delete globalThis.Application.prototype.bringToTop;
		}
	});
});

// Most of this system's windows are opened by something other than a press in a popped-out map (a chat
// card, a socket call to every player), and one of those landing on the other screen would go unseen.
describe("which windows follow the reader into a detached browser window", () => {
	it("is none by default", () => {
		expect(new StonetopDialog()._followsReader).toBe(false);
	});

	it("is the dialogs the map asks with", async () => {
		const { PersonPickerDialog } = await import("../../module/dialogs/PersonPickerDialog.js");
		const { ContentPickerDialog } = await import("../../module/dialogs/content-picker.js");
		const { AddSteadingMemberDialog } = await import("../../module/dialogs/AddSteadingMemberDialog.js");
		for (const cls of [PersonPickerDialog, ContentPickerDialog, AddSteadingMemberDialog]) {
			expect(Object.getOwnPropertyDescriptor(cls.prototype, "_followsReader")?.get?.call({}), cls.name).toBe(true);
		}
	});
});
