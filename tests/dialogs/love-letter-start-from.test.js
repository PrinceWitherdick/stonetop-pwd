// @vitest-environment happy-dom
// "Start from an existing letter" on the Write a Love Letter window: a new letter is filled in from
// one of the book's examples or one already written (actors/character/love-letter-start.js), to be
// changed there.
//
// What breaks it quietly: the copy filling a style's fields while the window still shows the other
// style's panel (or no results at all, for a letter that rolls); the copy moving who the letter is
// for; a letter copied in over a typed one with nothing asked; and the letter it was copied from
// being written to when the new one is sent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Handlebars from "handlebars";
import { readRepo } from "../fakes/css.js";

const start = vi.hoisted(() => ({ pickStartingLetter: vi.fn(async () => null) }));
const asked = vi.hoisted(() => ({ confirmOutcome: vi.fn(async () => true) }));
vi.mock("../../module/actors/character/love-letter-start.js", async importOriginal => ({ ...(await importOriginal()), ...start }));
vi.mock("../../module/utils/ask-with-buttons.js", () => asked);

import { BOOK_LOVE_LETTERS } from "../../module/data/love-letter-examples.js";
import { buildLoveLetterData } from "../../module/actors/character/love-letters.js";
import { LoveLetterDialog } from "../../module/dialogs/LoveLetterDialog.js";

const example = id => buildLoveLetterData(BOOK_LOVE_LETTERS.find(e => e.id === id));
const RHIANNA = example("rhianna");
const VAHID = example("vahid");

function render(dialog) {
	const hb = Handlebars.create();
	hb.registerPartial("stonetop.format-key", readRepo("templates/dialogs/partials/format-key.hbs"));
	hb.registerHelper("localize", key => game.i18n.localize(String(key)));
	hb.registerHelper("eq", (a, b) => a === b);
	const host = document.createElement("div");
	host.innerHTML = hb.compile(readRepo("templates/dialogs/love-letter.hbs"))(dialog.getData());
	return host;
}

/** A drawn, wired window, in the document so `isConnected` reads as it does on screen. */
function open(options) {
	const dialog = new LoveLetterDialog(options);
	const form = render(dialog);
	document.body.append(form);
	// The test frame's Application has no listeners of its own to call up to.
	Application.prototype.activateListeners = () => {};
	try { dialog.activateListeners([form]); }
	finally { delete Application.prototype.activateListeners; }
	const field = name => form.querySelector(`[name=${name}]`);
	return { dialog, form, field, value: name => field(name).value };
}

let pim;
let wren;
const saved = { game: globalThis.game, Handlebars: globalThis.Handlebars, ui: globalThis.ui };
beforeEach(() => {
	vi.clearAllMocks();
	start.pickStartingLetter.mockResolvedValue(null);
	asked.confirmOutcome.mockResolvedValue(true);
	globalThis.Handlebars ??= {};
	globalThis.Handlebars.helpers ??= {};
	globalThis.Handlebars.helpers.statLabel ??= key => String(key).toUpperCase();
	const actor = (id, name) => ({
		id, name, type: "character", items: [], testUserPermission: () => false,
		createEmbeddedDocuments: vi.fn(async (_type, [data]) => [{ ...data, id: "made" }]),
	});
	pim = actor("pim", "Pim");
	wren = actor("wren", "Wren");
	const actors = [pim, wren];
	globalThis.game = {
		...saved.game, user: { id: "gm", isGM: true }, users: [], settings: { get: () => false },
		actors: Object.assign(actors, { get: id => actors.find(a => a.id === id) ?? null }),
	};
	globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn() } };
});
afterEach(() => {
	document.body.innerHTML = "";
	Object.assign(globalThis, saved);
});

