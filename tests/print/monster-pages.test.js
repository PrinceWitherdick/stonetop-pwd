import { describe, it, expect } from "vitest";
import { buildMonsterPages, dangerTags, withItalicTags } from "../../module/print/monster-pages.js";
import { hasMonsterArt, printModel } from "../../module/print/print-document.js";
import { systemHandlebars } from "../fakes/hbs.js";
import { readRepo } from "../fakes/css.js";
import { renderPrintHtml, text, walk } from "../fakes/print-fixtures.js";
import fs from "node:fs";
import { creatureTypeIcon } from "../../module/bestiary/creature-types.js";

// Monsters on paper (module/print/monster-pages.js): each stat block as Book II sets one under
// "Dangers", all of them sharing one run of pages.


// Book II p.61, as the bestiary pack stores it.
const CRINWIN = {
	type: "monster",
	name: "Crinwin",
	system: {
		attributes: { hp: { value: 1, max: 3 }, armor: { value: 1, source: "reflexes" }, damage: { value: "claws, rocks, choking d6 (hand)", rollFormula: "d6" }, instinct: { value: "to covet" } },
		concept: "Small, gray, squirrel-quick vermin of the treetops.",
		organization: "horde", size: "small", tags: "horde, small, hoarder, cautious, stealthy",
		qualities: "<p>Climbs and jumps like a squirrel.</p>", notes: "", creatureType: "natural-beast",
	},
	armor: 1,
	moves: ["Mimic noises, words, cries for help", "Hide or vanish into the trees", "Snatch something and dart away"],
	icon: "assets/icons/bestiary/natural-beast.svg",
};
const BROODFATHER = {
	...CRINWIN,
	name: "Broodfather",
	system: {
		...CRINWIN.system,
		attributes: { hp: { value: 12, max: 12 }, armor: { value: 0, source: "" }, damage: { value: "spindly choking fingers d8 (close), maw full of teeth d10+2 (hand, messy, 1 piercing)" }, instinct: { value: "to feed the younglings" } },
		organization: "solitary", size: "", tags: "solitary, stealthy, terrifying",
		qualities: "<p>Blind; tremorsense</p>", notes: "<p>It sleeps in the <strong>heart</strong> of the nest.</p>",
	},
	armor: 0,
	moves: ["Lash out with a choking tongue (d6+2, reach, forceful, grabby)"],
};

const blocksOf = monsters => walk(buildMonsterPages(monsters)[0].inserts[0].blocks);
const card = monster => blocksOf([monster]).filter(b => !b.isEntry).map(b => [b.html, b.tags, ...(b.options ?? []).map(o => o.html)].filter(Boolean).map(text).join(" | ")).join("\n");

describe("a monster on paper", () => {
	it("is the book's stat block: name, tags, HP and Armor, Damage, quality, Instinct, then the moves", () => {
		expect(card(CRINWIN)).toBe([
			"Crinwin | Horde, small, hoarder, cautious, stealthy",
			"HP 3; Armor 1 (reflexes)",
			"Damage claws, rocks, choking d6 (hand)",
			"Special quality Climbs and jumps like a squirrel.",
			"Instinct to covet",
			"Mimic noises, words, cries for help | Hide or vanish into the trees | Snatch something and dart away",
			"Small, gray, squirrel-quick vermin of the treetops.",
		].join("\n"));
	});

	// A reference for every token of a horde, each of which has its own HP.
	it("prints the most HP the stat block has, not what it is at", () => {
		expect(card({ ...CRINWIN, system: { ...CRINWIN.system, attributes: { ...CRINWIN.system.attributes, hp: { value: 0, max: 3 } } } })).toContain("HP 3;");
	});

	it("prints the Armor it was gathered with, which is the stat block's own under a move's boost", () => {
		expect(card({ ...CRINWIN, armor: 0 })).toContain("Armor 0 (reflexes)");
	});

	it("wears its creature type's mark, and none when it has no type", () => {
		expect(blocksOf([CRINWIN]).find(b => b.isDanger).icon).toBe("assets/icons/bestiary/natural-beast.svg");
		expect(blocksOf([{ ...CRINWIN, icon: null }]).find(b => b.isDanger).icon).toBe("");
	});

	it("sets its moves behind arrows and its own words after them, notes included", () => {
		const blocks = blocksOf([BROODFATHER]);
		const moves = blocks.find(b => b.arrows);
		expect(moves.options[0].marks).toContain("stonetop-print-mark--arrow");
		const words = blocks.filter(b => b.description).map(b => text(b.html));
		expect(words).toEqual(["Small, gray, squirrel-quick vermin of the treetops.", "It sleeps in the heart of the nest."]);
	});

	it("calls more than one quality qualities", () => {
		expect(card(BROODFATHER)).toContain("Special qualities Blind; tremorsense");
		const sentences = { ...CRINWIN, system: { ...CRINWIN.system, qualities: "<p>Weaken over time (see the entry). Armor 1 vs. bronze.</p>" } };
		expect(card(sentences)).toContain("Special qualities Weaken");
	});

	it("sets a list of qualities under its label", () => {
		const judge = { ...CRINWIN, system: { ...CRINWIN.system, qualities: "<p>Built to one of three temperaments:</p><ul><li>Stalwart</li><li>Zealous</li></ul>" } };
		const blocks = blocksOf([judge]);
		const label = blocks.findIndex(b => b.isNote && text(b.html) === "Special qualities");
		expect(label).toBeGreaterThan(-1);
		expect(blocks[label + 1].html).toContain("<li>");
	});

	it("leaves out a line it has nothing for", () => {
		const bare = { name: "Thing", system: { attributes: { hp: { max: 4 } } }, armor: 0, moves: [], icon: null };
		expect(card(bare)).toBe(["Thing","HP 4; Armor 0"].join("\n"));
	});

	it("escapes what a GM typed", () => {
		const html = JSON.stringify(buildMonsterPages([{ ...CRINWIN, name: "<b>Crin</b>", system: { ...CRINWIN.system, tags: "<i>sly</i>", attributes: { ...CRINWIN.system.attributes, instinct: { value: "<script>" } } } }]));
		// The page's owner is a plain string the template escapes (document.hbs); the blocks are markup.
		expect(JSON.stringify(JSON.parse(html)[0].inserts)).not.toMatch(/<b>Crin|<i>sly|<script>/);
	});
});

