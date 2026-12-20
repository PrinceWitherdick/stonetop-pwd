// A board's Scene kept in step with its map: who may go to it, what it is called, which page it
// shows, and the one press that takes a reader there. scene-board.js, against stand-ins for core's
// documents that answer ownership the way core does (`getUserLevel`, INHERIT deferring to the parent).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	boardForScene, boardSceneOwnership, canGoToScene, ownershipKey, pinScenesToPage, sceneDataFor,
	sceneOwnershipUpdate, sceneSync, sceneToShow, showBoardOnScene, syncScenes,
} from "../../module/scene/scene-board.js";
import { ensureFirstMapPage } from "../../module/relmap/relmap-doc.js";

const MODULE = "stonetop-pwd";
const LEVELS = { INHERIT: -1, NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };

const gm = { id: "gm", isGM: true };
const ann = { id: "ann", isGM: false };
const bob = { id: "bob", isGM: false };

/** Everybody in the world, as core's collection answers: iterable, `find`, `filter`, `activeGM`. */
function usersWith(list, activeGM = list.find(user => user.isGM && user.active !== false) ?? null) {
	return Object.assign([...list], { activeGM });
}

/** A document that answers ownership as core's `getUserLevel` and `testUserPermission` do. */
function owned(fields) {
	const doc = {
		ownership: { default: LEVELS.NONE },
		parent: null,
		...fields,
		getUserLevel(user) {
			const level = doc.ownership?.[user.id] ?? doc.ownership?.default ?? LEVELS.NONE;
			if (level !== LEVELS.INHERIT) return level;
			return doc.parent ? doc.parent.getUserLevel(user) : LEVELS.NONE;
		},
		testUserPermission(user, permission) {
			const level = user?.isGM ? LEVELS.OWNER : doc.getUserLevel(user);
			return level >= LEVELS[permission];
		},
		getFlag(scope, key) { return doc.flags?.[scope]?.[key]; },
		get isOwner() { return doc.testUserPermission(globalThis.game.user, "OWNER"); },
	};
	return doc;
}

/** A map: an entry owned by the table, with its boards. */
function mapWith({ id = "E1", name = "The Vale", pages = [], legacy = null, ownership = { default: LEVELS.OWNER } } = {}) {
	const entry = owned({
		id,
		name,
		ownership,
		flags: { [MODULE]: { relationshipMap: legacy ?? { version: 2 } } },
		pages: null,
	});
	const made = pages.map(page => owned({
		parent: entry,
		sort: 0,
		ownership: { default: LEVELS.INHERIT },
		flags: { [MODULE]: { relationshipMap: { nodes: {}, edges: {} } } },
		...page,
	}));
	entry.pages = {
		contents: made,
		get: pageId => entry.pages.contents.find(page => page.id === pageId) ?? null,
	};
	return entry;
}

/** A Scene, as core's: its flag, ownership, whether it is up or active, and the writes made to it. */
function sceneWith({
	id = "S1", name = "The Vale: Court", board = {}, ownership = { default: LEVELS.LIMITED, gm: LEVELS.OWNER },
	visible = true, active = false, isView = false, canModify = true,
} = {}) {
	const scene = {
		id, name, active, isView, visible,
		ownership: { ...ownership },
		flags: { [MODULE]: { board: { entry: "E1", page: "P1", ...board } } },
		updates: [],
		canUserModify: vi.fn(() => canModify),
		getFlag(scope, key) { return scene.flags?.[scope]?.[key]; },
		// Core's merge: a dotted key writes one leaf, and `ownership` merges into what is there.
		update: vi.fn(async patch => {
			scene.updates.push(patch);
			for (const [path, value] of Object.entries(patch)) {
				if (path === "ownership") { Object.assign(scene.ownership, value); continue; }
				const parts = path.split(".");
				const leaf = parts.pop();
				let at = scene;
				for (const part of parts) at = at[part] ??= {};
				at[leaf] = value;
			}
			return scene;
		}),
		view: vi.fn(async () => scene),
	};
	return scene;
}

let notified;

beforeEach(() => {
	notified = [];
	globalThis.ui = {
		notifications: {
			info: message => notified.push(["info", message]),
			warn: message => notified.push(["warn", message]),
			error: message => notified.push(["error", message]),
		},
	};
	globalThis.game.user = gm;
	globalThis.game.users = usersWith([gm, ann, bob]);
	globalThis.game.scenes = { contents: [] };
	globalThis.game.journal = { get: () => null, contents: [] };
	globalThis.game.settings = { get: () => false };
});

