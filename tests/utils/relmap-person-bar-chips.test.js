// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import Handlebars from "handlebars";
import {
	CHIP_ICON_COLUMNS, CHIP_IMAGE_PAUSE_MS, CHIP_IMAGE_PROBE_MS, DRAFT_CHIP_ID, RelmapPersonBar, imageIsOpaque,
} from "../../module/utils/relmap-person-bar.js";
import { closeSuggestionMenu } from "../../module/utils/suggestion-menu.js";
import { RELMAP_CHIP_ICONS, RELMAP_INKS } from "../../module/relmap/relmap-store.js";

// THE PERSON BAR'S CHIPS ("Dead", "Noble"): the row of chips a person wears, Add chip's menu, and the
// form that makes or changes a chip. Drawn from the window template itself, so the markup under test
// is the markup that ships. The label field's half is relmap-person-bar.test.js's.

const ROOT = path.resolve(import.meta.dirname, "../..");
const WINDOW = fs.readFileSync(path.join(ROOT, "templates/dialogs/relationship-map.hbs"), "utf8");

const CONTEXT = {
	canEdit: true,
	inks: RELMAP_INKS.map(key => ({ key, name: key })),
	personBar: {
		label: "Label under the name", placeholder: "e.g. Iron Knight", maxLength: 80,
		chips: {
			add: "Add chip", newChip: "New chip…", menuHeading: "Chips",
			edit: "Change the chip {chip}", off: "Take {chip} off",
			name: "Chip name", namePlaceholder: "e.g. Noble", nameMax: 24,
			colour: "Chip colour", colourOwn: "A colour of your own", icon: "Chip icon", preview: "How it looks",
			save: "Save", cancel: "Cancel", delete: "Delete this chip",
			icons: [{ key: "", glyph: "fa-ban", name: "No icon" }, ...RELMAP_CHIP_ICONS.map(key => ({ key, glyph: key, name: key }))],
			image: "Your own icon", imagePlaceholder: "Or your own", browse: "Choose an image", canBrowse: true,
		},
	},
};

const DEAD = { id: "dead", name: "Dead", icon: "fa-skull", ink: "crimson" };
const NOBLE = { id: "c1", name: "Noble", icon: "fa-crown", ink: "#336699" };

let state, handlers, bar, el;
const $ = sel => el.querySelector(sel);
const $$ = sel => [...el.querySelectorAll(sel)];
const menu = () => document.querySelector(".stonetop-suggestion-menu");
/** The bar's change as it was last shown on the board. */
const shown = () => handlers.onPreview.mock.calls.at(-1)?.[1];
const change = ({ fields = {}, wear = [], off = [], defs = {}, drop = [] } = {}) => ({ fields, wear, off, defs, drop });
const press = sel => $(sel).click();
const keydown = (target, key) => {
	const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
	target.dispatchEvent(ev);
	return ev;
};

beforeEach(() => {
	globalThis.foundry ??= {};
	foundry.utils ??= {};
	foundry.utils.escapeHTML ??= s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
	document.body.innerHTML = Handlebars.compile(WINDOW)(CONTEXT);
	el = document.querySelector(".stonetop-relmap-personbar");
	// Simon wears Dead as stored; `chips` is what the board paints on him, `boardChips` what it has.
	state = { node: { name: "Simon", subtitle: "", chips: { dead: true } }, chips: [DEAD], boardChips: ["dead", "c1"] };
	handlers = {
		surface: () => ({
			painted: () => ({ width: 1000, height: 800 }), offset: { x: 0, y: 0 }, viewSize: { width: 1000, height: 800 },
		}),
		personAt: vi.fn(id => (id === "n1" ? {
			node: state.node, at: { left: 50, top: 50 }, chips: state.chips, boardChips: state.boardChips,
		} : null)),
		onSave: vi.fn(() => Promise.resolve(true)),
		onPreview: vi.fn(),
		library: vi.fn(() => [DEAD, NOBLE]),
		onNewChip: vi.fn(def => ({ id: "new1", ...def })),
		onDropChip: vi.fn(() => Promise.resolve(true)),
		onNeedName: vi.fn(),
		onNudged: vi.fn(),
		onBrowseImage: vi.fn(),
		onBadImage: vi.fn(),
	};
	bar = new RelmapPersonBar(document.body, handlers);
	el = document.querySelector(".stonetop-relmap-personbar");
});
afterEach(() => { closeSuggestionMenu(); bar.destroy(); });

