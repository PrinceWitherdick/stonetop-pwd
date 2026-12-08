// ARCANA and TREASURES as cards to cut out: each card's front, and its back beside it where it has
// one, so a reader cuts the two out as one piece and folds it along the dashed line between them.
// Every card chosen shares one run of pages, packed onto a grid of card-sized slots
// (styles/stonetop-print.css, "Cards").
//
// A card is the card itself, not anyone's copy of it: its tracks and boxes print empty, as a card
// dealt from the deck has them. Who has marked what is the character sheet's business.
//
// PURE: gathered cards in (print-document.js#gatherArcanum, #gatherTreasure), pages out.

import { blanks, flat, note, prose, ticks } from "./print-blocks.js";
import { markHtml, markRow, printHtml, printText } from "./print-text.js";
import { escHtml, stripHtmlToText } from "../utils/strings.js";

/**
 * The page's grid: four slots across and two down, each a playing card on its side's paper
 * (2.5 by 3.5in). Every card is a whole number of slots.
 */
const CARD_GRID = Object.freeze({ cols: 4, rows: 2 });

/**
 * A face's size in slots: a playing card, two side by side (a card on its side, about a quarter
 * sheet), and a block of four (a half sheet, as long as the page is tall). A card's two faces are
 * one size, so they fold onto each other.
 */
const CARD_SIZES = Object.freeze({
	small: Object.freeze({ cols: 1, rows: 1 }),
	wide:  Object.freeze({ cols: 2, rows: 1 }),
	large: Object.freeze({ cols: 2, rows: 2 }),
});

/**
 * How a face of each size is filled, for choosing a card's size without a browser: the characters
 * of body text a line holds across it, and the lines it holds down it. A card takes the smallest
 * size that holds its fuller face (faceLines). Calibrated headless against the real fit pass over
 * every shipped arcanum and treasure at every size (tests/fixtures/print/card-sizes.json), so that
 * no face is given a size it overflows, at the cost of a few that would have fitted one smaller. A
 * face too full even for the largest is cut short, and the print window says so
 * (print-fit-dom.js#fitDocument).
 *
 * In that measurement a playing card's fullest face that fits takes 28.5 of these lines and its
 * emptiest that overflows 27, a wide card's 23.9 and 26.4; 8 of the 250 shipped cards are given a
 * size larger than they need. The largest card is the last resort, and holds every face with room
 * to spare.
 */
const FACE_ROOM = Object.freeze([
	["small", Object.freeze({ perLine: 54, lines: 26 })],
	["wide", Object.freeze({ perLine: 118, lines: 25 })],
]);

/** What a mark takes in a line of words, in characters. */
const MARK_CHARS = 2;
/** A block's space under it, in lines. */
const BLOCK_SPACE = 0.5;
/** A card's name is set larger than the body: the lines of body its own lines take. */
const NAME_SCALE = 1.45;

/** A run of the book's ◇, one for each load a thing carries. */
const loadMarks = weight => markRow("diamond", Math.max(0, Math.trunc(Number(weight) || 0)));

/**
 * A card's head: its mark (a major arcanum's art), its name, and the line under the name that
 * says what kind of thing it is (its load, its tags).
 */
const cardHead = (name, tags = "", icon = "") => ({ isCardHead: true, icon: icon ?? "", html: printText(name), tags });

/**
 * The thing an arcanum is when carried (`front.item`, `back.item`): its load, the name it goes by
 * in an inventory where that is not the card's own, and its tags.
 */
function itemLine(item, title) {
	if (!item) return "";
	const parts = [];
	const load = loadMarks(item.weight);
	if (load) parts.push(load);
	const name = String(item.name ?? "").trim();
	if (name && name !== String(title ?? "").trim()) parts.push(printText(name));
	const tags = printHtml(item.note ?? "");
	if (stripHtmlToText(tags)) parts.push(tags);
	return parts.join(" ");
}

/**
 * A track of circles to mark, as an arcanum's back or a thing's uses defines one: its name, then
 * its circles, each with its word where the track names every circle ("youthful, mature,
 * elderly"). A track whose length is a stat ("Souls", up to your CON) has no fixed number of
 * circles, so it prints as lines to write on, as the card asks ("Write their names here").
 */
function trackBlock(resource) {
	if (!resource) return null;
	const title = String(resource.title ?? "").trim();
	const label = title ? `<strong>${printText(title)}</strong> ` : "";
	const max = Math.trunc(Number(resource.max) || 0);
	if (max > 0) {
		const labels = Array.isArray(resource.labels) ? resource.labels : [];
		const named = labels.length === max && labels.every(l => String(l ?? "").trim());
		const circles = named
			? labels.map(l => `${markHtml("circle", false, l)} ${printText(l)}`).join(" ")
			: markRow("circle", max);
		return note(`${label}${circles}`);
	}
	const stat = String(resource.maxStat ?? "").trim();
	if (!stat) return null;
	// Three lines: a stat is at most +3 on a sheet.
	return [note(`${label}(as many as your ${escHtml(stat.toUpperCase())})`), blanks(3)];
}

