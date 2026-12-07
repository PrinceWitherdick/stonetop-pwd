// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { ledgerRowsHtml, selectedLedgerIds } from "../../module/utils/ledger-dialog.js";

const entries = [
	{ id: "a", action: "HP changed from 6 to 4", timestamp: 3, byGM: true },
	{ id: "b", action: "Longsword selected", timestamp: 2, byGM: false },
	{ id: "c", action: "Name set to Pim", timestamp: 1, byGM: false },
];

function render(canDelete) {
	const list = document.createElement("ol");
	list.innerHTML = ledgerRowsHtml(entries, canDelete);
	const row = (id) => list.querySelector(`.stonetop-ledger-entry[data-id="${id}"]`);
	const tick = (id) => { row(id).querySelector(".stonetop-ledger-row-check").checked = true; };
	return { list, row, tick };
}

describe("the ledger dialog's selection (#10, #21c)", () => {
	it("deletes only the ticked rows still on show", () => {
		const { list, row, tick } = render();
		tick("b");
		tick("c");
		// Filtered out of view after being ticked: it must not go with the visible ones.
		row("c").hidden = true;

		expect(selectedLedgerIds(list)).toEqual(["b"]);
	});

	it("locks a row the viewer may not delete, and never selects it", () => {
		const { list, row, tick } = render(entry => !entry.byGM);
		expect(row("a").querySelector(".stonetop-ledger-row-check").disabled).toBe(true);
		expect(row("b").querySelector(".stonetop-ledger-row-check").disabled).toBe(false);

		tick("a");
		tick("b");
		expect(selectedLedgerIds(list)).toEqual(["b"]);
	});

	// The box is the only control on its row and holds no words: without a name a screen reader
	// reads every row as the same unlabelled checkbox.
	it("names each row's box for its entry, and a locked one for why it is locked", () => {
		const { row } = render(entry => !entry.byGM);
		expect(row("b").querySelector(".stonetop-ledger-row-check").getAttribute("aria-label"))
			.toBe("Select: Longsword selected");
		expect(row("a").querySelector(".stonetop-ledger-row-check").getAttribute("aria-label"))
			.toBe("Select: HP changed from 6 to 4. Only the GM can delete an entry the GM made");
	});

	it("escapes an entry's words in the name", () => {
		const list = document.createElement("ol");
		list.innerHTML = ledgerRowsHtml([{ id: "x", action: `Named "<b>Pim</b>"`, timestamp: 1 }]);
		const box = list.querySelector(".stonetop-ledger-row-check");
		expect(box.getAttribute("aria-label")).toBe(`Select: Named "<b>Pim</b>"`);
		expect(list.querySelector("b")).toBeNull();
	});
});

// 2 October to 7 December 2026, rows were stamped with the world's uptime (ledger-core.js#isLedgerDate), which
// read as a time early on 1 January 1970.
describe("the ledger dialog's dates", () => {
	it("files a row stamped with an uptime under Unknown date, with no time on it", () => {
		const dated = Date.UTC(2026, 11, 8, 15, 30);
		const list = document.createElement("ol");
		list.innerHTML = ledgerRowsHtml([
			{ id: "new", action: "Name set to Pim", timestamp: dated },
			{ id: "old", action: "Home set to Stonetop", timestamp: 8_890_000 },
		]);
		const headers = [...list.querySelectorAll(".stonetop-ledger-date-header")].map(h => h.textContent);
		expect(headers).toEqual([new Date(dated).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }), "Unknown date"]);
		const time = id => list.querySelector(`[data-id="${id}"] .stonetop-ledger-entry-meta`).textContent.trim();
		expect(time("new")).toBe(new Date(dated).toLocaleString());
		expect(time("old")).toBe("");
		expect(list.innerHTML).not.toContain("1970");
		// The sort control flips the ledger's own order, which an undated row's timestamp cannot give.
		expect([...list.querySelectorAll(".stonetop-ledger-entry")].map(r => r.dataset.order)).toEqual(["0", "1"]);
	});
});
