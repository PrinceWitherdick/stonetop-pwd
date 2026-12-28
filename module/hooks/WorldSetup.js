import { info, error } from "../utils/logger.js";
import { isActingPrimaryGM } from "../utils/primary-gm.js";
import { WorldSetupDialog } from "../dialogs/WorldSetupDialog.js";
import { PosterMapScenesDialog } from "../dialogs/PosterMapScenesDialog.js";
import {
	needsJournalSeed, needsJournalSync, seedCompendiumJournalsOnce, restampSeededJournalSources,
	planJournalSync, applyJournalSync, syncSeededFolderColors, unnestSeededWorldRootOnce, keptEditsText,
} from "./SeedCompendiums.js";
import { openProgressNotification } from "../utils/progress-notification.js";
import { needsBestiaryActorSeed, seedBestiaryActorsOnce, collapseBestiaryActorSubfoldersOnce, addNewMonsters } from "./SeedActors.js";
import { needsTreasureItemSeed, seedTreasureItemsOnce, addNewTreasures, backfillTreasureWriteups } from "./SeedItems.js";
import { reapplyBook2ArtOnVersionChange, reapplyBook2Art } from "../book2-art/reapply.js";
import { oncePerVersion } from "../migration/once-per-version.js";
import { book2ArtRoot } from "../book2-art/art-root.js";
import { offerDurableArtOnce } from "../book2-art/offer-once.js";
import { posterMapScenePlan, createPosterMapScenes } from "../book2-art/poster-maps.js";
import { seedRelationshipMapOnce } from "../relmap/relmap-make.js";
import { syncTrackPages } from "../timeline/timeline-store.js";
import { backfillLevelUpsOnce } from "../timeline/timeline-backfill.js";
import { stripExpeditionTitlePrefixesOnce } from "../migration/expedition-title-prefix.js";
import { FIRST_LOAD_LEAD, ONE_TIME_IMPORT_CLOSE } from "../dialogs/world-setup-steps.js";
import { plural, countOf } from "../utils/plural.js";

// The GM's first load of a world, narrated.
//
// A brand-new Stonetop world quietly imports ~160 journal entries, ~200 monster actors and
// 168 treasure items before it is usable. That work already ran in the background; what it
// never did was say so, which left a first-time GM staring at an empty sidebar with no idea
// whether anything was happening or whether they had broken something. This module owns
// that sequence and reports it through WorldSetupDialog.
//
// Three things run CONCURRENTLY, exactly as they did before:
//   • the journal chain — art re-apply, then the gazetteer seed, then the journal-version
//     sync and folder tidy-ups. Callers await this one (the Setting Overview and the
//     Welcome guide's premise both read from it);
//   • the bestiary actor import; and
//   • the treasure item import.
// When all three settle, a finishing pass wires any book art the GM already had on disk
// into everything that was just created, and then offers to build Scenes from the poster
// maps they already own. Both are the point of the "you should never have to re-run the PDF
// import" promise: the art folder is durable and outlives the world it was imported in, so
// a new world can and should pick it back up by itself.
//
// Everything here is best-effort. A step that throws is reported and abandoned; nothing
// downstream waits on it, and the guards that gate each seed leave their flag unset so the
// next load retries.

// How long the journal comparison may run on an established world, with no window up, before a
// notification bar appears to say what the wait is. Most releases finish it well inside this.
const COMPARE_BAR_DELAY_MS = 1500;

