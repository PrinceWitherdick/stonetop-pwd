// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StonetopAutocomplete } from "../../module/utils/autocomplete.js";

// 2026-12-21 (/simplify of PR #73): the autocomplete's one popup always went on the MAIN page's body,
// so a field in a relationship map popped out into a browser window of its own opened its suggestions
// on the other screen. It now goes on the field's own page (utils/detached-window.js `hostDocument`).

beforeEach(() => {
	globalThis.foundry ??= {};
	foundry.utils ??= {};
	foundry.utils.escapeHTML ??= s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
});
afterEach(() => {
	StonetopAutocomplete.close();
	document.body.innerHTML = "";
});

/** A field on `doc`'s page, with suggestions attached. */
function fieldOn(doc) {
	const input = doc.createElement("input");
	doc.body.appendChild(input);
	StonetopAutocomplete.attach(input, ["Brennan", "Bryn", "Blodwen"]);
	return input;
}

describe("the autocomplete popup's page", () => {
	it("opens on the page its field is on, and comes back to the main one", () => {
		const other = document.implementation.createHTMLDocument("popped out");
		const away = fieldOn(other);
		away.dispatchEvent(new Event("focus"));
		const popup = other.querySelector(".stonetop-autocomplete");
		expect(popup).not.toBeNull();
		expect(popup.style.display).toBe("block");
		expect(document.querySelector(".stonetop-autocomplete")).toBeNull();

		StonetopAutocomplete.close();
		const home = fieldOn(document);
		home.dispatchEvent(new Event("focus"));
		expect(document.querySelector(".stonetop-autocomplete")).toBe(popup);
		expect(other.querySelector(".stonetop-autocomplete")).toBeNull();
	});
});
