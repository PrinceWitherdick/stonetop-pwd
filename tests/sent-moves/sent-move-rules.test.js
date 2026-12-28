import { describe, expect, it } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";
import { loadPackDocs } from "../fakes/sourcePack.js";
import { bookMoveName } from "../../module/actors/character/owns-move.js";
import {
	SENT_MOVE_BUTTON_CLASS, SENT_MOVE_FIELDS, SENT_MOVE_SLOT_CLASS,
	allHaveMade, findSentMoveRolls, isStartingBookMove, sentMoveAct, sentMoveButtonLabel, sentMoveCardHtml,
	sentMoveItemData, sentMoveRollChip, sentMoveRollers, sentMoveSlotHtml, sentMoveSnapshot, startingMoveChoices,
	startingMoveSeed,
} from "../../module/sent-moves/sent-move-rules.js";

// A move the GM sends to chat for the table to make. These are the rules and the words;
// sent-move-flow.test.js drives the documents.
//
// What breaks it quietly: a card that reads its move off the Item (an edit or a delete then changes
// a card already sent, and a player who cannot read the GM's Item sees nothing); a sent "Clash"
// that acts as the book's; and a button offered to someone the move is not for.

const results = {
	success: { label: "10+", value: "You cross dry." },
	partial: { label: "7-9", value: "You cross, soaked." },
	failure: { label: "6-", value: "The river takes you." },
};
const ford = {
	name: "Cross the Ford",
	system: { moveType: "other", description: "<p>When you wade the flooded ford, roll +CON.</p>", rollType: "con", moveResults: results, resource: { max: 3 }, hpBonus: 2 },
};
const omen = {
	name: "Read the Omen",
	system: { description: "<p>When you read the smoke, pick 1:</p><ul><li>It warns you</li><li>It beckons you</li></ul>", rollType: "" },
};
const prose = { name: "The Bell Tolls", system: { description: "<p>When the bell tolls, everyone hears it.</p>" } };

describe("what a card keeps of a move", () => {
	it("is its own copy: the name, text, roll and results, and none of what needs a sheet", () => {
		const snap = sentMoveSnapshot(ford);
		expect(snap).toEqual({
			name: "Cross the Ford",
			system: { description: ford.system.description, rollType: "con", moveResults: results, noXpOnMiss: false },
			for: [],
		});
		// The send window writes the same parts back to a kept move: one missing here is lost off the card.
		expect(Object.keys(snap.system).sort()).toEqual([...SENT_MOVE_FIELDS].sort());
		// A copy, so editing the move later does not change a card already sent.
		expect(snap.system.moveResults).not.toBe(results);
		expect(snap.system.moveResults.success).not.toBe(results.success);
	});

	it("names who it is for beside their ids, so the card outlives a renamed or deleted actor", () => {
		const snap = sentMoveSnapshot(ford, { recipients: [{ id: "bram", name: "Bram", img: "x.webp" }, { name: "No id" }] });
		expect(snap.for).toEqual([{ id: "bram", name: "Bram" }]);
	});

	it("reads a move with no roll as none, and names a nameless one", () => {
		expect(sentMoveSnapshot(omen).system.rollType).toBeNull();
		expect(sentMoveSnapshot({ system: {} }).name).toBe("A move");
	});
});

describe("the move a character rolls it through", () => {
	// The custom flag is what keeps every name-keyed table off it (owns-move.js#bookMoveName).
	it("is a custom move, so one named like a book move acts as itself", () => {
		const data = sentMoveItemData(sentMoveSnapshot({ ...ford, name: "Clash" }), "abcdefgh12345678");
		expect(data).toMatchObject({ _id: "abcdefgh12345678", name: "Clash", type: "move" });
		expect(data.system).toEqual({ moveType: "other", description: ford.system.description, rollType: "con", moveResults: results, noXpOnMiss: false });
		expect(data.flags[SYSTEM_ID].custom).toBe(true);
		expect(bookMoveName(data)).toBeNull();
	});
});

describe("what the button does", () => {
	it("rolls a move with a roll, posts a list to tick for one without, and is absent from plain text", () => {
		expect(sentMoveAct(ford.system)).toBe("roll");
		expect(sentMoveAct(omen.system)).toBe("make");
		expect(sentMoveAct(prose.system)).toBeNull();
	});

	it("names the stat it rolls, or none for a move that asks", () => {
		expect(sentMoveButtonLabel(ford.system)).toBe("Roll +CON");
		expect(sentMoveButtonLabel(ford.system, { again: true })).toBe("Roll +CON again");
		expect(sentMoveButtonLabel({ rollType: "ask" })).toBe("Roll");
		expect(sentMoveButtonLabel({ rollType: "ask" }, { again: true })).toBe("Roll again");
		expect(sentMoveButtonLabel(omen.system)).toBe("Make this move");
		expect(sentMoveButtonLabel(omen.system, { again: true })).toBe("Make it again");
		expect(sentMoveButtonLabel(prose.system)).toBe("");
	});

	it("gives a kept move's row its roll", () => {
		expect(sentMoveRollChip(ford.system)).toBe("+CON");
		expect(sentMoveRollChip({ rollType: "ask" })).toBe("+ANY");
		expect(sentMoveRollChip(prose.system)).toBe("No roll");
	});
});

