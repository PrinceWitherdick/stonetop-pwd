import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { declarations, declared, ownRule, readCss, readRepo, repoPath } from "../fakes/css.js";

/**
 * Every chip centres its label by TRIMMING the label's line box to its cap band, never by nudging.
 *
 * A chip that centres an untrimmed line box is at the mercy of the font's ascent and descent, which
 * Blink rounds to whole pixels: measured from rendered pixels across UI font sizes 12-24px, the same
 * label moved by up to 2.4px about its chip's centre from one size to the next, so any nudge tuned at
 * one size was a pixel out at another. That is how the sheet came to have a dozen chips each carrying
 * its own hand-measured correction, and most of them still visibly off at the user's UI font size.
 *
 * The fix is one mechanism, and this file holds its pieces together:
 *  - the TOKENS in :root rebuild a trimmed line box's height as padding, with one constant lift;
 *  - a text-only chip trims ITSELF (inline-block, not inline-flex: an anonymous flex item takes no
 *    `text-box`) and pads with both tokens;
 *  - a chip with an icon or a count trims its LABEL ELEMENT, so every such label must be an element,
 *    in every template that renders one;
 *  - its ICON sits at a whole-pixel font-size, because Font Awesome's metrics round the same way.
 */

const CSS = readCss();
const TRIM = /text-box:\s*trim-both cap alphabetic/;
const PADS = /var\(--st-trim-top\)[\s\S]*var\(--st-trim-bottom\)/;

/** The body of the one @supports fallback block, or undefined. */
const FALLBACK = CSS.match(/@supports not \(text-box: trim-both cap alphabetic\)\s*\{([\s\S]*?\})\s*\}/)?.[1];

/** The whole `round()` fallback block, which hands the snapped tokens the unsnapped values. */
const ROUND_FALLBACK = CSS.match(/@supports not \(width: round\(1\.5px, 1px\)\)\s*\{[\s\S]*?\}\s*\}/)?.[0];

/** The stylesheet with both fallback blocks taken out, so a value they set cannot answer for the real rule. */
const MAIN = [FALLBACK, ROUND_FALLBACK].reduce((css, block) => (block ? css.replace(block, "") : css), CSS);

describe("the chip-centring tokens", () => {
	const root = declarations(MAIN, ":root");

	it("rebuild the trimmed line box from the reader's own lh and cap", () => {
		expect(declared(root, "--st-trim-top")).toBe("calc((1lh - 1cap) / 2 + var(--st-caps-trim-nudge))");
		expect(declared(root, "--st-trim-bottom")).toBe("calc((1lh - 1cap) / 2 - var(--st-caps-trim-nudge))");
	});

	it("lift every face by the one constant the pixel sweep found", () => {
		// -0.020em Signika, -0.015em Libre Caslon, -0.028em IM Fell English, at every weight.
		expect(declared(root, "--st-caps-trim-nudge")).toBe("-0.02em");
	});

	it("is a constant, not a per-face table the settings write at runtime", () => {
		// An inline copy on :root would override the constant every chip reads.
		const settings = readRepo("module/settings.js");
		expect(settings).not.toContain("_FONT_CAPS_TRIM_NUDGE");
		expect(settings).not.toContain('"--st-caps-trim-nudge"');
	});

	it("zeroes both tokens where text-box is unsupported, so nothing grows", () => {
		expect(FALLBACK, "the @supports fallback is gone").toBeTruthy();
		expect(FALLBACK).toMatch(/--st-trim-top:\s*0px/);
		expect(FALLBACK).toMatch(/--st-trim-bottom:\s*0px/);
		expect(FALLBACK).toMatch(/--st-trim-snap-top:\s*0px/);
		expect(FALLBACK).toMatch(/--st-trim-snap-bottom:\s*0px/);
	});

	// Blink rounds a box's edges and its words' baseline to the pixel grid separately, so a baseline a
	// fraction of a pixel into a whole-pixel box rounds the other way from the box's edge whenever the
	// box lands between pixels. The person picker's chips read 1px high and the rail's selected entry
	// 1.5px high in the reader's Print Sheets window, centred in a test page that laid them on whole
	// pixels. Rounding the baseline (the trimmed top plus 1cap) to a whole pixel keeps it with the box.
	// Measured with person-picker-centre.mjs (RASTER=1) at four sub-pixel positions, roots 12-22.
	// Without the 0.02em lift: spent before the rounding, it read 0.3px high in every face.
	it("snap the baseline to a whole pixel below the label's top, keeping the same height", () => {
		expect(declared(root, "--st-trim-snap-top")).toBe("calc(round((1lh + 1cap) / 2, 1px) - 1cap)");
		expect(declared(root, "--st-trim-snap-bottom")).toBe("calc(1lh - round((1lh + 1cap) / 2, 1px))");
	});

	it("fall back to the unsnapped pair where round() is unsupported, ahead of the text-box fallback", () => {
		const at = CSS.indexOf("@supports not (width: round(1.5px, 1px))");
		expect(at, "the round() fallback is gone").toBeGreaterThan(-1);
		expect(at).toBeLessThan(CSS.indexOf("@supports not (text-box: trim-both cap alphabetic)"));
		const body = CSS.slice(at, CSS.indexOf("}", CSS.indexOf("{", CSS.indexOf("{", at) + 1)));
		expect(body).toMatch(/--st-trim-snap-top:\s*var\(--st-trim-top\)/);
		expect(body).toMatch(/--st-trim-snap-bottom:\s*var\(--st-trim-bottom\)/);
	});
});

/**
 * Labels whose box is whole pixels from its edge to its words pad with the SNAPPED pair. The box's
 * own line has to be whole pixels too, or its bottom edge drifts against the words instead.
 */
