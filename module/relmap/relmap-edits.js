// The edits a reader makes to a board through its bars and tools, worked out once for every view of it.
//
// TWO VIEWS EDIT ONE BOARD: the map's window (dialogs/RelationshipMapWindow.js) and a Scene showing it
// (scene/scene-bars.js, scene/RelmapCanvasLayer.js). What a press MEANS -- which patch a Save writes,
// what a new line is drawn in, which colour a new group wears, what the line bar is told about the
// line it floats over -- is the same question on both, and it is answered here so the two cannot come
// to answer it differently. Each view keeps what is its own: where things are on its screen, how it
// paints a change before it is written, and how it tells the reader how a write went: both views write
// through the board's one history (relmap-history.js `writeToBoard`).

import { format, localize } from "../utils/i18n.js";
import { nameOnBoard, peopleOnBoard } from "../utils/portrait.js";
import { notifyNear } from "../utils/detached-window.js";
import { browseChipImage, confirmDialog, mayBrowseFiles } from "../utils/reader-asks.js";
import { DRAFT_CHIP_ID } from "../utils/relmap-person-bar.js";
import {
	RELMAP_NODE_PX, clampReach, groupFloor, groupShapes, groupsInside, growFor, insideGroupShape, personReach, pxOf, resizeRect,
} from "../utils/relmap-geometry.js";
import {
	RELMAP_CHIP_IMAGE_MAX, RELMAP_INKS, RELMAP_SIDE_DEFAULT, addEdgePatch, addGroupPatch, chipPatch, chipsWorn,
	dropChipPatch, edgePatch, groupMembersPatch, groupPatch, nodeChipsPatch, nodePatch, seatArrivals, withPersonChange,
} from "./relmap-store.js";
import { readGraph } from "./relmap-doc.js";
import { seatPatch } from "./relmap-dead.js";
import { luminance, normalizeHex, parseColour } from "./relmap-ink.js";
import { chipElsewhere, chipLibrary, chipWearPatch, spreadChip } from "./relmap-chips.js";
import { labelItalicFor, penFor, rememberPen } from "./relmap-pen.js";
import { getLastSize, rememberSize } from "./relmap-size.js";

/** What the chip form says about a chip's own image, by the person bar's word for it (`onBadImage`). */
const CHIP_IMAGE_SAID = Object.freeze({
	type: "stonetop.relmap.chips.imageBad",
	long: "stonetop.relmap.chips.imageLong",
	local: "stonetop.relmap.chips.imageLocal",
	slashes: "stonetop.relmap.chips.imageSlashes",
	chars: "stonetop.relmap.chips.imageChars",
	missing: "stonetop.relmap.chips.imageMissing",
	opaque: "stonetop.relmap.chips.imageOpaque",
	browse: "stonetop.relmap.chips.browseGone",
});

/**
 * PICK UP THE PEN A READER JUST DREW WITH, so the next line on this map starts in it.
 *
 * ⚠ TWO RECORDS AND THEY ARE NOT THE SAME RECORD:
 *  • THE MAP'S, which decides: the colour, stroke and caption size a new line is born in, shared by
 *    everybody editing that map. It reads what is there before writing, so an unchanged choice
 *    broadcasts nothing. See relmap/relmap-pen.js.
 *  • THIS READER'S OWN SIZE, flat across every world (relmap/relmap-size.js), which is what a reader
 *    on a screen magnifier carries onto a map nobody has set a size on yet. `penFor` is where the two
 *    meet, and the map wins the moment anybody at the table has an answer.
 *
 * NEITHER IS AWAITED: the write the reader is watching is the one to the line itself.
 */
export function rememberLinePen(entry, fields) {
	rememberPen(entry, fields);
	if ("size" in (fields ?? {})) rememberSize(fields.size);
}

/**
 * What the tie, group and person bars are told by whoever hosts them, where it is the same on every
 * view: what a field typed writes, what is said when a colour had to be moved, the chips' library, and
 * the rest. Each view spreads these into its bars and adds only its own (where things are, what is
 * picked, how a change is shown before it is written).
 *
 * @param {object} host
 * @param {() => object|null} host.doc  the board.
 * @param {() => object|null} host.entry  the map.
 * @param {(patch: object, opts: object) => Promise<boolean>} host.write  the view's tracked write.
 * @param {*} [host.near]  where to say things (`notifyNear`).
 * @param {(q: object) => Promise<boolean>} [host.confirm]
 */
