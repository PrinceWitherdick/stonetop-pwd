// The GM's question lists for Character Introductions (module/dialogs/introductions-questions.js).
// What these protect: a recorded answer stores its question's INDEX, never its text, so no edit may
// shift what an index means. Reword, remove, add and restore must leave every earlier index pointing
// at the question it was answered under.
import { describe, expect, it } from "vitest";
import {
	MAX_LIVE_QUESTIONS,
	sanitiseEntries,
	resolveStep,
	editorRows,
	applyEdits,
	rebaseRows,
	isCustomised,
	bookQuestionText,
} from "../../module/dialogs/introductions-questions.js";

const BOOK = [
	"Who is your closest kin?",
	"Whose heart &amp; soul is entwined with yours?",
	"Who taught you the secret ways?",
	"Who is beloved by the goddess?",
];
const rowsOf = (shipped, entries) => editorRows(shipped, entries);

describe("sanitiseEntries", () => {
	it("reads anything but an array as the book's", () => {
		for (const raw of [undefined, null, "x", 4, {}, { 0: null }]) expect(sanitiseEntries(raw, 4)).toBeNull();
	});
	it("pads a short list with the book's own and an all-book list is the book", () => {
		expect(sanitiseEntries([], 4)).toBeNull();
		expect(sanitiseEntries([null, { text: "New" }], 4)).toEqual([null, { text: "New" }, null, null]);
	});
	it("reads a non-object at a book index as the book's own", () => {
		expect(sanitiseEntries([5, "x", [], { text: "Kept" }], 4)).toEqual([null, null, null, { text: "Kept" }]);
	});
	it("reads a slot past the book with no text as removed, keeping its index and the slots around it", () => {
		expect(sanitiseEntries([null, null, null, null, { removed: true }], 4)).toEqual([null, null, null, null, { removed: true }]);
		expect(sanitiseEntries([null, null, null, null, null], 4)).toEqual([null, null, null, null, { removed: true }]);
		expect(sanitiseEntries([null, null, null, null, { text: "  " }], 4)).toEqual([null, null, null, null, { removed: true }]);
		// One bad slot no longer loses the added question beside it, so the next addition cannot take "A"'s index.
		const kept = sanitiseEntries([null, null, null, null, { text: "A" }, {}], 4);
		expect(kept).toEqual([null, null, null, null, { text: "A" }, { removed: true }]);
		expect(applyEdits(BOOK, kept, [...rowsOf(BOOK, kept), { index: null, text: "B" }]))
			.toEqual([null, null, null, null, { text: "A" }, { removed: true }, { text: "B" }]);
	});
	it("normalises text, keeps removed only when strictly true, drops unknown keys", () => {
		const out = sanitiseEntries([{ text: "  a\n b <your rock> ", extra: 1 }, { removed: "yes" }, { removed: true, junk: 2 }], 4);
		// Plain text: angle brackets are words the GM typed, kept (and escaped on the way to HTML).
		expect(out).toEqual([{ text: "a b <your rock>" }, null, { removed: true }, null]);
	});
	it("clips text to 200 characters", () => {
		expect(sanitiseEntries([{ text: "x".repeat(500) }], 4)[0].text).toHaveLength(200);
	});
});

describe("resolveStep", () => {
	it("with no entries hands back the book's own array", () => {
		const step = resolveStep(BOOK, null);
		expect(step.html).toBe(BOOK);
		expect(step.live).toEqual([0, 1, 2, 3]);
	});
	it("keeps removed questions in html and leaves them out of live", () => {
		const step = resolveStep(BOOK, [null, { text: "Reworded" }, { removed: true }, null, { text: "Added" }]);
		expect(step.html).toEqual([BOOK[0], "Reworded", BOOK[2], BOOK[3], "Added"]);
		expect(step.live).toEqual([0, 1, 3, 4]);
	});
	it("escapes custom text on its way to HTML", () => {
		const step = resolveStep(BOOK, [{ text: "<b>\"x\"</b> & y" }]);
		expect(step.html[0]).toBe("&lt;b&gt;&quot;x&quot;&lt;/b&gt; &amp; y");
	});
	it("a removed custom question still reads as its last wording", () => {
		expect(resolveStep(BOOK, [null, null, null, null, { text: "Gone", removed: true }]).html[4]).toBe("Gone");
	});
});

