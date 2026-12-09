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
import { gatherSheets, hasArcanaArt, hasMonsterArt, renderPrintDocument } from "./print-document.js";
import { fitDocument } from "./print-fit-dom.js";
import { afterPaint, printFinished, printFrame } from "./print-job.js";
import { anchoredScroll } from "../utils/wheel-zoom-scroll.js";

// A literal, not built from SYSTEM_ID: the bundle's template check looks for this path as written.
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/print-window.hbs";

/**
 * The setting behind each of the window's selects, in the order drawn, and the values it may hold
 * (the first its default, print-options.js). Each value's label is the one its setting registers.
 */
const OPTIONS = Object.freeze({
	paper:        { setting: "printPaper",        values: PRINT_PAPERS },
	writtenStyle: { setting: "printWrittenStyle", values: PRINT_WRITTEN_STYLES },
});

/** Whether a GM asked for monsters' pictures (GM_ONLY_KEYS: a player prints without them). */
function monsterArtOn() {
	// Not registered here: the registered default, on.
	return !!globalThis.game?.user?.isGM && getBooleanSetting("printMonsterArt", true);
}

/** Whether the reader asked for a major arcanum's art on its card (anyone's setting). */
function arcanaArtOn() {
	return getBooleanSetting("printArcanaArt", true);
}

/** A print option's stored value, or its default where the setting holds something else. */
function storedOption(key) {
	const { setting, values } = OPTIONS[key];
	return getChoiceSetting(setting, values);
}

/** The status line once the print window is done with (PrintWindow#_print says why it is an "if"). */
export const SAVED_PDF_NOTE = "Sent. If you saved a PDF, your computer is still writing it: it shows as 0 KB and won't open for a few seconds more, longer with many pages.";

let windowsOpened = 0;

/**
 * The preview's zoom steps, as scales of the page's own size (1 is the paper's size at 96 CSS px to
 * the inch). Zooming in or out goes to the next step past the scale shown, so from "fit width",
 * which lands anywhere, the first press goes to a round number.
 */
export const ZOOM_STEPS = Object.freeze([0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]);

/** The step past `scale` in the direction `dir` (+1 in, -1 out), or `scale` itself at either end. */
export function nextZoom(scale, dir) {
	// A hair of slack, so 0.6667 shown as 67% counts as being on the 0.67 step.
	const past = dir > 0 ? ZOOM_STEPS.find(step => step > scale + 0.005) : ZOOM_STEPS.findLast(step => step < scale - 0.005);
	return past ?? scale;
}

export class PrintWindow extends StonetopDialog {
	/**
	 * @param {Array<Actor|Item>} documents  the sheets to print, already checked by canPrint
	 */
	constructor(documents, options = {}) {
		// An id of its own each time: AppV1 finds a window's frame by id, and two print windows
		// sharing one would paint over each other.
		super({ ...options, id: `stonetop-print-window-${++windowsOpened}` });
		this._documents = [...(documents ?? [])];
		// Counts refreshes, so a slow build that finishes after a newer one started is dropped.
		this._refreshes = 0;
		// Lets go of a refresh still waiting for the frame to load (_loadFrame).
		this._stopWaiting = null;
		// The print under way (_print), so a second press while the browser is busy does nothing.
		this._printing = null;
		this._resizeObserver = null;
		// The gathered sheets, as a promise: no option changes what is gathered, so a new paper,
		// written style or monster picture renders the same sheets again rather than snapshotting
		// every actor anew. Gathered when first asked for, so the pages show the sheets as they stood then.
		this._sheets = null;
		// The page's unscaled width, measured once a refresh has laid it out (_scalePreview).
		this._pageWidth = 0;
		// The reader's zoom, a scale of the page's size; null sizes the pages to the pane's width.
		// Kept across refreshes, so a new paper or written style keeps the reader's place in the pages.
		this._zoom = null;
		// The scale last drawn, so a zoom step starts from what the reader sees.
		this._scale = 1;
	}