export function barHandlers({ doc, entry, write, near = null, confirm = confirmDialog }) {
	const nudged = scope => (chose, used) => notifyNear(near, "info", format(inkMovedKey(chose, used, scope), { chose, used }));
	return {
		tie: {
			// ONE STEP FOR A BURST OF TYPING, keyed by the line: a caption typed out in full is half a dozen
			// writes, and recorded separately they would take six presses to undo.
			//
			// ⚠ AND THE PEN IS PICKED UP ON THE WAY PAST (`rememberLinePen`), here because this is the one place
			// every route to it passes through: the swatches, the size steps, the fields, and a closing flush.
			onField: (id, fields) => {
				rememberLinePen(entry(), fields);
				return write(edgePatch(id, fields), {
					label: localize("stonetop.relmap.history.editedLink"), coalesce: `edge:${id}`, onto: { kind: "edges", id },
				});
			},
			// ⚠ SAID OUT LOUD WHEN A CHOSEN COLOUR HAD TO BE MOVED, naming the colour used. See `deepenInk`.
			onNudged: nudged("stonetop.relmap"),
			inksInUse: () => inksInUse(readGraph(doc())),
		},
		group: {
			// One step for a burst, keyed by the group, as the tie bar's are by the line.
			onField: (id, fields) => write(groupPatch(id, fields), {
				label: localize("stonetop.relmap.history.editedGroup"), coalesce: `group:${id}`, onto: { kind: "groups", id },
			}),
			onNudged: nudged("stonetop.relmap.groups"),
		},
		person: {
			library: () => chipLibrary(readGraph(doc()), { doc: doc() }),
			onNewChip: def => newChipFor(doc(), def, near),
			// A new label starts in the italics the last one saved on this map had.
			italicDefault: () => labelItalicFor(entry()),
			onDropChip: chipId => askDropChip(doc(), chipId, confirm),
			onNudged: nudged("stonetop.relmap.chips"),
			onNeedName: () => notifyNear(near, "warn", localize("stonetop.relmap.chips.needName")),
			onBrowseImage: (current, pick) => browseChipImage(current, pick, { near }),
			canBrowse: mayBrowseFiles,
			onBadImage: why => notifyNear(near, "warn",
				format(CHIP_IMAGE_SAID[why] ?? "stonetop.relmap.chips.imageBad", { max: RELMAP_CHIP_IMAGE_MAX })),
		},
	};
}

/**
 * The person bar's change, SHOWN AND NOT WRITTEN, and its Save: what a view lays over the stored map
 * (`overlay`) and repaints with, for this reader alone.
 *
 * ⚠ A SAVE IS HELD ON THE BOARD UNTIL IT LANDS (`landing`): the bar lets its change go as it closes, and
 * the board would otherwise flash back to the old label until the server answered.
 */
export class PersonDraft {
	/** @param {() => void} repaint  the view's repaint with the draft on it. */
	constructor(repaint) {
		this.repaint = repaint;
		/** The open bar's change, `{id, change}`, or null. */
		this.draft = null;
		/** A change saved and not yet back from the server, `{id, change}`, or null. */
		this.landing = null;
	}

	/** The bar's change shown (null puts the board back as stored). */
	preview(id, change) {
		if (!change && !this.draft) return;
		this.draft = change && id ? { id, change } : null;
		this.repaint();
	}

	/** Let the open change go, repainting only where one was showing. */
	clear({ repaint = true } = {}) {
		if (!this.draft) return;
		this.draft = null;
		if (repaint) this.repaint();
	}

	/** The board with the change on it: one saved and on its way first, then the open one. */
	overlay(graph) {
		let out = graph;
		for (const held of [this.landing, this.draft]) {
			if (held) out = withPersonChange(out, held.id, held.change);
		}
		return out;
	}

