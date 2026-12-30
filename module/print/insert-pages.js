// A character's INSERTS as the half-pages the book prints them on (Book I pp.140-147): the
// Inventory everyone has, then the one their playbook brings (Animal Companion, Crew, Initiates
// of Danu, Invocations) or the generic Followers sheet, then whatever else they have earned (a
// post-death insert, a homebrew playbook's own).
//
// Each is laid out as the book lays it (measured off Book I's single pages, pp.142-147): a head
// across the half-page (the bar, the name in Avara with a note beside it, the lead-in, the
// playbook's emblem at the bar's right end, and on the Crew and the Animal Companion the frames
// for HP, Armor and Damage), a 1pt rule, then two columns, and at the foot of the second a box (the
// follower moves, the Prosperity key). The Inventory's columns are a wide and a narrow, parted by
// a rule; the Followers sheet's head covers its first column, and its second is all box
// (templates/print/insert.hbs).
//
// PURE, as character-pages.js is. Every insert is lists of BLOCKS (print-blocks.js): its head's,
// its body's and its foot's. The body's blocks sit directly in the columns' flows, where the fit
// pass can pour them from the first column to the second and carry what neither holds
// (print-fit-dom.js).
//
// The book's lists are printed whole, with the character's picks ticked. What a follower's
// numbers ARE comes from its card as the Followers tab draws it (`followers`), so paper and sheet
// cannot disagree about an HP or an armor that moves and stat overrides have changed.

import { PLAYER_AGENDA } from "../data/player-agenda-text.js";
import { inlineMark, markHtml, markRow, printHtml, printText } from "./print-text.js";
import { loreBlocks, moveEntry } from "./character-pages.js";
import { BLANK_ROW, blankRows, blanks, bulletList, caps, cells, columnBreak, entry, flat, line, lineRow, lines, loyaltyHtml, marksHtml, markedProse, note, octs, person, prose, rule, section, small, sub, tick, tickWord, ticks, trackHtml, writtenHtml } from "./print-blocks.js";
import { INSERT_MARKS, barHtml } from "./print-ornaments.js";
import { escHtml, sign } from "../utils/strings.js";
import { insertGearLine } from "../utils/gear-note.js";
import { crewPersonTraits } from "../actors/character/crew-people.js";
import { canonicalCompanionTraits } from "../actors/character/animal-companion.js";
import { crewWriteInOverflow, crewWriteInTags } from "../actors/character/crew-write-ins.js";
import { initiateActive, initiateBackground, initiateMoves } from "../actors/character/initiates.js";

const labelsOf = tags => (tags ?? []).map(t => (typeof t === "string" ? t : t?.label)).filter(Boolean);

/**
 * An insert as the book frames it (templates/print/insert.hbs).
 *
 * @param {string} title
 * @param {object} parts
 * @param {string} [parts.note]     beside the name, in the body's face (the lead-in's first words)
 * @param {Array}  [parts.intro]    the head's blocks under the name: the lead-in, a row of frames
 * @param {string} [parts.emblem]   the playbook's emblem at the bar's end, by where this insert's
 *   book page stands it (`.stonetop-print-insert-emblem--<place>`; buildInserts fills in which)
 * @param {string} [parts.layout]   "even" (two equal columns), "inventory" (a wide and a narrow,
 *   parted by a rule) or "followers" (the head over the first column, the second all foot)
 * @param {Array}  [parts.body]     the columns' blocks, poured from the first to the second
 * @param {Array}  [parts.foot]     boxed at the bottom of the second column
 */
function insert(title, { note: aside = "", intro = [], emblem = "", layout = "even", body = [], foot = [] } = {}) {
	const head = flat(intro);
	const tail = flat(foot);
	return {
		title,
		html: printText(title),
		note: aside ? printHtml(aside) : "",
		bar: barHtml(layout === "followers" ? "column" : "half", title),
		emblemAt: emblem || "",
		layout,
		side: layout === "followers",
		head: head.length ? { blocks: head } : null,
		body: { blocks: flat(body) },
		foot: tail.length ? { blocks: tail } : null,
	};
}

