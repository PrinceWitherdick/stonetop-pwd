// Who may print which actor or item, asked by every way into the print window (the Preferences
// tab's button, the Actors and Items sidebars' menus, the macro's chooser) so they cannot disagree.

import { PRINT_KINDS, printKindOf } from "./print-document.js";

/**
 * May `user` print `doc`?
 *
 * Anyone who can OPEN a sheet can print it: paper shows nothing the sheet does not, because the
 * pages are built as the printer sees the sheet (print-document.js#gatherSheet). A kind
 * with a rule of its own (`may`, print-document.js#PRINT_KINDS) asks it instead: a shipped
 * arcanum lives in a compendium hidden from players, so "can open it" is not the question there.
 *
 * `testUserPermission`, not `isOwner`: this is asked about the user at the keyboard, and the
 * permission test already answers yes for a GM without a second branch here to drift.
 *
 * @param {Actor|Item|null} doc
 * @param {User|null} [user]  defaults to this client's own
 */
export function canPrint(doc, user = globalThis.game?.user) {
	const kind = PRINT_KINDS[printKindOf(doc)];
	if (!kind || !user) return false;
	return kind.may ? !!kind.may(doc, user) : !!doc.testUserPermission?.(user, "OBSERVER");
}
