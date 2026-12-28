import { describe, it, expect } from "vitest";
import fs from "node:fs";
import {
	formatCustomMoveDescription,
	customMoveDescriptionToPlainText,
	savedCustomMoveDescription,
} from "../../module/utils/custom-move-text.js";
import { escHtml } from "../../module/utils/strings.js";
import { formatPlaybookText, formatPlaybookInline } from "../../module/playbooks/playbook-text.js";

describe("formatCustomMoveDescription", () => {
	it("returns '' for blank input", () => {
		expect(formatCustomMoveDescription("")).toBe("");
		expect(formatCustomMoveDescription("   \n  ")).toBe("");
		expect(formatCustomMoveDescription(null)).toBe("");
	});

	it("wraps blank-line-separated blocks into paragraphs", () => {
		expect(formatCustomMoveDescription("first\n\nsecond")).toBe("<p>first</p><p>second</p>");
	});

	it("turns single newlines into <br> within a paragraph", () => {
		expect(formatCustomMoveDescription("line one\nline two")).toBe("<p>line one<br>line two</p>");
	});

	it("escapes &, < and > so no live markup is stored", () => {
		expect(formatCustomMoveDescription("a < b & c > d")).toBe("<p>a &lt; b &amp; c &gt; d</p>");
	});

	// A move's "pick 1" is ticked from a <ul> wherever the move is posted (chat.js#pickableMoveDescription),
	// so a list has to be writable: lines opening with a dash and a space.
	it("turns dashed lines into a list, under the paragraph that leads into it", () => {
		expect(formatCustomMoveDescription("When you read the smoke, pick 1:\n- It warns you\n- It ***beckons*** you\nThen go on."))
			.toBe("<p>When you read the smoke, pick 1:</p><ul><li>It warns you</li><li>It <strong><em>beckons</em></strong> you</li></ul><p>Then go on.</p>");
		expect(formatCustomMoveDescription("Pick 1:\n\n- A <b>\n- B")).toBe("<p>Pick 1:</p><ul><li>A &lt;b&gt;</li><li>B</li></ul>");
	});

	it("leaves a dash that is not a list as text", () => {
		expect(formatCustomMoveDescription("Take -1 forward\n-not a list\n-\nwell - maybe")).toBe("<p>Take -1 forward<br>-not a list<br>-<br>well - maybe</p>");
	});

	it("gives a list back as its dashed lines, and the same markup again", () => {
		const html = "<p>Pick 1:</p><ul><li>It warns you</li><li>It <strong>beckons</strong> you &amp; yours</li></ul><p>Then go on.</p>";
		const plain = customMoveDescriptionToPlainText(html);
		expect(plain).toBe("Pick 1:\n\n- It warns you\n- It **beckons** you & yours\n\nThen go on.");
		expect(formatCustomMoveDescription(plain)).toBe(html);
	});

	// Foundry's editor writes a <p> inside every item. Each one read back as a list of its own, and a
	// posted move is ticked from its first list alone (chat.js#firstOptionList), so one option was left.
	it("reads a list written in Foundry's editor back as one list", () => {
		const both = "Pick 1:\n\n- one\n- two **bold**\n\nThen go on.";
		for (const html of [
			"<p>Pick 1:</p><ul><li><p>one</p></li><li><p>two <strong>bold</strong></p></li></ul><p>Then go on.</p>",
			"<p>Pick 1:</p>\n<ul>\n\t<li>\n\t\t<p>one</p>\n\t</li>\n\t<li>two <strong>bold</strong></li>\n</ul>\n<p>Then go on.</p>",
			"<p>Pick 1:</p><ol><li><p>one</p></li><li><p>two <strong>bold</strong></p></li></ol><p>Then go on.</p>",
		]) {
			expect(customMoveDescriptionToPlainText(html)).toBe(both);
		}
		expect(formatCustomMoveDescription(both).match(/<ul>/g)).toHaveLength(1);
	});

	it("keeps an item to its one line, whatever is inside it", () => {
		expect(customMoveDescriptionToPlainText("<ul><li><p>one</p><p>more</p></li><li>two<br>lines</li><li><p></p></li></ul>"))
			.toBe("- one more\n- two lines");
		expect(customMoveDescriptionToPlainText("<ul><li><p>Choose 1:</p><ul><li><p>a</p></li><li><p>b</p></li></ul></li><li><p>c</p></li></ul>"))
			.toBe("- Choose 1:\n- a\n- b\n- c");
	});

	it("starts a list on a line of its own, and keeps two lists apart", () => {
		expect(customMoveDescriptionToPlainText("Pick 1:<ul><li>one</li></ul>")).toBe("Pick 1:\n- one");
		expect(customMoveDescriptionToPlainText("<ul><li>a</li></ul><ul><li>b</li></ul>")).toBe("- a\n\n- b");
	});

	it("prints the book's bold-italic trigger from asterisks, and nothing else as markup", () => {
		expect(formatCustomMoveDescription("When you ***commune***, roll +WIS: **on a 10+**, *she* speaks"))
			.toBe("<p>When you <strong><em>commune</em></strong>, roll +WIS: <strong>on a 10+</strong>, <em>she</em> speaks</p>");
		// Emphasis wraps ESCAPED text: a tag inside asterisks is still just text.
		expect(formatCustomMoveDescription("***<img src=x onerror=alert(1)>***"))
			.toBe("<p><strong><em>&lt;img src=x onerror=alert(1)&gt;</em></strong></p>");
		// A lone asterisk, or one pair split by a line, is left as typed.
		expect(formatCustomMoveDescription("2 * 3\nand *this\none*")).toBe("<p>2 * 3<br>and *this<br>one*</p>");
	});

	it("nests italic inside bold and bold inside italic", () => {
		expect(formatCustomMoveDescription("**When you *really* try**, roll +STR"))
			.toBe("<p><strong>When you <em>really</em> try</strong>, roll +STR</p>");
		expect(formatCustomMoveDescription("*When you **really** try*"))
			.toBe("<p><em>When you <strong>really</strong> try</em></p>");
	});

	it("leaves asterisks used as arithmetic alone", () => {
		expect(formatCustomMoveDescription("Deal d6 * 2 damage, or d4 * 3")).toBe("<p>Deal d6 * 2 damage, or d4 * 3</p>");
		expect(formatCustomMoveDescription("d6*2 or d4*3")).toBe("<p>d6*2 or d4*3</p>");
		expect(formatCustomMoveDescription("**Deal d6 * 2**")).toBe("<p><strong>Deal d6 * 2</strong></p>");
	});

	it("round-trips emphasised text through the edit form", () => {
		const typed = "When you ***act***, roll +INT: **on a 7+**, *choose 1*.\n\nThen rest.";
		expect(customMoveDescriptionToPlainText(formatCustomMoveDescription(typed))).toBe(typed);
		for (const nested of ["**When you *really* try**", "*When you **really** try*", "Deal d6 * 2, or d4 * 3"]) {
			expect(customMoveDescriptionToPlainText(formatCustomMoveDescription(nested))).toBe(nested);
		}
	});

	it("neutralizes script/handler injection attempts", () => {
		const out = formatCustomMoveDescription("<img src=x/onerror=alert(1)>");
		expect(out).not.toContain("<img");
		expect(out).toBe("<p>&lt;img src=x/onerror=alert(1)&gt;</p>");
	});

	it("does not misread plain prose containing '<' before a letter (the a<b case)", () => {
		expect(formatCustomMoveDescription("roll when a<b holds")).toBe("<p>roll when a&lt;b holds</p>");
	});
});

