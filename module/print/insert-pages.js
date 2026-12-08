// A character's INSERTS as the half-pages the book prints them on (Book I pp.140-147): the
// Inventory everyone has, then the one their playbook brings (Animal Companion, Crew, Initiates
// of Danu, Invocations) or the generic Followers sheet, then whatever else they have earned (a
// post-death insert, a homebrew playbook's own).
//
// PURE, as character-pages.js is. Every insert is a flat list of BLOCKS (print-blocks.js), so a
// new insert is a new function here and no new template, and its blocks sit directly in the
// page's flow, where the fit pass can move them (print-fit-dom.js).
//
// The book's lists are printed whole, with the character's picks ticked. What a follower's
// numbers ARE comes from its card as the Followers tab draws it (`followers`), so paper and sheet
// cannot disagree about an HP or an armor that moves and stat overrides have changed.

import { PLAYER_AGENDA } from "../data/player-agenda-text.js";
import { inlineMark, markHtml, markRow, printHtml, printText } from "./print-text.js";
import { loreBlocks, moveEntry } from "./character-pages.js";
import { BLANK_LINE, BLANK_ROW, isLabelledTrack, blanks, box, bulletList, columnBreak, entry, flat, heading, line, lines, loyaltyMarks, loyaltyNote, marksHtml, markedProse, note, octs, prose, rule, sub, tick, ticks, writtenHtml } from "./print-blocks.js";
import { escHtml, sign } from "../utils/strings.js";
import { crewPersonTraits } from "../actors/character/crew-people.js";
import { canonicalCompanionTraits } from "../actors/character/animal-companion.js";
import { crewWriteInOverflow, crewWriteInTags } from "../actors/character/crew-write-ins.js";
import { initiateActive, initiateBackground, initiateMoves } from "../actors/character/initiates.js";

const labelsOf = tags => (tags ?? []).map(t => (typeof t === "string" ? t : t?.label)).filter(Boolean);
const cardLoyalty = card => loyaltyNote(card?.loyalty?.length);
const insert = (title, blocks) => ({ title, blocks: flat(blocks) });

/**
 * The two follower moves every follower insert ends on, in the inserts' own short words (Book I
 * pp.143-145). The Followers tab's card (FOLLOWER_MOVES) gives the longer wording of the moves
 * chapter; paper follows the insert.
 */
const INSERT_FOLLOWER_MOVES = [
	{
		name: "Order Followers",
		description: "<p>When you <strong><em>direct them to make a move and they do so</em></strong>, roll +1 instead of +STAT if any of their tags apply (or +2 if they're also <em>exceptional</em>). If no tags apply, roll +0. If any of their tags would get in the way, roll with disadvantage.</p>"
			+ "<p>When they are <strong><em>without orders</em></strong> or they <strong><em>act on their own initiative</em></strong>, the GM says what they do and how it goes.</p>",
	},
	{
		name: "Strengthen Your Bond",
		description: "<p>When you <strong><em>pay their cost</em></strong> and you haven't done so recently, they hold +1 Loyalty (max 3).</p>"
			+ "<p>Spend their Loyalty 1-for-1 to have them:</p><ul><li>Overcome their fear to do as you say</li><li>Resist acting on their instinct/tags/traits</li>"
			+ "<li>Do something they don't want to do (as long as it's not abhorrent or suicidal)</li></ul>",
	},
];

/** The follower moves every follower insert ends on, then the insert's own (the companion's Loyal to the End). */
function followerMovesBox(extra = []) {
	return box([...INSERT_FOLLOWER_MOVES, ...extra].flatMap(m => [sub(m.name), prose(m.description)]));
}

// ── Inventory ────────────────────────────────────────────────────────────────────────────────

/**
 * A gear row: one diamond per weight, then "Name (note, uses)" as the book sets it. Every mark is
 * empty: what is carried is marked at Outfit and moved in play, and uses are spent
 * (print-text.js#markRow).
 */
