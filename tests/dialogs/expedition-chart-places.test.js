import Handlebars from "handlebars";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "fs";
import { readRepo as read } from "../fakes/css.js";

// Chart a Course: the five places Book II has already charted.
//
// Book I leaves the GM to pick a trip's requirements and challenges. For Ferrier's Fen, the Frozen
// Wastes, the Labyrinth, the Ruined Tower and Tor's Fist the gazetteer makes the pick itself ("On
// any expedition into Ferrier's Fen: …"), and until this those five lists were only on their
// journal pages, where nobody charting a course would see them.
//
// What is held here:
//   • the lists resolve like the generic twelve, so the step, Running the journey and the Chronicle
//     print them with no code of their own;
//   • a place's whole list goes on in one act, each line under its own heading, and never twice;
//   • a place's line and the route's generic line for the same thing never both stand on a trip;
//   • the step only SUGGESTS a place. Three of the five are not on the travel table, so nothing can
//     know a trip goes there, and a suggestion that added lines would be a ruling made for the GM;
//   • the lists are the book's, checked against the gazetteer pages the packs ship.

vi.mock("../../module/book2-art/travel-map-art.js", () => ({
	browseTravelMapArt: () => Promise.resolve({ has: () => false }),
	travelMapFile:      () => Promise.resolve(null),
	resolveTravelMap:   () => Promise.resolve(null),
}));

// The chooser is swapped at the module boundary, as the sibling suite swaps the line picker.
let chooserImpl = () => Promise.resolve(null);
vi.mock("../../module/dialogs/content-picker.js", async (importOriginal) => ({
	...(await importOriginal()),
	pickContentOption: (...args) => chooserImpl(...args),
}));

const { ExpeditionDialog } = await import("../../module/dialogs/ExpeditionDialog.js");
const { CHART_GROUPS, chartPicked, chartGroupOf, chartEntryText, chartAuthoredItem } =
	await import("../../module/dialogs/expedition-data.js");
const { CHART_PLACES, CHART_PLACE_NAMES, chartHasLine, chartPlace } = await import("../../module/data/chart-places.js");
const { suggestedChartPlaces } = await import("../../module/utils/chart-place-suggest.js");
const { journeyRoute } = await import("../../module/utils/travel-route.js");
const { chartedLines } = await import("../../module/utils/chronicle-core.js");
const { travelPlace } = await import("../../module/data/travel-times.js");

const HBS = read("templates/dialogs/expedition.hbs");
const CHART = Object.create(ExpeditionDialog.prototype)._steps.findIndex(s => s.key === "chart");

let store;
let notices;

function dialog({ journey = null, chart = null, title = "" } = {}) {
	const trip = { id: "trip-1", title, createdAt: 0 };
	if (journey) trip.journey = journey;
	if (chart) trip.chart = chart;
	store.expeditionAnswers = { currentId: trip.id, list: [trip] };

	const d = Object.create(ExpeditionDialog.prototype);
	d._step  = CHART;
	d._rolls = {};
	d.render = () => {};
	return d;
}

const saved = () => store.expeditionAnswers.list[0];
const charted = () => chartPicked(saved().chart).map(e => e.key);
const keysOf = id => chartPlace(id).items.map(it => it.key);

/** The chart step as it renders. */
function render(d) {
	const hb = Handlebars.create();
	hb.registerPartial("stonetop.guide-toc", "");
	hb.registerPartial("stonetop.expedition-journey", "");
	hb.registerPartial("stonetop.expedition-load", "");
	hb.registerPartial("stonetop.section-heading", read("templates/actor/partials/section-heading.hbs"));
	hb.registerHelper("localize", s => s);
	hb.registerHelper("eq", (a, b) => a === b);
	hb.registerHelper("and", (...a) => a.slice(0, -1).every(Boolean));
	hb.registerHelper("boldMissText", s => s);
	const step = d._steps[CHART];
	return hb.compile(HBS)({ step, qa: d._qaContext(step.qa) });
}

