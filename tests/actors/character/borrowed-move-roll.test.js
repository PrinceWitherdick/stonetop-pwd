// @vitest-environment happy-dom
// A move the character does not hold: one the GM sent to chat (sent-moves/sent-move-flow.js), rolled
// as an unsaved Item whose parent is the character. The sheet asks the standard roll prompt and the
// model rolls it as any held move, its card stamped with what the caller hands in.
//
// What breaks it quietly: onRoll looking the move up among the character's own items (it is not
// there, so nothing rolls and nothing says why), and the stamp dropped on the way to the card (the
// sent card then never learns who rolled).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createStonetopCharacterSheetClass } from "../../../module/actors/character/StonetopCharacterSheet.js";
import { FakeActorBuilder } from "../../fakes/FakeActorBuilder.js";
import { TestCharacterBuilder } from "../../fakes/TestCharacterBuilder.js";
import { promptRoll } from "../../../module/dialogs/RollDialog.js";
import { STONETOP_SCOPE } from "../../../module/actors/character/StonetopFlags.js";
import { moveRollable } from "../../../module/utils/move-rollable.js";

vi.mock("../../../module/dialogs/RollDialog.js", async importOriginal => ({
	...(await importOriginal()),
	promptRoll: vi.fn(async () => ({ situational: 0 })),
}));

const STAMP = { [STONETOP_SCOPE]: { sentMoveRoll: { to: "sent-1" } } };

function borrowed(rollType = "con") {
	return {
		_id: "abcdefgh12345678", id: "abcdefgh12345678", type: "move", name: "Cross the Ford",
		system: { moveType: "other", rollType },
		flags: { [STONETOP_SCOPE]: { custom: true } },
		roll: vi.fn(async () => ({ total: 8 })),
	};
}

beforeEach(() => {
	promptRoll.mockReset();
	promptRoll.mockImplementation(async () => ({ situational: 0 }));
});

describe("onRoll, for a move the character does not hold", () => {
	function character() {
		const actor = new FakeActorBuilder().build();
		const items = [];
		items.get = () => null;
		actor.items = items;
		return new TestCharacterBuilder(actor).build();
	}

	it("rolls the move it is handed, with the caller's stamp for the card", async () => {
		const item = borrowed();
		const handled = await character().onRoll({ currentTarget: moveRollable(item) }, { situational: 1, borrowed: item, messageFlags: STAMP });
		expect(handled).toBe(true);
		const options = item.roll.mock.calls[0][0];
		expect(options.statOverride).toBe("con");
		expect(options.modifier).toBe(1);
		expect(options.messageFlags).toEqual(STAMP);
	});

	it("still rolls nothing for an id that is not on the character, with no move handed in", async () => {
		const item = borrowed();
		expect(await character().onRoll({ currentTarget: moveRollable(item) }, {})).toBe(false);
		expect(item.roll).not.toHaveBeenCalled();
	});
});

