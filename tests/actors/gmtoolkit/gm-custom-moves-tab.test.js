// @vitest-environment happy-dom
// The GM Toolkit's Custom moves view (a Prep tab view): the world's kept moves, each with Send to
// chat, Edit and Delete, and New move on its bar.
//
// What breaks it quietly: a click matched outside the pane (other views print buttons too); a move
// read when it was DRAWN rather than when it is clicked; a delete that does not ask; and the toolkit
// never hearing about a move at all, because a world Item is not this sheet's document.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SYSTEM_ID } from "../../../module/system-id.js";
import { fakeHooks } from "../../fakes/hooks.js";

const flow = vi.hoisted(() => ({ openSendMove: vi.fn() }));
vi.mock("../../../module/sent-moves/sent-move-flow.js", async importOriginal => ({ ...(await importOriginal()), openSendMove: flow.openSendMove }));
const ask = vi.hoisted(() => ({ confirmOutcome: vi.fn(async () => true) }));
vi.mock("../../../module/utils/ask-with-buttons.js", () => ask);
const editor = vi.hoisted(() => ({ opened: [] }));
vi.mock("../../../module/actors/character/dialogs/CustomMoveDialog.js", () => ({
	CustomMoveDialog: class { constructor(saver, opts) { editor.opened.push({ saver, opts }); } render() { return this; } },
	worldMoveSaver: () => ({ world: true }),
}));

const {
	CUSTOM_MOVE_FOLD_SELECTOR, gmCustomMovesContext, watchSendableMoves, wireCustomMoveFolds, wireGmCustomMoves,
} = await import("../../../module/actors/gmtoolkit/gm-custom-moves-tab.js");

const custom = { [SYSTEM_ID]: { custom: true } };
function move(id, name, system = {}) {
	return { id, type: "move", name, system: { moveType: "other", ...system }, flags: custom, delete: vi.fn(async () => {}) };
}

let items;
const savedGame = globalThis.game;
const savedHooks = globalThis.Hooks;
beforeEach(() => {
	vi.clearAllMocks();
	editor.opened.length = 0;
	items = [
		move("wade", "Wade the Marsh"),
		move("ford", "Cross the Ford", { rollType: "con", description: "<p>Roll +CON.</p>", moveResults: { success: { label: "10+", value: "Dry." } } }),
		{ id: "sword", type: "gear", name: "Sword", flags: {}, system: {} },
		{ ...move("held", "On a Sheet"), parent: {} },
	];
	globalThis.game = { ...savedGame, user: { id: "gm", isGM: true }, items: Object.assign(items, { get: id => items.find(i => i.id === id) }) };
});
afterEach(() => { globalThis.game = savedGame; globalThis.Hooks = savedHooks; });

describe("the view's list", () => {
	it("is the world's kept moves by name, each with its roll and its text", () => {
		const { moves, total } = gmCustomMovesContext(items);
		expect(total).toBe(2);
		expect(moves.map(m => [m.id, m.name, m.chip])).toEqual([["ford", "Cross the Ford", "+CON"], ["wade", "Wade the Marsh", "No roll"]]);
		expect(moves[0]).toMatchObject({ description: "<p>Roll +CON.</p>", moveResults: { success: { label: "10+", value: "Dry." } }, open: false });
	});

	it("reads the world's own Items when handed none, and draws open the folds the GM left open", () => {
		const { moves } = gmCustomMovesContext(undefined, { open: new Set(["wade"]) });
		expect(moves.map(m => [m.id, m.open])).toEqual([["ford", false], ["wade", true]]);
	});
});