beforeEach(() => {
	store = { expeditionAnswers: {} };
	notices = [];
	chooserImpl = () => Promise.resolve(null);
	global.game = {
		i18n: global.game.i18n,
		user: { isGM: true },
		settings: {
			settings: new Map([["stonetop-pwd.expeditionAnswers", { scope: "world" }]]),
			get: (_ns, key) => store[key],
			set: (_ns, key, value) => { store[key] = value; return Promise.resolve(value); },
		},
	};
	global.ui = { ...(global.ui ?? {}), notifications: { info: msg => notices.push(msg), warn: () => {}, error: () => {} } };
});

describe("the five lists are lines like any other", () => {
	it("names the five places Book II charts, each with its page", () => {
		expect(CHART_PLACES.map(p => [p.name, p.page])).toEqual([
			["Ferrier's Fen", 117],
			["The Frozen Wastes", 173],
			["The Labyrinth", 243],
			["The Ruined Tower", 335],
			["Tor's Fist", 481],
		]);
	});

	// A stored row names its line by key alone, so one key answering for two lines would print
	// the wrong words on a trip logged last season.
	it("keys every line uniquely, across the places and the generic twelve", () => {
		const keys = [
			...CHART_GROUPS.flatMap(g => g.items.map(it => it.key)),
			...CHART_PLACES.flatMap(p => p.items.map(it => it.key)),
		];
		expect(new Set(keys).size).toBe(keys.length);
	});

	it("resolves a place line's words and heading the way a generic one resolves", () => {
		const groups = CHART_GROUPS.map(g => g.key);
		for (const place of CHART_PLACES) {
			for (const it of place.items) {
				expect(chartAuthoredItem(it.key)).toBe(it);
				expect(groups).toContain(chartGroupOf(it.key));
				expect(chartEntryText({ key: it.key })).toBe(it.text);
			}
		}
	});

	// "fenBlight" stored under `challenges` survives a re-read: a key the file no longer knew
	// would be dropped as unprintable.
	it("keeps a stored place line through normalization", () => {
		const picked = chartPicked({ picked: [{ id: "a", key: "fenBlight", answer: "Fiadh warned them" }] });
		expect(picked).toHaveLength(1);
		expect(picked[0].group).toBe("challenges");
		expect(picked[0].answer).toBe("Fiadh warned them");
	});

	it("only ever covers a line the route can answer", () => {
		const covered = CHART_PLACES.flatMap(p => p.items).filter(it => it.covers);
		expect(covered.map(it => it.key).sort()).toEqual(["torBaseDays", "torFirstTravel", "towerDays"]);
		for (const it of covered) expect(["days", "firstTravel"]).toContain(it.covers);
		expect(chartHasLine([{ key: "towerDays" }], "days")).toBe(true);
		expect(chartHasLine([{ key: "towerLight" }], "days")).toBe(false);
	});

	// The citation pass links "Book II, p.123". A page written "(page 123)" would be a bare page,
	// which that pass leaves as text unless its line named the book first.
	it("names the book wherever a line gives a page", () => {
		for (const it of CHART_PLACES.flatMap(p => p.items)) {
			expect(it.text, it.key).not.toMatch(/\bpage\s+\d/i);
			const first = it.text.search(/\bp\.\d/);
			if (first >= 0) expect(it.text.slice(0, first), it.key).toMatch(/Book II, $/);
		}
	});
});