// The print window's Print Monster Pictures (a GM's setting, printMonsterArt).
describe("a monster's picture", () => {
	const ART = "http://localhost/worlds/w/art/crinwin.webp";
	const pictures = (monsters, art) => walk(buildMonsterPages(monsters, { monsterArt: art })[0].inserts[0].blocks).filter(b => b.isPicture);

	it("prints only when asked for, last in its stat block", () => {
		expect(pictures([{ ...CRINWIN, art: ART }], false)).toEqual([]);
		expect(pictures([{ ...CRINWIN, art: ART }], true)).toEqual([{ isPicture: true, src: ART, alt: "Crinwin" }]);
		const entry = buildMonsterPages([{ ...CRINWIN, art: ART }], { monsterArt: true })[0].inserts[0].blocks.find(b => b.isEntry);
		expect(entry.blocks.at(-1).isPicture).toBe(true);
	});

	it("prints nothing for a monster with no picture of its own", () => {
		expect(pictures([CRINWIN, { ...BROODFATHER, art: null }], true)).toEqual([]);
	});

	it("follows the print document's option", () => {
		const blocks = on => walk(printModel({ sheets: [{ ...CRINWIN, art: ART }], monsterArt: on }).pages[0].inserts[0].blocks);
		expect(blocks(false).some(b => b.isPicture)).toBe(false);
		expect(blocks(true).some(b => b.isPicture)).toBe(true);
	});

	// The creature-type mark a monster shows without art already heads its stat block.
	it("is a monster's own art, never its type's mark or core's stock picture", () => {
		const monster = img => ({ type: "monster", img });
		expect(hasMonsterArt(monster("worlds/w/art/crinwin.webp"))).toBe(true);
		expect(hasMonsterArt(monster("systems/stonetop-pwd/assets/icons/bestiary/natural-beast.svg"))).toBe(false);
		expect(hasMonsterArt(monster("icons/svg/mystery-man.svg"))).toBe(false);
		expect(hasMonsterArt(monster(""))).toBe(false);
		expect(hasMonsterArt({ type: "npc", img: "worlds/w/art/gwen.webp" })).toBe(false);
	});

	it("renders as an image, its address and name escaped", () => {
		const html = systemHandlebars().compile(readRepo("templates/print/document.hbs"))(printModel({ base: "/systems/stonetop-pwd/", monsterArt: true, sheets: [{ ...CRINWIN, name: 'Crin "the" <b>', art: `${ART}?a="b"` }] }));
		expect(html).toContain('<img class="stonetop-print-danger-art" src="http://localhost/worlds/w/art/crinwin.webp?a&#x3D;&quot;b&quot;" alt="Crin &quot;the&quot; &lt;b&gt;">');
	});
});

