/**
 * The roomiest step that fits, found by halving.
 *
 * `fits(step)` lays the thing out at that step and says whether it fits. A later step never fits
 * less, so the range splits cleanly: a handful of layouts however long the list, and one for
 * something that fits as it stands, which is nearly always. Shared by the printed page
 * (print/print-fit.js), the NPC and monster name fit (sheet-chrome.js#fitDisplayName) and the
 * character's name plate (actors/character/name-plate-fit.js). tests/print/print-fit.test.js.
 *
 * `from` starts the search at a step other than the first: the last answer, for a caller that
 * refits on every render and every frame of a window drag. When that answer still holds, two
 * layouts confirm it (it fits, the step before does not) instead of a search from the top.
 *
 * @param {Array} steps  roomiest first
 * @param {(step: any) => boolean} fits
 * @param {number} [from=0] the index to try first
 * @returns {{step: any, fits: boolean}} the step to leave it at, and whether it fits there.
 *   `fits: false` only at the last step, when nothing fits: the caller decides what that means.
 */
export function largestFitting(steps, fits, from = 0) {
	if (!steps.length) return { step: null, fits: false };
	// lo: the last index known not to fit (-1: none known). hi: the first known to fit (past the
	// end: none yet).
	let lo = -1;
	let hi = steps.length;
	const start = Math.min(Math.max(Math.trunc(from) || 0, 0), steps.length - 1);
	if (!fits(steps[start])) lo = start;
	else if (start === 0) hi = 0;
	else if (fits(steps[start - 1])) hi = start - 1;
	else return { step: steps[start], fits: true };
	while (hi - lo > 1) {
		const mid = (lo + hi) >> 1;
		if (fits(steps[mid])) hi = mid; else lo = mid;
	}
	return hi < steps.length ? { step: steps[hi], fits: true } : { step: steps.at(-1), fits: false };
}
