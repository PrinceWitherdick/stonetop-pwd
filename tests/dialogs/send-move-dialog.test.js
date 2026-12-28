// @vitest-environment happy-dom
// The move editor, sending a move to chat (sentMoveSaver): a Send panel in place of the resource
// track and the bonuses, and "Send to chat" in the footer.
//
// What breaks it quietly: a kept move sent with "save changes" losing the track and bonuses this
// window never showed; a new move kept where the players can read ahead; and an unkept one leaving
// an Item behind.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Handlebars from "handlebars";
import { readRepo } from "../fakes/css.js";

vi.mock("../../module/utils/playbook-actors.js", async importOriginal => ({ ...(await importOriginal()), partyCharacters: vi.fn(() => []) }));
vi.mock("../../module/actors/character/deaths-door-actor.js", () => ({ isOutOfPlaySafe: vi.fn(actor => !!actor?.dead) }));
const flow = vi.hoisted(() => ({ sendMoveToChat: vi.fn(async () => ({ id: "card" })) }));
vi.mock("../../module/sent-moves/sent-move-flow.js", () => flow);

import { SYSTEM_ID } from "../../module/system-id.js";
import { partyCharacters } from "../../module/utils/playbook-actors.js";
import { CustomMoveDialog, sentMoveSaver, worldMoveSaver } from "../../module/actors/character/dialogs/CustomMoveDialog.js";
import { reopenCustomMove, writeFormFields } from "../../module/dialogs/authoring-restore.js";

const INPUT = {
	name: "Cross the Ford", description: "When you wade the ford, roll +CON.", rollType: "con",
	results: { success: "Dry.", partial: "Soaked.", failure: "Swept off." },
};
const bram = { id: "bram", name: "Bram" };
const wren = { id: "wren", name: "Wren" };

const saved = { game: globalThis.game, Item: globalThis.Item, CONST: globalThis.CONST, Handlebars: globalThis.Handlebars };
beforeEach(() => {
	vi.clearAllMocks();
	globalThis.game = { ...saved.game, user: { isGM: true }, settings: { get: () => false } };
	globalThis.CONST = { ...saved.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, OBSERVER: 2 } };
	globalThis.Item = { create: vi.fn(async data => ({ ...data, uuid: "Item.new" })) };
	globalThis.Handlebars ??= { helpers: {} };
	globalThis.Handlebars.helpers ??= {};
	globalThis.Handlebars.helpers.statLabel ??= k => String(k).toUpperCase();
	partyCharacters.mockReturnValue([wren, bram, { id: "cora", name: "Cora", dead: true }]);
});
afterEach(() => { Object.assign(globalThis, saved); });

