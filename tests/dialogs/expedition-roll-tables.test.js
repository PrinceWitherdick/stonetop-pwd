import { describe, it, expect, vi } from "vitest";
import { readRepo as read, readCss, declarations, ownRule } from "../fakes/css.js";
import { FATE_TABLES, fateTableList } from "../../module/data/fate-tables.js";

// Where the two roll buttons of the expedition walkthrough sit, relative to the tables they
// are read against.
//
// Both had drifted apart from that table. On "Player moves on the road" the Die of Fate button
// printed after the WHOLE body, so a GM who had just read the camp table and the line telling
// them to roll had a paragraph on deprivation between them and the button. On "Requisition (if
// needed)" the +Fortunes button printed BEFORE the outcome list, asking for a roll above the
// three results it lands on, and that list wore three stacked cards where the fate tables three
// steps later wear one bordered box.
//
// So: each button sits directly under its table, and the two tables look like one another.

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));

const { ExpeditionDialog } = await import("../../module/dialogs/ExpeditionDialog.js");

const steps = Object.create(ExpeditionDialog.prototype)._steps;
const step  = key => steps.find(s => s.key === key);

const HBS = read("templates/dialogs/expedition.hbs");
const CSS = readCss();

describe("the Die of Fate button on Player moves on the road", () => {
	const playermoves = step("playermoves");

	// The table is printed by the template right under the body (`fateTableHtml`, the plan's own or
	// the book's), and the button straight after it: nothing comes between the table and the roll.
	it("has the camp table as the last thing before the button it rolls against", async () => {
		expect(playermoves.fate).toBe("camp");
		const d = Object.create(ExpeditionDialog.prototype);
		d._answers = () => ({});
		expect(fateTableList(await d._stepFateTable(playermoves))).toBe(fateTableList(FATE_TABLES.camp));
		const table = HBS.indexOf("{{{this.fateTableHtml}}}");
		const button = HBS.indexOf("stonetop-exp-fate-btn");
		expect(table).toBeGreaterThan(HBS.indexOf("{{{step.body}}}"));
		expect(button).toBeGreaterThan(table);
	});

	it("keeps every word of the deprivation note, below the button", () => {
		expect(playermoves.body).not.toContain("Deprivation");
		expect(playermoves.bodyAfterFate).toContain("<strong>Deprivation</strong> (p.335)");
		expect(playermoves.bodyAfterFate).toContain("deprivation up as a threat");
		expect(playermoves.bodyAfterFate).toContain("<em>Defy Danger</em>");
		// Ghosts and Revenants need not eat, drink or sleep (Unliving), so deprivation passes them by.
		expect(playermoves.bodyAfterFate).toContain("A Ghost or Revenant needs no food, drink or sleep");
	});

	// Prose past the button only makes sense on a step that HAS the button. Running the journey is
	// the other one: its tail is the Struggle as One sentence, with the button that calls it under it.
	it("shares prose past the button only with Running the journey, and only on steps with a button", () => {
		expect(steps.filter(s => s.bodyAfterFate).map(s => s.key)).toEqual(["running", "playermoves"]);
		expect(steps.filter(s => s.bodyAfterFate).every(s => s.fate)).toBe(true);
		expect(step("running").bodyAfterFate).toContain("<strong>Struggle as One</strong>");
	});

	it("prints that tail after the button in the template, in the body's own styling", () => {
		const button = HBS.indexOf("stonetop-exp-fate-btn");
		const tail   = HBS.indexOf("step.bodyAfterFate");
		expect(button).toBeGreaterThan(-1);
		expect(tail).toBeGreaterThan(button);
		expect(HBS).toContain('<div class="stonetop-spring-body">{{{step.bodyAfterFate}}}</div>');
	});
});