/** Every block of an insert, head to foot, for a reader that only wants what it says. */
export const insertBlocks = ins => [...(ins.head?.blocks ?? []), ...(ins.body?.blocks ?? []), ...(ins.foot?.blocks ?? [])];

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

/**
 * The follower moves every follower insert ends on, then the insert's own (the companion's Loyal
 * to the End), as the book boxes them: each name in bold capitals, a fine rule between.
 */
function followerMovesFoot(extra = []) {
	return [...INSERT_FOLLOWER_MOVES, ...extra].flatMap((m, i) => [i ? rule("fine") : null, caps(m.name), prose(m.description)]);
}

// ── Inventory ────────────────────────────────────────────────────────────────────────────────

/**
 * A gear row: one diamond per weight (none for the Other things, which are not carried), then "Name (note, uses)" as the book sets it, or the uses first. Every mark is
 * empty: what is carried is marked at Outfit and moved in play, and uses are spent
 * (print-text.js#markRow).
 */
function gearTick(item, markKind = "diamond") {
	const weight = Math.max(1, Number(item.weight) || 1);
	const track = item.resource?.max > 0 ? item.resource : null;
	// What the circles are: a name before them ("Blood"), words among them, or a grant's after them.
	const circles = track
		? [track.title, trackHtml(track), item.resourceSuffix].map((part, i) => (i === 1 ? part : escHtml(part ?? ""))).filter(Boolean).join(" ")
		: "";
	const { name, note: words, more } = insertGearLine(item);
	const set = words ? printHtml(words) : "";
	// As on the sheet (inventory-item-data.js#usesLeadTags): a Value is the last thing in the brackets.
	const inside = item.resourceFirst ? [circles, set].filter(Boolean).join(", ") : [set, circles].filter(Boolean).join(" ");
	return {
		marks: markKind === "none" ? "" : markRow(markKind, markKind === "box" ? 1 : weight),
		// A crew's gear arrives as the book's whole line, already set ("<strong>Hatchet</strong>,
		// iron (hand, thrown)"); a catalog item is a name and a note to set.
		html: item.label ? printHtml(item.label) : `<strong>${printHtml(name)}</strong>${inside ? ` (${inside})` : ""}${more ? `: ${printHtml(more.replace(/<\/?p>/g, " ").trim())}` : ""}`,
	};
}

/** A row of diamonds in threes, as the Inventory insert groups its Undefined ("◇◇◇ ◇◇◇ ◇◇◇"). */
function threes(count) {
	const groups = [];
	for (let left = Math.max(0, Math.trunc(Number(count) || 0)); left > 0; left -= 3) groups.push(marksHtml(markRow("diamond", Math.min(3, left))));
	return groups.join(" ");
}

