// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../module/dialogs/RelationshipLinkDialog.js", () => ({ pickPersonOnMap: vi.fn() }));
vi.mock("../../module/dialogs/content-picker.js", () => ({ pickContentOption: vi.fn(async () => null) }));
vi.mock("../../module/utils/playbook-actors.js", async importOriginal => ({ ...(await importOriginal()), partyCharacters: vi.fn() }));
vi.mock("../../module/actors/character/deaths-door-actor.js", () => ({ isOutOfPlaySafe: vi.fn(actor => !!actor?.dead) }));

import { ITEMS_PACK, SYSTEM_ID } from "../../module/system-id.js";
import { fakeHooks } from "../fakes/hooks.js";
import { indexingPack } from "../fakes/indexing-pack.js";
import { pickContentOption } from "../../module/dialogs/content-picker.js";
import { pickPersonOnMap } from "../../module/dialogs/RelationshipLinkDialog.js";
import { partyCharacters } from "../../module/utils/playbook-actors.js";
import { SENT_MOVE_BUTTON_CLASS, SENT_MOVE_FLAG, SENT_MOVE_ROLL_FLAG, sentMoveCardHtml } from "../../module/sent-moves/sent-move-rules.js";
import {
	isSendableMove, makeSentMove, pickStartingMove, registerSentMoveHooks, sendMoveToChat, sendableMoves, sentMoveMenuEntries,
	wireSentMoveCard,
} from "../../module/sent-moves/sent-move-flow.js";

// The documents half of a move sent to chat: the card posted, its button drawn for whoever can make
// the move, and the move made as their character. The words are sent-move-rules.test.js's.
//
// What breaks it quietly: a roll that writes an Item onto the character (the move was never meant
// for a sheet); a roll card with no stamp, so the sent card never learns who made it; and a second
// click making the move twice.

const saved = { game: globalThis.game, ui: globalThis.ui, Hooks: globalThis.Hooks, Item: globalThis.Item, ChatMessage: globalThis.ChatMessage, foundry: globalThis.foundry, canvas: globalThis.canvas };

const FORD = {
	name: "Cross the Ford",
	system: {
		moveType: "other", description: "<p>When you wade the flooded ford, roll +CON.</p>", rollType: "con",
		moveResults: { success: { label: "10+", value: "Dry." }, partial: { label: "7-9", value: "Soaked." }, failure: { label: "6-", value: "Swept off." } },
	},
};
const OMEN = { name: "Read the Omen", system: { description: "<p>Pick 1:</p><ul><li>It warns you</li><li>It beckons you</li></ul>" } };

let actors;
let log;
let built;

function character(id, name, extra = {}) {
	return { id, name, type: "character", isOwner: false, sheet: { rollBorrowedMove: vi.fn(async () => true) }, ...extra };
}

function message(id, flags, extra = {}) {
	return { id, logged: true, flags: { [SYSTEM_ID]: flags }, getFlag: (scope, key) => (scope === SYSTEM_ID ? flags[key] : undefined), ...extra };
}

/** The GM, Sam (who plays Bram), or a player with no character. */
function world({ me = "gm" } = {}) {
	const gm = { id: "gm", isGM: true, name: "Alex", character: null };
	const sam = { id: "sam", isGM: false, name: "Sam", character: { id: "bram" } };
	const guest = { id: "guest", isGM: false, name: "Guest", character: null };
	const user = { gm, sam, guest }[me];
	actors = {
		bram: character("bram", "Bram", { isOwner: me !== "guest", testUserPermission: u => u === sam }),
		wren: character("wren", "Wren", { isOwner: me === "gm", testUserPermission: () => false }),
		cora: character("cora", "Cora", { isOwner: me === "gm", dead: true }),
	};
	log = [];
	built = [];
	partyCharacters.mockReturnValue(Object.values(actors));
	globalThis.game = {
		...saved.game, user, users: [gm, sam, guest],
		actors: { get: id => actors[id] ?? null },
		messages: Object.assign(log, { get: id => log.find(m => m.id === id) ?? null }),
	};
	globalThis.ChatMessage = {
		create: vi.fn(async data => {
			const posted = message(`m${log.length + 1}`, data.flags?.[SYSTEM_ID] ?? {}, { content: data.content, speaker: data.speaker });
			log.push(posted);
			return posted;
		}),
	};
	// The unsaved Item a roll goes through: what it was built from, and its roll.
	globalThis.Item = {
		implementation: class {
			constructor(data, options) {
				Object.assign(this, data, { id: data._id, parent: options?.parent ?? null });
				this.roll = vi.fn(async () => ({ total: 9 }));
				built.push(this);
			}
		},
	};
	globalThis.foundry = { ...saved.foundry, utils: { ...saved.foundry?.utils, randomID: () => "abcdefgh12345678" } };
	globalThis.ui = { notifications: { warn: vi.fn(), error: vi.fn(), info: vi.fn() }, chat: { updateMessage: vi.fn() } };
	globalThis.canvas = { tokens: { controlled: [] } };
}

