import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";

// The Import Book Art macro opens the GM's rulebooks with Foundry's pdf.js. From pdf.js 5 (Foundry
// 14.371 ships 6.5.438) the JPEG 2000 and JBIG2 decoders are separate files, and a caller that does
// not pass `wasmUrl` gets every such picture left out of the page without an error. On that Foundry
// the 2nd printing lost fifteen files (its six greyscale plates) and the 1st printing lost all 543,
// each reported as "no WxH on pN", which sent the GM looking for a size problem.
//
// Measured in a browser against Foundry's own 6.5.438-1 package and both printings: with `wasmUrl`
// every one of the 543 lifts, and pdf.js 4.0.379 is unchanged by it.
//
// The macro is a self-contained command, so it cannot import module/utils/pdfjs-loader.js and
// carries its own copy of the rule. It is also rebuilt from sources outside this repo, so a
// regeneration from a body that never learned this would drop it with every other test still
// green. tests/utils/pdfjs-loader.test.js guards the system's copy.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MACRO_PACK_DOC = path.resolve(HERE, "../../packs/src/stonetop-macros/import-book2-art.json");
const COMMAND = JSON.parse(fs.readFileSync(MACRO_PACK_DOC, "utf8")).command;

/** Foundry's own getRoute, which strips a trailing slash. */
function foundryGetRoute(route, prefix = null) {
	const tail = route.replace(/(^\/+)|(\/+$)/g, "");
	return ["", ...(prefix ? [prefix] : []), tail].join("/");
}

/** The macro's `pdfSource`, lifted out of the shipped command and run against a getRoute. */
function macroPdfSource(getRoute) {
	const line = COMMAND.split("\n").find((l) => /^\s*const pdfSource = /.test(l));
	expect(line, "the macro no longer defines pdfSource").toBeTruthy();
	return new Function("foundry", `${line}\nreturn pdfSource;`)({ utils: { getRoute } });
}

describe("the Import Book Art macro opens every PDF with its decoders", () => {
	it("points pdf.js at the decoders Foundry serves beside its viewer", () => {
		const pdfSource = macroPdfSource((route) => foundryGetRoute(route));
		expect(pdfSource({ data: 1 })).toEqual({ wasmUrl: "/scripts/pdfjs/web/wasm/", data: 1 });
	});

	it("ends the folder in a slash under a route prefix too", () => {
		// getRoute strips a trailing slash and pdf.js 6 throws on a folder without one, from
		// inside getDocument, so a lost slash stops the whole import rather than a few pictures.
		const pdfSource = macroPdfSource((route) => foundryGetRoute(route, "table"));
		expect(pdfSource({}).wasmUrl).toBe("/table/scripts/pdfjs/web/wasm/");
	});

	it("never calls getDocument on pdf.js with a bare source", () => {
		// The rulebooks, the book preview and both doors to the all-maps PDF. `pack.getDocument(id)`
		// is Foundry's compendium call, which is why this looks for the call made on `pdfjs`.
		const calls = [...COMMAND.matchAll(/\bpdfjs\.getDocument\(\s*(\S{0,10})/g)];
		expect(calls.length, "no pdf.js call was found, so this test is checking nothing").toBeGreaterThanOrEqual(4);
		expect(calls.filter((m) => !m[1].startsWith("pdfSource(")).map((m) => m[0])).toEqual([]);
	});

	it("says so when a picture is on the page but pdf.js could not decode it", () => {
		// The scan counts what resolved to nothing, and the row that then finds no match reports
		// that instead of a size, on the console and in the failure list the GM is shown.
		expect(COMMAND).toMatch(/imgs\.undecoded = \(imgs\.undecoded \?\? 0\) \+ 1/);
		expect(COMMAND).toMatch(/throw new Error\(scanned\.undecoded \? `pdf\.js could not decode a picture on p\$\{pnum\}`/);
	});
});
