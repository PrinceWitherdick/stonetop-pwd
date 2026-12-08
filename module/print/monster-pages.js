// MONSTERS as printed pages: the GM's reference sheet for a fight.
//
// Each stat block is set as Book II sets one under "Dangers" (e.g. Crinwin, p.61): the creature's
// type mark beside its name, its tags in italics beneath, then HP and Armor, Damage, Special
// qualities, Instinct and its moves behind arrows, with the creature's own words after. Every
// monster chosen shares one run of pages, four columns to the sheet, as the NPC cards do.
//
// The numbers are the book's: HP is the stat block's most, not what a token is at, because the
// page is a reference and every token of a horde has its own.
//
// PURE: gathered monsters in (print-document.js#gatherMonster), blocks out (print-blocks.js).

import { markHtml, printHtml, printText } from "./print-text.js";
import { entry, note, page, prose, ticks } from "./print-blocks.js";
import { capitalizeFirst, escHtml, stripHtmlToText } from "../utils/strings.js";
import { monsterDisplayTags, normalizeMonsterTag } from "../data/monster-tags.js";

/**
 * The tags line: organization, size, then the rest as the monster sheet lists them
 * (monster-tags.js#monsterDisplayTags), each once. The stored tags usually repeat the first two
 * ("horde, small, hoarder"), which that rule drops from the rest.
 */
export function dangerTags(system = {}) {
	const lead = [system.organization, system.size].map(t => String(t ?? "").trim()).filter(Boolean);
	const seen = new Set();
	const rest = monsterDisplayTags(system).filter(t => !seen.has(normalizeMonsterTag(t)) && seen.add(normalizeMonsterTag(t)));
	const all = [...lead, ...rest];
	// The book starts the line with a capital: "horde" heads the tags as "Horde".
	if (all.length) all[0] = capitalizeFirst(all[0]);
	return all;
}

/**
 * Words with the book's italic tags: inside each "(...)", a part that is one word ("hand",
 * "messy") is a tag and goes italic; one with a figure or a space ("1 piercing", "ignores armor")
 * stays upright, as Book II prints them.
 */
export function withItalicTags(text) {
	return escHtml(String(text ?? "")).replace(/\(([^()]*)\)/g, (_all, inner) => `(${inner.split(",").map(part => {
		const word = part.trim();
		return /^\+?[\p{L}-]+$/u.test(word) ? part.replace(word, `<em>${word}</em>`) : part;
	}).join(",")})`);
}

/**
 * Special qualities, on the line their label starts when they are only sentences (most are one),
 * or under it when they hold a list (the Judge of Aratis's three temperaments).
 */
function qualities(html) {
	const clean = printHtml(html ?? "");
	if (!stripHtmlToText(clean)) return null;
	if (/<(ul|ol|table)\b/i.test(clean)) return [note("<strong>Special qualities</strong>"), prose(clean)];
	const paragraphs = clean.split(/<\/p>\s*<p>/i).map(p => p.replace(/<\/?p>/gi, "").trim()).filter(Boolean);
	// One quality is one paragraph of one clause; a semicolon or a second sentence makes two.
	const one = paragraphs.length === 1 && !/;|[.!?]\s+(?=\p{Lu})/u.test(stripHtmlToText(paragraphs[0]));
	const label = one ? "Special quality" : "Special qualities";
	return note(`<strong>${label}</strong> ${paragraphs.join("; ")}`);
}

/** The creature's own words, set a line under its stat block as the book's are. */
const description = html => ({ ...prose(html), description: true });

/** The book's arrow before a move, seated on the move's own words. */
const move = name => ({ marks: markHtml("arrow", false, name), html: withItalicTags(name) });

/**
 * One stat block.
 *
 * @param {object} monster
 * @param {string} monster.name
 * @param {object} monster.system  the actor's system data
 * @param {number|null} monster.armor  its Armor without a move's boost
 * @param {string[]} monster.moves  its moves' names, in the stat block's order
 * @param {string|null} monster.icon  its creature type's mark, relative to the frame's base
 * @param {string|null} [monster.art]  its own picture as a full URL, or null for none
 * @param {boolean} [monsterArt]  the reader asked for pictures (the print window's checkbox)
 */
function dangerCard({ name, system = {}, armor, moves = [], icon, art }, monsterArt = false) {
	const a = system.attributes ?? {};
	const tags = dangerTags(system);
	const armorSource = a.armor?.source ? ` (${printText(a.armor.source)})` : "";
	const damage = String(a.damage?.value || a.damage?.rollFormula || "").trim();
	const instinct = String(a.instinct?.value ?? "").trim();
	return entry([
		{ isDanger: true, icon: icon ?? "", html: printText(name), tags: tags.map(t => `<em>${escHtml(t)}</em>`).join(", ") },
		note(`<strong>HP</strong> ${escHtml(String(a.hp?.max ?? 0))}; <strong>Armor</strong> ${escHtml(String(armor ?? a.armor?.value ?? 0))}${armorSource}`),
		damage ? note(`<strong>Damage</strong> ${withItalicTags(damage)}`) : null,
		qualities(system.qualities),
		instinct ? note(`<strong>Instinct</strong> ${printText(instinct)}`) : null,
		moves.length ? ticks(moves.map(move), { arrows: true }) : null,
		system.concept ? description(`<p>${printText(system.concept)}</p>`) : null,
		system.notes ? description(system.notes) : null,
		// Last, under the words: the stat block stays one tight run of lines, as the book's does.
		monsterArt && art ? { isPicture: true, src: art, alt: name } : null,
	], { danger: true });
}

/**
 * Every chosen monster on one run of pages. No "Dangers" heading over them: the GM chose them, and
 * a stat block heads itself with its name and mark.
 *
 * @param {object[]} monsters
 * @param {object} [opts]
 * @param {boolean} [opts.monsterArt]  print each monster's own picture, where it has one (printModel's layout)
 */
export function buildMonsterPages(monsters = [], { monsterArt = false } = {}) {
	if (!monsters.length) return [];
	return [page(monsters.length === 1 ? monsters[0].name : "Dangers", "Dangers", monsters.map(m => dangerCard(m, monsterArt)))];
}
