// Arrange: the board laid out by its own lines, live, the way a graph view in a notes app lays itself
// out. Every line is a spring pulling its two people together, every person pushes every other away,
// and the whole web drifts until those balance.
//
// ⚠ IT IS THIS READER'S OWN UNTIL THEY KEEP IT. Where somebody stands on a board is where the table
// put them, and a mode that rewrote everybody's layout on everybody's screen sixty times a second
// would throw a campaign's arrangement away the moment one reader got curious, and fight a second
// reader who did the same. So the simulation moves portraits on ONE screen; nothing is written until
// that reader presses Keep, which writes every position at once as one step of their undo.
//
// ⚠ AND THIS FILE IS ONLY THE ARITHMETIC AND ITS CLOCK. No DOM and no document: a graph and a sheet in,
// positions out, one `tick` at a time (`RelmapForces`), and a session (`ForcesSession`) that runs those
// ticks on the frames of whatever browser window it is handed. Whoever shows the board owns the painting
// and the write (dialogs/RelationshipMapWindow.js, "Arrange"), so all of this can be tested by ticking it.
//
// IN BOARD PIXELS AND NOT PERCENTAGES. A portrait is 72 pixels whatever the sheet, and the words on a
// line need room in pixels, so how far apart two people should settle is a pixel distance. Positions
// are stored as percentages of a sheet that is not square (relmap-geometry.js `RELMAP_BOARD_ASPECT`),
// so they are turned into pixels on the way in and back on the way out.
//
// THE MODEL is the usual one for this (a velocity Verlet with friction, after d3-force), cut down to
// the four forces a board of people needs:
//   - LINKS: a spring per pair of people with a line between them, towards `LINK_PX` apart, weaker on
//     somebody who has many lines so a hub does not drag its whole web into one heap. The PULL dial
//     scales it, and it is the one the reader moves.
//   - CHARGE: everybody pushes everybody away, more weakly with distance, so unconnected people do not
//     pile up and a web opens out.
//   - ROOM: two portraits never closer than `ROOM_PX`, so faces and the names hung under them stay
//     readable however hard the pull. And two with a line between them never closer than the words
//     on that line need to be shown whole (`_captionWords`), up to a Pull of 120% and a cap. And nobody
//     inside the outline of a group they have nothing to do with (`_keepOutOfGroups`): where there is not
//     the room, the web is given more rather than anybody reading as one of a group's people. Two groups
//     that share people may overlap, as they must.
//   - CENTRE: a faint pull towards where the layout was when the forces were switched on, so the web
//     settles where the reader was looking instead of drifting off the sheet. And a faint pull of each
//     group's members towards each other, so a group's outline does not stretch across the board. And
//     anybody with no line at all drawn in to a ring round the web (`LOOSE_PULL`), which the Pull
//     tightens with it, rather than left out at the edge of everybody's push.

import {
	RELMAP_CAPTION_PX, RELMAP_LABEL_CLEAR_PX, RELMAP_NODE_PX, clampReach, groupShapes, groupsInside, labelSize,
	personReach, plateReach,
} from "../utils/relmap-geometry.js";
import { pairKey, withSpots } from "./relmap-store.js";
import { steppedWithin } from "./relmap-weights.js";
import { getSetting, setSettingQuietly } from "../settings.js";
import { HostFrame } from "../utils/host-frame.js";

/** The Pull dial, in whole percentages of the springs' own strength. */
export const RELMAP_PULL_MIN = 0;
export const RELMAP_PULL_MAX = 200;
const RELMAP_PULL_STEP = 25;
export const RELMAP_PULL_BASE = 100;

/** Where this reader's Pull is kept: per client and flat across worlds, like the weights' dials. */
export const RELMAP_PULL_SETTING = "relmapForcePull";

/** A Pull read safely: a whole step between the ends, and the base for anything unreadable. */
export function readPull(value) {
	const n = Number(value);
	if (value === null || value === undefined || value === "" || !Number.isFinite(n)) return RELMAP_PULL_BASE;
	return steppedWithin(n, { min: RELMAP_PULL_MIN, max: RELMAP_PULL_MAX, step: RELMAP_PULL_STEP });
}

/** This reader's Pull, or the base where the setting is missing (an older build, a unit test). */
export function getPull() {
	try {
		return readPull(getSetting(RELMAP_PULL_SETTING));
	} catch (_) {
		return RELMAP_PULL_BASE;
	}
}

/** Remember a Pull, and answer the one kept. Not awaited: the dial answers at once. */
export function rememberPull(value) {
	const next = readPull(value);
	if (next !== getPull()) setSettingQuietly(RELMAP_PULL_SETTING, next, "Stonetop | relationship map: could not save the Pull");
	return next;
}

/**
 * A press on the Pull dial, from any view: the button's `data-relmap-step`, one step down (-1) or up (1),
 * or back to the base by its readout (0), as the weight dials' `stepWeight` reads its button. The new
 * Pull is remembered; `moved` says whether it changed.
 *
 * @param {HTMLElement|null} button
 * @returns {{next: number, moved: boolean}}
 */
export function stepPull(button) {
	const step = Number(button?.dataset?.relmapStep) || 0;
	const was = getPull();
	const next = rememberPull(step === 0 ? RELMAP_PULL_BASE : was + step * RELMAP_PULL_STEP);
	return { next, moved: next !== was };
}

