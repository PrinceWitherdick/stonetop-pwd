// The print document, from actors to one HTML string for the preview frame's `srcdoc`.
//
// Two halves. `printModel` is pure: gathered sheets in, the template's context out, so the tests
// render the real document for every playbook with no Foundry. The gathering (`gatherSheet`) is
// the only part that touches an actor, and it reads what the SHEET's own snapshot reads, never
// the sheet: `getData` is shaped by the open tab, edit mode and per-user flip state, and rewrites
// the sheet's render caches as it goes.

import { ARCANA_PACK, ITEM_FLAG_SCOPE, SYSTEM_ID } from "../system-id.js";
import { getObjectSetting } from "../settings.js";
import { capitalizeFirst, stripHtmlToText } from "../utils/strings.js";
import { PRINT_PAPERS, PRINT_WRITTEN_STYLES } from "./print-options.js";
import { loadTemplates, renderTemplate } from "../utils/foundry-compat.js";
import { registerPrecompiledTemplates } from "../utils/templates.js";
import { readableFlags } from "../actors/character/StonetopFlags.js";
import { isAddedRoundKey, resolvedIntroductions } from "../dialogs/introductions-data.js";
import { buildCharacterPages } from "./character-pages.js";
import { buildInsertPages } from "./insert-pages.js";
import { buildNpcPages, buildSteadingPages, isStonetop, steadingName } from "./steading-pages.js";
import { villageMapUrl } from "./village-map.js";
import { buildMonsterPages } from "./monster-pages.js";
import { contentGuidelinesView } from "../actors/steading/steading-plans.js";
import { followerCardFor, followerCardMemo } from "../actors/character/follower-masters.js";
import { isShippedPlaybookSlug } from "../playbooks/playbook-catalog.js";
import { playbookIconPath } from "../utils/playbook-actors.js";
import { creatureTypeIcon, creatureTypeLabel } from "../bestiary/creature-types.js";
import { isBestiaryPlaceholderImg } from "../bestiary/monster-portrait.js";
import { arcanumCard, buildCardPages, treasureCard } from "./card-pages.js";
import { isArcanumData } from "../item/createArcanum.js";
import { arcanumCardImg, isMajorArcanumItem } from "../arcana-icons.js";
import { heldArcanaToPrint, viewerHeldArcana } from "../item/arcanum-access.js";
import { buildItemReadout, isGearItem } from "../item/item-readout.js";
import { readInventoryItemData } from "../utils/inventory-item-data.js";
import { ensurePackIndex } from "../utils/pack-index.js";
import { localize } from "../utils/i18n.js";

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
	"stonetop.print-cards":               "systems/stonetop-pwd/templates/print/partials/cards.hbs",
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
 * Every kind of document the print document has pages for, and all it takes to print one.
 *
 * An actor kind is keyed by its actor type. An ITEM kind says so (`item: true`) and says which
 * items it is (`matches`), since every arcanum and treasure is a `move` Item. Each has the
 * chooser's list for it (`group`, open-print.js: `listed(actor, context)` leaves an actor off it,
 * and an item kind lists its own `rows`), how one is read (`gather`), who may print one beyond
 * whoever can open it (`may`, print-access.js#canPrint), and its pages: a run of its own per sheet
 * (`pages`), one run shared by every sheet of the kind, after everything else (`sharedPages`), or
 * a `card` in the one run of cards every card kind shares (card-pages.js). Each is handed the
 * reader's layout options (printModel's). A new printable kind is an entry here and nowhere else.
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
	arcanum: {
		item: true,
		matches: isArcanumData,
		group: { key: "arcana", label: "Arcana", icon: "fa-hand-sparkles", rows: arcanaRows },
		gather: gatherArcanum,
		may: mayPrintArcanum,
		card: arcanumCard,
	},
	treasure: {
		item: true,
		matches: isTreasureItem,
		group: { key: "treasures", label: "Treasures", icon: "fa-gem", rows: treasureRows },
		gather: gatherTreasure,
		card: treasureCard,
	},
});

/**
 * Which PRINT_KINDS entry a document is, or null for one nothing here prints. An Item is asked of
 * the item kinds alone, and anything else of the actor kinds by its type, so an Item of a type an
 * actor kind shares a name with is never taken for one.
 *
 * @param {Actor|Item|null} doc
 * @returns {string|null}
 */
