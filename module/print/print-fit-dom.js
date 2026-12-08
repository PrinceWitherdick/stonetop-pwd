// The fit pass, on a laid-out print document: each page is set at the roomiest step that holds its
// words (print-fit.js), and a page that cannot hold them at the smallest hands what is left to a
// continuation page. Then each actor's pages are kept to whole sheets of paper, as the paper
// playbooks are printed: both sides, each playbook on a sheet of its own.
//
// It runs in the game page's realm ON the frame's document, so the print document carries no
// script of its own and the release bundle stays one file (tests/build/bundle.test.js).

import { FIT_STEPS, largestFitting } from "./print-fit.js";

const PAGE = ".stonetop-print-page";
const FLOW = ".stonetop-print-flow";
const HALF = ".stonetop-print-half";
/** A card's face (templates/print/partials/cards.hbs): a box of a card's size, fitted on its own. */
const CARD = ".stonetop-print-card";
/** A face that holds more than fits it at the smallest step, and is cut short on paper. */
const OVERFULL = "is-overfull";
/** A block that starts a column of its own, as the book starts Small items and Introductions. */
const FORCED_BREAK = "stonetop-print-break-column";
/** The playbook's own pages (cover, back, spread), which set a tick list as the book does there. */
const BOOK_ROWS = "stonetop-print-book-rows";
/** How far a book row's words stand from its box's left edge, which an insert may set its own. */
const ROW_INDENT = "--stonetop-print-box-row-indent";
/** The custom properties a page's body size and line height are read from (styles/stonetop-print.css). */
const SIZE_VAR = "--stonetop-print-fs";
const LEADING_VAR = "--stonetop-print-lh";
const AIR_VAR = "--stonetop-print-air";
const GAP_VAR = "--stonetop-print-gap";
/** A document longer than this is not growing because of its words; stop adding pages. */
const MAX_CONTINUATIONS = 40;
/** A page the fit pass added for what a page of its run could not hold. */
const CONTINUED = "stonetop-print-page--continued";
/** The same, in the empty half of a page of the run that holds one insert. */
const CONTINUED_HALF = "stonetop-print-half--continued";
/** A carried group's caption on a continuation page, naming what it continues ("Notes, continued"). */
const CARRIED_FROM = "stonetop-print-continued-from";
/** Room left to write in (the steading's Content lists), which is worth nothing at a page's top. */
const WRITE_IN = "stonetop-print-write-in";
/** A run's number on its pages (templates/print/document.hbs): one actor's, or the People's. */
const RUN = "printRun";

/**
 * Whether a flow has run out of room. Its columns fill one after another at a fixed height, so
 * the words that do not fit become extra columns to its right: wider than it is, not taller. The
 * height is checked too, for one block taller than a whole column.
 */
function flowOverflows(flow) {
	return flow.scrollWidth > flow.clientWidth + 1 || flow.scrollHeight > flow.clientHeight + 1;
}

/**
 * Whether anything in `unit` (a page, or one half of one) is off it: a flow that overflows, or
 * content past its edge.
 */
function unitOverflows(unit) {
	if (unit.scrollHeight > unit.clientHeight + 1 || unit.scrollWidth > unit.clientWidth + 1) return true;
	return [...unit.querySelectorAll(FLOW)].some(flowOverflows);
}

/**
 * What a page is fitted as. The two halves of a sheet are fitted apart: they are the outside of a
 * folded playbook (its back page and its cover) or two inserts, never read side by side, and a
 * back page long with a character's answers would otherwise set the cover beside it in the
 * tightest step too. So is each face of a card: a card is cut out and read alone, and one long
 * card would otherwise set every card on its sheet small. Any other page is fitted whole.
 */
function fitUnits(page) {
	if (page.classList.contains("stonetop-print-page--cards")) return [...page.querySelectorAll(CARD)];
	const halves = page.classList.contains("stonetop-print-page--halves") ? [...page.querySelectorAll(`:scope > ${HALF}`)] : [];
	return halves.length ? halves : [page];
}

