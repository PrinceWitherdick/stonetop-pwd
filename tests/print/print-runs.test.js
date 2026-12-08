// @vitest-environment happy-dom
// Each actor's printed pages are a RUN, kept to whole sheets as the paper playbooks are printed:
// both sides, a playbook to a sheet (Character_playbooks_(all).pdf has each one's cover on an odd
// page and its spread on the back). So a continuation goes in the empty half of a page with one
// insert, or else at the END of its run, never between a cover and its spread (the Seeker's
// Introductions once landed on the cover's back, pushing its Stats and Moves on to the next
// sheet), and a run that ends on the front of a sheet is followed by a blank page so the next one
// starts a sheet of its own (module/print/print-fit-dom.js#keepRunsApart).
//
// The measuring needs a browser (z:/tmp/foundry-verify/print/print-verify.mjs); where pages go
// does not.

import { describe, it, expect, beforeAll } from "vitest";
import { carryOver, keepRunsApart, markColumnTops, overflowedWithHeading, pourChains, runEnd, splitOverflowingProse, splitOverflowingTicks } from "../../module/print/print-fit-dom.js";
import { PRINT_KINDS, printedSheets, printModel } from "../../module/print/print-document.js";
import { gatherLiveSheet } from "../fakes/print-fixtures.js";

/** A document of pages, one letter per page naming its run ("aab" is two pages of run 0, one of run 1). */
function pagesOf(runs) {
	const ids = [];
	document.body.innerHTML = [...runs].map(letter => {
		if (!ids.includes(letter)) ids.push(letter);
		return `<section class="stonetop-print-page" data-print-run="${ids.indexOf(letter)}"></section>`;
	}).join("");
	return document;
}

/** The pages as letters again, a blank page as "_". */
function layout(doc) {
	return [...doc.querySelectorAll(".stonetop-print-page")]
		.map(p => (p.classList.contains("stonetop-print-page--blank") ? "_" : "abcdefgh"[p.dataset.printRun])).join("");
}

describe("runEnd", () => {
	it("is the last page of the run a page is in", () => {
		const doc = pagesOf("aaab");
		const [first, , last] = doc.querySelectorAll(".stonetop-print-page");
		expect(runEnd(first)).toBe(last);
	});

	it("is the page itself when it carries no run", () => {
		document.body.innerHTML = `<section class="stonetop-print-page"></section><section class="stonetop-print-page"></section>`;
		const first = document.querySelector(".stonetop-print-page");
		expect(runEnd(first)).toBe(first);
	});
});

describe("keepRunsApart", () => {
	it.each([
		["two two-page playbooks", "aabb", "aabb", 0],
		["a playbook with a continuation, then another", "aaabb", "aaa_bb", 1],
		["one page of each", "abc", "a_b_c", 2],
		["a single run, however long", "aaa", "aaa", 0],
		["an odd last run, with nothing after it", "aabbb", "aabbb", 0],
	])("%s: %s becomes %s", (_what, pages, expected, blanks) => {
		const doc = pagesOf(pages);
		expect(keepRunsApart(doc)).toBe(blanks);
		expect(layout(doc)).toBe(expected);
	});

	it("adds nothing to an empty document", () => {
		document.body.innerHTML = "";
		expect(keepRunsApart(document)).toBe(0);
	});
});

// The paper hangs a move that starts a column from the column's top, with no rule over it: a
// column of Moves opening on Alpha printed a rule parting it from nothing. Where columns start is
// layout, so the positions are given here as a browser would report them.
describe("markColumnTops", () => {
	it("marks the ruled blocks that start a column, and only those", () => {
		document.body.innerHTML = `<div class="stonetop-print-flow">
			<h2 class="stonetop-print-heading">Moves</h2>
			<article class="stonetop-print-move" data-top="20">Amulets</article>
			<article class="stonetop-print-move" data-top="0">Alpha</article>
			<article class="stonetop-print-move" data-top="40">Barkskin</article>
			<p class="stonetop-print-note" data-top="0">A note</p>
		</div>`;
		const flow = document.querySelector(".stonetop-print-flow");
		flow.getBoundingClientRect = () => ({ top: 100 });
		for (const el of flow.children) el.getBoundingClientRect = () => ({ top: 100 + Number(el.dataset.top ?? 0) });
		markColumnTops(document);
		expect([...flow.children].filter(el => el.classList.contains("is-column-top")).map(el => el.textContent)).toEqual(["Alpha"]);
	});
});

