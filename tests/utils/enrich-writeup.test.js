import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { enrichWriteup } from "../../module/utils/enrich-writeup.js";

// Enriching a write-up that links into a compendium can fetch what it links to, and the character sheet
// enriches every gear row's on each draw.
describe("enrichWriteup", () => {
	const enrich = vi.fn(async text => `<p>${text}</p>`);
	beforeEach(() => {
		enrich.mockClear();
		vi.stubGlobal("foundry", { applications: { ux: { TextEditor: { enrichHTML: enrich } } } });
	});
	afterEach(() => vi.unstubAllGlobals());
	const callsFor = async text => { await enrichWriteup(text); await enrichWriteup(text); return enrich.mock.calls.length; };

	it("enriches text that links into a compendium once", async () => {
		const text = "See @UUID[Compendium.a.b.JournalEntry.c#red-crystal]{red crystals}.";
		expect(await callsFor(text)).toBe(1);
		expect(await enrichWriteup(text)).toBe(`<p>${text}</p>`);
	});

	it.each([
		["plain text", "An axe."],
		["a world link beside a compendium one", "@UUID[Compendium.a.b.Item.c]{x} @UUID[Actor.d]{y}"],
		["an inline roll beside one", "@UUID[Compendium.a.b.Item.e]{x} [[1d6]]"],
	])("enriches %s afresh, since it can change", async (_what, text) => {
		expect(await callsFor(text)).toBe(2);
	});

	it("does not keep a broken link", async () => {
		enrich.mockResolvedValueOnce('<a class="content-link broken">x</a>');
		expect(await callsFor("@UUID[Compendium.a.b.Item.gone]{x}")).toBe(2);
	});
});