// One row of the setup window, and the three strings that row can show. Everything a lane
// varies by lives here, so adding a fourth library is a row plus its work function rather
// than another copy of the report/try/catch shape below.
//
// `key` is stamped on from the id below rather than restated inside each row: the two must
// agree — `runLane` narrates under the inner one while `steps`/`pendingSetupWork` select by the
// outer one — and a typo between them is silent in both directions, producing a row that simply
// never reports rather than an error.
const STEP_DEFS = Object.fromEntries(Object.entries({
	art: {
		label: "Book art you have already imported",
		starting: "Looking for book art on your disk",
		failed:   "Could not apply your book art: it will retry next load",
	},
	journals: {
		label: "Journals, gazetteer and bestiary codex",
		starting: "Reading the Stonetop compendium",
		failed:   "Could not finish importing the journals: it will retry next load",
	},
	// Not the same row as `journals`, and never shown alongside it. That one is the one-time
	// import a new world owes; this is the per-version update channel an ESTABLISHED world runs
	// forever, and on such a world it is the only thing happening. Sharing the import's row
	// would have told a GM three releases in that their world was still importing journals.
	journalSync: {
		label: "Journal updates from this release",
		starting: "Comparing your journals with the new version",
		failed:   "Could not finish updating the journals. It will retry next load.",
	},
	monsters: {
		label: "Monster sheets",
		starting: "Reading the Monsters compendium",
		failed:   "Could not finish importing the monsters: it will retry next load",
	},
	treasures: {
		label: "Treasures & Wonders",
		starting: "Reading the Treasures & Wonders compendium",
		failed:   "Could not finish importing the treasures: it will retry next load",
	},
	finish: {
		label: "Finishing touches",
		starting: "Applying your book art to the new content",
		failed:   "Could not finish applying your book art: it will retry next load",
	},
}).map(([key, def]) => [key, { key, ...def }]));

/**
 * Which one-time content imports this world still owes, so the window can list only the work
 * that is really coming — a world that already has the monsters should not be shown a
 * "Monster sheets" row that instantly ticks itself off.
 *
 * Each seed owns and exports its own guard, so this cannot drift from what will actually
 * run: a seed that gains a condition narrows its row with it.
 */
export function pendingSetupWork() {
	return {
		journals:  needsJournalSeed(),
		monsters:  needsBestiaryActorSeed(),
		treasures: needsTreasureItemSeed(),
	};
}

/**
 * The paragraph a setup window opens with, for the imports it is about to run.
 *
 * A brand-new world (journals still owed) gets the first-load wording. An established world only
 * ever owes an import when a release adds a library it never had, or when one failed last time,
 * and telling that GM their world is "new" would be wrong.
 */
export function setupLead(pending) {
	if (pending.journals) return FIRST_LOAD_LEAD;
	const adding = [pending.monsters && "monster sheets", pending.treasures && "Treasures & Wonders"].filter(Boolean);
	return `Stonetop is adding its ${adding.join(" and ") || "content"} to your world. `
		+ ONE_TIME_IMPORT_CLOSE;
}

/**
 * What the window says when a new version changed journals this world already has. Only shown
 * when there is something to refresh; see runArtAndJournals.
 */
export function updateWindowCopy({ version, refreshCount, keptCount = 0 }) {
	const kept = keptCount
		? ` ${countOf(keptCount, "other journal")} also changed, but ${plural(keptCount, "it has", "they have")} `
			+ `edits in your world, so ${plural(keptCount, "it stays as it is", "they stay as they are")}. `
			+ "The new wording is in the Stonetop compendium."
		: "";
	return {
		title:    "Updating your world",
		lead:     `Stonetop ${version} changed ${countOf(refreshCount, "journal")} that came with your world, `
			+ `and Stonetop is bringing ${plural(refreshCount, "it", "them")} up to date.${kept} `
			+ "This window only appears when an update changes journals. You can carry on while it finishes.",
		rowLabel: `${countOf(refreshCount, "journal")} changed in ${version}`,
		doneLine: `Your journals are up to date with Stonetop ${version}.`,
	};
}

/**
 * Run one narrated lane: announce the step, do the work, report what it came to. `work`
 * returns the line to show on success, or a `{ skip: detail }` for "there was nothing to
 * do" — a normal outcome, not a failure.
 *
 * `work` receives a progress reporter, or UNDEFINED when the lane isn't narrated: the seeds
 * report per document through `onProgress?.(…)`, so handing them nothing means an unwatched
 * import builds no progress objects and no detail strings at all.
 *
 * Best-effort by construction: a lane that throws is logged and reported, and nothing
 * downstream waits on it. The seeds leave their flags unset on failure, so the next load
 * retries — which is what every `failed` line promises.
 *
 * Resolves true when the work went through (or had nothing to do), false when it threw, for a
 * caller that has to tell the GM about a failure some other way when no window is watching.
 */
