// Writing that saves itself: rich text as it is written, plain boxes as they are typed in, and a
// Notes page two people can write at once.
//
// WHAT WAS LOST BEFORE THIS. Core keeps what is written in a toggled `<prose-mirror>` only once its
// save button is pressed. Turn to another tab and the editor stays open out of sight; the next
// redraw of the sheet, which any write to the actor by anyone makes, replaces the whole form and
// sweeps the editor away with every word in it. A `<textarea>` saves when the browser says it
// changed, which it says only as the box is left: close the sheet with Escape, or reload, with the
// cursor still in the box and nothing was ever told.
//
// THREE THINGS, ONE MIXIN (`withWriting`), for the AppV1 document sheets:
//
//   1. Rich text is saved once the pen rests (AUTOSAVE_REST), before long if it never does
//      (AUTOSAVE_LONGEST), when its tab is left and when the sheet closes. Only the one field is
//      written, never the whole form.
//   2. A redraw waits on whoever is writing. AppV1 redraws by replacing the form, so a redraw let
//      through shuts the editor and takes a box's undo history and cursor with it. A sheet's
//      `_render` asks `_holdRenderForWriting` FIRST, before any work of its own, and returns if
//      told to wait; the redraw is made once the writer has gone elsewhere.
//   3. An editor marked `collaborate` is written by several people at once, each seeing the others'
//      words as they come. Core keeps their editors in step; here each saves what they wrote.
//
// A sheet says which field an editor writes through `_writingTarget`. The default reads the
// editor's `name`, which a collaborative editor must carry anyway: core's server saves the note
// under that path itself every so often.
//
// tests/utils/writing.test.js drives all of it.

/** How long the pen rests before what is written is saved, in milliseconds. */
export const AUTOSAVE_REST = 2000;

/** The longest writing goes unsaved when the pen never rests. */
export const AUTOSAVE_LONGEST = 15000;

/**
 * The option a save of someone's own writing carries, so the other clients can tell it from any
 * other change to the same field (registerWritingHooks).
 */
export const WRITING_OPTION = "stonetopWriting";

/** Saves what is written once the pen rests, or before long if it never does. */
export class RestTimer {
	#save;
	#timer = null;
	/** When the first word not yet saved was written. */
	#since = null;

	/** @param {() => void} save Saves what is written. */
	constructor(save) {
		this.#save = save;
	}

