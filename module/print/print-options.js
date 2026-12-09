// The reader's print options and the values each may hold, in one place: settings.js registers
// the settings from them, print-document.js lays out only these, and the print window offers them.
// A new paper size is a value here, its @page in styles/stonetop-print.css, and its label in
// languages/en.json (`stonetop.settings.printPaper.<value>`).
//
// No imports: settings.js reads this at init.

// The FIRST value of each list is its default: the setting registers it, and a stored value the
// list no longer holds falls back to it.

/** Paper sizes the print stylesheet has a page for. */
export const PRINT_PAPERS = Object.freeze(["letter", "a4"]);
/** How what the CHARACTER wrote (`.stonetop-print-written`) is set, in the book's Caslon: italic as
 *  the book sets it, upright, or bold. Each is a `stonetop-print-doc--written-` body class. */
export const PRINT_WRITTEN_STYLES = Object.freeze(["italic", "upright", "bold"]);

/** A value's label key, as its setting registers it. */
export const printOptionLabel = (setting, value) => `stonetop.settings.${setting}.${value}`;

/** A setting's `choices`, each value to its label key. */
export const printChoices = (setting, values) => Object.fromEntries(values.map(value => [value, printOptionLabel(setting, value)]));
