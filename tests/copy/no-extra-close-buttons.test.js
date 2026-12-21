import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { readRepo, repoPath, stripComments } from "../fakes/css.js";
import { templateSources } from "../fakes/hbs.js";

// NO EXTRA CLOSE BUTTONS (STYLEGUIDE §8, Footer buttons). Every window closes from the × in its
// header and on Escape, so a button whose whole job is to close the window says nothing the header
// doesn't, and in a menu of actions (the wound window: Tend / Edit / Remove) it reads as one more
// thing to do with the wound. The user asked for these gone more than once; this keeps them gone.
//
// WHAT IS CAUGHT: a button labelled just "Close": a `label: "Close"` in a Dialog / askWithButtons
// button list, or a `<button>` whose text is "Close" in a template or an HTML string. A dismissive
// button that is the other half of a choice names that choice instead ("Keep it", "Make no
// sacrifice", "Not now"), so it never trips this. Comments are taken out first: one quoting a
// `label: "Close"` is not a button.

/** Where a "Close" button is still right, and why. */
const ALLOWED = {
	// Beside Save in the builder's footer: closing there is the choice not to save, not a
	// second copy of the header ×.
	"templates/dialogs/playbook-builder.hbs": "the not-Save half of Save / Close",
};

const LABEL_CLOSE = /\blabel\s*:\s*(["'`])Close\1/;
// A <button> whose visible text, once any icon or span markup is taken out, is exactly "Close".
const BUTTON = /<button\b[^>]*>([\s\S]*?)<\/button>/g;

/** Every module source, repo-relative. */
function moduleFiles(rel = "module") {
	return fs.readdirSync(repoPath(rel), { withFileTypes: true }).flatMap(e => e.isDirectory()
		? moduleFiles(`${rel}/${e.name}`)
		: e.name.endsWith(".js") ? [`${rel}/${e.name}`] : []);
}

function closeButtonsIn(source) {
	const text = stripComments(source);
	const hits = text.split("\n").filter(line => LABEL_CLOSE.test(line)).map(line => line.trim());
	for (const match of text.matchAll(BUTTON)) {
		if (match[1].replace(/<[^>]*>/g, "").trim() === "Close") hits.push(match[0].replace(/\s+/g, " "));
	}
	return hits;
}

describe("no extra close buttons", () => {
	it("catches the forms it means to", () => {
		expect(closeButtonsIn(`{ key: "close", label: "Close", value: null }`)).toHaveLength(1);
		expect(closeButtonsIn(`buttons: { close: { label: 'Close' } }`)).toHaveLength(1);
		expect(closeButtonsIn(`<button type="button" class="x-close">Close</button>`)).toHaveLength(1);
		expect(closeButtonsIn(`<button type="button">\n\t<i class="fas fa-check"></i> <span>Close</span>\n</button>`)).toHaveLength(1);
		expect(closeButtonsIn(`{ label: "Close for now" }`)).toHaveLength(0);
		expect(closeButtonsIn(`<button>Keep it</button>`)).toHaveLength(0);
		expect(closeButtonsIn(`// the old { label: "Close" } button`)).toHaveLength(0);
	});

	it("no window offers a button that only closes it", () => {
		const sources = [...moduleFiles().map(rel => ({ rel, source: readRepo(rel) })), ...templateSources()];
		const found = [];
		for (const { rel, source } of sources) {
			if (ALLOWED[rel]) continue;
			for (const hit of closeButtonsIn(source)) found.push(`${rel}: ${hit}`);
		}
		expect(found, "Drop the button (the header × closes the window), or name the choice it makes. See STYLEGUIDE §8.").toEqual([]);
	});

	it("every allowance still has a Close button to excuse", () => {
		for (const rel of Object.keys(ALLOWED)) {
			expect(closeButtonsIn(readRepo(rel)).length, rel).toBeGreaterThan(0);
		}
	});
});
