import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MONSTER_CHOICES, monsterChoiceList } from "../../../module/data/monster-choices.js";
import { CHOICES_FLAG, choiceRows, dismissedAnswer, pendingChoices, planChoice, decidedPaths, optionForFace, tokenFootprint } from "../../../module/actors/monster/monster-choice-plan.js";
import { createStonetopMonsterSheetClass } from "../../../module/actors/monster/StonetopMonsterSheet.js";
import { monsterRefresh, statHash } from "../../../module/migration/bestiary-refresh.js";
import { readRepo } from "../../fakes/css.js";
import { loadPackDocs } from "../../fakes/sourcePack.js";

// The decisions a stat block leaves to the GM, and the "Choices to make" strip that asks them.
//
// A few of Book II's stat blocks are not finished numbers: "Armor 1 to 3 (skill, armor, and/or
// shield)", "Instinct (pick 1 or roll 1d6)", "HP varies; Armor by HP", a Tulpa printed as tick boxes.
// Each shipped as one guess. The monster sheet now lists what is open on such a block, on the world's
// copy and on each token of it, until every line is set or dismissed.
//
// It is a strip on the sheet and NOT a question at creation: monsters
// arrive two hundred at a time from the world seed, or mid-scene from Start a Fight, with nobody there
// to answer. And it never blocks: under it the stat block works as printed.

const shipped = loadPackDocs("stonetop-bestiary").filter(d => d.type === "monster");
const byName = name => structuredClone(shipped.find(d => d.name === name));
const choiceOf = (actor, key) => monsterChoiceList(actor._id).find(c => c.key === key);
const SYSTEM = "stonetop-pwd";
const answered = (actor, answers) => ({ ...actor, flags: { [SYSTEM]: { [CHOICES_FLAG]: answers } } });

describe("the lists", () => {
	it("are each for a stat block the pack ships", () => {
		const ids = new Set(shipped.map(d => d._id));
		expect(Object.keys(MONSTER_CHOICES).filter(id => !ids.has(id))).toEqual([]);
	});

	it("give every choice a key of its own, a question, and a button that names what it commits", () => {
		for (const [id, list] of Object.entries(MONSTER_CHOICES)) {
			expect(new Set(list.map(c => c.key)).size, id).toBe(list.length);
			for (const c of list) {
				expect(["one", "many", "text"], `${id} ${c.key}`).toContain(c.kind);
				expect(c.label, `${id} ${c.key}`).toBeTruthy();
				// "Set its Armor", never "OK": the style guide's rule for a button.
				expect(c.commit, `${id} ${c.key}`).toMatch(/^(Set|Add) /);
				if (c.kind === "text") expect(JSON.stringify(c.effect), `${id} ${c.key}`).toContain("{text}");
				else expect(new Set(c.options.map(o => o.id)).size, `${id} ${c.key}`).toBe(c.options.length);
			}
		}
	});

	// "Pick or roll": every face of the die lands somewhere, except where the book's own table says
	// to roll again (`again`, the Bhoka's 6), and a face is never both.
	it("cover the die of a choice the book lets you roll", () => {
		for (const [id, list] of Object.entries(MONSTER_CHOICES)) {
			for (const c of list.filter(c => c.die)) {
				const sides = Number(c.die.slice(1));
				const missing = Array.from({ length: sides }, (_, i) => i + 1).filter(face => !optionForFace(c, face));
				expect(missing, `${id} ${c.key}`).toEqual(c.again ?? []);
			}
		}
	});
});

describe("Armor the book prints as a range", () => {
	// The pack's value was the middle of the range. It ships the low end now, under the book's own
	// range as its caption, and the strip asks.
	it.each([["Adventurer", 1, "skill, armor, and/or shield (1–3)"], ["Hillfolk Rider", 0, "thick hides, shield (0–2)"],
		["Spirit-talker", 0, "thick hides, shield (0–2)"], ["Bandit", 0, "hides, shields (up to 2)"],
		["Bandit (South Manmarch)", 0, "hides, shields (up to 2)"], ["Thraulgwyn Raider", 0, "human hide (0 or 1)"],
	])("%s ships its lowest Armor, and asks", (name, value, source) => {
		const actor = byName(name);
		expect(actor.system.attributes.armor).toEqual({ value, source });
		expect(pendingChoices(actor._id, actor).map(c => c.key)).toContain("armor");
	});

	it("sets the number and what gives it", () => {
		const actor = byName("Adventurer");
		const plan = planChoice(actor, choiceOf(actor, "armor"), "armor3");
		expect(plan.update).toEqual({ "system.attributes.armor.value": 3, "system.attributes.armor.source": "skill, armor, shield" });
		expect(plan.stored).toEqual({ answer: "armor3", paths: ["system.attributes.armor.value", "system.attributes.armor.source"] });
	});
});

