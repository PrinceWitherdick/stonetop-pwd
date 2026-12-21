import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
	FETCH_TIMEOUT_MS, PICTURE_DROPS, PICTURE_HIDES, PICTURE_MARKS, PICTURE_PAD, PICTURE_RATIO, PictureError,
	cleanForXml, cropPictureBlob, familiesInUse, fontFaceCss, orGiveUp, pictureFileName, pictureFrame, pictureRatio, xmlSafe,
} from "../../module/utils/board-picture.js";

// 2026-12-21: the crop dialog already loaded the picture, and the crop loaded and decoded the PNG again.
// It is cut from the dialog's image now, where that image is the whole picture and has loaded.
describe("a crop cut from the picture the crop dialog loaded", () => {
	function canvasDocument() {
		const drawn = [];
		const doc = {
			createElement: () => ({
				getContext: () => ({ drawImage: (...args) => drawn.push(args) }),
				toBlob: resolve => resolve("cut png"),
			}),
			defaultView: { URL: { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() } },
		};
		return { doc, drawn };
	}
	const PICTURE = { width: 400, height: 300 };
	const CROP = { x: 10, y: 20, width: 100, height: 50 };

	it("draws from the image it is handed, and loads nothing again", async () => {
		const { doc, drawn } = canvasDocument();
		const image = { complete: true, naturalWidth: 400, naturalHeight: 300 };
		expect(await cropPictureBlob("png", { ...CROP, image }, PICTURE, doc)).toBe("cut png");
		expect(drawn).toEqual([[image, 10, 20, 100, 50, 0, 0, 100, 50]]);
		expect(doc.defaultView.URL.createObjectURL).not.toHaveBeenCalled();
	});

	it("loads the PNG itself where that image is not the whole picture, or has not loaded", async () => {
		for (const image of [
			{ complete: false, naturalWidth: 400, naturalHeight: 300 },
			{ complete: true, naturalWidth: 200, naturalHeight: 150 },
		]) {
			const { doc } = canvasDocument();
			const made = { decode: () => Promise.resolve() };
			doc.createElement = tag => (tag === "img" ? made : { getContext: () => ({ drawImage: () => {} }), toBlob: r => r("png again") });
			expect(await cropPictureBlob("png", { ...CROP, image }, PICTURE, doc)).toBe("png again");
			expect(doc.defaultView.URL.createObjectURL).toHaveBeenCalled();
		}
	});
});

describe("the frame a picture of the board is cropped to", () => {
	it("is the box round every mark, with paper round it", () => {
		const frame = pictureFrame([
			{ left: 100, top: 50, right: 200, bottom: 120 },
			{ left: -40, top: 300, right: 10, bottom: 340 },
		]);
		expect(frame).toEqual({
			left: -40 - PICTURE_PAD, top: 50 - PICTURE_PAD,
			width: 200 - -40 + 2 * PICTURE_PAD, height: 340 - 50 + 2 * PICTURE_PAD,
		});
	});

	it("is whole pixels, rounded outwards so nothing on the edge is shaved", () => {
		const frame = pictureFrame([{ left: 10.6, top: 20.4, right: 30.2, bottom: 40.7 }], 0);
		expect(frame).toEqual({ left: 10, top: 20, width: 21, height: 21 });
	});

	it("is nothing for a board with nothing on it", () => {
		expect(pictureFrame([])).toBeNull();
		expect(pictureFrame([{ left: 5, top: 5, right: 5, bottom: 5 }])).toBeNull();
		expect(pictureFrame([{ left: NaN, top: 0, right: 1, bottom: 1 }])).toBeNull();
	});
});

describe("how many picture pixels to a board pixel", () => {
	it("is two on an ordinary board", () => {
		expect(pictureRatio(1400, 800)).toBe(PICTURE_RATIO);
	});

	// A board six thousand pixels across at two would be a canvas past what the browser will draw.
	it("comes down where two would be a canvas the browser refuses", () => {
		const side = pictureRatio(12000, 300);
		expect(12000 * side).toBeLessThanOrEqual(16384);
		const area = pictureRatio(7000, 6000);
		// Held twice, as the decoded SVG and as the canvas: a quarter of a gigabyte at most.
		expect(7000 * 6000 * area * area).toBeLessThanOrEqual(32e6 + 1);
		expect(area).toBeLessThan(PICTURE_RATIO);
	});
});

