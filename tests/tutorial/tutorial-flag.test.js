import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import Handlebars from "handlebars";
import { readRepo, repoPath } from "../fakes/css.js";
import { SYSTEM_ID } from "../../module/system-id.js";
import { isTutorialEnabled } from "../../module/settings.js";
import { _ensureSystemMacros, _postStartupWelcomeMessageOnce, ensurePlayerHotbarMacros } from "../../module/hooks/Ready.js";

// Foundry's own `eq` helper, which the Welcome guide's template uses and the shared test setup does not register.
if (!Handlebars.helpers.eq) Handlebars.registerHelper("eq", (a, b) => a === b);

// THE TUTORIAL IS BUILT AND NOT RELEASED, AND THIS IS WHAT KEEPS IT THAT WAY. The other suites in this
// folder prove it works; this one proves nobody can reach it until `tutorialEnabled` is set.
//
// WHEN IT SHIPS: delete this file, the setting, `isTutorialEnabled` and every use of it, give the new-world
// bar in tests/hooks/system-macros-gm.test.js its Tutorial in slot 7, and put the wiki page back as the
// comment at the top of wiki-drafts/The-Tutorial.md says.

const TUTORIAL = {
	name: "Tutorial",
	img: "systems/stonetop-pwd/assets/icons/macros/tutorial.svg",
	command: "game.stonetop?.openTutorial?.()",
};

let saved, stored, create;
beforeEach(() => {
	saved = { game: global.game, Macro: global.Macro, ChatMessage: global.ChatMessage, CONST: global.CONST, fetch: global.fetch };
	global.CONST = { ...saved.CONST, DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } };
	global.fetch = vi.fn(async () => ({ ok: false }));
	create = vi.fn(async data => data);
	global.ChatMessage = { create };
	stored = { systemHotbarLayoutVersion: 999 };
});
afterEach(() => { Object.assign(global, saved); });

/** A world holding `macros`, with `hotbar` on the bar of whoever is looking. */
function world(macros = [], hotbar = {}) {
	const list = Object.assign([...macros], { get: id => list.find(m => m.id === id) });
	const user = {
		id: "gm", isGM: true, active: true, hotbar: { ...hotbar },
		toObject: () => ({ hotbar: { ...user.hotbar } }),
		update: async data => { user.hotbar = data.hotbar; },
		assignHotbarMacro: async (macro, slot) => { user.hotbar[slot] = macro.id; },
	};
	let made = 0;
	global.Macro = {
		create: async data => { const macro = { id: `new${++made}`, update: async () => {}, ...data }; list.push(macro); return macro; },
		deleteDocuments: async ids => { for (const id of ids) list.splice(list.findIndex(m => m.id === id), 1); },
	};
	global.game = {
		...saved.game, macros: list, user, folders: [], packs: { get: () => undefined },
		users: Object.assign([user], { activeGM: user }),
		settings: {
			get: (scope, key) => (scope === SYSTEM_ID ? stored[key] : undefined),
			set: async (scope, key, value) => { stored[key] = value; },
		},
	};
	return { list, user };
}

describe("the switch", () => {
	it("is a hidden world setting, off by default", () => {
		const block = /game\.settings\.register\(SYSTEM_ID, "tutorialEnabled", \{([\s\S]*?)\n\t\}\);/.exec(readRepo("module/settings.js"));
		expect(block, "tutorialEnabled is not registered").not.toBeNull();
		expect(block[1]).toMatch(/scope:\s*"world"/);
		expect(block[1]).toMatch(/config:\s*false/);
		expect(block[1]).toMatch(/default:\s*false/);
	});

	it("reads as off until a world has set it", () => {
		world();
		expect(isTutorialEnabled()).toBe(false);
		stored.tutorialEnabled = true;
		expect(isTutorialEnabled()).toBe(true);
	});
});

