// ONE TAG CHIP ("Dead", "Noble") as the relationship map draws it, for the places that build it in
// script: the person bar's row of worn chips. The board draws the same pill from its template
// (templates/dialogs/partials/relationship-map-board.hbs), and a test holds the two to the same markup.

import { inkPaint } from "../relmap/relmap-ink.js";
import { isChipImage, readChipIcon } from "../relmap/relmap-store.js";
import { escHtml } from "./strings.js";

/** Escaped as the template escapes it, so a name with an apostrophe comes out the same both ways. */
export const esc = v => globalThis.Handlebars?.escapeExpression?.(String(v ?? "")) ?? escHtml(v);

/** What a pill needs to be drawn: its words, its icon, and its ink as a class and an inline colour. */
export function chipPaint(chip) {
	const { inkKey, inkHex } = inkPaint(chip?.ink ?? "");
	return { id: chip?.id ?? "", name: chip?.name ?? "", icon: chip?.icon ?? "", inkKey, inkHex };
}

/**
 * A chip's icon as markup: its glyph, or its own image drawn as a mask in the chip's colour (see
 * relmap-store.js `isChipImage`), or "" for none.
 *
 * The image's address is written on the element's own style and not handed through a custom property:
 * a relative `url()` in a custom property is resolved against the STYLESHEET that reads it, which is
 * this system's, and "worlds/…/sigil.webp" would be looked for under systems/…/styles/.
 */
export function chipIconHtml(value) {
	// Through the store's own gate, whoever handed it over: what is drawn is what could have been stored.
	const icon = readChipIcon(value);
	if (!icon) return "";
	if (isChipImage(icon)) {
		const url = `url("${icon}")`;
		return `<i class="stonetop-relmap-chip-img" style="${esc(`-webkit-mask-image:${url};mask-image:${url}`)}" aria-hidden="true"></i>`;
	}
	return `<i class="fas ${esc(icon)}" aria-hidden="true"></i>`;
}

/**
 * The pill's markup. A `<span>` on the board; the person bar makes it a `<button>` and adds its own
 * attributes (`attrs`, already escaped) after the class.
 *
 * @param {{name: string, icon?: string, inkKey: string, inkHex?: string}} paint  from `chipPaint`.
 */
export function chipPillHtml(paint, { tag = "span", attrs = "" } = {}) {
	const style = paint.inkHex ? ` style="--relmap-ink-raw:${esc(paint.inkHex)}"` : "";
	const icon = chipIconHtml(paint.icon);
	// No tooltip: the pill says its own name, and the face's tooltip lists every chip the person wears.
	return `<${tag} class="stonetop-relmap-chip stonetop-relmap-ink--${esc(paint.inkKey)}"${attrs}${style}>${icon}`
		+ `<span class="stonetop-relmap-chip-text">${esc(paint.name)}</span></${tag}>`;
}
