// ── Die of Fate tables ────────────────────────────────────────────────────────
// Stonetop's d6 oracle and the authored d6 tables the rules hang off it. Kept free of
// Foundry globals so the roller (utils/die-of-fate.js), which posts the chat card, and
// the walkthroughs, which PRINT the same table into a step body, can both import it.
//
// One table is one source: the list a step shows the GM and the row the chat card lights
// up come from the same rows here. A table restated in a step's prose meant the oracle
// could tell the GM something the page beside it didn't say.
//
// A row's `faces` are the die results it covers, `tone` is the traffic-light band it reads
// as (bad / mixed / good), `label` is a short word for it (used in an inline phrase and as
// the result card's headline), and `text` is the full authored sentence. Both are trusted
// authored HTML (entities, no tags); consumers render them without escaping.
//
// A table may carry a `formula` ("1d12", or a linked Roll Table's own "2d6"); one without is the
// book's d6. A GM's table is rolled on the die it names rather than squeezed onto a d6, because the
// supplements that widen these tables do it by widening the die (tests/utils/die-of-fate.test.js).

import { clampRowSpan, numberTableRows } from "../sites/site-schema.js";
import { escHtml, isBlankText as blank, isPlainObject as isObject } from "../utils/strings.js";
import { asList, rowId, rowsWithField, str } from "../utils/row-lists.js";

/** The dice a GM's table can name. */
export const FATE_DICE = [4, 6, 8, 10, 12, 20];
const DEFAULT_FATE_DIE = 6;

/** The table's dice: its own formula, else the book's one d6. */
export function fateTableFormula(table) {
	const formula = typeof table?.formula === "string" ? table.formula.trim() : "";
	return formula || `1d${DEFAULT_FATE_DIE}`;
}

/**
 * The bare oracle's band for `face` on a die running `low` to `high`, in thirds: on a d6 that is the
 * oracle's own 1–2 / 3–4 / 5–6, which is also what the book's perilous and camp tables read as when
 * taken off each row's first face. A GM's table has no tones of its own, so it borrows these.
 */
export function fateToneFor(face, high = DEFAULT_FATE_DIE, low = 1) {
	const span = Math.max(1, high - low + 1);
	const at = (face - low + 1) / span;
	return at <= 1 / 3 ? "bad" : at <= 2 / 3 ? "mixed" : "good";
}

/** The bare oracle, rolled when nothing names a table: 1–2 bad, 3–4 mixed, 5–6 good. */
export const DEFAULT_FATE_TABLE = {
	key:  "oracle",
	rows: [
		{ faces: [1, 2], tone: "bad",   label: "Bad" },
		{ faces: [3, 4], tone: "mixed", label: "Neutral / mixed" },
		{ faces: [5, 6], tone: "good",  label: "Good" },
	],
};

/**
 * The expedition chapter's tables (Book I p.301–343), keyed by the `fate` value on the step
 * that prints them (see dialogs/ExpeditionDialog.js).
 *
 * `weather` is the exception: its step is gone from the walkthrough (the seasonal picker is a
 * window of its own, and the step was one of eleven on a rail that had grown into a chore), so
 * nothing prints it today. It stays because `rollDieOfFate` takes any table here by name and
 * this is still the book's answer to "did they get the weather they hoped for?"
 */
export const FATE_TABLES = {
	// Running the journey — how hard to come down on a perilous leg.
	perilous: {
		key:   "perilous",
		title: "A perilous leg",
		rows:  [
			{ faces: [1],    tone: "bad",   text: "A danger springs on them, unavoidable." },
			{ faces: [2, 3], tone: "bad",   text: "Introduce a danger, right in front of them." },
			{ faces: [4, 5], tone: "mixed", text: "Point to a looming danger." },
			{ faces: [6],    tone: "good",  text: "Point to a looming danger, but also present a discovery." },
		],
	},
	// Player moves on the road — whether the night they Make Camp stays quiet.
	camp: {
		key:   "camp",
		title: "Making camp",
		rows:  [
			{ faces: [1],    tone: "bad",   text: "Something dangerous approaches, inclined to harm." },
			{ faces: [2],    tone: "bad",   text: "Something dangerous approaches, curious but not aggressive." },
			{ faces: [3],    tone: "mixed", text: "Something annoying happens (critters, rain, an argument)." },
			{ faces: [4, 5], tone: "mixed", text: "The night passes uneventfully." },
			{ faces: [6],    tone: "good",  text: "They observe something interesting, find something useful, or otherwise gain some small boon; or the night passes uneventfully." },
		],
	},
	// Weather & the Die of Fate — whether they get the weather they were hoping for.
	weather: {
		key:   "weather",
		title: "The weather they hoped for",
		rows:  [
			{ faces: [1, 2], tone: "bad",   label: "nope",                  text: "The weather goes against what they were hoping for." },
			{ faces: [3, 4], tone: "mixed", label: "partway",               text: "They get part of what they were hoping for." },
			{ faces: [5, 6], tone: "good",  label: "just what they wanted", text: "The weather is exactly what they were hoping for." },
		],
	},
};

