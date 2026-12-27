import { StonetopDialog } from "../../../utils/stonetop-dialog.js";
import { normalizeRollType, STAT_KEYS } from "../../../utils/roll-types.js";
import { customMoveDescriptionToPlainText } from "../../../utils/custom-move-text.js";
import { buildCustomMoveData } from "../../../utils/custom-move-data.js";
import { createWorldItem } from "../../../utils/world-item.js";
import { applyGuideRail, guideRailStep } from "../../../utils/guide-rail.js";
import { partyInPlay } from "../../../utils/characters-in-play.js";
import { SENT_MOVE_FIELDS } from "../../../sent-moves/sent-move-rules.js";
import { CUSTOM_MOVE_RESTORE_KIND, authoringRestoreKey, fieldsFromView, trackFormFields } from "../../../dialogs/authoring-restore.js";

/**
 * A "saver" for a custom move backed by an actor-embedded item (the on-sheet
 * Moves-tab flow). Delegates the document shaping + write to StonetopCharacter.
 * @param {object} character - StonetopCharacter wrapper
 */
export function characterMoveSaver(character) {
	return {
		// What a reload rebuilds this saver from (dialogs/authoring-restore.js).
		restoreAs: { saver: "characterMove", actor: character?._actor?.uuid ?? null },
		create: (input) => character.addCustomMove(input),
		update: (item, input) => character.updateCustomMove(item.id ?? item._id, input),
	};
}

/**
 * A "saver" for a reusable custom move backed by a WORLD `move` Item (the
 * sidebar "Create Item → Move" flow). The created item can then be dragged onto
 * any number of character sheets (drop embeds it via onDropMove). Uses the same
 * shared shaping as the embedded path, so both flows author identical moves.
 */
export function worldMoveSaver() {
	return {
		restoreAs: { saver: "worldMove" },
		// A dropped world move is a COPY (onDropMove embeds it whole), so the editor says an edit
		// here does not reach sheets that already hold it.
		world: true,
		create: (input) => createWorldItem(
			{ ...buildCustomMoveData(input), type: "move" },
			"stonetop.character.moves.custom.worldCreated",
		),
		update: (item, input) => item.update(buildCustomMoveData(input, { requirement: item.system?.requirement })),
	};
}

/**
 * A "saver" for a move the GM SENDS TO CHAT for the table to make (sent-moves/sent-move-flow.js). The
 * window then has a Send panel in place of the resource track and bonuses, which need a sheet to sit
 * on: who the move is for, and whether to keep it. A kept move is a world `move` Item like
 * worldMoveSaver's, GM-only so the players cannot read ahead; an unkept one goes out as plain data.
 */
export function sentMoveSaver() {
	// The Item a new move was kept as. A card that would not post leaves the window open, and Send
	// pressed again has to write to this one rather than keep a second copy.
	let made = null;
	return {
		restoreAs: { saver: "sentMove" },
		/**
		 * Having this is what puts the window in its send mode.
		 *
		 * @param {Item|null} item      the saved move being sent, or null for a new one
		 * @param {object}    input     the form's raw fields
		 * @param {object}    how
		 * @param {boolean}   how.keep        save it (a new move), or save these edits (a saved one)
		 * @param {object[]}  how.recipients  the characters it is for; none for everyone
		 */
		async send(item, input, { keep = true, recipients = [] } = {}) {
			const built = buildCustomMoveData(input, { requirement: item?.system?.requirement });
			// Only what this window shows is written: a saved move's resource track and bonuses stay.
			const shown = {
				name: built.name,
				system: Object.fromEntries(SENT_MOVE_FIELDS.map(key => [key, built.system[key]])),
			};
			const kept = item ?? made;
			if (keep && kept) await kept.update(shown);
			else if (keep) {
				made = await Item.create({
					...built, type: "move",
					ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
				}) ?? null;
			}
			// Kept or not, the card reads only what this window shows (sentMoveSnapshot).
			const { sendMoveToChat } = await import("../../../sent-moves/sent-move-flow.js");
			return sendMoveToChat(shown, { recipients });
		},
	};
}

