import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { normalizeRollType } from "../utils/roll-types.js";
import { customMoveDescriptionToPlainText } from "../utils/custom-move-text.js";
import {
	createLoveLetter, updateLoveLetter, sendLoveLetter, isDraftLoveLetter,
	loveLetterRecipientOptions, loveLetterRollOptions, LOVE_LETTER_ROLL_TYPES,
} from "../actors/character/love-letters.js";
import { docOrNewKey } from "../utils/window-restore.js";
import { onePress } from "../utils/one-press.js";
import { readFormFields, trackFormFields, writeFormFields } from "./authoring-restore.js";
import { LOVE_LETTER_RESTORE_KIND } from "./love-letter-restore.js";
import { campaignActors } from "../tutorial/practice.js";

/** The form fields a reload carries back, by `name`. */
const FORM_FIELDS = [
	"recipient", "name", "description", "rollType", "resultStyle", "success", "partial", "failure",
	"options", "pickSuccess", "pickPartial", "pickFailure", "listSuccess", "listPartial", "listFailure",
	"markXp", "signed",
];
/** Those of them that are written, not picked: the work a letter copied in over them would lose. */
const WRITTEN_FIELDS = [
	"name", "description", "success", "partial", "failure", "options", "listSuccess", "listPartial", "listFailure", "signed",
];

/**
 * A letter as the form's own fields hold it, by field name (all of FORM_FIELDS but who it is for):
 * what the template draws a letter with, and what a letter copied into the open window is written
 * as (`_fillLetter`). With no letter, the blank form.
 *
 * A letter is authored in one of two result styles, and reads back in whichever it was saved with.
 * List style is prose's superset (a pool, pick counts, and optional words per result), so the shared
 * pick-list POOL (pickOptions) decides it first. Pick counts alone do NOT: the pre-rename dialog
 * showed a "Pick N" box beside every prose tier, so a legacy prose letter can carry a stray non-zero
 * pick alongside real prose, and it stays prose. Only bare pick counts (no pool, no prose) read as
 * list. Each result's words are the same in both panels: only the chosen style's are saved.
 */
function letterFieldValues(source) {
	const sys = source?.system ?? {};
	const rollType = normalizeRollType(sys.rollType);
	const mr = sys.moveResults ?? {};
	const options = Array.isArray(sys.pickOptions) ? sys.pickOptions.filter(Boolean) : [];
	const words = tier => mr[tier]?.value ?? "";
	const pick = tier => String(mr[tier]?.pick || "");
	const hasProse = !!(words("success") || words("partial") || words("failure"));
	const hasPicks = !!(pick("success") || pick("partial") || pick("failure"));
	return {
		name: source?.name ?? "",
		description: customMoveDescriptionToPlainText(sys.description),
		// A roll the select does not offer reads as no roll, which is what the select would show for it.
		rollType: LOVE_LETTER_ROLL_TYPES.includes(rollType) ? rollType : "",
		resultStyle: options.length > 0 ? "list" : (hasProse ? "prose" : (hasPicks ? "list" : "prose")),
		success: words("success"), partial: words("partial"), failure: words("failure"),
		// The shared "choose from this list" pool, one option per line for the textarea.
		options: options.join("\n"),
		pickSuccess: pick("success"), pickPartial: pick("partial"), pickFailure: pick("failure"),
		listSuccess: words("success"), listPartial: words("partial"), listFailure: words("failure"),
		// A miss marks XP by default (checkbox checked); a letter reflects whatever the GM last saved.
		markXp: source ? !sys.noXpOnMiss : true,
		signed: sys.signed ?? "",
	};
}

/**
 * GM authoring dialog for a love letter (Book I, p.568) — a single-use move addressed to
 * one PC. Launched from the "Write a Love Letter" hotbar macro (create mode: pick the
 * recipient) or from the pencil on a letter's card (edit mode: recipient is fixed). On
 * save it writes an embedded `move` item onto the recipient character; the shaping of that
 * document lives in love-letters.js so this dialog only gathers raw input.
 *
 * The window is the letter and nothing else. A letter can be saved as a draft: it goes onto the
 * recipient's sheet unsent, where only the GM sees it, and the window stays open on it, offering
 * Send beside Save as draft. The letters already written, drafts and sent, are listed on the GM
 * Toolkit's Prep tab (its Love letters view, gm-letters-tab.js), where a draft opens back in here.
 *
 * A new letter can be filled in from one that exists, the book's examples or the GM's own
 * (actors/character/love-letter-start.js), and changed from there.
 *
 * A reload brings the window back with the letter as typed, sent or not (love-letter-restore.js):
 * what is typed lives only in the form until a save, so the form is copied as it changes.
 */
