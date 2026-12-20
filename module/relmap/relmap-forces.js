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
//     readable however hard the pull.
//   - CENTRE: a faint pull towards where the layout was when the forces were switched on, so the web
//     settles where the reader was looking instead of drifting off the sheet. And a faint pull of each
//     group's members towards each other, so a group's outline does not stretch across the board.

import { clampReach } from "../utils/relmap-geometry.js";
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
 * Pull is remembered; `was` says whether it moved.
 *
 * @param {HTMLElement|null} button
 * @returns {{was: number, next: number}}
 */
export function stepPull(button) {
	const step = Number(button?.dataset?.relmapStep) || 0;
	const was = getPull();
	const next = rememberPull(step === 0 ? RELMAP_PULL_BASE : was + step * RELMAP_PULL_STEP);
	return { was, next };
}

// How far apart two people with a line between them settle, in board pixels: a face each (72), and
// room between them for a few words of caption.
const LINK_PX = 230;
// How hard everybody pushes everybody else away, and the distance past which they stop. The push is
// `CHARGE / distance`, so it is the balance of this against the springs that sets how open the web is.
const CHARGE = 3200;
const CHARGE_REACH_PX = 900;
// The least room between two portraits' centres: a face, and the width of a name under it.
const ROOM_PX = 150;
// The faint pulls: towards the middle of the layout as it was, and of each group towards its own middle.
const CENTRE = 0.02;
const COHESION = 0.04;
// How stiff the springs are at a Pull of 100%, as a share of d3's own default. Past about one a spring
// overshoots its own length every tick and the pair rings instead of settling, so the dial's top end
// (200%) is held just short of that.
const LINK_STIFF = 0.45;

// How the motion dies away. `alpha` is the heat: every force is scaled by it, it falls by `DECAY` of
// the way to its target every tick, and the web is at rest below `ALPHA_MIN` (about 300 ticks, five
// seconds at sixty frames, from a cold start). `FRICTION` is the share of its speed a portrait keeps.
const ALPHA_MIN = 0.002;
const DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 300);
const FRICTION = 0.6;
// The heat a held portrait keeps the web at while it is carried, so everything round it follows the
// hand, and the heat a change (a new pull, somebody added) starts the web back up at.
const RELMAP_FORCES_HELD = 0.3;
const RELMAP_FORCES_NUDGE = 0.5;

/**
 * The simulation for one board.
 *
 * @param {object} graph  the board as read (`normalizeGraph`): its nodes, edges and groups.
 * @param {{width: number, height: number}} sheet  the sheet in board pixels (`boardMetrics`).
 * @param {{pull?: number}} options
 */
export class RelmapForces {
	constructor(graph, sheet, { pull = RELMAP_PULL_BASE } = {}) {
		this.pull = readPull(pull);
		this.alpha = 1;
		this.alphaTarget = 0;
		/** id -> { x, y, vx, vy, fx, fy, pinned } in board pixels; `fx` set while it is held, `pinned`
		 * while it stands where somebody else put it (`update`). */
		this.nodes = new Map();
		/** `nodes`' values as an array for `tick`, made again only when `update` adds or drops somebody. */
		this._list = null;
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
			this.sheet = { width, height };
		}
		const people = graph?.nodes ?? {};
		let changed = fresh;
		this._list = null;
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
		const pairs = new Map();
		for (const edge of Object.values(graph?.edges ?? {})) {
			if (!this.nodes.has(edge.a) || !this.nodes.has(edge.b) || edge.a === edge.b) continue;
			pairs.set(pairKey(edge.a, edge.b), [edge.a, edge.b]);
		}
		const degree = new Map();
		for (const [a, b] of pairs.values()) {
			degree.set(a, (degree.get(a) ?? 0) + 1);
			degree.set(b, (degree.get(b) ?? 0) + 1);
		}
		const links = [...pairs.values()].map(([a, b]) => ({
			a, b,
			// d3's own rule: a spring is as weak as its busier end is busy, and the lighter end moves more.
			share: 1 / Math.min(degree.get(a), degree.get(b)),
			bias: degree.get(a) / (degree.get(a) + degree.get(b)),
		}));
		if (links.length !== this.links?.length || links.some((l, i) => pairKey(l.a, l.b) !== pairKey(this.links[i].a, this.links[i].b))) changed = true;
		this.links = links;
		const groups = Object.values(graph?.groups ?? {})
			.map(group => Object.keys(group.members ?? {}).filter(id => this.nodes.has(id)))
			.filter(members => members.length > 1);
		// A GROUP MADE, DELETED OR CHANGED pulls its members together differently, so the web moves again
		// to find the new balance, as it does for a line drawn. Compared by who is in each, in order.
		const said = list => JSON.stringify(list.map(members => [...members].sort()));
		if (!this.groups || said(groups) !== said(this.groups)) changed = true;
		this.groups = groups;
		if (fresh) this._centre = this._middle();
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

