import { compendiumRefTail, isOurCompendiumRef, systemLinkPattern } from "../migration/compat.js";
import { compendiumSourceOf } from "../utils/foundry-compat.js";

// Pure helpers for the "managed journal" update channel (see SeedCompendiums.js).
// Kept Foundry-free so the fingerprinting + link-remap logic is unit-testable: the
// seed/update hooks supply plain document data (`toObject()`), these decide what
// changed.
//
// The update model: each seeded world journal stores a fingerprint of the content
// we last wrote to it (`flags.stonetop-pwd.journalSync.hash`). On a version bump we
// recompute that fingerprint; if it still matches, the GM hasn't touched the entry
// and we may safely refresh it to the newly-shipped version. If it differs, the GM
// has edited it — we leave it alone. The fingerprint ignores page ids and key order, so
// cosmetic churn never reads as an edit. It does follow the order of the entry's pages array,
// which a refresh cannot rearrange, so the stamp is always taken of the entry as it stands and
// "has the release changed this entry?" is asked with managedContentHash, which ignores that
// order (journal-version-sync.test.js "stays pristine after a refresh that adds a page").

// Any @UUID into one of this system's compendiums, under ANY id this system has shipped
// under — prose written before an id rename still names the old one.
export const SYSTEM_LINK = systemLinkPattern();

// Build a rewriter that points a content string's compendium @UUID links at the
// world copies we seeded (`linkMap`: compendium-entry uuid → world-entry uuid).
// Links whose target we didn't seed aren't in the map and pass through unchanged.
//
// Lookup falls back to the package-id-free tail, so a link written under the old system
// id still resolves to a world copy stamped under the new one (and vice versa).
export function makeRewriter(linkMap) {
	const byTail = new Map();
	for (const [uuid, world] of linkMap ?? []) {
		const tail = compendiumRefTail(uuid);
		if (tail && !byTail.has(tail)) byTail.set(tail, world);
	}
	// `entry#heading`: the heading rides along onto the world copy's link (journal/section-anchors.js).
	const resolve = ref => {
		const [uuid, anchor] = ref.split("#");
		const world = linkMap.get(uuid) ?? byTail.get(compendiumRefTail(uuid));
		return world && anchor ? `${world}#${anchor}` : world;
	};

	// No `includes` pre-filter: SYSTEM_LINK already encodes the id alternation, and a
	// /g replace with no match returns the input string untouched. A second copy of the
	// id list here would be one more place to keep in step.
	return str => (typeof str === "string")
		? str.replace(SYSTEM_LINK, (m, uuid) => { const world = resolve(uuid); return world ? `@UUID[${world}]` : m; })
		: str;
}

// Rewrite every cross-link inside one page's plain data, in place, and return it.
// Structured "location" pages carry their links in system.sections (prose bodies,
// Q&A prompts/answers, and grouped Dangers headings/bodies); text pages in
// text.content. Other page types have no system links we manage.
export function remapPageData(page, rewrite) {
	if (page.type === "location") {
		for (const s of page.system?.sections ?? []) {
			if (typeof s.body === "string") s.body = rewrite(s.body);
			for (const p of s.pairs ?? []) { p.prompt = rewrite(p.prompt); p.answer = rewrite(p.answer); }
			for (const g of s.groups ?? []) { g.heading = rewrite(g.heading); g.body = rewrite(g.body); }
		}
	} else if (page.text?.content) {
		page.text.content = rewrite(page.text.content);
	}
	return page;
}

// Deterministic JSON: sort object keys recursively so two structurally-equal values
// always serialise identically (Foundry's `toObject()` key order isn't guaranteed).
export function stableStringify(value) {
	if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
	if (value && typeof value === "object") {
		return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
	}
	return JSON.stringify(value ?? null);
}

