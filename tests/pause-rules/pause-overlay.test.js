// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SYSTEM_ID, ITEMS_PACK } from "../../module/system-id.js";
import { resetPackIndexFields } from "../../module/utils/pack-index.js";
import { CARD_MS } from "../../module/pause-rules/pause-deck.js";
import { _resetMoveCards } from "../../module/pause-rules/pause-cards.js";
import {
	registerPauseRules, showPauseRules, _resetPauseRules, PAUSE_RULES_ID, FADE_MS, QUICK_FADE_MS, LET_GO_MS,
} from "../../module/pause-rules/pause-overlay.js";

// The rule cards on the pause screen (module/pause-rules/pause-overlay.js): up while the game is
// paused and this reader wants them, one card showing, changed by the clock, a click or nothing
// while the pointer rests on it, and never a fade for a reader who asked for less motion.

const MOVES = [
	{ name: "Clash", system: { moveType: "basic", description: "<p>When you <strong><em>fight in melee</em></strong>, roll +STR.</p><ul><li>Avoid the attack</li><li>Strike hard</li></ul>" } },
	{ name: "Let Fly", system: { moveType: "basic", description: "<p>Take the shot.</p><img onerror=alert(1)><script>alert(2)</script>" } },
	{ name: "Aid", system: { moveType: "basic", description: "<p>Help someone.</p>" } },
];

let hooks;
let settings;
let heard;

const panel = () => document.getElementById(PAUSE_RULES_ID);
const upCards = () => [...panel().querySelectorAll(".stonetop-pause-rules-rule.is-up")];
const upTitle = () => upCards()[0].querySelector(".stonetop-pause-rules-title").textContent;
const card = () => panel().querySelector(".stonetop-pause-rules-card");
const motion = reduce => { window.matchMedia = () => ({ matches: reduce }); };
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

/** The world coming up: the moves are read, and the rules shown if the game is paused. */
async function ready() {
	globalThis.game.ready = true;
	hooks.ready();
	await settle();
}

function pause(paused = true) {
	globalThis.game.paused = paused;
	hooks.pauseGame(paused);
}

beforeEach(() => {
	// The start of a turn, so a whole CARD_MS is ahead of the first card.
	vi.useFakeTimers({ now: 40_000_000 * CARD_MS });
	motion(false);
	document.body.innerHTML = '<div id="interface"></div><figure id="pause" class="paused"><img><figcaption>Game Paused</figcaption></figure>';
	document.documentElement.className = "";
	hooks = {};
	settings = {};
	globalThis.Hooks = {
		on: (name, fn) => { hooks[name] = fn; },
		once: (name, fn) => { hooks[name] = fn; },
		off: () => {},
		call: () => true,
		callAll: () => true,
	};
	Object.assign(globalThis.game, {
		ready: false,
		paused: false,
		view: "game",
		settings: { get: (scope, key) => (scope === SYSTEM_ID ? settings[key] : undefined) },
		packs: { get: id => (id === ITEMS_PACK ? { index: MOVES, indexFields: new Set(), getIndex: async () => MOVES } : null) },
		socket: { onAny: fn => { heard = fn; } },
	});
	resetPackIndexFields();
	_resetMoveCards();
	_resetPauseRules();
	registerPauseRules();
});

afterEach(() => {
	_resetPauseRules();
	for (const key of ["ready", "paused", "view", "settings", "packs", "socket"]) delete globalThis.game[key];
	vi.useRealTimers();
});

