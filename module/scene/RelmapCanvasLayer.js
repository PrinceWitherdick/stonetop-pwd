// The canvas layer of a Scene that shows a map's board: it draws the board, keeps it live, and is
// what a reader works on when they pick the map's tools in the Scene controls.
//
// TWO PLACES ON THE CANVAS, ON PURPOSE. The DRAWING goes into the primary group, under the tiles and
// the tokens, because a map on a Scene is the ground the table plays on: a token stood on a portrait
// stands on it, and the ruler, pings, drawings and notes all work on top. The LAYER itself sits with
// core's interaction layers, empty, and is what the Scene controls activate; while it is active the
// canvas sends it the clicks and drags that move people and open their sheets.
//
// THE BOARD IS THE MAP'S, NOT THE SCENE'S. Every read and write goes to the map's journal page,
// through the same store and history the window uses, so an edit here reaches every open window and
// every other client's Scene through Foundry's own document broadcast, and the window's Undo takes
// back a person moved on the canvas.

import { SYSTEM_ID } from "../system-id.js";
import { format, localize } from "../utils/i18n.js";
import { personOnBoard } from "../utils/portrait.js";
import { normalizeRect } from "../utils/portrait-frame.js";
import { openLinkedActorSheet } from "../utils/actor-link.js";
import { touchesFlag } from "../utils/touches-flag.js";
import { onPaletteChange } from "../utils/palette.js";
import { FEATURE_SWITCH_HOOK, isRelationshipMapShown } from "../settings.js";
import { boardMetricsOf, clampReach, cornerCursor, groupShapes, groupsInside, pctOf, pxOf } from "../utils/relmap-geometry.js";
import { prefersReducedMotion } from "../utils/reduced-motion.js";
import { RELMAP_FLAG, fanIndexes, nodePatch, withSpots } from "../relmap/relmap-store.js";
import { canEditRelationshipMap, readGraph } from "../relmap/relmap-doc.js";
import { holdEditsBack, stepBoard, writeToBoard } from "../relmap/relmap-history.js";
import { changedFace } from "../relmap/relmap-faces.js";
import { RELMAP_SYNC_DEBOUNCE_MS } from "../relmap/relmap-sync.js";
import {
	askLinkTarget, groupFor, groupResize, groupResizeState, groupResizeWrite, groupsResized, linkFor, movesPatch, onBoard, peopleFor,
	personFor,
} from "../relmap/relmap-edits.js";
import { ForcesSession, getPull, stepPull } from "../relmap/relmap-forces.js";
import { listVisibleMapPages } from "../relmap/relmap-doc.js";
import { SceneBars, clearArea } from "./scene-bars.js";
import { CanvasTip } from "./canvas-tip.js";
import { onBoardDrawn } from "./scene-view.js";
import { makeBoardHand } from "./board-hand.js";
import { groupTip, personTip } from "../relmap/relmap-tips.js";
import { edgeNear, facesIn, outlineNear } from "./board-hits.js";
import { RELMAP_WEIGHT_SETTING, weightScales } from "../relmap/relmap-weights.js";
import { openRelationshipMap } from "../dialogs/RelationshipMapWindow.js";
import { addSomeone } from "../dialogs/add-someone.js";
import { pickPersonToLink } from "../dialogs/RelationshipLinkDialog.js";
import { closeSceneTools, followSceneTools, toggleSceneTools } from "./SceneToolsWindow.js";
import { captionPx, edgeShapes } from "../utils/relmap-edges.js";
import { BoardGraphics } from "./board-graphics.js";
import { markMapToolHints } from "./relmap-tool-hints.js";
import { boardPlan, edgeGeometry, litLines, outlineGeometry, planChange, planExtent, sayOnPlan } from "./board-plan.js";
import { boardLookClasses, fontString, readBoardStyle, styleKey } from "./board-style.js";
import { actsForDocument, isActingPrimaryGM } from "../utils/primary-gm.js";
import { deletionTarget } from "../utils/foundry-compat.js";
import {
	SCENE_BOARD_FLAG, boardForScene, canChangeScene, followTheBoard, grownSceneSize, sameFrame, sceneBoardOf, sceneHasBackground, scenePlacesAnything, sceneShiftOf,
	sheetFrame, shiftToCentre, showBoardOnScene, syncScenes, toBoard,
} from "./scene-board.js";
import { confirmDialog } from "../utils/reader-asks.js";
import { coalesceFrame } from "../utils/coalesce.js";

/**
 * The layer's name on the canvas (`canvas.stonetopRelmap`), and its control's in the Scene controls.
 * Not `relmap`, which the standalone Relationship Map module registers: a table may run both.
 */
export const RELMAP_LAYER = "stonetopRelmap";

/** What a group nobody has named is called on the board. */
const unnamedGroup = () => localize("stonetop.relmap.groups.unnamed");

/** Tell the reader something, in core's notifications: what this layer says has no window to say it near. */
const tell = (kind, message) => globalThis.ui?.notifications?.[kind]?.(message);

/** Where the drawing sits in the primary group: above the Scene's own background, under tiles. */
const SORT_LAYER = 100;

/**
 * The tools, by name. ⚠ NEVER "select" OR "target": core's canvas takes a left drag for its own selection
 * box under either name, whichever layer is up (`Canvas##canDragLeftStart`).
 */
const TOOLS = Object.freeze({
	arrange: "arrange", lines: "lines", group: "group", forces: "forces",
	tools: "tools", grow: "grow",
});

/**
 * THE THREE WAYS A PRESS ON THE BOARD IS TAKEN, as the Map tools window offers them (`toolsState`) and
 * the Scene controls are built from (`prepareSceneControls`): one list, so the two never disagree about
 * a tool's icon or hint. `editor`: offered only to a reader who may change the board.
 */
const PICKS = Object.freeze([
	{ name: TOOLS.arrange, icon: "fas fa-hand", hint: "stonetop.relmap.scene.arrange", label: "stonetop.relmap.sceneTools.hand", editor: false },
	{ name: TOOLS.lines, icon: "fas fa-bezier-curve", hint: "stonetop.relmap.scene.lines", label: "stonetop.relmap.lineTool", editor: true },
	{ name: TOOLS.group, icon: "fa-regular fa-object-group", hint: "stonetop.relmap.scene.group", label: "stonetop.relmap.groups.tool", editor: true },
]);

/** The `PICKS` offered to a reader who may (`editor`) or may not change the board. */
function picksFor(editor) {
	return PICKS.filter(pick => editor || !pick.editor);
}

/** How far off a line's stroke or a group's outline a press may land and still take hold of it, in screen pixels. */
const REACH_PX = 6;

/** Whether Alt was held for a press core hands the layer: a PIXI pointer event, or the browser's under it. */
function altHeld(event) {
	return !!(event?.altKey ?? event?.nativeEvent?.altKey ?? event?.data?.originalEvent?.altKey);
}

/** Whether this reader has turned the captions off on Scenes. Their own, for this session. */
let captionsHidden = false;

/**
 * May this reader change this board (draw lines and groups on it, move its people)? The board's own
 * answer, asked of the board the layer shows (`canEdit`) and of the one the Scene controls are built for.
 */
function canEditBoard(board) {
	return canEditRelationshipMap(board?.doc);
}

/** Where each line's words were last painted (board px), by line id: the drag and Arrange keep them there. */
function paintedOf(plan) {
	const painted = new Map();
	for (const [id, shape] of plan.shapes) if (shape.paintedPx) painted.set(id, shape.paintedPx);
	return painted;
}

/**
 * The layer class, built against whichever InteractionLayer this core has. Called once, from init.
 */
