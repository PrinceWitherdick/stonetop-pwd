// A character as the pages of the paper playbook (Character_playbooks_(all).pdf in the playkit):
// one sheet folded in half. Outside: the back page (the playbook's own questions and the
// Introductions) and the cover (title, Background, Instinct, Appearance, Place of origin and name).
// Inside: one spread, Stats and Special possessions over four columns of Moves.
//
// PURE: a snapshot and a playbook in, plain page models out, so every playbook is checked under
// vitest (tests/print/character-pages.test.js) with no Foundry and no DOM. Every option the
// playbook offers is on the page, as on paper, with the character's own picks ticked or written
// in. Text that is the same for every character comes from the playbook definition; only what
// this character chose comes from the snapshot.

import { markHtml, markRow, printHtml, printText } from "./print-text.js";
import { capitalizeFirst, escHtml, parseInstinct, sign, stripHtmlToText } from "../utils/strings.js";
import { requirementLabel } from "../actors/character/move-requirement.js";
import { STAT_NAMES } from "../actors/character/stat-requirement.js";
import { parseStatArray } from "../actors/character/stat-rules.js";
import { BLANK_LINE, flat, heading, isLabelledTrack, marksHtml, sub, ticks } from "./print-blocks.js";
import { BADGE_ART, CALLED_ART, barHtml, frameArt, titleArt } from "./print-ornaments.js";

/** Move categories that have a page of their own, or none on paper: not printed under Moves. */
const NOT_ON_THE_SPREAD = new Set(["playbook", "basic", "expedition", "follower", "homefront", "post-death"]);


/**
 * @param {object} input
 * @param {object} input.snapshot   StonetopCharacter#buildSnapshot, built as the printer sees the sheet
 * @param {object} input.playbook   the playbook definition (item/StonetopPlaybook.js), or null
 * @param {object[]} [input.moveDefs]  every move the playbook lists (playbookMoveDefinitions)
 * @param {object} [input.intro]    the playbook's Introductions as the GM left them (resolvedIntroductions), or null
 * @param {object} [input.introFlags]  the character's own answers (flags `intro`), or {}
 * @param {object} [input.possessionChoices]  flags `possessions.subChoices`: slug -> chosen slugs
 * @param {{markedActions?: string[], majorArcanum?: string|null}} [input.backgroundPicks]  what the
 *   background had the player mark (flags `background.markedActions`, `arcana.major`)
 * @param {string|null} [input.emblem]  the emblem's URL, or null to print none
 * @returns {object[]} page models for templates/print/document.hbs
 */
export function buildCharacterPages({ snapshot, playbook = null, moveDefs = [], intro = null, introFlags = {}, possessionChoices = {}, backgroundPicks = {}, emblem = null } = {}) {
	if (!snapshot) return [];
	const cover  = buildCover(snapshot, playbook, emblem, backgroundPicks);
	const back   = buildBack(snapshot, playbook, intro, introFlags, possessionChoices);
	const spread = buildSpread(snapshot, playbook, possessionChoices, moveDefs);
	const owner  = snapshot.name ?? "";
	return [
		// Back on the left and cover on the right, so the sheet folds with the cover outside.
		{ kind: "halves", owner, back, cover },
		{ kind: "spread", owner, spread },
	];
}

// ── Cover ────────────────────────────────────────────────────────────────────────────────────

