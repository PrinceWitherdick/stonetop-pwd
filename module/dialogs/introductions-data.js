// ── Character Introductions: per-playbook prompt/question data ──────────────────
// The authored prompts and question sets for the guided Character Introductions
// (Book I, "Getting Started"). Shared between IntroductionsDialog.js — which walks
// the table through them round by round — and the Chronicle compiler
// (utils/chronicle-core.js), which resolves a stored question index back to its
// text. Keep this the single source so the dialog and the recorded journal agree.
//
//   step3  — the round-3 narration prompt (HTML), themed per playbook.
//   step4  — the book's four "answer one, naming an NPC" questions for the looping "Bonds & ties" step.
//   step6  — the book's four "ask your fellow PCs" questions for the looping "Asking the others" step.
//
// The GM can reword step3 (and the table's first two prompts), add narration prompts of their own,
// and reword, remove and add step4/step6 questions per world (the introductionsQuestions
// setting, introductions-questions.js); introDataFor applies that. A removed question stays in the
// list at its index, so a recorded answer still reads; liveQuestionIndexes says which are offered.

import { homebrewIntroData } from "../playbooks/playbook-catalog.js";
import { escHtml } from "../utils/strings.js";
import { formatPlaybookInline } from "../playbooks/playbook-text.js";
import { SYSTEM_ID } from "../system-id.js";
import { storedStep, resolveStep, bookQuestionText, NARRATION_KEY } from "./introductions-questions.js";

export const INTRO_PLAYBOOK_DATA = {
	"the-blessed": {
		step3: `describe your <strong>sacred pouch</strong> and its remarkable trait. Then, tell us about <strong>Danu's shrine</strong> in Stonetop and how she is worshipped.`,
		step4: [
			"Who is your closest kin?",
			"Whose heart &amp; soul is entwined with yours?",
			"Who taught you the secret ways?",
			"Who is beloved by the goddess, your charge to nurture/guide/protect/heal?",
		],
		step6: [
			"Which one of you do the spirits whisper of?",
			"Which one of you has joined me in a sacred rite?",
			"Which of you has made a blood-oath with me?",
			"Which one of you doubts the power of Danu?",
		],
	},
	"the-fox": {
		step3: `tell us your <strong>tall tales</strong>. Feel free to embellish and exaggerate to the other players, but always answer the GM truthfully.`,
		step4: [
			"Who is your closest kin?",
			"Who holds the reins to your heart?",
			"Whose respect means the world to you?",
			"To whom do you owe a debt that cannot be repaid?",
		],
		step6: [
			"Which one of you joined me in my latest hijinx?",
			"Which one of you brings your problems to me?",
			"Which one of you saved my bacon, mor'n once?",
			"Which one of you trusts me not one bit?",
		],
	},
	"the-heavy": {
		step3: `tell us about your <strong>history of violence</strong>, and what keeps you up at night.`,
		step4: [
			"Who is your closest kin?",
			"Who is your lover/spouse/betrothed?",
			"Who most needs/deserves your protection?",
			"Whose forgiveness do you strive to earn?",
		],
		step6: [
			"Which one of you once dragged me home, bleeding and unconscious?",
			"Which one of you can I trust to always have my back?",
			"Which one of you has stayed my hand?",
			"Which one of you has traded blows with me?",
		],
	},
	"the-judge": {
		step3: `describe <strong>the Chronicle</strong>. Then, tell us about <strong>Aratis and her shrine</strong>, and what she demands of her true disciples.`,
		step4: [
			"Who is your closest kin?",
			"Who is your lover/spouse/betrothed?",
			"Who is your apprentice?",
			"Who is the wisest of the town elders?",
		],
		step6: [
			"Which one of you is a true disciple of Aratis?",
			"Which one of you is my closest confidant?",
			"Which one of you has stood beside me in battle against unnatural chaos?",
			"Against which of you have I passed judgement?",
		],
	},
	"the-lightbearer": {
		step3: `<strong>praise the day!</strong> Tell us of <strong>Helior</strong>, his worship and his shrine. Tell us, too, of the prior Lightbearer and how you gained your powers.`,
		step4: [
			"Who is your closest kin?",
			"Who fans the flames of your heart?",
			"Whose kindness and generosity warm your soul?",
			"Who needs Helior's light, badly?",
		],
		step6: [
			"Which one of you is an old and dear friend?",
			"Which one of you shares my faith?",
			"Which one of you scoffs at mercy and hope?",
			"Which one of you will need my guidance soon?",
		],
	},
	"the-marshal": {
		step3: `tell us <strong>the town's war stories</strong>, plus the answers to the questions you chose.`,
		step4: [
			"Who is your closest kin?",
			"Who is your lover/spouse/betrothed?",
			"Who is your lieutenant?",
			"Whose kin is dead because of your decisions?",
		],
		step6: [
			"Which one of you is or was part of my crew?",
			"Which one of you have I promised to keep safe?",
			"Which one of you do I still have doubts about?",
			"Which one of you ignored my orders and got someone killed?",
		],
	},
	"the-ranger": {
		step3: `tell us <strong>what you're worried about</strong> (see "Something wicked this way comes" on your playbook).`,
		step4: [
			"Who is your closest kin?",
			"To whom do you always return home?",
			"Who would be lost without you?",
			"Who has much to learn from you?",
		],
		step6: [
			"Which one of you fears the wider world?",
			"Which one of you has shown me great beauty?",
			"Which one of you have I caught sometimes staring out at the horizon?",
			"Which one of you lacked the stomach to put something out of its misery?",
		],
	},
	"the-seeker": {
		step3: `describe your <strong>major arcana</strong>. Tell us your answers to the questions you chose. Then, tell us about your <strong>minor arcana</strong>, too.`,
		step4: [
			"Who is your closest kin?",
			"Who is your spouse/lover/betrothed?",
			"Whom do you trust, even more than yourself?",
			"Whom do you secretly watch over, and why?",
		],
		step6: [
			"Which one of you led me to a key discovery?",
			"Which one of you has been at my side the entire way?",
			"Which one of you most fears the path I tread?",
			"Which one of you is keeping secrets from me?",
		],
	},
	"the-would-be-hero": {
		step3: `tell us of your <strong>fear &amp; anger</strong>, and of the last time they caused you trouble.`,
		step4: [
			"Whose heart do you hope to win?",
			"Who is counting on you?",
			"Who quietly understands the path you are on?",
			"Who do you intend to prove wrong?",
		],
		step6: [
			"Which one of you is my closest, truest friend?",
			"Which one of you believes in me, despite it all?",
			"Which one of you has promised to teach me?",
			"Which one of you have I hurt, through what I have done or what I've failed to do?",
		],
	},
};

