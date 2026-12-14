import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { arcanumCard, buildCardPages, cardFootprint, packCards, treasureCard } from "../../module/print/card-pages.js";
import { gatherSheet, gatherSheets, hasArcanaArt, printKindOf, printModel } from "../../module/print/print-document.js";
import { buildItemReadout } from "../../module/item/item-readout.js";
import { arcanumCardImg } from "../../module/arcana-icons.js";
import { loadArcanaPackDocs } from "../fakes/sourcePack.js";
import { renderPrintHtml, text, walk } from "../fakes/print-fixtures.js";

// Arcana and treasures as cards to cut out (module/print/card-pages.js): a card's front, its back
// beside it, every card of a printout packed onto sheets of playing-card slots. A card prints as
// dealt from the deck, every track and box empty.

const ARCANA = new Map(loadArcanaPackDocs().map(doc => [doc.flags.stonetop.slug, doc]));

/** Every treasure the items pack ships (packs/src/stonetop-items/treasures-and-wonders). */
function loadTreasureDocs() {
	const out = [];
	const read = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(f => (f.isDirectory()
		? read(path.join(dir, f.name))
		: f.name.endsWith(".json") && out.push(JSON.parse(fs.readFileSync(path.join(dir, f.name), "utf8")))));
	read("packs/src/stonetop-items/treasures-and-wonders");
	return out.filter(doc => doc.type === "move").sort((a, b) => a.name.localeCompare(b.name));
}
const TREASURES = loadTreasureDocs();

/** A shipped arcanum gathered as print-document.js#gatherArcanum gathers one, its back kept or not. */
function arcanum(slug, { back = true } = {}) {
	const doc = ARCANA.get(slug);
	const flags = doc.flags.stonetop;
	return { type: "arcanum", name: doc.name, front: flags.front, back: back ? flags.back : null, icon: "" };
}

/** A treasure gathered as print-document.js#gatherTreasure gathers one. */
function treasure(doc, { viewerIsGM = false, concealed = "Unidentified." } = {}) {
	const readout = buildItemReadout(doc, { viewerIsGM });
	return { type: "treasure", name: doc.name, readout, concealed: readout.artifact.concealed ? concealed : "" };
}

const faceText = face => walk(face.blocks).map(b => text([b.html, b.tags, ...(b.options ?? []).map(o => o.html)].filter(Boolean).join(" "))).join(" ");

