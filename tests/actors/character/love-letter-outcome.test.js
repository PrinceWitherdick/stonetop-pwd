// What came of a love letter is kept on the letter (love-letter-outcome.js), so the Moves tab's Past
// letters fold can show it. It is read off the letter's chat card, because that is where a result
// goes on changing after the dice (a Shift, an option ticked), and written again when the card
// changes, by one client only.

import { describe, it, expect, vi, afterEach } from "vitest";
import { STONETOP_SCOPE } from "../../../module/actors/character/StonetopFlags.js";
import {
	buildLoveLetterData, setLoveLetterResolved, LOVE_LETTER_OUTCOME_FLAG, LOVE_LETTER_RESOLVED_FLAG,
} from "../../../module/actors/character/love-letters.js";
import {
	allLoveLetters, backfillLoveLetterOutcomes, findLoveLetterCard, loveLetterAsRolled, loveLetterOutcomeFromCard,
	loveLetterOutcomeView, syncLoveLetterOutcome,
} from "../../../module/actors/character/love-letter-outcome.js";

const OUTCOME_PATH = `flags.${STONETOP_SCOPE}.${LOVE_LETTER_OUTCOME_FLAG}`;

function letter(input = {}) {
	const data = buildLoveLetterData({
		name: "A Quiet Winter", description: "Dear Pim", rollType: "wis",
		results: { success: "All is well.", partial: "", failure: "Trouble." },
		picks: { success: 1, partial: 2, failure: 3 },
		options: "Owain\nWini\nCrinwin",
		...input,
	});
	return { ...data, id: "ll1", _id: "ll1", update: vi.fn(async () => {}) };
}

function card({ id = "m1", total = 8, picks = null, move = "A Quiet Winter", actor = "a1", rolled = null, timestamp = 1000 } = {}) {
	const flags = { move, ...(picks ? { pickChecked: picks } : {}), ...(rolled ? { rolled } : {}) };
	return {
		id, timestamp, speaker: { actor },
		rolls: total == null ? [] : [{ total }],
		getFlag: (scope, key) => (scope === STONETOP_SCOPE ? flags[key] : undefined),
	};
}

afterEach(() => { delete globalThis.game; });

describe("the outcome a letter's card shows", () => {
	it("is the total, its tier and the ticked options, beside the letter as it was rolled", () => {
		const item = letter();
		expect(loveLetterOutcomeFromCard(item, card({ total: 8, picks: [true, false, true] })))
			.toEqual({ messageId: "m1", at: 1000, total: 8, tier: "partial", picks: ["Owain", "Crinwin"], asRolled: loveLetterAsRolled(item) });
		expect(loveLetterAsRolled(item)).toEqual({
			stat: "wis",
			results: {
				success: { value: item.system.moveResults.success.value, pick: 1 },
				partial: { value: item.system.moveResults.partial.value, pick: 2 },
				failure: { value: item.system.moveResults.failure.value, pick: 3 },
			},
			pool: ["Owain", "Wini", "Crinwin"],
		});
	});

	// The card caps and auto-ticks its list from the declared count OR one its words state
	// (move-picks.js#tierPickCounts); the record has to read the same count, or ticks go missing.
	it("reads a count the tier states only in its words, as the card does", () => {
		const prose = letter({ results: { success: "Pick 3 of them.", partial: "", failure: "" }, picks: { success: 0, partial: 0, failure: 0 } });
		expect(loveLetterOutcomeFromCard(prose, card({ total: 10 })).picks).toEqual(["Owain", "Wini", "Crinwin"]);
		expect(loveLetterOutcomeFromCard(prose, card({ total: 10, picks: [false, true, false] })).picks).toEqual(["Wini"]);
	});

	it("keeps what was ticked even under a tier that states no count", () => {
		const loose = letter({ picks: { success: 0, partial: 0, failure: 0 } });
		expect(loveLetterOutcomeFromCard(loose, card({ total: 8, picks: [true, false, false] })).picks).toEqual(["Owain"]);
	});

	it("is marked unrecorded, not read aloud, for a rolled letter whose card was not found", () => {
		const item = letter();
		const outcome = loveLetterOutcomeFromCard(item, null);
		expect(outcome).toMatchObject({ messageId: null, unrecorded: true });
		expect(outcome.tier).toBeUndefined();
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = outcome;
		expect(loveLetterOutcomeView(item)).toMatchObject({ rolled: false, read: false });
	});

	it("counts a 12+ as the letter's 10+, and a bent 6- as a 7-9", () => {
		expect(loveLetterOutcomeFromCard(letter(), card({ total: 13 })).tier).toBe("success");
		expect(loveLetterOutcomeFromCard(letter(), card({ total: 5, rolled: { missCountsAsPartial: true } })).tier).toBe("partial");
	});

	it("takes the whole list when the tier grants all of it and nobody has ticked", () => {
		expect(loveLetterOutcomeFromCard(letter(), card({ total: 4 })).picks).toEqual(["Owain", "Wini", "Crinwin"]);
		expect(loveLetterOutcomeFromCard(letter(), card({ total: 8 })).picks).toEqual([]);
	});

	it("is only when it was read, for a letter with no roll", () => {
		expect(loveLetterOutcomeFromCard(letter({ rollType: "" }), card({ total: null })))
			.toEqual({ messageId: "m1", at: 1000 });
	});
});

