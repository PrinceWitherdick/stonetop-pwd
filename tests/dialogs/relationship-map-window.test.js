import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";

// The relationship map's window, and specifically the two things about it that are easy to get
// wrong and neither of which fails loudly:
//
//  • a change somebody else made must repaint the board WITHOUT costing this reader the corner
//    they had zoomed into, and
//  • a repaint that lands while this reader is mid-drag or mid-edit must wait rather than replace
//    the element under their pointer.
//
// The suite runs in node (there is no jsdom here), so the DOM is a hand-rolled stand-in for the
// handful of calls these paths make. The markup itself is pinned against the real templates by the
// partial-registration suite, and the geometry by tests/utils/relmap-geometry.test.js.

const opened = [];
let alreadyOpen = null;
vi.mock("../../module/utils/open-or-focus.js", () => ({
	openOrFocus: (id, make) => {
		opened.push(id);
		if (alreadyOpen) { alreadyOpen.bringToTop(); return alreadyOpen; }
		return make();
	},
}));
vi.mock("../../module/utils/foundry-compat.js", () => ({
	// `sizes` is how big each caption is set in, which the board template turns into a custom
	// property on the words themselves. Carried out here because it is the one thing about a line
	// that reaches the paint through the LABEL rather than through the stroke, and a stand-in that
	// dropped it would pass a window that had stopped sending it at all.
	renderTemplate: (path, ctx) => Promise.resolve(
		`<board nodes="${ctx.nodes.length}" edges="${ctx.edges.length}"`
		+ ` sizes="${(ctx.labels ?? []).map(one => one.px).join(",")}">`,
	),
	getDragEventData: () => null,
	deletionEntry: keyPath => {
		const i = keyPath.lastIndexOf(".");
		return [`${keyPath.slice(0, i + 1)}-=${keyPath.slice(i + 1)}`, null];
	},
	deletionUpdate: keyPath => {
		const i = keyPath.lastIndexOf(".");
		return { [`${keyPath.slice(0, i + 1)}-=${keyPath.slice(i + 1)}`]: null };
	},
	// ⚠ THE OTHER HALF OF THE SAME DECISION, and it has to be here or the undo goes blind. The real
	// pair is in utils/foundry-compat.js: `deletionEntry` spells a deletion, `deletionTarget` reads
	// one back, and the two live together precisely so that a reader knowing only one spelling
	// cannot exist. Pinned to the v13 form above, so this reads that form.
	deletionTarget: (keyPath, value) => {
		const i = keyPath.lastIndexOf(".");
		const leaf = keyPath.slice(i + 1);
		if (value !== null || !leaf.startsWith("-=")) return null;
		return `${keyPath.slice(0, i + 1)}${leaf.slice(2)}`;
	},
	// The real one: relmap-doc.js reads a board's hidden state and its default ownership through it.
	ownershipLevels: () => globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS ?? { INHERIT: -1, NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 },
	// The real one, so a test's own `fromUuidSync` is who somebody on the board is (`personOnBoard`).
	resolveSync: uuid => {
		try { return globalThis.fromUuidSync?.(uuid, { strict: false }) ?? null; } catch { return null; }
	},
}));
/** What the shared chooser was ASKED, which is the whole of what Tidy up's question is. The window
 * never sees a dialog here; the picker's own behaviour is content-prompt.test.js's business. */
const chooser = { asked: [], answer: null };
vi.mock("../../module/dialogs/content-picker.js", () => ({
	pickContentOption: config => { chooser.asked.push(config); return Promise.resolve(chooser.answer); },
	promptForText: () => Promise.resolve(null),
}));
/** The crop asked for before a picture is saved: what it was shown, and what it answers. */
const cropper = { asked: [], answer: null };
vi.mock("../../module/dialogs/picture-crop.js", () => ({
	askPictureCrop: config => { cropper.asked.push(config); return Promise.resolve(cropper.answer); },
}));
/** The picture's own steps that need a browser, stood in for; the rest are the real ones. */
const pictureSteps = { shot: null, saved: [], cropped: [] };
vi.mock("../../module/utils/board-picture.js", async importOriginal => ({
	...await importOriginal(),
	takeBoardPicture: () => Promise.resolve(pictureSteps.shot),
	cropPictureBlob: (blob, crop) => { pictureSteps.cropped.push(crop); return Promise.resolve(`cut ${blob}`); },
	savePictureFile: (doc, blob, name) => { pictureSteps.saved.push({ blob, name }); },
}));

const { RelationshipMapWindow, decodedMarkup, keepPortraits, openRelationshipMap } = await import("../../module/dialogs/RelationshipMapWindow.js");
const { weightDials, weightRuns } = await import("../../module/relmap/relmap-footer.js");
const { listVisibleMapPages, mapBoardRole, readGraph } = await import("../../module/relmap/relmap-doc.js");
const { labelItalicFor } = await import("../../module/relmap/relmap-pen.js");
const { rememberLinePen } = await import("../../module/relmap/relmap-edits.js");
const { forgetAllHistory } = await import("../../module/relmap/relmap-history.js");
const { getPull } = await import("../../module/relmap/relmap-forces.js");
const { PICKED_ASIDE } = await import("../../module/dialogs/PersonPickerDialog.js");
const { dropNodePatch, edgePatch, nodePatch } = await import("../../module/relmap/relmap-store.js");
const { RELMAP_SEAT_MIN } = await import("../../module/relmap/relmap-store.js");
const { RELMAP_REACH_MAX, RELMAP_REACH_MIN } = await import("../../module/utils/relmap-geometry.js");
const { RELMAP_BOARD_ASPECT, RELMAP_HEAD_PX, edgeLabelAnchor, gapCuts, gapPath } =
	await import("../../module/utils/relmap-geometry.js");
/** A line as the board's SVG paints it: its gap cut (`gapCuts`) and written as a `d` (`gapPath`). */
const curveWithGap = (curve, spec) => gapPath(curve, gapCuts(curve, spec));
const { SEAT_STEP } = await import("../../module/utils/relmap-drag.js");
const { makeSomeone } = await import("../../module/dialogs/add-someone.js");

/** The real English table, kept from before the suite's `beforeEach` replaces `globalThis.game`. */
const TABLE = globalThis.game.i18n;

/** One element with only the surface these paths touch. */
function el(props = {}) {
	const node = {
		classList: {
			_set: new Set(),
			// ⚠ BOTH TAKE SEVERAL AT ONCE, as the real `DOMTokenList` does. A fake that took one
			// silently kept every class after the first: the strip's drag puts three marks away in
			// a single call, and two of them would have stayed on the tabs for good.
			add(...classes) { for (const c of classes) this._set.add(c); },
			remove(...classes) { for (const c of classes) this._set.delete(c); },
			contains(c) { return this._set.has(c); },
			// The board writes nearly all of its state this way -- the lit web, the caption
			// modes, whether the type is too small to be worth painting.
			toggle(c, on) {
				const want = on ?? !this._set.has(c);
				if (want) this._set.add(c); else this._set.delete(c);
				return want;
			},
		},
		children: {},
		// What a `querySelectorAll` for a given selector finds. Kept apart from `children` because
		// the two questions are different: one element by selector, or every element by it.
		all: {},
		innerHTML: "",
		hidden: false,
		tagName: "DIV",
		...props,
	};
	node.querySelector = sel => node.children[sel] ?? null;
	node.querySelectorAll = sel => node.all[sel] ?? [];
	node.contains = other => Object.values(node.children).includes(other);
	return node;
}

/** A JournalEntry holding one graph. */
function entryFor(graph, { isOwner = true, id = "map1", pen = null } = {}) {
	// The two flags a map carries that this suite reads: its graph, and the PEN it is being drawn
	// with -- the colour, stroke and caption size the next line on it is born in, shared by
	// everybody editing the map. See module/relmap/relmap-pen.js.
	const flags = { relationshipMap: graph, relationshipMapPen: pen };
	return {
		id,
		name: "The people of Stonetop",
		isOwner,
		updates: [],
		getFlag: (scope, key) => (scope === "stonetop-pwd" ? flags[key] ?? null : null),
		update(patch) { this.updates.push(patch); return Promise.resolve(this); },
	};
}

const TWO_PEOPLE = {
	version: 1,
	nodes: {
		elena: { uuid: null, name: "Elena", img: "", x: 20, y: 30, note: "" },
		stefan: { uuid: null, name: "Stefan", img: "", x: 70, y: 30, note: "" },
	},
	edges: { link1: { a: "elena", b: "stefan", label: "exes", ink: "rose", dir: "none", note: "" } },
};

/** An instance without the Application constructor, wired to a stand-in root. */
function windowFor(graph = TWO_PEOPLE, {
	isOwner = true, entry: given = null, pageId = null, pen = null,
} = {}) {
	const entry = given ?? entryFor(graph, { isOwner, pen });
	const app = Object.create(RelationshipMapWindow.prototype);
	const board = el();
	const live = el();
	const empty = el();
	const foot = el();
	const root = el();
	root.children[".stonetop-relmap-board"] = board;
	root.children[".stonetop-relmap-live"] = live;
	root.children[".stonetop-relmap-empty"] = empty;
	// The "nobody is on this map yet" panel's own three parts. Registered here rather than
	// per-test because `_paintPanel` returns without writing where they are missing, so an
	// assertion about the words in it would pass against a window that never touched them.
	const emptyLead = el();
	const emptyHint = el();
	const emptyCta = el({ dataset: {} });
	emptyCta.children["span"] = el();
	emptyCta.children["i"] = el();
	empty.children[".stonetop-relmap-empty-lead"] = emptyLead;
	empty.children[".stonetop-relmap-empty-hint"] = emptyHint;
	empty.children[".stonetop-relmap-empty-cast"] = emptyCta;
	root.children[".stonetop-relmap-foot"] = foot;
	// The page strip, and the two things `_paintPages` writes outside it: the board is the tab
	// panel, so it carries the label naming whichever tab is up, and whether there is a board to
	// rub out depends on how many there are. Registered here rather than per-test for the reason
	// the panels above are: without them those branches are silent no-ops and every assertion about
	// them would pass against a window that never touched them.
	const strip = el();
	strip.attrs = {};
	root.children[".stonetop-relmap-pages-strip"] = strip;
	const view = el();
	view.attrs = {};
	view.setAttribute = (key, value) => { view.attrs[key] = value; };
	root.children[".stonetop-relmap-view"] = view;
	const dropTool = el();
	root.children["[data-relmap-action=\"pagedelete\"]"] = dropTool;
	// The eye, and the glyph inside it that says where the board stands. Registered here for the
	// reason the panels are: `_paintSeen` returns without writing where the button is missing, so
	// an assertion about it would pass against a window that never touched it.
	const seenTool = el({ dataset: {}, attrs: {} });
	seenTool.setAttribute = (key, value) => { seenTool.attrs[key] = value; };
	seenTool.children["i"] = el();
	root.children["[data-relmap-action=\"pagehide\"]"] = seenTool;
	root.ownerDocument = { activeElement: null };
	app._entry = entry;
	app._entryId = entry.id;
	app._pendingSync = false;
	// The world hooks this window has registered, which the constructor would have stood up. See
	// `_hooks` on the class: `_wireSync` reads it as its already-wired guard and pushes onto it.
	app._hooks = [];
	// The portraits an arrow key has moved but not written yet, which the constructor would also
	// have stood up. One map for the whole board, so two faces nudged inside one debounce both
	// land — see `_pendingNudge` on the class.
	app._pendingNudge = new Map();
	// And the nudges written and not yet back from the server, beside them. See `_landingNudge` on the class.
	app._landingNudge = new Map();
	// And the captions an arrow key has slid along their lines but not written yet, which the
	// constructor stands up beside that one. Its own map for the reason the class gives: the two
	// flush into different halves of the graph.
	app._pendingSeat = new Map();
	// Who this reader has selected to move together, which the constructor stands up empty. See
	// `_selected` on the class.
	app._selected = [];
	app.id = "stonetop-relmap-map1";
	app._pageId = pageId;
	app._pagesSaid = null;
	app._root = root;
	app.rendered = true;
	app.render = vi.fn();
	app.reportWriteFailure = vi.fn();
	// Which shape the render this stands in for drew, and whether it drew the board as editable, as
	// `getData` would have written them. The page hooks compare against both.
	app._boardKind = app._boardState.kind;
	app._drewEditable = app._mayEdit(app._boardState);
	return {
		app, entry, root, board, live, empty, emptyLead, emptyHint, emptyCta, foot, strip,
		view, dropTool, seenTool,
	};
}

beforeEach(() => {
	opened.length = 0;
	alreadyOpen = null;
	globalThis.game = {
		user: { id: "u1" },
		journal: { get: () => null, contents: [] },
	};
	globalThis.Hooks = { on: vi.fn(), off: vi.fn() };
	globalThis.fromUuidSync = () => null;
});

/** The hooks a window registered, by name, standing in for core's `Hooks`. */
function hooksOf() {
	const on = new Map();
	globalThis.Hooks = { on: (name, fn) => on.set(name, fn), off: vi.fn() };
	return on;
}

/** A `ui.notifications` whose calls can be asked about, for every test in the enclosing describe. */
function stubNotifications() {
	let was;
	beforeEach(() => {
		was = globalThis.ui;
		globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	});
	afterEach(() => { globalThis.ui = was; });
}

describe("repainting when somebody else changes the map", () => {
	// The whole reason `sync` exists rather than a `render`. A render would re-fit the board and
	// throw away the corner this reader had zoomed into, which is the exact state they were using
	// at the moment the change arrived.
	it("swaps the board's markup and never re-renders the window", async () => {
		const { app, board } = windowFor();
		await app.sync();
		expect(app.render).not.toHaveBeenCalled();
		expect(board.innerHTML).toContain("nodes=\"2\"");
		expect(board.innerHTML).toContain("edges=\"1\"");
	});

	// HOW BIG EACH CAPTION IS SET, carried to the paint on the label rather than on the stroke.
	// Zero on a line nobody has sized, which is nearly all of them and every line drawn before a
	// reader could ask -- the template then prints no size markup at all and the sheet decides.
	it("sends each caption the size its own line was set in", async () => {
		const { app, board } = windowFor();
		await app.sync();
		expect(board.innerHTML).toContain("sizes=\"0\"");

		const big = structuredClone(TWO_PEOPLE);
		big.edges.link1.size = 18;
		const grown = windowFor(big);
		await grown.app.sync();
		expect(grown.board.innerHTML).toContain("sizes=\"18\"");
	});

	it("never touches the zoom or the pan", async () => {
		const { app } = windowFor();
		// `setNaturalSize` is on the fake because the sheet GROWS with the number of people on it,
		// so a repaint tells the surface how big the board has become. That call must not disturb
		// the reader's zoom, which is what this test is about.
		app._surface = { scale: 3.2, offset: { x: -40, y: -12 }, setNaturalSize: () => {} };
		await app.sync();
		expect(app._surface.scale).toBe(3.2);
		expect(app._surface.offset).toEqual({ x: -40, y: -12 });
	});

	it("shows the empty panel only while nobody is on the map", async () => {
		const { app, empty } = windowFor({ version: 1, nodes: {}, edges: {} });
		await app.sync();
		expect(empty.hidden).toBe(false);
		app._entry = entryFor(TWO_PEOPLE);
		await app.sync();
		expect(empty.hidden).toBe(true);
	});

	it("does nothing at all once the window has closed", async () => {
		const { app, board } = windowFor();
		app.rendered = false;
		await app.sync();
		expect(board.innerHTML).toBe("");
		// AND DOES NOT HOARD IT EITHER. A closed window is not coming back to paint anything, so a
		// change held for it is a change held for ever -- and a `_pendingSync` left standing is the
		// first thing the NEXT window on this map would flush.
		expect(app._pendingSync).toBe(false);
	});

	// \u26a0 "NOT RENDERED" IS TWO DIFFERENT ANSWERS, and they want opposite handling. AppV1 sets
	// `_state` to RENDERING before it awaits `getData` and back to RENDERED only after
	// `activateListeners`, so a change arriving in that window is not a change for a closed window
	// -- it is one that simply has no markup to paint into yet. Dropped, it is lost until somebody
	// happens to make another. This became reachable the day switching views became a render.
	it("holds a change that lands while the window is part-way through a render", async () => {
		const { app, board } = windowFor();
		app.rendered = false;
		app._state = globalThis.Application.RENDER_STATES.RENDERING;
		await app.sync();
		expect(board.innerHTML).toBe("");
		expect(app._pendingSync).toBe(true);
	});
});

describe("the update hook", () => {
	/** Wire the hook and hand back the listener core would call. */
	function hookFor(app) {
		let listener = null;
		globalThis.Hooks = { on: (name, fn) => { if (name === "updateJournalEntry") listener = fn; }, off: vi.fn() };
		app.sync = vi.fn();
		app._wireSync();
		return listener;
	}

	it("ignores a write to a different journal", () => {
		const { app } = windowFor();
		const listener = hookFor(app);
		listener({ id: "someone-else" }, { flags: { "stonetop-pwd": { relationshipMap: {} } } });
		expect(app.sync).not.toHaveBeenCalled();
	});

	it("ignores a write to this journal that is not the map", () => {
		const { app } = windowFor();
		const listener = hookFor(app);
		listener({ id: "map1" }, { name: "Renamed" });
		listener({ id: "map1" }, { flags: { core: { sheetClass: "x" } } });
		listener({ id: "map1" }, { flags: { "stonetop-pwd": { somethingElse: 1 } } });
		expect(app.sync).not.toHaveBeenCalled();
	});

	// ⚠ The package id is hyphenated, so a DOTTED read of it (`changed.flags.stonetop-pwd`) parses
	// as a subtraction and throws. This handler is registered on a GLOBAL hook, so a throw here
	// takes down every other listener on it — a whole-world failure caused by a journal rename.
	it("does not throw on the hyphenated flag scope, in the shape Foundry sends it", () => {
		const { app } = windowFor();
		const listener = hookFor(app);
		expect(() => listener({ id: "map1" }, {
			flags: { "stonetop-pwd": { relationshipMap: { nodes: { elena: { x: 4 } } } } },
		})).not.toThrow();
	});

	it("repaints on a write to the map", async () => {
		const { app } = windowFor();
		const listener = hookFor(app);
		listener({ id: "map1" }, { flags: { "stonetop-pwd": { relationshipMap: { nodes: {} } } } });
		await new Promise(r => setTimeout(r, 80));
		expect(app.sync).toHaveBeenCalled();
	});

	// A deletion arrives with the key prefixed, and a repaint that only matched the bare name
	// would miss every removal — the board would keep drawing somebody who had been taken off it.
	it("repaints on a DELETION, whose key arrives prefixed", async () => {
		const { app } = windowFor();
		const listener = hookFor(app);
		listener({ id: "map1" }, { flags: { "stonetop-pwd": { "-=relationshipMap": null } } });
		await new Promise(r => setTimeout(r, 80));
		expect(app.sync).toHaveBeenCalled();
	});

	it("unregisters when the window closes", async () => {
		const { app } = windowFor();
		const off = vi.fn();
		globalThis.Hooks = { on: vi.fn(), off };
		app._wireSync();
		app._surface = null;
		app._teardownDrag = null;
		Object.getPrototypeOf(Object.getPrototypeOf(app)).close = async () => {};
		await app.close();
		expect(off).toHaveBeenCalledWith("updateJournalEntry", expect.any(Function));
	});
});

describe("a repaint that arrives at a bad moment", () => {
	// Repainting under a live drag replaces the very element the pointer is holding: the drag then
	// carries on moving a node that is no longer in the document, and the drop writes nothing.
	//
	// ⚠ AND FROM THE PRESS, not from the drag threshold: a repaint landing in those few pixels replaced
	// the portrait the drag was about to carry. The drag layer is asked (`pressing`).
	it("waits while this reader is pressing on the board, and lands the moment they let go", async () => {
		const { app, board } = windowFor();
		let pressing = true;
		app._teardownDrag = Object.assign(() => {}, { pressing: () => pressing });
		await app.sync();
		expect(board.innerHTML).toBe("");
		expect(app._pendingSync).toBe(true);

		pressing = false;
		await app._flushPendingSync();
		await new Promise(r => setTimeout(r, 0));
		expect(app._pendingSync).toBe(false);
	});

	// 2026-12-21: `sync` asked before the decode wait and never again, so a press that started inside
	// the wait was overrun by markup swapped in under it.
	it("asks again after its portraits decode, and is held if a press began meanwhile", async () => {
		const { app, board } = windowFor();
		let pressing = false;
		app._teardownDrag = Object.assign(() => {}, { pressing: () => pressing });
		let rendered;
		app._renderBoard = () => new Promise(resolve => { rendered = resolve; });
		const repaint = app.sync();
		await Promise.resolve();
		pressing = true;
		rendered("NEW");
		await repaint;
		expect(board.innerHTML).toBe("");
		expect(app._pendingSync).toBe(true);
	});

	// The reader's own controls are the moment: their repaint is not held by the second ask.
	it("does not hold a repaint the reader asked for themselves", async () => {
		const { app, board } = windowFor();
		app._teardownDrag = Object.assign(() => {}, { pressing: () => true });
		app._renderBoard = async () => "NEW";
		await app._repaintBoard();
		expect(board.innerHTML).toBe("NEW");
	});

	// ⚠ A FOCUSED CONTROL IS NOT AN OBSTRUCTION HERE, and this used to say the opposite. The
	// guard was written for a half-typed sentence, and this window has none to lose: it carries a
	// view chooser and a checkbox, neither of which holds writing, and a caption is edited in a
	// separate dialog whose focus is outside this window entirely. A repaint also replaces only the
	// BOARD's markup, so neither of those two could be taken away by one. What the guard did do was
	// hold every other player's changes off this board for as long as somebody left the chooser
	// focused -- and it had collected an exemption per control to stop it doing exactly that, which
	// is how it was found.
	for (const [what, tagName] of [["a field", "INPUT"], ["a chooser", "SELECT"], ["a button", "BUTTON"]]) {
		it(`is not held back by ${what} having focus`, async () => {
			const { app, root, board } = windowFor();
			const focused = el({ tagName });
			root.children[".focused"] = focused;
			root.ownerDocument.activeElement = focused;
			await app.sync();
			expect(board.innerHTML).toContain("nodes=");
			expect(app._pendingSync).toBe(false);
		});
	}

	it("has nothing to flush when nothing was held back", async () => {
		const { app, board } = windowFor();
		app._pendingSync = false;
		await app._flushPendingSync();
		expect(board.innerHTML).toBe("");
	});
});

describe("nudging a portrait from the keyboard", () => {
	// THE FAULT THIS EXISTS TO CATCH. A held arrow key repeats about thirty times a second. Writing
	// each repeat is thirty document updates, thirty broadcasts, and thirty repaints on every open
	// client — and each repaint replaces the very button the key is being held on, so the focus the
	// reader was nudging from disappears mid-press. The portrait has to move on every key while the
	// document hears about it once.

	/** A window with one portrait element the nudge can move, and its debounce made manual. */
	function boardWithPortrait() {
		const made = windowFor();
		const portrait = el({ style: {} });
		made.root.children['[data-relmap-node="elena"]'] = portrait;
		made.app._pendingNudge = new Map();
		made.app._commitNudge = vi.fn();
		return { ...made, portrait };
	}

	it("moves the portrait on every key and writes none of them yet", () => {
		const { app, entry, portrait } = boardWithPortrait();
		app._nudgeNode("elena", { x: 21, y: 30 });
		app._nudgeNode("elena", { x: 22, y: 30 });
		app._nudgeNode("elena", { x: 23, y: 30 });
		expect(portrait.style.left).toBe("23%");
		expect(portrait.style.top).toBe("30%");
		expect(entry.updates).toEqual([]);
		expect(app._commitNudge).toHaveBeenCalledTimes(3);
	});

	it("writes once, at the spot the last key left it", async () => {
		const { app, entry } = boardWithPortrait();
		app._nudgeNode("elena", { x: 21, y: 30 });
		app._nudgeNode("elena", { x: 22, y: 30 });
		app._writeNudge();
		await Promise.resolve();
		expect(entry.updates).toHaveLength(1);
		expect(JSON.stringify(entry.updates[0])).toContain("22");
	});

	// ⚠ ONE DEBOUNCE FOR THE WHOLE BOARD, and it restarts on every key. A reader who moves one face
	// and tabs to the next inside it has two portraits waiting on the same timer; kept in one slot
	// the first was written over, and the repaint that followed put that portrait back where the
	// document still had it — in front of somebody who had just watched themselves move it.
	it("writes every portrait nudged inside one debounce, not only the last", async () => {
		const { app, entry, root } = boardWithPortrait();
		root.children['[data-relmap-node="stefan"]'] = el({ style: {} });
		app._nudgeNode("elena", { x: 21, y: 30 });
		app._nudgeNode("stefan", { x: 71, y: 30 });
		app._writeNudge();
		await Promise.resolve();
		const wrote = JSON.stringify(entry.updates);
		expect(wrote).toContain("21");
		expect(wrote).toContain("71");
	});

	// ⚠ BUT TWO PEOPLE NUDGED ONE AFTER THE OTHER ARE TWO MOVES. Written as one, they were one step of
	// the undo, and folded with neither one's own run of keys.
	it("writes two people nudged one after the other as a step each", async () => {
		const { app, entry, root } = boardWithPortrait();
		root.children['[data-relmap-node="stefan"]'] = el({ style: {} });
		app._nudgeNode("elena", { x: 21, y: 30 });
		app._nudgeNode("stefan", { x: 71, y: 30 });
		await app._writeNudge();
		expect(entry.updates).toHaveLength(2);
	});

	// A selection walked by the arrow keys is one move of several people, and stays one write.
	it("writes a selection nudged together in one write", async () => {
		const { app, entry, root } = boardWithPortrait();
		root.children['[data-relmap-node="stefan"]'] = el({ style: {} });
		app._nudgeNodes({ elena: { x: 21, y: 30 }, stefan: { x: 71, y: 30 } });
		await app._writeNudge();
		expect(entry.updates).toHaveLength(1);
	});

	// The next key has to step on from where the portrait IS. Reading the document instead would
	// take every repeat back to the spot the burst started from, so a held key would jitter between
	// two positions instead of travelling.
	it("steps on from the unwritten spot rather than the stale one", () => {
		const { app } = boardWithPortrait();
		app._nudgeNode("elena", { x: 21, y: 30 });
		expect(app._pendingNudge.get("elena")).toEqual({ x: 21, y: 30 });
	});

	// A repaint landing mid-burst would redraw the portrait at the spot the document still holds,
	// silently undoing the keys already pressed.
	it("holds off a repaint while a nudge is unwritten, and lets it in after", () => {
		const { app } = boardWithPortrait();
		app._nudgeNode("elena", { x: 21, y: 30 });
		expect(app._isBusy()).toBe(true);
		app._writeNudge();
		expect(app._isBusy()).toBe(false);
	});

	// ⚠ THE SHEET IS NOT A WALL (user, 2026-09-27: "I run out of space for no reason"). It used to
	// be one, and an invisible one: a portrait walked off it stopped at an edge nothing on screen
	// showed. It may stand off the sheet now, as it may be dragged off it.
	it("walks off the sheet as freely as it is dragged off it", () => {
		const { app, portrait } = boardWithPortrait();
		app._nudgeNode("elena", { x: 140, y: -20 });
		expect(portrait.style.left).toBe("140%");
		expect(portrait.style.top).toBe("-20%");
		expect(app._pendingNudge.get("elena")).toEqual({ x: 140, y: -20 });
	});

	// A drag is bounded by the pointer; a held arrow key is bounded by nothing. Shown unclamped at
	// the far rail, the portrait would walk past it and snap back the moment the write landed.
	it("stops at the far rail rather than walking past it", () => {
		const { app, portrait } = boardWithPortrait();
		app._nudgeNode("elena", { x: RELMAP_REACH_MAX + 40, y: RELMAP_REACH_MIN - 20 });
		expect(portrait.style.left).toBe(`${RELMAP_REACH_MAX}%`);
		expect(portrait.style.top).toBe(`${RELMAP_REACH_MIN}%`);
		expect(app._pendingNudge.get("elena")).toEqual({ x: RELMAP_REACH_MAX, y: RELMAP_REACH_MIN });
	});

	it("has nothing to write when no key was pressed", () => {
		const { app, entry } = boardWithPortrait();
		app._writeNudge();
		expect(entry.updates).toEqual([]);
	});
});

describe("the lines while a portrait is being dragged", () => {
	// THE FAULT THIS EXISTS TO CATCH. A portrait under the pointer is moved by a transform on its
	// own element; its lines are drawn somewhere else entirely. Without a live redraw they stay
	// pinned to the spot the portrait was picked up from until the pointer is released, and the
	// map reads as not having noticed the drag at all.

	/** A style object with the two things these paths write: properties and custom properties. */
	function styleOf() {
		const style = { props: {} };
		style.setProperty = (name, value) => { style.props[name] = value; };
		return style;
	}

	/** One line, caption or arrowhead, as it sits on a rendered board. */
	function part(dataset) {
		const node = { dataset, attrs: {}, style: styleOf() };
		node.setAttribute = (name, value) => { node.attrs[name] = value; };
		return node;
	}

	// Elena and Stefan, with the link between them wearing a label AND an arrowhead, so one drag
	// exercises all three renderers of a line at once.
	const POINTED = {
		version: 1,
		nodes: TWO_PEOPLE.nodes,
		edges: { link1: { ...TWO_PEOPLE.edges.link1, dir: "a-b" } },
	};

	/** A window whose board is already carrying one link's pieces. */
	function boardWithLine(graph = POINTED) {
		const made = windowFor(graph);
		const line = part({ relmapLine: "link1" });
		const label = part({ relmapEdge: "link1" });
		const words = part({ relmapWords: "link1" });
		const head = part({ relmapHead: "link1", relmapEnd: "to" });
		made.board.all = {
			"[data-relmap-line]": [line],
			"[data-relmap-edge]": [label],
			"[data-relmap-words]": [words],
			"[data-relmap-head]": [head],
		};
		return { ...made, line, label, words, head };
	}

	/** Where a path starts, which is the end of it welded to the portrait being dragged. */
	const startOf = d => d.slice(2, d.indexOf(" Q")).split(",").map(Number);

	it("redraws the stroke as the portrait moves, before anything is dropped", () => {
		const { app, line } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		const [, top] = startOf(line.attrs.d);
		// Elena started at y=30 and the line left her rim just below it; dragged to 70 it has to
		// leave from below her instead. The exact number is the geometry suite's business.
		expect(top).toBeGreaterThan(40);
	});

	it("carries the caption and the arrowhead along with it", () => {
		const { app, words, head } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		// A caption is placed by a POINT AND A TURN, which is how the arrowhead beside it is placed.
		expect(Number(words.attrs.y)).toBeGreaterThan(0);
		expect(words.attrs.transform).toMatch(/^rotate\(/);
		expect(head.style.props["--relmap-turn"]).toMatch(/deg$/);
	});

	// THE WORDS SIT IN THE LINE, so moving a portrait moves them and turns them: a caption left at
	// the last frame's anchor is a caption sitting beside its own line for the length of the
	// gesture.
	it("moves the caption and turns it as the line swings", () => {
		const { app, words } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 40 });
		const first = { y: words.attrs.y, turn: words.attrs.transform };
		app._previewMove("elena", { x: 20, y: 80 });
		expect(words.attrs.y).not.toBe(first.y);
		expect(words.attrs.transform).not.toBe(first.turn);
	});

	// ⚠ THE TURN IS ABOUT THE CAPTION'S OWN POINT. `rotate(a x y)` turns about a point, and a
	// rotation about anywhere else -- the layer's origin, say -- swings the words off the board.
	it("turns the words about the very point it just put them on", () => {
		const { app, words } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		expect(words.attrs.transform).toBe(`rotate(${
			words.attrs.transform.split(" ")[0].slice(7)} ${words.attrs.x} ${words.attrs.y})`);
	});

	// THE WORDS ARE LEFT ALONE for the length of the gesture, and that is deliberate rather than
	// missed: re-cutting a sentence to a shortening line means measuring it, and measuring it
	// sixty times a second is the forced layout this whole path exists to avoid. The drop repaints
	// and puts it right.
	it("does not re-word the caption while the pointer is still down", () => {
		const { app, words } = boardWithLine();
		words.textContent = "exes";
		app._previewMove("elena", { x: 62, y: 30 });
		app._previewMove("elena", { x: 5, y: 90 });
		expect(words.textContent).toBe("exes");
	});

	it("leaves the lines nobody is dragging entirely alone", () => {
		const graph = {
			version: 1,
			nodes: {
				...TWO_PEOPLE.nodes,
				marek: { uuid: null, name: "Marek", img: "", x: 50, y: 80, note: "" },
			},
			edges: {
				link1: TWO_PEOPLE.edges.link1,
				link2: { a: "stefan", b: "marek", label: "", ink: "green", dir: "none", note: "" },
			},
		};
		const made = boardWithLine(graph);
		const other = part({ relmapLine: "link2" });
		made.board.all["[data-relmap-line]"] = [made.line, other];
		made.app._previewMove("elena", { x: 20, y: 70 });
		expect(made.line.attrs.d).toBeTruthy();
		expect(other.attrs.d).toBeUndefined();
	});

	// Two portraits sitting on top of each other have no line between them to draw, and a repaint
	// leaves it out. A stroke frozen at its last good position while the portraits pile up on it
	// is worse than no stroke.
	it("hides a line whose two portraits have come to sit on each other", () => {
		const { app, line, label, head } = boardWithLine();
		app._previewMove("elena", { x: 70, y: 30 });
		expect(line.style.display).toBe("none");
		expect(label.style.display).toBe("none");
		expect(head.style.display).toBe("none");
		// And back the moment the drag pulls them apart again, without any repaint.
		app._previewMove("elena", { x: 20, y: 30 });
		expect(line.style.display).toBe("");
	});

	// Escape can be pressed, or the map's ownership taken away, while a drag is in the air. The
	// drag layer puts the portrait back by dropping its transform; nothing else would put the
	// lines back.
	it("puts the lines back where they were when a drag is abandoned", () => {
		const { app, line } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		const dragged = line.attrs.d;
		app._endPreview({ elena: { x: 20, y: 30 } });
		expect(line.attrs.d).not.toBe(dragged);
		expect(startOf(line.attrs.d)[1]).toBeLessThan(40);
		expect(app._preview).toBeNull();
	});

	// On a real drop the write is already on its way and its repaint draws the same geometry over
	// the top. Putting the lines back first would flash every one of them to the old spot.
	it("leaves them where they were previewed when the drop is being written", () => {
		const { app, line } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		const dragged = line.attrs.d;
		app._endPreview(null);
		expect(line.attrs.d).toBe(dragged);
		expect(app._preview).toBeNull();
	});

	// Once per DRAG, not once per frame: this runs sixty times a second, and re-reading the flag
	// and re-walking the board each time would learn the same answers over and over.
	// Counted as "no more reads for eight frames than for one" rather than as a number, because on a
	// version 1 map finding which document the board is on reads the map's flag as well -- once, like
	// the rest.
	it("reads the map and finds the elements once for the whole gesture", () => {
		const one = boardWithLine();
		const readOne = vi.spyOn(one.entry, "getFlag");
		one.app._previewMove("elena", { x: 20, y: 30 });
		const eight = boardWithLine();
		const readEight = vi.spyOn(eight.entry, "getFlag");
		for (let i = 0; i < 8; i++) eight.app._previewMove("elena", { x: 20, y: 30 + i });
		expect(readOne.mock.calls.length).toBeGreaterThan(0);
		expect(readEight.mock.calls.length).toBe(readOne.mock.calls.length);
	});

	// A repaint throws away every element the preview was holding. Kept stale, the next drag would
	// write onto nodes that have left the document and nothing at all would move.
	it("forgets the elements it was holding when the board is repainted", async () => {
		const { app } = boardWithLine();
		app._previewMove("elena", { x: 20, y: 70 });
		expect(app._preview).not.toBeNull();
		await app.sync();
		expect(app._preview).toBeNull();
	});

	it("does nothing for a portrait that is no longer on the map", () => {
		const { app, line } = boardWithLine();
		expect(() => app._previewMove("nobody", { x: 40, y: 40 })).not.toThrow();
		expect(line.attrs.d).toBeUndefined();
	});
});

