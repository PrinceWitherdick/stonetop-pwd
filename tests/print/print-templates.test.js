import { describe, it, expect, beforeAll } from "vitest";
import { templateSources } from "../fakes/hbs.js";
import { stripComments } from "../fakes/css.js";
import { gatherLiveSheet, renderPrintHtml, PLAYBOOKS } from "../fakes/print-fixtures.js";
import { printModel } from "../../module/print/print-document.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// The print document is a page of its own (templates/print/document.hbs), written into a frame
// and printed from there. Nothing in it is pressed, hovered or scripted, and it loads neither
// core's stylesheet nor Font Awesome, so each thing below is something that would either do
// nothing on paper or print as a hole.

const SOURCES = templateSources()
	.filter(t => t.rel.startsWith("templates/print/"))
	.map(t => ({ rel: t.rel, source: stripComments(t.source) }));

describe("the print templates", () => {
	it("are found", () => {
		expect(SOURCES.length).toBeGreaterThan(4);
	});

	it.each([
		["a form control", /<(input|button|select|textarea)\b/],
		["a script", /<script\b/],
		["a Font Awesome icon, which the frame has no font for", /\bfa[srldb]?\s+fa-|class="[^"]*\bfa-/],
		["hover help", /data-tooltip|\stitle=/],
		["a link", /<a\b/],
		["an inline style", /\sstyle=/],
		// A <use> resolves its "#id" against <base>, which here is the system's folder: it would
		// look for the symbol on the server and draw nothing.
		["an SVG <use>", /<use\b/],
	])("carry no %s", (_what, pattern) => {
		for (const { rel, source } of SOURCES) expect(pattern.test(source), rel).toBe(false);
	});

	// The game's classes would mean nothing here (its stylesheet is not loaded) and the game's
	// stylesheet must find nothing of the pages' to style.
	it("name every class stonetop-print-<part>, or a state", () => {
		for (const { rel, source } of SOURCES) {
			const names = [...source.matchAll(/class="([^"]*)"/g)]
				.flatMap(m => m[1].replace(/\{\{[^}]*\}\}/g, " ").split(/\s+/))
				.filter(Boolean);
			for (const name of names) {
				expect(/^(stonetop-print-[a-z0-9-]+|is-[a-z-]+)$/.test(name) && !name.startsWith("stonetop-print-dialog"), `${rel}: ${name}`).toBe(true);
			}
		}
	});
});

describe("a rendered print document", () => {
	let html = "";
	let pageCount = 0;
	beforeAll(async () => {
		const sheets = [];
		for (const { slug } of PLAYBOOKS) sheets.push(await gatherLiveSheet(slug));
		html = renderPrintHtml(sheets, { base: "http://table.example/systems/stonetop-pwd/" });
		pageCount = printModel({ sheets }).pages.length;
	});

	it("is a whole document with the system's folder as its base and one stylesheet", () => {
		expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
		expect(html).toContain('<base href="http://table.example/systems/stonetop-pwd/">');
		expect(html.match(/<link\b[^>]*>/g)).toEqual(['<link rel="stylesheet" href="styles/stonetop-print.css">']);
	});

	// The game page's palette, font and text size reach a document through these two classes.
	it("wears neither .stonetop nor .vtt", () => {
		const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/));
		expect(classes).not.toContain("stonetop");
		expect(classes).not.toContain("vtt");
	});

	it("holds a page element for every page of the nine characters: two sides each, and their inserts", () => {
		expect(pageCount).toBeGreaterThanOrEqual(27);
		expect((html.match(/<section class="stonetop-print-page /g) ?? []).length).toBe(pageCount);
	});

	it("carries nothing pressed or scripted, whatever the packs' descriptions hold", () => {
		expect(html).not.toMatch(/<(input|button|select|textarea|script|a)\b/);
		expect(html).not.toMatch(/\son\w+=/);
		expect(html).not.toMatch(/data-tooltip|data-uuid|@UUID\[/);
	});

	it("draws every mark as a picture from the system's own folder", () => {
		const sources = new Set([...html.matchAll(/<img class="stonetop-print-mark[^"]*" src="([^"]+)"/g)].map(m => m[1]));
		expect([...sources].sort()).toEqual([
			"assets/icons/playbooks/diamond.svg",
			"assets/icons/playbooks/diamond_selected.svg",
			"assets/icons/steading/check-spiral.svg",
			"assets/icons/steading/checkbox-checked.svg",
			"assets/icons/steading/checkbox.svg",
		]);
		// And none of the glyphs those pictures stand for is left as a character the faces lack.
		expect(html).not.toMatch(/[◇◆○□]/);
	});

	// The book's worn bars, frames, badges and titles (print-ornaments.js), copied from the user's
	// PDFs by scripts/extract-print-ornaments.py. A path with no file prints a hole, on paper only.
	it("draws the book's ornaments from files that are there", () => {
		const sources = new Set([...html.matchAll(/<img class="stonetop-print-(?!mark)[^"]*" src="(assets\/print\/[^"]+)"/g)].map(m => m[1]));
		expect(sources.size).toBeGreaterThan(20);
		for (const src of sources) expect(fs.existsSync(path.join(REPO, src)), src).toBe(true);
		for (const kind of ["bars/column-", "bars/half-", "bars/full-", "frames/", "titles/", "badge.webp", "called.webp"]) {
			expect([...sources].some(s => s.includes(kind)), kind).toBe(true);
		}
	});

	it("names the PDF after who is on it", () => {
		expect(html).toMatch(/<title>[^<]+, [^<]+<\/title>/);
	});
});