function inventoryInsert(snapshot) {
	const outfit = snapshot.inventory?.outfit;
	if (!outfit) return null;
	// The snapshot's own "3" / "4-6" / "7-9", raised by any move that carries more (loadBandLabels).
	const bands = outfit.loadBands ?? {};
	const owned = [...(outfit.possessionRegular ?? []), ...(outfit.arcanaRegular ?? []), ...(outfit.treasureRegular ?? []),
		...(outfit.regularItems ?? []).filter(i => i.isCustom)];
	const ownedSmall = [...(outfit.possessionSmall ?? []), ...(outfit.arcanaSmall ?? []), ...(outfit.treasureSmall ?? []).filter(i => !i.stashed),
		...(outfit.smallItems ?? []).filter(i => i.isCustom)];
	const others = [...(outfit.otherThings ?? []), ...(outfit.treasureSmall ?? []).filter(i => i.stashed)];
	const printed = i => !i.isCustom;
	const prosperity = outfit.prosperityKnown ? Number(outfit.prosperity) : null;
	const prosperityRow = (value, words) => ({ marks: markHtml("box", prosperity === value), html: `${sign(value)}${words ? ` ${words}` : ""}` });
	return insert("Inventory", {
		// The insert's own words (Book I p.142), which the sheet rewords for its buttons.
		note: `for ${snapshot.name ?? ""}`,
		layout: "inventory",
		intro: [
			markedProse(`<p>When you <strong><em>Outfit</em></strong>, mark a number of ${inlineMark("diamond")} below, on specific items or Undefined.</p>`),
			markedProse(`<ul>${[
				`For a <strong>light load</strong> (<em>quick &amp; quiet</em>), mark up to ${escHtml(bands.light)}`,
				`For a <strong>normal load</strong>, mark ${escHtml(bands.normal)}`,
				`For a <strong>heavy load</strong> (<em>noisy, slow, hot, quick to tire</em>), mark ${escHtml(bands.heavy)}`,
			].map(band => `<li>${inlineMark("spiral")}${band} ${inlineMark("diamond", true)}</li>`).join("")}</ul>`),
		],
		body: [
			// The book's nine diamonds in threes, a light load's worth to each.
			note(`<strong>Undefined</strong> ${threes(outfit.regularPool?.max ?? 9)}`),
			markedProse(`<p>When you <strong><em>Have What You Need</em></strong>, move ${inlineMark("diamond", true)} from here to ${inlineMark("diamond")} below.</p>`),
			...(outfit.regularSegments ?? []).flatMap(segment => {
				const items = (segment.items ?? []).filter(printed);
				if (!items.length) return [];
				// The supplies end on what they are for, as the insert sets it under them.
				const supplies = items.some(i => /supplies/i.test(i.name ?? i.label ?? ""));
				return [rule("fine"), ticks(items.map(i => gearTick(i)), { across: !!segment.isGrid }),
					supplies ? note("Use supplies to Recover, Make Camp, or have extra <em>small</em> items.") : null];
			}),
			rule("fine"),
			small("Possessions, items, loot"),
			owned.length ? ticks(owned.map(i => gearTick(i))) : null,
			// The book's eight lines: six in pairs, then two across the column.
			blanks(6 - 2 * owned.length, markHtml("diamond"), { across: true }),
			blanks(2, markHtml("diamond")),
			rule("fine"),
			small("Other things", "(animals, kits, stashed items, etc.)"),
			others.length ? ticks(others.map(i => gearTick(i, "none"))) : null,
			// Room to write, unruled, as the book leaves it.
			{ isWriteIn: true, short: true },

			columnBreak(small("Small items")),
			note("Fit in a pocket, pouch, or boot."),
			markedProse(`<p>When you <strong><em>Outfit</em></strong>, mark ${inlineMark("box")} below equal to 4+Prosperity.</p>`),
			rule("fine"),
			note(`<strong>Undefined</strong> ${marksHtml(markRow("box", outfit.smallPool?.max ?? 4))}`),
			markedProse(`<p>When you <strong><em>Have What You Need</em></strong>, move ${inlineMark("box", true)} from here to items below, or expend supplies to mark an additional ${inlineMark("box")}.</p>`),
			rule("fine"),
			ticks((outfit.smallItems ?? []).filter(printed).map(i => gearTick(i, "box"))),
			(outfit.smallGridItems ?? []).length ? ticks(outfit.smallGridItems.filter(printed).map(i => gearTick(i, "box")), { across: true }) : null,
			ownedSmall.length ? ticks(ownedSmall.map(i => gearTick(i, "box"))) : null,
			blanks(Math.max(2, 10 - ownedSmall.length), markHtml("box")),
		],
		foot: [
			small("Prosperity", outfit.steadingName ? `of ${escHtml(outfit.steadingName)}` : ""),
			ticks([prosperityRow(-1, "Gear is <em>crude</em>"), prosperityRow(0, ""), prosperityRow(1, "<em>x</em> = 1 piercing"), prosperityRow(2, "<em>x</em> = 2 piercing")]),
		],
	});
}

// ── Followers ────────────────────────────────────────────────────────────────────────────────

/**
 * What goes IN a number's frame: the number. A follower's armor and damage are often a number
 * with its reasons ("4 (size, agility)", "bronze knife d4 (hand)"), which a frame built for two
 * digits cannot hold; the frame takes the number or the die, and `statNotes` prints the rest.
 */
