/**
 * A PICTURE OF THE BOARD, saved as a PNG: what this reader sees, cropped to what is on it.
 *
 * WHY THE BOARD AND NOT A CANVAS OF OUR OWN. The board is HTML (the faces, the names, the labels, the
 * chips, the group names) over four SVG layers (the outlines, the strokes, the arrowheads, the
 * captions), and every one of them is placed and measured by the stylesheet and the window together.
 * Drawing it again by hand onto a canvas would be a second renderer, and a second renderer is a
 * picture that drifts from the board the first time either is touched. So the picture IS the board:
 * a copy of its markup, with every style it is drawn in written onto it, laid inside an SVG
 * `<foreignObject>`, and handed to the browser to raster.
 *
 * WHAT THAT COSTS, AND WHAT PAYS FOR IT:
 *
 *   - AN SVG IMAGE LOADS NOTHING. Not the stylesheet, not a font, not a portrait. So the styles are
 *     the COMPUTED ones, written inline (`_styleOf`); the fonts the board is set in are embedded as
 *     data (`fontFaceCss`); and every portrait is drawn down to the size it is shown at and embedded
 *     too (`_portraitData`).
 *   - THE COPY IS STAGED BESIDE THE LIVE ONE, inside a copy of the window's own root, so the
 *     stylesheet resolves it exactly as it resolves the board (the theme, the high-contrast skin, the
 *     reader's weights, captions off), and it is laid out at 1:1 rather than at whatever zoom the
 *     reader is at. The live board is never touched: a picture taken while somebody else is dragging
 *     a portrait across it must not knock that drag about.
 *   - WHAT IS THERE TO WORK THE BOARD AND NOT TO READ IT goes (`PICTURE_DROPS`): the hit strokes,
 *     the link handle and the bin, the corner grips, the lit copy of a hovered web, the "Add a label"
 *     ghost. So do the marks a gesture leaves (`PICTURE_STATES`): a selection ring, a picked line,
 *     a lit web's dimming.
 *
 *   - EVERY FILE IS FETCHED ANEW FOR EACH PICTURE, but once within it: a chip image or a portrait
 *     put up again at the same address shows as it is now, and forty people wearing one sigil fetch
 *     it once. Only the fonts are kept for the session, which do not change while a world is up.
 *   - NOTHING IS WAITED ON FOR EVER. A file that does not come in `FETCH_TIMEOUT_MS` is left out, as
 *     one that is refused is, so one host that never answers cannot leave the button pressed for good.
 *
 * ⚠ CHROMIUM AND FIREFOX ONLY. Safari taints a canvas that has drawn any `<foreignObject>`, so the
 * last step (`toBlob`) is refused there; the window reports that as a failure like any other.
 */

import { drawnScale } from "./drawn-scale.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const XHTML_NS = "http://www.w3.org/1999/xhtml";

/** On the board to work it, never to read it: none of it is in the picture. */
export const PICTURE_DROPS = Object.freeze([
	".stonetop-relmap-labels-lit",
	".stonetop-relmap-grips",
	".stonetop-relmap-hit",
	".stonetop-relmap-group-hit",
]);

/**
 * The same, but HIDDEN AND NOT TAKEN OUT, because each of these holds room on the board whether or not
 * it is showing. ⚠ The "Add a label" ghost is the one that bit: it is invisible until a face is
 * hovered but still stands in the plate, and a name set beside the face is centred on the plate's
 * height, so with the ghost taken out the name came down nine pixels from where the board draws it.
 */
export const PICTURE_HIDES = Object.freeze([
	".stonetop-relmap-handle",
	".stonetop-relmap-bin",
	".stonetop-relmap-subtitle.is-empty",
]);

/** What a gesture or a hover leaves on the board and the root, taken off the copy. */
const PICTURE_STATES = Object.freeze([
	"is-lit", "is-selected", "is-picked", "is-dragging", "is-boxing", "is-arming",
	"is-link-source", "is-link-target", "is-over", "is-in-group",
]);
const ROOT_STATES = Object.freeze(["is-lit", "captions-tiny", "is-drawing-group", "is-drawing-lines"]);

/** What the picture is framed round: every mark a reader reads. */
export const PICTURE_MARKS = Object.freeze([
	".stonetop-relmap-face", ".stonetop-relmap-name", ".stonetop-relmap-subtitle", ".stonetop-relmap-chip-row",
	".stonetop-relmap-group-name", ".stonetop-relmap-group-line", ".stonetop-relmap-line", ".stonetop-relmap-head", ".stonetop-relmap-label-text",
]);

/** Paper round the outermost mark, in board pixels. */
export const PICTURE_PAD = 32;

/**
 * How many picture pixels to a board pixel. Two, so the picture is sharp on a screen of its own and
 * in print, and less only where two would be a canvas the browser refuses: past 16384 on a side, or
 * past an area that runs a tab out of memory long before that. ⚠ THE AREA IS PAID FOR TWICE, once by
 * the decoded SVG and once by the canvas it is drawn onto, at four bytes a pixel each: 32 million
 * pixels is a quarter of a gigabyte held at once, which a tab beside a running world can still find.
 */
export const PICTURE_RATIO = 2;
const CANVAS_SIDE_MAX = 16384;
const CANVAS_AREA_MAX = 32e6;

/** How long one file (a portrait, a chip's image, a font) is waited on before it is left out. */
export const FETCH_TIMEOUT_MS = 15000;

/**
 * Why a picture could not be taken, where the window has words for it: `hidden` for a board that is
 * not laid out (its window minimised), so has no size to measure; `too-large` for a picture the
 * browser will not hold even at one picture pixel to a board pixel.
 */
export class PictureError extends Error {
	constructor(reason) {
		super(`The picture could not be taken (${reason}).`);
		this.name = "PictureError";
		this.reason = reason;
	}
}

export function pictureRatio(width, height) {
	const w = Math.max(1, Number(width) || 1);
	const h = Math.max(1, Number(height) || 1);
	return Math.max(0.1, Math.min(PICTURE_RATIO, CANVAS_SIDE_MAX / w, CANVAS_SIDE_MAX / h, Math.sqrt(CANVAS_AREA_MAX / (w * h))));
}

/**
 * The box round every rect handed in, padded, in the space they are in. Null for none: a board with
 * nothing on it has nothing to take a picture of.
 * @param {Array<{left: number, top: number, right: number, bottom: number}>} rects
 */