describe("labels in whole-pixel boxes snap their baseline", () => {
	it.each([
		".stonetop-person-picker-chip-name",
		".stonetop-person-picker-foot button > span",
	])("%s trims and pads with the snapped pair", sel => {
		const body = ownRule(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(body).toMatch(TRIM);
		expect(declared(body, "padding-top")).toBe("var(--st-trim-snap-top)");
		expect(declared(body, "padding-bottom")).toBe("var(--st-trim-snap-bottom)");
	});

	it("the person picker's chip sits on a whole-pixel line", () => {
		expect(ownRule(MAIN, ".stonetop-person-picker-chip")).toMatch(/line-height:\s*1\.5em;\s*line-height:\s*round\(1\.5em, 1px\)/);
	});

	// The confirm, Cancel, and the relationship map's "New person" (`aside`) where it is asked for.
	it("every footer button's words are a <span>, which is what takes the trim", () => {
		const foot = readRepo("templates/dialogs/person-picker.hbs").match(/<footer[\s\S]*?<\/footer>/)[0];
		const buttons = [...foot.matchAll(/<button\b[\s\S]*?<\/button>/g)].map(m => m[0]);
		expect(buttons).toHaveLength(3);
		for (const b of buttons) expect(b).toMatch(/<\/i>\s*<span[^>]*>\{\{this\.[\w.]+\}\}<\/span>/);
	});
});

describe("text-only chips trim themselves", () => {
	const SELF = [
		".stonetop-stat-boost-chip",
		".stonetop-instinct-temporary-badge",
		".stonetop-move-roll-chip",
		".stonetop-add-item-chip",
		".deaths-door-mark-chip",
		".stonetop-year-chip",
		".steading-improvement-custom-tag",
		".stonetop-onboarding-origin-label",
		".onboard-name-chip",
		".stonetop-onboarding-move-chip",
		".stonetop-levelup-move-chip",
		".stonetop-onboarding-possession-badge",
		".stonetop-call-up-dialog .stonetop-cu-preview-tag",
		".stonetop-monster-org-pill",
		".stonetop-cf-tag",
		".stonetop-cf-chip",
		".stonetop-cf-preview-tag",
		".stonetop .threat-themes__item",
		".stonetop-expedition-dialog .stonetop-exp-load-pill",
		".stonetop-expedition-dialog .stonetop-exp-status",
		".stonetop-journey-canvas .stonetop-journey-tag",
		".stonetop-rel-lane-count",
		".stonetop-fight-badge",
		".stonetop-steading-plan button.spe-prompt",
		// Going home's Reset Inventory and its Convalesce, one rule (fixall-1110-centre.mjs: 0 findings in all
		// three faces at UI roots 16 and 20).
		".stonetop-expedition-dialog .stonetop-exp-home-reset-btn",
		".stonetop-expedition-dialog .stonetop-exp-home-convalesce-btn",
		// The GM Toolkit's Prep tab: the switcher's count pills and the Completed fold's count.
		".stonetop-gm-prep-view-count",
		".stonetop-gm-fold-eyebrow > .stonetop-section-note",
		// A love letter's badge (Draft, Read, Resolved, Waiting) and the tier a past letter rolled, one rule
		// (measured 12-07 with the text-centring audit on the toolkit's list and the sheet's cards: within
		// 0.7px in all three faces at UI roots 16 and 20, 1x/1.25x/1.5x; as flex boxes they read +2.1px).
		".stonetop-love-letter-resolved-badge",
		".stonetop-love-letter-outcome-chip",
	];

	it.each(SELF)("%s trims and pads with both tokens", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(body).toMatch(TRIM);
		expect(declared(body, "padding")).toMatch(PADS);
		// A flex chip's bare text is an anonymous flex item, which ignores the trim.
		expect(declared(body, "display") ?? "").not.toMatch(/flex/);
	});

	it("drops the old hand-measured nudges they carried", () => {
		expect(CSS).not.toContain("--stonetop-chip-caps-nudge");
		expect(CSS).not.toContain("--stonetop-roll-chip-caps-nudge");
	});

	// The love letter's two chips are the roll chip's box, and sit in flex rows that would stretch one.
	it.each([".stonetop-move-roll-chip", ".stonetop-love-letter-resolved-badge", ".stonetop-love-letter-outcome-chip"])(
		"keeps %s on a whole-pixel height", sel => {
			// The trimmed cap band is fractional; the pinned height stops it making the chip fractional.
			const body = declarations(MAIN, sel);
			expect(declared(body, "height")).toBe("calc(1lh + 4px)");
			expect(declared(body, "line-height")).toMatch(/^round\(.+, 1px\)$/);
		});

	it("keeps a flex row from stretching the love letter's chips", () => {
		for (const sel of [".stonetop-love-letter-resolved-badge", ".stonetop-love-letter-outcome-chip"]) {
			expect(declared(declarations(MAIN, sel), "flex"), sel).toBe("none");
		}
	});

	it("keeps the fight tab's count badge on a whole-pixel height", () => {
		// Same snap, but rounded from `1.5em`: the badge inherits its size from the row it sits in,
		// so there is no font-size expression here to round the way the move roll chip rounds one.
		const body = declarations(MAIN, ".stonetop-fight-badge");
		expect(declared(body, "line-height")).toBe("round(1.5em, 1px)");
		expect(declared(body, "height")).toBe("calc(1lh + 2px)");
	});

	it("puts the fight badge back on flex centring where text-box is unsupported", () => {
		expect(FALLBACK).toMatch(/\.stonetop-fight-badge\s*\{[^}]*display:\s*inline-flex/);
	});

	it("takes the base tag's trim back off the exceptional toggle, whose span trims instead", () => {
		const body = declarations(MAIN, ".stonetop-follower-tag.stonetop-exceptional-toggle");
		expect(declared(body, "text-box")).toBe("none");
		expect(declared(body, "padding")).toBe("1px 8px");
	});
});

// Lowercase-by-convention chips centre their x-height, which is what the eye reads in "old" or
// "tells tall tales"; centred on their capitals they sat 1-2px low (live, 2026-11-15).
describe("lowercase chips trim to their x-height", () => {
	it("has x-height tokens beside the cap ones, zeroed where text-box is unsupported", () => {
		const root = declarations(MAIN, ":root");
		expect(declared(root, "--st-trim-ex-top")).toBe("calc((1lh - 1ex) / 2)");
		expect(declared(root, "--st-trim-ex-bottom")).toBe("calc((1lh - 1ex) / 2)");
		expect(FALLBACK).toMatch(/--st-trim-ex-top:\s*0px/);
		expect(FALLBACK).toMatch(/--st-trim-ex-bottom:\s*0px/);
	});

	it("a follower's tag pill trims itself to ex and pads with both ex tokens", () => {
		const body = declarations(MAIN, ".stonetop-follower-tag");
		expect(body).toMatch(/text-box:\s*trim-both ex alphabetic/);
		expect(declared(body, "padding")).toMatch(/var\(--st-trim-ex-top\)[\s\S]*var\(--st-trim-ex-bottom\)/);
		expect(declared(body, "display")).toBe("inline-block");
	});

	it("a reminder chip typed all in lowercase trims its label to ex", () => {
		const body = declarations(MAIN, ".stonetop-reminder-chip--lowercase > .stonetop-reminder-chip-text");
		expect(body).toMatch(/text-box:\s*trim-both ex alphabetic/);
		expect(declared(body, "padding-top")).toBe("var(--st-trim-ex-top)");
		expect(declared(body, "padding-bottom")).toBe("var(--st-trim-ex-bottom)");
		expect(readRepo("templates/actor/partials/reminder-chips.hbs")).toContain("{{#if c.lowercase}} stonetop-reminder-chip--lowercase{{/if}}");
	});

	it("the exceptional toggle's label trims to ex like the tags beside it", () => {
		const body = declarations(MAIN, ".stonetop-follower-tag.stonetop-exceptional-toggle > .stonetop-chip-text");
		expect(body).toMatch(/text-box:\s*trim-both ex alphabetic/);
	});

	// The toggle sat 2.6px taller than the tags on its line, and the row stretched them to match, so
	// their words rode high. It is a tag's size now, and the row no longer stretches.
	it("keeps the tag row from stretching its pills, and the toggle a tag's size", () => {
		expect(declared(declarations(MAIN, ".stonetop-follower-tags"), "align-items")).toBe("center");
		const toggle = declarations(MAIN, ".stonetop-follower-tag.stonetop-exceptional-toggle");
		expect(declared(toggle, "font-size")).toBe("var(--st-fs-sm)");
		expect(declared(toggle, "line-height")).toBe("normal");
	});
});

