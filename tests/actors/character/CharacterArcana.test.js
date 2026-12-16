import { describe, it, expect, vi } from "vitest";
import { CharacterArcana } from "../../../module/actors/character/CharacterArcana.js";
import {
	ArcanaSnapshot, ArcanaSectionSnapshot,
	ArcanaUnlockTextItem, ArcanaUnlockOptionSnapshot,
	ArcanaBackOptionSnapshot,
	MinorArcanumSnapshot, MinorArcanumFrontSnapshot, MinorArcanumBackSnapshot,
	ArcanumUnlockSection,
} from "../../../module/model/CharacterSnapshot.js";
import {FakeArcanaRepository} from "../../fakes/FakeArcanaRepository.js";
import { flagFragmentOps } from "../../fakes/flag-fragments.js";
import { CONDENSED_MOVE_SLUG } from "../../../module/data/arcana-moves.js";

// -- Helpers ------------------------------------------------------------------

function makeFlags(store = {}) {
	return {
		_store: store,
		...flagFragmentOps(store),
		getFlag: (key) => store[key] ?? null,
		// Model Foundry's setFlag (mergeObject): plain objects deep-merge, so keys missing from
		// the written value SURVIVE; arrays and primitives replace wholesale. This faithfully
		// reproduces why dropping keys from a flag object needs an unsetFlag first.
		setFlag: vi.fn(async (key, val) => {
			const cur = store[key];
			const mergeable = v => v && typeof v === "object" && !Array.isArray(v);
			store[key] = mergeable(cur) && mergeable(val) ? { ...cur, ...val } : val;
		}),
		unsetFlag: vi.fn(async (key) => { delete store[key]; }),
		// Model StonetopFlags.batch: `sets` replace a flag wholesale (via actor.update, which
		// treats arrays/primitives atomically); `deletes` remove sub-keys (the "-=key" syntax).
		batch: vi.fn(async ({ sets = {}, deletes = {} } = {}) => {
			for (const [key, value] of Object.entries(sets)) store[key] = value;
			for (const [key, subKeys] of Object.entries(deletes)) {
				if (store[key] && typeof store[key] === "object") {
					for (const sub of subKeys) delete store[key][sub];
				}
			}
		}),
	};
}


// -- Fixture ------------------------------------------------------------------

const FFYRNIG_SPHERE = {
	slug: "huge-wooden-sphere",
	front: {
		title: "A Huge Wooden Sphere",
		item: { name: "A Huge Wooden Sphere", weight: null, note: "immobile", inventoryColumn: null },
		description: "<p>Half-buried and largely overgrown.</p>",
		unlock: {
			description: "The pictograms depict some sort of recipe, which you can learn but you must…",
			requirements: [
				{ type: "text",   content: "Some context text." },
				{ type: "option", slug: "dig-sphere",   description: "… first dig up and clean the sphere." },
				{ type: "option", slug: "study-glyphs", description: "… spend weeks studying the glyphs." },
				{ type: "text",   content: "And then…" },
				{ type: "option", slug: "risk-recipe",  description: "… risk getting the recipe wrong.", max: 3 },
			],
		},
	},
	back: {
		title: "Ffyrnig Tonic",
		item: { name: "Ffyrnig Tonic", weight: 1, note: "magical", inventoryColumn: "regular" },
		description: "<p>When you pickle fresh ffyrnig root…</p>",
		resource: { max: 3, maxStat: null, title: "Ffyrnig Tonic", labels: [] },
		move: {
			name: "When you take a draught of ffyrnig tonic",
			rollType: null,
			description: "<p>pick 1: regain HP or clear a debility.</p>",
		},
		options: [],
	},
};

const ARCANUM_WITH_BACK_OPTS = {
	slug: "test-arcanum",
	front: {
		title: "Test Arcanum (front)",
		item: null,
		description: "<p>Test.</p>",
		unlock: { description: "Unlock by…", requirements: [] },
	},
	back: {
		title: "Test Arcanum (back)",
		item: null,
		description: "<p>Test.</p>",
		resource: null,
		move: null,
		options: [
			{ slug: "opt-a", description: "<p>Option A.</p>", max: 1 },
			{ slug: "opt-b", description: "<p>Option B.</p>", max: 2 },
		],
	},
};

// A card whose back prints mysteries, in the shipped house style: a SHOUTED name behind a
// learned □, then the move's text, then a Consequences list whose □ carry on the same run.
const ARCANUM_WITH_MOVES = {
	slug: "mystery-card",
	front: {
		title: "Mystery Card",
		item: null,
		description: "<p>A card with mysteries.</p>",
		unlock: { description: "Unlock by…", requirements: [] },
	},
	back: {
		title: "Mysteries of the Card",
		item: null,
		description: "<h3>Moves</h3>"
			+ "<p><strong>□ FIRST LIGHT</strong><br>When you <em>strike the flint</em>, roll +CON: "
			+ "<strong>on a 10+</strong>, choose 2 from the list below.</p>"
			+ "<ul><li>It burns bright</li><li>It burns long</li></ul>"
			+ "<p><strong>□ EMBER</strong><br>The coals stay warm until morning.</p>"
			+ "<h3>Consequences</h3><ul><li>□ You smell of smoke.</li></ul>",
		resource: null,
		move: null,
		options: [],
	},
};

// -- Build helper -------------------------------------------------------------

function makeArcana(flagStore = {}, arcana = [FFYRNIG_SPHERE]) {
	return new CharacterArcana(makeFlags(flagStore), new FakeArcanaRepository(arcana));
}

// -- Tests --------------------------------------------------------------------

