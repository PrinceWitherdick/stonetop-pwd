/**
 * While the game is paused, the basic rules are shown on the Game Paused band, one card at a time,
 * changing slowly (pause-deck.js says which is up; pause-cards.js holds their words).
 *
 * The panel is a band of its own with the pause caption at its head, put in front of core's
 * `#pause`, which the stylesheet hides while this is up: core empties its banner each time it draws
 * it, so nothing of ours can live inside it, and its pulse would swell words being read.
 *
 * Every card is in the panel at once, stacked in one grid cell with only the one up showing, so the
 * band is as tall as the longest card at any window width and text size and never changes height.
 *
 * A click on the card brings the next, and the pointer resting on it keeps it up, each on this
 * screen alone. It takes no focus and is not a live region: a card read out every 45 seconds would
 * be noise. Guarded by tests/pause-rules/pause-overlay.test.js and tests/styles/pause-overlay.test.js.
 */
import { isPauseRulesShown, PAUSE_RULES_SWITCH_HOOK } from "../settings.js";
import { SYSTEM_ID } from "../system-id.js";
import { serverNow } from "../utils/foundry-compat.js";
import { localize } from "../utils/i18n.js";
import { prefersReducedMotion } from "../utils/reduced-motion.js";
import { cardBody, loadMoveCards, pauseCards } from "./pause-cards.js";
import { cardFor, firstTurn, nextTurn, untilNextTurn } from "./pause-deck.js";

/** The panel's element id. */
export const PAUSE_RULES_ID = "stonetop-pause-rules";

/** How long a card takes to fade out, and the next to fade in, as the stylesheet's transition runs it. */
export const FADE_MS = 1200;

/** How long it takes after a click, which asked for the next one now (the stylesheet's `.is-quick`). */
export const QUICK_FADE_MS = 200;

/** The least time a card stays once the pointer leaves it, so brushing off it does not take it away. */
export const LET_GO_MS = 2000;

/** @type {HTMLElement|null} The panel while it is up. */
let panel = null;

/** @type {Map<string, HTMLElement>} Each card's element, by its id. */
let rules = new Map();

/** The turn whose card is up. */
let turn = 0;

/** Whether the pointer rests on the card, which keeps it up. */
let held = false;

/** Whether the moves have been asked of the pack, read or not. Until then the deck would be short. */
let loaded = false;

/** @type {ReturnType<typeof setTimeout>|undefined} The wait for the next card, or for the last to fade. */
let timer;

/** Whether the rules belong on this screen now. A stream's page has no pause banner to stand in for. */
function wanted() {
	const game = globalThis.game;
	return loaded && Boolean(game?.ready && game.paused) && (game.view ?? "game") === "game" && isPauseRulesShown();
}

/** The ids of the cards in the panel, in the order they were built: what the deck is dealt from. */
const ids = () => [...rules.keys()];

/** Whether the card up is on its way out, with the next to follow. */
const isLeaving = () => panel.classList.contains("is-fading");

/**
 * Wait for the card's turn to be over, unless it is held.
 * @param {number} [least] The least time to wait, in milliseconds.
 */
function waitItsTurn(least = 0) {
	clearTimeout(timer);
	if (!held) timer = setTimeout(() => turnOver(), Math.max(least, untilNextTurn(turn, serverNow())));
}

/** Show the turn's card, and only it. */
function deal() {
	const id = cardFor(turn, ids());
	for (const [cardId, el] of rules) {
		const up = cardId === id;
		el.classList.toggle("is-up", up);
		// The cards not up still hold the band open, so they stay in the page: kept from a screen reader here.
		if (up) el.removeAttribute("aria-hidden");
		else el.setAttribute("aria-hidden", "true");
	}
	panel.classList.remove("is-fading");
	waitItsTurn();
}

/**
 * Fade the card out, and deal the next.
 * @param {boolean} [clicked] Whether it was asked for, rather than its turn being over.
 */
function turnOver(clicked = false) {
	turn = nextTurn(turn, serverNow(), ids());
	// Asked on each change, not once: a reader can switch Reduce Motion on while the game is paused.
	if (prefersReducedMotion()) return deal();
	panel.classList.toggle("is-quick", clicked);
	panel.classList.add("is-fading");
	timer = setTimeout(deal, clicked ? QUICK_FADE_MS : FADE_MS);
}