	_middle() {
		let x = 0; let y = 0;
		for (const node of this.nodes.values()) { x += node.x; y += node.y; }
		const n = Math.max(1, this.nodes.size);
		return { x: x / n, y: y / n };
	}

	/** A new Pull, in percent. The web starts moving again to find its new balance. */
	setPull(pull) {
		const next = readPull(pull);
		if (next === this.pull) return;
		this.pull = next;
		this.heat(RELMAP_FORCES_NUDGE);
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
		const nodes = this.nodes;

		// THE SPRINGS. Worked out from where each end WILL be (position plus speed), as d3 does, which is
		// what keeps a stiff spring from ringing.
		const strength = (this.pull / 100) * LINK_STIFF * alpha;
		if (strength > 0) {
			for (const { a, b, share, bias } of this.links) {
				const na = nodes.get(a); const nb = nodes.get(b);
				let dx = nb.x + nb.vx - na.x - na.vx;
				let dy = nb.y + nb.vy - na.y - na.vy;
				const d = Math.hypot(dx, dy) || 1e-6;
				const k = ((d - LINK_PX) / d) * strength * share;
				dx *= k; dy *= k;
				nb.vx -= dx * bias; nb.vy -= dy * bias;
				na.vx += dx * (1 - bias); na.vy += dy * (1 - bias);
			}
		}

		// THE PUSH, everybody on everybody. A board is tens of people, not thousands, so the plain pairwise
		// sum is cheaper than building a tree to approximate it.
		for (let i = 0; i < list.length; i++) {
			const p = list[i];
			for (let j = i + 1; j < list.length; j++) {
				const q = list[j];
				const dx = q.x - p.x; const dy = q.y - p.y;
				let d2 = dx * dx + dy * dy;
				if (d2 > CHARGE_REACH_PX * CHARGE_REACH_PX) continue;
				d2 = Math.max(d2, 100);
				const f = (CHARGE * alpha) / d2;
				p.vx -= dx * f; p.vy -= dy * f;
				q.vx += dx * f; q.vy += dy * f;
			}
		}

		// THE FAINT PULLS: the layout's own middle, and each group's.
		const centre = this._centre;
		for (const node of list) {
			node.vx += (centre.x - node.x) * CENTRE * alpha;
			node.vy += (centre.y - node.y) * CENTRE * alpha;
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
		// pushed apart, each by half the overlap (all of it onto the one not held or pinned).
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < list.length; i++) {
				const p = list[i];
				for (let j = i + 1; j < list.length; j++) {
					const q = list[j];
					const dx = q.x - p.x; const dy = q.y - p.y;
					const d = Math.hypot(dx, dy);
					if (d >= ROOM_PX) continue;
					const pFixed = p.fx !== null || p.pinned; const qFixed = q.fx !== null || q.pinned;
					if (pFixed && qFixed) continue;
					// ⚠ THE DIRECTION AS A UNIT, and the push as a distance along it. Two faces on (all but) the
					// same spot have no direction of their own, and are parted along the x axis; dividing the
					// push by a distance a millionth of a pixel long instead threw one of them millions of
					// pixels off the sheet.
					const ux = d < 1e-6 ? 1 : dx / d;
					const uy = d < 1e-6 ? 0 : dy / d;
					const push = (ROOM_PX - d) / 2;
					const pShare = pFixed ? 0 : qFixed ? 2 : 1;
					const qShare = qFixed ? 0 : pFixed ? 2 : 1;
					p.x -= ux * push * pShare; p.y -= uy * push * pShare;
					q.x += ux * push * qShare; q.y += uy * push * qShare;
				}
			}
		}
		return !this.settled;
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
	 * @param {boolean} [opts.still]  this reader asked for less motion: the web is put at rest at once
	 *        rather than drifting there, except while they carry somebody, which is motion they are making.
	 * @param {() => object|null} opts.host  the browser window to ask for frames; none settles at once.
	 * @param {() => void} opts.paint  draw everybody where the forces have them.
	 * @param {() => void} opts.rest  the web has come to rest: one ordinary repaint.
	 */
	constructor(graph, sheet, { pull = RELMAP_PULL_BASE, still = false, host, paint, rest }) {
		this.sim = new RelmapForces(graph, sheet, { pull });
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
