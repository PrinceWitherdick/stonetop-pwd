// One board of a map, worked out for the CANVAS: everything the Scene's renderer draws, in board pixels.
//
// THE SAME NUMBERS AS THE WINDOW, from the same functions. The window turns a graph into SVG and HTML
// placed in percentages of a sheet that grows with the cast (utils/relmap-geometry.js `boardMetrics`);
// the Scene draws the same sheet with PIXI. Both ask `edgeShapes` for the lines, `groupShapes` for the
// outlines, and the store's own `chipLaid` for the chips, so a portrait, a caption or the gap cut in a
// stroke for one lands in the same place on both, and a change to the layout reaches both at once.
//
// PURE. No PIXI and no document: what it needs from the page (how wide a caption measures, which
// grounds a colour has to stay legible on) is handed in, so the tests can run it with nothing at all.
//
// IN BOARD PIXELS, ORIGIN AT THE SHEET'S TOP LEFT. Where on the Scene that sheet is laid, and at what
// scale, is module/scene/scene-board.js's business, not this file's.

import {
	RELMAP_BOARD_ASPECT, RELMAP_CAPTION_PX, RELMAP_HEAD_PX,
	boardMetricsOf, captionRoomPx, captionSize, edgeLabelAnchor, gapRuns, groupShapes, pxOf,
} from "../utils/relmap-geometry.js";
import {
	RELMAP_DASH_DEFAULT, RELMAP_SIDE_DEFAULT, fanIndexes, isChipImage, readChipIcon,
} from "../relmap/relmap-store.js";
import { inkPaint } from "../relmap/relmap-ink.js";
import { weightScales } from "../relmap/relmap-weights.js";
import { cutForCaption, edgeShapes, fitCaption } from "../utils/relmap-edges.js";

/** The chip layout of somebody wearing none, as the window reads it. */
const NO_CHIPS = Object.freeze({ rows: [], hidden: [] });


/**
 * A line's painted pieces (`gapRuns` of a shape's `cuts`), as quadratics in board pixels. Taken as the
 * numbers the geometry cut them at, never parsed back out of the `d` the window paints.
 */
function runsPx(curve, cuts, board) {
	return gapRuns(curve, cuts).map(run => ({
		from: pxOf(run.from, board), control: pxOf(run.control, board), to: pxOf(run.to, board),
	}));
}

/**
 * Where one line from `edgeShapes` is drawn, in board pixels: its runs broken and whole, its heads, and
 * the spot its caption sits at (null for none). The part of a plan's edge a drag works out again, so
 * the plan and the drag preview read it the same way.
 */
export function edgeGeometry(shape, board) {
	return {
		runs: runsPx(shape.curve, shape.cuts, board),
		whole: runsPx(shape.curve, shape.unbrokenCuts, board),
		heads: shape.heads.map(head => ({ end: head.end, ...pxOf(head, board), angle: Number(head.angle) || 0 })),
		spot: shape.anchor ? { ...pxOf(shape.anchor, board), angle: Number(shape.anchor.angle) || 0 } : null,
	};
}

/**
 * Where one group's outline from `groupShapes` is drawn: its box or oval, and (`nameAt`) the point its
 * name chip hangs from, in board pixels. Shared by the plan and the drag preview, as `edgeGeometry` is.
 *
 * ⚠ `rect` IS WHAT IT IS RESIZED BY, not left/top/right/bottom: for an oval those are the ellipse's
 * own bounds, √2 wider than the rectangle it is drawn through, whose corners are the handles.
 */
export function outlineGeometry(outline, board) {
	const { shape, left, top, right, bottom, cx, cy, rx, ry } = outline;
	return { shape, left, top, right, bottom, cx, cy, rx, ry, rect: { ...outline.rect }, nameAt: pxOf(outline.name, board) };
}

