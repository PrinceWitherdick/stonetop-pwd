import { describe, it, expect, beforeAll } from "vitest";
import { promises as fs } from "fs";
import path from "path";
import { TREASURE_CATALOG } from "../../module/data/treasure-catalog.js";
import { slugify } from "../../module/utils/strings.js";
import { treasureItemData } from "../../module/utils/treasure-drops.js";
import { loadPackDocs } from "../fakes/sourcePack.js";

// The Treasures & Wonders pack source is GENERATED from the catalog, by the same
// treasureItemData() the journal drag path uses:
//
//   node scripts/local/treasures/style-writeups.mjs     # writeups.json: the book's styling, and links
//   node scripts/local/treasures/apply-writeups.mjs     # into module/data/treasure-catalog.js
//   node scripts/local/treasures/gen-treasure-items.mjs # into packs/src/…/treasures-and-wonders
//
// Generated, and therefore able to go stale silently: the generator lives under scripts/local,
// which is gitignored, so a checkout that edits the catalog has nothing reminding it to re-run
// the last step. Then a treasure dragged out of a journal carries the book's write-up while the
// identical Item in the compendium — the copy a GM actually hands a player — does not.
//
// This pins the two together. A failure means the catalog moved and the pack wasn't rebuilt.

const DIR = path.resolve("packs/src/stonetop-items/treasures-and-wonders");
const shipped = TREASURE_CATALOG.filter(e => e.heading !== "Sample specimens");

let bySlug;   // flags.stonetop.slug -> doc  (the item's name-slug, not the catalog's)

beforeAll(async () => {
	bySlug = new Map();
	for (const section of await fs.readdir(DIR)) {
		const dir = path.join(DIR, section);
		if (!(await fs.stat(dir)).isDirectory()) continue;
		for (const f of await fs.readdir(dir)) {
			if (!f.endsWith(".json")) continue;
			// Keyed by FILE stem, which the generator sets to the catalog slug — the item's own
			// flags.stonetop.slug is the name-slug and the two split compounds share one.
			bySlug.set(f.replace(/\.json$/, ""), JSON.parse(await fs.readFile(path.join(dir, f), "utf8")));
		}
	}
});

