import { arcanumCardImg } from "../arcana-icons.js";
import { askWithButtons, confirmOutcome } from "../utils/ask-with-buttons.js";
import { ITEM_FLAG_SCOPE } from "../actors/character/StonetopFlags.js";
import { centerArcanumTracks, wrapGlyphTextContainers, wrapStonetopGlyphsInEl } from "../utils/glyphs.js";
import { markValueTooltips } from "../utils/value-tooltips.js";
import { markDebilityTooltips } from "../utils/debility-tooltips.js";
import { applyTooltipsThenRestrict } from "../locations/location-tooltips.js";
import { applyGearTermTooltips } from "../utils/gear-term-tooltips.js";
import { enrichHTML, compendiumSourceOf } from "../utils/foundry-compat.js";
import { isInCompendium } from "../utils/compendium-edit-guard.js";
import { applyGuideRail } from "../utils/guide-rail.js";
import { wireGrowableFields, refitGrowableFields } from "../utils/growable-fields.js";
import { isDefaultImg, joinNames, escHtml } from "../utils/strings.js";
import { STAT_KEYS } from "../utils/roll-types.js";
import { circleLabelsFromLines, circleLabelsToLines } from "../utils/gear-note.js";
import { hasText } from "../actors/bestiary/codex.js";
import { buildItemReadout, isGearItem } from "./item-readout.js";
import { isArcanumData } from "./createArcanum.js";
import { SYSTEM_ID } from "../system-id.js";
import { followerSourceUuid } from "../data/arcana-summons.js";
import { condensedMoveRetold } from "../data/arcana-moves.js";
import { arcanumHolders, viewerMaySeeArcanumBack } from "./arcanum-access.js";
import {
	defaultArcanumItemLine, defaultResourceDef, defaultBackMove, defaultFollower,
	newUnlockRequirement, nextOptionSlug, ensureOptionSlug, validateArcanumFlags,
	markTrackHtml, insertMystery, insertConsequence,
} from "./arcanum-edit.js";
import { shiftHolderBackMarks } from "../hooks/arcana-card-edits.js";

const VIEW_TEMPLATE = "systems/stonetop-pwd/templates/item/arcanum-sheet.hbs";
const EDIT_TEMPLATE = "systems/stonetop-pwd/templates/item/arcanum-sheet-edit.hbs";

// The "Max = stat" picker options, derived from the shared stat list so the order and
// labels match the rest of the app (and can't drift). { key, abbr } is the template shape.
const STAT_OPTIONS = STAT_KEYS.map(key => ({ key, abbr: key.toUpperCase() }));

// What unticking each presence box throws away, for the question asked first (_confirmToggleOff).
// `name` is the field that names the section, quoted back so the author knows which one is meant.
const TOGGLE_LOSSES = {
	"front.item":         { noun: "The thing",                  name: "name",  what: "its name, weight and tag line",              yes: "Remove the thing" },
	"back.item":          { noun: "The revealed item",          name: "name",  what: "its name, weight and tag line",              yes: "Remove the item" },
	"back.item.resource": { noun: "The item's resource track",  name: "title", what: "its title, size and circle labels",          yes: "Remove the track" },
	"back.resource":      { noun: "The resource track",         name: "title", what: "its title, size and circle labels",          yes: "Remove the track" },
	"back.move":          { noun: "The condensed move",         name: "name",  what: "its trigger, roll and effect text",          yes: "Remove the move" },
};

/**
 * Whether a sub-object a presence box made from `defaults` holds anything the author put there: a
 * field that is neither blank nor what ticking the box filled in. A nested sub-object (the revealed
 * item's own track) is judged the same way against its own defaults.
 */
function toggleHasContent(value, defaults = {}) {
	if (!value || typeof value !== "object") return false;
	return Object.entries(value).some(([key, v]) => {
		if (v == null) return false;
		if (typeof v === "string") return hasText(v);
		if (Array.isArray(v)) return v.some(x => String(x ?? "").trim());
		if (typeof v === "object") return toggleHasContent(v, key === "resource" ? defaultResourceDef() : {});
		return v !== defaults[key];
	});
}

// Glyph runs the toolbar inserts into the focused rich editor. Tracks need a run of 2+ to
// become interactive on the character sheet (see CharacterArcana._injectMarkers); a lone
// glyph stays decorative — so the diamond/circle buttons insert a 3-run by default.
const GLYPH_INSERTS = [
	{ ins: "◇◇◇", label: "◇◇◇", hint: "Charge / diamond track (needs 2+ to be markable)" },
	{ ins: "○○○", label: "○○○", hint: "Circle / Loyalty track (needs 2+ to be markable)" },
	{ ins: "□", label: "□", hint: "One-shot box (move / consequence / task)" },
	{ ins: "▶ ", label: "▶", hint: "Move / list arrow (decorative)" },
];

// The editor's own chrome that spells glyphs out in text: the insert-track buttons and the
// line under them, the major-mode consequence buttons (□ / □□ / □□□) and the mark-track
// hint beside them, and the warning about re-cutting a track. Redrawn as styled glyphs on
// render so a control shows the same mark it will put on the card. Display-only, and never
// a field the author types into (whose value IS its text) — what the buttons insert is read
// from `data-glyph`.
const GLYPH_CHROME = [
	".stonetop-arc-glyph",
	".stonetop-arc-glyphbar-hint",
	".stonetop-arc-add-consequence",
	".stonetop-arc-majorbar .stonetop-arc-hint",
	".stonetop-arc-issue",
].join(", ");

// What a growable text field is called, so a height the author dragged can be handed back to
// the same field after a structural re-render (which builds fresh elements). A follower's boxes
// go by their row, since every follower carries the same two field names.
function arcFieldKey(el) {
	const row = el.closest?.("[data-foll-index]");
	if (row && el.dataset.follProp) return `foll:${row.dataset.follIndex}:${el.dataset.follProp}`;
	return el.dataset.arcField ? `field:${el.dataset.arcField}` : null;
}

