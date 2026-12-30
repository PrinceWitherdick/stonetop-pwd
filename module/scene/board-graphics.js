// One board of a map drawn with PIXI, for the Scene: groups, lines, arrowheads, captions and people.
//
// IT DRAWS WHAT IT IS GIVEN. Where everything goes comes from module/scene/board-plan.js, which asks
// the same geometry the window does; how it looks comes from module/scene/board-style.js, which asks
// the window's own stylesheet. What is left here is turning those two into display objects, and the
// handful of things a canvas has to do differently from the page:
//
//  • EVERYTHING IS IN BOARD PIXELS, STROKES INCLUDED, and scales with the board. The window's lines
//    carry `vector-effect: non-scaling-stroke`, but what that cancels is the line layer's own stretched
//    viewBox, not the zoom: the window zooms by scaling the whole board with CSS, and a line 3.5 board
//    pixels wide is measured at about 4 screen pixels at 0.69x and 6 at 1.75x. So the canvas draws it
//    3.5 board pixels wide too, and the two match at every zoom.
//  • WORDS ARE CENTRED ON THEIR CAPITALS, never on their line box (`capPivot`).
//  • TYPE IS RE-RASTERED WHEN THE ZOOM SETTLES, at a resolution that keeps it sharp at that zoom.
//  • TYPE IS KEPT BETWEEN PAINTS. Setting a word is a canvas fill and a texture upload, so a repaint
//    takes up every word the last one set that it sets again (`text`), a repaint that only moves people
//    moves what is drawn (`relayout`), and the lit captions and the link handle are made once and shown.
//    Guarded in tests/scene/board-layer.test.js ("a repaint that keeps what it can").
//
// THE LAYERS ARE THE WINDOW'S, in the window's order: outlines under everything, then the lines, the
// arrowheads, the captions, the groups' names, the people, and last the lit person's captions again.

import { ROUTE_HEAD_POINTS } from "../utils/route-path.js";
import { RELMAP_PLATE_GAP_PX, RELMAP_SUBTITLE_LINES_MAX, groupCorners } from "../utils/relmap-geometry.js";
import { loadChipImage } from "../utils/chip-image.js";
import { fitCaption } from "../utils/relmap-edges.js";
import { measuringContext } from "../utils/measuring-canvas.js";
import { fontString } from "./board-style.js";
import { growBox, litLines, planExtent } from "./board-plan.js";
import { runAt } from "./board-hits.js";

/** How finely a dashed curve or outline is cut, in board pixels per piece. */
const DASH_STEP_PX = 1.5;

/** How many measured widths a board keeps before it starts again. */
const MEASURED_MAX = 5000;

/** The resolutions type is rastered at, by the zoom it is seen at. Stepped, so a small zoom does not
 * re-raster every word on the board. */
const TEXT_RESOLUTIONS = [1, 2, 3, 4];

/**
 * How long a zoom has to rest before type is rastered for it (`setZoom`). Setting every word on a board
 * again is one frame of 15 to 75ms, and a zoom from far out to close up crosses the steps one after
 * another: done at each, it stuttered, and every raster but the last was thrown away.
 */
const TYPE_REST_MS = 200;

/**
 * A fill drawn with its edge smoothed (`beginFill`'s third argument, on SmoothGraphics).
 *
 * ⚠ CORE DRAWS ITS CANVAS WITH ANTIALIASING OFF (Canvas#createApplication, `antialias: false`, v13 and
 * v14 alike), and leaves the smoothing to `PIXI.smooth.SmoothGraphics`, which it also puts in place of
 * `PIXI.Graphics` at load (canvas/extensions/graphics-extension.mjs). That smooths every STROKE, but a
 * FILL only where it is asked to be, so every face, chip, arrowhead and group's ground was stair-
 * stepped round its edge. A texture fill, or one with a hole, is never smoothed (SmoothGraphicsGeometry
 * `fillAA`): a portrait's edge is tucked under its rim instead (`_paintPortrait`).
 */
const SMOOTH = true;

/**
 * A new SmoothGraphics, named rather than reached through `PIXI.Graphics`, which is only SmoothGraphics
 * because core swapped it in and which another module could swap again. Plain Graphics where a core
 * has no `PIXI.smooth` at all.
 */
function smoothGraphics() {
	const Smooth = globalThis.PIXI?.smooth?.SmoothGraphics ?? PIXI.Graphics;
	return new Smooth();
}

/** The fewest and the most pixels a side a chip's picture is rastered at (`_tinted`). */
const CHIP_RASTER_MIN = 32;
const CHIP_RASTER_MAX = 256;

/**
 * A chip's picture as a silhouette in one colour, on a square canvas `px` a side: the picture fitted
 * into it whole (its own proportions, as `object-fit: contain`), and every pixel it covers painted in
 * the colour at the picture's own alpha. The window's `mask-image` chip, in 2D.
 *
 * ⚠ AT THE SIZE THE CHIP NEEDS, NOT THE PICTURE'S. A 4096-pixel sigil baked at its own size was 64 MB
 * of texture per colour it was worn in, for a mark eleven board pixels across.
 *
 * @returns {HTMLCanvasElement|null}  null where the picture cannot be drawn.
 */
