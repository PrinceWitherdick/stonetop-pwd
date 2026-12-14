import { describe, it, expect, beforeEach, vi } from "vitest";
import { readRepo as read } from "../fakes/css.js";
import { systemHandlebars } from "../fakes/hbs.js";

// The Die of Fate table editor (module/dialogs/fate-table-editor.js), shared by Plan an Expedition's
// tables step and the world's Die of Fate tables window (module/dialogs/FateTablesWindow.js). A
// table names its die and where its results come from: its own rows, or a Roll Table, which then
// shows read-only. Linking keeps the rows the GM typed; unlinking gives them back. The world's
// window offers only the two uses the walkthrough rolls, and writes the world setting.

const { fateTableEditorContext, bindFateTableEditor, newFateTable } = await import("../../module/dialogs/fate-table-editor.js");
const { tablesWithField } = await import("../../module/data/fate-tables.js");
const { FateTablesWindow, openFateTablesWindow, redrawOnRollTableChanges, ROLL_TABLE_HOOKS } = await import("../../module/dialogs/FateTablesWindow.js");
const { writeWorldFateTables } = await import("../../module/utils/fate-table-sources.js");

let store;
let docs;
beforeEach(() => {
	store = {};
	docs = {};
	let n = 0;
	globalThis.foundry.utils.randomID = () => `rid${++n}`;
	globalThis.fromUuid = async uuid => docs[uuid] ?? null;
	global.game = {
		i18n: global.game.i18n,
		user: { isGM: true, id: "gm" },
		tables: { contents: [{ uuid: "RollTable.b", name: "Bog Wights" }, { uuid: "RollTable.a", name: "Ash Wastes" }] },
		settings: {
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
});

const wilds = {
	documentName: "RollTable", uuid: "Compendium.x.RollTable.w", name: "Wilds (d12)", formula: "1d12",
	results: [{ range: [1, 6], name: "Wolves" }, { range: [7, 12], name: "Fog" }],
};

describe("the editor's context", () => {
	it("lists the world's Roll Tables by name under Results from", async () => {
		const [table] = (await fateTableEditorContext([{ id: "t", use: "camp", rows: [{ text: "x", span: 6 }] }])).tables;
		expect(table.sources.map(s => s.label)).toEqual(["Ash Wastes", "Bog Wights"]);
		expect(table.sources.some(s => s.selected)).toBe(false);
		expect(table.link).toBeNull();
	});

	it("shows a linked compendium table read-only, with its formula, keeping its own option", async () => {
		docs[wilds.uuid] = wilds;
		const [table] = (await fateTableEditorContext([{ id: "t", use: "camp", rollTable: wilds.uuid, rows: [{ text: "typed", span: 6 }] }])).tables;
		expect(table.link).toBeTruthy();
		expect(table.link.line).toBe('Rolled on 1d12 from the Roll Table "Wilds (d12)". Change its results in the Roll Table itself.');
		expect(table.link.html).toContain("Wolves");
		expect(table.link.html).toContain('data-fate-row="1"');
		expect(table.sources[0]).toEqual({ value: wilds.uuid, label: "Wilds (d12)", selected: true });
		// No coverage notes for a table whose faces are the Roll Table's.
		expect(table.short).toBe("");
	});

	it("says when the linked table is gone, and edits the typed rows again", async () => {
		const [table] = (await fateTableEditorContext([{ id: "t", use: "camp", rollTable: "RollTable.gone", rows: [{ text: "typed", span: 6 }] }])).tables;
		expect(table.link).toBeNull();
		expect(table.linkMissing).toBe(true);
		expect(table.sources[0]).toMatchObject({ value: "RollTable.gone", label: "A Roll Table no longer in the world", selected: true });
	});

	// The step skips a dead link with no rows, so the editor must not claim the table replaces the book's.
	it("does not count a link to a deleted Roll Table with no rows as the step's table", async () => {
		const list = await fateTableEditorContext([
			{ id: "gone", use: "perilous", rollTable: "RollTable.gone", rows: [] },
			{ id: "mine", use: "perilous", rows: [{ text: "x", span: 6 }] },
		]);
		const [gone, mine] = list.tables;
		expect(mine.replaces).toBe("Running the journey prints and rolls this table on this trip.");
		expect(gone.replaces).not.toBe(mine.replaces);
	});

	it("offers only the uses it is given", async () => {
		const [table] = (await fateTableEditorContext([{ id: "t", use: "camp", rows: [] }], { uses: ["perilous", "camp"] })).tables;
		expect(table.uses.map(u => u.value)).toEqual(["perilous", "camp"]);
	});
});

/** A jQuery stand-in: records delegated handlers, fires one at a fake element. */
function fakeHtml() {
	const handlers = [];
	const html = { on: (event, selector, fn) => handlers.push({ event, selector, fn }), 0: { querySelectorAll: () => [] } };
	const fire = (event, selector, el) => handlers.find(h => h.event === event && h.selector === selector).fn({ currentTarget: el });
	return { html, fire };
}
const el = (id, extra = {}) => ({ closest: () => ({ dataset: { planId: id } }), dataset: {}, ...extra });

describe("the editor's writes", () => {
	const start = [{ id: "t", use: "camp", die: 6, rows: [{ text: "a", span: 3 }, { text: "b", span: 3 }] }];
	let tables, renders;
	const mount = () => {
		tables = start;
		renders = [];
		const { html, fire } = fakeHtml();
		bindFateTableEditor(html, { mutate: async (transform, { render = true } = {}) => { tables = transform(tables); renders.push(render); } });
		return fire;
	};

	it("sets the die and re-renders, keeping the rows' spans", async () => {
		const fire = mount();
		await fire("change", ".stonetop-exp-plan-die", el("t", { value: "12" }));
		expect(tables[0].die).toBe(12);
		expect(tables[0].rows.map(r => r.span)).toEqual([3, 3]);
		expect(renders).toEqual([true]);
	});

	it("links a Roll Table, and unlinking leaves the typed rows where they were", async () => {
		const fire = mount();
		await fire("change", ".stonetop-exp-plan-source", el("t", { value: "RollTable.b" }));
		expect(tables[0].rollTable).toBe("RollTable.b");
		expect(tables[0].rows.map(r => r.text)).toEqual(["a", "b"]);
		await fire("change", ".stonetop-exp-plan-source", el("t", { value: "" }));
		expect(tables[0].rollTable).toBe("");
		expect(tables[0].rows.map(r => r.text)).toEqual(["a", "b"]);
	});

	it("saves a typed name with no render, so the caret stays", async () => {
		const fire = mount();
		await fire("change", ".stonetop-exp-plan-tfield", el("t", { value: "Night noises", dataset: { planKey: "title" } }));
		expect(tables[0].title).toBe("Night noises");
		expect(renders).toEqual([false]);
	});

	it("edits, adds and removes results, and removes the table", async () => {
		const fire = mount();
		await fire("change", ".stonetop-exp-plan-trow", el("t", { value: "5", dataset: { index: "1", planKey: "span" } }));
		expect(tables[0].rows[1].span).toBe(5);
		await fire("click", ".stonetop-exp-plan-trow-add", el("t"));
		expect(tables[0].rows).toHaveLength(3);
		await fire("click", ".stonetop-exp-plan-trow-remove", el("t", { dataset: { index: "0" } }));
		expect(tables[0].rows.map(r => r.text)).toEqual(["b", ""]);
		await fire("click", ".stonetop-exp-plan-table-remove", el("t"));
		expect(tables).toEqual([]);
	});
});

describe("starting points", () => {
	it("copies the book's table for a use, or starts blank", () => {
		expect(newFateTable("perilous")).toMatchObject({ use: "perilous", title: "A perilous leg" });
		expect(newFateTable(null)).toEqual({ use: "other", title: "", rows: [{ text: "", span: 1 }] });
	});

	// The world's window offers no "other": a blank table there would show as "A perilous leg"
	// while stored as "other", which no step rolls.
	it("starts a blank table on the host's first use when it offers no other", () => {
		expect(newFateTable(null, { uses: ["perilous", "camp"] }).use).toBe("perilous");
	});

	it("sets one field of one table", () => {
		expect(tablesWithField([{ id: "a" }, { id: "b" }], "b", "die", 20).map(t => t.die)).toEqual([6, 20]);
	});
});

describe("the world's window", () => {
	it("draws the world setting's tables, offering only the steps' two uses", async () => {
		store.worldFateTables = { tables: [{ id: "w", use: "perilous", die: 10, rows: [{ text: "x", span: 10 }] }] };
		const data = await Object.create(FateTablesWindow.prototype).getData();
		expect(data.tables.tables[0].uses.map(u => u.value)).toEqual(["perilous", "camp"]);
		expect(data.tables.tables[0].replaces).toContain("on every expedition");
		// The plan step's pointer to this window is not drawn in it.
		expect(data.tables.worldNote).toBeUndefined();
	});

	it("writes the world setting, and renders after a structural edit", async () => {
		store.worldFateTables = { tables: [{ id: "w", use: "camp", rows: [{ text: "x", span: 6 }] }] };
		const win = Object.create(FateTablesWindow.prototype);
		win.render = vi.fn();
		const { html, fire } = fakeHtml();
		// Only the editor's own wiring: StonetopDialog's base listeners need a real window.
		const base = Object.getPrototypeOf(FateTablesWindow.prototype);
		const spy = vi.spyOn(base, "activateListeners").mockImplementation(() => {});
		win.activateListeners(html);
		spy.mockRestore();
		await fire("change", ".stonetop-exp-plan-die", el("w", { value: "20" }));
		expect(store.worldFateTables.tables[0].die).toBe(20);
		expect(win.render).toHaveBeenCalledTimes(1);
	});

	// A redraw that waited on a blur runs right after the field's own save went out, and the
	// setting's onChange skips the writer's window: so the redraw has to read the saved tables.
	it("draws the tables a save still on its way will leave, not the ones before it", async () => {
		store.worldFateTables = { tables: [{ id: "w", use: "camp", rows: [{ text: "old", span: 6 }] }] };
		let land;
		game.settings.set = (_ns, key, value) => new Promise(resolve => { land = () => { store[key] = value; resolve(value); }; });
		const saving = writeWorldFateTables(tables => tables.map(t => ({ ...t, rows: [{ text: "new", span: 6 }] })));
		const drawing = Object.create(FateTablesWindow.prototype).getData();
		await new Promise(r => setTimeout(r, 0));
		land();
		await saving;
		const data = await drawing;
		expect(JSON.stringify(data.tables)).toContain("new");
		expect(JSON.stringify(data.tables)).not.toContain("old");
	});

	it("is a GM's", () => {
		game.user.isGM = false;
		const warn = vi.fn();
		globalThis.ui = { notifications: { warn } };
		expect(openFateTablesWindow()).toBeNull();
		expect(warn).toHaveBeenCalledWith("Only a GM can set the world's Die of Fate tables.");
	});

	it("is drawn by the editor's shared rules, not the expedition window's, and uses the shared editor", () => {
		expect(FateTablesWindow.defaultOptions.classes).toContain("stonetop-cs-host");
		expect(FateTablesWindow.defaultOptions.classes).not.toContain("stonetop-expedition-dialog");
		expect(read("templates/dialogs/fate-tables.hbs")).toContain('{{> "stonetop.expedition-plan-tables" tables=this.tables}}');
	});

	// A linked Roll Table is read at roll time, so deleting one changed nothing the setting's own
	// redraw could see: the open window went on printing the deleted table (live test 12-10).
	it("redraws once when Roll Tables change, a burst of result edits included", () => {
		vi.useFakeTimers();
		try {
			const on = new Map();
			const hooks = { on: (name, fn) => on.set(name, fn) };
			const redraw = vi.fn();
			game.stonetop = { onWorldFateTables: redraw };
			redrawOnRollTableChanges(hooks, 100);
			expect([...on.keys()]).toEqual([...ROLL_TABLE_HOOKS]);
			expect(ROLL_TABLE_HOOKS).toEqual(expect.arrayContaining(["deleteRollTable", "updateTableResult"]));
			on.get("deleteRollTable")();
			vi.advanceTimersByTime(100);
			expect(redraw).toHaveBeenCalledTimes(1);
			// With no user id: the GM's own delete has to redraw their own window too.
			expect(redraw).toHaveBeenCalledWith();
			for (let i = 0; i < 5; i++) on.get("updateTableResult")();
			vi.advanceTimersByTime(100);
			expect(redraw).toHaveBeenCalledTimes(2);
			// A draw without replacement only marks the result drawn: no printed row moved.
			// `_stats` is on every update the server sends back, so a mock without it would pass on its own.
			on.get("updateTableResult")({}, { _id: "r1", drawn: true, _stats: { modifiedTime: 1 } });
			vi.advanceTimersByTime(100);
			expect(redraw).toHaveBeenCalledTimes(2);
			on.get("updateTableResult")({}, { _id: "r1", name: "Wolves", _stats: { modifiedTime: 2 } });
			vi.advanceTimersByTime(100);
			expect(redraw).toHaveBeenCalledTimes(3);
		} finally {
			vi.useRealTimers();
		}
	});

	it("is watched from the ready hook", () => {
		expect(read("module/hooks/Ready.js")).toContain("redrawOnRollTableChanges();");
	});
});

describe("the template", () => {
	const hb = systemHandlebars();
	hb.registerHelper("localize", key => game.i18n.localize(key));
	const render = context => hb.compile('{{> "stonetop.expedition-plan-tables" tables=this.tables}}')({ tables: context });

	it("hides the die and the rows for a linked table, and prints its preview", async () => {
		docs[wilds.uuid] = wilds;
		const html = render(await fateTableEditorContext([{ id: "t", use: "camp", rollTable: wilds.uuid, rows: [{ text: "typed", span: 6 }] }]));
		expect(html).not.toContain("stonetop-exp-plan-die");
		expect(html).not.toContain('value="typed"');
		expect(html).toContain("stonetop-exp-plan-rolltable-open");
		expect(html).toContain("Wolves");
	});

	it("caps a row's span at the table's die", async () => {
		const html = render(await fateTableEditorContext([{ id: "t", use: "camp", die: 12, rows: [{ text: "a", span: 2 }] }]));
		expect(html).toMatch(/data-plan-key="span"[^>]*max="12"/);
		expect(html).toMatch(/<option value="12" selected>d12<\/option>/);
	});
});
