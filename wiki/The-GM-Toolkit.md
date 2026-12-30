# The GM Toolkit

The GM Toolkit is the GM's own sheet: the GM playbook on screen, with your moves, the homefront reference, your threats, the encounters and trips you have prepared, and your "I wonder..." list.

## Opening the toolkit

Every world has exactly one **GM Toolkit** actor. It is created for you on the first load, assigned as the GM's character, and owned by GMs only, so players never see it. A second one cannot be created and the last one cannot be deleted. Open it from the Actors sidebar like any other actor.

The tabs are an icon strip hanging off the right edge of the window (it moves to the left edge if the window is too close to the right side of your screen). Hover a tab icon to see its name.

| Tab | What it is for |
| --- | --- |
| **Homefront** | The GM playbook's Homefront page, for when the party gets home. |
| **GM Moves** | Your move lists, to read, post or draw at random. The sheet opens here. |
| **Threats & Dangers** | Your threats, hazards and the book's guidance on writing them. |
| **Prep** | Your encounters, expeditions, sites, love letters and custom moves, each one click apart. |
| **I Wonder...** | Your list of open questions, and the players' wishes. |
| **Core Loop** | The GM playbook's two flowcharts, plus agenda and principles. |
| **Preferences** | Your own text size and other personal settings, at the foot of the rail. See [Preferences and Accessibility](Preferences-and-Accessibility). |

The window header also has a button with the steading's name (normally **Stonetop**) that opens the steading sheet.

### Your rulebooks

The banner at the top carries two book icons, **Book I** and **Book II**. Click one to open your own PDF of that book in the reader. A book this world has not been pointed at yet is drawn dimmed, and clicking it opens **Your rulebooks** so you can point at your copy instead. The tooltip says which it will do ("Open ..." or "Point at your copy of ...").

Page citations all over the toolkit work the same way: click a "Book I, page N" line to open your book at that page. See [The Rulebook Reader](The-Rulebook-Reader).

## Homefront

The GM playbook's Homefront page, whole, in folding sections:

- **Life in Stonetop**: the village's own facts, for when someone asks.
- **Questions to ask**: their answers are true from then on.
- **The year's work**: what folk are doing in each season. The season the steading's clock is in is marked **now**, and the mark follows the clock when the season changes.
- **Aftermath**: after every expedition, and after every crisis.
- **Downtime**: between adventures, until the next one starts.
- **Make a Plan**: the player move you answer with requirements.
- **Relative Value**: what an item of each Value is generally worth.

Nothing on this tab rolls or is stored. It is reference.

## GM Moves

![The GM Toolkit on the GM Moves tab: the GM moves in two columns with a line under each, and a die beside each section heading](images/the-gm-toolkit-moves.webp)

Three lists, each in its own box:

- **GM Moves**: any time you owe the table a move.
- **Exploration**: on an expedition, or inside a site.
- **Homefront**: at home in Stonetop, or in another steading.

Each entry shows the move's name and the first line of what the book says about it.

- **Click the line under the name** to open the entry in place. The rest of the paragraph carries on where you are reading, followed by any further paragraphs, the book's quoted examples of play, and the page it came from.
- **Click the move's name** to post it to chat. It is whispered to the GMs only.
- **Click the die beside a section's heading** to draw one move from that list at random. A highlight walks down the list, lands on the move, and then the move is whispered to the GMs. The die avoids drawing the same move twice in a row.

A posted move card carries one of the book's examples and a **Share with Players** button. Press it to reveal the card to the whole table.

> **Did you know?**
> - Clicking a second die while the first highlight is still travelling cancels the first draw and starts the new one.
> - Each draw picks a different example from the book when the move has several, so the same move drawn next session reads differently.
> - The **Share with Players** button disappears once the card has been shared, and players never see it.

## Threats & Dangers

This tab holds your threats on proximity trackers, each with a button to write one up, your hazards with **Make a hazard**, a **Crossed off** fold for threats that are no longer threats, and folding guidance from the book, including the eight threat types and what each does next. Drag any threat or hazard card onto a scene to pin it to the map.

Everything about this tab, from writing a threat to rolling a hazard's damage, is on [Threats and Hazards](Threats-and-Hazards).

## Prep

