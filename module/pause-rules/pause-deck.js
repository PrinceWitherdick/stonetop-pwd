/**
 * Which rule card is up while the game is paused (pause-overlay.js), and for how long.
 *
 * Every client works the card out from the time of day, so the whole table reads the same rule at
 * once, whoever joined late, and nothing is sent between them. The cards are shuffled into a deck,
 * dealt to its end, and shuffled again; the shuffle is seeded by which deck it is, so every client
 * shuffles alike. Someone who clicks for the next card is ahead until the table catches up, and
 * someone who holds a card by pointing at it rejoins the table on letting go.
 *
 * Pure, so the dealing is tested without Foundry: tests/pause-rules/pause-deck.test.js.
 */

/** How long each card is up, in milliseconds: the longest move (Let Fly) read once, unhurried. */
export const CARD_MS = 45_000;

/** The least time the first card of a pause is up. With less of its turn left, the next is shown early instead. */
export const FIRST_CARD_MS = 12_000;

/** The longest a card nobody holds is up. Longer than a turn, so the table catches up with someone who clicked ahead. */
export const LONGEST_MS = 2 * CARD_MS;

/** @param {number} now The time of day. @returns {number} The turn whose card is up. */
export const turnAt = now => Math.floor(now / CARD_MS);

/** @param {number} now The time of day as the game is paused. @returns {number} The turn to open on. */
export const firstTurn = now => turnAt(now + FIRST_CARD_MS);

/** @param {number} turn The turn up now. @param {number} now @returns {number} How long until the next, in milliseconds. */
export const untilNextTurn = (turn, now) => Math.min(LONGEST_MS, Math.max(0, ((turn + 1) * CARD_MS) - now));

/** A 32-bit hash of a seed (FNV-1a). */
function hashSeed(seed) {
	let hash = 2166136261;
	for (const char of String(seed)) {
		hash ^= char.codePointAt(0);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

/**
 * One deck, shuffled the same way on every client (mulberry32 driving a Fisher-Yates).
 * Never `Math.random`: two clients would deal different cards.
 * @param {string[]} cards
 * @param {number} deck Which deck, counted from the start of time.
 * @returns {string[]}
 */
function shuffled(cards, deck) {
	let state = hashSeed(`pause-${deck}`) | 0;
	const float = () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const order = [...cards];
	for (let index = order.length - 1; index > 0; index--) {
		const swap = Math.floor(float() * (index + 1));
		[order[index], order[swap]] = [order[swap], order[index]];
	}
	return order;
}

/**
 * The card for a turn.
 * @param {number} turn From turnAt.
 * @param {string[]} cards The ids of the cards with words to show.
 * @returns {string|null} Null with no cards.
 */
export function cardFor(turn, cards) {
	if (!cards?.length) return null;
	const deck = Math.floor(turn / cards.length);
	const order = shuffled(cards, deck);
	// The last card of one deck is not dealt again as the first of the next. Of two cards, swapping would only move the repeat.
	if (cards.length > 2 && order[0] === shuffled(cards, deck - 1).at(-1)) [order[0], order[1]] = [order[1], order[0]];
	return order[turn - (deck * cards.length)];
}

/**
 * The turn that follows one, by the clock: the table's own, for a card held or a page left in the
 * background while turns went by. Should the table have come round to the very card that was up,
 * the one after it.
 * @param {number} turn The turn up now.
 * @param {number} now
 * @param {string[]} cards The ids of the cards with words to show.
 * @returns {number}
 */
export function nextTurn(turn, now, cards) {
	const next = Math.max(turn + 1, turnAt(now));
	return cardFor(next, cards) === cardFor(turn, cards) ? next + 1 : next;
}
