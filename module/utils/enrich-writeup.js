import { enrichHTML } from "./foundry-compat.js";

// A linked write-up's HTML, by its source text, for the session. Core fetches the entries such text links
// to whenever it has dropped them (five minutes unused), and a character sheet's first paint would wait on
// that for prose that is folded shut.
const drawn = new Map();

/** Text whose only markup for core is links into compendiums. A world link or a roll can change between draws. */
const isFixed = text => text.includes("@UUID[Compendium.") && !/\[\[|@(?!UUID\[Compendium\.)\w+\[/.test(text);

/**
 * A gear row's write-up, enriched. What has a broken link in it is not kept, so it mends on the next draw
 * once the entry is there.
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function enrichWriteup(text) {
	if (!isFixed(text)) return enrichHTML(text);
	if (drawn.has(text)) return drawn.get(text);
	const html = await enrichHTML(text);
	if (!/class="[^"]*\bbroken\b/.test(html)) drawn.set(text, html);
	return html;
}
