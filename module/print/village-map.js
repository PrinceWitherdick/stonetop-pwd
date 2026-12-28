// The drawing of the village that the steading sheet prints over "Places of interest", taken from
// the GM's OWN copy of Book I.
//
// "Playbook - Steading" prints Book I's drawing of Stonetop (printed page 65) in grey above the
// places, with the book's lettered landmarks on it. The system ships none of the books'
// illustrations (STYLEGUIDE.md section 15), so this renders that region of the Book I PDF the world
// was pointed at (books/rulebooks.js) in the browser that prints. A world with no Book I set
// prints the space empty.
//
// Book I crops the drawing tighter than the sheet does (the sheet's runs on into more fields at
// both sides and below), so the edges Book I cuts are faded out rather than ending in a hard line.
// The letters are drawn by the page (steading-pages.js#VILLAGE_LETTERS), not taken from the book.

import { hasRulebook, isSpreadsEdition, rulebookFileUrl, rulebookPath, spreadPageFor } from "../books/rulebooks.js";
import { loadPdfjs, pdfSource } from "../utils/pdfjs-loader.js";

/** Book I's printed page that has the drawing. */
export const VILLAGE_PAGE = 65;

/** The drawing on that page, in points from the printed page's top left (a page is 396 x 612). */
const VILLAGE_REGION = Object.freeze({ x: 0, y: 85.5, width: 396, height: 221.5 });

const PRINTED_PAGE_WIDTH = 396;

/** Render scale. The drawing is 1659px across 398pt in the book (about 4.17 px/pt), so 4 keeps nearly all of it. */
const SCALE = 4;

/** The sheet's grey, read off its picture of the drawing: 192 of 255, a quarter of black. */
export const SHEET_GREY = 192;

/** How far in from a cut edge the drawing fades in, in points of the book. */
const FADE_PT = 16;

/**
 * Which page of the file has the drawing, and how far across it the printed page starts.
 *
 * The spreads edition holds printed pages 64 and 65 side by side on spread 33, 65 on the right; any
 * other count is read as the single-page edition, where the file's page is the printed page. Which
 * of the two it is gets checked against the page's width once it is open (`editionFits`).
 */
export function villagePageOf(pageCount) {
	return isSpreadsEdition(1, pageCount)
		? { page: spreadPageFor(VILLAGE_PAGE), offsetX: PRINTED_PAGE_WIDTH }
		: { page: VILLAGE_PAGE, offsetX: 0 };
}

/** Is the opened page as wide as that edition's (a spread is two printed pages)? Another printing draws no map. */
export function editionFits(where, view = []) {
	const [x0 = 0, , x1 = 0] = view;
	const expected = where.offsetX ? PRINTED_PAGE_WIDTH * 2 : PRINTED_PAGE_WIDTH;
	return Math.abs((x1 - x0) - expected) < 1;
}

/**
 * Book I's black line art, rendered on white, turned into the sheet's grey ink on clear paper, faded
 * in from the three edges Book I's crop cuts (left, right, bottom; the top is open sky).
 *
 * @param {{data: Uint8ClampedArray, width: number, height: number}} img  RGBA, as getImageData gives it
 * @param {object} [opts]
 * @param {number} [opts.ink]   the grey every inked pixel becomes
 * @param {number} [opts.fade]  pixels over which a cut edge fades in
 * @returns the same image, rewritten
 */
export function inkVillage(img, { ink = SHEET_GREY, fade = FADE_PT * SCALE } = {}) {
	const { data, width, height } = img;
	for (let y = 0; y < height; y++) {
		const fromBottom = (height - 1 - y) / fade;
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4;
			const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
			const edge = Math.min(1, x / fade, (width - 1 - x) / fade, fromBottom);
			data[i] = data[i + 1] = data[i + 2] = ink;
			data[i + 3] = Math.round((255 - lum) * Math.max(0, edge));
		}
	}
	return img;
}

/** One drawing per Book I file, by its path, for the session (villageMapUrl). */
const rendered = new Map();

/**
 * The drawing as a URL the print frame can load, or null when this world has no Book I, its PDF is
 * not a printing we know the page of, or it could not be read.
 *
 * A `blob:` URL: the print frame is a `srcdoc` document of this page's origin, so it loads it.
 * Kept for the session (never revoked) so a second print window does not read the book again, and
 * so a window still open on an earlier drawing keeps it when the GM points Book I elsewhere.
 */
export function villageMapUrl() {
	if (!hasRulebook(1)) return Promise.resolve(null);
	const path = rulebookPath(1);
	if (!rendered.has(path)) {
		rendered.set(path, renderVillage(path).catch(err => {
			console.warn("Stonetop | could not draw the village from Book I", err);
			rendered.delete(path); // a failed read may be tried again on the next print
			return null;
		}));
	}
	return rendered.get(path);
}

async function renderVillage(path) {
	const pdfjs = await loadPdfjs();
	// Only the pages asked for: Book I is a large file and this reads one page of it.
	const doc = await pdfjs.getDocument(pdfSource({ url: rulebookFileUrl(path), disableAutoFetch: true, disableStream: true, isEvalSupported: false })).promise;
	try {
		const where = villagePageOf(doc.numPages);
		if (where.page > doc.numPages) return null;
		const page = await doc.getPage(where.page);
		if (!editionFits(where, page.view)) return null;
		const r = VILLAGE_REGION;
		const w = Math.round(r.width * SCALE), h = Math.round(r.height * SCALE);
		const canvas = document.createElement("canvas");
		canvas.width = w;
		canvas.height = h;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		ctx.fillStyle = "#fff";
		ctx.fillRect(0, 0, w, h);
		const viewport = page.getViewport({ scale: SCALE, offsetX: -(where.offsetX + r.x) * SCALE, offsetY: -r.y * SCALE });
		await page.render({ canvasContext: ctx, viewport }).promise;
		ctx.putImageData(inkVillage(ctx.getImageData(0, 0, w, h)), 0, 0);
		const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
		return blob ? URL.createObjectURL(blob) : null;
	} finally {
		await doc.destroy();
	}
}
