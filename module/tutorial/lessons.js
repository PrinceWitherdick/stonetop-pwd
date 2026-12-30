/**
 * The Tutorial's lessons, and how far through them somebody is. A lesson is a run of steps, each
 * naming what to press and what shows it was done: the learner does the real thing with the real
 * buttons, and the step ticks itself.
 *
 * Nothing here touches Foundry. What is played reaches a lesson as a signal (tutorial-play.js), and
 * the practice ground the lessons are played on is made by practice-ground.js. Each lesson's and
 * step's words are in languages/en.json under `stonetop.tutorial.lessons.<lesson>`
 * (tests/tutorial/lessons.test.js holds the two together).
 */

/* -------------------------------------------- */
/*  Signals                                     */
/* -------------------------------------------- */

/**
 * @typedef {object} Signal Something played.
 * @property {string} kind  "window", "tab", "click", "roll", "attack" and so on.
 * @property {(selector: string) => boolean} [matches] A click's or a change's: whether it landed on something a selector names.
 */

/**
 * Whether a signal is what a step waits for: its kind, and every other thing the step asks of it.
 * @param {{done?: object|null}} step
 * @param {Signal} signal
 * @returns {boolean}
 */
export function stepDoneBy(step, signal) {
	const wanted = step?.done;
	if (!wanted || !signal || wanted.on !== signal.kind) return false;
	return Object.entries(wanted).every(([key, value]) => {
		if (key === "on") return true;
		if (key === "selector") return Boolean(signal.matches?.(value));
		return signal[key] === value;
	});
}

/* -------------------------------------------- */
/*  Progress                                    */
/* -------------------------------------------- */

/** The User flag keeping how far through the lessons somebody is: `{lessonId: stepId[]}`. */
export const PROGRESS_FLAG = "tutorial";

/** The User flag keeping the lesson somebody last had open, which the Tutorial opens at again. */
export const LAST_LESSON_FLAG = "tutorialLesson";

/**
 * @param {object|null|undefined} progress The User flag.
 * @param {string} lessonId
 * @returns {string[]} The steps of a lesson already done.
 */
export function stepsDone(progress, lessonId) {
	const done = progress?.[lessonId];
	return Array.isArray(done) ? done : [];
}

/**
 * @param {Lesson} lesson
 * @param {object|null|undefined} progress
 * @returns {Step|null} The first step still to do, or null once the lesson is finished.
 */
export function currentStep(lesson, progress) {
	const done = stepsDone(progress, lesson.id);
	return lesson.steps.find((step) => !done.includes(step.id)) ?? null;
}

/**
 * @param {Lesson} lesson
 * @param {object|null|undefined} progress
 * @returns {boolean}
 */
export const isLessonDone = (lesson, progress) => currentStep(lesson, progress) === null;

/**
 * The steps of a lesson a signal finishes. Not only the one being read: a learner who does a later
 * thing early has still done it, unless the step says what it comes `after`.
 * @param {Lesson} lesson
 * @param {object|null|undefined} progress
 * @param {Signal} signal
 * @returns {string[]} Their ids, in the lesson's order.
 */
export function stepsFinishedBy(lesson, progress, signal) {
	const done = stepsDone(progress, lesson.id);
	const ready = (step) => !done.includes(step.id) && (!step.after || done.includes(step.after));
	return lesson.steps.filter((step) => ready(step) && stepDoneBy(step, signal)).map((step) => step.id);
}

/**
 * @param {object|null|undefined} progress
 * @param {string} lessonId
 * @param {string[]} stepIds
 * @returns {object} The progress with those steps done; the same object if they all were already.
 */
export function withStepsDone(progress, lessonId, stepIds) {
	const done = stepsDone(progress, lessonId);
	const added = stepIds.filter((id) => !done.includes(id));
	if (!added.length) return progress ?? {};
	return { ...progress, [lessonId]: [...done, ...added] };
}

/**
 * @param {object|null|undefined} progress
 * @param {string} lessonId
 * @returns {object} The progress with a lesson to play from its first step again.
 */
export function withLessonRestarted(progress, lessonId) {
	const { [lessonId]: _gone, ...rest } = progress ?? {};
	return rest;
}