describe("what a pick writes", () => {
	it("puts a typed tag where the book printed “[pick 1 more]”", () => {
		const actor = byName("Adventurer");
		const plan = planChoice(actor, choiceOf(actor, "tag"), "  lucky ");
		expect(plan.update["system.tags"]).toBe("group, hoarder, devious, lucky");
	});

	it("writes nothing for an empty answer, and says why", () => {
		const actor = byName("Adventurer");
		expect(planChoice(actor, choiceOf(actor, "tag"), "   ")).toEqual({ error: "Write something first." });
		expect(planChoice(actor, choiceOf(actor, "armor"), "")).toEqual({ error: "Pick one first." });
	});

	// A vortex's HP is its size (Book II p.408), and Armor and damage follow it.
	it("sizes a vortex: HP, Armor and the die in its damage line", () => {
		const actor = byName("Earth Vortex");
		const plan = planChoice(actor, choiceOf(actor, "size"), "huge");
		expect(plan.update["system.attributes.hp.max"]).toBe(28);
		expect(plan.update["system.attributes.hp.value"]).toBe(28);
		// "+1 (made of rock)" on the earth vortex alone.
		expect(plan.update["system.attributes.armor.value"]).toBe(4);
		expect(plan.update["system.attributes.damage.rollFormula"]).toBe("d10+5");
		expect(plan.update["system.attributes.damage.value"]).toMatch(/^smash d10\+5 \(hand, close\)/);
		expect(planChoice(byName("Wind Vortex"), choiceOf(byName("Wind Vortex"), "size"), "tiny").update["system.attributes.armor.value"]).toBe(1);
	});

	// The header, the print and the HP reset read `system.size`. A Huge Bhoka read "large" and "huge".
	it("sets the size field with the size tag, never the tag alone", () => {
		for (const [id, list] of Object.entries(MONSTER_CHOICES)) {
			for (const option of list.flatMap(c => c.options ?? [])) {
				const size = option.effect.tags?.find(tag => ["tiny", "small", "large", "huge"].includes(tag));
				if (size) expect(option.effect.set?.["system.size"], `${id} ${option.id}`).toBe(size);
			}
		}
		const bhoka = byName("Bhoka");
		const plan = planChoice(bhoka, choiceOf(bhoka, "trait"), "huge");
		expect(plan.update["system.size"]).toBe("huge");
		expect(plan.update["system.tags"].split(", ")).not.toContain("large");
		expect(plan.stored.paths).toContain("system.size");
		const vortex = byName("Wind Vortex");
		const sizes = choiceOf(vortex, "size").options.map(o => planChoice(vortex, choiceOf(vortex, "size"), o.id).update["system.size"]);
		expect(sizes).toEqual(["tiny", "small", "", "large", "huge"]);
	});

	it("keeps a hurt monster's wounds when its size changes", () => {
		const actor = byName("Hollow Fae");
		actor.system.attributes.hp.value = 7;
		const plan = planChoice(actor, choiceOf(actor, "size"), "huge");
		expect(plan.update["system.attributes.hp.max"]).toBe(27);
		expect(plan.update["system.attributes.hp.value"]).toBe(7);
		expect(plan.update["system.attributes.damage.value"]).toBe("life-drain d10+3 (hand, close, area, ignores armor, reach)");
		expect(plan.update["system.tags"]).toContain("huge");
	});

	// "Child-sized (small; reduce damage die one size, hand)", worked from the number already set.
	it("works a Servant of Daagon's size from its number", () => {
		const actor = byName("Servant of Daagon");
		const horde = planChoice(actor, choiceOf(actor, "number"), "horde");
		expect(horde.update).toMatchObject({ "system.attributes.hp.max": 3, "system.attributes.damage.rollFormula": "d6", "system.organization": "horde" });
		actor.system.attributes.damage = { value: horde.update["system.attributes.damage.value"], rollFormula: "d6" };
		actor.system.attributes.hp = { value: 3, max: 3 };
		const small = planChoice(actor, choiceOf(actor, "size"), "small");
		expect(small.update["system.attributes.damage.rollFormula"]).toBe("d4");
		const large = planChoice(actor, choiceOf(actor, "size"), "large");
		expect(large.update).toMatchObject({ "system.attributes.hp.max": 7, "system.attributes.damage.rollFormula": "d6+2" });
	});

	// "Pick or roll for the bhoka's instinct and the associated moves", and on a 6 roll again twice.
	it("gives a Bhoka its instinct with that instinct's moves, or two of each", () => {
		const actor = byName("Bhoka");
		expect(actor.items.map(i => i.name)).toEqual(["Slink through trees and shadows"]);
		const choice = choiceOf(actor, "instinct");
		const one = planChoice(actor, choice, ["hunger"]);
		expect(one.update["system.attributes.instinct.value"]).toBe("to sate its never-ending hunger");
		expect(one.moves.map(m => m.system.rollFormula)).toEqual(["d10+5", ""]);
		const two = planChoice(actor, choice, ["adored", "lazy"]);
		expect(two.update["system.attributes.instinct.value"]).toBe("to bask in the fear or adoration of others, and to be lazy, to force others into servitude");
		expect(two.moves).toHaveLength(4);
		expect(planChoice(actor, choice, ["adored", "lazy", "thief"])).toEqual({ error: "Pick no more than 2." });
		expect(optionForFace(choice, 6)).toBeNull();
	});

	// "Pick 2 additional tags, an instinct, 2 additional moves, and its cost" (Book II p.527). The
	// actor shipped with "eager" fixed and three of the four moves; it ships bare now.
	it("builds a Tulpa from its tick boxes", () => {
		const actor = byName("Tulpa");
		expect(actor.system.tags).toBe("spirit, construct, tiny, naive");
		expect(actor.items).toHaveLength(1);
		expect(monsterChoiceList(actor._id).map(c => c.key)).toEqual(["tags", "instinct", "moves", "cost"]);
		expect(planChoice(actor, choiceOf(actor, "tags"), ["sly", "willful"]).update["system.tags"]).toBe("spirit, construct, tiny, naive, sly, willful");
		expect(planChoice(actor, choiceOf(actor, "moves"), ["spy", "light"]).moves.map(m => m.name)).toEqual(["Produce light (area, reach)", "Spy on someone or something"]);
		expect(planChoice(actor, choiceOf(actor, "cost"), "cost2").update["system.qualities"]).toMatch(/<p>Cost: new experiences\.<\/p>$/);
	});

	it("does not add a move the sheet already has", () => {
		const actor = byName("Tulpa");
		actor.items.push({ name: "Deliver a message" });
		expect(planChoice(actor, choiceOf(actor, "moves"), ["message", "spy"]).moves.map(m => m.name)).toEqual(["Spy on someone or something"]);
	});

	it("takes a typed list of tags apart", () => {
		const chimera = byName("Unliving Chimera");
		expect(planChoice(chimera, choiceOf(chimera, "beasts"), "wolf, crow").update["system.tags"]).toBe("undead, construct, terrifying, clumsy, wolf, crow");
		const ulliam = byName("Ulliam Unlucky");
		expect(planChoice(ulliam, choiceOf(ulliam, "weapon"), "hand, forceful").update["system.attributes.damage.value"])
			.toBe("whatever's at hand d8 w/disadvantage (hand, forceful)");
	});
});

