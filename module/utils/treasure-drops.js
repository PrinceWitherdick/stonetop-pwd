// Make the treasures described in Book II journals (the "Artifacts", "Curiosities and
// wonders", "Treasures of the Golden Oak" and flora "Sample specimens" sections)
// draggable onto a character sheet or the Items sidebar as inventory items — and, while
// we're there, restore the ◇ load-weight and ○ uses the rulebook prints beside each
// item (both were dropped when the book was extracted into the journals).
//
// The weights/uses live in a catalog recovered straight from the Book II PDF (see
// module/data/treasure-catalog.js and scripts/local/treasures/). This enhancer matches
// each rendered treasure line back to its catalog entry by the item's name, stamps a
// small ◇/○ badge onto the line, and wires the line (and, for the couple of compound
// entries, per-item chips) to emit a native Foundry `{type:"Item", data}` drop that the
// character sheet's inventory branch and the Items directory both already understand.
import { TREASURE_CATALOG } from "../data/treasure-catalog.js";
import { QUALITY_TERMS } from "../data/gear-terms.js";
import { buildInventoryItemData } from "./inventory-item-data.js";
import { buildUsesResource } from "./gear-note.js";
import { escHtml, slugify, stripHtmlToText } from "./strings.js";
import { book2ArtSrc } from "../book2-art/art-root.js";
import { isInJournalEditor } from "./journal-editor-guard.js";
import { STONETOP_ITEM_ICONS } from "./item-icon.js";
import { SYSTEM_ID } from "../system-id.js";
import { countOf } from "./plural.js";

const norm = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// catalog grouped by section (journal entry name) → origin → entries (usually one; two
// for the split compounds). Built once.
const BY_SECTION = new Map();
for (const e of TREASURE_CATALOG) {
	const sec = norm(e.section);
	if (!BY_SECTION.has(sec)) BY_SECTION.set(sec, new Map());
	const byOrigin = BY_SECTION.get(sec);
	const key = norm(e.origin);
	if (!byOrigin.has(key)) byOrigin.set(key, { origin: e.origin, originNorm: key, items: [] });
	byOrigin.get(key).items.push(e);
}
// origin groups per section, sorted longest-origin-first so a line matches its most
// specific treasure (e.g. prefer "A silver sarcophagus…" over a shorter coincidence).
const GROUPS_FOR = new Map();
for (const [sec, byOrigin] of BY_SECTION) {
	GROUPS_FOR.set(sec, [...byOrigin.values()].sort((a, b) => b.originNorm.length - a.originNorm.length));
}
// Fallback pool (all groups) for when the journal's entry name can't be resolved.
const ALL_GROUPS = [...GROUPS_FOR.values()].flat().sort((a, b) => b.originNorm.length - a.originNorm.length);

/**
 * Origin groups to match a journal against. Scoped strictly to the journal's entry name
 * so treasure-shaped lines in unrelated journals aren't decorated; only when the entry
 * name can't be resolved at all do we fall back to the (specific) global pool.
 */
function groupsFor(entryName) {
	if (entryName == null || entryName === "") return ALL_GROUPS;
	return GROUPS_FOR.get(norm(entryName)) ?? [];
}

/** The catalog origin group whose name begins `text`, longest match first, or null. */
function matchGroup(text, groups) {
	for (const g of groups) {
		if (text === g.originNorm || text.startsWith(g.originNorm + " ")) return g;
	}
	return null;
}

/**
 * The Book II illustration for a treasure, or null when this world hasn't got it.
 *
 * The art is extracted from the GM's own PDF by the "Import Book Art" macro into a durable
 * folder (`book2ArtRoot`). Which of those files actually exist is published to the
 * world-scoped `treasureArt` index by the GM-side passes (the macro, and book2-art/reapply.js
 * on load), each mapped to its path within the folder — a player can't browse the filesystem,
 * so reading the index is both the only way to know AND synchronous, which matters because
 * the drop payload has to be built inside the dragstart handler.
 *
 * Returns null unless the slug is in the index, so an item never points at a missing file
 * (a world that never imported the art just gets Foundry's default item icon, as before).
 */
