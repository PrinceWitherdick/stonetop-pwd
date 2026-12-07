// Quick Insert's search key in a plain text field of ours.
//
// Quick Insert (module "quick-insert") puts a link at the cursor when its key is pressed in
// Foundry's rich-text editor. In a plain <textarea> or <input> it does that only in the few core
// fields it knows by name (chat, macro command, roll-table results); in any other its key opens the
// search in BROWSE mode, and the pick opens a sheet instead of linking. Its public
// `QuickInsert.handleKeybind(event, context)` is the hook it offers a custom editor: the context we
// hand it decides what a pick does. Each field's `onPick` is the same callback its drop zone runs,
// so a searched link and a dropped link come out the same (tests/utils/quick-insert.test.js).

const MODULE_ID = "quick-insert";
const OPEN_ACTION = "toggleOpen";

// Quick Insert's ContextMode.Insert, which is not on `globalThis`. In any other mode a pick shows
// the document's sheet and `onSubmit` is never called.
const INSERT_MODE = 1;

/** Quick Insert's API when the module is on and offers the hook, else null. */
export function quickInsertApi() {
	if (!game.modules?.get(MODULE_ID)?.active) return null;
	const api = globalThis.QuickInsert;
	return typeof api?.handleKeybind === "function" ? api : null;
}

/**
 * The key that opens Quick Insert, as a reader would type it ("Ctrl + Space"), or "" when the
 * module is off or the reader has unbound it. A hint that names the key is only true while both hold.
 */
export function quickInsertKeyLabel() {
	if (!quickInsertApi()) return "";
	let binding = null;
	try { binding = game.keybindings?.get?.(MODULE_ID, OPEN_ACTION)?.[0] ?? null; } catch (_) { binding = null; }
	if (!binding?.key) return "";
	// Core's own wording when this Foundry has it (it says Cmd on a Mac); ours otherwise.
	const humanize = globalThis.foundry?.applications?.sidebar?.apps?.ControlsConfig?.humanizeBinding;
	if (typeof humanize === "function") {
		try {
			const label = humanize(binding);
			if (label) return label;
		} catch (_) { /* fall through to our own wording */ }
	}
	const MODIFIERS = { Control: "Ctrl", Shift: "Shift", Alt: "Alt", Meta: "Meta" };
	const key = String(binding.key).replace(/^(Key|Digit)/, "");
	return [...(binding.modifiers ?? []).map(m => MODIFIERS[m] ?? m), key].join(" + ");
}

/**
 * Let Quick Insert's key open its search on `field`, with the pick handed to `onPick` as the
 * `{ type, uuid }` a document drop carries.
 *
 * The listener is on the field itself, so it runs before Quick Insert's own on `document`, and
 * when it opens the search Quick Insert stops the event there. Any other key goes on through
 * untouched. Does nothing, and answers false, while Quick Insert is off.
 *
 * @param {HTMLInputElement|HTMLTextAreaElement} field
 * @param {(data: {type: string, uuid: string}) => unknown} onPick
 * @param {object} [options]
 * @param {boolean}  [options.allowMultiple=true]  Shift-picking several, each landing in turn
 * @param {string[]} [options.restrictTypes]       document types to search, e.g. ["Actor", "Scene"]
 * @param {(field) => string} [options.startText]  what the search opens on; the selection by default
 */
export function wireQuickInsert(field, onPick, { allowMultiple = true, restrictTypes, startText } = {}) {
	if (!field || typeof onPick !== "function" || !quickInsertApi()) return false;
	field.addEventListener("keydown", ev => {
		const api = quickInsertApi();
		if (!api) return;
		// A context per key press is cheap: the two getters that measure or read the field run only
		// when the key IS Quick Insert's and its window draws.
		api.handleKeybind(ev, quickInsertContext(field, onPick, { allowMultiple, restrictTypes, startText }));
	});
	return true;
}

/** The context object Quick Insert reads. Exported for the test. */
export function quickInsertContext(field, onPick, { allowMultiple = true, restrictTypes, startText } = {}) {
	return {
		mode: INSERT_MODE,
		allowMultiple,
		restrictTypes: restrictTypes?.length ? [...restrictTypes] : undefined,
		classes: [],
		filter: undefined,
		// Quick Insert's own positioning for its chat-box context: the search sits over the field's
		// top edge, as wide as the field.
		get spawnCSS() {
			const rect = field.getBoundingClientRect();
			const body = document.body.getBoundingClientRect();
			return { left: rect.left + 5, bottom: body.height - (rect.top - body.top) - 30, width: Math.max(rect.width - 10, 0) };
		},
		get startText() {
			if (startText) return startText(field) ?? "";
			const { selectionStart: from, selectionEnd: to, value } = field;
			return Number.isInteger(from) && Number.isInteger(to) && to > from ? value.slice(from, to) : "";
		},
		// A pick that is not a document (Quick Insert's command modes answer text) has nothing to link.
		onSubmit(item) {
			if (!item || typeof item !== "object" || !item.uuid) return;
			return onPick({ type: item.documentType, uuid: item.uuid });
		},
		onClose() {
			field.focus?.();
		},
	};
}
