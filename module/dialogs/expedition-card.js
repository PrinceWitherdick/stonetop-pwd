// The GM Toolkit card bound to a trip, from the expedition window's side of the join.
//
// The plan lives on the trip (dialogs/expedition-plan.js); the documents gathered for it and the
// rich notes stay on the toolkit card (`system.expeditions` on the toolkit actor,
// actors/gmtoolkit/gm-expeditions-tab.js), joined by the card's `tripId`. Plan an Expedition reads
// and writes them THROUGH the card, so there is never a second copy to drift.
//
// WRITTEN THROUGH AN ActorListStore over the toolkit actor, the sheet's own protocol: whole-array
// writes, every row through `normalizeExpedition` (a normalizer that dropped `tripId` would unbind
// every other card), and the same per-list queue as the sheet's store, so a drop here and a note
// committed on the sheet in one tick both land.
//
// NEVER IMPORTS gm-expeditions-tab.js, which imports ExpeditionDialog: the card's shape comes from
// gm-bundle-tab.js, so the dialog side imports this file statically.
// Guarded by tests/dialogs/expedition-card.test.js.

import { theGmToolkit } from "../actors/gmtoolkit/gm-toolkit-actor.js";
import {
	EXPEDITION_CARDS, entriesWith, entriesWithNote, entriesWithout, normalizeExpedition,
} from "../actors/gmtoolkit/gm-bundle-tab.js";
import { ActorListStore } from "../actors/gmtoolkit/actor-list-store.js";

const storeFor = actor => new ActorListStore({ actor }, {
	path:           EXPEDITION_CARDS.path,
	normalize:      normalizeExpedition,
	writeFailedKey: `${EXPEDITION_CARDS.i18n}.writeFailed`,
});

/** Whether the world has a GM Toolkit to keep a card on. */
export function hasToolkit() {
	return !!theGmToolkit();
}

/** `{ actor, card }` for the card bound to `tripId`, or null (no id, no toolkit, no such card). */
export function cardForTrip(tripId) {
	if (!tripId) return null;
	const actor = theGmToolkit();
	// Found raw and normalized alone: this runs on every render of the expedition window.
	const rows = actor?.system?.expeditions;
	const raw = Array.isArray(rows) ? rows.find(row => row?.tripId === tripId) : null;
	return raw ? { actor, card: normalizeExpedition(raw) } : null;
}

/**
 * Apply `change` to one card and write the list. `change(card)` returns the new card, or null for
 * no write. Resolves whether the write landed (true for no write), as ActorListStore#mutate does.
 * `options` are ActorListStore#mutate's (`render: false` for a text edit).
 */
export function writeCard(actor, cardId, change, options) {
	if (!actor || !cardId) return Promise.resolve(true);
	return storeFor(actor).mutate(list => {
		const at = list.findIndex(row => row.id === cardId);
		const next = at < 0 ? null : change(list[at]);
		if (!next) return null;
		list[at] = normalizeExpedition(next);
		return list;
	}, options);
}

// One card's gathered rows through a bundle-tab row edit (gm-bundle-tab.js#entriesWith and its
// siblings), which returns null for no write.
const writeEntries = (actor, cardId, edit, options) => writeCard(actor, cardId, card => {
	const entries = edit(card.entries);
	return entries ? { ...card, entries } : null;
}, options);

/**
 * The card bound to this trip, created (named `label`, bound by `tripId`) when there is none. Null
 * when the world has no GM Toolkit to hold one, or the write did not land.
 */
export async function ensureCardForTrip(trip, label) {
	if (!trip?.id) return null;
	const found = cardForTrip(trip.id);
	if (found) return found;
	const actor = theGmToolkit();
	if (!actor) return null;
	let card = null;
	const wrote = await storeFor(actor).mutate(list => {
		// Asked again in the turn: a second press while the first was writing finds its card.
		card = list.find(row => row.tripId === trip.id) ?? null;
		if (card) return null;
		card = normalizeExpedition({ id: foundry.utils.randomID(), name: String(label ?? "").trim(), tripId: trip.id });
		return [...list, card];
	});
	return wrote && card ? { actor, card } : null;
}

/** Gather a document onto the card, at the end. */
export function addCardEntry(actor, cardId, entry) {
	return writeEntries(actor, cardId, rows => entriesWith(rows, entry));
}

/** Take one gathered document off the card. */
export function removeCardEntry(actor, cardId, entryId) {
	return writeEntries(actor, cardId, rows => entriesWithout(rows, entryId));
}

/** One gathered document's note. No write when unchanged, and no render: it saves on blur, as the toolkit's does. */
export function setCardEntryNote(actor, cardId, entryId, note) {
	return writeEntries(actor, cardId, rows => entriesWithNote(rows, entryId, note), { render: false });
}