function treasureArtSrc(slug) {
	if (!slug) return null;
	const settings = globalThis.game?.settings;
	// guarded: this module is unit-tested outside Foundry, and the setting is absent in a
	// world running an older system version that hasn't registered it yet
	if (!settings?.settings?.has?.(`${SYSTEM_ID}.treasureArt`)) return null;
	try {
		const out = settings.get(SYSTEM_ID, "treasureArt")?.[slug];
		return out ? book2ArtSrc(out) : null;
	} catch (_) {
		return null;
	}
}

/** The words Book II sets in italics in a treasure's tag line: the qualities, and two it never defines. */
const TAG_WORDS = new RegExp(`\\b(?:${[...Object.keys(QUALITY_TERMS), "clumsy", "ingested"].join("|")})\\b`, "g");

/**
 * A treasure's tag line set as the book sets it: the quality words italic, and everything counted or
 * explained upright ("+1 damage", "2 piercing", "5 hours", "ignores armor", "Value 2"). Not
 * gear-note.js#wrapGearNoteTerms, which dresses typed text and so only a term that is a whole part:
 * not "magical (?)", nor "crude and Value 0 as-is".
 */
function treasureTags(line) {
	return escHtml(line).replace(TAG_WORDS, "<em>$&</em>");
}

/**
 * What a treasure's circles count, as Book II prints it: a unit after them ("○○○ hours", "○○○ uses"), or
 * a pool's name before them ("Blood ○○○").
 */
function usesWords({ usesTitle, usesLabel }) {
	return usesTitle ? { title: usesTitle, unit: null } : { title: null, unit: usesLabel || "uses" };
}

/**
 * Build the native Foundry drop data for one catalog entry: a `move`/`inventory` Item
 * whose system + flags carry the recovered column, weight, note (tags + Value) and uses
 * track, plus the book's illustration when this world has imported it. Treasures the book
 * doesn't draw carry no img, so Foundry gives the item its default icon (we never invent
 * one). Immobile treasures (no ◇, can't be carried) are recorded in the small column with
 * their "immobile" tag intact. The character sheet's `_onDropItemCreate` re-plants it as an
 * `inventory-custom` item; the Items sidebar stores it as a world item.
 */
export function treasureItemData(entry) {
	const column = entry.column === "regular" ? "regular" : "small";
	const rawNote = [entry.note, entry.value ? `Value ${entry.value}` : null].filter(Boolean).join(", ");
	const note = treasureTags(rawNote);
	// Stripped once for both readers below, through the system's one strip-HTML helper: a
	// catalog note reaches here as authored prose, and decoding its entities is that job.
	const noteText = stripHtmlToText(rawNote);
	const armor = treasureArmor(noteText);
	const shield = treasureIsShield(entry.name, noteText);
	let resource = null;
	if (entry.uses > 0) {
		resource = buildUsesResource(entry.uses, false);
		const { title, unit } = usesWords(entry);
		resource.title = title;
		if (unit) resource.labels[entry.uses - 1] = unit;
	}
	const data = buildInventoryItemData({
		name: entry.name, column, weight: entry.weight, note, resource, armor, shield, moveType: "inventory", isTreasure: true,
		// The book's own illustration when this world has imported it; otherwise null, so
		// buildInventoryItemData omits it and the item takes Foundry's default icon.
		img: treasureArtSrc(entry.slug),
		// And the book's own text, into the p.430 "fuller write-up" slot. That field rather
		// than `system.description` because it is the one the gear row already prints AND the
		// one the identify ladder already conceals: a treasure the GM lands as an unidentified
		// artifact must not hand over its custom move with the picture. `state` is deliberately
		// left off — the write-up travels with every treasure, and whether this particular find
		// starts hidden is the drop's call (addDroppedInventoryItem reads `hideArtifact`), not
		// the catalog's. Entries the book prints no prose for pass undefined and get no field.
		artifact: entry.writeup ? { lore: entry.writeup } : null,
	});
	// Mirror the gear metadata into flags.stonetop as well, so addDroppedInventoryItem
	// resolves it whichever source it reads first, and a sidebar copy keeps a slug.
	// NB: `flags.stonetop.slug` is the item's own name-slug (what the gear code matches on),
	// NOT the catalog's section-qualified slug that names the art file — art is resolved
	// here, at drag time, and baked into `data.img`, so nothing downstream needs that one.
	data.flags = { stonetop: { slug: slugify(entry.name), inventoryColumn: data.system.inventoryColumn, isTreasure: true } };
	if (data.system.weight != null) data.flags.stonetop.weight = data.system.weight;
	if (data.system.note) data.flags.stonetop.note = data.system.note;
	if (data.system.resource) data.flags.stonetop.resource = data.system.resource;
	if (data.system.armor) data.flags.stonetop.armor = data.system.armor;
	if (data.system.shield) data.flags.stonetop.shield = true;
	return data;
}

