import { describe, it, expect } from "vitest";
import { readRepo } from "../fakes/css.js";
import { READY_HERO, SPARRING_PARTNER, readySelections } from "../../module/tutorial/practice-ground.js";
import { clearLeft, widestStrip } from "../../module/tutorial/tutorial-play.js";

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

// Where Show me brings a token: the map it centres the token in has to be map the reader can click.
describe("the strip of map a token is shown in", () => {
	const room = { left: 100, top: 0, width: 1140, height: 900 };
	const tutorial = { left: 120, right: 680 };
	const fight = { left: 936, right: 1236 };

	it("is between the Tutorial and the Fight window, whichever is named first", () => {
		expect(widestStrip(room, [tutorial, fight])).toEqual({ left: 680, top: 0, width: 256, height: 900, free: 256 });
		expect(widestStrip(room, [fight, tutorial])).toEqual({ left: 680, top: 0, width: 256, height: 900, free: 256 });
	});

	it("is the wider side of a window standing alone, and the whole of the map with none", () => {
		expect(widestStrip(room, [tutorial])).toMatchObject({ left: 680, width: 560 });
		expect(widestStrip(room, [{ left: 800, right: 1200 }])).toMatchObject({ left: 100, width: 700 });
		expect(widestStrip(room, [])).toEqual({ ...room, free: 1140 });
	});

	it("counts windows that overlap once, and one over the sidebar not at all", () => {
		expect(widestStrip(room, [{ left: 100, right: 800 }, { left: 200, right: 500 }])).toMatchObject({ left: 800, width: 440 });
		expect(widestStrip(room, [{ left: 1300, right: 1600 }])).toEqual({ ...room, free: 1140 });
	});

	// `free` is what Show me asks before it moves the Tutorial aside: the whole map's width here
	// would say there is room, when every pixel of it is under a window.
	it("is the whole of the map when windows cover all of it, with none of it free", () => {
		expect(widestStrip(room, [{ left: 0, right: 1600 }])).toEqual({ ...room, free: 0 });
		expect(widestStrip(room, [{ left: 10, right: 940 }, fight, { left: 1236, right: 1300 }])).toEqual({ ...room, free: 0 });
	});
});
