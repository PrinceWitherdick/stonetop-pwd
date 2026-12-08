// The STEADING playbook and the people of the world as printed pages.
//
// The steading follows the playkit's "Playbook - Steading" (spreads), page for page, as three
// sheets (its last two pages, the maps, are illustrations and are not drawn):
//   1. the front (its frames, title and Fortunes and Surplus arches are the book's own art; the
//      drawing of the village over Places of interest is rendered from the GM's own Book I,
//      village-map.js) and Content beside the first of the Steading improvements;
//   2. More steading improvements, then Other improvements (six blank slots, the GM's own first)
//      beside Assets with the Silver and Gold purses;
//   3. Residents with the book's NAMES and NPC traits, and Notable neighbors by region.
// Each is a PLACED page: the book's frame art where the book has it, and named panels at the
// book's own coordinates (styles/stonetop-print.css, "The steading"), each panel a flow of blocks
// (print-blocks.js) the fit pass measures. The improvements are one list poured from page to page
// (print-fit-dom.js#pourChains).
//
// NPCs have no form in the books. Each prints as the book's blank Follower block (p.147) would be
// filled for them, several to a page.
//
// PURE. A person's row in the steading's tables is the book's columns; their card says everything.

import { markHtml, printHtml, printText } from "./print-text.js";
import { BLANK_LINE, BLANK_ROW, blankRows, bulletList, entry, flat, heading, loyaltyNote, markedProse, note, page, prose, sub, table, tick, ticks, writtenHtml } from "./print-blocks.js";
import { steadingArt } from "./print-ornaments.js";
import { capitalizeFirst, escHtml, sign } from "../utils/strings.js";
import { TRAITS } from "../data/steading-members.js";
import { DEBILITIES } from "../actors/steading/steading-debilities.js";
import { STEADING_SIZES } from "../utils/improvement-def.js";
import { CONTENT_LISTS, CONTENT_RULES, NEIGHBOR_REGIONS, RESIDENT_NAMES, RESIDENT_OCCUPATIONS } from "../data/steading-print-text.js";

/**
 * A placed page: the book's frame art, then panels of blocks, each a flow at the book's place, and
 * marks (`{ name, html }`) set over the art at the book's place, outside any flow.
 */
const placed = (owner, layout, panels, art = [], marks = []) => ({
	kind: "placed", owner,
	placed: { layout, art, marks, panels: panels.filter(Boolean).map(p => ({ ...p, blocks: flat(p.blocks) })) },
});
const panel = (name, blocks, opts = {}) => ({ name, blocks, ...opts });
const img = (name, cls = name) => ({ name: cls, src: steadingArt(name) });
/** The steading's own bars, cut for the widths its pages head (assets/print/steading/). */
const bar = width => `<img class="stonetop-print-bar" src="${steadingArt(`bar-${width}`)}" alt="">`;
/** A heading inside one of the book's frames: no bar, no rule; the frame is both. */
const boxed = (text, aside = "") => heading(text, aside, { bar: "", boxed: true });
/** A page's own heading, under the steading's bar for its width, in the book's 16pt. */
const titled = (text, aside, width) => heading(text, aside, { bar: bar(width), big: true });

/** A -1 to +3 track as the playbook prints one, the steading's own value ticked. */
function scale(value, words = {}) {
	return ticks([-1, 0, 1, 2, 3].map(n => ({
		marks: markHtml("box", Number(value) === n),
		html: `${sign(n)}${words[n] ? ` <em>${escHtml(words[n])}</em>` : ""}`,
	})));
}

/** A written list: what the steading has, then lines to add to. */
function written(rows, blanks = 3) {
	const named = (rows ?? []).filter(r => r?.name);
	return ticks([
		...named.map(r => ({ marks: markHtml("spiral"), html: printText(r.name) })),
		...blankRows(blanks, markHtml("spiral")),
	]);
}

