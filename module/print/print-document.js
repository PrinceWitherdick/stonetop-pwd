// The print document, from actors to one HTML string for the preview frame's `srcdoc`.
//
// Two halves. `printModel` is pure: gathered sheets in, the template's context out, so the tests
// render the real document for every playbook with no Foundry. The gathering (`gatherSheet`) is
// the only part that touches an actor, and it reads what the SHEET's own snapshot reads, never
// the sheet: `getData` is shaped by the open tab, edit mode and per-user flip state, and rewrites
// the sheet's render caches as it goes.

import { SYSTEM_ID } from "../system-id.js";
import { getObjectSetting } from "../settings.js";
import { capitalizeFirst } from "../utils/strings.js";
import { PRINT_PAPERS, PRINT_WRITTEN_STYLES } from "./print-options.js";
import { loadTemplates, renderTemplate } from "../utils/foundry-compat.js";
import { registerPrecompiledTemplates } from "../utils/templates.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";
import { isAddedRoundKey, resolvedIntroductions } from "../dialogs/introductions-data.js";
import { buildCharacterPages } from "./character-pages.js";
import { buildInsertPages } from "./insert-pages.js";
import { buildNpcPages, buildSteadingPages } from "./steading-pages.js";
import { buildMonsterPages } from "./monster-pages.js";
import { contentGuidelinesView } from "../actors/steading/steading-plans.js";
import { followerCardFor, followerCardMemo } from "../actors/character/follower-masters.js";
import { isShippedPlaybookSlug } from "../playbooks/playbook-catalog.js";
import { playbookIconPath } from "../utils/playbook-actors.js";
import { creatureTypeIcon, creatureTypeLabel } from "../bestiary/creature-types.js";
import { isBestiaryPlaceholderImg } from "../bestiary/monster-portrait.js";

export const PRINT_DOCUMENT_TEMPLATE = "systems/stonetop-pwd/templates/print/document.hbs";

/**
 * The print document's parts (templates/print/document.hbs), by the names it includes them under.
 * Loaded on the first print rather than with the rest at init: few sessions print, and a checkout
 * would otherwise fetch and compile all of them on every client's start. Read, with stonetop.js's
 * own map, by tests/templates/partial-registration.test.js, so keep each pair a literal on one line.
 */
export const PRINT_PARTIALS = Object.freeze({
	"stonetop.print-character-cover":     "systems/stonetop-pwd/templates/print/character-cover.hbs",
	"stonetop.print-character-back":      "systems/stonetop-pwd/templates/print/character-back.hbs",
	"stonetop.print-character-spread":    "systems/stonetop-pwd/templates/print/character-spread.hbs",
	"stonetop.print-character-stats":     "systems/stonetop-pwd/templates/print/partials/character-stats.hbs",
	"stonetop.print-character-possessions": "systems/stonetop-pwd/templates/print/partials/character-possessions.hbs",
	"stonetop.print-possessions-heading": "systems/stonetop-pwd/templates/print/partials/possessions-heading.hbs",
	"stonetop.print-character-moves":     "systems/stonetop-pwd/templates/print/partials/character-moves.hbs",
	"stonetop.print-insert":              "systems/stonetop-pwd/templates/print/insert.hbs",
	"stonetop.print-blocks":              "systems/stonetop-pwd/templates/print/partials/blocks.hbs",
	"stonetop.print-move":                "systems/stonetop-pwd/templates/print/partials/move.hbs",
	"stonetop.print-oct":                 "systems/stonetop-pwd/templates/print/partials/oct.hbs",
	"stonetop.print-tick":                "systems/stonetop-pwd/templates/print/partials/tick.hbs",
	"stonetop.print-placed":              "systems/stonetop-pwd/templates/print/partials/placed.hbs",
});

let partialsLoaded = null;
/** The parts, loaded once per session; a load that failed is tried again on the next print. */
function loadPrintPartials() {
	partialsLoaded ??= (async () => {
		// A release carries them precompiled, as stonetop.js registers the rest at init.
		registerPrecompiledTemplates(PRINT_PARTIALS);
		await loadTemplates(PRINT_PARTIALS);
	})().catch(err => { partialsLoaded = null; throw err; });
	return partialsLoaded;
}

