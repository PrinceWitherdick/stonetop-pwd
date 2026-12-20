// Version shims for Foundry APIs that moved or changed across v12–v14. Keeping the
// branching in one place means new call sites pick the right form automatically and
// a future "drop v12" cleanup is a single edit rather than a hunt.

/**
 * Resolve a drag event's payload. V13 moved TextEditor under
 * `foundry.applications.ux` and deprecated the bare global; prefer the namespaced
 * implementation, fall back to the global on older cores.
 * @param {DragEvent} ev
 */
export function getDragEventData(ev) {
	const textEditor = foundry?.applications?.ux?.TextEditor?.implementation;
	return textEditor?.getDragEventData?.(ev) ?? globalThis.TextEditor?.getDragEventData?.(ev);
}

/**
 * Is this world's launch aware of an Actor subtype?
 *
 * `game.model` (what `Actor.TYPES` reads and what the document validator checks a `type` against)
 * is built by the SERVER from the system manifest at WORLD LAUNCH, so a table that updated the
 * system and pressed F5 is running new code against an old type list, and a create throws a
 * DataModelValidationError that says nothing about relaunching. True when the list is unavailable
 * (older cores, the unit tests), so this only ever stops a create it is sure would fail.
 * @param {string} type
 * @returns {boolean}
 */
export function isActorTypeAvailable(type) {
	const types = globalThis.game?.documentTypes?.Actor;
	return !Array.isArray(types) || types.includes(type);
}

/**
 * Does this path point at a video rather than a still image? V13 moved VideoHelper under
 * `foundry.helpers.media`; fall back to the global, then to the extension list core itself
 * uses (which also covers a headless test with no Foundry globals at all).
 * @param {string} path
 * @returns {boolean}
 */