/**
 * The armor a treasure's own tag line states, in the `{base}`/`{modifier}` shape
 * CharacterInventory.calculateArmor reads — or null, which is nearly every treasure.
 *
 * The book writes worn body armor as a bare value ("2 armor, warm, cumbersome") and a shield
 * or a bonus with a sign ("+1 armor"), and that is exactly the base/modifier split: base is the
 * best-one-wins worn value, modifier adds on top. The catalog carries that line verbatim, so the
 * tag line is the statement of record and no treasure needs its armor hand-authored.
 *
 * Derived here rather than from a new catalog field so the drag path and the generated pack item
 * cannot disagree — tests/pack/treasure-items.test.js pins the two together, and a hand-edited
 * pack file is exactly what that test exists to catch.
 *
 * Requires a DIGIT before the word, so the several treasures whose prose says "ignores armor"
 * or "immune to armor" are not read as granting any.
 */
function treasureArmor(noteText) {
	const m = /(^|[\s,(])(\+)?(\d+)\s*armou?r\b/i.exec(noteText);
	if (!m) return null;
	const n = Number(m[3]);
	if (!(n > 0)) return null;
	return m[2] ? { modifier: n } : { base: n };
}

/**
 * Is this treasure a SHIELD — i.e. does it also buy "+1 Readiness on a 7+ to Defend" (p.216)?
 *
 * Read off the tag line, which is where the book states it ("…+1 Readiness of a Defend 7+…"),
 * AND requiring the thing to actually be called a shield. Both halves matter: the Readiness
 * clause alone would catch a move or a trinket that grants Readiness without being a shield,
 * and the name alone would catch a shield-shaped ornament that grants nothing. Derived rather
 * than hand-authored for the same reason the armor is — see treasureArmor.
 */
function treasureIsShield(name, noteText) {
	return /\bshield\b/i.test(String(name ?? "")) && /readiness/i.test(noteText);
}

function writeDrag(ev, entry) {
	ev.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", data: treasureItemData(entry) }));
	ev.dataTransfer.effectAllowed = "copy";
}

// The ◇/○ glyph badge the book prints beside a treasure. Weight = ◇×N (small = one small
// ▫, immobile = a dolly), uses = ○×N with any label ("hours"). The diamonds and circles
// are drawn as this system's SVG/mask glyphs (`stonetop-glyph--diamond`/`--circle`), the
// same ones journal prose uses, rather than the raw ◇/○ font characters — those read far
// too small. The badge CSS sizes them up and paints each in the badge's own colour.
function badgeHtml(entry) {
	const parts = [];
	if (entry.column === "immobile") parts.push(`<span class="st-treasure-weight st-immobile" data-tooltip="Immobile: needs a cart or beast to move, not a personal-load item"><i class="fas fa-dolly" aria-hidden="true"></i></span>`);
	else if (entry.weight > 0) parts.push(`<span class="st-treasure-weight" data-tooltip="Load ${entry.weight}">${diamondGlyphs(Math.min(entry.weight, 6))}</span>`);
	else parts.push(`<span class="st-treasure-weight st-small" data-tooltip="Small item (no load)">▫</span>`);
	if (entry.uses > 0) {
		const { title, unit } = usesWords(entry);
		const counts = title || (unit === "uses" ? "" : unit);
		parts.push(`<span class="st-treasure-uses" data-tooltip="${countOf(entry.uses, "use")}${counts ? ` (${counts})` : ""}">${title ? `<em>${title}</em> ` : ""}${circleGlyphs(Math.min(entry.uses, 8))}${unit ? ` <em>${unit}</em>` : ""}</span>`);
	}
	return parts.join("");
}

// A run of N load-diamonds as this system's masked-SVG glyph. All but the last carry
// `--joined` so consecutive diamonds sit tight, matching the journal-prose load tracks.
function diamondGlyphs(n) {
	let out = "";
	for (let i = 0; i < n; i++) out += `<span class="stonetop-glyph stonetop-glyph--diamond${i < n - 1 ? " stonetop-glyph--joined" : ""}">◇</span>`;
	return out;
}

// A run of N use-circles as this system's CSS-drawn ring glyph — crisp at any size,
// unlike the thin ○ font character. (Unlike diamonds, circles carry no `--joined`, so
// they're just the one glyph repeated.)
function circleGlyphs(n) {
	return `<span class="stonetop-glyph stonetop-glyph--circle">○</span>`.repeat(n);
}

// Short label for a compound sub-item's chip: the parenthetical in its name, else name.
function chipLabel(entry) {
	const m = entry.name.match(/\(([^)]*)\)\s*$/);
	return m ? m[1] : entry.name;
}