// The playbook's own words beside each size (Playbook - Steading, front page), keyed by the ids the
// sheet keeps (STEADING_SIZES), in its order; a debility's are its DEBILITIES entry's. Defenses
// prints no word per rung: the errata took them off.
const SIZE_COUNTS = { hamlet: "(<50 people)", village: "(150-350)", town: "(500-1500)", city: "(2500+)" };
const LETTERS = "ABCDEFGHIJKLMNOPQR".split("");

/** A place of interest's letter, white on a black disc, as the front page marks them. */
const disc = letter => `<span class="stonetop-print-disc"><svg class="stonetop-print-disc-art" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="6" fill="currentColor"/></svg><span class="stonetop-print-disc-letter">${escHtml(letter)}</span></span>`;

/** Whether the steading is the book's own, whose name is in the front page's title art. */
export const isStonetop = name => String(name ?? "").trim().toLowerCase() === "stonetop";

/** The name the steading's pages print under: its own, or Stonetop's for one with none. */
export const steadingName = name => name || "Stonetop";

/**
 * The landmarks the sheet letters on its drawing of the village, each a disc named for where the
 * stylesheet places it ("The front page"): the Stone, the Granary, the public house, the cistern,
 * the Pavilion, and the three watchtowers, all F.
 */
const VILLAGE_LETTERS = [["a", "A"], ["b", "B"], ["c", "C"], ["d", "D"], ["e", "E"], ["f-west", "F"], ["f-north", "F"], ["f-east", "F"]];

/**
 * The drawing of the village (village-map.js) and its lettered landmarks, for Stonetop alone: the
 * drawing is Stonetop's, and another steading's space is left to draw its own in.
 */
function villageMap(src) {
	if (!src) return { art: [], marks: [] };
	return {
		art: [{ name: "village", src }],
		marks: VILLAGE_LETTERS.map(([name, letter]) => ({ name: `village-${name}`, html: disc(letter) })),
	};
}

function frontPage(name, s, villageSrc = null) {
	const attrs = s.system?.attributes ?? {};
	const stats = s.system?.stats ?? {};
	const marked = attrs.debilities?.options ?? {};
	const places = new Map((s.places ?? []).map(p => [p.letter, p.name]));
	const placeRow = letter => ({ marks: disc(letter), html: places.get(letter) ? printText(places.get(letter)) : BLANK_ROW });
	const titledArt = isStonetop(name);
	const village = villageMap(titledArt ? villageSrc : null);
	return placed(name, "front", [
		// Another steading's name is set where the book's title art would be.
		titledArt ? null : panel("title", [{ isTitle: true, html: printText(name) }]),
		panel("fortunes", [boxed("Fortunes"), note("Starts at +1"), scale(stats.fortunes?.value)]),
		panel("surplus", [boxed("Surplus"), note("Starts at 1"), note(`<span class="stonetop-print-written stonetop-print-big-number">${escHtml(String(attrs.surplus?.value ?? ""))}</span>`)]),
		panel("size", [
			boxed("Size"), note("Starts at <em>village</em>"),
			ticks(STEADING_SIZES.map(size => ({ marks: markHtml("box", s.size === size, size), html: `<em>${size}</em> ${SIZE_COUNTS[size] ?? ""}` }))),
			boxed("Population"), note("Starts at +0"), scale(attrs.population?.value),
		]),
		panel("prosperity", [boxed("Prosperity"), note("Starts at +0"), scale(attrs.prosperity?.value)]),
		panel("resources", [sub("Resources"), written(s.resources)]),
		panel("defenses", [boxed("Defenses"), note("Starts at +0"), scale(stats.defenses?.value)]),
		panel("fortifications", [sub("Fortifications, etc."), written(s.fortifications)]),
		panel("places", [boxed("Places of interest"), ticks(LETTERS.map(placeRow))]),
		panel("debilities", [boxed("Debilities"),
			ticks(DEBILITIES.map(({ id, cause, effect }) => ({ marks: markHtml("circle", !!marked[id]?.value, id), html: `<em>${id}</em>, ${escHtml(`${cause} (${effect})`)}` })))]),
		panel("notes", [boxed("Notes"), s.notes ? prose(s.notes) : null]),
	], [img(titledArt ? "front" : "front-untitled", "front"), ...village.art], village.marks);
}

