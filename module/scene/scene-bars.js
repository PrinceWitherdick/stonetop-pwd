// The map's own bars, over a Scene's canvas: the line's (what it says, its colour, arrows, stroke and
// size), the group's (its name, colour, shape and stroke) and the person's (the label under their
// name, its side and italics, and their chips).
//
// THE SAME BARS AS THE WINDOW'S, NOT A SECOND SET. Each is the window's class (utils/relmap-tie-bar.js,
// relmap-group-bar.js, relmap-person-bar.js) on the window's own markup, and every edit it makes is
// worked out by the same functions the window's are (relmap/relmap-edits.js) and written through the
// board's one history. What is the Scene's own is only what the bars ask of whoever hosts them: where
// on the screen the board is (`surface`), what is drawn where (the layer's plan), and how a change is
// shown before it is written (the layer draws the board again with it laid over the stored map).
//
// HTML OVER THE CANVAS, not PIXI: the bars are forms (a caption box, a colour picker, a chip form), and
// a form drawn in PIXI is a form with no caret, no screen reader and no input method. They sit in a
// layer of their own just over the canvas and under the rest of core's interface (the controls, the
// sidebar, windows), as core's token HUD does, and they are placed in SCREEN pixels, as the window's
// are, so they stay readable at any zoom.
//
// ⚠ THE MARKUP IS THE WINDOW TEMPLATE'S, rendered with the bars' words alone (`barWords`) and the four
// bars lifted out of it. A second copy of the bars' markup would be a second place for a press, a
// tooltip or a word to be added to and forgotten in the other; and moving the bars into a partial of
// their own would move them out from under every test that reads the window's template. The rest of
// what that render produces (an empty footer and strip) is thrown away.

import { SYSTEM_ID } from "../system-id.js";
import { localize } from "../utils/i18n.js";
import { renderTemplate } from "../utils/foundry-compat.js";
import { boardLookClasses } from "./board-style.js";
import { RelmapTieBar } from "../utils/relmap-tie-bar.js";
import { RelmapGroupBar } from "../utils/relmap-group-bar.js";
import { RelmapPersonBar } from "../utils/relmap-person-bar.js";
import { barWords, paintPull } from "../relmap/relmap-bar-words.js";
import { getPull } from "../relmap/relmap-forces.js";
import { escHtml } from "../utils/strings.js";
import { PersonDraft, barHandlers, personInfo, tieInfo } from "../relmap/relmap-edits.js";
import { dropEdgePatch, dropGroupPatch } from "../relmap/relmap-store.js";
import { readGraph } from "../relmap/relmap-doc.js";
import { boardRootStyle, weightScales } from "../relmap/relmap-weights.js";
import { pctOf } from "../utils/relmap-geometry.js";

/** The window's template, whose bars these are. The same literal as the window's (see its note). */
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/relationship-map.hbs";

/** The bars lifted out of a render of it. */
const BAR_SELECTORS = [".stonetop-relmap-tiebar", ".stonetop-relmap-groupbar", ".stonetop-relmap-personbar", ".stonetop-relmap-forcebar"];

/** The class the Scene's layer of bars carries, beside the window's own classes. */
const SCENE_BARS_CLASS = "stonetop-relmap-scene-bars";

/** The room the bars are laid in, over the part of the screen core's interface leaves clear (`fit`). */
const SCENE_ROOM_CLASS = "stonetop-relmap-scene-room";

/** The gap kept between a bar's room and core's interface round it, in CSS pixels. */
const CLEAR_GAP_PX = 8;

/**
 * The part of the screen none of core's interface stands over, which is the room the bars are kept in:
 * right of the Scene controls, left of the sidebar, above the hotbar. In the viewport's CSS pixels.
 *
 * ⚠ THE BARS ARE UNDER THAT INTERFACE, as the token HUD is, so a bar kept only inside the screen could
 * be put where the hotbar covers it: the person bar's Save stood under the hotbar's slots, out of reach.
 * Where one of the three is not there (a hotbar hidden by a module), the screen's own edge.
 */
export function clearArea(doc = globalThis.document, win = globalThis) {
	const width = win?.innerWidth ?? 0;
	const height = win?.innerHeight ?? 0;
	const box = sel => {
		const b = doc?.querySelector?.(sel)?.getBoundingClientRect?.();
		return b && b.width > 0 && b.height > 0 ? b : null;
	};
	const controls = box("#scene-controls");
	const sidebar = box("#sidebar");
	const hotbar = box("#hotbar");
	const left = controls ? controls.right + CLEAR_GAP_PX : 0;
	const right = sidebar ? sidebar.left - CLEAR_GAP_PX : width;
	const bottom = hotbar ? hotbar.top - CLEAR_GAP_PX : height;
	// A screen so small that nothing would be left: the whole of it, rather than no room at all.
	if (right - left < 200 || bottom < 200) return { left: 0, top: 0, width, height };
	return { left, top: 0, width: right - left, height: bottom };
}

