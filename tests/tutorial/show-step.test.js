import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Show me, on a step whose button is in the sidebar. The Fight window opens beside the sidebar as it stood
// when the fight began, so a sidebar folded then and opened by Show me came out underneath it: the button
// was ringed, half covered, and a press on its middle went to the Fight window.

const did = vi.hoisted(() => []);
vi.mock("../../module/fight/fight-window.js", async importOriginal => ({
	...(await importOriginal()),
	clearFightWindowOfSidebar: vi.fn(() => { did.push("fight window clear"); return true; }),
}));
vi.mock("../../module/tutorial/tutorial-ring.js", () => ({ clearRing: vi.fn(), ringAround: vi.fn(() => { did.push("ringed"); }) }));

const { showStep } = await import("../../module/tutorial/tutorial-play.js");

const STEP = { id: "damage", show: { sidebar: "chat", selector: ".stonetop-attack-confirm", last: true } };

describe("Show me, for a button in the sidebar", () => {
	let slide;
	let saved;

	/** A sidebar that slides open over a moment, as core's does by a CSS transition. */
	function sidebar({ expanded }) {
		const content = { getAnimations: () => (slide ? [{ finished: slide.finished }] : []) };
		globalThis.document = {
			getElementById: id => (id === "sidebar-content" ? content : null),
			querySelector: () => null,
			querySelectorAll: () => [{ getClientRects: () => [{}] }],
		};
		const made = {
			expanded,
			expand: vi.fn(() => {
				did.push("opened");
				slide = {};
				slide.finished = new Promise((resolve, reject) => { Object.assign(slide, { resolve, reject }); });
			}),
			changeTab: vi.fn(),
		};
		globalThis.ui = { sidebar: made, windows: {} };
		return made;
	}

	const tick = () => new Promise(resolve => setTimeout(resolve, 0));

	beforeEach(() => {
		did.length = 0;
		slide = null;
		saved = { document: globalThis.document, ui: globalThis.ui };
	});
	afterEach(() => { Object.assign(globalThis, saved); });

	it("opens a folded sidebar, and moves the Fight window off it before ringing", async () => {
		const bar = sidebar({ expanded: false });
		const showing = showStep(STEP);
		await tick();
		expect(bar.changeTab).toHaveBeenCalledWith("chat", "primary");
		// Still sliding: its edge is not where it will be, so nothing is moved by it yet.
		expect(did).toEqual(["opened"]);
		slide.resolve();
		await showing;
		expect(did).toEqual(["opened", "fight window clear", "ringed"]);
	});

	it("still rings when the slide is cut short", async () => {
		sidebar({ expanded: false });
		const showing = showStep(STEP);
		await tick();
		slide.reject(new Error("cancelled"));
		await showing;
		expect(did.at(-1)).toBe("ringed");
	});

	it("moves it off a sidebar that was open already, too", async () => {
		const bar = sidebar({ expanded: true });
		await showStep(STEP);
		expect(bar.expand).not.toHaveBeenCalled();
		expect(did).toEqual(["fight window clear", "ringed"]);
	});
});
