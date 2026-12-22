// Every line's geometry on a board, and the words that fit its caption: pure arithmetic, no DOM.
//
// SHARED BY BOTH RENDERERS. The window (dialogs/RelationshipMapWindow.js) paints these numbers as SVG
// and the Scene (scene/board-plan.js) as PIXI; kept here rather than in either, so the Scene's pure
// plan does not load the whole window to ask where a line goes.

import {
	RELMAP_BOARD_ASPECT, RELMAP_BOARD_WIDTH, RELMAP_CAPTION_PX, RELMAP_HEAD_PX,
	captionRoomPx, captionSize, clearanceBow, edgeArrowheads, edgeBow, edgeCurve, edgeLabelAnchor, gapCuts, gapPath,
	spreadLabels,
} from "./relmap-geometry.js";
import { clipText } from "./strings.js";
import { weightScales } from "../relmap/relmap-weights.js";

/**
 * The px one line's caption is set in: its own size times the words' weight, or 0 for a line with no
 * size of its own, which is "whatever the sheet sets" (`edgeShapes` says why it stays 0). Every view
 * that measures a caption asks this, so none sizes the words differently.
 */
export function captionPx(edge, wordScale = 1) {
	const word = Number(wordScale) > 0 ? wordScale : 1;
	return Number(edge?.size) > 0 ? edge.size * word : 0;
}

/**
 * Every link's geometry for one graph, each of them from ONE `edgeCurve` call.
 *
 * WHY IT IS SHARED. The three renderers of a line — the stroke, its label and its arrowheads — have
 * to agree to the pixel, or a label sits off its own stroke. There are now two callers wanting
 * those numbers, the board's markup and the live drag, and the second working them out its own way
 * is exactly how the two would come to disagree.
 *
 * `only` narrows it to the links touching a Set of people being carried (one, or several together),
 * which is all that a drag of them can move: everybody else's lines are where they were, and
 * recomputing them would be work per frame for no pixel changed.
 *
 * SHARED WITH THE SCENE'S BOARD (module/scene/board-plan.js), the third renderer of the same lines:
 * it draws them on the canvas from exactly these numbers, so a map looks the same in both places.
 */
