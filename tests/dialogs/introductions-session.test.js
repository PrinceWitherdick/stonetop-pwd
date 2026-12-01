import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntroductionsDialog } from "../../module/dialogs/IntroductionsDialog.js";
import { StonetopDialog } from "../../module/utils/stonetop-dialog.js";
import {
	withRecordedAnswer, withAnswerEdited, withoutAnswer, prevActiveIndex, lastActiveIndex,
} from "../../module/dialogs/introductions-flow.js";

// ── A running introductions session, from the GM's side and a player's ─────────────────────────
//
// The races and edge cases of a live session zero: a GM reloading mid-step, Next pressed twice,
// a draft write landing after the answer it carries was recorded, a PC deleted mid-turn, Back
// onto somebody already done, a render that outlives close(), a second GM, and the GM's own
// corrections to a record (un-pass, edit, delete). No Foundry here: the dialog is driven through
// stand-ins for the settings store, the users, and the PC actors' flags.

const SCOPE = "stonetop-pwd";
const WORLD = "w";

// A PC whose flag reads and writes the way Foundry's do for the shapes the dialog writes: a dotted
// setFlag, and an update of dotted flag paths with `-=` (or a ForcedDeletion) for removals.
function makePc(id, { slug = "the-blessed", intro = {}, isOwner = true } = {}) {
	const flags = { [SCOPE]: { intro } };
	const walk = (parts, make) => {
		let node = flags[SCOPE];
		for (const part of parts) node = make ? (node[part] ??= {}) : node?.[part];
		return node;
	};
	return {
		id, name: id.toUpperCase(), type: "character", isOwner,
		system: { playbook: { slug, name: slug } },
		flags,
		testUserPermission: () => false,
		getFlag: (scope, key) => key.split(".").reduce((node, part) => node?.[part], flags[scope]),
		setFlag: vi.fn(async (scope, key, value) => {
			const parts = key.split(".");
			const leaf  = parts.pop();
			walk(parts, true)[leaf] = structuredClone(value);
		}),
		update: vi.fn(async (changes) => {
			for (const [path, value] of Object.entries(changes)) {
				const parts = path.replace(`flags.${SCOPE}.`, "").split(".");
				const leaf  = parts.pop();
				if (leaf.startsWith("-=")) { delete walk(parts, false)?.[leaf.slice(2)]; continue; }
				if (value instanceof foundry.data.operators.ForcedDeletion) { delete walk(parts, false)?.[leaf]; continue; }
				walk(parts, true)[leaf] = structuredClone(value);
			}
		}),
	};
}

let store, pcs, base;

function setUser({ id = "gm", isGM = true } = {}) { game.user = { id, isGM }; }

beforeEach(() => {
	base  = globalThis.game;
	store = { introductionsOrder: { ids: [], adopted: "none" }, introCursor: { active: false }, walkthroughResume: {} };
	pcs   = new Map();
	globalThis.game = {
		...base,
		world:    { id: WORLD },
		user:     { id: "gm", isGM: true },
		users:    {
			activeGM: { id: "gm", name: "Gail", isGM: true, active: true },
			find: () => undefined,
			filter: () => [],
			get: () => null,
		},
		actors:   { get: (id) => pcs.get(id) ?? null, get contents() { return [...pcs.values()]; } },
		settings: {
			get: (_ns, key) => store[key],
			set: vi.fn(async (_ns, key, value) => { store[key] = value; return value; }),
		},
	};
	globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
});

