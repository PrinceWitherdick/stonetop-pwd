// Moves (and one background) that let a character roll a different stat for a basic move
// (module/data/alt-stat-grants.js), and the sheet's stat picker that offers them.
//
// Two gaps from the 2026-09-25 Fox audit: every grant counted a move that was only ON the sheet,
// learned or not (an un-learned Skill at Arms still offered +DEX on Clash), and the Fox's The
// Natural ("When you Seek Insight, you may roll +INT instead of +WIS") offered nothing at all.

import { describe, it, expect, vi } from "vitest";
import { altStatGrantsFor, altStatGrantForMove, altStatNotes } from "../../../module/data/alt-stat-grants.js";
import { knowThingsRollChoices } from "../../../module/actors/character/arcana-identify.js";
import { buildLiveCharacter, makeLiveItem } from "../../fakes/LiveCharacter.js";
import { createStonetopCharacterSheetClass } from "../../../module/actors/character/StonetopCharacterSheet.js";

const NATURAL = { playbook: "The Fox", background: "the-natural" };

describe("altStatGrantsFor", () => {
	it("grants off a learned move, and only the stat that move names", () => {
		const rows = altStatGrantsFor({ moveName: "Clash", defaultStat: "str" }, { learnedMoveNames: ["Skill at Arms"] });
		expect(rows.map(g => g.altStat)).toEqual(["dex"]);
		expect(altStatGrantsFor({ moveName: "Clash", defaultStat: "str" }, { learnedMoveNames: [] })).toEqual([]);
	});

	it("grants a blanket stat by the move's default stat (Laugh at Danger, every CON move)", () => {
		const rows = altStatGrantsFor({ moveName: "Anything", defaultStat: "con" }, { learnedMoveNames: ["Laugh at Danger"] });
		expect(rows.map(g => g.altStat)).toEqual(["cha"]);
	});

	it("grants The Natural's +INT on Seek Insight to a Fox who took it, and to no one else", () => {
		const seek = { moveName: "Seek Insight", defaultStat: "wis" };
		expect(altStatGrantsFor(seek, NATURAL).map(g => g.altStat)).toEqual(["int"]);
		expect(altStatGrantsFor(seek, { playbook: "The Fox", background: "a-life-of-crime" })).toEqual([]);
		// The slug alone is not the background: another playbook's slug of the same name is not it.
		expect(altStatGrantsFor(seek, { playbook: "The Heavy", background: "the-natural" })).toEqual([]);
		// ...and only on the move it names.
		expect(altStatGrantsFor({ moveName: "Know Things", defaultStat: "int" }, NATURAL)).toEqual([]);
	});

	// Wild Speech (Book I p.131): "When you Persuade a beast, you can choose to roll +WIS". A beast is an NPC, so
	// the NPC Persuade only, and only learned (playbook audit RAN-L2, 2026-11-22).
	it("grants Wild Speech's +WIS on Persuade (vs. NPCs) only, and only learned", () => {
		const npcs = { moveName: "Persuade (vs. NPCs)", defaultStat: "cha" };
		expect(altStatGrantsFor(npcs, { learnedMoveNames: ["Wild Speech"] }).map(g => g.altStat)).toEqual(["wis"]);
		expect(altStatGrantsFor({ moveName: "Persuade (vs. PCs)", defaultStat: "cha" }, { learnedMoveNames: ["Wild Speech"] })).toEqual([]);
		expect(altStatGrantsFor(npcs, { learnedMoveNames: [] })).toEqual([]);
	});

	it("never lets a background row answer for a move name that is missing", () => {
		expect(altStatGrantForMove(undefined)).toBeNull();
		expect(altStatGrantForMove("Skill at Arms")?.altStat).toBe("dex");
	});
});

