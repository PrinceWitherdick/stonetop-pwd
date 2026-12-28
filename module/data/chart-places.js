// The places Book II charts a course to itself.
//
// Chart a Course (Book I p.302) has the GM pick requirements and challenges for a trip. For five
// places the gazetteer has already made that pick: "On any expedition into Ferrier's Fen: …". Each
// list here is one of those, line for line, so the walkthrough can put a place's own lines on the
// trip in one act instead of leaving them on a journal page nobody opens mid-step.
//
// PURE, like dialogs/expedition-data.js, which resolves these keys beside its own twelve: the
// Chronicle compiler imports that file, so nothing here may touch a Foundry global.
//
// `text` is trusted authored HTML, printed unescaped. A page is written "Book II, p.123" so the
// citation pass (books/book-cite-links.js) links it; a bare "p.130" after one in the same line
// reads as the same book.
//
// `group` is which of Chart a Course's two headings a line stands under. The book prints each list
// as one run of tick boxes, so the split is ours, made the way Book I p.302 sorts its own twelve:
// what you must have, wait for or travel to is a requirement, and what you risk or must get past is
// a challenge. A line that offers a choice between the two (the Fen's "Choose 1", the Tower's
// snows) is a requirement, because that is the half the party has to decide before leaving.
//
// `covers` names the generic line that says the same thing once a route is plotted ("It'll take at
// least ___ days", "First travel to ___"). A trip carries one or the other, never both: see
// `chartHasLine` below, which every reader asking "is that generic line on the list?" goes through.
// Two places' lines that cover the same one are two requirements, and a trip to both carries both.
//
// `suggest` is when a trip is likely bound there, which only ever offers the list and never adds
// it (utils/chart-place-suggest.js): `stops` are travel-table places the route reaches, `words` is
// matched against what the GM wrote for the trip, and `caption` is a region the maps letter but no
// leg reaches, so a hand-laid mark within `reach` (percent of the map's width) of its lettering
// counts. Ferrier's Fen is the one that needs it: Marshedge stands 9 away and is not in the Fen.

const item = (key, group, text, covers = null) => Object.freeze({ key, group, text, covers });
const need = (key, text, covers = null) => item(key, "requirements", text, covers);
const risk = (key, text) => item(key, "challenges", text);

