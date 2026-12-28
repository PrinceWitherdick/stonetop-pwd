// The decisions a stat block leaves to the GM.
//
// Most of Book II's stat blocks are finished numbers. A few are not: "Armor 1 to 3 (skill, armor,
// and/or shield)", "Instinct (pick 1 or roll 1d6)", "HP varies; Armor by HP", a Tulpa printed as a
// card of tick boxes. An actor holds one value per field, so each of these shipped as a guess, with
// the real decision buried in the Qualities text or dropped.
//
// Each list here is one stat block's open decisions, by its pack id. The monster sheet draws them as a
// "Choices to make" strip (actors/monster/monster-choice-plan.js decides what a pick writes), on the
// world's copy and on each token of it, so one adventurer carries a shield and the next does not.
// NEVER ASKED WHEN THE ACTOR IS CREATED: monsters arrive two hundred at a time from the world seed, or
// mid-scene from Start a Fight, and nobody is there to answer. And never blocking: a GM who runs the
// creature as printed leaves the line alone, or dismisses it.
//
// PURE DATA. No Foundry globals, so the suite reads it directly.
//
// A choice:
//   key      what the answer is stored under; never reuse one on the same stat block
//   label    the question, as the strip prints it
//   hint     a line under it, where the book's own words need saying (optional)
//   kind     "one" (a list), "many" (tick boxes, up to `max`) or "text" (the GM's own words)
//   commit   what the button says: the outcome it commits, per the style guide
//   die      "d6" where the book says "pick or roll"; each option then names its `faces`
//   repeat   true where the book has the line settled again in play: it stays on the strip, open on
//            its last answer, until the GM dismisses it (optional)
//   again    the faces that say "roll again twice", which no option names (optional)
//   options  for "one" and "many": { id, label, faces?, effect }
//   effect   for "text": the one effect, with {text} standing for what was typed
//
// An effect (every part optional):
//   hp        a number, or "+4" on top of what the sheet holds
//   armor     { value, source }
//   damage    { value, formula } to replace the line; or `die` to swap the die in it (a line
//             that prints one die only), `plus` to add to it, `step` to move it a die size, `tags` to add to its bracket
//   instinct  the words after "Instinct"; several picks are joined
//   tags      added to the tag line; `dropTags` taken off it
//   moves     names, or { name, rollFormula }, added if the sheet has no move of that name
//   qualities sentences added to Qualities
//   set       any other { path: value }. A size goes here as well as in `tags`: the sheet's header, the
//             print and the HP reset read `system.size`, never the tag

import { ORGANIZATIONS } from "./monster-builder.js";

const armor = (value, source) => ({ armor: { value, source } });

/** "What is it wearing?", for a stat block whose Armor the book prints as a range. */
const armorChoice = (hint, ...options) => ({
	key: "armor", label: "What is it wearing?", hint, kind: "one", commit: "Set its Armor",
	options: options.map(([value, label, source]) => ({ id: `armor${value}`, label: `${label} (Armor ${value})`, effect: armor(value, source) })),
});

const hidesAndShield = armorChoice("The book prints Armor 0 to 2 (thick hides, shield).",
	[0, "Neither", ""], [1, "Thick hides or a shield", "thick hides or shield"], [2, "Thick hides and a shield", "thick hides, shield"]);

const banditArmor = armorChoice("The book prints Armor up to 2 (hides, shields).",
	[0, "Neither", ""], [1, "Hides or a shield", "hides or shield"], [2, "Hides and a shield", "hides, shield"]);

/** An option that sets the instinct to the words it is listed as, with the moves that come with it. */
const instinct = (id, faces, words, ...moves) => ({ id, faces, label: words, effect: { instinct: words, moves } });

/** An option that makes the creature a horde, a group or solitary, with the HP, die and count that go with it. */
const asOrganization = (id, words) => {
	const { hp, die, count } = ORGANIZATIONS.find(o => o.id === id);
	return { id, label: `${words} (HP ${hp}, ${die} damage)`, effect: { hp, damage: { die }, tags: [id],
		dropTags: ORGANIZATIONS.map(o => o.id).filter(other => other !== id), set: { "system.organization": id, "system.count": count } } };
};