/**
 * The board on the screen, as a bar asks a window's zoom-and-pan surface for it: where the sheet's top
 * left is (`offset`), how big the sheet is drawn (`painted`), and how big the room the bars are kept
 * inside is (`viewSize`). In CSS pixels, measured from the room's top left as a window's are from its
 * viewport's, and read off the canvas as it stands now.
 *
 * @param {() => {frame: object, board: object}|null} sheet  the layer's frame and the sheet's size.
 * @param {() => {left: number, top: number, width: number, height: number}} [room]  the bars' room on
 *        the screen (`clearArea`), which their viewport element is laid over.
 */
export function canvasSurface(sheet, room = () => ({ left: 0, top: 0, width: globalThis.innerWidth ?? 0, height: globalThis.innerHeight ?? 0 })) {
	const stage = () => globalThis.canvas?.stage ?? null;
	return {
		get offset() {
			const at = sheet();
			const s = stage();
			if (!at?.frame || !s?.worldTransform) return null;
			const p = s.worldTransform.apply({ x: at.frame.x, y: at.frame.y });
			const r = room();
			return { x: p.x - r.left, y: p.y - r.top };
		},
		painted() {
			const at = sheet();
			const s = stage();
			if (!at?.frame || !at.board || !s) return null;
			const k = at.frame.scale * (s.scale?.x ?? 1);
			return { width: at.board.width * k, height: at.board.height * k };
		},
		get viewSize() {
			const r = room();
			return { width: r.width, height: r.height };
		},
	};
}

/**
 * The bars over one Scene's board, for as long as the canvas shows it.
 *
 * The layer hands in what only it knows: `host.doc()` and `host.entry()` (the board's page and its map),
 * `host.graph()` (the board as stored, with anything this reader has in the air laid on it), `host.plan()`
 * and `host.frame()` (what is drawn and where), `host.canEdit()`, `host.write(patch, opts)` (a write
 * through the board's history), `host.repaint()` (draw again soon), `host.sayLine(id, said)` and
 * `host.sayPerson(id)` (a line's words or a person's label, shown at once), and `host.picked({edge, group, person})`
 * (mark what a bar is holding).
 */
export class SceneBars {
	constructor(host) {
		this.host = host;
		this.root = null;
		this.tie = null;
		this.group = null;
		this.person = null;
		/** The words being typed on a line, shown on it before they are written: `{id, said}`. */
		this._saying = null;
		/** The person bar's change, shown and not written, and one saved, on its way. */
		this.personDraft = new PersonDraft(() => host.sayPerson(this.person?.id));
		/** A line or group just made, to take hold of once a paint has it in. */
		this._pending = null;
		this._mounting = null;
		/**
		 * The room the bars are kept in (`clearArea`), measured when it can have changed: see `fit`. Not
		 * here: these are made for a board's Scene whether or not a bar ever opens, and every mount fits.
		 */
		this._room = null;
		this._surface = canvasSurface(() => {
			const plan = this.host.plan();
			const frame = this.host.frame();
			return plan && frame ? { frame, board: plan.board } : null;
		}, () => this._room ?? clearArea());
		this._onResize = () => { this.fit(); this.place(); };
	}