async function runLane(dialog, { key, starting, failed }, work) {
	dialog?.start(key, starting);
	try {
		const outcome = await work(dialog ? (p => dialog.step(key, p)) : undefined);
		if (outcome?.skip) dialog?.skip(key, outcome.skip);
		else dialog?.done(key, outcome ?? "");
		return true;
	} catch (err) {
		error(`World setup: the ${key} step failed`, err);
		dialog?.fail(key, failed);
		return false;
	}
}

/**
 * Kick off this world's setup. GM-only; call once from the ready hook.
 *
 * Returns the promise that settles when the art re-apply and the whole journal chain are
 * done — what the ready flow keys the Setting Overview / Welcome-guide refresh off. It never
 * rejects. The imports, the finishing art pass and the poster-map offer carry on behind it;
 * nothing in the ready flow waits on those.
 */
export function runWorldSetup() {
	const pending = pendingSetupWork();
	// The version sync is the established world's equivalent of an import: it walks every
	// seeded journal on the first load after each release, which is a real wait on a world
	// that will never have a `pending` anything again. Gated separately from pendingSetupWork
	// because it answers a different question (see needsJournalSync), and suppressed while the
	// seed is pending because the seed stamps the sync's version on its way out, so the two
	// can never both have work in the same run.
	const syncingJournals = !pending.journals && needsJournalSync();
	const anyImport = pending.journals || pending.monsters || pending.treasures;

	// The window only opens up front when there is an import to explain. On a settled world
	// this whole module is a couple of guarded no-ops and a self-heal, and popping a progress
	// window for that would be noise.
	//
	// A version bump on its own does NOT open it here. Most releases change no journal content,
	// so the sync lane first works out whether this one did, and opens a window of its own only
	// when it has journals to refresh. See runArtAndJournals.
	const steps = [
		STEP_DEFS.art,
		...(pending.journals  ? [STEP_DEFS.journals]    : []),
		...(syncingJournals   ? [STEP_DEFS.journalSync] : []),
		...(pending.monsters  ? [STEP_DEFS.monsters]    : []),
		...(pending.treasures ? [STEP_DEFS.treasures]   : []),
		STEP_DEFS.finish,
	];
	const dialog = anyImport ? WorldSetupDialog.open(steps, { lead: setupLead(pending) }) : null;

	// Every lane runs on every GM load, exactly as before. `pending` decides only whether the
	// lane is NARRATED — each of these chains carries one-time repairs and per-version syncs
	// (the journal update channel, the retired-folder un-nest, the Bestiary tree collapse)
	// that an already-seeded world still needs, and every call self-guards.
	// The journal chain settles to the update window's closing, when it opened one, so the
	// finishing pass can wait for that window too before it asks the GM anything.
	const journals = runArtAndJournals(dialog, { narrateSeed: pending.journals, syncingJournals });
	const monsters = runLane(pending.monsters ? dialog : null, STEP_DEFS.monsters, async report => {
		// The seed is once-per-world; the collapse is a one-time repair for worlds seeded
		// under the old deep folder tree, so it has to keep running on already-seeded worlds
		// until it lands.
		await seedBestiaryActorsOnce({ onProgress: report });
		await collapseBestiaryActorSubfoldersOnce();
		// The monsters shipped since this world imported its own, which the latched seed never looks for.
		await addNewMonsters();
		return "The Bestiary folder is ready in your Actors sidebar";
	});
	const treasures = runLane(pending.treasures ? dialog : null, STEP_DEFS.treasures, async report => {
		await seedTreasureItemsOnce({ onProgress: report });
		// The treasures shipped since this world imported its own, which the latched seed never looks for.
		await addNewTreasures();
		// Then a repair an already-seeded world still needs: the treasures shipped for years with
		// only their tags, so every copy in an established world — sidebar and sheet alike — is
		// missing the book's write-up that a freshly-seeded one now arrives with. Fills blanks
		// only, and is silent once there are none. See backfillTreasureWriteups.
		//
		// ONCE PER VERSION, not once per load. Being silent is not the same as being cheap: this
		// rebuilds a 168-entry catalog map and walks `game.items` plus every embedded item on
		// every actor — the seeded bestiary alone is a couple of hundred — to find, in the steady
		// state, nothing. Gated by version rather than latched so a correction to the catalog's
		// own prose still reaches an established world on the next upgrade.
		await oncePerVersion("treasureWriteups", backfillTreasureWriteups);
		return "The treasure library is ready in your Items sidebar";
	});

	void Promise.allSettled([journals, monsters, treasures])
		.then(([chain]) => runFinishingTouches(dialog, chain.value?.updateClosed))
		.catch(err => error("World setup: the finishing pass failed", err));

	return journals;
}

