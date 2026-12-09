// Words the steading playbook prints that the steading sheet has no field for, as the printed pages
// set them (module/print/steading-pages.js). Transcribed from "Playbook - Steading" (spreads),
// pages 2, 5 and 6. The NPC traits and the NAMES lists are module/data/steading-members.js's, shared
// with the sheet and the Add Steading Member dialog.

import { LYGOS_NAMES, MARSHEDGE_NAMES, STEPLANDS_NAMES, STONETOP_NAMES } from "./steading-members.js";

/** The Content column's rules for play (page 2), as HTML. */
export const CONTENT_RULES = [
	"<p>Keep this in sync with the GM playbook. Review it at the start of each session.</p>",
	"<p>When <strong><em>anyone calls \"time out,\"</em></strong> play stops. Step out of character, check in with each other, maybe take a break. Discuss what's wrong, player-to-player.</p>",
	"<p>If <strong><em>content was included that shouldn't have been</em></strong>, acknowledge the mistake, fix the fiction, and move on.</p>",
	"<p>If <strong><em>someone realizes they need content to be excluded, veiled, or handled in a particular way</em></strong>, then update the lists. Clarify specifics, now or later, but don't ask reasons. Fix the fiction. Check in with the player(s). When everyone is ready, move on.</p>",
];

/** The three lists the Content column keeps, in the playbook's words, in the sheet's order. */
export const CONTENT_LISTS = [
	{ label: "Excluded content", note: "(Not part of the game, on-camera or off)" },
	{ label: "Veiled content", note: "(Part of the fiction, but only off-camera)" },
	{ label: "Special handling", note: "" },
];

/** The occupations the Residents table prints before anyone is written in (page 5). */
export const RESIDENT_OCCUPATIONS = ["publican", "smith", "tanner", "potter", "midwife"];

/** NAMES beside the Residents table (page 5): the book's Stonetop list, shared with the Add Steading Member dialog. */
export const RESIDENT_NAMES = STONETOP_NAMES;

/** The Notable neighbors page's places (page 6), each with its NAMES, or the words the book prints in their place. */
export const NEIGHBOR_REGIONS = [
	{ name: "Marshedge", names: MARSHEDGE_NAMES },
	{ name: "Gordin's Delve", namesNote: "Choose from other lists; everyone comes to Gordin's Delve from somewhere else." },
	{ name: "The Steplands", aside: "(Hillfolk)", names: STEPLANDS_NAMES },
	{ name: "Lygos", aside: "(and other points south)", names: LYGOS_NAMES },
	{ name: "Other places", aside: "(Barrier Pass, the Manmarch, etc.)" },
];
