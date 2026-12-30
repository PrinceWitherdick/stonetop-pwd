/**
 * The Tutorial at play: what somebody does with the real buttons is heard here as a signal and ticks
 * the steps of the lesson they have open, and a step's Show me opens what holds its button and rings
 * it. The lessons and the progress through them are lessons.js; the practice ground they are played
 * on is practice-ground.js; the window is TutorialWindow.js.
 *
 * The system fires no hook of its own when a move is rolled, so every signal is read off a core
 * hook (a chat card's flags, a token targeted, a window drawn) or a click on the page.
 */
import { CREATION_FINISHED_FLAG } from "../actors/character/onboarding-progress.js";
import { theGmToolkit, isGmToolkitData } from "../actors/gmtoolkit/gm-toolkit-actor.js";
import { engagementFor } from "../fight/fight-state.js";
import { clearFightWindowOfSidebar, fightWindowBox } from "../fight/fight-window.js";
import { isFight } from "../fight/in-battle.js";
import { clearArea } from "../scene/scene-bars.js";
import { centredView } from "../scene/scene-view.js";
import { SYSTEM_ID } from "../system-id.js";
import { damageRowActorAt } from "../utils/damage.js";
import { elementOf } from "../utils/detached-window.js";
import { deletionUpdate, resolveSync } from "../utils/foundry-compat.js";
import { localize } from "../utils/i18n.js";
import { findOpenApp, openApplications } from "../utils/open-windows.js";
import { speakerActor } from "../utils/speaker-actor.js";
import { getStonetopSteadingActor, isSteadingActor } from "../utils/world.js";
import { LAST_LESSON_FLAG, PROGRESS_FLAG, currentStep, lessonById, stepsFinishedBy, withLessonRestarted, withStepsDone } from "./lessons.js";
import { hasKit, inPracticeFight, isReadyHero } from "./practice-ground.js";
import { isPractice, practiceActor, practiceOf, practiceRole, practiceScene } from "./practice.js";
import { clearRing, ringAround } from "./tutorial-ring.js";

/** Fired on this client when its user's progress through the lessons changes, or what a lesson needs does. */
export const TUTORIAL_HOOK = "stonetop.tutorial";

/** The windows a lesson waits to see open that are not an actor's sheet, by the start of their id. */
const WINDOW_IDS = Object.freeze({ "stonetop-camp": "camp", "stonetop-expedition": "expedition" });

/* -------------------------------------------- */
/*  Progress                                    */
/* -------------------------------------------- */

/** The lesson open in this user's Tutorial window, whose steps are the only ones ticking. @type {string|null} */
let openLesson = null;

/** Their progress as this client last left it: written to their User, but read from here so two signals at once don't undo each other. */
let kept = null;

/** @returns {object} This user's progress through the lessons. */
export function progress() {
	kept ??= foundry.utils.deepClone(game.user?.getFlag(SYSTEM_ID, PROGRESS_FLAG) ?? {});
	return kept;
}

/** @returns {string|null} The lesson open in the Tutorial window, else the one this user last had open, perhaps on another day. */
export function lessonLastOpen() {
	return openLesson ?? game.user.getFlag(SYSTEM_ID, LAST_LESSON_FLAG) ?? null;
}

/** Keep the lesson open with the user's progress, so another day opens the Tutorial there. */
function keepLastOpen(id) {
	if (game.user.getFlag(SYSTEM_ID, LAST_LESSON_FLAG) === id) return;
	Promise.resolve(game.user.update({ [`flags.${SYSTEM_ID}.${LAST_LESSON_FLAG}`]: id }))
		.catch((error) => console.warn("Stonetop | Couldn't keep which lesson of the Tutorial you had open", error));
}

/**
 * Say which lesson is open, so its steps tick, or that the window is shut. Shutting the window
 * leaves the lesson to open at next time as it was.
 * @param {string|null} id
 */
export function setLessonOpen(id) {
	if (openLesson === id) return;
	openLesson = id;
	clearRing();
	if (!id) return;
	keepLastOpen(id);
	// Opened by somebody already standing where its first steps send them.
	hearWhatIsOpen();
}

