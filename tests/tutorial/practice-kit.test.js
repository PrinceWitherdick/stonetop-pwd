import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../module/fight/start-fight.js", () => ({ startFight: vi.fn(async () => ({})) }));
vi.mock("../../module/utils/pack-index.js", async importOriginal => ({ ...(await importOriginal()), ensurePackIndex: vi.fn() }));

import { fightOnScene } from "../../module/fight/fight-state.js";
import { startFight } from "../../module/fight/start-fight.js";
import { SYSTEM_ID } from "../../module/system-id.js";
import { ensurePackIndex } from "../../module/utils/pack-index.js";
import { hasGround, hasPracticeLeft, isPractice, practiceFlags } from "../../module/tutorial/practice.js";
import { hasKit, inPracticeFight, isPracticeCard, isReadyHero, mendKit, onPracticeQuery, openLane, putAwayGround, registerPracticeGround, setOutGround, startPracticeFight } from "../../module/tutorial/practice-ground.js";
import { fakeHooks } from "../fakes/hooks.js";

// The practice ground at work: that nothing of the campaign's goes when it is put away, that a learner
// ends with one whole practice character and one foe however the asks for them overlap, and that a lesson
// played again puts them back on their feet.

const before = { game: globalThis.game, Actor: globalThis.Actor, ui: globalThis.ui, CONST: globalThis.CONST };
const gm = { id: "gm0000000000gm00", name: "Gia", isGM: true, active: true };
const sam = { id: "sam000000000sam0", name: "Sam", isGM: false, active: true };
const FIELD_ID = "field0000000fiel";

let world;
let made;
let fightTab;
let failNext;

/** An actor that keeps what is written to it, dotted paths and all. */
function actorOf(data) {
	const actor = {
		...data, documentName: "Actor", writes: [],
		async update(changes) {
			actor.writes.push(changes);
			for (const [path, value] of Object.entries(changes)) {
				const keys = path.split(".");
				const last = keys.pop();
				let at = actor;
				for (const key of keys) at = at[key] ??= {};
				at[last] = value;
			}
		},
		async delete() { world.splice(world.indexOf(actor), 1); },
		getFlag: (scope, key) => actor.flags?.[scope]?.[key],
		async getTokenDocument(at) { return { toObject: () => ({ ...at, actorId: actor.id }) }; },
	};
	actor.sheet = {
		_applyPlaybookSelections: async () => {
			await new Promise(resolve => setTimeout(resolve, 5));
			if (failNext) { failNext = false; throw new Error("the playbook would not take"); }
		},
	};
	return actor;
}

