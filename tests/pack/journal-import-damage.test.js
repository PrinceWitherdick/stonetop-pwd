import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import path from "path";

// The locations and lore pages were imported from Book II's PDF, and the import left damage that
// no shape check sees: a list's last bullet set as a loose paragraph, a sub-heading or a wrapped
// second line set as a bullet, a stat block's leftovers run into the list beside it, and one
// section filed under the entry on the facing page. 2026-12-22 the pages were checked line by line
// against the book's own layout and repaired by hand in `packs/src` (the generators are not on
// disk, so the JSON is the source).
//
// The book is not in the repo, so that check cannot run here. What can: the marks the damage
// leaves in the text, and the worst of the individual faults, each named for what it was.

const SRC = path.resolve("packs/src");

function entries(dir) {
	const out = [];
	const walk = d => {
		for (const e of readdirSync(d, { withFileTypes: true })) {
			if (e.name === "_folders") continue;
			const full = path.join(d, e.name);
			if (e.isDirectory()) walk(full);
			else if (e.name.endsWith(".json")) out.push({ file: path.relative(SRC, full).replace(/\\/g, "/"), doc: JSON.parse(readFileSync(full, "utf8")) });
		}
	};
	walk(path.join(SRC, dir));
	return out;
}

/** Every section and danger group of an entry: `{ heading, body }`. */
function parts(doc) {
	return doc.pages[0].system.sections.flatMap(s => [s, ...(s.groups ?? [])]).filter(p => p.body);
}

/** Running text only: no tags, and a link read as the words it shows. */
const text = html => html.replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1").replace(/<[^>]+>/g, "\n");

const PAGES = [...entries("stonetop-locations"), ...entries("stonetop-lore")];
const page = file => PAGES.find(p => p.file === file).doc;
const part = (file, heading) => parts(page(file)).find(p => p.heading === heading);

/** Every section whose body `find` faults, as "file [heading] what it found". */
const offenders = find => PAGES.flatMap(({ file, doc }) => parts(doc).flatMap(p => {
	const hit = find(p.body);
	return hit ? [`${file} [${p.heading}] ${hit[0]}`] : [];
}));

describe("line-break leftovers", () => {
	// A line that ended on a slash, a dash or a hyphen came through with the break kept as a space:
	// "sleet/ hail", "wise— then", "ever- wider".
	it.each([
		["a slash", /[a-z]\/ [a-z]/],
		["an em dash", /[a-z]— [a-z]|[a-z] —[a-z]/],
		// "two- or three-day" is a real suspended hyphen, the only kind the pages use.
		["a hyphen", /\b[a-z]{2,}- (?!or\b|and\b|to\b)[a-z]{2,}/],
	])("leaves no space after %s where a line broke", (_what, pattern) => {
		expect(offenders(body => text(body).match(pattern))).toEqual([]);
	});

	// "Transformation into a fen-troll (right)" pointed at the next column of a printed page.
	it("points at nothing by its place on the printed page", () => {
		expect(offenders(body => text(body).match(/\((?:right|left|next column|previous column|facing page)\)/i))).toEqual([]);
	});
});