describe("the lists are the book's", () => {
	// The gazetteer pages the packs ship carry the same lists as prose. These are two copies of one
	// text, so a line reworded in one and not the other fails here. Compared on the words alone:
	// the page links its places and drops the book's page numbers, and this file names the pages.
	const words = html => html
		.replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, "$1")
		.replace(/<\/?(?:strong|em)>/g, "")
		.replace(/<[^>]+>/g, " ")
		.replace(/&ldquo;|&rdquo;|[“”]/g, "\"")
		.replace(/[’]/g, "'")
		.replace(/\s*\((?:Book II, |see )?p(?:age |\.)\s*\d+\)/g, "")
		.replace(/\((kleztigrs, basically), see p(?:age |\.)\s*\d+\)/, "($1)")
		.replace(/\s+/g, " ")
		.toLowerCase();

	const page = (file, heading) => {
		const doc = JSON.parse(readFileSync(`packs/src/stonetop-locations/${file}.json`, "utf8"));
		return words(doc.pages[0].system.sections.find(s => s.heading === heading).body);
	};

	// What each line reads as on the page, where this file had to join or prefix the book's words.
	const AS_PRINTED = {
		fenBendisOrPerilous: ["choose 1:", "you need to bring a pouch of bendis root (value 1 in marshedge) per day, burnt constantly", "the way will be perilous, filled with dangers"],
		towerSnows:          ["if there have been heavy snows, you must wait until the thaw, or", "you'll need snowshoes, and", "the way will still be grueling; you risk exhausting yourselves and/or your gear"],
		torFirstTravel:      ["first you must travel to the foothills or barrier pass", "from there, you must travel to the base of tor's fist"],
	};

	it.each([
		["ferriersFen",  "regions/ferriers-fen",             "Exploring the Fen"],
		["frozenWastes", "regions/the-frozen-wastes",        "Traversing the Wastes"],
		["labyrinth",    "regions/the-labyrinth",            "Navigating the Labyrinth"],
		["ruinedTower",  "settlements/the-ruined-tower",     "Getting there"],
		["torsFist",     "regions/the-whitefang-mountains",  "Tor’s Fist"],
	])("%s matches its gazetteer page", (id, file, heading) => {
		const printed = page(file, heading);
		for (const it of chartPlace(id).items) {
			const pieces = AS_PRINTED[it.key]
				?? [words(it.text).replace(/^to the (?:base|summit): /, "").trim()];
			for (const piece of pieces) expect(printed, `${it.key}: ${piece}`).toContain(piece);
		}
	});

	// Issue found 2026-12-22: the PDF import ran the fen-walker's stat block (the next column on
	// Book II p.117) into this list, and put all eight lines under "Choose 1". Only the first two
	// are the choice.
	it("keeps the fen-walker's stat block out of the Fen's list, and the choice to its two lines", () => {
		const doc = JSON.parse(readFileSync("packs/src/stonetop-locations/regions/ferriers-fen.json", "utf8"));
		const body = doc.pages[0].system.sections.find(s => s.heading === "Exploring the Fen").body;
		for (const stray of ["Alastar", "Fiadh", "Riona", "Berate outsiders", "Spot/avoid a hidden hazard"]) {
			expect(body).not.toContain(stray);
		}
		const choice = body.slice(body.indexOf("<li>Choose 1:<ul>"), body.indexOf("</ul></li>"));
		expect(choice.match(/<li>/g)).toHaveLength(3);
	});

	// The same import flattened Tor's Fist: the way to the base and the climb each own a list.
	it("nests Tor's Fist's two legs under the lines that open them", () => {
		const doc = JSON.parse(readFileSync("packs/src/stonetop-locations/regions/the-whitefang-mountains.json", "utf8"));
		const body = doc.pages[0].system.sections.find(s => s.heading === "Tor’s Fist").body;
		expect(body).toContain("travel to the base of Tor’s Fist<ul><li>It’ll take at least 5 days (from the Foothills)");
		expect(body).toContain("attempt to reach the summit<ul><li>It’ll take at least 5 days, lest you get altitude sickness");
	});
});

