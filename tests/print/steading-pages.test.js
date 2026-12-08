import { describe, it, expect } from "vitest";
import { buildNpcPages, buildSteadingPages } from "../../module/print/steading-pages.js";
import { printModel } from "../../module/print/print-document.js";
import { systemHandlebars } from "../fakes/hbs.js";
import { readRepo } from "../fakes/css.js";
import { renderPrintHtml, text, ticked, walk } from "../fakes/print-fixtures.js";
import fs from "node:fs";

// The steading playbook and the people of the world on paper (module/print/steading-pages.js).

/** A placed page's panel by name, and its blocks, nested ones and all. */
const panelOf = (page, name) => page.placed.panels.find(p => p.name === name);
const blocksIn = (page, name) => walk(panelOf(page, name).blocks);
/** The tick list that follows the heading `title` in a panel. */
const listAfter = (page, name, title) => {
	const blocks = panelOf(page, name).blocks;
	const at = blocks.findIndex(b => b.isHeading && text(b.html) === title);
	return blocks.slice(at + 1).find(b => b.isTicks);
};

const SNAPSHOT = {
	system: {
		stats: { fortunes: { value: 2 }, defenses: { value: 1 } },
		attributes: { population: { value: 0 }, prosperity: { value: -1 }, surplus: { value: 6 },
			debilities: { options: { diminished: { value: false }, lacking: { value: true }, malcontent: { value: false } } } },
	},
	size: "village",
	subtitle: { kind: "Village", headcount: "~300 souls" },
	resources: [{ name: "Farming (beans, potatoes, oats, barley)" }, { name: "Distilling (whisky)" }, { name: "" }],
	fortifications: [{ name: "Village militia" }],
	assets: [{ name: "A pair of carts" }],
	places: [{ letter: "A", name: "The Stone" }, { letter: "B", name: "" }],
	silver: { purses: 1, handfuls: 2, coins: 3 },
	gold: { purses: 0, handfuls: 0, coins: 4 },
	notes: "<p>The well is <strong>low</strong>.</p>",
	residents: [{ name: "Ennis", occupation: "Cooper", resolvedOccupation: "Cooper", traits: "cautious", relations: "an understanding with Wren", notes: "SECRET-GM-NOTE", notesHtml: "<p>SECRET-GM-NOTE</p>", home: "Stonetop" }],
	neighbors: [{ name: "Sahar", occupation: "Trader", traits: "shrewd", relations: "", home: "Gordin's Delve", notes: "SECRET-GM-NOTE" }],
	improvements: [
		{ slug: "inn", label: "Inn", flavor: "It's hardly a proper inn.", completed: true, custom: false, effect: "<p>Increase Fortunes by 1.</p>",
			sections: [{ heading: "Requires all of the following, in order:", items: [{ label: "A designated building site", checked: true }, { label: "A competent engineer/foreman", checked: false }] }] },
		{ slug: "mill", label: "Mill", flavor: "Better bread.", completed: false, custom: false, effect: "", sections: [] },
		{ slug: "x1", label: "Signal fires", flavor: "", completed: false, custom: true, effect: "", sections: [] },
	],
};
const GUIDELINES = [{ key: "excluded", label: "Excluded content", hint: "Won't be part of the game.", value: "spiders" }, { key: "veiled", label: "Veiled content", hint: "Off-camera only.", value: "" }];
const pages = () => buildSteadingPages({ name: "Stonetop", snapshot: SNAPSHOT, contentGuidelines: GUIDELINES });

