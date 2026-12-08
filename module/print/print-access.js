// Who may print which actor, asked by every way into the print window (the Preferences tab's
// button, the Actors sidebar's menu, the macro's chooser) so the three cannot disagree.

import { PRINT_KINDS } from "./print-document.js";

/** The actor types the print document has pages for (print-document.js#PRINT_KINDS). */
export const PRINTABLE_TYPES = Object.freeze(Object.keys(PRINT_KINDS));

/**
 * May `user` print `actor`?
 *
 * Anyone who can OPEN a sheet can print it: paper shows nothing the sheet does not, because the
 * pages are built for a player's eyes on every client (print-document.js#gatherSheet).
 *
 * `testUserPermission`, not `isOwner`: this is asked about the user at the keyboard, and the
 * permission test already answers yes for a GM without a second branch here to drift.
 *
 * @param {Actor|null} actor
 * @param {User|null} [user]  defaults to this client's own
 */
export function canPrintActor(actor, user = globalThis.game?.user) {
	if (!actor || !user || !PRINTABLE_TYPES.includes(actor.type)) return false;
	return !!actor.testUserPermission?.(user, "OBSERVER");
}
