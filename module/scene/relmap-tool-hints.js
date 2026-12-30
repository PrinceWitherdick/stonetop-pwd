// The map tools' hints on the Scene controls' bar, set flush left (stonetop.css, "THE MAP'S TOOL HINTS
// READ FROM THE LEFT").
//
// Core puts the classes named in `data-tooltip-class`, on what is pointed at or anything holding it, on
// its one tooltip. So the bar wears ours while the map's tools are the ones on it, and nothing else on
// the page is asked about it. The stylesheet used to ask instead, with `body:has(…)`, which made every
// later change to the page restyle all of it (tests/styles/has-cost.test.js).

/** The Scene controls' bar of tools, core's own id in v13 and v14. */
const TOOLS_BAR = "scene-controls-tools";

/** The class a tooltip opened from the map's tools wears. */
export const MAP_HINT_CLASS = "stonetop-relmap-hint";

/**
 * Put the class on the tools bar, or take it off again.
 *
 * ⚠ ONLY OUR OWN IS TAKEN OFF: the attribute is core's, and another module may have set one here.
 *
 * @param {boolean} onMap     whether the map's control is the one picked
 * @param {Document} [doc]
 */
export function markMapToolHints(onMap, doc = globalThis.document) {
	const bar = doc?.getElementById?.(TOOLS_BAR);
	if (!bar) return;
	if (onMap) bar.dataset.tooltipClass = MAP_HINT_CLASS;
	else if (bar.dataset.tooltipClass === MAP_HINT_CLASS) delete bar.dataset.tooltipClass;
}