function buildCover(snapshot, playbook, emblem, backgroundPicks = {}) {
	const pb = snapshot.playbook;
	const defs = new Map((playbook?.backgrounds ?? []).map(d => [d.slug, d]));
	return {
		title: pb?.name ?? playbook?.name ?? snapshot.name ?? "",
		// The book's distressed name where it has one; a homebrew playbook's is set in Avara.
		titleArt: titleArt(pb?.slug ?? playbook?.slug ?? null),
		bars: { title: barHtml("half", "title"), appearance: barHtml("column", "Appearance"), origin: barHtml("column", "Place of origin") },
		calledArt: CALLED_ART,
		tagline: printHtml(playbook?.description ?? pb?.description ?? ""),
		emblem,
		name: snapshot.name ?? "",
		hasPlaybook: !!pb,
		backgrounds: (pb?.background?.options ?? []).map(b => ({
			// A label from the playbook is HTML ("Books &amp; scrolls"), as its description is.
			label: printHtml(b.label),
			mark: markHtml("box", b.selected),
			html: printHtml(b.description),
			choices: b.choices ? {
				// The question the choices answer, ending as the paper ends it: "Choose 2 or 3:".
				lead: `<p>${[printHtml(b.choices.label), b.choices.countLabel ? `Choose ${escHtml(b.choices.countLabel)}:` : ""].filter(Boolean).join(" ")}</p>`,
				inline: !!b.choices.inline,
				options: (b.choices.options ?? []).map(o => ({ marks: markHtml("box", o.checked, o.label), html: printHtml(o.label) })),
			} : null,
			// The lists a background has the player mark that the snapshot leaves to the sheet's
			// dialogs: the Beast-Bonded's actions, the Seeker's three arcana to pick one from.
			lists: backgroundLists(defs.get(b.slug), b.selected, backgroundPicks),
			// What the background asked to be written down (the Storm-Marked's mark, a name).
			texts: (b.setupTexts ?? []).filter(t => b.selected && t.value).map(t => ({ label: t.label, value: t.value })),
			// Empty: a background's circle is marked and cleared in play (Auspicious Birth's at Make Camp).
			tracks: (b.setupResources ?? []).map(r => ({ label: r.label, marks: markRow("circle", r.max) })),
		})),
		instincts: buildInstincts(pb?.instinct),
		appearance: (pb?.appearance?.options ?? []).map(line => {
			const picked = line.options.some(o => o.selected);
			return {
				options: line.options.map(o => ({ mark: markHtml("box", o.selected, o.value), text: o.value })),
				// A line written in by hand matches none of its options: it goes on the line's end.
				written: !picked && line.saved ? line.saved : "",
			};
		}),
		origins: (pb?.origin?.options ?? []).map(o => ({
			mark: markHtml("box", o.selected),
			region: o.region,
			names: originNames(o, (playbook?.origin ?? []).find(d => d.region === o.region)),
			question: o.question ?? "",
			answer: o.selected ? (o.answer ?? "") : "",
			place: o.selected ? (o.place ?? "") : "",
		})),
	};
}

/** The major arcana a Seeker's background offers, as the playbook names them. */
const ARCANUM_NAMES = {
	"hectumel-codex": "The Hec'tumel Codex",
	"red-scepter": "The Red Scepter",
	"staff-of-the-lidless-orb": "The Staff of the Lidless Orb",
	"norubas-ice-sphere": "Noruba's Ice Sphere",
	"azure-hand": "The Azure Hand",
	"mindgem": "The Mindgem",
	"demonhide-cloak": "The Demonhide Cloak",
	"redwood-effigy": "The Redwood Effigy",
	"twisted-spear": "The Twisted Spear",
};
/** An arcanum's name from its slug: the playbook's where it has one, else the slug's words. */
const arcanumName = slug => ARCANUM_NAMES[slug] ?? String(slug).split("-").map(capitalizeFirst).join(" ");

/**
 * A background's tick lists beyond its `choices`, each `{ options, inline }`: the actions a
 * Beast-Bonded Ranger marks as they level, and the major arcana a Seeker's background picks one
 * from. Ticked only on the background the character took.
 */
function backgroundLists(def, selected, picks = {}) {
	const lists = [];
	const marked = new Set(selected ? picks.markedActions ?? [] : []);
	const actions = def?.markableActions?.options ?? [];
	if (actions.length) lists.push({ options: actions.map(o => ({ marks: markHtml("box", marked.has(o.slug), o.label), html: printHtml(o.label) })) });
	const arcana = def?.majorArcana ?? [];
	if (arcana.length) {
		lists.push({ options: arcana.map(slug => ({ marks: markHtml("box", !!selected && picks.majorArcanum === slug, arcanumName(slug)), html: escHtml(arcanumName(slug)) })) });
	}
	return lists;
}

/**
 * An origin's names as the paper lists them: "Arwel, Blodwen, ..., Tegwen, or Winned"; a list to
 * combine opens with its note and has no "or" ("mix and match 1-3 of these: Autumn, Badger, ...");
 * a place with no names of its own says to borrow one ("Pick a name from any list"). `def` is the
 * playbook's own entry, which carries the note the snapshot leaves out.
 */
function originNames(option, def) {
	const names = (option.names ?? []).map(n => n.name).filter(Boolean);
	if (!names.length) return option.question || def?.writeIn ? "" : "Pick a name from any list";
	const note = String(def?.note ?? "").trim().replace(/\.$/, "");
	if (note) return `${note.charAt(0).toLowerCase()}${note.slice(1)}: ${names.join(", ")}`;
	return names.length > 1 ? `${names.slice(0, -1).join(", ")}, or ${names.at(-1)}` : names[0];
}