describe("an arcanum's card", () => {
	it("prints a minor arcanum's front and back as one piece, each face its own blocks", () => {
		const card = arcanumCard(arcanum("carvings-in-a-cave"));
		expect(card.size).toBe("small");
		expect(card.faces.map(f => f.side)).toEqual(["front", "back"]);
		const [front, back] = card.faces;
		expect(front.blocks[0]).toMatchObject({ isCardHead: true, html: "Carvings in a cave" });
		expect(faceText(front)).toContain("At the bottom of a sinkhole is a limestone cave.");
		expect(faceText(front)).toContain("You can study the runes");
		// Each requirement a box of its own to tick, empty.
		const rows = walk(front.blocks).filter(b => b.isTicks).flatMap(b => b.options);
		expect(rows.map(r => text(r.html))).toEqual([
			"… you must carefully restore the runes over a few weeks of work.",
			"… you risk ruining them as you work.",
			"… you must decipher the old writings, which are similar to Stone Lord runes.",
			"… it will then take a few days of study.",
		]);
		for (const row of rows) expect(row.marks).toBe(row.marks.match(/<img[^>]*checkbox\.svg[^>]*>/)[0]);

		expect(back.blocks[0]).toMatchObject({ isCardHead: true, html: "Shell Game of Souls" });
		// A track as long as a stat is lines to write the souls' names on.
		expect(faceText(back)).toContain("Souls (as many as your CON)");
		expect(walk(back.blocks).filter(b => b.isTicks).flatMap(b => b.options)).toHaveLength(3);
		expect(back.blocks.some(b => b.isNote && b.html === "<strong><em>When you touch a dying, intelligent being, speaking their name and words of binding</em></strong>")).toBe(true);
	});

	// Most shipped minors carry the card's back text AND a shorter retelling of its move (the Arcana
	// tab's handle to roll it by); the card printed both, one after the other (the user's print, 2026-12-08).
	it("prints a move its back already tells once, and keeps a move the back never states", () => {
		const ring = faceText(arcanumCard(arcanum("gold-ring")).faces[1]);
		expect(ring.split("spend the better part of a day").length - 1).toBe(1);
		// The tonic's draught is the condensed move's alone: the back says only how to brew it.
		const sphere = arcanumCard(arcanum("huge-wooden-sphere")).faces[1];
		expect(sphere.blocks.some(b => b.isNote && text(b.html) === "When you take a draught of ffyrnig tonic")).toBe(true);
	});

	it("gives a requirement marked more than once a box for each time", () => {
		const rows = walk(arcanumCard(arcanum("cracked-flute")).faces[0].blocks).filter(b => b.isTicks).flatMap(b => b.options);
		const practice = rows.find(r => text(r.html) === "Circle marked");
		expect(practice.marks.match(/checkbox\.svg/g)).toHaveLength(3);
	});

	it("names each circle of a track that has a word for every one, above the words that mark it", () => {
		const back = arcanumCard(arcanum("redwood-basin")).faces[1];
		const age = back.blocks.findIndex(b => b.isNote && text(b.html).startsWith("Age"));
		expect(text(back.blocks[age].html)).toBe("Age youthful, mature, elderly");
		expect(back.blocks[age].html.match(/stonetop-print-mark--circle/g)).toHaveLength(3);
		expect(back.blocks.findIndex(b => b.isProse)).toBeGreaterThan(age);
	});

	it("prints its front alone where the back is withheld, the width of one face", () => {
		const card = arcanumCard(arcanum("carvings-in-a-cave", { back: false }));
		expect(card.faces.map(f => f.side)).toEqual(["front"]);
		expect(cardFootprint(card)).toEqual({ cols: 1, rows: 1 });
		expect(JSON.stringify(card)).not.toContain("Shell Game of Souls");
	});

	it("draws the ○ □ ◇ the cards are written with as marks, and heads a major's front with its art", () => {
		const card = arcanumCard({ ...arcanum("azure-hand"), icon: "assets/icons/arcana/azure-hand.svg" });
		expect(card.faces[0].blocks[0]).toMatchObject({ isCardHead: true, icon: "assets/icons/arcana/azure-hand.svg" });
		// Its load beside its name, and its tags.
		expect(card.faces[0].blocks[0].tags).toContain("diamond.svg");
		expect(text(card.faces[0].blocks[0].tags)).toBe("close, magical, awkward");
		expect(JSON.stringify(card)).not.toMatch(/[◇◆○□]/);
		expect(["wide", "large"]).toContain(card.size);
	});

	// The print window's Print Arcana Pictures (printArcanaArt, anyone's setting).
	it("leaves a major's art off when the reader turns pictures off, and keeps the card's size", () => {
		const major = { ...arcanum("azure-hand"), icon: "assets/icons/arcana/azure-hand.svg" };
		const on = arcanumCard(major, { arcanaArt: true });
		const off = arcanumCard(major, { arcanaArt: false });
		expect(on.faces[0].blocks[0].icon).toBe("assets/icons/arcana/azure-hand.svg");
		expect(off.faces[0].blocks[0].icon).toBe("");
		expect(off.size).toBe(on.size);
		const icons = arcanaArt => walk(printModel({ sheets: [major], arcanaArt }).pages[0].cards[0].faces[0].blocks).map(b => b.icon).filter(Boolean);
		expect(icons(undefined)).toEqual(["assets/icons/arcana/azure-hand.svg"]);
		expect(icons(false)).toEqual([]);
	});

	it("offers the pictures only when a gathered card has art to print", () => {
		expect(hasArcanaArt([arcanum("carvings-in-a-cave")])).toBe(false);
		expect(hasArcanaArt([arcanum("carvings-in-a-cave"), { ...arcanum("azure-hand"), icon: "assets/icons/arcana/azure-hand.svg" }])).toBe(true);
		// A monster's picture is the other checkbox's.
		expect(hasArcanaArt([{ type: "monster", icon: "assets/icons/bestiary/natural-beast.svg" }])).toBe(false);
	});

});

