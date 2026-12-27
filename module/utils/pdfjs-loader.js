// Foundry's own copy of pdf.js, loaded once, for reading a PDF the user picks (the Playbook
// Builder's "Read a PDF or playbook file…"). The same route and worker the Import Book Art macro uses (that
// macro keeps its own copy of these lines because it is a self-contained compendium command).
//
// Foundry serves it at /scripts/pdfjs/build/: pdf.js 4.0.379 through 14.369, 6.5.438 from 14.371.
// Nothing is fetched from anywhere else, and the PDF itself never leaves the browser.

let _pdfjs = null;

/** @returns {Promise<object>} the pdf.js module, with its worker set */
export function loadPdfjs() {
	_pdfjs ??= (async () => {
		const route = path => foundry.utils.getRoute(path);
		const m = await import(route("/scripts/pdfjs/build/pdf.mjs"));
		m.GlobalWorkerOptions.workerSrc = route("/scripts/pdfjs/build/pdf.worker.mjs");
		return m;
	})().catch(err => {
		_pdfjs = null; // a failed load may be tried again
		throw err;
	});
	return _pdfjs;
}

/**
 * What to hand `pdfjs.getDocument`: the caller's source, plus where this Foundry keeps pdf.js's
 * image decoders.
 *
 * From pdf.js 5 the JPEG 2000 and JBIG2 decoders are separate files that a caller has to point at.
 * Without `wasmUrl` such a picture is not an error: it is left out of the page, so a render comes
 * back with a hole and a lift finds nothing to take. Both rulebooks are made of exactly those two
 * formats. pdf.js 4 has the decoders built in and ignores the option.
 *
 * The slash is added AFTER the route is built: `getRoute` strips a trailing one, and pdf.js throws
 * on a folder without it, which would stop every PDF from opening rather than only its pictures
 * (tests/utils/pdfjs-loader.test.js).
 *
 * @param {object} source  the `getDocument` parameters (`data` or `url`, and the rest)
 * @returns {object}
 */
export function pdfSource(source) {
	const route = globalThis.foundry?.utils?.getRoute;
	if (typeof route !== "function") return { ...source };
	return { wasmUrl: `${route("/scripts/pdfjs/web/wasm")}/`, ...source };
}
