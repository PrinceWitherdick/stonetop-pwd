/**
 * The Tutorial's practice ground: a plain field to fight on, and for everybody a practice character
 * and a foe of their own, so a lesson is played with the real buttons and nothing of the campaign is
 * touched. A GM sets it out and puts it away; every document it makes is marked (PRACTICE_FLAG), and
 * whatever lists or records the campaign's people passes a marked one by (tutorial/practice.js).
 *
 * A learner owns their practice character. Their foe stays the GM's, with the learner looking on:
 * a foe a player owned would be a hero to every rule that sorts a fight into sides
 * (fight/fight-sides.js). So a blow on it is applied by the GM's client, as on any monster.
 */
import { DEATHS_DOOR_FLAG, HARD_TO_KILL_TRADE_FLAG } from "../actors/character/deaths-door.js";
import { deathsDoorRollMarker, rollMarkerDeletion } from "../actors/character/deaths-door-actor.js";
import { CREATION_FINISHED_FLAG } from "../actors/character/onboarding-progress.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";
import { applyDamageCard } from "../combat/attack-flow.js";
import { FOES, HEROES } from "../fight/engagements.js";
import { fightOnScene } from "../fight/fight-state.js";
import { combatantsFor, defeatedStatusId } from "../fight/out-of-the-fight.js";
import { startFight } from "../fight/start-fight.js";
import { isFightTabEnabled } from "../settings.js";
import { ITEMS_PACK, SYSTEM_ID } from "../system-id.js";
import { cardButtonFace, stonetopChatCard, whisperGm } from "../utils/chat.js";
import { damageRowActorAt } from "../utils/damage.js";
import { askGMClient, deletionUpdate, ownershipLevels, queryAsker, resolveSync } from "../utils/foundry-compat.js";
import { onePress } from "../utils/one-press.js";
import { ensurePackIndex } from "../utils/pack-index.js";
import { isActingPrimaryGM } from "../utils/primary-gm.js";
import { speakerActor } from "../utils/speaker-actor.js";
import { composeInstinct, escHtml } from "../utils/strings.js";
import { inTurn } from "../utils/turn-queue.js";
import { format, localize } from "../utils/i18n.js";
import { hasGround, isPractice, practiceActor, practiceFlags, practiceFolder, practiceOf, practiceScene } from "./practice.js";

const KEY = "stonetop.tutorial";

/** The query that has the primary GM's client set out the ground, or make or mend somebody's practice character and foe. */
export const PRACTICE_QUERY = "stonetop.practiceGround";

/**
 * The icon of each thing a button of the Tutorial's does, in its window or on a card. The words are
 * `stonetop.tutorial.actions.<key>` (tests/tutorial/lessons.test.js holds the two to one set of keys).
 */
export const ACTION_ICONS = Object.freeze({
	open: "fa-graduation-cap",
	setOut: "fa-flag",
	askGround: "fa-hand",
	fetchKit: "fa-user-plus",
	fillKit: "fa-user-plus",
	startFight: "fa-hand-fist",
	askFight: "fa-hand"
});

/** The flag on a card the Tutorial posts, naming what its button does: "open", "setOut" or "startFight". */
const CARD_FLAG = "tutorialCard";

const FOLDER_COLOR = "#5b6f4a";

/** The field, in pixels: a lane across it for each learner, their character facing their foe three squares off. */
const FIELD = Object.freeze({ grid: 100, width: 1600, left: 500, right: 900, top: 300, lane: 200, paper: "#cdbf9c" });

/**
 * The practice character: a Heavy, the plainest sheet to read a fight off, with a blade for Clash
 * and a crossbow for Let Fly. Every choice the book leaves open is given its first answer.
 */
export const READY_HERO = Object.freeze({
	playbook: "the-heavy",
	// A background that adds nobody to the steading and asks nothing at creation.
	background: "blood-soaked-past",
	stats: Object.freeze({ str: 2, dex: 1, con: 1, int: -1, wis: 0, cha: 0 }),
	possessions: Object.freeze(["weapons-of-war", "chirurgeons-tools"]),
	possessionChoices: Object.freeze({ "weapons-of-war": Object.freeze(["sword", "crossbow", "mace-or-flail"]) }),
	// Ticked as carried on the Inventory page, each as `possession:choice`: a weapon owned is not a
	// weapon in hand, and Let Fly asks for a ranged one.
	carried: Object.freeze(["weapons-of-war:sword", "weapons-of-war:crossbow"]),
	// Undefined marks, as Outfit leaves a character who set out with a normal load: without any, the
	// first thing ticked on the Inventory page is refused (Have What You Need has nothing to spend).
	undefined: Object.freeze({ regular: 3, small: 3 })
});

