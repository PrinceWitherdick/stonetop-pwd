// THE PREP TAB'S CUSTOM MOVES VIEW (gm-toolkit-tab-custom-moves.hbs): every move the GM has written
// and kept, each a fold that reads the move and sends it to chat for the table to make
// (sent-moves/sent-move-flow.js), and the button that writes a new one to send.
//
// THE MOVES STAY WHERE THEY ARE KEPT, as world `move` Items (sent-move-flow.js#isSendableMove): the
// same Items "Create Item > Move" makes, so one can still be dragged onto a sheet. This view writes
// nothing but a delete, and asks first.
//
// A WORLD ITEM IS NOT THIS ACTOR'S, so the toolkit is never told when one changes: `watchSendableMoves`
// is that signal, hooked while the sheet is open, as watchLoveLetters is for the letters view.
import { isSendableMove, openSendMove, sendableMoves } from "../../sent-moves/sent-move-flow.js";
import { sentMoveRollChip } from "../../sent-moves/sent-move-rules.js";
import { format, localize } from "../../utils/i18n.js";
import { wireOpenFolds } from "../../utils/open-folds.js";
import { escHtml } from "../../utils/strings.js";

/** The view's pane, which every listener here is scoped to. */
export const CUSTOM_MOVES_PANE_SELECTOR = ".tab.custommoves";

/** The pane bar's and the empty state's "New move" button (gm-prep-pane-bar.hbs's `{{kind}}-add-btn`). */
export const CUSTOM_MOVES_ADD_SELECTOR = ".stonetop-gm-custom-move-add-btn";

/** A move's fold. */
export const CUSTOM_MOVE_FOLD_SELECTOR = ".stonetop-gm-custom-move";

/** What the view draws, under `context.stonetop.customMoves`. `open` is the sheet's Set of unfolded moves. */
export function gmCustomMovesContext(items, { open = null } = {}) {
	const moves = sendableMoves(items).map(item => ({
		id: item.id,
		name: item.name,
		chip: sentMoveRollChip(item.system),
		description: item.system?.description ?? "",
		moveResults: item.system?.moveResults ?? null,
		open: !!open?.has?.(item.id),
	}));
	return { moves, total: moves.length };
}

/** Remember which moves the GM has unfolded, across the sheet's repaints. */
export function wireCustomMoveFolds(root, open) {
	wireOpenFolds(root, open, { selector: CUSTOM_MOVE_FOLD_SELECTOR, key: "moveId" });
}

/** Open the move editor on a saved move: all of it, the track and bonuses a sheet would use included. */
async function editMove(item) {
	const { CustomMoveDialog, worldMoveSaver } = await import("../character/dialogs/CustomMoveDialog.js");
	new CustomMoveDialog(worldMoveSaver(), { item }).render(true);
}

/** Delete a saved move, once the GM has said so. Cards already sent keep their own copy. */
async function deleteMove(item) {
	const { confirmOutcome } = await import("../../utils/ask-with-buttons.js");
	const go = await confirmOutcome({
		title: format("stonetop.gmToolkit.customMoves.deleteTitle", { name: item.name }),
		content: `<p>${escHtml(format("stonetop.gmToolkit.customMoves.deleteText", { name: item.name }))}</p>`,
		yes: { label: localize("stonetop.gmToolkit.customMoves.deleteYes"), icon: "fa-trash", className: "stonetop-dialog-btn--danger" },
		no: { label: localize("stonetop.gmToolkit.customMoves.deleteNo") },
	});
	if (go === true) await item.delete();
}

/**
 * The view's buttons, delegated on the sheet's root and re-bound with it every render, each matched
 * INSIDE the pane. The move is read off the world when it is clicked, not when it was drawn.
 */
export function wireGmCustomMoves(root) {
	if (!root?.addEventListener) return;
	root.addEventListener("click", (ev) => {
		const target = ev.target;
		if (!target?.closest?.(CUSTOM_MOVES_PANE_SELECTOR) || !root.contains(target)) return;
		if (target.closest(CUSTOM_MOVES_ADD_SELECTOR)) {
			ev.preventDefault();
			openSendMove();
			return;
		}
		const button = target.closest("[data-custom-move-act]");
		if (!button) return;
		ev.preventDefault();
		const item = globalThis.game?.items?.get(button.closest(CUSTOM_MOVE_FOLD_SELECTOR)?.dataset.moveId);
		if (!item) return;
		const act = button.dataset.customMoveAct;
		if (act === "send") openSendMove(item);
		else if (act === "edit") editMove(item);
		else if (act === "delete") deleteMove(item);
	});
}

/**
 * Call `onChange` whenever a move the view lists is written, changed or deleted. An edit can make a move
 * sendable or stop it being so, so the ids listed are kept: a repaint is the whole toolkit's, and saving a
 * homebrew playbook writes world moves by the dozen that this view never shows. Returns the function that
 * stops watching.
 */
export function watchSendableMoves(onChange) {
	const listed = new Set(sendableMoves().map(item => item.id));
	const onWritten = (item) => {
		const sendable = isSendableMove(item);
		if (!sendable && !listed.has(item?.id)) return;
		if (sendable) listed.add(item.id);
		else listed.delete(item.id);
		onChange();
	};
	const onDeleted = (item) => { if (listed.delete(item?.id)) onChange(); };
	const hooks = [
		["createItem", Hooks.on("createItem", onWritten)],
		["updateItem", Hooks.on("updateItem", onWritten)],
		["deleteItem", Hooks.on("deleteItem", onDeleted)],
	];
	return () => { for (const [event, id] of hooks) Hooks.off(event, id); };
}
