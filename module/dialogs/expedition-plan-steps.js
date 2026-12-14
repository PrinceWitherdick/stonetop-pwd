// Plan an Expedition's steps and Running the journey's run sheet, as a mixin over the expedition
// window (dialogs/ExpeditionDialog.js: `class ExpeditionDialog extends withExpeditionPlan(StepperDialog)`),
// so the 5,000-line dialog grows by wiring only. The stored shape and every list operation are the
// pure dialogs/expedition-plan.js; this file is contexts, writes and handlers.
//
// ONE RECORD. Everything here writes the trip through the dialog's own draft (`_log`, `ensureCurrent`,
// `_persistLog`), exactly as `_saveField` does. A typed field saves on change WITHOUT a render, so the
// caret stays; a structural edit (add, remove, reorder, fill) re-renders. Nothing is ever unsaved.
//
// THE CARD'S HALF IS THE CARD'S. Linked documents and the rich notes stay on the GM Toolkit card
// (dialogs/expedition-card.js), which takes the card's shape from gm-bundle-tab.js and never imports
// gm-expeditions-tab.js (that imports the dialog), so both are plain static imports.
//
// GM TEXT IS DATA. Templates print it escaped (`{{this.x}}`); a table handed to `fateTableList` or
// `rollDieOfFate`, which render it as trusted HTML, goes through `escHtml` first.
//
// A STEP'S DIE OF FATE TABLE is the trip's own for that use, else the world's (the Die of Fate tables
// window), else the book's, and a GM table linked to a Roll Table is read from it at roll time
// (utils/fate-table-sources.js). The tables step's editor is shared with that window
// (dialogs/fate-table-editor.js).
//
// Guarded by tests/dialogs/expedition-plan-steps.test.js and expedition-run-sheet.test.js.

import { ensureCurrent, expeditionLabel } from "../utils/expedition-log-core.js";
import {
	PLAN_ENCOUNTER_GUIDE,
	normalizePlan, planHasContent, syncWaypointsFromRoute, offRouteIds, waypointStates,
	planWithRowField, planWithRow, planWithoutRow, planWithRowMoved, planWithChallenge,
} from "./expedition-plan.js";
import { FATE_TABLES, fateTableList, tableCopy } from "../data/fate-tables.js";
import { resolveFateTable, resolveFateTables, stepFateTable, stepTableIds, worldFateTables } from "../utils/fate-table-sources.js";
import { bindFateTableEditor, fateTableEditorContext, fateTableTitle, fateUseLabel } from "./fate-table-editor.js";
import { chartPicked } from "./expedition-data.js";
import { chartedLines } from "../utils/chronicle-core.js";
import { routeLine } from "../utils/travel-route.js";
import { tripProgress } from "../utils/trip-progress.js";
import { wireDocumentDropZone } from "../utils/card-drop-zone.js";
import { enrichHTML } from "../utils/foundry-compat.js";
import { pickRandomExcluding } from "../utils/arrays.js";
import { escHtml, htmlToPlainText, isBlankText as blank, looseName } from "../utils/strings.js";
import { format, localize } from "../utils/i18n.js";
import { warn } from "../utils/logger.js";
import {
	addCardEntry, cardForTrip, ensureCardForTrip, hasToolkit, removeCardEntry, setCardEntryNote, writeCard,
} from "./expedition-card.js";
import {
	bundleEntryFromDrop, bundleNotesGeneration, groupBundleEntries, openBundleDoc, resolveBundleEntry,
} from "../actors/gmtoolkit/gm-bundle-tab.js";
import { openBundleNotesDialog } from "../actors/gmtoolkit/bundle-notes-dialog.js";

const K = "stonetop.expedition.plan";
const t = key => localize(`${K}.${key}`);

/** How a waypoint is drawn: a leg or a point of interest. */
const waypointKind = w => ({
	isLeg:     w.kind === "leg",
	kindLabel: t(w.kind === "leg" ? "waypoints.leg" : "waypoints.poi"),
	icon:      w.kind === "leg" ? "fa-shoe-prints" : "fa-location-dot",
});

