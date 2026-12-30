# Stonetop UI Style Guide

How the sheets, dialogs, chat cards and journal pages in this system are meant to look, and how to
write CSS and markup so new work looks the same. It describes what `styles/stonetop.css` already
does; where the stylesheet disagrees with itself, the guide says which way new work should go and
lists the stragglers under [Known gaps](#14-known-gaps).

The stylesheet's own comments are the long form of everything here. When a rule in this guide
seems arbitrary, search the stylesheet for the token or class it names: the reason is written
above it.

**Contents:** [The look](#1-the-look) · [Checklist](#2-before-you-write-a-rule) ·
[Colour](#3-colour) · [Type](#4-type) · [Shape, space, motion](#5-shape-space-stacking-motion) ·
[Surfaces](#6-surfaces) · [Controls](#7-controls) · [Dialogs](#8-dialogs-and-guided-windows) ·
[Chat, journal, HUD](#9-chat-cards-journal-pages-hud) · [Palettes](#10-palettes-and-accessibility) ·
[Icons](#11-icons-and-glyphs) · [Naming and CSS](#12-naming-and-css-authoring) ·
[Tests](#13-the-tests-that-hold-this) · [Known gaps](#14-known-gaps) ·
[Printed pages](#15-printed-pages)

---

## 1. The look

A printed playbook on a table: near-white grained paper, near-black ink, thin rules, and one
accent.

- **Paper and ink.** Sheets and dialogs are parchment (`--st-page` under the spiral grain). Text is
  the five-step ink ramp. Structure comes from hairlines and faint washes, not from colour blocks
  or shadows.
- **Slate is the only interactive accent.** Title bars, primary buttons, selected states, focus
  rings and hover washes are slate. Foundry's orange never shows inside a Stonetop window.
- **Colour means something or it is absent.** Green is "active / done", blue is "a step, or needs
  your input", red is "destructive / harm", gold is "caution". A handful of palettes (seasons,
  playbooks, relationship-map inks, timeline kinds, roll tiers) are reserved for one job each.
- **Colour is never the only signal.** Two players at the table are red-green colour-blind and one
  reads on a screen magnifier. Every coloured thing also has a word, a glyph, a weight or a
  pattern.
- **The reader sets the size, the face, the page and the contrast.** Every surface has to hold up
  under three sheet fonts, a 0.9–1.4× text size, three pages (parchment, Lamplit, Slate), high
  contrast, no grain, no italics, and the black paper of a dead character.
- **The book's furniture.** Spiral bullets, diamonds and circles for marks, octagonal boxes for
  stats and vitals, small caps for stat labels.

## 2. Before you write a rule

1. **Is there already a class for this?** Section 7 lists the shared buttons, chips, checks and
   field rows. Reuse one before naming a new skin.
2. **Every colour is a token** (section 3). A literal written for white paper is black-on-black on
   the dark pages.
3. **Every text size is on the scale** (section 4) and never under the floor.
4. **Radius is a token**, a pill, or a circle (section 5).
5. **Scope it to `.stonetop`** (or a `stonetop-…` class) so core and other modules are untouched.
6. **Open it in Lamplit, in high contrast, at 1.4× text and on a dead character's sheet** before
   calling it done.
7. **Run `npm test`.** The style tests in `tests/styles/` fail on most of the mistakes this guide
   warns about.

---

## 3. Colour

All tokens are declared on `:root` at the top of `styles/stonetop.css`. The dark and
high-contrast palettes work by re-pointing these tokens, so a rule that reads a token follows every
palette for free and a rule that spells a colour out follows none.

### Surfaces

| Token | Paper value | Use |
|---|---|---|
| `--st-page` | `hsl(30 20% 98%)` | The page itself, under the grain. |
| `--stonetop-bg` | `hsl(30 20% 94%)` | The **panel** tone: things that sit on the page and read as inset — a stat box, a vital cell, a paper button, a chip. Not the page. |
| `--st-surface` | = `--st-page` | What a small cut-out must match to disappear. Re-declared by any surface that washes the page (see `.steading-card`). |
| `--st-card-fill` / `--st-card-rule` / `--st-card-veil` | 3% ink / 12% ink / half the page | The card recipe (section 6). |
| `--stonetop-bg-texture`, `--st-paper-veil-layer`, `--st-inverted-paper` | — | The grain. Never write the image url in a rule; the "Paper Texture" setting works by re-pointing these. |

### Ink

| Token | Paper | Use |
|---|---|---|
| `--st-text` | `#222` | Primary, emphasis, titles |
| `--st-text-body` | `#333` | Body |
| `--st-text-secondary` | `#555` | Secondary |
| `--st-text-muted` | `#777` | Captions, hints |
| `--st-text-faint` | `#999` | Disabled, empty states |
| `--st-quiet-ink` | `slategrey` | The quiet slate label: a step title, a section caption |
| `--st-slate-rule` | `slategrey` | Slate as an edge: an inline button's border, the tab rail's frame, a selected card's rim |
| `--st-heading-ink`, `--st-danger-ink` | `#2f2a24`, `#a02020` | Dialog date headings; a destructive control's ink and rule |

No other greys for text. `#666`, `#888`, `#aaa` and friends were folded into this ramp.

### Washes, rules and wells

Write a translucent black or white as a **channel**, never as `rgba(0,0,0,a)`:

```css
background: rgb(var(--st-ink-rgb) / 0.04);     /* a faint inset wash */
border: 1px solid rgb(var(--st-ink-rgb) / 0.12); /* a hairline */
background: rgb(var(--st-paper-rgb) / 0.7);    /* a field's well */
```

On paper `--st-ink-rgb` is `0 0 0` and `--st-paper-rgb` is `255 255 255`, so this is the same
pixel; the dark pages swap them. A translucent **slate** (under a selected option, a lane, a pip)
is `rgb(var(--st-slate-rgb) / a)` the same way. Common strengths: fills 0.02–0.06, hairlines 0.08–0.15, firmer
rules 0.18–0.25. **Shadows stay literal black** and do not use the channels.

### The semantic families

Each has `-border`, `-bg`, `-bg-hover` and `-text`. Use the whole family together; never mix a
family's fill with a hand-picked ink.

| Family | Meaning | Examples |
|---|---|---|
| `--st-btn-primary-*` (slate) | The primary action; the selected one of a set | Dialog confirm, CTA, active tab, active filter pill |
| `--st-accent-fill` | Slate as a fill that is not a button | Title bar, checked radio, selected chip |
| `--st-slate-hover-bg` / `-border` | Hover on a pickable surface | Season cards, option rows |
| `--st-green-*` | Active / chosen / done | Weather tiers, chosen tags, the current guide step |
| `--st-blue-*` | A numbered step; "needs your input" | Welcome guide badges, a follower's "needs your input" chip |
| `--st-red-*` | Destructive, harm, dead | Delete confirms, Dead and Condemned pills |
| `--st-gold-*` | Caution, not yet failure | A threat's clock, Death's Door accent, off-rules stat frame |
| `--st-tier-failure/partial/success-text` | A roll's 6- / 7-9 / 10+ | Tier ladders on move cards and chat cards |
| `--st-holy-light-*`, `--st-condemned-*`, `--st-levelup-accent` | One playbook feature each | Don't borrow them. |

### Reserved palettes

These belong to one job. Do not reuse them for decoration, and do not letter text in them unless
their note in the stylesheet says the contrast was measured for text.

- **Season inks** `--stonetop-season-*-ink`: the steading header's clock only
  (`tests/actors/steading/steading-header-season.test.js` counts their uses). The season picker,
  the Seasons Change banner and chat cards have each worn them and had them taken back off. The
  HUD's season banner is the one sanctioned place that colours by season, with gradients of its
  own that do not read these tokens; the timeline has its own four.
- **Playbook colours** `--color-the-*`.
- **Relationship-map inks** `--st-relmap-ink-*`: colour a line, never a word.
- **Timeline kinds** `--st-timeline-kind-*`: mark a card's edge and chip, never its text.
- **Route and fight inks** `--stonetop-route-*`, `--stonetop-fight-*`: drawn on maps; the inks are
  read by JS. `--stonetop-route-mark-shadow` is the one halo under every mark on the route maps.
- **Table moment colours** `--stonetop-moment-*`: the band every screen shows when a fight begins
  or an expedition moves (section 5, Motion). Declared on `#stonetop-moment` itself.

### When no token fits

1. **A hued ink or pale fill that only exists on paper** reads a dark-only lift with the paper
   literal as its fallback: `color: var(--st-on-dark-danger, #8b1a1a)`. The lift is declared in the
   dark blocks alone, so paper paints the fallback. Existing lifts: `danger`, `caution`, `ok`,
   `umber`, `ink`, `muted`, `raised`, `highlight`, `hover`, `selected`, `rule`, `rule-soft`, the
   `failure/partial/success/whisper-bg` fills and the `attack-*` tags.
2. **A colour used in more than one place** gets a token on `:root`, with a comment saying what it
   is for and what it is *not* for, and values in the dark and high-contrast blocks.
3. **Core's colour names** (`--color-text-*`, `--color-border-*`) are re-pointed on our window
   roots and chat cards, never on `:root`, where core's own element-level declarations shadow them.

Contrast bars the tests enforce: text 4.5:1 on paper and Lamplit, 7:1 in high contrast; a boundary
or graphical mark 3:1.

---

## 4. Type

### Faces

| Token | Face | Use |
|---|---|---|
| `--font-stonetop` | The reader's "Sheet Font": **Signika** (default), Libre Caslon Text, or IM Fell English | Everything: body, labels, buttons, fields |
| `--font-avara` | Avara | Display only: the sheet's title and name, the steading's name, logos, a threat's name |
| `--font-fell` | IM Fell English, then the sheet font | Labels on the prop cards only: a threat's type and doom, a hazard's advance, a site's foundation |

Always write `font-family: var(--font-stonetop)`. Never name a face in a rule (the font picker's
own preview options are the exception), and never use `--font-primary`, which Foundry redefines.
Inputs, selects and textareas do not inherit a font; `.vtt .stonetop input` etc. already handle
them.

### Size

Body text in a window is **0.875rem (14px) × the reader's Sheet Text Size** (`--stonetop-font-scale`,
0.9–1.4). Nothing readable is smaller than **0.95× body** (`tests/styles/font-floor.test.js`).

| Token | Value | Use |
|---|---|---|
| `--st-fs-2xs` | 0.95em | Micro labels, tags (the floor) |
| `--st-fs-xs` | 0.96em | Captions, hints, dense labels |
| `--st-fs-sm` | 0.97em | Secondary / compact body |
| `--st-fs-base` | 1em | Default |
| `--st-fs-md` | 1.05em | Near-body emphasis |
| `--st-fs-lg` | 1.15em | Sub-headings |
| `--st-fs-xl` | 1.3em | Headings |
| `--st-fs-floor`, `--st-fs-floor-sm` | 0.86rem, 0.84rem × scale | The floor in rem, for text nested inside another em |

Rules:

- Use a token. If none fits, write `calc(Xrem * var(--stonetop-font-scale, 1))`.
- **Never a bare `rem` or `px` for words.** Bare `rem` ignores the Sheet Text Size setting; bare
  `px` also ignores the interface size.
- `em` multiplies when nested (0.95em inside 0.97em is 0.92). For anything that nests, use the rem
  form.
- Display sizes (1.6em, 2.2em, `--font-size-display`) stay literal.
- Icons and numerals pinned inside a fixed-pixel shape may be smaller, by exact-selector exemption
  in the font-floor test. Words never go on that list.

### Weight, case, style

- Headings and names: **bold**, upright (`font-style: normal`).
- **Italic** is for flavour and hints: the playbook blurb, appearance line, instinct, a step hint.
  Brackets stay upright in italics (the `@font-face` blocks handle it). The "No Italics" setting
  turns all of it off, so italics may not be the only thing distinguishing two pieces of text.
- **An upright-bracket face sits only beside a whole face of its weight and style.** A face
  declared for the brackets alone, where the family has no other face at that weight and style,
  becomes that weight and style, and every other letter falls through to the next family. Libre
  Caslon has no bold italic (a move's trigger is built from its Italic, made heavier) and Avara no
  italic at all, so neither gets a bracket face there. Both stylesheets are held to it by
  `tests/styles/caslon-metrics.test.js`.
- **Small caps** (`font-variant: small-caps`): stat names (Strength, Dexterity…).
- **Uppercase with tracking**: eyebrow labels and table headers — vitals titles, "FORTUNES", a
  follower section heading, a residents-table header. Use `letter-spacing: 0.04em` for dense
  labels and `0.06em` for eyebrows; no pixel tracking.
- Numbers that line up (HP, tier labels) use `font-variant-numeric: tabular-nums`.
- Capitals in a box sit high. Chips trim to their caps (section 7); other cases read
  `--st-caps-nudge` / `--st-caps-lift`, which the font setting rewrites per face. Never hand-tune a
  pixel nudge.

---

## 5. Shape, space, stacking, motion

### Radius

| Token | Value | Use |
|---|---|---|
| `--st-radius-sm` | 3px | Buttons, inputs, chips with square corners, small boxes |
| `--st-radius` | 4px | Cards, window frames, dashed add rows |
| `--st-radius-lg` | 6px | Larger containers: steading cards, follower cards, tables, chat cards |
| `999px` | — | Pills |
| `50%` | — | Discs and round radios |

Nothing else, apart from the on-canvas HUD (the time banner and the tab rail use 8–12px because
they hang off a screen or window edge) and 1–2px on glyph-sized boxes.

### Space

There are no spacing tokens. Use the scale the stylesheet already keeps:

- **2 · 4 · 6 · 8 · 10 · 12px**, then **14 · 16px** for gaps between sections.
- Icon to label: `0.4em` (or 4–6px in a compact control).
- Inside a card: `8px 12px`. Inside a larger steading-style card: `10px 14px 12px`.
- Between cards in a grid, and between page sections: **12px** (`--stonetop-section-gap`). Between
  stacked move cards: 6px. Between move groups / details sections: 14px.
- Sheet tab bodies: `padding: 0 12px 12px` (character) or `12px` (steading).

### Stacking

Foundry's ladder is window 100–9999, tooltip 9999, notification 99999. Inside a component use
single digits. For something that must sit above every window use `--st-z-above-windows` (9998);
for a hover pop-over opened from inside a window (a tooltip, a preview, an autocomplete list) use
`--st-z-popover`. Never a four-digit number of your own.

### Motion

- Transitions change **colour and opacity only**, and name their properties:
  `transition: background-color var(--st-duration), border-color var(--st-duration), color var(--st-duration)`.
  Never `transition: all`
  and never a metric on a button — core's `transition: all 0.5s` on window buttons makes a resizing
  button flicker under the pointer. To take a whole window's buttons off it, scope one rule to the
  window root at a bare button's weight, `:where(.stonetop-x-dialog) button { transition: … }`
  (core's rule is layered, so it loses; a class-named transition of ours still wins), rather than
  listing the buttons one class at a time.
- Durations are tokens on `:root`, on a scale named like the radii:

  | Token | Value | Use |
  |---|---|---|
  | `--st-duration-sm` | 0.12s | The quicker step: most hover washes, rules lighting, a control fading in |
  | `--st-duration` | 0.15s | The default colour change: a button skin's background, border and ink |
  | `--st-popout-fade` | 250ms | A pop-out tile that waits for the pointer (zeroed under less motion) |
  | `--st-edit-reveal-delay` | reader's setting, default 1s | Before an edit pencil fades in |

  Never write 0.12s or 0.15s in a transition (`token-literals.test.js`), and no third quick
  duration: 0.1s and 120ms were folded into `--st-duration-sm`. A duration that is deliberately
  different (a 0.18s or 0.25s ease, an animation's own length) stays a literal in seconds.
- Motion off is **one root class**: `:root.stonetop-less-motion`, which `applyReduceMotion`
  (settings.js) puts on when the OS asks (`prefers-reduced-motion: reduce`) or the Reduce Motion
  setting is on. Write the stopped state as `:root.stonetop-less-motion .x { animation: none; … }`,
  or gate the motion itself as `:root:not(.stonetop-less-motion) .x { animation: … }`. Never write the
  media query yourself, and name the end state (the wash, `opacity: 0`) rather than relying on a
  zeroed duration. `.stonetop-reduce-motion` is the setting alone: it drives the blanket that zeroes
  durations inside `.stonetop` and hides the hover-zoom popups, and nothing else uses it. JS checks
  `prefersReducedMotion()` from `module/utils/reduced-motion.js`. Guarded by
  `tests/styles/reduced-motion-exits.test.js`.
- **Movement is a `@keyframes` animation, never a transition.** A transition on `transform`,
  `left` or `top` replays whenever a re-render moves the element, and has no stopped state to
  name. A straight move reads its ends from custom properties the script sets (the road panel's
  marker: `--stonetop-trail-from` / `--stonetop-trail-to`, walked while it wears `is-walking`). A
  mark that follows a curve (the party mark on the route maps and on the scene) is moved frame by
  frame from `requestAnimationFrame` or the canvas ticker, only after `prefersReducedMotion()` says
  no. Either way the redraw has already put the mark at its destination, so less motion means
  skipping the walk, not shortening it.
- **An element on `<body>` is outside the blanket.** The setting's blanket only reaches inside
  `.stonetop`, so `#stonetop-letter-notice` and `#stonetop-moment` gate their own animations:
  `:root:not(.stonetop-less-motion) #stonetop-moment.is-playing { animation: … }`. Its base rule
  must then be the finished look (opaque, in place), because that is all a reader with motion off
  ever sees.
- **Table moments are self-coloured.** The band (`module/moments/`, the TABLE MOMENTS block) sits
  over the canvas and any window, on every client at once, each in its own palette. One fixed look,
  bone on near-black umber with a gold rule, reads the same over all of them and clears 15:1, so it
  does not read the palette tokens and is not repainted for dark or high contrast. Its words are a
  `role="status"` region put in 100ms after the band (a live region inserted with its text already
  in is not read by every screen reader). Guarded by `tests/styles/moments.test.js`.

---

## 6. Surfaces

### Windows

- A Stonetop window carries **`.stonetop`** on its root. That one class gives it the parchment, the
  slate title bar (`--st-accent-fill`), the 4px frame with its drop shadow, the reader's font, the
  slate focus glow and the font scale on `.window-content`.
- Scrollbars inside sheets are hidden (`scrollbar-width: none`) on purpose; content scrolls without
  a gutter.
- Core windows we restyle (currently only User Configuration) are tagged `.stonetop-themed` by the
  allowlist in `module/utils/window-theme.js`. Nothing untagged is touched.
- A core *question* (a bare `DialogV2.confirm` with no class of its own) can't be tagged that way
  without tagging every DialogV2. Wrap the core method that asks it and
  dress it (`dressConfirm()` / `withDressedConfirm()` in `module/hooks/core-confirms.js`), which
  keeps core's callbacks and changes only the classes and the button words.

### Cards

The shared recipe (move cards, invocation cards, special possessions):

```css
border: 1px solid var(--color-border-light-2);
border-radius: var(--st-radius);
padding: 8px 12px;
background: linear-gradient(var(--st-card-fill), var(--st-card-fill)), var(--st-card-veil);
/* header inside: */
border-bottom: 1px solid var(--st-card-rule); padding-bottom: 5px; margin-bottom: 4px;
```

Variants that exist for a reason:

- **Steading card** (`.steading-card`, also the relationships panel): a larger container —
  `--st-radius-lg`, `padding: 10px 14px 12px`, a 3.5% ink wash, a 10% ink border. It declares
  `--st-surface` so cut-outs drawn on it match.
- **Follower card**: opaque paper with a tinted header band and `--st-radius-lg`; beasts,
  livestock and custom followers add a 3px left edge.
- **Nested cards** (GM Toolkit entries): rule only, no fill. A third box deep gets no wash.
- **Prep card** (the GM Toolkit's encounter and expedition cards, siblings of the site cards):
  warm paper from `--st-prep-card-paper` to `--st-prep-card-paper-lo`, a `--st-prep-card-line`
  border and header rule, `--st-prep-card-shadow` (`-hover` under the pointer), and an inset
  accent edge from `--st-bundle-edge` (green once the card is filed as done). The dark pages
  re-point the four `--st-prep-card-*` tokens; never write the paper as a literal.
- **Threat / site / hazard cards and love letters**: their own parchment (`--tc-paper`, `--tc-ink`,
  `--tc-rule`) because they are props, not sheet furniture. Their accent arrives inline as
  `--threat-accent-raw` and the stylesheet derives `--threat-accent` from it.

### Headings and labels

- **Section heading on a sheet**: `<h3 class="stonetop-move-group-title">` from
  `templates/actor/partials/section-heading.hbs` — bold, upright, with core's maroon heading
  underline. Use the partial; it also carries the search field and edit pencil slots.
- **Heading inside a card**: `h3.steading-list-heading` — `--st-fs-xl`, bold, with a 12% ink
  hairline beneath. The maroon rule stays outside cards.
- **Eyebrow label**: `--st-fs-xs`/`sm`, bold, uppercase, tracked (`.steading-stat-label`,
  `.stonetop-follower-section-heading`).
- **Stat label**: small caps, bold, at the floor size.

### Boxes for numbers

Stats, vitals and the name plate are **octagons**: a 2px frame made by padding a
`--color-border-dark` box and clipping both it and its `--stonetop-bg` inner with a corner cut
(8px outer, 6px inner). Reuse `.stonetop-stat-box`, the vitals `.cell`, or
`.stonetop-follower-hp-octagon` (`--oct-cut`) rather than drawing another.

A header's name shrinks to fit beside its portrait rather than pushing the header taller. On the
NPC and monster headers a long name shrinks until it stops wrapping past the portrait's height
(`fitDisplayName`). On the character header the name plate shrinks until it ends on the
portrait's bottom edge (`name-plate-fit.js`). The two measure different things but share the
rest (`keepNameFitted` refits on resize and once the webfont is in, `largestFitting` finds the
size), and one floor, `--st-fs-name-floor`. The plate's steps: first the name drops to
`--st-pc-name-min-size`, then "I am called..." moves onto the name's line and the name drops to
`--st-pc-name-inline-min-size`. Past the floors the plate overhangs. Each fitted size is a custom
property whose fallback is the unfitted size, so the stylesheet still decides what unfitted means
(`tests/actors/character/name-plate-fit.test.js`).

Under the character header's portrait, the appearance line runs the header's full width, its
text starting where the page below starts its own: the tabs' 12px gutter in the modern layout,
flush with the portrait in classic, where the stat block has no gutter.

A box in a row of boxes holds a label and its number, nothing more. A note on a value (the
armor source on the NPC and monster headers) is a caption under the whole row,
`.stonetop-vitals-armor-caption`: inside one box it makes that box taller and the row stretches
its neighbours to match, leaving them half empty (`tests/styles/vitals-armor-caption.test.js`).

### Lists

- Every list the system renders uses a **spiral bullet**, not the browser's disc
  (`tests/styles/spiral-bullets.test.js`):

  ```css
  li { position: relative; padding-left: calc(var(--stonetop-bullet-size, 10px) + var(--stonetop-spiral-gap)); }
  li::before { content: ""; position: absolute; left: 0;
    top: calc((1lh - var(--stonetop-bullet-size, 10px)) / 2 - var(--st-caps-lift));
    width: var(--stonetop-bullet-size, 10px); height: var(--stonetop-bullet-size, 10px);
    background: var(--stonetop-spiral-icon) no-repeat center / contain; opacity: 0.55; }
  ```

  Write the `top` formula out in each rule; the test checks for it.
- **"Add a row"** is a full-width dashed button: `.steading-list-add` (or one of its siblings) —
  `1px dashed var(--color-border-light)`, `--st-radius`, transparent, `--st-fs-xs`, a `fa-plus`
  then the label, hover `var(--st-on-dark-raised, hsl(210 10% 92%))`.
- **A list of things to unfold** is a `.stonetop-fold` per entry (a native `<details>`, with
  `.stonetop-fold-summary` and `.stonetop-fold-caret`), remembered through redraws by `data-fold` and
  `wireOpenFolds` (`module/utils/open-folds.js`). Laid out as tiles side by side, as the GM Toolkit's
  Love letters and Custom moves are, add `.stonetop-fold-tiles` to the list, `.stonetop-fold-tile` to
  the `<details>` and `.stonetop-fold-tile-summary` to its summary; the open card is the view's own.

### Tables

The residents table is the model: a `--st-radius-lg` frame with a 12% ink border; a header band
(8% ink wash, bold uppercase `--st-fs-sm`, 2px rule beneath); rows at least 32px tall, divided by
6% ink hairlines. No zebra striping and no row hover fill.

---

## 7. Controls

### Buttons

Four skins. Pick one; do not restate its colours in a new rule.

| Skin | Class | Look | Use |
|---|---|---|---|
| **Primary** (slate solid) | `.stonetop-cta` (`--wide` for a lone footer button); `.stonetop-guide-btn--primary` in a guide's nav; any button in `.stonetop.dialog .dialog-buttons` | `--st-btn-primary-*`, weight 600, `--st-radius-sm`, `padding: 4px 14px`, min-height 32px | The one thing the window is for |
| **Secondary** (paper outline) | `.stonetop-guide-nav button`, `.stonetop-cf-mini-btn`, `.stonetop-camp-inline-btn` | `1px solid var(--color-border-dark)`, fill `--stonetop-bg`, hover `--st-on-dark-hover` | Back, Cancel, a neutral action beside a primary |
| **Inline** (slate outline, small) | `.stonetop-inline-btn` | transparent, `--st-slate-rule` border, `--st-quiet-ink`, `--st-fs-xs`, `padding: 2px 8px` | An action inside a card or row (Spend, Pay cost) |
| **Add** (dashed) | `.steading-list-add` and siblings; `.stonetop-add-chip` for the pill form | dashed border, transparent | Adding an entry to a list |

- **Destructive**: `.stonetop-dialog-btn--danger` on a dialog's confirm, `.stonetop-inline-btn--danger`
  inline, `.stonetop-cf-mini-btn--danger` for a boxless ✕. All paint from `--st-red-*`. Red is for
  what cannot be taken back; an action its neighbour undoes stays plain.
- **Icon-only**: no box at rest, muted ink, and a visible hover (a 6% ink wash, or `--st-red-bg`
  for a remove). Needs an `aria-label` and a `data-tooltip`.
- **Chat cards**: `.card-buttons button` (tan, uppercase) for secondary actions; the roll's main
  follow-up ("Roll your damage") is slate. That skin is scoped to `.pbta-chat-card`. A posted
  move's card (`.stonetop-chat-move`) is not one, so the skin's button rules name both
  (`:is(.pbta-chat-card, .stonetop-chat-move) .card-buttons button`). Their row is `.card-buttons.stonetop-roll-actions`;
  on such a card it wraps, and a long label wraps inside its button, since these say whole sentences.
  All are tan but a sent move's Roll, which is the one thing its card is for. A button in a posted
  move's action row takes its face from `cardButtonFace` (`utils/chat.js`), which wraps the label in
  `.stonetop-chip-text`, because that row's `line-height: 1.3` lifts a bare label off its icon. A roll card's
  button keeps its label bare: on core's leading the flex row centres it within 1px in every sheet font, and the
  wrap measures no better (in Libre Caslon, half a pixel worse). Give no other card button a fractional
  `line-height`.
- Core gives every button in a V1 window `width: 100%`, `line-height: 28px` and
  `transition: all 0.5s`. The shared classes undo all three; a hand-rolled button has to as well.
- **Outside any window** (a layer of ours over the canvas, such as the relationship map's bars on a
  Scene) core's bare `button` rule pins `height` and `min-height` to a fixed size that a window's
  compatibility layer would have let go. Let it go once for the whole layer, at a bare button's
  weight, so each control sizes as it does in a window and one that names its own height keeps it:
  `:where(.stonetop-relmap-scene-bars) button { height: auto; min-height: 0; }`. Not a patch per
  button.
- Icon first, then the label. Buttons name what they do (section 8).
- `.stonetop-readonly` turns off every button under it. A button that only takes the reader somewhere
  (to another tab or sheet) stays live there with `pointer-events: auto` on its own class, as the Plans
  pointer does (`.stonetop-plans-pointer-btn`, an Inline button in a gap-spaced `.stonetop-plans-pointer` row).
- **Words inside a sentence** that take the reader somewhere are a `<button>` wearing `.stonetop-book-cite`
  (a printed page) or `.stonetop-text-link` (anywhere else, e.g. the character Notes tab's "Steading's
  Notes tab"). Same look: inline, bold, the sentence's own font and ink, no underline, and NO tooltip: the
  words say where it goes. A citation darkens on hover unless the partial is passed `quiet=true`
  (`.stonetop-book-cite--quiet`, the Plans hint's); `.stonetop-text-link` does not. Never put a sentence that holds
  one in a flex row: the row's gap would split the words around it. `.stonetop-text-link` alone in a row of
  buttons, with no sentence round it, is fine (the Tutorial's Skip this step).
- **A name in a running list that opens its own window of actions** (a wound's name on the sheet's
  wounds line, `.stonetop-wound-open`) is a `<span role="button" tabindex="0">`, not a `<button>`: a
  button is one box and never splits across lines, and the list is running text that a narrow sheet
  breaks inside a name (user's call). It stays at the sentence's weight, not bold (user's call), keeps
  the thing's own detail as its hover (a titled one, section 9), and the sheet's `wireKeyboardButtons`
  gives it Enter and Space. An icon before such a name is written flush against it and made `inline`,
  not Font Awesome's `inline-block`, so no line ends on the icon. Actions are never revealed beside the
  name on hover: they reflow the line under the pointer.
- **A book citation needs no markup of its own.** Write "Book I, p.240" (or "Book II p.370", "Book I,
  pp.75, 581") in plain text and `module/books/book-cite-links.js` makes it a `.stonetop-book-cite` as any
  window or chat card renders. A GM always gets the link (with no PDF set it opens the rulebook setup); a
  player gets it only into Book I and only once its PDF is set, otherwise it stays text, the chip
  partial's included. Name the book: a bare "(p.216)" is linked only
  when its own paragraph named a book before it. Nothing wires a click: one capture-phase listener serves
  the whole client.

### A decision the sheet is waiting on

Something the rules leave to the reader, which the sheet can set for them but must never block on
(a stat block the book prints with "Armor 1 to 3", a card of tick boxes), is a **strip of lines**,
one per decision: `.stonetop-monster-choices` is the first, between the monster sheet's header and
its tabs. It wears the gold caution rule down its left edge and no fill, as every flagged-not-blocked
note does. Each line is a question in bold, the book's own words under it where they need saying,
then a `.stonetop-field-btns` row: the list or text box, and Inline buttons that name the outcome
("Set its Armor"), with "Leave as printed" last to dismiss the line for good. A line goes away once
it is answered or dismissed, and the strip with its last line. The exception is a line the book has
settled again in play (`repeat`, a vortex's size): it stays, open on its last answer, and its last
button reads "Stop asking". Setting one line redraws the sheet, so what is picked or typed on the
others is kept and drawn back. Do not ask in a dialog as the thing
is created: nobody is there when a seed or a fight creates it.

### Buttons beside a field

Any row with a button next to an input or select is a **`.stonetop-field-btns`** row; the buttons
stretch to the field's height and never set their own (`tests/styles/field-btns.test.js`). Square
steppers read a per-row `--st-square` for both the input's height and the button's width.

### Fields

There is deliberately no global input skin. A field on the sheet is bare text on the page with a
slate focus glow. A field in a form or dialog is a **well**:

```css
background: rgb(var(--st-paper-rgb) / 0.7);
border: 1px solid var(--st-on-dark-rule, #999);
border-radius: var(--st-radius-sm);
padding: 4px 8px;
/* :focus */ border-color: var(--st-btn-primary-border); box-shadow: 0 0 4px var(--color-shadow-highlight);
```

Use `.stonetop-cf-input` / `.stonetop-cf-textarea` with a `.stonetop-cf-label` (column, 4px gap,
`--st-fs-sm`, weight 600, `--st-text-secondary`). Placeholders are `--st-text-muted`, italic, and
vanish on focus, except in a field that is focused the moment it appears (the relationship map's
line box) or whose hint is its only label (a gathered document's note on the GM Toolkit cards):
there the hint stays. Such a field wears `.stonetop-hint-stays`, which the global focus rule
leaves out; don't win against that rule with a heavier selector. Read-only state is `.stonetop-readonly` on an ancestor. A select or a text or
number field wearing `.stonetop-cf-input` grows with its text (core pins both at one fixed height,
which cuts words off at the larger Sheet Text Sizes); don't give one a fixed `height`. A field sized
to match a neighbour is sized in `em` and listed in `cf-field-height`.

A text box that reads typed marks (a move's asterisks and dashed lines) explains them with a
**formatting key** under it, not a sentence: the `stonetop.format-key` partial (`noTrigger` where
the box holds no move, `noList` for a one-line box, `bullets` where nothing is ticked from the list). It is `.stonetop-format-key`, a two-column grid of
`.stonetop-format-key-row`s under a `.stonetop-format-key-head` ("Type" / "To get"), what to type
on the left (`.stonetop-format-key-typed`) and the same row's words drawn as they come out on the
right. It is upright, never a hint's italic, so an italic row shows; each result names its style in
words too, for a reader with "No Italics" on. `tests/utils/custom-move-text.test.js` runs every
typed sample through the formatter.

A field the script has found **wrong** carries `aria-invalid="true"`, beside words that say why. One
rule paints every such field, `.stonetop :is(input, select, textarea)[aria-invalid="true"]`: a
`--st-danger-ink` border doubled by a 1px outline. Don't write a window's own invalid look
(`tests/styles/field-invalid.test.js`).

### Checks, radios, marks

- **Checkbox**: the SVG-skinned box, `--st-check-size` square (15px × scale). Use
  `class="stonetop-check"`. A checkbox with a class that is not in the master selector list falls
  back to the browser's own box, and `tests/styles/checkbox-skin-coverage.test.js` will say so. The
  shared class also fades a disabled box, so a box with a class of its own carries both.
- **Radio**: native with `accent-color: var(--st-accent-fill)`, or the drawn 13px slate ring whose
  checked state is `radial-gradient(circle, var(--st-accent-fill) 0 44%, transparent 48%)`.
- **Game marks** are glyphs, not form controls in disguise: ◇ diamonds for load and uses, ○
  circles for holds and tracks, blood drops on two arcana. They read `--stonetop-diamond-icon` and
  friends so the dark pages can swap the art. In prose use `.stonetop-glyph` (never italic).
- **Toggle switch**: `.stonetop-toggle-track` (36×20). **Segmented choice**:
  `.stonetop-segmented-picker`; the chosen segment takes `--st-btn-primary-bg` with
  `--st-btn-primary-text` (restated for themed windows, whose label ink would otherwise win), and a
  radio strip's segments carry the slate hover and the keyboard focus ring. A strip adds only its
  own padding, font and size.

### Chips, pills, tags, badges

| Kind | Shape | Class |
|---|---|---|
| Roll chip (`+STR`) | outline, `--st-radius-sm` | `.stonetop-move-roll-chip` |
| Tag / trait / filter / reminder | pill, `999px` | `.stonetop-follower-tag`, `.stonetop-reminder-chip`, `.stonetop-cf-tag` |
| Status (Dead, Condemned, NPC) | pill, uppercase, pinned height | `.stonetop-dead-tag`, `.stonetop-condemned-tag` |
| Count | 18px disc | `.stonetop-condemn-count` |

Centring is not optional and not done by eye (`tests/styles/chip-centring.test.js`):

- A **text-only chip** trims its own line box:
  `text-box: trim-both cap alphabetic; padding: calc(1px + var(--st-trim-top)) 8px calc(1px + var(--st-trim-bottom));`
- A chip with an **icon or a count** is `inline-flex; align-items: center`, its label is wrapped in
  **`<span class="stonetop-chip-text">`** (which takes the trim), and its icon is sized
  `round(1em, 1px)`.
- A chip whose words are **lowercase by convention** (follower tags) trims to `ex` and pads with
  `--st-trim-ex-top` / `-bottom`. A chip showing **typed** words decides in code: a reminder typed
  all in lowercase gets `stonetop-reminder-chip--lowercase` (`gear-reminders.js#chipsFrom`), which
  trims its label to `ex`.
- A label whose box is **whole pixels from its edge to its words** (px border and padding, and a
  line height rounded with `round(…, 1px)`) pads with **`--st-trim-snap-top` / `-bottom`** instead.
  They round the baseline to a whole pixel below the label's top, so the words move with the box
  wherever the box lands. On the plain pair, a box that lands between pixels rounds its edge one way
  and its words the other, and the words read up to 1.5px off. In use: the person picker's chips and
  footer buttons, and the left rail (`.stonetop-guide-toc-text`).
- No per-chip pixel nudges.

**A sentence in a flex or grid row goes in one element.** Printed bare beside an icon or a checkbox,
each bold word, link or live value in it becomes an item of its own, with the row's gap around it and
its spaces gone ("power of  Danu  ?"). `<span>{{{html}}}</span>`, never `{{{html}}}` on its own
(`tests/templates/flex-row-html.test.js`). Code
that wraps words in text already drawn goes through `replaceTextMatches`
(`module/utils/text-nodes.js`), which keeps the pieces one item (`tests/utils/text-nodes.test.js`).

### The edit pencil

Editable sections show a pencil only on hover: `.stonetop-section-edit` at opacity 0, fading to
0.5 after `--st-edit-reveal-delay` when its section is hovered and to 1 under the pointer; shown
at 0.5 always on touch (`@media (hover: none)`). The matching confirm is `.stonetop-section-done`.
The glyph is `fa-pencil`.

### States

| State | Treatment |
|---|---|
| Hover, on a slate thing | `--st-btn-primary-bg-hover` |
| Hover, on a pickable surface | `--st-slate-hover-bg` (+ `--st-slate-hover-border`) |
| Hover, on a paper button or row | `--st-on-dark-hover` / `--st-on-dark-raised` fallbacks, or a 6% ink wash |
| Hover, on text that does something | Nothing new on the words: text you can press or that has hover help is **bold** at rest, and the row or field under it may take a faint wash. Never an underline (solid or dotted) or a dotted border as the cue. |
| Selected (one of a set: tab, filter, segment) | `.is-active` — slate fill, `--st-btn-primary-text` |
| Chosen (an option you have taken) | `.is-selected` / `.is-checked` — the green family, or a slate border |
| Disabled control or option | `opacity: 0.4`, and `cursor: not-allowed` on a button; a disabled primary also drops its slate fill. A control that is locked but must still read keeps `opacity: 1`. One whose tooltip says why it is unavailable is `aria-disabled="true"` with a guard in its click handler, not `disabled`: a disabled button takes no pointer events, so its tooltip never shows. |
| Working (a press the browser is still carrying out) | `.is-busy` on a `.stonetop-cta`, with `aria-disabled="true"`, `aria-busy` and a guard in its click handler: it keeps its slate fill (not faded like a disabled button), its icon becomes `fa-spinner fa-spin`, its label says what is happening ("Preparing pages…"), and a `role="status"` line beside it says how long. If the work holds the page (`print()`), paint the sign first (`afterPaint`, `module/print/print-job.js`). |
| Disabled check or mark | `opacity: 0.35` (the master skin's) |
| Focus | `outline: 2px solid var(--st-btn-primary-border); outline-offset: 2px` on `:focus-visible` (text fields keep the glow instead). Never the primary *fill* token: it is darker than the page on Lamplit, and the ring disappears. An inset ring (`outline-offset: -2px`) is right inside a container that clips. |

---

## 8. Dialogs and guided windows

### Getting the skin

| Window | How |
|---|---|
| AppV1 `Dialog` | `new Dialog({...}, { classes: ["dialog", "stonetop", "stonetop-<name>-dialog"] })` |
| `DialogV2` | `classes: themedDialogClasses("stonetop-<name>")` from `module/utils/window-theme.js` |
| A question with named answers | `askWithButtons()` / `confirmOutcome()` from `module/utils/ask-with-buttons.js` (the `.stonetop-ask` window: one full-width button per answer; to put short answers two to a row, as the wound window does Edit / Remove, pass `classes: ["stonetop-ask--pairs"]`, never `flex: 1 1 0` halves, which let the shrink-to-fit window wrap their labels) |
| A custom `Application` | include `"stonetop"` in `defaultOptions.classes` |

A dialog opened without these comes up in Foundry's own chrome. There is no global hook that
catches it.

### A relationship map popped out (Foundry v14)

The map window can move into a browser window of its own (`module/utils/detached-window.js`). A
question it asks should come up where the reader is working, on that screen, and nothing else should:

- An AppV1 window opens there only if it says so: `get _followsReader() { return true; }` on the
  class. `StonetopDialog` answers no, so a window opened by a socket or a chat card never lands on
  the other screen. The people chooser, the content picker and the New person worksheet say yes.
- `askWithButtons()` / `confirmOutcome()` take `here: true` for a question asked from the map; a
  `DialogV2` of your own spreads `renderOptions: hereRenderOptions()`.
- A notice about the map goes through `notifyNear(app, level, message)`, which shows it in the window
  the app is in, and a popup or menu measures the window its anchor is in (`hostWindow`), never the
  bare `window`.
- A window in a browser window of its own wears `stonetop-detached-primary` (the one that owns and
  fills it: the map) or `stonetop-detached-guest` (a dialog put in it and centred there). They are
  any `StonetopDialog`'s, not only the map's, so a rule for how a window looks out there hangs on
  them, not on a relationship-map class.

### Footer buttons

- **Buttons name the outcome they commit**: "Spend 1 Surplus, clear Malcontent", "Stand the muster
  down" — not "OK" / "Yes". Don't use `Dialog.confirm`, which hard-wires Yes/No.
- **No extra close buttons.** Every window already closes from the × in its header (and Escape),
  so a footer button that only closes the window is never added. That covers a "Close" under a
  notice, a page to read, a picker whose rows act on their own, and a menu of actions (the wound
  window: Tend / Edit / Remove, nothing else). Closing answers `null` from `askWithButtons()`, the
  same as a Close button did. A V1 `Dialog` left with no footer button is built with
  `createInlineActionsDialog()` and `buttons: {}`, so Enter and Tab don't reach for a missing one.
  A dismissive button stays only where it is the other half of a choice: "Cancel" / "Keep it"
  beside a button that commits something, or a button that does more than close ("Close for now"
  saves first).
- The affirmative sits on the **left**, the dismissive (`cancel` / `no` / `close`) on the right.
  The stylesheet orders them by `data-button`.
- Footer buttons are slate, at least 32px tall, and wrap a long label with normal leading. A
  per-dialog override of `display`, `align-items`, `justify-content`, `min-height` or `line-height`
  must carry the `.vtt .stonetop.dialog` scope or it silently loses
  (`tests/styles/dialog-button-specificity.test.js`).
- The destructive confirm takes `stonetop-dialog-btn--danger`.

### Guided windows

Walk-throughs (Welcome, Introductions, Spring, Seasons Change, Share) share the **guide shell**:
`.stonetop-guide-split` → `.stonetop-guide-toc` (a 168px rail; the current step is bold green) +
`.stonetop-guide-main` (padding `12px 20px 16px`, 12px gap) containing a `.stonetop-guide-banner`
(icon, title, italic sub-line) and ending in `.stonetop-guide-nav` (Back on one end, the
`.stonetop-guide-btn--primary` on the other, with `.stonetop-nav-arrow` glyphs).

A guide that edits a stored record in place saves every field on change, with no render, and
re-renders only for a structural edit (add, remove, reorder); it has no "Save for now" and no
save button. One window can walk two step lists over the same record (the expedition window's
Plan and Run modes, `_steps` switched on a mode): the shared steps are the same step objects,
the window's title follows the mode, and a list's last step names where it goes next ("Run this
expedition"). A wizard's step bodies reuse the Create a Site wizard's cards, tables, hints and
preview (`.stonetop-cs-*`, `.stonetop-cf-*`): those rules, and the Die of Fate table editor's, are
scoped to `.stonetop-cs-host`, which every window that draws them lists in its `classes` (Create a
Site, the expedition window, the world's Die of Fate tables window). Add the class to a new host;
don't copy the rules under its own root, and don't borrow another window's root class for them.

**The Tutorial** (`module/tutorial/`, switched off until it is ready: `isTutorialEnabled`) wears the guide shell without the nav's Back and Next: its
rail lists lessons under an eyebrow per seat (`.stonetop-tutorial-seat`), and its main column is a
list of numbered steps (`.stonetop-tutorial-steps`). Only the current step shows its words and
buttons. A step's mark is its number, blue while it is the one to do and a green tick once done; the
bold title and the tick's `role="img"` label say the same without the colour. The current step has
one primary (`.stonetop-cta`: **Show me**, or **Carry on** on a step that is only read), a lesser
**Show me** as an Inline button beside **Carry on**, and **Skip this step** as a quiet line of
italic words (`.stonetop-text-link` with `.stonetop-tutorial-skip`), never a second box. Its foot is a
`.stonetop-guide-nav--end` of secondary buttons.

**The Tutorial's ring** (`.stonetop-tutorial-ring`) is the one mark this system draws over other
people's chrome: round a button on any sheet, in core's sidebar or on the map. It is on `<body>`,
`position: fixed` at `--st-z-above-windows`, and takes no pointer events, so the button under it
is what gets pressed. Two lines (`--st-blue-text` inside `--st-page`) so one of them shows on
every page tone and on a map. Being outside `.stonetop`, it gates its own pulse on
`:root:not(.stonetop-less-motion)`. Do not reuse it for emphasis elsewhere; a row that needs
pointing out inside our own window uses `flashHighlight`.

**A stepped author** (the custom move, love letter and inventory item windows) keeps its save
button and Cancel at one end of the nav and Back / Next at the other, and saves from any page. The
exception is one whose last page says where the thing goes: **Send a Move to Chat** hands the
primary to **Next** until its last page ("Who it's for"), where Next goes dead, drops the fill by
itself, and **Send to chat** takes it. The commit button stays where it is, as a plain nav button,
so a GM who knows the window can still send from any page.

**An author that can start from something that exists** (the send window's "Start from an existing
move", the love letter's "Start from an existing letter") offers it on a NEW thing only, as a
`.stonetop-inline-btn` with `fa-copy` over the first field, as wide as its words. The pick is
copied into the open form with no redraw; anything the form says that the copy does not carry (who
it is for) stays, and the window asks before a copy replaces something written ("Replace it with
{name}" / "Keep what I wrote"), but not before it replaces its own last copy.

**The tabbed chooser** (`pickContentOption({ tabbed })`) is as tall as its tallest page. Give it a
`height` when its pages differ greatly in length (the send window's "Start from an existing move":
1 row to 28): `.stonetop-content-picker--paged` then pins the rail and scrolls each page by itself.
A paged chooser with more rows than a reader will page through takes a `find` box too (the people
chooser's skin, `.stonetop-content-picker-find`): while it holds anything the rail steps aside and
the matching rows of every page show under their headings, the first match picked, so Enter makes
it. Nothing matching leaves Confirm disabled.

Character creation and level-up have their own chrome (`.stonetop-onboarding-*`,
`.stonetop-levelup-*`): a slate header band with progress dots, an uppercase slate step title, an
italic hint, then option cards (`padding: 8px 10px`, 2px border, slate when hovered or selected).
New steps in those flows reuse those classes.

---

## 9. Chat cards, journal pages, HUD

- **Chat cards** are built by `module/utils/chat.js` as
  `<section class="pbta-chat-card stonetop-roll-card">`. The message gets the paper, a
  `--st-radius-lg` corner and body ink only because it contains that class. Every chat selector is
  prefixed `:is(#chat, #chat-notifications, #chat-popout)`. A plain chat message keeps core's look,
  so **never put Stonetop-tokened markup in a message without the card wrapper** — on the dark
  pages its ink would turn bone on core's light parchment.
- **Tier ladder**: `ul.stonetop-move-tiers` with `--st-tier-*-text` labels in a
  `--st-tier-label-width` column; the rolled rung gets a 10% wash and an inset 3px edge. The result
  block has a 5px left edge in the tier's colour.
- **Journal pages** (bestiary, threats, sites, the timeline) carry their own page classes. Printed
  book art gets the warm `--st-art-frame`, which deliberately stays paper-coloured on the dark
  pages.
- **HUD** (the season banner under the top edge, the fight ring round a token, the letter notice,
  the table moment band, the Game Paused band): drawn over the map rather than on paper, so they
  keep fixed colours through every palette and have their own tokens (`--stonetop-banner-*`,
  `--stonetop-fight-ring-*`). Name such tokens on `:root` `-lettering` / `-paper`, not `-ink`: the
  palette tests measure every `:root` `-ink` against the sheet's page. The letter notice, the
  moment and the paused band (`--stonetop-pause-*` on `#pause`) declare theirs on the element
  itself, out of those tests' reach, and measure their own contrast in their own tests.
- **The rules on the pause screen** (`.stonetop-pause-rules`, `module/pause-rules/`) are the one
  HUD that carries body text, so its ground is denser than the paused band's and every lettering
  on it holds 7:1 over white (`tests/styles/pause-overlay.test.js`). It stands in for core's
  `#pause`, which it hides while up. It sits outside every `.stonetop` window, so it names its own
  `--stonetop-bullet-size` and the light spiral, and sizes its words with
  `calc(Xrem * var(--stonetop-font-scale, 1))`. Its cards are stacked in one grid cell so the band
  keeps the height of the longest; they change by an opacity fade whose two durations the script
  mirrors (`FADE_MS`, `QUICK_FADE_MS`).
- **Pop-overs and tooltips** on the paper use `var(--st-on-dark-raised, #fffdf7)` with a
  `--st-radius-lg` corner.
- **Hover help is Foundry's tooltip, never a native `title`.** A `title` is drawn by the operating
  system and ignores the palette and the Sheet Text Size. Core draws a plain `data-tooltip` as
  HTML, so there are two spellings: **`data-tooltip`** for words we wrote or a `{{localize}}` of a
  key we ship, and **`data-tooltip-text`** for anything printed from data (a name a player typed).
  In JS set the attribute the same way; do not write `.title`. A `title` stays only where
  Foundry's tooltip cannot reach (markup drawn inside pdf.js's iframe) or where it is not hover
  help at all (`journal-image-titles.js` sets one for a single synchronous read by core).
  When there are no words, remove the attribute: an empty one is still an attribute. A tooltip
  that JS changes or clears goes through `setTooltip` (`module/utils/set-tooltip.js`), which
  picks the spelling and removes both on empty; `js-tooltip-conventions.test.js` holds this.
  Hover help that needs a line break (`<br>`, which `data-tooltip-text` would print as text) and
  also carries words from data is a `data-tooltip` with every one of those words put through
  `escHtml` (the relationship map's Undo, `relmap/relmap-footer.js`).
  Hover help for something drawn on the canvas, which has no element to carry an attribute, is
  still core's tooltip, set as text: `CanvasTip` (`module/scene/canvas-tip.js`) lays a hidden
  anchor over what is hovered and waits core's own delay, since `game.tooltip.activate` does not.
- **A hover with a title** (a name, then a line or more about it: the steading's hold tray, a
  wound on the character sheet) is `data-tooltip-class="stonetop-titled-tip"` with
  `data-tooltip-html` holding a `.stonetop-titled-tip-name` span and a `.stonetop-titled-tip-text`
  span per line, every word from data escaped. Core draws it on a dark ground whatever the
  palette, so it takes core's light tooltip ink, never the page's.

---

## 10. Palettes and accessibility

Everything in this table is per player, and is a class or a custom property on `<html>` set from
`module/settings.js`:

| Setting | Class / property | What it does |
|---|---|---|
| Sheet Font | `--font-stonetop`, `--st-caps-nudge` | Signika / Libre Caslon Text / IM Fell English |
| Sheet Text Size | `--stonetop-font-scale` | 0.9–1.4× |
| Page: Lamplit | `.stonetop-dark` | Warm brown-black page, bone ink. Panels are a step **lighter** than the page. Primary buttons go near-black with a bone rule. |
| Page: Slate | `.stonetop-dark.stonetop-slate` | Lamplit with the warm tokens re-pointed cool. Hues unchanged. |
| High Contrast | `.stonetop-high-contrast` | Worn over any page. Every ink to 7:1, visible focus ring, underlined links, heavier hairlines. |
| Paper Texture | `.stonetop-no-texture` (+ fade) | Removes the grain and changes no colour. |
| No Italics | `.stonetop-no-italics` | All italics upright. |
| Reduce Motion | `.stonetop-reduce-motion` | Zeroes durations; hides hover image pop-ups. |

And one that is not a setting: **`.stonetop-past-death`**, the sheet (and chat cards, and dialogs
opened from the sheet) of a character who came back. The paper is inverted to black and that scope
re-declares the ink ramp, the families, the tier inks and the card tokens for itself.

What that means for a new component:

- **Read tokens and it works everywhere.** That is the whole method.
- **A surface that repaints its background for dark** is written as
  `:where(:root.stonetop-dark) <the original selector, verbatim> { … }` inside the dark section.
  Zero added specificity: it wins by coming later, and anything already more specific (a love
  letter, the black paper) keeps its own look.
- **Variants that a palette letters differently** (a band, a tier, a kind) set their colours as
  custom properties on the variant's own element and the part reads them: the expedition load
  row's `.lvl-light { --stonetop-exp-ava-fill: … }`, read by the disc inside it. A palette
  re-points those properties on the same row selector, and an element that must not wear them
  (a portrait in the disc) overrides the reads at the part's own weight. That leaves no
  per-variant, per-palette restating of the part and no `:not()` to keep it off the exception.
- **Fixed near-black art** (a spiral, a checkbox, a diamond) is either a `mask` painted in
  `currentColor`, or a `background-image` read from a `--stonetop-*-icon` token that has a
  `-light.svg` twin for the dark pages. Never a bare `url()` to black art.
- **A token the dark or black-paper scopes don't name inherits its white-paper value.** If you add
  a token that carries ink, add it to `:root.stonetop-dark`, to the dark + high-contrast block, to
  the high-contrast block and to `.stonetop-past-death`.
- **File order matters.** The dark section sits before the accessibility block; the
  high-contrast block is last in the file, and only `:root.stonetop-…` rules may follow it.
- **Anything a setting writes as an inline style on `<html>`** (font, scale, caps nudge, veil
  strength) cannot be re-pointed by a palette class.

---

## 11. Icons and glyphs

- Font Awesome, solid, written **`<i class="fas fa-name" aria-hidden="true"></i>`**. Use the
  current (v6) names: `fa-xmark`, `fa-trash`, `fa-circle-check`, `fa-circle-info`,
  `fa-triangle-exclamation`, `fa-rotate-left`, `fa-floppy-disk`.
- One glyph per meaning: **`fa-pencil`** edit · **`fa-xmark`** remove from a list or close ·
  **`fa-trash`** delete for good · **`fa-plus`** add · **`fa-check`** done ·
  **`fa-dice-d6`** roll (the game rolls d6s) · **`fa-rotate-left`** reset / undo.
- Decorative icons are `aria-hidden="true"`, in templates and in markup built in JS alike, and
  an `<i>` made with `createElement` gets `setAttribute("aria-hidden", "true")` beside its class
  (`tests/templates/icon-conventions.test.js` checks all three).
- A control whose label or state changes says so in its name: the roll card's "?" reads "Hide
  move description" and `aria-expanded="true"` once the description is open (`wireDescToggle`).
- A control that holds only an icon has an **`aria-label`** saying what it does (usually the same
  words as its tooltip). So does an **empty** one, whose look is all CSS (a Loyalty pip, a resource
  circle): there each one's name says which it is ("Loyalty 2 of 3", built with its data), since
  the tooltip is the same on every one. And so does a field whose only explanation is its hover
  help. A tooltip is never a name: a native `title` used to stand in as one, `data-tooltip` does
  not. `tests/templates/icon-conventions.test.js` checks all three. One that is not a control at all, like the fading "done" check, is
  `aria-hidden` itself.
- A button that *is* the icon element (`<button class="fas fa-xmark">`) must not be given our serif;
  the `:not([class*="fa-"])` guard on the base button rule exists for that.
- The book's own marks (spiral, diamond, circle, blood drop, playbook arrow, season glyphs, tab
  icons) are SVGs under `assets/icons/`, reached through `--stonetop-*-icon` tokens.
- **A picture that stands for one of the system's own things where Font Awesome has no glyph for
  it** (the relationship map's, on the Scene controls and the Journal sidebar's button) is an SVG
  under `assets/icons/` painted as a mask in `currentColor` on a `::before` of the icon element
  (`.stonetop-relmap-map-icon`), so it follows hover and pressed ink as a glyph does. Written
  `<i class="stonetop-<area>-…-icon" aria-hidden="true"></i>` where we write the markup; on a
  Scene control, where core writes the `icon` string onto the button as classes, the class alone.
  Keep it `flex: none` with its width set, or core's button padding squeezes it. Its source and
  licence go in `assets/icons/ATTRIBUTION.md`. Not for a meaning that already has a glyph above.

---

## 12. Naming and CSS authoring

### Class names

- **`stonetop-<area>-<part>`**, hyphenated all the way down: `stonetop-follower-section-heading`.
  The steading sheet uses `steading-<part>`.
- **Modifier**: `--variant` (`stonetop-follower-card--beast`, `stonetop-inline-btn--danger`).
- **State**: `is-<state>` (`is-active`, `is-selected`, `is-checked`, `is-collapsed`).
- No new short prefixes (`cm-`, `wd-`, `ct-`, `st-`) and no new `block__element` names. The ones
  that exist came with the threat cards and the monster and wound builders; leave them, don't
  extend the pattern.
- Per-window scope class: `stonetop-<name>-dialog`.

### Writing the rule

- **One stylesheet, unlayered.** Core's rules live in `@layer`, so ours win at any specificity.
  Don't add layers. The printed pages are the one exception, with a stylesheet and rules of their
  own (section 15).
- **Scope to our own roots.** Global selectors (`body`, `.app`, `.dialog`) restyle other modules.
- **A default that should lose** goes in `:where()` (zero specificity). **A rule that must beat a
  shared one** carries the shared rule's scope; moving it later in the file does not help when the
  difference is specificity.
- **`!important` is a last resort with a comment** saying what it has to beat. The sanctioned uses
  are the master checkbox skin, the `.stonetop-field-btns` stretch, the primary fill on
  `.stonetop-cta`, the `hidden` rule below, and the No Italics / Reduce Motion blankets.
- **Where `:has()` may stand.** It is live: the browser goes back over it as the page changes, and the
  shape of the selector decides how much it goes back over, whether or not the rule ever matches. So:
  - **Never on the page, a window or a sheet's `form` for something inside it** (`body:has(…) #tooltip`,
    `.window-app:has(…) > .part`, `form:has(…) .part`): any change anywhere then restyles everything underneath. Put a class
    on the thing where the code knows about it (a tooltip takes `data-tooltip-class`, on the element or
    any parent), or anchor on the smallest box that holds both.
  - **The part after it names a class** (`.x:has(…) > .y`, never `> *`, `> :first-child` or `> :not(…)`),
    or every element inside the anchor is tried against it.
- **No `filter` on something that moves every frame** (a card riding the map, a thing being dragged): its
  blur is drawn again each time. A `box-shadow` on the same corners costs a fraction of it.
  `has-cost.test.js` holds both.
- **`hidden` hides on its own.** One rule near the top,
  `:where([class*="stonetop-"])[hidden] { display: none !important; }`, makes the attribute beat any
  `display` on an element wearing a `stonetop-` class, so don't write a `.x[hidden]` re-hide for one
  (the UA's `[hidden]` loses to any author `display`; that trap used to need a re-hide per class). An
  element with no `stonetop-` class still needs its own. Nothing out-weighs it: `hidden` means gone.
  An element that must keep its space while out of use is **idle**, not hidden: a state class with
  `visibility: hidden`, plus `aria-hidden="true"` and `tabindex="-1"` set with it so it stays out of
  the accessibility tree and the tab order as `hidden` kept it (the timeline colour reset's
  `.is-idle`, set by `setResetIdle` in `timeline-colours-menu.js`). `hidden-hides.test.js` fails on
  a `[hidden]` rule that sets any `display` but `none`.
- **State a fill once.** If two classes wear the same skin, put them in one selector list rather
  than two rules that will drift.
- **Comment the why.** Lead with the reason the rule exists or the trap it avoids, name the test
  that guards it, and date a decision that was the user's call. A rule whose reason is obvious
  needs no comment.
- **Tabs, LF, final newline** (`.editorconfig`). One declaration per line.
- **Inline styles are for data only** — a position, a per-item custom property
  (`style="--threat-accent-raw: {{accent}}"`), a measured width. Never a colour, size or spacing
  decision. An inline colour is handed over as a raw custom property and the stylesheet derives the
  painted one from it, so the dark pages can still adjust it.
- **No colours in JS** except data palettes that a test ties to the stylesheet (timeline kinds,
  relationship-map inks, threat stones).

---

## 13. The tests that hold this

`npm test` (or `npx vitest run tests/styles`). The ones you are most likely to meet:

| Test | Holds |
|---|---|
| `font-floor` | No text under 0.95× body; exemptions by exact selector |
| `token-literals` | Washes on the ink and slate channels; rem sizes scaled; radii, slate edges, pop-over rungs and quick transitions on tokens; one disabled opacity; focus rings the dark pages can see |
| `templates/icon-conventions` | `fas`, current glyph names, the pencil for edit, `aria-hidden` on a bare icon (templates and JS), an `aria-label` on an icon-only control |
| `templates/tooltip-conventions` | No native `title` in a template |
| `templates/js-tooltip-conventions` | No native `title` built in JS (`.title =` on anything but a listed data object, `title=` in a markup string, `setAttribute("title")`), outside four stated exceptions |
| `dark-mode` | Lamplit and Slate contrast; no near-black ink or white well left for the dark page; lifts have fallbacks |
| `high-contrast` | 7:1 inks; block sits last; no bare `slategrey` ink or fill; core names on window roots |
| `past-death-inks` | Black-paper sheets re-declare the inks they need |
| `chip-centring`, `status-pills` | Chips trim to caps; no hand nudges; pills share one height |
| `checkbox-skin-coverage`, `radio-reset` | Every checkbox class is in the skin; radios lose core's 2px drop |
| `field-btns` | Buttons beside a field sit in a `.stonetop-field-btns` row |
| `field-invalid` | One look for a field marked `aria-invalid`, from one rule |
| `cf-field-height` | A wizard's select and one-line fields grow with their text; no rule pins one at a fixed height |
| `dialog-button-specificity`, `dialog-danger-button` | Footer overrides carry the shared scope; the red confirm reads `--st-red-*` |
| `copy/no-extra-close-buttons` | No button labelled just "Close" (the header × closes a window); allowances by exact file |
| `spiral-bullets` | No list draws the browser's disc; bullets seat on the first line |
| `caslon-metrics`, `glyph-baseline` | Font metric overrides; glyph boxes sit on the baseline |
| `has-cost` | No `:has()` on the page, a window or a sheet's `form` for something inside it, and none whose tail names no class; no filter on a threat card riding the map |
| `hidden-hides` | One `[hidden]` rule for our classes; no per-class re-hides creep back; no `[hidden]` rule shows what it hides |
| `reduced-motion-exits` | Motion rules key on `.stonetop-less-motion`, never the media query; `applyReduceMotion` sets it for the OS and the setting |
| `print-stylesheet`, `print/print-templates` | The printed pages (section 15): no mark or frame is a background, no game token or scope, physical sizes, `stonetop-print-` names, nothing pressed or scripted |

When you add a guard, follow their pattern: derive the answer from the values in the file rather
than from a comment, exempt by exact selector, and include a check that the scan found something.

---

## 14. Known gaps

What is left from the audit of 2026-11-19 (system 1.8.5), after two passes of fixes. Each is a
place the system does not yet follow this guide, left because it is a refactor that wants checking
in a live world, or a choice between two looks that is a design call. Counts are approximate;
delete an entry when it is done.

**Colour**

1. **Selected has no single fill.** `.is-selected` is green in one window, a slate rim in another
   and gold in a third. Section 7 describes both green and slate as allowed; choosing one means
   repainting character creation or the foundry-style forms.
2. **Three hand-mixed reds** remain as borders (`rgba(140, 0, 0, 0.35–0.4)`) beside the
   `--st-red-*` family.
3. **`--st-slate-rule` and `--st-slate-rgb` are not re-pointed by any palette.** They render as
   they always did. On Lamplit and Slate the hover wash token goes to bone while these stay slate;
   whether they should follow is a look to judge on screen, not in a diff.
4. **Three washes are literal black on purpose**, on grounds that don't turn with the page. Listed
   in `token-literals.test.js`.
4a. **The relationship map's picture crop draws its box and handles in literal white and black**
   (`.stonetop-relmap-crop-box`, `.stonetop-relmap-crop-handle`), on purpose: they lie over the
   picture, whose ground is the palette it was taken in, not over the page. `dark-mode.test.js`
   keeps the handles out of its white-well scan for that reason.

**Type**

5. **The classic tab strip sizes its labels from core's `--font-size-16`** inside a container-fit
   `clamp()`, so it does not follow the Sheet Text Size. Scaling it risks overflowing the strip.

**Controls**

6. **The primary fill is restated in roughly 45 per-window rules** instead of wearing
   `.stonetop-cta`, with small differences in padding and radius. Folding them in changes each
   button's box and needs every one looked at.
7. **The field "well" is written out three times** (`.stonetop-themed`, `.stonetop-cf-input`, the
   struggle window).
8. **No shared class for a quiet icon-only button**; five windows each draw their own.
8a. **`.stonetop-cf-mini-btn` does not undo core's `line-height: 28px`**, though section 7 says the
   shared classes undo it. Its dashed `--add` form comes out about 36px tall in the wizards. The
   Introduction Questions editor sets `line-height: normal` on its own Add; folding that into the
   shared rule re-heights every wizard's add and mini button, so it wants each looked at.
9. **Focus-ring offsets vary** (2px, 1px, -2px). The colour is one token now; the offsets depend
   on each control's surroundings.
9a. **Most trimmed chips still pad with the plain trim pair**, so their words can read up to about
   1px off when the chip lands between pixels. The snapped pair (section 7) only works in a box that
   is whole pixels to its words, and most chips have an `em` padding or a unitless line height.
   Moving each one over means checking its box first. Neither pair helps at 1.25x or 1.5x, where a
   CSS pixel is not a device pixel. On the snapped pair, Libre Caslon still reads about 0.4px high
   (up to 1px at some UI sizes) where Signika and IM Fell centre.

**Markup**

10. **The draggable improvement and threat cards in journal prose still carry a native
    `title`.** Every other tooltip, in templates and in JS, is Foundry's, and
    `tests/templates/tooltip-conventions.test.js` and `js-tooltip-conventions.test.js` forbid a
    new `title`. These cards are a change of their own: the markup is baked into the lore and
    location packs (7 pages) as well as built in `steading-improvement-cards.js` and
    `threat-seed-cards.js` (both listed as exceptions in the JS test until then), and stored
    journal HTML goes through core's editor, so check there that a `data-tooltip` survives a save.
11. **About 195 `data-tooltip` attributes print a value from data**, which core draws as HTML.
    Most print strings the system builds. Any that can carry text a player typed should be
    `data-tooltip-text`; they have not been sorted one from the other. Sorted so far: the
    Steading sheet's taken-asset line (an expedition's title or a character's name) is
    `data-tooltip-text`, held there by `steading-assets-taken.test.js`. Death's Door's skip-roll
    button is `data-tooltip-text` too, with no test of its own; a wound's hover on the character
    sheet is a titled one built in JS, its words escaped there.
12. **Icon-only controls built in JS** are not checked for an `aria-label`, and `fa-solid` remains
    where a class string is handed to a Foundry API (header controls, context menus), which is
    core's own spelling.
12a. **The tooltips converted from native `title`s have not been hovered in a running world**, only
    linted and tested. Look in a dark palette and at a larger Sheet Text Size, first at Death's
    Door's footer (the clipped "Still to choose" line, the +1 buttons), a fight card's disabled
    Apply and Confirm buttons, and the Which-attack buttons after a refused pick reopens them
    (their tooltip should be gone). With a screen reader, check that the welcome guide's online
    dot and the possession choices' lock, both `role="img"` with an `aria-label`, are named.

**GM Toolkit**

13. **The GM Toolkit's Prep switcher** (`.stonetop-gm-prep-switcher`, Encounters / Expeditions /
    Sites) is its own segmented skin, not `.stonetop-segmented-picker`: it is a core tab group
    with a count pill and a glyph per segment, and its selected segment is a slate hover wash
    with an inset rule rather than the primary fill. Folding it into the shared picker means
    giving that picker an icon and count slot, and a look to judge on screen.
14. **The Prep pane bar's New button** (`.stonetop-gm-pane-add`) restates a slate outline on top
    of `.stonetop-prep-add-btn` rather than wearing the Inline skin, because the dashed base class
    is the hook its handlers match. Its empty-state form (`--primary`) restates the primary fill.

**Naming**

15. **Legacy prefixes** — `cm-`, `wd-`, `ct-`, `asm-`, `st-treasure-`, and BEM
    `threat-card__edge` style names in the threat, site, hazard, monster-builder and wound-builder
    blocks. Renaming them touches templates, JS and tests for no visible change.

**Cascade and motion** (from the 1.8.5 cleanup, 2026-11-23; the first two depend on CSS this
repository cannot see, so they want checking in a running Foundry before they change)

16. **The themed-window body rules weigh (0,4,1)**
    (`:is(.application, .window-app).stonetop-themed .window-content :is(label, p, h1…)` and its
    button rules), and some twenty-five component rules restate that prefix to beat them (the
    segmented picker, the guide rail, the timeline pop-out's toolbar, text, orient group, ages,
    card actions and add slot). A `:where()` prefix would end the restating, but the weight is not
    there for core (core's rules are layered and lose to any of ours): it is there to beat our
    own unlayered rules, and a themed DialogV2 also wears `.stonetop`, so every generic
    `.stonetop …` rule that loses to it today would start winning, as would any other module's
    unlayered CSS inside User Configuration. To check: open User Configuration, the timeline
    pop-out and a `themedDialogClasses` DialogV2 (Import Book Art) on paper and Lamplit, and
    compare the computed colour of every label, heading and button with the `:where()` form.
17. **Every button skin still names its own colour-only transition** (the camp buttons, the
    content picker's secondary, `.stonetop-cta`, the encounter Deploy/Fight pills, the timeline
    toolbar, card actions and add slot) instead of one `:where(.stonetop) button { transition: … }`.
    Like the expedition window's `:where(…) button` rule, that would rely on core's
    `transition: all 0.5s` sitting in a layer, and it would also re-time every button in a
    `.stonetop` root that has no transition of its own and today rides core's 0.5s on all
    properties. To check: core's selector for that rule and its layer in v13 and v14, and which
    of our buttons animate an opacity or a box-shadow through it. Some of the copies are not
    buttons (the encounter drop zone, the timeline's `<summary>` toggles) and stay either way.
18. **Ten transitions still spell 0.12s or 0.15s**: the Prep pane's switcher and New button, the
    dashed `.stonetop-prep-add-btn`, and character creation's card and option rules, left as
    literals while those rules were being reworked in parallel. `token-literals.test.js` lists
    them by exact selector as pending; put each on `--st-duration-sm` / `--st-duration` and drop
    it from the list.

**Printed pages**

19. **An insert's number frames stretch the stat frame's art** to whatever width a follower's frame
    takes, where the book cut each insert's frames to fit. The specks stretch with it; copying the
    inserts' own frames needs the inserts as vector PDFs, which the user's copy is not.
20. **On A4 the steading's placed pages are the letter layout scaled by 0.973** and centred, not
    laid out afresh for the taller, narrower sheet.

---

## 15. Printed pages

A printed sheet (the Print button on the Preferences tab, the Actors and Items sidebars' Print entries) is
**a document of its own**: `templates/print/document.hbs`, written into a frame inside the print
window and printed from there. It loads one stylesheet, **`styles/stonetop-print.css`**, which is
not listed in `system.json` and never reaches the game page. Everything above this section is
about the game page and does **not** apply to it; these rules do instead.

| On the game page | On a printed page |
|---|---|
| Every colour is a palette token | Black on white. Three inks of the print file's own (`--stonetop-print-ink`, `-quiet`, `-line`); no palette reaches paper |
| `var(--font-stonetop)`, never a named face | The faces are named: Libre Caslon Text for words, Avara Bold for headings. A printout follows the book, not the reader's Sheet Font. The one exception is what the character wrote (below) |
| `rem × --stonetop-font-scale` | Type in `pt` (one body size, `--stonetop-print-fs`, and one line height, `--stonetop-print-lh`) and `em` of it; the sheet in `in` / `mm`, and the steading's placed panels in `pt` from the sheet's corner. Never `rem` or `px` |
| Scoped to `.stonetop` | The document wears neither `.stonetop` nor `.vtt`, so nothing of the game's can reach it |
| Marks and bullets are `background-image`s | **Nothing the page needs is a background.** A browser prints backgrounds only when its reader ticks "Background graphics". A mark is an `<img>` or inline `<svg>` (`markHtml` in `module/print/print-text.js`); the book's worn bars, frames, badges and titles are `<img>`s of the book's own ink (`module/print/print-ornaments.js`); any other frame is a border; and the one thing generated content draws is a hairline (below) |
| Font Awesome | Not loaded. No icons |
| Tooltips, links, buttons | None: nothing on paper is pressed. `printHtml()` strips a description down to its words and emphasis |

Rules of its own:

- **The pages follow the paper playbooks**, measured off the playkit's PDFs: US Letter (or A4)
  on its side, a 27pt margin and twice that at the fold (18pt on a page too full for the book's
  sizes, below), a character as one sheet of two
  half-pages outside and one spread inside. A heading is Avara Bold 10pt under a worn 2pt bar,
  standing about 2pt further off a column's bar than the paper's does (the user's call,
  2026-12-08: on the paper the bar reads as sitting on the words; `.stonetop-print-bar--column`;
  the steading's titles keep the book's, their panels being the book's height); a 0.5pt rule runs under a heading only where entries follow (Background, Instinct, Moves,
  Special possessions), and between entries; moves and Introductions steps are parted by 0.25pt.
  The spread's Moves run two columns each side of the fold under one bar across the sheet.
  Compare against the playkit's PDFs, not against the sheet: render both and measure (the PDFs
  carry their text and rules as vectors, so a rule's weight and a baseline's place can be read
  off them exactly).
- **A rule finer than a pixel is a hairline, never a border.** Blink draws no border under one
  CSS pixel (0.75pt), so a 0.25pt border printed at 0.75pt. Every thin rule is an empty `::after`
  with a 1px border, at the length it rules, squeezed in depth by `scaleY()` to
  `--stonetop-print-rule` (0.5pt) or `--stonetop-print-rule-fine` (0.25pt), which are scales, not
  lengths. Never drawn longer and scaled both ways: the unscaled length counts as overflow and
  every flow reads as too full. Only the debility bracket, outside any flow, scales both ways.
  Add a ruled part to the "Hairlines" selector lists, not a `border`. A move, entry or step that
  starts a column has no rule over it, as on paper; only the layout knows which do, so the fit
  pass marks them `is-column-top` (`markColumnTops` in `print-fit-dom.js`).
- **The book's tick rows are not the steading's.** A box among words on a line is the book's
  small one (the capitals' height) everywhere. On the playbook's own pages and its inserts
  (`stonetop-print-book-rows`: the cover, the back page, the spread, each insert, and whatever a
  continuation carries from them, `carryOver` in `print-fit-dom.js`) a box beside a name or heading
  a list row is the book's 6.1pt box, on the column's edge, with its words 13.2pt from its left
  (`--stonetop-print-box-row`, `-row-indent`; the Inventory's 9pt, which a carried row keeps). The
  steading sets a row's box a word-space from its words. A row that is only a
  line to write on is built with `BLANK_ROW` (`print-blocks.js`) and runs to the column's edge.
- **The back page's questions are lines of the body.** The sheet heads a playbook's lists in title
  case ("What Keeps You Up at Night?"); the paper sets its headings in sentence case and each
  question as body text with its "(pick 1 or 2)" beside it, upright. A title ending in "…" or "?"
  is a question (`loreBlocks`); the paper's casing of the book playbooks' titles is a table
  there (`BOOK_CASE`), since no rule can tell "Helior's" from the words around it.
- **An answered question has no line to write on.** Each Introductions question leaves the
  paper's blank line under it; a row that prints the character's answer (`is-answered`, set by
  `partials/tick.hbs`) drops it, since the answer fills that room. Room kept under answers sent
  steps 6-8 to a continuation page.
- **Libre Caslon at 6.75pt is the book's 8pt.** The book sets Adobe Caslon Pro at 8pt on a 9.6pt
  line; Libre Caslon is wider and taller for its size, and matches it in both line width and cap
  height at 6.75pt, on a 1.42 line. So the first step is 6.75pt / 1.42, not "8pt".
- **A page's type is set by the fit pass** (`module/print/print-fit-dom.js`): the roomiest of
  `FIT_STEPS` (`module/print/print-fit.js`) that holds the page, by writing `--stonetop-print-fs`
  and `--stonetop-print-lh` on it. It gives up leading first, then size to 6.5pt, then the page's
  margin (`--stonetop-print-margin`, 27pt to 18pt, a quarter inch, which a home printer still
  reaches), then size again to a 6.25pt floor (the user's order; the margin and the 6.25pt were the
  user's call over a move or two alone on a continuation page); past the last step the words run on
  to a continuation page. The margin is the page's, so a page fitted as two halves takes the
  narrowest either asks for. A card's face is fitted at `CARD_STEPS`, the book's sizes only: a card
  that needs less room is dealt a bigger card (`tests/fixtures/print/card-sizes.json`). So size everything
  in `em`, and nothing under 0.9 of the body. The two halves of a sheet are fitted apart (a
  cover is not squeezed for its back page's answers). A step also sets `--stonetop-print-air`,
  the share it keeps of the paper's extra space under a bar and round the Stats frames: all of
  it at the book's size, none once the leading is tight, so a long list of moves is not sent to
  another page for a few points of air. And `--stonetop-print-gap`, the share it keeps of the
  space between moves, entries and Introductions steps: all of it but at the last step, which
  halves it before a page runs on, so a spread a move too long keeps the move. A column the book
  starts afresh (Small items, Introductions) gives up its fresh start before anything goes to a
  continuation page, but only if the half then holds everything. Prose that runs off its flow (a
  steading's Notes) is parted at its paragraphs first (`splitOverflowingProse`), so what fits
  stays and only the rest is carried.
- **The book's ornaments are the book's.** The bars, the stat and vital frames, the Introductions
  blot, the "I am called..." frame, the playbook titles and the steading's page frames are copied
  from the user's PDFs into `assets/print/` by `scripts/extract-print-ornaments.py` (the user's
  call, 2026-12-07; `assets/print/ATTRIBUTION.md`), black on transparent, and drawn as `<img>`s
  named in `print-ornaments.js`. A frame's label sits ON its stroke and knocks its own gap out of
  it with a ring of the paper's white (`text-shadow`, which prints). Illustrations (maps,
  petroglyphs) are not copied. The one the steading's front prints, Book I's drawing of the
  village, is rendered at print time from the world's own Book I PDF (`module/print/village-map.js`),
  greyed and faded in its own pixels, with the sheet's lettered discs set over it as placed marks
  (`.stonetop-print-placed-mark--village-*`). No Book I set, no drawing.
- **A sheet fills what a character chose, never what they spend.** Stats, Damage, Level, max HP,
  debilities, taken moves and the options marked at a level are filled; current HP, Armor, XP,
  holds, uses and Stock, every Inventory mark, a follower's HP and Loyalty, and an NPC's HP are
  printed blank for a pencil (the user's call; `markRow` in `print-text.js`). The steading sheet
  is not a character's and keeps every number it has, Surplus and the purses included (the
  user's call, 2026-12-07).
- **A chain of flows is one list.** Flows sharing a `data-print-chain` (the spread's two halves of
  Moves, the steading's two pages of improvements) are poured in order before every measurement
  (`pourChains` in `print-fit-dom.js`); only what the last cannot hold goes to a continuation page.
- **An insert is framed as Book I frames it** (pp.142-147, measured off the single-page PDF, whose
  half-page is ours): a head across the half (bar, the name in Avara 9pt with its note on the
  same baseline 18pt under the bar's top, the lead-in, the playbook's emblem at the bar's end,
  each insert's where its book page has it: `emblem: "<place>"` in `insert()`, a
  `.stonetop-print-insert-emblem--<place>` in the stylesheet), a 1pt rule, then two column
  flows that are one chain (`data-print-chain="insert-N"`), the
  second ending on a 0.5pt box (`foot`: the follower moves, the Prosperity key). The Inventory's
  columns are 213.8pt and 110pt with a 1pt rule between; the Followers sheet's head covers its
  first column and its second is all box. Built by `insert()` in `insert-pages.js`, drawn by
  `templates/print/insert.hbs`. Insert headings wear no bar (`section`, `small`, `caps` in
  `print-blocks.js`); their frames are the clean kind (`octs(…, { clean: true })`, an inline SVG
  path), each label in a white band (`.stonetop-print-oct-gap`, a border) since a text ring
  knocks out round letters but not across a space. The portrait and paw marks are copied from
  Book I by `scripts/extract-print-ornaments.py`'s third argument. Words the book sets in 6pt
  (a frame's foot) are 0.9em here: nothing on paper is under 0.9 of the body.
- **The steading is placed, not flowed.** Its pages are `placed` pages
  (`templates/print/partials/placed.hbs`): the book's frame art at the book's place, and named
  panels at the book's coordinates in the stylesheet's "The steading" section, each panel a flow
  of blocks the fit pass measures.
- **An actor's pages are a run, kept together** (`data-print-run`, numbered by `printModel`).
  What a run's pages cannot hold goes first into the empty half of a page of the run that holds
  one insert (a character's Followers), else on a page at the END of the run, never straight
  after the page it continues: a cover and its spread read one after the other.
- **Pages print on one side only.** Nothing is laid out for double-sided printing: no run is
  padded with a blank page to start a sheet of its own, and no window or wiki text suggests
  printing on both sides. Guarded by tests/print/print-runs.test.js "one side only", which reads
  the fit pass for blank-page padding and the print window and wiki page for double-sided wording.
- **A flow is flat.** `.stonetop-print-flow` is a set of columns that fill one after another at a
  fixed height; the fit pass moves whole *children* of it to the next page. Put headings and
  entries directly in it, not inside a wrapping section.
- **Centring is against the baseline, by construction.** The print file registers the faces with
  the main stylesheet's metric overrides (and balances Avara, which the main one does not). A
  mark's size and `vertical-align` are worked out from the art's own padding so the drawn shape
  sits on the capitals' middle; `--low` drops it to the x-height's middle beside all-lowercase
  words, and `--mid` sits between the two inside running prose (`seatClass` in
  `module/print/print-text.js` decides). A row of a mark and words aligns the two on their first
  **baseline** (`align-items: baseline`), never by centring in `1lh` or in a tight line box:
  Blink rounds a face's ascent to whole pixels and floors negative leading, which moves a line
  box's middle up to a pixel off its letters'. A number in a frame sits on `line-height: normal`
  in the frame's middle; a frame's label is centred on the stroke (2.55% in from the frame's
  edge). The white numeral on an Introductions blot and the letter on a steading disc are
  trimmed to their capitals (`text-box`, on an inline-block). No pixel nudges.
- **How the character's words are set is the reader's choice.** Every rule that sets those words
  (`.stonetop-print-written`, `.stonetop-print-fill`, a table's `td`) is in the book's Caslon
  (`--stonetop-print-face`) and reads `--stonetop-print-written-style`, which the body's
  `stonetop-print-doc--written-<value>` classes set from the print window's setting
  (`PRINT_WRITTEN_STYLES` in `module/print/print-options.js`). Never write `font-style: italic`
  on one of them. Numbers in a frame are not written words and keep the book's style.
- **No bold-italic Caslon face is declared**, as in the main stylesheet (section 4, "Weight, case,
  style"): Libre Caslon ships none, and a move's trigger is bold italic.
- **An insert is a list of blocks.** `templates/print/partials/blocks.hbs` draws one small
  vocabulary (heading, prose, note, ticks, frames, lines, table, box, entry, move), built with
  the helpers in `module/print/print-blocks.js`. A new insert or page is a builder that returns
  blocks (`module/print/insert-pages.js`, `steading-pages.js`, `monster-pages.js`), not a new template; a playbook's
  lore is blocks on the back page too (`loreBlocks`). Every tick row is
  `templates/print/partials/tick.hbs`, its marks under `marks`.
- **A new printable kind is one entry** in `PRINT_KINDS` (`module/print/print-document.js`):
  its chooser list, how it is gathered, and its pages. An item kind says `item: true` and which
  items it is (`matches`); `printKindOf` tells a document's kind. Who may print it is `canPrint`
  (`print-access.js`), which asks a kind's own `may` where it has one.
- **Arcana and treasures are cards** (`module/print/card-pages.js`, `partials/cards.hbs`): one run
  shared by every card, on a grid of 2.5 by 3.5in slots, four across and two down. A card is
  `small` (one slot), `wide` (two across) or `large` (two by two), its back beside its front with a
  dashed fold between them, and its cut line a border round the pair. Each face is fitted on its own
  (`fitUnits`); a card has no page to run on to, so a face too full at the floor is marked
  `is-overfull` and the window's status says so. A card's size is chosen without a browser
  (`FACE_ROOM`, lines at a width), calibrated against the real fit pass; the measured size every
  shipped card needs is `tests/fixtures/print/card-sizes.json`, which the tests hold the choice
  to. Measure again after changing how a card is set. A card prints as dealt: every mark empty.
- **No box mixes border styles.** Where a solid side meets a dashed or dotted one, Blink fills
  the solid side through a thin mitred clip, and a printer driver that re-renders the page
  (PostScript through Ghostscript) can drop it: every card front once printed with no top edge.
  A front and its back put the solid cut line on the piece (`.stonetop-print-cut--pair`) and only
  the dashed fold on the front. To check, print to PDF and read its clips: an edge should be a
  plain rectangle, not a fill under a polygon clip.
- **Nothing is hidden on paper.** Every sheet is gathered whole on every client (`gatherSheet`): a
  hidden artifact's tags and lore, every arcanum's back, a character's unidentified arcana, an
  NPC's moves and the GM's notes on them. What a player may print at all is `canPrint`'s to say;
  for arcana that is the cards their characters hold and the ones they wrote.
- **Class names**: `stonetop-print-<part>` (plus `--modifier`, `is-state`) in the print file and
  its templates only. The print *window's* chrome is `stonetop-print-dialog-<part>`, lives in the
  main stylesheet and follows every rule above this section.
- **The preview** is the same document under `@media screen`: a grey desk, a shadow and a scale
  the window sets. That block is the only place a background may appear. The scale is a
  `transform` from a registered, non-inherited property set on the body, never a `zoom`: a zoom
  re-lays out every page on each step of a window resize (~100ms a step on a steading).
  The scale is the pane's width (Fit width) or the reader's zoom from the bar over the frame
  (`ZOOM_STEPS`, Ctrl and the wheel too). The body is a page wide, scaled from its top left
  corner and centred by its left margin, so pages zoomed wider than the frame scroll sideways from
  their left edge; a scale about the middle would leave their left half out of reach.
- **Every pixel of an ornament goes to the printer.** Chrome decodes each `<img>` and compresses
  it again into the print job, and the game is held until that is done. A whole-page frame is
  kept at 300 ppi (`PAGE_FRAME_SCALE`): at 600 ppi the steading's four frames held the game ~2.7s
  after the print dialog.
- **Check a change in a browser**, not by reading: print the frame's document to PDF headless,
  count the pages, and look at them beside the paper original.

