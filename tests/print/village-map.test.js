import { describe, it, expect } from "vitest";
import { SHEET_GREY, VILLAGE_PAGE, editionFits, inkVillage, villagePageOf } from "../../module/print/village-map.js";

// The drawing of the village on the printed steading, rendered from the world's own Book I
// (module/print/village-map.js). The pdf.js half needs a browser; these are the parts that decide
// which page, whether the file is a printing we know, and how the lines are inked.

describe("the page with the village", () => {
	it("is spread 33's right half in the spreads edition, page 65 in the single-page one", () => {
		expect(villagePageOf(308)).toEqual({ page: 33, offsetX: 396 });
		expect(villagePageOf(614)).toEqual({ page: VILLAGE_PAGE, offsetX: 0 });
	});

	// A printing whose pages are another width is not one whose page 65 we have measured: no map
	// rather than the wrong part of a page.
	it("is drawn only from a page as wide as its edition's", () => {
		expect(editionFits({ offsetX: 396 }, [0, 0, 792, 612])).toBe(true);
		expect(editionFits({ offsetX: 0 }, [0, 0, 396, 612])).toBe(true);
		expect(editionFits({ offsetX: 0 }, [0, 0, 792, 612])).toBe(false);
		expect(editionFits({ offsetX: 396 }, [0, 0, 612, 792])).toBe(false);
	});
});

describe("the drawing's ink", () => {
	const image = (width, height, lum) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(lum) });
	const alphaAt = (img, x, y) => img.data[(y * img.width + x) * 4 + 3];

	it("is the sheet's grey, as opaque as the book's black was, on clear paper", () => {
		const black = inkVillage(image(9, 9, 0), { fade: 1 });
		expect([...black.data.slice(4 * 40, 4 * 40 + 4)]).toEqual([SHEET_GREY, SHEET_GREY, SHEET_GREY, 255]);
		const white = inkVillage(image(9, 9, 255), { fade: 1 });
		expect(alphaAt(white, 4, 4)).toBe(0);
	});

	// Book I's crop cuts the drawing at the left, the right and the bottom; the top is open sky.
	it("fades in from the three edges Book I's crop cuts, not from the top", () => {
		const img = inkVillage(image(21, 21, 0), { fade: 10 });
		expect(alphaAt(img, 0, 10)).toBe(0);
		expect(alphaAt(img, 20, 10)).toBe(0);
		expect(alphaAt(img, 10, 20)).toBe(0);
		expect(alphaAt(img, 10, 0)).toBe(255);
		expect(alphaAt(img, 5, 10)).toBe(128);
	});
});
