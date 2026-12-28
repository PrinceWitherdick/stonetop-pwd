// The Foundry half of a move sent to chat: posting the card, drawing its button for whoever can
// make the move, and making it as their character. The rules and every word are in sent-move-rules.js.
//
// NO SOCKET, NO GM RELAY, as pc-asks/pc-ask-flow.js: making the move posts a card of the maker's own,
// stamped with the sent card's id, and every client redraws the sent card when such a card arrives or
// is deleted. The sent card is never used up: it can be made by everyone it is for, and again.

import { SYSTEM_ID } from "../system-id.js";
import { playsCharacter } from "../utils/playbook-actors.js";
import { partyInPlay } from "../utils/characters-in-play.js";
import { redrawAnsweredCard } from "../utils/chat.js";
import { onePress } from "../utils/one-press.js";
import { pickPersonOnMap } from "../dialogs/RelationshipLinkDialog.js";
import { contextMenuEntry, itemOfSidebarRow } from "../utils/foundry-compat.js";
import { format, localize } from "../utils/i18n.js";
import {
	SENT_MOVE_BUTTON_CLASS, SENT_MOVE_FLAG, SENT_MOVE_ROLL_FLAG, SENT_MOVE_SLOT_CLASS,
	allHaveMade, findSentMoveRolls, isStartingBookMove, sentMoveAct, sentMoveCardHtml, sentMoveItemData,
	sentMoveRollers, sentMoveSlotHtml, sentMoveSnapshot, startingMoveChoices,
} from "./sent-move-rules.js";

const KEY = "stonetop.sentMove";

const readSent = message => message?.getFlag?.(SYSTEM_ID, SENT_MOVE_FLAG) ?? null;
const readRoll = message => message?.getFlag?.(SYSTEM_ID, SENT_MOVE_ROLL_FLAG) ?? null;

/**
 * A world move the GM can send: one written in the move editor (the custom flag), loose in the Items
 * sidebar. A homebrew playbook's moves carry their own flag and belong to their playbook.
 */
export function isSendableMove(item) {
	return item?.type === "move" && !item.parent && !item.pack
		&& item.system?.moveType === "other" && !!item.flags?.[SYSTEM_ID]?.custom;
}