/* -------------------------------------------- */
/*  The lessons                                 */
/* -------------------------------------------- */

/**
 * @typedef {object} Show Where a step's Show me looks.
 * @property {"hero"|"foe"|"toolkit"|"steading"|"expedition"|"field"} [open] What to open first: a practice sheet, the
 *   GM Toolkit, the steading, the expedition window in Plan mode, or the practice map.
 * @property {string} [tab]      The sheet's page to turn to.
 * @property {string} [sidebar]  The sidebar tab to bring forward.
 * @property {string} [selector] What to ring: inside the sheet opened, or anywhere on the screen.
 * @property {boolean} [last]    Ring the last thing the selector finds, as the newest chat card is.
 * @property {"hero"|"foe"} [token] The token to show on the practice map.
 */

/**
 * @typedef {object} Step
 * @property {string} id
 * @property {Show|null} [show]
 * @property {object|null} [done] The signal that ticks it, or nothing for a step that is only read.
 * @property {string} [after] The step that has to be done before that signal counts: for one an earlier
 *   step's own words may have the learner give.
 */

/**
 * @typedef {object} Lesson
 * @property {string} id
 * @property {"player"|"gm"} seat Who it is for. A GM may play the players' too.
 * @property {string} icon
 * @property {string[]} needs What it can't be played without, in the order it is put right: "ground" (the
 *   practice ground, and this user's practice character), "kit" (their Sparring Partner too, and both of
 *   them standing on the map) and "fight" (those two in a fight there, which only a GM can start).
 * @property {boolean} [fightTab] Played on the Fight tab and the ring of buttons round a token, so there is no
 *   such lesson in a world with that tab switched off (the `fightTab` setting): core's tracker has neither.
 * @property {Step[]} steps
 */

const STAT = "li.stat.rollable[data-stat]";
const DEBILITY = "input[name^='system.attributes.debilities.options']";
const RING = "#stonetop-fight-ring";
const RING_MOVES = `${RING} .col.left .stonetop-fight-ring-button`;
const RING_DAMAGE = `${RING} .col.right .stonetop-fight-ring-button`;
const ROLL_DAMAGE = ".stonetop-attack-confirm";
const APPLY_DAMAGE = "button.stonetop-apply-damage";
const APPLIED_CARD = ".stonetop-attack-applied-card";
const FIGHT = ".stonetop-fight-tracker";
const START_FIGHT = "[data-action='startFight']";
const LINE_UP = "[data-action='lineUpFight']";
const SEND_AT = "[data-action='sendAt']";
const END_FIGHT = "[data-action='endFight']";
const CARRIED = ".stonetop-inventory-item-check";
const ADD_GEAR = ".stonetop-inv-add-btn";
/** The row by its name: every expedition move's row wears the class, and Show me rings the first it finds. */
const MAKE_CAMP = ".stonetop-expedition-move-open[data-move-name='Make Camp']";
const BANNER = "#stonetop-time-banner";
const PLANNER = "#stonetop-expedition";
const PLAN_CHART = `${PLANNER} .stonetop-guide-toc-btn[data-step-index='1']`;
const PLAN_REVIEW = `${PLANNER} .stonetop-guide-toc-item:last-child .stonetop-guide-toc-btn`;

/** A step that turns a sheet to one of its pages. */
const page = (id, open, tab) => ({ id, show: { open, tab }, done: { on: "tab", sheet: open, tab } });