const armorNumber = armor => String(armor ?? "").match(/[+-]?\d+/)?.[0] ?? String(armor ?? "");
const damageDie = damage => String(damage ?? "").match(/\d*d\d+(?:\s*[+-]\s*\d+)?/)?.[0].replace(/\s+/g, "") ?? String(damage ?? "");
/** A damage's tags, the words in its brackets ("d6 (hand, grabby)"). */
const damageTags = damage => String(damage ?? "").match(/\(([^)]*)\)/)?.[1] ?? "";

/** The words a follower's frames left out, as one line under them; nothing when they left none. */
function statNotes(armor, damage) {
	const said = [
		String(armor ?? "") !== armorNumber(armor) ? `<strong>Armor</strong> ${printHtml(String(armor))}` : "",
		String(damage ?? "") !== damageDie(damage) ? `<strong>Damage</strong> ${printHtml(String(damage))}` : "",
	].filter(Boolean);
	return said.length ? note(said.join("; ")) : null;
}

/**
 * A follower's three frames as the Crew and the Animal Companion head them (Book I pp.143-144):
 * HP, Armor, Damage, each with the book's words in its foot ("Starts at 6 ea.", "See Type"). The
 * HP frame takes a number only where it is a fixed one (a crew's "6 each"); a follower's current
 * HP is left for a pencil, as it changes within a session.
 */
const followerFrames = ([hp, hpFoot], [armor, armorFoot], [damage, damageFoot], aside = []) => octs([
	{ top: "HP", value: hp ?? "", bottom: hpFoot },
	{ top: "Armor", value: armorNumber(armor), bottom: armorFoot },
	{ top: "Damage", value: damageDie(damage), bottom: damageFoot },
], { clean: true, aside });

/** A list the book gives as "Pick 1.", every choice ticked where picked, and a line for one of the player's own. */
function pickList(options, picked, { columns = false } = {}) {
	const listed = (options ?? []).includes(picked);
	return ticks([...(options ?? []).map(o => tick(o, o === picked)),
		{ marks: markHtml("box", !!picked && !listed), html: picked && !listed ? writtenHtml(escHtml(picked)) : BLANK_ROW }], { columns });
}

/** A trait the book sets as a tag, in italics ("attack-bird", "keen-eared"), not an option ("+4 HP"). */
const traitHtml = trait => (/^[a-z][a-z-]*$/.test(trait) ? `<em>${printText(trait)}</em>` : printHtml(trait));

/** What a Ranger picks when they take Beast of Legend, in the insert's words (Book I p.143). */
const BEAST_OF_LEGEND = ["They are <em>exceptional</em> (see Order Followers below)", "They get +4 HP and +1 armor", "They develop a unique ability or trait"];