describe("who can make it", () => {
	const bram = { id: "bram" };
	const wren = { id: "wren" };
	const characters = [bram, wren];
	const playsBram = { characters, plays: c => c === bram };

	it("is a player's own character, when the move is for everyone or names them", () => {
		expect(sentMoveRollers(sentMoveSnapshot(ford), playsBram)).toEqual([bram]);
		expect(sentMoveRollers(sentMoveSnapshot(ford, { recipients: [{ id: "bram", name: "Bram" }] }), playsBram)).toEqual([bram]);
	});

	it("is nobody, for a player the move does not name", () => {
		expect(sentMoveRollers(sentMoveSnapshot(ford, { recipients: [{ id: "wren", name: "Wren" }] }), playsBram)).toEqual([]);
	});

	// A GM rolls for an absent player.
	it("is every character it is for, for a GM", () => {
		expect(sentMoveRollers(sentMoveSnapshot(ford), { characters, isGM: true })).toEqual([bram, wren]);
		expect(sentMoveRollers(sentMoveSnapshot(ford, { recipients: [{ id: "wren", name: "Wren" }] }), { characters, isGM: true })).toEqual([wren]);
	});
});

describe("who has made it", () => {
	const log = [
		{ id: "a", to: "sent-1", by: { id: "bram", name: "Bram" } },
		{ id: "b", to: "sent-2", by: { id: "wren", name: "Wren" } },
		{ id: "c", to: "sent-1", by: { id: "wren", name: "Wren" } },
		{ id: "d" },
	];
	const read = m => (m.to ? { to: m.to } : null);
	const who = m => m.by;

	it("is read off the log, by the sent card's id, in order", () => {
		expect(findSentMoveRolls(log, "sent-1", read, who)).toEqual([{ id: "bram", name: "Bram" }, { id: "wren", name: "Wren" }]);
		expect(findSentMoveRolls(log, null, read, who)).toEqual([]);
	});

	it("says when everyone this user could make it as already has", () => {
		const rolls = findSentMoveRolls(log, "sent-1", read, who);
		expect(allHaveMade([{ id: "bram" }], rolls)).toBe(true);
		expect(allHaveMade([{ id: "bram" }, { id: "hanna" }], rolls)).toBe(false);
		expect(allHaveMade([], rolls)).toBe(false);
	});
});

describe("the card", () => {
	it("is the move's own card, with who it is for above its text and an empty slot under it", () => {
		const html = sentMoveCardHtml(sentMoveSnapshot(ford, { recipients: [{ id: "bram", name: "Bram" }, { id: "wren", name: "Wren <b>" }] }));
		expect(html).toContain('<div class="stonetop-chat-move">');
		expect(html).toContain('<h3 class="stonetop-chat-move-name">Cross the Ford</h3>');
		expect(html).toContain('<p class="stonetop-sent-move-for">For Bram &amp; Wren &lt;b&gt;</p>');
		expect(html).toContain("You cross, soaked.");
		expect(html).toContain(`<div class="${SENT_MOVE_SLOT_CLASS}"></div>`);
	});

	it("says nothing about who it is for when it is for everyone", () => {
		expect(sentMoveCardHtml(sentMoveSnapshot(ford))).not.toContain("stonetop-sent-move-for");
	});

	// The list is ticked on the card of whoever makes the move, the only one they can write.
	it("leaves a printed list as prose", () => {
		const html = sentMoveCardHtml(sentMoveSnapshot(omen));
		expect(html).toContain("<li>It warns you</li>");
		expect(html).not.toContain("stonetop-picklist");
	});
});

