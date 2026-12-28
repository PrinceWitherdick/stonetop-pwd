/**
 * The rule cards shown while the game is paused (pause-overlay.js): which there are, and their words.
 *
 * A move card prints the move's own text out of the items pack's index, the same rows the character
 * sheet's basic moves are read from (FoundryMoveRepository#getBasicMoves), so a card and the sheet
 * cannot disagree. The other three say what no single move does, in the language file.
 *
 * Guarded by tests/pause-rules/pause-cards.test.js, which also holds every move name below to a
 * move in packs/src, so a rename there cannot quietly drop a card.
 */
import { ITEMS_PACK } from "../system-id.js";
import { localize } from "../utils/i18n.js";
import { ensurePackIndex } from "../utils/pack-index.js";

/**
 * The cards. The order is only the order they are read in here: pause-deck.js shuffles them.
 *
 * `move` + `moveType` name a move in the items pack. Both, because a playbook or a follower may
 * carry a move of the same name as a basic one.
 *
 * `titleKey` + `textKey` are a card in our own words. Book I pages: `rolls` p.40, `debilities`
 * p.52 and pp.241-242 (the sentence the debility tooltip already carries, so there is one copy),
 * `harm` pp.52-53 and p.238.
 */
export const PAUSE_CARDS = Object.freeze([
	{ id: "rolls", titleKey: "stonetop.pauseRules.cards.rolls.title", textKey: "stonetop.pauseRules.cards.rolls.text" },
	{ id: "defyDanger", move: "Defy Danger", moveType: "basic" },
	{ id: "clash", move: "Clash", moveType: "basic" },
	{ id: "letFly", move: "Let Fly", moveType: "basic" },
	{ id: "defend", move: "Defend", moveType: "basic" },
	{ id: "knowThings", move: "Know Things", moveType: "basic" },
	{ id: "seekInsight", move: "Seek Insight", moveType: "basic" },
	{ id: "persuadeNpcs", move: "Persuade (vs. NPCs)", moveType: "basic" },
	{ id: "persuadePcs", move: "Persuade (vs. PCs)", moveType: "basic" },
	{ id: "aid", move: "Aid", moveType: "basic" },
	{ id: "interfere", move: "Interfere", moveType: "basic" },
	{ id: "advantage", move: "Advantage & Disadvantage", moveType: "special" },
	{ id: "burnBrightly", move: "Burn Brightly", moveType: "special" },
	{ id: "debilities", titleKey: "stonetop.pauseRules.cards.debilities.title", textKey: "stonetop.debilities.tooltip" },
	{ id: "harm", titleKey: "stonetop.pauseRules.cards.harm.title", textKey: "stonetop.pauseRules.cards.harm.text" },
	{ id: "deathsDoor", move: "Death's Door", moveType: "special" },
]);

/** The index fields a move card reads. Both are among the sheet's own (MOVE_DEFINITION_FIELDS), so the pack's index is not widened. */
const MOVE_FIELDS = Object.freeze(["system.moveType", "system.description"]);

/** @type {Map<string, string>} Each move card's id to its move's description, once read. */
const moveText = new Map();

/**
 * Read the move cards' text out of the items pack, once the world is up. Never throws: a pack that
 * cannot be read (hidden from players by the GM, say) leaves the cards in our own words.
 * @returns {Promise<void>}
 */
export async function loadMoveCards() {
	try {
		const pack = await ensurePackIndex(ITEMS_PACK, MOVE_FIELDS);
		if (!pack) return;
		for (const card of PAUSE_CARDS) {
			if (!card.move) continue;
			const entry = pack.index.find(e => e.name === card.move && e.system?.moveType === card.moveType);
			const text = entry?.system?.description;
			if (typeof text === "string" && text.trim()) moveText.set(card.id, text);
		}
	} catch {
		// No move cards this session.
	}
}

/** A key's words, or "" where the language file has none (localize answers the key itself). */
function wordsAt(key) {
	const words = localize(key);
	return words && words !== key ? words : "";
}