beforeEach(() => {
	world = [];
	made = 0;
	fightTab = true;
	failNext = false;
	startFight.mockClear();
	const tokens = [];
	const field = {
		id: FIELD_ID, height: 1400, flags: practiceFlags("field"), tokens,
		createEmbeddedDocuments: async (_type, data) => { tokens.push(...data); },
	};
	const users = Object.assign([gm, sam], { activeGM: gm, get: id => [gm, sam].find(user => user.id === id) });
	globalThis.game = {
		...before.game, user: gm, users, folders: [], combats: [], scenes: [field],
		actors: Object.assign(world, { get: id => world.find(actor => actor.id === id) }),
		i18n: { localize: key => key, format: (key, data) => `${key} ${data?.name ?? ""}` },
		settings: { get: (_scope, key) => (key === "fightTab" ? fightTab : undefined) },
	};
	globalThis.CONST = { ...before.CONST, TOKEN_DISPOSITIONS: { FRIENDLY: 1, HOSTILE: -1 } };
	globalThis.ui = { notifications: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
	globalThis.Actor = {
		implementation: {
			create: async data => {
				await new Promise(resolve => setTimeout(resolve, 5));
				const actor = actorOf({ ...data, id: `made${String(++made).padStart(12, "0")}` });
				world.push(actor);
				return actor;
			},
		},
	};
	ensurePackIndex.mockResolvedValue({
		index: [{ _id: "heavy", type: "playbook", system: { slug: "the-heavy" } }],
		getDocument: async () => ({ flags: { stonetop: {} } }),
	});
});

afterEach(() => Object.assign(globalThis, before));

const ask = (what, user = sam) => onPracticeQuery({ what, userId: user.id });
const madeAs = role => world.filter(actor => actor.flags[SYSTEM_ID].practice.role === role);

describe("which cards go when the ground is put away", () => {
	const card = (speaker, flags = {}, content = "") => ({ speaker, content, flags: { [SYSTEM_ID]: flags } });

	beforeEach(() => {
		world.push(
			actorOf({ id: "hero0000000hero0", name: "Bran", type: "character", flags: practiceFlags("hero", sam.id) }),
			actorOf({ id: "pim000000000pim0", name: "Pim", type: "character", flags: {} }),
		);
	});

	it("are those a practice actor speaks", () => {
		expect(isPracticeCard(card({ actor: "hero0000000hero0", scene: FIELD_ID }))).toBe(true);
	});

	it("are never a real character's, on whatever map it was rolled", () => {
		expect(isPracticeCard(card({ actor: "pim000000000pim0", scene: FIELD_ID }))).toBe(false);
		expect(isPracticeCard(card({ actor: "pim000000000pim0", scene: FIELD_ID }, { about: [`Scene.${FIELD_ID}.Token.a`] }))).toBe(false);
	});

	it("are never what somebody types while the field is in view", () => {
		expect(isPracticeCard({ speaker: { scene: FIELD_ID, alias: "Gia" }, content: "hello", flags: {} })).toBe(false);
	});

	it("are not told by a name, which a learner may change to anybody's", () => {
		expect(isPracticeCard(card({ alias: "Stonetop" }, {}, "<p>Bran takes 3 damage</p>"))).toBe(false);
	});

	it("are those nobody speaks that say they are about one", () => {
		expect(isPracticeCard(card({ alias: "Stonetop" }, { about: ["Actor.hero0000000hero0"] }))).toBe(true);
		expect(isPracticeCard(card({ alias: "Stonetop" }, { about: [`Scene.${FIELD_ID}.Token.a`] }))).toBe(true);
		expect(isPracticeCard(card({ alias: "Stonetop" }, { about: ["Actor.pim000000000pim0"] }))).toBe(false);
	});
});

describe("a learner's practice character and foe", () => {
	it("are one of each, however many asks for them overlap", async () => {
		await Promise.all([ask("kit"), ask("kit"), ask("kit")]);
		expect(madeAs("hero")).toHaveLength(1);
		expect(madeAs("foe")).toHaveLength(1);
		expect(game.scenes[0].tokens).toHaveLength(2);
	});

	it("leave nothing half-made when making one fails, and are made whole on the next ask", async () => {
		failNext = true;
		await expect(ask("kit")).rejects.toThrow("would not take");
		expect(world).toHaveLength(0);
		await ask("kit");
		expect(isReadyHero(madeAs("hero")[0])).toBe(true);
		expect(madeAs("hero")[0].ownership[sam.id]).toBeGreaterThan(0);
	});

	it("replace one a GM's client left half-made", async () => {
		world.push(actorOf({ id: "half0000000half0", name: "Half", type: "character", flags: practiceFlags("hero", sam.id) }));
		expect(isReadyHero(world[0])).toBe(false);
		await ask("kit");
		expect(madeAs("hero").map(actor => actor.id)).not.toContain("half0000000half0");
		expect(madeAs("hero")).toHaveLength(1);
	});

	it("are made by the primary GM's client alone", async () => {
		game.users.activeGM = { id: "other", isGM: true, active: true };
		await ask("kit");
		expect(world).toHaveLength(0);
	});

	it("are never set out for the table on a player's word", async () => {
		expect(await ask("setOut", sam)).toBe(false);
	});
});

describe("setting the ground out and putting it away, when a part of it fails", () => {
	let fieldFails;
	let actorsStay;
	let quiet;

	beforeEach(() => {
		fieldFails = false;
		actorsStay = false;
		quiet = vi.spyOn(console, "error").mockImplementation(() => {});
		const field = game.scenes[0];
		game.scenes.length = 0;
		game.messages = [];
		vi.stubGlobal("canvas", { scene: {} });
		vi.stubGlobal("Folder", { create: async data => { const folder = { ...data, id: `folder${data.type}` }; game.folders.push(folder); return folder; } });
		vi.stubGlobal("Scene", {
			schema: { fields: {} },
			create: async data => {
				if (fieldFails) throw new Error("no field");
				game.scenes.push({ ...field, ...data, id: FIELD_ID, tokens: field.tokens });
				return game.scenes[0];
			},
		});
		vi.stubGlobal("ChatMessage", { create: vi.fn(async () => ({})) });
		const kept = { Scene: game.scenes, Actor: world, Folder: game.folders, ChatMessage: game.messages, Combat: game.combats };
		vi.stubGlobal("foundry", {
			...globalThis.foundry,
			utils: {
				...globalThis.foundry?.utils,
				getDocumentClass: name => ({
					deleteDocuments: async ids => {
						if (name === "Actor" && actorsStay) throw new Error("connection lost");
						for (const id of ids) kept[name].splice(kept[name].findIndex(doc => doc.id === id), 1);
					},
				}),
			},
		});
	});
	afterEach(() => { quiet.mockRestore(); vi.unstubAllGlobals(); });

	it("leaves one pair of folders however often the field fails, and a way to clear them", async () => {
		fieldFails = true;
		await setOutGround();
		await setOutGround();
		expect(game.folders.map(folder => folder.type)).toEqual(["Actor", "Scene"]);
		expect(hasGround()).toBe(false);
		expect(hasPracticeLeft()).toBe(true);
		await putAwayGround();
		expect(game.folders).toHaveLength(0);
		expect(hasPracticeLeft()).toBe(false);
	});

	it("makes everybody else's practice character when one person's fails, and names that person", async () => {
		failNext = true;
		await setOutGround();
		expect(madeAs("hero").map(hero => hero.flags[SYSTEM_ID].practice.of)).toEqual([sam.id]);
		expect(ui.notifications.warn).toHaveBeenCalledTimes(1);
		expect(ui.notifications.error).not.toHaveBeenCalled();
	});

	it("still offers to put away what a failed putting away left behind", async () => {
		await setOutGround();
		actorsStay = true;
		await putAwayGround();
		expect(hasGround()).toBe(false);
		expect(world.some(isPractice)).toBe(true);
		expect(hasPracticeLeft()).toBe(true);
		actorsStay = false;
		await putAwayGround();
		expect(hasPracticeLeft()).toBe(false);
	});
});

describe("where a learner's lane is", () => {
	const at = (x, y) => ({ x, y, width: 1, height: 1 });

	it("is the first with both its starting squares free", () => {
		expect(openLane([], 1400)).toBe(300);
		expect(openLane([at(500, 300), at(900, 300)], 1400)).toBe(500);
		// Somebody else's lane, left: free again, whatever heights everybody now stands at.
		expect(openLane([at(1200, 350), at(100, 410), at(700, 620), at(900, 760)], 1400)).toBe(300);
	});

	it("is never off the field or on somebody, with more learners than lanes", () => {
		const tokens = [];
		for (let learner = 0; learner < 10; learner += 1) {
			const y = openLane(tokens, 1400);
			expect(y + 100).toBeLessThanOrEqual(1400);
			expect(tokens.some(token => token.y === y)).toBe(false);
			tokens.push(at(500, y), at(900, y));
		}
	});
});

describe("a lesson played again", () => {
	it("lifts what Death's Door left before giving the HP back, so nobody is asked about a raising", async () => {
		const setPostDeathInsert = vi.fn(async () => {});
		const hero = actorOf({
			id: "hero0000000hero0", name: "Bran", type: "character", statuses: new Set(),
			system: { attributes: { hp: { value: 0, max: 20 } } },
			flags: { [SYSTEM_ID]: { ...practiceFlags("hero", gm.id)[SYSTEM_ID], deathsDoor: "dead", postDeathInsert: { slug: "ghost" } } },
			typedActor: { setPostDeathInsert, setPostDeathTabRequested: vi.fn(async () => {}) },
		});
		world.push(hero);
		await mendKit();
		expect(setPostDeathInsert).toHaveBeenCalledWith(null);
		expect(hero.flags[SYSTEM_ID].deathsDoor).toBeNull();
		expect(hero.system.attributes.hp.value).toBe(20);
		const wrote = key => hero.writes.findIndex(changes => Object.keys(changes).some(path => path.endsWith(key)));
		expect(wrote("deathsDoor")).toBeGreaterThanOrEqual(0);
		expect(wrote("deathsDoor")).toBeLessThan(wrote("hp.value"));
	});
});

describe("a lesson played again with no GM to answer", () => {
	const spent = (id, role, extra = {}) => actorOf({
		id, name: role, statuses: new Set(), flags: practiceFlags(role, sam.id),
		system: { attributes: { hp: { value: 0, max: 20 } } },
		typedActor: { setPostDeathTabRequested: vi.fn(async () => {}) }, ...extra,
	});

	beforeEach(() => {
		world.push(spent("hero0000000hero0", "hero"), spent("foe000000000foe0", "foe"));
		game.user = sam;
	});

	it("mends the player's own character on their own client, and says the foe is as it was", async () => {
		game.users.activeGM = null;
		await mendKit();
		expect(world[0].system.attributes.hp.value).toBe(20);
		expect(world[1].writes).toEqual([]);
		expect(ui.notifications.warn).toHaveBeenCalledTimes(1);
	});

	it("leaves both to a GM who does answer", async () => {
		game.users.activeGM = { ...gm, query: vi.fn(async () => true) };
		await mendKit();
		expect(game.users.activeGM.query).toHaveBeenCalledTimes(1);
		expect(world[0].writes).toEqual([]);
		expect(ui.notifications.warn).not.toHaveBeenCalled();
	});

	it("writes nothing over a GM who is connected but slow to answer, and says only that", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		game.users.activeGM = { ...gm, query: vi.fn(async () => { throw new Error("timed out"); }) };
		await mendKit();
		expect(world[0].writes).toEqual([]);
		expect(world[1].writes).toEqual([]);
		expect(ui.notifications.warn).toHaveBeenCalledTimes(1);
		expect(ui.notifications.warn.mock.calls[0][0]).toContain("mendUnanswered");
	});
});