/**
 * Older wordings a release SHIPPED for a question that has since been reworded: current text to the
 * texts it replaced. The Chronicle brings a journal answer that still wears one of these up to the
 * current wording; a GM's own edit matches none of them and is left alone (utils/chronicle-core.js,
 * mergeQaPairs). WHEN YOU REWORD A QUESTION ABOVE, ADD ITS OLD TEXT HERE, or every world that
 * compiled under the old text keeps it.
 */
export const SUPERSEDED_INTRO_QUESTIONS = Object.freeze({
	// 81ee77b7 (shipped in 1.8.0): Heavy, Judge and Marshal.
	"Who is your lover/spouse/betrothed?":      Object.freeze(["Who is your lover, spouse, or betrothed?"]),
	// 81ee77b7 (shipped in 1.8.0): Heavy.
	"Who most needs/deserves your protection?": Object.freeze(["Who most needs or deserves your protection?"]),
});

/**
 * The world's question overrides as stored (each step is sanitised where it is read), or {} outside
 * a world or before settings register. Read through `game` rather than settings.js because the
 * Chronicle core imports this file and runs under vitest with no Foundry.
 */
export function introQuestionOverrides() {
	try {
		const raw = globalThis.game?.settings?.get(SYSTEM_ID, "introductionsQuestions");
		return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
	} catch {
		return {};
	}
}

/**
 * The book's first two narration prompts, the same for every character; the third is each
 * playbook's `step3`.
 */
export const NARRATION_PROMPTS = Object.freeze({
	r1: "On your <strong>first turn</strong>, <strong>introduce yourself</strong> by name, pronouns, background, origin, and appearance.",
	r2: "On your <strong>second turn</strong>, <strong>describe your special possessions</strong> and how you contribute to the village (beyond working the fields).",
});

/** A table-wide narration prompt ("r1" | "r2") as HTML, the GM's wording if they gave one. */
export function narrationPrompt(roundKey) {
	const shipped = [NARRATION_PROMPTS[roundKey]];
	return resolveStep(shipped, storedStep(introQuestionOverrides(), NARRATION_KEY, roundKey, 1)).html[0];
}

/** The GM's own narration prompts: { html, live } by index, removed ones included in `html`. */
export function addedPrompts() {
	return resolveStep([], storedStep(introQuestionOverrides(), NARRATION_KEY, "added", 0));
}

/** The flag and answer key an added prompt's answers are kept under, by its permanent index. */
export const addedRoundKey = (index) => `x${index}`;
/** Is this one of those keys? */
export const isAddedRoundKey = (key) => /^x\d+$/.test(key);