/**
 * Everything the canvas draws for one board.
 *
 * @param {object} graph  a normalized graph (relmap-doc.js `readGraph`).
 * @param {object} [opts]
 * @param {object} [opts.scales]  the reader's weights as multipliers (`weightScales`).
 * @param {(text: string, px: number) => number} [opts.measure]  how wide a caption is set, in board
 *        pixels at `px`; without one, captions are cut by the geometry's estimate alone.
 * @param {number} [opts.basePx]  what a caption with no size of its own is set in on this board.
 * @param {Array<number[]>|null} [opts.grounds]  this reader's grounds, so a colour of the table's own
 *        is shown at a tone they can follow (`inkPaint`).
 * @param {(id: string, node: object) => {name: string, img: string|null, crop?: number[]|null,
 *        missing: boolean, uuid: string}} [opts.person]  who somebody is: the live actor's name and
 *        picture (and its portrait frame's crop) where it resolves, the stored ones otherwise. Without
 *        one, the stored ones.
 * @param {string} [opts.unnamed]  what an unnamed group's name chip says.
 * @returns {object}  `{board, scales, nodes, edges, groups, shapes}`. `shapes` is the
 *          geometry's own, by id, kept for a drag to recompute from.
 */
export function boardPlan(graph, {
	scales = weightScales(), measure = null, basePx = null, grounds = null, person = null, unnamed = "",
} = {}) {
	const board = boardMetricsOf(graph);
	const paint = { grounds };
	const { headPx, plainPx } = planPx(scales, basePx);
	const shapes = edgeShapes(graph, {
		r: board.r, fans: fanIndexes(graph), spread: true, boardWidthPx: board.width, scales,
	});
	if (measure) for (const shape of shapes) seatMeasured(shape, { board, measure, basePx: plainPx, headPx });

	const nodes = Object.entries(graph?.nodes ?? {}).map(([id, node]) => {
		const who = person?.(id, node) ?? {
			name: node.name ?? "", img: node.img || null, missing: false, uuid: node.uuid ?? "",
		};
		const laid = node.chipLaid ?? NO_CHIPS;
		return {
			id,
			...pxOf({ left: node.x, top: node.y }, board),
			name: who.name,
			img: who.img,
			// The part of the picture the face shows, as fractions of it, or null for all of it.
			crop: who.crop ?? null,
			missing: !!who.missing,
			uuid: who.uuid,
			subtitle: node.subtitle ?? "",
			side: node.side ?? RELMAP_SIDE_DEFAULT,
			upright: node.italic === false,
			chipRows: laid.rows.map(row => row.map(chip => {
				// Through the store's own gate, as the window's chips are (`chipIconHtml`): a picture where
				// `isChipImage` says so, a glyph where it is one of ours, nothing otherwise.
				const icon = readChipIcon(chip.icon);
				const image = !!icon && isChipImage(icon);
				return {
					name: chip.name ?? "", glyph: image ? "" : icon, image: image ? icon : "",
					...inkPaint(chip.ink ?? "", paint),
				};
			})),
			chipMore: laid.hidden.length,
		};
	});

	const edges = [];
	for (const shape of shapes) {
		const { id, edge } = shape;
		if (!shape.curve) continue;
		const { spot, ...drawn } = edgeGeometry(shape, board);
		edges.push({
			id,
			a: edge.a,
			b: edge.b,
			...inkPaint(edge.ink, paint),
			dash: edge.dash && edge.dash !== RELMAP_DASH_DEFAULT ? edge.dash : "",
			...drawn,
			caption: captionOf(shape, spot, plainPx),
		});
	}

	const groups = groupShapes(graph ?? {}, board, { wordScale: scales.word }).map(
		({ id, group, members, outline }) => {
			const { nameAt, ...box } = outlineGeometry(outline, board);
			return {
				id,
				members,
				...inkPaint(group.ink, paint),
				dashed: group.dash === "dashed",
				...box,
				// ⚠ THE GROUP'S OWN NAME, or `unnamed`: `groupShapes` hands back an outline and no words, and
				// a name read off it left every group's chip on the Scene empty (tests/scene/scene-board.test.js).
				name: { text: group.name || unnamed, unnamed: !group.name, align: outline.name.align, ...nameAt },
			};
		},
	);

	return { board, scales, nodes, edges, groups, shapes: new Map(shapes.map(s => [s.id, s])) };
}

/** The arrowheads' size and a plain caption's on this board, in board pixels, by the reader's weights. */
function planPx(scales, basePx) {
	return {
		headPx: RELMAP_HEAD_PX * scales.head,
		plainPx: Number(basePx) > 0 ? Number(basePx) : RELMAP_CAPTION_PX * scales.word,
	};
}

