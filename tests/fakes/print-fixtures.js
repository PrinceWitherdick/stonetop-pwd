// Print documents built outside Foundry, for the print suites (tests/print/) and for the
// headless-browser check, which loads the same HTML these return.
//
// A sheet here is gathered the way module/print/print-document.js#gatherSheet gathers one in a
// world: a real StonetopCharacter over the pack source (LiveCharacter.js), its snapshot built for
// a player's eyes, and the playbook as the real accessor over the pack's own Item. The document
// is then the shipped template with the shipped partials, so what a suite reads is what a
// printout would say.

import { buildLiveCharacter } from "./LiveCharacter.js";
import { PLAYBOOKS, loadInventoryPackDocs, loadPlaybookPackDocs } from "./sourcePack.js";
import { systemHandlebars } from "./hbs.js";
import { readRepo } from "./css.js";
import { StonetopPlaybook } from "../../module/item/StonetopPlaybook.js";
import { composeInstinct } from "../../module/utils/strings.js";
import { characterSheet, printModel } from "../../module/print/print-document.js";
import { outfitItemsFromEntries } from "../../module/actors/character/repositories/FoundryOutfitItemRepository.js";
import { FakeInventoryRepository } from "./FakeInventoryRepository.js";

const PACK_DOCS = new Map(loadPlaybookPackDocs().map(doc => [doc.system?.slug, doc]));

/** The gear catalog from the pack's own source, shaped as the game's repository shapes it. */
const OUTFIT = outfitItemsFromEntries(loadInventoryPackDocs());

/** A book playbook as the game hands it out: the accessor over the pack's own Item. */
export function packPlaybook(slug) {
	const doc = PACK_DOCS.get(slug);
	return doc ? new StonetopPlaybook(doc) : null;
}

/**
 * The flags of a character who has been through creation: the first background, instinct,
 * appearance and origin, a name from that origin, two special possessions and one answer to an
 * Introductions question. Enough to put a tick in every kind of box the cover and spread print.
 */
export function playedFlags(slug) {
	const pb = packPlaybook(slug);
	if (!pb) return {};
	const instinct = pb.instincts[0];
	const sp = pb.specialPossessions;
	const picks = (sp?.options ?? []).filter(o => !(sp.preselected ?? []).includes(o.slug) && !o.grantOnly).slice(0, 2);
	return {
		"background.selected": pb.backgrounds[0]?.slug ?? "",
		"instinct.selected": instinct ? composeInstinct(instinct.word, instinct.description) : "",
		"appearance.selected": Object.fromEntries(pb.appearance.map((line, i) => [i, line[0]])),
		"origin.selected": pb.origin[0]?.region ?? "",
		"possessions.selected": [...(sp?.preselected ?? []), ...picks.map(o => o.slug)],
		"intro.narration": { r1: "Tall, and always muddy to the knees." },
		"intro.step4": { answers: [{ q: 1, who: "Rhiannon", a: "since we were children" }] },
	};
}

/**
 * One gathered sheet for a book playbook.
 *
 * @param {string} slug
 * @param {object} [opts]
 * @param {boolean} [opts.played]  seed playedFlags; a blank character otherwise
 * @param {object} [opts.flags]    more flags, over the seeded ones
 * @param {object[]} [opts.items]  more embedded items
 * @param {boolean} [opts.viewerIsGM]
 * @param {object[]} [opts.followers]  follower cards, as StonetopCharacterSheet#followerCards gives them
 */
export async function gatherLiveSheet(slug, { played = true, flags = {}, items = [], viewerIsGM = false, followers = [] } = {}) {
	const pb = PLAYBOOKS.find(p => p.slug === slug);
	if (!pb) throw new Error(`No book playbook "${slug}"`);
	const playbook = packPlaybook(slug);
	const seeded = { ...(played ? playedFlags(slug) : {}), ...flags };
	const { char, actor } = buildLiveCharacter({ slug, name: pb.name, flags: seeded, items, inventory: new FakeInventoryRepository(OUTFIT) });
	// A played character is called by a name from their origin, which ticks nothing but prints.
	if (played) actor.name = playbook?.origin?.[0]?.names?.[0] ?? pb.name;
	const snapshot = await char.buildSnapshot({ viewerIsGM });
	// The test repository's cut-down playbook (data/playbooks.json) leaves the Crew and Animal
	// Companion inserts off; the game's own hands them over with the playbook.
	snapshot.crewDef ??= playbook?.crew ?? null;
	snapshot.companionDef ??= playbook?.animalCompanion ?? null;
	return characterSheet({
		name: actor.name,
		slug,
		snapshot,
		playbook,
		moveDefs: await char.playbookMoveDefinitions(),
		flags: actor.flags["stonetop-pwd"] ?? {},
		followers,
		invocationDef: playbook?.invocations ?? null,
		resolve: p => p,
		// The seeded answers name their NPC outright, where the game keeps an actor's id.
		nameOf: who => who,
	});
}

let documentTemplate = null;
/** The print document for gathered sheets, rendered with the shipped templates. */
export function renderPrintHtml(sheets, { paper = "letter", base = "/systems/stonetop-pwd/", writtenStyle, monsterArt } = {}) {
	documentTemplate ??= systemHandlebars().compile(readRepo("templates/print/document.hbs"));
	return documentTemplate(printModel({ sheets, paper, base, writtenStyle, monsterArt }));
}

// What the print suites read blocks with.

/** Every block, boxes and entries opened up. */
export const walk = blocks => blocks.flatMap(b => [b, ...walk(b.blocks ?? [])]);
/** Print markup as the words a reader sees: tags dropped, the escapes the builders write decoded, spaces squeezed. */
export const text = html => String(html ?? "").replace(/<[^>]*>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** Whether markup holds a ticked mark: a checked box, a filled diamond or a filled circle. */
export const ticked = html => /checkbox-checked\.svg|diamond_selected\.svg|fill="currentColor"/.test(String(html));

export { PLAYBOOKS };
