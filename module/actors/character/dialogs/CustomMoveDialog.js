import { StonetopDialog } from "../../../utils/stonetop-dialog.js";
import { CUSTOM_MOVE_ROLL_TYPES, normalizeRollType, STAT_KEYS } from "../../../utils/roll-types.js";
import { customMoveDescriptionToPlainText, formatCustomMoveDescription } from "../../../utils/custom-move-text.js";
import { proseTierKeys } from "../../../utils/move-tiers.js";
import { TIER_LABELS } from "../../../utils/move-results.js";
import { joinNames } from "../../../utils/strings.js";
import { buildCustomMoveData } from "../../../utils/custom-move-data.js";
import { createWorldItem } from "../../../utils/world-item.js";
import { applyGuideRail, guideRailStep } from "../../../utils/guide-rail.js";
import { partyInPlay } from "../../../utils/characters-in-play.js";
import { onePress } from "../../../utils/one-press.js";
import { SENT_MOVE_FIELDS } from "../../../sent-moves/sent-move-rules.js";
import { CUSTOM_MOVE_RESTORE_KIND, authoringRestoreKey, fieldsFromView, trackFormFields, writeFormFields } from "../../../dialogs/authoring-restore.js";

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
		update: (item, input) => item.update(buildCustomMoveData(input, { stored: item.system })),
	};
}

/**
 * A "saver" for a move the GM SENDS TO CHAT for the table to make (sent-moves/sent-move-flow.js). The
 * window then has a "Who it's for" panel in place of the resource track and bonuses, which need a sheet
 * to sit on: who can make the move, and whether to keep it. A kept move is a world `move` Item like
 * worldMoveSaver's, GM-only so the players cannot read ahead; an unkept one goes out as plain data.
 */
