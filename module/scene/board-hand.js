/**
 * THE MAP'S HAND UNDER CORE'S TOKENS: the people, lines and groups on a board's Scene answer a press
 * as the window's hand does, with the Tokens control picked rather than the map's.
 *
 * Core hands a press on the canvas to the active layer alone (Canvas#onClickLeft and the rest), and
 * under Tokens a press on open paper is the select box or the ruler. A token answers its own presses
 * all the same: it has a MouseInteractionManager of its own, and a press it takes goes no further. This
 * is the same for the board: a target as wide as the canvas that is only HIT where the board has
 * something to press (`wants`), with a manager of its own. Anywhere else the press falls through to
 * core, and a token over a face is hit first, being on the layer above.
 *
 * @param {object} seams
 * @param {(point: {x: number, y: number}) => boolean} seams.wants Whether a press at this canvas point
 *   is the board's.
 * @param {() => string} seams.cursor The cursor over what the pointer is on now.
 * @param {object} seams.permissions MouseInteractionManager permissions, keyed by action.
 * @param {object} seams.callbacks MouseInteractionManager callbacks, keyed by action.
 * @returns {PIXI.Container} The target, to be added to a layer drawn in canvas pixels.
 */
export function makeBoardHand({ wants, cursor, permissions, callbacks }) {
	const target = new PIXI.Container();
	// Asked in the target's own pixels, which are the canvas's: the layer it hangs in is not moved.
	target.hitArea = { contains: (x, y) => !!wants({ x, y }) };
	// The layer's cursor, read as PIXI asks it: the layer sets one cursor for whichever control is up.
	Object.defineProperty(target, "cursor", { get: cursor, set() {}, configurable: true });
	const Manager = foundry.canvas.interaction.MouseInteractionManager;
	target.mouseInteractionManager = new Manager(target, canvas.stage, permissions, callbacks).activate();
	return target;
}
