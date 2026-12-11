// Plan an Expedition: the prep a GM writes ahead of a trip (Book I p.340, "What to prep"), stored
// on the trip itself as `trip.plan` in the expedition log (utils/expedition-log-core.js), so the
// wizard and Run an Expedition read and write ONE record.
//
// Pure and Foundry-free: ids come from a `makeId` argument, and every import is pure. A plan's Die
// of Fate tables are the GM table model in data/fate-tables.js, shared with the world's tables.
// Guarded by tests/dialogs/expedition-plan-core.test.js.
//
// EVERY LIST ROW CARRIES AN `id`. `mergeLogs` merges a list row by row only when every row has
// one, and takes any other list whole, so two GMs each adding a waypoint keep both. A row stored
// without one (hand-edited data) gets a stand-in from its position, the same on every read.
//
// TEXT IS KEPT AS TYPED, never trimmed. The fields save on change without a render, so a value
// trimmed here would disagree with the box the GM is still looking at (the reason `wondersField`
// gives in data-models/fields.js).
//
// NOTHING HERE DELETES A ROW but `planWithoutRow`, which only the row's own remove button calls.
// A waypoint the route dropped, an eighth encounter, a table short of its die's faces are all
// flagged by the step, never refused or pruned.

import { roadLegs } from "../utils/trip-progress.js";
import { normalizeFateTable } from "../data/fate-tables.js";
import { someText } from "../sites/site-schema.js";
import { isBlankText as blank, isPlainObject as isObject } from "../utils/strings.js";
import { moveWithin } from "../utils/list-reorder.js";

/** The book's "up to 7 encounters" (Book I p.340): a guide the step flags, never a cap. */
export const PLAN_ENCOUNTER_GUIDE = 7;
/** The plan's lists, in the order the wizard shows them. */
export const PLAN_LISTS = ["waypoints", "encounters", "fateTables"];

const str = value => (typeof value === "string" ? value : "");
const asList = value => (Array.isArray(value) ? value : []);
const rowId = (raw, prefix, index) => (typeof raw?.id === "string" && raw.id ? raw.id : `${prefix}-${index}`);
export function normalizeWaypoint(raw, index = 0) {
	const w = isObject(raw) ? raw : {};
	return {
		id:           rowId(w, "plan-wp", index),
		kind:         w.kind === "leg" ? "leg" : "poi",
		name:         str(w.name),
		time:         str(w.time),
		description:  str(w.description),
		impressions:  str(w.impressions),
		questions:    str(w.questions),
		challengeIds: asList(w.challengeIds).filter(id => typeof id === "string" && id),
		notes:        str(w.notes),
		done:         w.done === true,
		routeKey:     str(w.routeKey),
	};
}

export function normalizeEncounter(raw, index = 0) {
	const e = isObject(raw) ? raw : {};
	return { id: rowId(e, "plan-enc", index), title: str(e.title), text: str(e.text), used: e.used === true };
}

const NORMALIZERS = { waypoints: normalizeWaypoint, encounters: normalizeEncounter, fateTables: normalizeFateTable };

/** `{ why, waypoints, encounters, fateTables }` from anything, never throwing. */
export function normalizePlan(raw) {
	const p = isObject(raw) ? raw : {};
	return {
		why:        str(p.why),
		waypoints:  asList(p.waypoints).map(normalizeWaypoint),
		encounters: asList(p.encounters).map(normalizeEncounter),
		fateTables: asList(p.fateTables).map(normalizeFateTable),
	};
}

const WAYPOINT_TEXT = ["name", "time", "description", "impressions", "questions", "notes"];

/** Whether the GM wrote anything: a why, or a row with any text in it. */
export function planHasContent(plan) {
	const p = normalizePlan(plan);
	if (!blank(p.why)) return true;
	if (p.waypoints.some(w => someText(w, WAYPOINT_TEXT) || w.challengeIds.length)) return true;
	if (p.encounters.some(e => !blank(e.title) || !blank(e.text))) return true;
	return p.fateTables.some(t => !blank(t.title) || !!t.rollTable || t.rows.some(r => !blank(r.text)));
}

const legKey = leg => `leg:${leg.fromName}>${leg.toName}`;
const poiKey = name => `poi:${name}`;

/**
 * The route as plan rows: the origin, then each leg followed by the place it reaches. A place the
 * route visits twice (out and back) is one row, at its first visit, as is a leg walked twice.
 */
export function routeWaypoints(route) {
	const legs = asList(route?.legs);
	if (!legs.length) return [];
	const rows = [{ kind: "poi", routeKey: poiKey(legs[0].fromName), name: str(legs[0].fromName), time: "" }];
	for (const leg of legs) {
		rows.push({ kind: "leg", routeKey: legKey(leg), name: `${leg.fromName} to ${leg.toName}`, time: str(leg.time) });
		rows.push({ kind: "poi", routeKey: poiKey(leg.toName), name: str(leg.toName), time: "" });
	}
	const seen = new Set();
	return rows.filter(row => !seen.has(row.routeKey) && seen.add(row.routeKey));
}

