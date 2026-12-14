import { describe, it, expect } from "vitest";
import { Window } from "happy-dom";
import { restFollowersHtml, wireRestFollowerLimit } from "../../../module/actors/character/StonetopCharacterSheet.js";

// RECOVER WITH ONLY THE FOLLOWERS' OWN FOOD TO PAY. With no pack and no payer, the food the followers brought
// (camp-store.js#followerFoodOf) is all a Recover can spend, a use per body healed (Book I p.473). The window used
// to offer every hurt follower and let the player tick more than the food covered; the press then spent nothing
// and said the purse was short. Now the list says how many it covers and stops the ticks there.

const body = (id, extra = {}) => ({ id, name: id, from: 1, max: 6, ...extra });
/** `limit` is what the party carries, or recoverFoodLimit's whole answer, or null with a pack to pay from. */
const opts = limit => ({
	legend: "Followers who Recover too", gain: b => b.max,
	food: typeof limit === "number" ? { party: limit, home: [] } : limit,
});

/** The list drawn into a page, wired as the Recover window wires it. */
function drawn(bodies, limit) {
	const doc = new Window().document;
	doc.body.innerHTML = restFollowersHtml(bodies, opts(limit));
	wireRestFollowerLimit(doc.body);
	const box = id => doc.querySelector(`input[value="${id}"]`);
	const tick = (id, on = true) => {
		box(id).checked = on;
		box(id).dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
	};
	return { doc, box, tick };
}

describe("the Recover window's follower list, when only the followers' food can pay", () => {
	it("says how many the food covers, and only when that is fewer than can be healed", () => {
		const bodies = [body("a"), body("b"), body("c")];
		expect(restFollowersHtml(bodies, opts(2))).toContain('data-rest-limit="2"');
		expect(restFollowersHtml(bodies, opts(3))).not.toContain("data-rest-limit");
		expect(restFollowersHtml(bodies, opts(null))).not.toContain("data-rest-limit");
		// A body only the GM can heal is never ticked, so it does not count against the food.
		expect(restFollowersHtml([...bodies.slice(0, 2), body("gm", { healable: false })], opts(2))).not.toContain("data-rest-limit");
	});

	it("stops the ticks at the limit and frees them when one is unticked", () => {
		const { box, tick } = drawn([body("a"), body("b"), body("c")], 1);
		expect(["a", "b", "c"].map(id => box(id).disabled)).toEqual([false, false, false]);
		tick("b");
		expect(["a", "b", "c"].map(id => box(id).disabled)).toEqual([true, false, true]);
		tick("b", false);
		expect(["a", "b", "c"].map(id => box(id).disabled)).toEqual([false, false, false]);
	});

	// Food at home counts only while its carrier is healed too, as the press reads it (recoverFoodOf): one total
	// for everyone let Bryn be ticked alone, and the press then warned that there were no supplies.
	it("counts food left at home only while the follower carrying it is ticked", () => {
		const food = { party: 0, home: [{ key: "a", name: "Andras", held: 2 }] };
		const { doc, box, tick } = drawn([body("a"), body("b"), body("c")], food);
		const shut = () => ["a", "b", "c"].map(id => box(id).disabled);
		const ticks = () => ["a", "b", "c"].filter(id => box(id).checked);
		expect(doc.body.textContent).toContain("Andras stayed home");
		expect(shut()).toEqual([false, true, true]);
		tick("a");
		expect(shut()).toEqual([false, false, false]);
		tick("b");
		expect(shut()).toEqual([false, false, true]);
		// Andras left out takes his food with him, and the tick it was paying for.
		tick("a", false);
		expect(ticks()).toEqual([]);
		expect(shut()).toEqual([false, true, true]);
	});

	it("says nothing when everyone at home carries enough for themselves", () => {
		const food = { party: 1, home: [{ key: "a", name: "Andras", held: 1 }] };
		expect(restFollowersHtml([body("a"), body("b")], opts(food))).not.toContain("data-rest-limit");
	});

	it("counts a group's food once, however many of its members are ticked", () => {
		const wolf = id => body(id, { card: { ftype: "crew", slug: "" } });
		const { box, tick } = drawn([wolf("w1"), wolf("w2"), wolf("w3")], { party: 0, home: [{ key: "crew:", name: "The Wolves", held: 2 }] });
		tick("w1");
		tick("w2");
		expect(box("w3").disabled).toBe(true);
	});

	it("never frees a box that was shut from the start", () => {
		const { box, tick } = drawn([body("a"), body("b"), body("c"), body("gm", { healable: false })], 2);
		expect(box("gm").disabled).toBe(true);
		tick("a");
		tick("a", false);
		expect(box("gm").disabled).toBe(true);
	});
});