/**
 * The foe each practice character fights: a stat line of the system's own, no creature of the book's.
 * Hardy enough to stand three of a Heavy's best blows, since a lesson lands two, and padded so the
 * damage card has Armor to take off. Its own blow always gets something through the Heavy's 2 Armor,
 * so applying it shows on the sheet.
 */
export const SPARRING_PARTNER = Object.freeze({ hp: 30, armor: 1, damage: "d6+2", icon: "human-individual" });

/* -------------------------------------------- */
/*  Setting it out                              */
/* -------------------------------------------- */

/** Whether the ground is being set out or put away, so a second press doesn't start it twice. */
let busy = false;

/**
 * Set out the practice ground: the field, and a practice character and a foe for everybody. GMs only.
 *
 * Everything is made by the primary GM's client, whoever asks, and there one at a time (makeKit): a
 * player signing in meanwhile has theirs made by that client too, and two at it would make two.
 */
export async function setOutGround() {
	if (!game.user.isGM || busy || hasGround()) return;
	if (!isActingPrimaryGM()) {
		await askPrimaryGM("setOut", "set out the practice ground");
		return;
	}
	busy = true;
	ui.notifications.info(localize(`${KEY}.ground.building`));
	try {
		const folders = {};
		for (const type of ["Actor", "Scene"]) {
			// One a try that failed left behind is used again, so trying again adds none.
			folders[type] = practiceFolder(type) ?? await Folder.create({ name: localize(`${KEY}.ground.name`), type, color: FOLDER_COLOR, flags: practiceFlags("folder") });
		}
		await makeField(folders.Scene);
		const without = [];
		for (const user of game.users) if (!await tryKit(user)) without.push(user.name);
		if (without.length) ui.notifications.warn(format(`${KEY}.ground.kitFailed`, { names: without.join(", ") }));
		await postTutorialCard("open", localize(`${KEY}.ground.setOut`));
	} catch (error) {
		console.error("Stonetop | Couldn't set out the practice ground", error);
		ui.notifications.error(localize(`${KEY}.ground.failed`));
	} finally {
		busy = false;
	}
}

/**
 * A plain map to fight on, with nothing hidden on it, that a player can go to without the GM sending them.
 * @param {Folder} folder
 * @returns {Promise<Scene>}
 */
function makeField(folder) {
	const lanes = Math.max(4, game.users.size);
	const name = localize(`${KEY}.ground.field`);
	// v14 keeps a map's backdrop on its level; v13 at the Scene's root (as book2-art/poster-maps.js does).
	const paper = Scene.schema.fields.levels ? { levels: [{ name, background: { color: FIELD.paper } }] } : { backgroundColor: FIELD.paper };
	return Scene.create({
		name,
		...paper,
		folder: folder.id,
		navigation: true,
		ownership: { default: ownershipLevels().OBSERVER },
		width: FIELD.width,
		height: FIELD.top * 2 + FIELD.lane * lanes,
		padding: 0,
		grid: { size: FIELD.grid },
		tokenVision: false,
		flags: practiceFlags("field")
	});
}

/**
 * The practice character's creation choices: READY_HERO's where it names one, else the first the
 * playbook lists.
 * @param {Item} playbook The Heavy, from the items compendium.
 * @param {string} name
 * @returns {object} Selections as StonetopCharacterSheet#_applyPlaybookSelections takes them. It reads a
 *   move by its name as well as by its id.
 */