	/**
	 * Lay the bars' viewport over the room core's interface leaves (`clearArea`). Measured as a bar opens,
	 * as the browser window is resized and as the sidebar folds, never per frame of a pan: `place` runs
	 * on every one, and a measure there is a forced layout of the whole page.
	 */
	fit() {
		this._room = clearArea();
		const room = this.root?.querySelector?.(`.${SCENE_ROOM_CLASS}`);
		if (!room) return;
		const { left, top, width, height } = this._room;
		Object.assign(room.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
	}

	get bars() {
		return [this.tie, this.group, this.person].filter(Boolean);
	}

	/** Is any bar up? */
	get isOpen() {
		return this.bars.some(bar => bar.isOpen);
	}

	/** Is anything typed or chosen on a bar and not written yet? A repaint does not wait for it. */
	isWriting() {
		return this.bars.some(bar => bar.isWriting());
	}

	/**
	 * Put the bars' layer over the canvas, once. Rendered from the window's template, so it is async;
	 * asked again while it is under way, the same promise.
	 */
	mount() {
		if (this.root?.isConnected) return Promise.resolve(true);
		this._mounting ??= this._mount().finally(() => { this._mounting = null; });
		return this._mounting;
	}

	async _mount() {
		const scales = weightScales();
		const html = await renderTemplate(TEMPLATE, { ...barWords(), canEdit: true });
		if (this._gone) return false;
		const made = document.createElement("template");
		made.innerHTML = String(html ?? "");
		const root = document.createElement("div");
		// The map window's own classes, so every rule that dresses its bars dresses these, and core's light
		// theme, which core gives every AppV1 window and which this system's skin is drawn over: on the
		// canvas, in a world whose interface is dark, the fields would otherwise take core's dark ones.
		root.className = [...boardLookClasses(), "themed", "theme-light", SCENE_BARS_CLASS].join(" ");
		root.dataset.relmapScene = SYSTEM_ID;
		// The window template's root, so every `.stonetop-relmap …` rule that dresses its bars reaches these.
		const map = document.createElement("div");
		map.className = "stonetop-relmap labels-all";
		map.setAttribute("style", boardRootStyle(scales));
		// ⚠ A ROOM OF ITS OWN, NOT THE WINDOW'S VIEWPORT. `.stonetop-relmap-view` is the board's page,
		// clipped and grabbed to pan; nothing of that is wanted over the canvas. The bars are handed
		// this as the box they are kept in (`view`, in `_build`).
		const room = document.createElement("div");
		room.className = SCENE_ROOM_CLASS;
		for (const sel of BAR_SELECTORS) {
			const bar = made.content.querySelector(sel);
			if (bar) room.append(bar);
		}
		// WHICH BOARD OF THE MAP THIS SCENE SHOWS, and the others to go to: the window's tabs, over the
		// top of the canvas. Filled by `paintBoards`.
		const boards = document.createElement("nav");
		boards.className = "stonetop-relmap-pages stonetop-relmap-scene-boards";
		boards.hidden = true;
		boards.setAttribute("aria-label", localize("stonetop.relmap.scene.boards"));
		const strip = document.createElement("div");
		strip.className = "stonetop-relmap-pages-strip";
		boards.append(strip);
		room.append(boards);
		map.append(room);
		root.append(map);
		// Just over the canvas and under core's interface, as its token HUD is: a sibling of the board.
		const board = document.getElementById("board");
		if (board?.parentElement) board.after(root);
		else document.body.append(root);
		this.root = root;
		this.fit();
		globalThis.addEventListener?.("resize", this._onResize);
		this._sidebarHook = globalThis.Hooks?.on?.("collapseSidebar", () => this._onResize());
		this._build();
		return true;
	}

	_build() {
		const root = this.root;
		const host = this.host;
		this._wireForceBar(root.querySelector(".stonetop-relmap-forcebar"));
		this._wireBoards(root.querySelector(".stonetop-relmap-scene-boards"));
		const canEdit = () => host.canEdit();
		const surface = () => this._surface;
		const view = root.querySelector(`.${SCENE_ROOM_CLASS}`);
		// What every view's bars are told alike (relmap-edits.js), said in core's notifications here.
		const shared = barHandlers({ doc: host.doc, entry: host.entry, write: host.write });
		this.tie = new RelmapTieBar(root, {
			...shared.tie,
			surface,
			view,
			tieAt: id => tieInfo(host.graph(), host.plan()?.shapes?.get(id), id),
			// The words typed, on the line at once, while the write waits out its breath. Kept for the
			// overlay too, so a repaint meanwhile (somebody else's write) still shows them.
			onSaying: (id, said) => {
				this._saying = { id, said };
				host.sayLine(id, said);
			},
			onRub: id => this._rubOut(id),
			onPicked: id => {
				if (!id) this._stopSaying();
				host.picked({ edge: id || null });
			},
			canEdit,
		});
		this.group = new RelmapGroupBar(root, {
			...shared.group,
			surface,
			view,
			groupAt: id => this._groupAt(id),
			// Nobody is selected on a Scene, so there is nobody to put in or take out.
			onMembers: () => {},
			selected: () => [],
			onDrop: id => this.dropGroup(id),
			onPicked: id => host.picked({ group: id || null }),
			canEdit,
		});
		this.person = new RelmapPersonBar(root, {
			...shared.person,
			surface,
			view,
			personAt: id => this._personAt(id),
			onPreview: (id, change) => this.personDraft.preview(id, change),
			// One write and one step, held on the board until it lands, as the window's.
			onSave: (id, change) => this.personDraft.save(host.doc(), host.entry(), id, change, host.write),
			onPicked: id => host.picked({ person: id || null }),
			canEdit,
		});
	}

	// ── Arrange's bar ───────────────────────────────────────────────────

	/**
	 * The Pull dial, Put back and Keep: each press handed to the layer (`host.forces`), which runs Arrange.
	 *
	 * ⚠ ITS KEYS STOP HERE, as the other bars' do: core's KeyboardManager does not count a focused button
	 * outside a form as somebody typing, so a Space meant to press Keep would also pause the game.
	 */
	_wireForceBar(bar) {
		this.forceBar = bar ?? null;
		if (!bar) return;
		bar.addEventListener("click", ev => {
			const button = ev.target?.closest?.("[data-relmap-action]");
			if (!button || button.disabled) return;
			this.host.forces?.(button.dataset.relmapAction, button);
		});
		bar.addEventListener("keydown", ev => ev.stopPropagation());
	}

	/** Arrange's bar up or down, its dial at this reader's Pull. Mounted first, where it is not yet. */
	async showForces(on) {
		if (on && !await this.mount()) return;
		if (!this.forceBar) return;
		this.forceBar.hidden = !on;
		if (on) this.paintPull(getPull());
	}

	/** The Pull dial written onto the bar. */
	paintPull(pull) {
		if (this.forceBar) paintPull(this.forceBar, pull);
	}

	/**
	 * How far down the screen Arrange's bar and the board tabs reach, in the viewport's CSS pixels, for
	 * the top of what Arrange lays the web out in (the layer's `_forcesView`): a face settled under them
	 * would sit behind the Pull dial, Keep or a tab. Null where neither is showing.
	 */
	floatsBottom() {
		let bottom = null;
		for (const el of [this.forceBar, this.root?.querySelector?.(".stonetop-relmap-scene-boards")]) {
			const box = el && !el.hidden ? el.getBoundingClientRect?.() : null;
			if (box && box.height > 0) bottom = Math.max(bottom ?? box.bottom, box.bottom);
		}
		return bottom;
	}

	/**
	 * Every bar after its line, group or person as the forces carry them, without refilling any of them:
	 * the window's `_paintForces` does the same for its bars.
	 */
	follow() {
		const plan = this.host.plan();
		if (!plan) return;
		if (this.tie?.isOpen) {
			const shape = plan.shapes?.get(this.tie.id);
			if (shape) this.tie.follow(this.tie.id, shape.anchor ?? shape.mid, shape.curve);
		}
		if (this.group?.isOpen) {
			const at = this._groupAt(this.group.id)?.at;
			if (at) this.group.slideTo(this.group.id, at);
		}
		if (this.person?.isOpen) this.person.follow();
	}

	// ── The map's boards ───────────────────────────────────────────────

	_wireBoards(nav) {
		this.boardsEl = nav ?? null;
		if (!nav) return;
		nav.addEventListener("click", ev => {
			const button = ev.target?.closest?.("[data-relmap-page]");
			if (!button || button.getAttribute("aria-current") === "page") return;
			this.host.goToBoard?.(button.dataset.relmapPage);
		});
		nav.addEventListener("keydown", ev => ev.stopPropagation());
	}

	/**
	 * The strip of the map's boards: this Scene's marked, every other one a press away. Shown only where
	 * there is another board to go to, and only while the map's tools are picked (`show`): over a Scene
	 * being played on, a row of names across the top is in the way.
	 *
	 * @param {Array<{id: string, name: string}>} boards  the boards this reader may see, in strip order.
	 * @param {string} current  the board this Scene shows.
	 * @param {boolean} show
	 */
	async paintBoards(boards, current, show) {
		const want = show && boards.length > 1;
		if (!want && !this.boardsEl) return;
		if (want && !await this.mount()) return;
		const nav = this.boardsEl;
		if (!nav) return;
		nav.hidden = !want;
		if (!want) return;
		const said = boards.map(board => `${board.id}\u0000${board.name}`).join("\u0001") + `\u0002${current}`;
		if (said === this._boardsSaid) return;
		this._boardsSaid = said;
		const go = localize("stonetop.relmap.scene.boardGo");
		nav.querySelector(".stonetop-relmap-pages-strip").innerHTML = boards.map(board => {
			const on = board.id === current;
			return `<button type="button" class="stonetop-relmap-page${on ? " is-current" : ""}"`
				+ ` data-relmap-page="${escHtml(board.id)}"${on ? ' aria-current="page"' : ""}`
				+ `${on ? "" : ` data-tooltip="${escHtml(go)}"`}><span>${escHtml(board.name)}</span></button>`;
		}).join("");
	}

	// ── What the bars ask the board ─────────────────────────────────────

	/** One group as its bar wants it, off the paint. */
	_groupAt(id) {
		const plan = this.host.plan();
		const drawn = plan?.groups?.find(group => group.id === id);
		const group = this.host.graph()?.groups?.[id];
		if (!drawn || !group) return null;
		return {
			group,
			members: drawn.members,
			at: pctOf(drawn.name, plan.board),
		};
	}

	/** One person as their bar wants them, off the paint: the stored person, and where they stand now. */
	_personAt(id) {
		const plan = this.host.plan();
		const painted = this.host.graph();
		if (!plan || !painted?.nodes?.[id]) return null;
		return personInfo({
			id, painted, stored: this.host.stored(), board: plan.board, nameScale: plan.scales?.name,
		});
	}

	/**
	 * The board as stored with what the bars are showing laid on it: the person bar's change (and one
	 * saved, until it lands), and the words being typed on a line.
	 */
	overlay(graph) {
		let out = this.personDraft.overlay(graph);
		const saying = this._saying;
		if (saying && out?.edges?.[saying.id] && this.tie?.id === saying.id) {
			out = { ...out, edges: { ...out.edges, [saying.id]: { ...out.edges[saying.id], label: saying.said } } };
		}
		return out;
	}

	_stopSaying() {
		if (!this._saying) return;
		this._saying = null;
		this.host.repaint();
	}

	// ── Taking hold ────────────────────────────────────────────────────

	/** Raise one bar on one thing, putting the others down first. */
	_raise(bar, ...open) {
		for (const other of this.bars) if (other !== bar) other.close();
		this.fit();
		return bar?.open(...open) ?? false;
	}

	/** Raise the bar called `name` (`tie`, `group`, `person`), mounting the bars first: they are made there. */
	async _open(name, ...open) {
		if (!await this.mount()) return false;
		return this._raise(this[name], ...open);
	}

	openTie(id) { return this._open("tie", id); }

	openGroup(id, { focusName = false } = {}) { return this._open("group", id, { focusName }); }

	openPerson(id) { return this._open("person", id); }

	/** Take hold of a line or a group as soon as a paint has it in: one just drawn. */
	takeWhenDrawn(kind, id) {
		this._pending = { kind, id };
	}

	/** Put every bar down, writing what the line's and group's hold. The person bar's change is let go. */
	closeAll() {
		for (const bar of this.bars) bar.close();
	}

	/** Write whatever the bars are holding back, now. */
	async flush() {
		for (const bar of this.bars) await bar.flush();
	}

	/** The board was drawn again: each bar follows what it holds, or lets go of what is gone. */
	refresh() {
		for (const bar of this.bars) bar.refresh();
		const pending = this._pending;
		if (!pending) return;
		this._pending = null;
		if (pending.kind === "edge") this.openTie(pending.id);
		else if (pending.kind === "group") this.openGroup(pending.id, { focusName: true });
	}

	/** The canvas panned or zoomed: each bar back over its point. */
	place() {
		for (const bar of this.bars) bar.place();
	}

	// ── Writes ──────────────────────────────────────────────────────────

	async _rubOut(id) {
		const doc = this.host.doc();
		if (!doc || !readGraph(doc).edges[id]) return;
		await this.host.write(dropEdgePatch(id), { label: localize("stonetop.relmap.history.unlinked") });
	}

	/** Rub a group out. Its bar is let go WITHOUT writing: see the window's `_dropGroup`. */
	async dropGroup(id) {
		const doc = this.host.doc();
		const graph = doc ? readGraph(doc) : null;
		if (!graph?.groups?.[id]) return;
		if (this.group?.id === id) this.group.discard();
		await this.host.write(dropGroupPatch(id), { label: localize("stonetop.relmap.history.ungrouped"), graph });
	}

	/** Put everything away: the bars, unwritten changes let go, and their layer off the page. */
	destroy() {
		this._gone = true;
		for (const bar of this.bars) {
			bar.flush();
			bar.destroy();
		}
		this.tie = this.group = this.person = null;
		// A Save still on its way finds nothing of its own held, and does not repaint a board that has gone.
		this.personDraft.draft = this.personDraft.landing = null;
		this._saying = this._pending = null;
		globalThis.removeEventListener?.("resize", this._onResize);
		if (this._sidebarHook !== undefined) globalThis.Hooks?.off?.("collapseSidebar", this._sidebarHook);
		this.root?.remove();
		this.root = null;
	}
}