// A vortex's size is its HP (Book II p.408): tiny 1-5 (Armor 1, d8-2), small 6-11 (Armor 2, d8),
// medium 12-18 (Armor 2, d10), large 19-23 (Armor 3, d10+3), huge 24-28 (Armor 3, d10+5). Each size
// opens at the top of its band. A stat block leaves a medium creature's size blank. `rock` is the earth vortex's "+1 (made of rock)".
const vortexSize = (rock = 0) => ({
	key: "size", label: "How big is it now?", kind: "one", repeat: true, commit: "Set its size",
	hint: "A vortex's HP is its power: its size, Armor and damage follow it as it gains or loses HP.",
	options: [
		["tiny", "Tiny (1-5 HP)", 5, 1, "d8-2"], ["small", "Small (6-11 HP)", 11, 2, "d8"], ["medium", "Medium (12-18 HP)", 18, 2, "d10"],
		["large", "Large (19-23 HP)", 23, 3, "d10+3"], ["huge", "Huge (24-28 HP)", 28, 3, "d10+5"],
	].map(([id, label, hp, value, die]) => ({ id, label, effect: { hp, armor: { value: value + rock, source: rock ? "made of rock" : "" }, damage: { die }, set: { "system.size": id === "medium" ? "" : id } } })),
});

