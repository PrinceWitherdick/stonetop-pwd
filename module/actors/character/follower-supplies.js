// A FOLLOWER'S OWN SUPPLIES, counted in uses (the crew keeps its own grid, crew.supplies).
//
// "Followers Outfit (page 306) just like PCs" (Book I p.310), and a ◇ of Supplies holds 4+Prosperity uses
// (p.88). The crew counts its uses on its own grid (`crew.supplies`); a follower who is one person carries
// Supplies as a line on their gear checklist, and a tick alone counts no uses, so at camp they would eat
// from their PC's pack while carrying food of their own.
//
// So a gear line named for one of the printed supplies rows ("Supplies", "More supplies", "Even more
// supplies", supply-cost.js#SUPPLY_LABELS) holds uses while it is ticked, kept ON THE LINE as `uses`:
//   - unset is a full ◇: the line was just packed (Outfit, a tick, a follower from before this);
//   - a number is what is left, capped at a ◇ now;
//   - an unticked line holds nothing, and keeps its count only so an untick-and-tick is not a free refill.
// Kept on the line rather than beside the list so every writer of the list (Outfit, the homecoming reset,
// Use up their resources, the checklist's own handlers) carries it along. Which tick keeps it and which drops it
// is decided here: gearLineTicked for one box, gearLineRepacked for a writer that sets the whole list.
//
// A custom GROUP's ticked line is a ◇ for each member still with them (followerSupplySets): "Members of a group
// usually Outfit with the same gear" (p.472), and the crew's own line reads "4+Prosperity uses per crew member".
// The count stays one number; a fallen member's ◇ goes with them, as the crew's grid drops a struck-off set.
//
// Make Camp, the road and Recover spend these before the PC's pack, with the crew's
// (camp/camp-store.js#followerFoodOf). PURE. Guarded by tests/actors/character/follower-supplies.test.js.

import { SUPPLY_LABELS } from "./supply-cost.js";
import { stripHtmlToText } from "../../utils/strings.js";
import { customGroupPresent } from "../../utils/crew.js";

const SUPPLY_NAMES = new Set(SUPPLY_LABELS.map(l => l.toLowerCase()));

const count = v => Math.max(0, Math.trunc(Number(v) || 0));

/** Whether a gear line's label names a ◇ of supplies. Leading ◇/◆ marks ("◇ Supplies", p.471's way) are read past. */
export function isSupplyLine(label) {
	const text = stripHtmlToText(String(label ?? "")).replace(/^[◇◆\s]+/u, "").trim().toLowerCase();
	return SUPPLY_NAMES.has(text);
}

/** How many ◇ one ticked supplies line stands for: a custom group's members not fallen, else 1. PURE. */
export function followerSupplySets(flags, ftype, slug = "") {
	const record = ftype === "custom" ? flags?.customFollowers?.[slug] : null;
	return record?.isGroup ? customGroupPresent(record).length : 1;
}

/** The uses one gear line holds: none unless it is a ticked supplies line; unset is full, `sets` ◇ of `perSet`. */
export function supplyLineUses(line, perSet, sets = 1) {
	const full = count(perSet) * count(sets);
	if (!line?.checked || !isSupplyLine(line.label)) return 0;
	return line.uses == null || line.uses === "" ? full : Math.min(count(line.uses), full);
}

/** Every use a follower's gear list holds. */
export function followerSuppliesHeld(gear, perSet, sets = 1) {
	return (Array.isArray(gear) ? gear : []).reduce((sum, line) => sum + supplyLineUses(line, perSet, sets), 0);
}

/**
 * The gear list once its supplies hold only `left` uses: eaten from the LAST supplies line first, so a full ◇
 * stays at the head of the list and only one is ever part-eaten (the crew's rule, supply-cost.js
 * #crewSuppliesLeaving). Every supplies line still ticked is written with its count. Other lines are untouched.
 */
export function followerSuppliesLeaving(gear, perSet, left, sets = 1) {
	const list = (Array.isArray(gear) ? gear : []).map(line => ({ ...line }));
	const held = list.map(line => supplyLineUses(line, perSet, sets));
	let eat = Math.max(0, held.reduce((a, b) => a + b, 0) - count(left));
	for (let i = list.length - 1; i >= 0; i -= 1) {
		if (!list[i].checked || !isSupplyLine(list[i].label)) continue;
		const take = Math.min(held[i], eat);
		list[i].uses = held[i] - take;
		eat -= take;
	}
	return list;
}

/**
 * A gear line ticked or unticked on the card. A supplies line ticked with nothing left in it is a fresh ◇ (its
 * count cleared, so it reads full); one ticked again with uses still counted keeps them, so an untick and a tick
 * is not a refill. Unticking keeps the count for the same reason.
 */
export function gearLineTicked(line, checked) {
	const next = { ...line, checked: !!checked };
	if (checked && isSupplyLine(next.label) && next.uses != null && count(next.uses) === 0) delete next.uses;
	return next;
}

/**
 * A gear line as a writer of the whole list leaves it (Outfit, the homecoming reset): carried before and after, it
 * keeps what it holds; newly packed or set down, its count goes, so the next ◇ packed reads full. PURE.
 */
export function gearLineRepacked(line, carry) {
	const next = { ...line, checked: !!carry };
	if (!(carry && line?.checked)) delete next.uses;
	return next;
}

/**
 * The card's pips for one gear line: `null` for a line that holds no supplies, else one pip per use, in one row
 * per ◇ (`sets` of them) so a group's line reads as a ◇ each.
 */
export function supplyLinePips(line, perSet, sets = 1) {
	if (!line?.checked || !isSupplyLine(line.label)) return null;
	const per = count(perSet);
	const held = supplyLineUses(line, per, sets);
	return Array.from({ length: count(sets) }, (_, set) =>
		Array.from({ length: per }, (_, i) => ({ index: set * per + i, filled: set * per + i < held })));
}
