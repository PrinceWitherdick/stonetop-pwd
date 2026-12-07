// WHEN A LOVE LETTER WAS ANSWERED, IN THE CAMPAIGN'S OWN CALENDAR: "Autumn, Year 1249", the way the
// timeline and the Seasons Change journal name a season (periodLabel), never the real-world date.
//
// A letter's outcome keeps only the wall-clock moment it was answered (`outcome.at`). Rather than
// stamp a season onto it as well, it is looked up against the steading's season log, which records
// when each season BEGAN in real time (timeline/timeline-seasons.js says why that log exists). That
// way a letter answered before this was written is dated too, and the date follows the clock if the
// GM corrects it.
import { readSeasonLog, seasonForTimestamp } from "../../timeline/timeline-seasons.js";
import { currentSeasonView, periodLabel, readCurrentSeason, readCurrentYear } from "../../seasons/current-season.js";
import { getStonetopSteadingActor } from "../../utils/world.js";

/**
 * A function from a letter's `outcome.at` to its in-game date, or "" for none. Built once per draw,
 * so the steading's log is read once however many letters are dated.
 *
 * - With no steading there is no campaign clock, so nothing is dated.
 * - A world that has never stamped a season at all has one season, the one it opened in, which is
 *   what the steading's header already names (currentSeasonView's fallback); every letter is in it.
 *   A stamp WITHOUT a log is not that world: the stamp predates the log, so its seasons may have
 *   turned before the log began, and a letter under the stamp's season would be an invented date.
 * - A letter answered before the log's first season has no season anyone recorded, and is left
 *   undated rather than filed under the first one (as the timeline leaves such a moment "Before the
 *   record").
 *
 * @param {Actor|null} [steading]  the steading; found in the world by default.
 * @returns {(at: number) => string}
 */
export function loveLetterDater(steading = getStonetopSteadingActor()) {
	if (!steading) return () => "";
	const log = readSeasonLog(steading);
	const stamp = readCurrentSeason(steading);
	const opening = log.length || stamp ? null : currentSeasonView(null, readCurrentYear(steading));
	return (at) => {
		const moment = Number(at);
		if (!Number.isFinite(moment) || moment <= 0) return "";
		const when = seasonForTimestamp(log, moment) ?? opening;
		return when ? periodLabel({ season: when.season, year: when.year }) : "";
	};
}
