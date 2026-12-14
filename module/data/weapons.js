// Structured weapon metadata for the Clash / Let Fly attack flow.
//
// Stonetop weapons are NOT their own document type — every weapon is an inventory
// OutfitItem (a `move` with system.moveType === "inventory") whose range and tags
// live only as free-text prose in its `note`. This map is the ONE structured source
// that lets the attack flow (a) tell melee from thrown/ranged, (b) apply a weapon's
// `+N damage` and piercing to the damage it deals, (c) gate Let Fly's ammo pick, and
// (d) recognise `area` weapons (the only RAW justification for hitting many targets).
//
// A Stonetop PC has ONE damage die (system.attributes.damage.value, playbook-derived);
// the weapon never changes that die — it only rides these modifiers on top of it. The
// sole exception is a weapon with its own fixed `damageDie` (naphtha), which replaces
// the PC die for that attack.
//
// Keyed by the inventory-item slug (packs/src/stonetop-items/inventory-items/<slug>.json),
// transcribed from those notes and the Weapons of War handout (module/data/special-items.js).
// Field semantics mirror module/data/gear-terms.js.
//
//   range        Range/throw keywords: hand | close | reach (melee) · near | far (ranged) · thrown.
//   damageBonus  The "+N damage" tag — added to the dealt damage.
//   piercing     Ignores this many points of the target's armor. A number is fixed;
//                "prosperity" is the iron-weapon "x piercing" whose value = the party
//                steading's CURRENT Prosperity, resolved live at apply time (never baked).
//   ignoresArmor Damage fully bypasses the target's armor (naphtha).
//   area         Affects everything in an area — the RAW basis for multi-target damage.
//   damageDie    Overrides the PC's own damage die (e.g. naphtha "d8"); null = use the PC die.
//   ammo         Weapon tracks ammo statuses (low ammo / all out); gates Let Fly's
//                "deplete your ammo" 7-9 pick.
//   iron         Iron weapon, exactly as Book I p.94-95 prints "iron" (and fine steel): what a monster's
//                "Armor N vs. iron" box is asked against (weaponMaterial).
//   uses         The item's track counts USES, one marked each time it is thrown (naphtha), not ammo statuses.
//   tags         Display-only flavour tags with no damage-number effect (forceful, messy,
//                awkward, reload, dangerous, silver, grabby).
//
// NOTE: battleaxe is recorded here as the rulebook-canonical `messy` (Weapons of War,
// special-items.js). The battleaxe pack note currently reads "+1 damage" — a data bug
// (copied from Sword); this map uses the correct value.

import { altStatGrantForMove } from "./alt-stat-grants.js";
import { ARCANA_WEAPONS } from "./arcana-rules.js";
import { lowercaseFirst } from "../utils/strings.js";

/** The Fox's move that arms them with throwing blades and throws their knives (MOVE_GRANTED_WEAPONS). */
export const ALL_IN_THE_WRIST = "All in the Wrist";

/** The Ravenous Thrall's maw, as the post-death move that grants it while it is out (MOVE_GRANTED_WEAPONS). */
export const HORRID_MAW = "Horrid Maw";

export const M = (over = {}) => ({
	range: [],
	damageBonus: 0,
	piercing: 0,
	ignoresArmor: false,
	area: false,
	damageDie: null,
	ammo: false,
	uses: false,
	iron: false,
	tags: [],
	...over,
});

