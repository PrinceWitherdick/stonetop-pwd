// The GM Toolkit's Expeditions tab — a trip prepped before the night it is run, in named cards:
// the regional map, the sites along the way, whatever waits at the end, and the page to read aloud
// when they get there.
//
// THE SAME CARD THE ENCOUNTERS TAB HOLDS, and deliberately so. Book I's "what to prep" for an
// expedition (p.340, quoted in full on the walkthrough's opening step) is a list of DOCUMENTS to
// have ready — draw the map, identify the points of interest, write up the followers, prepare the
// encounters — which is exactly what a bundle card is for. Everything that makes it work lives in
// gm-bundle-tab.js; this file is the config that says which tab it is, plus the one control the
// Encounters card has not.
//
// TWO STORES, ONE JOIN. The documents gathered for a trip and its rich notes live here, on the
// toolkit actor (`system.expeditions`). The trip itself, the structured plan included (`trip.plan`:
// waypoints, encounters, Die of Fate tables, written by Plan an Expedition) and everything the
// "Run an Expedition" walkthrough records, lives in the world-scoped `expeditionAnswers` setting
// keyed by trip (utils/expedition-log-core.js). The card holds a `tripId` into that log, written
// the first time Plan or Run is pressed, so the next press reaches the same trip rather than
// starting it over. The wizard reads and writes the card's documents and notes THROUGH the card
// (dialogs/expedition-card.js); nothing is copied either way.
//
// A STALE `tripId` IS NOT AN ERROR. A GM who deletes a trip from the walkthrough's own log leaves
// a card pointing at nothing; the next Run mints a fresh trip and writes the new id back. That is
// why nothing here watches the log for deletions, and why there is no reconciliation pass: the
// pointer is repaired by being used. What it must NOT do is TALK as if the trip were there: the card's
// Run button's "Open" reads `tripStarted` and its "On the road" pill `onTheRoad` (below), which ask
// the log, never a bare non-empty `tripId`. Those two words are the one thing here that does watch
// the log (`redrawStaleTripMarks`), because setting out and coming home happen in the walkthrough,
// where nothing else redraws this sheet.
import { GmBundleTab, STONETOP_EXPEDITION_DRAG_TYPE, normalizeBundle } from "./gm-bundle-tab.js";
import { ExpeditionDialog } from "../../dialogs/ExpeditionDialog.js";
import { openApplications } from "../../utils/open-windows.js";

/**
 * One prepped expedition, in the shape the schema and the sheet agree on.
 *
 * `normalizeBundle` and then the one field it does not know about. Written this way round rather
 * than as a second copy of the shared shape, so a field added to the card reaches both tabs.
 *
 * NORMALIZING IS NOT OPTIONAL HERE. Foundry diffs an ArrayField by REPLACEMENT, so every write is
 * the whole list — a normalizer that dropped `tripId` would unbind every OTHER card on the tab the
 * moment any one of them was renamed.
 */
export function normalizeExpedition(row = {}) {
	return {
		...normalizeBundle(row),
		tripId: typeof row?.tripId === "string" ? row.tripId : "",
	};
}

/**
 * Open the walkthrough on this card's trip, and remember which trip that was.
 *
 * THE WRITE IS UNCONDITIONAL-LOOKING BUT IS NOT: `setField` no-ops on an unchanged value, so the
 * common case — pressing Run a second time on a card already bound to a live trip — sends nothing
 * and re-renders nothing. The id only actually changes on the first press, and again after a GM
 * has deleted the trip out of the walkthrough's own log.
 *
 * NAMED AFTER THE CARD. A trip minted here takes the card's name, so the walkthrough's log bar,
 * the banner over every step and the label copied onto whatever the trip takes out of the
 * steading's stores all say what the GM called it here rather than "Expedition 3".
 *
 * RENDERS, because the write is a `setField` with the tab's default: the button's own state does
 * not change, but a card bound for the first time has become a card that reopens rather than one
 * that starts something, and nothing else would repaint to say so.
 */
async function runExpedition(tab, id, mode = "run") {
	const card = tab.card(id);
	if (!card) return;
	const tripId = await ExpeditionDialog.openOnTrip({ tripId: card.tripId, title: card.name, mode });
	if (tripId) await tab.setField(id, "tripId", tripId, { render: true });
}

/** The same join, opening Plan an Expedition instead of the walkthrough. */
function planExpedition(tab, id) {
	return runExpedition(tab, id, "plan");
}

/**
 * Stamp two flags on every card of a published Expeditions context. `tripStarted`: its trip, still
 * in the log, has set out, travelled a leg or come home, so Run says "Open" (planning binds a card
 * long before the night, so being bound is not enough). `onTheRoad`: under way and not yet home, so
 * the card says "On the road". Both are read off the log's own lists, so a stale `tripId` (normal,
 * see the head of this file) reads as neither: a card that offered to "Open" a deleted trip would be
 * promising a resume that Run is not going to give.
 *
 * Read once per render, through `ExpeditionDialog.loggedTrips`, off the same log `openOnTrip`
 * reads, so the words and the press agree.
 */
