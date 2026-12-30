import { notifyNear } from "../../../utils/detached-window.js";

/**
 * Hand a built follower to whoever stores it (`store`), for a window that closes once that is done.
 * Resolves to whether it was stored. A failure is said near the window and never thrown, and the caller
 * then stays open: the window holds the only copy of what the player typed.
 *
 * ⚠ `store` MUST REJECT when the write fails. One that reports the failure itself and resolves (the
 * sheet's `_renderAfterOwn`) reads here as a follower stored.
 * ⚠ The window is not redrawn: nothing in it was latched, and a tag typed but not yet added would go.
 *
 * tests/actors/character/hand-over-follower.test.js pins it for the three windows.
 */
export async function handOverFollower(app, store, data) {
	try {
		await store?.(data);
		return true;
	} catch (err) {
		console.error("Stonetop | a new follower could not be stored", err);
		notifyNear(app, "error", "That follower could not be saved, so this window has been left open. Try again, or ask your GM to check your permissions.");
		return false;
	}
}