const isAlnum = ch => {
	const c = ch.toLowerCase();
	return (c >= "a" && c <= "z") || (c >= "0" && c <= "9");
};

/**
 * Raw index just past the first `count` NORMALIZED characters of `raw` — the
 * inverse of `norm()`'s case-folding and punctuation-collapsing. Origins are only
 * ever matched normalized, so this maps a match back onto the book's real text
 * with its casing and punctuation intact. Exported for tests — an off-by-one here
 * silently eats or duplicates the book's prose.
 */
export function rawEndOfNorm(raw, count) {
	let n = 0, end = 0, gap = false;
	for (let i = 0; i < raw.length && n < count; i++) {
		if (isAlnum(raw[i])) {
			if (gap && n > 0) n++;   // the collapsed run of punctuation → one space
			if (n >= count) break;
			gap = false;
			n++;
			end = i + 1;
		} else gap = true;
	}
	return end;
}

/**
 * How much of `raw` the catalog `origin` covers. `norm()` TRIMS its ends, so an
 * origin closing on punctuation — the book has "A pot of “gold”" and a ring set
 * with a diamond "(?)" — normalizes without it, and the span alone would cut the
 * header mid-quote and strand the closer at the head of the description. Take the
 * normalized span, then re-consume the origin's own trailing punctuation.
 *
 * Matched by IDENTITY, not by count: only characters `raw` and `origin` actually
 * agree on are taken back. Counting instead would let an origin ending in one kind
 * of punctuation eat a different kind out of the line — an origin closing on "."
 * against a line reading "A map, fragile" would lift "A map," and pull the prose
 * separator into the header, which is the very thing this is meant to avoid.
 * Exported for tests.
 */
export function liftLength(raw, origin) {
	let end = rawEndOfNorm(raw, norm(origin).length);
	// The origin's trailing punctuation run, in order (e.g. `(?)` → ["(", "?", ")"]).
	let from = origin.length;
	while (from > 0 && !isAlnum(origin[from - 1])) from--;
	for (const ch of origin.slice(from)) {
		if (end >= raw.length || raw[end] !== ch) break;
		end++;
	}
	return end;
}

// Elements that start and end a line of their own, so the words either side of an edge are two
// words. The same set stripHtmlToText breaks on, plus the lists themselves.
const BLOCK_TAGS = new Set([
	"P", "DIV", "LI", "UL", "OL", "BLOCKQUOTE", "TR", "TD", "TH", "SECTION", "ARTICLE", "H1", "H2", "H3", "H4", "H5", "H6",
]);

