// renderAfterWrite repaints a sheet whether its write landed or not, and says so when it did not.
// Written bare (`await write; this.render(false)`), a rejection skips the repaint and the sheet keeps
// showing a change that never stored. The character sheet's own pins are render-after-writes.test.js.

import fs from "node:fs";
import { describe, it, expect, vi, afterEach } from "vitest";
import { noteDrawAsked, renderAfterWrite } from "../../module/utils/render-after-write.js";
import { readRepo, repoPath } from "../fakes/css.js";

const STEADING_JS = fs.readFileSync(repoPath("module/actors/steading/StonetopSteadingSheet.js"), "utf8");

describe("renderAfterWrite", () => {
	const originalUi = globalThis.ui;
	afterEach(() => { globalThis.ui = originalUi; vi.restoreAllMocks(); });

	it("repaints once the write lands, and hands back what it resolved to", async () => {
		const app = { render: vi.fn() };
		await expect(renderAfterWrite(app, Promise.resolve("ok"))).resolves.toBe("ok");
		expect(app.render).toHaveBeenCalledWith(false);
	});

	it("reports a failed write, still repaints, and does not rethrow", async () => {
		const error = vi.fn();
		globalThis.ui = { notifications: { error } };
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const app = { render: vi.fn() };
		await expect(renderAfterWrite(app, Promise.reject(new Error("denied")), "steading sheet")).resolves.toBeUndefined();
		expect(error).toHaveBeenCalledTimes(1);
		expect(log.mock.calls[0][0]).toBe("Stonetop | steading sheet write failed");
		expect(app.render).toHaveBeenCalledWith(false);
	});
});

// Core draws a document's own sheet as its update lands. A second draw behind it is 80ms of a character
// sheet for nothing, so a write that draws itself is only drawn again when it did not.
describe("renderAfterWrite, for a write that draws itself", () => {
	const originalUi = globalThis.ui;
	afterEach(() => { globalThis.ui = originalUi; vi.restoreAllMocks(); });
	const own = { drawsItself: true };
	const sheet = () => ({ _rendersAsked: 4, render: vi.fn() });

	it("leaves the repaint out once core has drawn the write", async () => {
		const app = sheet();
		await expect(renderAfterWrite(app, (async () => { app._rendersAsked++; return "ok"; })(), "sheet", own)).resolves.toBe("ok");
		// The count is taken as the write is handed over, so one that drew before that is no answer.
		expect(app.render).toHaveBeenCalledTimes(1);
		const later = sheet();
		await renderAfterWrite(later, Promise.resolve().then(() => { later._rendersAsked++; }), "sheet", own);
		expect(later.render).not.toHaveBeenCalled();
	});

	it("repaints for a write that changed nothing, and for one that failed", async () => {
		globalThis.ui = { notifications: { error: vi.fn() } };
		vi.spyOn(console, "error").mockImplementation(() => {});
		const still = sheet();
		await renderAfterWrite(still, Promise.resolve(), "sheet", own);
		expect(still.render).toHaveBeenCalledTimes(1);
		const failed = sheet();
		await renderAfterWrite(failed, Promise.resolve().then(() => { failed._rendersAsked++; throw new Error("denied"); }), "sheet", own);
		expect(failed.render).toHaveBeenCalledTimes(1);
	});

	it("counts from nothing for a sheet's first draw", () => {
		const app = {};
		noteDrawAsked(app);
		noteDrawAsked(app);
		expect(app._rendersAsked).toBe(2);
	});

	it("is counted by both sheets that ask for it", () => {
		expect(readRepo("module/actors/character/StonetopCharacterSheet.js")).toMatch(/async _render\(force, options\) \{\s*(?:\/\/.*\s*)*noteDrawAsked\(this\);/);
		// Not a draw core drops for coming mid-draw: this sheet draws nothing again for it.
		expect(STEADING_JS).toMatch(/if \(this\._state !== this\.constructor\.RENDER_STATES\?\.RENDERING\) noteDrawAsked\(this\);/);
	});

	it("repaints all the same for any other write", async () => {
		const app = sheet();
		await renderAfterWrite(app, Promise.resolve().then(() => { app._rendersAsked++; }));
		expect(app.render).toHaveBeenCalledTimes(1);
	});
});

describe("the steading sheet's list writes", () => {
	it("go through _renderAfterOwn rather than a bare await before the render", () => {
		const bare = STEADING_JS.match(/await this\._stonetopSteading\.editList\([^;]*\);\s*\n\s*this\.render\(false\);/g) ?? [];
		expect(bare).toEqual([]);
		expect(STEADING_JS).toContain("await this._renderAfterOwn(this._stonetopSteading.editList(list,");
	});
});