describe("the slot, for one viewer", () => {
	const snap = sentMoveSnapshot(ford);
	const rolls = [{ name: "Bram" }, { name: "Wren" }, { name: "Bram" }];

	it("gives the button to a viewer who can make the move, in the card's own action row", () => {
		const html = sentMoveSlotHtml(snap, { canMake: true });
		expect(html).toContain('<div class="card-buttons stonetop-roll-actions">');
		expect(html).toContain(`<button type="button" class="${SENT_MOVE_BUTTON_CLASS}">`);
		// Its label in the trimmed chip span, which is what centres it on its capitals beside the icon.
		expect(html).toContain('<i class="fas fa-dice" aria-hidden="true"></i> <span class="stonetop-chip-text">Roll +CON</span></button>');
		expect(html).not.toContain("stonetop-sent-move-made");
	});

	it("names who has made it, each once, to everyone, and no button to a viewer who cannot", () => {
		const html = sentMoveSlotHtml(snap, { rolls, canMake: false });
		expect(html).toBe('<p class="stonetop-sent-move-made">Rolled by Bram &amp; Wren</p>');
	});

	it("offers it again once they have", () => {
		expect(sentMoveSlotHtml(snap, { rolls, canMake: true, again: true })).toContain("Roll +CON again");
	});

	it("says Made, not Rolled, for a move with no roll, and draws nothing for plain text", () => {
		expect(sentMoveSlotHtml(sentMoveSnapshot(omen), { rolls, canMake: true })).toContain("Made by Bram &amp; Wren");
		expect(sentMoveSlotHtml(sentMoveSnapshot(prose), { rolls, canMake: true })).toBe("");
	});
});