export function createRelmapCanvasLayer() {
	const InteractionLayer = foundry.canvas.layers.InteractionLayer;

	return class RelmapCanvasLayer extends InteractionLayer {
		static get layerOptions() {
			return foundry.utils.mergeObject(super.layerOptions, { name: RELMAP_LAYER, zIndex: 150 });
		}

		/**
		 * The map's tools in the Scene controls, only on a Scene that shows a board: a control group on
		 * every Scene, doing nothing on most of them, would be clutter on the one bar every GM uses.
		 */
		static prepareSceneControls() {
			// Nor where the GM has switched the relationship map off for the whole table.
			if (!isRelationshipMapShown() || !sceneBoardOf(globalThis.canvas?.scene)) return null;
			// Drawing lines and groups for a reader who may change the board; a reader who may only look
			// gets the hand (hover, double-click), as before. Asked as the controls are
			// built: a gesture asks again, since who may edit can change under an open Scene.
			const scene = globalThis.canvas?.scene;
			const editor = canEditBoard(boardForScene(scene));
			// GROW SCENE TO FIT, for whoever may change the Scene itself (the GM, all but always): a board
			// drawn smaller than full size, for a cast that has grown or somebody stood far off the sheet,
			// is brought back to it by growing the Scene, once, when somebody asks (`growSceneToFit`).
			const grow = canChangeScene(scene) ? {
				[TOOLS.grow]: {
					name: TOOLS.grow,
					order: 8,
					title: "stonetop.relmap.scene.grow",
					icon: "fas fa-maximize",
					button: true,
					onChange: () => canvas[RELMAP_LAYER]?.growSceneToFit(),
				},
			} : {};
			// THE HAND, DRAW LINES AND GROUP ON THE BAR, and in the Map tools window too: either picks them.
			// Built from `PICKS`, the window's own list, so the two never name or draw them differently.
			const picks = Object.fromEntries(picksFor(editor).map(pick => [pick.name, {
				name: pick.name,
				order: PICKS.indexOf(pick) + 1,
				title: pick.hint,
				icon: pick.icon,
				onChange: () => canvas[RELMAP_LAYER]?.toolChanged(),
			}]));
			const drawing = editor ? {
				// ARRANGE, as the window's: a switch beside the tools rather than one of them, so the hand,
				// "Draw lines" and "Group" all go on working while the web moves. Kept in step with the Map
				// tools window's switch by `_syncForcesTool`, whichever of the two turned it.
				[TOOLS.forces]: {
					name: TOOLS.forces,
					order: 4,
					title: "stonetop.relmap.forces.toolHint",
					icon: "fas fa-circle-nodes",
					toggle: true,
					active: !!canvas[RELMAP_LAYER]?._forces,
					onChange: (_event, on) => canvas[RELMAP_LAYER]?.setForces(on),
				},
			} : {};
			return {
				name: RELMAP_LAYER,
				order: 11,
				title: "stonetop.relmap.scene.control",
				// The Relationship Map macro's own picture, so the bar and the hotbar show the map the same
				// way. Not a Font Awesome glyph: a class of ours, painted by the stylesheet
				// (`.stonetop-relmap-map-icon`), since core puts `icon` on the button as classes.
				icon: "stonetop-relmap-map-icon",
				layer: RELMAP_LAYER,
				onChange: (_event, active) => { if (active) canvas[RELMAP_LAYER]?.activate(); },
				tools: {
					...picks,
					...drawing,
					// EVERYTHING ELSE THE WINDOW'S FOOTER HAS, for which there is no room here: the dials that size
					// the names, the writing, the lines and the arrowheads, Undo and Redo, Add someone, and the way
					// to the map's window (Open map, on its title bar). For every
					// reader, since the dials write nothing to the map. See SceneToolsWindow.js.
					[TOOLS.tools]: {
						name: TOOLS.tools,
						order: 7,
						title: "stonetop.relmap.sceneTools.button",
						icon: "fas fa-toolbox",
						button: true,
						onChange: () => toggleSceneTools(() => globalThis.canvas?.[RELMAP_LAYER] ?? null),
					},
					...grow,
				},
				activeTool: TOOLS.arrange,
			};
		}

		constructor() {
			super();
			/** The board drawn on this Scene, as resolved for this reader, or null. */
			this.board = null;
			this.graphics = null;
			this.plan = null;
			this.frame = null;
			this.boardStyle = null;
			this._styleKey = "";
			this._drag = null;
			/** A repaint asked for while a drag was in the air, and owed once it ends (`_dragEnded`). */
			this._owedRepaint = false;
			this._landing = new Map();
			this._repaint = foundry.utils.debounce(() => this.refresh(), RELMAP_SYNC_DEBOUNCE_MS);
			/** A pan or zoom, drawn once a frame however many arrive in it (`onPan`). */
			this._panFrame = coalesceFrame(() => {
				this.graphics?.setZoom(this._zoom(), { settle: true });
				// The bars are in screen pixels, over a board that has just moved under them.
				this.bars?.place();
			}, "Stonetop | relationship map on a Scene, pan:");
			/** The map's bars over the canvas, made the first time one is wanted on a Scene. */
			this.bars = null;
			/** With "Draw lines" picked, who a click has picked to draw from, or "". */
			this._aim = "";
			// WHAT THE BARS HOLD BACK IS WRITTEN BEFORE A STEP ALONG THE BOARD'S HISTORY, from any view
			// of it: a caption half typed here when the window's Undo is pressed. Once, for the page:
			// the layer outlives every Scene, and says which board it shows when asked.
			this._releaseHeld = holdEditsBack({
				board: () => this.board?.doc ?? null,
				flush: () => this.bars?.flush(),
			});
		}

		/** The bars, made on first use. Their layer of HTML is put over the canvas when one opens. */
		_bars() {
			this.bars ??= new SceneBars({
				doc: () => this.board?.doc ?? null,
				entry: () => this.board?.entry ?? null,
				// The board as last painted (`_shown`), as the window's bars ask its `_drawn`: read once per
				// paint, not once per question.
				graph: () => this._shown?.graph ?? (this.board ? this._graph() : null),
				stored: () => this._shown?.stored ?? (this.board ? this._stored() : null),
				plan: () => this.plan,
				frame: () => this.frame,
				canEdit: () => this.canEdit,
				write: (patch, opts) => this.writeEdit(patch, opts),
				repaint: () => this.queueRefresh(),
				sayLine: (id, said) => this.sayLine(id, said),
				sayPerson: id => this.sayPerson(id),
				picked: marks => this.graphics?.setPicked(marks),
				forces: (action, button) => this._forceAction(action, button),
				goToBoard: pageId => this.goToBoard(pageId),
			});
			return this.bars;
		}

		/** May this reader move people on the board this Scene shows? The board's own answer. */
		get canEdit() {
			return canEditBoard(this.board);
		}

		async _draw(options) {
			await super._draw(options);
			// THE WHOLE PADDED CANVAS, which is also all core lets the primary group show (`masks.canvas`):
			// the sheet is fitted so that everybody on the board is inside it (`sheetFrame`).
			this.hitArea = canvas.dimensions.rect;
			this._toldMissing = false;
			// THE COMPUTER'S OWN LIGHT OR DARK, which a reader on core's "follow the browser" scheme sees
			// change without any setting changing: the windows follow it (utils/window-theme.js), and so does
			// the board. Taken off again in `_tearDown`, so a Scene change never leaves one listening.
			this._scheme ??= globalThis.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
			this._onScheme ??= () => this.queueRefresh();
			this._scheme?.addEventListener?.("change", this._onScheme);
			// A TOOLTIP STILL ON ITS WAY when the pointer leaves the canvas (for the sidebar, a bar, a window)
			// is dropped: core's mouse-move loop stops at the canvas's edge, so nothing else would, and the
			// tip would come up over a face the pointer has left. Taken off again in `_tearDown`.
			// ⚠ AND IT IS NOTED THAT THE POINTER IS OUT, until it comes back: core's `mousePosition` keeps the
			// last point on the canvas, and a repaint asks what is under it (`refresh`), so a change from
			// across the table would light that face again and put its tip up over a canvas nobody is on.
			// ⚠ STARTED FROM WHERE THE POINTER IS, not taken to be on the canvas: a Scene opened from the
			// sidebar, or pulled to by the GM, is drawn with the pointer elsewhere, and no pointerleave comes
			// for a pointer that was never on it ("asks what is under the pointer… on the canvas").
			this._canvasEl = canvas.app?.view ?? null;
			this._pointerOut = this._canvasEl?.matches?.(":hover") === false;
			this._onLeave ??= () => { this._pointerOut = true; this._tip?.hide(); };
			this._onEnter ??= () => { this._pointerOut = false; };
			this._canvasEl?.addEventListener?.("pointerleave", this._onLeave);
			this._canvasEl?.addEventListener?.("pointerenter", this._onEnter);
			// THE HAND UNDER TOKENS (board-hand.js), made again for every Scene: core's `_tearDown` destroys
			// what the layer holds. ⚠ The layer keeps its children pressable when core puts it down
			// (`_deactivate`): the target in it says for itself when it is to be hit.
			this._mountHand();
			// Open paper pressed under Tokens puts the bars down, as it does in the window. Core takes that
			// press for the select box, and never hands it here.
			this._onPaperDown ??= event => this._paperPressed(event);
			this._canvasEl?.addEventListener?.("pointerdown", this._onPaperDown);
			// Until the canvas is whole (`canvasReady`), a change asked for is noted rather than lost:
			// see `settle`.
			this._settling = true;
			this._missed = false;
			this.refresh();
		}

		/**
		 * The canvas is whole: draw the board again only if something changed while it was being drawn,
		 * or the draw above found nothing yet to draw into. Every other time the board drawn in `_draw`
		 * is already the right one, and drawing it again was a second raster of every word on it.
		 */
		settle() {
			const missed = this._missed || (!this.graphics && !!sceneBoardOf(canvas?.scene));
			this._settling = false;
			this._missed = false;
			if (missed) this.queueRefresh();
			this.onPan();
		}

		/**
		 * ON A SCENE THAT SHOWS NO BOARD, TOKENS INSTEAD.
		 *
		 * ⚠ CORE BRINGS BACK THE LAYER THAT WAS ACTIVE on the Scene before, on every Scene after it
		 * (`Canvas##initializeCanvasLayer`), and this layer is on every Scene. Left to that, leaving a
		 * board's Scene with the map's tools picked activated this layer on a Scene with no board,
		 * which put core's controls back on the map's group just before core rebuilt them without it:
		 * core then threw reading the tools of a group that is not there, and left the controls bar
		 * drawn as the old Scene's. See `leaveRelmapControl` for the other way the group goes.
		 */
		activate(options) {
			if (!sceneBoardOf(globalThis.canvas?.scene)) return globalThis.canvas?.tokens?.activate?.() ?? this;
			const out = super.activate(options);
			this._paintBoards();
			return out;
		}

		// ⚠ THE LOOK IS KEPT across a Scene change: it is read again only when something it is read off
		// changes (`_style`, by `styleKey`), and a Scene change is not one of those.
		async _tearDown(options) {
			this._scheme?.removeEventListener?.("change", this._onScheme);
			// Arrange is this reader's screen until Keep: leaving the Scene puts everybody back. `_deactivate`
			// has already, for the layer core deactivated on the way out; this is the backstop for Arrange
			// left running on a layer that was not active (started from the Map tools window under Tokens,
			// the map's controls not yet up), which `_deactivate` may never hear about.
			this.setForces(false, { quiet: true });
			// The bars go with the Scene, writing what the line's and group's hold first.
			this.bars?.destroy();
			this.bars = null;
			this._tip?.destroy();
			this._tip = null;
			this._canvasEl?.removeEventListener?.("pointerleave", this._onLeave);
			this._canvasEl?.removeEventListener?.("pointerenter", this._onEnter);
			this._canvasEl?.removeEventListener?.("pointerdown", this._onPaperDown);
			this._canvasEl = null;
			// Destroyed with the layer's other children by core's `_tearDown`, below.
			this._hand = null;
			this._tokensMark = null;
			this._aim = "";
			this._release = null;
			this._drag = null;
			this._owedRepaint = false;
			this._landing.clear();
			this._dropGraphics();
			this.board = null;
			return super._tearDown(options);
		}

		_dropGraphics() {
			if (this.graphics && !this.graphics.destroyed) {
				this.graphics.parent?.removeChild(this.graphics);
				this.graphics.destroy({ children: true });
			}
			this.graphics = null;
			this.plan = null;
			this._shown = null;
		}

		// ── Drawing ─────────────────────────────────────────────────

		/** The board's look for this reader now, read again only when something that changes it has. */
		_style() {
			const classes = boardLookClasses();
			const scales = weightScales();
			const key = styleKey(classes, scales);
			if (key !== this._styleKey || !this.boardStyle) {
				this.boardStyle?.dispose?.();
				this.boardStyle = readBoardStyle(document, { classes, scales });
				this._styleKey = key;
				this._loadFaces();
			}
			return this.boardStyle;
		}

		/**
		 * Load the faces the board is set in, and draw it again once they arrive: a face nothing has
		 * painted with yet is not a pending load, so it would never arrive by itself, and type rastered
		 * in a fallback face stays in it.
		 */
		_loadFaces() {
			const style = this.boardStyle;
			const fonts = document.fonts;
			if (!style || !fonts?.load) return;
			const wanted = [style.caption, style.name, style.subtitle, style.chip, style.groupName]
				.map(font => fontString(font));
			const missing = wanted.filter(font => !fonts.check?.(font));
			if (!missing.length) return;
			Promise.allSettled(missing.map(font => fonts.load(font)))
				.then(() => {
				// What was measured before the faces arrived was measured in a stand-in.
				this.graphics?.forgetMeasures();
				if (this.board) this.refresh();
				return null;
			})
				.catch(() => null);
		}

		/**
		 * Who somebody on the board is, as the window shows them (`personOnBoard`): their picture cropped
		 * by their portrait frame where it applies to that picture, as the window's `<img>` is.
		 */
		_person(_id, node) {
			const { name, portrait, frame, missing } = personOnBoard(node);
			const crop = portrait.framed ? normalizeRect(frame?.rect) : null;
			return { name, img: portrait.src, crop, missing, uuid: node.uuid ?? "" };
		}

		/** The board as stored, with anybody whose move has not come back from the server where it sends them. */
		_stored() {
			return withSpots(readGraph(this.board.doc), this._landing);
		}

		/**
		 * The board as this reader sees it: as stored, everybody where Arrange has them while it is on, and
		 * what their bars are showing laid over it.
		 */
		_graph(stored = this._stored()) {
			const placed = this._forces ? this._forces.withSpots(stored) : stored;
			return this.bars ? this.bars.overlay(placed) : placed;
		}

		/**
		 * The words being typed on a line, on the board at once: that one line's caption and stroke, and
		 * nothing else set again (`sayOnPlan`). The whole board where that cannot be done, as mid-drag.
		 */
		sayLine(id, said) {
			const { plan, graphics } = this;
			const style = this.boardStyle;
			const edge = !this._drag && graphics && !graphics.destroyed && style
				? sayOnPlan(plan, id, said, {
					measure: (text, px) => graphics.measure(style.caption, text, px), basePx: style.caption.fontSize,
				})
				: null;
			if (!edge) { this.queueRefresh(); return; }
			graphics.sayLine(edge);
			// The line's bar rides its words, which may have moved to the line's middle.
			this.bars?.follow();
		}

		/**
		 * How wide one line's WHOLE caption paints, in board pixels, for Arrange to keep its two people far
		 * enough apart to show it: the window's `_captionWidth`, measured as `boardPlan` measures captions
		 * (and kept, by face and words, by `graphics.measure`). Null where there is nothing to measure with
		 * yet, and the forces estimate it instead.
		 */
		_captionWidth(edge) {
			const { graphics } = this;
			const style = this.boardStyle;
			const said = edge?.label;
			if (!graphics || graphics.destroyed || !style?.caption || typeof said !== "string" || !said) return null;
			// No size of its own is the board's plain caption size: the canvas has no sheet to ask.
			const px = captionPx(edge, style.scales?.word) || style.caption.fontSize;
			const wide = Number(graphics.measure(style.caption, said, px));
			return wide > 0 ? wide : null;
		}

		/**
		 * THE PERSON BAR'S CHANGE ON THE BOARD AT ONCE (scene-bars.js, its `PersonDraft`): the board planned
		 * again from its last paint with the change laid on it, that one person built again, and every line
		 * and outline drawn again round them where a bigger or smaller label now puts them
		 * (`BoardGraphics#relayout`). Every other word on the board keeps its raster: a full repaint per
		 * pause in the typing set every caption, name and label again.
		 *
		 * The whole board, soon, where more than that changes (a caption cut to other words, anybody else,
		 * another look), mid-drag, and while Arrange moves everybody anyway. Guarded in
		 * tests/scene/board-layer.test.js ("shows the person bar's change on that person alone").
		 */
		sayPerson(id) {
			const { graphics } = this;
			const style = this.boardStyle;
			const stored = this._shown?.stored;
			const narrow = !!id && !!stored && !!style && !this._drag && !this._forces && this._drawsAsBefore(graphics, style);
			const graph = narrow ? this._graph(stored) : null;
			const plan = graph ? this._planOf(graph, style, graphics) : null;
			const change = plan ? planChange(graphics.plan, plan) : null;
			if (!change || change.words || change.people.some(other => other !== id)) { this.queueRefresh(); return; }
			this._shown = { stored, graph };
			this.plan = plan;
			graphics.relayout(plan, { people: change.people });
			this._fit(graphics);
			this.bars?.follow();
		}

		/**
		 * Is the board drawn in `graphics` drawn as it would be drawn now, but for the plan: the same look,
		 * in faces that have not arrived since (`forgetMeasures`), and the captions shown or hidden as this
		 * reader has them? What a repaint has to be sure of before it moves what is drawn rather than
		 * drawing it again (`relayout`).
		 */
		_drawsAsBefore(graphics, style) {
			return !!graphics && !graphics.destroyed && !!graphics.plan && graphics.style === style
				&& !graphics.facesArrived && graphics.captionsHidden === captionsHidden;
		}

		/** The board planned for the canvas (`boardPlan`), in this look, measured as `graphics` sets type. */
		_planOf(graph, style, graphics) {
			return boardPlan(graph, {
				scales: style.scales,
				measure: (text, px) => graphics.measure(style.caption, text, px),
				basePx: style.caption.fontSize,
				grounds: style.grounds,
				person: (id, node) => this._person(id, node),
				unnamed: unnamedGroup(),
			});
		}

		/** The sheet laid again where the board as drawn reaches further or less far than it is laid for. */
		_fit(graphics) {
			const reach = sheetFrame(canvas.dimensions, this.plan.board, graphics.extent(), this._shift(graphics));
			if (!sameFrame(reach, this.frame)) this._place(graphics, reach);
		}

		/**
		 * How far this Scene lays its sheet off its middle (scene-board.js `sceneShiftOf`). A Scene still
		 * to be measured is measured HERE, with `graphics` drawn and somebody on the board: what is drawn
		 * is put in the Scene's middle at once, before the Scene opens centred on it (scene-view.js), and
		 * the shift is written for everyone by one client that may. Kept from then on, so a person moved
		 * later never slides the board out from under the tokens and drawings put down round it.
		 *
		 * ⚠ A SCENE WITH ANYTHING PUT DOWN ON IT ALREADY is not centred but kept where it is laid, and
		 * that is written as its shift: a board shown on a Scene while still empty is laid unshifted, and
		 * tokens dropped beside it then would be left beside the wrong part of the board once the first
		 * person came and the sheet was centred on them (scene-board.js `scenePlacesAnything`).
		 *
		 * ⚠ ONLY THE CLIENT THAT WRITES THE SHIFT LAYS THE SHEET BY IT before it is saved. Every other
		 * reader lays it unshifted until the write arrives (`updateScene` below): a shift of their own,
		 * kept unsaved while the GM is on another Scene, would have them draw round a board that slides
		 * away once the GM visits and finds their drawings, and would differ between readers anyway,
		 * the captions measured in each one's own Names weight ("lays the sheet unshifted…").
		 */
		_shift(graphics = null) {
			const scene = canvas.scene;
			const said = sceneShiftOf(scene);
			if (said) return said;
			if (this._measured?.scene === scene?.id) return this._measured.shift;
			if (!(canChangeScene(scene) && actsForDocument(scene))) return { x: 0, y: 0 };
			const shift = !(graphics && this.plan?.nodes?.length) ? null
				: scenePlacesAnything(scene) ? { x: 0, y: 0 }
				: shiftToCentre(this.plan.board, graphics.extent({ sheet: false }));
			if (!shift) return { x: 0, y: 0 };
			this._measured = { scene: scene.id, shift };
			Promise.resolve(scene.update({ [`flags.${SYSTEM_ID}.${SCENE_BOARD_FLAG}.shift`]: shift }))
				.catch(err => console.warn("Stonetop | relationship map: the board's place on its Scene could not be saved", err));
			return shift;
		}

		/**
		 * What the board draws, without the blank sheet round it, in canvas pixels: the box a Scene opens
		 * centred on (scene-view.js `centredView`). Null with nothing drawn yet.
		 */
		drawnBox() {
			const graphics = this.graphics && !this.graphics.destroyed ? this.graphics : null;
			const box = graphics?.extent({ sheet: false });
			const frame = this.frame;
			if (!box || !frame) return null;
			return {
				left: frame.x + box.left * frame.scale,
				top: frame.y + box.top * frame.scale,
				right: frame.x + box.right * frame.scale,
				bottom: frame.y + box.bottom * frame.scale,
			};
		}

		/** Draw the board again from the document, for this reader. Nothing while a drag is in the air. */
		refresh() {
			// ⚠ NOT `canvas.ready`, which is still false while the layers are being drawn -- the one
			// moment this is certain to be asked. What it needs is a Scene with its dimensions and the
			// primary group to draw into.
			if (!canvas.scene || !canvas.dimensions || !canvas.primary) return;
			// ⚠ OWED, NOT DROPPED: a write from across the table arriving mid-drag is drawn once the drag
			// ends (`_dragEnded`), whether or not the drag itself writes anything then.
			if (this._drag) { this._owedRepaint = true; return; }
			this._owedRepaint = false;
			// SWITCHED OFF FOR THE TABLE (World Settings): nothing drawn, and nothing said about it. The
			// board and its Scene are kept, and come back the moment the map is switched on again.
			if (!isRelationshipMapShown()) {
				this.board = null;
				this._dropGraphics();
				return;
			}
			this.board = boardForScene(canvas.scene);
			if (!this.board) {
				// Nothing left to hold: the bars let go without writing onto a board that is not there.
				for (const bar of this.bars?.bars ?? []) bar.discard();
				this._dropGraphics();
				this._sayMissing();
				// Nothing left for the Map tools to work: put away.
				closeSceneTools();
				return;
			}
			this._toldMissing = false;
			this._pinConvertedPage();
			// The board as the document has it now, told to the forces: a person somebody else moved is put
			// where they were moved to, and a line drawn pulls its two people together (the window's
			// `_feedForces`).
			const stored = this._stored();
			if (this._forces) {
				this._forces.feed(stored, boardMetricsOf(stored));
				// Worked out again on the next frame: a line drawn or taken off since changes how the lines
				// between the same two people fan out.
				this._forcesFans = null;
				this._forcesWithin = null;
				this._forcesPainted = null;
			}
			const style = this._style();
			if (!style) return;
			const graphics = this.graphics && !this.graphics.destroyed ? this.graphics : this._mountGraphics();
			// Whoever the pointer rests on stays lit through a repaint: a write landing from across the
			// table should not put out the web a reader is following.
			const lit = graphics.lit;
			const graph = this._graph(stored);
			const plan = this._planOf(graph, style, graphics);
			// THE SAME WORDS IN NEW PLACES (a person moved, here or across the table, Keep, Arrange come to
			// rest, a label changed) MOVE WHAT IS DRAWN rather than draw it again: the strokes and outlines
			// are drawn again, which are vectors and cheap, the words are moved, and only the people who look
			// different are built again (`relayout`). A full draw set every word on the board again, and
			// built every face again, for each of those (tests/scene/board-layer.test.js, "moves what is drawn").
			const change = this._drawsAsBefore(graphics, style) ? planChange(graphics.plan, plan) : null;
			// A Scene with a picture of its own keeps it: the board draws no ground over it.
			graphics.paintGround = !sceneHasBackground(canvas.scene);
			this.plan = plan;
			this._shown = { stored, graph };
			if (change && !change.words) {
				graphics.relayout(plan, { people: change.people });
			} else {
				graphics.clear();
				graphics.captionsHidden = captionsHidden;
				// ⚠ THE FRAME BEFORE THE ZOOM, AND THE ZOOM BEFORE THE DRAW. The type is rastered as it is made,
				// at the resolution `setZoom` set, and that is read off the frame's scale: set from the last
				// frame, a board that had just been drawn smaller or larger was set at the wrong sharpness.
				// First from the faces alone (`planExtent`), which is all but always the frame; then again
				// once the names, labels and chips are drawn and their true reach is known.
				this._place(graphics, sheetFrame(canvas.dimensions, plan.board, planExtent(plan, { r: style.face.size / 2 }), this._shift()));
				graphics.draw(plan, style, { lit });
			}
			this._fit(graphics);
			// And whoever it rests on NOW, where the repaint moved somebody under it or away. Not with the
			// pointer off the canvas: what core still holds as its position is where it left (`_onLeave`).
			if (!this._pointerOut && (this.active || this._underTokens())) this.onPointerMove(canvas.mousePosition);
			// The bars follow what they hold, or let go of what is gone; and a line or group just made is
			// taken hold of, now that there is a paint with it in.
			this.bars?.refresh();
			graphics.setGripsShown(!this._forces);
			this._paintBoards();
			followSceneTools();
			// A Scene ready before its board was drawn opens centred on it now (scene-view.js).
			onBoardDrawn(canvas);
		}

		// ── The map's other boards ─────────────────────────────────────

		/** The strip of the map's boards, while the map's tools are picked. */
		_paintBoards() {
			const board = this.board;
			const show = !!this.active && !!board?.page;
			if (!show && !this.bars) return;
			const boards = show ? listVisibleMapPages(board.entry).map(page => ({ id: page.id, name: page.name })) : [];
			this._bars().paintBoards(boards, board?.page?.id ?? "", show);
		}

		/** Go to the Scene showing another board of this map, or make one for it: the window's Show on a Scene. */
		async goToBoard(pageId) {
			const entry = this.board?.entry;
			const page = entry ? listVisibleMapPages(entry).find(one => one.id === pageId) : null;
			if (!page) return null;
			return showBoardOnScene(entry, page);
		}

		/**
		 * A Scene that shows a board this reader cannot see -- deleted, hidden from them, or a Scene brought
		 * in from another world -- says so once, rather than standing there as an empty grey Scene.
		 */
		_sayMissing() {
			if (this._toldMissing || !sceneBoardOf(canvas.scene)) return;
			this._toldMissing = true;
			ui.notifications?.info?.(localize("stonetop.relmap.scene.noBoard"));
		}

		/**
		 * A Scene put on a version 1 map, which has since been carried onto a page, is pointed at that page
		 * for good (`convertedPageOf`), so a page added in front of it later cannot take its place. Written
		 * by one client, and only by one that may.
		 */
		_pinConvertedPage() {
			const scene = canvas.scene;
			const said = sceneBoardOf(scene);
			const page = this.board?.page;
			if (!said || said.page || !page || this._pinning) return;
			if (!canChangeScene(scene) || !actsForDocument(scene)) return;
			this._pinning = true;
			Promise.resolve(scene.setFlag(SYSTEM_ID, SCENE_BOARD_FLAG, { ...scene.getFlag(SYSTEM_ID, SCENE_BOARD_FLAG), page: page.id }))
				.catch(err => console.warn("Stonetop | relationship map: a Scene could not be pointed at its board's page", err))
				.finally(() => { this._pinning = false; });
		}

		/** The container the board is drawn in, put into the primary group under the tiles and tokens. */
		_mountGraphics() {
			const graphics = new BoardGraphics();
			graphics.elevation = 0;
			graphics.sortLayer = SORT_LAYER;
			graphics.sort = 0;
			canvas.primary.addChild(graphics);
			canvas.primary.sortDirty = true;
			this.graphics = graphics;
			return graphics;
		}

		/**
		 * Lay the board on the canvas where `frame` says, and keep its type and its chips' pictures as
		 * sharp as that makes them: the type for the zoom now, a chip's picture for the closest core lets
		 * anybody zoom in (`canvas.dimensions.scale.max`), since it is rastered once.
		 */
		_place(graphics, frame) {
			this.frame = frame;
			graphics.position.set(frame.x, frame.y);
			graphics.scale.set(frame.scale);
			const dpr = globalThis.devicePixelRatio || 1;
			graphics.imageZoom = (canvas.dimensions?.scale?.max ?? 3) * frame.scale * dpr;
			graphics.setZoom(this._zoom());
		}

		/** How many screen pixels one board pixel is, now. */
		_zoom() {
			return (canvas.stage?.scale?.x ?? 1) * (this.frame?.scale ?? 1);
		}

		/** Strokes and type kept to the zoom, once per frame however often the canvas pans. */
		onPan() {
			// A tip hangs where its face was on the screen, which a pan has just moved.
			this._tip?.hide();
			if (this.graphics) this._panFrame();
		}

		setCaptionsShown(shown) {
			captionsHidden = !shown;
			this.graphics?.setCaptionsHidden(captionsHidden);
			followSceneTools();
		}

		// ── The Map tools window ─────────────────────────────────────────

		/**
		 * What the Map tools window shows of this Scene now (SceneToolsWindow.js). `key` changes with the
		 * board and with the right to edit it, which are what change the window's controls.
		 */
		toolsState() {
			const board = this.board;
			const canEdit = this.canEdit;
			const picked = globalThis.ui?.controls?.control?.name === RELMAP_LAYER ? globalThis.game?.activeTool : "";
			// Grow Scene to fit, for whoever may change the Scene itself, as on the Scene controls' bar.
			const canGrow = !!board && canChangeScene(globalThis.canvas?.scene);
			return {
				key: board ? `${board.entry?.id ?? ""}.${board.page?.id ?? ""}.${canEdit}.${canGrow}` : "",
				canEdit,
				canGrow,
				doc: board?.doc ?? null,
				captionsHidden,
				forcesOn: !!this._forces,
				tools: picksFor(canEdit).map(pick => ({ ...pick, pressed: picked === pick.name })),
			};
		}

		/** One of the three ways a press is taken, picked in the Scene controls, with the map's group up. */
		pickTool(name) {
			if (!PICKS.some(pick => pick.name === name)) return undefined;
			return globalThis.ui?.controls?.activate?.({ control: RELMAP_LAYER, tool: name });
		}

		/**
		 * "Add someone" on the Scene: the window's chooser and "New person" (dialogs/add-someone.js), with
		 * the arrivals seated as the window seats them and written as one step of the board's history.
		 *
		 * @param {{pick?: Function, create?: Function}} [seams]  what the tests stand in for.
		 */
		addSomeone(seams = {}) {
			const doc = this.board?.doc;
			if (!doc || !this.canEdit) return null;
			return addSomeone({
				doc,
				current: () => this.board?.doc ?? null,
				stillOn: was => {
					if (this.board?.doc === was) return true;
					tell("info", localize("stonetop.relmap.boardMoved"));
					return false;
				},
				seatOne: (graph, actor, spot) => {
					const seated = personFor(graph, actor, spot);
					return seated ? this.writeEdit(seated.patch, { label: seated.label, graph }) : false;
				},
				// ONE WRITE for several (`peopleFor`): one broadcast, one step of the undo.
				seatMany: (graph, actors) => {
					const seated = peopleFor(graph, actors);
					return seated ? this.writeEdit(seated.patch, { label: seated.label, graph }) : false;
				},
				notify: tell,
			}, seams);
		}

		/**
		 * Grow this Scene until its board is drawn full size again (`grownSceneSize`), after asking: a
		 * Scene update redraws the canvas for everybody on it, which is why the board never does this
		 * by itself. The tokens, walls, drawings and notes go along with the board in the same update
		 * (`followTheBoard`, which says why not core's `autoReposition`).
		 *
		 * Measured off what THIS reader has drawn: the names' reach follows their own size dial, so a
		 * GM with big names is given a little more room than one with small ones.
		 */
		async growSceneToFit() {
			const scene = canvas.scene;
			if (!scene || !this.plan || !this.graphics || !this.frame) {
				ui.notifications?.info?.(localize("stonetop.relmap.scene.noBoard"));
				return;
			}
			if (!canChangeScene(scene)) {
				ui.notifications?.warn?.(localize("stonetop.relmap.scene.growNotAllowed"));
				return;
			}
			const was = { width: scene.width, height: scene.height };
			// ONE COPY OF THE SCENE for every size tried: a clone copies every wall, token and tile on it,
			// only for core's dimensions at another size to be read off it.
			let copy = null;
			const dimensionsOf = (width, height) => {
				copy ??= scene.clone();
				copy.updateSource({ width, height });
				return copy.getDimensions();
			};
			const size = grownSceneSize(was, this.plan.board, this.graphics.extent(), dimensionsOf, this._shift());
			if (!size) {
				ui.notifications?.info?.(localize("stonetop.relmap.scene.growNone"));
				return;
			}
			const go = await confirmDialog({
				title: localize("stonetop.relmap.scene.growTitle"),
				body: format("stonetop.relmap.scene.growAsk", {
					from: `${scene.width} × ${scene.height}`, to: `${size.width} × ${size.height}`,
				}),
				confirm: localize("stonetop.relmap.scene.growGo"),
				cancel: localize("stonetop.relmap.scene.growKeep"),
			});
			// Somebody may have gone to another Scene, or resized this one, while the question was up.
			if (!go || canvas.scene !== scene || scene.width !== was.width || scene.height !== was.height) return;
			// Measured again now: the board may have been changed while the question was up.
			const from = sheetFrame(canvas.dimensions, this.plan.board, this.graphics.extent(), this._shift());
			// Copied again too: the Scene's grid or padding may have been changed while the question was up.
			copy = null;
			const to = sheetFrame(dimensionsOf(size.width, size.height), this.plan.board, this.graphics.extent(), this._shift());
			try {
				await scene.update({ ...size, ...followTheBoard(scene, from, to) });
			} catch (err) {
				console.warn("Stonetop | relationship map: could not grow the Scene", err);
				ui.notifications?.warn?.(localize("stonetop.relmap.scene.growFailed"));
			}
		}

		/** The board this Scene shows, in the map's window, at that board. */
		openWindow() {
			const board = this.board ?? boardForScene(canvas.scene);
			if (!board) {
				ui.notifications?.info?.(localize("stonetop.relmap.scene.noBoard"));
				return null;
			}
			return openRelationshipMap(board.entry, board.page ? { pageId: board.page.id } : {});
		}

		// ── Finding what is under the pointer ────────────────────────────

		/**
		 * The person under a canvas point, topmost first, or null: by their face, or by the name, label
		 * and chips under it (`plate`), which move the person in the window too. `only` narrows it to one.
		 *
		 * @param {{x: number, y: number}} point
		 * @param {"face"|"plate"|null} [only]
		 */
		personAt(point, only = null) {
			if (!this.plan || !this.frame || !this.boardStyle) return null;
			const at = toBoard(point, this.frame);
			const r = this.boardStyle.face.size / 2;
			for (let i = this.plan.nodes.length - 1; i >= 0; i--) {
				const node = this.plan.nodes[i];
				const dx = at.x - node.x;
				const dy = at.y - node.y;
				if (only !== "plate" && Math.hypot(dx, dy) <= r) return node;
				if (only === "face") continue;
				const box = this.graphics?.plateBox(node.id);
				if (box && dx >= box.left && dx <= box.right && dy >= box.top && dy <= box.bottom) return node;
			}
			return null;
		}

		/** How far a board pixel reaches on screen now, for a press that has to land near a thin stroke. */
		_reach() {
			return REACH_PX / (this._zoom() || 1);
		}

		/** The line, by its words or its stroke, under a canvas point, or null. */
		lineAt(point) {
			if (!this.plan || !this.frame) return null;
			const at = toBoard(point, this.frame);
			return this.graphics?.captionAt(at) ?? edgeNear(this.plan, at, this._reach());
		}

		/** The group, by its name or its outline, under a canvas point, or null. */
		groupAt(point) {
			if (!this.plan || !this.frame) return null;
			const at = toBoard(point, this.frame);
			return this.graphics?.groupNameAt(at) ?? outlineNear(this.plan, at, this._reach());
		}

		/**
		 * Hover: light the web of whoever is under the pointer, hang the link handle on their face, and say
		 * what a press there would do. The handle is part of the person, as it is in the window: resting
		 * on it keeps their web lit and the handle up, though it hangs off the face.
		 */
		onPointerMove(point) {
			if (!(this.active || this._underTokens()) || !this.graphics || this._drag) {
				this._tip?.hide();
				return;
			}
			// UNDER TOKENS, A TOKEN THE POINTER IS ON is what it is on: it is drawn over the board, and takes
			// the press (board-hand.js). Nothing of the board's is lit or said under it.
			if (!this.active && globalThis.canvas?.tokens?.hover) {
				this.graphics.setLit(this._aim || null);
				this.graphics.setHandle(null);
				this._tip?.hide();
				return;
			}
			const handle = this._handleAt(point);
			const node = handle ? null : this.personAt(point);
			// With a face picked to draw from, the line follows the pointer to wherever the next click goes.
			if (this._aim) this._paintAim(point);
			this.graphics.setLit(handle ?? node?.id ?? (this._aim || null));
			this.graphics.setHandle(this._handles() ? (handle ?? node?.id ?? null) : null);
			this.cursor = handle ? "pointer" : this._cursorAt(point, node);
			// The handle has no tooltip in the window either.
			this._tipOver(handle ? null : point);
		}

		// ── Tooltips ─────────────────────────────────────────────────────

		/**
		 * The tooltip of what the pointer rests on, as the window's: who a face is, the whole of a line's
		 * words (all of them, where the board cuts them short), and a group's name with who is in it.
		 * Nothing anywhere else, and nothing for a null point.
		 */
		_tipOver(point) {
			const what = point ? this._tipAt(point) : null;
			if (!what) { this._tip?.hide(); return; }
			this._tip ??= new CanvasTip();
			this._tip.show(what.key, what.text, () => this._onScreen(what.box()));
		}

		/**
		 * What a tooltip at a canvas point would be about: `{key, text, box}`, `box` asked as the tip shows
		 * (in board pixels), or null. The face first, then a line's words, then a group's name, as they are
		 * drawn one over another.
		 */
		_tipAt(point) {
			const { plan, frame, graphics } = this;
			const style = this.boardStyle;
			if (!plan || !frame || !style || !graphics) return null;
			// The board as last painted, as the bars ask it (`_bars`).
			const graph = this._shown?.graph ?? (this.board ? this._graph() : null);
			const face = this.personAt(point, "face");
			if (face) {
				const r = style.face.size / 2;
				return {
					key: `face:${face.id}`,
					text: personTip(graph?.nodes?.[face.id], face),
					box: () => {
						const now = this.plan?.nodes.find(one => one.id === face.id);
						return now ? { left: now.x - r, top: now.y - r, right: now.x + r, bottom: now.y + r } : null;
					},
				};
			}
			const at = toBoard(point, frame);
			const line = graphics.captionAt(at);
			const said = line ? plan.shapes?.get(line)?.edge?.label : "";
			if (said) return { key: `line:${line}`, text: said, box: () => this.graphics?.captionBox(line) ?? null };
			const id = graphics.groupNameAt(at);
			const group = id ? plan.groups.find(one => one.id === id) : null;
			if (group) {
				return {
					key: `group:${id}`,
					text: groupTip(graph, group.name?.text ?? "", group.members ?? []),
					box: () => this.graphics?.groupNameBox(id) ?? null,
				};
			}
			return null;
		}

		/**
		 * A box in board pixels as the screen has it, `{left, top, width, height}` in the viewport's CSS
		 * pixels, as the bars read the canvas (scene-bars.js `canvasSurface`); null for none.
		 */
		_onScreen(box) {
			const frame = this.frame;
			const stage = globalThis.canvas?.stage;
			if (!box || !frame || !stage?.worldTransform) return null;
			const at = (x, y) => stage.worldTransform.apply({ x: frame.x + x * frame.scale, y: frame.y + y * frame.scale });
			const from = at(box.left, box.top);
			const to = at(box.right, box.bottom);
			return { left: from.x, top: from.y, width: to.x - from.x, height: to.y - from.y };
		}

		/**
		 * Whether a face wears the link handle on hover: with the hand, for a reader who may draw lines.
		 * "Draw lines" makes every face a handle already, and "Group" draws boxes.
		 */
		_handles() {
			return this.canEdit && this._tool() === TOOLS.arrange;
		}

		// ── The hand under Tokens ────────────────────────────────────────

		/**
		 * Whether the board answers the pointer as the window's hand, with core's Tokens control up rather
		 * than the map's: its Select tool picked (Target and the ruler keep their own presses) on a Scene
		 * with a board drawn.
		 */
		_underTokens() {
			const tokens = globalThis.canvas?.tokens;
			return !this.active && !!this.graphics && !!this.plan && !!tokens
				&& globalThis.canvas.activeLayer === tokens && game.activeTool === "select";
		}

		/** The map's tool a press works with: the one picked, or the hand under Tokens. */
		_tool() {
			return this.active ? game.activeTool : TOOLS.arrange;
		}

		/**
		 * Whether a press here, under Tokens, is the board's rather than core's: on someone, a line, a
		 * group or a held group's corner, for a reader who may move them; on a face, for a reader who may
		 * only look (a double click opens their sheet, as in the window). Anywhere else is open paper.
		 */
		_handWants(point) {
			if (!point || !this._underTokens()) return false;
			if (!this.canEdit) return !!this.personAt(point, "face");
			return !!(this._handleAt(point) || this.personAt(point) || this._gripAt(point)
				|| this.lineAt(point) || this.groupAt(point));
		}

		/** The target that takes the board's presses under Tokens, hung in this layer (board-hand.js). */
		_mountHand() {
			// ⚠ CORE PUTS A LAYER THAT IS NOT PICKED BEYOND PRESSING, children and all (`deactivate`):
			// `_deactivate` gives this back.
			this.interactiveChildren = true;
			this._hand = makeBoardHand({
				wants: point => this._handWants(point),
				cursor: () => this.cursor,
				permissions: {
					// A right press is core's, to pan the canvas or ask a token's HUD.
					clickRight: false,
					clickRight2: false,
					dragLeftStart: (user, event) => this._canDragLeftStart(user, event),
				},
				callbacks: {
					// A press taken goes no further: under Tokens it would also start the select box. One by a
					// reader who may only look is core's, all but the double click.
					clickLeft: event => {
						if (!this.canEdit) return false;
						this._onClickLeft(event);
						event.stopPropagation?.();
					},
					clickLeft2: event => {
						this._onClickLeft2(event);
						event.stopPropagation?.();
					},
					dragLeftStart: event => this._onDragLeftStart(event),
					dragLeftMove: event => this._onDragLeftMove(event),
					dragLeftDrop: event => this._onDragLeftDrop(event),
					dragLeftCancel: event => this._onDragLeftCancel(event),
					// A press held still is a ping, on the board as anywhere on the canvas.
					longPress: (event, origin) => globalThis.canvas?.controls?._onLongPress?.(event, origin),
				},
			});
			this.addChild(this._hand);
		}

		/** A press on the canvas under Tokens: on open paper, or on a token, the bars go down. */
		_paperPressed(event) {
			if (this.active || !this.bars || event?.button !== 0) return;
			const at = globalThis.canvas?.canvasCoordinatesFromClient?.({ x: event.clientX, y: event.clientY })
				?? globalThis.canvas?.mousePosition;
			if (!this._handWants(at) || globalThis.canvas?.tokens?.hover) this.bars.closeAll();
		}

		/**
		 * The controls changed: if the board answers no longer (another control picked, or Target or the
		 * ruler under Tokens), nothing is left lit, said, hung or open on it.
		 */
		followHand() {
			if (this.active || this._underTokens()) return;
			this.graphics?.setLit(null);
			this._tip?.hide();
			this.toolChanged();
			this.bars?.closeAll();
		}

		/** Whose link handle, as hung now, is under a canvas point, or null. */
		_handleAt(point) {
			if (!this.frame || !this._handles()) return null;
			return this.graphics?.handleAt(toBoard(point, this.frame)) ?? null;
		}

		/**
		 * Who a press here would draw a line out of with the hand, or null: the person whose handle it is
		 * on, or whose face it is on with Alt held, as in the window.
		 */
		_linkFromAt(point, event) {
			const handle = this._handleAt(point);
			if (handle) return this.plan?.nodes.find(node => node.id === handle) ?? null;
			if (!this._handles() || !altHeld(event)) return null;
			return this.personAt(point, "face");
		}

		/** The hand, "Draw lines" or "Group" picked: no half-drawn line, and no handle left hanging. */
		toolChanged() {
			this.clearAim();
			this.graphics?.setHandle(null);
		}

		/** What a press at this point would do, as a cursor. */
		_cursorAt(point, node) {
			if (!this.canEdit) return node ? "pointer" : "default";
			const tool = this._tool();
			if (tool === TOOLS.lines) return node ? "crosshair" : "default";
			if (tool === TOOLS.group) return "crosshair";
			const corner = this._gripAt(point);
			if (corner) return cornerCursor(corner);
			if (node) return "grab";
			return this.lineAt(point) || this.groupAt(point) ? "pointer" : "default";
		}

		_deactivate() {
			this.graphics?.setLit(null);
			this._tip?.hide();
			this.toolChanged();
			// The bars are the map's tools as much as the hand is: picking Tokens puts them down, and the
			// boards' strip with them. ⚠ AND ARRANGE IS PUT BACK: it belongs to the map's tools, and a layout
			// left moving under Tokens would have nothing on screen to Keep it or stop it with.
			this.bars?.closeAll();
			// ⚠ QUIETLY WHILE THE CANVAS IS TORN DOWN: core deactivates every layer before `canvasTearDown`
			// (Canvas#tearDown, v13 and v14), under `canvas.loading`. The reader changed Scene; they did not
			// turn Arrange off, and are not told they did.
			this.setForces(false, { quiet: !!canvas?.loading });
			this.bars?.paintBoards([], "", false);
			this.cursor = "default";
			// ⚠ CORE HAS JUST PUT EVERY CHILD OF THE LAYER BEYOND PRESSING (InteractionLayer#deactivate, v13
			// and v14): the hand under Tokens is one, and says for itself when it is to be hit.
			this.interactiveChildren = true;
			super._deactivate?.();
		}

		/** Let go of the face "Draw lines" picked to draw from. */
		clearAim() {
			if (!this._aim) return;
			this._aim = "";
			this.graphics?.showBand(null);
			this.graphics?.setLit(null);
		}

		/** The line out of the picked face, to the pointer or the face under it. */
		_paintAim(point) {
			const from = this.plan?.nodes.find(node => node.id === this._aim);
			if (!from) { this.clearAim(); return; }
			const over = this.personAt(point, "face");
			const to = over && over.id !== from.id ? over : toBoard(point, this.frame);
			this.graphics.showBand({ from, to, toFace: !!(over && over.id !== from.id) });
		}

		// ── Presses ─────────────────────────────────────────────────

		/** Where a press (`origin`) or the drag it started (`destination`) is, in canvas pixels. */
		_pointOf(event, which = "origin") {
			return event?.interactionData?.[which] ?? event?.getLocalPosition?.(canvas.stage) ?? canvas.mousePosition;
		}

		/**
		 * A press (core calls this on the way DOWN, before it knows whether a drag follows).
		 *
		 * With "Draw lines": a face picks who to draw from, and a second face draws the line. Otherwise: a
		 * person's name, label or chips raise their label's bar, a line or its words the line's bar, a
		 * group's name or outline the group's bar, and the open paper puts the bars down.
		 *
		 * ⚠ A BAR IS RAISED WHEN THE PRESS COMES BACK UP (`_onRelease`), never here. A bar takes the focus
		 * into its field as it opens, and the browser's own answer to a press on the canvas, which comes
		 * after every handler of it, is to put the focus back on the page: raised on the way down, the bar
		 * stood open with nothing typed reaching it. And the press on a person's words may yet drag them.
		 */
		_onClickLeft(event) {
			const point = this._pointOf(event);
			this._release = null;
			// A press is the start of a drag as often as a click: no tip hung over the hand doing it.
			this._tip?.hide();
			if (!this.plan || !this.canEdit) return;
			if (this._tool() === TOOLS.lines) { this._clickLine(point); return; }
			// THE HANDLE CLICKED rather than dragged out of: who to draw a line to, asked, as in the window.
			const handle = this._handleAt(point);
			if (handle) { this._onRelease(() => this._linkFrom(handle)); return; }
			if (this.personAt(point, "face")) return;
			const plate = this.personAt(point, "plate");
			if (plate) { this._onRelease(() => this._bars().openPerson(plate.id)); return; }
			const line = this.lineAt(point);
			if (line) { this._onRelease(() => this._bars().openTie(line)); return; }
			const group = this.groupAt(point);
			// With the caret in its name: nothing on a canvas can hold the focus for the bar to come back to.
			if (group) { this._onRelease(() => this._bars().openGroup(group, { focusName: true })); return; }
			this.bars?.closeAll();
		}

		/**
		 * Do `then` when this press comes back up, unless it became a drag first (`_onDragLeftStart` lets
		 * it go). Heard on the window, not the canvas: core takes the canvas's own pointerup for itself.
		 */
		_onRelease(then) {
			const press = { then };
			this._release = press;
			globalThis.addEventListener?.("pointerup", () => {
				if (this._release !== press) return;
				this._release = null;
				then();
			}, { once: true, capture: true });
		}

		/** "Draw lines", clicked: pick somebody, then click somebody else to join them. */
		_clickLine(point) {
			const node = this.personAt(point, "face");
			if (!node) { this.clearAim(); return; }
			if (!this._aim || this._aim === node.id) {
				this._aim = this._aim === node.id ? "" : node.id;
				if (!this._aim) this.clearAim();
				else this._paintAim(point);
				return;
			}
			// ⚠ JOINED WHEN THE PRESS COMES BACK UP, as a bar is raised: a press on a second face may yet
			// drag a line out of it (`_startBand`, which lets the aim go), and that is not a click on it.
			const from = this._aim;
			this._onRelease(() => {
				if (this._aim !== from) return;
				this.clearAim();
				this._link(from, node.id);
			});
		}

		/**
		 * Draw a line between two people, in the map's pen, and hand it to the reader to say what it is:
		 * the window's `_createLink`. The bar opens over it on the first paint that has it in.
		 */
		async _link(a, b) {
			const doc = this.board?.doc;
			if (!doc || !this.canEdit) return false;
			const graph = readGraph(doc);
			const link = linkFor(this.board.entry, graph, a, b);
			if (!link) return false;
			const written = await this.writeEdit(link.patch, { label: localize("stonetop.relmap.history.linked"), graph });
			if (written && this.board?.doc === doc) this._bars().takeWhenDrawn("edge", link.id);
			return written;
		}

		/**
		 * A person's link handle clicked: ask who to draw a line to, out of everybody else on the board,
		 * and draw it. The window's `_linkFrom`. An answer given after the Scene has moved on to another
		 * board is dropped, and the reader told, rather than written onto a board nobody chose.
		 *
		 * @param {string} id
		 * @param {{pick?: Function}} [seams]  what the tests stand in for, as `addSomeone`'s.
		 */
		async _linkFrom(id, { pick = pickPersonToLink } = {}) {
			const doc = this.board?.doc;
			if (!doc || !this.canEdit) return false;
			// Asked as the window asks it (`askLinkTarget`); what is this layer's own is where it speaks.
			const to = await askLinkTarget(readGraph(doc), id, { pick, notify: tell });
			if (!to) return false;
			if (this.board?.doc !== doc) {
				ui.notifications?.info?.(localize("stonetop.relmap.boardMoved"));
				return false;
			}
			return this._link(id, to);
		}

		/** A box drawn with "Group": whoever's face is inside it becomes a new group, named in its bar. */
		async _group(box) {
			const doc = this.board?.doc;
			if (!doc || !this.canEdit) return false;
			const ids = facesIn(this.plan, box);
			if (!ids.length) {
				ui.notifications?.info?.(localize("stonetop.relmap.groups.empty"));
				return false;
			}
			const graph = readGraph(doc);
			const made = groupFor(graph, ids);
			if (!made) return false;
			const written = await this.writeEdit(made.patch, {
				label: localize("stonetop.relmap.history.grouped"), onto: { kind: "nodes", ids: made.members }, graph,
			});
			if (written && this.board?.doc === doc) this._bars().takeWhenDrawn("group", made.id);
			return written;
		}

		/** Double-click a face: their sheet, where they have one. */
		_onClickLeft2(event) {
			const node = this.personAt(this._pointOf(event), "face");
			if (!node) return;
			if (!node.uuid) {
				ui.notifications?.info?.(format("stonetop.relmap.noSheet", { name: node.name }));
				return;
			}
			openLinkedActorSheet({ actorUuid: node.uuid }, "stonetop.relmap.gone");
		}

		_canDragLeftStart(user, event) {
			if (!this.canEdit || !this.plan) return false;
			const point = this._pointOf(event);
			switch (this._tool()) {
				case TOOLS.arrange: return !!this._linkFromAt(point, event) || !!this._gripAt(point) || !!this.personAt(point);
				case TOOLS.lines: return !!this.personAt(point, "face");
				case TOOLS.group: return true;
				default: return false;
			}
		}

		_onDragLeftStart(event) {
			// A press that became a drag is not a click: no bar on the way up.
			this._release = null;
			const origin = this._pointOf(event);
			// With the hand: a line out of the handle, or out of a face with Alt held, before a move. Asked
			// before the handle comes down, which it does for every drag: it hangs on a face at rest.
			const linkFrom = this._linkFromAt(origin, event);
			this.graphics?.setHandle(null);
			if (this._tool() === TOOLS.lines) { this._startBand(this.personAt(origin, "face")); return; }
			if (this._tool() === TOOLS.group) { this._startBox(origin); return; }
			if (linkFrom) { this._startBand(linkFrom); return; }
			if (this._startResize(origin)) return;
			const node = this.personAt(origin);
			if (!node || !this.canEdit) return;
			const at = toBoard(origin, this.frame);
			const graph = this._graph();
			const from = pctOf(node, this.plan.board);
			this._drag = {
				kind: "move",
				id: node.id,
				grab: { x: at.x - node.x, y: at.y - node.y },
				graph,
				fans: fanIndexes(graph),
				// Which groups hold which, as the fans: nobody joins or leaves a group under a drag.
				within: groupsInside(graph.groups),
				painted: paintedOf(this.plan),
				groups: new Set(this.plan.groups.filter(group => group.members.includes(node.id)).map(group => group.id)),
				spot: null,
				from: { x: from.left, y: from.top },
			};
			this.graphics.setLit(node.id);
			// Their lines and their groups alone are redrawn as they are carried; the rest stands still.
			// ⚠ NOT WITH ARRANGE ON: everybody is moving then, and every line and outline is redrawn each
			// frame (`_paintForces`). Narrowed to this one person's, the rest came loose from their faces.
			if (this._forces) {
				this._moveEverything();
			} else {
				this.graphics.beginMoving({ edges: litLines(this.plan, node.id), groups: this._drag.groups });
			}
			this.cursor = "grabbing";
		}

		/** A line dragged out of a face: with "Draw lines", or with the hand out of a handle or on Alt. */
		_startBand(node) {
			if (!node) return;
			this.clearAim();
			this._drag = { kind: "band", id: node.id, to: null };
			this.graphics.setLit(node.id);
			this.cursor = "crosshair";
		}

		/** A box dragged round some people, with "Group". */
		_startBox(origin) {
			const at = toBoard(origin, this.frame);
			this._drag = { kind: "box", box: { left: at.x, top: at.y, right: at.x, bottom: at.y } };
			this.bars?.closeAll();
			this.cursor = "crosshair";
		}

		_onDragLeftMove(event) {
			const drag = this._drag;
			if (!drag) return;
			const point = this._pointOf(event, "destination");
			if (drag.kind === "band") {
				const from = this.plan.nodes.find(node => node.id === drag.id);
				const over = this.personAt(point, "face");
				drag.to = over && over.id !== drag.id ? over.id : null;
				if (from) this.graphics.showBand({ from, to: over && drag.to ? over : toBoard(point, this.frame), toFace: !!drag.to });
				return;
			}
			if (drag.kind === "box") {
				const at = toBoard(point, this.frame);
				drag.box.right = at.x;
				drag.box.bottom = at.y;
				this.graphics.showBox(drag.box);
				return;
			}
			if (drag.kind === "resize") {
				drag.resize = groupResize(drag.state, drag.id, drag.corner, toBoard(point, this.frame), {
					square: !!event?.shiftKey, floorGraph: drag.floor,
				});
				this._previewResize(drag);
				return;
			}
			const at = toBoard(point, this.frame);
			const board = this.plan.board;
			// ON THE CANVAS: a face carried past its edge would be put down where core masks it out
			// (`sheetFrame`), out of sight and out of reach of the next press.
			const room = this._roomOnBoard();
			const faceX = room ? Math.min(Math.max(at.x - drag.grab.x, room.left), room.right) : at.x - drag.grab.x;
			const faceY = room ? Math.min(Math.max(at.y - drag.grab.y, room.top), room.bottom) : at.y - drag.grab.y;
			const pct = pctOf({ x: faceX, y: faceY }, board);
			const x = clampReach(pct.left);
			const y = clampReach(pct.top);
			drag.spot = { x, y };
			// WITH ARRANGE ON, the forces carry them, and the web follows the hand (`_paintForces`).
			if (this._forces) { this._forces.hold({ [drag.id]: drag.spot }); return; }
			this._preview(drag, { x, y });
		}

		/**
		 * Where on the sheet a face's middle may be put down and still be whole on the canvas: the padded
		 * canvas in board pixels, less a face's radius all round. Null before anything is drawn.
		 */
		_roomOnBoard() {
			const rect = canvas.dimensions?.rect;
			if (!rect || !this.frame || !this.boardStyle) return null;
			const r = this.boardStyle.face.size / 2;
			const from = toBoard({ x: rect.x, y: rect.y }, this.frame);
			const to = toBoard({ x: rect.x + rect.width, y: rect.y + rect.height }, this.frame);
			if (to.x - from.x < 2 * r || to.y - from.y < 2 * r) return null;
			return { left: from.x + r, top: from.y + r, right: to.x - r, bottom: to.y - r };
		}

		/**
		 * One person carried: their portrait moved, and only their lines and the groups they are in
		 * worked out again -- everybody else's are where they were, and recomputing them would be work per
		 * frame for no pixel changed. The window's drag preview, on the canvas.
		 */
		_preview(drag, spot) {
			const graph = { ...drag.graph, nodes: { ...drag.graph.nodes, [drag.id]: { ...drag.graph.nodes[drag.id], ...spot } } };
			this._replan(graph, { only: new Set([drag.id]), groups: drag.groups, fans: drag.fans, within: drag.within, painted: drag.painted });
		}

		/**
		 * People moved WITHOUT A REPAINT, and the lines and outlines round them worked out again: one frame
		 * of a drag (`_preview`, one person) or of Arrange (`_paintForces`, everybody). Each face is put
		 * where `graph` has it, each line and outline worked out again is written into the plan, and only
		 * the moving layers are drawn again (`beginMoving`); the words are moved, not set again.
		 *
		 * @param {object} graph  the board with everybody where they stand this frame.
		 * @param {object} opts
		 * @param {Set<string>|null} [opts.only]  the people moving, whose lines are worked out; null for everybody.
		 * @param {Set<string>|null} [opts.groups]  the groups worked out again; null for every one.
		 * @param {object} opts.fans  `fanIndexes(graph)`, once per drag or Arrange: it cannot change under one.
		 * @param {Map<string, Array<string>>} opts.within  `groupsInside(graph.groups)`, as `fans`.
		 * @param {Map<string, number>} opts.painted  `paintedOf(plan)`, as `fans`.
		 * @param {boolean} [opts.follow]  keep the new shapes on the plan, and take the bars along with them.
		 */
		_replan(graph, { only = null, groups = null, fans, within, painted, follow = false }) {
			const { plan, graphics } = this;
			const board = plan.board;
			for (const node of plan.nodes) {
				const at = !only || only.has(node.id) ? graph.nodes?.[node.id] : null;
				if (!at) continue;
				const px = pxOf({ left: at.x, top: at.y }, board);
				node.x = px.x;
				node.y = px.y;
				graphics.placePerson(node.id, px.x, px.y);
			}
			const shapes = edgeShapes(graph, {
				r: board.r, fans, only, boardWidthPx: board.width, painted, scales: plan.scales,
			});
			this._placeEdges(shapes);
			if (follow) {
				for (const shape of shapes) {
					// Kept, so a bar over this line goes with it (`SceneBars#follow`).
					shape.paintedPx = plan.shapes.get(shape.id)?.paintedPx ?? null;
					plan.shapes.set(shape.id, shape);
				}
			}
			// A drag carrying nobody in a group works out no outline at all.
			if (!groups || groups.size) {
				this._placeOutlines(groupShapes(graph, board, { within, only: groups ?? undefined, wordScale: plan.scales.word }));
			}
			graphics.redrawMoving();
			if (follow) this.bars?.follow();
		}

		/** Lines worked out again (`edgeShapes`), written into the plan: each stroke and its words. */
		_placeEdges(shapes) {
			const { plan } = this;
			// Once per plan: its entries are changed in place, and this runs every frame of a drag or Arrange.
			const edges = plan.edgeById ??= new Map(plan.edges.map(edge => [edge.id, edge]));
			for (const shape of shapes) {
				const edge = edges.get(shape.id);
				if (!edge) continue;
				const { spot: words, ...drawn } = edgeGeometry(shape, plan.board);
				Object.assign(edge, drawn);
				if (edge.caption && words) Object.assign(edge.caption, words);
			}
		}

		/** Outlines worked out again (`groupShapes`), written into the plan: each box and its name. */
		_placeOutlines(outlines) {
			const { plan } = this;
			const groups = plan.groupById ??= new Map(plan.groups.map(group => [group.id, group]));
			for (const { id, outline } of outlines) {
				const group = groups.get(id);
				if (!group) continue;
				const { nameAt, ...box } = outlineGeometry(outline, plan.board);
				Object.assign(group, box);
				Object.assign(group.name, nameAt);
			}
		}

		async _onDragLeftDrop(event) {
			// ⚠ WHERE IT WAS LET GO, which the last move may not have reached: core sends the moves of a drag
			// a frame apart, and the pointer's last stretch arrives with the drop alone. A line drawn onto a
			// face ended on the paper short of it, and drew nothing.
			if (this._drag && event?.interactionData?.destination) this._onDragLeftMove(event);
			const drag = this._drag;
			this._drag = null;
			this._dragEnded();
			if (drag?.kind === "band") {
				this.graphics?.showBand(null);
				this.cursor = "default";
				// Onto open paper: nothing changed but the web lit for it, as Escape leaves it.
				if (drag.to) await this._link(drag.id, drag.to);
				else this.graphics?.setLit(null);
				return;
			}
			if (drag?.kind === "box") {
				this.graphics?.showBox(null);
				this.cursor = "crosshair";
				const { left, top, right, bottom } = drag.box;
				// A box too small to mean anything is a slip, not a group of nobody.
				if (Math.abs(right - left) * this._zoom() < 4 && Math.abs(bottom - top) * this._zoom() < 4) return;
				await this._group(drag.box);
				return;
			}
			if (drag?.kind === "resize") {
				await this._endResize(drag);
				return;
			}
			this.cursor = "grab";
			if (!drag?.spot) { if (this._forces) this._forces.release(); else this.refresh(); return; }
			// WITH ARRANGE ON, put down where they were let go, in the forces: nothing is written until Keep.
			if (this._forces) { this._forces.place({ [drag.id]: drag.spot }); return; }
			// HELD AS LANDING until the server has it: a remote write arriving in between would
			// otherwise draw the person back where the drag began, for a frame, and then here again.
			this._landing.set(drag.id, drag.spot);
			const landed = drag.spot;
			try {
				await this._writeMove(drag.id, drag.spot);
			} finally {
				if (this._landing.get(drag.id) === landed) this._landing.delete(drag.id);
				// Debounced, so it is the same repaint the write's own update hook has already asked for.
				this._repaint();
			}
		}

		/**
		 * A drag over: anything somebody else changed while it was in the air, which `refresh` held back,
		 * is drawn now. Debounced, so a drop that writes (and so repaints) costs no second paint, and a
		 * slip, a box round nobody, a failed write or Escape still catch up.
		 */
		_dragEnded() {
			if (!this._owedRepaint) return;
			this._owedRepaint = false;
			this._repaint();
		}

		_onDragLeftCancel(_event) {
			if (!this._drag) return;
			const drag = this._drag;
			const kind = drag.kind;
			this._drag = null;
			this._dragEnded();
			this.cursor = "default";
			this.graphics?.showBand(null);
			this.graphics?.showBox(null);
			if (kind === "move" && this._forces) this._forces.release({ [drag.id]: drag.from });
			else if (kind === "move" || kind === "resize") this.refresh();
			else this.graphics?.setLit(null);
		}

		// ── A group's corner dragged ─────────────────────────────────────

		/** The corner of the group whose bar is up under a canvas point, or null. Not with Arrange on. */
		_gripAt(point) {
			if (this._forces || !this.bars?.group?.isOpen || !this.frame) return null;
			return this.graphics?.gripAt(toBoard(point, this.frame)) ?? null;
		}

		/**
		 * A press on a held group's corner starts resizing it, worked out as the window works it out
		 * (`groupResize`), against the board as stored when the press began.
		 */
		_startResize(origin) {
			const corner = this._gripAt(origin);
			const id = corner ? this.bars.group.id : null;
			if (!id) return false;
			const state = groupResizeState(this._stored(), this.plan.board, {
				scales: this.plan.scales, unnamed: unnamedGroup(),
			});
			if (!state.shapes.has(id)) return false;
			// The people's own size (their labels) as painted, read ONCE: the move runs every frame of the drag.
			this._drag = { kind: "resize", id, corner, state, resize: null, floor: this._graph() };
			// Every outline moves with it: a group drawn round this one grows with it.
			this.graphics.beginMoving({ edges: [], groups: this.plan.groups.map(group => group.id) });
			this.cursor = cornerCursor(corner);
			return true;
		}

		/** One frame of a resize: every outline where the new size puts it. */
		_previewResize(drag) {
			const { plan, graphics } = this;
			if (!plan || !graphics) return;
			this._placeOutlines(groupsResized(drag.state, drag.id, drag.resize));
			graphics.redrawMoving();
		}

		/** The corner let go of: the group keeps that size, and anybody the corner crossed leaves it, in one write. */
		async _endResize(drag) {
			this.cursor = "grab";
			const doc = this.board?.doc;
			const write = doc ? groupResizeWrite(drag.state, readGraph(doc), drag.id, drag.resize) : null;
			if (write?.empty) ui.notifications?.info?.(localize("stonetop.relmap.groups.resizeEmpty"));
			if (!write?.patch) { this.refresh(); return false; }
			const written = await this.writeEdit(write.patch, {
				label: localize("stonetop.relmap.history.resizedGroup"), onto: { kind: "groups", id: drag.id },
			});
			if (!written) this.refresh();
			return written;
		}

		// ── Arrange ──────────────────────────────────────────────────────
		//
		// The window's Arrange (relmap/relmap-forces.js), on the canvas: every line pulls its two people
		// together and everybody pushes everybody else away, ON THIS READER'S SCREEN ONLY until Keep, which
		// writes the layout as one step of their undo. Put back, or the tool again, drops it.

		/** Arrange on or off, from the Scene controls' switch or the Map tools window. Off puts everybody back, nothing written. */
		setForces(on, { quiet = false } = {}) {
			if (on) {
				this._startForces();
				// Refused (no board drawn yet, or no longer this reader's to edit): the switch back off.
				if (!this._forces) this._syncForcesTool(false);
				// ⚠ ONLY UNDER THE MAP'S CONTROLS, which `_deactivate` holds to: the Map tools window stays
				// open under Tokens, and Arrange pressed there brings the map's controls up with it (drawn
				// with the switch on, since `_forces` is already set when the bar is rendered).
				else if (this.active === false) globalThis.ui?.controls?.activate?.({ control: RELMAP_LAYER });
				return;
			}
			if (!this._forces) return;
			this._stopForces();
			if (!quiet) ui.notifications?.info?.(localize("stonetop.relmap.forces.putBack"));
		}

		_startForces() {
			if (this._forces || !this.board?.doc || !this.plan || !this.canEdit) return;
			const stored = this._stored();
			this._forces = new ForcesSession(stored, boardMetricsOf(stored), {
				pull: getPull(),
				// So two people are never drawn closer than the words on their line need.
				captionPx: edge => this._captionWidth(edge),
				still: prefersReducedMotion(),
				host: () => globalThis,
				paint: () => this._paintForces(),
				rest: () => this.refresh(),
			});
			this._forcesFans = null;
			this._forcesWithin = null;
			this._forcesPainted = null;
			const forces = this._forces;
			const shown = this._showForces(true);
			// LAID OUT IN WHAT THE CANVAS SHOWS, so the people Arrange moves stay on screen: the window's
			// `setView`, told once Arrange's bar is up (its first showing mounts the bars, so it is a breath
			// away) so the strip it takes is measured off it, and only then run, so that with reduced
			// motion the jump straight to rest is into that view too. Run either way.
			const go = () => {
				if (this._forces !== forces) return;
				forces.setView(this._forcesView());
				forces.run();
			};
			Promise.resolve(shown).then(go, go).catch(err => console.warn("Stonetop | Arrange could not start", err));
		}

		/**
		 * What the canvas shows of the board, `{left, top, right, bottom}` in the board's own pixels, for
		 * Arrange to lay the web out in (relmap-forces.js `setView`): the window's `_forcesView`, on the
		 * Scene. The room core's interface leaves clear (`clearArea`, where the bars are kept too), less
		 * the strip under Arrange's bar and the board tabs; null with no board drawn yet.
		 */
		_forcesView() {
			const frame = this.frame;
			const stage = globalThis.canvas?.stage;
			if (!frame || !stage?.worldTransform) return null;
			const room = clearArea();
			if (!(room.width > 0) || !(room.height > 0)) return null;
			const below = this.bars?.floatsBottom?.() ?? room.top;
			const top = Math.min(room.top + room.height / 2, Math.max(room.top, below));
			const at = (x, y) => toBoard(stage.worldTransform.applyInverse({ x, y }), frame);
			const from = at(room.left, top);
			const to = at(room.left + room.width, room.top + room.height);
			return { left: from.x, top: from.y, right: to.x, bottom: to.y };
		}

		_stopForces() {
			const forces = this._forces;
			if (!forces) return;
			this._forces = null;
			forces.stop();
			this._showForces(false);
			this.refresh();
		}

		/**
		 * Arrange's bar up or down with it, and the Scene controls' switch and the Map tools window told;
		 * the group corners hidden while on.
		 */
		_showForces(on) {
			let shown = null;
			if (on) {
				this.graphics?.setGripsShown(false);
				shown = this._bars().showForces(true);
			} else {
				this.bars?.showForces(false);
			}
			this._syncForcesTool(on);
			followSceneTools();
			// Turned on, the bar's showing as a promise: `_startForces` measures the view once it is up.
			return shown;
		}

		/** The Scene controls' switch kept in step with Arrange, however it was turned on or off. */
		_syncForcesTool(on) {
			const tool = globalThis.ui?.controls?.controls?.[RELMAP_LAYER]?.tools?.[TOOLS.forces];
			if (!tool || tool.active === on) return;
			tool.active = on;
			globalThis.ui?.controls?.render?.();
		}

		/** A press on Arrange's bar: the Pull dial, Put back or Keep. */
		_forceAction(action, button) {
			if (action === "forcesback") { this.setForces(false); return; }
			if (action === "forceskeep") { this._keepForces(); return; }
			if (action !== "pull") return;
			const { next, moved } = stepPull(button);
			this.bars?.paintPull(next);
			if (!moved) return;
			// AND INTO WHAT THE CANVAS SHOWS NOW, as the window's `_stepPull`: a pan leaves the web alone, so
			// a Pull pressed is the reader's way to lay it out again where they have since panned to. Nothing
			// measured keeps the view it has: null would tell the forces to keep to no view.
			const view = this._forces ? this._forcesView() : null;
			if (view) this._forces.setView(view);
			this._forces?.setPull(next);
		}

		/**
		 * Keep: write everybody the forces have moved, as ONE step of this reader's undo, and stop. Paused
		 * rather than thrown away until the write lands: a write refused brings the same layout back on.
		 */
		async _keepForces() {
			const forces = this._forces;
			if (!forces) return false;
			// The board as the document has it NOW, so somebody another reader moved meanwhile is pinned where
			// they were put and not written over.
			const stored = this._stored();
			forces.feed(stored, boardMetricsOf(stored));
			const moved = movesPatch(stored, forces.moved());
			if (!moved) {
				this._stopForces();
				ui.notifications?.info?.(localize("stonetop.relmap.forces.keptNothing"));
				return false;
			}
			const { ids, patch } = moved;
			// Held where the forces put them until the server has it, so the board does not flash back.
			for (const [id, spot] of moved.spots) this._landing.set(id, spot);
			this._forces = null;
			forces.stop();
			this._showForces(false);
			let written = false;
			try {
				written = await this.writeEdit(patch, {
					label: localize("stonetop.relmap.history.forces"), onto: { kind: "nodes", ids },
				});
			} finally {
				for (const id of ids) this._landing.delete(id);
			}
			if (written) {
				ui.notifications?.info?.(format(ids.length === 1 ? "stonetop.relmap.forces.keptOne" : "stonetop.relmap.forces.kept", { count: ids.length }));
				// Debounced, so it is the same repaint the write's own update hook has already asked for.
				this._repaint();
				return true;
			}
			// THE SAME FORCES BACK, unless the reader has moved on since.
			if (!this._forces && this.board?.doc && this.active) {
				this._forces = forces;
				forces.resume();
				this._showForces(true);
				ui.notifications?.warn?.(localize("stonetop.relmap.forces.keepFailed"));
			}
			this.refresh();
			return false;
		}

		/** Every line and outline redrawn as the board moves: Arrange is moving everybody. */
		_moveEverything() {
			const { plan } = this;
			this.graphics.beginMoving({ edges: plan.edges.map(edge => edge.id), groups: plan.groups.map(group => group.id) });
		}

		/**
		 * One frame of Arrange: every face where the forces have them, and every line and outline worked out
		 * again round them, without a repaint (the drag preview's way, for everybody at once). The words are
		 * moved, not set again. A full repaint comes when the web is at rest.
		 */
		_paintForces() {
			const { plan, graphics } = this;
			const forces = this._forces;
			if (!forces || !plan || !graphics || graphics.destroyed) return;
			if (!graphics.moving) {
				this._moveEverything();
			}
			// The board as stored is the last paint's (`_shown`), fed to the forces there: only where they have
			// everybody now is new this frame, so the document is not read and normalized again per frame.
			const stored = this._shown?.stored ?? this._stored();
			const graph = this._graph(stored);
			this._shown = { stored, graph };
			this._forcesFans ??= fanIndexes(graph);
			this._forcesWithin ??= groupsInside(graph.groups);
			// Kept with the fans: each frame copies every `paintedPx` back unchanged (`_replan`), so it only
			// differs once a repaint has made a new plan.
			this._forcesPainted ??= paintedOf(plan);
			this._replan(graph, { fans: this._forcesFans, within: this._forcesWithin, painted: this._forcesPainted, follow: true });
		}

		// ── An actor dropped on the board ────────────────────────────────

		/**
		 * An actor dragged from the sidebar and dropped on the canvas WITH THE MAP'S TOOLS PICKED: put on the
		 * map where it landed, as a drop on the window's board does, rather than made a token. With any other
		 * tools picked core makes its token, as ever.
		 *
		 * @returns {boolean}  false where this layer took the drop, which tells core not to make a token.
		 */
		dropData(data) {
			if (!this.active || data?.type !== "Actor" || !this.board?.doc || !this.frame || !this.plan) return true;
			if (!this.canEdit) return true;
			const at = toBoard({ x: Number(data.x) || 0, y: Number(data.y) || 0 }, this.frame);
			const pct = pctOf(at, this.plan.board);
			const spot = { left: clampReach(pct.left), top: clampReach(pct.top) };
			this._dropActor(data.uuid, spot);
			return false;
		}

		async _dropActor(uuid, spot) {
			const actor = uuid ? await globalThis.fromUuid?.(uuid) : null;
			const doc = this.board?.doc;
			if (!actor || !doc) return false;
			const graph = readGraph(doc);
			// Somebody already on the board is refused, and the reader told, as on the window's board.
			const seated = personFor(graph, actor, spot, { notify: tell });
			if (!seated) return false;
			return this.writeEdit(seated.patch, { label: seated.label, graph });
		}

		/**
		 * Write one person's new seat, as the window does: refused for somebody another reader has
		 * since taken off the map, and remembered in the board's own history so Undo takes it back
		 * from either view.
		 */
		async _writeMove(id, spot) {
			return this.writeEdit(nodePatch(id, { x: clampReach(spot.x), y: clampReach(spot.y) }), {
				label: localize("stonetop.relmap.history.moved"), onto: { kind: "nodes", id }, failed: "stonetop.relmap.scene.writeFailed",
			});
		}

		/**
		 * One edit to the board, through `writeToBoard` as the window's `_write` makes it: kept by the
		 * board's history until it lands (so an undo from any view waits for it), refused where what it is
		 * about has gone since (`onto`: a person, a line or a group another reader has taken off), and
		 * remembered as one step. What is this layer's own is how a failure is told.
		 *
		 * @param {object} patch
		 * @param {object} [opts]
		 * @param {string} [opts.label]  the history's words for it.
		 * @param {string} [opts.coalesce]  a burst of writes to one thing that is one step.
		 * @param {{kind: string, id?: string, ids?: string[]}} [opts.onto]
		 * @param {object} [opts.graph]  the board as read just before, where the caller has it.
		 * @param {string} [opts.failed]  the key of what to say if it cannot be written.
		 */
		writeEdit(patch, { label = "", coalesce = "", onto = null, graph = null, failed = "stonetop.relmap.scene.changeFailed" } = {}) {
			// Made under Tokens: noted against the newest step of core's token history, so Ctrl+Z takes this
			// back rather than that until a token is changed after it (`_boardEditedLast`).
			if (this._underTokens()) this._tokensMark = { last: globalThis.canvas.tokens.history?.at?.(-1) ?? null };
			return writeToBoard(this.board?.doc, patch, {
				graph, onto, label, coalesce,
				onFail: err => {
					console.warn("Stonetop | relationship map: an edit on the Scene could not be written", err);
					ui.notifications?.error?.(localize(failed));
				},
			});
		}

		// ── Taking a change back ─────────────────────────────────────

		/** Ctrl+Z on the Scene: this board's own history, the one its window's Undo steps along. */
		_onUndoKey(_event) {
			if (!this.canEdit) return false;
			this.stepHistory("back");
			return true;
		}

		/** Ctrl+Shift+Z on the Scene, through this system's keybinding (core binds no redo). */
		redoKey() {
			if (!(this.active || this._boardEditedLast()) || !this.canEdit) return false;
			this.stepHistory("forward");
			return true;
		}

		/**
		 * Ctrl+Z UNDER TOKENS, through this system's keybinding ahead of core's: core sends it to the
		 * active layer, which there is Tokens, so an edit made with the hand under Tokens would have taken
		 * back a token moved before it. Only while the board's edit is the newer of the two.
		 */
		undoKeyUnderTokens() {
			if (this.active || !this.canEdit || !this._boardEditedLast()) return false;
			this.stepHistory("back");
			return true;
		}

		/**
		 * Under Tokens, was this reader's newest change here the board's, made with the hand? Yes while the
		 * newest step of core's token history is still the one there was when it was made.
		 * ⚠ BY THE STEP, NOT THE LENGTH: core caps that history, so a full one stays as long.
		 */
		_boardEditedLast() {
			const tokens = globalThis.canvas?.tokens;
			if (!this._tokensMark || !tokens || this.active || globalThis.canvas.activeLayer !== tokens) return false;
			return (tokens.history?.at?.(-1) ?? null) === this._tokensMark.last;
		}

		/**
		 * One step back or forward along the board's history: the window's `_stepHistory`, through the
		 * same `stepBoard` (one step at a time across every view of the board, after every held edit and
		 * every write still in the air), and with the same words.
		 */
		async stepHistory(way) {
			const doc = this.board?.doc;
			if (!doc) return false;
			// ⚠ NOT WITH ARRANGE ON, as in the window: the step on top is an older change to the whole table's
			// map, not the layout the reader is watching move.
			if (this._forces) {
				ui.notifications?.info?.(localize("stonetop.relmap.forces.noUndo"));
				return false;
			}
			// Whatever any view of this board is holding back goes down first, this layer's bars among them
			// (they are a held view: see the constructor), and every write that starts is waited for.
			return stepBoard(doc, way, {
				write: patch => writeToBoard(doc, patch, {
					remember: false,
					onFail: err => {
						console.warn("Stonetop | relationship map: an undo on the Scene could not be written", err);
						ui.notifications?.error?.(localize("stonetop.relmap.scene.changeFailed"));
					},
				}),
			});
		}

		// ── Keeping up with the map ──────────────────────────────────

		/** Is this document the one this Scene's board is read from, or the map it belongs to? */
		watches(doc) {
			const said = sceneBoardOf(canvas?.scene);
			if (!said || !doc) return false;
			if (doc.documentName === "JournalEntry") return doc.id === said.entry;
			if (doc.documentName === "JournalEntryPage") return doc.parent?.id === said.entry;
			return false;
		}

		/** Is this actor somebody on the board drawn here now? */
		shows(actor) {
			return onBoard(this._shown?.graph, actor?.uuid);
		}

		/** A write somewhere that may change what is drawn: drawn again shortly, once for a burst. */
		queueRefresh() {
			// A Scene with no board has nothing to draw, unless a board is still drawn on it: the one just
			// taken off it, which `refresh` takes away.
			if (!sceneBoardOf(canvas?.scene) && !this.graphics) return;
			// While the canvas is still being drawn, kept for `settle` rather than drawn twice.
			if (this._settling) { this._missed = true; return; }
			this._repaint();
		}
	};
}