export const WEAPON_META = {
	// ---- Melee ---------------------------------------------------------------
	"staff":              M({ name: "Staff",              range: ["close"] }),
	"knife-dagger":       M({ name: "Knife or dagger",    range: ["hand"], iron: true }),
	"silver-alloy-dagger":M({ name: "Silver-alloy dagger",range: ["hand"], tags: ["silver"] }),
	"spear":              M({ name: "Spear",              range: ["close", "thrown"], piercing: "prosperity", iron: true }),
	"long-spear":         M({ name: "Long spear",         range: ["reach"], piercing: "prosperity", iron: true }),
	// The Marshal's Weapons of War spear is fine steel, a flat "2 piercing" rather than the
	// iron spear's x. Its gear choice names this key through its own `weaponSlug`.
	// Steel is iron for "vs. iron" (the book pairs them: "Can't proceed with iron/steel", Book I).
	"long-spear-fine-steel": M({ name: "Long spear, fine steel", range: ["reach"], piercing: 2, iron: true }),
	"maul":               M({ name: "Maul",               range: ["close"], iron: true, tags: ["forceful", "awkward"] }),
	"hatchet":            M({ name: "Hatchet",            range: ["hand", "thrown"], piercing: "prosperity", iron: true }),
	"mattock":            M({ name: "Mattock",            range: ["close"], piercing: "prosperity", iron: true, tags: ["messy", "awkward"] }),
	"mace-or-flail":      M({ name: "Mace or flail",      range: ["close"], iron: true, tags: ["forceful"] }),
	"battleaxe":          M({ name: "Battleaxe",          range: ["close"], iron: true, tags: ["messy"] }),
	"short-sword":        M({ name: "Short sword",        range: ["hand", "close"], iron: true }),
	"sword":              M({ name: "Sword",              range: ["close"], iron: true, damageBonus: 1 }),
	"warhammer":          M({ name: "Warhammer",          range: ["close"], iron: true, piercing: 2 }),
	// "Mallet, iron or wood (hand)" (Book I p.94): nothing on the number, but a weapon all the same. Iron OR wood,
	// so no material is known: a "vs. iron" box stays the table's to untick.
	"mallet":             M({ name: "Mallet",             range: ["hand"] }),

	// ---- Thrown / ranged (Let Fly) -------------------------------------------
	// "Javelins, a few, iron (thrown, x piercing, +1 damage, all out)": the one "all out" box is an ammo
	// status, so Let Fly's "deplete your ammo" pick is theirs to take (Book I p.73, p.94).
	"javelins":           M({ name: "Javelins",           range: ["thrown"], piercing: "prosperity", damageBonus: 1, ammo: true, iron: true }),
	// Its item prints the same "low ammo / all out" pair as the composite bow's. "Bow & iron arrows" (Book I p.94).
	"bow-arrows":         M({ name: "Bow & arrows",       range: ["near"], piercing: "prosperity", ammo: true, iron: true }),
	// "Sling (near, reload, awkward, low ammo, all out)" (Book I p.94).
	"sling":              M({ name: "Sling",              range: ["near"], ammo: true, tags: ["reload", "awkward"] }),
	"crossbow":           M({ name: "Crossbow",           range: ["far"], damageBonus: 1, piercing: "prosperity", ammo: true, tags: ["reload"] }),
	"composite-bow":      M({ name: "Composite bow",      range: ["far"], damageBonus: 1, piercing: "prosperity", ammo: true }),
	// "◇◇◇ uses": not an ammo status but a USE, marked each time it is thrown (Book I p.94 "uses: mark a ◇ each
	// time you use it; it's gone/useless when they're all marked"). See combat/attack-flow.js#spendWeaponUse.
	"naphtha":            M({ name: "Naphtha",            range: ["thrown"], area: true, ignoresArmor: true, damageDie: "d8", uses: true, tags: ["dangerous"] }),
};

/**
 * BRONZE WEAPONS (Book I p.95): "Common weapons, bronze (spears, daggers, etc.)" and "Weapon of war, bronze (as
 * the iron weapons of war, but no x piercing)". One catalog row stands for any of several weapons, so the
 * character is asked ONCE which one theirs is (combat/attack-flow.js#bronzeCandidate, #settleBronzeWeapon), and it then deals that
 * weapon's profile without "x piercing". Keyed by the bronze item's slug; the values are WEAPON_META keys.
 */
export const BRONZE_WEAPONS = Object.freeze({
	"bronze-common-weapon": Object.freeze(["spear", "long-spear", "knife-dagger", "hatchet", "mattock", "maul"]),
	"bronze-weapon-of-war": Object.freeze(["mace-or-flail", "battleaxe", "short-sword", "sword", "warhammer"]),
});

/**
 * The profile of `slug` made of bronze: its own reach, tags and +N, with no "x piercing" (a fixed piercing such
 * as the warhammer's 2 stays), no ammo track (the bronze row has none) and "Bronze" in its name. Null for a slug
 * that is not a weapon.
 */
export function bronzeMeta(slug) {
	const meta = WEAPON_META[slug];
	if (!meta) return null;
	return { ...meta, name: `Bronze ${lowercaseFirst(meta.name)}`, piercing: meta.piercing === "prosperity" ? 0 : meta.piercing, iron: false, ammo: false, bronze: true };
}

