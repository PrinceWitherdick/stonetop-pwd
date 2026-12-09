import { describe, it, expect, vi, afterEach } from "vitest";
import { cardTime, changedKeys, chatModeIsPublic, currentChatMode, deletionEntry, getDragEventData, hasVideoExtension, imagePopout, imagePopoutTitle, serverClockMoved, serverNow, setAppOption, stampCardTime, syncServerClock, watchServerClock } from "../../module/utils/foundry-compat.js";
import { fakeServerClock, serverAnswering as server } from "../fakes/server-clock.js";

describe("deletionEntry", () => {
	afterEach(() => {
		// Restore the operator class that tests/setup.js installs, and clear the version stub.
		globalThis.foundry = { ...(globalThis.foundry ?? {}), data: { operators: { ForcedDeletion: class ForcedDeletion {} } } };
		delete globalThis.game;
	});

	it("uses a fresh ForcedDeletion INSTANCE on v14+ (key path unchanged)", () => {
		globalThis.game = { release: { generation: 14 } };
		const ForcedDeletion = foundry.data.operators.ForcedDeletion;
		const [key, val] = deletionEntry("flags.stonetop.checks.c1");
		expect(key).toBe("flags.stonetop.checks.c1");
		// Core removes a key only when the value is `instanceof ForcedDeletion` — the
		// class itself would NOT match, so we must hand back a `new` instance.
		expect(val).toBeInstanceOf(ForcedDeletion);
		// A nested key path is left intact for the instance form.
		const [key2, val2] = deletionEntry("flags.stonetop.arcana.minorDraw");
		expect(key2).toBe("flags.stonetop.arcana.minorDraw");
		expect(val2).toBeInstanceOf(ForcedDeletion);
	});

	it("uses the `-=leaf`/null form on v13 even though the operator class exists", () => {
		// v13 exposes ForcedDeletion but doesn't apply a nested one via update() — the key
		// would silently survive. Gate on the running generation, not the class's presence.
		globalThis.game = { release: { generation: 13 } };
		expect(foundry.data.operators.ForcedDeletion).toBeTypeOf("function");
		expect(deletionEntry("flags.stonetop.checks.c1")).toEqual(["flags.stonetop.checks.-=c1", null]);
		expect(deletionEntry("flags.stonetop.customFollowers.abc123")).toEqual(["flags.stonetop.customFollowers.-=abc123", null]);
	});

	it("falls back to the legacy `-=leaf`/null form on v12 (no sentinel)", () => {
		globalThis.game = { release: { generation: 12 } };
		foundry.data.operators = undefined;
		expect(deletionEntry("flags.stonetop.checks.c1")).toEqual(["flags.stonetop.checks.-=c1", null]);
		expect(deletionEntry("flags.stonetop.arcana.minorDraw")).toEqual(["flags.stonetop.arcana.-=minorDraw", null]);
	});
});

describe("getDragEventData", () => {
	afterEach(() => {
		delete globalThis.TextEditor;
		globalThis.foundry = { ...(globalThis.foundry ?? {}), data: { operators: { ForcedDeletion: class ForcedDeletion {} } } };
	});

	it("prefers the V13 namespaced TextEditor implementation", () => {
		const ev = {};
		const ns = vi.fn(() => ({ type: "Actor", uuid: "x" }));
		globalThis.foundry = { ...(globalThis.foundry ?? {}), applications: { ux: { TextEditor: { implementation: { getDragEventData: ns } } } } };
		globalThis.TextEditor = { getDragEventData: vi.fn(() => ({ type: "global" })) };

		expect(getDragEventData(ev)).toEqual({ type: "Actor", uuid: "x" });
		expect(ns).toHaveBeenCalledWith(ev);
		expect(globalThis.TextEditor.getDragEventData).not.toHaveBeenCalled();
	});

	it("falls back to the bare global when the namespaced impl is absent (v12)", () => {
		globalThis.foundry = { ...(globalThis.foundry ?? {}), applications: undefined };
		globalThis.TextEditor = { getDragEventData: vi.fn(() => ({ type: "global" })) };

		expect(getDragEventData({})).toEqual({ type: "global" });
	});
});

describe("hasVideoExtension", () => {
	afterEach(() => { delete globalThis.VideoHelper; });

	it("asks core's VideoHelper when one is reachable", () => {
		globalThis.VideoHelper = { hasVideoExtension: vi.fn(() => true) };
		expect(hasVideoExtension("wren.webp")).toBe(true);
		expect(globalThis.VideoHelper.hasVideoExtension).toHaveBeenCalledWith("wren.webp");
	});

	it("falls back to core's own extension list with no helper in reach", () => {
		expect(hasVideoExtension("wren.webm")).toBe(true);
		expect(hasVideoExtension("wren.mp4?v=2")).toBe(true);
		expect(hasVideoExtension("wren.webp")).toBe(false);
		expect(hasVideoExtension(null)).toBe(false);
	});
});