// The editor's sections, driving the left rail (like Make a Monster / Run an Expedition).
// Each `key` matches a `<section data-arc-tab>` in the edit template and its rail button;
// `sub` is the banner subtitle, `icon` a Font Awesome 6 glyph. Switching sections is
// client-side (no re-render), so the prose-mirror editors and unsaved field values survive.
//
// `rich` says the section holds prose-mirror editors, which is the only thing the glyph bar
// can insert into. Identity and Followers are plain inputs, so the bar hides there rather
// than offering buttons whose every press can only answer "click into a description first".
const ARC_SECTIONS = [
	{ key: "identity",  title: "Identity",  sub: "name & tier",         icon: "fa-fingerprint" },
	{ key: "front",     title: "Front",     sub: "the curio, face-up",  icon: "fa-scroll",       rich: true },
	{ key: "back",      title: "Back",      sub: "the revealed power",  icon: "fa-wand-sparkles", rich: true },
	{ key: "followers", title: "Followers", sub: "manifested summons",  icon: "fa-users" },
];

// Window widths per mode: the edit view seats the section rail; the read-only card is narrow.
const ARC_VIEW_WIDTH = 460;
const ARC_EDIT_WIDTH = 680;

export function createStonetopArcanumSheetClass(BaseItemSheet) {
	return class StonetopArcanumSheet extends BaseItemSheet {
		_editMode = false;
		// Which edit-mode section the rail is showing. Preserved across the structural
		// re-renders (toggles, requirement/follower add-remove) so the author stays put.
		_activeArcSection = "identity";
		// One-shot guard: widen to seat the rail on the first edit render of a session, then
		// leave the width alone so structural re-renders don't undo a manual resize.
		_editSizeApplied = false;
		// Heights the author dragged a text field to, keyed by arcFieldKey. Kept on the sheet
		// rather than the elements: a structural re-render replaces them, and a box dragged tall
		// for a long description snapping back to a fit is the thing being fixed here.
		_arcFieldHeights = new Map();
		// Drops the previous render's size observation. The listeners go with the elements a
		// re-render replaces, but an observer holds its targets strongly and would keep every
		// dead editor on the page alive; see utils/growable-fields.js.
		_dropArcFieldWatch = null;
		// Draft state: a card created from a character's Create button is a pending draft that
		// isn't attached to that character until Save & Done. `_arcanumOnSave(item)` performs
		// the attach (set by createArcanumItem); `_discarded` guards the delete-triggered close
		// so it doesn't re-prompt or flush a just-deleted item.
		_arcanumDraft  = false;
		_arcanumOnSave = null;
		_discarded     = false;

		static get defaultOptions() {
			return foundry.utils.mergeObject(super.defaultOptions, {
				classes: ["stonetop", "sheet", "item", "stonetop-arcanum-sheet"],
				width: 460,
				height: "auto",
				template: VIEW_TEMPLATE,
				resizable: true,
				submitOnChange: false,
				closeOnSubmit: false,
			});
		}

		// Switch templates by mode; editing is gated to world-owned arcana.
		get template() {
			return (this._editMode && this._canEditArcanum()) ? EDIT_TEMPLATE : VIEW_TEMPLATE;
		}

		// A player-authored custom move (moveType "other", flagged custom) has no read-only
		// card worth showing — hand off to the same rich authoring dialog the "Create Item →
		// Move" / Moves-tab flows use, so opening it from the sidebar reopens the editor
		// pre-filled. Arcana and legacy non-custom stubs fall through to the normal readout.
		// Editing writes back to this world Item via item.update.
		//
		// A WORLD item its viewer may write only, as the gear hand-off below: a player holding a world
		// move at Observer reads its card instead of an editor whose Save would be refused, and a copy
		// on a character is the sheet's to edit, behind the custom-move authoring gate.
		_isCustomMoveHandoff() {
			return this.item?.type === "move"
				&& this.item?.system?.moveType !== "arcanum"
				&& !!this.item?.flags?.[SYSTEM_ID]?.custom
				&& !this.item.parent
				&& !!this.item.isOwner
				&& !isInCompendium(this.item);
		}

		// Any loose WORLD inventory item or treasure its owner can edit, official or hand-made,
		// is edited in the Create Item → Inventory Item / Treasure dialog. Not a compendium entry
		// (a system pack is rebuilt from source, so an edit there would not last), and not a copy
		// on an actor, which is the character sheet's to manage.
		_canEditGear() {
			return isGearItem(this.item)
				&& !this.item.parent
				&& !isInCompendium(this.item)
				&& !!this.item.isOwner;
		}

		// A hand-made one has no card worth reading and opens straight into that dialog. Official
		// content (the seeded Book II treasures, anything dragged out of a compendium) keeps its
		// read-only card, the better surface for reading a write-up at the table, and gets an Edit
		// button in the header instead (_getHeaderButtons).
		_isInventoryHandoff() {
			return this._canEditGear() && !compendiumSourceOf(this.item);
		}

		async _openInventoryEditor() {
			if (this._authoringDialog?.rendered) {
				this._authoringDialog.bringToTop();
				return;
			}
			const { AddInventoryItemDialog, worldInventoryItemSaver } =
				await import("../actors/character/dialogs/AddInventoryItemDialog.js");
			this._authoringDialog = new AddInventoryItemDialog(worldInventoryItemSaver(), {
				item: this.item, allowColumnChoice: true, allowImage: true,
			});
			await this._authoringDialog.render(true);
		}

		async _render(force, options) {
			const handoff = this._isCustomMoveHandoff() || this._isInventoryHandoff();
			// The dialog's own save updates the item, which re-renders every app registered on it,
			// this never-drawn sheet included. Only an explicit open (force) may raise the dialog,
			// or saving would bring it straight back.
			if (handoff && !force) return;
			// Only a handed-off item has no card of its own; an official item's card still opens
			// while its editor is up.
			if (handoff && this._authoringDialog?.rendered) {
				this._authoringDialog.bringToTop();
				return;
			}
			if (this._isCustomMoveHandoff()) {
				const { CustomMoveDialog, worldMoveSaver } =
					await import("../actors/character/dialogs/CustomMoveDialog.js");
				this._authoringDialog = new CustomMoveDialog(worldMoveSaver(), { item: this.item });
				await this._authoringDialog.render(true);
				return;
			}
			if (this._isInventoryHandoff()) return this._openInventoryEditor();
			return super._render(force, options);
		}

		// Only homebrew (world, owned, editable) arcana can be edited in place; shipped
		// compendium cards are immutable reference content.
		_canEditArcanum() {
			return isArcanumData(this.item)
				&& this.isEditable
				&& !isInCompendium(this.item);
		}

		_getHeaderButtons() {
			const buttons = super._getHeaderButtons();
			if (this._canEditArcanum()) {
				buttons.unshift({
					// A pending draft's "Done" both saves the card and attaches it to the
					// character, so label it "Save" to make that commit obvious.
					label: this._editMode ? (this._arcanumDraft ? "Save" : "Done") : "Edit",
					class: "stonetop-arcanum-edit-toggle",
					icon:  this._editMode ? "fas fa-eye" : "fas fa-pencil",
					onclick: () => this._toggleEditMode(),
				});
			} else if (this._canEditGear()) {
				buttons.unshift({
					label: "Edit",
					class: "stonetop-gear-edit",
					icon:  "fas fa-pencil",
					onclick: () => this._openInventoryEditor(),
				});
			}
			return buttons;
		}

		async _toggleEditMode() {
			if (this._editMode) {
				await this._flushRichEditors();
				// Leaving edit mode commits a pending draft: attach it to the originating
				// character (once) so Save & Done / header Done both finish it in one click.
				if (this._arcanumDraft) await this._commitArcanumDraft();
				// Saving finishes the card: the stored draft mark goes, so the browser lists it.
				await this._clearStoredDraft();
			}
			this._editMode = !this._editMode;
			// Leaving edit re-arms the one-shot edit-width sizing so re-entering re-seats the
			// rail width; entering edit is sized by activateListeners (it runs post-render, so
			// setPosition has an element even on a freshly-created draft opened straight to edit).
			if (!this._editMode) this._editSizeApplied = false;
			await this.render(false);
			if (!this._editMode) this.setPosition({ width: ARC_VIEW_WIDTH, height: "auto" });
		}

		// Attach the finished draft to the originating character exactly once, then clear the
		// draft state so closing the (now-saved) card no longer offers to discard it.
		async _commitArcanumDraft() {
			this._arcanumDraft  = false;
			const onSave = this._arcanumOnSave;
			this._arcanumOnSave = null;
			if (!onSave) return;
			try { await onSave(this.item); }
			catch (err) { console.error("Stonetop | Failed to add arcanum to character", err); }
		}

		// Drop the stored `flags.stonetop.draft` mark (set by createArcanumItem): the card is done.
		async _clearStoredDraft() {
			if (!this.item?.flags?.[ITEM_FLAG_SCOPE]?.draft || !game.items?.get(this.item.id)) return;
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.draft`]: false }, { render: false });
		}

		// A stored draft reopened (after a reload, or a closed window): Finish reopens the editor as
		// a pending draft, so Save & Done finishes it and Cancel discards it, as on the first open.
		async _finishStoredDraft() {
			if (!this._canEditArcanum()) return;
			this._arcanumDraft = true;
			this._editMode     = true;
			await this.render(false);
		}

		// Discard an unsaved draft: confirm, then delete the world Item (which tears down this
		// sheet). Returns true if discarded, false if the author chose to keep editing. A no-op
		// for a non-draft (an existing card's edits are already persisted live). `stored`: a
		// stored draft's Discard button (the view footer), open to anyone who may edit the card.
		async _discardDraft({ stored = false } = {}) {
			if ((stored ? !this._canEditArcanum() : !this._arcanumDraft) || this._discarded) return false;
			const yes = { label: "Discard the arcanum", icon: "fa-trash" };
			// Closing an unsaved draft asks with Discard alone: the question's own X keeps editing, and
			// Enter presses nothing. The stored draft's Discard button is a delete, asked as one.
			const ok = stored
				? await confirmOutcome({
					title:   "Discard arcanum?",
					content: "<p>This arcanum is an unfinished draft. Discard it? This can't be undone.</p>",
					yes,
					no:      { label: "Keep it" },
				})
				: await askWithButtons({
					title:   "Discard arcanum?",
					content: "<p>This arcanum hasn't been saved yet. Discard it? This can't be undone.</p>",
					buttons: [{ key: "yes", ...yes, value: true }],
					defaultKey: false,
				});
			if (!ok) return false;
			// Re-check after the await: the confirm is non-modal, so while it was open the author
			// could have clicked "Save & Done" (which commits the draft and clears _arcanumDraft) —
			// don't then delete the now-owned card and orphan its slug. Also bail if the world Item
			// was deleted out from under us in the meantime.
			if ((!stored && !this._arcanumDraft) || this._discarded || !this.item || !game.items?.get(this.item.id)) return false;
			// Suppress the discard prompt + editor flush on the delete-triggered re-entrant close.
			const onSave = this._arcanumOnSave;
			this._discarded     = true;
			this._arcanumOnSave = null;
			try {
				await this.item.delete();
			} finally {
				// A delete that did not land leaves the card as it was: a held draft's delete is refused
				// and asked about first (hooks/arcana-card-edits.js#onPreDeleteItem), and a "Keep it"
				// there must leave this sheet still flushing its editors and still attaching on Save.
				// A yes re-issues the delete, which closes this sheet as any outside delete does.
				if (game.items?.get(this.item.id)) {
					this._discarded     = false;
					this._arcanumOnSave = onSave;
				}
			}
			return this._discarded;
		}

		async close(options) {
			// If the draft's world Item was already deleted (an external delete triggers close),
			// there's nothing left to discard or flush — just tear the sheet down without prompting.
			const itemGone = !this.item || !game.items?.get(this.item.id);
			// An unsaved draft (created from a character's Create button) offers to discard on
			// close; keeping it aborts the close so the author can finish. Skipped once the card
			// has been saved (no longer a draft) or discarded (torn down by item.delete()).
			if (this._arcanumDraft && !this._discarded && !itemGone) {
				const discarded = await this._discardDraft();
				if (!discarded) return this;   // closed unanswered → don't close
				return this;                   // discarded: item.delete() already closed the sheet
			}
			// Flush any pending rich-editor content before teardown. Skip it when the item was
			// just deleted (nothing to flush, and the update would throw).
			if (this._editMode && !this._discarded && !itemGone) {
				await this._flushRichEditors();
				// A card opened straight into the editor with no pending attach (the console / macro /
				// Create Item path) has always been finished by closing it, its edits being live.
				await this._clearStoredDraft();
			}
			this._dropArcFieldWatch?.();
			this._dropArcFieldWatch = null;
			return super.close(options);
		}

		async getData() {
			const data = await super.getData();
			const flags = this.item.flags?.[ITEM_FLAG_SCOPE] ?? {};
			data.isArcanum = isArcanumData(this.item);

			// This is the only system item sheet registered for the "move" subtype, so
			// the sheet registry resolves it as the default for *every* move item that
			// has no explicit `flags.core.sheetClass` — including plain inventory items
			// (the Setting Overview's Livestock & Beasts links: Dog, Goat, Sheep) and
			// basic/special moves. Those carry no front/back glyph tracks, so render a
			// plain read-only readout instead of an empty Arcanum card.
			//
			// That readout prints the SAME entry a character sheet's gear row does — ◇ load,
			// tags, ○ uses, and the artifact hint / write-up / lead — so a treasure reads whole
			// in the Items sidebar and in the compendium it was dragged out of, not only once
			// somebody is carrying it. Gathering the fields is item-readout.js; concealment for
			// a hidden artifact happens there too, against the viewer, so nothing the ladder is
			// still withholding reaches this template.
			if (!data.isArcanum) {
				const simple = buildItemReadout(this.item, { viewerIsGM: !!game.user?.isGM });
				// The item's own art heads the card, as an arcanum's icon does. A stock
				// placeholder counts as none (isDefaultImg), so an un-illustrated item gets the
				// plain card it had rather than a bordered panel of Foundry's bag glyph.
				simple.img = isDefaultImg(this.item.img) ? null : this.item.img;
				// Both rich fields go through enrichHTML so the links the Book II write-ups carry
				// (data/treasure-catalog.js), and any a GM typed, resolve.
				[simple.description, simple.artifact.lore] = await Promise.all([
					enrichHTML(simple.description),
					enrichHTML(simple.artifact.lore),
				]);
				data.simple = simple;
				return data;
			}

			// Edit mode: hand the template raw values (+ enriched copies for the rich
			// editors) and the live validation status.
			if (this._editMode && this._canEditArcanum()) {
				data.editMode   = true;
				// Left-rail sections. The active one is preserved on `this._activeArcSection`
				// so a structural re-render re-opens the same section (the template hides the
				// others via `active.key`).
				const activeIdx = Math.max(0, ARC_SECTIONS.findIndex(s => s.key === this._activeArcSection));
				data.sections     = ARC_SECTIONS.map((s, i) => ({ ...s, index: i + 1, selected: i === activeIdx }));
				data.sectionCount = ARC_SECTIONS.length;
				data.active       = { ...ARC_SECTIONS[activeIdx], index: activeIdx + 1 };
				data.edit       = await this._buildEditContext(flags);
				// Lock the slug once a character holds the card — changing it would orphan
				// their saved marks and break the owned-slug link (the card would vanish). The
				// option slugs lock with it (ruling A15): each keys a holder's unlock count. The
				// warning names who holds it, so the author knows whose marks an edit would move.
				const holders = arcanumHolders(flags.slug);
				data.edit.slugLocked  = holders.length > 0;
				data.edit.holderNames = joinNames(holders.map(actor => actor.name));
				// A pending draft gets a Cancel (discard) button and a "Save & Done" primary;
				// an existing card's re-edit only gets a plain "Done" (its edits persist live).
				data.edit.isDraft    = !!this._arcanumDraft;
				data.statOptions = STAT_OPTIONS;
				data.glyphs     = GLYPH_INSERTS;
				data.validation = validateArcanumFlags(flags);
				return data;
			}

			// View mode: deep-clone before transforming so we never mutate live flags.
			const front = foundry.utils.deepClone(flags.front ?? {});
			const back  = foundry.utils.deepClone(flags.back ?? {});
			if (front.description)         front.description         = centerArcanumTracks(front.description);
			if (front.unlock?.description) front.unlock.description  = centerArcanumTracks(front.unlock.description);
			if (back.description)          back.description          = centerArcanumTracks(back.description);
			data.front = front;
			data.slug = flags.slug ?? "";
			// The back is gated per viewer (ruling A3): a player reads it here only once their own
			// character has it (revealed, or identified and unlocked), when the table's peek switch
			// is on, or on a card they authored. Withheld whole, title included, so nothing of it
			// reaches the page; the template prints a line saying so instead.
			const hasBack = !!(back.title || hasText(back.description) || back.move);
			// A condensed move that only retells the back would print the card's text twice
			// (condensedMoveRetold, tests/data/arcana-moves.test.js). This view has no handle to
			// roll it by, so it simply goes.
			if (back.move && condensedMoveRetold(back.move, flags.back?.description)) back.move = null;
			const mayReadBack = !hasBack || await viewerMaySeeArcanumBack(flags.slug, { itemIsOwner: !!this.item.isOwner });
			data.back       = mayReadBack ? back : {};
			data.backHidden = !mayReadBack;
			// The GM's own notes (the Inspire wizard's rolls, Book II p.507 "that's all for you"):
			// to a GM only, never a player, whoever authored the card.
			const viewerIsGM = !!game.user?.isGM;
			data.gmNotes = viewerIsGM && hasText(flags.gmNotes) ? await enrichHTML(flags.gmNotes) : "";
			// An unfinished draft (a reload or a closed window mid-edit): say so, and offer the
			// author Finish / Discard. Shown to everyone who can open it; only an editor gets the buttons.
			data.draft = { isDraft: !!flags.draft, canFinish: this._canEditArcanum() };
			// Card art resolved by the shared helper: shipped majors use their registered icon,
			// homebrew majors fall back to author-chosen art (a stock placeholder counts as none),
			// minor arcana have none. Keeps this in lockstep with the character-sheet snapshot.
			data.arcanaImg = arcanumCardImg({ slug: flags.slug, major: flags.major, img: this.item.img });
			return data;
		}

		async _buildEditContext(flags) {
			const front  = flags.front ?? {};
			const back   = flags.back ?? {};
			const unlock = front.unlock ?? {};

			const itemForForm = it => {
				const base = it ?? defaultArcanumItemLine();
				return { ...base, inventoryColumnValue: base.inventoryColumn ?? "" };
			};
			const resourceForForm = r => {
				const base = r ?? defaultResourceDef();
				return {
					title:        base.title ?? "",
					max:          base.max ?? null,
					maxStat:      base.maxStat ?? null,
					maxStatValue: base.maxStat ?? "",
					labelsText:   circleLabelsToLines(base.labels),
				};
			};

			// Enrich the four rich-text fields in parallel — they're independent and each
			// enrichHTML resolves @UUID links asynchronously, and this runs on every
			// structural-edit re-render (toggling major, adding a mystery, etc.).
			// The GM notes field is a GM's alone, as on the card (getData): a player given the card to
			// finish writing gets no field, so neither reads nor overwrites what the GM rolled there.
			const showGmNotes = !!game.user?.isGM;
			const [frontEnriched, unlockEnriched, backEnriched, moveEnriched, gmNotesEnriched] = await Promise.all([
				enrichHTML(front.description ?? ""),
				enrichHTML(unlock.description ?? ""),
				enrichHTML(back.description ?? ""),
				enrichHTML(back.move?.description ?? ""),
				showGmNotes ? enrichHTML(flags.gmNotes ?? "") : "",
			]);
			return {
				name:   this.item.name ?? "",
				major:  !!flags.major,
				img:    isDefaultImg(this.item.img) ? null : this.item.img,
				showGmNotes,
				gmNotes:         showGmNotes ? flags.gmNotes ?? "" : "",
				gmNotesEnriched,
				front: {
					title:               front.title ?? "",
					description:         front.description ?? "",
					descriptionEnriched: frontEnriched,
					hasItem:             !!front.item,
					item:                itemForForm(front.item),
					unlock: {
						description:         unlock.description ?? "",
						descriptionEnriched: unlockEnriched,
						requirements: (unlock.requirements ?? []).map(r => ({
							type:        r.type,
							isOption:    r.type === "option",
							isText:      r.type === "text",
							slug:        r.slug ?? "",
							description: r.description ?? "",
							content:     r.content ?? "",
							max:         r.max ?? 1,
						})),
					},
				},
				back: {
					title:               back.title ?? "",
					description:         back.description ?? "",
					descriptionEnriched: backEnriched,
					hasItem:             !!back.item,
					item:                itemForForm(back.item),
					hasItemResource:     !!back.item?.resource,
					itemResource:        resourceForForm(back.item?.resource),
					hasResource:         !!back.resource,
					resource:            resourceForForm(back.resource),
					hasMove:             !!back.move,
					move: {
						name:                back.move?.name ?? "",
						rollTypeValue:       String(back.move?.rollType ?? "").toLowerCase(),
						description:         back.move?.description ?? "",
						descriptionEnriched: moveEnriched,
					},
				},
				summonFollowers: (flags.summon?.followers ?? []).map(f => ({
					name:       f.name ?? "",
					pronoun:    f.pronoun ?? "",
					typeLabel:  f.typeLabel ?? "",
					tags:       Array.isArray(f.tags) ? f.tags.join(", ") : (f.tags ?? ""),
					hp:         f.hp ?? 0,
					armor:      f.armor ?? "",
					damage:     f.damage ?? "",
					instinct:   f.instinct ?? "",
					moves:      f.moves ?? "",
					cost:       f.cost ?? "",
					loyalty:    f.loyalty ?? 0,
					notes:      f.notes ?? "",
					repeatable: !!f.repeatable,
				})),
			};
		}

		activateListeners(html) {
			super.activateListeners(html);
			const root = html?.[0] ?? html;
			if (!root) return;

			if (this._editMode && this._canEditArcanum()) {
				root.addEventListener("change", ev => this._onEditChange(ev));
				root.addEventListener("click",  ev => this._onEditClick(ev));
				// Editors the author has typed in this render: their blank value is a real clear,
				// not an un-activated read (see _collectEditorUpdates).
				this._editedRich = new WeakSet();
				root.addEventListener("input", ev => {
					const pm = ev.target.closest?.("prose-mirror[data-arc-field]");
					if (pm) this._editedRich.add(pm);
				}, true);
				// Insert glyph runs on mousedown so the focused editor keeps focus.
				root.querySelectorAll(".stonetop-arc-glyph").forEach(btn =>
					btn.addEventListener("mousedown", ev => { ev.preventDefault(); this._insertGlyph(btn.dataset.glyph); }));
				// Redraw the toolbar's own ◇ ○ □ ▶ as the same styled glyphs the cards paint, so a
				// button shows what it will actually put on the card rather than the fallback-font
				// character. Done here rather than via wrapGlyphTextContainers: that list is for
				// containers of *authored* text, and this is the editor's own chrome. Display-only —
				// what gets inserted is read from `data-glyph`, never from the button's text.
				root.querySelectorAll(GLYPH_CHROME).forEach(el => wrapStonetopGlyphsInEl(el));
				// Every text field on the sheet holds prose, and some of it runs long: fit each
				// one to what it holds, and leave the drag handle for the author to overrule that.
				// Only the open section can be measured — the rail refits the rest as it shows them.
				this._dropArcFieldWatch?.();
				this._dropArcFieldWatch = wireGrowableFields(
					root, { heights: this._arcFieldHeights, keyOf: arcFieldKey });
				// Hide "Next" if the rail opens on the last section.
				this._syncArcNext(root);
				// Seat the rail width once per edit session (covers a freshly-created draft that
				// opens straight into edit mode, where _toggleEditMode never ran). setPosition is
				// safe here — activateListeners runs after the element exists.
				if (!this._editSizeApplied) {
					this._editSizeApplied = true;
					this.setPosition({ width: ARC_EDIT_WIDTH, height: "auto" });
				}
				return;
			}

			// View mode. Give "Value N" mentions the shared hover tooltip the journals and
			// actor sheets show, and render inline glyphs (◇ □ ○ ▶) as SVG like the
			// character sheet's arcana cards. Self-gated by setting.
			markValueTooltips(root);
			markDebilityTooltips(root);
			wrapGlyphTextContainers(root);
			// A card's prose links into the GM's journals, and a player may be reading this.
			applyTooltipsThenRestrict(root);
			applyGearTermTooltips(root.querySelectorAll(".stonetop-item-tags, .stonetop-inv-artifact-lore"));
			// A stored draft's Finish / Discard (the view template's draft footer).
			root.querySelector(".stonetop-arc-draft-finish")?.addEventListener("click", ev => {
				ev.preventDefault();
				this._finishStoredDraft();
			});
			root.querySelector(".stonetop-arc-draft-discard")?.addEventListener("click", ev => {
				ev.preventDefault();
				this._discardDraft({ stored: true });
			});
		}

		// ── Edit dispatch ─────────────────────────────────────────────────────────

		async _onEditChange(ev) {
			const t = ev.target;

			// Requirement type select restructures the row (option ↔ text fields differ).
			if (t.classList?.contains("stonetop-arc-req-type")) {
				await this._flushRichEditors();
				return this._rebuildRequirements({ render: true });
			}
			// Any other requirement input → rebuild the array silently (DOM already correct).
			if (t.closest(".stonetop-arc-req-row")) return this._rebuildRequirements({ render: false });

			// Follower field → rebuild the followers array silently.
			if (t.closest(".stonetop-arc-foll-row")) return this._rebuildSummon({ render: false });

			// Presence toggles add/remove a sub-object → restructure.
			const toggle = t.closest("[data-arc-toggle]");
			if (toggle) return this._onToggle(toggle.dataset.arcToggle, toggle.checked, toggle);

			// Generic scalar / select field. Rich (prose-mirror) content is intentionally NOT
			// saved here — it's flushed on Done/close/toggle/append (every path before a
			// re-render or exit). Saving on the per-change event lets a prose-mirror's stale
			// teardown `change` (fired when a re-render replaces it) clobber freshly-saved content.
			const fieldEl = t.closest("[data-arc-field]");
			if (!fieldEl || fieldEl.tagName === "PROSE-MIRROR") return;
			const path = fieldEl.dataset.arcField;
			let value;
			if (fieldEl.matches?.('input[type="checkbox"]')) {
				value = fieldEl.checked;
			} else if (fieldEl.dataset.arcType === "number") {
				value = fieldEl.value === "" ? null : Number(fieldEl.value);
				if (Number.isNaN(value)) value = null;
			} else if (fieldEl.dataset.arcType === "lines") {
				value = circleLabelsFromLines(fieldEl.value);
			} else {
				value = fieldEl.value;
			}
			if (value === "" && (path.endsWith(".maxStat") || path.endsWith(".inventoryColumn") || path.endsWith(".rollType"))) value = null;

			// Toggling major shows/hides the major-tools UI, so it needs a re-render.
			if (path.endsWith(".major")) {
				await this._flushRichEditors();
				return this.item.update({ [path]: value });
			}
			await this.item.update({ [path]: value, ...this._pairedNameUpdate(path, value) }, { render: false });
		}

		/**
		 * The card has two names: the Item's (the sidebar, the drop toast) and the front's title
		 * (the sheets, the timeline, chat, the browser). While they are the same, renaming either
		 * renames both, so a rename can't leave the card called two things (HB-13). Once the author
		 * has made them differ on purpose, each is left alone. The other field's input is updated
		 * in place too, since this save doesn't re-render.
		 */
		_pairedNameUpdate(path, value) {
			const titlePath = `flags.${ITEM_FLAG_SCOPE}.front.title`;
			const other = path === "name" ? titlePath : path === titlePath ? "name" : null;
			if (!other || typeof value !== "string") return {};
			const name  = this.item.name ?? "";
			const title = this._flags().front?.title ?? "";
			if (name !== title) return {};
			const input = this.element?.[0]?.querySelector?.(`input[data-arc-field="${other}"]`);
			if (input) input.value = value;
			return { [other]: value };
		}

		_onEditClick(ev) {
			// Left-rail section switch + "Next" walk — purely client-side (no re-render), so
			// the prose-mirror editors and any unsaved field values are preserved.
			const tab = ev.target.closest(".stonetop-arc-tab");
			if (tab) { ev.preventDefault(); return this._selectArcSection(tab.dataset.arcTab); }
			const next = ev.target.closest(".stonetop-arc-next");
			if (next) { ev.preventDefault(); return this._selectNextArcSection(); }

			// Footer actions: Save & Done finishes the card (flush + attach draft + preview);
			// Cancel discards an unsaved draft.
			const save = ev.target.closest(".stonetop-arc-save");
			if (save) { ev.preventDefault(); return this._toggleEditMode(); }
			const cancel = ev.target.closest(".stonetop-arc-cancel");
			if (cancel) { ev.preventDefault(); return this._discardDraft(); }
			const add = ev.target.closest(".stonetop-arc-req-add");
			if (add) { ev.preventDefault(); return this._addRequirement(add.dataset.reqType || "option"); }
			const rem = ev.target.closest(".stonetop-arc-req-remove");
			if (rem) {
				ev.preventDefault();
				return this._removeRequirement(Number(rem.closest(".stonetop-arc-req-row")?.dataset?.reqIndex));
			}
			// Major-mode authoring helpers.
			const art = ev.target.closest(".stonetop-arc-pick-art");
			if (art) { ev.preventDefault(); return this._onPickArt(); }
			const track = ev.target.closest(".stonetop-arc-marktrack");
			if (track) { ev.preventDefault(); return this._appendToField(`flags.${ITEM_FLAG_SCOPE}.front.unlock.description`, markTrackHtml(track.dataset.marks)); }
			// A mystery goes into the back's Moves section and a consequence into its Consequences
			// list, each made the first time (arcanum-edit.js), so the parsers read them as the
			// shipped majors' are read: clickable mysteries, the ladder, the curse badge (HB-2).
			const myst = ev.target.closest(".stonetop-arc-add-mystery");
			if (myst) { ev.preventDefault(); return this._insertBackBoxes(html => insertMystery(html)); }
			const cons = ev.target.closest(".stonetop-arc-add-consequence");
			if (cons) { ev.preventDefault(); return this._insertBackBoxes(html => insertConsequence(html, cons.dataset.weight)); }
			// Manifested-follower list.
			const fadd = ev.target.closest(".stonetop-arc-foll-add");
			if (fadd) { ev.preventDefault(); return this._addFollower(); }
			const frem = ev.target.closest(".stonetop-arc-foll-remove");
			if (frem) {
				ev.preventDefault();
				return this._removeFollower(Number(frem.closest(".stonetop-arc-foll-row")?.dataset?.follIndex));
			}
		}

		// ── Section rail ────────────────────────────────────────────────────────────

		// Show one editor section and light its rail entry, updating the banner — all DOM,
		// no re-render, so prose-mirror editors and unsaved field edits survive the switch.
		_selectArcSection(key) {
			const index = ARC_SECTIONS.findIndex(s => s.key === key);
			if (index < 0) return;
			this._activeArcSection = key;
			const root = this.element?.[0];
			if (!root) return;
			const active = ARC_SECTIONS[index];

			applyGuideRail(root, {
				key, dataKey: "arcTab",
				tabSelector: ".stonetop-arc-tab",
				sectionSelector: ".stonetop-arc-section",
				iconSelector: ".stonetop-arc-banner-icon",
				icon: active.icon,
				iconExtraClass: "stonetop-arc-banner-icon",
				mainSelector: ".stonetop-arc-main",
			});

			const title = root.querySelector(".stonetop-arc-banner-title");
			if (title) title.textContent = active.title;
			const sub = root.querySelector(".stonetop-arc-banner-sub");
			if (sub) sub.textContent = active.sub;
			const count = root.querySelector(".stonetop-arc-banner-count");
			if (count) count.textContent = `${index + 1} / ${ARC_SECTIONS.length}`;

			// The glyph bar sits outside the sections (sticky, so it stays reachable while a
			// long description scrolls), so its visibility follows the section by hand.
			const glyphbar = root.querySelector(".stonetop-arc-glyphbar");
			if (glyphbar) glyphbar.hidden = !active.rich;

			// A field in a hidden section measures nothing, so it was still sitting at its floor
			// while its section was away. Now that this one is up, fit its fields to their text.
			// THIS section only: the other three are hidden again, so re-measuring them is a rect
			// read per field to arrive at the height they already have.
			refitGrowableFields(root.querySelector(`.stonetop-arc-section[data-arc-tab="${key}"]`));

			this._syncArcNext(root);
		}

		// "Next" walks the rail one section at a time (same client-side switch).
		_selectNextArcSection() {
			const next = ARC_SECTIONS[ARC_SECTIONS.findIndex(s => s.key === this._activeArcSection) + 1];
			if (next) this._selectArcSection(next.key);
		}

		// Hide "Next" once the last section is active (nothing left to advance to).
		_syncArcNext(root) {
			const btn = root?.querySelector(".stonetop-arc-next");
			if (btn) btn.hidden = ARC_SECTIONS.findIndex(s => s.key === this._activeArcSection) >= ARC_SECTIONS.length - 1;
		}

		// Append a guided HTML snippet to a rich field, then re-render to show it. Does it in a
		// SINGLE update that also flushes the other live editors (so unsaved edits survive the
		// re-render) — a flush-then-append pair of rapid updates drops the second write.
		async _appendToField(path, snippet) {
			return this._editField(path, base => `${base}${snippet}`);
		}

		// The same single update, for a snippet that goes somewhere other than the end: `edit`
		// gets the field's live value (unsaved typing included) and returns the new one.
		/**
		 * Set new □ into the back (`insert` answers arcanum-edit.js's `{html, at, by}`), then move every
		 * holder's back marks from `at` on along with their boxes, so a Consequence a player marked
		 * stays marked. Nothing moves when the edit did not land (a click while one is saving).
		 */
		async _insertBackBoxes(insert) {
			let placed = null;
			await this._editField(`flags.${ITEM_FLAG_SCOPE}.back.description`, html => {
				placed = insert(html);
				return placed.html;
			});
			if (placed?.by > 0) await shiftHolderBackMarks(this.item, placed.at, placed.by);
		}

		async _editField(path, edit) {
			if (this._appending) return;
			this._appending = true;
			try {
				const updates = this._collectEditorUpdates();
				const base = (path in updates) ? updates[path] : (foundry.utils.getProperty(this.item, path) ?? "");
				updates[path] = edit(base);
				await this.item.update(updates);
			} finally {
				this._appending = false;
			}
		}

		// Map of flag-path → live editor value for every rich editor whose content changed,
		// skipping empty reads from editors the author hasn't typed in (an un-activated editor
		// reads blank, which would clobber stored content). A blank from an edited one is a clear.
		_collectEditorUpdates() {
			const root = this.element?.[0];
			const updates = {};
			root?.querySelectorAll("prose-mirror[data-arc-field]").forEach(pm => {
				const path = pm.dataset.arcField;
				if (!path) return;
				const val    = pm.value ?? "";
				const stored = foundry.utils.getProperty(this.item, path) ?? "";
				if (!hasText(val) && hasText(stored) && !this._editedRich?.has(pm)) return;
				if (val !== stored) updates[path] = val;
			});
			return updates;
		}

		_onPickArt() {
			const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
			new FP({
				type: "image",
				current: this.item.img,
				callback: path => this.item.update({ img: path }),
			}).render(true);
		}

		async _insertGlyph(text) {
			if (!text) return;
			// Resolve the focused rich field, scoped to THIS sheet's editors so a glyph never
			// lands in some other app's editor that happens to hold focus.
			const root = this.element?.[0];
			const pm   = document.activeElement?.closest?.("prose-mirror[data-arc-field]");
			if (!pm || (root && !root.contains(pm))) {
				ui.notifications?.info("Click into a description, then insert the track.");
				return;
			}
			// Insert at the caret. execCommand still works inside ProseMirror's contenteditable
			// in current Chromium (its DOM observer syncs the mutation the same way it syncs
			// typing), but it's deprecated — if the platform no longer supports it, fall back to
			// appending the run to the field's stored value so the glyph never silently vanishes.
			const inserted = document.execCommand("insertText", false, text);
			if (!inserted) await this._appendToField(pm.dataset.arcField, text);
		}

		_flags() { return this.item.flags?.[ITEM_FLAG_SCOPE] ?? {}; }

		// Persist any unsaved rich-editor content (e.g. before a re-render or on close) without
		// re-rendering. An un-activated ProseMirror can report an empty value; _collectEditorUpdates
		// only lets a blank through from an editor the author has typed in, so a deliberate clear
		// saves and an untouched editor never clobbers stored content.
		async _flushRichEditors() {
			const updates = this._collectEditorUpdates();
			if (Object.keys(updates).length) await this.item.update(updates, { render: false });
		}

		_defaultForToggle(which) {
			if (which.endsWith(".resource")) return defaultResourceDef();
			if (which.endsWith(".move"))     return defaultBackMove();
			return defaultArcanumItemLine();
		}

		// `box`: the presence checkbox, ticked again when the author keeps what unticking would
		// throw away (no update means no re-render to put it back).
		async _onToggle(which, on, box = null) {
			await this._flushRichEditors();
			if (!on && !(await this._confirmToggleOff(which))) {
				if (box) box.checked = true;
				return;
			}
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.${which}`]: on ? this._defaultForToggle(which) : null });
		}

		// Unticking a presence box nulls its whole sub-object, so ask first when the author has put
		// anything in it. One still at the blank defaults ticking made just goes.
		async _confirmToggleOff(which) {
			const value = which.split(".").reduce((node, key) => node?.[key], this._flags());
			if (!toggleHasContent(value, this._defaultForToggle(which))) return true;
			const loss = TOGGLE_LOSSES[which] ?? { noun: "This section", name: "name", what: "everything in it", yes: "Remove it" };
			const named = String(value?.[loss.name] ?? "").trim();
			const what = which === "back.item" && toggleHasContent(value.resource, defaultResourceDef())
				? "its name, weight, tag line and resource track"
				: loss.what;
			return !!(await confirmOutcome({
				title:   `${loss.yes}?`,
				content: `<p>${loss.noun}${named ? ` <strong>${escHtml(named)}</strong>` : ""} goes, with ${what}.</p>
					<p>Ticking the box again starts it blank.</p>`,
				yes: { label: loss.yes, icon: "fa-trash", className: "stonetop-dialog-btn--danger" },
				no:  { label: "Keep it" },
			}));
		}

		async _addRequirement(type) {
			await this._flushRichEditors();
			const reqs  = [...(this._flags().front?.unlock?.requirements ?? [])];
			const taken = new Set(reqs.filter(r => r.type === "option").map(r => r.slug));
			const slug  = type === "option" ? nextOptionSlug(taken) : "";
			reqs.push(newUnlockRequirement(type, slug));
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.front.unlock.requirements`]: reqs });
		}

		async _removeRequirement(index) {
			if (Number.isNaN(index)) return;
			await this._flushRichEditors();
			const reqs = [...(this._flags().front?.unlock?.requirements ?? [])];
			reqs.splice(index, 1);
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.front.unlock.requirements`]: reqs });
		}

		_rebuildRequirements({ render = false } = {}) {
			const root = this.element?.[0];
			if (!root) return;
			const taken = new Set();
			const stored = this._flags().front?.unlock?.requirements ?? [];
			const reqs = [...root.querySelectorAll(".stonetop-arc-req-row")].map((row, index) => {
				// Over the STORED row, so what the form has no field for (an option's `path`) survives
				// an edit, and switching Option/Text keeps the other kind's words on the row for a
				// switch back. Every reader branches on `type`, so the idle kind's fields are inert.
				const now = { ...(stored[Number(row.dataset.reqIndex ?? index)] ?? {}) };
				// Read off the row's inputs where it shows them, off the stored row where it doesn't.
				for (const prop of ["content", "description", "slug", "max"]) {
					const value = row.querySelector(`[data-req-prop="${prop}"]`)?.value;
					if (value != null) now[prop] = value;
				}
				const toMax = raw => (raw ? Math.max(1, Number(raw) || 1) : 1);
				const type = row.querySelector('[data-req-prop="type"]')?.value ?? "option";
				if (type === "text") {
					return { ...now, type: "text", content: now.content ?? "", ...(now.max != null ? { max: toMax(now.max) } : {}) };
				}
				const description = now.description ?? "";
				const slug = ensureOptionSlug(now.slug ?? "", description, taken);
				taken.add(slug);
				return { ...now, type: "option", slug, description, max: toMax(now.max) };
			});
			return this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.front.unlock.requirements`]: reqs }, { render });
		}

		// ── Manifested followers (data-driven summons) ──────────────────────────────

		async _addFollower() {
			await this._flushRichEditors();
			// Its identity from the start: the summoned follower card is matched back to this row by
			// `sourceUuid`, so renaming the row later must not change it (or Add would offer a twin).
			const follower = { ...defaultFollower(), sourceUuid: `${this._flags().slug ?? ""}:${foundry.utils.randomID(8)}` };
			const followers = [...(this._flags().summon?.followers ?? []), follower];
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.summon.followers`]: followers });
		}

		async _removeFollower(index) {
			if (Number.isNaN(index)) return;
			await this._flushRichEditors();
			const followers = [...(this._flags().summon?.followers ?? [])];
			followers.splice(index, 1);
			await this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.summon.followers`]: followers });
		}

		_rebuildSummon({ render = false } = {}) {
			const root = this.element?.[0];
			if (!root) return;
			const num = el => { const x = el?.value; return x === "" || x == null ? 0 : (Number(x) || 0); };
			const stored = this._flags().summon?.followers ?? [];
			const slug   = this._flags().slug ?? "";
			const followers = [...root.querySelectorAll(".stonetop-arc-foll-row")].map((row, index) => {
				const v = p => row.querySelector(`[data-foll-prop="${p}"]`)?.value ?? "";
				// Over the STORED follower, so what the form has no field for (choices, askName,
				// portraitIcon, viaCallUp, exceptional, a hand-set sourceUuid) survives an edit.
				const was = stored[Number(row.dataset.follIndex ?? index)] ?? {};
				// Stamped once: the id a summoned card was matched by before this field existed was
				// derived from the name (arcana-summons.js#arcanaSummonFollowers), so keep that one,
				// then never derive it again, and a rename no longer re-enables "Add as follower".
				const named = String(was.name ?? "").trim() || v("name").trim();
				const sourceUuid = was.sourceUuid || (named ? followerSourceUuid(slug, named) : undefined);
				return {
					...was,
					...(sourceUuid ? { sourceUuid } : {}),
					name:       v("name"),
					pronoun:    v("pronoun"),
					typeLabel:  v("typeLabel"),
					tags:       v("tags"),
					hp:         num(row.querySelector('[data-foll-prop="hp"]')),
					armor:      v("armor"),
					damage:     v("damage"),
					instinct:   v("instinct"),
					moves:      v("moves"),
					cost:       v("cost"),
					loyalty:    num(row.querySelector('[data-foll-prop="loyalty"]')),
					notes:      v("notes"),
					repeatable: row.querySelector('[data-foll-prop="repeatable"]')?.checked || false,
				};
			});
			return this.item.update({ [`flags.${ITEM_FLAG_SCOPE}.summon.followers`]: followers }, { render });
		}
	};
}
