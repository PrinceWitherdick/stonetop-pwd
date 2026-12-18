// Who somebody on a relationship board is, as every view of it shows them (the map's window and its
// Scene, module/scene/).

import { resolveSync } from "./foundry-compat.js";
import { localize } from "./i18n.js";
import { documentPortraitFrame, portraitOrNone } from "./portrait-frame.js";

/**
 * Who somebody on a board is, as every view of it shows them: the live actor's name and picture where
 * the node's uuid resolves, the stored ones otherwise. The picture is framed by the actor's own
 * portrait frame (utils/portrait-frame.js), so a face is cropped the same on the board as on the sheet.
 *
 * ONE ANSWER FOR THE WINDOW AND THE SCENE. Spelled in two places, the two once disagreed, and one
 * person stood on the same board under two names.
 *
 * `missing` is a person the map knows by uuid whose actor no longer resolves. A node with NO uuid is a
 * different thing, somebody typed onto the board who never had an actor, and is never missing.
 *
 * @param {object} [node]  a node of a normalized graph.
 * @returns {{name: string, actor: object|null, frame: object|null,
 *            portrait: {src: string|null, style: string, framed: boolean}, missing: boolean}}
 *          `frame` is the actor's portrait frame, for a view that crops by its rectangle (the Scene).
 */
export function personOnBoard(node) {
	const actor = node?.uuid ? resolveSync(node.uuid) : null;
	const frame = documentPortraitFrame(actor);
	return {
		name: actor?.name || node?.name || localize("stonetop.relmap.someone"),
		actor,
		frame,
		portrait: portraitOrNone(actor?.img ?? node?.img, frame),
		missing: !!node?.uuid && !actor,
	};
}