/** The map in view and the windows already open, which a lesson opened later never saw arrive. */
function hearWhatIsOpen() {
	hearScene();
	for (const app of openApplications()) hearWindow(app);
}

/** The map in view, as a step that sends a learner to the practice field waits to hear. */
function hearScene() {
	hear({ kind: "scene", scene: practiceOf(globalThis.canvas?.scene)?.role ?? null });
}

/**
 * Keep the user's progress, and tell the window.
 * @param {object} next
 * @param {string} [gone] A lesson whose steps were all taken away, to play again.
 */
async function keepProgress(next, gone) {
	if (next === kept) return;
	kept = next;
	Hooks.callAll(TUTORIAL_HOOK);
	try {
		const path = `flags.${SYSTEM_ID}.${PROGRESS_FLAG}`;
		if (gone) await game.user.update(deletionUpdate(`${path}.${gone}`));
		else await game.user.update({ [path]: next });
	} catch (error) {
		console.warn("Stonetop | Couldn't keep how far through the Tutorial you are", error);
	}
}

/**
 * Tick steps of a lesson as done.
 * @param {string} lessonId
 * @param {string[]} stepIds
 */
export function markSteps(lessonId, stepIds) {
	const lesson = lessonById(lessonId);
	if (!lesson) return Promise.resolve();
	const was = progress();
	const before = currentStep(lesson, was);
	// The button a finished step ringed needs no ring.
	if (before && stepIds.includes(before.id)) clearRing();
	return keepProgress(withStepsDone(was, lessonId, stepIds));
}

/**
 * Play a lesson from its first step again.
 * @param {string} lessonId
 */
export async function restartLesson(lessonId) {
	await keepProgress(withLessonRestarted(progress(), lessonId), lessonId);
	// The field may be in view already, or the sheet open, and neither will arrive again to say so.
	if (openLesson === lessonId) hearWhatIsOpen();
}

/* -------------------------------------------- */
/*  What a lesson needs                         */
/* -------------------------------------------- */

/**
 * What this user has of what lessons need (lessons.js#Lesson): the practice ground with their own
 * practice character, their whole kit on the field, and the two of them in a fight there.
 * @returns {{ground: boolean, kit: boolean, fight: boolean, set: boolean}} `set` says the ground is out at all
 *   (a learner who joined after it was may still lack their character, or be having it made).
 */
export function lessonMeans() {
	const field = practiceScene();
	return {
		set: Boolean(field),
		ground: Boolean(field && isReadyHero(practiceActor("hero"))),
		kit: hasKit(),
		fight: inPracticeFight()
	};
}

/* -------------------------------------------- */
/*  Signals                                     */
/* -------------------------------------------- */

/**
 * Something was played: tick whichever steps of the open lesson it finishes.
 * @param {import("./lessons.js").Signal} signal
 */
function hear(signal) {
	const lesson = lessonById(openLesson);
	if (!lesson) return;
	const done = stepsFinishedBy(lesson, progress(), signal);
	if (done.length) markSteps(lesson.id, done);
}

/** What the actor a card names by a Token's or an Actor's uuid is in this user's lessons (practiceRole). */
const roleAt = (uuid) => practiceRole(damageRowActorAt(uuid, resolveSync));

/** The page a sheet is turned to: its own tab controller's, on either kind of window. */
function pageOf(app) {
	return app?._tabs?.[0]?.active ?? app?.tabGroups?.primary ?? null;
}

/**
 * What an open window is to a lesson.
 * @param {object} app An application of either kind.
 * @returns {{window: string, sheet?: string}|null}
 */
function windowOf(app) {
	if (!app) return null;
	const id = String(app.id ?? app.options?.id ?? "");
	for (const [prefix, window] of Object.entries(WINDOW_IDS)) {
		if (id.startsWith(prefix)) return { window };
	}
	const actor = app.actor ?? app.document ?? app.object ?? null;
	if (!actor || actor.documentName !== "Actor" || app.actor?.sheet !== app) return null;
	const sheet = isGmToolkitData(actor) ? "toolkit" : isSteadingActor(actor) ? "steading" : practiceRole(actor);
	return sheet ? { window: sheet, sheet } : null;
}

