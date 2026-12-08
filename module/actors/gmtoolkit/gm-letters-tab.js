// THE PREP TAB'S LOVE LETTERS VIEW (gm-toolkit-tab-letters.hbs): every letter in the world, drafts
// first, then the sent ones, those still waiting on their player and then those answered, each by
// character, and the button that writes a new one.
//
// THE ONE LIST OF LETTERS (templates/dialogs/partials/love-letter-lists.hbs, built by
// loveLetterLists): the writing window is the letter alone, and this is where what was written is
// found again. A draft opens in the writing window, and a sent letter unfolds in place to be read, with its sign-off, its outcome, and a button onto the character's sheet at
// the letter. Which letters are unfolded is the sheet's to remember (wireLetterFolds), because it
// repaints for every letter written anywhere. The letters themselves stay where they are kept, as
// move items on the recipients' sheets; this view writes nothing.
//
// A LETTER LIVES ON A CHARACTER, NOT ON THIS ACTOR, so the toolkit is never told when one changes:
// a sheet is only re-rendered for writes to its own document. `watchLoveLetters` is that missing
// signal, hooked while the sheet is open, the shape the prep-page sync and the season sync take.
import { isLoveLetter, openLoveLetterOnSheet } from "../character/love-letters.js";
import { loveLetterLists, wireLetterFolds } from "../character/love-letter-lists.js";
import { LoveLetterDialog } from "../../dialogs/LoveLetterDialog.js";

/** The view's pane, which every listener here is scoped to. */
export const LETTERS_PANE_SELECTOR = ".tab.letters";

/** The pane bar's and the empty state's "New letter" button (gm-prep-pane-bar.hbs's `{{kind}}-add-btn`). */
export const LETTERS_ADD_SELECTOR = ".stonetop-gm-letter-add-btn";

/** What the view draws, under `context.stonetop.loveLetters`; see loveLetterLists. `open` is the sheet's Set of unfolded letters. */
export function gmLoveLettersContext(actors, { open = null } = {}) {
	return loveLetterLists(actors, { open });
}

/** Remember which letters the GM unfolds to read, across the sheet's repaints. */
export { wireLetterFolds };

/**
 * The view's buttons, delegated on the sheet's root and re-bound with it every render. Each is
 * matched INSIDE the pane: the writing window draws the same row classes, and a toolkit that one day
 * held both must not answer for the window's rows.
 *
 * The row is read off the world when it is clicked, not when it was drawn, so a letter sent or
 * answered since the last repaint opens as it stands now.
 */
export function wireGmLoveLetters(root) {
	if (!root?.addEventListener) return;
	root.addEventListener("click", (ev) => {
		const target = ev.target;
		if (!target?.closest?.(LETTERS_PANE_SELECTOR) || !root.contains(target)) return;
		if (target.closest(LETTERS_ADD_SELECTOR)) {
			ev.preventDefault();
			LoveLetterDialog.open();
			return;
		}
		const row = target.closest(".stonetop-love-letter-draft-open, .stonetop-love-letter-all-open");
		if (!row) return;
		ev.preventDefault();
		const actor = globalThis.game?.actors?.get(row.dataset.actorId);
		const item = actor?.items?.get(row.dataset.itemId);
		if (!item) return;
		if (row.classList.contains("stonetop-love-letter-draft-open")) LoveLetterDialog.edit({ item, actor });
		else openLoveLetterOnSheet(actor, item);
	});
}

/**
 * Call `onChange` whenever a love letter is written, changed or deleted anywhere in the world, or a
 * character holding one is created, deleted, renamed (the list prints each recipient's name), or
 * has its items replaced wholesale (a sidebar Duplicate, an import, an `items` update): those arrive
 * with their letters and fire no item hook. Returns the function that stops watching.
 *
 * The item test goes first: every item write in the world arrives here, and a flag read is the
 * cheap question. A resolve writes twice; the caller debounces.
 */
export function watchLoveLetters(onChange) {
	const onItem = (item) => { if (isLoveLetter(item)) onChange(); };
	const holdsLetters = (actor) => actor?.type === "character" && [...(actor.items ?? [])].some(isLoveLetter);
	const onActor = (actor) => { if (holdsLetters(actor)) onChange(); };
	const onActorUpdate = (actor, changed) => {
		if ((changed?.items !== undefined || changed?.name !== undefined) && holdsLetters(actor)) onChange();
	};
	const hooks = [
		...["createItem", "updateItem", "deleteItem"].map(event => [event, Hooks.on(event, onItem)]),
		...["createActor", "deleteActor"].map(event => [event, Hooks.on(event, onActor)]),
		["updateActor", Hooks.on("updateActor", onActorUpdate)],
	];
	return () => { for (const [event, id] of hooks) Hooks.off(event, id); };
}