/** The pane as the template draws it, beside another view's button of the same kind. */
function pane() {
	const root = document.createElement("div");
	root.innerHTML = `
		<div class="tab letters"><button class="stonetop-gm-custom-move-add-btn" id="stray">stray</button></div>
		<div class="tab custommoves">
			<button class="stonetop-gm-custom-move-add-btn" id="add">New move</button>
			<details class="stonetop-gm-custom-move" data-move-id="ford">
				<summary>Cross the Ford</summary>
				<button data-custom-move-act="send"><i></i> Send to chat</button>
				<button data-custom-move-act="edit">Edit</button>
				<button data-custom-move-act="delete">Delete</button>
			</details>
			<details class="stonetop-gm-custom-move" data-move-id="gone"><button data-custom-move-act="send" id="gone">Send</button></details>
		</div>`;
	document.body.replaceChildren(root);
	wireGmCustomMoves(root);
	return root;
}
const press = (root, sel) => root.querySelector(sel).click();
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe("the view's buttons", () => {
	it("open the send window: blank for New move, on the move for its Send, from the icon too", () => {
		const root = pane();
		press(root, "#add");
		expect(flow.openSendMove).toHaveBeenLastCalledWith();
		press(root, '[data-move-id="ford"] [data-custom-move-act="send"] i');
		expect(flow.openSendMove).toHaveBeenLastCalledWith(items[1]);
		expect(flow.openSendMove).toHaveBeenCalledTimes(2);
	});

	it("answer only inside the pane, and not for a move that has gone", () => {
		const root = pane();
		press(root, "#stray");
		press(root, "#gone");
		expect(flow.openSendMove).not.toHaveBeenCalled();
	});

	it("open the whole editor on Edit, saving to the world move", async () => {
		press(pane(), '[data-custom-move-act="edit"]');
		await settle();
		expect(editor.opened).toEqual([{ saver: { world: true }, opts: { item: items[1] } }]);
	});

	it("delete a move only once the GM has said so, with the red button", async () => {
		const root = pane();
		ask.confirmOutcome.mockResolvedValueOnce(false);
		press(root, '[data-custom-move-act="delete"]');
		await settle();
		expect(items[1].delete).not.toHaveBeenCalled();

		press(root, '[data-custom-move-act="delete"]');
		await settle();
		expect(items[1].delete).toHaveBeenCalledTimes(1);
		const asked = ask.confirmOutcome.mock.calls[1][0];
		expect(asked.title).toBe("Delete Cross the Ford?");
		expect(asked.yes).toMatchObject({ label: "Delete the move", className: "stonetop-dialog-btn--danger" });
		expect(asked.no.label).toBe("Keep it");
	});
});

describe("which moves are unfolded", () => {
	it("is kept in the sheet's set as the GM opens and shuts them", () => {
		const root = document.createElement("div");
		root.innerHTML = '<details class="stonetop-gm-custom-move" data-move-id="ford"><summary>x</summary></details><details data-move-id="other"></details>';
		const open = new Set();
		wireCustomMoveFolds(root, open);
		const [fold, other] = root.querySelectorAll("details");
		expect(fold.matches(CUSTOM_MOVE_FOLD_SELECTOR)).toBe(true);
		const toggle = (el, to) => { el.open = to; el.dispatchEvent(new Event("toggle")); };
		toggle(fold, true);
		toggle(other, true);
		expect([...open]).toEqual(["ford"]);
		toggle(fold, false);
		expect([...open]).toEqual([]);
	});
});

describe("keeping the view current", () => {
	it("hears a kept move written, changed or deleted, or one that starts or stops being one, and stops when told", () => {
		const hooks = globalThis.Hooks = fakeHooks();
		const onChange = vi.fn();
		const stop = watchSendableMoves(onChange);
		const fired = (name, item) => { onChange.mockClear(); hooks.fire(name, item); return onChange.mock.calls.length; };

		const fresh = move("fresh", "Fresh");
		expect(fired("createItem", fresh)).toBe(1);
		expect(fired("updateItem", fresh)).toBe(1);
		expect(fired("deleteItem", fresh)).toBe(1);
		// Listed when the sheet opened, and edited so it no longer can be sent; then back.
		const [wade] = items;
		expect(fired("updateItem", { ...wade, flags: {} })).toBe(1);
		expect(fired("updateItem", { ...wade, flags: {} })).toBe(0);
		expect(fired("updateItem", wade)).toBe(1);

		// Never listed: a homebrew playbook's move, gear, a move on a sheet.
		for (const other of [{ ...move("hb", "Homebrew"), flags: { [SYSTEM_ID]: { homebrewPlaybook: "x" } } }, items[2], items[3]]) {
			for (const name of ["createItem", "updateItem", "deleteItem"]) expect(fired(name, other), `${name} ${other.id}`).toBe(0);
		}

		stop();
		expect(hooks.handlers.size).toBe(0);
	});
});