// -- the three concurrent lanes ----------------------------------------------

// Book art first, then the journal chain. The order matters and always has: the re-apply
// writes the durable art onto the COMPENDIUM pages, so seeding afterwards copies
// art-bearing journals into the world in one step instead of two. Two lanes in one function
// because of that ordering; the art row is always narrated, the journal row only when there
// is a seed coming.
//
// The chain after the seed is NOT part of the seed: restamp / version-sync / un-nest /
// recolour are per-load and per-version maintenance an already-seeded world still needs,
// so they run whether or not there is anything to import.
//
// Split across two lanes rather than one because the two halves belong to different worlds: a
// fresh world does the seed and finds the sync already stamped, an established one does the
// reverse. They stay in one function, and in this order, because the order is load-bearing.
// The restamp has to precede the sync (it puts back the compendiumSource stamps the sync keys
// on), and the un-nest has to precede the recolour (which matches folders by top-level name).
async function runArtAndJournals(dialog, { narrateSeed, syncingJournals } = {}) {
	await runLane(dialog, STEP_DEFS.art, async () => {
		const result = await reapplyBook2ArtOnVersionChange();
		if (!result) return { skip: "No imported book art found: you can import it later" };
		return result.total
			? `Found your book art and wired it into ${countOf(result.total, "entry", "entries")}`
			: "Your imported book art is already in place";
	});

	await runLane(narrateSeed ? dialog : null, STEP_DEFS.journals, async report => {
		await seedCompendiumJournalsOnce({ onProgress: report });
		await restampSeededJournalSources();
		return `${game.journal?.size ?? 0} journal entries are in your sidebar`;
	});

	// A seed that failed leaves `seedingComplete` unset, which is the sync's own guard, so
	// the plan comes back null and this lane no-ops rather than working against a half-imported
	// sidebar.
	//
	// The comparison runs first and writes nothing, because it decides whether there is a window
	// at all: a release that changed no journals has nothing to refresh, only baselines to
	// stamp, and that is one quiet batched write the GM never needs to hear about.
	//
	// It is also the slow half, so it reports into whatever is there to watch: the main window's
	// row when an import already has that window up, and otherwise a notification bar that only
	// appears when the comparison runs long enough for a GM to wonder what is going on.
	const syncKey = STEP_DEFS.journalSync.key;
	const compareRow = syncingJournals ? dialog : null;
	const compareBar = syncingJournals && !dialog
		? openProgressNotification("Stonetop: checking your journals against the new version", { delayMs: COMPARE_BAR_DELAY_MS })
		: null;
	compareRow?.start(syncKey, STEP_DEFS.journalSync.starting);
	let plan = null, planError = null;
	try {
		plan = await planJournalSync({
			onProgress: compareRow ? p => compareRow.step(syncKey, p) : compareBar ? p => compareBar.update(p) : undefined,
		});
		compareBar?.close();
	} catch (err) {
		planError = err;
		compareBar?.abandon();
	}
	const updateDialog = plan?.refresh.length && !dialog
		? openJournalUpdateWindow(plan)
		: null;
	const syncWindow = syncingJournals ? (dialog ?? updateDialog) : null;

	const synced = await runLane(syncWindow, STEP_DEFS.journalSync, async report => {
		// A window on screen already says what changed and what was kept, so the toast would only
		// repeat it.
		const sync = await applyJournalSync(plan, { onProgress: report, notify: !syncWindow });
		// These two are per-load repairs rather than part of the sync, so they run either way.
		await unnestSeededWorldRootOnce();
		await syncSeededFolderColors();
		// A comparison that threw recorded nothing, so the next load tries again; same as below.
		if (planError) throw planError;
		// A journal whose refresh threw keeps its old content under its old baseline, so it is
		// still due an update, and the sync left this version unrecorded so the next load gives it
		// one. The row has to say it did not land rather than count it as updated.
		if (sync?.failed?.length) {
			throw new Error(`could not update ${countOf(sync.failed.length, "journal")}: ${sync.failed.join(", ")}`);
		}
		// The sync reports a failed baseline write by leaving this version unrecorded, on
		// purpose, so the next load retries it. That is a failed step, not a finished one, and
		// the row has to say so or the GM is told a write landed that did not.
		if (!sync?.stamped) throw new Error("journal baselines were not stamped; the next load will retry");
		const kept = plan?.keptEdits.length ? `; ${keptEditsText(plan.keptEdits.length)}` : "";
		return sync.updated.length
			? `Updated ${countOf(sync.updated.length, "journal")}${kept}`
			: `Your journals are up to date with this release${kept}`;
	});
	// With no window up, a failed sync would otherwise only reach the console, and the GM would
	// never learn their journals were left on the old wording.
	if (!synced && syncingJournals && !syncWindow) {
		ui.notifications?.warn("Stonetop could not finish updating your journals for this version. "
			+ "It will try again the next time you load this world.");
	}

	// The update window narrates this one lane and nothing else, so it closes as soon as the lane
	// settles rather than waiting on the finishing pass. Not awaited here, and handed back inside an
	// object so that awaiting this function does not wait on it either: the ready flow awaits this
	// on an established world, and the window's closing beat is no reason to hold it. The finishing
	// pass does wait for it, before it offers the GM anything.
	return { updateClosed: updateDialog?.finish() ?? null };
}

