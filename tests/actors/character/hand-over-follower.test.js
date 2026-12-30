import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRepo } from "../../fakes/css.js";
import { CreateFollowerDialog } from "../../../module/actors/character/dialogs/CreateFollowerDialog.js";
import { MonsterToFollowerDialog } from "../../../module/actors/character/dialogs/MonsterToFollowerDialog.js";
import { NpcToFollowerDialog } from "../../../module/actors/character/dialogs/NpcToFollowerDialog.js";

// The three windows that build a follower hold the only copy of what the player typed, so a follower
// that could not be stored leaves the window open and is never announced as added
// (dialogs/hand-over-follower.js).

const actor = () => ({ uuid: "Actor.hero", name: "Ellis", isOwner: true, getFlag: () => ({}), update: vi.fn(async () => {}) });
const source = { name: "Wren", uuid: "Actor.wren", system: {}, items: [] };

const WINDOWS = [
	["Create a Follower", store => new CreateFollowerDialog(actor(), store)],
	["a dropped monster", store => new MonsterToFollowerDialog(actor(), source, store)],
	["a dropped NPC", store => new NpcToFollowerDialog(actor(), source, store)],
];

let notes;
beforeEach(() => {
	notes = { info: vi.fn(), error: vi.fn() };
	vi.stubGlobal("ui", { notifications: notes });
	vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe.each(WINDOWS)("%s", (_name, open) => {
	it("stays open, and says so, when the follower could not be stored", async () => {
		const app = open(async () => { throw new Error("refused"); });
		app.close = vi.fn();
		await app._finish();
		expect(app.close).not.toHaveBeenCalled();
		expect(notes.info).not.toHaveBeenCalled();
		expect(notes.error).toHaveBeenCalledTimes(1);
	});

	it("announces the follower and closes once it is stored", async () => {
		const store = vi.fn(async () => {});
		const app = open(store);
		app.close = vi.fn();
		await app._finish();
		expect(store).toHaveBeenCalledTimes(1);
		expect(notes.info).toHaveBeenCalledTimes(1);
		expect(notes.error).not.toHaveBeenCalled();
		expect(app.close).toHaveBeenCalledTimes(1);
	});
});

describe("the character sheet's callback", () => {
	it("lets a failed write through to the window", () => {
		const js = readRepo("module/actors/character/StonetopCharacterSheet.js");
		const body = js.match(/async _applyCustomFollower\(data\) \{([\s\S]*?)\n\t\t\}/)[1];
		expect(body).toContain("await applyCustomFollower(this.actor, data);");
		expect(body).not.toMatch(/_renderAfter/);
	});
});
