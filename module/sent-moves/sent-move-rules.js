// A MOVE SENT TO CHAT: the GM writes (or picks) a move and posts it for the table, and whoever it is
// for makes it from the card, as their own character. These are the rules and every word;
// sent-move-flow.js is the Foundry half.
//
// THE CARD CARRIES ITS OWN COPY of the move (`flags.<system>.sentMove`), so it reads the same after
// the saved move is edited or deleted, a one-off needs no Item at all, and a player needs no right to
// read the GM's Item.
//
// A PLAYER CANNOT WRITE THE GM'S CARD (Foundry: its author or a GM), so making the move posts a card
// of the player's own, stamped with the sent card's id (`sentMoveRoll.to`): the roll, or for a move
// that rolls nothing but offers a list, its text with the list tickable. The sent card reads who has
// made it off the log each time it is drawn.

import { SYSTEM_ID } from "../system-id.js";
import { format, localize } from "../utils/i18n.js";
import { cardButtonFace, moveChatCard, pickableMoveDescription } from "../utils/chat.js";
import { moveCardBody, proseTierKeys } from "../utils/move-tiers.js";
import { TIER_KEYS } from "../utils/move-results.js";
import { CUSTOM_MOVE_ROLL_TYPES, normalizeRollType, rollTypeLabel, STAT_KEYS } from "../utils/roll-types.js";
import { escHtml, joinNames } from "../utils/strings.js";

const KEY = "stonetop.sentMove";

/** On the sent card: the move's copy, and who it is for. */
export const SENT_MOVE_FLAG = "sentMove";
/** On a card posted from it: `{ to: <the sent card's id> }`. */
export const SENT_MOVE_ROLL_FLAG = "sentMoveRoll";
/** The slot wireSentMoveCard draws the status line and the button into. */
export const SENT_MOVE_SLOT_CLASS = "stonetop-sent-move";
export const SENT_MOVE_BUTTON_CLASS = "stonetop-sent-move-make";

/** The parts of a move the send window shows, writes back to a kept move, and puts on the card. */
export const SENT_MOVE_FIELDS = ["description", "rollType", "moveResults", "noXpOnMiss"];

/**
 * What a card keeps of a move: SENT_MOVE_FIELDS, each made safe to store. `source` is plain item data (`item.toObject()`), `recipients` the
 * characters it is for (none: everyone), names beside ids so the card outlives a renamed or deleted actor.
 */
export function sentMoveSnapshot(source, { recipients = [] } = {}) {
	const sys = source?.system ?? {};
	return {
		name: String(source?.name ?? "").trim() || localize(`${KEY}.unnamed`),
		system: {
			description: String(sys.description ?? ""),
			rollType: normalizeRollType(sys.rollType),
			moveResults: sys.moveResults ? structuredClone(sys.moveResults) : null,
			noXpOnMiss: !!sys.noXpOnMiss,
		},
		for: (recipients ?? []).filter(r => r?.id).map(r => ({ id: r.id, name: String(r.name ?? "") })),
	};
}

/**
 * The move as item data, for the unsaved Item a character rolls it through. Flagged as a custom move,
 * so one named like a book move acts as itself (owns-move.js#bookMoveName).
 */
export function sentMoveItemData(snapshot, id) {
	return {
		_id: id,
		name: snapshot?.name ?? "",
		type: "move",
		system: { moveType: "other", ...snapshot?.system },
		flags: { [SYSTEM_ID]: { custom: true } },
	};
}

/**
 * What the card's button does: "roll" for a move with a roll, "make" for one that rolls nothing but
 * prints a list to pick from (posted as the player's own card, the only one they can tick), null
 * for plain text, which the sent card already says in full.
 */
export function sentMoveAct(system) {
	if (normalizeRollType(system?.rollType)) return "roll";
	const text = String(system?.description ?? "");
	return pickableMoveDescription(text) !== text ? "make" : null;
}

/** The button's words. `again` once every character this user could make it as has made it. */
export function sentMoveButtonLabel(system, { again = false, act = sentMoveAct(system) } = {}) {
	if (act === "make") return localize(`${KEY}.${again ? "makeAgain" : "make"}`);
	if (act !== "roll") return "";
	const rollType = normalizeRollType(system?.rollType);
	if (rollType === "ask") return localize(`${KEY}.${again ? "rollAgain" : "roll"}`);
	return format(`${KEY}.${again ? "rollStatAgain" : "rollStat"}`, { stat: rollTypeLabel(rollType) });
}

