// The steading's three debilities on its stat bar (templates/actor/partials/steading-stats-bar.hbs)
// are drawn from steading-debilities.js#DEBILITIES, the table the printed playbook reads too
// (module/print/steading-pages.js), so the sheet and the paper say the same words.

import { describe, it, expect } from "vitest";
import Handlebars from "handlebars";
import { Window } from "happy-dom";
import { readRepo } from "../../fakes/css.js";
import { DEBILITIES, debilityPath } from "../../../module/actors/steading/steading-debilities.js";

const PARTIAL = readRepo("templates/actor/partials/steading-stats-bar.hbs");
const SHEET = readRepo("module/actors/steading/StonetopSteadingSheet.js");

/** The partial's debility loop, rendered alone for `rows`. */
function renderRows(rows) {
	const loop = PARTIAL.match(/\{\{#each stonetop\.debilityRows\}\}[\s\S]*?\{\{\/each\}\}/)?.[0];
	expect(loop, "the stat bar loops stonetop.debilityRows").toBeTruthy();
	const doc = new Window().document;
	doc.body.innerHTML = Handlebars.compile(loop)({ stonetop: { debilityRows: rows } });
	return [...doc.body.querySelectorAll(".steading-debility")];
}

describe("the steading's debilities", () => {
	it("carry the playbook's cause and effect for every one", () => {
		expect(DEBILITIES.map(d => d.id)).toEqual(["diminished", "lacking", "malcontent"]);
		for (const d of DEBILITIES) {
			expect(d.cause, d.id).toBeTruthy();
			expect(d.effect, d.id).toBeTruthy();
		}
	});

	it("are drawn one row each, named, ticked and hovered from the rows the sheet builds", () => {
		const rows = DEBILITIES.map((d, i) => ({ name: d.label.toUpperCase(), cause: d.cause, tip: d.effect, path: `system.${debilityPath(d.id)}`, marked: i === 1 }));
		const drawn = renderRows(rows);
		expect(drawn.map(el => el.querySelector(".steading-debility-name").textContent)).toEqual(["DIMINISHED", "LACKING", "MALCONTENT"]);
		expect(drawn.map(el => el.querySelector(".steading-debility-desc").textContent)).toEqual(DEBILITIES.map(d => d.cause));
		expect(drawn.map(el => el.querySelector("input").getAttribute("name"))).toEqual(DEBILITIES.map(d => `system.attributes.debilities.options.${d.id}.value`));
		expect(drawn.map(el => el.querySelector("input").hasAttribute("checked"))).toEqual([false, true, false]);
		expect(drawn[1].querySelector("label").getAttribute("data-tooltip")).toBe(DEBILITIES[1].effect);
	});

	it("are built by the sheet from DEBILITIES", () => {
		expect(SHEET).toContain("context.stonetop.debilityRows = DEBILITIES.map(d => ({");
		expect(SHEET).toContain("path: `system.${debilityPath(d.id)}`, marked: !!debilities[d.id]?.value,");
	});
});
