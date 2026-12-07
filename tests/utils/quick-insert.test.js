import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// QUICK INSERT'S KEY IN A PLAIN TEXT FIELD. Quick Insert links only inside Foundry's rich-text
// editor and a few core fields it knows by name; in a field of ours its key opens a search whose
// pick shows a sheet. `wireQuickInsert` hands it a context of our own through its public
// `handleKeybind`, and that context's pick runs the field's DROP callback, so a searched link and
// a dropped link are one link. What this pins: nothing is wired while the module is off, a pick
// reaches the callback as the `{ type, uuid }` a drop carries, and the context is in INSERT mode
// (in any other, Quick Insert never calls `onSubmit`).

const { wireQuickInsert, quickInsertContext, quickInsertKeyLabel } = await import("../../module/utils/quick-insert.js");

const here = path.dirname(fileURLToPath(import.meta.url));

/** A text field: the parts the helper touches. */
function makeField(value = "", from = value.length, to = from) {
	const listeners = {};
	return {
		value, selectionStart: from, selectionEnd: to,
		addEventListener: vi.fn((type, fn) => { listeners[type] = fn; }),
		focus: vi.fn(),
		getBoundingClientRect: () => ({ left: 100, top: 300, width: 400 }),
		press: (ev) => listeners.keydown?.(ev),
	};
}

let api;
const savedModules = game.modules;
const savedKeybindings = game.keybindings;

function setQuickInsert({ active = true, binding = { key: "Space", modifiers: ["Control"] } } = {}) {
	game.modules = { get: id => (id === "quick-insert" ? { active } : undefined) };
	game.keybindings = { get: (ns, action) => (ns === "quick-insert" && action === "toggleOpen" && binding ? [binding] : []) };
}

beforeEach(() => {
	api = { handleKeybind: vi.fn() };
	globalThis.QuickInsert = api;
	setQuickInsert();
});

afterEach(() => {
	delete globalThis.QuickInsert;
	game.modules = savedModules;
	game.keybindings = savedKeybindings;
	delete globalThis.document;
});

describe("wiring a field", () => {
	it("wires nothing while Quick Insert is off", () => {
		setQuickInsert({ active: false });
		const field = makeField();
		expect(wireQuickInsert(field, vi.fn())).toBe(false);
		expect(field.addEventListener).not.toHaveBeenCalled();
	});

	it("wires nothing when the module is on but has no handleKeybind to call", () => {
		globalThis.QuickInsert = {};
		const field = makeField();
		expect(wireQuickInsert(field, vi.fn())).toBe(false);
	});

	it("hands every key press in the field to Quick Insert, with an insert-mode context", () => {
		const field = makeField();
		wireQuickInsert(field, vi.fn());
		const ev = { key: " ", code: "Space", ctrlKey: true };
		field.press(ev);
		expect(api.handleKeybind).toHaveBeenCalledTimes(1);
		const [passed, context] = api.handleKeybind.mock.calls[0];
		expect(passed).toBe(ev);
		expect(context.mode).toBe(1);
		expect(typeof context.onSubmit).toBe("function");
	});

	// Turned off after the window drew: the field's listener stays, and must call nothing.
	it("stays quiet if Quick Insert is turned off after the field was wired", () => {
		const field = makeField();
		wireQuickInsert(field, vi.fn());
		setQuickInsert({ active: false });
		field.press({ key: " ", code: "Space", ctrlKey: true });
		expect(api.handleKeybind).not.toHaveBeenCalled();
	});
});

describe("what a pick does", () => {
	it("reaches the field's callback as the payload a document drop carries", () => {
		const onPick = vi.fn();
		const context = quickInsertContext(makeField(), onPick);
		context.onSubmit({ documentType: "Actor", uuid: "Actor.abc", name: "Kefta", journalLink: "@UUID[Actor.abc]{Kefta}" });
		expect(onPick).toHaveBeenCalledWith({ type: "Actor", uuid: "Actor.abc" });
	});

	// Quick Insert's command modes answer text, not a document. There is nothing to link.
	it("ignores a pick that is not a document", () => {
		const onPick = vi.fn();
		const context = quickInsertContext(makeField(), onPick);
		context.onSubmit("/roll 1d20");
		context.onSubmit({ name: "no uuid" });
		expect(onPick).not.toHaveBeenCalled();
	});

	it("gives the keyboard back to the field when the search closes", () => {
		const field = makeField();
		quickInsertContext(field, vi.fn()).onClose();
		expect(field.focus).toHaveBeenCalled();
	});

	it("passes one-pick and the document kinds through", () => {
		const context = quickInsertContext(makeField(), vi.fn(), { allowMultiple: false, restrictTypes: ["Scene"] });
		expect(context.allowMultiple).toBe(false);
		expect(context.restrictTypes).toEqual(["Scene"]);
		expect(quickInsertContext(makeField(), vi.fn()).restrictTypes).toBeUndefined();
	});
});

describe("what the search opens on", () => {
	it("opens on the selected words, or on nothing", () => {
		expect(quickInsertContext(makeField("We met Kefta there", 7, 12), vi.fn()).startText).toBe("Kefta");
		expect(quickInsertContext(makeField("We met Kefta there", 7, 7), vi.fn()).startText).toBe("");
	});

	it("opens on what the field's own startText says", () => {
		const context = quickInsertContext(makeField("The barrow"), vi.fn(), { startText: f => f.value });
		expect(context.startText).toBe("The barrow");
	});

	it("sits over the field's top edge, as wide as the field", () => {
		globalThis.document = { body: { getBoundingClientRect: () => ({ top: 0, height: 1000 }) } };
		expect(quickInsertContext(makeField(), vi.fn()).spawnCSS).toEqual({ left: 105, bottom: 670, width: 390 });
	});
});

describe("the key the hint names", () => {
	it("is empty while Quick Insert is off, or unbound", () => {
		setQuickInsert({ active: false });
		expect(quickInsertKeyLabel()).toBe("");
		setQuickInsert({ binding: null });
		expect(quickInsertKeyLabel()).toBe("");
	});

	it("reads the binding the reader has, not the default", () => {
		setQuickInsert({ binding: { key: "KeyK", modifiers: ["Control", "Shift"] } });
		expect(quickInsertKeyLabel()).toBe("Ctrl + Shift + K");
		setQuickInsert();
		expect(quickInsertKeyLabel()).toBe("Ctrl + Space");
	});
});

describe("the timeline entry's hints", () => {
	const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/timeline-entry.hbs";

	it("name the key only when there is one to press", async () => {
		const offered = await renderTemplate(TEMPLATE, { quickInsertKey: "Ctrl + Space" });
		expect(offered.match(/Ctrl \+ Space searches for one with Quick Insert\./g)).toHaveLength(2);
		const plain = await renderTemplate(TEMPLATE, { quickInsertKey: "" });
		expect(plain).not.toContain("Quick Insert");
	});
});

// The two things this leans on that Quick Insert does not publish as API: Insert mode's number,
// and the hook's shape. Read off the copy installed beside this system, where there is one.
const installed = path.resolve(here, "../../../../modules/quick-insert/quick-insert.js");
describe.skipIf(!fs.existsSync(installed))("the installed Quick Insert", () => {
	it("still numbers Insert mode 1 and takes a custom context in handleKeybind", () => {
		const source = fs.readFileSync(installed, "utf8");
		expect(source).toMatch(/ContextMode\["Insert"\] = 1\]/);
		expect(source).toMatch(/handleKeybind\(evt, context\)/);
		expect(source).toMatch(/onSubmit\?\.\(val\)/);
	});
});