/** The playbook's instincts, plus the one blank the paper leaves for an instinct of the player's own. */
function buildInstincts(section) {
	const options = (section?.options ?? []).map(o => ({
		mark: markHtml("box", o.selected),
		word: o.word,
		description: o.description,
	}));
	const saved = section?.selected ?? null;
	const own = saved && !(section?.options ?? []).some(o => o.selected) ? parseInstinct(saved) : null;
	options.push({ mark: markHtml("box", !!own), word: own?.word ?? "", description: own?.description ?? "", isBlank: !own });
	return options;
}

// ── Back page ────────────────────────────────────────────────────────────────────────────────

function buildBack(snapshot, playbook, intro, introFlags, possessionChoices) {
	return {
		details: buildPossessionDetails(snapshot, playbook, possessionChoices),
		introBar: barHtml("column", "Introductions"),
		lore: { blocks: loreBlocks(snapshot.playbook?.lore, { slug: snapshot.playbook?.slug ?? playbook?.slug ?? "" }) },
		intro: buildIntro(intro, introFlags),
	};
}

/**
 * The possessions the paper gives a block of their own on the back page (the Blessed's sacred
 * pouch): the rules text and the lines of choices that describe this character's own.
 */
function buildPossessionDetails(snapshot, playbook, possessionChoices) {
	const held = new Set((snapshot.inventory?.possessions?.items ?? []).filter(i => i.selected).map(i => i.slug));
	return (playbook?.specialPossessions?.options ?? [])
		.filter(o => o.choiceGroups?.length && (!o.grantOnly || held.has(o.slug)))
		.map(o => {
			const chosen = new Set(possessionChoices?.[o.slug] ?? []);
			return {
				title: o.label,
				bar: barHtml("column", o.label),
				html: printHtml(o.description),
				groups: o.choiceGroups.map(g => ({
					heading: g.heading ?? "",
					note: g.note ?? "",
					lines: (g.subgroups ?? []).map(sg => {
						const options = (sg.options ?? []).map(x => ({ marks: markHtml("box", chosen.has(x.slug), x.label), html: printHtml(x.label) }));
						// Short words share a line, as "fur, drakescale, leather" do on paper; a
						// sentence apiece gets a row apiece.
						const isList = (sg.options ?? []).some(x => String(x.label ?? "").length > 28);
						return { options, isList };
					}),
				})),
			};
		});
}

/** The paper's own sentence before a playbook's questions, where the sheet heads them "Answer At Least 3 of the Following". */
const QUESTION_LEADS = {
	"the-marshal": "Answer at least 3 of the following questions about that action:",
	"the-ranger": "Then, answer at least 3 of the following questions about this threat:",
};

/**
 * The paper's casing of the book playbooks' back-page titles, which the sheet sets in title case.
 * A table, not a rule: the names in them ("Helior's", "Pavilion of the Gods", "The Earth Mother")
 * keep their capitals, and no rule can tell those from the rest. A title not here prints as written.
 */
const BOOK_CASE = {
	"Tall Tales": "Tall tales",
	"There Was That Time You…": "There was that time you…",
	"And You Ended Up…": "And you ended up…",
	"But All You've Got Left to Show for It Is…": "But all you've got left to show for it is…",
	"Tell Your Tale": "Tell your tale",
	"A History of Violence": "A history of violence",
	"Just About Everyone Here Talks About the Time You…": "Just about everyone here talks about the time you…",
	"But Folks Are Less Keen to Discuss…": "But folks are less keen to discuss…",
	"What Keeps You Up at Night?": "What keeps you up at night?",
	"But Alas, It…": "But alas, it…",
	"Of Her True Disciples, Aratis Demands…": "Of her true disciples, Aratis demands…",
	"Praise the Day": "Praise the day",
	"The Worship of Helior Is…": "The worship of Helior is…",
	"He Is Worshipped Through…": "He is worshipped through…",
	"In Stonetop's Pavilion of the Gods, Helior's Shrine Has…": "In Stonetop's Pavilion of the Gods, Helior's shrine has…",
	"Your Predecessor, the Previous Lightbearer…": "Your predecessor, the previous Lightbearer…",
	"You Came Into Your Powers…": "You came into your powers…",
	"War Stories": "War stories",
	"The Last Time the Militia Saw Serious Action, It Was…": "The last time the militia saw serious action, it was…",
	"Something Wicked This Way Comes": "Something wicked this way comes",
	"Fear & Anger": "Fear & anger",
	"What Makes You Burn with Righteous Anger?": "What makes you burn with righteous anger?",
};

