// Let a content link land on a bold sub-heading, as it can on a real one.
//
// The book sets a material or a site feature under its own small heading inside a longer section
// ("Red crystal", "Makerglass", "Dark ice"), and the gazetteer pages carry those as a paragraph that
// is all bold. Core looks a link's `#anchor` up in the page sheet's `toc`, which is built from h1-h6
// alone, so a link to one of these opened the page at its top.
//
// Our links are written `@UUID[...JournalEntry.<id>#red-crystal]`, on the ENTRY. Core honours an anchor on a
// page link only, and a page's id does not always last: the managed journal update keeps the id of
// a page it still ships, but in a world whose pages an older refresh gave fresh ids it can only find
// that page by name, so a renamed one is replaced with a new page (SeedCompendiums.js#applyJournalSync,
// planPageRefresh), breaking every link to the old one.
//
// The entries are NOT enumerable: the journal's sidebar walks `Object.values(toc)`, and every bold
// line would otherwise turn up in it as a heading.

/** A paragraph's lead words when they are a sub-heading: bold, and alone on their line. */
function subHeading(p) {
	const strong = p.firstElementChild;
	if (strong?.tagName !== "STRONG" || p.firstChild !== strong) return null;
	const next = strong.nextSibling;
	return !next || next.nodeName === "BR" ? strong : null;
}

/**
 * Add an anchor for each bold sub-heading in `root` to a page sheet's table of contents.
 * A real heading of the same name keeps its slug, and the first of two sub-headings takes it.
 * @param {Record<string, object>} toc   the sheet's `toc`, changed in place
 * @param {HTMLElement} root             the rendered page
 * @param {(heading: HTMLElement) => string} slugify  core's JournalEntryPage.slugifyHeading
 */
export function anchorSubHeadings(toc, root, slugify) {
	if (!toc || !root?.querySelectorAll) return;
	for (const p of root.querySelectorAll("p")) {
		const strong = subHeading(p);
		const slug = strong && slugify(strong);
		if (!slug || slug in toc) continue;
		Object.defineProperty(toc, slug, { value: { text: strong.textContent, slug, element: p }, enumerable: false });
	}
}

/**
 * Wrap core's JournalEntry so a link to `entry#heading` opens the entry there. Core calls
 * `_onClickDocumentLink` for every click on a content link, in a popped-out window and an editor's read
 * view as well, and its own version for an entry drops the heading.
 */
export function createStonetopJournalEntryClass(Base) {
	return class StonetopJournalEntry extends Base {
		/** @override */
		_onClickDocumentLink(event) {
			const anchor = event.target?.closest?.("a[data-link]")?.dataset.hash;
			const sheet = this.sheet;
			if (!anchor || !sheet) return super._onClickDocumentLink(event);
			// Its first page, since our entries have one each.
			const pageId = this.pages?.contents?.toSorted((a, b) => a.sort - b.sort)[0]?.id;
			// A sheet already open on that page ignores an anchor in its render options.
			if (sheet.rendered && sheet.goToPage) {
				sheet.bringToFront?.();
				const turn = () => sheet.goToPage(pageId, { anchor });
				// Neither call opens a minimized window, which has no page in sight to scroll.
				return sheet.minimized ? sheet.maximize().then(turn) : turn();
			}
			// From a window popped out of the main one, the entry opens beside it, as core's pages do.
			if (sheet.detachWindow && event.target.ownerDocument !== globalThis.document) {
				return sheet.detachWindow({ force: true, pageId, anchor });
			}
			return sheet.render(true, { pageId, anchor });
		}
	};
}
