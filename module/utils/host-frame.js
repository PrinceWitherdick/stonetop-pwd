/**
 * One animation frame at a time, asked of whichever browser window a view is in NOW.
 *
 * THE LATCH EVERY "ONE PAINT PER FRAME" NEEDS, AND THE TRAP IN IT. A view that paints at most once a
 * frame keeps a note that it has asked for one, and asks for no more until that frame comes. Fine in
 * one window. But the map can be popped out into a browser window of its own and back in again
 * (utils/detached-window.js), and a frame belongs to the window it was asked of:
 *  • ⚠ asked of a popped-out window that has since CLOSED (Pop back in closes it), it never comes, so
 *    the note never clears and the view never asks again: the Forces froze for good, mid-drift;
 *  • asked of the main window while it was minimised or hidden, it waits until somebody looks at
 *    the main window again, while the board itself is moving in the popped-out one.
 * So the note remembers WHICH WINDOW it is waiting on, and a request that finds the view has moved
 * to another window, or that window gone, gives the old frame up and asks the window the view is in.
 *
 * No DOM of its own: `host` is asked for a window-like object (`requestAnimationFrame`,
 * `cancelAnimationFrame`, `closed`), so a test hands it one whose frames are run by hand.
 */
export class HostFrame {
	/** @param {() => object|null} host  the browser window the view is in now; asked at every request. */
	constructor(host) {
		this._host = host;
		/** What the frame being waited for will run, and which window it was asked of. */
		this._token = null;
		this._win = null;
		this._id = 0;
	}

	/** Whether a frame has been asked for and not come yet. */
	get pending() {
		return this._token !== null;
	}

	/**
	 * Run `fn` on the next frame of the window the view is in, unless a frame is already waited for in
	 * THAT window, which will do. Answers whether a frame is now coming: false for a host with no
	 * frames to give (none at all, or a test's bare globals), where the caller does without.
	 */
	ask(fn) {
		const win = this._host?.() ?? null;
		if (this._token) {
			if (win === this._win && !win?.closed) return true;
			// Waiting on another window, or on one that has gone: given up, and asked again below.
			this.cancel();
		}
		if (typeof win?.requestAnimationFrame !== "function") return false;
		// ⚠ A TOKEN AND NOT THE ID, to tell this frame from any other. Two windows number their frames
		// separately, so an id from the old one can equal an id from the new; and a host that runs the
		// callback before handing the id back (a test's stub) would otherwise find no id to compare.
		const token = {};
		this._token = token;
		this._win = win;
		const id = win.requestAnimationFrame(() => {
			if (this._token !== token) return;
			this._token = null;
			this._win = null;
			this._id = 0;
			fn();
		});
		if (this._token === token) this._id = id;
		return true;
	}

	/** Give up the frame waited for, if any: it runs nothing when it comes. */
	cancel() {
		const { _id: id, _win: win } = this;
		this._token = null;
		this._win = null;
		this._id = 0;
		if (!id) return;
		// A window that has closed may refuse to be asked anything at all.
		try {
			win?.cancelAnimationFrame?.(id);
		} catch (_) { /* nothing to cancel in a window that is gone */ }
	}
}