export function readySelections(playbook, name) {
	const book = playbook.flags?.stonetop ?? {};
	const instinct = book.instincts?.[0];
	const firsts = (groups, first) => Object.fromEntries((groups ?? []).map((group, at) => [at, first(group) ?? ""]));
	return {
		name,
		backgroundSlug: READY_HERO.background,
		instinctValue: composeInstinct(instinct?.word, instinct?.description),
		appearance: firsts(book.appearance, (options) => options?.[0]),
		originRegion: book.origin?.[0]?.region ?? "",
		stats: { ...READY_HERO.stats },
		possessions: [...READY_HERO.possessions],
		possessionChoices: structuredClone(READY_HERO.possessionChoices),
		moveChoices: firsts(book.moves?.choices, (group) => group.options?.[0])
	};
}

/** @returns {Promise<Item>} The Heavy, found by the compendium's index so nothing else is loaded for it. */
async function readyPlaybook() {
	const pack = await ensurePackIndex(ITEMS_PACK, ["type", "system.slug"]);
	const entry = pack?.index.find((item) => item.type === "playbook" && item.system?.slug === READY_HERO.playbook);
	const playbook = entry && await pack.getDocument(entry._id);
	if (!playbook) throw new Error("The practice character's playbook isn't in the items compendium");
	return playbook;
}

/**
 * Make somebody's practice character. It is made the GM's and finished before it is handed over:
 * a character with no playbook that a player owns is greeted with the creation walkthrough
 * (hooks/Ready.js#_maybeOpenCharacterCreation).
 * @param {User} user
 * @param {string|null} folder
 * @returns {Promise<Actor>}
 */
async function makeHero(user, folder) {
	const playbook = await readyPlaybook();
	const name = format(`${KEY}.hero.name`, { name: user.name });
	const hero = await Actor.implementation.create({
		name,
		type: "character",
		folder,
		ownership: { default: ownershipLevels().NONE },
		prototypeToken: { actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY },
		flags: practiceFlags("hero", user.id)
	});
	try {
		await hero.sheet._applyPlaybookSelections(playbook, readySelections(playbook, name));
		await hero.typedActor?.applyOutfit?.(
			Object.fromEntries(READY_HERO.carried.map((key) => [key, true])),
			READY_HERO.undefined.regular,
			READY_HERO.undefined.small
		);
		// Last, and in one write: this is what says they are whole (isReadyHero).
		await hero.update({
			[`flags.${SYSTEM_ID}.${CREATION_FINISHED_FLAG}`]: true,
			...(user.isGM ? {} : { [`ownership.${user.id}`]: ownershipLevels().OWNER })
		});
	} catch (error) {
		await hero.delete().catch((failed) => console.error("Stonetop | Couldn't clear away a half-made practice character", failed));
		throw error;
	}
	return hero;
}

/**
 * Whether a practice character is finished and handed over, and not one still being made or left
 * half-made by a GM's client that went away.
 * @param {Actor|null|undefined} hero
 * @returns {boolean}
 */
export const isReadyHero = (hero) => Boolean(hero?.flags?.[SYSTEM_ID]?.[CREATION_FINISHED_FLAG]);

/** Whether an actor has a token on the practice field. */
const standsOn = (field, actor) => field.tokens.some((token) => token.actorId === actor.id);

/**
 * Whether somebody has everything the practice ground makes them: a finished practice character, their
 * foe, and a token of each on the field. Any of it may be missing, by a making that failed part-way or
 * by a GM's hand.
 * @param {string} [userId] Whose. This user's unless given.
 * @returns {boolean}
 */
export function hasKit(userId = game.user.id) {
	const field = practiceScene();
	const hero = practiceActor("hero", userId);
	const foe = practiceActor("foe", userId);
	return Boolean(field && foe && isReadyHero(hero) && standsOn(field, hero) && standsOn(field, foe));
}

/**
 * Whether this user's practice character and foe are both in the fight on the field. One a GM started
 * with other people ticked leaves them out, and nothing of the fight answers to their token.
 * @returns {boolean}
 */
export function inPracticeFight() {
	const field = practiceScene();
	const combat = field && fightOnScene(field);
	if (!combat) return false;
	const fighting = [...(combat.combatants ?? [])].filter((each) => each.sceneId === field.id).map((each) => each.actorId);
	return ["hero", "foe"].every((role) => fighting.includes(practiceActor(role)?.id));
}

