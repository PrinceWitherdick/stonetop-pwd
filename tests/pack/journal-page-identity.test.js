import { describe, it, expect, beforeAll } from "vitest";
import { promises as fs } from "fs";
import path from "path";

// The managed journal update (SeedCompendiums.js#applyJournalSync) joins each shipped page to a
// world page by id, then by name and type (journal-sync-core.js#planPageRefresh), and carries
// checkbox ticks across by name (carryOverPageState). Two pages of one entry sharing a name and
// type would make that join a guess: in a world whose pages an older refresh gave fresh ids, the
// two could swap ids, sending every link and scene pin on one to the other, and swap their ticks.
// Page ids must be unique within an entry for the same reason, and present so a fresh seed keeps
// them.

const SRC = path.resolve("packs/src");
// The source folders built into the merged stonetop-journal pack (scripts/packs.js).
const DIRS = ["stonetop-journals", "stonetop-bestiary-journal", "stonetop-locations", "stonetop-lore"];

async function readEntries(dir) {
	const out = [];
	async function walk(d) {
		for (const e of await fs.readdir(d, { withFileTypes: true })) {
			if (e.name === "_folders") continue;
			const full = path.join(d, e.name);
			if (e.isDirectory()) await walk(full);
			else if (e.name.endsWith(".json")) {
				const doc = JSON.parse(await fs.readFile(full, "utf8"));
				if (Array.isArray(doc.pages)) out.push({ file: path.relative(SRC, full), doc });
			}
		}
	}
	await walk(dir);
	return out;
}

let entries;

beforeAll(async () => {
	entries = (await Promise.all(DIRS.map(d => readEntries(path.join(SRC, d))))).flat();
});

describe("shipped journal pages", () => {
	it("reads the journal pack's entries", () => {
		expect(entries.length).toBeGreaterThan(200);
	});

	it("never ships two pages of one name and type in an entry", () => {
		const clashes = [];
		for (const { file, doc } of entries) {
			const seen = new Set();
			for (const page of doc.pages) {
				const key = `${page.type}|${page.name}`;
				if (seen.has(key)) clashes.push(`${file}: ${page.type} page "${page.name}"`);
				seen.add(key);
			}
		}
		expect(clashes).toEqual([]);
	});

	it("gives every page an id of its own within its entry", () => {
		const bad = [];
		for (const { file, doc } of entries) {
			const ids = doc.pages.map(p => p._id);
			if (ids.some(id => !id)) bad.push(`${file}: a page with no id`);
			if (new Set(ids).size !== ids.length) bad.push(`${file}: two pages share an id`);
		}
		expect(bad).toEqual([]);
	});
});