describe("which place a trip looks bound for", () => {
	const bound = trip => suggestedChartPlaces(trip).map(place => place.id);
	const routeTo = destination => journeyRoute({ origin: "stonetop", destination });

	it("reads a travel-table place off the route", () => {
		expect(travelPlace("the-ruined-tower")).not.toBeNull();
		expect(bound({ route: routeTo("the-ruined-tower") })).toEqual(["ruinedTower"]);
		expect(bound({ route: routeTo("tors-fist") })).toEqual(["torsFist"]);
		expect(bound({ route: routeTo("gordins-delve") })).toEqual([]);
	});

	// Leaving the Tower is not going there.
	it("does not count the place a trip sets out from", () => {
		const route = journeyRoute({ origin: "the-ruined-tower", destination: "stonetop" });
		expect(route.legs.length).toBeGreaterThan(0);
		expect(bound({ route })).toEqual([]);
	});

	it("reads the others off what the GM wrote", () => {
		expect(bound({ text: "Into Ferrier’s Fen for the orchid" })).toEqual(["ferriersFen"]);
		expect(bound({ text: "three days in the fen" })).toEqual(["ferriersFen"]);
		expect(bound({ text: "North, to the Frozen Wastes" })).toEqual(["frozenWastes"]);
		expect(bound({ text: "Through the Labyrinth to Moratia Rubra" })).toEqual(["labyrinth"]);
		expect(bound({ text: "Stonetop to Marshedge" })).toEqual([]);
	});

	// The Fen is lettered on the World's End and reached by no leg, so a way into it is drawn by
	// hand. Marshedge stands just outside the reach: a trip to town is not a trip into the Fen.
	it("reads a hand-laid mark by the Fen's lettering, and not Marshedge beside it", () => {
		const into = journeyRoute({
			origin: "stonetop", destination: null,
			custom: { tier: "worlds-end", points: [{ slug: "marshedge" }, { fx: 0.65, fy: 0.54 }] },
		});
		expect(bound({ route: into })).toEqual(["ferriersFen"]);

		const town = journeyRoute({
			origin: "stonetop", destination: null,
			custom: { tier: "worlds-end", points: [{ slug: "marshedge" }] },
		});
		expect(bound({ route: town })).toEqual([]);

		const elsewhere = journeyRoute({
			origin: "stonetop", destination: null,
			custom: { tier: "worlds-end", points: [{ fx: 0.2, fy: 0.8 }] },
		});
		expect(bound({ route: elsewhere })).toEqual([]);
	});
});