// How far apart two people with a line between them settle at a Pull of 100%, in board pixels: a face
// each (72), and room between them for a few words of caption.
const LINK_PX = 230;
// THE PULL MOVES THAT LENGTH AS WELL AS THE SPRINGS' STRENGTH. Strength alone barely showed: a spring
// settles at its own length however stiff it is, so from 100% up the dial mostly made the web steadier
// rather than closer. Above 100% the length shrinks until, at the top of the dial, it is the faces' own
// room (`ROOM_PX`).
// ⚠ AND BELOW 100% THE WHOLE WEB IS DRAWN LARGER (`_fitLinks`), up to `SPREAD_LOW` times at 0%: the
// springs' length, the push's reach by as much, its strength by the square (which is what grows a web
// of the same shape by that much), and the box it is aimed at in the window's view (`_aim`) by as much,
// so a web turned down spills past the view and the reader zooms out for it. Longer springs alone
// barely showed (2026-12-20): the pull to fill the view set the web's size whatever the Pull, and every
// Pull from 25% to 100% settled the same.
const SPREAD_LOW = 2;
// How hard everybody pushes everybody else away, and the distance past which they stop. The push is
// `CHARGE / distance`, so it is the balance of this against the springs that sets how open the web is.
const CHARGE = 3200;
const CHARGE_REACH_PX = 900;
// The least room between two portraits' centres: a face, and the width of a name under it.
const ROOM_PX = 150;
// THE ROOM A CAPTION NEEDS. A line's words get its rim-to-rim length less a clear stretch at each end
// (relmap-geometry.js `captionRoomPx`), so two people whose line says something are kept at least that
// far apart, centre to centre: the words, the clearance twice, a face (half at each end), and a little
// slack for a bowed line's ends sitting a touch off the straight run. Held only up to `CAPTION_CAP_PX`
// of words: a caption longer than that would throw its two people across the board, so past it the pair
// stops there and the words are cut as ever, the whole sentence still in the tooltip and the tie bar.
const CAPTION_CAP_PX = 500;
const CAPTION_SLACK_PX = 8;
// UP TO THIS PULL THE WORDS ARE KEPT WHOLE, and past it they give way: the room kept for them shrinks
// evenly from all of it here to none at the top of the dial, where a pair is held only by `ROOM_PX` and
// its caption is cut to the line it has. A reader turning the dial up past this is asking for a tighter
// web than its words allow.
const CAPTION_KEEP_PULL = 120;
// What a caption's room costs before its words: the clearance at each end, a face, and the slack.
const CAPTION_BASE_PX = 2 * RELMAP_LABEL_CLEAR_PX + RELMAP_NODE_PX + CAPTION_SLACK_PX;
// The faint pulls: towards the middle of the layout as it was, and of each group towards its own middle.
const CENTRE = 0.02;
const COHESION = 0.04;
// THE LOOSE, people with no line at all, drawn in to a ring round the web: one spring's length (at this
// Pull, `_fitLinks`) past how far the linked stand from its middle ON AVERAGE. Left to the faint pull
// above, everybody's push held them out at the edge of its reach, near a thousand pixels off whatever the
// Pull, and turning the Pull up shrank the web away from them. Inside the ring they are left alone, so
// the push spaces them round it; outside it, this draws them in by how far out they are.
//
// ⚠ ON AVERAGE AND NOT THE FURTHEST: one linked person flung out on a long line put the ring a couple of
// hundred pixels further off than the web looks. And strong, because everybody's push on somebody at
// the web's edge is strong: at a tenth of this they still sat two hundred pixels outside the ring.
const LOOSE_PULL = 0.6;
// THE WINDOW'S VIEW, where the view has said what it shows (`setView`), so a reader arranging what they
// can see is not left with faces and lines laid out off screen.
//
// SIZED BY A PULL TO ITS MIDDLE, NOT HELD BY ITS EDGES. Everybody pushing everybody away spreads a web
// as far as the push reaches, and walls alone only stopped the outermost: they piled up along the edges
// with the middle of the window empty. A crowd pushing itself apart against a pull to one point settles
// as an evenly filled disc instead, and the pull that makes that disc a given size follows from the push:
// `n * CHARGE / radius²` (the push of a filled disc at its rim is `n * CHARGE / radius`, and a pull of
// `k * radius` meets it). So the pull is worked out across and down from the view's half-width and
// half-height (`VIEW_FIT` of it, the springs pulling the web in further still), and the web fills the
// window's shape. `VIEW_PULL` then draws back anybody still past an edge, gently: the backstop.
//
// ⚠ AND IT GIVES. The room between faces and for each caption (the hard pass, last) is kept whatever
// these say, so a web too big for the view spills past its edges rather than being crushed into it: the
// view is aimed at, and the faces' and words' room is the limit.
//
// The margin keeps a face whole inside the edge and the name, label and chips hung under it too, in
// board pixels (they are drawn at the board's scale): a face's half and some at the sides and top, and
// the name, a label's lines and a row of chips below.
const VIEW_FIT = 1;
// ⚠ AND NO STRONGER THAN THIS. A small view at a high Pull asked for a pull to the middle near one, and
// against the groups' hard rule (`GROUP_CLEAR_PX`), which can put somebody a long way out in one tick,
// that flung them back past the middle and further out each time: the board ran off to millions of
// pixels within half a second. Held here, it only squeezes a small view at the top of the dial a little
// less hard.
const VIEW_FIT_MAX = 0.3;
const VIEW_PULL = 0.1;
// The least room each person is given in the view, as a share of a spring's length at this Pull, across
// and down (`_aim`): the limit past which a view too small is aimed past rather than crammed into.
const VIEW_CELL = 1;
const VIEW_MARGIN = Object.freeze({ side: 72, top: 48, bottom: 110 });
// A view that has moved less than this on every edge, in board pixels, is the same view: a repaint or
// a pixel of rounding does not set the web moving again.
const VIEW_SAME_PX = 12;
// NOBODY INSIDE A GROUP THEY ARE NOT IN. Squeezed into a small view, or drawn in to the web from the
// edge, a person could land inside another group's outline and read as one of its people: the outline is
// drawn round where its people stand, and says nothing about who else happens to be standing in it. So,
// as a hard rule beside the faces' room, anybody whose face or name plate is inside the outline of a
// group they are not in is put just outside it, the shortest way, with this much paper to spare (board
// pixels). The group's own people are never moved by it, nor anybody held or put there by another reader.
const GROUP_CLEAR_PX = 10;
// How far into that a plate may reach and still be clear of the outline: a person put exactly on its
// line by the rule is on it to within the last bit of a float, and is not inside it.
const GROUP_TOUCH_PX = 0.5;
// The most rounds of that a tick takes, each with the outlines worked out again (`_keepOutOfGroups`).
const GROUP_ROUNDS = 8;
// ⚠ AND NO FURTHER THAN THIS IN ONE GO (board pixels, each time the rule runs: twice a tick). Put out of
// one group at once, a person dragged the outline of every group they are IN with them, over the next
// person, who dragged theirs over the next: with nothing to stop it the outlines grew round each other
// without end, and a board ran off to a hundred thousand pixels in a second. A step at a time, the
// springs and the pull to the middle answer each step before the next, and a group that has to give way
// gives way over a few frames instead.
const GROUP_STEP_PX = 40;
// ⚠ AND NEVER OUT PAST A FENCE, this many times the size of what the forces aim at (`_groupFence`). Two
// groups that share somebody, drawn as ovals, can ask for something the board cannot give: putting one
// group's people out of the other stretches their own oval over the other's people, and so round again,
// a step at a time but without end, until the board had wandered off five thousand pixels. Where the
// groups can be kept apart they still are; where they cannot, this is where the spiral stops, and some
// overlap is left rather than a board nobody can find.
const GROUP_FENCE = 2;
// IF THERE IS NOT THE ROOM, MORE ROOM RATHER THAN SOMEBODY IN THE WRONG GROUP. What squeezes a person into
// a group they are not in is the pull into a small view (`_aim`), so for every tick that ends with somebody
// still being put out of one, what the forces aim at grows by this share, up to this many times its size.
// Never back down within one view and Pull, which would only squeeze them in again; a new view or Pull
// asks afresh.
const GROUP_ROOM_STEP = 1.01;
const GROUP_ROOM_MAX = 2.5;
// How far inside an outline somebody has to be still standing, after the rule has had its rounds, for the
// tick to count as one without the room (board pixels): less than this is a step from being out.
const GROUP_STILL_IN_PX = 2;
// How stiff the springs are at a Pull of 100%, as a share of d3's own default. Past about one a spring
// overshoots its own length every tick and the pair rings instead of settling, so the dial's top end
// (200%) is held just short of that.
const LINK_STIFF = 0.45;

// How the motion dies away. `alpha` is the heat: every force is scaled by it, it falls by `DECAY` of
// the way to its target every tick, and the web is at rest below `ALPHA_MIN` (`SETTLE_TICKS` from a cold
// start, three seconds at sixty frames; a little under that from a nudge, a drop or a new Pull).
// `FRICTION` is the share of its speed a portrait keeps.
//
// THREE SECONDS AND NOT FIVE: at 300 ticks the last of the heat was spent on a slow glide the web had no
// more use for, every portrait creeping on for seconds after it had plainly arrived. The layouts it comes
// to are the same to a few pixels either way (line lengths, spread, captions cut, people in view).
const ALPHA_MIN = 0.002;
const SETTLE_TICKS = 180;
const DECAY = 1 - Math.pow(ALPHA_MIN, 1 / SETTLE_TICKS);
const FRICTION = 0.6;
// The heat a held portrait keeps the web at while it is carried, so everything round it follows the
// hand, and the heat a change (a new pull, somebody added) starts the web back up at.
const RELMAP_FORCES_HELD = 0.3;
const RELMAP_FORCES_NUDGE = 0.5;

/**
 * The ways one person could step just clear of a group's outline (`GROUP_CLEAR_PX`), each `{x, y}` in
 * board pixels, shortest first; none where they are clear of it already.
 *
 * - A BOX: out through each of its four sides.
 * - An OVAL: straight out from its middle through where they stand, and straight across or up and down.
 *   The plate is a rectangle, so "clear" is its nearest point to the middle lying outside the ellipse;
 *   found by halving rather than solved, a dozen cheap steps for a shape a person barely overlaps.
 *
 * ⚠ MORE THAN ONE WAY OUT, because the shortest can be into another group: somebody standing where a
 * box and an oval overlap, in neither, was put out of the box into the oval and out of the oval back
 * into the box, for good. `_keepOutOfGroups` takes the shortest way that lands clear of both.
 *
 * @param {object} outline  from `groupOutline`, in board pixels.
 * @param {{x: number, y: number}} at  the person's face, in board pixels.
 * @param {{left: number, right: number, top: number, bottom: number}} plate  how far they reach (`plateReach`).
 */
