import { describe, it, expect, beforeEach, vi } from "vitest";

// The GM Toolkit card bound to a trip, from Plan an Expedition's side (dialogs/expedition-card.js).
// The card keeps the linked documents and the notes; the wizard writes them THROUGH it, whole-array,
// keeping every other card's `tripId` (an ArrayField is diffed by replacement).

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));

let toolkit = null;
vi.mock("../../module/actors/gmtoolkit/gm-toolkit-actor.js", async importOriginal => ({
	...(await importOriginal()),
	theGmToolkit: () => toolkit,
}));

const { cardForTrip, writeCard, ensureCardForTrip, addCardEntry, removeCardEntry, setCardEntryNote } =
	await import("../../module/dialogs/expedition-card.js");

function makeToolkit(rows) {
	const actor = {
		id: "gm-toolkit",
		system: { expeditions: rows },
		update: vi.fn(async change => { actor.system.expeditions = change["system.expeditions"]; }),
	};
	return actor;
}

beforeEach(() => {
	let n = 0;
	globalThis.foundry.utils.randomID = () => `rid${++n}`;
	toolkit = makeToolkit([
		{ id: "c1", name: "To the Pass", tripId: "t1", notes: "<p>Bring rope</p>", entries: [{ id: "e1", uuid: "Actor.a", type: "Actor", name: "Crinwin", note: "" }] },
		{ id: "c2", name: "To Marshedge", tripId: "t2", entries: [] },
	]);
});

describe("cardForTrip", () => {
	it("finds the card bound to a trip", () => {
		const found = cardForTrip("t2");
		expect(found.actor).toBe(toolkit);
		expect(found.card).toMatchObject({ id: "c2", name: "To Marshedge", tripId: "t2" });
	});

	it("answers null with no id, no such card, or no toolkit", () => {
		expect(cardForTrip("")).toBeNull();
		expect(cardForTrip("t9")).toBeNull();
		toolkit = null;
		expect(cardForTrip("t1")).toBeNull();
	});
});

describe("writeCard", () => {
	it("writes the whole list and keeps every other card's trip", async () => {
		await writeCard(toolkit, "c1", card => ({ ...card, name: "To the Barrier Pass" }));
		expect(toolkit.update).toHaveBeenCalledTimes(1);
		const written = toolkit.update.mock.calls[0][0]["system.expeditions"];
		expect(written.map(c => c.tripId)).toEqual(["t1", "t2"]);
		expect(written[0]).toMatchObject({ name: "To the Barrier Pass", notes: "<p>Bring rope</p>" });
		expect(written[0].entries).toHaveLength(1);
	});

	it("writes nothing for a null change or an unknown card", async () => {
		await writeCard(toolkit, "c1", () => null);
		await writeCard(toolkit, "nope", card => card);
		expect(toolkit.update).not.toHaveBeenCalled();
	});
});

describe("ensureCardForTrip", () => {
	it("creates a card once, bound and named, and reuses it after", async () => {
		const first = await ensureCardForTrip({ id: "t3" }, "To the Ruined Tower");
		expect(first.card).toMatchObject({ name: "To the Ruined Tower", tripId: "t3" });
		expect(toolkit.system.expeditions).toHaveLength(3);
		const again = await ensureCardForTrip({ id: "t3" }, "Anything");
		expect(again.card.id).toBe(first.card.id);
		expect(toolkit.system.expeditions).toHaveLength(3);
		expect(toolkit.update).toHaveBeenCalledTimes(1);
	});

	it("answers null with no toolkit", async () => {
		toolkit = null;
		expect(await ensureCardForTrip({ id: "t3" }, "x")).toBeNull();
	});
});

describe("the card's linked documents", () => {
	it("adds one with a fresh id, notes it, and takes it off", async () => {
		await addCardEntry(toolkit, "c2", { id: "ignored", uuid: "Scene.s", type: "Scene", name: "The Flats" });
		const added = toolkit.system.expeditions[1].entries[0];
		expect(added).toMatchObject({ uuid: "Scene.s", type: "Scene", name: "The Flats" });
		expect(added.id).not.toBe("ignored");

		await setCardEntryNote(toolkit, "c2", added.id, "the map");
		expect(toolkit.system.expeditions[1].entries[0].note).toBe("the map");
		const writes = toolkit.update.mock.calls.length;
		await setCardEntryNote(toolkit, "c2", added.id, "the map");
		expect(toolkit.update.mock.calls.length).toBe(writes);

		await removeCardEntry(toolkit, "c2", added.id);
		expect(toolkit.system.expeditions[1].entries).toEqual([]);
	});
});