/** @param {object} app A window just drawn. */
function hearWindow(app) {
	// Before anything is read off it: asking an actor for its sheet makes one.
	if (!openLesson) return;
	// The ring of buttons round a token is a window of its own kind, not a page to read.
	if (app?.id === "stonetop-fight-ring") {
		if (app.rendered !== false) hear({ kind: "ring", who: practiceRole(app.actor) });
		return;
	}
	const shown = windowOf(app);
	if (!shown) return;
	// The window, and not the page it happens to be turned to: a sheet redraws for many reasons, and a
	// page only found open would tick "turn to it" before its words were read. A page is turned by a
	// click on its tab (hearPage) or by Show me (openSheet).
	hear({ kind: "window", window: shown.window });
}

/** The window a click landed in. A sheet's tab rail stands on its frame, so the frame is what is asked. */
function appAround(target) {
	const frame = target.closest(".app[data-appid], .application[id]");
	if (!frame) return null;
	if (frame.dataset.appid) return globalThis.ui?.windows?.[frame.dataset.appid] ?? null;
	return globalThis.foundry?.applications?.instances?.get?.(frame.id) ?? null;
}

/**
 * A click or a change on the page: any step that waits on what it landed on, and a sheet's page turned.
 * @param {Event} event
 */
function hearPage(event) {
	if (!openLesson || !(event.target instanceof Element)) return;
	const target = event.target;
	hear({ kind: event.type, matches: (selector) => Boolean(target.closest(selector)) });
	if (event.type !== "click") return;
	const tab = target.closest("[data-tab]");
	const shown = tab ? windowOf(appAround(tab)) : null;
	if (shown?.sheet) hear({ kind: "tab", sheet: shown.sheet, tab: tab.dataset.tab });
}

/**
 * A card posted: a move rolled, an attack made, or damage rolled.
 * @param {ChatMessage} message
 */
function hearCard(message) {
	const flags = message?.flags?.[SYSTEM_ID];
	if (!openLesson || !flags) return;
	const speaker = practiceRole(speakerActor(message));
	if (flags.attack) {
		hear({ kind: "attack", move: flags.attack.moveKey, who: roleAt(flags.attack.attackerUuid) ?? speaker });
	}
	if (flags.damage) {
		const who = roleAt(flags.damage.attackerUuid) ?? speaker;
		hear({ kind: "damageRolled", who });
		// An easy shot deals its damage with no roll card, so the damage card is all that says Let Fly was made.
		if (flags.damage.moveKey) hear({ kind: "attack", move: flags.damage.moveKey, who });
	}
	if (flags.rolled) hear({ kind: "roll", who: speaker, move: flags.move ?? null, bare: !flags.move });
}

/**
 * A card changed: its damage rolled from the roll card, or applied from the damage card.
 * @param {ChatMessage} message
 * @param {object} changes
 */
function hearCardChange(message, changes) {
	const changed = changes?.flags?.[SYSTEM_ID];
	if (!openLesson || !changed) return;
	const flags = message.flags?.[SYSTEM_ID] ?? {};
	if (changed.attack?.resolved) hear({ kind: "damageRolled", who: roleAt(flags.attack?.attackerUuid) });
	if (changed.damage?.applied) {
		for (const row of Array.isArray(flags.damage?.applied) ? flags.damage.applied : []) {
			hear({ kind: "applied", who: roleAt(row?.uuid) });
		}
	}
}

/** A token moved on the practice field: whether whoever it is now stands against somebody. */
function hearMove(token, changes) {
	if (!openLesson || !isPractice(token?.parent) || !("x" in changes || "y" in changes)) return;
	const fighting = (doc) => (engagementFor(doc)?.entry?.melee?.length ?? 0) > 0;
	if (fighting(token)) hear({ kind: "engaged", who: practiceRole(token.actor) });
	// Moved against this user's own: they are engaged too, though it was not their token that stepped up.
	const mine = token.parent.tokens.find((other) => other.id !== token.id && practiceRole(other.actor) === "hero");
	if (mine && fighting(mine)) hear({ kind: "engaged", who: "hero" });
}

