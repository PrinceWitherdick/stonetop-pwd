// Sending the preview frame to the printer. One small function, kept apart because it is the one
// step of printing that differs between where Foundry runs, and the one place to change if it
// has to.
//
// The frame's OWN window is printed, not the game's: a browser prints the document whose `print()`
// was called, so the pages come out alone, with the frame's stylesheet and its `@page` size, and
// nothing of the game around them. Foundry's desktop app refuses new windows
// (`setWindowOpenHandler`), which is why the pages are in a frame and not a pop-up.

/**
 * Open the print dialog for a frame's document.
 *
 * In a browser this is its print preview, where "Save as PDF" is a destination. The desktop app
 * shows the operating system's own dialog, with no preview; saving a PDF there is a printer the
 * system provides ("Microsoft Print to PDF", "Save as PDF").
 *
 * @param {HTMLIFrameElement|null} frame
 * @returns {boolean} whether there was a document to print
 */
export function printFrame(frame) {
	const view = frame?.contentWindow;
	if (!view || typeof view.print !== "function") return false;
	// Some browsers print the focused document when a frame's print() is called from outside it.
	view.focus?.();
	view.print();
	return true;
}

/**
 * Resolves once what the page shows now has been painted: two animation frames, or 100ms where
 * frames have stopped (a hidden tab), so nothing waiting on it is held for good.
 *
 * `print()` holds the page while the browser lays every page out again for the printer, and the
 * page can't paint during that time. A "working" sign must be painted BEFORE print() is called, or the
 * reader never sees it. Guarded by tests/print/print-window.test.js.
 */
export function afterPaint() {
	return new Promise(resolve => {
		const timer = setTimeout(resolve, 100);
		const frame = globalThis.requestAnimationFrame;
		if (typeof frame !== "function") return;
		frame(() => frame(() => { clearTimeout(timer); resolve(); }));
	});
}

/**
 * Resolves when a frame's print is finished with, whether printed, saved or cancelled
 * (`afterprint`), or after `cap` ms for a browser that never says so. Listen BEFORE calling
 * print(): where print() holds the page, `afterprint` fires before it returns.
 *
 * @param {Window|null|undefined} view  the frame's window
 * @param {number} [cap]
 * @returns {{ done: Promise<void>, stop: () => void }}  `stop` settles it early (the window closing)
 */
export function printFinished(view, cap = 60_000) {
	let stop = () => {};
	const done = new Promise(resolve => {
		const timer = setTimeout(() => stop(), cap);
		stop = () => {
			clearTimeout(timer);
			view?.removeEventListener?.("afterprint", stop);
			resolve();
		};
		view?.addEventListener?.("afterprint", stop, { once: true });
	});
	return { done, stop };
}
