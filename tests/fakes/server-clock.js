import { vi } from "vitest";
import { syncServerClock } from "../../module/utils/foundry-compat.js";

/**
 * A fetch for syncServerClock: a server whose clock reads `offset` ms past this machine's as it stands
 * when asked, answering with that in a `Date` header (and an `Age`, for an answer a cache gave).
 */
export const serverAnswering = (offset, { age = null } = {}) => vi.fn(async () => ({
	headers: { get: name => ({ date: new Date(Date.now() + offset).toUTCString(), age })[name] ?? null },
}));

/**
 * This machine's clock held still, and serverNow taught that the server's reads `ahead` ms past it,
 * through the one path a running game takes: a `Date` header (foundry-compat.js#syncServerClock).
 *
 * Both start on a whole second, the header's own resolution, so serverNow reads exactly `server`. The
 * local clock starts at the real time by default: a test that turns on fake timers mid-way hands
 * Date.now to them, and they start from the real time too.
 *
 * @param {object} [options]
 * @param {number} [options.ahead]  how far the server's clock is ahead of this machine's; whole seconds
 * @param {number} [options.local]  where this machine's clock stands
 * @returns {Promise<{server: number, local: number, advance: Function, restore: Function}>}
 */
export async function fakeServerClock({ ahead = 0, local = Math.floor(Date.now() / 1000) * 1000 } = {}) {
	let now = local;
	const spy = vi.spyOn(Date, "now").mockImplementation(() => now);
	await syncServerClock({ fetch: serverAnswering(ahead), samples: 1 });
	return {
		/** What serverNow reads now. */
		get server() { return now + ahead; },
		/** What this machine's own clock reads now. */
		get local() { return now; },
		/** Both clocks on by `ms`. */
		advance(ms) { now += ms; },
		/** This machine's clock back to the real one, and serverNow back onto it. */
		async restore() {
			spy.mockRestore();
			await syncServerClock({ fetch: serverAnswering(0), samples: 1 });
		},
	};
}
