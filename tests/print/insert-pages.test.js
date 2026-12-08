import { describe, it, expect, beforeAll } from "vitest";
import { buildInserts, buildInsertPages } from "../../module/print/insert-pages.js";
import { printModel } from "../../module/print/print-document.js";
import { PLAYER_AGENDA } from "../../module/data/player-agenda-text.js";
import { gatherLiveSheet, packPlaybook, renderPrintHtml, PLAYBOOKS, text, ticked, walk } from "../fakes/print-fixtures.js";

// A character's inserts as the book's half-pages (module/print/insert-pages.js, Book I pp.140-147).
//
// An insert prints the book's whole list with the character's picks ticked, so what these count is
// the list: every option the playbook's own data holds must be on the page, and only the picks ticked.

const tickOptions = insert => walk(insert.blocks).filter(b => b.isTicks).flatMap(b => b.options);
const titles = inserts => inserts.map(i => i.title);
const named = (inserts, title) => inserts.find(i => i.title === title);

const sheets = new Map();
beforeAll(async () => {
	for (const { slug } of PLAYBOOKS) sheets.set(slug, await gatherLiveSheet(slug));
});

describe("which inserts a character gets", () => {
	it("gives everyone the Inventory first", () => {
		for (const { slug } of PLAYBOOKS) expect(titles(buildInserts(sheets.get(slug)))[0], slug).toBe("Inventory");
	});

	// Book I p.141: "Otherwise, you get a generic insert with space for tracking followers and a
	// summary of your player agenda."
	it("gives the generic Followers sheet to a playbook with no insert of its own", () => {
		for (const slug of ["the-fox", "the-heavy", "the-judge", "the-seeker", "the-would-be-hero"]) {
			expect(titles(buildInserts(sheets.get(slug))), slug).toEqual(["Inventory", "Followers"]);
		}
	});

	it("gives the Lightbearer the Invocations and the Marshal the Crew, in place of the generic sheet", () => {
		expect(titles(buildInserts(sheets.get("the-lightbearer")))).toEqual(["Inventory", "Invocations"]);
		expect(titles(buildInserts(sheets.get("the-marshal")))).toEqual(["Inventory", "Crew"]);
	});

	// "the Ranger with the animal companion move", "the Blessed with the Initiate background".
	it("gives the Ranger the Animal Companion only once there is a companion", async () => {
		expect(titles(buildInserts(sheets.get("the-ranger")))).toEqual(["Inventory", "Followers"]);
		const withOne = await gatherLiveSheet("the-ranger", { flags: { animalCompanion: { type: "predator", name: "Ash" } } });
		expect(titles(buildInserts(withOne))).toEqual(["Inventory", "Animal Companion"]);
	});

	it("gives the Blessed the Initiates of Danu only under the Initiate background", async () => {
		expect(titles(buildInserts(sheets.get("the-blessed")))).toEqual(["Inventory", "Initiates of Danu"]);
		const vessel = await gatherLiveSheet("the-blessed", { flags: { "background.selected": "vessel" } });
		expect(titles(buildInserts(vessel))).toEqual(["Inventory", "Followers"]);
	});

	it("adds the generic sheet for a follower no other insert has a place for", async () => {
		const card = { ftype: "custom", name: "Tamsin", tags: [{ label: "brave" }], hpMax: 8, hpCurrent: 5, armor: 1, damage: "d6", instinct: "To wander off", cost: "Respect", loyaltyValue: 2, loyalty: [1, 2, 3], movesLines: ["Notices things"], gear: [{ label: "A spear", checked: true }], notes: "Found at the Crossroads" };
		const sheet = await gatherLiveSheet("the-marshal", { followers: [card] });
		expect(titles(buildInserts(sheet))).toEqual(["Inventory", "Crew", "Followers"]);
		const html = JSON.stringify(named(buildInserts(sheet), "Followers"));
		for (const word of ["Tamsin", "brave", "To wander off", "Notices things", "A spear", "Found at the Crossroads"]) expect(html, word).toContain(word);
		// What changes within a session is left for a pencil: the HP they are at, the Loyalty they
		// hold, the gear they carry (print-text.js#markRow). Their maximum HP is printed.
		const block = named(buildInserts(sheet), "Followers").blocks.find(b => b.isEntry);
		expect(JSON.stringify(block)).toContain('"label":"Max. HP","value":"8"');
		expect(html).not.toContain("now 5");
		expect(html).not.toContain('fill="currentColor"');
		expect(html).not.toContain("diamond_selected");
	});
});