export function pictureFrame(rects, pad = PICTURE_PAD) {
	let box = null;
	for (const r of rects ?? []) {
		if (![r?.left, r?.top, r?.right, r?.bottom].every(Number.isFinite)) continue;
		if (r.right - r.left <= 0 && r.bottom - r.top <= 0) continue;
		box = box
			? { left: Math.min(box.left, r.left), top: Math.min(box.top, r.top), right: Math.max(box.right, r.right), bottom: Math.max(box.bottom, r.bottom) }
			: { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
	}
	if (!box) return null;
	const left = Math.floor(box.left - pad);
	const top = Math.floor(box.top - pad);
	return { left, top, width: Math.ceil(box.right + pad) - left, height: Math.ceil(box.bottom + pad) - top };
}

/**
 * A name a file can be saved under on every system a table is on: no path separators, none of the
 * characters Windows refuses, no control characters, and not empty.
 *
 * ⚠ CUT BY WHOLE CHARACTERS, AND BY BYTES AS WELL AS LETTERS. A cut by `slice` counts halves of an
 * emoji and can leave one half on the end, which no file system takes; and the limit every system
 * shares is 255 BYTES, which 120 letters of Cyrillic or Japanese are past. So the name is cut at a
 * grapheme (a flag or a family emoji is one), to 120 of them, then shortened until it and ".png" fit.
 *
 * @param {Array<string|null|undefined>|string} parts  the collection's name and the map's, in order.
 * @param {string} [fallback]  the name for a map with neither, in the reader's language.
 */
export function pictureFileName(parts, fallback = "Relationship map") {
	const clean = text => String(text ?? "").replace(/[\\/:*?"<>|\p{Cc}\p{Cs}]+/gu, " ").replace(/\s+/g, " ").trim();
	const fit = text => {
		const kept = graphemes(text.replace(/^[.\s]+|[.\s]+$/g, "")).slice(0, FILE_NAME_LETTERS);
		while (kept.length && utf8Length(kept.join("")) > FILE_NAME_BYTES) kept.pop();
		// Trimmed again after the cut, which can leave a space or a dot on the end.
		return kept.join("").replace(/^[.\s]+|[.\s]+$/g, "");
	};
	const words = fit([parts].flat().map(clean).filter(Boolean).join(" - "));
	return `${words || fit(clean(fallback)) || "Relationship map"}.png`;
}

/** At most this many letters before ".png", and this many bytes, which with ".png" is under 255. */
const FILE_NAME_LETTERS = 120;
const FILE_NAME_BYTES = 250;

function graphemes(text) {
	if (typeof Intl?.Segmenter === "function") {
		return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(part => part.segment);
	}
	return [...text];
}

function utf8Length(text) {
	return new TextEncoder().encode(text).length;
}

/**
 * Text as XML can hold it. A name or a caption can carry what HTML draws and XML refuses -- Word's
 * soft line break (U+000B) comes along with anything pasted from it, and a cut made elsewhere can
 * leave half an emoji -- and ONE such character anywhere makes the whole SVG unreadable, so the
 * picture fails as a picture the browser "does not support". So every control character but tab,
 * line feed and carriage return goes, as do a lone half of a surrogate pair and the two
 * non-characters XML names. A form feed becomes a space, which is what HTML was drawing it as.
 */
export function xmlSafe(text) {
	return String(text ?? "").replace(NOT_XML, ch => (ch === "\t" || ch === "\n" || ch === "\r" ? ch : ch === "\f" ? " " : ""));
}
// With the `u` flag a whole surrogate pair is one character and only a LONE half is `\p{Cs}`.
const NOT_XML = /[\p{Cc}\p{Cs}￾￿]/gu;

/** `xmlSafe` over every text node, comment and attribute value under `root`, and `root` itself. */
export function cleanForXml(root) {
	const walker = root.ownerDocument.createTreeWalker(root, 0x1 | 0x4 | 0x80);
	for (let node = root; node; node = walker.nextNode()) {
		if (node.nodeType === 1) {
			for (const attr of node.attributes) {
				const safe = xmlSafe(attr.value);
				if (safe !== attr.value) attr.value = safe;
			}
		}
		else {
			const safe = xmlSafe(node.data);
			if (safe !== node.data) node.data = safe;
		}
	}
}

/**
 * Properties a child takes from its parent unless told otherwise. A property on this list is written
 * onto the copy wherever it differs from the parent's; one off it only where it differs from the
 * element's own default. A property missing from here that IS inherited is still drawn right
 * wherever it differs from the default, which is nearly everywhere it matters.
 */
const INHERITED = new Set([
	"color", "cursor", "direction", "visibility", "white-space", "white-space-collapse", "text-wrap", "text-wrap-mode",
	"word-break", "word-spacing", "letter-spacing", "line-height", "line-break", "overflow-wrap", "hyphens",
	"tab-size", "text-align", "text-align-last", "text-indent", "text-transform", "text-shadow",
	"text-rendering", "text-decoration-skip-ink", "text-underline-position", "text-underline-offset",
	"text-emphasis-color", "text-emphasis-position", "text-emphasis-style", "text-orientation",
	"text-size-adjust", "-webkit-text-fill-color", "-webkit-text-stroke-color", "-webkit-text-stroke-width",
	"-webkit-font-smoothing", "font-family", "font-feature-settings", "font-kerning", "font-optical-sizing",
	"font-palette", "font-size", "font-size-adjust", "font-stretch", "font-style", "font-synthesis",
	"font-synthesis-small-caps", "font-synthesis-style", "font-synthesis-weight", "font-variant",
	"font-variant-alternates", "font-variant-caps", "font-variant-east-asian", "font-variant-emoji",
	"font-variant-ligatures", "font-variant-numeric", "font-variant-position", "font-variation-settings",
	"font-weight", "writing-mode", "quotes", "list-style-image", "list-style-position", "list-style-type",
	"border-collapse", "border-spacing", "caption-side", "empty-cells", "orphans", "widows", "pointer-events",
	"image-rendering", "image-orientation", "color-interpolation", "color-interpolation-filters", "color-rendering",
	"fill", "fill-opacity", "fill-rule", "clip-rule", "marker", "marker-start", "marker-mid", "marker-end",
	"paint-order", "shape-rendering", "stroke", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap",
	"stroke-linejoin", "stroke-miterlimit", "stroke-opacity", "stroke-width", "text-anchor", "dominant-baseline",
	"baseline-shift", "math-depth", "math-style", "ruby-position", "dynamic-range-limit", "forced-color-adjust",
	"print-color-adjust", "-webkit-print-color-adjust", "accent-color", "caret-color", "-webkit-locale",
	"-webkit-rtl-ordering", "-webkit-text-security", "-webkit-user-modify", "user-select", "-webkit-user-select",
	"-webkit-highlight", "-webkit-line-break", "text-spacing-trim", "text-autospace", "hanging-punctuation",
	"interpolate-size", "reading-flow",
]);

/** Written nowhere: motion a still picture has no use for, and nothing that could load or move it. */
const SKIPPED = /^(transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret|scroll-|overscroll|touch-action|view-transition)/;

/**
 * ⚠ THE LOGICAL SPELLINGS ARE SKIPPED, because the computed style lists every box property twice --
 * `left` and `inset-inline-start`, `width` and `inline-size` -- and the physical one is always among
 * them. Written both ways, the later spelling wins, and moving the copy into its frame by `left` was
 * silently undone by an `inset-inline: 0px` read off the stage.
 */
const LOGICAL = /^(inset-(block|inline)|(min-|max-)?(block|inline)-size|(margin|padding|border|contain-intrinsic)-(block|inline)|border-(start|end)-(start|end)-radius|contain-intrinsic-(block|inline)-size)/;

/**
 * Take the picture.
 *
 * @param {HTMLElement} board  the live `.stonetop-relmap-board`, inside its `.stonetop-relmap-view` and `.stonetop-relmap` root.
 * @returns {Promise<{blob: Blob, width: number, height: number, missing: number}|null>}  null for a
 *   board with nothing on it. `missing` counts the images that could not be put in -- a portrait,
 *   left as the empty disc, or a chip's own image, left out of its chip -- whatever kept each out: a
 *   file gone, one that is not a picture, a host that refused or did not answer.
 * @throws {PictureError}  `hidden` for a board that is not laid out, `too-large` for a picture the
 *   browser will not hold; anything else thrown is the browser's own failure.
 */
export async function takeBoardPicture(board) {
	const doc = board?.ownerDocument;
	const view = board?.closest?.(".stonetop-relmap-view");
	const root = board?.closest?.(".stonetop-relmap");
	if (!doc || !view || !root?.parentElement) return null;
	const win = doc.defaultView;

	// THE STAGE: a copy of the root, the view and the board, in the window beside the real ones, so
	// every rule that reaches the board reaches the copy. Off to the side, and gone before this returns.
	const stageRoot = root.cloneNode(false);
	for (const state of ROOT_STATES) stageRoot.classList.remove(state);
	stageRoot.style.removeProperty("--relmap-say-px");
	stageRoot.setAttribute("aria-hidden", "true");
	stageRoot.removeAttribute("id");
	Object.assign(stageRoot.style, { position: "fixed", left: "-200000px", top: "0", width: "10px", height: "10px", contain: "layout style" });
	const stageView = view.cloneNode(false);
	stageView.removeAttribute("role");
	const stage = board.cloneNode(true);
	stage.style.transform = "none";
	stage.classList.remove("is-dragging", "is-boxing");
	for (const sel of PICTURE_DROPS) for (const el of stage.querySelectorAll(sel)) el.remove();
	for (const sel of PICTURE_HIDES) for (const el of stage.querySelectorAll(sel)) el.style.setProperty("visibility", "hidden", "important");
	for (const state of PICTURE_STATES) for (const el of stage.querySelectorAll(`.${state}`)) el.classList.remove(state);
	stageView.append(stage);
	stageRoot.append(stageView);
	root.parentElement.append(stageRoot);

	let sandbox = null;
	try {
		// ⚠ NOT LAID OUT IS NOT EMPTY. In a minimised window the board is under `display: none`, every
		// mark on it measures nothing, and the frame round them would be "nobody on this map yet".
		if (!stage.getClientRects().length) throw new PictureError("hidden");

		// The defaults page and the portraits' decoding, side by side: neither waits on the other. A
		// portrait still on its way is waited on no longer than a file is.
		[sandbox] = await Promise.all([
			defaultsSandbox(doc),
			Promise.all([...stage.querySelectorAll("img")].map(img => withTimeout(img.decode?.().catch(() => {})))),
		]);
		const frame = pictureFrame(boardMarks(stage));
		if (!frame) return null;
		const ratio = pictureRatio(frame.width, frame.height);

		// THE COPY THAT IS DRAWN, and the styles it is drawn in, read off the staged one element by element.
		const pseudo = [];
		const copy = stage.cloneNode(true);
		const families = new Map();
		copyStyles(stage, copy, { win, sandbox, pseudo, families, loaded: loadedFamilies(doc) });
		// Three fetches that touch different things (the backgrounds' and masks' styles, the portraits'
		// `src`, and the faces), so they go out together. ⚠ THE BACKGROUNDS FIRST: they pair the copy
		// with the stage by position, which they do before their first wait, and the portraits take
		// elements out of the copy, which they do only after theirs.
		const images = new Map();
		const [chips, portraits, faces] = await Promise.all([
			inlineBackgrounds(stage, copy, ratio, images), inlinePortraits(stage, copy, ratio, images), fontFaceCss(doc, families),
		]);
		copy.style.left = `${-frame.left}px`;
		copy.style.top = `${-frame.top}px`;
		copy.style.margin = "0";
		cleanForXml(copy);

		const ground = win.getComputedStyle(stageView);
		const sheet = doc.createElementNS(XHTML_NS, "style");
		sheet.textContent = xmlSafe(`${faces}\n${chips.css}\n${pseudo.join("\n")}`);
		const page = doc.createElementNS(XHTML_NS, "div");
		page.setAttribute("style", [
			"position:relative", "overflow:hidden", "margin:0", "padding:0",
			`width:${frame.width}px`, `height:${frame.height}px`,
			`background-color:${ground.backgroundColor}`,
		].join(";"));
		page.append(sheet, copy);

		const markup = new win.XMLSerializer().serializeToString(page);
		const svg = (width, height) => `<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${frame.width} ${frame.height}">`
			+ `<foreignObject x="0" y="0" width="${frame.width}" height="${frame.height}">${markup}</foreignObject></svg>`;
		const shot = await rasterize(doc, svg, frame, ratio);
		return { ...shot, missing: portraits + chips.missing };
	}
	finally {
		stageRoot.remove();
		sandbox?.remove();
	}
}

/**
 * Save `blob` as a file called `name`, from the document the board is in.
 *
 * ⚠ NOT `foundry.utils.saveDataToFile`, which makes its link in the MAIN window's document: from a
 * map popped out into a window of its own (v14), the download would then come from a window the
 * reader is not in, which a browser can hold up as a download nobody asked for.
 *
 * ⚠ BUT CLICKED AS CORE CLICKS IT: NEVER PUT IN THE PAGE. Core listens for every click on the main
 * window's document (`Game#_onClickHyperlink`) and turns a click on any link in it into
 * `window.open(href, "_blank")`, with the download cancelled. A link put in the body for its click
 * was caught by that, and Save picture opened the PNG in a new tab (or a blocked pop-up) instead of
 * saving it. A link in no document sends its click to nobody but itself.
 */
export function savePictureFile(doc, blob, name) {
	const win = doc.defaultView;
	const link = doc.createElement("a");
	link.href = win.URL.createObjectURL(blob);
	link.download = name;
	link.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true, view: win }));
	// Not at once: the download reads the address after the click returns, and on a slow disk later.
	win.setTimeout(() => win.URL.revokeObjectURL(link.href), 60_000);
}