afterEach(() => {
	for (const key of ["user", "users", "scenes", "journal", "settings"]) delete globalThis.game[key];
	delete globalThis.Scene;
	vi.restoreAllMocks();
});

const said = key => globalThis.game.i18n.localize(key);

// ── Who may go to a board's Scene ───────────────────────────────────────────────────────────────

describe("who may go to a board's Scene", () => {
	it("is the whole table for a board the table may see", () => {
		const entry = mapWith({ pages: [{ id: "P1", name: "Court" }] });
		expect(boardSceneOwnership(entry.pages.get("P1"), [gm, ann, bob])).toEqual({ default: LEVELS.LIMITED });
	});

	// A new board is born hidden, with its maker's own grant (relmap-doc.js `mapPageData`).
	it("is nobody but the maker for a board still hidden", () => {
		const entry = mapWith({ pages: [{ id: "P1", ownership: { default: LEVELS.NONE, ann: LEVELS.OWNER } }] });
		expect(boardSceneOwnership(entry.pages.get("P1"), [gm, ann, bob])).toEqual({ default: LEVELS.NONE, ann: LEVELS.LIMITED });
	});

	it("keeps out a player the board keeps out, and leaves the GM's key alone", () => {
		const entry = mapWith({ pages: [{ id: "P1", ownership: { default: LEVELS.INHERIT, bob: LEVELS.NONE, gm: LEVELS.NONE } }] });
		expect(boardSceneOwnership(entry.pages.get("P1"), [gm, ann, bob])).toEqual({ default: LEVELS.LIMITED, bob: LEVELS.NONE });
	});

	// A board inherits who may see it from its map: a map only some may open has a Scene only they find.
	it("follows the map's own ownership where the board inherits it", () => {
		const entry = mapWith({
			ownership: { default: LEVELS.LIMITED, ann: LEVELS.OWNER },
			pages: [{ id: "P1" }],
		});
		expect(boardSceneOwnership(entry.pages.get("P1"), [gm, ann, bob])).toEqual({ default: LEVELS.NONE, ann: LEVELS.LIMITED });
	});

	it("reads a version 1 map's ownership off the entry", () => {
		const entry = mapWith({ legacy: { version: 1, nodes: {} } });
		expect(boardSceneOwnership(entry, [gm, ann])).toEqual({ default: LEVELS.LIMITED });
	});

	it("makes the Scene with that ownership, and a record of it", () => {
		const entry = mapWith({ pages: [{ id: "P1", name: "Court", ownership: { default: LEVELS.NONE, ann: LEVELS.OWNER } }] });
		const data = sceneDataFor(entry, entry.pages.get("P1"));
		expect(data.ownership).toEqual({ default: LEVELS.NONE, ann: LEVELS.LIMITED });
		expect(data.flags[MODULE].board.shared).toBe(ownershipKey(data.ownership));
		expect(data.padding).toBe(0.5);
	});
});

describe("the record of what the module wrote", () => {
	it("leaves out GMs' keys and keys that only repeat the default", () => {
		const users = [gm, ann, bob];
		expect(ownershipKey({ default: 1, gm: 3, ann: 1, bob: 0 }, users)).toBe("1|bob:0");
		expect(ownershipKey({ default: 1 }, users)).toBe(ownershipKey({ default: 1, gm: 3, ann: 1 }, users));
		expect(ownershipKey({ default: 0, bob: 1, ann: 1 }, users)).toBe("0|ann:1|bob:1");
	});
});

