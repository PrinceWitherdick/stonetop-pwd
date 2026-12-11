// Where a Die of Fate table comes from, for the steps that roll one: the trip's own (Plan an
// Expedition), else the world's (the Die of Fate tables window, which replaces the book's on every
// trip), else the book's (data/fate-tables.js). And a Foundry Roll Table, when a GM's table is
// linked to one, read into the same shape so the step prints it and the die lands on it.
//
// A LINKED ROLL TABLE IS READ AT ROLL TIME, never copied in. A GM who edits the Roll Table (or
// imports a supplement's newer printing) sees it on the next roll, and a link to one since deleted
// falls back to the rows typed under it, then to the next source down, rather than rolling nothing.
//
// ITS TEXT IS DATA. A result's words are reduced to plain text and escaped: the table is printed
// and carded as trusted HTML (fateTableList, rollDieOfFate), and a compendium's result text is
// someone else's markup.
//
// The die is the Roll Table's own formula, so a supplement's 2d6 stays a 2d6; the rows are its
// results' ranges. Guarded by tests/utils/fate-table-sources.test.js.

import { getObjectSetting, setWorldSetting } from "../settings.js";
import { STEP_TABLE_USES, fateToneFor, normalizeFateTables, fateTableFromPlan, tableIsRollable } from "../data/fate-tables.js";
import { escHtml, htmlToPlainText } from "./strings.js";
import { inTurn } from "./turn-queue.js";

/** The world setting holding the world's own tables: `{ tables: [plan-shaped table] }`. */
export const WORLD_FATE_TABLES_SETTING = "worldFateTables";

/** The world's own tables, normalized; none when the setting is missing or unreadable. */
export function worldFateTables() {
	return normalizeFateTables(getObjectSetting(WORLD_FATE_TABLES_SETTING).tables);
}

/**
 * Rewrite the world's tables through `transform` (a pure tables -> tables). GM only: it is a world
 * setting.
 *
 * IN TURN, because the setting's local value changes only when the server answers: a second edit
 * read before then (a title's blur save, then a click on "Add a result") would start from the old
 * tables and write the first edit away.
 */
export function writeWorldFateTables(transform) {
	return inTurn(WORLD_FATE_TABLES_SETTING, async () => {
		const tables = normalizeFateTables(transform(worldFateTables()));
		await setWorldSetting(WORLD_FATE_TABLES_SETTING, { tables });
		return tables;
	});
}

// ── Roll Tables ──────────────────────────────────────────────────────────────────────────────

/**
 * A result's words. Foundry 13 keeps a document result's NAME and a text result's DESCRIPTION
 * (`text` is the older field, and a deprecated getter from 13 on, so it is read only when there is
 * no description at all). Both, when a result has both and they differ.
 */
export function rollTableResultText(result) {
	const name = String(result?.name ?? "").trim();
	const raw = result?.description !== undefined ? result.description : result?.text;
	const body = htmlToPlainText(raw ?? "").replace(/\s+/g, " ").trim();
	if (name && body && name !== body) return `${name}: ${body}`;
	return name || body;
}

// A d1000 table is a real thing; a row's faces are a list, so one is capped well past any die a
// table rolls rather than building a million-entry array from a typo'd range.
const MAX_ROW_FACES = 1000;

/**
 * A Roll Table document as a data/fate-tables.js table, or null when it has no result with a range.
 * Rows follow the results' ranges, lowest first; tones are the oracle's band of each row's first
 * face across the table's whole range (`fateToneFor`), as a GM's own table borrows them.
 *
 * @param {object} doc  A RollTable (or anything with `formula` and iterable `results`).
 * @param {object} [o]
 * @param {(v: string) => string} [o.escape]  applied to the title and every row's text.
 * @param {string} [o.title]  the title printed above it; the Roll Table's name when blank.
 * @param {string} [o.key]
 */
