// Every word on the four bars that float over a board: the line's, the group's, the person's and
// Arrange's.
//
// THE BARS CARRY NO I18N OF THEIR OWN (utils/relmap-board-bar.js), so every word they show arrives on
// the markup a render lays down, and these are those words. Written once because two views lay the
// bars down: the map's window (its `getData`), and a Scene showing the board (scene/scene-bars.js),
// which renders the same template for its bars alone. One list, so a word added for one is never a
// hole in the other.

import { format, localize } from "../utils/i18n.js";
import { TIE_DIR_ICONS } from "../utils/relmap-tie-bar.js";
import { RELMAP_CAPTION_PX } from "../utils/relmap-geometry.js";
import {
	RELMAP_CHIP_ICONS, RELMAP_CHIP_NAME_MAX, RELMAP_DASHES, RELMAP_DIRS, RELMAP_GROUP_DASHES, RELMAP_GROUP_SHAPES,
	RELMAP_INKS, RELMAP_LABEL_MAX, RELMAP_SIDES, RELMAP_SUBTITLE_LINES, RELMAP_SUBTITLE_MAX, RELMAP_SIZES,
	RELMAP_SIZE_MAX, RELMAP_SIZE_MIN,
} from "./relmap-store.js";
import { RELMAP_INK_ACROSS, RELMAP_INK_PRESETS } from "./relmap-ink.js";
import { RELMAP_PULL_BASE, RELMAP_PULL_MAX, RELMAP_PULL_MIN, getPull } from "./relmap-forces.js";
import { mayBrowseFiles } from "../utils/reader-asks.js";

/**
 * One stepped dial written after a press: the weights' and Arrange's Pull. `sel` picks the dial's
 * three buttons, told apart by `data-relmap-step` (-1, 0 the readout, 1).
 *
 * AT THE BASE THERE IS NOWHERE TO GO BACK TO, so the readout stops being a button and goes on being a
 * readout. `aria-disabled` and not `disabled`: a screen reader moving through this corner should still
 * meet the number, and a disabled button is skipped by some of them entirely.
 *
 * THE TWO ARROWS GO DEAD AT THE ENDS rather than pressing to no effect. The dial's reader holds the
 * value inside the bounds whatever arrives, so this only tells the reader what that gate is about to do.
 */
export function paintDial(root, sel, { pct, min, max, base, now }) {
	const button = step => root.querySelector(`${sel}[data-relmap-step="${step}"]`);
	const readout = button("0");
	if (readout) {
		readout.textContent = `${pct}%`;
		readout.setAttribute("aria-disabled", String(pct === base));
		readout.setAttribute("aria-label", now);
	}
	const down = button("-1");
	if (down) down.disabled = pct <= min;
	const up = button("1");
	if (up) up.disabled = pct >= max;
}

/**
 * Arrange's Pull dial at one setting: the number, which ends it is at, and its buttons' words.
 *
 * @param {number} [pull]  the dial, as a percentage (`getPull`).
 */
export function pullDial(pull = getPull()) {
	return {
		pct: pull,
		atMin: pull <= RELMAP_PULL_MIN,
		atMax: pull >= RELMAP_PULL_MAX,
		atBase: pull === RELMAP_PULL_BASE,
		down: localize("stonetop.relmap.forces.pullDown"),
		up: localize("stonetop.relmap.forces.pullUp"),
		now: format("stonetop.relmap.forces.pullNow", { pct: pull }),
		reset: localize("stonetop.relmap.forces.pullReset"),
	};
}

/** Arrange's Pull dial written onto its bar after a press, at `pull`. */
export function paintPull(bar, pull = getPull()) {
	paintDial(bar, "[data-relmap-action='pull']", {
		pct: pull, min: RELMAP_PULL_MIN, max: RELMAP_PULL_MAX, base: RELMAP_PULL_BASE,
		now: format("stonetop.relmap.forces.pullNow", { pct: pull }),
	});
}

