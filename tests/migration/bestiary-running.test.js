import { describe, it, expect, vi } from "vitest";
import { runningMoveUpdate, syncOwnsEntry, moveBestiaryRunning } from "../../module/migration/bestiary-running.js";
import { managedHash } from "../../module/hooks/journal-sync-core.js";

// The Pale Hunter's book guidance shipped in its bestiary page's Notes, which renders escaped, so
// worlds showed raw HTML. It now ships in `running`. The journal sync refreshes untouched copies;
// this sweep moves the text on the copies the sync leaves alone, and must never take one of the
// sync's: moving it first would make a pristine copy read as edited and miss the rest of its refresh.

const SHIPPED = "<h2>When the Hunter roams</h2><p>When does he roam?</p><h2>The hunt</h2><p>Softly.</p>";

const page = (system, extra = {}) => ({ _id: "p1", type: "bestiary", name: "The Pale Hunter", system: { notes: "", running: "", ...system }, ...extra });

// Where a seeded copy came from: the journal sync looks after only these (isSyncedEntry).
const SEEDED = { compendiumSource: "Compendium.stonetop-pwd.stonetop-journal.JournalEntry.abc" };

const entry = (pages, flags = {}, _stats = SEEDED) => {
	const data = { name: "The Pale Hunter", pages, flags, _stats };
	return {
		name: data.name,
		pages,
		toObject: () => structuredClone(data),
		updateEmbeddedDocuments: vi.fn(async () => []),
	};
};

describe("runningMoveUpdate", () => {
	it("moves the shipped guidance into Running, its headings under the section's h3", () => {
		expect(runningMoveUpdate(page({ notes: SHIPPED }))).toEqual({
			"system.running": "<h4>When the Hunter roams</h4><p>When does he roam?</p><h4>The hunt</h4><p>Softly.</p>",
			"system.notes": "",
		});
	});

	it("keeps an edit the GM made inside the text", () => {
		const edited = `${SHIPPED}<p>Ours: he hunts on Yule.</p>`;
		expect(runningMoveUpdate(page({ notes: edited }))["system.running"]).toContain("Ours: he hunts on Yule.");
	});

	// Notes is a plain textarea: a GM who typed a line around the book's HTML must keep it as typed,
	// in Notes, and not have it read as markup in Running.
	it("finds the book's text below a line the GM typed, and leaves the GM's lines in Notes", () => {
		const notes = `He fears the miller's dog.\n${SHIPPED}\nHP < 5 → flees\nUse at Yule`;
		expect(runningMoveUpdate(page({ notes }))).toEqual({
			"system.running": "<h4>When the Hunter roams</h4><p>When does he roam?</p><h4>The hunt</h4><p>Softly.</p>",
			"system.notes": "He fears the miller's dog.\n\nHP < 5 → flees\nUse at Yule",
		});
	});

	it("leaves the GM's own notes, a page already moved, and other page types", () => {
		expect(runningMoveUpdate(page({ notes: "He fears the miller's dog." }))).toBeNull();
		expect(runningMoveUpdate(page({ notes: SHIPPED, running: "<h4>x</h4>" }))).toBeNull();
		expect(runningMoveUpdate({ type: "location", system: { notes: SHIPPED } })).toBeNull();
	});
});

describe("syncOwnsEntry", () => {
	it("is true only for an entry still matching its baseline", () => {
		const pages = [page({ notes: SHIPPED })];
		const hash = managedHash({ pages });
		expect(syncOwnsEntry({ pages, flags: { "stonetop-pwd": { journalSync: { hash } } }, _stats: SEEDED })).toBe(true);
		expect(syncOwnsEntry({ pages, flags: { "stonetop-pwd": { journalSync: { hash: "edited" } } }, _stats: SEEDED })).toBe(false);
		expect(syncOwnsEntry({ pages, flags: {}, _stats: SEEDED })).toBe(false);
	});

	// The sync refreshes neither of these (planJournalSync's filter), whatever their baseline says.
	it("is false for a GM's duplicate and for an entry not seeded from our pack", () => {
		const pages = [page({ notes: SHIPPED })];
		const flags = { "stonetop-pwd": { journalSync: { hash: managedHash({ pages }) } } };
		expect(syncOwnsEntry({ pages, flags, _stats: SEEDED })).toBe(true);
		expect(syncOwnsEntry({ pages, flags, _stats: { ...SEEDED, duplicateSource: "JournalEntry.orig" } })).toBe(false);
		expect(syncOwnsEntry({ pages, flags, _stats: {} })).toBe(false);
	});
});

describe("moveBestiaryRunning", () => {
	it("moves an edited copy and leaves a pristine one to the journal sync", async () => {
		const answered = page({ notes: SHIPPED, questions: [{ prompt: "What is he?", answer: "A ghost." }] });
		const edited = entry([answered], { "stonetop-pwd": { journalSync: { hash: "stamped-before-the-answer" } } });

		const untouchedPages = [page({ notes: SHIPPED })];
		const pristine = entry(untouchedPages, { "stonetop-pwd": { journalSync: { hash: managedHash({ pages: untouchedPages }) } } });

		const imported = entry([page({ notes: SHIPPED })], {}, {});

		// A duplicate of the pristine copy: same baseline, still matching, but never refreshed.
		const dupPages = [page({ notes: SHIPPED })];
		const duplicate = entry(dupPages, { "stonetop-pwd": { journalSync: { hash: managedHash({ pages: dupPages }) } } },
			{ ...SEEDED, duplicateSource: "JournalEntry.pristine" });

		expect(await moveBestiaryRunning({ journals: [edited, pristine, imported, duplicate] })).toBe(3);
		expect(edited.updateEmbeddedDocuments).toHaveBeenCalledWith("JournalEntryPage", [
			expect.objectContaining({ _id: "p1", "system.notes": "", "system.running": expect.stringContaining("<h4>When the Hunter roams</h4>") }),
		]);
		expect(imported.updateEmbeddedDocuments).toHaveBeenCalled();
		expect(duplicate.updateEmbeddedDocuments).toHaveBeenCalled();
		expect(pristine.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("writes the rest when one refuses, then throws so the sweep is tried again", async () => {
		const broken = entry([page({ notes: SHIPPED })]);
		broken.updateEmbeddedDocuments.mockRejectedValueOnce(new Error("locked"));
		const fine = entry([page({ notes: SHIPPED })]);
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		await expect(moveBestiaryRunning({ journals: [broken, fine] })).rejects.toThrow(/1 could not be written/);
		expect(fine.updateEmbeddedDocuments).toHaveBeenCalled();
		spy.mockRestore();
	});
});
