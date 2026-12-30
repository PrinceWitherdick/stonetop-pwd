# Expeditions and Sites

Leaving town is where Stonetop's adventures happen. The **Run an Expedition** walkthrough takes the GM through an expedition from planning to homecoming, with the route on the map, the party's load, requisitions, the road itself and the return. Sites (the places the party explores) have their own write-up wizard. This page is for GMs; players see the results on their sheets and the map.

## Run an Expedition

Open it from the **Run an Expedition** macro (hotbar slot 2), or with **Run the expedition** on an expedition prepared in the GM Toolkit (**Prep** tab, **Expeditions**). It's a stepped window with the steps listed on the left and the **Exploration moves** (the GM's moves for the road) always on the right:

| Step | What it does |
|---|---|
| **An expedition begins** | Name the expedition (or pick a logged one) and read what to prep. **Plan this expedition** opens the planning wizard on the same trip. |
| **Chart a Course** | Record the destination and route, the requirements (days, supplies, guides) and the challenges you plan to bring in. Book II charts five places itself (Ferrier's Fen, the Frozen Wastes, the Labyrinth, the Ruined Tower, Tor's Fist): **Add a place's own lines** puts that place's whole list on the trip, and the step names the place when the trip looks bound for one. |
| **The route** | The map, with the way there drawn on it and the travel times from the book's table. |
| **Outfit** | The whole party's load at a glance: who's carrying what, light, normal or heavy, and who's coming. |
| **Requisition & other preparations** | Roll +Fortunes for the steading's communal assets, and tick which assets they take. |
| **Running the journey** | The core loop for each leg, the Die of Fate, Struggle as One and the days on the road. |
| **Player moves on the road** | What the players might do: Have What You Need, Recover, Struggle as One, Keep Company, Make Camp, Forage. |
| **Going home** | Questions for the homecoming, Return Triumphant, what is still out with the trip, **Reset Inventory** for the party, and **Save to the Chronicle**. |

![The Run an Expedition window on The route step, its banner marked Planning: the Vicinity map with a red dotted route from Stonetop to The Tower on the Heath and the travel time on each leg, and the Put a site on the map, Draw it on the scene and Show players buttons](images/expeditions-and-sites-route.webp)

> **Did you know?**
> - The walkthrough reopens where you left it after a reload.
> - Requisitioned assets are struck through on the steading sheet and tagged with the expedition until it comes home. Deleting an expedition from the log returns them.
> - While an expedition is out, the Level Up window reminds players that the book levels up only at home.

## The route

The **Chart a Course** and **The route** steps work out the way from the book's travel table. On the map:

- Click to say where the party sets out from, if it isn't Stonetop.
- **Shift-click the map to lay a route by hand**, one leg at a time. Click to move the end of the way; right-click to take a leg back. **Start over** throws the hand-drawn marks away. Hand-drawn times are measured off the map at the pace of the book's own journeys: a good guess, not a printed time.
- **Draw it on the scene** puts the route on the poster-map scene your players are viewing, as a ribbon everybody sees. **Take it off the scene** removes it.
- **Show players** lets the players see the route on their own screens, whichever scene they're on. It posts a chat card with every leg and the total time written out, and puts a **See the route** button on the steading sheet. Both open the map with the route drawn on it, which players can zoom and drag but not change. A screen reader reads the legs as text. **Show players** works on its own: it doesn't draw on any scene, and **Draw it on the scene** doesn't share anything. If the players' button still opens another route when you draw one or set out, a notice tells you.
- Once the trip goes somewhere else, the button reads **Show players the new way**. If only the words changed (a stop you put down by hand, where they set out from, or the Chart a Course lines), **Change what they're told** posts the way again with the new words. **Hide from players** (or **Stop showing players** in the players' window, which only the GM sees) takes the **See the route** button away, and so does marking the trip home. Cards already in chat keep the route they posted, marked as an older route.
- A larger copy of the map opens in its own window, and there's a link to read the gazetteer entry for where they're bound.

The poster-map scenes come from [Import Book Art](Import-Book-Art). If you made your own scene of the map, mark it as one: right-click it in the Scenes sidebar and choose **Stonetop map...**, or press **Draw it on the scene** while you're on it and say which map it is. Routes and pins only land in the right places when the scene's picture is the poster map or the map page from the book, not trimmed.

## On the road

The **Running the journey** step has the tools for each leg:

- **The road** panel, under the set-out line at the top, lists the stops, with a marker for the party. **Travel on to (the next stop)** moves the party one leg on, and the marker walks to it; **Back a leg** undoes a click too many. After a leg it offers **Spend (days) of supplies...**, which opens **Days pass on the road** with that leg's days filled in. The panel never stops you: with no route plotted it says so and offers **Plot the route**, and with the trip not marked as set out it says that too.
- The window's banner shows where the trip stands: **Planning**, **On the road, leg 2 of 3**, **Arrived** or **Home**.
- **Start a fight...** opens Start a fight with every character on the map already ticked. It is only there while the **Fight** tab is on.
- **The plan**, under the road panel, when the trip was planned (see [Preparing expeditions ahead of time](#preparing-expeditions-ahead-of-time)): why they're going, each point of interest and leg in order, the encounters you prepared, your own Die of Fate tables and the documents and notes on the expedition's card. Click a stop to open or close its notes; the next stretch opens by itself when you press **Travel on**, and nothing you opened closes. Tick a stop or an encounter once it's done. **Draw one** lights up a random encounter you haven't used. Each of your tables has its own **Roll** button. The pencil goes back to the plan.
- **Roll the Die of Fate**, with advantage or disadvantage, and its table for perilous legs. If the plan has its own table for a perilous leg, that one is printed and rolled instead of the book's; if it doesn't but your world has one (see [Your own Die of Fate tables](#your-own-die-of-fate-tables)), the world's is. The same goes for **Making camp** on Player moves on the road. A line above the table says when it isn't the book's.
- **Call for Struggle as One** when the whole party faces the same danger. The window says it's **Part of a journey**. See [Camp, Journeys and Group Moves](Camp-Journeys-and-Group-Moves).
- **Days pass on the road...** for days you gloss over: it spends the supplies each traveller eats (1 use a head a day; a mess kit feeds four). You can adjust each person before it's spent. Followers eat the food they brought before anyone's pack pays for them, and the chat card says whose went (see [Followers' supplies](Followers#followers-supplies)). A Ghost or Revenant needs no food, so their **Eats** box starts unticked with a line saying why; their followers still eat. So does someone holding a length of prayer beads whose back is realised, while they hold at least 1 Preparation. Tick the box to count them anyway.

Players run Make Camp themselves in its shared window.

### What the players see

Each **Travel on** moves the party on every map that shows the route:

- On the GM's map windows, and in the players' route window once you've used **Show players**, the part of the way already travelled is drawn solid and a walking figure marks the party. The players' window also says where they are in words ("Leg 2 of 3: next stop..."), so a screen reader hears it.
- On a scene where you used **Draw it on the scene**, a round marker walks the ribbon.
- A route shared in the middle of a trip shows the party where it already is.

### Table moments

A short banner crosses every screen at the big beats of a trip: **The expedition sets out** and **Home again** when you mark either end, and **The party arrives** with **Reached (stop)** at each stop of a route the players can see. A trip you haven't shown the players moves only in your own window, and its stop names stay yours. **A fight breaks out** plays for everyone who can see a fighter when a fight starts, with **On the road to (stop)** under it during a shared journey.

The banner stays up for about four seconds and is read out by screen readers. Click it to dismiss it sooner; during **A fight breaks out**, which darkens the screen behind it, a click anywhere does. Around the smaller **The party arrives** card, clicks still reach whatever is under it. Players with **Reduce Motion** on (or their computer set to reduce motion) see it without movement. The world setting **Table moments** (Configure Settings, GM only) turns all of these banners off for everyone; there is no per-player switch.

## Setting out and coming home

The walkthrough asks before it records either end of the trip:

- The first **Next** into **Running the journey** asks **Setting out now?** **They set out now** notes the season they leave and who goes, and Level Up reminds anyone still on the road; **Not yet** leaves it for later. The step itself says whether it's marked, with **They set out now**, or **Redo: they set out now** and **Clear: they haven't left** once it is.
- The first **Next** into **Going home** asks **Are they home now?** **They're home: put it on the timeline** writes the trip onto the timeline of everyone who went, and Stonetop's, dated this season. The step has the same **Redo** and **Clear** buttons.

Back, the list of steps and a reload never ask.

## Going home

The last step asks the questions for the homecoming, runs Return Triumphant inline (it asks before running it a second time), and **Save to the Chronicle** writes the expedition into The Chronicle's Expeditions journal (GM only). It also has:

- **Still out with this trip**: every steading asset they took. **Brought it home**, or **Lost it (Meet with Disaster)**, which asks whether it's **Lost it: Meet with Disaster**, **Lost it, but no disaster**, or **Keep it out for now**. Horses from the herd have **Count them home**.
- **Reset Inventory**: back home, everyone clears the marks from their Inventory (Book I p.89). Each PC on the trip is listed with their followers and crew under them, ticked when they have something marked. **Reset Inventory** asks once (**Clear the marks** or **Keep them**) and clears them all. Anything they found stays on their lists.
- **Then open each PC's Convalesce**: tick it, and each PC's own Convalesce window opens after the reset, so their own rules (a Ghost, the dying) still apply. When everyone has already unpacked, the card has an **Open each PC's Convalesce** button instead.

![The Going home step: Still out with this trip lists a pair of draft horses and a wagon with Brought it home and Lost it (Meet with Disaster), and the Reset Inventory card ticks Maelis, Pim, Coria and Brakkos, with Then open each PC's Convalesce and the Reset Inventory button](images/expeditions-and-sites-going-home.webp)

**Deleting an expedition** from the log asks **Delete this expedition?** and offers to remove its Chronicle page and its timeline rows, put the horses it took back in the herd, and stop showing its route to the players. Anything it requisitioned goes back to the steading.

## Sites

Sites are the places the party explores: a barrow, a ruined tower, a cave. They live in the GM Toolkit: open the **Prep** tab and choose **Sites** at the top.

- **New site** walks through Book I's process for creating sites in nine steps, with a list on the left to jump between them.
- You don't have to finish it in one go. **Save for now**, beside **Next** on every step, saves the site as it stands; its card's pencil reopens the walkthrough with your answers in place. Closing the window with unsaved answers asks first: **Save my changes** or **Discard what I wrote**; close the question to keep writing.
- Each site card has its tables (click a d20 table to roll it), a **Running it** reference (light sources, tags and marching order), and edit and delete buttons.
- **Mark visited** asks **Who went to (site)?** and writes the visit onto their timelines and Stonetop's, where the players can read it.

### Sites on the map

- In the route step, **Put a site on the map** places one of your sites (or a new one) on the poster map: click where it stands. Its pin on the scene looks like the pins for the book's own places, with its point on the spot.
- Drag a site card from the toolkit onto a scene to pin it.
- Click a site pin to run the way through it; `Shift`-click to add it as another stop; right-click to take the pin off the map (the write-up stays). Dragging a pin on the scene moves the site on the map too.

![The GM Toolkit's Prep tab with Sites chosen in the switcher: the New site button and two site cards, one marked visited](images/expeditions-and-sites-sites.webp)

## Preparing expeditions ahead of time

The GM Toolkit's **Prep** tab holds prepared expeditions under **Expeditions**: bundles of the actors, journals, scenes and notes you'll want on the road, like its encounters. **New expedition** opens **Plan an Expedition**, which walks the book's "What to prep" list (Book I p.340) in eight steps:

| Step | What it does |
|---|---|
| **The expedition** | Name the trip, say why they're going, and see the notes on its card. |
| **Chart a Course** | Your Chart a Course choices, made ahead of time. |
| **The route** | The map and the route you expect them to take. |
| **Points of interest & legs** | **Fill in from the route** adds each stop and leg; for each, a description, impressions, questions to ask, the charted challenges you'll bring in there, and other dangers and discoveries. |
| **Encounters** | Up to 7 prepared encounters. You can write more; it just says so. |
| **Die of Fate tables** | Your own tables for this trip, for the weather, making camp, a perilous stretch or anything else, on any die or read from a Roll Table. **Add a table** can start from one of the book's or one of your world's. |
| **Who & what they'll meet** | Drag monsters, sites, maps and journals here; they land on the expedition's card. |
| **Review** | The plan on one card, and **Run this expedition**. |

Every step is optional, and everything saves as you type: close the window whenever you like, and **Plan** on the card brings you back. **Chart a Course** and **The route** are the same steps Run an Expedition shows, so what you chart and plot is already there when you run it. The rest of the plan waits on **Running the journey** (see [On the road](#on-the-road)). **Run the expedition** at the foot of a card opens the walkthrough on the same trip, and the card says **On the road** until the trip is over. See [The GM Toolkit](The-GM-Toolkit#expeditions).

## Your own Die of Fate tables

The book rolls a d6 for how hard to come down on a perilous leg (Book I p.323) and for whether the night stays quiet when they **Make Camp** (Book I p.334). Several supplements widen those tables, often onto a bigger die. You can roll your own instead, in two places:

- **For every expedition**: **Die of Fate tables** on the GM Toolkit's Expeditions view (or **Configure Settings**, **Die of Fate Tables**). A table set here for a perilous leg or for making camp is rolled on every trip in place of the book's.
- **For one trip**: the **Die of Fate tables** step of Plan an Expedition. A trip's own table beats the world's, which beats the book's.

Each table has:

- **A die**, from a d4 to a d20. Each result covers as many faces as you give it, counted from 1. The table says when its results cover fewer or more faces than the die; the last result takes any faces left over, and faces past the die are never rolled.
- **Results from**: its own results, typed in, or a **Roll Table**. Pick one of your world's Roll Tables there, or drag one onto the table from the sidebar or a compendium, such as one a supplement module provides. The Roll Table's own formula is rolled (a 2d6 table stays a 2d6), its results are shown read-only, and it is read fresh each roll, so edits to the Roll Table show up straight away. Switching back to **Its own results** brings back whatever you had typed. If the Roll Table is deleted, the typed results are rolled instead.

Only the first table for a use is rolled; any later one says so. Results are coloured bad, mixed or good by where they fall on the die, in thirds, as the book's oracle reads a d6.

## See also
- [Camp, Journeys and Group Moves](Camp-Journeys-and-Group-Moves)
- [The GM Toolkit](The-GM-Toolkit)
- [Threats and Hazards](Threats-and-Hazards)
- [Chronicle, Journals and Love Letters](Chronicle-Journals-and-Love-Letters)