/** Every move the GM can send again, by name. */
export function sendableMoves(items = globalThis.game?.items) {
	return [...(items ?? [])].filter(isSendableMove)
		.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/**
 * Post a move for the table. `source` is a world Item or plain `{ name, system }` data (a one-off
 * that was never saved); `recipients` the characters it is for, none for everyone. GM only.
 *
 * @returns {Promise<ChatMessage|null>}
 */
export async function sendMoveToChat(source, { recipients = [] } = {}) {
	if (!game.user?.isGM) {
		ui.notifications?.warn?.(localize(`${KEY}.gmOnly`));
		return null;
	}
	const snapshot = sentMoveSnapshot(source?.toObject?.() ?? source, { recipients });
	return (await ChatMessage.create({
		content: sentMoveCardHtml(snapshot),
		// Named for the GM: a GM with no token speaks as their assigned actor, the GM Toolkit.
		speaker: { alias: game.user.name },
		flags: { [SYSTEM_ID]: { move: snapshot.name, [SENT_MOVE_FLAG]: snapshot } },
	})) ?? null;
}

/** Open the send window: on a saved move, at who it is for, or on a new one. */
export async function openSendMove(item = null) {
	if (!game.user?.isGM) return void ui.notifications?.warn?.(localize(`${KEY}.gmOnly`));
	const { CustomMoveDialog, sentMoveSaver } = await import("../actors/character/dialogs/CustomMoveDialog.js");
	new CustomMoveDialog(sentMoveSaver(), { item }).render(true);
}

/**
 * Ask which existing move a new one starts from: the GM's kept moves, then the book's. Resolves to
 * `{ name, system }` (sent-move-rules.js#startingMoveSeed), or null when the chooser was closed.
 */
export async function pickStartingMove() {
	const [{ FoundryPackStore }, { MOVE_DEFINITION_FIELDS }, { ITEMS_PACK }, { pickContentOption }] = await Promise.all([
		import("../actors/character/repositories/FoundryPackStore.js"),
		import("../actors/character/repositories/FoundryMoveRepository.js"),
		import("../system-id.js"),
		import("../dialogs/content-picker.js"),
	]);
	// The sheet's own index fields and the one more a seed reads: asked for by name, since an index
	// entry holds nothing that was not (utils/pack-index.js keeps the union).
	const store = new FoundryPackStore(ITEMS_PACK, [...MOVE_DEFINITION_FIELDS, "system.noXpOnMiss"]);
	const book = await store.filterEntries(isStartingBookMove);
	const { options, sources } = startingMoveChoices({ kept: sendableMoves().map(item => item.toObject()), book });
	if (!sources.size) {
		ui.notifications?.warn?.(localize(`${KEY}.startFrom.none`));
		return null;
	}
	const id = await pickContentOption({
		title: localize(`${KEY}.startFrom.title`),
		options,
		buttonLabel: localize(`${KEY}.startFrom.choose`),
		tabbed: true,
		// A playbook's page is some 28 rows and the kept moves' may be one. Tall enough for the ten
		// basic moves under the find box; the window's own cap (90vh) holds it on a short screen.
		height: 760,
		find: { label: localize(`${KEY}.startFrom.find`), none: localize(`${KEY}.startFrom.findNone`) },
	});
	return (id && sources.get(id)) || null;
}

/** Who has made this sent card's move, in log order. */
function rollsFrom(message) {
	return findSentMoveRolls(game.messages ?? [], message?.id, readRoll, made => {
		const id = made?.speaker?.actor ?? null;
		// The character's own name: a speaker's alias carries their epithet ("Bram the Heavy"). The
		// alias is for a card whose actor has since been deleted.
		return { id, name: game.actors?.get?.(id)?.name || made?.speaker?.alias || "" };
	});
}

/** The characters this client's user could make the move as, and can write. */
function rollersHere(snapshot) {
	const me = game.user ?? null;
	return sentMoveRollers(snapshot, {
		characters: partyInPlay().filter(actor => actor.isOwner),
		isGM: !!me?.isGM,
		plays: actor => playsCharacter(actor, me),
	});
}

/**
 * Draw a sent card's slot: who has made the move, and the button for a viewer who can. Dispatched
 * from stonetop.js renderChatMessageHTML; a no-op on any other card.
 */
export function wireSentMoveCard(message, html) {
	const sent = readSent(message);
	const slot = sent ? html?.querySelector?.(`.${SENT_MOVE_SLOT_CLASS}`) : null;
	// Plain text draws nothing in it, and asking who has made it reads the whole log.
	if (!slot || !sentMoveAct(sent.system)) return;
	const rolls = rollsFrom(message);
	const rollers = rollersHere(sent);
	slot.innerHTML = sentMoveSlotHtml(sent, { rolls, canMake: rollers.length > 0, again: allHaveMade(rollers, rolls) });
	slot.querySelector(`.${SENT_MOVE_BUTTON_CLASS}`)?.addEventListener("click", event => {
		event.preventDefault();
		makeSentMove(message, { shiftKey: event.shiftKey });
	});
}

/**
 * Which of `rollers` makes the move: the only one, else the one whose token this user controls,
 * else whoever they pick. Null when the picker was closed.
 */
async function pickRoller(rollers, snapshot) {
	if (rollers.length <= 1) return rollers[0] ?? null;
	const held = new Set((globalThis.canvas?.tokens?.controlled ?? []).map(token => token.actor?.id).filter(Boolean));
	const controlled = rollers.filter(actor => held.has(actor.id));
	if (controlled.length === 1) return controlled[0];
	const id = await pickPersonOnMap({
		options: rollers.map(actor => ({ id: actor.id, name: actor.name, actor })),
		title: format(`${KEY}.pickTitle`, { move: snapshot.name }),
		hint: localize(`${KEY}.pickHint`),
		icon: "fa-dice",
		buttonLabel: localize(`${KEY}.pickButton`),
		formatLabel: name => format(`${KEY}.pickButtonNamed`, { name }),
	});
	return id ? rollers.find(actor => actor.id === id) ?? null : null;
}

/**
 * Make a sent move as one of this user's characters: its roll through the character's own roll, or,
 * for a move that rolls nothing, its text as their card with the list tickable. A double click makes
 * it once.
 */
export async function makeSentMove(message, { shiftKey = false } = {}) {
	const sent = readSent(message);
	const act = sent ? sentMoveAct(sent.system) : null;
	if (!act || !message?.id) return;
	await onePress(message, "makeSentMove", async () => {
		try {
			const rollers = rollersHere(sent);
			if (!rollers.length) return void ui.notifications?.warn?.(localize(`${KEY}.notYours`));
			const actor = await pickRoller(rollers, sent);
			if (!actor) return;
			// Never saved: an Item in memory, with the character as its parent, is all a roll reads.
			const item = new Item.implementation(sentMoveItemData(sent, foundry.utils.randomID(16)), { parent: actor });
			const messageFlags = { [SYSTEM_ID]: { [SENT_MOVE_ROLL_FLAG]: { to: message.id } } };
			if (act === "make") await item.roll({ descriptionOnly: true, messageFlags });
			else if (typeof actor.sheet?.rollBorrowedMove === "function") await actor.sheet.rollBorrowedMove(item, { shiftKey, messageFlags });
			// A sheet that is not ours: the plain roll, without the sheet's prompts.
			else await item.roll({ messageFlags });
		} catch (err) {
			console.error("Stonetop | could not make that move:", err);
			ui.notifications?.error?.(localize(`${KEY}.failed`));
		}
	});
}

/**
 * On every client: a card made from a sent card (or one deleted) redraws the sent card, which names
 * who has made it. Registered once, at module scope in stonetop.js.
 */
export function registerSentMoveHooks() {
	const redrawSent = made => redrawAnsweredCard(readRoll(made));
	Hooks.on("createChatMessage", redrawSent);
	Hooks.on("deleteChatMessage", redrawSent);
}

/** "Send to Chat" on a sendable move's row in the Items sidebar. GM only. */
export function sentMoveMenuEntries() {
	return [contextMenuEntry({
		label: `${KEY}.menuSend`,
		icon: "fa-solid fa-paper-plane",
		visible: target => !!globalThis.game?.user?.isGM && isSendableMove(itemOfSidebarRow(target)),
		run: target => openSendMove(itemOfSidebarRow(target)),
	})];
}

export function registerSentMoveMenu() {
	Hooks.on("getItemContextOptions", (_directory, options) => options.push(...sentMoveMenuEntries()));
}
