import { describe, it, expect, afterEach } from "vitest";
import { moduleFiles, readRepo } from "../fakes/css.js";
import { SYSTEM_ID } from "../../module/system-id.js";
import { campaignActors, isPractice, onLeadersGround, practiceFlags, practiceOf, sameGround } from "../../module/tutorial/practice.js";
import { charactersOwnedBy, getPlayerCharacters, partyCharacters, playsCharacter } from "../../module/utils/playbook-actors.js";
import { trackForActor } from "../../module/timeline/timeline-store.js";

// PRACTICE CHARACTERS ARE NOBODY'S PC. The Tutorial's practice ground (module/tutorial/practice-ground.js)
// makes every user a real `character` with a real playbook, and a real `monster` to fight, because the
// lessons are played on the real sheets. "A character with a playbook" is also how this system knows a
// player character (utils/playbook-actors.js), so without a rule a practice character would be offered a
// love letter, counted at End of Session, given a thread on the Timeline and listed as one of the party.
//
// THE RULE: a list of the world's people that OFFERS or COUNTS them starts from `campaignActors`, and a
// rule that pairs two people up keeps to one ground (`sameGround`). A test that asks ONE actor what it is
// needs nothing: a practice character rolls, fights and takes harm by the same rules as any other.
//
// WHAT IS CAUGHT: a new line in module/ that takes the world's actors as a list (`game.actors`, but not a
// lookup by id), or that picks a list of actors over by type, and says nothing of the ground. The count
// per file below is what was read and judged. A line that offers or counts people belongs on
// `campaignActors`; raise a number only for one that does not.

const REVIEWED = {
	// Handed to a function that keeps to one ground itself, or that is handed a list already kept to one.
	"module/actors/character/follower-bond.js": 3,
	"module/actors/character/follower-handoff.js": 1,
	"module/actors/character/up-with-people.js": 2,
	"module/actors/character/supply-payer.js": 2,
	"module/actors/character/healers-arts.js": 1,
	"module/actors/character/roll-boosts.js": 1,
	"module/actors/character/give-advantage.js": 1,
	"module/actors/character/inspiration-flow.js": 1,
	"module/actors/character/invocation-apply.js": 1,
	"module/actors/steading/steading-trade-card.js": 2,
	"module/campaign/player-wishes.js": 1,
	"module/print/print-document.js": 2,
	"module/fight/start-fight.js": 3,
	"module/timeline/timeline-store.js": 1,
	"module/camp/camp-store.js": 1,
	// Who HOLDS a thing no practice character has: a mark laid, a summoning, a charm, a condemned brand, a love
	// letter, an ask, a move of another playbook's, an arcanum, a homebrew playbook.
	"module/actors/character/StonetopCharacter.js": 1,
	"module/actors/character/StonetopCharacterSheet.js": 6,
	"module/actors/character/blessed-marks.js": 2,
	"module/actors/character/bodysnatcher.js": 1,
	"module/actors/character/bolster.js": 1,
	"module/actors/character/condemn.js": 2,
	"module/actors/character/fight-states.js": 1,
	"module/actors/character/love-letter-lists.js": 1,
	"module/actors/character/love-letter-notice.js": 4,
	"module/actors/character/love-letter-outcome.js": 2,
	"module/actors/character/love-letters.js": 1,
	"module/actors/character/manifest.js": 1,
	"module/actors/character/owns-move.js": 1,
	"module/actors/character/post-death-moves.js": 1,
	"module/actors/character/repositories/FoundryArcanaRepository.js": 1,
	"module/actors/gmtoolkit/gm-letters-tab.js": 1,
	"module/combat/battle-holds.js": 2,
	"module/combat/command-holders.js": 3,
	"module/fight/defend-spend.js": 4,
	"module/fight/hero-moves.js": 6,
	"module/hooks/arcana-card-edits.js": 1,
	"module/item/arcanum-access.js": 4,
	"module/playbooks/homebrew-missing.js": 1,
	"module/playbooks/homebrew-store.js": 5,
	"module/struggle/struggle-store.js": 2,
	"module/hooks/StonetopSingleton.js": 2,
	// Somebody found by the pointer another document keeps: a follower's leader, a crew member, a patient.
	"module/utils/requisition-asset.js": 1,
	"module/actors/character/crew-people.js": 1,
	"module/actors/character/follower-masters.js": 2,
	"module/actors/character/group-member-actors.js": 2,
	"module/actors/character/deaths-door-relay.js": 2,
	"module/actors/character/vitals-mirror.js": 3,
	"module/campaign/retire-pc.js": 1,
	"module/seasons/seasons-change-reminders.js": 1,
	// The steading, a settlement, the GM Toolkit or an NPC, and the practice ground makes none of them.
	"module/actors/gmtoolkit/gm-toolkit-actor.js": 1,
	"module/actors/settlement/settlement-actor.js": 1,
	"module/actors/settlement/settlement-portrait.js": 1,
	"module/actors/settlement/settlement-residents.js": 2,
	"module/actors/settlement/settlement-type.js": 1,
	"module/actors/steading/steading-people.js": 5,
	"module/actors/steading/winter-debt.js": 3,
	"module/dialogs/WeatherDialog.js": 1,
	"module/dialogs/catalog/PeopleSource.js": 2,
	"module/utils/world.js": 1,
	// Load-time upkeep that is right for any sheet, and the copies the world holds of a compendium's actors.
	"module/actors/character/create-character.js": 2,
	"module/book2-art/reapply.js": 2,
	"module/book2-art/repoint-portraits.js": 1,
	"module/hooks/PbtaSheetConfig.js": 1,
	"module/hooks/Ready.js": 13,
	"module/hooks/SeedActors.js": 4,
	"module/hooks/SeedItems.js": 1,
	"module/utils/deployable-actor.js": 1,
	// The tokens on ONE map (the practice field holds only practice tokens), or the targets of one blow.
	"module/combat/attack-flow.js": 1,
	"module/combat/readiness-loss.js": 1,
	"module/fight/deploy-layout.js": 2,
	// A compendium's entries, not the world's.
	"module/bestiary/monster-ref-index.js": 1,
	"module/dialogs/catalog/MonsterSource.js": 1,
	"module/journal/StonetopBestiaryPageSheet.js": 1,
	"module/things-below/corrupt-being-dialog.js": 1,
	// The practice ground itself, and the finder of its own actors (practice.js#practiceActor).
	"module/tutorial/practice-ground.js": 1,
	"module/tutorial/practice.js": 1,
};