/** A title that ends as a sentence left open or asked: a prompt the paper sets as body text. */
const PROMPT_END = /(…|\.\.\.|\?)$/;
/** A description that opens with nothing but its note, "(pick 1 or 2)": the note, then the rest. */
const NOTE_ONLY = /^\s*<p>\s*(\([^()<]*\))\s*<\/p>/;
/** A choosing note the sheet sets in italics, which the paper sets upright: "(choose 2-3)". */
const uprightNotes = html => String(html ?? "").replace(/<em>\s*(\((?:choose|pick)\b[^()<]*\))\s*<\/em>/gi, "$1");

/**
 * A sheet's lore section (a playbook's back-page tick lists and questions, a post-death insert's,
 * a homebrew insert's) as blocks (print-blocks.js), so the back page and the inserts draw it one
 * way. On the back page an entry's title is a heading and a sub-heading entry's a sub-heading;
 * inside an insert (`nested`), under the insert's own heading, every title is a sub-heading.
 */
export function loreBlocks(lore, { nested = false, slug = "" } = {}) {
	return flat((lore?.entries ?? []).map(e => {
		// "Answer At Least 3 of the Following", a heading on the sheet, is a sentence on paper.
		const lead = String(e.title ?? "").match(/^answer at least (\d+) of the following$/i);
		if (lead) {
			const sentence = QUESTION_LEADS[slug] ?? `Answer at least ${lead[1]} of the following questions:`;
			return [{ isProse: true, html: `<p>${escHtml(sentence)}</p>` }, ...loreBlocks({ entries: [{ ...e, title: "" }] }, { nested, slug })];
		}
		const title = BOOK_CASE[e.title] ?? e.title ?? "";
		// A title that is the start of a question ("What keeps you up at night?", "But folks are
		// less keen to discuss…") is a line of the body on paper, with the note that follows it
		// ("(pick 1 or 2)") on the same line, not a heading.
		if (!e.subheader && PROMPT_END.test(title.trim())) {
			const description = uprightNotes(e.description);
			const note = description.match(NOTE_ONLY);
			const prompt = { isProse: true, html: `<p>${printText(title)}${note ? ` ${note[1]}` : ""}</p>` };
			return [prompt, ...loreBlocks({ entries: [{ ...e, title: "", description: note ? description.slice(note[0].length) : description }] }, { nested, slug })];
		}
		const html = printHtml(uprightNotes(e.description));
		// An option's words are HTML, as the sheet sets them (lore-options-edit.hbs): a post-death
		// insert's Terrible Purpose and Consequences are paragraphs apiece, and escaped would print
		// as their tags.
		const options = (e.options ?? []).map(o => {
			if (o.type === "text") return { isQuestion: true, label: printHtml(o.description), value: o.textValue ?? "" };
			const checks = Array.isArray(o.checks) && o.checks.length ? o.checks : [false];
			return {
				marks: checks.map(c => markHtml("box", !!c, o.hasBlank ? o.fillBefore : o.description)).join(""),
				crossedOff: !!o.crossedOff,
				// A blank in the sentence ("... running for your life from ____"): what was written in it.
				html: o.hasBlank
					? `${printHtml(o.fillBefore)}<span class="stonetop-print-fill">${escHtml(o.fillValue ?? "")}</span>${printHtml(o.fillAfter)}`
					: printHtml(o.description),
			};
		});
		return [
			title ? (nested || e.subheader || e.isContinuation ? sub(title) : heading(title)) : null,
			html ? { isProse: true, html } : null,
			// A long list of a word or two apiece is set two abreast, as the paper sets the Earth
			// Mother's offerings.
			options.length ? ticks(options, { columns: twoAbreast(options) }) : null,
		];
	}));
}

/** Whether a tick list is six or more short options, which the paper sets in two columns. */
function twoAbreast(options) {
	return options.length >= 6 && options.every(o => !o.isQuestion && stripHtmlToText(o.html).length <= 20);
}

/**
 * The Introductions column: the book's eight steps (Book I, "Getting started"), with this
 * playbook's own third step and its two sets of questions, as the GM has edited them
 * (resolvedIntroductions): their wording of the first two prompts, their own prompts after the
 * third, and only the questions still offered. A question the character answered is ticked and
 * carries the answer; a narration turn (the first two, the third, the GM's) carries what they said.
 * The steps are numbered as they fall, so a GM's prompt moves the rest down.
 */
