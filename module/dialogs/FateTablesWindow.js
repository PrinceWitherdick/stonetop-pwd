// The world's Die of Fate tables: the GM's own tables for a perilous leg and for the night they Make
// Camp, rolled on every expedition in place of the book's (Book I pp.323, 334). A trip planned with
// a table of its own still rolls that one (utils/fate-table-sources.js `stepFateTable`).
//
// Here so a GM using a supplement's wider tables (a d12 perilous table, a Roll Table imported from
// a module) sets it up ONCE, rather than retyping it into every trip's plan.
//
// The editor is Plan an Expedition's own (dialogs/fate-table-editor.js), and the window wears
// `.stonetop-cs-host`, the editor rules' scope, so it is drawn by the same rules rather than a copy.
// It saves as it goes, like the wizard: a typed field on change with no render, anything structural
// with one. Opened from the GM Toolkit's Expeditions tab, the tables step of Plan an Expedition, and
// the system's settings. GM only: the tables are a world setting.
//
// Guarded by tests/dialogs/fate-table-editor.test.js.

import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { openOrFocus } from "../utils/open-or-focus.js";
import { findOpenApp, redrawWhenFree } from "../utils/open-windows.js";
import { STEP_TABLE_USES } from "../data/fate-tables.js";
import { bindFateTableEditor, fateTableEditorContext } from "./fate-table-editor.js";
import { settledWorldFateTables, writeWorldFateTables } from "../utils/fate-table-sources.js";
import { localize } from "../utils/i18n.js";

const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/fate-tables.hbs";
const WINDOW_ID = "stonetop-fate-tables";

export class FateTablesWindow extends StonetopDialog {
	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			id: WINDOW_ID,
			classes: ["stonetop", "stonetop-spring-dialog", "stonetop-cs-host", "stonetop-fate-tables-window"],
			template: TEMPLATE,
			title: localize("stonetop.fateTables.title"),
			width: 560,
			height: "auto",
			resizable: true,
		});
	}

	/**
	 * Another GM's write (or a settings import) arrived. Our own needs nothing: a typed field is
	 * already on screen, and a structural edit renders itself. Waits for a box being typed in to
	 * let go, as the expedition window does, so the redraw does not take the words with it.
	 */
	static onChanged(userId) {
		const open = findOpenApp(w => w.id === WINDOW_ID);
		if (!open?.rendered || (userId && userId === game.user?.id)) return;
		redrawWhenFree(open);
	}

	async getData() {
		return {
			// Settled: a redraw waiting on a blur can run while this window's own save is in flight.
			tables: await fateTableEditorContext(await settledWorldFateTables(), { uses: STEP_TABLE_USES, replacesKey: "replacesWorld" }),
		};
	}

	activateListeners(html) {
		super.activateListeners(html);
		bindFateTableEditor(html, {
			mutate: async (transform, { render = true } = {}) => {
				await writeWorldFateTables(transform);
				if (render) this.render(false);
			},
			uses:     STEP_TABLE_USES,
			bookUses: STEP_TABLE_USES,
		});
	}
}

/** Open the window, or bring it forward. GM only. */
export function openFateTablesWindow() {
	if (!game.user?.isGM) {
		ui.notifications?.warn?.(localize("stonetop.fateTables.gmOnly"));
		return null;
	}
	return openOrFocus(WINDOW_ID, () => new FateTablesWindow().render(true));
}

/**
 * Every Roll Table event that can change what a window printing a Die of Fate table shows: a linked
 * table deleted, renamed or given a new formula, its results edited, or a table added to or taken
 * from the "Results from" list. Fired for compendium tables too.
 */
export const ROLL_TABLE_HOOKS = Object.freeze([
	"createRollTable", "updateRollTable", "deleteRollTable",
	"createTableResult", "updateTableResult", "deleteTableResult",
]);

/**
 * Redraw the windows that print a Die of Fate table when a Roll Table changes.
 *
 * A linked Roll Table is read at roll time and never copied, so nothing in the world tables setting
 * moves when one is deleted: without this an open window went on printing a deleted table's results
 * until something else redrew it. Through `game.stonetop.onWorldFateTables`, the same redraw a
 * settings change takes, which skips windows that are shut and waits for a box being typed in.
 * Settled for `wait` ms first, since editing a table's results fires one event per result. A draw that
 * only marks a result drawn (a table drawn without replacement) changes no printed row, so it is skipped:
 * otherwise every name or loot draw rebuilt the open Expedition window. The server adds `_stats` (the time of
 * the write) to every update, a draw's included, so that key says nothing either.
 * Guarded by tests/dialogs/fate-table-editor.test.js.
 *
 * @returns {Function} The handler, for tests.
 */
export function redrawOnRollTableChanges(hooks = globalThis.Hooks, wait = 100) {
	const settled = foundry.utils.debounce(() => globalThis.game?.stonetop?.onWorldFateTables?.(), wait);
	const redraw = (_doc, changes) => {
		if (changes && Object.keys(changes).every(k => k === "_id" || k === "_stats" || k === "drawn")) return;
		settled();
	};
	for (const hook of ROLL_TABLE_HOOKS) hooks?.on?.(hook, redraw);
	return redraw;
}
