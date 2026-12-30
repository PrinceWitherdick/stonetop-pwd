// @vitest-environment happy-dom
//
// Writing that saves itself (module/utils/writing.js): rich text as it is written, plain boxes as
// they are typed in, and a redraw that waits on whoever is writing.
//
// The sheet here is AppV1's shape as far as the mixin deals with it: a frame that outlasts each
// redraw, a form inside it that every redraw replaces, and a `_render` that asks
// `_holdRenderForWriting` first, as the real sheets do. The editor is core's `<prose-mirror>` as
// far as a sheet deals with it: told it is not open, it asks whether it may save, says it changed
// if it differs from how it opened, and says it closed.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	AUTOSAVE_LONGEST, AUTOSAVE_REST, LEFT_DELAY, SENT_WAIT, WRITING_OPTION,
	RestTimer, canWriteTogether, noteDraft, onlyWriting, putBackDraft, registerWritingHooks,
	saveAsTyped, withWriting, withoutPictures,
} from "../../module/utils/writing.js";
import { statBlockWritingTarget } from "../../module/utils/stat-block-edit.js";
import { mergeRuns, proseEntry } from "../../module/utils/ledger-core.js";
import { readRepo } from "../fakes/css.js";

const flatten = (object, path = "") => Object.entries(object).reduce((flat, [key, value]) => {
	const at = path ? `${path}.${key}` : key;
	return value && typeof value === "object" && !Array.isArray(value) ? { ...flat, ...flatten(value, at) } : { ...flat, [at]: value };
}, {});
const getProperty = (object, path) => path.split(".").reduce((node, key) => node?.[key], object);

/** What core hands a sheet's render after an update. */
const updated = (renderData) => ({ renderContext: "updateActor", renderData: { _id: "a", _stats: { modifiedTime: 1 }, ...renderData } });
const NOTES = updated({ system: { notes: "<p>Hi</p>" } });
const HURT = updated({ system: { hp: 3 } });

const FORM = `
	<prose-mirror name="system.notes"></prose-mirror>
	<textarea class="box" data-slug="one">first</textarea>
	<textarea class="box" data-slug="two">second</textarea>
	<input name="system.hp" value="5">`;

let sheet;

/** The editor the sheet now draws, opened as its pencil opens it. */
function openEditor({ collaborate = false } = {}) {
	const editor = sheet.frame.querySelector("prose-mirror");
	const opened = editor.value ?? "";
	if (collaborate) editor.setAttribute("collaborate", "");
	editor.classList.add("active");
	editor.value = opened;
	Object.defineProperty(editor, "open", {
		configurable: true,
		set(open) {
			if (open || !editor.classList.contains("active")) return;
			if (!editor.dispatchEvent(new Event("save", { bubbles: true, cancelable: true }))) return;
			editor.classList.remove("active");
			if (editor.value !== opened) editor.dispatchEvent(new Event("change", { bubbles: true }));
			editor.dispatchEvent(new Event("close", { bubbles: true }));
		},
	});
	editor.dispatchEvent(new Event("open"));
	return editor;
}

/** The plugin the sheet gives an editor as it opens, with the editor's own view of its text. */
function plugin(editor, state = { doc: { eq: () => false } }) {
	const event = new Event("plugins", { bubbles: true });
	event.plugins = {};
	editor.dispatchEvent(event);
	const { spec } = event.plugins.stonetopAutosave;
	const view = { dom: editor, state };
	return { spec, view, watching: spec.view(view) };
}

/** Write in the editor, as its plugin hears it. */
function write(editor, text, { theirs = false, held = plugin(editor) } = {}) {
	editor.value = text;
	held.spec.appendTransaction([{ docChanged: true, getMeta: () => (theirs ? 1 : undefined) }]);
	held.watching.update(held.view, { doc: {} });
	return held;
}