	/** The sheets, gathered once; a gather that failed is tried again next time. */
	_gathered() {
		if (!this._sheets) {
			const gathering = gatherSheets(this._documents);
			gathering.catch(() => { if (this._sheets === gathering) this._sheets = null; });
			this._sheets = gathering;
		}
		return this._sheets;
	}

	static get defaultOptions() {
		// As large as shows a landscape page at the paper's size beside the options (an 11in page
		// is 1056px), on a screen with room for it; otherwise most of the screen. Read at each open.
		const screen = globalThis.window ?? { innerWidth: 1360, innerHeight: 940 };
		return foundry.utils.mergeObject(super.defaultOptions, {
			classes: ["stonetop", "stonetop-print-dialog"],
			template: TEMPLATE,
			width: Math.round(Math.min(1360, screen.innerWidth * 0.92)),
			height: Math.round(Math.min(940, screen.innerHeight * 0.92)),
			resizable: true,
		});
	}

	get title() {
		const names = this._documents.map(d => d.name).filter(Boolean);
		return names.length === 1 ? `Print: ${names[0]}` : `Print ${names.length} sheets`;
	}

	getData() {
		const options = Object.entries(OPTIONS).map(([key, { setting, values }]) => {
			const stored = storedOption(key);
			return {
				key,
				label: localize(`stonetop.settings.${setting}.name`),
				choices: values.map(value => ({ value, label: localize(printOptionLabel(setting, value)), selected: value === stored })),
			};
		});
		const isGM = !!globalThis.game?.user?.isGM;
		return {
			names: this._documents.map(d => d.name).filter(Boolean).join(", "),
			options,
			// Offered only when a monster being printed has a picture to print.
			monsterArt: isGM && this._documents.some(hasMonsterArt) ? {
				label: localize("stonetop.settings.printMonsterArt.name"),
				hint: localize("stonetop.settings.printMonsterArt.hint"),
				checked: monsterArtOn(),
			} : null,
			// Foundry's desktop app (Electron, which names itself in the user agent) prints through
			// the system's own dialog, which opens on the printer's orientation whatever @page asks
			// for, and a page has no way to set it: the window warns, loudly, beside the button.
			desktopApp: /\bElectron\//.test(globalThis.navigator?.userAgent ?? ""),
			// Always drawn, hidden until _refresh knows whether a card being printed has art.
			arcanaArt: {
				label: localize("stonetop.settings.printArcanaArt.name"),
				hint: localize("stonetop.settings.printArcanaArt.hint"),
				checked: arcanaArtOn(),
			},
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
			if (ev.target.closest("[data-print-arcana-art]")) return void store("printArcanaArt", !!ev.target.checked);
			const control = ev.target.closest("[data-print-option]");
			const option = OPTIONS[control?.dataset.printOption];
			if (!option || !option.values.includes(control.value)) return;
			store(option.setting, control.value);
		});

		root.querySelector(".stonetop-print-dialog-go")?.addEventListener("click", ev => {
			ev.preventDefault();
			this._print(root);
		});

