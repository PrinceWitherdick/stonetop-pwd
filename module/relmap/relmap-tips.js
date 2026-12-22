// What a hover says about a person and a group, in every view of a board: the map window's tooltips
// (`_boardContext`) and the Scene's (scene/RelmapCanvasLayer.js `_tipAt`). One wording for both, so
// a face rested on in the window and on its Scene says the same thing.

import { format } from "../utils/i18n.js";
import { nameOnBoard } from "../utils/portrait.js";

/**
 * WHO SOMEBODY IS AND NOTHING ELSE: their name, every line of the label under it, and every chip they
 * wear, the ones behind "+N" too, in the order they are worn ("Simon, Deceased, Dead"). The whole label,
 * where the board cuts it short, and the hidden chips are read nowhere else.
 *
 * ⚠ NO INSTRUCTIONS (user, 2026-12-20: too much on a hover). Double-click for the sheet, drag,
 * right-click, Shift-click and Alt-drag are taught by the wiki.
 *
 * A GONE PERSON IS STILL MARKED IN WORDS, briefly ("(deleted actor)"): the dashed rim is a mark that has
 * to be learned, and this keeps it from being taken for a decoration.
 *
 * @param {object|null} node  the board's node, as read (`subtitle`, `chipLaid`).
 * @param {{name?: string, missing?: boolean}} who  what they are called on this board, and whether their
 *        actor has gone (`personOnBoard`).
 * @returns {string}
 */
export function personTip(node, { name = "", missing = false } = {}) {
	const label = String(node?.subtitle ?? "").split("\n").join(", ");
	const laid = node?.chipLaid;
	const worn = [...(laid?.rows ?? []).flat(), ...(laid?.hidden ?? [])];
	const called = [name, label, ...worn.map(chip => chip?.name)].filter(Boolean).join(", ");
	return missing ? format("stonetop.relmap.deletedActor", { name: called }) : called;
}

/**
 * A group's name and who is in it: "The hunters: Ordga, Simon".
 *
 * @param {object} graph  the board, for what each member is called.
 * @param {string} words  what the group's name chip says (an unnamed group's stand-in included).
 * @param {string[]} members  their ids, in the order the group lists them.
 * @returns {string}
 */
export function groupTip(graph, words, members = []) {
	const who = members.map(member => nameOnBoard(graph, member)).join(", ");
	return format("stonetop.relmap.groups.says", { name: words, who });
}
