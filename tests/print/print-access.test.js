import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { canPrint } from "../../module/print/print-access.js";
import { buildCharacterPages } from "../../module/print/character-pages.js";
import { emblemFor, introWithRecordedAnswers, namedIntroAnswers, printBase, printKindOf, printModel } from "../../module/print/print-document.js";
import { gatherLiveSheet } from "../fakes/print-fixtures.js";

// Who may print what, and what a printout may say (module/print/print-access.js).

const user = { id: "u1" };
const actor = (type, level) => ({ type, testUserPermission: (_u, need) => need === "OBSERVER" && level >= 2 });

describe("canPrint, for an actor", () => {
	it("lets anyone who can open a character print it", () => {
		expect(canPrint(actor("character", 2), user)).toBe(true);
		expect(canPrint(actor("character", 3), user)).toBe(true);
	});

	it("refuses a sheet the user cannot open", () => {
		expect(canPrint(actor("character", 1), user)).toBe(false);
		expect(canPrint(actor("character", 0), user)).toBe(false);
	});

	// A type with no pages would open a print window on nothing.
	it("refuses a type the print document has no pages for", () => {
		for (const type of ["gmToolkit", "settlement"]) expect(canPrint(actor(type, 3), user)).toBe(false);
		const kinds = ["character", "monster", "npc", "stonetop", "gmToolkit", "settlement"].map(type => printKindOf({ type }));
		expect(kinds).toEqual(["character", "monster", "npc", "stonetop", null, null]);
	});

	it("refuses nobody and nothing", () => {
		expect(canPrint(null, user)).toBe(false);
		expect(canPrint(actor("character", 3), null)).toBe(false);
	});
});

// The user's call: nothing is hidden when printed. The character pages are built from a GM's
// snapshot on every client (print-document.js#gatherCharacter); on a sheet with nothing hidden,
// that is the same pages a player's snapshot gives.
describe("a printout hides nothing", () => {
	let asPlayer;
	let asGm;
	beforeAll(async () => {
		asPlayer = await gatherLiveSheet("the-seeker");
		asGm = await gatherLiveSheet("the-seeker", { viewerIsGM: true });
	});

	it("prints the same pages for a player and for a GM on a sheet with nothing hidden", () => {
		expect(JSON.stringify(buildCharacterPages(asPlayer))).toBe(JSON.stringify(buildCharacterPages(asGm)));
	});
});

describe("emblemFor", () => {
	it("gives a book playbook the system's own round badge, relative to the frame's base", () => {
		expect(emblemFor("the-would-be-hero", "icons/svg/item-bag.svg")).toBe("assets/icons/playbooks/the_would_be_hero_icon.webp");
	});

	it("gives a homebrew playbook its own picture, resolved for the frame", () => {
		expect(emblemFor("homebrew-stranger", "stonetop-playbooks/stranger.webp", p => `http://t/${p}`)).toBe("http://t/stonetop-playbooks/stranger.webp");
	});

	// Core's stock icon is not an emblem; a hole is better than a bag.
	it("prints none for a playbook that was never given one", () => {
		expect(emblemFor("homebrew-plain", "icons/svg/item-bag.svg")).toBeNull();
		expect(emblemFor("homebrew-plain", "")).toBeNull();
	});
});

// Found live: Foundry's getRoute drops a trailing slash, and without it the stylesheet's relative
// path resolved beside the system's folder. The pages came up unstyled, in Foundry only.
describe("printBase", () => {
	it("always ends in exactly one slash, so relative paths resolve inside the system's folder", () => {
		expect(printBase("http://t/systems/stonetop-pwd")).toBe("http://t/systems/stonetop-pwd/");
		expect(printBase("http://t/systems/stonetop-pwd/")).toBe("http://t/systems/stonetop-pwd/");
		expect(printBase("http://t/vtt/systems/stonetop-pwd//")).toBe("http://t/vtt/systems/stonetop-pwd/");
		expect(new URL("styles/stonetop-print.css", printBase("http://t/systems/stonetop-pwd")).href)
			.toBe("http://t/systems/stonetop-pwd/styles/stonetop-print.css");
	});
});

// Found live: an answer keeps the ID of the character it is about, and the page printed the id.
describe("namedIntroAnswers", () => {
	const names = { abc: "Olwin" };
	it("prints who an answer is about by name, and nobody for one who has left the world", () => {
		const intro = { narration: { r1: "x" }, step4: { answers: [{ q: 1, a: "taught me", who: "abc" }, { q: 2, a: "gone", who: "zzz" }], passed: true }, step6: { answers: [{ q: 0, a: "alone" }] } };
		const out = namedIntroAnswers(intro, id => names[id] ?? "");
		expect(out.step4.answers.map(a => a.who)).toEqual(["Olwin", ""]);
		expect(out.step4.passed).toBe(true);
		expect(out.step6.answers[0]).toEqual({ q: 0, a: "alone", who: "" });
		expect(out.narration).toEqual({ r1: "x" });
	});

	it("leaves a character with no answers alone", () => {
		expect(namedIntroAnswers({})).toEqual({ step4: undefined, step6: undefined });
	});
});

