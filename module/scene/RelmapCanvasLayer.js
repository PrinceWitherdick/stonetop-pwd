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
import { clampReach, groupShapes } from "../utils/relmap-geometry.js";
import { RELMAP_FLAG, fanIndexes, nodePatch, withSpots } from "../relmap/relmap-store.js";
import { applyPatch, canEditRelationshipMap, readGraph } from "../relmap/relmap-doc.js";
import { applyRemembered, flushHeldEdits, historyFor, sayStep } from "../relmap/relmap-history.js";
import { RELMAP_WEIGHT_SETTING, weightScales } from "../relmap/relmap-weights.js";
import { openRelationshipMap } from "../dialogs/RelationshipMapWindow.js";
import { edgeShapes } from "../utils/relmap-edges.js";
import { BoardGraphics } from "./board-graphics.js";
import { boardPlan, edgeGeometry, litLines, outlineGeometry, planExtent, pxOf } from "./board-plan.js";
import { boardLookClasses, fontString, readBoardStyle, styleKey } from "./board-style.js";
import { actsForDocument, isActingPrimaryGM } from "../utils/primary-gm.js";
import {
	SCENE_BOARD_FLAG, boardForScene, sameFrame, sceneBoardOf, sceneHasBackground, sheetFrame, syncScenes, toBoard,
} from "./scene-board.js";

/**
 * The layer's name on the canvas (`canvas.stonetopRelmap`), and its control's in the Scene controls.
 * Not `relmap`, which the standalone Relationship Map module registers: a table may run both.
 */
export const RELMAP_LAYER = "stonetopRelmap";

/** Where the drawing sits in the primary group: above the Scene's own background, under tiles. */
const SORT_LAYER = 100;

/** How long a burst of remote writes coalesces before the board is drawn again (the window's own). */
const SYNC_DEBOUNCE_MS = 50;

/** The tools, by name. */
const TOOLS = Object.freeze({ arrange: "arrange", captions: "captions", window: "window" });

