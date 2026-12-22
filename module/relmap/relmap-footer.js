// The map window's footer controls that a Scene's Map tools (scene/SceneToolsWindow.js) draws too:
// the weight dials, the Undo and Redo pair, and the live region either speaks through. Here rather than in the window's module so Map tools
// takes these and not the whole window with them.

import { format, localize } from "../utils/i18n.js";
import { setTooltip } from "../utils/set-tooltip.js";
import { escHtml } from "../utils/strings.js";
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
function paintHistoryButton(button, { can, what, way, said: why = "", tip = true }) {
	if (!button) return;
	button.disabled = !can;
	const said = why || (can
		? format(`stonetop.relmap.history.${way}Hint`, { what })
		: localize(`stonetop.relmap.history.${way}Nothing`));
	// A PRESS THAT WOULD TAKE BACK says, in a paragraph of its own, that it takes back only the reader's
	// own changes -- the same way the weight dials set off theirs (`stonetop.relmap.weightYours`).
	const yours = can && !why && way === "back" ? localize("stonetop.relmap.history.backYours") : "";
	// ESCAPED WHEN IT IS HTML, AND TEXT OTHERWISE: `what` is the reader's own change, and it carries
	// names anybody at the table can type ("taking Ordga off"). Core draws a plain `data-tooltip` as
	// HTML, and `data-tooltip-text` as text, where a line break cannot show (STYLEGUIDE.md, section 9).
	if (!tip) setTooltip(button, "");
	else if (yours) setTooltip(button, `${escHtml(said)}<br><br>${escHtml(yours)}`);
	else setTooltip(button, said, { text: true });
	button.setAttribute("aria-label", yours ? `${said} ${yours}` : said);
}

/**
 * Both of a view's Undo and Redo buttons, told what a press would do along `history`: the window's
 * footer and the Scene's Map tools paint the same pair this one way.
 *
 * REPAINTED RATHER THAN RENDERED, and DISABLED rather than hidden. What they can do changes on every
 * edit the reader makes, and a pair of buttons that appeared and vanished as the reader worked would
 * shuffle every other tool on the bar sideways under the pointer.
 *
 * @param {HTMLElement|null} root  holds the two buttons (`data-relmap-action` undo and redo).
 * @param {object} history  the board's history (relmap-history.js `RelmapHistory`).
 * @param {{forced?: boolean, tip?: boolean}} [opts]  `forced`: Arrange is on, so both stand down and say
 *        why (nothing the forces do is in the history until Keep); `tip`: see `paintHistoryButton`.
 */
export function paintHistoryPair(root, history, { forced = false, tip = true } = {}) {
	if (!root || !history) return;
	const said = forced ? localize("stonetop.relmap.forces.noUndo") : "";
	paintHistoryButton(root.querySelector("[data-relmap-action='undo']"), {
		can: !said && history.canUndo, what: history.undoLabel, way: "back", said, tip,
	});
	paintHistoryButton(root.querySelector("[data-relmap-action='redo']"), {
		can: !said && history.canRedo, what: history.redoLabel, way: "forward", said, tip,
	});
}

/**
 * Listen to `history`, so a view's Undo pair follows every change to it, from this view or any other of
 * the same board; moved over when the view is showing another board's history. Hands back what the view
 * keeps until next time (`{history, stop}`, or null for no history), and `listener` is not subscribed
 * twice to one history.
 *
 * @param {{history: object, stop: Function}|null} watching  what the last call handed back.
 * @param {object|null} history
 * @param {Function} listener
 */
export function watchHistory(watching, history, listener) {
	if (watching?.history === history) return watching;
	watching?.stop();
	return history ? { history, stop: history.subscribe(listener) } : null;
}

/**
 * Say `message` in the view's live region (`.stonetop-relmap-live`), for a reader who cannot see the
 * board or the dial change. The window's and the Map tools' one way of speaking.
 */
export function announce(root, message) {
	const live = root?.querySelector?.(".stonetop-relmap-live");
	if (live) live.textContent = message;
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
			// ⚠ ONE HINT PER DIAL AND A NAME PER BUTTON. Each hint says first which dial it is, then, in a
			// paragraph of its own after a blank line, that the dial is the reader's alone: the same
			// string on every dial (`stonetop.relmap.weightYours`), since a reader rests on one dial and
			// reads its tooltip alone, never all four together. AS HTML: core draws a plain
			// `data-tooltip` as HTML, and both strings are the system's own words, never anything a
			// reader typed.
			hint: `${localize(`stonetop.relmap.weights.${key}.hint`)}<br><br>${localize("stonetop.relmap.weightYours")}`,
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