/**
 * `el`'s text as the reader sees it, piece by piece: each text node, and one space for every
 * `<br>` and block edge. `textContent` has nothing for those, so the headline treasures
 * (`<strong>Brass sphere</strong><br><em>magical…`) read "Brass spheremagical" and match no name.
 * Matching and lifting both count along these pieces, so an offset in one is right in the other.
 * @returns {{text: string, node: Text|Element|null}[]}  node is null for a block edge
 */
function textPieces(el) {
	const pieces = [];
	const visit = parent => {
		for (const node of parent.childNodes) {
			if (node.nodeType === 3) pieces.push({ text: node.data, node });
			else if (node.nodeType !== 1) continue;
			else if (node.tagName === "BR") pieces.push({ text: " ", node });
			else {
				const block = BLOCK_TAGS.has(node.tagName);
				if (block) pieces.push({ text: " ", node: null });
				visit(node);
				if (block) pieces.push({ text: " ", node: null });
			}
		}
	};
	visit(el);
	return pieces;
}

const lineText = el => textPieces(el).map(p => p.text).join("");

/**
 * Remove `node`, and any wrapper inside `el` that leaves with nothing in it: a name the book
 * emphasised (`<strong>Brass sphere</strong>, magical`) empties the <strong> exactly, and a
 * phantom element still draws the stylesheet's margins and any ::before/::after the journal
 * skin hangs on it. Stops at `el` itself, and at the first ancestor that still holds something.
 */
function removeAndPrune(node, el) {
	let parent = node.parentNode;
	node.remove();
	while (parent && parent !== el && !parent.firstChild) {
		node = parent;
		parent = node.parentNode;
		node.remove();
	}
}

/**
 * Cut the first `count` characters of `lineText(el)` out of `el` and return them, as strings and the
 * cross-links among them ("A maul of black iron"). Other markup inside that leading run is dropped
 * (the name's own cell sets it bold), while everything after it — `<em>`, content-links, whatever
 * earlier enrichers added — is left on its original nodes, untouched.
 * @returns {(string|HTMLElement)[]}
 */
function takeLeadingText(el, count) {
	const out = [];
	let taken = 0;
	for (const { text, node } of textPieces(el)) {
		if (taken >= count) break;
		const part = text.slice(0, count - taken);
		const link = node?.parentElement?.closest?.("a.content-link");
		const whole = !!link && part === link.textContent;
		if (whole) out.push(link);
		else if (typeof out.at(-1) === "string") out[out.length - 1] += part;
		else out.push(part);
		taken += part.length;
		if (part.length < text.length) node.data = text.slice(part.length);
		else if (node) removeAndPrune(whole ? link : node, el);
	}
	// Trimmed for a block edge ahead of the name (`<li><p>Brass sphere…`).
	if (typeof out[0] === "string") out[0] = out[0].trimStart();
	if (typeof out.at(-1) === "string") out[out.length - 1] = out.at(-1).trimEnd();
	return out;
}

/**
 * Drop what lifting the name out strands at the head of the description: the separator
 * ("Brass sphere, magical…") and the line break that set the name on its own line, which would
 * otherwise open the description with an empty row.
 */
function stripLeadingSeparators(el) {
	for (const { node } of textPieces(el)) {
		if (!node) continue;
		if (node.nodeType === 3) {
			node.data = node.data.replace(/^[\s,;:.—–-]+/, "");
			if (node.data) return;
		}
		removeAndPrune(node, el);
	}
}

/**
 * The prose element to pull into a name-only cell as its description, if any. A
 * few sections print the treasure's name on its own line and its description on
 * the next, as every flora specimen does, so the cell absorbs that sibling rather
 * than drawing a border around a bare name and stranding its prose outside.
 * @returns {HTMLElement|null}
 */
