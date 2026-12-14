/**
 * The circles of a resource track (a move's uses, an arcanum's charges, a pouch's Stock), as the
 * `resourceChecks` and `resourceGroups` Handlebars helpers hand them to the templates. PURE.
 *
 * Each circle is an empty `<button>`: nothing inside it for a screen reader to read, and the
 * label printed beside some of them ("low ammo") is not tied to it. So each carries its own
 * `name` ("Uses 2 of 3: low ammo"), which the templates print as its aria-label.
 * tests/utils/resource-checks.test.js; tests/templates/icon-conventions.test.js keeps every empty
 * control named.
 */

/** Labels that say one thing, after the last circle: what the whole row counts. */
const isUnitRow = labels => labels.length > 1 && !!labels.at(-1) && !labels.slice(0, -1).some(Boolean);

/**
 * `labels` for a track of `max` circles. A label sits after the circle it is beside, so the unit the book
 * prints after a row ("○○○○○ hours") is the last circle's; where the track is longer or shorter than the
 * one it was written for (Provisions are however many were foraged), the unit moves to its new end.
 * @returns {string[]}
 */
export function fitTrackLabels(labels, max) {
	const own = Array.isArray(labels) ? labels : [];
	if (own.length === max || max < 1 || !isUnitRow(own)) return own;
	return [...Array.from({ length: max - 1 }, () => ""), own.at(-1)];
}

/**
 * The labels of a track of `max` circles, from those typed on a form that opened on one of `was`. A unit on
 * the old last circle moves to the new one; any other label stays at the circle it was typed beside.
 * @returns {string[]}
 */
export function resizeTrackLabels(typed, was, max) {
	const moved = typed.length === was ? fitTrackLabels(typed, max) : typed;
	return Array.from({ length: max }, (_, i) => moved[i] ?? "");
}

/** What a track of `max` circles counts ("hours", "uses"), or null where its labels name single circles. */
export function trackUnit(labels, max) {
	const fitted = fitTrackLabels(labels, max);
	return fitted.length === max && isUnitRow(fitted) ? fitted.at(-1) : null;
}

/** A circle's spoken name: the track's title (or "Mark"), which one of how many, and its label. */
export function resourceCheckName(title, index, max, label = null) {
	const what = String(title ?? "").trim() || "Mark";
	return `${what} ${index + 1} of ${max}${label ? `: ${label}` : ""}`;
}

/**
 * A row of `count` pips with `filled` of them set, as the sheet's Loyalty and Readiness pips draw
 * them: `{ index, filled, label }`, `label` being the pip's spoken name ("Readiness 2 of 3").
 */
export function pipRow(title, filled, count) {
	return Array.from({ length: count }, (_, i) => ({ index: i, filled: i < filled, label: resourceCheckName(title, i, count) }));
}

/**
 * Readiness circles: `cap` of them, or as many as are held when more are (a shield dropped
 * mid-fight), so an over-held pool stays visible and spendable.
 */
export function readinessPips(held, cap) {
	return pipRow("Readiness", held, Math.max(cap, held));
}

/** Every circle of `resource`, in order: `{ checked, label, index, name }`. */
export function resourceCheckItems(resource) {
	if (!resource) return [];
	const { current, max, title } = resource;
	const labels = fitTrackLabels(resource.labels, max);
	const unit = title ? null : trackUnit(labels, max);
	return Array.from({ length: max }, (_, i) => ({
		checked: i < current,
		label: labels[i] || null,
		index: i,
		name: unit ? resourceCheckName(unit, i, max) : resourceCheckName(title, i, max, labels[i] || null),
	}));
}

/**
 * The same circles chunked into fixed-size groups (default 5), so a long track reads in fives.
 * Each keeps its absolute index; groups stay atomic so they never split across a wrapped row.
 */
export function resourceCheckGroups(resource, size) {
	const items = resourceCheckItems(resource);
	const n = Number(size) > 0 ? Number(size) : 5;
	const groups = [];
	for (let i = 0; i < items.length; i += n) groups.push(items.slice(i, i + n));
	return groups;
}
