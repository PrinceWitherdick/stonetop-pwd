// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { readRepo as read, readCss, declarations } from "../../fakes/css.js";
import { systemHandlebars } from "../../fakes/hbs.js";
import {
	PREP_VIEWS, PREP_TAB_GROUP, PREP_GROUP, PREP_INITIAL_VIEW, PREP_SWITCHER_SELECTOR, PREP_PANES_SELECTOR,
	prepViewCounts, prepViewsContext, syncPrepSwitcher, wirePrepSwitcherKeys, wirePrepIntros,
} from "../../../module/actors/gmtoolkit/gm-prep-views.js";

// The GM Toolkit's Prep tab: one rail button over five views (Encounters, Expeditions, Sites, Love letters, Custom moves),
// chosen by a switcher at the top of the tab that is a second core tab group nested inside the
// rail's Prep panel.
//
// Every way this breaks is quiet. A pane on the wrong `data-group` is either hidden by the rail's
// controller the moment Prep is shown or never shown by the switcher's; a pane that lost its
// `tab encounters` class draws perfectly and binds no listener; a count read off the wrong list
// tells a GM there is prep waiting that has already been run; and a switcher that only flips
// classes leaves a screen reader announcing the view the GM just left. So the markup is RENDERED
// here, through the real partials, and asked the questions core's controller and a keyboard ask.

const CSS      = readCss();
const SHEET_JS = read("module/actors/gmtoolkit/StonetopGmToolkitSheet.js");

const NO_LETTERS = { drafts: [], allLetters: [], allLettersCount: 0, total: 0, live: 0 };
const NO_MOVES = { moves: [], total: 0 };

/** The Prep tab, rendered through every real partial over a context shaped like the sheet's. */
function renderPrep({ active, encounters = [], expeditions = [], sites = [], loveLetters = NO_LETTERS, customMoves = NO_MOVES, hasSteading = true } = {}) {
	const hb = systemHandlebars();
	// As Foundry's: named arguments make it a format.
	hb.registerHelper("localize", (k, opts) => (Object.keys(opts?.hash ?? {}).length
		? game.i18n.format(String(k), opts.hash) : game.i18n.localize(String(k))));
	hb.registerHelper("format", (k, opts) => game.i18n.format(String(k), opts.hash));
	hb.registerHelper("eq", (a, b) => a === b);
	hb.registerHelper("or", (...a) => a.slice(0, -1).some(Boolean));
	hb.registerHelper("and", (...a) => a.slice(0, -1).every(Boolean));
	hb.registerHelper("not", v => !v);
	hb.registerHelper("concat", (...a) => a.slice(0, -1).join(""));
	// stonetop.js's, which lays a move's text out with its tier ladder: here the text alone.
	hb.registerHelper("moveBody", description => String(description ?? ""));
	const stonetop = {
		canEdit: true, editMode: false, isGM: true, hasSteading, edit: {}, struggle: null,
		encounters:  { active: encounters,  completed: [] },
		expeditions: { active: expeditions, completed: [] },
		sites, loveLetters, customMoves,
	};
	stonetop.prep = prepViewsContext(stonetop, active, "app-7");
	const host = document.createElement("div");
	host.innerHTML = hb.compile('{{> "stonetop.gm-toolkit-tab-prep"}}')({ stonetop });
	return host;
}