export const MONSTER_CHOICES = {
	// ── Armor the book prints as a range ────────────────────────────────────────────────────────
	aAknV9EMnUjJvRL3: [ // Adventurer (Book II p.260)
		armorChoice("The book prints Armor 1 to 3 (skill, armor, and/or shield).",
			[1, "Skill alone", "skill"], [2, "Skill, and armor or a shield", "skill, armor or shield"], [3, "Skill, armor and a shield", "skill, armor, shield"]),
		{ key: "tag", label: "One more tag", hint: "The book prints “Group, hoarder, devious, [pick 1 more]”.", kind: "text",
			commit: "Add the tag", placeholder: "cunning, lucky, reckless…", effect: { dropTags: ["[pick 1 more]"], tags: ["{text}"] } },
	],
	"05mh4Ag0uKxRVY8j": [hidesAndShield], // Hillfolk Rider (p.234)
	"7ID9ieGRtwH4QoE8": [hidesAndShield], // Spirit-talker (p.235)
	lfKTKPxpxxExPr8B: [banditArmor],      // Bandit (p.131)
	BanditManmarchHd: [banditArmor],      // Bandit (South Manmarch) (p.355)
	V5DQxuoMBLOw1qEW: [ // Thraulgwyn Raider (p.253)
		armorChoice("The book prints Armor 0 or 1 (human hide).", [0, "Bare", ""], [1, "Wearing human hide", "human hide"]),
	],

	// ── Pick or roll who it is ──────────────────────────────────────────────────────────────────
	Yybkf0saCMZRKEYf: [ // Tulpa (p.527): "Pick 2 additional tags, an instinct, 2 additional moves, and its cost."
		{ key: "tags", label: "Two more tags", kind: "many", max: 2, commit: "Set its tags",
			options: ["eager", "fierce", "kind", "sly", "timid", "willful"].map(tag => ({ id: tag, label: tag, effect: { tags: [tag] } })) },
		{ key: "instinct", label: "Its instinct", kind: "one", commit: "Set its instinct",
			options: ["to play", "to learn", "to flaunt"].map(words => instinct(words.slice(3), undefined, words)) },
		{ key: "moves", label: "Two more moves", kind: "many", max: 2, commit: "Add the moves",
			options: [["light", "Produce light (area, reach)"], ["carry", "Carry or manipulate an item"], ["message", "Deliver a message"], ["spy", "Spy on someone or something"]]
				.map(([id, name]) => ({ id, label: name, effect: { moves: [name] } })) },
		{ key: "cost", label: "Its cost", kind: "one", commit: "Set its cost",
			options: ["respect given", "new experiences", "comfort or compassion"].map((c, n) => ({ id: `cost${n + 1}`, label: c, effect: { qualities: [`Cost: ${c}.`] } })) },
	],
	Vb5tyDtljq9QiGwW: [ // Bhoka (p.490): "Pick or roll for the bhoka's instinct and the associated moves."
		{ key: "instinct", label: "Its vice", hint: "Each instinct brings its two moves. On a 6, roll again twice.", kind: "many", max: 2, die: "d6", again: [6],
			commit: "Set its instinct", options: [
				instinct("adored", [1], "to bask in the fear or adoration of others",
					"Bellow like thunder, terrifying and awesome", { name: "Fling lightning, 1d10+3 damage (far, forceful, loud, reload)", rollFormula: "d10+3" }),
				instinct("thief", [2], "to steal finery, companionship, and precious things",
					"Skulk about a steading, choosing its targets", "Turn itself, and anything it takes, into flowing mist"),
				instinct("hunger", [3], "to sate its never-ending hunger",
					{ name: "Chomp off a limb and gulp it down, 1d10+5 damage (hand, messy, 3 piercing)", rollFormula: "d10+5" },
					"Create a maelstrom of wind, sucking everything nearby towards its gaping maw (near, area, reload)"),
				instinct("vengeful", [4], "to lash out and avenge itself for even the slightest offence",
					"Snatch someone and fling them against a wall, tree, or ally",
					{ name: "Transform into a swirling cloud of wind, hail, sleet, and lightning; 1d10+3 damage (area, reach, forceful, reload)", rollFormula: "d10+3" }),
				instinct("lazy", [5], "to be lazy, to force others into servitude",
					"Drag someone off into the night", "Freeze things: flesh, moisture, the very air"),
			] },
		{ key: "trait", label: "Its special trait", kind: "one", die: "d6", commit: "Set its trait", options: [
			{ id: "huge", faces: [1], label: "Huge (+4 HP, +2 damage)", effect: { hp: "+4", damage: { plus: 2 }, dropTags: ["large"], tags: ["huge"], set: { "system.size": "huge" } } },
			{ id: "arms", faces: [2], label: "Four or even six arms (+area to its damage)", effect: { damage: { tags: ["area"] }, qualities: ["Four or even six arms."] } },
			{ id: "tongue", faces: [3], label: "Lashing tongue or tail", effect: { moves: [{ name: "Lash with tongue or tail, 1d8+1 damage (reach, grabby)", rollFormula: "d8+1" }] } },
			{ id: "scales", faces: [4], label: "Scales of ice or rock (Armor 3)", effect: armor(3, "scales of ice or rock") },
			{ id: "wings", faces: [5], label: "Wings (can fly)", effect: { qualities: ["Wings: it can fly."] } },
			{ id: "regenerates", faces: [6], label: "Regenerates wounds", effect: { qualities: ["Regenerates wounds, unless from ritually prepared weapons."] } },
		] },
	],
	lUuc66QokgbxU7X2: [ // Shade (p.85): "Instinct (pick 1 or roll 1d6)"
		{ key: "instinct", label: "Its instinct", kind: "one", die: "d6", commit: "Set its instinct", options: [
			instinct("refuse", [1], "to refuse to go back"),
			instinct("longings", [2], "to fulfill its longings"),
			instinct("bemoan", [3, 4], "to bemoan its fate"),
			instinct("rest", [5, 6], "to return to its rest"),
		] },
	],
	kjKV3SgkKh8gC8Y1: [ // Base Archon (p.302): "Instinct per its purpose", on a d12
		{ key: "purpose", label: "Its purpose", kind: "one", die: "d12", commit: "Set its instinct", options: [
			instinct("destroy", [1], "to seek out and destroy"),
			instinct("judge", [2], "to find, judge, and punish"),
			instinct("capture", [3, 4], "to capture or retrieve"),
			instinct("warn", [5, 6], "to warn, castigate, or correct"),
			instinct("protect", [7, 8, 9, 10, 11, 12], "to stand watch and protect"),
		] },
	],
	Jmyo1j9nBbYSCU9z: [ // Fomoraij (p.142): "Instinct [Use constraint as a guide]"
		{ key: "instinct", label: "Its instinct", hint: "The book leaves it to you, with the Fomoraij's constraint as the guide.", kind: "text",
			commit: "Set its instinct", placeholder: "to keep what is its own…", effect: { instinct: "{text}" } },
	],

	// ── Size sets the numbers ───────────────────────────────────────────────────────────────────
	"8KHfTcPYblTJRpV1": [vortexSize(1)], // Earth Vortex (p.409)
	"1U5ExYjZPgmW0Gck": [vortexSize()],  // Fire Vortex
	baV7yiVwXMTKa49B: [vortexSize()],    // Lightning Vortex
	iGFc9muBkF8HMgDQ: [vortexSize()],    // Water Vortex
	JRoNGWPbEVDVTu1s: [vortexSize()],    // Wind Vortex
	"0ZKo6trYa54afrSZ": [ // Hollow Fae (p.114): "A large Hollow Fae is tougher than shown above…"
		{ key: "size", label: "How big is it?", kind: "one", commit: "Set its size", options: [
			{ id: "printed", label: "As printed (19 HP)", effect: {} },
			{ id: "large", label: "Large (23 HP, +1 damage, reach)", effect: { hp: 23, damage: { plus: 1, tags: ["reach"] }, tags: ["large"], set: { "system.size": "large" } } },
			{ id: "huge", label: "Huge (27 HP, +3 damage, reach)", effect: { hp: 27, damage: { plus: 3, tags: ["reach"] }, tags: ["huge"], set: { "system.size": "huge" } } },
		] },
	],
	BCA8xC2gsvHO43ou: [ // Servant of Daagon (p.56): "Choose or roll for their number appearing and their size."
		// Not the numbers in servant-of-daagon.js, and neither is wrong: those are p.561's, for the
		// Servants the Ring calls up, whose sizes the book prints differently.
		{ key: "number", label: "How many appear?", kind: "one", commit: "Set their number", options: [
			asOrganization("horde", "A horde"), asOrganization("group", "A group"), asOrganization("solitary", "Just one"),
		] },
		{ key: "size", label: "How big are they?", hint: "Set their number first: size works from it.", kind: "one", commit: "Set their size", options: [
			{ id: "small", label: "Child-sized (damage die one size smaller, hand)", effect: { damage: { step: -1, tags: ["hand"] }, tags: ["small"], set: { "system.size": "small" } } },
			{ id: "person", label: "Person-sized, wolf-sized, boar-sized (close)", effect: {} },
			{ id: "large", label: "Horse-sized (+4 HP, +2 damage, close, reach)", effect: { hp: "+4", damage: { plus: 2, tags: ["reach"] }, tags: ["large"], set: { "system.size": "large" } } },
		] },
	],

	// ── What it has in its hands ────────────────────────────────────────────────────────────────
	cAurDbvbZfzfFMAf: [ // Laborers (p.197)
		{ key: "weapon", label: "What are they fighting with?", kind: "one", commit: "Set their damage", options: [
			{ id: "fists", label: "Fists and boots, d4 (hand)", effect: { damage: { value: "fists and boots d4 (hand)", formula: "d4" } } },
			{ id: "pickax", label: "Pickaxes, d6 (close, messy, 1 piercing)", effect: { damage: { value: "pickax d6 (close, messy, 1 piercing)", formula: "d6" } } },
		] },
	],
	PYut3j1FvTwjCvSM: [ // Unliving Chimera (p.524)
		{ key: "beasts", label: "Whose bones is it made of?", hint: "It has a tag for each beast, and can do something each of them could.", kind: "text",
			commit: "Add its tags", placeholder: "wolf, crow…", effect: { tags: ["{text}"] } },
	],
	I8J5ARGoRPfBMNBb: [ // Ulliam Unlucky (p.82): "whatever's at hand d8 w/disadvantage (tags vary)"
		{ key: "weapon", label: "What has he got to hand?", hint: "Give its tags, as for any weapon.", kind: "text",
			commit: "Set his damage", placeholder: "hand, forceful", effect: { damage: { value: "whatever's at hand d8 w/disadvantage ({text})", formula: "d8" } } },
	],
};

/** The open decisions of the stat block with this pack id: its list, or an empty one. */
export function monsterChoiceList(packId) {
	return MONSTER_CHOICES[packId] ?? [];
}