/**
 * The settings that change how this reader's board looks: the weights. The palette (Lamplit, Slate,
 * high contrast, and "auto", which follows the browser) is followed by `PALETTE_HOOK` instead, which
 * fires whatever changed it.
 */
const LOOK_SETTINGS = new Set([`${SYSTEM_ID}.${RELMAP_WEIGHT_SETTING}`]);

/** Every page or entry hook a Scene's board listens to, and the settings that change its look. */
export function installSceneBoardHooks() {
	const layer = () => globalThis.canvas?.[RELMAP_LAYER] ?? null;
	const onDoc = (doc, changed) => {
		const here = layer();
		if (!here?.watches(doc)) return;
		if (changed && !(touchesFlag(changed, RELMAP_FLAG) || changed.ownership || changed.name)) return;
		here.queueRefresh();
	};
	// And a map or a board renamed, hidden or shown: every Scene still carrying the name it was made
	// with follows, and who may go to it follows who may see the board (scene-board.js `syncScenes`).
	// A board inherits who may see it from its map, so the map's own ownership counts too.
	const follows = changed => changed?.name !== undefined || changed?.ownership !== undefined;
	const warn = err => console.warn("Stonetop | relationship map: a Scene could not follow its map", err);
	Hooks.on("updateJournalEntryPage", (doc, changed) => {
		onDoc(doc, changed);
		if (follows(changed) && doc.parent) syncScenes({ entryId: doc.parent.id }).catch(warn);
	});
	Hooks.on("updateJournalEntry", (doc, changed) => {
		onDoc(doc, changed);
		if (follows(changed)) syncScenes({ entryId: doc.id }).catch(warn);
	});
	// ⚠ WHAT NOBODY COULD WRITE WHILE NO GM WAS CONNECTED: a player may not change a Scene, so a map
	// renamed or a board shown without a GM left its Scenes as they were. The GM who becomes the active
	// one catches every Scene up, once: on their own load, and when the GM before them leaves or they
	// join a table that had none (core sends a client no `userConnected` for itself).
	Hooks.once("ready", () => { if (isActingPrimaryGM()) syncScenes().catch(warn); });
	Hooks.on("userConnected", user => {
		if (user?.isGM && isActingPrimaryGM()) syncScenes().catch(warn);
	});
	Hooks.on("createJournalEntryPage", doc => onDoc(doc, null));
	Hooks.on("deleteJournalEntryPage", doc => onDoc(doc, null));
	Hooks.on("deleteJournalEntry", doc => onDoc(doc, null));
	// A portrait follows its actor: a new name, picture or crop (`changedFace`, the window's own question),
	// or the actor gone, or back again (an undo of the deletion). Only an actor on this board: any other in
	// the world changing is nothing this Scene draws.
	Hooks.on("updateActor", (actor, changed) => {
		if (!changedFace(changed)) return;
		if (layer()?.shows(actor)) layer().queueRefresh();
	});
	Hooks.on("deleteActor", actor => { if (layer()?.shows(actor)) layer().queueRefresh(); });
	Hooks.on("createActor", actor => { if (layer()?.shows(actor)) layer().queueRefresh(); });
	// This reader's palette and weights: the look is read again and the board drawn in it. Only those:
	// the map's other settings (the Pull dial, the windows it reopens) change nothing drawn.
	Hooks.on("clientSettingChanged", key => {
		if (LOOK_SETTINGS.has(key)) layer()?.queueRefresh();
	});
	onPaletteChange(() => layer()?.queueRefresh());
	// The GM switching the relationship map off or on for the table: the board goes or comes back, and
	// so do its tools in the Scene controls.
	Hooks.on(FEATURE_SWITCH_HOOK, feature => {
		if (feature !== "relationshipMap" || !sceneBoardOf(globalThis.canvas?.scene)) return;
		layer()?.queueRefresh();
		ui.controls?.render?.({ reset: true });
	});
	// A Scene that starts or stops showing a board, or shows another: the board and the controls.
	// ⚠ NOT FOR THE FLAG'S BOOKKEEPING: the name it was made with and who it was shared with change
	// with every rename and every board shown (`syncScenes`), and resetting everybody's controls for
	// those would drop the tool each of them had picked.
	Hooks.on("updateScene", (scene, changed) => {
		if (scene?.id !== globalThis.canvas?.scene?.id) return;
		// The board's place on the Scene, measured by another client: laid where they measured it.
		if (changed?.flags?.[SYSTEM_ID]?.[SCENE_BOARD_FLAG]?.shift !== undefined) layer()?.queueRefresh();
		if (!showsOtherBoard(changed)) return;
		layer()?.queueRefresh();
		if (!sceneBoardOf(scene)) {
			leaveRelmapControl();
			outlineAsCore(globalThis.canvas);
		} else outlineCanvasOnly(globalThis.canvas);
		ui.controls?.render?.({ reset: true });
	});
	// A SCENE GOING with the map's tools picked: off them now, while core still has the group. The Scene
	// after it may have no board, or there may be no Scene at all (core's blank canvas), and core
	// rebuilds its controls for either without asking a layer first. See the layer's `activate`.
	// ⚠ ARRANGE IS NOT PUT BACK HERE: core has deactivated the layer by now (Canvas#tearDown, v13 and
	// v14), and `_deactivate` puts it back, quietly while `canvas.loading`; the layer's `_tearDown` puts
	// back one left running on a layer that was not active.
	Hooks.on("canvasTearDown", () => {
		noteLeaving();
		leaveRelmapControl();
	});
	Hooks.on("canvasPan", () => layer()?.onPan());
	// The Map tools window follows the Scene controls: a tool picked there, or a switch turned. Core
	// re-renders its controls for either, and has no hook of its own for a pick (neither v13 nor v14).
	Hooks.on("renderSceneControls", () => {
		pickMapOnArrival();
		followSceneTools();
		markMapToolHints(globalThis.ui?.controls?.control?.name === RELMAP_LAYER);
		// And the hand under Tokens, let go of when the board no longer answers (a control or tool picked).
		layer()?.followHand();
	});
	// An actor dropped on the board with the map's tools picked joins the map instead of becoming a token.
	Hooks.on("dropCanvasData", (_canvas, data) => layer()?.dropData(data) ?? true);
	Hooks.on("canvasReady", () => {
		// ONE HANDLER FOR THE LIFE OF THE PAGE: core keeps every one it is given and has no way to take
		// one back, and refuses the same function twice, so this is safe across every Scene change.
		globalThis.canvas?.registerMouseMoveHandler?.(onCanvasMouseMove, 0, null, true);
		if (sceneBoardOf(globalThis.canvas?.scene)) outlineCanvasOnly(globalThis.canvas);
		noteArriving(globalThis.canvas?.scene);
		// And once more now the canvas is whole, if anything changed while it was being drawn.
		layer()?.settle();
	});
}