describe("customMoveDescriptionToPlainText", () => {
	it("reverses formatCustomMoveDescription for editing", () => {
		const cases = [
			"first\n\nsecond", "line one\nline two", "a < b & c > d", "roll when a<b holds",
			`she said "hi" & left`, "it's a trap", `mix < > " ' & all`,
		];
		for (const text of cases) {
			expect(customMoveDescriptionToPlainText(formatCustomMoveDescription(text))).toBe(text);
		}
	});

	// Guard against the escaper/decoder drifting apart: the plain-text decoder hand-codes the
	// inverse of escHtml's escape table, so if escHtml ever escapes a NEW character the decoder
	// doesn't reverse, the edit form would show a raw entity. Scan ASCII, find every character
	// escHtml actually changes, and assert each one still round-trips losslessly.
	it("round-trips every character escHtml escapes", () => {
		for (let code = 0; code < 0x80; code++) {
			const ch = String.fromCharCode(code);
			if (escHtml(ch) === ch) continue; // escHtml leaves this char untouched
			const text = `x${ch}y`;
			expect(
				customMoveDescriptionToPlainText(formatCustomMoveDescription(text)),
				`char U+${code.toString(16).padStart(4, "0")} (${JSON.stringify(ch)}) must round-trip`,
			).toBe(text);
		}
	});

	// Foundry's editor stores a non-breaking space as an entity escHtml never writes, and the box showed it.
	it("reads a non-breaking space as a space, and leaves one that was typed out alone", () => {
		expect(customMoveDescriptionToPlainText("<p>roll&nbsp;+STR&#160;now</p>")).toBe("roll +STR now");
		expect(customMoveDescriptionToPlainText(formatCustomMoveDescription("type &nbsp; here"))).toBe("type &nbsp; here");
	});

	it("keeps a heading, a quote and a table's rows on lines of their own", () => {
		expect(customMoveDescriptionToPlainText("<h3>When you climb</h3><p>roll +STR</p><blockquote>Up</blockquote>Then rest."))
			.toBe("When you climb\n\nroll +STR\n\nUp\n\nThen rest.");
		const row = (tag, ...cells) => `<tr>\n${cells.map(cell => `<${tag}><p>${cell}</p></${tag}>`).join("\n")}\n</tr>`;
		expect(customMoveDescriptionToPlainText(`<table>\n<thead>\n${row("th", "1d4", "What")}\n</thead>\n<tbody>\n${row("td", "1", "Fall")}\n${row("td", "2", "Slip")}\n</tbody>\n</table>\n<p>Then rest.</p>`))
			.toBe("1d4 What\n1 Fall\n2 Slip\n\nThen rest.");
	});

	it("types bold and italic back as asterisks, and strips any other tag", () => {
		expect(customMoveDescriptionToPlainText("<p>hi <strong>there</strong></p>")).toBe("hi **there**");
		expect(customMoveDescriptionToPlainText("<p>When you <strong><em>act</em></strong>, <em>roll</em></p>")).toBe("When you ***act***, *roll*");
		expect(customMoveDescriptionToPlainText("<p>When you <em><strong>act</strong></em></p>")).toBe("When you ***act***");
		expect(customMoveDescriptionToPlainText("<p>hi <span class=\"x\">there</span></p>")).toBe("hi there");
		expect(customMoveDescriptionToPlainText("")).toBe("");
		expect(customMoveDescriptionToPlainText(null)).toBe("");
	});
});