/**
 * The part of a picture `crop` marks out (dialogs/picture-crop.js), as a PNG of its own; the picture
 * itself where the crop is the whole of it, so a picture saved uncropped is not drawn a second time.
 *
 * Cut from the MAIN window's document, not the board's: the crop is chosen after the picture is taken,
 * and a popped-out map's window may have closed in between, which leaves its document with no canvas
 * to draw in.
 *
 * @param {Blob} blob  the PNG `takeBoardPicture` made.
 * @param {{x: number, y: number, width: number, height: number, image?: HTMLImageElement|null}} crop  in its
 *   pixels; `image`, the picture already loaded (the crop dialog's), is cut from where it is whole.
 * @param {{width: number, height: number}} picture  its size.
 * @returns {Promise<Blob>}
 * @throws {PictureError}  `too-large` where the browser will not make the canvas.
 */
export async function cropPictureBlob(blob, crop, picture, doc = globalThis.document) {
	if (isWholePicture(crop, picture)) return blob;
	const loaded = crop.image;
	if (loaded?.complete && loaded.naturalWidth === picture.width && loaded.naturalHeight === picture.height) {
		const out = await pngOf(doc, loaded, crop.width, crop.height, crop);
		if (!out) throw new PictureError("too-large");
		return out;
	}
	const win = doc.defaultView;
	const address = win.URL.createObjectURL(blob);
	try {
		const img = doc.createElement("img");
		img.src = address;
		await orGiveUp(img.decode());
		const out = await pngOf(doc, img, crop.width, crop.height, crop);
		if (!out) throw new PictureError("too-large");
		return out;
	}
	finally {
		win.URL.revokeObjectURL(address);
	}
}

