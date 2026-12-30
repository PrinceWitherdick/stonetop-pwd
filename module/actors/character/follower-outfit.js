// A follower Outfits, as a character does.
//
// "Followers need to Outfit, too! You might tell their player what they bring, or have the player decide"
// (Book I p.306), and "Followers Outfit (page 306) just like PCs" (p.310). So a follower with a gear list gets
// the character's own Outfit window (dialogs/OutfitMoveDialog.js) over the same village catalog, its load
// bands and its 4+Prosperity small-item allowance, with only what is the character's own left out: their
// arcana, treasures and special possessions, and any move that raises THEIR load. What the window confirms
// lands on the follower's gear checklist (ticked = carried, as the card reads it), an item the follower
// already carries by that name kept as it is, a hand-written line left alone; the undefined ◇/□ reserved,
// and the load they make, are kept beside the list so the card can say them.
//
// The crew is not here: its load is its pip list, and its Supplies have their own Restock (p.472).

import { STONETOP_SCOPE, readableFlags } from "./StonetopFlags.js";
import { followerDetailBase, followerDetailFlags } from "./follower-roster.js";
import { gearLineRepacked } from "./follower-supplies.js";
import { LOAD_LEVEL_LIMITS, deriveLoadLevel, loadBandLabels } from "../../utils/load.js";
import { clampInt } from "../../utils/clamp-int.js";
import { RENAMED_GEAR } from "../../migration/renamed-gear.js";

const nameKey = name => String(name ?? "").trim().toLowerCase();
const NAME_NOW = new Map([...RENAMED_GEAR].map(([was, now]) => [nameKey(was), nameKey(now)]));

/**
 * Whether a line on a follower's list names this catalog item. The list keeps the name the item had when it
 * was packed, so one the catalog has since renamed ("Long spear, iron") is read as its name now.
 */
const namesItem = (label, item) => {
	const key = nameKey(label);
	return (NAME_NOW.get(key) ?? key) === nameKey(item?.name);
};

/** The catalog's rows a follower can be Outfitted from: the regular items and the small ones. PURE. */
export function outfitCatalog(pcOutfit) {
	const regular = (pcOutfit?.regularSegments ?? []).flatMap(seg => seg?.items ?? []);
	return { regular, small: pcOutfit?.smallItems ?? [], smallGrid: pcOutfit?.smallGridItems ?? [] };
}

/**
 * The window's snapshot for a follower: the character's catalog, each row marked when the follower carries
 * an item by that name, and the reserves last confirmed for them. PURE.
 *
 * @param {object} pcOutfit  the character's OutfitSnapshot (for the catalog, Prosperity and its allowance)
 * @param {Array<{label: string, checked: boolean}>} gear  the follower's checklist
 * @param {{regular?: number, small?: number}} [reserved]  the undefined ◇/□ last confirmed
 */
export function followerOutfitSnapshot(pcOutfit, gear = [], reserved = {}) {
	const carried = item => (gear ?? []).some(g => g?.checked && namesItem(g.label, item));
	const mark = item => ({ ...item, checked: carried(item) });
	const { regular, small, smallGrid } = outfitCatalog(pcOutfit);
	return {
		regularSegments: [{ items: regular.map(mark) }],
		smallItems:      small.map(mark),
		smallGridItems:  smallGrid.map(mark),
		smallItemLimit:  pcOutfit?.smallItemLimit ?? 4,
		prosperityKnown: !!pcOutfit?.prosperityKnown,
		loadLimits:      LOAD_LEVEL_LIMITS,
		loadBands:       loadBandLabels(LOAD_LEVEL_LIMITS),
		loadBonus:       0,
		loadBonusFrom:   "",
		regularPool:     { current: clampInt(reserved?.regular, 0, Infinity) },
		smallPool:       { current: clampInt(reserved?.small, 0, Infinity) },
	};
}

/**
 * The follower's checklist after an Outfit: every catalog item marked is carried (ticked, added if it was
 * not on the list), every catalog item left unmarked is unticked, and every line that names no catalog item
 * is left exactly as it was. PURE.
 *
 * @param {Array<{label: string, checked: boolean}>} gear
 * @param {object[]} catalogItems  every row the window offered ({slug, name})
 * @param {Record<string, boolean>} checked  the window's marks, by slug
 */
