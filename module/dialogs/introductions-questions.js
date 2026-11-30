// ── Character Introductions: the GM's own question lists ─────────────────────────
// A GM can reword, remove and add a book playbook's "Bonds & ties" (step4) and "Asking the others"
// (step6) questions. Stored in the world setting `introductionsQuestions`:
//
//   { "<book playbook slug>": { step4?: Entry[], step6?: Entry[] } }
//   Entry, by position:
//     null                               the book's own question at this index, as shipped
//     { text }                           the GM's wording (a reworded book question, or an added one)
//     { removed: true }                  a removed slot with no wording of its own (older saves, or an
//                                        unreadable slot past the book)
//     { text, removed: true }            a removed question that last read as `text`
//
// The narration rounds' prompts are stored the same way: a playbook's "Your place in Stonetop" as
// its `step3`, and the table's under NARRATION_KEY as `r1`, `r2` (each a list of one, where removed
// means nothing: blank is the book's) and `added`, the GM's own prompts, a list with no book half.
//
// ⚠ A QUESTION'S INDEX IS ITS IDENTITY. A recorded answer stores `q` (the index), never the text, and
// the dialog, the Chronicle (qaSourceKey) and the relationship map all resolve it by position. So a
// list never reorders or splices: removing leaves a tombstone holding the text answers were given
// to, adding appends. Guarded by tests/dialogs/introductions-questions.test.js.
//
// Pure: no Foundry. Custom text is plain and escaped here on its way to HTML; book text is trusted HTML.

import { escHtml, decodeEntities, clipText } from "../utils/strings.js";

export const INTRO_QUESTION_STEPS = Object.freeze(["step4", "step6"]);
export const MAX_LIVE_QUESTIONS = 8;
export const MAX_QUESTION_CHARS = 200;
// The narration prompts run longer than a question does.
export const MAX_PROMPT_CHARS = 400;

/** The table-wide narration prompts' key in the setting; never a playbook slug. */
export const NARRATION_KEY = "narration";
/** The lists of exactly one: reworded, never removed. */
export const SINGLE_PROMPT_STEPS = Object.freeze(["r1", "r2", "step3"]);
/** Is this a narration prompt's list rather than a step's questions? */
export const isPromptStep = (stepKey) => stepKey === "added" || SINGLE_PROMPT_STEPS.includes(stepKey);
export const maxCharsFor = (stepKey) => (isPromptStep(stepKey) ? MAX_PROMPT_CHARS : MAX_QUESTION_CHARS);

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// Whitespace collapsed and clipped, but NOT tag-stripped: GM text is plain and escaped on its way to
// HTML, so "<your rock>" is words to keep. Book HTML loses its tags in bookQuestionText instead.
const clean = (text, max = MAX_QUESTION_CHARS) => clipText(String(text ?? "").replace(/\s+/g, " ").trim(), max);

/** A book question as the editor shows it and as a row's text is compared against it. */
export function bookQuestionText(html) {
	return clean(decodeEntities(String(html ?? "").replace(/<[^>]*>/g, "")), MAX_PROMPT_CHARS);
}

/**
 * One step's stored list made safe to read, or null for "the book's". `shippedCount` is the book
 * list's length. A slot beyond the book without text (a hand edit, a partial write) reads as a
 * removed question: its index stays taken, so the next added question cannot inherit its answers,
 * and the readable slots around it are kept rather than the whole step falling back to the book.
 */
export function sanitiseEntries(raw, shippedCount, max = MAX_QUESTION_CHARS) {
	if (!Array.isArray(raw)) return null;
	const out = [];
	const length = Math.max(raw.length, shippedCount);
	for (let i = 0; i < length; i++) {
		const el = raw[i];
		const text = isPlainObject(el) && typeof el.text === "string" ? clean(el.text, max) : "";
		const removed = (isPlainObject(el) && el.removed === true) || (i >= shippedCount && !text);
		if (!text && !removed) { out.push(null); continue; }
		const entry = {};
		if (text) entry.text = text;
		if (removed) entry.removed = true;
		out.push(entry);
	}
	if (out.length === shippedCount && out.every((e) => e === null)) return null;
	return out;
}

/** One list of the setting by its key, sanitised as that list needs, or null for the book's. */
export function storedStep(overrides, owner, stepKey, shippedCount) {
	const own = overrides?.[owner];
	if (!isPlainObject(own)) return null;
	const entries = sanitiseEntries(own[stepKey], shippedCount, maxCharsFor(stepKey));
	if (!SINGLE_PROMPT_STEPS.includes(stepKey)) return entries;
	const text = entries?.[0]?.text;
	return text ? [{ text }] : null;
}

/**
 * One step as the readers need it. `html` holds every index, removed ones INCLUDED (answers still
 * resolve through them); `live` the indexes still offered, ascending. With no entries `html` IS
 * `shipped` (same reference), so a world that never edited reads exactly what it always did.
 */
export function resolveStep(shipped, entries) {
	if (!entries) return { html: shipped, live: shipped.map((_, i) => i) };
	const html = [];
	const live = [];
	const length = Math.max(entries.length, shipped.length);
	for (let i = 0; i < length; i++) {
		const entry = entries[i] ?? null;
		html.push(entry?.text ? escHtml(entry.text) : shipped[i] ?? "");
		if (!entry?.removed) live.push(i);
	}
	return { html, live };
}

