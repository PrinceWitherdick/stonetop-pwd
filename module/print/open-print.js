// The ways into the print window, in one place: `openPrint({ documents })` for a caller that knows
// what to print (a sheet's own Preferences tab, the Actors and Items sidebars' menus), and
// `openPrint()` for one that does not (the GM Toolkit's button, the macro), which asks first.
//
// THE CHOOSER STAYS OPEN after "Preview". A reader who sees the pages and wants one more sheet, or
// one fewer, changes the ticks and presses it again; the preview it opened is replaced, where it
// stood, rather than a second one stacking on top.

import { pickPerson } from "../dialogs/PersonPickerDialog.js";
import { canPrint } from "./print-access.js";
import { PrintWindow } from "./PrintWindow.js";
import { PRINT_KINDS } from "./print-document.js";
import { followerCardMemo } from "../actors/character/follower-masters.js";
import { campaignActors } from "../tutorial/practice.js";

const NOTHING_TO_PRINT = "There is nothing here that you can print.";

/**
 * The sheets this user may print, as the chooser's lists: one per printable kind (PRINT_KINDS).
 * An actor's row is its id; an item kind lists its own rows (`group.rows`), each an item's UUID,
 * since a shipped arcanum is printed from its compendium without being brought into the world.
 */
async function printGroups(user = globalThis.game?.user) {
	const actors = campaignActors().filter(a => canPrint(a, user));
	const byName = (a, b) => String(a.name).localeCompare(String(b.name));
	// One walk of the world's characters for every NPC's "is a follower" (followerCardMemo).
	const context = { followerCard: followerCardMemo(), user };
	const groups = [];
	for (const [type, { group: { row, rows, listed = () => true, ...group } }] of Object.entries(PRINT_KINDS)) {
		const people = rows
			? (await listedRows(type, rows, context)).sort(byName)
			: actors.filter(a => a.type === type && listed(a, context)).sort(byName).map(a => ({ id: a.id, name: a.name, img: a.img ?? "", ...row(a) }));
		if (people.length) groups.push({ ...group, people });
	}
	return groups;
}

/**
 * An item kind's rows, or none when they cannot be read (a compendium's index that will not load):
 * that kind's list is lost, not the chooser and every other kind with it.
 */
async function listedRows(type, rows, context) {
	try { return [...await rows(context)]; }
	catch (err) {
		console.warn(`Stonetop | could not list the ${type} sheets to print`, err);
		return [];
	}
}

/** A chooser row's id as its document: an actor's id, or an item's UUID. */
async function chosenDocument(id) {
	const actor = globalThis.game?.actors?.get?.(id);
	if (actor) return actor;
	try { return (await globalThis.fromUuid?.(id)) ?? null; }
	catch (err) {
		console.warn(`Stonetop | could not find ${id} to print`, err);
		return null;
	}
}

/** Open a print window for `documents`, in place of `previous` (closed, its place and size kept). */
function showPreview(documents, previous = null) {
	const at = previous?.rendered ? previous.position : null;
	previous?.close?.();
	const win = new PrintWindow(documents, at ? { left: at.left, top: at.top, width: at.width, height: at.height } : {});
	win.render(true);
	return win;
}

/**
 * Ask which sheets to print, previewing each answer while the chooser stays open. Resolves when
 * the chooser closes, to the last preview it opened, or null when it opened none.
 */
async function chooseAndPreview(groups) {
	let win = null;
	let presses = 0;
	await pickPerson({
		title: "Print Sheets",
		groups,
		multiple: true,
		icon: "fa-print",
		buttonLabel: "Choose sheets to print",
		formatLabel: name => `Preview ${name}`,
		formatManyLabel: count => `Preview ${count} sheets`,
		cancelLabel: "Close",
		hint: "Tick every sheet you want. They print one after another, in the order listed. Followers, and the arcana a character holds, print with their character. Arcana and treasures print as cards to cut out.",
		selectAllHint: "",
		onChoose: async ids => {
			// A later press while this one looks its items up replaces it, as the preview it would open does.
			const press = ++presses;
			const found = await Promise.all((ids ?? []).map(chosenDocument));
			if (press !== presses) return;
			const wanted = found.filter(doc => doc && canPrint(doc));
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
 * @param {Array<Actor|Item>} [opts.documents]  the sheets to print; omit to be asked
 * @param {Actor[]} [opts.actors]  the same, by the name the console command first had (wiki, Macros and Console Commands)
 * @returns {Promise<PrintWindow|null>} the window, or null when there was nothing to print
 */
export async function openPrint({ documents, actors } = {}) {
	documents ??= actors;
	if (!Array.isArray(documents)) {
		// Closing the chooser without a preview is an answer, not a failure: only a world with
		// nothing to print is told.
		const groups = await printGroups();
		if (groups.length) return chooseAndPreview(groups);
		ui.notifications?.warn(NOTHING_TO_PRINT);
		return null;
	}
	const wanted = documents.filter(doc => canPrint(doc));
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
