// The coercers and the one row update the GM's stored lists share: a plan's waypoints and
// encounters (dialogs/expedition-plan.js) and the Die of Fate tables, a trip's and the world's
// (data/fate-tables.js).
//
// Pure and Foundry-free. One copy so the rules every such list keeps (a row's id never changes, a
// row stored without one gets a stand-in from its position) cannot drift between the two.
// Guarded by tests/dialogs/expedition-plan-core.test.js and tests/dialogs/fate-table-editor.test.js.

/** A stored string, or "" for anything else. */
export const str = value => (typeof value === "string" ? value : "");

/** A stored array, or [] for anything else. */
export const asList = value => (Array.isArray(value) ? value : []);

/** The row's own id, else a stand-in from its position: the same on every read. */
export const rowId = (raw, prefix, index) => (typeof raw?.id === "string" && raw.id ? raw.id : `${prefix}-${index}`);

/**
 * `rows` (already normalized) with one row's `key` set to `value` and that row normalized again.
 * An unknown id, or the key `id` itself, changes nothing.
 */
export function rowsWithField(rows, normalize, id, key, value) {
	if (key === "id") return rows;
	return rows.map((row, i) => (row.id === id ? normalize({ ...row, [key]: value }, i) : row));
}
