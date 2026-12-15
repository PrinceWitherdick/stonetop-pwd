import { describe, it, expect, beforeEach, vi } from "vitest";

// The managed journal update channel: the pass that runs on a GM's first load after every
// release and decides, per seeded entry, whether the newly shipped content can be rolled in.
//
// It used to resolve each entry's source with its own `fromUuid` and stamp each baseline with
// its own `setFlag`, which is two server round trips per entry across ~240 entries, on the
// awaited ready path, for the majority of releases that change no journal content at all.
// These tests pin the shape that fixed it: one bulk read, one bulk write, and a progress
// report per entry so the setup window can show a row for it.

vi.mock("../../module/locations/location-tooltips.js", () => ({ invalidateLocationSummaryIndex: vi.fn() }));

const {
	needsJournalSync, planJournalSync, applyJournalSync,
} = await import("../../module/hooks/SeedCompendiums.js");
const { managedHash } = await import("../../module/hooks/journal-sync-core.js");

const VERSION = "9.9.9";

/** The whole pass as a load runs it: compare, then write. */
async function syncJournals({ onProgress } = {}) {
	return applyJournalSync(await planJournalSync({ onProgress }));
}
const PACK = "stonetop-pwd.stonetop-journal";

let store;
let updateDocuments;

/**
 * One seeded world journal and the compendium entry it came from, agreeing on their content
 * so the pair is "pristine" unless a test says otherwise.
 */
function seeded(id, { content = `body of ${id}`, baseline = "stamped", source = `Compendium.${PACK}.JournalEntry.${id}` } = {}) {
	const pages = [{ _id: `p-${id}`, name: id, type: "text", text: { content } }];
	// The real baseline of this entry's own content, so "pristine" means what it means in a
	// live world rather than whatever an invented number happens to compare against.
	const hash = managedHash({ pages });
	return {
		id,
		name: id,
		uuid: `JournalEntry.${id}`,
		pages,
		_stats: { compendiumSource: source },
		toObject: () => ({ name: id, pages: structuredClone(pages) }),
		getFlag: vi.fn(() => (baseline === "none" ? undefined : { hash, version: "0.0.0" })),
		setFlag: vi.fn(async () => {}),
	};
}

/** The compendium side of the pair, keyed the way the pack's own documents are. */
function shipped(id, { content = `body of ${id}` } = {}) {
	const pages = [{ _id: `p-${id}`, name: id, type: "text", text: { content } }];
	return {
		uuid: `Compendium.${PACK}.JournalEntry.${id}`,
		toObject: () => ({ name: id, pages: structuredClone(pages) }),
	};
}

function harness({ journals = [], packDocs = [], settings = {}, hasPack = true } = {}) {
	store = { seedingComplete: true, journalSyncVersion: "0.0.1", ...settings };
	updateDocuments = vi.fn(async () => []);

	global.game = {
		user: { isGM: true },
		system: { id: "stonetop-pwd", version: VERSION },
		journal: journals,
		settings: {
			get: (_ns, key) => store[key],
			set: async (_ns, key, value) => { store[key] = value; },
		},
		packs: { get: (id) => (hasPack && id === PACK ? { getDocuments: async () => packDocs } : undefined) },
	};
	global.JournalEntry = { updateDocuments };
	global.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	global.fromUuid = vi.fn(async () => null);
}

beforeEach(() => {
	vi.clearAllMocks();
	harness();
});

describe("needsJournalSync", () => {
	it("is owed on the first load after a version bump", () => {
		expect(needsJournalSync()).toBe(true);
	});

	it("is settled once this version has been synced", () => {
		harness({ settings: { journalSyncVersion: VERSION } });
		expect(needsJournalSync()).toBe(false);
	});

	// A fresh world goes through the seed path, which stamps the sync's version on its way out.
	it("has nothing to do until the world has been seeded", () => {
		harness({ settings: { seedingComplete: false } });
		expect(needsJournalSync()).toBe(false);
	});

	it("is a GM job", () => {
		harness();
		global.game.user.isGM = false;
		expect(needsJournalSync()).toBe(false);
	});

	// Two GMs loading after the same release would each plan against the old pages and write
	// over each other, so only the one core names as active runs it.
	it("is a job for one GM", () => {
		harness();
		global.game.users = { activeGM: { isSelf: false } };
		expect(needsJournalSync()).toBe(false);
		global.game.users.activeGM.isSelf = true;
		expect(needsJournalSync()).toBe(true);
	});
});