describe("putting the rules up", () => {
	it("shows nothing while the game runs", async () => {
		await ready();
		expect(panel()).toBeNull();
	});

	it("puts the band in front of core's banner when the game is paused, with the caption and one card up", async () => {
		await ready();
		pause();
		expect(panel().nextElementSibling).toBe(document.getElementById("pause"));
		// Core's own "Game Paused", which the tests' table (this system's words alone) hands back as its key.
		expect(panel().querySelector(".stonetop-pause-rules-caption").textContent).toBe("GAME.Paused");
		expect(panel().querySelector(".stonetop-pause-rules-next").textContent).toBe("Click for the next rule");
		// Three moves read, and the three cards in our own words.
		expect(panel().querySelectorAll(".stonetop-pause-rules-rule").length).toBe(6);
		expect(upCards().length).toBe(1);
	});

	it("keeps every card but the one up from a screen reader, and is no live region", async () => {
		await ready();
		pause();
		for (const rule of panel().querySelectorAll(".stonetop-pause-rules-rule")) {
			expect(rule.getAttribute("aria-hidden")).toBe(rule.classList.contains("is-up") ? null : "true");
		}
		expect(panel().hasAttribute("aria-live")).toBe(false);
		expect(panel().hasAttribute("role")).toBe(false);
		expect(panel().querySelector("[tabindex], button, a")).toBeNull();
	});

	it("shows a world that loads paused once it is up, with the moves in the deck", async () => {
		globalThis.game.paused = true;
		showPauseRules();
		expect(panel()).toBeNull();
		await ready();
		expect(panel().querySelectorAll(".stonetop-pause-rules-rule").length).toBe(6);
	});

	it("is one band however often the pause is announced", async () => {
		await ready();
		pause();
		const first = panel();
		pause();
		showPauseRules();
		expect(panel()).toBe(first);
		expect(document.querySelectorAll(`#${PAUSE_RULES_ID}`).length).toBe(1);
	});

	it("takes the band down when the game resumes", async () => {
		await ready();
		pause();
		pause(false);
		expect(panel()).toBeNull();
		// And the wait for the next card with it.
		expect(vi.getTimerCount()).toBe(0);
	});

	it("goes up on the socket's word alone, for a player on whom core's own handler throws before `pauseGame`", async () => {
		await ready();
		// What core leaves behind on a canvas-off player: paused, and no hook fired.
		globalThis.game.paused = true;
		heard("pause", true, {});
		expect(panel()).toBeNull();
		vi.advanceTimersByTime(0);
		expect(panel()).not.toBeNull();
		heard("userActivity", {});
		vi.advanceTimersByTime(0);
		expect(document.querySelectorAll(`#${PAUSE_RULES_ID}`).length).toBe(1);
	});

	it("stays off a stream's page, which has no banner to stand in for", async () => {
		globalThis.game.view = "stream";
		await ready();
		pause();
		expect(panel()).toBeNull();
	});

	it("writes a move's words as elements of its own making, never the pack's markup", async () => {
		await ready();
		pause();
		expect(panel().querySelector("img, script")).toBeNull();
		const clash = [...panel().querySelectorAll(".stonetop-pause-rules-rule")]
			.find(rule => rule.querySelector(".stonetop-pause-rules-title").textContent === "Clash");
		expect(clash.querySelectorAll(".stonetop-pause-rules-words li").length).toBe(2);
		expect(clash.querySelector(".stonetop-pause-rules-words strong em").textContent).toBe("fight in melee");
	});
});