		root.querySelector(".stonetop-print-dialog-zoom")?.addEventListener("click", ev => {
			const button = ev.target.closest("[data-print-zoom]");
			if (!button) return;
			ev.preventDefault();
			const which = button.dataset.printZoom;
			this._setZoom(root, which === "fit" ? null : nextZoom(this._scale, which === "in" ? 1 : -1));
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
			const sheets = await this._gathered();
			if (turn !== this._refreshes) return;
			const arcanaRow = root.querySelector("[data-print-arcana-art-row]");
			if (arcanaRow) arcanaRow.hidden = !hasArcanaArt(sheets);
			const html = await renderPrintDocument(sheets, {
				paper: storedOption("paper"),
				writtenStyle: storedOption("writtenStyle"),
				monsterArt: monsterArtOn(),
				arcanaArt: arcanaArtOn(),
			});
			if (turn !== this._refreshes) return;
			await this._loadFrame(frame, html);
			if (turn !== this._refreshes || !frame.contentDocument) return;
			const { pages, overfull } = await fitDocument(frame.contentDocument);
			if (turn !== this._refreshes) return;
			// Measured here, unscaled and freshly laid out: the width follows the paper alone, so a
			// resize only has to read the pane's.
			this._pageWidth = frame.contentDocument.querySelector(".stonetop-print-page")?.offsetWidth ?? 0;
			// The body's height too, which a transform leaves as it is (_scalePreview).
			frame.contentDocument.body?.style.setProperty("--stonetop-print-doc-height", `${frame.contentDocument.body.offsetHeight}px`);
			this._scalePreview(root);
			this._listenForWheelZoom(root, frame.contentDocument);
			const count = pages === 1 ? "1 page" : `${pages} pages`;
			const notes = [];
			// A card has no page to run on to, so one too full is cut short on paper: say which way to look.
			if (overfull) notes.push(overfull === 1 ? "1 card side is too full and is cut short" : `${overfull} card sides are too full and are cut short`);
			say(notes.length ? `${count} (${notes.join("; ")})` : count);
			if (go) go.disabled = false;
		} catch (err) {
			console.error("Stonetop | could not lay out the pages to print", err);
			if (turn === this._refreshes) say("The pages could not be laid out. The console has the details.");
		}
	}