export function outlineExits(outline, at, plate) {
	const gap = GROUP_CLEAR_PX;
	const reach = { left: plate.left + gap, right: plate.right + gap, top: plate.top + gap, bottom: plate.bottom + gap };
	const byLength = (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y);
	if (outline.shape === "oval") {
		const { cx, cy, rx, ry } = outline;
		if (!(rx > 0) || !(ry > 0)) return [];
		// Inside, for a plate held in by `shy` pixels on every side.
		const inside = (x, y, shy = 0) => {
			const px = Math.min(Math.max(cx, x - reach.left + shy), x + reach.right - shy);
			const py = Math.min(Math.max(cy, y - reach.top + shy), y + reach.bottom - shy);
			return ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1;
		};
		// Clear by less than half a pixel is clear: somebody put exactly on the line is not inside it.
		if (!inside(at.x, at.y, GROUP_TOUCH_PX)) return [];
		const far = 2 * (rx + ry) + reach.left + reach.right + reach.top + reach.bottom;
		const along = (dx, dy) => {
			let lo = 0; let hi = far;
			for (let step = 0; step < 14; step++) {
				const mid = (lo + hi) / 2;
				if (inside(at.x + dx * mid, at.y + dy * mid)) lo = mid; else hi = mid;
			}
			return { x: dx * hi, y: dy * hi };
		};
		let dx = at.x - cx; let dy = at.y - cy;
		const d = Math.hypot(dx, dy);
		// Standing on the very middle: straight out is out through the nearer end of the shorter axis.
		if (d < 1e-6) { dx = rx <= ry ? 1 : 0; dy = rx <= ry ? 0 : -1; } else { dx /= d; dy /= d; }
		return [along(dx, dy), along(-1, 0), along(1, 0), along(0, -1), along(0, 1)].sort(byLength);
	}
	const { left, top, right, bottom } = outline;
	if (![left, top, right, bottom].every(Number.isFinite)) return [];
	const toLeft = at.x + reach.right - left;
	const toRight = right - (at.x - reach.left);
	const toTop = at.y + reach.bottom - top;
	const toBottom = bottom - (at.y - reach.top);
	// Clear by less than half a pixel is clear: somebody put exactly on the line is not inside it.
	if (Math.min(toLeft, toRight, toTop, toBottom) <= GROUP_TOUCH_PX) return [];
	return [{ x: -toLeft, y: 0 }, { x: toRight, y: 0 }, { x: 0, y: -toTop }, { x: 0, y: toBottom }].sort(byLength);
}

/** The shortest way out of a group's outline (`outlineExits`), or null for somebody already clear of it. */
export function outOfOutline(outline, at, plate) {
	return outlineExits(outline, at, plate)[0] ?? null;
}


/**
 * A window's view as the forces keep to it: four finite edges in board pixels, taken in by
 * `VIEW_MARGIN`; null for anything else. A view too small to hold the margin on an axis keeps only its
 * middle on that axis, so the web is still drawn to the middle of what is shown and spills evenly.
 */
function readView(view) {
	const edges = ["left", "top", "right", "bottom"].map(side => Number(view?.[side]));
	if (!view || edges.some(n => !Number.isFinite(n))) return null;
	const [left, top, right, bottom] = edges;
	if (!(right > left) || !(bottom > top)) return null;
	const inset = (from, to, a, b) => (to - from > a + b ? [from + a, to - b] : Array(2).fill((from + a + to - b) / 2));
	const [l, r] = inset(left, right, VIEW_MARGIN.side, VIEW_MARGIN.side);
	const [t, b] = inset(top, bottom, VIEW_MARGIN.top, VIEW_MARGIN.bottom);
	return { left: l, top: t, right: r, bottom: b };
}

/**
 * The simulation for one board.
 *
 * @param {object} graph  the board as read (`normalizeGraph`): its nodes, edges and groups.
 * @param {{width: number, height: number}} sheet  the sheet in board pixels (`boardMetrics`).
 * @param {{pull?: number, captionPx?: (edge: object) => number|null}} options  `captionPx` is the
 *        painted width of a line's whole caption in board pixels, from whoever has a font to measure
 *        it in; missing, or answering nothing, the caption is estimated by its characters (`labelSize`).
 */
export class RelmapForces {
	constructor(graph, sheet, { pull = RELMAP_PULL_BASE, captionPx = null } = {}) {
		this.pull = readPull(pull);
		/** How wide one line's whole caption is painted, in board pixels, as the view measures it. */
		this._captionPx = typeof captionPx === "function" ? captionPx : null;
		this.alpha = 1;
		this.alphaTarget = 0;
		/** What the window shows, `{left, top, right, bottom}` in board pixels and inside its margin, or
		 * null for no window to keep to (`setView`). */
		this._view = null;
		/** id -> { x, y, vx, vy, fx, fy, pinned } in board pixels; `fx` set while it is held, `pinned`
		 * while it stands where somebody else put it (`update`). */
		this.nodes = new Map();
		/** `nodes`' values as an array for `tick`, made again only when `update` adds or drops somebody;
		 * `_ids` their keys in the same order, for the room pass's look-ups. */
		this._list = null;
		this._ids = null;
		/** Where the document had each person when it was last read, in percentages. */
		this.stored = new Map();
		this.sheet = { width: 1, height: 1 };
		this.update(graph, sheet, { fresh: true });
	}