// The text box holds less than Foundry's editor writes, so a save that rebuilt a description nobody had
// touched took its headings, numbering, tables and links with it.
describe("savedCustomMoveDescription", () => {
	const RICH = "<h3>When you climb</h3><p>roll&nbsp;+STR:</p><ol><li><p>Up</p></li></ol><table><tr><td>1</td><td>Fall</td></tr></table><p><a href=\"https://example.com\">more</a></p>";
	const shown = customMoveDescriptionToPlainText(RICH);

	it("gives back the stored markup when the text is as the box showed it", () => {
		expect(savedCustomMoveDescription(shown, RICH)).toBe(RICH);
		// A browser's own line endings, and space at either end, are not an edit.
		expect(savedCustomMoveDescription(`${shown.replace(/\n/g, "\r\n")}\n`, RICH)).toBe(RICH);
	});

	it("builds it from the text once that has changed, or when nothing was stored", () => {
		expect(savedCustomMoveDescription(`${shown}\n\nThen rest.`, RICH)).toBe(formatCustomMoveDescription(`${shown}\n\nThen rest.`));
		expect(savedCustomMoveDescription("", RICH)).toBe("");
		for (const none of ["", null, undefined]) expect(savedCustomMoveDescription("a <b>", none)).toBe("<p>a &lt;b&gt;</p>");
	});
});

