import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import { buildCharacterPages } from "../../module/print/character-pages.js";
import { gatherLiveSheet, renderPrintHtml, packPlaybook, PLAYBOOKS } from "../fakes/print-fixtures.js";
import { makeLiveItem, sourceMovesFor } from "../fakes/LiveCharacter.js";
import { printHtml } from "../../module/print/print-text.js";
import { printModel } from "../../module/print/print-document.js";

// A character as the pages of the paper playbook (module/print/character-pages.js).
//
// What paper cannot recover from is a move or an option that is simply not there: nobody reads a
// printed sheet against the book looking for what is missing. So these run the real builder over
// the real pack source for all nine playbooks and count.

const CHECKED = "checkbox-checked.svg";
const marksIn = html => (String(html).match(/<img\b/g) ?? []).length;
const ticksIn = html => (String(html).match(new RegExp(CHECKED, "g")) ?? []).length;
/** Every move entry on the spread, children and all. */
const allMoves = moves => [...moves.main, ...moves.advanced, ...moves.others].flatMap(m => [m, ...m.children]);

const sheets = new Map();
/** A book playbook's played sheet, gathered once below; for a test that only reads it. */
const playedSheet = async slug => sheets.get(slug).played;
beforeAll(async () => {
	for (const { slug } of PLAYBOOKS) {
		sheets.set(slug, { played: await gatherLiveSheet(slug), blank: await gatherLiveSheet(slug, { played: false }) });
	}
	// The headless-browser check reads these (z:/tmp/foundry-verify/print/print-verify.mjs): the
	// same documents, written out only when a directory is named.
	const out = process.env.PRINT_FIXTURES_OUT;
	if (!out) return;
	fs.mkdirSync(out, { recursive: true });
	for (const { slug } of PLAYBOOKS) {
		for (const paper of ["letter", "a4"]) {
			fs.writeFileSync(`${out}/${slug}-${paper}-book.html`, renderPrintHtml([sheets.get(slug).played], { paper }));
		}
	}
	// Two that no book playbook reaches: an answer far longer than its line, and a sheet holding
	// every move of three playbooks, as a homebrew playbook with sixty moves would.
	const long = "It began the winter the river froze to its bed, and nothing since has been simple. ".repeat(24);
	const wordy = await gatherLiveSheet("the-fox", { flags: { "lore.texts": { "tell-your-tale:tale": long }, "instinct.selected": `Stubbornness — ${long.slice(0, 400)}` } });
	fs.writeFileSync(`${out}/torture-long-letter-book.html`, renderPrintHtml([wordy]));
	const borrowed = ["The Heavy", "The Ranger", "The Marshal"].flatMap(name => sourceMovesFor(name))
		.map(d => makeLiveItem({ name: d.name, type: "move", system: { ...structuredClone(d.system), moveType: "special" } }));
	const crowded = await gatherLiveSheet("the-fox", { items: borrowed });
	fs.writeFileSync(`${out}/torture-moves-letter-book.html`, renderPrintHtml([crowded]));
	fs.writeFileSync(`${out}/party-letter-book.html`, renderPrintHtml(PLAYBOOKS.slice(0, 3).map(p => sheets.get(p.slug).played)));
	// A Ranger with a companion, whose playbook insert is the Animal Companion and not the Followers sheet.
	const companion = packPlaybook("the-ranger").animalCompanion;
	const predator = companion.types.find(t => t.slug === "predator");
	const ranger = await gatherLiveSheet("the-ranger", { flags: { animalCompanion: { type: "predator", name: "Ash", traits: predator.traits.slice(0, 3), instinct: companion.instincts[1], cost: companion.costs[0] } } });
	fs.writeFileSync(`${out}/the-ranger-companion-letter-book.html`, renderPrintHtml([ranger]));
	// A cover that runs on, among others: its continuation goes after its own spread, and the next
	// character still starts a sheet of their own (print-fit-dom.js#keepRunsApart).
	const overflowing = await gatherLiveSheet("the-fox", { flags: { "instinct.selected": `Stubbornness — ${long}` } });
	fs.writeFileSync(`${out}/party-overflow-letter-book.html`, renderPrintHtml([overflowing, sheets.get("the-seeker").played, sheets.get("the-heavy").played]));
});