describe("keeping a Scene's ownership in step with its board", () => {
	const users = [gm, ann, bob];
	const hidden = () => mapWith({ pages: [{ id: "P1", ownership: { default: LEVELS.NONE, ann: LEVELS.OWNER } }] });

	it("does nothing where it is already in step", () => {
		const entry = mapWith({ pages: [{ id: "P1" }] });
		const scene = sceneWith({ board: { shared: "1" } });
		expect(sceneOwnershipUpdate(scene, entry.pages.get("P1"), users)).toBeNull();
	});

	it("shuts the Scene when its board is hidden, spelling out every key the board no longer needs", () => {
		const entry = hidden();
		const scene = sceneWith({ ownership: { default: LEVELS.LIMITED, gm: LEVELS.OWNER, bob: LEVELS.NONE }, board: { shared: "1|bob:0" } });
		const update = sceneOwnershipUpdate(scene, entry.pages.get("P1"), users);
		// Bob's key is written back to the new default, since an ownership update merges.
		expect(update.ownership).toEqual({ default: LEVELS.NONE, ann: LEVELS.LIMITED, bob: LEVELS.NONE });
		expect(update.shared).toBe("0|ann:1");
		expect(update.ownership.gm).toBeUndefined();
	});

	// ⚠ THE GM'S OWN CHOICE: a Scene made private by hand no longer reads what the module wrote.
	it("leaves alone a Scene whose ownership the GM has changed by hand", () => {
		const entry = mapWith({ pages: [{ id: "P1" }] });
		const scene = sceneWith({ ownership: { default: LEVELS.NONE, gm: LEVELS.OWNER }, board: { shared: "0|ann:1" } });
		expect(sceneOwnershipUpdate(scene, entry.pages.get("P1"), users)).toBeNull();
		const shared = sceneWith({ ownership: { default: LEVELS.LIMITED, bob: LEVELS.OBSERVER }, board: { shared: "1" } });
		expect(sceneOwnershipUpdate(shared, hidden().pages.get("P1"), users)).toBeNull();
	});

	it("takes up a Scene made before the record was kept, while it reads what was written then", () => {
		const scene = sceneWith({ ownership: { default: LEVELS.LIMITED, gm: LEVELS.OWNER } });
		delete scene.flags[MODULE].board.shared;
		expect(sceneOwnershipUpdate(scene, hidden().pages.get("P1"), users)?.ownership.default).toBe(LEVELS.NONE);
		const private_ = sceneWith({ ownership: { default: LEVELS.NONE } });
		delete private_.flags[MODULE].board.shared;
		expect(sceneOwnershipUpdate(private_, mapWith({ pages: [{ id: "P1" }] }).pages.get("P1"), users)).toBeNull();
	});
});

// ── Which board a Scene shows ───────────────────────────────────────────────────────────────────

describe("the board a Scene shows, for this reader", () => {
	it("is the page it names", () => {
		const entry = mapWith({ pages: [{ id: "P1" }] });
		globalThis.game.journal.get = id => (id === "E1" ? entry : null);
		globalThis.game.user = ann;
		expect(boardForScene(sceneWith())?.doc).toBe(entry.pages.get("P1"));
	});

	it("is nothing where the page is hidden from this reader, and never another page", () => {
		const entry = mapWith({ pages: [{ id: "P1", ownership: { default: LEVELS.NONE } }, { id: "P2" }] });
		globalThis.game.journal.get = id => (id === "E1" ? entry : null);
		globalThis.game.user = ann;
		expect(boardForScene(sceneWith())).toBeNull();
		globalThis.game.user = gm;
		expect(boardForScene(sceneWith())?.page.id).toBe("P1");
	});

	it("is nothing where the map has been deleted", () => {
		globalThis.game.journal.get = () => null;
		expect(boardForScene(sceneWith())).toBeNull();
	});
});

// ── Going to a board's Scene ────────────────────────────────────────────────────────────────────

describe("which Scene a reader is taken to", () => {
	it("goes where core shows a Scene whatever its ownership: the active one, and the one they are on", () => {
		expect(canGoToScene({ visible: false, active: true }, ann)).toBe(true);
		expect(canGoToScene({ visible: false, isView: true }, ann)).toBe(true);
		expect(canGoToScene({ visible: false }, ann)).toBe(false);
		expect(canGoToScene({ visible: false }, gm)).toBe(true);
	});

	it("prefers the one they are on, then the active one, then the first they may see", () => {
		const shut = { id: "a", visible: false };
		const open = { id: "b", visible: true };
		const active = { id: "c", visible: true, active: true };
		const here = { id: "d", visible: true, isView: true };
		expect(sceneToShow([shut, open], ann)).toBe(open);
		expect(sceneToShow([open, active], ann)).toBe(active);
		expect(sceneToShow([open, active, here], ann)).toBe(here);
		expect(sceneToShow([shut], ann)).toBeNull();
	});
});

