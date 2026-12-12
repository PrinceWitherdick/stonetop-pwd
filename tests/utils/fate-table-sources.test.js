import { describe, it, expect, beforeEach } from "vitest";
import {
	rollTableResultText, fateTableFromRollTable, rollTableAt, resolveFateTable, resolveFateTables, resolvedFor, stepTableIds, stepFateTable,
	worldFateTables, writeWorldFateTables,
} from "../../module/utils/fate-table-sources.js";
import { FATE_TABLES, fateRowFor } from "../../module/data/fate-tables.js";

// Where a step's Die of Fate table comes from (module/utils/fate-table-sources.js): the trip's own,
// else the world's, else the book's; and a Foundry Roll Table, when a GM's table is linked to one,
// read into the shape the step prints and the die lands on. A linked table is read at roll time,
// so the GM's edits to it show; one since deleted falls back rather than rolling nothing. Its
// words are someone else's markup, so they arrive as escaped plain text.

let store;
let docs;
beforeEach(() => {
	store = {};
	docs = {};
	globalThis.fromUuid = async uuid => docs[uuid] ?? null;
	global.game = {
		i18n: global.game?.i18n,
		settings: {
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
});

const rollTable = (over = {}) => ({
	documentName: "RollTable", uuid: "RollTable.r", name: "Wilds", formula: "1d12",
	results: [
		{ range: [9, 12], name: "", description: "<p>A <b>boon</b></p>" },
		{ range: [1, 4], name: "Wolves", description: "" },
		{ range: [5, 8], name: "Bandits", description: "<p>Three of them</p>" },
	],
	...over,
});

describe("rollTableResultText", () => {
	it("reads a text result's description and a document result's name, both when they differ", () => {
		expect(rollTableResultText({ description: "<p>An owl &amp; a crow</p>" })).toBe("An owl & a crow");
		expect(rollTableResultText({ name: "Wolf", description: "" })).toBe("Wolf");
		expect(rollTableResultText({ name: "Wolf", description: "<p>A pack</p>" })).toBe("Wolf: A pack");
		expect(rollTableResultText({ name: "Wolf", description: "Wolf" })).toBe("Wolf");
	});

	it("reads the older `text` only when there is no description at all", () => {
		expect(rollTableResultText({ text: "Old words" })).toBe("Old words");
		expect(rollTableResultText({ description: "", text: "Old words" })).toBe("");
	});
});

describe("fateTableFromRollTable", () => {
	it("orders the rows by range, keeps the table's formula, and bands the tones in thirds", () => {
		const t = fateTableFromRollTable(rollTable());
		expect(t.formula).toBe("1d12");
		expect(t.title).toBe("Wilds");
		expect(t.rows.map(r => r.faces)).toEqual([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
		expect(t.rows.map(r => r.tone)).toEqual(["bad", "mixed", "good"]);
		expect(t.rows.map(r => r.text)).toEqual(["Wolves", "Bandits: Three of them", "A boon"]);
	});

	it("escapes the words, which are printed and carded as trusted HTML", () => {
		// A name is plain text; a description is markup, whose own entities decode before escaping.
		const t = fateTableFromRollTable(rollTable({ name: "<i>x</i>", results: [
			{ range: [1, 3], name: "<script>" },
			{ range: [4, 6], description: "<p>&lt;img onerror=x&gt;</p>" },
		] }));
		expect(t.title).toBe("&lt;i&gt;x&lt;/i&gt;");
		expect(t.rows[0].text).toBe("&lt;script&gt;");
		expect(t.rows[1].text).toBe("&lt;img onerror=x&gt;");
	});

	// A Roll Table need not cover every total its formula rolls, and its last row is its best result:
	// a total in a gap lands on no row (fateRowFor's `strict`), never on the last one.
	it("leaves a total no result covers on no row", () => {
		const t = fateTableFromRollTable(rollTable({ formula: "1d20", results: [{ range: [1, 6], name: "a" }, { range: [7, 12], name: "b" }] }));
		expect(t.strict).toBe(true);
		expect(fateRowFor(t, 9).text).toBe("b");
		expect(fateRowFor(t, 17)).toBeNull();
	});

	it("keeps a 2d6 table's own range and formula", () => {
		const t = fateTableFromRollTable(rollTable({ formula: "2d6", results: [{ range: [2, 6], name: "a" }, { range: [7, 12], name: "b" }] }));
		expect(t.formula).toBe("2d6");
		expect(t.rows[0].faces[0]).toBe(2);
	});

	it("takes a formula from the ranges when the table has none, and gives null with no results", () => {
		expect(fateTableFromRollTable(rollTable({ formula: "" })).formula).toBe("1d12");
		expect(fateTableFromRollTable(rollTable({ results: [] }))).toBeNull();
		expect(fateTableFromRollTable(rollTable({ results: [{ name: "no range" }] }))).toBeNull();
	});
});

describe("rollTableAt", () => {
	it("gives a Roll Table, and null for anything else or a lookup that throws", async () => {
		docs["RollTable.r"] = rollTable();
		docs["Actor.a"] = { documentName: "Actor" };
		expect((await rollTableAt("RollTable.r")).name).toBe("Wilds");
		expect(await rollTableAt("Actor.a")).toBeNull();
		expect(await rollTableAt("")).toBeNull();
		globalThis.fromUuid = async () => { throw new Error("bad uuid"); };
		expect(await rollTableAt("nonsense")).toBeNull();
	});
});

describe("resolveFateTable", () => {
	it("reads the linked Roll Table, titled by the GM's own name for it when there is one", async () => {
		docs["RollTable.r"] = rollTable();
		const { table, link } = await resolveFateTable({ id: "t", title: "On the road", rollTable: "RollTable.r", rows: [] });
		expect(table.title).toBe("On the road");
		expect(table.key).toBe("plan:t");
		expect(link).toEqual({ uuid: "RollTable.r", name: "Wilds", missing: false });
	});

	it("falls back to the typed rows when the Roll Table is gone, and says so", async () => {
		const { table, link } = await resolveFateTable({ id: "t", rollTable: "RollTable.gone", rows: [{ text: "Fog", span: 6 }] });
		expect(table.rows[0].text).toBe("Fog");
		expect(link.missing).toBe(true);
	});
});

describe("resolvedFor", () => {
	it("skips a table with nothing written and a link to a deleted Roll Table with no rows", async () => {
		docs["RollTable.r"] = rollTable();
		const tables = [
			{ id: "a", use: "camp", rows: [] },
			{ id: "b", use: "camp", rollTable: "RollTable.gone", rows: [] },
			{ id: "c", use: "perilous", rows: [{ text: "y" }] },
			{ id: "d", use: "camp", rollTable: "RollTable.r", rows: [] },
		];
		const resolved = await resolveFateTables(tables);
		expect(resolvedFor(resolved, "camp").entry.id).toBe("d");
		expect(resolvedFor(resolved, "perilous").entry.id).toBe("c");
		expect(resolvedFor(resolved, "weather")).toBeNull();
		expect(stepTableIds(resolved)).toEqual(new Map([["perilous", "c"], ["camp", "d"]]));
	});
});

describe("stepFateTable", () => {
	const plan = rows => ({ fateTables: [{ id: "p", use: "camp", rows }] });
	const world = rows => [{ id: "w", use: "camp", die: 8, rows }];

	it("takes the trip's, then the world's, then the book's", async () => {
		const book = FATE_TABLES.camp;
		expect((await stepFateTable(plan([{ text: "Mine", span: 6 }]), "camp", { book, world: world([{ text: "World", span: 8 }]) })).source).toBe("plan");
		const fromWorld = await stepFateTable(plan([]), "camp", { book, world: world([{ text: "World", span: 8 }]) });
		expect(fromWorld.source).toBe("world");
		expect(fromWorld.table.formula).toBe("1d8");
		expect(await stepFateTable(plan([]), "camp", { book, world: [] })).toEqual({ table: book, source: "book" });
	});

	it("passes over a link to a deleted Roll Table with no rows under it", async () => {
		const gone = { fateTables: [{ id: "p", use: "camp", rollTable: "RollTable.gone", rows: [] }] };
		const out = await stepFateTable(gone, "camp", { book: FATE_TABLES.camp, world: world([{ text: "World", span: 8 }]) });
		expect(out.source).toBe("world");
	});
});

describe("the world's tables", () => {
	it("read as none when the setting is empty or unreadable", () => {
		expect(worldFateTables()).toEqual([]);
		game.settings.get = () => { throw new Error("not registered"); };
		expect(worldFateTables()).toEqual([]);
	});

	it("write through a transform, normalized", async () => {
		await writeWorldFateTables(list => [...list, { id: "w", use: "perilous", die: 12, rows: [{ text: "x", span: 3 }] }]);
		expect(store.worldFateTables.tables[0]).toMatchObject({ id: "w", use: "perilous", die: 12, rollTable: "" });
		expect(worldFateTables()).toHaveLength(1);
	});

	// The setting's local value changes only when the server answers, so an edit read before then
	// must wait for the one in flight, or it writes that one away.
	it("take turns, so a second edit starts from the first one's tables", async () => {
		let answer;
		game.settings.set = (_ns, key, value) => new Promise(resolve => { answer = () => { store[key] = value; resolve(value); }; });
		const first = writeWorldFateTables(list => [...list, { id: "a", use: "camp", rows: [{ text: "x" }] }]);
		const second = writeWorldFateTables(list => list.map(tb => ({ ...tb, title: "Titled" })));
		const settle = () => new Promise(resolve => setTimeout(resolve));
		await settle();
		answer();
		await first;
		await settle();
		answer();
		await second;
		expect(store.worldFateTables.tables).toHaveLength(1);
		expect(store.worldFateTables.tables[0]).toMatchObject({ id: "a", title: "Titled" });
	});
});
