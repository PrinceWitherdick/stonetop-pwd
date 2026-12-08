import { describe, it, expect } from "vitest";
import { markHtml, markRow, printHtml, printText } from "../../module/print/print-text.js";

// Sheet HTML made fit for paper (module/print/print-text.js). The print frame is a document with
// no script and no controls, so this is also the one gate a description passes on its way in.

describe("printHtml", () => {
	it("keeps the book's emphasis and drops every attribute", () => {
		expect(printHtml('<p class="x" data-tooltip="hi">When you <strong><em>leap</em></strong>, roll.</p>'))
			.toBe("<p>When you <strong><em>leap</em></strong>, roll.</p>");
	});

	it("turns a content link and an inline roll into their words", () => {
		expect(printHtml("See @UUID[Compendium.x.y.Item.abc]{Defy Danger} and roll [[/r 1d6]]{a die} or [[/r 2d4]]."))
			.toBe("See Defy Danger and roll a die or 2d4.");
		expect(printHtml('Ask <a class="content-link" data-uuid="Actor.1">Aerin</a>.')).toBe("Ask Aerin.");
	});

	it("lets nothing interactive or scripted through", () => {
		const out = printHtml('<p onclick="x()">a<script>alert(1)</script><button>Roll</button><input value="q"><img src=x onerror=y><style>p{}</style></p>');
		expect(out).toBe("<p>a</p>");
	});

	it("drops a Font Awesome icon, which the frame has no font for", () => {
		expect(printHtml('<p><i class="fas fa-dice-d6" aria-hidden="true"></i> Roll</p>')).toBe("<p> Roll</p>");
		// An <i> that is italics stays.
		expect(printHtml("<i>close</i>")).toBe("<i>close</i>");
	});

	it("draws the packs' marks as pictures, and leaves the ones inside a tag's own text alone", () => {
		const out = printHtml("<p>◇ bee smokers, ○○ uses, □ tick, ◆ taken</p>");
		expect(out).not.toMatch(/[◇○□◆]/);
		expect((out.match(/stonetop-print-mark--diamond/g) ?? []).length).toBe(2);
		expect((out.match(/stonetop-print-mark--circle/g) ?? []).length).toBe(2);
		expect((out.match(/stonetop-print-mark--box/g) ?? []).length).toBe(1);
		expect(out).toContain("diamond_selected.svg");
	});

	it("gives a list item the spiral bullet", () => {
		const out = printHtml("<ul><li>One</li><li>Two</li></ul>");
		expect((out.match(/<li><img class="stonetop-print-mark stonetop-print-mark--spiral stonetop-print-mark--mid"/g) ?? []).length).toBe(2);
	});

	// The bullet is the first thing on the item's line, so a paragraph round the words would
	// leave it on a line of its own.
	it("takes the paragraph off a list item that is one", () => {
		expect(printHtml("<ul><li><p>One</p></li></ul>")).toMatch(/^<ul><li><img [^>]+>One<\/li><\/ul>$/);
	});

	// A GM's notes (the steading's Notes tab) carry headings, quotations and tables.
	it("keeps the sense of structure the pages have no block for", () => {
		expect(printHtml("<h2>The State of Stonetop</h2>")).toBe("<h3>The State of Stonetop</h3>");
		expect(printHtml("<blockquote>A village is only as strong as its wall.</blockquote>")).toBe("<p>A village is only as strong as its wall.</p>");
		expect(printHtml("<table><tr><th>Roll</th><th>The season</th></tr><tr><td>10+</td><td>Bountiful</td></tr></table>"))
			.toBe("Roll: The season<br>10+: Bountiful<br>");
	});

	it("answers an empty description with nothing", () => {
		expect(printHtml(null)).toBe("");
		expect(printHtml("")).toBe("");
	});
});

describe("printText", () => {
	it("escapes what a player typed", () => {
		expect(printText('<b>"Fen" & co</b>')).toBe("&lt;b&gt;&quot;Fen&quot; &amp; co&lt;/b&gt;");
	});
});

describe("the marks", () => {
	// A background-image prints only when the reader ticks "Background graphics".
	it("are pictures, never backgrounds", () => {
		for (const kind of ["box", "diamond", "spiral"]) expect(markHtml(kind)).toMatch(/^<img class="stonetop-print-mark stonetop-print-mark--\w+" src="assets\/icons\/[\w/.-]+\.svg" alt="">$/);
		expect(markHtml("circle")).toMatch(/^<svg class="stonetop-print-mark stonetop-print-mark--circle"[^>]*aria-hidden="true">/);
		expect(markHtml("box")).not.toMatch(/style=/);
	});

	// The middle of lowercase words is lower than the middle of capitals, and a mark follows the
	// words it stands beside. In running prose it stands beside both.
	it("are seated for the words beside them", () => {
		expect(markHtml("box", false, "fresh-faced")).toContain("stonetop-print-mark--low");
		expect(markHtml("circle", false, "weakened")).toContain("stonetop-print-mark--low");
		expect(markHtml("box", false, "Enfys, your acolyte")).not.toMatch(/--low|--mid/);
		expect(markHtml("box", false, "2 uses")).not.toMatch(/--low|--mid/);
		expect(markHtml("box", false, "<em>retriever</em>")).toContain("stonetop-print-mark--low");
		expect(markHtml("box")).not.toMatch(/--low|--mid/);
		expect(printHtml("<p>◇ bee smokers</p>")).toContain("stonetop-print-mark--diamond stonetop-print-mark--mid");
	});

	it("tick and fill", () => {
		expect(markHtml("box", true)).toContain("checkbox-checked.svg");
		expect(markHtml("box")).toContain("checkbox.svg");
		expect(markHtml("circle", true)).toContain('fill="currentColor"');
		expect(markHtml("circle")).toContain('fill="none"');
	});

	it("fills the first of a row and leaves the rest", () => {
		const row = markRow("box", 3, 2);
		expect((row.match(/<img/g) ?? []).length).toBe(3);
		expect((row.match(/checkbox-checked\.svg/g) ?? []).length).toBe(2);
		expect(markRow("circle", 0)).toBe("");
	});
});