// Walks that repair what is stored, once, at load: right for any sheet, a practice one included.
const REPAIRS = "module/migration/";

/** The world's actors taken as a list: `game.actors` other than one looked up, or something asked of the collection itself. */
const WORLD_ACTORS = /\bgame\s*\??\.\s*actors\b(?!\s*\??\.\s*(?:get|has|getName|size|documentClass|directory|render|importFromCompendium|fromCompendium)\b)/;
const TYPE_TEST = /type [!=]== "(?:character|npc|monster)"|(?:PERSON|ACTOR)\w*TYPES\.has/;
const OVER_A_LIST = /\.(?:filter|some|find|every|flatMap|reduce|map)\??\.?\(|for \(/;
const SAYS_WHICH_GROUND = /campaignActors|actorsBeside|isPractice|sameGround/;
const COMMENT = /^\s*(?:\/\/|\/?\*)/;

/** The lines of a source that go over the world's people without saying which ground. */
function unjudged(source) {
	return source.split("\n").filter(line => !COMMENT.test(line) && !SAYS_WHICH_GROUND.test(line)
		&& (WORLD_ACTORS.test(line) || (TYPE_TEST.test(line) && OVER_A_LIST.test(line))));
}

// Where ONE actor is turned away, or two are held to one ground: no list, so nothing above would miss
// the check if it went. Each must still ask outside its imports.
const DOORS = [
	"module/actors/character/StonetopCharacterSheet.js", // its background's neighbors go to nobody's steading
	"module/actors/character/follower-handoff.js",
	"module/actors/character/healers-arts.js",
	"module/actors/character/roll-boosts.js",
	"module/actors/character/shared-sheets.js",
	"module/actors/character/supply-cost.js",
	"module/actors/character/up-with-people.js",
	"module/actors/steading/StonetopSteading.js",
	"module/actors/steading/StonetopSteadingSheet.js",
	"module/camp/camp-flow.js",
	"module/camp/camp-store.js",
	"module/fight/start-fight.js",
	"module/hooks/Ready.js",
	"module/hooks/assign-to-player.js",
	"module/struggle/struggle-flow.js", // its setup lists the real party
	"module/timeline/timeline-store.js",
];

describe("practice characters stay out of the campaign", () => {
	it("catches the forms it means to", () => {
		for (const line of [
			`const pcs = actors.filter(a => a.type === "character");`,
			`for (const actor of game.actors ?? []) count(actor);`,
			`const all = globalThis.game?.actors?.contents ?? [];`,
			`const some = game.actors.filter(wanted);`,
			`return list.filter(a => PERSON_ACTOR_TYPES.has(a.type));`,
		]) expect(unjudged(line), line).toHaveLength(1);
		for (const line of [
			`const pcs = campaignActors("character", game.actors);`,
			`const pcs = actors.filter(a => a.type === "character" && sameGround(a, hero));`,
			`const one = game.actors?.get(id);`,
			`if (actor?.type === "character") roll(actor);`,
			`// game.actors.filter(a => a.type === "character")`,
		]) expect(unjudged(line), line).toHaveLength(0);
	});

	it("has judged every walk of the world's people in module/", () => {
		const found = {};
		for (const file of moduleFiles()) {
			const count = file.startsWith(REPAIRS) ? 0 : unjudged(readRepo(file)).length;
			if (count) found[file] = count;
		}
		expect(found).toEqual(REVIEWED);
	});

	it("still turns practice actors away at each door", () => {
		const open = DOORS.filter(file => !readRepo(file).split("\n")
			.some(line => /actorsBeside\(|isPractice\(|sameGround\(/.test(line) && !COMMENT.test(line)));
		expect(open).toEqual([]);
	});
});

// An actor made FROM a character (a follower, a crew member, a group's member put on the map) is the
// practice ground's when the character is, or it is a stray in the campaign once the ground is gone.
describe("an actor made for a character", () => {
	it("is made by createLeadersActor, on that character's ground", () => {
		const makers = moduleFiles().filter(file => file.startsWith("module/actors/character/"))
			.flatMap(file => readRepo(file).split("\n").filter(line => !COMMENT.test(line) && /\bActor\.create\(/.test(line)).map(line => [file, line]));
		expect(makers.map(([file]) => file)).toEqual(["module/actors/character/follower-actors.js"]);
		expect(makers[0][1]).toContain("onLeadersGround(");
	});
});

// A list ONE character's move or camp picks somebody from: it must say whose, or a practice character's
// reaches the party (and spends their food, marks their XP, gives them advantage).
describe("a list a move picks from", () => {
	it("says whose move it is", () => {
		for (const file of [
			"module/pc-asks/pc-ask-flow.js",
			"module/actors/character/give-advantage-flow.js",
			"module/actors/character/inspiration-flow.js",
			"module/actors/character/invocation-apply.js",
			"module/camp/CampWindow.js",
		]) {
			const lists = readRepo(file).split("\n").filter(line => !COMMENT.test(line) && /\b(?:getPlayerCharacters|partyCharacters|party)\(\{?/.test(line) && !/party\(\);/.test(line));
			expect(lists.length, file).toBeGreaterThan(0);
			for (const line of lists) expect(line, file).toMatch(/beside:/);
		}
	});
});

describe("the flag", () => {
	const hero = { id: "h", type: "character", flags: practiceFlags("hero", "u1") };
	const pim = { id: "p", type: "character", flags: {} };

	it("reads what the practice ground made a document as", () => {
		expect(practiceOf(hero)).toEqual({ role: "hero", of: "u1" });
		expect(practiceOf({ flags: practiceFlags("field") })).toEqual({ role: "field" });
		expect(practiceOf(pim)).toBeNull();
		expect(practiceOf(null)).toBeNull();
		expect(isPractice(hero)).toBe(true);
		expect(isPractice(pim)).toBe(false);
	});

	it("is kept under the package id", () => {
		expect(Object.keys(practiceFlags("hero", "u1"))).toEqual([SYSTEM_ID]);
	});

	it("goes on whoever is made for a practice character, beside what they already carry", () => {
		const data = { name: "Rook", flags: { [SYSTEM_ID]: { followerOrigin: { slug: "rook" } }, core: { a: 1 } } };
		const made = onLeadersGround(data, hero);
		expect(practiceOf(made)).toEqual({ role: "follower", of: "u1" });
		expect(made.flags[SYSTEM_ID].followerOrigin).toEqual({ slug: "rook" });
		expect(made.flags.core).toEqual({ a: 1 });
		expect(onLeadersGround(data, pim)).toBe(data);
		expect(onLeadersGround(data, null)).toBe(data);
	});

	it("keeps a pairing to one ground", () => {
		expect(sameGround(hero, { flags: practiceFlags("foe", "u1") })).toBe(true);
		expect(sameGround(pim, { id: "q" })).toBe(true);
		expect(sameGround(hero, pim)).toBe(false);
	});

	it("lists the campaign's own, of the types asked for", () => {
		const wolf = { id: "w", type: "monster", flags: {} };
		const foe = { id: "f", type: "monster", flags: practiceFlags("foe", "u1") };
		const world = { contents: [hero, pim, foe, wolf] };
		expect(campaignActors(null, world)).toEqual([pim, wolf]);
		expect(campaignActors("character", world)).toEqual([pim]);
		expect(campaignActors(new Set(["monster", "npc"]), [foe, wolf])).toEqual([wolf]);
		expect(campaignActors("character", null)).toEqual([]);
	});
});

describe("the lists of player characters", () => {
	const owner = 3;
	const playbook = { slug: "the-heavy", name: "The Heavy" };
	const pim = { id: "p", type: "character", system: { playbook }, ownership: { u1: owner }, hasPlayerOwner: true, flags: {} };
	const hero = { id: "h", type: "character", system: { playbook }, ownership: { u1: owner }, hasPlayerOwner: true, flags: practiceFlags("hero", "u1") };
	const before = { game: globalThis.game, CONST: globalThis.CONST };

	afterEach(() => {
		globalThis.game = before.game;
		globalThis.CONST = before.CONST;
	});

	it("leave the practice ground's out", () => {
		globalThis.game = { actors: { contents: [pim, hero] } };
		globalThis.CONST = { ...(before.CONST ?? {}), DOCUMENT_OWNERSHIP_LEVELS: { OWNER: owner } };
		expect(getPlayerCharacters()).toEqual([pim]);
		expect(partyCharacters()).toEqual([pim]);
		expect(charactersOwnedBy("u1")).toEqual([pim]);
	});

	it("are the practice ground's own for a practice character's move, and the party's for anybody else's", () => {
		const gms = { ...hero, id: "g", hasPlayerOwner: false, flags: practiceFlags("hero", "gm") };
		globalThis.game = { actors: { contents: [pim, hero, gms] } };
		expect(getPlayerCharacters({ beside: hero })).toEqual([hero, gms]);
		expect(partyCharacters({ exclude: "h", beside: hero })).toEqual([gms]);
		expect(getPlayerCharacters({ beside: pim })).toEqual([pim]);
		expect(partyCharacters({ beside: null })).toEqual([pim]);
	});

	it("leave a practice character played by its learner, whoever they have assigned", () => {
		const owned = { ...hero, testUserPermission: () => true };
		expect(playsCharacter(owned, { id: "u1", character: { id: "p" } })).toBe(true);
		expect(playsCharacter(owned, { id: "u1", isGM: true, character: null })).toBe(true);
		expect(playsCharacter(owned, { id: "u2", character: null })).toBe(false);
		expect(playsCharacter(pim, { id: "u1", character: { id: "p" } })).toBe(true);
	});

	it("give a practice character no thread on the Timeline", () => {
		expect(trackForActor(hero)).toBeNull();
		expect(trackForActor(pim)).toMatchObject({ trackId: "p", trackKind: "character" });
	});
});