describe("the book's tags", () => {
	it("leads with organization and size, each once, the first capitalized", () => {
		expect(dangerTags(CRINWIN.system)).toEqual(["Horde", "small", "hoarder", "cautious", "stealthy"]);
		expect(dangerTags({ organization: "", size: "", tags: "spirit, Spirit, undead" })).toEqual(["Spirit", "undead"]);
		expect(dangerTags({})).toEqual([]);
	});

	it("italicizes a one-word tag in brackets and keeps the rest upright", () => {
		expect(withItalicTags("maw d10+2 (hand, messy, 1 piercing)")).toBe("maw d10+2 (<em>hand</em>, <em>messy</em>, 1 piercing)");
		expect(withItalicTags("life drain d10 (hand, ignores armor)")).toBe("life drain d10 (<em>hand</em>, ignores armor)");
		expect(withItalicTags("Fling a bolt (+near, +loud)")).toBe("Fling a bolt (<em>+near</em>, <em>+loud</em>)");
		expect(withItalicTags("bare hands d6 w/disadvantage")).toBe("bare hands d6 w/disadvantage");
	});
});

describe("monsters in the print document", () => {
	it("share one run of pages after the other sheets, with no Dangers heading over them", () => {
		const model = printModel({ sheets: [CRINWIN, { type: "npc", name: "Gwen", system: {}, moves: [], private: false }, BROODFATHER] });
		expect(model.pages.map(p => p.inserts[0].title)).toEqual(["People", "Dangers"]);
		expect(walk(model.pages.at(-1).inserts[0].blocks).filter(b => b.isDanger).map(b => text(b.html))).toEqual(["Crinwin", "Broodfather"]);
	});

	it("render as a wide flow of stat blocks", () => {
		const html = systemHandlebars().compile(readRepo("templates/print/document.hbs"))(printModel({ base: "/systems/stonetop-pwd/", sheets: [CRINWIN, BROODFATHER] }));
		expect((html.match(/class="stonetop-print-page /g) ?? []).length).toBe(1);
		expect(html).toContain("stonetop-print-flow--wide");
		expect((html.match(/class="stonetop-print-entry stonetop-print-entry--danger"/g) ?? []).length).toBe(2);
		expect(html).toContain('<img class="stonetop-print-danger-icon" src="assets/icons/bestiary/natural-beast.svg" alt="">');
		expect(html).toContain('<ul class="stonetop-print-ticks stonetop-print-ticks--arrows">');
		expect(html).toContain('<div class="stonetop-print-prose stonetop-print-prose--description">');
		expect(html).not.toMatch(/\[object Object\]|undefined/);
	});
});

// The headless-browser check reads this (z:/tmp/foundry-verify/print/print-verify.mjs), written
// only when a directory is named.
describe("the monsters fixture", () => {
	it("is written for the browser check when asked", () => {
		const out = process.env.PRINT_FIXTURES_OUT;
		if (!out) return;
		const many = Array.from({ length: 9 }, (_, i) => ({ ...(i % 2 ? BROODFATHER : CRINWIN), name: `${i % 2 ? "Broodfather" : "Crinwin"} ${i + 1}` }));
		fs.mkdirSync(out, { recursive: true });
		fs.writeFileSync(`${out}/monsters-letter-book.html`, renderPrintHtml(many));
		fs.writeFileSync(`${out}/monsters-a4-book.html`, renderPrintHtml(many, { paper: "a4" }));
		// With pictures: the browser check serves its own two at /fixtures/ (art-*.webp).
		const pictured = many.map((m, i) => ({ ...m, art: i % 3 === 2 ? null : `/fixtures/art-${i % 2 ? "nest" : "wasps"}.webp` }));
		fs.writeFileSync(`${out}/monsters-art-letter-book.html`, renderPrintHtml(pictured, { monsterArt: true }));
		// Every stat block the bestiary ships, as its actor would be gathered: the odd ones (a list of
		// qualities, moves kept in Notes) and the run's continuation pages.
		const shipped = [];
		const read = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(f => (f.isDirectory() ? read(`${dir}/${f.name}`) : f.name.endsWith(".json") && shipped.push(JSON.parse(fs.readFileSync(`${dir}/${f.name}`, "utf8")))));
		read("packs/src/stonetop-bestiary");
		const sheets = shipped.filter(d => d.type === "monster").sort((a, b) => a.name.localeCompare(b.name)).map(d => ({
			type: "monster", name: d.name, system: d.system, armor: d.system.attributes.armor.value,
			moves: d.items.filter(i => i.type === "monsterMove").map(i => i.name),
			icon: creatureTypeIcon(d.system.creatureType)?.replace(/^systems\/[^/]+\//, "") ?? null,
		}));
		fs.writeFileSync(`${out}/monsters-all-letter-book.html`, renderPrintHtml(sheets));
	});
});