/** A fight begun or ended on the practice field: what the lessons can be played with has changed too. */
function hearFight(combat, state) {
	if (!isFight(combat) || !isPractice(combat.scene)) return;
	hear({ kind: "fight", state });
	Hooks.callAll(TUTORIAL_HOOK);
}

/** Hear what is played. Called once the game is ready, on every client. */
export function listenForPlay() {
	Hooks.on("createChatMessage", hearCard);
	Hooks.on("updateChatMessage", hearCardChange);
	Hooks.on("targetToken", (user, token, targeted) => {
		if (targeted && user?.id === game.user.id) hear({ kind: "target", who: practiceRole(token?.actor) });
	});
	Hooks.on("canvasReady", hearScene);
	Hooks.on("updateToken", hearMove);
	Hooks.on("createCombat", (combat) => hearFight(combat, "begun"));
	Hooks.on("deleteCombat", (combat) => hearFight(combat, "ended"));
	// A window says it was drawn under each class up to its family's base and no further: an actor's
	// sheet never says "renderApplication" (core's `defaultOptions.baseApplication`), nor the ring of
	// buttons round a token "renderApplicationV2" (`BASE_APPLICATION`, on BasePlaceableHUD). One
	// listener per family the lessons look at hears each of its windows once.
	for (const family of ["Application", "ActorSheet", "ApplicationV2", "BasePlaceableHUD"]) Hooks.on(`render${family}`, hearWindow);
	// The ground set out or put away, and somebody's practice character made or gone.
	for (const hook of ["createScene", "deleteScene", "createActor", "deleteActor"]) {
		Hooks.on(hook, (document) => isPractice(document) && Hooks.callAll(TUTORIAL_HOOK));
	}
	// Somebody stood on the field or taken off it, or put into its fight or out of it.
	for (const hook of ["createToken", "deleteToken"]) Hooks.on(hook, (token) => isPractice(token.parent) && Hooks.callAll(TUTORIAL_HOOK));
	for (const hook of ["createCombatant", "deleteCombatant"]) Hooks.on(hook, (each) => isPractice(each.parent?.scene) && Hooks.callAll(TUTORIAL_HOOK));
	// Theirs is made before it is finished, and only then can a lesson be played with it.
	Hooks.on("updateActor", (actor, changes) => {
		if (changes?.flags?.[SYSTEM_ID]?.[CREATION_FINISHED_FLAG] && isPractice(actor)) Hooks.callAll(TUTORIAL_HOOK);
	});
	Hooks.on("userConnected", () => Hooks.callAll(TUTORIAL_HOOK));
	for (const kind of ["click", "change"]) globalThis.document?.addEventListener?.(kind, hearPage, { capture: true });
}

/* -------------------------------------------- */
/*  Show me                                     */
/* -------------------------------------------- */

/** How long Show me waits for a window it opened to be drawn, in milliseconds. */
const DRAW_WAIT = 2000;

/** How often a wait looks again, in milliseconds. */
const LOOK_EVERY = 50;

/** Resolves once `test` answers, or the wait runs out. Counted in looks, so no clock is read (tests/utils/server-clock-stamps.test.js). */
async function until(test, wait = DRAW_WAIT) {
	for (let waited = 0; waited < wait && !test(); waited += LOOK_EVERY) await new Promise((resolve) => setTimeout(resolve, LOOK_EVERY));
	return test();
}

/** The Tutorial's own window, by its id: this module is what the window imports, so it cannot import the window. */
export const TUTORIAL_WINDOW_ID = "stonetop-tutorial";

/** How far a window Show me moved stands from the Tutorial, in pixels. */
const CLEAR_GAP = 12;

/** How far from the screen's left edge the Tutorial is moved when there is no room beside it where it stands, in pixels. */
const EDGE = 10;

/** The Tutorial's own window, while it is open and not folded to its title bar. */
function tutorialApp() {
	const app = findOpenApp((each) => each.id === TUTORIAL_WINDOW_ID && each.rendered);
	return app && !app._minimized ? app : null;
}

/** The Tutorial window's box on the screen, or null while it is shut or folded away. */
function tutorialBox() {
	const box = elementOf(tutorialApp())?.getBoundingClientRect?.();
	return box?.width ? box : null;
}

