// What on a Scene's board is under a point: a line, or a group's outline. In board pixels.
//
// PURE, as board-plan.js is: the plan in, an id out, so the tests can ask it with nothing drawn. What
// is under the pointer of the things PIXI has set (a caption's words, a group's name, a person's plate)
// is asked of the drawing itself (board-graphics.js), which knows how big they came out.

import { quadAt } from "../utils/relmap-geometry.js";

/** How many straight pieces a stroke's curve is walked in, for a press to find it. */
const STEPS = 16;

/** The nearest point of one segment to `p`, as a distance. */
function segmentDistance(p, a, b) {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const len = dx * dx + dy * dy;
	const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
	return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** The point on a quadratic run (`{from, control, to}`) at `t`: the geometry's own curve, on both axes. */
export function runAt(q, t) {
	return { x: quadAt(q.from.x, q.control.x, q.to.x, t), y: quadAt(q.from.y, q.control.y, q.to.y, t) };
}

/** Is `p` farther than `reach` from the box round a run's three points? The curve is inside that box. */
function outOfReach(p, run, reach) {
	const { from, control, to } = run;
	return p.x < Math.min(from.x, control.x, to.x) - reach || p.x > Math.max(from.x, control.x, to.x) + reach
		|| p.y < Math.min(from.y, control.y, to.y) - reach || p.y > Math.max(from.y, control.y, to.y) + reach;
}

/** How far `p` is from one quadratic run (`{from, control, to}`). */
export function runDistance(p, run) {
	let best = Infinity;
	let last = run.from;
	for (let i = 1; i <= STEPS; i++) {
		const next = runAt(run, i / STEPS);
		best = Math.min(best, segmentDistance(p, last, next));
		last = next;
	}
	return best;
}

/**
 * The line whose stroke passes nearest `p`, within `reach`, or null. The whole stroke is asked, gaps
 * and all: a press on the hole cut for a caption is a press on that line.
 *
 * @param {object} plan  from `boardPlan`.
 * @param {{x: number, y: number}} p
 * @param {number} reach  how far off the stroke a press may land, in board pixels.
 * @returns {string|null}
 */
export function edgeNear(plan, p, reach) {
	let found = null;
	let best = reach;
	for (const edge of plan?.edges ?? []) {
		for (const run of edge.whole ?? edge.runs ?? []) {
			// Asked on every move of the pointer: a run nowhere near is not walked.
			if (outOfReach(p, run, best)) continue;
			const d = runDistance(p, run);
			if (d <= best) {
				best = d;
				found = edge.id;
			}
		}
	}
	return found;
}

/** How far `p` is from one group's outline: its box's four sides, or round its oval. */
export function outlineDistance(p, group) {
	if (group.shape === "oval") {
		const rx = group.rx || 1;
		const ry = group.ry || 1;
		const dx = p.x - group.cx;
		const dy = p.y - group.cy;
		// Along the ray from the middle: where it crosses the ellipse, and how far the point is from there.
		const k = Math.hypot(dx / rx, dy / ry);
		if (!k) return Math.min(rx, ry);
		return Math.abs(Math.hypot(dx, dy) * (1 - 1 / k));
	}
	const { left, top, right, bottom } = group;
	const inside = p.x >= left && p.x <= right && p.y >= top && p.y <= bottom;
	if (inside) return Math.min(p.x - left, right - p.x, p.y - top, bottom - p.y);
	const dx = Math.max(left - p.x, 0, p.x - right);
	const dy = Math.max(top - p.y, 0, p.y - bottom);
	return Math.hypot(dx, dy);
}

/**
 * The group whose outline passes nearest `p`, within `reach`, or null. Only the outline: the open
 * paper inside a group is everybody's, and a press there is not a press on the group.
 */
export function outlineNear(plan, p, reach) {
	let found = null;
	let best = reach;
	for (const group of plan?.groups ?? []) {
		const d = outlineDistance(p, group);
		if (d <= best) {
			best = d;
			found = group.id;
		}
	}
	return found;
}

/**
 * Whose faces are inside a box drawn on the board, by the middle of their face, in the plan's order.
 *
 * @param {object} plan
 * @param {{left: number, top: number, right: number, bottom: number}} box  in board pixels.
 * @returns {string[]}
 */
export function facesIn(plan, box) {
	const left = Math.min(box.left, box.right);
	const right = Math.max(box.left, box.right);
	const top = Math.min(box.top, box.bottom);
	const bottom = Math.max(box.top, box.bottom);
	return (plan?.nodes ?? []).filter(node => node.x >= left && node.x <= right && node.y >= top && node.y <= bottom)
		.map(node => node.id);
}
