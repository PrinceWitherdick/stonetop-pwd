// A hover's tooltip over a Scene's board, shown by core's own tooltip (`game.tooltip`), so it looks and
// reads like every other tooltip at the table and like the map window's.
//
// ⚠ CORE'S TOOLTIP HANGS OFF AN ELEMENT, and nothing drawn on a canvas is one. So the tip hangs off an
// anchor of its own: an empty box, laid over the face, caption or group name rested on, in the
// viewport's CSS pixels, that nobody can see or press.
//
// ⚠ AND CORE WAITS ONLY ON ITS OWN ELEMENTS. A `data-tooltip` hovered waits `TOOLTIP_ACTIVATION_MS`
// before it shows, but `activate` shows at once: a tip shown by `activate` would flicker up under every
// face the pointer crossed. So this waits as core does, for as long, and, as in core, a tip already up
// moves to the next thing at once.
//
// SET AS TEXT, never HTML: a name, a label or a caption is whatever somebody at the table typed (the
// window's `data-tooltip-text`, for the same reason).

/** How long the pointer rests before a tip shows, where core does not say: core's own wait. */
const TIP_WAIT_MS = 500;

export class CanvasTip {
	/**
	 * @param {object} [seams]  what the tests stand in for.
	 * @param {() => object|null} [seams.tooltip]  core's TooltipManager.
	 * @param {() => Document|null} [seams.doc]  the page the anchor is put on.
	 */
	constructor({ tooltip = () => globalThis.game?.tooltip ?? null, doc = () => globalThis.document ?? null } = {}) {
		this._tooltip = tooltip;
		this._doc = doc;
		this._anchor = null;
		this._key = null;
		this._wait = null;
	}

	/** Is this tip the one core is showing now? */
	get isUp() {
		const tip = this._tooltip();
		return !!this._anchor && tip?.element === this._anchor;
	}

	/**
	 * Rest on something: its tip shows after core's wait, or at once where a tip of this board is already
	 * up. The same thing rested on again leaves the tip as it is.
	 *
	 * @param {string} key  what is rested on ("face:a"), to tell one hover from the next.
	 * @param {string} text  what the tip says.
	 * @param {() => {left: number, top: number, width: number, height: number}|null} boxOf  where it is on
	 *        the screen, asked when the tip shows (it may have moved during the wait).
	 */
	show(key, text, boxOf) {
		if (!key || !text) { this.hide(); return; }
		if (key === this._key && (this._wait || this.isUp)) return;
		const tip = this._tooltip();
		if (!tip?.activate) return;
		this._key = key;
		this._clearWait();
		const go = () => {
			this._wait = null;
			const anchor = this._anchorAt(boxOf?.());
			if (!anchor) { this._key = null; return; }
			tip.activate(anchor, { text });
		};
		if (this.isUp) { go(); return; }
		const ms = Number(tip.constructor?.TOOLTIP_ACTIVATION_MS);
		this._wait = setTimeout(go, ms >= 0 ? ms : TIP_WAIT_MS);
	}

	/** Nothing rested on: no tip, and none on its way. A tip core is showing for anything else is left. */
	hide() {
		this._clearWait();
		this._key = null;
		if (this.isUp) this._tooltip()?.deactivate?.();
	}

	/** The board is gone: no tip, and the anchor off the page. */
	destroy() {
		this.hide();
		this._anchor?.remove?.();
		this._anchor = null;
	}

	_clearWait() {
		if (this._wait) clearTimeout(this._wait);
		this._wait = null;
	}

	/** The anchor, laid over `box`; null for a box of no size or nowhere to put it. */
	_anchorAt(box) {
		if (!box || !(box.width > 0) || !(box.height > 0)) return null;
		const doc = this._doc();
		if (!doc?.body) return null;
		if (!this._anchor?.isConnected) {
			this._anchor?.remove?.();
			const anchor = doc.createElement("div");
			anchor.className = "stonetop-relmap-canvas-tip";
			anchor.setAttribute("aria-hidden", "true");
			Object.assign(anchor.style, { position: "fixed", pointerEvents: "none", visibility: "hidden" });
			doc.body.append(anchor);
			this._anchor = anchor;
		}
		Object.assign(this._anchor.style, {
			left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
		});
		return this._anchor;
	}
}
