import { PROVISIONS_SLUG } from "./provisions.js";
import { asArray } from "../../utils/playbook-actors.js";
import { clampInt } from "../../utils/clamp-int.js";
import { sameGround } from "../../tutorial/practice.js";

/**
 * WHAT CAN PAY A USE OF SUPPLIES — and, just as importantly, what cannot, and why.
 *
 * Three things on the Inventory insert hold "uses of supplies" and two more stand in for them in
 * particular circumstances, and the circumstances are not the same for both. Book I p.89 is
 * explicit about provisions: "Expend provisions in place of supplies when you Make Camp, or to
 * feed yourself as you travel." Not to Recover — that move says "expend 1 use of supplies"
 * (p.246), and the one thing the books do let you Recover on instead is a vial of Twisting Pine
 * sap, "used in lieu of supplies to Recover" (Book II p.459), which correspondingly does NOT
 * feed anybody at camp.
 *
 * So eligibility runs both ways, and neither surface can be trusted to remember its half of it.
 * The table below is the whole rule, read by every spend path, and the reason a purse is refused
 * travels with the refusal — a player looking at four uses of provisions and a Recover button
 * that will not take them is owed the sentence that explains it, not a greyed-out row.
 */
export const SUPPLY_PURPOSE = {
	/** Recover (Book I p.246): 1 use of supplies, regain 4+Prosperity HP. */
	RECOVER: "recover",
	/** Make Camp (p.248), and feeding yourself on the road: 1 use per person per day. */
	CAMP: "camp",
	/**
	 * Have What You Need (Book I p.78): "expend a use of supplies to mark an additional small item/slot".
	 * Supplies only: neither provisions nor Twisting Pine sap names this among the jobs it stands in for.
	 */
	HAVE_WHAT_YOU_NEED: "have-what-you-need",
};

// `purposes: null` means "every purpose" — the printed supplies rows, which are what all of this
// is denominated in. Anything else names the purposes it is good for and carries the sentence
// said when it is asked to do the other job.
const PURSES = [
	{ slug: "supplies",           label: "Supplies",           purposes: null },
	{ slug: "more-supplies",      label: "More supplies",      purposes: null },
	{ slug: "even-more-supplies", label: "Even more supplies", purposes: null },
	{
		slug: PROVISIONS_SLUG, label: "Provisions", purposes: [SUPPLY_PURPOSE.CAMP],
		reason: "Provisions substitute for supplies when you Make Camp or feed yourself as you travel, not to Recover (Book I p.89).",
	},
	{
		slug: "twisting-pine", label: "Twisting Pine sap", purposes: [SUPPLY_PURPOSE.RECOVER],
		reason: "The sap seals wounds: it stands in for supplies to Recover, but it is not food (Book II p.459).",
	},
];

/**
 * The printed supplies rows, in the order a spend drains them.
 *
 * Derived from the table above rather than listed again: the printed rows ARE the purses good
 * for every purpose, so a fourth one added to PURSES joins this by saying so once. A hand-kept
 * second copy could go stale without anything failing, because nothing but this reads it.
 */
export const SUPPLY_SLUGS = PURSES.filter(p => p.purposes === null).map(p => p.slug);

/** The printed supplies rows' names, which a follower's gear line carries when it is one of them (follower-supplies.js). */
export const SUPPLY_LABELS = PURSES.filter(p => p.purposes === null).map(p => p.label);

/**
 * Every purse that can pay for `purpose`, empty or not, in the order a spend drains them.
 *
 * supplyPursesFor answers "what can this character spend right now", so it leaves empty rows out.
 * This answers "which rows is this purpose paid from at all", which a record naming each of them
 * needs whether or not any are full: a camp offer writes a count for every one, so that writing a
 * fresh offer over an old one resets them all.
 */
export function supplyPurseSlugsFor(purpose) {
	return PURSES.filter(p => p.purposes === null || p.purposes.includes(purpose)).map(p => p.slug);
}

function _remaining(resources, slug) {
	return Math.max(0, Math.trunc(Number(resources?.[slug]) || 0));
}

/** Every purse's slug, whatever it pays for. */
const PURSE_SLUGS = PURSES.map(p => p.slug);