describe("setAppOption", () => {
	it("swaps in a fresh frozen copy for an ApplicationV2's frozen options", () => {
		const app = { options: Object.freeze({ src: "old.webp", window: { title: "Wren" } }) };

		setAppOption(app, "src", "new.webp");

		expect(app.options.src).toBe("new.webp");
		// The rest of the configuration survives the swap, and the copy stays frozen.
		expect(app.options.window.title).toBe("Wren");
		expect(Object.isFrozen(app.options)).toBe(true);
	});

	it("writes an AppV1 window's mutable options in place", () => {
		const options = { src: "old.webp" };
		const app = { options };

		setAppOption(app, "src", "new.webp");

		expect(app.options).toBe(options);
		expect(options.src).toBe("new.webp");
	});

	it("no-ops on an app with no options yet", () => {
		expect(() => setAppOption({}, "src", "new.webp")).not.toThrow();
		expect(() => setAppOption(null, "src", "new.webp")).not.toThrow();
	});
});

describe("imagePopout", () => {
	afterEach(() => { delete globalThis.ImagePopout; });

	/** Capture what the constructor was handed, the way core's own signature receives it. */
	function stubPopout() {
		const seen = [];
		globalThis.ImagePopout = class { constructor(...args) { seen.push(args); } };
		return seen;
	}

	it("passes the path as options.src, not as the first positional argument", () => {
		// The positional form still opens the window; it just logs "An ImagePopout image path
		// must be assigned to options.src." on every single open, and goes away in v15.
		const seen = stubPopout();
		imagePopout({ src: "worlds/mine/bryn.webp", title: "Bryn" });
		expect(seen).toHaveLength(1);
		expect(seen[0][0]).toEqual({ src: "worlds/mine/bryn.webp", window: { title: "Bryn" } });
		// One argument: a second would land in core's `_options`, which is only read on the
		// deprecated string path.
		expect(seen[0]).toHaveLength(1);
	});

	it("nests the title under `window`, where v13 reads it", () => {
		const seen = stubPopout();
		imagePopout({ src: "a.webp", title: "Tobin" });
		expect(seen[0][0].window).toEqual({ title: "Tobin" });
		expect(seen[0][0].title, "a top-level title re-triggers the deprecation").toBeUndefined();
	});

	it("omits the window entirely when there is no title to give it", () => {
		const seen = stubPopout();
		imagePopout({ src: "a.webp" });
		expect(seen[0][0]).toEqual({ src: "a.webp" });
	});

	it("never sends a size, which core overwrites from the image before first render", () => {
		const seen = stubPopout();
		imagePopout({ src: "a.webp", title: "T", width: 560, height: 620 });
		expect(seen[0][0]).not.toHaveProperty("position");
		expect(seen[0][0]).not.toHaveProperty("width");
		expect(seen[0][0]).not.toHaveProperty("height");
	});

	it("returns null rather than throwing when the global is absent", () => {
		expect(imagePopout({ src: "a.webp" })).toBeNull();
		expect(imagePopout()).toBeNull();
	});
});

describe("imagePopoutTitle", () => {
	it("reads the v13 location, and still finds a legacy top-level title", () => {
		expect(imagePopoutTitle({ options: { window: { title: "Wren" } } })).toBe("Wren");
		expect(imagePopoutTitle({ options: { title: "Wren" } })).toBe("Wren");
		expect(imagePopoutTitle({ options: {} })).toBe("");
		expect(imagePopoutTitle(null)).toBe("");
	});
});