function gearTick(item, markKind = "diamond") {
	const weight = Math.max(1, Number(item.weight) || 1);
	const track = item.resource?.max > 0 ? item.resource : null;
	// A word per circle ("low ammo", "all out") is a line of labelled circles; circles with no
	// words are a row of them, then what they count ("hours").
	const labelled = isLabelledTrack(track);
	const circles = track
		? (labelled
			? track.labels.map(l => `${inlineMark("circle")} ${escHtml(l)}`).join(", ")
			: `${marksHtml(markRow("circle", track.max))}${item.resourceSuffix ? ` ${escHtml(item.resourceSuffix)}` : ""}`)
		: "";
	const inside = [item.note ? printHtml(item.note) : "", circles].filter(Boolean).join(" ");
	return {
		marks: markRow(markKind, markKind === "box" ? 1 : weight),
		// A crew's gear arrives as the book's whole line, already set ("<strong>Hatchet</strong>,
		// iron (hand, thrown)"); a catalog item is a name and a note to set.
		html: item.label ? printHtml(item.label) : `<strong>${printHtml(item.name)}</strong>${inside ? ` (${inside})` : ""}`,
	};
}

function inventoryInsert(snapshot) {
	const outfit = snapshot.inventory?.outfit;
	if (!outfit) return null;
	// The snapshot's own "3" / "4-6" / "7-9", raised by any move that carries more (loadBandLabels).
	const bands = outfit.loadBands ?? {};
	const owned = [...(outfit.possessionRegular ?? []), ...(outfit.arcanaRegular ?? []), ...(outfit.treasureRegular ?? []),
		...(outfit.regularItems ?? []).filter(i => i.isCustom)];
	const ownedSmall = [...(outfit.possessionSmall ?? []), ...(outfit.arcanaSmall ?? []), ...(outfit.treasureSmall ?? []),
		...(outfit.smallItems ?? []).filter(i => i.isCustom)];
	const printed = i => !i.isCustom;
	const prosperity = outfit.prosperityKnown ? Number(outfit.prosperity) : null;
	const prosperityRow = (value, words) => ({ marks: markHtml("box", prosperity === value), html: `${sign(value)}${words ? ` ${words}` : ""}` });
	return insert("Inventory", [
		// The insert's own words (Book I p.142), which the sheet rewords for its buttons. The load
		// bands are the snapshot's, raised by any move that carries more.
		heading("Inventory", `for ${snapshot.name ?? ""}`),
		markedProse(`<p>When you <strong><em>Outfit</em></strong>, mark a number of ${inlineMark("diamond")} below, on specific items or Undefined.</p>`),
		markedProse(`<ul>${[
			`For a <strong>light load</strong> (<em>quick &amp; quiet</em>), mark up to ${escHtml(bands.light)}`,
			`For a <strong>normal load</strong>, mark ${escHtml(bands.normal)}`,
			`For a <strong>heavy load</strong> (<em>noisy, slow, hot, quick to tire</em>), mark ${escHtml(bands.heavy)}`,
		].map(band => `<li>${inlineMark("spiral")}${band} ${inlineMark("diamond", true)}</li>`).join("")}</ul>`),
		note(`<strong>Undefined</strong> ${marksHtml(markRow("diamond", outfit.regularPool?.max ?? 9))}`),
		markedProse(`<p>When you <strong><em>Have What You Need</em></strong>, move ${inlineMark("diamond", true)} from here to ${inlineMark("diamond")} below.</p>`),
		...(outfit.regularSegments ?? []).flatMap(segment => {
			const items = (segment.items ?? []).filter(printed);
			if (!items.length) return [];
			// The supplies end on what they are for, as the insert sets it under them.
			const supplies = items.some(i => /supplies/i.test(i.name ?? i.label ?? ""));
			return [rule(), ticks(items.map(i => gearTick(i)), { columns: !!segment.isGrid }),
				supplies ? note("Use supplies to Recover, Make Camp, or have extra <em>small</em> items.") : null];
		}),
		rule(),
		sub("Possessions, items, loot"),
		owned.length ? ticks(owned.map(i => gearTick(i))) : null,
		blanks(Math.max(2, 5 - owned.length), markHtml("diamond")),
		sub("Other things", "(animals, kits, stashed items, etc.)"),
		blanks(3),

		columnBreak(sub("Small items", "Fit in a pocket, pouch, or boot.")),
		markedProse(`<p>When you <strong><em>Outfit</em></strong>, mark ${inlineMark("box")} below equal to 4+Prosperity.</p>`),
		note(`<strong>Undefined</strong> ${marksHtml(markRow("box", outfit.smallPool?.max ?? 4))}`),
		markedProse(`<p>When you <strong><em>Have What You Need</em></strong>, move ${inlineMark("box", true)} from here to items below, or expend supplies to mark an additional ${inlineMark("box")}.</p>`),
		ticks((outfit.smallItems ?? []).filter(printed).map(i => gearTick(i, "box"))),
		(outfit.smallGridItems ?? []).length ? ticks(outfit.smallGridItems.filter(printed).map(i => gearTick(i, "box")), { columns: true }) : null,
		ownedSmall.length ? ticks(ownedSmall.map(i => gearTick(i, "box"))) : null,
		blanks(Math.max(2, 5 - ownedSmall.length), markHtml("box")),
		box([
			sub("Prosperity", outfit.steadingName ? `of ${outfit.steadingName}` : ""),
			ticks([prosperityRow(-1, "Gear is <em>crude</em>"), prosperityRow(0, ""), prosperityRow(1, "<em>x</em> = 1 piercing"), prosperityRow(2, "<em>x</em> = 2 piercing")]),
		]),
	]);
}