/**
 * A board's Scene outlined at the canvas's edge alone, without the line core draws round the Scene's
 * own rectangle.
 *
 * Core's interface group outlines every Scene twice (`#drawOutline`, both cores): a dark line round the
 * padded canvas, where the primary group is masked and a token stood past it is cut off, and a faint one
 * round the Scene's rectangle, to mark the playable space from the buffer. On a board's Scene there is
 * no such line to mark: the board's paper runs on into the padding, people may stand there, and tokens
 * go there as freely as anywhere. So the faint square round the middle was a border round nothing. The
 * edge of the canvas is a real one, and keeps its line.
 *
 * CORE'S OUTLINE HIDDEN, NOT REDRAWN, and the canvas's edge drawn beside it in a line of the system's
 * own (`CANVAS_EDGE`): putting core's back is then only showing it again (`outlineAsCore`), with nothing
 * of how core draws it copied here to follow from one core to the next. Guarded in
 * tests/scene/board-layer.test.js ("outlined at the canvas's edge alone").
 *
 * ⚠ FOUND BY ITS PLACE: the outline is the first child core gives the group on every draw (its
 * `_tearDown` empties the group first), and is not kept anywhere it could be named. Anything else there,
 * or a Scene with no padding (whose rectangle IS the canvas's edge), is left as core drew it.
 */