describe("the steading playbook", () => {
	it("is the book's six pages: front, Content and improvements, more improvements, Other improvements and Assets, Residents, neighbors", () => {
		expect(pages().map(p => [p.kind, p.placed.layout])).toEqual([
			["placed", "front"], ["placed", "improvements"], ["placed", "more-improvements"], ["placed", "assets"], ["placed", "residents"], ["placed", "neighbors"],
		]);
	});

	// The front's frames, title and arches, and the page frames of Assets and the people, are the
	// book's own art (scripts/extract-print-ornaments.py); a steading by another name gets the
	// frames without the book's title, and its own name set in their place.
	it("lays the book's frame art under its panels, titled for Stonetop alone", () => {
		const [front, , , assets, residents, neighbors] = pages();
		expect(front.placed.art.map(a => a.src)).toEqual(["assets/print/steading/front.webp"]);
		expect(panelOf(front, "title")).toBeUndefined();
		for (const [page, art] of [[assets, "assets"], [residents, "residents"], [neighbors, "neighbors"]]) expect(page.placed.art[0].src).toBe(`assets/print/steading/${art}.webp`);
		const [other] = buildSteadingPages({ name: "Thornwall", snapshot: SNAPSHOT });
		expect(other.placed.art[0].src).toBe("assets/print/steading/front-untitled.webp");
		expect(text(panelOf(other, "title").blocks[0].html)).toBe("Thornwall");
	});

	// The sheet's drawing of the village is Book I's, rendered from the world's own copy
	// (village-map.js), never shipped; Stonetop's alone, with the sheet's lettered landmarks on it.
	it("draws the village from Book I over Places of interest, with its eight lettered landmarks, for Stonetop alone", () => {
		const [front] = buildSteadingPages({ name: "Stonetop", snapshot: SNAPSHOT, villageMap: "blob:village" });
		expect(front.placed.art.map(a => [a.name, a.src])).toEqual([["front", "assets/print/steading/front.webp"], ["village", "blob:village"]]);
		expect(front.placed.marks.map(m => [m.name, text(m.html)])).toEqual([
			["village-a", "A"], ["village-b", "B"], ["village-c", "C"], ["village-d", "D"], ["village-e", "E"],
			["village-f-west", "F"], ["village-f-north", "F"], ["village-f-east", "F"],
		]);
		const [unset] = pages();
		expect(unset.placed.art.map(a => a.name)).toEqual(["front"]);
		expect(unset.placed.marks).toEqual([]);
		const [other] = buildSteadingPages({ name: "Thornwall", snapshot: SNAPSHOT, villageMap: "blob:village" });
		expect(other.placed.art.map(a => a.name)).toEqual(["front"]);
		expect(other.placed.marks).toEqual([]);
	});

	it("ticks the steading's own value on every -1 to +3 track, with no rung words (the errata took them off)", () => {
		const [front] = pages();
		const at = (panel, title) => listAfter(front, panel, title).options.map(o => ticked(o.marks));
		expect(at("fortunes", "Fortunes")).toEqual([false, false, false, true, false]);
		expect(at("size", "Population")).toEqual([false, true, false, false, false]);
		expect(at("prosperity", "Prosperity")).toEqual([true, false, false, false, false]);
		expect(at("defenses", "Defenses")).toEqual([false, false, true, false, false]);
		expect(text(listAfter(front, "defenses", "Defenses").options[2].html)).toBe("+1");
		expect(JSON.stringify(panelOf(front, "size"))).toContain("Starts at <em>village</em>");
	});

	it("ticks its size and its marked debilities, and prints each debility's rule", () => {
		const [front] = pages();
		expect(listAfter(front, "size", "Size").options.map(o => ticked(o.marks))).toEqual([false, true, false, false]);
		const debilities = listAfter(front, "debilities", "Debilities").options;
		expect(debilities.map(o => ticked(o.marks))).toEqual([false, true, false]);
		expect(text(debilities[1].html)).toMatch(/^lacking, due to shortages/);
	});

	it("lists what it has, drops an empty row, leaves lines to add to, and letters every place A to R", () => {
		const [front] = pages();
		const resources = listAfter(front, "resources", "Resources").options.map(o => text(o.html));
		expect(resources).toEqual(["Farming (beans, potatoes, oats, barley)", "Distilling (whisky)", "", "", ""]);
		const places = listAfter(front, "places", "Places of interest").options;
		expect(places.map(o => text(o.marks)).join("")).toBe("ABCDEFGHIJKLMNOPQR");
		expect(places.slice(0, 2).map(o => text(o.html))).toEqual(["The Stone", ""]);
	});

	// The steading sheet keeps every number it has (the user's call, 2026-12-07): the character
	// sheets' "leave what you spend for a pencil" does not reach it, so Surplus is written in.
	it("writes its Surplus in, as every other number on the sheet is", () => {
		expect(blocksIn(pages()[0], "surplus").map(b => text(b.html ?? "")).join("|")).toContain("6");
	});

	it("writes the coin in the art's purse frames and the notes as written", () => {
		const assets = pages()[3];
		const numbers = assets.placed.panels.filter(p => p.number).map(p => [p.name, p.number.label, p.number.value]);
		expect(numbers).toEqual([
			["silver-purses", "Purses", "1"], ["silver-handfuls", "Handfuls", "2"], ["silver-coins", "Coins", "3"],
			["gold-purses", "Purses", "0"], ["gold-handfuls", "Handfuls", "0"], ["gold-coins", "Coins", "4"],
		]);
		expect(blocksIn(pages()[0], "notes").some(b => b.isProse && b.html.includes("<strong>low</strong>"))).toBe(true);
	});

	it("prints the book's improvements as one list poured over two pages, and the GM's own in the Other improvements slots", () => {
		const [, improvements, more, assets] = pages();
		const flow = panelOf(improvements, "improvements");
		expect(flow.chain).toBe("improvements");
		expect(panelOf(more, "more-improvements").chain).toBe("improvements");
		const names = walk(flow.blocks).filter(b => b.isName);
		expect(names.map(n => [text(n.html), ticked(n.mark)])).toEqual([["Inn", true], ["Mill", false]]);
		const inn = flow.blocks.find(b => b.isEntry);
		expect(inn.blocks.find(b => b.isTicks).options.map(o => [text(o.html), ticked(o.marks)]))
			.toEqual([["A designated building site", true], ["A competent engineer/foreman", false]]);
		const slots = [1, 2, 3, 4, 5, 6].map(n => blocksIn(assets, `other-${n}`).find(b => b.isName));
		expect(slots.map(s => text(s.html))).toEqual(["Signal fires", "", "", "", "", ""]);
		expect(slots.every(s => s.aside === "IMPROVEMENT")).toBe(true);
		expect(JSON.stringify(panelOf(improvements, "improvements"))).toContain("Known, available improvements you can make to Stonetop.");
	});

	// A slot is the book's height: a part on a line under its label cost the line a GM's Effects
	// needed, and it went to a continuation page with its label left behind (the user's print, 2026-12-08).
	it("starts a written part of the GM's own improvement with its label, and leaves an unwritten one room", () => {
		const own = { slug: "x2", label: "Longhouse", flavor: "Room to live.", completed: false, custom: true, sections: [], effect: "<p>Increase Fortunes by 1.</p>" };
		const [, , , assets] = buildSteadingPages({ name: "Stonetop", snapshot: { ...SNAPSHOT, improvements: [own] } });
		const slot = blocksIn(assets, "other-1");
		const said = slot.filter(b => b.isProse).map(b => b.html);
		expect(said).toEqual(["<p><strong>Summary</strong> Room to live.</p>", "<p><strong>Effects</strong> Increase Fortunes by 1.</p>"]);
		expect(slot.some(b => b.isNote && text(b.html) === "Effects")).toBe(false);
		// Nothing written under Requirements: the book's room to write them.
		expect(slot.some(b => b.isWriteIn)).toBe(true);
	});

	// A person's row is the book's columns: the playbook's tables have no column for the GM's notes.
	it("prints a person as the playbook's row, and never the GM's notes on them", () => {
		const [, , , , residents, neighbors] = pages();
		const left = blocksIn(residents, "residents-left").find(b => b.isTable);
		expect(left.head).toEqual(["Name (pronouns)", "Occupation", "Traits, relations, etc."]);
		// The book's five occupations wait on the first rows, then the people written in.
		expect(left.rows.slice(0, 6)).toEqual([["", "publican", ""], ["", "smith", ""], ["", "tanner", ""], ["", "potter", ""], ["", "midwife", ""],
			["Ennis", "Cooper", "cautious; an understanding with Wren"]]);
		expect(blocksIn(neighbors, "neighbors-table").find(b => b.isTable).rows[0]).toEqual(["Sahar", "Gordin's Delve", "Trader", "shrewd"]);
		expect(JSON.stringify(pages())).not.toContain("SECRET-GM-NOTE");
	});

	it("prints the book's NAMES, NPC traits and neighboring places", () => {
		const [, , , , residents, neighbors] = pages();
		expect(JSON.stringify(panelOf(residents, "residents-names"))).toContain("Aderyn, Aeronwen");
		expect(blocksIn(residents, "traits").find(b => b.isList).items).toContain("all thumbs");
		const places = [1, 2, 3, 4, 5].map(n => text(blocksIn(neighbors, `region-${n}`).find(b => b.isHeading).html));
		expect(places).toEqual(["Marshedge", "Gordin's Delve", "The Steplands", "Lygos", "Other places"]);
		expect(JSON.stringify(panelOf(neighbors, "region-2"))).toContain("everyone comes to Gordin&#x27;s Delve from somewhere else");
	});

	it("prints the Content column's rules and its three lists, written or left to write", () => {
		const html = JSON.stringify(panelOf(pages()[1], "content"));
		for (const words of ["When <strong><em>anyone calls", "Excluded content", "(Not part of the game, on-camera or off)", "spiders",
			"Veiled content", "(Part of the fiction, but only off-camera)", "Special handling"]) expect(html, words).toContain(words);
	});
});