describe("the name a picture is saved under", () => {
	it("is the collection and the map", () => {
		expect(pictureFileName(["The Barony", "The Court"])).toBe("The Barony - The Court.png");
	});

	it("leaves out what a file name cannot hold on any system", () => {
		expect(pictureFileName(["Who owes: whom?", "a/b\\c <d> \"e\" |f*"])).toBe("Who owes whom - a b c d e f.png");
	});

	it("is never empty, and never a hidden file", () => {
		expect(pictureFileName(["", null])).toBe("Relationship map.png");
		expect(pictureFileName(["...", "  "])).toBe("Relationship map.png");
		expect(pictureFileName([".hidden"])).toBe("hidden.png");
	});

	it("is a map's name alone on a board with no name of its own", () => {
		expect(pictureFileName(["The Barony", undefined])).toBe("The Barony.png");
	});

	it("falls back on a name in the reader's language", () => {
		expect(pictureFileName([null, ""], "Carte des relations")).toBe("Carte des relations.png");
		// A fallback that is itself nothing a file can be called still leaves a name.
		expect(pictureFileName([], "///")).toBe("Relationship map.png");
	});

	// A cut by UTF-16 units left half an emoji on the end, which no file system takes.
	it("is cut at a whole character, never half of one", () => {
		const name = pictureFileName(["a".repeat(119) + "😀😀"]);
		expect(name).toBe(`${"a".repeat(119)}😀.png`);
		expect(name).not.toMatch(/\p{Cs}/u);
		const family = pictureFileName(["b".repeat(119) + "👨‍👩‍👧"]);
		expect(family).toBe(`${"b".repeat(119)}👨‍👩‍👧.png`);
	});

	// Every system's limit is 255 BYTES: 120 letters of Japanese are 360.
	it("fits in 255 bytes, however many each letter takes", () => {
		const name = pictureFileName(["関係図".repeat(60)]);
		expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
		expect(name.endsWith(".png")).toBe(true);
		expect(name.length).toBeGreaterThan(50);
	});

	it("leaves no lone half of a pair from a name that came with one", () => {
		expect(pictureFileName(["Ord\uD83Dga"])).toBe("Ord ga.png");
	});
});

// One character XML refuses anywhere in the board made the whole SVG unreadable, and the picture
// failed as one "this browser may not support".
describe("text the picture's SVG can hold", () => {
	it("drops what XML refuses, and keeps tab, line feed and carriage return", () => {
		expect(xmlSafe("Ordga\u000Bthe Bold")).toBe("Ordgathe Bold");
		expect(xmlSafe("a\u0000b\u0008c\u001Fd￾e￿f")).toBe("abcdef");
		expect(xmlSafe("a\tb\nc\rd")).toBe("a\tb\nc\rd");
		expect(xmlSafe("a\fb")).toBe("a b");
	});

	it("drops a lone half of a surrogate pair and keeps a whole one", () => {
		expect(xmlSafe("x\uD83Dy")).toBe("xy");
		expect(xmlSafe("x\uDE00y")).toBe("xy");
		expect(xmlSafe("x😀y")).toBe("x😀y");
	});

	it("cleans every text, comment and attribute of a copy, which then reads back as XML", async () => {
		const { Window } = await import("happy-dom");
		const win = new Window();
		const doc = win.document;
		const root = doc.createElement("div");
		root.setAttribute("data-tooltip-text", "Ordga\u000B the \uD83D Bold");
		root.setAttribute("aria-label", "fine");
		const name = doc.createElement("span");
		name.textContent = "Brother\u000BAnselm \u0001";
		root.append(name, doc.createComment("note\u0002"));
		cleanForXml(root);
		expect(root.getAttribute("data-tooltip-text")).toBe("Ordga the  Bold");
		expect(root.getAttribute("aria-label")).toBe("fine");
		expect(name.textContent).toBe("BrotherAnselm ");
		expect(root.lastChild.data).toBe("note");
		expect(new win.XMLSerializer().serializeToString(root)).not.toMatch(/[^\P{Cc}\t\n\r]/u);
		await win.happyDOM.close();
	});
});

