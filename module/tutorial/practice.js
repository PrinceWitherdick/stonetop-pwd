/**
 * What marks a document as the Tutorial's practice ground's (module/tutorial/practice-ground.js), and the
 * lister every list of the campaign's people starts from so a practice character is never among them.
 *
 * Imports the package id and nothing else: utils/playbook-actors.js asks `isPractice`, and nearly
 * everything imports that, so anything imported here would be a cycle waiting to happen.
 * Guarded by tests/tutorial/practice-exclusion.test.js.
 */
import { SYSTEM_ID } from "../system-id.js";

/** The flag on every document the practice ground makes: `{role, of?}`. */
const PRACTICE_FLAG = "practice";

/**
 * @param {{flags?: object}|null|undefined} document A document, or its data.
 * @returns {{role?: string, of?: string}|null} What the practice ground made it as, or null for anything of the campaign's.
 */
export function practiceOf(document) {
	return document?.flags?.[SYSTEM_ID]?.[PRACTICE_FLAG] ?? null;
}

/**
 * Whether a document is the practice ground's, so nothing done to it or with it belongs in the
 * campaign's lists or records.
 * @param {{flags?: object}|null|undefined} document
 * @returns {boolean}
 */
export const isPractice = (document) => practiceOf(document) !== null;

/**
 * The campaign's own actors, less the practice ground's: where every list that offers or counts the
 * world's people starts from, so none of them has to remember to ask.
 * @param {string|Set<string>|null} [types] The one type wanted, or a set of them; every type when left out.
 * @param {Iterable<Actor>} [actors] The world's actors unless given.
 * @returns {Actor[]} A fresh array.
 */
export function campaignActors(types = null, actors = globalThis.game?.actors) {
	return actorsBeside(null, types, actors);
}

/**
 * The actors on one actor's own ground: the campaign's for one of the campaign's (or for nobody), the
 * practice ground's for a practice character. For a list one character's move picks somebody from.
 * @param {Actor|null} actor Whose ground.
 * @param {string|Set<string>|null} [types] As campaignActors takes them.
 * @param {Iterable<Actor>} [actors] The world's actors unless given.
 * @returns {Actor[]} A fresh array.
 */
export function actorsBeside(actor, types = null, actors = globalThis.game?.actors) {
	const wanted = typeof types === "string" ? new Set([types]) : types;
	return [...(actors?.contents ?? actors ?? [])].filter(other => other && (!wanted || wanted.has(other.type)) && sameGround(other, actor));
}

/**
 * @param {"field"|"folder"|"card"|"hero"|"foe"|"follower"} role What it is there for.
 * @param {string} [of] The user a practice hero or foe, or a practice hero's follower, is for.
 * @returns {object} The flags to make a practice document with.
 */
export const practiceFlags = (role, of) => ({ [SYSTEM_ID]: { [PRACTICE_FLAG]: of ? { role, of } : { role } } });

/**
 * An actor's creation data, made the practice ground's where the character it is made for is: a follower,
 * a named member of a crew. Unmarked, it would be a person of the campaign's, left behind when the ground
 * is put away. Anybody else's comes back as it was.
 * @param {object} data
 * @param {Actor|null|undefined} leader The character it is made for.
 * @returns {object}
 */
export function onLeadersGround(data, leader) {
	const made = practiceOf(leader);
	if (!made) return data;
	const mark = practiceFlags("follower", made.of)[SYSTEM_ID];
	return { ...data, flags: { ...data.flags, [SYSTEM_ID]: { ...data.flags?.[SYSTEM_ID], ...mark } } };
}

/**
 * Whether two actors may meet in a rule that pairs people up (an ally to aid, somebody to hand a
 * follower to, a buyer for a trade): the campaign's with the campaign's, the practice ground's with
 * the practice ground's.
 */
export const sameGround = (a, b) => isPractice(a) === isPractice(b);

/* -------------------------------------------- */
/*  Finding it                                  */
/* -------------------------------------------- */

/** @returns {Scene|null} The practice field, once the ground is set out. */
export const practiceScene = () => globalThis.game?.scenes?.find?.(scene => practiceOf(scene)?.role === "field") ?? null;

/** @returns {Folder|null} The practice ground's folder in one sidebar. */
export const practiceFolder = (type) => globalThis.game?.folders?.find?.(folder => folder.type === type && isPractice(folder)) ?? null;

/** @returns {boolean} Whether the practice ground is set out in this world. */
export const hasGround = () => Boolean(practiceScene());

/**
 * @returns {boolean} Whether anything of the practice ground is in this world. More than `hasGround`: a
 *   setting out or a putting away that failed part-way leaves folders or actors with no field, and the
 *   GM still needs the button that clears them.
 */
export const hasPracticeLeft = () => [game.scenes, game.actors, game.folders].some(kept => kept?.some?.(isPractice));

/**
 * @param {"hero"|"foe"} role
 * @param {string} [userId] Whose. This user's unless given.
 * @returns {Actor|null}
 */
export function practiceActor(role, userId = globalThis.game?.user?.id) {
	return globalThis.game?.actors?.find?.(actor => {
		const made = practiceOf(actor);
		return made?.role === role && made.of === userId;
	}) ?? null;
}

/**
 * What a practice actor is in the lessons of whoever is at this screen.
 * @param {Actor|null|undefined} actor
 * @returns {"hero"|"foe"|"follower"|null} Null for anybody else's, and for anything of the campaign's.
 */
export function practiceRole(actor) {
	const made = practiceOf(actor);
	return made?.of && made.of === globalThis.game?.user?.id ? made.role : null;
}