// The send window can fill itself in from a move that exists, for the GM to change.
//
// What breaks it quietly: a seed that is the move itself rather than a copy (the window then edits
// the book's results); gear, which is a `move` in the pack too, listed among the moves; a roll
// the editor cannot offer carried into a move nobody can then roll; and a book move's stored result
// copied into a box for a rung its text gives, where a card reads the text and never shows the edit.
describe("a new move started from one that exists", () => {
	const book = [
		{ _id: "b1", name: "Seek Insight", type: "move", system: { moveType: "basic", rollType: "wis", description: "<p>When you study.</p>", moveResults: results } },
		{ _id: "b2", name: "Defy Danger", type: "move", system: { moveType: "basic", rollType: "ask" } },
		{ _id: "s1", name: "End of Session", type: "move", system: { moveType: "special" } },
		{ _id: "p1", name: "Unstoppable", type: "move", system: { moveType: "playbook", playbook: "The Heavy" } },
		{ _id: "p2", name: "Omens of Fate", type: "move", system: { moveType: "playbook", playbook: "The Blessed", rollType: "omens" } },
		{ _id: "p3", name: "Armored", type: "move", system: { moveType: "playbook", playbook: "The Heavy" } },
	];

	it("takes a copy of the move's name, text, roll and results, and none of what needs a sheet", () => {
		const seed = startingMoveSeed({ ...ford, system: { ...ford.system, noXpOnMiss: true } });
		expect(seed).toEqual({
			name: "Cross the Ford",
			system: { description: ford.system.description, rollType: "con", moveResults: results, noXpOnMiss: true },
		});
		expect(Object.keys(seed.system).sort()).toEqual([...SENT_MOVE_FIELDS].sort());
		expect(seed.system.moveResults.success).not.toBe(results.success);
	});

	it("leaves off a roll the move editor cannot offer", () => {
		expect(startingMoveSeed(book[4]).system.rollType).toBeNull();
		expect(startingMoveSeed(book[1]).system.rollType).toBe("ask");
		expect(startingMoveSeed(prose).system).toMatchObject({ rollType: null, moveResults: null });
	});

	// The pack stores a steading's roll and Death's Door's "+nothing" as "ask", so a copy sent to a player
	// opened the six-stat picker. Read off the shipped pack: a new such move is caught here.
	it("offers a stat to pick only on the book moves that roll one", () => {
		const asks = loadPackDocs("stonetop-items").filter(isStartingBookMove).filter(m => m.system.rollType === "ask");
		const kept = asks.filter(m => startingMoveSeed(m, { book: true }).system.rollType === "ask").map(m => m.name).sort();
		const left = asks.filter(m => startingMoveSeed(m, { book: true }).system.rollType === null).map(m => m.name).sort();
		expect(kept).toEqual(["Defy Danger", "Interfere", "Struggle as One"]);
		expect(left).toEqual(["Death's Door", "Deploy", "Muster", "Pull Together", "Requisition", "Seasons Change", "Trade & Barter"]);
		// A kept move's "ask" is the GM's own choice, whatever its text says.
		expect(startingMoveSeed(asks.find(m => m.name === "Deploy")).system.rollType).toBe("ask");
	});

	// The card's ladder takes a rung from the text wherever the text gives it (move-tiers.js).
	describe("a book move whose text gives its own results", () => {
		const clash = {
			_id: "c1", name: "Clash", type: "move",
			system: {
				moveType: "basic", rollType: "str",
				description: "<p>When you fight in melee, roll +STR: on a 10+, your maneuver works and pick 1; on a 7-9, it works, mostly, but you suffer their attack.</p><ul><li>Avoid their attack</li><li>Strike hard</li></ul>",
				moveResults: {
					success: { label: "10+", value: "Deal your damage and pick 1." },
					partial: { label: "7-9", value: "Deal your damage, suffer their attack." },
					failure: { label: "6-", value: "The GM makes a move." },
				},
			},
		};

		it("leaves those results out of the boxes, and keeps the one the text does not give", () => {
			const seed = startingMoveSeed(clash, { book: true });
			expect(seed.system.description).toBe(clash.system.description);
			expect(seed.system.moveResults).toEqual({ failure: { label: "6-", value: "The GM makes a move." } });
			expect(clash.system.moveResults.success.value).toBe("Deal your damage and pick 1.");
		});

		it("so a result changed in a box is the one the sent card shows", () => {
			const seed = startingMoveSeed(clash, { book: true });
			seed.system.moveResults.failure.value = "You are thrown back.";
			const html = sentMoveCardHtml(sentMoveSnapshot(seed));
			expect(html).toContain("You are thrown back.");
			expect(html).toContain("you suffer their attack");
			expect(html).not.toContain("Deal your damage, suffer their attack.");
		});

		it("has no stored results left once its text gives all three", () => {
			const all = { ...clash, system: { ...clash.system, description: "<p>When you bargain, roll +CHA: on a 10+, they agree; on a 7-9, they ask for more; on a 6-, they walk away.</p>" } };
			expect(startingMoveSeed(all, { book: true }).system.moveResults).toBeNull();
		});

		it("copies one whose text gives no result, and any kept move, results and all", () => {
			const silent = { ...clash, system: { ...clash.system, description: "<p>When you draw on the storm, roll +WIS.</p>" } };
			expect(startingMoveSeed(silent, { book: true }).system.moveResults).toEqual(clash.system.moveResults);
			expect(startingMoveSeed(clash).system.moveResults).toEqual(clash.system.moveResults);
		});

		it("is told apart from a kept move by the chooser", () => {
			const { sources } = startingMoveChoices({ kept: [{ ...clash, _id: "k9" }], book: [clash] });
			expect(Object.keys(sources.get("book:c1").system.moveResults)).toEqual(["failure"]);
			expect(Object.keys(sources.get("kept:k9").system.moveResults)).toEqual(["success", "partial", "failure"]);
		});
	});

	it("offers the book's moves, and not gear or a post-death insert's", () => {
		expect(book.every(isStartingBookMove)).toBe(true);
		for (const moveType of ["expedition", "homefront", "follower"]) expect(isStartingBookMove({ type: "move", system: { moveType } }), moveType).toBe(true);
		expect(isStartingBookMove({ type: "move", system: { moveType: "inventory" } })).toBe(false);
		expect(isStartingBookMove({ type: "move", system: { moveType: "post-death", playbook: "ghost" } })).toBe(false);
		expect(isStartingBookMove({ type: "playbook", system: { moveType: "basic" } })).toBe(false);
	});

	it("lists the kept moves first, then the book's by kind, then each playbook's, by name", () => {
		const { options, sources } = startingMoveChoices({ kept: [{ _id: "k1", ...ford }], book });
		expect(options.map(o => o.heading ?? `  ${o.label} | ${o.hint}`)).toEqual([
			"Your kept moves",
			"  Cross the Ford | Rolls +CON",
			"Basic moves",
			"  Defy Danger | Rolls +ANY",
			"  Seek Insight | Rolls +WIS",
			"Special moves",
			"  End of Session | No roll",
			"The Blessed",
			"  Omens of Fate | No roll",
			"The Heavy",
			"  Armored | No roll",
			"  Unstoppable | No roll",
		]);
		// The tabbed chooser needs a heading first, and an icon for each page's rail entry.
		expect(options.filter(o => o.heading).every(o => /^fa-/.test(o.icon))).toBe(true);
		expect(options.filter(o => !o.heading).map(o => o.id)).toEqual(["kept:k1", "book:b2", "book:b1", "book:s1", "book:p2", "book:p3", "book:p1"]);
		expect(sources.get("book:b1")).toEqual(startingMoveSeed(book[0], { book: true }));
		expect(sources.get("kept:k1").name).toBe("Cross the Ford");
	});

	it("leaves out a group with nothing in it", () => {
		const { options, sources } = startingMoveChoices({ book: [book[2]] });
		expect(options.map(o => o.heading ?? o.label)).toEqual(["Special moves", "End of Session"]);
		expect(sources.size).toBe(1);
		expect(startingMoveChoices().options).toEqual([]);
	});
});