// ⚠ THE BUG THIS EXISTS TO CATCH, found by clicking a portrait in a real world: every face on
// every map answered "that person's sheet is no longer in this world", including the people plainly
// still in it. `resolveLinkedActor` reads `link.dataset ?? link`, so the hand-built object here has
// to be spelled the way a row's `data-` attributes are (`actorUuid`), and `{uuid}` is not an error
// it can report: it resolves nobody, which is indistinguishable from a deleted actor. Every other
// caller in the system hands it a real element and so never meets this.
// THE FAULT THIS EXISTS TO CATCH, and it is one a reader sees immediately and no test could feel.
// A caption sits IN its stroke: the line is broken for exactly the width of the words. That width
// is a character count times a constant until the words are in a document, and the constant
// overshoots this face by about a fifth -- which on the full sentences a caption now carries is
// well over a hundred pixels of line rubbed out for words that were never there. The board reads
// as a sentence floating in a hole with its line picking up again some way off.
describe("cutting each gap to the caption that actually painted", () => {
	/** A style object with the two things these paths write: properties and custom properties. */
	function styleOf() {
		const style = { props: {} };
		style.setProperty = (name, value) => { style.props[name] = value; };
		// READ BACK AS WELL AS WRITTEN, because the window asks a caption whether the reader has
		// set a size on it -- and a stand-in that only remembered would answer no to every one of
		// them, which is the answer that hides the bug this pins.
		style.getPropertyValue = name => style.props[name] ?? "";
		return style;
	}

	/** One piece of a drawn link. */
	function part(dataset) {
		const node = { dataset, attrs: {}, style: styleOf() };
		node.setAttribute = (name, value) => { node.attrs[name] = value; };
		return node;
	}

	/** The size the stylesheet sets a caption in where the reader has not asked for another. */
	const BASE_PX = 12;

	/** The size out of a canvas font shorthand, which is the only part of it that measures. */
	function fontPx(font) {
		return Number.parseFloat(/(\d+(?:\.\d+)?)px/.exec(font ?? "")?.[1]) || BASE_PX;
	}

	/**
	 * A document that can measure a caption, which is what the window asks for before it cuts
	 * anything. The real one is a canvas 2D context set to the face the stylesheet ended up
	 * painting in; this one charges a flat `perChar` so a test can say what a caption measured.
	 *
	 * ⚠ AND IT CHARGES BY THE SIZE IT WAS SET TO. The window re-assigns `ctx.font` per caption
	 * size and leans on the answer changing with it; a stand-in on a flat rate would measure a
	 * board cut at the wrong size as though it had been cut at the right one.
	 */
	function measuringDoc(perChar) {
		return {
			activeElement: null,
			createElement: () => {
				const ctx = {
					font: "",
					measureText: text => ({ width: text.length * perChar * (fontPx(ctx.font) / BASE_PX) }),
				};
				return { getContext: () => ctx };
			},
			// SVG and so by namespace, which is how the window mints a caption for a line that has
			// never carried one. Only the surface `mintCaption` touches.
			createElementNS: (ns, tag) => {
				const node = part({});
				node.tagName = tag;
				node.childNodes = [];
				node.append = child => { node.childNodes.push(child); };
				return node;
			},
			defaultView: {
				// ⚠ ASKED OF THE ELEMENT, not answered flat. A caption the reader has sized carries
				// the size as a custom property and the sheet resolves it into the `font-size`; a
				// stand-in that gave every caption the same size could not tell the two apart.
				getComputedStyle: node => ({
					fontStyle: "normal",
					fontWeight: "400",
					fontSize: node?.style?.getPropertyValue?.("--relmap-caption-px") || `${BASE_PX}px`,
					fontFamily: "serif",
				}),
			},
		};
	}

	// Two people far enough apart to carry a whole sentence between them, so the line is long
	// enough to break at all and the overshoot has somewhere to show.
	const TALKERS = {
		version: 1,
		nodes: {
			elena: { uuid: null, name: "Elena", img: "", x: 8, y: 50, note: "" },
			stefan: { uuid: null, name: "Stefan", img: "", x: 92, y: 50, note: "" },
		},
		edges: {
			link1: {
				a: "elena", b: "stefan", ink: "rose", dir: "none", note: "",
				label: "shut the great gate in his face and left him out all night",
			},
		},
	};

	/** A board whose one link has been drawn, its caption costing `perChar` pixels a character. */
	function drawn(perChar) {
		const made = windowFor(TALKERS);
		const line = part({ relmapLine: "link1" });
		const label = part({ relmapEdge: "link1" });
		const words = part({ relmapWords: "link1" });
		words.textContent = TALKERS.edges.link1.label;
		words.ownerDocument = measuringDoc(perChar);
		made.board.all = {
			"[data-relmap-line]": [line],
			"[data-relmap-edge]": [label],
			"[data-relmap-words]": [words],
			"[data-relmap-head]": [],
		};
		// What the render does before the markup lands: the shapes it built are held for exactly
		// this second pass.
		made.app._boardContext(made.app._plan());
		return { ...made, line, label, words };
	}

	/** How wide the hole in a broken `d` is, in board percentages. */
	function gapOf(d) {
		const [first, second] = d.split("M").filter(Boolean);
		const end = first.split("Q")[1].trim().split(/[ ,]/).slice(2).map(Number);
		const start = second.trim().split(" ")[0].split(",").map(Number);
		return Math.hypot(start[0] - end[0], start[1] - end[1]);
	}

	// The estimate charges 6.3 pixels a character; this caption paints at 5.2, which is what the
	// real face measures. Every one of those pixels was a pixel of stroke rubbed out for a word
	// that was never there.
	it("re-cuts the stroke to the measured caption instead of the guessed one", () => {
		const { app, line } = drawn(5.2);
		const guessed = app._drawn.shapes.get("link1").d;
		app._fitGapsToPaint();
		expect(line.attrs.d).toBeTruthy();
		expect(gapOf(line.attrs.d)).toBeLessThan(gapOf(guessed));
		expect((gapOf(guessed) - gapOf(line.attrs.d)) * 12).toBeGreaterThan(50);
	});

	it("leaves the two ends of the line exactly where the render put them", () => {
		const { app, line } = drawn(5.2);
		const whole = app._drawn.shapes.get("link1").curve;
		app._fitGapsToPaint();
		expect(line.attrs.d.startsWith(`M ${whole.from.left},${whole.from.top}`)).toBe(true);
		expect(line.attrs.d.endsWith(`${whole.to.left},${whole.to.top}`)).toBe(true);
	});

	// A caption is a straight run laid over a line that may be bowed, and which straight run
	// depends on how long the words are -- so cutting the sentence shorter re-seats it. On a line
	// with no bow in it at all, like this one, "re-seated" comes out as exactly where it already
	// was: what must never move is WHERE ALONG the line it sits, which the spreader settled.
	it("re-seats the caption on the words that painted, and never slides it along its line", () => {
		const { app, words, line } = drawn(5.2);
		const before = { ...app._drawn.shapes.get("link1").anchor };
		app._fitGapsToPaint();
		const after = app._drawn.shapes.get("link1").anchor;
		expect(after).toEqual(before);
		expect(words.attrs.x).toBe(Math.round((before.left * 1200) / 100));
		expect(words.attrs.transform).toBe(`rotate(${before.angle} ${words.attrs.x} ${words.attrs.y})`);
		expect(line.attrs.d).toBeTruthy();
	});

	// The measurement is kept for the live drag, which re-cuts these same gaps every frame and
	// must not ask the browser to lay the board out on any of them.
	it("keeps what it measured, so a dragged line breaks for the same words as a still one", () => {
		const { app } = drawn(5.2);
		app._fitGapsToPaint();
		const said = TALKERS.edges.link1.label;
		expect(app._drawn.painted.get("link1")).toBeCloseTo(said.length * 5.2, 6);
	});

	// SVG has no `text-overflow`, and a glyph past the end of its rail is simply not drawn -- so a
	// caption too long for the room its line has is cut HERE, with an ellipsis to say that it was.
	// The whole sentence is still in the tooltip.
	it("cuts a caption its line has no room for, and says so with an ellipsis", () => {
		const { app, words } = drawn(30);
		const room = app._drawn.shapes.get("link1").labelMax;
		app._fitGapsToPaint();
		expect(words.textContent.endsWith("…")).toBe(true);
		expect(words.textContent.length).toBeLessThan(TALKERS.edges.link1.label.length);
		expect(app._drawn.painted.get("link1")).toBeLessThanOrEqual(room);
	});

	// ⚠ AND THE CUT COMES WHEN THE ROOM RUNS OUT, NOT WHEN THE BOARD DOES. Two portraits close
	// enough together to leave no clear paper between them have a room of NOTHING (`captionRoomPx`),
	// and a room of nothing read as "nobody said" is how the whole sentence used to end up drawn
	// across both their faces. What is left is the ellipsis, which still says there is something
	// written here; the sentence itself is in the tooltip and in the tie bar.
	it("cuts a caption to its ellipsis where the two faces leave no room at all", () => {
		const tight = {
			...TALKERS,
			nodes: {
				elena: { ...TALKERS.nodes.elena, x: 46 },
				stefan: { ...TALKERS.nodes.stefan, x: 54 },
			},
		};
		const made = windowFor(tight);
		const line = part({ relmapLine: "link1" });
		const words = part({ relmapWords: "link1" });
		words.textContent = tight.edges.link1.label;
		words.ownerDocument = measuringDoc(5.2);
		made.board.all = {
			"[data-relmap-line]": [line],
			"[data-relmap-edge]": [part({ relmapEdge: "link1" })],
			"[data-relmap-words]": [words],
			"[data-relmap-head]": [],
		};
		made.app._boardContext(made.app._plan());
		expect(made.app._drawn.shapes.get("link1").labelMax).toBe(0);
		made.app._fitGapsToPaint();
		expect(words.textContent).toBe("…");
		// And no hole cut in a stroke with no room for one: the line between them stays whole.
		expect(line.attrs.d.split("M").filter(Boolean).length).toBe(1);
	});

	it("leaves the caption whole when it fits", () => {
		const { app, words } = drawn(5.2);
		app._fitGapsToPaint();
		expect(words.textContent).toBe(TALKERS.edges.link1.label);
	});

	it("leaves the guess standing where nothing on the board can be measured", () => {
		const made = drawn(5.2);
		made.words.ownerDocument = { activeElement: null };
		const guessed = made.app._drawn.shapes.get("link1").d;
		made.app._fitGapsToPaint();
		expect(made.line.attrs.d).toBeUndefined();
		expect(made.app._drawn.shapes.get("link1").d).toBe(guessed);
	});

	it("has nothing to re-cut before anything has been drawn, rather than throwing", () => {
		const { app } = windowFor(TALKERS);
		expect(() => app._fitGapsToPaint()).not.toThrow();
	});

	// ── What the reader is typing, on the line ────────────────────────────────
	//
	// THE TIE BAR HAS NO TEXT BOX ON IT. A caption is words drawn along a stroke, and the box that
	// used to stand on the bar showed the sentence somewhere other than the thing it belonged to --
	// so the letters land on the line as they are typed, with the same fit and the same hole cut
	// for them as a real paint, and nothing at all written to the document.

	it("puts what is being typed onto the caption at once", () => {
		const { app, words } = drawn(5.2);
		app._fitGapsToPaint();
		app._sayLine("link1", "wed in secret");
		expect(words.textContent).toBe("wed in secret");
	});

	// The gap is re-cut for the words that are actually there, so nothing on the line jumps when
	// the write finally lands half a second later.
	it("re-cuts the hole in the stroke for the words as they arrive", () => {
		const { app, line } = drawn(5.2);
		app._fitGapsToPaint();
		const long = gapOf(line.attrs.d);
		app._sayLine("link1", "wed");
		expect(gapOf(line.attrs.d)).toBeLessThan(long);
	});

	// ⚠ AND THE SHAPE'S OWN LABEL MOVES WITH IT. `_fitGapsToPaint` and the drag preview both re-cut
	// this line from that field: a font arriving or a portrait moving mid-sentence would otherwise
	// re-cut the gap for the words the reader has stopped saying.
	it("moves the line's own label with it, so a later re-cut agrees", () => {
		const { app, words } = drawn(5.2);
		app._fitGapsToPaint();
		app._sayLine("link1", "wed");
		app._fitGapsToPaint();
		expect(words.textContent).toBe("wed");
	});

	it("writes nothing to the document for a keystroke", () => {
		const { app, entry } = drawn(5.2);
		app._fitGapsToPaint();
		app._sayLine("link1", "wed in secret");
		expect(entry.updates).toEqual([]);
	});

	// ⚠ NOT FITTED AND NOT GAPPED WHILE THE CAPTIONS ARE AWAY. In that state the board shows this
	// caption and no other, and every stroke on it is healed: a hole under the one visible caption
	// would be the only broken line on the board, and an ellipsis would hide the tail of what the
	// reader is writing at the very size where they need all of it.
	it("neither cuts the sentence nor breaks the stroke while the captions are away", () => {
		const { app, root, words, line } = drawn(30);
		app._fitGapsToPaint();
		root.classList.add("captions-off");
		const before = line.attrs.d;
		const said = "a sentence far longer than this short line has any room at all for";
		app._sayLine("link1", said);
		expect(words.textContent).toBe(said);
		expect(line.attrs.d).toBe(before);
	});

	it("has nothing to say about a line that is not on the board", () => {
		const { app } = drawn(5.2);
		app._fitGapsToPaint();
		expect(() => app._sayLine("nobody", "wed")).not.toThrow();
	});

	// ── A line nobody has written on yet ──────────────────────────────────────
	//
	// THE COMMONEST WAY INTO `_sayLine` OF ALL, rather than a corner of it: draw a line, the bar
	// opens over it, type. A line with no label is given no seat and no caption by the paint, so
	// there was nothing on the board for the letters to land on -- and since the bar's own field is
	// clipped to a pixel, the reader's first word showed up nowhere at all until the debounced
	// write came back round half a second later.

	/** A board whose one link has never been written on: a stroke, and no caption anywhere. */
	function bare() {
		const graph = { ...TALKERS, edges: { link1: { ...TALKERS.edges.link1, label: "" } } };
		const made = windowFor(graph);
		const doc = measuringDoc(5.2);
		const line = part({ relmapLine: "link1" });
		line.ownerDocument = doc;
		const layer = el();
		layer.ownerDocument = doc;
		layer.childNodes = [];
		layer.append = child => { layer.childNodes.push(child); };
		made.board.children[".stonetop-relmap-labels"] = layer;
		made.board.all = {
			"[data-relmap-line]": [line],
			"[data-relmap-edge]": [],
			"[data-relmap-words]": [],
			"[data-relmap-head]": [],
		};
		made.app._boardContext(made.app._plan());
		return { ...made, line, layer };
	}

	it("mints a caption for a line that has never carried one, so the first letter shows at once", () => {
		const { app, layer } = bare();
		app._fitGapsToPaint();
		app._sayLine("link1", "wed");
		const [group] = layer.childNodes;
		expect(group?.attrs["data-relmap-edge"]).toBe("link1");
		expect(group.attrs["data-relmap-who"]).toBe("elena stefan");
		const [words] = group.childNodes;
		expect(words.attrs["data-relmap-words"]).toBe("link1");
		expect(words.attrs.class).toBe("stonetop-relmap-label-text");
		expect(words.textContent).toBe("wed");
	});

	// One caption and not one per keystroke: the second letter finds the first letter's caption in
	// the index it was filed in, and the hole in the stroke is cut for it as for any other.
	it("cuts the hole for the caption it minted, and mints only the one", () => {
		const { app, line, layer } = bare();
		app._fitGapsToPaint();
		app._sayLine("link1", "wed");
		app._sayLine("link1", "wed in secret");
		expect(layer.childNodes).toHaveLength(1);
		expect(layer.childNodes[0].childNodes[0].textContent).toBe("wed in secret");
		expect(gapOf(line.attrs.d)).toBeGreaterThan(0);
	});

	// NOTHING WRITTEN ON IT IS NOT A CAPTION OF NO WORDS. Rubbing out what was typed gives back the
	// line the reader started with, which is exactly what the next real paint gives them: a line
	// with no label is given no seat and no hole at all.
	it("takes the words away and heals the stroke when the caption is rubbed out", () => {
		const { app, words, line } = drawn(5.2);
		app._fitGapsToPaint();
		app._sayLine("link1", "");
		expect(words.textContent).toBe("");
		expect(line.attrs.d).toBe(app._drawn.shapes.get("link1").unbroken);
		expect(app._drawn.painted.has("link1")).toBe(false);
	});

	// AND IT COMES BACK. The seat went with the words, so a reader who carries on typing after
	// clearing what they had is the same case as the line that never carried a caption at all.
	it("writes on the line again after the caption has been cleared", () => {
		const { app, words } = drawn(5.2);
		app._fitGapsToPaint();
		app._sayLine("link1", "");
		app._sayLine("link1", "wed");
		expect(words.textContent).toBe("wed");
		expect(app._drawn.shapes.get("link1").anchor).toBeTruthy();
	});

	// ── The size the board's captions are measured at ─────────────────────────
	//
	// ONE NUMBER FOR THE WHOLE BOARD, and it is the size the SHEET sets: what the zoom rule asks
	// about, and what every caption the reader has not resized is cut and gapped against. Read off
	// whichever caption the index happened to hold first, a single line set in thirty-two answered
	// for all of them -- the ordinary captions cut to about half the words that fit, their holes
	// opened twice as wide as the words in them, and a board claiming to show writing twice the
	// size it was actually showing.

	const PAIR = {
		version: 1,
		nodes: {
			...TALKERS.nodes,
			marta: { uuid: null, name: "Marta", img: "", x: 8, y: 92, note: "" },
		},
		edges: {
			link1: { ...TALKERS.edges.link1 },
			link2: {
				a: "elena", b: "marta", ink: "moss", dir: "none", note: "", label: "wed", size: 32,
			},
		},
	};

	/** That board drawn, with the RESIZED line first in the markup the index is walked out of. */
	function drawnPair(perChar) {
		const made = windowFor(PAIR);
		const doc = measuringDoc(perChar);
		const parts = ["link2", "link1"].map(id => {
			const line = part({ relmapLine: id });
			const words = part({ relmapWords: id });
			words.textContent = PAIR.edges[id].label;
			words.ownerDocument = doc;
			if (PAIR.edges[id].size) {
				words.style.setProperty("--relmap-caption-px", `${PAIR.edges[id].size}px`);
			}
			return { line, words };
		});
		made.board.all = {
			"[data-relmap-line]": parts.map(one => one.line),
			"[data-relmap-edge]": [],
			"[data-relmap-words]": parts.map(one => one.words),
			"[data-relmap-head]": [],
		};
		made.app._boardContext(made.app._plan());
		return { ...made, big: parts[0], plain: parts[1] };
	}

	it("takes the board's caption size from a line nobody has resized", () => {
		const { app } = drawnPair(5.2);
		app._fitGapsToPaint();
		expect(app._drawn.captionPx).toBe(12);
	});

	it("cuts an ordinary caption at the sheet's size, however big the line beside it is set", () => {
		const { app, plain } = drawnPair(5.2);
		app._fitGapsToPaint();
		expect(plain.words.textContent).toBe(TALKERS.edges.link1.label);
		expect(app._drawn.painted.get("link1"))
			.toBeCloseTo(TALKERS.edges.link1.label.length * 5.2, 6);
	});

	// The line the reader DID resize is still measured at its own size: a caption half again as big
	// has words half again as wide, and one cut against the board's ordinary size would run on past
	// both ends of the line it belongs to.
	it("still measures a resized line at the size that line is set in", () => {
		const { app } = drawnPair(5.2);
		app._fitGapsToPaint();
		expect(app._drawn.painted.get("link2")).toBeCloseTo(3 * 5.2 * (32 / 12), 6);
	});

	// A FACE NOTHING HAS PAINTED WITH YET IS NOT A PENDING LOAD, so `document.fonts.ready` resolves
	// perfectly happily while the face this board is about to be set in has never been fetched.
	// Measured in the fallback, every rail on the board comes out cut for the wrong words, and a
	// caption longer than its rail loses whatever falls off the end of it.
	it("asks the document for the face it is about to measure in, and measures again once it lands", async () => {
		const made = drawn(5.2);
		let arrived = false;
		const asked = [];
		made.root.ownerDocument.fonts = {
			check: font => { asked.push(font); return arrived; },
			load: () => { arrived = true; return Promise.resolve([]); },
		};
		made.app._fitGapsToPaint();
		expect(asked[0]).toContain("12px");
		expect(made.app._awaitingFonts).toBe(true);
		await Promise.resolve();
		await Promise.resolve();
		expect(made.app._awaitingFonts).toBe(false);
		// And having landed, the board is measured again rather than left cut for the fallback.
		expect(asked.length).toBeGreaterThan(1);
	});
});

describe("opening the sheet behind a portrait", () => {
	const WITH_ACTORS = {
		version: 1,
		nodes: {
			elena: { uuid: "Actor.a1", name: "Elena", img: "", x: 20, y: 30, note: "" },
			nobody: { uuid: null, name: "The Miller", img: "", x: 70, y: 30, note: "" },
		},
		edges: {},
	};

	let sheet;
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn() } };
		sheet = { render: vi.fn() };
		globalThis.fromUuid = async uuid => (uuid === "Actor.a1" ? { sheet } : null);
	});

	it("opens the actor's sheet, rather than saying they are gone", async () => {
		const { app } = windowFor(WITH_ACTORS);
		await app._openPerson("elena");
		expect(sheet.render).toHaveBeenCalledWith(true);
		expect(globalThis.ui.notifications.warn).not.toHaveBeenCalled();
	});

	it("still says so when the actor really has been deleted", async () => {
		const gone = { ...WITH_ACTORS, nodes: { ...WITH_ACTORS.nodes } };
		gone.nodes.elena = { ...gone.nodes.elena, uuid: "Actor.zz" };
		const { app } = windowFor(gone);
		await app._openPerson("elena");
		expect(sheet.render).not.toHaveBeenCalled();
		expect(globalThis.ui.notifications.warn).toHaveBeenCalled();
	});

	// Somebody on the map who never had a sheet: a settlement the ratings import brought in, or a
	// name typed onto the board. A different sentence, and not a warning.
	it("says something else for somebody who has no sheet at all", async () => {
		const { app } = windowFor(WITH_ACTORS);
		await app._openPerson("nobody");
		expect(globalThis.ui.notifications.info).toHaveBeenCalled();
		expect(globalThis.ui.notifications.warn).not.toHaveBeenCalled();
	});
});

// THE DASHED RIM IS A MARK, AND A MARK HAS TO BE LEARNED. A reader meeting one for the first time
// has no way to tell a deleted actor from a decoration, so the words are in the tooltip — which is
// also the face's accessible name, so the reader on a magnifier and the reader on a screen reader
// are told the same thing by the same string, and neither has to click the face to find out.
describe("what a portrait says when it is rested on", () => {
	const CAST = {
		version: 1,
		nodes: {
			elena: { uuid: "Actor.a1", name: "Elena", img: "", x: 20, y: 30, note: "" },
			ghost: { uuid: "Actor.zz", name: "Tobin", img: "", x: 40, y: 30, note: "" },
			nobody: { uuid: null, name: "The Miller", img: "", x: 70, y: 30, note: "" },
		},
		edges: {},
	};

	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		globalThis.fromUuidSync = uuid => (uuid === "Actor.a1" ? { name: "Elena", img: "" } : null);
	});

	const tooltips = ({ isOwner = true } = {}) => {
		const { app } = windowFor(CAST, { isOwner });
		const context = app._boardContext(app._plan());
		return Object.fromEntries(context.nodes.map(node => [node.id, node.tooltip]));
	};

	// WHO THEY ARE AND NOTHING ELSE (user, 2026-12-20: a paragraph of instructions on every face was
	// too much on a hover). The gestures are the wiki's to teach.
	it("names a deleted actor in words, briefly", () => {
		expect(tooltips().ghost).toBe("Tobin (deleted actor)");
	});

	it("is the bare name for somebody with a sheet, on a board the reader may edit or only look at", () => {
		expect(tooltips().elena).toBe("Elena");
		expect(tooltips({ isOwner: false }).elena).toBe("Elena");
	});

	// Somebody typed onto the board who never had an actor was not DELETED and must not be told
	// they were. `missing` is uuid-AND-no-actor, and the tooltip reads that same flag rather than
	// asking its own question — the two cannot drift apart.
	it("says nothing of the kind about somebody who never had an actor", () => {
		expect(tooltips().nobody).toBe("The Miller");
	});

	it("teaches no gesture on any face", () => {
		for (const said of Object.values(tooltips())) {
			expect(said).not.toMatch(/click|drag/i);
		}
	});

	// THE LABEL UNDER THE NAME is this map's, never the actor's, and the face says it too: a reader on
	// a screen reader hears "Elena, Iron Knight" where a sighted one reads the chip under the face.
	it("carries the label under the name, off this map, and says it on the face", () => {
		const cast = foundry.utils.deepClone(CAST);
		cast.nodes.elena.subtitle = "Iron Knight";
		cast.nodes.nobody.subtitle = "Deceased";
		const { app } = windowFor(cast, { isOwner: false });
		const nodes = Object.fromEntries(app._boardContext(app._plan()).nodes.map(node => [node.id, node]));
		expect(nodes.elena.subtitle).toBe("Iron Knight");
		expect(nodes.ghost.subtitle).toBe("");
		expect(nodes.nobody.tooltip).toBe("The Miller, Deceased");
		expect(nodes.elena.tooltip).toMatch(/^Elena, Iron Knight\b/);
		// The name itself stays the name: it is what every other sentence about them uses.
		expect(nodes.elena.name).toBe("Elena");
	});

	// THE LABEL'S BAR is placed off the PAINT, under the name: where the label sits.
	it("hands the label's bar the person as painted, with its point under their name", () => {
		const cast = foundry.utils.deepClone(CAST);
		cast.nodes.elena.subtitle = "Iron Knight";
		const { app } = windowFor(cast);
		app._boardContext(app._plan());
		const held = app._personAt("elena");
		expect(held.node.subtitle).toBe("Iron Knight");
		expect(held.at.left).toBe(20);
		expect(held.at.top).toBeGreaterThan(30);
		expect(app._personAt("somebody-else")).toBeNull();
	});

	// WHERE THE WORDS STAND, AND THE ITALICS, for the board; a label's lines heard as a list.
	it("carries each person's side and italics, and says a label's lines one after another", () => {
		const cast = foundry.utils.deepClone(CAST);
		cast.nodes.elena.subtitle = "The Iron Knight\nLord of the Vale";
		cast.nodes.elena.side = "left";
		cast.nodes.elena.italic = false;
		const { app } = windowFor(cast, { isOwner: false });
		const nodes = Object.fromEntries(app._boardContext(app._plan()).nodes.map(node => [node.id, node]));
		expect(nodes.elena).toMatchObject({ side: "left", upright: true });
		expect(nodes.ghost).toMatchObject({ side: "below", upright: false });
		expect(nodes.elena.tooltip).toMatch(/^Elena, The Iron Knight, Lord of the Vale\b/);
	});

	// Words standing over or beside the face leave the bar to open just under the face itself.
	it("opens the bar just under the face for somebody whose words stand elsewhere", () => {
		const cast = foundry.utils.deepClone(CAST);
		cast.nodes.elena.subtitle = "Iron Knight";
		const below = windowFor(cast).app;
		below._boardContext(below._plan());
		cast.nodes.elena.side = "above";
		const above = windowFor(cast).app;
		above._boardContext(above._plan());
		expect(above._personAt("elena").at.top).toBeLessThan(below._personAt("elena").at.top);
		expect(above._personAt("elena").at.top).toBeGreaterThan(30);
	});
});

// THE MARK BEHIND THE TRASH CAN. A right press on a portrait arms one (utils/relmap-drag.js
// decides what counts as one); this is the window putting the class on the portrait it belongs to,
// and taking it off everybody else.
describe("arming one person's trash can", () => {
	/** A root whose `querySelectorAll` answers with portraits, the way a rendered board's does. */
	const boardOf = (app, ids = ["elena", "stefan"]) => {
		const nodes = ids.map(id => el({ dataset: { relmapNode: id } }));
		app._root.all["[data-relmap-node]"] = nodes;
		return Object.fromEntries(nodes.map((node, at) => [ids[at], node]));
	};
	const armed = node => node.classList.contains("is-arming");

	it("marks the person asked for and nobody else", () => {
		const { app } = windowFor();
		const nodes = boardOf(app);
		app._armRemove("stefan");
		expect(armed(nodes.stefan)).toBe(true);
		expect(armed(nodes.elena)).toBe(false);
		expect(app._armed).toBe("stefan");
	});

	// ONE AT A TIME. The sweep is what guarantees it: a second can left open on somebody the reader
	// has stopped pointing at is a delete button nobody asked for, sitting on a face.
	it("moves the can rather than leaving two of them out", () => {
		const { app } = windowFor();
		const nodes = boardOf(app);
		app._armRemove("stefan");
		app._armRemove("elena");
		expect(armed(nodes.stefan)).toBe(false);
		expect(armed(nodes.elena)).toBe(true);
	});

	// How every ordinary click closes it: the drag layer answers `null`, and nobody is armed.
	it("puts every can away when asked for nobody", () => {
		const { app } = windowFor();
		const nodes = boardOf(app);
		app._armRemove("elena");
		app._armRemove(null);
		expect(armed(nodes.elena)).toBe(false);
		expect(app._armed).toBe("");
	});

	// ⚠ SOMEBODY NO LONGER ON THE BOARD IS NOBODY, exactly as the lit web has it. This is put back
	// after every repaint, and the repaint may be the one that carried that very person off -- the
	// reader's own removal landing, or another player's. Written back from what the sweep actually
	// found, so the state can never name a portrait that is not there.
	it("forgets a person the board no longer has", () => {
		const { app } = windowFor();
		boardOf(app, ["elena"]);
		app._armed = "stefan";
		app._armRemove("stefan");
		expect(app._armed).toBe("");
	});

	// A window with no markup yet still has to remember the answer, or the mark is lost between
	// the gesture and the paint that would show it.
	it("holds the answer while there is no board to paint it on", () => {
		const { app } = windowFor();
		app._root = null;
		app._armRemove("elena");
		expect(app._armed).toBe("elena");
	});

	// It belonged to the board being left, and `_armRemove` would only have to throw it away again
	// on the next paint. Same reason `_lit` goes.
	it("drops the can when the reader switches board", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._armed = "elena";
		app.showPage("p2");
		expect(app._armed).toBe("");
	});
});

describe("who may change a map", () => {
	it("is editable by an owner and by nobody else", () => {
		const owner = windowFor(TWO_PEOPLE, { isOwner: true }).app;
		expect(owner.canEdit).toBe(true);
		expect(owner.canEdit).toBe(true);

		const reader = windowFor(TWO_PEOPLE, { isOwner: false }).app;
		expect(reader.canEdit).toBe(false);
		expect(reader.canEdit).toBe(false);
	});

	// OPENS READY TO EDIT. A lock used to stand in front of this, closed on open, so that nobody
	// nudged a portrait while reaching for the board. It asked the deliberate question of everyone
	// including the person who had come to move somebody, which is most of the people who open a
	// map at all, so it is gone: permission is the whole of the gate.
	it("opens ready to edit, for an owner", () => {
		const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
		expect(app.canEdit).toBe(true);
	});
});

// ── Which board is the party's ──────────────────────────────────────────────────────────────
//
// The board called "The Party" seats the party by itself when the primary GM opens the map, and
// knowing that it IS that board is what decides whether "Match answers to people" is offered. There
// is no longer a button asking for the seating pass out loud: somebody missing from the board is
// dragged on or added by hand.
describe("the party board's role", () => {

	/** A window on a map whose party board is `PARTY_PAGE`, standing on the page given. */
	const on = (pageId, { isOwner = true, primary = true } = {}) => {
		const made = windowFor(TWO_PEOPLE, { isOwner });
		const pages = [
			{ id: "board1", name: "The people of Stonetop", flags: {} },
			{ id: "party1", name: "The Party", flags: { "stonetop-pwd": { relationshipPartyBoard: true } } },
		];
		for (const page of pages) {
			page.getFlag = (scope, key) => page.flags[scope]?.[key] ?? null;
			page.sort = 0;
		}
		// `listMapPages` keeps only pages carrying a graph, so both need one.
		for (const page of pages) {
			page.flags["stonetop-pwd"] = { ...page.flags["stonetop-pwd"], relationshipMap: { nodes: {}, edges: {} } };
		}
		made.entry.pages = { contents: pages };
		made.app._pageId = pageId;
		globalThis.game.users = primary
			? { activeGM: { id: "u1" } }
			: { activeGM: { id: "somebody-else" } };
		return made;
	};

	// ⚠ ASKED OF THE PAGE AND NEVER OF ITS NAME. The board is renameable like any other, and a table
	// that calls it "Us" must not lose the tools that belong to it.
	it("knows the party board even after it has been renamed", () => {
		const { app, entry } = on("party1");
		entry.pages.contents[1].name = "Us";
		expect(mapBoardRole(app.mapPage)).toBe("party");
	});

	it("is not the board the reader is on when they are on another one", () => {
		expect(mapBoardRole(on("board1").app.mapPage)).toBe("");
	});

	// ⚠ THE SEATING PASS IS THE PRIMARY GM'S ALONE, now that nothing else can ask for it. It runs
	// unasked on every client that may edit and mints fresh ids, so two people opening the map in
	// the same minute would each write the same missing line under a different id.
	it("does not seat the party on a client that is not the primary GM", async () => {
		const { app } = on("party1", { primary: false });
		expect(await app._syncPartyPage()).toBe(null);
	});

	// The button that used to sit on the bar is gone, so the action it answered to is gone with it:
	// a stray press does nothing rather than reaching the seating pass from a client that must not
	// run it.
	it("has no refresh action left on the tool bar", async () => {
		const { app } = on("party1");
		app._syncPartyPage = vi.fn();
		await app._onToolClick({ currentTarget: { dataset: { relmapAction: "refreshparty" } } });
		expect(app._syncPartyPage).not.toHaveBeenCalled();
	});
});

// ── Which board is the village's ────────────────────────────────────────────────────────────
//
// The other board that fills itself: the map's own board takes on the steading's Residents roster
// when the map is opened. Nothing asks for that pass out loud any more, so a resident taken off the
// board stays off, and the way back is to drag them on or add them by hand.
describe("the village board's role", () => {

	/** A window on a map whose village board is `village1`, standing on the page given. */
	const on = (pageId, { isOwner = true, primary = true } = {}) => {
		const made = windowFor(TWO_PEOPLE, { isOwner });
		const pages = [
			{ id: "party1", name: "The Party", flags: { "stonetop-pwd": { relationshipPartyBoard: true } } },
			{ id: "village1", name: "Stonetop", flags: { "stonetop-pwd": { relationshipVillageBoard: { seated: [] } } } },
		];
		for (const page of pages) {
			page.flags["stonetop-pwd"] = { ...page.flags["stonetop-pwd"], relationshipMap: { nodes: {}, edges: {} } };
			page.getFlag = (scope, key) => page.flags[scope]?.[key] ?? null;
			page.sort = 0;
		}
		made.entry.pages = { contents: pages };
		made.app._pageId = pageId;
		globalThis.game.users = primary
			? { activeGM: { id: "u1" } }
			: { activeGM: { id: "somebody-else" } };
		return made;
	};

	// By the flag, never by the name: this board is the one named after the map, and renaming a map
	// is an ordinary thing to do.
	it("knows the village board even after it has been renamed", () => {
		const { app, entry } = on("village1");
		entry.pages.contents[1].name = "Home";
		expect(mapBoardRole(app.mapPage)).toBe("village");
	});

	it("is not the board the reader is on when they are on the party's", () => {
		expect(mapBoardRole(on("party1").app.mapPage)).not.toBe("village");
	});

	// The same guard the party board keeps, and for the same reason: the pass runs unasked on every
	// client that may edit and mints fresh ids.
	it("does not seat the village on a client that is not the primary GM", async () => {
		const { app } = on("village1", { primary: false });
		expect(await app._syncVillagePage()).toBe(null);
	});

	it("has no refresh action left on the tool bar", async () => {
		const { app } = on("village1");
		app._syncVillagePage = vi.fn();
		await app._onToolClick({ currentTarget: { dataset: { relmapAction: "refreshvillage" } } });
		expect(app._syncVillagePage).not.toHaveBeenCalled();
	});
});

describe("opening a map", () => {
	// AppV1 resolves an Application's element by its id, so two windows sharing one id both resolve
	// to the FIRST one's frame: the second paints into the first's window and the first's handlers
	// are left bound to nodes nothing will re-render. Several named maps is exactly that case.
	it("gives each map its own window id", () => {
		// Defined on the prototype rather than spied: `render` is inherited from the Application
		// stand-in, and there is no own property for a spy to replace.
		RelationshipMapWindow.prototype.render = vi.fn();
		openRelationshipMap(entryFor(TWO_PEOPLE, { id: "map1" }));
		openRelationshipMap(entryFor(TWO_PEOPLE, { id: "map2" }));
		expect(opened).toEqual(["stonetop-relmap-map1", "stonetop-relmap-map2"]);
		expect(new Set(opened).size).toBe(2);
		delete RelationshipMapWindow.prototype.render;
	});

	it("raises the window already showing a map rather than stacking a second", () => {
		const showing = { render: vi.fn(), bringToTop: vi.fn() };
		alreadyOpen = showing;
		openRelationshipMap(entryFor(TWO_PEOPLE, { id: "map1" }));
		expect(showing.bringToTop).toHaveBeenCalled();
		expect(showing.render).not.toHaveBeenCalled();
	});

	it("opens nothing for no entry", () => {
		expect(openRelationshipMap(null)).toBeNull();
		expect(opened).toEqual([]);
	});

	// POPPING A BOARD OUT OF A SHEET INTO A WINDOW. The button that runs this is rendered only
	// on the steading sheet's tab (dialogs/RelationshipMapPanel.js sets `canPopOut`), but the
	// method is the window's, because what it says is true of any surface: bring up a window on
	// the board in front of me.
	it("opens a window on the very board the reader is looking at", () => {
		RelationshipMapWindow.prototype.render = vi.fn();
		const { app } = windowFor(TWO_PEOPLE, { pageId: "p2" });
		app._pageId = "p2";
		app._popOut();
		expect(opened).toEqual(["stonetop-relmap-map1"]);
		delete RelationshipMapWindow.prototype.render;
	});

	// ⚠ A READER PRESSES THIS WHILE LOOKING AT ONE PARTICULAR BOARD OF THE MAP. A window that
	// opened on whichever page comes first would be a different picture than the one they were
	// pointing at, which reads as the button opening the wrong thing.
	it("hands the window the page that was up, and asks for none when there is none", () => {
		const showing = { render: vi.fn(), bringToTop: vi.fn(), showPage: vi.fn() };
		alreadyOpen = showing;
		const { app } = windowFor();
		app._pageId = "p3";
		app._popOut();
		expect(showing.showPage).toHaveBeenCalledWith("p3");

		showing.showPage.mockClear();
		app._pageId = null;
		app._popOut();
		expect(showing.showPage).not.toHaveBeenCalled();
	});

	it("pops nothing out of a map that has gone", () => {
		const { app } = windowFor();
		app._entry = null;
		app._entryId = "gone";
		expect(app._popOut()).toBeNull();
		expect(opened).toEqual([]);
	});
});

// ── Turning the words off ────────────────────────────────────────────────────
//
// A village board carries a hundred captioned lines, and at the zoom that fits the whole of it
// into the window the writing is a grey thicket over the diagram: the shape of who knows whom,
// which is the question a whole board is being looked at to answer, is exactly what the words
// bury. The box in the corner takes them off.
//
// WHAT HAS TO HOLD. It is one reader's own view and it writes nothing — no caption is changed or
// rubbed out, and nobody else's window moves. It must survive a repaint, because a change from the
// far end of the table is not a reason to put the words back under somebody who turned them off.
// And the holes cut in the strokes for the words have to close: a gap is a length missing from the
// path data, so no stylesheet can heal it, and a board of lines with breaks in them for nothing
// reads as a broken diagram rather than a quiet one.

