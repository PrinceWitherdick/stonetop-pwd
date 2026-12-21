import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	CROP_HANDLES, CROP_MIN, askPictureCrop, cropFit, cropOfPicture, moveCrop,
} from "../../module/dialogs/picture-crop.js";
import { isWholePicture } from "../../module/utils/board-picture.js";

// CROPPING A PICTURE OF THE MAP BEFORE IT IS SAVED. The box is worked in the dialog's pixels and only
// turned into the picture's on Save, so the geometry is tested here as numbers; the dialog itself is
// a DialogV2 stand-in, asked what it was given and answering as core's `wait` answers.

const SHOWN = { width: 400, height: 300 };
const WHOLE = { left: 0, top: 0, width: 400, height: 300 };

describe("how large the picture is shown to be cropped", () => {
	it("is shrunk to fit the room, and never grown", () => {
		expect(cropFit(200, 100)).toBe(1);
		const scale = cropFit(3000, 1000);
		// To within rounding: the dialog is made a whole pixel wider than the picture shown in it.
		expect(3000 * scale).toBeLessThanOrEqual(760 + 1e-9);
		expect(1000 * scale).toBeLessThanOrEqual(520 + 1e-9);
	});

	it("keeps to a small screen", () => {
		const scale = cropFit(2000, 2000, { width: 800, height: 600 });
		expect(2000 * scale).toBeLessThanOrEqual(600 - 260 + 1e-9);
	});
});