/** An arcanum's unlock: its lead-in, then its requirements, each with a box per time it is marked. */
function unlockBlocks(unlock) {
	if (!unlock) return [];
	const rows = [];
	const out = [];
	const flush = () => { if (rows.length) out.push(ticks(rows.splice(0))); };
	if (stripHtmlToText(unlock.description ?? "")) out.push(prose(unlock.description));
	for (const req of unlock.requirements ?? []) {
		if (req?.type === "text") {
			flush();
			if (stripHtmlToText(req.content ?? "")) out.push(prose(req.content));
			continue;
		}
		const words = printHtml(req?.description ?? "");
		if (!stripHtmlToText(words)) continue;
		rows.push({ marks: markRow("box", Math.max(1, Math.trunc(Number(req.max) || 1))), html: words });
	}
	flush();
	return out;
}

/** An arcanum's front: the thing as it is found. */
function arcanumFront({ name, icon, front = {} }) {
	const title = front.title || name;
	return flat([
		cardHead(title, itemLine(front.item, title), icon),
		stripHtmlToText(front.description ?? "") ? prose(front.description) : null,
		...unlockBlocks(front.unlock),
	]);
}

/** Words as a reader counts them: lower case, without tags, marks or punctuation. */
const wordsOf = html => stripHtmlToText(String(html ?? "")).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The share of a condensed move's words the back's own words already hold, from which it is
 * judged a retelling (0.89 and up among the shipped minors) or a move the back never states (0.70
 * and under: A huge wooden sphere's draught, A half-buried plaque's choices). Measured over every
 * shipped arcanum, 2026-12-08.
 */
const RETOLD = 0.8;

/**
 * Whether a condensed move (`back.move`, the Arcana tab's handle to roll it by) says only what the
 * back's words already say. Most shipped minors carry both, the book's card text and a shorter
 * retelling of the same move, and the card printed both, one after the other.
 */
function moveRetold(move, backHtml) {
	const back = new Set(wordsOf(backHtml));
	const said = wordsOf(`${move?.name ?? ""} ${move?.description ?? ""}`);
	return back.size > 0 && said.length > 0 && said.filter(w => back.has(w)).length / said.length >= RETOLD;
}

/** An arcanum's back: what it becomes once its mysteries are unlocked. */
function arcanumBack({ back = {} }) {
	const title = back.title || "";
	const move = moveRetold(back.move, back.description) ? null : back.move;
	return flat([
		cardHead(title, itemLine(back.item, title)),
		trackBlock(back.item?.resource),
		// Above the words, which speak of it as above ("mark the next age above", Redwood Basin).
		trackBlock(back.resource),
		stripHtmlToText(back.description ?? "") ? prose(back.description) : null,
		move?.name ? note(`<strong><em>${printText(move.name)}</em></strong>`) : null,
		move && stripHtmlToText(move.description ?? "") ? prose(move.description) : null,
	]);
}

/**
 * A treasure's one face, from its readout (item/item-readout.js#buildItemReadout) as a GM reads
 * it, an unidentified artifact's lore included (print-document.js#gatherTreasure): its load, uses
 * and armor beside its name, its tags and Value under it, then what is known of it.
 */
function treasureFace({ name, readout = {}, concealed = "" }) {
	const art = readout.artifact ?? {};
	const head = [
		loadMarks(readout.weight),
		readout.small ? "small" : "",
		readout.armor ? escHtml(readout.armor) : "",
	].filter(Boolean).join(", ");
	return flat([
		cardHead(name, head),
		stripHtmlToText(readout.note ?? "") ? note(printHtml(readout.note)) : null,
		readout.uses ? trackBlock({ title: readout.uses.title, max: readout.uses.max, labels: readout.uses.marks?.map(m => m.label) }) : null,
		art.concealed && concealed ? note(`<em>${escHtml(concealed)}</em>`) : null,
		art.hint ? note(`<em>${printText(art.hint)}</em>`) : null,
		stripHtmlToText(art.lore ?? "") ? prose(art.lore) : null,
		art.lead ? note(`<strong>Lead</strong> ${printText(art.lead)}`) : null,
		stripHtmlToText(readout.description ?? "") ? prose(readout.description) : null,
	]);
}

/**
 * The lines markup takes in a column `perLine` characters wide: each paragraph, list row and
 * line break starts a line of its own, and a mark counts as a few characters.
 */
function linesOf(html, perLine, extra = 0) {
	const marked = String(html ?? "").replace(/<img\b[^>]*>|<svg\b[\s\S]*?<\/svg>/gi, "x".repeat(MARK_CHARS));
	return marked.split(/<\/(?:p|li|h\d)>|<br\s*\/?>|<(?:ul|ol)>/i)
		.map(piece => stripHtmlToText(piece).length)
		.filter(Boolean)
		.reduce((sum, chars) => sum + Math.ceil((chars + extra) / perLine), 0);
}