// ── Followers ────────────────────────────────────────────────────────────────────────────────

/**
 * What goes IN a number's frame: the number. A follower's armor and damage are often a number
 * with its reasons ("4 (size, agility)", "bronze knife d4 (hand)"), which a frame built for two
 * digits cannot hold; the frame takes the number or the die, and `statNotes` prints the rest.
 */
const armorNumber = armor => String(armor ?? "").match(/[+-]?\d+/)?.[0] ?? String(armor ?? "");
const damageDie = damage => String(damage ?? "").match(/\d*d\d+(?:\s*[+-]\s*\d+)?/)?.[0].replace(/\s+/g, "") ?? String(damage ?? "");

/** The words a follower's frames left out, as one line under them; nothing when they left none. */
function statNotes(armor, damage) {
	const said = [
		String(armor ?? "") !== armorNumber(armor) ? `<strong>Armor</strong> ${printHtml(String(armor))}` : "",
		String(damage ?? "") !== damageDie(damage) ? `<strong>Damage</strong> ${printHtml(String(damage))}` : "",
	].filter(Boolean);
	return said.length ? note(said.join("; ")) : null;
}

/**
 * A follower's three frames: HP with its maximum beneath, Armor, Damage. The HP frame takes a
 * number only where it is a fixed one (a crew's "6 each"); a follower's current HP is left for a
 * pencil, as it changes within a session.
 */
function followerOcts(hp, hpNote, armor, damage) {
	return [
		octs([
			{ top: "HP", value: hp ?? "", bottom: hpNote ?? "", isWide: true },
			{ top: "Armor", value: armorNumber(armor), bottom: "", isWide: true },
			{ top: "Damage", value: damageDie(damage), bottom: "", isWide: true },
		]),
		statNotes(armor, damage),
	];
}

/** "Pick 1" from the book's list, with a pick of the player's own written on a line beneath. */
function pickOne(title, options, picked) {
	const listed = (options ?? []).includes(picked);
	return [
		sub(title, "Pick 1."),
		ticks([...(options ?? []).map(o => tick(o, o === picked)),
			{ marks: markHtml("box", !!picked && !listed), html: picked && !listed ? writtenHtml(escHtml(picked)) : BLANK_ROW }]),
	];
}

function companionInsert(def, card, flags) {
	const mine = flags?.animalCompanion ?? {};
	// Every Ranger's playbook carries the insert; only one WITH a companion gets it (Book I
	// p.141: "the Ranger with the animal companion move").
	if (!def || !(card || mine.type)) return null;
	return insert("Animal Companion", [
		heading("Animal Companion", "Ranger, you are accompanied by a beast, with whom you have bonded deeply and communicate without words. Treat it as a follower."),
		followerOcts("", card?.hpMax != null ? `Max. ${card.hpMax}` : "", card?.armor, card?.damage),
		lines([line("Name", card?.name ?? mine.name), mine.kind ? line("Kind", mine.kind) : null]),
		sub("Type", "Pick 1."),
		...(def.types ?? []).map(type => {
			const chosen = mine.type === type.slug;
			// A pick stored under an old name ticks the label the type prints now.
			const traits = new Set(chosen ? canonicalCompanionTraits(type, mine.traits) : []);
			const mandatory = type.mandatoryTrait ? [type.mandatoryTrait] : [];
			return entry([
				note(`${markHtml("box", chosen)} <strong>${printHtml(type.label)}</strong> (${printHtml(type.examples ?? "")})`),
				note(`<strong>HP</strong> ${escHtml(String(type.hp ?? ""))}; <strong>Armor</strong> ${printHtml(String(type.armor ?? ""))}; <strong>Damage</strong> ${printHtml(String(type.damage ?? ""))}`),
				note(`Pick ${escHtml(String(type.pickCount ?? ""))} more:`),
				ticks([...mandatory, ...(type.traits ?? []).filter(t => !mandatory.includes(t))]
					.map(t => tick(t, mandatory.includes(t) || (chosen && traits.has(t)))), { inline: true }),
			]);
		}),
		...columnBreak(pickOne("Instinct", def.instincts, card?.instinct ?? mine.instinct)),
		...pickOne("Cost", def.costs, card?.cost ?? mine.cost),
		cardLoyalty(card),
		followerMovesBox(def.moves ?? []),
	]);
}