	/**
	 * The board has changed under the forces: somebody added, taken off, linked or grouped, the sheet
	 * grown, or a person MOVED in the document (another reader dragging them, or an undo). Each moved
	 * person is put where the document now has them, because that is a deliberate move somebody made,
	 * and the web picks up from there.
	 *
	 * ⚠ AND STAYS THERE (`pinned`): the web flows round them, and they are not carried off. Left free,
	 * the forces drifted them away from where the other reader had just put them, and a Keep pressed
	 * after that wrote this reader's drift over the other reader's move, for the whole table. Pinned,
	 * they stand where the document has them, so Keep has nothing of theirs to write. Until THIS reader
	 * puts them somewhere, a drop or an arrow key (`release` with `put`), which is a move of their own;
	 * carried (`hold`) they follow the hand, and a carry abandoned leaves them pinned where they were.
	 */
	update(graph, sheet, { fresh = false } = {}) {
		const width = Math.max(1, Number(sheet?.width) || 1);
		const height = Math.max(1, Number(sheet?.height) || 1);
		// A SHEET THAT HAS GROWN keeps everybody at the same percentage, which is where the board paints
		// them; the pixels between them grow with it. And the middle they are faintly pulled towards
		// with them, or a grown sheet drew the whole web towards a point that is no longer its middle.
		if (width !== this.sheet.width || height !== this.sheet.height) {
			const sx = width / this.sheet.width;
			const sy = height / this.sheet.height;
			for (const node of this.nodes.values()) {
				node.x *= sx; node.y *= sy; node.vx *= sx; node.vy *= sy;
				if (node.fx !== null) { node.fx *= sx; node.fy *= sy; }
			}
			if (this._centre) this._centre = { x: this._centre.x * sx, y: this._centre.y * sy };
			// And the view, which the window says again in the new sheet's pixels once it has re-fitted.
			const v = this._view;
			if (v) this._view = { left: v.left * sx, top: v.top * sy, right: v.right * sx, bottom: v.bottom * sy };
			if (this._spread) this._spread = { hw: this._spread.hw * sx, hh: this._spread.hh * sy };
			this.sheet = { width, height };
		}
		const people = graph?.nodes ?? {};
		let changed = fresh;
		this._list = null;
		this._ids = null;
		for (const id of [...this.nodes.keys()]) {
			if (!people[id]) { this.nodes.delete(id); this.stored.delete(id); changed = true; }
		}
		let index = 0;
		for (const [id, person] of Object.entries(people)) {
			index++;
			const was = this.stored.get(id);
			const now = { x: Number(person.x) || 0, y: Number(person.y) || 0 };
			this.stored.set(id, now);
			const node = this.nodes.get(id);
			if (!node) {
				this.nodes.set(id, { ...this._placed(now, index), vx: 0, vy: 0, fx: null, fy: null, pinned: false });
				changed = true;
			} else if (was && (was.x !== now.x || was.y !== now.y) && node.fx === null) {
				// EXACTLY where it has them, not parted from a face already there (`_placed`): pinned, they
				// are what the others are pushed off, and a ring's half pixel would be a move for Keep to write.
				Object.assign(node, this._toPx(now), { vx: 0, vy: 0, pinned: true });
				changed = true;
			}
		}
		// THE SPRINGS, one per PAIR however many lines join them: three lines between the same two people
		// say more about them, not that they should stand three times closer.
		// And the room a pair needs is its LONGEST caption's: each of their lines carries its own words.
		const pairs = new Map();
		const words = new Map();
		for (const edge of Object.values(graph?.edges ?? {})) {
			if (!this.nodes.has(edge.a) || !this.nodes.has(edge.b) || edge.a === edge.b) continue;
			const key = pairKey(edge.a, edge.b);
			pairs.set(key, [edge.a, edge.b]);
			words.set(key, Math.max(words.get(key) ?? 0, this._captionWords(edge)));
		}
		const degree = new Map();
		for (const [a, b] of pairs.values()) {
			degree.set(a, (degree.get(a) ?? 0) + 1);
			degree.set(b, (degree.get(b) ?? 0) + 1);
		}
		const links = [...pairs].map(([key, [a, b]]) => ({
			a, b,
			// How wide the pair's longest caption is, in board pixels: what `_fitLinks` keeps room for.
			words: words.get(key),
			// d3's own rule: a spring is as weak as its busier end is busy, and the lighter end moves more.
			share: 1 / Math.min(degree.get(a), degree.get(b)),
			bias: degree.get(a) / (degree.get(a) + degree.get(b)),
		}));
		// A CAPTION WRITTEN OR CHANGED while the forces run moves its pair apart (or lets them closer), so
		// its width is compared as well as who is joined.
		const same = (l, m) => pairKey(l.a, l.b) === pairKey(m.a, m.b) && l.words === m.words;
		if (links.length !== this.links?.length || links.some((l, i) => !same(l, this.links[i]))) changed = true;
		this.links = links;
		/** Who has no line to anybody: drawn in to the web's ring (`LOOSE_PULL`). */
		this._loose = new Set([...this.nodes.keys()].filter(id => !degree.has(id)));
		this._fitLinks();
		const groups = Object.values(graph?.groups ?? {})
			.map(group => Object.keys(group.members ?? {}).filter(id => this.nodes.has(id)))
			.filter(members => members.length > 1);
		// A GROUP MADE, DELETED OR CHANGED pulls its members together differently, so the web moves again
		// to find the new balance, as it does for a line drawn. Compared by who is in each, in order.
		const said = list => JSON.stringify(list.map(members => [...members].sort()));
		if (!this.groups || said(groups) !== said(this.groups)) changed = true;
		this.groups = groups;
		// THE GROUPS AS THEIR OUTLINES ARE DRAWN, for keeping everybody else out of them (`_keepOutOfGroups`):
		// each group's own record (shape, how far it was resized), which lie inside which, who is in each,
		// and a stand-in for each person that the outline builder reads names, labels and chips off, with
		// the spot where the forces have them laid over it on every tick.
		this._groupsDrawn = graph?.groups ?? {};
		this._within = groupsInside(this._groupsDrawn);
		this._memberOf = new Map(Object.entries(this._groupsDrawn)
			.map(([id, group]) => [id, new Set(Object.keys(group?.members ?? {}))]));
		this._standIns = {};
		for (const [id, person] of Object.entries(people)) if (this.nodes.has(id)) this._standIns[id] = Object.create(person);
		/** How far each person's face and plate reach (`plateReach`), by id: where they stand changes nothing of it. */
		this._plates = new Map();
		// FAMILIES: groups joined by sharing anybody (a group inside another shares all its people), each
		// family's groups together. People in one family are in no other's, so two families can always be
		// drawn apart; within a family they are kept apart only where that cannot stretch it (`_keepOutOfGroups`).
		const familyOf = new Map(Object.keys(this._groupsDrawn).map(id => [id, id]));
		const root = id => { while (familyOf.get(id) !== id) id = familyOf.get(id); return id; };
		const firstGroupOf = new Map();
		for (const [groupId, inside] of this._memberOf) {
			for (const personId of inside) {
				const seen = firstGroupOf.get(personId);
				if (seen === undefined) firstGroupOf.set(personId, groupId);
				else familyOf.set(root(groupId), root(seen));
			}
		}
		this._familyOfGroup = new Map([...familyOf.keys()].map(id => [id, root(id)]));
		this._familyOfPerson = new Map([...firstGroupOf].map(([personId, groupId]) => [personId, root(groupId)]));
		if (fresh) { this._centre = this._middle(); this._spread = this._extent(); }
		if (changed && !fresh) this.heat(RELMAP_FORCES_NUDGE);
	}

	/**
	 * Where somebody arriving from the document stands, in board pixels: exactly where it has them, so a
	 * Keep pressed before anything moved writes nothing. Unless somebody else already stands on that very
	 * spot (pasted in twice, or put down on top of each other), when they are parted a little, in a ring
	 * by their order, or nothing would ever push the two apart.
	 */
	_placed(spot, index, self = null) {
		const at = this._toPx(spot);
		const taken = [...this.nodes].some(([id, n]) => id !== self && Math.abs(n.x - at.x) < 0.5 && Math.abs(n.y - at.y) < 0.5);
		return taken ? this._toPx(spot, index) : at;
	}

	/** A spot in percentages as board pixels, nudged round a ring by `index` when one is given. */
	_toPx({ x, y }, index = null) {
		const angle = (index ?? 0) * 2.399963;
		const nudge = index === null ? 0 : 0.5 + (index % 7) * 0.1;
		return {
			x: (x / 100) * this.sheet.width + Math.cos(angle) * nudge,
			y: (y / 100) * this.sheet.height + Math.sin(angle) * nudge,
		};
	}

	/**
	 * Each spring's floor (`room`) and own length (`rest`) at this Pull, and the floors as the hard pass
	 * looks them up. Again for every new Pull (`setPull`) as well as every change to the board.
	 *
	 * - `room`: never closer than the faces allow, or than the caption needs to be shown whole while the
	 *   Pull is at most `CAPTION_KEEP_PULL`; above it, less and less of the caption's room is kept.
	 * - `rest`: the spring's length at this Pull, and never shorter than the floor, or it would sit
	 *   pressed against it.
	 * - `_openOut`: how much larger the web is drawn below 100% (`SPREAD_LOW`), for the push and the
	 *   view's box (`tick`, `_aim`).
	 */
	_fitLinks() {
		const pull = this.pull;
		const keep = Math.min(1, Math.max(0, (RELMAP_PULL_MAX - pull) / (RELMAP_PULL_MAX - CAPTION_KEEP_PULL)));
		const tight = ROOM_PX / LINK_PX;
		this._openOut = pull < RELMAP_PULL_BASE ? 1 + ((RELMAP_PULL_BASE - pull) / RELMAP_PULL_BASE) * (SPREAD_LOW - 1) : 1;
		const reach = pull <= RELMAP_PULL_BASE
			? this._openOut
			: 1 - ((pull - RELMAP_PULL_BASE) / (RELMAP_PULL_MAX - RELMAP_PULL_BASE)) * (1 - tight);
		// How far outside the web the loose are drawn in to: one spring's length at this Pull.
		this._ringGap = LINK_PX * reach;
		// Looked up both ways round by id, for the hard pass that asks it of every pair every tick.
		this._room = new Map();
		for (const link of this.links ?? []) {
			link.room = link.words > 0 ? Math.max(ROOM_PX, CAPTION_BASE_PX + link.words * keep) : ROOM_PX;
			link.rest = Math.max(link.room, LINK_PX * reach);
			if (link.room <= ROOM_PX) continue;
			const { a, b, room } = link;
			if (!this._room.has(a)) this._room.set(a, new Map());
			if (!this._room.has(b)) this._room.set(b, new Map());
			this._room.get(a).set(b, room);
			this._room.get(b).set(a, room);
		}
	}