Everything you prepare ahead of the night lives on one tab, **Prep**. A switcher across its top picks what you are looking at: **Encounters**, **Expeditions**, **Sites**, **Love letters** or **Moves**, each with a count of what is waiting in it (encounters and expeditions still to run, sites written up, letters still to send or waiting on a player, custom moves kept to send). Use the arrow keys to move along the switcher. The toolkit remembers which one you were on for as long as the window is open, and opens on **Encounters**.

Each view starts with a one-line description and its button: **New encounter**, **New expedition**, **New site** or **New letter**. The **?** beside the description opens the longer explanation of what the view is for. A view with nothing in it yet shows what it takes and a larger button to start the first one.

### Encounters

An encounter is a named bundle of pointers to things you mean to use in one session or one scene: the monsters, the battle map, the page you will read aloud, the table you will roll on.

![The GM Toolkit's Prep tab on Encounters, with one encounter card open: its notes, what was gathered listed by kind with a note on each, the Deploy and Deploy & fight buttons, and Mark complete](images/the-gm-toolkit-encounters.webp)

Each encounter is a card. Shut, it is one line: the name, the start of its notes, and a small count of what is in it by kind (monsters, arcana, journals, maps, tables, macros). Click anywhere on that line, or the arrow at its end, to open it.

- **Start one.** Click **New encounter**, or simply drop something onto the tab outside any card and an encounter is started for you.
- **Gather things.** Drag anything in from the sidebar or a compendium: actors, items, arcana, journals, journal pages, scenes, roll tables and macros. Drop it on a card to add it to that card; the card lights up to show where it will land. What is stored is a pointer, never a copy, so the original stays where it is.
- **Name it** by clicking its name and typing.
- **Write notes** for the whole encounter: click **Add notes...** on an empty card, or the pencil at the corner of its notes. The notes open in a pop-up rich-text editor; press **Done** to keep them. Links in the notes always show the target's current name, so renaming a linked monster renames the link too.
- **What you gathered** is listed under its kind (**Monsters and NPCs**, **Maps**, and so on), one line each, with the thing's own picture where it has one. Hover a line and click beside the name to **add a note** on what it is for.
- **Open an entry** by clicking its name. Drag the name onto the map to drop it there.
- **Deploy**, at the end of the **Monsters and NPCs** line, puts every monster and NPC in the encounter on the scene you are viewing as tokens, in a column to the right of the middle of your view. The player characters' tokens on that scene, and their followers, line up in a column on the left, facing them; anyone already in a fight there stays where they are, and the new arrivals are lined up around that fight rather than on top of it. A monster that only exists in a compendium is imported into the world first, so the token has an actor to point at.
- **Deploy & fight**, beside it, places them and then opens the start-a-fight window with those tokens ticked as foes and the party on the map ticked beside them. If a fight is already going on in that scene, it asks first: end that fight and start a new one, add the encounter to it, or deploy nothing. Ending it lines the whole party up again facing the encounter; if the encounter turns out to have nothing that can be placed, the fight is left running. It appears only while **Fight tab (replaces the Combat tracker)** is on (it is on by default). See [Running Fights](Running-Fights).
- **Mark complete**, at the foot of an open card, files a run encounter into the **Completed** fold at the foot of the view, with everything still gathered. **Put back on the list** lifts it back up.

An entry whose document has since been deleted stays on the card under the name it had, struck through, so you can see what went and put it back.

> **Did you know?**
> - Drag a card by the grip at its left to reorder the list, or click its name and press `Alt` with the `Up` or `Down` arrow.
> - You can drag an entry from one encounter onto another to move it.
> - The two delete buttons (deleting a whole encounter, and taking an entry out) only appear once you unlock the view with the pencil beside its **New encounter** button. Everything else works while it is locked.
> - Deleting an encounter never touches the monsters, pages or maps it points at. To clear one off the list but keep it, mark it complete instead.
> - The list lives on the toolkit, so every GM in the world sees the same encounters.

### Expeditions

**Expeditions** uses the same cards as Encounters, for trips you prepare before the night you run them: the map of the route, the sites on the way, whatever waits at the end, the page to read when they arrive. Everything above about gathering, notes, deploying, reordering and **Completed** applies here too.

**New expedition** adds a card and opens **Plan an Expedition** on it, a wizard that walks the book's prep list (see [Preparing expeditions ahead of time](Expeditions-and-Sites#preparing-expeditions-ahead-of-time)). A card made by dropping something on the tab doesn't open it. Each open card ends with two more buttons, beside **Mark complete**:

- **Plan**: opens Plan an Expedition on this card's trip.
- **Run the expedition**: opens the **Run an Expedition** walkthrough on the same trip, with whatever you planned for it.
- **Open the walkthrough**: once the trip has set out, travelled a leg or come home, the run button reads this instead. The card's line says **On the road** while the trip is under way.

The card's name and the trip's name are one name: rename either and the other follows.

A bar at the top offers **Call for Struggle as One**. While one is under way the button reads **Open the Struggle as One** and shows how many have rolled.

Under it, **Die of Fate tables** opens your world's own tables for a perilous leg and for making camp: rolled on every expedition in place of the book's, on any die from a d4 to a d20, or read from a Roll Table. See [Your own Die of Fate tables](Expeditions-and-Sites#your-own-die-of-fate-tables).

### Sites

**Sites** holds your site write-ups: where a trip is going, and what is on the way. **New site** starts the write-up wizard.

For the walkthrough, journey tools and sites, see [Expeditions and Sites](Expeditions-and-Sites).

### Love letters

**Love letters** lists every love letter in the world: your drafts first, then the letters you've sent, in **Waiting for an answer** and, below it, **Answered** (each with a green check and its result), grouped by character. Click a draft to carry on writing it. Click a sent letter to open it in place and read it, with its sign-off and what came of it; the button inside it opens that character's sheet at the letter. Letters you open stay open while the toolkit is. **New letter** opens the **Write a Love Letter** window. The list updates as letters are sent and answered. See [Chronicle, Journals and Love Letters](Chronicle-Journals-and-Love-Letters#love-letters).

### Moves

**Moves** lists the custom moves you have kept, each with what it rolls. Open one to read it, then **Send to chat** to put it in front of the players, **Edit** it, or **Delete** it. **New move** opens **Send a Move to Chat** on a blank move. Players never see this list. See [Sending a move to chat](Homebrew-Content#sending-a-move-to-chat).

## Followers

The toolkit has no Followers tab. Your levers on a follower sit on the follower's own card, on the character sheet: **They balk** and **Use up their resources**, beside **Order**, plus the debility chips under the card's pencil. See [Followers](Followers#when-they-balk). The book's between-session review of followers (Book I, p.480) is folded into the **End of Session** window.

## I Wonder...

![The GM Toolkit's I Wonder tab: a box to add a question and a list of open questions, some with answers typed in](images/the-gm-toolkit-i-wonder.webp)

Your running list of open questions (Book I, p.33).

- Type a question in the box at the top and press **Add**.
- Each question has an answer box ("The answer, or a hunch"), saved as you type and as you leave it.
- **Answered: file it below** moves a question into the **Answered** fold. **Put this back on the open list** reopens it.
- **Delete this question** removes it and any answer, after asking.
- A folded **Keeping the list** panel holds the book's advice.

**Players' wishes** lists the wishes each player offered at End of Session, newest first. It is read-only: what a player said is theirs. See [Chronicle, Journals and Love Letters](Chronicle-Journals-and-Love-Letters).

> **Did you know?**
> - The file, reopen and delete buttons only appear once you unlock that list with its pencil, so a stray click mid-session can't file or delete a question. Adding and answering always work.

## Core Loop

![The GM Toolkit's Core Loop tab showing the GM playbook's two flowcharts, The core loop and The flow of play](images/the-gm-toolkit-core-loop.webp)

Two figures from the GM playbook: **The core loop** (one exchange at the table, start to finish) and **The flow of play** (how a campaign moves between adventure and home). Each is also written out as steps with page citations, so the tab is useful even without the pictures.

The pictures are the publisher's artwork, so they don't ship with the system. Until you import them, each figure shows a placeholder with an **Import Book Art** button; add your copy of the free GM playbook PDF on that window's GM playbook page. Once imported, click a figure to **Open in a window you can zoom and pan**.

Below the figures, folded sections hold **Your agenda**, **Your principles**, **The Line**, **What not to do** and **First adventure prep**.

## See also
- [Your First Session](Your-First-Session)
- [Threats and Hazards](Threats-and-Hazards)
- [Expeditions and Sites](Expeditions-and-Sites)
- [Followers](Followers)
- [Running Fights](Running-Fights)
- [The Rulebook Reader](The-Rulebook-Reader)
- [Import Book Art](Import-Book-Art)