describe("finding a past letter's card at ready", () => {
	function sentLetter(id, sentAt, name = "A Quiet Winter") {
		const item = { ...letter({ name }), id, _id: id };
		item.flags[STONETOP_SCOPE] = { ...item.flags[STONETOP_SCOPE], loveLetterSentAt: sentAt, [LOVE_LETTER_RESOLVED_FLAG]: true };
		return item;
	}

	it("gives each card to one letter, never to a letter sent after it was posted", async () => {
		const older = sentLetter("older", 100);
		const newer = sentLetter("newer", 300);
		const messages = [card({ id: "before", timestamp: 50, total: 11 }), card({ id: "first", timestamp: 200, total: 4 }), card({ id: "second", timestamp: 400, total: 8 })];
		globalThis.game = { user: { id: "g", isGM: true }, users: { activeGM: { id: "g" } }, messages: { contents: messages } };
		const actor = { id: "a1", type: "character", items: [older, newer], updateEmbeddedDocuments: vi.fn(async () => []) };
		await backfillLoveLetterOutcomes([actor]);
		expect(actor.updateEmbeddedDocuments).toHaveBeenCalledTimes(1);
		const [type, updates] = actor.updateEmbeddedDocuments.mock.calls[0];
		expect(type).toBe("Item");
		expect(updates.find(u => u._id === "newer")[OUTCOME_PATH]).toMatchObject({ messageId: "second", tier: "partial" });
		expect(updates.find(u => u._id === "older")[OUTCOME_PATH]).toMatchObject({ messageId: "first", tier: "failure" });
	});

	it("leaves a letter whose only same-named card predates it", async () => {
		const item = sentLetter("late", 500);
		globalThis.game = { user: { id: "g", isGM: true }, users: { activeGM: { id: "g" } }, messages: { contents: [card({ id: "old", timestamp: 100 })] } };
		const actor = { id: "a1", type: "character", items: [item], updateEmbeddedDocuments: vi.fn(async () => []) };
		await backfillLoveLetterOutcomes([actor]);
		expect(actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});
});

describe("finding a letter's card", () => {
	it("is the newest card stamped with its name and spoken by its character, past the ones skipped", () => {
		const messages = [card({ id: "old" }), card({ id: "other", move: "Defend" }), card({ id: "theirs", actor: "a2" }), card({ id: "new" })];
		const item = letter();
		expect(findLoveLetterCard(item, { id: "a1" }, { messages }).id).toBe("new");
		expect(findLoveLetterCard(item, { id: "a1" }, { messages, skip: new Set(["old", "other", "theirs"]) }).id).toBe("new");
		expect(findLoveLetterCard(item, { id: "a1" }, { messages, skip: new Set(["old", "new"]) })).toBe(null);
	});
});

describe("resolving and resending", () => {
	it("records the outcome with the resolve, and a Resend clears it", async () => {
		const item = letter();
		const outcome = { messageId: "m1", at: 1, total: 10, tier: "success", picks: [] };
		await setLoveLetterResolved(item, true, outcome);
		expect(item.update).toHaveBeenLastCalledWith({
			[`flags.${STONETOP_SCOPE}.${LOVE_LETTER_RESOLVED_FLAG}`]: true, [OUTCOME_PATH]: outcome,
		});
		await setLoveLetterResolved(item, false);
		expect(item.update.mock.calls.at(-1)[0]).toMatchObject({ [`flags.${STONETOP_SCOPE}.-=${LOVE_LETTER_OUTCOME_FLAG}`]: null });
	});
});

describe("what the Past letters fold prints", () => {
	it("is the tier's own words and the picks", () => {
		const item = letter();
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = { messageId: "m1", at: 5, total: 11, tier: "success", picks: ["Wini"] };
		expect(loveLetterOutcomeView(item)).toEqual({
			rolled: true, tier: "success", tierLabel: "10+", total: 11, statLabel: "WIS",
			text: "Pick 1 from the list below. All is well.", picks: ["Wini"], at: 5,
		});
	});

	// The GM can still edit a resolved letter (its Past letters line has the pencil): the record
	// keeps saying what was rolled, against what the letter said then.
	it("is the letter as it was rolled, after the GM edits it", () => {
		const item = letter();
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = loveLetterOutcomeFromCard(item, card({ total: 11, picks: [false, true, false] }));
		item.system.rollType = "cha";
		item.system.moveResults.success = { label: "10+", value: "Something else entirely.", pick: 0 };
		expect(loveLetterOutcomeView(item)).toMatchObject({ statLabel: "WIS", text: "Pick 1 from the list below. All is well.", picks: ["Wini"] });
	});

	it("is unrolled for a letter read aloud, and nothing for one with no outcome", () => {
		const item = letter({ rollType: "" });
		expect(loveLetterOutcomeView(item)).toBe(null);
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = { messageId: "m1", at: 5 };
		expect(loveLetterOutcomeView(item)).toEqual({ rolled: false, read: true, at: 5, picks: [] });
	});
});

describe("keeping the outcome in step with the card", () => {
	function world({ author, me, activeGM = null }) {
		const item = letter();
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = { messageId: "m1", at: 1000, total: 8, tier: "partial", picks: [] };
		const actor = { id: "a1", type: "character", items: [item], testUserPermission: user => !!user.owner };
		globalThis.game = { actors: { get: id => (id === "a1" ? actor : null) }, user: me, users: { activeGM } };
		return { item, message: { ...card({ total: 8, picks: [false, true, false] }), author } };
	}
	const player = { id: "p", active: true, owner: true };
	const gm = { id: "g", active: true, owner: true };

	it("is written by the card's author when a tick lands", async () => {
		const { item, message } = world({ author: player, me: player, activeGM: gm });
		await syncLoveLetterOutcome(message);
		expect(item.update).toHaveBeenCalledWith({ [OUTCOME_PATH]: { messageId: "m1", at: 1000, total: 8, tier: "partial", picks: ["Wini"], asRolled: loveLetterAsRolled(item) } });
	});

	it("reads a Shift against the letter as it was rolled, not as it was edited since", async () => {
		const { item, message } = world({ author: player, me: player });
		const asRolled = loveLetterAsRolled(item);
		item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG].asRolled = asRolled;
		item.system.pickOptions = ["Someone new"];
		await syncLoveLetterOutcome(message);
		expect(item.update.mock.calls[0][0][OUTCOME_PATH]).toMatchObject({ picks: ["Wini"], asRolled });
	});

	it("is left to the author by everyone else, and falls to the GM when the author is away", async () => {
		const there = world({ author: player, me: gm, activeGM: gm });
		await syncLoveLetterOutcome(there.message);
		expect(there.item.update).not.toHaveBeenCalled();

		const away = world({ author: { ...player, active: false }, me: gm, activeGM: gm });
		await syncLoveLetterOutcome(away.message);
		expect(away.item.update).toHaveBeenCalledTimes(1);
	});

	it("writes nothing when the card says what the letter already holds, or is not a letter's card", async () => {
		const same = world({ author: player, me: player });
		same.item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG].picks = ["Wini"];
		await syncLoveLetterOutcome(same.message);
		expect(same.item.update).not.toHaveBeenCalled();

		const other = world({ author: player, me: player });
		await syncLoveLetterOutcome({ ...other.message, id: "m2" });
		expect(other.item.update).not.toHaveBeenCalled();
	});
});

