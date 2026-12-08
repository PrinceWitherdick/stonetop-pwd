// The ways into the print window, in one place: `openPrint({ actors })` for a caller that knows
// what to print (a sheet's own Preferences tab, the Actors sidebar's menu), and `openPrint()` for
// one that does not (the GM Toolkit's button, the macro), which asks first.
//
// THE CHOOSER STAYS OPEN after "Preview". A reader who sees the pages and wants one more sheet, or
// one fewer, changes the ticks and presses it again; the preview it opened is replaced, where it
// stood, rather than a second one stacking on top.

import { pickPerson } from "../dialogs/PersonPickerDialog.js";
import { canPrintActor } from "./print-access.js";
import { PrintWindow } from "./PrintWindow.js";
import { PRINT_KINDS } from "./print-document.js";
import { followerCardMemo } from "../actors/character/follower-masters.js";

const NOTHING_TO_PRINT = "There is nothing here that you can print.";

/** The sheets this user may print, as the chooser's lists: one per printable type (PRINT_KINDS). */
function printGroups(user = globalThis.game?.user) {
	const actors = (globalThis.game?.actors?.contents ?? []).filter(a => canPrintActor(a, user));
	const byName = (a, b) => String(a.name).localeCompare(String(b.name));
	// One walk of the world's characters for every NPC's "is a follower" (followerCardMemo).
	const context = { followerCard: followerCardMemo() };
	return Object.entries(PRINT_KINDS)
		.map(([type, { group: { row, listed = () => true, ...group } }]) => ({
			...group,
			people: actors.filter(a => a.type === type && listed(a, context)).sort(byName).map(a => ({ id: a.id, name: a.name, img: a.img ?? "", ...row(a) })),
		}))
		.filter(group => group.people.length);
}

/** Open a print window for `actors`, in place of `previous` (closed, its place and size kept). */
function showPreview(actors, previous = null) {
	const at = previous?.rendered ? previous.position : null;
	previous?.close?.();
	const win = new PrintWindow(actors, at ? { left: at.left, top: at.top, width: at.width, height: at.height } : {});
	win.render(true);
	return win;
}

/**
 * Ask which sheets to print, previewing each answer while the chooser stays open. Resolves when
 * the chooser closes, to the last preview it opened, or null when it opened none.
 */
async function chooseAndPreview(groups) {
	let win = null;
	await pickPerson({
		title: "Print Sheets",
		groups,
		multiple: true,
		icon: "fa-print",
		buttonLabel: "Choose sheets to print",
		formatLabel: name => `Preview ${name}`,
		formatManyLabel: count => `Preview ${count} sheets`,
		cancelLabel: "Close",
		hint: "Tick every sheet you want. They print one after another, in the order listed. Followers print with their character.",
		selectAllHint: "",
		onChoose: ids => {
			const wanted = (ids ?? []).map(id => globalThis.game?.actors?.get?.(id)).filter(a => a && canPrintActor(a));
			if (!wanted.length) return void ui.notifications?.warn(NOTHING_TO_PRINT);
			win = showPreview(wanted, win);
		},
	});
	return win;
}

/**
 * Open the print window.
 *
 * @param {object} [opts]
 * @param {Actor[]} [opts.actors]  the sheets to print; omit to be asked
 * @returns {Promise<PrintWindow|null>} the window, or null when there was nothing to print
 */
export async function openPrint({ actors } = {}) {
	if (!Array.isArray(actors)) {
		// Closing the chooser without a preview is an answer, not a failure: only a world with
		// nothing to print is told.
		const groups = printGroups();
		if (groups.length) return chooseAndPreview(groups);
		ui.notifications?.warn(NOTHING_TO_PRINT);
		return null;
	}
	const wanted = actors.filter(a => canPrintActor(a));
	if (!wanted.length) {
		ui.notifications?.warn(NOTHING_TO_PRINT);
		return null;
	}
	return showPreview(wanted);
}

/**
 * `openPrint` for a button or menu entry, which has no caller to hand a failure to: the error is
 * logged and the user is told.
 */
export function openPrintFromUi(opts) {
	return openPrint(opts).catch(err => {
		console.error("Stonetop | could not open the print window", err);
		globalThis.ui?.notifications?.error("The print window could not be opened.");
		return null;
	});
}