export function outlineCanvasOnly(canvas) {
	const group = canvas?.interface;
	const outline = group?.children?.[0];
	const rect = canvas?.dimensions?.rect;
	if (!canvas?.scene?.padding || !rect || !(outline instanceof PIXI.Graphics) || outline.children?.length) return;
	if (outline.name === CANVAS_EDGE) return;
	outline.visible = false;
	let edge = group.children.find(child => child?.name === CANVAS_EDGE);
	if (!edge) {
		edge = new PIXI.Graphics();
		edge.name = CANVAS_EDGE;
		// Where core's stands, so it is drawn over and under what core's was.
		group.addChildAt(edge, 1);
	}
	edge.clear().lineStyle(outlineStyle(canvas, 0.75)).drawShape(rect);
}

/**
 * Core's own outline back, on a Scene that stopped showing a board while it was up: without it, the
 * faint line `outlineCanvasOnly` took away would stay gone from an ordinary Scene. Only a Scene this
 * system trimmed is touched.
 */
export function outlineAsCore(canvas) {
	const group = canvas?.interface;
	const edge = group?.children?.find?.(child => child?.name === CANVAS_EDGE);
	if (!edge) return;
	group.removeChild(edge);
	edge.destroy();
	const outline = group.children[0];
	if (outline instanceof PIXI.Graphics) outline.visible = true;
}