describe("the chips a person wears", () => {
	it("shows each as a pill to press, with an x to take it off, named for a screen reader", () => {
		bar.open("n1");
		const pill = $(".stonetop-relmap-personbar-worn button.stonetop-relmap-chip");
		expect(pill.dataset.relmapPbar).toBe("chipedit");
		expect(pill.getAttribute("aria-label")).toBe("Change the chip Dead");
		expect(pill.querySelector("i").className).toBe("fas fa-skull");
		const off = $(".stonetop-relmap-personbar-chipoff");
		expect(off.getAttribute("aria-label")).toBe("Take Dead off");
		expect($(".stonetop-relmap-personbar-worn").hidden).toBe(false);
	});

	it("hides the row for somebody wearing none", () => {
		state.chips = [];
		bar.open("n1");
		expect($(".stonetop-relmap-personbar-worn").hidden).toBe(true);
	});

	it("takes a chip off with its x, on the board at once, and hands the focus to Add chip", () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-chipoff");
		expect(shown()).toEqual(change({ off: ["dead"] }));
		expect(handlers.onSave).not.toHaveBeenCalled();
		expect(document.activeElement).toBe($("[data-relmap-pbar='chipadd']"));
	});

	it("writes the chips put on and taken off with the label, in one Save", () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-chipoff");
		press("[data-relmap-pbar='chipadd']");
		menu().querySelectorAll('[role="menuitem"]')[2].click();
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).toHaveBeenCalledTimes(1);
		expect(handlers.onSave).toHaveBeenCalledWith("n1", change({ wear: [NOBLE], off: ["dead"] }));
	});

	it("puts a chip taken off back on, and lets go of one put on and taken off again", () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-chipoff");
		// The board repainted with Dead off him, as the window does on the change.
		state.chips = [];
		bar.refresh();
		press("[data-relmap-pbar='chipadd']");
		menu().querySelectorAll('[role="menuitem"]')[1].click();
		expect(shown()).toBeNull();
		press("[data-relmap-pbar='chipadd']");
		menu().querySelectorAll('[role="menuitem"]')[2].click();
		expect(shown()).toEqual(change({ wear: [NOBLE] }));
		state.chips = [NOBLE];
		bar.refresh();
		press(".stonetop-relmap-personbar-chipoff");
		expect(shown()).toBeNull();
	});

	it("takes every chip change off the board when the bar is closed without Save", () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-chipoff");
		bar.close();
		expect(shown()).toBeNull();
		expect(handlers.onSave).not.toHaveBeenCalled();
		bar.open("n1");
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).not.toHaveBeenCalled();
	});

	it("repaints the row when the board changes under it, and only then", () => {
		bar.open("n1");
		const before = $(".stonetop-relmap-personbar-worn button");
		bar.refresh();
		expect($(".stonetop-relmap-personbar-worn button")).toBe(before);
		state.chips = [DEAD, NOBLE];
		bar.refresh();
		expect($$(".stonetop-relmap-personbar-worn button.stonetop-relmap-chip")).toHaveLength(2);
	});
});

