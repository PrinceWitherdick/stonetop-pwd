// @vitest-environment happy-dom
// The Write a Love Letter window's All letters list (and its drafts list) follow the letters while
// the window is open. A letter resolved, resent, sent or deleted anywhere redraws the lists in place,
// never the whole window, which would take what the GM is typing below them. A row opens the sheet
// as the letter stands when it is clicked, not as it stood when the row was drawn.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import Handlebars from "handlebars";
import { STONETOP_SCOPE } from "../../module/actors/character/StonetopFlags.js";
import { LOVE_LETTER_RESOLVED_FLAG, LOVE_LETTER_SENT_FLAG } from "../../module/actors/character/love-letters.js";
import { LoveLetterDialog } from "../../module/dialogs/LoveLetterDialog.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = fs.readFileSync(path.join(HERE, "../../templates/dialogs/love-letter.hbs"), "utf8");
const LISTS = fs.readFileSync(path.join(HERE, "../../templates/dialogs/partials/love-letter-lists.hbs"), "utf8");

const hb = Handlebars.create();
hb.registerHelper("localize", key => key);
hb.registerHelper("concat", (...args) => args.slice(0, -1).join(""));
hb.registerHelper("eq", (a, b) => a === b);
hb.registerPartial("stonetop.love-letter-lists", LISTS);
const draw = hb.compile(TEMPLATE);
const drawLists = hb.compile(LISTS);

const WAITING = "stonetop.character.moves.loveLetter.waitingBadge";
const RESOLVED = "stonetop.character.moves.loveLetter.resolvedBadge";

function sentLetter(id) {
	return {
		id, _id: id, type: "move", name: `Letter ${id}`,
		flags: { [STONETOP_SCOPE]: { loveLetter: true, [LOVE_LETTER_SENT_FLAG]: 10, [LOVE_LETTER_RESOLVED_FLAG]: false } },
		system: { moveType: "other", rollType: "" },
		_stats: { createdTime: 1 },
	};
}

let hooks;
let actor;
let letter;

beforeEach(() => {
	// The roll picker labels its stats through the system's helper (as love-letter-drafts.test.js stubs it).
	globalThis.Handlebars ??= {};
	globalThis.Handlebars.helpers ??= {};
	globalThis.Handlebars.helpers.statLabel ??= k => String(k);
	letter = sentLetter("l1");
	actor = { id: "hero", name: "Hero", type: "character", items: [letter], sheet: { render: vi.fn() }, testUserPermission: () => false };
	actor.items.get = id => actor.items.find(i => i.id === id);
	letter.parent = actor;
	hooks = new Map();
	let next = 0;
	globalThis.Hooks = {
		on: vi.fn((name, fn) => { const id = ++next; hooks.set(id, { name, fn }); return id; }),
		off: vi.fn((_name, id) => hooks.delete(id)),
	};
	// The lists redraw from their own partial, with only their own data.
	globalThis.renderTemplate = async (file, data) => (file.endsWith("partials/love-letter-lists.hbs") ? drawLists(data) : draw(data));
	globalThis.game = {
		user: { id: "gm", isGM: true },
		users: [],
		actors: Object.assign([actor], { get: id => (id === actor.id ? actor : null) }),
		i18n: { localize: k => k, format: k => k },
	};
});

afterEach(() => {
	delete globalThis.Hooks;
	delete globalThis.renderTemplate;
	delete globalThis.game;
});

const fire = (name, doc) => { for (const hook of hooks.values()) if (hook.name === name) hook.fn(doc); };

function openWindow() {
	const dlg = new LoveLetterDialog();
	const root = document.createElement("div");
	root.innerHTML = draw(dlg.getData());
	dlg.options = { ...(dlg.options ?? {}), template: "love-letter.hbs" };
	Object.defineProperty(dlg, "rendered", { get: () => true });
	dlg.element = [root];
	dlg.setPosition = vi.fn();
	dlg._wireLists(root);
	dlg._watch();
	return { dlg, root };
}

describe("the blank window's lists", () => {
	it("are redrawn in place when a letter changes, and the form below keeps what was typed", async () => {
		const { dlg, root } = openWindow();
		const typed = root.querySelector("[name=name]");
		typed.value = "Half a title";
		expect(root.querySelector(".stonetop-love-letter-all").textContent).toContain(WAITING);

		letter.flags[STONETOP_SCOPE][LOVE_LETTER_RESOLVED_FLAG] = true;
		await dlg._refreshLists();

		expect(root.querySelector(".stonetop-love-letter-all").textContent).toContain(RESOLVED);
		expect(root.querySelector("[name=name]")).toBe(typed);
		expect(typed.value).toBe("Half a title");
	});

	it("are refreshed for a love letter's change, and left alone for any other item's", () => {
		const { dlg } = openWindow();
		const changed = vi.spyOn(dlg, "_scheduleRender").mockImplementation(() => {});
		fire("updateItem", { type: "move", flags: {} });
		expect(changed).not.toHaveBeenCalled();
		fire("updateItem", letter);
		fire("deleteItem", letter);
		expect(changed).toHaveBeenCalledTimes(2);
	});

	it("stop following the letters when the window closes", async () => {
		const { dlg } = openWindow();
		expect(hooks.size).toBe(3);
		await dlg.close().catch(() => {});
		expect(hooks.size).toBe(0);
	});
});

describe("a row of the All letters list", () => {
	it("opens the sheet as the letter stands now, with Past letters unfolded once it is resolved", () => {
		const { root } = openWindow();
		letter.flags[STONETOP_SCOPE][LOVE_LETTER_RESOLVED_FLAG] = true;   // resolved since the row was drawn
		root.querySelector(".stonetop-love-letter-all-open").click();
		expect(actor.sheet.render).toHaveBeenCalled();
		expect([...actor.sheet._openLoveLetterFolds]).toEqual(["archive", "l1"]);
	});
});
