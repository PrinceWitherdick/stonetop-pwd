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

/** What somebody on a board is called, for a sentence about them: `personOnBoard`'s name. */
export function nameOnBoard(graph, id) {
	return personOnBoard(graph?.nodes?.[id]).name;
}

/**
 * Everybody on a board as rows for a chooser: the id the board knows them by and `personOnBoard`, in
 * name order.
 *
 * ONE BUILDER FOR EVERY VIEW. This was written twice over, and the two had come apart: one listed the
 * STORED name in whatever order the flag came back in, the other the live actor's name sorted. Somebody
 * renamed on their sheet appeared under two different names in two lists on the same board, and the
 * unsorted one was in an order nothing could predict, which on a map of forty people is a list you
 * have to read all of.
 *
 * THE ACTOR IS PART OF THE ROW because the chooser sorts by it: the people picker offers the village's
 * own lists, and a row that carried only a name would land everybody under "Everyone else".
 */
export function peopleOnBoard(graph) {
	return Object.keys(graph?.nodes ?? {})
		.map(id => ({ id, ...personOnBoard(graph.nodes[id]) }))
		// By name, then by id: two people can share a name, and object key order is not stable across a
		// flag merge (see relmap-store.js `edgesBetween`).
		.sort((a, b) => (a.name === b.name ? (a.id < b.id ? -1 : 1) : a.name < b.name ? -1 : 1));
}