/** A sent card in the log, and its drawn markup. */
async function sent(source = FORD, options = {}) {
	const me = game.user;
	game.user = game.users[0];
	const card = await sendMoveToChat(source, options);
	game.user = me;
	const html = document.createElement("div");
	html.innerHTML = card.content;
	return { card, html };
}

beforeEach(() => { vi.clearAllMocks(); world(); });
afterEach(() => { Object.assign(globalThis, saved); });

describe("sending a move", () => {
	it("posts the move's card, named for the GM, carrying its own copy of the move", async () => {
		const { card } = await sent(FORD, { recipients: [actors.bram] });
		expect(card.speaker).toEqual({ alias: "Alex" });
		const flag = card.getFlag(SYSTEM_ID, SENT_MOVE_FLAG);
		expect(flag).toMatchObject({ name: "Cross the Ford", for: [{ id: "bram", name: "Bram" }] });
		expect(flag.system.rollType).toBe("con");
		expect(card.getFlag(SYSTEM_ID, "move")).toBe("Cross the Ford");
		expect(card.content).toBe(sentMoveCardHtml(flag));
	});

	it("reads a saved Item through toObject", async () => {
		const item = { uuid: "Item.ford", toObject: () => FORD };
		const { card } = await sent(item);
		expect(card.getFlag(SYSTEM_ID, SENT_MOVE_FLAG)).toMatchObject({ name: "Cross the Ford", system: { rollType: "con" } });
	});

	it("is the GM's alone", async () => {
		world({ me: "sam" });
		expect(await sendMoveToChat(FORD)).toBeNull();
		expect(ChatMessage.create).not.toHaveBeenCalled();
		expect(ui.notifications.warn).toHaveBeenCalled();
	});
});

describe("which moves can be sent", () => {
	const flags = { [SYSTEM_ID]: { custom: true } };
	const kept = { type: "move", name: "Ford", system: { moveType: "other" }, flags };

	it("is a world move written in the editor, not one on a sheet, in a pack, or a playbook's", () => {
		expect(isSendableMove(kept)).toBe(true);
		expect(isSendableMove({ ...kept, parent: {} })).toBe(false);
		expect(isSendableMove({ ...kept, pack: "world.moves" })).toBe(false);
		expect(isSendableMove({ ...kept, flags: { [SYSTEM_ID]: { homebrewPlaybook: "x" } } })).toBe(false);
		expect(isSendableMove({ ...kept, system: { moveType: "arcanum" } })).toBe(false);
		expect(isSendableMove({ ...kept, type: "playbook" })).toBe(false);
	});

	it("lists them by name", () => {
		expect(sendableMoves([{ ...kept, name: "Wade" }, { ...kept, name: "Ford" }, { type: "gear" }]).map(i => i.name)).toEqual(["Ford", "Wade"]);
	});

	it("offers Send to Chat on such a move's sidebar row, to a GM", () => {
		const [entry] = sentMoveMenuEntries();
		game.items = { get: id => (id === "k" ? kept : { type: "gear" }) };
		expect(entry.visible({ dataset: { entryId: "k" } })).toBe(true);
		expect(entry.visible({ dataset: { entryId: "sword" } })).toBe(false);
		game.user = game.users[1];
		expect(entry.visible({ dataset: { entryId: "k" } })).toBe(false);
	});
});

