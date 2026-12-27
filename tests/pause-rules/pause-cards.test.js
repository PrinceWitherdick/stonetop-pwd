// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import { readRepo, repoPath } from "../fakes/css.js";
import { ITEMS_PACK } from "../../module/system-id.js";
import { resetPackIndexFields } from "../../module/utils/pack-index.js";
import {
	PAUSE_CARDS, loadMoveCards, pauseCards, cardBody, OPTIONS_CLASS, _resetMoveCards,
} from "../../module/pause-rules/pause-cards.js";

// The rule cards of the pause screen (module/pause-rules/pause-cards.js). A move card prints a
// move out of the items pack BY NAME, so a move renamed in packs/src would drop its card with
// nothing logged: the first block holds every name to a real move. The last block holds the
// words to an allow-list, since a GM can unlock the pack and write anything into a description.

const EN = JSON.parse(readRepo("languages/en.json"));
const at = key => key.split(".").reduce((node, part) => node?.[part], EN);

/** Every move the items pack is built from, as its index rows would read. */
function shippedMoves() {
	const rows = [];
	const walk = rel => {
		for (const entry of fs.readdirSync(repoPath(rel), { withFileTypes: true })) {
			if (entry.isDirectory()) walk(`${rel}/${entry.name}`);
			else if (entry.name.endsWith(".json")) {
				const doc = JSON.parse(readRepo(`${rel}/${entry.name}`));
				if (doc.type === "move") rows.push({ _id: doc._id, name: doc.name, system: doc.system });
			}
		}
	};
	walk("packs/src/stonetop-items");
	return rows;
}

const MOVES = shippedMoves();

function standUpPack(rows = MOVES) {
	const pack = { index: rows, indexFields: new Set(), getIndex: async () => rows };
	globalThis.game.packs = { get: id => (id === ITEMS_PACK ? pack : null) };
}

beforeEach(() => {
	resetPackIndexFields();
	_resetMoveCards();
});

afterEach(() => {
	delete globalThis.game.packs;
});

describe("the cards", () => {
	it("have ids of their own", () => {
		const ids = PAUSE_CARDS.map(card => card.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids.length).toBeGreaterThanOrEqual(16);
	});

	it("each name exactly one shipped move, with words", () => {
		const moveCards = PAUSE_CARDS.filter(card => card.move);
		expect(moveCards.length).toBe(13);
		for (const card of moveCards) {
			const found = MOVES.filter(row => row.name === card.move && row.system?.moveType === card.moveType);
			expect(found.length, card.move).toBe(1);
			expect(found[0].system.description?.trim(), card.move).toBeTruthy();
		}
	});

	it("in our own words each have a title and text in the language file", () => {
		const own = PAUSE_CARDS.filter(card => !card.move);
		expect(own.map(card => card.id)).toEqual(["rolls", "debilities", "harm"]);
		for (const card of own) {
			expect(typeof at(card.titleKey), card.titleKey).toBe("string");
			expect(typeof at(card.textKey), card.textKey).toBe("string");
		}
		expect(typeof at("stonetop.pauseRules.next")).toBe("string");
		expect(typeof at("stonetop.pause.caption")).toBe("string");
	});

	it("say a miss marks XP only unless the move says otherwise (Death's Door gives none)", () => {
		expect(at("stonetop.pauseRules.cards.rolls.text")).toContain("unless the move says otherwise");
	});
});

describe("pauseCards", () => {
	it("is only the cards in our own words until the moves are read", () => {
		expect(pauseCards().map(card => card.id)).toEqual(["rolls", "debilities", "harm"]);
	});

	it("is every card once the pack has been read, titled by the move's own name", async () => {
		standUpPack();
		await loadMoveCards();
		const cards = pauseCards();
		expect(cards.map(card => card.id)).toEqual(PAUSE_CARDS.map(card => card.id));
		const letFly = cards.find(card => card.id === "letFly");
		expect(letFly.title).toBe("Let Fly");
		expect(letFly.html).toContain("ranged weapon");
	});

	it("leaves out a move the pack does not hold, and one of the same name that is not a basic move", async () => {
		standUpPack([
			{ name: "Clash", system: { moveType: "basic", description: "<p>Fight.</p>" } },
			{ name: "Aid", system: { moveType: "follower", description: "<p>Not this one.</p>" } },
			{ name: "Defend", system: { moveType: "basic", description: "   " } },
		]);
		await loadMoveCards();
		expect(pauseCards().map(card => card.id)).toEqual(["rolls", "clash", "debilities", "harm"]);
	});

	it("never throws on a pack that cannot be read", async () => {
		globalThis.game.packs = { get: () => ({ index: [], indexFields: new Set(), getIndex: async () => { throw new Error("refused"); } }) };
		await expect(loadMoveCards()).resolves.toBeUndefined();
		expect(pauseCards().map(card => card.id)).toEqual(["rolls", "debilities", "harm"]);
	});

	it("leaves out a card whose words the language file lacks", () => {
		const real = globalThis.game.i18n.localize;
		globalThis.game.i18n.localize = key => (key.includes("harm") ? key : real(key));
		try {
			expect(pauseCards().map(card => card.id)).toEqual(["rolls", "debilities"]);
		} finally {
			globalThis.game.i18n.localize = real;
		}
	});
});

