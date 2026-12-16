// Move the Pale Hunter's book guidance out of a world bestiary page's Notes and into its
// "Running the Pale Hunter" section (BestiaryPageModel `running`).
//
// When its lore entry was folded into the bestiary page (2026-06-13), the pages that matched no
// bestiary section ("On certain nights…", "Running the Hunt", "Hunter of the Dead") went into
// `notes` as HTML. Notes is the GM's own plain text and renders escaped, so every world showed
// the raw tags. The pack now ships the text in `running`.
//
// A world copy the GM has not touched is the journal sync's (hooks/SeedCompendiums.js): it is
// refreshed to the pack, and moving it here first would make it read as edited and miss the
// rest of that refresh. So this takes only the copies the sync leaves alone: one the GM edited
// (answering the page's questions is enough), one seeded before baselines, a GM's duplicate,
// or one imported by hand. Their text moves as it stands, links and any edit inside it
// included; nothing is lost.
//
// Found by the book's opening heading, which no GM types as plain-text notes, wherever it
// sits in Notes, and only while `running` is still blank, so it is a no-op on a copy already
// moved. Only the book's HTML moves, from that heading to its last closing tag; a line the GM
// typed above or below it is their plain text and stays in Notes. Guarded by
// tests/migration/bestiary-running.test.js.

import { SYSTEM_ID } from "../system-id.js";
import { isSyncedEntry, managedHash } from "../hooks/journal-sync-core.js";
import { SweepFailures } from "./sweep-failures.js";

export const BESTIARY_RUNNING_SWEEP = "bestiaryRunning";

// How the misplaced text began, as each release shipped it.
const NOTES_OPENINGS = ["<h2>When the Hunter roams</h2>"];

// A closing tag. The last one after the opening is where the shipped HTML ends and anything the
// GM typed after it begins: plain-text notes hold no `</tag>`.
const CLOSING_TAG = /<\/[a-z][a-z0-9]*\s*>/gi;

/**
 * The page update moving shipped guidance from Notes into Running, as `{ path: value }`, or null.
 * Its headings drop from h2 to h4, under the section's own h3, as the pack has them. What the GM
 * typed before the book's opening or after its last closing tag stays in Notes. PURE.
 *
 * @param {object} page  a bestiary JournalEntryPage (or its plain data)
 */
export function runningMoveUpdate(page) {
	if (page?.type !== "bestiary") return null;
	const notes = String(page.system?.notes ?? "");
	if (page.system?.running) return null;
	const from = Math.min(...NOTES_OPENINGS.map(open => notes.indexOf(open)).filter(i => i >= 0));
	if (!Number.isFinite(from)) return null;
	// The opening ends in `</h2>`, so there is always one.
	const closing = [...notes.slice(from).matchAll(CLOSING_TAG)].at(-1);
	const to = from + closing.index + closing[0].length;
	const running = notes.slice(from, to).replace(/<h2(\b[^>]*)>/g, "<h4$1>").replace(/<\/h2>/g, "</h4>");
	const kept = [notes.slice(0, from), notes.slice(to)].map(part => part.trim()).filter(Boolean).join("\n\n");
	return { "system.running": running, "system.notes": kept };
}

/**
 * Whether the journal sync will bring this entry up to the pack itself: it is one the sync looks
 * after (isSyncedEntry: seeded from our pack, not a GM's duplicate), it carries a baseline, and it
 * still matches it. A duplicate keeps the original's flags and so can match its baseline, but the
 * sync never refreshes it, so it is this sweep's. PURE.
 *
 * @param {object} entryData  the entry's plain data (`toObject()`), `_stats` and flags included
 */
export function syncOwnsEntry(entryData) {
	if (!isSyncedEntry(entryData)) return false;
	const baseline = entryData?.flags?.[SYSTEM_ID]?.journalSync;
	return !!baseline?.hash && baseline.hash === managedHash(entryData);
}

/**
 * Move the guidance on every world bestiary page that still holds it in Notes, except on entries
 * the journal sync refreshes. Per version, from Ready. Throws when any write failed, so the gate
 * retries on the next load.
 *
 * @param {object} [options]
 * @param {Iterable} [options.journals]
 * @returns {Promise<number>} how many pages were written to
 */
export async function moveBestiaryRunning({ journals = globalThis.game?.journal ?? [] } = {}) {
	let written = 0;
	const failures = new SweepFailures("moving bestiary guidance out of Notes");
	for (const entry of journals) {
		const moves = [];
		for (const page of entry.pages ?? []) {
			const update = runningMoveUpdate(page);
			if (update) moves.push({ _id: page.id ?? page._id, ...update });
		}
		if (!moves.length || syncOwnsEntry(entry.toObject())) continue;
		await failures.attempt(entry.name, async () => {
			await entry.updateEmbeddedDocuments("JournalEntryPage", moves);
			written += moves.length;
		});
	}
	failures.throwIfAny();
	return written;
}