// Weapons a MOVE grants rather than the pack carries. The Lightbearer's holy light
// "counts as a weapon (d10 damage, hand, close, area, 2 piercing)" under Purifying
// Flames — a d10 that replaces the PC's own damage die (the naphtha case), which is the
// whole reason the move is worth taking. Keyed by the granting move's name; `slug` is
// virtual (no inventory item backs it) but unique, so the attack flow serializes and
// pre-selects it exactly like a carried weapon.
export const MOVE_GRANTED_WEAPONS = {
	"Purifying Flames": {
		slug: "purifying-flames-holy-light",
		meta: M({ name: "Holy light", range: ["hand", "close"], area: true, piercing: 2, damageDie: "d10" }),
		// A holy light has to actually be BURNING to swing it — but that, like whether the foe is a
		// creature of darkness, is the table's call rather than ours to enforce. So the row names
		// the state to look at and the line to say when it is off, and the sheet only reads them:
		// the next granted weapon with a precondition of its own adds two fields here instead of a
		// branch in the shared roll path.
		//   readyWhen      a property of the actor's StonetopCharacter that must be truthy
		//   unreadyNotice  the i18n key for the reminder posted when it is not
		readyWhen: "holyLight",
		unreadyNotice: "stonetop.holyLight.unlitAttackNotice",
	},
	// The Fox's "few iron throwing blades (near) on you; they don't take up space in your inventory.
	// Reset your ammo whenever you Outfit." Thrown as well as near, so the blow flies rather than
	// swings and a Musclebound hand counts it as the thrown attack it is. Their ammo is the MOVE's
	// own track (○ a few left ○ out), not an inventory item's: `ammoStore: "move"` tells the attack
	// flow to read and mark it there (combat/attack-flow.js#weaponAmmoIndex).
	[ALL_IN_THE_WRIST]: {
		slug: "all-in-the-wrist-throwing-blades",
		meta: M({ name: "Iron throwing blades", range: ["near", "thrown"], iron: true, ammo: true }),
		ammoStore: "move",
	},
	// A Ravenous Thrall's "horrid, iron-rending maw (hand, 3 piercing, messy) for as long as you wish"
	// (Book I p.153), bought with 1 Favor. The move that grants it is made when the maw comes out and
	// deleted when it goes away (post-death-outcomes.js#setRavenousMaw), so owning the move IS the maw
	// being out, and the weapon is offered exactly then.
	[HORRID_MAW]: {
		slug: "ravenous-horrid-maw",
		meta: M({ name: "Horrid maw", range: ["hand"], piercing: 3, tags: ["messy"] }),
	},
};

/**
 * The rest of All in the Wrist: "Any knife or dagger gets the thrown tag in your hands." Read off
 * the weapon's NAME, so the catalog's knife and silver-alloy dagger and a dagger picked up in play
 * all count, the way the book's "any" means.
 */
const KNIFE_OR_DAGGER = /\b(?:knife|knives|daggers?)\b/i;

/** Is this weapon a knife or a dagger? Accepts a WEAPON_META entry or any record with a `name`. */
export function isKnifeOrDagger(meta) {
	return !!meta && KNIFE_OR_DAGGER.test(String(meta.name ?? ""));
}

/** `meta` as it is in the hands of someone with All in the Wrist: a knife or dagger gains `thrown`. */
export function withWristThrow(meta) {
	if (!isKnifeOrDagger(meta) || meta.range.includes("thrown")) return meta;
	return { ...meta, range: [...meta.range, "thrown"] };
}

/**
 * Attacking with nothing in hand. Not carried, and not a weapon anyone owns — the attack flow
 * shows it as a row beside a move-granted weapon so a weapon nobody picked up is never the only
 * answer on offer. Damage falls back to the PC's own die, which is what unarmed already did.
 */
export const UNARMED_META = M({ name: "Unarmed", range: ["hand"] });

/**
 * The weapon a move grants, or null.
 *
 * `whenStat` and `viaMove` come back with it, both read off the move's alt-stat grant rather
 * than recorded a second time here, so changing that one row changes every side:
 *   whenStat  the stat whose choice implies this weapon, so picking +WIS pre-selects the holy
 *             light in the weapon prompt;
 *   viaMove   the attack move the weapon rides on ("Clash"), which is what lets USING the
 *             granting move be that attack with this weapon already in hand.
 */
export function grantedWeaponForMove(moveName) {
	const granted = MOVE_GRANTED_WEAPONS[moveName];
	if (!granted) return null;
	const grant = altStatGrantForMove(moveName);
	return { ...granted, whenStat: grant?.altStat ?? null, viaMove: grant?.whenMove ?? null };
}

export const MELEE_RANGES  = new Set(["hand", "close", "reach"]);
export const RANGED_RANGES = new Set(["near", "far"]);