	/**
	 * Something was written.
	 * @param {boolean} [theirs] Whether someone else wrote it, in a note written together. They save
	 *   their own words: it is saved from here only if, well after their pen rests, the note still
	 *   does not hold them.
	 */
	wrote(theirs = false) {
		// Words of this writer's own are waiting, and theirs are saved with them.
		if (theirs && this.#since !== null) return;
		const now = Date.now();
		if (!theirs) this.#since ??= now;
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			this.stop();
			this.#save();
		}, theirs ? AUTOSAVE_LONGEST : Math.max(0, Math.min(AUTOSAVE_REST, this.#since + AUTOSAVE_LONGEST - now)));
	}

	/** Nothing is left to save. */
	stop() {
		clearTimeout(this.#timer);
		this.#timer = null;
		this.#since = null;
	}
}

/**
 * The longest a note written together waits, as its editor is shut, for the others' editors to
 * have its writer's last words. Seldom more than a moment: only the letters typed just before have
 * not been sent on yet.
 */
export const SENT_WAIT = 3000;

/** How often it looks whether they have them. */
const SENT_RECHECK = 50;

/** How long after a writer leaves a waiting redraw is made, so a click elsewhere on the sheet lands first. */
export const LEFT_DELAY = 250;

/** An editor being written in, rather than one showing its text with a button to open it. */
const OPEN_EDITOR = "prose-mirror.active";

/** The box an editor's HTML view is typed in, while that is open. */
const HTML_VIEW = ":scope > code-mirror";

/** What the editor's own toolbar opens outside it: its drop-downs, and the windows for a link, a picture or a table. */
const TOOLBAR_OPENED = "dialog.menu-dialog, #prosemirror-dropdown";

/** What core marks a change to the text with when it is someone else's, come from the server. */
const THEIRS = "rebased";

/** A box of plain text someone may write in. `data-save-on-leave` opts one out of saving as typed. */
const BOX = "textarea:not(:disabled):not([readonly]):not([data-save-on-leave])";

/**
 * Core keeps the editors of a note written together in step by the document it finds under the
 * note's own address, which it cannot for a Token's own Actor or one in a compendium.
 * @param {object} document
 * @returns {boolean} Whether its notes can be written by several people at once.
 */
export const canWriteTogether = (document) => Boolean(document?.id) && !document.isToken && !document.pack;

/** How core names the editor of an Actor's note written together: only such an editor's name has a `#`. */
const SHARED_NOTES = /^Actor\.[^.#]+#/;

/** A picture kept inside the text itself, as one pasted with other words comes. */
const INLINE_PICTURE = /<img\b[^>]*\bsrc\s*=\s*["']?data:[^>]*>/gi;

/**
 * @param {string} html What is pasted or dropped in an editor.
 * @returns {string} It without the pictures kept inside it, said if there were any.
 */
export function withoutPictures(html) {
	const kept = html.replace(INLINE_PICTURE, "");
	if (kept !== html) ui.notifications?.warn(game.i18n.localize("stonetop.sheet.notesPictureLeftOut"));
	return kept;
}

/**
 * @param {object} actor
 * @param {string} method A sheet's.
 * @param {...unknown} args
 */
function tellSheets(actor, method, ...args) {
	for (const app of Object.values(actor?.apps ?? {})) app[method]?.(...args);
}

/**
 * Called once during init.
 *
 * A note written together names its Actor to core, which then uploads every picture pasted or
 * dropped in it as a file of the world's. Most players may not upload, and core refuses theirs with
 * an error. Theirs are left out instead and the words pasted with them kept: a picture kept inside
 * the text would be sent to everyone writing in the note again with each letter typed after it.
 *
 * And a save of someone else's own writing tells the editors open on the same note here what it
 * now holds, so none of them takes those words for its own unsaved ones.
 */
export function registerWritingHooks() {
	Hooks.on("createProseMirrorEditor", (uuid, plugins) => {
		if (!SHARED_NOTES.test(uuid) || game.user.can("FILES_UPLOAD")) return;
		plugins.images = new globalThis.ProseMirror.Plugin({ props: { transformPastedHTML: withoutPictures } });
	});
	Hooks.on("updateActor", (actor, changed, options, userId) => {
		if (userId === game.user.id || !options?.[WRITING_OPTION]) return;
		tellSheets(actor, "_onNoteSaved", (name) => foundry.utils.getProperty(changed, name));
	});
}

/**
 * @param {HTMLElement} editor
 * @returns {boolean} Whether several people may write in it at once.
 */
const shared = (editor) => editor.hasAttribute("collaborate");

/**
 * @param {object} [options] A render's.
 * @param {string[]} names The fields being written in.
 * @param {(object: object) => object} flatten Core's flattenObject.
 * @returns {boolean} Whether the change behind the render is only to those fields, as their own saving is.
 */
export function onlyWriting(options, names, flatten) {
	const { renderContext, renderData } = options ?? {};
	if (!renderContext?.startsWith("update") || !renderData || Array.isArray(renderData)) return false;
	const beside = (path) => path === "_id" || path === "_stats" || path.startsWith("_stats.");
	const paths = Object.keys(flatten(renderData)).filter((path) => !beside(path));
	return paths.length > 0 && paths.every((path) => names.includes(path));
}

/**
 * Tell a window of what is typed in its boxes of plain text once the typing rests, or before long
 * if it never does, the same way the browser tells it as a box is left: with a `change`.
 *
 * So every box must already save on `change`, and saving the same words twice must do no harm (the
 * browser says so again as the box is left).
 *
 * @param {HTMLElement} root The window's frame, which outlasts each redraw of what is in it.
 * @returns {{finish: () => void, inUse: () => HTMLTextAreaElement|null, adopt: (box: HTMLElement) => void}}
 *   `finish` tells it at once of what is typed in the box in use, as when the window closes.
 *   `inUse` gives the box the cursor is in, if it has been typed in. `adopt` marks a box drawn in
 *   place of one typed in as typed in too.
 */
export function saveAsTyped(root) {
	/** The box typed in. */
	let typing = null;
	/** What each box held when its window was last told of it. */
	const told = new WeakMap();
	/** The boxes typed in since they were drawn. */
	const used = new WeakSet();

	const stop = () => {
		rest.stop();
		typing = null;
	};

	// The box drawn in place of the one typed in, the window having been drawn again meanwhile.
	const drawnInPlace = () => root.querySelector(`${BOX}:focus`);

	const finish = () => {
		const box = typing?.isConnected ? typing : drawnInPlace();
		stop();
		// It may have been locked since.
		if (!box?.matches(BOX) || box.value === (told.get(box) ?? box.defaultValue)) return;
		box.dispatchEvent(new Event("change", { bubbles: true }));
	};

	const rest = new RestTimer(finish);

	root.addEventListener("input", (event) => {
		const box = event.target;
		if (!box?.matches?.(BOX)) return;
		typing = box;
		used.add(box);
		rest.wrote();
	});
	// Heard before the window hears it, whoever says so: the browser as the box is left, or `finish`.
	root.addEventListener("change", (event) => {
		const box = event.target;
		if (!box?.matches?.(BOX)) return;
		told.set(box, box.value);
		if (box === typing) stop();
	}, { capture: true });

	const inUse = () => {
		const box = root.querySelector(`${BOX}:focus`);
		return box && used.has(box) ? box : null;
	};

	return { finish, inUse, adopt: (box) => used.add(box) };
}

/** What tells one box from the others on a sheet whose boxes mostly carry no `name`. */
const signature = (box) => JSON.stringify([box.localName, box.name ?? "", [...box.classList].sort(), Object.entries({ ...box.dataset }).sort()]);

/** Where words are typed: a box of plain text, or a one-line field. */
const TYPED_IN = "textarea, input[type='text'], input:not([type])";

/** @returns {HTMLElement[]} The fields of `root` with the same signature, in order. */
const alike = (root, sign) => [...root.querySelectorAll(TYPED_IN)].filter((box) => signature(box) === sign);

/**
 * Note the field the cursor is in before a redraw replaces it: AppV1 puts back only a field with a
 * `name`, and few of ours have one.
 * @param {HTMLElement|undefined} root
 * @returns {object|null}
 */
export function noteDraft(root) {
	const box = root?.querySelector?.(`:is(${TYPED_IN}):focus`);
	if (!box) return null;
	const sign = signature(box);
	return {
		sign,
		index: alike(root, sign).indexOf(box),
		// Only what is typed and not yet told is put back: a box nobody typed in takes the new text.
		// And only in a box of prose. A one-line field is as often an add bar, emptied by the very
		// redraw that follows its Enter, and what was typed there must not come back.
		value: box.localName === "textarea" && box.value !== box.defaultValue ? box.value : null,
		start: box.selectionStart,
		end: box.selectionEnd,
		scroll: box.scrollTop,
		height: box.style?.height ?? "",
	};
}

/**
 * Put back what `noteDraft` noted, in the box drawn in its place.
 * @param {HTMLElement|undefined} root
 * @param {object|null} draft
 * @returns {HTMLElement|null} The box, if it was found.
 */
export function putBackDraft(root, draft) {
	if (!root || !draft) return null;
	// The redraw's own listeners put the cursor somewhere themselves: theirs is the later word.
	const active = root.ownerDocument?.activeElement;
	if (active && active !== root && root.contains(active)) return null;
	const box = alike(root, draft.sign)[draft.index];
	if (!box) return null;
	if (draft.value !== null) box.value = draft.value;
	if (draft.height) box.style.height = draft.height;
	box.focus?.({ preventScroll: true });
	// Someone else's words may have made it shorter meanwhile.
	const within = (place) => Math.min(place ?? 0, box.value.length);
	box.setSelectionRange?.(within(draft.start), within(draft.end));
	box.scrollTop = draft.scroll;
	return box;
}

/**
 * An AppV1 document sheet whose writing saves itself. Mixed in UNDER the sheet's own class
 * (`class X extends withSheetSizeMemory(withWriting(Base))`), and the sheet's `_render` begins
 *
 *     if (this._holdRenderForWriting(force, options)) return;
 *
 * @param {typeof Application} Base
 */
export const withWriting = (Base) => class extends Base {
	/** Saves what is written in the open editors once the pen rests. */
	#rest = new RestTimer(() => {
		for (const editor of this.#openEditors()) this.#save(editor);
	});

	/** @type {{force: boolean, options: object}|null} The redraw to make once the writing stops. */
	#missed = null;

	/** Whether the sheet's other fields may show less than the document now holds, a redraw for them having waited. */
	#stale = false;

	/** Whether the sheet is closing: a redraw that waited is let go. */
	#closing = false;

	/** @type {WeakMap<HTMLElement, string>} What each editor held when it opened or was last saved: anything else in it is unsaved. */
	#kept = new WeakMap();

	/** @type {Map<string, string>} What this sheet last saved in each field of its own document, to know its own saving from someone else's. */
	#sent = new Map();

	/** @type {Promise<boolean>|null} The save on its way. */
	#sending = null;

	/** @type {WeakMap<HTMLElement, object>} Each open editor's own view of its text. */
	#views = new WeakMap();

	/**
	 * @type {Map<HTMLElement, {sent: boolean, shut: Promise<void>}>} Editors of a note written together
	 *   that were asked to shut, and wait to until the others' editors have their writer's last words.
	 */
	#leaving = new Map();

	/** The frame the listeners below are on. A sheet closed and opened again has a new one. */
	#frame = null;

	/** @type {ReturnType<typeof saveAsTyped>|null} */
	#typed = null;

	/** The field whose `change` is being answered now, for `_getSubmitData`. */
	#changed = null;

	/**
	 * Which field an editor writes. A sheet whose editors carry no `name`, or write an owned Item,
	 * overrides this.
	 * @param {HTMLElement} editor
	 * @returns {{document: object, path: string}|null} Null for an editor this mixin leaves alone.
	 */
	_writingTarget(editor) {
		const path = editor.getAttribute("name");
		return path ? { document: this.document, path } : null;
	}

	/** @returns {string|null} The field of the sheet's OWN document an editor writes, if it writes one. */
	#ownField(editor) {
		const target = this._writingTarget(editor);
		return target && target.document === this.document ? target.path : null;
	}

	/**
	 * @param {HTMLElement} editor
	 * @returns {boolean} Whether some of what was written in it is still to reach the others writing in the note.
	 */
	#unsent(editor) {
		const view = this.#views.get(editor);
		return shared(editor) && Boolean(view && globalThis.ProseMirror.collab.sendableSteps(view.state));
	}

	/**
	 * Shut an editor once the others writing in its note have its writer's last words, or before
	 * long if they never do. Shut at once, it would be saved with words theirs never got, and their
	 * next saving would be without them.
	 * @param {HTMLElement} editor
	 */
	#leave(editor) {
		if (this.#leaving.has(editor)) return;
		const leaving = { sent: false, shut: null };
		const since = Date.now();
		leaving.shut = new Promise((resolve) => {
			const looking = setInterval(() => {
				if (editor.isConnected && this.#unsent(editor) && Date.now() - since < SENT_WAIT) return;
				clearInterval(looking);
				leaving.sent = true;
				// Asked again, it shuts, on v13 as on v14: only being told it is not open makes v13's
				// save. One shut meanwhile would open again at being told it is open.
				if (editor.isConnected && editor.matches(OPEN_EDITOR)) {
					editor.open = true;
					editor.open = false;
				}
				this.#leaving.delete(editor);
				resolve();
			}, SENT_RECHECK);
		});
		this.#leaving.set(editor, leaving);
	}

	/**
	 * @param {HTMLElement} editor
	 * @returns {string} What is written in it. v13's editor leaves out what is typed in its HTML view
	 *   until that is shut. Core locks that view once someone else writes in the same note, and what
	 *   it held is theirs no more.
	 */
	#textOf(editor) {
		const html = editor.querySelector(HTML_VIEW);
		if (!html) return editor.value ?? "";
		if (!html.disabled) return html.value;
		const view = this.#views.get(editor);
		return view ? globalThis.ProseMirror.dom.serializeString(view.state.doc.content) : editor.value ?? "";
	}

	/** @returns {HTMLElement[]} The editors open that this mixin saves. */
	#openEditors() {
		const root = this.element?.[0];
		return [...(root?.querySelectorAll?.(OPEN_EDITOR) ?? [])].filter((editor) => this._writingTarget(editor));
	}

	/** @returns {boolean} Whether someone is writing in it now, or in something its toolbar opened. */
	#inHand(editor) {
		const page = editor.ownerDocument;
		return editor.contains(page.activeElement) || Boolean(page.querySelector(TOOLBAR_OPENED));
	}