	/**
	 * The Save: the label, the side, the italics and the chips as ONE write and one step of the undo
	 * (`personSave`), then what follows it (`afterPersonSave`).
	 *
	 * @param {object} doc  the board.
	 * @param {object} entry  the map.
	 * @param {(patch: object, opts: object) => Promise<boolean>} write  the view's tracked write.
	 * @returns {Promise<boolean>}  whether it was written.
	 */
	async save(doc, entry, id, change, write) {
		if (!doc || !change) return false;
		const graph = readGraph(doc);
		const save = personSave(graph, id, change);
		if (!save) return false;
		const landing = { id, change };
		this.landing = landing;
		let written = false;
		try {
			written = await write(save.patch, { label: save.label, onto: { kind: "nodes", id }, graph });
		} finally {
			if (this.landing === landing) {
				this.landing = null;
				// Refused or failed, the board goes back to what is stored.
				if (!written) this.repaint();
			}
		}
		if (!written) return false;
		await afterPersonSave(entry, doc, change, save.spread);
		return written;
	}
}

/**
 * Which notice a colour that had to be moved gets: DEEPENED on a light board, LIGHTENED on a dark one.
 * Read off the two colours rather than off the theme, so it says what actually happened. `scope` is
 * where the pair of strings lives: `stonetop.relmap` for a line, `stonetop.relmap.groups` for a group's outline.
 */
function inkMovedKey(chose, used, scope = "stonetop.relmap") {
	const was = parseColour(chose);
	const now = parseColour(used);
	return was && now && luminance(now) > luminance(was) ? `${scope}.inkLightened` : `${scope}.inkDeepened`;
}

/**
 * The colours of the table's own that this board is already drawn in, most-used first.
 *
 * ⚠ READ OFF THE GRAPH AND NOT OFF A PAINT. Every other question the bar asks is about the board IN
 * FRONT OF THE READER -- where a line's middle is, which of two faces is on the left. This one is about
 * the MAP: with the pulled-in lines put away, a paint would offer only the colours of what is still
 * showing, and the reader would find their purple missing for a reason nothing on screen explains.
 *
 * MOST-USED FIRST, so a board where one colour means "owes money" and another was tried once offers
 * the first of them first. Ties keep the order the lines were drawn in, which is stable across
 * clients: `Object.values` walks a graph's edges in insertion order, and every client reads the same
 * stored object.
 *
 * GROUPS COUNT TOO, after the lines: an outline drawn in the table's purple is that purple on this map
 * as much as a line is, and the next line wanting to match it should find it offered.
 *
 * @param {object} graph  a normalized graph.
 * @returns {string[]}  hexes.
 */