function companionInsert(def, card, flags) {
	const mine = flags?.animalCompanion ?? {};
	// Every Ranger's playbook carries the insert; only one WITH a companion gets it (Book I
	// p.141: "the Ranger with the animal companion move").
	if (!def || !(card || mine.type)) return null;
	const name = card?.name ?? mine.name ?? "";
	return insert("Animal Companion", {
		note: "Ranger, you are accompanied by a beast, with whom you have bonded deeply and communicate without words. Treat it as a follower.",
		emblem: "companion",
		intro: [followerFrames(["", `Max. [${card?.hpMax ?? " "}]`], [card?.armor, "See Type"], [card?.damage, "See Type"], [
			person(INSERT_MARKS.paw, [`<strong>Name</strong> <span class="stonetop-print-fill stonetop-print-fill--value">${escHtml(name)}</span>`]),
			lines([mine.kind ? line("Kind", mine.kind) : null, line("Damage tags", damageTags(card?.damage))]),
		])],
		body: [
			section("Type", "Pick 1."),
			rule("fine"),
			...(def.types ?? []).map((type, i) => {
				const chosen = mine.type === type.slug;
				// A pick stored under an old name ticks the label the type prints now.
				const traits = new Set(chosen ? canonicalCompanionTraits(type, mine.traits) : []);
				const mandatory = type.mandatoryTrait ? [type.mandatoryTrait] : [];
				return entry([
					{ isName: true, mark: markHtml("box", chosen), html: `<span class="stonetop-print-type-name">${printHtml(type.label)}</span> <span class="stonetop-print-entry-plain">(${printHtml(String(type.examples ?? "").replace(/…$/, ""))}, ${chosen && mine.kind ? writtenHtml(escHtml(mine.kind)) : '<span class="stonetop-print-fill stonetop-print-fill--short"></span>'})</span>` },
					note(`<strong>HP</strong> ${escHtml(String(type.hp ?? ""))}; <strong>Armor</strong> ${printHtml(String(type.armor ?? ""))}; <strong>Damage</strong> ${printHtml(String(type.damage ?? ""))}`),
					{ isTickLine: true, html: [`Pick ${escHtml(String(type.pickCount ?? ""))} more:`,
						// In the book's order, the trait every one of the type has ticked where it falls.
						...[...(type.traits ?? []), ...mandatory.filter(t => !(type.traits ?? []).includes(t))]
							.map(t => tickWord(markHtml("box", mandatory.includes(t) || (chosen && traits.has(t)), t), `<span>${traitHtml(t)}</span>`))].join(" ") },
					blanks(1, markHtml("box")),
				], { rule: i ? "fine" : "none", indent: true });
			}),

			columnBreak(section("Instinct", "Pick 1.")),
			rule("fine"),
			pickList(def.instincts, card?.instinct ?? mine.instinct, { columns: true }),
			rule("heavy"),
			section("Cost", `Pick 1. <span class="stonetop-print-heading-end">${loyaltyHtml(card?.loyalty?.length)}</span>`),
			rule("fine"),
			pickList(def.costs, card?.cost ?? mine.cost),
			rule("heavy"),
			note("Each time you take Beast of Legend, pick 1:"),
			ticks(BEAST_OF_LEGEND.map(words => ({ marks: markHtml("box"), html: words }))),
		],
		foot: followerMovesFoot(def.moves ?? []),
	});
}

/** A crew's Supplies circles, a set per member, three sets to a line (Book I p.144). */
function supplyRows(sets) {
	const rows = [];
	for (let i = 0; i < sets.length; i += 3) rows.push(note(sets.slice(i, i + 3).map(n => marksHtml(markRow("circle", n))).join(" &emsp; ")));
	return rows;
}