/**
 * The children of `flow` that do not fit in it: from the first one that reaches past its right
 * edge, to the end. A flow's children are flat on purpose (templates/print/character-cover.hbs),
 * so each is a whole heading, entry or move and can be moved as one.
 *
 * "Reaches past", not "starts past": a move with others tucked under it may break between
 * columns, and one that begins in the last column and ends in an extra one is not on the page
 * either. Children are in column order, so everything after the first such child is out too.
 *
 * The first child stays whatever its size. One block taller than the whole flow cannot be made to
 * fit by moving it, and moving it would only hand the same problem to every page after.
 */
function overflowed(flow) {
	const { index } = firstPastEdge(flow);
	return index === -1 ? [] : [...flow.children].slice(Math.max(index, 1));
}

/** `flow`'s right edge (a pixel of slack for rounding) and the index of its first child reaching past it, or -1. */
function firstPastEdge(flow) {
	const edge = flow.getBoundingClientRect().right + 1;
	return { edge, index: [...flow.children].findIndex(child => child.getBoundingClientRect().right > edge) };
}

const isHeading = el => /^H[1-6]$/.test(el?.tagName);

/** A heading, or the rule drawn under one (an insert's section): what must not end a column. */
const headsWhatFollows = el => isHeading(el) || (el?.matches?.("hr") && isHeading(el.previousElementSibling));

/** Words written at length (a steading's or a character's Notes), which may be parted at their paragraphs. */
const PROSE = "stonetop-print-prose";

/**
 * Part the piece of prose that runs off `flow` into one block per paragraph, list or heading (a
 * heading with what follows it), so that what fits stays and only the rest is carried: moved whole,
 * a long Notes leaves its box empty and every word of it on a continuation page. Prose that is all
 * one paragraph stays whole.
 *
 * @returns {boolean} whether it parted anything (the flow is then laid out anew)
 */