/** @returns {object} The Sparring Partner's actor data. */
function foeData(user, folder) {
	const name = format(`${KEY}.foe.name`, { name: user.name });
	const img = `systems/${SYSTEM_ID}/assets/icons/bestiary/${SPARRING_PARTNER.icon}.svg`;
	return {
		name,
		type: "monster",
		img,
		folder,
		// The learner looks on; the GM applies what it takes (see the note at the top).
		ownership: { default: ownershipLevels().NONE, ...(user.isGM ? {} : { [user.id]: ownershipLevels().OBSERVER }) },
		system: {
			attributes: {
				hp: { value: SPARRING_PARTNER.hp, max: SPARRING_PARTNER.hp },
				armor: { value: SPARRING_PARTNER.armor },
				damage: { value: SPARRING_PARTNER.damage, rollFormula: SPARRING_PARTNER.damage },
				instinct: { value: localize(`${KEY}.foe.instinct`) }
			},
			concept: localize(`${KEY}.foe.concept`),
			creatureType: SPARRING_PARTNER.icon,
			count: 1
		},
		prototypeToken: { name, actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE, texture: { src: img } },
		items: [{
			name: localize(`${KEY}.foe.move`),
			type: "monsterMove",
			system: { description: `<p>${escHtml(localize(`${KEY}.foe.moveText`))}</p>`, rollFormula: "" }
		}],
		flags: practiceFlags("foe", user.id)
	};
}

/**
 * Make somebody their practice character and their foe, whichever they lack, and stand both on the
 * field. The primary GM's client only, one learner at a time: it is asked for from three places (the
 * ground set out, a player signing in, a player asking), and each looks before it makes.
 * @param {User} user
 */
const makeKit = (user) => inTurn("tutorial-kit", () => makeKitNow(user));

/** makeKit, for somebody who didn't ask: one that fails is logged, and stops nobody else's. @returns {Promise<boolean>} Whether it was made. */
async function tryKit(user) {
	try {
		await makeKit(user);
		return true;
	} catch (error) {
		console.error(`Stonetop | Couldn't make a practice character for ${user.name}`, error);
		return false;
	}
}

async function makeKitNow(user) {
	const field = practiceScene();
	if (!isActingPrimaryGM() || !field) return;
	const folder = practiceFolder("Actor")?.id ?? null;
	let hero = practiceActor("hero", user.id);
	// Half-made, and nobody is at it now, since this is their turn.
	if (hero && !isReadyHero(hero)) {
		await hero.delete();
		hero = null;
	}
	hero ??= await makeHero(user, folder);
	// `stonetopMonsterBuilt`: a finished stat block, not a blank one for the monster worksheet (hooks/StonetopSingleton.js).
	const foe = practiceActor("foe", user.id) ?? await Actor.implementation.create(foeData(user, folder), { stonetopMonsterBuilt: true });
	await standOnField(field, [hero, foe]);
	if (fightOnScene(field)) await joinPracticeFight(field);
}

/**
 * The first lane with both its starting squares free, wherever everybody has moved to since. With
 * every lane taken (people who joined the table after the field was made) it is a row between two
 * lanes or in the margin, and with all of those taken the first lane, but never off the field.
 * @param {Iterable<{x: number, y: number, width?: number, height?: number}>} tokens Those on the field: places in pixels, sizes in squares.
 * @param {number} height The field's, in pixels.
 * @returns {number} The top of the lane.
 */
export function openLane(tokens, height) {
	const { grid, lane, left, right, top } = FIELD;
	const standing = [...tokens];
	const covered = (x, y) => standing.some((token) => token.x < x + grid && token.x + (token.width ?? 1) * grid > x
		&& token.y < y + grid && token.y + (token.height ?? 1) * grid > y);
	const rows = [];
	for (let y = top; y + lane <= height - top; y += lane) rows.push(y);
	for (let y = grid; y + grid * 2 <= height; y += grid) rows.push(y);
	return rows.find((y) => !covered(left, y) && !covered(right, y)) ?? top;
}

/**
 * Stand a learner's character and foe on the field, facing each other in an empty lane. One
 * already standing there is left where it is.
 * @param {Scene} field
 * @param {Actor[]} pair Their character, then their foe.
 */
