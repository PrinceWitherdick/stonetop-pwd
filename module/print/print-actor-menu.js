// "Print..." on an actor's right-click menu in the Actors sidebar: the way to print a sheet that
// has no Preferences tab of its own to carry the button (the steading, an NPC, a monster), and a second way
// to a character's.

import { actorOfSidebarRow as actorOfRow, contextMenuEntry } from "../utils/foundry-compat.js";
import { canPrintActor } from "./print-access.js";
import { openPrintFromUi } from "./open-print.js";

/** The entry, readable by both v13 and v14 cores. */
export function printMenuEntries() {
	return [
		contextMenuEntry({
			label: "Print...",
			icon: "fa-solid fa-print",
			visible: target => canPrintActor(actorOfRow(target)),
			run: target => {
				const actor = actorOfRow(target);
				if (!actor) return;
				openPrintFromUi({ actors: [actor] });
			},
		}),
	];
}

function addEntries(_directory, options) {
	options.push(...printMenuEntries());
}

/** Register the menu entry. Call once, in init. */
export function registerPrintActorMenu() {
	Hooks.on("getActorContextOptions", addEntries);
}
