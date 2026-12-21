// CROP A PICTURE OF THE MAP BEFORE IT IS SAVED (RelationshipMapWindow `_savePicture`).
//
// The PNG the board was drawn into is shown in a dialog with a box over it. The box opens round the
// whole picture, so Save straight away is the picture as it always was. Its edges and corners drag to
// crop, and the box itself drags to move the crop. Each of the nine is also a stop for Tab, moved by
// the arrow keys (Shift for bigger steps), so the crop needs no pointer.
//
// THE GEOMETRY IS PURE (`moveCrop`, `cropOfPicture`, `cropFit`): worked in the dialog's own pixels, and
// turned into the picture's whole pixels only on Save. The cut itself is utils/board-picture.js
// `cropPictureBlob` (which also says whether a crop is the whole picture, `isWholePicture`).
//
// ⚠ EVERY DRAG IS CAPTURED ON THE ELEMENT PRESSED, never listened for on a document. The dialog opens
// in whichever browser window the reader is working in (`hereRenderOptions`), a map popped out into a
// window of its own included, and a listener on the main window's document hears no pointer there
// (utils/detached-window.js says why).

import { format, localize } from "../utils/i18n.js";
import { escHtml } from "../utils/strings.js";
import { hereRenderOptions, readerWindow } from "../utils/detached-window.js";
import { themedDialogClasses } from "../utils/window-theme.js";
import { drawnScale } from "../utils/drawn-scale.js";

/** The box's handles, clockwise from the top edge: which edges each one moves. */
export const CROP_HANDLES = Object.freeze(["n", "ne", "e", "se", "s", "sw", "w", "nw"]);

/** The smallest the box is let shrink to, in the dialog's pixels: still a thing to grab. */
export const CROP_MIN = 24;

/** How far an arrow key moves the box or a handle, in the dialog's pixels; with Shift, the larger. */
const CROP_STEP = 1;
const CROP_STEP_LARGE = 10;

/** The most room the picture is given in the dialog, before the reader's screen takes some away. */
const VIEW_WIDTH_MAX = 760;
const VIEW_HEIGHT_MAX = 520;
/** What the dialog's frame, words and footer take round the picture, across and down. */
const FRAME_WIDTH = 36;
const FRAME_HEIGHT = 260;
/** The narrowest the dialog is, so its footer's two presses and the line over the picture fit. */
const DIALOG_WIDTH_MIN = 380;

/**
 * The dialog's pixels to a picture pixel: the picture shrunk to fit the room, never grown.
 * @returns {number}
 */
export function cropFit(width, height, room = {}) {
	const w = Math.max(1, Number(width) || 1);
	const h = Math.max(1, Number(height) || 1);
	const roomW = Math.max(120, Math.min(VIEW_WIDTH_MAX, (room.width ?? VIEW_WIDTH_MAX + FRAME_WIDTH) - FRAME_WIDTH));
	const roomH = Math.max(120, Math.min(VIEW_HEIGHT_MAX, (room.height ?? VIEW_HEIGHT_MAX + FRAME_HEIGHT) - FRAME_HEIGHT));
	return Math.min(1, roomW / w, roomH / h);
}

/**
 * The box after one of its handles, or the box itself (`"move"`), has gone `dx` across and `dy` down,
 * kept inside the picture and no smaller than `min` on a side (or the picture, where that is smaller).
 *
 * @param {{left: number, top: number, width: number, height: number}} box  in the dialog's pixels.
 * @param {string} handle  one of `CROP_HANDLES`, or `"move"`.
 * @param {{width: number, height: number}} bounds  the picture as shown.
 */
export function moveCrop(box, handle, dx, dy, bounds, min = CROP_MIN) {
	const W = bounds.width;
	const H = bounds.height;
	const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
	if (handle === "move") {
		return {
			left: clamp(box.left + dx, 0, W - box.width),
			top: clamp(box.top + dy, 0, H - box.height),
			width: box.width,
			height: box.height,
		};
	}
	const minW = Math.min(min, W);
	const minH = Math.min(min, H);
	let left = box.left;
	let top = box.top;
	let right = box.left + box.width;
	let bottom = box.top + box.height;
	if (handle.includes("w")) left = clamp(left + dx, 0, right - minW);
	if (handle.includes("e")) right = clamp(right + dx, left + minW, W);
	if (handle.includes("n")) top = clamp(top + dy, 0, bottom - minH);
	if (handle.includes("s")) bottom = clamp(bottom + dy, top + minH, H);
	return { left, top, width: right - left, height: bottom - top };
}