function crewInsert(def, card, flags) {
	if (!def) return null;
	const mine = flags?.crew ?? {};
	const worn = new Set(labelsOf(card?.tags).length ? labelsOf(card.tags) : ["group", ...(mine.tags ?? [])]);
	const tags = [...new Set(["group", ...Object.values(def.backgroundTags ?? {}), ...(def.availableTags ?? [])])].sort();
	// The tags the insert does not print, written in on its blank lines (crew-write-ins.js, THE rule).
	const printed = { availableTags: tags };
	const writeIns = [...crewWriteInTags(mine.tags, printed), ...crewWriteInOverflow(mine.tags, printed)].filter(Boolean);
	const individuals = (mine.individuals ?? []).filter(i => i && (i.name || crewPersonTraits(i)));
	const each = card?.memberHp ?? card?.hpStaticValue ?? def.hp;
	return insert("Crew", [
		heading("Crew", "Marshal, your Crew is a half-dozen strong by default. Treat them as a follower with the group tag. All starting values here are subject to change in play."),
		followerOcts(each, "each", card?.armor ?? def.armor, card?.damage ?? def.damageDie),
		lines([line("Name", card?.name ?? mine.name)]),
		sub("Tags", `Your crew starts with group, a tag granted by your background, plus ${def.additionalTagCount ?? 2} more of your choice.`),
		ticks([...tags.map(t => tick(t, worn.has(t))),
			...writeIns.map(t => ({ marks: markHtml("box", true, t), html: writtenHtml(escHtml(t)) })),
			tick("exceptional", !!card?.exceptional)], { inline: true }),
		...pickOne("Instinct", def.instincts, card?.instinct ?? mine.instinct),
		...pickOne("Cost", def.costs, card?.cost ?? mine.cost),
		cardLoyalty(card),
		sub("Inventory", "3 marks or fewer is a light load; 4-6 is a normal load; 7-9 is a heavy load."),
		ticks((card?.gear ?? def.inventory ?? []).map(g => gearTick(g))),
		(card?.supplySets ?? []).length
			? note(`<strong>Supplies</strong>, per crew member: ${card.supplySets.map(set => marksHtml(markRow("circle", (set.pips ?? []).length))).join(" ")}`)
			: null,

		columnBreak(sub("Individuals", "When one stands out, give them a name, a tag, and one or more traits.")),
		individuals.length ? lines(individuals.map(i => line(i.name || "Unnamed", crewPersonTraits(i)))) : null,
		blanks(Math.max(2, 6 - individuals.length)),
		note(`<strong>Names:</strong> ${printText((def.individualOptions?.names ?? []).join(", "))}`),
		note(`<strong>Tags:</strong> <em>${printText((def.individualOptions?.tags ?? []).join(", "))}</em>`),
		note(`<strong>Traits:</strong> ${printText((def.individualOptions?.traits ?? []).join(", "))}`),
		followerMovesBox(),
	]);
}

/**
 * How the Initiates of Danu insert (Book I p.145) heads each initiate, which is not how the
 * Initiate background lists them ("Enfys, your acolyte, beloved by birds"), and the initiates
 * whose last line of picks is their rites ("rites of... ecstasy, intoxication, moonlight").
 */
const INITIATE_HEADINGS = {
	enfys:   { title: "Enfys, the acolyte" },
	afon:    { title: "Afon, a fellow initiate", rites: true },
	gwendyl: { title: "Gwendyl, your mentor", rites: true },
	olwin:   { title: "Olwin, your anointed lover", rites: true },
	seren:   { title: "Seren the Eldest", rites: true },
};

/**
 * An initiate's lines of picks as the insert sets them, a line apiece: the first opened by "Pick 1
 * on each line:", the rites by "rites of...".
 */