describe("chips with an icon or a count trim their label element", () => {
	const LABELS = [
		".stonetop-chip-text",
		".steading-improvement-filter > span",
		".stonetop-catalog-filter > span",
		".stonetop-invocation-chip-name",
		".stonetop-inspiration-chip-name",
		".stonetop-rapport-chip-name",
		".stonetop-preparation-chip-name",
		".stonetop-reminder-chip-text",
		".stonetop-timeline-entry-linked-text",
		".stonetop-expedition-dialog .stonetop-exp-load-move > span",
		".stonetop-expedition-dialog .stonetop-exp-load-chip .tick",
		".stonetop-people-gallery .stonetop-people-count",
		".stonetop-arcanum-edit .stonetop-arc-chip-label",
		// Button and tab labels beside an icon or in a padded box: once hand-lifted 0.048em for Libre
		// Caslon's line box, now trimmed (the font fixes its own line box; Blink still floors leading).
		".stonetop-welcome-create-label",
		".stonetop-relmap-tool > span",
		// The person bar's words beside a control: Save, the four sides, Italicize, and the chip form's two.
		".stonetop-relmap-personbar-save > span",
		".stonetop-relmap-personbar-side > span",
		// "Crinwin: how many?": the sizes on its strip.
		".stonetop-fight-group-size-option > span",
		".stonetop-relmap-personbar-italic > span",
		".stonetop-relmap-chipform-btn > span",
		".pbta.sheet .sheet-tabs:not(.stonetop-tab-rail) .item .stonetop-tab-label",
		// The Prep switcher's view names beside their glyphs, and Deploy / Deploy & fight beside theirs.
		".stonetop-gm-prep-view-label",
		".stonetop-gm-encounter-deploy-label",
	];

	it.each(LABELS)("%s trims and pads with both tokens", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(body).toMatch(TRIM);
		expect(declared(body, "padding-top")).toBe("var(--st-trim-top)");
		expect(declared(body, "padding-bottom")).toBe("var(--st-trim-bottom)");
	});

	/** Every element carrying `chipClass` in `src` has a `.stonetop-chip-text` label inside it. */
	function everyChipWrapped(src, chipClass, tag) {
		const re = new RegExp(String.raw`<${tag}\b[^>]*class="[^"]*\b${chipClass}\b[^"]*"[^>]*>([\s\S]*?)</${tag}>`, "g");
		const chips = [...src.matchAll(re)];
		return { count: chips.length, bare: chips.filter(m => !m[1].includes('class="stonetop-chip-text"')).map(m => m[0]) };
	}

	it.each([
		["templates/dialogs/order-followers.hbs", "stonetop-of-tag", "button", 2],
		["templates/dialogs/create-follower.hbs", "stonetop-cf-chosen-tag", "button", 2],
		["templates/dialogs/npc-to-follower.hbs", "stonetop-cf-chosen-tag", "button", 1],
		["templates/dialogs/monster-to-follower.hbs", "stonetop-cf-chosen-tag", "button", 1],
		["templates/dialogs/partials/expedition-load.hbs", "stonetop-exp-load-chip", "button", 1],
		// Plan an Expedition's waypoint kind (Place / Road), a glyph beside the word.
		["templates/dialogs/partials/expedition-plan-waypoints.hbs", "stonetop-exp-plan-kind", "span", 1],
		["templates/dialogs/people-gallery.hbs", "stonetop-people-chip", "button", 10],
		// The fallen card's, and a custom group's roster row marked fallen at the group's floor.
		["templates/actor/partials/tab-followers.hbs", "stonetop-follower-dead-badge", "span", 2],
		["templates/actor/partials/tab-followers.hbs", "stonetop-exceptional-toggle", "button", 1],
		// Veteran Crew's "tags owed" cue, a flex chip with a hand icon.
		["templates/actor/partials/tab-followers.hbs", "stonetop-crew-tags-owed", "span", 1],
		// Big Magic's "trait owed" cue on the sacred pouch row, the same chip.
		["templates/actor/partials/tab-equipment.hbs", "stonetop-possession-choices-owed", "span", 1],
		// Beast of Legend's "unique ability or trait" cue on the companion card, the same chip.
		["templates/actor/partials/tab-followers.hbs", "stonetop-companion-unique-owed", "span", 1],
		["templates/dialogs/partials/catalog-shell.hbs", "stonetop-catalog-badge", "span", 1],
		// The route pills: the scene button, Show players (its class also matches the stale share's
		// Hide and the current share's Change what they're told beside it, so three), that Hide, and the players' window's Stop showing (audit RTE-16).
		// The steading header's See the route is built in JS (sharedRouteChipHtml, below).
		["templates/dialogs/partials/expedition-journey-controls.hbs", "stonetop-journey-to-scene", "button", 1],
		["templates/dialogs/partials/expedition-journey-controls.hbs", "stonetop-journey-share", "button", 3],
		["templates/dialogs/partials/expedition-journey-controls.hbs", "stonetop-journey-share-hide", "button", 1],
		// And the current share's Change what they're told beside its Hide.
		["templates/dialogs/partials/expedition-journey-controls.hbs", "stonetop-journey-share-reword", "button", 1],
		["templates/dialogs/shared-route.hbs", "stonetop-shared-route-stop", "button", 1],
		// The PDF import review's Split / Join, and its answer radios' words (playbook-review-centre.mjs, 11-11:
		// bare, the words sat up to 2px high beside the icon and 1.5px off the radio in IM Fell English at a 20px
		// UI font; trimmed, within 0.8px in all three faces at roots 16 and 20).
		["templates/dialogs/playbook-import-review.hbs", "stonetop-pb-review-act", "button", 3],
		["templates/dialogs/playbook-import-review.hbs", "stonetop-pb-review-q-choice", "label", 2],
		// Its footer's Undo, Redo and Start over: flex outline buttons, an icon beside the words.
		["templates/dialogs/playbook-import-review.hbs", "stonetop-pb-review-undo", "button", 1],
		["templates/dialogs/playbook-import-review.hbs", "stonetop-pb-review-redo", "button", 1],
		["templates/dialogs/playbook-import-review.hbs", "stonetop-pb-review-reset", "button", 1],
		// The Followers tab's dashed Create / Add buttons, a homebrew background's "Create your <kind>" among them.
		["templates/actor/partials/tab-followers.hbs", "stonetop-follower-add-btn", "button", 5],
		// A homebrew insert's Transform / Revert on the character sheet: a flex button whose words trim.
		["templates/actor/partials/tab-homebrew-insert.hbs", "stonetop-hb-insert-form-btn", "button", 1],
		// The playbook picture cutter's footer and its Clear background switch (measured 11-14 at
		// 1x/1.25x/1.5x in all three faces: within 0.8px).
		["templates/dialogs/playbook-emblem-cut.hbs", "stonetop-frame-save", "button", 1],
		["templates/dialogs/playbook-emblem-cut.hbs", "stonetop-frame-suggest", "button", 1],
		["templates/dialogs/playbook-emblem-cut.hbs", "stonetop-pb-emblem-clear", "label", 1],
		// The GM Toolkit's Prep cards: the head's tally pills and On the road, and the foot's Mark
		// complete and Run; and each view's New button, on its pane bar and in its empty state.
		["templates/actor/partials/gm-encounter-card.hbs", "stonetop-gm-encounter-tally", "span", 1],
		["templates/actor/partials/gm-encounter-card.hbs", "stonetop-gm-encounter-used", "button", 1],
		["templates/actor/partials/gm-expedition-card.hbs", "stonetop-gm-encounter-tally", "span", 1],
		["templates/actor/partials/gm-expedition-card.hbs", "stonetop-gm-expedition-road", "span", 1],
		["templates/actor/partials/gm-expedition-card.hbs", "stonetop-gm-encounter-used", "button", 1],
		["templates/actor/partials/gm-expedition-card.hbs", "stonetop-gm-expedition-run", "button", 1],
		["templates/actor/partials/gm-expedition-card.hbs", "stonetop-gm-expedition-plan", "button", 1],
		["templates/actor/partials/gm-prep-pane-bar.hbs", "stonetop-gm-pane-add", "button", 1],
		["templates/actor/partials/gm-prep-empty.hbs", "stonetop-gm-pane-add", "button", 1],
		["templates/actor/partials/gm-toolkit-tab-expeditions.hbs", "stonetop-gm-struggle-call", "button", 1],
	])("wraps every label in %s (.%s)", (file, chipClass, tag, count) => {
		const { count: found, bare } = everyChipWrapped(readRepo(file), chipClass, tag);
		expect(found, `expected ${count} ${chipClass} in ${file}`).toBe(count);
		expect(bare).toEqual([]);
	});

	it("wraps every reminder chip's label, and keeps the row a gap-spaced list with no entry margin", () => {
		const src = readRepo("templates/actor/partials/reminder-chips.hbs");
		const chips = [...src.matchAll(/<li class="stonetop-reminder-chip [^"]*"[^>]*>([\s\S]*?)<\/li>/g)];
		expect(chips.length).toBe(1);
		expect(chips[0][1]).toContain('<span class="stonetop-reminder-chip-text">');
		const row = declarations(MAIN, ".stonetop-reminder-chips");
		expect(declared(row, "display")).toBe("flex");
		expect(declared(row, "gap")).toBeTruthy();
		expect(declared(declarations(MAIN, ".stonetop-reminder-chip"), "margin")).toBe("0");
		expect(declared(declarations(MAIN, ".stonetop-reminder-chip-slot"), "margin")).toBe("0");
	});

	// A hand lift for the lowercase body's weight put the capitals 0.7-1.3px high; the trim alone keeps
	// them within 0.7px. The label centres on its capitals and nothing else.
	it("lifts no reminder chip label off the shared cap centring", () => {
		const body = declarations(MAIN, ".stonetop-reminder-chip-text");
		expect(declared(body, "top")).toBeNull();
		expect(declared(body, "position")).toBeNull();
		expect(declared(body, "transform")).toBeNull();
	});

	// The character header runs the chips on after the appearance line's last word (measured 10-20 with the
	// text-centring audit: chip caps 0.08px off the line's at 1x/1.25x/1.5x; `flex-start` put them 1.06px low).
	it("runs the header's chips on the appearance line, centred and gap-spaced", () => {
		const header = readRepo("templates/actor/partials/actor-header.hbs");
		const row = header.match(/<div class="stonetop-appearance-row">([\s\S]*?)<\/div>/)?.[1];
		expect(row, "the appearance row is gone from actor-header.hbs").toBeTruthy();
		expect(row).toContain('<p class="stonetop-appearance-summary">');
		expect(row).toContain('{{> "stonetop.reminder-chips"');
		const body = declarations(MAIN, ".stonetop-appearance-row");
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "flex-wrap")).toBe("wrap");
		expect(declared(body, "align-items")).toBe("center");
		expect(declared(body, "gap")).toBeTruthy();
		expect(declared(declarations(MAIN, ".stonetop-appearance-row > .stonetop-reminder-chips"), "display")).toBe("contents");
		expect(declared(declarations(MAIN, ".stonetop-appearance-row > .stonetop-appearance-summary"), "margin")).toBe("0");
	});

	// The "+" and a typed chip's x are icon-only buttons: no label to trim, so neither may carry the trim
	// a flex box would ignore. Their glyphs are sized by the chip's own icon rule (whole pixels, below).
	it("keeps the reminder row's icon-only buttons untrimmed", () => {
		for (const sel of [".stonetop-reminder-chips button.stonetop-reminder-chip--add", ".stonetop-reminder-chip button.stonetop-reminder-chip-remove"]) {
			const body = declarations(MAIN, sel);
			expect(body, `${sel} has no rule`).toBeTruthy();
			expect(body).not.toMatch(TRIM);
		}
	});

	// The reminder row's "+" and the relationship map's Add chip are one kind of control, a dashed add
	// chip, so core's button rule comes off them in one shared rule and each keeps only its own size.
	it("resets both dashed add chips through one shared class", () => {
		const shared = declarations(MAIN, ".stonetop-add-chip");
		for (const [prop, value] of [["width", "auto"], ["min-height", "0"], ["flex", "none"], ["border-style", "dashed"], ["box-shadow", "none"], ["font-family", "inherit"]]) {
			expect(declared(shared, prop), prop).toBe(value);
		}
		expect(readRepo("templates/actor/partials/reminder-chips.hbs")).toMatch(/class="[^"]*stonetop-reminder-chip--add stonetop-add-chip"/);
		expect(readRepo("templates/dialogs/relationship-map.hbs")).toMatch(/class="stonetop-relmap-personbar-add stonetop-add-chip"/);
		// Neither restates the reset.
		for (const sel of [".stonetop-reminder-chips button.stonetop-reminder-chip--add", ".stonetop-relmap-personbar-add"]) {
			const body = declarations(MAIN, sel);
			for (const prop of ["width", "min-height", "box-shadow", "font-family", "flex"]) expect(declared(body, prop), `${sel} ${prop}`).toBeNull();
		}
	});

	// No trim reaches an input's text. The Libre Caslon Text @font-face now centres its line box on the
	// capitals, but the chip's whole-pixel line leaves ~1px of leading whose top half Blink floors to a
	// whole pixel, so the padding still lowers the words: geometric -0.36/+0.09/-0.02px at roots 14/16/20
	// with it, -0.90/-0.53/-0.79px without (Signika and IM Fell English improve with it too).
	it("lowers the reminder input's typed words onto the cap band with its padding", () => {
		const body = declarations(MAIN, ".stonetop-reminder-chips input.stonetop-reminder-chip--input");
		expect(declared(body, "padding")).toBe("calc(1px + 0.048em) 9px calc(1px - 0.048em)");
	});

	it("wraps the roll card's kind badge label where it is built", () => {
		const chat = readRepo("module/utils/chat.js");
		const fn = chat.match(/export function rollKindBadge[\s\S]*?\n\}/)?.[0];
		expect(fn, "rollKindBadge is gone from chat.js").toBeTruthy();
		expect(fn).toContain("cardButtonFace(icon, label)");
	});

	// Built in JS rather than in a template: the shared route card's See the route button, and the
	// steading chip the in-place refresh draws (audit RTE-16).
	it("wraps the shared route's built buttons' labels where they are built", () => {
		const src = readRepo("module/utils/shared-route.js");
		for (const name of ["sharedRouteCardHtml", "sharedRouteChipHtml"]) {
			const fn = src.match(new RegExp(String.raw`export function ${name}[\s\S]*?\n\}`))?.[0];
			expect(fn, `${name} is gone from shared-route.js`).toBeTruthy();
			expect(fn).toContain('cardButtonFace("fa-route",');
		}
	});

	// The buttons a posted move's card carries: a sent move's Roll / Make this move, Spend Stock, the
	// give-advantage buttons, Focus Fire, Rapier Wit, Truth or Consequences, Speak Softly, In Over Your Head,
	// Mark a consequence. Bare, each label reads 1.4px high at 1x, 1.25x and 1.5x
	// (z:/tmp/foundry-verify/posted-buttons.mjs with BARE=1), so each takes its face from the one builder.
	it("wraps a posted move card's button labels, through the one builder", () => {
		const fn = readRepo("module/utils/chat.js").match(/export function cardButtonFace[\s\S]*?\n\}/)?.[0];
		expect(fn, "cardButtonFace is gone from chat.js").toBeTruthy();
		expect(fn).toContain('</i> <span class="stonetop-chip-text">${escHtml(label)}</span>');

		// Every button this file builds: none is left as bare escaped text.
		const buttons = readRepo("module/actors/character/give-advantage.js").match(/<button type="button"[^\n]*<\/button>/g) ?? [];
		expect(buttons.length).toBeGreaterThanOrEqual(5);
		for (const button of buttons) expect(button, button.slice(0, 80)).toMatch(/>\$\{cardButtonFace\(/);
		for (const [file, face] of [
			["module/sent-moves/sent-move-rules.js", "cardButtonFace(icon, sentMoveButtonLabel("],
			["module/actors/character/StonetopCharacterSheet.js", 'cardButtonFace("fa-mortar-pestle"'],
			["module/actors/character/would-be-hero-cards.js", 'cardButtonFace("fa-star", localize("stonetop.wouldBeHero.rescuedButton"))'],
			["module/actors/character/arcana-seeker-moves.js", 'cardButtonFace("fa-triangle-exclamation"'],
		]) expect(readRepo(file), file).toContain(face);
	});

	// The skin is scoped to `.pbta-chat-card`, which a posted move's card is not: without its own line
	// beside the skin, the card's buttons are core's grey ones in core's font.
	it("gives a posted move card's buttons the chat skin, and lets a long label wrap inside the card", () => {
		const chat = ":is(#chat, #chat-notifications, #chat-popout) .message";
		expect(CSS).toContain(`${chat} :is(.pbta-chat-card, .stonetop-chat-move) .card-buttons button {`);
		expect(declarations(CSS, `${chat} .stonetop-chat-move .stonetop-roll-actions`)).toMatch(/flex-wrap: wrap/);
		const button = declarations(CSS, `${chat} .stonetop-chat-move .stonetop-roll-actions button`);
		for (const rule of [/white-space: normal/, /height: auto/, /min-height: 32px/, /max-width: 100%/, /flex: 0 1 auto/]) expect(button).toMatch(rule);
	});

	// A card's own action row (Undo XP Gain, a steading miss's Mark XP), whose labels are bare text. At
	// line-height 1.6 they sat 1.1-1.4px high at UI 14, 20, 22 and 24px; on core's leading every kind of card
	// button is within 1px, in each sheet font (z:/tmp/foundry-verify/card-button-labels.mjs).
	it("gives a card's action row no line height of its own", () => {
		const button = declarations(CSS, ":is(.stonetop-roll-card, .stonetop-chat-move) .stonetop-roll-actions button");
		expect(button).toBeTruthy();
		expect(declared(button, "line-height") ?? null).toBeNull();
	});
});

