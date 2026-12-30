/**
 * Count a draw this sheet was asked for: called from its `_render`, for each one it will make.
 *
 * ⚠ Not for one core will drop, which it does to a draw asked for while another is under way
 * (application-v1.mjs returns on RENDERING), unless the sheet draws again for it afterwards.
 */
export function noteDrawAsked(app) {
	app._rendersAsked = (app._rendersAsked ?? 0) + 1;
}

/**
 * Repaint a sheet once `work` settles, and surface a failed write instead of dropping it.
 *
 * Written as `await write; this.render(false)`, a rejection skips the repaint, so the sheet keeps
 * showing the state the player was told they were in (the box they just ticked, the row they
 * just added) with nothing on screen to say otherwise. The render runs on the failure path too:
 * falling back to what actually stored is what makes the optimistic DOM honest again.
 *
 * Resolves to what `work` resolved to, or undefined when it failed. Windows built on
 * StonetopDialog use its `reportWriteFailure` instead, which names the thing in its own words.
 * tests/actors/character/render-after-writes.test.js pins the contract.
 *
 * ONE REDRAW, NOT TWO. Core redraws a document's own sheet as its update lands, before the update's
 * promise resolves, so the repaint here is a second whole redraw behind it (a character sheet is 80ms of
 * one). `drawsItself` says `work` is one ordinary write to the sheet's own document, and then the repaint
 * is left out when the sheet has been asked to draw since, which it counts with `noteDrawAsked`. A write
 * that failed, or changed nothing (core drops it and draws nothing), still repaints.
 *
 * ⚠ NOT FOR ANYTHING ELSE: a write with `render: false`, to another document, or in two steps can finish
 * after the draw that was counted, and the sheet would keep what it showed before.
 *
 * @param {Application} app  the sheet to repaint
 * @param {Promise|*} work   the write
 * @param {string} [what]    names the window in the console line
 * @param {object} [opts]
 * @param {boolean} [opts.drawsItself]  `work` is one write to the sheet's own document
 */
export function renderAfterWrite(app, work, what = "sheet", { drawsItself = false } = {}) {
	const asked = app._rendersAsked;
	let failed = false;
	return Promise.resolve(work)
		.catch(err => {
			failed = true;
			console.error(`Stonetop | ${what} write failed`, err);
			ui.notifications?.error("That change could not be saved. The sheet has been refreshed.");
		})
		.finally(() => {
			if (drawsItself && !failed && app._rendersAsked !== asked) return;
			app.render(false);
		});
}
