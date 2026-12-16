import { describe, expect, it } from "vitest";
import { makeRewriter, remapPageData, managedHash, managedContentHash, hashString, stableStringify, carryOverPageState, planPageRefresh, planSourceRestamp } from "../../module/hooks/journal-sync-core.js";

// The managed-journal update channel decides "did the GM edit this?" by comparing a
// content fingerprint to the baseline we stamped. These tests pin the two properties
// that make that safe: the fingerprint ignores cosmetic churn (page ids, key order)
// but reacts to any authored-content change, in all three section kinds.

// managedContentHash of pages A then B (see its "keeps the digest it has stored").
const FROZEN_CONTENT_HASH = "28f83635ed599de9";
const linkMap = new Map([["Compendium.stonetop-pwd.stonetop-journal.JournalEntry.abc", "JournalEntry.world123"]]);

describe("makeRewriter / remapPageData", () => {
	it("carries a link's heading onto the world copy", () => {
		// `entry#heading` (journal/section-anchors.js): matched whole it names no entry, and the link
		// in a world's own journal would open the compendium's.
		const rewrite = makeRewriter(new Map([["Compendium.stonetop-pwd.stonetop-journal.JournalEntry.aaa", "JournalEntry.world1"]]));
		expect(rewrite("@UUID[Compendium.stonetop-pwd.stonetop-journal.JournalEntry.aaa#red-crystal]{red crystals}")).toBe("@UUID[JournalEntry.world1#red-crystal]{red crystals}");
		expect(rewrite("@UUID[Compendium.stonetop-pwd.stonetop-journal.JournalEntry.zzz#red-crystal]{x}")).toContain("JournalEntry.zzz#red-crystal]");
	});

	it("repoints a seeded compendium @UUID at its world copy, leaves unknown links alone", () => {
		const rewrite = makeRewriter(linkMap);
		expect(rewrite("see @UUID[Compendium.stonetop-pwd.stonetop-journal.JournalEntry.abc]{X}"))
			.toBe("see @UUID[JournalEntry.world123]{X}");
		expect(rewrite("see @UUID[Compendium.stonetop-pwd.arcana.Item.zzz]{Y}"))
			.toBe("see @UUID[Compendium.stonetop-pwd.arcana.Item.zzz]{Y}"); // not seeded → untouched
	});

	it("remaps links across a location page's prose, Q&A, and grouped Dangers", () => {
		const rewrite = makeRewriter(linkMap);
		const link = "@UUID[Compendium.stonetop-pwd.stonetop-journal.JournalEntry.abc]";
		const page = remapPageData({
			type: "location",
			system: { sections: [
				{ kind: "prose", body: `p ${link}` },
				{ kind: "qa", pairs: [{ prompt: `q ${link}`, answer: `a ${link}` }] },
				{ kind: "groups", groups: [{ heading: `h ${link}`, body: `b ${link}` }] },
			] },
		}, rewrite);
		const [prose, qa, groups] = page.system.sections;
		expect(prose.body).toBe("p @UUID[JournalEntry.world123]");
		expect(qa.pairs[0]).toEqual({ prompt: "q @UUID[JournalEntry.world123]", answer: "a @UUID[JournalEntry.world123]" });
		expect(groups.groups[0]).toEqual({ heading: "h @UUID[JournalEntry.world123]", body: "b @UUID[JournalEntry.world123]" });
	});
});

describe("hashString", () => {
	// Stored fingerprints (journals, chronicle prose, superseded pack values) are compared with these,
	// so a digest must never change.
	it("keeps every digest it has ever printed", () => {
		expect(hashString("abc")).toBe("7a91f9f91ac18c8d");
		expect(hashString("")).toBe("488bdcb81aee8d83");
		expect(hashString("Stonetop ’ 😀")).toBe("de5629ac72a5abe8");
	});
});