/** A click on the card brings the next. One already on its way out is left to go. */
function onClick() {
	if (!panel || isLeaving()) return;
	clearTimeout(timer);
	turnOver(true);
}

/**
 * The pointer coming to rest on the card, or leaving it. One already on its way out goes, and the next is held.
 * @param {boolean} holding
 */
function hold(holding) {
	held = holding;
	if (panel && !isLeaving()) waitItsTurn(LET_GO_MS);
}

/** Take the rules down. */
function takeDown() {
	clearTimeout(timer);
	panel?.remove();
	panel = null;
	rules = new Map();
	held = false;
}

/** One card: its heading and its words. */
function buildRule(card) {
	const rule = document.createElement("section");
	rule.className = "stonetop-pause-rules-rule";
	rule.setAttribute("aria-hidden", "true");
	const title = document.createElement("h3");
	title.className = "stonetop-pause-rules-title";
	title.textContent = card.title;
	const words = document.createElement("div");
	words.className = "stonetop-pause-rules-words";
	words.append(...cardBody(card.html));
	rule.append(title, words);
	return rule;
}

/** Put the rules up while the game is paused, and take them down once it is not. Safe to call at any time. */
export function showPauseRules() {
	const cards = wanted() ? pauseCards() : [];
	if (!cards.length) return takeDown();
	if (panel) return;

	panel = document.createElement("aside");
	panel.id = PAUSE_RULES_ID;
	panel.className = "stonetop-pause-rules";
	const caption = document.createElement("div");
	caption.className = "stonetop-pause-rules-caption";
	// Core's own words, so the band and the banner it stands in for say the same in any language.
	caption.textContent = localize("GAME.Paused");
	const card = document.createElement("div");
	card.className = "stonetop-pause-rules-card";
	const deck = document.createElement("div");
	deck.className = "stonetop-pause-rules-deck";
	for (const each of cards) {
		const rule = buildRule(each);
		rules.set(each.id, rule);
		deck.append(rule);
	}
	const next = document.createElement("p");
	next.className = "stonetop-pause-rules-next";
	next.textContent = localize("stonetop.pauseRules.next");
	card.append(deck, next);
	card.addEventListener("click", onClick);
	card.addEventListener("pointerenter", () => hold(true));
	card.addEventListener("pointerleave", () => hold(false));
	panel.append(caption, card);

	// In front of core's banner on the page, which is what lets the stylesheet hide that while this is up.
	const banner = document.getElementById("pause");
	if (banner) banner.before(panel);
	else document.body.append(panel);

	turn = firstTurn(serverNow());
	// Drawn once with no card up, so the first fades in as the rest do.
	panel.getBoundingClientRect();
	deal();
}

/** Follow the pause, the world coming up, the GM's switch and the reader's own. Called once as the system loads. */
export function registerPauseRules() {
	Hooks.on("pauseGame", () => showPauseRules());
	// A world can load already paused, and the moves are not read until it is up.
	Hooks.once("ready", async () => {
		// Never rejects: a pack that cannot be read leaves the cards in our own words.
		await loadMoveCards();
		loaded = true;
		showPauseRules();
		// A player whose canvas is off never hears `pauseGame` for a pause: core's handler for the
		// GM's word throws first (v14.363 togglePause reads `canvas.tokens`), after it has set
		// `game.paused` and before it draws its own banner. So the socket's word is heard here too,
		// and the question asked once core's handler has had its turn. `onAny` listeners run first.
		globalThis.game?.socket?.onAny?.(event => {
			if (event === "pause") setTimeout(showPauseRules, 0);
		});
	});
	// The GM's switch for the whole table, which settings.js announces on every client.
	Hooks.on(PAUSE_RULES_SWITCH_HOOK, () => showPauseRules());
	// The per-browser switch, which core announces by key.
	Hooks.on("clientSettingChanged", key => {
		if (String(key ?? "") === `${SYSTEM_ID}.pauseRules`) showPauseRules();
	});
}

/** Test seam: take the panel down and forget that the moves were read. */
export function _resetPauseRules({ movesRead = false } = {}) {
	takeDown();
	loaded = movesRead;
}