function initiateRows(option, picks) {
	const rows = option.choiceRows ?? [];
	const rites = INITIATE_HEADINGS[option.slug]?.rites;
	return rows.map((row, i) => {
		const lead = i === 0 ? "Pick 1 on each line:" : rites && i === rows.length - 1 ? "rites of..." : "";
		const words = (row.options ?? []).map(o => `<span class="stonetop-print-tick-word">${markHtml("box", picks.has(o), o)}<span>${printHtml(o)}</span></span>`);
		return { isTickLine: true, html: [lead ? escHtml(lead) : "", ...words].filter(Boolean).join(" ") };
	});
}

function initiatesInsert(playbook, cards, flags) {
	const background = initiateBackground(playbook?.backgrounds);
	if (!background || flags?.background?.selected !== background.slug) return null;
	const byslug = new Map(cards.filter(c => c.ftype === "initiate").map(c => [c.slug, c]));
	return insert("Initiates of Danu", [
		heading("Initiates of Danu", "Blessed, if you took the Initiate background, then you chose 2 or 3 of the following as your fellow initiates. Mark those you picked and treat them as followers. Cross off the others."),
		...background.choices.options.map(option => {
			const card = byslug.get(option.slug);
			const details = flags.initiateDetails?.[option.slug] ?? {};
			const rowPicks = new Set([details.pronoun, ...Object.values(details.rows ?? {})].filter(Boolean));
			// The player's own Moves for them where they wrote some, as their card has them.
			const moves = initiateMoves(details, option).split("\n").filter(Boolean);
			return entry([
				note(`${markHtml("box", initiateActive(flags, option.slug))} <strong>${escHtml(INITIATE_HEADINGS[option.slug]?.title ?? "") || printHtml(option.label)}</strong>`),
				option.subtitle ? note(`<em>${printHtml(option.subtitle)}</em>`) : null,
				// Their current HP is left for a pencil; the maximum is printed.
				note(`<strong>HP</strong> ${BLANK_LINE} (max ${escHtml(String(card?.hpMax ?? option.hp))}); <strong>Armor</strong> ${printHtml(String(card?.armor ?? option.armor ?? 0))}`),
				note(`<strong>Damage</strong> ${printHtml(card?.damage ?? option.damage ?? "")}`),
				note(`<strong>Instinct</strong> ${printHtml(card?.instinct ?? option.instinct ?? "")}`),
				moves.length ? bulletList(moves) : null,
				note(`<strong>Cost</strong> ${printHtml(card?.cost ?? option.cost ?? "")}; <strong>Loyalty</strong> ${loyaltyMarks(card?.loyalty?.length)}`),
				...initiateRows(option, rowPicks),
			]);
		}),
		followerMovesBox(),
	]);
}

/** The book's blank Follower block (p.147), filled from a card where there is one. */
function followerBlock(card) {
	const tags = labelsOf(card?.tags);
	const group = tags.includes("group");
	return entry([
		lines([line("Name", card ? (card.name ?? card.label ?? "") : null), line("Tags", card ? tags.filter(t => t !== "group").join(", ") : null)]),
		ticks([tick("exceptional", !!card?.exceptional), tick("group", group)], { inline: true }),
		lines([
			line("Max. HP", card ? `${card.hpMax ?? ""}` : null),
			line("Armor", card?.armor), line("Damage", card?.damage), line("Instinct", card?.instinct),
		]),
		sub("Moves"),
		(card?.movesLines ?? []).length ? bulletList(card.movesLines) : blanks(3),
		lines([line("Cost", card?.cost)]),
		cardLoyalty(card),
		sub("Gear"),
		(card?.gear ?? []).length ? ticks(card.gear.map(g => ({ marks: markHtml("diamond"), html: printHtml(g.label ?? "") }))) : blanks(3, markHtml("diamond")),
		lines([line("Notes", card?.notes)]),
	]);
}

function followersInsert(cards) {
	const own = cards.filter(c => c.ftype === "custom" || c.ftype === "beast");
	// The book prints two blank blocks; a character with one follower still gets one to fill.
	const blocks = [...own, ...Array.from({ length: Math.max(0, 2 - own.length) }, () => null)];
	return insert("Followers", [
		heading("Followers"),
		...blocks.map(followerBlock),
		columnBreak(box(PLAYER_AGENDA.flatMap(part => [
			sub(part.title),
			part.items ? bulletList(part.items) : prose(part.paragraphs.map(p => `<p>${escHtml(p)}</p>`).join("")),
		]))),
	]);
}

