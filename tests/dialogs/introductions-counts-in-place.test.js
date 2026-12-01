// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readRepo } from "../fakes/css.js";
import { systemHandlebars } from "../fakes/hbs.js";
import { IntroductionsDialog } from "../../module/dialogs/IntroductionsDialog.js";

// An edit to the question lists while somebody's caret is in the Introductions window changes what
// is on screen in place (_refreshCountsInPlace), since a redraw would rebuild the field mid-word.
// Held here against the real template: after the in-place change the window reads as a fresh draw
// of the same data would, and the field being typed in is the same element.

const template = systemHandlebars().compile(readRepo("templates/dialogs/introductions.hbs"));

const makePc = (id, intro = {}) => ({
	id, name: id.toUpperCase(), type: "character", isOwner: true,
	system: { playbook: { slug: "the-blessed", name: "The Blessed" } },
	testUserPermission: () => false,
	getFlag: (_scope, key) => key.split(".").reduce((node, part) => node?.[part], { intro }),
});

let store, pcs;
beforeEach(() => {
	store = { introductionsOrder: { ids: [], adopted: "none" }, introCursor: { active: false }, walkthroughResume: {} };
	pcs = new Map();
	const users = { activeGM: { id: "gm", isGM: true, active: true }, find: () => undefined, filter: () => [], get: () => null };
	vi.stubGlobal("game", {
		...globalThis.game,
		world: { id: "w" }, user: { id: "gm", isGM: true }, users,
		actors: { get: id => pcs.get(id) ?? null, get contents() { return [...pcs.values()]; } },
		settings: { get: (_ns, key) => store[key], set: async (_ns, key, value) => { store[key] = value; } },
	});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function drawn(d) {
	const host = document.createElement("div");
	host.innerHTML = template(d.getData());
	return host;
}

/** The parts an edit to the lists changes, as a reader sees them. */
function seen(root) {
	const words = sel => [...root.querySelectorAll(sel)].map(el => el.textContent.replace(/\s+/g, " ").trim());
	return {
		questions: words(".stonetop-intros-questions li"),
		count:     words(".stonetop-intros-recorded-list-label"),
		recorded:  words(".stonetop-intros-recorded-q"),
		retired:   words(".stonetop-intros-recorded-retired"),
		tally:     words(".stonetop-intros-ready-tally"),
		lit:       root.querySelectorAll(".stonetop-intros-ready-tally.is-all").length,
		next:      words(".stonetop-intros-next"),
		step:      words(".stonetop-intros-step-label"),
		rail:      [...root.querySelectorAll(".stonetop-guide-toc-item")].map(li => {
			const btn = li.querySelector("button");
			return [btn.dataset.stepIndex, li.classList.contains("is-active"), btn.getAttribute("aria-current"),
				li.querySelector("i").className, li.textContent.trim()];
		}),
	};
}

function windowAt(phase, ...list) {
	for (const pc of list) pcs.set(pc.id, pc);
	const d = new IntroductionsDialog();
	Object.assign(d, { _phase: phase, _pcs: list, _pcIndex: 0, render: vi.fn(), _canEditActor: () => true });
	const root = drawn(d);
	d.element = [root];
	return { d, root };
}

describe("a question edit with the caret in the window", () => {
	const book = (n) => Array.from({ length: n }, () => null);
	const answers = (...qs) => ({ step4: { answers: qs.map(q => ({ q, a: `answer ${q}` })), passed: false } });

	it("brings the counts, the notes, the tally, Next and the rail to what a redraw would say", () => {
		const { d, root } = windowAt(4, makePc("a", answers(0, 2)), makePc("b", { step4: { answers: [], passed: true } }));
		const field = root.querySelector(".stonetop-intros-draft");
		expect(seen(root).count).toEqual(["Recorded so far (2 / 4)"]);

		store.introductionsQuestions = {
			"the-blessed": { step4: [{ text: "Reworded?" }, null, { removed: true }, null, { text: "Added?" }] },
			narration: { added: [{ text: "One more" }] },
		};
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(seen(root)).toEqual(seen(drawn(d)));
		expect(seen(root).count).toEqual(["Recorded so far (1 / 4)"]);
		expect(seen(root).recorded[0]).toBe("Reworded?");
		expect(seen(root).retired).toEqual(["(question since removed, not counted)"]);
		expect(seen(root).rail).toHaveLength(7);
		expect(root.querySelector(".stonetop-intros-draft")).toBe(field);

		// And back: the note goes, and so does the extra round.
		store.introductionsQuestions = {};
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(seen(root)).toEqual(seen(drawn(d)));
		expect(seen(root).retired).toEqual([]);
		expect(seen(root).rail).toHaveLength(6);
	});

	it("unlights Next when an added question gives a PC a turn again", () => {
		const { d, root } = windowAt(4, makePc("a", answers(0, 1, 2, 3)));
		expect(seen(root).next).toEqual(["Everyone's done, continue"]);
		store.introductionsQuestions = { "the-blessed": { step4: [...book(4), { text: "One more?" }] } };
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(seen(root)).toEqual(seen(drawn(d)));
		expect([seen(root).next, seen(root).lit]).toEqual([["Next"], 0]);
	});

	it("leaves the recorded lines alone while an answer recorded meanwhile is still undrawn", () => {
		const pc = makePc("a", answers(0));
		const { d, root } = windowAt(4, pc);
		const before = seen(root).recorded;
		pcs.set("a", Object.assign(pc, makePc("a", answers(1, 0))));
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(seen(root).recorded).toEqual(before);
	});

	it("a narration round's rail gains the prompt added while its answer is being typed", () => {
		const { d, root } = windowAt(1, makePc("a"));
		store.introductionsQuestions = { narration: { added: [{ text: "One more" }] } };
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(seen(root).rail).toEqual(seen(drawn(d)).rail);
		expect(seen(root).rail.map(([index]) => index)).toContain("100");
	});
});
