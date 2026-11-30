import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import Handlebars from "handlebars";
import { IntroQuestionsDialog } from "../../module/dialogs/IntroQuestionsDialog.js";
import { INTRO_PLAYBOOK_DATA } from "../../module/dialogs/introductions-data.js";
import { invalidatePlaybookCatalog } from "../../module/playbooks/playbook-catalog.js";

// "Introduction Questions": the GM's editor for a book playbook's two question lists.
//
// What this pins: the template is wired to the rows it was given (one field per row, its key on
// the field and its remove button, labels on the icon-only X, the cap and Restore shown only when
// they apply, the GM's text escaped), and the window's save writes the lists applyEdits works out
// from the rows, re-read against the setting as it is at save time.

const ROOT = path.resolve(import.meta.dirname, "../..");
const template = Handlebars.compile(fs.readFileSync(path.join(ROOT, "templates/dialogs/intro-questions.hbs"), "utf8"));

const step = (over = {}) => ({
	key: "step4", title: "Bonds & ties", hint: "Each player answers these.",
	rows: [
		{ key: "step4:0", text: "Who is your closest kin?", removeTip: "Remove this question", label: "Bonds & ties, question 1", removeLabel: "Remove Bonds & ties question 1" },
		{ key: "step4:new-1", text: "", removeTip: "Remove this question", label: "Bonds & ties, question 2", removeLabel: "Remove Bonds & ties question 2" },
	],
	maxChars: 200, addLabel: "Add a question", restoreLabel: "Restore the book's questions", emptyNote: "", isSingle: false,
	isEmpty: false, isFull: false, fullTooltip: "A step holds up to 8 questions", isCustomised: false,
	...over,
});
const data = ({ steps, ...over } = {}) => ({
	playbooks: [{ slug: "the-fox", name: "The Fox (edited)", isSelected: true }, { slug: "the-heavy", name: "The Heavy", isSelected: false }],
	groups: [{ key: "playbook", title: "For The Fox", isPlaybook: true, steps: steps ?? [step()] }],
	hasHomebrew: false,
	...over,
});