describe("chatModeIsPublic", () => {
	const realGame = globalThis.game;
	afterEach(() => { globalThis.game = realGame; });
	const core = (generation, settings) => {
		globalThis.game = { release: { generation }, settings: { get: (scope, key) => (scope === "core" ? settings[key] : undefined) } };
	};

	it("reads v14's messageMode, never the deprecated rollMode", () => {
		core(14, { messageMode: "public", rollMode: "gmroll" });
		expect(chatModeIsPublic()).toBe(true);
		core(14, { messageMode: "gm", rollMode: "publicroll" });
		expect(chatModeIsPublic()).toBe(false);
	});

	it("reads v13's rollMode", () => {
		core(13, { rollMode: "publicroll" });
		expect(chatModeIsPublic()).toBe(true);
		core(13, { rollMode: "blindroll" });
		expect(chatModeIsPublic()).toBe(false);
	});

	it("counts a setting it cannot read as not public", () => {
		globalThis.game = { release: { generation: 14 }, settings: { get: () => { throw new Error("not registered"); } } };
		expect(chatModeIsPublic()).toBe(false);
		globalThis.game = undefined;
		expect(chatModeIsPublic()).toBe(false);
	});

	// The one reader under it: each core's own key, its own spelling, null when unreadable.
	it("reads the mode in each core's own spelling, and null when it cannot", () => {
		core(14, { messageMode: "ic", rollMode: "publicroll" });
		expect(currentChatMode()).toBe("ic");
		core(13, { messageMode: "public", rollMode: "gmroll" });
		expect(currentChatMode()).toBe("gmroll");
		core(13, {});
		expect(currentChatMode()).toBeNull();
		globalThis.game = { release: { generation: 14 }, settings: { get: () => { throw new Error("not registered"); } } };
		expect(currentChatMode()).toBeNull();
	});
});

// The reader update hooks share: every core's spelling of a write, read back to the plain key it acts on.
describe("changedKeys", () => {
	it("flattens nested and dotted changes alike", () => {
		expect(changedKeys({ system: { attributes: { hp: { value: 2 } } }, "flags.x.crew": 1 })).toEqual(["system.attributes.hp.value", "flags.x.crew"]);
		expect(changedKeys(null)).toEqual([]);
	});

	it("reads v13's deletion and replacement back to the key, and only a deletion paired with null", () => {
		expect(changedKeys({ flags: { x: { "-=stamp": null } } })).toEqual(["flags.x.stamp"]);
		expect(changedKeys({ "flags.x.==crew": { a: 1 } })).toEqual(["flags.x.crew.a"]);
		// A board key that merely starts with `-=` is an ordinary write.
		expect(changedKeys({ flags: { x: { "-=stamp": 3 } } })).toEqual(["flags.x.-=stamp"]);
	});
});