describe("a treasure's card", () => {
	const PENNANT = TREASURES.find(d => d.name === "The Red Pennant");

	it("prints its load, tags, uses and write-up on one face", () => {
		const card = treasureCard(treasure(PENNANT));
		expect(card.faces).toHaveLength(1);
		const [face] = card.faces;
		expect(face.blocks[0].html).toBe("The Red Pennant");
		expect(face.blocks[0].tags.match(/diamond\.svg/g)).toHaveLength(2);
		const words = faceText(face);
		expect(words).toContain("magical");
		expect(words).toContain("Blood");
		expect(words).toContain("When you fly the Red Pennant in battle");
		// Its uses empty, for a pencil.
		expect(JSON.stringify(card)).not.toContain('fill=\\"currentColor\\"');
	});

	it("prints the uses above the tags when they end in a Value, so the Value comes last", () => {
		const [, uses, tags] = treasureCard(treasure(TREASURES.find(d => d.name === "A pot full of dust"))).faces[0].blocks;
		expect(uses.html).toContain("circle");
		expect(tags.html).toContain("Value 1 to the right person");
	});

	it("keeps back what an unidentified artifact keeps back, unless a GM asked for it", () => {
		const hidden = { ...PENNANT, system: { ...PENNANT.system, identifyState: "unknown", artifactHint: "It hangs heavy." } };
		const asPlayer = faceText(treasureCard(treasure(hidden)).faces[0]);
		expect(asPlayer).toContain("Unidentified.");
		expect(asPlayer).toContain("It hangs heavy.");
		expect(asPlayer).not.toContain("magical");
		expect(asPlayer).not.toContain("When you fly the Red Pennant");
		const asGm = faceText(treasureCard(treasure(hidden, { viewerIsGM: true })).faces[0]);
		expect(asGm).toContain("When you fly the Red Pennant");
	});

});

// The size each shipped card needs, measured: the smallest at which the REAL fit pass, in headless
// Chromium, held every one of its faces (z:/tmp/foundry-verify/print/cards-calibrate.mjs, which
// writes tests/fixtures/print/card-sizes.json). Measure again after changing how a card is set:
// its stylesheet rules, its blocks, or CARD_STEPS (print-fit.js; cards are fitted at those, not FIT_STEPS).
describe("the size a card is given", () => {
	const MEASURED = JSON.parse(fs.readFileSync("tests/fixtures/print/card-sizes.json", "utf8"));
	const ORDER = ["small", "wide", "large"];
	const chosen = {
		...Object.fromEntries([...ARCANA].map(([slug]) => [`arcanum:${slug}`, arcanumCard(arcanum(slug)).size])),
		...Object.fromEntries(TREASURES.map(doc => [`treasure:${doc.flags.stonetop.slug}`, treasureCard(treasure(doc)).size])),
	};

	it("is measured for every shipped card, and every one fits a size", () => {
		expect(Object.keys(MEASURED).sort()).toEqual(Object.keys(chosen).sort());
		expect(Object.values(MEASURED)).not.toContain("none");
	});

	it("is never smaller than the card needs", () => {
		for (const [key, need] of Object.entries(MEASURED)) expect(ORDER.indexOf(chosen[key]), `${key} needs ${need}`).toBeGreaterThanOrEqual(ORDER.indexOf(need));
	});

	// Paper the chooser wastes: a card it sends one size up that would have fitted (8 of 250 when
	// measured, the price of never choosing one too small).
	it("is larger than the card needs for only a few", () => {
		const roomy = Object.entries(MEASURED).filter(([key, need]) => ORDER.indexOf(chosen[key]) > ORDER.indexOf(need));
		expect(roomy.length).toBeLessThanOrEqual(8);
	});
});