	/**
	 * Save one rich text field and nothing else, if anything unsaved is in it. The whole form would
	 * put every other field back to what it showed when the writing began.
	 * @param {HTMLElement} editor
	 */
	async #save(editor) {
		const target = this._writingTarget(editor);
		if (!target?.document?.id || !this.isEditable) return;
		const value = this.#textOf(editor);
		const stands = foundry.utils.getProperty(target.document, target.path) ?? "";
		const kept = this.#kept.has(editor) ? this.#kept.get(editor) : stands;
		if (kept === value) return;
		this.#kept.set(editor, value);
		// Whoever wrote beside them has saved it already.
		if (shared(editor) && !this.#sending && stands === value) return;
		const sending = (this.#sending = this.#send(target, value, this.#sending));
		if (!(await sending) && this.#kept.get(editor) === value) this.#kept.delete(editor);
		if (this.#sending === sending) this.#sending = null;
	}

	/**
	 * @param {{document: object, path: string}} target
	 * @param {string} value
	 * @param {Promise<unknown>|null} before The save on its way, which this one waits on: until it
	 *   lands, core would drop one that puts the text back as it was, as changing nothing.
	 * @returns {Promise<boolean>} Whether it was saved.
	 */
	async #send({ document, path }, value, before) {
		if (before) await before;
		if (document === this.document) this.#sent.set(path, value);
		try {
			await document.update({ [path]: value }, { [WRITING_OPTION]: true });
			return true;
		} catch (err) {
			// Caught, not dropped: a failed save left the editor showing text its writer believed was kept.
			console.error("Stonetop | could not save what was written", err);
			ui.notifications?.error(game.i18n.localize("stonetop.sheet.writingNotSaved"));
			return false;
		}
	}

	/**
	 * Whether a change to a field is this sheet's own saving come back. The server may tidy the HTML
	 * on the way, so failing the text itself, who last changed the document tells: a Token's own
	 * Actor does not say.
	 * @param {string|null} name
	 * @param {string} value What the field now holds.
	 */
	#isOwn(name, value) {
		if (!name || !this.#sent.has(name)) return false;
		return this.#sent.get(name) === value || (!this.document.isToken && this.document._stats?.lastModifiedBy === game.user.id);
	}

	/**
	 * Something was written: save it once the pen rests, or before long if it never does.
	 * @param {boolean} [theirs] Whether someone else wrote it, in a note written together.
	 */
	#written(theirs = false) {
		if (this.document?.id) this.#rest.wrote(theirs);
	}

	/** Shut any editor left open, saving what is in it. */
	_finishWriting() {
		if (!this.document?.id) return;
		for (const editor of this.#openEditors()) {
			// v13 throws away what is typed in the HTML view unless that is shut first, as its own
			// button does. In a note written together it is shut on v14 as well, or the others'
			// editors would never hear of it.
			const html = editor.querySelector(HTML_VIEW);
			if (html && !html.disabled && (shared(editor) || html.value !== editor.value)) editor.querySelector("[data-action=\"source-code\"]")?.click();
			// Shut, it says so, and is saved as when its save button is pressed.
			editor.open = false;
		}
		this.#rest.stop();
	}

	/** Make the redraw that waited on the writing, if one did. */
	#drawMissed() {
		if (this.#closing) this.#missed = null;
		if (!this.#missed || this.#openEditors().length || this.#typed?.inUse()) return;
		const { force, options } = this.#missed;
		this.#missed = null;
		this.render(force, options);
	}

	/**
	 * @param {object} options A render's.
	 * @returns {boolean} Whether it comes of this user's own doing: their own change to the sheet's
	 *   document, as the saving of a box is, or a redraw a handler here asked for by hand after one.
	 */
	#ownDoing(options) {
		if (!options?.renderContext) return true;
		return options.renderContext === `update${this.document.documentName}` && this.document._stats?.lastModifiedBy === game.user.id;
	}

	/**
	 * Whether a redraw should wait on whoever is writing. A sheet's `_render` asks this first and
	 * returns when it says so.
	 *
	 * An editor's own saving never shuts it; any other change does once whoever had it open has gone
	 * elsewhere, someone else's change to the same text included, or the old text would be saved
	 * over theirs. A note written together is the one text that is not so: its editor holds the
	 * others' words already. A box of plain text being typed in waits on this user's own doing and
	 * is drawn again at once for anyone else's, with what was typed and the cursor put back.
	 *
	 * @param {boolean} force
	 * @param {object} [options]
	 * @returns {boolean}
	 */
	_holdRenderForWriting(force, options = {}) {
		if (!this.element?.[0] || !this.document?.id) return false;
		// Core found this editor too far behind the others to catch up, and draws the sheet again to
		// start it afresh. What it held is out of date and is swept away unsaved: core has put it on
		// the clipboard.
		if (options?.resync) {
			this.#rest.stop();
			this.#missed = null;
			return false;
		}
		const editors = this.#openEditors();
		const box = this.#typed?.inUse() ?? null;
		if (!editors.length && !box) return false;
		// The texts a change to which the editor has already: its own saving, or that of someone writing beside them.
		const holds = (editor) => shared(editor) || this.#isOwn(this.#ownField(editor), foundry.utils.getProperty(options?.renderData ?? {}, this.#ownField(editor) ?? ""));
		const names = editors.filter(holds).map((editor) => this.#ownField(editor)).filter(Boolean);
		const own = onlyWriting(options, names, foundry.utils.flattenObject);
		const typing = Boolean(box) && this.#ownDoing(options);
		if (!force && (own || typing || editors.some((editor) => this.#inHand(editor)))) {
			if (own) this.#missed ??= { force: false, options: { renderContext: options.renderContext, renderData: options.renderData } };
			else {
				this.#missed = { force: false, options: {} };
				this.#stale = true;
			}
			return true;
		}
		// This redraw does for the one that waited.
		this.#missed = null;
		this._finishWriting();
		// An editor still sending the others its writer's last words shuts in a moment, and the redraw is made then.
		if (editors.some((editor) => this.#leaving.has(editor))) {
			this.#missed = { force: Boolean(force), options: { ...options } };
			this.#stale = true;
			return true;
		}
		return false;
	}

	/** @override */
	async _render(force, options) {
		const draft = noteDraft(this.element?.[0]);
		await super._render(force, options);
		const root = this.element?.[0];
		if (typeof root?.addEventListener !== "function") return;
		if (this.#frame !== root) {
			this.#frame = root;
			this.#listen(root);
		}
		this.#stale = false;
		// A box redrawn under the cursor for someone else's change: what was typed goes back in it.
		const box = putBackDraft(root, draft);
		if (box && draft.value !== null) this.#typed?.adopt(box);
	}

	/**
	 * A note written together was saved by someone else writing in it, or by core's server for them
	 * all. It now holds that, and anything else in its editor here is unsaved, though this sheet may
	 * have saved the same words before.
	 * @param {(name: string) => unknown} held What a field was saved as, if it was.
	 */
	_onNoteSaved(held) {
		for (const editor of this.#openEditors()) {
			const name = this.#ownField(editor);
			const text = shared(editor) && name ? held(name) : undefined;
			if (typeof text !== "string") continue;
			this.#kept.set(editor, text);
			// Words it did not have are saved from here before long, should whoever wrote them never save them.
			if (this.#textOf(editor) !== text) this.#written(true);
		}
	}

	/**
	 * Core's server saves a note written together itself every so often, and says so here once it has.
	 * @param {string} html What the note now holds.
	 */
	_onAutosave(html) {
		super._onAutosave?.(html);
		this._onNoteSaved((name) => (foundry.utils.getProperty(this.document, name) === html ? html : undefined));
	}

	/**
	 * The frame's listeners. On the frame and not the form: AppV1 replaces the form on every redraw.
	 * @param {HTMLElement} root
	 */
	#listen(root) {
		this.#typed = saveAsTyped(root);
		// Fired as an editor opens, for what it should have besides core's own.
		root.addEventListener("plugins", (event) => {
			// Whether the last change to the text was someone else's, in a note written together.
			let theirs = false;
			event.plugins.stonetopAutosave = new globalThis.ProseMirror.Plugin({
				appendTransaction: (transactions) => {
					const changes = transactions.filter((transaction) => transaction.docChanged);
					if (changes.length) theirs = changes.every((transaction) => transaction.getMeta(THEIRS) !== undefined);
					return null;
				},
				view: (opened) => {
					const editor = opened.dom.closest("prose-mirror");
					if (editor) this.#views.set(editor, opened);
					return {
						update: (view, before) => {
							if (editor && this._writingTarget(editor) && !view.state.doc.eq(before.doc)) this.#written(theirs);
						},
					};
				},
			});
		});
		// Heard on its way down, as it does not bubble.
		root.addEventListener("open", (event) => {
			if (event.target.matches?.("prose-mirror")) this.#kept.set(event.target, event.target.value ?? "");
		}, { capture: true });
		// Asked of an editor about to shut, by its button, by its tab being left or by the sheet closing.
		root.addEventListener("save", (event) => {
			const editor = event.target;
			if (!editor.matches?.("prose-mirror")) return;
			if (!this.#leaving.get(editor)?.sent && this.#unsent(editor)) {
				event.preventDefault();
				this.#leave(editor);
				return;
			}
			// It shuts now, and v14's takes its text from its HTML view while that is there. One core
			// locked holds the note as it was before someone else wrote in it, which would be kept as
			// the editor's text, and saved.
			const html = editor.querySelector(HTML_VIEW);
			if (html?.disabled) html.remove();
		});
		// The editor's HTML view is a box of its own, which the editor does not hear typed in.
		root.addEventListener("input", (event) => {
			const editor = event.target.closest?.(OPEN_EDITOR);
			if (editor && this._writingTarget(editor) && event.target.closest("code-mirror")?.parentElement === editor) this.#written();
		});
		// An editor's `change` is answered here and goes no further: the form never hears it, so
		// nothing saves the field a second time.
		root.addEventListener("change", (event) => {
			this.#changed = event.target?.name || null;
			setTimeout(() => (this.#changed = null), 0);
			const editor = event.target.closest?.("prose-mirror");
			// A secret's Reveal button sits inside the editor, and is core's to answer.
			if (!editor || !this._writingTarget(editor) || event.target.localName === "secret-block") return;
			event.stopPropagation();
			this.#save(editor);
		}, { capture: true });
		root.addEventListener("close", (event) => {
			if (!event.target.matches?.("prose-mirror")) return;
			// An editor says it changed only when it differs from how it opened, though it may have been saved since.
			this.#save(event.target);
			this.#drawMissed();
		});
		root.addEventListener("focusout", () => {
			if (!this.#missed) return;
			setTimeout(() => {
				const editors = this.#openEditors();
				if (this.#stale && editors.length && !editors.some((editor) => this.#inHand(editor))) this._finishWriting();
				this.#drawMissed();
			}, LEFT_DELAY);
		});
	}

	/**
	 * A field being written is saved from here alone: a named editor is a field of the form, and a
	 * whole-form submit made for some other field would send whatever the editor answers for its
	 * value just then, which on v13 leaves out what is typed in its HTML view.
	 *
	 * And with a redraw waiting, only the field just changed is sent: the rest of the form may still
	 * show what it held before, such as HP since lost to a blow, and a whole-form submit would
	 * write that back.
	 * @override
	 */
	_getSubmitData(updateData) {
		const data = super._getSubmitData(updateData);
		for (const editor of this.#openEditors()) delete data[this.#ownField(editor) ?? ""];
		if (!this.#stale) return data;
		const name = this.#changed;
		return name && Object.hasOwn(data, name) ? { [name]: data[name] } : {};
	}

	/** @override */
	_onChangeTab(event, tabs, active) {
		super._onChangeTab?.(event, tabs, active);
		this._finishWriting();
	}

	/** @override */
	async close(options) {
		this.#closing = true;
		try {
			this.#typed?.finish();
			this._finishWriting();
			// Closed under an editor still sending its last words, the sheet would take them with it unsaved.
			await Promise.all([...this.#leaving.values()].map((leaving) => leaving.shut));
			this.#missed = null;
			return await super.close(options);
		} finally {
			this.#closing = false;
			this.#stale = false;
		}
	}
};