async function standOnField(field, [hero, foe]) {
	const y = openLane(field.tokens, field.height);
	// A token is made for the level of the map in VIEW (v14), which the GM setting this out is rarely
	// on: left so, it stands on the field undrawn. The field has the one level.
	const level = field.levels?.contents?.[0]?.id;
	const at = async (actor, x) => ({ ...(await actor.getTokenDocument({ x, y })).toObject(), ...(level ? { level } : {}) });
	const tokens = [];
	if (!standsOn(field, hero)) tokens.push(await at(hero, FIELD.left));
	if (!standsOn(field, foe)) tokens.push(await at(foe, FIELD.right));
	if (tokens.length) await field.createEmbeddedDocuments("Token", tokens);
}

/* -------------------------------------------- */
/*  The practice fight                          */
/* -------------------------------------------- */

/**
 * Every practice token on the field as the fight takes them, each on its own side whatever the
 * token's owner or disposition would have said.
 */
function fightPicks(field) {
	return field.tokens
		.map((token) => ({ token, role: practiceOf(token.actor)?.role }))
		.filter(({ role }) => role === "hero" || role === "foe")
		.map(({ token, role }) => ({ id: `token:${token.id}`, name: token.name, side: role === "hero" ? HEROES : FOES }));
}

/** Put whoever on the field isn't in its fight yet into it, starting one when there is none. GMs only. */
function joinPracticeFight(field) {
	return startFight({ scene: field, picks: fightPicks(field) });
}

/**
 * Start the fight the players' lesson is played in. GMs only, and only with the Fight tab on: without
 * it a Combat is never marked as a fight (fight/fight-boot.js), so each press would leave another one
 * no lesson could see. The window offers no such lesson then, but a card asking for one may still stand.
 */
export async function startPracticeFight() {
	const field = practiceScene();
	if (!game.user.isGM || !field) return;
	if (isFightTabEnabled()) await joinPracticeFight(field);
	else ui.notifications.warn(localize(`${KEY}.ground.needsFightTab`));
}

/**
 * A lesson played again: this user's practice character and foe back on their feet, so the next blow
 * has something to land on. The GM's client mends both, a player's foe being the GM's to write. With no
 * GM connected, a player's own client mends their character and says the foe is left as it was. A GM who is
 * connected but gave no answer may be mending both still, so nothing is written over them or said to be done.
 */
export async function mendKit() {
	if (game.user.isGM) return mendKitOf(game.user);
	if (!practiceActor("hero")) return;
	if (game.users.activeGM) {
		if (!await askPrimaryGM("mend", "mend a practice character and foe")) ui.notifications.warn(localize(`${KEY}.ground.mendUnanswered`));
		return;
	}
	await mendKitOf(game.user, ["hero"]);
	ui.notifications.warn(localize(`${KEY}.ground.mendedAlone`));
}

async function mendKitOf(user, roles = ["hero", "foe"]) {
	for (const role of roles) {
		const actor = practiceActor(role, user.id);
		if (!actor) continue;
		// Before the HP: hit points given to somebody still marked dead ask the GM whether they were raised.
		if (role === "hero") await liftDeath(actor);
		const max = Number(actor.system?.attributes?.hp?.max) || 0;
		if (max && actor.system.attributes.hp.value !== max) await actor.update({ "system.attributes.hp.value": max });
		// One that dropped was marked out of the fight (fight/out-of-the-fight.js): back in, both halves of the mark.
		for (const combatant of combatantsFor(actor)) if (combatant.defeated) await combatant.update({ defeated: false });
		const out = defeatedStatusId();
		if (actor.statuses?.has?.(out)) await actor.toggleStatusEffect?.(out, { active: false });
	}
}

/**
 * Undo a practice character's brush with death, however it went: what they came back as, the state it
 * left them in (which hit points alone never lift: deaths-door.js#nextDeathsDoorState), and a roll or
 * a trade still open.
 */
async function liftDeath(hero) {
	const character = hero.typedActor;
	if (readableFlags(hero).postDeathInsert?.slug) await character?.setPostDeathInsert?.(null);
	// Taking an insert off holds its page open, to choose another.
	await character?.setPostDeathTabRequested?.(false);
	const flags = readableFlags(hero);
	const changes = {
		...(flags[DEATHS_DOOR_FLAG] ? { [`flags.${SYSTEM_ID}.${DEATHS_DOOR_FLAG}`]: null } : {}),
		...(deathsDoorRollMarker(hero) ? rollMarkerDeletion() : {}),
		...(flags[HARD_TO_KILL_TRADE_FLAG] ? deletionUpdate(`flags.${SYSTEM_ID}.${HARD_TO_KILL_TRADE_FLAG}`) : {})
	};
	if (Object.keys(changes).length) await hero.update(changes);
}