	/**
	 * How wide this line's whole caption is, in board pixels and held to `CAPTION_CAP_PX`; nothing for a
	 * line with nothing written on it. What a pair is kept apart for (`_fitLinks`).
	 */
	_captionWords(edge) {
		const said = typeof edge?.label === "string" ? edge.label : "";
		if (!said) return 0;
		let wide = null;
		try {
			wide = this._captionPx?.(edge);
		} catch (_) {
			wide = null;
		}
		// THE ESTIMATE WHERE NOTHING WAS MEASURED, in pixels (a board 100 wide is one pixel a unit). It
		// errs about a fifth large, which here only leaves a little more room than the words need.
		if (!(Number(wide) > 0)) wide = labelSize(said, 100, Infinity, null, edge.size, RELMAP_CAPTION_PX).w;
		return Math.min(Number(wide), CAPTION_CAP_PX);
	}

	_middle() {
		let x = 0; let y = 0;
		for (const node of this.nodes.values()) { x += node.x; y += node.y; }
		const n = Math.max(1, this.nodes.size);
		return { x: x / n, y: y / n };
	}

	/** Half the width and height of the layout as the forces were switched on, in board pixels, and no
	 * less than a spring's length: what `_groupFence` is drawn round where there is no view. */
	_extent() {
		let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
		for (const node of this.nodes.values()) {
			left = Math.min(left, node.x); right = Math.max(right, node.x);
			top = Math.min(top, node.y); bottom = Math.max(bottom, node.y);
		}
		if (!Number.isFinite(left)) return { hw: LINK_PX, hh: LINK_PX };
		return { hw: Math.max(LINK_PX, (right - left) / 2), hh: Math.max(LINK_PX, (bottom - top) / 2) };
	}

	/**
	 * How far out the groups' hard rule may put anybody (`GROUP_FENCE`): a square `GROUP_FENCE` times the longer side of
	 * size of what the forces aim at (`_aim`), round its middle; with no view, of the layout as the forces
	 * began, round its middle then.
	 */
	_groupFence(n) {
		const aim = this._aim(n);
		const middle = aim ? { x: aim.cx, y: aim.cy } : this._centre;
		const half = aim ? { hw: aim.hw, hh: aim.hh } : (this._spread ??= this._extent());
		// SQUARE, on the longer side: a narrow view gave a narrow fence, narrower than an oval drawn round a
		// row of people, and nobody standing in it could be put out of it sideways at all.
		const reach = Math.max(half.hw, half.hh) * GROUP_FENCE;
		const hw = reach; const hh = reach;
		return { left: middle.x - hw, right: middle.x + hw, top: middle.y - hh, bottom: middle.y + hh };
	}

	/** A new Pull, in percent. The web starts moving again to find its new balance. */
	setPull(pull) {
		const next = readPull(pull);
		if (next === this.pull) return;
		this.pull = next;
		this._roomy = 1;
		this._fitLinks();
		this.heat(RELMAP_FORCES_NUDGE);
	}

	/**
	 * What the window shows of the board, `{left, top, right, bottom}` in board pixels, or null for
	 * nothing to keep to. Taken in by `VIEW_MARGIN`, so faces and the names under them land inside it.
	 * A view moved further than `VIEW_SAME_PX` starts the web moving again, to settle into it. Answers
	 * whether it did.
	 */
	setView(view) {
		const was = this._view;
		const next = readView(view);
		if (!next && !was) return false;
		const same = next && was
			&& ["left", "top", "right", "bottom"].every(side => Math.abs(next[side] - was[side]) < VIEW_SAME_PX);
		if (same) return false;
		this._view = next;
		// A new view is a new question about room: asked afresh (`GROUP_ROOM`).
		this._roomy = 1;
		this.heat(RELMAP_FORCES_NUDGE);
		return true;
	}

	/** Start the web moving again, at least this hot. */
	heat(alpha = RELMAP_FORCES_NUDGE) {
		this.alpha = Math.max(this.alpha, alpha);
	}

	/**
	 * A person is being carried, at `at` (percentages): pinned there, and the web kept warm round them
	 * so the rest follows the hand. `null` lets go of them where the forces have them.
	 */
	hold(id, at) {
		const node = this.nodes.get(id);
		if (!node) return;
		const px = this._toPx(at);
		node.fx = px.x; node.fy = px.y;
		node.x = px.x; node.y = px.y;
		node.vx = 0; node.vy = 0;
		this.alphaTarget = RELMAP_FORCES_HELD;
		this.heat(RELMAP_FORCES_HELD);
	}

	/**
	 * Let go of somebody held, at `at` if given (where they were dropped, or put back to).
	 *
	 * `put` is whether this reader PUT them there, a drop or an arrow key's: theirs from then on, and
	 * no longer pinned where somebody else had put them (`update`). A drag abandoned and sent back to
	 * where it was picked up from is not a put, and leaves a pin as it was.
	 */
	release(id, at = null, { put = !!at } = {}) {
		const node = this.nodes.get(id);
		if (!node) return;
		if (at) Object.assign(node, this._toPx(at));
		node.fx = null; node.fy = null;
		node.vx = 0; node.vy = 0;
		if (put) node.pinned = false;
		if (!this.anyHeld()) this.alphaTarget = 0;
	}

	/** Who is being held. */
	held() {
		return [...this.nodes].filter(([, node]) => node.fx !== null).map(([id]) => id);
	}

	/** Whether anybody is being held: `held().length`, without the arrays, for every frame. */
	anyHeld() {
		for (const node of this.nodes.values()) if (node.fx !== null) return true;
		return false;
	}

	/** At rest: cold, and nobody held keeping it warm. */
	get settled() {
		return this.alpha < ALPHA_MIN && this.alphaTarget === 0;
	}