// Every character's spread names its Moves chain "moves". Gathered across the whole document,
// the Seeker's spread was poured into after the Lightbearer's: the Lightbearer's last two moves
// printed at the top of the Seeker's Moves, and the Seeker's own last move went over to a page of
// its own. With nothing overflowing (no layout here), pouring puts every block of a chain back in
// its run's first flow, so where each block ends up says which flows were one chain.
describe("pourChains", () => {
	it("pours a chain within its own run, never into another actor's flows of the same name", () => {
		document.body.innerHTML = [0, 1].map(run => `<section class="stonetop-print-page" data-print-run="${run}">
			<div class="stonetop-print-flow" data-print-chain="moves"><article>${run}a</article></div>
			<div class="stonetop-print-flow" data-print-chain="moves"><article>${run}b</article></div>
		</section>`).join("");
		const [first, second] = document.querySelectorAll(".stonetop-print-page");
		pourChains(second);
		const flows = page => [...page.querySelectorAll(".stonetop-print-flow")].map(f => [...f.children].map(c => c.textContent));
		expect(flows(first)).toEqual([["0a"], ["0b"]]);
		expect(flows(second)).toEqual([["1a", "1b"], []]);
	});
});

// What a page cannot hold goes to its run's ONE continuation page. Each overflowing flow once got
// a page of its own, and the steading printed its Notes, a line of Content and the end of a GM's
// improvement on three pages, each mostly empty.
// A steading's long Notes went to a continuation page whole, leaving the Notes box on its front
// empty (the user's print, 2026-12-08). Laid out by hand: jsdom has no layout.
// An insert's section heading is a heading and then a fine rule, two children of its flow: the rule
// must not stop the walk back, or "Instinct" and its rule end a page with its picks on the next.
describe("overflowedWithHeading", () => {
	it("carries a heading, and the rule under it, with the entries that overflow", () => {
		document.body.innerHTML = `<div class="stonetop-print-flow"><p>a</p><h2>Instinct</h2><hr class="stonetop-print-rule--fine"><ul data-right="200">pick</ul><p data-right="200">b</p></div>`;
		const flow = document.querySelector(".stonetop-print-flow");
		flow.getBoundingClientRect = () => ({ right: 100 });
		for (const el of flow.children) el.getBoundingClientRect = () => ({ right: Number(el.dataset.right ?? 50) });
		expect(overflowedWithHeading(flow).map(el => el.tagName)).toEqual(["H2", "HR", "UL", "P"]);
	});

	it("leaves a rule that heads nothing where it is", () => {
		document.body.innerHTML = `<div class="stonetop-print-flow"><p>a</p><p>b</p><hr><ul data-right="200">c</ul></div>`;
		const flow = document.querySelector(".stonetop-print-flow");
		flow.getBoundingClientRect = () => ({ right: 100 });
		for (const el of flow.children) el.getBoundingClientRect = () => ({ right: Number(el.dataset.right ?? 50) });
		expect(overflowedWithHeading(flow).map(el => el.tagName)).toEqual(["UL"]);
	});
});

describe("splitOverflowingProse", () => {
	/** A flow 100 wide; each child's right edge is its `data-right`. */
	function flowOf(html) {
		document.body.innerHTML = `<div class="stonetop-print-flow">${html}</div>`;
		const flow = document.querySelector(".stonetop-print-flow");
		flow.getBoundingClientRect = () => ({ right: 100 });
		for (const el of flow.children) el.getBoundingClientRect = () => ({ right: Number(el.dataset.right ?? 50) });
		return flow;
	}
	const parts = flow => [...flow.children].map(c => [c.className, c.textContent]);

	it("parts the prose that runs off the flow at its paragraphs, each heading with what follows it", () => {
		const flow = flowOf(`<h2>Notes</h2><div class="stonetop-print-prose" data-right="200"><h3>State</h3><p>a</p><p>b</p><ul><li>c</li></ul></div>`);
		expect(splitOverflowingProse(flow)).toBe(true);
		expect(parts(flow)).toEqual([["", "Notes"], ["stonetop-print-prose", "Statea"], ["stonetop-print-prose", "b"], ["stonetop-print-prose", "c"]]);
	});

	it("leaves prose of one paragraph, words loose in it, or anything but prose, whole", () => {
		for (const html of [
			`<div class="stonetop-print-prose" data-right="200"><p>one</p></div>`,
			`<div class="stonetop-print-prose" data-right="200">loose words<p>and a paragraph</p></div>`,
			`<div class="stonetop-print-entry" data-right="200"><p>a</p><p>b</p></div>`,
			`<div class="stonetop-print-prose"><p>a</p><p>b</p></div>`,
		]) {
			const flow = flowOf(html);
			expect(splitOverflowingProse(flow)).toBe(false);
			expect(flow.children).toHaveLength(1);
		}
	});
});