function buildIntro(intro, introFlags) {
	if (!intro) return null;
	const answersFor = key => {
		const byQuestion = new Map();
		for (const a of introFlags?.[key]?.answers ?? []) {
			const said = [a?.who, a?.a].filter(Boolean).join(": ");
			if (Number.isInteger(a?.q)) byQuestion.set(a.q, said);
		}
		return byQuestion;
	};
	// By the question's own index, so an answer still finds it once the GM removes one before it.
	const questions = key => {
		const answers = answersFor(key);
		const list = intro[key] ?? [];
		const live = intro.live?.[key] ?? list.map((_, i) => i);
		return live.filter(i => list[i] != null).map(i => ({ marks: markHtml("box", answers.has(i), list[i]), html: printHtml(list[i]), answer: answers.get(i) ?? "" }));
	};
	// What the character said on a narration turn (IntroductionsDialog#_narration): one free answer.
	const said = roundKey => {
		const text = introFlags?.narration?.[roundKey];
		return typeof text === "string" ? text.trim() : "";
	};
	const turn = text => `On your next turn, ${text}`;
	const steps = [
		{ html: printHtml(intro.r1), answer: said("r1") },
		{ html: printHtml(intro.r2), answer: said("r2") },
		intro.step3 ? { html: `On your third turn, ${printHtml(intro.step3)}`, answer: said("r3") } : null,
		...(intro.added ?? []).map(({ key, html }) => ({ html: `On your next turn, answer the GM's question: <strong>${printHtml(html)}</strong>`, answer: said(key) })),
		{ key: "step4", html: turn("<strong>answer one of the following</strong>, naming one or more NPCs who live in Stonetop."), questions: questions("step4") },
		{ again: "step4", html: "Go around again. Answer another question from {n}, or pass. When everyone has passed, go on." },
		{ key: "step6", html: turn("<strong>ask your fellow PCs one of these</strong>. When others ask you, answer as you like."), questions: questions("step6") },
		{ again: "step6", html: "Go around again. Ask another question from {n}, or pass. When everyone has passed, go on." },
		{ html: "Add your home to the steading playbook. When everyone is done, let spring break forth!" },
	].filter(Boolean).map((step, i) => ({ ...step, n: i + 1 }));
	const numberOf = key => steps.find(s => s.key === key)?.n ?? "";
	return {
		lead: "Wait here for everyone else. When everyone's ready, take turns introducing your characters. When <strong><em>someone reveals something and you want to know more</em></strong>, ask them about it. When <strong><em>someone asks you a question</em></strong>, answer it truthfully.",
		// Each step's number is printed on the book's black blot (print-ornaments.js#BADGE_ART).
		steps: steps.map(({ key, again, ...step }) => ({ ...step, badge: BADGE_ART, ...(again ? { html: step.html.replace("{n}", numberOf(again)) } : {}) })),
	};
}

// ── Spread ───────────────────────────────────────────────────────────────────────────────────

function buildSpread(snapshot, playbook, possessionChoices, moveDefs) {
	const vitals = snapshot.vitals ?? {};
	return {
		statsNote: bookStatsNote(snapshot.playbook?.statsNote ?? playbook?.statsNote ?? ""),
		bars: { stats: barHtml("half", "Stats"), moves: barHtml("full", "Moves") },
		// Three pairs in the book's order, each with the debility that gives its two stats
		// disadvantage beneath it, as the snapshot pairs them. The Ranger's Walk It Off box gives
		// none, and is not on the Stats row.
		statPairs: (snapshot.debilities ?? []).filter(d => d.stats?.length).map(d => ({
			stats: d.stats.map(k => {
				const s = snapshot.stats?.[k] ?? {};
				return { art: frameArt(s.name ?? k), top: s.name ?? k, bottom: `(${s.abbr ?? k.toUpperCase()})`, value: sign(Number(s.value) || 0) };
			}),
			// Lowercase, as the paper sets a debility, so its circle is seated for lowercase words.
			debility: { mark: markHtml("circle", !!d.active, d.key), label: (d.name ?? d.key).toLowerCase() },
		})),
		// HP, Armor and XP are left for a pencil: all three change within a session.
		// The numbers a character only changes at a level are written in.
		vitals: [
			{ art: frameArt("damage"), bottom: "Damage", value: vitals.damage ?? "" },
			{ art: frameArt("hp"), bottom: `HP (max ${vitals.hp?.max ?? ""})`, value: "", isWide: true },
			{ art: frameArt("armor"), bottom: "Armor", value: "" },
			{ art: frameArt("xp"), bottom: "XP", value: "", isWide: true },
			{ art: frameArt("level"), bottom: "Level", value: vitals.level ?? 1 },
		],
		wounds: (snapshot.wounds ?? []).map(w => w.description ?? w.text ?? w.label ?? "").filter(Boolean),
		possessions: buildPossessions(snapshot, playbook, possessionChoices),
		movesNote: playbook?.startingMovesNote ?? snapshot.movelist?.startingMovesNote ?? "",
		moves: buildMoves(snapshot, moveDefs),
	};
}

