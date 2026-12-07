import { loveLetterDrafts } from "./love-letters.js";
import { allLoveLetters } from "./love-letter-outcome.js";

/**
 * What templates/dialogs/partials/love-letter-lists.hbs draws: the GM's drafts, newest first, then
 * the sent letters in two sections, those still WAITING on their player and those ANSWERED, each by
 * character. The GM Toolkit's Love letters view draws it (gm-toolkit-tab-letters.hbs).
 *
 * Two sections rather than one list with a badge per row: what a GM scans this for is which letters
 * are still open, and a small grey "Waiting" among the results was the only thing that said so.
 *
 * Each sent letter carries what it takes to read it in place, opened like a fold: its text, its
 * sign-off, and what came of it (loveLetterOutcomeView, null while it waits). `open` is the host's
 * Set of letter ids the GM has unfolded (wireLetterFolds), so a redraw draws them as they were left.
 *
 * `live` counts what still wants the GM: drafts not sent yet, and sent letters still waiting. The
 * toolkit's switcher pill reads it, as the other Prep views count only what is still to run.
 *
 * @param {Iterable<Actor>} [actors]  the world's actors; game.actors by default.
 * @param {{open?: Set<string>}} [opts]
 */
export function loveLetterLists(actors = globalThis.game?.actors ?? [], { open = null } = {}) {
	const drafts = loveLetterDrafts(actors).map(({ actor, item }) => ({
		actorId: actor.id, itemId: item.id, name: item.name, recipient: actor.name,
	}));
	const waiting = [];
	const answered = [];
	for (const { actor, letters } of allLoveLetters(actors)) {
		const rows = letters.map(({ item, resolved, outcome }) => {
			const rolled = outcome?.rolled ? outcome : null;
			return {
				actorId: actor.id, itemId: item.id, name: item.name, resolved,
				open: !!open?.has(item.id),
				description: item.system?.description ?? "",
				moveResults: item.system?.moveResults ?? null,
				signed: item.system?.signed ?? "",
				outcome,
				tier: rolled?.tier ?? "",
				tierLabel: rolled?.tierLabel ?? "",
				// The badge's key: Waiting until it is resolved; then Read for a no-roll letter, and
				// plain Resolved for one answered before outcomes were kept or whose card was not found.
				status: !resolved ? "waitingBadge" : (outcome?.read ? "readBadge" : "resolvedBadge"),
			};
		});
		// Each character keeps allLoveLetters' order inside each section: the last in play first.
		const unanswered = rows.filter(row => !row.resolved);
		const done = rows.filter(row => row.resolved);
		if (unanswered.length) waiting.push({ recipient: actor.name, letters: unanswered });
		if (done.length) answered.push({ recipient: actor.name, letters: done });
	}
	const count = groups => groups.reduce((n, group) => n + group.letters.length, 0);
	const waitingCount = count(waiting);
	const answeredCount = count(answered);
	const allLettersCount = waitingCount + answeredCount;
	// The two sections in the order they are drawn, each with its heading's key, so the partial
	// writes a letter's row once for both.
	const sections = [
		{ key: "waiting",  titleKey: "stonetop.character.moves.loveLetter.waitingTitle",  count: waitingCount,  groups: waiting },
		{ key: "answered", titleKey: "stonetop.character.moves.loveLetter.answeredTitle", count: answeredCount, groups: answered },
	].filter(section => section.count);
	return {
		drafts, sections, waiting, answered, waitingCount, answeredCount, allLettersCount,
		total: drafts.length + allLettersCount, live: drafts.length + waitingCount,
	};
}

/** A sent letter's fold in the lists (templates/dialogs/partials/love-letter-lists.hbs). */
export const LETTER_FOLD_SELECTOR = ".stonetop-love-letter-entry";

/**
 * Remember which letters the GM has unfolded, in `open`, for the next draw to honour: the toolkit
 * repaints whenever a letter changes anywhere, and a native <details> forgets it was open.
 *
 * Listened for in the CAPTURE phase on the host's root, because `toggle` does not bubble; one
 * listener then covers every fold under it. Bind it once per root. A fold drawn open fires a toggle as it is parsed, which agrees with the set and is
 * left alone.
 */
export function wireLetterFolds(root, open) {
	if (!root?.addEventListener || !open) return;
	root.addEventListener("toggle", (ev) => {
		const fold = ev.target;
		if (!fold?.matches?.(LETTER_FOLD_SELECTOR)) return;
		const id = fold.dataset.letter;
		if (!id || fold.open === open.has(id)) return;
		if (fold.open) open.add(id);
		else open.delete(id);
	}, true);
}