describe("the Prep tab's views", () => {
	// `custommoves`, never `moves`: that is the rail's GM Moves tab, and `.tab.moves` the character sheet's.
	it("are the bundle, site, love-letter and custom-move views, in switcher order, opening on Encounters", () => {
		expect(PREP_VIEWS.map(v => v.key)).toEqual(["encounters", "expeditions", "sites", "letters", "custommoves"]);
		expect(PREP_INITIAL_VIEW).toBe("encounters");
		expect(PREP_GROUP).toBe("prep");
		// The rail's group is `_tabs[0]`, read by name all over the system; this one is next.
		expect(PREP_TAB_GROUP).toBe(1);
		expect(Object.isFrozen(PREP_VIEWS) && PREP_VIEWS.every(Object.isFrozen)).toBe(true);
	});

	// LIVE ones for the bundle views: a completed card is history, and counting it would say there
	// was prep still waiting that has been run. Every site counts: a place has no "done".
	it("count what is live, off the lists the panes are drawn from", () => {
		expect(prepViewCounts({
			encounters:  { active: [1, 2, 3], completed: [4, 5] },
			expeditions: { active: [1], completed: [2, 3, 4] },
			sites: [1, 2],
			// Drafts and letters waiting on a player; an answered letter is history.
			loveLetters: { total: 7, live: 4 },
			// Every kept move: one sent is still there to send again.
			customMoves: { moves: [1, 2, 3], total: 3 },
		})).toEqual({ encounters: 3, expeditions: 1, sites: 2, letters: 4, custommoves: 3 });
		// A context the builders have not filled (no steading, a failed pack load) counts nothing
		// rather than throwing out of getData.
		expect(prepViewCounts({})).toEqual({ encounters: 0, expeditions: 0, sites: 0, letters: 0, custommoves: 0 });
		expect(prepViewCounts()).toEqual({ encounters: 0, expeditions: 0, sites: 0, letters: 0, custommoves: 0 });
	});

	it("localize each segment, and say what its number counts", () => {
		const { views, label } = prepViewsContext({ sites: [1], loveLetters: { live: 2 }, customMoves: { total: 3 } }, "encounters", "x");
		expect(views.map(v => v.label)).toEqual(["Encounters", "Expeditions", "Sites", "Love letters", "Moves"]);
		expect(views.map(v => v.countTip)).toEqual(["0 to run", "0 to run", "1 written up", "2 to send or waiting on a player", "3 kept to send"]);
		expect(label).toBe("Prep views");
		expect(game.i18n.localize("stonetop.gmToolkit.tabs.prep")).toBe("Prep");
	});

	// Core's controller falls back to its nav's first item for a name it does not carry, so the
	// stamped markup has to make the same choice or the first paint disagrees with the bind.
	it("mark exactly one view active, falling back to the first the way core does", () => {
		const on = a => prepViewsContext({}, a).views.filter(v => v.active).map(v => v.key);
		expect(on("sites")).toEqual(["sites"]);
		expect(on(undefined)).toEqual(["encounters"]);
		expect(on("moves")).toEqual(["encounters"]);
	});

	// Unique in the DOCUMENT, so prefixed with the application's id rather than the actor's.
	it("join each segment to its pane by ids prefixed with the window's own", () => {
		const { views, panes } = prepViewsContext({}, "expeditions", "app-7");
		expect(views[1]).toMatchObject({ tabId: "app-7-prep-expeditions-tab", paneId: "app-7-prep-expeditions" });
		expect(panes.expeditions).toEqual({ key: "expeditions", id: "app-7-prep-expeditions", tabId: "app-7-prep-expeditions-tab", active: true, introOpen: false });
		expect(panes.encounters.active).toBe(false);
	});

	// The pane bar's "?" opens the view's full intro IN PLACE, and the sheet keeps the choice per
	// view, so a repaint draws it the way the GM left it rather than snapping it shut.
	it("open a view's full intro from its pane bar, and remember it across a repaint", () => {
		const open = new Set();
		const draw = () => {
			const host = renderPrep({ active: "encounters", encounters: [{ id: "a" }] });
			// Re-stamp with the remembered set, as getData does.
			return { host, ctx: prepViewsContext({}, "encounters", "app-7", open) };
		};
		const { host } = draw();
		wirePrepIntros(host, open);
		const help  = host.querySelector(".tab.encounters .stonetop-gm-pane-help");
		const intro = host.querySelector(".tab.encounters .stonetop-gm-pane-intro");
		expect(help.getAttribute("aria-expanded")).toBe("false");
		expect(help.getAttribute("aria-controls")).toBe(intro.id);
		expect(intro.id).toBe("app-7-prep-encounters-intro");
		expect(intro.hidden).toBe(true);
		expect(intro.textContent).toBe(game.i18n.localize("stonetop.gmToolkit.encounters.intro"));

		help.click();
		expect(help.getAttribute("aria-expanded")).toBe("true");
		expect(intro.hidden).toBe(false);
		expect([...open]).toEqual(["encounters"]);
		expect(draw().ctx.panes.encounters.introOpen).toBe(true);
		expect(draw().ctx.panes.expeditions.introOpen).toBe(false);

		help.click();
		expect(intro.hidden).toBe(true);
		expect(open.size).toBe(0);
	});

	it("draw a remembered intro open on the first paint", () => {
		const hb = renderPrep({ active: "sites" });
		expect(hb.querySelector(".tab.sites .stonetop-gm-pane-intro")?.hidden).toBe(true);
		const stonetop = { encounters: { active: [], completed: [] }, expeditions: { active: [], completed: [] }, sites: [] };
		const ctx = prepViewsContext(stonetop, "sites", "app-7", new Set(["sites"]));
		expect(ctx.panes.sites.introOpen).toBe(true);
	});
});