// The dialog reads a narration answer from the world's record when the flag has none
// (IntroductionsDialog#_narration), and its harvest leaves a step the flag lacks as the record has
// it; the printout reads both the same way.
describe("introWithRecordedAnswers", () => {
	it("fills a narration turn the flag lacks from the world's record, and keeps the flag's own", () => {
		const intro = { narration: { r1: "mine", r2: "" }, step4: { answers: [] } };
		const recorded = { r1: "the GM's", r2: "the GM's too", r3: "loft", x2: "lost", step4: { answers: [{ q: 0, a: "no" }] }, r4: "legacy" };
		const out = introWithRecordedAnswers(intro, recorded);
		expect(out.narration).toEqual({ r1: "mine", r2: "", r3: "loft", x2: "lost" });
		expect(out.step4).toBe(intro.step4);
	});

	it("fills the answer and ask steps from the record for a character whose flag has none", () => {
		const recorded = {
			r1: "I'm Aerin.",
			step4: { answers: [{ q: 0, a: "my sister Maeve" }, { q: 2, a: "Tobin the smith" }], passed: false },
			step6: { answers: [{ q: 1, a: "Vahid only grinned" }], passed: true },
		};
		const out = introWithRecordedAnswers(undefined, recorded);
		expect(out.step4).toEqual(recorded.step4);
		expect(out.step6).toEqual(recorded.step6);
		expect(out.narration).toEqual({ r1: "I'm Aerin." });
	});

	it("fills only the step the flag lacks", () => {
		const intro = { step4: { answers: [{ q: 1, a: "mine" }], passed: false } };
		const recorded = { step4: { answers: [{ q: 0, a: "the record's" }] }, step6: { answers: [{ q: 3, a: "asked" }] } };
		const out = introWithRecordedAnswers(intro, recorded);
		expect(out.step4).toBe(intro.step4);
		expect(out.step6).toEqual({ answers: [{ q: 3, a: "asked" }], passed: false });
	});

	it("reads a character with no flag and no record as nothing said", () => {
		expect(introWithRecordedAnswers(undefined, undefined)).toEqual({ narration: {} });
	});
});

describe("printModel", () => {
	it("falls back to Letter for a paper it does not know", () => {
		expect(printModel({ paper: "legal" })).toMatchObject({ paper: "letter", pages: [] });
		expect(printModel({ paper: "a4" })).toMatchObject({ paper: "a4" });
	});

	it("sets a character's written words as the book does unless asked otherwise", () => {
		expect(printModel({})).toMatchObject({ writtenStyle: "italic" });
		expect(printModel({ writtenStyle: "wavy" })).toMatchObject({ writtenStyle: "italic" });
		expect(printModel({ writtenStyle: "upright" })).toMatchObject({ writtenStyle: "upright" });
	});

	it("prints nothing for a sheet of a type it has no pages for", () => {
		expect(printModel({ sheets: [{ type: "gmToolkit", name: "GM Toolkit" }] }).pages).toEqual([]);
	});
});

// Arcana and treasures (module/print/card-pages.js). A card prints whole, back included, and every
// homebrew card is shared at Observer for sheets to resolve it, so "can open it" is not the question
// for one: a player prints the cards their characters hold and the ones they wrote, a GM any card.
// A shipped card lives in a compendium hidden from players (system.json) besides.
describe("canPrint, for an item", () => {
	const SCOPE = "stonetop-pwd";
	const arcanum = (extra = {}) => ({ documentName: "Item", type: "move", system: { moveType: "arcanum" }, flags: { stonetop: { slug: "azure-hand" } }, testUserPermission: () => false, ...extra });
	const treasure = level => ({ documentName: "Item", type: "move", system: { moveType: "inventory", isTreasure: true }, flags: { stonetop: {} }, testUserPermission: (_u, need) => need === "OBSERVER" && level >= 2 });
	const player = { id: "p1", isGM: false };
	const holding = lists => ({ type: "character", testUserPermission: (u, need) => u === player && need === "OWNER", flags: { [SCOPE]: { arcana: lists } } });
	let priorGame;
	beforeAll(() => { priorGame = global.game; });
	afterAll(() => { global.game = priorGame; });

	it("lets a GM print any arcanum, a shipped one from its hidden pack included", () => {
		global.game = { actors: [] };
		expect(canPrint(arcanum({ pack: "stonetop-pwd.stonetop-arcana" }), { isGM: true })).toBe(true);
	});

	it("lets a player print a world arcanum they wrote, and not one they can only open", () => {
		global.game = { actors: [] };
		expect(canPrint(arcanum({ testUserPermission: (_u, need) => need === "OWNER" }), player)).toBe(true);
		expect(canPrint(arcanum({ testUserPermission: (_u, need) => need === "OBSERVER" }), player)).toBe(false);
	});

	it("lets a player print a card their own character holds, identified or not, and not a lead", () => {
		for (const pack of ["stonetop-pwd.stonetop-arcana", undefined]) {
			const card = arcanum({ pack, testUserPermission: (_u, need) => need === "OBSERVER" });
			global.game = { actors: [holding({ owned: ["azure-hand"], identified: [] })] };
			expect(canPrint(card, player)).toBe(true);
			expect(canPrint(card, { id: "p2", isGM: false })).toBe(false);
			global.game = { actors: [holding({ owned: ["azure-hand"], leads: ["azure-hand"] })] };
			expect(canPrint(card, player)).toBe(false);
		}
	});

	it("lets anyone who can open a treasure print it, and refuses any other item", () => {
		expect(canPrint(treasure(2), player)).toBe(true);
		expect(canPrint(treasure(1), player)).toBe(false);
		const awl = { documentName: "Item", type: "move", system: { moveType: "inventory" }, flags: { stonetop: {} }, testUserPermission: () => true };
		expect(canPrint(awl, player)).toBe(false);
	});
});