/** "3 left to draw", for the run sheet's encounters. */
const leftLine = encounters => {
	const left = encounters.filter(e => !e.used).length;
	return { left, line: format(`${K}.sheet.left`, { n: left }) };
};

export function withExpeditionPlan(Base) {
	return class ExpeditionPlanSteps extends Base {
		// ── The plan on the trip ────────────────────────────────────────────────────────

		/** The current trip's plan, normalized; an empty plan before any trip exists. */
		_plan() {
			return normalizePlan(this._answers()?.plan);
		}

		/**
		 * Rewrite the current trip's plan through `transform` (a pure plan -> plan), minting the trip
		 * on a first edit as every field here does. `render: false` for a typed field.
		 */
		async _mutatePlan(transform, { render = true } = {}) {
			const { log, entry } = ensureCurrent(this._log(), () => this._newExpedition());
			entry.plan = normalizePlan(transform(normalizePlan(entry.plan)));
			await this._persistLog(log);
			if (render) this.render(false);
		}

		/** One row's field, saved as typed, with no render. */
		_savePlanField(list, id, key, value) {
			return this._mutatePlan(plan => planWithRowField(plan, list, id, key, value), { render: false });
		}

		_addPlanRow(list, row) {
			return this._mutatePlan(plan => planWithRow(plan, list, { id: foundry.utils.randomID(), ...row }));
		}

		_removePlanRow(list, id) {
			return this._mutatePlan(plan => planWithoutRow(plan, list, id));
		}

		_movePlanRow(list, id, delta) {
			return this._mutatePlan(plan => planWithRowMoved(plan, list, id, delta));
		}

		/** Fill in from the route: what the plotted route has and the list lacks. Deletes nothing. */
		_fillWaypoints(route = this._journeyRoute()) {
			return this._mutatePlan(p => ({ ...p, waypoints: syncWaypointsFromRoute(p.waypoints, route, foundry.utils.randomID) }));
		}

		/** A charted challenge placed on a waypoint, or taken off it. A tick: no render. */
		_tickChallenge(waypointId, chartId, on) {
			return this._mutatePlan(p => planWithChallenge(p, waypointId, chartId, on), { render: false });
		}

		/** The plan's tables rewritten through `transform` (tables -> tables), for the shared editor. */
		_mutatePlanTables(transform, opts) {
			return this._mutatePlan(p => ({ ...p, fateTables: transform(p.fateTables) }), opts);
		}

		/** The GM Toolkit card bound to the current trip: `{ actor, card }` or null. */
		_boundCard(trip = this._currentExpedition()) {
			return cardForTrip(trip?.id);
		}

		/**
		 * The bound card as the steps print it: `{ found, hasToolkit, groups, notesHtml }`. `notes`
		 * enriches the card's notes too (secrets shown: the window is the GM's); `groups: false` skips
		 * resolving the gathered documents, for a step that prints none of them.
		 */
		async _cardView(trip = this._currentExpedition(), { notes = false, groups: withGroups = true } = {}) {
			const found = cardForTrip(trip?.id);
			const card = found?.card;
			const [groups, notesHtml] = await Promise.all([
				card && withGroups ? this._castGroups(card) : [],
				notes && card && !blank(htmlToPlainText(card.notes)) ? this._enrichedCardNotes(card.notes) : "",
			]);
			return { found, hasToolkit: hasToolkit(), groups, notesHtml };
		}

		/**
		 * The card's notes enriched, kept against the prose they were built from AND the toolkit's
		 * rename generation, as the toolkit's own card keeps them (gm-bundle-tab.js `notesFor`): every
		 * tick on the run sheet re-renders, and each content link in the notes is a lookup, but a
		 * linked document renamed leaves the prose the same and the enriched names stale.
		 */
		async _enrichedCardNotes(src) {
			const gen = bundleNotesGeneration();
			if (this._cardNotes?.src !== src || this._cardNotes.gen !== gen) {
				const html = enrichHTML(src, { secrets: true }).catch(err => { this._cardNotes = null; throw err; });
				this._cardNotes = { src, gen, html };
			}
			return this._cardNotes.html;
		}

		/** For the rail's tick on Who & what they'll meet. */
		_planCastTicked(trip) {
			return (this._boundCard(trip)?.card?.entries?.length ?? 0) > 0;
		}

		/** The label the trip goes by, as the banner and switcher say it. */
		_tripLabel(trip = this._currentExpedition()) {
			const list = this._log().list;
			return trip ? expeditionLabel(trip, list.findIndex(e => e.id === trip.id)) : "";
		}

		// ── getData ─────────────────────────────────────────────────────────────────────

		/**
		 * Add the plan step's context, or the run sheet, to the step's data. Each is built only on
		 * its own step, as the load readout and the route are.
		 */
		async _addPlanContext(data, step, route) {
			if (step.planStart) data.planStart = await this._planStartContext();
			if (step.planWaypoints) data.planWaypoints = this._planWaypointsContext(route);
			if (step.planEncounters) data.planEncounters = this._planEncountersContext();
			if (step.planTables) data.planTables = await this._planTablesContext();
			if (step.planCast) data.planCast = await this._planCastContext();
			if (step.planReview) data.planReview = await this._planReviewContext(route);
			// Running the journey has both: looked up side by side, the plan's tables resolved once for the two.
			const planResolved = step.runSheet && step.fate ? resolveFateTables(this._plan().fateTables) : null;
			const [runSheet, fate] = await Promise.all([
				step.runSheet ? this._runSheet(route, planResolved) : null,
				step.fate ? this._stepFateTableAndSource(step, planResolved) : null,
			]);
			if (runSheet) data.runSheet = runSheet;
			if (fate) {
				data.fateTableHtml = fateTableList(fate.table);
				data.fateTableSource = fate.source === "book" ? "" : t(`source.${fate.source}`);
			}
			return data;
		}

		async _planStartContext() {
			const plan = this._plan();
			const { found, hasToolkit, notesHtml } = await this._cardView(undefined, { notes: true, groups: false });
			return {
				why:        plan.why,
				hasToolkit,
				hasCard:    !!found,
				notesHtml,
				// The steps between this one and the review, so the GM sees what the rail holds.
				headings:   this._steps.slice(1, -1).map(s => s.title),
			};
		}

		/** The charted challenges, `{ id, line }`, the line resolved as Running the journey prints it. */
		_chartedChallenges(trip, route) {
			const lines = new Map(chartedLines(trip?.chart, route).flatMap(g => g.entries).map(e => [e.id, e]));
			return chartPicked(trip?.chart).filter(e => e.group === "challenges")
				.map(e => ({ id: e.id, line: lines.get(e.id)?.line ?? escHtml(e.key ?? ""), done: !!lines.get(e.id)?.done }));
		}

		_planWaypointsContext(route) {
			const plan = this._plan();
			const trip = this._currentExpedition();
			const off = offRouteIds(plan.waypoints, route);
			const challenges = this._chartedChallenges(trip, route);
			const steps = this._steps;
			const last = plan.waypoints.length - 1;
			const chartStepIndex = steps.findIndex(s => s.key === "chart");
			return {
				rows: plan.waypoints.map((w, i) => ({
					...w,
					...waypointKind(w),
					offRoute:  off.has(w.id),
					isFirst:   i === 0,
					isLast:    i === last,
					challenges: challenges.map(c => ({ id: c.id, line: c.line, on: w.challengeIds.includes(c.id) })),
					chartStepIndex,
				})),
				hasRows:         plan.waypoints.length > 0,
				hasRoute:        !!route?.legs?.length,
				routeStepIndex:  steps.findIndex(s => s.key === "journey"),
			};
		}

		_planEncountersContext() {
			const { encounters } = this._plan();
			const n = encounters.length;
			const over = n > PLAN_ENCOUNTER_GUIDE;
			return {
				rows:      encounters,
				over,
				countLine: format(`${K}.encounters.${over ? "over" : "count"}`, { n, max: PLAN_ENCOUNTER_GUIDE }),
			};
		}

		async _planTablesContext() {
			const context = await fateTableEditorContext(this._plan().fateTables);
			// The world's tables are edited in their own window; the step says which of them this trip
			// would otherwise roll, and opens it. Decided as the step decides it (`stepTableIds`): a world
			// table with no written row, or linked to a Roll Table since deleted, is not rolled, so it is
			// not named here either (expedition-plan-steps.test.js, "names only world tables a step rolls").
			const covered = [...stepTableIds(await resolveFateTables(worldFateTables())).keys()];
			context.worldNote = covered.length
				? format(`${K}.tables.worldSome`, { uses: covered.map(fateUseLabel).join(", ") })
				: t("tables.worldNone");
			return context;
		}

		async _planCastContext() {
			const { found, hasToolkit, groups } = await this._cardView();
			return { hasToolkit, hasCard: !!found, groups };
		}

		/** The card's linked documents, resolved and grouped as the toolkit card draws them. */
		async _castGroups(card) {
			const resolved = await Promise.all((card?.entries ?? []).map(entry => resolveBundleEntry(entry)));
			return groupBundleEntries(resolved);
		}

		async _planReviewContext(route) {
			const trip = this._currentExpedition();
			const plan = this._plan();
			const { groups } = await this._cardView(trip);
			// Picking a route writes the same sentence into Chart a Course's "Destination & route" box,
			// so the two are compared loosely (`looseName`) and an identical one printed once.
			const routeText = [route?.legs?.length ? routeLine(route) : "", String(trip?.chart?.route ?? "").trim()]
				.filter((s, i, all) => s && all.findIndex(o => o && looseName(o) === looseName(s)) === i);
			const charted = chartedLines(trip?.chart, route).map(g => ({ label: g.label, lines: g.entries.map(e => e.line) }));
			const sections = {
				why:        blank(plan.why) ? "" : plan.why,
				route:      routeText,
				charted,
				waypoints:  plan.waypoints.map(w => w.name).filter(name => !blank(name)),
				encounters: plan.encounters.map(e => e.title).filter(title => !blank(title)),
				encountersLabel: format(`${K}.review.encounters`, { n: plan.encounters.length }),
				tables:     plan.fateTables.map(tb => ({ title: fateTableTitle(tb), use: fateUseLabel(tb.use) })),
				// The documents by name, as every other section lists its rows: the group labels alone
				// ("monster or NPC, journal or page") read as a heading over a missing list.
				cast:       groups.flatMap(g => g.entries.map(e => e.name)).filter(name => !blank(name)),
			};
			const empty = !sections.why && !routeText.length && !charted.length && !plan.waypoints.length
				&& !plan.encounters.length && !plan.fateTables.length && !sections.cast.length;
			return { name: this._tripLabel(trip), ...sections, empty };
		}

		// ── The step's own Die of Fate table ─────────────────────────────────────────────

		/**
		 * The table a `fate` step prints and rolls, and where it came from: `{ table, source }`,
		 * `source` "plan", "world" or "book". Async: a linked Roll Table is looked up by uuid.
		 * `planResolved`, a promise of the plan's tables resolved, when the caller has one.
		 */
		async _stepFateTableAndSource(step, planResolved = null) {
			return stepFateTable(this._plan(), step.fate, { book: FATE_TABLES[step.fate], planResolved: await planResolved });
		}

		async _stepFateTable(step) {
			return (await this._stepFateTableAndSource(step)).table;
		}

		// ── The run sheet (Running the journey) ──────────────────────────────────────────

		/** Which waypoint folds are open, kept across renders. Built on first use: suites skip the constructor. */
		get _runSheetOpen() {
			return (this._runSheetOpenSet ??= new Set());
		}

		/** `planResolved`, a promise of the plan's tables resolved, when the caller has one. */
		async _runSheet(route, planResolved = null) {
			const trip = this._currentExpedition();
			const plan = this._plan();
			const { groups, notesHtml } = await this._cardView(trip, { notes: true });
			const hasPlan = planHasContent(plan) || groups.length > 0 || !!notesHtml;
			const canEdit = !!game.user?.isGM;
			if (!hasPlan) return { hasPlan, canEdit };

			const states = this._waypointStates(trip, plan, route);
			// The first build for a trip opens what is next and not yet done; after that the GM's own
			// folds stand, and travel opens the new next rows (`_refreshRunSheetStates`).
			if (this._runSheetTrip !== trip?.id) {
				this._runSheetTrip = trip?.id;
				this._runSheetOpen.clear();
				for (const w of plan.waypoints) if (states.get(w.id) === "next" && !w.done) this._runSheetOpen.add(w.id);
			}
			const challenges = new Map(this._chartedChallenges(trip, route).map(c => [c.id, c]));
			const encountersLeft = leftLine(plan.encounters);
			// Decided as the step decides it, so a table whose Roll Table is gone (and has no rows) is
			// listed here rather than counted as the step's and printed nowhere.
			const resolved = await (planResolved ?? resolveFateTables(plan.fateTables));
			const onSteps = new Set(stepTableIds(resolved).values());
			const tables = resolved
				.filter(r => r.table && !onSteps.has(r.entry.id))
				.map(({ entry, table }) => ({ id: entry.id, title: fateTableTitle(entry), html: fateTableList(table) }));
			return {
				hasPlan,
				canEdit,
				why: plan.why,
				waypoints: plan.waypoints.map(w => {
					const state = states.get(w.id) ?? "";
					return {
						...w,
						...waypointKind(w),
						challenges: w.challengeIds.map(id => challenges.get(id)).filter(Boolean).map(c => ({ line: c.line, done: c.done })),
						state,
						stateWord: this._runSheetStateWord(state),
						open: this._runSheetOpen.has(w.id),
					};
				}),
				encounters: { rows: plan.encounters, left: encountersLeft.left, leftLine: encountersLeft.line },
				// Every table the steps do not already print: the weather, "something else", and a
				// second table of a step's use.
				tables,
				cast: groups.length ? { groups } : null,
				notesHtml,
			};
		}

		/**
		 * Each waypoint's place in the trip. One call for the run sheet's first build and its in-place
		 * refresh after Travel, which must agree on it.
		 */
		_waypointStates(trip, plan, route) {
			return waypointStates(plan.waypoints, route, tripProgress(trip, route).reached, { setOut: !!trip?.setOut?.season });
		}

		/** "Next" or "Walked" for a waypoint or road leg; nothing for one ahead. Shared with the road panel. */
		_runSheetStateWord(state) {
			return state === "next" ? localize("stonetop.expedition.road.next")
				: state === "walked" ? localize("stonetop.expedition.road.walked")
					: "";
		}

		/** One plan table as a rollable data/fate-tables.js table, escaped; its Roll Table's when linked. */
		async _planFateTable(table) {
			return (await resolveFateTable(table, { fallbackTitle: fateUseLabel(table?.use) })).table;
		}

		/**
		 * After Travel redraws the road panel: re-stamp each run-sheet row's state in place, and OPEN
		 * any row that has just become next. Never closes one: what the GM opened stays open. No
		 * template render, for the panel's own reason (a live region, boxes that may hold a caret).
		 */
		_refreshRunSheetStates(root, route) {
			const sheet = root?.querySelector?.(".stonetop-exp-plan-sheet");
			if (!sheet) return;
			const trip = this._currentExpedition();
			const plan = this._plan();
			const states = this._waypointStates(trip, plan, route);
			for (const row of sheet.querySelectorAll(".stonetop-exp-plan-wp[data-plan-id]")) {
				const id = row.dataset.planId;
				const state = states.get(id) ?? "";
				const was = row.dataset.state ?? "";
				for (const s of ["walked", "next", "ahead"]) row.classList.toggle(`is-${s}`, state === s);
				row.dataset.state = state;
				const word = row.querySelector(".stonetop-exp-plan-wp-state");
				if (word) word.textContent = this._runSheetStateWord(state);
				const done = plan.waypoints.find(w => w.id === id)?.done;
				if (state === "next" && was !== "next" && !done) this._setRunSheetFold(row, true);
			}
		}

		_setRunSheetFold(row, open) {
			row.classList.toggle("is-open", open);
			row.querySelector(".stonetop-exp-plan-wp-head")?.setAttribute("aria-expanded", open ? "true" : "false");
			if (open) this._runSheetOpen.add(row.dataset.planId);
			else this._runSheetOpen.delete(row.dataset.planId);
		}

		/**
		 * Draw one unused prepared encounter, and land the light on it. A second press always moves
		 * on (`pickRandomExcluding`). No chat card: it is the GM's.
		 */
		_drawEncounter(root) {
			const list = root?.querySelector?.(".stonetop-exp-plan-enc-list");
			const unused = this._plan().encounters.filter(e => !e.used);
			if (!unused.length || !list) return null;
			const pick = pickRandomExcluding(unused, { exclude: { id: this._lastDrawn }, keyOf: e => e.id });
			this._lastDrawn = pick.id;
			const rows = [...list.querySelectorAll("li[data-plan-id]")];
			return this._spinTrackFor("encounters").landOn(rows, rows.findIndex(li => li.dataset.planId === pick.id), { scope: list });
		}

		/** Roll one of the plan's own tables on the Die of Fate, landing the light on its printed list. */
		async _rollPlanTable(id) {
			const table = await this._planFateTable(this._plan().fateTables.find(tb => tb.id === id));
			if (!table) return;
			await game.stonetop?.rollDieOfFate?.(table, { beforePost: ({ index }) => this._spinFateTo(index, id) });
		}

		// ── Handlers ────────────────────────────────────────────────────────────────────

		/** Bind every plan step's controls and the run sheet's. Delegated from the window root. */
		_bindPlan(html) {
			const root = html[0];
			const rowOf = el => el.closest("[data-plan-id]");
			const listOf = el => el.closest("[data-plan-list]")?.dataset.planList;
			const fail = what => err => warn(`could not ${what}`, err);

			html.on("change", ".stonetop-exp-plan-field", ev => {
				const el = ev.currentTarget;
				const value = el.type === "checkbox" ? el.checked : el.value;
				this._savePlanField(listOf(el), rowOf(el)?.dataset.planId, el.dataset.planKey, value).catch(fail("save the plan"));
			});
			html.on("change", ".stonetop-exp-plan-challenge", ev => {
				const el = ev.currentTarget;
				this._tickChallenge(rowOf(el)?.dataset.planId, el.dataset.chartId, el.checked).catch(fail("save the challenge"));
			});
			html.on("click", ".stonetop-exp-plan-add", ev => {
				const el = ev.currentTarget;
				const kind = el.dataset.kind;
				const row = kind ? { kind } : {};
				this._addPlanRow(el.dataset.planList, row).catch(fail("add to the plan"));
			});
			html.on("click", ".stonetop-exp-plan-remove", ev => {
				const el = ev.currentTarget;
				this._removePlanRow(listOf(el), rowOf(el)?.dataset.planId).catch(fail("remove from the plan"));
			});
			html.on("click", ".stonetop-exp-plan-up, .stonetop-exp-plan-down", ev => {
				const el = ev.currentTarget;
				const delta = el.classList.contains("stonetop-exp-plan-up") ? -1 : 1;
				this._movePlanRow(listOf(el), rowOf(el)?.dataset.planId, delta).catch(fail("reorder the plan"));
			});
			html.on("click", ".stonetop-exp-plan-fill", () => this._fillWaypoints().catch(fail("fill in the route")));
			html.on("click", ".stonetop-exp-plan-jump", ev => this._goTo(Number(ev.currentTarget.dataset.stepIndex)));
			// The Die of Fate tables: the editor the world's window shares. Under Add a table, the world's
			// own tables are starting points beside the book's.
			bindFateTableEditor(html, {
				mutate:      (transform, opts) => this._mutatePlanTables(transform, opts),
				extraStarts: () => worldFateTables().map(tb => ({
					value: `world:${tb.id}`,
					label: format(`${K}.tables.fromWorld`, { title: fateTableTitle(tb) }),
					table: tableCopy(tb),
				})),
			});
			html.on("click", ".stonetop-exp-plan-world-open", () => game.stonetop?.openFateTables?.());

			// The card's half: notes, linked documents.
			html.on("click", ".stonetop-exp-plan-card-add", () => this._addTripToToolkit().catch(fail("add the expedition to the GM Toolkit")));
			html.on("click", ".stonetop-exp-plan-notes-edit", () => this._editCardNotes().catch(fail("edit the expedition's notes")));
			html.on("click", ".stonetop-exp-plan-cast-open", ev => this._openCastDoc(ev.currentTarget.dataset.uuid));
			html.on("click", ".stonetop-exp-plan-cast-remove", ev => {
				const id = ev.currentTarget.closest("[data-entry-id]")?.dataset.entryId;
				this._castWrite(async found => { await removeCardEntry(found.actor, found.card.id, id); this.render(false); })
					.catch(fail("take that out of the expedition"));
			});
			html.on("change", ".stonetop-exp-plan-cast-note", ev => {
				const el = ev.currentTarget;
				const id = el.closest("[data-entry-id]")?.dataset.entryId;
				this._castWrite(found => setCardEntryNote(found.actor, found.card.id, id, el.value)).catch(fail("save the note"));
			});
			const zone = root?.querySelector?.(".stonetop-exp-plan-cast");
			if (zone) wireDocumentDropZone(zone, data => this._dropOnCast(data));

			// The run sheet.
			html.on("click", ".stonetop-exp-plan-edit", () => this._setMode("plan", { stepKey: "waypoints" }));
			html.on("change", ".stonetop-exp-plan-done, .stonetop-exp-plan-used", ev => {
				const el = ev.currentTarget;
				const used = el.classList.contains("stonetop-exp-plan-used");
				rowOf(el)?.classList.toggle("is-done", el.checked);
				this._savePlanField(used ? "encounters" : "waypoints", rowOf(el)?.dataset.planId, used ? "used" : "done", el.checked)
					.then(() => this._refreshDrawButton(root))
					.catch(fail("tick the plan"));
			});
			html.on("click", ".stonetop-exp-plan-wp-head", ev => {
				const row = rowOf(ev.currentTarget);
				if (row) this._setRunSheetFold(row, !row.classList.contains("is-open"));
			});
			html.on("click", ".stonetop-exp-plan-draw", () => this._drawEncounter(root));
			html.on("click", ".stonetop-exp-plan-fate-btn", ev => this._rollPlanTable(ev.currentTarget.dataset.tableId).catch(fail("roll the table")));
		}

		/** The Draw button is live only while an encounter is left unused. */
		_refreshDrawButton(root) {
			const button = root?.querySelector?.(".stonetop-exp-plan-draw");
			if (!button) return;
			const { left, line } = leftLine(this._plan().encounters);
			button.disabled = left === 0;
			const el = root.querySelector(".stonetop-exp-plan-enc-left");
			if (el) el.textContent = line;
		}

		/** Bind this trip to a new GM Toolkit card, named as the trip is. */
		async _addTripToToolkit() {
			const entry = await this._savedTrip();
			await ensureCardForTrip(entry, this._tripLabel(entry));
			this.render(false);
		}

		async _editCardNotes() {
			const found = this._boundCard();
			if (!found) return;
			// The shell needs to hear whether the write landed (bundle-notes-dialog.js), so it is returned.
			return openBundleNotesDialog(found.card, "stonetop.gmToolkit.expeditions", async html => {
				// Resolves whether it landed; a failure is reported by the card's store.
				const wrote = await writeCard(found.actor, found.card.id, card => (card.notes === html ? null : { ...card, notes: html }));
				this.render(false);
				return wrote;
			});
		}

		async _openCastDoc(uuid) {
			if (!(await openBundleDoc(uuid))) ui.notifications?.warn?.(localize("stonetop.gmToolkit.expeditions.entryGone"));
		}

		/** Run `work({ actor, card })` against the bound card, when there is one. */
		async _castWrite(work) {
			const found = this._boundCard();
			if (!found) return;
			return work(found);
		}

		/**
		 * A document dropped on Who & what they'll meet: gathered onto the bound card, which is made
		 * when there is none. Read through the toolkit's own reader, so both gather the same way.
		 */
		async _dropOnCast(data) {
			const read = await bundleEntryFromDrop(data, { unnamed: localize("stonetop.gmToolkit.expeditions.unnamedEntry") });
			if (read?.refusal) ui.notifications?.warn?.(localize(`stonetop.gmToolkit.expeditions.${read.refusal}`));
			if (!read?.entry) return;
			const entry = await this._savedTrip();
			const found = await ensureCardForTrip(entry, this._tripLabel(entry));
			if (!found) return;
			await addCardEntry(found.actor, found.card.id, read.entry);
			this.render(false);
		}
	};
}
