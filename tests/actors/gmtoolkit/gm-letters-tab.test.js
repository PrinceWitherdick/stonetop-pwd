// @vitest-environment happy-dom
// The GM Toolkit's Love letters view (a Prep tab view): the writing window's lists, drawn off the same
// builder, with New letter on its bar.
//
// What breaks it quietly: a row read when it was DRAWN rather than when it is clicked (a letter the
// player has answered since opens as it was); a click matched outside the pane (the writing window
// draws the same row classes); and the toolkit never hearing about a letter at all, because a letter
// is an item on its recipient's sheet and a sheet is only told about its own document.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { STONETOP_SCOPE } from "../../../module/actors/character/StonetopFlags.js";
import { LOVE_LETTER_DRAFT_FLAG, LOVE_LETTER_RESOLVED_FLAG, LOVE_LETTER_SENT_FLAG } from "../../../module/actors/character/love-letters.js";

const dialog = vi.hoisted(() => ({ open: vi.fn(), edit: vi.fn() }));
vi.mock("../../../module/dialogs/LoveLetterDialog.js", () => ({
	LoveLetterDialog: class {
		static open = dialog.open;
		static edit = dialog.edit;
	},
}));

const { gmLoveLettersContext, wireGmLoveLetters, watchLoveLetters } = await import("../../../module/actors/gmtoolkit/gm-letters-tab.js");
const { loveLetterLists } = await import("../../../module/actors/character/love-letter-lists.js");
const { wireOpenFolds } = await import("../../../module/utils/open-folds.js");

function letter(id, flags) {
	return { id, type: "move", name: `Letter ${id}`, flags: { [STONETOP_SCOPE]: { loveLetter: true, ...flags } }, system: {}, _stats: { createdTime: 1 } };
}

function character(id, items) {
	const actor = { id, name: `Hero ${id}`, type: "character", items, sheet: { render: vi.fn() } };
	actor.items.get = itemId => items.find(i => i.id === itemId);
	for (const item of items) item.parent = actor;
	return actor;
}

let wren;
let bram;
beforeEach(() => {
	dialog.open.mockClear();
	dialog.edit.mockClear();
	wren = character("wren", [
		letter("draft", { [LOVE_LETTER_DRAFT_FLAG]: true }),
		letter("waiting", { [LOVE_LETTER_SENT_FLAG]: 5, [LOVE_LETTER_RESOLVED_FLAG]: false }),
	]);
	bram = character("bram", [
		letter("answered", { [LOVE_LETTER_SENT_FLAG]: 3, [LOVE_LETTER_RESOLVED_FLAG]: true }),
		{ id: "sword", type: "gear", name: "Sword", flags: {}, system: {} },
	]);
	globalThis.game = {
		...(globalThis.game ?? {}),
		user: { id: "gm", isGM: true },
		actors: Object.assign([wren, bram], { get: id => [wren, bram].find(a => a.id === id) }),
	};
});

describe("the view's lists", () => {
	it("are the writing window's, and count the drafts and the letters still waiting as live", () => {
		const lists = gmLoveLettersContext();
		expect(lists).toEqual(loveLetterLists());
		expect(lists.drafts.map(d => d.itemId)).toEqual(["draft"]);
		// Waiting first, answered after, each by character: what a GM scans this for is what is open.
		expect(lists.sections.map(s => [s.key, s.count, s.groups.map(g => [g.recipient, g.letters.map(l => l.itemId)])])).toEqual([
			["waiting", 1, [["Hero wren", ["waiting"]]]],
			["answered", 1, [["Hero bram", ["answered"]]]],
		]);
		expect(lists).toMatchObject({ waitingCount: 1, answeredCount: 1, allLettersCount: 2, total: 3, live: 2 });
	});

	it("leave out a section with nothing in it", () => {
		bram.items.splice(0, 1);
		expect(loveLetterLists().sections.map(s => s.key)).toEqual(["waiting"]);
	});

	// Enough to read the letter in place: its text, its sign-off, what came of it.
	it("carry each sent letter's text, sign-off and outcome, and whether the GM has it open", () => {
		wren.items[1].system = { description: "<p>Dear Wren</p>", signed: "XOXO", moveResults: { success: { value: "Yes" } } };
		const row = loveLetterLists(undefined, { open: new Set(["waiting"]) }).sections[0].groups[0].letters[0];
		expect(row).toMatchObject({ description: "<p>Dear Wren</p>", signed: "XOXO", moveResults: { success: { value: "Yes" } }, outcome: null, open: true });
		expect(loveLetterLists().sections[0].groups[0].letters[0].open).toBe(false);
	});
});

describe("a fold on the toolkit's Prep views", () => {
	// A letter's or a kept move's. The toolkit redraws for every one written anywhere, and a <details> forgets it was
	// open; `toggle` does not bubble, so the root listens in the capture phase.
	it("is remembered open and shut by its host, through the list being swapped underneath", () => {
		const root = document.createElement("div");
		document.body.replaceChildren(root);
		const open = new Set();
		wireOpenFolds(root, open, { selector: ".stonetop-fold", key: "fold" });
		const draw = () => { root.innerHTML = `<details class="stonetop-fold stonetop-love-letter-entry" data-fold="l1"><summary>x</summary>y</details>`; return root.firstChild; };
		const fold = draw();
		fold.open = true;
		fold.dispatchEvent(new Event("toggle"));
		expect([...open]).toEqual(["l1"]);
		const again = draw();
		again.open = false;
		again.dispatchEvent(new Event("toggle"));
		expect(open.size).toBe(0);
		// Anything else that toggles in the host is not one.
		root.innerHTML = `<details class="stonetop-other" data-fold="x" open></details>`;
		root.firstChild.dispatchEvent(new Event("toggle"));
		expect(open.size).toBe(0);
	});
});