export function inksInUse(graph) {
	const inked = [...Object.values(graph?.edges ?? {}), ...Object.values(graph?.groups ?? {})];
	const counted = new Map();
	for (const edge of inked) {
		const hex = normalizeHex(edge?.ink);
		if (hex) counted.set(hex, (counted.get(hex) ?? 0) + 1);
	}
	// `sort` is stable, so equal counts come out in the order they were first met.
	return [...counted.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
}

/**
 * One line as the tie bar needs it: what it stores, who it joins, and where to float.
 *
 * ⚠ ASKED OF THE BOARD IN FRONT OF THE READER, not of the document. Where a line's middle is depends
 * on the bow the geometry gave it and on how far its pair was fanned apart, and neither of those is
 * in the stored coordinates -- a bar placed from the document would float beside the stroke rather
 * than over it. `shape` is the geometry the last paint actually used (`edgeShapes`), and `graph` the
 * graph it was worked out from.
 *
 * NULL FOR A LINE THAT IS NOT DRAWN, which is how the bar learns to let go: somebody else rubbing it
 * out, or the reader putting the pulled-in lines away.
 *
 * @param {object} graph
 * @param {object|null|undefined} shape
 * @param {string} id
 */
export function tieInfo(graph, shape, id) {
	const edge = graph?.edges?.[id];
	if (!shape || !edge) return null;
	// The caption where there is one, and the honest middle of the stroke where there is not.
	// See `edgeShapes`, which works both out from one curve.
	const at = shape.anchor ?? shape.mid;
	if (!at) return null;
	const from = graph.nodes[edge.a];
	const to = graph.nodes[edge.b];
	// Live names, as the faces show them: a renamed actor's old name on the arrows read as somebody else.
	const names = { a: from ? nameOnBoard(graph, edge.a) : "", b: to ? nameOnBoard(graph, edge.b) : "" };
	return {
		edge,
		// `x` is what decides which way the two one-way arrows point, and it is the SEAT this view gave
		// them rather than the stored one, for the reason above.
		from: { name: names.a, x: from?.x ?? 0 },
		to: { name: names.b, x: to?.x ?? 0 },
		// The arrow buttons in the two people's own names. A tie set the wrong way round is invisible in
		// the writing and glaring on the board, and "which end did I draw from" is not a thing anybody
		// remembers. Keyed by the four answers themselves (`RELMAP_DIRS`), which is what the buttons carry
		// and what the bar reads.
		said: {
			none: localize("stonetop.relmap.dirs.none"),
			both: localize("stonetop.relmap.dirs.both"),
			"a-b": format("stonetop.relmap.dirToward", { name: names.b }),
			"b-a": format("stonetop.relmap.dirToward", { name: names.a }),
		},
		at,
		// WHERE THE WHOLE STROKE RUNS, and not only where its middle is. `at` is one point, and one point
		// cannot tell the bar which way the line leaves it: a near-vertical link has its top half directly
		// above its own middle, so a bar seated "above the middle" sits across it. Handed over as the drawn
		// curve for the bar to walk.
		curve: shape.curve ?? null,
	};
}

/**
 * One person as their label's bar wants them, off a PAINT: the node, and the point under their name
 * (board percentages) where the label sits and the bar takes its place.
 *
 * @param {object} opts
 * @param {string} opts.id
 * @param {object} opts.painted  the graph as painted: the bar's own unsaved change on it, if any.
 * @param {object} [opts.stored]  the graph as stored. ⚠ THE PERSON AS STORED, NOT AS PAINTED: the paint
 *        carries the bar's own change, and a bar that took that for the stored person would think
 *        nothing changed.
 * @param {{x: number, y: number}} [opts.spot]  where they stand now, a move not yet written included.
 * @param {{height: number}} opts.board  the sheet, in board pixels.
 * @param {number} [opts.nameScale]  the reader's names dial (`scales.name`).
 * @returns {object|null}  null when the paint has nobody of that id.
 */
export function personInfo({ id, painted, stored = null, spot = null, board, nameScale = 1 }) {
	const shown = painted?.nodes?.[id];
	if (!shown || !board?.height) return null;
	const node = (stored ?? painted)?.nodes?.[id] ?? shown;
	const at = spot ?? shown;
	// Under the name as the reader has it sized (`personReach`), which is where the label is drawn; for
	// somebody whose words stand over or beside the face, just under the face itself. By the STORED
	// side, so the bar stays put while the reader tries the sides in it.
	const below = (node.side ?? RELMAP_SIDE_DEFAULT) === RELMAP_SIDE_DEFAULT;
	const drop = below ? personReach(nameScale).subTop : RELMAP_NODE_PX / 2 + 4;
	const name = nameOnBoard(painted, id);
	return {
		node,
		at: { left: at.x, top: at.y + (drop / board.height) * 100 },
		// The top of the face, for a bar with no room below it to sit above the person instead.
		lift: { left: at.x, top: at.y - (RELMAP_NODE_PX / 2 / board.height) * 100 },
		// What a screen reader hears the bar called: WHOSE label it is, by the name as painted.
		label: format("stonetop.relmap.subtitle.bar", { name }),
		// And the title over the bar: "Label for Lord Elroy".
		title: format("stonetop.relmap.subtitle.title", { name }),
		// The chips they wear as painted, the bar's change included, in the order the board draws them.
		chips: chipsWorn(shown, painted),
		// The chips this board has as stored: the ones the bar's Delete can reach.
		boardChips: Object.keys((stored ?? painted)?.chips ?? {}),
	};
}

/**
 * What a new chip named in the chip form is: the chip already called that anywhere, or a new one.
 * Two "Noble"s would be one chip twice in the menu.
 *
 * @param {JournalEntryPage|JournalEntry} doc  the board.
 * @param {{name: string, icon?: string, ink?: string}} def
 * @param {*} [near]  where to say so (`notifyNear`).
 */
function newChipFor(doc, def, near = null) {
	const named = def.name.toLocaleLowerCase();
	const twin = chipLibrary(readGraph(doc), { doc }).find(chip => chip.name.toLocaleLowerCase() === named);
	if (!twin) return { id: foundry.utils.randomID(), ...def };
	// The reader chose a colour and an icon for a chip that turns out to exist already: say so, or the
	// form closing on a different-looking chip reads as their choice being ignored.
	if ((twin.ink ?? "") !== (def.ink ?? "") || (twin.icon ?? "") !== (def.icon ?? "")) {
		notifyNear(near, "info", format("stonetop.relmap.chips.usedTwin", { chip: twin.name }));
	}
	return { id: twin.id, name: twin.name, icon: twin.icon, ink: twin.ink };
}

/**
 * Ask whether to delete a chip, saying how far it reaches. Nothing is written: the person bar shows it
 * gone and its Save deletes it, off everybody on this board (undoable) and off every other board that
 * has it (not). False when the reader thought better of it.
 *
 * @param {JournalEntryPage|JournalEntry} doc
 * @param {string} chipId
 * @param {(q: object) => Promise<boolean>} [confirm]
 */
async function askDropChip(doc, chipId, confirm = confirmDialog) {
	const chip = doc ? readGraph(doc).chips?.[chipId] : null;
	if (!chip) return false;
	const elsewhere = chipElsewhere(chipId, { doc });
	const body = [format("stonetop.relmap.chips.deleteBody", { chip: chip.name })];
	if (elsewhere) body.push(format("stonetop.relmap.chips.deleteElsewhere", { count: elsewhere }));
	const go = await confirm({
		title: format("stonetop.relmap.chips.deleteTitle", { chip: chip.name }),
		body: body.join(" "),
		confirm: localize("stonetop.relmap.chips.deleteYes"),
		cancel: localize("stonetop.relmap.chips.cancel"),
		danger: elsewhere > 0,
	});
	return !!go;
}

/**
 * The person bar's Save as ONE patch: the label, the side, the italics and the chips. Null where it
 * changes nothing.
 *
 * @param {object} graph  the board as stored, read before the write.
 * @param {string} id
 * @param {object} change  the bar's change: `{fields, wear, off, defs, drop}`.
 * @returns {{patch: object, label: string, spread: Array<[string, object|null]>}|null}  `label` is the
 *          history's words for it; `spread` the chips to change (or, null, delete) on every other board
 *          once this one is written (`afterPersonSave`).
 */
export function personSave(graph, id, change) {
	if (!change) return null;
	const { fields = {}, wear = [], off = [], defs = {}, drop = [] } = change;
	const patch = {};
	if (Object.keys(fields).length) Object.assign(patch, nodePatch(id, fields) ?? {});
	if (off.length) Object.assign(patch, nodeChipsPatch(id, [], off) ?? {});
	// A chip deleted: its definition and everybody's leaf for it, on this board.
	const dropped = new Set(drop.filter(chipId => graph.chips[chipId]));
	for (const chipId of dropped) Object.assign(patch, dropChipPatch(graph, chipId) ?? {});
	const worn = new Set();
	for (const chip of wear) {
		// The form's stand-in for a chip with no id yet is never stored: its Save gives it one.
		if (!chip?.id || chip.id === DRAFT_CHIP_ID || dropped.has(chip.id)) continue;
		worn.add(chip.id);
		// Defined on this board as changed, where it has never had it.
		Object.assign(patch, chipWearPatch(graph, id, { ...chip, ...(defs[chip.id] ?? {}) }) ?? {});
	}
	const spread = [];
	for (const [chipId, def] of Object.entries(defs)) {
		if (dropped.has(chipId)) continue;
		if (graph.chips[chipId]) Object.assign(patch, chipPatch(chipId, def) ?? {});
		else if (!worn.has(chipId)) continue;
		spread.push([chipId, def]);
	}
	// And off every other board that has it, once this one is written.
	for (const chipId of dropped) spread.push([chipId, null]);
	if (!Object.keys(patch).length) return null;
	const said = Object.keys(fields).length ? "editedPerson"
		: dropped.size ? "droppedChip"
			: wear.length || off.length ? "editedChips" : "editedChip";
	return { patch, label: localize(`stonetop.relmap.history.${said}`), spread };
}

/**
 * What follows a person bar's Save once it is written: the italics remembered for the map's next new
 * label (`labelItalicFor`), and each chip changed on every other board that has it, which is not undone.
 */
async function afterPersonSave(entry, doc, change, spread) {
	// Not awaited, as the line pen is not: it rides alongside the write the reader is looking at.
	if ("italic" in (change?.fields ?? {})) rememberPen(entry, { italic: change.fields.italic });
	for (const [chipId, def] of spread ?? []) await spreadChip(chipId, def, { doc });
}

/**
 * A new line from `a` to `b`, in the pen this map is being drawn with: its colour, stroke and caption
 * size are whichever were last chosen on this map, by anybody at the table (relmap/relmap-pen.js), and
 * on a map nobody has chosen anything on, the shipped defaults with the size this READER last asked for.
 *
 * ⚠ NO FAMILY TIE IS GUESSED AT: there is no caption yet. Left UNSET, which is the state "find family
 * ties" looks for.
 *
 * @returns {{id: string, patch: object}|null}  null for a line from somebody to themselves, or between
 *          people the board does not have.
 */
export function linkFor(entry, graph, a, b) {
	if (!a || !b || a === b || !graph?.nodes?.[a] || !graph?.nodes?.[b]) return null;
	const id = foundry.utils.randomID();
	const pen = penFor(entry, { size: getLastSize() });
	return { id, patch: addEdgePatch(id, { a, b, ...pen }) };
}

/**
 * A new group round some people, wearing the first of the eight colours no other group on this board
 * is wearing, so two groups drawn one after the other can be told apart before anybody has chosen.
 *
 * @returns {{id: string, patch: object, members: string[]}|null}  null where nobody named is on the board.
 */
export function groupFor(graph, ids) {
	const members = [...new Set(ids ?? [])].filter(id => graph?.nodes?.[id]);
	if (!members.length) return null;
	const worn = new Set(Object.values(graph.groups ?? {}).map(group => group.ink));
	const ink = RELMAP_INKS.find(key => !worn.has(key)) ?? RELMAP_INKS[0];
	const id = foundry.utils.randomID();
	return { id, members, patch: addGroupPatch(id, { members, ink }) };
}

/** Is the actor of this uuid already somebody on the board? A board has each actor on it once. */
export function onBoard(graph, uuid) {
	return !!uuid && Object.values(graph?.nodes ?? {}).some(node => node.uuid === uuid);
}

/**
 * Who a line from a person's link handle goes to, asked of the reader in the chooser every view uses:
 * everybody else on the board. The window's handle and the Scene's both ask this way.
 *
 * THE HEADING GOES THROUGH THE SAME READER AS THE ROWS (`nameOnBoard`, `peopleOnBoard`). Built off the
 * stored name instead, it called somebody by the name the map remembers while every row beneath it used
 * the name on their sheet: two names for one person in one small window.
 *
 * @param {object} graph  the board as it stands.
 * @param {string} id  who the line starts from.
 * @param {object} view
 * @param {(asked: {from: string, options: object[]}) => Promise<string|null>} view.pick  the chooser
 *        (RelationshipLinkDialog.js `pickPersonToLink`), as the view loads it.
 * @param {(kind: string, message: string) => void} view.notify  a word to the reader, near the view.
 * @returns {Promise<string|null>}  who was picked; null for nobody: they are not on the board, nobody
 *          else is (and the reader is told), or the chooser was put away.
 */
export async function askLinkTarget(graph, id, { pick, notify }) {
	if (!graph?.nodes?.[id]) return null;
	const options = peopleOnBoard(graph).filter(person => person.id !== id);
	if (!options.length) {
		notify("info", localize("stonetop.relmap.nobodyToLink"));
		return null;
	}
	return (await pick({ from: nameOnBoard(graph, id), options })) || null;
}

/**
 * Somebody put on the board at a spot (board percentages): seated as a dropped actor is in the window,
 * a dead actor arriving wearing the Dead chip in the same write (relmap/relmap-dead.js).
 *
 * ⚠ NOBODY TWICE: a board has each actor on it once (`onBoard`), so an actor already here is not seated
 * again, and the reader is told so where the view hands over a way to tell them. Asked here, of the
 * graph the seat is worked out on, so every view's drop and "Add someone" refuse it alike.
 *
 * @param {{notify?: (kind: string, message: string) => void}} [opts]  a word to the reader, near the view.
 * @returns {{patch: object, label: string}|null}  null where nobody could be seated, or they are already here.
 */
export function personFor(graph, actor, spot, { notify = null } = {}) {
	if (!actor?.uuid) return null;
	if (onBoard(graph, actor.uuid)) {
		notify?.("info", format("stonetop.relmap.alreadyHere", { name: actor.name }));
		return null;
	}
	const id = foundry.utils.randomID();
	const patch = seatPatch(graph, {
		[id]: { uuid: actor.uuid, name: actor.name, img: actor.img ?? "", x: spot.left, y: spot.top },
	}, { resolve: () => actor });
	if (!Object.keys(patch).length) return null;
	return { patch, label: format("stonetop.relmap.history.added", { name: actor.name }) };
}

/**
 * SEVERAL PEOPLE SEATED AT ONCE, as ONE patch, for every view's "Add someone".
 *
 * NOT A LOOP OVER `personFor`, and the difference is what the table sees. Six calls is six document
 * updates, six broadcasts and six repaints on every open window, and six steps to undo something the
 * reader did once. It is also six seatings worked out against a board that has not been written yet, so
 * the second arrival lands on the first: `freeSpot` reads the graph, and the graph does not know about
 * anybody still in flight.
 *
 * `seatArrivals` is the same seater the party and village boards fill themselves with, which is what
 * keeps a newcomer off somebody's lap here too: it sizes the portraits for the board these people are
 * about to MAKE (the sheet grows with its cast), keeps its own list of what is taken as it goes, and lays
 * a whole ring out where the board it is filling is empty. A dead actor arrives wearing the Dead chip,
 * in the same write (relmap/relmap-dead.js).
 *
 * @returns {{patch: object, count: number, label: string}|null}  null where nobody would be added.
 */
export function peopleFor(graph, actors) {
	const seating = seatArrivals(graph, actors.map(actor => ({ uuid: actor.uuid, name: actor.name, img: actor.img ?? "" })));
	const patch = seatPatch(graph, seating.nodes);
	const count = Object.keys(seating.nodes).length;
	if (!count || !Object.keys(patch).length) return null;
	return { patch, count, label: format("stonetop.relmap.history.addedCount", { count }) };
}

/**
 * SEVERAL PEOPLE MOVED, `{id: {x, y}}` (board percentages), as ONE patch: one broadcast and one step of
 * the undo. EVERYBODY STILL ON THE BOARD AND NOBODY ELSE: somebody another reader has taken off since is
 * left out rather than stood back up as a nameless face. Each spot is held to reach (`clampReach`), the
 * rule `nodePatch` holds it to, so what a view paints is what is about to be stored.
 *
 * @param {object} graph  the board as stored, read in the same breath as the write.
 * @returns {{patch: object, ids: string[], spots: Array<[string, {x: number, y: number}]>}|null}  null
 *          where nobody named is on the board.
 */
export function movesPatch(graph, moves) {
	const spots = Object.entries(moves ?? {})
		.filter(([id]) => graph?.nodes?.[id])
		.map(([id, at]) => [id, { x: clampReach(at?.x), y: clampReach(at?.y) }]);
	if (!spots.length) return null;
	return {
		patch: Object.assign({}, ...spots.map(([id, spot]) => nodePatch(id, spot))),
		ids: spots.map(([id]) => id),
		spots,
	};
}

// ── A group's corner dragged ─────────────────────────────────────────────────

/**
 * What one resize of a group is worked out against, gathered ONCE per gesture and kept until it ends:
 * the board, and every group's outline on it built exactly as the paint builds them, unnamed chips and
 * all, by id.
 *
 * @param {object} graph  the board as stored, with anybody whose move is still on its way where it sends them.
 * @param {{width: number, height: number}} board  the sheet, in board pixels.
 * @param {object} [opts]
 * @param {object} [opts.scales]  the reader's weights.
 * @param {string} [opts.unnamed]  what an unnamed group's name chip says.
 */
export function groupResizeState(graph, board, { scales = null, unnamed = "" } = {}) {
	const within = groupsInside(graph?.groups ?? {});
	const shapes = new Map(groupShapes(graph, board, { within, wordScale: scales?.word, unnamed })
		.map(shape => [shape.id, shape]));
	return { graph, board, scales, within, unnamed, shapes };
}

/**
 * The shape one group would have with a corner at `at` (board PIXELS), and who would still be in it.
 *
 * ⚠ SHRINKING CAN TAKE PEOPLE OUT: a member stays while their face's centre is inside the shape
 * (`insideGroupShape`), so a corner dragged in across them leaves them out. ONLY THE PEOPLE THE CORNER
 * WAS DRAGGED IN ACROSS: somebody whose centre was already outside the outline stays in it, or dragging
 * the far corner OUT to make the group bigger would take them out of it. Never smaller than the biggest
 * of them alone (`groupFloor`). `square` is Shift held: a square box, a round oval.
 *
 * @param {object} state  from `groupResizeState`.
 * @param {string} id
 * @param {string} corner  a key of `RELMAP_GROUP_CORNERS`.
 * @param {{x: number, y: number}} at
 * @param {object} [opts]
 * @param {boolean} [opts.square]
 * @param {object} [opts.floorGraph]  the graph the people's own size is read off (their labels), where
 *        it is not the state's.
 * @returns {{rect: object, grow: object, staying: string[], leaving: string[]}|null}
 */
export function groupResize(state, id, corner, at, { square = false, floorGraph = null } = {}) {
	const shape = state?.shapes?.get(id);
	if (!shape || !at) return null;
	const { board } = state;
	const px = spot => pxOf({ left: spot.x, top: spot.y }, board);
	const floor = floorGraph ?? state.graph;
	const min = groupFloor(shape.members.map(member => floor?.nodes?.[member]), shape.group.shape, state.scales?.word);
	const was = shape.outline.rect;
	const rect = resizeRect(was, corner, at, { square, min });
	if (!rect) return null;
	const staying = [];
	const leaving = [];
	for (const member of shape.members) {
		const node = state.graph.nodes[member];
		const spot = node ? px(node) : null;
		const out = spot && insideGroupShape(shape.group.shape, was, spot) && !insideGroupShape(shape.group.shape, rect, spot);
		(out ? leaving : staying).push(member);
	}
	return { rect, grow: growFor(shape.outline.snug, rect), staying, leaving };
}

/**
 * Every group's outline with one group at a resize's new size: EVERY one, since a group drawn round
 * this one grows with it. Null `resize` is the board as stored.
 *
 * @returns {Array<object>}  `groupShapes`' answer.
 */
export function groupsResized(state, id, resize) {
	const group = state?.graph?.groups?.[id];
	if (!group) return [];
	const graph = resize
		? { ...state.graph, groups: { ...state.graph.groups, [id]: { ...group, grow: resize.grow } } }
		: state.graph;
	return groupShapes(graph, state.board, {
		within: state.within, wordScale: state.scales?.word, unnamed: state.unnamed,
	});
}

/**
 * The write a resize let go of makes: the group keeps that shape, and anybody the corner was dragged in
 * across leaves it, in ONE patch.
 *
 * The offsets are measured again against the people STILL IN IT when anybody left, because the snug
 * outline is theirs now: measured against the old one, the outline would jump on the repaint.
 *
 * @param {object} state  from `groupResizeState`.
 * @param {object} stored  the board as stored now.
 * @param {string} id
 * @param {object|null} resize  from `groupResize`.
 * @returns {{patch: object, leaving: string[]}|{empty: true}|null}  `empty` for a resize that would leave
 *          NOBODY in the group, which is refused (an outline round nobody is nothing); null for none, or
 *          one that changes nothing.
 */
export function groupResizeWrite(state, stored, id, resize) {
	const group = stored?.groups?.[id];
	if (!resize || !group) return null;
	if (!resize.staying.length) return { empty: true };
	let { grow } = resize;
	if (resize.leaving.length) {
		const after = foundry.utils.deepClone(state.graph);
		after.groups[id].members = Object.fromEntries(resize.staying.map(member => [member, true]));
		after.groups[id].grow = null;
		const snug = groupShapes(after, state.board, {
			only: new Set([id]), wordScale: state.scales?.word, unnamed: state.unnamed,
		}).find(shape => shape.id === id)?.outline?.snug;
		grow = growFor(snug, resize.rect);
	}
	const was = group.grow;
	const same = Object.keys(grow).every(side => grow[side] === was?.[side]);
	if (same && !resize.leaving.length) return null;
	return {
		patch: { ...(same ? {} : groupPatch(id, { grow })), ...(groupMembersPatch(id, [], resize.leaving) ?? {}) },
		leaving: resize.leaving,
	};
}
