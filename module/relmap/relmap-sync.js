// How long a burst of remote writes to a board coalesces before a view draws it again.
//
// ONE NUMBER FOR EVERY VIEW: the map's window and a Scene showing the same board repaint off the same
// broadcasts, and two copies of it had already been written "the window's own" beside each other.
//
// ⚠ IN A MODULE OF ITS OWN, NOT EXPORTED FROM THE WINDOW: several suites stand the window in with a
// `vi.mock` factory (tests/scene among them), and a constant read through that stand-in is undefined.

/** Milliseconds a board waits after the last remote write before it repaints. */
export const RELMAP_SYNC_DEBOUNCE_MS = 50;