describe("a line asked once", () => {
	it("is gone once answered, or once dismissed", () => {
		const actor = byName("Adventurer");
		expect(pendingChoices(actor._id, actor).map(c => c.key)).toEqual(["armor", "tag"]);
		const set = answered(actor, { armor: { answer: "armor2", paths: ["system.attributes.armor.value"] } });
		expect(pendingChoices(actor._id, set).map(c => c.key)).toEqual(["tag"]);
		// "Leave as printed" stores an answer of nothing.
		const left = answered(actor, { armor: { answer: null, paths: [] }, tag: { answer: null, paths: [] } });
		expect(pendingChoices(actor._id, left)).toEqual([]);
	});

	// "How big is it now?": a vortex's size follows its HP all through a fight (Book II p.408).
	it("stays, open on its last answer, where the book has it settled again", () => {
		const actor = byName("Fire Vortex");
		const plan = planChoice(actor, choiceOf(actor, "size"), "large");
		const sized = answered(actor, { size: plan.stored });
		const [row] = choiceRows(actor._id, sized);
		expect(row).toMatchObject({ key: "size", answered: true });
		expect(row.options.filter(o => o.chosen).map(o => o.id)).toEqual(["large"]);

		sized.system.attributes.hp = { value: 10, max: 23 };
		sized.system.attributes.damage = { value: plan.update["system.attributes.damage.value"], rollFormula: "d10+3" };
		const smaller = planChoice(sized, choiceOf(actor, "size"), "small").update;
		expect(smaller).toMatchObject({ "system.attributes.hp.value": 10, "system.attributes.hp.max": 11, "system.attributes.armor.value": 2, "system.attributes.damage.rollFormula": "d8" });
	});

	it("goes when that line is dismissed too, and the fields it set stay the GM's", () => {
		const actor = byName("Fire Vortex");
		const choice = choiceOf(actor, "size");
		const sized = answered(actor, { size: planChoice(actor, choice, "large").stored });
		const stopped = answered(actor, { size: dismissedAnswer(sized, choice) });
		expect(pendingChoices(actor._id, stopped)).toEqual([]);
		expect(decidedPaths(stopped)).toEqual(decidedPaths(sized));
		// Dismissed before it was ever answered: as printed.
		expect(dismissedAnswer(actor, choice)).toEqual({ answer: null, paths: [] });
		expect(pendingChoices(actor._id, answered(actor, { size: { answer: null, paths: [] } }))).toEqual([]);
	});

	it("asks nothing of a stat block with no open decisions", () => {
		expect(pendingChoices("F0SuxRtw6dqB6Nvh", byName("Crinwin"))).toEqual([]);
	});
});