describe("the faces a stack of fonts is drawn in", () => {
	it("is the first, where it is loaded", () => {
		expect(familiesInUse("Signika, \"Palatino Linotype\", serif", name => name === "Signika")).toEqual(["Signika"]);
	});

	// The board falls back to the next face in the stack when the first never loaded.
	it("runs on to the next where the first is not loaded", () => {
		const loaded = name => name === "Palatino Linotype";
		expect(familiesInUse("\"Gone Font\", \"Palatino Linotype\", serif", loaded)).toEqual(["Gone Font", "Palatino Linotype"]);
	});

	it("stops at a generic family, which is never embedded", () => {
		expect(familiesInUse("'Nowhere', sans-serif, Other")).toEqual(["Nowhere"]);
		expect(familiesInUse("serif")).toEqual([]);
	});
});

// The board's markup is the template's; a class renamed there and not here would put a handle or a
// hit stroke back into every picture without a word.
describe("what the picture leaves out, and frames", () => {
	const board = readFileSync(new URL("../../templates/dialogs/partials/relationship-map-board.hbs", import.meta.url), "utf8");
	const classesOf = selector => [...selector.matchAll(/\.([a-z-]+)/g)].map(match => match[1]);

	it.each([...PICTURE_DROPS, ...PICTURE_HIDES, ...PICTURE_MARKS])("%s is still on the board", selector => {
		for (const name of classesOf(selector)) {
			if (name.startsWith("is-")) continue;
			expect(board).toContain(name);
		}
	});
});