/** The roll a saved move's row names, as the Moves tab's chip does: "+DEX", "+ANY", or "No roll". */
export function sentMoveRollChip(system) {
	const rollType = normalizeRollType(system?.rollType);
	return rollType ? `+${rollTypeLabel(rollType)}` : localize(`${KEY}.chipNoRoll`);
}

// ── A new move started from one that exists ──────────────────────────────────────────────────────
// The send window can fill itself in from a move the GM kept or one of the book's, to be changed
// there. What it takes is a COPY of the same four fields a card carries; the move copied is never
// written to.
//
// A BOOK MOVE SAYS MOST RESULTS TWICE: in its text, and shorter in its stored results, for the roll
// card. Every card reads a result from the text where the text gives it (move-tiers.js
// #proseTierKeys), so a box filled from the stored one would take edits no card shows. The copy
// leaves those boxes empty: the text is the one place such a result is changed.

/** The book's moves offered, by `system.moveType`, in the chooser's order. A playbook's follow, by playbook. */
const START_FROM_GROUPS = [
	{ type: "basic", label: "groupBasic", icon: "fa-dice-d6" },
	{ type: "special", label: "groupSpecial", icon: "fa-star" },
	{ type: "expedition", label: "groupExpedition", icon: "fa-person-hiking" },
	{ type: "homefront", label: "groupHomefront", icon: "fa-house-chimney" },
	{ type: "follower", label: "groupFollower", icon: "fa-people-group" },
];
const PLAYBOOK_MOVE = "playbook";
/** What a book move's row id opens with in the chooser; a kept move's opens with "kept". */
const BOOK_ROW = "book";

/** Whether a pack move is one the chooser offers: not gear (a `move` too), not an insert's. */
export function isStartingBookMove(entry) {
	const type = entry?.system?.moveType;
	return entry?.type === "move" && (type === PLAYBOOK_MOVE || START_FROM_GROUPS.some(g => g.type === type));
}

/** A copy of a move's results without the rungs in `stated`; null once none of them says anything. */
function resultsWithout(moveResults, stated) {
	if (!moveResults) return null;
	const left = structuredClone(moveResults);
	if (!stated.length) return left;
	for (const key of stated) delete left[key];
	return TIER_KEYS.some(key => String(left[key]?.value ?? "").trim()) ? left : null;
}

/**
 * Whether a book move's text rolls something no character has: "roll +Defenses", "roll +nothing". The
 * pack stores those as "ask", the same as a move where the player does pick a stat (Defy Danger's
 * "+STR...", Struggle as One's "+STAT"), so only the text tells them apart.
 */
function rollsNoCharacterStat(description) {
	const named = /\brolls?\s+\+([a-z]+)/i.exec(description)?.[1]?.toLowerCase();
	return !!named && named !== "stat" && !STAT_KEYS.includes(named);
}

/**
 * What a new move takes from an existing one: its name and SENT_MOVE_FIELDS. A roll the move editor
 * cannot offer (the Destined's Omens, a steading's Defenses) is left off, as the editor would draw it.
 *
 * @param {object}  source       plain item data
 * @param {object}  [how]
 * @param {boolean} [how.book]   one of the book's: the results its text gives are left out of its
 *                               stored ones (see above), and an "ask" its text contradicts is no
 *                               roll. A kept move is copied as the GM wrote it.
 */
export function startingMoveSeed(source, { book = false } = {}) {
	const sys = source?.system ?? {};
	const rollType = normalizeRollType(sys.rollType);
	const description = String(sys.description ?? "");
	const offered = CUSTOM_MOVE_ROLL_TYPES.includes(rollType)
		&& !(book && rollType === "ask" && rollsNoCharacterStat(description));
	return {
		name: String(source?.name ?? "").trim(),
		system: {
			description,
			rollType: offered ? rollType : null,
			moveResults: resultsWithout(sys.moveResults, book ? proseTierKeys(description, sys.moveResults) : []),
			noXpOnMiss: !!sys.noXpOnMiss,
		},
	};
}

/**
 * The chooser's rows (dialogs/content-picker.js#pickContentOption, tabbed: a page per heading) and
 * the seed behind each row's id. `kept` and `book` are plain item data; a group with nothing in it
 * is left out.
 *
 * @returns {{ options: object[], sources: Map<string, object> }}
 */