// The window an established world sees after an update that changed some of its journals: one
// row, and words about the update rather than about setting a new world up.
function openJournalUpdateWindow(plan) {
	const copy = updateWindowCopy({
		version: plan.version,
		refreshCount: plan.refresh.length,
		keptCount: plan.keptEdits.length,
	});
	return WorldSetupDialog.open([{ ...STEP_DEFS.journalSync, label: copy.rowLabel }], copy);
}

// -- the finishing pass -------------------------------------------------------

/**
 * Everything that has to happen AFTER the imports land:
 *
 *  1. a world-only art self-heal. The re-apply at the top of the run happened before the
 *     journals and monsters existed, so nothing it found could be written onto them. This
 *     is what actually gives a fresh world the art the GM imported in a previous one —
 *     without it they would see placeholder monster portraits and art-less journals on
 *     their first session and reasonably conclude they had to run the PDF import again.
 *     It is idempotent and near-free once everything matches, which is why the every-load
 *     GM path runs it too; and
 *  2. the relationship map this world comes with, which is here rather than in a lane of its
 *     own because it is one guarded document create that a settled world skips on a latch --
 *     too small to narrate, and nothing above it depends on it; and
 *  3. the poster-map offer, which is a dialog, so it waits for the progress window to be
 *     off the screen before asking anything.
 */