	/** One step of the simulation. Answers whether anything is still moving. */
	tick() {
		if (this.settled) return false;
		this.alpha += (this.alphaTarget - this.alpha) * DECAY;
		const alpha = this.alpha;
		const list = this._list ??= [...this.nodes.values()];
		const ids = this._ids ??= [...this.nodes.keys()];
		const nodes = this.nodes;

		// THE SPRINGS. Worked out from where each end WILL be (position plus speed), as d3 does, which is
		// what keeps a stiff spring from ringing.
		const strength = (this.pull / 100) * LINK_STIFF * alpha;
		if (strength > 0) {
			for (const { a, b, share, bias, rest } of this.links) {
				const na = nodes.get(a); const nb = nodes.get(b);
				let dx = nb.x + nb.vx - na.x - na.vx;
				let dy = nb.y + nb.vy - na.y - na.vy;
				const d = Math.hypot(dx, dy) || 1e-6;
				const k = ((d - rest) / d) * strength * share;
				dx *= k; dy *= k;
				nb.vx -= dx * bias; nb.vy -= dy * bias;
				na.vx += dx * (1 - bias); na.vy += dy * (1 - bias);
			}
		}

		// THE PUSH, everybody on everybody. A board is tens of people, not thousands, so the plain pairwise
		// sum is cheaper than building a tree to approximate it. Below a Pull of 100% it reaches further and
		// pushes harder (`_openOut`), so the whole web opens out.
		const open = this._openOut ?? 1;
		const charge = CHARGE * open * open;
		const chargeReach = CHARGE_REACH_PX * open;
		for (let i = 0; i < list.length; i++) {
			const p = list[i];
			for (let j = i + 1; j < list.length; j++) {
				const q = list[j];
				const dx = q.x - p.x; const dy = q.y - p.y;
				let d2 = dx * dx + dy * dy;
				if (d2 > chargeReach * chargeReach) continue;
				d2 = Math.max(d2, 100);
				const f = (charge * alpha) / d2;
				p.vx -= dx * f; p.vy -= dy * f;
				q.vx += dx * f; q.vy += dy * f;
			}
		}

		// THE PULLS TO A MIDDLE: what the window shows, as strong across and down as fills it (`VIEW_FIT`)
		// and no harder than the web can comfortably take (`_aim`); or, with no view, a faint one to the
		// layout's middle as it was. And each group's.
		const aim = this._aim(list.length);
		const centre = aim ? { x: aim.cx, y: aim.cy } : this._centre;
		// The push as it is at this Pull (`charge`), so the box grown with it (`_aim`) is filled the same way.
		const fit = (half) => Math.min(VIEW_FIT_MAX, Math.max(CENTRE, (charge * list.length) / (VIEW_FIT * Math.max(1, half) ** 2)));
		const kx = aim ? fit(aim.hw) : CENTRE;
		const ky = aim ? fit(aim.hh) : CENTRE;
		for (const node of list) {
			node.vx += (centre.x - node.x) * kx * alpha;
			node.vy += (centre.y - node.y) * ky * alpha;
		}
		for (const members of this.groups) {
			let gx = 0; let gy = 0;
			for (const id of members) { gx += nodes.get(id).x; gy += nodes.get(id).y; }
			gx /= members.length; gy /= members.length;
			for (const id of members) {
				const node = nodes.get(id);
				node.vx += (gx - node.x) * COHESION * alpha;
				node.vy += (gy - node.y) * COHESION * alpha;
			}
		}
		this._pullLoose(list, ids, alpha);
		// THE EDGES OF WHAT IS AIMED AT: anybody past them drawn back by how far out they are (`VIEW_PULL`).
		if (aim) {
			const left = aim.cx - aim.hw; const right = aim.cx + aim.hw;
			const top = aim.cy - aim.hh; const bottom = aim.cy + aim.hh;
			for (const node of list) {
				if (node.x < left) node.vx += (left - node.x) * VIEW_PULL * alpha;
				else if (node.x > right) node.vx += (right - node.x) * VIEW_PULL * alpha;
				if (node.y < top) node.vy += (top - node.y) * VIEW_PULL * alpha;
				else if (node.y > bottom) node.vy += (bottom - node.y) * VIEW_PULL * alpha;
			}
		}

		// MOVE, and give up the speed friction takes. A held portrait goes nowhere but the hand, and a
		// pinned one nowhere at all.
		for (const node of list) {
			if (node.fx !== null) {
				node.x = node.fx; node.y = node.fy; node.vx = 0; node.vy = 0;
				continue;
			}
			if (node.pinned) {
				node.vx = 0; node.vy = 0;
				continue;
			}
			node.vx *= FRICTION; node.vy *= FRICTION;
			node.x += node.vx; node.y += node.vy;
		}

		// ROOM, last, as a hard rule on where they now stand: any two faces closer than `ROOM_PX` are
		// pushed apart, each by half the overlap (all of it onto the one not held or pinned). Two with a
		// line between them by the room their caption needs (`_fitLinks`) where that is more.
		// And nobody inside a group they are not in (`GROUP_CLEAR_PX`), before the faces' room and again
		// after it, so the last word on where they stand this tick is that they are outside it.
		this._keepOutOfGroups(list, ids);
		const rooms = this._room;
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < list.length; i++) {
				const p = list[i];
				for (let j = i + 1; j < list.length; j++) {
					const q = list[j];
					const dx = q.x - p.x; const dy = q.y - p.y;
					const d = Math.hypot(dx, dy);
					const room = rooms.get(ids[i])?.get(ids[j]) ?? ROOM_PX;
					if (d >= room) continue;
					const pFixed = p.fx !== null || p.pinned; const qFixed = q.fx !== null || q.pinned;
					if (pFixed && qFixed) continue;
					// ⚠ THE DIRECTION AS A UNIT, and the push as a distance along it. Two faces on (all but) the
					// same spot have no direction of their own, and are parted along the x axis; dividing the
					// push by a distance a millionth of a pixel long instead threw one of them millions of
					// pixels off the sheet.
					const ux = d < 1e-6 ? 1 : dx / d;
					const uy = d < 1e-6 ? 0 : dy / d;
					const push = (room - d) / 2;
					const pShare = pFixed ? 0 : qFixed ? 2 : 1;
					const qShare = qFixed ? 0 : pFixed ? 2 : 1;
					p.x -= ux * push * pShare; p.y -= uy * push * pShare;
					q.x += ux * push * qShare; q.y += uy * push * qShare;
				}
			}
		}
		// Somebody still standing in a group they are not in, this late in the tick: there is not the room for
		// everybody in what the forces aim at, so the aim is given a little more (`GROUP_ROOM`).
		if (this._keepOutOfGroups(list, ids) && this._view) {
			this._roomy = Math.min(GROUP_ROOM_MAX, (this._roomy ?? 1) * GROUP_ROOM_STEP);
		}
		return !this.settled;
	}

	/**
	 * Everybody inside the outline of a group they are not in put just outside it (`GROUP_CLEAR_PX`).
	 * The outlines are the paint's own (`groupShapes`), worked out from where the forces have everybody
	 * now; a person is their face and name plate as the outline builder measures them (`plateReach`).
	 *
	 * ⚠ ROUND AGAIN, WITH THE OUTLINES WORKED OUT AFRESH, until nobody moved (or `GROUP_ROUNDS`). Nearly
	 * everybody is OUTSIDE some group, and moving them moves the outline of every group they are IN: put
	 * out of one group's oval, a person took their own group's box with them onto somebody else, and a
	 * single round against outlines worked out before it left half the board standing in groups it was
	 * not in.
	 *
	 * Answers whether anybody is still standing in a group they are not in when it has done (by more than
	 * `GROUP_STILL_IN_PX`): there may not be the room for everybody (`GROUP_ROOM`).
	 */
	_keepOutOfGroups(list, ids) {
		const groups = this._groupsDrawn;
		if (!groups || !this._memberOf?.size) return false;
		const { width, height } = this.sheet;
		const reach = personReach();
		// How much further each person may still be moved by this call (`GROUP_STEP_PX`).
		const budget = new Float64Array(list.length).fill(GROUP_STEP_PX);
		const fence = this._groupFence(list.length);
		const known = (this._plates ??= new Map());
		const plates = ids.map(id => {
			let plate = known.get(id);
			if (!plate) known.set(id, plate = plateReach(this._standIns[id] ?? {}, reach));
			return plate;
		});
		const free = i => list[i].fx === null && !list[i].pinned;
		// Two groups NEST when one holds every person of the other (`groupsInside`).
		const nests = (a, b) => this._within.get(a)?.includes(b) || this._within.get(b)?.includes(a);
		// Each person's own groups, in one walk of the groups rather than one walk per person.
		const groupsOf = new Map();
		for (const [groupId, inside] of this._memberOf) {
			for (const id of inside) {
				if (!groupsOf.has(id)) groupsOf.set(id, []);
				groupsOf.get(id).push(groupId);
			}
		}
		const familyOfPerson = id => this._familyOfPerson.get(id) ?? null;
		/**
		 * WHETHER THIS PERSON IS KEPT OUT OF THIS GROUP, and how: "alone" (stepped out one at a time), "whole"
		 * (their family moved apart from the group's), or null (let be).
		 *
		 * ⚠ LET BE: somebody in a group that SHARES people with this one without nesting in it ("the shield
		 * wall" and "read the ground", both holding Coria and Ffion). Two such groups overlap however they
		 * are drawn, and keeping each one's own people out of the other pulled them to opposite ends of the
		 * board, dragging the group round them both across it. What misleads is somebody standing in a group
		 * they have nothing to do with, and that is still never let be.
		 */
		const keptOut = (id, groupId) => {
			if (this._memberOf.get(groupId)?.has(id)) return null;
			const family = familyOfPerson(id);
			if (family === null) return "alone";
			if (family !== this._familyOfGroup.get(groupId)) return "whole";
			return (groupsOf.get(id) ?? []).every(own => nests(own, groupId)) ? "alone" : null;
		};
		// Each family's people, as indexes into `list`.
		const families = new Map();
		for (let i = 0; i < list.length; i++) {
			const family = familyOfPerson(ids[i]);
			if (family === null) continue;
			if (!families.has(family)) families.set(family, []);
			families.get(family).push(i);
		}
		/** One person moved by (x, y), as far as their step and the fence let them. Answers whether they moved. */
		const move = (i, x, y) => {
			const node = list[i];
			const length = Math.hypot(x, y);
			if (budget[i] <= 0 || length < 1e-9) return false;
			// No further this tick than they have left to go: the rest of the way on the next.
			const share = length > budget[i] ? budget[i] / length : 1;
			budget[i] -= length * share;
			// Never out past the fence, nor further past it than they already stood (`GROUP_FENCE`).
			const toX = Math.min(Math.max(node.x + x * share, Math.min(node.x, fence.left)), Math.max(node.x, fence.right));
			const toY = Math.min(Math.max(node.y + y * share, Math.min(node.y, fence.top)), Math.max(node.y, fence.bottom));
			const dx = toX - node.x; const dy = toY - node.y;
			node.x = toX; node.y = toY;
			// And the speed it had INTO the outline let go of, or it walks straight back in next tick.
			if (dx * node.vx + dy * node.vy < 0) { node.vx = 0; node.vy = 0; }
			return dx !== 0 || dy !== 0;
		};
		const place = () => {
			for (let i = 0; i < list.length; i++) {
				const standIn = this._standIns[ids[i]];
				if (!standIn) continue;
				standIn.x = (list[i].x / width) * 100;
				standIn.y = (list[i].y / height) * 100;
			}
			return groupShapes({ nodes: this._standIns, groups }, this.sheet, { within: this._within, path: false });
		};
		const depthIn = (outline, i) => {
			const way = outOfOutline(outline, list[i], plates[i]);
			return way ? Math.hypot(way.x, way.y) : 0;
		};
		const middleOf = members => {
			let x = 0; let y = 0;
			for (const i of members) { x += list[i].x; y += list[i].y; }
			return { x: x / members.length, y: y / members.length };
		};
		// The last round's outlines, kept when it moved nobody: they are then where everybody still stands.
		let settled = null;
		for (let round = 0; round < GROUP_ROUNDS; round++) {
			const shapes = place();
			if (!shapes.length) return false;
			let moved = false;

			// TWO FAMILIES OVERLAPPING, one's people standing in the other's groups: moved apart WHOLE, every
			// person of each together, half the way each. Put out one at a time, each person stretched their
			// own group's outline over the other's people, and that over the next: a family moved whole keeps
			// its shape, and there is nothing to spiral.
			const familyIds = [...families.keys()];
			for (let a = 0; a < familyIds.length; a++) {
				for (let b = a + 1; b < familyIds.length; b++) {
					const A = families.get(familyIds[a]); const B = families.get(familyIds[b]);
					let depth = 0;
					for (const { id: groupId, outline } of shapes) {
						const family = this._familyOfGroup.get(groupId);
						const strangers = family === familyIds[a] ? B : family === familyIds[b] ? A : null;
						if (strangers) for (const i of strangers) depth = Math.max(depth, depthIn(outline, i));
					}
					if (!depth) continue;
					const ma = middleOf(A); const mb = middleOf(B);
					let dx = ma.x - mb.x; let dy = ma.y - mb.y;
					const d = Math.hypot(dx, dy);
					if (d < 1e-6) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
					const half = Math.min(depth, GROUP_STEP_PX) / 2;
					for (const i of A) if (free(i)) moved = move(i, dx * half, dy * half) || moved;
					for (const i of B) if (free(i)) moved = move(i, -dx * half, -dy * half) || moved;
				}
			}

			// EVERYBODY KEPT OUT ALONE, one at a time: somebody in no group, or somebody in an outer group
			// standing in one inside it, whose way out moves no outline that could come back over anybody.
			for (let i = 0; i < list.length; i++) {
				if (!free(i)) continue;
				const node = list[i];
				const id = ids[i];
				const plate = plates[i];
				// Every outline they are kept out of, alone or whole: no way out may land them in one of those.
				const others = shapes.filter(({ id: groupId }) => keptOut(id, groupId) !== null);
				for (const { id: groupId, outline } of others) {
					if (budget[i] <= 0) break;
					if (keptOut(id, groupId) !== "alone") continue;
					const exits = outlineExits(outline, node, plate);
					if (!exits.length) continue;
					// The shortest way out that does not land them in another of those; the shortest if none.
					const clear = exits.find(way => others.every(other => other.outline === outline
						|| !outOfOutline(other.outline, { x: node.x + way.x, y: node.y + way.y }, plate)));
					const way = clear ?? exits[0];
					moved = move(i, way.x, way.y) || moved;
				}
			}
			// Nobody moved: all clear, or everybody still in has used up their step (asked below).
			if (!moved) {
				settled = shapes;
				break;
			}
		}
		// ⚠ STILL IN ONE, AND NOT MERELY MOVED. Answered with "anybody moved", the room grew on nearly every
		// tick of a board whose groups were still settling, reached its ceiling within a second, and the web
		// sprawled four times wider than the view for a breach a step from being gone.
		for (const { id: groupId, outline } of settled ?? place()) {
			for (let i = 0; i < list.length; i++) {
				// Somebody held, or put there by another reader, is not one more room would help.
				if (!free(i) || keptOut(ids[i], groupId) === null) continue;
				if (depthIn(outline, i) > GROUP_STILL_IN_PX) return true;
			}
		}
		return false;
	}

	/**
	 * What the forces aim the web at, `{cx, cy, hw, hh}` (a middle and half a width and height, in board
	 * pixels), or null with no view: the view, or where it is too small for everybody, a box of the view's
	 * shape round the same middle that is just big enough.
	 *
	 * ⚠ THE LIMIT. Squeezed into any view at all, a big web was crushed into a heap of crossed lines, the
	 * pull to the middle outweighing every spring. So nobody is given less than a cell `VIEW_CELL` of a
	 * spring's length across (at this Pull: tighter as it goes up), and a view smaller than `n` of those
	 * is grown, evenly about its middle, until it holds them. What will not fit spills evenly past its
	 * edges, and the reader can zoom out for the rest.
	 */
	_aim(n) {
		const view = this._view;
		if (!view) return null;
		const cx = (view.left + view.right) / 2;
		const cy = (view.top + view.bottom) / 2;
		// Below a Pull of 100% a box larger than the view, by as much as the web is (`_openOut`). Before the
		// cells are counted, which grow with the springs' length: grown after, a small view grew twice.
		const open = this._openOut ?? 1;
		let hw = Math.max(1, (view.right - view.left) / 2) * open;
		let hh = Math.max(1, (view.bottom - view.top) / 2) * open;
		const cell = (this._ringGap ?? LINK_PX) * VIEW_CELL;
		const want = n * cell * cell;
		const have = 4 * hw * hh;
		if (have < want) {
			const grow = Math.sqrt(want / have);
			hw *= grow; hh *= grow;
		}
		// And more, for as long as somebody could not be kept out of a group they are not in (`GROUP_ROOM`).
		const roomy = this._roomy ?? 1;
		return { cx, cy, hw: hw * roomy, hh: hh * roomy };
	}

	/**
	 * The loose drawn in to the web's ring (`LOOSE_PULL`): its middle and how far its members stand from
	 * it as they stand NOW, not where the layout was when the forces began, so the ring follows the web as the Pull
	 * tightens it. A board with nobody linked has no web, and the loose gather round their own middle.
	 */
	_pullLoose(list, ids, alpha) {
		const loose = this._loose;
		if (!loose?.size) return;
		let cx = 0; let cy = 0; let n = 0;
		for (let i = 0; i < list.length; i++) {
			if (loose.has(ids[i])) continue;
			cx += list[i].x; cy += list[i].y; n++;
		}
		const web = n > 0;
		if (!web) {
			for (const node of list) { cx += node.x; cy += node.y; }
			n = list.length;
		}
		cx /= n; cy /= n;
		// How far out the linked stand on average: the web's own size, as the eye takes it in.
		let spread = 0;
		if (web) {
			for (let i = 0; i < list.length; i++) {
				if (!loose.has(ids[i])) spread += Math.hypot(list[i].x - cx, list[i].y - cy) / n;
			}
		}
		const ring = spread + this._ringGap;
		for (let i = 0; i < list.length; i++) {
			if (!loose.has(ids[i])) continue;
			const node = list[i];
			const dx = cx - node.x; const dy = cy - node.y;
			const d = Math.hypot(dx, dy);
			if (d <= ring) continue;
			const k = ((d - ring) / d) * LOOSE_PULL * alpha;
			node.vx += dx * k; node.vy += dy * k;
		}
	}

	/** Run cold from wherever it is, at most `max` ticks: for a reader who asked for less motion. */
	settle(max = 600) {
		for (let i = 0; i < max && this.tick(); i++) { /* ticking */ }
	}

	/** Where one person is, `{x, y}` in percentages held to reach and rounded as the store keeps them,
	 * or null for somebody the forces do not have. */
	spotOf(id) {
		const node = this.nodes.get(id);
		if (!node) return null;
		return { x: clampReach((node.x / this.sheet.width) * 100), y: clampReach((node.y / this.sheet.height) * 100) };
	}

	/** Where everybody is, `{id: {x, y}}`, as `spotOf` gives each. */
	spots() {
		const out = {};
		for (const id of this.nodes.keys()) out[id] = this.spotOf(id);
		return out;
	}

	/** The people standing somewhere other than where the document has them: what Keep writes. */
	moved() {
		const out = {};
		for (const [id, spot] of Object.entries(this.spots())) {
			const was = this.stored.get(id);
			if (!was || was.x !== spot.x || was.y !== spot.y) out[id] = spot;
		}
		return out;
	}
}