describe("an NPC on paper", () => {
	const system = {
		pronouns: "she", occupation: "Midwife", home: "Stonetop", traits: "tender-hearted", relations: "Wren's aunt", tags: "kind, stubborn", instinct: "to fuss",
		hasStats: true, attributes: { hp: { value: 4, max: 6 }, armor: { value: 1, conditional: 0, conditionalSource: "vs. iron" }, damage: { value: "d4 (hand)" } },
		notes: "<p>SECRET-GM-NOTE</p>", motivations: "SECRET-MOTIVE", embodiment: "SECRET-BODY", impressions: ["SECRET-IMPRESSION"],
	};
	const card = npc => JSON.stringify(buildNpcPages([npc]));

	it("says who they are and, when they have numbers, what they are", () => {
		const html = card({ name: "Gwen", system, moves: [] });
		for (const word of ["Gwen", "(she)", "Midwife", "tender-hearted", "Wren", "kind, stubborn", "to fuss", "d4 (hand)", "vs. iron"]) expect(html, word).toContain(word);
		// The HP they are at is left for a pencil; the most they have is printed.
		expect(html).toMatch(/HP<\/strong> <span class=\\"stonetop-print-fill stonetop-print-fill--line\\"><\/span> \(max 6\)/);
	});

	// The user's call: nothing is hidden when printed.
	it("prints what the GM wrote about them, and their moves", () => {
		const full = card({ name: "Gwen", system, moves: ["Scold"] });
		for (const secret of ["SECRET-GM-NOTE", "SECRET-MOTIVE", "SECRET-BODY", "SECRET-IMPRESSION", "Scold"]) expect(full, secret).toContain(secret);
	});

	// Loyalty is held by a follower, and nobody else has any to print.
	it("prints Loyalty for a follower only", () => {
		expect(card({ name: "Gwen", system, moves: [] })).not.toContain("Loyalty");
		expect(card({ name: "Gwen", system, moves: ["Scold"], follower: true })).toContain("Loyalty");
	});

	it("prints no numbers for someone who has none", () => {
		const html = card({ name: "Old Tam", system: { occupation: "Shepherd", hasStats: false }, moves: [] });
		expect(html).toContain("Shepherd");
		expect(html).not.toContain("Loyalty");
	});

	it("puts everyone chosen on one run of pages, after the other sheets", () => {
		const model = printModel({ sheets: [
			{ type: "npc", name: "Gwen", system, moves: [] },
			{ type: "stonetop", name: "Stonetop", snapshot: SNAPSHOT },
			{ type: "npc", name: "Tam", system: {}, moves: [] },
		] });
		expect(model.pages.map(p => p.placed?.layout ?? p.inserts[0].title)).toEqual(["front", "improvements", "more-improvements", "assets", "residents", "neighbors", "People"]);
		expect(walk(model.pages.at(-1).inserts[0].blocks).filter(b => b.isName).map(b => text(b.html))).toEqual(["Gwen (she)", "Tam"]);
	});
});

