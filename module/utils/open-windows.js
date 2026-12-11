// Every Application currently on screen, across BOTH registries.
//
// Foundry keeps them in two places: V1 Applications register in `ui.windows`, while
// ApplicationV2 instances live in `foundry.applications.instances`. Any code that asks
// "is this window already open?" has to look in both, or it silently stops working the
// day the dialog it guards is migrated to V2 — the guard doesn't fail loudly, it just
// starts answering "no" and lets duplicates stack.
//
// Both lookups are defensive: `ui` exists from very early, but `foundry.applications`
// does not exist on older cores, and neither is present in the unit-test environment.

export function openApplications() {
	const v1 = Object.values(globalThis.ui?.windows ?? {});
	const v2 = Array.from(globalThis.foundry?.applications?.instances?.values?.() ?? []);
	return [...v1, ...v2];
}

/** The first open Application matching `predicate`, or null. */
export function findOpenApp(predicate) {
	return openApplications().find(app => { try { return predicate(app); } catch { return false; } }) ?? null;
}

/**
 * Redraw `app`, unless a field in it is being typed in: a redraw would take the box and the unsaved
 * words with it. Then the redraw waits for it to let go, after its own change handler has saved.
 *
 * ONE WAIT AT A TIME: further calls while it waits add nothing (`app._redrawOnBlur`, which holds the
 * field waited on). A render in the meantime answers the wait: it drew the change, and it took the
 * field away, which may fire no blur at all. So a wait whose field is gone (`isConnected` false) is
 * over, judged here from the field itself, and no window has to remember to clear the marker.
 * (tests/dialogs/expedition-followups.test.js, "lets a render in the meantime answer the wait")
 */
export function redrawWhenFree(app) {
	const root = app.element?.[0];
	const active = globalThis.document?.activeElement;
	if (root && active && root.contains(active) && /^(TEXTAREA|INPUT|SELECT)$/.test(active.tagName)) {
		if (app._redrawOnBlur && !fieldGone(app._redrawOnBlur.field)) return;
		const waiting = app._redrawOnBlur = { field: active };
		active.addEventListener("blur", () => setTimeout(() => {
			if (app._redrawOnBlur !== waiting) return;
			app._redrawOnBlur = null;
			if (!fieldGone(active)) redrawWhenFree(app);
		}, 0), { once: true });
		return;
	}
	app.render(false);
}

/** Taken out of the page (by a render). Only an explicit `false` counts: a stand-in without the property is still there. */
const fieldGone = field => field?.isConnected === false;