// The cyrb53 string hash's two 32-bit halves, `[h1, h2]`, for `seed` (0 unless given). The one
// copy of its core: hashString prints it as hex here, and the PDF reader's glyph tables key their
// shapes by it in base 36 (playbooks/pdf/outline-text.js#hashText). Both printings are stored, so
// this must never change.
export function cyrb53Halves(str, seed = 0) {
	let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
	for (let i = 0; i < str.length; i++) {
		const ch = str.charCodeAt(i);
		h1 = Math.imul(h1 ^ ch, 2654435761);
		h2 = Math.imul(h2 ^ ch, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return [h1, h2];
}

// cyrb53 string hash → 16-hex-char digest. For change-detection only (not security):
// fast, dependency-free, and stable across loads/platforms.
export function hashString(str) {
	const [h1, h2] = cyrb53Halves(str);
	return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

// A journal the GM duplicated from a seeded one. Core's Duplicate keeps the original's
// `_stats.compendiumSource` and adds `_stats.duplicateSource` naming the world original
// (ClientDocument#clone's addSource), so without this the copy reads as a seeded entry: an
// untouched one would be refreshed and renamed back to the shipped name. Seeding never clones a
// world journal, so no entry we made carries the mark.
// Guarded by journal-version-sync.test.js "leaves a GM's duplicate of a seeded journal alone".
export function isWorldDuplicate(entry) {
	return String(entry?._stats?.duplicateSource ?? "").startsWith("JournalEntry.");
}

// Whether the journal sync looks after a world entry at all: seeded from one of our packs, and not
// a GM's duplicate of one. The one test the sync (SeedCompendiums.js planJournalSync) and anything
// deferring to it (migration/bestiary-running.js) both ask, so they cannot drift apart. Takes a
// Document or its plain data.
export function isSyncedEntry(entry) {
	return isOurCompendiumRef(compendiumSourceOf(entry)) && !isWorldDuplicate(entry);
}

// Fingerprint the managed content of an entry (plain data from `toObject()`): each
// page's name, type, and body — text.content for text pages, the whole system data
// for structured pages. Deliberately ignores page ids, sort, ownership, and flags so
// only authored content drives the hash. Pass content already remapped to world
// links, so a seeded copy and the freshly-remapped shipped version compare equal.
export function managedHash(entryData) {
	return hashString(stableStringify(managedProjection(entryData)));
}

// managedHash with the pages taken in the order a reader sees them, for comparing two entries'
// content. A reader sees the pages in `sort` order, not in the order of the pages array, which
// a refresh cannot rearrange; pages of equal `sort` are taken in no particular order. A release
// that only reorders pages changes it, since that order is part of what ships.
//
// Stored as `journalSync.shipped` and `journalSync.kept.shipped`, so its format is frozen like
// managedHash's: changing it would read every stored one as a new release. managedHash cannot
// take this shape instead: every stamped baseline is one, and the Import Book Art macro compares
// against it, so changing it would read every pristine world entry as edited.
// Guarded by journal-sync-core.test.js "managedContentHash".
export function managedContentHash(entryData) {
	const pages = entryData.pages ?? [];
	const ranked = managedProjection(entryData)
		.map((page, i) => ({ sort: Number(pages[i]?.sort) || 0, key: stableStringify(page) }))
		.sort((a, b) => (a.sort - b.sort) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
	return hashString(stableStringify(ranked.map(r => r.key)));
}

function managedProjection(entryData) {
	return (entryData.pages ?? []).map(p => ({
		name: p.name,
		type: p.type,
		content: p.type === "text" ? (p.text?.content ?? "") : withoutBlankAddedFields(p.type, p.system),
	}));
}

// Page fields added to a page model after worlds were stamped. A world page's data holds every
// field of its model, so one added later appears on it blank, and a stamp taken before it existed
// would no longer match: the page would read as GM-edited and never be refreshed again. Left out
// of the projection while blank, so every earlier stamp still matches; once one holds content it
// counts like any other field. Append only: dropping one changes the hash of every page holding it.
// Guarded by journal-sync-core.test.js "a page field added later".
export const ADDED_PAGE_FIELDS = Object.freeze({
	bestiary: Object.freeze(["running"]),
});

function withoutBlankAddedFields(type, system) {
	const added = ADDED_PAGE_FIELDS[type];
	if (!added || !system || typeof system !== "object") return system ?? null;
	if (!added.some(key => key in system && !system[key])) return system;
	const kept = { ...system };
	for (const key of added) if (key in kept && !kept[key]) delete kept[key];
	return kept;
}

// Reader state that must survive a content refresh. Checkbox ticks
// (journal-checkboxes.js) live in `flags.stonetop.checks`, and managedHash
// deliberately ignores flags — so a content-pristine entry still gets refreshed to
// the newly-shipped version, but without this its readers' ticked boxes would be
// wiped when the old pages are replaced. Carry that state from the old pages onto
// the matching new page, joined by name (page names are unique within an entry —
// the same join key the seeder uses). Only `checks` is copied, so the shipped
// page's own (baked) flags are left intact. Returns new page objects (inputs are
// not mutated).
export function carryOverPageState(newPages, oldPages) {
	const checksByName = new Map();
	for (const p of oldPages ?? []) {
		const checks = checksOf(p);
		if (checks) checksByName.set(p.name, checks);
	}
	if (!checksByName.size) return newPages ?? [];
	return (newPages ?? []).map(p => withChecks(p, checksByName.get(p.name)));
}

/** A page's checkbox ticks, or null when it has none. */
function checksOf(page) {
	const checks = page?.flags?.stonetop?.checks;
	return checks && typeof checks === "object" && Object.keys(checks).length ? checks : null;
}

/** `page` holding `checks` as its ticks, or `page` itself when there are none to give it. */
function withChecks(page, checks) {
	if (!checks) return page;
	return {
		...page,
		flags: {
			...(page.flags ?? {}),
			stonetop: { ...(page.flags?.stonetop ?? {}), checks: { ...checks } },
		},
	};
}

// How a content refresh turns an entry's pages into the shipped ones without giving any page
// that survives a new id. A page's id is in every link to it (`@UUID[JournalEntry.<e>.
// JournalEntryPage.<p>]`) and in every scene pin on it, and none of those can be found and
// rewritten from here, so a refresh that recreated the pages broke them all.
//
// Each shipped page is joined to a world page of its type and becomes an update to it, under the
// world page's id. The join takes the page of the same id first: the one a fresh seed made from
// it, whatever the release has since renamed it to. Then the page of the same name, for worlds
// whose pages an older refresh gave fresh ids. Type is part of both because a page's type is not
// something an update may change. A shipped page with no partner is created under its own
// shipped id when the entry has no page by that id, otherwise with none; a world page with no
// partner is deleted.
//
// Updates leave out `type` (equal by the join), `_stats` (the server's) and `ownership`: who
// may see a page is the GM's call, not authored content, and managedHash does not read it.
// The cost: a release cannot hide a page it still ships, since a GM's reveal and a shipped
// change look the same from here. A newly created page does take its shipped ownership.
// An update takes its partner's checkbox ticks, which is what carries them across a rename;
// `newPages` are expected to carry what a name join finds already (carryOverPageState).
//
// Kept pages stay where they are in the entry's pages array and created ones go at its end,
// so the result's array order can differ from the shipped one; see managedContentHash.
// Guarded by journal-sync-core.test.js "planPageRefresh".
export function planPageRefresh(newPages, oldPages) {
	const shipped = newPages ?? [];
	const unmatched = [...(oldPages ?? [])];
	const taken = new Set(unmatched.map(p => p._id));
	const partners = new Map();
	const join = (same) => shipped.forEach((page, i) => {
		if (partners.has(i)) return;
		const at = unmatched.findIndex(old => old.type === page.type && same(old, page));
		if (at >= 0) partners.set(i, unmatched.splice(at, 1)[0]);
	});
	join((old, page) => !!page._id && old._id === page._id);
	join((old, page) => old.name === page.name);

	const update = [], create = [];
	shipped.forEach((page, i) => {
		const old = partners.get(i);
		if (old) {
			const { _id, _stats, type, ownership, ...content } = withChecks(page, checksOf(old));
			update.push({ ...content, _id: old._id });
			return;
		}
		const { _id, ...rest } = page;
		if (_id && !taken.has(_id)) { taken.add(_id); create.push({ ...rest, _id }); }
		else create.push(rest);
	});
	return { update, create, delete: unmatched.map(p => p._id) };
}

// Plan the `_stats.compendiumSource` re-stamp for world journals that arrived without
// Foundry's import stamp (see SeedCompendiums.restampSeededJournalSources). Given the
// world's journals, the source pack's index rows, and the pack collection id, return the
// `updateDocuments` payloads that point each un-stamped copy of our content back at its
// pack source.
//
// An entry qualifies when it (a) has no source stamp yet, and (b) carries our baked
// `flags.stonetop` marker — i.e. it's our content that lost the stamp, not a GM's own
// journal. It's matched to its pack source by preserved id (what a raw pack-documents-
// into-world copy produces) and, failing that, by entry name — but ONLY when that name is
// unique in the pack. The merged journal pack has duplicate entry names ("Fomoraij" and
// "The Crombil" each live in two trees), so a duplicated name can't identify a single
// source; stamping by it could point the entry at the wrong tree, which the managed update
// channel would then overwrite with the wrong content. Such names are left unstamped (the
// id match still covers the preserved-id copies these entries normally arrive as).
export function planSourceRestamp(journals, packIndex, collection) {
	const uuidById = new Map();
	const uuidByName = new Map();
	const ambiguousNames = new Set();
	for (const row of packIndex ?? []) {
		const uuid = `Compendium.${collection}.JournalEntry.${row._id}`;
		uuidById.set(row._id, uuid);
		if (uuidByName.has(row.name)) ambiguousNames.add(row.name); // seen twice -> not a unique key
		else uuidByName.set(row.name, uuid);
	}
	const updates = [];
	for (const entry of journals ?? []) {
		if (entry._stats?.compendiumSource || entry.flags?.core?.sourceId) continue; // already stamped
		if (!entry.flags?.stonetop) continue;                                        // not our content
		const id = entry.id ?? entry._id;
		const byName = ambiguousNames.has(entry.name) ? undefined : uuidByName.get(entry.name);
		const uuid = uuidById.get(id) ?? byName;
		if (uuid) updates.push({ _id: id, "_stats.compendiumSource": uuid });
	}
	return updates;
}
