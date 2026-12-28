// The six character stats in the canonical sheet display order (matches `_STAT_DEFS`
// in StonetopCharacter, the order the character sheet renders and rolls with).
export const STAT_KEYS = ["str", "dex", "con", "int", "wis", "cha"];

// Roll types a player may pick for a custom move: any stat, or "ask" (choose a
// stat each time). "" / absent means a no-roll narrative move.
export const CUSTOM_MOVE_ROLL_TYPES = [...STAT_KEYS, "ask"];

// How a move's roll chip on the Moves tab spells what it rolls (StonetopCharacter.js#_rollLabelForMove),
// and a love letter's recorded outcome with it (love-letter-outcome.js).
export const ROLL_LABELS_BY_TYPE = {
	str: "STR",
	dex: "DEX",
	int: "INT",
	wis: "WIS",
	con: "CON",
	cha: "CHA",
	// The Destined's Omens of Fate rolls the Omens held, not a stat (destined.js).
	omens: "Omens",
	// A love letter can roll the steading's Fortunes (love-letters.js).
	fortunes: "Fortunes",
	// Choose a stat each time.
	ask: "ANY",
};

/** One roll type as those chips spell it; one the table does not know, in capitals. */
export function rollTypeLabel(type) {
	return ROLL_LABELS_BY_TYPE[type] ?? String(type ?? "").toUpperCase();
}

export function normalizeRollType(rollType) {
	if (rollType == null || rollType === "") return null;
	if (typeof rollType === "string") return rollType;
	if (typeof rollType === "object") {
		return normalizeRollType(
			rollType.value
			?? rollType.key
			?? rollType.id
			?? rollType.slug
			?? rollType.stat
			?? rollType.type
			?? null
		);
	}
	return String(rollType);
}

/**
 * A "stat" that is a number rather than a stat: a homebrew move's "roll +3 instead of rolling as normal"
 * (Your Finest Hour, StonetopCharacter#_foldTakenOffers) rolls "+3". No stat is rolled then, so no debility
 * touches it, and an "ask" move keeps its whole text and its own name (StonetopItem#roll).
 */
export function isFixedRollValue(stat) {
	return typeof stat === "string" && /^[+-]\d+$/.test(stat.trim());
}