function crewInsert(def, card, flags) {
	if (!def) return null;
	const mine = flags?.crew ?? {};
	const worn = new Set(labelsOf(card?.tags).length ? labelsOf(card.tags) : ["group", ...(mine.tags ?? [])]);
	const tags = [...new Set(["group", ...Object.values(def.backgroundTags ?? {}), ...(def.availableTags ?? [])])].sort();
	// The tags the insert does not print, written in on its blank lines (crew-write-ins.js, THE rule).
	const printed = { availableTags: tags };
	const writeIns = [...crewWriteInTags(mine.tags, printed), ...crewWriteInOverflow(mine.tags, printed)].filter(Boolean);
	// The book leaves three lines for tags of the crew's own.
	const blankTags = Math.max(0, 3 - writeIns.length);
	const individuals = (mine.individuals ?? []).filter(i => i && (i.name || crewPersonTraits(i)));
	const each = card?.memberHp ?? card?.hpStaticValue ?? def.hp;
	const crewName = card?.name ?? mine.name;
	const tagWord = (t, on) => tickWord(markHtml("box", on, t), `<span><em>${printText(t)}</em></span>`);
	return insert("Crew", {
		note: "Marshal, your Crew is a half-dozen strong by default. Treat them as a follower with the <em>group</em> tag. All starting values here are subject to change in play.",
		emblem: "crew",
		intro: [followerFrames([each, `Starts at ${def.hp ?? 6} ea.`], [card?.armor ?? def.armor, `Starts at ${def.armor ?? 0}`],
			[card?.damage ?? def.damageDie, `Starts at ${def.damageDie ?? "d6"}`],
			crewName ? lines([line("Name", crewName)]) : []),
		statNotes(card?.armor ?? def.armor, card?.damage ?? def.damageDie)],
		body: [
			section("Tags", `Your crew starts with <em>group</em>, a tag granted by your background, plus ${def.additionalTagCount ?? 2} more of your choice.`),
			rule("fine"),
			{ isTickLine: true, html: tags.map(t => tagWord(t, worn.has(t))).join(" ") },
			{ isTickLine: true, html: [...writeIns.map(t => tickWord(markHtml("box", true, t), writtenHtml(escHtml(t)))),
				...Array.from({ length: blankTags }, () => tickWord(markHtml("box"), '<span class="stonetop-print-fill"></span>'))].join(" ") },
			{ isTickLine: true, html: tickWord(markHtml("box", !!card?.exceptional, "exceptional"), "<span><em>exceptional</em> (requires Heroes to the Last)</span>") },
			rule("heavy"),
			section("Instinct", "Pick 1."),
			rule("fine"),
			pickList(def.instincts, card?.instinct ?? mine.instinct),
			rule("heavy"),
			section("Cost", `Pick 1. ${loyaltyHtml(card?.loyalty?.length)}`),
			rule("fine"),
			pickList(def.costs, card?.cost ?? mine.cost),
			rule("heavy"),
			section("Inventory", `3 ${inlineMark("diamond", true)} or fewer is a light load; 4-6 ${inlineMark("diamond", true)} is a normal load; 7-9 ${inlineMark("diamond", true)} is a heavy load.`),
			rule("fine"),
			ticks((card?.gear ?? def.inventory ?? []).map(g => gearTick(g))),
			// A set of uses for each of the half-dozen, as the book rows them, three to a line.
			...supplyRows((card?.supplySets ?? []).length ? card.supplySets.map(set => (set.pips ?? []).length) : Array(6).fill(4)),
			blanks(6, markHtml("diamond"), { across: true }),

			columnBreak(section("Individuals", "When one stands out, give them a name, a tag, and one or more traits.")),
			// Six cells, as the book rules them; each named one written into a cell of its own.
			cells(INSERT_MARKS.portrait, [...individuals.map(i => [escHtml(i.name || ""), escHtml(crewPersonTraits(i) || "")].filter(Boolean).join("<br>")),
				...Array.from({ length: Math.max(0, 6 - individuals.length) }, () => "")]),
			note(`<strong>Names:</strong> ${printText((def.individualOptions?.names ?? []).join(", "))}`),
			note(`<strong>Tags:</strong> <em>${printText((def.individualOptions?.tags ?? []).join(", "))}</em>`),
			note(`<strong>Traits:</strong> ${printText((def.individualOptions?.traits ?? []).join(", "))}`),
		],
		foot: followerMovesFoot(),
	});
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
		const words = (row.options ?? []).map(o => tickWord(markHtml("box", picks.has(o), o), `<span>${printHtml(o)}</span>`));
		// The first line ends on a box and a line for pronouns of the player's own, as the book's does.
		const own = i === 0 ? [...picks].find(p => !(row.options ?? []).includes(p) && !rows.slice(1).some(r => (r.options ?? []).includes(p))) : null;
		const writeIn = i === 0 ? [tickWord(markHtml("box", !!own), own ? writtenHtml(escHtml(own)) : '<span class="stonetop-print-fill stonetop-print-fill--short"></span>')] : [];
		return { isTickLine: true, html: [lead ? escHtml(lead) : "", ...words, ...writeIn].filter(Boolean).join(" ") };
	});
}