describe("the reader's own switch", () => {
	it("keeps the rules off this screen, and brings them back, as it is thrown", async () => {
		settings.pauseRules = false;
		await ready();
		pause();
		expect(panel()).toBeNull();

		settings.pauseRules = true;
		hooks.clientSettingChanged(`${SYSTEM_ID}.pauseRules`, true);
		expect(panel()).not.toBeNull();

		settings.pauseRules = false;
		hooks.clientSettingChanged(`${SYSTEM_ID}.pauseRules`, false);
		expect(panel()).toBeNull();
	});

	it("gives way to the GM's switch for the whole table, whatever the reader's own says", async () => {
		settings.pauseRules = true;
		settings.pauseRulesDisabled = true;
		await ready();
		pause();
		expect(panel()).toBeNull();

		// The GM puts the rules back: settings.js announces it on every client.
		settings.pauseRulesDisabled = false;
		hooks.stonetopPauseRulesSwitched();
		expect(panel()).not.toBeNull();

		settings.pauseRulesDisabled = true;
		hooks.stonetopPauseRulesSwitched();
		expect(panel()).toBeNull();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("stays off for a reader who hid the rules, when the GM has them on", async () => {
		settings.pauseRules = false;
		settings.pauseRulesDisabled = false;
		await ready();
		pause();
		hooks.stonetopPauseRulesSwitched();
		expect(panel()).toBeNull();
	});

	it("is not moved by another setting changing", async () => {
		settings.pauseRules = false;
		await ready();
		pause();
		settings.pauseRules = true;
		hooks.clientSettingChanged(`${SYSTEM_ID}.reduceMotion`, true);
		expect(panel()).toBeNull();
	});
});

describe("changing the card", () => {
	it("fades the card out when its turn is over, then shows another", async () => {
		await ready();
		pause();
		const first = upTitle();
		vi.advanceTimersByTime(CARD_MS - 1);
		expect(panel().classList.contains("is-fading")).toBe(false);
		vi.advanceTimersByTime(1);
		expect(panel().classList.contains("is-fading")).toBe(true);
		expect(panel().classList.contains("is-quick")).toBe(false);
		expect(upTitle()).toBe(first);
		vi.advanceTimersByTime(FADE_MS);
		expect(panel().classList.contains("is-fading")).toBe(false);
		expect(upCards().length).toBe(1);
		expect(upTitle()).not.toBe(first);
	});

	it("brings the next at a click, quickly, and leaves one already going to go", async () => {
		await ready();
		pause();
		const first = upTitle();
		card().click();
		expect(panel().classList.contains("is-fading")).toBe(true);
		expect(panel().classList.contains("is-quick")).toBe(true);
		card().click();
		vi.advanceTimersByTime(QUICK_FADE_MS);
		const second = upTitle();
		expect(second).not.toBe(first);
		expect(panel().classList.contains("is-fading")).toBe(false);
		// The second click, made mid-fade, did not skip a card.
		vi.advanceTimersByTime(QUICK_FADE_MS);
		expect(upTitle()).toBe(second);
	});

	it("keeps a card up while the pointer rests on it, and lets it go a little after it leaves", async () => {
		await ready();
		pause();
		const first = upTitle();
		card().dispatchEvent(new Event("pointerenter"));
		vi.advanceTimersByTime(5 * CARD_MS);
		expect(upTitle()).toBe(first);
		expect(panel().classList.contains("is-fading")).toBe(false);

		card().dispatchEvent(new Event("pointerleave"));
		vi.advanceTimersByTime(LET_GO_MS - 1);
		expect(panel().classList.contains("is-fading")).toBe(false);
		vi.advanceTimersByTime(1 + FADE_MS);
		expect(upTitle()).not.toBe(first);
	});

	it("simply shows the next card to a reader who asked for less motion", async () => {
		await ready();
		pause();
		const first = upTitle();
		motion(true);
		vi.advanceTimersByTime(CARD_MS);
		expect(panel().classList.contains("is-fading")).toBe(false);
		expect(upTitle()).not.toBe(first);
		const second = upTitle();
		card().click();
		expect(panel().classList.contains("is-fading")).toBe(false);
		expect(upTitle()).not.toBe(second);
	});

	it("shows the same card on two screens paused at the same moment", async () => {
		await ready();
		pause();
		const first = upTitle();
		pause(false);
		pause();
		expect(upTitle()).toBe(first);
	});
});

describe("the GM's switch", () => {
	it("is a world setting, off by default, that announces itself on every client", async () => {
		const { readRepo, stripComments } = await import("../fakes/css.js");
		const { PAUSE_RULES_SWITCH_HOOK } = await import("../../module/settings.js");
		const reg = /register\(SYSTEM_ID, "pauseRulesDisabled", \{([\s\S]*?)\}\);/.exec(stripComments(readRepo("module/settings.js")))?.[1] ?? "";
		expect(reg).toMatch(/scope:\s*"world"/);
		expect(reg).toMatch(/default:\s*false/);
		expect(reg).toContain("Hooks.callAll(PAUSE_RULES_SWITCH_HOOK)");
		// The overlay listens under the very name settings.js calls.
		expect(hooks[PAUSE_RULES_SWITCH_HOOK]).toBeTypeOf("function");
		const en = JSON.parse(readRepo("languages/en.json"));
		expect(en.stonetop.settings.pauseRulesDisabled.name).toBe("Disable Rules on Pause Screen");
		expect(en.stonetop.settings.pauseRulesDisabled.hint).toBeTruthy();
	});
});