async function runFinishingTouches(dialog, updateClosed = null) {
	// The self-heal has just walked every durable art directory, so it already knows whether
	// the GM has any art at all — it returns null when the folder is empty. Passing that on
	// saves the map offer a browse of its own on every load of a world with no imported art.
	let artOnDisk = null;
	await runLane(dialog, STEP_DEFS.finish, async () => {
		const result = await reapplyBook2Art({ worldOnly: true, cheapWorldSkip: true });
		artOnDisk = result !== null;
		const total = result?.total ?? 0;
		return total ? `Art added to ${countOf(total, "entry", "entries")}` : "Everything is in place";
	});

	// The map the steading sheet's Relationship Map tab opens on. Once per world and never after
	// the GM has deleted it; it swallows its own failure, so nothing below waits on it going well.
	// See relmap/relmap-make.js.
	await seedRelationshipMapOnce();

	// A Timeline page for every thread this world has: Stonetop, and each character. Here rather
	// than in a lane of its own for the same reasons as the map above -- it is one guarded create
	// that a settled world skips entirely, and nothing waits on it.
	//
	// ⚠ EVERY LOAD, not once per world, and that is the point of it. Creating a JournalEntry needs
	// TRUSTED, which a plain player is not, so this is what gives a character rolled up last
	// session a thread to write in without their GM having to do anything. It only ever creates a
	// page whose key is absent, so it cannot disturb one that already exists.
	try {
		await syncTrackPages();
		// Then, once per world, the levels every character gained before the timeline was
		// watching, read back out of their ledgers. After the pages exist, so it has somewhere to
		// write. See timeline/timeline-backfill.js.
		await backfillLevelUpsOnce();
		// And, once per world, the "Expedition: " older trip rows were titled with
		// (migration/expedition-title-prefix.js).
		await stripExpeditionTitlePrefixesOnce();
	} catch (err) {
		// Best-effort like its neighbours: a world that cannot mint these pages should still finish
		// setting up, and the tab says so for itself when it finds no page.
		console.error("Stonetop | could not top up the timeline's track pages", err);
	}

	// Resolves once the window has actually gone (auto-close, or the GM closing it first),
	// so the map offer never lands on top of it. The same goes for the update window an
	// established world may have up instead.
	await dialog?.finish();
	await updateClosed;
	await offerPosterMapScenesOnce({ artOnDisk });
}

/**
 * Offer to rebuild the poster-map Scenes from map images already on disk, once per world.
 *
 * The once-per-world rules — including "found nothing, so do not latch" — belong to
 * offerDurableArtOnce; what is local here is what counts as something to offer, and what to
 * do with the answer.
 */
export async function offerPosterMapScenesOnce({ artOnDisk = null } = {}) {
	if (!isActingPrimaryGM()) return;

	let chosen = [];
	await offerDurableArtOnce({
		setting: "posterMapScenesOffered",
		findWork: async () => {
			// The caller may already have walked the whole art folder and found it empty; there
			// is nothing to offer, and browsing again would only confirm it.
			if (artOnDisk === false) return null;
			const rows = await posterMapScenePlan(book2ArtRoot());
			// Maps that already have their Scene ride along so the GM can deliberately refresh
			// one, but a plan of nothing BUT those is not worth asking about.
			return rows.some(row => !row.hasScene) ? rows : null;
		},
		offer: async rows => { chosen = await PosterMapScenesDialog.ask(rows); },
	});
	if (!chosen.length) return;

	// Each map is a probe, a Scene write and a thumbnail render of an image up to ~28 megapixels,
	// so five of them is ten seconds or so. The setup window has already closed itself by now
	// and reopening it for a five-item job would be more furniture than the wait deserves, so
	// this rides the notification bar instead. No delay before it appears: the GM just pressed
	// the button and is watching for something to happen.
	//
	// createPosterMapScenes has always reported per map; until now nothing was listening, so
	// the only feedback was a toast that faded after five seconds while the work ran on.
	const bar = openProgressNotification(
		`Stonetop: building ${countOf(chosen.length, "map scene")}`,
		{ delayMs: 0 }
	);
	let result;
	try {
		result = await createPosterMapScenes(chosen, { onProgress: p => bar.update(p) });
	} catch (err) {
		// Take the bar away rather than completing it — close() drives it to 100% first, which
		// would sign a died-part-way run off as finished. Same contract as the id sweep's bar
		// (see migration/finish-run.js).
		bar.abandon();
		throw err;
	}
	bar.close();
	const built = result.created + result.updated;
	if (built) {
		ui.notifications?.info(`Stonetop: ${countOf(result.created, "map scene")} created`
			+ `${result.updated ? `, ${result.updated} refreshed` : ""}`
			+ `${result.pins ? `, ${result.pins} village pins placed` : ""}`
			+ `${result.markers ? `, ${result.markers} places marked` : ""}.`);
	}
	if (result.failures.length) {
		ui.notifications?.warn(`Stonetop: could not build a scene for ${result.failures.join(", ")}. See the console.`);
	}
	info(`Poster-map offer: ${chosen.length} chosen, ${built} scene(s) written, ${result.failures.length} failed.`);
}