describe("sending from the editor", () => {
	it("keeps a new move as a world move only the GM can read, and sends that", async () => {
		await sentMoveSaver().send(null, INPUT, { keep: true, recipients: [bram] });
		const created = Item.create.mock.calls[0][0];
		expect(created).toMatchObject({ name: "Cross the Ford", type: "move", ownership: { default: 0 } });
		expect(created.system.rollType).toBe("con");
		expect(created.flags[SYSTEM_ID].custom).toBe(true);
		expect(flow.sendMoveToChat).toHaveBeenCalledWith(expect.objectContaining({ name: "Cross the Ford", system: expect.objectContaining({ rollType: "con" }) }), { recipients: [bram] });
	});

	it("sends an unkept one as plain data, and leaves no Item behind", async () => {
		await sentMoveSaver().send(null, INPUT, { keep: false });
		expect(Item.create).not.toHaveBeenCalled();
		const [source, how] = flow.sendMoveToChat.mock.calls[0];
		expect(source.name).toBe("Cross the Ford");
		expect(source.system.moveResults.partial.value).toBe("Soaked.");
		expect(source.uuid).toBeUndefined();
		expect(how).toEqual({ recipients: [] });
	});

	// The window shows neither, so a save from it must not write them.
	it("saves a kept move's edits without touching its track or bonuses", async () => {
		const item = { uuid: "Item.ford", system: { resource: { max: 3 }, hpBonus: 2, requirement: { note: "Brave" } }, update: vi.fn(async () => {}) };
		await sentMoveSaver().send(item, INPUT, { keep: true });
		const written = item.update.mock.calls[0][0];
		expect(Object.keys(written)).toEqual(["name", "system"]);
		expect(Object.keys(written.system).sort()).toEqual(["description", "moveResults", "noXpOnMiss", "rollType"]);
		expect(flow.sendMoveToChat).toHaveBeenCalledWith(written, { recipients: [] });
	});

	// Written in Foundry's own editor, it holds more than the text box can show.
	it("sends and saves a description nobody touched exactly as it is stored", async () => {
		const description = "<h3>When you wade</h3><p>roll&nbsp;+CON:</p><ol><li><p>Dry</p></li></ol>";
		const item = { uuid: "Item.ford", name: "Ford", system: { description, rollType: "con" }, update: vi.fn(async () => {}) };
		const dialog = new CustomMoveDialog(sentMoveSaver(), { item });
		dialog.close = vi.fn();
		const form = render(dialog);
		await dialog._save(form);
		expect(item.update.mock.calls[0][0].system.description).toBe(description);
		expect(flow.sendMoveToChat.mock.calls[0][0].system.description).toBe(description);

		form.querySelector("[name=description]").value = "When you wade, roll +CON.";
		await dialog._save(form);
		expect(item.update.mock.calls[1][0].system.description).toBe("<p>When you wade, roll +CON.</p>");
		expect(flow.sendMoveToChat.mock.calls[1][0].system.description).toBe("<p>When you wade, roll +CON.</p>");
	});

	it("saves one untouched from the world editor as it is stored too", async () => {
		const description = "<h3>When you wade</h3><p>roll +CON</p>";
		const item = { system: { description }, update: vi.fn(async () => {}) };
		await worldMoveSaver().update(item, { name: "Ford", description: "When you wade\n\nroll +CON" });
		expect(item.update.mock.calls[0][0].system.description).toBe(description);
	});

	// The window stays open on a failed send, and Send again used to keep a second copy.
	it("keeps a new move once, however many times it takes to post", async () => {
		const made = { uuid: "Item.new", update: vi.fn(async () => {}) };
		Item.create.mockResolvedValue(made);
		const saver = sentMoveSaver();
		flow.sendMoveToChat.mockRejectedValueOnce(new Error("connection lost"));
		await expect(saver.send(null, INPUT, { keep: true })).rejects.toThrow("connection lost");
		await saver.send(null, { ...INPUT, name: "Ford the River" }, { keep: true });
		expect(Item.create).toHaveBeenCalledTimes(1);
		expect(made.update.mock.calls[0][0].name).toBe("Ford the River");
		expect(flow.sendMoveToChat).toHaveBeenCalledTimes(2);
	});

	it("sends a kept move changed for this once, and leaves the move as it was", async () => {
		const item = { uuid: "Item.ford", system: {}, update: vi.fn() };
		await sentMoveSaver().send(item, { ...INPUT, name: "Cross the Ford, at night" }, { keep: false });
		expect(item.update).not.toHaveBeenCalled();
		expect(flow.sendMoveToChat.mock.calls[0][0].name).toBe("Cross the Ford, at night");
	});
});

