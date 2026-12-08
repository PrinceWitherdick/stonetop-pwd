// "Book I, p.240" in any window or chat card, turned into a press that opens the book there.
//
// WHY A PASS OVER THE RENDERED PAGE rather than a chip at each call site: the system prints a few
// hundred book citations, in lang strings, templates, chat cards built as HTML strings, settings
// hints and the journal packs. Only the GM Toolkit's were ever built as chips
// (templates/actor/partials/book-page-cite.hbs); every other "(Book I p.469)" was text. One pass at
// render time reaches all of them, including words a translator or the GM wrote.
//
// WHO GETS A LINK (rulebooks.js#citeIsFollowable): a GM always, and with no PDF set the press opens
// the setup that sets one. A player only into Book I, and only once its
// PDF is set; otherwise the citation, chips included, prints as its words. Book II is the gazetteer,
// kept GM-side as the character sheet's book icon is (PLAYER_RULEBOOK).
//
// WHICH BOOK A BARE "p.216" MEANS is read off its own paragraph: a page with no book named before it
// in the same block element is left as text. The system's bare citations are split between the two
// books (the settlement and Things Below tables cite Book II, the follower rules Book I), so a
// default would open the wrong volume at a page that exists in it, which looks like a bad citation.
//
// Guarded by tests/books/book-cite-links.test.js.
import { RULEBOOKS, citeIsFollowable } from "./rulebooks.js";
import { openBookPage } from "./rulebook-icons.js";
import { replaceTextMatches } from "../utils/text-nodes.js";

/** The class every citation control wears, chip or linked prose alike. */
const CITE_CLASS = "stonetop-book-cite";

/** What a book is called in prose: "Book I", "Book II", "Book 1", "Book 2". II before I, or "Book II" reads as Book I. */
const NUMERALS = { I: 1, II: 2, 1: 1, 2: 2 };
const BOOK = String.raw`\bBook\s+(II|I|2|1)(?![A-Za-z0-9])`;
/** The page marker: p. / pp. / pg / pg. / page / pages, any case. "Book" is matched in its own case only, so "a book I found" names nothing. */
const MARK = String.raw`(?:[Pp]ages?|[Pp][Pp]?\.|[Pp][Gg]\.?)`;
/** A page or a range of them; a range opens at its first page. */
const PAGES = n => String.raw`(\d{${n},3})(?:\s*[-–]\s*\d{1,3})?`;
/** What joins the pages of a list: "pp.75, 581, 591", "p.370 and 523". */
const JOIN = String.raw`\s*(?:,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)`;
const MORE = String.raw`(?:${JOIN}\d{2,3}(?:\s*[-–]\s*\d{1,3})?)`;

/**
 * One scan for the three things a text run can say, in the order they are tried at a position:
 * a book AND its pages ("Book I, page 528", "Book 1 pg240", "Book I, pp.75, 581, 591"), a book alone
 * ("<em>Book II</em>", which names the book for a page that follows), and pages alone ("p.216",
 * "(page 529)").
 *
 * A bare page needs two digits, as does every further page of a list: no citation lands in the front
 * matter, and "page 2 of the playbook" is the steading sheet, not the book.
 *
 * An opening bracket or quote right before it is taken too (`open`), so it can be kept on the citation's
 * line: the citation is a box the line may break before, and "(" alone at the end of a line reads as a
 * typo.
 *
 * Groups by number, the named ones counted too: open = 1, cite = 2 (numeral 3, page 4), book = 5
 * (numeral 6), bare = 7 (page 8).
 */
const CITE_RE = new RegExp(
	String.raw`(?<open>[(\[“‘"']?)(?:` +
	String.raw`(?<cite>${BOOK}\s*,?\s*${MARK}\s*${PAGES(1)}${MORE}*)` +
	String.raw`|(?<book>${BOOK})` +
	String.raw`|(?<bare>(?<![A-Za-z])${MARK}\s*${PAGES(2)}${MORE}*))`,
	"g",
);
/** The first page of a match, up to the end of its range. */
const HEAD_RE = new RegExp(String.raw`^[\s\S]*?${MARK}\s*\d{1,3}(?:\s*[-–]\s*\d{1,3})?`);
/** Each further page of a list, after the head. */
const MORE_RE = new RegExp(String.raw`(${JOIN})(\d{2,3})(?:\s*[-–]\s*\d{1,3})?`, "y");
/** A cheap test before walking: a page marker, not the tail of a word ("help. 2"), followed by a digit. */
const ANY_PAGE = /(?<![A-Za-z])(?:pages?|pp?\.|pg\.?)\s*\d/i;

/** Where the words are not prose to link: controls, code, editors, the title bar, svg. */
const SKIP = [
	"a", "button", "input", "textarea", "select", "option", "script", "style", "code", "pre", "svg",
	"[contenteditable]", "prose-mirror", ".ProseMirror", ".window-header", `.${CITE_CLASS}`,
].join(", ");