describe("turning the words off", () => {
	/** A board with one line's markup on it, as `_paintLineGaps` expects to find it. */
	function boardWithStroke() {
		const made = windowFor();
		const line = el({ dataset: { relmapLine: "link1" } });
		line.attrs = {};
		line.setAttribute = (key, value) => { line.attrs[key] = value; };
		made.board.all["[data-relmap-line]"] = [line];
		made.app._drawn = {
			shapes: new Map([["link1", {
				curve: { d: "M 0,0 L 100,0" },
				d: "M 0,0 L 40,0 M 60,0 L 100,0",
				unbroken: "M 0,0 L 100,0",
			}]]),
		};
		return { ...made, line };
	}

	it("draws the words while the box is clear", async () => {
		const { app, root } = windowFor();
		await app.sync();
		expect(root.classList.contains("captions-off")).toBe(false);
	});

	it("takes them off the whole board when it is ticked, and puts them back", () => {
		const { app, root } = windowFor();
		app._toggleLabels({ checked: true });
		expect(app._hideLabels).toBe(true);
		expect(root.classList.contains("captions-off")).toBe(true);

		app._toggleLabels({ checked: false });
		expect(app._hideLabels).toBe(false);
		expect(root.classList.contains("captions-off")).toBe(false);
	});

	// ⚠ NEITHER A RENDER NOR A REPAINT, which is the difference between this and the filter that
	// used to stand here. That one took whole LINES out of the picture, and lines are measured, so
	// every fan and dodge had to be worked out again. Words are only painted: the class is the
	// whole of the change, and the reader keeps the corner they had zoomed into.
	it("neither re-renders the window nor redraws the board", async () => {
		const { app, board } = windowFor();
		await app.sync();
		const drawn = board.innerHTML;
		app.render.mockClear();
		app._toggleLabels({ checked: true });
		expect(app.render).not.toHaveBeenCalled();
		expect(board.innerHTML).toBe(drawn);
	});

	// Said out loud, because on a board zoomed out past the size at which captions are drawn at
	// all, ticking this changes nothing anybody can see.
	it("says which way it went", () => {
		const { app, live } = windowFor();
		app._toggleLabels({ checked: true });
		expect(live.textContent).toBeTruthy();
	});

	// ⚠ THE HALF NO STYLESHEET CAN DO. Every line is drawn broken, with a length of it cut out
	// exactly where its caption sits, so a board with the words off would otherwise be a web of
	// lines with conspicuous holes in them for nothing.
	it("heals the holes cut in the strokes, and cuts them again", () => {
		const { app, line } = boardWithStroke();
		app._toggleLabels({ checked: true });
		expect(line.attrs.d).toBe("M 0,0 L 100,0");
		app._toggleLabels({ checked: false });
		expect(line.attrs.d).toBe("M 0,0 L 40,0 M 60,0 L 100,0");
	});

	// A change from the far end of the table repaints the board, and the box and the class both sit
	// outside it. Written back all the same: a state settled in the render alone is one a repaint
	// would silently undo the first time anybody else moved a portrait.
	it("keeps the words off through a repaint somebody else caused", async () => {
		const { app, root } = windowFor();
		const box = el({ tagName: "INPUT", type: "checkbox", checked: false });
		root.children["[data-relmap-action='hidelabels']"] = box;
		app._toggleLabels({ checked: true });
		await app.sync();
		expect(root.classList.contains("captions-off")).toBe(true);
		expect(box.checked).toBe(true);
	});

	// ⚠ THE ONE CONTROL IN HERE A PLAYER CAN PRESS, and gated in the TOOLS table rather than by
	// where it happens to be written. The person most in need of quieting a hundred captions is
	// exactly the reader who may not touch them.
	it("works for a reader who may only look, and writes nothing", async () => {
		const { app, root, entry } = windowFor(TWO_PEOPLE, { isOwner: false });
		await app._onToolClick({ currentTarget: { dataset: { relmapAction: "hidelabels" }, checked: true } });
		expect(root.classList.contains("captions-off")).toBe(true);
		expect(entry.updates).toEqual([]);
		// And every caption is still exactly where it was, for everybody.
		expect(readGraph(entry).edges.link1.label).toBe("exes");
	});
});

// ── The lit person's captions ───────────────────────────────────────────────
//
// ⚠ THE RULE THIS SUITE EXISTS TO HOLD. Dimming the quiet captions used to be an `opacity` on
// each of a hundred `<g>` elements, and opacity on a group costs the browser an offscreen buffer
// apiece -- a hundred of them, thrown away and rebuilt every time the pointer crossed onto or off
// a portrait. One opacity on the layer as a whole costs one.
//
// So the layer is dimmed entire, and the captions that should stay bright are drawn AGAIN in a
// second layer over the top. (What makes a hundred captions affordable in the first place is that
// the words are set STRAIGHT rather than warped onto a rail: 1.2ms a raster tile against 73ms. See
// tests/styles/relationship-map-inks.test.js.)
describe("lighting one person's web", () => {
	/** An element with just enough of the DOM for the copy to be made and stripped. */
	function node(tag, { classes = [], attrs = {}, kids = [] } = {}) {
		const self = {
			tagName: tag,
			attrs: { ...attrs },
			kids: [...kids],
			classList: {
				_set: new Set(classes),
				add(c) { this._set.add(c); },
				remove(c) { this._set.delete(c); },
				contains(c) { return this._set.has(c); },
			},
			style: {},
			getAttribute(name) { return self.attrs[name] ?? null; },
			hasAttribute(name) { return name in self.attrs; },
			setAttribute(name, value) { self.attrs[name] = String(value); },
			removeAttribute(name) { delete self.attrs[name]; },
			appendChild(child) { self.kids.push(child); child.parent = self; return child; },
			replaceChildren(...next) { self.kids = next; },
			remove() { self.parent?.replaceChildren(...self.parent.kids.filter(k => k !== self)); },
			// Deep enough for the copy: every descendant, the ones wearing one class, or one attribute.
			querySelectorAll(sel) {
				const walk = el => el.kids.flatMap(k => [k, ...walk(k)]);
				const every = walk(self);
				if (sel === "*") return every;
				if (sel.startsWith("[")) return every.filter(k => sel.slice(1, -1) in k.attrs);
				return every.filter(k => k.classList.contains(sel.slice(1)));
			},
			querySelector(sel) { return self.querySelectorAll(sel)[0] ?? null; },
			cloneNode() {
				const copy = node(tag, {
					classes: [...self.classList._set],
					attrs: { ...self.attrs },
				});
				for (const kid of self.kids) copy.appendChild(kid.cloneNode(true));
				return copy;
			},
		};
		for (const kid of self.kids) kid.parent = self;
		return self;
	}

	/** One caption as the board really carries it: a group and the words in it, placed and turned
	 * about a point. There is no rail: warped text that is also stroked costs a repaint per raster
	 * tile, so the captions are straight `<text>` and the `<path>` they used to run along is gone. */
	function caption(id, { lit = false } = {}) {
		const words = node("text", {
			classes: ["stonetop-relmap-label-text"],
			attrs: {
				role: "button", tabindex: "0", "data-relmap-words": id,
				"aria-label": id + ". Click to change or delete this line.", "data-tooltip-text": id,
				x: "10", y: "20", transform: "rotate(15 10 20)",
			},
		});
		return node("g", {
			classes: lit ? ["stonetop-relmap-label", "is-lit"] : ["stonetop-relmap-label"],
			attrs: { "data-relmap-edge": id, "data-relmap-who": "elena stefan" },
			kids: [words],
		});
	}

	/** A window whose board carries three captions, two of them on the lit person's web. */
	function boardWithCaptions() {
		const { app, root } = windowFor();
		const captions = [caption("e1", { lit: true }), caption("e2", { lit: true }), caption("e3")];
		const lift = node("svg", { classes: ["stonetop-relmap-labels-lit"] });
		root.children[".stonetop-relmap-labels-lit"] = lift;
		root.all[".stonetop-relmap-labels .stonetop-relmap-label"] = captions;
		root.ownerDocument = { activeElement: null, createElement: () => node("div") };
		return { app, root, lift, captions };
	}

	it("draws a COPY of each lit caption into the layer over the top", () => {
		const { app, root, lift } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		expect(lift.kids).toHaveLength(2);
		expect(lift.kids.every(g => g.classList.contains("stonetop-relmap-label"))).toBe(true);
	});

	// ⚠ AND LEAVES THE ORIGINALS ALONE, which is the whole point: a caption that changed inside the
	// textured layer would re-warp every glyph on the board.
	it("never moves a caption out of the layer it was painted in", () => {
		const { app, root, captions } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		expect(captions).toHaveLength(3);
		expect(captions[0].attrs["data-relmap-edge"]).toBe("e1");
		expect(captions[0].querySelectorAll(".stonetop-relmap-label-text")).toHaveLength(1);
	});

	// A COPY IS NOT A TARGET. The caption it copies is still in the layer above, still focusable and
	// still what a click means; a second one would be announced twice and aimable twice.
	it("strips everything that would make the copy a second button", () => {
		const { app, root, lift } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		const [copy] = lift.kids;
		const [words] = copy.querySelectorAll(".stonetop-relmap-label-text");
		expect(copy.attrs["data-relmap-edge"]).toBeUndefined();
		expect(copy.attrs["data-relmap-who"]).toBeUndefined();
		expect(words.attrs.role).toBeUndefined();
		expect(words.attrs.tabindex).toBeUndefined();
		expect(words.attrs["aria-label"]).toBeUndefined();
		expect(words.attrs["data-tooltip-text"]).toBeUndefined();
	});

	// THE COPY IS DRAWN WHERE THE ORIGINAL IS. A caption is placed and turned by attributes on its
	// own `<text>`, so the clone lands over the caption it copies with nothing here to keep in step
	// -- which is the whole reason the highlight can be a copy at all.
	it("keeps the copy over the caption it was made from", () => {
		const { app, root, lift } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		const [copy] = lift.kids;
		const [words] = copy.querySelectorAll(".stonetop-relmap-label-text");
		expect(words.attrs.x).toBe("10");
		expect(words.attrs.y).toBe("20");
		expect(words.attrs.transform).toBe("rotate(15 10 20)");
	});

	// ⚠ ARRANGE MOVES THE WEB SIXTY TIMES A SECOND under a pointer resting on somebody. Emptying the layer
	// and cloning every lit caption again on each frame is the work the copy layer exists to save: a frame
	// moves the copies it already has, and only a new person lit, or a repaint, makes them again.
	it("moves the copies it has on a frame of Arrange, and makes them again only for a new person or paint", () => {
		const { app, root, lift, captions } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		const made = [...lift.kids];
		const [words] = captions[0].querySelectorAll(".stonetop-relmap-label-text");
		words.setAttribute("x", "90");
		words.setAttribute("transform", "rotate(30 90 20)");
		captions[1].style.display = "none";
		app._paintLitCaptions(root, { moved: true });
		expect(lift.kids).toEqual(made);
		const [copied] = made[0].querySelectorAll(".stonetop-relmap-label-text");
		expect(copied.attrs.x).toBe("90");
		expect(copied.attrs.transform).toBe("rotate(30 90 20)");
		expect(made[1].style.display).toBe("none");
		// Still no target, frame after frame.
		expect(copied.attrs["data-relmap-words"]).toBeUndefined();
		// A repaint is a new `_drawn`: the copies are made afresh, off the new captions.
		app._drawn = { ...app._drawn };
		app._paintLitCaptions(root, { moved: true });
		expect(lift.kids).toHaveLength(2);
		expect(lift.kids[0]).not.toBe(made[0]);
		// And somebody else lit, the same.
		const remade = [...lift.kids];
		app._lit = "stefan";
		app._paintLitCaptions(root, { moved: true });
		expect(lift.kids[0]).not.toBe(remade[0]);
	});

	it("empties the layer the moment nobody is being rested on", () => {
		const { app, root, lift } = boardWithCaptions();
		app._lit = "elena";
		app._paintLitCaptions(root);
		expect(lift.kids).toHaveLength(2);
		app._lit = null;
		app._paintLitCaptions(root);
		expect(lift.kids).toHaveLength(0);
	});
});

// ── Type too small to be type ───────────────────────────────────────────────
//
// ⚠ THE ZOOM DOES NOT TAKE THE WORDS AWAY. It used to: below a legibility floor every caption went,
// on the grounds that three-pixel writing is a grey thicket and, when the words were warped onto
// rails and stroked, cost SECONDS of raster to say nothing. The raster half was paid off when the
// captions were set straight instead (73ms a tile down to 1.2ms), and the legibility half was the
// board deciding for the reader -- somebody who zooms out to see the whole web is exactly the person
// who wants to see where the writing is. So the class marks the type as tiny and hides nothing.
describe("marking the board when its captions go under the legibility floor", () => {
	/** A window whose root remembers the classes written on it. */
	function windowWithRoot() {
		const { app, root, board } = windowFor();
		return { app, root, board, on: () => [...root.classList._set] };
	}

	it("marks the board once it is scaled below the legibility floor", () => {
		const { app, root } = windowWithRoot();
		app._drawn = { captionPx: 12 };
		app._paintCaptionZoom({ scale: 0.3 });
		expect(root.classList.contains("captions-tiny")).toBe(true);
	});

	// ⚠ THE GUARD ON THE WHOLE CHANGE. Whatever else the mark does, it must never be the thing that
	// stops a caption being painted -- that class is gone and no zoom may bring it back.
	it("never hides a caption, however far out the board is zoomed", () => {
		const { app, root } = windowWithRoot();
		app._drawn = { captionPx: 12 };
		app._paintCaptionZoom({ scale: 0.05 });
		expect(root.classList.contains("captions-too-small")).toBe(false);
		expect(app._captionsHidden()).toBe(false);
	});

	it("clears the mark the moment the reader zooms far enough in", () => {
		const { app, root } = windowWithRoot();
		app._drawn = { captionPx: 12 };
		app._paintCaptionZoom({ scale: 0.3 });
		app._paintCaptionZoom({ scale: 1 });
		expect(root.classList.contains("captions-tiny")).toBe(false);
	});

	// THE RULE IS THE PAINTED SIZE OF THE TYPE and not a zoom number, so that it moves with whatever
	// the stylesheet sets the captions in -- which `_fitGapsToPaint` has already read off a real
	// caption. Bigger type survives a smaller board.
	it("measures the type rather than the zoom", () => {
		const { app, root } = windowWithRoot();
		app._drawn = { captionPx: 32 };
		app._paintCaptionZoom({ scale: 0.3 });
		expect(root.classList.contains("captions-tiny")).toBe(false);
	});

	// ⚠ AND THE CAPTION THE READER IS HOLDING IS BLOWN UP TO BE READABLE. The tie bar has no text
	// box on it: what a reader types shows on the LINE, and a whole board fitted into the window is
	// under this threshold -- which is the zoom the map opens at. This is the size the held one
	// keeps, in board pixels worked out so the words come out readable whatever the board is at.
	it("keeps the held caption readable while the board's type is tiny", () => {
		const { app, root } = windowWithRoot();
		const set = {};
		root.style = { setProperty: (k, v) => { set[k] = v; }, removeProperty: k => { delete set[k]; } };
		app._drawn = { captionPx: 12 };
		app._paintCaptionZoom({ scale: 0.25 });
		expect(set["--relmap-say-px"]).toBe("52px");
		app._paintCaptionZoom({ scale: 1 });
		expect(set["--relmap-say-px"]).toBeUndefined();
	});

	// A board that has not been sized yet must not open with one caption blown up over the rest.
	it("marks nothing when it does not know the scale", () => {
		const { app, root } = windowWithRoot();
		app._paintCaptionZoom(null);
		expect(root.classList.contains("captions-tiny")).toBe(false);
		app._paintCaptionZoom({ scale: 0 });
		expect(root.classList.contains("captions-tiny")).toBe(false);
	});
});

// ── The holes cut for words that are not there ──────────────────────────────
//
// Every line is drawn BROKEN, with a length cut out exactly where its caption goes, because the
// words sit IN the line rather than over it. Take the words away -- which only the reader ticking
// the box does -- and what is left is a web of lines with conspicuous breaks in them for nothing,
// which reads as a broken diagram.
describe("healing a stroke that has no caption to carry", () => {
	function boardWithLines() {
		const { app, root, board } = windowFor();
		const line = { dataset: { relmapLine: "link1" }, attrs: {}, setAttribute(n, v) { this.attrs[n] = v; } };
		board.all["[data-relmap-line]"] = [line];
		app._drawn = {
			shapes: new Map([["link1", { curve: { d: "WHOLE" }, d: "BROKEN" } ]]),
			captionPx: 12,
		};
		app._labels = "all";
		return { app, root, board, line };
	}

	it("closes the gaps when the reader turns the words off", () => {
		const { app, line } = boardWithLines();
		app._toggleLabels({ checked: true });
		expect(line.attrs.d).toBe("WHOLE");
	});

	it("cuts them again when the captions come back", () => {
		const { app, line } = boardWithLines();
		app._toggleLabels({ checked: true });
		app._toggleLabels({ checked: false });
		expect(line.attrs.d).toBe("BROKEN");
	});

	// ⚠ AND A ZOOM NEVER TOUCHES THEM. The gaps are cut for captions that are still being painted,
	// however small the board has got: healing them would leave every line whole with the words
	// lying across it.
	it("leaves the gaps cut however far out the board is zoomed", () => {
		const { app, line } = boardWithLines();
		app._paintCaptionZoom({ scale: 0.05 });
		expect(line.attrs.d).toBe("BROKEN");
	});

	// Only when the answer CHANGES, rather than a hundred attribute writes on every frame of a pan.
	it("writes nothing when the answer has not changed", () => {
		const { app, line } = boardWithLines();
		app._toggleLabels({ checked: true });
		line.attrs.d = "UNTOUCHED";
		app._toggleLabels({ checked: true });
		expect(line.attrs.d).toBe("UNTOUCHED");
	});
});

// ⚠ WHAT A REPAINT CAN AND CANNOT PUT RIGHT. A live update replaces the BOARD's markup and
// nothing else, so the panel over it can only be shown, hidden and written into -- never
// re-rendered. Everything it says has to be written on every repaint, because all of it can change
// without a render: somebody at the far end of the table takes the last person off the board, or an
// ownership change takes away the right to put anybody back.
describe("the panel a repaint puts up", () => {
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
	});

	// ⚠ THE EMPTY BOARD'S HEADLINE SURVIVES A REPAINT, which is the failure this catches:
	// `_paintPanel` WRITES every part of the panel it is given, so a sentence settled in `getData`
	// alone came back undefined here and was blanked outright. The reader was left with a board that
	// had emptied under them and a panel with no first line -- until the window was fully rendered
	// again, which a repaint deliberately never does.
	it("keeps the empty board's headline through a repaint", () => {
		const made = windowFor({ nodes: {}, edges: {} });
		made.app._paintChrome(made.app._plan());
		expect(made.empty.hidden).toBe(false);
		expect(made.emptyLead.textContent).toBe(TABLE.localize("stonetop.relmap.emptyLead"));
		expect(made.emptyLead.textContent).toBeTruthy();
		// The rest of the panel is written in the same pass, as it always was.
		expect(made.emptyHint.textContent).toBeTruthy();
		expect(made.emptyCta.hidden).toBe(false);
	});

	// And it goes away again the moment somebody arrives, without a render.
	it("takes the panel down when the board stops being empty", () => {
		const made = windowFor({ nodes: {}, edges: {} });
		made.app._paintChrome(made.app._plan());
		expect(made.empty.hidden).toBe(false);
		made.app._entry = entryFor(TWO_PEOPLE);
		made.app._paintChrome(made.app._plan());
		expect(made.empty.hidden).toBe(true);
	});
});

// ⚠ `_plan` IS NOT FREE: it reads the document and filters the whole graph, on a pass that runs
// every time anybody at the table touches the map. So the plan a render was drawn from is handed
// forward to the listeners wired onto it rather than rebuilt for the two numbers they want out of
// the sheet.
describe("the plan a render is drawn from", () => {
	const MAP = {
		version: 1,
		nodes: { a: { uuid: null, name: "A", img: "", x: 10, y: 10, note: "" } },
		edges: {},
	};

	it("is handed forward from getData, and taken exactly once", async () => {
		const { app } = windowFor(MAP);
		expect(app._takePlan()).toBeNull();

		await app.getData();
		const handed = app._takePlan();
		expect(handed).toBeTruthy();
		expect(handed.board).toBeTruthy();

		// TAKEN, not cached. A plan held past its own render is a board drawn from a map that has
		// moved on, which is the one thing `_plan` refuses to do.
		expect(app._takePlan()).toBeNull();
	});

});

// The things a window over a shared document has to notice about that document, as opposed to about
// the map inside it.
describe("what happens to the document under the window", () => {
	const MAP = {
		version: 1,
		nodes: { a: { uuid: null, name: "A", img: "", x: 10, y: 10, note: "" } },
		edges: {},
	};

	// \u26a0 NOTHING ELSE WOULD NOTICE. This is a StonetopDialog rather than a DocumentSheet, so it
	// is not in `entry.apps` and core's own sweep on delete never reaches it -- and the `entry` getter
	// deliberately falls back to the document it was handed, which after a delete is a stale copy
	// still carrying its last flags and still answering `isOwner`. The board would go on looking live,
	// with every tool enabled, writing into a document that is not there.
	it("closes when its own map is deleted", () => {
		const on = hooksOf();
		const { app, entry } = windowFor(MAP);
		app.close = vi.fn();
		app._wireSync();

		on.get("deleteJournalEntry")({ id: "somebody-else" });
		expect(app.close).not.toHaveBeenCalled();

		on.get("deleteJournalEntry")(entry);
		expect(app.close).toHaveBeenCalled();
	});

	// Ownership decides the bar's tools, the link handles, the drag, the drop and the readonly class
	// on the root -- none of which a repaint can change, because a repaint replaces the board's markup
	// and nothing else. So this is the one update that takes the render the rest of the handler goes
	// out of its way to avoid.
	it("re-renders when who may edit it changes, rather than filtering it out with the rest", () => {
		const on = hooksOf();
		const { app, entry } = windowFor(MAP);
		app._wireSync();
		const update = on.get("updateJournalEntry");

		update(entry, { name: "Renamed" });
		expect(app.render).not.toHaveBeenCalled();

		update(entry, { ownership: { default: 3 } });
		expect(app.render).toHaveBeenCalled();
	});
});

// THE PEOPLE ON THE BOARD ARE ACTORS, read live at every paint. Reported 2026-11-02: renaming a
// character or giving them new art left the old face and name on an open map, because nothing asked
// for a paint when an actor changed.
describe("an actor on the board changing", () => {
	const CAST = {
		version: 1,
		nodes: {
			elroy: { uuid: "Actor.elroy", name: "Lord Elroy", img: "", x: 20, y: 20, note: "" },
			typed: { uuid: null, name: "The Miller", img: "", x: 60, y: 20, note: "" },
		},
		edges: {},
	};
	const settle = () => new Promise(r => setTimeout(r, 80));

	function wired() {
		const on = hooksOf();
		const made = windowFor(CAST);
		made.app.rendered = true;
		made.app.sync = vi.fn();
		made.app._wireSync();
		return { on, ...made };
	}

	it("repaints when somebody on it is renamed, re-pictured or re-cropped", async () => {
		for (const changed of [
			{ name: "Lord Elroy the Bold" },
			{ img: "new-art.webp" },
			{ flags: { "stonetop-pwd": { portraitFrame: { x: 10 } } } },
			{ flags: { "stonetop-pwd": { "-=portraitFrame": null } } },
		]) {
			const { on, app } = wired();
			on.get("updateActor")({ uuid: "Actor.elroy" }, changed);
			await settle();
			expect(app.sync, JSON.stringify(changed)).toHaveBeenCalled();
		}
	});

	// Every actor write in the world arrives on this hook, hit points and all.
	it("leaves the board alone for a change no face shows, or for somebody not on it", async () => {
		const { on, app } = wired();
		on.get("updateActor")({ uuid: "Actor.elroy" }, { system: { attributes: { hp: { value: 3 } } } });
		on.get("updateActor")({ uuid: "Actor.stranger" }, { name: "Somebody Else" });
		on.get("updateActor")({ uuid: "Actor.elroy" }, { flags: { "stonetop-pwd": { other: 1 } } });
		await settle();
		expect(app.sync).not.toHaveBeenCalled();
	});

	it("repaints when somebody on it is deleted, or brought back", async () => {
		for (const hook of ["deleteActor", "createActor"]) {
			const { on, app } = wired();
			on.get(hook)({ uuid: "Actor.elroy" });
			await settle();
			expect(app.sync, hook).toHaveBeenCalled();
		}
	});

	// AUDIT 2026-11-02: a rename landing while the window was part-way through a render was dropped.
	it("holds a change that lands mid-render for the render to let through", async () => {
		const { on, app } = wired();
		app.rendered = false;
		app._isMidRender = () => true;
		on.get("updateActor")({ uuid: "Actor.elroy" }, { name: "Renamed" });
		await settle();
		expect(app.sync).toHaveBeenCalled();
	});

	it("repaints when the system's whole flag scope is rubbed out, crop and all", async () => {
		const { on, app } = wired();
		on.get("updateActor")({ uuid: "Actor.elroy" }, { flags: { "-=stonetop-pwd": null } });
		await settle();
		expect(app.sync).toHaveBeenCalled();
	});

	it("does nothing from a window that is closed", async () => {
		const { on, app } = wired();
		app.rendered = false;
		on.get("updateActor")({ uuid: "Actor.elroy" }, { name: "Renamed" });
		await settle();
		expect(app.sync).not.toHaveBeenCalled();
	});
});

// ── The pages of one map ────────────────────────────────────────────────────────────────────────
//
// One map is several NAMED BOARDS, each a JournalEntryPage carrying its own graph. What matters
// here is that the window reads and writes the board the reader is actually LOOKING at, that the
// strip keeps up with boards being added and renamed at the far end of the table, and that two
// people on two pages of one map do not repaint each other.

/** One board of a map: a JournalEntryPage stand-in. */
// ── What the bar over a line is told ─────────────────────────────────────────
//
// ⚠ ASKED OF THE BOARD IN FRONT OF THE READER, NOT OF THE DOCUMENT. The document is read afresh
// on every repaint, and a repaint is exactly the moment a line's middle moves -- so a bar placed
// from the document would float over an empty patch of paper until the next one arrived.
describe("the line a reader has taken hold of", () => {
	// The arrow buttons are named after the two people, so this block needs the real table back:
	// an earlier suite replaces `globalThis.game` wholesale and takes `i18n` with it.
	beforeEach(() => { globalThis.game.i18n = TABLE; });

	/** A window whose last paint is on record, which is what `_tieAt` reads. */
	const painted = (graph = TWO_PEOPLE) => {
		const made = windowFor(graph);
		made.app._boardContext(made.app._plan());
		return made;
	};

	/** A board carrying two lines, each with its stroke, its click target and its caption. */
	function boardWithLines() {
		const { app, board } = windowFor();
		const parts = {};
		for (const id of ["link1", "link2"]) {
			parts[id] = {
				line: el({ dataset: { relmapLine: id } }),
				hit: el({ dataset: { relmapHit: id } }),
				label: el({ dataset: { relmapEdge: id } }),
			};
		}
		board.all["[data-relmap-line]"] = [parts.link1.line, parts.link2.line];
		board.all["[data-relmap-hit]"] = [parts.link1.hit, parts.link2.hit];
		board.all["[data-relmap-edge]"] = [parts.link1.label, parts.link2.label];
		return { app, parts };
	}

	// ⚠ THE BOARD'S MARKUP IS THE WINDOW'S. The bar floats outside the board and asks for this;
	// a bar that walked the strokes itself would be a second module enumerating the three families a
	// line is made of, which is how the invisible click target came to need adding in two places.
	it("marks the stroke, its click target and its caption, and no other line's", () => {
		const { app, parts } = boardWithLines();
		app._paintPickedLine("link1");
		expect(parts.link1.line.classList.contains("is-picked")).toBe(true);
		expect(parts.link1.hit.classList.contains("is-picked")).toBe(true);
		expect(parts.link1.label.classList.contains("is-picked")).toBe(true);
		expect(parts.link2.line.classList.contains("is-picked")).toBe(false);
	});

	// Taken off the elements it was PUT on, rather than swept off every stroke on the board: this
	// runs on every repaint, and a board carries eighty of each of the three.
	it("takes the mark off the line it last marked", () => {
		const { app, parts } = boardWithLines();
		app._paintPickedLine("link1");
		app._paintPickedLine("");
		expect(parts.link1.line.classList.contains("is-picked")).toBe(false);
		expect(parts.link1.hit.classList.contains("is-picked")).toBe(false);
		expect(parts.link1.label.classList.contains("is-picked")).toBe(false);
	});

	it("moves the mark when the reader takes hold of another line", () => {
		const { app, parts } = boardWithLines();
		app._paintPickedLine("link1");
		app._paintPickedLine("link2");
		expect(parts.link1.line.classList.contains("is-picked")).toBe(false);
		expect(parts.link2.line.classList.contains("is-picked")).toBe(true);
	});

	it("hands over the line, both people, and where to float", () => {
		const { app } = painted();
		const tie = app._tieAt("link1");
		expect(tie.edge.label).toBe("exes");
		expect(tie.from.name).toBe("Elena");
		expect(tie.to.name).toBe("Stefan");
		expect(tie.at.left).toBeGreaterThan(0);
		expect(tie.at.top).toBeGreaterThan(0);
	});

	// The arrow buttons in the two people's own names. A tie set the wrong way round is invisible
	// in the writing and glaring on the board, and "which end did I draw from" is not something
	// anybody remembers.
	it("names both arrows after the people they point at", () => {
		const { app } = painted();
		const tie = app._tieAt("link1");
		// Keyed by the answers themselves, which is what the buttons carry and what the bar reads.
		expect(tie.said["a-b"]).toContain("Stefan");
		expect(tie.said["b-a"]).toContain("Elena");
	});

	// ⚠ THE SEAT THIS VIEW GAVE THEM, not the stored one: which way the two one-way arrows POINT is
	// worked out from these, and on a computed board the stored coordinates would point them wrong.
	it("gives each end the seat this view drew it at", () => {
		const { app } = painted();
		const tie = app._tieAt("link1");
		expect(tie.from.x).toBe(20);
		expect(tie.to.x).toBe(70);
	});

	// A LINE WITH NOTHING WRITTEN ON IT STILL HAS SOMEWHERE FOR THE BAR TO GO, which it needs more
	// than a captioned one does: the bar is the only way to put writing on it at all.
	it("floats over the middle of a line with no caption", () => {
		const bare = {
			...TWO_PEOPLE,
			edges: { link1: { a: "elena", b: "stefan", label: "", ink: "rose", dir: "none" } },
		};
		const { app } = painted(bare);
		expect(app._tieAt("link1").at).toBeTruthy();
	});

	// NULL IS HOW THE BAR LEARNS TO LET GO: somebody else rubbing the line out, or this reader
	// switching to a view that does not draw it.
	it("says nothing about a line that is not on this board", () => {
		const { app } = painted();
		expect(app._tieAt("nosuchline")).toBe(null);
	});
});

// ── Drawing one, and rubbing one out ─────────────────────────────────────────
//
// BOTH USED TO BE A MODAL. Clicking a line, and drawing one, each opened a window asking six
// questions about it; four of those are on the bar over the line itself now, rubbing it out is the
// last press on that bar, and the window is gone. What is left to get right is the two ends of
// that: a line drawn is a line the reader can immediately say something about, and a line rubbed
// out is one press with an undo behind it rather than a question.
describe("drawing a line between two people", () => {
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	});

	/** A window whose bar only records what it was asked to take hold of. */
	const withBar = (graph = TWO_PEOPLE, options = {}) => {
		const made = windowFor(graph, options);
		made.app._tieBar = { open: vi.fn(), refresh: vi.fn(), flush: vi.fn() };
		return made;
	};

	/** The one line a write drew, read back off the leaf paths it was written as. */
	const drawn = patch => {
		const fields = {};
		let id = "";
		for (const [key, value] of Object.entries(patch)) {
			const found = /\.edges\.([^.]+)\.(.+)$/.exec(key);
			id = found[1];
			fields[found[2]] = value;
		}
		return { id, fields };
	};

	it("draws it at once, saying nothing, in the default ink on a map with no pen", async () => {
		const { app, entry } = withBar();
		await app._createLink("elena", "stefan");
		expect(entry.updates).toHaveLength(1);
		const { fields } = drawn(entry.updates[0]);
		expect(fields).toMatchObject({ a: "elena", b: "stefan", label: "", ink: "slate" });
	});

	// THE WHOLE POINT OF LOSING THE WINDOW. The line exists and the bar opens on it with the caret
	// in the writing field, so "draw a line and say what it is" is one gesture -- and the same one
	// as clicking a line that is already there.
	//
	// ⚠ IT WAITS FOR THE PAINT. The bar places itself over a line from `_drawn`, the geometry the
	// markup on screen was built from, and the paint standing when a line is drawn was made before
	// that line existed: asked at the write, the bar finds nothing and silently refuses to open --
	// a line drawn with no way to say what it is, which is the whole gesture failing quietly.
	it("waits for the board to have the new line before taking hold of it", async () => {
		const { app, entry } = withBar();
		await app._createLink("elena", "stefan");
		expect(app._tieBar.open).not.toHaveBeenCalled();
		expect(app._pendingPick).toBe(drawn(entry.updates[0]).id);
	});

	it("takes hold of it on the repaint the write sets off", async () => {
		const { app } = withBar();
		app._pendingPick = "link1";
		await app._repaintBoard();
		expect(app._tieBar.open).toHaveBeenCalledWith("link1");
		// AND ONCE. Left standing, every later repaint -- somebody else moving a portrait, this
		// reader switching view -- would drag the bar back onto a line they let go of long ago.
		app._tieBar.open.mockClear();
		await app._repaintBoard();
		expect(app._tieBar.open).not.toHaveBeenCalled();
	});

	it("draws nothing between somebody and themselves, or to a face that has gone", async () => {
		const { app, entry } = withBar();
		await app._createLink("elena", "elena");
		await app._createLink("elena", "nobody");
		expect(entry.updates).toEqual([]);
		expect(app._tieBar.open).not.toHaveBeenCalled();
	});

	// ⚠ AND IN THE PEN THE MAP IS BEING DRAWN WITH, which is the one thing about a new line that
	// is not simply the shipped default. A table that has settled on dotted plum for the rumours
	// would otherwise get slate and solid on every line and have to say it again on the bar
	// afterwards, on a board where six are drawn while they talk. It is the MAP that keeps it, so
	// the convention is the same in everybody's hand: see relmap/relmap-pen.js.
	it("draws it in the pen the map is being drawn with", async () => {
		const { app, entry } = withBar(TWO_PEOPLE, {
			pen: { ink: "plum", dash: "dotted", size: 24 },
		});
		await app._createLink("elena", "stefan");
		expect(drawn(entry.updates[0]).fields)
			.toMatchObject({ ink: "plum", dash: "dotted", size: 24 });
	});

	// ⚠ AND THE SIZE THIS READER LAST ASKED FOR SEEDS A MAP THAT HAS NONE, which is the one thing
	// left of the record that used to decide this on its own. A reader who has settled on
	// eighteen-pixel captions -- and the one at this table on a screen magnifier will -- would
	// otherwise start every NEW map back at the base size and have to reach for the chooser again.
	// See relmap/relmap-size.js, and `penFor`, which is where the two meet.
	it("draws it in the size this client last chose, on a map that has no size of its own", async () => {
		globalThis.game.settings = { get: () => 18, set: () => Promise.resolve() };
		const { app, entry } = withBar();
		await app._createLink("elena", "stefan");
		expect(drawn(entry.updates[0]).fields).toMatchObject({ size: 18 });
	});

	// And stops seeding it the moment the table has an answer, because the map is what they share.
	it("lets the map's own size beat the one this client remembers", async () => {
		globalThis.game.settings = { get: () => 18, set: () => Promise.resolve() };
		const { app, entry } = withBar(TWO_PEOPLE, { pen: { size: 24 } });
		await app._createLink("elena", "stefan");
		expect(drawn(entry.updates[0]).fields).toMatchObject({ size: 24 });
	});

	// A map and a client that have both never said, which is every board until somebody uses the
	// chooser. Zero is "whatever the sheet sets", and is what every line ever drawn already holds.
	it("draws it with no size of its own when nobody has ever chosen one", async () => {
		const { app, entry } = withBar();
		await app._createLink("elena", "stefan");
		expect(drawn(entry.updates[0]).fields).toMatchObject({ size: 0 });
	});
});

// ⚠ THE OTHER HALF OF THE PEN: picking it up. Everything the tie bar changes about a line comes
// through one handler, and three of those fields are what the NEXT line on this map is born in.
//
// The arithmetic of the pen itself is proved by tests/relmap/relmap-pen.test.js; what is held here
// is the wiring -- that the window hands the pen the MAP and not the board page, that it keeps this
// client's own size record alongside, and that neither can put itself in front of the line.
describe("picking up the pen a reader drew with", () => {
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		// This client's own size record, which rides alongside the map's pen. Stubbed for every
		// test in here rather than the two that read it back: without it the setting write throws
		// into the console on every pass, which is noise a real failure then hides in.
		globalThis.game.settings = { get: () => 0, set: () => Promise.resolve() };
	});

	const PEN_PREFIX = "flags.stonetop-pwd.relationshipMapPen";

	it("records a colour, a stroke and a size on the map, where everybody reads them", () => {
		const { entry } = windowFor();
		rememberLinePen(entry, { ink: "plum", dash: "dotted", size: 24 });
		expect(entry.updates).toEqual([{
			[`${PEN_PREFIX}.ink`]: "plum",
			[`${PEN_PREFIX}.dash`]: "dotted",
			[`${PEN_PREFIX}.size`]: 24,
		}]);
	});

	// What a line SAYS is the line's own business, and which way it is read is a fact about the two
	// people rather than a house style. A pen that carried either would be the board asserting
	// something nobody said on the next line drawn.
	it("takes nothing else the bar wrote with it", () => {
		const { entry } = windowFor();
		rememberLinePen(entry, { label: "her mother", dir: "a-b", note: "she never says so" });
		expect(entry.updates).toEqual([]);
	});

	it("says nothing twice, so an unchanged choice broadcasts nothing", () => {
		const { entry } = windowFor(TWO_PEOPLE, { pen: { ink: "plum" } });
		rememberLinePen(entry, { ink: "plum" });
		expect(entry.updates).toEqual([]);
	});

	// The client's own record, still written beside the map's. It is flat across every world, so it
	// is what a reader on a magnifier carries onto a map nobody has set a size on yet.
	it("keeps this client's own size record alongside the map's", () => {
		const sets = [];
		globalThis.game.settings = {
			get: () => 0,
			set: (ns, key, value) => { sets.push([key, value]); return Promise.resolve(value); },
		};
		const { entry } = windowFor();
		rememberLinePen(entry, { size: 24 });
		expect(sets).toEqual([["lastCaptionSize", 24]]);
	});

	it("leaves that record alone when the choice was not a size", () => {
		const sets = [];
		globalThis.game.settings = {
			get: () => 0,
			set: (ns, key, value) => { sets.push([key, value]); return Promise.resolve(value); },
		};
		const { entry } = windowFor();
		rememberLinePen(entry, { ink: "plum" });
		expect(sets).toEqual([]);
	});
});