describe("adding a place's own lines", () => {
	it("offers all five, and opens on none, when nothing points at one", async () => {
		const seen = [];
		chooserImpl = opts => { seen.push(opts); return Promise.resolve(null); };
		await dialog()._addChartPlace();

		expect(seen).toHaveLength(1);
		expect(seen[0].title).toBe("Add a place's own lines");
		// The button names what it commits.
		expect(seen[0].buttonLabel).toBe("Add its lines");
		expect(seen[0].options.map(o => o.id)).toEqual(CHART_PLACES.map(p => p.id));
		expect(seen[0].options[0].hint).toBe("7 lines, Book II, p.117");
		expect(saved().chart).toBeUndefined();
	});

	it("opens on the place the trip looks bound for, under a heading of its own", async () => {
		const seen = [];
		chooserImpl = opts => { seen.push(opts); return Promise.resolve(null); };
		await dialog({ title: "Into the Fen" })._addChartPlace();

		expect(seen[0].options[0]).toEqual({ heading: "This trip" });
		expect(seen[0].options[1].id).toBe("ferriersFen");
		expect(seen[0].options[2]).toEqual({ heading: "Elsewhere" });
		expect(seen[0].options.filter(o => o.id).map(o => o.id).sort()).toEqual(CHART_PLACES.map(p => p.id).sort());
	});

	it("puts the whole list on the trip, each line under its own heading", async () => {
		chooserImpl = () => Promise.resolve("ferriersFen");
		const d = dialog();
		await d._addChartPlace();

		expect(charted()).toEqual(keysOf("ferriersFen"));
		const picked = chartPicked(saved().chart);
		expect(picked.filter(e => e.group === "requirements").map(e => e.key)).toEqual(["fenBendisOrPerilous", "fenGuide"]);
		expect(picked.filter(e => e.group === "challenges")).toHaveLength(5);
		expect(new Set(picked.map(e => e.id)).size).toBe(picked.length);
	});

	it("adds only what is missing the second time, and says so when nothing is", async () => {
		chooserImpl = () => Promise.resolve("labyrinth");
		const d = dialog({ chart: { picked: [{ id: "a", group: "challenges", key: "labyrinthLost", answer: "they have no map" }] } });
		await d._addChartPlace();
		expect(charted().sort()).toEqual(keysOf("labyrinth").sort());
		expect(chartPicked(saved().chart).find(e => e.key === "labyrinthLost").answer).toBe("they have no map");

		// Now that every line of it is on the list, the Labyrinth is no longer offered.
		const seen = [];
		chooserImpl = opts => { seen.push(opts); return Promise.resolve(null); };
		await d._addChartPlace();
		expect(seen[0].options.map(o => o.id)).not.toContain("labyrinth");
	});

	it("says so, and opens nothing, once all five are on the list", async () => {
		const all = CHART_PLACES.flatMap(p => p.items).map((it, i) => ({ id: `r${i}`, group: it.group, key: it.key, answer: "" }));
		chooserImpl = () => { throw new Error("the chooser should not open"); };
		await dialog({ chart: { picked: all } })._addChartPlace();
		expect(notices).toHaveLength(1);
	});

	it("prints its lines on Running the journey and in the Chronicle, with what was said", async () => {
		chooserImpl = () => Promise.resolve("ferriersFen");
		const d = dialog();
		await d._addChartPlace();
		const blight = chartPicked(saved().chart).find(e => e.key === "fenBlight");
		await d._saveChartAnswer(blight.id, "Fiadh showed them his hands");

		const lines = chartedLines(saved().chart).flatMap(g => g.entries);
		const line = lines.find(l => l.id === blight.id);
		expect(line.line).toBe("You risk contracting fen blight (Book II, p.123)");
		expect(line.said).toBe("Fiadh showed them his hands");
	});
});