describe("moving the crop box", () => {
	it("moves whole, and stops at the picture's edges", () => {
		const box = { left: 100, top: 100, width: 100, height: 100 };
		expect(moveCrop(box, "move", 20, -10, SHOWN)).toEqual({ left: 120, top: 90, width: 100, height: 100 });
		expect(moveCrop(box, "move", 1000, 1000, SHOWN)).toEqual({ left: 300, top: 200, width: 100, height: 100 });
		expect(moveCrop(box, "move", -1000, -1000, SHOWN)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
	});

	it("moves only the edges a handle stands on", () => {
		expect(moveCrop(WHOLE, "n", 5, 30, SHOWN)).toEqual({ left: 0, top: 30, width: 400, height: 270 });
		expect(moveCrop(WHOLE, "e", -50, 30, SHOWN)).toEqual({ left: 0, top: 0, width: 350, height: 300 });
		expect(moveCrop(WHOLE, "sw", 40, -60, SHOWN)).toEqual({ left: 40, top: 0, width: 360, height: 240 });
		expect(moveCrop(WHOLE, "nw", 10, 20, SHOWN)).toEqual({ left: 10, top: 20, width: 390, height: 280 });
	});

	it("is never pulled outside the picture", () => {
		const box = { left: 50, top: 50, width: 100, height: 100 };
		expect(moveCrop(box, "nw", -500, -500, SHOWN)).toEqual({ left: 0, top: 0, width: 150, height: 150 });
		expect(moveCrop(box, "se", 500, 500, SHOWN)).toEqual({ left: 50, top: 50, width: 350, height: 250 });
	});

	// A box pulled past its own far edge would turn inside out, and one pulled to nothing has nothing to grab.
	it("is never pulled smaller than something to grab", () => {
		const box = { left: 50, top: 50, width: 100, height: 100 };
		expect(moveCrop(box, "w", 500, 0, SHOWN)).toEqual({ left: 150 - CROP_MIN, top: 50, width: CROP_MIN, height: 100 });
		expect(moveCrop(box, "s", 0, -500, SHOWN)).toEqual({ left: 50, top: 50, width: 100, height: CROP_MIN });
	});

	it("can be the whole of a picture smaller than that", () => {
		const tiny = { width: 10, height: 8 };
		expect(moveCrop({ left: 0, top: 0, width: 10, height: 8 }, "e", -50, 0, tiny).width).toBe(10);
	});
});

describe("the crop, in the picture's own pixels", () => {
	const PICTURE = { width: 1600, height: 1200 };

	it("is the box divided back by the scale it is shown at, in whole pixels", () => {
		expect(cropOfPicture({ left: 100, top: 50.3, width: 200, height: 100 }, 0.25, PICTURE))
			.toEqual({ x: 400, y: 201, width: 800, height: 400 });
	});

	// Shown shrunk, the box's edges land between picture pixels: the whole picture must still be whole.
	it("is the whole picture for a box left where it opened", () => {
		const scale = 400 / 1600;
		const crop = cropOfPicture({ left: 0, top: 0, width: 1600 * scale, height: 1200 * scale }, scale, PICTURE);
		expect(crop).toEqual({ x: 0, y: 0, width: 1600, height: 1200 });
		expect(isWholePicture(crop, PICTURE)).toBe(true);
	});

	// Rounded edge by edge, a box only dragged came out a pixel wider in some places than others.
	it("keeps its size while the box is only moved", () => {
		const sizes = new Set();
		for (let left = 2; left < 150; left += 0.37) {
			const crop = cropOfPicture({ left, top: left / 2, width: 200.3, height: 150.3 }, 0.6, PICTURE);
			sizes.add(`${crop.width}x${crop.height}`);
		}
		expect([...sizes]).toEqual(["334x251"]);
	});

	it("is not the whole picture once an edge has moved", () => {
		const crop = cropOfPicture({ left: 10, top: 0, width: 390, height: 300 }, 0.25, PICTURE);
		expect(crop.x).toBe(40);
		expect(isWholePicture(crop, PICTURE)).toBe(false);
	});
});

describe("asking where to crop", () => {
	let asked;
	let answer;
	let savedApi;
	let savedDocument;
	beforeEach(() => {
		asked = null;
		savedDocument = globalThis.document;
		// Only what the dialog asks of the page: a bare element to write its markup into.
		globalThis.document = { createElement: tag => ({ tagName: tag.toUpperCase(), attributes: [], innerHTML: "" }) };
		answer = null;
		savedApi = globalThis.foundry;
		globalThis.foundry = {
			...savedApi,
			applications: {
				api: { DialogV2: { wait: vi.fn(config => { asked = config; return Promise.resolve(answer); }) } },
			},
		};
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
	});
	afterEach(() => {
		globalThis.document = savedDocument;
		globalThis.foundry = savedApi;
		vi.restoreAllMocks();
	});

	const ask = () => askPictureCrop({ blob: new Blob(["png"]), width: 800, height: 600 });

	it("shows the picture under a box with a handle on every edge and corner, each named", async () => {
		await ask();
		expect(asked.window.title).toBe("Crop the picture");
		expect(asked.rejectClose).toBe(false);
		const html = asked.content.innerHTML;
		expect(html).toContain('src="blob:picture"');
		for (const handle of CROP_HANDLES) {
			expect(html).toContain(`data-handle="${handle}"`);
		}
		// Every handle's name is in the language file, not its key.
		expect(html).not.toContain("stonetop.relmap.window");
		expect(asked.buttons.map(button => button.action)).toEqual(["save", "cancel"]);
		expect(asked.buttons[0].default).toBe(true);
	});

	// A string is run through core's `cleanHTML` (v14), which strips a `blob:` address from an image:
	// the crop then showed an empty box. Only a bare `<div>` is taken as it is.
	it("hands its markup over as a bare <div>, so the picture's address is not cleaned away", async () => {
		await ask();
		expect(typeof asked.content).not.toBe("string");
		expect(asked.content.tagName).toBe("DIV");
		expect(asked.content.attributes).toHaveLength(0);
	});

	// Saved without touching the box is the picture as it always was.
	it("saves the whole picture when the box is left alone", async () => {
		await ask();
		expect(asked.buttons[0].callback()).toEqual({ x: 0, y: 0, width: 800, height: 600 });
	});

	it("answers the crop chosen, and nothing for Cancel or a closed dialog", async () => {
		answer = { x: 1, y: 2, width: 3, height: 4 };
		await expect(ask()).resolves.toMatchObject(answer);
		answer = "cancel";
		await expect(ask()).resolves.toBeNull();
		answer = null;
		await expect(ask()).resolves.toBeNull();
	});

	it("lets go of the picture's address however it is answered", async () => {
		await ask();
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:picture");
		foundry.applications.api.DialogV2.wait.mockRejectedValueOnce(new Error("gone"));
		await expect(ask()).rejects.toThrow("gone");
		expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
	});
});
