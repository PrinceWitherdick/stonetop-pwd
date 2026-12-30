<!--
Held back while the Tutorial is switched off (module/settings.js, "tutorialEnabled"). Everything in wiki/ is
published by `npm run wiki:publish`, so this page waits here. When the Tutorial ships, move it to wiki/, delete
this comment, and put these back:

- _Sidebar.md, under Import Book Art: - [The Tutorial](The-Tutorial)
- Fights-for-Players.md, end of "Lines on the map": New to all this? **A Fight**, in [The Tutorial](The-Tutorial), walks you through it on a practice field.
- Your-First-Session.md, "Hotbar macros": **Tutorial** (7) for the GM, and **Tutorial** in slot 3 for each player (see [The Tutorial](The-Tutorial)).
- Your-First-Session.md, the Welcome card's button: and **Open the Tutorial** (everyone)
- Your-First-Session.md, "Getting started": **Open the Tutorial** (see [The Tutorial](The-Tutorial))
-->

# The Tutorial

Seven short lessons, played with the real sheet, the real map and the real GM Toolkit. A step says what to press; when you have pressed it, the step ticks itself and the next one opens. Nothing is watched or read: you learn the sheet by rolling on it, and a fight by having one.

The **Tutorial** macro is on everybody's hotbar (slot 7 for a GM and slot 3 for a player, or the first free slot if that one is taken). A GM also finds **Open the Tutorial** on the first panel of the [Welcome to Stonetop](Your-First-Session) guide, and a new world's welcome card in chat carries the button for everyone. The Tutorial never opens by itself.

## The window

Lessons are listed down the left: **For Players**, and for a GM **For the GM** too. A GM can play the players' lessons, which is the quickest way to see what the table will see. A finished lesson wears a tick.

The lesson you pick is on the right, as numbered steps. The step you are on shows its words and these buttons:

| Button | What it does |
| --- | --- |
| **Show me** | Opens whatever holds the control the step asks for (your practice character's sheet at the right page, the GM Toolkit, the Practice Field) and draws a ring round it. The ring takes no click: press the control itself. |
| **Carry on** | On a step that is only to be read. |
| **Skip this step** | Ticks the step without doing it. |
| **Start this lesson again** | At the foot, once a lesson is begun. It also puts your practice character and your Sparring Partner back to full HP and back in the fight, even after Death's Door. With no GM connected, only your practice character is mended. |

Steps tick only while the window is open, and only for the lesson it is showing. Do a later step early and it is ticked when you get there. How far you are in each lesson is kept with your user, and so is the lesson you last had open: the Tutorial opens there again after a reload or on another day. Click any lesson on the left to turn to it; none waits on another.

The window opens at the left of the screen. Whatever **Show me** opens is moved beside it where there is room, so the steps and the control they name are both in sight. Like any window, `Escape` closes it; the macro opens it again where you left off.

## The practice ground

The players' lessons, and the GM's **Running a Fight**, are played on a **practice ground**, so that nothing in your game is rolled on, hit or changed. A GM sets it out with **Set Out the Practice Ground**; a player who opens a lesson before then gets **Ask the GM to set it out**, which whispers the GM a card with that button on it.

Setting it out makes:

| Thing | What it is for |
| --- | --- |
| **The Practice Field** | A plain map to fight on, with a lane for each of you. It is in the bar of maps and open to every player. |
| **A practice character each** | A ready-made Heavy, yours alone, carrying a sword and a crossbow. |
| **A Sparring Partner each** | A villager with a padded stave, to fight. It is the GM's, as every foe is; you can look at its sheet. |

A player who joins later is given theirs when they sign in. If a Sparring Partner or a token goes missing, it is put back when that player next signs in, or with **Put back what's missing** in either fight lesson.

A practice character is nobody's PC. It is on no list of the party, is offered no love letter, trade or camp of the party's, has no thread on the [Timeline](The-Timeline), and adds nobody to the steading. Its moves reach only the other practice characters, and it can't Requisition, since the assets are your real steading's, or Struggle as One, which is the whole real party's move. A follower you give it is a practice one too. The chat cards its moves and fights post are marked, and go when it does; anything your own characters roll, or that you type, stays.

**Put Away the Practice Ground**, at the foot of a GM's window, deletes the Practice Field, every practice character with their followers, every Sparring Partner, any fight left standing there, and those chat cards. Anyone looking at the field is sent back to the active map. Everybody's progress through the lessons is kept.

### The practice fight

**A Fight** needs you and your Sparring Partner in a fight on the Practice Field, and only a GM can start one. A GM gets **Start the Practice Fight**; a player gets **Ask the GM to start it**. The GM's own lesson, **Running a Fight**, starts and ends one by hand.

With the Fight tab switched off in the system's settings, neither fight lesson is listed: both are played on it.

Damage to a foe is the GM's to apply, in play. On the Practice Field a practice character's blow on a Sparring Partner is applied as it is rolled, so a player can play the lesson with nobody pressing for them. A GM does have to be connected.

## The lessons

**For Players**

| Lesson | What you do |
| --- | --- |
| **Your Character Sheet** | Open the sheet, roll a stat and a basic move, read the card, mark a debility, and turn to Details, Notes and Preferences. |
| **A Fight** | Go to the Practice Field, step up to your Sparring Partner, click your token for its buttons, Clash, roll your damage, then step back, target with `T`, Let Fly and Defend. |
| **Gear, Camp and Recovery** | Tick something to carry it, read your load, add an item, and open Make Camp. A practice camp's card goes to you alone. |

**For the GM**

| Lesson | What you do |
| --- | --- |
| **Running a Fight** | Start a fight, line everyone up, send a foe at a hero, deal its damage, apply it, and end the fight. |
| **The GM Toolkit** | Turn through its pages. |
| **The Steading and the Seasons** | Turn through the steading's pages, and find the time bar. |
| **Expeditions** | Open **Plan an Expedition** and walk its steps. |

The last two open your own steading and the real planner: there is no practice copy of either. They only open windows and turn pages. No step asks for a roll, and opening the planner writes nothing until you name a plan or fill something in.

## If something isn't on screen

**Show me** says so when the control a step asks for isn't there yet, which usually means the step before it hasn't been done: a card's **Roll your damage** isn't there until a Clash has hit. If a lesson can't go on, **Skip this step** moves past it.

A GM has no Preferences page on a practice character (a GM's own are on the GM Toolkit), so a GM skips that step of **Your Character Sheet**.

> **Did you know?**
> - On a Clash that misses there is no damage to roll: your Sparring Partner strikes back instead, and that card's **Apply damage** is yours to press.
> - A GM's own targets aim the GM's rolls but draw no arrow on the map. A player's draw a dashed one.

## See also
- [Your First Session](Your-First-Session)
- [The Character Sheet](The-Character-Sheet)
- [Fights (for Players)](Fights-for-Players)
- [Running Fights](Running-Fights)
- [The GM Toolkit](The-GM-Toolkit)
