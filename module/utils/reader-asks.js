// What a view asks the reader for itself: a yes-or-no question, and a file from core's browser. Kept
// apart from the edits (relmap/relmap-edits.js), which work out what a press MEANS: these are how a
// view puts a question, and a test answers them in its place.

import { localize } from "./i18n.js";
import { escHtml } from "./strings.js";
import { confirmOutcome } from "./ask-with-buttons.js";
import { hereRenderOptions, notifyNear } from "./detached-window.js";
import { filePicker } from "./foundry-compat.js";

/**
 * May this reader open core's file browser? THE ONE RULE for every Browse button (the relationship map's
 * chip images, the people gallery's portraits, a new item's picture, a rulebook already on the server).
 * Asked afresh each time: the right can change under an open window.
 */
export function mayBrowseFiles() {
	const user = globalThis.game?.user;
	return !!(user?.isGM || user?.can?.("FILES_BROWSE"));
}

/**
 * Ask the reader a yes-or-no question in this system's own dialog: the relationship map's "are you
 * sure", from its window or from a Scene's.
 *
 * THROUGH THE SYSTEM'S OWN CONFIRM (utils/ask-with-buttons.js#confirmOutcome), which keeps the parts
 * that must not drift: the themed classes that give the dialog our chrome at all, and a dismissed window
 * meaning "no" instead of throwing. The buttons NAME the outcome, the affirmative one first, and Enter
 * presses it. Asked where the reader is working (`here`), so a map popped out onto a second screen asks
 * there.
 *
 * `danger` wears the destructive skin, for what destroys work nobody can get back.
 *
 * @param {{title: string, body: string, confirm: string, cancel: string, danger?: boolean}} q
 * @returns {Promise<boolean>} Whether the reader pressed the affirmative button.
 */
export async function confirmDialog({ title, body, confirm, cancel, danger = false }) {
	const go = await confirmOutcome({
		title,
		content: `<p>${escHtml(body)}</p>`,
		yes: { label: confirm, ...(danger ? { className: "stonetop-dialog-btn--danger" } : {}) },
		no: { label: cancel },
		defaultYes: true,
		here: true,
	});
	return go === true;
}

/**
 * Core's file browser, for a chip's own icon: opened on `current`, and `pick` told the path chosen.
 * Nothing is written: the chip form takes the path as if it had been typed.
 *
 * Browsed BEFORE it is drawn, so it can be drawn where the reader is: core's `render` browses first for
 * a picker that has not, and draws it in the main window, whatever it was asked.
 *
 * @param {string} current
 * @param {(path: string) => void} pick
 * @param {object} [opts]
 * @param {*} [opts.near]  where to say a right taken away (`notifyNear`).
 */
export async function browseChipImage(current, pick, { near = null } = {}) {
	const FilePicker = filePicker();
	if (!FilePicker) return;
	// The bar asks first and hides its button; said here too, for a right taken away in between.
	if (!mayBrowseFiles()) {
		notifyNear(near, "warn", localize("stonetop.relmap.chips.browseGone"));
		return;
	}
	const picker = new FilePicker({ type: "image", current: current ?? "", callback: path => pick(path) });
	try {
		await picker.browse(undefined, { render: false });
		// In the browser window the reader is working in (`hereRenderOptions`), as `confirmDialog`'s is.
		await picker.render({ force: true, ...hereRenderOptions() });
	} catch (err) {
		console.warn("Stonetop | relationship map: could not open the file browser", err);
	}
}
