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
import { STEP_TABLE_USES, faceRange, fateToneFor, normalizeFateTables, fateTableFromPlan } from "../data/fate-tables.js";
import { escHtml, htmlToPlainText } from "./strings.js";
import { inTurn } from "./turn-queue.js";

/** The world setting holding the world's own tables: `{ tables: [plan-shaped table] }`. */
const WORLD_FATE_TABLES_SETTING = "worldFateTables";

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

/**
 * The world's tables once every write this client has queued has landed. A window redrawn while its
 * own save is still on the way (a blur right after a change) would otherwise print the tables from
 * before it, and the setting's onChange skips the writer's own window, so nothing would put it right.
 */
export function settledWorldFateTables() {
	return inTurn(WORLD_FATE_TABLES_SETTING, async () => worldFateTables());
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
 * The title and every row's text are escaped (see the head of this file).
 *
 * @param {object} [o]
 * @param {string} [o.title]  the title printed above it; the Roll Table's name when blank.
 * @param {string} [o.key]
 */
export function fateTableFromRollTable(doc, { title = "", key = "" } = {}) {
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
	const rows = results.map(r => ({
		faces: faceRange(r.lo, Math.min(r.hi, r.lo + MAX_ROW_FACES - 1)),
		tone:  fateToneFor(r.lo, high, low),
		text:  escHtml(r.text),
	}));
	const formula = String(doc?.formula ?? "").trim() || `1d${high}`;
	// `strict`: a total in a gap between the results (or past a range cut at MAX_ROW_FACES) lands on
	// no row, never on the last one (data/fate-tables.js#fateRowFor).
	return { key: key || `rolltable:${doc?.uuid ?? doc?.id ?? ""}`, title: escHtml(title || doc?.name || ""), formula, rows, strict: true };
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
export async function resolveFateTable(entry, { fallbackTitle = "" } = {}) {
	if (!entry) return { table: null, link: null };
	if (entry.rollTable) {
		const doc = await rollTableAt(entry.rollTable);
		if (doc) {
			const table = fateTableFromRollTable(doc, { title: entry.title || doc.name || fallbackTitle, key: `plan:${entry.id}` });
			return { table, link: { uuid: entry.rollTable, name: doc.name ?? "", missing: false } };
		}
		return { table: fateTableFromPlan(entry, { fallbackTitle }), link: { uuid: entry.rollTable, name: "", missing: true } };
	}
	return { table: fateTableFromPlan(entry, { fallbackTitle }), link: null };
}

/**
 * Every one of `tables` resolved (`resolveFateTable`), in order: `[{ entry, table, link }]`. ONE
 * lookup per linked Roll Table, so a caller that both chooses a step's table (`resolvedFor`) and
 * prints the rest reads the same answers rather than fetching each link two or three times.
 */
export function resolveFateTables(tables) {
	return Promise.all(normalizeFateTables(tables).map(async entry => ({ entry, ...(await resolveFateTable(entry)) })));
}

/**
 * The first of a resolved list for `use` that has something to roll: `{ entry, table, link }`, or
 * null. A link to a Roll Table since deleted, with no rows typed under it, resolves to no table and
 * counts as nothing, so the editor's "rolled in place of the book's" note, the run sheet and the roll
 * itself all agree on which table a step uses (`tableIsRollable` alone counts the dead link).
 */
export function resolvedFor(resolved, use) {
	return resolved.find(r => r.entry.use === use && r.table) ?? null;
}

/**
 * Which of a resolved list each step would roll: a Map from use ("perilous", "camp") to the table's
 * id, holding only the uses one resolves for. The editor's "rolled in place of the book's" notes and
 * the run sheet's "every table the steps do not print" both read this, so they cannot disagree.
 */
export function stepTableIds(resolved) {
	return new Map(STEP_TABLE_USES.map(use => [use, resolvedFor(resolved, use)?.entry.id]).filter(([, id]) => id));
}

/**
 * The table a step rolls for `use`, and where it came from: `{ table, source }`, `source` "plan",
 * "world" or "book". The first source with anything to roll wins (`resolvedFor`). `planResolved` is
 * the plan's tables already resolved, for a caller that has them.
 */
export async function stepFateTable(plan, use, { book = null, world = worldFateTables(), planResolved = null } = {}) {
	// Only this use's tables are looked up: the others' links are nothing to this step.
	const ofUse = tables => resolveFateTables(normalizeFateTables(tables).filter(e => e.use === use));
	const fromPlan = resolvedFor(planResolved ?? await ofUse(plan?.fateTables), use);
	const [table, source] = fromPlan ? [fromPlan.table, "plan"] : [resolvedFor(await ofUse(world), use)?.table, "world"];
	if (!table) return { table: book, source: "book" };
	// Resolved without a fallback title (it is the caller's): the book's, when the table has none.
	return { table: table.title ? table : { ...table, title: escHtml(book?.title ?? "") }, source };
}

/** The world's Roll Tables, by name, for a picker. */
export function worldRollTables() {
	const tables = game.tables?.contents ?? [...(game.tables ?? [])];
	return tables
		.map(t => ({ uuid: t.uuid, name: t.name ?? "" }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