/**
 * The Stats heading's note in the paper's words: "Assign these scores: +2, +1, +1, +0, +0, -1. When
 * a debility is marked, you roll with disadvantage." The playbook's own note is worded for the
 * sheet ("Assign these scores to your stats: ...") and has no second sentence, which the sheet
 * says beside its debilities instead; paper has only this line to say it.
 */
function bookStatsNote(note) {
	const scores = parseStatArray(note);
	const first = scores ? `Assign these scores: ${scores.map(sign).join(", ")}.` : String(note ?? "").trim().replace(/([^.])$/, "$1.");
	return [first === "." ? "" : first, "When a debility is marked, you roll with disadvantage."].filter(Boolean).join(" ");
}

/**
 * What joins a possession's name to its words, as the paper sets it: "Tannery (or access to it):",
 * "Mastiffs, 2-3 followers", "A good dog, follower", and a colon before anything else
 * ("Apiary: beeswax, candles").
 */
function possessionJoin(words) {
	const plain = stripHtmlToText(words);
	if (plain.startsWith("(")) return " ";
	return /^(\d+-\d+\s+)?followers?\b/i.test(plain) ? ", " : ": ";
}

function buildPossessions(snapshot, playbook, possessionChoices) {
	const section = snapshot.inventory?.possessions;
	if (!section) return null;
	const defs = new Map((playbook?.specialPossessions?.options ?? []).map(o => [o.slug, o]));
	const items = (section.items ?? []).filter(i => !i.isCustom).map(i => {
		const def = defs.get(i.slug);
		const chosen = new Set(possessionChoices?.[i.slug] ?? []);
		const onBack = !!def?.choiceGroups?.length;
		// The uses are spent in play, so they print empty.
		const marks = i.resource ? markRow("circle", i.resource.max) : "";
		const uses = i.usesLabel ?? "Uses";
		// The list of gear a possession brings is the book's line for it. The snapshot swaps that
		// list for the granted rows it draws on the sheet, so those come from the definition; any
		// other description comes from the snapshot, which has already lifted the "(○○○ uses)" out.
		const words = printHtml(def?.grantsItems ? def.description : (i.description ?? def?.description ?? ""));
		const name = `<strong>${printHtml(i.label)}</strong>`;
		return {
			mark: markHtml("box", i.selected),
			// "Collected offerings (○○○ uses): Expend a use..." as the paper sets it. A possession
			// with a block of its own on the back page says so and keeps only its track here.
			line: onBack
				? `${name}: see back page.${marks ? ` ${escHtml(uses)}: ${marksHtml(marks)}` : ""}`
				: `${name}${marks ? ` (${marksHtml(marks)} ${escHtml(uses.toLowerCase())})` : ""}${words ? `${possessionJoin(words)}${words}` : ""}`,
			pickNote: def?.choices?.pickNote ?? "",
			choices: (def?.choices?.options ?? []).map(o => ({ marks: markHtml("box", chosen.has(o.slug), o.label), html: printHtml(o.label) })),
		};
	});
	const custom = (section.items ?? []).filter(i => i.isCustom).map(i => ({ mark: markHtml("box", true), label: i.label }));
	return { pickNote: section.pickNote ?? "", bar: barHtml("half", "Special possessions"), items, custom, blank: markHtml("box") };
}

/**
 * The Moves columns, in the paper's order: the moves anyone can start with, A to Z, each with the
 * moves that need it tucked under it; then the level 6+ moves, A to Z; then whatever else the
 * character holds that this playbook does not print (a move from another playbook, a custom one).
 */
