import { describe, it, expect, beforeAll } from "vitest";
import { canPrintActor, PRINTABLE_TYPES } from "../../module/print/print-access.js";
import { buildCharacterPages } from "../../module/print/character-pages.js";
import { emblemFor, introWithRecordedAnswers, namedIntroAnswers, printBase, printModel } from "../../module/print/print-document.js";
import { gatherLiveSheet } from "../fakes/print-fixtures.js";

// Who may print what, and what a printout may say (module/print/print-access.js).

const user = { id: "u1" };
const actor = (type, level) => ({ type, testUserPermission: (_u, need) => need === "OBSERVER" && level >= 2 });

describe("canPrintActor", () => {
	it("lets anyone who can open a character print it", () => {
		expect(canPrintActor(actor("character", 2), user)).toBe(true);
		expect(canPrintActor(actor("character", 3), user)).toBe(true);
	});

	it("refuses a sheet the user cannot open", () => {
		expect(canPrintActor(actor("character", 1), user)).toBe(false);
		expect(canPrintActor(actor("character", 0), user)).toBe(false);
	});

	// A type with no pages would open a print window on nothing.
	it("refuses a type the print document has no pages for", () => {
		for (const type of ["gmToolkit", "settlement"]) expect(canPrintActor(actor(type, 3), user)).toBe(false);
		expect([...PRINTABLE_TYPES].sort()).toEqual(["character", "monster", "npc", "stonetop"]);
	});

	it("refuses nobody and nothing", () => {
		expect(canPrintActor(null, user)).toBe(false);
		expect(canPrintActor(actor("character", 3), null)).toBe(false);
	});
});

// A printout is handed across the table. The pages are built from a snapshot made for a player's
// eyes on every client, so what a GM alone may see on the sheet must not reach paper by default.
describe("what a printout keeps to itself", () => {
	let asPlayer;
	let asGm;
	beforeAll(async () => {
		asPlayer = await gatherLiveSheet("the-seeker");
		asGm = await gatherLiveSheet("the-seeker", { viewerIsGM: true });
	});

	it("is built for a player's eyes unless a GM asks otherwise", () => {
		expect(asPlayer.snapshot.isGM).toBe(false);
		expect(asGm.snapshot.isGM).toBe(true);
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