// An icon-and-label button with no trim centres its row by flex on the font's own balanced line box
// (measured 10-19 with the text-centring audit: within 0.7px at 1x/1.25x/1.5x). What would break that is a
// hand nudge, so each keeps flex centring and even top and bottom padding.
describe("icon-and-label buttons centre by flex, unnudged", () => {
	it.each([
		".stonetop-steading-plan button.spe-req-add",
		".steading-plan-add",
		".steading-settlement-new",
		".stonetop-love-letter-send",
		".stonetop-love-letter-resend",
		// Text-only, on the same balanced line box: Introductions' Un-pass and an answer's Save / Cancel.
		".stonetop-intros-unpass",
		".stonetop-intros-recorded-save",
		".stonetop-intros-recorded-cancel",
		// The Post-Death tab's outcome buttons, the Favor row's (+1 Favor, the tentacle, the maw) among them
		// (measured 10-28 with the text-centring audit: -0.2px at 1x/1.25x/1.5x).
		".stonetop-pdi-outcome-btn",
		// The shared picker window's second footer button (Bolster's "It no longer applies" beside Save), on the
		// CTA's box (measured 11-01: -0.7px, the same as Save, at 1x/1.25x/1.5x).
		".stonetop-content-picker-footer > .stonetop-content-picker-secondary",
		// The PDF import review's Split / Join, centring a trimmed .stonetop-chip-text (measured 11-11 with
		// playbook-review-centre.mjs: -0.1 to -0.7px at 1x/1.25x/1.5x in all three faces, roots 16 and 20).
		".stonetop-pb-review-act",
	])("%s", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(declared(body, "display")).toMatch(/flex/);
		expect(declared(body, "align-items")).toBe("center");
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});
});