export class LoveLetterDialog extends StonetopDialog {
	/**
	 * @param {object}   [opts]
	 * @param {Item}     [opts.item]    - existing love letter to edit; null = create
	 * @param {Actor}    [opts.actor]   - the recipient (edit mode); ignored in create mode
	 * @param {Function} [opts.onSaved] - called after a successful save
	 * @param {string}   [opts.letterId] - a reload's: the id a new letter's window was saved under
	 */
	constructor({ item = null, actor = null, onSaved = null, letterId = null } = {}, options = {}) {
		super(options);
		this._item = item;
		this._actor = actor ?? item?.parent ?? null;
		this._onSaved = onSaved;
		// Keeps a new letter's window apart from any other new one for a reload (`restoreKey`).
		this._letterId = letterId || foundry.utils.randomID(8);
		// The form as last typed, by field name; copied on every input, so a reload has it.
		this._liveFields = null;
		// A reload's copy of the form, written over the drawn one once (activateListeners).
		this._restoredFields = null;
	}

	// ---- Reload --------------------------------------------------------------------------
	// utils/window-restore.js reopens this window after a reload (love-letter-restore.js) with the
	// form as it was typed.

	/** What a reload saves this window under: the letter's uuid once saved, else this window's id. */
	get restoreKey() {
		return docOrNewKey(LOVE_LETTER_RESTORE_KIND, this._item, this._letterId);
	}

	/** The copy of the form, never the form itself: a window mid-close would read back blank. */
	get restoreView() {
		return this._liveFields ? { form: this._liveFields } : null;
	}

	/** Keep only the known fields, each as a string or (Mark XP) a boolean. */
	_takeRestoredView(view) {
		const form = view?.form;
		if (!form || typeof form !== "object" || Array.isArray(form)) return;
		const kept = {};
		for (const key of FORM_FIELDS) {
			const v = form[key];
			if (key === "markXp" ? typeof v === "boolean" : typeof v === "string") kept[key] = v;
		}
		if (Object.keys(kept).length) this._restoredFields = this._liveFields = kept;
	}

	/** Copy the form's fields as they stand now (authoring-restore.js#readFormFields, the known ones only). */
	_readFormCopy(root) {
		const all = readFormFields(root);
		return Object.fromEntries(FORM_FIELDS.filter(key => Object.hasOwn(all, key)).map(key => [key, all[key]]));
	}

	/**
	 * Open the writing window on an existing letter, or bring the one already open on it to the
	 * front. Two windows on one draft would each Save over the other's work, and the letter has two
	 * doors (the sheet's pencil and the GM Toolkit's Love letters view).
	 *
	 * The open window is brought forward as it stands, never redrawn: a render refills the form from
	 * the saved letter, over whatever was typed and not yet saved. Guarded by
	 * tests/dialogs/love-letter-drafts.test.js, "opening a letter whose window is already open".
	 */
	static edit({ item, actor = null, onSaved = null } = {}) {
		const open = Object.values(ui.windows ?? {}).find(w => w instanceof LoveLetterDialog && w.rendered && w._item && w._item === item);
		if (open) {
			if (onSaved) open._onSaved = onSaved;
			// bringToTop restacks but leaves a minimized window minimized, so restore it first.
			if (open._minimized) open.maximize?.();
			open.bringToTop?.();
			return open;
		}
		return new LoveLetterDialog({ item, actor, onSaved }).render(true);
	}