/**
 * The uses a character can actually reach into: `resources` with every printed supplies row they
 * are not CARRYING read as empty, and every purse capped at its current size.
 *
 * Carried, because a printed supplies row is a ◆ on the Inventory insert like any other item: the
 * uses belong to the mark, and a row left unmarked (Reset at home, "clear the marks from your
 * Inventory insert", Book I p.89) is food left in the larder, not in the pack. The three printed
 * rows only: the other purses (provisions, Twisting Pine sap) are tracks the book prints no ◆ row
 * for, and a haul of provisions that claimed no ◆ ("an extra 1d6 uses", Forage, p.79) is food in
 * hand all the same. Capped, because the sheet draws a row's track at its current size
 * (4+Prosperity, which a Lacking steading or a lost Mill shrinks) and a spend must not reach uses
 * the track no longer shows.
 *
 * Pure. Only the purse slugs change; every other track in `resources` passes through as it is.
 *
 * @param {object} resources  `flags.stonetop.inventory.resources`
 * @param {object} [limits]
 * @param {object|null} [limits.checked]  `inventory.checked`; null leaves carrying unasked
 * @param {object|null} [limits.max]      slug → the purse's current size; a slug absent is uncapped
 * @returns {object}
 */
export function spendablePurseResources(resources, { checked = null, max = null } = {}) {
	const out = { ...(resources ?? {}) };
	for (const slug of PURSE_SLUGS) {
		if (!(slug in out)) continue;
		if (checked && !checked[slug] && SUPPLY_SLUGS.includes(slug)) { out[slug] = 0; continue; }
		const cap = Number(max?.[slug]);
		if (Number.isFinite(cap)) out[slug] = Math.min(_remaining(out, slug), Math.max(0, cap));
	}
	return out;
}

/**
 * WHEN A ◆ OF SUPPLIES IS FULL. A printed supplies row's stored uses are the food in that ◆, and
 * ticking it on and off moves the ◆, not the food. New food comes in two ways only:
 *
 *   · Outfit packs it: every supplies row the Outfit leaves marked is full, 4+Prosperity (p.77, p.88).
 *   · Have What You Need turns an undefined ◆ into supplies (p.78; the party at Titan Bones "each
 *     convert one of their undefined ◆ into supplies", p.327). So a tick that DREW an undefined ◆
 *     packs a fresh, full one.
 *
 * And the other half, so a tick can never refill for free: a ◆ of supplies some of whose food has
 * gone is a real item now ("Once they use this move to produce an item, that item is now in their
 * inventory. They can drop it, use it up...", p.326; Caradoc doesn't mark a ◆ of supplies he'll eat
 * whole, p.327). Un-marking it hands back no undefined ◆; only one still full, a mark taken back
 * before anything was eaten, gives back what it drew. Camp's Have What You Need
 * (camp-rules.js#suppliesRowToMark) packs the same fresh ◆ onto an unmarked row.
 *
 * An EMPTY row marked without a draw is never filled silently (audit ROAD-2, the user's ruling E9). A
 * row set down after its food was eaten remembers it (CharacterInventory#emptied), and marking it again
 * picks the empty ◆ back up: untick and re-tick on the road used to pack a fresh one for nothing. A row
 * that was never packed (marked by hand at home, Outfit without the window, or bought in a market) is
 * packed full only once the player has said so ("Packed it at home" / "Bought it",
 * suppliesMarkNeedsAsk), which is `packed` here.
 */

/**
 * The uses a supplies row holds once it is marked: full when the mark drew an undefined ◆, or the row
 * was empty and the player said it was packed or bought (`packed`); else what it held (a ◆ picked back
 * up with its food in it, or an emptied one picked back up empty).
 *
 * @param {object} o
 * @param {number} o.drew       undefined ◆ the mark took from the reserve
 * @param {number} o.uses       the uses stored on the row now
 * @param {number} o.perSupply  the uses in one ◆ of supplies now (getUsesPerSupply)
 * @param {boolean} [o.packed]  an empty row the player said was packed at home or bought
 * @returns {number}
 */
