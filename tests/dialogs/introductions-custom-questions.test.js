// The GM's question lists, as every reader sees them: introDataFor / step4Questions (the dialog,
// the Chronicle, the relationship map) and liveQuestionIndexes (what the picker offers).
// What this protects: a world that never edited reads the book's own object, and an answer given
// to a question keeps its question after that question is reworded or removed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	INTRO_PLAYBOOK_DATA, introDataFor, step4Questions, step6Questions, liveQuestionIndexes, introQuestionOverrides,
	narrationPrompt, addedPrompts, NARRATION_PROMPTS,
} from "../../module/dialogs/introductions-data.js";
import { introQaPairs, buildChroniclePages, mergeChronicleSections } from "../../module/utils/chronicle-core.js";
import { invalidatePlaybookCatalog } from "../../module/playbooks/playbook-catalog.js";

let overrides;

function useOverrides(value) {
	overrides = value;
	invalidatePlaybookCatalog();
	vi.stubGlobal("game", {
		items: Object.assign([], { get: () => null }),
		settings: { get: (_ns, key) => (key === "introductionsQuestions" ? overrides : undefined) },
	});
}

beforeEach(() => useOverrides({}));
afterEach(() => { vi.unstubAllGlobals(); invalidatePlaybookCatalog(); });

const FOX = INTRO_PLAYBOOK_DATA["the-fox"];

describe("with no edits", () => {
	it("a book playbook reads its own object", () => {
		expect(introDataFor("the-fox")).toBe(FOX);
		expect(liveQuestionIndexes("the-fox", "step4")).toEqual([0, 1, 2, 3]);
	});
	it("an override that comes out as the book still reads the book's object", () => {
		useOverrides({ "the-fox": { step4: [null, null, null, null] } });
		expect(introDataFor("the-fox")).toBe(FOX);
	});
});

describe("with the GM's edits", () => {
	it("a reworded question is escaped at its index, the book's elsewhere", () => {
		useOverrides({ "the-fox": { step4: [null, { text: "Who <b>loves</b> you & why?" }] } });
		const step4 = step4Questions("the-fox");
		// Plain text, escaped whole: what the GM typed is what the table reads.
		expect(step4[1]).toBe("Who &lt;b&gt;loves&lt;/b&gt; you &amp; why?");
		expect([step4[0], step4[2], step4[3]]).toEqual([FOX.step4[0], FOX.step4[2], FOX.step4[3]]);
		expect(step6Questions("the-fox")).toBe(FOX.step6);
		expect(introDataFor("the-fox").step3).toBe(FOX.step3);
	});
	it("a removed question still resolves; the added one goes on the end", () => {
		useOverrides({ "the-fox": { step4: [null, null, { removed: true }, null, { text: "Who owes you?" }] } });
		expect(step4Questions("the-fox")).toHaveLength(5);
		expect(step4Questions("the-fox")[2]).toBe(FOX.step4[2]);
		expect(liveQuestionIndexes("the-fox", "step4")).toEqual([0, 1, 3, 4]);
		expect(liveQuestionIndexes("the-fox", "step6")).toEqual([0, 1, 2, 3]);
	});
	it("every question removed offers none", () => {
		useOverrides({ "the-fox": { step6: [{ removed: true }, { removed: true }, { removed: true }, { removed: true }] } });
		expect(liveQuestionIndexes("the-fox", "step6")).toEqual([]);
	});
});

describe("the Chronicle reads answers through the edited list", () => {
	it("an answer to a removed question keeps its prompt; one to an added question gets its text", () => {
		useOverrides({ "the-fox": { step4: [null, null, { removed: true }, null, { text: "Who taught you & when?" }] } });
		const record = { step4: { answers: [{ q: 2, a: "Old answer" }, { q: 4, a: "New answer" }] } };
		const { step4 } = introQaPairs(record, "the-fox");
		expect(step4.find(p => p.answer === "Old answer").prompt).toBe("Whose respect means the world to you?");
		expect(step4.find(p => p.answer === "New answer").prompt).toBe("Who taught you & when?");
	});
	it("a reworded question is what the pair prints, at the same index", () => {
		useOverrides({ "the-fox": { step4: [{ text: "Who is family?" }] } });
		const { step4 } = introQaPairs({ step4: { answers: [{ q: 0, a: "Mum" }] } }, "the-fox");
		expect(step4[0]).toMatchObject({ prompt: "Who is family?", q: 0 });
	});
});

