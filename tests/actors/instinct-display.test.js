import { describe, it, expect } from "vitest";
import { readRepo } from "../fakes/css.js";
import { capitalizeFirst } from "../../module/utils/strings.js";

// Instinct reads as a sentence on the NPC and monster sheets, the follower cards and the People
// browser ("Instinct: To covet"), whatever case
// it was typed in. The book and the compendiums write it lowercase ("to covet"), to run on after
// the label. Display only: each sheet hands the template a capitalized copy (instinctDisplay) and
// the field keeps what was typed, so the edit-mode input still shows the stored text.

const MONSTER_TPL = readRepo("templates/actor/monster.hbs");
const NPC_TPL = readRepo("templates/actor/partials/npc-quick-facts.hbs");

describe("Instinct is shown sentence-capitalized", () => {
	it("capitalizes the first letter and leaves the rest as typed", () => {
		expect(capitalizeFirst("to maintain or increase his power")).toBe("To maintain or increase his power");
		expect(capitalizeFirst("To covet")).toBe("To covet");
		expect(capitalizeFirst("")).toBe("");
	});

	it("the monster sheet shows the capitalized copy, not the raw field", () => {
		expect(MONSTER_TPL).toContain("{{stonetop.instinctDisplay}}");
		expect(MONSTER_TPL).not.toMatch(/stonetop-monster-prose">\{\{system\.attributes\.instinct\.value\}\}/);
		expect(readRepo("module/actors/monster/StonetopMonsterSheet.js"))
			.toMatch(/st\.instinctDisplay\s*=\s*capitalizeFirst\(/);
	});

	it("the NPC sheet shows the capitalized copy, its own or the crew's", () => {
		expect(NPC_TPL).toContain("{{stonetop.instinctDisplay}}");
		expect(NPC_TPL).toContain("{{stonetop.crewMember.instinctDisplay}}");
		const sheet = readRepo("module/actors/npc/StonetopNpcSheet.js");
		expect(sheet).toMatch(/st\.instinctDisplay\s*=\s*capitalizeFirst\(/);
		expect(sheet).toMatch(/instinctDisplay:\s*capitalizeFirst\(/);
	});

	it("the follower card shows the capitalized copy, on its instinct line and its field", () => {
		const tpl = readRepo("templates/actor/partials/tab-followers.hbs");
		expect(tpl).toMatch(/stonetop-follower-instinct-label">[^<]*<\/span> \{\{this\.instinctDisplay\}\}/);
		expect(tpl).not.toMatch(/stonetop-follower-field-value">\{\{this\.instinct\}\}/);
		// Set in withOrderData, which every rendered card passes through (finalize).
		expect(readRepo("module/actors/character/StonetopCharacterSheet.js"))
			.toMatch(/card\.instinctDisplay\s*=\s*capitalizeFirst\(/);
	});

	it("the People browser leads its summary with the capitalized instinct", () => {
		expect(readRepo("module/dialogs/catalog/PeopleSource.js"))
			.toMatch(/const summary = \[capitalizeFirst\(\(sys\.instinct/);
	});
});
