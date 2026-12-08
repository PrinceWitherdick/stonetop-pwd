// "Print..." on the right-click menus of the Actors and Items sidebars: the way to print a sheet
// that has no Preferences tab of its own to carry the button (the steading, an NPC, a monster, an
// arcanum, a treasure), and a second way to a character's.

import { actorOfSidebarRow, contextMenuEntry, itemOfSidebarRow } from "../utils/foundry-compat.js";
import { canPrint } from "./print-access.js";
import { openPrintFromUi } from "./open-print.js";

/** The entry for a sidebar whose rows `docOfRow` reads, readable by both v13 and v14 cores. */
function printEntry(docOfRow) {
	return contextMenuEntry({
		label: "Print...",
		icon: "fa-solid fa-print",
		visible: target => canPrint(docOfRow(target)),
		run: target => {
			const doc = docOfRow(target);
			if (!doc) return;
			openPrintFromUi({ documents: [doc] });
		},
	});
}

/** The Actors sidebar's entry. */
export function printMenuEntries() {
	return [printEntry(actorOfSidebarRow)];
}

/** The Items sidebar's entry. */
export function printItemMenuEntries() {
	return [printEntry(itemOfSidebarRow)];
}

/** Register both entries. Call once, in init. */
export function registerPrintActorMenu() {
	Hooks.on("getActorContextOptions", (_directory, options) => options.push(...printMenuEntries()));
	Hooks.on("getItemContextOptions", (_directory, options) => options.push(...printItemMenuEntries()));
}