describe("knowThingsRollChoices reads the same table", () => {
	it("takes the playbook and background through to the table's matching", () => {
		expect(knowThingsRollChoices(["Well-Read"], NATURAL).stats).toEqual(["int", "wis"]);
		expect(knowThingsRollChoices([], NATURAL).hasChoice).toBe(false);
	});

	it("so an arcanum's identifying Know Things offers the Penitent +STR, named by the background", () => {
		const choices = knowThingsRollChoices([], { playbook: "The Marshal", background: "penitent" });
		expect(choices.stats).toEqual(["int", "str"]);
		expect(choices.statGrants).toEqual(["Penitent"]);
		expect(knowThingsRollChoices([], { playbook: "The Marshal", background: "luminary" }).hasChoice).toBe(false);
	});

	it("and owes the card the Penitent's question when +STR is picked, keyed by the stat", () => {
		const choices = knowThingsRollChoices(["Well-Read"], { playbook: "The Marshal", background: "penitent" });
		expect(choices.statNotes).toEqual({
			str: ["Penitent: the GM asks who you wronged back then, or who might still hold a grudge. Answer them now."],
		});
		expect(knowThingsRollChoices(["Well-Read"], NATURAL).statNotes).toEqual({});
	});
});

describe("altStatNotes: a row's card line", () => {
	const rows = altStatGrantsFor({ moveName: "Know Things", defaultStat: "int" },
		{ learnedMoveNames: ["Well-Read"], playbook: "The Marshal", background: "penitent" });

	it("is the granting row's note, localized, for the stat it granted", () => {
		expect(altStatNotes(rows, "str")).toEqual(["Penitent: the GM asks who you wronged back then, or who might still hold a grudge. Answer them now."]);
	});

	it("is nothing for the default stat, a row with no note, or no rows", () => {
		expect(altStatNotes(rows, "int")).toEqual([]);
		expect(altStatNotes(rows, "wis")).toEqual([]);
		expect(altStatNotes([], "str")).toEqual([]);
		expect(altStatNotes(undefined, "str")).toEqual([]);
	});
});

// ── The sheet's stat picker ────────────────────────────────────────────────────
function sheetFor(char, actor) {
	actor.typedActor = char;
	actor.items.get = id => actor.items.find(i => i._id === id);
	const Base = class {
		constructor() { this._actor = actor; }
		get actor() { return this._actor; }
		get isEditable() { return true; }
		async getData() { return {}; }
		activateListeners() {}
		render = vi.fn();
	};
	const sheet = new (createStonetopCharacterSheetClass(Base))();
	sheet._stonetopCharacter = char;
	return sheet;
}

const rollableFor = item => ({ closest: () => ({ dataset: { itemId: item._id } }) });
const basic = (name, rollType) => makeLiveItem({ name, type: "move", system: { moveType: "basic", rollType } });
const pbMove = (name, { learned = true } = {}) => makeLiveItem({
	name, type: "move", system: { moveType: "playbook", description: `<p>${name}'s text.</p>` },
	flags: learned ? undefined : { "stonetop-pwd": { learned: false } },
});