/**
 * Authoring dialog for a custom "Other" move. Creates or edits a `move` item
 * (moveType "other", flagged stonetop-pwd.custom) through a caller-supplied
 * `saver`, so the same UI drives both the actor-embedded on-sheet flow and the
 * reusable world-item "Create Item → Move" flow. The document shaping lives in
 * the shared builder; this dialog only gathers raw input.
 *
 * Scope (Tier 0): name + description + optional stat roll with 10+/7-9/6- result
 * text, a resource track, no-XP-on-miss, and self bonuses. A roll move then rolls
 * through the same engine as a shipped move (StonetopItem.roll → rollStat), with no
 * pack involvement.
 *
 * Laid out as a left-rail stepped sheet (the shared .stonetop-guide-* chrome used by
 * the Welcome guide and Make a Monster) rather than one long scroll: the four field
 * groups below are rail panels, so the resource track and bonuses that used to hide
 * behind an "Advanced options" details block are now visible entries.
 */

// The dialog's field groups, in authoring order, driving the left rail. `key` matches
// a `<section data-tab>` in the template and the rail button's `data-tab`; `titleKey`
// is a `stonetop.character.moves.custom.*` locale key; `icon` is a Font Awesome 6 glyph.
const SECTIONS = [
	{ key: "move",     titleKey: "sectionMoveTitle",     icon: "fa-feather-pointed" },
	{ key: "roll",     titleKey: "sectionRollTitle",     icon: "fa-dice-d6" },
	{ key: "resource", titleKey: "sectionResourceTitle", icon: "fa-circle-check" },
	{ key: "bonuses",  titleKey: "sectionBonusesTitle",  icon: "fa-shield-heart" },
];

// A move being sent to chat (sentMoveSaver): the Send panel in place of the last two.
const SEND_SECTIONS = [
	SECTIONS[0],
	SECTIONS[1],
	{ key: "send", titleKey: "sectionSendTitle", icon: "fa-paper-plane" },
];

/** The form field a character's "for" tick is saved under. */
const FOR_FIELD = "forActor-";

const sectionTitle = (s) => game.i18n.localize(`stonetop.character.moves.custom.${s.titleKey}`);

