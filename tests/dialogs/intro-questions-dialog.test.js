// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRepo } from "../fakes/css.js";
import { systemHandlebars } from "../fakes/hbs.js";
import { IntroQuestionsDialog } from "../../module/dialogs/IntroQuestionsDialog.js";
import { StonetopDialog } from "../../module/utils/stonetop-dialog.js";
import { INTRO_PLAYBOOK_DATA } from "../../module/dialogs/introductions-data.js";
import { invalidatePlaybookCatalog } from "../../module/playbooks/playbook-catalog.js";

// "Introduction Questions": the GM's editor for the table's prompts and each book playbook's lists.
//
// What this pins: the template is wired to the rows it was given (one field per row, its key on
// the field and its remove button, labels on the icon-only X, the cap and Restore shown only when
// they apply, the GM's text escaped), and the window's save writes the lists applyEdits works out
// from the rows, re-read against the setting as it is at save time.

const template = systemHandlebars().compile(readRepo("templates/dialogs/intro-questions.hbs"));

const step = (over = {}) => ({
	key: "step4", title: "Bonds & ties", hint: "Each player answers these.",
	rows: [
		{ key: "step4:0", text: "Who is your closest kin?", removeTip: "Remove this question", label: "Bonds & ties, question 1", removeLabel: "Remove Bonds & ties question 1" },
		{ key: "step4:new-1", text: "", removeTip: "Remove this question", label: "Bonds & ties, question 2", removeLabel: "Remove Bonds & ties question 2" },
	],
	maxChars: 200, addLabel: "Add a question", restoreLabel: "Restore the book's questions", emptyNote: "", isSingle: false,
	isEmpty: false, isFull: false, fullTooltip: "A step holds up to 8 questions", canRestore: true, isCustomised: false,
	...over,
});
const data = ({ steps, ...over } = {}) => ({
	tabs: [
		{ key: "the-fox", title: "The Fox", icon: "fa-mask", count: "edited", selected: true },
		{ key: "the-heavy", title: "The Heavy", icon: "fa-hand-fist", count: "", selected: false },
	],
	page: { title: "The Fox", icon: "fa-mask", sub: "Asked of every character with this playbook in this world.", steps: steps ?? [step()] },
	showHomebrewNote: false,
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
	});

	it("draws the rail with the page on screen marked current, and edited ones said so", () => {
		const html = template(data());
		const tabs = [...html.matchAll(/<button[^>]*stonetop-intro-questions-tab"[^>]*>/g)].map(m => m[0]);
		expect(tabs).toHaveLength(2);
		expect(tabs[0]).toMatch(/data-tab="the-fox" data-iq-focus="tab:the-fox" aria-current="true"/);
		expect(tabs[1]).not.toContain("aria-current");
		expect(html.match(/>edited</g)).toHaveLength(1);
	});

	it("disables Add at the cap and says why", () => {
		expect(template(data())).not.toMatch(/stonetop-intro-questions-add"[^>]*disabled/);
		const full = template(data({ steps: [step({ isFull: true })] }));
		// aria-disabled, not disabled: a disabled button takes no hover, so its tooltip never shows.
		expect(full).toMatch(/stonetop-intro-questions-add"[^>]*aria-disabled="true" data-tooltip="A step holds up to 8 questions"/);
		expect(full).not.toMatch(/stonetop-intro-questions-add"[^>]*\sdisabled[\s>]/);
	});

	it("offers Restore only on a customised step, drawn hidden until then, and never where there is no book", () => {
		const restore = over => template(data({ steps: [step(over)] })).match(/<button[^>]*stonetop-intro-questions-restore[^>]*>/)?.[0];
		expect(restore({})).toMatch(/ hidden>$/);
		expect(restore({ isCustomised: true })).not.toContain("hidden");
		expect(template(data())).toContain("Restore the book&#x27;s questions");
		expect(restore({ canRestore: false, isCustomised: true })).toBeUndefined();
	});

	it("escapes the GM's text inside the field's value", () => {
		const rows = [{ key: "step4:0", text: '<b>"x"</b>', label: "l", removeLabel: "r" }];
		const html = template(data({ steps: [step({ rows })] }));
		expect(html).toContain('value="&lt;b&gt;&quot;x&quot;&lt;/b&gt;"');
		expect(html).not.toContain("<b>");
	});

	it("points at the Playbook Builder only when there are homebrew playbooks", () => {
		expect(template(data())).not.toContain("Playbook Builder");
		expect(template(data({ showHomebrewNote: true }))).toContain("Playbook Builder");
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
			settings: {
				get: (_ns, key) => store[key],
				set: vi.fn(async (_ns, key, value) => { store[key] = value; return value; }),
			},
		});
		vi.stubGlobal("ui", { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });
	});
	afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); invalidatePlaybookCatalog(); });

	const dialogOn = (owner) => {
		const d = new IntroQuestionsDialog({ owner });
		d.close = vi.fn(async () => {});
		return d;
	};

	const edited = (d) => d.getData().tabs.filter(t => t.count === "edited").map(t => t.key);

	it("a player gets a warning and no window", () => {
		game.user.isGM = false;
		expect(IntroQuestionsDialog.open()).toBeNull();
		expect(ui.notifications.warn).toHaveBeenCalled();
	});

	it("shows the book's questions as plain text and asks nothing on close when untouched", () => {
		const d = dialogOn("the-blessed");
		const { page: { steps }, tabs } = d.getData();
		expect(steps.map(s => s.key)).toEqual(["step3", "step4", "step6"]);
		expect(steps[1].rows[1].text).toBe("Whose heart & soul is entwined with yours?");
		expect(tabs.map(t => t.key)).toEqual(["narration", ...Object.keys(INTRO_PLAYBOOK_DATA)]);
		expect(tabs.filter(t => t.selected).map(t => t.title)).toEqual(["The Blessed"]);
		expect(tabs.filter(t => t.count)).toEqual([]);
		expect(tabs.every(t => /^fa-/.test(t.icon))).toBe(true);
		expect(d._workState()).toEqual({});
		d._owner = "the-fox";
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
		expect(edited(d)).toEqual(["the-fox"]);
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
		expect(edited(dialogOn("the-fox"))).toEqual([]);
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
		d._owner = "the-heavy";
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
		d._owner = "narration";
		d.getData();
		d._work.narration.r1[0].text = "Say who you are.";
		d._work.narration.added.push({ index: null, text: "What did you lose last winter?", key: "added:new-1" });
		d._work["the-fox"].step3[0].text = "tell us your worst lie.";
		expect(edited(d)).toEqual(["narration", "the-fox"]);
		await d._save();
		expect(store.introductionsQuestions).toEqual({
			narration: { r1: [{ text: "Say who you are." }], added: [{ text: "What did you lose last winter?" }] },
			"the-fox": { step3: [{ text: "tell us your worst lie." }] },
		});
	});

	it("a book prompt cleared goes back to the book's; an added one removed leaves its tombstone", async () => {
		store.introductionsQuestions = { narration: { r1: [{ text: "Mine" }], added: [{ text: "A" }, { text: "B" }] } };
		const d = dialogOn("narration");
		d.getData();
		d._work.narration.r1[0].text = " ";
		d._work.narration.added.splice(0, 1);
		await d._save();
		expect(store.introductionsQuestions).toEqual({ narration: { added: [{ text: "A", removed: true }, { text: "B" }] } });
	});

	it("draws a book prompt as one field with no remove or Add, and never offers Restore for added ones", () => {
		store.introductionsQuestions = { narration: { r1: [{ text: "Mine" }], added: [{ text: "A" }] } };
		const [r1, r2, added] = dialogOn("narration").getData().page.steps;
		expect([r1.isSingle, r1.isCustomised, r2.isCustomised]).toEqual([true, true, false]);
		expect([r1, r2, added].map(s => s.canRestore)).toEqual([true, true, false]);
		const html = template(data({ steps: [r1] }));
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

	it("numbers each step as the playbooks print it, and the GM's own prompts not at all", () => {
		const headings = owner => [...template(dialogOn(owner).getData()).matchAll(/<h3[^>]*>([^<]*)</g)].map(m => m[1]);
		expect(headings("narration")).toEqual(["1. Introduce yourself", "2. Possessions &amp; contribution", "Your own prompts"]);
		expect(headings("the-fox")).toEqual(["3. Your place in Stonetop", "4. Bonds &amp; ties", "6. Asking the others"]);
	});

	it("a save past the cap turns to the page that holds too many", async () => {
		const d = dialogOn("narration");
		d.render = vi.fn();
		d.getData();
		d._rowsFor("the-fox");
		for (let i = 1; i <= 9; i++) d._work["the-fox"].step4.push({ index: null, text: `Mine ${i}`, key: `step4:new-${i}` });
		await expect(d._save()).rejects.toThrow();
		expect(d._owner).toBe("the-fox");
		// And to the last of them typed, not left at the page's top with the keyboard let go.
		expect([d._focusAfterRender, d._revealFocus]).toEqual(["step4:new-9", true]);
	});

	it("a window already open turns to the page asked for, the table's for a homebrew slug or none", () => {
		const d = dialogOn("the-fox");
		d.render = vi.fn();
		d.rendered = true;
		d.bringToTop = vi.fn();
		vi.stubGlobal("ui", { ...ui, windows: { 1: d } });
		for (const [slug, page] of [["the-judge", "the-judge"], [null, "narration"], ["the-fox", "the-fox"], ["homebrew-x", "narration"]]) {
			IntroQuestionsDialog.open({ slug });
			expect(d._owner).toBe(page);
		}
		expect(d.render).toHaveBeenCalledTimes(4);
		expect(IntroQuestionsDialog.open()).toBe(d);
		expect(d.render).toHaveBeenCalledTimes(4);
		expect(d.bringToTop).toHaveBeenCalledTimes(5);
	});

	it("a minimized window asked for again is restored, not just restacked", () => {
		const d = dialogOn("the-fox");
		Object.assign(d, { render: vi.fn(), rendered: true, bringToTop: vi.fn(), maximize: vi.fn() });
		vi.stubGlobal("ui", { ...ui, windows: { 1: d } });
		IntroQuestionsDialog.open({ slug: "the-fox" });
		expect(d.maximize).not.toHaveBeenCalled();
		d._minimized = true;
		IntroQuestionsDialog.open({ slug: "the-fox" });
		expect(d.maximize).toHaveBeenCalledTimes(1);
	});

	it("another GM's save waits for an input method to finish its word before it redraws", () => {
		const d = dialogOn("the-fox");
		Object.assign(d, { render: vi.fn(), rendered: true });
		const root = document.createElement("div");
		root.innerHTML = template(d.getData());
		vi.spyOn(StonetopDialog.prototype, "activateListeners").mockImplementation(() => {});
		d.activateListeners([root]);
		const field = root.querySelector('input[data-row-key="step4:0"]');
		const fire = name => field.dispatchEvent(new Event(name, { bubbles: true }));
		fire("compositionstart");
		d._onSettingChanged();
		expect(d.render).not.toHaveBeenCalled();
		fire("compositionend");
		expect(d.render).toHaveBeenCalledTimes(1);
		// Nothing owed, nothing drawn.
		fire("compositionstart");
		fire("compositionend");
		expect(d.render).toHaveBeenCalledTimes(1);
	});

	it("keeps the place of both columns that scroll, as the template draws them", () => {
		const root = document.createElement("div");
		root.innerHTML = template(data());
		const selectors = dialogOn("the-fox")._keptScrollSelectors();
		expect(selectors).toHaveLength(2);
		for (const sel of selectors) expect(root.querySelector(sel), sel).toBeTruthy();
	});

	it("the rail stays where it was scrolled to when the page turns", async () => {
		const d = dialogOn("the-fox");
		const draw = () => {
			const root = document.createElement("div");
			root.innerHTML = template(d.getData());
			d.element = [root];
		};
		const rail = () => d.element[0].querySelector(".stonetop-guide-toc");
		vi.spyOn(StonetopDialog.prototype, "_render").mockImplementation(async () => { draw(); d._drawnPlaceKey = d._owner; });
		await d._render(false, {});
		rail().scrollTop = 120;
		d._owner = "the-would-be-hero";
		await d._render(false, {});
		expect(rail().scrollTop).toBe(120);
	});

	it("marks the page and its step's Restore as the words are typed, and unmarks them typed back", () => {
		const d = dialogOn("the-fox");
		const root = document.createElement("div");
		root.innerHTML = template(d.getData());
		vi.spyOn(StonetopDialog.prototype, "activateListeners").mockImplementation(() => {});
		d.activateListeners([root]);
		const tab = root.querySelector('[data-tab="the-fox"]');
		const restore = key => root.querySelector(`[data-step-key="${key}"] .stonetop-intro-questions-restore`).hidden;
		const field = root.querySelector('input[data-row-key="step4:0"]');
		const book = field.value;
		const type = value => { field.value = value; field.dispatchEvent(new Event("input")); };
		const mark = () => tab.querySelector(".stonetop-guide-toc-count");

		expect(mark()).toBeNull();
		type("Who owes you?");
		expect([mark().textContent, mark().dataset.tooltip]).toEqual(["edited", "Not as the book prints it"]);
		expect([restore("step4"), restore("step6")]).toEqual([false, true]);
		type("Who owes you most?");
		expect(root.querySelectorAll(".stonetop-guide-toc-count")).toHaveLength(1);
		type(book);
		expect(mark()).toBeNull();
		expect(restore("step4")).toBe(true);
	});

	it("starts on a book playbook's page, or Everyone's for a homebrew slug or none", () => {
		for (const owner of ["homebrew-x", null, undefined]) expect(new IntroQuestionsDialog({ owner })._owner).toBe("narration");
		expect(new IntroQuestionsDialog({ owner: "the-judge" })._owner).toBe("the-judge");
	});
});
