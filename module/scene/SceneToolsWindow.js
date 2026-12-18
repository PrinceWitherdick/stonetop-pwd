// MAP TOOLS: the map window's footer, for a board shown on a Scene.
//
// The Scene controls down the canvas's left-hand side hold an icon per tool and nothing else, so the
// Scene had the map's ways of taking a press (move, draw lines, group), Arrange and the captions
// switch, and nothing for the rest of what the window's footer offers: the dials that size the names,
// the writing, the lines and the arrowheads, Undo and Redo, and Add someone. This window is those, all
// of them, opened from one more button in the map's controls (`toggleSceneTools`). The three picks and
// Arrange are here too, as well as on the bar, and the two follow each other (`followSceneTools`).
//
// EVERY CONTROL HERE IS A CONTROL THAT ALREADY EXISTS, pressed from a second place. The dials are the
// footer's dials (`stepWeight`, `paintWeightDials`), and the weights are one record in this browser, so
// a dial moved here redraws the Scene and every open map window, and one moved in a window moves here.
// The tool picks are core's Scene controls (`ui.controls.activate`), Arrange is the layer's own switch,
// Undo and Redo walk the board's one history, and Add someone is the window's flow
// (dialogs/add-someone.js). Nothing is decided here that is not decided there too.
//
// ⚠ IT KNOWS THE LAYER ONLY THROUGH A GETTER, and asks it for everything it shows (`toolsState`): the
// layer is rebuilt by nobody, but the board it shows changes under an open window with every Scene the
// table goes to, and this window must not hold on to one.

import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { format, localize } from "../utils/i18n.js";
import { historyFor } from "../relmap/relmap-history.js";
import { paintHistoryButton, paintWeightDials, stepWeight, weightRuns } from "../dialogs/RelationshipMapWindow.js";

// A plain literal, so a search for the path finds every place it is used.
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/scene-tools.hbs";

/** The window, while one is open. There is only ever one: it is about the Scene that is up. */
let open = null;