// The Playbook Builder's icon buttons (.stonetop-pb-builder-btn: Read from a PDF, Choose picture, Import / Export,
// Add, Remove, Delete, Try character creation) take core's flex button, and the sheet header's Restore it takes the
// house .stonetop-inline-btn. Measured 11-11 with playbook-builder-centre.mjs: 0 findings in all three faces at UI
// roots 16 and 20, 1x/1.25x/1.5x (chips within 1px, rows within 1px). What would break them is a hand nudge or a
// display that isn't flex in their own rules, so neither may carry one.
describe("the Playbook Builder's buttons and the sheet's Restore it centre by flex, unnudged", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align", "line-height"];
	it.each([
		".stonetop-pb-builder-btn",
		".stonetop-playbook-row .stonetop-playbook-restore",
	])("%s", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		for (const prop of NUDGES) expect(declared(body, prop), `${sel} nudges with ${prop}`).toBeNull();
		const display = declared(body, "display");
		if (display) expect(display).toMatch(/flex/);
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});

	it("Restore it stands on the house inline button, which centres by flex with even padding", () => {
		const body = declarations(MAIN, ".stonetop-inline-btn");
		expect(declared(body, "display")).toBe("inline-flex");
		expect(declared(body, "align-items")).toBe("center");
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
		expect(readRepo("templates/actor/partials/actor-header.hbs")).toMatch(/class="stonetop-inline-btn stonetop-playbook-restore"/);
	});
});

// The Expedition road panel's Travel, Back a leg and "Spend N days of supplies…" wear the roll-button skin
// on core's flex button, in a gap-spaced row. Measured 11-20 with the text-centring audit
// (exp-trail-verify.mjs) at UI roots 16 and 20, 1x/1.25x/1.5x: each label within 0.5px of its button's
// centre, the row within 0.1px. What would break them is a nudge in the skin or in their own rules.
describe("the Expedition road panel's buttons centre by flex, unnudged", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align", "line-height"];

	it.each([
		".stonetop-spring-roll-btn",
		".stonetop-spring-roll-btn--primary",
		".stonetop-expedition-dialog .stonetop-exp-trail-buttons > button",
		".stonetop-exp-trail-travel",
		".stonetop-exp-trail-back",
		".stonetop-exp-trail-days",
	])("%s nudges nothing", sel => {
		const body = declarations(MAIN, sel) ?? "";
		for (const prop of NUDGES) expect(declared(body, prop), `${sel} nudges with ${prop}`).toBeNull();
		const display = declared(body, "display");
		if (display) expect(display).toMatch(/flex/);
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});

	it("spaces the row by gap, with no margin under its buttons", () => {
		const row = declarations(MAIN, ".stonetop-expedition-dialog .stonetop-exp-trail-buttons");
		expect(declared(row, "display")).toBe("flex");
		expect(declared(row, "gap")).toBeTruthy();
		expect(declared(declarations(MAIN, ".stonetop-expedition-dialog .stonetop-exp-trail-buttons > button"), "margin")).toBe("0");
	});

	it("draws each icon as an element before its label", () => {
		const trail = readRepo("templates/dialogs/partials/expedition-trail.hbs");
		expect(trail).toMatch(/class="stonetop-exp-trail-travel [^"]*"[^>]*>\s*<i class="fas fa-person-hiking" aria-hidden="true"><\/i> \{\{this\.road\.travel\.label\}\}/);
		expect(trail).toMatch(/class="stonetop-exp-trail-days [^"]*"[^>]*>\s*<i class="fas fa-utensils" aria-hidden="true"><\/i> \{\{this\.road\.daysOffer\.label\}\}/);
	});
});

// The relationship map's picture icon (`.stonetop-relmap-map-icon`), on the Journal sidebar's
// "Relationship Map" button beside its label and alone on its Scene-control button. Measured 12-21 with
// the text-centring audit (z:/tmp/foundry-verify/relmap-map-icon-centre.mjs) under core's CSS, at UI roots
// 16 and 20, 1x/1.25x/1.5x: the label within 0.5px (16) and 1px (20) of the picture's middle, and an icon
// dropped 4px flagged at 4.5px. The audit reads the <i>'s box, so what this holds is that the box IS the
// picture (a block ::before alone in it, at the SVG's own 3:2) and that nothing nudges either.
describe("the relationship map's picture icon centres by core's flex button, unnudged", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin", "margin-top", "padding", "vertical-align", "line-height", "position"];

	it.each([
		".stonetop-relmap-map-icon::before",
		"#scene-controls .stonetop-relmap-map-icon::before",
		".stonetop-relmap-directory-actions",
	])("%s nudges nothing", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		const allowed = sel === ".stonetop-relmap-directory-actions" ? ["margin-top"] : [];
		for (const prop of NUDGES.filter(p => !allowed.includes(p))) expect(declared(body, prop), `${sel} nudges with ${prop}`).toBeNull();
	});

	it("draws the picture as the whole of its box, at the SVG's own shape", () => {
		const body = declarations(MAIN, ".stonetop-relmap-map-icon::before");
		expect(declared(body, "display")).toBe("block");
		expect(declared(body, "flex")).toBe("none");
		expect(declared(body, "aspect-ratio")).toBe("3 / 2");
		const viewBox = readRepo("assets/icons/relationship-map.svg").match(/viewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
		expect(viewBox?.[2] / viewBox?.[3]).toBeCloseTo(3 / 2, 3);
	});

	it("builds the sidebar button's icon as an element before its label, which is a <span>", () => {
		const hook = readRepo("module/hooks/journal-directory-maps.js");
		expect(hook).toMatch(/icon\.className = "stonetop-relmap-map-icon";/);
		expect(hook).toMatch(/const label = document\.createElement\("span"\);/);
		expect(hook).toMatch(/button\.append\(icon, label\);/);
	});
});

// Core drops every AppV1 radio 2px (`body.game .app input[type="radio"] { position: relative; top: 2px }`,
// layered), and our unlayered rule beats it only for the properties it names. The import review's answer
// radios measured 2px below their words until their rule named `top` (playbook-review-centre.mjs, 11-11).
describe("the PDF import review's radios take back core's 2px drop", () => {
	// Through the one reset every system window shares (tests/styles/radio-reset.test.js): the review
	// is a `stonetop` window, and its own radio rule sets no `top` of its own.
	it("through the shared reset, as a stonetop window", () => {
		const reset = declarations(MAIN, ':where(.stonetop input[type="radio"])');
		expect(declared(reset, "top")).toBe("0");
		expect(readRepo("module/playbooks/PlaybookImportReview.js")).toMatch(/classes:\s*\[\s*"stonetop",/);
		const body = declarations(MAIN, '.stonetop-pb-review-q-choice input[type="radio"]');
		expect(body, "the review radio rule is gone").toBeTruthy();
		expect(declared(body, "top")).toBeNull();
	});
});

// Measured 10-28 with the text-centring audit: the Bolster card's icon-and-label button -0.5px (row) at
// 1x/1.25x/1.5x on core's button, and Death's Door's gold "Suggested" tag is plain text inside its fate button,
// with no box to centre in. What would break either is a hand nudge, so neither may carry one.
// Measured 11-01 (z:/tmp/foundry-verify/bolster-buttons-centre.mjs): the Bolster card's two quiet buttons while
// Preparation is held -1px (chip) at 1x/1.25x/1.5x, on core's button and even padding like the Bolster button's.
describe("the Bolster button and the Suggested tag carry no hand nudge", () => {
	it.each([
		".stonetop-special-move-card button",
		".stonetop-special-move-card .stonetop-bolster-held-actions button",
		".deaths-door-fate-dictated",
	])("%s", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		for (const prop of ["top", "bottom", "transform", "translate", "padding-top", "padding-bottom", "vertical-align"]) {
			expect(declared(body, prop) ?? null, `${sel} sets ${prop}`).toBeNull();
		}
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});

	it("draws the Bolster button on the special-move card, under the rule above", () => {
		const src = readRepo("templates/actor/partials/tab-special-moves.hbs");
		expect(src).toMatch(/<div class="stonetop-special-move-card">[\s\S]*?<button type="button" class="stonetop-bolster-open-btn">/);
	});
});

