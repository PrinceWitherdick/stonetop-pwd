// @vitest-environment happy-dom
// A new love letter started from one that exists (love-letter-start.js): the book's five examples
// (data/love-letter-examples.js) and the letters the GM has written, offered in one chooser.
//
// What breaks it quietly: an example whose text reads back from the window changed (it is stored
// as a move's text and read back into a text box); a list in an example that a roll card would
// offer as a pick; a practice character's letter offered; and a copy that carries whether the
// letter it came from was sent or answered.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../module/dialogs/content-picker.js", () => ({ pickContentOption: vi.fn(async () => null) }));

import { BOOK_LOVE_LETTERS } from "../../../module/data/love-letter-examples.js";
import { STONETOP_SCOPE } from "../../../module/actors/character/StonetopFlags.js";
import { buildLoveLetterData, LOVE_LETTER_DRAFT_FLAG, LOVE_LETTER_RESOLVED_FLAG, LOVE_LETTER_ROLL_TYPES } from "../../../module/actors/character/love-letters.js";
import { pickStartingLetter, startingLetterChoices, startingLetterSeed, writtenLoveLetters } from "../../../module/actors/character/love-letter-start.js";
import { customMoveDescriptionToPlainText } from "../../../module/utils/custom-move-text.js";
import { pickableMoveDescription } from "../../../module/utils/chat.js";
import { pickContentOption } from "../../../module/dialogs/content-picker.js";
import { practiceFlags } from "../../../module/tutorial/practice.js";

// The system's own stat helper spells a stat out ("Intelligence"), which is what a live world
// showed in these rows while a stub that answered "INT" kept the tests green.
const STAT_NAMES = { str: "Strength", dex: "Dexterity", int: "Intelligence", wis: "Wisdom", con: "Constitution", cha: "Charisma" };
const savedHandlebars = globalThis.Handlebars;
beforeAll(() => { globalThis.Handlebars = { helpers: { statLabel: key => STAT_NAMES[key] ?? String(key) } }; });
afterAll(() => { globalThis.Handlebars = savedHandlebars; });

function letter(id, name, system = {}, { flags = {}, modified = 0 } = {}) {
	return {
		id, _id: id, type: "move", name,
		flags: { [STONETOP_SCOPE]: { loveLetter: true, ...flags } },
		system: { moveType: "other", rollType: "", ...system },
		_stats: { createdTime: 1, modifiedTime: modified },
	};
}
const character = (id, name, items, flags = {}) => ({ id, name, type: "character", items, flags });

const saved = { actors: globalThis.game.actors };
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { globalThis.game.actors = saved.actors; });

describe("the book's example letters", () => {
	it("are the five the book prints, each addressed, titled, signed and able to roll", () => {
		expect(BOOK_LOVE_LETTERS.map(example => [example.to, example.page])).toEqual([
			["Blodwen", 266], ["Rhianna", 569], ["Caradoc", 569], ["Vahid", 569], ["Blodwen", 569],
		]);
		expect(new Set(BOOK_LOVE_LETTERS.map(example => example.id)).size).toBe(5);
		for (const example of BOOK_LOVE_LETTERS) {
			expect(example.name, example.id).toBeTruthy();
			expect(example.description.startsWith(`Dear ${example.to}`), example.id).toBe(true);
			expect(LOVE_LETTER_ROLL_TYPES, example.id).toContain(example.rollType);
			expect(example.signed.toLowerCase(), example.id).toBe("xoxo - your gm");
		}
	});

	// Stored as a move's text and read back into the window's text box: what the GM sees to change
	// has to be what is written here.
	it("read back from a saved letter as they are written", () => {
		for (const example of BOOK_LOVE_LETTERS) {
			const { system } = buildLoveLetterData(example);
			expect(customMoveDescriptionToPlainText(system.description), example.id).toBe(example.description);
			expect(system.rollType, example.id).toBe(example.rollType);
			expect(system.pickOptions, example.id).toEqual(example.options ?? []);
		}
	});

	it("keep the book's pick counts, and its own word on XP", () => {
		const built = id => buildLoveLetterData(BOOK_LOVE_LETTERS.find(example => example.id === id)).system;
		const picks = system => ["success", "partial", "failure"].map(tier => system.moveResults[tier].pick);
		expect(picks(built("rhianna"))).toEqual([1, 2, 3]);
		expect(picks(built("caradoc"))).toEqual([2, 1, 1]);
		expect(built("caradoc").moveResults.failure.value).toMatch(/laying a trap/);
		expect(built("rhianna").rollType).toBe("fortunes");
		// Three of the five say "mark XP" on their 6-.
		expect(BOOK_LOVE_LETTERS.filter(example => !example.noXpOnMiss).map(example => example.id)).toEqual(["rhianna", "caradoc", "vahid"]);
	});

	// The first list in a rolled move's text is ticked from on its roll card. No example's text
	// holds a choice: Rhianna's and Caradoc's are their options, and Seren's creatures are no pick.
	it("hold no list in their text for a roll card to offer as a pick", () => {
		for (const example of BOOK_LOVE_LETTERS) {
			const { description } = buildLoveLetterData(example).system;
			expect(description, example.id).not.toMatch(/<ul/);
			expect(pickableMoveDescription(description), example.id).toBe(description);
		}
	});

	it("carry no long dashes", () => {
		expect(JSON.stringify(BOOK_LOVE_LETTERS)).not.toMatch(/[\u2013\u2014]/);
	});
});