describe("the Inventory insert", () => {
	const inventory = () => named(buildInserts(sheets.get("the-fox")), "Inventory");

	it("prints every item of the book's list, the regular and the small", () => {
		const outfit = sheets.get("the-fox").snapshot.inventory.outfit;
		const printed = tickOptions(inventory()).map(o => text(o.html));
		expect(outfit.regularItems.length).toBeGreaterThan(20);
		for (const item of [...outfit.regularItems, ...outfit.smallItems, ...outfit.smallGridItems]) {
			expect(printed.some(p => p.startsWith(item.name)), item.name).toBe(true);
		}
	});

	it("draws a diamond per weight for gear and one box for a small item", () => {
		const options = tickOptions(inventory());
		const marks = name => (options.find(o => text(o.html).startsWith(name)).marks.match(/<img/g) ?? []).length;
		expect(marks("Shield")).toBe(2);
		expect(marks("Torch")).toBe(1);
		expect(options.find(o => text(o.html).startsWith("Awl")).marks).toContain("stonetop-print-mark--box");
	});

	it("prints the insert's own words: Undefined, the supplies' use, the small items' move, Other things", () => {
		const said = text(JSON.stringify(inventory()));
		// The marks in the insert's sentences are drawn, not dropped.
		expect(inventory().blocks.find(b => b.isProse && b.html.includes("mark a number of")).html).toContain("diamond.svg");
		for (const words of [
			"mark a number of", "on specific items or Undefined.",
			"Use supplies to Recover, Make Camp, or have extra",
			"or expend supplies to mark an additional",
			"Other things", "(animals, kits, stashed items, etc.)",
			"equal to 4+Prosperity.",
		]) expect(said, words).toContain(words);
	});

	it("leaves every mark empty, even on what the character carries: it moves within a session", async () => {
		const packed = await gatherLiveSheet("the-fox", { flags: { "inventory.checked": { torch: true, shield: true } } });
		const insert = named(buildInserts(packed), "Inventory");
		expect(tickOptions(insert).filter(o => ticked(o.marks))).toEqual([]);
		expect(JSON.stringify(insert)).not.toContain('fill="currentColor"');
	});

	it("prints a labelled track as words and an unlabelled one as circles, never as empty labels", () => {
		const html = JSON.stringify(inventory());
		expect(html).toContain("low ammo");
		expect(html).not.toMatch(/<\/svg> ,/);
	});

	it("starts the small items in the second column and ends on the Prosperity key", () => {
		const blocks = inventory().blocks;
		const small = blocks.find(b => b.isHeading && text(b.html) === "Small items");
		expect(small.breakColumn).toBe(true);
		expect(blocks.at(-1).isBox).toBe(true);
		expect(text(blocks.at(-1).blocks[0].html)).toBe("Prosperity");
	});
});

