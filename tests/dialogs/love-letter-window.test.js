// @vitest-environment happy-dom
// The Write a Love Letter window is the letter and nothing else: no rail of tabs, no list of the
// letters already written. Those are listed on the GM Toolkit's Prep tab (its Love letters view,
// tests/actors/gmtoolkit/gm-letters-tab.test.js), where a draft opens back in this window. With no
// list to keep current, the window watches nothing in the world while it is open.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Handlebars from "handlebars";
import { STONETOP_SCOPE } from "../../module/actors/character/StonetopFlags.js";
import { LOVE_LETTER_DRAFT_FLAG, LOVE_LETTER_RESOLVED_FLAG, LOVE_LETTER_SENT_FLAG } from "../../module/actors/character/love-letters.js";
import { LoveLetterDialog } from "../../module/dialogs/LoveLetterDialog.js";
import { LiveDocumentWindow } from "../../module/utils/live-document-window.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = fs.readFileSync(path.join(HERE, "../../templates/dialogs/love-letter.hbs"), "utf8");

const hb = Handlebars.create();
hb.registerPartial("stonetop.format-key", fs.readFileSync(path.join(HERE, "../../templates/dialogs/partials/format-key.hbs"), "utf8"));
hb.registerHelper("localize", key => key);
hb.registerHelper("eq", (a, b) => a === b);
const draw = hb.compile(TEMPLATE);

function letter(id, flags) {
	return { id, _id: id, type: "move", name: `Letter ${id}`, flags: { [STONETOP_SCOPE]: { loveLetter: true, ...flags } }, system: { moveType: "other", rollType: "" }, _stats: { createdTime: 1 } };
}

let actor;
beforeEach(() => {
	// The roll picker labels its stats through the system's helper (as love-letter-drafts.test.js stubs it).
	globalThis.Handlebars ??= {};
	globalThis.Handlebars.helpers ??= {};
	globalThis.Handlebars.helpers.statLabel ??= k => String(k);
	actor = { id: "hero", name: "Hero", type: "character", items: [], testUserPermission: () => false };
	actor.items.get = id => actor.items.find(i => i.id === id);
	globalThis.game = {
		user: { id: "gm", isGM: true },
		users: [],
		actors: Object.assign([actor], { get: id => (id === actor.id ? actor : null) }),
		i18n: { localize: k => k, format: k => k },
	};
});
afterEach(() => { delete globalThis.game; });

describe("the Write a Love Letter window", () => {
	const drafted = () => letter("d", { [LOVE_LETTER_DRAFT_FLAG]: true });
	const sent = () => letter("s", { [LOVE_LETTER_SENT_FLAG]: 5, [LOVE_LETTER_RESOLVED_FLAG]: true });

	it("is the letter alone, blank, on a draft, or on a sent letter", () => {
		for (const item of [null, drafted(), sent()]) {
			if (item) { item.parent = actor; actor.items.push(item); }
			const root = document.createElement("div");
			root.innerHTML = draw(new LoveLetterDialog({ item, actor: item ? actor : null }).getData());
			expect(root.querySelector(".stonetop-guide-toc, [data-tab]")).toBeNull();
			expect(root.querySelector(".stonetop-love-letter-lists, .stonetop-love-letter-draft-open, .stonetop-love-letter-all-open")).toBeNull();
			expect(root.querySelector("[name=name]")).not.toBeNull();
			expect(root.querySelector(".stonetop-love-letter-nav .stonetop-love-letter-save")).not.toBeNull();
		}
	});

	it("offers Save as draft until the letter is sent", () => {
		const canDraft = item => {
			if (item) item.parent = actor;
			const root = document.createElement("div");
			root.innerHTML = draw(new LoveLetterDialog({ item, actor: item ? actor : null }).getData());
			return !!root.querySelector(".stonetop-love-letter-draft");
		};
		expect([canDraft(null), canDraft(drafted()), canDraft(sent())]).toEqual([true, true, false]);
	});

	// No list to keep current, so nothing in the world to listen to while it is open.
	it("watches nothing in the world", () => {
		const dlg = new LoveLetterDialog();
		expect(dlg).not.toBeInstanceOf(LiveDocumentWindow);
		expect(dlg._watchedHooks).toBeUndefined();
	});
});