describe("what a learner may be missing", () => {
	let hooks;

	beforeEach(() => {
		hooks = fakeHooks();
		vi.stubGlobal("Hooks", hooks);
		registerPracticeGround();
	});
	afterEach(() => vi.unstubAllGlobals());

	const signIn = async () => {
		hooks.fire("userConnected", sam, true);
		await new Promise(resolve => setTimeout(resolve, 60));
	};

	it("is put back when they sign in, foe or token, with their character kept", async () => {
		await ask("kit");
		expect(hasKit(sam.id)).toBe(true);
		const hero = madeAs("hero")[0];

		await madeAs("foe")[0].delete();
		expect(hasKit(sam.id)).toBe(false);
		await signIn();
		expect(hasKit(sam.id)).toBe(true);

		const { tokens } = game.scenes[0];
		tokens.splice(tokens.findIndex(token => token.actorId === hero.id), 1);
		expect(hasKit(sam.id)).toBe(false);
		await signIn();
		expect(hasKit(sam.id)).toBe(true);
		expect(madeAs("hero")).toEqual([hero]);
	});

	it("is a place in the fight, when it was started with others ticked", async () => {
		await ask("kit");
		game.user = sam;
		const [hero, foe] = [madeAs("hero")[0], madeAs("foe")[0]];
		const field = game.scenes[0];
		const combat = { scene: field, active: true, flags: { [SYSTEM_ID]: { fight: true } }, getFlag: (scope, key) => combat.flags[scope]?.[key], combatants: [{ sceneId: FIELD_ID, actorId: "somebody" }] };
		expect(inPracticeFight()).toBe(false);
		game.combats = [combat];
		expect(fightOnScene(field)).toBe(combat);
		expect(inPracticeFight()).toBe(false);
		combat.combatants.push({ sceneId: FIELD_ID, actorId: hero.id });
		expect(inPracticeFight()).toBe(false);
		combat.combatants.push({ sceneId: FIELD_ID, actorId: foe.id });
		expect(inPracticeFight()).toBe(true);
	});

	it("is a map to look at once the field is put away, for whoever was on it and nobody else", () => {
		const view = vi.fn(async () => {});
		const field = game.scenes[0];
		game.scenes.active = { id: "village", view };
		const gone = scene => hooks.fire("deleteScene", scene);

		vi.stubGlobal("canvas", { scene: { id: "village" } });
		gone(field);
		vi.stubGlobal("canvas", { scene: { id: "barrow" } });
		gone({ id: "barrow", flags: {} });
		expect(view).not.toHaveBeenCalled();

		vi.stubGlobal("canvas", { scene: field });
		gone(field);
		expect(view).toHaveBeenCalledTimes(1);
		game.scenes.active = undefined;
		expect(() => gone(field)).not.toThrow();
	});
});

describe("the practice fight", () => {
	it("is started with the Fight tab on, and explained with it off", async () => {
		await startPracticeFight();
		expect(startFight).toHaveBeenCalledTimes(1);
		fightTab = false;
		await startPracticeFight();
		expect(startFight).toHaveBeenCalledTimes(1);
		expect(ui.notifications.warn).toHaveBeenCalledTimes(1);
	});
});