describe.each(PLAYBOOKS)("$name on paper", ({ slug, name }) => {
	const pages = (which = "played") => buildCharacterPages(sheets.get(slug)[which]);

	it("is one sheet, two sides: the back and cover outside, the spread inside", () => {
		expect(pages().map(p => p.kind)).toEqual(["halves", "spread"]);
	});

	it("prints every move of the playbook exactly once", () => {
		const printed = allMoves(pages("blank")[1].spread.moves).map(m => m.name).sort();
		expect(printed).toEqual(sourceMovesFor(name).map(d => d.name).sort());
	});

	it("draws a tick box for each time a move can be taken", () => {
		const takes = new Map(sourceMovesFor(name).map(d => [d.name, d.system.repeatMax ?? 1]));
		for (const move of allMoves(pages("blank")[1].spread.moves)) {
			expect(marksIn(move.boxes), move.name).toBe(takes.get(move.name));
		}
	});

	it("ticks the moves the character holds and no others", () => {
		const sheet = sheets.get(slug).played;
		const owned = new Set(sheet.snapshot.moves.find(c => c.key === "playbook").moves.filter(m => m.owned).map(m => m.name));
		expect(owned.size).toBeGreaterThan(0);
		for (const move of allMoves(pages()[1].spread.moves)) {
			expect(ticksIn(move.boxes) > 0, move.name).toBe(owned.has(move.name));
		}
	});

	it("puts the level 6+ moves last and tucks a move under the one move it needs", () => {
		const { main, advanced } = pages("blank")[1].spread.moves;
		expect(advanced.length).toBeGreaterThan(0);
		for (const m of advanced) expect(m.requires).toMatch(/^\(Requires level 6\+/);
		for (const m of main) expect(m.requires).not.toMatch(/level 6\+/);
		for (const parent of main) for (const child of parent.children) {
			expect(child.requires).toBe(`(Requires ${parent.name})`);
		}
	});

	it("prints every background, instinct, appearance line, origin and special possession the playbook offers", () => {
		const def = packPlaybook(slug);
		const { cover } = pages("blank")[0];
		const { possessions } = pages("blank")[1].spread;
		expect(cover.backgrounds.map(b => b.label)).toEqual(def.backgrounds.map(b => printHtml(b.label)));
		expect(cover.instincts.filter(i => !i.isBlank).map(i => i.word)).toEqual(def.instincts.map(i => i.word));
		expect(cover.appearance.map(l => l.options.map(o => o.text))).toEqual(def.appearance);
		expect(cover.origins.map(o => o.region)).toEqual(def.origin.map(o => o.region));
		const offered = def.specialPossessions.options.filter(o => !o.grantOnly).map(o => o.label);
		for (const label of offered) expect(possessions.items.some(i => i.line.includes(`<strong>${printHtml(label)}</strong>`)), label).toBe(true);
	});

	it("leaves exactly one blank instinct, as the paper does, and one blank possession", () => {
		const { cover } = pages("blank")[0];
		expect(cover.instincts.filter(i => i.isBlank)).toHaveLength(1);
		expect(cover.instincts.at(-1).isBlank).toBe(true);
		expect(marksIn(pages("blank")[1].spread.possessions.blank)).toBe(1);
	});

	it("ticks what the character chose at creation", () => {
		const def = packPlaybook(slug);
		const { cover } = pages()[0];
		expect(cover.backgrounds.map(b => ticksIn(b.mark))).toEqual(def.backgrounds.map((_, i) => (i === 0 ? 1 : 0)));
		expect(cover.instincts.map(i => ticksIn(i.mark))).toEqual([1, ...def.instincts.slice(1).map(() => 0), 0]);
		expect(cover.origins.map(o => ticksIn(o.mark))).toEqual(def.origin.map((_, i) => (i === 0 ? 1 : 0)));
		for (const line of cover.appearance) expect(line.options.map(o => ticksIn(o.mark))).toEqual([1, ...line.options.slice(1).map(() => 0)]);
		expect(cover.name).toBe(def.origin[0].names[0]);
	});

	it("ticks nothing on a blank character but the moves and gear the playbook starts with", () => {
		const [outside, inside] = pages("blank");
		expect(ticksIn(JSON.stringify(outside))).toBe(0);
		const def = packPlaybook(slug);
		const given = (def.specialPossessions.preselected ?? []).length;
		expect(inside.spread.possessions.items.filter(i => ticksIn(i.mark)).length).toBe(given);
	});

	it("prints the Introductions with this playbook's questions, and ticks the one answered", () => {
		const { intro } = pages()[0].back;
		expect(intro.steps.map(s => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
		const [asked, askOthers] = [intro.steps[3].questions, intro.steps[5].questions];
		expect(asked).toHaveLength(4);
		expect(askOthers).toHaveLength(4);
		expect(asked.map(q => ticksIn(q.marks))).toEqual([0, 1, 0, 0]);
		expect(asked[1].answer).toBe("Rhiannon: since we were children");
		expect(intro.steps[0].answer).toBe("Tall, and always muddy to the knees.");
		expect(intro.steps[1].answer).toBe("");
	});

	// Found live: the narration turns printed their prompts and none of what the player said.
	it("writes what was said on a narration turn under its prompt", () => {
		const html = renderPrintHtml([sheets.get(slug).played]);
		expect(html).toContain('<span class="stonetop-print-step-answer stonetop-print-written">Tall, and always muddy to the knees.</span>');
		expect((html.match(/stonetop-print-step-answer/g) ?? []).length).toBe(1);
	});

	// The user's print, 2026-12-08: every answered question kept its blank line to write on under
	// the answer, and a Blessed with eight answers lost steps 6-8 to a continuation page. The answered
	// row is marked so styles/stonetop-print.css can drop that line; an open one keeps it.
	it("marks an answered question, and only that one, as answered", () => {
		const html = renderPrintHtml([sheets.get(slug).played]);
		const rows = html.match(/<li class="stonetop-print-tick[^"]*">(?:(?!<\/li>).)*Rhiannon: since we were children/s)?.[0] ?? "";
		expect(rows.split("<li ").at(-1)).toMatch(/^class="stonetop-print-tick is-answered"/);
		expect((html.match(/\bis-answered\b/g) ?? []).length).toBe(1);
	});

	// The playbook's two sides, then its inserts (tests/print/insert-pages.test.js).
	it("renders to a document with a page element per page model", () => {
		const html = renderPrintHtml([sheets.get(slug).played]);
		const pageCount = printModel({ sheets: [sheets.get(slug).played] }).pages.length;
		expect(pageCount).toBeGreaterThanOrEqual(3);
		expect((html.match(/class="stonetop-print-page /g) ?? []).length).toBe(pageCount);
		// The book's distressed title art, named for a screen reader and a text search.
		expect(html).toContain(`<h1 class="stonetop-print-title-name"><img class="stonetop-print-title-art" src="assets/print/titles/${slug}.webp" alt="${name.replace(/'/g, "&#x27;")}">`);
	});
});

// The GM may reword the table's prompts, add their own and drop questions (introductions-data.js);
// the printed column follows the dialog, so a player's paper asks what the table is asked.
describe("the Introductions as the GM edited them", () => {
	it("prints the GM's wording and prompts, drops a removed question and keeps answers on their own", async () => {
		const sheet = await playedSheet("the-fox");
		const intro = {
			r1: "First, <strong>say who you are</strong>.", r2: "Second, show what you carry.", step3: "say where you sleep.",
			step4: ["Who taught you?", "Who owes you?", "Who fears you?"], step6: ["Why?"],
			live: { step4: [0, 2], step6: [0] },
			added: [{ key: "x1", html: "What did you lose?" }],
		};
		const introFlags = {
			narration: { r1: "  Wren, the miller's girl.\nQuick and quiet.  ", r3: "In the loft.", x0: "a removed prompt's answer", x1: "My brother." },
			step4: { answers: [{ q: 2, who: "Bryn", a: "since the flood" }] },
		};
		const { steps } = buildCharacterPages({ ...sheet, intro, introFlags })[0].back.intro;
		expect(steps.map(s => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
		expect(steps[0].html).toContain("say who you are");
		expect(steps[3].html).toContain("What did you lose?");
		// What they said on each narration turn, by its own key; an unanswered turn carries nothing.
		expect(steps.slice(0, 4).map(s => s.answer)).toEqual(["Wren, the miller's girl.\nQuick and quiet.", "", "In the loft.", "My brother."]);
		expect(steps[4].questions.map(q => q.html)).toEqual(["Who taught you?", "Who fears you?"]);
		expect(steps[4].questions[1].answer).toBe("Bryn: since the flood");
		expect(steps[5].html).toContain("from 5,");
		expect(steps[7].html).toContain("from 7,");
	});
});

describe("what a character brings that the playbook does not print", () => {
	it("writes an instinct of the player's own on the blank line", async () => {
		const sheet = await gatherLiveSheet("the-fox", { flags: { "instinct.selected": "Spite — To settle every score." } });
		const { instincts } = buildCharacterPages(sheet)[0].cover;
		const own = instincts.at(-1);
		expect(own).toMatchObject({ word: "Spite", description: "To settle every score.", isBlank: false });
		expect(ticksIn(own.mark)).toBe(1);
		expect(instincts.slice(0, -1).every(i => ticksIn(i.mark) === 0)).toBe(true);
	});

	it("lists a move from another playbook under Other moves, ticked", async () => {
		const [foreign] = sourceMovesFor("The Ranger").filter(d => !d.system.isStartingMove);
		const item = makeLiveItem({ name: foreign.name, type: "move", system: { ...structuredClone(foreign.system), moveType: "special" } });
		const sheet = await gatherLiveSheet("the-fox", { items: [item] });
		const { others, main, advanced } = buildCharacterPages(sheet)[1].spread.moves;
		expect(others.map(m => m.name)).toEqual([foreign.name]);
		expect(ticksIn(others[0].boxes)).toBe(1);
		expect([...main, ...advanced].some(m => m.name === foreign.name)).toBe(false);
	});

	it("gives a move whose outcomes are stored apart from its prose the sentence the book ends on", async () => {
		const sheet = await playedSheet("the-blessed");
		const spiritTongue = buildCharacterPages(sheet)[1].spread.moves.main.find(m => m.name === "Spirit Tongue");
		const borrow = spiritTongue.children.find(m => m.name === "Borrow Power");
		expect(borrow.html).toContain("<strong>on a 10+</strong>, you do it and can use the power again");
		expect(borrow.html).toContain("<strong>on a 7-9</strong>, you do it, but lose the power.");
		// The 6- is the GM's, and the book prints none.
		expect(borrow.html).not.toMatch(/6-/);
	});

	it("prints a hold as circles beside the move's name, and a labelled track as a line of them", async () => {
		const blessed = buildCharacterPages(await playedSheet("the-blessed"))[1].spread.moves;
		const rites = allMoves(blessed).find(m => m.name === "Rites of the Land");
		expect(rites.track.label).toBe("Boon");
		expect((rites.track.marks.match(/<svg/g) ?? []).length).toBe(4);
		const fox = buildCharacterPages(await playedSheet("the-fox"))[1].spread.moves;
		const wrist = allMoves(fox).find(m => m.name === "All in the Wrist");
		expect(wrist.track).toBeNull();
		expect(wrist.trackLabels.map(t => t.label)).toEqual(["a few left", "out"]);
	});
});

// The words the paper playbook prints that the sheet words otherwise or leaves to its dialogs
// (Character_playbooks_(all).pdf, checked against it line by line).
describe("the paper's own words", () => {
	it("ends the Stats note on the debility rule", async () => {
		const { spread } = buildCharacterPages(await playedSheet("the-blessed"))[1];
		expect(spread.statsNote).toBe("Assign these scores: +2, +1, +1, +0, +0, -1. When a debility is marked, you roll with disadvantage.");
	});

	it("names the playbook a move is kept for, spells out a stat, and puts a replaced move after a semicolon", async () => {
		const moves = slug => playedSheet(slug).then(s => allMoves(buildCharacterPages(s)[1].spread.moves));
		const find = (list, name) => list.find(m => m.name === name).requires;
		expect(find(await moves("the-blessed"), "Wild Soul")).toBe("(Requires level 2+ and the Blessed)");
		const heavy = await moves("the-heavy");
		expect(find(heavy, "Dangerous")).toBe("(Requires the Heavy)");
		expect(find(heavy, "Musclebound")).toBe("(Requires Strength +2 or higher)");
		const hero = await moves("the-would-be-hero");
		const undaunted = hero.find(m => m.name === "Undaunted");
		expect(undaunted.requires).toBe("(Requires level 6+; replaces Better Part of Valor)");
		expect(undaunted.isStarred).toBe(true);
		expect(undaunted.html).not.toMatch(/crosses off/);
	});

	// The sheet heads the back page's lists in title case; the paper sets its headings in sentence
	// case and each list's question as a line of the body, its "(pick 1 or 2)" beside it, upright.
	it("sets a back page's questions as the paper does: a line of the body, in the paper's case", async () => {
		const blocks = slug => playedSheet(slug).then(s => buildCharacterPages(s)[0].back.lore.blocks);
		const text = b => String(b.html ?? "").replace(/<[^>]*>/g, "").replace(/&#x27;|&#39;/g, "'");
		const heavy = await blocks("the-heavy");
		expect(heavy.filter(b => b.isHeading).map(text)).toEqual(["A history of violence"]);
		const lines = heavy.filter(b => b.isProse).map(text);
		expect(lines).toContain("Just about everyone here talks about the time you… (pick 1 or 2)");
		expect(lines).toContain("What keeps you up at night? (pick 1 or 2)");
		expect(heavy.filter(b => b.isProse).map(b => b.html).join("")).not.toMatch(/<em>\(pick/);
		const lightbearer = (await blocks("the-lightbearer")).filter(b => b.isProse).map(text);
		expect(lightbearer).toContain("In Stonetop's Pavilion of the Gods, Helior's shrine has… (choose 1)");
		// The Seeker's arcana are headings of the paper's own, not questions.
		expect((await blocks("the-seeker")).filter(b => b.isHeading).map(text)).toEqual(expect.arrayContaining(["Major Arcanum", "Minor Arcana"]));
	});

	it("prints the Would-be Hero's asterisk footnote, and no one else's", async () => {
		const footnote = slug => playedSheet(slug).then(s => buildCharacterPages(s)[1].spread.moves.footnote);
		expect(await footnote("the-would-be-hero")).toMatch(/^\* The first time you use any move marked with an asterisk/);
		expect(await footnote("the-blessed")).toBe("");
	});

	it("ends a list of names on 'or', opens a list to combine with its note, and borrows for a place with none", async () => {
		const origins = slug => playedSheet(slug).then(s => buildCharacterPages(s)[0].cover.origins);
		const blessed = await origins("the-blessed");
		expect(blessed[0].names).toMatch(/, Tegwen, or Winned$/);
		expect(blessed.find(o => o.region === "The Wild").names).toMatch(/^mix and match 1-3 of these: Autumn, Badger/);
		expect((await origins("the-fox")).find(o => o.region === "Gordin's Delve").names).toBe("Pick a name from any list");
	});

	it("lists the Beast-Bonded's actions and a Seeker background's arcana, ticking the character's", async () => {
		const ranger = await playedSheet("the-ranger");
		const bonded = buildCharacterPages({ ...ranger, backgroundPicks: { markedActions: ["call-back"] } })[0].cover.backgrounds.find(b => /Beast-Bonded/.test(b.label));
		expect(bonded.lists[0].options.map(o => o.html)).toContain("Call it back to your side");
		const seeker = await playedSheet("the-seeker");
		const patriot = buildCharacterPages({ ...seeker, backgroundPicks: { majorArcanum: "red-scepter" } })[0].cover.backgrounds.find(b => /Patriot/.test(b.label));
		const options = patriot.lists[0].options;
		expect(options.map(o => o.html.replace(/&#x27;|&#39;/g, "'"))).toEqual(["The Hec'tumel Codex", "The Red Scepter", "The Staff of the Lidless Orb"]);
		// Ticked only where the background is the one the character took.
		const picked = patriot.mark.includes(CHECKED);
		expect(options.map(o => ticksIn(o.marks))).toEqual([0, picked ? 1 : 0, 0]);
	});
});

// A printout fills what a character chose and leaves empty what they spend (print-text.js#markRow):
// a sheet is printed between sessions and pencilled during one.
describe("what changes within a session", () => {
	it("leaves HP, Armor, XP, a hold and a possession's uses empty, and writes in Level and debilities", async () => {
		const sheet = await gatherLiveSheet("the-blessed");
		const { snapshot } = sheet;
		snapshot.vitals = { ...snapshot.vitals, damage: "d6", hp: { value: 5, max: 18 }, armor: 2, xp: { value: 3 }, level: 4 };
		const weakened = snapshot.debilities.find(d => d.stats?.length);
		weakened.active = true;
		const rites = snapshot.moves.find(c => c.key === "playbook").moves.find(m => m.name === "Rites of the Land");
		rites.owned = true;
		rites.resource = { ...rites.resource, current: 3 };
		const pouch = snapshot.inventory.possessions.items.find(i => i.resource);
		if (pouch) Object.assign(pouch, { selected: true, resource: { ...pouch.resource, current: pouch.resource.max } });

		const { spread } = buildCharacterPages(sheet)[1];
		const vital = label => spread.vitals.find(v => v.bottom.startsWith(label)).value;
		expect(vital("HP")).toBe("");
		expect(spread.vitals.find(v => v.bottom.startsWith("HP")).bottom).toBe("HP (max 18)");
		expect(vital("Armor")).toBe("");
		expect(vital("XP")).toBe("");
		expect(vital("Level")).toBe(4);
		expect(vital("Damage")).toBe("d6");
		expect(spread.statPairs.find(p => p.debility.label === weakened.name.toLowerCase()).debility.mark).toContain('fill="currentColor"');

		const printed = allMoves(spread.moves).find(m => m.name === "Rites of the Land");
		expect(ticksIn(printed.boxes)).toBe(1);
		expect(printed.track.marks).not.toContain('fill="currentColor"');
		if (pouch) expect(JSON.stringify(spread.possessions.items)).not.toContain('fill="currentColor"');
	});
});

describe("a possession with a block of its own", () => {
	it("sends the Blessed's sacred pouch to the back page, with every line of choices", async () => {
		const [outside, inside] = buildCharacterPages(await gatherLiveSheet("the-blessed", {
			flags: { "possessions.subChoices": { "sacred-pouch": ["material-fur", "trait-sealed"] } },
		}));
		const [pouch] = outside.back.details;
		expect(pouch.title).toBe("Sacred pouch");
		expect(pouch.groups.map(g => g.lines.length)).toEqual([3, 1]);
		const ticked = pouch.groups.flatMap(g => g.lines).flatMap(l => l.options).filter(o => ticksIn(o.marks)).map(o => o.html);
		expect(ticked).toEqual(["fur", "So long as the pouch is sealed, nothing within can be detected or found by magic, nor can anything within escape or affect the outside world."]);
		const line = inside.spread.possessions.items[0].line;
		expect(line).toContain("<strong>Sacred pouch</strong>: see back page. Stock:");
	});

	// The Seeker's pouch is only ever granted (Initiate of the Secret Arts), so the paper Seeker
	// has no such block and a Seeker who never took it must not print one.
	it("prints no pouch block for a Seeker who does not hold one", async () => {
		expect(buildCharacterPages(await playedSheet("the-seeker"))[0].back.details).toEqual([]);
	});
});
