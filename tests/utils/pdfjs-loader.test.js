import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { pdfSource } from "../../module/utils/pdfjs-loader.js";

// From pdf.js 5 (Foundry 14.371 ships 6.5.438) the JPEG 2000 and JBIG2 image decoders are separate
// files, and a caller that does not say where they are gets a page with those pictures left out.
// That is not an error anywhere: a lift finds nothing, a render comes back with a hole. Found on a
// real table, where fifteen book pictures "would not import" and the only message was about a size.
//
// Both rulebooks are made of those two formats. The 2nd printing keeps six greyscale plates as
// JPEG 2000; the 1st printing keeps every line drawing as JBIG2, so there nothing imports at all.
//
// `pdfSource` is the one place that says where the decoders are. These guard the two ways it
// silently stops working: the folder losing its slash, and a new reader opening a PDF without it.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODULE_DIR = path.resolve(HERE, "../../module");

/** Foundry's own getRoute, which strips a trailing slash: the trap `pdfSource` has to step over. */
function foundryGetRoute(route, prefix = null) {
	const tail = route.replace(/(^\/+)|(\/+$)/g, "");
	return ["", ...(prefix ? [prefix] : []), tail].join("/");
}

describe("pdfSource", () => {
	const kept = globalThis.foundry?.utils?.getRoute;
	beforeEach(() => { globalThis.foundry.utils.getRoute = (route) => foundryGetRoute(route); });
	afterEach(() => { globalThis.foundry.utils.getRoute = kept; });

	it("points pdf.js at the decoders Foundry serves beside its viewer", () => {
		expect(pdfSource({ data: 1 }).wasmUrl).toBe("/scripts/pdfjs/web/wasm/");
	});

	it("ends the folder in a slash even though getRoute strips one", () => {
		// pdf.js 6 throws `Invalid factory url … must include trailing slash` on a folder without
		// it, and that throw is in getDocument: no PDF would open, pictures or not.
		expect(foundryGetRoute("/scripts/pdfjs/web/wasm/")).toBe("/scripts/pdfjs/web/wasm");
		expect(pdfSource({}).wasmUrl.endsWith("/")).toBe(true);
	});

	it("follows a route prefix", () => {
		globalThis.foundry.utils.getRoute = (route) => foundryGetRoute(route, "table");
		expect(pdfSource({}).wasmUrl).toBe("/table/scripts/pdfjs/web/wasm/");
	});

	it("keeps everything the caller asked for", () => {
		const source = { url: "books/book-i.pdf", disableAutoFetch: true, isEvalSupported: false };
		expect(pdfSource(source)).toMatchObject(source);
	});

	it("still hands back a source where there is no Foundry to ask", () => {
		globalThis.foundry.utils.getRoute = undefined;
		expect(pdfSource({ data: 1 })).toEqual({ data: 1 });
	});
});

describe("every PDF the system opens is opened with its decoders", () => {
	/** Every .js file under module/. */
	function sources(dir = MODULE_DIR) {
		return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) return sources(full);
			return entry.name.endsWith(".js") ? [full] : [];
		});
	}

	it("never calls pdfjs.getDocument with a bare source", () => {
		// `pack.getDocument(id)` is Foundry's compendium call and no business of this test, which
		// is why it looks for pdf.js's call by the object it is made on.
		const calls = [];
		const bare = [];
		for (const file of sources()) {
			const text = fs.readFileSync(file, "utf8");
			for (const match of text.matchAll(/\bpdfjs\.getDocument\(\s*(\S{0,10})/g)) {
				const where = path.relative(MODULE_DIR, file).replaceAll("\\", "/");
				calls.push(where);
				if (!match[1].startsWith("pdfSource(")) bare.push(where);
			}
		}
		expect(calls.length, "no pdf.js call was found, so this test is checking nothing").toBeGreaterThan(3);
		expect(bare, "opened without pdfSource(): its JPEG 2000 and JBIG2 pictures will be missing").toEqual([]);
	});
});