function initiatesInsert(playbook, cards, flags) {
	const background = initiateBackground(playbook?.backgrounds);
	if (!background || flags?.background?.selected !== background.slug) return null;
	const byslug = new Map(cards.filter(c => c.ftype === "initiate").map(c => [c.slug, c]));
	return insert("Initiates of Danu", {
		note: "Blessed, if you took the Initiate background, then you chose 2 or 3 of the following as your fellow initiates. Mark those you picked and treat them as followers. Cross off the others.",
		emblem: "initiates",
		body: background.choices.options.map((option, i) => {
			const card = byslug.get(option.slug);
			const details = flags.initiateDetails?.[option.slug] ?? {};
			const rowPicks = new Set([details.pronoun, ...Object.values(details.rows ?? {})].filter(Boolean));
			// The player's own Moves for them where they wrote some, as their card has them.
			const moves = initiateMoves(details, option).split("\n").filter(Boolean);
			const max = card?.hpMax ?? option.hp;
			return entry([
				person(INSERT_MARKS.portrait, [
					`${markHtml("box", initiateActive(flags, option.slug))}<span class="stonetop-print-person-name">${escHtml(INITIATE_HEADINGS[option.slug]?.title ?? "") || printHtml(option.label)}</span>`,
					option.subtitle ? `<em>${printHtml(option.subtitle)}</em>` : "",
				], { named: true }),
				// The frame is for their HP now, left for a pencil; the maximum is printed in its foot.
				octs([{ top: "HP", value: "", bottom: `Max. ${max ?? ""}` }], { clean: true, float: true }),
				note(`<strong>HP</strong> ${escHtml(String(max ?? ""))}; <strong>Armor</strong> ${printHtml(String(card?.armor ?? option.armor ?? 0))}`),
				note(`<strong>Damage</strong> ${printHtml(card?.damage ?? option.damage ?? "")}`),
				note(`<strong>Instinct</strong> ${printHtml(card?.instinct ?? option.instinct ?? "")}`),
				moves.length ? ticks(moves.map(m => ({ marks: markHtml("arrow"), html: printText(m) })), { arrows: true }) : null,
				note(`<strong>Cost</strong> ${printHtml(card?.cost ?? option.cost ?? "")}; ${loyaltyHtml(card?.loyalty?.length)}`),
				...initiateRows(option, rowPicks),
			], { rule: i ? "heavy" : "none" });
		}),
		foot: followerMovesFoot(),
	});
}

/** The book's blank Follower block (p.147), filled from a card where there is one. */
function followerBlock(card, i) {
	const tags = labelsOf(card?.tags);
	const group = tags.includes("group");
	const fill = value => `<span class="stonetop-print-fill stonetop-print-fill--value">${value == null ? "" : escHtml(String(value))}</span>`;
	const moves = card?.movesLines ?? [];
	const gear = (card?.gear ?? []).map(g => ({ marks: markHtml("diamond"), html: printHtml(g.label ?? "") }));
	return entry([
		// Their HP now is a pencil's; the frame is empty, as the book's is.
		octs([{ top: "HP", value: "" }], { clean: true, float: true }),
		person(INSERT_MARKS.portrait, [
			`<strong>Name</strong> ${fill(card ? (card.name ?? card.label ?? "") : null)}`,
			`<strong>Tags</strong> ${fill(card ? tags.filter(t => t !== "group").join(", ") : null)}`,
		]),
		ticks([tick("exceptional", !!card?.exceptional), tick("group", group)].map(t => ({ ...t, html: `<em>${t.html}</em>` })), { inline: true }),
		lineRow([{ label: "Max. HP", value: card ? `${card.hpMax ?? ""}` : "" }, { label: "Armor", value: card?.armor ?? "" }]),
		lineRow([{ label: "Damage", value: card?.damage ?? "" }]),
		lineRow([{ label: "Instinct", value: card?.instinct ?? "" }]),
		{ ...ticks([...moves.map(m => ({ marks: markHtml("arrow"), html: printText(m) })),
			...blankRows(3 - moves.length, markHtml("arrow"))], { arrows: true }), label: "Moves" },
		lineRow([{ label: "Cost", value: card?.cost ?? "" }], loyaltyHtml(card?.loyalty?.length)),
		note("<strong>Gear</strong>"),
		ticks([...gear, ...blankRows(6 - gear.length, markHtml("diamond"))], { across: true }),
		lineRow([{ label: "Notes", value: card?.notes ?? "" }]),
	], { rule: i ? "" : "none" });
}