export function splitOverflowingProse(flow) {
	const block = flow.children[firstPastEdge(flow).index];
	if (!block?.classList.contains(PROSE)) return false;
	// Words loose in the block, outside any paragraph, have no paragraph to part at.
	if ([...block.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return false;
	const pieces = [];
	for (const el of block.children) {
		const last = pieces.at(-1);
		if (last && isHeading(last.at(-1))) last.push(el); else pieces.push([el]);
	}
	if (pieces.length < 2) return false;
	const doc = flow.ownerDocument;
	block.replaceWith(...pieces.map(els => {
		const part = doc.createElement("div");
		part.className = block.className;
		part.append(...els);
		return part;
	}));
	return true;
}

/** A tick list set one row under another: the only kind that can be parted between columns. */
const PLAIN_TICKS = "ul.stonetop-print-ticks:not(.stonetop-print-ticks--inline, .stonetop-print-ticks--columns, .stonetop-print-ticks--across)";

/**
 * Part the tick list that runs off `flow` in two, before its first row that does, so the rows
 * that fit stay and only the rest is carried. A list taller than a column (a post-death insert's
 * Consequences), moved whole, is the first thing in the last column, which is never moved
 * (`overflowed`), and runs on past its half. A list set two abreast or along a line stays whole.
 *
 * @returns {boolean} whether it parted anything
 */
export function splitOverflowingTicks(flow) {
	const { edge, index } = firstPastEdge(flow);
	const block = flow.children[index];
	if (!block?.matches(PLAIN_TICKS)) return false;
	const rows = [...block.children];
	const at = rows.findIndex(row => row.getBoundingClientRect().right > edge);
	if (at < 1) return false;
	const rest = block.cloneNode(false);
	rest.append(...rows.slice(at));
	block.after(rest);
	return true;
}

/**
 * The children that overflow `flow`, with any heading (and the rule under it) that would be left as
 * the last thing in its last column: a heading stranded from its entries goes with them. The first
 * child stays, as in `overflowed`.
 */
export function overflowedWithHeading(flow) {
	const blocks = overflowed(flow);
	for (let i = flow.children.length - blocks.length - 1; blocks.length && i > 0 && headsWhatFollows(flow.children[i]); i--) {
		blocks.unshift(flow.children[i]);
	}
	return blocks;
}

/**
 * A flow's own heading, which stays at its top when a chain is poured: a page of the chain opens
 * on its own title ("More steading improvements"), whatever is poured into it.
 */
const chainHead = flow => (flow.firstElementChild?.matches(".stonetop-print-heading--big") ? flow.firstElementChild : null);

/**
 * Pour each CHAIN of flows that has a flow on `page`: flows sharing a `data-print-chain` are one
 * list laid in turn, as the spread's Moves run down two columns left of the fold and on to two
 * right of it (templates/print/partials/character-moves.hbs), and the steading's improvements run
 * from one page on to the next (steading-pages.js). Every block goes back to the first flow (each
 * later flow keeps its own heading, chainHead), then what each cannot hold is moved to the head of
 * the next. What the last cannot hold is left overflowing it, for the fit pass to try a tighter
 * step or carry it to a continuation page.
 *
 * Run before every measurement: a step changes what each flow holds. A chain may cross pages; the
 * pages are fitted in order, so a page's own step is settled before the next is poured into.
 *
 * A chain is one RUN's: every character's spread names its Moves chain "moves", so a chain
 * gathered across the document would pour one playbook's moves into another's columns
 * (tests/print/print-runs.test.js, "pourChains").
 */
export function pourChains(page) {
	const doc = page.ownerDocument;
	const run = runOf(page);
	const keys = new Set([...page.querySelectorAll(`${FLOW}[data-print-chain]`)].map(f => f.dataset.printChain));
	for (const key of keys) {
		const flows = [...doc.querySelectorAll(`${FLOW}[data-print-chain="${key}"]`)].filter(f => runOf(f) === run);
		const [first, ...rest] = flows;
		for (const flow of rest) first.append(...[...flow.children].filter(child => child !== chainHead(flow)));
		for (let i = 0; i < flows.length - 1; i++) {
			const blocks = overflowedWithHeading(flows[i]);
			if (!blocks.length) continue;
			const head = chainHead(flows[i + 1]);
			if (head) head.after(...blocks); else flows[i + 1].prepend(...blocks);
		}
	}
}

/**
 * A block the paper parts from the one before it by a rule over it: a move, an entry, a step. Not
 * a monster's stat block: Book II rules over every one, a column's first too (pp.78-79).
 */
const RULED = ".stonetop-print-move, .stonetop-print-entry:not(.stonetop-print-entry--danger), .stonetop-print-step";
/** Set on such a block where it starts a column (styles/stonetop-print.css). */
const COLUMN_TOP = "is-column-top";

/**
 * Mark each ruled block that starts a column, which the paper hangs from the column's top with no
 * rule over it, since there is nothing above it to part it from. Only the layout knows where a column starts, so the stylesheet cannot.
 *
 * Run once the pages are fitted. Dropping a rule and its space only shortens a column, which may
 * draw the next column's first block back up into it, so it runs again until nothing changes.
 *
 * @param {Document} doc
 */
export function markColumnTops(doc) {
	for (let pass = 0; pass < 4; pass++) {
		let changed = false;
		for (const flow of doc.querySelectorAll(FLOW)) {
			const top = flow.getBoundingClientRect().top + (parseFloat(doc.defaultView?.getComputedStyle(flow).paddingTop) || 0);
			for (const block of flow.children) {
				if (!block.matches(RULED)) continue;
				const atTop = Math.abs(block.getBoundingClientRect().top - top) <= 1;
				if (atTop !== block.classList.contains(COLUMN_TOP)) {
					block.classList.toggle(COLUMN_TOP, atTop);
					changed = true;
				}
			}
		}
		if (!changed) return;
	}
}

/** The run an element's page is in: undefined for a page that carries none. */
function runOf(el) {
	return el.closest(PAGE)?.dataset[RUN];
}

/** The last page of the run `page` is in: the page itself when it carries no run. */
export function runEnd(page) {
	const run = page.dataset[RUN];
	if (run === undefined) return page;
	let last = page;
	for (let next = last.nextElementSibling; next?.dataset?.[RUN] === run; next = next.nextElementSibling) last = next;
	return last;
}

/**
 * An empty continuation page at the END of `page`'s run, titled for whose sheet it continues. Not
 * straight after `page`: a character's cover and spread are the two sides of one sheet, and a
 * continuation between them would print on the cover's back and push the spread to the next sheet.
 */
function continuationPage(doc, page) {
	const next = doc.createElement("section");
	next.className = `stonetop-print-page ${CONTINUED}`;
	if (page.dataset.printOwner) next.dataset.printOwner = page.dataset.printOwner;
	if (page.dataset[RUN] !== undefined) next.dataset[RUN] = page.dataset[RUN];
	fillContinuation(doc, next, page, "stonetop-print-flow stonetop-print-flow--continued");
	runEnd(page).after(next);
	return next;
}

/**
 * A continuation in the empty half of a page of `page`'s run that holds one insert (a character's
 * Followers), or null when the run has none. A page of its own there would leave that half blank,
 * three quarters of its own sheet blank, and a blank page after it to start the next run on a
 * fresh sheet. Tests: print-runs.test.js "carryOver".
 */
function continuationHalf(doc, page) {
	const run = page.dataset[RUN];
	if (run === undefined) return null;
	const host = [...doc.querySelectorAll(`${PAGE}.stonetop-print-page--halves`)]
		.find(p => p.dataset[RUN] === run && p.querySelectorAll(`:scope > ${HALF}`).length === 1);
	if (!host) return null;
	const half = doc.createElement("div");
	half.className = `stonetop-print-half ${CONTINUED_HALF}`;
	fillContinuation(doc, half, page, "stonetop-print-flow");
	host.append(half);
	return half;
}

/** A continuation's caption naming whose sheet it continues, its empty flow, and the step of the page it continues. */
function fillContinuation(doc, el, page, flowClass) {
	for (const prop of [SIZE_VAR, LEADING_VAR, AIR_VAR, GAP_VAR]) el.style.setProperty(prop, page.style.getPropertyValue(prop));
	const owner = page.dataset.printOwner ?? "";
	const note = doc.createElement("p");
	note.className = "stonetop-print-continued";
	note.textContent = owner ? `${owner}, continued` : "Continued";
	const flow = doc.createElement("div");
	flow.className = flowClass;
	el.append(note, flow);
}

/**
 * Where the run's leftovers already go: its last continuation, a page or a half, unless that is
 * the very one overflowing (`unit`), which needs a further page.
 */
function runContinuation(doc, page, unit) {
	const run = page.dataset[RUN];
	if (run === undefined) return null;
	const last = [...doc.querySelectorAll(`.${CONTINUED}, .${CONTINUED_HALF}`)].filter(el => runOf(el) === run).at(-1);
	return last && last !== unit ? last : null;
}

/** A heading's own words, without the note, aside or marks set in its line. */
function headingWords(el) {
	const copy = el.cloneNode(true);
	copy.querySelectorAll(".stonetop-print-heading-note, .stonetop-print-entry-aside, img, svg").forEach(n => n.remove());
	return copy.textContent.replace(/\s+/g, " ").trim();
}

/**
 * What blocks carried off `flow` continue: the heading they were under on their own page, so a
 * paragraph alone on a continuation page says where it belongs (the steading's Notes, a GM's own
 * improvement). Nothing when the first block is a heading of its own. A flow whose heading sits
 * outside it (the spread's Moves, over the first flow of its chain) is named by that heading.
 */
function carriedFrom(flow, first) {
	if (isHeading(first)) return "";
	for (let el = first.previousElementSibling; el; el = el.previousElementSibling) {
		if (el.classList.contains(CARRIED_FROM)) return el.dataset.printFrom ?? "";
		if (isHeading(el)) return headingWords(el);
	}
	const chain = flow.dataset.printChain;
	const head = chain ? [...flow.ownerDocument.querySelectorAll(`${FLOW}[data-print-chain="${chain}"]`)].find(f => runOf(f) === runOf(flow)) : flow;
	const before = head?.previousElementSibling;
	if (before && isHeading(before)) return headingWords(before);
	// An insert's columns, whose name is in the head above them (templates/print/insert.hbs).
	return head?.dataset.printFrom ?? "";
}

/**
 * Carry `blocks` off `flow` on `page` to the run's continuation, and return the page it is on for
 * the fit pass to fit (again). A run has ONE continuation while it holds everything, so a run
 * that overflows on several pages does not print several continuation pages, mostly empty. It is
 * the empty half of a page with one insert where the run has one, else a page at the run's end.
 */
export function carryOver(doc, page, flow, blocks) {
	while (blocks[0]?.classList.contains(WRITE_IN)) blocks.shift().remove();
	if (!blocks.length) return null;
	// Read before the blocks move: a playbook's or an insert's rows keep the book's look
	// (styles/stonetop-print.css, THE BOOK'S ROWS) on a continuation that is neither, and the
	// indent of the insert they left (the Inventory's is narrower). Tests: print-runs.test.js.
	if (blocks[0].closest(`.${BOOK_ROWS}`)) {
		const indent = globalThis.getComputedStyle?.(flow).getPropertyValue(ROW_INDENT).trim();
		for (const block of blocks) {
			block.classList.add(BOOK_ROWS);
			if (indent) block.style.setProperty(ROW_INDENT, indent);
		}
	}
	const from = carriedFrom(flow, blocks[0]);
	const unit = flow.closest(`${HALF}, ${PAGE}`);
	const target = runContinuation(doc, page, unit) ?? continuationHalf(doc, page) ?? continuationPage(doc, page);
	const into = target.querySelector(FLOW);
	if (from) {
		const caption = doc.createElement("h4");
		caption.className = CARRIED_FROM;
		caption.dataset.printFrom = from;
		caption.textContent = `${from}, continued`;
		into.append(caption);
	}
	into.append(...blocks);
	return target.closest(PAGE);
}

/**
 * A blank page after every run that ends on the front of a sheet, so the next one starts on a
 * sheet of its own when printed on both sides, as each paper playbook is one sheet
 * (Character_playbooks_(all).pdf) and the steading booklet pads its end. The last run is left as
 * it is: nothing follows it to keep apart.
 *
 * @param {Document} doc
 * @returns {number} the blank pages added
 */
export function keepRunsApart(doc) {
	let blanks = 0;
	const pages = [...doc.querySelectorAll(PAGE)];
	for (let i = 0; i < pages.length;) {
		const last = runEnd(pages[i]);
		const end = pages.indexOf(last);
		if (end === pages.length - 1) break;
		if ((end - i + 1) % 2) {
			const blank = doc.createElement("section");
			blank.className = "stonetop-print-page stonetop-print-page--blank";
			if (last.dataset[RUN] !== undefined) blank.dataset[RUN] = last.dataset[RUN];
			last.after(blank);
			blanks++;
		}
		i = end + 1;
	}
	return blanks;
}

/**
 * Fit one page, and return the continuation pages it carried words to (none, when it holds its
 * words), each to be fitted again.
 *
 * A continuation stays at the step of the page it continues (the last, or it would not exist):
 * fitted afresh, the last few moves of a long list would print larger than the rest of it.
 *
 * @param {Document} doc
 * @param {HTMLElement} page
 */
function fitPage(doc, page) {
	const stepsFor = unit => (unit.matches(`.${CONTINUED}, .${CONTINUED_HALF}`) ? [FIT_STEPS.at(-1)] : FIT_STEPS);
	const units = fitUnits(page);
	const unfit = units.filter(unit => !fitUnit(page, unit, stepsFor(unit)));
	// A card has no page to run on to: one that holds too much is marked, for the window to say so.
	for (const unit of units) if (unit.matches(CARD)) unit.classList.toggle(OVERFULL, unfit.includes(unit));
	if (!unfit.length) return [];

	// Every flow is measured before any block moves: a page changed between two measurements
	// would be laid out by the second. Prose is parted first, which only re-lays its own flow.
	// A chain's earlier flows were poured into its last, so only the last can overflow.
	const over = unfit.flatMap(unit => [...unit.querySelectorAll(FLOW)]).filter(flowOverflows);
	over.forEach(flow => splitOverflowingProse(flow) || splitOverflowingTicks(flow));
	const leftovers = over.filter(flowOverflows).map(flow => [flow, overflowedWithHeading(flow)]);
	const targets = leftovers.filter(([, blocks]) => blocks.length).map(([flow, blocks]) => carryOver(doc, page, flow, blocks));
	return [...new Set(targets.filter(Boolean))];
}

/**
 * Set `unit` (a page, or a half of one) at the roomiest step that holds its words, and say
 * whether one does.
 *
 * A column the book starts afresh (Small items, Introductions) gives up its fresh start before
 * anything goes to a continuation page, but only if the unit then holds everything. Otherwise a
 * list one line too long for its column would push the whole next column off the page, leaving
 * that column empty and the next sheet holding what it should have (an Inventory with a few
 * possessions of its own sent all its Small items over). Where even that does not fit, the
 * breaks stay, so what goes over goes as whole columns, not a step torn from its Introductions.
 */
function fitUnit(page, unit, steps) {
	// The step the unit is laid out at, or null once something else has changed its layout.
	let laid = null;
	const setStep = step => {
		unit.style.setProperty(SIZE_VAR, `${step.size}pt`);
		unit.style.setProperty(LEADING_VAR, String(step.leading));
		unit.style.setProperty(AIR_VAR, String(step.air));
		unit.style.setProperty(GAP_VAR, String(step.gap));
		pourChains(page);
		laid = step;
	};
	const probe = () => largestFitting(steps, s => { setStep(s); return !unitOverflows(unit); });
	let { step, fits } = probe();
	if (!fits) {
		const breaks = [...unit.querySelectorAll(`.${FORCED_BREAK}`)];
		breaks.forEach(block => block.classList.remove(FORCED_BREAK));
		const loose = breaks.length ? probe() : { fits: false };
		if (loose.fits) ({ step, fits } = loose);
		else {
			breaks.forEach(block => block.classList.add(FORCED_BREAK));
			laid = null;
		}
	}
	// The last step probed is not always the one answered with; lay that one out. Most pages fit
	// at the first step probed, and a chained page re-pours every block when laid out again.
	if (laid !== step) setStep(step);
	return fits;
}

/** Every image in the document, loaded or failed: a mark that has not arrived has no size to lay out. */
async function imagesSettled(doc) {
	await Promise.all([...doc.images].map(img => img.complete
		? null
		: new Promise(resolve => { img.addEventListener("load", resolve, { once: true }); img.addEventListener("error", resolve, { once: true }); })));
}

/**
 * Fit every page of a print document.
 *
 * Waits for the faces and the marks first: a page measured in the fallback face is fitted to the
 * wrong widths, and would overflow once Caslon arrived.
 *
 * @param {Document} doc  the frame's document, laid out (the frame must be on screen)
 * @returns {Promise<{pages: number, blanks: number, overfull: number}>} every page, how many of
 *   them are blank, and how many card faces hold more than fits them
 */
export async function fitDocument(doc) {
	// Laid out first: a face is only requested once text needs it, and `fonts.ready` asked before
	// that resolves at once, with Caslon not yet loading and the page about to be measured in the
	// fallback face.
	void doc.body?.offsetHeight;
	await doc.fonts?.ready;
	await imagesSettled(doc);

	const queue = [...doc.querySelectorAll(PAGE)];
	while (queue.length) {
		const page = queue.shift();
		const carried = fitPage(doc, page);
		if (doc.querySelectorAll(`.${CONTINUED}`).length > MAX_CONTINUATIONS) break;
		// A continuation can overflow in its turn (a homebrew playbook with a hundred moves), and
		// one already fitted is fitted again once a later page of its run adds to it.
		queue.unshift(...carried.filter(p => !queue.includes(p)));
	}
	markColumnTops(doc);
	// Last: a run's length is known only once its continuations are in.
	const blanks = keepRunsApart(doc);
	return { pages: doc.querySelectorAll(PAGE).length, blanks, overfull: doc.querySelectorAll(`${CARD}.${OVERFULL}`).length };
}