/** Where the screen's free width ends on the right: short of the sidebar. */
function freeRight() {
	const { left, width } = clearArea();
	return left + width;
}

/**
 * Where a box `width` wide stands clear of the Tutorial: to its right short of the sidebar if there
 * is room, else to its left, else to its right over the sidebar (where a sheet often stands
 * anyway), else null where the screen has room for none of them.
 * @param {{left: number, right: number}} tutorial
 * @param {number} width
 * @param {number} free Where the free width ends: the sidebar's edge.
 * @param {number} screen Where the screen ends.
 * @returns {number|null} The box's left edge.
 */
export function clearLeft(tutorial, width, free, screen) {
	const right = Math.round(tutorial.right) + CLEAR_GAP;
	if (right + width <= free) return right;
	const left = Math.round(tutorial.left) - CLEAR_GAP - width;
	if (left >= 0) return left;
	return right + width <= screen ? right : null;
}

/**
 * Move a window Show me opened out from under the Tutorial, so the steps and the button they name
 * are both in sight.
 */
function standClear(app) {
	const mine = tutorialBox();
	const theirs = elementOf(app)?.getBoundingClientRect?.();
	if (!mine || !theirs?.width) return;
	const apart = theirs.left >= mine.right || mine.left >= theirs.right || theirs.top >= mine.bottom || mine.top >= theirs.bottom;
	if (apart) return;
	const width = Math.round(theirs.width);
	let left = clearLeft(mine, width, freeRight(), window.innerWidth);
	if (left === null) {
		// No room beside the Tutorial where it stands: it steps to the screen's edge and is asked again.
		tutorialApp()?.setPosition?.({ left: EDGE });
		left = clearLeft({ left: EDGE, right: EDGE + mine.width }, width, freeRight(), window.innerWidth);
	}
	app.setPosition?.({ left: left ?? Math.max(0, window.innerWidth - width) });
	// A sheet too wide to stand beside the Tutorial on this screen (the steading's) went to the far
	// edge: the steps stay on top of it, since they say what to look for on the sheet.
	if (left === null) tutorialApp()?.bringToTop?.();
}

/**
 * The widest strip of `room`, top to bottom, with no window standing in it: the whole of it where the
 * windows leave none. `free` is how much of its width is clear, which is none of it then.
 * @param {{left: number, top: number, width: number, height: number}} room
 * @param {{left: number, right: number}[]} windows
 * @returns {{left: number, top: number, width: number, height: number, free: number}}
 */
export function widestStrip(room, windows) {
	const end = room.left + room.width;
	let best = { left: room.left, width: 0 };
	let left = room.left;
	for (const box of [...windows].sort((a, b) => a.left - b.left)) {
		const width = Math.min(box.left, end) - left;
		if (width > best.width) best = { left, width };
		left = Math.max(left, box.right);
	}
	if (end - left > best.width) best = { left, width: end - left };
	return best.width ? { ...room, ...best, free: best.width } : { ...room, free: 0 };
}

/** The narrowest strip a token is shown in while the Tutorial can still step aside for a wider one, in pixels. */
const TOKEN_ROOM = 200;

/**
 * Bring a point of the map into the part of the screen no window of the lesson covers, and ping it:
 * the Tutorial, and the Fight window, which stands open through most of the steps that show a token.
 * @param {{x: number, y: number}} point In the map's own coordinates.
 */
async function showOnMap(point) {
	const free = () => widestStrip(clearArea(), [tutorialBox(), fightWindowBox()].filter(Boolean));
	let room = free();
	// `free`, not `width`: with no strip clear the room is the whole map, which is wide and all covered.
	if (room.free < TOKEN_ROOM && tutorialApp()) {
		tutorialApp().setPosition?.({ left: EDGE });
		room = free();
	}
	const box = { left: point.x, right: point.x, top: point.y, bottom: point.y };
	const view = centredView(box, { scale: canvas.stage?.scale?.x, screen: canvas.stage?.position, room }) ?? point;
	await canvas.animatePan({ x: view.x, y: view.y, duration: 400 });
	canvas.ping(point);
}

/**
 * Open an actor's sheet at a page and bring it forward.
 * @returns {Promise<Element|null>} Its root, or null where it could not be drawn.
 */
