import { describe, it, expect } from "vitest";
import { Window } from "happy-dom";
import { restFollowersHtml, wireRestFollowerLimit } from "../../../module/actors/character/StonetopCharacterSheet.js";

// RECOVER WITH ONLY THE FOLLOWERS' OWN FOOD TO PAY. With no pack and no payer, the food the followers brought
// (camp-store.js#followerFoodOf) is all a Recover can spend, a use per body healed (Book I p.473). The window used
// to offer every hurt follower and let the player tick more than the food covered; the press then spent nothing
// and said the purse was short. Now the list says how many it covers and stops the ticks there.

const body = (id, extra = {}) => ({ id, name: id, from: 1, max: 6, ...extra });
const opts = limit => ({ legend: "Followers who Recover too", gain: b => b.max, limit });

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

	it("never frees a box that was shut from the start", () => {
		const { box, tick } = drawn([body("a"), body("b"), body("c"), body("gm", { healable: false })], 2);
		expect(box("gm").disabled).toBe(true);
		tick("a");
		tick("a", false);
		expect(box("gm").disabled).toBe(true);
	});
});
