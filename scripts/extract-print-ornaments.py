#!/usr/bin/env python3
"""
Copy the paper sheets' ornaments into assets/print/ for the printed pages (module/print/).

    python scripts/extract-print-ornaments.py <Character_playbooks_(all).pdf> <Playbook_-_Steading_(spreads).pdf> [<Book_I_-_Stonetop_(single_pages).pdf>]

WHY. The printed pages are matched to the paper playbooks (STYLEGUIDE.md section 15), and what
makes the paper look like itself is its worn ink: the speckled black bars over each heading, the
chewed frames round the stats, the black blot behind each Introductions number, the distressed
playbook titles, the steading's boxes. The user chose to copy these from their own PDFs rather
than draw imitations (2026-12-07). Illustrations are NOT copied (the steading's petroglyphs, its
village and region maps): see the no-redistributable-art rule.

HOW. Two kinds of source, one kind of output:
  - The bars, titles and the steading's page frames are 1-bit stencil images at 1200 ppi. Each is
    taken as it is stored, its mask becoming the alpha of black ink.
  - The stat frames, the Introductions badge and the "I am called..." frame are vector paths drawn
    with white specks over black. Each is rendered from a copy of the page with its text redacted
    (so "Strength" and "d6" are not baked in), at 1200 dpi, and the grey becomes the alpha.
  Every output is a lossless WebP of black on transparent, so it prints wherever it is laid and
  covers nothing beneath it. A browser prints an <img>; it prints no background unless asked.

Needs PyMuPDF and Pillow. Not run by CI or the build: re-run it only if the source PDFs change.
"""

import sys
from pathlib import Path

import fitz  # PyMuPDF
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "print"
DPI = 1200
# The steading's page frames are whole pages of stencil, kept at 300 ppi. A printer is handed every
# pixel: Chrome decodes each frame and compresses it again into the print job, and at 600 ppi the
# four frames (90 megapixels) hold the game for ~2.7s after the print dialog. At 300 ppi that is a
# quarter, and the worn edges print the same at reading distance.
PAGE_FRAME_SCALE = 0.25

# The playbooks, in the PDF's order: each is two pages, the cover side first.
PLAYBOOKS = ["the-blessed", "the-fox", "the-heavy", "the-judge", "the-lightbearer",
             "the-marshal", "the-ranger", "the-seeker", "the-would-be-hero"]

# The Blessed's spread (page 2), in points: the six stat frames in the book's order, then the vitals.
STAT_FRAMES = {
    "strength": (27.0, 52.1, 77.6, 91.9), "dexterity": (85.4, 52.1, 136.0, 91.9),
    "intelligence": (143.6, 52.1, 194.0, 91.9), "wisdom": (202.2, 52.1, 252.6, 91.9),
    "constitution": (260.2, 52.1, 310.6, 91.9), "charisma": (318.5, 52.1, 369.0, 91.9),
    "damage": (27.0, 117.6, 77.6, 157.5), "hp": (85.5, 117.6, 164.4, 157.5),
    "armor": (172.4, 117.6, 222.9, 157.5), "xp": (231.3, 117.6, 310.1, 157.5),
    "level": (318.7, 117.6, 369.0, 157.5),
}
# The Blessed's back and cover (page 1).
BADGE = (202.4, 98.8, 215.4, 113.0)
CALLED = (598.5, 553.3, 765.1, 585.0)


def ink(alpha: Image.Image) -> Image.Image:
    """Black ink whose coverage is `alpha` (mode L)."""
    out = Image.new("RGBA", alpha.size, (0, 0, 0, 0))
    out.putalpha(alpha)
    return out


def save(img: Image.Image, name: str) -> None:
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "WEBP", lossless=True, quality=100, method=6)
    print(f"  {name}  {img.width}x{img.height}  {path.stat().st_size // 1024} KiB")


def stencil(doc: fitz.Document, xref: int, scale: float = 1.0) -> Image.Image:
    """A stencil image's mask as black ink, optionally scaled."""
    pix = fitz.Pixmap(doc, xref)
    mask = Image.frombytes("L", (pix.width, pix.height), pix.samples)
    if scale != 1.0:
        mask = mask.resize((round(mask.width * scale), round(mask.height * scale)), Image.LANCZOS)
    return ink(mask)


def textless(doc: fitz.Document, page_no: int) -> fitz.Page:
    """A copy of a page with every word redacted and every drawing kept."""
    copy = fitz.open()
    copy.insert_pdf(doc, from_page=page_no, to_page=page_no)
    page = copy[0]
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                page.add_redact_annot(span["bbox"], fill=False)
    page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE)
    return page


def drawn(page: fitz.Page, rect, pad: float = 1.0) -> Image.Image:
    """The drawing inside `rect` (points), rendered and trimmed to its ink."""
    x0, y0, x1, y1 = rect
    clip = fitz.Rect(x0 - pad, y0 - pad, x1 + pad, y1 + pad)
    pix = page.get_pixmap(clip=clip, dpi=DPI, colorspace=fitz.csGRAY, alpha=False)
    grey = Image.frombytes("L", (pix.width, pix.height), pix.samples)
    alpha = grey.point(lambda v: 255 - v)
    box = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    return ink(alpha.crop(box) if box else alpha)