	/**
	 * Send the pages to the printer, showing that it is working until the browser is done with them.
	 *
	 * After the reader confirms the print window, the browser lays out every page again for the printer
	 * before a save window or the printer takes them. With many pages that takes several seconds,
	 * and nothing on screen moves. The button keeps its fill and turns into a spinner, as
	 * `.is-busy` (STYLEGUIDE.md, States), and the status line says why. Both are painted
	 * before print() is called (afterPaint) and are taken back at `afterprint`.
	 *
	 * `afterprint` only means the print window is done with. A saved PDF is still being written by
	 * another process (Chrome's, or the system's PDF printer in the desktop app): the file sits at
	 * 0 KB and won't open for some seconds more, and no page is told when it is finished, or even
	 * whether the reader saved, printed or cancelled. So the status line says so, as an "if", and
	 * keeps saying it until the next refresh. Guarded by tests/print/print-window.test.js.
	 */
	async _print(root) {
		const go = root.querySelector(".stonetop-print-dialog-go");
		if (this._printing || go?.getAttribute("aria-disabled") === "true") return;
		const frame = root.querySelector(".stonetop-print-dialog-frame");
		const view = frame?.contentWindow;
		if (!view || typeof view.print !== "function") return void ui.notifications?.warn("The pages are not ready to print yet.");

		const status = root.querySelector(".stonetop-print-dialog-status");
		const icon = go?.querySelector("i");
		const label = go?.querySelector("span");
		const was = { status: status?.textContent ?? "", label: label?.textContent ?? "", icon: icon?.className ?? "" };
		const turn = this._refreshes;
		let sent = false;
		const busy = on => {
			go?.classList.toggle("is-busy", on);
			go?.setAttribute("aria-disabled", String(on));
			go?.toggleAttribute("aria-busy", on);
			if (icon) icon.className = on ? "fas fa-spinner fa-spin" : was.icon;
			if (label) label.textContent = on ? "Preparing pages…" : was.label;
			// A refresh that started meanwhile has written its own status line.
			if (status && turn === this._refreshes) status.textContent = on ? "Getting every page ready for your printer. With many pages this takes several seconds." : sent ? SAVED_PDF_NOTE : was.status;
		};

		const finished = printFinished(view);
		this._printing = finished;
		busy(true);
		try {
			await afterPaint();
			if (this._printing !== finished) return;
			if (!printFrame(frame)) {
				ui.notifications?.warn("The pages are not ready to print yet.");
				return;
			}
			await finished.done;
			sent = true;
		} catch (err) {
			console.error("Stonetop | could not open the print window", err);
			ui.notifications?.error("The print window could not be opened.");
		} finally {
			finished.stop();
			if (this._printing === finished) this._printing = null;
			busy(false);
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
	 * Scale the pages: to the reader's zoom, or with none to the preview pane's width. Set as a
	 * custom property on the frame's body, which the print stylesheet reads under `@media screen`
	 * alone, so the scale never reaches paper. The body, not the root: the property is registered as
	 * not inherited, so it restyles the body alone, and the stylesheet's transform repaints the pages
	 * without laying them out again (styles/stonetop-print.css, "The preview").
	 */
	_scalePreview(root) {
		const frame = root.querySelector(".stonetop-print-dialog-frame");
		const doc = frame?.contentDocument;
		const body = doc?.body;
		// The frame's own viewport, inside its scroll bar: the body is the page plus a 12px desk each side.
		const room = doc?.documentElement?.clientWidth ?? 0;
		if (!body || !(this._pageWidth > 0) || room <= 0) return;
		const fit = Math.min(1.5, room / (this._pageWidth + 24));
		this._scale = this._zoom ?? fit;
		body.style.setProperty("--stonetop-print-zoom", String(this._scale));
		this._showZoom(root);
	}

	/** The zoom bar as the scale stands: its percentage, Fit width pressed or not, a step at either end off. */
	_showZoom(root) {
		const level = root.querySelector("[data-print-zoom-level]");
		if (level) level.textContent = `${Math.round(this._scale * 100)}%`;
		root.querySelector('[data-print-zoom="fit"]')?.setAttribute("aria-pressed", String(this._zoom === null));
		const zoomOut = root.querySelector('[data-print-zoom="out"]');
		if (zoomOut) zoomOut.disabled = nextZoom(this._scale, -1) === this._scale;
		const zoomIn = root.querySelector('[data-print-zoom="in"]');
		if (zoomIn) zoomIn.disabled = nextZoom(this._scale, 1) === this._scale;
	}

	/**
	 * Zoom the preview to `zoom` (null: fit the width), keeping the point at the middle of the pane
	 * where it was, as a PDF viewer does, rather than letting the pages slide out from under the reader.
	 */
	_setZoom(root, zoom) {
		const view = root.querySelector(".stonetop-print-dialog-frame")?.contentWindow;
		const html = view?.document?.documentElement;
		const was = this._scale;
		// Read before scaling: a page shorter than the pane after it clamps the scroll.
		const scroll = view && { x: view.scrollX, y: view.scrollY };
		this._zoom = zoom;
		this._scalePreview(root);
		const now = this._scale;
		if (!html || now === was) return;
		// The body's left margin centres the pages while they are narrower than the pane (the
		// stylesheet's), and is none once they are wider: the pages' left edge moves with the scale.
		const inset = scale => Math.max(0, (html.clientWidth - (this._pageWidth + 24) * scale) / 2);
		view.scrollTo(
			anchoredScroll({ scroll: scroll.x, pointer: html.clientWidth / 2, originBefore: inset(was), originAfter: inset(now), from: was, to: now }),
			anchoredScroll({ scroll: scroll.y, pointer: html.clientHeight / 2, from: was, to: now }),
		);
	}

	/**
	 * Ctrl (or Cmd) and the wheel over the pages zoom them. The pages are a document of their own, so
	 * the wheel never reaches this window: each refresh writes a new one, and it is listened to anew.
	 * Without the listener the browser would zoom the whole game page. A touchpad's pinch sends a
	 * stream of small wheel events, so one step is taken per 120ms, not one per event.
	 */
	_listenForWheelZoom(root, doc) {
		let last = 0;
		doc?.addEventListener("wheel", ev => {
			if (!(ev.ctrlKey || ev.metaKey) || !ev.deltaY) return;
			ev.preventDefault();
			if (ev.timeStamp - last < 120) return;
			last = ev.timeStamp;
			this._setZoom(root, nextZoom(this._scale, ev.deltaY < 0 ? 1 : -1));
		}, { passive: false });
	}

	async close(options = {}) {
		this._refreshes++;
		this._stopWaiting?.();
		this._printing?.stop();
		this._printing = null;
		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		return super.close(options);
	}
}
