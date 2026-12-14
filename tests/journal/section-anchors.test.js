import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { anchorSubHeadings, createStonetopJournalEntryClass } from "../../module/journal/section-anchors.js";

// The suite runs in Node with no DOM, so a paragraph is the handful of node properties the pass reads.
const text = data => ({ nodeType: 3, nodeName: "#text", data, textContent: data, nextSibling: null });
const el = (tagName, words) => ({ nodeType: 1, nodeName: tagName, tagName, textContent: words, nextSibling: null });
const p = (...nodes) => {
	nodes.forEach((n, i) => { n.nextSibling = nodes[i + 1] ?? null; });
	return { firstChild: nodes[0] ?? null, firstElementChild: nodes.find(n => n.nodeType === 1) ?? null };
};
const page = (...ps) => ({ querySelectorAll: sel => (sel === "p" ? ps : []) });
const slugify = h => h.textContent.toLowerCase().replace(/ /g, "-");

describe("anchorSubHeadings", () => {
	it("lets a link land on a bold sub-heading, without listing it in the journal's sidebar", () => {
		const toc = { "corrupted-sites": { text: "Corrupted sites" } };
		const crystal = p(el("STRONG", "Red crystal"));
		anchorSubHeadings(toc, page(crystal), slugify);
		expect(toc["red-crystal"].element).toBe(crystal);
		expect(Object.keys(toc)).toEqual(["corrupted-sites"]);
	});

	it("takes a heading with its tags on the next line, and no bold word inside a sentence", () => {
		const toc = {};
		anchorSubHeadings(toc, page(
			p(el("STRONG", "Makerglass"), el("BR", ""), el("EM", "indestructible")),
			p(el("STRONG", "Instinct"), text(" to foster worship")),
			p(text("They are actually "), el("STRONG", "red crystals")),
		), slugify);
		expect("makerglass" in toc).toBe(true);
		expect("instinct" in toc).toBe(false);
		expect("red-crystals" in toc).toBe(false);
	});

	it("leaves a real heading's slug alone, and gives a repeated one to the first", () => {
		const real = { text: "Ghosts" };
		const toc = { ghosts: real };
		const first = p(el("STRONG", "1d12 form"));
		anchorSubHeadings(toc, page(p(el("STRONG", "Ghosts")), first, p(el("STRONG", "1d12 form"))), slugify);
		expect(toc.ghosts).toBe(real);
		expect(toc["1d12-form"].element).toBe(first);
	});
});

describe("a click on a link to a heading in an entry", () => {
	const main = {}, poppedOut = {};
	beforeEach(() => vi.stubGlobal("document", main));
	afterEach(() => vi.unstubAllGlobals());

	const Entry = createStonetopJournalEntryClass(class {
		constructor(sheet) { this.sheet = sheet; }
		pages = { contents: [{ id: "second", sort: 2 }, { id: "first", sort: 1 }] };
		_onClickDocumentLink() { return "core"; }
	});
	const click = (hash, ownerDocument = main) => ({ target: { ownerDocument, closest: () => ({ dataset: hash ? { hash } : {} }) } });
	const sheetOf = rendered => ({ rendered, render: vi.fn(), goToPage: vi.fn(), bringToFront: vi.fn(), detachWindow: vi.fn() });

	it("opens the entry's first page there, or turns an open sheet to it", () => {
		const shut = sheetOf(false), open = sheetOf(true);
		new Entry(shut)._onClickDocumentLink(click("red-crystal"));
		expect(shut.render).toHaveBeenCalledWith(true, { pageId: "first", anchor: "red-crystal" });
		new Entry(open)._onClickDocumentLink(click("red-crystal"));
		expect(open.goToPage).toHaveBeenCalledWith("first", { anchor: "red-crystal" });
		expect(open.render).not.toHaveBeenCalled();
	});

	it("opens a minimized sheet before turning it", async () => {
		const order = [];
		const sheet = { ...sheetOf(true), minimized: true, maximize: vi.fn(async () => { order.push("maximize"); }), goToPage: vi.fn(() => { order.push("turn"); }) };
		await new Entry(sheet)._onClickDocumentLink(click("red-crystal"));
		expect(order).toEqual(["maximize", "turn"]);
	});

	it("opens a window of its own from a popped-out one", () => {
		const sheet = sheetOf(false);
		new Entry(sheet)._onClickDocumentLink(click("red-crystal", poppedOut));
		expect(sheet.detachWindow).toHaveBeenCalledWith({ force: true, pageId: "first", anchor: "red-crystal" });
		expect(sheet.render).not.toHaveBeenCalled();
	});

	it("leaves a link with no heading to core", () => {
		expect(new Entry(sheetOf(false))._onClickDocumentLink(click())).toBe("core");
	});
});
