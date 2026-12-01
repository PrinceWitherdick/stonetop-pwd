// "Introduction Questions": the GM rewords, removes and adds a book playbook's "Bonds & ties" and
// "Asking the others" questions and the narration rounds' prompts for this world, and adds prompts. The stored shape, and why a list never reorders,
// are in introductions-questions.js; this window only edits rows and hands them to applyEdits.
//
// A left rail shows one owner's lists at a time: the table's, then each book playbook's. The window
// keeps one height, so it does not jump as the pages change, and the page column scrolls.
//
// GM only. A homebrew playbook's questions are edited in the Playbook Builder instead, so the
// rail offers book playbooks alone.

import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { findOpenApp } from "../utils/open-windows.js";
import { setRailCount } from "../utils/guide-rail.js";
import { setSetting } from "../settings.js";
import { SHIPPED_PLAYBOOKS, isShippedPlaybookSlug, homebrewPlaybooks } from "../playbooks/playbook-catalog.js";
import { INTRO_PLAYBOOK_DATA, NARRATION_PROMPTS, introQuestionOverrides } from "./introductions-data.js";
import {
	INTRO_QUESTION_STEPS, MAX_LIVE_QUESTIONS, NARRATION_KEY, SINGLE_PROMPT_STEPS,
	storedStep, editorRows, applyStepEdits, isCustomised, rebaseRows, newRowsOverCap, bookQuestionText, isPromptStep, maxCharsFor,
} from "./introductions-questions.js";

// A plain literal, not built from SYSTEM_ID: the precache map in stonetop.js is checked against
// the source by finding this PATH in it (see IntroMatchDialog).
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/intro-questions.hbs";

// `number` is the step's own in each playbook's printed Introductions, so a GM can match the two.
// The book's 5 and 7 are "Go around again" on 4 and 6, whose hints say so; `added` is not in it.
const STEP_COPY = Object.freeze({
	r1: { number: 1, title: "Introduce yourself", hint: "The first turn around the table." },
	r2: { number: 2, title: "Possessions & contribution", hint: "The second turn around the table." },
	added: { title: "Your own prompts", hint: "Each one is another turn around the table, before Bonds & ties. Everyone's answers go in the Chronicle." },
	step3: { number: 3, title: "Your place in Stonetop", hint: "The third turn around the table. It reads \"On your third turn, …\", then these words." },
	step4: { number: 4, title: "Bonds & ties", hint: "Each player answers these about people in Stonetop (again at step 5)." },
	step6: { number: 6, title: "Asking the others", hint: "Each player asks these of the other player characters (again at step 7)." },
});

// Each rail entry's glyph (Font Awesome).
const RAIL_ICONS = Object.freeze({
	[NARRATION_KEY]:     "fa-users",
	"the-blessed":       "fa-leaf",
	"the-fox":           "fa-mask",
	"the-heavy":         "fa-hand-fist",
	"the-judge":         "fa-scale-balanced",
	"the-lightbearer":   "fa-sun",
	"the-marshal":       "fa-flag",
	"the-ranger":        "fa-paw",
	"the-seeker":        "fa-book-open",
	"the-would-be-hero": "fa-star",
});

/** The book playbooks the introductions have questions for, in the catalog's order. */
const bookPlaybooks = () => SHIPPED_PLAYBOOKS.filter(p => INTRO_PLAYBOOK_DATA[p.slug]);

// Who each list belongs to: the table (NARRATION_KEY), or one playbook. One rail entry each.
const NARRATION_STEPS = Object.freeze(["r1", "r2", "added"]);
const PLAYBOOK_STEPS = Object.freeze(["step3", ...INTRO_QUESTION_STEPS]);
const stepsOf = (owner) => (owner === NARRATION_KEY ? NARRATION_STEPS : PLAYBOOK_STEPS);
/** The page a slug is asked for on: a book playbook's own, else the table's. */
const pageFor = (slug) => (isBookSlug(slug) ? slug : NARRATION_KEY);

// A page changed here, as the rail says it.
const EDITED = "edited";
const EDITED_TIP = "Not as the book prints it";

const MAIN_COLUMN = ".stonetop-intro-questions-main";
const RAIL = ".stonetop-intro-questions-split > .stonetop-guide-toc";

/** The book's own list behind a step, as an array: a prompt is a list of one, `added` of none. */
function shippedFor(owner, stepKey) {
	if (stepKey === "added") return [];
	const own = owner === NARRATION_KEY ? NARRATION_PROMPTS[stepKey] : INTRO_PLAYBOOK_DATA[owner][stepKey];
	return Array.isArray(own) ? own : [own];
}