/** One book improvement: its box, its name, its words, its requirements to tick. */
function improvementEntry(imp) {
	return entry([
		{ isName: true, mark: markHtml("box", !!imp.completed), html: printHtml(imp.label) },
		imp.flavor ? prose(`<p>${printText(imp.flavor)}</p>`) : null,
		...(imp.sections ?? []).flatMap(section => [
			section.heading ? note(`<strong>${printHtml(section.heading)}</strong>`) : null,
			(section.items ?? []).length ? ticks(section.items.map(i => tick(i.label, i.checked))) : null,
		]),
		imp.effect ? prose(imp.effect) : null,
	]);
}

/** Prose whose first line opens with `label` in bold. */
function labelledProse(label, html) {
	const body = printHtml(html).trim();
	const lead = `<strong>${label}</strong> `;
	if (body.startsWith("<p>")) return markedProse(`<p>${lead}${body.slice(3)}`);
	// Otherwise the label opens a paragraph of the words before the first block (none before a
	// list or a heading, which keeps a line of its own under it): a paragraph round a list is not
	// HTML, and the browser closes it early and leaves an empty one after.
	const at = body.search(/<(?:p|ul|ol|h\d)>/);
	return markedProse(at === -1 ? `<p>${lead}${body}</p>` : `<p>${lead}${body.slice(0, at)}</p>${body.slice(at)}`);
}

/**
 * One of the six Other improvements slots: the GM's own improvement written in, or blank. A part
 * with nothing written leaves the book's room to write it (38.4pt from one label to the next). A
 * part written in starts its first line with its label, as an NPC card's do: on a line of its own
 * the label costs a line the slot cannot spare, and sends a short Effects to a continuation page,
 * leaving "Effects" over nothing.
 */
function otherSlot(imp) {
	const room = { isWriteIn: true, short: true };
	const said = (label, html) => (html ? [labelledProse(label, html)] : [note(`<strong>${label}</strong>`), room]);
	const requirements = (imp?.sections ?? []).flatMap(section => section.items ?? []);
	return [
		{ isName: true, mark: markHtml("box", !!imp?.completed), html: imp ? printHtml(imp.label) : BLANK_LINE, aside: "IMPROVEMENT" },
		...said("Summary", imp?.flavor ? `<p>${printText(imp.flavor)}</p>` : ""),
		note("<strong>Requirements</strong>"),
		requirements.length ? ticks(requirements.map(i => tick(i.label, i.checked))) : room,
		...said("Effects", imp?.effect ?? ""),
	];
}

function contentPanel(guidelines) {
	const byKey = new Map((guidelines ?? []).map(g => [g.key, g]));
	const lists = [["excluded", CONTENT_LISTS[0]], ["veiled", CONTENT_LISTS[1]], ["requests", CONTENT_LISTS[2]]];
	// The Line is the GM playbook's, not the steading's: printed after the three only when written.
	const line = byKey.get("line");
	return [
		titled("Content", "", 172),
		...CONTENT_RULES.map(html => ({ isProse: true, html })),
		...lists.flatMap(([key, { label, note: aside }]) => [
			sub(label),
			aside ? note(aside) : null,
			note(byKey.get(key)?.value ? writtenHtml(printText(byKey.get(key).value)) : ""),
			{ isWriteIn: true },
		]),
		line?.value ? [sub(line.label), note(writtenHtml(printText(line.value)))] : null,
	];
}