/**
 * WEAPONS OF WAR (a steading improvement): "you can treat maces, flails, battleaxes, warhammers,
 * and all types of swords as common items... Battleaxes and swords have 'x piercing', where x is
 * the steading's current Prosperity."
 */
export const WEAPONS_OF_WAR_COMMON = new Set(["mace-or-flail", "battleaxe", "warhammer", "short-sword", "sword"]);
export const WEAPONS_OF_WAR_PIERCING = new Set(["battleaxe", "short-sword", "sword"]);

/** Metadata for a weapon slug, or null if the slug isn't a known weapon
 *  (tools, supplies, and write-ins fall through here). With `weaponsOfWar`, a battleaxe or sword
 *  carries the improvement's "x piercing". */
export function weaponMeta(slug, { weaponsOfWar = false } = {}) {
	const meta = WEAPON_META[slug] ?? null;
	if (meta && weaponsOfWar && WEAPONS_OF_WAR_PIERCING.has(slug) && !meta.piercing) return { ...meta, piercing: "prosperity" };
	return meta;
}

/** A melee weapon can be used with Clash (has a hand/close/reach range). */
export function isMeleeWeapon(meta) {
	return !!meta && meta.range.some(r => MELEE_RANGES.has(r));
}

/** A thrown weapon (spear, hatchet, javelins, naphtha) — usable with Let Fly. */
export function isThrownWeapon(meta) {
	return !!meta && meta.range.includes("thrown");
}

/** A true ranged weapon (bow/sling/crossbow) — usable with Let Fly. */
export function isRangedWeapon(meta) {
	return !!meta && meta.range.some(r => RANGED_RANGES.has(r));
}

/** Weapons offered for Clash — melee. */
export function isClashWeapon(meta) {
	return isMeleeWeapon(meta);
}

/** Weapons offered for Let Fly — thrown or ranged. Thrown weapons (e.g. Spear)
 *  therefore appear in BOTH the Clash and Let Fly lists. */
export function isLetFlyWeapon(meta) {
	return isThrownWeapon(meta) || isRangedWeapon(meta);
}

/** A `messy` weapon — its attacks are especially destructive (Weapons of War). Accepts
 *  either a WEAPON_META entry or the serialized weapon baked into a chat card, since both
 *  carry `tags`. */
export function isMessyWeapon(weapon) {
	return !!weapon?.tags?.includes("messy");
}

/** A `forceful` weapon — it can knock a target around, maybe off their feet. Accepts a
 *  WEAPON_META entry or a serialized card weapon (both carry `tags`). */
export function isForcefulWeapon(weapon) {
	return !!weapon?.tags?.includes("forceful");
}

/** The armor-facing half of a weapon's traits: what it does to the target's armor when the
 *  damage is applied. Split out so the damage card, which has room for nothing else, still
 *  words piercing exactly as the picker's full readout does. Accepts a WEAPON_META entry or
 *  a serialized card weapon. */
export function weaponArmorBits(meta) {
	const bits = [];
	if (meta.piercing === "prosperity") bits.push("x piercing");
	else if (meta.piercing) bits.push(`${meta.piercing} piercing`);
	if (meta.ignoresArmor) bits.push("ignores armor");
	return bits;
}

/**
 * What a blow's weapon is MADE of, as far as the book says: "bronze" (Book I p.95's bronze weapons), "iron" (p.94-95's
 * iron weapons, fine steel included), "silver" (the silver-alloy dagger, a silver tag), or null when nothing says. It
 * is what a monster's "Armor N vs. iron" / "vs. bronze" exception is checked against on the damage card
 * (combat/attack-flow.js versusRowsFor). Accepts a WEAPON_META entry or a serialized card weapon; a card weapon
 * written before it carried a material is read off WEAPON_META by its slug.
 */
export function weaponMaterial(meta) {
	if (!meta) return null;
	if (typeof meta.material === "string" && meta.material) return meta.material;
	const own = meta.bronze || meta.iron || meta.tags?.includes?.("silver") ? meta : (WEAPON_META[meta.slug] ?? meta);
	if (own.bronze) return "bronze";
	if (own.iron) return "iron";
	if (own.tags?.includes?.("silver")) return "silver";
	return null;
}

/**
 * The catalog's "Extra arrows (x piercing, plenty left, low ammo, all out)" (Book I p.94). Not a weapon: a bow's
 * spare quiver, whose statuses are the next ones a bow's "deplete your ammo" marks once the bow's own are spent
 * ("mark the next available status (left to right)", p.94). See combat/attack-flow.js#withSpareArrows.
 */