// The Ghost's Consequences, a list taller than a column, ran on past its half into the other
// insert (the user's print, 2026-12-08). Laid out by hand, as above.
describe("splitOverflowingTicks", () => {
	/** A flow 100 wide; each element's right edge is its `data-right`. */
	function flowOf(html) {
		document.body.innerHTML = `<div class="stonetop-print-flow">${html}</div>`;
		const flow = document.querySelector(".stonetop-print-flow");
		flow.getBoundingClientRect = () => ({ right: 100 });
		for (const el of flow.querySelectorAll("*")) el.getBoundingClientRect = () => ({ right: Number(el.dataset.right ?? 50) });
		return flow;
	}
	const rows = flow => [...flow.children].map(c => c.textContent);

	it("parts the list that runs off the flow before its first row that does", () => {
		const flow = flowOf(`<h3>Consequences</h3><ul class="stonetop-print-ticks" data-right="200"><li>a</li><li>b</li><li data-right="200">c</li><li data-right="200">d</li></ul>`);
		expect(splitOverflowingTicks(flow)).toBe(true);
		expect(rows(flow)).toEqual(["Consequences", "ab", "cd"]);
		expect(flow.children[2].className).toBe("stonetop-print-ticks");
	});

	it("leaves a list two abreast or along a line, or one whose first row is already off, whole", () => {
		for (const html of [
			`<ul class="stonetop-print-ticks stonetop-print-ticks--columns" data-right="200"><li>a</li><li data-right="200">b</li></ul>`,
			`<ul class="stonetop-print-ticks stonetop-print-ticks--inline" data-right="200"><li>a</li><li data-right="200">b</li></ul>`,
			`<ul class="stonetop-print-ticks" data-right="200"><li data-right="200">a</li><li data-right="200">b</li></ul>`,
			`<div class="stonetop-print-prose" data-right="200"><p>a</p><p data-right="200">b</p></div>`,
		]) {
			const flow = flowOf(html);
			expect(splitOverflowingTicks(flow)).toBe(false);
			expect(flow.children).toHaveLength(1);
		}
	});
});