describe("CharacterArcana.buildSnapshot()", () => {
	describe("structure", () => {
		it("returns an ArcanaSnapshot", async () => {
			const snap = await makeArcana().buildSnapshot();
			expect(snap).toBeInstanceOf(ArcanaSnapshot);
		});

		it("minor and major are ArcanaSectionSnapshot instances", async () => {
			const snap = await makeArcana().buildSnapshot();
			expect(snap.minor).toBeInstanceOf(ArcanaSectionSnapshot);
			expect(snap.major).toBeInstanceOf(ArcanaSectionSnapshot);
		});

		it("minor.title is always 'Minor Arcana'", async () => {
			const snap = await makeArcana().buildSnapshot();
			expect(snap.minor.title).toBe("Minor Arcana");
		});

		it("major.title is always 'Major Arcana'", async () => {
			const snap = await makeArcana().buildSnapshot();
			expect(snap.major.title).toBe("Major Arcana");
		});

		it("minor.items is [] when no owned slugs", async () => {
			const snap = await makeArcana().buildSnapshot();
			expect(snap.minor.items).toEqual([]);
		});

		it("major.items is always []", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.major.items).toEqual([]);
		});
	});

	describe("owned arcana", () => {
		it("owned slug present in repo appears in minor.items", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items).toHaveLength(1);
		});

		// A homebrew card the GM deleted: the held slug and its marks stay on the character, so the
		// tab draws a stub with Remove rather than nothing at all (which left them uncleared).
		it("owned slug missing from repo becomes a missing-card stub, listed with the minors", async () => {
			const arcana = new CharacterArcana(
				makeFlags({ owned: ["huge-wooden-sphere", "glass-eye-of-the-deep"], identified: ["glass-eye-of-the-deep"] }),
				new FakeArcanaRepository([FFYRNIG_SPHERE]),
			);
			const snap = await arcana.buildSnapshot();
			expect(snap.minor.items.map(i => i.slug)).toEqual(["huge-wooden-sphere", "glass-eye-of-the-deep"]);
			const stub = snap.minor.items[1];
			expect(stub).toBeInstanceOf(MinorArcanumSnapshot);
			expect(stub).toMatchObject({ missing: true, owned: true, identified: false, lead: false, back: null });
			expect(stub.front.title).toBe("Glass Eye of the Deep");
			expect(snap.minor.hasOwned).toBe(true);
			expect(snap.minor.items[0].missing).toBe(false);
		});

		it("every item in minor.items has owned: true", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0].owned).toBe(true);
		});

		it("returns a MinorArcanumSnapshot", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0]).toBeInstanceOf(MinorArcanumSnapshot);
		});

		it("has correct slug", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0].slug).toBe("huge-wooden-sphere");
		});
	});

	describe("lead state", () => {
		it("lead is false for an owned card not in the leads flag", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0].lead).toBe(false);
		});

		it("lead is true for an owned slug in the leads flag", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"], leads: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0].lead).toBe(true);
		});

		it("identified wins: a slug that is both a lead and identified is not a lead", async () => {
			const snap = await makeArcana({
				owned: ["huge-wooden-sphere"], leads: ["huge-wooden-sphere"], identified: ["huge-wooden-sphere"],
			}).buildSnapshot();
			expect(snap.minor.items[0].lead).toBe(false);
			expect(snap.minor.items[0].identified).toBe(true);
		});
	});

	describe("unlocked state", () => {
		// A14 (arcana audit 2026-11-04): a card with no step towards unlocking stays locked.
		it("unlocked is false when the card has no unlock step at all", async () => {
			const arcanum = { ...FFYRNIG_SPHERE, front: { ...FFYRNIG_SPHERE.front, unlock: { description: "Unlock by…", requirements: [] } } };
			const arcana = new CharacterArcana(makeFlags({ owned: ["huge-wooden-sphere"] }), new FakeArcanaRepository([arcanum]));
			const item = (await arcana.buildSnapshot()).minor.items[0];
			expect(item.unlocked).toBe(false);
		});

		it("unlocked is false when option requirements are not met", async () => {
			const snap = await makeArcana({ owned: ["huge-wooden-sphere"] }).buildSnapshot();
			expect(snap.minor.items[0].unlocked).toBe(false);
		});

		it("unlocked is false when only some requirements are met", async () => {
			const snap = await makeArcana({
				owned:  ["huge-wooden-sphere"],
				unlock: { "huge-wooden-sphere:dig-sphere": 1, "huge-wooden-sphere:study-glyphs": 1 },
			}).buildSnapshot();
			expect(snap.minor.items[0].unlocked).toBe(false);
		});

		it("unlocked is true when all option requirements are fully met", async () => {
			const snap = await makeArcana({
				owned:  ["huge-wooden-sphere"],
				unlock: {
					"huge-wooden-sphere:dig-sphere":   1,
					"huge-wooden-sphere:study-glyphs": 1,
					"huge-wooden-sphere:risk-recipe":  3,
				},
			}).buildSnapshot();
			expect(snap.minor.items[0].unlocked).toBe(true);
		});

		it("unlocked is false when circle marks are not all checked", async () => {
			const circleArcanum = {
				slug: "azure-hand",
				front: {
					title: "Azure Hand", item: null,
					description: "<p>Test.</p>",
					unlock: { description: "○○○○ Fill to unlock.", requirements: [] },
				},
				back: { title: "Mysteries", item: null, description: "<p>Back.</p>", resource: null, move: null, options: [] },
			};
			const arcana = new CharacterArcana(
				makeFlags({ owned: ["azure-hand"], boxes: { "azure-hand:unlock:0": true, "azure-hand:unlock:1": true } }),
				new FakeArcanaRepository([circleArcanum]),
			);
			expect((await arcana.buildSnapshot()).major.items[0].unlocked).toBe(false);
		});

		it("unlocked is true when all circle marks are checked", async () => {
			const circleArcanum = {
				slug: "azure-hand",
				front: {
					title: "Azure Hand", item: null,
					description: "<p>Test.</p>",
					unlock: { description: "○○○○ Fill to unlock.", requirements: [] },
				},
				back: { title: "Mysteries", item: null, description: "<p>Back.</p>", resource: null, move: null, options: [] },
			};
			const arcana = new CharacterArcana(
				makeFlags({ owned: ["azure-hand"], boxes: { "azure-hand:unlock:0": true, "azure-hand:unlock:1": true, "azure-hand:unlock:2": true, "azure-hand:unlock:3": true } }),
				new FakeArcanaRepository([circleArcanum]),
			);
			expect((await arcana.buildSnapshot()).major.items[0].unlocked).toBe(true);
		});

		// The Mindgem and the Twisted Spear print their unlock steps as □ tasks in the FRONT text,
		// with no option requirements or ○ — they used to read as unlocked from the start, which
		// showed the owner the back and hid the GM's reveal toggle.
		function taskArcanum(slug, taskCount, lead = "When you've completed the tasks, see reverse.") {
			return {
				slug,
				front: {
					title: slug, item: null,
					description: `<p>Tasks:</p><ul>${"<li>□ A task.</li>".repeat(taskCount)}</ul>`,
					unlock: { description: lead, requirements: [] },
				},
				back: { title: "Mysteries", item: null, description: "<p>Back.</p>", resource: null, move: null, options: [] },
			};
		}
		const frontBoxes = (slug, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${slug}:front:${i}`, true]));
		async function taskUnlocked(slug, taskCount, marked, lead) {
			const arcana = new CharacterArcana(
				makeFlags({ owned: [slug], boxes: frontBoxes(slug, marked) }),
				new FakeArcanaRepository([taskArcanum(slug, taskCount, lead)]),
			);
			const snap = await arcana.buildSnapshot();
			return [...snap.major.items, ...snap.minor.items][0].unlocked;
		}

		it("a front-task card (the Mindgem) stays locked until every task is marked", async () => {
			expect(await taskUnlocked("mindgem", 4, 0)).toBe(false);
			expect(await taskUnlocked("mindgem", 4, 3)).toBe(false);
			expect(await taskUnlocked("mindgem", 4, 4)).toBe(true);
		});

		it("the Twisted Spear unlocks at 3 of its 5 tasks, as its lead prints", async () => {
			const lead = "When you have marked 3 tasks, you unlock the mysteries of the Twisted Spear.";
			expect(await taskUnlocked("twisted-spear", 5, 2, lead)).toBe(false);
			expect(await taskUnlocked("twisted-spear", 5, 3, lead)).toBe(true);
			// The count is the lead's, not the slug's: a homebrew card saying so reads the same.
			expect(await taskUnlocked("homebrew-spear", 4, 2, "When you have marked two tasks, see reverse.")).toBe(true);
		});

		it("a □ on a card whose lead names no tasks is not its lock (a homebrew one-shot box)", async () => {
			// Not a lock, so the card has no step at all, and a card with no step stays locked (A14).
			expect(await taskUnlocked("homebrew-charm", 1, 0, "When you learn its true name, see reverse.")).toBe(false);
			const arcana = new CharacterArcana(makeFlags({ owned: ["homebrew-charm"] }),
				new FakeArcanaRepository([taskArcanum("homebrew-charm", 1, "When you learn its true name, see reverse.")]));
			expect((await arcana.masteryGrant("homebrew-charm")).boxes).toEqual([]);
		});

		it("mastering a front-task card marks its tasks", async () => {
			const arcana = new CharacterArcana(makeFlags({ owned: ["mindgem"] }), new FakeArcanaRepository([taskArcanum("mindgem", 4)]));
			await arcana.masterArcanum("mindgem");
			expect((await arcana.buildSnapshot()).major.items[0].unlocked).toBe(true);
		});
	});

	describe("front snapshot", () => {
		async function getItem(flagStore = {}) {
			return (await makeArcana({ owned: ["huge-wooden-sphere"], ...flagStore }).buildSnapshot()).minor.items[0];
		}

		it("front is a MinorArcanumFrontSnapshot", async () => {
			expect((await getItem()).front).toBeInstanceOf(MinorArcanumFrontSnapshot);
		});

		it("front has correct title, item, description", async () => {
			const { front } = await getItem();
			expect(front.title).toBe("A Huge Wooden Sphere");
			expect(front.item?.weight).toBeNull();
			expect(front.item?.note).toBe("immobile");
			expect(front.description).toContain("Half-buried");
		});

		it("front.unlock is an ArcanumUnlockSection", async () => {
			expect((await getItem()).front.unlock).toBeInstanceOf(ArcanumUnlockSection);
		});

		it("front.unlock.description is set", async () => {
			const { front } = await getItem();
			expect(front.unlock.description).toBe("The pictograms depict some sort of recipe, which you can learn but you must…");
		});

		it("front.unlock.requirements has text and option nodes in order", async () => {
			const { requirements } = (await getItem()).front.unlock;
			expect(requirements).toHaveLength(5);
			expect(requirements[0]).toBeInstanceOf(ArcanaUnlockTextItem);
			expect(requirements[1]).toBeInstanceOf(ArcanaUnlockOptionSnapshot);
			expect(requirements[2]).toBeInstanceOf(ArcanaUnlockOptionSnapshot);
			expect(requirements[3]).toBeInstanceOf(ArcanaUnlockTextItem);
			expect(requirements[4]).toBeInstanceOf(ArcanaUnlockOptionSnapshot);
		});

		it("unlock option has slug and description", async () => {
			const opt = (await getItem()).front.unlock.requirements[1];
			expect(opt.slug).toBe("dig-sphere");
			expect(opt.description).toBe("… first dig up and clean the sphere.");
		});

		// The template draws `max` boxes and checks the first `count`; nothing read a `selected`, so
		// the snapshot no longer carries one.
		it("unlock option defaults to count 0, and carries no selected", async () => {
			const opt = (await getItem()).front.unlock.requirements[1];
			expect(opt.count).toBe(0);
			expect(opt).not.toHaveProperty("selected");
		});

		it("unlock option max defaults to 1", async () => {
			expect((await getItem()).front.unlock.requirements[1].max).toBe(1);
		});

		it("unlock option with explicit max reflects JSON value", async () => {
			expect((await getItem()).front.unlock.requirements[4].max).toBe(3);
		});

		it("unlock option count reflects saved flags", async () => {
			const opt = (await getItem({ unlock: { "huge-wooden-sphere:dig-sphere": 1 } })).front.unlock.requirements[1];
			expect(opt.count).toBe(1);
		});
	});

	describe("back snapshot", () => {
		async function getItem(flagStore = {}) {
			return (await makeArcana({ owned: ["huge-wooden-sphere"], ...flagStore }).buildSnapshot()).minor.items[0];
		}

		it("back is a MinorArcanumBackSnapshot", async () => {
			expect((await getItem()).back).toBeInstanceOf(MinorArcanumBackSnapshot);
		});

		it("back has correct title, item, description", async () => {
			const { back } = await getItem();
			expect(back.title).toBe("Ffyrnig Tonic");
			expect(back.item?.weight).toBe(1);
			expect(back.item?.note).toBe("magical");
			expect(back.description).toContain("pickle fresh ffyrnig root");
		});

		it("back.resource is populated and defaults current to 0", async () => {
			expect((await getItem()).back.resource).toMatchObject({ current: 0, max: 3, title: "Ffyrnig Tonic" });
		});

		it("back.resource.current reflects inventoryResources param", async () => {
			const item = await (async () => {
				const arcana = makeArcana({ owned: ["huge-wooden-sphere"] });
				return (await arcana.buildSnapshot({}, {}, { "huge-wooden-sphere": 2 })).minor.items[0];
			})();
			expect(item.back.resource.current).toBe(2);
		});

		it("back.resource is null when absent in JSON", async () => {
			const noResource = { ...FFYRNIG_SPHERE, back: { ...FFYRNIG_SPHERE.back, resource: undefined } };
			const arcana = new CharacterArcana(
				makeFlags({ owned: ["huge-wooden-sphere"] }),
				new FakeArcanaRepository([noResource]),
			);
			expect((await arcana.buildSnapshot()).minor.items[0].back.resource).toBeNull();
		});

		// Regression: a card carrying BOTH a back-power resource and a back-ITEM resource must
		// not share one stored value. The power track keys by bare slug; the item track keys
		// `${slug}:item`. Without the split, ticking one moved the other.
		describe("back power + back item resource don't collide", () => {
			const BOTH_RESOURCES = {
				...FFYRNIG_SPHERE,
				slug: "both-tracks",
				back: {
					...FFYRNIG_SPHERE.back,
					resource: { max: 3, maxStat: null, title: "Power", labels: [] },
					item: { name: "Vessel", weight: 1, note: null, inventoryColumn: "regular",
						resource: { max: 4, maxStat: null, title: "Ammo", labels: [] } },
				},
			};
			const buildBoth = (inventoryResources) =>
				new CharacterArcana(makeFlags({ owned: ["both-tracks"] }), new FakeArcanaRepository([BOTH_RESOURCES]))
					.buildSnapshot({}, {}, inventoryResources);

			it("reads the two tracks from independent keys", async () => {
				const item = (await buildBoth({ "both-tracks": 2, "both-tracks:item": 4 })).minor.items[0];
				expect(item.back.resource.current).toBe(2);       // power → bare slug
				expect(item.back.item.resource.current).toBe(4);  // item  → :item key
			});

			// MNB-2 / HB-12: one key rule (arcanumItemResourceKey). On a card with both tracks the bare
			// slug is the power track's, so the item track never shows that count.
			it("item track never reads the power track's bare-slug count", async () => {
				const item = (await buildBoth({ "both-tracks": 5 })).minor.items[0];
				expect(item.back.item.resource.current).toBe(0);
				expect(item.back.item.resource.key).toBe("both-tracks:item");
				expect(item.back.resource.key).toBe("both-tracks");
			});
		});

		it("back.move is populated with correct name and rollType", async () => {
			expect((await getItem()).back.move).toMatchObject({
				name: "When you take a draught of ffyrnig tonic",
				rollType: null,
			});
		});

		it("back.move is null when absent in JSON", async () => {
			const noMove = { ...FFYRNIG_SPHERE, back: { ...FFYRNIG_SPHERE.back, move: undefined } };
			const arcana = new CharacterArcana(
				makeFlags({ owned: ["huge-wooden-sphere"] }),
				new FakeArcanaRepository([noMove]),
			);
			expect((await arcana.buildSnapshot()).minor.items[0].back.move).toBeNull();
		});

		// A move that retells the back printed the card's text twice (condensedMoveRetold): its
		// handle moves onto the back's own trigger and `inText` tells the tab to print no copy.
		it("a back.move the back retells is in the text, its handle on the back's own trigger", async () => {
			const RETOLD = {
				...FFYRNIG_SPHERE,
				back: {
					...FFYRNIG_SPHERE.back,
					description: "<p>When you <strong><em>take a draught of ffyrnig tonic</em></strong>, you grow strong for an hour.</p>",
					move: { name: "When you take a draught of ffyrnig tonic", rollType: null, description: "<p>You grow strong for an hour.</p>" },
				},
			};
			const arcana = new CharacterArcana(makeFlags({ owned: ["huge-wooden-sphere"] }), new FakeArcanaRepository([RETOLD]));
			const { back } = (await arcana.buildSnapshot()).minor.items[0];
			expect(back.move.inText).toBe(true);
			expect(back.move.slug).toBe(CONDENSED_MOVE_SLUG);
			expect(back.description).toContain(`data-move-slug="${CONDENSED_MOVE_SLUG}" role="button" tabindex="0">take a draught of ffyrnig tonic</span>`);
		});

		it("a back.move with a move of its own stays printed", async () => {
			expect((await getItem()).back.move.inText).toBe(false);
		});

		it("back.options is [] when none defined", async () => {
			expect((await getItem()).back.options).toEqual([]);
		});
	});

	// The back's "Consequences" section is surfaced onto the front for cards whose front text
	// points at it ("mark a consequence (see reverse)") — Hec'tumel Codex, Redwood Effigy — so a
	// player can read/mark it without unlocking the reverse.
	describe("surfaced front consequences", () => {
		// Front references consequences; the back has a "Moves" section (with its own □) BEFORE
		// the "Consequences" section, plus a nested consequence, so we can verify the slice both
		// starts at the heading and keeps the back's own checkbox indices.
		const CONSEQUENCE_CARD = {
			slug: "consequence-card",
			front: {
				title: "Consequence Card",
				item: null,
				description: "<p><strong>on a 6-</strong>, mark a consequence (see reverse) in addition to whatever the GM says.</p>",
				unlock: { description: "○○○ Gain the Big Move (see reverse).", requirements: [] },
			},
			back: {
				title: "Mysteries",
				item: null,
				description: "<h3>Moves</h3><p>□ THE BIG MOVE. Does a thing.</p><h3>Consequences</h3><ul><li>□ Your skin turns blue.</li><li>□ You grow a tail.<ul><li>□ The tail is prehensile.</li></ul></li></ul>",
				resource: null, move: null, options: [],
			},
		};

		const buildItem = (card, flagStore = {}) =>
			new CharacterArcana(makeFlags({ owned: [card.slug], ...flagStore }), new FakeArcanaRepository([card]))
				.buildSnapshot().then(s => s.minor.items[0]);

		it("consequences is the sliced Consequences section, not the preceding Moves section", async () => {
			const { consequences } = await buildItem(CONSEQUENCE_CARD);
			expect(consequences).toContain("<h3>Consequences</h3>");
			expect(consequences).toContain("Your skin turns blue");
			expect(consequences).toContain("The tail is prehensile");   // nested <li> kept
			expect(consequences).not.toContain("THE BIG MOVE");
			expect(consequences).not.toContain("<h3>Moves</h3>");
		});

		it("consequence boxes carry the back's own (context, index) so state is shared", async () => {
			const { consequences, back } = await buildItem(CONSEQUENCE_CARD);
			// The Moves □ is back index 0; the three consequence □ follow as 1, 2, 3.
			expect(back.description).toContain('data-context="back" data-index="0"');   // Moves box
			expect(consequences).toContain('data-context="back" data-index="1"');       // first consequence
			expect(consequences).toContain('data-context="back" data-index="3"');       // nested consequence
			expect(consequences).not.toContain('data-index="0"');                       // Moves box excluded
			expect((consequences.match(/type="checkbox"/g) ?? []).length).toBe(3);
		});

		it("checked consequence state reflects the shared back boxes flag", async () => {
			const { consequences } = await buildItem(CONSEQUENCE_CARD, { boxes: { "consequence-card:back:1": true } });
			expect(consequences).toContain('data-index="1" checked');
			expect(consequences).toContain('data-index="2">');   // untouched box stays unchecked
		});

		it("does not rewrite the front description in the snapshot (the '(see below)' swap is render-time)", async () => {
			const { front } = await buildItem(CONSEQUENCE_CARD);
			expect(front.description).toContain("(see reverse)");
		});

		it("consequences is null when the front does not reference consequences", async () => {
			const noRef = { ...CONSEQUENCE_CARD, slug: "no-ref", front: { ...CONSEQUENCE_CARD.front, description: "<p>Just flavor. On a 6-, mark 1:</p>" } };
			expect((await buildItem(noRef)).consequences).toBeNull();
		});

		it("consequences is null when the back Consequences section is a pointer stub (no list)", async () => {
			const stub = { ...CONSEQUENCE_CARD, slug: "stub", back: { ...CONSEQUENCE_CARD.back, description: "<h3>Moves</h3><p>stuff</p><h3>Consequences</h3>See above." } };
			expect((await buildItem(stub)).consequences).toBeNull();
		});

		it("consequences is null when the back has no Consequences section", async () => {
			const noSection = { ...CONSEQUENCE_CARD, slug: "no-section", back: { ...CONSEQUENCE_CARD.back, description: "<h3>Moves</h3><p>□ THE BIG MOVE.</p>" } };
			expect((await buildItem(noSection)).consequences).toBeNull();
		});
	});

	describe("back options", () => {
		function makeWithOpts(flagStore = {}) {
			return new CharacterArcana(
				makeFlags({ owned: ["test-arcanum"], ...flagStore }),
				new FakeArcanaRepository([ARCANUM_WITH_BACK_OPTS]),
			);
		}

		async function getItem(flagStore = {}) {
			return (await makeWithOpts(flagStore).buildSnapshot()).minor.items[0];
		}

		it("back.options are ArcanaBackOptionSnapshot instances", async () => {
			const { options } = (await getItem()).back;
			expect(options).toHaveLength(2);
			expect(options[0]).toBeInstanceOf(ArcanaBackOptionSnapshot);
		});

		// A back option is only a label now: the ledger names a ticked option by it, and nothing draws
		// back options as a track or writes a count for one, so no count, max or selected is carried.
		it("back option has its slug and description, and nothing else", async () => {
			const opt = (await getItem({ backOptions: { "test-arcanum:opt-a": 1 } })).back.options[0];
			expect({ ...opt }).toEqual({ slug: "opt-a", description: "<p>Option A.</p>" });
		});
	});

	describe("mutation methods", () => {
		it("addArcanum adds slug to owned flag", async () => {
			const flags = makeFlags();
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.addArcanum("some-slug");
			expect(flags.setFlag).toHaveBeenCalledWith("owned", ["some-slug"]);
		});

		it("removeArcanum removes slug from owned flag", async () => {
			const store = { owned: ["some-slug", "other-slug"] };
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.removeArcanum("some-slug");
			// removeArcanum batches every per-card write into one actor.update (flags.batch);
			// assert the resulting store state rather than a specific setFlag call.
			expect(store.owned).toEqual(["other-slug"]);
		});

		it("removeArcanum clears the reveal flag and every per-card mark (no spoiler leak on re-add)", async () => {
			// Removing a card must leave no trace keyed to its slug — otherwise re-acquiring it
			// later restores a GM-revealed back or a fully-marked/unlocked state with no GM action.
			// Assert the resulting STORE state (with the merge-modelling fake) so this catches the
			// keyed-map case: setFlag merges, so dropping keys requires an unsetFlag first.
			const store = {
				owned:       ["some-slug", "other-slug"],
				identified:  ["some-slug"],
				revealed:    ["some-slug", "other-slug"],
				flipped:     ["some-slug"],
				unlock:      { "some-slug:a": 1, "other-slug:a": 2 },
				boxes:       { "some-slug:back:0": true, "other-slug:back:0": true },
				backOptions: { "some-slug:x": 3, "other-slug:x": 1 },
			};
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.removeArcanum("some-slug");
			// Only "other-slug"'s state survives; nothing keyed to "some-slug" remains.
			expect(store.owned).toEqual(["other-slug"]);
			expect(store.identified).toEqual([]);
			expect(store.revealed).toEqual(["other-slug"]);
			expect(store.flipped).toEqual([]);
			expect(store.unlock).toEqual({ "other-slug:a": 2 });
			expect(store.boxes).toEqual({ "other-slug:back:0": true });
			expect(store.backOptions).toEqual({ "other-slug:x": 1 });
		});

		it("addLead adds the slug to both owned and leads", async () => {
			const flags = makeFlags();
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.addLead("some-slug");
			// ONE update (ENG-8), so the timeline never sees the card owned before it is a lead.
			expect(flags.batch).toHaveBeenCalledTimes(1);
			expect(flags.batch.mock.calls[0][0].sets).toMatchObject({ owned: ["some-slug"], leads: ["some-slug"], leadBackfilled: true });
		});

		it("addLead preserves already-owned slugs", async () => {
			const store = { owned: ["other-slug"] };
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.addLead("some-slug");
			expect(store.owned).toEqual(["other-slug", "some-slug"]);
			expect(store.leads).toEqual(["some-slug"]);
		});

		it("addLead arms the backfill guard so a later-removed lead isn't resurrected", async () => {
			// Onboarding materializes the lead card via addLead; setting leadBackfilled here means
			// a subsequent removeArcanum + world reload won't have ensureLeadBackfill re-add it.
			const store = {};
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.addLead("some-slug");
			expect(store.leadBackfilled).toBe(true);
		});

		it("discoverArcanum drops the lead marker and identifies and reveals the slug (a found card)", async () => {
			const store = { owned: ["some-slug"], leads: ["some-slug"] };
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.discoverArcanum("some-slug");
			expect(store.leads).toEqual([]);
			expect(store.identified).toEqual(["some-slug"]);
			expect(store.revealed).toEqual(["some-slug"]);
			expect(store.owned).toEqual(["some-slug"]);
		});

		it("discoverArcanum is a no-op for a slug that isn't a lead", async () => {
			const flags = makeFlags({ owned: ["some-slug"], identified: ["some-slug"] });
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.discoverArcanum("some-slug");
			expect(flags.setFlag).not.toHaveBeenCalled();
		});

		it("removeArcanum clears the leads flag", async () => {
			const store = { owned: ["some-slug", "other-slug"], leads: ["some-slug", "other-slug"] };
			const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
			await arcana.removeArcanum("some-slug");
			expect(store.leads).toEqual(["other-slug"]);
		});

		describe("ensureLeadBackfill (one-time Seeker backfill)", () => {
			it("adds the Lead-role slug as a lead card and marks the backfill applied", async () => {
				const store = { minorRoles: { mastered: "m", found: "f", lead: "some-slug" } };
				const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
				await arcana.ensureLeadBackfill();
				expect(store.owned).toEqual(["some-slug"]);
				expect(store.leads).toEqual(["some-slug"]);
				expect(store.leadBackfilled).toBe(true);
			});

			it("is a no-op once the backfill flag is set (never resurrects a removed card)", async () => {
				// Player already discovered then removed the lead: not owned, flag already set.
				const store = { minorRoles: { lead: "some-slug" }, leadBackfilled: true };
				const flags = makeFlags(store);
				const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
				await arcana.ensureLeadBackfill();
				expect(store.owned).toBeUndefined();
				expect(store.leads).toBeUndefined();
				expect(flags.setFlag).not.toHaveBeenCalled();
			});

			it("does nothing for a character with no Lead pick (non-Seeker)", async () => {
				const flags = makeFlags({});
				const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
				await arcana.ensureLeadBackfill();
				expect(flags.setFlag).not.toHaveBeenCalled();
			});

			it("marks applied without re-adding when the Lead slug is already owned", async () => {
				// e.g. the player already discovered it (owned + identified) before the backfill runs.
				const store = { minorRoles: { lead: "some-slug" }, owned: ["some-slug"], identified: ["some-slug"] };
				const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
				await arcana.ensureLeadBackfill();
				expect(store.owned).toEqual(["some-slug"]);
				expect(store.leads).toBeUndefined();
				expect(store.leadBackfilled).toBe(true);
			});
		});

		// The three rungs of Book I p.440's "Identifying arcana" ladder. `identified` is the
		// front, `revealed` is the back, `backOwed` is the 7-9's promise of the back later.
		describe("identify tiers", () => {
			it("identifyArcanum grants the front only, and owes nothing", async () => {
				const store = {};
				const flags = makeFlags(store);
				await new CharacterArcana(flags, new FakeArcanaRepository()).identifyArcanum("some-slug");
				expect(store.identified).toEqual(["some-slug"]);
				expect(store.revealed).toBeUndefined();
				expect(store.backOwed).toBeUndefined();
			});

			it("identifyArcanum forwards options so the write is attributable", async () => {
				const flags = makeFlags();
				await new CharacterArcana(flags, new FakeArcanaRepository())
					.identifyArcanum("some-slug", { stonetopMove: "Know Things" });
				expect(flags.setFlag).toHaveBeenCalledWith("identified", ["some-slug"], { stonetopMove: "Know Things" });
			});

			it("identifyAndRevealArcanum (10+) grants both sides in ONE batched write", async () => {
				const store = {};
				const flags = makeFlags(store);
				await new CharacterArcana(flags, new FakeArcanaRepository())
					.identifyAndRevealArcanum("some-slug", { stonetopMove: "Know Things" });
				expect(flags.batch).toHaveBeenCalledTimes(1);
				expect(flags.setFlag).not.toHaveBeenCalled();
				expect(flags.batch.mock.calls[0][1]).toEqual({ stonetopMove: "Know Things" });
				expect(store.identified).toEqual(["some-slug"]);
				expect(store.revealed).toEqual(["some-slug"]);
			});

			it("identifyFrontOwedArcanum (7-9) grants the front and owes the back, never revealing it", async () => {
				const store = {};
				const flags = makeFlags(store);
				await new CharacterArcana(flags, new FakeArcanaRepository()).identifyFrontOwedArcanum("some-slug");
				expect(flags.batch).toHaveBeenCalledTimes(1);
				expect(store.identified).toEqual(["some-slug"]);
				expect(store.backOwed).toEqual(["some-slug"]);
				expect(store.revealed).toBeUndefined();
			});

			it("a 10+ after an earlier 7-9 on the same card settles the owed back", async () => {
				const store = { identified: ["some-slug"], backOwed: ["some-slug"] };
				const arcana = new CharacterArcana(makeFlags(store), new FakeArcanaRepository());
				await arcana.identifyAndRevealArcanum("some-slug");
				expect(store.revealed).toEqual(["some-slug"]);
				expect(store.backOwed).toEqual([]);
				expect(store.identified).toEqual(["some-slug"]);   // no duplicate
			});

			it("revealing an owed back settles the debt in the same write", async () => {
				const store = { identified: ["a"], backOwed: ["a", "b"] };
				const flags = makeFlags(store);
				await new CharacterArcana(flags, new FakeArcanaRepository()).revealArcanum("a");
				expect(flags.batch).toHaveBeenCalledTimes(1);
				expect(store.revealed).toEqual(["a"]);
				expect(store.backOwed).toEqual(["b"]);             // other cards' debts untouched
			});

			it("revealing a card that owes nothing stays a plain single write", async () => {
				const flags = makeFlags({ backOwed: ["b"] });
				await new CharacterArcana(flags, new FakeArcanaRepository()).revealArcanum("a");
				expect(flags.batch).not.toHaveBeenCalled();
				expect(flags.setFlag).toHaveBeenCalledWith("revealed", ["a"], undefined);
			});

			it("removeArcanum clears the owed back, so a re-dropped card carries no stale promise", async () => {
				const flags = makeFlags({ owned: ["a"], identified: ["a"], backOwed: ["a"] });
				await new CharacterArcana(flags, new FakeArcanaRepository()).removeArcanum("a");
				expect(flags._store.backOwed).toEqual([]);
				expect(flags._store.identified).toEqual([]);
			});

			it("buildSnapshot surfaces backOwed on the owed card only", async () => {
				const snapshot = await makeArcana({
					owned:      ["huge-wooden-sphere", "test-arcanum"],
					identified: ["huge-wooden-sphere", "test-arcanum"],
					backOwed:   ["huge-wooden-sphere"],
				}, [FFYRNIG_SPHERE, ARCANUM_WITH_BACK_OPTS]).buildSnapshot();
				const items = [...snapshot.minor.items, ...snapshot.major.items];
				expect(items.find(i => i.slug === "huge-wooden-sphere").backOwed).toBe(true);
				expect(items.find(i => i.slug === "test-arcanum").backOwed).toBe(false);
			});
		});

		it("revealArcanum adds slug to revealed flag", async () => {
			const flags = makeFlags();
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.revealArcanum("some-slug");
			expect(flags.setFlag).toHaveBeenCalledWith("revealed", ["some-slug"], undefined);
		});

		it("hideArcanum removes slug from revealed flag", async () => {
			const flags = makeFlags({ revealed: ["some-slug"] });
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.hideArcanum("some-slug");
			expect(flags.setFlag).toHaveBeenCalledWith("revealed", [], undefined);
		});

		it("setUnlockCount stores the count under arcanumSlug:optionSlug key", async () => {
			const flags = makeFlags();
			const arcana = new CharacterArcana(flags, new FakeArcanaRepository());
			await arcana.setUnlockCount("huge-wooden-sphere", "dig-sphere", 1);
			// Its own sub-key (ENG-5): nothing else in the map is re-sent from this copy.
			expect(flags.applyUpdateData).toHaveBeenCalledWith({ "flags.fake.ns.unlock.huge-wooden-sphere:dig-sphere": 1 }, undefined);
			expect(flags._store.unlock).toEqual({ "huge-wooden-sphere:dig-sphere": 1 });
		});

	});
});

// -- Additional fixtures -------------------------------------------------------

const CARVINGS_IN_A_CAVE = {
	slug: "carvings-in-a-cave",
	front: {
		title: "Carvings in a Cave",
		item: null,
		description: "<p>Strange carvings.</p>",
		unlock: { description: "Unlock by…", requirements: [] },
	},
	back: {
		title: "Shell Game of Souls",
		item: null,
		description: "<p>You may contain souls.</p>",
		resource: { max: null, maxStat: "con", title: "Souls", labels: [] },
		move: null,
		options: [],
	},
};

const BOW_WITH_NO_STRING = {
	slug: "bow-with-no-string",
	front: {
		title: "A Bow with No String",
		item: { name: "A Bow with No String", weight: 1, note: null, inventoryColumn: "regular" },
		description: "<p>An ancient bow.</p>",
		unlock: { description: "Unlock by…", requirements: [] },
	},
	back: {
		title: "Thunderbolt Bow",
		item: {
			name: "Thunderbolt Bow",
			weight: 1,
			note: "<em>magical</em>",
			inventoryColumn: "regular",
			resource: { max: 3, maxStat: null, title: "Ammo", labels: ["plenty left", "low ammo", "all out"] },
		},
		description: "<p>The bow crackles with lightning.</p>",
		resource: null,
		move: null,
		options: [],
	},
};

describe("CharacterArcana — moves printed on a card's back", () => {
	const owned = { owned: ["mystery-card"], identified: ["mystery-card"] };
	const makeCardArcana = (store = {}) =>
		makeArcana({ ...owned, ...store }, [ARCANUM_WITH_MOVES]);

	describe("getArcanumMove()", () => {
		it("resolves a move off the card by its parsed slug", async () => {
			const move = await makeCardArcana().getArcanumMove("mystery-card", "first-light");
			expect(move.name).toBe("FIRST LIGHT");
			expect(move.roll).toBe("con");
			expect(move.picks).toEqual(["It burns bright", "It burns long"]);
			expect(move.cardTitle).toBe("Mysteries of the Card");
		});

		it("reports a mystery whose □ is unmarked as not yet learned", async () => {
			const move = await makeCardArcana().getArcanumMove("mystery-card", "first-light");
			expect(move.learned).toBe(false);
		});

		it("reports it learned once its own □ is marked", async () => {
			const arcana = makeCardArcana({ boxes: { "mystery-card:back:0": true } });
			expect((await arcana.getArcanumMove("mystery-card", "first-light")).learned).toBe(true);
			// The second mystery's box is a different index and is still unmarked.
			expect((await arcana.getArcanumMove("mystery-card", "ember")).learned).toBe(false);
		});

		// MAJ-2 / SKR-4: a mystery printed with no box is the back's, learned once the back is realised.
		it("counts a move with no box as learned once the back is realised", async () => {
			const boxless = {
				...ARCANUM_WITH_MOVES,
				slug: "boxless",
				front: { ...ARCANUM_WITH_MOVES.front, unlock: { description: "○○ Unlock by…", requirements: [] } },
				back: { ...ARCANUM_WITH_MOVES.back, description: "<h3>Moves</h3><p><strong>SOLE POWER</strong><br>It simply works.</p>" },
			};
			const learned = async store => (await makeArcana({ owned: ["boxless"], identified: ["boxless"], ...store }, [boxless])
				.getArcanumMove("boxless", "sole-power"));
			const before = await learned({});
			expect(before.boxIndex).toBeNull();
			expect(before.learned).toBe(false);
			expect((await learned({ boxes: { "boxless:unlock:0": true, "boxless:unlock:1": true } })).learned).toBe(true);
		});

		it("reports a card's condensed back move learned only once the back is realised", async () => {
			const condensed = {
				...ARCANUM_WITH_MOVES,
				slug: "condensed",
				front: { ...ARCANUM_WITH_MOVES.front, unlock: { description: "Mark ○○ to unlock.", requirements: [] } },
				back: { ...ARCANUM_WITH_MOVES.back, move: { name: "When you blow the horn", description: "<p>Roll +CHA.</p>" } },
			};
			const learned = async store => (await makeArcana({ owned: ["condensed"], ...store }, [condensed])
				.getArcanumMove("condensed", CONDENSED_MOVE_SLUG)).learned;
			// Identified, even revealed or owed, but still locked: readable, not rollable.
			expect(await learned({ identified: ["condensed"], revealed: ["condensed"], backOwed: ["condensed"] })).toBe(false);
			expect(await learned({ identified: ["condensed"], boxes: { "condensed:unlock:0": true } })).toBe(false);
			expect(await learned({ identified: ["condensed"], boxes: { "condensed:unlock:0": true, "condensed:unlock:1": true } })).toBe(true);
			// Every ○ ticked on a card never identified is not a realised back either.
			expect(await learned({ boxes: { "condensed:unlock:0": true, "condensed:unlock:1": true } })).toBe(false);
		});

		it("answers null for an unknown card or move", async () => {
			const arcana = makeCardArcana();
			expect(await arcana.getArcanumMove("no-such-card", "first-light")).toBeNull();
			expect(await arcana.getArcanumMove("mystery-card", "no-such-move")).toBeNull();
		});
	});

	describe("buildSnapshot()", () => {
		it("renders each move name as a clickable handle in the back description", async () => {
			const [card] = (await makeCardArcana().buildSnapshot()).minor.items;
			expect(card.back.description).toContain('data-move-slug="first-light"');
			expect(card.back.description).toContain('data-move-slug="ember"');
			expect(card.back.description).toContain(">FIRST LIGHT</span>");
		});

		it("still turns every back □ into its own indexed checkbox", async () => {
			const [card] = (await makeCardArcana().buildSnapshot()).minor.items;
			// Two mysteries then one consequence — the handles changed no glyph counts.
			for (const index of [0, 1, 2]) {
				expect(card.back.description).toContain(`data-context="back" data-index="${index}"`);
			}
		});

		it("checks the box a marked mystery owns, and only that one", async () => {
			const arcana = makeCardArcana({ boxes: { "mystery-card:back:1": true } });
			const [card] = (await arcana.buildSnapshot()).minor.items;
			expect(card.back.description).toContain('data-index="1" checked');
			expect(card.back.description).not.toContain('data-index="0" checked');
		});

		it("leaves the front alone", async () => {
			const [card] = (await makeCardArcana().buildSnapshot()).minor.items;
			expect(card.front.description).not.toContain("stonetop-arcanum-move-name");
		});
	});
});

describe("CharacterArcana.buildSnapshot() — inventoryResources param", () => {
	it("back.resource uses inventoryResources current for back.resource arcana", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot({}, {}, { "huge-wooden-sphere": 2 })).minor.items[0];
		expect(item.back.resource.current).toBe(2);
	});

	it("back.resource defaults to current 0 when not in inventoryResources", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot()).minor.items[0];
		expect(item.back.resource.current).toBe(0);
	});

	it("back.item.resource is a resolved Resource on the OutfitItem snapshot", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["bow-with-no-string"] }),
			new FakeArcanaRepository([BOW_WITH_NO_STRING]),
		);
		const item = (await arcana.buildSnapshot({}, {}, { "bow-with-no-string": 1 })).minor.items[0];
		expect(item.back.item.resource).not.toBeNull();
		expect(item.back.item.resource.current).toBe(1);
		expect(item.back.item.resource.max).toBe(3);
		expect(item.back.item.resource.title).toBe("Ammo");
	});

	it("back.item.resource defaults to current 0 when not in inventoryResources", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["bow-with-no-string"] }),
			new FakeArcanaRepository([BOW_WITH_NO_STRING]),
		);
		const item = (await arcana.buildSnapshot()).minor.items[0];
		expect(item.back.item.resource.current).toBe(0);
	});

	it("back.resource is null for arcana whose resource lives on the item", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["bow-with-no-string"] }),
			new FakeArcanaRepository([BOW_WITH_NO_STRING]),
		);
		expect((await arcana.buildSnapshot()).minor.items[0].back.resource).toBeNull();
	});

	it("back.item.resource is null for arcana with a standalone resource", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		expect((await arcana.buildSnapshot()).minor.items[0].back.item.resource).toBeNull();
	});

	it("back.resource is null when neither back.resource nor back.item.resource defined", async () => {
		const noResource = { ...FFYRNIG_SPHERE, back: { ...FFYRNIG_SPHERE.back, resource: null } };
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([noResource]),
		);
		expect((await arcana.buildSnapshot()).minor.items[0].back.resource).toBeNull();
	});
});

describe("CharacterArcana.weightedInventoryItems() — carried side follows unlock state", () => {
	// Which side's item you carry follows unlock state, not the old manual flip: a locked card
	// carries its FRONT item; once every requirement is met AND the card is identified it unlocks
	// and carries the BACK item. The identified gate keeps an unidentified, face-down card showing
	// its front item even with unlock marks set, so a card's realised item can't leak before it's
	// identified. FFYRNIG_SPHERE's own front is a weightless, immobile place (filtered off the
	// inventory — see the last test), so the side-selection cases use a weighted-front variant to
	// observe the front item directly.
	const WEIGHTED_FRONT_SPHERE = {
		...FFYRNIG_SPHERE,
		front: {
			...FFYRNIG_SPHERE.front,
			item: { name: "A Carved Charm", weight: 1, note: null, inventoryColumn: "regular" },
		},
	};
	const LOCKED = { owned: ["huge-wooden-sphere"] };
	const UNLOCKED = {
		owned: ["huge-wooden-sphere"],
		identified: ["huge-wooden-sphere"],
		unlock: {
			"huge-wooden-sphere:dig-sphere": 1,
			"huge-wooden-sphere:study-glyphs": 1,
			"huge-wooden-sphere:risk-recipe": 3,
		},
	};

	it("carries the FRONT item while the card is still locked", async () => {
		const arcana = new CharacterArcana(makeFlags(LOCKED), new FakeArcanaRepository([WEIGHTED_FRONT_SPHERE]));
		const items = await arcana.weightedInventoryItems();
		expect(items).toHaveLength(1);
		expect(items[0].name).toBe("A Carved Charm");
	});

	it("carries the BACK item once the card is unlocked", async () => {
		const arcana = new CharacterArcana(makeFlags(UNLOCKED), new FakeArcanaRepository([FFYRNIG_SPHERE]));
		const items = await arcana.weightedInventoryItems();
		expect(items).toHaveLength(1);
		expect(items[0].name).toBe("Ffyrnig Tonic");
	});

	it("keeps the FRONT item when unlock marks are set but the card isn't identified", async () => {
		// Unlock marks without identification (a face-down mystery) must never surface the back
		// item — guards a homebrew card whose unlock is vacuously satisfied from leaking its back.
		const { identified, ...unidentified } = UNLOCKED;
		const arcana = new CharacterArcana(makeFlags(unidentified), new FakeArcanaRepository([WEIGHTED_FRONT_SPHERE]));
		const items = await arcana.weightedInventoryItems();
		expect(items[0].name).toBe("A Carved Charm");
	});

	it("ignores the legacy flipped flag entirely", async () => {
		// A leftover flipped flag must not flip the carried side anymore.
		const arcana = new CharacterArcana(
			makeFlags({ ...LOCKED, flipped: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([WEIGHTED_FRONT_SPHERE]),
		);
		const items = await arcana.weightedInventoryItems();
		expect(items[0].name).toBe("A Carved Charm");
	});

	it("omits an IMMOBILE side from the inventory, off its own printed tag", async () => {
		// Book I p.437 tags a thing too big to carry on your person `immobile`, and the sphere's
		// front prints exactly that: half-buried, four feet across, hundreds of pounds. Nothing
		// here consults a list of slugs — the tag line the card prints is the whole rule.
		const arcana = new CharacterArcana(makeFlags(LOCKED), new FakeArcanaRepository([FFYRNIG_SPHERE]));
		const items = await arcana.weightedInventoryItems();
		expect(items).toHaveLength(0);
	});

	// TAKEN OFF THE LOAD LIST, NOT OFF THE SHEET, and worth stating in one place because the
	// change reads as a disappearance otherwise: seven shipped cards stopped appearing on the
	// Inventory tab when this rule landed. Nothing goes with them — all seven are weightless, none
	// carries a resource track, so no total moves and no marked box is lost — and the card itself
	// is still on the Arcana tab where it always was. The row was the only thing that went.
	it("keeps an immobile card on the Arcana tab even though its row is gone", async () => {
		const arcana = new CharacterArcana(makeFlags(LOCKED), new FakeArcanaRepository([FFYRNIG_SPHERE]));
		const snap = await arcana.buildSnapshot();
		expect(snap.minor.items).toHaveLength(1);
		expect(await arcana.weightedInventoryItems()).toHaveLength(0);
	});

	it("omits a HOMEBREW immobile card, which no shipped slug list could name", async () => {
		// The reason the rule is keyed on the tag: a card an author writes today can say
		// `immobile` and be held back by it, exactly like the shipped places.
		const STANDING_STONE = {
			...FFYRNIG_SPHERE,
			slug: "arc-homebrew-standing-stone",
			front: {
				...FFYRNIG_SPHERE.front,
				item: { name: "A leaning standing stone", weight: null, note: "<em>immobile, magical</em>", inventoryColumn: null },
			},
			back: { ...FFYRNIG_SPHERE.back, item: null },
		};
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["arc-homebrew-standing-stone"] }),
			new FakeArcanaRepository([STANDING_STONE]),
		);
		expect(await arcana.weightedInventoryItems()).toHaveLength(0);
	});

	it("holds an immobile side back even when a weight was left on it", async () => {
		// The tag is the author's declaration and outranks a stray number in the weight field:
		// a cave mouth someone typed a ◇1 into is still not in anybody's pack.
		const WEIGHTED_CAVE = {
			...FFYRNIG_SPHERE,
			slug: "arc-homebrew-cave",
			front: {
				...FFYRNIG_SPHERE.front,
				item: { name: "A sealed cave", weight: 1, note: "<em>immobile</em>", inventoryColumn: "regular" },
			},
			back: { ...FFYRNIG_SPHERE.back, item: null },
		};
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["arc-homebrew-cave"] }),
			new FakeArcanaRepository([WEIGHTED_CAVE]),
		);
		expect(await arcana.weightedInventoryItems()).toHaveLength(0);
	});

	it("still omits a shipped place the book leaves untagged (CONCEPT_ARCANA_SLUGS)", async () => {
		// The book prints "A sealed cave" as plain `magical` — nothing in its data says place, so
		// the named list still carries the ones the tag can't reach.
		const SEALED_CAVE = {
			...FFYRNIG_SPHERE,
			slug: "sealed-cave",
			front: {
				...FFYRNIG_SPHERE.front,
				item: { name: "A sealed cave", weight: null, note: "<em>magical</em>", inventoryColumn: null },
			},
			back: { ...FFYRNIG_SPHERE.back, item: null },
		};
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["sealed-cave"] }),
			new FakeArcanaRepository([SEALED_CAVE]),
		);
		expect(await arcana.weightedInventoryItems()).toHaveLength(0);
	});

	it("excludes an un-recovered lead card's curio from the inventory", async () => {
		// A lead is owned (so it renders on the arcana tab) but not yet recovered, so its curio
		// isn't in the party's packs — it must not leak into the Inventory/Outfit list or count
		// toward load. Once discovered (dropped from leads) it flows through normally.
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"], leads: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([WEIGHTED_FRONT_SPHERE]),
		);
		const items = await arcana.weightedInventoryItems();
		expect(items).toHaveLength(0);
	});

	it("still renders a weightless CURIO (a non-concept card) at ◇0", async () => {
		// Most arcana curios ship with no explicit weight; a null weight alone must NOT hide
		// them — only cards in the concept list are held back. "A gold ring" is carried gear.
		const RING = {
			...FFYRNIG_SPHERE,
			slug: "gold-ring",
			front: {
				...FFYRNIG_SPHERE.front,
				item: { name: "A gold ring", weight: null, note: "<em>magical</em>", inventoryColumn: null },
			},
		};
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["gold-ring"] }),
			new FakeArcanaRepository([RING]),
		);
		const items = await arcana.weightedInventoryItems();
		expect(items).toHaveLength(1);
		expect(items[0].name).toBe("A gold ring");
		expect(items[0].weight).toBe(0);
	});
});

describe("CharacterArcana.buildSnapshot() — maxStat resolution", () => {
	it("maxStat resolves to stat value from stats param", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["carvings-in-a-cave"] }),
			new FakeArcanaRepository([CARVINGS_IN_A_CAVE]),
		);
		const item = (await arcana.buildSnapshot({ con: { value: 3 } })).minor.items[0];
		expect(item.back.resource.max).toBe(3);
	});

	it("maxStat resolves to 0 when stat is missing", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["carvings-in-a-cave"] }),
			new FakeArcanaRepository([CARVINGS_IN_A_CAVE]),
		);
		const item = (await arcana.buildSnapshot({})).minor.items[0];
		expect(item.back.resource.max).toBe(0);
	});

	it("fixed max is used unchanged when maxStat is null", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot()).minor.items[0];
		expect(item.back.resource.max).toBe(3);
	});
});

describe("CharacterArcana.buildSnapshot() — checked state", () => {
	it("checked defaults to false when not in checkedMap", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot()).minor.items[0];
		expect(item.checked).toBe(false);
	});

	it("checked is true when slug is in checkedMap", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot({}, { "huge-wooden-sphere": true })).minor.items[0];
		expect(item.checked).toBe(true);
	});

	it("checked is false when slug is not in checkedMap", async () => {
		const arcana = new CharacterArcana(
			makeFlags({ owned: ["huge-wooden-sphere"] }),
			new FakeArcanaRepository([FFYRNIG_SPHERE]),
		);
		const item = (await arcana.buildSnapshot({}, { "other-slug": true })).minor.items[0];
		expect(item.checked).toBe(false);
	});
});

// An unlock lead's "○○○○" is FOUR boxes (unlock:0..3), as the arcana tab's marker pass indexes
// them. Counting regex matches counted RUNS, so a card read as unlocked after its first ○ and its
// back item reached the inventory early, and masterArcanum ticked only the first ○.
describe("unlock circles count per glyph", () => {
	const FOUR_CIRCLES = {
		slug: "four-circles",
		front: {
			title: "A Staff",
			item: { name: "A Staff", weight: 1 },
			description: "<p>A staff.</p>",
			unlock: { description: "○○○○ Each time you mark 1, ask the GM.", requirements: [] },
		},
		back: { title: "The Staff Awake", item: { name: "The Staff Awake", weight: 1 }, description: "<p>Awake.</p>", options: [] },
	};

	it("one ○ marked of four leaves the card locked: the front item is carried", async () => {
		const arcana = makeArcana({ owned: ["four-circles"], identified: ["four-circles"], boxes: { "four-circles:unlock:0": true } }, [FOUR_CIRCLES]);
		expect((await arcana.weightedInventoryItems()).map(i => i.name)).toEqual(["A Staff"]);
	});

	it("masterArcanum ticks every ○, so the back item is carried", async () => {
		const store = { owned: ["four-circles"], identified: ["four-circles"] };
		const arcana = makeArcana(store, [FOUR_CIRCLES]);
		await arcana.masterArcanum("four-circles");
		expect(Object.keys(store.boxes).sort()).toEqual([0, 1, 2, 3].map(i => `four-circles:unlock:${i}`));
		expect((await arcana.weightedInventoryItems()).map(i => i.name)).toEqual(["The Staff Awake"]);
	});

	// A Seeker mastered under the old run count holds `unlock:0` alone (migration/mastered-arcanum-circles.js).
	describe("repairMasteredUnlock", () => {
		const oldMastered = (extra = {}) => ({
			owned: ["four-circles"], identified: ["four-circles"],
			minorRoles: { mastered: "four-circles" },
			boxes: { "four-circles:unlock:0": true }, ...extra,
		});

		it("ticks the rest of the mastered card's circles, so its back is carried again", async () => {
			const store = oldMastered();
			const arcana = makeArcana(store, [FOUR_CIRCLES]);
			expect(await arcana.repairMasteredUnlock()).toBe(true);
			expect(Object.keys(store.boxes).sort()).toEqual([0, 1, 2, 3].map(i => `four-circles:unlock:${i}`));
			expect((await arcana.weightedInventoryItems()).map(i => i.name)).toEqual(["The Staff Awake"]);
		});

		it("is idempotent: a fully marked card writes nothing", async () => {
			const store = oldMastered();
			const arcana = makeArcana(store, [FOUR_CIRCLES]);
			await arcana.repairMasteredUnlock();
			expect(await arcana.repairMasteredUnlock()).toBe(false);
		});

		it("leaves a part-marked card alone when it is not the mastered one", async () => {
			const store = oldMastered({ minorRoles: { found: "four-circles" } });
			expect(await makeArcana(store, [FOUR_CIRCLES]).repairMasteredUnlock()).toBe(false);
			expect(store.boxes).toEqual({ "four-circles:unlock:0": true });
		});

		it("leaves a mastered card with no circle ticked alone: that is not the old grant", async () => {
			const store = oldMastered({ boxes: {} });
			expect(await makeArcana(store, [FOUR_CIRCLES]).repairMasteredUnlock()).toBe(false);
		});
	});
});

// The beautiful scroll's reverse gained four move boxes after its instinct boxes (Book II p.527),
// so a mark stored against the old text at index 9 or later moves four along, once, and the
// character records that it has in the same write (migration/tulpa-move-boxes.js).
describe("settleBoxLayouts", () => {
	const MARKER = "beautiful-scroll:back:tulpa-moves";
	const arcanaWith = store => new CharacterArcana(makeFlags(store), new FakeArcanaRepository([]));
	const on = store => Object.entries(store.boxes).filter(([, v]) => v).map(([k]) => k).sort();

	it("moves old marks past the insert once, records it in the same write, and is quiet in the ledger", async () => {
		const store = { boxes: {
			"beautiful-scroll:back:1": true, "beautiful-scroll:back:7": true,
			"beautiful-scroll:back:10": true, "beautiful-scroll:back:11": false,
			"twisted-spear:back:10": true,
		} };
		const arcana = arcanaWith(store);
		expect(await arcana.settleBoxLayouts()).toBe(true);
		expect(on(store)).toEqual(["beautiful-scroll:back:1", "beautiful-scroll:back:14", "beautiful-scroll:back:7", "twisted-spear:back:10"]);
		expect(store.boxLayouts).toEqual({ [MARKER]: true });
		expect(arcana._flags.batch).toHaveBeenCalledTimes(1);
		expect(arcana._flags.batch.mock.calls[0][1]).toEqual({ stonetopLedger: true });
		// Again, from any client: nothing moves twice.
		expect(await arcana.settleBoxLayouts()).toBe(false);
		expect(on(store)).toContain("beautiful-scroll:back:14");
		expect(on(store)).not.toContain("beautiful-scroll:back:18");
	});

	it("writes nothing for a character with no mark past the insert, unless asked to stamp", async () => {
		const store = { boxes: { "beautiful-scroll:back:2": true } };
		const arcana = arcanaWith(store);
		expect(await arcana.settleBoxLayouts()).toBe(false);
		expect(arcana._flags.batch).not.toHaveBeenCalled();
		expect(await arcana.settleBoxLayouts({ slug: "beautiful-scroll", stamp: true })).toBe(true);
		expect(store.boxLayouts).toEqual({ [MARKER]: true });
		expect(store.boxes).toEqual({ "beautiful-scroll:back:2": true });
	});

	it("stamps the card on its first new tick, so a later sweep never moves a new mark", async () => {
		const store = { boxes: {} };
		const arcana = arcanaWith(store);
		await arcana.setArcanumBoxChecked("beautiful-scroll", "back", 13, true);   // a Cost on the new text
		expect(await arcana.settleBoxLayouts()).toBe(false);
		expect(on(store)).toEqual(["beautiful-scroll:back:13"]);
	});

	it("moves old marks before a new tick lands on the new text", async () => {
		const store = { boxes: { "beautiful-scroll:back:9": true } };           // an old Cost: respect given
		const arcana = arcanaWith(store);
		await arcana.setArcanumBoxChecked("beautiful-scroll", "back", 10, true);  // a new move pick
		expect(on(store)).toEqual(["beautiful-scroll:back:10", "beautiful-scroll:back:13"]);
	});

	it("leaves other cards unstamped, and removing the card forgets its record", async () => {
		const store = { boxes: {}, owned: ["beautiful-scroll"] };
		const arcana = arcanaWith(store);
		await arcana.setArcanumBoxChecked("twisted-spear", "back", 10, true);
		expect(store.boxLayouts).toBeUndefined();
		await arcana.setArcanumBoxChecked("beautiful-scroll", "back", 0, true);
		await arcana.removeArcanum("beautiful-scroll");
		expect(store.boxLayouts).toEqual({});
	});

	it("setArcanumBoxesChecked ticks and clears several boxes in one write", async () => {
		const store = { boxes: { "beautiful-scroll:back:0": true, "x:back:0": true }, boxLayouts: { [MARKER]: true } };
		const arcana = arcanaWith(store);
		await arcana.setArcanumBoxesChecked("beautiful-scroll", "back", { 0: false, 3: true, 5: false });
		expect(arcana._flags.applyUpdateData).toHaveBeenCalledTimes(1);
		expect(store.boxes).toEqual({ "beautiful-scroll:back:0": false, "beautiful-scroll:back:3": true, "x:back:0": true });
	});
});