describe("the fonts embedded in a picture", () => {
	const docWith = rules => ({ styleSheets: [{ href: "http://x/css/a.css", cssRules: rules }], defaultView: { CSSFontFaceRule: FakeFace }, baseURI: "http://x/" });

	it("are only the faces of the weights in use", async () => {
		const solid = new FakeFace({ "font-family": "\"Icons\"", "font-weight": "900", src: "url(../w/solid.woff2) format(\"woff2\")" });
		const light = new FakeFace({ "font-family": "\"Icons\"", "font-weight": "300", src: "url(../w/light.woff2)" });
		const seen = [];
		const fetchWas = globalThis.fetch;
		globalThis.fetch = async url => { seen.push(url); return { ok: true, blob: async () => new Blob(["x"], { type: "font/woff2" }) }; };
		try {
			const css = await fontFaceCss(docWith([solid, light]), new Map([["Icons", new Set([900])]]));
			expect(seen).toEqual(["http://x/w/solid.woff2"]);
			expect(css).toContain("font-family:\"Icons\"");
			expect(css).toContain("font-weight:900;");
			expect(css).toContain("format(\"woff2\")");
			expect(css).not.toContain("light");
		} finally {
			globalThis.fetch = fetchWas;
		}
	});

	// A face's own metrics travel with it, so the words sit in the picture where they sit on the board.
	it("keep every descriptor of the rule they come from", async () => {
		const face = new FakeFace({ "font-family": "Body", "font-weight": "400", "ascent-override": "90%", src: "url(body.woff2)" });
		const fetchWas = globalThis.fetch;
		globalThis.fetch = async () => ({ ok: true, blob: async () => new Blob(["y"]) });
		try {
			const css = await fontFaceCss(docWith([face]), new Map([["Body", new Set([400])]]));
			expect(css).toContain("ascent-override:90%;");
		} finally {
			globalThis.fetch = fetchWas;
		}
	});

	// Core loads a world's own fonts from the `core.fonts` setting, not from CONFIG.
	describe("from core", () => {
		const fetchWas = globalThis.fetch;
		const settingsWas = globalThis.game.settings;
		afterEach(() => {
			globalThis.fetch = fetchWas;
			globalThis.game.settings = settingsWas;
			delete globalThis.CONFIG.fontDefinitions;
			vi.useRealTimers();
		});

		it("include a world's own font, from its settings", async () => {
			globalThis.game.settings = { get: (scope, key) => (scope === "core" && key === "fonts"
				? { "Old Script": { editor: true, fonts: [{ urls: ["/worlds/w/fonts/old-script.woff2"], weight: 400, ascentOverride: "88%" }] } }
				: undefined) };
			const seen = [];
			globalThis.fetch = async url => { seen.push(url); return { ok: true, blob: async () => new Blob(["f"], { type: "font/woff2" }) }; };
			const css = await fontFaceCss(docWith([]), new Map([["Old Script", new Set([400])]]));
			expect(seen).toEqual(["/worlds/w/fonts/old-script.woff2"]);
			expect(css).toContain("font-family:\"Old Script\"");
			expect(css).toContain("ascent-override:88%;");
		});

		it("try each of a definition's files in turn", async () => {
			globalThis.CONFIG.fontDefinitions = { Signika: { fonts: [{ urls: ["/fonts/gone.woff2", "/fonts/signika.woff2"], weight: 400 }] } };
			globalThis.fetch = async url => (url.includes("gone")
				? { ok: false, status: 404 }
				: { ok: true, blob: async () => new Blob(["s"], { type: "font/woff2" }) });
			const css = await fontFaceCss(docWith([]), new Map([["signika", new Set([400])]]));
			expect(css).toContain("data:font/woff2;base64,");
		});

		// A host that answers a font's address with a page (a sign-in, a "not found" with status 200)
		// handed the page to the SVG as the font.
		it("are never a page in place of a font", async () => {
			globalThis.CONFIG.fontDefinitions = { Paged: { fonts: [{ urls: ["/fonts/paged.woff2"] }] } };
			globalThis.fetch = async () => ({ ok: true, blob: async () => new Blob(["<html>"], { type: "text/html" }) });
			expect(await fontFaceCss(docWith([]), new Map([["Paged", new Set([400])]]))).toBe("");
		});

		// One host that never answers left the button pressed for good.
		it("are given up on when a file does not come", async () => {
			vi.useFakeTimers();
			globalThis.CONFIG.fontDefinitions = { Slow: { fonts: [{ urls: ["/fonts/slow.woff2"] }] } };
			globalThis.fetch = (url, { signal }) => new Promise((resolve, reject) => {
				signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
			});
			const css = fontFaceCss(docWith([]), new Map([["Slow", new Set([400])]]));
			await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS + 1);
			expect(await css).toBe("");
		});
	});
});

/** Enough of a CSSFontFaceRule for `fontFaceCss`: an indexable `style` with `getPropertyValue`. */
class FakeFace {
	constructor(props) {
		const names = Object.keys(props);
		this.style = Object.assign([...names], { getPropertyValue: name => props[name] ?? "" });
	}
}

// A popped-out map's window closed while its picture was being made delivers no frame, no load and no
// PNG: waited on for ever, the Save picture button said "still making the last picture" for good.
describe("the waits on the board's own window", () => {
	afterEach(() => vi.useRealTimers());

	it("give up, as a picture error, on what never comes", async () => {
		vi.useFakeTimers();
		const waited = orGiveUp(new Promise(() => {}));
		const caught = waited.catch(err => err);
		await vi.advanceTimersByTimeAsync(FETCH_TIMEOUT_MS + 1);
		const err = await caught;
		expect(err).toBeInstanceOf(PictureError);
		expect(err.reason).toBe("stalled");
	});

	it("answer with what does come, and leave no timer behind", async () => {
		vi.useFakeTimers();
		expect(await orGiveUp(Promise.resolve("png"))).toBe("png");
		expect(vi.getTimerCount()).toBe(0);
	});
});