export function edgeShapes(graph, {
	r, fans, only = null, spread = false, boardWidthPx = RELMAP_BOARD_WIDTH,
	painted = null, scales = weightScales(),
} = {}) {
	// ⚠ THE READER'S OWN WEIGHTS, TURNED INTO THE TWO PIXEL SIZES THE ARITHMETIC BELOW SPEAKS IN,
	// once for the whole walk. Everything in this file measures in board pixels, and both of these
	// are what the STYLESHEET is painting at on this board -- not what it paints at by default. A
	// walk that used the defaults would place every head at the stand-off a 22-pixel triangle wants
	// while the sheet drew a 33-pixel one, and estimate every plain caption at sixteen while the
	// sheet set it in twenty-four. See relmap/relmap-weights.js.
	const headPx = RELMAP_HEAD_PX * scales.head;
	const basePx = RELMAP_CAPTION_PX * scales.word;
	// Every face on the board, which each line has to get past. Gathered once for the whole
	// walk rather than per link: the list is the same for all of them, and a link's own two ends
	// are recognised by where they are and left out by `clearanceBow` itself.
	const faces = Object.values(graph.nodes).map(node => ({ left: node.x, top: node.y }));
	const out = [];
	for (const [id, edge] of Object.entries(graph.edges)) {
		if (only && !only.has(edge.a) && !only.has(edge.b)) continue;
		const from = graph.nodes[edge.a];
		const to = graph.nodes[edge.b];
		const ends = {
			from: { left: from.x, top: from.y },
			to: { left: to.x, top: to.y },
		};
		// The fan keeps this link off its own twins; the clearance keeps it off everybody else's
		// face. Added rather than either one winning, so a second link between two people is still
		// spread from the first even when both have to dodge the same person.
		// The dodge is measured on the pair's UNFANNED route, so every link between the same two
		// people is bent aside by the same amount and they part company by their fan index alone.
		// `edgeBow` puts the two together, and says why they cannot simply be added.
		const dodge = clearanceBow({ ...ends, avoid: faces, aspect: RELMAP_BOARD_ASPECT, r });
		const curve = edgeCurve({
			...ends,
			// Mirrored when drawn against the pair's id order, so opposite-way twins never coincide.
			bow: edgeBow(fans[id] ?? 0, dodge, { reversed: edge.a > edge.b }),
			aspect: RELMAP_BOARD_ASPECT,
			r,
		});
		// WHERE THIS LINE'S CAPTION BELONGS BEFORE ANY OF THEM ARE SPREAD APART: the middle of the
		// stroke, or the spot along it the reader dragged the words to. `alongT` reads anything
		// unset as the middle, and a stored seat of zero IS unset (`readSeat`) -- so the zero is
		// turned back into no answer here rather than passed on as the very start of the line.
		const seat = Number(edge.seat) > 0 ? edge.seat : undefined;
		// WORKED OUT FOR EVERY LINE and not only the ones with something written on them. It is the
		// caption's anchor where there IS a caption, and it is also where the tie bar floats --
		// which a line with nothing written on it needs just as much, since the bar is the only way
		// to write anything on it. A line whose caption was rubbed out keeps its seat, so the bar
		// opens where the next words will appear rather than back at a middle nobody chose.
		//
		// ⚠ ONE CALL, TWO FIELDS, AND THE SPREADER MOVES ONLY ONE OF THEM. `anchor` is reassigned
		// below (never mutated) when the captions are spread apart, so `mid` keeps the seat this
		// line asked for while `anchor` follows the words wherever they were nudged to. Both are
		// wanted: the bar sits over the caption a reader can see, and falls back to this when there
		// is no caption to sit over.
		const middle = curve ? edgeLabelAnchor(curve, RELMAP_BOARD_ASPECT, seat) : null;
		// HOW LONG THIS CAPTION IS, worked out here rather than with the gap below because the
		// caption's SEAT depends on it: the words are a straight run over a bowed line, and which
		// straight run is the one whose two ends land on the stroke either side of them. See
		// `edgeLabelAnchor`. Kept on the shape, so the seat, the spreader's obstacle box and the
		// hole cut in the stroke are all measured off one number.
		// ⚠ WHAT THIS ONE CAPTION IS ACTUALLY PAINTED IN, and zero where the sheet decides.
		//
		// A line's stored size is what the READER asked for on that line, and the weight is what
		// this reader asked for on every board they open; a caption set in twenty on a board being
		// drawn at 150% comes out at thirty, and thirty is the number every measurement of it has
		// to be made at.
		//
		// ⚠ AND IT IS NOT ROUNDED, WHICH IS THE OPPOSITE OF WHAT `readSize` DOES TO THE STORED
		// NUMBER. That one is rounded because it is what a `font-size` is written from. This is not
		// written anywhere: the template still hands the sheet the line's own stored size and the
		// STYLESHEET multiplies by the weight, so what is actually painted is 18 x 1.1 = 19.8.
		// Rounded here to 20, the canvas would measure a caption a fifth of a pixel wider than the
		// one on screen -- small, and still the wrong number in the one place whose entire job is to
		// be the right one.
		//
		// ⚠ AND A PLAIN LINE STAYS ZERO rather than becoming the base times the weight, which is
		// the one subtle line here. Zero means "whatever the sheet sets", and the measuring pass
		// answers that by reading a real caption's computed size off the document -- which is the
		// only reading that survives an accessibility skin having an opinion about type. Filling it
		// in here would replace a measurement with a guess on every ordinary line on the board. The
		// ESTIMATE, which has no document to ask, is told the same thing a different way: `basePx`.
		const capPx = captionPx(edge, scales.word);
		const size = curve && edge.label
			? captionSize(edge.label, curve, {
				boardWidthPx, paintedPx: painted?.get(id) ?? null, px: capPx, basePx,
			})
			: null;
		out.push({
			id,
			edge,
			curve,
			size,
			capPx,
			mid: middle,
			anchor: size ? edgeLabelAnchor(curve, RELMAP_BOARD_ASPECT, seat, size.w) : null,
			// The sheet goes through because the head stands off the rim by a PIXEL distance and
			// this board may be any width: see `RELMAP_HEAD_PX`.
			heads: curve
				? edgeArrowheads(curve, RELMAP_BOARD_ASPECT, edge.dir, { boardWidthPx, headPx })
				: [],
		});
	}

	// WHERE THE CAPTIONS SETTLE, and only on a full repaint. `spread` is false for the live drag
	// because that path recomputes ONE person's links per frame and knows nothing about the other
	// captions on the board: re-placing them from a partial view would shuffle chips belonging to
	// links nobody is touching, sixty times a second. The drop's repaint puts them all right, and
	// in between a caption riding the middle of its own moving line is exactly what it looks like.
	if (spread) {
		const anchors = spreadLabels({
			// ⚠ AND THE SIZE EACH ONE IS SET IN, because a caption the reader has made bigger takes
			// more room in the pile. Left out, the spreader would measure every chip at the ordinary
			// twelve, slide the board's quiet captions apart perfectly, and leave the one the table
			// cares about lying across two of them.
			// ⚠ AND THE SEAT THE READER DRAGGED IT TO, where they have. The spreader puts those down
			// first and never moves them (`spreadLabels`); left out, the very next repaint would
			// slide a hand-placed caption back to wherever the board preferred it -- which is the
			// gesture being undone in front of whoever made it.
			labels: out.filter(shape => shape.anchor).map(shape => ({
				id: shape.id, curve: shape.curve, text: shape.edge.label, px: shape.capPx,
				seat: shape.edge.seat,
			})),
			nodes: faces,
			aspect: RELMAP_BOARD_ASPECT,
			r,
			boardWidthPx,
			// What a caption with no size of its own is set in on this board, which is what the
			// spreader has to estimate every plain one at. See `capPx` above.
			basePx,
		});
		for (const shape of out) {
			if (shape.anchor) shape.anchor = anchors.get(shape.id) ?? shape.anchor;
		}
	}

	// WHERE THE LINE GETS OUT OF ITS CAPTION'S WAY, and the last thing done because it depends on
	// where the caption finally settled. Both callers come through here, so a line is broken the
	// same way on a full repaint and under a live drag: without that, dragging a portrait would
	// heal every one of its lines for the length of the gesture and break them again on release.
	for (const shape of out) {
		if (!shape.curve) {
			shape.d = ""; shape.unbroken = ""; shape.cuts = []; shape.unbrokenCuts = [];
			continue;
		}
		// THE SAME LINE WITH NO HOLE IN IT, kept beside the broken one because the reader turning
		// the captions off puts it back (`_paintLineGaps`). It may not reach for `curve.d` -- that
		// is the run end to end, and an end wearing an arrowhead has to stop short of it.
		shape.unbrokenCuts = gapCuts(shape.curve, { boardWidthPx, dir: shape.edge.dir, headPx });
		shape.unbroken = gapPath(shape.curve, shape.unbrokenCuts);
		if (!shape.anchor) { shape.d = shape.unbroken; shape.cuts = shape.unbrokenCuts; continue; }
		// HOW WIDE THIS ONE CAPTION MAY GET, which is its own line's business and not the board's:
		// a long line carries its whole sentence, a short one is still promised a few words. Sent
		// out with the shape because the stylesheet has to paint at exactly the width the gap below
		// was cut for, and the two are only the same number if there is only one of them.
		shape.labelMax = Math.round(captionRoomPx(shape.curve, { boardWidthPx }));
		// THE CAPTION AS IT WAS PAINTED, where anybody has been able to measure it. Counting
		// characters overshoots this font by about a fifth, and every pixel of that overshoot is a
		// pixel of stroke rubbed out for a word that was never there: see `labelSize`. Absent on a
		// first paint, where there is nothing on screen yet to measure -- `_fitGapsToPaint` cuts
		// those gaps again as soon as there is.
		//
		// MEASURED ONCE, ABOVE, because the same number seats the caption: the hole and the words
		// have to be the same stretch of the same line or the words sit beside their own hole.
		cutForCaption(shape, { span: shape.size.w, boardWidthPx, headPx });
	}
	return out;
}

