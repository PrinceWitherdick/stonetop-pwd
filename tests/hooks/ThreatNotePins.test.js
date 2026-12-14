import { describe, it, expect, vi, beforeEach } from "vitest";

// A GM-prep pin is textured in ONE place (the preCreate seam) and, since sites stopped wearing a
// threat’s torn note, brought up to date in one more (the refit sweep). What is under test is that
// the two agree about what each kind looks like, and that neither touches a pin that is not ours.

// Only the page RESOLVER is stubbed. The pin table in the same module is the thing under test
// here, so it stays real: a mock of it would agree with itself no matter what the kinds declare.
const h = vi.hoisted(() => ({ pages: new Map() }));
vi.mock("../../module/journal/gm-prep-page.js", async (importOriginal) => ({
	...(await importOriginal()),
	gmPrepPageById: (entryId, pageId) => h.pages.get(entryId + ":" + pageId) ?? null,
}));

const {
	SITE_PIN_ICON_SUFFIX, SITE_PIN_PAST_ICON_SUFFIX, THREAT_PIN_ICON_SUFFIX, gmPrepPinTexture, onPreCreateThreatNote,
	refitGmPrepPins,
} = await import("../../module/hooks/ThreatNotePins.js");
const { MAP_PIN_FONT_SIZE, MAP_PIN_ICON_SIZE, PIN_LIFTED_OPTION, PLACE_MARKER_ICON_SUFFIX, markerTipLift } = await import("../../module/utils/map-pins.js");
const { SYSTEM_ID } = await import("../../module/system-id.js");
const { asColor } = await import("../fakes/color.js");

const SITE_ICON = "systems/" + SYSTEM_ID + "/" + SITE_PIN_ICON_SUFFIX;
const MOUND_ICON = "systems/" + SYSTEM_ID + "/" + SITE_PIN_PAST_ICON_SUFFIX;
const WHITE = "#ffffff";
const THREAT_ICON = "systems/" + SYSTEM_ID + "/" + THREAT_PIN_ICON_SUFFIX;
const INK = "#1b1009";

/**
 * File a page under an entry/page id pair, the way a Note links to one. Answers the note's link and
 * the kind flag preCreate stamps on every pin dropped today.
 */
function filePage(entryId, pageId, page) {
	h.pages.set(entryId + ":" + pageId, page);
	return { entryId, pageId, flags: { [SYSTEM_ID]: { [page.type]: true } } };
}

/** A pending Note document, with core’s updateSource recording what we stamped on it. */
function pendingNote() {
	const note = { updated: null, updateSource(change) { this.updated = change; } };
	return note;
}