export class SceneToolsWindow extends StonetopDialog {
	/**
	 * @param {{layer: () => object|null}} p  the Scene's map layer, asked afresh every time.
	 */
	constructor({ layer } = {}, options = {}) {
		super(options);
		this._layer = typeof layer === "function" ? layer : () => null;
		/** Which board and which right to edit the markup was rendered for: either changing re-renders. */
		this._renderedFor = "";
		this._watching = null;
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			id: "stonetop-relmap-scene-tools",
			// This system's window, as the map's is (`stonetop`, `stonetop-relmap-app`), so the footer's
			// dials and presses here wear the rules they wear there.
			classes: ["stonetop", "stonetop-relmap-app", "stonetop-relmap-scene-tools-app"],
			template: TEMPLATE,
			// Room for the three picks on one line in even columns, and Arrange across the window under them.
			width: 330,
			height: "auto",
			resizable: false,
			// Beside the Scene controls rather than over the middle of the board it is about.
			left: 120,
			top: 80,
		});
	}

	/** Just "Map tools": the board it works is the one the Scene shows. */
	get title() {
		return localize("stonetop.relmap.sceneTools.title");
	}

	/**
	 * OPEN MAP on the title bar, in front of Close: the board in the map's own window. For every reader,
	 * as the map's window is.
	 */
	_getHeaderButtons() {
		const buttons = super._getHeaderButtons();
		buttons.unshift({
			label: localize("stonetop.relmap.sceneTools.openMap"),
			class: "stonetop-relmap-scene-tools-open",
			icon: "fas fa-book-open",
			onclick: () => this._layer()?.openWindow?.(),
		});
		return buttons;
	}

	/** It hugs what it holds: the edit half comes and goes with the right to edit. */
	get _autoHeight() { return true; }

	/** In the main window, always: it works the canvas, and the canvas is only ever there. */
	get _followsReader() { return false; }

	getData() {
		const state = this._sceneState();
		this._renderedFor = state.key;
		return {
			...weightRuns(),
			weightGroup: localize("stonetop.relmap.weightGroup"),
			drawnHead: localize("stonetop.relmap.sceneTools.drawn"),
			editHead: localize("stonetop.relmap.sceneTools.edit"),
			hideLabels: state.captionsHidden,
			labelsLabel: localize("stonetop.relmap.hideLabels"),
			canEdit: state.canEdit,
			lookOnly: localize("stonetop.relmap.sceneTools.lookOnly"),
			tools: state.tools.map(tool => ({
				name: tool.name,
				icon: tool.icon,
				label: localize(tool.label),
				hint: localize(tool.hint),
				pressed: tool.pressed,
			})),
			forcesOn: state.forcesOn,
			forcesLabel: localize("stonetop.relmap.forces.tool"),
			forcesHint: localize("stonetop.relmap.forces.toolHint"),
			canGrow: !!state.canGrow,
			growLabel: localize("stonetop.relmap.scene.growTitle"),
			growHint: localize("stonetop.relmap.scene.grow"),
			undoNothing: localize("stonetop.relmap.history.backNothing"),
			redoNothing: localize("stonetop.relmap.history.forwardNothing"),
			addLabel: localize("stonetop.relmap.add"),
			addHint: localize("stonetop.relmap.addHint"),
		};
	}

	/** What the layer says it is showing, or the state of a Scene with no board on it. */
	_sceneState() {
		return this._layer()?.toolsState?.() ?? {
			key: "", name: "", canEdit: false, canGrow: false, doc: null, captionsHidden: false, forcesOn: false, tools: [],
		};
	}

	/** The window's own root element, or null before the first render. */
	get _root() {
		const el = this.element;
		return (el?.[0] ?? el)?.querySelector?.(".stonetop-relmap-scene-tools") ?? null;
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = this._root;
		if (!root) return;
		root.addEventListener("click", ev => {
			const button = ev.target?.closest?.("button[data-relmap-action]");
			if (!button || button.disabled || !root.contains(button)) return;
			this._press(button.dataset.relmapAction, button);
		});
		root.addEventListener("change", ev => {
			const box = ev.target;
			if (box?.dataset?.relmapAction === "hidelabels") this._layer()?.setCaptionsShown?.(!box.checked);
		});
		this._watchHistory();
		this.paint();
	}

	/** One press, sent where the same press goes from the window or the Scene controls. */
	_press(action, button) {
		const layer = this._layer();
		switch (action) {
			case "weight": return this._stepWeight(button);
			case "tool": return layer?.pickTool?.(button.dataset.relmapTool);
			case "forces": return layer?.setForces?.(!layer.toolsState?.().forcesOn);
			case "grow": return layer?.growSceneToFit?.();
			case "undo": return layer?.stepHistory?.("back");
			case "redo": return layer?.stepHistory?.("forward");
			case "add": return layer?.addSomeone?.();
			default: return undefined;
		}
	}

	/**
	 * A dial, one step, or back to a hundred. Written to this browser's record, which the Scene and every
	 * open map window follow (`clientSettingChanged`); painted here at once, so the number under the
	 * reader's pointer does not wait for the redraw.
	 */
	_stepWeight(button) {
		const stepped = stepWeight(button);
		if (!stepped) return;
		const { key, was, next } = stepped;
		if (next[key] === was[key]) return;
		this._announce(format("stonetop.relmap.weightNow", { name: localize(`stonetop.relmap.weights.${key}.name`), pct: next[key] }));
		const root = this._root;
		if (root) paintWeightDials(root, next);
	}

	_announce(message) {
		const live = this._root?.querySelector(".stonetop-relmap-live");
		if (live) live.textContent = message;
	}

	/**
	 * Bring the window up to what the Scene is showing now.
	 *
	 * RENDERED AGAIN ONLY FOR ANOTHER BOARD, or for a change in whether this reader may edit it: those
	 * change which controls there are. Everything else is painted onto the markup there
	 * is (`paint`), which keeps the focus on the button that was pressed.
	 */
	follow() {
		if (!this.rendered) return;
		const state = this._sceneState();
		if (!state.doc) { this.close(); return; }
		if (state.key !== this._renderedFor) { this.render(false); return; }
		this._watchHistory();
		this.paint(state);
	}

	/** Which tool is picked, Arrange, the captions box, the dials and the undo pair, as they stand. */
	paint(state = this._sceneState()) {
		const root = this._root;
		if (!root) return;
		for (const tool of state.tools) {
			const button = [...root.querySelectorAll("[data-relmap-action='tool']")]
				.find(el => el.dataset.relmapTool === tool.name);
			button?.setAttribute("aria-pressed", String(!!tool.pressed));
		}
		root.querySelector("[data-relmap-action='forces']")?.setAttribute("aria-pressed", String(!!state.forcesOn));
		const box = root.querySelector("[data-relmap-action='hidelabels']");
		if (box) box.checked = !!state.captionsHidden;
		paintWeightDials(root);
		this._paintHistory(state);
	}

	/** Undo and Redo, as the window's pair says them (`paintHistoryButton`), standing down for Arrange. */
	_paintHistory(state = this._sceneState()) {
		const root = this._root;
		if (!root || !state.doc) return;
		const history = historyFor(state.doc);
		const forced = state.forcesOn ? localize("stonetop.relmap.forces.noUndo") : "";
		paintHistoryButton(root.querySelector("[data-relmap-action='undo']"), {
			can: !forced && history.canUndo, what: history.undoLabel, way: "back", said: forced, tip: false,
		});
		paintHistoryButton(root.querySelector("[data-relmap-action='redo']"), {
			can: !forced && history.canRedo, what: history.redoLabel, way: "forward", said: forced, tip: false,
		});
	}

	/** The board's history, listened to, so an edit made anywhere relights Undo here. */
	_watchHistory() {
		const doc = this._sceneState().doc;
		const history = doc ? historyFor(doc) : null;
		if (this._watching?.history === history) return;
		this._watching?.stop();
		this._watching = history ? { history, stop: history.subscribe(() => this._paintHistory()) } : null;
	}

	async close(options = {}) {
		this._watching?.stop();
		this._watching = null;
		if (open === this) open = null;
		return super.close(options);
	}
}

/**
 * The Map tools button in the Scene controls: the window opened beside the canvas, or put away again.
 *
 * @param {() => object|null} layer  the Scene's map layer, asked afresh every time.
 */
export function toggleSceneTools(layer) {
	if (open?.rendered) { open.close(); return null; }
	// Still opening from the last press: that one is the window, not a second one beside it.
	const states = open?.constructor?.RENDER_STATES;
	if (open && states && open._state === states.RENDERING) return open;
	open = new SceneToolsWindow({ layer });
	open.render(true);
	return open;
}

/** Something the window shows has changed on the Scene: the window, if open, follows. */
export function followSceneTools() {
	open?.follow();
}

/** Put the window away: there is no board left to work. */
export function closeSceneTools() {
	return open?.close();
}

/** The window, while it is open (for the tests and the harness). */
export function sceneToolsWindow() {
	return open;
}