describe("putting several people on the board at once", () => {
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	});

	const ARRIVING = [
		{ uuid: "Actor.aerin", name: "Aerin", img: "" },
		{ uuid: "Actor.brakken", name: "Brakken", img: "" },
		{ uuid: "Actor.corwin", name: "Corwin", img: "" },
	];

	/** The nodes a write seated, read back off the leaf paths it was written as. */
	const seated = patch => {
		const people = new Map();
		for (const [key, value] of Object.entries(patch)) {
			const found = /\.nodes\.([^.]+)\.(.+)$/.exec(key);
			if (!found) continue;
			people.set(found[1], { ...(people.get(found[1]) ?? {}), [found[2]]: value });
		}
		return [...people.values()];
	};

	// ⚠ ONE WRITE, WHICH IS THE WHOLE REASON THIS IS NOT A LOOP. Three calls is three document
	// updates, three broadcasts, three repaints on every open window and three steps to undo
	// something the reader did once.
	it("seats everybody in a single update", async () => {
		const { app, entry } = windowFor();
		await app._addNodesFor(readGraph(app.boardDoc), ARRIVING);
		expect(entry.updates).toHaveLength(1);
		expect(seated(entry.updates[0]).map(node => node.name))
			.toEqual(["Aerin", "Brakken", "Corwin"]);
	});

	// ⚠ AND NOBODY LANDS ON ANYBODY. The seater keeps its own list of what is taken as it goes,
	// which a loop could not: `freeSpot` reads the graph, and the graph knows nothing about the
	// arrivals still in flight, so the second would be handed the seat the first had just taken.
	it("gives each of them a seat of their own", async () => {
		const { app, entry } = windowFor();
		await app._addNodesFor(readGraph(app.boardDoc), ARRIVING);
		const spots = seated(entry.updates[0]).map(node => `${node.x},${node.y}`);
		expect(new Set(spots).size).toBe(3);
	});

	it("writes nothing when there is nobody to seat", async () => {
		const { app, entry } = windowFor();
		await app._addNodesFor(readGraph(app.boardDoc), []);
		expect(entry.updates).toEqual([]);
	});
});

describe("making a new person from the board", () => {
	stubNotifications();
	beforeEach(() => { globalThis.game.i18n = TABLE; });
	const asGM = () => { globalThis.game.user = { id: "gm1", isGM: true }; };

	const NEWCOMER = { uuid: "Actor.newt", name: "Newt", img: "newt.webp" };

	it("seats the person the worksheet made, without opening their sheet", async () => {
		asGM();
		const { app, entry } = windowFor();
		const create = vi.fn(async () => NEWCOMER);
		await makeSomeone(app._addView(), { create });
		expect(create).toHaveBeenCalledWith({ openSheet: false });
		expect(entry.updates).toHaveLength(1);
		const values = Object.entries(entry.updates[0]);
		expect(values.some(([key, value]) => key.endsWith(".uuid") && value === "Actor.newt")).toBe(true);
	});

	it("writes nothing when the worksheet is backed out of", async () => {
		asGM();
		const { app, entry } = windowFor();
		await makeSomeone(app._addView(), { create: async () => null });
		expect(entry.updates).toEqual([]);
	});

	// Players make the people on their map too: the gate is Foundry's ACTOR_CREATE, which this
	// system grants them, and not isGM.
	describe("the gate is ACTOR_CREATE, not isGM", () => {
		let was;
		beforeEach(() => { was = globalThis.Actor; });
		afterEach(() => { globalThis.Actor = was; });
		const asPlayer = () => { globalThis.game.user = { id: "u1", isGM: false }; };

		it("lets a player who may create actors make and seat one", async () => {
			asPlayer();
			globalThis.Actor = { canUserCreate: () => true };
			const { app, entry } = windowFor();
			await makeSomeone(app._addView(), { create: async () => NEWCOMER });
			expect(entry.updates).toHaveLength(1);
		});

		// THROUGH ADD SOMEONE: the chooser is offered "New person", and pressing it makes and seats.
		it("offers New person in the Add someone chooser and makes the person it asks for", async () => {
			asPlayer();
			globalThis.Actor = { canUserCreate: () => true };
			globalThis.game.actors = { contents: [{ uuid: "Actor.other", name: "Other", type: "npc" }] };
			const { app, entry } = windowFor();
			const pick = vi.fn(async () => PICKED_ASIDE);
			const create = vi.fn(async () => NEWCOMER);
			await app._addPerson(pick, create);
			expect(pick).toHaveBeenCalledWith(expect.objectContaining({ canCreate: true }));
			expect(create).toHaveBeenCalled();
			expect(entry.updates).toHaveLength(1);
		});

		// Everyone already seated: the chooser would be empty, so the press goes straight to making one.
		it("goes straight to making somebody when there is nobody left to add", async () => {
			asPlayer();
			globalThis.Actor = { canUserCreate: () => true };
			globalThis.game.actors = { contents: [] };
			const { app, entry } = windowFor();
			const pick = vi.fn();
			await app._addPerson(pick, async () => NEWCOMER);
			expect(pick).not.toHaveBeenCalled();
			expect(entry.updates).toHaveLength(1);
		});

		// A world whose GM revoked the grant: the chooser offers no New person, and the method refuses anyway.
		it("does nothing for somebody who may not create actors, from the method or the button", async () => {
			asPlayer();
			globalThis.Actor = { canUserCreate: () => false };
			const { app, entry } = windowFor();
			const create = vi.fn(async () => NEWCOMER);
			await makeSomeone(app._addView(), { create });
			globalThis.game.actors = { contents: [{ uuid: "Actor.other", name: "Other", type: "npc" }] };
			const pick = vi.fn(async () => PICKED_ASIDE);
			await app._addPerson(pick, create);
			expect(pick).toHaveBeenCalledWith(expect.objectContaining({ canCreate: false }));
			expect(create).not.toHaveBeenCalled();
			expect(entry.updates).toEqual([]);
		});
	});

	// The actor exists whatever the board did while the worksheet was up, so the notice must not
	// say "nothing was changed": it names who was made and how to put them on.
	it("says the person was made but not seated when the board changed under the worksheet", async () => {
		asGM();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await makeSomeone(app._addView(), { create: async () => { app._pageId = "p2"; return NEWCOMER; } });
		expect(entry.pages.contents.every(page => page.updates.length === 0)).toBe(true);
		expect(globalThis.ui.notifications.info).toHaveBeenCalledWith(expect.stringContaining("Newt"));
	});

	// 2026-12-21: `current() ?? doc` read a board that had GONE as one unchanged, and the actor was made
	// with no word that they were not put on.
	it("says the person was made but not seated when the board vanished under the dialog", async () => {
		asGM();
		const doc = {};
		const notify = vi.fn();
		const seatOne = vi.fn();
		await makeSomeone({ doc, current: () => null, notify, seatOne }, { create: async () => NEWCOMER });
		expect(seatOne).not.toHaveBeenCalled();
		expect(notify).toHaveBeenCalledWith("info", expect.stringContaining("Newt"));
	});
});

describe("rubbing a line out from the bar", () => {
	beforeEach(() => {
		globalThis.game.i18n = TABLE;
		globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	});

	// ⚠ AND IT ASKS NOTHING, which is the one destructive gesture in this window that does not.
	// Taking a PERSON off asks because the reader cannot see everything that goes with them; a line
	// is one thing, they are looking straight at it, and the undo puts it back with what it said.
	it("takes the line off the map without a question", async () => {
		const { app, entry } = windowFor();
		await app._rubOutLink("link1");
		expect(entry.updates).toHaveLength(1);
		expect(Object.keys(entry.updates[0]))
			.toEqual(["flags.stonetop-pwd.relationshipMap.edges.-=link1"]);
	});

	// Somebody else at the table got there first. Nothing to write, and nothing to say about it:
	// the line the reader was looking at is already gone from under the bar.
	it("writes nothing for a line that is no longer there", async () => {
		const { app, entry } = windowFor();
		await app._rubOutLink("nosuchline");
		expect(entry.updates).toEqual([]);
	});

	// ONE PRESS BACK, and it is what stands in for the confirm this gesture does not ask. On a
	// living board, so the line actually comes back rather than the write merely being recorded.
	it("is a change the undo puts back, line and words together", async () => {
		forgetAllHistory();
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._tieBar = { open: vi.fn(), refresh: vi.fn(), flush: vi.fn() };
		await app._rubOutLink("link1");
		expect(readGraph(page).edges.link1).toBeUndefined();

		await app._stepHistory("back");
		expect(readGraph(page).edges.link1).toMatchObject({ a: "elena", b: "stefan", label: "exes" });
		forgetAllHistory();
	});
});

// ── The two things a stroke now carries ──────────────────────────────────────
describe("what the board draws a line with", () => {
	it("lays the whole curve under every line for a click to land on", () => {
		const { app } = windowFor();
		const [line] = app._boardContext(app._plan()).edges;
		// The painted stroke has the caption's gap cut out of it; the target must not, because that
		// gap is the exact stretch a reader aims at.
		expect(line.hit).toBeTruthy();
		expect(line.hit).not.toBe(line.d);
	});

	// ⚠ THE KEY AND NOT A FLAG PER KIND, and "" for a whole stroke. There are three answers (see
	// RELMAP_DASHES) and the class the board wears is the key itself, so a fourth arrives DRAWN
	// rather than silently solid -- which is the one failure nothing on the board would show.
	it("says how the reader broke this stroke, and nothing for one they left whole", () => {
		const { app } = windowFor();
		expect(app._boardContext(app._plan()).edges[0].broken).toBe("");

		for (const dash of ["dotted", "dashed"]) {
			const made = windowFor({
				...TWO_PEOPLE,
				edges: { link1: { ...TWO_PEOPLE.edges.link1, dash } },
			});
			expect(made.app._boardContext(made.app._plan()).edges[0].broken).toBe(dash);
		}

		// A stroke the store did not recognise is `solid` by the time it reaches here, so the board
		// draws it whole rather than hanging a class the stylesheet has never heard of on it.
		const odd = windowFor({
			...TWO_PEOPLE,
			edges: { link1: { ...TWO_PEOPLE.edges.link1, dash: "squiggly" } },
		});
		expect(odd.app._boardContext(odd.app._plan()).edges[0].broken).toBe("");
	});
});

// ── The colours the table has already used ──────────────────────────────────
//
// The second row of the tie bar's palette, and the reason it is read off the map rather than
// remembered per reader: a table that has settled on one particular purple wants that purple on the
// next line too, and wants every client at the table offered the same list -- which is exactly what
// the map already says, with nothing stored anywhere to say it twice.
describe("the colours of the table's own already on a board", () => {
	const MANY_INKS = {
		...TWO_PEOPLE,
		edges: {
			l1: { a: "elena", b: "stefan", label: "", ink: "#7a2f8a", dir: "none" },
			l2: { a: "elena", b: "stefan", label: "", ink: "rose", dir: "none" },
			l3: { a: "elena", b: "stefan", label: "", ink: "#1d5f4a", dir: "none" },
			l4: { a: "elena", b: "stefan", label: "", ink: "#7a2f8a", dir: "none" },
		},
	};

	// MOST-USED FIRST, so a board where one colour means "owes money" and another was tried once
	// offers the first of them first. The eight are not in here at all: they have their own row.
	it("offers each one once, most-used first, and none of the eight", () => {
		const { app } = windowFor(MANY_INKS);
		expect(app._edits.tie.inksInUse()).toEqual(["#7a2f8a", "#1d5f4a"]);
	});

	// A group's outline drawn in the table's purple is that purple on this map as much as a line is.
	it("counts the colours of the groups too", () => {
		const { app } = windowFor({
			...MANY_INKS,
			groups: {
				g1: { name: "Hunters", shape: "box", dash: "solid", ink: "#1d5f4a", members: { elena: true } },
				g2: { name: "Elders", shape: "oval", dash: "solid", ink: "#1d5f4a", members: { stefan: true } },
				g3: { name: "Kin", shape: "box", dash: "solid", ink: "#3a4fa0", members: { elena: true } },
			},
		});
		expect(app._edits.tie.inksInUse()).toEqual(["#1d5f4a", "#7a2f8a", "#3a4fa0"]);
	});

	it("offers nothing at all for a board drawn only in the eight", () => {
		const { app } = windowFor();
		expect(app._edits.tie.inksInUse()).toEqual([]);
	});

	// ⚠ READ OFF THE GRAPH AND NOT OFF `_drawn`, which is the one question this window asks of the
	// MAP rather than of the board in front of the reader. A narrow view showing eight of forty
	// people would otherwise offer eight people's worth of colours and lose the rest -- and the
	// reader would find their purple missing for a reason nothing on screen explains.
	it("reads the whole map, not the handful of people this view is showing", () => {
		const { app } = windowFor(MANY_INKS);
		app._drawn = { graph: { nodes: {}, edges: {} }, shapes: new Map() };
		expect(app._edits.tie.inksInUse()).toEqual(["#7a2f8a", "#1d5f4a"]);
	});
});

function pageFor(name, graph, { id, sort, parent, ownership = null }) {
	const doc = {
		id, name, sort, parent,
		updates: [],
		// A page core made carries `{ default: INHERIT }`, which is what "the players see this one"
		// means on a map the whole table owns. A board the GM has kept back carries
		// `{ default: NONE }`. See relmap/relmap-doc.js.
		ownership: ownership ?? { default: -1 },
		getFlag: (scope, key) =>
			(scope === "stonetop-pwd" && key === "relationshipMap" ? graph : null),
		// Core's own rule, near enough: a GM is OWNER over everything, an explicit level for this
		// user beats the default, and INHERIT defers to the parent entry.
		testUserPermission(user, permission) {
			if (user?.isGM) return true;
			const level = doc.ownership?.[user?.id] ?? doc.ownership?.default ?? -1;
			if (level === -1) return !!doc.parent?.isOwner;
			return level >= (permission === "OWNER" ? 3 : 2);
		},
		// ⚠ DERIVED AND NOT SET, exactly as core derives it: `isOwner` is
		// `testUserPermission(game.user, "OWNER")`. A fake that carried it as a flag of its own
		// would certify a window asking the wrong document, because both documents would say yes.
		get isOwner() { return doc.testUserPermission(game?.user, "OWNER"); },
		update(patch) {
			doc.updates.push(patch);
			if (patch.ownership) Object.assign(doc.ownership, patch.ownership);
			// WHERE IT SITS ON THE STRIP, applied and not merely recorded: the order is the one
			// thing a reorder can only be shown to have got right by reading the strip back.
			if ("sort" in patch) doc.sort = patch.sort;
			return Promise.resolve(doc);
		},
	};
	return doc;
}

const EMPTY_BOARD = { version: 2, nodes: {}, edges: {} };

/** A map with named boards on it. The entry's own flag is the MARK, never a graph. */
function pagedEntry(boards, { isOwner = true } = {}) {
	const pages = [];
	const entry = {
		id: "map1",
		name: "The people of Stonetop",
		isOwner,
		updates: [],
		pages: { get contents() { return pages; } },
		getFlag: (scope, key) =>
			(scope === "stonetop-pwd" && key === "relationshipMap" ? { version: 2 } : null),
		update(patch) { entry.updates.push(patch); return Promise.resolve(entry); },
		createEmbeddedDocuments(type, rows) {
			const made = rows.map((row, i) => pageFor(
				row.name, row.flags?.["stonetop-pwd"]?.relationshipMap ?? null,
				{ id: `made${pages.length + i + 1}`, sort: row.sort, parent: entry },
			));
			pages.push(...made);
			return Promise.resolve(made);
		},
		// One call for the whole reorder, which is how `moveMapPage` writes it: each row still goes
		// through the page's own `update`, so a page records the same thing either way.
		updateEmbeddedDocuments(type, rows) {
			for (const row of rows ?? []) {
				const { _id, ...patch } = row;
				pages.find(page => page.id === _id)?.update(patch);
			}
			return Promise.resolve(pages);
		},
	};
	boards.forEach((board, i) => pages.push(pageFor(
		board.name, board.graph ?? EMPTY_BOARD,
		{
			id: board.id, sort: i * 100000, parent: entry,
			// `hidden: true` is a board the GM has kept back: nobody but them may look at it.
			ownership: board.hidden ? { default: 0 } : null,
		},
	)));
	return entry;
}

const TWO_BOARDS = () => pagedEntry([
	{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE },
	{ id: "p2", name: "Marshedge", graph: EMPTY_BOARD },
]);

describe("the pages of one map", () => {
	it("names every board in the strip, and marks the one that is up", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
		const tabs = app._pageTabs();
		expect(tabs).toContain(">Stonetop<");
		expect(tabs).toContain(">Marshedge<");
		// The one that is up carries all three marks, because each does a different job: the class
		// paints it, aria-selected says so out loud, and the tabindex is what makes the strip one
		// tab stop with the arrow keys inside it rather than one stop per board.
		//
		// Matched with the two attributes apart rather than adjacent: a shown board carries an
		// `aria-label` between them (see the visibility mark's own tests), and the thing under test
		// here is that the selected tab is the one with the open tabindex on it, not what else it
		// happens to say.
		expect(tabs).toMatch(/aria-selected="true" tabindex="0"[^>]*data-relmap-page="p2"/);
		expect(tabs).toMatch(/aria-selected="false" tabindex="-1"[^>]*data-relmap-page="p1"/);
		expect(tabs).toContain("is-current");
	});

	// A page name is text somebody at this table typed, and it is going into markup rather than
	// through Handlebars.
	it("escapes a board name somebody has typed", () => {
		const entry = pagedEntry([{ id: "p1", name: "<img src=x onerror=alert(1)>" }]);
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(app._pageTabs()).not.toContain("<img");
		expect(app._pageTabs()).toContain("&lt;img");
	});

	// ⚠ THE POINT OF THE WHOLE CHANGE. Everything the board reads and writes has to be the page in
	// front of the reader: not the map, and not another page.
	it("reads the board the reader is looking at, and not another one", () => {
		const entry = TWO_BOARDS();
		const onStonetop = windowFor(null, { entry, pageId: "p1" });
		expect(Object.keys(readGraph(onStonetop.app.boardDoc).nodes)).toEqual(["elena", "stefan"]);
		const onMarshedge = windowFor(null, { entry, pageId: "p2" });
		expect(Object.keys(readGraph(onMarshedge.app.boardDoc).nodes)).toEqual([]);
	});

	it("writes to that board's own document and to nothing else", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 40, y: 60 });
		const [stonetop, marshedge] = entry.pages.contents;
		expect(stonetop.updates).toHaveLength(1);
		// Still LEAF PATHS, which is the concurrency story the whole feature is built on: two
		// people dragging two portraits on one page both survive the merge.
		expect(Object.keys(stonetop.updates[0])).toEqual([
			"flags.stonetop-pwd.relationshipMap.nodes.elena.x",
			"flags.stonetop-pwd.relationshipMap.nodes.elena.y",
		]);
		expect(marshedge.updates).toEqual([]);
		expect(entry.updates).toEqual([]);
	});

	// Switching board writes NOTHING. Which page somebody is on is theirs, exactly like the view
	// and the captions: two people at one table reading two pages of one map is the ordinary case.
	it("switches board without writing anything to the map", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app.showPage("p2");
		expect(app._pageId).toBe("p2");
		expect(app.render).toHaveBeenCalled();
		expect(entry.updates).toEqual([]);
		expect(entry.pages.contents.flatMap(p => p.updates)).toEqual([]);
	});

	// The highlight belonged to the board being left, and `_lightPerson` would only have to throw
	// it away again on the next paint.
	it("drops the highlight, which belonged to the board being left", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._lit = "elena";
		app.showPage("p2");
		expect(app._lit).toBeNull();
	});

	it("refuses a page that is not one of this map's boards", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app.showPage("nonsense");
		expect(app._pageId).toBe("p1");
		expect(app.render).not.toHaveBeenCalled();
	});

	// ⚠ A nudge still waiting on its debounce belongs to the board being LEFT. Written a line later
	// it would land on the one being arrived at, moving a portrait on a page the reader never
	// touched, by an id that very likely names nobody there.
	it("lands an unwritten nudge on the board being left, not the one arrived at", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._pendingNudge = new Map([["elena", { x: 55, y: 55 }]]);
		app.showPage("p2");
		const [stonetop, marshedge] = entry.pages.contents;
		expect(stonetop.updates).toHaveLength(1);
		expect(marshedge.updates).toEqual([]);
	});

	// ⚠ AND SO DOES AN UNSAVED CAPTION, for exactly the same reason. The bar was only ever flushed
	// by `activateListeners`, which runs AFTER `_pageId` has moved — so the caption went out through
	// `boardDoc`, which by then answers for the board arrived at, leaving a label nothing draws and
	// an "edited a link" step in the undo of a board with no such link.
	it("flushes an unsaved caption against the board being left", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const flushedOn = [];
		app._tieBar = { flush: () => flushedOn.push(app._pageId), destroy: vi.fn() };
		app.showPage("p2");
		expect(flushedOn).toEqual(["p1"]);
	});

	// A repaint runs every time anybody at the table moves a portrait, and rewriting the strip
	// destroys the element the reader may have their keyboard focus on mid arrow-key walk.
	it("leaves the strip alone on a repaint that did not change it", () => {
		const { app, strip } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app._paintPages();
		expect(strip.innerHTML).toContain("Stonetop");
		strip.innerHTML = "TOUCHED";
		app._paintPages();
		expect(strip.innerHTML).toBe("TOUCHED");
	});

	it("writes the strip again when a board is renamed at the far end of the table", () => {
		const entry = TWO_BOARDS();
		const { app, strip } = windowFor(null, { entry, pageId: "p1" });
		app._paintPages();
		entry.pages.contents[1].name = "The Marshes";
		app._paintPages();
		expect(strip.innerHTML).toContain("The Marshes");
		expect(strip.innerHTML).not.toContain("Marshedge");
	});

	// The board is the tab panel, and which tab it is the panel FOR can change with no render at
	// all: somebody else deleting the page this reader was on moves them to another.
	it("keeps the board labelled by whichever tab is up", () => {
		const entry = TWO_BOARDS();
		const { app, view } = windowFor(null, { entry, pageId: "p2" });
		app._paintPages();
		expect(view.attrs["aria-labelledby"]).toBe("stonetop-relmap-map1-page-p2");
	});

	// ⚠ ALWAYS RENDERED AND HIDDEN, never behind a condition: whether there is a board to rub out
	// changes whenever anybody at the table adds or removes one, and `_paintPages` can only write
	// onto markup a repaint left standing. The LAST board may go too; only an empty strip hides it.
	it("offers the delete whenever there is a board, the last one included", () => {
		const entry = pagedEntry([{ id: "p1", name: "Stonetop" }]);
		const { app, dropTool } = windowFor(null, { entry, pageId: "p1" });
		app._paintPages();
		expect(dropTool.hidden).toBe(false);
		entry.pages.contents.length = 0;
		app._paintPages();
		expect(dropTool.hidden).toBe(true);
	});

	// A map written before pages existed keeps its whole board on the entry. It gets one tab named
	// after itself rather than an empty strip over a board full of people.
	it("gives a map that still has no pages one tab named after the map", () => {
		const { app } = windowFor(TWO_PEOPLE);
		expect(app._pageTabs()).toContain(">The people of Stonetop<");
		expect(app._pageTabs()).toContain("data-relmap-page=\"\"");
		expect(app.boardDoc).toBe(app.entry);
	});

	// Which page a board was on is as much a part of "where this window was" as its corner of the
	// screen. utils/window-restore.js asks for it by name, because the board is not a DocumentSheet.
	it("tells window-restore which board to come back to", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
		expect(app.restorePageId).toBe("p2");
	});

	// And how far into that board the reader had zoomed, and where to: put back once, after the
	// first render has sized the window, and only on the board it was saved on.
	describe("the board's zoom and pan across a reload", () => {
		const VIEW = { scale: 2, left: 300, top: 120 };
		const surface = () => ({ place: vi.fn(() => true), placement: null });

		it("puts the board back where it was, once", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
			app._surface = surface();
			app._viewOnRender = { ...VIEW, pageId: "p2" };
			app._placeOnRender();
			app._placeOnRender();
			expect(app._surface.place).toHaveBeenCalledTimes(1);
			expect(app._surface.place).toHaveBeenCalledWith(expect.objectContaining(VIEW));
		});

		// The board it was saved on deleted or hidden since: a view of that sheet is a view of nothing here.
		it("opens fitted on a board other than the one the view was saved on", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
			app._surface = surface();
			app._viewOnRender = { ...VIEW, pageId: "p2" };
			app._placeOnRender();
			expect(app._surface.place).not.toHaveBeenCalled();
		});

		// ⚠ A version-1 map had no page when the view was saved; `_ensurePage` makes one on the restoring render.
		it("puts a view saved on no page back on the page made since", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
			app._surface = surface();
			app._viewOnRender = { ...VIEW, pageId: null };
			app._placeOnRender();
			expect(app._surface.place).toHaveBeenCalledWith(expect.objectContaining(VIEW));
		});

		it("keeps the view for the next render where this one drew no board", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
			app._surface = null;
			app._viewOnRender = { ...VIEW, pageId: "p2" };
			app._placeOnRender();
			app._surface = surface();
			app._placeOnRender();
			expect(app._surface.place).toHaveBeenCalledWith(expect.objectContaining(VIEW));
		});

		it("tells window-restore where the board is, or the view it is still waiting to put back", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
			app._surface = null;
			app._viewOnRender = { ...VIEW, pageId: "p2" };
			expect(app.restoreView).toEqual(VIEW);
			app._surface = { placement: { scale: 1.5, left: 0, top: 0 } };
			expect(app.restoreView).toEqual({ scale: 1.5, left: 0, top: 0 });
		});

		// The restorer keeps a window's view as it was given, so the window trims its own.
		it("hands window-restore a trimmed view, and none for a fitted board or a broken one", () => {
			const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p2" });
			app._surface = { placement: { scale: 1.234567, left: 812.3456, top: -40.04 } };
			expect(app.restoreView).toEqual({ scale: 1.2346, left: 812.3, top: -40 });
			app._surface = { placement: null };
			expect(app.restoreView).toBeNull();
			app._surface = { placement: { scale: 0, left: 1, top: 1 } };
			expect(app.restoreView).toBeNull();
		});
	});
});

// ── A collection with no maps in it ─────────────────────────────────────────
//
// What rubbing out the last map leaves behind: the collection stays, with nothing on its strip. Not
// "nobody on this map" and not "nothing shown to you" -- there is no map here at all, and the one
// thing to offer is the way to make one.
describe("a collection with no maps in it", () => {
	beforeEach(() => { globalThis.game.i18n = TABLE; });
	const plan = { graph: { nodes: {}, edges: {} } };

	it("has nothing to edit, no tab, and the plus for whoever may edit the collection", () => {
		const { app } = windowFor(null, { entry: pagedEntry([]) });
		expect(app._boardState.kind).toBe("none");
		expect(app.canEdit).toBe(false);
		expect(app.canAddMap).toBe(true);
		expect(app._pageTabs()).toBe("");
	});

	it("says so on the board, with New map as its one button", () => {
		const { app } = windowFor(null, { entry: pagedEntry([]) });
		const said = app._chrome(plan);
		expect(said.empty).toBe(true);
		expect(said.emptyLead).toBe("This collection has no maps yet.");
		expect(said.emptyAction).toMatchObject({ action: "pagenew", label: "New map" });
	});

	it("offers nothing to a reader who may not edit the collection", () => {
		const { app } = windowFor(null, { entry: pagedEntry([], { isOwner: false }) });
		expect(app.canAddMap).toBe(false);
		const said = app._chrome(plan);
		expect(said.emptyHint).toBe("Whoever keeps this collection has not added a map to it yet.");
		expect(said.emptyAction).toBeNull();
	});

	// A version 1 map has no pages either, and the board on its entry is perfectly editable.
	it("is not what a version 1 map is", () => {
		const { app } = windowFor(TWO_PEOPLE);
		expect(app._boardState.kind).not.toBe("none");
		expect(app.canEdit).toBe(true);
	});
});

// ── An edit whose board has moved on under it ───────────────────────────────────────────────────
//
// Every one of these is a write made a moment AFTER the question it answers: a drop landing after
// somebody else took the person off, a confirm answered after the reader changed tab, a debounce
// firing after a board was rubbed out or hidden. Each used to write what it was holding somewhere it
// no longer belonged -- and on a collection with no map left, onto the collection's own flag.

describe("a map rubbed out while something on it was still waiting to be written", () => {
	// ⚠ THE LAST MAP IN A COLLECTION. With nothing left to fall through to, a nudge flushed through
	// `boardDoc` used to land on the collection itself, which then opened as a version 1 map with a
	// nameless face on it -- and the next open carried that face onto a page every player could see.
	it("writes nothing onto the collection when its last map goes", () => {
		const on = hooksOf();
		const entry = pagedEntry([{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE }]);
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		app._pendingNudge.set("elena", { x: 55, y: 55 });
		app._pendingSeat.set("link1", 0.4);
		const bar = { flush: vi.fn(), discard: vi.fn(), destroy: vi.fn() };
		app._tieBar = bar;
		const [gone] = entry.pages.contents.splice(0, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(entry.updates).toEqual([]);
		expect(gone.updates).toEqual([]);
		expect(app._pendingNudge.size).toBe(0);
		expect(app._pendingSeat.size).toBe(0);
		expect(bar.flush).not.toHaveBeenCalled();
		expect(bar.discard).toHaveBeenCalled();
		expect(app._boardState.kind).toBe("none");
		expect(app.render).toHaveBeenCalled();
	});

	// The same trap one map earlier, where it was never nothing: `boardDoc` had fallen through to the
	// map that survives, and the nudge stood a nameless portrait on it.
	it("writes nothing onto the map that survives when the one being edited goes", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		app._pendingNudge.set("elena", { x: 55, y: 55 });
		const [gone, survivor] = entry.pages.contents;
		entry.pages.contents.splice(0, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(survivor.updates).toEqual([]);
		expect(app._pendingNudge.size).toBe(0);
		expect(app.render).toHaveBeenCalled();
	});

	// Hidden under a player is the other way a board goes out from under them: they could not write
	// to it now, and the board they fall through to is not the one the nudge was about.
	it("writes nothing onto another map when the one being edited is hidden from this player", () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		app._pendingNudge.set("elena", { x: 55, y: 55 });
		const [hidden, other] = entry.pages.contents;
		hidden.ownership = { default: 0 };
		on.get("updateJournalEntryPage")(hidden, { ownership: { default: 0 } });
		expect(other.updates).toEqual([]);
		expect(hidden.updates).toEqual([]);
		expect(app.render).toHaveBeenCalled();
	});

	// And a board that is still there is still written to, which is the half `_leaveBoard` exists for.
	it("still writes what was waiting onto a board the reader simply switches away from", () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._pendingNudge.set("elena", { x: 55, y: 55 });
		app._leaveBoard();
		expect(entry.pages.contents[0].updates).toHaveLength(1);
	});
});

describe("a write about somebody who is no longer there", () => {
	// ⚠ A LEAF WRITTEN ONTO NOBODY MAKES THEM AGAIN. `normalizeGraph` keeps a node that has nothing but
	// coordinates, so a drop landing a moment after the removal stood a blank, nameless portrait on
	// the board for the whole table.
	it("does not bring back somebody taken off while their portrait was being moved", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		expect(await app._moveNode("gone", { x: 40, y: 40 })).toBe(false);
		expect(entry.updates).toEqual([]);
	});

	it("still moves somebody who is there", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		expect(await app._moveNode("elena", { x: 40, y: 40 })).toBe(true);
		expect(entry.updates).toHaveLength(1);
	});

	it("writes no caption onto a line rubbed out while it was being typed", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		const written = await app._write(edgePatch("gone", { label: "hello" }), { onto: { kind: "edges", id: "gone" } });
		expect(written).toBe(false);
		expect(entry.updates).toEqual([]);
	});

	// Announced first and refused after, the reader was told something had happened that had not.
	it("says nothing, and writes nothing, where there is no board at all", async () => {
		const { app, entry, live } = windowFor(null, { entry: pagedEntry([]) });
		expect(await app._write(edgePatch("x", { label: "hi" }), { announce: "Added." })).toBe(false);
		expect(live.textContent ?? "").toBe("");
		expect(entry.updates).toEqual([]);
	});

	// The same for a player whose every map is still the GM's own: the collection's flag is not theirs
	// to draw on, and it is where the write used to go.
	it("writes nothing onto the collection for a player whose every map is hidden", async () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const entry = pagedEntry([{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE, hidden: true }]);
		const { app } = windowFor(null, { entry });
		expect(app.boardDoc).toBeNull();
		expect(await app._moveNode("elena", { x: 40, y: 40 })).toBe(false);
		expect(entry.updates).toEqual([]);
	});
});

describe("the arrow keys, the server and the undo", () => {
	stubNotifications();

	// The document does not hear about a write until the round trip is over, and the next arrow key asks
	// where the portrait is: answered off the document, the walk jumped back a step.
	it("holds a nudge on its way to the server as where the portrait is, until it lands", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		let land;
		entry.update = patch => { entry.updates.push(patch); return new Promise(done => { land = done; }); };
		app._pendingNudge.set("elena", { x: 44, y: 30 });
		const written = app._writeNudge();
		expect(app._landingNudge.get("elena")).toEqual({ x: 44, y: 30 });
		land(entry);
		await written;
		expect(app._landingNudge.has("elena")).toBe(false);
	});

	// An undo pressed inside the nudge's breath took back the change BEFORE it, and then the nudge
	// landed and emptied the redo stack under the undo just made.
	it("writes the arrow keys' last moves before it takes anything back", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		app._pendingNudge.set("elena", { x: 44, y: 30 });
		await app._stepHistory("back");
		// The nudge is written first, and is then the step the undo takes back: Elena goes home.
		expect(entry.updates).toHaveLength(2);
		expect(Object.entries(entry.updates[0]).find(([key]) => key.endsWith(".elena.x"))?.[1]).toBe(44);
		expect(Object.entries(entry.updates[1]).find(([key]) => key.endsWith(".elena.x"))?.[1]).toBe(20);
		expect(app._pendingNudge.size).toBe(0);
	});
});

describe("a question that outlives the board it was asked about", () => {
	stubNotifications();

	// The confirm is not modal. Answered after the reader changed tab, it took nobody off the board
	// they were looking at -- and said it had.
	it("takes nobody off a board the reader has left while it was being asked, and says so", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._confirm = vi.fn(async () => { app._pageId = "p2"; return true; });
		await app._removePerson("elena");
		expect(entry.pages.contents.every(page => page.updates.length === 0)).toBe(true);
		expect(globalThis.ui.notifications.info).toHaveBeenCalled();
	});

	// A line drawn to them while the question was up is a line this removal has to take with it.
	it("takes with them a line drawn to them while the question was up", async () => {
		const graph = structuredClone(TWO_PEOPLE);
		const { app, entry } = windowFor(graph);
		app._confirm = vi.fn(async () => {
			graph.edges.late = { a: "stefan", b: "elena", label: "", ink: "rose", dir: "none", note: "" };
			return true;
		});
		await app._removePerson("elena");
		expect(Object.keys(entry.updates[0]).some(key => key.includes("late"))).toBe(true);
	});
});

describe("a board that goes out from under a render", () => {
	// `_leaveBoard`'s rail cannot see this one: the stale entry's pages are all still in memory.
	it("throws away what was half-written when the collection itself is deleted", () => {
		const on = hooksOf();
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		app.close = vi.fn();
		app._wireSync();
		app._pendingNudge.set("elena", { x: 44, y: 30 });
		on.get("deleteJournalEntry")({ id: "map1" });
		expect(app._pendingNudge.size).toBe(0);
		expect(app.close).toHaveBeenCalled();
		expect(entry.updates).toEqual([]);
	});

	// The entry's ownership lowered, say, so a player can no longer see the page they were nudging on:
	// the render lands them on another board, and the nudge's ids name nobody there.
	it("throws away what was half-written for a board a render has moved the reader off", async () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const entry = pagedEntry([
			{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE, hidden: true },
			{ id: "p2", name: "Marshedge", graph: EMPTY_BOARD },
		]);
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._pendingNudge.set("elena", { x: 44, y: 30 });
		await app.getData();
		expect(app._pageId).toBe("p2");
		expect(app._pendingNudge.size).toBe(0);
	});

	it("keeps it where the render stays on the same board", async () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app._pendingNudge.set("elena", { x: 44, y: 30 });
		await app.getData();
		expect(app._pendingNudge.size).toBe(1);
	});

	// A GM in core's own ownership dialog: the same board, the same strip, and no pen any more. The
	// tools are drawn by the render, so only a render can take them away.
	it("renders again when the board's own ownership takes the edit away", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._drewEditable = true;
		app._wireSync();
		const page = entry.pages.contents[0];
		Object.defineProperty(page, "isOwner", { get: () => false, configurable: true });
		on.get("updateJournalEntryPage")(page, { ownership: { default: 2 } });
		expect(app.render).toHaveBeenCalled();
	});
});