/**
 * One reader's Arrange, switched on: the simulation and the frames it runs on, for whichever view shows
 * the board. The view hands it where frames come from and what to do with them, and keeps only the
 * painting; so a second renderer (the Scene's canvas) takes the same session rather than a copy of it.
 *
 * ⚠ THE FRAMES OF THE WINDOW THE BOARD IS IN, asked afresh at every start (`host`): a board popped out
 * into a browser window of its own is often the only one in view, and a hidden main window stops
 * giving frames out. And a frame already asked of a window the board has since LEFT (popped back in,
 * which closes the popped-out window; popped out of a minimised main one) is given up and asked again
 * of the right one (utils/host-frame.js), or it never came and the web stood frozen for good.
 */
export class ForcesSession {
	/**
	 * @param {object} graph  the board as read, with anything this view has not written yet laid over it.
	 * @param {{width: number, height: number}} sheet  the sheet in board pixels (`boardMetrics`).
	 * @param {object} opts
	 * @param {number} [opts.pull]  this reader's Pull.
	 * @param {(edge: object) => number|null} [opts.captionPx]  a line's whole caption measured, in board
	 *        pixels, so its two people are kept far enough apart to show it (`RelmapForces`).
	 * @param {object|null} [opts.view]  what the window shows of the board as the forces start,
	 *        `{left, top, right, bottom}` in board pixels: the web is laid out into it (`setView`).
	 * @param {boolean} [opts.still]  this reader asked for less motion: the web is put at rest at once
	 *        rather than drifting there, except while they carry somebody, which is motion they are making.
	 * @param {() => object|null} opts.host  the browser window to ask for frames; none settles at once.
	 * @param {() => void} opts.paint  draw everybody where the forces have them.
	 * @param {() => void} opts.rest  the web has come to rest: one ordinary repaint.
	 */
	constructor(graph, sheet, {
		pull = RELMAP_PULL_BASE, captionPx = null, view = null, still = false, host, paint, rest,
	}) {
		this.sim = new RelmapForces(graph, sheet, { pull, captionPx });
		this.sim.setView(view);
		this._still = still;
		this._host = host;
		this._paint = paint;
		this._rest = rest;
		this._frame = new HostFrame(() => this._host?.() ?? null);
		this._stopped = false;
	}