/** The name of the line this system draws at the canvas's edge, in place of core's outline. */
const CANVAS_EDGE = "stonetopRelmapCanvasEdge";

/** The line core outlines a Scene with, at the given strength. */
function outlineStyle(canvas, alpha) {
	return {
		alignment: 1,
		alpha,
		color: 0x000000,
		join: PIXI.LINE_JOIN.BEVEL,
		width: 4 * (canvas.dimensions?.uiScale ?? 1),
	};
}

/**
 * The keys of a Scene's board flag that record what the system wrote, rather than say what it shows,
 * and where on the Scene it lays the board (`shift`).
 */
const BOOKKEEPING = new Set(["named", "shared", "shift"]);

/**
 * Does a Scene update change which board it shows: the flag put on, taken off or replaced, or its map
 * or page changed? Not a write of `BOOKKEEPING` alone.
 *
 * ⚠ TAKEN OFF IS SPELLED TWO WAYS: `-=board` on v13, and on v14 the bare key holding a ForcedDeletion,
 * an object with no keys of its own. Read as a flag, that one wrote nothing but bookkeeping, and a
 * board taken off the Scene that is up stayed drawn, with the map's tools still in the controls.
 */
export function showsOtherBoard(changed) {
	if (!touchesFlag(changed, SCENE_BOARD_FLAG)) return false;
	const said = changed?.flags?.[SYSTEM_ID]?.[SCENE_BOARD_FLAG];
	if (!said || typeof said !== "object" || deletionTarget(SCENE_BOARD_FLAG, said)) return true;
	return Object.keys(said).some(key => !BOOKKEEPING.has(key.replace(/^-=/, "")));
}