describe("Add chip", () => {
	it("drops a menu led by New chip, with every chip there is and the worn ones marked", () => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		const rows = [...menu().querySelectorAll('[role="menuitem"]')];
		expect(rows.map(row => row.querySelector(".stonetop-autocomplete-value").textContent)).toEqual(["New chip…", "Dead", "Noble"]);
		expect(rows[1].getAttribute("aria-disabled")).toBe("true");
		expect(rows[2].querySelector(".stonetop-suggestion-menu-icon").className).toContain("stonetop-relmap-ink--custom");
		expect(rows[2].querySelector(".stonetop-suggestion-menu-icon").getAttribute("style")).toBe("--relmap-ink-raw:#336699");
	});

	it("follows its button when a box holding it scrolls, once a frame, and not for other scrollers", async () => {
		bar.open("n1");
		const button = $("[data-relmap-pbar='chipadd']");
		press("[data-relmap-pbar='chipadd']");
		const measured = vi.spyOn(button, "getBoundingClientRect");
		const elsewhere = document.createElement("div");
		document.body.appendChild(elsewhere);
		const frame = () => new Promise(done => setTimeout(done, 40));
		elsewhere.dispatchEvent(new Event("scroll"));
		await frame();
		expect(measured).not.toHaveBeenCalled();
		el.dispatchEvent(new Event("scroll"));
		el.dispatchEvent(new Event("scroll"));
		expect(measured).not.toHaveBeenCalled();
		await frame();
		expect(measured).toHaveBeenCalledTimes(1);
	});

	it("says which chips are already on them", () => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		const rows = [...menu().querySelectorAll('[role="menuitem"]')];
		expect(rows[1].querySelector(".stonetop-autocomplete-hint")?.textContent).toBeTruthy();
		expect(rows[2].querySelector(".stonetop-autocomplete-hint")).toBeNull();
	});

	it("puts a chip from the menu on the person, on the board at once", () => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		menu().querySelectorAll('[role="menuitem"]')[2].click();
		expect(shown()).toEqual(change({ wear: [NOBLE] }));
		expect(handlers.onSave).not.toHaveBeenCalled();
	});

	it("goes when the bar does", () => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		bar.close();
		expect(menu()).toBeNull();
	});
});

