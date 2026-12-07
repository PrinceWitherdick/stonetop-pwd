// A past love letter is dated in the campaign's calendar ("Autumn, Year Two"), never the real-world
// day it was answered: the moment it was answered is looked up in the steading's season log, which
// records when each season began. So a letter answered before this was written is dated too.
import { describe, it, expect } from "vitest";
import { STONETOP_SCOPE } from "../../../module/actors/character/StonetopFlags.js";
import { SEASON_LOG_KEY } from "../../../module/timeline/timeline-seasons.js";
import { CURRENT_SEASON_KEY, CURRENT_YEAR_KEY } from "../../../module/seasons/current-season.js";
import { loveLetterDater } from "../../../module/actors/character/love-letter-date.js";
import { readRepo } from "../../fakes/css.js";

function steading(flags = {}) {
	return { getFlag: (scope, key) => (scope === STONETOP_SCOPE ? flags[key] : undefined) };
}

const LOG = [
	{ year: 1, season: "spring", at: 1000 },
	{ year: 1, season: "summer", at: 2000 },
	{ year: 1, season: "autumn", at: 3000 },
	{ year: 1, season: "winter", at: 4000 },
	{ year: 2, season: "spring", at: 5000 },
];

describe("a past letter's date", () => {
	it("is the season and year the letter was answered in, read off the season log", () => {
		const date = loveLetterDater(steading({ [SEASON_LOG_KEY]: LOG }));
		expect(date(3500)).toBe("Autumn, Year One");
		expect(date(5000)).toBe("Spring, Year Two");
		expect(date(99999)).toBe("Spring, Year Two");
	});

	// Filing it under the first recorded season would be inventing a date for it.
	it("is left off for a letter answered before the log's first season", () => {
		expect(loveLetterDater(steading({ [SEASON_LOG_KEY]: LOG }))(500)).toBe("");
	});

	// The one season such a world has, which the steading's header already names.
	it("is the season the campaign opened in, in a world that has never stamped one", () => {
		expect(loveLetterDater(steading())(1234)).toBe("Spring, Year One");
		expect(loveLetterDater(steading({ [CURRENT_YEAR_KEY]: 3 }))(1234)).toBe("Spring, Year Three");
	});

	// The season stamp predates the log: a world stamped "Winter, Year 3" with no log may have turned
	// seasons before the log began, so the stamp is today's season, not the letter's.
	it("is left off in a world with a season stamp but no log, rather than dated with today's season", () => {
		expect(loveLetterDater(steading({ [CURRENT_SEASON_KEY]: { season: "winter", year: 3 }, [CURRENT_YEAR_KEY]: 3 }))(1234)).toBe("");
	});

	it("is left off with no steading, and for a letter with no moment recorded", () => {
		expect(loveLetterDater(null)(3500)).toBe("");
		const date = loveLetterDater(steading({ [SEASON_LOG_KEY]: LOG }));
		for (const at of [undefined, null, 0, "x"]) expect(date(at)).toBe("");
	});

	it("is what the Moves tab prints, never the real-world date", () => {
		const sheet = readRepo("module/actors/character/StonetopCharacterSheet.js");
		expect(sheet).toMatch(/dateLabel: dateOf\(letter\.outcome\?\.at\)/);
		expect(sheet).not.toMatch(/toLocaleDateString/);
	});
});
