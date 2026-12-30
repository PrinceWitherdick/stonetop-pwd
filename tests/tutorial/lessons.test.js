import { describe, it, expect } from "vitest";
import { readRepo } from "../fakes/css.js";
import {
	LESSONS, SEATS, currentStep, isLessonDone, lessonById, lessonLacks, lessonToOpen, lessonsFor, stepDoneBy, stepsDone, stepsFinishedBy,
	withLessonRestarted, withStepsDone,
} from "../../module/tutorial/lessons.js";
import { ACTION_ICONS } from "../../module/tutorial/practice-ground.js";

// The Tutorial's lessons as data: what ticks a step, how progress is kept, and that every lesson and
// step has the words the window prints (languages/en.json). A step with no words would print its key.

const words = JSON.parse(readRepo("languages/en.json")).stonetop.tutorial;

const lesson = {
	id: "demo",
	seat: "player",
	needs: ["ground"],
	steps: [
		{ id: "open", done: { on: "window", window: "hero" } },
		{ id: "read", done: null },
		{ id: "clash", done: { on: "attack", move: "clash", who: "hero" } },
		{ id: "press", done: { on: "click", selector: ".a-button" } },
	],
};

describe("what ticks a step", () => {
	it("is its kind and everything else it asks of the signal", () => {
		expect(stepDoneBy(lesson.steps[2], { kind: "attack", move: "clash", who: "hero" })).toBe(true);
		expect(stepDoneBy(lesson.steps[2], { kind: "attack", move: "let-fly", who: "hero" })).toBe(false);
		expect(stepDoneBy(lesson.steps[2], { kind: "attack", move: "clash", who: null })).toBe(false);
		expect(stepDoneBy(lesson.steps[2], { kind: "roll", move: "clash", who: "hero" })).toBe(false);
	});

	it("asks a click where it landed", () => {
		const on = hit => ({ kind: "click", matches: selector => selector === hit });
		expect(stepDoneBy(lesson.steps[3], on(".a-button"))).toBe(true);
		expect(stepDoneBy(lesson.steps[3], on(".another"))).toBe(false);
		expect(stepDoneBy(lesson.steps[3], { kind: "click" })).toBe(false);
	});

	it("is nothing for a step that is only read", () => {
		expect(stepDoneBy(lesson.steps[1], { kind: "window", window: "hero" })).toBe(false);
	});
});

describe("progress through a lesson", () => {
	it("starts at the first step and ends with none", () => {
		expect(currentStep(lesson, {}).id).toBe("open");
		expect(currentStep(lesson, { demo: ["open"] }).id).toBe("read");
		expect(isLessonDone(lesson, { demo: lesson.steps.map(step => step.id) })).toBe(true);
		expect(stepsDone({ demo: "open" }, "demo")).toEqual([]);
	});

	it("counts a later step done early", () => {
		expect(stepsFinishedBy(lesson, {}, { kind: "attack", move: "clash", who: "hero" })).toEqual(["clash"]);
		const made = withStepsDone({}, "demo", ["clash"]);
		expect(currentStep(lesson, made).id).toBe("open");
		expect(stepsFinishedBy(lesson, made, { kind: "attack", move: "clash", who: "hero" })).toEqual([]);
	});

	it("waits for the step one says it comes after, however early its signal", () => {
		const runFight = lessonById("runFight");
		const ended = { kind: "fight", state: "ended" };
		// Start a fight tells a GM to end one already on, and that must not finish the lesson's last step.
		expect(stepsFinishedBy(runFight, {}, ended)).toEqual([]);
		expect(stepsFinishedBy(runFight, { runFight: ["start"] }, ended)).toEqual(["end"]);
		for (const each of LESSONS) {
			const ids = each.steps.map(step => step.id);
			for (const step of each.steps) if (step.after) expect(ids.slice(0, ids.indexOf(step.id)), `${each.id}.${step.id}`).toContain(step.after);
		}
	});

	it("keeps the same progress when nothing was added", () => {
		const made = { demo: ["open"] };
		expect(withStepsDone(made, "demo", ["open"])).toBe(made);
		expect(withStepsDone(made, "demo", ["read"])).toEqual({ demo: ["open", "read"] });
	});

	it("plays a lesson again without touching the others", () => {
		expect(withLessonRestarted({ demo: ["open"], other: ["a"] }, "demo")).toEqual({ other: ["a"] });
	});
});