function absorbableSibling(line, groups) {
	const next = line?.nextElementSibling;
	if (!next || (next.tagName !== "LI" && next.tagName !== "P")) return null;
	if (next.dataset.stTreasureBound) return null;
	// A sibling that is itself a treasure owns its own cell — never swallow it.
	if (matchGroup(norm(lineText(next)), groups)) return null;
	return next;
}

/**
 * Rebuild one matched line as a drag-cell. The line the book printed becomes the
 * cell itself: a leading grip, then the treasure's name and ◇/○ badge on a header row
 * with the prose beneath it.
 */
function decorate(line, group, groups) {
	const items = group.items;
	// <span>, not <div>: the cell IS the book's own line, and the flora sections print their
	// treasures as <p>. A <div> inside a <p> is invalid nesting that only renders because we
	// build it through the DOM API rather than the parser — the moment that HTML round-trips
	// through a string (a journal export, a ProseMirror pass, an ancestor's innerHTML), the
	// parser auto-closes the <p> before the <div> and splits the cell open. These are laid
	// out entirely by CSS (`display` is set on every one of them), so the tag costs nothing.
	const body = document.createElement("span");
	body.className = "st-treasure-cell-body";
	const head = document.createElement("span");
	head.className = "st-treasure-cell-head";
	const desc = document.createElement("span");
	desc.className = "st-treasure-desc";

	// A treasure line can also be a tickable check-bullet (the book lists some finds as a
	// checklist). The checkbox enhancer runs first and injects its tick control as the
	// line's leading child; lift it out before boxing the prose so it stays at the cell's
	// edge. Swept into `.st-treasure-desc` it is both misplaced and hidden from that
	// enhancer's `:scope > .stonetop-journal-check` idempotency check, which would then add
	// a second control on the next render pass. Re-attached as the line's lead below.
	const check = line.querySelector(":scope > .stonetop-journal-check");
	check?.remove();

	// Nodes are MOVED into the description, never re-serialized from text, so any
	// enrichment already applied to the prose survives being boxed.
	while (line.firstChild) desc.appendChild(line.firstChild);

	const lifted = takeLeadingText(desc, liftLength(lineText(desc), group.origin));
	// A name-only line (every flora specimen) keeps its prose next door: absorb it, or the cell is
	// a bare name with its description stranded outside the border.
	if (!desc.textContent.trim()) {
		const sibling = absorbableSibling(line, groups);
		if (sibling) {
			// If the absorbed line carried its own tick control, drop it before merging —
			// the sibling is being dissolved into this cell, so its box is orphaned, and
			// sweeping it into `.st-treasure-desc` would both misplace it and hide it from
			// the checkbox enhancer's idempotency check (as the guard above does for this
			// line's own control).
			sibling.querySelector(":scope > .stonetop-journal-check")?.remove();
			while (sibling.firstChild) desc.appendChild(sibling.firstChild);
			sibling.remove();
		}
	}
	stripLeadingSeparators(desc);
	const name = document.createElement("span");
	name.className = "st-treasure-name";
	name.append(...lifted);
	head.appendChild(name);

	const badge = document.createElement("span");
	badge.className = "st-treasure-badge";
	if (items.length === 1) {
		const entry = items[0];
		badge.innerHTML = badgeHtml(entry);
		// Whole cell drags the item (the affordance the grip advertises).
		line.setAttribute("draggable", "true");
		line.addEventListener("dragstart", ev => { if (!ev.dataTransfer) return; writeDrag(ev, entry); });
	} else {
		// Compound (e.g. the two mirrors): the cell itself isn't draggable — one
		// chip per real item is, since they're separate inventory items.
		badge.classList.add("st-treasure-compound");
		for (const entry of items) {
			const chip = document.createElement("span");
			chip.className = "st-treasure-chip";
			chip.setAttribute("draggable", "true");
			chip.dataset.tooltip = `Drag "${entry.name}" to a character sheet or the Items sidebar`;
			chip.innerHTML = `<span class="st-chip-label">${chipLabel(entry)}</span>${badgeHtml(entry)}`;
			chip.addEventListener("dragstart", ev => { ev.stopPropagation(); if (!ev.dataTransfer) return; writeDrag(ev, entry); });
			badge.appendChild(chip);
		}
	}
	// The cell's leading slot: the treasure's book illustration when this world has imported
	// it (the same thumbnail the bestiary's stat-block cells use, and the same image the
	// dragged Item carries), else the shared vase marker — a category symbol, never an invented
	// picture of the item. Both occupy the same 40px slot so every row's text lines up whether
	// or not it has art. A compound cell heads with its first item's picture as the representative.
	// A real illustration (`st-treasure-icon`) is cover-cropped behind a photo border like a
	// stat-block portrait; the fallback marker (`st-treasure-grip`) is the same shared
	// vase-in-octagon symbol the Items sidebar falls back to — a category marker (the role the
	// old drag-grip glyph played), not a fabricated picture of any one item, so it stands in
	// for every un-illustrated treasure without inventing what it looks like.
	const iconSrc = treasureArtSrc(items[0].slug);
	const grip = document.createElement("img");
	grip.className = iconSrc ? "st-treasure-icon" : "st-treasure-grip";
	grip.src = iconSrc ?? STONETOP_ITEM_ICONS.object;
	grip.alt = "";
	// An <img> is draggable by default; leave it so and grabbing the thumbnail starts a native
	// image-file drag that carries no Item payload. On a single-item cell the whole line handles
	// dragstart (so it still works), but a compound cell drags only via its chips — there the
	// thumbnail would begin a dead image drag. Turn native dragging off so the cell/chip drag wins.
	grip.draggable = false;
	grip.dataset.tooltip = items.length === 1
		? "Drag to a character sheet or the Items sidebar"
		: "Drag one of the items to a character sheet or the Items sidebar";

	line.classList.add("st-treasure-line");
	// The badge sits to the LEFT of the name (CSS gives it order:-1). It's appended after the
	// name in the DOM so the reading order stays name-first for screen readers; only the visual
	// order swaps.
	head.appendChild(badge);
	body.appendChild(head);
	if (desc.textContent.trim()) body.appendChild(desc);
	line.appendChild(grip);
	line.appendChild(body);
	// Put the tick control (if any) back at the very front of the cell, ahead of the grip.
	if (check) line.prepend(check);
}

