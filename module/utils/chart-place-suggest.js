// Which of Book II's charted places a trip is likely bound for (data/chart-places.js).
//
// A SUGGESTION AND NEVER A RULING. Three of the five are not places a leg of the travel table
// reaches, so nothing here can know a trip goes into the Fen; it can only notice that the GM said
// so or drew a way there. What it returns decides which place the chooser opens on and whether the
// step mentions one, and a miss costs one extra click: every place is always on the chooser.
//
// Pure: no Foundry globals, so the suite can ask it directly.

import { CHART_PLACES } from "../data/chart-places.js";
import { captionsOnMap, travelMap } from "../data/travel-times.js";
import { spotDistance } from "./custom-route.js";

/** Does the route arrive at one of these travel-table places? The start does not count: leaving a place is not going there. */
function reaches(route, slugs = []) {
	return (route?.legs ?? []).some(leg => slugs.includes(leg.to));
}

/** Does a hand-drawn way put a bare mark within reach of this region's lettering? */
function marksNear(route, caption) {
	if (!caption || !route?.custom || route.tier !== caption.map) return false;
	const at = captionsOnMap(caption.map).find(c => c.slug === caption.slug);
	const aspect = travelMap(caption.map)?.printedAspect;
	if (!at) return false;
	return route.legs.some(leg => leg.toSpot && spotDistance(leg.toSpot, at, aspect) <= caption.reach);
}

/**
 * The charted places this trip looks bound for, in the book's order.
 *
 * @param {object} p
 * @param {object|null} [p.route]  the trip's route, as `journeyRoute` answers it
 * @param {string} [p.text]        what the GM wrote for the trip: its name, its destination and route
 * @returns {object[]} entries of CHART_PLACES
 */
export function suggestedChartPlaces({ route = null, text = "" } = {}) {
	const said = String(text ?? "");
	return CHART_PLACES.filter(({ suggest }) => reaches(route, suggest.stops)
		|| marksNear(route, suggest.caption)
		|| (!!suggest.words && suggest.words.test(said)));
}
