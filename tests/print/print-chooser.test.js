import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SYSTEM_ID } from "../../module/system-id.js";

// The Print Sheets chooser (module/print/open-print.js). A follower is not offered under People:
// its character's inserts print it (insert-pages.js#buildInserts), and the user's call was that
// nobody wants a follower's sheet without its character's.

const picked = vi.hoisted(() => ({ calls: [], onPick: null }));
vi.mock("../../module/dialogs/PersonPickerDialog.js", () => ({
	pickPerson: async opts => { picked.calls.push(opts); await picked.onPick?.(opts); return null; },
}));
const windows = vi.hoisted(() => []);
vi.mock("../../module/print/PrintWindow.js", () => ({
	PrintWindow: class {
		constructor(actors, options) {
			Object.assign(this, { actors, options, rendered: false, position: { left: 40, top: 30, width: 900, height: 700 } });
			windows.push(this);
		}
		render() { this.rendered = true; }
		close() { this.rendered = false; }
	},
}));

const { openPrint } = await import("../../module/print/open-print.js");

const actor = (id, type, flags = {}, system = {}) => ({
	id, uuid: `Actor.${id}`, name: id, type, img: "", system,
	flags: { [SYSTEM_ID]: flags },
	testUserPermission: () => true,
});

let priorGame, priorFromUuid;
beforeEach(() => {
	priorGame = global.game; priorFromUuid = global.fromUuidSync;
	picked.calls = []; picked.onPick = null; windows.length = 0;
});
afterEach(() => { global.game = priorGame; global.fromUuidSync = priorFromUuid; });

describe("the Print Sheets chooser", () => {
	it("lists the people who are nobody's follower, and not those who are", async () => {
		const cadi = actor("cadi", "character", { customFollowers: { abc: { actorUuid: "Actor.maeve" } } });
		const actors = [
			cadi,
			actor("maeve", "npc", {}, { occupation: "Hunter" }),
			actor("hound", "npc", { followerOrigin: { characterUuid: "Actor.cadi", ftype: "animal-companion", slug: "" } }),
			actor("tovia", "npc", {}, { occupation: "Midwife" }),
		];
		global.game = { user: { id: "u" }, actors: Object.assign([...actors], { contents: actors, get: id => actors.find(a => a.id === id) }) };
		global.fromUuidSync = uuid => actors.find(a => a.uuid === uuid) ?? null;
		// The hound's card must stand on Cadi for the stamp to count.
		cadi.flags[SYSTEM_ID].animalCompanion = { type: "wolf", details: {} };

		await openPrint();
		const groups = Object.fromEntries(picked.calls[0].groups.map(g => [g.key, g.people.map(p => p.name)]));
		expect(groups).toEqual({ characters: ["cadi"], people: ["tovia"] });
	});

	// The chooser stays open after "Preview", so the reader can change the ticks and look again.
	// Each press replaces the preview where it stood rather than stacking a second one over it.
	it("previews each answer in one window, replaced in place, and stays open", async () => {
		const actors = [actor("cadi", "character"), actor("tovia", "npc")];
		global.game = { user: { id: "u" }, actors: Object.assign([...actors], { contents: actors, get: id => actors.find(a => a.id === id) }) };
		global.fromUuidSync = () => null;
		picked.onPick = opts => {
			expect(opts.cancelLabel).toBe("Close");
			opts.onChoose(["cadi"]);
			opts.onChoose(["cadi", "tovia"]);
		};

		const win = await openPrint();
		expect(windows.map(w => w.actors.map(a => a.id))).toEqual([["cadi"], ["cadi", "tovia"]]);
		expect(windows[0].rendered).toBe(false);
		expect(windows[1].options).toMatchObject({ left: 40, top: 30, width: 900, height: 700 });
		expect(win).toBe(windows[1]);
	});
});
