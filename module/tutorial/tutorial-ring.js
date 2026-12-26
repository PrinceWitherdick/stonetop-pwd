/**
 * The ring the Tutorial draws round the real button a step asks for. It lies
 * over the page without taking a click, so the player presses the button
 * itself: Foundry's own Tours darken the screen and would stop that press.
 */

const RING_CLASS = "stonetop-tutorial-ring";

/** How far outside the button the ring stands, in pixels. */
const MARGIN = 4;

/** How long a ring stays if nothing takes it away, in milliseconds. */
const LINGER = 12000;

/** @type {{element: HTMLElement, frame: number|null, timer: number|null}|null} */
let shown = null;

/** Take the ring away. */
export function clearRing() {
	if (!shown) return;
	if (shown.frame !== null) cancelAnimationFrame(shown.frame);
	if (shown.timer !== null) clearTimeout(shown.timer);
	shown.element.remove();
	shown = null;
}

/**
 * Where the ring lies round a box, in whole pixels so its line stays crisp.
 * @param {{left: number, top: number, width: number, height: number}} box
 * @returns {{left: number, top: number, width: number, height: number}}
 */
export function ringBox(box) {
	const left = Math.round(box.left) - MARGIN;
	const top = Math.round(box.top) - MARGIN;
	return { left, top, width: Math.round(box.left + box.width) + MARGIN - left, height: Math.round(box.top + box.height) + MARGIN - top };
}

/**
 * Ring an element, following it as its window is dragged or its page
 * scrolls, until it leaves the page, another is ringed, or a while passes.
 * @param {HTMLElement} target
 * @returns {HTMLElement} The ring.
 */
export function ringAround(target) {
	clearRing();
	target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
	const element = document.createElement("div");
	element.className = RING_CLASS;
	element.setAttribute("aria-hidden", "true");
	document.body.append(element);
	const ring = { element, frame: null, timer: setTimeout(clearRing, LINGER) };
	shown = ring;
	const place = () => {
		if (shown !== ring) return;
		const box = target.getBoundingClientRect();
		// Gone from the page, or folded away with its window: nothing left to point at.
		if (!target.isConnected || (!box.width && !box.height)) return clearRing();
		const { left, top, width, height } = ringBox(box);
		Object.assign(element.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
		ring.frame = requestAnimationFrame(place);
	};
	place();
	return element;
}