describe("the view's buttons", () => {
	function pane() {
		const root = document.createElement("div");
		root.innerHTML = `<div class="tab letters">
			<button class="stonetop-gm-letter-add-btn">New letter</button>
			<button class="stonetop-love-letter-draft-open" data-actor-id="wren" data-item-id="draft">draft</button>
			<button class="stonetop-love-letter-all-open" data-actor-id="bram" data-item-id="answered">sent</button>
		</div>
		<div class="tab sites"><button class="stonetop-love-letter-all-open" data-actor-id="bram" data-item-id="answered">elsewhere</button></div>`;
		wireGmLoveLetters(root);
		return root;
	}

	it("New letter opens the writing window", () => {
		pane().querySelector(".stonetop-gm-letter-add-btn").click();
		expect(dialog.open).toHaveBeenCalledTimes(1);
	});

	// Through the dialog's own door (LoveLetterDialog.edit), so a second click finds the window
	// already open on the draft instead of a second window that would Save over the first.
	it("a draft opens in the writing window, on that draft", () => {
		pane().querySelector(".stonetop-love-letter-draft-open").click();
		expect(dialog.edit).toHaveBeenCalledTimes(1);
		expect(dialog.edit).toHaveBeenCalledWith({ item: wren.items[0], actor: wren });
	});

	it("Open on the sheet, inside a sent letter, opens its character's sheet at the letter, as it stands when clicked", () => {
		const root = pane();
		root.querySelector(".tab.letters .stonetop-love-letter-all-open").click();
		expect(bram.sheet.render).toHaveBeenCalled();
		// Answered, so the sheet is asked to unfold Past letters at it.
		expect([...bram.sheet._openLoveLetterFolds]).toEqual(["archive", "answered"]);
	});

	it("answers only inside its own pane, and does nothing for a letter that has gone", () => {
		const root = pane();
		root.querySelector(".tab.sites .stonetop-love-letter-all-open").click();
		expect(bram.sheet.render).not.toHaveBeenCalled();
		bram.items.splice(0, 1);
		root.querySelector(".tab.letters .stonetop-love-letter-all-open").click();
		expect(bram.sheet.render).not.toHaveBeenCalled();
	});
});

describe("watching the letters", () => {
	let hooks;
	beforeEach(() => {
		hooks = new Map();
		let next = 0;
		globalThis.Hooks = {
			on: vi.fn((name, fn) => { const id = ++next; hooks.set(id, { name, fn }); return id; }),
			off: vi.fn((_name, id) => hooks.delete(id)),
		};
	});
	afterEach(() => { delete globalThis.Hooks; });
	const fire = (name, ...args) => { for (const h of hooks.values()) if (h.name === name) h.fn(...args); };

	it("hears a love letter written, changed or deleted on any character, and nothing else", () => {
		const changed = vi.fn();
		watchLoveLetters(changed);
		fire("updateItem", bram.items[1]);
		fire("updateActor", wren, { system: { attributes: { hp: { value: 3 } } } });
		expect(changed).not.toHaveBeenCalled();
		fire("createItem", wren.items[0]);
		fire("updateItem", wren.items[1]);
		fire("deleteItem", bram.items[0]);
		expect(changed).toHaveBeenCalledTimes(3);
	});

	it("hears a character deleted with letters on it, and not one without", () => {
		const changed = vi.fn();
		watchLoveLetters(changed);
		fire("deleteActor", character("empty", []));
		fire("deleteActor", { type: "npc", items: [letter("x", {})] });
		expect(changed).not.toHaveBeenCalled();
		fire("deleteActor", wren);
		expect(changed).toHaveBeenCalledTimes(1);
	});

	// A Duplicate, an import or an `items` update brings letters in with no item hook of their own.
	it("hears a character arrive with letters on it, or have its items replaced, and not one without", () => {
		const changed = vi.fn();
		watchLoveLetters(changed);
		fire("createActor", character("empty", []));
		fire("updateActor", character("empty", []), { items: [] });
		expect(changed).not.toHaveBeenCalled();
		fire("createActor", wren);
		fire("updateActor", wren, { items: [{ name: "x" }] });
		expect(changed).toHaveBeenCalledTimes(2);
	});

	// The list prints the recipient's name over each group and on "Open …'s sheet".
	it("hears a character holding letters renamed, and not one without", () => {
		const changed = vi.fn();
		watchLoveLetters(changed);
		fire("updateActor", character("empty", []), { name: "Nobody" });
		expect(changed).not.toHaveBeenCalled();
		fire("updateActor", wren, { name: "Wren the Younger" });
		expect(changed).toHaveBeenCalledTimes(1);
	});

	it("lets go of every hook when told to stop", () => {
		const stop = watchLoveLetters(vi.fn());
		expect(hooks.size).toBe(6);
		stop();
		expect(hooks.size).toBe(0);
	});
});