describe("the playbook's own insert", () => {
	it("prints all ten Invocations and ticks the ones known", async () => {
		const def = packPlaybook("the-lightbearer").invocations;
		const sheet = await gatherLiveSheet("the-lightbearer", { flags: { "invocations.selected": [def.options[0].slug, def.options[3].slug] } });
		const names = walk(named(buildInserts(sheet), "Invocations").blocks).filter(b => b.isName);
		expect(names.map(n => text(n.html))).toEqual(def.options.map(o => o.label));
		expect(names.map(n => ticked(n.mark))).toEqual(def.options.map((_, i) => i === 0 || i === 3));
	});

	it("prints every crew tag, instinct and cost, and ticks the crew's own", async () => {
		const def = packPlaybook("the-marshal").crew;
		const sheet = await gatherLiveSheet("the-marshal", { flags: { crew: { name: "The Wolves", tags: ["archers"], instinct: def.instincts[2], cost: def.costs[1], individuals: [{ name: "Aled", tag: "bully", traits: ["snores"] }] } } });
		const crew = named(buildInserts(sheet), "Crew");
		const options = tickOptions(crew);
		for (const word of [...def.availableTags, ...def.instincts, ...def.costs, "group", "exceptional"]) expect(options.some(o => text(o.html) === word), word).toBe(true);
		expect(options.filter(o => ticked(o.marks)).map(o => text(o.html)).sort()).toEqual(["archers", def.costs[1], "group", def.instincts[2]].sort());
		const html = JSON.stringify(crew);
		for (const word of ["The Wolves", "Aled", "bully, snores", ...def.individualOptions.names.slice(0, 2)]) expect(html, word).toContain(word);
	});

	it("prints every companion type with its traits, and ticks the companion's own", async () => {
		const def = packPlaybook("the-ranger").animalCompanion;
		const type = def.types.find(t => t.slug === "predator");
		const picks = type.traits.slice(0, 2);
		const sheet = await gatherLiveSheet("the-ranger", { flags: { animalCompanion: { type: "predator", name: "Ash", traits: picks, instinct: def.instincts[1], cost: def.costs[0] } } });
		const companion = named(buildInserts(sheet), "Animal Companion");
		const entries = companion.blocks.filter(b => b.isEntry);
		expect(entries).toHaveLength(def.types.length);
		expect(entries.map(e => ticked(e.blocks[0].html))).toEqual(def.types.map(t => t.slug === "predator"));
		const mine = tickOptions(entries[def.types.indexOf(type)]).filter(o => ticked(o.marks)).map(o => text(o.html));
		expect(mine.sort()).toEqual([...picks, type.mandatoryTrait].filter(Boolean).sort());
		// Another type's traits stay unticked but for the one it always has.
		const other = entries[def.types.findIndex(t => t.slug !== "predator")];
		expect(tickOptions(other).filter(o => ticked(o.marks)).length).toBeLessThanOrEqual(1);
		expect(JSON.stringify(companion)).toContain("Loyal to the End");
	});

	it("prints all five initiates, ticks those picked and the lines chosen for them", async () => {
		const sheet = await gatherLiveSheet("the-blessed", { flags: {
			"background.choices": { enfys: true, seren: true },
			initiateDetails: { enfys: { pronoun: "he", rows: { 1: "just a child", 2: "carefully chosen" } } },
		} });
		const initiates = named(buildInserts(sheet), "Initiates of Danu");
		const entries = initiates.blocks.filter(b => b.isEntry);
		expect(entries).toHaveLength(5);
		expect(entries.map(e => ticked(e.blocks[0].html))).toEqual([true, false, false, false, true]);
		// Each line of picks is one line of words, each behind its own box.
		const picked = entry => entry.blocks.filter(b => b.isTickLine)
			.flatMap(b => [...b.html.matchAll(/<span class="stonetop-print-tick-word">(.*?)<span>(.*?)<\/span><\/span>/g)])
			.filter(m => ticked(m[1])).map(m => text(m[2])).sort();
		expect(picked(entries[0])).toEqual(["carefully chosen", "he", "just a child"]);
		expect(picked(entries[1])).toEqual([]);
		// The insert's own headings and leads (Book I p.145), not the background's list.
		expect(entries.map(e => text(e.blocks[0].html))).toEqual(["Enfys, the acolyte", "Afon, a fellow initiate", "Gwendyl, your mentor", "Olwin, your anointed lover", "Seren the Eldest"]);
		const leads = entry => entry.blocks.filter(b => b.isTickLine).map(b => text(b.html));
		expect(leads(entries[0])[0]).toMatch(/^Pick 1 on each line: he she they$/);
		expect(leads(entries[0]).some(l => l.startsWith("rites of..."))).toBe(false);
		expect(leads(entries[1]).at(-1)).toMatch(/^rites of\.\.\. ecstasy/);
	});

	// The crew's gear is the book's own line, bold name and all; wrapping it again set the whole row bold.
	it("prints the crew's gear as the book's line, with a diamond per weight", () => {
		const def = packPlaybook("the-marshal").crew;
		const options = tickOptions(named(buildInserts(sheets.get("the-marshal")), "Crew"));
		for (const gear of def.inventory) {
			const row = options.find(o => text(o.html).startsWith(text(gear.label).split(" (")[0]));
			expect(row, gear.label).toBeTruthy();
			expect(row.html.startsWith("<strong><strong>")).toBe(false);
			expect((row.marks.match(/<img/g) ?? []).length).toBe(gear.weight);
		}
	});

	it("ends each follower insert on the book's follower moves, and leaves Followers in Fights off", () => {
		const crew = named(buildInserts(sheets.get("the-marshal")), "Crew");
		const box = crew.blocks.at(-1);
		expect(box.isBox).toBe(true);
		expect(box.blocks.filter(b => b.isHeading).map(b => text(b.html))).toEqual(["Order Followers", "Strengthen Your Bond"]);
	});
});