def stencils_on(page: fitz.Page):
    """Each stencil image on a page with its first placement: (xref, width px, height px, rect)."""
    for img in page.get_images(full=True):
        rects = page.get_image_rects(img[0])
        if rects:
            yield img[0], img[2], img[3], rects[0]


def playbooks(path: str) -> None:
    doc = fitz.open(path)
    print("Playbooks:", path)
    bars = {"column": [], "half": [], "full": []}
    for i, slug in enumerate(PLAYBOOKS):
        for page_no in (2 * i, 2 * i + 1):
            for xref, w, h, rect in stencils_on(doc[page_no]):
                if h == 34:
                    kind = "column" if w < 3000 else "half" if w < 6000 else "full"
                    if xref not in bars[kind]:
                        bars[kind].append(xref)
                elif page_no == 2 * i and h > 300 and w > 1000 and rect.y0 < 40:
                    save(stencil(doc, xref), f"titles/{slug}.webp")
    for kind, xrefs in bars.items():
        for n, xref in enumerate(xrefs, 1):
            save(stencil(doc, xref), f"bars/{kind}-{n}.webp")

    spread = textless(doc, 1)
    for name, rect in STAT_FRAMES.items():
        save(drawn(spread, rect), f"frames/{name}.webp")
    outside = textless(doc, 0)
    save(drawn(outside, BADGE), "badge.webp")
    save(drawn(outside, CALLED), "called.webp")


# Where the front page's title art ("Stonetop", 55pt) sits, in points: above the Size box's top
# edge (93.5pt) and left of the map. A steading by another name has its own set there instead.
TITLE_AREA = (36.0, 36.0, 282.0, 93.0)


def untitled(art: Image.Image, rect) -> Image.Image:
    """The front page's frames with the title art cleared."""
    out = art.copy()
    sx, sy = art.width / rect.width, art.height / rect.height
    x0, y0, x1, y1 = TITLE_AREA
    box = (round((x0 - rect.x0) * sx), round((y0 - rect.y0) * sy), round((x1 - rect.x0) * sx), round((y1 - rect.y0) * sy))
    out.paste((0, 0, 0, 0), (max(0, box[0]), max(0, box[1]), box[2], box[3]))
    return out


def steading(path: str) -> None:
    doc = fitz.open(path)
    print("Steading:", path)
    # Page 1: the front's frames, title and the Fortunes and Surplus arches, as one stencil (the
    # village map beside it is a colour image, and is not copied). Page 4: Other improvements and
    # Assets. Page 6: the Residents and Neighbors tables. Page 5's frame holds the NPC traits.
    frames = {0: "front", 3: "assets", 4: "residents", 5: "neighbors"}
    seen = set()
    for page_no in range(len(doc)):
        for xref, w, h, rect in stencils_on(doc[page_no]):
            if xref in seen:
                continue
            seen.add(xref)
            if h < 60:
                save(stencil(doc, xref), f"steading/bar-{round(rect.width)}.webp")
            elif page_no in frames and rect.width > 500 and rect.height > 300:
                art = stencil(doc, xref, PAGE_FRAME_SCALE)
                save(art, f"steading/{frames[page_no]}.webp")
                if frames[page_no] == "front":
                    save(untitled(art, rect), "steading/front-untitled.webp")


def bitmap(doc: fitz.Document, xref: int) -> Image.Image:
    """A 1-bit image (not a stencil) whose samples are its ink: these carry a Decode that inverts
    them, so the sample IS the coverage (read the other way, the paper round the mark was ink)."""
    pix = fitz.Pixmap(doc, xref)
    if pix.n != 1:
        pix = fitz.Pixmap(fitz.csGRAY, pix)
    return ink(Image.frombytes("L", (pix.width, pix.height), pix.samples))


# Book I's inserts chapter (pp.142-147, 0-based pages 141-146): the head-and-shoulders mark beside
# each follower on the Initiates, Crew and Followers inserts, and the paw beside the Animal
# Companion's name. Each is an 18pt square 1-bit image, found by where it is placed.
INSERT_MARKS = {"portrait": (146, 27.0, 59.0), "paw": (142, 172.5, 60.0)}


def inserts(path: str) -> None:
    doc = fitz.open(path)
    print("Inserts:", path)
    for name, (page_no, x0, y0) in INSERT_MARKS.items():
        for xref, w, h, rect in stencils_on(doc[page_no]):
            if abs(rect.x0 - x0) < 0.5 and abs(rect.y0 - y0) < 0.5:
                save(bitmap(doc, xref), f"inserts/{name}.webp")
                break
        else:
            sys.exit(f"No {name} mark on page {page_no + 1}")


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    playbooks(sys.argv[1])
    steading(sys.argv[2])
    if len(sys.argv) == 4:
        inserts(sys.argv[3])