/** @type {readonly Lesson[]} */
export const LESSONS = Object.freeze([
	{
		id: "sheet",
		seat: "player",
		icon: "fa-scroll",
		needs: ["ground"],
		steps: [
			{ id: "open", show: { open: "hero" }, done: { on: "window", window: "hero" } },
			{ id: "stat", show: { open: "hero", tab: "moves", selector: STAT }, done: { on: "roll", who: "hero", bare: true } },
			{ id: "move", show: { open: "hero", tab: "moves", selector: "[data-section='basicMoves']" }, done: { on: "roll", who: "hero", bare: false } },
			{ id: "card", show: { sidebar: "chat", selector: "#chat .chat-message", last: true }, done: null },
			{ id: "debility", show: { open: "hero", tab: "moves", selector: DEBILITY }, done: { on: "change", selector: DEBILITY } },
			{ id: "vitals", show: { open: "hero", tab: "moves", selector: ".cell--attr-hp" }, done: null },
			page("details", "hero", "details"),
			page("notes", "hero", "notes"),
			page("preferences", "hero", "preferences")
		]
	},
	{
		id: "fight",
		seat: "player",
		icon: "fa-hand-fist",
		fightTab: true,
		needs: ["ground", "kit", "fight"],
		steps: [
			{ id: "field", show: { open: "field", token: "hero" }, done: { on: "scene", scene: "field" } },
			{ id: "tab", show: { sidebar: "combat", selector: FIGHT }, done: null },
			{ id: "engage", show: { open: "field", token: "foe" }, done: { on: "engaged", who: "hero" } },
			{ id: "ring", show: { open: "field", token: "hero" }, done: { on: "ring", who: "hero" } },
			{ id: "clash", show: { open: "field", token: "hero", selector: RING_MOVES }, done: { on: "attack", move: "clash", who: "hero" } },
			{ id: "damage", show: { sidebar: "chat", selector: ROLL_DAMAGE, last: true }, done: { on: "damageRolled", who: "hero" } },
			// Read, not done: a foe's damage is the GM's to apply, and on the field it is applied as it is rolled.
			{ id: "apply", show: { sidebar: "chat", selector: APPLIED_CARD, last: true }, done: null },
			{ id: "target", show: { open: "field", token: "foe" }, done: { on: "target", who: "foe" } },
			{ id: "letFly", show: { open: "field", token: "hero", selector: RING_MOVES }, done: { on: "attack", move: "let-fly", who: "hero" } },
			{ id: "defend", show: { open: "field", token: "hero", selector: RING_MOVES }, done: { on: "roll", move: "Defend", who: "hero" } },
			{ id: "door", show: null, done: null }
		]
	},
	{
		id: "gear",
		seat: "player",
		icon: "fa-campground",
		needs: ["ground"],
		steps: [
			page("inventory", "hero", "inventory"),
			// The rope is the one ringed: the list's first row is Supplies, which asks where the food came from.
			{ id: "carry", show: { open: "hero", tab: "inventory", selector: `${CARRIED}[data-slug='rope']` }, done: { on: "click", selector: CARRIED } },
			{ id: "load", show: { open: "hero", tab: "inventory", selector: ".stonetop-outfit-loads" }, done: null },
			{ id: "add", show: { open: "hero", tab: "inventory", selector: ADD_GEAR }, done: { on: "click", selector: ADD_GEAR } },
			{ id: "camp", show: { open: "hero", tab: "moves", selector: MAKE_CAMP }, done: { on: "window", window: "camp" } },
			{ id: "recover", show: null, done: null }
		]
	},
	{
		id: "runFight",
		seat: "gm",
		icon: "fa-skull",
		fightTab: true,
		needs: ["ground", "kit"],
		steps: [
			{ id: "field", show: { open: "field", token: "foe" }, done: { on: "scene", scene: "field" } },
			{ id: "start", show: { sidebar: "combat", selector: START_FIGHT }, done: { on: "fight", state: "begun" } },
			{ id: "lineUp", show: { sidebar: "combat", selector: LINE_UP }, done: { on: "click", selector: LINE_UP } },
			{ id: "send", show: { sidebar: "combat", selector: SEND_AT }, done: { on: "engaged" } },
			{ id: "foeRing", show: { open: "field", token: "foe" }, done: { on: "ring", who: "foe" } },
			{ id: "foeDamage", show: { open: "field", selector: RING_DAMAGE }, done: { on: "damageRolled", who: "foe" } },
			{ id: "apply", show: { sidebar: "chat", selector: APPLY_DAMAGE, last: true }, done: { on: "applied", who: "hero" } },
			{ id: "menu", show: { sidebar: "combat", selector: "li.stonetop-fight-row" }, done: null },
			// `start` has a GM end a fight already on, which is not this step.
			{ id: "end", after: "start", show: { sidebar: "combat", selector: END_FIGHT }, done: { on: "fight", state: "ended" } }
		]
	},
	{
		id: "toolkit",
		seat: "gm",
		icon: "fa-toolbox",
		needs: [],
		steps: [
			{ id: "open", show: { open: "toolkit" }, done: { on: "window", window: "toolkit" } },
			page("homefront", "toolkit", "homefront"),
			page("moves", "toolkit", "moves"),
			{ id: "post", show: { open: "toolkit", tab: "moves", selector: ".stonetop-gm-move-name" }, done: null },
			page("threats", "toolkit", "threats"),
			page("prep", "toolkit", "prep"),
			{ id: "prepViews", show: { open: "toolkit", tab: "prep", selector: ".stonetop-gm-prep-switcher" }, done: null },
			page("wonder", "toolkit", "wonder"),
			page("loop", "toolkit", "loop"),
			page("preferences", "toolkit", "preferences")
		]
	},
	// The steading and the trip log are the campaign's own, with no practice copy and no one-press
	// undo. These two lessons therefore only open and turn pages: no step asks for a roll or a write.
	{
		id: "steading",
		seat: "gm",
		icon: "fa-house-chimney",
		needs: [],
		steps: [
			{ id: "real", show: null, done: null },
			{ id: "open", show: { open: "steading" }, done: { on: "window", window: "steading" } },
			page("overview", "steading", "overview"),
			page("moves", "steading", "moves"),
			page("people", "steading", "neighbors"),
			page("improvements", "steading", "improvements"),
			page("notes", "steading", "notes"),
			{ id: "banner", show: { selector: BANNER }, done: null },
			{ id: "season", show: { selector: `${BANNER} [data-part='season']` }, done: null }
		]
	},
	{
		id: "expedition",
		seat: "gm",
		icon: "fa-person-hiking",
		needs: [],
		steps: [
			{ id: "open", show: { open: "expedition" }, done: { on: "window", window: "expedition" } },
			{ id: "rail", show: { open: "expedition", selector: `${PLANNER} .stonetop-guide-toc` }, done: null },
			{ id: "chart", show: { open: "expedition", selector: PLAN_CHART }, done: { on: "click", selector: PLAN_CHART } },
			{ id: "review", show: { open: "expedition", selector: PLAN_REVIEW }, done: { on: "click", selector: PLAN_REVIEW } },
			{ id: "run", show: null, done: null }
		]
	}
].map((lesson) => Object.freeze({ ...lesson, steps: Object.freeze(lesson.steps.map((step) => Object.freeze(step))) })));

