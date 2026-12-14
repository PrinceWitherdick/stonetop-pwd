// A core V1 Dialog whose actions are buttons in its CONTENT rather than in its footer, with
// no default footer button. Core's keyboard handling assumes the opposite:
//
//   - Enter with focus anywhere in the dialog looks up `buttons[focused.dataset.button ||
//     default]`. A content button has no `data-button` and there is no default, so it
//     submits `undefined` and throws — after preventDefault, so the focused button is not
//     clicked either. Enter on a focused button is how a keyboard user presses it.
//   - Tab from outside the dialog focuses the first `.dialog-button` on the PAGE, which is
//     another window's, or throws when there is none.
//
//   - Enter in a rich-text editor (ProseMirror is a contenteditable; core exempts only a
//     `<textarea>`) presses the default button, so every Enter closed the window instead of
//     breaking the line (dialogs/prose-notes-dialog.js).
//
// All are handed back to the browser when they would land on no footer button of ours, or
// belong to the editor: Enter activates the focused control natively or breaks the line, and
// Tab moves focus as it would anywhere. Escape and every footer-button path stay core's.
// ONE subclass for every V1 Dialog that needs this, so a third such window gets the rules
// rather than a third copy of them.
//
// Built on first use, not at import: `Dialog` is Foundry's global, and the unit tests
// import the sheets that use this without it, or define it per test (so it is rebuilt
// when that global has changed since).

/** Whether an Enter with `active` focused belongs to a rich-text editor in `root`. PURE. */
export function enterBelongsToEditor(root, active) {
	if (!root?.contains?.(active)) return false;
	return !!(active.isContentEditable || active.closest?.("prose-mirror"));
}

let InlineActionsDialog = null;

export function createInlineActionsDialog(data, options) {
	if (InlineActionsDialog?.base !== Dialog) InlineActionsDialog = Object.assign(class extends Dialog {
		_onKeyDown(event) {
			const own = this.element?.[0];
			if (event.key === "Enter" && enterBelongsToEditor(own, document.activeElement)) return;
			if (event.key === "Enter" && own?.contains(document.activeElement)) {
				const key = document.activeElement.dataset?.button || this.data.default;
				if (!key || !this.data.buttons?.[key]) return;
			}
			if (event.key === "Tab" && own && !own.contains(document.activeElement)
				&& !own.querySelector(".dialog-button")) return;
			return super._onKeyDown(event);
		}
	}, { base: Dialog });
	return new InlineActionsDialog(data, options);
}
