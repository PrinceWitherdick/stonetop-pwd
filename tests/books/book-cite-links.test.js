// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readRepo as read, readCss } from "../fakes/css.js";

// "Book I, p.240" anywhere in the client opens that book at that page
// (module/books/book-cite-links.js). What this file pins:
//
// ONE: who gets a link. A GM always: with no PDF set, the press opens the rulebook setup (the
// user's call, 2026-12-08). A player only once the book is set; before that it is TEXT, chips
// included, since a player cannot add the file.
// TWO: the right BOOK. A bare "p.216" takes the book its own paragraph named; with none named it
// stays text, because the system's bare citations are split between the two books.
// THREE: the right PAGE of a list. "pp.75, 581, 591" is three presses, and "591" opens 591.
// FOUR: a player is never linked into Book II, the gazetteer.

vi.mock("../../module/books/BookReaderWindow.js", () => ({ openBookReader: vi.fn() }));
vi.mock("../../module/books/RulebooksDialog.js", () => ({ openRulebooksDialog: vi.fn() }));

import { linkBookCites } from "../../module/books/book-cite-links.js";
import { RULEBOOKS_SETTING, citeIsFollowable } from "../../module/books/rulebooks.js";

const savedSettings = game.settings;
const savedUser = game.user;

function world({ books = {}, isGM = true } = {}) {
	game.settings = { get: (_scope, key) => (key === RULEBOOKS_SETTING ? books : undefined) };
	game.user = { isGM };
}

const BOTH = { 1: "stonetop-books/book-i.pdf", 2: "stonetop-books/book-ii.pdf" };

/** Render `html`, run the pass, and answer the body plus its citations as [text, book, page]. */
function linked(html) {
	const doc = document;
	doc.body.innerHTML = html;
	linkBookCites(doc.body);
	const cites = [...doc.body.querySelectorAll("button.stonetop-book-cite")]
		.map(b => [b.textContent, Number(b.dataset.book), Number(b.dataset.page)]);
	return { body: doc.body, cites };
}

afterEach(() => {
	game.settings = savedSettings;
	game.user = savedUser;
});