describe("the pages render", () => {
	it("as placed panels and wide flows of blocks, with the tables' cells escaped", () => {
		const hb = systemHandlebars();
		const model = printModel({ base: "/systems/stonetop-pwd/", sheets: [
			{ type: "stonetop", name: "Stonetop", snapshot: { ...SNAPSHOT, residents: [{ name: "<b>Ennis</b>", occupation: "Cooper", traits: "", relations: "" }] } },
			{ type: "npc", name: "Gwen", system: { occupation: "Midwife" }, moves: [] },
		] });
		const html = hb.compile(readRepo("templates/print/document.hbs"))(model);
		expect((html.match(/class="stonetop-print-page /g) ?? []).length).toBe(7);
		expect(html).toContain("stonetop-print-flow--wide");
		expect((html.match(/class="stonetop-print-page stonetop-print-page--placed"/g) ?? []).length).toBe(6);
		expect(html).toContain('<div class="stonetop-print-panel stonetop-print-panel--improvements stonetop-print-flow" data-print-chain="improvements">');
		expect(html).toContain("<td>&lt;b&gt;Ennis&lt;/b&gt;</td>");
		expect(html).toContain('src="assets/print/steading/front.webp"');
		expect(html).not.toMatch(/\[object Object\]|undefined/);
	});

	it("with the village's drawing as art and its letters as marks over it, outside every flow", () => {
		const hb = systemHandlebars();
		const model = printModel({ base: "/systems/stonetop-pwd/", sheets: [{ type: "stonetop", name: "Stonetop", snapshot: SNAPSHOT, villageMap: "blob:village" }] });
		const html = hb.compile(readRepo("templates/print/document.hbs"))(model);
		expect(html).toContain('<img class="stonetop-print-placed-art stonetop-print-placed-art--village" src="blob:village" alt="">');
		expect((html.match(/class="stonetop-print-placed-mark stonetop-print-placed-mark--village-/g) ?? []).length).toBe(8);
		expect(html).not.toMatch(/stonetop-print-flow[^>]*>\s*<span class="stonetop-print-placed-mark/);
	});
});

// The headless-browser check reads this (z:/tmp/foundry-verify/print/print-verify.mjs): the steading
// with the book's sixteen improvements' worth of words, written out only when a directory is named.
describe("the steading fixture", () => {
	it("is written for the browser check when asked", () => {
		const out = process.env.PRINT_FIXTURES_OUT;
		if (!out) return;
		const improvement = n => ({
			slug: `imp-${n}`, label: `Improvement ${n}`, flavor: "It's getting crowded! We need more room to live.", completed: n % 3 === 0, custom: false,
			sections: [{ heading: "Requires all of the following:", items: ["An exceptional engineer/foreman", "Pulling Together 3 times, each requiring 1 season", "A designated building site", "Two seasons of hard work"].map((label, i) => ({ label, checked: i < n % 3 })) }],
			effect: "<p>When you <strong><em>meet the requirements</em></strong>, increase Fortunes by 1 and add the improvement to the steading's list.</p>",
		});
		// A GM's own improvement written in full, and Notes longer than their box, as the test
		// world's are: the slot must hold its Effects, and the box the Notes' first paragraphs.
		const homebrew = {
			...improvement(17), slug: "homebrew", label: "This is a test (homebrew)", custom: true, completed: false,
			sections: [{ heading: "", items: ["An exceptional engineer/foreman, to design much roomier houses on the current land", "Building on parts of the fields, resulting in -1 Surplus generated with each autumn's harvest",
				...[1, 2, 3, 4, 5].map(n => `<em>Pull Together</em> (${["1st", "2nd", "3rd", "4th", "5th"][n - 1]})`)].map(label => ({ label, checked: false })) }],
			effect: "<p>Increase Fortunes by 1 and add any new homes to the map. Henceforth, when you consume Surplus in winter, consider Population to be 1 lower than it is.</p>",
		};
		const notes = ["<h2>The State of Stonetop</h2>", "<p>A demonstration of <strong>formatted notes</strong> seeded by the test-fixtures macro. Every common block is here so you can see how the Notes tab renders each one.</p>",
			"<h3>Pressing concerns</h3>", "<ul><li><p>The raiders out of the high country have grown bolder since the barley failed.</p></li><li><p>Something is <strong>arming the Hillfolk</strong>: mail and good steel where there should be hide and flint.</p></li><li><p>The old ford wants shoring up before the spring melt.</p></li></ul>",
			"<h3>What to do first</h3>", "<ol><li><p>Double the watch on the Maker's Road.</p></li><li><p>Send word to Marshedge asking after the strange trade in weapons.</p></li><li><p>Lay in a surplus against a hard winter.</p></li></ol>",
			"<blockquote><p>\"A village is only as strong as the folk willing to stand the wall.\" Old Bartholomew, the Judge</p></blockquote>",
			"<p>When the omens are read this season, roll <strong>2d6</strong> and consult the table below.</p>", "<h3>The Line</h3>", "<p><em>Most of the table enjoys being asked about the world.</em></p>"].join("");
		const snapshot = { ...SNAPSHOT, notes, improvements: [...Array.from({ length: 16 }, (_, i) => improvement(i + 1)), homebrew, SNAPSHOT.improvements[2]] };
		fs.mkdirSync(out, { recursive: true });
		fs.writeFileSync(`${out}/steading-letter-book.html`, renderPrintHtml([{ type: "stonetop", name: "Stonetop", snapshot, contentGuidelines: GUIDELINES }]));
		fs.writeFileSync(`${out}/steading-a4-book.html`, renderPrintHtml([{ type: "stonetop", name: "Stonetop", snapshot, contentGuidelines: GUIDELINES }], { paper: "a4" }));
		// The drawing of the village has no stand-in here (none of the book's pictures is in the
		// repo): the check that opens this one (village/village-check.mjs) swaps "blob:village"
		// for what module/print/village-map.js renders from the reader's own Book I.
		fs.writeFileSync(`${out}/steading-village-letter-book.html`, renderPrintHtml([{ type: "stonetop", name: "Stonetop", snapshot, contentGuidelines: GUIDELINES, villageMap: "blob:village" }]));
	});
});