/**
 * The bars' words, keyed as the template reads them.
 *
 * The palette's swatches show each colour as it is: a colour nobody named is deepened when it is
 * CHOSEN (relmap-ink.js `deepenInk`), not when it is drawn, so there is no second tone to show.
 *
 * @param {object} [opts]
 * @param {number} [opts.pull]  Arrange's Pull dial (`getPull`).
 */
export function barWords({ pull = getPull() } = {}) {
	return {
		forceBar: {
			label: localize("stonetop.relmap.forces.bar"),
			pullName: localize("stonetop.relmap.forces.pull"),
			pullHint: localize("stonetop.relmap.forces.pullHint"),
			...pullDial(pull),
			keep: localize("stonetop.relmap.forces.keep"),
			keepHint: localize("stonetop.relmap.forces.keepHint"),
			back: localize("stonetop.relmap.forces.back"),
			backHint: localize("stonetop.relmap.forces.backHint"),
		},
		groupBar: {
			label: localize("stonetop.relmap.groups.bar"),
			name: localize("stonetop.relmap.groups.name"),
			placeholder: localize("stonetop.relmap.groups.placeholder"),
			ink: localize("stonetop.relmap.groups.ink"),
			shape: localize("stonetop.relmap.groups.shape"),
			shapes: RELMAP_GROUP_SHAPES.map(key => ({
				key,
				name: localize(`stonetop.relmap.groups.shapes.${key}`),
				icon: key === "oval" ? "far fa-circle" : "far fa-square",
			})),
			// The stroke, in the line bar's own words and drawn with its own sample: one stroke
			// is one name wherever it is chosen.
			dash: localize("stonetop.relmap.groups.dash"),
			dashes: RELMAP_GROUP_DASHES.map(key => ({ key, name: localize(`stonetop.relmap.dashes.${key}`) })),
			add: localize("stonetop.relmap.groups.addSelected"),
			take: localize("stonetop.relmap.groups.takeSelected"),
			drop: localize("stonetop.relmap.groups.drop"),
		},
		// THE LABEL UNDER A PERSON'S NAME, and the one field its bar holds. One name for both: the
		// bar holds nothing but that field, so the group and the field answer to the same words.
		personBar: {
			label: localize("stonetop.relmap.subtitle.field"),
			placeholder: localize("stonetop.relmap.subtitle.placeholder"),
			maxLength: RELMAP_SUBTITLE_MAX,
			lines: RELMAP_SUBTITLE_LINES,
			hint: format("stonetop.relmap.subtitle.hint", { max: RELMAP_SUBTITLE_LINES }),
			// WHERE THE NAME, LABEL AND CHIPS GO, one radio per side, and whether the label is italic.
			// Nothing on this part of the bar is written until Save.
			where: localize("stonetop.relmap.subtitle.where"),
			// Above first, as the reader asked, then below, left and right. The store's list is not reordered.
			sides: ["above", "below", "left", "right"].filter(key => RELMAP_SIDES.includes(key))
				.map(key => ({ key, name: localize(`stonetop.relmap.subtitle.side.${key}`) })),
			italic: localize("stonetop.relmap.subtitle.italic"),
			save: localize("stonetop.relmap.subtitle.save"),
			close: localize("stonetop.relmap.subtitle.close"),
			// THE CHIPS' WORDS. `edit` and `off` are PATTERNS with `{chip}` left in: the bar fills in
			// which chip, and carries no i18n of its own.
			chips: {
				add: localize("stonetop.relmap.chips.add"),
				newChip: localize("stonetop.relmap.chips.newChip"),
				menuHeading: localize("stonetop.relmap.chips.menuHeading"),
				edit: localize("stonetop.relmap.chips.edit"),
				off: localize("stonetop.relmap.chips.off"),
				name: localize("stonetop.relmap.chips.name"),
				namePlaceholder: localize("stonetop.relmap.chips.namePlaceholder"),
				nameMax: RELMAP_CHIP_NAME_MAX,
				colour: localize("stonetop.relmap.chips.colour"),
				colourOwn: localize("stonetop.relmap.chips.colourOwn"),
				icon: localize("stonetop.relmap.chips.icon"),
				preview: localize("stonetop.relmap.chips.preview"),
				save: localize("stonetop.relmap.chips.save"),
				cancel: localize("stonetop.relmap.chips.cancel"),
				delete: localize("stonetop.relmap.chips.delete"),
				// "No icon" leads the grid; its key is the empty icon a chip stores.
				icons: [
					{ key: "", glyph: "fa-ban", name: localize("stonetop.relmap.chips.noIcon") },
					...RELMAP_CHIP_ICONS.map(key => ({ key, glyph: key, name: localize(`stonetop.relmap.chips.icons.${key}`) })),
				],
				// AN ICON OF THE TABLE'S OWN, as a path. Core's file browser shows nothing to somebody who
				// may not browse files (a plain Player, by default), so they get the box without the button
				// (hidden, not left out: the bar asks again each time the form opens).
				// ⚠ NO `maxlength` ON THE BOX: it would cut a long address pasted in without a word, and
				// the half left over could still look like a path. The bar says one is too long instead.
				image: localize("stonetop.relmap.chips.image"),
				imagePlaceholder: localize("stonetop.relmap.chips.imagePlaceholder"),
				browse: localize("stonetop.relmap.chips.browse"),
				canBrowse: mayBrowseFiles(),
			},
		},
		// ⚠ THE TIE BAR'S SHELL, AND ONLY ITS SHELL. Everything about it that depends on WHICH
		// line is open -- which colour the chooser shows, what the two arrow buttons are called, which
		// way they point -- is written by `RelmapTieBar` when it opens, because a render knows
		// nothing about a line the reader has not clicked yet. What is settled here is the part
		// that never changes: the eight colours to choose between, the two kinds of stroke, and the
		// field.
		maxLength: RELMAP_LABEL_MAX,
		labelField: localize("stonetop.relmap.labelField"),
		// The writing box's prompt. It stays while the box is focused (the stylesheet says why),
		// because it is what tells a reader that clicking a line lets them write on it.
		labelHint: localize("stonetop.relmap.labelHint"),
		inkLabel: localize("stonetop.relmap.inkField"),
		dirLabel: localize("stonetop.relmap.dirField"),
		dashLabel: localize("stonetop.relmap.dashField"),
		inks: RELMAP_INKS.map(key => ({ key, name: localize(`stonetop.relmap.inks.${key}`) })),
		// The word the bar puts beside its disc, and its spoken name. A PATTERN and not a
		// finished phrase: which colour it names changes with every line the reader clicks, and
		// `RelmapTieBar` has no i18n in it to build one with -- see `_said` there.
		inkNamed: localize("stonetop.relmap.inkNamed"),
		// THE REST OF THE WHEEL, under the eight: forty colours nobody named, each stored and
		// drawn as exactly what a hex typed into the picker is. See `RELMAP_INK_PRESETS`, which
		// says why they are frozen hexes and what a preset costs against one of the eight.
		//
		// ⚠ NAMED HERE AND NOWHERE ELSE. `RelmapTieBar` has no i18n in it, so a swatch's name has
		// to arrive on the swatch -- and these need one more than anything else in this window
		// does, because the words came off the discs when this became a grid, and a tooltip
		// reading "#0c6d78" is not a name to anybody choosing by reading.
		inkPresets: RELMAP_INK_PRESETS.map(({ key, hex }) => ({
			hex, name: localize(`stonetop.relmap.inkPresets.${key}`),
		})),
		// How wide the palette is laid out, which is the ARROW KEYS as much as the stylesheet:
		// Up and Down step by a row, and this is what a row is. See `RELMAP_INK_ACROSS`.
		inkAcross: RELMAP_INK_ACROSS,
		// THE LAST ROW OF THE PALETTE, and deliberately NOT part of `RELMAP_INKS`: that is the
		// eight this system ships and a test holds it to the eight the stylesheet paints. These
		// are the colours the table has typed for itself on THIS board, which the bar fills in
		// from `inksInUse` -- so what the render supplies is the empty slots and the words.
		inkCustomSlots: [...Array(RELMAP_INK_ACROSS).keys()],
		inkCustomHeading: localize("stonetop.relmap.inkCustomHeading"),
		inkCustomNamed: localize("stonetop.relmap.inkCustomNamed"),
		inkCustomField: localize("stonetop.relmap.inkCustomField"),
		// From `RELMAP_DIRS` and not four buttons written out by hand, which is what the ink and
		// dash groups beside it already do: a direction the store knows and the template does not
		// is a stored answer with no button, and `markChosen` carries a defensive branch for
		// exactly that drift. The two one-way icons are rewritten on open from where the faces
		// actually sit -- see `_nameDirs` -- so these are only what they are BUILT with.
		dirs: RELMAP_DIRS.map(key => ({
			key, icon: TIE_DIR_ICONS[key], name: localize(`stonetop.relmap.dirs.${key}`),
		})),
		// No icon: each of these DRAWS the line it means, from the stylesheet. See the template,
		// and `--st-relmap-dotted` / `--st-relmap-dashed` for the patterns they are drawn with.
		//
		// ⚠ THE ORDER IS `RELMAP_DASHES`' OWN and is read down the panel: whole, broken, barely.
		// A third answer is what turned this row of presses into a chooser -- three 26px squares
		// on a strip that floats over the drawing is a third of the bar spent on the question a
		// table asks least, and the panel costs the width only while it is open.
		dashes: RELMAP_DASHES.map(key => ({
			key, name: localize(`stonetop.relmap.dashes.${key}`),
		})),
		// The spoken name of whichever stroke the open line has, as a PATTERN: which one that is
		// changes with every line the reader clicks, and `RelmapTieBar` has no i18n in it to
		// build a phrase with. The colour's trigger is given its own the same way -- see `_said`.
		dashNamed: localize("stonetop.relmap.dashNamed"),
		// HOW BIG THE WRITING IS, from `RELMAP_SIZES` and not five rows written out by hand, for
		// the reason the inks and the strokes are: a step the store would keep and the template
		// does not offer is an answer a reader can be looking at and cannot choose.
		//
		// ⚠ THE VALUE IS THE NUMBER ITSELF, in board pixels, and it is the same number twice
		// over: the row is marked by it and the sample in that row is SET in it, so what a
		// reader is choosing between is what they are looking at.
		sizeLabel: localize("stonetop.relmap.sizeField"),
		sizes: RELMAP_SIZES.map(({ key, px }) => ({
			px, name: localize(`stonetop.relmap.sizes.${key}`),
		})),
		// The spoken name of whichever size the open line is set in, as a PATTERN, exactly as
		// the colour and the stroke are given theirs. See `_said` in the bar.
		sizeNamed: localize("stonetop.relmap.sizeNamed"),
		// What the trigger shows before a line has been clicked. The bar rewrites it on every
		// open; this is here so the first paint is a number rather than a hole.
		sizeBase: RELMAP_CAPTION_PX,
		// The bounds on a size somebody types, said to the browser as well so the spinner cannot
		// walk out of them. `readSize` is still what holds a TYPED number to them: an input's
		// `min` is a hint to the control, not a promise about its value.
		sizeMin: RELMAP_SIZE_MIN,
		sizeMax: RELMAP_SIZE_MAX,
		sizeOwnLabel: localize("stonetop.relmap.sizeOwnLabel"),
		sizeOwnField: localize("stonetop.relmap.sizeOwnField"),
		tie: {
			label: localize("stonetop.relmap.tie.label"),
			rub: localize("stonetop.relmap.tie.rub"),
		},
	};
}
