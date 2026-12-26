import { describe, it, expect } from "vitest";
import { readRepo } from "../fakes/css.js";
import { READY_HERO, SPARRING_PARTNER, readySelections } from "../../module/tutorial/practice-ground.js";
import { clearLeft } from "../../module/tutorial/tutorial-play.js";

// The practice character is built from the Heavy as the items compendium ships it, by the names
// READY_HERO spells out. A background, possession or weapon renamed in the pack would leave the
// lessons with a character who cannot Clash or Let Fly, and nothing would say so until a GM set the
// practice ground out. So READY_HERO is held against the pack's own source here.

const heavy = JSON.parse(readRepo("packs/src/stonetop-items/playbooks/the-heavy.json"));
const book = heavy.flags.stonetop;
const selections = readySelections(heavy, "A");

describe("the ready-made practice character", () => {
	it("is the playbook the pack ships under that slug", () => {
		expect(heavy.system.slug).toBe(READY_HERO.playbook);
	});

	it("takes a background that adds nobody to the steading and asks nothing", () => {
		const taken = book.backgrounds.find(each => each.slug === READY_HERO.background);
		expect(taken, READY_HERO.background).toBeTruthy();
		expect(taken.setup?.neighbors ?? []).toEqual([]);
		expect(taken.setup?.neighborChoices ?? []).toEqual([]);
		expect(selections.backgroundSlug).toBe(taken.slug);
	});

	it("owns possessions the playbook offers, to the number it allows", () => {
		const offered = book.specialPossessions.options.map(option => option.slug);
		for (const slug of READY_HERO.possessions) expect(offered, slug).toContain(slug);
		expect(READY_HERO.possessions).toHaveLength(book.specialPossessions.pickCount);
	});

	it("chooses and carries weapons its Weapons of War offers: one to Clash with, one to Let Fly", () => {
		const war = book.specialPossessions.options.find(option => option.slug === "weapons-of-war");
		const offered = war.choices.options.map(choice => choice.slug);
		const chosen = selections.possessionChoices["weapons-of-war"];
		expect(chosen).toHaveLength(war.choices.pickCount);
		expect(offered).toEqual(expect.arrayContaining(chosen));
		expect(READY_HERO.carried).toEqual(["weapons-of-war:sword", "weapons-of-war:crossbow"]);
		for (const key of READY_HERO.carried) expect(chosen, key).toContain(key.split(":")[1]);
	});

	it("answers every choice its possessions ask for", () => {
		const asking = book.specialPossessions.options.filter(option => READY_HERO.possessions.includes(option.slug) && option.choices?.options?.length);
		expect(Object.keys(selections.possessionChoices)).toEqual(asking.map(option => option.slug));
	});

	it("answers each either-or starting move with the first the book lists", () => {
		expect(Object.values(selections.moveChoices)).toEqual(book.moves.choices.map(group => group.options[0]));
	});

	it("has the six stats, summing as the book's spread does", () => {
		const made = selections.stats;
		expect(Object.keys(made).sort()).toEqual(["cha", "con", "dex", "int", "str", "wis"]);
		expect(Object.values(made).reduce((sum, value) => sum + value, 0)).toBe(3);
	});
});

describe("the Sparring Partner", () => {
	it("stands three of a d10's best blows and always gets a blow through 2 Armor", () => {
		expect(SPARRING_PARTNER.hp).toBeGreaterThan(3 * (10 - SPARRING_PARTNER.armor));
		const [, bonus = "0"] = /\+(\d+)$/.exec(SPARRING_PARTNER.damage) ?? [];
		expect(1 + Number(bonus)).toBeGreaterThan(2);
	});
});

describe("where a window Show me opened stands clear of the Tutorial", () => {
	const tutorial = { left: 120, right: 680 };

	it("is to its right, short of the sidebar, when there is room", () => {
		expect(clearLeft(tutorial, 600, 1300, 1600)).toBe(692);
	});

	it("is to its left when only that side has room", () => {
		expect(clearLeft({ left: 900, right: 1460 }, 700, 1500, 1600)).toBe(188);
	});

	it("is over the sidebar when neither side has room short of it", () => {
		expect(clearLeft(tutorial, 800, 1300, 1600)).toBe(692);
	});

	it("is nowhere when the screen is too narrow for both", () => {
		expect(clearLeft(tutorial, 1000, 1300, 1600)).toBeNull();
	});
});