export const CHART_PLACES = Object.freeze([
	Object.freeze({
		id: "ferriersFen", name: "Ferrier's Fen", icon: "fa-water", page: 117,
		suggest: Object.freeze({
			words:   /ferrier['’]?s\s+fen|\bthe\s+fen\b/i,
			caption: Object.freeze({ map: "worlds-end", slug: "ferriers-fen", reach: 8 }),
		}),
		items: Object.freeze([
			need("fenBendisOrPerilous", "Choose 1: you need to bring a pouch of bendis root (Value 1 in Marshedge) per day, burnt constantly, <em>or</em> the way will be perilous, filled with dangers"),
			need("fenGuide",     "You need a knowledgeable guide, like a fen-walker (Book II, p.117)"),
			risk("fenLost",      "You risk getting lost nonetheless"),
			risk("fenTerrain",   "The terrain itself is treacherous; you risk injury along the way"),
			risk("fenGrueling",  "The way will be grueling; you risk exhausting yourselves/your resources"),
			risk("fenBlight",    "You risk contracting fen blight (Book II, p.123)"),
			risk("fenSuarachan", "You risk drawing the attention of the suarachan (except in winter)"),
		]),
	}),
	Object.freeze({
		id: "frozenWastes", name: "The Frozen Wastes", icon: "fa-snowflake", page: 173,
		suggest: Object.freeze({ words: /frozen\s+wastes|\bthe\s+wastes\b/i }),
		items: Object.freeze([
			need("wastesGuide",       "You need a knowledgeable guide, like a mammoth herder (Book II, p.177), who knows the ways of this place"),
			need("wastesFuel",        "You need lots of firewood or dried dung, for you'll find no fuel and even in the summer the &ldquo;nights&rdquo; can be freezing"),
			risk("wastesGrueling",    "The way will be grueling (from cold and mud and bugs); you risk exhausting yourselves/your supplies"),
			risk("wastesPredators",   "You need to watch out for predators, like wolves (Book II, p.209) or mchebra-gris (kleztigrs, basically, see p.379)"),
			risk("wastesKettleLakes", "You need to watch out for kettle lakes, easily mistaken for ice or shallow standing water"),
			risk("wastesCurse",       "You risk succumbing to the Howling Curse (Book II, p.492), which taints much of the Wastes"),
		]),
	}),
	Object.freeze({
		id: "labyrinth", name: "The Labyrinth", icon: "fa-dungeon", page: 243,
		suggest: Object.freeze({ words: /\blabyrinth\b/i }),
		items: Object.freeze([
			need("labyrinthSupplies", "You'll need plenty of light sources and more supplies than you'd think"),
			need("labyrinthGuide",    "You need a knowledgeable guide or an accurate map"),
			risk("labyrinthLost",     "Even then, you risk getting lost"),
			risk("labyrinthSurmount", "You must surmount any number of tight squeezes and difficult climbs"),
			risk("labyrinthPerilous", "The way is perilous, plagued with danger"),
		]),
	}),
	Object.freeze({
		id: "ruinedTower", name: "The Ruined Tower", icon: "fa-chess-rook", page: 335,
		suggest: Object.freeze({ stops: Object.freeze(["the-ruined-tower"]), words: /ruined\s+tower/i }),
		items: Object.freeze([
			need("towerDays",     "It'll take at least a day each way, and a corresponding amount of supplies", "days"),
			need("towerLight",    "You'll need to bring light sources (if you intend to explore the tunnels)"),
			need("towerSnows",    "If there have been heavy snows, you must wait until the thaw, <em>or</em> you'll need snowshoes, and the way will still be grueling; you risk exhausting yourselves and/or your gear"),
			risk("towerNosgalau", "You need to watch out for nosgalau (Book II, p.272) and other dangers (p.130) of the Flats"),
		]),
	}),
	// The book nests this one: two lines, then a list for the way to the mountain's foot and a
	// second for the climb. Chart a Course keeps one flat list per heading, so each nested line
	// says which leg it belongs to.
	Object.freeze({
		id: "torsFist", name: "Tor's Fist", icon: "fa-mountain", page: 481,
		suggest: Object.freeze({ stops: Object.freeze(["tors-fist"]), words: /tor['’]?s\s+fist/i }),
		items: Object.freeze([
			need("torWait",              "You'll need to wait until late spring or summer to have any chance"),
			need("torFirstTravel",       "First you must travel to the Foothills (Book II, p.144) or Barrier Pass (p.26), and from there to the base of Tor's Fist", "firstTravel"),
			need("torBaseDays",          "To the base: it'll take at least 5 days (from the Foothills) or 6 days (from Barrier Pass), and a corresponding amount of supplies", "days"),
			need("torBaseGuide",         "To the base: you need a knowledgeable guide or accurate map"),
			need("torBaseBring",         "To the base: you need to bring warm clothes, climbing gear, and fuel for cookfires"),
			risk("torBaseTerrain",       "To the base: the terrain is treacherous; you risk injury"),
			risk("torBaseGrueling",      "To the base: the way will be grueling; you risk exhausting yourselves/your resources"),
			risk("torBasePerilous",      "To the base: the way is perilous, filled with dangers"),
			need("torSummitDays",        "To the summit: it'll take at least 5 days, lest you get altitude sickness (Book II, p.489)"),
			need("torSummitMountaineer", "To the summit: you need to bring a skilled mountaineer"),
			risk("torSummitClimb",       "To the summit: the climb is treacherous and grueling; you risk injury, exhaustion, or both"),
			risk("torSummitAttention",   "To the summit: you risk drawing the attention of whatever it is that's up there"),
			risk("torSummitAscent",      "To the summit: you must brave the final ascent: a sheer climb in heavy winds"),
		]),
	}),
]);

/** The places as a sentence lists them. tests/dialogs/expedition-chart-places.test.js holds it to CHART_PLACES. */
export const CHART_PLACE_NAMES = "Ferrier's Fen, the Frozen Wastes, the Labyrinth, the Ruined Tower and Tor's Fist";

/** One charted place, or null. */
export function chartPlace(id) {
	return CHART_PLACES.find(place => place.id === id) ?? null;
}

/** The place line with this key, or null. Keys are unique across every place and the generic twelve. */
export function chartPlaceItem(key) {
	for (const place of CHART_PLACES) {
		const found = place.items.find(it => it.key === key);
		if (found) return found;
	}
	return null;
}

/**
 * The place lines a route's row was standing in for (`standsFor`, noted when the place's list went on
 * without them), owed back when the route can no longer make that row and it comes off. Not a line that
 * is on the list by now, nor one of a place the GM has since taken every other line of off.
 */
export function chartLinesOwed(row, list) {
	const has = key => list.some(e => e?.key === key);
	return (row?.standsFor ?? []).filter(key => !has(key)
		&& CHART_PLACES.some(place => place.items.some(it => it.key === key) && place.items.some(it => has(it.key))))
		.map(chartPlaceItem);
}

/**
 * Is this line already on the trip's list, as itself or as a place's line that covers it?
 *
 * The Ruined Tower's "at least a day each way" and the route's "It'll take at least ___ days" are
 * one requirement said twice, so a trip carries whichever arrived first: the route does not add
 * its line over a place's, and a place's lines leave out the one the route already put there.
 */
export function chartHasLine(list, key) {
	return (Array.isArray(list) ? list : []).some(e => !!e?.key && (e.key === key || chartPlaceItem(e.key)?.covers === key));
}