/** A plan's caption for one line: the words that fit, where they sit, and what they are set in. Null for none. */
function captionOf(shape, spot, plainPx) {
	const label = shape.edge?.label;
	return spot && label ? { text: shape.fitted ?? label, ...spot, px: shape.capPx > 0 ? shape.capPx : plainPx } : null;
}

/**
 * ONE LINE'S WORDS CHANGED AS THEY ARE TYPED, worked into a drawn plan in place: the caption fitted and
 * seated again, and its stroke re-cut for exactly those words, with nothing else on the board touched.
 * The window's `_sayLine`. Where the words sit along the line is kept; a line with nothing written on
 * it yet takes its middle. Nothing is spread: the repaint after the write puts every caption right.
 *
 * @param {object} plan  from `boardPlan`, as drawn.
 * @param {string} id
 * @param {string} said
 * @param {object} opts
 * @param {(text: string, px: number) => number} opts.measure  as `boardPlan`'s.
 * @param {number} [opts.basePx]  as `boardPlan`'s.
 * @returns {object|null}  the plan's edge, updated; null where the line is not drawn.
 */
export function sayOnPlan(plan, id, said, { measure, basePx = null }) {
	const shape = plan?.shapes?.get(id);
	const edge = plan?.edges?.find(one => one.id === id);
	if (!shape?.curve || !edge) return null;
	const { board } = plan;
	const { headPx, plainPx } = planPx(plan.scales, basePx);
	shape.edge = { ...shape.edge, label: said };
	if (said) {
		shape.anchor ??= shape.mid;
		shape.labelMax ??= Math.round(captionRoomPx(shape.curve, { boardWidthPx: board.width }));
		seatMeasured(shape, { board, measure, basePx: plainPx, headPx });
	} else {
		// Nothing written: the line heals where the words were.
		Object.assign(shape, { anchor: null, size: null, fitted: null, paintedPx: null });
		shape.cuts = shape.unbrokenCuts;
		shape.d = shape.unbroken;
	}
	const { spot, ...drawn } = edgeGeometry(shape, board);
	return Object.assign(edge, drawn, { caption: captionOf(shape, spot, plainPx) });
}

/**
 * One caption cut to the words that fit its line, and the line re-broken for exactly those words:
 * the window's `_seatCaption`, with a measure in place of a laid-out element.
 *
 * WHERE ALONG THE LINE it sits is the spreader's and is kept; what moves is how much room it was
 * credited with, which the estimate errs large on by about a fifth.
 */
function seatMeasured(shape, { board, measure, basePx, headPx }) {
	if (!shape?.curve || !shape.anchor || !shape.edge?.label) return shape;
	const px = shape.capPx > 0 ? shape.capPx : basePx;
	// The room `edgeShapes` worked out for this caption, which the window cuts it to as well.
	const fit = fitCaption(shape.edge.label, shape.labelMax, text => measure(text, px));
	const size = captionSize(shape.edge.label, shape.curve, {
		boardWidthPx: board.width, paintedPx: fit.width, px: shape.capPx, basePx,
	});
	shape.fitted = fit.text;
	// Kept for a drag, which re-cuts this line's gap every frame and must cut it for the same words.
	shape.paintedPx = fit.width;
	shape.size = size;
	shape.anchor = edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, shape.anchor.t, size.w) ?? shape.anchor;
	return cutForCaption(shape, { span: size.w, boardWidthPx: board.width, headPx });
}

/**
 * How far a plan reaches, in board pixels round the sheet's top left: the sheet itself, every face
 * (`r` round each person's middle), and every group's outline. A person may stand well off the sheet
 * (`clampReach`), and this is what the Scene fits on its canvas (scene-board.js `sheetFrame`). The words
 * hung off each face are not in it: their size is only known once they are set (board-graphics.js
 * `extent`).
 *
 * WITH `sheet: false`, THE SHEET IS LEFT OUT: the box round what is drawn alone, which is what a
 * Scene opens centred on (scene-view.js), since a cast standing to one side of a blank sheet looked
 * off-centre on a view centred on the sheet. The sheet again where nothing is drawn.
 *
 * @returns {{left: number, top: number, right: number, bottom: number}}
 */
