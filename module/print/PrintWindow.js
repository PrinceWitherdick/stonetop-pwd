// The PRINT window: a preview of the pages, what a reader may want to change about them (their
// paper, the style of what the character wrote), and the button that sends
// them to the printer.
//
// The pages are a document of their own inside a frame (print-document.js), laid out by
// styles/stonetop-print.css and fitted by print-fit-dom.js. This window is only its mount.
//
// IT NEVER RE-RENDERS. A render would replace the frame, and with it a document that took a
// snapshot per sheet and a layout pass per page to build. Changing an option rewrites the frame's
// `srcdoc` in place instead (`_refresh`), as BookReaderWindow keeps its own frame for the same
// reason.

import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { getBooleanSetting, getChoiceSetting } from "../settings.js";
import { localize } from "../utils/i18n.js";
import { setPreference } from "../utils/sheet-preferences.js";
import { PRINT_PAPERS, PRINT_WRITTEN_STYLES, printOptionLabel } from "./print-options.js";
import { gatherSheets, hasMonsterArt, renderPrintDocument } from "./print-document.js";
import { fitDocument } from "./print-fit-dom.js";
import { printFrame } from "./print-job.js";

// A literal, not built from SYSTEM_ID: the bundle's template check looks for this path as written.
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/print-window.hbs";

/**
 * The setting behind each of the window's selects, in the order drawn, and the values it may hold
 * (the first its default, print-options.js). Each value's label is the one its setting registers;
 * `hint` draws the setting's hint under it.
 */
const OPTIONS = Object.freeze({
	paper:        { setting: "printPaper",        values: PRINT_PAPERS },
	// Its hint drawn under it: it says what "written" covers.
	writtenStyle: { setting: "printWrittenStyle", values: PRINT_WRITTEN_STYLES, hint: true },
});

/** Whether a GM asked for monsters' pictures (GM_ONLY_KEYS: a player prints without them). */
function monsterArtOn() {
	// Not registered here: the registered default, on.
	return !!globalThis.game?.user?.isGM && getBooleanSetting("printMonsterArt", true);
}

/** A print option's stored value, or its default where the setting holds something else. */
function storedOption(key) {
	const { setting, values } = OPTIONS[key];
	return getChoiceSetting(setting, values);
}

let windowsOpened = 0;

export class PrintWindow extends StonetopDialog {
	/**
	 * @param {Actor[]} actors  the sheets to print, already checked by canPrintActor
	 */
	constructor(actors, options = {}) {
		// An id of its own each time: AppV1 finds a window's frame by id, and two print windows
		// sharing one would paint over each other.
		super({ ...options, id: `stonetop-print-window-${++windowsOpened}` });
		this._actors = [...(actors ?? [])];
		// A GM's "Include GM-only details", for this window only and off each time it opens: a
		// printout is handed across the table, so the safe answer is the one nobody has to remember.
		this._gmDetails = false;
		// Counts refreshes, so a slow build that finishes after a newer one started is dropped.
		this._refreshes = 0;
		// Lets go of a refresh still waiting for the frame to load (_loadFrame).
		this._stopWaiting = null;
		this._resizeObserver = null;
		// The gathered sheets, a promise per `gmDetails`: only that option changes what is gathered,
		// so a new paper, written style or monster picture renders the same sheets again
		// rather than snapshotting every actor anew. Gathered when first asked for, so the pages show the sheets as they stood then.
		this._sheets = new Map();
		// The page's unscaled width, measured once a refresh has laid it out (_scalePreview).
		this._pageWidth = 0;
	}