// The key under the text box (templates/dialogs/partials/format-key.hbs) shows what to type beside
// how it comes out. Each typed sample is run through the formatter here, so the key cannot promise
// something the text box does not do.
describe("the formatting key under the text box", () => {
	const read = (rel) => fs.readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
	const key = JSON.parse(read("languages/en.json")).stonetop.character.moves.custom.formatKey;
	const hbs = read("templates/dialogs/partials/format-key.hbs");

	it("types what the formatter reads", () => {
		for (const typed of [key.triggerTyped, key.boldItalicTyped]) {
			expect(formatCustomMoveDescription(typed)).toMatch(/^<p><strong><em>[^<*]+<\/em><\/strong><\/p>$/);
		}
		expect(formatCustomMoveDescription(key.boldTyped)).toMatch(/^<p><strong>[^<*]+<\/strong><\/p>$/);
		expect(formatCustomMoveDescription(key.italicTyped)).toMatch(/^<p><em>[^<*]+<\/em><\/p>$/);
		expect(formatCustomMoveDescription(key.listTyped)).toMatch(/^<ul><li>[^<]+<\/li><\/ul>$/);
	});

	// The Playbook Builder's boxes go through playbook-text.js, which reads the same marks.
	it("types what a playbook's text reads too", () => {
		for (const typed of [key.triggerTyped, key.boldItalicTyped, key.boldTyped, key.italicTyped, key.listTyped]) {
			expect(formatPlaybookText(typed)).toBe(formatCustomMoveDescription(typed));
		}
		expect(formatPlaybookInline(key.boldTyped)).toMatch(/^<strong>[^<*]+<\/strong>$/);
	});

	it("shows each row as it comes out", () => {
		const row = (typed, shown) => new RegExp(`formatKey\\.${typed}"\\}\\}</span>\\s*<span[^>]*>${shown}`);
		expect(hbs).toMatch(row("triggerTyped", "<strong><em>\\{\\{"));
		expect(hbs).toMatch(row("boldItalicTyped", "<strong><em>\\{\\{"));
		expect(hbs).toMatch(row("boldTyped", "<strong>\\{\\{"));
		expect(hbs).toMatch(row("italicTyped", "<em>\\{\\{"));
		expect(hbs).toMatch(/formatKey\.listTyped"\}\}<\/span>\s*<span class="stonetop-format-key-bullet"/);
		// A one-line box makes no list, so its key shows no list row.
		expect(hbs).toMatch(/\{\{#unless this\.noList\}\}[^]*formatKey\.listTyped[^]*\{\{\/unless\}\}/);
	});

	// A move and a letter save through savedCustomMoveDescription; a background through
	// formatPlaybookText; an introduction's step 3 through formatPlaybookInline, which makes no list.
	it("sits under each text box that reads the marks", () => {
		expect(read("templates/dialogs/custom-move.hbs")).toMatch(/name="description"[^]*?<\/textarea>\s*\{\{> "stonetop\.format-key"\}\}/);
		expect(read("templates/dialogs/love-letter.hbs")).toMatch(/name="description"[^]*?<\/textarea>\s*\{\{> "stonetop\.format-key" noTrigger=true\}\}/);
		const builder = read("templates/dialogs/playbook-builder.hbs");
		expect(builder).toMatch(/backgrounds\.\{\{this\.ref\}\}\.description"[^]*?<\/textarea>\s*\{\{> "stonetop\.format-key" bullets=true\}\}/);
		// A homebrew move's list is ticked from its card like any move's, so its key is the move window's.
		expect(builder).toMatch(/moves\.\{\{this\.ref\}\}\.description"[^]*?<\/textarea>\s*\{\{> "stonetop\.format-key"\}\}/);
		expect(builder).toMatch(/introductions\.step3"[^>]*>\s*\{\{> "stonetop\.format-key" noTrigger=true noList=true\}\}/);
		expect(builder).not.toMatch(/asterisks|\*\*\*bold italic\*\*\*/);
	});
});