describe("starting a love letter from an existing one", () => {
	it("is offered on a new letter, and not on one already saved", () => {
		const has = dialog => render(dialog).querySelector(".stonetop-love-letter-start-from");
		expect(has(new LoveLetterDialog()).textContent.trim()).toBe("Start from an existing letter");
		const draft = { id: "d", name: "Draft", parent: pim, system: {}, flags: {} };
		expect(has(new LoveLetterDialog({ item: draft, actor: pim }))).toBeNull();
	});

	it("copies a letter that picks from a list into the form, showing its list, and leaves who it is for alone", async () => {
		const { dialog, form, field, value } = open();
		field("recipient").value = "wren";
		start.pickStartingLetter.mockResolvedValueOnce(RHIANNA);
		await dialog._startFromExisting(form);

		expect(asked.confirmOutcome).not.toHaveBeenCalled();
		expect(value("recipient")).toBe("wren");
		expect(value("name")).toBe("Speaking of Worries");
		expect(value("description")).toMatch(/^Dear Rhianna,\n\nYou got back from a few days hunting/);
		expect(value("rollType")).toBe("fortunes");
		expect(form.querySelector("[name=resultStyle]:checked").value).toBe("list");
		expect(value("options").split("\n")).toHaveLength(3);
		expect([value("pickSuccess"), value("pickPartial"), value("pickFailure")]).toEqual(["1", "2", "3"]);
		expect(field("markXp").checked).toBe(true);
		expect(value("signed")).toBe("XOXO - your GM");
		// The results show, on the list's panel, and a reload would bring the copy back.
		const results = form.querySelector(".stonetop-love-letter-results");
		expect(results.classList.contains("is-hidden")).toBe(false);
		expect(results.dataset.resultStyle).toBe("list");
		expect(dialog.restoreView.form).toMatchObject({ name: "Speaking of Worries", rollType: "fortunes", resultStyle: "list", recipient: "wren" });
	});

	it("copies a letter with an outcome for each result onto the other panel, with its own word on XP", async () => {
		const { dialog, form, field, value } = open();
		start.pickStartingLetter.mockResolvedValueOnce(RHIANNA);
		await dialog._startFromExisting(form);
		start.pickStartingLetter.mockResolvedValueOnce(example("tierny"));
		await dialog._startFromExisting(form);

		expect(asked.confirmOutcome).not.toHaveBeenCalled();
		expect(value("rollType")).toBe("int");
		expect(form.querySelector(".stonetop-love-letter-results").dataset.resultStyle).toBe("prose");
		expect(value("partial")).toBe("She's up and will recover, but your name will spread as a miracle-worker.");
		// Nothing of the letter copied before it is left behind.
		expect([value("options"), value("pickSuccess"), value("pickPartial"), value("pickFailure")]).toEqual(["", "", "", ""]);
		expect(field("markXp").checked).toBe(false);
	});

	it("sends the copy as a letter of its own, to whoever the window names", async () => {
		const { dialog, form, field } = open();
		dialog.close = vi.fn();
		field("recipient").value = "wren";
		start.pickStartingLetter.mockResolvedValueOnce(VAHID);
		await dialog._startFromExisting(form);
		field("name").value = "A Long, Wet Spring";
		await dialog._save(form);

		expect(pim.createEmbeddedDocuments).not.toHaveBeenCalled();
		const [made] = wren.createEmbeddedDocuments.mock.calls[0][1];
		expect(made.name).toBe("A Long, Wet Spring");
		expect(made.system).toMatchObject({ rollType: "wis", pickOptions: [], noXpOnMiss: false, signed: "XOXO - your GM" });
		expect(made.system.description).toBe(VAHID.system.description);
		expect(made.system.moveResults.failure).toMatchObject({ value: "Tell us who you've let down and why they're still upset.", pick: 0 });
	});

	it("leaves the form alone when the chooser is closed", async () => {
		const { dialog, form, field, value } = open();
		field("name").value = "Mine";
		await dialog._startFromExisting(form);
		expect(value("name")).toBe("Mine");
	});

	// A letter copied in over a typed one took the typing with it, and said nothing.
	it("asks before it replaces something written, and not before it replaces its own last copy", async () => {
		const { dialog, form, field, value } = open();
		field("description").value = "Dear Pim, your mother writes.";
		start.pickStartingLetter.mockResolvedValue(VAHID);

		asked.confirmOutcome.mockResolvedValueOnce(false);
		await dialog._startFromExisting(form);
		expect(asked.confirmOutcome).toHaveBeenCalledTimes(1);
		expect(asked.confirmOutcome.mock.calls[0][0]).toMatchObject({
			title: "Replace what you have written?",
			yes: { label: "Replace it with A Quiet, Cozy Winter" },
			no: { label: "Keep what I wrote" },
		});
		expect(value("description")).toBe("Dear Pim, your mother writes.");

		await dialog._startFromExisting(form);
		expect(asked.confirmOutcome).toHaveBeenCalledTimes(2);
		expect(value("name")).toBe("A Quiet, Cozy Winter");

		// Untouched since: another pick replaces the copy without asking.
		await dialog._startFromExisting(form);
		expect(asked.confirmOutcome).toHaveBeenCalledTimes(2);

		// Changed since: it is the GM's work again, the sign-off as much as the letter.
		field("signed").value = "Yours, the GM";
		await dialog._startFromExisting(form);
		expect(asked.confirmOutcome).toHaveBeenCalledTimes(3);
	});

	it("does nothing to a window closed while the chooser was up", async () => {
		const { dialog, form, value } = open();
		start.pickStartingLetter.mockImplementationOnce(async () => { form.remove(); return VAHID; });
		await dialog._startFromExisting(form);
		expect(value("name")).toBe("");
	});

	it("opens the chooser from its button, one at a time", async () => {
		const { form } = open();
		let answer;
		start.pickStartingLetter.mockImplementationOnce(() => new Promise(resolve => { answer = resolve; }));
		const button = form.querySelector(".stonetop-love-letter-start-from");
		button.click();
		button.click();
		await vi.waitFor(() => expect(start.pickStartingLetter).toHaveBeenCalledTimes(1));
		expect(button.disabled).toBe(true);
		answer(null);
		await vi.waitFor(() => expect(button.disabled).toBe(false));
		expect(start.pickStartingLetter).toHaveBeenCalledTimes(1);
	});
});
