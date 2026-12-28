/**
 * Remember which native <details> under `root` are unfolded, in the Set `open`, for the next draw to
 * honour: a repainted fold forgets it was open. `selector` picks the folds and `key` is the dataset
 * key that holds each one's id; `persist`, if given, writes the set back when it changes.
 *
 * Listened for in the CAPTURE phase on the host's root, because `toggle` does not bubble; one
 * listener then covers every fold under it. Bind it once per root. A fold drawn open fires a toggle
 * as it is parsed, which agrees with the set and is left alone; one marked `data-forced-open` (a
 * character sheet's pencil holds it open, not the reader) is not recorded, or it would outlive the pencil.
 *
 * Guarded by tests/styles/follower-card-folds.test.js.
 */
export function wireOpenFolds(root, open, { selector, key, persist = null }) {
	if (!root?.addEventListener || !open) return;
	root.addEventListener("toggle", (ev) => {
		const fold = ev.target;
		if (!fold?.matches?.(selector)) return;
		const id = fold.dataset[key];
		if (!id || (fold.open && "forcedOpen" in fold.dataset) || fold.open === open.has(id)) return;
		if (fold.open) open.add(id);
		else open.delete(id);
		persist?.();
	}, true);
}