/**
 * The box, in the dialog's pixels, as the picture's own whole pixels: `{x, y, width, height}`.
 *
 * ⚠ AN EDGE WITHIN A PICTURE PIXEL OF THE PICTURE'S OWN IS THE PICTURE'S. The dialog shows the
 * picture shrunk, so the box's edges land between picture pixels, and an edge left where it opened
 * must still be the edge, or a picture saved without a crop loses a row to the rounding.
 *
 * ⚠ THE SIZE IS ROUNDED ONCE, NOT GOT FROM TWO ROUNDED EDGES: rounded apart, the edges of a box only
 * dragged, not resized, round differently from place to place and its size flickers by a pixel.
 */
export function cropOfPicture(box, scale, picture) {
	const s = scale > 0 ? scale : 1;
	const span = (start, size, end) => {
		const from = start / s;
		const to = (start + size) / s;
		const at = Math.min(from <= 1 ? 0 : Math.round(from), end - 1);
		const length = to >= end - 1 ? end - at : Math.round(size / s);
		return [at, Math.min(Math.max(1, length), end - at)];
	};
	const [x, width] = span(box.left, box.width, picture.width);
	const [y, height] = span(box.top, box.height, picture.height);
	return { x, y, width, height };
}

/**
 * Show the picture and ask where to crop it.
 *
 * @param {object} p
 * @param {Blob} p.blob  the PNG.
 * @param {number} p.width  its width in pixels.
 * @param {number} p.height  its height.
 * @param {(dialog: object) => void} [p.onOpen]  told the dialog once it is on screen.
 * @returns {Promise<{x: number, y: number, width: number, height: number, image: HTMLImageElement|null}|null>}
 *   the crop in the picture's pixels, or null for nothing to be saved (Cancel, or the dialog closed).
 *   `image` is the picture loaded while the dialog was up, for the crop to be cut from
 *   (board-picture.js `cropPictureBlob`) rather than the PNG loaded and decoded a second time. It is
 *   `content`'s own image, which core never puts on screen (it copies the markup), so it is the MAIN
 *   window's, wherever the dialog opened.
 */
export async function askPictureCrop({ blob, width, height, onOpen = null }) {
	const picture = { width, height };
	const win = readerWindow() ?? globalThis.window;
	const scale = cropFit(width, height, { width: win?.innerWidth, height: win?.innerHeight });
	const shown = { width: width * scale, height: height * scale };
	let box = { left: 0, top: 0, width: shown.width, height: shown.height };

	// From this window's `URL`, which a popped-out window's page can read from too (one origin).
	const address = globalThis.URL.createObjectURL(blob);
	const handles = CROP_HANDLES.map(handle => `<span class="stonetop-relmap-crop-handle stonetop-relmap-crop-handle--${handle}"`
		+ ` data-handle="${handle}" tabindex="0" role="button"`
		+ ` aria-label="${escHtml(localize(`stonetop.relmap.window.pictureCropHandle.${handle}`))}"></span>`).join("");
	// ⚠ HANDED OVER AS A BARE `<div>`, NEVER AS A STRING. Core runs string content through `cleanHTML`
	// (v14 `DialogV2#_initializeApplicationOptions`), which keeps an image's address only in the schemes
	// it trusts: `blob:` is not one, so the picture's `src` was stripped and the crop showed an empty
	// box. An element is taken as it is (dialogs/content-picker.js `contentElement` says how it must look).
	const content = globalThis.document.createElement("div");
	content.innerHTML = `
		<div class="stonetop-relmap-crop">
			<p class="stonetop-relmap-crop-hint">${escHtml(localize("stonetop.relmap.window.pictureCropHint"))}</p>
			<div class="stonetop-relmap-crop-stage" style="width:${shown.width}px;height:${shown.height}px">
				<img class="stonetop-relmap-crop-img" src="${escHtml(address)}" alt="" draggable="false"
				     width="${shown.width}" height="${shown.height}">
				<div class="stonetop-relmap-crop-box" data-handle="move" tabindex="0" role="button"
				     aria-label="${escHtml(localize("stonetop.relmap.window.pictureCropBox"))}">${handles}</div>
			</div>
			<div class="stonetop-relmap-crop-bar">
				<span class="stonetop-relmap-crop-size" aria-live="polite"></span>
				<button type="button" class="stonetop-relmap-crop-whole">${escHtml(localize("stonetop.relmap.window.pictureCropWhole"))}</button>
			</div>
		</div>`;

	try {
		const answer = await foundry.applications.api.DialogV2.wait({
			// This system's chrome, a dismissed window meaning "no" rather than throwing, and the browser
			// window the reader is working in, so a map popped out onto a second screen crops there.
			classes: themedDialogClasses("stonetop-relmap-picture-crop-dialog"),
			window: { title: localize("stonetop.relmap.window.pictureCropTitle"), icon: "fas fa-crop-simple" },
			rejectClose: false,
			renderOptions: hereRenderOptions(),
			position: { width: Math.max(DIALOG_WIDTH_MIN, Math.ceil(shown.width) + FRAME_WIDTH) },
			content,
			render: (_event, dialog) => {
				const root = dialog?.element ?? dialog;
				const stage = root?.querySelector?.(".stonetop-relmap-crop-stage");
				if (stage) wireCrop(stage, root, { get: () => box, set: next => { box = next; }, shown, scale, picture });
				onOpen?.(dialog);
			},
			buttons: [
				{
					action: "save", label: localize("stonetop.relmap.window.pictureCropSave"), icon: "fas fa-floppy-disk",
					default: true,
					callback: () => cropOfPicture(box, scale, picture),
				},
				{ action: "cancel", label: localize("stonetop.relmap.window.pictureCropCancel") },
			],
		});
		if (!answer || typeof answer !== "object") return null;
		return { ...answer, image: content.querySelector?.(".stonetop-relmap-crop-img") ?? null };
	}
	finally {
		globalThis.URL.revokeObjectURL(address);
	}
}