describe("what a new letter takes from an existing one", () => {
	it("is its title and written fields, as a copy, and nothing of where the letter had got to", () => {
		const source = letter("l1", " Come Home ", {
			description: "<p>Dear Pim,</p>", rollType: "wis", noXpOnMiss: true, signed: "Yours",
			pickOptions: ["One", "", "Two"],
			moveResults: { success: { label: "10+", value: "", pick: 1 }, partial: { label: "7-9", value: "", pick: 2 }, failure: { label: "6-", value: "All of it.", pick: 0 } },
		}, { flags: { [LOVE_LETTER_RESOLVED_FLAG]: true, [LOVE_LETTER_DRAFT_FLAG]: true } });
		const seed = startingLetterSeed(source);
		expect(seed).toEqual({
			name: "Come Home",
			system: {
				description: "<p>Dear Pim,</p>", rollType: "wis", moveResults: source.system.moveResults,
				pickOptions: ["One", "Two"], noXpOnMiss: true, signed: "Yours",
			},
		});
		expect(seed.system.moveResults).not.toBe(source.system.moveResults);
		expect(seed.flags).toBeUndefined();
	});

	it("leaves off a roll the window cannot offer, and reads a bare letter as blank fields", () => {
		expect(startingLetterSeed(letter("l1", "Odd", { rollType: "ask" })).system.rollType).toBe("");
		expect(startingLetterSeed(null)).toEqual({
			name: "", system: { description: "", rollType: "", moveResults: null, pickOptions: [], noXpOnMiss: false, signed: "" },
		});
	});
});

describe("the chooser's rows", () => {
	const pim = character("pim", "Pim", [
		letter("old", "A Long Winter", { rollType: "wis", moveResults: { success: { value: "Fine." }, partial: { value: "" }, failure: { value: "" } } }, { modified: 10 }),
		letter("new", "Come Home", {}, { modified: 30, flags: { [LOVE_LETTER_DRAFT_FLAG]: true } }),
		{ id: "move", type: "move", name: "Not a letter", flags: {}, system: {} },
	]);
	const wren = character("wren", "Wren", [
		letter("mid", "The Flood", { rollType: "fortunes", pickOptions: ["A", "B"] }, { modified: 20, flags: { [LOVE_LETTER_RESOLVED_FLAG]: true } }),
		letter("bare", "Just Roll", { rollType: "str" }, { modified: 5 }),
	]);

	it("are the book's examples, then the GM's own letters, each saying who it was for and how it resolves", () => {
		const { options, sources } = startingLetterChoices({ written: writtenLoveLetters([pim, wren]) });
		expect(options.map(option => option.heading ?? option.id)).toEqual([
			"The book's examples", "book:seren", "book:rhianna", "book:caradoc", "book:vahid", "book:tierny",
			"Letters you have written", "letter:pim:new", "letter:wren:mid", "letter:pim:old", "letter:wren:bare",
		]);
		const row = id => options.find(option => option.id === id);
		expect(row("book:rhianna")).toEqual({
			id: "book:rhianna", label: "Speaking of Worries", icon: "fa-list-check fa-fw",
			hint: "For Rhianna: rolls +Fortunes, then picks from a list (Book I, p.569)",
		});
		expect(row("book:seren").hint).toBe("For Blodwen: rolls +INT, with an outcome for each result (Book I, p.266)");
		expect(row("letter:pim:new")).toMatchObject({ label: "Come Home", icon: "fa-feather-pointed fa-fw", hint: "For Pim: read aloud, no roll" });
		expect(row("letter:wren:mid").hint).toBe("For Wren: rolls +Fortunes, then picks from a list");
		expect(row("letter:pim:old")).toMatchObject({ icon: "fa-dice fa-fw", hint: "For Pim: rolls +WIS, with an outcome for each result" });
		expect(row("letter:wren:bare").hint).toBe("For Wren: rolls +STR");

		expect(sources.size).toBe(9);
		expect(sources.get("letter:wren:mid")).toEqual(startingLetterSeed(wren.items[0]));
		expect(sources.get("book:vahid").system.moveResults.partial.value).toBe("Tell us who you've let down in some little way.");
	});

	it("leave out a group with nothing in it", () => {
		expect(startingLetterChoices().options.filter(option => option.heading)).toEqual([{ heading: "The book's examples" }]);
		expect(startingLetterChoices({ examples: [] }).options).toEqual([]);
	});

	// The tutorial's practice characters are nobody's PC (tests/tutorial/practice-exclusion.test.js).
	it("never offer a practice character's letter", () => {
		const practice = character("prac", "Practice Pim", [letter("p1", "Practice letter")], practiceFlags("hero", "u1"));
		game.actors = [pim, practice];
		expect(writtenLoveLetters().map(row => row.item.id)).toEqual(["new", "old"]);
	});
});

describe("choosing a letter to start from", () => {
	it("asks with the examples and the campaign's letters, and answers with a copy of the one picked", async () => {
		const pim = character("pim", "Pim", [letter("l1", "Come Home", { signed: "Mother" })]);
		game.actors = [pim];
		pickContentOption.mockResolvedValueOnce("letter:pim:l1");
		expect(await pickStartingLetter()).toMatchObject({ name: "Come Home", system: { signed: "Mother" } });
		const asked = pickContentOption.mock.calls[0][0];
		expect(asked).toMatchObject({ title: "Start from an Existing Letter", buttonLabel: "Start from this letter" });
		expect(asked.options.filter(option => !option.heading)).toHaveLength(6);

		pickContentOption.mockResolvedValueOnce("book:caradoc");
		expect((await pickStartingLetter()).name).toBe("A Deal at the Greenhouse");
	});

	it("answers null when the chooser is closed", async () => {
		game.actors = [];
		expect(await pickStartingLetter()).toBeNull();
	});
});