function buildMoves(snapshot, moveDefs = []) {
	const listed = (snapshot.moves ?? []).find(c => c.key === "playbook")?.moves ?? [];
	// The sheet leaves out a move only another background gives (the Heavy's Bark an Order for
	// anyone but the Sheriff). The paper prints it for everybody, so it is put back, untaken.
	const shown = new Set(listed.map(m => m.name));
	const all = [...listed, ...(moveDefs ?? []).filter(d => !shown.has(d.name)).map(untakenMove)];
	const names = new Set(all.map(m => m.name));
	const defs = new Map((moveDefs ?? []).map(d => [d.name, d]));
	const byName = (a, b) => a.name.localeCompare(b.name);
	const parsed = all.map(m => ({ move: m, ...placement(defs.get(m.name), names), requires: requiresLine(m.requiresLabel, defs.get(m.name)) }));

	const children = new Map();
	const top = [];
	const advanced = [];
	for (const p of parsed) {
		if (p.level >= 6) advanced.push(p);
		else if (p.parent) children.set(p.parent, [...(children.get(p.parent) ?? []), p]);
		else top.push(p);
	}
	const entry = p => ({
		...moveEntry(p.move, p.requires),
		children: (children.get(p.move.name) ?? []).sort((a, b) => byName(a.move, b.move)).map(c => ({ ...moveEntry(c.move, c.requires), isChild: true })),
	});
	const sortMoves = list => list.sort((a, b) => byName(a.move, b.move)).map(entry);

	const others = (snapshot.moves ?? [])
		.filter(c => !NOT_ON_THE_SPREAD.has(c.key))
		.flatMap(c => (c.moves ?? []).filter(m => m.owned && !names.has(m.name)))
		.sort(byName)
		.map(m => moveEntry(m, requiresLine(m.requiresLabel), m.sourceLabel));

	const moves = { main: sortMoves(top), advanced: sortMoves(advanced), others };
	return { ...moves, footnote: starCrossOffs([...moves.main, ...moves.advanced]) ? CROSS_OFF_FOOTNOTE : "" };
}

/** The sentence the sheet ends a Would-be Hero's crossing-off move on, and the paper's footnote for it. */
const CROSS_OFF_NOTE = /\s*\(Replaces [^.()]+\.\s*First use crosses off [^)]*\)/i;
const CROSS_OFF_FOOTNOTE = "* The first time you use any move marked with an asterisk (*), cross off \"Would-be\" on the front page.";

/**
 * The paper marks a move whose first use crosses off "Would-be" with an asterisk and says so once,
 * under the moves; the sheet says it inside each move instead. Each such move loses the sentence
 * and is starred (move.hbs prints the asterisk after its name). Whether any was, so the footnote
 * is printed.
 */
function starCrossOffs(entries) {
	let any = false;
	for (const entry of entries.flatMap(e => [e, ...e.children])) {
		if (!CROSS_OFF_NOTE.test(entry.html)) continue;
		entry.html = entry.html.replace(CROSS_OFF_NOTE, "");
		entry.isStarred = true;
		any = true;
	}
	return any;
}

/** A move the character cannot see on their sheet, from its definition, as the snapshot would give it untaken. */
function untakenMove(def) {
	return {
		name: def.name,
		description: def.description ?? "",
		moveResults: def.moveResults ?? null,
		requiresLabel: requirementLabel(def.requirement, { replaces: def.replaces ?? null, level: def.requirement?.level ?? null }),
		owned: false,
		repeat: def.repeatMax > 1 ? { max: def.repeatMax, current: 0 } : null,
		resource: def.resource?.max > 0 ? { max: def.resource.max, current: 0, title: def.resource.title ?? null, labels: def.resource.labels ?? [] } : null,
		markOptions: def.markOptions ?? null,
	};
}

/**
 * Where a playbook move sits in the columns, from its definition's requirement: the level it
 * needs, and the one move of this playbook it hangs under. Under its parent only when that one
 * move is the whole requirement, as the paper indents Borrow Power under Spirit Tongue but lists a
 * level 6+ move with the others of its level, and an any-of (Alpha's) or a move with a further
 * condition with the moves anyone can take.
 */
function placement(def, names) {
	const req = def?.requirement ?? {};
	const level = Number(req.level) || 0;
	const [only, ...more] = req.moves ?? [];
	const alone = !level && !more.length && !(req.anyMoves ?? []).length && !req.stats && !req.marks?.move
		&& !String(req.note ?? "").trim() && !def?.replaces;
	return { level, parent: alone && names.has(only) ? only : null };
}

/**
 * A requirement label ("Danu's Grasp; level 6+") as the paper words it: "(Requires level 6+ and
 * Danu's Grasp)". The label is the sheet's, which leaves out the playbook a move is kept for, since
 * the sheet only offers it to that playbook; paper prints it ("(Requires level 2+ and the
 * Blessed)", "(Requires the Heavy)"), from the definition's `requirement.playbook`. A stat is
 * spelled out as the paper has it: "Strength +2 or higher".
 */
