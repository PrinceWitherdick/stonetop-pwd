import { describe, it, expect } from "vitest";
import { runningHeadingName } from "../../module/actors/bestiary/codex.js";

// The "Running {name}" heading on a bestiary page reads as the book words it: "Running the Pale
// Hunter", not "Running The Pale Hunter". Only a leading article changes; a name that merely starts
// with one ("Theodric", "Anvil-jaw") is left as it is.
describe("runningHeadingName", () => {
	it("lower-cases a leading article", () => {
		expect(runningHeadingName("The Pale Hunter")).toBe("the Pale Hunter");
		expect(runningHeadingName("A Crinwin Swarm")).toBe("a Crinwin Swarm");
		expect(runningHeadingName("An Elder Wyrm")).toBe("an Elder Wyrm");
	});

	it("leaves a name without one, or one that only starts with its letters", () => {
		expect(runningHeadingName("Brigands")).toBe("Brigands");
		expect(runningHeadingName("Theodric")).toBe("Theodric");
		expect(runningHeadingName("Anvil-jaw")).toBe("Anvil-jaw");
		expect(runningHeadingName(undefined)).toBe("");
	});
});