/** Whether a crop is the whole picture, so the picture can be saved as it was made. */
export function isWholePicture(crop, picture) {
	return !crop || (crop.x === 0 && crop.y === 0 && crop.width === picture.width && crop.height === picture.height);
}

/**
 * Every mark on a laid-out board, in board pixels, for `pictureFrame`.
 *
 * ⚠ IN BOARD PIXELS, NOT SCREEN ONES: a window can be scaled as a whole (AppV1's `setPosition({scale})`
 * is a `transform: scale()` on it), and a client rect is measured after that, so every distance is
 * divided back by the scale the board is drawn at.
 */
function boardMarks(board) {
	const origin = board.getBoundingClientRect();
	const scale = drawnScale(board, origin);
	const out = [];
	for (const el of board.querySelectorAll(PICTURE_MARKS.join(","))) {
		if (!shown(el)) continue;
		const r = el.getBoundingClientRect();
		out.push({
			left: (r.left - origin.left) / scale, top: (r.top - origin.top) / scale,
			right: (r.right - origin.left) / scale, bottom: (r.bottom - origin.top) / scale,
		});
	}
	return out;
}

/** `promise`, or undefined once `FETCH_TIMEOUT_MS` has gone by without it: `orGiveUp`, kept quiet. */
function withTimeout(promise) {
	return orGiveUp(promise).catch(error => {
		if (error instanceof PictureError && error.reason === "stalled") return undefined;
		throw error;
	});
}

/**
 * `promise`, or a `PictureError("stalled")` once `ms` has gone by without it.
 *
 * ⚠ FOR THE WAITS ON THE BOARD'S OWN WINDOW: a frame, an iframe's load, a decode, a PNG. A popped-out
 * map's window closed mid-picture never delivers any of them, and a wait with no end left the Save
 * picture button saying "still making the last picture" for good. Timed by THIS window's clock
 * (`setTimeout` here, not the board window's), which a closed window cannot stop.
 */
export function orGiveUp(promise, ms = FETCH_TIMEOUT_MS) {
	let timer;
	return Promise.race([
		Promise.resolve(promise),
		new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new PictureError("stalled")), ms); }),
	]).finally(() => clearTimeout(timer));
}

/** Drawn at all: not `display:none`, not hidden, not faded to nothing, here or above. */
function shown(el) {
	if (typeof el.checkVisibility === "function") {
		return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
	}
	const win = el.ownerDocument.defaultView;
	for (let at = el; at && at.nodeType === 1; at = at.parentElement) {
		const cs = win.getComputedStyle(at);
		if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
	}
	return true;
}

/**
 * A blank document to read each element's DEFAULT style from, so the copy carries only what the
 * stylesheet changed rather than three hundred properties on every node.
 */