export function fateTableFromRollTable(doc, { escape = escHtml, title = "", key = "" } = {}) {
	const results = [...(doc?.results ?? [])]
		.map(r => {
			const range = Array.isArray(r?.range) ? r.range.map(Number) : [];
			const lo = Math.min(range[0], range[1] ?? range[0]);
			const hi = Math.max(range[0], range[1] ?? range[0]);
			return { lo, hi, text: rollTableResultText(r) };
		})
		.filter(r => Number.isFinite(r.lo) && Number.isFinite(r.hi))
		.sort((a, b) => a.lo - b.lo);
	if (!results.length) return null;
	const low = results[0].lo;
	const high = Math.max(...results.map(r => r.hi));
	const rows = results.map(r => {
		const faces = [];
		for (let f = r.lo; f <= r.hi && faces.length < MAX_ROW_FACES; f += 1) faces.push(f);
		return { faces, tone: fateToneFor(r.lo, high, low), text: escape(r.text) };
	});
	const formula = String(doc?.formula ?? "").trim() || `1d${high}`;
	// `strict`: a total in a gap between the results (or past a range cut at MAX_ROW_FACES) lands on
	// no row, never on the last one (data/fate-tables.js#fateRowFor).
	return { key: key || `rolltable:${doc?.uuid ?? doc?.id ?? ""}`, title: escape(title || doc?.name || ""), formula, rows, strict: true };
}

/** The Roll Table at `uuid`, or null for anything else, a missing one, or a lookup that throws. */
export async function rollTableAt(uuid) {
	if (!uuid || typeof globalThis.fromUuid !== "function") return null;
	try {
		const doc = await globalThis.fromUuid(uuid);
		return doc?.documentName === "RollTable" ? doc : null;
	} catch {
		return null;
	}
}

/**
 * A GM's table (plan- or world-shaped) as a rollable table: its linked Roll Table when that is
 * still there, else its own typed rows. Returns `{ table, link }`, `table` null when there is
 * nothing to roll, `link` `{ uuid, name, missing }` for a linked table and null otherwise.
 */
export async function resolveFateTable(entry, { escape = escHtml, fallbackTitle = "" } = {}) {
	if (!entry) return { table: null, link: null };
	if (entry.rollTable) {
		const doc = await rollTableAt(entry.rollTable);
		if (doc) {
			const table = fateTableFromRollTable(doc, { escape, title: entry.title || doc.name || fallbackTitle, key: `plan:${entry.id}` });
			return { table, link: { uuid: entry.rollTable, name: doc.name ?? "", missing: false } };
		}
		return { table: fateTableFromPlan(entry, { escape, fallbackTitle }), link: { uuid: entry.rollTable, name: "", missing: true } };
	}
	return { table: fateTableFromPlan(entry, { escape, fallbackTitle }), link: null };
}

/**
 * The first of `tables` for `use` that RESOLVES to something to roll: `{ entry, table }`, or null.
 * A link to a Roll Table since deleted, with no rows typed under it, counts as nothing, so the
 * editor's "rolled in place of the book's" note, the run sheet and the roll itself all agree on
 * which table a step uses (`tableIsRollable` alone counts the dead link as rollable).
 */
export async function resolvedTableFor(tables, use, { escape = escHtml, fallbackTitle = "" } = {}) {
	for (const entry of normalizeFateTables(tables)) {
		if (entry.use !== use || !tableIsRollable(entry)) continue;
		const { table } = await resolveFateTable(entry, { escape, fallbackTitle });
		if (table) return { entry, table };
	}
	return null;
}

/**
 * Which of `tables` each step would roll: a Map from use ("perilous", "camp") to the table's id,
 * holding only the uses one resolves for. The editor's "rolled in place of the book's" notes and
 * the run sheet's "every table the steps do not print" both read this, so they cannot disagree.
 */
export async function stepTableIds(tables) {
	const pairs = await Promise.all(STEP_TABLE_USES.map(async use => [use, (await resolvedTableFor(tables, use))?.entry.id]));
	return new Map(pairs.filter(([, id]) => id));
}

/**
 * The table a step rolls for `use`, and where it came from: `{ table, source }`, `source` "plan",
 * "world" or "book". The first source with anything to roll wins (`resolvedTableFor`).
 */
export async function stepFateTable(plan, use, { book = null, world = worldFateTables(), escape = escHtml } = {}) {
	const fallbackTitle = book?.title ?? "";
	for (const [tables, source] of [[plan?.fateTables, "plan"], [world, "world"]]) {
		const found = await resolvedTableFor(tables, use, { escape, fallbackTitle });
		if (found) return { table: found.table, source };
	}
	return { table: book, source: "book" };
}

/** The world's Roll Tables, by name, for a picker. */
export function worldRollTables() {
	const tables = game.tables?.contents ?? [...(game.tables ?? [])];
	return tables
		.map(t => ({ uuid: t.uuid, name: t.name ?? "" }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
