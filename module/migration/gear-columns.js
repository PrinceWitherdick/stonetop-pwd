// Catalog gear listed in another column since it was checked against the book (Book I pp.95-97, p.142).
//
// A mark made with Have What You Need records how many undefined ◇ or □ it drew, not which: un-marking hands
// them to the pool of the column the row is in. So a Lantern marked while it was a □ row would give back a ◇,
// and a horse, listed under Other Things now, has no box left to un-mark at all. Each such draw goes back to
// the pool it came from, and the mark is cleared where it can no longer be
// (StonetopCharacter#gearMarksData).
//
// The pack's own copies of that gear are settled as the refresh moves them (move-refresh.js); a written-in or
// dropped □ item that is immobile moved with no change to it at all, so those are settled here too.
//
// ONCE PER WORLD (the creation-finished-grandfather.js pattern): a later run would find a Lantern marked as the
// ◇ row it is now, and hand its ◇ back as a □.

import { sweepVersion } from "./once-per-version.js";
import { sweepCharacters } from "./sweep-characters.js";

export const GEAR_COLUMNS_SWEEP = "gearColumns";

const moved = (from, to, slugs) => slugs.map(key => Object.freeze({ key, from, to }));

/** Every catalog row that moved: the column its old marks drew from, and where it is listed now. */
export const MOVED_CATALOG_GEAR = Object.freeze([
	...moved("small", "regular", ["block-and-tackle", "lantern", "metal-tools", "slate-and-chalk", "wax-tablet-stylus"]),
	...moved("regular", "small", ["exotic-root", "ink-vial-quills", "whisky-skin-fine"]),
	...moved("regular", "other", [
		"barrel-whisky-common", "barrel-whisky-fine", "cart-or-sleigh", "common-trade-tools", "dog-follower",
		"donkey", "goat", "horse", "mule", "pig", "sheep", "spare-parts", "specialized-trade-tools",
		"surplus-trade-goods", "uncommon-trade-tools", "wagon", "wheelbarrow",
	]),
]);

/**
 * Settle every character's marks on moved gear (see above). Does nothing in a world that has run it before,
 * under any version.
 *
 * @param {object} [options]
 * @param {Iterable} [options.actors]
 * @returns {Promise<number>} how many characters were written to
 */
export async function settleGearColumns({ actors } = {}) {
	if (sweepVersion(GEAR_COLUMNS_SWEEP)) return 0;
	return sweepCharacters(async actor => {
		const character = actor.typedActor;
		const data = character?.gearMarksData?.([...MOVED_CATALOG_GEAR, ...character.otherThingsMoves()]);
		if (!data) return false;
		// Quiet in the ledger: nobody set anything down, the list was corrected.
		await actor.update(data, { stonetopLedger: true });
		return true;
	}, { actors });
}