export class CustomMoveDialog extends StonetopDialog {
	/**
	 * @param {object}   saver          - { create(input), update(item, input) } write target
	 * @param {object}   [opts]
	 * @param {Item}     [opts.item]    - existing custom move to edit; null = create
	 * @param {Function} [opts.onSaved] - called after a successful save (to refresh the sheet)
	 * @param {object}   [opts.seed]    - `{ name, system }` to fill a NEW move in with (a threat's or
	 *                                    hazard's player move handed to the players, threat-view.js
	 *                                    #wireSharePlayerMoves); saving still creates
	 * @param {string}   [opts.restoreId] - a reload's: the id a new move's window was saved under
	 */
	constructor(saver, { item = null, onSaved = null, seed = null, restoreId = null } = {}, options = {}) {
		super(options);
		// Keeps a new move's window apart from any other new one for a reload (`restoreKey`).
		this._restoreId = restoreId || foundry.utils.randomID(8);
		// The form's fields as last typed, for a reload (`restoreView`); and a reload's, to put back.
		this._liveFields = null;
		this._restoredFields = null;
		// A reload's ticks for characters since gone from the party, by id (`_recipientRows`).
		this._goneTicked = [];
		this._saver = saver;
		this._item = item;
		this._seed = item ? null : seed;
		this._onSaved = onSaved;
		// A move being sent to chat (sentMoveSaver) walks its own panels.
		this._send = !!saver?.send;
		this._sections = this._send ? SEND_SECTIONS : SECTIONS;
		// Which rail panel is showing. Switching is client-side (see _selectTab), so this
		// only seeds the first render. A saved move being sent is already written: it opens on Send.
		this._activeTab = this._send && item ? "send" : this._sections[0].key;
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			// No fixed id: edit and create dialogs (or two edits) may be open at once,
			// and a shared DOM id would collide. The class below is the styling hook.
			template: "systems/stonetop-pwd/templates/dialogs/custom-move.hbs",
			// Left-rail stepped sheet: a touch more width for the rail, and a fixed height
			// so moving between panels never resizes the window (the panel column scrolls
			// if a group runs long).
			width: 620,
			height: 480,
			resizable: true,
			classes: ["stonetop", "stonetop-custom-move-dialog"],
			// Keep the reader's place in the active panel across a re-render.
			scrollY: [".stonetop-custom-move-main"],
		});
	}

	// ---- Reload --------------------------------------------------------------------------
	// utils/window-restore.js reopens this window after a reload (dialogs/authoring-restore.js) with
	// every field as typed. Null for a saver that can't be rebuilt (the Level Up window's).

	get restoreKey() {
		return authoringRestoreKey(CUSTOM_MOVE_RESTORE_KIND, this._saver, { item: this._item, windowId: this._restoreId });
	}

	/** The panel and the fields, as last typed. Read as the page unloads too, so never off the form. */
	get restoreView() {
		return { tab: this._activeTab, fields: this._liveFields };
	}

	_takeRestoredView(view) {
		if (this._restoredFields) return;
		this._restoredFields = fieldsFromView(view?.fields);
		this._goneTicked = Object.entries(this._restoredFields ?? {})
			.filter(([field, ticked]) => ticked === true && field.startsWith(FOR_FIELD))
			.map(([field]) => field.slice(FOR_FIELD.length));
		if (this._sections.some(s => s.key === view?.tab)) this._activeTab = view.tab;
	}

	get title() {
		if (this._send) return game.i18n.localize("stonetop.sentMove.windowTitle");
		return game.i18n.localize(this._item
			? "stonetop.character.moves.custom.editTitle"
			: "stonetop.character.moves.custom.createTitle");
	}

	getData() {
		// What the form opens on: the move being edited, else the seed a new one starts from.
		const source = this._item ?? this._seed;
		const sys = source?.system ?? {};
		const rollType = normalizeRollType(sys.rollType) ?? "";
		const mr = sys.moveResults ?? {};
		const rollOptions = [
			{ value: "", label: game.i18n.localize("stonetop.character.moves.custom.rollNone"), selected: rollType === "" },
			...STAT_KEYS.map(k => ({ value: k, label: Handlebars.helpers.statLabel(k), selected: rollType === k })),
			{ value: "ask", label: game.i18n.localize("stonetop.character.moves.custom.rollAsk"), selected: rollType === "ask" },
		];
		const res = sys.resource ?? {};
		const sections = this._sections;
		const activeIndex = Math.max(0, sections.findIndex(s => s.key === this._activeTab));
		return {
			isEdit: !!this._item,
			// Sent to chat: the Send panel, "Send to chat" in the footer, nothing that needs a sheet.
			sendMode: this._send,
			bannerSub: game.i18n.localize(this._send ? "stonetop.sentMove.bannerSub" : "stonetop.character.moves.custom.bannerSub"),
			saveIcon: this._send ? "fa-paper-plane" : "fa-check",
			saveLabel: game.i18n.localize(this._send ? "stonetop.sentMove.send" : "stonetop.character.moves.custom.save"),
			recipients: this._send ? this._formRecipientRows() : [],
			// Per-window suffix for the field ids, so two open dialogs (a create beside an edit) never
			// point a label at the other window's field.
			uid: this.appId,
			// A reusable world move says that copies already on sheets keep their old text.
			worldMove: !!this._saver?.world,
			// Left rail + banner. Only the first-render active state comes from here;
			// switching panels afterwards is client-side, so nothing typed is lost.
			activeTab: this._activeTab,
			sections: sections.map((s, i) => ({
				key: s.key, icon: s.icon, title: sectionTitle(s), selected: i === activeIndex,
			})),
			active: {
				icon:  sections[activeIndex].icon,
				title: sectionTitle(sections[activeIndex]),
				count: this._countLabel(activeIndex),
			},
			atFirst: activeIndex === 0,
			atLast:  activeIndex === sections.length - 1,
			name: source?.name ?? "",
			description: customMoveDescriptionToPlainText(sys.description),
			requires: sys.requirement?.note ?? "",
			rollOptions,
			hasRoll: rollType !== "",
			results: {
				success: mr.success?.value ?? "",
				partial: mr.partial?.value ?? "",
				failure: mr.failure?.value ?? "",
			},
			noXpOnMiss: !!sys.noXpOnMiss,
			resource: {
				title: res.title ?? "",
				max: res.max ?? "",
				labels: Array.isArray(res.labels) ? res.labels.join(", ") : "",
			},
			bonuses: {
				hp: sys.hpBonus || "",
				armor: sys.armorBonus || "",
				load: sys.loadBonus || "",
			},
		};
	}

	// Banner "N / M" for the active panel.
	_countLabel(index) {
		return `${index + 1} / ${this._sections.length}`;
	}

	// The Send panel's "who is it for" ticks: the party still in play, none ticked (everyone).
	_recipientRows() {
		return partyInPlay()
			.sort((a, b) => String(a.name).localeCompare(String(b.name)))
			.map(a => ({ id: a.id, name: a.name, field: `${FOR_FIELD}${a.id}` }));
	}

	/**
	 * The rows the form draws: the party, then anyone a reload's ticks name who has left it since.
	 * Without a box of their own that tick would be dropped as the fields go back, and a move ticked
	 * for one character would go to everyone. With one, `_tickedRecipients` refuses it by name.
	 */
	_formRecipientRows() {
		const rows = this._recipientRows();
		const drawn = new Set(rows.map(row => row.id));
		const gone = this._goneTicked.filter(id => !drawn.has(id)).map(id => ({
			id,
			name: game.actors?.get?.(id)?.name || game.i18n.localize("stonetop.sentMove.goneRecipient"),
			field: `${FOR_FIELD}${id}`,
		}));
		return [...rows, ...gone];
	}

	/**
	 * Who the form's ticks name: `{ recipients, gone }`, `gone` the names of those ticked who are no longer
	 * among the rows (dead, retired or deleted since the window opened). Read off the ticks themselves:
	 * a tick dropped for want of a row could leave none, which sends the move to everyone.
	 */
	_tickedRecipients(root) {
		const rows = new Map(this._recipientRows().map(row => [row.field, row]));
		const recipients = [];
		const gone = [];
		for (const box of root.querySelectorAll(`input[name^="${FOR_FIELD}"]`)) {
			if (!box.checked) continue;
			const row = rows.get(box.name);
			if (row) recipients.push(row);
			else gone.push(box.closest("label")?.textContent.trim() ?? "");
		}
		return { recipients, gone };
	}

	/** Save refused: say why, show the panel the answer is on, and offer the latched button again. */
	_refuseSave(root, message, panel) {
		ui.notifications.warn(message);
		this._selectTab(root, panel);
		const save = root.querySelector(".stonetop-custom-move-save");
		if (save) save.disabled = false;
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];

		// A reload's fields go back over the fresh form before anything below reads it, and the fields
		// are kept as they are typed, for a reload.
		trackFormFields(this, root);

		// Show the 10+/7-9/6- result fields only when the move actually rolls.
		const results = root.querySelector(".stonetop-custom-move-results");
		const rollSelect = root.querySelector("[name=rollType]");
		const syncResults = () => results?.classList.toggle("is-hidden", !rollSelect?.value);
		rollSelect?.addEventListener("change", syncResults);
		syncResults();

		// Left-rail tabs + Back/Next: switch which field group is shown, client-side. No
		// re-render, so every field keeps its value and focus.
		root.querySelectorAll(".stonetop-custom-move-tab").forEach(btn =>
			btn.addEventListener("click", () => this._selectTab(root, btn.dataset.tab)));
		root.querySelector(".stonetop-custom-move-back")?.addEventListener("click", () => this._step(root, -1));
		root.querySelector(".stonetop-custom-move-next")?.addEventListener("click", () => this._step(root, 1));

		// Latched: Save awaits the write before it closes, and a second click in that gap would
		// create the move twice.
		root.querySelector(".stonetop-custom-move-save")?.addEventListener("click", ev => this._guardBusy(ev, () => this._save(root)));
		root.querySelector(".stonetop-custom-move-cancel")?.addEventListener("click", () => this.close());
	}

	// Walk the rail one panel at a time (Back/Next), stopping at the ends.
	_step(root, delta) {
		const next = guideRailStep(this._sections, this._activeTab, delta);
		if (next) this._selectTab(root, next.key);
	}

	// Show one field group and light its rail entry, updating the banner (icon, title,
	// count) and the Back/Next disabled state to match. Purely DOM — the form is never
	// re-rendered, so switching panels preserves everything already filled in.
	_selectTab(root, key) {
		const sections = this._sections;
		const index = sections.findIndex(s => s.key === key);
		if (index < 0) return;
		this._activeTab = key;
		const active = sections[index];

		applyGuideRail(root, {
			key, dataKey: "tab",
			tabSelector: ".stonetop-custom-move-tab",
			sectionSelector: ".stonetop-custom-move-section",
			iconSelector: ".stonetop-custom-move-banner-icon",
			icon: active.icon,
			iconExtraClass: "stonetop-custom-move-banner-icon",
			mainSelector: ".stonetop-custom-move-main",
			titleSelector: ".stonetop-custom-move-banner-title", title: sectionTitle(active),
			countSelector: ".stonetop-custom-move-banner-count",
			backSelector: ".stonetop-custom-move-back", nextSelector: ".stonetop-custom-move-next",
			index, total: sections.length,
		});
	}

	async _save(root) {
		const val = (sel) => StonetopDialog.readValue(root, sel);
		const name = val("[name=name]").trim();
		if (!name) {
			// The name field lives on the first rail panel, which may not be the one showing when
			// Save is pressed: swung back to, so the focus call lands on a visible field instead of
			// silently doing nothing inside a hidden panel.
			this._refuseSave(root, game.i18n.localize("stonetop.character.moves.custom.nameRequired"), this._sections[0].key);
			root.querySelector("[name=name]")?.focus();
			return;
		}
		const { recipients, gone } = this._send ? this._tickedRecipients(root) : { recipients: [], gone: [] };
		if (gone.length) {
			this._refuseSave(root, game.i18n.format("stonetop.sentMove.goneRecipients", { names: gone.join(", ") }), "send");
			return;
		}
		const input = {
			name,
			description: val("[name=description]"),
			requires: val("[name=requires]"),
			rollType: val("[name=rollType]"),
			results: {
				success: val("[name=success]"),
				partial: val("[name=partial]"),
				failure: val("[name=failure]"),
			},
			noXpOnMiss: !!root.querySelector("[name=noXpOnMiss]")?.checked,
			resource: {
				title: val("[name=resourceTitle]"),
				max: val("[name=resourceMax]"),
				labels: val("[name=resourceLabels]"),
			},
			hpBonus: val("[name=hpBonus]"),
			armorBonus: val("[name=armorBonus]"),
			loadBonus: val("[name=loadBonus]"),
		};
		if (this._send) {
			const sent = await this._saver.send(this._item, input, {
				keep: !!root.querySelector("[name=keep]")?.checked,
				recipients,
			});
			// No card (a module's hook refused the message): the window stays, with what was typed.
			if (!sent) {
				this._refuseSave(root, game.i18n.localize("stonetop.sentMove.notPosted"), "send");
				return;
			}
		} else if (this._item) await this._saver.update(this._item, input);
		else await this._saver.create(input);
		this._onSaved?.();
		this.close();
	}
}
