// The Die of Fate table editor: one list of GM tables (templates/dialogs/partials/expedition-plan-tables.hbs),
// drawn and wired the same in Plan an Expedition's "Die of Fate tables" step (a trip's own tables,
// dialogs/expedition-plan-steps.js) and the Die of Fate tables window (the world's, which replace the
// book's on every trip, dialogs/FateTablesWindow.js). Each host hands in how its list is stored:
// `mutate(transform, { render })`, `transform` a pure tables -> tables.
//
// A table names its die (d4 to d20) and its source: its own typed results, or a Foundry Roll Table,
// picked from the world's or dropped from the sidebar or a compendium. Linking one keeps the typed
// rows (the link is a field, not a replacement), so unlinking gives the GM back what they wrote.
//
// Guarded by tests/dialogs/fate-table-editor.test.js.

import {
	FATE_DICE, FATE_TABLES, PLAN_TABLE_USES, STEP_TABLE_USES,
	fateTableList, normalizeFateTables, tableCoverage, seedRowsFromBook, tablesWithField,
} from "../data/fate-tables.js";
import { resolveFateTable, resolvedTableFor, rollTableAt, worldRollTables } from "../utils/fate-table-sources.js";
import { numberTableRows } from "../sites/site-schema.js";
import { openSuggestionMenu } from "../utils/suggestion-menu.js";
import { wireCardDropZone } from "../utils/card-drop-zone.js";
import { htmlToPlainText, isBlankText as blank } from "../utils/strings.js";
import { format, localize } from "../utils/i18n.js";
import { warn } from "../utils/logger.js";

const K = "stonetop.expedition.plan.tables";
const t = key => localize(`${K}.${key}`);

/** A use's label ("A perilous leg"). */
export const fateUseLabel = use => t(`uses.${PLAN_TABLE_USES.includes(use) ? use : "other"}`);

/** What a table is called: its own title, else its use's label. */
export const fateTableTitle = table => (blank(table?.title) ? fateUseLabel(table?.use) : table.title);


/**
 * A new table for `use` ("perilous", "camp", "weather"): a copy of the book's; a blank one for null.
 * A blank one is "other" where the host offers it, else the host's first use: the world's window
 * offers only the steps' two, and an "other" table there would show as "A perilous leg" in a
 * select with no "other" option while no step ever rolled it.
 */
export function newFateTable(use = null, { uses = PLAN_TABLE_USES } = {}) {
	const book = use ? FATE_TABLES[use] : null;
	return book
		? { use, title: book.title, rows: seedRowsFromBook(book, htmlToPlainText) }
		: { use: uses.includes("other") ? "other" : (uses[0] ?? "other"), title: "", rows: [{ text: "", span: 1 }] };
}

/**
 * The editor's context.
 * @param {object[]} tables  the host's stored list
 * @param {object} [o]
 * @param {string[]} [o.uses]  the uses a table may be set to (the world's offers only the steps' two)
 * @param {string} [o.replacesKey]  where the "rolled in place of the book's" notes live, per use
 */
export async function fateTableEditorContext(tables, { uses = PLAN_TABLE_USES, replacesKey = "replaces" } = {}) {
	const list = normalizeFateTables(tables);
	// The table each step would roll from this list: the first of its use that resolves to something
	// to roll, as the step decides it (a dead Roll Table link with no rows typed is not one).
	const chosen = new Map((await Promise.all(STEP_TABLE_USES.map(async use => [use, (await resolvedTableFor(list, use))?.entry.id])))
		.filter(([, id]) => id));
	const rollTables = worldRollTables();
	return {
		tables: await Promise.all(list.map(async table => {
			const { table: rolled, link } = table.rollTable ? await resolveFateTable(table) : { table: null, link: null };
			const linked = !!link && !link.missing;
			// Labels for the rows the die reads (written ones); a blank row is skipped when rolled.
			const numbered = numberTableRows(table.rows.filter(r => !blank(r.text)));
			let at = 0;
			const rows = table.rows.map((r, index) => ({
				index,
				text: r.text,
				span: r.span,
				max:  table.die,
				roll: blank(r.text) ? "" : numbered[at++].roll,
			}));
			const cover = tableCoverage(table);
			// The roll column is as wide as its longest label ("13-20"), so a "1" sits beside its text.
			const rollCh = Math.max(1, ...rows.map(r => r.roll.length));
			const isStep = STEP_TABLE_USES.includes(table.use);
			const sources = rollTables.map(rt => ({ value: rt.uuid, label: rt.name, selected: rt.uuid === table.rollTable }));
			// A link to a compendium table (or one since deleted) is not among the world's: it keeps its own option.
			if (table.rollTable && !sources.some(s => s.selected)) {
				sources.unshift({ value: table.rollTable, label: link?.missing ? t("linkGoneOption") : (link?.name || table.rollTable), selected: true });
			}
			return {
				id:      table.id,
				title:   table.title,
				rows,
				rollCh,
				linked,
				linkMissing: !!link?.missing,
				link: linked ? {
					uuid:    link.uuid,
					// Printed escaped by the template, so the name goes in as typed.
					line:    format(`${K}.linked`, { name: link.name, formula: rolled?.formula ?? "" }),
					html:    rolled ? fateTableList(rolled) : "",
				} : null,
				uses:    uses.map(use => ({ value: use, label: fateUseLabel(use), selected: use === table.use })),
				dice:    FATE_DICE.map(n => ({ value: n, label: `d${n}`, selected: n === table.die })),
				die:     table.die,
				sources,
				short:   !linked && cover.short ? format(`${K}.short`, { n: cover.faces, die: cover.die }) : "",
				over:    !linked && cover.over ? format(`${K}.over`, { die: cover.die }) : "",
				replaces: isStep && chosen.get(table.use) === table.id ? t(`${replacesKey}.${table.use}`)
					: isStep && chosen.has(table.use) ? t("notUsed") : "",
			};
		})),
	};
}