export function printKindOf(doc) {
	if (!doc) return null;
	const isItem = doc.documentName === "Item";
	for (const [key, kind] of Object.entries(PRINT_KINDS)) {
		if (!!kind.item !== isItem) continue;
		if (isItem ? kind.matches(doc) : doc.type === key) return key;
	}
	return null;
}

/** A Book II treasure, or a world's own: carried gear the GM marked as treasure. */
function isTreasureItem(item) {
	return isGearItem(item) && readInventoryItemData(item).isTreasure;
}

/** A row of the chooser for an item: its UUID, as a world item's or a compendium entry's is the same kind of id. */
const itemRow = (item, hint = "") => ({ id: item.uuid, name: item.name, img: item.img ?? "", hint });

/** Whether `doc` lives in a compendium rather than the world. */
const inPack = doc => !!doc?.pack;

/** An arcanum's slug, on its Item or its pack index entry. */
const slugOf = doc => doc?.flags?.[ITEM_FLAG_SCOPE]?.slug;

/** A path under the system's folder, relative to the frame's `<base>` (printBase), which is that folder. */
const framePath = path => path.replace(/^systems\/[^/]+\//, "");

/**
 * An arcanum: a GM may print any; a player, the cards their characters have in hand
 * (viewerHeldArcana) and a world card they wrote (OWNER). A card prints whole, back included, so
 * "can open it" is not enough: every homebrew card is shared at Observer for sheets to resolve
 * it, drafts and all. The shipped pack is hidden from players (system.json) besides.
 */
function mayPrintArcanum(item, user, held = null) {
	if (user?.isGM) return true;
	if (!inPack(item) && item.testUserPermission?.(user, "OWNER")) return true;
	return (held ?? viewerHeldArcana(user)).has(slugOf(item));
}

/** The chooser's Arcana: the shipped cards, then a world's own, each once and as mayPrintArcanum allows. */
async function arcanaRows({ user = globalThis.game?.user } = {}) {
	const slugField = `flags.${ITEM_FLAG_SCOPE}.slug`;
	const majorField = `flags.${ITEM_FLAG_SCOPE}.major`;
	const held = user?.isGM ? null : viewerHeldArcana(user);
	const rows = new Map();
	const hint = entry => (isMajorArcanumItem({ slug: slugOf(entry), major: entry.flags?.[ITEM_FLAG_SCOPE]?.major }) ? "Major arcanum" : "Minor arcanum");
	const pack = await ensurePackIndex(ARCANA_PACK, [slugField, majorField]);
	for (const entry of pack?.index ?? []) {
		const slug = slugOf(entry);
		if (!slug || rows.has(slug) || (held && !held.has(slug))) continue;
		rows.set(slug, { ...itemRow({ ...entry, uuid: entry.uuid ?? `Compendium.${ARCANA_PACK}.Item.${entry._id}` }), hint: hint(entry) });
	}
	for (const item of globalThis.game?.items ?? []) {
		const slug = slugOf(item);
		if (!isArcanumData(item) || !slug || rows.has(slug) || !mayPrintArcanum(item, user, held)) continue;
		rows.set(slug, itemRow(item, hint(item)));
	}
	return [...rows.values()];
}

/** The chooser's Treasures: the world's that this user can open, each with the folder it is filed under. */
function treasureRows({ user = globalThis.game?.user } = {}) {
	return [...(globalThis.game?.items ?? [])]
		.filter(item => isTreasureItem(item) && item.testUserPermission?.(user, "OBSERVER"))
		.map(item => itemRow(item, item.folder?.name ?? ""));
}


/**
 * A playbook's emblem as a path the frame can load, or null to print none.
 *
 * A book playbook's is the system's own round badge (playbookIconPath), relative to the frame's
 * `<base>`, which is the system's folder. A homebrew playbook's is whatever picture its GM gave
 * it, which lives outside the system and so goes through `resolve`; core's stock icon is no
 * emblem and prints nothing.
 */
export function emblemFor(slug, img, resolve = p => p) {
	if (isShippedPlaybookSlug(slug)) return framePath(playbookIconPath(slug));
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
 * @param {boolean} [input.arcanaArt]    head a major arcanum's card with its art (on unless turned off)
 */
export function printModel({ sheets: chosen = [], paper, base = "", writtenStyle, monsterArt = false, arcanaArt = true } = {}) {
	const sheets = printedSheets(chosen);
	const layout = { monsterArt: !!monsterArt, arcanaArt: !!arcanaArt };
	// Each sheet's pages, and each shared run, are numbered as one RUN: the fit pass keeps a run's
	// continuation pages inside it and starts the next run on a fresh sheet (print-fit-dom.js).
	const runs = sheets.map(sheet => PRINT_KINDS[sheet.type]?.pages?.(sheet, layout) ?? []);
	for (const [type, kind] of Object.entries(PRINT_KINDS)) {
		const own = sheets.filter(sheet => sheet.type === type);
		if (kind.sharedPages && own.length) runs.push(kind.sharedPages(own, layout));
	}
	// Every card shares one run, last: arcana and treasures pack onto the same sheets of slots.
	runs.push(buildCardPages(sheets.flatMap(sheet => PRINT_KINDS[sheet.type]?.card?.(sheet, layout) ?? [])));
	const pages = runs.filter(run => run.length).flatMap((run, i) => run.map(page => ({ ...page, run: i })));
	return {
		base,
		// What a browser offers as the PDF's file name: what was chosen, not the cards a character brought.
		title: sheets.filter(s => !s.held).map(s => s.name).filter(Boolean).join(", ") || "Stonetop",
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
 * Everything the page builders need from one actor or item.
 *
 * WHOLE, for whoever prints it (the user's call: "nothing should be hidden when printed"): a
 * hidden artifact's tags and lore, an arcanum's back, what the GM wrote about an NPC. Who may print
 * what is print-access.js#canPrint's to say, and that is where "theirs" is kept.
 *
 * @param {Actor|Item} doc
 * @returns {Promise<object|null>} null for a document nothing here prints
 */
export async function gatherSheet(doc, { followerCard = followerCardFor } = {}) {
	return (await PRINT_KINDS[printKindOf(doc)]?.gather(doc, { followerCard })) ?? null;
}

async function gatherCharacter(actor) {
	const character = actor.typedActor;
	if (!character) return null;
	const [snapshot, playbook, moveDefs] = await Promise.all([
		// As a GM's sheet builds it: a hidden artifact's tags are concealed from anyone else.
		character.buildSnapshot({ viewerIsGM: true }),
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

/**
 * The steading: its own snapshot, the table's content guidelines, which the snapshot leaves to the
 * sheet, and for Stonetop the drawing of the village from the world's Book I, when it has one.
 */
async function gatherSteading(actor) {
	const steading = actor.typedActor;
	if (!steading?.buildSnapshot) return null;
	// The drawing is read from the PDF while the snapshot is built: neither waits on the other.
	const [snapshot, villageMap] = await Promise.all([steading.buildSnapshot(), isStonetop(steadingName(actor.name)) ? villageMapUrl() : null]);
	return {
		type: "stonetop",
		name: actor.name,
		snapshot,
		contentGuidelines: contentGuidelinesView(steading._flags?.contentGuidelines),
		villageMap,
	};
}

/** One NPC: its moves and what the GM wrote about them included. */
function gatherNpc(actor, { followerCard = followerCardFor } = {}) {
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
		moves: actor.items.filter(i => i.type === "npcMove").map(i => i.name),
	};
}

/**
 * One monster's stat block. Nothing on a monster's sheet is kept from whoever can open it, so
 * nothing here differs for a GM.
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
	const icon = creatureTypeIcon(system.creatureType);
	return {
		type: "monster",
		name: actor.name,
		system,
		armor: boosted ? Number(boost.baseValue) : system.attributes?.armor?.value ?? 0,
		moves: moves.map(m => m.name),
		icon: icon ? framePath(icon) : null,
		art: hasMonsterArt(actor) ? fullUrl(actor.img) : null,
	};
}

/**
 * One arcanum card: its front, and its back whether or not anyone has earned it (the user's call:
 * the GM hands the back over only once it is).
 *
 * A major's art heads its front, as on its item sheet (arcanumCardImg): the system's own mark
 * relative to the frame's base, or a homebrew card's own picture as a full URL.
 */
async function gatherArcanum(item) {
	const flags = item.flags?.[ITEM_FLAG_SCOPE] ?? {};
	const back = flags.back ?? {};
	const hasBack = !!(back.title || stripHtmlToText(back.description ?? "") || back.move);
	const art = arcanumCardImg({ slug: flags.slug, major: flags.major, img: item.img });
	return {
		type: "arcanum",
		name: item.name,
		front: flags.front ?? {},
		back: hasBack ? back : null,
		icon: !art ? "" : art.startsWith(`systems/${SYSTEM_ID}/`) ? framePath(art) : fullUrl(art),
	};
}

/**
 * One treasure card, from what its own item sheet reads (item-readout.js#buildItemReadout), as a
 * GM reads it: an unidentified artifact's lore included, and marked as not yet identified.
 */
function gatherTreasure(item) {
	const readout = buildItemReadout(item, { viewerIsGM: true });
	const art = readout.artifact ?? {};
	const concealed = art.concealed ? localize(art.loreOwed ? "stonetop.artifact.chipPartial" : "stonetop.artifact.chipUnknown") : "";
	return { type: "treasure", name: item.name, readout, concealed };
}

/** Whether a monster has a picture of its own, and not a creature type's mark or core's stock image. */
export function hasMonsterArt(actor) {
	return actor?.type === "monster" && !isBestiaryPlaceholderImg(actor.img);
}

/**
 * An arcanum's card by its slug, resolved as a character's sheet resolves it
 * (FoundryArcanaRepository): the shipped card first, then a world's own. Null for one in neither.
 */
async function arcanumItemBySlug(slug) {
	const pack = await ensurePackIndex(ARCANA_PACK, [`flags.${ITEM_FLAG_SCOPE}.slug`]);
	const entry = [...(pack?.index ?? [])].find(e => slugOf(e) === slug);
	if (entry) return pack.getDocument(entry._id);
	return [...(globalThis.game?.items ?? [])].find(item => isArcanumData(item) && slugOf(item) === slug) ?? null;
}

/**
 * Every printable sheet among `docs`, gathered whole (gatherSheet). A caller that changes the
 * paper, the written style or the monster or arcana pictures keeps these and renders them again.
 *
 * A character brings the arcana it holds (heldArcanaToPrint), as cards after everything chosen,
 * each once however many ask for it. Whoever may print the character may print them. They are
 * `held`, so they stay out of the PDF's title (printModel).
 *
 * @param {Array<Actor|Item>} docs
 * @param {object} [opts]
 * @param {Function} [opts.arcanumItem]  a slug to its card's Item (arcanumItemBySlug)
 * @returns {Promise<object[]>}
 */
export async function gatherSheets(docs, { arcanumItem = arcanumItemBySlug } = {}) {
	const sheets = [];
	// One walk of the world's characters for every NPC's "is a follower" (followerCardMemo).
	const followerCard = followerCardMemo();
	const chosen = [...(docs ?? [])];
	// A card chosen on its own prints once, where it was chosen.
	const carded = new Set(chosen.filter(doc => printKindOf(doc) === "arcanum").map(slugOf).filter(Boolean));
	const held = [];
	// One at a time: a snapshot walks the packs, and a table's worth at once is a stall.
	for (const doc of chosen) {
		const sheet = await gatherSheet(doc, { followerCard });
		if (!sheet) continue;
		sheets.push(sheet);
		if (sheet.type !== "character") continue;
		for (const slug of heldArcanaToPrint(doc)) {
			if (!carded.has(slug)) held.push(slug);
			carded.add(slug);
		}
	}
	// The cards are read all at once (each a server round trip when uncached), and kept in order.
	const cards = await Promise.all(held.map(async slug => {
		// A card that cannot be read costs the printout that card, not the printout.
		try {
			const item = await arcanumItem(slug);
			return item && await gatherSheet(item, { followerCard });
		} catch (err) {
			console.warn(`Stonetop | could not read the arcanum ${slug} to print`, err);
			return null;
		}
	}));
	for (const sheet of cards) if (sheet) sheets.push({ ...sheet, held: true });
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
 * @param {boolean} [opts.arcanaArt]
 * @returns {Promise<string>}
 */
export async function renderPrintDocument(sheets, { paper, writtenStyle, monsterArt, arcanaArt } = {}) {
	await loadPrintPartials();
	return renderTemplate(PRINT_DOCUMENT_TEMPLATE, printModel({ sheets, paper, writtenStyle, monsterArt, arcanaArt, base: printBase() }));
}

/**
 * Whether any gathered sheet is an arcanum card with art to head it (gatherArcanum's `icon`). Asked
 * of the gathered sheets rather than the chosen documents: a character brings its held cards only
 * once gathered (gatherSheets).
 */
export function hasArcanaArt(sheets = []) {
	return sheets.some(sheet => sheet?.type === "arcanum" && !!sheet.icon);
}
