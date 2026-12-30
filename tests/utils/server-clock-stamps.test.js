import { describe, it, expect, afterEach, vi } from "vitest";
import fs from "node:fs";
import { seasonLogUpdate, SEASON_LOG_KEY } from "../../module/timeline/timeline-seasons.js";
import {
	LOVE_LETTER_SENT_FLAG, createLoveLetter, sendLoveLetter, setLoveLetterResolved,
} from "../../module/actors/character/love-letters.js";
import { loveLetterOutcomeFromCard } from "../../module/actors/character/love-letter-outcome.js";
import { STONETOP_SCOPE } from "../../module/actors/character/StonetopFlags.js";
import { fakeServerClock } from "../fakes/server-clock.js";
import { readRepo, repoPath, stripComments } from "../fakes/css.js";

// STAMPS ONE MACHINE WRITES AND ANOTHER COMPARES go on the server's clock (foundry-compat.js#serverNow), never
// the writer's own `Date.now()`: two machines' clocks can sit minutes apart. Each case below is a stamp read
// against another machine's, or against a chat card's `timestamp`, which foundry-compat.js#stampCardTime dates on the server's clock:
//   - a season's start, against ledger rows and love-letter answers (which season they fall in);
//   - a love letter's sending, against the chat cards answering it (love-letter-outcome.js#backfill);
//   - a follower's cost paid, against the last End of Session, which a GM's machine stamps;
//   - End of Session's award, against a second GM's "paid N minutes ago";
//   - a Struggle as One ask, sorted against other players' asks;
//   - a timeline entry's createdAt, which breaks ties between entries written on different machines.
// Each clock here runs three hours behind the server's, so a stamp from this machine's own clock is caught.

const AHEAD = 3 * 3_600_000;
let clock;
afterEach(async () => { await clock?.restore(); clock = null; });

describe("stamps compared across machines are on the server's clock", () => {
	it("dates a season's start", async () => {
		clock = await fakeServerClock({ ahead: AHEAD });
		const steading = { getFlag: () => [] };
		const update = seasonLogUpdate(steading, { season: "spring", year: 1 });
		expect(update[SEASON_LOG_KEY][0].at).toBe(clock.server);
	});

	it("dates a love letter's sending, its resend and a draft sent", async () => {
		clock = await fakeServerClock({ ahead: AHEAD });
		const actor = { createEmbeddedDocuments: vi.fn(async (type, [data]) => [data]) };
		const created = await createLoveLetter(actor, { name: "A letter", text: "Dear Pim" });
		expect(created.flags[STONETOP_SCOPE][LOVE_LETTER_SENT_FLAG]).toBe(clock.server);

		const SENT = `flags.${STONETOP_SCOPE}.${LOVE_LETTER_SENT_FLAG}`;
		const item = { update: vi.fn(async () => {}) };
		clock.advance(60_000);
		await setLoveLetterResolved(item, false);
		expect(item.update.mock.calls[0][0][SENT]).toBe(clock.server);
		clock.advance(60_000);
		await sendLoveLetter(item);
		expect(item.update.mock.calls[1][0][SENT]).toBe(clock.server);
	});

	it("dates a letter's answer with no card to read it from", async () => {
		clock = await fakeServerClock({ ahead: AHEAD });
		expect(loveLetterOutcomeFromCard({}, null).at).toBe(clock.server);
		expect(loveLetterOutcomeFromCard({}, { id: "m1", timestamp: 1234 }).at).toBe(1234);
	});
});

// EVERY OTHER STAMP: by source, across the whole of module/. A stored stamp another machine may read is
// serverNow(); `Date.now()` stays only where the time never leaves this machine, and each such file is
// listed below with why. A new `Date.now()` anywhere else fails here, so a stamp is on the server's clock
// by default rather than because someone thought of it.
const LOCAL_CLOCK_ALLOWED = {
	// serverNow itself, and the clock samples that teach it the server's.
	"module/utils/foundry-compat.js":                 "serverNow and syncServerClock",
	// Ids only: a fallback when core's randomID is absent, or a unique part of an id.
	"module/actors/character/impetuous-youth.js":     "id fallback",
	"module/actors/character/post-death-moves.js":    "id fallback",
	"module/actors/steading/steading-asset-relay.js": "id fallback",
	"module/actors/steading/steading-plans.js":       "id fallback",
	"module/books/book-bookmarks.js":                 "id fallback",
	"module/utils/detached-window.js":                "a popped-out window's name, when core has no randomID",
	"module/utils/ledger-core.js":                    "id fallback",
	"module/fight/hero-moves.js":                     "orderFocusFire's `now` only makes an id unique",
	// How long a pen has been moving, and how long an editor has waited to shut: never stored or sent.
	"module/utils/writing.js":                        "the autosave timers",
	// Cache-busters: a query string or a file name that only has to differ from the last one.
	"module/migration/flip.js":                       "cache-buster on world.json",
	"module/playbooks/PlaybookBuilderDialog.js":      "fresh emblem file name",
	"module/utils/portrait-token-frame.js":           "cache-buster on a portrait",
	"module/utils/portrait-tokenizer.js":             "fresh token file name",
	// Timing on this machine alone: throttles, timeouts, animation, undo history, open windows.
	"module/actors/character/level-up-claim.js":      "the GM's in-memory claims, aged on the GM's own clock",
	"module/hooks/ExpeditionRouteOverlay.js":         "animation clock fallback",
	"module/relmap/relmap-history.js":                "this window's undo history",
	"module/scene/scene-view.js":                     "which of this client's own saved Scene views is newest",
	"module/utils/drag-scroll.js":                    "animation clock fallback",
	"module/utils/open-or-focus.js":                  "this client's open windows",
	"module/utils/owner-ask.js":                       "this client's wait for an answer, and an id fallback",
	"module/utils/paint-yield.js":                    "frame-budget clock fallback",
	"module/utils/relmap-person-bar.js":              "typing preview throttle",
	"module/utils/stonetop-dialog.js":                "render throttle",
	"module/utils/zoom-pan-surface.js":               "animation clock fallback",
};

describe("stamps by their source, across module/", () => {
	const files = ["stonetop.js", ...fs.readdirSync(repoPath("module"), { recursive: true })
		.filter(rel => rel.endsWith(".js")).map(rel => `module/${rel.replaceAll("\\", "/")}`)];
	const code = new Map(files.map(rel => [rel, stripComments(readRepo(rel))]));

	it("reads this machine's clock only where the time never leaves it", () => {
		const local = files.filter(rel => code.get(rel).includes("Date.now()"));
		expect(local.filter(rel => !(rel in LOCAL_CLOCK_ALLOWED))).toEqual([]);
		// An entry whose file no longer reads the clock is stale, and would let a stamp back in unseen.
		expect(Object.keys(LOCAL_CLOCK_ALLOWED).filter(rel => !local.includes(rel))).toEqual([]);
	});

	// The root of the bug: core's `game.time.serverTime` is the world's uptime, not a date (foundry-compat.js#serverNow).
	it("never reads core's serverTime", () => {
		expect(files.filter(rel => code.get(rel).includes("serverTime"))).toEqual([]);
	});
});