/**
 * Wire the editor under `html` (jQuery, the host's own render). `mutate(transform, { render })`
 * stores the host's list; a typed field saves with no render so the caret stays.
 * @param {object} o
 * @param {(transform: (tables: object[]) => object[], opts?: {render?: boolean}) => Promise<any>} o.mutate
 * @param {string[]} [o.uses]  the uses a table may be set to, as handed to fateTableEditorContext
 * @param {string[]} [o.bookUses]  the book's tables offered as starting points under Add a table
 * @param {() => {value: string, label: string, table: object}[]} [o.extraStarts]  more starting points
 */
export function bindFateTableEditor(html, { mutate, uses = PLAN_TABLE_USES, bookUses = ["perilous", "camp", "weather"], extraStarts = () => [] }) {
	const idOf = el => el.closest("[data-plan-id]")?.dataset.planId;
	const fail = what => err => warn(`could not ${what}`, err);
	const save = (id, key, value, render = true) => mutate(list => tablesWithField(list, id, key, value), { render }).catch(fail("save the table"));

	html.on("change", ".stonetop-exp-plan-tfield", ev => save(idOf(ev.currentTarget), ev.currentTarget.dataset.planKey, ev.currentTarget.value, false));
	// Each of these changes what the editor says about the table, so it re-renders.
	html.on("change", ".stonetop-exp-plan-use", ev => save(idOf(ev.currentTarget), "use", ev.currentTarget.value));
	html.on("change", ".stonetop-exp-plan-die", ev => save(idOf(ev.currentTarget), "die", Number(ev.currentTarget.value)));
	html.on("change", ".stonetop-exp-plan-source", ev => save(idOf(ev.currentTarget), "rollTable", ev.currentTarget.value));

	// A table's rows have no ids: the edited row is written into the table's rows, whole.
	const withRows = (id, rowsOf) => list => {
		const table = list.find(tb => tb.id === id);
		return table ? tablesWithField(list, id, "rows", rowsOf(table.rows)) : list;
	};
	html.on("change", ".stonetop-exp-plan-trow", ev => {
		const el = ev.currentTarget;
		const index = Number(el.dataset.index);
		const key = el.dataset.planKey;
		const value = key === "span" ? Number(el.value) : el.value;
		mutate(withRows(idOf(el), rows => rows.map((r, i) => (i === index ? { ...r, [key]: value } : r))), { render: key === "span" })
			.catch(fail("save the table"));
	});
	html.on("click", ".stonetop-exp-plan-trow-add", ev => {
		mutate(withRows(idOf(ev.currentTarget), rows => [...rows, { text: "", span: 1 }])).catch(fail("add a result"));
	});
	html.on("click", ".stonetop-exp-plan-trow-remove", ev => {
		const index = Number(ev.currentTarget.dataset.index);
		mutate(withRows(idOf(ev.currentTarget), rows => rows.filter((_, i) => i !== index))).catch(fail("remove a result"));
	});
	html.on("click", ".stonetop-exp-plan-table-remove", ev => {
		const id = idOf(ev.currentTarget);
		mutate(list => list.filter(tb => tb.id !== id)).catch(fail("remove the table"));
	});
	html.on("click", ".stonetop-exp-plan-rolltable-open", async ev => {
		(await rollTableAt(ev.currentTarget.dataset.uuid))?.sheet?.render(true);
	});

	const add = table => mutate(list => [...list, { ...table, id: foundry.utils.randomID() }]).catch(fail("add a table"));
	html.on("click", ".stonetop-exp-plan-table-add", ev => {
		const extra = extraStarts();
		openSuggestionMenu(ev.currentTarget, {
			heading:    t("menuTitle"),
			blankLabel: t("blank"),
			items:      [
				...bookUses.map(use => ({ value: `book:${use}`, label: format(`${K}.fromBook`, { title: FATE_TABLES[use].title }) })),
				...extra.map(s => ({ value: s.value, label: s.label })),
			],
			onPick: value => {
				if (!value) return add(newFateTable(null, { uses }));
				if (value.startsWith("book:")) return add(newFateTable(value.slice(5)));
				const start = extra.find(s => s.value === value);
				if (start) add(start.table);
			},
		});
	});

	// A Roll Table dropped anywhere on a table links it.
	for (const el of html[0]?.querySelectorAll?.(".stonetop-exp-plan-table[data-plan-id]") ?? []) {
		wireCardDropZone(el, "RollTable", data => {
			if (data?.uuid) return mutate(list => tablesWithField(list, el.dataset.planId, "rollTable", data.uuid));
		});
	}
}