describe("a collection's shape changing under an open window", () => {
	// ⚠ THE FIRST MAP IN A COLLECTION THAT HAD NONE is a different window rather than a new tab: the
	// strip's tools, the footer and the board all hang off having a board, and a repaint can only
	// rewrite markup a render put there.
	it("renders again when a collection with no maps in it gains its first", () => {
		const on = hooksOf();
		const entry = pagedEntry([]);
		const { app } = windowFor(null, { entry });
		app._wireSync();
		const made = pageFor("The Millers", EMPTY_BOARD, { id: "p1", sort: 0, parent: entry });
		entry.pages.contents.push(made);
		on.get("createJournalEntryPage")(made);
		expect(app.render).toHaveBeenCalled();
	});

	// And only then. A player whose every map is hidden is on no page either, and rendering their
	// whole window each time the GM makes another hidden map -- The Party's own board, the first time
	// the GM opens the map -- or files a page of prose on the entry, redraws a window in which nothing
	// they can see has changed.
	it("does not render for a page that changes nothing this reader is standing on", () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const on = hooksOf();
		const entry = pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]);
		const { app } = windowFor(null, { entry });
		app._wireSync();
		const hidden = pageFor("The Party", EMPTY_BOARD, {
			id: "p2", sort: 100000, parent: entry, ownership: { default: 0 },
		});
		entry.pages.contents.push(hidden);
		on.get("createJournalEntryPage")(hidden);
		const prose = pageFor("Notes for tonight", null, { id: "p3", sort: 200000, parent: entry });
		entry.pages.contents.push(prose);
		on.get("createJournalEntryPage")(prose);
		expect(app.render).not.toHaveBeenCalled();
	});

	// ⚠ THE FIRST MAP IN AN EMPTY COLLECTION IS ALREADY THE ONE UP by the time it is gone to: `mapPage`
	// falls to the only page there is. Taken as a switch to the tab already showing, its news went
	// unsaid and the focus fell to the page body.
	it("says the first map in an empty collection has been added, and takes the focus to its tab", async () => {
		globalThis.game.i18n = TABLE;
		const entry = pagedEntry([]);
		const { app } = windowFor(null, { entry });
		app._askPageName = vi.fn().mockResolvedValue("The Millers");
		await app._addPage();
		const made = entry.pages.contents.at(-1);
		expect(app._sayOnRender).toBe(TABLE.format("stonetop.relmap.pages.added", { name: "The Millers" }));
		expect(app._focusOnRender).toBe(`[data-relmap-page="${made.id}"]`);
		expect(app.render).toHaveBeenCalled();
	});

	// A press on the tab already up, with nothing to say, is still nothing.
	it("does nothing for a switch to the board already up", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app.showPage("p1");
		expect(app.render).not.toHaveBeenCalled();
		expect(app._sayOnRender).toBeUndefined();
	});

	// The strip is there for the plus, and it is not a tab list: there is no tab in it, and a panel
	// labelled by a tab that does not exist is announced as though something were there.
	it("claims no tab list for a collection with no maps in it, and one for a collection with maps", async () => {
		const empty = await windowFor(null, { entry: pagedEntry([]) }).app.getData();
		expect(empty.showPages).toBe(true);
		expect(empty.hasPageTabs).toBe(false);
		const full = await windowFor(null, { entry: TWO_BOARDS() }).app.getData();
		expect(full.hasPageTabs).toBe(true);
	});

	// The reorder hint is read out for the thing that has the focus, which is a tab and never the strip.
	it("points every tab that can be moved at the sentence saying how", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		expect(app._pageTabs()).toContain(`aria-describedby="${app._pageOrderHintId()}"`);
	});
});

describe("a render asked for while another is still drawing", () => {
	// AppV1 returns at once from a render asked for mid-render, and the first map added to an empty
	// collection asks for exactly that: its create sets off one render and `showPage` a second. What
	// the second was asked to say, and where to put the focus, belong to the render still drawing.
	it("leaves its news and its focus for the render still drawing, and says them once one has drawn", async () => {
		const { app } = windowFor();
		const base = Object.getPrototypeOf(RelationshipMapWindow.prototype);
		const drew = vi.spyOn(base, "_render").mockImplementation(async function () {});
		try {
			app._closed = false;
			app._ensurePage = async () => {};
			app._announce = vi.fn();
			app._sayOnRender = "The Millers has been added.";
			app._focusOnRender = "[data-relmap-page=\"made1\"]";

			app.rendered = false;
			app._state = Application.RENDER_STATES.RENDERING;
			await app._render(false, {});
			expect(app._announce).not.toHaveBeenCalled();
			expect(app._sayOnRender).toBe("The Millers has been added.");
			expect(app._focusOnRender).toBe("[data-relmap-page=\"made1\"]");

			app.rendered = true;
			app._state = Application.RENDER_STATES.RENDERED;
			await app._render(false, {});
			expect(app._announce).toHaveBeenCalledWith("The Millers has been added.");
			expect(app._sayOnRender).toBeNull();
			expect(app._focusOnRender).toBeNull();
		} finally {
			drew.mockRestore();
		}
	});
});

describe("who may arrange the maps of a collection", () => {
	// ⚠ STONETOP'S OWN RULE, AND NOT THE PUBLIC MODULE'S. A player whose every map is still the GM's
	// own waits for the GM to show them one; the panel over the board says so.
	it("keeps the plus from a player whose every map is hidden from them", () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const { app } = windowFor(null, { entry: pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]) });
		expect(app._boardState.kind).toBe("unshared");
		expect(app.canAddMap).toBe(false);
	});

	// A map is deleted through the collection. Refused only after `forgetHistory`, the reader lost that
	// map's undo for a map that was still there.
	it("asks nothing, and forgets nothing, for a map in a collection the reader may not arrange", async () => {
		globalThis.game.user = { id: "u1", isGM: false };
		const entry = pagedEntry([{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE }], { isOwner: false });
		// The map is this player's own -- the grant written for whoever made it -- in a collection the
		// GM has since locked. So they can see it and draw on it, and the trash used to show.
		entry.pages.contents[0].ownership = { default: 0, u1: 3 };
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(app.canEdit).toBe(true);
		app._confirm = vi.fn().mockResolvedValue(true);
		await app._removePage();
		expect(app._confirm).not.toHaveBeenCalled();
		expect(app._pageTabs()).not.toContain("draggable");
	});
});

describe("keeping up with pages being changed elsewhere", () => {
	const GRAPH_WRITE = { flags: { "stonetop-pwd": { relationshipMap: { nodes: {} } } } };

	it("ignores a page write to a different journal entirely", () => {
		const on = hooksOf();
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app.sync = vi.fn();
		app._wireSync();
		on.get("updateJournalEntryPage")({ id: "p1", parent: { id: "elsewhere" } }, GRAPH_WRITE);
		expect(app.sync).not.toHaveBeenCalled();
	});

	// ⚠ THE OTHER HALF OF WHY A BOARD IS ITS OWN DOCUMENT. Two people at one table working on two
	// pages of the same map must not repaint each other.
	it("does not repaint when a board this reader is not on changes", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app.sync = vi.fn();
		app._wireSync();
		on.get("updateJournalEntryPage")(entry.pages.contents[1], GRAPH_WRITE);
		expect(app.sync).not.toHaveBeenCalled();
	});

	it("repaints when the board it is showing changes", async () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app.sync = vi.fn();
		app._wireSync();
		on.get("updateJournalEntryPage")(entry.pages.contents[0], GRAPH_WRITE);
		await new Promise(r => setTimeout(r, 90));
		expect(app.sync).toHaveBeenCalled();
	});

	// A rename is the STRIP's business whichever board it happened to: renaming a page this reader
	// is not on still changes what the strip says.
	it("rewrites the strip when any board is renamed, without repainting the board", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app, strip } = windowFor(null, { entry, pageId: "p1" });
		app.sync = vi.fn();
		app._wireSync();
		app._paintPages();
		entry.pages.contents[1].name = "The Marshes";
		on.get("updateJournalEntryPage")(entry.pages.contents[1], { name: "The Marshes" });
		expect(strip.innerHTML).toContain("The Marshes");
		expect(app.sync).not.toHaveBeenCalled();
	});

	it("puts a board added elsewhere into the strip without re-rendering", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app, strip } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		app._paintPages();
		const made = pageFor("The Millers", EMPTY_BOARD, { id: "p3", sort: 300000, parent: entry });
		entry.pages.contents.push(made);
		on.get("createJournalEntryPage")(made);
		expect(strip.innerHTML).toContain("The Millers");
		expect(app.render).not.toHaveBeenCalled();
	});

	// ⚠ A window left pointing at a deleted document goes on looking live while every write it
	// makes vanishes. The board, its shape and the whole bar belong to another page now, so this is
	// the one page change that takes a full render.
	it("moves this reader off a board somebody else has rubbed out, and re-renders", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		const [gone] = entry.pages.contents.splice(0, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(app._pageId).toBeNull();
		expect(app.mapPage.name).toBe("Marshedge");
		expect(app.render).toHaveBeenCalled();
	});

	it("only rewrites the strip when the board rubbed out was not the one being read", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app, strip } = windowFor(null, { entry, pageId: "p1" });
		app._wireSync();
		app._paintPages();
		const [gone] = entry.pages.contents.splice(1, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(app._pageId).toBe("p1");
		expect(app.render).not.toHaveBeenCalled();
		expect(strip.innerHTML).not.toContain("Marshedge");
	});

	// `rendered` is false for a CLOSED window as well as a mid-render one, and a render from here
	// would reopen a board the reader had shut a moment before somebody else touched the map.
	it("drives nothing at all from a window that is not on screen", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app.rendered = false;
		app._wireSync();
		const [gone] = entry.pages.contents.splice(0, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(app.render).not.toHaveBeenCalled();
	});

	it("lets go of all three page hooks when it closes", async () => {
		const off = vi.fn();
		globalThis.Hooks = { on: vi.fn(), off };
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		app._wireSync();
		app._surface = null;
		app._teardownDrag = null;
		Object.getPrototypeOf(Object.getPrototypeOf(app)).close = async () => {};
		await app.close();
		for (const hook of ["updateJournalEntryPage", "createJournalEntryPage", "deleteJournalEntryPage"]) {
			expect(off).toHaveBeenCalledWith(hook, expect.any(Function));
		}
	});
});

describe("which board this window is standing on", () => {
	// ⚠ WHAT THE DELETE HOOK LEANS ON. Null means "whichever board comes first", and left null the
	// hook cannot tell "the board this reader was standing on has just gone" from "some other board
	// has" — by the time it is asked the page is gone and `mapPage` has already fallen through to
	// another one, leaving the reader looking at a board that no longer exists.
	it("is pinned to a concrete page by every render", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry });
		expect(app._pageId).toBeNull();
		await app.getData();
		expect(app._pageId).toBe("p1");
	});

	it("heals an id that has gone stale rather than showing nothing", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "rubbed-out-elsewhere" });
		await app.getData();
		expect(app._pageId).toBe("p1");
	});

	// The rail under the pinning: a window that has not rendered yet is one where any deletion may
	// have changed what it would show.
	it("moves a reader who never picked a page off a board that has been rubbed out", () => {
		const on = hooksOf();
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry });
		app._wireSync();
		const [gone] = entry.pages.contents.splice(0, 1);
		on.get("deleteJournalEntryPage")(gone);
		expect(app.render).toHaveBeenCalled();
	});
});

describe("adding a board from the strip", () => {
	// OPENED ON, not merely created. A page made at the end of a strip the reader may not even be
	// looking at the end of, and not shown, is a button whose only visible effect is a tab lighting
	// up somewhere off-screen.
	it("makes the board and takes the reader straight to it", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._askPageName = vi.fn().mockResolvedValue("The Millers");
		await app._addPage();
		const made = entry.pages.contents.at(-1);
		expect(made.name).toBe("The Millers");
		expect(app._pageId).toBe(made.id);
		expect(app.render).toHaveBeenCalled();
	});

	// It says so out loud, and says the right thing: arriving at a board you have just made is news,
	// where arriving at one you picked off the strip is only navigation. ⚠ The real language table,
	// because the suite's own `beforeEach` replaces `globalThis.game` and the two sentences are only
	// tellable apart once they are actually sentences.
	it("says the board has been added rather than merely that it is showing", async () => {
		globalThis.game.i18n = TABLE;
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._askPageName = vi.fn().mockResolvedValue("The Millers");
		await app._addPage();
		expect(app._sayOnRender).toContain("The Millers");
		expect(app._sayOnRender).not.toBe(
			TABLE.format("stonetop.relmap.pages.now", { name: "The Millers" }));
	});

	it("makes nothing at all when the reader backs out of the name box", async () => {
		const entry = TWO_BOARDS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._askPageName = vi.fn().mockResolvedValue(null);
		await app._addPage();
		expect(entry.pages.contents).toHaveLength(2);
		expect(app.render).not.toHaveBeenCalled();
	});
});

// ── Putting the boards in an order ──────────────────────────────────────────────────────────────
//
// A tab can be dragged along the strip, or moved with Ctrl and an arrow key. The arithmetic and the
// write are `moveMapPage`'s, and proved in tests/relmap/relmap-doc.test.js; what matters here is the
// gesture: which tab was taken hold of, which side of which tab it was let go over, that the
// keyboard reaches the same thing, and that a reader who cannot see the strip is told where the
// board landed.

/** One tab of the strip as the handlers meet it. `closest` answers for itself, which is what a drop
 * landing on the button rather than on the text inside it does. */
function tabEl(id, left) {
	const node = el({ dataset: { relmapPage: id }, tabIndex: -1, draggable: true });
	node.closest = sel => (sel === "[data-relmap-page]" ? node : null);
	node.getBoundingClientRect = () => ({ left, width: 100, right: left + 100 });
	node.focus = vi.fn();
	return node;
}

/** A window over three boards, with a strip of tabs the drag handlers can find. */
function stripWindow() {
	const entry = pagedEntry([
		{ id: "p1", name: "Stonetop" },
		{ id: "p2", name: "Marshedge" },
		{ id: "p3", name: "The Millers" },
	]);
	const made = windowFor(null, { entry, pageId: "p1" });
	const tabs = [tabEl("p1", 0), tabEl("p2", 100), tabEl("p3", 200)];
	tabs.forEach((tab, i) => { tab.nextElementSibling = tabs[i + 1] ?? null; });
	made.root.all["[data-relmap-page]"] = tabs;
	return { ...made, tabs };
}

/** The strip's order, read back off the documents rather than off the markup. */
const boardOrder = entry => listVisibleMapPages(entry).map(page => page.name);

describe("putting the boards in an order", () => {
	it("lets a reader who may edit pick a tab up, on a map with two boards to order", () => {
		const { app } = windowFor(null, { entry: TWO_BOARDS(), pageId: "p1" });
		expect(app._pageTabs()).toContain("draggable=\"true\"");
	});

	// A reader who may only look may not rearrange what the rest of the table sees, and a single
	// board has no order to be in: both keep the plain pointer that says "this switches boards".
	it("does not offer it to a reader who may only look", () => {
		const entry = pagedEntry([{ id: "p1", name: "Stonetop" }, { id: "p2", name: "Marshedge" }],
			{ isOwner: false });
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(app._pageTabs()).not.toContain("draggable");
	});

	it("does not offer it on a map with one board", () => {
		const entry = pagedEntry([{ id: "p1", name: "Stonetop" }]);
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(app._pageTabs()).not.toContain("draggable");
	});

	it("puts a tab in front of the one whose front half it was let go over", async () => {
		const { app, entry, tabs } = stripWindow();
		app._onPageDragStart({ target: tabs[2], dataTransfer: { setData: vi.fn() } });
		await app._onPageDrop({ target: tabs[0], clientX: 10, preventDefault: vi.fn() });
		expect(boardOrder(entry)).toEqual(["The Millers", "Stonetop", "Marshedge"]);
	});

	// The same drop on the other half of the same tab means the other thing, which is what the mark
	// under the pointer has been promising for the whole of the drag.
	it("puts it behind when the pointer is on the back half", async () => {
		const { app, entry, tabs } = stripWindow();
		app._onPageDragStart({ target: tabs[2], dataTransfer: { setData: vi.fn() } });
		await app._onPageDrop({ target: tabs[0], clientX: 90, preventDefault: vi.fn() });
		expect(boardOrder(entry)).toEqual(["Stonetop", "The Millers", "Marshedge"]);
	});

	it("puts it on the far end when it is let go over the back half of the last tab", async () => {
		const { app, entry, tabs } = stripWindow();
		app._onPageDragStart({ target: tabs[0], dataTransfer: { setData: vi.fn() } });
		await app._onPageDrop({ target: tabs[2], clientX: 290, preventDefault: vi.fn() });
		expect(boardOrder(entry)).toEqual(["Marshedge", "The Millers", "Stonetop"]);
	});

	// ⚠ AN ACTOR CROSSING THE STRIP ON ITS WAY TO THE BOARD IS NOT A TAB. Nothing is marked up as
	// though it could be dropped between two boards, and `preventDefault` is never called -- which
	// is what leaves the drag to the board underneath.
	it("takes no notice of a drag that did not start on the strip", async () => {
		const { app, entry, tabs } = stripWindow();
		const over = { target: tabs[1], clientX: 110, preventDefault: vi.fn(), dataTransfer: {} };
		app._onPageDragOver(over);
		expect(over.preventDefault).not.toHaveBeenCalled();
		expect(tabs[1].classList.contains("is-drop-before")).toBe(false);
		await app._onPageDrop({ target: tabs[1], clientX: 110, preventDefault: vi.fn() });
		expect(boardOrder(entry)).toEqual(["Stonetop", "Marshedge", "The Millers"]);
	});

	it("marks the edge a drop would land against, and only one of them", () => {
		const { app, tabs } = stripWindow();
		app._onPageDragStart({ target: tabs[0], dataTransfer: { setData: vi.fn() } });
		expect(tabs[0].classList.contains("is-dragging")).toBe(true);
		app._onPageDragOver({ target: tabs[2], clientX: 210, preventDefault: vi.fn(), dataTransfer: {} });
		expect(tabs[2].classList.contains("is-drop-before")).toBe(true);
		app._onPageDragOver({ target: tabs[2], clientX: 290, preventDefault: vi.fn(), dataTransfer: {} });
		expect(tabs[2].classList.contains("is-drop-before")).toBe(false);
		expect(tabs[2].classList.contains("is-drop-after")).toBe(true);
	});

	// A drag let go of over the board, or over the desktop, never reaches a drop: the marks it left
	// would sit on the strip for the rest of the session.
	it("puts every mark away when a drag is abandoned", () => {
		const { app, tabs } = stripWindow();
		app._onPageDragStart({ target: tabs[0], dataTransfer: { setData: vi.fn() } });
		app._onPageDragOver({ target: tabs[1], clientX: 110, preventDefault: vi.fn(), dataTransfer: {} });
		app._clearPageDrag();
		expect(app._dragPage).toBe("");
		expect(tabs.some(tab => tab.classList.contains("is-dragging")
			|| tab.classList.contains("is-drop-before")
			|| tab.classList.contains("is-drop-after"))).toBe(false);
	});

	// ⚠ THE KEYBOARD'S WAY TO THE SAME THING, and not a convenience: a drag across a scrolling strip
	// is the hardest thing this window could ask of the reader at this table on a screen magnifier.
	it("moves the tab one place along on Ctrl and an arrow", async () => {
		const right = stripWindow();
		await right.app._onPageKey({
			key: "ArrowRight", ctrlKey: true, target: right.tabs[0], preventDefault: vi.fn(),
		});
		expect(boardOrder(right.entry)).toEqual(["Marshedge", "Stonetop", "The Millers"]);
		// A window of its own rather than a second press on the first: the strip these tabs stand
		// for is rewritten by the repaint, and the fakes here do not move with it.
		const left = stripWindow();
		await left.app._onPageKey({
			key: "ArrowLeft", ctrlKey: true, target: left.tabs[2], preventDefault: vi.fn(),
		});
		expect(boardOrder(left.entry)).toEqual(["Stonetop", "The Millers", "Marshedge"]);
	});

	// The strip is rewritten by the repaint the move asks for, so without this a second press would
	// arrive at nothing -- with Ctrl still held down.
	it("keeps the keyboard on the tab it just moved", async () => {
		const { app, tabs } = stripWindow();
		await app._movePage("p3", "p1");
		expect(tabs[2].focus).toHaveBeenCalled();
		// And the strip's one open tab stop moves with it, or the reader's next Tab press would
		// leave the strip entirely.
		expect(tabs[2].tabIndex).toBe(0);
		expect(tabs.filter(tab => tab.tabIndex === 0)).toHaveLength(1);
	});

	it("does nothing at the ends of the strip", async () => {
		const { app, entry, tabs } = stripWindow();
		await app._onPageKey({
			key: "ArrowLeft", ctrlKey: true, target: tabs[0], preventDefault: vi.fn(),
		});
		await app._onPageKey({
			key: "ArrowRight", ctrlKey: true, target: tabs[2], preventDefault: vi.fn(),
		});
		expect(boardOrder(entry)).toEqual(["Stonetop", "Marshedge", "The Millers"]);
	});

	// A plain arrow key still MOVES FOCUS ONLY. The two gestures are one keypress apart, and an
	// arrow that reordered the strip would be a reader looking for a board and rearranging the map.
	it("leaves a plain arrow key moving the focus and nothing else", async () => {
		const { app, entry, tabs } = stripWindow();
		await app._onPageKey({ key: "ArrowRight", target: tabs[0], preventDefault: vi.fn() });
		expect(boardOrder(entry)).toEqual(["Stonetop", "Marshedge", "The Millers"]);
		expect(tabs[1].focus).toHaveBeenCalled();
	});

	// WHERE IT IS NOW, in the terms a reader who cannot see the strip can act on: which place of how
	// many, and not merely that something moved.
	it("says which place the board came to rest in", async () => {
		globalThis.game.i18n = TABLE;
		const { app, live } = stripWindow();
		await app._movePage("p1", null);
		expect(live.textContent).toBe(TABLE.format("stonetop.relmap.pages.moved", {
			name: "Stonetop", index: 3, count: 3,
		}));
	});

	it("is refused for a reader who may only look", async () => {
		const entry = pagedEntry([{ id: "p1", name: "Stonetop" }, { id: "p2", name: "Marshedge" }],
			{ isOwner: false });
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(await app._movePage("p2", "p1")).toBe(false);
		expect(entry.pages.contents.flatMap(page => page.updates)).toEqual([]);
		expect(entry.updates).toEqual([]);
	});

	// ⚠ THE WRITE IS A ROUND TRIP AND CAN BE REFUSED — permission withdrawn mid-session, the page
	// deleted by somebody else. Ctrl-and-an-arrow does not wait for it, so a rejection there had
	// nowhere to land but an unhandled promise, with the reader looking at a strip that did not
	// move and told nothing whatever. The writer answers for it, so both gestures are covered.
	describe("when the write is refused", () => {
		const refusing = () => {
			const made = stripWindow();
			made.entry.updateEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
			globalThis.ui = { notifications: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } };
			globalThis.game.i18n = TABLE;
			return made;
		};

		it("says so instead of throwing", async () => {
			const { app, entry, live } = refusing();
			expect(await app._movePage("p1", null)).toBe(false);
			expect(globalThis.ui.notifications.warn)
				.toHaveBeenCalledWith(TABLE.localize("stonetop.relmap.pages.moveFailed"));
			// Said as well as shown: the reader on a magnifier is looking at the tab, not at the
			// corner of the screen a notification appears in.
			expect(live.textContent).toBe(TABLE.localize("stonetop.relmap.pages.moveFailed"));
			expect(boardOrder(entry)).toEqual(["Stonetop", "Marshedge", "The Millers"]);
		});

		it("carries no rejection out of the keyboard's way in, which does not await it", async () => {
			const { app, tabs } = refusing();
			// The handler is deliberately synchronous — the keyboard must not block on a network
			// write — so there is no promise here to attach a catch to. That the warning arrives
			// at all is the proof the rejection was answered inside rather than escaping.
			app._onPageKey({ key: "ArrowRight", ctrlKey: true, target: tabs[0], preventDefault: vi.fn() });
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(globalThis.ui.notifications.warn).toHaveBeenCalled();
		});

		it("carries none out of the drop either", async () => {
			const { app, tabs } = refusing();
			app._onPageDragStart({ target: tabs[2], dataTransfer: { setData: vi.fn() } });
			await expect(app._onPageDrop({ target: tabs[0], clientX: 10, preventDefault: vi.fn() }))
				.resolves.not.toThrow();
			expect(globalThis.ui.notifications.warn).toHaveBeenCalled();
		});
	});
});

// ── Taking a change back ────────────────────────────────────────────────────────────────────────
//
// The stacks themselves are proved in tests/relmap/relmap-history.test.js. What matters here is the
// wiring: that every edit this window makes is remembered by having gone through the one funnel,
// that an undo writes leaf paths like any other edit, that it does not become a change of its own,
// and that each board keeps its own.

/** The flag path prefix, spelled out once for the assertions below. */
const FLAG = "flags.stonetop-pwd.relationshipMap";

/**
 * A map whose boards actually KEEP what is written to them.
 *
 * The fakes above record their updates and never apply them, which is all the rest of this file
 * needs. An undo cannot be proved against one: the whole question it answers is what a step
 * recorded against one board does to the board as it stands NOW, so the board has to move.
 *
 * They also carry a `uuid`, which is how a history finds its board again (relmap-history.js).
 */
function livingMap(boards) {
	const pages = [];
	const entry = {
		id: "map1",
		name: "The people of Stonetop",
		isOwner: true,
		updates: [],
		pages: { get contents() { return pages; } },
		getFlag: (scope, key) =>
			(scope === "stonetop-pwd" && key === "relationshipMap" ? { version: 2 } : null),
		update(patch) { entry.updates.push(patch); return Promise.resolve(entry); },
	};
	boards.forEach((board, i) => {
		const page = {
			id: board.id,
			name: board.name,
			sort: i * 100000,
			parent: entry,
			uuid: `JournalEntry.map1.JournalEntryPage.${board.id}`,
			updates: [],
			// The ownership every shown board carries: INHERIT, which takes the map's own, and a map
			// is owned by everybody at the table. `isOwner` is DERIVED from it exactly as core
			// derives it, because the window asks the PAGE whether this reader may edit the board
			// and a fake that simply said yes would certify it asking anything at all.
			ownership: board.hidden ? { default: 0 } : { default: -1 },
			testUserPermission(user, permission) {
				if (user?.isGM) return true;
				const level = page.ownership?.[user?.id] ?? page.ownership?.default ?? -1;
				if (level === -1) return !!page.parent?.isOwner;
				return level >= (permission === "OWNER" ? 3 : 2);
			},
			get isOwner() { return page.testUserPermission(game?.user, "OWNER"); },
			flag: foundry.utils.deepClone(board.graph ?? EMPTY_BOARD),
			getFlag: (scope, key) =>
				(scope === "stonetop-pwd" && key === "relationshipMap" ? page.flag : null),
			update(patch) {
				page.updates.push(patch);
				for (const [key, value] of Object.entries(patch)) {
					const parts = key.slice(`${FLAG}.`.length).split(".");
					const leaf = parts[parts.length - 1];
					// Walked to ANY depth, as the document's own merge does: a person in a group is a
					// leaf one level below a field (`groups.<id>.members.<person>`).
					let at = page.flag;
					for (const part of parts.slice(0, -1)) at = (at[part] ??= {});
					if (leaf.startsWith("-=")) delete at[leaf.slice(2)];
					else at[leaf] = value;
				}
				return Promise.resolve(page);
			},
		};
		pages.push(page);
	});
	return { entry, pages };
}

const ONE_LIVING_BOARD = () => livingMap([{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE }]);
/** The person bar's change, as its Save hands it over. */
const saved = ({ fields = {}, wear = [], off = [], defs = {}, drop = [] } = {}) => ({ fields, wear, off, defs, drop });
const DEAD_CHIP = Object.freeze({ id: "dead", name: "Dead", icon: "fa-skull", ink: "crimson" });

describe("taking a change back", () => {
	// The stacks outlive the window they were filled through, which is the point of them -- so a
	// board named by one test would still be carrying the last one's steps.
	beforeEach(() => forgetAllHistory());
	afterEach(() => forgetAllHistory());

	it("puts a moved portrait back, and then forward again", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		expect(readGraph(page).nodes.elena.x).toBe(80);
		expect(app._history.canUndo).toBe(true);

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.x).toBe(20);
		expect(readGraph(page).nodes.elena.y).toBe(30);
		expect(app._history.canUndo).toBe(false);
		expect(app._history.canRedo).toBe(true);

		await app._stepHistory("forward");
		expect(readGraph(page).nodes.elena.x).toBe(80);
		expect(app._history.canRedo).toBe(false);
	});

	// ⚠ THE DECISION THE WHOLE FEATURE RESTS ON, asserted where it can actually be broken. An undo
	// that wrote the graph back would be one write of `...relationshipMap.nodes`, and it would take
	// every change anybody else at the table had made with it.
	it("takes a change back with LEAF paths, exactly as the change was made", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		await app._stepHistory("back");
		expect(page.updates).toHaveLength(2);
		expect(Object.keys(page.updates[1]).sort()).toEqual([
			`${FLAG}.nodes.elena.x`, `${FLAG}.nodes.elena.y`,
		]);
	});

	// Otherwise the button would flip one edit on and off for ever.
	it("never records the undo itself as a change to take back", async () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		await app._stepHistory("back");
		expect(app._history.canUndo).toBe(false);
	});

	it("says so, and writes nothing, when there is nothing left to take back", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(await app._stepHistory("back")).toBe(false);
		expect(page.updates).toEqual([]);
	});

	// The ask, in the user's own words: at least twenty previous states.
	it("keeps at least the twenty states that were asked for", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		for (let step = 1; step <= 20; step += 1) await app._moveNode("elena", { x: 30 + step, y: 30 });
		expect(readGraph(page).nodes.elena.x).toBe(50);
		for (let step = 0; step < 20; step += 1) await app._stepHistory("back");
		// Twenty presses reach the seat the portrait started the evening in.
		expect(readGraph(page).nodes.elena.x).toBe(20);
		expect(app._history.canUndo).toBe(false);
	});

	it("puts somebody taken off the map back, with every line that came off with them", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const before = readGraph(page);
		await app._write(dropNodePatch(before, "elena"), { label: "taking Elena off" });
		expect(readGraph(page).nodes.elena).toBeUndefined();
		expect(readGraph(page).edges.link1).toBeUndefined();

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena).toEqual(before.nodes.elena);
		expect(readGraph(page).edges.link1).toEqual(before.edges.link1);
	});

	// ⚠ ONE MAP IS SEVERAL NAMED BOARDS, and a history shared between them would make undo mean
	// "take back whatever I last did, wherever I did it" -- pressed on a board where nothing has
	// changed, it would silently move a portrait on another one.
	it("gives each board of a map its own history", async () => {
		const { entry } = livingMap([
			{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE },
			{ id: "p2", name: "Marshedge", graph: TWO_PEOPLE },
		]);
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		expect(app._history.canUndo).toBe(true);

		app._pageId = "p2";
		expect(app._history.canUndo).toBe(false);

		app._pageId = "p1";
		expect(app._history.canUndo).toBe(true);
	});

	// A run of arrow keys is one gesture, and a reader walking somebody across the board wants one
	// press to put them back -- not one per pause they made on the way.
	it("folds a run of arrow keys into one change", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 25, y: 30 }, { coalesce: "node:elena" });
		await app._moveNode("elena", { x: 30, y: 30 }, { coalesce: "node:elena" });
		await app._moveNode("elena", { x: 35, y: 30 }, { coalesce: "node:elena" });
		expect(readGraph(page).nodes.elena.x).toBe(35);

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.x).toBe(20);
		expect(app._history.canUndo).toBe(false);
	});

	// ⚠ A LABEL AND A NUDGE OF THE SAME PERSON ARE TWO CHANGES. They shared `node:<id>` once, and an
	// undo inside the fold window took the label back with the move.
	it("never folds a label typed into an arrow-key nudge of the same person", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ fields: { subtitle: "Iron Knight" } }));
		await app._moveNode("elena", { x: 25, y: 30 }, { coalesce: "node:elena" });

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.x).toBe(20);
		expect(readGraph(page).nodes.elena.subtitle).toBe("Iron Knight");
		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.subtitle).toBe("");
	});

	// A DEAD ACTOR ARRIVES WEARING DEAD (relmap/relmap-dead.js), in the write that seats them, so one
	// undo takes the person and the chip back together.
	it("seats a dead actor wearing the Dead chip, and one undo takes both back", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const hafgan = { uuid: "Actor.hafgan", name: "Hafgan", img: "", type: "character", flags: { "stonetop-pwd": { deathsDoor: "dead" } } };
		await app._addNodeFor(hafgan, { left: 50, top: 80 });
		const [id] = Object.entries(readGraph(page).nodes).find(([, n]) => n.uuid === "Actor.hafgan");
		expect(readGraph(page).nodes[id].chips).toEqual({ dead: true });
		expect(readGraph(page).chips.dead).toMatchObject({ icon: "fa-skull" });

		await app._stepHistory("back");
		expect(readGraph(page).nodes[id]).toBeUndefined();
		expect(readGraph(page).chips.dead).toBeUndefined();
	});

	// TAG CHIPS ("Dead"): put on with the rest of the person bar's change, one undo to take back, and a
	// chip made and worn in one Save is one step that takes the chip away again with it.
	it("puts a chip on somebody and takes it back, the chip's copy on this board and all", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP] }));
		expect(readGraph(page).chips.dead).toEqual({ name: "Dead", icon: "fa-skull", ink: "crimson" });
		expect(readGraph(page).nodes.elena.chips).toEqual({ dead: true });

		await app._stepHistory("back");
		expect(readGraph(page).chips.dead).toBeUndefined();
		expect(readGraph(page).nodes.elena.chips).toEqual({});
	});

	it("takes a chip off somebody, and puts it back on", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP] }));
		await app._savePerson("elena", saved({ off: ["dead"] }));
		expect(readGraph(page).nodes.elena.chips).toEqual({});
		expect(readGraph(page).chips.dead).toBeTruthy();
		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.chips).toEqual({ dead: true });
	});

	// ONE SAVE IS ONE STEP, whatever it changed: the label, the side and the chips come back together.
	it("writes the label, side and chips of one Save as one step", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ fields: { subtitle: "Fallen", side: "left" }, wear: [DEAD_CHIP] }));
		expect(readGraph(page).nodes.elena).toMatchObject({ subtitle: "Fallen", side: "left", chips: { dead: true } });
		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena).toMatchObject({ subtitle: "", side: "below", chips: {} });
		expect(app._history.canUndo).toBe(false);
	});

	it("makes a new chip, or hands back the one already called that", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const made = app._edits.person.onNewChip({ name: "Noble", icon: "fa-crown", ink: "ochre" });
		await app._savePerson("elena", saved({ wear: [made] }));
		expect(readGraph(page).chips[made.id]).toEqual({ name: "Noble", icon: "fa-crown", ink: "ochre" });
		expect(app._edits.person.onNewChip({ name: "noble", icon: "", ink: "rose" })).toEqual(made);
	});

	it("changes a chip on this board, with the person, as one step", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP] }));
		await app._savePerson("elena", saved({ defs: { dead: { name: "Fallen", icon: "fa-ghost", ink: "#123456" } } }));
		expect(readGraph(page).chips.dead).toEqual({ name: "Fallen", icon: "fa-ghost", ink: "#123456" });
		await app._stepHistory("back");
		expect(readGraph(page).chips.dead).toEqual({ name: "Dead", icon: "fa-skull", ink: "crimson" });
	});

	it("defines a chip put on and changed in the same Save as changed", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP], defs: { dead: { name: "Fallen", icon: "fa-ghost", ink: "rose" } } }));
		expect(readGraph(page).chips.dead).toEqual({ name: "Fallen", icon: "fa-ghost", ink: "rose" });
	});

	// SHOWN BEFORE IT IS SAVED: the board is painted with the bar's change over the stored map, and the
	// bar is told about the person as stored, so it still knows what it has changed.
	it("paints the person bar's change without writing it, and paints the board as stored once it goes", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._person.draft = { id: "elena", change: saved({ fields: { subtitle: "Fallen", italic: false }, wear: [DEAD_CHIP] }) };
		const plan = app._plan();
		expect(plan.graph.nodes.elena).toMatchObject({ subtitle: "Fallen", italic: false, chips: { dead: true } });
		expect(plan.graph.chips.dead).toEqual({ name: "Dead", icon: "fa-skull", ink: "crimson" });
		expect(readGraph(page).nodes.elena.subtitle).toBe("");
		app._boardContext(plan);
		const held = app._personAt("elena");
		expect(held.node.subtitle).toBe("");
		expect(held.chips.map(chip => chip.id)).toEqual(["dead"]);
		expect(held.boardChips).toEqual([]);

		app._previewPerson("elena", null);
		expect(app._person.draft).toBeNull();
		expect(app._plan().graph.nodes.elena.subtitle).toBe("");
	});

	// A NEW LABEL STARTS IN THE ITALICS THE LAST ONE SAVED ON THIS MAP HAD, kept on the map's pen.
	it("remembers the italics a label was saved in, for the next new label on this map", async () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(labelItalicFor(entry)).toBe(true);
		await app._savePerson("elena", saved({ fields: { subtitle: "Smith" } }));
		expect(entry.updates).toEqual([]);
		await app._savePerson("elena", saved({ fields: { italic: false } }));
		expect(entry.updates).toEqual([{ "flags.stonetop-pwd.relationshipMapPen.italic": false }]);
	});

	// ⚠ ON THE BOARD ITSELF, not just in the graph: the pills are drawn from the read's chip layout.
	it("draws a chip taken off in the bar off the board, and back on once the change is let go", async () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP] }));
		// Stonetop's rows are the painted chips themselves, which the template draws.
		const pills = () => JSON.stringify(app._boardContext(app._plan()).nodes.find(node => node.id === "elena").chipRows);
		expect(pills()).toContain("Dead");
		app._previewPerson("elena", saved({ off: ["dead"] }));
		expect(pills()).not.toContain("Dead");
		app._previewPerson("elena", null);
		expect(pills()).toContain("Dead");
	});

	it("holds a saved change on the board until it has landed", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const saving = app._savePerson("elena", saved({ fields: { subtitle: "Fallen" } }));
		expect(app._plan().graph.nodes.elena.subtitle).toBe("Fallen");
		await saving;
		expect(app._person.landing).toBeNull();
		expect(readGraph(page).nodes.elena.subtitle).toBe("Fallen");
	});

	it("asks before deleting a chip, and an undo brings it back onto everybody", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._savePerson("elena", saved({ wear: [DEAD_CHIP] }));
		await app._savePerson("stefan", saved({ wear: [DEAD_CHIP] }));
		app._confirm = vi.fn(async () => false);
		expect(await app._edits.person.onDropChip("dead")).toBe(false);
		expect(readGraph(page).chips.dead).toBeTruthy();

		app._confirm = vi.fn(async () => true);
		expect(await app._edits.person.onDropChip("dead")).toBe(true);
		// On no other board, so not the destructive skin: this board's part is all there is, and undoable.
		expect(app._confirm.mock.calls[0][0].danger).toBe(false);
		// ASKING WRITES NOTHING: the bar shows it gone, and its Save deletes it.
		expect(readGraph(page).chips.dead).toBeTruthy();
		app._person.draft = { id: "elena", change: saved({ drop: ["dead"] }) };
		const shown = app._plan().graph;
		expect(shown.chips.dead).toBeUndefined();
		expect(shown.nodes.stefan.chips).toEqual({});
		app._person.draft = null;

		await app._savePerson("elena", saved({ drop: ["dead"] }));
		expect(readGraph(page).chips.dead).toBeUndefined();
		expect(readGraph(page).nodes.elena.chips).toEqual({});
		expect(readGraph(page).nodes.stefan.chips).toEqual({});

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.chips).toEqual({ dead: true });
		expect(readGraph(page).nodes.stefan.chips).toEqual({ dead: true });
	});

	// ⚠ ONE BOARD OPEN IN TWO VIEWS (the steading sheet's tab and the map window) is ONE history, and an
	// Undo pressed in each at once applied the same step twice when the guard was each window's own.
	it("takes one step at a time across two views of the same board", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const { app: other } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 40, y: 30 });
		await app._moveNode("elena", { x: 60, y: 30 });
		const [one, two] = await Promise.all([app._stepHistory("back"), other._stepHistory("back")]);
		expect([one, two].filter(Boolean)).toHaveLength(1);
		expect(readGraph(page).nodes.elena.x).toBe(40);
	});

	// A drop whose write has not come back yet is where the person is: a repaint in that breath drew the
	// document as it was, and the face flashed back to where the drag began.
	it("draws a person whose move is still landing where the move sends them", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._landingNudge.set("elena", { x: 70, y: 65 });
		expect(app._plan().graph.nodes.elena).toMatchObject({ x: 70, y: 65 });
		expect(readGraph(page).nodes.elena.x).toBe(20);
		app._landingNudge.clear();
		await app._moveNode("elena", { x: 45, y: 30 });
		expect(app._landingNudge.size).toBe(0);
	});

	// A drag passes no key, because a drag is a gesture already.
	it("never folds two deliberate drags together", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 40, y: 30 });
		await app._moveNode("elena", { x: 60, y: 30 });

		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena.x).toBe(40);
	});

	// ⚠ A CAPTION STILL IN THE BAR IS A CHANGE THAT HAS NOT LANDED YET, and the undo has to wait
	// for it. Merely STARTED, the caption records itself a microtask later -- emptying the forward
	// stack under a redo already in flight, and taking back the change before the one the reader is
	// actually looking at.
	it("saves a caption the reader was still typing before it takes anything back", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		app._tieBar = {
			flush: () => app._write(edgePatch("link1", { label: "friends" }),
				{ label: "changing a line" }),
		};

		await app._stepHistory("back");
		// The caption landed first, so it is the caption -- the reader's LAST change -- that came
		// back off, and the portrait stayed where they had just put it.
		expect(readGraph(page).edges.link1.label).toBe("exes");
		expect(readGraph(page).nodes.elena.x).toBe(80);
	});

	it("refuses a reader who may only look", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		entry.isOwner = false;
		const { app } = windowFor(null, { entry, pageId: "p1" });
		expect(await app._stepHistory("back")).toBe(false);
		expect(page.updates).toEqual([]);
	});
});

