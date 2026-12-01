// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest";
import { replaceTextMatches } from "../../module/utils/text-nodes.js";

const wrap = (match) => {
	const span = document.createElement("span");
	span.className = "term";
	span.textContent = match[0];
	return span;
};

const mark = (root) => replaceTextMatches(root, { skip: ".term, a, input", regex: /\bdebilit(?:y|ies)\b/gi, render: wrap });

function container(html) {
	const root = document.createElement("div");
	root.innerHTML = html;
	return root;
}

describe("replaceTextMatches", () => {
	it("wraps every match and keeps the text around it", () => {
		const root = container("<p>Take a debility, or two Debilities.</p>");
		mark(root);
		expect(root.innerHTML).toBe('<p>Take a <span class="term">debility</span>, or two <span class="term">Debilities</span>.</p>');
	});

	it("leaves a match inside a skipped element alone", () => {
		const root = container('<p><a>a debility link</a> and a debility</p>');
		mark(root);
		expect(root.querySelector("a").innerHTML).toBe("a debility link");
		expect(root.querySelectorAll(".term")).toHaveLength(1);
	});

	it("skips by any ancestor, not just the text's own parent", () => {
		const root = container("<a><b><i>debility</i></b></a>");
		mark(root);
		expect(root.querySelector(".term")).toBeNull();
	});

	it("is idempotent once the wrapper is in the skip list", () => {
		const root = container("<p>one debility</p>");
		mark(root);
		const once = root.innerHTML;
		mark(root);
		expect(root.innerHTML).toBe(once);
	});

	it("touches no text node that holds no match", () => {
		const root = container("<p>nothing here</p>\n  <div> or here </div>");
		const before = [...root.childNodes];
		mark(root);
		expect([...root.childNodes]).toEqual(before);
		expect(root.innerHTML).toBe("<p>nothing here</p>\n  <div> or here </div>");
	});

	// In a flex box each piece would be an item of its own, with the gap around it and its edge spaces gone.
	it.each(["flex", "inline-flex", "grid"])("keeps the pieces one item in a %s box", display => {
		const root = container(`<p style="display: ${display}"><i class="fas"></i>Clear a debility now</p>`);
		document.body.append(root);
		mark(root);
		expect(root.querySelector("p").childNodes).toHaveLength(2);
		expect(root.querySelector("stonetop-text-run").innerHTML).toBe('Clear a <span class="term">debility</span> now');
		const once = root.innerHTML;
		mark(root);
		expect(root.innerHTML).toBe(once);
		root.remove();
	});

	// A style read after a write recalculates the page's styles: once per node, on a long page.
	it("reads every box's display before it replaces anything, once per parent", () => {
		const root = container('<p>a debility<b></b>a debility</p><p>a debility</p>');
		document.body.append(root);
		const real = globalThis.getComputedStyle;
		const termsAtRead = [];
		vi.stubGlobal("getComputedStyle", el => { termsAtRead.push(root.querySelectorAll(".term").length); return real(el); });
		mark(root);
		vi.unstubAllGlobals();
		expect(termsAtRead).toEqual([0, 0]);
		expect(root.querySelectorAll(".term")).toHaveLength(3);
		root.remove();
	});

	it("wraps nothing in ordinary prose, nor a match that is the whole text", () => {
		const root = container('<p>a debility</p><div style="display: flex">debility</div>');
		document.body.append(root);
		mark(root);
		expect(root.querySelector("stonetop-text-run")).toBeNull();
		root.remove();
	});

	it("keeps the raw text when render returns nothing", () => {
		const root = container("<p>a debility</p>");
		replaceTextMatches(root, { skip: ".term", regex: /debility/g, render: () => null });
		expect(root.innerHTML).toBe("<p>a debility</p>");
	});

	it("leaves a text node alone when none of its matches is replaced", () => {
		const root = container('<p style="display: flex">a debility now</p>');
		document.body.append(root);
		const text = root.querySelector("p").firstChild;
		replaceTextMatches(root, { skip: ".term", regex: /debility/g, render: () => null });
		expect(root.querySelector("p").childNodes).toHaveLength(1);
		expect(root.querySelector("p").firstChild).toBe(text);
		root.remove();
	});
});