export function planExtent(plan, { r = 0, sheet = true } = {}) {
	const paper = { left: 0, top: 0, right: plan?.board?.width ?? 0, bottom: plan?.board?.height ?? 0 };
	const box = sheet ? paper : { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
	const take = (left, top, right, bottom) => growBox(box, left, top, right, bottom);
	for (const node of plan?.nodes ?? []) take(node.x - r, node.y - r, node.x + r, node.y + r);
	// An oval's box too is the one round the ellipse (relmap-geometry.js `groupOutline`).
	for (const group of plan?.groups ?? []) take(group.left, group.top, group.right, group.bottom);
	return box.right >= box.left && box.bottom >= box.top ? box : paper;
}

/**
 * `box` grown to take in the rectangle (left, top) to (right, bottom); one with an edge not a number is
 * left out. The one rule for both halves of the Scene's fit (`planExtent`, board-graphics.js `extent`).
 */
export function growBox(box, left, top, right, bottom) {
	if (![left, top, right, bottom].every(Number.isFinite)) return;
	box.left = Math.min(box.left, left);
	box.top = Math.min(box.top, top);
	box.right = Math.max(box.right, right);
	box.bottom = Math.max(box.bottom, bottom);
}

/**
 * HOW A NEW PLAN OF A BOARD DIFFERS FROM THE ONE DRAWN, as far as drawing it goes: null where it is not
 * the same board (somebody, a line or a group come, gone or reordered, or the sheet another size); else
 * who looks different (`people`, by id: their name, picture, label, side or chips) and whether any
 * caption or group's name chip says or wears something else (`words`). Where anything stands is not
 * counted: the canvas layer moves what is drawn to the new plan's places (board-graphics.js `relayout`)
 * and builds only those people again, and draws the whole board only where the words changed.
 *
 * @param {object|null} was  the plan drawn.
 * @param {object} now  the plan to draw.
 * @returns {{people: string[], words: boolean}|null}
 */
export function planChange(was, now) {
	if (!was || !now || was.board?.width !== now.board?.width || was.board?.height !== now.board?.height) return null;
	if (!sameIds(was.nodes, now.nodes) || !sameIds(was.edges, now.edges) || !sameIds(was.groups, now.groups)) return null;
	const people = now.nodes.filter((node, i) => personLook(node) !== personLook(was.nodes[i])).map(node => node.id);
	const words = now.edges.some((edge, i) => captionWords(edge) !== captionWords(was.edges[i]))
		|| now.groups.some((group, i) => nameChip(group) !== nameChip(was.groups[i]));
	return { people, words };
}

/** Do two lists of a plan hold the same ids, in the same order (the order they are drawn in)? */
function sameIds(a, b) {
	return a?.length === b?.length && (a ?? []).every((item, i) => item.id === b[i].id);
}

/**
 * Everything one person is drawn from but where they stand. Kept per node: a plan's nodes are never
 * changed but for where they stand, which this leaves out.
 */
function personLook(node) {
	let look = looks.get(node);
	if (look === undefined) {
		const { x: _x, y: _y, ...rest } = node;
		look = JSON.stringify(rest);
		looks.set(node, look);
	}
	return look;
}

/** `personLook`'s answer for each plan node already asked about: the plan drawn is asked again at every repaint. */
const looks = new WeakMap();

/** What one line's caption says and is set in, or nothing. Its stroke and its spot are drawn again anyway. */
function captionWords(edge) {
	return JSON.stringify([edge.caption?.text ?? null, edge.caption?.px ?? null]);
}

/** What one group's name chip says and the colour of its tab. Its outline and its spot are drawn again anyway. */
function nameChip(group) {
	return JSON.stringify([group.name?.text ?? null, !!group.name?.unnamed, group.inkKey ?? null, group.inkHex ?? null]);
}

/**
 * Whose lines one person is part of, by line id: the lit web a hover shows.
 *
 * @param {object} plan  from `boardPlan`.
 * @param {string|null} id
 * @returns {Set<string>}
 */
export function litLines(plan, id) {
	const lit = new Set();
	if (!id) return lit;
	for (const edge of plan?.edges ?? []) if (edge.a === id || edge.b === id) lit.add(edge.id);
	return lit;
}
