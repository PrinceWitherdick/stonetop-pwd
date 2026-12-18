// How the window's board LOOKS, read off the stylesheet, for the canvas to draw with.
//
// THE STYLESHEET STAYS THE ONE ANSWER. Every colour, stroke width, dash pattern and type size on a
// board is decided in styles/relationship-map.css, per theme, under the high-contrast skin, and under
// the reader's own weight dials. Copying those numbers into script would be a second answer to drift
// from: the next retuned ink, or the next rule the accessibility skin adds, would reach the window
// and not the Scene. So this builds a hidden copy of the board's own markup, wearing the classes the
// window wears, and asks the browser what it computed. The canvas paints what it is told here.
//
// READ ONCE PER LOOK, and cached by everything that can change the answer (the theme, the skin, the
// weights). A board repaints on every remote edit; the stylesheet does not change between those.

import { RELMAP_HEAD_PX } from "../utils/relmap-geometry.js";
import { RELMAP_INKS } from "../relmap/relmap-store.js";
import { boardGrounds, parseColourAlpha } from "../relmap/relmap-ink.js";
import { RELMAP_WEIGHTS, boardRootStyle, weightScales } from "../relmap/relmap-weights.js";

/**
 * One CSS colour as `{color, alpha}`, `color` a 0xRRGGBB number: whatever `parseColourAlpha` reads,
 * and `transparent`/`none`. Anything else is null.
 */
export function cssColour(value) {
	const said = String(value ?? "").trim().toLowerCase();
	if (!said || said === "none") return null;
	if (said === "transparent") return { color: 0, alpha: 0 };
	// Read by the one colour reader the window uses too (`parseColourAlpha`), packed for PIXI.
	const read = parseColourAlpha(said);
	if (!read) return null;
	const [r, g, b] = read.rgb.map(clamp255);
	return { color: (r << 16) | (g << 8) | b, alpha: read.alpha };
}

const clamp255 = v => Math.round(Math.min(255, Math.max(0, v)));

/** The first number in a computed value, or NaN. */
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/i;
const firstNumber = value => {
	const m = String(value ?? "").match(NUMBER);
	return m ? Number(m[0]) : NaN;
};

/**
 * A computed length as a number of pixels; `fallback` for anything else.
 *
 * ⚠ NOT ALWAYS A BARE `3.5px`. A length the stylesheet works out from custom properties can come back
 * still wrapped, `calc(5px)`, and `parseFloat` reads that as nothing at all: every lit line would have
 * been drawn at the resting width and every broken one whole.
 */
export function cssPx(value, fallback = 0) {
	const n = firstNumber(value);
	return Number.isFinite(n) ? n : fallback;
}

/** A computed `opacity` as a number, `fallback` where it is none. */
function cssOpacity(value, fallback = 1) {
	const n = Number.parseFloat(value);
	return Number.isFinite(n) ? n : fallback;
}

/** `read` asked once per set of arguments, its answer kept: every lazily read look below. */
function memo(read) {
	const cache = new Map();
	return (...args) => {
		const key = args.join("|");
		if (!cache.has(key)) cache.set(key, read(...args));
		return cache.get(key);
	};
}

/** A computed `stroke-dasharray` as numbers, or null for a whole stroke. */
export function cssDashes(value) {
	const said = String(value ?? "").trim();
	if (!said || said === "none") return null;
	// Split at the commas between marks, or the spaces where there are none, and never inside a
	// `calc()`, which is how a pattern built from custom properties comes back.
	const parts = said.includes(",") ? said.split(",") : said.split(/\s+(?![^(]*\))/);
	const marks = parts.map(firstNumber).filter(Number.isFinite);
	if (!marks.length || marks.every(n => n <= 0)) return null;
	// An odd list is repeated, as SVG does, so marks and gaps alternate the way it painted them.
	return marks.length % 2 ? [...marks, ...marks] : marks;
}

/** What a font's computed style says, as a PIXI text style can take it. */
function fontOf(style) {
	return {
		fontFamily: style.fontFamily,
		fontSize: cssPx(style.fontSize, 16),
		fontWeight: style.fontWeight,
		fontStyle: style.fontStyle,
		fontVariant: style.fontVariantCaps === "small-caps" || style.fontVariant === "small-caps" ? "small-caps" : "normal",
		letterSpacing: style.letterSpacing === "normal" ? 0 : cssPx(style.letterSpacing, 0),
		color: cssColour(style.color ?? style.fill),
	};
}