describe("editorRows", () => {
	it("shows the book's questions as plain text", () => {
		expect(rowsOf(BOOK, null)[1]).toEqual({ index: 1, text: "Whose heart & soul is entwined with yours?" });
	});
	it("skips removed questions and keeps the real index", () => {
		const rows = rowsOf(BOOK, [null, null, { removed: true }, null, { text: "Added" }]);
		expect(rows.map((r) => r.index)).toEqual([0, 1, 3, 4]);
		expect(rows[3].text).toBe("Added");
	});
});

describe("applyEdits", () => {
	it("an untouched edit is the book", () => {
		expect(applyEdits(BOOK, null, rowsOf(BOOK, null))).toBeNull();
	});
	it("a book question typed back to the book's own text is stored as the book's own", () => {
		const rows = rowsOf(BOOK, [null, { text: "Reworded" }]);
		rows[1].text = "Whose heart & soul is entwined with yours?";
		expect(applyEdits(BOOK, [null, { text: "Reworded" }, null, null], rows)).toBeNull();
	});
	it("rewords in place", () => {
		const rows = rowsOf(BOOK, null);
		rows[1].text = "Who do you love?";
		expect(applyEdits(BOOK, null, rows)).toEqual([null, { text: "Who do you love?" }, null, null]);
	});
	it("a missing or blank stored row is tombstoned, a reworded one keeps its wording", () => {
		const rows = rowsOf(BOOK, [null, { text: "Reworded" }]).filter((r) => r.index !== 2);
		rows[1].text = "   ";
		expect(applyEdits(BOOK, [null, { text: "Reworded" }, null, null], rows))
			.toEqual([null, { text: "Reworded", removed: true }, { text: BOOK[2], removed: true }, null]);
	});
	it("appends new rows in row order and drops blank ones", () => {
		const rows = [...rowsOf(BOOK, null), { index: null, text: "One" }, { index: null, text: "" }, { index: null, text: "Two" }];
		expect(applyEdits(BOOK, null, rows)).toEqual([null, null, null, null, { text: "One" }, { text: "Two" }]);
	});
	it("new rows go after every stored entry, tombstones included", () => {
		const stored = [null, null, null, null, { text: "Old", removed: true }];
		const rows = [...rowsOf(BOOK, stored), { index: null, text: "New" }];
		expect(applyEdits(BOOK, stored, rows)).toEqual([null, null, null, null, { text: "Old", removed: true }, { text: "New" }]);
	});
	it("drops new rows past the cap, never stored ones", () => {
		const rows = [...rowsOf(BOOK, null)];
		for (let i = 0; i < 10; i++) rows.push({ index: null, text: `Q${i}` });
		const out = applyEdits(BOOK, null, rows);
		expect(out.filter((e) => !e?.removed)).toHaveLength(MAX_LIVE_QUESTIONS);
		expect(out).toHaveLength(MAX_LIVE_QUESTIONS);
	});
	it("an already-removed entry absent from the rows stays exactly as stored", () => {
		const stored = [{ text: "Was", removed: true }, null, null, null];
		expect(applyEdits(BOOK, stored, rowsOf(BOOK, stored))).toEqual(stored);
	});
	it("a removed book question the rows bring back (Restore) is live again", () => {
		const stored = [null, null, { removed: true }, null];
		expect(applyEdits(BOOK, stored, rowsOf(BOOK, null))).toBeNull();
	});
	it("a row whose index is out of range reads as a new question", () => {
		expect(applyEdits(BOOK, null, [...rowsOf(BOOK, null), { index: 9, text: "Stray" }]))
			.toEqual([null, null, null, null, { text: "Stray" }]);
	});
	it("never mutates its arguments", () => {
		const stored = [null, { text: "R" }, null, null];
		const rows = rowsOf(BOOK, stored);
		const copy = JSON.parse(JSON.stringify({ stored, rows }));
		applyEdits(BOOK, stored, rows.slice(1));
		expect({ stored, rows }).toEqual(copy);
	});
});

