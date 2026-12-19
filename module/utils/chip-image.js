// A chip's picture loaded as an image element, for the canvas (module/scene/board-graphics.js) and for
// the person bar's check that a pasted path loads (module/utils/relmap-person-bar.js). DOM only, so a
// bar on the page does not pull in the PIXI drawing to ask it.

/** How long a chip's picture is waited for, unless the caller says otherwise. */
export const CHIP_IMAGE_WAIT_MS = 15000;

/**
 * A chip's own picture as an image element, or null for one that will not load: never a promise that
 * hangs. An image that answers neither way is given up on after `wait` milliseconds.
 *
 * ⚠ NOT THROUGH CORE'S `loadTexture`, for the two things it does to an SVG. It hands one to PIXI's
 * SVGResource, which throws inside its own `onload` for an SVG that gives a viewBox and no width or
 * height, so the load neither resolves nor rejects and the chip waits for ever. And it rasters an SVG
 * at the size it declares, so a `width="16"` icon is sixteen pixels however far in the table zooms. An
 * image element has neither trouble: it takes an SVG's proportions from its viewBox, and is drawn
 * again at whatever size it is drawn at (`chipSilhouette` in board-graphics.js).
 *
 * Asked for with CORS, as the window's own `mask-image` is, so a picture from another site that
 * allows it can be drawn on the canvas, and one that does not fails here rather than tainting it.
 *
 * `Img` is the image constructor to use: the main window's by default, and the person bar passes the
 * one of the window it stands in (`hostWindow`), which may be a detached one. Tested in
 * tests/scene/board-layer.test.js and tests/utils/relmap-person-bar-chips.test.js.
 */
export function loadChipImage(src, { wait = CHIP_IMAGE_WAIT_MS, Img = globalThis.Image } = {}) {
	if (typeof Img !== "function" || !src) return Promise.resolve(null);
	return new Promise(resolve => {
		const img = new Img();
		let timer = null;
		const settle = value => {
			if (timer === null) return;
			clearTimeout(timer);
			timer = null;
			img.onload = null;
			img.onerror = null;
			resolve(value);
		};
		// ⚠ ARMED BEFORE `src` IS SET: an image that answers at once (one already cached, a stand-in in
		// the tests) settles inside this executor, and `settle` takes a null timer for "already settled".
		timer = setTimeout(() => settle(null), wait);
		img.onload = () => settle(img);
		img.onerror = () => settle(null);
		img.crossOrigin = "anonymous";
		img.decoding = "async";
		img.src = src;
	});
}
