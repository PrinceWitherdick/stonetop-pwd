/**
 * The Tutorial: lessons down a rail, and the one being played beside it as numbered steps. Each
 * step says what to do with the real sheet, map or Toolkit, and ticks itself when it's done
 * (tutorial-play.js). The window stays small and out of the way: the playing happens elsewhere.
 * It never opens by itself.
 */
import { isFightTabEnabled } from "../settings.js";
import { confirmOutcome } from "../utils/ask-with-buttons.js";
import { format, localize } from "../utils/i18n.js";
import { openOrFocus } from "../utils/open-or-focus.js";
import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { SEATS, currentStep, isLessonDone, lessonLacks, lessonToOpen, lessonsFor, stepsDone } from "./lessons.js";
import { ACTION_ICONS, askForKit, askGm, mendKit, putAwayGround, setOutGround, startPracticeFight } from "./practice-ground.js";
import { hasPracticeLeft } from "./practice.js";
import { TUTORIAL_HOOK, TUTORIAL_WINDOW_ID, lessonLastOpen, lessonMeans, markSteps, progress, restartLesson, setLessonOpen, showStep } from "./tutorial-play.js";

const KEY = "stonetop.tutorial";
const TEMPLATE = "systems/stonetop-pwd/templates/dialogs/tutorial.hbs";

/** What puts right something a lesson lacks. */
const REMEDIES = Object.freeze({
	setOut: setOutGround,
	askGround: () => askGm("setOut"),
	fetchKit: askForKit,
	fillKit: askForKit,
	startFight: startPracticeFight,
	askFight: () => askGm("startFight")
});

/**
 * @param {"ground"|"kit"|"fight"} lack
 * @param {boolean} isGM
 * @param {ReturnType<typeof lessonMeans>} means
 * @returns {string} The one of REMEDIES to offer whoever is asking.
 */
function remedyFor(lack, isGM, means) {
	if (lack === "kit") return "fillKit";
	if (lack === "fight") return isGM ? "startFight" : "askFight";
	// On a ground already set out, all that can be missing is their own practice character.
	if (means.set) return "fetchKit";
	return isGM ? "setOut" : "askGround";
}