// Measured 11-05 with the text-centring audit at 1x/1.25x/1.5x: the arcana tab's "Roll 1d4+8" (icon row, -1.3px)
// and the crew member dialog's "Add" for a trait of their own (icon row, 0px), on core's button and even padding.
// Its "Link a Person…" beside the Person field was measured with "Add" on 11-15 (chip and icon row, -0.5px each).
// The crew member's edit pencil is icon-only and the unlock list's "or" a plain list label, so neither has words
// to centre in a box. What would break the two buttons is a hand nudge on the label.
describe("the arcana Roll uses button and the crew dialog's Add and Link a Person carry no hand nudge", () => {
	it.each([
		".stonetop-arcanum-roll-uses-btn",
		".stonetop-individual-dialog .stonetop-trait-custom-row .stonetop-trait-custom-add",
		".stonetop-individual-dialog .stonetop-individual-person .stonetop-individual-person-link",
	])("%s", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		for (const prop of ["top", "bottom", "transform", "translate", "padding-top", "padding-bottom"]) {
			expect(declared(body, prop) ?? null, `${sel} sets ${prop}`).toBeNull();
		}
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});
});

// Measured 10-31 with the text-centring audit (z:/tmp/foundry-verify/forced-out-centre.mjs): Bodysnatcher's
// "Forced out" roll-card button (icon row, -1 to 0px) and Death's Door's icon-led gold caution row (-0.5 to
// 0px), at 1x/1.25x/1.5x in all three sheet fonts. The button is the chat card's shared button and the row a
// plain paragraph, both centring by their line box; what would break either is a hand nudge.
describe("the post-death card buttons and Death's Door's caution row carry no hand nudge", () => {
	const NUDGES = ["top", "bottom", "transform", "translate", "padding-top", "padding-bottom", "vertical-align"];
	/** Every rule body whose selector list mentions `cls` anywhere (a descendant or state rule included). */
	const rulesMentioning = cls => [...MAIN.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.filter(([, prelude]) => new RegExp(String.raw`${cls.replace(".", "\\.")}(?![\w-])`).test(prelude))
		.map(([, , body]) => body);

	it("keeps the chat card's shared button on even padding, unnudged", () => {
		const body = declarations(MAIN, ":is(#chat, #chat-notifications, #chat-popout) .message :is(.pbta-chat-card, .stonetop-chat-move) .card-buttons button");
		expect(body).toBeTruthy();
		for (const prop of NUDGES) expect(declared(body, prop) ?? null, `sets ${prop}`).toBeNull();
		const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
		expect(bottom).toBe(top);
	});

	it.each([".stonetop-pd-card-btn", ".stonetop-pd-forced-out", ".deaths-door-dictated"])("%s and its icon", cls => {
		for (const body of rulesMentioning(cls)) {
			for (const prop of NUDGES) expect(declared(body, prop) ?? null, `${cls} sets ${prop}`).toBeNull();
			const [top, , bottom = top] = (declared(body, "padding") ?? "0").split(/\s+/);
			expect(bottom, `${cls} pads unevenly`).toBe(top);
		}
	});

	it("draws the Forced out button as the audit measured it: an icon element, then the label", async () => {
		const { cardButton } = await import("../../module/actors/character/post-death-card-button.js");
		expect(cardButton("stonetop-pd-forced-out", { key: "forced-out", label: "Forced out", icon: "fa-person-walking-arrow-right" }))
			.toMatch(/^<button type="button" class="stonetop-pd-card-btn stonetop-pd-forced-out"[^>]*><i class="fas fa-person-walking-arrow-right" aria-hidden="true"><\/i> Forced out<\/button>$/);
		expect(readRepo("templates/dialogs/partials/deaths-door-dictates.hbs"))
			.toMatch(/<p class="deaths-door-dictated"><i class="fas [\w-]+" aria-hidden="true"><\/i> /);
	});
});

describe("chip icons sit at a whole-pixel size", () => {
	const ICONS = [
		".stonetop-roll-card-badge i",
		".stonetop-dead-tag i",
		".stonetop-condemned-tag i",
		".stonetop-invocation-chip i",
		".steading-improvement-filter > i",
		".stonetop-catalog-filter > i",
		".stonetop-catalog-badge > i",
		".stonetop-cf-chosen-tag i",
		".stonetop-person-picker-chip i",
		".stonetop-order-followers-dialog .stonetop-of-tag i",
		".stonetop-follower-dead-badge i",
		".stonetop-timeline-entry-linked i",
		".stonetop .stonetop-moves-level-notice-dismiss i",
		".stonetop-reminder-chip i",
		".stonetop-crew-tags-owed > i",
		".stonetop-possession-choices-owed > i",
		".stonetop-companion-unique-owed > i",
		".stonetop-relmap-chip > i",
		".stonetop-relmap-personbar-add > i",
		".stonetop-expedition-dialog .stonetop-exp-plan-kind > i",
	];

	it.each(ICONS)("%s rounds its font-size to 1px", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(declared(body, "font-size")).toMatch(/^round\(.+, 1px\)$/);
	});
});

describe("the fixed discs trim their numeral", () => {
	it("sets the count disc's digit in the middle of its pinned size", () => {
		const body = declarations(MAIN, ".stonetop-condemn-count");
		expect(body).toMatch(TRIM);
		expect(declared(body, "display")).toBe("block");
		expect(declared(body, "padding-top")).toBe("calc((var(--st-condemn-count-size) - 1cap) / 2 + var(--st-caps-trim-nudge))");
	});

	it("puts the count disc back on flex centring where text-box is unsupported", () => {
		expect(FALLBACK).toMatch(/\.stonetop-marks-count\s*\{[^}]*display:\s*inline-flex[^}]*padding-top:\s*0/);
	});

	it("trims the relationship heart's numeral", () => {
		expect(declarations(MAIN, ".stonetop-rel-heart-badge-value")).toMatch(TRIM);
	});
});

/**
 * The shared left rail (.stonetop-guide-toc-btn): the Welcome guide, the playbook import review, the
 * Playbook Builder, the rosters, the content and person pickers, Death's Door and the rest share one
 * rule. Its selected entry is filled, so it reads as a chip, and its words sat 1.5px high in Signika
 * and IM Fell English (1px in Libre Caslon) on an untrimmed `line-height: 1.25`. Measured 11-15 with the
 * text-centring audit plus a raster pass over every rail shape, three faces, UI roots 16 and 20, at
 * 1x/1.25x/1.5x (rail-all.mjs): now within 0.7px in Signika and Fell, 1px in Caslon, and every icon and
 * count within about 1px of its words. The audit cannot see an entry with a count (two text children),
 * so the raster pass is what covers those; this file holds the mechanism in place.
 */