async function defaultsSandbox(doc) {
	const frame = doc.createElement("iframe");
	frame.setAttribute("aria-hidden", "true");
	frame.tabIndex = -1;
	Object.assign(frame.style, { position: "fixed", left: "-200000px", top: "0", width: "100px", height: "100px", border: "0" });
	const loaded = new Promise(resolve => frame.addEventListener("load", resolve, { once: true }));
	frame.srcdoc = "<!DOCTYPE html><html><head></head><body><svg></svg></body></html>";
	doc.body.append(frame);
	try { await orGiveUp(loaded); }
	catch (err) { frame.remove(); throw err; }
	const cache = new Map();
	return {
		remove: () => frame.remove(),
		/** The default computed style of an element like `el`, and of its `::before`/`::after`. */
		of(el, pseudoName = null) {
			const fdoc = frame.contentDocument;
			const svg = el.namespaceURI === SVG_NS;
			const key = `${svg ? "svg:" : ""}${el.localName}${pseudoName ?? ""}`;
			if (!cache.has(key)) {
				const host = svg ? fdoc.body.querySelector("svg") : fdoc.body;
				const probe = svg ? fdoc.createElementNS(SVG_NS, el.localName) : fdoc.createElement(el.localName);
				host.append(probe);
				const cs = frame.contentWindow.getComputedStyle(probe, pseudoName);
				const values = new Map();
				for (let i = 0; i < cs.length; i++) values.set(cs[i], cs.getPropertyValue(cs[i]));
				cache.set(key, values);
				probe.remove();
			}
			return cache.get(key);
		},
	};
}

/**
 * Write onto `copy`, and every element under it, the styles its twin in `staged` is drawn in. The two
 * are the same tree (one is a clone of the other), so they are walked side by side.
 */
function copyStyles(staged, copy, ctx, parentStyle = null) {
	const cs = ctx.win.getComputedStyle(staged);
	copy.setAttribute("style", styleText(cs, ctx.sandbox.of(staged), parentStyle));
	noteFont(cs, staged, ctx);
	for (const which of ["::before", "::after"]) {
		const ps = ctx.win.getComputedStyle(staged, which);
		const content = ps.getPropertyValue("content");
		if (!content || content === "none" || content === "normal") continue;
		const mark = `rmp${ctx.pseudo.length}`;
		copy.classList.add(mark);
		ctx.pseudo.push(`.${mark}${which}{${styleText(ps, ctx.sandbox.of(staged, which), cs)}}`);
		noteFont(ps, null, ctx);
	}
	const kids = staged.children;
	const twins = copy.children;
	for (let i = 0; i < kids.length; i++) copyStyles(kids[i], twins[i], ctx, cs);
}

/** Which property names are copied, asked once per name: every element of the board lists the same ones. */
const COPIED = new Map();
function copied(name) {
	let keep = COPIED.get(name);
	if (keep === undefined) {
		keep = !name.startsWith("--") && !SKIPPED.test(name) && !LOGICAL.test(name);
		COPIED.set(name, keep);
	}
	return keep;
}

/** One element's computed style as an inline `style`, without what it would get anyway. */
function styleText(cs, defaults, parent) {
	let out = "";
	for (let i = 0; i < cs.length; i++) {
		const name = cs[i];
		if (!copied(name)) continue;
		const value = cs.getPropertyValue(name);
		const fallback = defaults?.get(name);
		if (value === fallback && (!INHERITED.has(name) || !parent || parent.getPropertyValue(name) === value)) continue;
		out += `${name}:${value};`;
	}
	return out;
}

/** Remember which faces the board is set in, so only those are embedded. */
function noteFont(cs, el, { families, loaded }) {
	// Only where there is writing: the board's boxes and paths inherit a font they never use.
	if (el && !hasText(el)) return;
	const weight = Number.parseInt(cs.getPropertyValue("font-weight"), 10) || 400;
	for (const family of familiesInUse(cs.getPropertyValue("font-family"), loaded)) {
		const weights = families.get(family) ?? new Set();
		weights.add(weight);
		families.set(family, weights);
	}
}

function hasText(el) {
	for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent.trim()) return true;
	return false;
}

/** The names a CSS generic family goes by: drawn from what the system has, never embedded. */
const GENERIC = new Set([
	"serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "math", "emoji", "fangsong",
	"ui-serif", "ui-sans-serif", "ui-monospace", "ui-rounded",
]);

/**
 * The families of a `font-family` stack the words may be set in: each in turn, up to and with the
 * first that has a face loaded here. ⚠ NOT ONLY THE FIRST: a stack whose first face never loaded (a
 * world's font gone from its folder) is drawn on the board in the next, and a picture that embedded
 * only the first would set its words in whatever the SVG falls back to instead.
 * @param {string} list  the computed `font-family`.
 * @param {(family: string) => boolean} [loaded]  whether a family has a face loaded in the document.
 */
export function familiesInUse(list, loaded = () => false) {
	const out = [];
	for (const family of String(list ?? "").split(",").map(unquote)) {
		if (!family) continue;
		if (GENERIC.has(family.toLowerCase())) break;
		out.push(family);
		if (loaded(family)) break;
	}
	return out;
}

