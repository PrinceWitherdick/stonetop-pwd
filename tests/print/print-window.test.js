import { describe, it, expect } from "vitest";
import { PrintWindow } from "../../module/print/PrintWindow.js";

// A refresh waits for the preview frame to load its pages (PrintWindow#_loadFrame). A frame taken out
// of the page, when the window closes or is replaced mid-build, never fires `load`, and that wait
// held the window and its gathered sheets for good. A newer refresh or closing lets it go.

/** A stand-in for the preview iframe: keeps its `load` listener, and fires it only when told to. */
function fakeFrame() {
	const frame = {
		srcdoc: "",
		onLoad: null,
		addEventListener(type, fn) { if (type === "load") frame.onLoad = fn; },
	};
	return frame;
}

/** Whether `promise` has settled by the time the microtasks queued so far have run. */
async function settled(promise) {
	let done = false;
	promise.then(() => { done = true; });
	await Promise.resolve();
	await Promise.resolve();
	return done;
}

describe("PrintWindow's wait for the preview frame", () => {
	it("ends when the frame loads", async () => {
		const win = new PrintWindow([]);
		const frame = fakeFrame();
		const waiting = win._loadFrame(frame, "<p>pages</p>");
		expect(frame.srcdoc).toBe("<p>pages</p>");
		expect(await settled(waiting)).toBe(false);
		frame.onLoad();
		expect(await settled(waiting)).toBe(true);
		expect(win._stopWaiting).toBeNull();
	});

	it("ends when the window closes before the frame loads", async () => {
		const win = new PrintWindow([]);
		const waiting = win._loadFrame(fakeFrame(), "<p>pages</p>");
		await win.close();
		expect(await settled(waiting)).toBe(true);
	});

	it("ends when a newer wait starts, and leaves the newer one waiting", async () => {
		const win = new PrintWindow([]);
		const older = win._loadFrame(fakeFrame(), "<p>old</p>");
		const frame = fakeFrame();
		const newer = win._loadFrame(frame, "<p>new</p>");
		expect(await settled(older)).toBe(true);
		expect(await settled(newer)).toBe(false);
		frame.onLoad();
		expect(await settled(newer)).toBe(true);
	});
});