/**
 * The lines a face's blocks take at `perLine` characters a line: a rough measure, for choosing a
 * card's size (FACE_ROOM), not for laying one out.
 */
function faceLines(blocks = [], perLine) {
	let total = 0;
	for (const block of blocks) {
		total += BLOCK_SPACE;
		if (block.isCardHead) {
			total += linesOf(block.html, perLine / NAME_SCALE) * NAME_SCALE + linesOf(block.tags, perLine);
			continue;
		}
		total += linesOf(block.html, perLine);
		for (const option of block.options ?? []) total += Math.max(1, linesOf(option.html, perLine, MARK_CHARS * 2));
	}
	return total;
}

/** The size of card whose faces hold `faces`: the smallest that holds the fullest of them (FACE_ROOM). */
function cardSize(faces = []) {
	const fits = ({ perLine, lines }) => faces.every(face => faceLines(face.blocks, perLine) <= lines);
	return FACE_ROOM.find(([, room]) => fits(room))?.[0] ?? "large";
}

/** A card from its faces, front first, sized to the fuller. */
function card(name, faces) {
	const kept = faces.filter(face => face.blocks.length);
	return { name, size: cardSize(kept), faces: kept };
}

/**
 * One gathered arcanum as a card: its front, and its back where the printout may carry it.
 *
 * @param {object} arcanum  gathered (print-document.js#gatherArcanum)
 * @param {object} [opts]
 * @param {boolean} [opts.arcanaArt]  head a major's front with its art (the print window's Print
 *   Arcana Pictures); off, the card is its words alone. Its size is chosen from the words either way.
 */
export function arcanumCard(arcanum, { arcanaArt = true } = {}) {
	const faces = [{ side: "front", blocks: arcanumFront(arcanaArt ? arcanum : { ...arcanum, icon: "" }) }];
	if (arcanum.back) faces.push({ side: "back", blocks: arcanumBack(arcanum) });
	return card(arcanum.name, faces);
}

/** One gathered treasure as a card of one face. */
export function treasureCard(treasure) {
	return card(treasure.name, [{ side: "front", blocks: treasureFace(treasure) }]);
}

/** The slots a card takes on the grid: its size, twice across when its back is beside its front. */
export function cardFootprint({ size, faces = [] }) {
	const one = CARD_SIZES[size] ?? CARD_SIZES.small;
	return { cols: one.cols * Math.max(1, faces.length), rows: one.rows };
}

/** The first place on `taken` (rows of booleans) with room for `cols` by `rows`, or null. */
function roomOn(taken, cols, rows) {
	for (let row = 0; row + rows <= CARD_GRID.rows; row++) {
		for (let col = 0; col + cols <= CARD_GRID.cols; col++) {
			let free = true;
			for (let r = row; free && r < row + rows; r++) {
				for (let c = col; free && c < col + cols; c++) free = !taken[r][c];
			}
			if (free) return { row, col };
		}
	}
	return null;
}

/**
 * The cards placed on pages: each at the first place with room for it on any page so far, else on
 * a new page. A card that leaves a hole (a pair after a single in the last slot of a row) has the
 * hole filled by the next card that fits it, so a run of mixed cards wastes no more paper than it
 * must. Places are counted from 1, as the stylesheet's grid lines are.
 *
 * @param {object[]} cards  each `{ size, faces }` (arcanumCard, treasureCard)
 * @returns {object[][]} the pages, each its cards with `{ col, row, cols, rows }`
 */
export function packCards(cards = []) {
	const pages = [];
	for (const one of cards) {
		const { cols, rows } = cardFootprint(one);
		let page = null;
		let at = null;
		for (const open of pages) {
			at = roomOn(open.taken, cols, rows);
			if (at) { page = open; break; }
		}
		if (!page) {
			page = { taken: Array.from({ length: CARD_GRID.rows }, () => Array(CARD_GRID.cols).fill(false)), cards: [] };
			pages.push(page);
			at = roomOn(page.taken, cols, rows);
		}
		for (let r = at.row; r < at.row + rows; r++) {
			for (let c = at.col; c < at.col + cols; c++) page.taken[r][c] = true;
		}
		page.cards.push({ ...one, col: at.col + 1, row: at.row + 1, cols, rows, pair: one.faces.length > 1 });
	}
	return pages.map(page => page.cards);
}

/**
 * Every chosen card on one run of pages.
 *
 * @param {object[]} cards  arcanumCard / treasureCard results, in the order chosen
 */
export function buildCardPages(cards = []) {
	if (!cards.length) return [];
	const owner = cards.length === 1 ? cards[0].name : "Cards";
	return packCards(cards).map(placed => ({ kind: "cards", owner, cards: placed }));
}