describe("the chip form", () => {
	const openNew = () => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		menu().querySelector('[role="menuitem"]').click();
	};

	it("opens empty from New chip, with the caret in the name and no Delete", () => {
		openNew();
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
		expect(document.activeElement).toBe($("[data-relmap-pbar='chipname']"));
		expect($("[data-relmap-pbar='chipdrop']").hidden).toBe(true);
		expect($("[data-relmap-pbar='chipink'][data-relmap-pbar-value='slate']").getAttribute("aria-checked")).toBe("true");
		expect($("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='']").getAttribute("aria-checked")).toBe("true");
	});

	it("keeps a new chip with the colour and icon chosen, and puts the form away", () => {
		openNew();
		$("[data-relmap-pbar='chipname']").value = "  Noble  ";
		press("[data-relmap-pbar='chipink'][data-relmap-pbar-value='ochre']");
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-crown']");
		expect($(".stonetop-relmap-chipform-preview").innerHTML).toContain("fa-crown");
		// The press lights the one chosen, and only it.
		const lit = what => $$(`[data-relmap-pbar='${what}'][aria-checked='true']`).map(b => b.dataset.relmapPbarValue);
		expect(lit("chipicon")).toEqual(["fa-crown"]);
		expect(lit("chipink")).toEqual(["ochre"]);
		press("[data-relmap-pbar='chipsave']");
		expect(handlers.onNewChip).toHaveBeenCalledWith({ name: "Noble", icon: "fa-crown", ink: "ochre" });
		expect(shown()).toEqual(change({ wear: [{ id: "new1", name: "Noble", icon: "fa-crown", ink: "ochre" }] }));
		expect(handlers.onSave).not.toHaveBeenCalled();
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
	});

	// THE FORM SHOWS ON THE BOARD AS IT IS FILLED IN, before its own Save.
	it("shows a new chip on the board as it is named and coloured, and takes it off on Cancel", async () => {
		openNew();
		expect(shown() ?? null).toBeNull();
		const name = $("[data-relmap-pbar='chipname']");
		name.value = "Outcast";
		name.dispatchEvent(new Event("input"));
		// The name, like the label, is shown once typing pauses.
		await vi.waitFor(() => expect(shown()).toEqual(change({ wear: [{ id: DRAFT_CHIP_ID, name: "Outcast", icon: "", ink: "slate" }] })));
		press("[data-relmap-pbar='chipink'][data-relmap-pbar-value='ochre']");
		expect(shown().wear[0].ink).toBe("ochre");
		press("[data-relmap-pbar='chipcancel']");
		expect(shown()).toBeNull();
	});

	it("shows a worn chip changed as it is changed, and puts it back on Escape", () => {
		state.chips = [DEAD, NOBLE];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-ghost']");
		expect(shown()).toEqual(change({ defs: { c1: { name: "Noble", icon: "fa-ghost", ink: "#336699" } } }));
		keydown($("[data-relmap-pbar='chipname']"), "Escape");
		expect(shown()).toBeNull();
		expect(el.hidden).toBe(false);
	});

	it("keeps on Enter in the name, and says so when there is no name", () => {
		openNew();
		keydown($("[data-relmap-pbar='chipname']"), "Enter");
		expect(handlers.onNeedName).toHaveBeenCalled();
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		$("[data-relmap-pbar='chipname']").value = "Outcast";
		keydown($("[data-relmap-pbar='chipname']"), "Enter");
		expect(handlers.onNewChip).toHaveBeenCalledWith({ name: "Outcast", icon: "", ink: "slate" });
	});

	it("opens on a worn chip as it is, with Delete, and changes that chip", () => {
		state.chips = [DEAD, NOBLE];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		expect($("[data-relmap-pbar='chipname']").value).toBe("Noble");
		expect($("[data-relmap-pbar='chipdrop']").hidden).toBe(false);
		// A colour of its own shows in the picker and lights none of the eight.
		expect($("[data-relmap-pbar='chiphex']").hidden).toBe(false);
		expect($$("[data-relmap-pbar='chipink'][aria-checked='true']")).toHaveLength(0);
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-ghost']");
		press("[data-relmap-pbar='chipsave']");
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).toHaveBeenCalledWith("n1", change({ defs: { c1: { name: "Noble", icon: "fa-ghost", ink: "#336699" } } }));
	});

	// A chip put on in this bar is not on the board until Save, so there is nothing there to delete.
	it("offers no Delete on a chip this board does not have yet", () => {
		state.boardChips = ["dead"];
		state.chips = [DEAD, NOBLE];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		expect($("[data-relmap-pbar='chipdrop']").hidden).toBe(true);
	});

	// ⚠ THE BAR'S OWN SAVE, AT THE FOOT, WITH THE FORM STILL OPEN: it keeps the chip as the form's Save
	// would, with the label. It used to put the bar away and the chip went with the form.
	it("saves the chip in the open form with the label, when the bar's own Save is pressed", () => {
		openNew();
		$("[data-relmap-pbar='chipname']").value = "Outcast";
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-crown']");
		$("[data-relmap-pbar='subtitle']").value = "Exile";
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).toHaveBeenCalledTimes(1);
		expect(handlers.onSave).toHaveBeenCalledWith("n1", change({
			fields: { subtitle: "Exile" },
			wear: [{ id: "new1", name: "Outcast", icon: "fa-crown", ink: "slate" }],
		}));
		expect(el.hidden).toBe(true);
	});

	it("lets a new chip that was never named go, and still saves the label", () => {
		openNew();
		$("[data-relmap-pbar='subtitle']").value = "Exile";
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).toHaveBeenCalledWith("n1", change({ fields: { subtitle: "Exile" } }));
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		expect(handlers.onNeedName).not.toHaveBeenCalled();
		expect(el.hidden).toBe(true);
	});

	it("saves nothing, and stays open, while a worn chip's name has been rubbed out", () => {
		state.chips = [DEAD, NOBLE];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		$("[data-relmap-pbar='chipname']").value = "  ";
		$("[data-relmap-pbar='subtitle']").value = "Exile";
		press("[data-relmap-pbar='save']");
		expect(handlers.onNeedName).toHaveBeenCalled();
		expect(handlers.onSave).not.toHaveBeenCalled();
		expect(el.hidden).toBe(false);
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
	});

	it("asks to delete a chip, and stays open if the reader thinks better of it", async () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='dead']");
		handlers.onDropChip.mockResolvedValueOnce(false);
		press("[data-relmap-pbar='chipdrop']");
		await Promise.resolve();
		expect(handlers.onDropChip).toHaveBeenCalledWith("dead");
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
		expect(shown() ?? null).toBeNull();
	});

	// A DELETE IS SHOWN AT ONCE AND DONE ON SAVE, like everything else on the bar.
	it("shows a chip deleted, deletes it on Save, and not when the bar is let go", async () => {
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='dead']");
		press("[data-relmap-pbar='chipdrop']");
		await vi.waitFor(() => expect(shown()).toEqual(change({ drop: ["dead"] })));
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
		// Not offered again from Add chip while it is going.
		press("[data-relmap-pbar='chipadd']");
		const offered = [...menu().querySelectorAll('[role="menuitem"]')].map(row => row.textContent);
		expect(offered.some(text => text.includes("Dead"))).toBe(false);
		closeSuggestionMenu();
		bar.close();
		expect(shown()).toBeNull();
		expect(handlers.onSave).not.toHaveBeenCalled();

		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='dead']");
		press("[data-relmap-pbar='chipdrop']");
		await vi.waitFor(() => expect(shown()).toEqual(change({ drop: ["dead"] })));
		press("[data-relmap-pbar='save']");
		expect(handlers.onSave).toHaveBeenCalledWith("n1", change({ drop: ["dead"] }));
	});

	it("steps back one thing per Escape: the form, then the bar", () => {
		openNew();
		keydown($("[data-relmap-pbar='chipname']"), "Escape");
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
		expect(el.hidden).toBe(false);
		keydown($("[data-relmap-pbar='chipadd']"), "Escape");
		expect(el.hidden).toBe(true);
	});

	it("lets Enter press a button on the bar rather than closing it", () => {
		bar.open("n1");
		const ev = keydown($("[data-relmap-pbar='chipadd']"), "Enter");
		expect(ev.defaultPrevented).toBe(false);
		expect(el.hidden).toBe(false);
	});

	it("walks the icon grid with the arrows, a row at a time up and down", () => {
		openNew();
		const icons = $$("[data-relmap-pbar='chipicon']");
		icons[0].focus();
		keydown(icons[0], "ArrowDown");
		expect(document.activeElement).toBe(icons[CHIP_ICON_COLUMNS]);
		keydown(icons[CHIP_ICON_COLUMNS], "ArrowRight");
		expect(document.activeElement).toBe(icons[CHIP_ICON_COLUMNS + 1]);
	});

	it("is put away when the bar opens on somebody else", () => {
		openNew();
		bar.open("n1");
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
		bar.close();
		bar.open("n1");
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
	});
});