describe("managedHash", () => {
	const base = { pages: [
		{ _id: "p1", name: "Overview", type: "text", sort: 100, text: { content: "<p>Hello</p>" } },
		{ _id: "p2", name: "Region", type: "location", sort: 200, system: { sections: [{ kind: "qa", pairs: [{ prompt: "Why?", answer: "" }] }] } },
	] };

	it("ignores page ids, sort, and key order — same content, same fingerprint", () => {
		const reordered = { pages: [
			{ sort: 999, type: "text", name: "Overview", _id: "DIFFERENT", text: { content: "<p>Hello</p>" } },
			{ name: "Region", _id: "ALSO-DIFF", type: "location", sort: 1, system: { sections: [{ pairs: [{ answer: "", prompt: "Why?" }], kind: "qa" }] } },
		] };
		expect(managedHash(reordered)).toBe(managedHash(base));
	});

	it("changes when the GM fills in a Q&A answer", () => {
		const edited = structuredClone(base);
		edited.pages[1].system.sections[0].pairs[0].answer = "Because.";
		expect(managedHash(edited)).not.toBe(managedHash(base));
	});

	it("changes when prose body text changes", () => {
		const edited = structuredClone(base);
		edited.pages[0].text.content = "<p>Hello, world</p>";
		expect(managedHash(edited)).not.toBe(managedHash(base));
	});

	it("changes when a page is added or removed", () => {
		const fewer = { pages: [base.pages[0]] };
		expect(managedHash(fewer)).not.toBe(managedHash(base));
	});

	// A world page holds every field of its model, so a field added after the world was stamped
	// shows up on it blank. Were that counted, every stamp taken before the field existed would stop
	// matching, and the page would read as GM-edited forever: the Pale Hunter, whose Notes moved
	// into the new `running` field, would never receive the move.
	describe("a page field added later", () => {
		const stamped = { pages: [{ name: "The Pale Hunter", type: "bestiary", system: { notes: "<h2>x</h2>", concept: "c" } }] };

		it("is left out while blank, so a stamp from before it still matches", () => {
			const now = structuredClone(stamped);
			now.pages[0].system.running = "";
			expect(managedHash(now)).toBe(managedHash(stamped));
			expect(managedContentHash(now)).toBe(managedContentHash(stamped));
		});

		it("counts once it holds content", () => {
			const moved = { pages: [{ name: "The Pale Hunter", type: "bestiary", system: { notes: "", concept: "c", running: "<h4>x</h4>" } }] };
			const filled = structuredClone(moved);
			filled.pages[0].system.running = "<h4>y</h4>";
			expect(managedHash(moved)).not.toBe(managedHash(stamped));
			expect(managedHash(filled)).not.toBe(managedHash(moved));
		});

		it("is only dropped on the page type that added it", () => {
			const other = { pages: [{ name: "Region", type: "location", system: { sections: [] } }] };
			const withBlank = structuredClone(other);
			withBlank.pages[0].system.running = "";
			expect(managedHash(withBlank)).not.toBe(managedHash(other));
		});

		it("never touches the page data it was given", () => {
			const now = structuredClone(stamped);
			now.pages[0].system.running = "";
			managedHash(now);
			expect(now.pages[0].system).toHaveProperty("running", "");
		});
	});
});