async function openSheet(actor, tab) {
	const sheet = actor?.sheet;
	if (!sheet) return null;
	// Only a sheet that is shut is drawn: drawing an open one again replaces its page a moment
	// later, and the button just ringed with it.
	if (!sheet.rendered) sheet.render(true);
	if (!await until(() => sheet.rendered && elementOf(sheet))) return null;
	if (sheet.minimized ?? sheet._minimized) await sheet.maximize?.();
	sheet.bringToTop?.();
	standClear(sheet);
	if (tab && pageOf(sheet) !== tab) sheet._tabs?.[0]?.activate?.(tab);
	// A page this reader's copy of the sheet does not have (Preferences, on a sheet that is not their own).
	if (tab && pageOf(sheet) !== tab) return null;
	// Said here, whether or not anything had to be drawn or turned: a sheet already open says nothing
	// of its own, and Show me on it has still shown it.
	const shown = windowOf(sheet);
	if (shown) hear({ kind: "window", window: shown.window });
	if (shown && tab) hear({ kind: "tab", sheet: shown.sheet, tab });
	return elementOf(sheet);
}

/**
 * Bring a sidebar tab forward, opening the sidebar if it is folded away, with the Fight window off it:
 * the window can stand over the very button the step rings (tests/tutorial/show-step.test.js).
 */
async function showSidebarTab(tab) {
	const sidebar = globalThis.ui?.sidebar;
	if (!sidebar) return;
	if (sidebar.expanded === false) sidebar.expand?.();
	sidebar.changeTab?.(tab, "primary");
	// It slides open, and its edge is not where it will be until it has. A slide cut short still ends.
	const sliding = document.getElementById("sidebar-content")?.getAnimations?.() ?? [];
	await Promise.allSettled(sliding.map((slide) => slide.finished));
	// Moved over the Tutorial, it goes under it: the steps stay in sight.
	if (clearFightWindowOfSidebar()) tutorialApp()?.bringToTop?.();
}

/** What a step's `open` names, as the actor whose sheet it is. */
function actorToOpen(open) {
	if (open === "hero" || open === "foe") return practiceActor(open);
	if (open === "toolkit") return theGmToolkit();
	if (open === "steading") return getStonetopSteadingActor();
	return null;
}

/**
 * Open what holds a step's button and ring it; for a token, go to the practice field and show
 * where it stands.
 * @param {import("./lessons.js").Step} step
 */
export async function showStep(step) {
	const show = step?.show;
	if (!show) return;
	clearRing();
	if (show.sidebar) await showSidebarTab(show.sidebar);

	let root = document;
	let field = null;
	if (show.open === "field") {
		field = practiceScene();
		if (!field) return notShown();
		if (canvas.scene?.id !== field.id) await field.view();
		// Already there, no map came into view to say so.
		else hearScene();
	} else if (show.open === "expedition") {
		await game.stonetop?.planExpedition?.();
		const planner = () => findOpenApp((each) => windowOf(each)?.window === "expedition" && each.rendered);
		if (!await until(planner)) return notShown();
		standClear(planner());
		// Said here: one already open draws nothing to say so.
		hear({ kind: "window", window: "expedition" });
	} else if (show.open) {
		root = await openSheet(actorToOpen(show.open), show.tab);
		if (!root) return notShown();
	}

	if (show.token && field) {
		const actor = practiceActor(show.token);
		const centre = actor ? field.tokens.find((token) => token.actorId === actor.id)?.object?.center : null;
		if (centre) await showOnMap(centre);
	}
	if (show.selector) {
		// A sheet's tab rail stands on its frame and the ring of buttons on the map: the page first, then anywhere.
		let found = [...root.querySelectorAll(show.selector)];
		if (!found.length && root !== document) found = [...document.querySelectorAll(show.selector)];
		const target = (show.last ? found.reverse() : found).find((element) => element.getClientRects().length);
		if (!target) return notShown();
		ringAround(target);
	}
}

/** Say the button isn't on screen yet. */
function notShown() {
	globalThis.ui?.notifications?.warn?.(localize("stonetop.tutorial.notShown"));
}