describe("the window, sending", () => {
	it("walks the move, its roll and Send, and opens a kept move on Send", () => {
		const fresh = new CustomMoveDialog(sentMoveSaver()).getData();
		expect(fresh.sendMode).toBe(true);
		expect(fresh.sections.map(s => s.key)).toEqual(["move", "roll", "send"]);
		expect(fresh.activeTab).toBe("move");
		expect(fresh.active.count).toBe("1 / 3");
		expect(new CustomMoveDialog(sentMoveSaver()).title).toBe("Send a Move to Chat");

		const kept = new CustomMoveDialog(sentMoveSaver(), { item: { name: "Ford", system: {} } }).getData();
		expect(kept.activeTab).toBe("send");
		expect(kept.atLast).toBe(true);
	});

	it("offers every character still in play, by name, none ticked", () => {
		const { recipients } = new CustomMoveDialog(sentMoveSaver()).getData();
		expect(recipients).toEqual([
			{ id: "bram", name: "Bram", field: "forActor-bram" },
			{ id: "wren", name: "Wren", field: "forActor-wren" },
		]);
	});

	it("leaves the ordinary editor as it was", () => {
		const data = new CustomMoveDialog(worldMoveSaver()).getData();
		expect(data.sendMode).toBe(false);
		expect(data.sections.map(s => s.key)).toEqual(["move", "roll", "resource", "bonuses"]);
		expect(data.recipients).toEqual([]);
	});
});

/** custom-move.hbs, rendered over a dialog's own data. */
function render(dialog) {
	const hb = Handlebars.create();
	hb.registerPartial("stonetop.format-key", readRepo("templates/dialogs/partials/format-key.hbs"));
	hb.registerHelper("localize", k => game.i18n.localize(String(k)));
	hb.registerHelper("eq", (a, b) => a === b);
	const host = document.createElement("div");
	host.innerHTML = hb.compile(readRepo("templates/dialogs/custom-move.hbs"))({ ...dialog.getData(), uid: 7 });
	return host;
}

describe("the window's form, sending", () => {
	it("has the Send panel and button, and nothing that needs a sheet", () => {
		const form = render(new CustomMoveDialog(sentMoveSaver()));
		expect([...form.querySelectorAll(".stonetop-custom-move-section")].map(s => s.dataset.tab)).toEqual(["move", "roll", "send"]);
		expect(form.querySelector(".stonetop-custom-move-save").textContent.trim()).toBe("Send to chat");
		for (const name of ["requires", "resourceMax", "hpBonus"]) expect(form.querySelector(`[name=${name}]`), name).toBeNull();
		// The miss rule moves to the roll panel, once.
		expect(form.querySelectorAll("[name=noXpOnMiss]")).toHaveLength(1);
		expect(form.querySelector('section[data-tab="roll"] [name=noXpOnMiss]')).not.toBeNull();
	});

	it("ticks nobody, keeps by default, and labels the group for a screen reader", () => {
		const form = render(new CustomMoveDialog(sentMoveSaver()));
		const boxes = [...form.querySelectorAll(".stonetop-sent-move-for-list input")];
		expect(boxes.map(b => [b.name, b.checked])).toEqual([["forActor-bram", false], ["forActor-wren", false]]);
		expect(form.querySelector("[name=keep]").checked).toBe(true);
		const group = form.querySelector('[role="group"]');
		expect(form.querySelector(`#${group.getAttribute("aria-labelledby")}`).textContent).toBe("Who is it for?");
		expect(form.querySelector("[name=keep]").closest("label").textContent.trim()).toBe("Keep this move to send again");
	});

	it("asks a kept move whether to save its changes", () => {
		const form = render(new CustomMoveDialog(sentMoveSaver(), { item: { name: "Ford", system: {} } }));
		expect(form.querySelector("[name=keep]").closest("label").textContent.trim()).toBe("Save these changes to the move");
		expect(form.querySelector('section[data-tab="send"]').hidden).toBe(false);
		expect(form.querySelector('section[data-tab="move"]').hidden).toBe(true);
	});

	it("leaves the ordinary editor's form as it was", () => {
		const form = render(new CustomMoveDialog(worldMoveSaver()));
		expect([...form.querySelectorAll(".stonetop-custom-move-section")].map(s => s.dataset.tab)).toEqual(["move", "roll", "resource", "bonuses"]);
		expect(form.querySelector(".stonetop-custom-move-save").textContent.trim()).toBe(game.i18n.localize("stonetop.character.moves.custom.save"));
		expect(form.querySelector('section[data-tab="bonuses"] [name=noXpOnMiss]')).not.toBeNull();
		expect(form.querySelector("[name=requires]")).not.toBeNull();
	});
});

