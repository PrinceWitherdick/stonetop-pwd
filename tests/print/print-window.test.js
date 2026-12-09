// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { PrintWindow, SAVED_PDF_NOTE, ZOOM_STEPS, nextZoom } from "../../module/print/PrintWindow.js";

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

// The print button (PrintWindow#_print). After the reader confirms the browser's print window, the browser
// lays every page out again before a save window opens, for several seconds with nothing moving.
// print() holds the page while it does, so the button's "working" look has to be painted BEFORE
// print() is called, and it has to come back once the browser says it is done (`afterprint`).

/** The window's column and frame, with a frame window whose print() notes how the button looked when it ran. */
function printRoot({ firesAfterprint = true } = {}) {
	const root = document.createElement("div");
	root.innerHTML = `
		<button type="button" class="stonetop-cta stonetop-print-dialog-go"><i class="fas fa-print" aria-hidden="true"></i><span>Print or Save as PDF</span></button>
		<p class="stonetop-print-dialog-status" role="status">4 pages</p>`;
	const listeners = new Set();
	const seen = [];
	const view = {
		focus() {},
		addEventListener(type, fn) { if (type === "afterprint") listeners.add(fn); },
		removeEventListener(type, fn) { if (type === "afterprint") listeners.delete(fn); },
		print() {
			const go = root.querySelector(".stonetop-print-dialog-go");
			seen.push({
				busy: go.classList.contains("is-busy"),
				ariaDisabled: go.getAttribute("aria-disabled"),
				icon: go.querySelector("i").className,
				label: go.querySelector("span").textContent,
				status: root.querySelector(".stonetop-print-dialog-status").textContent,
			});
			// Where print() holds the page, afterprint fires before it returns.
			if (firesAfterprint) for (const fn of [...listeners]) fn();
		},
	};
	const frame = document.createElement("iframe");
	frame.className = "stonetop-print-dialog-frame";
	Object.defineProperty(frame, "contentWindow", { value: view });
	root.append(frame);
	return { root, seen, go: root.querySelector(".stonetop-print-dialog-go"), finish: () => { for (const fn of [...listeners]) fn(); } };
}

describe("PrintWindow's print button while the browser readies the pages", () => {
	it("shows it is working when print() runs, and comes back after", async () => {
		const win = new PrintWindow([]);
		const { root, seen, go } = printRoot();
		await win._print(root);
		expect(seen).toEqual([{
			busy: true,
			ariaDisabled: "true",
			icon: "fas fa-spinner fa-spin",
			label: "Preparing pages…",
			status: expect.stringContaining("several seconds"),
		}]);
		expect(go.classList.contains("is-busy")).toBe(false);
		expect(go.getAttribute("aria-disabled")).toBe("false");
		expect(go.hasAttribute("aria-busy")).toBe(false);
		expect(go.querySelector("i").className).toBe("fas fa-print");
		expect(go.querySelector("span").textContent).toBe("Print or Save as PDF");
		expect(win._printing).toBeNull();
	});

	// afterprint comes before a saved PDF is written (the file is 0 KB for seconds more), and the page
	// can't tell a save from a cancel: the status line says so, as an "if", in place of the page count.
	it("says a saved PDF is still being written once the print window is done with", async () => {
		const win = new PrintWindow([]);
		const { root } = printRoot();
		await win._print(root);
		const status = root.querySelector(".stonetop-print-dialog-status").textContent;
		expect(status).toBe(SAVED_PDF_NOTE);
		expect(status).toMatch(/^Sent\. If you saved a PDF/);
		expect(status).toContain("0 KB");
	});

	it("puts the page count back when the print window could not open", async () => {
		const win = new PrintWindow([]);
		const { root } = printRoot();
		root.querySelector("iframe").contentWindow.print = () => { throw new Error("no printer"); };
		const errored = globalThis.console.error;
		globalThis.console.error = () => {};
		try { await win._print(root); } finally { globalThis.console.error = errored; }
		expect(root.querySelector(".stonetop-print-dialog-status").textContent).toBe("4 pages");
	});

	it("stays working until afterprint where print() returns at once, and ignores a second press", async () => {
		const win = new PrintWindow([]);
		const { root, seen, go, finish } = printRoot({ firesAfterprint: false });
		const printing = win._print(root);
		await new Promise(resolve => setTimeout(resolve, 150));
		expect(seen).toHaveLength(1);
		expect(go.classList.contains("is-busy")).toBe(true);
		await win._print(root);
		expect(seen).toHaveLength(1);
		finish();
		await printing;
		expect(go.classList.contains("is-busy")).toBe(false);
	});

	it("does not print once the window has closed before the sign was painted", async () => {
		const win = new PrintWindow([]);
		const { root, seen } = printRoot();
		const printing = win._print(root);
		await win.close();
		await printing;
		expect(seen).toHaveLength(0);
	});
});

// The zoom bar's steps (PrintWindow#_setZoom). From "fit width", which lands anywhere, a step goes to
// the next round number past it, not a fixed amount from it; at either end it stays put, which is
// what turns that end's button off.
describe("the preview's zoom steps", () => {
	it("steps from an in-between scale to the next round one each way", () => {
		expect(nextZoom(0.648, 1)).toBe(0.67);
		expect(nextZoom(0.648, -1)).toBe(0.5);
	});

	it("counts a scale shown as a step's percentage as that step", () => {
		expect(nextZoom(0.6702, 1)).toBe(0.75);
		expect(nextZoom(0.6698, -1)).toBe(0.5);
	});

	it("stays put past either end", () => {
		expect(nextZoom(ZOOM_STEPS.at(-1), 1)).toBe(ZOOM_STEPS.at(-1));
		expect(nextZoom(ZOOM_STEPS[0], -1)).toBe(ZOOM_STEPS[0]);
	});

	it("passes through actual size", () => {
		expect(nextZoom(0.9, 1)).toBe(1);
		expect(nextZoom(1.1, -1)).toBe(1);
	});
});
