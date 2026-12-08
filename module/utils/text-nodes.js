// The element a split text node's pieces are put in when their parent is a flex or grid box. Its own
// tag, so no stylesheet rule about a `span` can land on it; it has no style of its own and is laid
// out exactly as the one anonymous item the text was.
export const TEXT_RUN_TAG = "stonetop-text-run";

/**
 * Put `frag` where `textNode` is. `inBox`: its parent is a flex or grid box.
 *
 * ⚠ IN A FLEX OR GRID BOX THE PIECES STAY ONE ITEM. There each run of text and each element is an
 * item of its own: its edge spaces are dropped, the box's gap opens around it, and a long line breaks
 * into columns ("power of  Danu  ?"). Guarded by tests/utils/text-nodes.test.js.
 */
function replaceTextNode(textNode, frag, inBox) {
	let out = frag;
	if (inBox && frag.childNodes.length > 1) {
		out = document.createElement(TEXT_RUN_TAG);
		out.appendChild(frag);
	}
	textNode.parentNode?.replaceChild(out, textNode);
}

/**
 * Which of `textNodes` stand bare in a flex or grid box. Asked of all of them before any is replaced:
 * a style read that follows a write recalculates the page's styles, once per node.
 *
 * A detached element has no computed display and is taken to be prose.
 */
function textNodesInBoxes(textNodes) {
	const isBox = new Map();
	for (const { parentElement: parent } of textNodes) {
		if (parent && !isBox.has(parent)) isBox.set(parent, /flex|grid/.test(globalThis.getComputedStyle?.(parent).display));
	}
	return new Set(textNodes.filter(node => isBox.get(node.parentElement)));
}

// Walk the text nodes under `container`, skipping any inside `skip`, and rewrite each node that
// contains a `regex` match: the text between matches is preserved verbatim and each match is
// replaced by whatever `render` returns for it. The one home for this TreeWalker-and-rebuild
// dance shared by the inline tooltip/glyph/cross-link enhancers.
//
//   • skip   — a CSS selector; a text node whose parent `.closest(skip)` is left untouched
//              (covers editable controls, content links, and already-wrapped terms for idempotency).
//   • regex  — a GLOBAL RegExp; `matchAll` walks each node's text with it.
//   • render — (match, nodeText, textNode) => Node | Node[] | string | null. Return null/undefined to
//              keep the raw matched text; a string becomes a text node; an array appends each in order.
//              A text node with no match replaced is left as it was. Called in document order, so a
//              caller can carry what one match said on to the next (books/book-cite-links.js does).
//
// Callers keep their own cheap `container.textContent` pre-check + setting gate before calling.
export function replaceTextMatches(container, { skip, regex, render }) {
	if (!container?.querySelectorAll) return;

	// No `acceptNode` filter: a JS filter is a native-to-JS call for every text node in the
	// container, whitespace included, and on a character sheet that crossing (plus a `.closest`
	// against the whole skip list each time) was most of the walk. Match the text first and ask
	// `.closest` only of the handful of nodes that actually hold a match.
	const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
	const toReplace = [];
	let node;
	while ((node = walker.nextNode())) {
		regex.lastIndex = 0;
		if (regex.test(node.data) && !node.parentElement?.closest(skip)) toReplace.push(node);
	}

	const append = (frag, out) => {
		if (out == null) return false;
		if (Array.isArray(out)) { out.forEach(n => append(frag, n)); return true; }
		frag.appendChild(typeof out === "string" ? document.createTextNode(out) : out);
		return true;
	};

	const inBox = textNodesInBoxes(toReplace);
	for (const textNode of toReplace) {
		const text = textNode.textContent;
		const frag = document.createDocumentFragment();
		let lastIdx = 0;
		let replaced = false;
		// Reset before matchAll: it seeds its iterator from the regex's lastIndex, which the
		// `.test()` pre-scan above left advanced — without this, early matches would be skipped.
		regex.lastIndex = 0;
		for (const match of text.matchAll(regex)) {
			if (match.index > lastIdx) frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
			if (append(frag, render(match, text, textNode))) replaced = true;
			else frag.appendChild(document.createTextNode(match[0]));
			lastIdx = match.index + match[0].length;
		}
		if (lastIdx < text.length) frag.appendChild(document.createTextNode(text.slice(lastIdx)));
		if (replaced) replaceTextNode(textNode, frag, inBox.has(textNode));
	}
}