describe("the version sync, compare then write", () => {
	it("reads the whole pack once instead of resolving each entry on its own", async () => {
		const journals = [seeded("a"), seeded("b"), seeded("c")];
		harness({ journals, packDocs: [shipped("a"), shipped("b"), shipped("c")] });

		await syncJournals();

		expect(global.fromUuid).not.toHaveBeenCalled();
	});

	it("stamps every unchanged baseline in one write", async () => {
		const journals = [seeded("a"), seeded("b"), seeded("c")];
		harness({ journals, packDocs: [shipped("a"), shipped("b"), shipped("c")] });

		await syncJournals();

		expect(updateDocuments).toHaveBeenCalledTimes(1);
		expect(updateDocuments.mock.calls[0][0]).toHaveLength(3);
		for (const entry of journals) expect(entry.setFlag).not.toHaveBeenCalled();
	});

	// A dotted key, not a nested `flags` object: the write has to merge alongside the reader
	// state that lives in `flags.stonetop.checks`, exactly as setFlag did.
	it("writes the baseline as a merging flag update", async () => {
		harness({ journals: [seeded("a")], packDocs: [shipped("a")] });

		await syncJournals();

		expect(updateDocuments.mock.calls[0][0][0]).toEqual({
			_id: "a",
			"flags.stonetop-pwd.journalSync": { hash: expect.anything(), version: VERSION, shipped: expect.any(String), name: "a" },
		});
	});

	it("marks the version done so the next load skips the pass", async () => {
		harness({ journals: [seeded("a")], packDocs: [shipped("a")] });

		await syncJournals();

		expect(store.journalSyncVersion).toBe(VERSION);
	});

	// Same contract every other seed here keeps: a failed write leaves the version unstamped so
	// the next load retries the whole pass, rather than recording work that never landed.
	it("leaves the version unstamped when the bulk write fails", async () => {
		harness({ journals: [seeded("a")], packDocs: [shipped("a")] });
		updateDocuments.mockRejectedValue(new Error("no"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		await syncJournals();

		expect(store.journalSyncVersion).toBe("0.0.1");
	});

	// The caller shows a row for this pass. Swallowing the failure would tick that row off
	// green over a write that never landed, so the outcome has to come back out.
	it("reports the failed write to its caller", async () => {
		harness({ journals: [seeded("a")], packDocs: [shipped("a")] });
		updateDocuments.mockRejectedValue(new Error("no"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		await expect(syncJournals()).resolves.toMatchObject({ stamped: false });
	});

	it("reports success when the stamps land", async () => {
		harness({ journals: [seeded("a")], packDocs: [shipped("a")] });

		await expect(syncJournals()).resolves.toMatchObject({ stamped: true });
	});

	// Prefetching the pack and batching the stamps took every await out of the common path,
	// which is the point of both. Without an explicit yield the loop would hold the main thread
	// from the first entry to the last and the row it feeds could never draw a frame.
	it("hands the thread back mid-pass so its progress row can draw", async () => {
		harness({
			journals: [seeded("a"), seeded("b"), seeded("c")],
			packDocs: [shipped("a"), shipped("b"), shipped("c")],
		});
		// Make every iteration look like it held the thread for a full slice.
		let clock = 0;
		vi.spyOn(globalThis.performance, "now").mockImplementation(() => (clock += 1000));
		const timeout = vi.spyOn(globalThis, "setTimeout");

		await syncJournals();

		expect(timeout).toHaveBeenCalled();
		vi.restoreAllMocks();
	});

	it("falls back to resolving one entry when the pack cannot be read", async () => {
		harness({ journals: [seeded("a")], hasPack: false });
		global.fromUuid.mockResolvedValue(shipped("a"));

		await syncJournals();

		expect(global.fromUuid).toHaveBeenCalledWith(`Compendium.${PACK}.JournalEntry.a`);
		expect(updateDocuments).toHaveBeenCalledTimes(1);
	});

	// A world seeded under an older system id stamps its sources with that id. The pack is
	// matched on the package-id-free tail so those entries still find their source.
	it("matches an entry seeded under an older system id", async () => {
		const entry = seeded("a", { source: "Compendium.stonetop_pwd.stonetop-journal.JournalEntry.a" });
		harness({ journals: [entry], packDocs: [shipped("a")] });

		await syncJournals();

		expect(global.fromUuid).not.toHaveBeenCalled();
		expect(updateDocuments).toHaveBeenCalledTimes(1);
	});

	it("reports a fraction per entry so the setup window can show a row", async () => {
		harness({ journals: [seeded("a"), seeded("b")], packDocs: [shipped("a"), shipped("b")] });
		const seen = [];

		await syncJournals({ onProgress: p => seen.push(p) });

		expect(seen.map(p => p.fraction)).toEqual([0.5, 1]);
		expect(seen[0].detail).toBe("Checking 1 of 2");
	});

	it("leaves a journal the GM has edited alone", async () => {
		const entry = seeded("a", { content: "the GM's own words" });
		// A baseline recording content that is no longer what the entry holds: the GM typed
		// into it since we last wrote it.
		entry.getFlag = vi.fn(() => ({ hash: "not-the-current-content", version: "0.0.0" }));
		harness({ journals: [entry], packDocs: [shipped("a")] });

		await syncJournals();

		// The only write is the note of what it was compared with, beside its baseline: never its
		// pages, and never the baseline itself, so it still reads as edited next time.
		expect(updateDocuments).toHaveBeenCalledTimes(1);
		const [writes] = updateDocuments.mock.calls[0];
		expect(writes).toEqual([{ _id: "a", "flags.stonetop-pwd.journalSync.kept": { base: "not-the-current-content", shipped: expect.any(String) } }]);
		expect(entry.setFlag).not.toHaveBeenCalled();
		expect(global.ui.notifications.info).toHaveBeenCalledWith(expect.stringContaining("kept your edits"));
	});

	// Code review 2026-10-31: the baseline of an edited entry never moves, so comparing the new
	// release with it named the entry again on every release after the one that changed it.
	it("names an edited journal once per change to what ships, not on every release after", async () => {
		const entry = seeded("a", { content: "the GM's own words" });
		const flag = { hash: "what we last wrote", version: "0.0.0" };
		entry.getFlag = vi.fn(() => flag);
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		const first = await planJournalSync();
		expect(first.keptEdits).toEqual(["a"]);
		// The next release ships the same new wording: land the kept stamp as Foundry would.
		flag.kept = first.stamps[0]["flags.stonetop-pwd.journalSync.kept"];
		store.journalSyncVersion = "0.0.1";
		const second = await planJournalSync();
		expect(second.keptEdits).toEqual([]);
		expect(second.stamps).toEqual([]);
		expect(flag.hash).toBe("what we last wrote");

		// And a release that changes it again names it again.
		harness({ journals: [entry], packDocs: [shipped("a", { content: "newer wording" })] });
		expect((await planJournalSync()).keptEdits).toEqual(["a"]);
	});

	it("ignores a kept stamp left over from under an earlier baseline", async () => {
		const entry = seeded("a", { content: "the GM's own words" });
		const shippedHash = managedHash({ pages: [{ _id: "p-a", name: "a", type: "text", text: { content: "new wording" } }] });
		entry.getFlag = vi.fn(() => ({ hash: "what we last wrote", version: "0.0.0", kept: { base: "an older baseline", shipped: shippedHash } }));
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		expect((await planJournalSync()).keptEdits).toEqual(["a"]);
	});

	// The every-release toast: an edited entry whose shipped content has not moved since we last
	// wrote it is missing nothing, so there is nothing to tell the GM.
	it("says nothing about an edited journal whose shipped content is unchanged", async () => {
		const entry = seeded("a", { content: "the GM's own words" });
		const original = managedHash({ pages: [{ _id: "p-a", name: "a", type: "text", text: { content: "body of a" } }] });
		entry.getFlag = vi.fn(() => ({ hash: original, version: "0.0.0" }));
		harness({ journals: [entry], packDocs: [shipped("a")] });

		await syncJournals();

		expect(global.ui.notifications.info).not.toHaveBeenCalled();
		expect(store.journalSyncVersion).toBe(VERSION);
	});

	// Core's Duplicate keeps the compendium source and adds `_stats.duplicateSource`. An untouched
	// copy would otherwise be refreshed like the seeded one and renamed back to the shipped name.
	it("leaves a GM's duplicate of a seeded journal alone", async () => {
		const original = seeded("a");
		const copy = Object.assign(seeded("a"), { id: "a2", name: "a (Copy)", uuid: "JournalEntry.a2" });
		copy._stats.duplicateSource = "JournalEntry.a";
		harness({ journals: [original, copy], packDocs: [shipped("a", { content: "new wording" })] });

		const plan = await planJournalSync();

		expect(plan.refresh.map(r => r.entry)).toEqual([original]);
		expect(plan.stamps).toEqual([]);
	});

	it("ignores journals that did not come from our compendium", async () => {
		const foreign = seeded("x", { source: "Compendium.other-system.stuff.JournalEntry.x" });
		harness({ journals: [foreign], packDocs: [] });

		await syncJournals();

		expect(updateDocuments).not.toHaveBeenCalled();
		expect(store.journalSyncVersion).toBe(VERSION);
	});
});

// The read-only half, which the setup window opens on. It has to be read-only for real: it runs
// before anything decides whether to tell the GM about the update.
describe("planJournalSync", () => {
	it("has nothing to refresh when the release changed no journals", async () => {
		harness({ journals: [seeded("a"), seeded("b")], packDocs: [shipped("a"), shipped("b")] });

		const plan = await planJournalSync();

		expect(plan.refresh).toEqual([]);
		expect(plan.stamps).toHaveLength(2);
		expect(plan.version).toBe(VERSION);
	});

	it("lists an untouched journal whose shipped content changed", async () => {
		const journals = [seeded("a"), seeded("b")];
		harness({ journals, packDocs: [shipped("a", { content: "new wording" }), shipped("b")] });

		const plan = await planJournalSync();

		expect(plan.refresh.map(r => r.entry)).toEqual([journals[0]]);
		expect(plan.stamps).toHaveLength(1);
	});

	it("names an edited journal only when its shipped content moved on", async () => {
		const entry = seeded("a", { content: "the GM's own words" });
		entry.getFlag = vi.fn(() => ({ hash: "what we last wrote", version: "0.0.0" }));
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		const plan = await planJournalSync();

		expect(plan.refresh).toEqual([]);
		expect(plan.keptEdits).toEqual(["a"]);
	});

	it("writes nothing", async () => {
		const journals = [seeded("a")];
		harness({ journals, packDocs: [shipped("a", { content: "new wording" })] });

		await planJournalSync();

		expect(updateDocuments).not.toHaveBeenCalled();
		expect(journals[0].setFlag).not.toHaveBeenCalled();
		expect(store.journalSyncVersion).toBe("0.0.1");
		expect(global.ui.notifications.info).not.toHaveBeenCalled();
	});

	it("is null once this version is synced", async () => {
		harness({ settings: { journalSyncVersion: VERSION } });
		await expect(planJournalSync()).resolves.toBeNull();
	});

	// Seeded before baselines existed and different from what ships: left alone like an edit,
	// but with no baseline there is no telling whether this version changed it, so it must not
	// be announced as "also changed" on every release.
	// A refresh whose pages landed but whose stamp did not leaves a baseline that no longer
	// matches. The entry holds exactly what ships, so there is no edit to keep: it is stamped
	// afresh rather than frozen out of the channel as an edit.
	it("takes back an entry whose refresh landed unstamped", async () => {
		const entry = seeded("a", { content: "new wording" });
		entry.getFlag = vi.fn(() => ({ hash: "the content before the refresh", version: "0.0.0" }));
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		const plan = await planJournalSync();

		expect(plan.keptEdits).toEqual([]);
		expect(plan.refresh).toEqual([]);
		expect(plan.stamps).toEqual([{ _id: "a", "flags.stonetop-pwd.journalSync": expect.objectContaining({ hash: managedHash(entry.toObject()) }) }]);
	});

	it("renames an entry the release renamed, even when its content is unchanged", async () => {
		const entry = seeded("a");
		entry.getFlag = vi.fn(() => ({ hash: managedHash(entry.toObject()), version: "0.0.0", name: "a" }));
		const source = shipped("a");
		const renamed = { ...source, toObject: () => ({ ...source.toObject(), name: "Aye" }) };
		harness({ journals: [entry], packDocs: [renamed] });

		expect((await planJournalSync()).refresh.map(r => r.entry)).toEqual([entry]);
	});

	// The entry's own name is no evidence of a release rename: it may be the GM's.
	it("leaves an entry the GM renamed alone while what ships is unchanged", async () => {
		const entry = Object.assign(seeded("a"), { name: "Our village" });
		entry.getFlag = vi.fn(() => ({ hash: managedHash(entry.toObject()), version: "0.0.0", name: "a" }));
		harness({ journals: [entry], packDocs: [shipped("a")] });

		const plan = await planJournalSync();

		expect(plan.refresh).toEqual([]);
		expect(plan.stamps).toHaveLength(1);
	});

	it("keeps a differing entry with no baseline out of the kept-edits list", async () => {
		const entry = seeded("a", { content: "the GM's own words", baseline: "none" });
		harness({ journals: [entry], packDocs: [shipped("a")] });

		const plan = await planJournalSync();

		expect(plan.keptEdits).toEqual([]);
		expect(plan.legacyEdits).toEqual(["a"]);
		expect(plan.refresh).toEqual([]);
	});
});

// The writing half, on entries whose shipped content changed.
describe("applyJournalSync", () => {
	/** A pristine seeded entry that can have its pages rewritten. */
	function refreshable(id, { failWith = null } = {}) {
		const entry = seeded(id);
		const write = () => vi.fn(async () => {
			if (failWith) throw failWith;
			return [];
		});
		entry.createEmbeddedDocuments = write();
		entry.updateEmbeddedDocuments = write();
		entry.deleteEmbeddedDocuments = write();
		entry.update = vi.fn(async () => {});
		return entry;
	}

	const page = (id, name, content) => ({ _id: id, name, type: "text", text: { content } });

	/**
	 * A pristine seeded entry of several pages whose writes land on its own pages and flags, as
	 * Foundry's would: created pages go at the end of the array, and `failOn` makes one kind
	 * of write throw, once. `writes` records the order the writes came in.
	 */
	function liveEntry(id, pages, { failOn = null, flag = {} } = {}) {
		let source = structuredClone(pages);
		const flags = { journalSync: { hash: managedHash({ pages: source }), version: "0.0.0", ...flag } };
		const writes = [];
		const write = (op, apply) => vi.fn(async (_type, data) => {
			writes.push(op);
			if (failOn === op) { failOn = null; throw new Error(`${op} refused`); }
			apply(structuredClone(data));
			return data;
		});
		const entry = {
			id, name: id, uuid: `JournalEntry.${id}`, writes,
			_stats: { compendiumSource: `Compendium.${PACK}.JournalEntry.${id}` },
			get pages() { return source; },
			toObject: () => ({ name: id, pages: structuredClone(source) }),
			getFlag: vi.fn((_scope, key) => structuredClone(flags[key])),
			setFlag: vi.fn(async (_scope, key, value) => { flags[key] = structuredClone(value); }),
			update: vi.fn(async (data) => {
				if ("name" in data) {
					writes.push("rename");
					if (failOn === "rename") { failOn = null; throw new Error("rename refused"); }
					entry.name = data.name;
				}
				for (const [key, value] of Object.entries(data)) {
					const flag = key.match(/^flags\.stonetop-pwd\.journalSync\.(\w+)$/);
					if (flag) flags.journalSync[flag[1]] = value;
				}
			}),
			createEmbeddedDocuments: write("create", docs => source.push(...docs)),
			updateEmbeddedDocuments: write("update", changes => {
				for (const change of changes) Object.assign(source.find(p => p._id === change._id), change);
			}),
			deleteEmbeddedDocuments: write("delete", ids => { source = source.filter(p => !ids.includes(p._id)); }),
		};
		return entry;
	}

	function shippedPages(id, pages, name = id) {
		return { uuid: `Compendium.${PACK}.JournalEntry.${id}`, toObject: () => ({ name, pages: structuredClone(pages) }) };
	}

	/** The next release's first load, over the same world. */
	function nextLoad() {
		store.journalSyncVersion = "0.0.1";
		return planJournalSync();
	}

	beforeEach(() => {
		let n = 0;
		global.foundry = { utils: { randomID: () => `fresh${++n}` } };
	});

	it("refreshes an untouched entry and records the version", async () => {
		const entry = refreshable("a");
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		const result = await syncJournals();

		expect(result).toEqual({ stamped: true, updated: ["a"], failed: [] });
		expect(entry.updateEmbeddedDocuments).toHaveBeenCalled();
		expect(entry.createEmbeddedDocuments).not.toHaveBeenCalled();
		expect(store.journalSyncVersion).toBe(VERSION);
	});

	it("creates an added page under its shipped id before deleting a dropped one", async () => {
		const entry = liveEntry("a", [page("w1", "Kept", "old"), page("w2", "Dropped", "d")]);
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("s1", "Kept", "new"), page("s2", "Added", "n")])] });

		await syncJournals();

		expect(entry.writes).toEqual(["create", "update", "delete"]);
		expect(entry.createEmbeddedDocuments).toHaveBeenCalledWith("JournalEntryPage", [page("s2", "Added", "n")], { keepId: true });
		expect(entry.deleteEmbeddedDocuments).toHaveBeenCalledWith("JournalEntryPage", ["w2"]);
		expect(entry.pages.map(p => [p._id, p.text.content])).toEqual([["w1", "new"], ["s2", "n"]]);
	});

	it("gives a fresh id to an added page whose shipped id the entry already uses", async () => {
		const entry = liveEntry("a", [{ _id: "same", name: "A", type: "location", system: {} }]);
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("same", "A", "x")])] });

		await syncJournals();

		expect(entry.pages.map(p => [p._id, p.type])).toEqual([["fresh1", "text"]]);
	});

	it("keeps the id of a page the release renamed", async () => {
		const entry = liveEntry("a", [page("same", "Old name", "x")]);
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("same", "New name", "x2")])] });

		await syncJournals();

		expect(entry.pages.map(p => [p._id, p.name])).toEqual([["same", "New name"]]);
		expect(entry.writes).toEqual(["update"]);
	});

	// The pages all landed and the rename threw. The content is right, so without the name
	// stamped beside it the next load would only re-stamp the entry and never rename it.
	it("finishes a rename that failed after the pages landed", async () => {
		const entry = liveEntry("a", [page("w1", "A", "old")], { failOn: "rename" });
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("w1", "A", "new")], "Aye")] });
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(await syncJournals()).toMatchObject({ stamped: false, failed: ["a"] });
		expect(entry.name).toBe("a");

		const retry = await nextLoad();
		expect(retry.refresh.map(r => r.entry)).toEqual([entry]);
		expect(await applyJournalSync(retry)).toMatchObject({ stamped: true, updated: ["Aye"] });
		expect(entry.name).toBe("Aye");
		expect((await nextLoad()).refresh).toEqual([]);
	});

	// Code review 2026-12-14: the baseline was the shipped pages' fingerprint, which follows the
	// order of the pages array, but a refresh appends what it creates. A page added before an
	// existing one left the entry in another order than the baseline, and the next load took it
	// for a GM edit and never refreshed it again.
	it("stays pristine after a refresh that adds a page", async () => {
		const entry = liveEntry("a", [page("w1", "B", "b")]);
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("s0", "A", "a"), page("w1", "B", "b2")])] });

		await syncJournals();
		const next = await nextLoad();

		expect(entry.pages.map(p => p.name)).toEqual(["B", "A"]);
		expect(next.keptEdits).toEqual([]);
		expect(next.refresh).toEqual([]);
		expect(next.stamps).toEqual([expect.objectContaining({ _id: "a" })]);
	});

	// Two pages that swap places are updated where they stand, so the entry keeps its old order.
	it("stays pristine after a release that swaps two pages", async () => {
		const entry = liveEntry("a", [page("w1", "A", "a"), page("w2", "B", "b")]);
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("w2", "B", "b2"), page("w1", "A", "a2")])] });

		await syncJournals();
		const next = await nextLoad();

		expect(entry.pages.map(p => p.name)).toEqual(["A", "B"]);
		expect(next.keptEdits).toEqual([]);
		expect(next.refresh).toEqual([]);
		expect(next.stamps).toEqual([expect.objectContaining({ _id: "a" })]);
	});

	it("does not name an edited journal after a refresh left its pages in another order", async () => {
		const shippedNow = shippedPages("a", [page("s0", "A", "a"), page("w1", "B", "b2")]);
		const entry = liveEntry("a", [page("w1", "B", "b")]);
		harness({ journals: [entry], packDocs: [shippedNow] });
		await syncJournals();

		// The GM edits it; the next release ships the same content again.
		entry.pages[0].text.content = "the GM's own words";
		const next = await nextLoad();

		expect(next.keptEdits).toEqual([]);
		expect(next.refresh).toEqual([]);
	});

	// Code review 2026-12-14: a refresh is three writes, and one that failed after the first had
	// landed left the entry holding new pages beside old ones under its old baseline. The next
	// load took that for a GM edit and never refreshed it again.
	it("finishes a refresh that failed part-way", async () => {
		const entry = liveEntry("a", [page("w1", "Kept", "old"), page("w2", "Dropped", "d")], { failOn: "delete" });
		harness({ journals: [entry], packDocs: [shippedPages("a", [page("w1", "Kept", "new"), page("s2", "Added", "n")])] });
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(await syncJournals()).toEqual({ stamped: false, updated: [], failed: ["a"] });
		expect(entry.pages.map(p => p.name)).toEqual(["Kept", "Dropped", "Added"]);

		const retry = await nextLoad();
		expect(retry.keptEdits).toEqual([]);
		expect(retry.refresh.map(r => r.entry)).toEqual([entry]);

		expect(await applyJournalSync(retry)).toEqual({ stamped: true, updated: ["a"], failed: [] });
		expect(entry.pages.map(p => p.name)).toEqual(["Kept", "Added"]);
		expect((await nextLoad()).refresh).toEqual([]);
	});

	// A player's @UUID link to a page of "Death & the Undying" broke after a release changed that
	// page's text: the refresh used to recreate every page under a new id. Links and scene pins
	// name the page by id, and nothing can find and rewrite them, so the page itself must keep it.
	it("keeps the id of every page it still ships", async () => {
		const entry = refreshable("a");
		harness({ journals: [entry], packDocs: [shipped("a", { content: "new wording" })] });

		await syncJournals();

		expect(entry.updateEmbeddedDocuments).toHaveBeenCalledWith("JournalEntryPage",
			[expect.objectContaining({ _id: "p-a", text: { content: "new wording" } })], { recursive: false });
		expect(entry.deleteEmbeddedDocuments).not.toHaveBeenCalled();
	});

	// The entry still holds its old content under its old baseline, so it is still pristine and
	// a retry would pick it up. Recording the version would leave it stale until the next release.
	it("leaves the version unrecorded when a refresh throws, and does not call it an edit", async () => {
		const good = refreshable("a");
		const bad = refreshable("b", { failWith: new Error("no permission") });
		harness({
			journals: [good, bad],
			packDocs: [shipped("a", { content: "new a" }), shipped("b", { content: "new b" })],
		});
		vi.spyOn(console, "error").mockImplementation(() => {});

		const result = await syncJournals();

		expect(result).toEqual({ stamped: false, updated: ["a"], failed: ["b"] });
		expect(store.journalSyncVersion).toBe("0.0.1");
		const toast = global.ui.notifications.info.mock.calls.map(c => c[0]).join(" ");
		expect(toast).toContain("updated 1 journal");
		expect(toast).not.toContain("kept your edits");
	});

	it("reports progress per refreshed entry", async () => {
		harness({
			journals: [refreshable("a"), refreshable("b")],
			packDocs: [shipped("a", { content: "new a" }), shipped("b", { content: "new b" })],
		});
		const seen = [];

		await applyJournalSync(await planJournalSync(), { onProgress: p => seen.push(p) });

		expect(seen.map(p => p.fraction)).toEqual([0.5, 1]);
		expect(seen[1].detail).toBe("Updating b (2 of 2)");
	});

	// The update window already says what changed and what was kept.
	it("drops its toast when the caller's window says the same", async () => {
		harness({ journals: [refreshable("a")], packDocs: [shipped("a", { content: "new wording" })] });

		await applyJournalSync(await planJournalSync(), { notify: false });

		expect(global.ui.notifications.info).not.toHaveBeenCalled();
	});

	it("says nothing about an old entry with no baseline", async () => {
		const entry = seeded("a", { content: "the GM's own words", baseline: "none" });
		harness({ journals: [entry], packDocs: [shipped("a")] });

		await syncJournals();

		expect(global.ui.notifications.info).not.toHaveBeenCalled();
		expect(store.journalSyncVersion).toBe(VERSION);
	});
});