describe("the window's Send button", () => {
	it("sends the form to whoever is ticked, with the keep choice, then closes", async () => {
		const dialog = new CustomMoveDialog(sentMoveSaver());
		dialog._saver = { ...dialog._saver, send: vi.fn(async () => ({ id: "card" })) };
		dialog.close = vi.fn();
		const form = render(dialog);
		form.querySelector("[name=name]").value = "Cross the Ford";
		form.querySelector("[name=rollType]").value = "con";
		form.querySelector("[name=forActor-wren]").checked = true;
		form.querySelector("[name=keep]").checked = false;
		await dialog._save(form);
		const [item, input, how] = dialog._saver.send.mock.calls[0];
		expect(item).toBeNull();
		expect(input).toMatchObject({ name: "Cross the Ford", rollType: "con" });
		expect(how).toEqual({ keep: false, recipients: [{ id: "wren", name: "Wren", field: "forActor-wren" }] });
		expect(dialog.close).toHaveBeenCalled();
	});

	// Dropped for want of a row, the one tick left nobody, and nobody means everyone.
	it("sends nothing while somebody ticked is no longer in play, and says who", async () => {
		const dialog = new CustomMoveDialog(sentMoveSaver());
		dialog._saver = { ...dialog._saver, send: vi.fn(async () => ({ id: "card" })) };
		dialog.close = vi.fn();
		const warn = vi.fn();
		vi.stubGlobal("ui", { notifications: { warn } });
		const form = render(dialog);
		form.querySelector("[name=name]").value = "Cross the Ford";
		form.querySelector("[name=forActor-wren]").checked = true;
		form.querySelector(".stonetop-custom-move-save").disabled = true;
		partyCharacters.mockReturnValue([bram, { ...wren, dead: true }]);
		await dialog._save(form);
		expect(dialog._saver.send).not.toHaveBeenCalled();
		expect(dialog.close).not.toHaveBeenCalled();
		expect(warn.mock.calls[0][0]).toBe("No longer in the party: Wren. Untick them, then send the move.");
		expect(form.querySelector(".stonetop-custom-move-save").disabled).toBe(false);
		expect(dialog._activeTab).toBe("send");

		form.querySelector("[name=forActor-wren]").checked = false;
		form.querySelector("[name=forActor-bram]").checked = true;
		await dialog._save(form);
		expect(dialog._saver.send.mock.calls[0][2].recipients.map(r => r.id)).toEqual(["bram"]);
		vi.unstubAllGlobals();
	});

	// sendMoveToChat answers null when no card was made (a module's preCreateChatMessage hook said no).
	// Closing then threw away an unkept move with nothing in chat to show for it.
	it("stays open, with what was typed, when no card was posted", async () => {
		const dialog = new CustomMoveDialog(sentMoveSaver());
		dialog._saver = { ...dialog._saver, send: vi.fn(async () => null) };
		dialog.close = vi.fn();
		dialog._onSaved = vi.fn();
		const warn = vi.fn();
		vi.stubGlobal("ui", { notifications: { warn } });
		const form = render(dialog);
		form.querySelector("[name=name]").value = "Cross the Ford";
		form.querySelector(".stonetop-custom-move-save").disabled = true;
		await dialog._save(form);
		expect(dialog._saver.send).toHaveBeenCalledTimes(1);
		expect(dialog.close).not.toHaveBeenCalled();
		expect(dialog._onSaved).not.toHaveBeenCalled();
		expect(warn.mock.calls[0][0]).toBe("The move was not posted to chat. This window still has it: press Send to chat to try again.");
		expect(form.querySelector(".stonetop-custom-move-save").disabled).toBe(false);
		expect(form.querySelector("[name=name]").value).toBe("Cross the Ford");
		vi.unstubAllGlobals();
	});

	it("sends nothing without a name, and gives the button back", async () => {
		const dialog = new CustomMoveDialog(sentMoveSaver(), { item: { name: "", system: {} } });
		dialog._saver = { ...dialog._saver, send: vi.fn() };
		dialog.close = vi.fn();
		const form = render(dialog);
		form.querySelector(".stonetop-custom-move-save").disabled = true;
		await dialog._save(form);
		expect(dialog._saver.send).not.toHaveBeenCalled();
		expect(form.querySelector(".stonetop-custom-move-save").disabled).toBe(false);
		expect(dialog._activeTab).toBe("move");
	});
});

