import { OutfitItemBuilder } from "../../../model/OutfitItem.js";
import { FoundryPackStore } from "./FoundryPackStore.js";
import { ITEM_FLAG_SCOPE, ITEMS_PACK } from "../StonetopFlags.js";

// Every flag getAll reads must be listed here: a live pack's index holds ONLY the fields asked
// for, so one left out arrives undefined and falls to its default. `shield` once was, and every
// catalog shield read as "not a shield": Armored never lightened it and it never bought its +1
// Readiness on a Defend 7+. The tests' fake pack only indexes what is asked for, to catch that.
const FIELDS = [
	"system.moveType",
	"system.artifactLore",
	...["slug", "inventoryColumn", "sortOrder", "weight", "note", "resource",
	    "resourceFirst", "prosperityResource", "breakBefore", "smallGrid", "twoCol", "armor",
	    "shield", "special", "specialCategory", "isTreasure", "insertName"]
		.map(f => `flags.${ITEM_FLAG_SCOPE}.${f}`),
];

/**
 * The buyable gear catalog from the items pack's entries, in the book's order. Book II treasures
 * share the "inventory" moveType but are NOT part of it: they live in the "Treasures & Wonders"
 * folder and are found or dragged in play, so they stay out of the outfit picker's shopping list.
 *
 * Apart from the repository so a reader with the pack's source and no Foundry (the print
 * fixtures, tests/fakes/print-fixtures.js) builds the same catalog the game does.
 */
const isOutfitEntry = e => e.system?.moveType === "inventory" && !e.flags?.[ITEM_FLAG_SCOPE]?.isTreasure;

export function outfitItemsFromEntries(entries) {
	return (entries ?? [])
		.filter(isOutfitEntry)
		.sort((a, b) => (a.flags?.[ITEM_FLAG_SCOPE]?.sortOrder ?? 0) - (b.flags?.[ITEM_FLAG_SCOPE]?.sortOrder ?? 0))
		.map(item => {
			const st = item.flags?.[ITEM_FLAG_SCOPE] ?? {};
			return new OutfitItemBuilder()
				.withSlug(st.slug)
				.withName(item.name)
				.withWeight(st.weight ?? 0)
				.withNote(st.note ?? null)
				.withLore(item.system?.artifactLore || null)
				.withInsertName(st.insertName ?? null)
				.withInventoryColumn(st.inventoryColumn ?? null)
				.withResource(st.resource ?? null)
				.withResourceFirst(st.resourceFirst ?? false)
				.withProsperityResource(st.prosperityResource ?? false)
				.withTwoCol(st.twoCol ?? false)
				.withSmallGrid(st.smallGrid ?? false)
				.withBreakBefore(st.breakBefore ?? false)
				.withArmor(st.armor ?? null)
				.withShield(st.shield ?? false)
				.withSpecial(st.special ?? false)
				.withSpecialCategory(st.specialCategory ?? null)
				.build();
		});
}

export class FoundryOutfitItemRepository {
	constructor() {
		this._store = new FoundryPackStore(ITEMS_PACK, FIELDS);
		this._cache = null;
	}

	async getAll() {
		if (this._cache) return this._cache;
		this._cache = outfitItemsFromEntries(await this._store.filterEntries(isOutfitEntry));
		return this._cache;
	}
}