/** The CSS `font` shorthand a 2D canvas measures in, for one `fontOf`. */
export function fontString(font, px = font.fontSize) {
	const variant = font.fontVariant === "small-caps" ? "small-caps " : "";
	return `${font.fontStyle} ${variant}${font.fontWeight} ${px}px ${font.fontFamily}`;
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** The palette's classes, which this system wears on the document root (settings.js#applySheetContrast). */
const PALETTE_CLASSES = ["stonetop-dark", "stonetop-slate", "stonetop-high-contrast"];

/**
 * The classes the board's look is read under: the map window's own, and the palette the reader has on.
 *
 * ⚠ THE PALETTE IS ON THE DOCUMENT ROOT, NOT ON THE WINDOW. A Stonetop window does not carry its theme
 * (core holds every AppV1 window to `theme-light`, and the system's own Lamplit, Slate and high-contrast
 * palettes hang off `<html>`), so the hidden copy appended to the page already reads in the reader's
 * palette. They are named here as well because this list is the cache key (`styleKey`): a palette
 * changed is a look to read again.
 */
export function boardLookClasses(root = globalThis.document?.documentElement ?? null) {
	return ["stonetop", "stonetop-relmap-app", ...PALETTE_CLASSES.filter(cls => root?.classList?.contains?.(cls))];
}

/**
 * Read the board's look off the stylesheet, for one reader.
 *
 * @param {Document} doc  the document whose stylesheet the module's CSS is in.
 * @param {object} [opts]
 * @param {object} [opts.scales]  the reader's weights (`weightScales`).
 * @param {string[]} [opts.classes]  the window's root classes, palette included (`boardLookClasses`).
 * @returns {object|null}  null where there is no document to ask.
 */
export function readBoardStyle(doc = globalThis.document, {
	scales = weightScales(), classes = boardLookClasses(doc?.documentElement),
} = {}) {
	if (!doc?.createElement || !doc.defaultView?.getComputedStyle) return null;
	const view = doc.defaultView;
	const root = doc.createElement("div");
	root.className = classes.join(" ");
	root.setAttribute("aria-hidden", "true");
	root.style.cssText = `${boardRootStyle(scales)};position:fixed;left:-20000px;top:0;width:1200px;height:900px;`
		+ "visibility:hidden;pointer-events:none;contain:strict;";
	const map = doc.createElement("div");
	map.className = "stonetop-relmap";
	const board = doc.createElement("div");
	board.className = "stonetop-relmap-board";
	map.append(board);
	root.append(map);
	doc.body.append(root);
	// ⚠ THE COPY STAYS IN THE DOCUMENT FOR AS LONG AS THE LOOK IS USED. Most of what is read here is read
	// LAZILY -- an ink nobody has used yet, a colour the table typed, a chip's icon -- and a detached
	// element computes no style at all. Whoever holds the look calls `dispose` when they let it go.
	try {
		const out = readFrom({ doc, view, root, map, board, scales });
		// The two tones a colour of the table's own is kept legible on, read the way the window reads
		// them (`boardGrounds`), so both views pick the same tone for it.
		out.grounds = boardGrounds(root);
		out.dispose = () => root.remove();
		return out;
	} catch (err) {
		root.remove();
		throw err;
	}
}

function readFrom({ doc, view, root, map, board, scales }) {
	const css = el => view.getComputedStyle(el);
	const add = (parent, tag, cls, ns = null) => {
		const el = ns ? doc.createElementNS(ns, tag) : doc.createElement(tag);
		el.setAttribute("class", cls);
		parent.append(el);
		return el;
	};
	const svg = cls => add(board, "svg", cls, SVG_NS);

	// ── Tokens, resolved by the browser into colours it can name ──
	const swatch = add(root, "span", "");
	// A token by name, or a colour written in them (the face's rim is the ink at a third of its weight).
	const token = name => {
		swatch.style.color = name.startsWith("--") ? `var(${name})` : name;
		return cssColour(css(swatch).color);
	};
	// ⚠ THIS SYSTEM'S TOKENS, which are the window's: the page the board is drawn on (`--st-page`), the
	// panel the bars sit on, and the inks the lines are drawn in (`--st-relmap-ink-<key>`).
	const out = {
		scales,
		page: token("--st-page"),
		panel: token("--stonetop-bg"),
		text: token("--st-text-body"),
		quiet: token("--st-text-muted"),
		rim: token("rgb(var(--st-ink-rgb) / 0.35)"),
		ruleStrong: token("--st-card-rule"),
		inks: Object.fromEntries(RELMAP_INKS.map(key => [key, token(`--st-relmap-ink-${key}`)])),
	};

	// ── Lines: every ink, every stroke, at rest, lit and dimmed ──
	const lines = svg("stonetop-relmap-lines");
	const linePath = add(lines, "path", "stonetop-relmap-line", SVG_NS);
	out.line = memo((inkKey, inkHex = "", dash = "", state = "rest") => {
		map.classList.toggle("is-lit", state !== "rest");
		linePath.setAttribute("class", `stonetop-relmap-line stonetop-relmap-line--${inkKey}${dash ? ` is-${dash}` : ""}${state === "lit" ? " is-lit" : ""}`);
		linePath.style.setProperty("--relmap-ink-raw", inkHex || "");
		const s = css(linePath);
		const said = {
			colour: cssColour(s.stroke) ?? out.inks.slate,
			width: cssPx(s.strokeWidth, 3.5),
			dashes: cssDashes(s.strokeDasharray),
			opacity: cssOpacity(s.opacity),
		};
		map.classList.remove("is-lit");
		return said;
	});

	// ── Arrowheads ──
	const headBox = add(board, "svg", "stonetop-relmap-head stonetop-relmap-head--slate", SVG_NS);
	const headPath = add(headBox, "path", "", SVG_NS);
	out.head = memo((inkKey, inkHex = "", dimmed = false) => {
		map.classList.toggle("is-lit", dimmed);
		headBox.setAttribute("class", `stonetop-relmap-head stonetop-relmap-head--${inkKey}`);
		headBox.style.setProperty("--relmap-ink-raw", inkHex || "");
		const said = {
			colour: cssColour(css(headPath).fill) ?? out.inks.slate,
			size: cssPx(css(headBox).width, RELMAP_HEAD_PX * scales.head),
			opacity: cssOpacity(css(headBox).opacity),
		};
		map.classList.remove("is-lit");
		return said;
	});

	// ── Captions, and the layer they sit in while a person is lit ──
	const labels = svg("stonetop-relmap-labels");
	const words = add(add(labels, "g", "stonetop-relmap-label", SVG_NS), "text", "stonetop-relmap-label-text", SVG_NS);
	words.textContent = "Ag";
	const wordsCss = css(words);
	out.caption = {
		...fontOf(wordsCss),
		fill: cssColour(wordsCss.fill) ?? out.text,
		halo: cssColour(wordsCss.stroke) ?? out.page,
		haloPx: cssPx(wordsCss.strokeWidth, 3),
	};
	map.classList.add("is-lit");
	out.captionsDimmed = cssOpacity(css(labels).opacity, 0.25);
	map.classList.remove("is-lit");
	const lit = svg("stonetop-relmap-labels-lit");
	const litWords = add(add(lit, "g", "stonetop-relmap-label", SVG_NS), "text", "stonetop-relmap-label-text", SVG_NS);
	out.captionLitWeight = css(litWords).fontWeight;

	// ── A person: the face, the plate of words, the chips ──
	const node = add(board, "div", "stonetop-relmap-node");
	const face = add(node, "button", "stonetop-relmap-face");
	const faceCss = css(face);
	out.face = {
		size: cssPx(faceCss.width, 72),
		rimPx: cssPx(faceCss.borderTopWidth, 3),
		rim: cssColour(faceCss.borderTopColor) ?? out.rim,
		ground: cssColour(faceCss.backgroundColor) ?? out.panel,
	};
	const glyph = add(add(face, "span", "stonetop-relmap-portrait"), "i", "fas fa-user");
	out.faceGlyph = { ...glyphOf(view, glyph), size: cssPx(css(glyph).fontSize, 28), colour: cssColour(css(glyph).color) ?? out.quiet };
	node.classList.add("is-missing");
	const missing = css(face);
	out.missing = {
		opacity: Number.parseFloat(missing.opacity) || 0.75,
		dashed: missing.borderTopStyle === "dashed",
	};
	node.classList.remove("is-missing");

	// ── The link handle the window hangs on a face's corner, and the reach round it ──
	// Its middle is read off the face's: the node is the face's box, and the handle hangs `top`/`right`
	// off it. The reach is its `::before` pad, which hangs off the padding box, inside the border.
	const handle = add(node, "button", "stonetop-relmap-handle");
	const linkIcon = add(handle, "i", "fas fa-link");
	const handleCss = css(handle);
	const handleSize = cssPx(handleCss.width, 30);
	const handleBorder = cssPx(handleCss.borderTopWidth, 1);
	const faceR = out.face.size / 2;
	out.handle = {
		size: handleSize,
		dx: faceR - cssPx(handleCss.right, -12) - handleSize / 2,
		dy: -(faceR - cssPx(handleCss.top, -12) - handleSize / 2),
		reach: handleSize / 2 - handleBorder - cssPx(view.getComputedStyle(handle, "::before").top, -6),
		borderPx: handleBorder,
		border: cssColour(handleCss.borderTopColor) ?? out.ruleStrong,
		ground: cssColour(handleCss.backgroundColor) ?? out.panel,
		glyph: {
			...glyphOf(view, linkIcon),
			size: cssPx(css(linkIcon).fontSize, 14),
			colour: cssColour(css(linkIcon).color) ?? out.text,
		},
	};
	handle.remove();

	const plate = add(node, "div", "stonetop-relmap-plate");
	const name = add(plate, "span", "stonetop-relmap-name");
	name.textContent = "Ag";
	const nameCss = css(name);
	out.name = {
		...fontOf(nameCss),
		lineHeight: cssPx(nameCss.lineHeight, 21),
		padX: cssPx(nameCss.paddingLeft, 4),
		maxW: cssPx(nameCss.maxWidth, 126),
		radius: cssPx(nameCss.borderTopLeftRadius, 3),
		ground: cssColour(nameCss.backgroundColor) ?? out.page,
		gap: cssPx(css(plate).marginTop, 2),
	};
	const under = add(plate, "div", "stonetop-relmap-under");
	out.underGap = cssPx(css(under).marginTop, 1);
	const sub = add(under, "span", "stonetop-relmap-subtitle");
	const subWords = add(sub, "span", "stonetop-relmap-subtitle-words");
	subWords.textContent = "Ag";
	const subCss = css(sub);
	out.subtitle = {
		...fontOf(subCss),
		lineHeight: cssPx(subCss.lineHeight, 18),
		padX: cssPx(subCss.paddingLeft, 4.55),
		maxW: cssPx(subCss.maxWidth, 156),
		radius: cssPx(subCss.borderTopLeftRadius, 3),
		ground: cssColour(subCss.backgroundColor) ?? out.page,
	};
	sub.classList.add("is-upright");
	out.subtitle.uprightStyle = css(sub).fontStyle;
	sub.classList.remove("is-upright");

	const chips = add(under, "div", "stonetop-relmap-chips");
	out.chipGap = cssPx(css(chips).rowGap, 3);
	const row = add(chips, "div", "stonetop-relmap-chip-row");
	const chip = add(row, "span", "stonetop-relmap-chip stonetop-relmap-ink--slate");
	const chipText = add(chip, "span", "stonetop-relmap-chip-text");
	chipText.textContent = "AG";
	const chipCss = css(chip);
	out.chip = {
		...fontOf(chipCss),
		height: cssPx(chipCss.height, 20),
		padX: cssPx(chipCss.paddingLeft, 7),
		borderPx: cssPx(chipCss.borderTopWidth, 1),
		maxW: cssPx(chipCss.maxWidth, 200),
	};
	out.chipInk = memo((inkKey, inkHex = "") => {
		chip.setAttribute("class", `stonetop-relmap-chip stonetop-relmap-ink--${inkKey}`);
		chip.style.setProperty("--relmap-ink-raw", inkHex || "");
		const s = css(chip);
		return {
			border: cssColour(s.borderTopColor) ?? out.inks.slate,
			ground: cssColour(s.backgroundColor) ?? out.page,
			text: cssColour(s.color) ?? out.text,
			dashed: false,
		};
	});
	const icon = add(chip, "i", "fas fa-skull");
	out.chipIconGap = cssPx(css(icon).marginRight, 4);
	out.glyph = iconClass => {
		icon.setAttribute("class", `fas ${iconClass}`);
		return { ...glyphOf(view, icon), size: cssPx(css(icon).fontSize, out.chip.fontSize) };
	};
	chip.setAttribute("class", "stonetop-relmap-chip stonetop-relmap-chip--more");
	const moreCss = css(chip);
	out.chipMore = {
		border: cssColour(moreCss.borderTopColor) ?? out.ruleStrong,
		ground: cssColour(moreCss.backgroundColor) ?? out.page,
		text: cssColour(moreCss.color) ?? out.text,
		dashed: moreCss.borderTopStyle === "dashed",
	};

	// ── Groups ──
	const groups = svg("stonetop-relmap-groups");
	const group = add(groups, "g", "stonetop-relmap-group stonetop-relmap-ink--slate stonetop-relmap-line--slate", SVG_NS);
	const fill = add(group, "path", "stonetop-relmap-group-fill", SVG_NS);
	const outline = add(group, "path", "stonetop-relmap-group-line", SVG_NS);
	out.group = memo((inkKey, inkHex = "", dashed = false) => {
		group.setAttribute("class", `stonetop-relmap-group stonetop-relmap-ink--${inkKey} stonetop-relmap-line--${inkKey}${dashed ? " is-dashed" : ""}`);
		group.style.setProperty("--relmap-ink-raw", inkHex || "");
		const o = css(outline);
		return {
			fill: cssColour(css(fill).fill),
			colour: cssColour(o.stroke) ?? out.inks.slate,
			width: cssPx(o.strokeWidth, 2.5),
			dashes: cssDashes(o.strokeDasharray),
		};
	});
	const groupName = add(board, "div", "stonetop-relmap-group-name stonetop-relmap-ink--slate");
	const tab = add(groupName, "span", "stonetop-relmap-group-tab");
	const groupWords = add(groupName, "span", "stonetop-relmap-group-words");
	groupWords.textContent = "Ag";
	const gnCss = css(groupName);
	out.groupName = {
		...fontOf(gnCss),
		padX: cssPx(gnCss.paddingLeft, 7),
		padY: cssPx(gnCss.paddingTop, 1.3),
		lineHeight: cssPx(gnCss.lineHeight, 22.4),
		gap: cssPx(gnCss.columnGap, 5.6),
		maxW: cssPx(gnCss.maxWidth, 220),
		radius: cssPx(gnCss.borderTopLeftRadius, 3),
		ground: cssColour(gnCss.backgroundColor) ?? out.page,
		tab: cssPx(css(tab).width, 10.4),
		tabRadius: cssPx(css(tab).borderTopLeftRadius, 2),
	};
	groupName.classList.add("is-unnamed");
	const unnamed = css(groupWords);
	out.groupName.unnamed = {
		fontStyle: unnamed.fontStyle,
		fontWeight: unnamed.fontWeight,
		fontVariant: unnamed.fontVariantCaps === "small-caps" ? "small-caps" : "normal",
		color: cssColour(unnamed.color) ?? out.quiet,
	};
	out.groupTab = memo((inkKey, inkHex = "") => {
		groupName.setAttribute("class", `stonetop-relmap-group-name stonetop-relmap-ink--${inkKey}`);
		groupName.style.setProperty("--relmap-ink-raw", inkHex || "");
		return cssColour(css(tab).backgroundColor) ?? out.inks.slate;
	});
	return out;
}

/** A Font Awesome icon's glyph, read the way the browser draws it: its `::before` and its face. */
function glyphOf(view, el) {
	const before = view.getComputedStyle(el, "::before");
	// The first quoted string: `content` may carry alternative text after it (`"\\f54c" / ""`), which
	// is how the icon set keeps a glyph from being read aloud.
	const quoted = String(before?.content ?? "").match(/^(["'])((?:\\.|(?!\1).)*)\1/);
	const char = quoted ? quoted[2].replace(/\\(.)/g, "$1") : "";
	const style = view.getComputedStyle(el);
	return { char, fontFamily: before?.fontFamily || style.fontFamily, fontWeight: before?.fontWeight || style.fontWeight };
}

/** A cache key for everything that changes what `readBoardStyle` would read. */
export function styleKey(classes = boardLookClasses(), scales = weightScales()) {
	return `${classes.join(" ")}|${RELMAP_WEIGHTS.map(key => scales[key]).join(",")}`;
}