describe("across a reload", () => {
	it("comes back as the send window, for a GM only, apart from the same move's editor", async () => {
		const item = { uuid: "Item.ford", isOwner: true, name: "Ford", system: {} };
		vi.stubGlobal("fromUuid", async uuid => (uuid === "Item.ford" ? item : null));
		const left = new CustomMoveDialog(sentMoveSaver(), { item });
		expect(left.restoreKey).toBe("customMove:sentMove||Item.ford");
		expect(left.restoreKey).not.toBe(new CustomMoveDialog(worldMoveSaver(), { item }).restoreKey);

		const back = await reopenCustomMove(left.restoreKey);
		expect(back).toBeInstanceOf(CustomMoveDialog);
		expect(back._send).toBe(true);
		back._takeRestoredView({ tab: "roll", fields: { name: "Ford", "forActor-bram": true } });
		expect(back._activeTab).toBe("roll");
		expect(back._restoredFields).toEqual({ name: "Ford", "forActor-bram": true });

		game.user.isGM = false;
		expect(await reopenCustomMove(left.restoreKey)).toBeNull();
		vi.unstubAllGlobals();
	});

	// The form is drawn again from the party as it stands, and a saved tick with no box to go back
	// into is dropped: ticked for Cora alone, the move came back ticked for nobody, which is everyone.
	it("keeps a box for somebody ticked who has left the party since, and will not send past it", async () => {
		const warn = vi.fn();
		vi.stubGlobal("ui", { notifications: { warn } });
		game.actors = { get: id => (id === "cora" ? { id, name: "Cora" } : null) };
		const dialog = new CustomMoveDialog(sentMoveSaver());
		dialog._saver = { ...dialog._saver, send: vi.fn(async () => ({ id: "card" })) };
		dialog.close = vi.fn();
		dialog._takeRestoredView({ tab: "send", fields: { name: "Cross the Ford", "forActor-cora": true, "forActor-lost": true, "forActor-bram": false } });
		const form = render(dialog);
		writeFormFields(form, dialog._restoredFields);
		const boxes = [...form.querySelectorAll(".stonetop-sent-move-for-list input")];
		expect(boxes.map(b => [b.name, b.checked, b.closest("label").textContent.trim()])).toEqual([
			["forActor-bram", false, "Bram"],
			["forActor-wren", false, "Wren"],
			["forActor-cora", true, "Cora"],
			// Deleted outright: no name left to give.
			["forActor-lost", true, "A character no longer in this world"],
		]);

		await dialog._save(form);
		expect(dialog._saver.send).not.toHaveBeenCalled();
		expect(warn.mock.calls[0][0]).toBe("No longer in the party: Cora, A character no longer in this world. Untick them, then send the move.");

		for (const box of boxes) box.checked = box.name === "forActor-bram";
		await dialog._save(form);
		expect(dialog._saver.send.mock.calls[0][2].recipients.map(r => r.id)).toEqual(["bram"]);
		vi.unstubAllGlobals();
	});

	it("draws no such box for somebody ticked who is still in the party", () => {
		const dialog = new CustomMoveDialog(sentMoveSaver());
		dialog._takeRestoredView({ fields: { "forActor-wren": true } });
		expect(dialog.getData().recipients.map(r => r.id)).toEqual(["bram", "wren"]);
	});
});