describe("one requirement, said once", () => {
	// The route to the Tower puts "It'll take at least ___ days" on the list by itself. The Tower's
	// own "at least a day each way" is that requirement, so its list goes on without it.
	it("leaves out the Tower's days when the route already charted them", async () => {
		const d = dialog();
		await d._setJourneyPlace("destination", "the-ruined-tower");
		expect(charted()).toContain("days");

		chooserImpl = () => Promise.resolve("ruinedTower");
		await d._addChartPlace();
		expect(charted()).not.toContain("towerDays");
		expect(charted()).toEqual(expect.arrayContaining(["days", "towerLight", "towerSnows", "towerNosgalau"]));
	});

	// And the other way round: the place's lines first, then the route.
	it("does not add the route's days over the Tower's own", async () => {
		chooserImpl = () => Promise.resolve("ruinedTower");
		const d = dialog();
		await d._addChartPlace();
		expect(charted()).toContain("towerDays");

		await d._setJourneyPlace("destination", "the-ruined-tower");
		expect(charted()).not.toContain("days");
	});

	// The route's row stands in for the place's. Taken off with the route, it left Tor's Fist on the
	// trip with no days to reach it.
	it("puts the place's own line on when a change of route takes the route's row off", async () => {
		const d = dialog();
		await d._setJourneyPlace("destination", "tors-fist");
		chooserImpl = () => Promise.resolve("torsFist");
		await d._addChartPlace();
		await d._setJourneyPlace("destination", "");
		expect(charted().sort()).toEqual(keysOf("torsFist").sort());
		// And the route plotted again adds nothing over them.
		await d._setJourneyPlace("destination", "tors-fist");
		expect(charted().sort()).toEqual(keysOf("torsFist").sort());
	});

	it("puts back no line the GM took off, nor one of a place they took off whole", async () => {
		const setUp = async () => {
			const d = dialog();
			await d._setJourneyPlace("destination", "the-ruined-tower");
			chooserImpl = () => Promise.resolve("ruinedTower");
			await d._addChartPlace();
			return d;
		};
		const remove = (d, keep) => d._mutateChart(list => list.filter(keep));
		const daysGone = await setUp();
		await remove(daysGone, e => e.key !== "days");
		await daysGone._setJourneyPlace("destination", "");
		expect(charted()).not.toContain("towerDays");

		const placeGone = await setUp();
		await remove(placeGone, e => e.key === "days");
		await placeGone._setJourneyPlace("destination", "");
		expect(charted()).toEqual([]);
	});

	// Each place's days cover the route's row, and each was taken for the other's: a trip to both lost
	// the second one's travel time and supplies, and the step called that place done.
	it.each([["ruinedTower", "torsFist"], ["torsFist", "ruinedTower"]])("carries both places' days on a trip to %s and %s", async (first, second) => {
		const d = dialog();
		for (const id of [first, second]) {
			chooserImpl = () => Promise.resolve(id);
			await d._addChartPlace();
		}
		expect(charted().sort()).toEqual([...keysOf(first), ...keysOf(second)].sort());
	});

	it("does the same for Tor's Fist's first stop and its days", async () => {
		const d = dialog();
		await d._setJourneyPlace("destination", "tors-fist");
		expect(charted().sort()).toEqual(["days", "firstTravel"]);

		chooserImpl = () => Promise.resolve("torsFist");
		await d._addChartPlace();
		expect(charted()).not.toContain("torFirstTravel");
		expect(charted()).not.toContain("torBaseDays");
		// The climb's five days are a different stretch, which the route does not price.
		expect(charted()).toContain("torSummitDays");
	});
});

describe("what the step says about them", () => {
	it("names every charted place, and no other, where it lists them", () => {
		expect(CHART_PLACE_NAMES.split(/, | and /)).toEqual(CHART_PLACES.map(place => place.name.replace(/^The /, "the ")));
	});

	it("offers the control on Chart a Course, as a third group over the two headings", () => {
		const html = render(dialog());
		expect(html).toContain("Charted in Book II");
		expect(html).toContain("stonetop-gm-wonder-add-btn stonetop-exp-chart-place");
		expect(html.indexOf("stonetop-exp-chart-place")).toBeLessThan(html.indexOf('data-chart-group="requirements"'));
		// No place named: nothing points at one.
		expect(html).not.toContain("This trip looks bound for");
	});

	it("names the place a trip looks bound for, with its page", () => {
		const html = render(dialog({ title: "Into the Fen" }));
		expect(html).toContain("This trip looks bound for <strong>Ferrier&#x27;s Fen</strong> (Book II, p.117)");
	});

	it("joins two places with a word, not a comma", () => {
		const html = render(dialog({ title: "The Fen, then the Labyrinth" }));
		expect(html).toContain("</strong> (Book II, p.117) and <strong>The Labyrinth</strong> (Book II, p.243)");
	});

	// A suggestion that outlived its use would nag on every visit to the step.
	it("stops naming a place once its lines are on the list", async () => {
		chooserImpl = () => Promise.resolve("ferriersFen");
		const d = dialog({ title: "Into the Fen" });
		await d._addChartPlace();
		expect(render(d)).not.toContain("This trip looks bound for");
	});

	it("draws a place's line as any charted row, with its own answer box", async () => {
		chooserImpl = () => Promise.resolve("ferriersFen");
		const d = dialog();
		await d._addChartPlace();
		const html = render(d);
		expect(html).toContain("Choose 1: you need to bring a pouch of bendis root");
		expect(html.match(/data-chart-id=/g)).toHaveLength(7);
	});
});