export function hasVideoExtension(path) {
	const helper = globalThis.foundry?.helpers?.media?.VideoHelper ?? globalThis.VideoHelper;
	if (typeof helper?.hasVideoExtension === "function") return !!helper.hasVideoExtension(path);
	return /\.(webm|mp4|m4v|ogv)(\?|#|$)/i.test(String(path));
}

/**
 * The configured FilePicker class. V13 moved it under `foundry.applications.apps` and routes
 * subclassing through `.implementation`; older cores expose the bare global. Returns undefined
 * in a headless test with no Foundry globals, so callers can guard.
 * @returns {typeof FilePicker|undefined}
 */
export function filePicker() {
	const moved = globalThis.foundry?.applications?.apps?.FilePicker;
	return moved?.implementation ?? moved ?? globalThis.FilePicker;
}

/**
 * Write one file and answer with the path it can be fetched from, or null if it was not written.
 *
 * Here, with the other host-and-version shims, because BOTH of the awkward parts are the host's
 * doing and neither is discoverable from the call site:
 *
 * A REJECTED upload does not throw. Foundry's own FilePicker returns false when the server answers
 * with an error and undefined when it answers without a path, and The Forge's replacement returns
 * false on every failure path it has (a quota, a bad response, an asset the API refused to
 * create). A caller that reads the result as a path gets a falsy value and, if it papers over that
 * with a rebuilt path, hands back the name of a file nobody wrote — which is how a run reports
 * "rebuilt 143 pictures" having saved none, and how a token ends up stamped with a permanently
 * broken image. Null is the one answer that cannot be mistaken for success.
 *
 * And where the file LANDS is the server's call, not ours. Off the data path (The Forge's Assets
 * Library) `result.path` is the only thing that names it correctly, so it is believed whenever it
 * is given; the rebuilt path is for a FilePicker that reports success without one.
 *
 * `notify: false` throughout: every caller reports its own outcome, and a per-file core toast in a
 * 140-file batch is a wall of them.
 *
 * @returns {Promise<string|null>} the fetchable path, or null if the upload was refused.
 */
export async function uploadFile(source, dir, file, options = { overwrite: true }) {
	const FP = filePicker();
	const result = await FP.upload(source, dir, file, options, { notify: false });
	if (!result) return null;
	return result.path || `${dir}/${file.name}`;
}

/**
 * Make sure a data directory exists, so an upload into it has somewhere to land.
 *
 * Here with `uploadFile` because it is the same kind of fact and just as undiscoverable from the
 * call site: `createDirectory` THROWS when the folder is already there, so the ordinary case is
 * an exception. A caller that does not know that either crashes on the second run or wraps it in
 * a try/catch that also swallows the real failures. Swallowing is still the right answer, because
 * the only thing that matters is whether the upload afterwards succeeds, and `uploadFile`
 * already answers that honestly.
 */
export async function ensureDataDir(dir) {
	try { await filePicker()?.createDirectory("data", dir, {}); }
	catch { /* already there, or the host will refuse the upload and say so */ }
}

/**
 * Repoint one key of a rendered Application's `options`. ApplicationV2 hands out a frozen
 * options object (`this.options = Object.freeze(...)`), so assigning a key through it throws
 * under strict mode — but the field holding it is a plain writable property, so swap in a
 * fresh frozen copy. AppV1 windows keep a mutable object and are written in place. Needed
 * because a re-render reads its state back off `options`, so a change that skips it is lost.
 * @param {Application} app
 * @param {string} key
 * @param {*} value
 */
export function setAppOption(app, key, value) {
	const options = app?.options;
	if (!options) return;
	if (Object.isFrozen(options)) app.options = Object.freeze({ ...options, [key]: value });
	else options[key] = value;
}

/**
 * Build an ImagePopout, in the shape v13 wants.
 *
 * v13 made ImagePopout an ApplicationV2 and moved both of its inputs: the path from the first
 * positional argument to `options.src`, and the window title to `options.window.title`. The old
 * `new ImagePopout(src, {title})` still opens the window — it just logs two deprecation warnings
 * every time it does, and the shim is scheduled for removal in v15. This system is v13+ only, so
 * there is no older shape to keep.
 *
 * NO width/height, deliberately. ImagePopout's `_preFirstRender` assigns over `options.position`
 * wholesale with dimensions measured from the image itself (falling back to 480x480), so a size
 * passed in here is discarded before the window is ever drawn. Offering the parameter would only
 * invite callers to keep setting one that does nothing — the old call sites all did.
 *
 * Returns null where the global is absent (a test env, a core that renamed it), so callers can
 * hand the result on and let a missing window be a missing window rather than a throw.
 *
 * @param {{src: string, title?: string}} opts
 */
export function imagePopout({ src, title } = {}) {
	const Popout = globalThis.ImagePopout;
	if (!Popout) return null;
	return new Popout(title == null ? { src } : { src, window: { title } });
}

/** An open ImagePopout's window title, across the same move. */
export function imagePopoutTitle(popout) {
	return popout?.options?.window?.title ?? popout?.options?.title ?? "";
}

/**
 * Render a Handlebars template file to HTML. V13 moved `renderTemplate` under
 * `foundry.applications.handlebars` and deprecated the bare global; prefer the namespaced
 * implementation and fall back to the global on older cores.
 * @param {string} path  System-relative template path (as passed to loadTemplates).
 * @param {object} data  The template's context.
 * @returns {Promise<string>}
 */
export function renderTemplate(path, data) {
	const handlebars = globalThis.foundry?.applications?.handlebars;
	if (typeof handlebars?.renderTemplate === "function") return handlebars.renderTemplate(path, data);
	return globalThis.renderTemplate(path, data);
}

/**
 * Fetch, compile and register Handlebars templates, across the same v13 move as `renderTemplate`.
 * @param {string[]|Record<string, string>} paths  a list of paths, or partial id -> path
 * @returns {Promise<Function[]>}
 */
export function loadTemplates(paths) {
	const handlebars = globalThis.foundry?.applications?.handlebars;
	if (typeof handlebars?.loadTemplates === "function") return handlebars.loadTemplates(paths);
	return globalThis.loadTemplates(paths);
}

/**
 * Enrich stored HTML for display (resolves `@UUID` links, inline rolls, etc.).
 * V13 moved TextEditor under `foundry.applications.ux`; on older cores (or before
 * it's ready) fall back to the raw value so callers always get a usable string.
 * @param {string} value
 * @param {object} [options]  Passed through to TextEditor.enrichHTML (e.g. `{ secrets: false }`).
 * @returns {Promise<string>}
 */
export async function enrichHTML(value, options) {
	const textEditor = foundry?.applications?.ux?.TextEditor;
	if (!textEditor?.enrichHTML) return value ?? "";
	return textEditor.enrichHTML(value ?? "", options);
}

/**
 * Build the `document.update()` entry that deletes `keyPath`. Only **v14+** removes a
 * key when the update value is a fresh `new ForcedDeletion()` INSTANCE (the core deletes
 * a key only when its value is `instanceof ForcedDeletion`), and only v14+ warns on the
 * legacy `-=` syntax. v13 exposes the same operator class, but a nested ForcedDeletion
 * value passed to `Document#update` for an object-typed flag is NOT applied there — the
 * key silently survives with no error (this is why followers wouldn't delete/hand off on
 * v13). v13 and earlier delete reliably via the `-=` leaf-key prefix, which the codebase
 * already uses directly elsewhere. So reach for the operator only on v14+ (gated on the
 * running generation, not merely the class's existence) and use `-=` below it. Returns
 * `[updateKey, value]` for whichever form this core actually applies.
 * @param {string} keyPath  Dotted path to the key to delete (e.g. "flags.stonetop.checks.c1").
 * @returns {[string, *]}
 */
export function deletionEntry(keyPath) {
	const ForcedDeletion = foundry.data?.operators?.ForcedDeletion;
	if (ForcedDeletion && coreGeneration() >= 14) return [keyPath, new ForcedDeletion()];
	const i = keyPath.lastIndexOf(".");
	return [`${keyPath.slice(0, i + 1)}-=${keyPath.slice(i + 1)}`, null];
}

/** `deletionEntry` as a one-key update object, ready to pass to `update()` or spread into a bigger one. */
export function deletionUpdate(keyPath) {
	return Object.fromEntries([deletionEntry(keyPath)]);
}

/**
 * Fold a flat update fragment (`{ "dotted.path": value }`) into a pending `changes` object, as a
 * preUpdate hook does when it adds to the write it is looking at.
 * @param {object} changes
 * @param {object|null|undefined} fragment
 */
export function foldUpdate(changes, fragment) {
	for (const [key, value] of Object.entries(fragment ?? {})) foundry.utils.setProperty(changes, key, value);
}

/**
 * Build the `document.update()` entry that REPLACES `keyPath` with `value` outright instead of
 * merging into what is stored there: the way to change a stored value's SHAPE (a list becoming an
 * object keyed by id) without the server's merge folding one into the other. v14 takes a
 * `ForcedReplacement` and deprecates the `==` key prefix; v13 knows only the prefix. Gated on the
 * running generation, as `deletionEntry` is above. Returns `[updateKey, value]`.
 *
 * @param {string} keyPath  Dotted path to the value to replace (e.g. "system.entries").
 * @param {*} value
 * @returns {[string, *]}
 */
export function replacementEntry(keyPath, value) {
	const ForcedReplacement = foundry.data?.operators?.ForcedReplacement;
	if (ForcedReplacement?.create && coreGeneration() >= 14) return [keyPath, ForcedReplacement.create(value)];
	const i = keyPath.lastIndexOf(".");
	return [`${keyPath.slice(0, i + 1)}==${keyPath.slice(i + 1)}`, value];
}

/** A v14 ForcedDeletion operator (`deletionEntry`'s v14 spelling), which is never a value to show. */
export function isForcedDeletion(value) {
	const ForcedDeletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
	return !!ForcedDeletion && value instanceof ForcedDeletion;
}

/** Milliseconds to add to this machine's clock to read the server's. Set by syncServerClock. */
let serverClockOffset = 0;
/** How many syncs have started, and which of them last set the offset: an older one never overwrites a newer. */
let syncsStarted = 0;
let syncApplied = 0;
/**
 * This machine's clock less its monotonic one, when the sync that last set the offset started: it moves
 * when the clock is stepped. A sync that heard nothing leaves it, so the next check asks again.
 */
let clockAnchor = null;

/**
 * When something happened, as a real date on the server's clock: two machines' own clocks can sit
 * minutes apart, which ordered a GM's rows and a player's wrongly. This machine's clock until
 * syncServerClock has heard from the server, and outside a running game (tests).
 *
 * ⚠ NEVER core's `game.time.serverTime`. Core's server answers that with the milliseconds since the
 * WORLD LAUNCHED (`Date.now() - launchTime`), not the time of day: stored as a date it read as a
 * moment on 1 January 1970, and a relaunch set it back to zero. Guarded by foundry-compat.test.js.
 */
export function serverNow() {
	return Date.now() + serverClockOffset;
}

/**
 * When a chat card was posted: its own `timestamp`, which stampCardTime puts on the server's clock, so
 * it compares straight with a serverNow() stamp. serverNow without a card.
 * Guarded by tests/utils/foundry-compat.test.js, "cardTime".
 */
export function cardTime(message) {
	return Number(message?.timestamp) || serverNow();
}

/**
 * A `preCreateChatMessage` handler: date a new card by serverNow(). Core's `timestamp` defaults to
 * `Date.now` on the posting client and the server keeps it, so a player whose clock ran slow posted
 * cards older than a serverNow() stamp taken before them (a love letter's answer read as sent before
 * the letter). A timestamp the caller set is left alone.
 * Guarded by tests/utils/foundry-compat.test.js, "stampCardTime".
 */
export function stampCardTime(message, data) {
	if (data?.timestamp != null) return;
	message?.updateSource?.({ timestamp: serverNow() });
}

/** How long one clock request may take: a request left hanging would hold its sync, and the watcher's, open for good. */
const CLOCK_REQUEST_TIMEOUT_MS = 5000;
/** How far apart the clock samples are taken: different points within the header's whole second. */
const CLOCK_SAMPLE_GAP_MS = 350;
/** Bounds this close need no more samples: a stamp is not read finer than this. */
const CLOCK_SETTLED_MS = 50;

/**
 * Learn how far this machine's clock is from the server's, from the `Date` header of a few
 * requests to it. Never throws: with no answer, serverNow stays on this machine's clock.
 *
 * The header is to the whole second, so each answer only BOUNDS the offset: the server read its
 * clock somewhere within that second, and somewhere between this machine sending and hearing back.
 * Samples taken at different points within the second narrow the bounds between them. The offset
 * is the one inside the bounds nearest zero, so a machine whose clock already agrees with the
 * server's, as far as the header can tell, is left alone rather than moved by rounding.
 *
 * A response a cache answered (an `Age` above 0) holds the cache's old `Date`, and is not used. `Age: 0`
 * is a fresh answer: Varnish and some proxies add it to every response, and skipping those would never
 * learn the offset at all.
 *
 * Guarded by tests/utils/foundry-compat.test.js, "serverNow: a real date, on the server's clock".
 *
 * @param {object}   [options]
 * @param {Function} [options.fetch]    the fetch to use
 * @param {string}   [options.url]      where to ask; any answer, even an error page, carries a Date
 * @param {number}   [options.samples]  how many answers to take
 * @param {Function} [options.wait]     how to pause between samples
 * @returns {Promise<number>} the offset now in use
 */
export async function syncServerClock({
	fetch = globalThis.fetch,
	url = globalThis.foundry?.utils?.getRoute?.("api/status") ?? "/api/status",
	samples = 3,
	wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
	const generation = ++syncsStarted;
	const anchor = localClockDrift();
	let low = -Infinity;
	let high = Infinity;
	for (let i = 0; i < samples; i++) {
		if (i) await wait(CLOCK_SAMPLE_GAP_MS);
		let sent, heard, response;
		try {
			sent = Date.now();
			const signal = globalThis.AbortSignal?.timeout?.(CLOCK_REQUEST_TIMEOUT_MS);
			response = await fetch(url, { method: "HEAD", cache: "no-store", ...(signal ? { signal } : {}) });
			heard = Date.now();
		} catch {
			continue;
		}
		if (Number(response?.headers?.get?.("age")) > 0) continue;
		const stamped = Date.parse(response?.headers?.get?.("date") ?? "");
		if (!Number.isFinite(stamped)) continue;
		const sampleLow = stamped - heard;
		const sampleHigh = stamped + 1000 - sent;
		// Bounds that no longer meet mean a clock moved between samples: the latest answer is the truth.
		if (sampleLow > high || sampleHigh < low) [low, high] = [sampleLow, sampleHigh];
		else [low, high] = [Math.max(low, sampleLow), Math.min(high, sampleHigh)];
		if (high - low <= CLOCK_SETTLED_MS) break;
	}
	if (Number.isFinite(low) && Number.isFinite(high) && generation > syncApplied) {
		serverClockOffset = Math.min(Math.max(0, low), high);
		syncApplied = generation;
		clockAnchor = anchor;
	}
	return serverClockOffset;
}

/** The most checks between two asks while the server's answers go unused: half an hour at a minute a check. */
const CLOCK_BACKOFF_MAX = 32;
/** A clock step this large since the last sync is worth asking the server again. */
const CLOCK_STEP_MS = 1000;

function localClockDrift() {
	const monotonic = globalThis.performance?.now?.();
	return Number.isFinite(monotonic) ? Date.now() - monotonic : null;
}

/**
 * Whether this machine's clock has been stepped since the offset was last learned (waking from sleep, an
 * NTP correction, someone setting it by hand), so that offset no longer holds. Read against the monotonic
 * clock, which no step moves; true too until a sync has heard from the server.
 */
export function serverClockMoved() {
	const drift = localClockDrift();
	if (clockAnchor == null || drift == null) return clockAnchor == null;
	return Math.abs(drift - clockAnchor) > CLOCK_STEP_MS;
}

/**
 * Keep serverNow right for the rest of the session: ask the server again whenever this machine's clock has
 * been stepped, looked for every `every` ms and whenever the page is shown again. A check that finds
 * nothing moved sends nothing; a sync the server did not answer is asked again at a later check, or a
 * stale offset would stand until the next step. One sync at a time, and each one that still left the clock
 * unlearned doubles the checks skipped before the next (up to CLOCK_BACKOFF_MAX), so a host whose answers
 * are never usable (a cache stamping `Age` on all of them) is not asked three times a minute all session.
 * Guarded by tests/utils/foundry-compat.test.js, "serverNow: a real date, on the server's clock".
 *
 * Starts no sync itself: the caller runs the first (stonetop.js's ready hook).
 *
 * @param {object}   [options]
 * @param {number}   [options.every]  how often to look, in ms
 * @param {Function} [options.sync]   what to run when the clock has moved
 * @returns {Function} the check, for a caller that wants to run one now
 */
export function watchServerClock({ every = 60_000, sync = syncServerClock } = {}) {
	let running = false;
	let failures = 0;
	let skip = 0;
	const check = () => {
		if (running || !serverClockMoved()) return;
		if (skip > 0) { skip--; return; }
		running = true;
		let asked;
		try { asked = sync(); } catch { /* counted as unanswered below */ }
		Promise.resolve(asked)
			.catch(() => {})
			.finally(() => {
				running = false;
				if (serverClockMoved()) {
					failures++;
					skip = Math.min(2 ** failures, CLOCK_BACKOFF_MAX) - 1;
				} else failures = skip = 0;
			});
	};
	setInterval(check, every);
	globalThis.document?.addEventListener?.("visibilitychange", () => {
		if (globalThis.document.visibilityState === "visible") check();
	});
	return check;
}

/**
 * READ ONE BACK: given an update entry, the plain path it deletes, or null when it is an ordinary
 * write of a value.
 *
 * ⚠ IT LIVES HERE, BESIDE ITS MAKER, and that is the whole point of it. `deletionEntry` above
 * spells a deletion two different ways depending on which core is running, so anything that has to
 * RECOGNISE one — undoing a write, say, which has to tell a rubbed-out person from a moved one —
 * has to know both spellings. Written out at the call site it would be a second copy of that
 * decision, kept in step with this one by nobody, and the failure is silent: a client whose reader
 * knows only the v14 spelling reads every v13 deletion as an ordinary write of `null`, and undoing
 * it would put a `null` into the document where a key used to be.
 *
 * @param {string} keyPath  the update key.
 * @param {*} value  the value it was given.
 * @returns {string|null}  the dotted path that entry removes, with no `-=` left on it.
 */
export function deletionTarget(keyPath, value) {
	if (typeof keyPath !== "string" || !keyPath) return null;
	if (isForcedDeletion(value)) return keyPath;
	const i = keyPath.lastIndexOf(".");
	const leaf = keyPath.slice(i + 1);
	// ⚠ THE VALUE IS PART OF THE QUESTION. A person on this board could be named `-=x`; only the
	// pairing of that leaf with a `null` is the deletion this core's `deletionEntry` writes.
	if (value !== null || !leaf.startsWith("-=")) return null;
	return `${keyPath.slice(0, i + 1)}${leaf.slice(2)}`;
}

/**
 * The plain dotted paths an update's change object touches, for a hook asking "did this write reach X?".
 * Each core's spellings read back to the key they act on, beside their makers for the reason `deletionTarget`
 * gives: v13's `-=key` deletion (via `deletionTarget`) and its `==key` replacement (`replacementEntry`, whose
 * object value flattens out under it, so the `==` can sit mid-path). v14's operators keep the plain key.
 * @param {object|null|undefined} changes  nested, dotted, or both, as core hands an update hook.
 * @returns {string[]}
 */
export function changedKeys(changes) {
	const flat = globalThis.foundry?.utils?.flattenObject?.(changes ?? {}) ?? {};
	return Object.entries(flat).map(([key, value]) => {
		const path = deletionTarget(key, value) ?? key;
		return path.includes("==") ? path.split(".").map(part => (part.startsWith("==") ? part.slice(2) : part)).join(".") : path;
	});
}

/**
 * The compendium-source uuid a world document was imported from: v14 stamps
 * `_stats.compendiumSource` at import time; older cores used the legacy `flags.core.sourceId`
 * flag. Returns null for a hand-made world document that never came from a compendium.
 * Works on real Documents and on plain index rows (reads properties, never calls the doc).
 * @param {object} doc
 * @returns {string|null}
 */
export function compendiumSourceOf(doc) {
	return doc?._stats?.compendiumSource ?? doc?.flags?.core?.sourceId ?? null;
}

/**
 * One context-menu entry that both cores read.
 *
 * v14 reads `label` / `visible` / `onClick(event, target)` and warns (once) about the v13 names;
 * v13 reads only `name` / `condition` / `callback(target)`. An entry carrying BOTH spellings is read
 * by each core in its own, and v14 raises no warning when the new names are present beside the old.
 * Both build a sidebar tab's menu with `jQuery: false`, so the target is an HTMLElement in either.
 *
 * The icon goes in as a whole `<i>` element: v13 inserts `icon` as HTML, and v14 parses a string
 * that starts with `<` the same way.
 *
 * @param {object} p
 * @param {string} p.label  an i18n key (each core localizes it)
 * @param {string} p.icon   Font Awesome classes, e.g. "fa-solid fa-trash"
 * @param {(target: HTMLElement) => boolean} [p.visible]
 * @param {(target: HTMLElement) => unknown} p.run
 */
export function contextMenuEntry({ label, icon, visible = () => true, run }) {
	const shown = target => !!visible(target);
	return {
		label,
		name: label,
		icon: `<i class="${icon}"></i>`,
		visible: shown,
		condition: shown,
		onClick: (event, target) => run(target),
		callback: target => run(target),
	};
}

/** The world actor an Actors sidebar row stands for (a context menu entry's `target`), or null. */
export function actorOfSidebarRow(target) {
	return globalThis.game?.actors?.get?.(target?.dataset?.entryId) ?? null;
}

/** The world item an Items sidebar row stands for (a context menu entry's `target`), or null. */
export function itemOfSidebarRow(target) {
	return globalThis.game?.items?.get?.(target?.dataset?.entryId) ?? null;
}

/**
 * Move tokens straight to new places in one write, through walls, with no animation along the way:
 * core's "displace" movement, which is how a GM rearranges a map rather than how a token walks.
 *
 * v14 batches this as `Scene#moveTokens`. v13 has no batch, but its own `TokenDocument#move` is an
 * empty update carrying the movement in `options.movement[id]`, so the same update over several
 * tokens is that call, batched. Never the `teleport` update option, which both cores deprecate.
 *
 * @param {Scene} scene
 * @param {Array<{id: string, x: number, y: number}>} moves  top-left corners, already snapped
 */
export function displaceTokens(scene, moves) {
	const list = (Array.isArray(moves) ? moves : []).filter(m => m?.id);
	if (!scene || !list.length) return Promise.resolve(null);
	const instruction = ({ x, y }) => ({
		waypoints: [{ x, y, action: "displace", snapped: true }],
		method: "api",
		autoRotate: false,
		showRuler: false,
		constrainOptions: { ignoreWalls: true, ignoreCost: true },
	});
	if (typeof scene.moveTokens === "function") {
		return scene.moveTokens(Object.fromEntries(list.map(m => [m.id, instruction(m)])));
	}
	return scene.updateEmbeddedDocuments("Token", list.map(m => ({ _id: m.id })), {
		movement: Object.fromEntries(list.map(m => [m.id, instruction(m)])),
	});
}

/**
 * Resolve a uuid without awaiting, for a chat render, a sheet's getData, or anywhere else that
 * cannot go async. Null rather than a throw for anything missing: `fromUuidSync` THROWS on an
 * EMBEDDED document's uuid instead of answering null, and `{strict: false}` does not cover that,
 * which is the whole reason this wrapper exists. Read through `globalThis` so a Foundry-free
 * unit test just gets null.
 */
export function resolveSync(uuid) {
	try { return globalThis.fromUuidSync?.(uuid, { strict: false }) ?? null; } catch { return null; }
}

/**
 * Who asked, for a User query a player sends to the GM's client. v14 names the asker in the
 * query's context; v13 hands the handler only `{timeout}`, so the id the asker put in the data
 * is read instead. That id is the sender's OWN WORD, so it is never taken for a GM's: a player
 * claiming to be one would otherwise be handed a GM's authority over the thing being asked for.
 *
 * `allowGm` takes a claimed GM's id all the same. Only for an ask a person still reads and answers yes or no
 * before anything is spent (owner-ask.js#answerOwnerAsk): there, refusing it left a GM's ask on v13 refused
 * without a word (a GM's Recover for a PC under another player's Blessed never got the Stock, nor another
 * player's supplies).
 *
 * @param {object} data  the query payload, carrying {userId} for v13
 * @param {{user?: object}} context  core's query context, naming who asked (v14 only)
 * @param {object} [users]  the users collection to resolve a claimed id against
 * @param {{allowGm?: boolean}} [options]
 * @returns {object|null}  the asking user (non-GM unless `allowGm`), or null
 */
export function queryAsker(data, context = {}, users = globalThis.game?.users, { allowGm = false } = {}) {
	if (context?.user) return context.user;
	const claimed = typeof data?.userId === "string" ? users?.get?.(data.userId) : null;
	return claimed && (allowGm || !claimed.isGM) ? claimed : null;
}

/**
 * Ask the GM's client a User query (the other half of queryAsker), answering `fallback` when there is
 * no GM or it could not answer: a timeout, or an error on its side, logged as "could not `what`".
 * `timeout` is how long it waits (ms), ten seconds unless the query needs longer.
 *
 * @param {User|null} gm  the active GM
 * @param {string} query
 * @param {object} data
 * @param {{fallback?: *, what?: string, timeout?: number}} [options]
 */
export async function askGMClient(gm, query, data, { fallback = null, what = "answer", timeout = 10000 } = {}) {
	if (!gm) return fallback;
	try {
		return await gm.query(query, data, { timeout });
	} catch (err) {
		console.warn(`Stonetop | the GM's client could not ${what}`, err);
		return fallback;
	}
}

/**
 * Resolve on the next `hook`, or after `ms` when it never fires (a render that failed, a window closed before it
 * drew). Whichever comes first drops the other, so no listener is left waiting.
 *
 * @param {string} hook
 * @param {number} ms
 * @returns {Promise<void>}
 */
export function hookOrTimeout(hook, ms) {
	return new Promise(resolve => {
		const finish = () => {
			Hooks.off(hook, hookId);
			clearTimeout(timer);
			resolve();
		};
		const hookId = Hooks.once(hook, finish);
		const timer = setTimeout(finish, ms);
	});
}

/** Core's ownership numbers, read through a function so a module using them imports cleanly outside Foundry. */
export function ownershipLevels() {
	return globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS ?? { INHERIT: -1, NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };
}

/** The running core's generation (13, 14...), or 0 when it cannot be read. */
export function coreGeneration() {
	return Number(globalThis.game?.release?.generation) || 0;
}

/**
 * Roll#toMessage's options for a roll whispered to a list the caller names. Core reads the mode from
 * the SECOND argument: v14 as `messageMode`, where "gm" keeps a whisper list it is handed; v13 as the
 * legacy `rollMode`, where "gmroll" whispers to every GM. v14 still accepts the legacy key, but with
 * a deprecation warning on every roll, so each core gets its own spelling.
 */
export function privateMessageModeOptions() {
	return coreGeneration() >= 14 ? { messageMode: "gm" } : { rollMode: "gmroll" };
}

/**
 * This client's chat mode, as its own core spells it: v14 keeps it in `core.messageMode` ("public",
 * "gm", "blind", "self", "ic"), and still answers the old `core.rollMode` key, but with a deprecation
 * warning on every read; v13 has only `core.rollMode` ("publicroll", "gmroll", "blindroll",
 * "selfroll"). Null when it cannot be read. The one place either key is read for the client's mode.
 *
 * @returns {string|null}
 */
export function currentChatMode() {
	try {
		const settings = globalThis.game?.settings;
		return settings?.get?.("core", coreGeneration() >= 14 ? "messageMode" : "rollMode") ?? null;
	} catch {
		return null;
	}
}

/**
 * Is this client's chat set to post for everyone (`currentChatMode` is v14's "public" or v13's
 * "publicroll")? Anything unreadable is NOT public: this is asked before showing something the table
 * would otherwise not have seen, and the safe mistake is keeping a whispered roll whispered.
 */
export function chatModeIsPublic() {
	return currentChatMode() === (coreGeneration() >= 14 ? "public" : "publicroll");
}