// serverNow used to read core's `game.time.serverTime`, which core's server answers with the milliseconds since
// the world launched. Stored as a date, every ledger row read as a moment on 1 January 1970.
describe("serverNow: a real date, on the server's clock", () => {
	const LOCAL = Date.UTC(2026, 11, 7, 12, 0, 0);
	let clock;
	afterEach(async () => {
		await clock?.restore();
		clock = null;
		delete globalThis.game;
	});

	it("never reads core's serverTime, which is the world's uptime", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		globalThis.game = { time: { serverTime: 9_000_000 } };
		expect(serverNow()).toBe(LOCAL);
	});

	it("is this machine's clock moved by what the server's Date header says", async () => {
		clock = await fakeServerClock({ local: LOCAL, ahead: 90_000 });
		expect(serverNow()).toBe(LOCAL + 90_000);
		clock.advance(5_000);
		expect(serverNow()).toBe(LOCAL + 95_000);
	});

	// The header is to the whole second: a machine it cannot tell from the server is not moved by rounding.
	it("leaves a clock alone that agrees with the server to within the header's second", async () => {
		clock = await fakeServerClock({ local: LOCAL + 400 });
		expect(await syncServerClock({ fetch: server(0), samples: 1 })).toBe(0);
		expect(serverNow()).toBe(LOCAL + 400);
	});

	it("narrows the offset from samples taken at different points within the second", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		// The server is 30.6 s ahead. One answer only says between 30 and 31 s; the next, 600 ms on in this
		// machine's second, ticks over in the server's and settles it.
		const fetch = server(30_600);
		const offset = await syncServerClock({ fetch, samples: 2, wait: async () => clock.advance(400) });
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(offset).toBe(30_600);
	});

	it("passes over an answer a cache gave, and keeps the offset it had when nothing answers", async () => {
		clock = await fakeServerClock({ local: LOCAL, ahead: 60_000 });
		expect(await syncServerClock({ fetch: server(-3_600_000, { age: "12" }), samples: 1 })).toBe(60_000);
		const down = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
		expect(await syncServerClock({ fetch: down, samples: 2, wait: async () => {} })).toBe(60_000);
		expect(serverNow()).toBe(LOCAL + 60_000);
	});

	// Varnish and some proxies put `Age: 0` on every fresh answer: skipping it would never learn the offset.
	it("uses an answer whose Age is 0", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		expect(await syncServerClock({ fetch: server(45_000, { age: "0" }), samples: 1 })).toBe(45_000);
	});

	// The ready sync starts after the init one; the init one's slow answer must not land on top of it.
	it("never lets an older sync overwrite a newer one", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		let answerOld;
		const slow = vi.fn(() => new Promise(resolve => { answerOld = resolve; }));
		const older = syncServerClock({ fetch: slow, samples: 1 });
		await syncServerClock({ fetch: server(20_000), samples: 1 });
		answerOld(await server(-50_000)());
		expect(await older).toBe(20_000);
		expect(serverNow()).toBe(LOCAL + 20_000);
	});

	// Sleep, NTP or a hand-set clock moves Date.now and not the monotonic clock: the offset learned before is stale.
	it("asks again only once this machine's clock has been stepped", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		vi.useFakeTimers({ toFake: ["setInterval"] });
		try {
			const sync = vi.fn(async () => 0);
			const check = watchServerClock({ every: 60_000, sync });
			check();
			expect(serverClockMoved()).toBe(false);
			expect(sync).not.toHaveBeenCalled();
			clock.advance(40_000);
			expect(serverClockMoved()).toBe(true);
			vi.advanceTimersByTime(60_000);
			expect(sync).toHaveBeenCalledTimes(1);
		} finally {
			vi.clearAllTimers();
			vi.useRealTimers();
		}
	});

	// A host whose answers are never usable (a cache stamping `Age` on all of them) was asked three times a
	// minute all session, and a request that hung stacked one more sync on it every minute.
	it("asks one sync at a time, and backs off while the server's answers go unused", async () => {
		clock = await fakeServerClock({ local: LOCAL });
		clock.advance(40_000);
		vi.useFakeTimers({ toFake: ["setInterval"] });
		try {
			let finish;
			const hung = vi.fn(() => new Promise(resolve => { finish = resolve; }));
			watchServerClock({ every: 60_000, sync: hung });
			await vi.advanceTimersByTimeAsync(3 * 60_000);
			expect(hung).toHaveBeenCalledTimes(1);
			finish(0);
			vi.clearAllTimers();

			const unused = vi.fn(async () => 0);
			watchServerClock({ every: 60_000, sync: unused });
			const asksBy = async minutes => {
				for (let i = 0; i < minutes; i++) await vi.advanceTimersByTimeAsync(60_000);
				return unused.mock.calls.length;
			};
			// Asked at 1, then 2, 4 and 8 checks apart.
			expect(await asksBy(1)).toBe(1);
			expect(await asksBy(1)).toBe(1);
			expect(await asksBy(1)).toBe(2);
			expect(await asksBy(4)).toBe(3);
			expect(await asksBy(7)).toBe(3);
			expect(await asksBy(1)).toBe(4);
		} finally {
			vi.clearAllTimers();
			vi.useRealTimers();
		}
	});

	// The step is seen once: had the unanswered sync moved the anchor, the old offset stood for the session.
	it("asks again at the next check when the sync after a step got no answer", async () => {
		clock = await fakeServerClock({ local: LOCAL, ahead: 180_000 });
		clock.advance(180_000);
		expect(serverClockMoved()).toBe(true);
		const down = vi.fn(async () => { throw new TypeError("Failed to fetch"); });
		await syncServerClock({ fetch: down, samples: 2, wait: async () => {} });
		expect(serverClockMoved()).toBe(true);
		// The machine's clock now agrees with the server's.
		expect(await syncServerClock({ fetch: server(0), samples: 1 })).toBe(0);
		expect(serverClockMoved()).toBe(false);
	});
});

// A record dated by its own card must read as no older than that card, to the millisecond.
describe("cardTime", () => {
	let clock;
	afterEach(async () => { await clock?.restore(); clock = null; });

	it("is the card's own timestamp, and serverNow without a card", async () => {
		clock = await fakeServerClock({ ahead: 30_000 });
		expect(cardTime({ timestamp: 1_765_000_000_123 })).toBe(1_765_000_000_123);
		expect(cardTime(null)).toBe(clock.server);
		expect(cardTime({})).toBe(clock.server);
	});
});

// Core dates a card by the posting machine's own clock, and the server keeps it: a slow clock filed a
// love letter's answer as older than the letter. Every new card is dated by serverNow() instead.
describe("stampCardTime", () => {
	let clock;
	afterEach(async () => { await clock?.restore(); clock = null; });

	it("dates a new card on the server's clock", async () => {
		clock = await fakeServerClock({ ahead: 30_000 });
		const message = { updateSource: vi.fn() };
		stampCardTime(message, {});
		expect(message.updateSource).toHaveBeenCalledWith({ timestamp: clock.server });
	});

	it("leaves a timestamp the caller set", () => {
		const message = { updateSource: vi.fn() };
		stampCardTime(message, { timestamp: 1_765_000_000_123 });
		expect(message.updateSource).not.toHaveBeenCalled();
	});
});
