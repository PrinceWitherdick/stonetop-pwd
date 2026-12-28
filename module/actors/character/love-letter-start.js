// A new love letter started from one that exists: the book's own examples (data/love-letter-examples.js)
// or a letter the GM has already written, to anyone. The Write a Love Letter window copies the one
// picked into its fields, to be changed there (dialogs/LoveLetterDialog.js#_startFromExisting). What
// it takes is a COPY: the letter copied is never written to, and who the new one is for stays as the
// window has it.
//
// The send window's "Start from an existing move" is the same idea for a move
// (sent-moves/sent-move-rules.js#startingMoveChoices).

import { BOOK_LOVE_LETTERS } from "../../data/love-letter-examples.js";
import { buildLoveLetterData, isLoveLetter, LOVE_LETTER_ROLL_TYPES } from "./love-letters.js";
import { normalizeRollType, rollTypeLabel } from "../../utils/roll-types.js";
import { campaignActors } from "../../tutorial/practice.js";
import { format, localize } from "../../utils/i18n.js";

const KEY = "stonetop.character.moves.loveLetter.startFrom";

/**
 * What a new letter takes from an existing one: its title and the fields the window writes
 * (love-letters.js#buildLoveLetterData). Not whether it was sent, answered or a draft, and not who
 * it was for.
 */
export function startingLetterSeed(source) {
	const sys = source?.system ?? {};
	const rollType = normalizeRollType(sys.rollType);
	return {
		name: String(source?.name ?? "").trim(),
		system: {
			description: String(sys.description ?? ""),
			rollType: LOVE_LETTER_ROLL_TYPES.includes(rollType) ? rollType : "",
			moveResults: sys.moveResults ? structuredClone(sys.moveResults) : null,
			pickOptions: Array.isArray(sys.pickOptions) ? sys.pickOptions.filter(Boolean).map(String) : [],
			noXpOnMiss: !!sys.noXpOnMiss,
			signed: String(sys.signed ?? ""),
		},
	};
}

/**
 * How a letter resolves, for its row: read aloud, a roll with a list to pick from, or a roll with
 * words per result. The roll is spelled as a letter spells it and the move chooser's rows do
 * ("+INT"), not as the reader's window does ("+Intelligence"). The icons are one width (`fa-fw`):
 * the dice are wider than the other two, and the titles beside them would start at two places down
 * the list.
 */
function letterShape(system) {
	if (!system.rollType) return { icon: "fa-feather-pointed fa-fw", how: localize(`${KEY}.shapeRead`) };
	const roll = rollTypeLabel(system.rollType);
	if (system.pickOptions.length) return { icon: "fa-list-check fa-fw", how: format(`${KEY}.shapeList`, { roll }) };
	const worded = ["success", "partial", "failure"].some(tier => system.moveResults?.[tier]?.value);
	return { icon: "fa-dice fa-fw", how: format(`${KEY}.${worded ? "shapeProse" : "shapeRoll"}`, { roll }) };
}

/** Every letter written in the campaign, drafts and answered ones too, the last touched first. */
export function writtenLoveLetters(actors = campaignActors("character")) {
	const rows = [];
	for (const actor of actors ?? []) {
		if (actor?.type !== "character") continue;
		for (const item of actor.items ?? []) {
			if (isLoveLetter(item)) rows.push({ actor, item });
		}
	}
	const when = row => Number(row.item?._stats?.modifiedTime ?? row.item?._stats?.createdTime) || 0;
	return rows.sort((a, b) => when(b) - when(a));
}

/**
 * The chooser's rows (dialogs/content-picker.js#pickContentOption) and the seed behind each row's id:
 * the book's examples, then the GM's own letters. A group with nothing in it is left out.
 *
 * @param {object} [o]
 * @param {object[]} [o.examples]  the book's, as data/love-letter-examples.js holds them
 * @param {{actor: object, item: object}[]} [o.written]  the GM's own (writtenLoveLetters)
 * @returns {{ options: object[], sources: Map<string, object> }}
 */
export function startingLetterChoices({ examples = BOOK_LOVE_LETTERS, written = [] } = {}) {
	const options = [];
	const sources = new Map();
	const group = (heading, rows) => {
		if (!rows.length) return;
		options.push({ heading });
		for (const { id, seed, hint } of rows) {
			const { icon, how } = letterShape(seed.system);
			sources.set(id, seed);
			options.push({ id, label: seed.name, icon, hint: format(`${KEY}.${hint.key}`, { ...hint.data, how }) });
		}
	};
	group(localize(`${KEY}.groupBook`), examples.map(example => ({
		id: `book:${example.id}`,
		seed: startingLetterSeed(buildLoveLetterData(example)),
		hint: { key: "hintBook", data: { name: example.to, page: example.page } },
	})));
	group(localize(`${KEY}.groupWritten`), written.map(({ actor, item }) => ({
		id: `letter:${actor.id}:${item.id}`,
		seed: startingLetterSeed(item),
		hint: { key: "hint", data: { name: actor.name } },
	})));
	return { options, sources };
}

/**
 * Ask which letter a new one starts from. Resolves to its seed (`startingLetterSeed`), or null when
 * the chooser was closed.
 */
export async function pickStartingLetter() {
	const { pickContentOption } = await import("../../dialogs/content-picker.js");
	const { options, sources } = startingLetterChoices({ written: writtenLoveLetters() });
	const id = await pickContentOption({
		title: localize(`${KEY}.title`),
		options,
		buttonLabel: localize(`${KEY}.choose`),
	});
	return (id && sources.get(id)) || null;
}
