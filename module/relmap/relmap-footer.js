// The map window's footer controls that a Scene's Map tools (scene/SceneToolsWindow.js) draws too:
// the weight dials and the Undo and Redo pair. Here rather than in the window's module so Map tools
// takes these and not the whole window with them.

import { format, localize } from "../utils/i18n.js";
import { setTooltip } from "../utils/set-tooltip.js";
import { paintDial } from "./relmap-bar-words.js";
import {
	RELMAP_WEIGHTS, RELMAP_WEIGHT_BASE, RELMAP_WEIGHT_MAX, RELMAP_WEIGHT_MIN, RELMAP_WEIGHT_SPLIT, RELMAP_WEIGHT_STEP,
	getWeights, setWeights,
} from "./relmap-weights.js";

/**
 * ONE GLYPH APIECE FOR THE CORNER OVER THE BOARD, and each is a picture of the thing it resizes
 * rather than of the act of resizing it: a solid triangle, a plain rule, a letter.
 *
 * ⚠ SIMPLE SHAPES ON PURPOSE. These are painted at about fourteen pixels in a strip that fades
 * under the pointer, and a busy glyph at that size reads as a smudge -- which is the one thing the
 * corner exists to fix. Each of the three has to be recognisable at a glance and, more to the
 * point, apart from the other two.
 *
 * Here rather than in `languages/en.json` for the reason every other icon in this window is: an
 * icon is not a translation.
 */
const WEIGHT_ICONS = Object.freeze({
	head: "fas fa-play",
	// ⚠ A DIAGONAL AND NOT A RULE, which was the first answer and was wrong for a reason no
	// amount of staring at the code would have shown: the button immediately to its right is the
	// one that makes this weight SMALLER, and it wears a minus. A horizontal rule beside a minus
	// sign is the same shape twice, a few pixels apart, in a strip the size of a postage stamp. A
	// slash is unmistakably not an operator, and it is also what a line on this board actually
	// looks like -- the strokes run corner to corner between faces, never flat.
	line: "fas fa-slash",
	word: "fas fa-font",
	// A PERSON AND A TAG, because what this dial moves is the writing under a face -- the name and
	// the label under it -- and not the writing along a line, which the `fa-font` beside it has.
	name: "fas fa-user-tag",
});

/**
 * Undo or Redo, told what a press would do: the window's pair and the Scene's Map tools' pair.
 *
 * @param {HTMLButtonElement|null} button
 * @param {{can: boolean, what: string, way: "back"|"forward", said?: string}} state  `said`: a reason it
 *        stands down that is not an empty history (Arrange, for one). `tip: false`: no hover tooltip,
 *        only the spoken name (the Map tools window shows none).
 */
export function paintHistoryButton(button, { can, what, way, said: why = "", tip = true }) {
	if (!button) return;
	button.disabled = !can;
	const said = why || (can
		? format(`stonetop.relmap.history.${way}Hint`, { what })
		: localize(`stonetop.relmap.history.${way}Nothing`));
	// AS TEXT: `what` is the reader's own change, and it carries names anybody at the table can type
	// ("taking Ordga off"). Core draws a plain `data-tooltip` as HTML.
	setTooltip(button, tip ? said : "", { text: true });
	button.setAttribute("aria-label", said);
}

/** What a dial's readout says, and what is announced when it moves: "Names at 120%". */
export function weightNowWords(key, pct) {
	return format("stonetop.relmap.weightNow", { name: localize(`stonetop.relmap.weights.${key}.name`), pct });
}

/**
 * The dials, as the footer and the Scene's Map tools both draw them (`relmapDial` in either template).
 *
 * ONE BUILDER, because there are two writers: this, for the markup a render lays down, and the window's
 * `_paintWeights`, for the same readouts after a press. They agree about the words by both asking
 * `stonetop.relmap.weights.<key>.name` and about the numbers by both asking `getWeights`.
 *
 * THE ORDER IS `RELMAP_WEIGHTS`' OWN, which runs from the smallest mark on the board to the largest --
 * a speck at the end of one line, a hair the length of the board, then words. See there; it is the
 * order a reader who has just found they cannot see something reaches in.
 */
export function weightDials(weights = getWeights()) {
	return RELMAP_WEIGHTS.map(key => {
		const pct = weights[key];
		const name = localize(`stonetop.relmap.weights.${key}.name`);
		return {
			key,
			pct,
			name,
			icon: WEIGHT_ICONS[key],
			// ⚠ ONE HINT PER DIAL AND A NAME PER BUTTON. Three tooltips each explaining that this is the
			// reader's own and touches nobody else's board would be the same paragraph three times over on
			// one line of a footer; what each dial needs to say for itself is which of the three it is.
			hint: localize(`stonetop.relmap.weights.${key}.hint`),
			up: format("stonetop.relmap.weightUp", { name }),
			down: format("stonetop.relmap.weightDown", { name }),
			// THE READOUT IS THE WAY BACK, and it says so rather than being a number that mysteriously
			// responds to a click. Dead at the base, where there is nowhere to go.
			reset: format("stonetop.relmap.weightReset", { name, pct: RELMAP_WEIGHT_BASE }),
			now: weightNowWords(key, pct),
			atBase: pct === RELMAP_WEIGHT_BASE,
			atMax: pct === RELMAP_WEIGHT_MAX,
			atMin: pct === RELMAP_WEIGHT_MIN,
		};
	});
}

/**
 * The dials split where the footer draws its rule: up to and including `RELMAP_WEIGHT_SPLIT`, then the
 * rest. The template puts the rule and the captions box between the two.
 */
export function weightRuns(weights = getWeights()) {
	const dials = weightDials(weights);
	const cut = dials.findIndex(dial => dial.key === RELMAP_WEIGHT_SPLIT) + 1;
	return { weightsBefore: dials.slice(0, cut), weightsAfter: dials.slice(cut) };
}

/**
 * A press on one dial, from any view: one step lighter or heavier, or (a step of 0, the readout) back
 * to the base. Answers the record before and after, or null for a press that is not on a dial.
 *
 * Writing the setting is all a view has to do to be redrawn: every open window and the Scene follow it
 * (`followWeights`, and the Scene's `LOOK_SETTINGS`).
 */
export function stepWeight(button) {
	const key = button?.dataset?.relmapWeight;
	if (!RELMAP_WEIGHTS.includes(key)) return null;
	const step = Number(button.dataset.relmapStep) || 0;
	const was = getWeights();
	// A STEP OF ZERO IS THE READOUT, and the readout is the way back to the base. Written as a step
	// rather than as a third action because it is the same question about the same one of the three.
	const want = step === 0 ? RELMAP_WEIGHT_BASE : was[key] + step * RELMAP_WEIGHT_STEP;
	return { key, was, next: setWeights({ [key]: want }) };
}

/** One dial's readout and its two arrows, told where the record now stands (`paintDial`). */
export function paintWeightDials(root, weights = getWeights()) {
	for (const key of RELMAP_WEIGHTS) {
		const pct = weights[key];
		paintDial(root, `[data-relmap-weight="${key}"]`, {
			pct, min: RELMAP_WEIGHT_MIN, max: RELMAP_WEIGHT_MAX, base: RELMAP_WEIGHT_BASE,
			now: weightNowWords(key, pct),
		});
	}
}