	/** Start the frames, if they are not already running in the window the board is in. */
	run() {
		if (this._stopped) return;
		if (this._frame.ask(() => this._tick())) return;
		this.sim.settle();
		this._paint();
		this._rest();
	}

	/**
	 * The board has been drawn again, perhaps in another browser window (popped out or back in): the
	 * frames go on there, if the web was still moving or a frame was waited for. A web at rest is left
	 * at rest, with nothing asked.
	 */
	wake() {
		if (this._stopped) return;
		if (this._frame.pending || !this.sim.settled) this.run();
	}

	/** One frame: a step of the simulation and the board painted from it; at rest, the rest. */
	_tick() {
		if (this._stopped) return;
		let moving;
		if (this._still && !this.sim.anyHeld()) {
			this.sim.settle();
			moving = false;
		} else {
			moving = this.sim.tick();
		}
		this._paint();
		if (moving) this.run();
		else this._rest();
	}

	/** Arrange off: no more frames, and a frame already asked for does nothing. */
	stop() {
		this._stopped = true;
		this._frame.cancel();
	}

	/**
	 * Arrange on again after a `stop`, with the web where it was: for a Keep whose write did not land,
	 * which stops the frames while it writes and must not throw the reader's layout away on a failure.
	 */
	resume() {
		if (!this._stopped) return;
		this._stopped = false;
		this.run();
	}

	/** People being carried, at `moves` (`{id: {x, y}}`): held there, and the web follows the hand. */
	hold(moves) {
		for (const [id, at] of Object.entries(moves ?? {})) this.sim.hold(id, at);
		this.run();
	}

	/**
	 * Let go of everybody carried: back to `restore[id]` where given (an abandoned drag), else where they
	 * are. Not a put (`RelmapForces#release`): a drop's own spot comes next, through `place`.
	 */
	release(restore = null) {
		for (const id of this.sim.held()) this.sim.release(id, restore?.[id] ?? null, { put: false });
		this.run();
	}

	/**
	 * People put somewhere (a drop, an arrow key): let go of where they were put, held to reach. Answers
	 * the spots, `{id: {x, y}}`, for the view to paint them at.
	 */
	place(moves) {
		const spots = {};
		for (const [id, at] of Object.entries(moves ?? {})) {
			const spot = { x: clampReach(at?.x), y: clampReach(at?.y) };
			this.sim.release(id, spot);
			spots[id] = spot;
		}
		this.run();
		return spots;
	}

	/** The board as the document now has it: the web picks it up, and moves again if it changed. */
	feed(graph, sheet) {
		this.sim.update(graph, sheet);
		if (!this.sim.settled) this.run();
	}

	/** A new Pull, felt at once. */
	setPull(pull) {
		this.sim.setPull(pull);
		this.run();
	}

	/** A view to lay the web out in: it settles into it. The window gives one only as Arrange starts, never
	 * on a pan or zoom (RelationshipMapWindow.js `_viewMoved` says why). Answers whether it ran the forces,
	 * so a caller starting them does not run them a second time. */
	setView(view) {
		if (!this.sim.setView(view)) return false;
		this.run();
		return true;
	}

	/** Where one person is now (`RelmapForces#spotOf`). */
	spotOf(id) {
		return this.sim.spotOf(id);
	}

	/** Everybody standing somewhere the document does not have them: what Keep writes. */
	moved() {
		return this.sim.moved();
	}

	/** A copy of `graph` with everybody where the forces have them. */
	withSpots(graph) {
		return withSpots(graph, Object.entries(this.sim.spots()));
	}
}