// A refresh keeps each surviving page where it is in the entry's pages array and appends what it
// creates, so the world entry and the shipped one can hold the same pages in different orders.
// What a reader sees follows each page's `sort`, so that order is content and the array's is not.
describe("managedContentHash", () => {
	const a = { name: "A", type: "text", text: { content: "a" } };
	const b = { name: "B", type: "text", text: { content: "b" } };

	it("ignores the order of the pages array, which managedHash does not", () => {
		expect(managedContentHash({ pages: [a, b] })).toBe(managedContentHash({ pages: [b, a] }));
		expect(managedHash({ pages: [a, b] })).not.toBe(managedHash({ pages: [b, a] }));
	});

	it("still tells a changed, added or dropped page apart", () => {
		const base = managedContentHash({ pages: [a, b] });
		expect(managedContentHash({ pages: [a, { ...b, text: { content: "b2" } }] })).not.toBe(base);
		expect(managedContentHash({ pages: [a] })).not.toBe(base);
		expect(managedContentHash({ pages: [a, b, b] })).not.toBe(base);
	});

	it("follows each page's sort, wherever the page sits in the array", () => {
		const sorted = (page, sort) => ({ ...page, sort });
		const base = managedContentHash({ pages: [sorted(a, 100), sorted(b, 200)] });
		expect(managedContentHash({ pages: [sorted(b, 200), sorted(a, 100)] })).toBe(base);
		expect(managedContentHash({ pages: [sorted(a, 10), sorted(b, 20)] })).toBe(base);
	});

	// Code review 2026-12-14: a release that only reorders pages changes nothing but their sort,
	// and an order-free fingerprint never refreshed a world for it.
	it("changes when a release only reorders the pages", () => {
		const sorted = (page, sort) => ({ ...page, sort });
		expect(managedContentHash({ pages: [sorted(a, 200), sorted(b, 100)] }))
			.not.toBe(managedContentHash({ pages: [sorted(a, 100), sorted(b, 200)] }));
	});

	// Stored in world flags as `journalSync.shipped`: a change of format reads as a new release.
	it("keeps the digest it has stored", () => {
		expect(managedContentHash({ pages: [{ ...a, sort: 100 }, { ...b, sort: 200 }] })).toBe(FROZEN_CONTENT_HASH);
	});
});

describe("carryOverPageState", () => {
	// A reader has ticked checkboxes on two pages; only flags.stonetop.checks holds
	// that state, and managedHash ignores flags — so a content refresh must carry it.
	const oldPages = [
		{ name: "Requirements", type: "text", flags: { stonetop: { checks: { a: true, c: true } } } },
		{ name: "Overview", type: "text", flags: {} },
	];

	it("carries checkbox ticks onto the matching new page, by name", () => {
		const newPages = [
			{ name: "Requirements", type: "text", text: { content: "<p>new</p>" } },
			{ name: "Overview", type: "text", text: { content: "<p>new</p>" } },
		];
		const [req, overview] = carryOverPageState(newPages, oldPages);
		expect(req.flags.stonetop.checks).toEqual({ a: true, c: true });
		expect(overview.flags?.stonetop?.checks).toBeUndefined();
	});

	it("preserves the shipped page's own baked flags, only adding checks", () => {
		const newPages = [{ name: "Requirements", type: "text", flags: { stonetop: { summary: "S" }, core: { x: 1 } } }];
		const [req] = carryOverPageState(newPages, oldPages);
		expect(req.flags).toEqual({ stonetop: { summary: "S", checks: { a: true, c: true } }, core: { x: 1 } });
	});

	it("does not mutate the inputs", () => {
		const newPages = [{ name: "Requirements", type: "text" }];
		carryOverPageState(newPages, oldPages);
		expect(newPages[0].flags).toBeUndefined();
	});

	it("returns pages unchanged when there is no stored state", () => {
		const newPages = [{ name: "Requirements", type: "text" }];
		expect(carryOverPageState(newPages, [{ name: "Requirements", flags: {} }])).toBe(newPages);
		expect(carryOverPageState(newPages, [])).toBe(newPages);
	});

	it("leaves a renamed/removed page's ticks behind (no match) without erroring", () => {
		const newPages = [{ name: "Renamed", type: "text" }];
		const [page] = carryOverPageState(newPages, oldPages);
		expect(page.flags?.stonetop?.checks).toBeUndefined();
	});

	it("a carried-over page still hashes equal to the shipped content (flags ignored)", () => {
		const shipped = { pages: [{ name: "Requirements", type: "text", text: { content: "<p>v2</p>" } }] };
		const carried = { pages: carryOverPageState(shipped.pages, oldPages) };
		expect(managedHash(carried)).toBe(managedHash(shipped));
	});
});

describe("stableStringify", () => {
	it("is key-order independent and null-safe", () => {
		expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }));
		expect(stableStringify(undefined)).toBe("null");
	});
});