function improvementPages(name, s, guidelines) {
	const all = s.improvements ?? [];
	const book = all.filter(i => !i.custom);
	const own = all.filter(i => i.custom);
	// Six slots on the page; a GM with more than six of their own continues them with the book's.
	const slots = Array.from({ length: 6 }, (_, i) => own[i] ?? null);
	const more = own.slice(6);
	return [
		placed(name, "improvements", [
			panel("content", contentPanel(guidelines)),
			panel("improvements", [
				titled("Steading improvements", `Known, available improvements you can make to ${name}. The GM may present others.`, 538),
				...book.map(improvementEntry),
			], { chain: "improvements" }),
		]),
		placed(name, "more-improvements", [
			panel("more-improvements", [
				titled("More steading improvements", `Known, available improvements you can make to ${name}. The GM may present others in the course of play.`, 720),
				...more.map(improvementEntry),
			], { chain: "improvements" }),
		]),
		placed(name, "assets", [
			panel("other-title", [titled("Other improvements", `Additional possible Improvements to ${name}, revealed by the GM.`, 477)]),
			...slots.map((imp, i) => panel(`other-${i + 1}`, otherSlot(imp))),
			// The note's first sentence beside the heading, the rest under it, as the book sets it.
			panel("assets", [
				titled("Assets", `Owned by the residents of ${name} in common.`, 233),
				note("To take them on an expedition or otherwise put them at risk, you must Requisition."),
			]),
			panel("assets-list", [written(s.assets, Math.max(3, 11 - (s.assets ?? []).filter(a => a?.name).length))]),
			panel("silver", [boxed("Silver")]),
			panel("gold", [boxed("Gold")]),
			// The purses' frames are in the art; each number is written in its own.
			...["silver", "gold"].flatMap(metal => ["purses", "handfuls", "coins"].map(k => panel(`${metal}-${k}`, [], {
				number: { label: capitalizeFirst(k), value: String(s[metal]?.[k] ?? "") },
			}))),
		], [img("assets")]),
	];
}

/** A person as the playbook's table has them: name, home (for a neighbor), occupation, traits and relations. Nothing else. */
const personRow = (p, withHome) => [
	`${p.name ?? ""}${p.pronouns ? ` (${p.pronouns})` : ""}`, ...(withHome ? [p.home ?? ""] : []), p.resolvedOccupation ?? p.occupation ?? "",
	[p.traits, p.relations].filter(Boolean).join("; "),
];

/** The Residents table's rows: the book's five occupations waiting on the first rows, then the people written in. */
function residentRows(residents) {
	const rows = (residents ?? []).map(p => personRow(p, false));
	const waiting = RESIDENT_OCCUPATIONS.filter(o => !rows.some(r => r[1].toLowerCase() === o));
	return [...waiting.map(o => ["", o, ""]), ...rows];
}

function peoplePages(name, s) {
	const RESIDENT_ROWS = 16;
	const NEIGHBOR_ROWS = 25;
	const pad = (rows, size, width) => [...rows, ...Array.from({ length: Math.max(0, size - rows.length) }, () => Array(width).fill(""))];
	const residents = pad(residentRows(s.residents), RESIDENT_ROWS * 2, 3);
	const neighbors = s.neighbors ?? [];
	const RESIDENT_HEAD = ["Name (pronouns)", "Occupation", "Traits, relations, etc."];
	return [
		placed(name, "residents", [
			panel("residents-title", [titled(`Residents of ${name}`, "Add each NPC that is named during introductions or play. Give each an occupation (even if just farmer or homemaker) and at least 1 trait.", 720)]),
			panel("residents-left", [table(RESIDENT_HEAD, residents.slice(0, RESIDENT_ROWS))]),
			panel("residents-right", [table(RESIDENT_HEAD, residents.slice(RESIDENT_ROWS))]),
			panel("residents-names", [note("<strong>NAMES</strong>"), note(escHtml(RESIDENT_NAMES.join(", ")))]),
			panel("traits-title", [titled("NPC traits", "Assign as needed; choose from this list or make up your own.", 720)]),
			panel("traits", [{ isList: true, items: TRAITS.map(t => escHtml(t)) }]),
		], [img("residents")]),
		placed(name, "neighbors", [
			panel("neighbors-title", [titled(`Notable neighbors of ${name}`, "Add NPCs from neighboring areas when instructed by a playbook, or as needed.", 720)]),
			panel("neighbors-table", [table(["Name (pronouns)", "Home", "Occupation", "Traits, relations, etc."], pad(neighbors.map(p => personRow(p, true)), NEIGHBOR_ROWS, 4))]),
			// The NAMES first, floated to the right of the place's box, as the book sets them.
			...NEIGHBOR_REGIONS.map((region, i) => panel(`region-${i + 1}`, [
				region.names || region.namesNote ? { isRegionNames: true, html: escHtml(region.names?.join(", ") ?? region.namesNote) } : null,
				boxed(region.name, region.aside ?? ""),
				note("NOTES"),
			])),
		], [img("neighbors")]),
	];
}