describe("the card, drawn", () => {
	it("gives the button to whoever plays a character it is for", async () => {
		world({ me: "sam" });
		const { card, html } = await sent();
		wireSentMoveCard(card, html);
		expect(html.querySelector(`.${SENT_MOVE_BUTTON_CLASS}`).textContent.trim()).toBe("Roll +CON");
	});

	it("gives none to a player it does not name, or one with no character", async () => {
		world({ me: "sam" });
		const named = await sent(FORD, { recipients: [actors.wren] });
		wireSentMoveCard(named.card, named.html);
		expect(named.html.querySelector(`.${SENT_MOVE_BUTTON_CLASS}`)).toBeNull();

		world({ me: "guest" });
		const open = await sent();
		wireSentMoveCard(open.card, open.html);
		expect(open.html.querySelector(`.${SENT_MOVE_BUTTON_CLASS}`)).toBeNull();
	});

	it("names who has made it, and offers it again to someone who has", async () => {
		world({ me: "sam" });
		const { card, html } = await sent();
		// By the character's own name, not the speaker's alias with its epithet; the alias for one since deleted.
		log.push(message("r1", { [SENT_MOVE_ROLL_FLAG]: { to: card.id } }, { speaker: { actor: "bram", alias: "Bram the Heavy" } }));
		log.push(message("r2", { [SENT_MOVE_ROLL_FLAG]: { to: card.id } }, { speaker: { actor: "gone", alias: "Hanna the Fox" } }));
		wireSentMoveCard(card, html);
		expect(html.querySelector(".stonetop-sent-move-made").textContent).toBe("Rolled by Bram & Hanna the Fox");
		expect(html.querySelector(`.${SENT_MOVE_BUTTON_CLASS}`).textContent.trim()).toBe("Roll +CON again");
	});

	it("leaves any other card alone", () => {
		const html = document.createElement("div");
		html.innerHTML = '<div class="stonetop-sent-move">kept</div>';
		wireSentMoveCard(message("x", {}), html);
		expect(html.textContent).toBe("kept");
	});
});

describe("making a sent move", () => {
	it("rolls it through the character's own sheet, as an Item in memory, stamped with the sent card", async () => {
		world({ me: "sam" });
		const { card } = await sent();
		await makeSentMove(card, { shiftKey: true });

		expect(built).toHaveLength(1);
		expect(built[0]).toMatchObject({ _id: "abcdefgh12345678", name: "Cross the Ford", type: "move", parent: actors.bram });
		expect(built[0].flags[SYSTEM_ID].custom).toBe(true);
		expect(actors.bram.sheet.rollBorrowedMove).toHaveBeenCalledWith(built[0], {
			shiftKey: true, messageFlags: { [SYSTEM_ID]: { [SENT_MOVE_ROLL_FLAG]: { to: card.id } } },
		});
		expect(built[0].roll).not.toHaveBeenCalled();
	});

	it("posts a move with no roll as the character's own card, its list theirs to tick", async () => {
		world({ me: "sam" });
		const { card } = await sent(OMEN);
		await makeSentMove(card);
		expect(built[0].roll).toHaveBeenCalledWith({
			descriptionOnly: true, messageFlags: { [SYSTEM_ID]: { [SENT_MOVE_ROLL_FLAG]: { to: card.id } } },
		});
		expect(actors.bram.sheet.rollBorrowedMove).not.toHaveBeenCalled();
	});

	it("is refused to someone it is not for", async () => {
		world({ me: "sam" });
		const { card } = await sent(FORD, { recipients: [actors.wren] });
		await makeSentMove(card);
		expect(built).toHaveLength(0);
		expect(ui.notifications.warn).toHaveBeenCalled();
	});

	it("asks a GM which character, unless they hold exactly one of their tokens", async () => {
		const { card } = await sent();
		pickPersonOnMap.mockResolvedValueOnce("wren");
		await makeSentMove(card);
		// Cora has left play: she is not offered.
		expect(pickPersonOnMap.mock.calls[0][0].options.map(o => o.id)).toEqual(["bram", "wren"]);
		expect(built[0].parent).toBe(actors.wren);

		canvas.tokens.controlled = [{ actor: { id: "bram" } }];
		await makeSentMove(card);
		expect(pickPersonOnMap).toHaveBeenCalledTimes(1);
		expect(built[1].parent).toBe(actors.bram);
	});

	it("makes nothing when the picker is closed", async () => {
		const { card } = await sent();
		pickPersonOnMap.mockResolvedValueOnce(null);
		await makeSentMove(card);
		expect(built).toHaveLength(0);
	});

	it("makes it once for a double click", async () => {
		world({ me: "sam" });
		const { card } = await sent();
		let finish;
		actors.bram.sheet.rollBorrowedMove.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
		const first = makeSentMove(card);
		await makeSentMove(card);
		// The first is still at its roll; the second was refused.
		await vi.waitFor(() => expect(finish).toBeTypeOf("function"));
		finish(true);
		await first;
		expect(actors.bram.sheet.rollBorrowedMove).toHaveBeenCalledTimes(1);
		// And once it has landed, the card can be made again.
		await makeSentMove(card);
		expect(actors.bram.sheet.rollBorrowedMove).toHaveBeenCalledTimes(2);
	});
});