describe("planSourceRestamp", () => {
	const COLL = "stonetop-pwd.stonetop-journal";
	const index = [
		{ _id: "aaa111", name: "North Manmarch" },
		{ _id: "bbb222", name: "South Manmarch" },
	];
	const uuid = id => `Compendium.${COLL}.JournalEntry.${id}`;

	it("stamps an un-stamped copy of our content, matched by preserved id", () => {
		// The failure mode: the pack's documents dropped into the world keep their id and
		// baked flags.stonetop, but never got Foundry's import stamp.
		const journals = [{ _id: "aaa111", name: "North Manmarch", flags: { stonetop: { summary: "…" } }, _stats: { compendiumSource: null } }];
		expect(planSourceRestamp(journals, index, COLL))
			.toEqual([{ _id: "aaa111", "_stats.compendiumSource": uuid("aaa111") }]);
	});

	it("falls back to a unique-name match when the id was not preserved", () => {
		const journals = [{ id: "worldFreshId", name: "South Manmarch", flags: { stonetop: {} } }];
		expect(planSourceRestamp(journals, index, COLL))
			.toEqual([{ _id: "worldFreshId", "_stats.compendiumSource": uuid("bbb222") }]);
	});

	it("skips entries that already carry a source stamp", () => {
		const journals = [
			{ _id: "aaa111", name: "North Manmarch", flags: { stonetop: {} }, _stats: { compendiumSource: uuid("aaa111") } },
			{ _id: "bbb222", name: "South Manmarch", flags: { core: { sourceId: uuid("bbb222") }, stonetop: {} } }, // legacy stamp
		];
		expect(planSourceRestamp(journals, index, COLL)).toEqual([]);
	});

	it("ignores journals that aren't ours (no baked flags.stonetop)", () => {
		const journals = [{ _id: "aaa111", name: "North Manmarch", flags: { core: {} } }];
		expect(planSourceRestamp(journals, index, COLL)).toEqual([]);
	});

	it("ignores our content that has no match in the pack (dropped from a later version)", () => {
		const journals = [{ _id: "zzz999", name: "A Retired Region", flags: { stonetop: { summary: "…" } } }];
		expect(planSourceRestamp(journals, index, COLL)).toEqual([]);
	});

	it("never restamps a duplicate-named entry by name (the pack has two 'Fomoraij')", () => {
		// The merged pack really carries two entries named "Fomoraij" (bestiary codex + lore
		// faction); a name match can't tell them apart, so a copy whose id was NOT preserved
		// must be left unstamped rather than pointed at the wrong tree.
		const dupIndex = [
			{ _id: "besFom", name: "Fomoraij" }, // bestiary-journal tree
			{ _id: "loreFom", name: "Fomoraij" }, // lore tree
		];
		const journals = [{ id: "worldFreshId", name: "Fomoraij", flags: { stonetop: {} } }];
		expect(planSourceRestamp(journals, dupIndex, COLL)).toEqual([]);
	});

	it("still restamps a duplicate-named entry when its id was preserved (id beats name)", () => {
		const dupIndex = [
			{ _id: "besFom", name: "Fomoraij" },
			{ _id: "loreFom", name: "Fomoraij" },
		];
		const journals = [{ _id: "loreFom", name: "Fomoraij", flags: { stonetop: {} } }];
		expect(planSourceRestamp(journals, dupIndex, COLL))
			.toEqual([{ _id: "loreFom", "_stats.compendiumSource": uuid("loreFom") }]);
	});
});

