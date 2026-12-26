// "Add someone", for every view of a board: the map's window (its footer) and a Scene that shows the
// board (the Map tools window). The chooser, "New person" through it, and where the arrivals sit.
//
// ONE FLOW, TWO VIEWS. What differs between them is only how a view writes (each keeps its own undo
// words and its own way of saying what happened) and how it tells the reader the board moved under the
// question; everything a reader can see of the press itself — who is offered, what an empty chooser
// does, where a newcomer lands — is the same press wherever it is made. So a view hands this the four
// things that differ (`AddView`) and the rest lives here.

import { localize, format } from "../utils/i18n.js";
import { boardMetricsOf, freeSpot } from "../utils/relmap-geometry.js";
import { takenSpots } from "../relmap/relmap-store.js";
import { readGraph } from "../relmap/relmap-doc.js";
import { pickPersonToAdd } from "./RelationshipLinkDialog.js";
import { PICKED_ASIDE } from "./PersonPickerDialog.js";
import { campaignActors } from "../tutorial/practice.js";

/**
 * What a view of a board hands "Add someone".
 *
 * @typedef {object} AddView
 * @property {object} doc  the board's page, as it was when the press was made.
 * @property {(doc: object) => boolean} stillOn  is this view still on that board? Says why not, if not.
 * @property {(graph: object, actor: object, spot: {left: number, top: number}) => Promise<any>} seatOne
 *   against `graph`, the board read the spot was picked on, so the spot and the write agree.
 * @property {(graph: object, actors: object[]) => Promise<any>} seatMany  in ONE write.
 * @property {(kind: string, message: string) => void} notify  a word to the reader, near the view.
 */

/**
 * New person's own worksheet: the sidebar's Person flow (dialogs/create-actor-dialog.js `createPerson`),
 * a resident, a neighbour or a loose NPC, without opening the sheet it makes. Imported when it is
 * pressed, as the window always did: the worksheet pulls in the steading's whole roster code.
 */
async function createRelmapPerson(options = { openSheet: false }) {
	const { createPerson } = await import("./create-actor-dialog.js");
	return createPerson(options);
}

/** Who "Add someone" offers: the people of this game, characters and NPCs, and not the steading, a
 * settlement or a threat. Dragged in from the sidebar, any actor can still go on a board. */
const PERSON_TYPES = new Set(["character", "npc"]);

/** May this reader make a new actor? Foundry's own answer, falling back to isGM where there is no
 * Actor class to ask (the same fallback the character sheet's background neighbors use). This system
 * grants players the permission once per world (Ready.js#_ensurePlayerActorCreationGrant), and a GM
 * who has since revoked it gets a map where only they may. */
function mayCreateActors() {
	return globalThis.Actor?.canUserCreate?.(game.user) ?? !!game.user?.isGM;
}

/** Where one newcomer goes on a board: the first free spot, for portraits the size this board draws. */
export function spotForOne(graph) {
	return freeSpot(takenSpots(graph), { r: boardMetricsOf(graph).r });
}

/**
 * "Add someone": the chooser, and through it "New person".
 *
 * MAKING SOMEBODY NEW IS ONE OF ITS ANSWERS. The chooser's footer carries "New person" for whoever may
 * create actors (Foundry's ACTOR_CREATE, and NOT isGM: players make the people on their map too,
 * wherever the GM has let them), and pressing it hands over to `makeSomeone`.
 *
 * ⚠ NOBODY LEFT TO OFFER IS NOT A DEAD END for such a reader: with every actor already seated the
 * chooser has nothing to show, so the press goes straight to making somebody new. Anybody else is told
 * everyone is already on.
 *
 * @param {AddView} view
 * @param {{pick?: Function, create?: Function}} [seams]  what the tests stand in for.
 */