export function sentMoveSaver() {
	// The Item a new move was kept as. A card that would not post leaves the window open, and Send
	// pressed again has to write to this one rather than keep a second copy.
	let made = null;
	return {
		restoreAs: { saver: "sentMove" },
		/**
		 * The window now holds another move (one copied in over it, CustomMoveDialog#_fillMove): the
		 * next Send keeps an Item of its own, and the one already kept stays as it was sent.
		 */
		startOver() { made = null; },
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
			const built = buildCustomMoveData(input, { stored: item?.system });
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

// A move being sent to chat (sentMoveSaver): who it is for in place of the last two. Each panel says
// what it is for under its title (`subKey`, a `stonetop.sentMove.*` key): the GM is writing for a
// card the players act on, which the ordinary editor's one line ("Custom move") never has to say.
const SEND_SECTIONS = [
	{ ...SECTIONS[0], subKey: "subMove" },
	{ ...SECTIONS[1], subKey: "subRoll" },
	{ key: "send", titleKey: "sectionSendTitle", icon: "fa-paper-plane", subKey: "subSend" },
];

/** The form field a character's "for" tick is saved under. */
const FOR_FIELD = "forActor-";
const FOR_BOXES = `input[name^="${FOR_FIELD}"]`;
/** The "Everyone" tick: no name, so it is never saved or sent. It only shows that nobody is named. */
const EVERYONE_BOX = "[data-sent-move-everyone]";

/** The form's fields that are the move itself: what SENT_MOVE_FIELDS (and the name) are built from. */
const MOVE_FIELD_NAMES = ["name", "description", "rollType", "success", "partial", "failure", "noXpOnMiss"];
/** Those of them that are written, not picked: the work a move copied in over them would lose. */
const MOVE_TEXT_FIELD_NAMES = ["name", "description", "success", "partial", "failure"];

/**
 * A move as the form's own fields hold it, by field name: what the template draws a move with, and
 * what a move copied into the open window is written as (`_fillMove`). A roll the select does not
 * offer reads as no roll, which is what the select would show for it.
 */
function moveFieldValues(source) {
	const sys = source?.system ?? {};
	const rollType = normalizeRollType(sys.rollType);
	const results = sys.moveResults ?? {};
	return {
		name: source?.name ?? "",
		description: customMoveDescriptionToPlainText(sys.description),
		rollType: CUSTOM_MOVE_ROLL_TYPES.includes(rollType) ? rollType : "",
		success: results.success?.value ?? "",
		partial: results.partial?.value ?? "",
		failure: results.failure?.value ?? "",
		noXpOnMiss: !!sys.noXpOnMiss,
	};
}

const sectionTitle = (s) => game.i18n.localize(`stonetop.character.moves.custom.${s.titleKey}`);
const sectionSub = (s) => game.i18n.localize(s.subKey ? `stonetop.sentMove.${s.subKey}` : "stonetop.character.moves.custom.bannerSub");

/**
 * Whether a field no longer holds what the template drew it with. Read off the field's own default,
 * which a reload's values written back over the form (trackFormFields) leave alone.
 */
function fieldChanged(el) {
	if (!el) return false;
	if (el.type === "checkbox") return el.checked !== el.defaultChecked;
	if (el.tagName === "SELECT") {
		const drawn = [...el.options].find(option => option.hasAttribute("selected")) ?? el.options[0];
		return el.value !== (drawn?.value ?? "");
	}
	const lines = value => String(value ?? "").replace(/\r\n?/g, "\n");
	return lines(el.value) !== lines(el.defaultValue);
}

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
		// A new move being sent has "Start from an existing move" over its first page's fields: taller
		// by that row, so the page still fits without scrolling.
		super(saver?.send && !item ? { height: 500, ...options } : options);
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
		// only seeds the first render. A saved move being sent is already written: it opens on who it is for.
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
		if (this._send) {
			// A kept move opens on who it is for, where nothing else says which move this is.
			const name = String(this._item?.name ?? "").trim();
			return name
				? game.i18n.format("stonetop.sentMove.windowTitleKept", { name })
				: game.i18n.localize("stonetop.sentMove.windowTitle");
		}
		return game.i18n.localize(this._item
			? "stonetop.character.moves.custom.editTitle"
			: "stonetop.character.moves.custom.createTitle");
	}

	getData() {
		// What the form opens on: the move being edited, else the seed a new one starts from.
		const source = this._item ?? this._seed;
		const sys = source?.system ?? {};
		const drawn = moveFieldValues(source);
		const rollType = drawn.rollType;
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
			// Sent to chat: who it is for, "Send to chat" in the footer, nothing that needs a sheet.
			sendMode: this._send,
			// A new move being sent can be filled in from one that exists (`_startFromExisting`).
			canStartFrom: this._send && !this._item,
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
				sub:   sectionSub(sections[activeIndex]),
				count: this._countLabel(activeIndex),
			},
			atFirst: activeIndex === 0,
			atLast:  activeIndex === sections.length - 1,
			// Sending, the slate fill is Next's until the last page (`_selectTab` keeps it so).
			savePrimary: !this._send || activeIndex === sections.length - 1,
			name: drawn.name,
			description: drawn.description,
			requires: sys.requirement?.note ?? "",
			rollOptions,
			hasRoll: rollType !== "",
			results: { success: drawn.success, partial: drawn.partial, failure: drawn.failure },
			noXpOnMiss: drawn.noXpOnMiss,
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

	// The "who can make this move" ticks: the party still in play, none ticked (everyone).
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
		for (const box of root.querySelectorAll(FOR_BOXES)) {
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

	/** "Everyone" is ticked exactly while no character is. */
	_syncEveryone(root) {
		const everyone = root.querySelector(EVERYONE_BOX);
		if (everyone) everyone.checked = !root.querySelector(`${FOR_BOXES}:checked`);
	}

	/**
	 * A kept move's "save these changes" row shows only once the move has been changed: opened just
	 * to send, there are no changes to ask about. A new move's "keep" row always shows.
	 */
	_syncKeepRow(root) {
		if (!this._item) return;
		const row = root.querySelector(".stonetop-sent-move-keep");
		if (row) row.hidden = !MOVE_FIELD_NAMES.some(name => fieldChanged(root.querySelector(`[name=${name}]`)));
	}

	/**
	 * Over the results boxes, name the results the move's text gives itself. A card reads those from
	 * the text (move-tiers.js#proseTierKeys), so a box typed for one changes no ladder, and a book
	 * move copied in comes with those boxes empty (sent-move-rules.js#startingMoveSeed).
	 */
	_syncStatedTiers(root) {
		const note = root.querySelector(".stonetop-custom-move-stated");
		if (!note) return;
		const stated = proseTierKeys(formatCustomMoveDescription(StonetopDialog.readValue(root, "[name=description]")));
		note.hidden = !stated.length;
		note.textContent = stated.length
			? game.i18n.format("stonetop.character.moves.custom.statedInText", { tiers: joinNames(stated.map(key => TIER_LABELS[key])) })
			: "";
	}

	/** Keep that note in step with the text as it is typed. Call AFTER trackFormFields, which may write the text. */
	_wireStatedTiers(root) {
		root.querySelector("[name=description]")?.addEventListener("input", () => this._syncStatedTiers(root));
		this._syncStatedTiers(root);
	}

	/** What the move's written fields hold now, trimmed, by field name. */
	_writtenFields(root) {
		return Object.fromEntries(MOVE_TEXT_FIELD_NAMES.map(name => [name, StonetopDialog.readValue(root, `[name=${name}]`).trim()]));
	}

	/**
	 * Whether a move copied in would overwrite something the GM wrote: any written field that is
	 * neither empty nor still what the last copy put there.
	 */
	_hasOwnWork(root) {
		const now = this._writtenFields(root);
		return MOVE_TEXT_FIELD_NAMES.some(name => now[name] && now[name] !== (this._copiedIn?.[name] ?? ""));
	}

	/**
	 * Fill the open form in from an existing move, as the template would have drawn it. No render:
	 * who it is for and the keep tick stay as they are.
	 */
	_fillMove(root, source) {
		writeFormFields(root, moveFieldValues(source));
		this._copiedIn = this._writtenFields(root);
		this._saver.startOver?.();
		this._syncStatedTiers(root);
		// One change event tells everyone who reads the form: the results box follows the roll, and
		// the copy kept for a reload (trackFormFields) is read again.
		root.querySelector("[name=rollType]")?.dispatchEvent(new Event("change", { bubbles: true }));
		this._selectTab(root, this._sections[0].key);
		const name = root.querySelector("[name=name]");
		name?.focus?.();
		name?.select?.();
	}

	/** "Start from an existing move": pick one, ask before it replaces anything written, copy it in. */
	async _startFromExisting(root) {
		const { pickStartingMove } = await import("../../../sent-moves/sent-move-flow.js");
		const source = await pickStartingMove();
		// The window may have been closed while the chooser was up.
		if (!source || !root.isConnected) return;
		if (this._hasOwnWork(root)) {
			const { confirmOutcome } = await import("../../../utils/ask-with-buttons.js");
			const { escHtml } = await import("../../../utils/strings.js");
			const named = { name: source.name };
			const go = await confirmOutcome({
				title: game.i18n.localize("stonetop.sentMove.startFrom.replaceTitle"),
				content: `<p>${escHtml(game.i18n.format("stonetop.sentMove.startFrom.replaceText", named))}</p>`,
				yes: { label: game.i18n.format("stonetop.sentMove.startFrom.replaceYes", named), icon: "fa-copy" },
				no: { label: game.i18n.localize("stonetop.sentMove.startFrom.replaceNo") },
			});
			if (go !== true || !root.isConnected) return;
		}
		this._fillMove(root, source);
	}

	/** The send window's own ticks, kept in step. Call BEFORE trackFormFields (see activateListeners). */
	_wireSendPanel(root) {
		root.addEventListener("change", (ev) => {
			// Ticking "Everyone" unnames everybody. Unticking it by hand does nothing: the sync below
			// ticks it again, since only naming somebody takes it off.
			if (ev.target?.matches?.(EVERYONE_BOX)) {
				for (const box of root.querySelectorAll(FOR_BOXES)) box.checked = false;
			}
			this._syncEveryone(root);
			this._syncKeepRow(root);
		});
		root.addEventListener("input", () => this._syncKeepRow(root));
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];

		// Bound first: "Everyone" unticks the characters, and trackFormFields' own listener, bound
		// after it, has to read the form once that is done or a reload brings the ticks back.
		if (this._send) this._wireSendPanel(root);

		// A reload's fields go back over the fresh form before anything below reads it, and the fields
		// are kept as they are typed, for a reload.
		trackFormFields(this, root);
		if (this._send) {
			this._syncEveryone(root);
			this._syncKeepRow(root);
		}

		this._wireStatedTiers(root);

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
		// One chooser at a time: it reads the pack before it opens, and stays up until answered. The
		// button comes back after, where Save's latch (which closes the window) would leave it off.
		root.querySelector(".stonetop-custom-move-start-from")?.addEventListener("click", ev =>
			onePress(this, "startFrom", () => this._startFromExisting(root), { control: ev.currentTarget }));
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
			subSelector: ".stonetop-custom-move-banner-sub", sub: sectionSub(active),
			countSelector: ".stonetop-custom-move-banner-count",
			backSelector: ".stonetop-custom-move-back", nextSelector: ".stonetop-custom-move-next",
			index, total: sections.length,
		});
		// Sending: "Send to chat" is the primary only on the last page, the one that says who the
		// move goes to. Before it Next is, and Next drops the fill by itself once disabled there.
		if (this._send) {
			root.querySelector(".stonetop-custom-move-save")
				?.classList.toggle("stonetop-guide-btn--primary", index === sections.length - 1);
		}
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
