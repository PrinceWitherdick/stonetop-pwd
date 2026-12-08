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
