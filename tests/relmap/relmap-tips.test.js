// What a hover says about a person and a group, the same in the map window and on its Scene.

import { describe, expect, it } from "vitest";
import { groupTip, personTip } from "../../module/relmap/relmap-tips.js";

describe("a person's tooltip", () => {
	const node = {
		subtitle: "The Iron Knight\nLord of the Vale",
		chipLaid: { rows: [[{ name: "Noble" }, { name: "Dead" }]], hidden: [{ name: "Outcast" }] },
	};

	it("says who they are: the name, every line of the label, and every chip, those behind +N too", () => {
		expect(personTip(node, { name: "Elroy" })).toBe("Elroy, The Iron Knight, Lord of the Vale, Noble, Dead, Outcast");
	});

	it("is the name alone for somebody with no label and no chips", () => {
		expect(personTip({}, { name: "Ordga" })).toBe("Ordga");
		expect(personTip(null, { name: "Ordga" })).toBe("Ordga");
	});

	it("says so, briefly, of somebody whose actor has gone", () => {
		expect(personTip({ subtitle: "Deceased" }, { name: "Simon", missing: true })).toBe("Simon, Deceased (deleted actor)");
	});
});

describe("a group's tooltip", () => {
	it("is its name and who is in it", () => {
		const graph = { nodes: { a: { name: "Ordga" }, b: { name: "Simon" } } };
		expect(groupTip(graph, "The hunters", ["a", "b"])).toBe("The hunters: Ordga, Simon");
	});
});