// The chooser a new move is started from. The pack is one whose index holds only the fields asked
// for, as a live one does: a field the seed reads and nobody requested is undefined in a world.
describe("choosing a move to start from", () => {
	const SEEK = {
		_id: "seek", name: "Seek Insight", type: "move",
		system: {
			moveType: "basic", rollType: "wis", description: "<p>When you study a situation.</p>", noXpOnMiss: true,
			moveResults: { success: { label: "10+", value: "Ask 3." }, partial: { label: "7-9", value: "Ask 1." }, failure: { label: "6-", value: "" } },
		},
	};
	const LAMP = { _id: "lamp", name: "Self-burning lamp", type: "move", system: { moveType: "inventory" } };
	const kept = { id: "k1", type: "move", name: "Cross the Ford", system: { moveType: "other" }, flags: { [SYSTEM_ID]: { custom: true } }, toObject() { return { _id: "k1", ...FORD }; } };
	const stock = (entries = [SEEK, LAMP], items = [kept]) => {
		game.packs = { get: id => (id === ITEMS_PACK ? indexingPack(entries) : null) };
		game.items = items;
	};

	it("offers the kept moves and the book's on a page each, and answers with a copy of the one picked", async () => {
		stock();
		pickContentOption.mockResolvedValueOnce("book:seek");
		const seed = await pickStartingMove();
		const asked = pickContentOption.mock.calls[0][0];
		expect(asked).toMatchObject({ title: "Start from an Existing Move", buttonLabel: "Start from this move", tabbed: true });
		// Pages of 1 row and of 28: a height of its own, or the short ones scroll into the long one's room.
		expect(asked.height).toBeGreaterThan(0);
		// 269 moves in a real world: found by name.
		expect(asked.find).toEqual({ label: "Find a move by name", none: "No move has that in its name." });
		expect(asked.options.map(o => o.heading ?? o.id)).toEqual(["Your kept moves", "kept:k1", "Basic moves", "book:seek"]);
		// Every field of the seed came off the index, the miss rule included.
		expect(seed).toEqual({ name: "Seek Insight", system: { description: SEEK.system.description, rollType: "wis", moveResults: SEEK.system.moveResults, noXpOnMiss: true } });

		pickContentOption.mockResolvedValueOnce("kept:k1");
		expect(await pickStartingMove()).toMatchObject({ name: "Cross the Ford", system: { rollType: "con" } });
	});

	it("answers null when the chooser is closed", async () => {
		stock();
		expect(await pickStartingMove()).toBeNull();
	});

	it("says so, and opens nothing, when there is no move to offer", async () => {
		stock([LAMP], []);
		expect(await pickStartingMove()).toBeNull();
		expect(pickContentOption).not.toHaveBeenCalled();
		expect(ui.notifications.warn).toHaveBeenCalledWith("There are no moves to start from.");
	});
});

describe("on every client", () => {
	it("redraws the sent card when a card made from it arrives or is deleted, if this client has drawn it", async () => {
		const hooks = globalThis.Hooks = fakeHooks();
		registerSentMoveHooks();
		const { card } = await sent();
		const made = message("r1", { [SENT_MOVE_ROLL_FLAG]: { to: card.id } });

		hooks.fire("createChatMessage", made);
		hooks.fire("deleteChatMessage", made);
		expect(ui.chat.updateMessage).toHaveBeenCalledTimes(2);
		expect(ui.chat.updateMessage).toHaveBeenLastCalledWith(card);

		// A card not drawn here would be appended out of order; any other card is not ours.
		card.logged = false;
		hooks.fire("createChatMessage", made);
		hooks.fire("createChatMessage", message("other", {}));
		expect(ui.chat.updateMessage).toHaveBeenCalledTimes(2);
	});
});
