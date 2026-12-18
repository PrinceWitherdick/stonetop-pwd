import { afterEach, describe, expect, it } from "vitest";
import { actsForDocument, primaryGM, isPrimaryGM, anyActiveGM } from "../../module/utils/primary-gm.js";

// The three questions about "which GM" all answer from primaryGM(): Foundry's activeGM, else the
// first connected GM, else nobody.

const prevGame = globalThis.game;
afterEach(() => { globalThis.game = prevGame; });

function setUsers(list, { activeGM = null, me = list[0] } = {}) {
	const users = [...list];
	users.activeGM = activeGM;
	globalThis.game = { users, user: me };
}

const gm1    = { id: "gm1", isGM: true, active: true };
const gm2    = { id: "gm2", isGM: true, active: true };
const away   = { id: "away", isGM: true, active: false };
const player = { id: "p", isGM: false, active: true };

describe("primaryGM", () => {
	it("is Foundry's activeGM when there is one", () => {
		setUsers([gm1, gm2], { activeGM: gm2, me: gm1 });
		expect(primaryGM()).toBe(gm2);
		expect(isPrimaryGM()).toBe(false);
	});

	it("falls back to the first connected GM, skipping one who is away", () => {
		setUsers([away, player, gm1, gm2], { me: gm1 });
		expect(primaryGM()).toBe(gm1);
		expect(isPrimaryGM()).toBe(true);
	});

	it("is null with no GM connected, when a lone client still counts as primary", () => {
		setUsers([away, player], { me: player });
		expect(primaryGM()).toBeNull();
		expect(isPrimaryGM()).toBe(true);
		expect(anyActiveGM()).toBe(false);
	});
});

describe("actsForDocument", () => {
	const PLAYER = { id: "p1", isGM: false, active: true };
	const GM = { id: "gm", isGM: true, active: true };
	const P2 = { id: "p2", isGM: false, active: true };
	const P3 = { id: "p3", isGM: false, active: true };
	const AWAY = { id: "p0", isGM: false, active: false };
	/** A board owned by these users. */
	const board = (...owners) => ({ testUserPermission: (user, level) => level === "OWNER" && owners.includes(user) });

	it("is the primary GM's while one is connected", () => {
		setUsers([PLAYER, GM], { me: GM });
		expect(actsForDocument(board(PLAYER))).toBe(true);
		setUsers([PLAYER, GM], { me: PLAYER });
		expect(actsForDocument(board(PLAYER))).toBe(false);
	});

	// With no GM on, isPrimaryGM() is true everywhere, so every owner used to write.
	it("is ONE connected owner's with no GM on: the lowest id, the same on every client", () => {
		const doc = board(AWAY, PLAYER, P2, P3);
		setUsers([AWAY, PLAYER, P2, P3], { me: PLAYER });
		expect(actsForDocument(doc)).toBe(true);
		setUsers([AWAY, PLAYER, P2, P3], { me: P2 });
		expect(actsForDocument(doc)).toBe(false);
		setUsers([AWAY, PLAYER, P2, P3], { me: P3 });
		expect(actsForDocument(doc)).toBe(false);
	});

	it("passes over a connected player who does not own the board", () => {
		setUsers([PLAYER, P2], { me: P2 });
		expect(actsForDocument(board(P2))).toBe(true);
	});

	it("is every client's for a document that cannot say who owns it", () => {
		setUsers([PLAYER, P2], { me: P2 });
		expect(actsForDocument({})).toBe(true);
	});
});