export function gearAfterOutfit(gear = [], catalogItems = [], checked = {}) {
	const out = (gear ?? []).map(g => {
		const item = catalogItems.find(i => namesItem(g?.label, i));
		if (!item) return { ...g, label: g?.label ?? "", checked: !!g?.checked };
		// A supplies line carried before and after keeps its `uses`; one newly packed reads a full ◇.
		return gearLineRepacked(g, !!checked[item.slug]);
	});
	for (const item of catalogItems) {
		if (checked[item.slug] && !out.some(g => namesItem(g.label, item))) out.push({ label: item.name, checked: true });
	}
	return out;
}

/** The load a follower's Outfit makes: its marked regular items' weight plus the ◇ reserved. PURE. */
export function followerOutfitLoad(catalogRegular = [], checked = {}, undefinedRegular = 0) {
	const weight = catalogRegular.filter(i => checked[i.slug]).reduce((sum, i) => sum + (Number(i.weight) || 0), 0);
	return deriveLoadLevel(weight + Math.max(0, Number(undefinedRegular) || 0));
}

/**
 * The ◇ a follower carries now, off its checklist (expedition audit PREP-1): each ticked line naming one of
 * the catalog's regular items weighs that item's ◇, one naming a small item or other thing weighs nothing ("Small items
 * don't count towards a character's load", Book I p.306), and a hand-written line weighs the ◇ it is
 * written with ("◇◇ litter", p.471) or 1. The undefined ◇ the last Outfit reserved are added. Read live off
 * the list, so a line ticked on the card after the Outfit counts. With no catalog to read, each ticked line
 * is 1. PURE.
 *
 * @param {Array<{label: string, checked: boolean}>} gear
 * @param {object|null} pcOutfit  the leader's OutfitSnapshot
 * @param {{regular?: number}} [reserved]  the follower's `outfit` record
 */
export function followerLoadMarks(gear = [], pcOutfit = null, reserved = {}) {
	const { regular, small, smallGrid } = outfitCatalog(pcOutfit);
	const weightless = [...small, ...smallGrid, ...(pcOutfit?.otherThings ?? [])];
	const weigh = line => {
		const label = String(line?.label ?? "");
		const item = regular.find(i => namesItem(label, i));
		if (item) return Math.max(0, Number(item.weight) || 0);
		if (weightless.some(i => namesItem(label, i))) return 0;
		const glyphs = label.trim().match(/^[◇◆\s]+/u)?.[0]?.replace(/\s/gu, "").length ?? 0;
		return glyphs || 1;
	};
	const carried = (Array.isArray(gear) ? gear : []).filter(g => g?.checked);
	const marks = pcOutfit ? carried.reduce((sum, g) => sum + weigh(g), 0) : carried.length;
	return marks + clampInt(reserved?.regular, 0, Infinity);
}

/**
 * What the Outfit window writes through, standing in for the character it usually outfits: the window keys
 * itself on `_actor.id` (one per follower here) and confirms through `applyOutfit`.
 */
export class FollowerOutfitter {
	constructor(character, ftype, slug, pcOutfit) {
		this._character = character;
		this._ftype = ftype;
		this._slug = slug ?? "";
		this._catalog = outfitCatalog(pcOutfit);
		this._actor = { id: `${character?.id ?? ""}-${ftype}-${this._slug}` };
	}

	get base() { return followerDetailBase(this._ftype, this._slug); }

	async applyOutfit(checked = {}, undefinedRegular = 0, undefinedSmall = 0) {
		const base = this.base;
		if (!base) return;
		const details = followerDetailFlags(readableFlags(this._character), this._ftype, this._slug);
		const items = [...this._catalog.regular, ...this._catalog.small, ...this._catalog.smallGrid];
		const gear = gearAfterOutfit(Array.isArray(details.gear) ? details.gear : [], items, checked);
		await this._character.update({
			[`flags.${STONETOP_SCOPE}.${base}.gear`]: gear,
			[`flags.${STONETOP_SCOPE}.${base}.outfit`]: {
				regular: clampInt(undefinedRegular, 0, Infinity),
				small: clampInt(undefinedSmall, 0, Infinity),
				load: followerOutfitLoad(this._catalog.regular, checked, undefinedRegular),
			},
		}, { stonetopMove: "Outfit" });
	}
}