describe("carryOver", () => {
	/** A run of two pages, each with one flow: its heading, then paragraphs. */
	function run() {
		document.body.innerHTML = `
			<section class="stonetop-print-page" data-print-run="0" data-print-owner="Stonetop">
				<div class="stonetop-print-flow"><h2 class="stonetop-print-heading">Notes <span class="stonetop-print-heading-note">for the GM</span></h2><p>n1</p><p>n2</p></div>
			</section>
			<section class="stonetop-print-page" data-print-run="0" data-print-owner="Stonetop">
				<div class="stonetop-print-flow"><h2>Content</h2><p>c1</p><div class="stonetop-print-write-in"></div><h2>The Line</h2><p>l1</p></div>
			</section>
			<section class="stonetop-print-page" data-print-run="1" data-print-owner="Maelis"></section>`;
		return [...document.querySelectorAll(".stonetop-print-page")];
	}
	const children = flow => [...flow.children].map(c => c.textContent.trim());
	const carry = (page, from) => {
		const flow = page.querySelector(".stonetop-print-flow");
		return carryOver(document, page, flow, [...flow.children].slice(from));
	};

	it("puts every page's leftovers on one page at the end of the run, each under what it continues", () => {
		const [notes, content, maelis] = run();
		const first = carry(notes, 2);
		const second = carry(content, 2);
		expect(second).toBe(first);
		expect(first.previousElementSibling).toBe(content);
		expect(first.nextElementSibling).toBe(maelis);
		expect(first.querySelector(".stonetop-print-continued").textContent).toBe("Stonetop, continued");
		// Room to write in is not carried to the top of a page, and a group that opens on its own
		// heading needs no caption.
		expect(children(first.querySelector(".stonetop-print-flow"))).toEqual(["Notes, continued", "n2", "The Line", "l1"]);
		expect(content.querySelector(".stonetop-print-write-in")).toBeNull();
	});

	it("starts a further page when the continuation page itself overflows, still naming the group", () => {
		const [notes] = run();
		const first = carry(notes, 1);
		const flow = first.querySelector(".stonetop-print-flow");
		const next = carryOver(document, first, flow, [...flow.children].slice(2));
		expect(next).not.toBe(first);
		expect(first.nextElementSibling).toBe(next);
		expect(children(next.querySelector(".stonetop-print-flow"))).toEqual(["Notes, continued", "n2"]);
	});

	describe("a run with a page of one insert (Aerin's Followers, the user's print 2026-12-08)", () => {
		/** Cover, spread, then the Followers insert alone on its page; then the next character. */
		function withFollowers() {
			document.body.innerHTML = `
				<section class="stonetop-print-page stonetop-print-page--halves" data-print-run="0" data-print-owner="Aerin"><div class="stonetop-print-half"></div><div class="stonetop-print-half"></div></section>
				<section class="stonetop-print-page" data-print-run="0" data-print-owner="Aerin">
					<div class="stonetop-print-flow"><h2>Introductions</h2><p>i5</p><p>i6</p></div>
				</section>
				<section class="stonetop-print-page stonetop-print-page--halves" data-print-run="0" data-print-owner="Aerin"><div class="stonetop-print-half"><div class="stonetop-print-flow"><p>f1</p><p>f2</p></div></div></section>
				<section class="stonetop-print-page" data-print-run="1" data-print-owner="Maelis"></section>`;
			return [...document.querySelectorAll(".stonetop-print-page")];
		}

		it("carries into that page's empty half, adding no page", () => {
			const [, spread, followers] = withFollowers();
			const target = carry(spread, 2);
			expect(target).toBe(followers);
			expect(document.querySelectorAll(".stonetop-print-page")).toHaveLength(4);
			const half = followers.querySelectorAll(":scope > .stonetop-print-half")[1];
			expect(half.classList.contains("stonetop-print-half--continued")).toBe(true);
			expect(half.querySelector(".stonetop-print-continued").textContent).toBe("Aerin, continued");
			expect(children(half.querySelector(".stonetop-print-flow"))).toEqual(["Introductions, continued", "i6"]);
		});

		it("puts a later page's leftovers in the same half", () => {
			const [, spread, followers] = withFollowers();
			carry(spread, 2);
			expect(carry(followers, 1)).toBe(followers);
			expect(followers.querySelectorAll(".stonetop-print-half--continued")).toHaveLength(1);
			expect(followers.querySelectorAll(".stonetop-print-half")).toHaveLength(2);
		});

		it("goes on to a page at the run's end when the half itself overflows", () => {
			const [, spread, followers, maelis] = withFollowers();
			carry(spread, 1);
			const flow = followers.querySelector(".stonetop-print-half--continued .stonetop-print-flow");
			const next = carryOver(document, followers, flow, [...flow.children].slice(2));
			expect(next.classList.contains("stonetop-print-page--continued")).toBe(true);
			expect(next.previousElementSibling).toBe(followers);
			expect(next.nextElementSibling).toBe(maelis);
		});

		it("leaves a page whose halves are both full alone", () => {
			const [cover, spread] = withFollowers();
			document.querySelectorAll(".stonetop-print-page--halves")[1].remove();
			const target = carry(spread, 2);
			expect(target.classList.contains("stonetop-print-page--continued")).toBe(true);
			expect(cover.querySelectorAll(".stonetop-print-half")).toHaveLength(2);
		});
	});

	it("carries nothing, and makes no page, for blocks that are only room to write in", () => {
		document.body.innerHTML = `<section class="stonetop-print-page" data-print-run="0"><div class="stonetop-print-flow"><p>x</p><div class="stonetop-print-write-in"></div></div></section>`;
		const page = document.querySelector(".stonetop-print-page");
		expect(carryOver(document, page, page.firstElementChild, [page.querySelector(".stonetop-print-write-in")])).toBeNull();
		expect(document.querySelectorAll(".stonetop-print-page")).toHaveLength(1);
	});

	it("names blocks off a chain by the heading over the chain's first flow, and keeps a playbook's look on each", () => {
		document.body.innerHTML = `<section class="stonetop-print-page stonetop-print-book-rows" data-print-run="0">
			<h2>Moves <span class="stonetop-print-heading-note">You start with...</span></h2>
			<div class="stonetop-print-flow" data-print-chain="moves"><article>a</article></div>
			<div class="stonetop-print-flow" data-print-chain="moves"><article>b</article><article>c</article></div>
		</section>`;
		const page = document.querySelector(".stonetop-print-page");
		const right = page.querySelectorAll(".stonetop-print-flow")[1];
		const target = carryOver(document, page, right, [...right.children].slice(1));
		const flow = target.querySelector(".stonetop-print-flow");
		expect(children(flow)).toEqual(["Moves, continued", "c"]);
		expect(flow.querySelector("article").classList.contains("stonetop-print-book-rows")).toBe(true);
	});

	// An insert's rows carried to a continuation (the Followers page's empty half, which is in no
	// insert) keep the book's box and indent, the Inventory's narrower one included. The indent is
	// set on the flow here: the test DOM does not inherit a custom property into getComputedStyle.
	it("keeps an insert's row look, and its own indent, on what it carries", () => {
		document.body.innerHTML = `<section class="stonetop-print-page" data-print-run="0">
			<div class="stonetop-print-insert stonetop-print-book-rows">
				<div class="stonetop-print-flow" style="--stonetop-print-box-row-indent: 1.33em"><ul>a</ul><ul>b</ul></div>
			</div>
		</section>`;
		const page = document.querySelector(".stonetop-print-page");
		const flow = page.querySelector(".stonetop-print-flow");
		const target = carryOver(document, page, flow, [flow.children[1]]);
		const carried = target.querySelector(".stonetop-print-flow > ul");
		expect(carried.classList.contains("stonetop-print-book-rows")).toBe(true);
		expect(carried.style.getPropertyValue("--stonetop-print-box-row-indent")).toBe("1.33em");
	});
});