export function suppliesUsesOnMark({ drew = 0, uses = 0, perSupply = 4, packed = false } = {}) {
	const held = Math.max(0, Math.trunc(Number(uses) || 0));
	const full = Math.max(0, Math.trunc(Number(perSupply) || 0));
	if (Number(drew) > 0) return full;
	if (held > 0) return held;
	return packed ? full : 0;
}

/**
 * Whether marking a supplies row has to ask where its food came from: the row is empty, was never set
 * down emptied, and the mark draws no undefined ◆ (`pool` the regular reserve). Pure.
 *
 * @param {object} o
 * @param {number} o.uses     the uses stored on the row now
 * @param {number} o.pool     the undefined ◆ left
 * @param {boolean} o.emptied the row was set down with its food eaten (CharacterInventory#emptied)
 * @returns {boolean}
 */
export function suppliesMarkNeedsAsk({ uses = 0, pool = 0, emptied = false } = {}) {
	return !emptied && Math.max(0, Math.trunc(Number(pool) || 0)) <= 0 && Math.max(0, Math.trunc(Number(uses) || 0)) === 0;
}

/**
 * The undefined ◆ un-marking a supplies row hands back: what its mark drew, while the ◆ is still
 * full; nothing once any of its food is gone (see above).
 *
 * @param {object} o
 * @param {number} o.drawn      what the row's mark drew (inventory.drawn)
 * @param {number} o.uses       the uses stored on the row now
 * @param {number} o.perSupply  the uses in one ◆ of supplies now
 * @returns {number}
 */
export function suppliesGiveBack({ drawn = 0, uses = 0, perSupply = 4 } = {}) {
	const full = Math.max(0, Math.trunc(Number(uses) || 0)) >= Math.max(1, Math.trunc(Number(perSupply) || 0));
	return full ? Math.max(0, Math.trunc(Number(drawn) || 0)) : 0;
}

/**
 * Split what the character is carrying into what can pay for `purpose` and what cannot.
 *
 * Empty purses are in neither list: a row at zero is not a choice, and refusing a purse the
 * player does not have is a sentence about nothing. Pure — takes the resources map rather than an
 * Actor — so both the sheet and its tests read the same rule.
 *
 * @param {object} resources  `flags.stonetop.inventory.resources`
 * @param {string} purpose    one of SUPPLY_PURPOSE
 * @param {object} [limits]   what is carried and how big each purse is now (spendablePurseResources);
 *                            StonetopCharacter#supplyPurseLimits answers it for a character
 * @returns {{eligible: Array<{slug: string, label: string, remaining: number}>,
 *           ineligible: Array<{slug: string, label: string, remaining: number, reason: string}>,
 *           total: number}}  `total` is what the eligible purses hold between them
 */
export function supplyPursesFor(resources, purpose, limits = undefined) {
	const reachable = limits ? spendablePurseResources(resources, limits) : resources;
	const eligible = [];
	const ineligible = [];
	for (const purse of PURSES) {
		const remaining = _remaining(reachable, purse.slug);
		if (!remaining) continue;
		const row = { slug: purse.slug, label: purse.label, remaining };
		if (purse.purposes === null || purse.purposes.includes(purpose)) eligible.push(row);
		else ineligible.push({ ...row, reason: purse.reason });
	}
	return { eligible, ineligible, total: eligible.reduce((sum, p) => sum + p.remaining, 0) };
}

/**
 * The other characters who could pay a use of supplies for `patient`, each with what can pay for
 * `purpose`: Recover's "Each character who regains HP must expend 1 use of supplies, or someone else must
 * expend a use on their behalf" (Book I p.246). Read through each character's own
 * StonetopCharacter#supplyPurses, so what they carry and the size of each ◆ are theirs. Characters with
 * nothing to pay are left out. PURE but for that read.
 *
 * The size of a ◆ (StonetopCharacter#getUsesPerSupply) is read from the steading, so it is read ONCE per
 * steading the characters belong to rather than once per character: `usesPerSupply` when the caller
 * already has it (the sheet's snapshot), else worked out for the first character of each steading.
 *
 * @param {Actor} patient
 * @param {Iterable<Actor>} actors  the world's actors
 * @param {string} purpose  one of SUPPLY_PURPOSE
 * @param {{usesPerSupply?: number}} [options]
 * @returns {Array<{id: string, name: string, actor: Actor, purses: {eligible: object[], total: number}}>}
 */