describe("the lessons", () => {
	it("are the players' for a player and every one for a GM", () => {
		expect(lessonsFor({ isGM: false }).every(each => each.seat === "player")).toBe(true);
		expect(lessonsFor({ isGM: true })).toHaveLength(LESSONS.length);
		expect(new Set(LESSONS.map(each => each.seat))).toEqual(new Set(SEATS));
	});

	it("are without the fights where the Fight tab is off", () => {
		const ids = lessonsFor({ isGM: true }, { fightTab: false }).map(each => each.id);
		expect(ids).not.toContain("fight");
		expect(ids).not.toContain("runFight");
		expect(ids).toHaveLength(LESSONS.length - 2);
		// Any lesson that waits on a fight is one of those.
		for (const each of LESSONS) if (each.needs.includes("fight")) expect(each.fightTab, each.id).toBe(true);
	});

	it("say what one cannot be played without", () => {
		const fight = lessonById("fight");
		expect(lessonLacks(fight, {})).toBe("ground");
		expect(lessonLacks(fight, { ground: true })).toBe("kit");
		expect(lessonLacks(fight, { ground: true, kit: true })).toBe("fight");
		expect(lessonLacks(fight, { ground: true, kit: true, fight: true })).toBeNull();
		// Nobody to fight is no reason to keep somebody from their own sheet.
		expect(lessonLacks(lessonById("sheet"), { ground: true })).toBeNull();
		expect(lessonLacks(lessonById("toolkit"), {})).toBeNull();
	});

	it("open at the one last read, else the first unfinished", () => {
		const mine = lessonsFor({ isGM: false });
		expect(lessonToOpen(mine, {}, "fight").id).toBe("fight");
		expect(lessonToOpen(mine, {}, "toolkit").id).toBe(mine[0].id);
		const first = { [mine[0].id]: mine[0].steps.map(step => step.id) };
		expect(lessonToOpen(mine, first).id).toBe(mine[1].id);
	});

	it("have ids of their own, and steps with ids of their own", () => {
		expect(new Set(LESSONS.map(each => each.id)).size).toBe(LESSONS.length);
		for (const each of LESSONS) expect(new Set(each.steps.map(step => step.id)).size, each.id).toBe(each.steps.length);
	});
});

describe("the words", () => {
	it("are there for every lesson and every step", () => {
		const missing = [];
		for (const each of LESSONS) {
			const said = words.lessons[each.id];
			for (const part of ["title", "aim"]) if (!said?.[part]) missing.push(`${each.id}.${part}`);
			for (const step of each.steps) {
				for (const part of ["title", "text"]) if (!said?.steps?.[step.id]?.[part]) missing.push(`${each.id}.steps.${step.id}.${part}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("name no step a lesson does not have", () => {
		const extra = [];
		for (const [id, said] of Object.entries(words.lessons)) {
			const known = new Set(lessonById(id)?.steps.map(step => step.id));
			for (const step of Object.keys(said.steps ?? {})) if (!known.has(step)) extra.push(`${id}.${step}`);
		}
		expect(extra).toEqual([]);
	});

	it("are there for each seat, each need and each way to meet it", () => {
		for (const seat of SEATS) expect(words.seats[seat], seat).toBeTruthy();
		for (const need of new Set(LESSONS.flatMap(each => each.needs))) {
			for (const seat of ["gm", "player"]) expect(words.lacks[need]?.[seat], `${need}.${seat}`).toBeTruthy();
		}
		expect(Object.keys(words.actions).sort()).toEqual(Object.keys(ACTION_ICONS).sort());
	});
});