describe("the shared left rail centres its words by trimming them", () => {
	it("pins its parts to the top, on one whole-pixel line height they all inherit", () => {
		const body = declarations(MAIN, ".stonetop-guide-toc-btn");
		expect(declared(body, "display")).toBe("flex");
		// A wrapped title keeps its icon and count beside its first line.
		expect(declared(body, "align-items")).toBe("flex-start");
		// A length, so the icon and count inherit the words' line rather than a shorter one of their own.
		expect(body).toMatch(/line-height:\s*1\.25em;\s*line-height:\s*round\(1\.25em, 1px\)/);
		expect(body).not.toMatch(/line-height:\s*1\.25\s*;/);
	});

	it.each([".stonetop-guide-toc-text", ".stonetop-guide-toc-count", ".stonetop-guide-toc-btn > .stonetop-person-picker-count"])(
		"%s trims and pads with the snapped pair (the entry is whole pixels to its words)", sel => {
			const body = declarations(MAIN, sel);
			expect(body, `${sel} has no rule`).toBeTruthy();
			expect(body).toMatch(TRIM);
			expect(declared(body, "padding-top")).toBe("var(--st-trim-snap-top)");
			expect(declared(body, "padding-bottom")).toBe("var(--st-trim-snap-bottom)");
		});

	it("keeps the entry's border and padding whole pixels, which the snapped words rely on", () => {
		const body = ownRule(MAIN, ".stonetop-guide-toc-btn");
		expect(declared(body, "padding")).toMatch(/^\d+px \d+px$/);
		expect(declared(body, "border")).toMatch(/^\d+px solid/);
	});

	it("draws the icon on the words' line at a whole-pixel size, unnudged", () => {
		const body = ownRule(MAIN, ".stonetop-guide-toc-icon");
		expect(declared(body, "line-height")).toBe("inherit");
		expect(declared(body, "font-size")).toMatch(/^round\(.+, 1px\)$/);
		expect(declared(body, "margin-top")).toBeNull();
		expect(declared(body, "top")).toBeNull();
	});

	// The Expedition's done tick (partials/guide-toc.hbs `isDone`), measured 11-20 against its words'
	// first-line cap middle: within 0.64px in Signika, Caslon and Fell, roots 16 and 20, 1x/1.25x/1.5x.
	it("draws the done tick on the words' line at a whole-pixel size, unnudged", () => {
		const body = ownRule(MAIN, ".stonetop-guide-toc-done");
		expect(body, "the tick has no rule").toBeTruthy();
		expect(declared(body, "line-height")).toBe("inherit");
		expect(declared(body, "font-size")).toMatch(/^round\(.+, 1px\)$/);
		expect(declared(body, "margin-top")).toBeNull();
		expect(declared(body, "top")).toBeNull();
	});

	it("lays the Welcome guide's bold-width copy over the words' line, so the trim's bottom edge is theirs", () => {
		const body = ownRule(MAIN, ".stonetop-welcome-split .stonetop-guide-toc-text::after");
		expect(declared(body, "margin-top")).toBe("-1lh");
		expect(declared(body, "visibility")).toBe("hidden");
		// A zero-height copy, or one walled off by overflow, took the trim's end and left the words untrimmed.
		expect(declared(body, "height")).toBeNull();
		expect(declared(body, "overflow")).toBeNull();
	});

	/** Every source file that builds a rail entry, repo-relative. */
	function railSources(dir) {
		return fs.readdirSync(repoPath(dir), { withFileTypes: true }).flatMap(e => {
			const rel = `${dir}/${e.name}`;
			if (e.isDirectory()) return railSources(rel);
			return /\.(hbs|js)$/.test(e.name) && readRepo(rel).includes('class="stonetop-guide-toc-btn') ? [rel] : [];
		});
	}

	it("wraps every rail entry's words in .stonetop-guide-toc-text, which is what takes the trim", () => {
		const files = [...railSources("templates"), ...railSources("module")];
		expect(files.length, "the rail's sources went missing").toBeGreaterThanOrEqual(13);
		const bare = [];
		for (const file of files) {
			const btns = [...readRepo(file).matchAll(/<button\b[^>]*class="stonetop-guide-toc-btn\b[^"]*"[^>]*>([\s\S]*?)<\/button>/g)];
			expect(btns.length, `no rail button read in ${file}`).toBeGreaterThan(0);
			for (const m of btns) if (!m[1].includes('class="stonetop-guide-toc-text"')) bare.push(`${file}: ${m[0].slice(0, 80)}`);
		}
		expect(bare).toEqual([]);
	});
});

// A Seeker's major from off the background's list: onboarding's Major Arcanum step buttons, the Details
// tab ask's "Choose a different arcanum" and the Arcana tab's GM row all stand on the house
// .stonetop-inline-btn, unnudged, in rows spaced by gap. Measured 11-20 with the text-centring audit at UI
// roots 16 and 20, 1x/1.25x/1.5x: rows within 0.5px, chips within 0.5px, the row's buttons on one line.
describe("the Seeker major-grant buttons centre on the house inline button", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align", "line-height"];

	it.each([".stonetop-seeker-major-actions", ".stonetop-seeker-major-grant"])("%s spaces its buttons by gap and nudges none", sel => {
		const body = declarations(MAIN, sel);
		expect(body, `${sel} has no rule`).toBeTruthy();
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "gap")).toBeTruthy();
		expect(declarations(MAIN, `${sel} .stonetop-inline-btn`), `${sel} restyles its buttons`).toBeFalsy();
	});

	it("the grant button carries no rule of its own", () => {
		const body = declarations(MAIN, ".stonetop-seeker-major-grant-btn") ?? "";
		for (const prop of NUDGES) expect(declared(body, prop), `nudges with ${prop}`).toBeNull();
	});

	it.each([
		["templates/dialogs/character-onboarding.hbs", /<div class="stonetop-seeker-major-actions">\s*\{\{#each[^}]*\}\}\s*<button type="button" class="stonetop-inline-btn"/],
		["templates/dialogs/seeker-major-arcanum.hbs", /<div class="stonetop-seeker-major-actions">\s*<button type="button" class="stonetop-inline-btn" data-action="other">/],
		["templates/actor/partials/tab-arcana.hbs", /class="stonetop-inline-btn stonetop-seeker-major-grant-btn"><i class="fas fa-hand-sparkles" aria-hidden="true"><\/i>/],
	])("%s draws the house inline button", (file, pattern) => {
		expect(readRepo(file)).toMatch(pattern);
	});
});

// The pointer to where plans are kept (the Improvements intro to its Notes tab; a character's Notes tab now points
// with in-sentence words, `.stonetop-text-link`) stands on the house .stonetop-inline-btn, unnudged, in a gap-spaced row. Measured 11-22 with the text-centring
// audit (plans-centre.mjs, its chip height limit raised past core's 28px button line) at UI roots 16 and 20,
// 1x/1.25x/1.5x, in all three faces: each label within 1px of its button's middle (0.5 but Signika at 20); a 6px
// padding-top read +1.5.
describe("the Plans pointers centre on the house inline button", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align", "line-height"];

	it("spaces its row by gap and restyles no button", () => {
		const body = declarations(MAIN, ".stonetop-plans-pointer");
		expect(body, ".stonetop-plans-pointer has no rule").toBeTruthy();
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "gap")).toBeTruthy();
		expect(declarations(MAIN, ".stonetop-plans-pointer .stonetop-inline-btn")).toBeFalsy();
		const own = declarations(MAIN, ".stonetop-plans-pointer-btn") ?? "";
		for (const prop of NUDGES) expect(declared(own, prop), `nudges with ${prop}`).toBeNull();
	});

	it.each([
		["templates/actor/partials/steading-tab-improvements.hbs", /class="stonetop-inline-btn stonetop-plans-pointer-btn" data-steading-open-plans [^>]*><i class="fas fa-list-check" aria-hidden="true"><\/i>/],
	])("%s draws the house inline button", (file, pattern) => {
		expect(readRepo(file)).toMatch(pattern);
	});
});