describe("Show on a Scene", () => {
	const entry = () => mapWith({ pages: [{ id: "P1", name: "Court" }] });

	it("makes one Scene for a double-click, and views it once made", async () => {
		const map = entry();
		const made = [];
		globalThis.Scene = {
			canUserCreate: () => true,
			create: vi.fn(async data => {
				await new Promise(resolve => setTimeout(resolve, 5));
				const scene = sceneWith({ name: data.name, board: data.flags[MODULE].board });
				made.push(scene);
				return scene;
			}),
		};
		const [one, two] = await Promise.all([
			showBoardOnScene(map, map.pages.get("P1")),
			showBoardOnScene(map, map.pages.get("P1")),
		]);
		expect(globalThis.Scene.create).toHaveBeenCalledTimes(1);
		expect(one).toBe(two);
		expect(one.view).toHaveBeenCalledTimes(1);
	});

	it("tells a reader who may not make Scenes, and makes nothing", async () => {
		const map = entry();
		globalThis.game.user = ann;
		globalThis.Scene = { canUserCreate: () => false, create: vi.fn() };
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBeNull();
		expect(globalThis.Scene.create).not.toHaveBeenCalled();
		expect(notified).toEqual([["info", said("stonetop.relmap.scene.cannotMake")]]);
	});

	it("tells a player whose only Scene for the board is private, and does not take them there", async () => {
		const map = entry();
		globalThis.game.user = ann;
		const scene = sceneWith({ visible: false });
		globalThis.game.scenes.contents = [scene];
		globalThis.Scene = { canUserCreate: () => true, create: vi.fn() };
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBeNull();
		expect(scene.view).not.toHaveBeenCalled();
		expect(globalThis.Scene.create).not.toHaveBeenCalled();
		expect(notified).toEqual([["info", said("stonetop.relmap.scene.notShared")]]);
	});

	it("takes a player to the board's Scene the GM has made active, private or not", async () => {
		const map = entry();
		globalThis.game.user = ann;
		const scene = sceneWith({ visible: false, active: true });
		globalThis.game.scenes.contents = [scene];
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBe(scene);
		expect(notified).toEqual([]);
	});

	it("takes a player to the copy they may see, not the private one first in the list", async () => {
		const map = entry();
		globalThis.game.user = ann;
		const shut = sceneWith({ id: "S1", visible: false });
		const open = sceneWith({ id: "S2", visible: true });
		globalThis.game.scenes.contents = [shut, open];
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBe(open);
		expect(shut.view).not.toHaveBeenCalled();
	});

	it("says so where there is no board up", async () => {
		expect(await showBoardOnScene(null)).toBeNull();
		expect(notified).toEqual([["info", said("stonetop.relmap.scene.noBoardUp")]]);
	});

	it("makes nothing on a computer with the game canvas turned off", async () => {
		const map = entry();
		globalThis.game.settings.get = (scope, key) => scope === "core" && key === "noCanvas";
		globalThis.Scene = { canUserCreate: () => true, create: vi.fn() };
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBeNull();
		expect(globalThis.Scene.create).not.toHaveBeenCalled();
		expect(notified).toEqual([["info", said("stonetop.relmap.scene.noCanvas")]]);
	});

	it("tells the reader when the Scene cannot be made, or cannot be shown", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const map = entry();
		globalThis.Scene = { canUserCreate: () => true, create: vi.fn(async () => { throw new Error("refused"); }) };
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBeNull();
		const scene = sceneWith();
		scene.view.mockRejectedValueOnce(new Error("no canvas"));
		globalThis.game.scenes.contents = [scene];
		expect(await showBoardOnScene(map, map.pages.get("P1"))).toBeNull();
		expect(notified).toEqual([["error", said("stonetop.relmap.scene.showFailed")], ["error", said("stonetop.relmap.scene.showFailed")]]);
	});
});

// ── Following the map ───────────────────────────────────────────────────────────────────────────