/**
 * Every route row the list lacks, added in route order; nothing removed, nothing reordered, no
 * typed text touched. A row already present only takes the route's time when its own is blank.
 *
 * A missing row goes straight after the last route row placed so far, so a stop the GM added to
 * the route lands between its neighbours and a hand-added row stays where the GM put it.
 */
export function syncWaypointsFromRoute(waypoints, route, makeId) {
	const out = asList(waypoints).map(normalizeWaypoint);
	let prev = -1;
	for (const want of routeWaypoints(route)) {
		const at = out.findIndex(w => w.routeKey === want.routeKey);
		if (at >= 0) {
			if (blank(out[at].time) && want.time) out[at] = { ...out[at], time: want.time };
			prev = Math.max(prev, at);
			continue;
		}
		prev += 1;
		out.splice(prev, 0, normalizeWaypoint({ ...want, id: makeId() }));
	}
	return out;
}

/** Ids of rows written for a place or leg the plotted route no longer has. No route judges nothing. */
export function offRouteIds(waypoints, route) {
	const keys = new Set(routeWaypoints(route).map(w => w.routeKey));
	if (!keys.size) return new Set();
	return new Set(asList(waypoints).map(normalizeWaypoint)
		.filter(w => w.routeKey && !keys.has(w.routeKey))
		.map(w => w.id));
}

/**
 * Each row's place in the trip: "walked", "next", "ahead", or "" for a row that is not on the
 * route. A leg reads its road panel row (`roadLegs`); a place reads the leg that reaches it; the
 * origin is "next" until they set out or travel a leg.
 */
export function waypointStates(waypoints, route, reached, { setOut = false } = {}) {
	const legs = roadLegs(route, reached);
	const states = new Map();
	if (!legs.length) {
		for (const w of asList(waypoints).map(normalizeWaypoint)) states.set(w.id, "");
		return states;
	}
	const byLeg = new Map(legs.map(leg => [legKey(leg), leg.state]));
	const byPlace = new Map();
	byPlace.set(poiKey(legs[0].fromName), reached > 0 || setOut ? "walked" : "next");
	legs.forEach((leg, i) => {
		const key = poiKey(leg.toName);
		if (!byPlace.has(key)) byPlace.set(key, i < reached ? "walked" : i === reached ? "next" : "ahead");
	});
	for (const w of asList(waypoints).map(normalizeWaypoint)) {
		const map = w.kind === "leg" ? byLeg : byPlace;
		states.set(w.id, (w.routeKey && map.get(w.routeKey)) || "");
	}
	return states;
}

// ── List operations ──────────────────────────────────────────────────────────────────────────
// Each takes a plan (any shape) and returns a fresh normalized one; `list` is one of PLAN_LISTS.

const listOf = (plan, list) => (PLAN_LISTS.includes(list) ? plan[list] : null);

/** One field of one row set to `value`. An unknown row or list changes nothing. */
export function planWithRowField(plan, list, id, key, value) {
	const p = normalizePlan(plan);
	const rows = listOf(p, list);
	if (!rows || key === "id") return p;
	const normalize = NORMALIZERS[list];
	return { ...p, [list]: rows.map((row, i) => (row.id === id ? normalize({ ...row, [key]: value }, i) : row)) };
}

/** `row` appended (normalized, keeping the id it carries). */
export function planWithRow(plan, list, row) {
	const p = normalizePlan(plan);
	const rows = listOf(p, list);
	if (!rows) return p;
	return { ...p, [list]: [...rows, NORMALIZERS[list](row, rows.length)] };
}

/** The row with `id` taken out. The ONLY path that removes a row: its own remove button. */
export function planWithoutRow(plan, list, id) {
	const p = normalizePlan(plan);
	const rows = listOf(p, list);
	if (!rows) return p;
	return { ...p, [list]: rows.filter(row => row.id !== id) };
}

/** The row with `id` moved by `delta` places, clamped; the plan unchanged at either end. */
export function planWithRowMoved(plan, list, id, delta) {
	const p = normalizePlan(plan);
	const rows = listOf(p, list);
	const from = rows ? rows.findIndex(row => row.id === id) : -1;
	const next = from < 0 ? null : moveWithin(rows, from, from + delta);
	return next ? { ...p, [list]: next } : p;
}

/** A waypoint's `challengeIds` with `chartId` put in (`on`) or taken out. */
export function planWithChallenge(plan, waypointId, chartId, on) {
	const p = normalizePlan(plan);
	return {
		...p,
		waypoints: p.waypoints.map(w => {
			if (w.id !== waypointId) return w;
			const ids = w.challengeIds.filter(id => id !== chartId);
			return { ...w, challengeIds: on ? [...ids, chartId] : ids };
		}),
	};
}