describe("the Requisition outcome table", () => {
	it("is still the step's three results", () => {
		expect(step("requisition").showTiers).toBe(true);
		expect(step("requisition").roll).toBe("requisition");
	});

	it("renders above the button that rolls on it", () => {
		const tiers = HBS.indexOf("{{#if showTiers}}");
		const roll  = HBS.indexOf("{{#if showRoll}}");
		expect(tiers).toBeGreaterThan(-1);
		expect(roll).toBeGreaterThan(tiers);
	});

	it("sits under the step's prose, ahead of the step's own panels", () => {
		// As a fate table does on the journey steps: prose, table, button, and only then
		// whatever else the step carries. The assets a GM ticks are what the roll is FOR,
		// so they follow it; before this they stood between the sentence asking for the
		// roll and the roll itself, a screen apart on a village with a full store.
		const body   = HBS.indexOf("{{{step.body}}}");
		const tiers  = HBS.indexOf("{{#if showTiers}}");
		const roll   = HBS.indexOf("{{#if showRoll}}");
		for (const panel of ["{{#if journey}}", "{{#if loadReadout}}", "{{#if assetPicker}}"]) {
			const at = HBS.indexOf(panel);
			expect(at, panel).toBeGreaterThan(-1);
			expect(at, panel).toBeGreaterThan(roll);
		}
		expect(tiers).toBeGreaterThan(body);
	});

	it("wears the boxed look of the Die of Fate tables", () => {
		expect(HBS).toContain('class="stonetop-spring-tiers stonetop-spring-tiers--table"');

		// declarations(), not a regex: either box may be declared as one entry in a shared
		// selector list, which a `selector {` match would miss entirely.
		const box  = declarations(CSS, ".stonetop-spring-tiers--table");
		const fate = declarations(CSS, ".stonetop-spring-body ul.stonetop-exp-fatetable");
		expect(box).toBeTruthy();
		expect(fate).toBeTruthy();

		// The frame is the same one, declaration for declaration, not merely similar.
		for (const prop of ["border", "border-radius", "background", "font-size", "padding", "gap"]) {
			const line = new RegExp(`\\n\\t${prop}: ([^;]+);`);
			expect(box.match(line)?.[1], prop).toBe(fate.match(line)?.[1]);
		}
	});

	it("reads as one sentence per line, as a fate row does", () => {
		// fateTableList writes "<strong>1-2</strong>: text"; this table says "10+: text".
		expect(HBS).toMatch(/tier-label">\{\{\{this\.label\}\}\}<\/span>: <span/);

		// Text flow, so nothing sits between the colon and the outcome: a card look would put
		// the two in flex columns, with a label stop and a gap on top of it.
		const row = declarations(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier");
		expect(row).not.toContain("display: flex;");
		const label = declarations(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier-label");
		expect(label ?? "").not.toMatch(/min-width: [^0]/);
	});

	it("bolds its range, the way every fate row's range is bold", () => {
		// fateTableList writes the range as a <strong>, so a fate row's "1-2" renders at 700.
		// This table's range is a plain span, and with no weight of its own it rendered at 400
		// next to a table read three steps later at 700 — measured, and the first difference a
		// reader names. The weight belongs to the TABLE look: the card look sets its own.
		expect(fateTableList(FATE_TABLES.camp)).toContain("<strong>");
		expect(declarations(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier-label"))
			.toMatch(/font-weight: 700;/);
	});

	it("sets its rows no taller than a fate row: line-height and nothing else", () => {
		// A fate row is text in the box with no chrome of its own, hung on the body's
		// `line-height: 1.45`. This row states the same 1.45 (it is not inside a spring body),
		// and must add nothing to it: vertical padding and a reserved transparent border made
		// every row here 23.7px against the fate table's 19.7px, 4px a row.
		expect(declarations(CSS, ".stonetop-spring-body li")).toContain("line-height: 1.45;");
		const row = ownRule(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier");
		expect(row).toContain("line-height: 1.45;");
		expect(row).not.toMatch(/\bpadding: /);
		expect(row).not.toMatch(/\bborder: /);
	});

	it("declares that modifier after the card rules it overrides", () => {
		// Equal specificity, so the later rule wins: a modifier hoisted above its base
		// would be overridden by the very card look it exists to replace.
		expect(CSS.indexOf(".stonetop-spring-tiers--table {"))
			.toBeGreaterThan(CSS.indexOf(".stonetop-spring-tier {"));
		expect(CSS.indexOf(".stonetop-spring-tiers--table .stonetop-spring-tier {"))
			.toBeGreaterThan(CSS.indexOf(".stonetop-spring-tier {"));
	});

	it("reads every line of the table, and still marks the one that came up", () => {
		// Every line at full strength: a dimmed row is the card list saying "not this one",
		// which is wrong for a table the GM reads all of before rolling.
		const row = declarations(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier");
		expect(row ?? "").not.toMatch(/opacity: 0/);
		// The green is the tier base's, shared with the Spring dialog's cards -- one answer to
		// "which one came up" for both looks. The table adds only the bleed that makes it a band
		// spanning the row rather than a box floating inside it.
		expect(declarations(CSS, ".stonetop-spring-tier.is-active")).toContain("var(--st-green-bg)");
		expect(declarations(CSS, ".stonetop-spring-tiers--table .stonetop-spring-tier.is-active"))
			.toContain("margin-inline: -6px;");
	});
});
