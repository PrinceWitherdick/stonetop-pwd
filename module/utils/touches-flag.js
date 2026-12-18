// Whether a document update wrote, or removed, a flag. Guarded by tests/utils/touches-flag.test.js.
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