/**
 * The steading playbook's pages.
 *
 * @param {object} input
 * @param {string} input.name
 * @param {object} input.snapshot  StonetopSteading#buildSnapshot
 * @param {Array<{key: string, label: string, hint: string, value: string}>} [input.contentGuidelines]
 * @param {string|null} [input.villageMap]  the drawing of the village from Book I (village-map.js), when the world has one
 */
export function buildSteadingPages({ name = "", snapshot, contentGuidelines = [], villageMap: villageSrc = null } = {}) {
	if (!snapshot) return [];
	const named = steadingName(name);
	return [frontPage(named, snapshot, villageSrc), ...improvementPages(named, snapshot, contentGuidelines), ...peoplePages(named, snapshot)];
}

// ── NPCs ─────────────────────────────────────────────────────────────────────────────────────

/**
 * One NPC as a card: who they are, then their numbers when they have any.
 *
 * Everything on their sheet prints, what the GM wrote about them included
 * (print-document.js#gatherNpc).
 */
function npcCard(npc) {
	const sys = npc.system ?? {};
	const a = sys.attributes ?? {};
	const said = (label, value) => (value ? note(`<strong>${label}</strong> ${writtenHtml(printText(value))}`) : null);
	return entry([
		{ isName: true, mark: "", html: `${printText(npc.name)}${sys.pronouns ? ` <span class="stonetop-print-aside">(${printText(sys.pronouns)})</span>` : ""}` },
		said("Occupation", sys.occupation), said("Home", sys.home), said("Traits", sys.traits), said("Relations", sys.relations),
		sys.hasStats ? [
			said("Tags", sys.tags),
			// The HP they are at is left for a pencil, as a follower's is (print-text.js#markRow).
			note(`<strong>HP</strong> ${BLANK_LINE} (max ${escHtml(String(a.hp?.max ?? ""))}); <strong>Armor</strong> ${escHtml(String(a.armor?.value ?? 0))}${a.armor?.conditionalSource ? ` (${escHtml(String(a.armor.conditional))} ${printText(a.armor.conditionalSource)})` : ""}; <strong>Damage</strong> ${printText(a.damage?.value ?? "")}`),
			said("Instinct", sys.instinct),
			// Loyalty is a follower's; what it stands at is on their character's Followers insert.
			npc.follower ? loyaltyNote() : null,
		] : null,
		(npc.moves ?? []).length ? [note("<strong>Moves</strong>"), bulletList(npc.moves)] : null,
		said("Impressions", (sys.impressions ?? []).filter(Boolean).join("; ")), said("Motivations", sys.motivations), said("Embodiment", sys.embodiment),
		sys.notes ? prose(sys.notes) : null,
	]);
}

/** Every chosen NPC on one run of pages, a card each. */
export function buildNpcPages(npcs = []) {
	if (!npcs.length) return [];
	return [page(npcs.length === 1 ? npcs[0].name : "People", "People", [heading("People"), ...npcs.map(npcCard)])];
}