export const EXTRA_ARROWS_SLUG = "extra-arrows";

/**
 * WEAPONS AN ARCANUM GRANTS for a Let Fly, each as its card prints it (Book II), offered in the weapon picker only
 * while the card says it may be used (combat/arcana-attacks.js#arcanaAttackWeapons), with the printed stat in place
 * of +DEX and the printed price asked before the attack is made (#payArcanaGrantCost).
 *
 *   card      the arcanum's slug
 *   gate      `backBoxes`: the back's mysteries (by their printed name) that must be ticked, the card unlocked;
 *             `carried`: the card's curio must be carried (`name`: under that side's name, i.e. its back realised;
 *             data/arcana-rules.js#ARCANA_WEAPONS);
 *             `identified`: the card must be identified (a front move the players have not read is not theirs).
 *   stat      the stat the Let Fly rolls instead of +DEX
 *   cost      "fury" (1 Fury off Storm's Fury), "debility" (mark one), "vortex" (the gathered energy goes)
 *   gmDamage  the card names no damage: "inflicting damage and other effects of the GM's choosing"
 */
export const ARCANA_GRANTED_WEAPONS = Object.freeze({
	// Storm Markings, CHOSEN OF THE STORM-BRINGER: "Add these to the list of potential manifestations granted by Storm's
	// Fury: Roll +CON to Let Fly with a bolt of lightning (2d6 damage, thrown, forceful, loud, dangerous, ignores
	// armor)", a manifestation, so it spends Fury "1-for-1" (Storm's Fury).
	stormBolt: Object.freeze({
		slug: "storm-markings-lightning-bolt", card: "storm-markings", grantedBy: "Chosen of the Storm-bringer",
		gate: Object.freeze({ backBoxes: Object.freeze(["STORM'S FURY", "CHOSEN OF THE STORM-BRINGER"]) }),
		stat: "con", cost: "fury",
		meta: M({ name: "Bolt of lightning", range: ["thrown"], damageDie: "2d6", ignoresArmor: true, tags: ["forceful", "loud", "dangerous"] }),
	}),
	// The Azure Hand's front: having gathered the energy about the Hand, "choose 1 ... Fling the energy, rolling +INT to
	// Let Fly (thrown, dangerous), inflicting damage and other effects of the GM's choosing". Choosing it ends the vortex.
	azureFling: Object.freeze({
		slug: "azure-hand-fling", card: "azure-hand", grantedBy: "Azure Hand",
		gate: Object.freeze({ carried: "azure-hand", identified: true }),
		stat: "int", cost: "vortex", gmDamage: true,
		meta: M({ name: "Flung energy", range: ["thrown"], tags: ["dangerous"] }),
	}),
	// The Aetherium Spear (the corroded spearhead's back): "When you point the aetherium spear at your foes and bellow a
	// thunderous warcry, mark a debility and unleash a blast of lightning (far, area, forceful, loud, dangerous), rolling
	// +STR to Let Fly instead of +DEX (and you cannot choose to deplete ammo)". No ammo track, so no deplete row.
	aetheriumBlast: Object.freeze({
		slug: "aetherium-spear-blast", card: ARCANA_WEAPONS.aetheriumSpear.slug, grantedBy: ARCANA_WEAPONS.aetheriumSpear.name,
		gate: Object.freeze({ carried: ARCANA_WEAPONS.aetheriumSpear.slug, name: ARCANA_WEAPONS.aetheriumSpear.name }),
		stat: "str", cost: "debility",
		meta: M({ name: "Blast of lightning", range: ["far"], area: true, tags: ["forceful", "loud", "dangerous"] }),
	}),
});

/** A short readout of a weapon's mechanically-relevant traits — the weapon picker's
 *  subtitle, and the stat picker's note for a move-granted weapon. Accepts a WEAPON_META
 *  entry or a serialized card weapon. Lives here, not in the attack flow, so both callers
 *  word a weapon the same way. */
export function weaponTraitText(meta) {
	const bits = [meta.range.join(", ")];
	if (meta.damageBonus) bits.push(`${meta.damageBonus > 0 ? "+" : ""}${meta.damageBonus} damage`);
	bits.push(...weaponArmorBits(meta));
	if (meta.area) bits.push("area");
	if (meta.damageDie) bits.push(`${meta.damageDie} damage`);
	if (meta.tags?.length) bits.push(meta.tags.join(", "));
	return bits.filter(Boolean).join(" · ");
}