/** A row's faces as a printed range: [1] → "1", [2, 3] → "2–3". */
export function fateRangeLabel(row) {
	const faces = row.faces;
	return faces.length > 1 ? `${faces[0]}&ndash;${faces[faces.length - 1]}` : `${faces[0]}`;
}

/**
 * The row a result lands on. The book's tables and a GM's own (whose last row is stretched to the
 * die) cover every face, so for them a miss is a slip and the last row takes it.
 *
 * A `strict` table answers null instead: a linked Roll Table (utils/fate-table-sources.js), whose
 * results need not cover every total its formula rolls. Its last row is its best result, so a 17 on
 * a 1d20 table written for 1-12 is not a 12; Foundry's own draw finds nothing there, and so does
 * this (tests/utils/fate-table-sources.test.js, "a total no result covers").
 */
export function fateRowFor(table, total) {
	return table.rows.find(r => r.faces.includes(total)) ?? (table.strict ? null : table.rows[table.rows.length - 1]);
}

/** A row's full sentence, falling back to its short label (the bare oracle has only labels). */
export function fateRowText(row) {
	return row.text ?? row.label ?? "";
}

/**
 * The table as a step body's inline reference list — the `<ul>` a walkthrough prints under
 * the paragraph that reaches for the die.
 *
 * Each row carries its INDEX in the table. That is what lets the surface printing this list run
 * the randomizer's light down it and land on the row the die gave (dialogs/ExpeditionDialog.js):
 * the roll knows which row it landed on, and this says which <li> that is — without matching on
 * the printed range, which is prose ("2&ndash;3") and would have to survive an entity decode.
 */
export function fateTableList(table) {
	const rows = table.rows
		.map((r, i) => `<li data-fate-row="${i}"><strong>${fateRangeLabel(r)}</strong>: ${fateRowText(r)}</li>`)
		.join("\n\t\t\t\t\t");
	return `<ul class="stonetop-exp-fatetable">\n\t\t\t\t\t${rows}\n\t\t\t\t</ul>`;
}

/** The table as a parenthetical phrase: "1–2 nope, 3–4 partway, 5–6 just what they wanted".
 *  The short form, for a table named in running prose rather than listed under it. No step
 *  prints one this way since the weather step went; kept as the pair to fateTableList. */
export function fateInlinePhrase(table) {
	return table.rows.map(r => `${fateRangeLabel(r)} ${r.label ?? fateRowText(r)}`).join(", ");
}

// ── A GM's own Die of Fate tables ─────────────────────────────────────────────
// The tables a GM writes: a trip's own (Plan an Expedition, `trip.plan.fateTables`,
// dialogs/expedition-plan.js) and the world's (the Die of Fate tables window, which replace the
// book's on every trip, utils/fate-table-sources.js). Both are lists of this one shape, so one
// editor (dialogs/fate-table-editor.js) and one normalizer serve both, and neither depends on the
// plan. Guarded by tests/dialogs/expedition-plan-core.test.js and fate-table-editor.test.js.
//
// A DIE OF FATE TABLE names its die (`die`, a d6 unless the GM picks another) and may stand in for a
// Foundry Roll Table (`rollTable`, its uuid), which then supplies the rows and the formula
// (utils/fate-table-sources.js).