/**
 * The GM's own wording of a narration prompt ("r1" | "r2" | "r3") as plain text, or "" while it is
 * the book's: what the Chronicle prints above the answer, since its heading names the book's prompt.
 */
export function customNarrationPrompt(roundKey, slug) {
	const overrides = introQuestionOverrides();
	const [owner, stepKey, book] = roundKey === "r3"
		? [slug, "step3", INTRO_PLAYBOOK_DATA[slug]?.step3]
		: [NARRATION_KEY, roundKey, NARRATION_PROMPTS[roundKey]];
	if (!book) return "";
	const text = storedStep(overrides, owner, stepKey, 1)?.[0].text ?? "";
	return text === bookQuestionText(book) ? "" : text;
}

/** A book playbook's step with the world's override applied: { html, live }. */
function resolvedBookStep(slug, stepKey, overrides = introQuestionOverrides()) {
	const own = INTRO_PLAYBOOK_DATA[slug][stepKey];
	const shipped = Array.isArray(own) ? own : [own];
	return resolveStep(shipped, storedStep(overrides, slug, stepKey, shipped.length));
}

/**
 * The indexes of the questions a playbook still offers for a step ("step4" | "step6"), ascending;
 * [] when it has none. A question the GM removed is left out, though answers to it still resolve.
 */
export function liveQuestionIndexes(slug, stepKey) {
	if (INTRO_PLAYBOOK_DATA[slug]) return resolvedBookStep(slug, stepKey).live;
	const list = introDataFor(slug)?.[stepKey];
	return Array.isArray(list) ? list.map((_, i) => i) : [];
}

/**
 * A playbook's Introductions data: the book's (above, with the GM's question edits applied), else a
 * HOMEBREW playbook's own (playbooks/playbook-catalog.js homebrewIntroData), else null. The book's
 * entries are HTML; a homebrew playbook's are the GM's text, escaped here so both read the same way
 * (step 3 keeps its **bold** and *italic*, as the book's step 3s set words in bold). A homebrew
 * step left empty answers null, which skips that round for the playbook, as an unknown one does.
 * With no edits a book playbook's own object comes back (tests/playbooks/homebrew-in-play.test.js).
 */
export function introDataFor(slug) {
	const shipped = INTRO_PLAYBOOK_DATA[slug];
	if (shipped) {
		const overrides = introQuestionOverrides();
		if (!overrides[slug]) return shipped;
		const step4 = resolvedBookStep(slug, "step4", overrides).html;
		const step6 = resolvedBookStep(slug, "step6", overrides).html;
		const step3 = resolvedBookStep(slug, "step3", overrides).html[0];
		if (step3 === shipped.step3 && step4 === shipped.step4 && step6 === shipped.step6) return shipped;
		return { step3, step4, step6 };
	}
	const own = homebrewIntroData(slug);
	if (!own) return null;
	return {
		step3: own.step3 ? formatPlaybookInline(own.step3) : null,
		step4: own.step4.length ? own.step4.map(escHtml) : null,
		step6: own.step6.length ? own.step6.map(escHtml) : null,
	};
}

/** The round-4/5 "answer one, naming an NPC" questions, or null if unknown. */
export function step4Questions(slug) {
	return introDataFor(slug)?.step4 ?? null;
}

/** The round-6/7 "ask your fellow PCs" questions, or null if unknown. */
export function step6Questions(slug) {
	return introDataFor(slug)?.step6 ?? null;
}

/**
 * Everything a reader outside the dialog needs to set a playbook's Introductions down whole, with
 * the GM's edits applied as the dialog applies them: the two table-wide prompts in the GM's
 * wording, the playbook's step 3 and question lists by index (removed questions included, so an
 * answer to one still resolves), the indexes still offered, and the GM's own live prompts in
 * order. Null for a playbook with no Introductions. Read by the print pages
 * (print/character-pages.js#buildIntro).
 */
export function resolvedIntroductions(slug) {
	const data = introDataFor(slug);
	if (!data) return null;
	const added = addedPrompts();
	return {
		r1: narrationPrompt("r1"),
		r2: narrationPrompt("r2"),
		step3: data.step3 ?? null,
		step4: data.step4 ?? null,
		step6: data.step6 ?? null,
		live: { step4: liveQuestionIndexes(slug, "step4"), step6: liveQuestionIndexes(slug, "step6") },
		// With the key its answers are kept under, so the page can write a character's answer beneath it.
		added: added.live.filter(index => added.html[index]).map(index => ({ key: addedRoundKey(index), html: added.html[index] })),
	};
}