describe("the Treasures & Wonders pack source", () => {
	it("has one item per catalog entry", () => {
		expect(bySlug.size).toBe(shipped.length);
		const missing = shipped.filter(e => !bySlug.has(e.slug)).map(e => e.slug);
		expect(missing).toEqual([]);
	});

	it("matches what a journal drag would build, field for field", () => {
		const drift = [];
		for (const entry of shipped) {
			const doc = bySlug.get(entry.slug);
			if (!doc) continue;
			const built = treasureItemData(entry);
			// `img` is excluded on purpose: the drag path resolves a treasure's illustration
			// from the world's art index at drag time (absent here), while the pack item takes
			// the vase category glyph. Everything the catalog states must agree.
			if (doc.name !== built.name) drift.push(`${entry.slug}: name`);
			if (JSON.stringify(doc.system) !== JSON.stringify(built.system)) drift.push(`${entry.slug}: system`);
			if (JSON.stringify(doc.flags) !== JSON.stringify(built.flags)) drift.push(`${entry.slug}: flags`);
		}
		expect(drift, "run: node scripts/local/treasures/gen-treasure-items.mjs").toEqual([]);
	});

	it("carries the book's write-up on every treasure the book writes up", () => {
		const bare = shipped.filter(e => e.writeup && !bySlug.get(e.slug)?.system?.artifactLore);
		expect(bare.map(e => e.slug)).toEqual([]);
		// And the dagger from the book's own sidebar, end to end, as the shape to beat.
		const dagger = bySlug.get("barrow-builders-an-old-bronze-dagger");
		expect(dagger.system.artifactLore).toContain("Tinged green, but sharp and sturdy.");
		expect(dagger.system.artifactLore).toContain("What do they carry that is useful to me?");
	});

	const plain = html => html.replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1").replace(/<[^>]+>/g, "");
	const writtenUp = shipped.filter(e => e.writeup);

	it("opens every write-up on a capital and ends every paragraph as a sentence", () => {
		const lower = writtenUp.filter(e => /^\(?\p{Ll}/u.test(plain(e.writeup))).map(e => e.slug);
		expect(lower).toEqual([]);
		const open = writtenUp.filter(e => [...e.writeup.matchAll(/<p>(.*?)<\/p>/g)].some(m => !/[.…!?:][”’)]*$/.test(plain(m[1])))).map(e => e.slug);
		expect(open).toEqual([]);
	});

	it("sets a write-up the way the book does: tiers bold, triggers bold italic, tags italic", () => {
		// The 2019 extraction flattened all three. What the book leaves upright ("ignores armor",
		// "d8 damage", an "even on a 6-" mid-sentence) is not what these look for.
		const flat = [];
		for (const { slug, writeup } of writtenUp) {
			if (/(?:: |; )on a (?:\d|10)/i.test(writeup)) flat.push(`${slug}: tier`);
			if (/\((?:[^()<]*, )?(?:close|area|reach|hand|messy|forceful|magical|fragile|crude)\b/.test(writeup)) flat.push(`${slug}: tag`);
			if (/roll \+[A-Z]{3}/.test(writeup) && !writeup.includes("<strong><em>")) flat.push(`${slug}: trigger`);
		}
		expect(flat).toEqual([]);
		const amber = bySlug.get("fomoraij-bloodshot-amber-each").system.artifactLore;
		expect(amber).toContain("When you <strong><em>drip blood onto an amber</em></strong>, name a manifest spirit");
		expect(amber).toContain("<strong>On a 10+</strong>, the spirit is imprisoned");
	});

	it("sets a tag line the way the book does: qualities italic, counts and Values upright", () => {
		const note = slug => bySlug.get(slug).system.note;
		expect(note("barrow-builders-a-bronze-blade-from-a-metal-construct-s-limb-rem")).toBe("<em>close</em>, <em>messy</em>, <em>awkward</em>, +1 damage, Value 1");
		expect(note("ustrina-artificial-limb")).toBe("<em>crude</em>, <em>magical</em> (?), Value 3");
		expect(note("green-lords-a-number-of-corroded-bronze-hatchets-of-ancient")).toBe("<em>crude</em> and Value 0 as-is; <em>hand</em> and Value 1 if restored");
		const counted = [...bySlug].filter(([, d]) => /<em>[^<]*(?:\d|armor|piercing|damage|Value)/.test(d.system.note ?? "")).map(([slug]) => slug);
		expect(counted).toEqual([]);
	});

	it("links only to pages, and to headings on them, that ship", () => {
		// `#red-crystal` is a bold sub-heading, which section-anchors.js makes a landing place.
		const docs = new Map(["stonetop-lore", "stonetop-locations", "stonetop-bestiary-journal", "stonetop-arcana"]
			.flatMap(loadPackDocs).map(d => [d._id, d]));
		const broken = [];
		let links = 0;
		// The journals' own Artifacts sections carry the same links.
		const journals = [...docs.values()].flatMap(d => (d.pages ?? []).flatMap(p => p.system?.sections ?? [])
			.filter(s => /^(?:Artifacts|Curiosities)/.test(s.heading ?? "")).map(s => ({ slug: d.name, writeup: s.body })));
		expect(journals.length).toBeGreaterThanOrEqual(18);
		for (const { slug: from, writeup } of [...writtenUp, ...journals]) {
			for (const [, uuid, label] of writeup.matchAll(/@UUID\[([^\]]+)\]\{([^}]*)\}/g)) {
				links++;
				const m = /^Compendium\.stonetop-pwd\.stonetop-(?:journal|arcana)\.(?:JournalEntry|Item)\.(\w{16})(?:#([\w-]+))?$/.exec(uuid);
				const doc = docs.get(m?.[1]);
				if (!doc) { broken.push(`${from}: ${label}`); continue; }
				if (!m[2]) continue;
				const sections = doc.pages.flatMap(p => p.system?.sections ?? []);
				const heads = sections.flatMap(s => [s.heading, ...(s.groups ?? []).map(g => g.heading),
					...[...(s.body ?? "").matchAll(/<p><strong>([^<]+)<\/strong>(?:<br>|<\/p>)/g)].map(h => h[1])]);
				if (!heads.some(h => slugify(h ?? "") === m[2])) broken.push(`${from}: ${label} (#${m[2]})`);
			}
		}
		expect(links).toBeGreaterThan(30);
		expect(broken).toEqual([]);
	});

	it("ships no treasure pre-concealed", () => {
		// A pack item with identifyState set would arrive in every world already hidden, taking
		// the choice off the GM. Concealment is the drop's, per world setting.
		const hidden = [...bySlug].filter(([, d]) => d.system?.identifyState).map(([slug]) => slug);
		expect(hidden).toEqual([]);
	});
});