describe("the GM's list of every letter", () => {
	function sent(id, { at, resolved = false, draft = false, outcome = null } = {}) {
		const item = { ...letter(), id, _id: id };
		item.flags = { [STONETOP_SCOPE]: { loveLetter: true, loveLetterSentAt: at, loveLetterResolved: resolved, loveLetterDraft: draft } };
		if (outcome) item.flags[STONETOP_SCOPE][LOVE_LETTER_OUTCOME_FLAG] = outcome;
		return item;
	}

	it("groups the sent letters by character, newest first, without drafts or other moves", () => {
		const pim = { id: "a1", type: "character", items: [
			sent("old", { at: 10 }),
			sent("answered", { at: 5, resolved: true, outcome: { messageId: "m", at: 30, total: 10, tier: "success", picks: [] } }),
			sent("draft", { at: 99, draft: true }),
			{ id: "move", type: "move", flags: {} },
		] };
		const rows = allLoveLetters([pim, { id: "a2", type: "character", items: [] }, { id: "n", type: "npc", items: [sent("x", { at: 1 })] }]);
		expect(rows).toHaveLength(1);
		expect(rows[0].actor).toBe(pim);
		expect(rows[0].letters.map(l => [l.item.id, l.resolved, l.outcome?.tierLabel ?? null]))
			.toEqual([["answered", true, "10+"], ["old", false, null]]);
	});
});