export function chipSilhouette(img, px, colour) {
	const canvas = globalThis.document?.createElement?.("canvas");
	const ctx = canvas?.getContext?.("2d");
	if (!img || !ctx || !(px > 0)) return null;
	canvas.width = px;
	canvas.height = px;
	const w = img.naturalWidth || img.width || 0;
	const h = img.naturalHeight || img.height || 0;
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "high";
	try {
		// A picture that cannot say how big it is (an SVG with no size, on some browsers) is laid square.
		if (w > 0 && h > 0) {
			const s = Math.min(px / w, px / h);
			ctx.drawImage(img, (px - w * s) / 2, (px - h * s) / 2, w * s, h * s);
		} else {
			ctx.drawImage(img, 0, 0, px, px);
		}
	} catch (_) {
		return null;
	}
	const r = (colour.color >> 16) & 255;
	const g = (colour.color >> 8) & 255;
	const b = colour.color & 255;
	ctx.globalCompositeOperation = "source-in";
	ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${colour.alpha ?? 1})`;
	ctx.fillRect(0, 0, px, px);
	return canvas;
}

/**
 * How many pixels a side a chip's picture `size` board pixels across is rastered at, for `zoom`: the
 * next power of two up, within bounds.
 *
 * ⚠ STEPPED, NEVER THE EXACT SIZE. The zoom it is asked for follows the sheet's scale on the canvas,
 * which changes with every person who stands a little further out; at the exact size, each of those
 * baked every chip's picture again (`_tinted`). Guarded in tests/scene/board-layer.test.js ("a chip's
 * own picture").
 */
export function chipRasterPx(size, zoom) {
	const want = Math.ceil(size * (zoom > 0 ? zoom : 1));
	const step = 2 ** Math.ceil(Math.log2(Math.max(1, want)));
	return Math.min(CHIP_RASTER_MAX, Math.max(CHIP_RASTER_MIN, step));
}

/** A plan's groups or lines split by a drag's carried ids (`beginMoving`): [still, carried]. */
function splitMoving(list, moving) {
	if (!moving) return [list, []];
	const still = [];
	const carried = [];
	for (const item of list) (moving.has(item.id) ? carried : still).push(item);
	return [still, carried];
}

/** A quadratic as a polyline fine enough for `step` board pixels a piece. */
function flatten(q, step) {
	const rough = Math.hypot(q.control.x - q.from.x, q.control.y - q.from.y)
		+ Math.hypot(q.to.x - q.control.x, q.to.y - q.control.y);
	const n = Math.max(2, Math.min(400, Math.ceil(rough / Math.max(0.25, step))));
	return Array.from({ length: n + 1 }, (_, i) => runAt(q, i / n));
}

/**
 * A polyline dashed by `dashes` (marks and gaps alternating, in the same units as the points), drawn
 * into `g` as one subpath per mark. The pattern carries on across the polyline's own corners, as SVG's
 * does along one path.
 */
function dashPolyline(g, points, dashes, offset = 0) {
	if (!dashes?.length) return;
	const total = dashes.reduce((sum, n) => sum + n, 0);
	if (!(total > 0)) return;
	let index = 0;
	let left = dashes[0];
	// Start part way into the pattern where asked (a closed outline is one pattern all the way round).
	for (let skip = offset % total; skip > 0;) {
		if (skip < left) { left -= skip; break; }
		skip -= left;
		index = (index + 1) % dashes.length;
		left = dashes[index];
	}
	let drawing = index % 2 === 0;
	if (drawing) g.moveTo(points[0].x, points[0].y);
	for (let i = 1; i < points.length; i++) {
		let a = points[i - 1];
		const b = points[i];
		let seg = Math.hypot(b.x - a.x, b.y - a.y);
		while (seg > 0) {
			const take = Math.min(seg, left);
			const share = take / seg;
			const p = { x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
			if (drawing) g.lineTo(p.x, p.y);
			seg -= take;
			left -= take;
			a = p;
			if (left <= 1e-6) {
				index = (index + 1) % dashes.length;
				left = dashes[index];
				drawing = index % 2 === 0;
				// A mark of zero length is a DOT, which the round cap draws: it still needs a subpath.
				if (drawing) g.moveTo(p.x, p.y);
			}
		}
	}
}

/**
 * A portrait that is a VIDEO (a .webm on an actor) held on its first frame, silent. The window shows an
 * actor's art as a still, and a board of forty playing videos would be forty decoders running for no
 * reason under the table's tokens.
 */
async function stillOf(texture) {
	const source = texture?.baseTexture?.resource?.source;
	if (!(source instanceof globalThis.HTMLVideoElement)) return texture;
	// ⚠ A COPY OF THE VIDEO, NEVER THE ONE CORE CACHED: that one is shared with anything else showing the
	// same file, a token of the same actor among them, and pausing it would freeze them too.
	const clone = await globalThis.game?.video?.cloneTexture?.(source);
	const own = clone?.baseTexture?.resource?.source;
	if (!own) return null;
	own.muted = true;
	own.loop = false;
	own.pause?.();
	return clone;
}

/** An icon's face, as a PIXI text style takes it: upright, plain, and set without tracking. */
function glyphFont(glyph) {
	return { ...glyph, fontStyle: "normal", fontVariant: "normal", letterSpacing: 0 };
}

/** How wide a PIXI.Text is set, in its own unscaled space. */
function textWidth(t) {
	return PIXI.TextMetrics.measureText(t.text, t.style).width;
}

/** One group's outline, whole, into `g`: the oval or the rounded box `group.shape` says. */
function drawOutline(g, group) {
	if (group.shape === "oval") g.drawEllipse(group.cx, group.cy, group.rx, group.ry);
	else g.drawRoundedRect(group.left, group.top, group.right - group.left, group.bottom - group.top, group.rx);
}

/** A group's name chip hung from its point: `translate(0, -50%)` for a box's, `translate(-50%, -50%)` for an oval's. */
function placeGroupName({ box, w, h }, name) {
	box.position.set(name.align === "centre" ? name.x - w / 2 : name.x, name.y - h / 2);
}

/** A caption's words at its spot on its line, turned to it. */
function placeCaption(t, { x, y, angle }) {
	t.position.set(x, y);
	t.angle = angle;
}

/** One outline as a closed polyline, in board pixels: a rounded box or an ellipse. */
function outlinePoints(group, step) {
	if (group.shape === "oval") {
		const n = Math.max(24, Math.min(360, Math.ceil((Math.PI * (group.rx + group.ry)) / Math.max(0.5, step))));
		return Array.from({ length: n + 1 }, (_, i) => {
			const a = (i / n) * Math.PI * 2 + Math.PI; // from the left, as the window's path starts
			return { x: group.cx + group.rx * Math.cos(a), y: group.cy + group.ry * Math.sin(a) };
		});
	}
	const { left, top, right, bottom } = group;
	const r = Math.max(0, Math.min(group.rx ?? 0, (right - left) / 2, (bottom - top) / 2));
	const pts = [];
	const arc = (cx, cy, from) => {
		const n = Math.max(2, Math.ceil((r * Math.PI) / 2 / Math.max(0.5, step)));
		for (let i = 0; i <= n; i++) {
			const a = from + (i / n) * (Math.PI / 2);
			pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
		}
	};
	pts.push({ x: left + r, y: top });
	pts.push({ x: right - r, y: top });
	arc(right - r, top + r, -Math.PI / 2);
	pts.push({ x: right, y: bottom - r });
	arc(right - r, bottom - r, 0);
	pts.push({ x: left + r, y: bottom });
	arc(left + r, bottom - r, Math.PI / 2);
	pts.push({ x: left, y: top + r });
	arc(left + r, top + r, Math.PI);
	return pts;
}

/**
 * Where a PIXI.Text's capitals are centred, in its own unscaled space: the pivot that puts the middle
 * of the capitals of its first line on the point the text is placed at. With `lines`, the middle of
 * the run from the first line's capitals to the last line's baseline.
 *
 * ⚠ READ OFF THE FACE, NEVER GUESSED. PIXI sets a line's baseline at half the stroke plus the face's
 * ascent (plus half the leading where a line height is set); the capital height comes off a 2D context
 * set to the same face. A pivot on the line box instead puts every word a pixel or two high.
 */
function capPivot(text, { lines = 1, lineHeight = 0, capHeight }) {
	const style = text.style;
	const metrics = PIXI.TextMetrics.measureFont(style.toFontString());
	const half = (style.strokeThickness ?? 0) / 2;
	const shift = lineHeight > metrics.fontSize ? (lineHeight - metrics.fontSize) / 2 : 0;
	const first = half + metrics.ascent + shift;
	const last = first + (lines - 1) * (lineHeight || metrics.fontSize);
	return (first - capHeight + last) / 2;
}

/**
 * The pivot that puts the middle of a one-line PIXI.Text's INK on the point it is placed at: for an
 * icon in a disc, which has no capitals to centre on and whose glyph sits anywhere in its advance.
 * The ink is read off a 2D context set to the text's own face; the baseline is where PIXI sets it
 * (`capPivot`). Where nothing can be measured, the middle of the advance and of the capitals' band.
 */
function inkPivot(text) {
	const style = text.style;
	const metrics = PIXI.TextMetrics.measureFont(style.toFontString());
	const half = (style.strokeThickness ?? 0) / 2;
	const baseline = half + metrics.ascent;
	const ctx = measuringContext(globalThis.document);
	let ink = null;
	if (ctx) {
		ctx.font = style.toFontString();
		const m = ctx.measureText(text.text);
		if (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0) ink = m;
	}
	if (!ink) return { x: half + textWidth(text) / 2, y: baseline - metrics.fontSize * 0.35 };
	return {
		x: half + (ink.actualBoundingBoxRight - ink.actualBoundingBoxLeft) / 2,
		y: baseline + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2,
	};
}

/** How far the mark on a held line or outline reaches past its stroke, each side, in screen pixels. */
const PICKED_SPREAD_PX = 5;

/** How strong that mark is. */
const PICKED_ALPHA = 0.3;

/** How big a held group's corner handles are, and how far off one a press still takes it, in screen pixels. */
const GRIP_PX = 12;
const GRIP_REACH_PX = 10;

export class BoardGraphics extends PIXI.Container {
	constructor() {
		super();
		this.eventMode = "none";
		this.interactiveChildren = false;
		this.ground = this.addChild(smoothGraphics());
		// EACH STROKE LAYER TWICE, still and moving: while somebody is carried, only their lines and the
		// groups they are in are redrawn every frame (`beginMoving`), on top of the rest standing still.
		// Their lines are the lit ones, which are drawn last anyway.
		this.groupFills = this.addChild(smoothGraphics());
		this.movingGroupFills = this.addChild(smoothGraphics());
		this.groupLines = this.addChild(smoothGraphics());
		this.movingGroupLines = this.addChild(smoothGraphics());
		// THE MARK ON WHAT A BAR IS HOLDING (`setPicked`): a wide wash of its own colour under the line or
		// outline, so the reader can see which one the bar over it belongs to.
		this.pickedMarks = this.addChild(smoothGraphics());
		this.lines = this.addChild(smoothGraphics());
		this.movingLines = this.addChild(smoothGraphics());
		this.heads = this.addChild(smoothGraphics());
		this.movingHeads = this.addChild(smoothGraphics());
		this.captions = this.addChild(new PIXI.Container());
		this.groupNames = this.addChild(new PIXI.Container());
		this.people = this.addChild(new PIXI.Container());
		this.litCaptions = this.addChild(new PIXI.Container());
		// THE LINK HANDLE on the corner of the face the pointer rests on (`setHandle`), over every face and
		// word: the window's `.stonetop-relmap-handle`, which a drag draws a line out of.
		this.handleMark = this.addChild(new PIXI.Container());
		this.handleMark.visible = false;
		// A GESTURE UNDER WAY, over everything: the line being drawn from a face, the box round a new group.
		this.gesture = this.addChild(smoothGraphics());
		/** What a bar is holding: `{edge, group, person}`, each an id or null. See `setPicked`. */
		this.picked = { edge: null, group: null, person: null };
		/** How many screen pixels one board pixel is now (`setZoom`), for marks kept one size on screen. */
		this.zoom = 1;
		/** Whether a held group shows the corners that resize it: not while Arrange is on. */
		this.gripsShown = true;
		this.plan = null;
		this.style = null;
		this.lit = null;
		/** Whose face wears the link handle, or null, and the look its disc and glyph were made in. See `setHandle`. */
		this.handle = null;
		this._handleLook = null;
		/** What a drag is carrying, `{edges, groups}` as Sets of ids, or null. See `beginMoving`. */
		this.moving = null;
		this.resolution = 2;
		/** The timer a zoom still moving waits on before type is set for it (`setZoom`), or null. */
		this._typeRest = null;
		/**
		 * The most screen pixels one board pixel is ever drawn at on this Scene (the layer's `_place`):
		 * what a chip's picture, rastered once, is rastered for.
		 */
		this.imageZoom = 4;
		/** Whether the board lays its own page tone under itself: not on a Scene with a picture of its own. */
		this.paintGround = true;
		this._capHeights = new Map();
		/** Widths `measure` has worked out, by face and words. */
		this._widths = new Map();
		/** Every picture's texture, as the promise of it, by `still|src`: loaded once per board. */
		this._textures = new Map();
		/** Every chip's picture baked as a silhouette, by colour and picture, then by size. See `_tinted`. */
		this._tints = new Map();
		/** The sizes each chip's picture was asked for in the draw under way, or null between draws. */
		this._tintsDrawn = null;
		/** The words the last paint set, put by for this one to take up again, by their look. See `text`. */
		this._spare = new Map();
		/** How many times the faces have arrived (`forgetMeasures`), and whether since the last `draw`. */
		this._faces = 0;
		this.facesArrived = false;
		/** The video copies this board made (`stillOf`), which are its own to destroy. */
		this._owned = new Set();
		this._nodes = new Map();
		this._captionTexts = new Map();
		/** The lit person's captions, by line id: made the first time a line is lit and kept until `clear`. */
		this._litTexts = new Map();
		this._groupNameBoxes = new Map();
	}

	/**
	 * Forget every width and capital height measured: a face has arrived, and they were its stand-in's.
	 *
	 * ⚠ AND EVERY WORD SET IN THE STAND-IN IS SET AGAIN. A PIXI.Text is rastered once, in whatever face
	 * the browser had then, and never again by itself: taken up by the next paint (`text`), or moved
	 * rather than drawn again (`relayout`, which the layer holds off while `facesArrived`), it would stay
	 * in the stand-in for good. So the words are keyed by which faces they were set in, and the handle
	 * is made again.
	 */
	forgetMeasures() {
		this._widths.clear();
		this._capHeights.clear();
		this._faces++;
		this.facesArrived = true;
		this._handleLook = null;
	}

	/** How tall a face's capitals are at a size, measured once per face. */
	capHeight(font, px = font.fontSize) {
		const key = fontString(font, px);
		if (!this._capHeights.has(key)) {
			const ctx = measuringContext(globalThis.document);
			let cap = px * 0.7;
			if (ctx) {
				ctx.font = key;
				const m = ctx.measureText("H");
				if (m.actualBoundingBoxAscent > 0) cap = m.actualBoundingBoxAscent;
			}
			this._capHeights.set(key, cap);
		}
		return this._capHeights.get(key);
	}

	/**
	 * How wide a run of words is set in a face, in board pixels. KEPT BETWEEN REPAINTS, by face and words:
	 * a repaint measures the same names, labels and caption cuts as the last one did.
	 */
	measure(font, text, px = font.fontSize) {
		const words = String(text ?? "");
		const face = fontString(font, px);
		const key = `${face}|${font.letterSpacing ?? 0}|${words}`;
		const known = this._widths.get(key);
		if (known !== undefined) return known;
		const ctx = measuringContext(globalThis.document);
		if (!ctx) return words.length * px * 0.55;
		ctx.font = face;
		const spacing = font.letterSpacing ? font.letterSpacing * [...words].length : 0;
		const width = ctx.measureText(words).width + spacing;
		// Bounded, for a board left open all evening while its words are rewritten.
		if (this._widths.size >= MEASURED_MAX) this._widths.clear();
		this._widths.set(key, width);
		return width;
	}

	/**
	 * A PIXI.Text in one of the board's faces, at the resolution the zoom wants: one the last paint set
	 * in the same words and look where there is one (`_putBy`), its place and turn its caller's to set.
	 */
	text(words, font, { px = font.fontSize, fill, halo = null, haloPx = 0, align = "center", lineHeight = 0, ...rest } = {}) {
		const said = String(words ?? "");
		const look = {
			fontFamily: font.fontFamily,
			fontSize: px,
			fontWeight: String(rest.fontWeight ?? font.fontWeight),
			fontStyle: rest.fontStyle ?? font.fontStyle,
			fontVariant: rest.fontVariant ?? font.fontVariant,
			letterSpacing: font.letterSpacing ?? 0,
			fill: fill?.color ?? 0,
			stroke: halo?.color ?? 0,
			strokeThickness: halo ? haloPx : 0,
			lineJoin: "round",
			align,
			padding: Math.ceil(haloPx + 2),
			...(lineHeight ? { lineHeight } : {}),
		};
		const alpha = fill && fill.alpha < 1 ? fill.alpha : 1;
		const key = JSON.stringify([said, look, alpha, this._faces]);
		const kept = this._spare.get(key)?.pop();
		const t = kept ?? new PIXI.Text(said, new PIXI.TextStyle(look));
		if (kept) {
			t.position.set(0, 0);
			t.pivot.set(0, 0);
			t.angle = 0;
		}
		t.relmapKey = key;
		t.resolution = this.resolution;
		t.alpha = alpha;
		return t;
	}

	/** One word set put by, off whatever holds it, for the next paint to take up (`text`). */
	_putBy(t) {
		if (!t || t.destroyed || t.relmapKey === undefined) return;
		t.parent?.removeChild(t);
		const same = this._spare.get(t.relmapKey);
		if (same) same.push(t);
		else this._spare.set(t.relmapKey, [t]);
	}

	/** Every word set inside `container`, at any depth, put by (`_putBy`). */
	_putByAll(container) {
		for (const child of [...(container?.children ?? [])]) {
			if (child.relmapKey !== undefined) this._putBy(child);
			else if (child.children?.length) this._putByAll(child);
		}
	}

	/** The words put by that this paint did not take up again, destroyed. */
	_dropSpare() {
		for (const same of this._spare.values()) for (const t of same) t.destroy();
		this._spare.clear();
	}

	/** Draw a whole board, with `lit`'s web lit where they are still on it. */
	draw(plan, style, { lit = null } = {}) {
		this.plan = plan;
		this.style = style;
		// Lit FROM THE START rather than drawn out and lit again: a repaint under a resting pointer drew
		// every line and head twice.
		this.lit = lit && plan.nodes.some(node => node.id === lit) ? lit : null;
		this.captions.alpha = this.lit ? style.captionsDimmed : 1;
		this.facesArrived = false;
		this._tintsDrawn = new Map();
		this._drawGround();
		this._drawGroups();
		this._drawStrokes();
		this._drawHeads();
		this._drawCaptions();
		this._drawGroupNames();
		this._drawPeople();
		this._drawLit();
		this._drawPicked();
		this._dropSpare();
		this._dropTints();
	}

	/**
	 * THE SAME BOARD IN NEW PLACES, without drawing it again: `plan` says what the drawn one says in every
	 * caption and group's name (board-plan.js `planChange`), and only where things stand, and how the
	 * people in `people` look, are new. The strokes, heads and outlines are drawn again, which are vectors
	 * and cheap; the words and faces are moved; only those people are built again. Whoever is lit stays
	 * lit, and a drag's split into still and moving layers (`beginMoving`) is over, as a `draw` ends it.
	 */
	relayout(plan, { people = [] } = {}) {
		this.plan = plan;
		this.moving = null;
		this.gesture.clear();
		const byId = new Map(plan.nodes.map(node => [node.id, node]));
		for (const id of people) if (byId.has(id)) this._rebuildPerson(byId.get(id));
		this._dropSpare();
		for (const node of plan.nodes) this._nodes.get(node.id)?.position.set(node.x, node.y);
		this._drawGround();
		this._drawGroups();
		this._drawStrokes();
		this._drawHeads();
		this._placeWords();
		this._drawLit();
		this._placeHandle();
	}

	/** Take everything this board drew off it, and put out whoever was lit. The textures are kept. */
	clear() {
		// THE WORDS PUT BY for the next paint to take up (`text`), and everything else destroyed. The lit
		// captions are put by whether or not they are up, since they are kept either way (`_drawLit`).
		for (const t of this._litTexts.values()) this._putBy(t);
		for (const layer of [this.captions, this.groupNames, this.people, this.litCaptions]) {
			this._putByAll(layer);
			for (const child of layer.removeChildren()) child.destroy({ children: true });
		}
		// The handle is kept, made for this look, and only taken off (`setHandle`).
		this.handle = null;
		this.handleMark.visible = false;
		for (const g of [
			this.ground, this.groupFills, this.groupLines, this.lines, this.heads,
			this.movingGroupFills, this.movingGroupLines, this.movingLines, this.movingHeads, this.pickedMarks,
			this.gesture,
		]) g.clear();
		this.moving = null;
		this._nodes.clear();
		this._captionTexts.clear();
		this._litTexts.clear();
		this._groupNameBoxes.clear();
		this.lit = null;
		this.captions.alpha = 1;
	}

	destroy(options) {
		clearTimeout(this._typeRest);
		this._typeRest = null;
		this.clear();
		this._dropSpare();
		this._textures.clear();
		this._tints.clear();
		// The video copies are this board's alone, and a copy left standing is a decoder and a texture
		// for as long as the page is open. Destroyed as core destroys its own (Tile, an unlinked video).
		for (const texture of this._owned) texture.baseTexture?.destroy();
		this._owned.clear();
		super.destroy(options);
	}

	/**
	 * A picture's texture, loaded ONCE PER BOARD however many people or chips show it, and however many
	 * repaints ask before it arrives: the promise is what is kept, so a second ask waits for the first.
	 * `still` holds a video on its first frame (`stillOf`), in a copy this board then owns.
	 */
	_texture(src, { still = false } = {}) {
		const key = `${still}|${src}`;
		if (!this._textures.has(key)) {
			const load = globalThis.foundry?.canvas?.loadTexture ?? globalThis.loadTexture;
			this._textures.set(key, Promise.resolve(load?.(src, { fallback: null }))
				.then(async texture => {
					if (!still) return texture ?? null;
					const own = await stillOf(texture);
					if (own && own !== texture) return this._own(own);
					return own ?? null;
				})
				.catch(() => null));
		}
		return this._textures.get(key);
	}

	/**
	 * Take a texture this board made as its own, to destroy with it, and hand it back.
	 *
	 * ⚠ ONE THAT ARRIVES AFTER THE BOARD IS GONE is destroyed at once and null handed back. A picture
	 * still loading as the Scene changed finished into a board already destroyed, whose `_owned` had
	 * been emptied for the last time, and its texture (a video's decoder, a baked chip) was never freed.
	 */
	_own(texture) {
		if (!texture) return null;
		if (this.destroyed) {
			texture.baseTexture?.destroy?.();
			return null;
		}
		this._owned.add(texture);
		return texture;
	}

	/**
	 * A chip's own picture as a silhouette in one colour, BAKED ONCE into a texture of its own (per
	 * picture, colour and size) rather than drawn through a colour filter: a filter is an extra render
	 * pass for every chip on every frame the canvas draws, for a picture that never changes. Baked in 2D
	 * at the size the chip is seen at closest (`chipSilhouette`, `chipRasterPx`), from an image element
	 * rather than core's texture (`loadChipImage` says why). The texture is this board's own, destroyed
	 * with it; a picture that will not load is a chip with no icon.
	 */
	_tinted(src, colour, size) {
		const px = chipRasterPx(size, this.imageZoom);
		const chip = `${colour.color}|${colour.alpha}|${src}`;
		let sizes = this._tints.get(chip);
		if (!sizes) this._tints.set(chip, sizes = new Map());
		if (this._tintsDrawn) {
			if (!this._tintsDrawn.has(chip)) this._tintsDrawn.set(chip, new Set());
			this._tintsDrawn.get(chip).add(px);
		}
		if (!sizes.has(px)) {
			const imageKey = `image|${src}`;
			if (!this._textures.has(imageKey)) this._textures.set(imageKey, loadChipImage(src));
			sizes.set(px, this._textures.get(imageKey).then(img => {
				if (!img || this.destroyed) return null;
				const baked = chipSilhouette(img, px, colour);
				return baked ? this._own(PIXI.Texture.from(baked)) : null;
			}).catch(() => null));
		}
		return sizes.get(px);
	}

	/**
	 * THE SIZES A CHIP'S PICTURE IS NO LONGER DRAWN AT, freed, once a whole draw has baked it at another:
	 * the zoom it is baked for moved on (`chipRasterPx`), and the old bake would otherwise stay in the
	 * board's memory until the Scene goes. Only after a full `draw`, which `clear` came before: nothing
	 * on the board shows the old one then, where a `relayout` keeps every other chip's sprite standing.
	 * And a chip that draw did not draw at all (taken off everybody, or worn in another colour now) is
	 * freed at every size: walked from the drawn ones alone, it stayed baked until the Scene went.
	 */
	_dropTints() {
		const drawn = this._tintsDrawn;
		this._tintsDrawn = null;
		if (!drawn) return;
		for (const [chip, sizes] of this._tints) {
			const wanted = drawn.get(chip);
			if (!wanted) this._tints.delete(chip);
			for (const [px, baking] of sizes) {
				if (wanted?.has(px)) continue;
				sizes.delete(px);
				baking.then(texture => {
					if (!texture) return;
					this._owned.delete(texture);
					texture.baseTexture?.destroy?.();
				}).catch(() => null);
			}
		}
	}

	/**
	 * The zoom the board is seen at, in screen pixels per board pixel: type is re-rastered when it
	 * crosses a resolution step, so it stays sharp close up and costs nothing far out.
	 *
	 * @param {number} zoom
	 * @param {object} [opts]
	 * @param {boolean} [opts.settle]  the reader is zooming now: re-raster once the zoom has rested
	 *   TYPE_REST_MS. Left out, at once, which a paint needs: its words are rastered as they are made.
	 */
	setZoom(zoom, { settle = false } = {}) {
		if (!(zoom > 0)) return;
		const was = this.zoom;
		this.zoom = zoom;
		// The mark on what a bar holds is kept one size on screen.
		if (was !== zoom && (this.picked.edge || this.picked.group || this.picked.person)) this._drawPicked();
		const dpr = globalThis.devicePixelRatio || 1;
		const want = TEXT_RESOLUTIONS.find(r => r >= zoom * dpr) ?? TEXT_RESOLUTIONS.at(-1);
		clearTimeout(this._typeRest);
		this._typeRest = null;
		if (want === this.resolution) return;
		if (settle) this._typeRest = setTimeout(() => this._rasterType(want), TYPE_REST_MS);
		else this._rasterType(want);
	}

	/** Every word on the board set at `resolution`, and every word made from here on. */
	_rasterType(resolution) {
		this._typeRest = null;
		if (this.destroyed) return;
		this.resolution = resolution;
		const walk = container => {
			for (const child of container.children) {
				if (child instanceof PIXI.Text) child.resolution = resolution;
				else if (child.children?.length) walk(child);
			}
		};
		for (const layer of [this.captions, this.groupNames, this.people, this.litCaptions, this.handleMark]) walk(layer);
	}

	/** Light one person's web, or nobody's. */
	setLit(id) {
		if (this.lit === id) return;
		this.lit = id;
		this._drawStrokes();
		this._drawHeads();
		this.captions.alpha = id ? this.style.captionsDimmed : 1;
		this._drawLit();
	}

	// ── The ground ─────────────────────────────────────────────────

	/** The page tone over the sheet and the room round it, so the board reads in this reader's theme. */
	_drawGround() {
		const { plan, style } = this;
		const g = this.ground.clear();
		if (!style.page || !this.paintGround) return;
		const pad = Math.max(plan.board.width, plan.board.height) * 2;
		g.beginFill(style.page.color, style.page.alpha);
		g.drawRect(-pad, -pad, plan.board.width + 2 * pad, plan.board.height + 2 * pad);
		g.endFill();
	}

	// ── Groups ─────────────────────────────────────────────────────

	/** The groups' outlines: the still ones and the carried ones, or only the carried (`movingOnly`). */
	_drawGroups(movingOnly = false) {
		const [still, carried] = splitMoving(this.plan.groups, this.moving?.groups);
		if (!movingOnly) this._groupsInto(this.groupFills.clear(), this.groupLines.clear(), still);
		this._groupsInto(this.movingGroupFills.clear(), this.movingGroupLines.clear(), carried);
	}

	_groupsInto(fills, lines, groups) {
		const { style } = this;
		for (const group of groups) {
			const look = style.group(group.inkKey, group.inkHex, group.dashed);
			if (look.fill && look.fill.alpha > 0) {
				fills.beginFill(look.fill.color, look.fill.alpha, SMOOTH);
				drawOutline(fills, group);
				fills.endFill();
			}
			lines.lineStyle({
				width: look.width, color: look.colour.color, alpha: look.colour.alpha,
				cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND,
			});
			if (look.dashes) dashPolyline(lines, outlinePoints(group, DASH_STEP_PX), look.dashes);
			else drawOutline(lines, group);
		}
		lines.lineStyle(0);
	}

	_drawGroupNames() {
		const { plan, style } = this;
		const look = style.groupName;
		for (const group of plan.groups) {
			const box = new PIXI.Container();
			const unnamed = group.name.unnamed;
			const font = unnamed ? { ...look, ...look.unnamed } : look;
			const room = look.maxW - 2 * look.padX - look.tab - look.gap;
			const fit = fitCaption(group.name.text, room, words => this.measure(font, words));
			const words = this.text(fit.text, font, { fill: unnamed ? look.unnamed.color : look.color ?? style.text, align: "left" });
			const w = 2 * look.padX + look.tab + look.gap + fit.width;
			const h = look.lineHeight + 2 * look.padY;
			const g = smoothGraphics();
			g.beginFill(look.ground.color, look.ground.alpha, SMOOTH).drawRoundedRect(0, 0, w, h, look.radius).endFill();
			const tab = style.groupTab(group.inkKey, group.inkHex);
			g.beginFill(tab.color, tab.alpha, SMOOTH)
				.drawRoundedRect(look.padX, (h - look.tab) / 2, look.tab, look.tab, look.tabRadius).endFill();
			box.addChild(g);
			words.pivot.set(0, capPivot(words, { capHeight: this.capHeight(font) }));
			words.position.set(look.padX + look.tab + look.gap, h / 2);
			box.addChild(words);
			const found = { box, w, h };
			placeGroupName(found, group.name);
			this.groupNames.addChild(box);
			this._groupNameBoxes.set(group.id, found);
		}
	}

	// ── Lines ──────────────────────────────────────────────────────

	/** Every stroke, in this light: the still ones and the carried ones, or only the carried (`movingOnly`). */
	_drawStrokes(movingOnly = false) {
		const [still, carried] = splitMoving(this.plan.edges, this.moving?.edges);
		if (!movingOnly) this._strokesInto(this.lines.clear(), still);
		this._strokesInto(this.movingLines.clear(), carried);
	}

	_strokesInto(g, edges) {
		const { plan, style } = this;
		if (!edges.length) return;
		const lit = litLines(plan, this.lit);
		// The lit ones LAST, so a lit line is never under a quiet one it crosses.
		const order = this.lit ? [...edges.filter(e => !lit.has(e.id)), ...edges.filter(e => lit.has(e.id))] : edges;
		for (const edge of order) {
			const state = !this.lit ? "rest" : lit.has(edge.id) ? "lit" : "dim";
			const look = style.line(edge.inkKey, edge.inkHex, edge.dash, state);
			const runs = this.captionsHidden ? edge.whole : edge.runs;
			g.lineStyle({
				width: look.width, color: look.colour.color, alpha: look.colour.alpha * look.opacity,
				cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND,
			});
			for (const run of runs) {
				if (look.dashes) {
					dashPolyline(g, flatten(run, DASH_STEP_PX), look.dashes);
				} else {
					g.moveTo(run.from.x, run.from.y);
					g.quadraticCurveTo(run.control.x, run.control.y, run.to.x, run.to.y);
				}
			}
		}
		g.lineStyle(0);
	}

	/** The arrowheads, split as the strokes are (`_drawStrokes`). */
	_drawHeads(movingOnly = false) {
		const [still, carried] = splitMoving(this.plan.edges, this.moving?.edges);
		if (!movingOnly) this._headsInto(this.heads.clear(), still);
		this._headsInto(this.movingHeads.clear(), carried);
	}

	_headsInto(g, edges) {
		const { style } = this;
		for (const edge of edges) {
			const look = style.head(edge.inkKey, edge.inkHex, !!this.lit);
			const size = look.size;
			for (const head of edge.heads) {
				const turn = (head.angle * Math.PI) / 180;
				const cos = Math.cos(turn);
				const sin = Math.sin(turn);
				const pts = ROUTE_HEAD_POINTS.flatMap(([x, y]) => [
					head.x + (x * cos - y * sin) * size,
					head.y + (x * sin + y * cos) * size,
				]);
				g.beginFill(look.colour.color, look.colour.alpha * look.opacity, SMOOTH).drawPolygon(pts).endFill();
			}
		}
	}

	// ── Captions ───────────────────────────────────────────────────

	/** One caption's words, turned to its line and centred on its capitals at its anchor. */
	_caption(edge, { weight = null } = {}) {
		const look = this.style.caption;
		const font = weight ? { ...look, fontWeight: weight } : look;
		const t = this.text(edge.caption.text, font, {
			px: edge.caption.px, fill: look.fill, halo: look.halo, haloPx: look.haloPx,
		});
		t.pivot.set(textWidth(t) / 2, capPivot(t, { capHeight: this.capHeight(font, edge.caption.px) }));
		placeCaption(t, edge.caption);
		return t;
	}

	_drawCaptions() {
		for (const edge of this.plan.edges) {
			if (!edge.caption) continue;
			const t = this.captions.addChild(this._caption(edge));
			this._captionTexts.set(edge.id, t);
		}
		this.captions.visible = !this.captionsHidden;
	}

	/**
	 * ONE LINE'S WORDS CHANGED AS THEY ARE TYPED (board-plan.js `sayOnPlan`): the strokes drawn again,
	 * which are vectors and cheap, and that one caption set again. Every other word on the board keeps
	 * its raster: a full draw per keystroke set every caption, name and label again.
	 */
	sayLine(edge) {
		if (!this.plan || !this.style) return;
		this._drawStrokes();
		const lit = !!this.lit && !this.captionsHidden && litLines(this.plan, this.lit).has(edge.id);
		this._recaption(edge, this._captionTexts, this.captions, null, true);
		this._recaption(edge, this._litTexts, this.litCaptions, this.style.captionLitWeight, lit);
		this._drawPicked();
	}

	/** One line's caption in one layer set again, in the old one's place, or taken off where it says nothing. */
	_recaption(edge, texts, layer, weight, wanted) {
		const old = texts.get(edge.id);
		const shown = !!old && !old.destroyed && old.parent === layer;
		const t = edge.caption && wanted ? this._caption(edge, { weight }) : null;
		if (t) {
			if (shown) layer.addChildAt(t, layer.getChildIndex(old));
			else layer.addChild(t);
			texts.set(edge.id, t);
		} else {
			texts.delete(edge.id);
		}
		if (old && !old.destroyed) {
			old.parent?.removeChild(old);
			old.destroy();
		}
	}

	/**
	 * The lit person's captions again, in the heavier weight, over the faces. KEPT BY LINE until the next
	 * `clear`, shown or not: the pointer passing from person to person lit the same lines again and again,
	 * and set each one's words again every time.
	 */
	_drawLit() {
		this.litCaptions.removeChildren();
		if (!this.plan || !this.lit || this.captionsHidden) return;
		const lit = litLines(this.plan, this.lit);
		for (const edge of this.plan.edges) {
			if (!edge.caption || !lit.has(edge.id)) continue;
			let t = this._litTexts.get(edge.id);
			if (!t || t.destroyed) {
				t = this._caption(edge, { weight: this.style.captionLitWeight });
				this._litTexts.set(edge.id, t);
			}
			placeCaption(t, edge.caption);
			this.litCaptions.addChild(t);
		}
	}

	/** Turn the captions off or on, for this reader. The strokes heal where the words were. */
	setCaptionsHidden(hidden) {
		this.captionsHidden = !!hidden;
		this.captions.visible = !hidden;
		this._drawStrokes();
		this._drawLit();
	}

	// ── People ─────────────────────────────────────────────────────

	_drawPeople() {
		for (const node of this.plan.nodes) {
			const person = this._person(node);
			person.position.set(node.x, node.y);
			this.people.addChild(person);
			this._nodes.set(node.id, person);
		}
	}

	/** One person built again in their old one's place (`relayout`), their old words put by for the new. */
	_rebuildPerson(node) {
		const old = this._nodes.get(node.id);
		if (old && !old.destroyed) this._putByAll(old);
		const person = this._person(node);
		if (old && !old.destroyed && old.parent === this.people) {
			this.people.addChildAt(person, this.people.getChildIndex(old));
			this.people.removeChild(old);
		} else {
			this.people.addChild(person);
		}
		old?.destroy({ children: true });
		this._nodes.set(node.id, person);
	}

	/** One person: the face, and the plate of words hung off it. */
	_person(node) {
		const { style } = this;
		const person = new PIXI.Container();
		const face = person.addChild(new PIXI.Container());
		const r = style.face.size / 2;
		const inner = r - style.face.rimPx;
		const disc = face.addChild(smoothGraphics());
		disc.beginFill(style.face.ground.color, style.face.ground.alpha, SMOOTH).drawCircle(0, 0, r).endFill();
		const picture = face.addChild(smoothGraphics());
		// OUT TO THE MIDDLE OF THE RIM, which is drawn over it: a picture's fill is one SmoothGraphics never
		// smooths (`SMOOTH`), so its stepped edge is laid where the rim's solid middle covers it.
		if (node.img) this._paintPortrait(picture, node.img, inner + style.face.rimPx / 2, node.crop);
		else {
			const g = style.faceGlyph;
			const font = glyphFont(g);
			const glyph = this.text(g.char, font, { px: g.size, fill: g.colour, fontWeight: g.fontWeight });
			glyph.pivot.set(textWidth(glyph) / 2, capPivot(glyph, { capHeight: this.capHeight(font, g.size) }));
			face.addChild(glyph);
		}
		const rim = face.addChild(smoothGraphics());
		rim.lineStyle({ width: style.face.rimPx, color: style.face.rim.color, alpha: style.face.rim.alpha });
		if (node.missing && style.missing.dashed) {
			const ring = Array.from({ length: 97 }, (_, i) => {
				const a = (i / 96) * Math.PI * 2;
				return { x: (r - style.face.rimPx / 2) * Math.cos(a), y: (r - style.face.rimPx / 2) * Math.sin(a) };
			});
			dashPolyline(rim, ring, [style.face.rimPx * 2, style.face.rimPx * 2]);
		} else {
			rim.drawCircle(0, 0, r - style.face.rimPx / 2);
		}
		if (node.missing) face.alpha = style.missing.opacity;
		person.addChild(this._plate(node));
		return person;
	}

	/**
	 * Cover-fit a picture into the face's inner circle, as `object-fit: cover` does: the whole picture, or
	 * where the person has a portrait frame, the part of it the frame names (`crop`, `[x0, y0, x1, y1]` as
	 * fractions of the picture, utils/portrait-frame.js), as the window's framed `<img>` shows it.
	 */
	_paintPortrait(g, src, inner, crop = null) {
		const paint = texture => {
			if (g.destroyed || !texture?.valid) return;
			const [x0, y0, x1, y1] = crop ?? [0, 0, 1, 1];
			const w = texture.width * (x1 - x0);
			const h = texture.height * (y1 - y0);
			const cx = texture.width * (x0 + x1) / 2;
			const cy = texture.height * (y0 + y1) / 2;
			const scale = Math.max((2 * inner) / w, (2 * inner) / h);
			const matrix = new PIXI.Matrix().scale(scale, scale).translate(-cx * scale, -cy * scale);
			g.clear().beginTextureFill({ texture, matrix }).drawCircle(0, 0, inner).endFill();
		};
		this._texture(src, { still: true }).then(paint).catch(() => null);
	}

	/**
	 * The name, the label under it and the chips, as one block on the side the person stands their
	 * words on. The window's `.stonetop-relmap-plate`, laid out by hand with the stylesheet's own numbers.
	 */
	_plate(node) {
		const { style } = this;
		const plate = new PIXI.Container();
		const r = style.face.size / 2;
		const side = node.side;
		const align = side === "left" ? "right" : side === "right" ? "left" : "center";
		const rows = [];

		// The name chip: sized to the name and capped, with an ellipsis.
		const nameFont = style.name;
		const nameFit = fitCaption(node.name, nameFont.maxW - 2 * nameFont.padX, words => this.measure(nameFont, words));
		rows.push({
			h: nameFont.lineHeight, w: nameFit.width + 2 * nameFont.padX,
			paint: (box, x, y, w, h) => {
				box.addChild(this._chipBox(x, y, w, h, nameFont.ground, nameFont.radius));
				const t = box.addChild(this.text(nameFit.text, nameFont, { fill: nameFont.color ?? style.text }));
				t.pivot.set(nameFit.width / 2, capPivot(t, { capHeight: this.capHeight(nameFont) }));
				t.position.set(x + w / 2, y + h / 2);
			},
		});
		let gap = style.underGap;

		// The label: each typed line its own, a long one wrapped, three at most and then an ellipsis.
		if (node.subtitle) {
			const font = { ...style.subtitle, fontStyle: node.upright ? style.subtitle.uprightStyle : style.subtitle.fontStyle };
			const room = font.maxW - 2 * font.padX;
			const lines = this._wrap(node.subtitle, font, room, RELMAP_SUBTITLE_LINES_MAX);
			const widest = Math.max(...lines.map(line => this.measure(font, line)));
			rows.push({
				gap, h: lines.length * font.lineHeight, w: Math.min(font.maxW, widest + 2 * font.padX),
				paint: (box, x, y, w, h) => {
					box.addChild(this._chipBox(x, y, w, h, font.ground, font.radius));
					const t = box.addChild(this.text(lines.join("\n"), font, {
						fill: font.color ?? style.text, align, lineHeight: font.lineHeight,
					}));
					const tw = textWidth(t);
					t.pivot.set(align === "left" ? 0 : align === "right" ? tw : tw / 2,
						capPivot(t, { lines: lines.length, lineHeight: font.lineHeight, capHeight: this.capHeight(font) }));
					t.position.set(align === "left" ? x + font.padX : align === "right" ? x + w - font.padX : x + w / 2, y + h / 2);
				},
			});
			gap = 0;
		}

		// The chips, in the rows the store laid out, and "+N" ending the last where there are more.
		node.chipRows.forEach((row, i) => {
			const pills = row.map(chip => this._pill(chip));
			if (i === node.chipRows.length - 1 && node.chipMore) pills.push(this._pill({ name: `+${node.chipMore}`, more: true }));
			const w = pills.reduce((sum, pill, j) => sum + (j ? style.chipGap : 0) + pill.w, 0);
			rows.push({
				gap: gap + style.chipGap, h: style.chip.height, w,
				paint: (box, x, y) => {
					let at = x;
					for (const pill of pills) {
						pill.view.position.set(at, y);
						box.addChild(pill.view);
						at += pill.w + style.chipGap;
					}
				},
			});
			gap = 0;
		});

		// Stacked, then stood off the face on its side.
		const height = rows.reduce((sum, row) => sum + (row.gap ?? 0) + row.h, 0);
		let top;
		if (side === "above") top = -r - style.name.gap - height;
		else if (side === "left" || side === "right") top = -height / 2;
		else top = r + style.name.gap;
		let y = top;
		let left = Infinity;
		let right = -Infinity;
		for (const row of rows) {
			y += row.gap ?? 0;
			let x;
			if (side === "left") x = -r - RELMAP_PLATE_GAP_PX - row.w;
			else if (side === "right") x = r + RELMAP_PLATE_GAP_PX;
			else x = -row.w / 2;
			row.paint(plate, x, y, row.w, row.h);
			left = Math.min(left, x);
			right = Math.max(right, x + row.w);
			y += row.h;
		}
		// The block's own box, round the person's centre, for a press on the words to find them.
		plate.relmapBox = { left, right, top, bottom: top + height };
		return plate;
	}

	/** A paper chip under some words. */
	_chipBox(x, y, w, h, ground, radius) {
		const g = smoothGraphics();
		if (ground && ground.alpha > 0) g.beginFill(ground.color, ground.alpha, SMOOTH).drawRoundedRect(x, y, w, h, radius).endFill();
		return g;
	}

	/** One tag chip: a pill of the chip's ink with its icon and its words in capitals. */
	_pill(chip) {
		const { style } = this;
		const look = style.chip;
		const ink = chip.more ? style.chipMore : style.chipInk(chip.inkKey, chip.inkHex);
		const view = new PIXI.Container();
		const words = String(chip.name ?? "").toLocaleUpperCase();
		const glyph = chip.glyph ? style.glyph(chip.glyph) : null;
		const image = chip.image || null;
		const iconW = glyph?.char ? this.measure(glyphFont(glyph), glyph.char, glyph.size)
			: image ? look.fontSize : 0;
		const room = look.maxW - 2 * look.padX - 2 * look.borderPx - (iconW ? iconW + style.chipIconGap : 0);
		const fit = fitCaption(words, room, said => this.measure(look, said));
		const w = Math.min(look.maxW, 2 * look.padX + 2 * look.borderPx + (iconW ? iconW + style.chipIconGap : 0) + fit.width);
		const h = look.height;
		const g = view.addChild(smoothGraphics());
		g.beginFill(ink.ground.color, ink.ground.alpha, SMOOTH).drawRoundedRect(0, 0, w, h, h / 2).endFill();
		g.lineStyle({ width: look.borderPx, color: ink.border.color, alpha: ink.border.alpha });
		if (ink.dashed) {
			const pts = outlinePoints({
				shape: "box", left: look.borderPx / 2, top: look.borderPx / 2, right: w - look.borderPx / 2,
				bottom: h - look.borderPx / 2, rx: (h - look.borderPx) / 2,
			}, 0.5);
			dashPolyline(g, pts, [3, 3]);
		} else {
			g.drawRoundedRect(look.borderPx / 2, look.borderPx / 2, w - look.borderPx, h - look.borderPx, (h - look.borderPx) / 2);
		}
		g.lineStyle(0);
		const capHeight = this.capHeight(look);
		let x = look.borderPx + look.padX;
		if (glyph?.char) {
			const font = glyphFont(glyph);
			const icon = view.addChild(this.text(glyph.char, font, { px: glyph.size, fill: ink.border, fontWeight: glyph.fontWeight }));
			// The glyph's middle on the middle of the capitals beside it.
			icon.pivot.set(0, capPivot(icon, { capHeight: this.capHeight(font, glyph.size) }));
			icon.position.set(x, h / 2);
			x += iconW + style.chipIconGap;
		} else if (image) {
			this._paintChipImage(view, image, { x, size: look.fontSize, h, colour: ink.border });
			x += iconW + style.chipIconGap;
		}
		const t = view.addChild(this.text(fit.text, look, { fill: ink.text }));
		t.pivot.set(0, capPivot(t, { capHeight }));
		t.position.set(x, h / 2);
		return { view, w };
	}

	/** A chip's own image as a silhouette in the chip's colour: the picture is the mask, the ink shows through. */
	_paintChipImage(view, src, { x, size, h, colour }) {
		const place = texture => {
			if (view.destroyed || !texture?.valid) return;
			const sprite = new PIXI.Sprite(texture);
			const scale = Math.min(size / texture.width, size / texture.height);
			sprite.scale.set(scale);
			sprite.position.set(x + (size - texture.width * scale) / 2, (h - texture.height * scale) / 2);
			view.addChild(sprite);
		};
		this._tinted(src, colour, size).then(place).catch(() => null);
	}

	/** A label in lines: each typed line its own, wrapped to `room`, at most `max`, the last cut with an ellipsis. */
	_wrap(text, font, room, max) {
		const out = [];
		const typed = String(text ?? "").split("\n").map(line => line.replace(/\s+/g, " ").trim());
		let cut = false;
		for (const line of typed) {
			if (out.length >= max) { cut = true; break; }
			let rest = line;
			if (!rest) { out.push(""); continue; }
			while (rest) {
				if (out.length >= max) { cut = true; break; }
				if (this.measure(font, rest) <= room) { out.push(rest); rest = ""; break; }
				// The longest run of whole words that fits; a word longer than the line is broken anywhere.
				const words = rest.split(" ");
				let take = "";
				for (const word of words) {
					const next = take ? `${take} ${word}` : word;
					if (this.measure(font, next) > room) break;
					take = next;
				}
				if (!take) {
					let n = rest.length;
					while (n > 1 && this.measure(font, rest.slice(0, n)) > room) n--;
					take = rest.slice(0, n);
				}
				out.push(take);
				rest = rest.slice(take.length).trim();
			}
		}
		if (cut && out.length) {
			const last = out.length - 1;
			out[last] = fitCaption(`${out[last]}…`, room, words => this.measure(font, words)).text;
			if (!out[last].endsWith("…")) out[last] = `${out[last]}…`;
		}
		return out;
	}

	/** The box one person's name, label and chips cover, round their centre, or null. */
	plateBox(id) {
		return this._nodes.get(id)?.children?.at(-1)?.relmapBox ?? null;
	}

	/**
	 * How far the board as drawn reaches, in board pixels round the sheet's top left: the faces and
	 * outlines (`planExtent`), and the names, labels, chips and groups' names hung off them, now that
	 * they are set. Null before anything is drawn. The ground is left out: it runs on past everything.
	 * With `sheet: false`, the sheet too (`planExtent`): the box round what is drawn alone.
	 */
	extent({ sheet = true } = {}) {
		const { plan, style } = this;
		if (!plan || !style) return null;
		const box = planExtent(plan, { r: style.face.size / 2, sheet });
		const take = (left, top, right, bottom) => growBox(box, left, top, right, bottom);
		for (const node of plan.nodes) {
			const plate = this.plateBox(node.id);
			if (plate) take(node.x + plate.left, node.y + plate.top, node.x + plate.right, node.y + plate.bottom);
		}
		for (const { box: name, w, h } of this._groupNameBoxes.values()) {
			take(name.position.x, name.position.y, name.position.x + w, name.position.y + h);
		}
		return box;
	}

	// ── A drag, between two paints ─────────────────────────────────

	/** Where one person is drawn, now, without a repaint. */
	placePerson(id, x, y) {
		this._nodes.get(id)?.position.set(x, y);
		if (id === this.handle) this._placeHandle();
	}

	// ── The link handle ────────────────────────────────────────────

	/**
	 * Hang the link handle on one person's face, or take it off (null). Drawn as the window draws its
	 * `.stonetop-relmap-handle`: a disc on the face's corner in the button's ground and border, with the link
	 * glyph centred on its ink. Sized with the face, as the window's is, so it keeps its place on the rim.
	 */
	setHandle(id) {
		const look = this.style?.handle;
		const shown = id && look && this._nodes.has(id) ? id : null;
		if (this.handle === shown) return;
		this.handle = shown;
		this.handleMark.visible = !!shown;
		if (!shown) return;
		if (this._handleLook !== look) this._makeHandle(look);
		this._placeHandle();
	}

	/**
	 * The handle's disc and glyph, made ONCE PER LOOK and moved from face to face after that: its look is
	 * the style's alone, and the pointer passing over a row of faces made it, and set its glyph, for each
	 * (tests/scene/board-layer.test.js, "is made once for its look").
	 */
	_makeHandle(look) {
		for (const child of this.handleMark.removeChildren()) child.destroy({ children: true });
		this._handleLook = look;
		const r = look.size / 2;
		const rim = r - look.borderPx / 2;
		const disc = this.handleMark.addChild(smoothGraphics());
		if (look.ground?.alpha) disc.beginFill(look.ground.color, look.ground.alpha, SMOOTH).drawCircle(0, 0, rim).endFill();
		if (look.borderPx > 0 && look.border?.alpha) {
			disc.lineStyle({ width: look.borderPx, color: look.border.color, alpha: look.border.alpha }).drawCircle(0, 0, rim);
			disc.lineStyle(0);
		}
		const g = look.glyph;
		if (g?.char) {
			const glyph = this.text(g.char, glyphFont(g), { px: g.size, fill: g.colour, fontWeight: g.fontWeight });
			const ink = inkPivot(glyph);
			glyph.pivot.set(ink.x, ink.y);
			// Not one put by for the next paint (`text`): the handle outlives every paint.
			delete glyph.relmapKey;
			this.handleMark.addChild(glyph);
		}
	}

	/** The handle put where its face is now: a face carried, or moved by Arrange, takes it along. */
	_placeHandle() {
		const person = this._nodes.get(this.handle);
		const look = this.style?.handle;
		if (!person || !look) return;
		this.handleMark.position.set(person.position.x + look.dx, person.position.y + look.dy);
	}

	/** Whose link handle is under a board point, or null: the disc and the pad of reach round it. */
	handleAt(at) {
		const look = this.style?.handle;
		if (!this.handle || !look) return null;
		const { x, y } = this.handleMark.position;
		return Math.hypot(at.x - x, at.y - y) <= look.reach ? this.handle : null;
	}

	/**
	 * A drag starts, carrying these lines and groups (Sets of ids): they move to the moving layers and
	 * everything else is drawn once more without them, to stand still until the drag is over. The next
	 * full `draw` (after `clear`) puts them all back on one layer.
	 */
	beginMoving({ edges, groups }) {
		this.moving = { edges: new Set(edges), groups: new Set(groups) };
		this._drawGroups();
		this._drawStrokes();
		this._drawHeads();
	}

	/**
	 * Lines and groups recomputed for people being carried: the moving layers redrawn, captions and
	 * group names moved. `edges` and `groups` are the plan's own entries, updated in place by the caller.
	 */
	redrawMoving() {
		this._drawGroups(true);
		this._drawStrokes(true);
		this._drawHeads(true);
		this._placeWords();
	}

	/**
	 * Every caption and group's name put where the plan now has it, and the mark on what a bar holds.
	 * MOVED, NOT REDRAWN: the words have not changed, and re-rastering the lit ones every pointer move was
	 * a canvas fill and a texture upload per caption per frame.
	 */
	_placeWords() {
		for (const edge of this.plan.edges) {
			if (!edge.caption) continue;
			for (const t of [this._captionTexts.get(edge.id), this._litTexts.get(edge.id)]) {
				if (t) placeCaption(t, edge.caption);
			}
		}
		for (const group of this.plan.groups) {
			const found = this._groupNameBoxes.get(group.id);
			if (found) placeGroupName(found, group.name);
		}
		this._drawPicked();
	}

	// ── What a bar is holding ──────────────────────────────────────

	/**
	 * Mark the line, group or person a bar is holding, or take the mark off (null). Only the keys given
	 * change: the line's bar and the group's are never up together, and each says only its own.
	 */
	setPicked(picked = {}) {
		this.picked = { ...this.picked, ...picked };
		if (this.plan) this._drawPicked();
	}

	_drawPicked() {
		const g = this.pickedMarks.clear();
		const { plan, style, picked } = this;
		if (!plan || !style) return;
		// Wide enough to be seen round the stroke at any zoom: a few screen pixels each side of it.
		const spread = PICKED_SPREAD_PX / (this.zoom || 1);
		const edge = picked.edge ? plan.edges.find(one => one.id === picked.edge) : null;
		if (edge) {
			const look = style.line(edge.inkKey, edge.inkHex, edge.dash, "lit");
			g.lineStyle({
				width: look.width + 2 * spread, color: look.colour.color, alpha: PICKED_ALPHA,
				cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND,
			});
			for (const run of edge.whole) {
				g.moveTo(run.from.x, run.from.y);
				g.quadraticCurveTo(run.control.x, run.control.y, run.to.x, run.to.y);
			}
		}
		const group = picked.group ? plan.groups.find(one => one.id === picked.group) : null;
		if (group) {
			const look = style.group(group.inkKey, group.inkHex, group.dashed);
			g.lineStyle({
				width: look.width + 2 * spread, color: look.colour.color, alpha: PICKED_ALPHA,
				cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND,
			});
			drawOutline(g, group);
			if (this.gripsShown) {
				const size = GRIP_PX / (this.zoom || 1);
				g.lineStyle({ width: 1.5 / (this.zoom || 1), color: look.colour.color, alpha: 1 });
				for (const grip of groupCorners(group.rect)) {
					g.beginFill(style.panel?.color ?? 0xffffff, 1, SMOOTH)
						.drawRect(grip.x - size / 2, grip.y - size / 2, size, size).endFill();
				}
			}
		}
		const node = picked.person ? plan.nodes.find(one => one.id === picked.person) : null;
		if (node) {
			g.lineStyle({ width: 2 * spread, color: style.ruleStrong?.color ?? 0, alpha: PICKED_ALPHA });
			g.drawCircle(node.x, node.y, style.face.size / 2 + spread);
		}
		g.lineStyle(0);
	}

	// ── A gesture under way ────────────────────────────────────────

	/**
	 * The line being drawn out of somebody: from the rim of their face to `to`, or to the rim of the face
	 * it would join. Null takes it away.
	 *
	 * @param {{from: {x: number, y: number}, to: {x: number, y: number}, toFace?: boolean}|null} band
	 */
	showBand(band) {
		const g = this.gesture.clear();
		const { style } = this;
		if (!band || !style) return;
		const r = style.face.size / 2;
		const dx = band.to.x - band.from.x;
		const dy = band.to.y - band.from.y;
		const len = Math.hypot(dx, dy);
		if (len <= r) return;
		const ux = dx / len;
		const uy = dy / len;
		const end = band.toFace ? len - r : len;
		const look = style.line("slate", "", "", "lit");
		g.lineStyle({
			width: look.width, color: look.colour.color, alpha: look.colour.alpha,
			cap: PIXI.LINE_CAP.ROUND, join: PIXI.LINE_JOIN.ROUND,
		});
		g.moveTo(band.from.x + ux * r, band.from.y + uy * r);
		g.lineTo(band.from.x + ux * end, band.from.y + uy * end);
		if (band.toFace) {
			g.lineStyle({ width: PICKED_SPREAD_PX / (this.zoom || 1), color: look.colour.color, alpha: PICKED_ALPHA * 2 });
			g.drawCircle(band.to.x, band.to.y, r + PICKED_SPREAD_PX / (this.zoom || 1));
		}
		g.lineStyle(0);
	}

	/** The box being drawn round a new group, in board pixels, or null to take it away. Kept one size on screen. */
	showBox(box) {
		const g = this.gesture.clear();
		const { style } = this;
		if (!box || !style) return;
		const left = Math.min(box.left, box.right);
		const top = Math.min(box.top, box.bottom);
		const right = Math.max(box.left, box.right);
		const bottom = Math.max(box.top, box.bottom);
		const z = this.zoom || 1;
		const look = style.group("slate", "", true);
		g.beginFill(look.colour.color, 0.08).drawRect(left, top, right - left, bottom - top).endFill();
		g.lineStyle({ width: 2 / z, color: look.colour.color, alpha: 0.9 });
		dashPolyline(g, outlinePoints({ shape: "box", left, top, right, bottom, rx: 0 }, 1 / z), [6 / z, 4 / z]);
		g.lineStyle(0);
	}

	// ── What is under a point ──────────────────────────────────────

	/** The corner of the held group under a board point (`nw`, `ne`, `se`, `sw`), or null. */
	gripAt(at) {
		const { plan, picked } = this;
		if (!this.gripsShown || !picked.group || !plan) return null;
		const group = plan.groups.find(one => one.id === picked.group);
		if (!group) return null;
		const reach = GRIP_REACH_PX / (this.zoom || 1);
		for (const grip of groupCorners(group.rect)) {
			if (Math.abs(at.x - grip.x) <= reach && Math.abs(at.y - grip.y) <= reach) return grip.corner;
		}
		return null;
	}

	/** Show or hide the held group's corners: hidden while Arrange is on. */
	setGripsShown(shown) {
		if (this.gripsShown === !!shown) return;
		this.gripsShown = !!shown;
		this._drawPicked();
	}

	/** The line whose caption's words are under a board point, or null. Hidden captions are not there. */
	captionAt(at) {
		if (this.captionsHidden) return null;
		// Asked on every move of the pointer: one point reused, not one made per caption, and the LAST hit
		// kept (the one drawn on top) rather than the Map copied to walk it backwards.
		this._hitPoint ??= new PIXI.Point();
		let hit = null;
		for (const [id, t] of this._captionTexts) {
			if (t.destroyed) continue;
			const local = t.localTransform.applyInverse(at, this._hitPoint);
			if (t.getLocalBounds().contains(local.x, local.y)) hit = id;
		}
		return hit;
	}

	/** The group whose name chip is under a board point, or null: the last drawn, on top, where two overlap. */
	groupNameAt(at) {
		let hit = null;
		for (const [id, { box, w, h }] of this._groupNameBoxes) {
			const x = at.x - box.position.x;
			const y = at.y - box.position.y;
			if (x >= 0 && x <= w && y >= 0 && y <= h) hit = id;
		}
		return hit;
	}

	/**
	 * Where one line's words are drawn, `{left, top, right, bottom}` in board pixels, as `captionAt` finds
	 * them: round the words as they are turned along the line. Null for a line with none showing. For a
	 * hover's tooltip to hang off (canvas-tip.js).
	 */
	captionBox(id) {
		const t = this.captionsHidden ? null : this._captionTexts.get(id);
		if (!t || t.destroyed) return null;
		const { x, y, width, height } = t.getLocalBounds();
		const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]
			.map(([cx, cy]) => t.localTransform.apply({ x: cx, y: cy }));
		const xs = corners.map(p => p.x);
		const ys = corners.map(p => p.y);
		return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
	}

	/** Where one group's name chip is drawn, `{left, top, right, bottom}` in board pixels, or null. */
	groupNameBox(id) {
		const found = this._groupNameBoxes.get(id);
		if (!found) return null;
		const { box, w, h } = found;
		return { left: box.position.x, top: box.position.y, right: box.position.x + w, bottom: box.position.y + h };
	}
}
