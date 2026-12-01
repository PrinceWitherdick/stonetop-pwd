import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { readCss, readRepo, repoPath, splitSelectorList } from "../fakes/css.js";
import { openingTags, templateSources } from "../fakes/hbs.js";

// Markup printed into a flex or grid box goes in one element of its own.
//
// Bare there (`<li class="a-row"><input> {{{html}}}</li>`), every bold word, link and run of text in
// it becomes an item of the box: the spaces at its edges are dropped, the box's gap opens round it
// and a long line breaks into columns. "the power of  Danu  ?" is what that looked like in Character
// Introductions. It is invisible until the data holds a tag, so it is checked over every template.
//
// What it cannot see: a box laid out by its place or its tag alone (`.a > span`), one given its class
// by a mustache, and markup built in JavaScript.

// Boxes whose printed markup is whole elements, each meant as an item.
const BLOCKS = new Set(["stonetop-content-picker", "stonetop-relmap-pages-strip", "steading-header"]);

/** A selector written out once per choice of its `:is()` and `:where()`. */
function expand(selector) {
	const either = /:(?:is|where)\(([^()]*)\)/.exec(selector);
	return either ? splitSelectorList(either[1]).flatMap(one => expand(selector.replace(either[0], one))) : [selector];
}

const NARROWING = /:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g;
const STATE = /\[[^\]]*\]|:[\w-]+(?:\([^()]*\))?/g;

/**
 * The last compound of every rule in `css` that lays its box out as flex or grid, as `{ tag, classes }`.
 * A state, attribute or `:not()` on it is dropped: the box is one whenever that holds.
 */
function boxesIn(css) {
	return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.filter(([, , body]) => /(?:^|[;\s])display:\s*(?:inline-)?(?:flex|grid)\b/.test(body))
		.flatMap(([, prelude]) => splitSelectorList(prelude))
		.filter(selector => !selector.includes("::"))
		.flatMap(selector => expand(selector.replace(NARROWING, "")))
		.map(selector => selector.replace(STATE, "").trim().split(/[\s>+~]+/).pop())
		.filter(compound => /^[a-z0-9]*(?:\.[\w-]+)+$/i.test(compound))
		.map(compound => {
			const [tag, ...classes] = compound.split(".");
			return { tag, classes };
		});
}

const BOXES = boxesIn(readCss());

const isBox = (name, classes, boxes) => boxes.some(box =>
	(!box.tag || box.tag === name) && box.classes.every(c => classes.includes(c)));

const VOID = new Set(["br", "hr", "img", "input", "wbr"]);

/** Does `{{{…}}}` stand in `box` itself, rather than in an element inside it? */
function printsBare(text, box, tagAt) {
	let depth = 0;
	for (let i = box.end; i < text.length;) {
		const tag = tagAt.get(i);
		if (tag) {
			if (!VOID.has(tag.name)) depth++;
			i = tag.end;
		} else if (text.startsWith("</", i)) {
			if (--depth < 0) return false;
			i = text.indexOf(">", i) + 1 || text.length;
		} else if (text.startsWith("{{{", i)) {
			if (depth === 0) return true;
			i = text.indexOf("}}}", i) + 3;
		} else if (text.startsWith("{{", i)) {
			i = text.indexOf("}}", i) + 2;
		} else i++;
	}
	return false;
}

/** The flex and grid boxes in a template that have `{{{…}}}` standing bare in them. */
function bareHtml(source, boxes = BOXES) {
	const text = source.replace(/\{\{!--[\s\S]*?--\}\}/g, m => m.replace(/[^\n]/g, " "));
	const tags = openingTags(text);
	const tagAt = new Map(tags.map(tag => [tag.start, tag]));
	return tags.filter(tag => {
		const raw = tag.attrs.find(a => a.name === "class")?.raw ?? "";
		const classes = raw.replace(/\{\{[\s\S]*?\}\}/g, " ").split(/\s+/);
		return isBox(tag.name, classes, boxes) && !classes.some(c => BLOCKS.has(c)) && printsBare(text, tag, tagAt);
	}).map(tag => `<${tag.name}> line ${text.slice(0, tag.start).split("\n").length}`);
}

describe("markup printed into a flex or grid box", () => {
	it("is in one element of its own, in every template", () => {
		const found = templateSources().flatMap(({ rel, source }) => bareHtml(source).map(at => `${rel}: ${at}`));
		expect(found).toEqual([]);
	});

	it("is caught bare, behind an icon or a checkbox, and left alone in a span", () => {
		const li = "stonetop-intros-question-static";
		expect(bareHtml(`<li class="${li}{{#if isUsed}} is-used{{/if}}">{{{this.html}}}</li>`)).toHaveLength(1);
		expect(bareHtml(`<li class="${li}">{{!-- why --}}<i class="fas fa-lock"></i> {{{this.html}}}</li>`)).toHaveLength(1);
		expect(bareHtml(`<li class="${li}"><input type="checkbox" {{#if on}}checked{{/if}}> {{{this.html}}}</li>`)).toHaveLength(1);
		expect(bareHtml(`<li class="${li}"><span>{{{this.html}}}</span></li>`)).toEqual([]);
		expect(bareHtml(`<li class="stonetop-no-such-row">{{{this.html}}}</li>`)).toEqual([]);
	});

	it.each([
		["words", "Ask: {{{this.html}}}"],
		["a value", "{{this.name}} {{{this.html}}}"],
		["an element", "<strong>Ask</strong> {{{this.html}}}"],
		["an if", "{{#if this.html}}<i></i>{{{this.html}}}{{/if}}"],
	])("is caught after %s", (_what, inner) => {
		expect(bareHtml(`<li class="stonetop-intros-question-static">${inner}</li>`)).toHaveLength(1);
	});

	it("is not taken for the box's own once the box has closed", () => {
		expect(bareHtml(`<li class="stonetop-intros-question-static"><br>Ask</li>{{{this.html}}}`)).toEqual([]);
	});

	it.each([
		".a .box:hover", ".a > li.box:not(.b, .c)", ".box[open]", ":is(.x, .y) .box", ".a :is(.x, .box)", ".box:nth-child(2)",
	])("is caught in a box laid out by %s", selector => {
		const boxes = boxesIn(`${selector} { display: flex; }`);
		expect(bareHtml(`<li class="box">{{{this.html}}}</li>`, boxes)).toHaveLength(1);
	});

	it("is allowed bare in a box whose ::before alone is flex", () => {
		expect(boxesIn(".box::before { display: flex; }")).toEqual([]);
	});

	it("is allowed bare only in boxes that still exist", () => {
		const all = templateSources().map(t => t.source).join("\n");
		for (const cls of BLOCKS) expect(all, cls).toContain(cls);
	});
});

// A text node split by hand in a flex row breaks the same way; replaceTextMatches puts the pieces
// back as one item (tests/utils/text-nodes.test.js).
describe("words wrapped in text already drawn", () => {
	it("are wrapped through replaceTextMatches, never by a module's own walk and rebuild", () => {
		const walk = rel => fs.readdirSync(repoPath(rel), { withFileTypes: true }).flatMap(e =>
			e.isDirectory() ? walk(`${rel}/${e.name}`) : e.name.endsWith(".js") ? [`${rel}/${e.name}`] : []);
		const byHand = walk("module").filter(rel => {
			const src = readRepo(rel);
			return src.includes("createTreeWalker") && /createDocumentFragment|splitText/.test(src);
		});
		expect(byHand).toEqual(["module/utils/text-nodes.js"]);
	});
});