/**
 * Make the box on `stage` work: dragged by its handles and its middle, moved by the arrow keys, put
 * back round the whole picture by the button under it, and its size in picture pixels said beside it.
 */
function wireCrop(stage, root, { get, set, shown, scale, picture }) {
	const boxEl = stage.querySelector(".stonetop-relmap-crop-box");
	const sizeEl = root.querySelector(".stonetop-relmap-crop-size");
	const paint = () => {
		const box = get();
		Object.assign(boxEl.style, {
			left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
		});
		const crop = cropOfPicture(box, scale, picture);
		if (sizeEl) sizeEl.textContent = format("stonetop.relmap.window.pictureCropSize", { width: crop.width, height: crop.height });
	};
	paint();

	root.querySelector(".stonetop-relmap-crop-whole")?.addEventListener("click", () => {
		set({ left: 0, top: 0, width: shown.width, height: shown.height });
		paint();
	});

	let drag = null;
	const end = () => { drag = null; stage.classList.remove("is-cropping"); };
	stage.addEventListener("pointerdown", event => {
		const handle = event.target?.closest?.("[data-handle]")?.dataset.handle;
		if (!handle || event.button !== 0) return;
		event.preventDefault();
		event.stopPropagation();
		// ⚠ IN THE DIALOG'S PIXELS, NOT THE SCREEN'S: a window can be scaled as a whole, and a pointer's
		// travel is measured after that.
		const zoom = drawnScale(stage);
		drag = { handle, x: event.clientX, y: event.clientY, from: get(), zoom, id: event.pointerId };
		stage.setPointerCapture?.(event.pointerId);
		stage.classList.add("is-cropping");
		event.target.closest("[data-handle]")?.focus?.({ preventScroll: true });
	});
	stage.addEventListener("pointermove", event => {
		if (!drag || event.pointerId !== drag.id) return;
		set(moveCrop(drag.from, drag.handle, (event.clientX - drag.x) / drag.zoom, (event.clientY - drag.y) / drag.zoom, shown));
		paint();
	});
	stage.addEventListener("pointerup", end);
	stage.addEventListener("pointercancel", end);
	stage.addEventListener("lostpointercapture", end);

	stage.addEventListener("keydown", event => {
		const handle = event.target?.closest?.("[data-handle]")?.dataset.handle;
		const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
		if (!handle || !arrow) return;
		event.preventDefault();
		event.stopPropagation();
		const step = event.shiftKey ? CROP_STEP_LARGE : CROP_STEP;
		set(moveCrop(get(), handle, arrow[0] * step, arrow[1] * step, shown));
		paint();
	});
}
