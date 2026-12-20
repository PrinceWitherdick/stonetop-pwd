import { afterEach, describe, expect, it } from "vitest";
import { touchesFlag, touchesKey } from "../../module/utils/touches-flag.js";

const realFoundry = globalThis.foundry;
afterEach(() => { globalThis.foundry = realFoundry; });

describe("touchesFlag", () => {
	it("counts a write and a removal of the flag, and nothing else", () => {
		expect(touchesFlag({ flags: { "stonetop-pwd": { camp: {} } } }, "camp")).toBe(true);
		expect(touchesFlag({ flags: { "stonetop-pwd": { "-=camp": null } } }, "camp")).toBe(true);
		expect(touchesFlag({ flags: { "stonetop-pwd": { campfire: {} } } }, "camp")).toBe(false);
		expect(touchesFlag({ flags: { other: { camp: {} } } }, "camp")).toBe(false);
		expect(touchesFlag({ name: "x" }, "camp")).toBe(false);
		expect(touchesFlag(undefined, "camp")).toBe(false);
	});

	// Rubbing out the whole scope takes every flag in it, in either core's spelling.
	it("counts the system's whole flag scope being removed", () => {
		expect(touchesFlag({ flags: { "-=stonetop-pwd": null } }, "camp")).toBe(true);
		class ForcedDeletion {}
		globalThis.foundry = { ...realFoundry, data: { ...realFoundry?.data, operators: { ForcedDeletion } } };
		expect(touchesFlag({ flags: { "stonetop-pwd": new ForcedDeletion() } }, "camp")).toBe(true);
		expect(touchesFlag({ flags: { "-=other": null } }, "camp")).toBe(false);
	});

	it("touchesKey reads a nested level", () => {
		expect(touchesKey({ "-=majorGrant": null }, "majorGrant")).toBe(true);
		expect(touchesKey({ major: "x" }, "majorGrant")).toBe(false);
		expect(touchesKey(null, "majorGrant")).toBe(false);
	});
});