/**
 * Every actor type the print document has pages for, and all it takes to print one: the chooser's
 * list for it (`group`, open-print.js; `listed(actor, context)` leaves an actor off it), how one is
 * read off its actor (`gather`), and its pages, either a run of its own per sheet (`pages`) or one
 * run shared by every sheet of the type, after everything else (`sharedPages`); both are handed the
 * reader's layout options (printModel's). Who may print one is print-access.js#canPrintActor. A new
 * printable type is an entry here and nowhere else.
 */
export const PRINT_KINDS = Object.freeze({
	character: {
		group: {
			key: "characters", label: "Characters", icon: "fa-user",
			row: a => ({ hint: a.system?.playbook?.name ?? "" }),
		},
		gather: gatherCharacter,
		// A character's playbook, then the inserts that tuck inside it.
		pages: sheet => [...buildCharacterPages(sheet), ...buildInsertPages(sheet)],
	},
	stonetop: {
		group: {
			key: "steading", label: "Steading", icon: "fa-house-chimney",
			row: () => ({}),
		},
		gather: gatherSteading,
		pages: buildSteadingPages,
	},
	npc: {
		group: {
			key: "people", label: "People", icon: "fa-users",
			// A follower is not offered: its character's inserts print it (printedSheets), and its
			// sidebar menu still prints it alone.
			listed: (a, { followerCard = followerCardFor } = {}) => !followerCard(a),
			row: a => ({ hint: a.system?.occupation ?? "" }),
		},
		gather: gatherNpc,
		// The people chosen share pages, a card each.
		sharedPages: buildNpcPages,
	},
	monster: {
		group: {
			key: "monsters", label: "Monsters", icon: "fa-dragon",
			row: a => ({ hint: [a.system?.organization, creatureTypeLabel(a.system?.creatureType)].filter(Boolean).map(t => capitalizeFirst(String(t))).join(", ") }),
		},
		gather: gatherMonster,
		// Their stat blocks share pages, four columns to the sheet, as Book II's Dangers.
		sharedPages: buildMonsterPages,
	},
});


/**
 * A playbook's emblem as a path the frame can load, or null to print none.
 *
 * A book playbook's is the system's own round badge (playbookIconPath), relative to the frame's
 * `<base>`, which is the system's folder. A homebrew playbook's is whatever picture its GM gave
 * it, which lives outside the system and so goes through `resolve`; core's stock icon is no
 * emblem and prints nothing.
 */