function requiresLine(label, def = null) {
	const parts = String(label ?? "").split(";").map(s => s.trim()).filter(Boolean)
		.map(p => p.replace(/\b(STR|DEX|INT|WIS|CON|CHA) \+(\d+)\b/g, (_m, stat, min) => `${STAT_NAMES[stat.toLowerCase()]} +${min} or higher`));
	const isLevel = p => /^level\s+\d+\+$/i.test(p);
	const playbook = String(def?.requirement?.playbook ?? "").trim().replace(/^The\s/, "the ");
	const ordered = [...parts.filter(isLevel), ...parts.filter(p => !isLevel(p)), playbook].filter(Boolean);
	// "replaces Underestimated" follows a semicolon, as the paper sets it.
	// Three or more as a list: "level 6+, Parry & Riposte, and Ambush". A move label that names two
	// moves ("Parry & Riposte, Ambush") is two items of it.
	const items = ordered.flatMap(p => (/^replaces\s/i.test(p) ? [p] : p.split(/,\s+/)));
	const listed = items.filter(p => !/^replaces\s/i.test(p));
	const replaced = items.filter(p => /^replaces\s/i.test(p));
	const list = listed.length > 2 ? `${listed.slice(0, -1).join(", ")}, and ${listed.at(-1)}` : listed.join(" and ");
	const joined = [list, ...replaced].filter(Boolean).join("; ");
	return joined ? `(Requires ${joined})` : "";
}

/**
 * One move as templates/print/partials/move.hbs draws it, with no moves tucked under it (buildMoves
 * gives a parent its `children`). Shared with the inserts that list moves.
 */
export function moveEntry(move, requires, source = "") {
	const takes = move.repeat?.max > 1 ? move.repeat.max : 1;
	const taken = move.repeat ? move.repeat.current : (move.owned ? 1 : 0);
	const track = move.resource?.max > 0 ? move.resource : null;
	// A track with a word per circle ("a few left", "out") is a line of labelled circles; any
	// other is a row of circles beside the name, as a hold is on paper.
	const labelled = isLabelledTrack(track);
	return {
		name: move.name,
		boxes: markRow("box", takes, taken),
		requires,
		source: source || "",
		subtitle: move.subtitle ?? "",
		html: moveBody(move),
		// A hold is spent in play, so its circles print empty. The options marked at a level
		// (Veteran Crew's, Beast of Legend's) are choices, and print as chosen.
		track: track && !labelled ? { label: track.title ?? "", marks: markRow("circle", track.max) } : null,
		trackLabels: labelled ? track.labels.map(l => ({ mark: markHtml("circle", false, l), label: l })) : null,
		markOptions: markOptionRows(move),
		children: [],
	};
}

/**
 * A move's options marked at a level (Veteran Crew's, Beast of Legend's), each with its boxes. A
 * move that asks for the level each was marked at ("note the level during which you marked it",
 * Potential for Greatness) prints a row per mark, each ending "(at level ___)" as the paper does.
 */
function markOptionRows(move) {
	const atLevel = /note the level/i.test(String(move.description ?? ""));
	return (move.markOptions ?? []).flatMap(o => {
		const max = o.marks ?? o.max ?? 1;
		const count = o.count ?? o.marked ?? (o.checked ? 1 : 0);
		if (!atLevel) return [{ marks: markRow("box", max, count), html: printHtml(o.label) }];
		return Array.from({ length: max }, (_, i) => ({ marks: markHtml("box", i < count, o.label), html: `${printHtml(o.label)} (at level ${BLANK_LINE})` }));
	});
}

/**
 * A move's words as the book prints them: the description as written. A move whose outcomes are
 * stored apart from its prose (Borrow Power) gets them back as the sentence the book ends on; the
 * 6- is left off, as the book leaves it to the GM.
 */
function moveBody(move) {
	// The sheet keeps Fear & Anger on its Details tab; the paper, on the back of the playbook.
	const body = printHtml(move.description).replace(/on the Details tab/g, "on back of playbook");
	const results = move.moveResults;
	if (!results || /\b(?:10\+|7\s*-\s*9)/.test(body)) return body;
	const lower = s => { const t = String(s ?? "").trim().replace(/\.$/, ""); return t.charAt(0).toLowerCase() + t.slice(1); };
	const said = [
		results.success?.value ? `<strong>on a 10+</strong>, ${escHtml(lower(results.success.value))}` : "",
		results.partial?.value ? `<strong>on a 7-9</strong>, ${escHtml(lower(results.partial.value))}` : "",
	].filter(Boolean);
	return said.length ? `${body}<p>${said.join("; ")}.</p>` : body;
}