describe("the sheet's alternate-stat offer", () => {
	it("offers +DEX on Clash for a learned Skill at Arms, and nothing once it is switched off", async () => {
		const clash = basic("Clash", "str");
		const on = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [clash, pbMove("Skill at Arms")] });
		const offer = await sheetFor(on.char, on.actor)._altStatChoiceForRollable(rollableFor(clash));
		expect(offer.stats).toEqual(["str", "dex"]);
		expect(offer.grants.map(g => g.name)).toEqual(["Skill at Arms"]);

		const clash2 = basic("Clash", "str");
		const off = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [clash2, pbMove("Skill at Arms", { learned: false })] });
		expect(await sheetFor(off.char, off.actor)._altStatChoiceForRollable(rollableFor(clash2))).toBeNull();
	});

	// GUARD (wave 4): a move a player wrote under a book move's name acts as itself (owns-move.js#bookMoveName),
	// on either side: a homebrew "Clash" is offered no +DEX, and a homebrew "Skill at Arms" grants none.
	it("offers nothing on a player's own \"Clash\", and a player's own \"Skill at Arms\" grants nothing", async () => {
		const custom = { "stonetop-pwd": { custom: true } };
		const homebrewClash = makeLiveItem({ name: "Clash", type: "move", system: { moveType: "other", rollType: "str" }, flags: custom });
		const one = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [homebrewClash, pbMove("Skill at Arms")] });
		expect(await sheetFor(one.char, one.actor)._altStatChoiceForRollable(rollableFor(homebrewClash))).toBeNull();

		const clash = basic("Clash", "str");
		const homebrewSkill = makeLiveItem({ name: "Skill at Arms", type: "move", system: { moveType: "other" }, flags: custom });
		const two = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [clash, homebrewSkill] });
		expect(await sheetFor(two.char, two.actor)._altStatChoiceForRollable(rollableFor(clash))).toBeNull();
	});

	it("does not offer +CHA on a CON move for an un-learned Laugh at Danger", async () => {
		const con = basic("Endure", "con");
		const { char, actor } = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [con, pbMove("Laugh at Danger", { learned: false })] });
		expect(await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(con))).toBeNull();
	});

	it("offers The Natural's +INT on Seek Insight, quoting the background's own sentence", async () => {
		const seek = basic("Seek Insight", "wis");
		const { char, actor } = buildLiveCharacter({
			slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [seek],
			flags: { "background.selected": "the-natural" },
		});
		const offer = await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(seek));
		expect(offer.stats).toEqual(["wis", "int"]);
		expect(offer.grants[0].name).toBe("The Natural");
		expect(offer.grants[0].system.description).toContain("roll +INT instead of +WIS");
		// Only the rule, not the character's life story.
		expect(offer.grants[0].system.description).not.toContain("You grew up around here");
	});

	// Heavy audit (2026-09-25): Blood-Soaked Past's "+STR instead of +CHA" to Persuade and "+CON
	// instead of +CHA" on Formidable offered nothing. The quote looked for "Persuade (vs. NPCs)" in
	// a background that only ever says "Persuade", so even a table row would have quoted nothing.
	it("offers Blood-Soaked Past's +STR on either Persuade, quoting the background's rule", async () => {
		for (const name of ["Persuade (vs. NPCs)", "Persuade (vs. PCs)"]) {
			const persuade = basic(name, "cha");
			const { char, actor } = buildLiveCharacter({
				slug: "the-heavy", name: "The Heavy", seedStartingMoves: false, items: [persuade],
				flags: { "background.selected": "blood-soaked-past" },
			});
			const offer = await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(persuade));
			expect(offer.stats).toEqual(["cha", "str"]);
			expect(offer.grants[0].name).toBe("Blood-Soaked Past");
			expect(offer.grants[0].system.description).toContain("roll +STR instead of +CHA");
			expect(offer.grants[0].system.description).not.toContain("a name mothers used to scare");
		}
	});

	it("offers Blood-Soaked Past's +CON on Formidable, and neither grant to another background", async () => {
		const formidable = makeLiveItem({ name: "Formidable", type: "move", system: { moveType: "playbook", rollType: "cha" } });
		const { char, actor } = buildLiveCharacter({
			slug: "the-heavy", name: "The Heavy", seedStartingMoves: false, items: [formidable],
			flags: { "background.selected": "blood-soaked-past" },
		});
		const offer = await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(formidable));
		expect(offer.stats).toEqual(["cha", "con"]);
		expect(offer.grants[0].system.description).toContain("roll +CON instead of +CHA");

		const persuade = basic("Persuade (vs. NPCs)", "cha");
		const sheriff = buildLiveCharacter({
			slug: "the-heavy", name: "The Heavy", seedStartingMoves: false, items: [persuade],
			flags: { "background.selected": "sheriff" },
		});
		expect(await sheetFor(sheriff.char, sheriff.actor)._altStatChoiceForRollable(rollableFor(persuade))).toBeNull();
	});

	// Marshal audit (2026-09-26): the Penitent's "draw on your bloody past to Know Things, you may
	// roll +STR instead of +INT" offered nothing.
	it("offers the Penitent's +STR on Know Things, quoting the background's rule, and not to a Scion", async () => {
		const know = basic("Know Things", "int");
		const { char, actor } = buildLiveCharacter({
			slug: "the-marshal", name: "The Marshal", seedStartingMoves: false, items: [know],
			flags: { "background.selected": "penitent" },
		});
		const offer = await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(know));
		expect(offer.stats).toEqual(["int", "str"]);
		expect(offer.grants[0].name).toBe("Penitent");
		expect(offer.grants[0].system.description).toContain("roll +STR instead of +INT");
		expect(offer.grants[0].system.description).toContain("who might still hold a grudge");
		expect(offer.grants[0].system.description).not.toContain("ne'er-do-wells");

		const know2 = basic("Know Things", "int");
		const scion = buildLiveCharacter({
			slug: "the-marshal", name: "The Marshal", seedStartingMoves: false, items: [know2],
			flags: { "background.selected": "scion" },
		});
		expect(await sheetFor(scion.char, scion.actor)._altStatChoiceForRollable(rollableFor(know2))).toBeNull();
	});

	// Marshal re-audit (2026-10-18): "If you do, the GM will ask you who you wronged back then or who might
	// still hold a grudge. Answer them now." Rolled +STR, nothing told the GM. The row's note rides the card.
	it("puts the Penitent's question on a Know Things rolled +STR, and nothing on one rolled +INT", async () => {
		const know = basic("Know Things", "int");
		const { char, actor } = buildLiveCharacter({
			slug: "the-marshal", name: "The Marshal", seedStartingMoves: false, items: [know],
			flags: { "background.selected": "penitent" },
		});
		const sheet = sheetFor(char, actor);
		const seen = [];
		global.Dialog = vi.fn(function (d) { seen.push(d); this.render = vi.fn(); });
		global.Handlebars = { helpers: { statLabel: k => k.toUpperCase() } };
		sheet._promptRollOptions = vi.fn(async () => ({ situational: 0 }));
		const rolled = vi.spyOn(char, "onRoll").mockResolvedValue(true);
		const rollable = rollableFor(know);

		const offer = await sheet._altStatChoiceForRollable(rollable);
		// A window for each roll: one chooser answers to its first press alone (borrowed-move-roll.test.js).
		const choose = () => sheet._promptStatChoice(offer.item, rollable, offer.stats, { grants: offer.grants, rows: offer.rows });
		choose();
		await seen[0].buttons.str.callback();
		expect(rolled).toHaveBeenLastCalledWith({ currentTarget: rollable }, {
			statOverride: "str", situational: 0,
			conditionNotes: ["Penitent: the GM asks who you wronged back then, or who might still hold a grudge. Answer them now."],
		});
		choose();
		await seen[1].buttons.int.callback();
		expect(rolled).toHaveBeenLastCalledWith({ currentTarget: rollable }, { statOverride: "int", situational: 0 });
	});

	// Ranger audit M3: Wide Wanderer's "When you Know Things about the wider world, you can roll +WIS
	// instead of +INT" offered nothing.
	it("offers Wide Wanderer's +WIS on Know Things, quoting the background's rule, and not to a Mighty Hunter", async () => {
		const know = basic("Know Things", "int");
		const { char, actor } = buildLiveCharacter({
			slug: "the-ranger", name: "The Ranger", seedStartingMoves: false, items: [know],
			flags: { "background.selected": "wide-wanderer" },
		});
		const offer = await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(know));
		expect(offer.stats).toEqual(["int", "wis"]);
		expect(offer.grants[0].name).toBe("Wide Wanderer");
		expect(offer.grants[0].system.description).toContain("roll +WIS instead of +INT");
		expect(offer.grants[0].system.description).not.toContain("Neighbors list");

		const know2 = basic("Know Things", "int");
		const hunter = buildLiveCharacter({
			slug: "the-ranger", name: "The Ranger", seedStartingMoves: false, items: [know2],
			flags: { "background.selected": "mighty-hunter" },
		});
		expect(await sheetFor(hunter.char, hunter.actor)._altStatChoiceForRollable(rollableFor(know2))).toBeNull();
		// The arcana identify picker reads the same row: the player may pick it there too.
		expect(knowThingsRollChoices([], { playbook: "The Ranger", background: "wide-wanderer" }).stats).toEqual(["int", "wis"]);
	});

	it("offers nothing on Seek Insight to a Fox of another background", async () => {
		const seek = basic("Seek Insight", "wis");
		const { char, actor } = buildLiveCharacter({
			slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [seek],
			flags: { "background.selected": "a-life-of-crime" },
		});
		expect(await sheetFor(char, actor)._altStatChoiceForRollable(rollableFor(seek))).toBeNull();
	});
});