describe("printModel's runs", () => {
	let sheets;
	beforeAll(async () => {
		sheets = await Promise.all(["the-seeker", "the-heavy"].map(slug => gatherLiveSheet(slug)));
	});

	it("numbers each character's pages, inserts and all, as one run", () => {
		const { pages } = printModel({ sheets });
		const runs = [...new Set(pages.map(p => p.run))];
		expect(runs).toEqual([0, 1]);
		for (const run of runs) expect(new Set(pages.filter(p => p.run === run).map(p => p.owner)).size).toBe(1);
		// A run is one stretch of pages: the next starts where it ends.
		expect(pages.map(p => p.run)).toEqual([...pages.map(p => p.run)].sort((a, b) => a - b));
	});

	it("starts each character on the front of a sheet: the cover, then the spread on its back", () => {
		const { pages } = printModel({ sheets });
		for (const run of [0, 1]) {
			const own = pages.filter(p => p.run === run);
			expect(own.slice(0, 2).map(p => p.kind)).toEqual(["halves", "spread"]);
			expect(own[0].cover).toBeTruthy();
		}
	});

	it("gives the People one run after everyone else's", () => {
		const npc = { type: "npc", name: "Afon" };
		const { pages } = printModel({ sheets: [npc, ...sheets] });
		// Chosen first, printed last, on a run of its own.
		expect(pages.at(-1)).toMatchObject({ owner: "Afon", run: 2 });
		expect(pages.filter(p => p.run === 2)).toHaveLength(1);
	});

	// A follower is on its character's inserts already, from its card (printedSheets).
	describe("a follower chosen with its character", () => {
		const seeker = () => ({ ...sheets[0], id: "seeker" });
		const afon = { type: "npc", name: "Afon", system: {}, moves: [], follower: true, followerOf: "seeker" };
		const people = model => model.pages.filter(p => p.inserts?.[0]?.title === "People");

		it("prints once, on the inserts, with no People card of its own", () => {
			const model = printModel({ sheets: [seeker(), afon] });
			expect(people(model)).toEqual([]);
			expect(model.title).toBe(sheets[0].name);
		});

		it("still prints as a card when chosen alone, or with someone else's character", () => {
			expect(people(printModel({ sheets: [afon] }))).toHaveLength(1);
			expect(people(printModel({ sheets: [{ ...sheets[1], id: "heavy" }, afon] }))).toHaveLength(1);
		});

		it("leaves every other NPC chosen with it in", () => {
			const tam = { type: "npc", name: "Tam", system: {}, moves: [] };
			expect(printedSheets([seeker(), afon, tam]).map(s => s.name)).toEqual([sheets[0].name, "Tam"]);
		});
	});
});

// A follower is printed with its character, so the chooser does not offer it on its own.
describe("the chooser's People list", () => {
	const { listed, row } = PRINT_KINDS.npc.group;

	it("leaves out a follower", () => {
		expect(listed({}, { followerCard: () => ({ character: { name: "Aldra" } }) })).toBe(false);
	});

	it("offers anyone else, with their occupation", () => {
		expect(listed({}, { followerCard: () => null })).toBe(true);
		expect(row({ system: { occupation: "Shepherd" } })).toEqual({ hint: "Shepherd" });
		expect(row({ system: {} })).toEqual({ hint: "" });
	});
});