describe("the hotbar", () => {
	it("gets no Tutorial macro while it is off", async () => {
		const { list } = world();
		await _ensureSystemMacros();
		expect(list.map(m => m.name)).toContain("End of Session");
		expect(list.map(m => m.name)).not.toContain("Tutorial");
	});

	it("loses one made while it was on, and its slot with it", async () => {
		const { list, user } = world([{ id: "tut", ...TUTORIAL }], { 7: "tut" });
		await _ensureSystemMacros();
		expect(list.get("tut")).toBeUndefined();
		expect(user.hotbar).not.toHaveProperty("7");
	});

	it("keeps it while it is on, and a GM's own macro of that name while it is off", async () => {
		stored.tutorialEnabled = true;
		const on = world([{ id: "tut", update: async () => {}, ...TUTORIAL }], { 7: "tut" });
		await _ensureSystemMacros();
		expect(on.user.hotbar[7]).toBe("tut");

		stored.tutorialEnabled = false;
		const off = world([{ id: "mine", ...TUTORIAL, command: "ui.notifications.info('mine')" }], { 7: "mine" });
		await _ensureSystemMacros();
		expect(off.user.hotbar[7]).toBe("mine");
	});

	it("puts it on a player's bar only while it is on", async () => {
		const macro = { id: "tut", canExecute: true, ...TUTORIAL };
		const off = world([macro]);
		await ensurePlayerHotbarMacros();
		expect(off.user.hotbar).toEqual({});

		stored.tutorialEnabled = true;
		const on = world([macro]);
		await ensurePlayerHotbarMacros();
		expect(on.user.hotbar).toEqual({ 3: "tut" });
	});
});

describe("the windows and cards that offer it", () => {
	it("says nothing of it on the welcome card while it is off", async () => {
		world();
		await _postStartupWelcomeMessageOnce();
		expect(create).toHaveBeenCalledTimes(1);
		expect(create.mock.calls[0][0].content).toContain("stonetop-startup-open-welcome");
		expect(create.mock.calls[0][0].content).not.toMatch(/tutorial/i);
	});

	it("offers it on the welcome card while it is on", async () => {
		stored.tutorialEnabled = true;
		world();
		await _postStartupWelcomeMessageOnce();
		expect(create.mock.calls[0][0].content).toContain("stonetop-startup-open-tutorial");
	});

	it("is in the Welcome guide only while it is on", async () => {
		const draw = tutorialEnabled => renderTemplate("systems/stonetop-pwd/templates/dialogs/welcome.hbs", {
			activeTab: "overview", sections: [], active: {}, players: [], tutorialEnabled,
		});
		expect(await draw(false)).not.toMatch(/tutorial/i);
		expect(await draw(true)).toContain('data-action="tutorial"');
		expect(readRepo("module/dialogs/WelcomeDialog.js")).toContain("tutorialEnabled: isTutorialEnabled(),");
	});
});

// Inside hooks no unit test stands up, so read out of the source.
describe("what is wired at load", () => {
	const MAIN = readRepo("stonetop.js");

	it("opens no window, answers no query and hears no play while it is off", () => {
		expect(readRepo("module/hooks/Ready.js")).toContain("if (isTutorialEnabled()) game.stonetop.openTutorial = () => openTutorial();");
		expect(MAIN).toContain("if (CONFIG.queries && isTutorialEnabled()) CONFIG.queries[PRACTICE_QUERY]");
		expect(MAIN).toMatch(/if \(isTutorialEnabled\(\)\) \{\s*registerPracticeGround\(\);\s*Hooks\.once\("ready", listenForPlay\);\s*\}/);
		for (const call of ["registerPracticeGround();", "listenForPlay)"]) expect(MAIN.split(call), call).toHaveLength(2);
	});

	// The switch is a world setting: read before registerSettings it would always say no.
	it("asks only once the settings are registered", () => {
		const registered = MAIN.indexOf('bootStep("registerSettings", registerSettings)');
		expect(registered).toBeGreaterThan(-1);
		expect(MAIN.indexOf("isTutorialEnabled()")).toBeGreaterThan(registered);
	});
});

// `npm run wiki:publish` publishes everything in wiki/.
describe("the wiki", () => {
	it("says nothing of it", () => {
		const pages = fs.readdirSync(repoPath("wiki")).filter(file => file.endsWith(".md"));
		expect(pages.length).toBeGreaterThan(10);
		expect(pages.filter(page => /tutorial/i.test(page + readRepo(`wiki/${page}`)))).toEqual([]);
	});
});