export function startingMoveChoices({ kept = [], book = [] } = {}) {
	const options = [];
	const sources = new Map();
	const group = (heading, icon, prefix, moves) => {
		if (!moves.length) return;
		options.push({ heading, icon });
		for (const move of [...moves].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
			const id = `${prefix}:${move._id ?? move.id}`;
			const seed = startingMoveSeed(move, { book: prefix === BOOK_ROW });
			sources.set(id, seed);
			options.push({
				id,
				label: seed.name,
				icon: seed.system.rollType ? "fa-dice" : "fa-feather-pointed",
				hint: seed.system.rollType
					? format(`${KEY}.startFrom.rolls`, { roll: sentMoveRollChip(seed.system) })
					: localize(`${KEY}.chipNoRoll`),
			});
		}
	};
	group(localize(`${KEY}.startFrom.groupKept`), "fa-bookmark", "kept", kept);
	const ofType = type => book.filter(move => move?.system?.moveType === type);
	for (const g of START_FROM_GROUPS) group(localize(`${KEY}.startFrom.${g.label}`), g.icon, BOOK_ROW, ofType(g.type));
	const playbookMoves = ofType(PLAYBOOK_MOVE).filter(move => move.system.playbook);
	for (const playbook of [...new Set(playbookMoves.map(move => move.system.playbook))].sort((a, b) => a.localeCompare(b))) {
		group(playbook, "fa-book-open", BOOK_ROW, playbookMoves.filter(move => move.system.playbook === playbook));
	}
	return { options, sources };
}

/**
 * The characters this user could make the move as: those it is for (all of them, when it names
 * none) that they play, or every one of those for a GM, who may roll for an absent player.
 *
 * @param {object} snapshot
 * @param {object} who
 * @param {object[]} who.characters  the characters in play
 * @param {boolean}  who.isGM
 * @param {Function} who.plays       whether this user plays a character
 */
export function sentMoveRollers(snapshot, { characters = [], isGM = false, plays = () => false } = {}) {
	const named = new Set((snapshot?.for ?? []).map(r => r.id));
	return characters.filter(c => (!named.size || named.has(c.id)) && (isGM || plays(c)));
}

/**
 * Who posted a card from a sent card, in log order: `[{ id, name }]`, once per card.
 * `read` returns a message's sentMoveRoll flag; `who` its speaker's `{ id, name }`.
 */
export function findSentMoveRolls(messages, sentId, read, who) {
	const rolls = [];
	if (!sentId) return rolls;
	// Walked in place, as pc-ask-rules.js#findPcAnswer does: this runs every time a sent card is drawn.
	for (const message of messages ?? []) if (read(message)?.to === sentId) rolls.push(who(message));
	return rolls;
}

/** Whether every character in `rollers` has already made the move (and there is at least one). */
export function allHaveMade(rollers, rolls) {
	const made = new Set(rolls.map(r => r.id).filter(Boolean));
	return rollers.length > 0 && rollers.every(c => made.has(c.id));
}

/** The line that says who the move is for; "" for everyone. */
function forLine(snapshot) {
	const names = (snapshot?.for ?? []).map(r => r.name).filter(Boolean);
	return names.length ? format(`${KEY}.for`, { names: joinNames(names) }) : "";
}

/** The sent card, with an empty slot for the status line and the button (drawn per viewer). */
export function sentMoveCardHtml(snapshot) {
	const whom = forLine(snapshot);
	const lead = whom ? `<p class="stonetop-sent-move-for">${escHtml(whom)}</p>` : "";
	// The list stays prose here: it is ticked on the card of whoever makes the move.
	const body = moveCardBody(snapshot?.system?.description ?? "", snapshot?.system?.moveResults ?? null, { pickable: false });
	return moveChatCard(snapshot?.name ?? "", lead + body, { actions: `<div class="${SENT_MOVE_SLOT_CLASS}"></div>` });
}

/**
 * The slot's markup for one viewer: who has made the move so far, and the button for a viewer who
 * can make it. Names are each named once, in the order they first made it.
 */
export function sentMoveSlotHtml(snapshot, { rolls = [], canMake = false, again = false } = {}) {
	const act = sentMoveAct(snapshot?.system);
	if (!act) return "";
	const names = [...new Set(rolls.map(r => r.name).filter(Boolean))];
	const status = names.length
		? `<p class="stonetop-sent-move-made">${escHtml(format(`${KEY}.${act === "roll" ? "rolledBy" : "madeBy"}`, { names: joinNames(names) }))}</p>`
		: "";
	const icon = act === "roll" ? "fa-dice" : "fa-hand-point-up";
	const button = canMake
		? `<div class="card-buttons stonetop-roll-actions"><button type="button" class="${SENT_MOVE_BUTTON_CLASS}">`
			+ `${cardButtonFace(icon, sentMoveButtonLabel(snapshot.system, { again, act }))}</button></div>`
		: "";
	return status + button;
}