/* -------------------------------------------- */
/*  Asking the GM                               */
/* -------------------------------------------- */

/** Have the primary GM's client do something here is not the place for. */
const askPrimaryGM = (what, said) => askGMClient(game.users.activeGM, PRACTICE_QUERY, { what, userId: game.user.id }, { what: said });

/** Ask for this user's practice character and foe, which the primary GM's client makes. */
export async function askForKit() {
	if (isActingPrimaryGM()) await makeKit(game.user);
	else if (!game.users.activeGM) needsGm();
	else await askPrimaryGM("kit", "make a practice character");
}

/**
 * The primary GM's answer to somebody asking for their kit, or for it mended, or to another GM
 * setting out the ground.
 * @param {{what?: string, userId?: string}} data
 * @param {object} context
 * @returns {Promise<boolean>} Whether it was done, or for the ground whether it was begun.
 */
export async function onPracticeQuery(data = {}, context = {}) {
	// A GM's id is taken on its word (v13 can't check it): all it could get anybody is practice things.
	const asker = queryAsker(data, context, game.users, { allowGm: true });
	if (!asker || !game.user.isGM) return false;
	if (data.what === "setOut") {
		if (!asker.isGM) return false;
		// Not waited for: a table's worth takes longer than a query may.
		setOutGround();
		return true;
	}
	if (!hasGround()) return false;
	if (data.what === "mend") await mendKitOf(asker);
	else await makeKit(asker);
	return true;
}

/** Say nobody is there to ask. */
function needsGm() {
	ui.notifications.warn(localize(`${KEY}.ground.needsGm`));
}

/**
 * A player asks the GM for something only a GM can do: whispered to the GMs, with the button that does it.
 * @param {"setOut"|"startFight"} action
 */
export async function askGm(action) {
	if (!game.users.activeGM) needsGm();
	else await postTutorialCard(action, format(`${KEY}.asks.${action}`, { name: game.user.name }), { gm: true });
}

/* -------------------------------------------- */
/*  Putting it away                             */
/* -------------------------------------------- */

/**
 * Put the practice ground away: everything it made and every card played on it is deleted. Nothing
 * of the campaign's was changed, so nothing is put back. GMs only.
 */
export async function putAwayGround() {
	if (!game.user.isGM || busy) return;
	busy = true;
	try {
		const remove = async (documentName, collection, test = isPractice) => {
			const ids = (collection?.filter(test) ?? []).map((document) => document.id);
			if (ids.length) await foundry.utils.getDocumentClass(documentName).deleteDocuments(ids);
		};
		const fields = new Set(game.scenes.filter(isPractice).map((scene) => scene.id));
		await remove("ChatMessage", game.messages);
		// A fight left standing on the field goes with it.
		await remove("Combat", game.combats, (combat) => fields.has(combat.scene?.id));
		await remove("Scene", game.scenes);
		await remove("Actor", game.actors);
		await remove("Folder", game.folders);
		ui.notifications.info(localize(`${KEY}.ground.putAway`));
	} catch (error) {
		console.error("Stonetop | Couldn't put the practice ground away", error);
		ui.notifications.error(localize(`${KEY}.ground.failed`));
	} finally {
		busy = false;
	}
}

/**
 * The field deleted while somebody was looking at it: core leaves them a blank canvas, so this client goes
 * to the map in play. `deleteScene` runs before core has begun to clear the canvas, which still names the
 * field then; the two draws run in turn (Canvas#draw).
 * @param {Scene} scene
 */
function leaveField(scene) {
	if (!isPractice(scene) || globalThis.canvas?.scene?.id !== scene.id) return;
	Promise.resolve(game.scenes.active?.view()).catch((error) => console.error("Stonetop | Couldn't go back to the active map", error));
}

/* -------------------------------------------- */
/*  Cards                                       */
/* -------------------------------------------- */

