import { describe, expect, it } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";
import { bookMoveName } from "../../module/actors/character/owns-move.js";
import {
	SENT_MOVE_BUTTON_CLASS, SENT_MOVE_FIELDS, SENT_MOVE_SLOT_CLASS,
	allHaveMade, findSentMoveRolls, sentMoveAct, sentMoveButtonLabel, sentMoveCardHtml, sentMoveItemData,
	sentMoveRollChip, sentMoveRollers, sentMoveSlotHtml, sentMoveSnapshot,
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