describe("packing cards onto sheets", () => {
	const card = (size, faces = 1) => ({ name: `${size}${faces}`, size, faces: Array.from({ length: faces }, (_, i) => ({ side: i ? "back" : "front", blocks: [] })) });
	const where = pages => pages.map(page => page.map(c => `${c.name}@${c.col},${c.row}`));

	it("lays eight playing cards to a sheet, four across and two down", () => {
		const pages = packCards(Array.from({ length: 9 }, () => card("small")));
		expect(pages.map(p => p.length)).toEqual([8, 1]);
		expect(pages[0].map(c => [c.col, c.row])).toEqual([[1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [4, 2]]);
	});

	it("lays a card and its back side by side, four to a sheet", () => {
		const pages = packCards(Array.from({ length: 5 }, () => card("small", 2)));
		expect(pages.map(p => p.length)).toEqual([4, 1]);
		expect(pages[0][0]).toMatchObject({ cols: 2, rows: 1, pair: true });
	});

	it("fills a hole a pair could not take with a later card that fits it", () => {
		// The second pair finds one slot left in the first row, and takes the second; the single
		// after it goes back for the slot.
		const pages = packCards([card("small"), card("small", 2), card("small", 2), card("small"), card("small")]);
		expect(where(pages)).toEqual([["small1@1,1", "small2@2,1", "small2@1,2", "small1@4,1", "small1@3,2"]]);
	});

	it("gives a long card's two faces the whole row or the whole sheet", () => {
		expect(cardFootprint(card("wide", 2))).toEqual({ cols: 4, rows: 1 });
		expect(cardFootprint(card("large", 2))).toEqual({ cols: 4, rows: 2 });
		const pages = packCards([card("large", 2), card("small"), card("wide", 2), card("large")]);
		expect(where(pages)).toEqual([["large2@1,1"], ["small1@1,1", "wide2@1,2"], ["large1@1,1"]]);
	});

	it("is one run of pages, after every other", () => {
		const sheets = [
			{ type: "arcanum", ...arcanum("carvings-in-a-cave") },
			{ type: "treasure", ...treasure(TREASURES[0]) },
		];
		const { pages } = printModel({ sheets });
		expect(pages.map(p => [p.kind, p.run])).toEqual([["cards", 0]]);
		expect(pages[0].cards.map(c => c.name)).toEqual(["Carvings in a cave", TREASURES[0].name]);
		expect(buildCardPages([])).toEqual([]);
	});
});

describe("a rendered sheet of cards", () => {
	it("draws each card at its place, its faces fitted apart, with nothing pressed or left as a glyph", () => {
		const html = renderPrintHtml([
			{ type: "arcanum", ...arcanum("carvings-in-a-cave") },
			{ type: "arcanum", ...arcanum("azure-hand"), icon: "assets/icons/arcana/azure-hand.svg" },
			{ type: "treasure", ...treasure(TREASURES[3]) },
		]);
		expect(html).toContain('<section class="stonetop-print-page stonetop-print-page--cards"');
		expect(html).toContain('class="stonetop-print-cut stonetop-print-cut--c1 stonetop-print-cut--r1 stonetop-print-cut--span-c2 stonetop-print-cut--span-r1 stonetop-print-cut--pair"');
		expect(html).toContain('<div class="stonetop-print-card stonetop-print-card--back">');
		expect(html).toContain('<img class="stonetop-print-card-icon" src="assets/icons/arcana/azure-hand.svg" alt="">');
		expect(html).not.toMatch(/[◇◆○□]|\[object Object\]|undefined/);
		expect(html).not.toMatch(/<(input|button|select|textarea|script|a)\b/);
	});
});

describe("gathering an item to print", () => {
	let priorGame;
	afterEach(() => { global.game = priorGame; });

	const item = (doc, extra = {}) => ({ ...doc, documentName: "Item", uuid: `Item.${doc._id ?? doc.name}`, ...extra });

	it("knows an arcanum and a treasure from any other item", () => {
		expect(printKindOf(item(ARCANA.get("azure-hand")))).toBe("arcanum");
		expect(printKindOf(item(TREASURES[0]))).toBe("treasure");
		expect(printKindOf(item({ name: "Awl", type: "move", system: { moveType: "inventory" }, flags: { stonetop: {} } }))).toBeNull();
		expect(printKindOf(item({ name: "Crinwin", type: "monster" }))).toBeNull();
	});

	// The user's call: nothing is hidden when printed. The GM hands a back over once it is earned.
	it("prints an arcanum's back whoever prints it, earned or not", async () => {
		const azure = item(ARCANA.get("azure-hand"), { pack: "stonetop-pwd.stonetop-arcana" });
		priorGame = global.game;
		for (const user of [{ isGM: true }, { id: "p", isGM: false }]) {
			global.game = { user, actors: [], settings: { get: () => false } };
			expect((await gatherSheet(azure)).back.title).toBe("Mysteries of the Azure Hand");
		}
	});

	it("prints an unidentified treasure whole, still marked as unidentified", async () => {
		const pennant = TREASURES.find(d => d.name === "The Red Pennant");
		const hidden = item({ ...pennant, system: { ...pennant.system, identifyState: "unknown" } });
		priorGame = global.game;
		global.game = { user: { id: "p", isGM: false }, i18n: { localize: key => `«${key}»` } };
		const sheet = await gatherSheet(hidden);
		expect(sheet.readout.artifact.lore).toContain("Red Pennant");
		expect(sheet.concealed).toBe("«stonetop.artifact.chipUnknown»");
	});
});

// A playbook prints with the arcana its character holds (print-document.js#gatherSheets), as the
// user asked: every card in hand, each once.
describe("a character's own arcana", () => {
	let priorGame;
	afterEach(() => { global.game = priorGame; });

	const asItem = slug => ({ ...ARCANA.get(slug), documentName: "Item", uuid: `Compendium.x.Item.${slug}`, pack: "stonetop-pwd.stonetop-arcana" });
	const character = (name, arcana) => ({
		documentName: "Actor", id: name, name, type: "character", system: {},
		flags: { "stonetop-pwd": { arcana } },
		typedActor: { buildSnapshot: async () => ({}), playbook: async () => null, playbookMoveDefinitions: async () => [], invocationSource: async () => null },
	});
	const cards = sheets => sheets.filter(s => s.type === "arcanum").map(s => [s.name, !!s.held]);
	const gather = (docs, opts = {}) => gatherSheets(docs, { ...opts, arcanumItem: async slug => asItem(slug) });

	it("prints every card a character holds, identified or not, and not a lead", async () => {
		priorGame = global.game;
		global.game = { user: { isGM: true }, actors: [], items: [], settings: { get: () => false } };
		const aerin = character("Aerin", { owned: ["azure-hand", "carvings-in-a-cave", "the-key"], identified: ["azure-hand"], leads: ["the-key"] });
		const name = slug => ARCANA.get(slug).name;
		expect(cards(await gather([aerin]))).toEqual([[name("azure-hand"), true], [name("carvings-in-a-cave"), true]]);
	});

	it("prints a card once, however many ask for it, and leaves the cards out of the PDF's name", async () => {
		priorGame = global.game;
		global.game = { user: { isGM: true }, actors: [], items: [], settings: { get: () => false } };
		const held = { owned: ["azure-hand", "carvings-in-a-cave"], identified: ["azure-hand", "carvings-in-a-cave"] };
		const sheets = await gather([character("Aerin", held), asItem("azure-hand"), character("Brakkos", held)]);
		const name = slug => ARCANA.get(slug).name;
		expect(cards(sheets)).toEqual([[name("azure-hand"), false], [name("carvings-in-a-cave"), true]]);
		expect(printModel({ sheets: sheets.map(s => (s.type === "character" ? { type: "nobody", name: s.name } : s)) }).title)
			.toBe(`Aerin, ${name("azure-hand")}, Brakkos`);
	});
});

// The headless-browser check reads these (z:/tmp/foundry-verify/print/print-verify.mjs), written
// only when a directory is named: every shipped arcanum with its back, and every treasure.
describe("the cards fixture", () => {
	it("is written for the browser check when asked", () => {
		const out = process.env.PRINT_FIXTURES_OUT;
		if (!out) return;
		// With each major's art, as gatherArcanum gives it.
		const art = slug => arcanumCardImg({ slug, major: ARCANA.get(slug).flags.stonetop.major })?.replace(/^systems\/[^/]+\//, "") ?? "";
		const arcana = [...ARCANA.keys()].sort().map(slug => ({ type: "arcanum", ...arcanum(slug), icon: art(slug) }));
		fs.mkdirSync(out, { recursive: true });
		fs.writeFileSync(`${out}/cards-arcana-letter-book.html`, renderPrintHtml(arcana));
		fs.writeFileSync(`${out}/cards-arcana-a4-book.html`, renderPrintHtml(arcana, { paper: "a4" }));
		fs.writeFileSync(`${out}/cards-treasures-letter-book.html`, renderPrintHtml(TREASURES.map(doc => ({ type: "treasure", ...treasure(doc) }))));
	});
});