describe("reads defensively", () => {
	it("ignores an override keyed by a homebrew or unknown slug", () => {
		useOverrides({ "homebrew-x": { step4: [{ text: "Nope" }] } });
		expect(introDataFor("homebrew-x")).toBeNull();
		expect(liveQuestionIndexes("homebrew-x", "step4")).toEqual([]);
	});
	it("falls back to the book on junk", () => {
		for (const junk of [null, "x", [], { "the-fox": "x" }, { "the-fox": { step4: "x" } }]) {
			useOverrides(junk);
			expect(step4Questions("the-fox")).toEqual(FOX.step4);
			expect(liveQuestionIndexes("the-fox", "step4")).toEqual([0, 1, 2, 3]);
		}
	});
	it("reads a removed slot past the book as offered nowhere, the book's four unchanged", () => {
		useOverrides({ "the-fox": { step4: [null, null, null, null, { removed: true }] } });
		expect(step4Questions("the-fox").slice(0, 4)).toEqual(FOX.step4);
		expect(liveQuestionIndexes("the-fox", "step4")).toEqual([0, 1, 2, 3]);
	});
	it("with no game at all, everything is the book's and nothing throws", () => {
		vi.stubGlobal("game", undefined);
		expect(introQuestionOverrides()).toEqual({});
		expect(introDataFor("the-fox")).toBe(FOX);
		expect(liveQuestionIndexes("the-fox", "step4")).toEqual([0, 1, 2, 3]);
	});
	it("a settings read that throws (not registered yet) is the book's", () => {
		vi.stubGlobal("game", { settings: { get: () => { throw new Error("not registered"); } } });
		expect(introDataFor("the-fox")).toBe(FOX);
	});
});

describe("the narration prompts", () => {
	const page = (answers) => buildChroniclePages({ pcs: [{ id: "a", name: "Cora", slug: "the-fox" }], introAnswers: { a: answers } })[0];

	it("are the book's until reworded; the third is the playbook's", () => {
		expect(narrationPrompt("r1")).toBe(NARRATION_PROMPTS.r1);
		useOverrides({ narration: { r1: [{ text: "Who <i>are</i> you?" }], r2: [{ removed: true }] }, "the-fox": { step3: [{ text: "lie to us." }] } });
		expect(narrationPrompt("r1")).toBe("Who &lt;i&gt;are&lt;/i&gt; you?");
		expect(narrationPrompt("r2")).toBe(NARRATION_PROMPTS.r2);
		expect(introDataFor("the-fox").step3).toBe("lie to us.");
		expect(introDataFor("the-fox").step4).toBe(FOX.step4);
	});

	it("an unedited page prints as it always did; a reworded prompt goes above its answer, escaped", () => {
		expect(page({ r1: "Cora." }).sections[0].body).toBe("<p>Cora.</p>");
		// Stored words the same as the book's are not the GM's own.
		useOverrides({ narration: { r1: [{ text: NARRATION_PROMPTS.r1.replace(/<[^>]*>/g, "") }] } });
		expect(page({ r1: "Cora." }).sections[0].body).toBe("<p>Cora.</p>");
		useOverrides({ narration: { r1: [{ text: "say <who> you are" }] } });
		expect(page({ r1: "Cora." }).sections[0].body).toBe("<p><strong>Say &lt;who&gt; you are</strong></p><p>Cora.</p>");
		expect(page({ r2: "A cart." }).cleared).toContain("Introduction");
	});

	it("added prompts print as question and answer, a removed one's answer included", () => {
		useOverrides({ narration: { added: [{ text: "Lost & found?", removed: true }, { text: "Why stay?" }] } });
		expect(addedPrompts().live).toEqual([1]);
		const qa = page({ x0: "A ring.", x1: "Love.", x7: "stray" }).sections.find(s => s.heading === "The GM's questions");
		expect(qa.pairs).toEqual([{ prompt: "Lost & found?", answer: "A ring." }, { prompt: "Why stay?", answer: "Love." }]);
	});

	it("an added answer retyped follows in place, and one the GM edited in the journal is left alone", () => {
		useOverrides({ narration: { added: [{ text: "Why stay?" }] } });
		const first = mergeChronicleSections([], page({ x0: "Lo" }).sections);
		const second = mergeChronicleSections(first.sections, page({ x0: "Love." }).sections, first);
		expect(second.sections[0].pairs).toEqual([{ prompt: "Why stay?", answer: "Love." }]);
		second.sections[0].pairs[0].answer = "GM's words";
		const third = mergeChronicleSections(second.sections, page({ x0: "Love and debt." }).sections, second);
		expect(third.sections[0].pairs).toEqual([{ prompt: "Why stay?", answer: "GM's words" }]);
	});
});