const isBookSlug = (slug) => isShippedPlaybookSlug(slug) && !!INTRO_PLAYBOOK_DATA[slug];

const rowsKey = (rows) => JSON.stringify(rows.map(row => [row.index, row.text]));

/** One step's stored entries, sanitised, or null for the book's. */
function storedEntries(overrides, slug, stepKey) {
	return storedStep(overrides, slug, stepKey, shippedFor(slug, stepKey).length);
}

export class IntroQuestionsDialog extends StonetopDialog {
	constructor(options = {}) {
		super(options);
		// The rail entry on screen.
		this._owner = pageFor(options.owner);
		this._work = {};
		// The rows each step was built from, as [[index, text]] JSON: what "touched" is judged by
		// (see _isTouched), for the save, the close guard and a refresh from another GM's save.
		this._base = {};
		this._newRowCount = 0;
		this._focusAfterRender = null;
		this._revealFocus = false;
		// While this window's own save is in flight (see _onSettingChanged).
		this._saving = false;
		this._missedChange = false;
		// An input method is mid-word in one of the fields, and a redraw waits for it (see _onSettingChanged).
		this._composing = false;
		this._redrawOwed = false;
	}

	/** Open the editor (one at a time), on `slug`'s page when it is a book playbook, else the table's. GM only. */
	static open({ slug = null } = {}) {
		if (!game.user?.isGM) {
			ui.notifications?.warn("Only the GM can change the introduction questions.");
			return null;
		}
		const existing = findOpenApp(w => w instanceof IntroQuestionsDialog);
		if (existing) {
			const page = pageFor(slug);
			if (page !== existing._owner) {
				existing._owner = page;
				existing.render(false);
			}
			// bringToTop only restacks a minimized window.
			if (existing._minimized) existing.maximize?.();
			existing.bringToTop?.();
			return existing;
		}
		return new IntroQuestionsDialog({ owner: slug }).render(true);
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			id:        "stonetop-intro-questions",
			classes:   ["stonetop", "stonetop-intro-questions-app"],
			template:  TEMPLATE,
			width:     780,
			height:    710,
			resizable: true,
			title:     "Introduction Questions",
		});
	}

	get _keptScrollSelector() { return [MAIN_COLUMN, RAIL]; }
	get _keptPlaceKey() { return this._owner; }
	get _focusKeyAttribute() { return "data-iq-focus"; }

	/** The working rows for a playbook, built from the saved setting the first time it is shown. */
	_rowsFor(slug, overrides = introQuestionOverrides()) {
		if (!this._work[slug]) {
			this._work[slug] = {};
			this._base[slug] = {};
			for (const stepKey of stepsOf(slug)) this._buildStep(slug, stepKey, overrides);
		}
		return this._work[slug];
	}

	/** One step's rows afresh from `overrides`, and the baseline they are judged against. */
	_buildStep(slug, stepKey, overrides) {
		const rows = editorRows(shippedFor(slug, stepKey), storedEntries(overrides, slug, stepKey))
			.map(row => ({ ...row, key: `${stepKey}:${row.index}` }));
		this._work[slug][stepKey] = rows;
		this._base[slug][stepKey] = rowsKey(rows);
	}

	/** Has the GM changed this step's rows here since they were built? */
	_isTouched(slug, stepKey) {
		const rows = this._work[slug]?.[stepKey];
		return !!rows && rowsKey(rows) !== this._base[slug]?.[stepKey];
	}

	/**
	 * Another GM saved (the setting's onChange). Every step not touched here is rebuilt from the
	 * new value, so this window neither shows nor, on save, writes back what was replaced. A
	 * touched step keeps this GM's changes moved onto the new value (rebaseRows), and is judged
	 * against it from now on, so the save keeps the other GM's additions and removals too.
	 *
	 * NOT FOR THIS WINDOW'S OWN SAVE, whose onChange runs before _save has closed the window: the
	 * merge would add each new question, now indexed, beside its unsaved copy. A change that lands
	 * meanwhile is merged only if the save then fails.
	 *
	 * The redraw waits for an input method to finish its word: a fresh field drops one half-composed.
	 */
	_onSettingChanged() {
		if (this._saving) { this._missedChange = true; return; }
		const overrides = introQuestionOverrides();
		for (const slug of Object.keys(this._work)) {
			for (const stepKey of stepsOf(slug)) {
				if (!this._isTouched(slug, stepKey)) this._buildStep(slug, stepKey, overrides);
				else this._rebaseStep(slug, stepKey, overrides);
			}
		}
		if (this._composing) this._redrawOwed = true;
		else if (this.rendered) this.render(false);
	}

	/** A touched step's rows moved onto `overrides`, which becomes their baseline. */
	_rebaseStep(slug, stepKey, overrides) {
		const base = JSON.parse(this._base[slug][stepKey]).map(([index, text]) => ({ index, text }));
		const incoming = editorRows(shippedFor(slug, stepKey), storedEntries(overrides, slug, stepKey));
		this._work[slug][stepKey] = rebaseRows(base, this._work[slug][stepKey], incoming)
			.map(row => (row.key ? row : { ...row, key: `${stepKey}:${row.index}` }));
		this._base[slug][stepKey] = rowsKey(incoming);
	}

	/** The introductionsQuestions onChange, on every client: an open editor refreshes. */
	static onSettingChanged() {
		findOpenApp(w => w instanceof IntroQuestionsDialog)?._onSettingChanged();
	}

	/**
	 * Would this step read as anything but the book's, saved or with the unsaved rows applied? Judged
	 * on the resulting entries: a stored list can hold tombstones, so "something is stored" alone does
	 * not mean a reader sees anything but the book's questions.
	 */
	_isStepEdited(slug, stepKey, overrides) {
		const shipped = shippedFor(slug, stepKey);
		const stored = storedEntries(overrides, slug, stepKey);
		const rows = this._work[slug]?.[stepKey];
		return isCustomised(shipped, rows ? applyStepEdits(stepKey, shipped, stored, rows) : stored);
	}

	_isEdited(slug, overrides) {
		return stepsOf(slug).some(stepKey => this._isStepEdited(slug, stepKey, overrides));
	}

	/** Typing redraws nothing, so the page's "edited" mark and the step's Restore are kept true in place. */
	_syncEditedMarks(root, stepKey) {
		const overrides = introQuestionOverrides();
		const tab = root.querySelector(`.stonetop-intro-questions-tab[data-tab="${this._owner}"]`);
		if (tab) setRailCount(tab, this._isEdited(this._owner, overrides) ? EDITED : "", EDITED_TIP);
		const restore = root.querySelector(`[data-step-key="${stepKey}"] .stonetop-intro-questions-restore`);
		if (restore) restore.hidden = !this._isStepEdited(this._owner, stepKey, overrides);
	}

	/** One owner's lists as the template draws them. */
	_stepsData(owner, overrides) {
		const work = this._rowsFor(owner, overrides);
		return stepsOf(owner).map(stepKey => {
			const shipped = shippedFor(owner, stepKey);
			const { number, title, hint } = STEP_COPY[stepKey];
			const rows = work[stepKey];
			const isSingle = SINGLE_PROMPT_STEPS.includes(stepKey);
			const noun = isPromptStep(stepKey) ? "prompt" : "question";
			return {
				key: stepKey,
				number,
				title,
				hint,
				isSingle,
				maxChars:     maxCharsFor(stepKey),
				rows: rows.map((row, i) => ({
					key:         row.key,
					text:        row.text,
					label:       isSingle ? title : `${title}, ${noun} ${i + 1}`,
					removeLabel: `Remove ${title} ${noun} ${i + 1}`,
					removeTip:   `Remove this ${noun}`,
					// Cleared, a book prompt goes back to the book's, so that is what the empty field shows.
					placeholder: isSingle ? bookQuestionText(shipped[0]) : "",
				})),
				isEmpty:      rows.length === 0,
				emptyNote:    stepKey === "added" ? "" : "No questions: characters with this playbook sit this step out.",
				isFull:       rows.length >= MAX_LIVE_QUESTIONS,
				fullTooltip:  stepKey === "added" ? `You can add up to ${MAX_LIVE_QUESTIONS} prompts` : `A step holds up to ${MAX_LIVE_QUESTIONS} questions`,
				addLabel:     `Add a ${noun}`,
				canRestore:   stepKey !== "added", // which has no book to go back to
				isCustomised: this._isStepEdited(owner, stepKey, overrides),
				restoreLabel: isSingle ? "Restore the book's prompt" : "Restore the book's questions",
			};
		});
	}

	getData() {
		const overrides = introQuestionOverrides();
		const owner = this._owner;
		const tabs = [{ slug: NARRATION_KEY, name: "Everyone" }, ...bookPlaybooks()].map(({ slug, name }) => {
			return {
				key:      slug,
				title:    name,
				icon:     RAIL_ICONS[slug],
				count:    this._isEdited(slug, overrides) ? EDITED : "",
				countTip: EDITED_TIP,
				selected: slug === owner,
			};
		});
		const { title, icon } = tabs.find(tab => tab.selected);
		const isTable = owner === NARRATION_KEY;
		let hasHomebrew = false;
		try { hasHomebrew = homebrewPlaybooks().length > 0; } catch { hasHomebrew = false; }
		return {
			tabs,
			page: {
				title,
				icon,
				sub:   isTable ? "Asked of every character at the table." : "Asked of every character with this playbook in this world.",
				steps: this._stepsData(owner, overrides),
			},
			showHomebrewNote: isTable && hasHomebrew,
		};
	}

	/** The working row a control on the page names, with the list it is in. */
	_findRow(key) {
		for (const list of Object.values(this._work[this._owner] ?? {})) {
			const at = list.findIndex(row => row.key === key);
			if (at >= 0) return { list, at, row: list[at] };
		}
		return null;
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];
		this._composing = false;
		this._redrawOwed = false;
		root.addEventListener("compositionstart", () => { this._composing = true; });
		root.addEventListener("compositionend", () => {
			this._composing = false;
			if (!this._redrawOwed) return;
			this._redrawOwed = false;
			if (this.rendered) this.render(false);
		});
		root.querySelectorAll(".stonetop-intro-questions-tab").forEach(button => {
			button.addEventListener("click", () => {
				if (button.dataset.tab === this._owner) return;
				this._owner = button.dataset.tab;
				this._focusAfterRender = button.dataset.iqFocus;
				// Scrolled to, in a window too short to show the whole rail.
				this._revealFocus = true;
				this.render(false);
			});
		});
		root.querySelectorAll("input[data-row-key], textarea[data-row-key]").forEach(input => {
			input.addEventListener("input", () => {
				const found = this._findRow(input.dataset.rowKey);
				if (!found) return;
				found.row.text = input.value;
				this._syncEditedMarks(root, input.closest("[data-step-key]")?.dataset.stepKey);
			});
		});
		root.querySelectorAll(".stonetop-intro-questions-remove").forEach(button => {
			button.addEventListener("click", () => {
				const found = this._findRow(button.dataset.rowKey);
				if (!found) return;
				// Out of the rows is all it takes: applyEdits tombstones a stored index it does not see.
				found.list.splice(found.at, 1);
				// The pressed button goes with its row: the keyboard moves to the row that took its
				// place, else the one above, else Add.
				const near = found.list[found.at] ?? found.list[found.at - 1];
				const stepKey = button.closest("[data-step-key]")?.dataset.stepKey;
				this._focusAfterRender = near ? `remove:${near.key}` : `add:${stepKey}`;
				this.render(false);
			});
		});
		root.querySelectorAll(".stonetop-intro-questions-add").forEach(button => {
			button.addEventListener("click", () => {
				const stepKey = button.closest("[data-step-key]")?.dataset.stepKey;
				const list = this._work[this._owner]?.[stepKey];
				if (!list || list.length >= MAX_LIVE_QUESTIONS) return;
				const key = `${stepKey}:new-${++this._newRowCount}`;
				list.push({ index: null, text: "", key });
				this._focusAfterRender = key;
				this._revealFocus = true;
				this.render(false);
			});
		});
		root.querySelectorAll(".stonetop-intro-questions-restore").forEach(button => {
			button.addEventListener("click", () => {
				const stepKey = button.closest("[data-step-key]")?.dataset.stepKey;
				const work = this._work[this._owner];
				if (!work?.[stepKey]) return;
				// The book's rows in place of the working ones. An added question is left out, so
				// applyEdits tombstones it at save; a removed book one comes back.
				work[stepKey] = editorRows(shippedFor(this._owner, stepKey), null)
					.map(row => ({ ...row, key: `${stepKey}:${row.index}` }));
				// Restore itself goes once the list is the book's.
				this._focusAfterRender = SINGLE_PROMPT_STEPS.includes(stepKey) ? work[stepKey][0].key : `add:${stepKey}`;
				this.render(false);
			});
		});
		// A failed save is logged and announced in _save, and the guard gives the button back.
		root.querySelector(".stonetop-intro-questions-save")?.addEventListener("click", ev => {
			this._guardBusy(ev, () => this._save()).catch(() => {});
		});
	}

	// A new question's field takes the keyboard, and so does the rail entry just pressed, and whatever
	// stands in for a control that its own press removed (which must not move the column the reader
	// was kept in). After the base render, whose place-keeping would otherwise hand it back to the
	// Add button, or on a new page let it go.
	//
	// The rail is the same on every page, so it stays where it was scrolled to when the page turns;
	// the base lets every column go then.
	async _render(force, options) {
		const rail = () => this.element?.[0]?.querySelector(RAIL);
		const turned = this._drawnPlaceKey !== undefined && this._drawnPlaceKey !== this._owner;
		const top = (turned && rail()?.scrollTop) || 0;
		await super._render(force, options);
		if (top && rail()) rail().scrollTop = top;
		const key = this._focusAfterRender;
		if (!key) return;
		this._focusAfterRender = null;
		const reveal = this._revealFocus;
		this._revealFocus = false;
		const control = [...(this.element?.[0]?.querySelectorAll("[data-iq-focus]") ?? [])].find(el => el.dataset.iqFocus === key);
		control?.focus({ preventScroll: !reveal });
	}

	/**
	 * The next setting value: the setting as it is NOW (another GM may have saved since this window
	 * opened), with only the steps TOUCHED here applied. An untouched step is left exactly as
	 * stored: its rows were built from an older value, and applying them would tombstone another
	 * GM's additions and bring back their removals. Empty steps and playbooks are left out, so a
	 * list put back to the book stores nothing.
	 */
	_nextSetting(current) {
		const next = { ...current };
		for (const slug of Object.keys(this._work)) {
			const touched = stepsOf(slug).filter(stepKey => this._isTouched(slug, stepKey));
			if (!touched.length) continue;
			const own = current?.[slug];
			const entry = own && typeof own === "object" ? { ...own } : {};
			for (const stepKey of touched) {
				const shipped = shippedFor(slug, stepKey);
				const out = applyStepEdits(stepKey, shipped, storedEntries(current, slug, stepKey), this._work[slug][stepKey]);
				if (out) entry[stepKey] = out;
				else delete entry[stepKey];
			}
			if (Object.keys(entry).length) next[slug] = entry;
			else delete next[slug];
		}
		return next;
	}

	/** The first touched list with more new rows than would be kept, or null. */
	_overCap() {
		for (const owner of Object.keys(this._work)) {
			for (const stepKey of stepsOf(owner)) {
				const over = this._isTouched(owner, stepKey) ? newRowsOverCap(this._work[owner][stepKey]) : 0;
				if (over) return { owner, stepKey, over };
			}
		}
		return null;
	}

	async _save() {
		const full = this._overCap();
		if (full) {
			const { owner, stepKey, over } = full;
			const noun = isPromptStep(stepKey) ? "prompt" : "question";
			this._owner = owner;
			// The keyboard goes to the last question typed here: that list is the one over, and its step
			// may be on another page, well down it.
			this._focusAfterRender = this._work[owner][stepKey].findLast(row => row.index === null && row.text.trim())?.key;
			this._revealFocus = true;
			ui.notifications?.warn(`"${STEP_COPY[stepKey].title}" holds up to ${MAX_LIVE_QUESTIONS} ${noun}s. Remove ${over} before saving.`);
			this.render(false);
			// Thrown so the guard gives the Save button back; nothing was written.
			throw new Error("Too many introduction questions to save");
		}
		this._saving = true;
		this._missedChange = false;
		try {
			const current = introQuestionOverrides();
			const next = this._nextSetting(current);
			if (JSON.stringify(next) !== JSON.stringify(current)) await setSetting("introductionsQuestions", next);
			ui.notifications?.info("Saved the introduction questions.");
			await this.close({ discard: true });
		} catch (err) {
			console.error("Stonetop | Couldn't save the introduction questions.", err);
			ui.notifications?.error("Couldn't save the introduction questions.");
			this._saving = false;
			if (this._missedChange) this._onSettingChanged();
			throw err;
		} finally {
			this._saving = false;
		}
	}

	/**
	 * For the close guard (utils/close-guard.js): only the steps changed here, judged against the
	 * rows they were built from (not the setting, which another GM may have saved since), so the
	 * untouched state is {} and merely looking at another playbook asks nothing.
	 */
	_workState() {
		const changed = {};
		for (const [slug, work] of Object.entries(this._work ?? {})) {
			for (const stepKey of stepsOf(slug)) {
				if (!this._isTouched(slug, stepKey)) continue;
				(changed[slug] ??= {})[stepKey] = work[stepKey].map(row => [row.index, row.text]);
			}
		}
		return changed;
	}
}