// A content refresh must not change the id of a page it still ships: links and scene pins name
// the page by id, and nothing here can find and rewrite them. A player's link to "Death & the
// Undying" stopped working after a release that changed only that page's text.
describe("planPageRefresh", () => {
	const text = (id, name, content, extra = {}) => ({ _id: id, name, type: "text", text: { content }, ...extra });

	it("updates a page still shipped under the same name, under the world page's id", () => {
		const plan = planPageRefresh(
			[text("shipped1", "Death & the Undying", "new wording")],
			[text("world1", "Death & the Undying", "old wording")],
		);
		expect(plan).toEqual({
			update: [{ _id: "world1", name: "Death & the Undying", text: { content: "new wording" } }],
			create: [],
			delete: [],
		});
	});

	it("leaves the page's ownership, type and stats out of the update", () => {
		const { update } = planPageRefresh(
			[text("s", "A", "new", { ownership: { default: -1 }, _stats: { compendiumSource: "x" } })],
			[text("w", "A", "old", { ownership: { default: 2 } })],
		);
		expect(update[0]).not.toHaveProperty("ownership");
		expect(update[0]).not.toHaveProperty("type");
		expect(update[0]).not.toHaveProperty("_stats");
	});

	it("creates a newly shipped page under its shipped id, and deletes one no longer shipped", () => {
		const plan = planPageRefresh(
			[text("s1", "Kept", "k"), text("s2", "Added", "a")],
			[text("w1", "Kept", "k"), text("w2", "Dropped", "d")],
		);
		expect(plan.update.map(p => p._id)).toEqual(["w1"]);
		expect(plan.create).toEqual([text("s2", "Added", "a")]);
		expect(plan.delete).toEqual(["w2"]);
	});

	it("creates a new page with no id when its shipped id is already a page of the entry", () => {
		const plan = planPageRefresh(
			[{ _id: "same", name: "A", type: "location", system: { sections: [] } }],
			[text("same", "A", "old")],
		);
		expect(plan.create).toEqual([{ name: "A", type: "location", system: { sections: [] } }]);
		expect(plan.delete).toEqual(["same"]);
	});

	// A fresh seed gives each world page its shipped id, so the id still finds a page the release
	// renamed, and the links and pins on it keep working.
	it("keeps the id of a page the release renamed, when the ids still match", () => {
		const plan = planPageRefresh([text("same", "Renamed", "r")], [text("same", "Old name", "r")]);
		expect(plan).toEqual({ update: [{ _id: "same", name: "Renamed", text: { content: "r" } }], create: [], delete: [] });
	});

	it("takes the page of the same id before the page of the same name", () => {
		// The release swapped two pages' names: each must stay with its own id.
		const plan = planPageRefresh(
			[text("p1", "B", "one"), text("p2", "A", "two")],
			[text("p1", "A", "one"), text("p2", "B", "two")],
		);
		expect(plan.update.map(p => [p._id, p.name])).toEqual([["p1", "B"], ["p2", "A"]]);
		expect(plan.create).toEqual([]);
		expect(plan.delete).toEqual([]);
	});

	it("carries a renamed page's checkbox ticks with it", () => {
		const ticked = { flags: { stonetop: { checks: { 0: true } } } };
		const { update } = planPageRefresh(
			[text("same", "Renamed", "r", { flags: { stonetop: { baked: 1 } } })],
			[text("same", "Old name", "r", ticked)],
		);
		expect(update[0].flags).toEqual({ stonetop: { baked: 1, checks: { 0: true } } });
	});

	it("never joins pages of different types, since an update cannot change a page's type", () => {
		const plan = planPageRefresh(
			[{ _id: "s", name: "A", type: "location", system: { sections: [] } }],
			[text("w", "A", "old")],
		);
		expect(plan.update).toEqual([]);
		expect(plan.create.map(p => p._id)).toEqual(["s"]);
		expect(plan.delete).toEqual(["w"]);
	});

	it("joins two pages of one name in order, each world page used once", () => {
		const plan = planPageRefresh(
			[text("s1", "Notes", "one"), text("s2", "Notes", "two")],
			[text("w1", "Notes", "a"), text("w2", "Notes", "b")],
		);
		expect(plan.update.map(p => [p._id, p.text.content])).toEqual([["w1", "one"], ["w2", "two"]]);
		expect(plan.create).toEqual([]);
		expect(plan.delete).toEqual([]);
	});
});