describe("a Scene following its map", () => {
	const renamed = () => {
		const entry = mapWith({ name: "The Vale", pages: [{ id: "P1", name: "Court" }] });
		globalThis.game.journal.get = id => (id === "E1" ? entry : null);
		return entry;
	};

	it("follows a rename, and the board shown, in one write", () => {
		renamed();
		const scene = sceneWith({
			name: "Vale: Court", board: { named: "Vale: Court", shared: "0" }, ownership: { default: LEVELS.NONE },
		});
		const update = sceneSync(scene, { owner: true, users: [gm, ann] });
		expect(update).toMatchObject({
			name: "The Vale: Court",
			[`flags.${MODULE}.board.named`]: "The Vale: Court",
			ownership: { default: LEVELS.LIMITED },
			[`flags.${MODULE}.board.shared`]: "1",
		});
	});

	it("leaves who may go to it to the GM", () => {
		renamed();
		const scene = sceneWith({ name: "The Vale: Court", board: { named: "The Vale: Court", shared: "0" }, ownership: { default: 0 } });
		expect(sceneSync(scene, { owner: false })).toBeNull();
	});

	it("is written by the primary GM alone, and only to Scenes they may change", async () => {
		renamed();
		const scene = sceneWith({ name: "Vale: Court", board: { named: "Vale: Court", shared: "1" } });
		globalThis.game.scenes.contents = [scene];
		const other = { id: "gm2", isGM: true };
		globalThis.game.users = usersWith([gm, other, ann], gm);
		globalThis.game.user = other;
		expect(await syncScenes({ entryId: "E1" })).toBe(0);
		globalThis.game.user = gm;
		scene.canUserModify.mockReturnValue(false);
		expect(await syncScenes({ entryId: "E1" })).toBe(0);
		scene.canUserModify.mockReturnValue(true);
		expect(await syncScenes({ entryId: "E2" })).toBe(0);
		expect(await syncScenes({ entryId: "E1" })).toBe(1);
		expect(scene.name).toBe("The Vale: Court");
	});

	// ⚠ NO GM, NO WRITE: a player may not change a Scene, so what changed waits for the GM's arrival.
	it("waits for a GM, who catches up every Scene the table changed without one", async () => {
		const entry = renamed();
		entry.pages.get("P1").ownership = { default: LEVELS.NONE, ann: LEVELS.OWNER };
		const scene = sceneWith({ name: "Vale: Court", board: { named: "Vale: Court", shared: "1" } });
		const legacy = sceneWith({ id: "S2", name: "The Vale", board: { page: null, named: "The Vale", shared: "1" } });
		globalThis.game.scenes.contents = [scene, legacy];
		globalThis.game.users = usersWith([{ ...gm, active: false }, ann], null);
		globalThis.game.user = ann;
		scene.canUserModify.mockReturnValue(false);
		legacy.canUserModify.mockReturnValue(false);
		expect(await syncScenes()).toBe(0);

		scene.canUserModify.mockReturnValue(true);
		legacy.canUserModify.mockReturnValue(true);
		globalThis.game.users = usersWith([gm, ann], gm);
		globalThis.game.user = gm;
		expect(await syncScenes()).toBe(2);
		expect(scene.name).toBe("The Vale: Court");
		expect(scene.ownership).toMatchObject({ default: LEVELS.NONE, ann: LEVELS.LIMITED });
		// A version 1 map's Scene is pointed at the page its board went onto.
		expect(legacy.flags[MODULE].board.page).toBe("P1");
		// And once caught up, a second sweep writes nothing.
		expect(await syncScenes()).toBe(0);
	});
});

describe("a version 1 map's Scene at the conversion", () => {
	it("is pointed at the page the board is carried onto, as it is carried", async () => {
		const entry = mapWith({ name: "Old", legacy: { version: 1, nodes: { a: { name: "A", x: 10, y: 10 } }, edges: {} } });
		entry.createEmbeddedDocuments = vi.fn(async (_type, [data]) => {
			const page = owned({ id: "P9", parent: entry, ...data });
			entry.pages.contents.push(page);
			return [page];
		});
		entry.update = vi.fn(async () => entry);
		globalThis.game.journal.get = id => (id === "E1" ? entry : null);
		const ours = sceneWith({ id: "S1", board: { page: null } });
		const theirs = sceneWith({ id: "S2", board: { entry: "E2", page: null } });
		const locked = sceneWith({ id: "S3", board: { page: null }, canModify: false });
		globalThis.game.scenes.contents = [ours, theirs, locked];
		const page = await ensureFirstMapPage(entry);
		expect(page.id).toBe("P9");
		expect(ours.flags[MODULE].board.page).toBe("P9");
		expect(theirs.update).not.toHaveBeenCalled();
		expect(locked.update).not.toHaveBeenCalled();
	});

	it("never stands in the conversion's way", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		const scene = sceneWith({ board: { page: null } });
		scene.update.mockRejectedValueOnce(new Error("refused"));
		globalThis.game.scenes.contents = [scene];
		expect(await pinScenesToPage({ id: "E1" }, { id: "P1" })).toBe(1);
	});
});