export function otherSupplyPayers(patient, actors, purpose, { usesPerSupply } = {}) {
	const out = [];
	const perSteading = new Map();
	const perOf = character => {
		if (usesPerSupply !== undefined || typeof character?.getUsesPerSupply !== "function") return usesPerSupply;
		const steading = character.getSteadingActor?.() ?? null;
		const key = steading?.id ?? null;
		if (!perSteading.has(key)) perSteading.set(key, character.getUsesPerSupply(steading ?? undefined));
		return perSteading.get(key);
	};
	for (const actor of asArray(actors)) {
		if (actor?.type !== "character" || !actor.id || actor.id === patient?.id) continue;
		// The campaign's supplies are not spent on a practice character, nor the reverse (tutorial/practice.js).
		if (!sameGround(actor, patient)) continue;
		let purses = null;
		try {
			const character = actor.typedActor;
			purses = character?.supplyPurses?.(purpose, { usesPerSupply: perOf(character) }) ?? null;
		} catch { purses = null; }
		if (!purses?.total) continue;
		out.push({ id: actor.id, name: actor.name ?? "", actor, purses });
	}
	return out;
}

/**
 * The purse a spend should come out of unless the player says otherwise: the first eligible one
 * in table order, which drains the printed supplies rows left to right before touching anything
 * that stood in for them. A larder or a vial is the thing you have fewer of and the thing whose
 * loss is felt, so it should not go first by accident.
 */
export function defaultSupplyPurse(purses) {
	return purses?.eligible?.[0] ?? null;
}

/**
 * `n` uses spread over a character's eligible purses (supplyPursesFor's `eligible`): out of the one named
 * `slug` first (the player's pick, else table order), then the others in table order, so a short first
 * purse never refuses a spend the pack can pay (audit ROAD-7: Recover for several bodies). Each part says
 * what it leaves. Null when the purses between them hold fewer than `n`. PURE.
 *
 * @returns {Array<{slug: string, label: string, n: number, left: number}>|null}
 */
export function spreadSupplySpend(eligible, { slug = null, n = 1 } = {}) {
	const want = Math.max(0, Math.trunc(Number(n) || 0));
	const list = Array.isArray(eligible) ? eligible : [];
	const ordered = [...list.filter(p => p.slug === slug), ...list.filter(p => p.slug !== slug)];
	const parts = [];
	let owed = want;
	for (const purse of ordered) {
		if (owed <= 0) break;
		const take = clampInt(purse.remaining, 0, owed);
		if (!take) continue;
		parts.push({ slug: purse.slug, label: purse.label, n: take, left: purse.remaining - take });
		owed -= take;
	}
	return owed > 0 ? null : parts;
}

/** A spread spend (spreadSupplySpend) as the chat row's words: "Expended 3 uses (Supplies 0 left, More supplies 3 left)". */
export function spreadSpendWords(parts, countOf) {
	const total = (parts ?? []).reduce((sum, p) => sum + p.n, 0);
	if ((parts ?? []).length === 1) return `Expended ${countOf(total, "use")} (${parts[0].left} left)`;
	return `Expended ${countOf(total, "use")} (${parts.map(p => `${p.label} ${p.left} left`).join(", ")})`;
}

/**
 * THE CREW'S OWN SUPPLIES (the Crew insert, Book I p.144: "Supplies (4+Prosperity uses per crew
 * member)"). Stored on the keeper as `crew.supplies`, an array of use counts, one ◇ of supplies per
 * member, which the Followers tab draws as one pip set per member and Restock fills. The user's
 * ruling: the crew pays its own mouths at Make Camp, from these first, and only what they cannot
 * cover falls to the keeper's own pack (camp-rules.js#campLedger). A purse of its own, not a row of
 * PURSES above: it lives on the crew, not the Inventory insert, and feeds only the crew.
 */
export const CREW_SUPPLIES_SLUG = "crew-supplies";

/** What the camp window and the settled card call the crew's purse. */
export const CREW_SUPPLIES_LABEL = "Crew supplies";