/** Type in a box of plain text. */
function type(box, text) {
	box.focus();
	box.value = text;
	box.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(async () => {
	vi.useFakeTimers();
	document.body.innerHTML = "";
	globalThis.foundry = { utils: { flattenObject: flatten, getProperty } };
	globalThis.ProseMirror = {
		Plugin: class { constructor(spec) { this.spec = spec; } },
		dom: { serializeString: (content) => `<p>${content}</p>` },
		collab: { sendableSteps: (state) => (state.unsent ? {} : null) },
	};
	globalThis.game = { user: { id: "me", can: () => false }, i18n: { localize: (key) => key } };
	globalThis.ui = { notifications: { error: vi.fn(), warn: vi.fn() } };

	class Base {
		isEditable = true;
		drawn = [];
		closed = 0;
		tabsChanged = 0;
		frame = document.body.appendChild(document.createElement("div"));
		element = [this.frame];
		document = {
			id: "a", uuid: "Actor.a", documentName: "Actor",
			system: { notes: "", hp: 5 },
			_stats: { lastModifiedBy: "me" },
			update: vi.fn(async () => {}),
		};

		render(force, options) {
			return this._render(force, options);
		}

		async _render(force, options) {
			this.drawn.push(options ?? {});
			this.frame.innerHTML = `<form>${FORM}</form>`;
		}

		_getSubmitData() {
			return { "system.hp": 5, "system.gold": 2, ...(this.formHasNotes ? { "system.notes": "<p>as drawn</p>" } : {}) };
		}

		_onChangeTab() {
			this.tabsChanged += 1;
		}

		async close() {
			this.closed += 1;
		}
	}

	class Sheet extends withWriting(Base) {
		async _render(force, options) {
			if (this._holdRenderForWriting(force, options)) return;
			await super._render(force, options);
		}
	}

	sheet = new Sheet();
	await sheet.render(true);
	sheet.drawn.length = 0;
});

afterEach(() => {
	vi.useRealTimers();
	for (const name of ["foundry", "ProseMirror", "game", "ui", "Hooks"]) delete globalThis[name];
});

describe("the rest timer", () => {
	it("saves once the pen rests, and before long if it never does", () => {
		const save = vi.fn();
		const timer = new RestTimer(save);
		timer.wrote();
		vi.advanceTimersByTime(AUTOSAVE_REST - 1);
		expect(save).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(save).toHaveBeenCalledTimes(1);

		// A pen that never rests for AUTOSAVE_REST is still saved by AUTOSAVE_LONGEST.
		for (let at = 0; at < AUTOSAVE_LONGEST; at += 1000) {
			timer.wrote();
			vi.advanceTimersByTime(1000);
		}
		expect(save).toHaveBeenCalledTimes(2);
	});

	it("leaves someone else's words to them, unless they never save them", () => {
		const save = vi.fn();
		const timer = new RestTimer(save);
		timer.wrote(true);
		vi.advanceTimersByTime(AUTOSAVE_REST);
		expect(save).not.toHaveBeenCalled();
		vi.advanceTimersByTime(AUTOSAVE_LONGEST);
		expect(save).toHaveBeenCalledTimes(1);
	});
});

describe("a render that comes of the writing's own saving", () => {
	it("is one whose change is only to the fields being written", () => {
		expect(onlyWriting(NOTES, ["system.notes"], flatten)).toBe(true);
		expect(onlyWriting(HURT, ["system.notes"], flatten)).toBe(false);
		expect(onlyWriting(updated({ system: { notes: "x", hp: 3 } }), ["system.notes"], flatten)).toBe(false);
		// A redraw asked for by hand says nothing of what changed.
		expect(onlyWriting({}, ["system.notes"], flatten)).toBe(false);
		expect(onlyWriting(updated({}), ["system.notes"], flatten)).toBe(false);
	});
});

describe("rich text on a sheet", () => {
	it("is saved once the pen rests: that field alone, marked as writing", async () => {
		const editor = openEditor();
		write(editor, "<p>Hi</p>");
		expect(sheet.document.update).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(AUTOSAVE_REST);
		expect(sheet.document.update).toHaveBeenCalledExactlyOnceWith({ "system.notes": "<p>Hi</p>" }, { [WRITING_OPTION]: true });
		// Nothing new was written, so nothing more is saved.
		await vi.advanceTimersByTimeAsync(AUTOSAVE_LONGEST);
		expect(sheet.document.update).toHaveBeenCalledTimes(1);
	});

	it("is not drawn over by its own saving, and the redraw is made once it shuts", async () => {
		const editor = openEditor();
		write(editor, "<p>Hi</p>");
		await vi.advanceTimersByTimeAsync(AUTOSAVE_REST);
		// The writer has clicked elsewhere on the sheet; their own save still does not shut the editor.
		sheet.frame.querySelector("input").focus();
		await sheet.render(false, NOTES);
		expect(sheet.drawn).toEqual([]);
		expect(editor.isConnected).toBe(true);

		editor.open = false;
		expect(sheet.drawn).toEqual([NOTES]);
	});

	it("is saved and shut by someone else's change once the writer has gone elsewhere", async () => {
		const editor = openEditor();
		write(editor, "<p>Hi</p>");
		sheet.frame.querySelector("input").focus();
		await sheet.render(false, HURT);
		expect(sheet.document.update).toHaveBeenCalledWith({ "system.notes": "<p>Hi</p>" }, { [WRITING_OPTION]: true });
		expect(sheet.drawn).toEqual([HURT]);
	});

	it("keeps a redraw waiting while the writer is in it, and makes it once they leave", async () => {
		const editor = openEditor();
		editor.tabIndex = 0;
		editor.focus();
		write(editor, "<p>Hi</p>");
		await sheet.render(false, HURT);
		expect(sheet.drawn).toEqual([]);

		sheet.frame.querySelector("input").focus();
		await vi.advanceTimersByTimeAsync(LEFT_DELAY);
		expect(sheet.document.update).toHaveBeenCalledWith({ "system.notes": "<p>Hi</p>" }, { [WRITING_OPTION]: true });
		expect(sheet.drawn).toEqual([{}]);
	});

	it("sends only the field just changed while a redraw waits", async () => {
		const editor = openEditor();
		editor.tabIndex = 0;
		editor.focus();
		expect(sheet._getSubmitData()).toEqual({ "system.hp": 5, "system.gold": 2 });
		await sheet.render(false, HURT);
		// The form still shows HP 5; a tick elsewhere must not write that back.
		const hp = sheet.frame.querySelector("input");
		hp.dispatchEvent(new Event("change", { bubbles: true }));
		expect(sheet._getSubmitData()).toEqual({ "system.hp": 5 });
		await vi.advanceTimersByTimeAsync(0);
		// With no field named, as when the sheet closes, nothing of the stale form is sent.
		expect(sheet._getSubmitData()).toEqual({});
	});

	it("is left out of a whole-form submit while it is open", () => {
		// A named editor is a field of the form, as core's submit reads it.
		sheet.formHasNotes = true;
		expect(Object.keys(sheet._getSubmitData())).toContain("system.notes");
		openEditor();
		expect(sheet._getSubmitData()).toEqual({ "system.hp": 5, "system.gold": 2 });
	});

	it("is saved when its tab is left and when the sheet closes", async () => {
		let editor = openEditor();
		write(editor, "<p>One</p>");
		sheet._onChangeTab({}, {}, "moves");
		expect(sheet.tabsChanged).toBe(1);
		expect(editor.classList.contains("active")).toBe(false);
		expect(sheet.document.update).toHaveBeenLastCalledWith({ "system.notes": "<p>One</p>" }, { [WRITING_OPTION]: true });

		await sheet.render(true);
		editor = openEditor();
		write(editor, "<p>Two</p>");
		await sheet.close();
		expect(sheet.closed).toBe(1);
		expect(sheet.document.update).toHaveBeenLastCalledWith({ "system.notes": "<p>Two</p>" }, { [WRITING_OPTION]: true });
	});

	it("says so when a save fails, and tries the same words again", async () => {
		sheet.document.update.mockRejectedValueOnce(new Error("no"));
		vi.spyOn(console, "error").mockImplementation(() => {});
		const editor = openEditor();
		const held = write(editor, "<p>Hi</p>");
		await vi.advanceTimersByTimeAsync(AUTOSAVE_REST);
		expect(ui.notifications.error).toHaveBeenCalledWith("stonetop.sheet.writingNotSaved");
		write(editor, "<p>Hi</p>", { held });
		await vi.advanceTimersByTimeAsync(AUTOSAVE_REST);
		expect(sheet.document.update).toHaveBeenCalledTimes(2);
	});

	it("leaves an editor the sheet names no field for to the sheet", async () => {
		sheet._writingTarget = () => null;
		const editor = openEditor();
		write(editor, "<p>Hi</p>");
		await vi.advanceTimersByTimeAsync(AUTOSAVE_LONGEST);
		expect(sheet.document.update).not.toHaveBeenCalled();
		await sheet.render(false, HURT);
		expect(sheet.drawn).toEqual([HURT]);
	});
});

describe("a note written together", () => {
	it("is not saved again by one who only received the words", async () => {
		const editor = openEditor({ collaborate: true });
		sheet.document.system.notes = "<p>Theirs</p>";
		write(editor, "<p>Theirs</p>", { theirs: true });
		await vi.advanceTimersByTimeAsync(AUTOSAVE_LONGEST);
		expect(sheet.document.update).not.toHaveBeenCalled();
	});

	it("is saved from here before long, should whoever wrote the words never save them", async () => {
		const editor = openEditor({ collaborate: true });
		write(editor, "<p>Theirs</p>", { theirs: true });
		await vi.advanceTimersByTimeAsync(AUTOSAVE_REST);
		expect(sheet.document.update).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(AUTOSAVE_LONGEST);
		expect(sheet.document.update).toHaveBeenCalledTimes(1);
	});

	it("is never shut by anyone's change while its tab is open", async () => {
		const editor = openEditor({ collaborate: true });
		sheet.document._stats.lastModifiedBy = "them";
		sheet.frame.querySelector("input").focus();
		await sheet.render(false, NOTES);
		expect(sheet.drawn).toEqual([]);
		expect(editor.classList.contains("active")).toBe(true);
	});

	it("waits to shut until the others have its writer's last words", async () => {
		const editor = openEditor({ collaborate: true });
		const state = { unsent: true, doc: { eq: () => false } };
		write(editor, "<p>Last</p>", { held: plugin(editor, state) });
		const closing = sheet.close();
		await vi.advanceTimersByTimeAsync(100);
		expect(editor.classList.contains("active")).toBe(true);
		expect(sheet.closed).toBe(0);

		state.unsent = false;
		await vi.advanceTimersByTimeAsync(100);
		await closing;
		expect(editor.classList.contains("active")).toBe(false);
		expect(sheet.closed).toBe(1);
		expect(sheet.document.update).toHaveBeenLastCalledWith({ "system.notes": "<p>Last</p>" }, { [WRITING_OPTION]: true });
	});

	it("shuts before long all the same if they never have them", async () => {
		const editor = openEditor({ collaborate: true });
		write(editor, "<p>Last</p>", { held: plugin(editor, { unsent: true, doc: { eq: () => false } }) });
		const closing = sheet.close();
		await vi.advanceTimersByTimeAsync(SENT_WAIT + 100);
		await closing;
		expect(sheet.closed).toBe(1);
	});

	it("learns what someone else saved, and leaves a writer's picture out of the paste", () => {
		const hooks = {};
		globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
		registerWritingHooks();

		const heard = vi.fn();
		const actor = { apps: { 1: { _onNoteSaved: heard } } };
		hooks.updateActor(actor, { system: { notes: "x" } }, { [WRITING_OPTION]: true }, "me");
		hooks.updateActor(actor, { system: { notes: "x" } }, {}, "them");
		expect(heard).not.toHaveBeenCalled();
		hooks.updateActor(actor, { system: { notes: "x" } }, { [WRITING_OPTION]: true }, "them");
		expect(heard.mock.calls[0][0]("system.notes")).toBe("x");

		// Only a note written together, and only for someone who may not upload.
		const plugins = {};
		hooks.createProseMirrorEditor("Actor.a", plugins);
		expect(plugins.images).toBeUndefined();
		hooks.createProseMirrorEditor("Actor.a#system.notes", plugins);
		expect(plugins.images.spec.props.transformPastedHTML).toBe(withoutPictures);
		expect(withoutPictures('<p>Hi</p><img src="data:image/png;base64,AAAA"><img src="a.png">')).toBe('<p>Hi</p><img src="a.png">');
		expect(ui.notifications.warn).toHaveBeenCalledWith("stonetop.sheet.notesPictureLeftOut");
	});

	it("cannot be a Token's own Actor's, nor one in a compendium", () => {
		expect(canWriteTogether({ id: "a" })).toBe(true);
		expect(canWriteTogether({ id: "a", isToken: true })).toBe(false);
		expect(canWriteTogether({ id: "a", pack: "world.people" })).toBe(false);
		expect(canWriteTogether({})).toBe(false);
	});
});

describe("a box of plain text", () => {
	it("tells its window what is typed once the typing rests, and as the window closes", async () => {
		const box = sheet.frame.querySelector("textarea");
		const heard = vi.fn();
		sheet.frame.addEventListener("change", heard);
		type(box, "first and more");
		vi.advanceTimersByTime(AUTOSAVE_REST);
		expect(heard).toHaveBeenCalledTimes(1);
		// Nothing new: nothing more is said.
		vi.advanceTimersByTime(AUTOSAVE_LONGEST);
		expect(heard).toHaveBeenCalledTimes(1);

		type(box, "first and more still");
		await sheet.close();
		expect(heard).toHaveBeenCalledTimes(2);
	});

	it("says nothing of a box that opted out, or one typed back to what it held", () => {
		const root = document.body.appendChild(document.createElement("div"));
		root.innerHTML = '<textarea data-save-on-leave>a</textarea><textarea class="plain">b</textarea>';
		const typed = saveAsTyped(root);
		const heard = vi.fn();
		root.addEventListener("change", heard);
		const [out, plain] = root.querySelectorAll("textarea");
		out.value = "typed";
		out.dispatchEvent(new Event("input", { bubbles: true }));
		plain.focus();
		plain.value = "b";
		plain.dispatchEvent(new Event("input", { bubbles: true }));
		vi.advanceTimersByTime(AUTOSAVE_LONGEST);
		typed.finish();
		expect(heard).not.toHaveBeenCalled();
	});

	it("is not drawn over by this user's own doing while it is typed in, and is once it is left", async () => {
		const box = sheet.frame.querySelector("textarea");
		type(box, "first and more");
		await sheet.render(false, updated({ flags: { x: "first and more" } }));
		// A handler's own redraw by hand, after its write.
		await sheet.render(false);
		expect(sheet.drawn).toEqual([]);
		expect(box.isConnected).toBe(true);

		sheet.frame.querySelector("input").focus();
		await vi.advanceTimersByTimeAsync(LEFT_DELAY);
		expect(sheet.drawn).toEqual([{}]);
	});

	it("is drawn again at once for someone else's change, with what was typed and the cursor put back", async () => {
		const box = sheet.frame.querySelectorAll("textarea")[1];
		type(box, "second, half typed");
		box.setSelectionRange(3, 3);
		sheet.document._stats.lastModifiedBy = "them";
		await sheet.render(false, HURT);
		expect(sheet.drawn).toEqual([HURT]);

		const drawn = sheet.frame.querySelectorAll("textarea")[1];
		expect(drawn).not.toBe(box);
		expect(drawn.value).toBe("second, half typed");
		expect(document.activeElement).toBe(drawn);
		expect(drawn.selectionStart).toBe(3);
		// And it is still saved once the typing rests.
		const heard = vi.fn();
		sheet.frame.addEventListener("change", heard);
		vi.advanceTimersByTime(AUTOSAVE_REST);
		expect(heard).toHaveBeenCalledTimes(1);
	});

	it("is found again by what tells it from the boxes beside it", () => {
		const [, second] = sheet.frame.querySelectorAll("textarea");
		second.focus();
		const draft = noteDraft(sheet.frame);
		expect(draft.index).toBe(0);
		// Nobody typed in it: the redrawn box keeps the new text.
		expect(draft.value).toBeNull();
		sheet.frame.innerHTML = `<form>${FORM.replace("second", "theirs")}</form>`;
		expect(putBackDraft(sheet.frame, draft).value).toBe("theirs");
		expect(noteDraft(document.createElement("div"))).toBeNull();
	});
});

describe("a one-line field", () => {
	it("keeps the cursor across a redraw, but not what was typed: it may be an add bar just emptied", async () => {
		const hp = sheet.frame.querySelector("input");
		hp.focus();
		hp.value = "typed";
		hp.setSelectionRange(2, 2);
		await sheet.render(true);
		const drawn = sheet.frame.querySelector("input");
		expect(drawn).not.toBe(hp);
		expect(document.activeElement).toBe(drawn);
		expect(drawn.value).toBe("5");
	});

	it("gives way to a redraw that put the cursor somewhere itself", () => {
		const [first, second] = sheet.frame.querySelectorAll("textarea");
		first.focus();
		const draft = noteDraft(sheet.frame);
		second.focus();
		expect(putBackDraft(sheet.frame, draft)).toBeNull();
		expect(document.activeElement).toBe(second);
	});
});

describe("the Expedition window", () => {
	// Its boxes save on `change` and none of those saves redraws it, so being told as the typing
	// rests is all it takes. Escape shuts an AppV1 window straight from the box, which is the close
	// no `change` precedes.
	it("is told of what is typed as the typing rests, and before it closes", () => {
		const source = readRepo("module/dialogs/ExpeditionDialog.js");
		expect(source).toMatch(/this\._typed = saveAsTyped\(frame\);/);
		expect(source).toMatch(/async close\(options = \{\}\) \{\n\t\t\/\/[^\n]*\n\t\tthis\._typed\?\.finish\(\);/);
	});
});

describe("a stat block's inline editors", () => {
	const FIELDS = [{ key: "notes" }, { key: "qualities" }];
	const item = { id: "m1" };
	const actor = { items: { get: (id) => (id === "m1" ? item : undefined) } };
	const editor = (classes, field, row = "") => {
		const holder = document.createElement("div");
		holder.innerHTML = `<div ${row}><prose-mirror class="${classes}" data-field="${field}"></prose-mirror></div>`;
		return holder.querySelector("prose-mirror");
	};

	it("write Notes in play mode, the rest only in edit mode, and nothing outside the list", () => {
		const play = { actor, _editMode: false };
		const edit = { actor, _editMode: true };
		expect(statBlockWritingTarget(play, editor("stonetop-npc-rich-editor", "notes"), "stonetop-npc", FIELDS)).toEqual({ document: actor, path: "system.notes" });
		expect(statBlockWritingTarget(play, editor("stonetop-npc-rich-editor", "qualities"), "stonetop-npc", FIELDS)).toBeNull();
		expect(statBlockWritingTarget(edit, editor("stonetop-npc-rich-editor", "qualities"), "stonetop-npc", FIELDS)).toEqual({ document: actor, path: "system.qualities" });
		expect(statBlockWritingTarget(edit, editor("stonetop-npc-rich-editor", "img"), "stonetop-npc", FIELDS)).toBeNull();
	});

	it("write a move's description to the move itself, in edit mode", () => {
		const classes = "stonetop-npc-rich-editor stonetop-npc-move-field";
		const row = 'data-item-id="m1"';
		expect(statBlockWritingTarget({ actor, _editMode: true }, editor(classes, "system.description", row), "stonetop-npc", FIELDS)).toEqual({ document: item, path: "system.description" });
		expect(statBlockWritingTarget({ actor, _editMode: false }, editor(classes, "system.description", row), "stonetop-npc", FIELDS)).toBeNull();
		expect(statBlockWritingTarget({ actor, _editMode: true }, editor(classes, "img", row), "stonetop-npc", FIELDS)).toBeNull();
	});
});

describe("the ledger's line for a sitting's writing", () => {
	const save = (had, has, timestamp, text = "x") => ({
		userId: "me", timestamp,
		...proseEntry({ key: "notes", had, has, fromBlank: has ? `Notes written: ${text}` : "Notes cleared", fromText: has ? `Notes edited: ${text}` : "Notes cleared" }),
	});

	it("is one line however many times the pen rested, worded by where the sitting began", () => {
		const run = mergeRuns([save(true, true, 3000, "c"), save(true, true, 2000, "b"), save(false, true, 1000, "a")]);
		expect(run.map(entry => entry.action)).toEqual(["Notes written: c"]);
		expect(mergeRuns([save(true, true, 2000, "b"), save(true, true, 1000, "a")]).map(entry => entry.action)).toEqual(["Notes edited: b"]);
	});

	it("is nothing when the page was begun and struck out again", () => {
		expect(mergeRuns([save(true, false, 2000), save(false, true, 1000)])).toEqual([]);
	});

	it("starts afresh after half an hour, and for another writer", () => {
		expect(mergeRuns([save(true, true, 31 * 60_000), save(false, true, 0)])).toHaveLength(2);
		expect(mergeRuns([{ ...save(true, true, 2000), userId: "them" }, save(false, true, 1000)])).toHaveLength(2);
	});
});

describe("the sheets' templates and classes", () => {
	it("name each notes editor for its field, and mark the two written together", () => {
		const character = readRepo("templates/actor/partials/tab-notes.hbs");
		expect(character).toMatch(/<prose-mirror class="character-notes-editor" name="system\.notes"[^>]*\{\{#if stonetop\.notesTogether\}\} data-document-uuid="\{\{stonetop\.notesTogether\}\}" collaborate\{\{\/if\}\}>/);
		const steading = readRepo("templates/actor/partials/steading-tab-notes.hbs");
		expect(steading).toMatch(/<prose-mirror class="steading-notes-editor" name="\{\{stonetop\.notesField\}\}"[^>]*collaborate\{\{\/if\}\}>/);
		expect(readRepo("templates/actor/settlement/settlement-notes.hbs")).toMatch(/<prose-mirror class="steading-notes-editor" name="system\.notes"/);
	});

	// A redraw let through before the question is asked has already begun pulling the sheet apart
	// (the timeline and the map board come out before the body is replaced).
	it("ask whether to wait before any other work in _render", () => {
		for (const path of [
			"module/actors/character/StonetopCharacterSheet.js",
			"module/actors/steading/StonetopSteadingSheet.js",
			"module/actors/settlement/StonetopSettlementSheet.js",
			"module/actors/npc/StonetopNpcSheet.js",
			"module/actors/monster/StonetopMonsterSheet.js",
			"module/actors/gmtoolkit/StonetopGmToolkitSheet.js",
		]) {
			const source = readRepo(path);
			expect(source, path).toMatch(/withSheetSizeMemory\(withWriting\(Base\)\)/);
			expect(source, path).toMatch(/async _render\(force, options\) \{\n\t\t\t\/\/ FIRST[^\n]*\n(?:\t\t\t\/\/[^\n]*\n)*\t\t\tif \(this\._holdRenderForWriting\(force, options\)\) return;/);
		}
	});
});