/**
 * Core's Scene controls moved off the map's group, onto Tokens, if the map's group is the one picked.
 *
 * ⚠ BEFORE THE GROUP LEAVES CORE'S LIST, never after. The group is offered only on a Scene showing a
 * board (`prepareSceneControls`), and core, rebuilding its controls (`render({ reset: true })`), falls
 * back to the group that was picked when the one asked for is gone: with that gone too, it threw
 * reading the tools of nothing. Core's own groups are on every Scene, so core never meets this.
 */
function leaveRelmapControl() {
	const controls = globalThis.ui?.controls;
	if (controls?.control?.name === RELMAP_LAYER) controls.activate({ control: "tokens" });
}

/**
 * THE MAP'S CONTROLS PICKED ON ARRIVING AT A BOARD'S SCENE, so the hand (hover, the link handle, drags)
 * works from the first press, as it does in the window, with no trip to the Scene controls first. Core
 * hands a canvas press only to the layer whose controls are picked, so under Tokens the board hears
 * nothing; Tokens stays one click away.
 *
 * `leaving`: the Scene torn down last, and whether the map's controls were picked on it. The same Scene
 * drawn again (core redraws it for a new size, a new grid, or Grow Scene to fit) keeps what the reader
 * had: one who had gone to Tokens is not pulled back to the map.
 *
 * `arriving`: the Scene whose controls are to be picked. ⚠ NOT AT `canvasReady`: core rebuilds its
 * controls for the new Scene only after that hook (`render({ reset: true })`, Canvas#draw, v13 and v14),
 * and until then the map's group may not be among them. Picked on the first render that has it.
 */