describe("rebaseRows", () => {
	const base = [{ index: 0, text: "a" }, { index: 1, text: "b" }, { index: 2, text: "c" }, { index: 3, text: "d" }];
	it("keeps the other GM's addition and removal under this GM's rewording", () => {
		// Here: question 0 reworded. There: question 2 removed and a fifth added.
		const work = [{ index: 0, text: "Mine" }, { index: 1, text: "b" }, { index: 2, text: "c" }, { index: 3, text: "d" }];
		const incoming = [{ index: 0, text: "a" }, { index: 1, text: "b" }, { index: 3, text: "d" }, { index: 4, text: "Theirs" }];
		expect(rebaseRows(base, work, incoming).map((r) => [r.index, r.text]))
			.toEqual([[0, "Mine"], [1, "b"], [3, "d"], [4, "Theirs"]]);
	});
	it("takes their rewording of a row left alone here, and keeps this GM's removals and new rows", () => {
		const work = [{ index: 0, text: "a" }, { index: 1, text: "b" }, { index: 3, text: "d" }, { index: null, text: "New", key: "k" }];
		const incoming = [{ index: 0, text: "Theirs" }, { index: 1, text: "b" }, { index: 2, text: "c" }, { index: 3, text: "d" }];
		expect(rebaseRows(base, work, incoming)).toEqual([
			{ index: 0, text: "Theirs" }, { index: 1, text: "b" }, { index: 3, text: "d" }, { index: null, text: "New", key: "k" },
		]);
	});
	it("a row this GM changed outlives their removal of it; a question they brought back is inserted in order", () => {
		const work = [{ index: 1, text: "Changed" }, { index: 2, text: "c" }, { index: 3, text: "d" }];
		const incoming = [{ index: 0, text: "a" }, { index: 2, text: "c" }, { index: 3, text: "d" }, { index: 5, text: "Back" }];
		expect(rebaseRows(base.slice(1), work, incoming).map((r) => r.index)).toEqual([0, 1, 2, 3, 5]);
	});
	it("saved with applyEdits, both GMs' changes land", () => {
		const theirs = applyEdits(BOOK, null, [...rowsOf(BOOK, null).filter((r) => r.index !== 2), { index: null, text: "Fifth" }]);
		const start = rowsOf(BOOK, null);
		const work = start.map((r) => (r.index === 0 ? { ...r, text: "Reworded" } : r));
		const out = applyEdits(BOOK, theirs, rebaseRows(start, work, rowsOf(BOOK, theirs)));
		expect(out).toEqual([{ text: "Reworded" }, null, { text: bookQuestionText(BOOK[2]), removed: true }, null, { text: "Fifth" }]);
	});
});

describe("an index never changes across reword, remove, add and restore", () => {
	it("walks the round trip", () => {
		let stored = null;
		let rows = rowsOf(BOOK, stored);
		rows[1].text = "Reworded";
		stored = applyEdits(BOOK, stored, rows);
		rows = rowsOf(BOOK, stored).filter((r) => r.index !== 2);
		stored = applyEdits(BOOK, stored, rows);
		rows = [...rowsOf(BOOK, stored), { index: null, text: "X" }];
		stored = applyEdits(BOOK, stored, rows);
		// A removed book question writes its wording down, so a later release rewording slot 2 does not
		// move answers given to this one under the new words.
		expect(stored).toEqual([null, { text: "Reworded" }, { text: BOOK[2], removed: true }, null, { text: "X" }]);
		expect(resolveStep(["k", "l", "A later release's wording", "m"], stored).html[2]).toBe(BOOK[2]);
		const html = resolveStep(BOOK, stored).html;
		expect([html[0], html[2], html[3], html[4]]).toEqual([BOOK[0], BOOK[2], BOOK[3], "X"]);
		// The editor's Restore (the book's four as rows) puts the book back and tombstones the added one.
		expect(applyEdits(BOOK, stored, rowsOf(BOOK, null))).toEqual([null, null, null, null, { text: "X", removed: true }]);
	});
	it("with nothing added, restore is the book", () => {
		const rows = rowsOf(BOOK, null).filter((r) => r.index !== 0);
		expect(applyEdits(BOOK, applyEdits(BOOK, null, rows), rowsOf(BOOK, null))).toBeNull();
	});
});

describe("isCustomised", () => {
	it("is false for the book and for a list holding only tombstones past it", () => {
		expect(isCustomised(BOOK, null)).toBe(false);
		expect(isCustomised(BOOK, [null, null, null, null, { text: "X", removed: true }])).toBe(false);
	});
	it("is true for a rewording, a removal or an addition", () => {
		expect(isCustomised(BOOK, [null, { text: "R" }, null, null])).toBe(true);
		expect(isCustomised(BOOK, [{ removed: true }, null, null, null])).toBe(true);
		expect(isCustomised(BOOK, [null, null, null, null, { text: "A" }])).toBe(true);
	});
	it("a book index holding the book's own text is not a change", () => {
		expect(isCustomised(BOOK, [{ text: bookQuestionText(BOOK[0]) }, null, null, null])).toBe(false);
	});
});