// The Fox's Laugh at Danger: "When you are about to roll +CON and you make a joke about the adversity
// you face, you can roll +CHA instead." Every +CON roll, the stat block's bare one included.
describe("the sheet's bare stat roll", () => {
	const statRollable = stat => ({ dataset: { roll: stat }, closest: () => null, classList: { contains: () => false } });

	it("offers Laugh at Danger's +CHA on a bare +CON, quoting the move, and nothing on another stat", async () => {
		const { char, actor } = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [pbMove("Laugh at Danger")] });
		const sheet = sheetFor(char, actor);
		const offer = await sheet._bareStatAltChoice(statRollable("con"));
		expect(offer.stats).toEqual(["con", "cha"]);
		expect(offer.grants.map(g => g.name)).toEqual(["Laugh at Danger"]);
		expect(await sheet._bareStatAltChoice(statRollable("dex"))).toBeNull();
	});

	it("offers nothing once Laugh at Danger is switched off, or on a move's own rollable", async () => {
		const off = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [pbMove("Laugh at Danger", { learned: false })] });
		expect(await sheetFor(off.char, off.actor)._bareStatAltChoice(statRollable("con"))).toBeNull();
		const endure = basic("Endure", "con");
		const on = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [endure, pbMove("Laugh at Danger")] });
		const moveRollable = { dataset: { roll: "con" }, closest: () => ({ dataset: { itemId: endure._id } }) };
		expect(await sheetFor(on.char, on.actor)._bareStatAltChoice(moveRollable)).toBeNull();
	});

	it("asks the stat on a bare +CON click and rolls the stat picked", async () => {
		const { char, actor } = buildLiveCharacter({ slug: "the-fox", name: "The Fox", seedStartingMoves: false, items: [pbMove("Laugh at Danger")] });
		const sheet = sheetFor(char, actor);
		const seen = [];
		global.Dialog = vi.fn(function (d) { seen.push(d); this.render = vi.fn(); });
		global.Handlebars = { helpers: { statLabel: k => k.toUpperCase() } };
		sheet._promptRollOptions = vi.fn(async () => ({ rollMode: "normal" }));
		const rolled = vi.spyOn(char, "onDirectStatRoll").mockResolvedValue({ total: 9 });
		const rollable = statRollable("con");

		expect(await sheet._resolveMoveRollPrompts(rollable)).toBe("handled");
		expect(Object.keys(seen[0].buttons)).toEqual(["con", "cha"]);
		expect(seen[0].content).toContain("Laugh at Danger");
		await seen[0].buttons.cha.callback();
		expect(sheet._promptRollOptions).toHaveBeenCalledWith(expect.objectContaining({ rollable, title: "Roll +CHA" }));
		expect(rolled).toHaveBeenCalledWith("cha", { rollMode: "normal" });
	});
});