/** The live questions as the editor shows them: [{ index, text }], text plain. */
export function editorRows(shipped, entries) {
	const rows = [];
	const length = Math.max(entries?.length ?? 0, shipped.length);
	for (let i = 0; i < length; i++) {
		const entry = entries?.[i] ?? null;
		if (entry?.removed) continue;
		rows.push({ index: i, text: entry?.text ?? bookQuestionText(shipped[i]) });
	}
	return rows;
}

/**
 * A tombstone for an entry: it keeps the wording answers were given to. For a book question still
 * as shipped that is the book's text, written down now, so a later release rewording that slot
 * does not move old answers under the new words. `bookText` is "" past the book.
 */
function tombstone(entry, bookText = "") {
	const text = entry?.text || bookText;
	return text ? { text, removed: true } : { removed: true };
}

/** All-null at the book's length is the book: stored as nothing. */
function orBook(list, shippedCount) {
	return list.length === shippedCount && list.every((e) => e === null) ? null : list;
}

/**
 * The stored list after an edit, or null when it comes out equal to the book. `rows` are the
 * editor's rows in order, `{ index: <int> | null, text }` (null index = a new question).
 *   - a stored index missing from `rows`, or present with blank text: tombstoned
 *   - an already-removed index absent from `rows` stays exactly as stored; present with text (the
 *     editor's Restore puts the book's four back), it is live again
 *   - a book index whose text equals the book's: null, so a later release's rewording reaches it
 *   - new rows with text are appended in row order; blank ones are dropped; new rows past
 *     MAX_LIVE_QUESTIONS live are dropped (stored ones never are)
 */
export function applyEdits(shipped, entries, rows, max = MAX_QUESTION_CHARS) {
	const length = Math.max(entries?.length ?? 0, shipped.length);
	const byIndex = new Map();
	const added = [];
	for (const row of rows ?? []) {
		const text = clean(row?.text, max);
		const index = row?.index;
		if (Number.isInteger(index) && index >= 0 && index < length) {
			if (!byIndex.has(index)) byIndex.set(index, text);
		} else if (text) {
			added.push(text);
		}
	}
	const out = [];
	for (let i = 0; i < length; i++) {
		const stored = entries?.[i] ?? null;
		const text = byIndex.get(i);
		if (!text) {
			out.push(stored?.removed ? { ...stored } : tombstone(stored, i < shipped.length ? bookQuestionText(shipped[i]) : ""));
			continue;
		}
		if (i < shipped.length && text === bookQuestionText(shipped[i])) out.push(null);
		else out.push({ text });
	}
	let liveCount = out.filter((e) => !e?.removed).length;
	for (const text of added) {
		if (liveCount >= MAX_LIVE_QUESTIONS) break;
		out.push({ text });
		liveCount++;
	}
	return orBook(out, shipped.length);
}

/**
 * How many rows must go before applyEdits would keep every new one: 0 when they all fit. Only new
 * rows can be over (two GMs' additions merged by rebaseRows); stored ones are never dropped.
 */
export function newRowsOverCap(rows) {
	const typed = (rows ?? []).filter((row) => clean(row?.text));
	const fresh = typed.filter((row) => !Number.isInteger(row.index)).length;
	return Math.min(fresh, Math.max(0, typed.length - MAX_LIVE_QUESTIONS));
}

/** applyEdits for one list of the setting by its key: a single prompt left blank is the book's. */
export function applyStepEdits(stepKey, shipped, entries, rows) {
	const given = SINGLE_PROMPT_STEPS.includes(stepKey)
		? [{ index: 0, text: clean(rows?.[0]?.text, MAX_PROMPT_CHARS) || bookQuestionText(shipped[0]) }]
		: rows;
	return applyEdits(shipped, entries, given, maxCharsFor(stepKey));
}

/**
 * An editor's working rows moved onto a list another GM saved while they were being edited.
 * `base` is the rows the work was built from, `work` the rows as edited here, `incoming` the rows
 * of the newly saved list (all `{ index, text }`, editorRows' shape; `work` rows keep any other
 * fields). Without this, the save would apply rows judged against the OLD list to the new one, and
 * applyEdits would tombstone the other GM's additions and bring back their removals.
 *   - a row this GM changed (or brought back with Restore) keeps their text, even if removed there
 *   - a row left alone here takes the other save's text, or goes if the other save removed it
 *   - a question the other save added or brought back is added here, in index order
 *   - one removed here stays removed; new rows (index null) stay at the end
 */
export function rebaseRows(base, work, incoming) {
	const baseText = new Map(base.map((row) => [row.index, row.text]));
	const incomingText = new Map(incoming.map((row) => [row.index, row.text]));
	const out = [];
	for (const row of work) {
		if (!Number.isInteger(row.index)) { out.push(row); continue; }
		const changedHere = !baseText.has(row.index) || row.text !== baseText.get(row.index);
		if (changedHere) out.push(row);
		else if (incomingText.has(row.index)) out.push({ ...row, text: incomingText.get(row.index) });
	}
	const inWork = new Set(work.map((row) => row.index));
	for (const row of incoming) {
		if (baseText.has(row.index) || inWork.has(row.index)) continue;
		const at = out.findIndex((r) => !Number.isInteger(r.index) || r.index > row.index);
		out.splice(at < 0 ? out.length : at, 0, { ...row });
	}
	return out;
}

/** Does a reader see anything but the book's questions (a live rewording, a removal, an addition)? */
export function isCustomised(shipped, entries) {
	if (!entries) return false;
	return entries.some((entry, i) => {
		if (!entry) return false;
		if (i >= shipped.length) return !entry.removed;
		return entry.removed || (!!entry.text && entry.text !== bookQuestionText(shipped[i]));
	});
}