// AN ICON OF THE TABLE'S OWN (a clan's sigil): a path typed, pasted or chosen in core's file browser, held
// in the chip's `icon` in place of a glyph. The grid and the path box are one choice between them.
describe("a chip's own image", () => {
	const OAK = "worlds/w/sigils/oak.webp";
	const path = () => $("[data-relmap-pbar='chipimage']");
	const lit = () => $$("[data-relmap-pbar='chipicon'][aria-checked='true']").map(b => b.dataset.relmapPbarValue);
	/** Pasted into the box, which is taken at once. */
	const type = value => {
		path().value = value;
		const ev = new Event("input");
		Object.defineProperty(ev, "inputType", { value: "insertFromPaste" });
		path().dispatchEvent(ev);
	};
	/** Typed key by key, which is taken after a pause. */
	const typeKeys = value => {
		for (let i = 1; i <= value.length; i++) {
			path().value = value.slice(0, i);
			const ev = new Event("input");
			Object.defineProperty(ev, "inputType", { value: "insertText" });
			path().dispatchEvent(ev);
		}
	};
	// THE IMAGES FETCHED to see that they load: each one the bar makes, loaded or failed by hand.
	let images;
	class FakeImage {
		constructor() {
			this.naturalWidth = 0;
			this.naturalHeight = 0;
			images.push(this);
		}
	}
	const fetched = () => images.map(img => img.src);
	const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
	const loads = async (src, ok = true) => {
		const img = images.findLast(one => one.src === src);
		if (ok) img.onload(); else img.onerror();
		await settle();
	};
	beforeEach(() => {
		images = [];
		vi.stubGlobal("Image", FakeImage);
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});
	const openNew = name => {
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		menu().querySelector('[role="menuitem"]').click();
		$("[data-relmap-pbar='chipname']").value = name;
	};
	const rebuild = context => {
		bar.destroy();
		if (context) document.body.innerHTML = Handlebars.compile(WINDOW)(context);
		bar = new RelmapPersonBar(document.body, handlers);
		el = document.querySelector(".stonetop-relmap-personbar");
	};

	it("is taken as soon as one is pasted, lighting nothing in the grid, and kept on Save once it loads", async () => {
		openNew("Oak Clan");
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-crown']");
		type(OAK);
		expect(lit()).toEqual([]);
		const img = $(".stonetop-relmap-chipform-preview .stonetop-relmap-chip-img");
		expect(img.getAttribute("style")).toContain(`mask-image:url("${OAK}")`);
		expect(fetched()).toEqual([OAK]);
		expect(images[0].crossOrigin).toBe("anonymous");
		// Saved at once, before the fetch has come back: Save waits for it.
		press("[data-relmap-pbar='chipsave']");
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		await loads(OAK);
		expect(handlers.onNewChip).toHaveBeenCalledWith({ name: "Oak Clan", icon: OAK, ink: "slate" });
		expect(handlers.onBadImage).not.toHaveBeenCalled();
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
	});

	it("will not Save an image that does not load, pasted and saved with one Enter, and says so once", async () => {
		openNew("Oak Clan");
		type(OAK);
		keydown(path(), "Enter");
		keydown(path(), "Enter");
		await loads(OAK, false);
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
		expect(path().getAttribute("aria-invalid")).toBe("true");
		expect(handlers.onBadImage.mock.calls).toEqual([["missing"]]);
		// Saved again, it is fetched again (the file may have been put right), and kept when it loads.
		press("[data-relmap-pbar='chipsave']");
		expect(fetched()).toEqual([OAK, OAK]);
		await loads(OAK);
		expect(handlers.onNewChip).toHaveBeenCalledTimes(1);
		expect(handlers.onBadImage).toHaveBeenCalledTimes(1);
	});

	it("gives up on an image that never answers, as one that does not load", async () => {
		vi.useFakeTimers();
		openNew("Oak Clan");
		type(OAK);
		press("[data-relmap-pbar='chipsave']");
		await vi.advanceTimersByTimeAsync(CHIP_IMAGE_PROBE_MS);
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		expect(handlers.onBadImage).toHaveBeenCalledWith("missing");
	});

	it("holds the bar's own Save back with the form's, and saves nothing for an image that will not load", async () => {
		openNew("Oak Clan");
		type(OAK);
		press("[data-relmap-pbar='save']");
		await loads(OAK, false);
		expect(handlers.onSave).not.toHaveBeenCalled();
		expect($(".stonetop-relmap-chipform").hidden).toBe(false);
		expect(bar.isOpen).toBe(true);
	});

	it("waits for a pause in typing before it takes a path, fetches it, or says anything", () => {
		vi.useFakeTimers();
		openNew("Oak Clan");
		typeKeys("worlds/w/sigil.png.webp");
		expect(fetched()).toEqual([]);
		expect($(".stonetop-relmap-chipform-preview .stonetop-relmap-chip-img")).toBeNull();
		vi.advanceTimersByTime(CHIP_IMAGE_PAUSE_MS);
		// The whole path, and none of the images its first part named on the way.
		expect(fetched()).toEqual(["worlds/w/sigil.png.webp"]);
		expect($(".stonetop-relmap-chipform-preview .stonetop-relmap-chip-img").getAttribute("style")).toContain("sigil.png.webp");
		// Typed past `.png?v=3`, one fetch for the lot.
		typeKeys("worlds/w/x.png?v=3");
		vi.advanceTimersByTime(CHIP_IMAGE_PAUSE_MS);
		expect(fetched()).toEqual(["worlds/w/sigil.png.webp", "worlds/w/x.png?v=3"]);
		expect(handlers.onBadImage).not.toHaveBeenCalled();
	});

	it("fetches the same path again when it is entered again, and lets the outline go once it loads", async () => {
		openNew("Oak Clan");
		type(OAK);
		await loads(OAK, false);
		expect(path().getAttribute("aria-invalid")).toBe("true");
		type(OAK);
		expect(fetched()).toEqual([OAK, OAK]);
		await loads(OAK);
		expect(path().hasAttribute("aria-invalid")).toBe(false);
	});

	it("fetches a chip's image again when its form opens, and flags one gone since, without holding up Save", async () => {
		state.chips = [DEAD, { ...NOBLE, icon: OAK }];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		expect(fetched()).toEqual([OAK]);
		await loads(OAK, false);
		expect(path().getAttribute("aria-invalid")).toBe("true");
		expect(handlers.onBadImage).toHaveBeenCalledWith("missing");
		// The image it already wore is no new choice: a rename goes through.
		$("[data-relmap-pbar='chipname']").value = "Nobles";
		press("[data-relmap-pbar='chipsave']");
		expect(shown().defs).toEqual({ c1: { name: "Nobles", icon: OAK, ink: "#336699" } });
		expect($(".stonetop-relmap-chipform").hidden).toBe(true);
	});

	it("warns, without refusing, about an image with no clear pixel, which would draw as a solid block", async () => {
		const real = document.createElement.bind(document);
		const canvas = { getContext: () => ({
			drawImage: () => {},
			getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
		}) };
		vi.spyOn(document, "createElement").mockImplementation(tag => (tag === "canvas" ? canvas : real(tag)));
		openNew("Oak Clan");
		type("worlds/w/oak.jpg");
		Object.assign(images[0], { naturalWidth: 64, naturalHeight: 64 });
		press("[data-relmap-pbar='chipsave']");
		await loads("worlds/w/oak.jpg");
		expect(handlers.onBadImage.mock.calls).toEqual([["opaque"]]);
		expect(path().hasAttribute("aria-invalid")).toBe(false);
		expect(handlers.onNewChip).toHaveBeenCalledWith({ name: "Oak Clan", icon: "worlds/w/oak.jpg", ink: "slate" });
	});

	it("keeps a path in the form every player can fetch, and shows it so once it is pasted", () => {
		openNew("Oak Clan");
		type("/worlds/w/sigil#2.png");
		expect(path().value).toBe("worlds/w/sigil%232.png");
		expect(shown().wear[0].icon).toBe("worlds/w/sigil%232.png");
		type("\"worlds/w/oak.webp\"");
		expect(shown().wear[0].icon).toBe("worlds/w/oak.webp");
	});

	it("says what is wrong with a path that is no image", () => {
		openNew("Oak Clan");
		for (const [typed, why] of [
			["C:\\Users\\me\\sigil.png", "local"],
			["worlds\\w\\sigil.png", "slashes"],
			["http://localhost:8080/sigil.png", "local"],
			[`worlds/${"x".repeat(400)}.png`, "long"],
			["worlds/w/sigil.txt", "type"],
		]) {
			type(typed);
			path().dispatchEvent(new Event("change"));
			expect([typed, handlers.onBadImage.mock.calls.at(-1)?.[0]]).toEqual([typed, why]);
		}
		// A long one is not cut short in the box.
		expect(path().hasAttribute("maxlength")).toBe(false);
	});

	it("gives way to a glyph chosen after it, which empties the box, and emptying the box takes it off", () => {
		openNew("Oak Clan");
		type(OAK);
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-ghost']");
		expect(path().value).toBe("");
		expect(lit()).toEqual(["fa-ghost"]);
		type(OAK);
		type("");
		expect(lit()).toEqual([""]);
		expect($(".stonetop-relmap-chipform-preview .stonetop-relmap-chip-img")).toBeNull();
	});

	it("opens in the box when a chip wearing one is opened", () => {
		state.chips = [DEAD, { ...NOBLE, icon: OAK }];
		bar.open("n1");
		press(".stonetop-relmap-personbar-worn button[data-relmap-pbar-value='c1']");
		expect(path().value).toBe(OAK);
		expect(lit()).toEqual([]);
		press("[data-relmap-pbar='chipicon'][data-relmap-pbar-value='fa-crown']");
		expect(shown()).toEqual(change({ defs: { c1: { name: "Noble", icon: "fa-crown", ink: "#336699" } } }));
	});

	it("says a path that names no image is wrong when the reader moves on, and will not Save past it", () => {
		openNew("Oak Clan");
		type("worlds/w/sigils/oak");
		expect(handlers.onBadImage).not.toHaveBeenCalled();
		path().dispatchEvent(new Event("change"));
		expect(path().getAttribute("aria-invalid")).toBe("true");
		expect(handlers.onBadImage).toHaveBeenCalledWith("type");
		press("[data-relmap-pbar='chipsave']");
		expect(handlers.onNewChip).not.toHaveBeenCalled();
		// Said once, not again by the Save it stopped.
		expect(handlers.onBadImage).toHaveBeenCalledTimes(1);
		expect(document.activeElement).toBe(path());
		type(OAK);
		expect(path().hasAttribute("aria-invalid")).toBe(false);
	});

	it("takes what the file browser hands back as if typed, for the chip the browser was opened on", () => {
		openNew("Oak Clan");
		press("[data-relmap-pbar='chipbrowse']");
		expect(handlers.onBrowseImage).toHaveBeenCalledWith("", expect.any(Function));
		handlers.onBrowseImage.mock.calls[0][1](OAK);
		expect(path().value).toBe(OAK);
		expect(shown().wear[0].icon).toBe(OAK);
		// Opened again on that image; and a pick made after the form was put away is not taken.
		press("[data-relmap-pbar='chipbrowse']");
		expect(handlers.onBrowseImage).toHaveBeenLastCalledWith(OAK, expect.any(Function));
		press("[data-relmap-pbar='chipcancel']");
		handlers.onBrowseImage.mock.calls[1][1]("worlds/w/other.png");
		expect(shown()).toBeNull();
	});

	it("is drawn in the Add chip menu as the chip wears it", () => {
		handlers.library = vi.fn(() => [DEAD, { ...NOBLE, icon: OAK }]);
		rebuild();
		bar.open("n1");
		press("[data-relmap-pbar='chipadd']");
		const icon = [...menu().querySelectorAll(".stonetop-suggestion-menu-icon")].at(-1);
		expect(icon.querySelector(".stonetop-relmap-chip-img").getAttribute("style")).toContain(OAK);
		expect(icon.querySelector(".fas")).toBeNull();
	});

	it("hides the browse button from somebody core will not show files to", () => {
		rebuild({ ...CONTEXT, personBar: { ...CONTEXT.personBar, chips: { ...CONTEXT.personBar.chips, canBrowse: false } } });
		expect($("[data-relmap-pbar='chipimage']")).not.toBeNull();
		expect($("[data-relmap-pbar='chipbrowse']").hidden).toBe(true);
	});

	it("asks again whether the reader may browse files, each time the form opens and on the press", () => {
		let may = true;
		handlers.canBrowse = () => may;
		rebuild();
		openNew("Oak Clan");
		const browse = $("[data-relmap-pbar='chipbrowse']");
		expect(browse.hidden).toBe(false);
		// Taken away while the form is up: the press opens nothing, says why, and the button goes.
		may = false;
		browse.focus();
		press("[data-relmap-pbar='chipbrowse']");
		expect(handlers.onBrowseImage).not.toHaveBeenCalled();
		expect(handlers.onBadImage).toHaveBeenCalledWith("browse");
		expect(browse.hidden).toBe(true);
		expect(document.activeElement).toBe(path());
		// Given back: the next form has it again.
		may = true;
		press("[data-relmap-pbar='chipcancel']");
		press("[data-relmap-pbar='chipadd']");
		menu().querySelector('[role="menuitem"]').click();
		expect(browse.hidden).toBe(false);
	});
});