describe("GM-prep map pins", () => {
	beforeEach(() => {
		h.pages.clear();
		globalThis.CONST = { TEXT_ANCHOR_POINTS: { BOTTOM: 1 } };
	});

	it("draws a dropped site exactly as the book's own places are drawn on the poster maps", () => {
		// A GM's site and Gordin's Delve are the same kind of thing on the table's map, so the same
		// pin, at the same size and tint. Checked against map-pins.js's own numbers, not copies.
		const link = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const note = pendingNote();

		onPreCreateThreatNote(note, link);

		expect(SITE_PIN_ICON_SUFFIX).toBe(PLACE_MARKER_ICON_SUFFIX);
		expect(note.updated.texture.src).toBe(SITE_ICON);
		expect(note.updated.texture.tint).toBe(WHITE);
		expect(note.updated.iconSize).toBe(MAP_PIN_ICON_SIZE);
		expect(note.updated.fontSize).toBe(MAP_PIN_FONT_SIZE);
		expect(note.updated.text).toBe("The Barrow");
		// The label styling tells a site's marker from the book's by this flag.
		expect(note.updated.flags[SYSTEM_ID].site).toBe(true);
	});

	it("leaves a threat pin wearing the torn note", () => {
		const link = filePage("threats-entry", "p2", { name: "The Lichen", type: "threat" });
		const note = pendingNote();

		onPreCreateThreatNote(note, link);

		expect(note.updated.texture.src).toBe(THREAT_ICON);
		expect(note.updated.texture.tint).toBe(WHITE);
		expect(note.updated.iconSize).toBe(80);
	});

	// The teardrop stands on its point and core centres the icon, so a drop left where it was pointed a hex low.
	it("raises a dropped site onto the teardrop's point, and only one not raised already", () => {
		const { flags, ...link } = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const threat = filePage("threats-entry", "p2", { name: "The Lichen", type: "threat" });
		const yOf = (data, options) => {
			const note = { ...pendingNote(), x: 500, y: 400 };
			onPreCreateThreatNote(note, { ...data, x: 500, y: 400 }, options);
			return note.updated.y;
		};

		expect(yOf(link)).toBe(400 - markerTipLift("place"));
		// Whatever picture the drop came with, core's own book included.
		expect(yOf({ ...link, texture: { src: "icons/svg/book.svg" } })).toBe(400 - markerTipLift("place"));
		// Laid by syncSitePin, whose position is worked out with the lift in it.
		expect(yOf(link, { [PIN_LIFTED_OPTION]: true })).toBeUndefined();
		// A finished pin pasted, or brought back by an undo.
		expect(yOf({ ...link, flags, texture: { src: SITE_ICON } })).toBeUndefined();
		// The torn note is centred on its spot.
		expect(yOf(threat)).toBeUndefined();
	});

	it("ignores a note that links to no prep page at all", () => {
		const note = pendingNote();

		onPreCreateThreatNote(note, { entryId: "someone-elses", pageId: "p3" });

		expect(note.updated).toBeNull();
	});

	it("re-draws a site pinned in an older glyph, with the new glyph's sizes, and leaves everything else alone", async () => {
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const threat = filePage("threats-entry", "p2", { name: "The Lichen", type: "threat" });
		const scene = {
			notes: [
				{ id: "old-site", ...site, texture: { src: THREAT_ICON, tint: "#ffffff" } },
				// What a site wore until it took the place marker.
				{ id: "mound-site", ...site, iconSize: 80, fontSize: 44, texture: { src: MOUND_ICON, tint: INK } },
				{ id: "threat", ...threat, texture: { src: THREAT_ICON, tint: "#ffffff" } },
				// The GM pointed this one at art of their own. A pass that runs every load and
				// stomps that decision would stomp it forever.
				{ id: "hand-picked", ...site, texture: { src: "icons/svg/door-closed.svg", tint: "#ffffff" } },
				{ id: "theirs", entryId: "someone-elses", pageId: "p9", texture: { src: THREAT_ICON } },
			],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		const written = await refitGmPrepPins({ scenes: [scene], isGM: true });

		expect(written).toBe(2);
		expect(scene.updateEmbeddedDocuments).toHaveBeenCalledTimes(1);
		const [type, updates] = scene.updateEmbeddedDocuments.mock.calls[0];
		expect(type).toBe("Note");
		// Both already carry the kind flag (filePage), so only the look is written.
		const redrawn = (id) => ({
			_id: id, texture: gmPrepPinTexture("site"),
			iconSize: MAP_PIN_ICON_SIZE, fontSize: MAP_PIN_FONT_SIZE,
		});
		expect(updates).toEqual([redrawn("old-site"), redrawn("mound-site")]);
	});

	// The mound and the torn note were centred on where the GM put them; the teardrop stands on its
	// point, so swapped in where it was it would point below the place.
	it("raises a centred site pin onto the teardrop's point, and only one changing glyph", async () => {
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const threat = filePage("threats-entry", "p2", { name: "The Lichen", type: "threat" });
		const scene = {
			notes: [
				{ id: "mound-site", ...site, x: 500, y: 400, texture: { src: MOUND_ICON, tint: INK } },
				{ id: "marker-site", ...site, x: 500, y: 400, texture: { src: SITE_ICON, tint: INK } },
				{ id: "threat", ...threat, x: 500, y: 400, texture: { src: THREAT_ICON, tint: INK } },
			],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};
		await refitGmPrepPins({ scenes: [scene], isGM: true });
		const updates = scene.updateEmbeddedDocuments.mock.calls[0][1];
		const of = id => updates.find(u => u._id === id);
		expect(markerTipLift("place")).toBeGreaterThan(0);
		expect(of("mound-site").y).toBe(400 - markerTipLift("place"));
		// A tint fix on a pin already wearing the marker is not a move; nor is a threat's re-ink.
		expect(of("marker-site")?.y).toBeUndefined();
		expect(of("threat")?.y).toBeUndefined();
	});

	it("leaves the book's own place markers alone, though they wear the same glyph as a site", async () => {
		const scene = {
			notes: [{ id: "delve", entryId: "gazetteer-delve", pageId: null, texture: { src: SITE_ICON, tint: WHITE } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(0);
		expect(scene.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("backfills the kind flag on a pin that already looks right, and only the flag", async () => {
		// A pin dropped before preCreate stamped its kind. `noteKind` reads that flag to tell a site's
		// place marker from the book's, so the refit writes it once; after that the pin agrees.
		const { flags: _stamped, ...link } = filePage("threats-entry", "p2", { name: "The Lichen", type: "threat" });
		const scene = {
			notes: [{ id: "threat", ...link, texture: { src: THREAT_ICON, tint: WHITE } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(1);
		expect(scene.updateEmbeddedDocuments).toHaveBeenCalledWith("Note", [
			{ _id: "threat", flags: { [SYSTEM_ID]: { threat: true } } },
		]);
	});

	it("keeps the size a GM gave a pin already in the current glyph", async () => {
		// Only a change of glyph brings the sizes with it; a GM who resized their own pin keeps it.
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const scene = {
			notes: [{ id: "site", ...site, iconSize: 120, texture: { src: SITE_ICON, tint: INK } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(1);
		expect(scene.updateEmbeddedDocuments).toHaveBeenCalledWith("Note", [
			{ _id: "site", texture: gmPrepPinTexture("site") },
		]);
	});

	it("writes nothing on a world whose pins already agree", async () => {
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const scene = {
			notes: [{ id: "site", ...site, texture: { src: SITE_ICON, tint: WHITE } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(0);
		expect(scene.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("writes nothing when a live pin hands its tint back as a Color", async () => {
		// The shape the test above CANNOT catch, and the one every real world is in. A stored tint
		// is a string; the tint read off a Note document is a `Color`, because that is what
		// ColorField#initialize returns. Compared with ===, no pin ever agrees, so this pass
		// rewrites every prep pin on every scene on every load for every GM — which is the exact
		// opposite of the "silent once they agree" contract that makes it safe to run at boot.
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const scene = {
			notes: [{ id: "site", ...site, texture: { src: SITE_ICON, tint: asColor(WHITE) } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(0);
		expect(scene.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});

	it("still re-draws a pin whose Color is genuinely the wrong one", async () => {
		// The other half of the same seam: reading a Color must not become "agree with anything".
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const scene = {
			notes: [{ id: "site", ...site, texture: { src: SITE_ICON, tint: asColor(INK) } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: true })).toBe(1);
		expect(scene.updateEmbeddedDocuments).toHaveBeenCalledWith("Note", [
			{ _id: "site", texture: gmPrepPinTexture("site") },
		]);
	});

	it("does nothing for a player, who cannot write another table’s scenes anyway", async () => {
		const site = filePage("sites-entry", "p1", { name: "The Barrow", type: "site" });
		const scene = {
			notes: [{ id: "old-site", ...site, texture: { src: THREAT_ICON, tint: "#ffffff" } }],
			updateEmbeddedDocuments: vi.fn(async () => {}),
		};

		expect(await refitGmPrepPins({ scenes: [scene], isGM: false })).toBe(0);
		expect(scene.updateEmbeddedDocuments).not.toHaveBeenCalled();
	});
});