/**
 * Scan a rendered journal for treasure lines and make them draggable inventory items.
 * @param {HTMLElement|jQuery} root       the journal/page root
 * @param {string} [entryName]            the JournalEntry name, to scope catalog matches
 */
export function applyTreasureDrops(root, entryName) {
	const el = root?.jquery ? root[0] : root;
	if (!el?.querySelectorAll) return;
	const groups = groupsFor(entryName);
	if (!groups.length) return;
	// querySelectorAll yields each node once, and the dataset marker makes re-scans of an
	// already-decorated journal idempotent, so no in-loop "seen" set is needed. The list is
	// static, so skip any line a preceding cell has already absorbed as its description:
	// absorbing removes it, which nulls its parent. (Testing the parent rather than
	// `isConnected` because a sheet may still be rendering detached from the document.)
	for (const line of el.querySelectorAll("li, p")) {
		if (!line.parentNode || line.dataset.stTreasureBound) continue;
		// Skip prose we've already absorbed into a cell earlier in this same pass.
		// `decorate` MOVES the matched line's children into `.st-treasure-desc` rather
		// than removing them, so a `<p>` inside the matched `<li>` stays in this static
		// NodeList, and one that opens with a treasure's name would be decorated again,
		// nesting a treasure-cell inside a treasure-cell.
		if (line.closest(".st-treasure-cell-body")) continue;
		// Never decorate a line inside a live editor: rebuilding it there bakes the
		// drag-cell into the saved source and ProseMirror mangles it (see
		// journal-editor-guard.js). The read view is decorated as before.
		if (isInJournalEditor(line)) continue;
		const text = norm(lineText(line));
		if (text.length < 3) continue;
		const group = matchGroup(text, groups);
		if (!group) continue;
		line.dataset.stTreasureBound = "1";
		decorate(line, group, groups);
	}
}
