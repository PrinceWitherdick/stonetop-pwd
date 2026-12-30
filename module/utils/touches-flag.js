// Whether a document update wrote, or removed, a flag, or changed somebody's face. Guarded by
// tests/utils/touches-flag.test.js and tests/relmap/relmap-faces.test.js.
//
// An update hook sees a removal of a key as a `-=key` entry on v13 and as the bare key holding a
// ForcedDeletion on v14, so both a key and its `-=` spelling count. So does the system's whole flag
// scope being rubbed out, in either core's spelling (`deletionTarget`): that takes every flag with it.

import { SYSTEM_ID } from "../system-id.js";
import { deletionTarget } from "./foundry-compat.js";

/** Whether one level of an update object sets or removes `key`. */
export function touchesKey(scoped, key) {
	return typeof scoped === "object" && scoped !== null && (key in scoped || `-=${key}` in scoped);
}

/** Whether an update wrote, or removed, one of this system's top-level flags. */
export function touchesFlag(changed, flag) {
	const flags = changed?.flags;
	if (typeof flags !== "object" || flags === null) return false;
	if (Object.entries(flags).some(([key, value]) => deletionTarget(key, value) === SYSTEM_ID)) return true;
	return touchesKey(flags[SYSTEM_ID], flag);
}

/** Whether an actor update changed what the map's saved copy of a person holds: the name or the picture. */
export function changedSavedFace(changed) {
	return !!changed && typeof changed === "object" && ("name" in changed || "img" in changed);
}

/**
 * Whether an actor update touched anything a face on a board or a roster SHOWS: the name, the picture, or
 * the crop the GM framed it with (`portraitFrame`, see utils/portrait-frame.js), set or rubbed out. Every
 * view that draws faces asks this before it repaints: the relationship map, a Scene showing the board, and
 * the steading's rosters.
 *
 * ⚠ THE CROP COUNTS, though it is never saved on the node: every view crops the face by it, live. Asked
 * as "name or img" alone, a Scene went on drawing a portrait in the old crop after the GM re-framed it.
 * Pinned in tests/relmap/relmap-faces.test.js and tests/scene/board-layer.test.js.
 */
export function changedFace(changed) {
	// `touchesFlag` counts the system's whole flag scope rubbed out, which takes the crop with it.
	return changedSavedFace(changed) || touchesFlag(changed, "portraitFrame");
}
