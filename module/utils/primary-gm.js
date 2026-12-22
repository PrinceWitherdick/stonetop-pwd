// ── Primary-GM guard ────────────────────────────────────────────────────────
// With several GMs (or Assistant GMs) connected, actions that write shared world
// state — advancing the introductions cursor, harvesting player answers into the
// world setting, applying combat damage — must run on exactly ONE client, or two
// GMs race the same write. This resolves the single "primary" GM the same way
// everywhere: Foundry's designated activeGM when present, else the first active GM
// user (and true when there's no active GM at all, so a lone client still acts).

/** The primary GM user (activeGM, else the first active GM), or null when no GM is connected. */
export function primaryGM() {
	const users = globalThis.game?.users;
	return users?.activeGM ?? users?.find?.(user => user.active && user.isGM) ?? null;
}

export function isPrimaryGM() {
	const gm = primaryGM();
	return !gm || gm.id === globalThis.game?.user?.id;
}

/**
 * Whether THIS client is the one to make a tidying write to `doc` that any owner of it may make, such
 * as rubbing a board's dead lines out: the primary GM while one is connected, and otherwise ONE of the
 * connected owners of that document -- the one with the lowest user id, so every client agrees.
 *
 * ⚠ NOT `isPrimaryGM()`, which with no GM connected is true on every client: three players who own a
 * map opening it together would each send the same write to every board, the race the guard exists
 * to prevent. A document that cannot say who owns it is left to every client, as before.
 */
export function actsForDocument(doc) {
	const gm = primaryGM();
	const me = globalThis.game?.user;
	if (gm) return gm.id === me?.id;
	if (!me) return false;
	if (typeof doc?.testUserPermission !== "function") return true;
	const owners = (globalThis.game?.users?.filter?.(user => user.active && doc.testUserPermission(user, "OWNER")) ?? [])
		.map(user => user.id)
		.sort();
	return !owners.length || owners[0] === me.id;
}

/**
 * Whether THIS client is a connected GM and the primary one: the gate for a write only a GM may
 * make, such as a world sweep, a world-scope latch or a whisper to the GMs.
 *
 * `isPrimaryGM()` alone is true on every client when no GM is connected, so on its own it hands a
 * player alone in the world the GM's writes: each one fails, and a world-scope once-per-version
 * gate the player has no right to set gets stamped anyway.
 */
export function isActingPrimaryGM() {
	return !!globalThis.game?.user?.isGM && isPrimaryGM();
}

/**
 * Whether ANY GM is connected — the other question about the same set of users, and the one a
 * whispered ask has to have answered before it counts as asked.
 *
 * `ChatMessage.getWhisperRecipients("GM")` lists every user holding the role whether or not they
 * are logged in, so a whisper always sends and may still reach nobody: the GM stepped away, or a
 * player is trying something out on their own. A card that needs a GM's answer and has no GM to
 * answer it has to say so out loud rather than sit unread.
 *
 * Note this is NOT `isPrimaryGM()` inverted. That one answers "should THIS client do the write",
 * and deliberately returns true with no GM present so a lone client still acts.
 */
export function anyActiveGM() {
	return !!primaryGM();
}