	/** The sheets gathered for `gmDetails`, gathered once; a gather that failed is tried again next time. */
	_gathered(gmDetails) {
		if (!this._sheets.has(gmDetails)) {
			const gathering = gatherSheets(this._actors, { gmDetails });
			gathering.catch(() => this._sheets.delete(gmDetails));
			this._sheets.set(gmDetails, gathering);
		}
		return this._sheets.get(gmDetails);
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			classes: ["stonetop", "stonetop-print-dialog"],
			template: TEMPLATE,
			width: 980,
			height: 720,
			resizable: true,
		});
	}

	get title() {
		const names = this._actors.map(a => a.name).filter(Boolean);
		return names.length === 1 ? `Print: ${names[0]}` : `Print ${names.length} sheets`;
	}

	getData() {
		const options = Object.entries(OPTIONS).map(([key, { setting, values, hint }]) => {
			const stored = storedOption(key);
			return {
				key,
				label: localize(`stonetop.settings.${setting}.name`),
				hint: hint ? localize(`stonetop.settings.${setting}.hint`) : "",
				choices: values.map(value => ({ value, label: localize(printOptionLabel(setting, value)), selected: value === stored })),
			};
		});
		const isGM = !!globalThis.game?.user?.isGM;
		return {
			names: this._actors.map(a => a.name).filter(Boolean).join(", "),
			options,
			isGM,
			// Offered only when a monster being printed has a picture to print.
			monsterArt: isGM && this._actors.some(hasMonsterArt) ? {
				label: localize("stonetop.settings.printMonsterArt.name"),
				hint: localize("stonetop.settings.printMonsterArt.hint"),
				checked: monsterArtOn(),
			} : null,
		};
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html?.[0] ?? html;
		if (!root?.querySelector) return;

		root.querySelector(".stonetop-print-dialog-options")?.addEventListener("change", ev => {
			// Stored as the reader's own setting, so the next printout opens the same way and the
			// Preferences tab shows the same value, written as that tab writes it. The frame follows
			// once the write lands.
			const store = (setting, value) => setPreference(setting, value)
				.catch(err => console.error("Stonetop | could not save that print option", err))
				.finally(() => this._refresh(root));
			if (ev.target.closest("[data-print-monster-art]")) return void store("printMonsterArt", !!ev.target.checked);
			if (ev.target.closest("[data-print-gm-details]")) {
				this._gmDetails = !!globalThis.game?.user?.isGM && !!ev.target.checked;
				return void this._refresh(root);
			}
			const control = ev.target.closest("[data-print-option]");
			const option = OPTIONS[control?.dataset.printOption];
			if (!option || !option.values.includes(control.value)) return;
			store(option.setting, control.value);
		});

		root.querySelector(".stonetop-print-dialog-go")?.addEventListener("click", ev => {
			ev.preventDefault();
			if (!printFrame(root.querySelector(".stonetop-print-dialog-frame"))) {
				ui.notifications?.warn("The pages are not ready to print yet.");
			}
		});

		// The preview is scaled to the pane, so it follows the window being resized.
		const pane = root.querySelector(".stonetop-print-dialog-preview");
		if (pane && typeof ResizeObserver === "function") {
			this._resizeObserver = new ResizeObserver(() => this._scalePreview(root));
			this._resizeObserver.observe(pane);
		}

		this._refresh(root);
	}

	/** Build the pages for the options as they stand and put them in the frame. */
	async _refresh(root) {
		const frame = root.querySelector(".stonetop-print-dialog-frame");
		const status = root.querySelector(".stonetop-print-dialog-status");
		const go = root.querySelector(".stonetop-print-dialog-go");
		if (!frame) return;
		const turn = ++this._refreshes;
		this._stopWaiting?.();
		const say = text => { if (status) status.textContent = text; };
		if (go) go.disabled = true;
		say("Laying out the pages…");
		try {
			const sheets = await this._gathered(this._gmDetails);
			if (turn !== this._refreshes) return;
			const html = await renderPrintDocument(sheets, {
				paper: storedOption("paper"),
				writtenStyle: storedOption("writtenStyle"),
				monsterArt: monsterArtOn(),
			});
			if (turn !== this._refreshes) return;
			await this._loadFrame(frame, html);
			if (turn !== this._refreshes || !frame.contentDocument) return;
			const { pages, blanks } = await fitDocument(frame.contentDocument);
			if (turn !== this._refreshes) return;
			// Measured here, unscaled and freshly laid out: the width follows the paper alone, so a
			// resize only has to read the pane's.
			this._pageWidth = frame.contentDocument.querySelector(".stonetop-print-page")?.offsetWidth ?? 0;
			this._scalePreview(root);
			// A blank page in the preview looks like a fault unless it says why it is there.
			const count = pages === 1 ? "1 page" : `${pages} pages`;
			say(blanks ? `${count} (${blanks} left blank, so each one starts a new sheet when printed double-sided)` : count);
			if (go) go.disabled = false;
		} catch (err) {
			console.error("Stonetop | could not lay out the pages to print", err);
			if (turn === this._refreshes) say("The pages could not be laid out. The console has the details.");
		}
	}

	/**
	 * Put `html` in the frame and wait for it to load, or until a newer refresh starts or the window
	 * closes. A frame taken out of the page (the window closed, or re-rendered) never fires `load`, and
	 * the wait would hold the window and its gathered sheets for good. Guarded by tests/print/print-window.test.js.
	 */
	_loadFrame(frame, html) {
		this._stopWaiting?.();
		return new Promise(resolve => {
			const settle = () => {
				if (this._stopWaiting === settle) this._stopWaiting = null;
				resolve();
			};
			this._stopWaiting = settle;
			frame.addEventListener("load", settle, { once: true });
			frame.srcdoc = html;
		});
	}

	/**
	 * Scale the pages to the preview pane's width. Set as a custom property on the frame's root,
	 * which the print stylesheet reads under `@media screen` alone, so the scale never reaches paper.
	 */
	_scalePreview(root) {
		const frame = root.querySelector(".stonetop-print-dialog-frame");
		const doc = frame?.contentDocument;
		const room = (frame?.clientWidth ?? 0) - 24;
		if (!doc?.documentElement || !(this._pageWidth > 0) || room <= 0) return;
		doc.documentElement.style.setProperty("--stonetop-print-zoom", String(Math.min(1.5, room / this._pageWidth)));
	}

	async close(options = {}) {
		this._refreshes++;
		this._stopWaiting?.();
		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		return super.close(options);
	}
}