// WHETHER AN IMAGE HAS A CLEAR PIXEL, read off a small canvas: a mask goes by alpha alone.
describe("imageIsOpaque", () => {
	const docWith = alpha => ({
		createElement: () => ({
			getContext: () => ({
				drawImage: () => {},
				getImageData: (x, y, w, h) => {
					const data = new Uint8ClampedArray(w * h * 4).fill(255);
					data[data.length - 1] = alpha;
					return { data };
				},
			}),
		}),
	});
	const img = { naturalWidth: 100, naturalHeight: 50 };

	it("is true only where every pixel is solid", () => {
		expect(imageIsOpaque(img, docWith(255))).toBe(true);
		expect(imageIsOpaque(img, docWith(254))).toBe(false);
		expect(imageIsOpaque(img, docWith(0))).toBe(false);
	});

	it("is false wherever it cannot be told", () => {
		expect(imageIsOpaque({ naturalWidth: 0, naturalHeight: 0 }, docWith(255))).toBe(false);
		expect(imageIsOpaque(img, { createElement: () => ({ getContext: () => null }) })).toBe(false);
		const tainted = { createElement: () => ({ getContext: () => ({
			drawImage: () => {}, getImageData: () => { throw new Error("tainted"); },
		}) }) };
		expect(imageIsOpaque(img, tainted)).toBe(false);
	});
});