describe("Ctrl+Z on the relationship map", () => {
	beforeEach(() => forgetAllHistory());
	afterEach(() => forgetAllHistory());

	// ⚠ WHERE THE KEYSTROKE REALLY LANDS, and the whole reason this handler sits on the document.
	// Nothing in this window takes the focus from a press on the board -- every one of them is
	// preventDefaulted, by the pan surface or by the drag layer -- so a reader who has just moved
	// somebody and reached for Ctrl+Z presses it with the focus still on the page body.
	const BODY = { closest: () => null };

	/** A keystroke, with only the surface the handler touches. */
	const stroke = (over = {}) => ({
		ctrlKey: true, shiftKey: false, altKey: false, metaKey: false, key: "z", repeat: false,
		target: BODY,
		prevented: false, stopped: false,
		preventDefault() { this.prevented = true; },
		stopPropagation() { this.stopped = true; },
		...over,
	});

	function ready() {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const made = windowFor(null, { entry, pageId: "p1" });
		made.app._stepHistory = vi.fn();
		made.app._root.ownerDocument.body = BODY;
		// The reader's last press landed in this window, which is what stands in for the focus it
		// cannot take.
		made.app._pointerWithin = true;
		return { ...made, page };
	}

	it("takes a change back, and puts one forward on Shift", () => {
		const { app } = ready();
		app._onHistoryKey(stroke());
		expect(app._stepHistory).toHaveBeenCalledWith("back");
		app._onHistoryKey(stroke({ shiftKey: true }));
		expect(app._stepHistory).toHaveBeenLastCalledWith("forward");
		// Ctrl+Y as well, which is what a reader coming from a Windows drawing program presses.
		app._onHistoryKey(stroke({ key: "y" }));
		expect(app._stepHistory).toHaveBeenLastCalledWith("forward");
	});

	// ⚠ THE ONE THIS HANDLER EXISTS TO GET RIGHT. The tie bar carries a caption box inside this
	// window, and Ctrl+Z in a text field is the browser undoing what the reader is TYPING. Taken
	// here, somebody fixing a typo would silently take back a change to the shared board instead --
	// and would have no way of telling that was what happened.
	it("never takes the keystroke out from under a text field", () => {
		const { app, root } = ready();
		const field = { closest: sel => (sel.includes("input") ? {} : null) };
		// IN this window, which is where the tie bar's caption box is.
		root.children["__caption"] = field;
		const ev = stroke({ target: field });
		app._onHistoryKey(ev);
		expect(app._stepHistory).not.toHaveBeenCalled();
		expect(ev.prevented).toBe(false);
	});

	// ⚠ THE FAULT THIS HANDLER MOVED TO THE DOCUMENT TO FIX (user, 2026-09-07: "ctrl-z didn't seem
	// to always work"). Bound to the window, it ran only when the focus was inside the window --
	// which a press on the board never puts it, because every such press is preventDefaulted. The
	// buttons on the bar always worked, because a button takes focus.
	it("takes a stroke that landed on the page body, nothing here having the focus", () => {
		const { app } = ready();
		app._onHistoryKey(stroke());
		expect(app._stepHistory).toHaveBeenCalledWith("back");
	});

	// The price of a document-wide listener: it sees every Ctrl+Z on the page, including the ones
	// pressed in somebody else's window, and may claim only its own.
	it("leaves alone a stroke pressed after a press in another window", () => {
		const { app } = ready();
		app._pointerWithin = false;
		const ev = stroke();
		app._onHistoryKey(ev);
		expect(app._stepHistory).not.toHaveBeenCalled();
		expect(ev.prevented).toBe(false);
	});

	// A step peeks its entry, awaits a write and only then commits it, so a repeat firing every few
	// dozen milliseconds would take one change back several times over.
	it("does not take a held key for a second press", () => {
		const { app } = ready();
		app._onHistoryKey(stroke({ repeat: true }));
		expect(app._stepHistory).not.toHaveBeenCalled();
	});

	it("leaves an ordinary keystroke alone", () => {
		const { app } = ready();
		app._onHistoryKey(stroke({ ctrlKey: false }));
		app._onHistoryKey(stroke({ key: "a" }));
		app._onHistoryKey(stroke({ altKey: true }));
		expect(app._stepHistory).not.toHaveBeenCalled();
	});

	// Unhandled, it reaches core's own keybindings, which is core's undo of the last canvas
	// operation -- a scene edit the reader never asked to take back.
	it("stops the keystroke it has taken from going any further", () => {
		const { app } = ready();
		const ev = stroke();
		app._onHistoryKey(ev);
		expect(ev.prevented).toBe(true);
		expect(ev.stopped).toBe(true);
	});

	it("leaves it alone for a reader who may only look", () => {
		const { entry } = ONE_LIVING_BOARD();
		entry.isOwner = false;
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._stepHistory = vi.fn();
		app._root.ownerDocument.body = BODY;
		app._pointerWithin = true;
		app._onHistoryKey(stroke());
		expect(app._stepHistory).not.toHaveBeenCalled();
	});

	// ── Where the listener lives ────────────────────────────────────────────────────────────
	//
	// The half of the fix the handler above cannot show: WHERE it is bound, and that a closed
	// window stops listening.

	/** A document that remembers what was bound to it and in which phase. */
	function fakeDoc() {
		const bound = [];
		return {
			bound,
			addEventListener: (type, fn, capture) => bound.push({ type, fn, capture }),
			removeEventListener: (type, fn, capture) => {
				const at = bound.findIndex(b => b.type === type && b.fn === fn && b.capture === capture);
				if (at >= 0) bound.splice(at, 1);
			},
		};
	}

	// ⚠ CAPTURE, and on the DOCUMENT. Bubbling, it would be behind core's own KeyboardManager --
	// registered at init, where this is registered at render -- and core's Ctrl+Z is core's undo of
	// the last canvas operation.
	it("listens on the document, ahead of core's own keybindings", () => {
		const { app, root } = ready();
		const doc = fakeDoc();
		root.ownerDocument = doc;
		app._wireHistoryKeys(root);
		expect(doc.bound.map(b => [b.type, b.capture]))
			.toEqual([["pointerdown", true], ["keydown", true]]);
	});

	it("takes the keys off the document again when the window closes", () => {
		const { app, root } = ready();
		const doc = fakeDoc();
		root.ownerDocument = doc;
		app._wireHistoryKeys(root);
		app._teardown();
		expect(doc.bound).toEqual([]);
	});

	// A second render must not leave the first render's pair behind: a window rendered a dozen
	// times would otherwise step a dozen entries back on one keystroke.
	it("binds one pair however many times it is rendered", () => {
		const { app, root } = ready();
		const doc = fakeDoc();
		root.ownerDocument = doc;
		app._wireHistoryKeys(root);
		app._wireHistoryKeys(root);
		app._wireHistoryKeys(root);
		expect(doc.bound).toHaveLength(2);
	});

	// What stands in for the focus this window cannot take.
	it("follows the reader's last press from window to window", () => {
		const { app, root } = ready();
		const doc = fakeDoc();
		root.ownerDocument = doc;
		app._wireHistoryKeys(root);
		const press = doc.bound.find(b => b.type === "pointerdown").fn;
		const mine = el();
		root.children["__portrait"] = mine;
		press({ target: mine });
		expect(app._pointerWithin).toBe(true);
		press({ target: el() });
		expect(app._pointerWithin).toBe(false);
	});

	// ⚠ A step peeks its entry, awaits a write to the document, and only then commits it. Two
	// overlapping would peek the SAME entry, apply it twice and commit twice -- taking one change
	// back and throwing the next away unread.
	it("takes one step at a time, however fast the presses come", async () => {
		const { app } = ready();
		delete app._stepHistory;
		let release;
		// The first step held in its flush, which is the first thing a step does (`stepBoard`).
		app._flushHeld = vi.fn(() => new Promise(done => { release = done; }));
		const first = app._stepHistory("back");
		expect(await app._stepHistory("back")).toBe(false);
		expect(app._flushHeld).toHaveBeenCalledTimes(1);
		release();
		await first;
		// And the next press, once the first has landed, is a step like any other.
		app._flushHeld = vi.fn(async () => {});
		await app._stepHistory("back");
		expect(app._flushHeld).toHaveBeenCalledTimes(1);
	});
});

// ── Which boards the players may look at ────────────────────────────────────────────────────────
//
// Every board starts hidden from the players and is shown one at a time with the eye beside the
// pen. Two halves under test here: what the GM's window says and does, and what a player's window
// is left with when a board is not theirs.
describe("hiding a board from the players", () => {
	/** A GM at the keyboard. `canHideMapPages` asks nothing else. */
	const asGM = () => { globalThis.game.user = { id: "gm1", isGM: true }; };
	/** A player who owns the map, which every player at this table does. */
	const asPlayer = () => { globalThis.game.user = { id: "u1", isGM: false }; };

	const MIXED = () => pagedEntry([
		{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE },
		{ id: "p2", name: "Marshedge", graph: EMPTY_BOARD, hidden: true },
	]);

	// THE GM SEES THE LOT AND THE PLAYERS SEE WHAT THEY HAVE BEEN SHOWN, which is the whole feature
	// and the thing every other answer in the window is derived from.
	it("keeps a hidden board out of a player's strip and leaves the GM's whole", () => {
		asPlayer();
		expect(windowFor(null, { entry: MIXED() }).app.mapPages.map(p => p.id)).toEqual(["p1"]);
		asGM();
		expect(windowFor(null, { entry: MIXED() }).app.mapPages.map(p => p.id)).toEqual(["p1", "p2"]);
	});

	// A player pointed at a board that has since been hidden falls through to one they may see,
	// exactly as they would if it had been deleted. Never to the hidden one.
	it("moves a player off a board that is not theirs", () => {
		asPlayer();
		const { app } = windowFor(null, { entry: MIXED(), pageId: "p2" });
		expect(app.mapPage.id).toBe("p1");
		expect(app.boardDoc.id).toBe("p1");
	});

	// ⚠ THE STATE WORTH GETTING RIGHT. A player owns the map entry, so without this they would have
	// every tool enabled over `boardDoc`, which with no page to resolve to is the ENTRY, and every
	// person they added would go into a flag that is drawn nowhere.
	it("gives a player with no board of their own nothing to write to", () => {
		asPlayer();
		const { app } = windowFor(null, {
			entry: pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]),
		});
		expect(app._boardState.kind).toBe("unshared");
		expect(app.canEdit).toBe(false);
	});

	// AND SAYS SO IN ITS OWN WORDS. "Nobody is on this map yet" would read as a map that is theirs
	// to fill in, which is the opposite of what has happened.
	it("tells that player what they are looking at instead", () => {
		asPlayer();
		const { app } = windowFor(null, {
			entry: pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]),
		});
		const said = app._chrome(app._plan());
		expect(said.empty).toBe(true);
		expect(said.emptyLead).toBe("stonetop.relmap.unsharedLead");
		expect(said.emptyHint).toBe("stonetop.relmap.unsharedHint");
		expect(said.emptyAction).toBeNull();
	});

	// A map still on version 1 has no pages at all and keeps its board on the entry, which is a
	// perfectly editable board and must not be mistaken for a map with nothing shared on it.
	it("does not mistake a map that has no pages yet for one that is all hidden", () => {
		asPlayer();
		const { app } = windowFor();
		expect(app._boardState.kind).not.toBe("unshared");
		expect(app.canEdit).toBe(true);
	});

	// THE GLYPH IS THE STATE AND THE HINT IS THE OUTCOME, which is the only pairing that reads
	// correctly on a control that is both.
	it("shows an open eye on a shown board and a struck one on a hidden board", () => {
		asGM();
		const entry = MIXED();
		const shown = windowFor(null, { entry, pageId: "p1" }).app._seenTool();
		expect(shown.pageHidden).toBe(false);
		expect(shown.pageHideIcon).toBe("fa-eye");
		expect(shown.pageHideHint).toBe("stonetop.relmap.pages.hideHint");
		const dark = windowFor(null, { entry, pageId: "p2" }).app._seenTool();
		expect(dark.pageHidden).toBe(true);
		expect(dark.pageHideIcon).toBe("fa-eye-slash");
		expect(dark.pageHideHint).toBe("stonetop.relmap.pages.showHint");
	});

	// Only a GM: core's own sanitizer refuses an ownership change from anybody else, so the button
	// offered to a player would be a button that throws on the server.
	it("offers the eye to a GM and to nobody else", () => {
		asGM();
		expect(windowFor(null, { entry: MIXED(), pageId: "p1" }).app._seenTool().pageHideOn).toBe(true);
		asPlayer();
		expect(windowFor(null, { entry: MIXED(), pageId: "p1" }).app._seenTool().pageHideOn).toBe(false);
	});

	it("hides the board that is up, and says so", async () => {
		asGM();
		const { app, entry, live } = windowFor(null, { entry: MIXED(), pageId: "p1" });
		await app._hidePage();
		expect(entry.pages.contents[0].updates).toEqual([{ ownership: { default: 0 } }]);
		expect(live.textContent).toBe("stonetop.relmap.pages.hidden");
	});

	// The same button the other way, which is the half a GM presses when the table is ready for it.
	// INHERIT and not OBSERVER: the map is owned by everybody, so a board that inherits is one the
	// players may move people on, which is most of the point of showing it to them.
	it("shows it again, and hands the right to edit it back with it", async () => {
		asGM();
		const { app, entry, live } = windowFor(null, { entry: MIXED(), pageId: "p2" });
		await app._hidePage();
		expect(entry.pages.contents[1].updates).toEqual([{ ownership: { default: -1 } }]);
		expect(live.textContent).toBe("stonetop.relmap.pages.shown");
	});

	it("writes nothing at all for a reader who may not hide one", async () => {
		asPlayer();
		const { app, entry } = windowFor(null, { entry: MIXED(), pageId: "p1" });
		await app._hidePage();
		expect(entry.pages.contents[0].updates).toEqual([]);
	});

	// ⚠ A TAB SAYS THE BOARD'S NAME AND NOTHING ELSE. It briefly carried an eye in front of the names
	// of the boards the players could see, and that was one mark too many on the one row whose whole
	// job is to say which board is UP. Where a board stands is the eye in the tools beside the
	// strip, which is one place and not eight.
	it("puts no mark of its own on any tab", () => {
		asGM();
		const tabs = windowFor(null, { entry: MIXED(), pageId: "p1" }).app._pageTabs();
		expect(tabs).not.toContain("<i");
		expect(tabs).not.toContain("is-shared");
		expect(tabs).toContain(">Stonetop<");
		expect(tabs).toContain(">Marshedge<");
	});

	// ⚠ WHICH IS EXACTLY WHY THE EYE IS WRITTEN AHEAD OF `_paintPages`'s GUARD. That guard compares
	// the strip's markup, and with no mark on any tab, hiding the board this reader is standing on
	// changes NOTHING in that string: under the guard the glyph would go on saying "the table can
	// see this" over a board the GM had just taken back. The board is hidden here without touching
	// its name or the set of pages, so the strip is byte-for-byte what it was.
	it("writes the eye again when a board is hidden under an open window", () => {
		asGM();
		const entry = MIXED();
		const { app, seenTool } = windowFor(null, { entry, pageId: "p1" });
		app._paintPages();
		expect(seenTool.hidden).toBe(false);
		expect(seenTool.children["i"].className).toBe("fas fa-eye");
		expect(seenTool.dataset.tooltip).toBe("stonetop.relmap.pages.hideHint");
		expect(seenTool.attrs["aria-label"]).toBe("stonetop.relmap.pages.hideHint");

		const strip = app._pagesSaid;
		entry.pages.contents[0].ownership = { default: 0 };
		app._paintPages();
		expect(app._pageTabs()).toBe(strip);
		expect(seenTool.children["i"].className).toBe("fas fa-eye-slash");
		expect(seenTool.dataset.tooltip).toBe("stonetop.relmap.pages.showHint");
		expect(seenTool.classList.contains("is-hidden-board")).toBe(true);
	});

	// The button is in the markup on every map and hidden when it does not apply, for the reason the
	// trash beside it is: behind a condition it would exist only on the maps that already had a
	// board when the window last rendered.
	it("takes the eye away from a reader who may not use it", () => {
		asPlayer();
		const { app, seenTool } = windowFor(null, { entry: MIXED(), pageId: "p1" });
		app._paintPages();
		expect(seenTool.hidden).toBe(true);
	});

	// ⚠ A REVEAL IS AS MUCH A RENDER AS A HIDE, and asking "was this a hide of the board they are
	// standing on" was the wrong question. `_paintPages` can only rewrite a strip that is already
	// there, and the two readers with no strip are exactly the ones a reveal is for: a player on a
	// map whose every board is still the GM's own has neither strip nor board, and a player with a
	// single visible board has no strip either (`showPages` is `canEdit || pages.length > 1`). So
	// the GM presses the eye and the first goes on saying "there is nothing here for you to see
	// yet" while the second never sees the new tab — until they close the window and open it again.
	//
	// The question is therefore asked in the two terms the render is built from: has the BOARD
	// under this reader changed, or has the strip's being there at all?
	describe("and showing one again", () => {
		/** A render that emitted no strip, which is what `showPages: false` produces. */
		const withNoStrip = made => { delete made.root.children[".stonetop-relmap-pages-strip"]; return made; };

		const SHOW = { ownership: { default: -1 } };

		it("renders again for a player who had no board at all until now", () => {
			asPlayer();
			const on = hooksOf();
			const entry = pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]);
			const { app } = withNoStrip(windowFor(null, { entry }));
			app._wireSync();
			expect(app._boardState.kind).toBe("unshared");

			entry.pages.contents[0].ownership = { default: -1 };
			on.get("updateJournalEntryPage")(entry.pages.contents[0], SHOW);
			expect(app.render).toHaveBeenCalled();
			expect(app._boardState.kind).not.toBe("unshared");
		});

		// The second reader with no strip: one board, so there was nothing to choose between. A
		// second one arriving is the moment the strip has to exist, and no repaint can make it.
		it("renders again when a second board turns the strip on", () => {
			asPlayer();
			const on = hooksOf();
			const entry = MIXED();
			const { app } = withNoStrip(windowFor(null, { entry, pageId: "p1" }));
			app._wireSync();
			expect(app.mapPages.map(page => page.id)).toEqual(["p1"]);

			entry.pages.contents[1].ownership = { default: -1 };
			on.get("updateJournalEntryPage")(entry.pages.contents[1], SHOW);
			expect(app.render).toHaveBeenCalled();
			// AND THEY STAY WHERE THEY WERE. The board under them did not change, so the render is
			// about the strip appearing over it and nothing else.
			expect(app._pageId).toBe("p1");
		});

		// The GM's own window, where the eye was pressed. Their strip has every board on it either
		// way and the board under them is untouched, so this is the repaint case — which is what
		// makes the eye's own glyph the thing that has to change. See `_paintSeen`.
		it("only writes the eye again on the window that pressed it", () => {
			asGM();
			const on = hooksOf();
			const entry = MIXED();
			const { app, seenTool } = windowFor(null, { entry, pageId: "p1" });
			app._wireSync();

			entry.pages.contents[1].ownership = { default: -1 };
			on.get("updateJournalEntryPage")(entry.pages.contents[1], SHOW);
			expect(app.render).not.toHaveBeenCalled();
			expect(seenTool.children["i"].className).toBe("fas fa-eye");
		});

		// The half that already worked, kept here beside its mirror image so that a change which
		// quietly broke one of them fails as a DIFFERENCE rather than as one test nobody re-read.
		it("still moves a player off a board taken back from them, and re-renders", () => {
			asPlayer();
			const on = hooksOf();
			const entry = pagedEntry([
				{ id: "p1", name: "Stonetop", graph: TWO_PEOPLE },
				{ id: "p2", name: "Marshedge", graph: EMPTY_BOARD },
			]);
			const { app } = windowFor(null, { entry, pageId: "p1" });
			app._wireSync();
			app._lit = "e1";

			entry.pages.contents[0].ownership = { default: 0 };
			on.get("updateJournalEntryPage")(entry.pages.contents[0], { ownership: { default: 0 } });
			expect(app.render).toHaveBeenCalled();
			expect(app._pageId).toBeNull();
			expect(app._lit).toBeNull();
			expect(app.mapPage.id).toBe("p2");
		});

		// A strip appearing over the SAME board is not a reason to put out the line this reader was
		// holding: they have not been moved anywhere, and the bar is about their own board.
		it("keeps the line a reader is holding when only the strip has changed", () => {
			asPlayer();
			const on = hooksOf();
			const entry = MIXED();
			const { app } = withNoStrip(windowFor(null, { entry, pageId: "p1" }));
			app._wireSync();
			app._lit = "e1";

			entry.pages.contents[1].ownership = { default: -1 };
			on.get("updateJournalEntryPage")(entry.pages.contents[1], SHOW);
			expect(app.render).toHaveBeenCalled();
			expect(app._lit).toBe("e1");
		});

		// `rendered` is false for a CLOSED window as well as a mid-render one, and a render from
		// here would reopen a board the reader had shut a moment before the GM pressed the eye.
		it("renders nothing from a window that is not on screen", () => {
			asPlayer();
			const on = hooksOf();
			const entry = pagedEntry([{ id: "p1", name: "Stonetop", hidden: true }]);
			const { app } = withNoStrip(windowFor(null, { entry }));
			app.rendered = false;
			app._wireSync();

			entry.pages.contents[0].ownership = { default: -1 };
			on.get("updateJournalEntryPage")(entry.pages.contents[0], SHOW);
			expect(app.render).not.toHaveBeenCalled();
		});
	});
});

// ── A board the players can see is a board they can work on ─────────────────────────────────────
//
// ⚠ THE HALF OF THE FEATURE THAT IS EASY TO GET WRONG, and the reason "shown" is spelt `INHERIT`
// rather than `OBSERVER`. Hiding a board must not be a way of quietly making the whole map
// read-only: the moment the GM shows a board, everybody at the table can put people on it, move
// them and draw between them, exactly as the GM can. What makes that true is that a shown board
// takes the MAP's ownership, and a map is owned by everybody (`createRelationshipMap`).
describe("what a player may do on a board that has been shown to them", () => {
	const asGM = () => { globalThis.game.user = { id: "gm1", isGM: true }; };
	const asPlayer = () => { globalThis.game.user = { id: "u1", isGM: false }; };

	const SOMEBODY = { uuid: "Actor.jaspar", name: "Jaspar", img: "jaspar.webp" };

	// THE SERVER'S OWN ANSWER, which is the one that actually decides: a page write is checked
	// against the PAGE. A shown board defers to the map, and the map is everybody's.
	it("makes the player an owner of the board itself, and not merely of the map", () => {
		asPlayer();
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		expect(page.testUserPermission(game.user, "OWNER")).toBe(true);
		expect(page.isOwner).toBe(true);
		expect(entry.isOwner).toBe(true);
	});

	it("lets them put somebody on it, and the person lands on that board", async () => {
		asPlayer();
		const { pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry: page.parent, pageId: "p1" });
		expect(app.canEdit).toBe(true);
		await app._addNodeFor(SOMEBODY, { left: 40, top: 60 });
		const added = Object.values(readGraph(page).nodes).find(node => node.uuid === "Actor.jaspar");
		expect(added).toBeTruthy();
		expect([added.x, added.y]).toEqual([40, 60]);
	});

	// The same board, the same write, from the other side of the table. Named so a change that
	// quietly made the board GM-only would fail as a DIFFERENCE between the two rather than as two
	// separate tests that might both be adjusted together.
	it("lets the GM do exactly the same thing, and no more", async () => {
		const seatedBy = async () => {
			const { pages: [page] } = ONE_LIVING_BOARD();
			const { app } = windowFor(null, { entry: page.parent, pageId: "p1" });
			const could = app.canEdit;
			await app._addNodeFor(SOMEBODY, { left: 40, top: 60 });
			return { could, nodes: Object.keys(readGraph(page).nodes).length };
		};
		asPlayer();
		const player = await seatedBy();
		asGM();
		expect(await seatedBy()).toEqual(player);
	});

	// And moving people about, which is the other half of "working on a board".
	it("lets them move somebody already on it", async () => {
		asPlayer();
		const { pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry: page.parent, pageId: "p1" });
		await app._moveNode("elena", { x: 80, y: 90 });
		expect(readGraph(page).nodes.elena.x).toBe(80);
	});

	// ⚠ ASKED OF THE BOARD AND NOT OF THE MAP. The two agree on every board this window makes, and
	// part company the moment a GM reaches past it for core's own ownership dialog on a page. There
	// the honest answer is a board that reads read-only, because the server will refuse the write
	// whatever this window lets somebody click.
	it("reads a board somebody has hand-set to look-only as read-only", () => {
		asPlayer();
		const { pages: [page] } = ONE_LIVING_BOARD();
		page.ownership = { default: 2 };
		const { app } = windowFor(null, { entry: page.parent, pageId: "p1" });
		expect(app.mapPage.id).toBe("p1");
		expect(app.canEdit).toBe(false);
		// The map is still theirs, which is exactly the difference this is here to hold on to.
		expect(app.entry.isOwner).toBe(true);
	});

	// A map still on version 1 keeps its whole board on the ENTRY and has no page to ask, and it is
	// editable by everybody who owns the map. It must not be swept up by the rule above.
	it("still lets a player edit a map that has no pages yet", () => {
		asPlayer();
		expect(windowFor().app.canEdit).toBe(true);
	});
});

describe("a window shut while it was still drawing", () => {
	// The two things AppV1 does that meet here: `close` returns at once for a window that is not
	// RENDERED, and `_render` awaits. So a close landing in the gap this window opens for
	// `_ensurePage` neither stops the render nor unwires the window -- and the FIRST render is the
	// one that registers this window's five world hooks. Left standing they are hooks on a window
	// nobody holds a reference to, and every journal write at the table for the rest of the session
	// repaints a board that is not on screen.
	it("unwires the hooks its own render registered after it was shut", async () => {
		const { app } = windowFor();
		const off = [];
		const hooks = global.Hooks;
		global.Hooks = { on: () => {}, once: () => {}, off: name => off.push(name) };
		// ⚠ THE PARENT CLASS'S OWN, not the Application stand-in's: two tests above replace
		// StonetopDialog's `close` outright and never put it back, so a spy any further up the
		// chain is never reached and this would assert nothing.
		const base = Object.getPrototypeOf(RelationshipMapWindow.prototype);
		const shut = vi.spyOn(base, "close").mockResolvedValue(undefined);
		// What `activateListeners` does a moment later, which is the whole difficulty: the wiring
		// happens INSIDE the render the close could not stop.
		const drew = vi.spyOn(base, "_render").mockImplementation(async function () {
			this._hooks.push(["updateJournalEntry", () => {}]);
			this._state = Application.RENDER_STATES.RENDERED;
		});
		try {
			app._closed = false;
			app._closeOptions = null;
			// The two members StonetopDialog's own `_render` and `close` reach for, which the
			// constructor this harness skips would have stood up.
			app._frontOnOpen = { apply: () => {}, start: () => {}, stop: () => {} };
			app._cancelThrottledRender = () => {};
			// The reader closes the sheet while the board is still awaiting its page.
			app._ensurePage = async () => { await app.close(); };
			await app._render(true, {});
			expect(app._hooks).toEqual([]);
			expect(off).toEqual(["updateJournalEntry"]);
			// And the close that could do nothing the first time is seen through now that the
			// window is RENDERED, rather than leaving it on screen.
			expect(shut).toHaveBeenCalledTimes(2);
		} finally {
			global.Hooks = hooks;
			shut.mockRestore();
			drew.mockRestore();
		}
	});
});

// ⚠ THE WORDS ON A LINE, MOVED ALONG IT BY HAND. The board places every caption for itself
// (`spreadLabels`), which is the only workable answer for a board with eighty lines on it and the
// wrong one often enough that a reader has to be able to overrule it on one line. What this suite
// pins is the pair of promises that make the gesture worth having: the words follow the pointer
// while it is moving, and they are STILL THERE after the write comes back round — a repaint that
// re-spread a hand-placed caption would undo the gesture seconds after it was made, in front of
// whoever made it, with nothing on screen to say why.
describe("sliding a caption along its own line", () => {
	/** A style object with the two things these paths write: properties and custom properties. */
	function styleOf() {
		const style = { props: {} };
		style.setProperty = (name, value) => { style.props[name] = value; };
		style.getPropertyValue = name => style.props[name] ?? "";
		return style;
	}

	/** One line, caption or arrowhead, as it sits on a rendered board. */
	function part(dataset) {
		const node = { dataset, attrs: {}, style: styleOf() };
		node.setAttribute = (name, value) => { node.attrs[name] = value; };
		return node;
	}

	// Far enough apart to carry a sentence between them, so there is a line long enough to have
	// anywhere to slide TO.
	const TALKERS = {
		version: 1,
		nodes: {
			elena: { uuid: null, name: "Elena", img: "", x: 8, y: 50, note: "" },
			stefan: { uuid: null, name: "Stefan", img: "", x: 92, y: 50, note: "" },
		},
		edges: {
			link1: {
				a: "elena", b: "stefan", ink: "rose", dir: "none", note: "",
				label: "shut the great gate in his face",
			},
		},
	};

	/** A window whose one captioned link is already drawn, with its pieces on the board. */
	function boardWithCaption(graph = TALKERS) {
		const made = windowFor(graph);
		const line = part({ relmapLine: "link1" });
		const label = part({ relmapEdge: "link1" });
		const words = part({ relmapWords: "link1" });
		made.board.all = {
			"[data-relmap-line]": [line],
			"[data-relmap-edge]": [label],
			"[data-relmap-words]": [words],
			"[data-relmap-head]": [],
		};
		// What the render works out before the markup lands, which is what every method here reads.
		made.app._boardContext(made.app._plan());
		made.app._pendingSeat = new Map();
		made.app._commitSeat = vi.fn();
		return { ...made, line, label, words };
	}

	it("turns a point near the line into the place ON the line nearest it", () => {
		const { app } = boardWithCaption();
		const curve = app._drawn.shapes.get("link1").curve;
		const quarter = edgeLabelAnchor(curve, RELMAP_BOARD_ASPECT, 0.25);
		// A hand is never exactly on the stroke, which is the whole reason this is asked of the line
		// rather than taken from the pointer.
		expect(app._seatUnder("link1", { left: quarter.left, top: quarter.top + 4 }))
			.toBeCloseTo(0.25, 2);
	});

	it("has no answer for a line that is not on the board", () => {
		const { app } = boardWithCaption();
		expect(app._seatUnder("nobody", { left: 50, top: 50 })).toBeNull();
	});

	// The live half: the words move, the hole in the stroke moves with them, and nothing is written.
	it("moves the words and re-cuts the hole in the stroke, without writing anything", () => {
		const { app, words, line, entry } = boardWithCaption();
		const before = { ...words.attrs };
		app._slideCaption("link1", 0.8);
		expect(words.attrs.x).not.toBe(before.x);
		expect(line.attrs.d).toBeTruthy();
		expect(entry.updates).toEqual([]);
	});

	// ⚠ THE WORDS AND THEIR HOLE ARE ONE STRETCH OF ONE LINE. A caption seated from one number and
	// gapped from another is words sitting beside their own hole, which is exactly what a reader
	// sees as the board being broken.
	it("cuts the hole where the words went, and not where they were", () => {
		const { app, line } = boardWithCaption();
		app._slideCaption("link1", 0.8);
		const shape = app._drawn.shapes.get("link1");
		const cut = curveWithGap(shape.curve, {
			t: shape.anchor.t, span: shape.size.w, boardWidthPx: 1200, dir: "none",
		});
		expect(shape.d).toBe(cut);
		// And it is on the stroke itself, not merely in the geometry the next repaint would use.
		expect(line.attrs.d).toBe(cut);
	});

	// ⚠ WHAT IS PAINTED IS WHAT WILL BE STORED. The store rounds a seat and holds it off the ends of
	// the line, so a caption painted at the raw pointer's share would step a fraction the moment the
	// write came back round — small, visible, and impossible to explain.
	it("paints at the seat the store will keep, not at the raw pointer's share", () => {
		const { app } = boardWithCaption();
		expect(app._slideCaption("link1", 0.123456)).toBe(0.123);
		// And a slide right off the start of the line stops where the words still have paper, rather
		// than reading as a zero — which everywhere else in this feature means "unseated".
		expect(app._slideCaption("link1", 0)).toBe(RELMAP_SEAT_MIN);
	});

	it("writes the seat once, as one step of the undo", async () => {
		const { app, entry } = boardWithCaption();
		await app._seatCaptionAt("link1", 0.75);
		expect(entry.updates).toHaveLength(1);
		expect(JSON.stringify(entry.updates[0])).toContain("0.75");
		expect(JSON.stringify(entry.updates[0])).toContain("seat");
	});

	// ⚠ THE PROMISE THE WHOLE FEATURE IS. A repaint runs the spreader again over the whole board,
	// and it has to leave this one alone.
	it("draws the caption where it was seated on every repaint after", () => {
		const seated = {
			...TALKERS,
			edges: { link1: { ...TALKERS.edges.link1, seat: 0.8 } },
		};
		const { app } = boardWithCaption(seated);
		const shape = app._drawn.shapes.get("link1");
		expect(shape.anchor.t).toBeCloseTo(0.8, 6);
		expect(shape.anchor).toEqual(
			edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, 0.8, shape.size.w),
		);
	});

	// A line whose caption was rubbed out keeps its seat, so the bar opens over the spot the next
	// words will appear at rather than back at a middle nobody chose.
	it("floats the tie bar over the seat on a line with nothing written on it yet", () => {
		const bare = {
			...TALKERS,
			edges: { link1: { ...TALKERS.edges.link1, label: "", seat: 0.8 } },
		};
		const { app } = boardWithCaption(bare);
		const shape = app._drawn.shapes.get("link1");
		expect(shape.anchor).toBeNull();
		expect(shape.mid).toEqual(edgeLabelAnchor(shape.curve, RELMAP_BOARD_ASPECT, 0.8));
	});

	// ── The arrow keys, which are the same gesture without a drag ──────────

	// ⚠ WHICH WAY THE KEY POINTS IS ASKED OF THE LINE. These two people sit level with one another,
	// so their line runs across the board and the arrows that move its caption are Left and Right.
	it("slides the words the way the key points along the line", () => {
		const { app } = boardWithCaption();
		const from = app._drawn.shapes.get("link1").anchor.t;
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		expect(app._pendingSeat.get("link1")).toBeCloseTo(from + SEAT_STEP, 6);
		app._nudgeSeat("link1", { dx: -1, dy: 0, step: SEAT_STEP });
		expect(app._pendingSeat.get("link1")).toBeCloseTo(from, 6);
	});

	// And the pair that point ACROSS it do nothing, rather than the board inventing a direction: on
	// this line there is nowhere up or down for the words to go.
	it("does nothing for a key pointing square across the line", () => {
		const { app } = boardWithCaption();
		app._nudgeSeat("link1", { dx: 0, dy: -1, step: SEAT_STEP });
		expect(app._pendingSeat.size).toBe(0);
	});

	// The same split a pointer drag makes: the board follows the keys, the document hears about it
	// when they stop. A held arrow repeats about thirty times a second.
	it("moves the words on every key and writes none of them yet", () => {
		const { app, entry } = boardWithCaption();
		for (let i = 0; i < 3; i++) app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		expect(entry.updates).toEqual([]);
		expect(app._commitSeat).toHaveBeenCalledTimes(3);
	});

	// Each key steps on from where the words ARE, not from the spot the document still holds — or a
	// held arrow would jitter between two places instead of travelling.
	it("steps on from the unwritten seat rather than the stale one", () => {
		const { app } = boardWithCaption();
		const from = app._drawn.shapes.get("link1").anchor.t;
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		expect(app._pendingSeat.get("link1")).toBeCloseTo(from + 2 * SEAT_STEP, 6);
	});

	it("writes once, at the seat the last key left it", async () => {
		const { app, entry } = boardWithCaption();
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		const wrote = app._drawn.shapes.get("link1").anchor.t;
		app._writeSeats();
		await Promise.resolve();
		expect(entry.updates).toHaveLength(1);
		expect(JSON.stringify(entry.updates[0])).toContain(String(wrote));
	});

	// A repaint landing mid-burst would slide the caption back to wherever the last write left it,
	// silently undoing the keys already pressed.
	it("holds off a repaint while a slide is unwritten, and lets it in after", () => {
		const { app } = boardWithCaption();
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		expect(app._isBusy()).toBe(true);
		app._writeSeats();
		expect(app._isBusy()).toBe(false);
	});

	// ⚠ AND IT IS FLUSHED ON THE WAY OFF THE BOARD. `boardDoc` answers for whatever page the window
	// points at NOW, so a seat flushed a line later than the switch would be filed against a link
	// the board being arrived at does not have.
	it("writes what the keys did before the reader leaves the board", () => {
		const { app } = boardWithCaption();
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: SEAT_STEP });
		app._leaveBoard();
		expect(app._pendingSeat.size).toBe(0);
	});

	it("has nothing to slide on a line that is not on the board", () => {
		const { app } = boardWithCaption();
		expect(() => app._nudgeSeat("nobody", { dx: 1, dy: 0, step: SEAT_STEP })).not.toThrow();
		expect(app._slideCaption("nobody", 0.5)).toBeNull();
		expect(app._pendingSeat.size).toBe(0);
	});
});