afterEach(() => {
	globalThis.game = base;
	delete globalThis.ui;
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

function addPcs(...list) { for (const pc of list) pcs.set(pc.id, pc); return list; }

// A dialog on a given phase and turn, rendering into nothing.
function dialogAt(phase, list, index = 0) {
	const d = new IntroductionsDialog();
	d._phase   = phase;
	d._pcs     = list;
	d._pcIndex = index;
	d.render   = vi.fn();
	return d;
}

// ── A2: a GM reload follows the live cursor ─────────────────────────────────────────────────────

describe("reopening on the GM's side (A2)", () => {
	it("follows a live cursor over this browser's stale saved spot", async () => {
		addPcs(makePc("a"), makePc("b"), makePc("c"));
		store.introCursor = { active: true, phase: 4, activeActorId: "b", activeUserId: "", pcOrder: ["a", "b", "c"], nonce: 3 };
		store.walkthroughResume = { [WORLD]: { introductions: { open: true, v: 2, phase: 1, pcIndex: 0 } } };
		const d = await IntroductionsDialog._doOpen();
		expect(d._phase).toBe(4);
		expect(d._pcs[d._pcIndex].id).toBe("b");
	});

	it("uses the saved spot when no session is running", async () => {
		addPcs(makePc("a"), makePc("b"));
		store.walkthroughResume = { [WORLD]: { introductions: { open: true, v: 2, phase: 2, pcIndex: 1 } } };
		const d = await IntroductionsDialog._doOpen();
		expect(d._phase).toBe(2);
		expect(d._pcIndex).toBe(1);
	});
});

// ── A3: a recorded answer never comes back as a draft ───────────────────────────────────────────

describe("a draft write after its answer was recorded (A3)", () => {
	it("drops the pending keystroke write when the answer was recorded meanwhile", async () => {
		vi.useFakeTimers();
		const [a] = addPcs(makePc("a", { intro: { drafts: { step4: { q: 0, a: "Olwin", who: null } } } }));
		const d = dialogAt(4, [a]);
		d._canEditActor = () => true;
		d._scheduleLiveDraft("a", "step4", 0, "Olwin taught me", null);
		// The GM's Next records it, from the other client, inside the 300ms.
		await a.update({ [`flags.${SCOPE}.intro.step4.answers`]: [{ q: 0, a: "Olwin" }], [`flags.${SCOPE}.intro.drafts.-=step4`]: null });
		await vi.advanceTimersByTimeAsync(350);
		expect(a.getFlag(SCOPE, "intro.drafts.step4")).toBeUndefined();
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toHaveLength(1);
	});

	it("still writes it when nothing was recorded", async () => {
		vi.useFakeTimers();
		const [a] = addPcs(makePc("a", { intro: { drafts: { step4: { q: 0, a: "Olwin", who: null } } } }));
		const d = dialogAt(4, [a]);
		d._canEditActor = () => true;
		d._scheduleLiveDraft("a", "step4", 0, "Olwin taught me", null);
		await vi.advanceTimersByTimeAsync(350);
		expect(a.getFlag(SCOPE, "intro.drafts.step4.a")).toBe("Olwin taught me");
	});

	it("does not flush a field drawn before the answer was recorded, even over a new draft", async () => {
		const [a] = addPcs(makePc("a", { intro: { drafts: { step4: { q: 0, a: "Olwin", who: null } } } }));
		const d = dialogAt(4, [a]);
		const field = { dataset: { actorId: "a", stepKey: "step4" }, value: "Olwin taught me" };
		d.element = [{ querySelector: (sel) => (sel.includes("stonetop-intros-draft") ? field : null), querySelectorAll: () => [] }];
		d._captureSeen = { key: "a:step4", text: "Olwin", q: 0, who: null, mark: d._commitMark("a", "step4") };
		// Recorded elsewhere, and a fresh draft already begun for the next question.
		await a.update({ [`flags.${SCOPE}.intro.step4.answers`]: [{ q: 0, a: "Olwin" }] });
		await a.setFlag(SCOPE, "intro.drafts.step4", { q: 1, a: "new", who: null });
		await d._flushCaptureFromDom();
		expect(a.getFlag(SCOPE, "intro.drafts.step4")).toMatchObject({ q: 1, a: "new" });
	});

	it("records a second answer to the same question in place of the first, never beside it", async () => {
		const [a] = addPcs(makePc("a", { intro: {
			step4: { answers: [{ q: 0, a: "Olwin" }], passed: false },
			drafts: { step4: { q: 0, a: "Olwin, my teacher", who: null } },
		} }));
		const d = dialogAt(4, [a]);
		await d._recordDraft("a", "step4");
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toEqual([{ q: 0, a: "Olwin, my teacher" }]);
	});
});

describe("the answer list, rewritten whole", () => {
	it("appends a new question's answer and replaces a repeated one", () => {
		expect(withRecordedAnswer([{ q: 0, a: "x" }], { q: 1, a: "y" })).toEqual([{ q: 0, a: "x" }, { q: 1, a: "y" }]);
		expect(withRecordedAnswer([{ q: 0, a: "x" }], { q: 0, a: "x2" })).toEqual([{ q: 0, a: "x2" }]);
		expect(withRecordedAnswer([{ q: null, a: "x" }], { q: null, a: "y" })).toHaveLength(2);
	});

	it("rewords an answer, keeping its question and who it is about", () => {
		expect(withAnswerEdited([{ q: 2, a: "old", who: "b" }], 0, "  new  ")).toEqual([{ q: 2, a: "new", who: "b" }]);
		expect(withAnswerEdited([{ q: 2, a: "old" }], 0, "   ")).toBeNull();
		expect(withAnswerEdited([{ q: 2, a: "old" }], 3, "new")).toBeNull();
	});

	it("deletes one answer", () => {
		expect(withoutAnswer([{ q: 0, a: "x" }, { q: 1, a: "y" }], 0)).toEqual([{ q: 1, a: "y" }]);
		expect(withoutAnswer([{ q: 0, a: "x" }], -1)).toBeNull();
	});
});

// ── A4: one move per press ──────────────────────────────────────────────────────────────────────

describe("Next pressed twice, or crossing a player's Done (A4)", () => {
	function stepDialog() {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(4, list);
		d._isPcDone = () => false;
		let release;
		d._commitComposedDraft = vi.fn(() => new Promise(r => { release = r; }));
		return { d, release: () => release(true) };
	}

	it("moves the turn once for a double click", async () => {
		const { d, release } = stepDialog();
		const first = d._advance();
		const second = d._advance();
		release();
		await Promise.all([first, second]);
		expect(d._commitComposedDraft).toHaveBeenCalledTimes(1);
		expect(d._pcIndex).toBe(1);
	});

	it("does not move it again when the player's Done already handed it on", async () => {
		const { d, release } = stepDialog();
		const pressing = d._advance();
		// The player recorded the same answer; the GM's hook hands the turn to B meanwhile.
		expect(d._autoAdvanceOnRemoteStep(d._pcs[0])).toBe(true);
		expect(d._pcIndex).toBe(1);
		release();
		await pressing;
		expect(d._pcIndex).toBe(1);
	});
});

// ── B7: a PC deleted mid-session ────────────────────────────────────────────────────────────────

describe("a PC deleted mid-session (B7)", () => {
	it("hands a step turn to the next PC still answering", () => {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(4, list, 1);
		d._isPcDone = () => false;
		d._dropFromSession("b");
		expect(d._pcs.map(p => p.id)).toEqual(["a", "c"]);
		expect(d._pcs[d._pcIndex].id).toBe("c");
	});

	it("skips a PC already done when handing it on", () => {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(4, list, 1);
		d._isPcDone = (pc) => pc.id === "c";
		d._dropFromSession("b");
		expect(d._pcs[d._pcIndex].id).toBe("a");
	});

	it("goes on to the next round when the last narrator is deleted", () => {
		const list = addPcs(makePc("a"), makePc("b"));
		const d = dialogAt(1, list, 1);
		d._dropFromSession("b");
		expect(d._phase).toBe(2);
		expect(d._pcIndex).toBe(0);
	});

	it("keeps the turn on the same PC when somebody earlier is deleted", () => {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(1, list, 2);
		d._dropFromSession("a");
		expect(d._pcs[d._pcIndex].id).toBe("c");
	});

	it("shows a follower a wait, not the first PC, when the cursor's PC has gone", () => {
		setUser({ id: "player", isGM: false });
		addPcs(makePc("a", { isOwner: false }), makePc("c", { isOwner: false }));
		store.introCursor = { active: true, phase: 4, activeActorId: "gone", activeUserId: "", pcOrder: ["a", "gone", "c"] };
		const d = new IntroductionsDialog();
		d._syncFromCursor();
		expect(d._waitingOnTurn).toBe(true);
		const data = d.getData();
		expect(data.waiting).toBe(true);
		expect(data.currentPc).toBeNull();
		expect(data.capture).toBeNull();
	});

	it("adds a PC that gains its playbook mid-session to the end of the run", () => {
		const list = addPcs(makePc("a"), makePc("b"));
		const d = dialogAt(1, list, 0);
		const late = makePc("late");
		pcs.set("late", late);
		d._addToSession(late);
		expect(d._pcs.map(p => p.id)).toEqual(["a", "b", "late"]);
	});
});

// ── B11 / B15: Back, and nobody's turn on a finished step ───────────────────────────────────────

describe("Back and a finished step (B11, B15)", () => {
	it("Back steps over PCs who are done with the step", () => {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(4, list, 2);
		d._isPcDone = (pc) => pc.id === "b";
		d._retreat();
		expect(d._pcIndex).toBe(0);
	});

	it("Back off the front of a step lands on the step before's last PC still answering", () => {
		const list = addPcs(makePc("a"), makePc("b"), makePc("c"));
		const d = dialogAt(5, list, 0);
		d._isPcDone = (pc, phase) => phase.stepKey === "step6" ? false : pc.id === "c";
		d._retreat();
		expect(d._phase).toBe(4);
		expect(d._pcs[d._pcIndex].id).toBe("b");
	});

	it("names nobody in the cursor while the PC parked on is done", () => {
		const list = addPcs(makePc("a", { intro: { step4: { answers: [], passed: true } } }));
		const d = dialogAt(4, list, 0);
		d._writeCursor = vi.fn();
		d._syncCursorFromLocal();
		expect(d._writeCursor).toHaveBeenCalledWith(expect.objectContaining({ activeActorId: "", activeUserId: "" }));
	});

	it("names nobody for a PC whose playbook has no questions, and says why if shown", () => {
		const list = addPcs(makePc("odd", { slug: "not-a-playbook" }));
		const d = dialogAt(4, list, 0);
		d._writeCursor = vi.fn();
		d._syncCursorFromLocal();
		expect(d._writeCursor).toHaveBeenCalledWith(expect.objectContaining({ activeActorId: "" }));
		const { capture } = d.getData();
		expect(capture.noQuestions).toBe(true);
		expect(capture.canPass).toBe(false);
		expect(capture.canDone).toBe(false);
	});

	it("walks back and finds the last still-active index", () => {
		const done = (i) => i === 1;
		expect(prevActiveIndex(2, done)).toBe(0);
		expect(prevActiveIndex(0, done)).toBe(-1);
		expect(lastActiveIndex(3, (i) => i === 2)).toBe(1);
		expect(lastActiveIndex(2, () => true)).toBe(-1);
	});
});

// ── B12 / B14 / B18: closing ────────────────────────────────────────────────────────────────────

describe("closing the window (B12, B14, B18)", () => {
	it("a render that outlives close() writes neither the cursor nor the resume record", async () => {
		vi.spyOn(StonetopDialog.prototype, "_render").mockImplementation(async function () {
			this._state = Application.RENDER_STATES.RENDERED;
		});
		const d = dialogAt(1, addPcs(makePc("a")));
		d._syncCursorFromLocal = vi.fn();
		d._saveResume = vi.fn();
		d._flushCaptureFromDom = async () => { d._closing = true; };
		await d._render(false, {});
		expect(d._syncCursorFromLocal).not.toHaveBeenCalled();
		expect(d._saveResume).not.toHaveBeenCalled();
	});

	it("nor does one that core skipped because the window had closed", async () => {
		vi.spyOn(StonetopDialog.prototype, "_render").mockImplementation(async function () {
			this._state = Application.RENDER_STATES.CLOSED;
		});
		const d = dialogAt(1, addPcs(makePc("a")));
		d._syncCursorFromLocal = vi.fn();
		d._saveResume = vi.fn();
		await d._render(false, {});
		expect(d._syncCursorFromLocal).not.toHaveBeenCalled();
	});

	it("an ordinary render still writes both", async () => {
		vi.spyOn(StonetopDialog.prototype, "_render").mockImplementation(async function () {
			this._state = Application.RENDER_STATES.RENDERED;
		});
		const d = dialogAt(1, addPcs(makePc("a")));
		d._syncCursorFromLocal = vi.fn();
		d._saveResume = vi.fn();
		await d._render(false, {});
		expect(d._syncCursorFromLocal).toHaveBeenCalled();
		expect(d._saveResume).toHaveBeenCalled();
	});

	it("keeps a player's last typing when the session ends on them", async () => {
		setUser({ id: "player", isGM: false });
		const [a] = addPcs(makePc("a", { intro: { drafts: { step4: { q: 1, a: "I owe", who: null } } } }));
		const d = dialogAt(4, [a]);
		const field = { dataset: { actorId: "a", stepKey: "step4" }, value: "I owe Olwin" };
		d.element = [{ querySelector: (sel) => (sel.includes("stonetop-intros-draft") ? field : null), querySelectorAll: () => [] }];
		d._captureSeen = { key: "a:step4", text: "I owe", q: 1, who: null, mark: d._commitMark("a", "step4") };
		await d.close();
		expect(a.getFlag(SCOPE, "intro.drafts.step4")).toMatchObject({ q: 1, a: "I owe Olwin" });
	});

	it("cancels a pending live Chronicle sync and compiles it once instead", async () => {
		vi.useFakeTimers();
		const d = dialogAt(1, addPcs(makePc("a")));
		d._syncChronicle = vi.fn(async () => {});
		d._harvestAll = vi.fn(async () => false);
		d._scheduleChronicleSync();
		await d.close();
		expect(d._syncChronicle).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(3000);
		expect(d._syncChronicle).toHaveBeenCalledTimes(1);
	});

	it("does not compile again after Save to Chronicle", async () => {
		vi.useFakeTimers();
		const d = dialogAt(6, addPcs(makePc("a")));
		d._syncChronicle = vi.fn(async () => {});
		d._harvestAll = vi.fn(async () => false);
		d._saveChronicle = vi.fn(async () => true);
		d._scheduleChronicleSync();
		await d._finish(null);
		await vi.advanceTimersByTimeAsync(3000);
		expect(d._saveChronicle).toHaveBeenCalledTimes(1);
		expect(d._syncChronicle).not.toHaveBeenCalled();
	});
});

// ── B10: a second GM ────────────────────────────────────────────────────────────────────────────

describe("a second GM (B10)", () => {
	beforeEach(() => { game.users.activeGM = { id: "other", name: "Olga", isGM: true, active: true }; });

	it("never harvests, saves, or shows the window to players", async () => {
		addPcs(makePc("a", { intro: { narration: { r1: "hello" } } }));
		store.introCursor = { active: true, phase: 1, showNonce: 0 };
		const d = dialogAt(6, [...pcs.values()]);
		d._saveChronicle = vi.fn(async () => true);
		d._writeCursor = vi.fn();
		expect(await d._harvestAll()).toBe(false);
		d._showPlayers();
		await d._finish(null);
		expect(game.settings.set).not.toHaveBeenCalledWith(SCOPE, "introductionsAnswers", expect.anything());
		expect(d._writeCursor).not.toHaveBeenCalled();
		expect(d._saveChronicle).not.toHaveBeenCalled();
	});

	it("is told who is running the table, in place of Back / Next", () => {
		const d = dialogAt(1, addPcs(makePc("a")));
		const data = d.getData();
		expect(data.isDriver).toBe(false);
		expect(data.watchingNote).toBe("Watching: Olga is running the introductions.");
	});
});

// ── B21: the GM's corrections ───────────────────────────────────────────────────────────────────

describe("the GM correcting a record (B21)", () => {
	function withRecord() {
		const [a] = addPcs(makePc("a", { intro: {
			step4: { answers: [{ q: 0, a: "Olwin" }, { q: 2, a: "Maeve", who: "b" }], passed: true },
			drafts: { step4: { q: 1, a: "a draft in progress", who: null } },
		} }));
		return { a, d: dialogAt(4, [a]) };
	}

	it("un-passes a PC", async () => {
		const { a, d } = withRecord();
		await d._unpass("a", "step4");
		expect(a.getFlag(SCOPE, "intro.step4.passed")).toBe(false);
	});

	it("rewords an answer without touching the draft in progress", async () => {
		const { a, d } = withRecord();
		d._startAnswerEdit("a", "step4", 1);
		const field = { value: "Maeve, my sister" };
		d.element = [{ querySelector: (sel) => (sel.includes("recorded-edit-field") ? field : null) }];
		await d._saveAnswerEdit();
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toEqual([{ q: 0, a: "Olwin" }, { q: 2, a: "Maeve, my sister", who: "b" }]);
		expect(a.getFlag(SCOPE, "intro.drafts.step4.a")).toBe("a draft in progress");
		expect(d._editingAnswer).toBeNull();
	});

	it("refuses an edit to an answer that changed while it was open", async () => {
		const { a, d } = withRecord();
		d._startAnswerEdit("a", "step4", 1);
		await d._deleteAnswer("a", "step4", 0, { q: 0, a: "Olwin" });
		d._editingAnswer = { actorId: "a", stepKey: "step4", index: 1, text: "x", original: "Maeve" };
		await d._saveAnswerEdit();
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toEqual([{ q: 2, a: "Maeve", who: "b" }]);
	});

	it("deletes an answer, found again by its content when the list has moved", async () => {
		const { a, d } = withRecord();
		await a.update({ [`flags.${SCOPE}.intro.step4.answers`]: [{ q: 2, a: "Maeve", who: "b" }, { q: 0, a: "Olwin" }] });
		await d._deleteAnswer("a", "step4", 0, { q: 0, a: "Olwin" });
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toEqual([{ q: 2, a: "Maeve", who: "b" }]);
		expect(a.getFlag(SCOPE, "intro.drafts.step4.a")).toBe("a draft in progress");
	});

	it("is the GM running the table's alone", async () => {
		const { a, d } = withRecord();
		game.users.activeGM = { id: "other", name: "Olga" };
		await d._unpass("a", "step4");
		await d._deleteAnswer("a", "step4", 0, { q: 0, a: "Olwin" });
		expect(a.getFlag(SCOPE, "intro.step4.passed")).toBe(true);
		expect(a.getFlag(SCOPE, "intro.step4.answers")).toHaveLength(2);
	});

	it("offers the controls to the GM running the table", () => {
		const { d } = withRecord();
		const { capture } = d.getData();
		expect(capture.canManage).toBe(true);
		expect(capture.recorded.map(r => r.index)).toEqual([0, 1]);
	});
});

// ── B23: two steps' drafts; a reset flag; a new primary ─────────────────────────────────────────

describe("drafts of two steps, a reset, and a new primary GM (B23)", () => {
	it("keeps an unrecorded draft of one step while the other is typed into and recorded", async () => {
		const [a] = addPcs(makePc("a", { intro: { drafts: { step4: { q: 0, a: "never recorded", who: null } } } }));
		const d = dialogAt(5, [a]);
		await d._saveDraft("a", "step6", { q: 1, a: "asking now" });
		expect(a.getFlag(SCOPE, "intro.drafts.step6")).toMatchObject({ a: "asking now" });
		expect(d._stepDraft("a", "step4")).toMatchObject({ q: 0, a: "never recorded" });
		// Recording the ask clears only the ask's draft.
		await d._commitStep(a, "step6", "answers", [{ q: 1, a: "asking now" }]);
		expect(a.getFlag(SCOPE, "intro.drafts.step6")).toBeUndefined();
		expect(d._hasLiveDraft("a", "step4")).toBe(true);
		await d._saveDraft("a", "step4", { a: "never recorded, now finished" });
		expect(a.getFlag(SCOPE, "intro.drafts.step4")).toMatchObject({ q: 0, a: "never recorded, now finished" });
	});

	// A session in progress when the per-step shape shipped: its drafts sit in the old shared
	// buffer and the parked slot, and must neither vanish nor linger once written.
	it("reads drafts in the old live/parked shape and folds each into its own step on the next write", async () => {
		const [a] = addPcs(makePc("a", { intro: {
			live:   { stepKey: "step6", q: 2, a: "asking, old shape", who: null },
			parked: { step4: { stepKey: "step4", q: 0, a: "answer, old shape", who: null } },
		} }));
		const d = dialogAt(5, [a]);
		expect(d._stepDraft("a", "step6")).toMatchObject({ q: 2, a: "asking, old shape" });
		expect(d._stepDraft("a", "step4")).toMatchObject({ q: 0, a: "answer, old shape" });
		expect(d._hasLiveDraft("a", "step4")).toBe(true);
		// The same text still writes: the fold is a change of its own.
		await d._saveDraft("a", "step4", {});
		expect(a.getFlag(SCOPE, "intro.drafts.step4")).toEqual({ q: 0, a: "answer, old shape", who: null });
		expect(a.getFlag(SCOPE, "intro.parked.step4")).toBeUndefined();
		expect(a.getFlag(SCOPE, "intro.live")).toMatchObject({ stepKey: "step6" });
		// Recording the ask clears the old buffer it lived in, and nothing of step 4.
		await d._commitStep(a, "step6", "answers", [{ q: 2, a: "asking, old shape" }]);
		expect(a.getFlag(SCOPE, "intro.live")).toBeUndefined();
		expect(d._hasLiveDraft("a", "step6")).toBe(false);
		expect(d._stepDraft("a", "step4").a).toBe("answer, old shape");
	});

	it("clears what was harvested from a PC whose intro flag was removed", async () => {
		store.introductionsAnswers = { a: { r1: "hi" }, b: { r1: "keep" } };
		const d = dialogAt(1, []);
		await d._clearHarvested({ id: "a" });
		expect(store.introductionsAnswers).toEqual({ b: { r1: "keep" } });
	});

	it("re-reads the answers setting on becoming the primary GM", () => {
		store.introductionsAnswers = { a: { r1: "old" } };
		game.users.activeGM = { id: "other" };
		const d = dialogAt(1, []);
		d._answers();
		expect(d._refreshDraftIfNewPrimary()).toBe(false);
		store.introductionsAnswers = { a: { r1: "newer" } };
		game.users.activeGM = { id: "gm" };
		expect(d._refreshDraftIfNewPrimary()).toBe(true);
		expect(d._answers().a.r1).toBe("newer");
	});
});

// ── B8: a session left running ──────────────────────────────────────────────────────────────────

describe("a session left running (B8)", () => {
	let handlers;
	beforeEach(() => {
		handlers = {};
		IntroductionsDialog._presenceHook = null;
		IntroductionsDialog._heldForGm = false;
		globalThis.Hooks = { ...globalThis.Hooks, on: vi.fn((name, fn) => { handlers[name] = fn; return 7; }) };
	});

	it("holds a player's window until a GM connects", () => {
		setUser({ id: "player", isGM: false });
		game.users.activeGM = null;
		store.introCursor = { active: true, phase: 1, activeActorId: "a", activeUserId: "player" };
		const open = vi.spyOn(IntroductionsDialog, "open").mockResolvedValue(null);
		IntroductionsDialog.openForActiveSession();
		expect(open).not.toHaveBeenCalled();
		handlers.userConnected({ id: "gm", isGM: true }, true);
		expect(open).toHaveBeenCalledTimes(1);
	});

	it("reopens the window for the GM running the table", () => {
		store.introCursor = { active: true, phase: 2 };
		const open = vi.spyOn(IntroductionsDialog, "open").mockResolvedValue(null);
		IntroductionsDialog.resumeRunningSession();
		expect(open).toHaveBeenCalledTimes(1);
	});

	it("baselines a GM's show-nonce too, so its first cursor write is not a force-show", () => {
		store.introCursor = { active: true, phase: 2, showNonce: 5 };
		IntroductionsDialog.openForActiveSession();
		expect(IntroductionsDialog._lastShowNonce).toBe(5);
	});
});

// ── The GM's own question lists (introductions-questions.js) ────────────────────────────────────
// An answer stores its question's index. A question the GM removed is not offered and its answer
// no longer counts toward finishing, but the answer still shows with its question.

describe("a step reading the GM's question lists", () => {
	const removeBlessedQ2 = () => {
		store.introductionsQuestions = { "the-blessed": { step4: [null, null, { removed: true }, null] } };
	};

	it("offers only the live questions, and an answer to a removed one does not count", () => {
		removeBlessedQ2();
		const list = addPcs(makePc("a", { intro: { step4: { answers: [{ q: 2, a: "My teacher" }], passed: false } } }));
		const d = dialogAt(4, list, 0);
		const { questions, capture } = d.getData();
		expect(questions.map(q => q.index)).toEqual([0, 1, 3]);
		expect(capture.total).toBe(3);
		expect(capture.answeredCount).toBe(0);
		expect(capture.recorded[0].question).toContain("Who taught you the secret ways?");
		expect(d._isPcDone(list[0], { stepKey: "step4", getLive: () => [0, 1, 3] })).toBe(false);
	});

	it("keeps offering a removed question while it is the draft's pick", () => {
		removeBlessedQ2();
		const list = addPcs(makePc("a", { intro: { drafts: { step4: { q: 2, a: "half typed" } } } }));
		const { questions } = dialogAt(4, list, 0).getData();
		expect(questions.map(q => q.index)).toEqual([0, 1, 2, 3]);
		expect(questions.find(q => q.index === 2).isSelected).toBe(true);
	});

	it("a removed question that is the draft's pick keeps the turn, so the answer can still be recorded", () => {
		removeBlessedQ2();
		const answers = [0, 1, 3].map(q => ({ q, a: `answer ${q}` }));
		const list = addPcs(makePc("a", { intro: { step4: { answers, passed: false }, drafts: { step4: { q: 2, a: "half typed" } } } }));
		const d = dialogAt(4, list, 0);
		const phase = { stepKey: "step4", getLive: () => [0, 1, 3], getQuestions: () => ["q0", "q1", "q2", "q3"] };
		expect(d._isPcDone(list[0], phase)).toBe(false);
		const { capture } = d.getData();
		expect(capture.noQuestions).toBe(false);
		expect(capture.canPass).toBe(true);
	});

	it("a PC who answered every live question is done; an added question gives them a turn", () => {
		removeBlessedQ2();
		const answers = [0, 1, 3].map(q => ({ q, a: `answer ${q}` }));
		const list = addPcs(makePc("a", { intro: { step4: { answers, passed: false } } }));
		const d = dialogAt(4, list, 0);
		const phase = { stepKey: "step4", getLive: () => [0, 1, 3] };
		expect(d._isPcDone(list[0], phase)).toBe(true);
		store.introductionsQuestions = { "the-blessed": { step4: [null, null, { removed: true }, null, { text: "Who else?" }] } };
		expect(d.getData().capture.total).toBe(4);
		expect(d._isPcDone(list[0], { ...phase, getLive: () => [0, 1, 3, 4] })).toBe(false);
	});

	it("a PC who passed stays passed when a question is added", () => {
		store.introductionsQuestions = { "the-blessed": { step4: [null, null, null, null, { text: "Who else?" }] } };
		const list = addPcs(makePc("a", { intro: { step4: { answers: [], passed: true } } }));
		expect(dialogAt(4, list, 0)._isPcDone(list[0], { stepKey: "step4", getLive: () => [0, 1, 2, 3, 4] })).toBe(true);
	});

	it("every question removed: the PC sits the step out", () => {
		store.introductionsQuestions = { "the-blessed": { step4: [{ removed: true }, { removed: true }, { removed: true }, { removed: true }] } };
		const list = addPcs(makePc("a"));
		const { capture } = dialogAt(4, list, 0).getData();
		expect(capture.noQuestions).toBe(true);
		expect(capture.canPass).toBe(false);
	});

	it("a change to the lists redraws an open window and syncs the Chronicle", () => {
		const d = dialogAt(4, addPcs(makePc("a")), 0);
		d._scheduleChronicleSync = vi.fn();
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		IntroductionsDialog.onQuestionsChanged();
		expect(d.render).toHaveBeenCalledWith(false);
		expect(d._scheduleChronicleSync).toHaveBeenCalledTimes(1);
	});

	it("on the first screen a change to the lists only refreshes pages already there, and publishes nothing", () => {
		vi.useFakeTimers();
		const d = dialogAt(0, addPcs(makePc("a")), 0);
		d._scheduleChronicleSync = vi.fn();
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		const closed = vi.spyOn(IntroductionsDialog, "_scheduleClosedChronicleSync").mockImplementation(() => {});
		IntroductionsDialog.onQuestionsChanged();
		expect(d._scheduleChronicleSync).not.toHaveBeenCalled();
		expect(closed).toHaveBeenCalledTimes(1);
	});

	it("a removal that leaves the PC whose turn it is with nothing hands the turn on", () => {
		const list = addPcs(makePc("a"), makePc("b"));
		const d = dialogAt(4, list, 0);
		d._isPcDone = (pc) => pc.id === "a";
		d._scheduleChronicleSync = vi.fn();
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		IntroductionsDialog.onQuestionsChanged();
		expect(d._pcs[d._pcIndex].id).toBe("b");
	});

	it("with a field focused it skips the redraw but still syncs the cursor", () => {
		const d = dialogAt(4, addPcs(makePc("a")), 0);
		d._scheduleChronicleSync = vi.fn();
		d._syncCursorFromLocal = vi.fn();
		d._refreshQuestionsInPlace = vi.fn(() => true);
		d.element = [{ contains: () => true }];
		vi.stubGlobal("document", { activeElement: { matches: () => true } });
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		IntroductionsDialog.onQuestionsChanged();
		expect(d._refreshQuestionsInPlace).toHaveBeenCalledTimes(1);
		expect(d.render).not.toHaveBeenCalled();
		expect(d._syncCursorFromLocal).toHaveBeenCalledTimes(1);
	});

	it("with a field focused, a turn the edit moved on still redraws, so the field is flushed rather than left on the old PC", () => {
		const list = addPcs(makePc("a"), makePc("b"));
		const d = dialogAt(4, list, 0);
		d._isPcDone = (pc) => pc.id === "a";
		d._scheduleChronicleSync = vi.fn();
		d.element = [{ contains: () => true }];
		vi.stubGlobal("document", { activeElement: { matches: () => true } });
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		IntroductionsDialog.onQuestionsChanged();
		expect(d._pcs[d._pcIndex].id).toBe("b");
		expect(d.render).toHaveBeenCalledWith(false);
	});

	it("a focused button, or a list whose shape changed, redraws", () => {
		const d = dialogAt(4, addPcs(makePc("a")), 0);
		d._scheduleChronicleSync = vi.fn();
		d.element = [{ contains: () => true }];
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(d);
		vi.stubGlobal("document", { activeElement: { matches: () => false } });
		IntroductionsDialog.onQuestionsChanged();
		d._refreshQuestionsInPlace = () => false;
		vi.stubGlobal("document", { activeElement: { matches: () => true } });
		IntroductionsDialog.onQuestionsChanged();
		expect(d.render).toHaveBeenCalledTimes(2);
	});

	it("the in-place refresh swaps the offered questions and the prompt, and leaves a changed shape to a redraw", () => {
		removeBlessedQ2();
		const el = () => ({ dataset: {}, classList: { toggle() {} }, children: [], append(c) { this.children.push(c); } });
		const prompt = {};
		const list = { replaceChildren(...items) { this.items = items; } };
		vi.stubGlobal("document", { createElement: el });
		const d = dialogAt(4, addPcs(makePc("a")), 0);
		d._canEditActor = () => true;
		// The counts beside them have a suite of their own (introductions-counts-in-place.test.js).
		d._refreshCountsInPlace = vi.fn();
		d.element = [{ querySelector: s => (s.endsWith("-instruction") ? prompt : list) }];
		expect(d._refreshQuestionsInPlace()).toBe(true);
		expect(list.items.map(li => li.children[0].dataset.qIndex)).toEqual([0, 1, 3]);
		// The words in one element, as the template prints them (tests/templates/flex-row-html.test.js).
		for (const { children: [face] } of list.items) {
			expect(face.innerHTML).toBeUndefined();
			expect(face.children.map(c => [c.className, !!c.innerHTML])).toEqual([["stonetop-intros-question-text", true]]);
		}
		expect(prompt.innerHTML).toBeTruthy();
		expect(d._refreshCountsInPlace).toHaveBeenCalledTimes(1);
		store.introductionsQuestions = { "the-blessed": { step4: [{ removed: true }, { removed: true }, { removed: true }, { removed: true }] } };
		expect(d._refreshQuestionsInPlace()).toBe(false);
	});

	it("Next is not held by a draft with no pick when every question is gone", async () => {
		store.introductionsQuestions = { "the-blessed": { step4: [{ removed: true }, { removed: true }, { removed: true }, { removed: true }] } };
		const d = dialogAt(4, addPcs(makePc("a", { intro: { drafts: { step4: { q: null, a: "typed" } } } })), 0);
		await d._advanceNow();
		expect(ui.notifications.warn).not.toHaveBeenCalled();
		expect(d._phase).toBe(5);
		expect(pcs.get("a").getFlag(SCOPE, "intro.drafts.step4").a).toBe("typed");
	});

	it("Next still holds a draft with no pick while a question is left", async () => {
		const d = dialogAt(4, addPcs(makePc("a", { intro: { drafts: { step4: { q: null, a: "typed" } } } })), 0);
		await d._advanceNow();
		expect(ui.notifications.warn).toHaveBeenCalled();
		expect(d._phase).toBe(4);
	});

	it("un-picking a removed question that was the last one hands the turn on; typing does not", () => {
		removeBlessedQ2();
		const answers = [0, 1, 3].map(q => ({ q, a: `answer ${q}` }));
		const list = addPcs(makePc("a", { intro: { step4: { answers, passed: false }, drafts: { step4: { q: null, a: "x" } } } }), makePc("b"));
		const d = dialogAt(4, list, 0);
		expect(d._advanceIfUnpicked(list[0], { drafts: { step4: { a: "x" } } })).toBe(false);
		expect(d._pcIndex).toBe(0);
		expect(d._advanceIfUnpicked(list[0], { drafts: { step4: { q: null } } })).toBe(true);
		expect(d._pcIndex).toBe(1);
	});

	it("with the window shut, the GM running the table still compiles the Chronicle; a player does not", () => {
		vi.useFakeTimers();
		vi.spyOn(IntroductionsDialog, "_current").mockReturnValue(null);
		IntroductionsDialog.onQuestionsChanged();
		expect(IntroductionsDialog._closedChronicleTimer).toBeTruthy();
		clearTimeout(IntroductionsDialog._closedChronicleTimer);
		IntroductionsDialog._closedChronicleTimer = null;
		setUser({ id: "player", isGM: false });
		IntroductionsDialog.onQuestionsChanged();
		expect(IntroductionsDialog._closedChronicleTimer).toBeFalsy();
	});
});

describe("the GM's own narration prompts", () => {
	const add = (...added) => { store.introductionsQuestions = { narration: { added } }; };

	it("are rounds between the third and Bonds & ties, forward and back, the book's numbers unmoved", async () => {
		add({ text: "One" }, { text: "Gone", removed: true }, { text: "Three" });
		const d = dialogAt(3, addPcs(makePc("a")), 0);
		const walk = [];
		for (let i = 0; i < 3; i++) { await d._advanceNow(); walk.push(d._phase); }
		expect(walk).toEqual([100, 102, 4]);
		d._retreat(); walk.push(d._phase);
		d._retreat(); walk.push(d._phase);
		d._retreat(); walk.push(d._phase);
		expect(walk.slice(3)).toEqual([102, 100, 3]);
	});

	it("show the prompt and record under the prompt's own key", () => {
		add({ text: "Why <b>stay</b>?" });
		const d = dialogAt(100, addPcs(makePc("a", { intro: { narration: { x0: "Love." } } })), 0);
		const data = d.getData();
		expect(data.instruction).toContain("Why &lt;b&gt;stay&lt;/b&gt;?");
		expect(data.capture).toMatchObject({ key: "x0", answer: "Love." });
		expect(data.steps.map(s => s.index)).toEqual([1, 2, 3, 100, 4, 5, 6]);
		expect(d._mergeActorIntoDraft(pcs.get("a"))).toBe(true);
		expect(d._answers().a.x0).toBe("Love.");
	});

	it("a prompt removed while the table is on it still has a Next and a Back", async () => {
		add({ text: "One" }, { text: "Two" });
		const list = addPcs(makePc("a"));
		const d = dialogAt(100, list, 0);
		add({ text: "One", removed: true }, { text: "Two" });
		expect(d.getData().instruction).toContain("One");
		await d._advanceNow();
		expect(d._phase).toBe(101);
		d._retreat();
		expect(d._phase).toBe(3);
	});

	it("reopened on a prompt removed since, the session goes on to the round after it", () => {
		const reopenAt = (phase, pcIndex = 1) => {
			store.walkthroughResume = { [WORLD]: { introductions: { open: false, v: 2, phase, pcIndex } } };
			const d = new IntroductionsDialog();
			expect(d._restorePosition()).toBe(true);
			return [d._phase, d._pcs[d._pcIndex].id];
		};
		addPcs(makePc("a", { intro: { step4: { answers: [], passed: true } } }), makePc("b"), makePc("c"));
		add({ text: "One" }, { text: "Two" });
		expect(reopenAt(100)).toEqual([100, "b"]);
		add({ text: "One", removed: true }, { text: "Two" });
		expect(reopenAt(100)).toEqual([101, "a"]);
		add({ text: "One", removed: true }, { text: "Two", removed: true });
		// Bonds & ties, on the first PC still answering.
		expect(reopenAt(100)).toEqual([4, "b"]);
		expect(reopenAt(105)).toEqual([4, "b"]);
	});

	it("a saved place on a prompt that does not exist is the pre-check, not a broken window", () => {
		store.introCursor = { active: true, phase: 105, pcOrder: ["a"], nonce: 1 };
		const d = dialogAt(1, addPcs(makePc("a")), 0);
		expect(d._syncFromCursor()).toBe(false);
		expect(d._phase).toBe(0);
	});
});
