# The Relationship Map

The relationship map is a shared board of who knows whom: portraits of the party and the village, joined by labelled lines and gathered into named groups. Everyone can work on a map the GM has shown them, at the same time, and each person can undo their own changes.

![The steading's Relationship Map tab on The Party board: portraits joined by labelled lines, named groups drawn as a box and ovals, labels such as Iron Knight under some names with Noble and Oathsworn chips, and the Names, Words, Lines and Arrowheads dials in the bottom bar](images/the-relationship-map-board.webp)

## Opening it

- The **Relationship Map** tab on the Stonetop steading sheet.
- The **Relationship Map** button at the top of the Journal sidebar.
- The **Relationship Map** macro on the hotbar (the GM's slot 5, the players' slot 2).

Each named board is a page in a collection; tabs along the top switch between them. The journals that hold the maps are hidden from the Journal sidebar so they don't clutter it.

Your GM can turn the whole feature off with the world setting **Relationship Map**. Nothing is deleted; it's just hidden.

## Boards

- New boards start as the GM's own. The GM shows a board to the players with the eye on its tab, and can hide it again.
- The GM can seed a collection in one go: a board for the party, built from the answers to the Introductions questions, and a board for the village, built from the steading's residents.
- Rename, delete and reorder boards from their tabs. Drag a tab to move it, or use `Ctrl` + `Left`/`Right`.

> **Did you know?**
> - When the Introductions answers name someone ambiguously, a **Who did they mean?** window lets you match each answer to the right person before the party board is built.

## Putting people on a board

- **Drag a character or NPC in from the Actors sidebar.**
- **Add someone** ticks several people at once.
- **New person**, at the left of the **Add someone** window's footer, makes a new person with the Person worksheet and puts them straight on the map. If everyone is already on the map, **Add someone** goes straight to making a new person.

**Double-click** a portrait to open their sheet. **Right-click** a portrait to show its delete button; taking someone off a map never touches their sheet.

### Labels under a name

A person can carry a short label under their name, such as *Iron Knight*, *Acolyte of the Celebrated Seer* or *Deceased*. Rest the pointer on someone and click **Add a label** under their name (or click their name, or a label that is already there) to open their label bar, and type. `Enter` starts a new line, up to three. A label belongs to that person on that board only, so the same character can be *Squire* on one board and *Deceased* on another. The full text shows when you rest the pointer on their portrait.

In the same bar you can:

- choose where the name, label and chips stand: **Above**, **Below**, **Left** or **Right** of the portrait;
- turn **Italicize** off to set the label upright (a new label starts the way the last one saved on that board was);
- put **tag chips** on them, such as *Noble* or *Outcast* (see below).

![The label bar open for Brakkos: Iron Knight typed in, Italicize ticked, Noble and Oathsworn chips with Add chip, the Above, Below, Left and Right placement strip and Save](images/the-relationship-map-label-bar.webp)

Every change shows on the board as you make it, for you alone. **Save** (or `Ctrl`+`Enter`) keeps them all as one undo step. `Esc`, the **×**, or clicking away puts everything back as it was. An empty label removes it.

Thanks to Dom Bosco ([@domfortunato](https://github.com/domfortunato)), whose pull request to the [relationship-map module](https://github.com/PrinceWitherdick/relationship-map-pwd/pull/2) brought the lines, the choice of side and the Save button.

### Tag chips

**Add chip** in a person's label bar puts a small coloured tag under their name. Pick one already made on any board, or choose **New chip…** to name one and give it one of the eight colours (or your own) and an icon. The icon can be an image of your own, such as a clan's sigil: type or paste its path in the box under the icons, or press the image button beside it to choose one in Foundry's file browser. It is drawn as a silhouette in the chip's colour, so a PNG, WebP or SVG with a transparent background works best, and the form says what is wrong with a path that won't do (a file on your own computer, backslashes, not an image). Click a chip in the bar to change it, or its **×** to take it off. Changing or deleting a chip changes it on every board you can change that has it; deleting asks first. A built-in **Dead** chip follows the character or NPC: someone put on a board while dead arrives wearing it, and it goes on and off by itself as they die and come back.

## Drawing lines

- **`Alt`-drag** from one person to another to draw a line between them.
- Or click **Draw lines**, then drag from one person to another (or click one, then the other). `Esc` stops.

Click a line to change it in its bar: **What it says**, **Colour**, **Which way it is read** (an arrow toward one end, or none), **The stroke** (solid, dashed or dotted) and **How big the writing is**. Drag the words along the line to move them out of the way. A colour too pale to read on the map is drawn a shade deeper (or, on the dark palettes, one too dark is drawn a shade lighter), and you're told which colour was used.

**Hide labels** hides the words on every line, so a crowded map is easier to read; clicking a line still shows its words.

## Groups

Click **Group** and drag a box round some people (the hunters, the elders) to make a named group. With people already selected, **Group** groups them. Click a group to name it, recolour it, choose a **Box** or **Oval** outline, add or remove the selected people, or drag its corners to resize it (hold `Shift` while resizing for a square or a circle).

## Moving people

- `Shift`-click to select several people, then drag any of them to move them together.
- With people selected, the **arrow keys** nudge them. `Esc` lets go.

## Arrange

Press **Arrange** in the map's bottom bar and the lines pull the people they join together, while everyone pushes everyone else away, until the map settles into a layout of its own. Members of a group are drawn towards each other, and faces never end up on top of one another. It moves people **on your screen only**: drag anyone while it runs and the rest follow.

A small bar over the map holds a **Pull** dial (how hard each line pulls), **Put back** (everyone back where they were; nothing is saved) and **Keep** (the new layout saved for everyone, as one step you can undo). While Arrange is on, Undo, Redo, resizing a group and sliding a line's words wait until you press Put back or Keep. With reduced motion turned on, the map jumps straight to where it settles.

## Undo

**`Ctrl`+`Z`** takes back your last change to the map, and **`Ctrl`+`Shift`+`Z`** (or `Ctrl`+`Y`) does it again. It's yours alone: it never takes back what someone else did. The map's window and its Scene share one history.

## Line and word weights

The **-** and **+** buttons in the map's bottom bar set how heavily the map is drawn **for you**: **Names** (each person's name and label), **Words**, **Lines** and **Arrowheads**, as percentages. Chips and group outlines keep their size whatever **Names** says. Click a percentage to put it back to 100%. Raise them on a big screen or for easier reading; nobody else's map changes.

## Save a picture

**Save picture** on the map window's title bar saves the board you're on as a PNG, to post in a chat or a campaign wiki. It's drawn as you see it (your palette, your dials, words on or off) but always whole and sharp, whatever you're zoomed into. Before it's saved, a **Crop the picture** window lets you drag a box round the part you want (or use the arrow keys); **Whole picture** puts the box back round everything. Anyone who can see a map can save a picture of it.

## Pop out

On Foundry v14, **Pop out** on the map window's title bar moves the map into a browser window of its own, to keep on a second screen. Everything on the board works there, and the questions it asks (Add someone, renaming a board, confirmations) open there too. **Pop back in** puts it back where it was.

## Maps on Scenes

**Show on a Scene** on the map window's title bar puts the board you're on onto a Scene of its own (or goes to the one already showing it), drawn on the canvas under the tokens, the ruler and the pings. It's the same board, not a copy: a change in the window shows on the Scene at once, for everyone, and the other way round. The GM can activate the Scene to bring the whole table to the map; a GM who keeps the Scene private keeps it private.

The Scene opens with **Relationship map** picked in the Scene controls, so you can straight away:

- move people, rest on a portrait to light up their web, and double-click for their sheet;
- draw lines from a portrait's link handle (or `Alt`-drag), and click a line, a group or a name to change it, as in the window;
- drop actors from the Actors sidebar onto the board to put them on the map;
- go to the map's other boards from the strip across the top.

Pick **Tokens** in the Scene controls to move tokens instead. **Map tools** (the toolbox in the map's controls) opens a small window with the rest of the bottom bar: the Names, Words, Lines and Arrowheads dials, Hide labels, Draw lines, Group, Arrange, Undo and Redo, Add someone, and **Open map** on its title bar. If more people have joined and the board is drawn smaller than full size, **Grow Scene to fit** makes the Scene bigger, moving tokens, walls, drawings and notes with the map.

Portraits are cropped on the Scene just as they are on the sheet. If your GM turns the relationship map off, its Scenes draw nothing until it's turned back on.

## See also
- [Relationships, Notes and Reminders](Relationships-Notes-and-Reminders)
- [The Steading and Settlements](The-Steading-and-Settlements)
- [Your First Session](Your-First-Session)
- [Hidden Tricks](Hidden-Tricks)