/** What counts as a sentence's paragraph for "the book named before this page". */
const BLOCK = "p, li, td, th, dd, dt, h1, h2, h3, h4, h5, h6, blockquote, figcaption, label, summary, footer, header, section, article, div, form";

/**
 * Link the citations under `root`, and set every chip there to what its book allows.
 *
 * A chip whose book can be opened is switched back on (core disables every button on a V1 sheet its
 * reader cannot write, and opening a book is reading); one whose book cannot becomes its own words.
 * Safe to run twice on one tree: text already inside a citation is skipped.
 *
 * The text is cut through replaceTextMatches, which keeps the pieces one item in a flex row.
 *
 * @param {HTMLElement|jQuery} root
 */
export function linkBookCites(root) {
	const el = root?.jquery ? root[0] : root;
	if (!el?.querySelectorAll) return;
	const doc = el.ownerDocument ?? globalThis.document;

	for (const chip of el.querySelectorAll(`button.${CITE_CLASS}`)) {
		if (citeIsFollowable(chip.dataset.book)) chip.disabled = false;
		else chip.replaceWith(doc.createTextNode(chip.textContent));
	}

	if (!RULEBOOKS.some(b => citeIsFollowable(b.book))) return;
	if (!ANY_PAGE.test(el.textContent ?? "")) return;

	// The book each paragraph last named, so "(page 529)" after "Book I, page 528" is Book I's. The
	// matches come in document order, so a name is recorded before the pages after it are read.
	const named = new Map();
	replaceTextMatches(el, {
		skip: SKIP,
		regex: CITE_RE,
		render: (match, _text, node) => {
			const block = node?.parentElement?.closest?.(BLOCK) ?? el;
			const { parts, book } = citeMatch(match, named.get(block) ?? null);
			named.set(block, book);
			if (!parts.some(p => typeof p !== "string")) return null;
			return parts.map(p => (typeof p === "string" ? p : citeNode(doc, p)));
		},
	});
}

/**
 * One match of CITE_RE, cut into words and the citations a reader can follow.
 *
 * @param {RegExpMatchArray} m
 * @param {?number} book  the book its paragraph named before this match, or null
 * @returns {{parts: Array<string|{text: string, book: number, page: number, lead?: string}>, book: ?number}}
 *          `book` is the one named last, for the match after it. `lead` is the bracket the first citation
 *          keeps on its line.
 */
function citeMatch(m, book) {
	const g = m.groups;
	if (g.book) return { parts: [m[0]], book: NUMERALS[m[6]] };
	if (g.cite) book = NUMERALS[m[3]];
	const followable = !!book && citeIsFollowable(book);
	const cite = (text, page) => (followable ? { text, book, page: Number(page) } : text);
	const body = m[0].slice(g.open.length);
	const head = body.match(HEAD_RE)[0];
	const first = cite(head, g.cite ? m[4] : m[8]);
	const parts = [typeof first === "string" ? g.open + first : (g.open ? { ...first, lead: g.open } : first)];
	MORE_RE.lastIndex = head.length;
	for (let more = MORE_RE.exec(body); more; more = MORE_RE.exec(body)) {
		parts.push(more[1], cite(more[0].slice(more[1].length), more[2]));
	}
	return { parts, book };
}

/** A citation's node: its button, held to the bracket before it in a run that does not break. */
function citeNode(doc, cite) {
	const btn = citeButton(doc, cite);
	if (!cite.lead) return btn;
	const run = doc.createElement("span");
	run.className = `${CITE_CLASS}-run`;
	run.append(cite.lead, btn);
	return run;
}

/** The control: the same element and class as the chip partial draws, so one style and one listener serve both. */
function citeButton(doc, { text, book, page }) {
	const btn = doc.createElement("button");
	btn.type = "button";
	btn.className = CITE_CLASS;
	btn.dataset.book = String(book);
	btn.dataset.page = String(page);
	btn.textContent = text;
	return btn;
}

/**
 * A press on any citation, anywhere in the client.
 *
 * In the CAPTURE phase and stopped there, so a citation inside a fold header, a clickable row or a
 * label opens the book and does nothing else. That is also why no window wires citations itself.
 */
function onCiteClick(event) {
	const cite = event.target?.closest?.(`button.${CITE_CLASS}`);
	if (!cite) return;
	event.preventDefault();
	event.stopPropagation();
	openBookPage(Number(cite.dataset.book), Number(cite.dataset.page));
}

/** Link citations in every window and chat card as it renders, and listen for presses. Call once, in init. */
export function registerBookCiteLinks() {
	Hooks.on("renderApplication", (_app, html) => linkBookCites(html));
	Hooks.on("renderApplicationV2", (_app, element) => linkBookCites(element));
	Hooks.on("renderChatMessageHTML", (_message, html) => linkBookCites(html));
	globalThis.document?.addEventListener?.("click", onCiteClick, true);
}