// ── Invocations, post-death, homebrew ────────────────────────────────────────────────────────

function invocationsInsert(invocations) {
	const def = invocations?.def;
	if (!def?.options?.length) return null;
	const known = new Set(invocations.selected ?? []);
	return insert("Invocations", [
		heading("Invocations", `Lightbearer, you start knowing ${def.startingCount ?? 2} Invocations. Each time you reach an even-numbered level, learn 1 new Invocation.`),
		prose("<p>While one Invocation is <em>ongoing</em>, you can't use another. You can end an Invocation whenever you wish, and it will end immediately if your holy light is extinguished. An invocation's range is equal to that of its light source.</p>"),
		...def.options.map(o => entry([
			{ isName: true, mark: markHtml("box", known.has(o.slug)), html: printHtml(o.label) },
			prose(o.description),
		])),
	]);
}

function postDeathInsert(snapshot) {
	const active = snapshot.postDeathInsert?.activeInsert;
	if (!active) return null;
	const moves = (snapshot.moves ?? []).find(c => c.key === "post-death")?.moves ?? active.moves ?? [];
	return insert(active.name, [
		heading(active.name),
		prose(active.description),
		...(active.instinct?.options?.length ? [sub("Instinct", "Choose 1."), ticks(active.instinct.options.map(o => ({
			marks: markHtml("box", !!o.selected),
			html: `<strong>${printText(o.word)}</strong> ${printText(o.description)}`,
		})))] : []),
		active.masterTask ? lines([line("Your master's task", active.masterTask)]) : null,
		active.tether ? lines([line("Your tether", active.tether)]) : null,
		...loreBlocks(active.lore, { nested: true }),
		...(moves.length ? [columnBreak(sub("Moves")), ...moves.map(m => ({ isMove: true, move: moveEntry(m, "", "") }))] : []),
	]);
}

function homebrewInsert(view) {
	return insert(view.name, [
		heading(view.name, view.form ? (view.form.wearing ? `(${view.form.on})` : "") : ""),
		prose(view.description),
		...loreBlocks(view.lore, { nested: true }),
		...(view.moveGroups ?? []).flatMap(group => [
			sub(group.title ?? "Moves", group.note ?? ""),
			...(group.moves ?? []).map(m => ({ isMove: true, move: moveEntry(m, m.requiresLabel ? `(Requires ${m.requiresLabel})` : "", "") })),
		]),
	]);
}

/**
 * A character's inserts, in the order they would be tucked into the folded playbook.
 *
 * @param {object} input
 * @param {object} input.snapshot
 * @param {object} [input.playbook]
 * @param {object[]} [input.followers]   the Followers tab's cards (StonetopCharacterSheet#followerCards)
 * @param {{def: object|null, selected: string[]}} [input.invocations]
 * @param {object} [input.insertFlags]   the character's own picks: `{ animalCompanion, crew, background, initiateDetails }`
 * @returns {object[]} `{ title, blocks }` each
 */
export function buildInserts({ snapshot, playbook = null, followers = [], invocations = null, insertFlags = {} } = {}) {
	if (!snapshot) return [];
	const cards = (followers ?? []).filter(Boolean);
	const card = ftype => cards.find(c => c.ftype === ftype) ?? null;
	const own = [
		companionInsert(snapshot.companionDef, card("animal-companion"), insertFlags),
		crewInsert(snapshot.crewDef, card("crew"), insertFlags),
		initiatesInsert(playbook, cards, insertFlags),
		invocationsInsert(invocations),
	].filter(Boolean);
	// The generic sheet goes to a character with no insert of their playbook's own, as the book
	// has it, and to anyone with a follower that none of those inserts has a place for.
	const others = cards.some(c => c.ftype === "custom" || c.ftype === "beast");
	return [
		inventoryInsert(snapshot),
		...own,
		!own.length || others ? followersInsert(cards) : null,
		postDeathInsert(snapshot),
		...(snapshot.homebrewInserts ?? []).map(homebrewInsert),
	].filter(Boolean);
}

/**
 * The inserts as pages: two to a sheet, as the playkit prints the Inventory with the playbook's
 * own insert on its back.
 */
export function buildInsertPages(input = {}) {
	const inserts = buildInserts(input);
	const owner = input.snapshot?.name ?? "";
	const pages = [];
	for (let i = 0; i < inserts.length; i += 2) pages.push({ kind: "halves", owner, inserts: inserts.slice(i, i + 2) });
	return pages;
}