function followersInsert(cards) {
	const own = cards.filter(c => c.ftype === "custom" || c.ftype === "beast");
	// The book prints two blank blocks; a character with one follower still gets one to fill.
	const blocks = [...own, ...Array.from({ length: Math.max(0, 2 - own.length) }, () => null)];
	return insert("Followers", {
		layout: "followers",
		body: blocks.map(followerBlock),
		foot: PLAYER_AGENDA.flatMap((part, i) => [
			i ? rule("fine") : null,
			section(part.title),
			part.items ? bulletList(part.items) : prose(part.paragraphs.map(p => `<p>${escHtml(p)}</p>`).join("")),
		]),
	});
}

// ── Invocations, post-death, homebrew ────────────────────────────────────────────────────────

function invocationsInsert(invocations) {
	const def = invocations?.def;
	if (!def?.options?.length) return null;
	const known = new Set(invocations.selected ?? []);
	return insert("Invocations", {
		note: `Lightbearer, you start knowing ${def.startingCount ?? 2} Invocations. Each time you reach an even-numbered level, learn 1 new Invocation.`,
		emblem: "invocations",
		intro: [prose("<p>While one Invocation is <em>ongoing</em>, you can't use another. You can end an Invocation whenever you wish, and it will end immediately if your holy light is extinguished. An invocation's range is equal to that of its light source.</p>")],
		body: def.options.map((o, i) => entry([
			{ isName: true, mark: markHtml("box", known.has(o.slug)), html: `${printHtml(o.label)}${o.ongoing ? ' <span class="stonetop-print-entry-plain">(<em>ongoing</em>)</span>' : ""}` },
			prose(o.description),
		], { rule: i ? "fine" : "none" })),
	});
}

function postDeathInsert(snapshot) {
	const active = snapshot.postDeathInsert?.activeInsert;
	if (!active) return null;
	const moves = (snapshot.moves ?? []).find(c => c.key === "post-death")?.moves ?? active.moves ?? [];
	return insert(active.name, {
		intro: [prose(active.description)],
		body: [
			...(active.instinct?.options?.length ? [sub("Instinct", "Choose 1."), ticks(active.instinct.options.map(o => ({
				marks: markHtml("box", !!o.selected),
				html: `<strong>${printText(o.word)}</strong> ${printText(o.description)}`,
			})))] : []),
			active.masterTask ? lines([line("Your master's task", active.masterTask)]) : null,
			active.tether ? lines([line("Your tether", active.tether)]) : null,
			...loreBlocks(active.lore, { nested: true }),
			...(moves.length ? [columnBreak(sub("Moves")), ...moves.map(m => ({ isMove: true, move: moveEntry(m, "", "") }))] : []),
		],
	});
}

function homebrewInsert(view) {
	return insert(view.name, {
		note: view.form ? (view.form.wearing ? `(${view.form.on})` : "") : "",
		intro: [prose(view.description)],
		body: [
			...loreBlocks(view.lore, { nested: true }),
			...(view.moveGroups ?? []).flatMap(group => [
				sub(group.title ?? "Moves", group.note ?? ""),
				...(group.moves ?? []).map(m => ({ isMove: true, move: moveEntry(m, m.requiresLabel ? `(Requires ${m.requiresLabel})` : "", "") })),
			]),
		],
	});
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
 * @param {string|null} [input.emblem]   the playbook's emblem, for the inserts of its own (print-document.js#emblemFor)
 * @returns {object[]} each `{ title, head, body, foot, ... }` (`insert`), its columns one chain
 */
export function buildInserts({ snapshot, playbook = null, followers = [], invocations = null, insertFlags = {}, emblem = null } = {}) {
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
	].filter(Boolean).map((ins, i) => ({
		...ins,
		emblem: ins.emblemAt && emblem ? emblem : "",
		// Each insert's two columns are one list (print-fit-dom.js#pourChains), named apart from
		// the other inserts of the same character's run.
		chain: `insert-${i}`,
	}));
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
