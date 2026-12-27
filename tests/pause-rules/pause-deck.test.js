import { describe, it, expect } from "vitest";
import {
	CARD_MS, FIRST_CARD_MS, LONGEST_MS, turnAt, firstTurn, untilNextTurn, cardFor, nextTurn,
} from "../../module/pause-rules/pause-deck.js";

// Which rule card is up while the game is paused (module/pause-rules/pause-deck.js). Nothing is
// sent between clients: each works the card out from the time of day, so everything here has to
// be a pure function of the clock and the list of cards, or two screens would show two rules.

const CARDS = ["a", "b", "c", "d", "e", "f", "g"];

describe("the turn", () => {
	it("changes every CARD_MS, on the same boundaries for everyone", () => {
		expect(turnAt(0)).toBe(0);
		expect(turnAt(CARD_MS - 1)).toBe(0);
		expect(turnAt(CARD_MS)).toBe(1);
		expect(turnAt(10 * CARD_MS + 5)).toBe(10);
	});

	it("opens a pause on the next card when the one up has under FIRST_CARD_MS left", () => {
		const start = 100 * CARD_MS;
		expect(firstTurn(start)).toBe(100);
		expect(firstTurn(start + CARD_MS - FIRST_CARD_MS - 1)).toBe(100);
		expect(firstTurn(start + CARD_MS - FIRST_CARD_MS)).toBe(101);
	});

	it("waits out what is left of a turn, and no longer than LONGEST_MS for one clicked far ahead", () => {
		const start = 100 * CARD_MS;
		expect(untilNextTurn(100, start + 1000)).toBe(CARD_MS - 1000);
		expect(untilNextTurn(100, start + 2 * CARD_MS)).toBe(0);
		expect(untilNextTurn(105, start)).toBe(LONGEST_MS);
	});
});

describe("cardFor", () => {
	it("deals nothing from no cards", () => {
		expect(cardFor(3, [])).toBeNull();
		expect(cardFor(3, undefined)).toBeNull();
	});

	it("gives the same card for the same turn, every time it is asked", () => {
		for (let turn = 5000; turn < 5050; turn++) expect(cardFor(turn, CARDS)).toBe(cardFor(turn, [...CARDS]));
	});

	it("deals every card once before any comes round again", () => {
		for (let deck = 700; deck < 720; deck++) {
			const dealt = CARDS.map((_, index) => cardFor(deck * CARDS.length + index, CARDS));
			expect([...dealt].sort()).toEqual(CARDS);
		}
	});

	it("shuffles each deck its own way", () => {
		const orders = new Set();
		for (let deck = 700; deck < 720; deck++) {
			orders.add(CARDS.map((_, index) => cardFor(deck * CARDS.length + index, CARDS)).join(""));
		}
		expect(orders.size).toBeGreaterThan(10);
	});

	it("never deals the same card twice running, across the end of a deck too", () => {
		for (let turn = 7000; turn < 7000 + 60 * CARDS.length; turn++) {
			expect(cardFor(turn + 1, CARDS), `turn ${turn}`).not.toBe(cardFor(turn, CARDS));
		}
	});

	it("deals a single card over and over", () => {
		expect(cardFor(41, ["only"])).toBe("only");
		expect(cardFor(42, ["only"])).toBe("only");
	});
});

describe("nextTurn", () => {
	it("is the turn after, while the clock has not passed it", () => {
		const now = 200 * CARD_MS + 10;
		expect(nextTurn(200, now, CARDS)).toBe(201);
	});

	it("rejoins the table's turn for a card held while turns went by", () => {
		const now = 230 * CARD_MS + 10;
		const next = nextTurn(200, now, CARDS);
		expect(next === 230 || next === 231).toBe(true);
		expect(cardFor(next, CARDS)).not.toBe(cardFor(200, CARDS));
	});

	it("skips the table's card when it is the very one that was up", () => {
		// Find a held turn and a later one that deal the same card.
		const held = 300;
		let later = held + 2;
		while (cardFor(later, CARDS) !== cardFor(held, CARDS)) later++;
		expect(nextTurn(held, later * CARD_MS, CARDS)).toBe(later + 1);
	});
});