function unquote(name) {
	return String(name ?? "").trim().replace(/^["']|["']$/g, "");
}

function firstFamily(list) {
	return String(list ?? "").split(",").map(unquote).find(Boolean) ?? "";
}

/** Family names compare as CSS compares them, without regard to case. */
function sameFamily(a, b) {
	return unquote(a).toLowerCase() === unquote(b).toLowerCase();
}

/** Whether a family has a face loaded in `doc`, asked once per family per picture. */
function loadedFamilies(doc) {
	const known = new Map();
	return family => {
		const key = family.toLowerCase();
		if (!known.has(key)) {
			let found = false;
			try {
				for (const face of doc.fonts ?? []) {
					if (face.status === "loaded" && sameFamily(face.family, family)) { found = true; break; }
				}
			}
			catch { /* a document with no font set to ask */ }
			known.set(key, found);
		}
		return known.get(key);
	};
}

/**
 * Every portrait, drawn down to the size it is shown at in the picture and embedded. Drawn down rather
 * than copied, because a portrait is often a full-size piece of art shown as a 64px disc, and forty of
 * them at their own size would be a picture the browser takes seconds to decode, for no pixel more.
 *
 * ⚠ DRAWN DOWN WHEREVER IT CAME FROM. A portrait on another site (The Forge, a bucket, a CDN: on some
 * hosts, every portrait in the world) taints a canvas it is drawn onto, so it cannot be read back off
 * the one on the board; it is fetched instead, and the file fetched is drawn down the same way, not
 * embedded at its own size.
 *
 * @param {Map<string, Promise<Blob|null>>} images  this picture's fetches, by address.
 * @returns {Promise<number>} how many could not be put in.
 */
async function inlinePortraits(staged, copy, ratio, images) {
	const real = [...staged.querySelectorAll("img")];
	const twins = [...copy.querySelectorAll("img")];
	let missing = 0;
	await Promise.all(real.map(async (img, i) => {
		const data = await portraitData(img, ratio, images).catch(() => null);
		const twin = twins[i];
		twin.removeAttribute("srcset");
		if (data) twin.setAttribute("src", data);
		else {
			missing += 1;
			twin.remove();
		}
	}));
	return missing;
}

async function portraitData(img, ratio, images) {
	const src = img.currentSrc || img.src;
	if (!src) return null;
	if (src.startsWith("data:")) return /^data:image\//i.test(src) ? src : null;
	const doc = img.ownerDocument;
	const cs = doc.defaultView.getComputedStyle(img);
	const shown = { width: (Number.parseFloat(cs.width) || 0) * ratio, height: (Number.parseFloat(cs.height) || 0) * ratio };
	if (img.naturalWidth && img.naturalHeight) {
		try {
			return drawnDown(doc, img, img.naturalWidth, img.naturalHeight, shown);
		}
		catch {
			// A picture from another site with no leave to be read back: fetched below, which asks for
			// that leave properly, and given up on if it is refused there too.
		}
	}
	// Still loading after the wait the stage gave it: its host is not answering, and would not answer
	// a fetch either, which would only be a second wait as long as the first.
	if (!img.complete) return null;
	// ⚠ A PORTRAIT THAT IS NOT A PICTURE -- a video, which the board's `<img>` draws as nothing, or a
	// page a host answers with in place of a file -- is turned away here, by its type, and left as the
	// empty disc the board shows, rather than carried into the SVG whole to draw nothing there either.
	const blob = await imageBlob(src, images);
	return blob ? blobDrawnDown(doc, blob, shown) : null;
}

/**
 * `source` drawn onto a canvas at no more than it is shown at, covering that size as `object-fit:
 * cover` and `mask-size: contain` both need, and never larger than it is: a `data:` URL.
 * @throws when the canvas cannot be read back (a picture from another site).
 */
function drawnDown(doc, source, naturalWidth, naturalHeight, shown) {
	const wanted = Math.max(shown.width / naturalWidth, shown.height / naturalHeight);
	const scale = Number.isFinite(wanted) && wanted > 0 ? Math.min(1, wanted) : 1;
	const canvas = doc.createElement("canvas");
	canvas.width = Math.max(1, Math.round(naturalWidth * scale));
	canvas.height = Math.max(1, Math.round(naturalHeight * scale));
	const ctx = canvas.getContext("2d");
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
	const webp = canvas.toDataURL("image/webp", 0.92);
	return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
}

/**
 * A fetched picture, decoded and drawn down as `drawnDown` draws: a `data:` URL, or null for a file the
 * browser cannot decode as a picture. Decoded from an address of the page's own (`blob:`), so the
 * canvas it is drawn onto can be read back wherever the file came from.
 */
async function blobDrawnDown(doc, blob, shown) {
	const win = doc.defaultView;
	const address = win.URL.createObjectURL(blob);
	try {
		const img = doc.createElement("img");
		img.src = address;
		const decoded = await withTimeout(img.decode().then(() => true, () => false));
		if (!decoded) return null;
		const nw = img.naturalWidth || shown.width;
		const nh = img.naturalHeight || shown.height;
		if (!nw || !nh) return null;
		return drawnDown(doc, img, nw, nh, shown);
	}
	catch {
		return null;
	}
	finally {
		win.URL.revokeObjectURL(address);
	}
}

/**
 * The properties a style puts a picture on an element with. A chip's own image is a MASK
 * (`.stonetop-relmap-chip-img`); core's buttons and panels can carry a background.
 */
const IMAGE_PROPS = Object.freeze(["background-image", "mask-image", "-webkit-mask-image"]);
const URL_IN_STYLE = /url\((["']?)(.*?)\1\)/g;

/** An SVG this small is embedded as it is, and stays sharp at any size; a larger one is drawn down. */
const SVG_KEPT_BYTES = 256 * 1024;

/**
 * Every `url(...)` picture a style put on the copy, embedded ONCE, however many elements wear it.
 *
 * ONCE: each distinct picture becomes one custom property on the copy (`--rmpi0: url("data:…")`) in
 * the picture's own sheet, and every element that wore it wears `var(--rmpi0)` instead. A sigil worn
 * by forty people is one file in the SVG, not forty copies of it.
 *
 * DRAWN DOWN, as the portraits are, to the largest size any wearer shows it at, where the style sizes
 * it to its box (`contain` or `cover`, as a chip's mask is). A picture a style draws at its own size
 * is embedded at its own size, which is the size it is drawn at.
 *
 * ⚠ A CHIP'S IMAGE THAT CANNOT BE PUT IN IS HIDDEN, NOT EMPTIED. The chip paints its whole box in its
 * colour and lets the mask cut the picture out of it, so with no mask it would be a solid square. It
 * keeps its room, so the words beside it sit where they sit on the board, and it is counted.
 *
 * @returns {Promise<{css: string, missing: number}>}
 */
async function inlineBackgrounds(staged, copy, ratio, images) {
	const win = staged.ownerDocument.defaultView;
	const doc = staged.ownerDocument;
	// The same tree, paired by position before anything is taken out of the copy.
	const stagedEls = [staged, ...staged.querySelectorAll("*")];
	const copyEls = [copy, ...copy.querySelectorAll("*")];
	/** @type {Map<string, {width: number, height: number, natural: boolean}>} */
	const wanted = new Map();
	const wearers = [];
	copyEls.forEach((el, i) => {
		for (const prop of IMAGE_PROPS) {
			const value = el.style.getPropertyValue(prop);
			if (!value?.includes("url(")) continue;
			const urls = [...value.matchAll(URL_IN_STYLE)].map(match => match[2]).filter(url => !url.startsWith("data:"));
			if (!urls.length) continue;
			wearers.push({ el, prop, value });
			const cs = stagedEls[i] ? win.getComputedStyle(stagedEls[i]) : null;
			const sizing = cs?.getPropertyValue(prop.replace("-image", "-size")) ?? "";
			const fitted = /contain|cover/.test(sizing);
			const width = (Number.parseFloat(cs?.width) || 0) * ratio;
			const height = (Number.parseFloat(cs?.height) || 0) * ratio;
			for (const url of urls) {
				const was = wanted.get(url) ?? { width: 0, height: 0, natural: false };
				wanted.set(url, {
					width: Math.max(was.width, width), height: Math.max(was.height, height),
					natural: was.natural || !fitted || !(width > 0 && height > 0),
				});
			}
		}
	});
	if (!wearers.length) return { css: "", missing: 0 };

	// Each picture fetched and drawn once, all at once.
	const names = new Map();
	const rules = [];
	await Promise.all([...wanted].map(async ([url, size]) => {
		const data = await styleImageData(doc, url, size, images).catch(() => null);
		if (!data) return;
		const name = `--rmpi${names.size}`;
		names.set(url, name);
		rules.push(`${name}:url("${data}");`);
	}));

	const hidden = new Set();
	for (const { el, prop, value } of wearers) {
		let lost = false;
		const next = value.replace(URL_IN_STYLE, (whole, quote, url) => {
			if (url.startsWith("data:")) return whole;
			if (names.has(url)) return `var(${names.get(url)})`;
			lost = true;
			return "none";
		});
		el.style.setProperty(prop, next);
		if (lost && prop !== "background-image") hidden.add(el);
	}
	for (const el of hidden) el.style.setProperty("visibility", "hidden");
	if (rules.length) copy.classList.add("rmp-images");
	return { css: rules.length ? `.rmp-images{${rules.join("")}}` : "", missing: hidden.size };
}

/** One style's picture as a `data:` URL, drawn down to `size` unless it is drawn at its own size. */
async function styleImageData(doc, url, size, images) {
	const blob = await imageBlob(url, images);
	if (!blob) return null;
	const svg = /^image\/svg/i.test(blob.type);
	if (size.natural || (svg && blob.size <= SVG_KEPT_BYTES)) return blobToDataUrl(blob);
	return blobDrawnDown(doc, blob, size);
}

/**
 * A picture fetched for THIS picture, or null: fetched once however many times it is asked for, and
 * not kept past it, so a file put up again at the same address is the new one next time.
 * @param {Map<string, Promise<Blob|null>>} images
 */
function imageBlob(url, images) {
	if (!images.has(url)) images.set(url, fetchBlob(url, isPictureType));
	return images.get(url);
}

/** A picture's type, or none named (which decoding then settles). Never a page, a video or a sound. */
function isPictureType(type) {
	return !type || /^image\//i.test(type);
}

/** A font's type: anything a host is likely to call a font file by, and never a page. */
function isFontType(type) {
	return !/^(text\/html|application\/xhtml|application\/json|image\/|video\/|audio\/)/i.test(type ?? "");
}

/**
 * A file, or null: for a file that is not there, is not of a type `accepts`, comes from a host that
 * refuses to lend it, or does not come within `FETCH_TIMEOUT_MS`.
 */
async function fetchBlob(url, accepts) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(url, { mode: "cors", credentials: "same-origin", signal: controller.signal });
		if (!response.ok) return null;
		const blob = await response.blob();
		return accepts(blob.type) ? blob : null;
	}
	catch {
		return null;
	}
	finally {
		clearTimeout(timer);
	}
}

async function blobToDataUrl(blob) {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	let binary = "";
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`;
}

const fontFiles = new Map();
/**
 * A font file as a `data:` URL, or null. Remembered for the session, as pictures are not: a world's
 * fonts do not change while it is up, and they are the largest files a picture carries.
 */
function fontData(url) {
	if (!fontFiles.has(url)) {
		fontFiles.set(url, (async () => {
			const blob = await fetchBlob(url, isFontType);
			const data = blob ? await blobToDataUrl(blob) : null;
			// A failure is not remembered, so the next picture asks again.
			if (!data) fontFiles.delete(url);
			return data;
		})());
	}
	return fontFiles.get(url);
}

/**
 * `@font-face` rules for the faces the board is set in, with the font files embedded.
 *
 * TWO PLACES A FACE CAN COME FROM. A stylesheet's own `@font-face` (Font Awesome, a module's font),
 * whose rule is copied whole, so every descriptor it carries -- `ascent-override` included -- comes
 * with it and the words sit in the picture exactly where they sit on the board. And core's
 * `CONFIG.fontDefinitions`, which is how Signika, the face the board is set in, is loaded: as a
 * `FontFace` from script, with no rule anywhere to copy, so it is written from the same definition core
 * built it from. ⚠ WITH THE WORLD'S OWN FONTS BESIDE THEM: core loads the fonts a GM adds in its Fonts
 * menu from the `core.fonts` setting, not from `CONFIG` (`FontConfig._collectDefinitions`, v13 and
 * v14), and a board whose font is one of them would otherwise be drawn in the fallback.
 *
 * ONLY THE WEIGHTS IN USE, where a family has a face at that weight: Font Awesome alone is six files.
 */
export async function fontFaceCss(doc, families) {
	// The stylesheets walked once for every family: Foundry's run to thousands of rules.
	const sheetFaces = cssFaces(doc);
	// Every family's files fetched at once; the rules still come out in the families' and faces' order.
	const perFamily = await Promise.all([...families].map(async ([family, weights]) => {
		const faces = [...sheetFaces.filter(face => sameFamily(face.family, family)), ...configFaces(family)];
		const atWeight = faces.filter(face => [...weights].some(w => weightCovers(face.weight, w)));
		const wanted = atWeight.length ? atWeight : faces;
		const srcs = await Promise.all(wanted.map(face => face.src()));
		return wanted.map((face, i) => (srcs[i]
			? `@font-face{font-family:"${family.replace(/"/g, "")}";src:${srcs[i]};${face.descriptors}}`
			: null));
	}));
	return perFamily.flat().filter(Boolean).join("\n");
}