// ── THE THREE DIALS ON THE FOOTER ─────────────────────────────────────────
//
// Three percentages beside the captions box: how heavily the arrowheads, the strokes and the
// writing are drawn FOR THIS READER. Nothing here touches the map, which is the whole shape of it
// (module/relmap/relmap-weights.js says why at length), so what this suite is holding is the other
// half: that the stylesheet and the arithmetic are told the same number, and that a press reaches
// the board rather than only the record.

const {
	RELMAP_WEIGHT_BASE, RELMAP_WEIGHT_MAX, RELMAP_WEIGHT_MIN, RELMAP_WEIGHT_SETTING,
	RELMAP_WEIGHT_STEP,
} = await import("../../module/relmap/relmap-weights.js");

describe("how heavily this reader wants the board drawn", () => {
	let stored;

	/** A window whose dials are actually in its markup, with a browser to remember things in. */
	function dialled(graph = TWO_PEOPLE) {
		const made = windowFor(graph);
		stored = {};
		globalThis.game.i18n = TABLE;
		globalThis.game.settings = {
			get: (ns, key) => stored[key],
			set: (ns, key, value) => { stored[key] = value; return Promise.resolve(value); },
		};
		// The nine buttons, registered by the same selectors `_paintWeights` looks them up with.
		// Without them every write below would be a silent no-op and every assertion about the
		// readouts would pass against a window that never touched one.
		made.rows = {};
		for (const key of ["line", "head", "word", "name"]) {
			const row = { now: el({ attrs: {} }), up: el(), down: el() };
			row.now.setAttribute = (k, v) => { row.now.attrs[k] = v; };
			made.root.children[`[data-relmap-weight="${key}"][data-relmap-step="0"]`] = row.now;
			made.root.children[`[data-relmap-weight="${key}"][data-relmap-step="1"]`] = row.up;
			made.root.children[`[data-relmap-weight="${key}"][data-relmap-step="-1"]`] = row.down;
			made.rows[key] = row;
		}
		// What `_paintWeights` writes the three custom properties onto.
		made.root.style = {
			props: {},
			setProperty(name, value) { this.props[name] = value; },
			getPropertyValue(name) { return this.props[name] ?? ""; },
			removeProperty(name) { delete this.props[name]; },
		};
		return made;
	}

	/** One press of one button on one dial. */
	const press = (app, key, step) =>
		app._stepWeight(el({ dataset: { relmapWeight: key, relmapStep: String(step) } }));

	/** What one weight now reads, BY NAME. Every test below is about the arithmetic rather than
	 * about the layout, and indexing the three by position quietly made each of them a second
	 * assertion about the order they are offered in -- so re-ordering the dials for the way a
	 * reader meets them failed three tests that had no opinion on it. The one test that IS about
	 * that order says so out loud, once, above. */
	const pctOf = (app, key) => weightDials().find(r => r.key === key).pct;

	it("opens at the sheet's own answer, with nothing to go back to", () => {
		dialled();
		const rows = weightDials();
		// A stroke, the head on its end, then the words along it. See `RELMAP_WEIGHTS`.
		expect(rows.map(r => r.key)).toEqual(["name", "word", "line", "head"]);
		// Two runs on the footer, the rule and the captions box between them: the names, then the line.
		const runs = weightRuns();
		expect(runs.weightsBefore.map(r => r.key)).toEqual(["name"]);
		expect(runs.weightsAfter.map(r => r.key)).toEqual(["word", "line", "head"]);
		expect(rows.every(r => r.pct === RELMAP_WEIGHT_BASE)).toBe(true);
		expect(rows.every(r => r.atBase)).toBe(true);
	});

	// ⚠ THE STYLESHEET AND THE ARITHMETIC HAVE TO BE TOLD THE SAME NUMBER, which is the one join in
	// this feature nothing else would notice breaking: the sheet paints the head at 22px times this
	// and the geometry stands it off the rim by the tip's share of the same size, so a scale that
	// reached one and not the other would put every arrowhead off the end of its line.
	it("hands the stylesheet the same three numbers as a multiplier", () => {
		const { app } = dialled();
		expect(app._weightStyle()).toBe(
			"--relmap-head-px:22px;--relmap-name-scale:1;--relmap-word-scale:1;--relmap-line-scale:1;--relmap-head-scale:1",
		);
		expect(app._weightStyle({ head: 150, line: 50, word: 200, name: 130 })).toBe(
			"--relmap-head-px:22px;--relmap-name-scale:1.3;--relmap-word-scale:2;--relmap-line-scale:0.5;--relmap-head-scale:1.5",
		);
	});

	// The arrowhead's BASE size rides along with the scales, and that is what stops the sheet and
	// the geometry drifting: the stylesheet sizes a head off this property and `edgeShapes` stands
	// it off its rim from the same constant. When the two were spelled separately -- `22` in JS and
	// `22px` in the stylesheet -- changing one alone put every head short of or past its line.
	it("prints the arrowhead's base size so the sheet and the geometry cannot disagree", () => {
		const { app } = dialled();
		expect(app._weightStyle()).toContain(`--relmap-head-px:${RELMAP_HEAD_PX}px`);
		// Unlike the three scales, this one is the same for every reader: it is the map's own
		// measure, and the dial is what makes it bigger.
		expect(app._weightStyle({ head: 300, line: 50, word: 200 }))
			.toContain(`--relmap-head-px:${RELMAP_HEAD_PX}px`);
	});

	it("moves one weight a step at a time and leaves the other two alone", async () => {
		const { app } = dialled();
		await press(app, "line", 1);
		expect(pctOf(app, "line")).toBe(RELMAP_WEIGHT_BASE + RELMAP_WEIGHT_STEP);
		expect(pctOf(app, "head")).toBe(RELMAP_WEIGHT_BASE);
		expect(pctOf(app, "word")).toBe(RELMAP_WEIGHT_BASE);
		await press(app, "line", -1);
		expect(weightDials().every(r => r.pct === RELMAP_WEIGHT_BASE)).toBe(true);
	});

	// THE PRESS IS REMEMBERED IN THIS BROWSER AND NOWHERE ELSE. The map itself must not be
	// written to: how heavily one pair of eyes needs a diagram drawn is not a fact about the map,
	// and a write here would be an undo entry offering to take somebody's eyesight back.
	it("writes to this browser and never to the map", async () => {
		const { app, entry } = dialled();
		await press(app, "word", 1);
		expect(stored[RELMAP_WEIGHT_SETTING].word).toBe(RELMAP_WEIGHT_BASE + RELMAP_WEIGHT_STEP);
		expect(entry.updates).toHaveLength(0);
	});

	// ⚠ AND THE BOARD IS ACTUALLY REDRAWN, which is not the same thing as the stylesheet being
	// told. The heads' stand-off, the hole cut in every stroke and how much of each sentence fits
	// are arithmetic the window does, so a press that only wrote a custom property would leave
	// every caption sitting in a hole cut for writing of the old size.
	it("repaints the board rather than only the record", async () => {
		const { app, board } = dialled();
		board.innerHTML = "";
		await press(app, "head", 1);
		expect(board.innerHTML).toContain("nodes=\"2\"");
	});

	// ⚠ CORE FIRES `clientSettingChanged` INSIDE THE WRITE, so the window whose dial was pressed is told
	// to follow before it has painted the new weight. It sits that out: one press, one redraw.
	it("redraws the board once for its own press, though the setting's hook fires inside the write", async () => {
		const { app, root } = dialled();
		root.style.getPropertyValue = function (name) { return this.props[name] ?? ""; };
		const set = globalThis.game.settings.set;
		const followed = [];
		globalThis.game.settings.set = (ns, key, value) => {
			const written = set(ns, key, value);
			followed.push(app.followWeights());
			return written;
		};
		const repaint = vi.spyOn(app, "_repaintBoard");
		await press(app, "head", 1);
		await Promise.all(followed);
		expect(followed).toHaveLength(1);
		expect(repaint).toHaveBeenCalledTimes(1);
		// And a change made somewhere else is still followed.
		stored[RELMAP_WEIGHT_SETTING] = { ...stored[RELMAP_WEIGHT_SETTING], head: RELMAP_WEIGHT_BASE };
		await app.followWeights();
		expect(repaint).toHaveBeenCalledTimes(2);
	});

	// ⚠ AND THE PRESS IS DONE ONLY ONCE THAT REDRAW IS. The hook's redraw is the one that runs, so the
	// press's own ask finds the root already at the new weights; returning there at once left
	// `await _stepWeight` resolved on a board still drawn at the old ones.
	it("waits for the hook's redraw before a press is done", async () => {
		const { app } = dialled();
		const set = globalThis.game.settings.set;
		globalThis.game.settings.set = (ns, key, value) => {
			const written = set(ns, key, value);
			app.followWeights();
			return written;
		};
		let finish;
		let drawn = false;
		vi.spyOn(app, "_repaintBoard").mockImplementation(() => new Promise(resolve => {
			finish = () => { drawn = true; resolve(); };
		}));
		const pressed = press(app, "head", 1);
		let done = false;
		pressed.then(() => { done = true; });
		await Promise.resolve();
		await Promise.resolve();
		expect(done).toBe(false);
		finish();
		await pressed;
		expect(drawn).toBe(true);
	});

	// ⚠ THE SIZE A CAPTION IS MEASURED AT IS THE SIZE IT IS PAINTED IN, and those are two different
	// numbers arrived at two different ways: the template hands the sheet the line's own stored
	// size and the STYLESHEET multiplies by the weight, while the window multiplies it itself
	// before measuring. A caption set to 18 on a board drawn at 110% is painted at 19.8, and 19.8
	// is what the cut, the hole and the spreader all have to use. The two agreeing is the join
	// nothing else in this feature would notice breaking.
	it("measures a sized caption at what the weight actually paints it in", async () => {
		const big = structuredClone(TWO_PEOPLE);
		big.edges.link1.size = 18;
		const { app, board } = dialled(big);
		await press(app, "word", 1);
		// What the stylesheet is given: the line's own size, untouched, to be multiplied there.
		expect(board.innerHTML).toContain("sizes=\"18\"");
		// And what the window measures with: the same size, already multiplied. Not rounded, or
		// the canvas would measure a caption a fifth of a pixel wider than the one on screen.
		expect(app._drawn.shapes.get("link1").capPx).toBeCloseTo(19.8, 5);
	});

	// ⚠ AND A PLAIN LINE STAYS AT NOTHING, which is the subtle half. Zero means "whatever the sheet
	// sets", and the measuring pass answers that by reading a real caption's computed size off the
	// document -- the only reading that survives an accessibility skin having an opinion about type.
	// Filled in here it would replace a measurement with a guess on nearly every line on the board.
	// What the ESTIMATE is told instead, having no document to ask, is `basePx`.
	it("leaves a line with no size of its own at no size", async () => {
		const { app, board } = dialled();
		await press(app, "word", 1);
		expect(board.innerHTML).toContain("sizes=\"0\"");
		expect(app._drawn.shapes.get("link1").capPx).toBe(0);
		expect(app._drawn.basePx).toBeCloseTo(17.6, 5);
	});

	// AND THE HEADS' OWN PIXEL SIZE, kept beside it for the four passes that re-cut a gap after the
	// render is over. A stand-off worked out at the sheet's 22 while the sheet drew 24.2 would put
	// every arrowhead short of the line it ends.
	it("keeps the size the arrowheads were drawn at, for the passes that come after", async () => {
		const { app } = dialled();
		await press(app, "head", 1);
		expect(app._drawn.headPx).toBeCloseTo(22 * 1.1, 5);
	});

	it("goes back to the base when the reading itself is pressed", async () => {
		const { app } = dialled();
		await press(app, "head", 1);
		await press(app, "head", 1);
		await press(app, "head", 0);
		expect(pctOf(app, "head")).toBe(RELMAP_WEIGHT_BASE);
	});

	it("stops at either end rather than pressing to no effect", async () => {
		const { app, rows } = dialled();
		for (let i = 0; i < 40; i++) await press(app, "line", 1);
		expect(pctOf(app, "line")).toBe(RELMAP_WEIGHT_MAX);
		expect(rows.line.up.disabled).toBe(true);
		expect(rows.line.down.disabled).toBe(false);
		for (let i = 0; i < 60; i++) await press(app, "line", -1);
		expect(pctOf(app, "line")).toBe(RELMAP_WEIGHT_MIN);
		expect(rows.line.down.disabled).toBe(true);
	});

	// A press at the end of the range changes nothing, so it must not cost a repaint of the whole
	// board either -- these are held down.
	it("does nothing at all for a press that cannot move", async () => {
		const { app, board } = dialled();
		await press(app, "head", 0);
		expect(board.innerHTML).toBe("");
	});

	it("says the new weight out loud", async () => {
		const { app, live } = dialled();
		await press(app, "word", 1);
		expect(live.textContent).toContain("110%");
		expect(live.textContent).toContain(TABLE.localize("stonetop.relmap.weights.word.name"));
	});

	it("writes the reading, and only offers the way back where there is one", async () => {
		const { app, rows } = dialled();
		expect(rows.head.now.attrs["aria-disabled"]).toBeUndefined();
		await press(app, "head", 1);
		expect(rows.head.now.textContent).toBe("110%");
		expect(rows.head.now.attrs["aria-disabled"]).toBe("false");
		await press(app, "head", 0);
		expect(rows.head.now.attrs["aria-disabled"]).toBe("true");
	});

	it("writes all four properties onto the root for the stylesheet", async () => {
		const { app, root } = dialled();
		await press(app, "head", 1);
		expect(root.style.props).toEqual({
			"--relmap-head-scale": "1.1",
			"--relmap-line-scale": "1",
			"--relmap-word-scale": "1",
			"--relmap-name-scale": "1",
		});
	});

	// THE NAMES DIAL (user, 2026-11-07) moves the names and the labels under them, and the group
	// outlines measure the same multiplier, so it is redrawn like the other three.
	it("moves the names on their own dial", async () => {
		const { app, root } = dialled();
		await press(app, "name", 1);
		await press(app, "name", 1);
		expect(pctOf(app, "name")).toBe(RELMAP_WEIGHT_BASE + 2 * RELMAP_WEIGHT_STEP);
		expect(pctOf(app, "word")).toBe(RELMAP_WEIGHT_BASE);
		expect(root.style.props["--relmap-name-scale"]).toBe("1.2");
	});

	it("ignores a press that names no weight of this window's", async () => {
		const { app, board } = dialled();
		await app._stepWeight(el({ dataset: { relmapWeight: "nonsense", relmapStep: "1" } }));
		await app._stepWeight(el({ dataset: {} }));
		await app._stepWeight(null);
		expect(board.innerHTML).toBe("");
		expect(stored[RELMAP_WEIGHT_SETTING]).toBeUndefined();
	});
});

// ── SEVERAL PEOPLE AT ONCE (user, 2026-09-27: "select multiple people at once to move them") ───────
//
// The window's half of it: the list, the marks, the one write and the one preview. The gestures that
// get here are tests/utils/relmap-selection.test.js's.
describe("several people at once", () => {
	beforeEach(() => {
		forgetAllHistory();
		globalThis.game.i18n = TABLE;
	});
	afterEach(() => forgetAllHistory());

	const THREE = {
		version: 1,
		nodes: {
			...TWO_PEOPLE.nodes,
			marta: { uuid: null, name: "Marta", img: "", x: 50, y: 80, note: "" },
		},
		edges: TWO_PEOPLE.edges,
	};

	/** A root whose `querySelectorAll` answers with portraits, as the trash can's suite builds one. */
	const boardOf = (app, ids = ["elena", "stefan", "marta"]) => {
		const nodes = ids.map(id => el({ dataset: { relmapNode: id }, style: {} }));
		app._root.all["[data-relmap-node]"] = nodes;
		for (const [at, id] of ids.entries()) app._root.children[`[data-relmap-node="${id}"]`] = nodes[at];
		return Object.fromEntries(nodes.map((node, at) => [ids[at], node]));
	};
	const marked = node => node.classList.contains("is-selected");

	it("marks the people chosen and nobody else", () => {
		const { app } = windowFor(THREE);
		const nodes = boardOf(app);
		app._select(["elena", "marta"]);
		expect(marked(nodes.elena)).toBe(true);
		expect(marked(nodes.marta)).toBe(true);
		expect(marked(nodes.stefan)).toBe(false);
		expect(app._selected).toEqual(["elena", "marta"]);
	});

	it("takes the marks off again when nobody is chosen", () => {
		const { app } = windowFor(THREE);
		const nodes = boardOf(app);
		app._select(["elena"]);
		app._select([]);
		expect(marked(nodes.elena)).toBe(false);
	});

	// ⚠ A GHOST IN THE LIST WOULD BE CARRIED ALONG WITH EVERY GROUP DRAG. The repaint that follows
	// somebody else taking a person off is where this is put right.
	it("drops somebody no longer on the board from the list", () => {
		const { app } = windowFor(THREE);
		boardOf(app, ["elena", "stefan"]);
		app._select(["elena", "marta"]);
		expect(app._selected).toEqual(["elena"]);
	});

	it("says how many are chosen once it is final, and nothing on the frames of a box", () => {
		const { app, live } = windowFor(THREE);
		boardOf(app);
		app._select(["elena", "marta"], { final: false });
		expect(live.textContent ?? "").toBe("");
		app._select(["elena", "marta"]);
		expect(live.textContent).toBe(TABLE.format("stonetop.relmap.selection.count", { count: 2 }));
		app._select([]);
		expect(live.textContent).toBe(TABLE.localize("stonetop.relmap.selection.none"));
	});

	it("finds who is standing inside a box, off the paint", () => {
		const { app } = windowFor(THREE);
		app._drawn = { graph: { nodes: THREE.nodes } };
		expect(app._nodesIn({ left: 0, right: 60, top: 0, bottom: 90 }).sort()).toEqual(["elena", "marta"]);
		expect(app._nodesIn({ left: 60, right: 100, top: 0, bottom: 50 })).toEqual(["stefan"]);
	});

	// A face walked by the arrow keys is where the keys put it, which is where the reader sees it.
	it("finds a face the arrow keys have moved where they moved it", () => {
		const { app } = windowFor(THREE);
		app._drawn = { graph: { nodes: THREE.nodes } };
		app._pendingNudge.set("stefan", { x: 10, y: 10 });
		expect(app._nodesIn({ left: 0, right: 15, top: 0, bottom: 15 })).toEqual(["stefan"]);
	});

	// ONE WRITE IS ONE STEP OF THE UNDO. Taken back a person at a time, a group moved together would
	// sit in pieces half way.
	it("moves a whole group in one write", async () => {
		const { app, entry } = windowFor(THREE);
		boardOf(app);
		expect(await app._moveNodes({ elena: { x: 25, y: 35 }, stefan: { x: 75, y: 35 } })).toBe(true);
		expect(entry.updates).toHaveLength(1);
		const wrote = JSON.stringify(entry.updates[0]);
		expect(wrote).toContain("25");
		expect(wrote).toContain("75");
	});

	// On a living board, so the undo actually puts them back rather than merely being recorded.
	it("takes a whole group back in one step, under a name that counts them", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		await app._moveNodes({ elena: { x: 25, y: 35 }, stefan: { x: 75, y: 45 } });
		expect(app._history.depth).toBe(1);
		expect(app._history.peekUndo().label).toBe(TABLE.format("stonetop.relmap.history.movedMany", { count: 2 }));
		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 20, y: 30 });
		expect(readGraph(page).nodes.stefan).toMatchObject({ x: 70, y: 30 });
	});

	// ⚠ PAINTED BEFORE THE WRITE, or every face flashes back to where it was picked up for a round trip.
	it("paints everybody where they landed before the write goes out", () => {
		const { app } = windowFor(THREE);
		const nodes = boardOf(app);
		app._moveNodes({ elena: { x: 25, y: 35 }, stefan: { x: 140, y: -20 } });
		expect(nodes.elena.style.left).toBe("25%");
		expect(nodes.stefan.style.left).toBe("140%");
		expect(nodes.stefan.style.top).toBe("-20%");
	});

	// Somebody taken off by another reader while the group was in the air is left off the write, and
	// the rest still land.
	it("leaves out somebody no longer on the board, and moves the rest", async () => {
		const { app, entry } = windowFor(THREE);
		boardOf(app);
		expect(await app._moveNodes({ elena: { x: 25, y: 35 }, ghost: { x: 5, y: 5 } })).toBe(true);
		const wrote = JSON.stringify(entry.updates[0]);
		expect(wrote).toContain("elena");
		expect(wrote).not.toContain("ghost");
	});

	it("writes nothing when nobody in the group is left", async () => {
		const { app, entry } = windowFor(THREE);
		expect(await app._moveNodes({ ghost: { x: 5, y: 5 } })).toBe(false);
		expect(entry.updates).toEqual([]);
	});

	it("writes a group walked by the arrow keys in one write, and one step", async () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		boardOf(app, ["elena", "stefan"]);
		app._commitNudge = vi.fn();
		app._nudgeNodes({ elena: { x: 21, y: 30 }, stefan: { x: 71, y: 30 } });
		expect(app._commitNudge).toHaveBeenCalledTimes(1);
		await app._writeNudge();
		expect(app._history.depth).toBe(1);
	});

	// THE SELECTION BELONGS TO THE BOARD. The same person can stand on two boards of one map, under
	// different ids, and a selection carried across would pick up somebody the reader never chose.
	it("is let go when the reader leaves the board", () => {
		const { app } = windowFor(THREE);
		boardOf(app);
		app._select(["elena"]);
		app._leaveBoard();
		expect(app._selected).toEqual([]);
	});

	// ⚠ A LINE BETWEEN TWO PEOPLE CARRIED TOGETHER is drawn once with BOTH ends moved. Drawn per
	// person it would swing from one end and then the other, every frame.
	it("draws a line between two people carried together with both ends where they are going", () => {
		const { app, board } = windowFor(THREE);
		const line = { dataset: { relmapLine: "link1" }, attrs: {}, style: { setProperty() {} } };
		line.setAttribute = (name, value) => { line.attrs[name] = value; };
		board.all = { "[data-relmap-line]": [line] };
		app._previewMoves({ elena: { x: 20, y: 70 }, stefan: { x: 70, y: 70 } });
		const d = line.attrs.d;
		const [, fromTop] = d.slice(2, d.indexOf(" Q")).split(",").map(Number);
		const [, toTop] = d.trim().split(" ").at(-1).split(",").map(Number);
		// Both were at y=30 and both have gone to y=70: the whole line is down there now.
		expect(fromTop).toBeGreaterThan(60);
		expect(toTop).toBeGreaterThan(60);
	});
});

// -- Groups: a named box or oval round some people ------------------------------------------------
//
// "The hunters", "The elders". The window's half is the tool on the footer (group the selection, or
// arm a box), the bar's three writes (who is in it, what it is called, rubbing it out), and that each
// of those is one write and one step of the undo.
describe("groups on the map", () => {
	beforeEach(() => {
		forgetAllHistory();
		globalThis.game.i18n = TABLE;
	});
	afterEach(() => forgetAllHistory());

	const HUNTERS = () => livingMap([{
		id: "p1", name: "Stonetop",
		graph: {
			...TWO_PEOPLE,
			nodes: { ...TWO_PEOPLE.nodes, marta: { uuid: null, name: "Marta", img: "", x: 50, y: 80, note: "" } },
			groups: { hunt: { name: "The hunters", shape: "box", ink: "rose", members: { elena: true, stefan: true } } },
		},
	}]);
	const toolButton = root => {
		const button = el({ attrs: {} });
		button.setAttribute = (key, value) => { button.attrs[key] = value; };
		root.children["[data-relmap-action='group']"] = button;
		return button;
	};

	it("groups the selected people at once, in a colour no other group is wearing", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._selected = ["stefan", "marta"];
		await app._groupTool();
		await new Promise(resolve => setTimeout(resolve, 0));
		expect(page.updates).toHaveLength(1);
		const made = Object.entries(readGraph(page).groups).find(([id]) => id !== "hunt");
		expect(made[1].members).toEqual({ marta: true, stefan: true });
		expect(made[1].ink).not.toBe("rose");
		// The selection has become the group; what comes next is naming it, on the next paint.
		expect(app._selected).toEqual([]);
		expect(app._pendingGroupPick).toBe(made[0]);
		expect(app._history.peekUndo().label).toBe(TABLE.localize("stonetop.relmap.history.grouped"));
	});

	it("arms a box with nobody selected, and stands down when pressed again", () => {
		const { app, root } = windowFor(TWO_PEOPLE);
		const button = toolButton(root);
		app._groupTool();
		expect(app._drawArmed).toBe(true);
		expect(button.attrs["aria-pressed"]).toBe("true");
		app._groupTool();
		expect(app._drawArmed).toBe(false);
		expect(button.attrs["aria-pressed"]).toBe("false");
	});

	it("makes nothing from an empty box or an abandoned one, and stands the tool down", () => {
		const { app, entry, live } = windowFor(TWO_PEOPLE);
		app._drawArmed = true;
		app._drewGroup(null);
		expect(app._drawArmed).toBe(false);
		expect(live.textContent ?? "").toBe("");
		app._drawArmed = true;
		app._drewGroup([]);
		expect(app._drawArmed).toBe(false);
		expect(live.textContent).toBe(TABLE.localize("stonetop.relmap.groups.empty"));
		expect(entry.updates).toEqual([]);
	});

	it("puts the selected into a group and takes them out again, a step each", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._selected = ["marta"];
		await app._regroup("hunt", "add");
		expect(readGraph(page).groups.hunt.members).toEqual({ elena: true, marta: true, stefan: true });
		app._selected = ["elena"];
		await app._regroup("hunt", "take");
		expect(readGraph(page).groups.hunt.members).toEqual({ marta: true, stefan: true });
		expect(app._history.depth).toBe(2);
		await app._stepHistory("back");
		expect(readGraph(page).groups.hunt.members.elena).toBe(true);
	});

	// An outline round nobody is nothing, so taking out the last of them rubs the group out instead.
	it("rubs the group out when everybody left in it is taken out", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._selected = ["elena", "stefan"];
		await app._regroup("hunt", "take");
		expect(readGraph(page).groups.hunt).toBeUndefined();
		expect(page.updates).toHaveLength(1);
	});

	// ⚠ WHAT THE BAR IS HOLDING BACK IS THROWN AWAY, NOT WRITTEN, when its group goes. Written, a colour
	// still waiting in the picker landed a moment before the group was rubbed out: two steps of the undo
	// for one press, and one undo brought the group back without it.
	it("lets the group's bar go without writing what it held, however the group goes", async () => {
		for (const go of [
			app => app._dropGroup("hunt"),
			app => { app._selected = ["elena", "stefan"]; return app._regroup("hunt", "take"); },
		]) {
			forgetAllHistory();
			const { entry, pages: [page] } = HUNTERS();
			const { app } = windowFor(null, { entry, pageId: "p1" });
			app._groupBar = { id: "hunt", discard: vi.fn(), close: vi.fn() };
			await go(app);
			expect(app._groupBar.discard).toHaveBeenCalled();
			expect(app._groupBar.close).not.toHaveBeenCalled();
			expect(page.updates).toHaveLength(1);
			expect(app._history.depth).toBe(1);
		}
	});

	it("rubs a group out leaving its people, and the undo puts it back whole", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const before = readGraph(page).groups.hunt;
		await app._dropGroup("hunt");
		expect(readGraph(page).groups.hunt).toBeUndefined();
		expect(Object.keys(readGraph(page).nodes)).toHaveLength(3);
		await app._stepHistory("back");
		expect(readGraph(page).groups.hunt).toEqual(before);
	});

	it("draws every group on the board, with its people, and frames its outline", () => {
		const { entry } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const plan = app._plan();
		const context = app._boardContext(plan);
		expect(context.groups).toHaveLength(1);
		expect(context.groups[0]).toMatchObject({ id: "hunt", inkKey: "rose", name: "The hunters" });
		expect(context.groups[0].tooltip).toContain("Elena");
		expect(app._groupAt("hunt").members).toEqual(["elena", "stefan"]);
		expect(app._groupMembersOf("hunt")).toEqual(["elena", "stefan"]);
		const outline = app._drawn.groups.get("hunt").outline;
		expect(app._boundsOf(plan).top).toBeLessThanOrEqual(outline.top);
	});

	// A HELD GROUP'S CORNERS RESIZE IT (user, 2026-10-12). Each corner is one of the rectangle's the
	// outline is drawn on, and the drop is one write of the room it leaves, one step of the undo.
	it("offers four resize corners on the outline and keeps the room a corner is dragged out to", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		const context = app._boardContext(app._plan());
		const { grips } = context.groups[0];
		const rect = app._drawn.groups.get("hunt").outline.rect;
		expect(grips.map(grip => grip.corner)).toEqual(["nw", "ne", "se", "sw"]);
		expect(grips[2]).toMatchObject({ id: "hunt", x: Math.round(rect.right * 10) / 10, y: Math.round(rect.bottom * 10) / 10 });
		const board = app._drawn.board;
		// Forty pixels out to the right and twenty down, as board percentages.
		const at = { left: ((rect.right + 40) / board.width) * 100, top: ((rect.bottom + 20) / board.height) * 100 };
		await app._resizeGroup("hunt", "se", at);
		expect(readGraph(page).groups.hunt.grow).toEqual({ left: 0, top: 0, right: 40, bottom: 20 });
		expect(app._history.peekUndo().label).toBe(TABLE.localize("stonetop.relmap.history.resizedGroup"));
		await app._stepHistory("back");
		expect(readGraph(page).groups.hunt.grow).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
	});

	it("offers no corners to a reader who may only look", () => {
		const { app } = windowFor({
			...TWO_PEOPLE, groups: { g: { name: "Two", members: { elena: true, stefan: true } } },
		}, { isOwner: false });
		expect(app._boardContext(app._plan()).groups[0].grips).toEqual([]);
	});

	// ⚠ SHRINKING PAST SOMEBODY TAKES THEM OUT (user, 2026-10-12: "allow the groups to be shrunk so that
	// actors that were in the group to begin with might not be when they're done shrinking").
	it("takes out whoever a corner is dragged in across, with the new shape, in one step", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app, live } = windowFor(null, { entry, pageId: "p1" });
		app._boardContext(app._plan());
		const rect = app._drawn.groups.get("hunt").outline.rect;
		const board = app._drawn.board;
		// The right side pulled in to halfway between Elena (20%) and Stefan (70%).
		const at = { left: 45, top: (rect.bottom / board.height) * 100 };
		const preview = app._resizeUnder("hunt", "se", at);
		expect(preview).toMatchObject({ staying: ["elena"], leaving: ["stefan"] });
		await app._resizeGroup("hunt", "se", at);
		const after = readGraph(page).groups.hunt;
		expect(after.members).toEqual({ elena: true });
		expect(page.updates).toHaveLength(1);
		expect(live.textContent).toBe(TABLE.format("stonetop.relmap.groups.resizedOut", { count: 1 }));
		// Measured against Elena alone now, so the repaint draws the right side where it was let go.
		app._boardContext(app._plan());
		expect(app._drawn.groups.get("hunt").outline.rect.right).toBeCloseTo(0.45 * board.width, 0);
		expect(app._drawn.groups.get("hunt").outline.rect.left).toBeCloseTo(rect.left, 0);
		await app._stepHistory("back");
		const back = readGraph(page).groups.hunt;
		expect(back.members).toEqual({ elena: true, stefan: true });
		expect(back.grow).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
	});

	// THE CORNERS GO WITH THE OUTLINE when the group's people are carried, or a press on one would
	// start a resize from where the group used to be.
	it("carries the held group's corners with its people", () => {
		const { app, board } = windowFor({
			...TWO_PEOPLE, groups: { g: { name: "Two", members: { elena: true, stefan: true } } },
		});
		const grips = ["nw", "ne", "se", "sw"].map(corner => {
			const grip = { dataset: { relmapGrip: "g", relmapCorner: corner }, attrs: {} };
			grip.setAttribute = (name, value) => { grip.attrs[name] = value; };
			return grip;
		});
		board.all = { "[data-relmap-gripset]": [{ dataset: { relmapGripset: "g" }, querySelectorAll: () => grips }] };
		app._previewMoves({ elena: { x: 20, y: 70 }, stefan: { x: 70, y: 70 } });
		expect(Number(grips[2].attrs.cy)).toBeGreaterThan(0.7 * app._plan().board.height);
	});

	it("refuses a shrink that would leave nobody in the group, and says why", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app, live } = windowFor(null, { entry, pageId: "p1" });
		app._boardContext(app._plan());
		let rect = app._drawn.groups.get("hunt").outline.rect;
		const board = app._drawn.board;
		const pct = (x, y) => ({ left: (x / board.width) * 100, top: (y / board.height) * 100 });
		// Grown well out to the bottom right, then shrunk from the top left into that empty corner.
		await app._resizeGroup("hunt", "se", pct(rect.right + 400, rect.bottom + 400));
		app._boardContext(app._plan());
		rect = app._drawn.groups.get("hunt").outline.rect;
		await app._resizeGroup("hunt", "nw", pct(rect.right, rect.bottom));
		expect(page.updates).toHaveLength(1);
		expect(readGraph(page).groups.hunt.members).toEqual({ elena: true, stefan: true });
		expect(live.textContent).toBe(TABLE.localize("stonetop.relmap.groups.resizeEmpty"));
	});

	// Shift: "make all sides of the shape equal - perfect square, perfect circle".
	it("draws the group square with Shift held", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._boardContext(app._plan());
		const rect = app._drawn.groups.get("hunt").outline.rect;
		const board = app._drawn.board;
		await app._resizeGroup("hunt", "se", {
			left: ((rect.right + 10) / board.width) * 100, top: ((rect.bottom + 10) / board.height) * 100,
		}, { square: true });
		expect(readGraph(page).groups.hunt.members).toEqual({ elena: true, stefan: true });
		app._boardContext(app._plan());
		const square = app._drawn.groups.get("hunt").outline.rect;
		expect(square.right - square.left).toBeCloseTo(square.bottom - square.top, 0);
	});

	it("writes nothing for a corner let go where it started", async () => {
		const { entry, pages: [page] } = HUNTERS();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._boardContext(app._plan());
		const rect = app._drawn.groups.get("hunt").outline.rect;
		const board = app._drawn.board;
		await app._resizeGroup("hunt", "nw", { left: (rect.left / board.width) * 100, top: (rect.top / board.height) * 100 });
		expect(page.updates).toHaveLength(0);
	});

	// ⚠ A NAME HALF TYPED IS NOT PAINTED OVER. The repaint waits for it as it waits for a caption.
	it("holds a repaint back while a group's name is waiting to be written", () => {
		const { app } = windowFor(TWO_PEOPLE);
		app._groupBar = { isWriting: () => true };
		expect(app._isBusy()).toBe(true);
	});

	// ⚠ ONLY ONE BAR IS EVER UP, HOWEVER IT IS RAISED. A line drawn from a portrait while a group's
	// bar was still up is taken hold of by the repaint, not by a click, and used to raise the tie
	// bar beside the group's: two bars over one board, each saying it was the thing being edited.
	it("puts the group's bar down when a line drawn a moment ago is taken hold of", async () => {
		const { app } = windowFor(TWO_PEOPLE);
		const said = [];
		app._groupBar = {
			refresh: vi.fn(), selectionChanged: vi.fn(), close: vi.fn(() => said.push("group down")),
		};
		app._tieBar = {
			refresh: vi.fn(), close: vi.fn(), open: vi.fn(() => said.push("line up")),
		};
		app._pendingPick = "link1";
		await app._repaintBoard();
		expect(said).toEqual(["group down", "line up"]);
		expect(app._tieBar.open).toHaveBeenCalledWith("link1");
		expect(app._tieBar.close).not.toHaveBeenCalled();
	});

	// ⚠ A GROUP JUST DRAWN IS NAMED IN A BAR THE REPAINT RAISES, and Enter on the name has to leave the
	// reader on the board: with nowhere to go back to, the focus fell to the page and the next Delete
	// went to the scene. The way back is FOUND when it is needed, since every repaint replaces it.
	it("gives a group just drawn a way back to its own name", async () => {
		const { app } = windowFor(TWO_PEOPLE);
		app._groupBar = { refresh: vi.fn(), selectionChanged: vi.fn(), close: vi.fn(), open: vi.fn() };
		app._tieBar = { refresh: vi.fn(), close: vi.fn() };
		app._pendingGroupPick = "hunt";
		await app._repaintBoard();
		const [id, opts] = app._groupBar.open.mock.calls[0];
		expect(id).toBe("hunt");
		expect(opts.focusName).toBe(true);
		expect(typeof opts.returnTo).toBe("function");
	});

	it("puts the tie bar down when a group is taken hold of", () => {
		const { app } = windowFor(TWO_PEOPLE);
		app._tieBar = { close: vi.fn() };
		app._groupBar = { open: vi.fn(), close: vi.fn() };
		app._pickGroup("hunt", { focusName: true });
		expect(app._tieBar.close).toHaveBeenCalled();
		expect(app._groupBar.close).not.toHaveBeenCalled();
		expect(app._groupBar.open).toHaveBeenCalledWith("hunt", { returnTo: null, focusName: true });
	});
});

// ── Audit 2026-11-02 ────────────────────────────────────────────────────────────────────────────