let leaving = { scene: "", onMap: false };
let arriving = "";

/** A Scene going: remember whether the map's controls were picked on it. Before `leaveRelmapControl`. */
function noteLeaving() {
	leaving = {
		scene: globalThis.canvas?.scene?.id ?? "",
		onMap: globalThis.ui?.controls?.control?.name === RELMAP_LAYER,
	};
}

/** A Scene drawn: its controls to be picked, if it shows a board and the reader had not left the map on it. */
function noteArriving(scene) {
	const was = leaving;
	leaving = { scene: "", onMap: false };
	arriving = scene?.id && sceneBoardOf(scene) && (scene.id !== was.scene || was.onMap) ? scene.id : "";
}

/** The map's controls picked, once, as soon as core's controls for the Scene just drawn have them. */
function pickMapOnArrival() {
	if (!arriving) return;
	const controls = globalThis.ui?.controls;
	if (globalThis.canvas?.scene?.id !== arriving) { arriving = ""; return; }
	if (!controls?.controls?.[RELMAP_LAYER]) return;
	arriving = "";
	if (controls.control?.name !== RELMAP_LAYER) controls.activate?.({ control: RELMAP_LAYER });
}

/** Core's mouse-move loop, handed to whichever layer is on the canvas now. */
function onCanvasMouseMove(position) {
	globalThis.canvas?.[RELMAP_LAYER]?.onPointerMove(position);
}