describe("the generic Followers sheet", () => {
	it("prints two blank follower blocks and the whole Player's Agenda", () => {
		const followers = named(buildInserts(sheets.get("the-fox")), "Followers");
		expect(followers.blocks.filter(b => b.isEntry)).toHaveLength(2);
		const box = followers.blocks.at(-1);
		expect(box.isBox && box.breakColumn).toBe(true);
		expect(box.blocks.filter(b => b.isHeading).map(b => text(b.html))).toEqual(PLAYER_AGENDA.map(p => p.title));
		const words = text(box.blocks.map(b => b.html).join(" "));
		for (const part of PLAYER_AGENDA) for (const said of part.items ?? part.paragraphs) expect(words, said).toContain(said);
	});
});

describe("an insert a character has earned", () => {
	const bare = extra => ({ snapshot: { name: "Bran", moves: [], homebrewInserts: [], ...extra } });

	it("prints a post-death insert: its instincts, its questions and its moves", () => {
		const inserts = buildInserts(bare({
			postDeathInsert: { activeInsert: {
				name: "Thrall", description: "<p>When you die but call on one of the Things Below...</p>",
				instinct: { options: [{ word: "Fascination", description: "To explore your powers.", selected: true }, { word: "Dread", description: "To fear it.", selected: false }] },
				masterTask: "Bring me the bell",
				lore: { entries: [{ title: "Your Master", description: "<p>Who?</p>", options: [{ type: "text", description: "Name your master here:", textValue: "Ceirwmawr" }] }] },
			} },
			moves: [{ key: "post-death", moves: [{ name: "Favor", description: "<p>Your Favor starts at 0.</p>", owned: true }] }],
		}));
		const thrall = named(inserts, "Thrall");
		const html = JSON.stringify(thrall);
		for (const word of ["Fascination", "Dread", "Bring me the bell", "Your Master", "Ceirwmawr"]) expect(html, word).toContain(word);
		expect(tickOptions(thrall).map(o => ticked(o.marks))).toEqual([true, false, false]);
		expect(walk(thrall.blocks).filter(b => b.isMove).map(b => b.move.name)).toEqual(["Favor"]);
	});

	it("prints a homebrew playbook's insert: its lists and its moves", () => {
		const inserts = buildInserts(bare({ homebrewInserts: [{
			name: "Monster Compendium", description: "<p>What you have become.</p>", form: null,
			lore: { entries: [{ title: "Traits", description: "", options: [{ type: "checkbox", description: "claws", checks: [true] }, { type: "checkbox", description: "wings", checks: [false] }] }] },
			moveGroups: [{ title: "Monster moves", note: "Pick 1", moves: [{ name: "Rend", description: "<p>Tear.</p>", owned: true, requiresLabel: "level 2+" }] }],
		}] }));
		const mine = named(inserts, "Monster Compendium");
		expect(tickOptions(mine).map(o => [text(o.html), ticked(o.marks)])).toEqual([["claws", true], ["wings", false]]);
		expect(walk(mine.blocks).filter(b => b.isMove).map(b => [b.move.name, b.move.requires])).toEqual([["Rend", "(Requires level 2+)"]]);
	});
});

describe("the inserts as pages", () => {
	it("pairs them two to a sheet, the Inventory first", () => {
		const pages = buildInsertPages(sheets.get("the-marshal"));
		expect(pages.map(p => [p.kind, p.inserts.map(i => i.title)])).toEqual([["halves", ["Inventory", "Crew"]]]);
	});

	it("follows the playbook's own two sides, always", () => {
		const sheet = sheets.get("the-fox");
		expect(printModel({ sheets: [sheet] }).pages.map(p => (p.inserts ? "inserts" : p.kind))).toEqual(["halves", "spread", "inserts"]);
	});

	it("renders every block as a direct child of its flow, for the fit pass to move", () => {
		const html = renderPrintHtml([sheets.get("the-marshal")]);
		expect(html).toContain('<div class="stonetop-print-flow stonetop-print-flow--insert">');
		expect(html).toContain("stonetop-print-box");
		expect(html).not.toMatch(/\[object Object\]|undefined/);
	});
});