describe("the Prep tab, rendered", () => {
	it("is one panel of the RAIL's group, holding the switcher and the three panes", () => {
		const host = renderPrep();
		const prep = host.querySelector(":scope > .tab.prep");
		expect(prep.dataset.group).toBe("primary");
		expect(prep.dataset.tab).toBe("prep");
		expect(prep.querySelector(":scope > nav" + PREP_SWITCHER_SELECTOR)).not.toBeNull();
		expect(prep.querySelector(":scope > " + PREP_PANES_SELECTOR)).not.toBeNull();
		// No other rail-group panel hides inside it: the rail's controller toggles every
		// `.tab[data-tab]` in the body whose group is its own.
		expect(prep.querySelectorAll('.tab[data-group="primary"]')).toHaveLength(0);
	});

	// What core's controller does with nested groups: it skips a panel whose `data-group` is not
	// its own. So every pane must be on the switcher's group, and must be one of its nav's names.
	it("puts every pane on the switcher's group, as siblings, under the class each engine scopes to", () => {
		const host = renderPrep();
		const panes = [...host.querySelectorAll(PREP_PANES_SELECTOR + " .tab[data-tab]")];
		expect(panes.map(p => p.dataset.tab)).toEqual(["encounters", "expeditions", "sites", "letters", "custommoves"]);
		expect(panes.every(p => p.dataset.group === "prep")).toBe(true);
		expect(panes.every(p => p.parentElement.matches(PREP_PANES_SELECTOR))).toBe(true);
		// The engines' `panel` selectors (gm-encounters-tab.js / gm-expeditions-tab.js) and the
		// site listeners' scope, each matching exactly one pane.
		expect(host.querySelectorAll(".tab.encounters")).toHaveLength(1);
		expect(host.querySelectorAll(".tab.expeditions")).toHaveLength(1);
		expect(host.querySelector(".tab.sites .steading-sites")).not.toBeNull();
		expect(host.querySelector(".tab.encounters .tab.expeditions, .tab.expeditions .tab.encounters")).toBeNull();
		// The two bundle panes keep their own pencils; Sites has none.
		expect(host.querySelector(".tab.encounters > .steading-section-edit-toggle, .tab.encounters > * .steading-section-edit-toggle")).not.toBeNull();
		expect(host.querySelector(".tab.sites .steading-section-edit-toggle")).toBeNull();
	});

	it("draws the switcher as a real tablist of buttons, joined to the panes both ways", () => {
		const host = renderPrep({ active: "expeditions" });
		const nav = host.querySelector(PREP_SWITCHER_SELECTOR);
		expect(nav.getAttribute("role")).toBe("tablist");
		expect(nav.getAttribute("aria-label")).toBe("Prep views");
		expect(nav.classList.contains("sheet-tabs")).toBe(false);
		const buttons = [...nav.querySelectorAll("[data-tab]")];
		expect(buttons.map(b => b.tagName)).toEqual(["BUTTON", "BUTTON", "BUTTON", "BUTTON", "BUTTON"]);
		expect(buttons.every(b => b.getAttribute("type") === "button" && b.getAttribute("role") === "tab")).toBe(true);
		expect(buttons.map(b => b.getAttribute("aria-selected"))).toEqual(["false", "true", "false", "false", "false"]);
		expect(buttons.map(b => b.getAttribute("tabindex"))).toEqual(["-1", "0", "-1", "-1", "-1"]);
		for (const button of buttons) {
			const pane = host.querySelector(`#${button.getAttribute("aria-controls")}`);
			expect(pane?.dataset.tab).toBe(button.dataset.tab);
			expect(pane.getAttribute("role")).toBe("tabpanel");
			expect(pane.getAttribute("aria-labelledby")).toBe(button.id);
		}
		// The first paint shows the chosen pane, before core binds anything.
		const shown = [...host.querySelectorAll(PREP_PANES_SELECTOR + " > .tab.active")].map(p => p.dataset.tab);
		expect(shown).toEqual(["expeditions"]);
		expect(nav.querySelector(".active").dataset.tab).toBe("expeditions");
	});

	it("labels each segment with its icon, its name and its live count", () => {
		const host = renderPrep({ encounters: [{}, {}], sites: [] });
		const enc = host.querySelector('[data-tab="encounters"].stonetop-gm-prep-view');
		expect(enc.querySelector(".stonetop-gm-prep-view-icon").getAttribute("aria-hidden")).toBe("true");
		expect(enc.querySelector(".stonetop-gm-prep-view-label").textContent).toBe("Encounters");
		expect(enc.querySelector(".stonetop-gm-prep-view-count").textContent).toBe("2");
		expect(enc.getAttribute("aria-label")).toBe("Encounters, 2 to run");
		expect(enc.dataset.tooltip).toBe("2 to run");
		// An empty view's pill is dimmed by a class, not dropped, so the label beside it holds still.
		const sites = host.querySelector('[data-tab="sites"].stonetop-gm-prep-view .stonetop-gm-prep-view-count');
		expect(sites.textContent).toBe("0");
		expect(sites.classList.contains("stonetop-gm-prep-view-count--zero")).toBe(true);
	});

	// Sites is a view of its own now: no section heading, no fold, and nothing left in Expeditions.
	it("gives Sites its own pane, out from under Expeditions, with no heading or fold of its own", () => {
		const host = renderPrep({ active: "sites" });
		expect(host.querySelector(".tab.expeditions .steading-sites")).toBeNull();
		const sites = host.querySelector(".tab.sites");
		expect(sites.querySelector("[data-collapse], .stonetop-section-collapse")).toBeNull();
		expect(sites.querySelector(".stonetop-gm-expedition-sites")).toBeNull();
		expect(sites.querySelector(".steading-sites.steading-prep-cards")).not.toBeNull();
	});

	// The writing window's own lists, from its own partial, so the two cannot disagree; a GM with no
	// letters yet gets the empty state and its one button, and the bar above drops its copy.
	it("gives Love letters the writing window's lists, or the empty state with its New letter", () => {
		const row = (itemId, resolved, extra = {}) => ({ actorId: "b", itemId, name: itemId, resolved, tier: "", tierLabel: "", status: resolved ? "readBadge" : "waitingBadge", description: "", signed: "", outcome: null, open: false, ...extra });
		const letters = {
			drafts: [{ actorId: "a", itemId: "d", name: "A Quiet Winter", recipient: "Wren" }],
			sections: [
				{ key: "waiting", titleKey: "stonetop.character.moves.loveLetter.waitingTitle", count: 1, groups: [{ recipient: "Bram", letters: [row("s", false)] }] },
				{ key: "answered", titleKey: "stonetop.character.moves.loveLetter.answeredTitle", count: 1,
					groups: [{ recipient: "Bram", letters: [row("r", true, { tier: "success", tierLabel: "10+", signed: "XOXO", open: true,
						outcome: { rolled: true, tier: "success", tierLabel: "10+", total: 11, statLabel: "WIS", text: "Yes.", picks: ["The mill"] } })] }] },
			],
			waitingCount: 1, answeredCount: 1, allLettersCount: 2, total: 3, live: 2,
		};
		const pane = renderPrep({ active: "letters", loveLetters: letters }).querySelector(".tab.letters");
		expect(pane.classList.contains("active")).toBe(true);
		expect(pane.querySelector(".stonetop-gm-letters .stonetop-love-letter-lists")).not.toBeNull();
		expect(pane.querySelector(".stonetop-love-letter-draft-open").dataset).toMatchObject({ actorId: "a", itemId: "d" });
		// Waiting above answered, each a fold the GM opens to read it; answered ones carry a check
		// and their result where a waiting one has its envelope and Waiting.
		const sections = [...pane.querySelectorAll(".stonetop-love-letter-all")];
		expect(sections.map(s => s.classList.contains("stonetop-love-letter-waiting") ? "waiting" : "answered")).toEqual(["waiting", "answered"]);
		expect(sections.map(s => s.querySelector("label").textContent.replace(/\s+/g, " ").trim())).toEqual(["Waiting for an answer 1", "Answered 1"]);
		const [waiting, answered] = sections.map(s => s.querySelector("details.stonetop-love-letter-entry"));
		expect(waiting.querySelector("summary .fa-envelope")).not.toBeNull();
		expect(waiting.classList.contains("is-answered")).toBe(false);
		expect(waiting.open).toBe(false);
		expect(answered.classList.contains("is-answered")).toBe(true);
		expect(answered.querySelector("summary .fa-circle-check")).not.toBeNull();
		expect(answered.querySelector("summary .stonetop-love-letter-outcome-chip--success").textContent).toBe("Rolled 10+");
		// Opened, it reads in place: sign-off, the roll, what was picked, and the way to the sheet.
		expect(answered.open).toBe(true);
		expect(answered.dataset.letter).toBe("r");
		expect(answered.querySelector(".stonetop-move-signoff").textContent).toBe("XOXO");
		expect(answered.querySelector(".stonetop-love-letter-outcome-picks li").textContent).toBe("The mill");
		const toSheet = answered.querySelector(".stonetop-love-letter-entry-body .stonetop-love-letter-all-open");
		expect(toSheet.dataset).toMatchObject({ actorId: "b", itemId: "r" });
		expect(toSheet.textContent.trim()).toBe("Open Bram's sheet");
		expect(pane.querySelectorAll(".stonetop-gm-letter-add-btn")).toHaveLength(1);
		expect(pane.querySelector(".stonetop-gm-prep-empty")).toBeNull();

		const empty = renderPrep({ active: "letters" }).querySelector(".tab.letters");
		expect(empty.querySelector(".stonetop-love-letter-lists")).toBeNull();
		expect(empty.querySelector(".stonetop-gm-prep-empty--letters")).not.toBeNull();
		expect(empty.querySelectorAll(".stonetop-gm-letter-add-btn")).toHaveLength(1);
		expect(empty.querySelector(".stonetop-gm-pane-bar .stonetop-gm-letter-add-btn")).toBeNull();
	});

	// Opened, a letter is the Moves tab's letter card, not a strip across the pane: capped at the
	// sheet's card width, on the same paper, with the maroon edge.
	it("opens a letter as the sheet's letter card, capped at the sheet's card width", () => {
		const card = declarations(CSS, ".stonetop-love-letter-entry[open]");
		expect(card).toMatch(/max-width: 400px/);
		expect(declarations(CSS, ".stonetop-move-group .stonetop-item")).toMatch(/max-width: 400px/);
		expect(card).toMatch(/background: linear-gradient\(180deg, var\(--tc-paper-hi\)/);
		expect(card).toMatch(/box-shadow: 0 6px 16px/);
		expect(declarations(CSS, ".stonetop-love-letter-entry[open]::before")).toMatch(/background: var\(--ll-accent\)/);
	});

	// Sent letters, shut or open, share a line where there is room. Wrapping goes by the basis, so it
	// must be well under the 400px cap: two 400px bases never fit the toolkit's pane.
	it("lets sent letters share a line, wrapping on a basis under the card's cap", () => {
		const list = ".stonetop-love-letter-all .stonetop-love-letter-drafts-list";
		expect(declarations(CSS, list)).toMatch(/flex-wrap: wrap/);
		const item = declarations(CSS, `${list} > li`);
		expect(item).toMatch(/flex: 1 1 18rem/);
		expect(item).toMatch(/max-width: 400px/);
	});

	// The fifth view: the kept moves, each a fold with its roll and its three buttons, or the empty
	// state with the one button. `.tab.custommoves`, never `.tab.moves` (the rail's and the sheet's).
	it("gives Custom moves a fold per kept move, or the empty state with its New move", () => {
		const customMoves = {
			total: 2,
			moves: [
				{ id: "ford", name: "Cross the Ford", chip: "+CON", description: "<p>Roll +CON.</p>", moveResults: null, open: true },
				{ id: "wade", name: "Wade <the> Marsh", chip: "No roll", description: "", moveResults: null, open: false },
			],
		};
		const hbPane = host => host.querySelector(".tab.custommoves");
		const pane = hbPane(renderPrep({ active: "custommoves", customMoves }));
		expect(pane.classList.contains("active")).toBe(true);
		expect(pane.classList.contains("moves")).toBe(false);
		const folds = [...pane.querySelectorAll(".stonetop-gm-custom-moves-list > li > details.stonetop-gm-custom-move")];
		expect(folds.map(f => [f.dataset.moveId, f.open])).toEqual([["ford", true], ["wade", false]]);
		expect(folds[0].querySelector(".stonetop-move-roll-chip").textContent).toBe("+CON");
		expect(folds[1].querySelector(".stonetop-gm-custom-move-name").textContent).toBe("Wade <the> Marsh");
		expect([...folds[0].querySelectorAll("[data-custom-move-act]")].map(b => [b.dataset.customMoveAct, b.textContent.trim(), b.classList.contains("stonetop-inline-btn")]))
			.toEqual([["send", "Send to chat", true], ["edit", "Edit", true], ["delete", "Delete", true]]);
		expect(folds[0].querySelector('[data-custom-move-act="delete"]').classList.contains("stonetop-inline-btn--danger")).toBe(true);
		expect(folds[0].querySelector('[data-custom-move-act="edit"] i').className).toContain("fa-pencil");
		// One New move: on the bar while there are moves, in the empty state when there are none.
		expect(pane.querySelectorAll(".stonetop-gm-custom-move-add-btn")).toHaveLength(1);
		expect(pane.querySelector(".stonetop-gm-pane-bar .stonetop-gm-custom-move-add-btn")).not.toBeNull();

		const empty = hbPane(renderPrep({ active: "custommoves" }));
		expect(empty.querySelector(".stonetop-gm-prep-empty--custommoves")).not.toBeNull();
		expect(empty.querySelectorAll(".stonetop-gm-custom-move-add-btn")).toHaveLength(1);
		expect(empty.querySelector(".stonetop-gm-pane-bar .stonetop-gm-custom-move-add-btn")).toBeNull();
	});

	it("gives Custom moves the Moves tab's glyph on the segment and the empty state, and the file exists", () => {
		expect(CSS).toMatch(/\.stonetop-gm-prep-view\[data-tab="custommoves"\]\s*\{\s*--st-prep-icon:\s*url\('[^']*tabs\/move\.svg'\)/);
		expect(CSS).toMatch(/\.stonetop-gm-prep-empty--custommoves\s*\{\s*--st-prep-icon:\s*url\('[^']*tabs\/move\.svg'\)/);
		expect(read("assets/icons/tabs/move.svg")).toContain("<svg");
	});

	// A data-tab with no glyph row gets a mask with no image: a solid block, and nothing logged.
	it("gives Love letters its envelope glyph on the segment and the empty state, and the file exists", () => {
		expect(CSS).toMatch(/\.stonetop-gm-prep-view\[data-tab="letters"\]\s*\{\s*--st-prep-icon:\s*url\('[^']*tabs\/love-letter\.svg'\)/);
		expect(CSS).toMatch(/\.stonetop-gm-prep-empty--letters\s*\{\s*--st-prep-icon:\s*url\('[^']*tabs\/love-letter\.svg'\)/);
		// Worn as a mask, so its backing square must carry no alpha.
		expect(read("assets/icons/tabs/love-letter.svg")).toMatch(/<path d="M0 0h512v512H0z" fill="#ffffff" fill-opacity="0">/);
	});

	// The Struggle as One bar is the move a journey reaches for most; it stays with the journeys.
	it("keeps the Struggle as One bar in the Expeditions pane", () => {
		const hb = read("templates/actor/partials/gm-toolkit-tab-expeditions.hbs");
		expect(hb).toContain('class="stonetop-gm-struggle-bar"');
		expect(read("templates/actor/partials/gm-toolkit-tab-sites.hbs")).not.toContain("struggle");
	});
});

describe("the switcher, between renders", () => {
	it("puts aria-selected and the roving tabindex back after core flips the classes", () => {
		const nav = renderPrep().querySelector(PREP_SWITCHER_SELECTOR);
		syncPrepSwitcher(nav, "sites");
		const buttons = [...nav.querySelectorAll("[data-tab]")];
		expect(buttons.map(b => b.getAttribute("aria-selected"))).toEqual(["false", "false", "true", "false", "false"]);
		expect(buttons.map(b => b.getAttribute("tabindex"))).toEqual(["-1", "-1", "0", "-1", "-1"]);
		expect(() => syncPrepSwitcher(null, "sites")).not.toThrow();
	});

	// Selection follows focus: a view switch is a class flip on panes already in the DOM.
	it("steps with the arrow keys, wrapping, and jumps with Home and End", () => {
		const host = renderPrep();
		document.body.replaceChildren(host);
		const activate = vi.fn();
		wirePrepSwitcherKeys(host, activate);
		const button = tab => host.querySelector(`${PREP_SWITCHER_SELECTOR} [data-tab="${tab}"]`);
		const press = (tab, key) => {
			const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
			button(tab).dispatchEvent(ev);
			return ev;
		};

		expect(press("encounters", "ArrowRight").defaultPrevented).toBe(true);
		expect(activate).toHaveBeenLastCalledWith("expeditions");
		expect(document.activeElement).toBe(button("expeditions"));

		press("encounters", "ArrowLeft");
		expect(activate).toHaveBeenLastCalledWith("custommoves");
		press("custommoves", "ArrowRight");
		expect(activate).toHaveBeenLastCalledWith("encounters");
		press("expeditions", "End");
		expect(activate).toHaveBeenLastCalledWith("custommoves");
		press("letters", "Home");
		expect(activate).toHaveBeenLastCalledWith("encounters");

		// Anything else is the button's own: Enter and Space click it, Tab leaves the strip.
		activate.mockClear();
		for (const key of ["Enter", " ", "Tab", "ArrowDown"]) expect(press("encounters", key).defaultPrevented).toBe(false);
		expect(activate).not.toHaveBeenCalled();
	});

	it("is wired by the sheet onto core's controller for the switcher's group", () => {
		expect(SHEET_JS).toMatch(/wirePrepSwitcherKeys\(html\[0\], \(view\) => this\._tabs\?\.\[PREP_TAB_GROUP\]\?\.activate\(view, \{ triggerCallback: true \}\)\)/);
		expect(SHEET_JS).toMatch(/tabs === this\._tabs\?\.\[PREP_TAB_GROUP\]/);
	});
});

describe("the switcher's stylesheet", () => {
	// Nested panes are not children of `.sheet-body`, so the frame's show/hide rules never reach them.
	it("shows exactly the active pane, flush inside the Prep tab's gutter", () => {
		expect(declarations(CSS, ".stonetop-gm-toolkit-sheet .stonetop-gm-prep-panes > .tab")).toMatch(/display: none/);
		expect(declarations(CSS, ".stonetop-gm-toolkit-sheet .stonetop-gm-prep-panes > .tab.active")).toMatch(/display: block/);
	});

	// Core's button look must not leak in, in any theme: every property it sets is stated away.
	it("states away core's button look on every segment", () => {
		const seg = declarations(CSS, ".stonetop-gm-prep-switcher .stonetop-gm-prep-view");
		for (const prop of [/border: 0/, /background: transparent/, /box-shadow: none/, /width: auto/, /min-height: 0/, /margin: 0/]) {
			expect(seg).toMatch(prop);
		}
		// As wide as its label needs plus a share of the rest: five equal segments clipped "Love letters".
		expect(seg).toMatch(/flex: 1 1 auto/);
	});

	// Tokens only, so dark and high contrast re-point it: no literal colour in the active state.
	it("marks the active segment and its keyboard focus in tokens the dark and high-contrast scopes re-point", () => {
		const active = declarations(CSS, ".stonetop-gm-prep-switcher .stonetop-gm-prep-view.active");
		expect(active).toMatch(/box-shadow: inset 0 -2px 0 var\(--st-quiet-ink\)/);
		expect(active).toMatch(/background: var\(--st-slate-hover-bg\)/);
		expect(declarations(CSS, ".stonetop-gm-prep-switcher .stonetop-gm-prep-view:focus-visible"))
			.toMatch(/outline: 2px solid var\(--st-quiet-ink\)/);
		// High contrast's heavier marks live in the accessibility family, which must stay last.
		const hc = CSS.indexOf(":root.stonetop-high-contrast .stonetop-gm-prep-switcher");
		expect(hc).toBeGreaterThan(CSS.indexOf(":root.stonetop-high-contrast {"));
	});
});