/** What the followers' food is called once anyone beside the crew eats from it or adds to it (camp-store.js#followerFoodOf). */
export const FOLLOWERS_SUPPLIES_LABEL = "Followers' supplies";

/**
 * Whose food a followers' purse is, `"crew"` or `"followers"`, read off the label a camp plan or road ledger
 * stored with it: the one place the wording decides, so a label renamed cannot leave a caller on the old one. PURE.
 */
export function followerFoodWhose(label) {
	return label === FOLLOWERS_SUPPLIES_LABEL ? "followers" : "crew";
}

/**
 * Whose food the followers' purse paid with, "1 from Enfys, 2 from The Posse", for the settled camp card and the
 * road's (camp-store.js#followerFoodOf `eaten`), or "" when nobody is named. PURE.
 */
export function followersFoodFromText(from) {
	return (Array.isArray(from) ? from : [])
		.filter(f => Number(f?.n) > 0 && String(f?.name ?? "").trim())
		.map(f => `${Math.trunc(Number(f.n))} from ${String(f.name).trim()}`)
		.join(", ");
}

/** One member's set, as the sheet draws it: what is stored, capped at the size of a ◇ now. */
function _crewSet(stored, at, perSet) {
	return Math.min(Math.max(0, Math.trunc(Number(stored?.[at]) || 0)), perSet);
}

/**
 * The uses the crew's supplies hold: the first `size` sets (the roster's, crew.js#effectiveCrewSize;
 * a set past the roster is not drawn), each capped at `perSet` (4+Prosperity, getUsesPerSupply) as
 * the grid caps its pips. PURE.
 *
 * @param {number[]|null} stored  `crew.supplies`
 * @param {number} size    the crew's headcount
 * @param {number} [perSet]  the uses in one ◇ of supplies now
 */
export function crewSuppliesHeld(stored, size, perSet = 4) {
	const sets = Array.isArray(stored) ? stored : [];
	const per = Math.max(0, Math.trunc(Number(perSet) || 0));
	let held = 0;
	for (let at = 0; at < Math.max(0, Math.trunc(Number(size) || 0)); at += 1) held += _crewSet(sets, at, per);
	return held;
}

/**
 * The crew's supplies once they hold only `left` uses: the uses eaten come out of the LAST member's
 * set first, so the full ◇ stay at the head of the roster and only one set is ever part-eaten.
 * Absolute, like every camp spend (camp-rules.js#purseSpendUpdate): `left` is what should remain,
 * worked out from what the sets hold now. Sets past the roster are kept as they are. PURE.
 *
 * @param {number[]|null} stored  `crew.supplies`
 * @param {number} size
 * @param {number} perSet
 * @param {number} left  the uses that should remain
 * @returns {number[]}  the new `crew.supplies`
 */
export function crewSuppliesLeaving(stored, size, perSet, left) {
	const sets = Array.isArray(stored) ? [...stored] : [];
	const n = Math.max(0, Math.trunc(Number(size) || 0));
	const per = Math.max(0, Math.trunc(Number(perSet) || 0));
	while (sets.length < n) sets.push(0);
	for (let at = 0; at < n; at += 1) sets[at] = _crewSet(sets, at, per);
	let eat = Math.max(0, crewSuppliesHeld(sets, n, per) - Math.max(0, Math.trunc(Number(left) || 0)));
	for (let at = n - 1; at >= 0 && eat > 0; at -= 1) {
		const take = Math.min(sets[at], eat);
		sets[at] -= take;
		eat -= take;
	}
	return sets;
}

/**
 * What a night at camp costs to feed: 1 use per person, or 1 per four when a mess kit is going
 * (Book I p.334, "if you use a mess kit (requires fire & water), then 1 use can provide for up to
 * four people").
 *
 * Rounded UP, as halves are everywhere in Stonetop: five mouths and one mess kit is two uses, not
 * one and a quarter. Rounding the other way would feed a fifth person free.
 */
export function campUsesNeeded(people, messKit = false) {
	const heads = Math.max(0, Math.trunc(Number(people) || 0));
	return Math.ceil(heads / (messKit ? 4 : 1));
}