describe("the editor template", () => {
	it("draws one field per row, keyed on the field and its remove button", () => {
		const html = template(data());
		const fields = [...html.matchAll(/<input type="text"[^>]*data-row-key="([^"]+)"/g)].map(m => m[1]);
		expect(fields).toEqual(["step4:0", "step4:new-1"]);
		const removes = [...html.matchAll(/<button[^>]*stonetop-intro-questions-remove[^>]*>/g)].map(m => m[0]);
		expect(removes).toHaveLength(2);
		for (const b of removes) {
			expect(b).toMatch(/aria-label="Remove Bonds &amp; ties question \d"/);
			expect(b).toContain('data-tooltip="Remove this question"');
			expect(b).not.toContain("title=");
		}
		expect(html).toContain('<option value="the-fox" selected>The Fox (edited)</option>');
	});

	it("disables Add at the cap and says why", () => {
		expect(template(data())).not.toMatch(/stonetop-intro-questions-add"[^>]*disabled/);
		const full = template(data({ steps: [step({ isFull: true })] }));
		// aria-disabled, not disabled: a disabled button takes no hover, so its tooltip never shows.
		expect(full).toMatch(/stonetop-intro-questions-add"[^>]*aria-disabled="true" data-tooltip="A step holds up to 8 questions"/);
		expect(full).not.toMatch(/stonetop-intro-questions-add"[^>]*\sdisabled[\s>]/);
	});

	it("offers Restore only on a customised step", () => {
		expect(template(data())).not.toContain("stonetop-intro-questions-restore");
		expect(template(data({ steps: [step({ isCustomised: true })] }))).toContain("Restore the book&#x27;s questions");
	});

	it("escapes the GM's text inside the field's value", () => {
		const rows = [{ key: "step4:0", text: '<b>"x"</b>', label: "l", removeLabel: "r" }];
		const html = template(data({ steps: [step({ rows })] }));
		expect(html).toContain('value="&lt;b&gt;&quot;x&quot;&lt;/b&gt;"');
		expect(html).not.toContain("<b>");
	});

	it("points at the Playbook Builder only when there are homebrew playbooks", () => {
		expect(template(data())).not.toContain("Playbook Builder");
		expect(template(data({ hasHomebrew: true }))).toContain("Playbook Builder");
	});

	it("says a step with no questions is sat out", () => {
		const html = template(data({ steps: [step({ rows: [], isEmpty: true, emptyNote: "No questions: characters with this playbook sit this step out." })] }));
		expect(html).toContain("sit this step out");
		expect(html).not.toContain("stonetop-intro-questions-list");
	});
});

describe("the editor window", () => {
	let store;
	beforeEach(() => {
		store = { introductionsQuestions: {} };
		invalidatePlaybookCatalog();
		vi.stubGlobal("game", {
			user: { isGM: true },
			items: Object.assign([], { get: () => null }),
			actors: { contents: [] },
			settings: {
				get: (_ns, key) => store[key],
				set: vi.fn(async (_ns, key, value) => { store[key] = value; return value; }),
			},
		});
		vi.stubGlobal("ui", { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });
	});
	afterEach(() => { vi.unstubAllGlobals(); invalidatePlaybookCatalog(); });

	const dialogOn = (slug) => {
		const d = new IntroQuestionsDialog({ slug });
		d.close = vi.fn(async () => {});
		return d;
	};

	it("a player gets a warning and no window", () => {
		game.user.isGM = false;
		expect(IntroQuestionsDialog.open()).toBeNull();
		expect(ui.notifications.warn).toHaveBeenCalled();
	});

	it("shows the book's questions as plain text and asks nothing on close when untouched", () => {
		const d = dialogOn("the-blessed");
		const { groups, playbooks } = d.getData();
		const { steps } = groups[1];
		expect(steps.map(s => s.key)).toEqual(["step3", "step4", "step6"]);
		expect(steps[1].rows[1].text).toBe("Whose heart & soul is entwined with yours?");
		expect(playbooks.find(p => p.slug === "the-blessed").name).toBe("The Blessed");
		expect(d._workState()).toEqual({});
		d._slug = "the-fox";
		d.getData();
		expect(d._workState()).toEqual({});
	});

	it("saves a reword, a removal and an addition by index", async () => {
		const d = dialogOn("the-fox");
		d.getData();
		const rows = d._work["the-fox"].step4;
		rows[1].text = "Who do you love?";
		rows.splice(2, 1);
		rows.push({ index: null, text: "Who owes you?", key: "step4:new-1" });
		expect(Object.keys(d._workState())).toEqual(["the-fox"]);
		expect(d.getData().playbooks.find(p => p.slug === "the-fox").name).toBe("The Fox (edited)");
		await d._save();
		expect(store.introductionsQuestions).toEqual({
			"the-fox": { step4: [null, { text: "Who do you love?" }, { text: "Whose respect means the world to you?", removed: true }, null, { text: "Who owes you?" }] },
		});
		expect(d.close).toHaveBeenCalledWith({ discard: true });
	});

	it("restoring the book after an addition keeps only the tombstone, and no longer reads as edited", async () => {
		store.introductionsQuestions = { "the-fox": { step4: [null, { text: "R" }, null, null, { text: "Added" }] } };
		const d = dialogOn("the-fox");
		d.getData();
		d._work["the-fox"].step4 = d._work["the-fox"].step4.filter(r => r.index < 4).map((r, i) => ({ ...r, text: i === 1 ? "Who holds the reins to your heart?" : r.text }));
		await d._save();
		expect(store.introductionsQuestions["the-fox"].step4).toEqual([null, null, null, null, { text: "Added", removed: true }]);
		expect(new IntroQuestionsDialog({ slug: "the-fox" }).getData().playbooks.find(p => p.slug === "the-fox").name).toBe("The Fox");
	});

	it("an edit put back to the book stores nothing for that playbook", async () => {
		store.introductionsQuestions = { "the-fox": { step6: [{ text: "Reworded" }] }, "the-heavy": { step4: [{ removed: true }] } };
		const d = dialogOn("the-fox");
		d.getData();
		d._work["the-fox"].step6[0].text = "Which one of you joined me in my latest hijinx?";
		await d._save();
		expect(store.introductionsQuestions).toEqual({ "the-heavy": { step4: [{ removed: true }] } });
	});

	it("skips the write when nothing changed", async () => {
		const d = dialogOn("the-fox");
		d.getData();
		await d._save();
		expect(game.settings.set).not.toHaveBeenCalled();
	});

	it("a failed write is announced and the window stays open", async () => {
		game.settings.set = vi.fn(async () => { throw new Error("denied"); });
		vi.spyOn(console, "error").mockImplementation(() => {});
		const d = dialogOn("the-fox");
		d.getData();
		d._work["the-fox"].step4[0].text = "Changed";
		await expect(d._save()).rejects.toThrow("denied");
		expect(ui.notifications.error).toHaveBeenCalledWith("Couldn't save the introduction questions.");
		expect(d.close).not.toHaveBeenCalled();
	});

	it("a save writes only the steps touched here, so another GM's save to a step merely viewed survives", async () => {
		const d = dialogOn("the-fox");
		d.getData(); // The Fox viewed, untouched
		// Another GM adds a fifth Fox question and removes the second, then saves.
		const theirs = { "the-fox": { step4: [null, { text: "Gone", removed: true }, null, null, { text: "Theirs" }] } };
		store.introductionsQuestions = theirs;
		d._slug = "the-heavy";
		d.getData();
		d._work["the-heavy"].step4[0].text = "Mine";
		await d._save();
		expect(store.introductionsQuestions["the-fox"]).toEqual(theirs["the-fox"]);
		expect(store.introductionsQuestions["the-heavy"].step4[0]).toEqual({ text: "Mine" });
	});

	it("another GM's save rebuilds the untouched steps of an open editor and asks nothing on close", () => {
		const d = dialogOn("the-fox");
		d.rendered = true;
		d.render = vi.fn();
		d.getData();
		d._work["the-fox"].step6[0].text = "Still typing";
		store.introductionsQuestions = { "the-fox": { step4: [null, { removed: true }] } };
		d._onSettingChanged();
		expect(d._work["the-fox"].step4.map(r => r.index)).toEqual([0, 2, 3]);
		expect(d._work["the-fox"].step6[0].text).toBe("Still typing");
		expect(Object.keys(d._workState()["the-fox"])).toEqual(["step6"]);
		expect(d.render).toHaveBeenCalled();
	});

	it("two GMs editing the same step: the later save keeps the earlier one's addition and removal", async () => {
		const d = dialogOn("the-fox");
		d.rendered = true;
		d.render = vi.fn();
		d.getData();
		d._work["the-fox"].step4[1].text = "Mine";
		// Another GM adds a fifth question and removes the fourth, then saves.
		const book3 = d._work["the-fox"].step4[3].text;
		store.introductionsQuestions = { "the-fox": { step4: [null, null, null, { text: book3, removed: true }, { text: "Theirs" }] } };
		d._onSettingChanged();
		expect(d._work["the-fox"].step4.map(r => r.index)).toEqual([0, 1, 2, 4]);
		await d._save();
		expect(store.introductionsQuestions["the-fox"].step4)
			.toEqual([null, { text: "Mine" }, null, { text: book3, removed: true }, { text: "Theirs" }]);
	});

	it("saves the table's prompts beside the playbook's, and an untouched one not at all", async () => {
		const d = dialogOn("the-fox");
		d.getData();
		d._work.narration.r1[0].text = "Say who you are.";
		d._work.narration.added.push({ index: null, text: "What did you lose last winter?", key: "added:new-1" });
		d._work["the-fox"].step3[0].text = "tell us your worst lie.";
		await d._save();
		expect(store.introductionsQuestions).toEqual({
			narration: { r1: [{ text: "Say who you are." }], added: [{ text: "What did you lose last winter?" }] },
			"the-fox": { step3: [{ text: "tell us your worst lie." }] },
		});
	});

	it("a book prompt cleared goes back to the book's; an added one removed leaves its tombstone", async () => {
		store.introductionsQuestions = { narration: { r1: [{ text: "Mine" }], added: [{ text: "A" }, { text: "B" }] } };
		const d = dialogOn("the-fox");
		d.getData();
		d._work.narration.r1[0].text = " ";
		d._work.narration.added.splice(0, 1);
		await d._save();
		expect(store.introductionsQuestions).toEqual({ narration: { added: [{ text: "A", removed: true }, { text: "B" }] } });
	});

	it("draws a book prompt as one field with no remove or Add, and never offers Restore for added ones", () => {
		store.introductionsQuestions = { narration: { r1: [{ text: "Mine" }], added: [{ text: "A" }] } };
		const { groups } = dialogOn("the-fox").getData();
		const [r1, r2, added] = groups[0].steps;
		expect([r1.isSingle, r1.isCustomised, r2.isCustomised, added.isCustomised]).toEqual([true, true, false, false]);
		const html = template({ playbooks: [], groups: [{ ...groups[0], steps: [r1] }] });
		expect(html).toContain("<textarea");
		expect(html).not.toContain("stonetop-intro-questions-add");
		expect(html).not.toContain("stonetop-intro-questions-remove");
		expect(html).toContain("Restore the book&#x27;s prompt");
	});

	it("its own save is not merged back into the rows", async () => {
		const d = dialogOn("the-fox");
		d.rendered = true;
		d.render = vi.fn();
		d.getData();
		d._work["the-fox"].step4.push({ index: null, text: "Mine", key: "step4:new-1" });
		game.settings.set = vi.fn(async (_ns, key, value) => { store[key] = value; d._onSettingChanged(); });
		await d._save();
		expect(d._work["the-fox"].step4.filter(r => r.text === "Mine")).toHaveLength(1);
		expect(d.render).not.toHaveBeenCalled();
	});

	it("another GM's change that lands during a save that fails is merged then", async () => {
		const d = dialogOn("the-fox");
		d.rendered = true;
		d.render = vi.fn();
		d.getData();
		d._work["the-fox"].step6[0].text = "Mine";
		vi.spyOn(console, "error").mockImplementation(() => {});
		game.settings.set = vi.fn(async () => {
			store.introductionsQuestions = { "the-fox": { step4: [null, { removed: true }] } };
			d._onSettingChanged();
			throw new Error("denied");
		});
		await expect(d._save()).rejects.toThrow("denied");
		expect(d._work["the-fox"].step4.map(r => r.index)).toEqual([0, 2, 3]);
		expect(d._work["the-fox"].step6[0].text).toBe("Mine");
	});

	it("refuses a save that two GMs' additions put past the cap, rather than dropping questions", async () => {
		const d = dialogOn("the-fox");
		d.rendered = true;
		d.render = vi.fn();
		d.getData();
		for (let i = 1; i <= 4; i++) d._work["the-fox"].step4.push({ index: null, text: `Mine ${i}`, key: `step4:new-${i}` });
		store.introductionsQuestions = { "the-fox": { step4: [null, null, null, null, { text: "A" }, { text: "B" }, { text: "C" }] } };
		d._onSettingChanged();
		await expect(d._save()).rejects.toThrow();
		expect(ui.notifications.warn).toHaveBeenCalledWith(expect.stringContaining("Remove 3 before saving"));
		expect(game.settings.set).not.toHaveBeenCalled();
		expect(d.close).not.toHaveBeenCalled();
	});

	it("starts on a book playbook, never a homebrew slug", () => {
		expect(IntroQuestionsDialog._startingSlug("homebrew-x")).toBe(Object.keys(INTRO_PLAYBOOK_DATA)[0]);
		expect(IntroQuestionsDialog._startingSlug("the-judge")).toBe("the-judge");
	});
});