export function markTripsOnTheRoad(published, { underWay, started = new Set() } = ExpeditionDialog.loggedTrips()) {
	for (const card of [...(published?.active ?? []), ...(published?.completed ?? [])]) {
		card.tripStarted = !!card.tripId && started.has(card.tripId);
		card.onTheRoad = !!card.tripId && underWay.has(card.tripId);
	}
}

/** What the cards' "Open" and "On the road" are read from, as one comparable string. */
export function tripMarksKey({ ids, underWay, started = new Set() } = ExpeditionDialog.loggedTrips()) {
	return JSON.stringify([[...ids].sort(), [...underWay].sort(), [...started].sort()]);
}

/**
 * Redraw every open GM Toolkit sheet whose cards were drawn from a different `tripMarksKey`. Called
 * on every write of the walkthrough's log (Ready.js `onExpeditionLog`), after the open window has
 * folded it in, so a trip that sets out or comes home relabels its card. A write that moves neither
 * set (a typed note) redraws nothing, so typing in the walkthrough does not repaint the Toolkit.
 * Only sheets already drawn once are asked (`_tripMarksKey` is set by the context build).
 * (gm-expeditions-tab.test.js, "relabels its card when the trip sets out")
 */
export function redrawStaleTripMarks(apps = openApplications()) {
	let key;
	for (const app of apps) {
		if (!(app?._expeditions instanceof GmBundleTab) || !app.rendered || app._tripMarksKey === undefined) continue;
		key ??= tripMarksKey();
		if (app._tripMarksKey !== key) app.render(false);
	}
}

/**
 * Which tab this is, in the terms gm-bundle-tab.js reads.
 *
 * `section` is the JOIN the pencil stands on: the template reads `stonetop.edit.expeditions` and
 * the sheet's `isSectionEditable` is keyed by the same string, so a typo in either half gives a
 * section that can never be unlocked, with nothing logged.
 *
 * `panel` is the scope of every listener this tab binds. It is what keeps a click on an ENCOUNTER
 * card out of this engine's handlers: both tabs print the same card markup with the same class
 * names on purpose, so that one stylesheet and one partial serve both.
 *
 * `dragType` is its own, so a card cannot be dragged from one tab into the other's list — the two
 * are different arrays, and such a drop would name an id the receiving list has never heard of.
 */
export const EXPEDITIONS_TAB = Object.freeze({
	path:       "system.expeditions",
	section:    "expeditions",
	contextKey: "expeditions",
	panel:      ".tab.expeditions",
	i18n:       "stonetop.gmToolkit.expeditions",
	dragType:   STONETOP_EXPEDITION_DRAG_TYPE,
	normalize:  normalizeExpedition,
	actions:    Object.freeze([
		Object.freeze({ selector: ".stonetop-gm-expedition-plan", run: planExpedition }),
		Object.freeze({ selector: ".stonetop-gm-expedition-run", run: (tab, id) => runExpedition(tab, id) }),
	]),
	// New expedition opens the wizard on the card it makes. A card made by a drop on empty space
	// (`createFrom`) does not: the GM was gathering, not planning. The trip's id is chosen FIRST, so
	// the card is made already bound (one write, one render, not add-then-bind), and the trip is
	// minted UNNAMED: the button's stock name is not a name, so the wizard's box shows its placeholder.
	onAdd: async tab => {
		const tripId = foundry.utils.randomID();
		await tab.add(tab.t("newName"), { fields: { tripId } });
		await ExpeditionDialog.openOnTrip({ mintId: tripId, title: "", mode: "plan" });
	},
	// The card's name and its trip's title are one name: a rename typed here reaches the trip. The
	// other way is ExpeditionDialog's title box (dialogs/expedition-card.js `writeCard`).
	onFieldSaved: (tab, id, key, value) => (key === "name" ? ExpeditionDialog.renameTrip(tab.card(id)?.tripId, value) : undefined),
});

export function withGmExpeditionsTab(Base) {
	return class GmExpeditionsTab extends Base {
		/**
		 * This tab, and every scrap of its state.
		 *
		 * The name is checked against AppV1's own members, as every field on this sheet has to be:
		 * a collision there is silent. `_expeditions` collides with nothing in Application,
		 * FormApplication or ActorSheet — nor with `_encounters`, the other one of these the sheet
		 * holds.
		 */
		_expeditions = new GmBundleTab(this, EXPEDITIONS_TAB);

		/**
		 * Publish the tab's context. Call from the host's getData. ASYNC: see `resolveBundleEntry`.
		 * Then the one fact this card has that the shared engine does not: whether its trip is
		 * still in the walkthrough's log (`markTripsOnTheRoad`).
		 */
		async _addGmExpeditionsContext(context) {
			await this._expeditions.addContext(context);
			const trips = ExpeditionDialog.loggedTrips();
			markTripsOnTheRoad(context.stonetop?.[EXPEDITIONS_TAB.contextKey], trips);
			this._tripMarksKey = tripMarksKey(trips);
		}

		/** The tab's interactions, delegated on the sheet root. Call from activateListeners. */
		_activateGmExpeditionsListeners(root) { return this._expeditions.activateListeners(root); }

		/** Save what is being TYPED before the sheet is redrawn under it. Call from _render and close. */
		_flushGmExpeditionEdits() { return this._expeditions.flushEdits(); }
	};
}