describe("lists as the book sets them", () => {
	// A stat block's name and the first line of its tags, left as a two-line list where the block
	// was taken out. The block lives in the bestiary; what stays here is its name, as a heading.
	it("keeps no stripped stat block's opening line as a bullet", () => {
		expect(offenders(body => body.match(/<li>(?:[A-Z ,’']+ )?Solitary, [^<]*,<\/li>/))).toEqual([]);
	});

	// A threat's "Threat (affliction)" and "Instinct to…" lines are its own two lines, not bullets
	// among its moves and not one run-together sentence.
	it("sets a threat's kind and instinct as lines of their own where the list was repaired", () => {
		expect(part("stonetop-locations/settlements/red-groves.json", "Inhabitants").body)
			.toContain("<p>Threat (affliction)</p><p><strong>Instinct</strong> to punish the perpetrator and those who protect them</p>");
		expect(part("stonetop-locations/regions/the-flats.json", "Prairie fire").body)
			.toContain("<p><strong>Instinct</strong> to run unchecked across the land</p><ul>");
		expect(part("stonetop-locations/settlements/the-ruined-tower.json", "Belowground").body)
			.toContain("<p>Threat (magical entity)</p><p><strong>Instinct</strong> to revel in slaughter, pain, and terror</p>");
	});

	// One bullet of the book came through as two wherever its second line was short.
	it("keeps a wrapped bullet whole", () => {
		expect(part("stonetop-locations/settlements/gordins-delve.json", "Hooks").body)
			.toContain("<li>A small mining crew has gone missing; a worried loved one asks for help</li>");
		expect(part("stonetop-lore/gods/the-things-below.json", "PCs and corruption").body)
			.toMatch(/chimerae: llamudwr, swyn, and zrajedak<\/li>/);
	});

	// And a list's last bullet came through as a paragraph after it.
	it("keeps a list's last bullet in the list", () => {
		expect(part("stonetop-locations/regions/ferriers-fen.json", "Swarms").body).toMatch(/<li>Starlings[^<]*<\/li><\/ul>$/);
		expect(part("stonetop-locations/regions/the-great-wood.json", "Impressions").body).toContain("<li>Hopeful swell of birdsong</li></ul>");
		expect(part("stonetop-lore/gods/the-things-below.json", "Lore").body).toMatch(/<li>Any way to truly destroy one<\/li><\/ul>$/);
	});

	// Two lists that share a column were joined, with the words between them swallowed as bullets.
	it("parts two lists the import had joined", () => {
		expect(part("stonetop-locations/settlements/gordins-delve.json", "Living conditions").body)
			.toContain("</ul><p><strong>Folks from elsewhere</strong></p><p>Such as:</p><ul>");
		expect(part("stonetop-lore/reference/useful-or-valuable-flora.json", "Cultivation").body)
			.toContain("spreading unchecked</li></ul><p>Also establish the benefits of success, such as:</p><ul>");
	});
});

describe("sub-headings as the book sets them", () => {
	// The import ran a sub-heading into the paragraph under it ("Mind your manners The Willow Witches
	// observe…"), a move's name into its trigger ("CAROUSE When you spend…"), and a threat's kind
	// and instinct into one line. Each is a line of its own again, the heading in bold.
	it("leaves no move name or threat line run into what follows it", () => {
		expect(offenders(body => body.match(/<p>(?:<strong>)?[A-Z]{3,}(?: [A-Z]{2,})*(?:<\/strong>)? When you/))).toEqual([]);
		expect(offenders(body => body.match(/<p>Threat \([^)]*\) Instinct/))).toEqual([]);
	});

	it("sets the Willow Witches' three sub-headings over their paragraphs", () => {
		const body = part("stonetop-locations/regions/ferriers-fen.json", "The Willow Witches").body;
		for (const heading of ["The Witches’ abode", "Mind your manners", "The price"]) {
			expect(body).toContain(`<p><strong>${heading}</strong></p><p>`);
		}
	});

	// The lore that followed a creature's stat block lost its name with the block, so several
	// creatures' stories ran on under one heading. Each has its name back, linked to the bestiary.
	it("names the creature a stretch of lore belongs to", () => {
		expect(part("stonetop-lore/factions/the-fae.json", "The Four Chieftains").body)
			.toMatch(/<p><strong>@UUID\[[^\]]+\]\{Blush-of-Dawn\}<\/strong><\/p><p>They were the shining jewel/);
	});

	// "Something interesting:" and its like open a paragraph in bold in the book.
	it("keeps the bold lead-in on a paragraph that opens with one", () => {
		expect(offenders(body => body.match(/<p>Something (?:interesting|useful):?/))).toEqual([]);
	});
});

describe("sections under the entry they belong to", () => {
	// Book II p.280 is the last page of Marshedge (its Dangers) and p.281 the first of The Maw. The
	// import filed the one under the other, and left The Maw's opening paragraph at the foot of
	// Marshedge's fire.
	it("files Marshedge's dangers under Marshedge, and opens The Maw on its own cave", () => {
		const maw = page("stonetop-locations/settlements/the-maw.json").pages[0].system.sections;
		expect(maw.map(s => s.heading)).toEqual(["Overview", "Impressions", "What could be in there?", "Questions", "Hooks"]);
		expect(maw[0].body).toMatch(/^<p>There’s a cave in the /);

		const dangers = page("stonetop-locations/settlements/marshedge.json").pages[0].system.sections.at(-1);
		expect(dangers.heading).toBe("Dangers");
		expect(dangers.danger).toBe(true);
		expect(dangers.groups.map(g => g.heading)).toEqual(["Folks from elsewhere", "Things from the fen", "Fire", "Thieves"]);
		const fire = dangers.groups[2].body;
		expect(fire).toContain("Engulf someone or thing in flames (d10 damage, ignores armor, messy)</li></ul>");
		expect(fire).not.toContain("cave");
	});
});

describe("the timeline's uncertain events", () => {
	// Ages of the World marks an event whose place is unclear with a leading "?" and italics. The
	// import hung each mark on the line BEFORE the one the book marks, and left one standing alone.
	const sections = page("stonetop-lore/reference/ages-of-the-world.json").pages[0].system.sections;
	const marked = sections.flatMap(s => [...s.body.matchAll(/<li><em>\? (.*?)<\/em><\/li>/g)].map(m => text(m[1]).replace(/\n/g, "")));

	it("marks the thirteen the book marks", () => {
		expect(marked).toHaveLength(13);
		expect(marked).toContain("Brennan and the Claws start raiding");
		expect(marked).toContain("Stonetop founded");
		expect(marked).not.toContain("Forest Folk disappear");
	});

	it("leaves no mark trailing a line or standing alone", () => {
		for (const s of sections) {
			expect(s.body, s.heading).not.toMatch(/ \?<\/li>|<li[^>]*>\?<\/li>|question-bullet/);
		}
	});
});