function weightCovers(range, weight) {
	const [lo, hi = lo] = String(range ?? "400").split(/\s+/).map(w => (w === "normal" ? 400 : w === "bold" ? 700 : Number(w)));
	return weight >= lo && weight <= hi;
}

/** The faces the stylesheets declare, each with its family and able to embed its first file. */
function cssFaces(doc) {
	const out = [];
	const visit = (rules, href) => {
		for (const rule of rules ?? []) {
			// ⚠ THROUGH AN `@import` TOO: core brings Font Awesome in as one, from a `<style>` of its own,
			// and the faces are in the imported sheet, with its own address to resolve their files from.
			if (rule.styleSheet) {
				let inner = null;
				try { inner = rule.styleSheet.cssRules; }
				catch { /* another site's sheet, which cannot be read */ }
				visit(inner, rule.styleSheet.href ?? href);
			}
			if (rule.cssRules && !(rule instanceof doc.defaultView.CSSFontFaceRule)) visit(rule.cssRules, href);
			if (!(rule instanceof doc.defaultView.CSSFontFaceRule)) continue;
			let descriptors = "";
			for (let i = 0; i < rule.style.length; i++) {
				const name = rule.style[i];
				if (name === "font-family" || name === "src") continue;
				descriptors += `${name}:${rule.style.getPropertyValue(name)};`;
			}
			const srcList = rule.style.getPropertyValue("src");
			out.push({
				family: firstFamily(rule.style.getPropertyValue("font-family")),
				weight: rule.style.getPropertyValue("font-weight") || "400",
				descriptors,
				src: async () => {
					// The first file the rule offers is the one the browser chose: the list is in order of
					// preference, and woff2 leads every list on a current core.
					const first = srcList.match(/url\((["']?)(.*?)\1\)(\s*format\([^)]*\))?/);
					if (!first) return null;
					const data = await fontData(new URL(first[2], href ?? doc.baseURI).href);
					return data ? `url("${data}")${first[3] ?? ""}` : null;
				},
			});
		}
	};
	for (const sheet of doc.styleSheets) {
		let rules;
		try { rules = sheet.cssRules; }
		catch { continue; }
		visit(rules, sheet.href);
	}
	return out;
}

/**
 * The descriptors a core font definition can carry, as `FontFace` takes them (core hands the
 * definition to `new FontFace` whole) and as `@font-face` spells them.
 */
const FACE_DESCRIPTORS = Object.freeze({
	weight: "font-weight", style: "font-style", stretch: "font-stretch", display: "font-display",
	unicodeRange: "unicode-range", featureSettings: "font-feature-settings",
	ascentOverride: "ascent-override", descentOverride: "descent-override",
	lineGapOverride: "line-gap-override", sizeAdjust: "size-adjust",
});

/**
 * The faces core loads for `family`, as `FontConfig.loadFont` does: from `CONFIG.fontDefinitions` and
 * from the world's own, in the `core.fonts` setting. Each offers its files in order and embeds the
 * first that comes, as the browser loaded the first it could.
 */
function configFaces(family) {
	const route = globalThis.foundry?.utils?.getRoute ?? (path => path);
	let world = {};
	try { world = globalThis.game?.settings?.get?.("core", "fonts") || {}; }
	catch { /* a core with no such setting yet, or a world still starting */ }
	const out = [];
	for (const definitions of [globalThis.CONFIG?.fontDefinitions, world]) {
		for (const [name, definition] of Object.entries(definitions ?? {})) {
			if (!sameFamily(name, family)) continue;
			for (const font of definition?.fonts ?? []) {
				const urls = (Array.isArray(font?.urls) ? font.urls : []).filter(Boolean);
				if (!urls.length) continue;
				let descriptors = "";
				for (const [key, css] of Object.entries(FACE_DESCRIPTORS)) {
					if (font[key] !== undefined && font[key] !== null && font[key] !== "") descriptors += `${css}:${font[key]};`;
				}
				out.push({
					weight: font.weight ?? "400",
					descriptors,
					src: async () => {
						for (const url of urls) {
							const href = /^[a-z]+:|^\//i.test(url) ? url : route(url);
							const data = await fontData(href);
							if (data) return `url("${data}")`;
						}
						return null;
					},
				});
			}
		}
	}
	return out;
}

/**
 * The SVG, drawn onto a canvas and read back as a PNG: at `ratio` picture pixels to a board pixel,
 * and smaller if the browser will not hold that.
 *
 * ⚠ A CANVAS TOO LARGE TO HOLD IS NOT AN ERROR, IT IS A NULL: `toBlob` hands back nothing, and so can
 * `getContext`. That is not this browser failing to draw an SVG, so it is not reported as one: the
 * picture is drawn again at one picture pixel to a board pixel, then at half, and only past that is it
 * `too-large`. The SVG is vector, so it is decoded once and drawn at each size.
 *
 * ⚠ FONTS BEFORE THE DRAW. An SVG image decodes its embedded fonts as it decodes, but the first draw
 * after a reload has been seen to set the words in the fallback face while the faces still load: so
 * the image is drawn once to a canvas of one pixel, and a frame is let go by, before the real draw.
 *
 * @param {(width: number, height: number) => string} svg  the picture's SVG at a size in pixels.
 */
async function rasterize(doc, svg, frame, ratio) {
	const sizeAt = r => ({ width: Math.max(1, Math.round(frame.width * r)), height: Math.max(1, Math.round(frame.height * r)) });
	const first = sizeAt(ratio);
	const img = doc.createElement("img");
	img.decoding = "sync";
	img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg(first.width, first.height))}`;
	await orGiveUp(img.decode());
	await orGiveUp(settle(doc, img));
	for (const r of [...new Set([ratio, Math.min(ratio, 1), Math.min(ratio, 0.5)])]) {
		const { width, height } = sizeAt(r);
		const blob = await pngOf(doc, img, width, height);
		if (blob) return { blob, width, height };
	}
	throw new PictureError("too-large");
}

/** A first draw of `img`, thrown away, and a frame for whatever it set going to finish. */
async function settle(doc, img) {
	const canvas = doc.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	canvas.getContext("2d")?.drawImage(img, 0, 0, 1, 1);
	const win = doc.defaultView;
	await new Promise(resolve => {
		const later = () => win.setTimeout(resolve, 0);
		if (typeof win.requestAnimationFrame === "function") win.requestAnimationFrame(later);
		else later();
	});
}

/**
 * `img` drawn onto a canvas of `width` by `height` as a PNG, or null where the browser will not. With
 * `from`, only that rectangle of it (its pixels), as a crop.
 */
async function pngOf(doc, img, width, height, from = null) {
	const canvas = doc.createElement("canvas");
	try {
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext("2d");
		if (!ctx) return null;
		if (from) ctx.drawImage(img, from.x, from.y, from.width, from.height, 0, 0, width, height);
		else ctx.drawImage(img, 0, 0, width, height);
		// A long allowance: a large board's PNG is real work, and only a window that has gone is to stop it.
		return await orGiveUp(new Promise(resolve => canvas.toBlob(resolve, "image/png")), FETCH_TIMEOUT_MS * 4);
	}
	finally {
		// Let go of the canvas's memory now, not at the next collection: the next size may need it.
		canvas.width = 0;
		canvas.height = 0;
	}
}