describe("the sheet's roll for it", () => {
	function sheet({ onRoll = async () => true, editable = true } = {}) {
		const actor = new FakeActorBuilder().build();
		actor.items.get = () => null;
		actor.typedActor = { rollOffers: vi.fn(async () => []), onRoll: vi.fn(onRoll) };
		const Base = class {
			constructor() { this._actor = actor; }
			get actor() { return this._actor; }
			get isEditable() { return editable; }
			async getData() { return {}; }
			activateListeners() {}
			render = vi.fn();
		};
		const made = new (createStonetopCharacterSheetClass(Base))();
		made._stonetopCharacter = actor.typedActor;
		return made;
	}

	it("asks the roll prompt, then rolls with its answer, the move and the stamp", async () => {
		promptRoll.mockResolvedValueOnce({ situational: 2, rollMode: "adv" });
		const item = borrowed();
		const s = sheet();
		expect(await s.rollBorrowedMove(item, { messageFlags: STAMP })).toBe(true);
		expect(promptRoll).toHaveBeenCalledTimes(1);
		expect(promptRoll.mock.calls[0][0].title).toBe("Cross the Ford");
		expect(s._stonetopCharacter.onRoll.mock.calls[0][1]).toMatchObject({ situational: 2, rollMode: "adv", borrowed: item, messageFlags: STAMP });
	});

	it("rolls nothing when the prompt is backed out of, or the roll is", async () => {
		promptRoll.mockResolvedValueOnce(null);
		const s = sheet();
		expect(await s.rollBorrowedMove(borrowed())).toBe(false);
		expect(s._stonetopCharacter.onRoll).not.toHaveBeenCalled();
		expect(await sheet({ onRoll: async () => "cancel" }).rollBorrowedMove(borrowed())).toBe(false);
	});

	it("is refused on a sheet this user cannot write, and for a move with no roll", async () => {
		expect(await sheet({ editable: false }).rollBorrowedMove(borrowed())).toBe(false);
		expect(await sheet().rollBorrowedMove(borrowed(""))).toBe(false);
		expect(promptRoll).not.toHaveBeenCalled();
	});

	// The chooser rolls from its own button, so the move and the stamp have to ride into it.
	it("hands a move that asks its stat to the stat chooser, the move and stamp with it", async () => {
		const item = borrowed("ask");
		const s = sheet();
		const choose = vi.spyOn(s, "_promptStatChoice").mockResolvedValue(true);
		expect(await s.rollBorrowedMove(item, { shiftKey: true, messageFlags: STAMP })).toBe(true);
		expect(choose).toHaveBeenCalledTimes(1);
		expect(choose.mock.calls[0][0]).toBe(item);
		expect(choose.mock.calls[0][3]).toEqual({ shiftKey: true, carried: { borrowed: item, messageFlags: STAMP } });
		expect(promptRoll).not.toHaveBeenCalled();
	});

	// It used to answer as soon as the chooser was up, which let go of the sent card's latch
	// (sent-move-flow.js#makeSentMove): a double click opened two choosers, and both could roll.
	describe("asking its stat", () => {
		let opened;
		beforeEach(() => {
			opened = [];
			vi.stubGlobal("Dialog", class { constructor(data) { this.data = data; opened.push(this); } render() {} });
			vi.stubGlobal("Handlebars", { helpers: { statLabel: k => k.toUpperCase() } });
		});
		afterEach(() => { vi.unstubAllGlobals(); });

		/** The roll under way, and whether it has settled yet. */
		const start = s => {
			const state = { settled: false };
			state.result = s.rollBorrowedMove(borrowed("ask"), { messageFlags: STAMP }).then(r => { state.settled = true; return r; });
			return state;
		};
		const tick = () => new Promise(resolve => setTimeout(resolve, 0));

		it("is not done until the roll is, though the chooser has closed behind it", async () => {
			let land;
			const s = sheet({ onRoll: () => new Promise(resolve => { land = resolve; }) });
			const state = start(s);
			await tick();
			expect(state.settled).toBe(false);
			// As core's Dialog does: the button's callback, then the window's own close.
			opened[0].data.buttons.wis.callback();
			opened[0].data.close();
			await tick();
			expect(state.settled).toBe(false);
			land(true);
			expect(await state.result).toBe(true);
			expect(s._stonetopCharacter.onRoll.mock.calls[0][1]).toMatchObject({ statOverride: "wis", messageFlags: STAMP });
		});

		// Core leaves the buttons live until the closed window is off the page, so a fast second click still lands.
		it.each(["wis", "str"])("rolls once for a double click, the second on %s", async second => {
			const s = sheet();
			const state = start(s);
			for (const key of ["wis", second]) {
				opened[0].data.buttons[key].callback();
				opened[0].data.close();
			}
			expect(await state.result).toBe(true);
			await tick();
			expect(promptRoll).toHaveBeenCalledTimes(1);
			expect(s._stonetopCharacter.onRoll).toHaveBeenCalledTimes(1);
			expect(s._stonetopCharacter.onRoll.mock.calls[0][1]).toMatchObject({ statOverride: "wis" });
		});

		it("is done, with nothing rolled, when the chooser is closed or the prompt after it is", async () => {
			const s = sheet();
			const closed = start(s);
			opened[0].data.close();
			expect(await closed.result).toBe(false);
			promptRoll.mockResolvedValueOnce(null);
			const backedOut = start(s);
			opened[1].data.buttons.str.callback();
			opened[1].data.close();
			expect(await backedOut.result).toBe(false);
			expect(s._stonetopCharacter.onRoll).not.toHaveBeenCalled();
		});
	});
});