/**
 * Cut one line's stroke for its caption where the caption now sits (`shape.anchor.t`), `span` long: its
 * `d` for the window's SVG and the same pieces as numbers (`cuts`, `gapCuts`) for the Scene's canvas.
 * Every re-cut of a shape goes through here, so the two never describe different lines.
 */
export function cutForCaption(shape, { span, boardWidthPx, headPx }) {
	shape.cuts = gapCuts(shape.curve, { t: shape.anchor.t, span, boardWidthPx, dir: shape.edge.dir, headPx });
	shape.d = gapPath(shape.curve, shape.cuts);
	return shape;
}

/** What a caption that has run out of room ends in. */
const ELLIPSIS = "…";

/**
 * The words that fit one caption, and what they measure.
 *
 * CUT HERE AND NOT BY THE STYLESHEET, because there is no `text-overflow` for text on a path: a
 * glyph past the end of its rail is not drawn, and a caption left uncut would lose its last words
 * silently, with no ellipsis to say that it had. The whole sentence stays in the tooltip.
 *
 * By halving rather than by walking back a character at a time: a sentence cut to a short line can
 * be a hundred characters over, and every probe is free — the measurer is a canvas.
 *
 * Shared with the Scene's board (module/scene/board-plan.js), which cuts its captions the same way.
 */
export function fitCaption(text, roomPx, measure) {
	const said = typeof text === "string" ? text : "";
	const full = measure(said);
	// ⚠ NO ROOM IS NOT NO LIMIT, and reading it as one is how the words used to end up on
	// somebody's face. `captionRoomPx` answers ZERO for a line whose two portraits stand close
	// enough together that nothing can sit between them and still keep its clearance, and a zero
	// taken for "nobody said" put the whole sentence back across both of them. Only a room that is
	// no number at all means as much as it likes; a zero cuts the caption back to its ellipsis,
	// which is still a mark saying there is something written here to open.
	const room = Number.isFinite(Number(roomPx)) ? Math.max(0, Number(roomPx)) : Infinity;
	if (full <= room) return { text: said, width: full };
	const cutAt = n => `${clipText(said, n).trimEnd()}${ELLIPSIS}`;
	let lo = 0;
	let hi = said.length;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (measure(cutAt(mid)) <= room) lo = mid;
		else hi = mid - 1;
	}
	const cut = cutAt(lo);
	return { text: cut, width: measure(cut) };
}