// The introduction-questions editor's "Add a question" (the dashed .stonetop-cf-mini-btn--add), its "Restore the
// book's questions" and the Introductions pre-check's "Edit the questions and prompts" (both the house
// .stonetop-inline-btn) centre by their skins' flex, unnudged. The Add's own `line-height: normal` only takes core's
// 28px button leading back off (the bar was 36px tall); flex still centres the line box it leaves. Measured 11-30 on the
// rail layout with the text-centring audit (intro-questions-rail-centre.mjs, every row printed) at 1x/1.25x/1.5x: Add
// -0.5px, Restore and Edit -1px. The full-width Save (.stonetop-cta--wide), the rail's title and its "edited" mark
// against their icon and line, which the audit skips, at roots 14-24 in Signika, Libre Caslon and IM Fell: Save within
// 1px, title within 0.9px of its icon, mark within 0.4px of its title. A 12px padding-top on Save reads +3px, so the
// check can fail.
describe("the introduction-questions buttons centre on the house skins", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align"];

	it.each([
		".stonetop-intro-questions-add",
		".stonetop-intro-questions-restore",
		".stonetop-intros-edit-questions-btn",
	])("%s carries no nudge of its own", sel => {
		const own = declarations(MAIN, sel) ?? "";
		for (const prop of NUDGES) expect(declared(own, prop), `${sel} nudges with ${prop}`).toBeNull();
		expect(declared(own, "display"), `${sel} changes its skin's display`).toBeNull();
	});

	// The timeline toolbar's quieter buttons stand beside New Entry, a CTA, and keep its leading.
	it.each([
		".stonetop-timeline-open-full", ".stonetop-timeline-ages-open", ".stonetop-timeline-colours-open", ".stonetop-timeline-show-summary",
	])("%s has the slate button's whole-pixel line", sel => {
		expect(declarations(MAIN, sel)).toMatch(/line-height:\s*1\.25em;\s*line-height:\s*round\(1\.25em, 1px\)/);
	});

	// At a fractional line the Save read up to 1.4px high (IM Fell at a 20px root, Caslon and Signika at 18px).
	it.each([".stonetop-cta", ".stonetop-content-picker-footer > .stonetop-content-picker-secondary"])(
		"%s centres its label by flex on a whole-pixel line", sel => {
			const body = declarations(MAIN, sel);
			expect(declared(body, "display")).toBe("inline-flex");
			expect(declared(body, "align-items")).toBe("center");
			expect(body).toMatch(/line-height:\s*1\.25em;\s*line-height:\s*round\(1\.25em, 1px\)/);
		});

	it("the full-width Save and the rail change nothing but width", () => {
		for (const sel of [".stonetop-cta--wide", ".stonetop-intro-questions-split > .stonetop-guide-toc"]) {
			expect(declarations(MAIN, sel).trim(), sel).toMatch(/^width:[^;]+;$/);
		}
	});

	it("the actions column spaces its buttons by gap", () => {
		const body = declarations(MAIN, ".stonetop-intro-questions-actions");
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "gap")).toBeTruthy();
	});

	it.each([
		["templates/dialogs/intro-questions.hbs", /class="stonetop-cf-mini-btn stonetop-cf-mini-btn--add stonetop-intro-questions-add"/],
		["templates/dialogs/intro-questions.hbs", /class="stonetop-inline-btn stonetop-intro-questions-restore"/],
		["templates/dialogs/introductions.hbs", /class="stonetop-inline-btn stonetop-intros-edit-questions-btn"/],
	])("%s draws the shared skin", (file, pattern) => {
		expect(readRepo(file)).toMatch(pattern);
	});
});

// The print window's zoom bar (Zoom out, the scale, Zoom in, Fit width), its Print CTA while it
// works (`is-busy`), and a book citation linked into any window's or chat card's prose
// (book-cite-links.js). The bar's buttons are the house mini button at the bar's one height and
// centre by its flex; the scale is words in that flex row; the CTA keeps its skin and changes only
// its fill and cursor while busy; a citation is inline words, set on its sentence's line with
// `font` and `line-height` inherited. Measured 12-08 on the live rig (ui-centre-print.mjs, the
// text-centring audit plus the letters-from-metrics check for the CTA, the scale and the citation)
// at 1x/1.25x/1.5x: Fit width -0.5px in its box and against its icon, the scale -0.5px against the
// buttons, the busy CTA -1px, a citation 0px against the words before it in a themed dialog and a
// chat card. A 2px `top` on the Fit width label or the scale reads +1.5px, on a citation +2px, a
// 12px padding-top on the CTA +3px, so the check can fail.
describe("the print window's zoom bar, its busy CTA and inline citations centre unnudged", () => {
	const NUDGES = ["top", "bottom", "translate", "transform", "margin-top", "padding-top", "padding-bottom", "vertical-align"];

	it.each([
		".stonetop-print-dialog-zoom-btn",
		".stonetop-print-dialog-zoom-level",
		".stonetop-cta.is-busy",
	])("%s carries no nudge of its own", sel => {
		const own = declarations(MAIN, sel) ?? "";
		expect(own, `${sel} has no rule to check`).toBeTruthy();
		for (const prop of NUDGES) expect(declared(own, prop), `${sel} nudges with ${prop}`).toBeNull();
		expect(declared(own, "display"), `${sel} changes its skin's display`).toBeNull();
	});

	it("the zoom bar is a flex row spaced by gap, its entries centred across it", () => {
		const body = declarations(MAIN, ".stonetop-print-dialog-zoom");
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "align-items")).toBe("center");
		expect(declared(body, "gap")).toBeTruthy();
	});

	it("a citation sits on its sentence's line: inline, the sentence's font and leading, no box", () => {
		const body = declarations(MAIN, ":is(.application, .window-app, .chat-message) .stonetop-book-cite");
		expect(declared(body, "display")).toBe("inline");
		expect(declared(body, "font")).toBe("inherit");
		expect(declared(body, "line-height")).toBe("inherit");
		expect(declared(body, "padding")).toBe("0");
		for (const prop of NUDGES.filter(p => p !== "padding-top" && p !== "padding-bottom")) expect(declared(body, prop), `nudges with ${prop}`).toBeNull();
	});

	it.each([
		["templates/dialogs/print-window.hbs", /class="stonetop-cf-mini-btn stonetop-print-dialog-zoom-btn" data-print-zoom="fit"[^>]*><i class="fas [^"]+" aria-hidden="true"><\/i><span>Fit width<\/span>/],
		["templates/dialogs/print-window.hbs", /class="stonetop-cta stonetop-cta--wide stonetop-print-dialog-go"/],
	])("%s draws the shared skin, its label an element", (file, pattern) => {
		expect(readRepo(file)).toMatch(pattern);
	});
});

// The print window's desktop-app landscape warning: an icon beside words that wrap to several
// lines, so the icon belongs on the FIRST line's capitals, which baseline alignment ties it to
// (centring would put it on the middle of the paragraph). On a baseline Font Awesome's glyph paints
// high, 0.4-1.45px over UI roots 12-24 at 1x/1.25x/1.5x, read off painted pixels with the first
// line's words as flat "H"s (z:/tmp/foundry-verify/print/landscape-raster.mjs). 0.06em of drop gives
// worst 0.95px, mean +0.3px. 0.08em went 1.44px low at root 18, and a whole-px glyph size did no better.
describe("the print window's landscape warning sets its icon on the first line's capitals", () => {
	it("is a flex row on the baseline, spaced by gap", () => {
		const body = declarations(MAIN, ".stonetop-print-dialog-landscape");
		expect(declared(body, "display")).toBe("flex");
		expect(declared(body, "align-items")).toBe("baseline");
		expect(declared(body, "gap")).toBeTruthy();
	});

	it("drops the glyph by the measured 0.06em, relative to where the baseline puts it", () => {
		const icon = declarations(MAIN, ".stonetop-print-dialog-landscape > i");
		expect(declared(icon, "position")).toBe("relative");
		expect(declared(icon, "top")).toBe("0.06em");
		expect(declared(icon, "flex")).toBe("none");
	});

	it("keeps the icon and the words as the row's only two children", () => {
		expect(readRepo("templates/dialogs/print-window.hbs")).toMatch(
			/<p class="stonetop-print-dialog-landscape" role="note">\s*<i class="fas fa-triangle-exclamation" aria-hidden="true"><\/i>\s*<span><strong>/);
	});
});

// The item card's ◇ load, ○ uses and tags. As a line of text the words sat up to 1.6px off the circles
// and 1.8px off each other's baseline; trimmed and centred, within 0.45px in Signika and Libre Caslon at
// 1x/1.25x/1.5x, over all 287 items in the pack.
describe("the item card's stats line centres its words on the diamonds and circles", () => {
	const ROW = ".stonetop-arcanum-card--readout .stonetop-arcanum-weight-note-row";

	it("is a centred row that moves tags that do not fit down whole", () => {
		expect(declared(declarations(MAIN, ROW), "display")).toBe("flex");
		expect(declared(declarations(MAIN, ROW), "gap")).toBeTruthy();
		const base = declarations(MAIN, ".stonetop-arcanum-weight-note-row");
		expect(declared(base, "align-items")).toBe("center");
		expect(declared(base, "flex-wrap")).toBe("wrap");
	});

	it("trims every run of words in it", () => {
		const rule = MAIN.slice(MAIN.indexOf(`${ROW} :is(`)).match(/:is\(([^)]*)\)\s*\{([^}]*)\}/);
		expect(rule[2]).toMatch(TRIM);
		for (const cls of ["item-tags", "arcanum-note", "resource-label", "arcanum-resource-title"]) expect(rule[1], cls).toContain(`.stonetop-${cls}`);
	});
});