	// Convenience entry point for the hotbar macro / console: game.stonetop.openLoveLetter().
	static open() {
		if (!game.user?.isGM) {
			return void ui.notifications.warn(game.i18n.localize("stonetop.character.moves.loveLetter.gmOnly"));
		}
		if (!campaignActors("character").length) {
			return void ui.notifications.warn(game.i18n.localize("stonetop.character.moves.loveLetter.noRecipients"));
		}
		return new LoveLetterDialog().render(true);
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			template: "systems/stonetop-pwd/templates/dialogs/love-letter.hbs",
			width: 520,
			// A fixed height, as the Custom Move window has, so the Send / Save as draft / Cancel
			// footer stays pinned in view; the letter's column scrolls when it runs long.
			height: 640,
			resizable: true,
			classes: ["stonetop", "stonetop-love-letter-dialog"],
			// Keep the reader's place in the letter across a re-render (a draft just saved).
			scrollY: [".stonetop-love-letter-main"],
		});
	}

	get title() {
		const key = !this._item ? "createTitle" : (this._isDraft() ? "draftTitle" : "editTitle");
		return game.i18n.localize(`stonetop.character.moves.loveLetter.${key}`);
	}

	// Is the letter in this window an unsent draft? (A blank window is not.)
	_isDraft() {
		return !!this._item && isDraftLoveLetter(this._item);
	}

	getData() {
		const drawn = letterFieldValues(this._item);
		const isDraft = this._isDraft();
		return {
			isEdit: !!this._item,
			isDraft,
			// Save as draft is offered until the letter is sent; after that an edit just saves.
			canDraft: !this._item || isDraft,
			// A new letter can be filled in from one that exists (`_startFromExisting`).
			canStartFrom: !this._item,
			recipients: this._item ? [] : loveLetterRecipientOptions(),
			recipientName: this._actor?.name ?? "",
			name: drawn.name,
			description: drawn.description,
			rollOptions: loveLetterRollOptions(drawn.rollType),
			hasRoll: drawn.rollType !== "",
			// The template picks the checked radio / visible panel off resultStyle via the `eq` helper.
			resultStyle: drawn.resultStyle,
			results: {
				success: drawn.success,
				partial: drawn.partial,
				failure: drawn.failure,
				pickSuccess: drawn.pickSuccess,
				pickPartial: drawn.pickPartial,
				pickFailure: drawn.pickFailure,
			},
			options: drawn.options,
			markXp: drawn.markXp,
			signed: drawn.signed,
		};
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];

		// A reload's letter goes over the drawn one before the panels below sync to it (a recipient no
		// longer offered stays unpicked), and the form is copied as it is typed, for a reload.
		trackFormFields(this, root, { read: (el) => this._readFormCopy(el) });

		// Reveal the 10+/7-9/6- result fields only when the letter actually rolls.
		const results = root.querySelector(".stonetop-love-letter-results");
		const rollSelect = root.querySelector("[name=rollType]");
		const syncResults = () => results?.classList.toggle("is-hidden", !rollSelect?.value);
		rollSelect?.addEventListener("change", syncResults);
		syncResults();

		// Swap between the freeform-prose panel and the pick-from-list panel; only the
		// active style is shown (via data-result-style) and, on save, only it is persisted.
		const syncStyle = () => {
			if (results) results.dataset.resultStyle = this._selectedStyle(root);
		};
		root.querySelectorAll("[name=resultStyle]").forEach(r => r.addEventListener("change", syncStyle));
		syncStyle();

		// One chooser at a time: it stays up until answered, and the button comes back after.
		root.querySelector(".stonetop-love-letter-start-from")?.addEventListener("click", ev =>
			onePress(this, "startFrom", () => this._startFromExisting(root), { control: ev.currentTarget }));
		root.querySelector(".stonetop-love-letter-save")?.addEventListener("click", () => this._save(root));
		root.querySelector(".stonetop-love-letter-draft")?.addEventListener("click", () => this._save(root, { draft: true }));
		root.querySelector(".stonetop-love-letter-cancel")?.addEventListener("click", () => this.close());
	}

	// Turn this window onto a saved letter: the draft just saved.
	_showLetter(item) {
		this._item = item;
		this._actor = item.parent ?? this._actor;
		// What was typed is the letter's now: the window draws it from the letter.
		this._liveFields = null;
		this.render(false);
		// A V1 re-render keeps the old header, so put the new title on it by hand.
		const titleEl = this.element?.[0]?.querySelector?.(".window-title");
		if (titleEl) titleEl.textContent = this.title;
	}

	/** What the letter's written fields hold now, trimmed, by field name. */
	_writtenFields(root) {
		return Object.fromEntries(WRITTEN_FIELDS.map(name => [name, StonetopDialog.readValue(root, `[name=${name}]`).trim()]));
	}

	/**
	 * Whether a letter copied in would overwrite something the GM wrote: any written field that is
	 * neither empty nor still what the last copy put there.
	 */
	_hasOwnWork(root) {
		const now = this._writtenFields(root);
		return WRITTEN_FIELDS.some(name => now[name] && now[name] !== (this._copiedIn?.[name] ?? ""));
	}

	/**
	 * Fill the open form in from an existing letter, as the template would have drawn it. No render,
	 * and nothing in `source` says who a letter is for: the recipient stays as picked.
	 */
	_fillLetter(root, source) {
		writeFormFields(root, letterFieldValues(source));
		this._copiedIn = this._writtenFields(root);
		// A change event each tells everyone who reads the form: the results box follows the roll, its
		// panel the style, and the copy kept for a reload (trackFormFields) is read again.
		const changed = { bubbles: true };
		root.querySelector("[name=rollType]")?.dispatchEvent(new Event("change", changed));
		root.querySelector("[name=resultStyle]:checked")?.dispatchEvent(new Event("change", changed));
		const main = root.querySelector(".stonetop-love-letter-main");
		if (main) main.scrollTop = 0;
		const name = root.querySelector("[name=name]");
		name?.focus?.();
		name?.select?.();
	}

	/** "Start from an existing letter": pick one, ask before it replaces anything written, copy it in. */
	async _startFromExisting(root) {
		const { pickStartingLetter } = await import("../actors/character/love-letter-start.js");
		const source = await pickStartingLetter();
		// The window may have been closed while the chooser was up.
		if (!source || !root.isConnected) return;
		if (this._hasOwnWork(root)) {
			const { confirmOutcome } = await import("../utils/ask-with-buttons.js");
			const { escHtml } = await import("../utils/strings.js");
			const key = "stonetop.character.moves.loveLetter.startFrom";
			const named = { name: source.name };
			const go = await confirmOutcome({
				title: game.i18n.localize(`${key}.replaceTitle`),
				content: `<p>${escHtml(game.i18n.format(`${key}.replaceText`, named))}</p>`,
				yes: { label: game.i18n.format(`${key}.replaceYes`, named), icon: "fa-copy" },
				no: { label: game.i18n.localize(`${key}.replaceNo`) },
			});
			if (go !== true || !root.isConnected) return;
		}
		this._fillLetter(root, source);
	}

	// Which result style the GM has toggled on ("prose" | "list"); defaults to prose.
	_selectedStyle(root) {
		return root.querySelector("[name=resultStyle]:checked")?.value === "list" ? "list" : "prose";
	}

	/**
	 * Save the window. Sending (the default) puts the letter in front of the player; `draft`
	 * saves it unsent and keeps the window open on it.
	 */
	async _save(root, { draft = false } = {}) {
		const val = (sel) => StonetopDialog.readValue(root, sel);

		// Create mode needs a recipient; edit mode keeps the letter on its current actor.
		let actor = this._actor;
		if (!this._item) {
			const recipientId = val("[name=recipient]");
			actor = recipientId ? game.actors.get(recipientId) : null;
			if (!actor) {
				ui.notifications.warn(game.i18n.localize("stonetop.character.moves.loveLetter.recipientRequired"));
				root.querySelector("[name=recipient]")?.focus();
				return;
			}
		}

		// A draft can be untitled for now; it's named before it goes out.
		const name = val("[name=name]").trim();
		if (!name && !draft) {
			ui.notifications.warn(game.i18n.localize("stonetop.character.moves.loveLetter.nameRequired"));
			root.querySelector("[name=name]")?.focus();
			return;
		}

		// Persist ONLY the fields of the chosen result style: prose style drops the pool and
		// pick counts, list style keeps them plus its own per-result words (the list panel's
		// listSuccess/... fields, not the hidden prose panel's).
		const isList = this._selectedStyle(root) === "list";
		const input = {
			name,
			description: val("[name=description]"),
			rollType: val("[name=rollType]"),
			signed: val("[name=signed]"),
			// "Mark XP on a miss" checked ⇒ mark XP (noXpOnMiss false), and vice versa.
			noXpOnMiss: !root.querySelector("[name=markXp]")?.checked,
			// List style: shared pool (one option per line) + how many to pick per tier.
			options: isList ? val("[name=options]") : "",
			picks: isList ? {
				success: val("[name=pickSuccess]"),
				partial: val("[name=pickPartial]"),
				failure: val("[name=pickFailure]"),
			} : { success: 0, partial: 0, failure: 0 },
			// The 10+/7-9/6- words: the whole outcome in prose style, an optional addition to
			// the picks in list style.
			results: isList ? {
				success: val("[name=listSuccess]"),
				partial: val("[name=listPartial]"),
				failure: val("[name=listFailure]"),
			} : {
				success: val("[name=success]"),
				partial: val("[name=partial]"),
				failure: val("[name=failure]"),
			},
		};

		if (draft) {
			const item = this._item
				? (await updateLoveLetter(this._item, input), this._item)
				: await createLoveLetter(actor, input, { draft: true });
			if (!item) return;
			ui.notifications.info(game.i18n.format("stonetop.character.moves.loveLetter.draftSaved", { name: actor.name }));
			this._onSaved?.();
			this._showLetter(item);
			return;
		}

		if (this._item) {
			const wasDraft = this._isDraft();
			await updateLoveLetter(this._item, input);
			if (wasDraft) {
				await sendLoveLetter(this._item);
				ui.notifications.info(game.i18n.format("stonetop.character.moves.loveLetter.created", { name: actor.name }));
			}
		} else {
			const created = await createLoveLetter(actor, input);
			if (created) {
				ui.notifications.info(game.i18n.format("stonetop.character.moves.loveLetter.created", { name: actor.name }));
			}
		}
		this._onSaved?.();
		this.close();
	}
}