/** Whose lessons come in which order on the rail. */
export const SEATS = Object.freeze(["player", "gm"]);

/**
 * @param {string|null|undefined} id
 * @returns {Lesson|null}
 */
export const lessonById = (id) => LESSONS.find((lesson) => lesson.id === id) ?? null;

/**
 * The lessons somebody may play: a player their own, a GM every one, less the Fight tab's where it is off.
 * @param {{isGM?: boolean}} user
 * @param {{fightTab?: boolean}} [world]
 * @returns {Lesson[]}
 */
export const lessonsFor = ({ isGM = false } = {}, { fightTab = true } = {}) =>
	LESSONS.filter((lesson) => (isGM || lesson.seat === "player") && (fightTab || !lesson.fightTab));

/**
 * What a lesson can't be played without, of what is missing just now.
 * @param {Lesson} lesson
 * @param {{ground?: boolean, kit?: boolean, fight?: boolean}} have
 * @returns {string|null} The first of its needs not met, or null when it can be played.
 */
export const lessonLacks = (lesson, have = {}) => lesson.needs.find((need) => !have[need]) ?? null;

/**
 * The lesson to open on: the one last read if it's still theirs, else the first they haven't
 * finished, else the first.
 * @param {Lesson[]} lessons Those they may play: never none (lessonsFor).
 * @param {object|null|undefined} progress
 * @param {string|null} [last]
 * @returns {Lesson}
 */
export function lessonToOpen(lessons, progress, last = null) {
	return lessons.find((lesson) => lesson.id === last)
		?? lessons.find((lesson) => !isLessonDone(lesson, progress))
		?? lessons[0];
}