/**
 * The cards with words to show now.
 * @returns {{id: string, title: string, html: string}[]}
 */
export function pauseCards() {
	const cards = [];
	for (const card of PAUSE_CARDS) {
		const title = card.move ?? wordsAt(card.titleKey);
		const html = card.move ? moveText.get(card.id) : wordsAt(card.textKey);
		if (title && html) cards.push({ id: card.id, title, html });
	}
	return cards;
}

/** The elements a card's words may keep, and what each is written as. Anything else is unwrapped to its words. */
const KEPT = Object.freeze({ P: "p", UL: "ul", OL: "ol", LI: "li", STRONG: "strong", B: "strong", EM: "em", I: "em", BR: "br" });

/** Elements whose contents are not words. */
const DROPPED = new Set(["SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "OBJECT"]);

const BLOCKS = new Set(["P", "UL", "OL"]);

/** The class of a list made from a run of continuation lines, which the stylesheet sets in two columns. */
export const OPTIONS_CLASS = "stonetop-pause-rules-options";

/** A paragraph that goes on from the sentence before it: Defy Danger's "... +STR to power through or test your might". */
const GOES_ON = /^\s*(?:\.{3}|\u2026)/;

/**
 * A run of two or more such paragraphs, gathered into one list with the words untouched. Six
 * paragraphs each with a paragraph's space under it made Defy Danger and Interfere the tallest
 * cards by a third, and the band is as tall as the tallest for every card.
 */
function gatherOptions(doc, blocks) {
	const out = [];
	let run = [];
	const close = () => {
		if (run.length > 1) {
			const list = doc.createElement("ul");
			list.className = OPTIONS_CLASS;
			for (const para of run) {
				const item = doc.createElement("li");
				item.append(...para.childNodes);
				list.append(item);
			}
			out.push(list);
		} else {
			out.push(...run);
		}
		run = [];
	};
	for (const block of blocks) {
		if (block.tagName === "P" && GOES_ON.test(block.textContent)) {
			run.push(block);
		} else {
			close();
			out.push(block);
		}
	}
	close();
	return out;
}

function copyWords(doc, target, source) {
	for (const node of source.childNodes) {
		if (node.nodeType === 3) {
			target.append(doc.createTextNode(node.nodeValue));
		} else if (node.nodeType === 1 && !DROPPED.has(node.tagName)) {
			const tag = KEPT[node.tagName];
			if (!tag) {
				copyWords(doc, target, node);
				continue;
			}
			const kept = doc.createElement(tag);
			copyWords(doc, kept, node);
			target.append(kept);
		}
	}
}

/**
 * A card's words as elements, rebuilt from its HTML by an allow-list: paragraphs, lists, bold and
 * italic, with no attribute carried over and every word set as text. Never `innerHTML`: a GM can
 * unlock the pack and write anything into a move's description, and it would run on every screen.
 * Words outside any paragraph or list are gathered into paragraphs of their own, and a run of
 * continuation lines into a list (gatherOptions), the one element here that carries a class.
 *
 * @param {string} html
 * @param {Document} [doc]
 * @returns {Node[]}
 */
export function cardBody(html, doc = globalThis.document) {
	const parsed = new DOMParser().parseFromString(String(html ?? ""), "text/html");
	const holder = doc.createElement("div");
	copyWords(doc, holder, parsed.body);
	const blocks = [];
	let loose = null;
	for (const node of [...holder.childNodes]) {
		if (node.nodeType === 1 && BLOCKS.has(node.tagName)) {
			loose = null;
			blocks.push(node);
		} else if (loose || node.nodeType === 1 || node.nodeValue.trim()) {
			if (!loose) blocks.push(loose = doc.createElement("p"));
			loose.append(node);
		}
	}
	return gatherOptions(doc, blocks);
}

/** Test seam: forget the moves read. */
export function _resetMoveCards() {
	moveText.clear();
}