export function emblemFor(slug, img, resolve = p => p) {
	if (isShippedPlaybookSlug(slug)) return playbookIconPath(slug).replace(/^systems\/[^/]+\//, "");
	const own = String(img ?? "");
	return own && !own.startsWith("icons/svg/") ? resolve(own) : null;
}

/**
 * The sheets that get pages of their own: all of them but a follower whose character is printed
 * too. Its character's inserts already print it, from its card (insert-pages.js#buildInserts), so a
 * People card for it as well would be the same follower twice. Chosen alone, it prints as a card.
 */
export function printedSheets(sheets = []) {
	const characters = new Set(sheets.filter(s => s?.type === "character" && s.id).map(s => s.id));
	return sheets.filter(s => !(s?.type === "npc" && s.followerOf && characters.has(s.followerOf)));
}

/**
 * The template's context.
 *
 * @param {object} input
 * @param {object[]} input.sheets  gathered sheets: `{ type, name, ... }`, `type` its actor's (gatherSheet)
 * @param {string} [input.paper]     "letter" | "a4"
 * @param {string} [input.base]      the frame's `<base href>`: the system's folder, as a full URL
 * @param {string} [input.writtenStyle]  "italic" | "upright" | "bold": how what a character wrote is set
 * @param {boolean} [input.monsterArt]   print a monster's own picture under its stat block
 */
export function printModel({ sheets: chosen = [], paper, base = "", writtenStyle, monsterArt = false } = {}) {
	const sheets = printedSheets(chosen);
	const layout = { monsterArt: !!monsterArt };
	// Each sheet's pages, and each shared run, are numbered as one RUN: the fit pass keeps a run's
	// continuation pages inside it and starts the next run on a fresh sheet (print-fit-dom.js).
	const runs = sheets.map(sheet => PRINT_KINDS[sheet.type]?.pages?.(sheet, layout) ?? []);
	for (const [type, kind] of Object.entries(PRINT_KINDS)) {
		const own = sheets.filter(sheet => sheet.type === type);
		if (kind.sharedPages && own.length) runs.push(kind.sharedPages(own, layout));
	}
	const pages = runs.filter(run => run.length).flatMap((run, i) => run.map(page => ({ ...page, run: i })));
	return {
		base,
		// What a browser offers as the PDF's file name.
		title: sheets.map(s => s.name).filter(Boolean).join(", ") || "Stonetop",
		paper: PRINT_PAPERS.includes(paper) ? paper : PRINT_PAPERS[0],
		writtenStyle: PRINT_WRITTEN_STYLES.includes(writtenStyle) ? writtenStyle : PRINT_WRITTEN_STYLES[0],
		pages,
	};
}

/** A path under the Foundry server as a full URL, route prefix included: what a `srcdoc` frame can load. */
function fullUrl(path) {
	const routed = globalThis.foundry?.utils?.getRoute?.(path) ?? path;
	return new URL(routed, globalThis.document?.baseURI ?? "http://localhost/").href;
}

/**
 * The frame's `<base href>`: the system's own folder, ENDING IN A SLASH. `getRoute` takes the
 * trailing slash off, and a base without one is a file, not a folder: "styles/stonetop-print.css"
 * then resolves beside the system's folder and the pages arrive with no stylesheet at all.
 */
export function printBase(systemUrl = fullUrl(`systems/${SYSTEM_ID}`)) {
	return `${String(systemUrl).replace(/\/+$/, "")}/`;
}

/**
 * A character's Introductions answers with `who` as a NAME. The flag keeps the id of the player
 * character an answer is about (IntroductionsDialog), which on paper would print as an id; one
 * who has since left the world prints as nobody.
 */
export function namedIntroAnswers(intro, nameOf = id => globalThis.game?.actors?.get?.(id)?.name ?? "") {
	const step = record => (Array.isArray(record?.answers)
		? { ...record, answers: record.answers.map(a => ({ ...a, who: a?.who ? nameOf(a.who) : "" })) }
		: record);
	return { ...intro, step4: step(intro?.step4), step6: step(intro?.step6) };
}

/**
 * A character's Introductions flag with what the world's record holds and the flag lacks filled in:
 * a narration turn the flag has no words for (as IntroductionsDialog#_narration reads it), and an
 * answer/ask step (step4, step6) the flag has no record of at all. A world that ran its
 * introductions before players wrote their own has them only in the world setting, and the
 * dialog's harvest (_mergeActorIntoDraft) never overwrites a step the flag lacks, so there the
 * record is the only copy. A step the flag does have wins, even with no answers: that is the
 * player's own record, which the harvest copies over the world's.
 */
export function introWithRecordedAnswers(intro, recorded) {
	const own = intro?.narration ?? {};
	const narration = { ...own };
	for (const [key, text] of Object.entries(recorded ?? {})) {
		if ((/^r[123]$/.test(key) || isAddedRoundKey(key)) && typeof text === "string" && typeof own[key] !== "string") narration[key] = text;
	}
	const steps = {};
	for (const stepKey of ["step4", "step6"]) {
		const rec = recorded?.[stepKey];
		if (!intro?.[stepKey] && Array.isArray(rec?.answers)) steps[stepKey] = { answers: rec.answers, passed: !!rec.passed };
	}
	return { ...(intro ?? {}), ...steps, narration };
}

/** The world's record of one character's Introductions answers, or {} where it cannot be read. */
function recordedIntroAnswers(actorId) {
	return getObjectSetting("introductionsAnswers")[actorId] ?? {};
}

/**
 * Everything the page builders need from one actor.
 *
 * PLAYER-SAFE unless `gmDetails`: a printout is handed across the table, so the snapshot is built
 * for a player's eyes even on a GM's client (a hidden artifact's tags stay hidden).
 *
 * @param {Actor} actor
 * @param {object} [opts]
 * @param {boolean} [opts.gmDetails]  a GM asked for the GM-only details
 * @returns {Promise<object|null>} null for an actor nothing here prints
 */
export async function gatherSheet(actor, { gmDetails = false, followerCard = followerCardFor } = {}) {
	return (await PRINT_KINDS[actor?.type]?.gather(actor, { gmDetails, followerCard })) ?? null;
}

async function gatherCharacter(actor, { gmDetails = false } = {}) {
	const character = actor.typedActor;
	if (!character) return null;
	const [snapshot, playbook, moveDefs] = await Promise.all([
		character.buildSnapshot({ viewerIsGM: !!gmDetails }),
		character.playbook(),
		character.playbookMoveDefinitions(),
	]);
	// The follower cards as the Followers tab draws them, from the sheet that draws them: built
	// without rendering it, as Bath of Healing Light already reads a card's HP
	// (StonetopCharacterSheet#followerCardHp), and from this snapshot's bonuses. A sheet that cannot
	// build them costs the printout its followers' numbers, not the printout.
	let followers = [];
	try { followers = (await actor.sheet?.followerCards?.(snapshot, playbook)) ?? []; }
	catch (err) { console.warn("Stonetop | could not read the follower cards to print", err); }
	const flags = readableFlags(actor);
	return characterSheet({
		id: actor.id,
		name: actor.name,
		slug: playbook?.slug ?? actor.system?.playbook?.slug ?? null,
		snapshot,
		playbook,
		moveDefs,
		flags: { ...flags, intro: introWithRecordedAnswers(flags.intro, recordedIntroAnswers(actor.id)) },
		followers,
		invocationDef: await character.invocationSource(playbook),
	});
}

/**
 * A gathered character sheet from what was read off the actor: the one shape the page builders
 * take, assembled here for the game and for the print suites' fixtures alike
 * (tests/fakes/print-fixtures.js).
 *
 * @param {object} input
 * @param {object} input.flags  the character's readable flags (readableFlags)
 * @param {Function} [input.resolve]  an emblem path from outside the system to a URL the frame loads
 * @param {Function} [input.nameOf]   an actor id to its name (namedIntroAnswers)
 */
export function characterSheet({ id = null, name, slug, snapshot, playbook, moveDefs, flags = {}, followers = [], invocationDef = null, resolve = fullUrl, nameOf }) {
	return {
		type: "character",
		id,
		name,
		snapshot,
		playbook,
		moveDefs,
		intro: slug ? resolvedIntroductions(slug) : null,
		introFlags: namedIntroAnswers(flags.intro ?? {}, nameOf),
		possessionChoices: flags.possessions?.subChoices ?? {},
		// What a background had the player mark: the Beast-Bonded's actions, the Seeker's arcanum.
		backgroundPicks: { markedActions: flags.background?.markedActions ?? [], majorArcanum: flags.arcana?.major ?? null },
		followers,
		invocations: { def: invocationDef, selected: flags.invocations?.selected ?? [] },
		insertFlags: { animalCompanion: flags.animalCompanion, crew: flags.crew, background: flags.background, initiateDetails: flags.initiateDetails },
		emblem: slug ? emblemFor(slug, playbook?.img, resolve) : null,
	};
}

/** The steading: its own snapshot and the table's content guidelines, which the snapshot leaves to the sheet. */
async function gatherSteading(actor) {
	const steading = actor.typedActor;
	if (!steading?.buildSnapshot) return null;
	return {
		type: "stonetop",
		name: actor.name,
		snapshot: await steading.buildSnapshot(),
		contentGuidelines: contentGuidelinesView(steading._flags?.contentGuidelines),
	};
}

/**
 * One NPC. A FOLLOWER's moves are its player's to read and print with it; any other NPC's moves
 * are the GM's, and so is what the GM wrote about them. Both wait for `gmDetails`.
 */
function gatherNpc(actor, { gmDetails = false, followerCard = followerCardFor } = {}) {
	const system = actor.system?.toObject?.() ?? actor.system ?? {};
	const card = followerCard(actor);
	const follower = !!card;
	return {
		type: "npc",
		name: actor.name,
		system,
		follower,
		// Whose follower, so a print that has their character too leaves this card out (printedSheets).
		followerOf: card?.character?.id ?? null,
		moves: follower || gmDetails ? actor.items.filter(i => i.type === "npcMove").map(i => i.name) : [],
		private: !!gmDetails,
	};
}

/**
 * One monster's stat block. Nothing on a monster's sheet is kept from whoever can open it, so
 * nothing here waits for `gmDetails`.
 *
 * Its Armor is the stat block's own: a move that raised it for the moment ("Withdraw into its
 * shell (Armor 5)", StonetopMonsterSheet's armor boost) keeps the Armor it raised from on its flag.
 *
 * Its picture is gathered whether or not the reader prints pictures, so the window's checkbox only
 * renders again. Only a picture of its own: the creature-type mark it shows without one already
 * heads the stat block.
 */
function gatherMonster(actor) {
	const system = actor.system?.toObject?.() ?? actor.system ?? {};
	const moves = actor.items.filter(i => i.type === "monsterMove");
	const boost = actor.flags?.[SYSTEM_ID]?.armorBoost;
	const boosted = boost?.moveId && moves.some(m => m.id === boost.moveId) && Number.isFinite(Number(boost.baseValue));
	return {
		type: "monster",
		name: actor.name,
		system,
		armor: boosted ? Number(boost.baseValue) : system.attributes?.armor?.value ?? 0,
		moves: moves.map(m => m.name),
		icon: creatureTypeIcon(system.creatureType)?.replace(/^systems\/[^/]+\//, "") ?? null,
		art: hasMonsterArt(actor) ? fullUrl(actor.img) : null,
	};
}

/** Whether a monster has a picture of its own, and not a creature type's mark or core's stock image. */
export function hasMonsterArt(actor) {
	return actor?.type === "monster" && !isBestiaryPlaceholderImg(actor.img);
}

/**
 * Every printable sheet among `actors`, gathered. Only `gmDetails` changes what is gathered, so a
 * caller that changes the paper, the written style or the monster pictures keeps these and renders
 * them again.
 *
 * @param {Actor[]} actors
 * @param {object} [opts]
 * @param {boolean} [opts.gmDetails]
 * @returns {Promise<object[]>}
 */
export async function gatherSheets(actors, { gmDetails = false } = {}) {
	const sheets = [];
	// One walk of the world's characters for every NPC's "is a follower" (followerCardMemo).
	const followerCard = followerCardMemo();
	// One at a time: a snapshot walks the packs, and a table's worth at once is a stall.
	for (const actor of actors ?? []) {
		const sheet = await gatherSheet(actor, { gmDetails, followerCard });
		if (sheet) sheets.push(sheet);
	}
	return sheets;
}

/**
 * The print document for gathered `sheets` (gatherSheets), as HTML.
 *
 * @param {object[]} sheets
 * @param {object} [opts]
 * @param {string} [opts.paper]
 * @param {string} [opts.writtenStyle]
 * @param {boolean} [opts.monsterArt]
 * @returns {Promise<string>}
 */
export async function renderPrintDocument(sheets, { paper, writtenStyle, monsterArt } = {}) {
	await loadPrintPartials();
	return renderTemplate(PRINT_DOCUMENT_TEMPLATE, printModel({ sheets, paper, writtenStyle, monsterArt, base: printBase() }));
}