describe("the per-version refresh and a decided field", () => {
	// The refresh resets a field still holding a value the pack once shipped. Armor 2 on the Adventurer
	// IS such a value: it was the pack's own guess before the choice existed.
	const entry = byName("Adventurer");
	const former = { paths: { "system.attributes.armor.value": [statHash(2)], "system.attributes.armor.source": [statHash("skill, armor, and/or shield (1–3)")] } };
	const world = () => {
		const held = byName("Adventurer");
		held.system.attributes.armor = { value: 2, source: "skill, armor, and/or shield (1–3)" };
		return held;
	};

	it("brings an untouched copy down to the low end the pack now ships", () => {
		expect(monsterRefresh(world(), entry, former).actor).toEqual({ "system.attributes.armor.value": 1 });
	});

	it("leaves Armor alone where the GM chose it, even at a value the pack once shipped", () => {
		const held = answered(world(), { armor: { answer: "armor2", paths: ["system.attributes.armor.value", "system.attributes.armor.source"] } });
		expect([...decidedPaths(held)]).toEqual(["system.attributes.armor.value", "system.attributes.armor.source"]);
		expect(monsterRefresh(held, entry, former)).toBeNull();
	});
});

describe("the strip on the sheet", () => {
	const HBS = readRepo("templates/actor/monster.hbs");
	const SHEET = readRepo("module/actors/monster/StonetopMonsterSheet.js");

	it("sits between the header and the tabs, and only where there is something to ask", () => {
		const strip = HBS.indexOf('class="stonetop-monster-choices"');
		expect(strip).toBeGreaterThan(HBS.indexOf("</header>"));
		expect(HBS.slice(0, strip)).toMatch(/\{\{#if stonetop\.choices\.length\}\}\s*<section $/);
	});

	it("draws the three kinds with the handles the sheet reads, in a field-and-buttons row", () => {
		for (const handle of ["stonetop-monster-choice-pick", "stonetop-monster-choice-tick", "stonetop-monster-choice-text", "data-choice-act"]) {
			expect(HBS, handle).toContain(handle);
			expect(SHEET, handle).toContain(handle);
		}
		expect([...HBS.matchAll(/data-choice-act="(\w+)"/g)].map(m => m[1])).toEqual(["roll", "set", "leave"]);
		expect(HBS).toContain('class="stonetop-monster-choice-row stonetop-field-btns"');
		expect(HBS).toContain('class="stonetop-check stonetop-monster-choice-tick"');
	});

	// A compendium preview cannot write an answer, so it is shown none to give.
	it("asks only where the sheet can write the answer", () => {
		expect(SHEET).toMatch(/st\.choices = this\.isEditable \? /);
	});
});

describe("the strip's buttons", () => {
	let faces, cards, savedGlobals;
	beforeEach(() => {
		savedGlobals = { Roll: globalThis.Roll, ChatMessage: globalThis.ChatMessage, HTMLElement: globalThis.HTMLElement };
		cards = 0;
		globalThis.HTMLElement ??= class {};
		globalThis.ChatMessage = { ...globalThis.ChatMessage, getSpeaker: () => ({}) };
		globalThis.Roll = class {
			constructor(formula) { this.formula = formula; }
			async evaluate() { this.total = faces.shift(); return this; }
			async toMessage() { cards += 1; }
		};
	});
	afterEach(() => { Object.assign(globalThis, savedGlobals); });

	const sheetFor = (name, { update = async () => {} } = {}) => {
		const doc = byName(name);
		const actor = {
			...doc, pack: "stonetop-pwd.stonetop-bestiary", id: doc._id, toObject: () => structuredClone(doc),
			update: vi.fn(update), createEmbeddedDocuments: vi.fn(async (_type, data) => data),
		};
		const Sheet = createStonetopMonsterSheetClass(class {
			get actor() { return actor; }
			get isEditable() { return true; }
			activateListeners() {}
		});
		return { actor, sheet: new Sheet() };
	};

	/** A line of the strip: a list holding `pick`, or tick boxes. */
	const rowFor = (key, { pick = null, ticks = [] } = {}) => {
		const select = pick === null ? null : { value: pick };
		return {
			dataset: { choice: key }, select, ticks,
			querySelector: sel => (sel === ".stonetop-monster-choice-pick" ? select : null),
			querySelectorAll: sel => (sel.endsWith(":checked") ? ticks.filter(t => t.checked) : ticks),
		};
	};

	// Written inside `choice.again?.includes(…)`, the roll never happened on a choice with no `again`.
	it.each([["Shade", "instinct", 4, "bemoan"], ["Base Archon", "purpose", 8, "protect"], ["Bhoka", "trait", 5, "wings"]])(
		"rolls %s's %s, and sets the list to what came up", async (name, key, face, landed) => {
			faces = [face];
			const { actor, sheet } = sheetFor(name);
			const row = rowFor(key, { pick: "first" });
			await sheet._rollChoice(row);
			expect(cards).toBe(1);
			expect(row.select.value).toBe(landed);
			expect(actor.update).not.toHaveBeenCalled();
		});

	it("rolls twice more on the Bhoka's 6, keeping two different vices", async () => {
		faces = [6, 2, 2, 6, 5];
		const { sheet } = sheetFor("Bhoka");
		const row = rowFor("instinct", { ticks: ["adored", "thief", "hunger", "vengeful", "lazy"].map(value => ({ value, checked: false })) });
		await sheet._rollChoice(row);
		expect(cards).toBe(5);
		expect(row.ticks.filter(t => t.checked).map(t => t.value)).toEqual(["thief", "lazy"]);
	});

	// Setting one line redraws the sheet, and every other line came back blank.
	it("draws an unset pick, tick or roll back after a redraw, and forgets it once set", async () => {
		faces = [1];
		const { actor, sheet } = sheetFor("Tulpa");
		sheet._draftChoice(rowFor("instinct", { pick: "learn" }));
		sheet._draftChoice(rowFor("moves", { ticks: [{ value: "light", checked: true }, { value: "spy", checked: true }, { value: "carry", checked: false }] }));
		const chosen = () => Object.fromEntries(choiceRows(actor._id, actor, sheet._choiceDrafts)
			.map(row => [row.key, row.options.filter(o => o.chosen).map(o => o.id)]));
		expect(chosen()).toEqual({ tags: [], instinct: ["learn"], moves: ["light", "spy"], cost: [] });
		await sheet._answerChoice(rowFor("instinct", { pick: "learn" }));
		expect(chosen()).toEqual({ tags: [], instinct: [], moves: ["light", "spy"], cost: [] });

		const shade = sheetFor("Shade");
		await shade.sheet._rollChoice(rowFor("instinct", { pick: "longings" }));
		expect(shade.sheet._choiceDrafts).toEqual({ instinct: "refuse" });
	});

	// Only `system.size` was written, so a Hollow Fae made huge still dropped as one square.
	it("gives the next token dropped the footprint of the size picked", async () => {
		const fae = sheetFor("Hollow Fae");
		await fae.sheet._answerChoice(rowFor("size", { pick: "huge" }));
		expect(fae.actor.update.mock.lastCall[0]).toMatchObject({ "system.size": "huge", "prototypeToken.width": 3, "prototypeToken.height": 3, "prototypeToken.depth": 3 });

		const armor = sheetFor("Bandit");
		await armor.sheet._answerChoice(rowFor("armor", { pick: "armor1" }));
		expect(Object.keys(armor.actor.update.mock.lastCall[0]).filter(k => k.startsWith("prototypeToken"))).toEqual([]);
	});

	it("resizes the placed token whose sheet it is, and never the prototype", async () => {
		const { actor, sheet } = sheetFor("Bhoka");
		actor.isToken = true;
		actor.token = { width: 2, height: 2, update: vi.fn(async () => {}) };
		await sheet._answerChoice(rowFor("trait", { pick: "huge" }));
		expect(actor.token.update).toHaveBeenCalledExactlyOnceWith({ width: 3, height: 3, depth: 3 });
		expect(Object.keys(actor.update.mock.lastCall[0]).filter(k => k.startsWith("prototypeToken"))).toEqual([]);
	});

	it("leaves a footprint somebody set by hand, and shrinks one that is the old size's own", () => {
		expect(tokenFootprint({ width: 1, height: 1 }, "large", "huge")).toBeNull();
		expect(tokenFootprint({ width: 2, height: 3 }, "large", "huge")).toBeNull();
		expect(tokenFootprint({ width: 1, height: 1 }, "", "tiny")).toBeNull();
		expect(tokenFootprint({ width: 3, height: 3 }, "huge", "")).toEqual({ width: 1, height: 1, depth: 1 });
	});

	// The answer takes the line off the strip, so stored first it left a monster with no moves and no way
	// to ask for them again.
	it("keeps the line and its draft when the moves cannot be added, and adds them on the next try", async () => {
		const { actor, sheet } = sheetFor("Tulpa");
		const row = () => rowFor("moves", { ticks: [{ value: "light", checked: true }, { value: "spy", checked: true }] });
		sheet._draftChoice(row());
		actor.createEmbeddedDocuments.mockRejectedValueOnce(new Error("connection lost"));
		await expect(sheet._answerChoice(row())).rejects.toThrow("connection lost");
		// Turned away by another module's hook, which creates nothing and throws nothing.
		actor.createEmbeddedDocuments.mockResolvedValueOnce([]);
		await sheet._answerChoice(row());
		expect(actor.update).not.toHaveBeenCalled();
		expect(sheet._choiceDrafts.moves).toEqual(["light", "spy"]);
		await sheet._answerChoice(row());
		expect(actor.createEmbeddedDocuments.mock.lastCall[1]).toHaveLength(2);
		expect(actor.update).toHaveBeenCalledTimes(1);
		expect(sheet._choiceDrafts).not.toHaveProperty("moves");
	});

	it("draws typed words back", () => {
		const actor = byName("Adventurer");
		expect(choiceRows(actor._id, actor, { tag: "lucky" }).find(row => row.key === "tag").value).toBe("lucky");
		expect(choiceRows(actor._id, actor).find(row => row.key === "tag").value).toBe("");
	});

	// A double-click added the same moves twice: the second read the monster before the first had written.
	it("answers one press at a time", async () => {
		let land;
		const { actor, sheet } = sheetFor("Tulpa", { update: () => new Promise(resolve => { land = resolve; }) });
		const clicks = [];
		const strip = { addEventListener: vi.fn() };
		sheet.activateListeners([{
			querySelector: sel => (sel === ".stonetop-monster-choices" ? strip : null), querySelectorAll: () => [],
			addEventListener: (type, fn) => { if (type === "click") clicks.push(fn); },
			classList: { add() {}, remove() {}, toggle() {} },
		}]);
		const row = rowFor("moves", { ticks: [{ value: "light", checked: true }, { value: "spy", checked: true }] });
		const button = { disabled: false, dataset: { choiceAct: "set" }, closest: sel => (sel === "[data-choice]" ? row : null) };
		const target = { closest: sel => (sel === "[data-choice-act]" ? button : null) };
		const press = () => Promise.all(clicks.map(fn => fn({ target, preventDefault() {}, stopPropagation() {} })));
		const first = press();
		await press();
		expect(button.disabled).toBe(true);
		land();
		await first;
		expect(actor.update).toHaveBeenCalledOnce();
		expect(actor.createEmbeddedDocuments).toHaveBeenCalledOnce();
		expect(button.disabled).toBe(false);
		// And the strip keeps what is put on a line as it is put there.
		expect(strip.addEventListener.mock.calls.map(c => c[0])).toEqual(["change", "input"]);
	});
});