/** Whether this reader has turned the captions off on Scenes. Their own, for this session. */
let captionsHidden = false;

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
			return {
				name: RELMAP_LAYER,
				order: 11,
				title: "stonetop.relmap.scene.control",
				icon: "fa-solid fa-diagram-project",
				layer: RELMAP_LAYER,
				onChange: (_event, active) => { if (active) canvas[RELMAP_LAYER]?.activate(); },
				tools: {
					[TOOLS.arrange]: {
						name: TOOLS.arrange,
						order: 1,
						title: "stonetop.relmap.scene.arrange",
						icon: "fa-solid fa-hand",
					},
					[TOOLS.captions]: {
						name: TOOLS.captions,
						order: 2,
						title: "stonetop.relmap.scene.captions",
						icon: "fa-solid fa-font",
						toggle: true,
						active: !captionsHidden,
						onChange: (_event, shown) => canvas[RELMAP_LAYER]?.setCaptionsShown(shown),
					},
					[TOOLS.window]: {
						name: TOOLS.window,
						order: 3,
						title: "stonetop.relmap.scene.window",
						icon: "fa-solid fa-up-right-from-square",
						button: true,
						onChange: () => canvas[RELMAP_LAYER]?.openWindow(),
					},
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
			this._landing = new Map();
			this._repaint = foundry.utils.debounce(() => this.refresh(), SYNC_DEBOUNCE_MS);
			this._zoomQueued = false;
		}

		/** May this reader move people on the board this Scene shows? The board's own answer. */
		get canEdit() {
			return !!this.board?.doc && canEditRelationshipMap(this.board.doc);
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

		// ⚠ THE LOOK IS KEPT across a Scene change: it is read again only when something it is read off
		// changes (`_style`, by `styleKey`), and a Scene change is not one of those.
		async _tearDown(options) {
			this._scheme?.removeEventListener?.("change", this._onScheme);
			this._drag = null;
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
		_graph() {
			return withSpots(readGraph(this.board.doc), this._landing);
		}

		/** Draw the board again from the document, for this reader. Nothing while a drag is in the air. */
		refresh() {
			// ⚠ NOT `canvas.ready`, which is still false while the layers are being drawn -- the one
			// moment this is certain to be asked. What it needs is a Scene with its dimensions and the
			// primary group to draw into.
			if (!canvas.scene || !canvas.dimensions || !canvas.primary || this._drag) return;
			// SWITCHED OFF FOR THE TABLE (World Settings): nothing drawn, and nothing said about it. The
			// board and its Scene are kept, and come back the moment the map is switched on again.
			if (!isRelationshipMapShown()) {
				this.board = null;
				this._dropGraphics();
				return;
			}
			this.board = boardForScene(canvas.scene);
			if (!this.board) {
				this._dropGraphics();
				this._sayMissing();
				return;
			}
			this._toldMissing = false;
			this._pinConvertedPage();
			const style = this._style();
			if (!style) return;
			const graphics = this.graphics && !this.graphics.destroyed ? this.graphics : this._mountGraphics();
			// Whoever the pointer rests on stays lit through a repaint: a write landing from across the
			// table should not put out the web a reader is following.
			const lit = graphics.lit;
			const plan = boardPlan(this._graph(), {
				scales: style.scales,
				measure: (text, px) => graphics.measure(style.caption, text, px),
				basePx: style.caption.fontSize,
				grounds: style.grounds,
				person: (id, node) => this._person(id, node),
				unnamed: localize("stonetop.relmap.groups.unnamed"),
			});
			graphics.clear();
			graphics.captionsHidden = captionsHidden;
			// A Scene with a picture of its own keeps it: the board draws no ground over it.
			graphics.paintGround = !sceneHasBackground(canvas.scene);
			this.plan = plan;
			// ⚠ THE FRAME BEFORE THE ZOOM, AND THE ZOOM BEFORE THE DRAW. The type is rastered as it is made,
			// at the resolution `setZoom` set, and that is read off the frame's scale: set from the last
			// frame, a board that had just been drawn smaller or larger was set at the wrong sharpness.
			// First from the faces alone (`planExtent`), which is all but always the frame; then again
			// once the names, labels and chips are drawn and their true reach is known.
			this._place(graphics, sheetFrame(canvas.dimensions, plan.board, planExtent(plan, { r: style.face.size / 2 })));
			graphics.draw(plan, style, { lit });
			const reach = sheetFrame(canvas.dimensions, plan.board, graphics.extent());
			if (!sameFrame(reach, this.frame)) this._place(graphics, reach);
			// And whoever it rests on NOW, where the repaint moved somebody under it or away.
			if (this.active) this.onPointerMove(canvas.mousePosition);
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
			if (!scene.canUserModify?.(game.user, "update") || !actsForDocument(scene)) return;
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
			if (this._zoomQueued || !this.graphics) return;
			this._zoomQueued = true;
			requestAnimationFrame(() => {
				this._zoomQueued = false;
				this.graphics?.setZoom(this._zoom());
			});
		}

		setCaptionsShown(shown) {
			captionsHidden = !shown;
			this.graphics?.setCaptionsHidden(captionsHidden);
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

		/** The person whose face is under a canvas point, topmost first, or null. */
		personAt(point) {
			if (!this.plan || !this.frame || !this.boardStyle) return null;
			const at = toBoard(point, this.frame);
			const r = this.boardStyle.face.size / 2;
			for (let i = this.plan.nodes.length - 1; i >= 0; i--) {
				const node = this.plan.nodes[i];
				if (Math.hypot(at.x - node.x, at.y - node.y) <= r) return node;
				// And the name, label and chips under it, which move the person in the window too.
				const box = this.graphics?.plateBox(node.id);
				const dx = at.x - node.x;
				const dy = at.y - node.y;
				if (box && dx >= box.left && dx <= box.right && dy >= box.top && dy <= box.bottom) return node;
			}
			return null;
		}

		/** Hover: light the web of whoever is under the pointer, and say what a press there would do. */
		onPointerMove(point) {
			if (!this.active || !this.graphics || this._drag) return;
			const node = this.personAt(point);
			this.graphics.setLit(node?.id ?? null);
			this.cursor = node ? (this.canEdit ? "grab" : "pointer") : "default";
		}

		_deactivate() {
			this.graphics?.setLit(null);
			this.cursor = "default";
			super._deactivate?.();
		}

		// ── Presses ─────────────────────────────────────────────────

		/** Where a press (`origin`) or the drag it started (`destination`) is, in canvas pixels. */
		_pointOf(event, which = "origin") {
			return event?.interactionData?.[which] ?? event?.getLocalPosition?.(canvas.stage) ?? canvas.mousePosition;
		}

		/** Double-click a face: their sheet, where they have one. */
		_onClickLeft2(event) {
			const node = this.personAt(this._pointOf(event));
			if (!node) return;
			if (!node.uuid) {
				ui.notifications?.info?.(format("stonetop.relmap.noSheet", { name: node.name }));
				return;
			}
			openLinkedActorSheet({ actorUuid: node.uuid }, "stonetop.relmap.gone");
		}

		_canDragLeftStart(user, event) {
			if (!this.canEdit || game.activeTool !== TOOLS.arrange) return false;
			return !!this.personAt(this._pointOf(event));
		}

		_onDragLeftStart(event) {
			const origin = this._pointOf(event);
			const node = this.personAt(origin);
			if (!node || !this.canEdit) return;
			const at = toBoard(origin, this.frame);
			const graph = this._graph();
			this._drag = {
				id: node.id,
				grab: { x: at.x - node.x, y: at.y - node.y },
				graph,
				fans: fanIndexes(graph),
				painted: new Map([...this.plan.shapes].map(([id, shape]) => [id, shape.paintedPx ?? null])
					.filter(([, px]) => px)),
				groups: new Set(this.plan.groups.filter(group => group.members.includes(node.id)).map(group => group.id)),
				spot: null,
			};
			this.graphics.setLit(node.id);
			// Their lines and their groups alone are redrawn as they are carried; the rest stands still.
			this.graphics.beginMoving({ edges: litLines(this.plan, node.id), groups: this._drag.groups });
			this.cursor = "grabbing";
		}

		_onDragLeftMove(event) {
			const drag = this._drag;
			if (!drag) return;
			const at = toBoard(this._pointOf(event, "destination"), this.frame);
			const board = this.plan.board;
			// ON THE CANVAS: a face carried past its edge would be put down where core masks it out
			// (`sheetFrame`), out of sight and out of reach of the next press.
			const room = this._roomOnBoard();
			const faceX = room ? Math.min(Math.max(at.x - drag.grab.x, room.left), room.right) : at.x - drag.grab.x;
			const faceY = room ? Math.min(Math.max(at.y - drag.grab.y, room.top), room.bottom) : at.y - drag.grab.y;
			const x = clampReach((faceX / board.width) * 100);
			const y = clampReach((faceY / board.height) * 100);
			drag.spot = { x, y };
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
			const { plan, graphics } = this;
			const graph = { ...drag.graph, nodes: { ...drag.graph.nodes, [drag.id]: { ...drag.graph.nodes[drag.id], ...spot } } };
			const board = plan.board;
			const px = pxOf({ left: spot.x, top: spot.y }, board);
			const node = plan.nodes.find(one => one.id === drag.id);
			if (node) Object.assign(node, px);
			graphics.placePerson(drag.id, px.x, px.y);
			const shapes = edgeShapes(graph, {
				r: board.r, fans: drag.fans, only: new Set([drag.id]), boardWidthPx: board.width,
				painted: drag.painted, scales: plan.scales,
			});
			for (const shape of shapes) {
				const edge = plan.edges.find(one => one.id === shape.id);
				if (!edge) continue;
				const { spot: words, ...drawn } = edgeGeometry(shape, board);
				Object.assign(edge, drawn);
				if (edge.caption && words) Object.assign(edge.caption, words);
			}
			if (drag.groups.size) {
				const outlines = groupShapes(graph, board, {
					only: drag.groups, wordScale: plan.scales.word, unnamed: localize("stonetop.relmap.groups.unnamed"),
				});
				for (const { id, outline } of outlines) {
					const group = plan.groups.find(one => one.id === id);
					if (!group) continue;
					const { nameAt, ...box } = outlineGeometry(outline, board);
					Object.assign(group, box);
					Object.assign(group.name, nameAt);
				}
			}
			graphics.redrawMoving();
		}

		async _onDragLeftDrop(_event) {
			const drag = this._drag;
			this._drag = null;
			this.cursor = "grab";
			if (!drag?.spot) { this.refresh(); return; }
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

		_onDragLeftCancel(_event) {
			if (!this._drag) return;
			this._drag = null;
			this.cursor = "default";
			this.refresh();
		}

		/**
		 * Write one person's new seat, as the window does: refused for somebody another reader has
		 * since taken off the map, and remembered in the board's own history so Undo takes it back
		 * from either view.
		 */
		async _writeMove(id, spot) {
			const doc = this.board?.doc;
			if (!doc) return false;
			const history = historyFor(doc);
			return history.track((async () => {
				const graph = readGraph(doc);
				if (!graph.nodes?.[id]) return false;
				const patch = nodePatch(id, { x: clampReach(spot.x), y: clampReach(spot.y) });
				try {
					return await applyRemembered(doc, patch, { graph, label: localize("stonetop.relmap.history.moved") });
				} catch (err) {
					console.warn("Stonetop | relationship map: a move on the Scene could not be written", err);
					ui.notifications?.error?.(localize("stonetop.relmap.scene.writeFailed"));
					return false;
				}
			})());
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
			if (!this.active || !this.canEdit) return false;
			this.stepHistory("forward");
			return true;
		}

		/**
		 * One step back or forward along the board's history: the window's `_stepHistory`, through the
		 * same `walk` and guard (one step at a time across every view of the board, after every write
		 * still in the air), and with the same words.
		 */
		async stepHistory(way) {
			const doc = this.board?.doc;
			if (!doc) return false;
			const history = historyFor(doc);
			return history.step(async () => {
				// Whatever an open window on this board is holding back goes down first, as the window's
				// own Undo writes it first (`flushHeldEdits`).
				await flushHeldEdits(doc);
				await history.landed();
				const result = await history.walk(way, readGraph(doc), async patch => {
					try {
						return await history.track(applyPatch(doc, patch));
					} catch (err) {
						console.warn("Stonetop | relationship map: an undo on the Scene could not be written", err);
						ui.notifications?.error?.(localize("stonetop.relmap.scene.writeFailed"));
						return false;
					}
				});
				sayStep(way, result);
				return result.outcome === "done";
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
			const uuid = actor?.uuid;
			return !!uuid && !!this.plan?.nodes.some(node => node.uuid === uuid);
		}

		/** A write somewhere that may change what is drawn: drawn again shortly, once for a burst. */
		queueRefresh() {
			if (!sceneBoardOf(canvas?.scene)) return;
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
	// A portrait follows its actor: a new name or picture, or the actor gone. Only an actor on this
	// board: any other in the world changing is nothing this Scene draws.
	Hooks.on("updateActor", (actor, changed) => {
		if (changed?.name === undefined && changed?.img === undefined) return;
		if (layer()?.shows(actor)) layer().queueRefresh();
	});
	Hooks.on("deleteActor", actor => { if (layer()?.shows(actor)) layer().queueRefresh(); });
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
		if (scene?.id !== globalThis.canvas?.scene?.id || !showsOtherBoard(changed)) return;
		layer()?.queueRefresh();
		ui.controls?.render?.({ reset: true });
	});
	Hooks.on("canvasPan", () => layer()?.onPan());
	Hooks.on("canvasReady", () => {
		// ONE HANDLER FOR THE LIFE OF THE PAGE: core keeps every one it is given and has no way to take
		// one back, and refuses the same function twice, so this is safe across every Scene change.
		globalThis.canvas?.registerMouseMoveHandler?.(onCanvasMouseMove, 0, null, true);
		// And once more now the canvas is whole, if anything changed while it was being drawn.
		layer()?.settle();
	});
}

/** The keys of a Scene's board flag that record what the module wrote, rather than say what it shows. */
const BOOKKEEPING = new Set(["named", "shared"]);

/**
 * Does a Scene update change which board it shows: the flag put on, taken off or replaced, or its map
 * or page changed? Not a write of `BOOKKEEPING` alone.
 */
export function showsOtherBoard(changed) {
	if (!touchesFlag(changed, SCENE_BOARD_FLAG)) return false;
	const said = changed?.flags?.[SYSTEM_ID]?.[SCENE_BOARD_FLAG];
	if (!said || typeof said !== "object") return true;
	return Object.keys(said).some(key => !BOOKKEEPING.has(key.replace(/^-=/, "")));
}

/** Core's mouse-move loop, handed to whichever layer is on the canvas now. */
function onCanvasMouseMove(position) {
	globalThis.canvas?.[RELMAP_LAYER]?.onPointerMove(position);
}