/**
 * Post a card of the Tutorial's own, with the one button it is for.
 * @param {"open"|"setOut"|"startFight"} action
 * @param {string} text
 * @param {{gm?: boolean}} [to] Whispered to the GMs, for something only a GM can do.
 */
function postTutorialCard(action, text, { gm = false } = {}) {
	const button = `<button type="button" data-tutorial-card="${action}">${cardButtonFace(ACTION_ICONS[action], localize(`${KEY}.actions.${action}`))}</button>`;
	const body = `<div class="card-content"><p>${escHtml(text)}</p></div><div class="card-buttons stonetop-roll-actions">${button}</div>`;
	const content = stonetopChatCard(localize(`${KEY}.title`), body, "stonetop-tutorial-card");
	const flags = { [SYSTEM_ID]: { [CARD_FLAG]: action, ...practiceFlags("card")[SYSTEM_ID] } };
	return gm ? whisperGm(content, { flags }) : ChatMessage.create({ content, speaker: { alias: "Stonetop" }, flags });
}

/**
 * Whether a card being posted is of the practice ground: spoken by a practice actor, or spoken by
 * nobody and about one. Such cards are deleted when the ground is put away, so it is never told by
 * the map (core stamps the one in view on everything said, a real character's roll included) or by a
 * name (a learner may give their practice character any).
 * @param {ChatMessage} message
 * @returns {boolean}
 */
export function isPracticeCard(message) {
	const speaker = speakerActor(message);
	if (speaker) return isPractice(speaker);
	// A receipt nobody speaks (a blow's "damage applied") keeps in its flags who it is about, by uuid.
	const about = JSON.stringify(message.flags?.[SYSTEM_ID] ?? {});
	const field = practiceScene();
	return (field && about.includes(field.id)) || game.actors.some((each) => isPractice(each) && about.includes(each.id));
}

/**
 * Whether a damage card is a practice character's blow on practice foes alone. Damage to a foe is
 * the GM's to apply, and a learner may be at the field by themselves, so such a card is applied as
 * it is posted (registerPracticeGround).
 * @param {ChatMessage} message
 * @returns {boolean}
 */
function isPracticeBlow(message) {
	const damage = message?.flags?.[SYSTEM_ID]?.damage;
	if (!damage?.results?.length || damage.selfHarm) return false;
	const roleAt = (uuid) => practiceOf(damageRowActorAt(uuid, resolveSync))?.role;
	return roleAt(damage.attackerUuid) === "hero" && damage.results.every((row) => roleAt(row.uuid) === "foe");
}

/**
 * Called during init, on every client: cards of the practice ground are marked as they're posted,
 * the Tutorial's own cards get their buttons, whoever is on the field as it is put away is sent back
 * to the map in play, and a player who signs in to a ground already set out is given what they lack
 * of their practice character and foe.
 */
export function registerPracticeGround() {
	// The window imports this module, so its card's button opens it by the door the macro uses.
	const doing = { open: () => game.stonetop?.openTutorial?.(), setOut: setOutGround, startFight: startPracticeFight };
	Hooks.on("preCreateChatMessage", (message, _data, _options, userId) => {
		if (userId !== game.user?.id || isPractice(message) || !hasGround()) return;
		if (isPracticeCard(message)) message.updateSource({ flags: practiceFlags("card") });
	});
	Hooks.on("createChatMessage", (message) => {
		if (!isActingPrimaryGM() || !isPracticeBlow(message)) return;
		applyDamageCard(message).catch((error) => console.error("Stonetop | Couldn't apply a practice blow", error));
	});
	Hooks.on("renderChatMessageHTML", (message, html) => {
		const action = message?.flags?.[SYSTEM_ID]?.[CARD_FLAG];
		if (!action) return;
		const button = (html?.[0] ?? html)?.querySelector?.("[data-tutorial-card]");
		if (!button) return;
		// Setting the ground out and starting its fight are a GM's to do; the card is whispered to them.
		if (action !== "open" && !game.user.isGM) return button.remove();
		button.addEventListener("click", () => onePress(button, "press", async () => doing[action]?.(), { control: button }));
	});
	Hooks.on("userConnected", (user, connected) => {
		if (!connected || !isActingPrimaryGM() || !hasGround() || hasKit(user.id)) return;
		tryKit(user);
	});
	Hooks.on("deleteScene", leaveField);
}