export class TutorialWindow extends StonetopDialog {
	constructor(options = {}) {
		super(options);
		/** Whether something a button started is still under way, which holds the buttons still. */
		this._busy = false;
		this._redrawHook = null;
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			id: TUTORIAL_WINDOW_ID,
			classes: ["stonetop", "stonetop-tutorial-window"],
			template: TEMPLATE,
			title: localize(`${KEY}.title`),
			width: 560,
			height: 580,
			// At the left, clear of the scene controls, not core's dead centre: a sheet opens in the
			// middle of the screen and a token is shown there, and the steps have to stay in sight beside both.
			left: 120,
			top: 80,
			resizable: true
		});
	}

	/** The rail and the lesson each keep their own scroll through a redraw. */
	get _keptScrollSelector() { return [".stonetop-guide-toc", ".stonetop-tutorial-main"]; }

	/** @returns {import("./lessons.js").Lesson[]} The lessons this user may play. */
	get _lessons() {
		return lessonsFor(game.user, { fightTab: isFightTabEnabled() });
	}

	/**
	 * @returns {import("./lessons.js").Lesson} The lesson being read: the one open, else the one last
	 *   open, which is kept with the user's progress, else the first they haven't finished.
	 */
	get _lesson() {
		return lessonToOpen(this._lessons, progress(), lessonLastOpen());
	}

	getData() {
		const lessons = this._lessons;
		const lesson = this._lesson;
		// Its steps tick from here on, and it's the lesson the window opens at next time. Before the
		// progress is read: what is already open may tick its first steps.
		setLessonOpen(lesson.id);
		const made = progress();
		const putAway = game.user.isGM && hasPracticeLeft();
		const begun = stepsDone(made, lesson.id).length > 0;
		return {
			groups: SEATS
				.map((seat) => ({
					label: localize(`${KEY}.seats.${seat}`),
					lessons: lessons.filter((each) => each.seat === seat).map((each) => ({
						id: each.id,
						icon: each.icon,
						title: localize(`${KEY}.lessons.${each.id}.title`),
						active: each.id === lesson.id,
						done: isLessonDone(each, made)
					}))
				}))
				.filter((group) => group.lessons.length),
			lesson: this._lessonContext(lesson, made),
			busy: this._busy,
			begun,
			// Only a GM can put the ground away, and only while something of it is out.
			putAway,
			// With neither button to offer, the window has no foot.
			foot: putAway || begun
		};
	}

	/**
	 * @param {import("./lessons.js").Lesson} lesson
	 * @param {object} made This user's progress.
	 * @returns {object} The lesson as the template draws it.
	 */
	_lessonContext(lesson, made) {
		const done = stepsDone(made, lesson.id);
		const means = lessonMeans();
		const current = currentStep(lesson, made);
		const lacks = current ? lessonLacks(lesson, means) : null;
		const index = this._lessons.indexOf(lesson);
		const next = this._lessons.slice(index + 1).find((each) => !isLessonDone(each, made)) ?? null;
		const words = (step, part) => localize(`${KEY}.lessons.${lesson.id}.steps.${step.id}.${part}`);
		const { isGM } = game.user;
		const remedy = lacks && remedyFor(lacks, isGM, means);
		return {
			icon: lesson.icon,
			title: localize(`${KEY}.lessons.${lesson.id}.title`),
			aim: localize(`${KEY}.lessons.${lesson.id}.aim`),
			lacks: lacks && {
				text: localize(`${KEY}.lacks.${lacks}.${isGM ? "gm" : "player"}`),
				remedy: { key: remedy, icon: ACTION_ICONS[remedy], label: localize(`${KEY}.actions.${remedy}`) }
			},
			steps: lesson.steps.map((step, at) => ({
				id: step.id,
				number: at + 1,
				title: words(step, "title"),
				text: words(step, "text"),
				done: done.includes(step.id),
				current: step === current,
				canShow: Boolean(step.show),
				reading: !step.done
			})),
			finished: !current,
			next: next && { id: next.id, label: format(`${KEY}.next`, { title: localize(`${KEY}.lessons.${next.id}.title`) }) }
		};
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0] ?? html;
		// What redraws the window: progress, the ground set out or put away, somebody stood on the field or
		// taken off it, a fight begun, ended, joined or left.
		// Once for a run of them: setting out the ground makes two actors for everyone at the table.
		this._redrawHook ??= Hooks.on(TUTORIAL_HOOK, foundry.utils.debounce(() => this.rendered && this.render(false), 50));
		const actions = {
			lesson: (target) => this._turn(target.dataset.lesson),
			showMe: () => this._showMe(),
			carryOn: (target, event) => this._carryOn(target.dataset.step, event),
			restart: () => this._restart(),
			remedy: (target) => this._doing(REMEDIES[target.dataset.remedy]),
			putAway: () => this._putAway()
		};
		root.addEventListener("click", (event) => {
			const target = event.target instanceof Element ? event.target.closest("[data-action]") : null;
			if (target && !target.disabled) actions[target.dataset.action]?.(target, event);
		});
	}

	async close(options) {
		if (this._redrawHook !== null) Hooks.off(TUTORIAL_HOOK, this._redrawHook);
		this._redrawHook = null;
		// Shut, no lesson is open, so nothing played ticks a step.
		setLessonOpen(null);
		return super.close(options);
	}

	/** Do something a button asked for, holding the buttons still meanwhile. */
	async _doing(work) {
		if (this._busy) return;
		this._busy = true;
		this.render(false);
		try {
			await work();
		} catch (error) {
			console.error("Stonetop | The Tutorial couldn't do that", error);
		} finally {
			this._busy = false;
		}
		if (this.rendered) this.render(false);
	}

	_turn(id) {
		setLessonOpen(id);
		this.render(false);
	}

	async _showMe() {
		await showStep(currentStep(this._lesson, progress()));
	}

	/**
	 * A step read, or one skipped: either way it's done with. The step is the one the button was drawn
	 * for, since the progress moves on before the window is redrawn; and the second half of a double
	 * click is no press at all, since by then the redraw may have put the next step's button there.
	 */
	async _carryOn(step, event) {
		if (event.detail > 1) return;
		await markSteps(this._lesson.id, [step]);
	}

	async _restart() {
		const lesson = this._lesson;
		await this._doing(async () => {
			await restartLesson(lesson.id);
			// The next blow needs something to land on.
			if (lesson.needs.includes("ground")) await mendKit();
		});
	}

	async _putAway() {
		const sure = await confirmOutcome({
			title: localize(`${KEY}.ground.putAwayTitle`),
			content: `<p>${localize(`${KEY}.ground.putAwayConfirm`)}</p>`,
			yes: { label: localize(`${KEY}.ground.putAwayYes`), icon: "fa-flag" },
			no: { label: localize(`${KEY}.ground.putAwayNo`) }
		});
		if (sure) await this._doing(putAwayGround);
	}
}

/**
 * Open the Tutorial, or bring it forward.
 * @returns {TutorialWindow}
 */
export function openTutorial() {
	return openOrFocus(TUTORIAL_WINDOW_ID, () => {
		const app = new TutorialWindow();
		app.render(true);
		return app;
	});
}