describe("which citations become links", () => {
	beforeEach(() => world({ books: BOTH }));

	it("links each written form of a book and its page", () => {
		expect(linked("<p>Out of the action (Book I p.240).</p>").cites).toEqual([["Book I p.240", 1, 240]]);
		expect(linked("<p>see Book 1 pg240 for it</p>").cites).toEqual([["Book 1 pg240", 1, 240]]);
		expect(linked("<p>(Book I, page 528)</p>").cites).toEqual([["Book I, page 528", 1, 528]]);
		expect(linked("<p>(Book II p. 496)</p>").cites).toEqual([["Book II p. 496", 2, 496]]);
		expect(linked("<p>Book II, pp.546-547</p>").cites).toEqual([["Book II, pp.546-547", 2, 546]]);
	});

	// "Book I" must not be read off the front of "Book II".
	it("tells Book II from Book I", () => {
		expect(linked("<p>Book II p.370</p>").cites).toEqual([["Book II p.370", 2, 370]]);
	});

	it("makes each page of a list its own press", () => {
		expect(linked("<p>(Book I, pp.75, 581, 591)</p>").cites)
			.toEqual([["Book I, pp.75", 1, 75], ["581", 1, 581], ["591", 1, 591]]);
		expect(linked("<p>Book II p.370 and 523</p>").cites).toEqual([["Book II p.370", 2, 370], ["523", 2, 523]]);
	});

	it("gives a bare page the book its paragraph named before it", () => {
		const { cites } = linked("<p>Choose a move (Book I, page 528), or a custom one (page 529).</p>");
		expect(cites).toEqual([["Book I, page 528", 1, 528], ["page 529", 1, 529]]);
		// Named in an element of its own, as the journals write it.
		expect(linked("<p>the <strong>condemned</strong> (<em>Book II</em>, page 85).</p>").cites)
			.toEqual([["page 85", 2, 85]]);
	});

	it("leaves a page with no book named in its paragraph as text", () => {
		expect(linked("<p>Ordered to Defend, 7+ (p.469).</p>").cites).toEqual([]);
		// The book is named, but in ANOTHER paragraph.
		expect(linked("<p>Book II p.380</p><p>see p.216</p>").cites).toEqual([["Book II p.380", 2, 380]]);
	});

	// The button is a box the line may break before, which left "(" alone at the end of a line.
	it("holds an opening bracket to its citation, in a run that does not break", () => {
		const { body, cites } = linked("<p>or pick later (page 529).</p>");
		expect(cites).toEqual([]);
		const { body: b2, cites: c2 } = linked("<p>Choose (Book I, page 528), or later (page 529).</p>");
		expect(c2).toEqual([["Book I, page 528", 1, 528], ["page 529", 1, 529]]);
		const runs = [...b2.querySelectorAll(".stonetop-book-cite-run")];
		expect(runs.map(r => r.textContent)).toEqual(["(Book I, page 528", "(page 529"]);
		expect(b2.textContent).toBe("Choose (Book I, page 528), or later (page 529).");
		expect(body.textContent).toContain("(page 529)");
		expect(readCss()).toMatch(/\.stonetop-book-cite-run \{\s*white-space: nowrap;/);
	});

	it("keeps the sentence's words exactly", () => {
		const html = "<p>Choose a move (Book I, pp.75, 581, 591), or (page 529).</p>";
		expect(linked(html).body.textContent).toBe("Choose a move (Book I, pp.75, 581, 591), or (page 529).");
	});

	// Words that are already a control, or that someone is editing, are not prose to link.
	it("leaves links, buttons, fields and editors alone", () => {
		for (const html of [
			"<a href='#'>Book I p.240</a>",
			"<button type='button'>Book I p.240</button>",
			"<textarea>Book I p.240</textarea>",
			"<div contenteditable='true'><p>Book I p.240</p></div>",
			"<prose-mirror><p>Book I p.240</p></prose-mirror>",
			"<code>Book I p.240</code>",
		]) expect(linked(html).cites, html).toEqual([]);
	});

	it("links once however many times it runs", () => {
		const doc = document;
		doc.body.innerHTML = "<p>(Book I p.240)</p>";
		linkBookCites(doc.body);
		linkBookCites(doc.body);
		expect(doc.body.querySelectorAll("button.stonetop-book-cite").length).toBe(1);
	});
});

describe("who gets a link", () => {
	// Pressing it with no PDF set opens the setup that sets one (rulebook-icons.test.js).
	it("is a link for a GM whether or not the PDF is set", () => {
		world({ books: {} });
		expect(linked("<p>Book I p.240; Book II p.370</p>").cites).toEqual([["Book I p.240", 1, 240], ["Book II p.370", 2, 370]]);
	});

	it("is text for a player until the GM sets the PDF", () => {
		world({ books: {}, isGM: false });
		expect(linked("<p>(Book I p.240)</p>").cites).toEqual([]);
		world({ books: { 1: BOTH[1] }, isGM: false });
		expect(linked("<p>(Book I p.240)</p>").cites).toEqual([["Book I p.240", 1, 240]]);
	});

	it("never links a player into Book II", () => {
		world({ books: BOTH, isGM: false });
		expect(citeIsFollowable(1)).toBe(true);
		expect(citeIsFollowable(2)).toBe(false);
		expect(linked("<p>Book I p.240; Book II p.370</p>").cites).toEqual([["Book I p.240", 1, 240]]);
	});

	it("knows no book 3", () => {
		world({ books: BOTH });
		expect(citeIsFollowable(3)).toBe(false);
	});

	// The chip partial draws a button whatever the world has; the pass decides.
	it("turns a chip back into its words, and switches a live one back on", () => {
		world({ books: { 1: BOTH[1] }, isGM: false });
		const doc = document;
		doc.body.innerHTML = "<p><button type='button' class='stonetop-book-cite' data-book='2' data-page='85' disabled>Book II, page 85</button></p>"
			+ "<p><button type='button' class='stonetop-book-cite' data-book='1' data-page='180' disabled>Book I, page 180</button></p>";
		linkBookCites(doc.body);
		const chips = doc.body.querySelectorAll("button.stonetop-book-cite");
		expect(chips.length).toBe(1);
		expect(chips[0].dataset.page).toBe("180");
		// Core disables every button on a V1 sheet its reader cannot write; opening a book is reading.
		expect(chips[0].disabled).toBe(false);
		expect(doc.body.textContent).toBe("Book II, page 85Book I, page 180");
	});
});

describe("a paragraph's runs of text", () => {
	beforeEach(() => world({ books: BOTH }));

	it("hands the last book named on to a bare page later in the paragraph", () => {
		const { body, cites } = linked("<p>as Book II says (p.216)</p>");
		expect(cites).toEqual([["p.216", 2, 216]]);
		// The bracket before it is kept on its line, in one run with the citation.
		expect(body.querySelector(".stonetop-book-cite-run")?.textContent).toBe("(p.216");
	});

	// A bare page needs two digits: "page 2 of the steading playbook" is a sheet, not the book.
	it("does not read a one-digit page as a citation", () => {
		expect(linked("<p>on page 2 of the playbook, as Book I says</p>").cites).toEqual([]);
	});

	// "Book" in its own case only, so "a book I found" names nothing.
	it("names a book only when Book is capitalised", () => {
		expect(linked("<p>a book I found, p.240</p>").cites).toEqual([]);
	});

	// The cheap gate before the walk wants a page marker standing alone, not the end of a word.
	it("leaves a word ending in p followed by a number alone", () => {
		expect(linked("<p>Book I: help. 2 more</p>").cites).toEqual([]);
	});
});

describe("where the pass runs", () => {
	const BOOTSTRAP = read("stonetop.js");
	const SRC = read("module/books/book-cite-links.js");

	it("is registered once, in init, for V1 and V2 windows and chat cards", () => {
		expect(BOOTSTRAP).toContain("registerBookCiteLinks();");
		for (const hook of ["renderApplication", "renderApplicationV2", "renderChatMessageHTML"]) {
			expect(SRC).toContain(`Hooks.on("${hook}"`);
		}
	});

	// Captured and stopped, so a citation inside a fold header or a clickable row opens the book
	// and does nothing else.
	it("takes the press in the capture phase", () => {
		expect(SRC).toContain('addEventListener?.("click", onCiteClick, true)');
		expect(SRC).toContain("event.stopPropagation();");
	});

	// A themed window paints every body button slate at (0,4,1); the citation's own rule there
	// has to outweigh it or a linked page reads as a slate button mid-sentence.
	it("keeps a citation in a themed window looking like words", () => {
		const CSS = readCss();
		expect(CSS).toContain(":is(.application, .window-app).stonetop-themed .window-content button.stonetop-book-cite:not([type=checkbox]) {");
		expect(CSS).toContain(":is(.application, .window-app, .chat-message) .stonetop-book-cite {");
	});
});