/** What a GM's table can stand in for: a step's table, the weather, or anything else. */
export const PLAN_TABLE_USES = ["perilous", "camp", "weather", "other"];
/** The uses a Run step prints and rolls in place of the book's table (`fate` on the step). */
export const STEP_TABLE_USES = ["perilous", "camp"];

const fateDie = value => {
	const n = Number(value);
	return FATE_DICE.includes(n) ? n : DEFAULT_FATE_DIE;
};

function normalizeTableRow(raw) {
	const r = isObject(raw) ? raw : {};
	// Clamped to the LARGEST die (the site tables' MAX_ROW_SPAN, a d20), not the table's own: a GM
	// trying a d12 and going back to a d6 keeps the spans they wrote, and the step flags the faces
	// the smaller die never reaches.
	return { text: str(r.text), span: clampRowSpan(r.span ?? 1) };
}

export function normalizeFateTable(raw, index = 0) {
	const t = isObject(raw) ? raw : {};
	return {
		id:    rowId(t, "plan-table", index),
		use:   PLAN_TABLE_USES.includes(t.use) ? t.use : "other",
		title: str(t.title),
		die:   fateDie(t.die),
		rollTable: str(t.rollTable),
		rows:  asList(t.rows).map(normalizeTableRow),
	};
}

/** A list of tables (a plan's, or the world's) normalized, never throwing. */
export function normalizeFateTables(raw) {
	return asList(raw).map(normalizeFateTable);
}

/** `tables` with one table's field set to `value`. An unknown table, or the id, changes nothing. */
export function tablesWithField(tables, id, key, value) {
	return rowsWithField(normalizeFateTables(tables), normalizeFateTable, id, key, value);
}

/** The faces `from` to `to`, both included. */
export function faceRange(from, to) {
	return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
}

/** The rows with words in them, off a table its caller has already normalized. */
const textRows = t => t.rows.filter(r => !blank(r.text));

/** The faces a table's written rows cover against its die: `short` under it, `over` past it. */
export function tableCoverage(table) {
	const t = normalizeFateTable(table);
	const faces = textRows(t).reduce((sum, r) => sum + r.span, 0);
	return { faces, die: t.die, short: faces > 0 && faces < t.die, over: faces > t.die };
}

/**
 * The GM's table as a data/fate-tables.js table, or null with no written row. Rows take faces from
 * 1 down; a face past the die is dropped, and a table short of it stretches its last row. Tones
 * are the bare oracle's band for each row's first face (`fateToneFor`).
 *
 * Title and text are ESCAPED here, never by an option: `fateTableList` and `rollDieOfFate` render them
 * as trusted HTML, and these are the GM's typed words (tests/dialogs/expedition-run-sheet.test.js).
 */
export function fateTableFromPlan(table, { fallbackTitle = "" } = {}) {
	const t = normalizeFateTable(table);
	// Numbered as the editor labels them (numberTableRows), clipped to the die; the last row reaches it.
	const numbered = numberTableRows(textRows(t)).filter(r => r.from <= t.die);
	const rows = numbered.map((r, i) => {
		const last = i === numbered.length - 1 ? t.die : Math.min(t.die, r.to);
		return { faces: faceRange(r.from, last), tone: fateToneFor(r.from, t.die), text: escHtml(r.text) };
	});
	if (!rows.length) return null;
	return { key: `plan:${t.id}`, title: escHtml(t.title || fallbackTitle), formula: `1d${t.die}`, rows };
}

/** Whether a table has anything to roll: a written row, or a linked Roll Table. */
export function tableIsRollable(table) {
	const t = normalizeFateTable(table);
	return !!t.rollTable || textRows(t).length > 0;
}

/** A copy of `table` to start another from: everything but the id. */
export function tableCopy(table) {
	const { id: _id, ...rest } = normalizeFateTable(table);
	return { ...rest, rows: rest.rows.map(r => ({ ...r })) };
}

/**
 * A book table as rows to start a plan table from: one row per printed row, `span` its face count.
 * `toText` turns the book's trusted HTML (entities) into the plain text a box holds.
 */
export function seedRowsFromBook(table, toText = v => String(v ?? "")) {
	return asList(table?.rows).map(r => ({ text: toText(r.text ?? r.label ?? ""), span: clampRowSpan(r.faces?.length ?? 1) }));
}