describe("cardBody", () => {
	const html = nodes => {
		const holder = document.createElement("div");
		holder.append(...nodes);
		return holder.innerHTML;
	};

	it("keeps paragraphs, lists, bold and italic", () => {
		expect(html(cardBody("<p>When you <strong><em>help</em></strong>, pick 1:</p><ul><li>One</li><li>Two</li></ul>")))
			.toBe("<p>When you <strong><em>help</em></strong>, pick 1:</p><ul><li>One</li><li>Two</li></ul>");
	});

	it("carries no attribute over, and writes b and i as strong and em", () => {
		expect(html(cardBody('<p class="x" style="color:red" onclick="alert(1)"><b>A</b> <i>B</i></p>')))
			.toBe("<p><strong>A</strong> <em>B</em></p>");
	});

	it("unwraps anything else to its words, and drops what is not words at all", () => {
		const out = html(cardBody('<p>See <a href="https://example.com" onclick="x()">the <span>book</span></a>.</p><script>alert(1)</script><style>p{}</style><img onerror="alert(1)"><iframe></iframe>'));
		expect(out).toBe("<p>See the book.</p>");
	});

	it("gathers words outside any paragraph into paragraphs of their own", () => {
		expect(html(cardBody("A debility is a condition. <em>Three</em> of them."))).toBe("<p>A debility is a condition. <em>Three</em> of them.</p>");
		expect(html(cardBody("Before<ul><li>One</li></ul>After"))).toBe("<p>Before</p><ul><li>One</li></ul><p>After</p>");
	});

	it("gathers a run of continuation lines into one list, their words untouched", () => {
		const out = html(cardBody("<p>If not, roll...</p><p>... +STR to power through</p><p>\u2026 +DEX to <em>finesse</em></p><p>On a 10+, you do it.</p>"));
		expect(out).toBe(`<p>If not, roll...</p><ul class="${OPTIONS_CLASS}"><li>... +STR to power through</li><li>\u2026 +DEX to <em>finesse</em></li></ul><p>On a 10+, you do it.</p>`);
	});

	it("leaves a lone continuation line the paragraph it was", () => {
		expect(html(cardBody("<p>Roll...</p><p>... +STR</p><p>Done.</p>"))).toBe("<p>Roll...</p><p>... +STR</p><p>Done.</p>");
	});

	it("is nothing for no words", () => {
		expect(cardBody("")).toEqual([]);
		expect(cardBody(null)).toEqual([]);
		expect(cardBody("  \n ")).toEqual([]);
	});

	it("turns every shipped card into elements of the allow-list alone", async () => {
		standUpPack();
		await loadMoveCards();
		const allowed = new Set(["P", "UL", "OL", "LI", "STRONG", "EM", "BR"]);
		for (const card of pauseCards()) {
			const holder = document.createElement("div");
			holder.append(...cardBody(card.html));
			expect(holder.textContent.trim().length, card.id).toBeGreaterThan(40);
			for (const el of holder.querySelectorAll("*")) {
				expect(allowed.has(el.tagName), `${card.id}: ${el.tagName}`).toBe(true);
				// The one class is the gathered list's own.
				const attrs = [...el.attributes].map(a => `${a.name}=${a.value}`);
				expect(attrs, card.id).toEqual(el.classList.contains(OPTIONS_CLASS) ? [`class=${OPTIONS_CLASS}`] : []);
			}
		}
		const defy = document.createElement("div");
		defy.append(...cardBody(pauseCards().find(card => card.id === "defyDanger").html));
		expect(defy.querySelectorAll(`ul.${OPTIONS_CLASS} > li`).length).toBe(6);
	});
});