describe("the keyboard across a repaint", () => {
	/** A focusable thing on the board, answering for one data attribute. */
	const focusable = (attr, value) => {
		const one = el({ attrs: { [attr]: value } });
		one.getAttribute = key => one.attrs[key] ?? null;
		one.focus = vi.fn();
		return one;
	};

	// Without this every repaint dropped the focus on <body>, and the next Delete went to the canvas.
	it("gives the focus back to the same face in the new markup", async () => {
		const { app, board } = windowFor();
		const was = focusable("data-relmap-open", "elena");
		board.children.was = was;
		board.ownerDocument = { activeElement: was };
		const other = focusable("data-relmap-open", "stefan");
		const now = focusable("data-relmap-open", "elena");
		board.all["[data-relmap-open]"] = [other, now];
		await app._repaintBoard();
		expect(now.focus).toHaveBeenCalledWith({ preventScroll: true });
		expect(other.focus).not.toHaveBeenCalled();
	});

	it("leaves the focus alone when it was not on the board", async () => {
		const { app, board } = windowFor();
		board.ownerDocument = { activeElement: el() };
		const face = focusable("data-relmap-open", "elena");
		board.all["[data-relmap-open]"] = [face];
		await app._repaintBoard();
		expect(face.focus).not.toHaveBeenCalled();
	});
});

describe("an undo pressed while a bar is still writing", () => {
	// The Undo press blurs the field, the blur starts the label's write, and the undo must wait for it
	// to land before it looks at the stack, or it takes back the step before the label.
	it("waits for the write a bar started before it does anything else", async () => {
		const { app } = windowFor(structuredClone(TWO_PEOPLE));
		const order = [];
		let land;
		// The blur's write, already on its way and kept by the board's history when the undo starts, as
		// the window's one write path keeps every write (`writeToBoard`).
		app._history.track(new Promise(done => { land = done; }).then(() => { order.push("label landed"); return true; }));
		app._personBar = { flush: vi.fn(() => undefined) };
		app._writeNudge = async () => { order.push("nudges"); };
		app._writeSeats = async () => {};
		vi.spyOn(app._history, "walk").mockImplementation(async () => {
			order.push("walk");
			return { outcome: "nothing", entry: null };
		});
		const step = app._stepHistory("back");
		await Promise.resolve();
		expect(order).not.toContain("walk");
		land();
		await step;
		// Every held edit written, THEN every write in the air landed, and only then the stack looked at.
		expect(order).toEqual(["nudges", "label landed", "walk"]);
		// Let go of once it has landed, so the next undo has nothing to wait for.
		expect(app._history.writing).toBe(0);
	});
});

describe("seating the party and the village, once per map", () => {
	// The steading sheet's map tab is a second window of this class. Both open at load on the GM's
	// client ran two passes side by side, and each seated the party under fresh ids.
	it("runs one pass for two windows on the same map opened together", async () => {
		const first = windowFor().app;
		const second = windowFor().app;
		let finish;
		const seed = vi.fn(() => new Promise(done => { finish = done; }));
		first._seedPages = seed;
		second._seedPages = seed;
		const a = first._ensurePage();
		const b = second._ensurePage();
		expect(seed).toHaveBeenCalledTimes(1);
		finish();
		await Promise.all([a, b]);
		// Finished, a later window runs its own pass, which finds the people there and adds nobody.
		const third = windowFor().app;
		third._seedPages = vi.fn(async () => {});
		await third._ensurePage();
		expect(third._seedPages).toHaveBeenCalledTimes(1);
	});
});

describe("choosing somebody to add", () => {
	stubNotifications();

	// Every actor reaches every client; the chooser used to name and picture the GM's hidden NPCs.
	it("offers a player nobody they cannot see", async () => {
		const { app, entry } = windowFor(structuredClone(TWO_PEOPLE));
		globalThis.game.actors = { contents: [
			{ uuid: "Actor.secret", name: "The Hidden Hand", type: "npc", visible: false },
		] };
		await app._addPerson();
		expect(globalThis.ui.notifications.info).toHaveBeenCalled();
		expect(entry.updates).toHaveLength(0);
	});
});

describe("leaving a board with a line just drawn", () => {
	it("forgets the line it was waiting to take hold of", () => {
		const { app } = windowFor();
		app._pendingPick = "link1";
		app._leaveBoard();
		expect(app._pendingPick).toBe("");
	});
});
describe("popping a map out into a browser window of its own", () => {
	// An earlier suite replaces `globalThis.game` wholesale and takes `i18n` with it.
	beforeEach(() => { globalThis.game.i18n = TABLE; });

	const buttonsWith = detached => {
		const foundryWas = globalThis.foundry;
		globalThis.foundry = { ...foundryWas, applications: { ...foundryWas?.applications, detached } };
		const base = vi.spyOn(globalThis.Application.prototype, "_getHeaderButtons")
			.mockReturnValue([{ label: "Close", class: "close", icon: "fas fa-times", onclick() {} }]);
		try {
			return new RelationshipMapWindow(entryFor(TWO_PEOPLE), {})._getHeaderButtons();
		} finally {
			base.mockRestore();
			globalThis.foundry = foundryWas;
		}
	};

	// v14 offers its own windows "Detach Window" and never an AppV1 one, so the map offers its own,
	// just in front of Close as core's sits.
	it("offers Pop out in front of Close where core can detach windows", () => {
		const buttons = buttonsWith({ openWindow() {}, windows: new Map() });
		const classes = buttons.map(button => button.class);
		expect(classes.slice(-2)).toEqual(["stonetop-relmap-map-detach", "close"]);
		const pop = buttons.find(button => button.class === "stonetop-relmap-map-detach");
		expect(pop.label).toBe("Pop out");
		expect(pop.icon).toContain("fa-arrow-up-right-from-square");
	});

	it("offers nothing of the kind on a core that cannot (v13)", () => {
		const buttons = buttonsWith(undefined);
		expect(buttons.map(button => button.class)).not.toContain("stonetop-relmap-map-detach");
	});

	it("says the other way while the map is out", () => {
		const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
		expect(app._detachControl().label).toBe("Pop out");
		app._detachedHost = { primary: true, win: {} };
		expect(app._detachControl()).toEqual({ label: "Pop back in", icon: "fas fa-arrow-down-to-square" });
	});

	// A map window is somewhere to work, not an answer to a press: it never follows the reader into a
	// detached window the way a dialog does.
	it("opens where it is asked for, not wherever the reader last pressed", () => {
		expect(new RelationshipMapWindow(entryFor(TWO_PEOPLE), {})._followsReader).toBe(false);
	});

	// Out, the map fills its own window: there is nothing to place, and the position core keeps is
	// still the main window's, which is what it goes back to and what a reload reopens it at.
	it("keeps its main-window position while it is out, and does not fold down there", async () => {
		const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
		app.position = { left: 40, top: 30, width: 900, height: 700 };
		const focus = vi.fn();
		app._detachedHost = { primary: true, win: { focus } };
		expect(app.setPosition({ left: 0, top: 0, width: 10, height: 10 })).toEqual({ left: 40, top: 30, width: 900, height: 700 });
		await app.minimize();
		await app.maximize();
		expect(focus).toHaveBeenCalledTimes(1);
	});
});

// ARRANGE: the board laid out by its lines on this reader's screen, and written only on Keep. What this
// holds is that promise -- nothing reaches the map while the forces run, a drop or an arrow key moves
// somebody within them, Keep is one write and one step of the undo, and Put back writes nothing.
describe("Arrange", () => {
	let frames;
	beforeEach(() => {
		forgetAllHistory();
		frames = [];
		globalThis.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
		globalThis.cancelAnimationFrame = () => {};
	});
	afterEach(() => {
		forgetAllHistory();
		delete globalThis.requestAnimationFrame;
		delete globalThis.cancelAnimationFrame;
	});
	/** Run the frames asked for, up to `max`. */
	const tick = (max = 50) => { for (let i = 0; i < max && frames.length; i++) frames.shift()(); };

	it("moves nobody on the map while it runs, and says where everybody is on screen", () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		expect(app._forces).toBeTruthy();
		tick(30);
		expect(page.updates).toEqual([]);
		// The board is drawn from the forces' picture, not the document's.
		const drawn = app._withLanding(readGraph(page));
		expect(drawn.nodes.elena).toMatchObject(app._forces.sim.spotOf("elena"));
		expect(app._nodeAt("elena")).toEqual(app._forces.sim.spotOf("elena"));
		app._stopForces();
	});

	it("takes a drop as a move within the forces, and writes nothing", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		app._previewMoves({ elena: { x: 50, y: 60 } });
		expect(app._forces.sim.held()).toEqual(["elena"]);
		expect(await app._moveNode("elena", { x: 55, y: 65 })).toBe(true);
		expect(app._forces.sim.held()).toEqual([]);
		expect(app._nodeAt("elena")).toEqual({ x: 55, y: 65 });
		expect(page.updates).toEqual([]);
		app._stopForces();
	});

	it("lets an abandoned drag go back where it was picked up", () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		app._previewMoves({ elena: { x: 50, y: 60 } });
		app._endPreview({ elena: { x: 21, y: 31 } });
		expect(app._forces.sim.held()).toEqual([]);
		expect(app._nodeAt("elena")).toEqual({ x: 21, y: 31 });
		app._stopForces();
	});

	it("keeps the layout in ONE write, as one named step of the undo, and stops", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		await app._moveNode("elena", { x: 44, y: 66 });
		const shown = app._forces.sim.spots();
		expect(await app._keepForces()).toBe(true);
		expect(app._forces).toBeNull();
		expect(page.updates).toHaveLength(1);
		expect(readGraph(page).nodes.elena).toMatchObject(shown.elena);
		expect(readGraph(page).nodes.stefan).toMatchObject(shown.stefan);
		expect(app._history.canUndo).toBe(true);
		await app._stepHistory("back");
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 20, y: 30 });
		expect(readGraph(page).nodes.stefan).toMatchObject({ x: 70, y: 30 });
	});

	// The bars place themselves off the last PAINT, and the forces move everything between paints: a tie
	// bar open on a line hung over the paper the line had left until the web came to rest.
	it("carries an open tie bar and group bar with their line and outline, every frame", () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._tieBar = { isOpen: true, id: "link1", follow: vi.fn() };
		app._groupBar = { isOpen: true, id: "g1", slideTo: vi.fn() };
		let drawn = null;
		app._drawMoves = (moves, hooks) => { drawn = hooks; };
		app._toggleForces();
		app._paintForces();
		const curve = { a: 1 };
		drawn.onEdge({ id: "link2", anchor: { left: 1, top: 1 }, curve });
		drawn.onEdge({ id: "link1", anchor: { left: 40, top: 30 }, curve });
		expect(app._tieBar.follow).toHaveBeenCalledTimes(1);
		expect(app._tieBar.follow).toHaveBeenCalledWith("link1", { left: 40, top: 30 }, curve);
		// A line with no caption is followed by its stroke's middle, as `_tieAt` seats it.
		drawn.onEdge({ id: "link1", anchor: null, mid: { left: 45, top: 30 }, curve });
		expect(app._tieBar.follow).toHaveBeenLastCalledWith("link1", { left: 45, top: 30 }, curve);
		drawn.onGroup("g2", { name: { left: 1, top: 1 } });
		drawn.onGroup("g1", { name: { left: 50, top: 10 } });
		expect(app._groupBar.slideTo).toHaveBeenCalledTimes(1);
		expect(app._groupBar.slideTo).toHaveBeenCalledWith("g1", { left: 50, top: 10 });
		// No bar open, nothing to carry.
		app._tieBar.isOpen = false;
		app._groupBar.isOpen = false;
		app._paintForces();
		expect(drawn).toEqual({ onEdge: null, onGroup: null });
		// The stand-in bars are no more than the above, so not left for the repaint the stop makes.
		app._tieBar = null;
		app._groupBar = null;
		app._stopForces();
	});

	it("writes nothing on Keep when nobody has moved", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		expect(await app._keepForces()).toBe(false);
		expect(page.updates).toEqual([]);
		expect(app._forces).toBeNull();
	});

	it("puts everybody back, and writes nothing, when it is turned off", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		await app._moveNode("elena", { x: 44, y: 66 });
		tick(30);
		app._toggleForces();
		expect(app._forces).toBeNull();
		expect(page.updates).toEqual([]);
		expect(app._nodeAt("elena")).toEqual({ x: 20, y: 30 });
		expect(frames.length).toBeLessThanOrEqual(1);
	});

	it("stops, unkept, when the reader leaves the board", () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		app._leaveBoard();
		expect(app._forces).toBeNull();
		expect(page.updates).toEqual([]);
	});

	// ── REVIEW 2026-12-16: the edges of Arrange ──────────────────────────────
	stubNotifications();

	// An arrow key with forces on waits out its breath before it is put into them; stopped in that
	// breath, the timer went off afterwards and wrote the forces' spot for the whole table.
	it("never writes an arrow key's move made with forces on, however they are stopped", () => {
		for (const stop of [
			app => app._stopForces({ said: "stonetop.relmap.forces.putBack" }),
			app => app._toggleForces(),
			app => app._leaveBoard(),
		]) {
			const { entry, pages: [page] } = ONE_LIVING_BOARD();
			const { app, root } = windowFor(null, { entry, pageId: "p1" });
			root.children['[data-relmap-node="elena"]'] = el({ style: {} });
			app._commitNudge = vi.fn();
			app._toggleForces();
			app._nudgeNode("elena", { x: 21, y: 30 });
			expect(app._pendingNudge.size).toBe(1);
			stop(app);
			// The debounce's timer, going off after the stop.
			app._writeNudge();
			expect(page.updates).toEqual([]);
			expect(app._pendingNudge.size).toBe(0);
		}
	});

	it("keeps an arrow key's move still waiting, as part of the layout", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app, root } = windowFor(null, { entry, pageId: "p1" });
		root.children['[data-relmap-node="elena"]'] = el({ style: {} });
		app._commitNudge = vi.fn();
		app._toggleForces();
		app._nudgeNode("elena", { x: 44, y: 66 });
		expect(await app._keepForces()).toBe(true);
		expect(page.updates).toHaveLength(1);
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 44, y: 66 });
		expect(app._pendingNudge.size).toBe(0);
	});

	it("says one person moved, not one people", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app, live } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		await app._moveNode("elena", { x: 44, y: 66 });
		const kept = app._keepForces();
		expect(live.textContent).toBe("stonetop.relmap.forces.keptOne");
		expect(await kept).toBe(true);
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 44, y: 66 });
	});

	// Nothing the forces do is in the history, so the step on top is an older change to the table's map.
	it("takes nothing back while it runs, keys or buttons, and says why", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app, root, live } = windowFor(null, { entry, pageId: "p1" });
		const button = () => {
			const one = el({ dataset: {}, attrs: {} });
			one.setAttribute = (key, value) => { one.attrs[key] = value; };
			return one;
		};
		const undo = button();
		const redo = button();
		root.children["[data-relmap-action='undo']"] = undo;
		root.children["[data-relmap-action='redo']"] = redo;
		await app._moveNode("stefan", { x: 60, y: 60 });
		const written = page.updates.length;
		app._toggleForces();
		expect(undo.disabled).toBe(true);
		expect(redo.disabled).toBe(true);
		expect(undo.attrs["aria-label"]).toBe("stonetop.relmap.forces.noUndo");
		expect(await app._stepHistory("back")).toBe(false);
		expect(live.textContent).toBe("stonetop.relmap.forces.noUndo");
		expect(page.updates).toHaveLength(written);
		app._stopForces();
		expect(undo.disabled).toBe(false);
		expect(await app._stepHistory("back")).toBe(true);
		expect(readGraph(page).nodes.stefan).toMatchObject({ x: 70, y: 30 });
	});

	// Another reader's move, in the document but not yet in a repaint held back here, was carried off
	// by the web and then written over by Keep.
	it("leaves somebody another reader moved where they put them, repaint or no repaint", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		tick(20);
		await app._moveNode("elena", { x: 44, y: 66 });
		// The other reader's write, which this window has not repainted for.
		await page.update(nodePatch("stefan", { x: 90, y: 80 }));
		const before = page.updates.length;
		expect(await app._keepForces()).toBe(true);
		const keep = page.updates.slice(before);
		expect(keep).toHaveLength(1);
		expect(Object.keys(keep[0]).some(key => key.includes("stefan"))).toBe(false);
		expect(readGraph(page).nodes.stefan).toMatchObject({ x: 90, y: 80 });
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 44, y: 66 });
	});

	it("keeps the forces running, layout and all, when Keep cannot be written, and says so", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app, live } = windowFor(null, { entry, pageId: "p1" });
		const real = page.update.bind(page);
		let refuse = true;
		page.update = patch => {
			if (refuse) { refuse = false; return Promise.reject(new Error("refused")); }
			return real(patch);
		};
		app._toggleForces();
		const session = app._forces;
		await app._moveNode("elena", { x: 44, y: 66 });
		expect(await app._keepForces()).toBe(false);
		expect(app._forces).toBe(session);
		expect(app._nodeAt("elena")).toEqual({ x: 44, y: 66 });
		expect(live.textContent).toBe("stonetop.relmap.forces.keepFailed");
		expect(globalThis.ui.notifications.warn).toHaveBeenCalledWith("stonetop.relmap.forces.keepFailed");
		// Told once, in Keep's own words: not the generic failure (and its redraw) on top.
		expect(app.reportWriteFailure).not.toHaveBeenCalled();
		expect(await app._keepForces()).toBe(true);
		expect(readGraph(page).nodes.elena).toMatchObject({ x: 44, y: 66 });
		expect(app._forces).toBeNull();
	});

	it("does not bring stopped forces back when a Keep fails after the reader has moved on", async () => {
		const { entry, pages: [page] } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		let fail;
		page.update = () => new Promise((resolve, reject) => { fail = reject; });
		app._toggleForces();
		await app._moveNode("elena", { x: 44, y: 66 });
		const kept = app._keepForces();
		app._leaveBoard();
		fail(new Error("refused"));
		expect(await kept).toBe(false);
		expect(app._forces).toBeNull();
		// With no forces to come back to, the failure is still told, as any other failed write.
		expect(app.reportWriteFailure).toHaveBeenCalledTimes(1);
	});

	// Started from the moves on their way to the server and then fed the bare document, the forces read a
	// person dropped a breath before Arrange was pressed as moved by somebody else, and jumped them back.
	it("reads a move still on its way to the server the same at the start and on every repaint", () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._landingNudge.set("elena", { x: 40, y: 45 });
		app._toggleForces();
		app._feedForces();
		expect(app._forces.spotOf("elena")).toEqual({ x: 40, y: 45 });
		expect(app._forces.sim.nodes.get("elena").pinned).toBe(false);
		app._stopForces();
	});

	it("boxes the people where the forces show them, not where the last repaint drew them", async () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app } = windowFor(null, { entry, pageId: "p1" });
		app._toggleForces();
		await app._moveNode("elena", { x: 80, y: 80 });
		expect(app._nodesIn({ left: 75, top: 75, right: 85, bottom: 85 })).toEqual(["elena"]);
		expect(app._nodesIn({ left: 15, top: 25, right: 25, bottom: 35 })).toEqual([]);
		app._stopForces();
	});

	it("offers no group resize and no caption slide while it runs", () => {
		const { entry } = ONE_LIVING_BOARD();
		const { app, root } = windowFor(null, { entry, pageId: "p1" });
		const board = el();
		root.children[".stonetop-relmap"] = board;
		app._toggleForces();
		expect(board.classList.contains("is-forced")).toBe(true);
		expect(app._resizeUnder("g1", "se", { left: 50, top: 50 })).toBeNull();
		app._nudgeSeat("link1", { dx: 1, dy: 0, step: 0.05 });
		expect(app._pendingSeat.size).toBe(0);
		app._stopForces();
		expect(board.classList.contains("is-forced")).toBe(false);
	});
});

// REVIEW 2026-12-16 (Foundry v14 Pop out): a frame asked of the popped-out window that Pop back in then
// closed never came, and the one-frame latch never let another be asked for.
describe("the person bar's one frame, across a pop out", () => {
	/** A browser window whose frames are run by hand. */
	function frames() {
		const queue = new Map();
		let next = 1;
		return {
			requestAnimationFrame: fn => { queue.set(next, fn); return next++; },
			cancelAnimationFrame: id => queue.delete(id),
			step() { const due = [...queue.values()]; queue.clear(); due.forEach(fn => fn()); },
			get waiting() { return queue.size; },
		};
	}

	it("asks the window the board is in now, once, and gives up one waited for in a closed window", () => {
		const { app, root } = windowFor();
		app.sync = vi.fn();
		const popped = frames();
		const main = frames();
		root.ownerDocument.defaultView = popped;
		app._paintPersonDraft();
		app._paintPersonDraft();
		expect(popped.waiting).toBe(1);
		popped.closed = true;
		root.ownerDocument.defaultView = main;
		app._paintPersonDraft();
		expect(popped.waiting).toBe(0);
		expect(main.waiting).toBe(1);
		main.step();
		expect(app.sync).toHaveBeenCalledTimes(1);
	});
});

describe("saving a picture of the map", () => {
	beforeEach(() => { globalThis.game.i18n = TABLE; });

	const buttons = () => {
		const base = vi.spyOn(globalThis.Application.prototype, "_getHeaderButtons")
			.mockReturnValue([{ label: "Close", class: "close", icon: "fas fa-times", onclick() {} }]);
		try {
			return new RelationshipMapWindow(entryFor(TWO_PEOPLE), {})._getHeaderButtons();
		} finally {
			base.mockRestore();
		}
	};

	// It writes nothing to the map, so a reader who may only look is offered it too; and it sits in
	// front of Close, where the other press that belongs to this reader alone (Pop out) sits.
	it("is offered on the title bar, in front of Close", () => {
		const all = buttons();
		const classes = all.map(button => button.class);
		expect(classes.indexOf("stonetop-relmap-map-picture")).toBe(classes.indexOf("close") - 1);
		const picture = all.find(button => button.class === "stonetop-relmap-map-picture");
		expect(picture.label).toBe("Save picture");
		expect(picture.icon).toContain("fa-camera");
	});

	it("does nothing on a window with no board drawn", async () => {
		const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
		await expect(app._savePicture()).resolves.toBeUndefined();
		expect(app._picturing).toBeFalsy();
	});

	describe("while it is being made", () => {
		let was;
		beforeEach(() => {
			was = globalThis.ui;
			globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
		});
		afterEach(() => { globalThis.ui = was; });

		// A second press used to be swallowed without a word, which on a slow host read as a dead button.
		it("says so to a second press, and makes no second picture", async () => {
			const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
			app._picturing = true;
			app._boardEl = vi.fn();
			await app._savePicture();
			expect(globalThis.ui.notifications.info).toHaveBeenCalledWith(TABLE.localize("stonetop.relmap.window.pictureBusy"));
			expect(app._boardEl).not.toHaveBeenCalled();
		});

		// A minimised window's board is not laid out, and measured as "nobody on this map yet".
		it("opens a minimised window out before it takes the picture", async () => {
			const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
			app._minimized = true;
			app.maximize = vi.fn(async () => { app._minimized = false; });
			// A board with no document to stage it in: taken as nothing on it, which is all this needs.
			app._boardEl = () => ({});
			await app._savePicture();
			expect(app.maximize).toHaveBeenCalledTimes(1);
			expect(globalThis.ui.notifications.info).toHaveBeenCalledWith(TABLE.localize("stonetop.relmap.window.pictureEmpty"));
			expect(app._picturing).toBe(false);
		});
	});

	describe("cropped before it is saved", () => {
		let was;
		beforeEach(() => {
			was = globalThis.ui;
			globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
			cropper.asked.length = 0;
			cropper.answer = null;
			pictureSteps.shot = { blob: "png", width: 800, height: 600, missing: 0 };
			pictureSteps.saved.length = 0;
			pictureSteps.cropped.length = 0;
		});
		afterEach(() => {
			globalThis.ui = was;
			pictureSteps.shot = null;
		});

		const withBoard = () => {
			const app = new RelationshipMapWindow(entryFor(TWO_PEOPLE), {});
			app._boardEl = () => ({ ownerDocument: { defaultView: {} } });
			app._announce = vi.fn();
			return app;
		};

		it("shows the picture to crop, and saves the part chosen", async () => {
			const app = withBoard();
			cropper.answer = { x: 10, y: 20, width: 300, height: 200 };
			await app._savePicture();
			expect(cropper.asked).toHaveLength(1);
			expect(cropper.asked[0]).toMatchObject({ blob: "png", width: 800, height: 600 });
			expect(pictureSteps.cropped).toEqual([cropper.answer]);
			expect(pictureSteps.saved).toHaveLength(1);
			expect(pictureSteps.saved[0].blob).toBe("cut png");
			expect(pictureSteps.saved[0].name).toMatch(/\.png$/);
			expect(app._picturing).toBe(false);
			expect(app._pictureCrop).toBeNull();
		});

		it("saves nothing, and says nothing, when the crop is cancelled", async () => {
			const app = withBoard();
			cropper.answer = null;
			await app._savePicture();
			expect(pictureSteps.saved).toHaveLength(0);
			expect(app._announce).not.toHaveBeenCalled();
			expect(app._picturing).toBe(false);
		});

		// The gap shows in the crop, so it is explained there, saved or not.
		it("says what could not be put in as the crop opens, even if it is then cancelled", async () => {
			const app = withBoard();
			pictureSteps.shot.missing = 2;
			cropper.answer = null;
			await app._savePicture();
			expect(globalThis.ui.notifications.warn).toHaveBeenCalledWith(
				TABLE.format("stonetop.relmap.window.pictureMissing", { count: 2 }));
		});

		// A second press while the reader is cropping is not a second picture: it finds the first.
		it("brings the crop forward to a second press while it is open", async () => {
			const app = withBoard();
			const open = { bringToFront: vi.fn() };
			app._pictureCrop = open;
			await app._savePicture();
			expect(open.bringToFront).toHaveBeenCalledTimes(1);
			expect(cropper.asked).toHaveLength(0);
		});
	});
});

// Arrange keeps two linked people far enough apart for their line's words, and asks the window how wide
// each caption paints every time the board is repainted under it: measured once, and again only once
// the words, the line's size or the face have changed.
describe("RelationshipMapWindow: a caption's width for Arrange", () => {
	function measuring() {
		const { app } = windowFor();
		const asked = [];
		app._drawn = {
			captionFont: "normal 400 16px Signika",
			scales: { word: 1.5 },
			measure: (text, px) => { asked.push([text, px]); return text.length * 8 + (px || 16); },
		};
		return { app, asked };
	}

	it("measures the whole caption, at the line's own size times the Words dial", () => {
		const { app } = measuring();
		expect(app._captionWidth({ label: "Rivals" })).toBe(6 * 8 + 16);
		expect(app._captionWidth({ label: "Rivals", size: 20 })).toBe(6 * 8 + 30);
	});

	it("measures each caption once, and again only for new words, size or face", () => {
		const { app, asked } = measuring();
		for (let i = 0; i < 5; i++) app._captionWidth({ label: "Rivals" });
		expect(asked).toHaveLength(1);
		app._captionWidth({ label: "Old rivals" });
		app._captionWidth({ label: "Rivals", size: 20 });
		expect(asked).toHaveLength(3);
		app._drawn = { ...app._drawn, captionFont: "normal 400 18px Signika" };
		app._captionWidth({ label: "Rivals" });
		expect(asked).toHaveLength(4);
	});

	it("keeps nothing measured while the face is still on its way", () => {
		const { app, asked } = measuring();
		app._awaitingFonts = true;
		app._captionWidth({ label: "Rivals" });
		app._captionWidth({ label: "Rivals" });
		expect(asked).toHaveLength(2);
	});

	it("answers nothing for a line with no words, or a board not measured yet", () => {
		const { app, asked } = measuring();
		expect(app._captionWidth({ label: "" })).toBeNull();
		expect(app._captionWidth({})).toBeNull();
		expect(asked).toHaveLength(0);
		app._drawn = null;
		expect(app._captionWidth({ label: "Rivals" })).toBeNull();
	});
});

// Arrange lays the web out in what the window shows: the window's half of that is saying, in board pixels,
// what part of the board is in view, less the strip the Arrange bar floats over.
describe("RelationshipMapWindow: what the window shows, for Arrange", () => {
	function viewing({ bar = null } = {}) {
		const { app } = windowFor();
		app._surface = { scale: 0.5, offset: { x: -100, y: -50 }, viewSize: { width: 800, height: 600 } };
		app._root = { querySelector: sel => (sel === ".stonetop-relmap-forcebar" ? bar : null) };
		return app;
	}

	// 2026-12-21: asked before the bar was shown, the strip was a guess (52px). Arrange now shows its bar
	// first and asks after, so the strip is always measured.
	it("turns the window's edges into board pixels, below the strip the Arrange bar takes", () => {
		const app = viewing({ bar: { offsetTop: 8, offsetHeight: 40 } });
		expect(app._forcesView()).toEqual({ left: 200, top: (48 + 50) / 0.5, right: 1800, bottom: 1300 });
		// With no bar laid out, nothing is kept clear of it.
		expect(viewing()._forcesView().top).toBe(50 / 0.5);
	});

	it("says nothing before the surface has been measured", () => {
		const { app } = windowFor();
		expect(app._forcesView()).toBeNull();
		app._surface = { scale: 1, offset: { x: 0, y: 0 }, viewSize: { width: 0, height: 0 } };
		expect(app._forcesView()).toBeNull();
	});

	// 2026-12-20: every pan was told to Arrange once the board stopped, and the whole web set off for the
	// new view under a reader who had only dragged the board to look at the other side of it.
	it("leaves a running Arrange alone when the board is panned or zoomed, and carries the bars", () => {
		const app = viewing();
		const told = [];
		const placed = [];
		app._forces = { setView: view => told.push(view), feed: () => told.push("feed"), run: () => told.push("run") };
		app._tieBar = { place: () => placed.push("bar") };
		app._paintCaptionZoom = () => {};
		app._viewMoved(app._surface);
		app._surface = { ...app._surface, scale: 1, offset: { x: -900, y: -400 } };
		app._viewMoved(app._surface);
		expect(told).toEqual([]);
		expect(placed).toEqual(["bar", "bar"]);
	});

	// The reader's way to lay the web out again where they have panned to, since a pan no longer does.
	it("lays the web out in what the window shows now when the Pull is stepped", () => {
		const app = viewing();
		const told = [];
		app._forces = { setView: view => told.push(["view", view]), setPull: pull => told.push(["pull", pull]) };
		app._announce = () => {};
		app._surface = { ...app._surface, scale: 1, offset: { x: -900, y: -400 } };
		const stored = {};
		globalThis.game.settings = {
			get: (ns, key) => stored[key],
			set: (ns, key, value) => { stored[key] = value; return Promise.resolve(value); },
		};
		const was = getPull();
		app._stepPull(el({ dataset: { relmapStep: "1" } }));
		expect(getPull()).toBeGreaterThan(was);
		expect(told).toEqual([["view", app._forcesView()], ["pull", getPull()]]);
		app._stepPull(el({ dataset: { relmapStep: "0" } }));
	});

	it("keeps the view it has when the window has not been measured, and does nothing with Arrange off", () => {
		const { app } = windowFor();
		const told = [];
		app._forces = { setView: view => told.push(["view", view]), setPull: pull => told.push(["pull", pull]) };
		app._announce = () => {};
		app._stepPull(el({ dataset: { relmapStep: "1" } }));
		expect(told.map(([what]) => what)).toEqual(["pull"]);
		app._forces = null;
		expect(() => app._stepPull(el({ dataset: { relmapStep: "0" } }))).not.toThrow();
	});
});

// 2026-12-20: every repaint replaced each portrait with a new image, which paints nothing until it is
// decoded: the whole board flashed white for a frame, plainest as Arrange came to rest. The new markup is
// now built off the page and its portraits decoded before it goes in.
describe("RelationshipMapWindow: a repaint's portraits decoded before it goes in", () => {
	/**
	 * A stand-in document whose built markup holds `images`. With `ownClock`, the board's window has a
	 * clock of its own, whose timers are kept in `timers` for the test to fire.
	 */
	function documentWith(images, { ownClock = false } = {}) {
		const timers = [];
		const holder = { innerHTML: "", childNodes: [], querySelectorAll: () => images };
		const doc = { createElement: () => holder };
		if (ownClock) doc.defaultView = { setTimeout: fn => timers.push(fn), clearTimeout: () => {} };
		return { board: { ownerDocument: doc }, holder, timers };
	}

	it("waits for every portrait to decode, then hands back the markup", async () => {
		let decoded;
		const img = { decode: () => new Promise(resolve => { decoded = resolve; }) };
		const { board, holder } = documentWith([img]);
		let done = false;
		const ready = decodedMarkup(board, "<img>").then(out => { done = true; return out; });
		await Promise.resolve();
		expect(done).toBe(false);
		decoded();
		expect(await ready).toBe(holder);
		expect(holder.innerHTML).toBe("<img>");
	});

	it("waits no longer than its limit for a portrait that never arrives, and one that fails costs nothing", async () => {
		const never = { decode: () => new Promise(() => {}) };
		const broken = { decode: () => Promise.reject(new Error("gone")) };
		const { board, holder } = documentWith([never, broken]);
		vi.useFakeTimers();
		try {
			const ready = decodedMarkup(board, "<img><img>");
			await vi.advanceTimersByTimeAsync(250);
			expect(await ready).toBe(holder);
		} finally {
			vi.useRealTimers();
		}
	});

	it("builds nothing where there is no document to build it in", async () => {
		expect(await decodedMarkup({}, "<img>")).toBeNull();
	});

	// 2026-12-21: timed on the main window alone, a popped-out map's repaints waited on that window's
	// throttled timers while it was minimised; on the board's window alone, a closed pop-out never ended
	// the wait, and a weight dial press (which awaits the repaint) never finished. Either clock ends it.
	it("ends the wait on the board window's own clock, before the main window's comes", async () => {
		const never = { decode: () => new Promise(() => {}) };
		const { board, holder, timers } = documentWith([never], { ownClock: true });
		vi.useFakeTimers();
		try {
			const ready = decodedMarkup(board, "<img>");
			await Promise.resolve();
			expect(timers).toHaveLength(1);
			timers[0]();
			expect(await ready).toBe(holder);
		} finally {
			vi.useRealTimers();
		}
	});

	it("ends the wait on the main window's clock where the board's window has none left", async () => {
		const never = { decode: () => new Promise(() => {}) };
		const { board, holder } = documentWith([never], { ownClock: true });
		board.ownerDocument.defaultView.setTimeout = () => { throw new Error("window closed"); };
		vi.useFakeTimers();
		try {
			const ready = decodedMarkup(board, "<img>");
			await vi.advanceTimersByTimeAsync(250);
			expect(await ready).toBe(holder);
		} finally {
			vi.useRealTimers();
		}
	});

	/** An image as far as the swap reads one: its attributes, and where it was put. */
	class FakeImg {
		constructor(attrs) { this.attrs = { ...attrs }; this.replacedBy = null; }
		get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
		getAttribute(name) { return this.attrs[name] ?? null; }
		hasAttribute(name) { return name in this.attrs; }
		setAttribute(name, value) { this.attrs[name] = String(value); }
		removeAttribute(name) { delete this.attrs[name]; }
		replaceWith(other) { this.replacedBy = other; }
		decode() { return new Promise(() => {}); }
	}

	// A repaint that only moves people waits on nothing: every picture in it is on the board already.
	it("waits only for a picture the board is not showing yet", async () => {
		const showing = new FakeImg({ src: "a.webp" });
		const { board, holder } = documentWith([new FakeImg({ src: "a.webp" })]);
		board.querySelectorAll = () => [showing];
		expect(await decodedMarkup(board, "<img>")).toBe(holder);
	});

	// One old image can stand in for only one new copy, so a picture shown once and now wanted twice
	// (two people on the default portrait) has a second copy that must be waited for.
	it("waits for a second copy of a picture the board shows only once", async () => {
		const showing = new FakeImg({ src: "a.webp" });
		const { board, holder, timers } = documentWith(
			[new FakeImg({ src: "a.webp" }), new FakeImg({ src: "a.webp" })], { ownClock: true });
		board.querySelectorAll = () => [showing];
		let done = false;
		const ready = decodedMarkup(board, "<img><img>").then(out => { done = true; return out; });
		await Promise.resolve();
		await Promise.resolve();
		expect(done).toBe(false);
		timers.forEach(fn => fn());
		expect(await ready).toBe(holder);
	});

	it("puts the image already showing a picture in place of its new copy, wearing the new one's attributes", () => {
		const old = new FakeImg({ src: "a.webp", class: "stonetop-relmap-face", "data-gone": "1" });
		const elsewhere = new FakeImg({ src: "b.webp" });
		const again = new FakeImg({ src: "a.webp", class: "stonetop-relmap-face is-lit", alt: "Ann" });
		const fresh = new FakeImg({ src: "c.webp" });
		const set = vi.spyOn(old, "setAttribute");
		keepPortraits({ querySelectorAll: () => [old, elsewhere] }, { querySelectorAll: () => [again, fresh] });
		expect(again.replacedBy).toBe(old);
		expect(old.attrs).toEqual({ src: "a.webp", class: "stonetop-relmap-face is-lit", alt: "Ann" });
		// Its address is not written again, which could fetch it again.
		expect(set.mock.calls.map(([name]) => name)).not.toContain("src");
		expect(fresh.replacedBy).toBeNull();
	});

	// A portrait that failed to load once, handed on, is never asked for its picture again: it goes in
	// as a new image that fetches it afresh, and is waited for like any picture new to the board.
	it("a portrait that failed to load is never handed on, and its picture is waited for anew", async () => {
		const broken = Object.assign(new FakeImg({ src: "a.webp" }), { complete: true, naturalWidth: 0 });
		const again = new FakeImg({ src: "a.webp" });
		keepPortraits({ querySelectorAll: () => [broken] }, { querySelectorAll: () => [again] });
		expect(again.replacedBy).toBeNull();
		const { board, holder, timers } = documentWith([new FakeImg({ src: "a.webp" })], { ownClock: true });
		board.querySelectorAll = () => [broken];
		let done = false;
		const ready = decodedMarkup(board, "<img>").then(out => { done = true; return out; });
		await Promise.resolve();
		await Promise.resolve();
		expect(done).toBe(false);
		timers.forEach(fn => fn());
		expect(await ready).toBe(holder);
	});

	it("drops a repaint overtaken by a newer one, so an older board is never put back", async () => {
		const { app, board } = windowFor(TWO_PEOPLE);
		app._groupBar = { refresh: vi.fn(), selectionChanged: vi.fn(), close: vi.fn() };
		app._tieBar = { refresh: vi.fn(), close: vi.fn() };
		const renders = [];
		app._renderBoard = () => new Promise(resolve => renders.push(resolve));
		const older = app._repaintBoard();
		const newer = app._repaintBoard();
		await Promise.resolve();
		renders[1]("NEW");
		await newer;
		renders[0]("OLD");
		await older;
		expect(board.innerHTML).toBe("NEW");
	});
});