export async function addSomeone(view, { pick = pickPersonToAdd, create = createRelmapPerson } = {}) {
	const doc = view.doc;
	if (!doc) return;
	const graph = readGraph(doc);
	const already = new Set(Object.values(graph.nodes).map(n => n.uuid).filter(Boolean));
	const canCreate = mayCreateActors();
	// ⚠ ONLY WHO THIS READER CAN SEE (`visible`: Limited or better, everybody for a GM), the same people
	// the Actors sidebar shows them and so the same people they could drag on. Every actor in the world
	// reaches every client, so without this a player's chooser named and pictured the NPCs the GM is
	// keeping back, and let them seat one on a shared board.
	const actors = campaignActors(PERSON_TYPES)
		.filter(actor => !already.has(actor.uuid) && actor.visible !== false);
	if (!actors.length) {
		if (canCreate) return makeSomeone(view, { create });
		view.notify("info", localize("stonetop.relmap.everyoneAdded"));
		return;
	}
	// THE ACTOR RIDES ALONG on each row, and not only their name: it is what sorts the chooser into the
	// village's own lists (players, residents, neighbours) and what puts each person's face beside their
	// name. See utils/people-groups.js.
	const chosen = await pick({
		options: actors.map(actor => ({ id: actor.uuid, name: actor.name, actor })),
		canCreate,
	});
	if (chosen === PICKED_ASIDE) {
		if (view.stillOn(doc)) await makeSomeone(view, { create });
		return;
	}
	// An array, because that window takes as many answers as the reader ticks. Nobody ticked cannot
	// happen (its button is dead until somebody is), so an empty one means backing out. Keyed rather
	// than scanned: a reader adding half a faction to a board with the rest of it already on would
	// otherwise walk the candidate list once per person they ticked.
	const byUuid = new Map(actors.map(actor => [actor.uuid, actor]));
	if (!chosen?.length || !view.stillOn(doc)) return;
	// ⚠ READ AGAIN NOW THE ANSWER IS IN. The chooser is not modal, and the table goes on working while it
	// is up: somebody else putting the same person on this board, or seating somebody right where this
	// reader's arrivals were about to go. Seated against the board as it was when the question was
	// asked, those people arrived twice, or on each other's laps.
	const now = readGraph(doc);
	const onBoard = new Set(Object.values(now.nodes).map(n => n.uuid).filter(Boolean));
	const picked = chosen.map(uuid => byUuid.get(uuid)).filter(actor => actor && !onBoard.has(actor.uuid));
	if (!picked.length) return;
	if (picked.length === 1) {
		await view.seatOne(now, picked[0], spotForOne(now));
		return;
	}
	await view.seatMany(now, picked);
}

/**
 * Make a new actor and put them on this board, in one go.
 *
 * THE SIDEBAR'S OWN PERSON WORKSHEET, not a second one (`createRelmapPerson`). What differs is the
 * end: they are seated where "Add someone" would have put them, and their sheet is not opened.
 *
 * ⚠ THE PERSON EXISTS WHATEVER HAPPENS TO THE BOARD. The worksheet is not modal, so the board can change
 * or vanish while it is up, and `stillOn`'s "nothing was changed" would then be a lie: an actor was
 * made. So that case says what WAS done, and how to finish the job.
 *
 * @param {AddView & {current?: () => object|null}} view  `current`: the board the view is on NOW.
 * @param {{create?: Function}} [seams]
 */
export async function makeSomeone(view, { create = createRelmapPerson } = {}) {
	if (!mayCreateActors()) return;
	const doc = view.doc;
	// Asked not to open the new sheet: the reader is putting somebody on a board, and is looking at it.
	const actor = await create({ openSheet: false });
	if (!actor) return;
	// Not `?? doc`: a board that has gone (current() null) is a change, and must say so. Guarded in
	// tests/dialogs/relationship-map-window.test.js ("the board vanished under the dialog").
	const current = view.current ? view.current() : doc;
	if (current !== doc) {
		view.notify("info", format("stonetop.relmap.createdNotSeated", { name: actor.name }));
		return;
	}
	// Read again now the dialog is done, for the reason `addSomeone` gives.
	const now = readGraph(doc);
	await view.seatOne(now, actor, spotForOne(now));
}
