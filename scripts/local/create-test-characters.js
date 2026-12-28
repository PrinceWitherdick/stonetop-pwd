// Test fixture generator for Stonetop (system id "stonetop-pwd").
// Paste this into any Foundry Script macro and run it — assign it to a hotbar slot
// yourself; the script does not claim a slot of its own.
//
// PURPOSE: produce a reproducible set of test characters for exercising the sheet and
// onboarding layout. The characters are DETERMINISTIC (no random rolls — every choice is
// the first option / first N options) so re-running the macro always yields the same
// roster. PRESET (below) sets each playbook's name / instinct / stats.
//
// First run:  prompts (Max Level / Level 1 / cancel), then creates one [TEST] character
//             per playbook (9 total) — preset name/stats/instinct, first background +
//             origin, and a deterministic fill of the rest. "Max Level" additionally
//             climbs each character through the real level-up engine until no move remains
//             (level 20+), taking every reachable move / stat / invocation / mark.
//             THE CAMPAIGN IS PLAYED FORWARD, not built in one moment: the characters are made
//             in Spring of Year One, and the steading's clock is then walked through every
//             season of the three-year history to the third spring. Each season, every character
//             earns that season's XP and takes the levels it pays for (quickly at first, slowly
//             later, as the XP curve has it, ending at the top in the last season), finds, works
//             out and masters the arcana dealt to them in seasons of their own, and takes on a
//             follower in theirs, so the system's own recorders date every row on their timeline
//             where it happened. The clock is put back as the GM had it once the walk is done.
//             Every character (either path) is also seeded with one custom follower, so the
//             Followers tab's custom card is exercised on every sheet, and the FIRST character
//             alone gets the filled-out player custom "Other" move ("This is a test") that
//             exercises the Moves tab's custom-move card. Just the one, because that move
//             carries a loadBonus: on every sheet it made the whole party read as load-boosted
//             wherever a load is shown (the expedition Outfit page most visibly), which is not
//             what a normal party looks like. The four Book I p.569 love letters (Rhianna, Caradoc, Vahid,
//             Blodwen — both structures + the no-XP-on-miss case) are spread across the
//             roster rather than given to everyone: by position a character gets two (the most
//             any of them carries), exactly one, or none at all, so the Moves tab's Love Letters
//             section is seen holding a pair, holding a single card, and absent entirely. All
//             four are still seen, because the pair windows along the list with the slot.
//             Also creates a "Graveyard" Actor folder holding four more filled-out characters,
//             one per fate past the Last Door — a Revenant, a Ghost, a Thrall (each with the
//             insert's own questions answered: Terrible Purpose and who it is about, a first
//             Consequence, the insert's Instinct, a Ghost's tether, a Thrall's master, Impulse
//             and first Mark) and one who simply died, at 0 HP. They are ALWAYS 1st level, even
//             on the Max Level path — a maxed sheet and a dead one are different things to look
//             at — and they are kept out of the party roster, so nothing sweeps them into the
//             introductions, the steading's players or the example NPC's relationships. The
//             living roster can't cover any of this: SKIP_PLAYBOOKS keeps the three inserts out
//             of it, so without the Graveyard the Death's Door black has no fixture.
//             A "Gone from Play" folder beside it holds three who left play ALIVE (Book I p.584):
//             one retired after a lasting injury (her permanent wound on the ledger), one who
//             left Stonetop, and one who turned villain, with the threat page he became among
//             the steading's threats and each pointing at the other. Same rules as the Graveyard.
//             The Heavy carries two wounds on the wound ledger: one untreated, one permanent
//             with a Make-a-Plan list half ticked. The Blessed's Notes tab holds a plan of
//             the Blessed's own: cleansing a corrupted oak, one requirement of five met.
//             The steading's Notes tab gets three Plans (one finished, one under way built from
//             the book's prompts, one just named) and its four content-guideline boxes; its
//             Improvements tab gets a custom, uncategorised "Cleanse the Old Oak" (the Blessed's
//             plan as an improvement, one of four requirements ticked, no grants); the
//             Hillfolk Raiders threat is crossed off; and an "Other Settlements" folder gets
//             settlement sheets for Marshedge and Gordin's Delve (from their stat blocks, wearing
//             the standings seeded on Stonetop) and a Hillfolk band made from Book II's typical
//             block, with a standing of its own. Each sheet's Notes tab gets Plans of its own
//             (finished, under way and just named between them).
//             The Seeker additionally gets the two arcana Book I works through as examples —
//             the old scroll case that teaches Laoj Daveth's Galvanic Infusion (p.58) and
//             Noruba's Ice Sphere (p.61) — authored as HOMEBREW world Items with their own
//             `arc-` slugs rather than drawn from the compendium, since nothing else here
//             exercises that path. She holds the shipped copies of neither, so her tab reads
//             as a shipped major beside a homebrew one, and the book is the reference you
//             hold beside both. The minor is mastered (unlocked back), the major left locked.
//             The first character of each roster also carries three treasures, one per rung of
//             the Book I p.430 identify ladder (unknown / partial / known), so one Inventory tab
//             shows an artifact concealed, half worked out and read whole; the same three sit in
//             the world Items folder, where a treasure's write-up now reads on its own sheet.
//             Also records Introductions answers + THREE example Expeditions and compiles the
//             shared "Chronicle" journal. Two are the two the route step has: one
//             plotted off the book's travel table (multi-leg, so Chart a Course gets both of the
//             rows the map fills in for itself) and home again, and one still out on a way the
//             GM drew by hand, holding two of the village's communal assets — which are struck
//             through on the steading sheet and tagged with the trip that took them. The third,
//             "Up to the Foothills", is the one to TEST RUNNING A JOURNEY WITH, and the trip the
//             walkthrough opens on: a hand-drawn way of three legs (Crossroads, Ruined Tower,
//             Foothills, the last priced in days), stamped as set out this season with four of the
//             party (the rest ticked out), one leg travelled, and shown to the players with the
//             party mark on it (no chat card; the steading's "See the route" chip opens it). Its
//             party stands on the scene being viewed, with three Hillfolk Raiders hidden a few
//             squares east, and the GM Toolkit has a "Road, leg N" encounter for each leg (the
//             first used, the next two ready for Deploy and fight) and a prepped Expedition card
//             bound to the trip.
//             Lays a THREE-YEAR history on the Timeline (Spring, Year One to Spring, Year
//             Three): a Seasons Change for every season (how its +Fortunes roll went, gains,
//             Surplus and notes, printed in the season's heading, with a failed harvest and a
//             winter's shortfall each on a second line of their own; a character's thread prints
//             them too, over its own seasons) and typed rows on Stonetop's own thread, with
//             three improvements built and one lost, a Disaster's cost and a threat's portent
//             come to pass; and on the characters' threads their deeds (Pim crossing off
//             "Would-be" and fulfilling the destiny Pim is now Destined for, on the Max Level
//             path; the Judge's brands and two witnessed oaths, one broken), an arcanum's
//             Consequence marked, the Graveyard's post-death picks and the Thrall's task done;
//             and level-ups,
//             kills, the trip home, a site visit, a follower and the Graveyard's deaths on each
//             character's, and moves the steading's clock on to Year Three to match (its season
//             kept, and a clock already past Year Three left alone). Under it, HISTORY FROM
//             BEFORE PLAY: an undated row, a season sixty years back, years whose season nobody
//             remembers (the Forest Folk vanishing ten years ago), and the year just before play,
//             on Stonetop's thread, plus a row or two on four characters' and on Hafgan's. Names
//             play's first year 1247 (the `campaignStartYear` world setting) on a world that
//             never named it, so the years read "Year 1247" onwards and history "Year 1239 · 10
//             years ago"; a world with its own start year keeps it.
//             Names SEVEN AGES over it (the `timelineAges` world setting), drawn as bands along
//             the timeline's foot: two ancient Ages with nothing written in any of their years
//             (the timeline opens their first and last years bare, so the bands still show),
//             Ages that start on a written year and end on a bare one, one nested inside another
//             and one running across the start of play (so the strip stacks), one coloured by
//             hand, and the current Age still going. Each takes the next colour of the world's
//             own colour walk, so a re-run never repeats one. The GM's own Ages are kept.
//             Seeds the steading "Stonetop" (the world's required
//             singleton) with a thematic set of test Residents, Neighbors, and Players (the
//             created PCs) so the steading sheet's member tables aren't empty — each resident
//             and neighbor is a real `npc` Actor in the system's own people folders, which is
//             the shape the sheet expects and what lets a PC rate them. Also seeds a block of
//             formatted rich-text in its Notes tab (only when that tab is empty), and three
//             demonstration Threats (each its own hidden/revealed JournalEntry) so the GM
//             Threats tab shows the full range of card layouts, and two demonstration Sites —
//             one written up through all four phases of the book's procedure (picks, timeline,
//             denizens, areas, plans, rollable tables) and one stopping after the foundation,
//             which is the pair of card states worth looking at. Both sites are also PINNED on
//             the books' regional maps — one on each tier — and the steading is left with one
//             debility marked, so Return Triumphant at the end of the walkthrough has something
//             to clear rather than only ever raising Fortunes. Both tabs live on the GM
//             Toolkit and both store on the steading. Seeds the GM Toolkit's
//             "I wonder..." tab (Book I p.33) with a dozen open questions, six of them carrying
//             a written answer or a hunch and six still blank, plus three more already ticked
//             into the Answered fold, so the tab is seen holding a long list and both of its
//             two sections rather than the empty-state line. Seeds its Encounters tab with three
//             prepared bundles (and the road trip's three) pointing at documents rather than copying them: one reaching every
//             kind of row the tab collects (world and compendium Actors and Items, a journal
//             entry and one of its pages, a macro, the world's first scene and roll table), one
//             built out of the prep this macro just seeded, and one marked used that carries a
//             deliberately dangling pointer, so the unresolved row has a fixture too. Fills in the relationship
//             hearts everywhere they render: each PC rates the rest of the party and a couple
//             of villagers, each resident/neighbor rates the PCs back, and the steading rates
//             the eight Other Settlements — every rating carrying a written "How they feel,
//             why…" note, and the spread deliberately covering all five hearts plus the
//             unrated, note-only, blank-note and hidden-row cases the table and the standings
//             board each render differently. Also creates four reusable
//             world folders — "Moves" and "Items" (Item folders of draggable custom moves and
//             inventory gear), "Monster" (an Actor folder of three stat blocks), and "NPCs" (an
//             Actor folder holding one fully-filled example NPC) — so the sidebar Create-Item,
//             Make-a-Monster, and Create-NPC outputs are exercised without hand authoring, each
//             document filled to show the full range of fields its flow offers. A fifth, "Moves
//             to Send", holds three moves kept for Send a Move to Chat (GM Toolkit > Prep >
//             Moves), hidden from the players: a stat roll, a roll that asks for the stat and
//             has a list to tick, and a list with no roll ("Make this move"). The example NPC
//             (Gethin Iron-Hand) populates every field of the interaction-first `npc` sheet:
//             identity + up to three impressions + instinct, the drives (connections /
//             motivations / GM embodiment note), per-PC relationship hearts + notes, the optional
//             combat stat block, embedded npcMove GM moves, a lifecycle status, and @UUID
//             cross-links to a seeded monster stat block and threat. The roster's Judge (Old
//             Bartholomew) ends the run holding four standing Condemn brands, one per way the
//             feature renders: on an NPC (Gethin), on a fellow PC (Quill), on a monster stat block
//             (the Hillfolk Raiders, a Proclamation widened to the whole war-band), and on a
//             faction nobody has made an Actor for (the Cult of the Black Water) — so the header
//             scales, the roster window and the condemned tag on all three sheet types each have a
//             fixture. Also fills in the relationship map the world ALREADY HAS: the "Stonetop"
//             map every world is given at setup, in the system's own "Relationship Maps" folder.
//             It writes that entry's boards rather than making a map of its own, so the sidebar
//             never ends up holding two entries of the same name and the steading sheet's own
//             Relationship Map tab opens on the fixture. (A map is created here only when the
//             world has none at all, which happens when the GM has deleted theirs.) Three boards:
//             the map's own home board (which the system adopts as the VILLAGE board, so it holds
//             all eight residents plus three neighbours, the example NPC, four of the party and
//             two circles with no actor behind them at all) and "The Party", holding the whole
//             roster plus the Marshal's named crew as People (seedCrewPeople). Both of those are left
//             MARKED as the boards they are, so the window's own
//             seeding passes have nothing to add and cannot seat anybody twice.
//             The lines between them are the point: they cover all eight inks, all four
//             directions, both dashes, every family-tie state (including the unanswered ones "Find
//             family ties" is meant to offer a guess at, and one it is meant to get wrong), fans
//             of two and three lines between one pair, a caption longer than a caption may be
//             drawn at, a line with no caption at all, and three lines stamped as the removed
//             "Pull in ratings" button's own, which is the only fixture the two controls that read
//             those will ever get. The third board, "Test", seats the WHOLE PARTY again and is a
//             legend rather than a scene: its captions name what each line IS, and between them
//             the lines reach every one of the four groups the tie bar offers — all eight inks
//             plus three colours of the reader's own and the two that are no longer offered
//             (which read as green wherever they are read), all four directions, all three
//             strokes, and the caption size at every rung of its ladder plus one off it, one past
//             the ceiling, one under the floor and one stored as the base, which reads back as no
//             size at all. All three boards also carry NAMED GROUPS, an outline round some
//             people and what they are ("The shield wall", "From beyond the valley"): both
//             shapes, an overlap, groups nested inside groups (one of them a single person), a
//             group of actorless circles, and on the Test board a shape nobody offers, an
//             over-long name, a retired ink, two groups of the same people, a membership key for
//             somebody taken off the map and a group with nobody left in it. All three boards
//             also put LABELS under some names ("The Judge", "Iron Knight", "A faction, not a
//             face"), stored per board, and the Test board's labels are the edge cases: exactly
//             80 characters, over 80, padded with spaces, and spaces alone. And TAG CHIPS on some
//             people ("Noble", "Healer", "Dead"), defined once per board and SHARED by id between the
//             three, so the Add chip menu offers every board's chips: the village board seats the
//             Graveyard's Hafgan the Elder, who is dead and so wears Dead by the system's own rule
//             (relmap/relmap-dead.js), and the Test board's chips are the edge cases: seven on one
//             person (two rows and a "+N"), a name at the 24-character cap and one past it, a colour
//             of the reader's own with no icon, chips on a person with no label, an icon nobody
//             offers, a chip defined and worn by nobody, and a chip worn that no board defines. The party (on the
//             party and Test boards) is seated in a fixed order so each group is round people
//             who sit side by side. The Test board arrives HIDDEN from the players, which is how every board made with
//             "+" arrives and the only fixture the eye in the strip has. What is NOT seeded here is
//             the party board's introductions lines: the window draws those itself the first time
//             the map is opened, which is the pass worth watching happen. The singleton actor itself is
//             never created or deleted — only its test members (each tagged isTest) are added and
//             later removed.
// Re-run:     deletes everything this macro created (characters — the roster, the Graveyard and
//             Gone from Play alike, all carry the test flag — the settlement sheets (and the
//             band's standing on Stonetop), the resident/neighbor NPCs (and their rows on any
//             settlement sheet of the GM's own, which would otherwise keep them as ghost rows),
//             and the test Introductions/Expedition data), strips the steading's test members
//             (including any villager an older run left behind, whose isTest tag the people
//             migration dropped when it rewrote the row),
//             clears the seeded Notes, the seeded Plans (by id) and content guidelines, the seeded Other Settlements ratings, the seeded
//             "I wonder..." questions (each only while
//             it still holds exactly what the macro wrote) and the three seeded Encounters, deletes the seeded Threats and Sites
//             (and their scene pins,
//             pruning an emptied Threats folder), takes the fixture back off the relationship map
//             WITHOUT deleting the map itself (the "Test" board is deleted, since the fixture made
//             it; the village and party boards are emptied and left in place, marks and all, since
//             the system made those and only what was written on them was ever ours) — a map this
//             macro created because the world had none is the one case deleted whole, and the maps
//             folder goes with it once it is empty,
//             removes the world Moves/Items/Monsters and the
//             example NPC (and their now-empty folders), sends home every steading asset a test
//             trip was holding (matched by trip id, so the GM's own requisitions are untouched),
//             stops showing the players a test trip's route (a share of the GM's own stays), takes
//             every test token off every scene (the road party, its ambush, and anything else made
//             from a test actor, such as a test monster Deploy put down),
//             unmarks the seeded debility while it is still the only one marked, takes the
//             seeded rows off Stonetop's Timeline thread (the table's own rows stay), takes the
//             seeded Ages off the world's (the GM's own stay), and prunes
//             the matching Chronicle pages, the test characters' Timeline threads among them. The
//             clock stays in Year Three, like the season it was left in, and the start year it
//             named stays too (the bar's Set the Year changes it back).

(async () => {
  // Re-entrancy guard: a double-click on the hotbar — or clicking the macro again while
  // its confirm dialog is still open — would start a second pass that snapshots the same
  // fixtures and fires a duplicate Actor.deleteDocuments, throwing "Actor id … does not
  // exist" once the first pass has already removed them (the body is a fire-and-forget
  // IIFE, so that rejection surfaces as an uncaught-in-promise error). Bail if a run is
  // already in flight; the finally below clears the flag even on early return or error.
  if (globalThis.__stonetopTestFixturesRunning) {
    ui.notifications.warn("[TEST] The fixtures macro is already running; ignoring the repeat click.");
    return;
  }
  globalThis.__stonetopTestFixturesRunning = true;
  // Puts the steading's clock back if the run dies while the campaign walk has it (see "The
  // campaign, played forward"); cleared once the run has put it back itself.
  let pendingClockRestore = null;
  try {
  // The active scope is the system id in system.json (module/system-id.js#SYSTEM_ID).
  // Older ids are read-only fallback rungs there (LEGACY_FLAG_SCOPES) — fixtures are
  // always written to the active scope, never to a legacy one.
  const FLAG_SCOPE   = "stonetop-pwd";        // must be a registered system/module ID
  const LEGACY_SCOPES = ["stonetop_pwd", "stonetop"]; // read-only rungs, newest first
  const TEST_FLAG    = "isTestCharacter";     // key within that scope
  // The update entry that DELETES `keyPath`, in whichever spelling the running core applies: a
  // ForcedDeletion instance on v14+ (where the `-=` prefix still works but logs a deprecation per
  // key), the `-=` prefix below it (where a nested ForcedDeletion silently no-ops). A copy of
  // module/utils/foundry-compat.js#deletionEntry, since a pasted macro can't import it.
  const dropKey = (keyPath) => {
    const ForcedDeletion = foundry.data?.operators?.ForcedDeletion;
    if (ForcedDeletion && Number(game.release?.generation) >= 14) return { [keyPath]: new ForcedDeletion() };
    const i = keyPath.lastIndexOf(".");
    return { [`${keyPath.slice(0, i + 1)}-=${keyPath.slice(i + 1)}`]: null };
  };
  // The relationship map's stored shape (module/relmap/relmap-store.js RELMAP_VERSION). Declared
  // up here with the flag names rather than down with the rest of the map fixture because the
  // CLEANUP pass needs it too, and a `const` further down this same function is still in its dead
  // zone when that pass runs.
  const RELMAP_VERSION = 2;
  const PACK_ID      = "stonetop-pwd.stonetop-items";
  const ARCANA_PACK_ID = "stonetop-pwd.stonetop-arcana";
  // The other three shipped packs, which only the Encounters and Expeditions fixtures reach into
  // (they store the same card, so they gather the same kinds of row): a bundle that
  // could not point INTO a compendium would be a bundle of almost nothing, since the bestiary,
  // the arcana, the journals and the macros all ship as packs.
  const BESTIARY_PACK_ID = "stonetop-pwd.stonetop-bestiary";
  const JOURNAL_PACK_ID  = "stonetop-pwd.stonetop-journal";
  const MACRO_PACK_ID    = "stonetop-pwd.stonetop-macros";
  // Post-death playbooks we don't want a test character for.
  const SKIP_PLAYBOOKS = new Set(["ghost", "revenant", "thrall"]);
  const MAJOR_FOLDER = "JwVuMk5DtWmttIYY";
  const MINOR_FOLDER = "gkPvaHrx0Y6YiKCP";
  const STAT_KEYS    = ["str", "dex", "con", "int", "wis", "cha"];

  // Per-playbook flavour, keyed by the SHORT playbook slug (slugs are prefixed "the-",
  // which is stripped before the lookup). One record per playbook so a slug rename can't
  // desync stats/name/instinct. Stats are the per-stat modifiers shown on the sheet.
  //
  // Instinct: a character sets its instinct one of two ways, and the roster exercises
  // BOTH. Most presets carry an `instinctWord` naming one of the playbook's built-in
  // instinct suggestions (case-insensitive match against the playbook's `instincts`
  // list) — buildSelections composes the sheet's "Word — Description" value from it, so
  // that character reads as having *picked a suggestion*. The rest carry a one-word
  // `instinct` plus a written `instinctDesc`, composed into the same "Word — Description"
  // value, so that character reads as having *written their own* — the sheet's custom
  // instinct has BOTH a one-word word field and a free-text description field (see
  // composeInstinct in module/utils/strings.js). The custom WORD is ONE WORD (the sheet
  // and onboarding both strip the custom word field to a single token), but its
  // description is a written phrase, matching the book's terse "To …" instinct style.
  const DEFAULT_PRESET = { name: "Test", instinct: "Ambition", instinctDesc: "To rise, to gain, and never to settle for less.", stats: { str: 2, dex: 1, con: 1, int: 0, wis: 0, cha: -1 } };
  const PRESET = {
    blessed:         { name: "Aerin",           instinct: "Devotion",     instinctDesc: "To serve your god faithfully, whatever is asked.",     stats: { str:  0, dex:  1, con:  0, int:  1, wis:  2, cha: -1 } },
    fox:             { name: "Quill",           instinctWord: "Freedom",                                                                        stats: { str:  0, dex:  2, con:  1, int:  1, wis:  0, cha: -1 } },
    heavy:           { name: "Brakkos",         instinct: "Dominance",    instinctDesc: "To bend others to your will, to be strongest in any room.", stats: { str:  2, dex:  1, con:  1, int: -1, wis:  0, cha:  0 } },
    judge:           { name: "Old Bartholomew", instinctWord: "Orthodoxy",                                                                      stats: { str:  1, dex: -1, con:  0, int:  1, wis:  0, cha:  2 } },
    lightbearer:     { name: "Sael",            instinct: "Radiance",     instinctDesc: "To shine so brightly no darkness can stand near you.", stats: { str:  0, dex:  0, con:  1, int:  1, wis: -1, cha:  2 } },
    marshal:         { name: "Coria",           instinctWord: "Caution",                                                                        stats: { str:  1, dex:  0, con:  1, int:  0, wis: -1, cha:  2 } },
    ranger:          { name: "Wren",            instinctWord: "Stewardship",                                                                    stats: { str:  0, dex:  2, con:  1, int:  0, wis:  1, cha: -1 } },
    seeker:          { name: "Maelis",          instinctWord: "Curiosity",                                                                      stats: { str: -1, dex:  1, con:  0, int:  2, wis:  1, cha:  0 } },
    // Destined rather than the first background, so the timeline has a destiny to see fulfilled
    // (and the Omens of Fate track a sheet to sit on).
    "would-be-hero": { name: "Pim",             instinct: "Glory",        instinctDesc: "To win a name that outlives you, whatever the cost.",  stats: { str:  1, dex:  0, con:  2, int:  0, wis:  1, cha: -1 }, background: "destined" },
  };

  // Per-playbook demonstration notes (HTML), keyed by the SHORT playbook slug, seeded
  // into each test character's Notes tab so the tab (and its <prose-mirror> formatting
  // toolbar) is exercised with real content on every fixture. Each entry uses a spread
  // of common blocks — headings, bold/italic, both list kinds, a quote, an inline roll —
  // so the Notes rendering can be eyeballed across the whole roster.
  const TEST_PC_NOTES = {
    blessed: `<h2>Aerin, the Blessed</h2>
<p>Sworn to my god and to the folk of Stonetop both. When those two pull against each other, <strong>the folk come first</strong> — a god can wait; a hungry child cannot.</p>
<h3>Owed &amp; owing</h3>
<ul>
<li>The old herbwife taught me the rites; I owe her a season's labor.</li>
<li>I promised the miller's boy I'd walk him to the shrine at Midsummer.</li>
</ul>
<blockquote><p>"Grace is a debt you pay forward." — something my teacher used to say.</p></blockquote>`,
    fox: `<h2>Quill, the Fox</h2>
<p>Light fingers, lighter feet, and a nose for a locked door that wants opening. <em>Freedom</em> is the only coin I never spend.</p>
<h3>Marks &amp; scores</h3>
<ol>
<li>The reeve's strongbox — still owe myself that one.</li>
<li>A map to the barrow, half-copied before the candle guttered.</li>
</ol>
<p>Never trust a smile that costs the smiler nothing.</p>`,
    heavy: `<h2>Brakkos, the Heavy</h2>
<p>Big enough to end most arguments before they start. <strong>Dominance</strong> isn't cruelty — it's making sure the weak have someone larger standing between them and the dark.</p>
<ul>
<li>Broke my axe on the raider captain's shield. Need it re-hafted.</li>
<li>Owe the smith three days at the bellows for the favor.</li>
</ul>`,
    judge: `<h2>Old Bartholomew, the Judge</h2>
<p>Keeper of the old ways and the older grudges. <em>Orthodoxy</em> is a wall — and a village is only as strong as the folk willing to stand it.</p>
<h3>Matters before me</h3>
<ol>
<li>The dispute over the north field's boundary stones.</li>
<li>Whether young Coria's watch-duty scheme is wisdom or overreach.</li>
</ol>
<blockquote><p>"Mercy is not the abolition of the law. It is the law remembering it has a heart."</p></blockquote>`,
    lightbearer: `<h2>Sael, the Lightbearer</h2>
<p>I carry Helior's flame into the dark places the others fear. <strong>Radiance</strong> — to shine so brightly no darkness can stand near.</p>
<ul>
<li>Oil for the lantern runs low; must trade for more before the deep run.</li>
<li>The hymn for warding is <em>almost</em> memorized — one verse still eludes me.</li>
</ul>`,
    marshal: `<h2>Coria, the Marshal</h2>
<p>Somebody has to keep the watch honest and the wall in good repair. <em>Caution</em> keeps my people alive; glory buries them.</p>
<h3>Duty roster</h3>
<ol>
<li>Double the watch on the Maker's Road until the raiders quiet.</li>
<li>Drill the militia twice a week, not once.</li>
</ol>
<p>Roll the season's readiness: <strong>[[/r 2d6]]</strong>.</p>`,
    ranger: `<h2>Wren, the Ranger</h2>
<p>The wild is not an enemy — it is a neighbor with sharp manners. <em>Stewardship</em> means tending the border so the border tends us back.</p>
<ul>
<li>Fresh sign of something large near the old ford. Not a bear.</li>
<li>The bees are swarming early; a sign of a warm, hungry summer.</li>
</ul>
<blockquote><p>"Leave a place better fed and better warned than you found it."</p></blockquote>`,
    seeker: `<h2>Maelis, the Seeker</h2>
<p>Every ruin is a question the world forgot to answer. <em>Curiosity</em> drags me toward every locked and lettered thing.</p>
<h3>Lines of inquiry</h3>
<ol>
<li>The glyphs on the barrow lintel — a dialect, not a cipher, I think.</li>
<li>Cross-reference the star-charts against the flooded undercroft.</li>
</ol>
<p>See the <a href="https://foundryvtt.com/">references</a> when I next reach Marshedge.</p>`,
    "would-be-hero": `<h2>Pim, the Would-Be Hero</h2>
<p>Small, stubborn, and certain the songs have room for one more name. <strong>Glory</strong> — to win a name that outlives me, whatever the cost.</p>
<ul>
<li>Practice the sword-forms until my arms give out. Then once more.</li>
<li>Ask Brakkos to spar. Do not cry when he wins.</li>
</ul>
<p>This is the year it starts. I can feel it.</p>`,
  };

  // ── Helpers ────────────────────────────────────────────────────────────
  // DETERMINISTIC selection: always take the first option / first N options (in order),
  // so the generated fixtures are reproducible. `rng`/`pick`/`pickN` keep their original
  // signatures so the rest of the macro is unchanged (e.g. `rng(n)` → 0 means "min of a
  // range").
  const rng   = _n => 0;
  const pick  = a  => a?.[0];
  const pickN = (a, n) => [...(a ?? [])].slice(0, Math.min(n, (a ?? []).length));

  const parseMovePickCount = note => {
    const m = (note ?? "").match(/\b(\d+)\s+(?:more\s+|other\s+)?(?:move[s]?\s+)?of\s+your\s+choice/i);
    return m ? parseInt(m[1], 10) : 0;
  };

  // Check the first N markOption boxes on every owned move that declares a repeat-scaling
  // pick budget (system.markBudget = { base, perExtra } + system.markOptions) — e.g. the
  // Seeker's Well Versed ("Mark 1 topic"). Mirrors moveMarkBudget(): picks = base +
  // perExtra·(ownedCount−1). Writes through the typed actor's setCountMark (the same writer
  // the sheet checkboxes use, which independently clamps to the move's total budget), so a
  // freshly built fixture reads complete instead of "needs your input". Moves with
  // markOptions but no markBudget (the Would-Be Hero's Potential for Greatness, marked in
  // play) yield no budget and are left untouched.
  const applyStartingMoveMarks = async (actor) => {
    const typed = actor.typedActor;
    if (!typed?.setCountMark) return;
    const moves      = actor.items.filter(i => i.type === "move");
    const ownedCount = moves.reduce((m, i) => m.set(i.name, (m.get(i.name) ?? 0) + 1), new Map());
    const done       = new Set();
    for (const move of moves) {
      if (done.has(move.name)) continue;          // budget keys off ownedCount, not per-copy
      done.add(move.name);
      const mb   = move.system?.markBudget;
      const opts = move.system?.markOptions ?? [];
      if (!mb || mb.base == null || !opts.length) continue;
      let budget = Math.max(0, mb.base + (mb.perExtra ?? 0) * ((ownedCount.get(move.name) ?? 1) - 1));
      for (const opt of opts) {
        if (budget <= 0) break;
        const marks = opt.marks ?? 1;
        await typed.setCountMark(move.name, opt.slug, marks);
        budget -= marks;
      }
    }
  };

  // Repeat-scaling selection budget for a move's markOptions (inlined from
  // module/actors/character/move-mark-budget.js so the pasted macro stays self-contained):
  // total picks = base + perExtra·(ownedCount−1); null = uncapped, 0 when unowned.
  const moveMarkBudget = (mb, ownedCount = 0) => {
    if (!mb || mb.base == null) return null;
    if (ownedCount < 1) return 0;
    return Math.max(0, mb.base + (mb.perExtra ?? 0) * (ownedCount - 1));
  };

  // Climb a freshly-built character by driving the REAL level-up engine
  // (actor.typedActor.getLevelUpData → applyLevelUp), exactly as the LevelUpDialog does.
  // Stonetop has no hard maximum level (Book I, "Playing the Game": "There is no maximum
  // level"), so max = climbing until no pickable move remains (each playbook exhausts in
  // the low-to-mid 20s). DETERMINISTIC, matching the macro's "first option" contract: pick
  // availableMoves[0] each step and supply whatever selection it demands — a stat for
  // Improved/Superior Stat (raise the first stat still under the move's cap), a foreign
  // move for cross-playbook moves, an invocation on even levels, or the mark allowance for
  // a budgeted move (Veteran Crew / Heroes to the Last / Beast of Legend / Well Versed).
  // Mirrors the climb integration test (tests/.../StonetopCharacter.levelToMax.test.js).
  //
  // TWO PIECES, because the Max Level path climbs SEASON BY SEASON (see the walk below the
  // roster build): `levelOnce` takes one level and pays for it out of the XP the character
  // already has; `climbWithXp` is one season's play, earning XP and spending it while it covers
  // the next level, and in the last season topping the XP up per level so every character still
  // ends at the top.

  // A level costs 6 + 2×level XP (Book I p.528); applyLevelUp refuses without it and spends it.
  const xpToLevelUp = level => 6 + 2 * level;

  // One level, or why not. `{ applied, level, reason }`: `reason` is "exhausted" when no move is
  // left to take, otherwise whatever applyLevelUp refused with ("xp" when the XP is short).
  // `fromLevel` and `moveName` as the LevelUpDialog passes them, so the timeline's "Reached
  // level N" row names the move.
  // `data` is the getLevelUpData answer when the caller has just read it.
  const levelOnce = async (actor, data = null) => {
    const typed = actor.typedActor;
    const level = Number(actor.system?.attributes?.level?.value) || 1;
    if (!typed?.getLevelUpData || !typed?.applyLevelUp) return { applied: false, level, reason: "exhausted" };
    data ??= await typed.getLevelUpData();
    if (!data?.availableMoves?.length) return { applied: false, level, reason: "exhausted" };

    const pick       = data.availableMoves[0];
    const invocation = data.needsInvocation ? (data.availableInvocations[0]?.slug ?? null) : null;

    let choices = null;
    if (pick.cap != null) {
      // Improved/Superior Stat: raise the first stat still below this move's cap.
      const stat = STAT_KEYS.find(k => (actor.system?.stats?.[k]?.value ?? 0) < pick.cap) ?? "str";
      choices = { stat, cap: pick.cap };
    } else if (pick.crossPlaybook) {
      const foreign = await typed.getForeignMovesForLevelUp(pick.crossPlaybook, data.newLevel);
      choices = {
        crossPlaybook:    true,
        foreignMoveId:    foreign[0]?.compendiumId ?? null,
        grantsPossession: pick.crossPlaybook.grantsPossession ?? null,
      };
    } else if (pick.markOptions?.length) {
      // A budgeted count-mark move just picked: spend this take's allowance on the first
      // count options (skip stat-choice options — those belong to the stat picker).
      const countOpts = pick.markOptions.filter(o => o.choice !== "stat");
      const allowance = moveMarkBudget(pick.markBudget, (pick.ownedIds?.length ?? 0) + 1) ?? 0;
      const picks     = countOpts.slice(0, allowance).map(o => ({ slug: o.slug }));
      if (picks.length) choices = { marks: { moveName: pick.name, picks } };
    }

    const result = await typed.applyLevelUp(pick.compendiumId, invocation, choices, { fromLevel: level, moveName: pick.name });
    if (result && !result.applied) return { applied: false, level, reason: result.reason ?? "refused" };
    return { applied: true, level: level + 1, reason: null };
  };

  // One season's play: `income` XP earned, then every level it pays for. With `topUp` (the last
  // season) each level's XP is handed over first, so nothing but running out of moves stops it.
  // Leftover XP stays on the sheet, as it would at a table, EXCEPT on a character with no move left
  // to take: XP at the bar lights the sheet's Level Up, which would open on an empty picker, so it
  // goes back to 0 there. A refusal ends the climb rather than spinning the guard out. Answers
  // `{ reached, exhausted }`: the levels reached, in order, and whether the character has run out
  // of moves to take.
  const climbWithXp = async (actor, income, { topUp = false } = {}) => {
    const xpOf    = () => Number(actor.system?.attributes?.xp?.value) || 0;
    const levelOf = () => Number(actor.system?.attributes?.level?.value) || 1;
    await actor.update({ "system.attributes.xp.value": xpOf() + Math.max(0, Math.round(income)) });
    const reached = [];
    let exhausted = false;
    // Guard against a pathological non-shrinking availableMoves set (no real playbook
    // reaches this; the largest climb is ~30 levels).
    for (let guard = 0; guard < 400; guard++) {
      const level = levelOf();
      const cost  = xpToLevelUp(level);
      if (!topUp && xpOf() < cost) break;
      const data = await actor.typedActor?.getLevelUpData?.();
      if (!data?.availableMoves?.length) { exhausted = true; break; }
      if (xpOf() < cost) await actor.update({ "system.attributes.xp.value": cost });
      const step = await levelOnce(actor, data);
      if (!step.applied) {
        exhausted = step.reason === "exhausted";
        if (!exhausted) console.warn(`[TEST] ${actor.name}: level ${level + 1} refused (${step.reason}), so the climb stops there.`);
        break;
      }
      reached.push(step.level);
    }
    if (exhausted && xpOf() >= xpToLevelUp(levelOf())) await actor.update({ "system.attributes.xp.value": 0 });
    return { reached, exhausted };
  };

  // Returns the minimum pick count from a lore section description.
  const parseLorePickMin = desc => {
    const d = String(desc ?? "").toLowerCase();
    const rangeM = d.match(/(?:choose|pick)\s+(\d+)\s*[–-]\s*\d+/);
    const orM    = d.match(/(?:choose|pick)\s+(\d+)\s+or\s+\d+/);
    const maybeM = d.match(/(?:choose|pick)\s+(\d+)[,\s]+maybe\s+\d+/);
    const singM  = d.match(/(?:choose|pick)\s+(\d+)/);
    if (rangeM) return parseInt(rangeM[1]);
    if (orM)    return parseInt(orM[1]);
    if (maybeM) return parseInt(maybeM[1]);
    if (singM)  return parseInt(singM[1]);
    return 1;
  };

  // ── Free-text answers ──────────────────────────────────────────────────
  // Real, thematic answers for every free-text onboarding question, so test
  // characters exercise the sheet/onboarding layout with believable prose
  // (names, short phrases, and full paragraphs) instead of placeholders.
  // Keys: lore "lore:<sectionSlug>:<optionSlug>", setup text "text:<key>",
  // neighbor trait "neighbor:<traitKey>".
  const TEXT_ANSWERS = {
    // The Heavy — Storm-Marked background
    "text:lightningEvent": "It was the storm that drowned the barley three summers back. I was hauling a stuck ox from the mud when the sky split white — I woke flat on my back, ears ringing, the ox dead beside me and the hair burned clean off my arms. I felt nothing but a warmth in my chest, like a great hand had closed round my heart and squeezed once. I've not been afraid of much since.",

    // The Ranger — Wide-Wanderer neighbor traits (short phrases)
    "neighbor:ennis":  "Steady and slow to anger, but never forgets a slight.",
    "neighbor:shahar": "Sharp-tongued and sharper-eyed; trades in other folk's secrets.",
    "neighbor:yannic": "Restless — always half a step out the door toward the Wood.",
    "neighbor:tovia":  "Warm and open-handed; feeds anyone who knocks after dark.",
    "neighbor:sasca":  "Quiet and watchful, and far braver than she looks.",

    // The Marshal — War Stories (rendered as <textarea>, so multi-sentence)
    "lore:war-stories-questions:when":      "Late in the harvest two winters ago, when the raiders came down out of the high country. We'd just brought in the last of the barley and thought ourselves safe for the season. They hit us in the grey hour before dawn, and the fighting did not stop until the sun was well up.",
    "lore:war-stories-questions:who-died":  "Old Brennan took an arrow in the throat in the first rush, before most of us had even found our feet. His widow Maeve still sets his place at the table every night. I've stopped telling her not to.",
    "lore:war-stories-questions:who-maimed":"Young Pell lost three fingers off his shield hand to a Hillfolk axe. He keeps the hand tucked in his belt now, the way a man hides something he's ashamed of. He still drills with us every morning, though, and I'll not be the one to tell him to stop.",
    "lore:war-stories-questions:saved-day": "I did — I rallied the line at the broken gate and we held it until dawn. There was a moment the whole thing nearly came apart, when Brennan fell and the youngest of them turned to run. I put myself in the gap and shouted until my voice gave out, and somehow that was enough.",
    "lore:war-stories-questions:enemy-away":"Their chieftain slipped into the Wood in the dark, and I still blame the scout who fell asleep at his post. We had him cornered against the treeline with nowhere left to run. By the time we realized the watch had failed, there was nothing left but cold ground and a trail the rain washed out by morning.",
    "lore:war-stories-questions:honor":     "Tobin stood over the wounded and would not give ground, though he bled from a dozen cuts. Three of them came at him at once and still he held. When it was over we had to pry his fingers from the haft of his spear, and he wept — not from the pain, he said, but from relief that the others had lived.",
    "lore:war-stories-questions:bugging":   "We never found where they crossed the river, and that gnaws at me still. Someone must have shown them the ford. I've watched every face in the market since, wondering which one of us it was.",
    "lore:war-stories-questions:worried":   "They were far too well armed for hill raiders, mail and good steel where there should have been hide and flint. Somebody is arming them, and arming them well. I lie awake some nights trying to work out what they're being armed for.",

    // The Seeker — Major Arcanum (rendered as <textarea>, so multi-sentence)
    "lore:arcana-major:where-acquired": "From a flooded barrow beneath the Lygos marsh, half-swallowed by black water. The locals warned me off it for three days running, and on the fourth I went anyway. I have never been able to decide whether that was the bravest thing I ever did or the most foolish.",
    "lore:arcana-major:wrested-from":   "From a dying scholar who begged me to take it before the rot reached his mind. He'd carried it for forty years and it had hollowed him out from the inside. 'Better you than the worms,' he told me, and then he laughed in a way I still hear when I cannot sleep.",
    "lore:arcana-major:who-else-wants": "The Crow-Mother's cult, and a collector in Marshedge who pays in blood-coin. The cult wants it for what it is; the collector only wants it because someone else does. I have learned to fear the second sort far more than the first.",
    "lore:arcana-major:what-cost":      "My right eye, and the trust of the only friend who went down there with me. The eye I can live without — it is the look on her face when she walked away that I cannot. Some prices you only understand the size of after you have already paid them.",
    "lore:arcana-major:when-unlocked":  "On the longest night of the year, when I finally spoke its true name aloud. I had carried that name half a year before I dared, turning it over on my tongue in the dark. The moment it left my lips the cold went out of the room, and I knew there was no putting it back.",

    // The Seeker — Minor Arcana (rendered as <textarea>, so multi-sentence)
    "lore:arcana-minor:mastered-location": "A bone whistle I keep on a cord round my neck. I mastered it during a fever that should have killed me. For three days I heard it singing under the sound of my own heartbeat, and when the fever broke I understood every note.",
    "lore:arcana-minor:found-location":    "A tarnished ring, tucked behind a hollow brick in the cellar of a Marshedge alehouse. I'd gone down for a cask and come up with a great deal more than ale. The brick was loose for a reason, I think, and I have wondered ever since who left it there for me to find.",
    "lore:arcana-minor:sought-notes":      "A mirror said to show the dead. A peddler swore it passed through Gordin's Delve not a year ago, traded for a mule and a sack of salt. I've followed three false trails after it already, and I'll follow a fourth if I must.",

    // The Would-Be Hero — Fear and Anger story (rendered as <textarea>, so multi-sentence)
    "lore:fear-and-anger-story:when-trouble": "Last spring, at the market in the square. It was the first warm day after a long, mean winter, and the whole town had turned out. I should have been glad of it. Instead something in me had been wound tight for weeks, and that was the day it finally snapped.",
    "lore:fear-and-anger-story:what-did":     "A drover struck his mule across the eyes, so I struck him — broke his nose before anyone could pull me off. I don't remember deciding to do it. One moment I was watching, the next I had blood on my knuckles and three men holding my arms. The worst of it is that for a heartbeat I felt nothing but glad.",
    "lore:fear-and-anger-story:how-turned":   "His kin wanted blood-price, and they were within their rights to ask it. My mother paid it in goats — half the herd, gone in an afternoon over my temper. I've not been able to meet her eye since, and she's never once thrown it in my face, which is somehow worse.",
  };

  // Returns a written answer for a free-text question. Falls back to a thematic
  // line (varied by prompt) so any newly added question still lays out with real
  // prose rather than an empty field.
  //
  // Free-text fields render as one of two controls (see character-onboarding.hbs):
  // background-setup `text:` and lore `lore:` answers are <textarea> (multi-line —
  // a full paragraph lays out fine), while neighbor-trait `neighbor:` answers sit
  // in a single-line <input> with room only for a short phrase. Match the fallback
  // pool to the control so we never stuff a paragraph into a one-line field.
  const FALLBACK_ANSWERS_LONG = [
    "Honestly, I'd rather not say — but ask me again over a cup of something strong, and maybe I will. It's the kind of tale that wants the telling done right or not at all. There are pieces of it I've never said aloud to anyone.",
    "It happened a long while back, and I've turned it over in my head more nights than I can count. I keep thinking I'll land on the moment it all went wrong, but it slips away every time. Perhaps there was no single moment — perhaps it was all of them at once.",
    "Folk in Stonetop still whisper about it, though half of them have the details wrong. I've given up trying to set the record straight; a story belongs to the teller, not to the one it happened to. Let them keep their version. Mine is heavy enough to carry alone.",
  ];
  const FALLBACK_ANSWERS_SHORT = [
    "Quiet, and not to be crossed twice.",
    "Quick to laugh, slow to trust.",
    "Carries more than they let on.",
  ];
  const isSingleLineField = key => String(key).startsWith("neighbor:");
  const answerFor = (key, prompt) => {
    if (TEXT_ANSWERS[key]) return TEXT_ANSWERS[key];
    const pool = isSingleLineField(key) ? FALLBACK_ANSWERS_SHORT : FALLBACK_ANSWERS_LONG;
    const idx  = String(prompt ?? key).length % pool.length;
    return pool[idx];
  };

  // ── Introductions answers (so the Chronicle has content to compile) ────────
  // One recorded answer set per PC, matching the introductionsAnswers shape: r1–r3
  // are narration strings; the player-driven answer/ask steps are recorded as
  // step4 / step6 { answers: [{ q, a }], passed }, where q is the chosen question
  // index (0–3) into the playbook's step4 / step6 question set and a is the written
  // answer. We seed ALL FOUR of each step's questions, matching a table that went
  // around until everyone had answered them all (the flow loops until each PC passes
  // or answers all four — see module/dialogs/introductions-flow.js). The Chronicle
  // compiler resolves q back to the question text per the PC's playbook
  // (module/utils/chronicle-core.js), so any valid index reads fine regardless of
  // playbook.
  const INTRO_KIN = [
    "my sister Maeve, who took me in after the fever carried off our parents",
    "old Tobin the smith, who raised me at his forge and never once raised his hand",
    "my brother Pell — though we've not traded a civil word since the spring floods",
    "Bronwen, my mother's sister, the only kin I've left who'll still have me",
  ];
  const INTRO_HEART = [
    "Ennis the cooper. We've an understanding, even if neither of us has yet said the word aloud",
    "Tovia, the baker's daughter, whose laugh I'd cross the whole of the Flats to hear",
    "no one living — I lost them on the road up from Marshedge, and I carry it still",
    "Yannic, who tends the orchard; he doesn't know it, and I mean to keep it that way a while longer",
  ];
  // The third and fourth step-4 questions vary by playbook (an apprentice, a charge,
  // a debt, a forgiveness to earn), but each still asks the PC to name a townsperson,
  // so these are phrased neutrally enough to slot against any of them.
  const INTRO_KIN_MORE = [
    "Tobin the smith, who has stood by me longer than he ever had cause to",
    "young Pell, who looks to me the way I once looked to my own elders",
  ];
  const INTRO_ASKED = [
    "I asked Rhianna whether she still trusted me after the business at the broken gate. She held my eye a long while, then said she did — mostly",
    "I put it to Vahid, who only grinned and changed the subject, which is answer enough if you know the man",
    "I asked Caradoc to his face. He went quiet a moment, then nodded once, the way he does when a thing costs him to admit",
    "I asked Gwendyl outright, and she laughed and said I already knew the answer, and maybe I do",
  ];
  const INTRO_NARRATE = [
    "I was born within sight of Stonetop's old wall and have never strayed far from it for long. Folk know me by my plain wool and the long stride I keep, and by the fact that I'd sooner listen than talk.",
    "I came up hard and came up here, and the village took me in when it had no good reason to. I've a quiet way and a steady hand, and a past I keep folded small and out of sight.",
    "There's not much to look at — weathered, plain-dressed, a touch too watchful for most folk's comfort. But I know every footpath within a day's walk, and I keep my word once I've given it.",
  ];
  const INTRO_CONTRIBUTE = [
    "I keep little of value but what I carry — good tools, a blade kept sharp, a thing or two I'd not part with for coin. I earn my place doing the work others would rather not: the early watches, the long roads, the jobs that want a steady hand and a closed mouth.",
    "My possessions would fit in a single sack, and most have a story I'll tell you when I know you better. I help the village the way I know how — by being where the trouble is before it finds the rest of you.",
    "What I own I've earned or been given, and each piece means something. As for the village: I do the unglamorous work gladly, and I've a knack for noticing what others miss.",
  ];
  const INTRO_PLACE = [
    "Stonetop is the only home I've known, and I mean to see it stand long after I'm gone. I've my own reasons, and in time you'll learn them; for now it's enough that the village and I are bound together, for good or ill.",
    "Some folk here still look at me sideways, and I can't say they're wrong to. But this is my home and these are my people, and there's nothing past the wall I fear more than losing it.",
    "I've a place at the edge of things here — useful, trusted enough, never quite at the centre. It suits me. From the edge you see what's coming before anyone else does.",
  ];
  const buildIntroAnswers = (name) => ({
    r1: `I'm ${name}. ${pick(INTRO_NARRATE)}`,
    r2: pick(INTRO_CONTRIBUTE),
    r3: pick(INTRO_PLACE),
    // The player-driven answer/ask steps, in their { answers: [{ q, a }], passed }
    // shape: all four questions answered (q 0–3), so each PC's card shows a full round
    // rather than the two answers the old r4–r7 seed recorded. passed stays false — the
    // PC is "done" here by having answered them all, not by opting out.
    step4: {
      answers: [
        { q: 0, a: `That would be ${INTRO_KIN[0]}.` },
        { q: 1, a: `It's ${INTRO_HEART[0]}.` },
        { q: 2, a: `That would be ${INTRO_KIN_MORE[0]}.` },
        { q: 3, a: `Without question, ${INTRO_KIN_MORE[1]}.` },
      ],
      passed: false,
    },
    step6: {
      answers: INTRO_ASKED.map((a, q) => ({ q, a: `${a}.` })),
      passed: false,
    },
  });

  // ── Example expeditions (so the log + its Chronicle pages show) ────────
  // THREE trips. The first two because the walkthrough's route step has two modes and one trip
  // cannot be in both: a journey plotted off the book's travel table, and a way the GM drew by
  // hand on the map. The rest of the log's states are staggered across them the way the threats
  // and the sites below are: one trip is home and reads complete, the other is still out and is
  // holding two of the village's communal assets for as long as it is. The third is ON THE ROAD,
  // set out and a leg along, for testing Running the journey (see its seed).
  //
  // EVERY FIELD HERE IS ONE THE WALKTHROUGH STILL WRITES, which is worth saying because most
  // of what a trip used to carry is gone. `chart.checks`, `outfit`, `requisition`, `prep`,
  // `running`, `home.checks` and `home.notes` were each written by a step or a note box that
  // no longer exists; utils/chronicle-core.js goes on printing them, deliberately, so that a
  // trip logged before the change keeps every word a GM typed into it. A FIXTURE written in
  // those fields is a different thing entirely: it compiles a journal page made up of nothing
  // but those legacy headings, which is a picture of a walkthrough nobody is running any more.
  // What the steps write now:
  //   chart.picked   the requirements and challenges actually presented, in the order they were
  //                  added, each with what was said under it (dialogs/expedition-data.js).
  //                  `fromRoute: true` marks a row the map put there rather than the GM, which
  //                  only ever happens to the two the map can answer: `days` and `firstTravel`.
  //   journey        where they set out from and where they are bound: `destination` for a trip
  //                  the travel table can solve, `custom` for a way laid out by hand
  //                  (utils/travel-route.js, utils/custom-route.js).
  //   requisitioned  what came out of the steading's common stores, as the Requisition step
  //                  ticks it. The steading holds the other half of that — see seedTripAssets,
  //                  which fills this in, because only the steading knows what it owns.
  // There is no `home` key at all: that step asks questions and offers the Return Triumphant
  // move, and the move writes its result on the steading rather than on the trip.
  //
  // NOTHING ABOUT A ROUTE IS PRECOMPUTED. A trip stores where it goes, never how far or how
  // long: the legs, the day count and the line on the map are all worked out on read, so a
  // correction to the travel table reaches a trip logged last season (journeyRoute). That is
  // also why a fixture can name places and nothing else.
  const DAY_MS = 24 * 60 * 60 * 1000;

  // `group` is spelled out rather than left to be derived, mirroring what the step itself
  // stores; the keys are CHART_GROUPS in dialogs/expedition-data.js, and a key that no longer
  // names an authored prompt is dropped on read rather than drawn blank.
  const TEST_EXPEDITIONS = [
    // 1. HOME AGAIN, plotted off the travel table, and MULTI-LEG on purpose: Stonetop to the
    //    Steplands to Blackwater Lake is the shape that gives Chart a Course both of the rows
    //    the map can answer for itself ("you must first travel to ___" has nowhere to point on
    //    a single-leg trip) and gives the Chronicle a leg-by-leg breakdown rather than one line.
    //    Neither route row carries an answer, which is the point of them: the blanks are filled
    //    from the plotted route, and the day count changes if the table ever does.
    {
      title:   "North to Blackwater Lake",
      journey: { origin: "stonetop", destination: "blackwater-lake" },
      route:   "Up the Roads to the north edge of the Steplands, then west along the shore until "
             + "the standing stones the trader described. Home the same way before the frosts.",
      picked: [
        { group: "requirements", key: "firstTravel", fromRoute: true },
        { group: "requirements", key: "days",        fromRoute: true },
        { group: "requirements", key: "guide",
          answer: "Yannic the forester walked it as a young man and still remembers the fords." },
        { group: "challenges",   key: "watchOut",
          answer: "Steplander outriders, who will want to know what a Stonetop cart is doing this far north" },
        { group: "challenges",   key: "grueling",
          answer: "Four days of open road on the Steplands leg with nothing to shelter under." },
      ],
      notes: "They went looking for whoever raised the barrow out in the fen, on a trader's word "
           + "that the same stones stand at the lake. They came home with a rubbing and no answer.",
      // Positions among the steading's NAMED assets, resolved to real rows at seed time.
      // Home again, so the steading is not holding these for it: the trip keeps the record
      // anyway, which is the half of the design that lets the Chronicle name what it borrowed
      // months after it came back.
      takes: [2],
      holds: false,
    },
    // 2. STILL OUT, and following a way the GM drew: the tower stands on the Flats, which the
    //    travel table does not price and no letter on the map names, so there is nothing to
    //    pick from a dropdown. Both shapes of mark are here — a place the table knows
    //    (`{ slug }`, which stores no position, so the pin follows any later correction) and a
    //    bare fraction of the printed Vicinity crop, which is the tower itself and is the same
    //    spot the site page is pinned at below. The stops read "Stonetop", "the Crossroads",
    //    "point 1": only marks laid by hand are numbered.
    {
      title:   "The Wandering Tower",
      journey: {
        origin: "stonetop",
        custom: { tier: "vicinity", points: [{ slug: "the-crossroads" }, { fx: 0.331, fy: 0.792 }] },
      },
      route:   "Down the West Road past the Crossroads, then out onto the Flats until the treeline "
             + "is behind them and the heath opens up. The herders will not take them the last mile.",
      picked: [
        // Answered by the GM rather than by the map, which is the other half of the rule: what
        // was written always wins over what the route works out (chartFillValue).
        // The drawn way prices itself at roughly a day and a half of march; the GM has decided
        // trackless heath is slower than that, and what was written wins.
        { group: "requirements", key: "days",
          answer: "two, and a third if the weather turns" },
        { group: "requirements", key: "guide",
          answer: "Branok the herder will take them as far as the ford and not one step past it." },
        { group: "requirements", key: "bring",
          answer: "rope, and something to stop their ears with" },
        { group: "challenges",   key: "perilous",
          answer: "Nobody who has walked out to answer the singing has come back to say what it wanted." },
        { group: "challenges",   key: "attention",
          answer: "whatever it is that sings" },
        // A line the GM wrote themselves: no key, so the wording is stored here and is the one
        // user-authored string in the list (escaped by every reader, unlike the book's own).
        { group: "challenges",   key: null,
          text:   "Once the treeline is behind you the heath has no landmark worth the name.",
          answer: "Coming back is the part they have not thought about." },
      ],
      notes: "Set out on the third day of the thaw. If they are not home inside the week, that is "
           + "the session that opens with Coria at the gate asking who is going after them.",
      // Out with them right now, so the steading is struck through and tagged with this trip.
      takes: [0, 3],
      holds: true,
    },
    // 3. ON THE ROAD, and the trip the switcher opens on: the one to test Running the journey
    //    against. Stamped as set out (this season, four of the party), one leg of three travelled,
    //    and shared with the players, so the road panel, the banner's status chip, the party mark
    //    on the GM's maps and the players' Shared Route window all have a trip mid-journey without
    //    a click. Drawn by hand through three places the table knows, because the travel table
    //    never gives more than two legs and a road of three is the one that shows a leg behind
    //    them, the leg ahead and one past it at once. The last leg is priced in DAYS (3), so the
    //    "Spend 3 days" offer has a fixture once the GM travels the middle one; the first two are
    //    hours. Each leg has a prepared encounter on the GM Toolkit ("Road, leg N"), and
    //    the party stands on the scene (seedRoadScene), so Deploy and fight and A fight breaks
    //    out both work straight away.
    {
      title:   "Up to the Foothills",
      journey: {
        origin: "stonetop",
        custom: { tier: "vicinity", points: [{ slug: "the-crossroads" }, { slug: "the-ruined-tower" }, { slug: "the-foothills" }] },
      },
      route:   "The Highway as far as the Crossroads, the old track up to the Ruined Tower to sleep "
             + "inside the walls, then three days climbing into the Foothills to find the shepherds' summer camp.",
      picked: [
        // Answered by the route: the drawn way's legs are priced, so the day count is the map's.
        { group: "requirements", key: "days",     fromRoute: true },
        { group: "requirements", key: "guide",
          answer: "Wren has been as far as the tower. Nobody has been past it since the shepherds stopped coming down." },
        { group: "challenges",   key: "watchOut",
          answer: "wolves on the open grass between the Crossroads and the tower" },
        { group: "challenges",   key: "grueling",
          answer: "Three days of climbing with everything on their backs once the track gives out." },
      ],
      notes: "The shepherds missed the autumn market and the spring one. Someone has to go and ask "
           + "why, and the steading lent the pack mule on condition it comes back.",
      takes: [1],
      holds: true,
      // Written with the walkthrough's own stamp, key and share (macroModules.expedition), in
      // putTripsOnTheRoad: the season they left in, who went (short playbook slugs), and the legs
      // travelled.
      onTheRoad: { party: ["heavy", "ranger", "fox", "lightbearer"], reached: 1 },
    },
  ];

  const buildExampleExpeditions = () => TEST_EXPEDITIONS.map((seed, i) => ({
    id:        foundry.utils.randomID(),
    title:     seed.title,
    // Staggered backwards so the finished trip is plainly the older one; the current trip is
    // the one the switcher opens on (see the log write near the end of the macro).
    createdAt: Date.now() - (TEST_EXPEDITIONS.length - 1 - i) * 9 * DAY_MS,
    isTest:    true,
    journey:   foundry.utils.deepClone(seed.journey),
    chart: {
      route:  seed.route,
      // Ids are FIXED (`c1`…`cN`) rather than the randomID the step mints, on the same grounds
      // as the seeded encounter rows: a row is addressed by id in the DOM, so a stable one
      // means a re-run leaves an open walkthrough looking at the same list. They only have to
      // be unique within the one trip, which is all that is ever on screen.
      picked: seed.picked.map((p, n) => ({
        id:        `c${n + 1}`,
        group:     p.group ?? "",
        key:       p.key ?? null,
        text:      p.text ?? "",
        answer:    p.answer ?? "",
        fromRoute: !!p.fromRoute,
      })),
      notes: seed.notes,
    },
    // Filled in by seedTripAssets once the steading has been read; an empty list is what a trip
    // that requisitioned nothing carries, so this is also the resting shape.
    requisitioned: [],
  }));

  // ── The trip on the road ───────────────────────────────────────────────
  // Puts every seed with `onTheRoad` where the walkthrough would have left it after Set out and a
  // Travel on click or two: `setOut` (the season now, which is when stampSetOut stamps it), `party`
  // (partySnapshot, the list the homecoming credits), `partyOut` (everyone else, as the Outfit
  // step's chips tick them out), and `progress` keyed by journeyKey. The key is the point of
  // borrowing the system's function: a progress written against a key the walkthrough spells
  // differently reads as 0 legs travelled, which is exactly the bug a fixture should not hide.
  //
  // Runs on the built entries BEFORE the log is written, so the setting lands once. Without the
  // expedition loader (a build older than it) the trip is logged un-stamped and says so.
  // Returns the trips it put on the road, with the route each was solved to.
  const putTripsOnTheRoad = (api, entries, pcs, pcSlugs) => {
    const onRoad = [];
    for (const [i, entry] of entries.entries()) {
      const seed = TEST_EXPEDITIONS[i]?.onTheRoad;
      if (!seed) continue;
      if (!api) {
        console.warn(`[TEST] "${entry.title}" is logged but not on the road: this build has no macroModules.expedition.`);
        continue;
      }
      const party = pcs.filter(a => seed.party.includes(pcSlugs.get(a.id)));
      entry.partyOut = Object.fromEntries(pcs.filter(a => !party.includes(a)).map(a => [a.id, true]));
      entry.setOut = api.timelineNow();
      entry.party = api.partySnapshot(entry, pcs);
      const route = api.journeyRoute(entry.journey);
      const legs = route?.legs?.length ?? 0;
      entry.progress = { reached: Math.min(seed.reached, legs), key: api.journeyKey(entry.journey) };
      onRoad.push({ entry, route, party });
    }
    return onRoad;
  };

  // Show the players the way the trip on the road is taking, with the party mark where it stands:
  // the share Show players would have sent, on the map it would have picked (shareMapFor), the
  // progress riding on it as _shareRouteNow sends it mid-journey. No chat card, which is the one
  // half of a real share left out: the players open the window from the steading sheet's "See the
  // route" button, and a card would be one more thing for the re-run to find and delete.
  // A share of the GM's own (one not pointing at a test trip) is left in place.
  const shareTripOnTheRoad = async (api, onRoad, testTripIds) => {
    const trip = onRoad.at(-1);
    if (!api || !trip?.route?.legs?.length) return null;
    const current = api.readSharedRoute();
    if (current && !testTripIds.has(current.expeditionId)) {
      console.log("[TEST] The players are being shown a route of the GM's own, so the trip on the road was not shared over it.");
      return null;
    }
    const { tier, art } = await api.shareMapFor(trip.route);
    const payload = api.sharedRoutePayload({ trip: trip.entry, tier, art, progress: { reached: trip.entry.progress.reached } });
    if (!payload) return null;
    await api.shareRoute(payload);
    return { payload, mapped: !!art };
  };

  // ── The party on the scene ─────────────────────────────────────────────
  // Start a fight lists the tokens on the scene the GM is LOOKING AT (fight/start-fight.js reads
  // canvas.scene), and both road buttons lean on that: Running the journey's "A fight breaks out"
  // ticks every character on the map, and an encounter's "Deploy and fight" ticks the party beside
  // the monsters it puts down. So the party of the trip on the road stands in a row in the middle
  // of the viewed scene, and three Hillfolk Raiders crouch HIDDEN a few squares off: a fight
  // started with only hidden foes plays no curtain for a player until one is revealed, and this is
  // the fixture for that.
  //
  // Every token carries the test flag, and the re-run also takes any token of a test actor off
  // every scene (Deploy's own tokens of the test monsters among them), since a token outlives the
  // actor it was made from. Skipped, with a line in the console, when no scene is being viewed.
  const seedRoadScene = async (party, ambushActor) => {
    const scene = canvas?.ready ? canvas.scene : null;
    if (!scene || !party.length) {
      if (!scene) console.log("[TEST] No scene is being viewed, so the road party was not put on one. View a scene and run the macro again.");
      return null;
    }
    const gs = scene.grid?.size ?? canvas.dimensions?.size ?? 100;
    const rect = canvas.dimensions?.sceneRect ?? { x: 0, y: 0, width: gs * 10, height: gs * 10 };
    // The sceneRect starts on a grid line (the padding is whole squares), so whole squares from it
    // are on the grid too.
    const midX = rect.x + Math.floor(rect.width / gs / 2) * gs;
    const midY = rect.y + Math.floor(rect.height / gs / 2) * gs;
    const at = (dx, dy) => ({ x: midX + dx * gs, y: midY + dy * gs });
    const flagged = data => foundry.utils.mergeObject(data, { flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } } });
    const AMBUSH = ambushActor ? 3 : 0;
    const place = async (actor, where) => flagged((await actor.getTokenDocument(where)).toObject());
    const docs = await Promise.all([
      ...party.map((actor, i) => place(actor, at(i - Math.floor(party.length / 2), 0))),
      ...Array.from({ length: AMBUSH }, (_, i) => place(ambushActor, { ...at(4, i - 1), hidden: true })),
    ]);
    const made = await scene.createEmbeddedDocuments("Token", docs);
    return { scene, party: party.length, hidden: AMBUSH, made: made.length };
  };

  // ── Steading test members (Residents / Neighbors / Players) ────────────
  // Thematic fixtures for the steading "Stonetop" so its member tables aren't empty
  // in a test world. Residents / Neighbors are DETERMINISTIC; the Players rows draw a
  // random Occupation / Relations / Notes each run (see buildTestPlayers). Each carries
  // `isTest: true` so the re-run cleanup can strip just these without touching members
  // the GM added by hand.
  //
  // Residents and Neighbors are PEOPLE DEFINITIONS, not rows: each one becomes a real
  // `npc` Actor in the system's "Residents of Stonetop" / "Neighbors of Stonetop" folders
  // and the steading's flag array holds a `{ uuid, id, name, checked }` POINTER at it —
  // the post-migration shape every add flow produces today (steading-people.js), which the
  // roster reads its Occupation / Traits / Relations / Home / Notes cells live off. Two
  // things follow from getting this right, and both were broken while these were seeded as
  // legacy plain-text rows: a text row has no actor, so it can never appear on a character
  // sheet's Relationships section (that group is built from `steadingPeopleActors`); and
  // the ready-hook migration would have converted them on the next world load, rewriting
  // each row WITHOUT its `isTest` tag and leaving fixtures this macro could no longer clean
  // up. The NPCs themselves carry the test flag, so the re-run's actor sweep deletes them.
  //
  // Occupations / traits / homes are drawn from the suggestion pools in
  // module/data/steading-members.js so they exercise the combo fields cleanly; `instinct`
  // is the NPC sheet's anchor field (blank on fourteen sheets reads unfinished); and `rels`
  // is how this person regards the PCs — hearts 1-5 plus the "How they feel, why…" note,
  // seeded straight into the NPC's `system.relationships` map so their Relationships tab
  // has content. An entry with no `hearts` stores only the note and stays UNRATED (the
  // standings board dims it), matching updateRelationship's rule that a note must never
  // persist a rating nobody made.
  const STEADING_TEST_RESIDENTS = [
    {
      name: "Maeve", occupation: "Homemaker", traits: "widowed; tender-hearted",
      relations: "Pell's mother; still sets a place for her late husband",
      instinct: "to keep a hearth burning for whoever comes home",
      notes: "Keeps the hearth at the heart of the village.",
      rels: [
        { name: "Aerin", hearts: 5, notes: "Sat with her the whole of the night her husband died and has never once mentioned it since." },
        { name: "Coria", hearts: 2, notes: "Her boy went up onto the wall whole and came back down three fingers short. She has been civil about it and nothing more." },
      ],
    },
    {
      name: "Tobin", occupation: "Blacksmith", traits: "gods-fearing; very strong",
      relations: "raised more than one of Stonetop's orphans at his forge",
      instinct: "to make sound work, and to take in whoever needs taking in",
      notes: "Never once raised his hand to those he took in.",
      rels: [
        { name: "Brakkos", hearts: 5, notes: "Broke an axe on a raider's shield and then worked three days at the bellows to pay for the re-hafting, without being asked." },
        { name: "Pim",     hearts: 4, notes: "The lad is at the forge before the smith some mornings. Tobin has started leaving the fire banked for him and saying nothing about it." },
      ],
    },
    {
      name: "Ennis", occupation: "Cooper", traits: "cautious; loyal friend",
      relations: "an understanding with Wren the Ranger",
      instinct: "to make a thing that holds, and to wait for what he wants",
      notes: "Makes the soundest barrels this side of Marshedge.",
      rels: [
        { name: "Wren",  hearts: 5, notes: "Neither of them has said the word aloud, and Ennis is content to let another season go by before either does." },
        { name: "Quill", hearts: 2, notes: "Two of his best hoops walked off the yard the week the Fox came home. He has never accused him and he has never forgotten." },
      ],
    },
    {
      name: "Tovia", occupation: "Baker", traits: "cheery; good with children",
      relations: "the baker's daughter; feeds anyone who knocks after dark",
      instinct: "to feed anyone who knocks, whatever the hour",
      notes: "",
      rels: [
        { name: "Pim",  hearts: 4, notes: "Half the square thinks it is a joke and she has stopped correcting them." },
        { name: "Sael", hearts: 4, notes: "Comes in for bread at first light and leaves the room warmer than he found it." },
      ],
    },
    {
      name: "Pell", occupation: "Watchman", traits: "lame; has lost their nerve",
      relations: "Maeve's son",
      instinct: "to hold the post one more night",
      notes: "Lost three fingers but still drills every morning.",
      rels: [
        { name: "Brakkos", hearts: 5, notes: "Stood over him in the mud until the raiders lost interest. Pell knows exactly how close it was; nobody else does." },
        { name: "Coria",   hearts: 2, notes: "She sent him to the gate and the gate is where the axe found him. He drills every morning and cannot look at her while he does it." },
      ],
    },
    {
      name: "Yannic", occupation: "Forester", traits: "restless; gathers herbs from the Wood",
      relations: "tends the village orchard",
      instinct: "to be off toward the Wood before anyone can ask him to stay",
      notes: "Always half a step out the door toward the Great Wood.",
      rels: [
        { name: "Wren",            hearts: 5, notes: "The only other soul here who treats the Wood as a neighbour rather than a threat." },
        { name: "Old Bartholomew", hearts: 2, notes: "The Judge calls the Wood a debt nobody should be taking on. Yannic has stopped arguing and started leaving earlier." },
      ],
    },
    {
      name: "Bronwen", occupation: "Midwife", traits: "well-read; knows all the gossip",
      relations: "aunt or great-aunt to half the village",
      instinct: "to know a thing before it is common knowledge",
      notes: "",
      rels: [
        { name: "Aerin",  hearts: 4, notes: "Between the two of them they have seen every soul in this village into the world or out of it." },
        { name: "Maelis", hearts: 2, notes: "The girl asks after the old rites the way a magpie asks after a ring. Bronwen answers her less every year." },
      ],
    },
    {
      name: "Vahid", occupation: "Publican", traits: "happy-go-lucky; tells the best jokes",
      relations: "keeps the public house",
      instinct: "to keep the room warm and the talk flowing",
      notes: "Hears every rumor that passes through Stonetop.",
      rels: [
        { name: "Quill", hearts: 5, notes: "Pays for about a third of what he drinks and is worth every cup of the rest for the stories." },
        { name: "Coria", hearts: 3, notes: "Good for the room and bad for the trade: nobody orders a second when the marshal is stood in the doorway." },
      ],
    },
  ];
  const STEADING_TEST_NEIGHBORS = [
    {
      name: "Tierney", home: "Marshedge", occupation: "Merchant", traits: "gets the best deals; has a wandering eye",
      relations: "trades Stonetop's whisky down to the coast",
      instinct: "to get the better end of every bargain, twice if he can",
      notes: "",
      rels: [
        { name: "Quill", hearts: 3, notes: "Sharp, and cheap to buy for an evening. Tierney has not decided yet whether that makes him useful or dangerous." },
        { name: "Coria", hearts: 2, notes: "Asks after his ledgers in a way he does not care for at all." },
      ],
    },
    {
      name: "Brogan", home: "Marshedge", occupation: "Guard", traits: "has a beef with Marshedge",
      relations: "rides with the Claws who run Marshedge's watch",
      instinct: "to be owed a favour by everyone who matters",
      notes: "",
      rels: [
        { name: "Coria",   hearts: 1, notes: "She turned his riders back at the Maker's Road in front of their own men, and he has been telling the story his way ever since." },
        { name: "Brakkos", hearts: 2, notes: "Too big to push and too well liked to buy. Brogan would sooner he stayed on his own side of the Fen." },
      ],
    },
    {
      name: "Gwilm", home: "The Steplands", occupation: "Shepherd", traits: "fearless; has a way with animals",
      relations: "a Hillfolk horselord who trades horn and hide",
      instinct: "to keep the herd fed and the clans out of a war they cannot win",
      notes: "",
      rels: [
        { name: "Wren", hearts: 4, notes: "Reads ground the way a horselord does. Gwilm has offered her a place at his fire twice." },
        { name: "Pim",  hearts: 5, notes: "Asked to hear the whole telling of the Titan Bones, sat through all of it, and asked for it again the next night." },
      ],
    },
    {
      name: "Caradoc", home: "Gordin's Delve", occupation: "Miller", traits: "stoic; well-traveled",
      relations: "supplies Stonetop's metal and tools",
      instinct: "to keep the road between the Delve and Stonetop open",
      notes: "Wary of the mask-wearing Ustrina from the deep.",
      rels: [
        { name: "Old Bartholomew", hearts: 4, notes: "A man who says what a thing will cost and then charges exactly that. Rare in any town, rarer in the Delve." },
        { name: "Maelis",          hearts: 3, notes: "Wants to be taken down into the deep workings. He has said no three times and expects to say it again." },
      ],
    },
    {
      name: "Demetra", home: "Lygos", occupation: "Scribe", traits: "ambitious; well-read",
      relations: "a southern factor eyeing Stonetop's surplus",
      instinct: "to write Stonetop into a ledger somewhere far to the south",
      notes: "",
      rels: [
        { name: "Maelis",          hearts: 4, notes: "The only person north of the Manmarch worth writing a letter to, and she answers every one." },
        { name: "Old Bartholomew", hearts: 2, notes: "Treats a signed contract as a suggestion and the old ways as law. It makes him impossible to file." },
      ],
    },
    {
      name: "Rhys", home: "Barrier Pass", occupation: "Herbalist", traits: "humorless; keeps to themselves",
      relations: "rarely deals with outsiders",
      instinct: "to be left alone behind the great gate",
      notes: "Lives behind the great gate on goats and sheep.",
      rels: [
        { name: "Sael",  hearts: 1, notes: "Came up to the gate at dusk carrying an open flame and singing. They have not opened it to him since." },
        { name: "Aerin", hearts: 3, notes: "Asked after the winter stores before she asked after anything else. They will grant her that much." },
      ],
    },
    // More Homes, so each settlement sheet's Residents tab has people on it: an NPC whose Home
    // names a settlement sheet is filed on that sheet's Residents (settlement-residents.js), and
    // stays on Stonetop's Neighbors too. Marshedge gets three, the Delve three, Clan Ardu's Band
    // (TEST_SETTLEMENT_SHEETS) two; North Manmarch is a roster place with no sheet, so Wenna,
    // like Gwilm, Demetra and Rhys above, is on no settlement's table.
    {
      name: "Orla", home: "Marshedge", occupation: "Glassblower", traits: "proud; quick to laugh",
      relations: "sold Stonetop the glass for the shrine's one window",
      instinct: "to be asked for by name, in towns she has never seen",
      notes: "A Guild woman, and never lets anyone forget it.",
      rels: [
        { name: "Maelis", hearts: 4, notes: "Wanted to know how the glass is made rather than what it costs. Orla talked for an hour." },
      ],
    },
    {
      name: "Hesketh", home: "Gordin's Delve", occupation: "Ironmonger", traits: "gruff; generous with advice",
      relations: "forged the village's new plowshares",
      instinct: "to see every tool he sells outlive the hand that bought it",
      notes: "",
      rels: [
        { name: "Brakkos", hearts: 4, notes: "Bends a bar to test it and then pays full price for it. Hesketh likes him for both." },
      ],
    },
    {
      name: "Ysolde", home: "Gordin's Delve", occupation: "Mine-warden", traits: "superstitious; patient",
      relations: "keeps the lower shafts closed to Stonetop folk",
      instinct: "to keep what sleeps in the deep workings sleeping",
      notes: "Trades news of the Ustrina for news of the Wood.",
      rels: [],
    },
    {
      name: "Tamsin", home: "Clan Ardu's Band", occupation: "Horse-trader", traits: "blunt; loyal to a fault",
      relations: "drove the salt-mutton cart down at midwinter",
      instinct: "to keep her clan clear of the raiders' blood-feud",
      notes: "",
      rels: [
        { name: "Coria", hearts: 4, notes: "Believed her at the gate when nobody else would. Tamsin does not forget a thing like that." },
      ],
    },
    {
      name: "Kezia", home: "Clan Ardu's Band", occupation: "Scout", traits: "wary; quiet",
      relations: "watches the Steplands trails for the raiders' riders",
      instinct: "to see them coming first",
      notes: "",
      rels: [],
    },
    {
      name: "Wenna", home: "North Manmarch", occupation: "Drover", traits: "cheerful; owes everyone money",
      relations: "brings cattle up the Manmarch road each autumn",
      instinct: "to sell the herd before anyone counts it",
      notes: "",
      rels: [],
    },
  ];

  // ── Relationship fixtures (hearts + "How they feel, why…" notes) ───────
  // The same 1-5 hearts component renders on three surfaces (module/utils/
  // relationship-hearts.js + relationship-board.js), and each stores the identical shape:
  // `system.relationships` is a map of key → { hearts?, notes?, shown? }, sparse by design.
  //   • character sheet, foot of Details — this PC's regard for the other PCs and for the
  //     steading's people (keyed by ACTOR ID);
  //   • NPC sheet, Relationships tab — how that villager regards each PC (actor id);
  //   • steading sheet, Other Settlements — how Stonetop stands with the eight communities
  //     in module/data/settlements.js (keyed by settlement SLUG, not an id).
  //
  // The macro is standalone and can't import updateRelationship, so buildRelEntry below
  // reproduces its one non-obvious rule: a field is written only once it has actually been
  // SET. That is what keeps the four storage states distinguishable, and the fixtures below
  // deliberately cover all four so both views can be eyeballed against each:
  //   1. rated + note      — the common case, and what the board sorts warmest-first;
  //   2. rated, no note    — the note field renders as its empty placeholder;
  //   3. note, NO rating   — `hasStoredRating` is false, so the board dims the card and
  //                          marks it unrated; padding it with a neutral 3 here would
  //                          fabricate a verdict nobody made;
  //   4. shown: false      — stored and rated, but filtered out of play mode; the row only
  //                          appears under the section's pencil.
  // Ratings are deliberately ASYMMETRIC (Brakkos is short with Pim; Pim worships him), since
  // each side is its own stored entry and nothing reconciles them.
  const buildRelEntry = ({ hearts, notes, shown } = {}) => {
    const entry = {};
    if (Number.isFinite(hearts)) entry.hearts = Math.max(1, Math.min(5, Math.trunc(hearts)));
    if (notes) entry.notes = String(notes);
    if (shown !== undefined) entry.shown = !!shown;
    return entry;
  };

  // "Is this stored entry still exactly what we seeded?" — the test behind every
  // never-clobber-the-GM decision about a settlement standing. Compares the three fields
  // an entry can hold rather than the objects wholesale: what comes back out of the
  // ObjectField is a plain object whose key ORDER is not guaranteed, so a stringify
  // comparison would report a false difference and quietly strand the seed forever.
  const sameRelEntry = (a, b) => {
    if (!a || typeof a !== "object" || !b || typeof b !== "object") return false;
    return a.hearts === b.hearts && (a.notes ?? "") === (b.notes ?? "") && a.shown === b.shown;
  };

  // How each PC regards the rest of the party and a couple of the steading's people, keyed
  // by the PRESET character name. Targets are resolved by name against the created PCs
  // first, then the seeded villagers; an unresolvable name is skipped, so trimming the
  // roster (SKIP_PLAYBOOKS) or a missing steading can't throw. Villager targets get an
  // explicit `shown: true` because that group starts HIDDEN on the character sheet
  // (defaultShown false in _buildRelationshipRows) — without it a rated villager would only
  // show under the pencil, which is what case 4 above is for and not what these want.
  const PC_RELATIONSHIPS = {
    Aerin: [
      { name: "Pim",             hearts: 5, notes: "She has known the boy since he was small enough to hide behind her skirts, and she would still put herself between him and whatever came." },
      { name: "Brakkos",         hearts: 4, notes: "Carried Maeve's water up the hill every morning of the winter and never mentioned it to a soul." },
      { name: "Old Bartholomew", hearts: 3, notes: "The law and her god ask different things of the same tired people. They are unfailingly courteous about it." },
      { name: "Sael",            hearts: 2, notes: "They serve the same light and cannot agree on what it wants. His certainty frightens her more than any darkness has." },
      // Case 3: a written note with no rating at all — the board dims this card and marks it
      // unrated rather than filing it under Neutral.
      { name: "Quill",                      notes: "She cannot make up her mind about the Fox, and she is honest enough to leave the question open rather than guess at it." },
      { name: "Maeve",           hearts: 5, notes: "The steadiest woman in Stonetop, and the one who least believes it of herself." },
      { name: "Bronwen",         hearts: 4, notes: "Knows every secret in the village and has never once traded one for advantage." },
    ],
    Quill: [
      // A deliberately LONG note: the board's card note is an expandable textarea, so this is
      // the row that overflows one line and grows its chevron.
      { name: "Wren",            hearts: 5, notes: "She found him half-frozen on the Maker's Road at the back end of winter and never once asked what he had been doing out there in the dark. He has never worked out how to say what that was worth, so he has settled for being wherever she happens to need him, which she has never asked for either." },
      { name: "Pim",             hearts: 4, notes: "The lad trails after him like a duckling. It is deeply annoying and he would not have it otherwise." },
      // Case 2: rated, no note — the note field shows its "How they feel, why…" placeholder.
      { name: "Maelis",          hearts: 3 },
      { name: "Old Bartholomew", hearts: 2, notes: "The Judge sees a thief before he sees a man, and has never troubled himself to look twice." },
      { name: "Coria",           hearts: 1, notes: "She has had him in the stocks twice and would put him there a third time before breakfast if the mood took her." },
      { name: "Vahid",           hearts: 5, notes: "Keeps a tab, keeps a secret, and keeps the good chair by the fire empty until he turns up." },
      { name: "Tierney",         hearts: 2, notes: "Buys cheap from people who need the coin that week. Quill has watched him do it and remembers." },
    ],
    Brakkos: [
      { name: "Aerin",           hearts: 5, notes: "Steady as a foundation stone. When she says a thing is worth doing he stops arguing and picks it up." },
      { name: "Coria",           hearts: 4, notes: "Drills the militia twice a week and has never asked anyone to stand where she would not stand herself." },
      { name: "Maelis",          hearts: 3, notes: "Reads too much and looks up too little. Somebody will have to be watching her when it matters." },
      { name: "Pim",             hearts: 2, notes: "The boy will get himself killed proving a point and it will be Brakkos who carries him home. He is short with him for that reason and no other." },
      { name: "Quill",           hearts: 2, notes: "Light fingers make a small village poorer, and he has said so to the Fox's face more than once." },
      { name: "Tobin",           hearts: 5, notes: "Took him in when nobody else would have the size of him in their house." },
      { name: "Pell",            hearts: 4, notes: "Went back onto the wall with three fingers gone. Brakkos will not hear a word said against him." },
    ],
    "Old Bartholomew": [
      { name: "Coria",           hearts: 4, notes: "The one other person in Stonetop who understands that a rule kept only when convenient was never a rule." },
      { name: "Aerin",           hearts: 4, notes: "They disagree on nearly everything, and he would still rather have her beside him at a hard meeting than anyone else." },
      { name: "Maelis",          hearts: 2, notes: "She digs where the old folk had the sense to leave the earth alone, and calls it scholarship." },
      { name: "Pim",             hearts: 2, notes: "All heat and no ballast. The boy would burn the village down to have a song made about him." },
      { name: "Quill",           hearts: 1, notes: "A thief is a thief until the day he makes restitution, and that day has not come." },
      { name: "Caradoc",         hearts: 4, notes: "Says what a thing will cost and then charges exactly that. There is no higher praise in the Judge's vocabulary." },
      { name: "Bronwen",         hearts: 2, notes: "Half of what the square believes about him started at her table, and she knows it." },
    ],
    Sael: [
      { name: "Maelis",          hearts: 5, notes: "The only one who asks what the light IS rather than what it can be made to do. He has told her things he has told nobody." },
      { name: "Aerin",           hearts: 4, notes: "She tends her god the way a farmer tends a field. He envies that more than he lets on." },
      // Case 4: rated and stored, but unticked — visible only under the section's pencil, so
      // the play-mode filter has something to hide.
      { name: "Wren",            hearts: 4, notes: "He has not decided what to make of her yet, and would rather not have the whole table reading his working.", shown: false },
      { name: "Brakkos",         hearts: 3, notes: "Good in the dark. Better than he knows, and Sael has not told him so." },
      { name: "Coria",           hearts: 2, notes: "She would keep every lantern inside the wall and call it prudence." },
      { name: "Tovia",           hearts: 4, notes: "First light, warm bread, and not one question about the lantern. Some mornings that is the whole of it." },
      { name: "Rhys",            hearts: 2, notes: "Shut the great gate in his face and left him on the mountain overnight. He is still deciding how to feel about that." },
    ],
    Coria: [
      { name: "Brakkos",         hearts: 5, notes: "When the line broke at the gate, he was the reason it did not stay broken." },
      { name: "Old Bartholomew", hearts: 4, notes: "Slow, stubborn, and right rather more often than she cares to admit." },
      { name: "Aerin",           hearts: 4, notes: "Walks into the worst room in the village and makes it a quieter one. Coria has never managed that trick." },
      { name: "Pim",             hearts: 3, notes: "Wants the boy nowhere near a real fight until he stops looking forward to one." },
      { name: "Quill",           hearts: 2, notes: "Useful, and a liability, and she has not yet settled which he is more of." },
      { name: "Pell",            hearts: 4, notes: "She sent him to that gate. He came back and went on drilling, and she has never once found the words." },
      { name: "Brogan",          hearts: 1, notes: "Rode up the Maker's Road with eight men and called it an escort. She counted them out loud." },
    ],
    Wren: [
      { name: "Quill",           hearts: 4, notes: "Came home half-frozen and made a joke of it, which is how she knew how bad it had been." },
      { name: "Maelis",          hearts: 4, notes: "Asks the right questions about the wrong places, and listens to the answers." },
      { name: "Pim",             hearts: 4, notes: "Wants the border walked with him every time. She has stopped pretending it is a chore." },
      { name: "Coria",           hearts: 3, notes: "Watches the wall and calls that the border. It is half a border and Wren walks the other half." },
      { name: "Sael",            hearts: 2, notes: "Carries fire into places that have done nothing to deserve it." },
      { name: "Ennis",           hearts: 5, notes: "An understanding, and neither of them has said the word aloud. She is in no hurry either." },
      { name: "Yannic",          hearts: 4, notes: "Reads the Wood nearly as well as she does and takes half the care doing it." },
    ],
    Maelis: [
      { name: "Sael",            hearts: 5, notes: "He answers the question she actually asked, which nobody else in this village has managed." },
      { name: "Wren",            hearts: 4, notes: "Will walk her to a ruin, wait outside it, and never once ask what she wanted with the place." },
      { name: "Pim",             hearts: 3, notes: "Carries her packs up the barrow without being asked and then asks a great many questions." },
      { name: "Brakkos",         hearts: 2, notes: "Calls her work 'the reading'. It is not affectionate." },
      { name: "Old Bartholomew", hearts: 1, notes: "He would have her stop asking and he has the standing to make it stick. She has not forgiven the business at the barrow." },
      { name: "Vahid",           hearts: 4, notes: "Every rumour in the Flats passes through his taproom and he remembers all of them in order." },
      { name: "Demetra",         hearts: 3, notes: "Writes back within the season, which is more than the Delve manages, and wants something for it." },
    ],
    Pim: [
      { name: "Brakkos",         hearts: 5, notes: "The biggest, strongest, bravest man Pim has ever seen, and he sparred with him twice without laughing once." },
      { name: "Aerin",           hearts: 5, notes: "The only grown soul in Stonetop who has never once told him to sit down and wait his turn." },
      { name: "Coria",           hearts: 4, notes: "Said he had good feet. It was one word and he has lived off it for a month." },
      { name: "Quill",           hearts: 4, notes: "Knows every roof in the village and has taught him three of them." },
      { name: "Old Bartholomew", hearts: 1, notes: "Told him in front of the whole square that ambition without ballast drowns a village. He has not stopped hearing it since." },
      { name: "Tobin",           hearts: 4, notes: "Leaves the forge fire banked for him and pretends it was an accident." },
      { name: "Gwilm",           hearts: 5, notes: "Told him the whole telling of the Titan Bones and did not once talk down to him." },
    ],
  };

  // How Stonetop stands with the wider world — the steading sheet's own relations table,
  // keyed by the settlement SLUGS in module/data/settlements.js (the roster is static, so
  // these keys are the storage keys; renaming one there orphans the rating). Same four
  // storage states as the PC table: a spread of 5..1, one note-only unrated entry, and one
  // rated row deliberately unticked so the play-mode filter drops it.
  //
  // The steading is the world's SINGLETON and is never deleted, so unlike everything else
  // this macro writes these entries need their own cleanup — see the delete branch, which
  // removes only the ones still holding exactly what was written here.
  const TEST_SETTLEMENT_RELS = {
    "gordins-delve":  { hearts: 5, notes: "Four days west and worth every one of them: near enough every sound tool in the village came up the West Road from the Delve." },
    "barrier-pass":   { hearts: 4, notes: "Closed, stoic, and dependable. The one trade track in the books that has never yet failed to be there." },
    "marshedge":      { hearts: 3, notes: "The richest neighbour and the most interested in what Stonetop has. The trade is good; the Council's attention is not." },
    // Note only, no rating: nobody here knows enough about the Manmarch to have judged it,
    // and the board says so rather than filing it under Neutral.
    "north-manmarch": {            notes: "Hundreds of hamlets under a half-dozen hillfort chiefs, and nobody here can say which of them speaks for the rest." },
    // Rated but unticked — visible under the Other Settlements pencil, dropped in play mode.
    "lygos":          { hearts: 3, notes: "A rare caravan and a great deal of southern paperwork. Kept off the list until somebody here has met a Lygotian twice.", shown: false },
    "ustrina":        { hearts: 2, notes: "Masked, black-robed, and never quite explaining themselves. Their steel is good and their terms are worse." },
    "the-fae":        { hearts: 2, notes: "Fickle powers of wood and fen. A bargain with them is kept exactly as it was struck and never as it was meant." },
    "hillfolk":       { hearts: 1, notes: "Raiders out of the Steplands took the winter stores and left Brennan dead at the gate. Nobody here is ready to hear about the bands that had no part in it." },
  };

  // The settlement SHEETS (type `settlement`, settlement-actor.js): two of the places rated above,
  // from their books' stat blocks, and one band made from Book II's typical Hillfolk block and
  // renamed, the way a GM makes a place the books never named. Only the band carries a standing of
  // its own here; the two named places read theirs from TEST_SETTLEMENT_RELS by slug.
  //
  // Each sheet's Notes tab gets Plans (the settlement's `system.plans`, settlement-plans.js), in
  // the same shape and the same three states as TEST_PLANS: Marshedge has one under way (one
  // requirement still holding a blank) and one just named, the Delve one finished, the band one
  // under way. They go in with the creation data, so they are on a sheet this macro made and leave
  // with it; a sheet the GM already had is skipped whole, plans and all.
  const TEST_SETTLEMENT_SHEETS = [
    {
      book: "marshedge",
      plans: [
        {
          id: "testplancauseway",
          name: "Raise the causeway above the flood line",
          undone: "the eel traps",
          requirements: [
            { text: "You must find/locate/obtain enough brushwood and stone to raise it a full stride", done: true },
            { text: "You'll need the help/support/approval of Stonetop's hands at the autumn low water", done: false },
            { text: "The steading must Pull Together 3 times, each requiring a dry fortnight", done: false },
            { text: "You'll risk ___", done: false },
          ],
        },
        {
          id: "testplanlights",
          name: "Find out what the lights on the fen want",
          undone: "",
          requirements: [],
        },
      ],
    },
    {
      book: "gordins-delve",
      plans: [
        {
          id: "testplanshaft",
          name: "Shore up the flooded lower shaft",
          undone: "the summer's ore",
          requirements: [
            { text: "You must find/locate/obtain a pump that will lift water forty feet", done: true },
            { text: "You'll need the help/support/approval of the Delve's eldest miners", done: true },
            { text: "It'll take days/weeks/months/years", done: true },
          ],
        },
      ],
    },
    {
      template: "hillfolk-band", name: "Clan Ardu's Band",
      standing: { hearts: 4, notes: "The band that had no part in the raid, and came down at midwinter to say so with a cart of salt mutton. Coria believes them." },
      plans: [
        {
          id: "testplanraiders",
          name: "Clear the clan's name of the harvest raid",
          undone: "the move to the winter pastures",
          requirements: [
            { text: "You must learn/know/decipher which band rode under the red banner", done: true },
            { text: "You must travel to Stonetop and speak before the whole village", done: false },
            { text: "You must wait until/for the thaw opens the high passes", done: false },
          ],
        },
      ],
    },
  ];

  // The steading's three debilities, and the one the fixtures mark. Ids out of
  // StonetopSteading's STEADING_DEFAULTS (`attributes.debilities.options`); the full list is
  // here because "is any of them marked?" is the question both the seed and the cleanup ask.
  const TEST_DEBILITIES = ["diminished", "lacking", "malcontent"];
  const TEST_DEBILITY   = "lacking";

  // ── The steading header's hold tray ──────────────────────────────────────────────
  // The row of glyphs beside the steading's title: what Stonetop is still owed, and what it
  // still owes (module/actors/steading/steading-holds.js). It is empty on a quiet steading BY
  // DESIGN, which makes it the one piece of the header a test world never shows by accident —
  // so these fixtures light every chip the seeded season allows.
  //
  // NO SEASON LIGHTS THEM ALL, and that is a property of the tray rather than a gap in the
  // seed: three of the nine are season-locked and two of those locks are mutually exclusive.
  // The weapons want their Surplus in SPRING; the herd's growth is claimed in SUMMER; the
  // herd's feed and winter's second consumption both fall in WINTER. So what is seeded here is
  // season-INDEPENDENT state, and the clock alone decides how much of it shows:
  //     spring  6   the six the tray has always shown, weapons included
  //     summer  6   weapons out, the herd's growth in
  //     autumn  5   both out
  //     winter  7   the widest it ever gets: the herd's feed and winter's debt together
  // The clock is seeded to spring because that is the case the tray shipped with, and only on
  // a world that has never turned a season: a steading mid-campaign keeps its own SEASON. Its
  // YEAR is another matter: the timeline below is three years long, so a clock still in its
  // first or second year is moved on to the third (same season), which is the one way the
  // seeded history can sit in the past rather than run on ahead of the header.
  //
  // TO SEE ANOTHER SEASON'S TRAY, turn the season and RE-RUN THIS MACRO. Three of the held
  // states expire by ceasing to match the clock rather than by being cleared, so the seed made
  // in one season is dead in the next; the re-run re-stamps them onto the season the world is
  // actually in (see the hold block far below, which explains what it will and will not touch).
  const TEST_HOLD_SEASON       = "spring";
  const TEST_HOLD_IMPROVEMENTS = ["inn", "standingWatch", "weaponsOfWar", "herdOfHorses", "wellTrainedMilitia"];

  // The improvements the SEASONS CHANGE WINDOW reads, as opposed to the tray. Every one of them
  // ends in a seasonal "Henceforth…", and none of them earns a glyph — what they do is rewrite a
  // roll or hand over Surplus inside the window, which is why they are a second list rather than
  // more entries in the first.
  //
  // Seeding all nine is the point: it is the only way to see the window do the whole job in one
  // sitting. With these built, running the move gives
  //     spring  Market +1 and Township +Pop+1 to take, Harnessing the Stream's 7+ Surplus, the
  //             weapons' spring bill, and the line saying the aurochs hunt is open
  //     summer  Market and Township again, Raincatching's 7+, the herd's growth, and the
  //             militia's drills with two tactics to lose one of
  //     autumn  a harvest of 1d4 + 1d4 + 1 − 1 (Greater Harvest, the Mill, and the fields
  //             Additional Housing was built on) plus the Market's +1
  //     winter  2d6 for the consumption instead of 1d4 (Township), Population counted a point
  //             lower (Additional Housing), one off the total (Stone Wall), then the herd's feed
  // and the Inn's own +Fortunes roll in all four.
  //
  // A steading this built is not a plausible campaign state — it is nearly every improvement in
  // the book at once. That is deliberate for a fixture, and Expanded Trades, Heroic Reputation
  // and the Palisade are left unbuilt so there is still something to complete by hand.
  const TEST_SEASON_IMPROVEMENTS = [
    "market", "township", "harnessingStream", "raincatching",
    "greaterHarvest", "mill", "additionalHousing", "stoneWall", "aurochsHunting",
  ];

  // The militia is seeded with exactly TWO tactics rather than the all-ticked shape its
  // neighbours get, and the reason is the notice that fires on the way down: "when the militia
  // has trained in 2+ tactics, increase Defenses by 1", so forgetting the SECOND is the loss
  // that changes a number, and the window says so. Five trained would take four summers to
  // reach that moment, since only one tactic can be lost per season marker.
  //
  // Flat requirement indices: 0 is the veteran warrior, 1-5 the five tactics. Archery and
  // Cavalry, and Cavalry is honest here because the fixture builds the Herd of Horses too.
  const TEST_MILITIA_R = [true, true, true, false, false, false];

  // The once-per-season markers the DUE chips read. A chip shows while its step has NOT run
  // this season, so seeding the tray means clearing these for the seeded season. The herd's
  // two are the same markers the Seasons Change window disables its own buttons from.
  const TEST_HOLD_STEPS        = ["innGathering", "standingWatch", "weaponsUpkeep", "advanceHerd", "feedHerd", "militiaDrill"];
  // The window's own markers, cleared for the same reason: a GM who has already run the move
  // once this season would otherwise re-open it to a window of spent buttons. `surplus` and
  // `consumption` are the season's own generation and winter's bill; the four Yields are one
  // marker each, which is what stops a re-open taking any single one of them twice.
  // `winterDebtRolled` is winter's once-a-winter debt roll, and `reminderPosted` the upkeep
  // reminder the window posts once a season: cleared so a re-seeded season shows both again.
  const TEST_SEASON_STEPS      = ["marketYield", "townshipYield", "streamYield", "raincatchingYield", "surplus", "consumption", "winterDebtRolled", "reminderPosted"];

  // What the fixture tops the steading up to, and only ever UP — a stocked steading keeps its
  // own count, on the same rule as the Notes and the settlement standings.
  //
  // Surplus 6 is chosen to make the season's costs payable rather than comfortable: the watch
  // wants 1, the weapons or the militia another, the inn's gathering a third and the herd's
  // winter feed 2, and winter then rolls 2d6 against what is left. A shortfall is likely, which
  // is the point — it is the path that reaches the four consequences and winter's debt.
  //
  // Population +1 is the Market's own gate ("and Population is +1 or better"): at +0 its row
  // renders explaining why it pays nothing, which is worth seeing once but not every run.
  const TEST_HOLD_SURPLUS      = 6;
  const TEST_HOLD_POPULATION   = 1;
  const TEST_HOLD_FORTUNES_SRC = "Sacrifice (Rites of the Land)";
  // Winter's second consumption, the one hold with storage of its own rather than a derivation
  // (see module/actors/steading/winter-debt.js). Stamped for WINTER specifically, whatever the
  // seeded clock says, because winter is the only season it can exist in.
  const TEST_HOLD_WINTER_DEBT  = 3;

  // Formatted rich-text seeded into the steading's Notes tab (the prose-mirror editor
  // bound to flags["stonetop-pwd"].steading.notes, rendered through TextEditor.enrichHTML).
  // Deliberately exercises the full range of blocks the editor produces — headings,
  // bold/italic, an unordered and an ordered list, a blockquote, a rule, a table, an
  // external link and an inline [[/roll]] enricher — so the Notes tab's styling can be
  // eyeballed on a test world. Seeded only when the field is empty (never clobbers notes
  // the GM wrote); the re-run cleanup clears it only while it still matches this exactly.
  const TEST_STEADING_NOTES = `<h2>The State of Stonetop</h2>
<p>A demonstration of <strong>formatted notes</strong> seeded by the test-fixtures macro. Every common block is here so you can see how the Notes tab renders each one. <em>Delete it (or re-run the macro) whenever you're done looking.</em></p>
<h3>Pressing concerns</h3>
<ul>
<li>The raiders out of the high country have grown bolder since the barley failed.</li>
<li>Something is <strong>arming the Hillfolk</strong> — mail and good steel where there should be hide and flint.</li>
<li>The old ford wants shoring up before the spring melt.</li>
</ul>
<h3>What to do first</h3>
<ol>
<li>Double the watch on the Maker's Road.</li>
<li>Send word to Marshedge asking after the strange trade in weapons.</li>
<li>Lay in a surplus against a hard winter.</li>
</ol>
<blockquote>
<p>"A village is only as strong as the folk willing to stand the wall." — Old Bartholomew, the Judge</p>
</blockquote>
<hr>
<p>See also the <a href="https://foundryvtt.com/">Foundry handbook</a> for the play procedures. When the omens are read this season, roll <strong>[[/r 2d6]]</strong> and consult the table below.</p>
<table>
<thead><tr><th>Roll</th><th>The season's turn</th></tr></thead>
<tbody>
<tr><td>10+</td><td>A bountiful season — gain a surplus.</td></tr>
<tr><td>7–9</td><td>Lean but steady — hold what you have.</td></tr>
<tr><td>6-</td><td>Hardship comes — mark a debility.</td></tr>
</tbody>
</table>`;

  // The Notes tab's Plans (Book I p.530, Make a Plan) and content guidelines (p.66, with p.195's
  // Line), stored on the steading flags as `plans` and `contentGuidelines` and read by
  // module/actors/steading/steading-plans.js. Three plans, one per state the card draws:
  //   1. finished: every requirement ticked, so the met count reads bold;
  //   2. under way: two of five ticked, built from the book's prompts with their blanks filled,
  //      one still holding a blank the GM has not named yet, and one stored the way a row typed
  //      AFTER a picked prompt used to be ("___ the next new moon"), which the sheet shows filled;
  //   3. just made: named, with nothing required yet and no "goes undone" line.
  // Each plan's id carries TEST_PLAN_ID_PREFIX, which is how the cleanup tells ours from the
  // table's; a plan the GM wrote has a random id and is never touched. Seeded alongside any plans
  // already there, never over them.
  const TEST_PLAN_ID_PREFIX = "testplan";
  const TEST_PLANS = [
    {
      id: `${TEST_PLAN_ID_PREFIX}ford`,
      name: "Shore up the old ford before the spring melt",
      undone: "the spring ploughing",
      requirements: [
        { text: "You must find/locate/obtain enough seasoned oak for the pilings", done: true },
        { text: "The steading must Pull Together 2 times, each requiring a dry week", done: true },
        { text: "It'll take days/weeks/months/years", done: true },
      ],
    },
    {
      id: `${TEST_PLAN_ID_PREFIX}crossing`,
      name: "Learn who showed the raiders the crossing",
      undone: "the second hay cutting",
      requirements: [
        { text: "You must learn/know/decipher the watch roster for the night of the raid", done: true },
        { text: "You'll need the help/support/approval of Old Bartholomew", done: true },
        { text: "You must travel to the Hillfolk camps past the ridge", done: false },
        { text: "You must wait until/for ___ the next new moon", done: false },
        { text: "You'll risk ___", done: false },
      ],
    },
    {
      id: `${TEST_PLAN_ID_PREFIX}tower`,
      name: "Answer the Singing Tower",
      undone: "",
      requirements: [],
    },
  ];
  // A custom improvement for the same project the Blessed keeps as a plan of their own (the corrupted
  // oak; see "A plan of a character's own" below): the Improvements tab's other way of tracking it, for
  // when the outcome changes the village. Uncategorised, so every category chip shows it, and no grants,
  // so finishing it changes nothing on the steading. One of four requirements ticked. Its slug is fixed,
  // which is how the cleanup finds the definition and its ticks; written beside the table's own.
  const TEST_CUSTOM_IMPROVEMENT_SLUG = "custom-testfixture-cleanse-the-old-oak";
  const TEST_CUSTOM_IMPROVEMENT = {
    slug: TEST_CUSTOM_IMPROVEMENT_SLUG,
    label: "Cleanse the Old Oak",
    category: "",
    flavor: "The oak at the edge of the Steepwood has rotted from the roots up since the thing below woke.",
    sections: [{
      heading: "Requires:",
      items: [
        "Learn what has its roots in the oak's roots",
        "Water from the spring at Danu's shrine",
        "The help of the initiates of Danu",
        "Wait for the first new moon of spring",
      ],
    }],
    effect: "<p>The oak is whole again and the thing below has lost its hold here. The GM says what that means for Stonetop.</p>",
    grants: null,
  };
  const TEST_CUSTOM_IMPROVEMENT_R = [true, false, false, false];
  const TEST_CONTENT_GUIDELINES = {
    excluded: "Harm to children, on camera or off. Sexual violence.",
    veiled:   "Torture: it can happen, but the scene cuts away. Whatever the Crow-Mother does to a body.",
    requests: "Spiders are fine, but please don't describe their legs. Keep the gore in a fight brief.",
    line:     "Most of the table enjoys being asked about the world. Maelis's player would rather not, so ask them about their character instead.",
  };
  // Is the stored guidelines box set still exactly the seed? The seed is the tag, as for the Notes.
  const sameGuidelines = (stored) => !!stored && typeof stored === "object"
    && Object.keys(TEST_CONTENT_GUIDELINES).every(k => (stored[k] ?? "") === TEST_CONTENT_GUIDELINES[k])
    && Object.keys(stored).every(k => k in TEST_CONTENT_GUIDELINES);
  const guidelinesEmpty = (stored) => !stored || typeof stored !== "object"
    || Object.values(stored).every(v => !String(v ?? "").trim());

  // ── A three-year timeline (Spring, Year One to Spring, Year Three) ─────
  // The Timeline (one `timeline` page per track in The Chronicle: Stonetop's own thread and one per
  // character) is otherwise only ever written AS THINGS HAPPEN, so a test world opens on a few rows
  // all dated the moment the macro ran. This lays a campaign's worth of history under it: nine
  // seasons, each kind of row the timeline knows (typed, Seasons Change, level-up, kills, expedition,
  // site visit, death, follower), on every thread at once, so the Vertical and Horizontal layouts, the year
  // headings, the kill chip and the Show filter all have something to sort.
  //
  // THE CLOCK IS MOVED TO MATCH: the hold-tray block raises the steading to Year Three (keeping its
  // season), so the history is behind the header rather than ahead of it. See TEST_TIMELINE_YEARS.
  //
  // THE STORY HANGS TOGETHER with the rest of the fixture: the harvest raid the war-stories answer
  // remembers ("late in the harvest two winters ago"), the barrow that is the first seeded site, the
  // trip home from Blackwater Lake, the Wandering Tower trip still out this spring, the Graveyard's
  // four deaths, and the notes on each character's sheet.
  //
  // THE CHARACTERS' OWN STORY IS PLAYED, NOT BACKDATED: the campaign walk (see "The campaign, played
  // forward" below) stamps the clock to each season while that season's levels, arcana and
  // followers happen, so the system's recorders date those rows themselves.
  //
  // WRITTEN THROUGH THE SYSTEM'S OWN STORE (macroModules.timeline), in turn with the system's own
  // writers, because the system is recording on the same pages while this runs: a level climbed, a
  // follower named, a death. Rows those writes already made carry the same KEY as the seeded one
  // (`levelup:4`, `death:mortal`, `follower:gain:<id>`) and are RE-DATED into the history rather than
  // written twice (for the walk's own rows a no-op, a safety net for a write that landed late). Only
  // a world with no steading, and so no clock to walk, has the rest of a character's rows spread
  // across the nine seasons instead.
  //
  // EVERY ROW THIS WRITES HAS AN ID STARTING TEST_TIMELINE_ID. That is how the re-run takes the
  // history back off Stonetop's thread, which is the world's and is never deleted, while leaving every
  // row the table wrote there; the characters' pages go whole, with the characters.
  const TEST_TIMELINE_YEARS   = 3;
  const TEST_TIMELINE_SEASONS = ["spring", "summer", "autumn", "winter"];
  const TEST_TIMELINE_ID      = "testTimeline";
  // A season of the history by its index: 0 is Spring of Year One, TEST_TIMELINE_LAST is Spring of
  // Year Three, the season the clock is raised into.
  const TEST_TIMELINE_LAST = (TEST_TIMELINE_YEARS - 1) * TEST_TIMELINE_SEASONS.length;
  const timelinePeriod = p => ({
    season: TEST_TIMELINE_SEASONS[p % TEST_TIMELINE_SEASONS.length],
    year:   1 + Math.floor(p / TEST_TIMELINE_SEASONS.length),
  });

  // ── The campaign, played forward ──────────────────────────────────────
  // The roster is not built in one moment and dated afterwards. The system writes a character's
  // rows AS THINGS HAPPEN, stamped with the steading's clock (timeline-record.js#timelineNow), so a
  // character climbed to the top in one go is a character who did everything in one season. So the
  // clock is WALKED: stamped to Spring of Year One while the characters are made, then on through
  // every season of the history, and each season's play (the levels its XP pays for, the arcana
  // found, identified and mastered in it, a follower taken on) happens while the clock sits there.
  // Every row the system records, including ones this macro never names, is then dated by the
  // system itself. The keyed re-date in seedTestTimeline stays behind it as a safety net.
  //
  // THE CLOCK IS PUT BACK EXACTLY AS IT WAS before the hold-tray block reads it, so that block still
  // decides the final season and year by its own rules (and the `finally` at the foot of the macro
  // puts it back if the run dies halfway).
  //
  // WRITTEN AS THE TWO FLAGS, NOT THROUGH recordCurrentSeason: that writer also refreshes the posted
  // weather on every step and appends to `seasonsLog`, the wall-clock record of when each season
  // began, which these nine stamps a few seconds apart would only falsify.

  // Max Level characters still end at the top (the last season's climb tops the XP up), but they get
  // there at a table's shape: the same XP every season against a cost that rises with the level,
  // so the early levels come quickly and the late ones slowly. The XP is pitched so that a
  // character exhausting at TEST_LEVEL_ESTIMATE (playbooks top out in the low-to-mid 20s) has
  // earned it all by the last season; each roster slot earns a little more or less, so the lanes
  // do not step in time.
  const TEST_LEVEL_ESTIMATE = 23;
  const xpToReach   = level => 6 * (level - 1) + (level - 1) * level;
  const seasonXpFor = slot => (xpToReach(TEST_LEVEL_ESTIMATE) / TEST_TIMELINE_LAST) * (0.85 + 0.075 * (slot % 5));
  // The season each character takes on the demonstration follower.
  const followerSeason = slot => 1 + (slot % 4);
  // When each dealt arcanum is found, worked out, and (the first minor) mastered, as seasons of
  // play: always in that order, spread over the history by card and slot.
  const arcanaSchedule = (slot, majors, minors) => [...majors, ...minors].map((slug, i) => {
    const found      = 1 + ((slot + i * 2) % (TEST_TIMELINE_LAST - 1));
    const identified = Math.min(found + 1 + (i % 2), TEST_TIMELINE_LAST);
    const mastered   = slug === minors[0] ? Math.min(identified + 1, TEST_TIMELINE_LAST) : null;
    return { slug, major: i < majors.length, found, identified, mastered };
  });
  // The season the Seeker-style roles flag is written in: once every card it names as held is held
  // (the major found, the "mastered" minor mastered, the "found" minor found). The schedule wraps,
  // so that is not the season the character's first card is found. The "lead" minor is a card heard
  // of rather than held, so the flag does not wait on it.
  const rolesSeason = (plan, majors, minors) => {
    const at   = slug => plan.find(c => c.slug === slug);
    const held = [at(majors[0])?.found, at(minors[0])?.mastered ?? at(minors[0])?.found, at(minors[1])?.found]
      .filter(Number.isFinite);
    return held.length ? Math.max(...held) : (plan[0]?.found ?? null);
  };

  // The clock's two flags, read and written whole (seasons/current-season.js).
  const snapshotClock = steading => ({
    stamp:  steading.getFlag(FLAG_SCOPE, "seasonsCurrent") ?? null,
    picker: steading.getFlag(FLAG_SCOPE, "seasonsCurrentYear") ?? null,
  });
  const stampClock = (steading, p) => {
    const when = timelinePeriod(p);
    return steading.update({
      [`flags.${FLAG_SCOPE}.seasonsCurrent`]:     when,
      [`flags.${FLAG_SCOPE}.seasonsCurrentYear`]: when.year,
    });
  };
  const restoreClock = (steading, snap) => steading.update({
    ...(snap.stamp  != null ? { [`flags.${FLAG_SCOPE}.seasonsCurrent`]: snap.stamp }      : dropKey(`flags.${FLAG_SCOPE}.seasonsCurrent`)),
    ...(snap.picker != null ? { [`flags.${FLAG_SCOPE}.seasonsCurrentYear`]: snap.picker } : dropKey(`flags.${FLAG_SCOPE}.seasonsCurrentYear`)),
  });

  // ── Before play: the history the characters come with ─────────────────
  // What the years are CALLED (seasons/campaign-year.js): the world setting `campaignStartYear`
  // names play's first year, so Year One reads "Year 1247" and Spring of the third year
  // "Spring, Year 1249". Set only on a world that has never named its years (the setting still at
  // 1); a GM who already said what year it is keeps their answer. The years are stored counted from
  // play's first year either way, so nothing below depends on which name they wear.
  const TEST_START_YEAR = 1247;

  // When a seeded row happened. `p` is a season of play (timelinePeriod). `ago` is HISTORY: that
  // many years before the clock's third year, so `ago: 10` is stored year -7 and reads "Year 1239 ·
  // 10 years ago"; with a `season` it is that season of that year, without one it is the timeline's
  // "Season unknown" (yearOnly), which is how most history is remembered. `undated` is the one block
  // with no year at all ("Before the record").
  const timelineWhen = row => {
    if (row.undated) return { season: "", year: 1, yearOnly: false };
    if (row.ago == null) return timelinePeriod(row.p);
    return { season: row.season ?? "", year: TEST_TIMELINE_YEARS - row.ago, yearOnly: !row.season };
  };

  // Stonetop's history before the first spring: every shape the timeline holds before play (no
  // date at all, a season long ago, years with no season, and the year just before play, stored as
  // year 0, which must read as a real year and not as "no year"). The Forest Folk row is the user's
  // own example. The raiders on the ridge lead into the harvest raid of the first autumn.
  const TEST_TIMELINE_HISTORY = [
    { undated: true, title: "The standing stones", place: "Stonetop",
      body: "<p>Raised before anyone kept count. The village grew up around them, and nobody remembers which came first.</p>" },
    { ago: 60, season: "winter", title: "The Long Winter",
      body: "<p>Snow on the high pasture until midsummer. The old folk still count their years from it.</p>" },
    { ago: 18, season: "summer", title: "The mill raised on the Stream", place: "Stonetop" },
    { ago: 10, title: "The Forest Folk vanish", place: "The Wood",
      body: "<p>Their paths through the Wood went quiet in a single season. Nobody saw them go, and nobody has seen them since.</p>" },
    { ago: 3, season: "autumn", title: "Smoke on the high ridge",
      body: "<p>Only smoke, and gone by morning. Nobody thought much of it until the next harvest.</p>" },
  ];

  // A row or two from before play on some of the characters' threads (short slugs), and on the
  // Graveyard's Hafgan (TEST_TIMELINE_GRAVES), so the Across board has history in more than one lane.
  const TEST_TIMELINE_PC_HISTORY = {
    heavy:           [{ ago: 8, title: "Took up the axe", body: "<p>Their father's, notched in the Hillfolk feud.</p>" }],
    ranger:          [{ ago: 10, season: "autumn", title: "Last to see the Forest Folk", place: "The Wood" }],
    "would-be-hero": [{ ago: 15, season: "spring", title: "Born the spring the river flooded" }],
    blessed:         [{ ago: 9, title: "Went to the herbwife as a child" }],
  };

  // ── The Ages: named runs of years over the timeline ───────────────────
  // Laid over the history above as bands along the timeline's foot (timeline/timeline-ages.js), each
  // dated like a history row: `ago` years before the clock's third year (timelineWhen), or `p`, a
  // season of play (only its year counts). `to` left out is an Age still going. Chosen so every
  // shape the strip draws has an example:
  //   • NOTHING WRITTEN IN THEM AT ALL: the Giants and the Ice, back to back, five hundred to a
  //     hundred and twenty years ago. The timeline opens their first and last years as bare years
  //     (timeline-view.js#withAgeMarks) so the bands have somewhere to lie.
  //   • STARTING ON A WRITTEN YEAR AND ENDING ON A BARE ONE: the Long Winters (the Long Winter row)
  //     and the Quiet Years (the mill raised on the Stream).
  //   • ONE INSIDE ANOTHER: the Hollow Wood (the Forest Folk vanishing to the axe taken up), inside
  //     the Quiet Years, so the strip takes a second row.
  //   • ACROSS THE START OF PLAY: the Ridge War, from the smoke on the ridge to the hungry winter,
  //     overlapping the Founding.
  //   • STILL GOING: the Founding, from the first spring on.
  // The Ice wears a colour the GM picked by hand; every other takes the world's colour walk
  // (timeline-ages.js#nextAgeColour), which only moves on, so a re-run never repeats a colour.
  // EVERY ID STARTS TEST_AGE_ID: that is how a re-run and the cleanup take the seeded Ages off the
  // world's list and leave the GM's own.
  const TEST_AGE_ID = "testAge";
  const TEST_TIMELINE_AGES = [
    { id: "giants",  name: "The Reign of the Giants", from: { ago: 500 }, to: { ago: 301 } },
    { id: "ice",     name: "The Age of Ice",          from: { ago: 300 }, to: { ago: 120 }, colour: "#295a8c" },
    { id: "winters", name: "The Long Winters",        from: { ago: 60 },  to: { ago: 40 } },
    { id: "quiet",   name: "The Quiet Years",         from: { ago: 18 },  to: { ago: 4 } },
    { id: "hollow",  name: "The Hollow Wood",         from: { ago: 10 },  to: { ago: 8 } },
    { id: "ridge",   name: "The Ridge War",           from: { ago: 3 },   to: { p: 3 } },
    { id: "founding", name: "The Founding",           from: { p: 0 } },
  ];
  // An Age's year, stored: `ago` back from the clock's third year, or the year of season `p`.
  const ageYear = at => (at.ago != null ? TEST_TIMELINE_YEARS - at.ago : timelinePeriod(at.p).year);

  // Stonetop's own thread. `turned` is every Seasons Change, worded by the system's own
  // seasonEntryBody, which the timeline prints in that season's HEADING rather than as a card.
  // `roll` is how its +Fortunes roll went (a TIER: "success" 10+, "partial" 7-9, "failure" 6-),
  // matching its gains: two on a 10+, one on a 7-9, none on a 6-. `shortfall` is the season's second
  // line, as the system writes one when the stores run out or a harvest fails
  // (timeline-season-entry.js#noteSeasonShortfall): the raid autumn's failed harvest, and the
  // Elder's winter, whose consequence was the Important NPC who died and whose Disaster, at Fortunes
  // −1 already, cost a Population (a debility would have to be marked on the sheet, and the one the
  // fixture marks is the raid's, below). Every character's thread prints these notes over its own
  // seasons.
  //
  // `milestones` are the rows Stonetop's own recorders write (user, 2026-10-10), keyed as they key
  // them so a live one in that season is the same row: three of the improvements the hold tray seeds,
  // built over the history (the Inn the first summer, the Stone Wall after the raid, the Greater
  // Harvest the year of the best harvest); the raid's Disaster, whose cost is the debility the fixture
  // marks (TEST_DEBILITY); the Crow-Mother's first grim portent, which her seeded card has ticked; and
  // the Hillfolk Raiders' doom, the raid itself, on the throwaway threat whose doom is ticked.
  // The
  // first is session zero's Let Spring Burst Forth, which records Spring of Year One the same way
  // (gains, and the GM's hook as its note). `gains` are SEASONAL_GAINS names
  // (dialogs/spring-burst-data.js) and agree with the story: none in the raid autumn, two in the
  // best harvest, and a bounty's Surplus counted in its season's change. So the headings differ:
  // no gains, one, two; Surplus up, down and unmoved; and one `title` a GM rewrote, which is the
  // one case where the heading prints a title under the season's name.
  // `rows` are what the table would have typed there.
  const TEST_TIMELINE_STEADING = {
    turned: [
      { p: 0, surplus:  0, gains: ["Interesting news"], roll: "partial",
        notes: "A hawk took a crow over the standing stones at the thaw. Someone has half a map to the old barrow." },
      { p: 1, surplus:  1, gains: ["Tor's blessing"], roll: "partial",
        notes: "The barley came up thick and the herds fattened on the high pasture." },
      { p: 2, surplus: -1, gains: [], roll: "failure",
        notes: "Half the harvest was in before the raid. The rest was trampled.",
        shortfall: { harvest: true } },
      { p: 3, surplus: -1, gains: ["Valuable insight"], roll: "partial",
        notes: "A hungry winter. The well froze to the bottom, and nobody starved.\nThe raider we kept talked, come midwinter: they came for the barrow, not the barley." },
      { p: 4, surplus:  1, gains: ["Trade opportunity"], roll: "partial",
        notes: "Seed corn traded up from Marshedge, and the fields went in on time." },
      { p: 5, surplus:  1, gains: ["Interesting news", "Unexpected bounty"], roll: "success",
        notes: "A Steplands trader with word of standing stones at Blackwater Lake, and salt to pay for his keep." },
      { p: 6, surplus:  2, gains: ["Tor's blessing", "Unexpected bounty"], roll: "success",
        notes: "The best harvest anyone remembers, and the expedition home before the frosts." },
      { p: 7, surplus:  0, gains: [], roll: "failure", title: "The Elder's winter",
        notes: "Hafgan the Elder died in the deep of it.",
        shortfall: { winter: "npc", disaster: "population" } },
      { p: 8, surplus:  1, gains: ["Population boom"], roll: "partial",
        notes: "The thaw, and singing from out on the Flats. Two Hillfolk families came down to settle by the mill." },
    ],
    milestones: {
      improvements: [{ p: 1, slug: "inn", label: "Inn" }, { p: 3, slug: "stoneWall", label: "Stone Wall" }, { p: 6, slug: "greaterHarvest", label: "Greater Harvest" }],
      // Raised the first spring, and lost the Elder's winter for want of its upkeep. Not one the hold
      // tray seeds, so the sheet agrees: it is not standing.
      lost: [{ built: 0, lost: 7, slug: "palisade", label: "Palisade" }],
      disaster: { p: 2, cause: "the raid" },
      portent: { p: 4, threat: "The Crow-Mother", index: 0 },
      // The throwaway fourth threat, whose doom IS the harvest raid.
      doom: { p: 2, threat: "The Hillfolk Raiders" },
    },
    rows: [
      { p: 0, title: "The first spring", place: "Stonetop",
        body: "<p>The thaw came late. The village named the ones who would go beyond the stones when going was needed.</p>" },
      { p: 2, title: "Raiders at the harvest", place: "Stonetop",
        body: "<p>Down out of the high country in the grey hour before dawn, with the last of the barley barely in. The fighting did not stop until the sun was well up.</p>" },
      { p: 3, title: "The longest night", place: "Stonetop",
        body: "<p>The elders kept the longhouse fire lit until dawn, and the whole village slept around it.</p>" },
      { p: 5, title: "Midsummer at the shrine",
        body: "<p>Aerin walked the miller's boy up to the shrine, as promised. Half the village followed.</p>" },
      { p: 7, title: "Hafgan laid under the cairn", place: "Stonetop",
        body: "<p>The Judge before Bartholomew made his last ruling and stepped through the Last Door. They buried him facing the road.</p>" },
      { p: 8, title: "The tower sings again", place: "The Flats",
        body: "<p>Three nights of singing from out on the Flats. A party set out on the third day of the thaw and is not home yet.</p>" },
    ],
  };

  // Each living character's own rows, keyed by the SHORT playbook slug like PRESET and TEST_PC_NOTES
  // (and written to agree with those notes). Three each, in different seasons, so the Horizontal layout's
  // lanes are not all stepping in time.
  const TEST_TIMELINE_PC_ROWS = {
    blessed: [
      { p: 1, title: "Took up the rites", body: "<p>The old herbwife taught them. A season's labour owed for it.</p>" },
      { p: 5, title: "Walked the miller's boy to the shrine", place: "The shrine" },
      { p: 8, title: "Paid the herbwife her season" },
    ],
    fox: [
      { p: 0, title: "Half a map to the barrow", body: "<p>Copied by candlelight until the candle guttered.</p>" },
      { p: 2, title: "Came out of the raid with the captain's purse" },
      { p: 7, title: "Cased the reeve's strongbox", body: "<p>Not yet.</p>" },
    ],
    heavy: [
      { p: 2, title: "Broke the axe on the raider captain's shield", place: "Stonetop" },
      { p: 3, title: "Three days at the smith's bellows", body: "<p>For the favour of the re-hafting.</p>" },
      { p: 6, title: "Carried Yannic over the last ford" },
    ],
    judge: [
      { p: 1, title: "Heard the boundary-stone dispute", place: "The north field" },
      { p: 7, title: "Took up Hafgan's chain of office" },
      { p: 8, title: "Let Coria's watch scheme stand a season", body: "<p>Wisdom or overreach. A season will say which.</p>" },
    ],
    lightbearer: [
      { p: 0, title: "Lit Helior's flame on the hill", place: "Stonetop" },
      { p: 4, title: "Carried the lantern into the barrow" },
      { p: 7, title: "Traded for lamp oil", place: "Marshedge" },
    ],
    marshal: [
      { p: 2, title: "Held the wall at the harvest raid", place: "Stonetop" },
      { p: 3, title: "Doubled the watch on the Maker's Road" },
      { p: 5, title: "Drilled the militia twice a week, not once" },
    ],
    ranger: [
      { p: 1, title: "The bees swarmed early", body: "<p>A warm, hungry summer coming.</p>" },
      { p: 4, title: "Fresh sign by the old ford", body: "<p>Something large. Not a bear.</p>" },
      { p: 6, title: "Read the weather home before the frosts" },
    ],
    seeker: [
      { p: 4, title: "Rubbed the glyphs from the barrow lintel" },
      { p: 6, title: "A rubbing from the stones at the lake", place: "Blackwater Lake" },
      { p: 8, title: "A dialect, not a cipher", body: "<p>Probably.</p>" },
    ],
    "would-be-hero": [
      { p: 0, title: "Swore to win a name" },
      { p: 2, title: "Stood in the line at the raid, and stayed standing", place: "Stonetop" },
      { p: 5, title: "Asked Brakkos to spar", body: "<p>Did not cry. Much.</p>" },
    ],
  };

  // The Graveyard, keyed by GRAVEYARD's names: one row from life, and the season each one died in
  // (and, for three of them, came back in, as GRAVEYARD's `fate` says).
  const TEST_TIMELINE_GRAVES = {
    "Duvin Ash-Hand":   { died: 6, row: { p: 2, title: "Held the ford in the harvest raid" },
                          kills: { 2: ["Hillfolk raider", "Hillfolk raider"], 6: ["Crinwin"] } },
    "Nesta Fell":       { died: 3, row: { p: 1, title: "Carried word across the gorge bridge" } },
    "Emrys Tal":        { died: 4, row: { p: 2, title: "Heard a name in the smoke after the raid" } },
    "Hafgan the Elder": { died: 7, row: { p: 0, title: "Opened the spring moot", place: "Stonetop" },
                          history: [{ ago: 31, title: "Made Judge", place: "Stonetop" }] },
  };

  // The trip that is HOME (TEST_EXPEDITIONS by title): set out in the second summer, back in the
  // autumn. The one still out has no row yet, which is what a trip that is still out looks like.
  const TEST_TIMELINE_TRIPS = {
    "North to Blackwater Lake": { setOut: 5, home: 6, place: "Blackwater Lake", triumphant: true },
  };
  // The first seeded site, visited in the second spring by three of the party (short slugs).
  const TEST_TIMELINE_SITE = { name: "The Barrow Beneath the Black Water", p: 4, party: ["seeker", "lightbearer", "fox"] };

  // Kills: everyone in the harvest raid, half the party on the way to the lake, and one more fight
  // of their own, varied by roster slot so the totals differ.
  const timelineKillsFor = slot => {
    const kills = { 2: Array(1 + (slot % 3)).fill("Hillfolk raider") };
    if (slot % 2 === 0) kills[6] = ["Fen wolf"];
    // Can land on the lake season, and then joins that row rather than replacing it.
    const own = 3 + (slot % 5);
    kills[own] = [...(kills[own] ?? []), ...(slot % 3 === 0 ? ["Crinwin"] : ["Bandit", "Bandit"])];
    return kills;
  };

  /**
   * Write one track's seeded rows, through the system's store, in one write.
   *
   * `rows` are complete entries in reading order (season/year included). A row whose `key` is
   * already on the page (a live milestone) is patched with the fields in its `refresh` rather than
   * added again. With `spread`, every other system-written row on the page that the seed does not
   * name is re-dated to the period `spread(entry, k)` answers.
   */
  const seedTimelineTrack = async (tl, track, rows, { spread = null } = {}) => {
    if (!track) return null;
    const seededKeys = new Set(rows.map(r => r.key).filter(Boolean));
    // A build from before shortfall notes has no such rows to tell apart.
    const isShortfall = e => tl.isShortfallRow?.(e) ?? false;
    const makeId = () => `${TEST_TIMELINE_ID}${foundry.utils.randomID(8)}`;
    const now = Date.now();
    const done = await tl.mutateTrack(track, (stored) => {
      let entries = tl.readEntries(stored);
      let moved = false;
      rows.forEach((row, i) => {
        // A Seasons Change the table really recorded for this season stands in for ours. Summary for
        // summary only: a shortfall note is the season's second line, matched by its key below.
        const shortfall = row.source === "season" && isShortfall(row);
        if (row.source === "season" && !shortfall && entries.some(e => e.source === "season" && !isShortfall(e)
          && e.season === row.season && e.year === row.year)) return;
        const { refresh = [], ...fields } = row;
        const result = tl.upsertByKey(entries, { createdAt: now + i, authorId: game.user.id, ...fields }, { refresh, makeId });
        entries = result.entries;
        moved ||= Boolean(result.added || result.changed);
      });
      if (spread) {
        entries
          .filter(e => e.source !== "hand" && !seededKeys.has(e.key) && !e.id.startsWith(TEST_TIMELINE_ID))
          .forEach((e, k) => {
            const result = tl.patchEntry(entries, e.id, timelinePeriod(spread(e, k)));
            entries = result.entries;
            moved ||= Boolean(result.changed);
          });
      }
      return { entries, changed: moved || null };
    }, { create: true });
    return done?.page ?? tl.findTrackPage(track.trackId);
  };

  /**
   * Take every seeded row back off Stonetop's thread, and only those (by TEST_TIMELINE_ID). Run by
   * the cleanup and again before every seed, so a world whose test characters were deleted by hand
   * (which skips the cleanup) still never gets the steading's history twice.
   */
  const clearTestTimelineRows = async (tl, steading) => {
    const track = steading ? tl.trackForActor(steading) : null;
    if (!track) return 0;
    const done = await tl.mutateTrack(track, (stored) => {
      let entries = tl.readEntries(stored);
      const ours = entries.filter(e => e.id.startsWith(TEST_TIMELINE_ID));
      for (const e of ours) entries = tl.removeEntry(entries, e.id).entries;
      return { entries, removed: ours.length ? ours : null };
    });
    return done?.moved?.length ?? 0;
  };

  /**
   * Take the seeded Ages off the world's list, and only those (by TEST_AGE_ID): the GM's own stay.
   * Run by the cleanup and again before every seed. Answers how many went; 0 on a build without
   * Ages, whose setting is not registered.
   */
  const clearTestAges = async (tl) => {
    if (!tl?.normalizeAges) return 0;
    try {
      const ages = tl.normalizeAges(game.settings.get(FLAG_SCOPE, "timelineAges"));
      const kept = ages.filter(age => !age.id.startsWith(TEST_AGE_ID));
      if (kept.length === ages.length) return 0;
      await game.settings.set(FLAG_SCOPE, "timelineAges", tl.agesToStored(kept));
      return ages.length - kept.length;
    } catch { return 0; }
  };

  /**
   * Name the test Ages (TEST_TIMELINE_AGES) beside whatever Ages the GM already has. Colours come off
   * the world's own walk, which is moved on and stored, exactly as the Ages window's Add does.
   * Answers how many were named; 0 on a build without Ages.
   */
  const seedTestAges = async (tl) => {
    if (!tl?.nextAgeColour) return 0;
    try {
      await clearTestAges(tl);
      const theirs = tl.normalizeAges(game.settings.get(FLAG_SCOPE, "timelineAges"));
      let seq = Number(game.settings.get(FLAG_SCOPE, "timelineAgeColourSeq")) || 0;
      const inUse = theirs.map(age => age.colour);
      const ours = TEST_TIMELINE_AGES.map(age => {
        let colour = age.colour;
        if (!colour) {
          const next = tl.nextAgeColour({ seq, inUse });
          colour = next.hex;
          seq = next.seq;
        }
        inUse.push(colour);
        return {
          id: `${TEST_AGE_ID}-${age.id}`, name: age.name, colour,
          from: ageYear(age.from), to: age.to ? ageYear(age.to) : null,
        };
      });
      await game.settings.set(FLAG_SCOPE, "timelineAges", tl.agesToStored([...theirs, ...ours]));
      await game.settings.set(FLAG_SCOPE, "timelineAgeColourSeq", seq);
      return ours.length;
    } catch (err) {
      console.warn("[TEST] Could not name the test Ages.", err);
      return 0;
    }
  };

  /**
   * The whole history: Stonetop's thread, every living character's, and the Graveyard's. Answers
   * how many tracks were written, or 0 when the system has no timeline to hand the macro.
   */
  const seedTestTimeline = async ({ steading, pcs, pcSlugs, graves, trips, sitePages, progression = null }) => {
    const tl = await game.stonetop?.macroModules?.timeline?.();
    if (!tl) {
      ui.notifications.warn("[TEST] This system build hands the macro no timeline, so no history was seeded.");
      return 0;
    }
    const at = (p, row) => ({ ...timelinePeriod(p), ...row });
    // A live milestone the run already recorded is re-dated onto the history rather than doubled.
    // Declared before seedDeeds, which spreads it.
    const redate = { refresh: ["season", "year"] };
    // A typed row, dated by its `p`, or by `ago`/`undated` for history (timelineWhen).
    const typed = (row, key) => ({
      ...timelineWhen(row), source: "hand", key, title: row.title, place: row.place ?? "", body: row.body ?? "",
    });
    const killRows = (kills, tag) => Object.entries(kills)
      .map(([p, foes]) => at(Number(p), { source: "kills", key: `test:kills:${tag}:${p}`, title: "", foes }));
    // A season's shortfall note, worded by the system's own builders (the macro API) and keyed as the
    // system keys it, so a live shortfall in that season appends to it rather than adding a second.
    // None on a build from before shortfall notes.
    const shortfallRow = t => {
      if (!t.shortfall || !tl.seasonShortfallKey || !tl.shortfallLine) return null;
      const { season, year } = timelinePeriod(t.p);
      const lines = t.shortfall.harvest
        ? ["No Surplus from it. Fortunes to +0."]
        : [
          tl.shortfallLine(t.shortfall.winter, { fortunes: -1, population: null, disaster: !!t.shortfall.disaster }),
          ...(t.shortfall.disaster ? [tl.disasterPickLine(DISASTER_PICKS[t.shortfall.disaster])] : []),
        ];
      return at(t.p, {
        source: "season", key: tl.seasonShortfallKey(season, year),
        title: t.shortfall.harvest ? "The harvest failed" : tl.WINTER_SHORTFALL_TITLE,
        body: lines.map(tl.shortfallParagraph).join(""),
      });
    };
    const DISASTER_PICKS = { population: { id: "population", label: "Folks start to leave" } };
    // Stonetop's own milestones (TEST_TIMELINE_STEADING.milestones), titled by the system's strings.
    const fmt = (key, data) => game.i18n.format(`stonetop.timeline.milestone.${key}`, data);
    const stampOf = p => { const { season, year } = timelinePeriod(p); return `${year}:${season}`; };
    const steadingMilestoneRows = () => {
      const m = TEST_TIMELINE_STEADING.milestones;
      const rows = m.improvements.map(i => at(i.p, {
        source: "improvement", key: `improvement:${i.slug}:built:${stampOf(i.p)}`, title: fmt("improvementBuilt", { name: i.label }),
      }));
      for (const i of m.lost) {
        rows.push(at(i.built, { source: "improvement", key: `improvement:${i.slug}:built:${stampOf(i.built)}`, title: fmt("improvementBuilt", { name: i.label }) }));
        rows.push(at(i.lost, { source: "improvement", key: `improvement:${i.slug}:lost:${stampOf(i.lost)}`, title: fmt("improvementLost", { name: i.label }) }));
      }
      const debility = TEST_DEBILITY.charAt(0).toUpperCase() + TEST_DEBILITY.slice(1);
      rows.push(at(m.disaster.p, {
        source: "disaster", key: `disaster:${stampOf(m.disaster.p)}:${TEST_DEBILITY}`,
        title: fmt("disasterPicked", { cost: `marked ${debility}` }), body: `<p>Brought on by ${m.disaster.cause}.</p>`,
      }));
      const threatPage = name => game.journal.contents.flatMap(j => j.pages?.contents ?? [])
        .find(page => page.type === "threat" && page.name === name);
      const doomed = threatPage(m.doom.threat);
      if (doomed?.system?.impendingDoom?.done) {
        rows.push(at(m.doom.p, {
          source: "threat", key: `threat:${doomed.id}:doom`,
          title: fmt("doomCame", { name: doomed.name }), body: `<p>${doomed.system.impendingDoom.text}</p>`,
        }));
      }
      const threat = threatPage(m.portent.threat);
      const portent = threat?.system?.grimPortents?.[m.portent.index];
      if (threat && portent?.done) {
        rows.push(at(m.portent.p, {
          source: "threat", key: `threat:${threat.id}:portent:${m.portent.index}`,
          title: fmt("portentCame", { name: threat.name }), body: `<p>${portent.text}</p>`,
        }));
      }
      return rows;
    };
    // Every deed, pick and Consequence the system now records, MADE on the characters through their
    // own writers (so the sheets agree with the history) and answered as rows by actor id, keyed as
    // the live recorders key them: a run that already recorded one re-dates it rather than doubling it.
    const deedRows = new Map();
    const addDeed = (actor, row) => deedRows.set(actor.id, [...(deedRows.get(actor.id) ?? []), row]);
    const seedDeeds = async () => {
      const bySlug = slug => pcs.find(a => pcSlugs.get(a.id) === slug);
      // Pim: "Would-be" crossed off and the destiny fulfilled, on the Max Level path only. A 1st-level
      // Pim keeps both ahead of them, which is the other half worth seeing.
      const pim = bySlug("would-be-hero");
      if (pim && maxLevel) {
        await pim.setFlag(FLAG_SCOPE, "wbhBecameHero", true);
        addDeed(pim, at(6, { source: "deed", key: "deed:hero", title: fmt("becameHero", {}), ...redate }));
        const bg = pim.getFlag(FLAG_SCOPE, "background");
        if (bg?.selected === "destined") {
          await pim.update({ [`flags.${FLAG_SCOPE}.background.setupResources.destiny-fulfilled`]: 1 });
          addDeed(pim, at(8, { source: "deed", key: "deed:destiny", title: fmt("destinyFulfilled", {}), ...redate }));
        }
      }
      // The Judge: the brands seedCondemned laid, and two witnessed oaths, the second broken.
      const judge = bySlug("judge");
      const typedJudge = judge?.typedActor;
      if (typedJudge) {
        (judge.getFlag(FLAG_SCOPE, "condemned") ?? []).forEach((row, n) => {
          if (row?.id && row.name) addDeed(judge, at(2 + 2 * (n % 3), {
            source: "deed", key: `condemn:${row.id}`, title: fmt("condemned", { name: row.name }), body: row.note ?? "", ...redate,
          }));
        });
        const kept = await typedJudge.witnessOath?.({ name: "Brakkos", note: "To keep a watch on the ford until the harvest is in." });
        const broken = await typedJudge.witnessOath?.({ name: "Quill", note: "To make the village whole by the thaw." });
        if (broken?.id) await typedJudge.setOathBroken(broken.id, true);
        if (kept?.id) addDeed(judge, at(3, { source: "deed", key: `oath:${kept.id}`, title: fmt("oathWitnessed", { name: kept.name }), body: kept.note, ...redate }));
        if (broken?.id) {
          addDeed(judge, at(5, { source: "deed", key: `oath:${broken.id}`, title: fmt("oathWitnessed", { name: broken.name }), body: broken.note, ...redate }));
          addDeed(judge, at(7, { source: "deed", key: `oath:${broken.id}:broken`, title: fmt("oathBroken", { name: broken.name }), ...redate }));
        }
      }
      // One arcanum's Consequence marked: the first owned card, on any character, whose back prints
      // a Consequences section.
      if (tl.consequenceBoxRange) {
        let marked = false;
        for (const actor of pcs) {
          const typed = actor.typedActor;
          for (const slug of actor.getFlag(FLAG_SCOPE, "arcana")?.owned ?? []) {
            const card = await typed?.getArcanum?.(slug);
            const back = card?.back?.description ?? "";
            const range = tl.consequenceBoxRange(back);
            if (!range) continue;
            await typed.setArcanumBoxChecked(slug, "back", range.from, true);
            addDeed(actor, at(5, {
              source: "arcana", key: `arcana:${slug}:consequence:${range.from}`,
              title: fmt("arcanaConsequence", { name: card.front?.title || slug }), body: tl.consequenceBoxLabel(back, range.from), ...redate,
            }));
            marked = true;
            break;
          }
          if (marked) break;
        }
        if (!marked) console.log("[TEST] No character holds an arcanum with Consequences, so none was marked.");
      }
      // The Graveyard: each story pick the insert's answers made (the insert's own names), and the
      // Thrall's task, done. The pick rows land in the season they died, as the deaths do.
      for (const actor of graves) {
        const fate = GRAVEYARD.find(g => g.name === actor.name)?.fate;
        const died = TEST_TIMELINE_GRAVES[actor.name]?.died;
        if (!fate || fate === "dead" || died == null) continue;
        const typed = actor.typedActor;
        for (const section of tl.POST_DEATH_STORY_SECTIONS ?? []) {
          for (const option of (await typed?.sectionOptions?.(section)) ?? []) {
            if (!option.marked) continue;
            addDeed(actor, at(died, {
              source: "death", key: `postdeath:${fate}:${section}:${option.slug}`, ...redate,
              title: fmt("postDeathPicked", { section: game.i18n.localize(`stonetop.timeline.postDeathSection.${section}`), option: option.label }),
            }));
          }
        }
        if (fate === "thrall" && tl.masterTaskKey) {
          const task = "Bring the bell of the drowned chapel up out of the Lygos.";
          addDeed(actor, at(died, {
            source: "death", key: tl.masterTaskKey("thrall", task),
            title: fmt("masterTaskDone", {}), body: task, ...redate,
          }));
        }
      }
    };
    await seedDeeds();

    // A character's own: the treasure the first one has worked out whole, and the minor arcanum the
    // Seeker begins play with mastered. Keyed as the live recorders key them, and re-dated onto the
    // history if the run already recorded them.
    const characterMilestoneRows = (actor, slot) => {
      const rows = [];
      const known = actor.items.find(i => i.system?.identifyState === "known");
      if (known) {
        rows.push(at(2 + (slot % 3), {
          source: "treasure", key: `artifact:${known.id}:known`, title: fmt("artifactIdentified", { name: known.name }), ...redate,
        }));
      }
      const mastered = "arc-test-scroll-case";
      if ((actor.getFlag(FLAG_SCOPE, "arcana")?.owned ?? []).includes(mastered)) {
        const card = game.items.find(i => i.flags?.stonetop?.slug === mastered);
        const name = card?.flags?.stonetop?.front?.title || card?.name || mastered;
        rows.push(at(3, { source: "arcana", key: `arcana:${mastered}:unlocked`, title: fmt("arcanaUnlocked", { name }), ...redate }));
      }
      return rows;
    };
    const byPeriod = list => list.sort((a, b) => (a.year - b.year)
      || (TEST_TIMELINE_SEASONS.indexOf(a.season) - TEST_TIMELINE_SEASONS.indexOf(b.season)));
    const level = n => game.i18n.format("stonetop.timeline.milestone.levelup", { level: n });

    // Who went where, worked out once and put on every thread it touches.
    const trip = trips.find(t => TEST_TIMELINE_TRIPS[t.title]);
    const tripSeed = trip ? TEST_TIMELINE_TRIPS[trip.title] : null;
    const tripRow = trip ? at(tripSeed.home, tl.expeditionMilestone({
      tripId: trip.id, label: trip.title, place: tripSeed.place, triumphant: tripSeed.triumphant,
      setOut: timelinePeriod(tripSeed.setOut), partyNames: pcs.map(a => a.name),
    })) : null;
    const sitePage = (sitePages ?? []).find(p => p.name === TEST_TIMELINE_SITE.name);
    const siteWhen = timelinePeriod(TEST_TIMELINE_SITE.p);
    const siteParty = new Set(pcs.filter(a => TEST_TIMELINE_SITE.party.includes(pcSlugs.get(a.id))).map(a => a.id));
    const siteRow = sitePage ? tl.siteVisitMilestone(sitePage, siteWhen) : null;
    // The card's "Visited …" line reads the page, not the timeline.
    if (sitePage) await sitePage.setFlag(FLAG_SCOPE, tl.SITE_VISITS_FLAG, [siteWhen]);

    let tracks = 0;
    const steadingTrack = steading ? tl.trackForActor(steading) : null;
    if (steadingTrack) {
      const rows = [
        ...TEST_TIMELINE_STEADING.turned.map(t => at(t.p, {
          source: "season", key: `test:season:${t.p}`, title: t.title ?? tl.seasonLabel(timelinePeriod(t.p).season),
          body: tl.seasonEntryBody({ gainNames: t.gains, surplusChange: t.surplus, notes: t.notes, fortunesTier: t.roll }),
        })),
        ...TEST_TIMELINE_STEADING.turned.flatMap(t => shortfallRow(t) ?? []),
        ...steadingMilestoneRows(),
        ...TEST_TIMELINE_HISTORY.map((r, n) => typed(r, `test:history:${n}`)),
        ...TEST_TIMELINE_STEADING.rows.map((r, n) => typed(r, `test:steading:${n}`)),
        ...(tripRow ? [tripRow] : []),
        ...(siteRow ? [siteRow] : []),
      ];
      await clearTestTimelineRows(tl, steading);
      if (await seedTimelineTrack(tl, steadingTrack, byPeriod(rows))) tracks++;
    }

    const markPage = async page => {
      if (page && !page.getFlag(FLAG_SCOPE, TEST_FLAG)) await page.setFlag(FLAG_SCOPE, TEST_FLAG, true);
    };
    const followerRows = (actor, p) => Object.entries(actor.getFlag(FLAG_SCOPE, "customFollowers") ?? {})
      .filter(([, card]) => card?.name)
      .map(([id, card]) => at(p, {
        source: "follower", key: `follower:gain:${id}`, ...redate,
        title: game.i18n.format("stonetop.timeline.milestone.followerGained", { name: card.name }),
      }));

    for (const [slot, actor] of pcs.entries()) {
      const slug = pcSlugs.get(actor.id);
      // Each level in the season the campaign walk climbed it (progression.levelAt), where the
      // system has already recorded it; the row is seeded only in case a write landed late. A
      // level the walk has no record of (a build that could not walk) is spread evenly over the
      // eight seasons after the first. A 1st-level character simply has none.
      const top = Math.trunc(Number(actor.system?.attributes?.level?.value) || 1);
      const climbed = progression?.levelAt?.get(actor.id);
      const levels = [];
      for (let n = 2; n <= top; n++) {
        const p = climbed?.get(n) ?? (1 + Math.floor((n - 2) * (TEST_TIMELINE_LAST - 1) / Math.max(1, top - 2)));
        levels.push(at(p, { source: "levelup", key: `levelup:${n}`, title: level(n), ...redate }));
      }
      const rows = [
        ...(TEST_TIMELINE_PC_HISTORY[slug] ?? []).map((r, n) => typed(r, `test:pc-history:${n}`)),
        ...(TEST_TIMELINE_PC_ROWS[slug] ?? []).map((r, n) => typed(r, `test:pc:${n}`)),
        ...levels,
        ...killRows(timelineKillsFor(slot), slot),
        ...followerRows(actor, 1 + (slot % 4)),
        ...characterMilestoneRows(actor, slot),
        ...(deedRows.get(actor.id) ?? []),
        ...(tripRow ? [tripRow] : []),
        ...(siteRow && siteParty.has(actor.id) ? [siteRow] : []),
      ];
      // Everything else the system recorded on them is already in the season the campaign walk
      // played it in. Only when there was no walk (no steading, so no clock) does it all sit in
      // one moment, and is then dealt across the seasons by slot; a Seeker's major arcanum is
      // who they are from the first page either way.
      const page = await seedTimelineTrack(tl, tl.trackForActor(actor), byPeriod(rows), {
        spread: progression?.walked ? null
          : (e, k) => (e.key === "arcana:major" ? 0 : 1 + ((slot + k * 3) % TEST_TIMELINE_LAST)),
      });
      await markPage(page);
      if (page) tracks++;
    }

    for (const [slot, actor] of graves.entries()) {
      const grave = TEST_TIMELINE_GRAVES[actor.name];
      const fate = GRAVEYARD.find(g => g.name === actor.name)?.fate;
      if (!grave) continue;
      // The death the system already recorded, if it did, is keyed by what they were when they
      // died (`death:mortal`, or the insert's slug); seeding under any other key would be a second
      // "Died" in the same season.
      const deathKey = tl.readEntries(tl.findTrackPage(actor.id)?.system?.entries)
        .find(e => e.key.startsWith("death:"))?.key ?? "death:mortal";
      const rows = [
        ...(grave.history ?? []).map((r, n) => typed(r, `test:grave-history:${n}`)),
        typed(grave.row, "test:grave:0"),
        ...killRows(grave.kills ?? {}, `grave${slot}`),
        ...followerRows(actor, Math.min(grave.row.p + 1, grave.died)),
        ...(deedRows.get(actor.id) ?? []),
        at(grave.died, { source: "death", key: deathKey, title: game.i18n.localize("stonetop.timeline.milestone.death"), ...redate }),
        ...(fate && fate !== "dead" ? [at(grave.died, {
          source: "death", key: `insert:${fate}`, title: game.i18n.localize(`stonetop.timeline.milestone.insert.${fate}`), ...redate,
        })] : []),
      ];
      // Whatever else the system wrote while they were being buried (a death keyed by the insert
      // they came back as) belongs to the season they died in; anything else, to before it.
      const page = await seedTimelineTrack(tl, tl.trackForActor(actor), byPeriod(rows), {
        spread: (e, k) => (e.source === "death" ? grave.died : Math.min(1 + k, grave.died)),
      });
      await markPage(page);
      if (page) tracks++;
    }
    return tracks;
  };

  // ── Steading test threats (Book I, "Threats") ──────────────────────────
  // Four demonstration threats seeded into the steading's Threats tab, so the GM Threats
  // tab isn't empty on a test world and every card layout can be eyeballed at once. The
  // first three are deliberately STAGGERED so the cards fill out differently:
  //   1. a maximal Villain that exercises every section (rich prose, doom track, stakes,
  //      GM moves, nested lesser threats, and two custom player moves);
  //   2. a doom-heavy Affliction that leans on the grim-portent track + stakes, with no
  //      nested/custom moves;
  //   3. a sparse Magical entity with just an instinct, a little prose and a few GM moves —
  //      the minimal card.
  //   4. a THROWAWAY Rabble whose story is already over: the Hillfolk raiders of the harvest
  //      raid, every portent and the impending doom ticked, so a threat that came to pass is
  //      seen on its card and its doom has a row on Stonetop's timeline (the raid autumn).
  //      CROSSED OFF (`resolved`, Book I p.299: "if it's no longer a threat ... cross it off the
  //      threat tracker"), so the Threats tab's greyed "Crossed off" heading and its Put back have
  //      a card to show, and the trackers show one threat fewer than the tab holds.
  // A fifth, the PC who became a threat, is added further down once that character exists (see
  // "Gone from play"): its page has to name them, and the character's flag has to name it back.
  // Types span the accent palette (villain red / affliction brown / magical-entity violet)
  // and proximity covers all three trackers (nearby / homefront / distant), so the type
  // chips and tracker pips vary too.
  //
  // Storage must match module/threats/threat-store.js, which is what the Threats tab reads:
  // ALL of a steading's threats are `threat` PAGES of ONE journal named "<Steading> Threats",
  // pointed at by the steading's `threatsEntryId` flag. Threats are pure GM prep with no
  // per-threat reveal, so that single entry stays ownership NONE and nothing leaks — hence
  // no `revealed` field here. Each seeded page is flagged isTest so the re-run strips just ours.
  const TEST_THREATS = [
    {
      name: "The Crow-Mother",
      type: "villain",
      proximity: "nearby",
      instinct: "to be given flesh, and to make Stonetop kneel",
      description: `<p>Out in the black water of the Lygos marsh, something old has begun to stir. The folk of Stonetop call her the <strong>Crow-Mother</strong>, and for three generations she has been little more than a tale told to keep children away from the reeds. She is more than a tale now.</p>`
                 + `<p>Her cult grows quietly, one grieving heart at a time: a widow who wants her husband back, a father who cannot feed his children, a young fool who wants to matter. She asks for so little, at first.</p>`,
      grimPortents: [
        { text: "A trusted face in the village starts leaving offerings at the old marsh-shrine.", done: true },
        { text: "Livestock, and then children, begin to go missing on the moonless nights.", done: false },
        { text: "The cult moves openly, and the Judge's word no longer holds the square.", done: false },
      ],
      impendingDoom: { text: "The Crow-Mother is given a body of flesh and walks into Stonetop wearing a neighbor's face.", done: false },
      stakes: [
        "Who in Stonetop has already given themselves to Her, and how far will they go?",
        "What does the Crow-Mother truly want with this village, of all the villages there are?",
        "Which of the heroes will be tempted by what She quietly offers them?",
      ],
      gmMoves: [
        "Gain followers or allies",
        "Make an offer, with strings attached",
        "Reveal preparations made in advance",
        "Sacrifice another to advance a goal",
        "Do the unthinkable",
      ],
      nested: [
        { name: "The Cult of the Black Water", type: "institution", instinct: "to bring Her into the world" },
        { name: "Her Marsh-Ghouls",            type: "beast",       instinct: "to drag the offered down into the dark" },
      ],
      customPlayerMoves: [
        {
          label: "Ward Against the Crow",
          text: "<p>When you <strong>scatter salt and cold iron across a threshold and speak the old ward</strong>, roll +WIS. On a 10+, no servant of the Crow-Mother crosses it tonight. On a 7-9, it holds, but choose one: the effort costs you (mark a debility), or it holds only until you look away. On a 6-, you draw Her eye, and She is patient.</p>",
        },
        {
          label: "Crow-Haunted Rest",
          text: "<p>When you <strong>Recover in a place She has touched</strong>, you cannot clear a debility there. The rest is thin and crow-haunted, and you wake no better than you lay down.</p>",
        },
      ],
    },
    {
      name: "The Withering in the Stores",
      type: "affliction",
      proximity: "homefront",
      instinct: "to spread, to spoil, and to set neighbor against neighbor",
      description: `<p>It began in the barley: a handful of black-spotted grains in the bottom of a store-jar, easy enough to miss. Now it is in the root cellars, and the smell of sweet rot hangs over the square on the still mornings. Nothing green will keep. Nothing dried stays sound.</p>`
                 + `<p>The healers have no name for it and no cure. What they have is a growing fear that this is the hard winter old Bartholomew warned of, come early and come cruel.</p>`,
      grimPortents: [
        { text: "Black spots appear on the last of the stored barley.", done: true },
        { text: "The rot reaches the root cellars, and the smell carries to the square.", done: true },
        { text: "The first families sicken, and the healers cannot say why.", done: false },
        { text: "Neighbors begin to hoard, then to accuse, then to come to blows.", done: false },
      ],
      impendingDoom: { text: "Famine takes hold before the spring planting, and Stonetop empties out or turns upon itself.", done: false },
      stakes: [
        "Is the blight a thing of nature, or was it sown here on purpose?",
        "How many will the village lose before someone finds the cause?",
      ],
      gmMoves: [
        "Worsen or quicken",
        "Spread to others, suck others in",
        "Eat away at something or someone",
        "Trigger shortages, hoarding",
        "Sow panic or despair",
      ],
      nested: [],
      customPlayerMoves: [],
    },
    {
      name: "The Singing Tower",
      type: "magicalEntity",
      proximity: "distant",
      instinct: "to be answered",
      description: `<p>The herders swear a stone tower stands out past the old ford now, east along the treeline, where there was only open heath last spring. At dusk it is said to <em>sing</em>: a low, wordless note that carries for miles and sets the dogs to howling.</p>`
                 + `<p>No one who has gone out to answer it has yet come back to say what it wanted.</p>`,
      grimPortents: [],
      impendingDoom: { text: "", done: false },
      stakes: [],
      gmMoves: [
        "Appear in glimpses, dreams, visions",
        "Offer service, secrets, power",
        "Demand an oath or sacrifice",
      ],
      nested: [],
      customPlayerMoves: [],
    },
    {
      name: "The Hillfolk Raiders",
      type: "rabble",
      proximity: "nearby",
      resolved: true,
      instinct: "to take what the lowlands grow, and be gone before the snow",
      description: `<p>A hungry season up in the high country, and a war-band that came down out of it to take the lowland harvest. They came in the grey hour before dawn, with the last of the barley barely in.</p>`
                 + `<p>They are gone now, back over the ridge with what they could carry. What they left behind is a trampled field, a palisade with a gap in it, and a village that keeps a watch it never used to.</p>`,
      grimPortents: [
        { text: "Smoke on the high ridge, three nights running.", done: true },
        { text: "A herder's dogs found dead at the edge of the upper pasture.", done: true },
      ],
      impendingDoom: { text: "The raiders come down on the harvest and carry off what they cannot burn.", done: true },
      stakes: [
        "Will they come back next harvest, now they know the way?",
      ],
      gmMoves: [
        "Strike at dawn, and be gone by noon",
        "Burn what they cannot carry",
      ],
      nested: [],
      customPlayerMoves: [],
    },
  ];

  // ── Steading test sites (Book I, "Sites" pp. 345-377) ──────────────────
  // Two demonstration sites, seeded so the GM Toolkit's Sites tab isn't empty on a test
  // world. Deliberately STAGGERED the way the threats above are, because a site card is a
  // page-long thing with fifteen optional sections and the two states worth eyeballing are
  // "all of it" and "the first phase only":
  //   1. a MAXIMAL barrow filling every phase of the book's procedure — foundation (manner,
  //      Book II table picks, region + terrain), story (connections, answered AND unanswered
  //      questions, a timeline), contents (denizens, dangers, discoveries, outside/inside
  //      impressions) and the write-up (four areas with exits, GM plans, two rollable random
  //      tables);
  //   2. a MINIMAL Maker-ruin that stops after phase 1 plus two open questions — which is
  //      what the book actually asks for while a site is still a rumour, and the card state
  //      every "hasX" branch is skipped for.
  // Both lean on the world the rest of this macro seeds: the barrow is where the Crow-Mother
  // threat's cult goes to pray and where the Seeker's major arcanum came out of, and the
  // tower is the place behind the Singing Tower threat and the example expedition.
  //
  // Storage is the threats' architecture verbatim (module/sites/site-store.js): every site is
  // a `site` PAGE of ONE journal named "<Steading> Sites", pointed at by the steading's
  // `sitesEntryId` flag. The TAB moved to the GM Toolkit; its storage did NOT, which is why
  // these are seeded against the steading and not against the toolkit actor.
  //
  // `manner` / `regionId` are real ids out of module/data/site-tables.js, and each pick's
  // `key` and `value` are a real table key and one of its row texts VERBATIM: the Create-a-Site
  // wizard is also the editor, and it puts a stored pick back on its control by matching the
  // key and then the row text. A reworded value means that row re-opens blank.
  const TEST_SITES = [
    {
      name:        "The Barrow Beneath the Black Water",
      manner:      "barrowBuilder",
      mannerLabel: "Barrow Builder site",
      regionId:    "ferriersFen",
      regionLabel: "Ferrier's Fen",
      terrain:     "Hummock, hill, rocky outcrop, ringed by peat and floating mats",
      // Out in the fen itself, a little south-east of where the World's End map letters
      // "Ferrier's Fen" (0.6397 / 0.5311 in module/data/travel-times.js). The two seeded sites
      // are pinned on DIFFERENT tiers on purpose — the fen is only drawn on the World's End,
      // the tower's heath only on the Vicinity — so the per-map pass has both an answer and an
      // empty answer to give on each. See seedTestPrepPages for what a spot is and why it is
      // a flag; the fractions are of the PRINTED CROP, never of any one file's pixels.
      mapSpot:     { tier: "worlds-end", fx: 0.652, fy: 0.556 },
      why: "The Crow-Mother's cult has to be walking somewhere on those moonless nights, and a place the party can reach on foot is worth more at the table than a rumour they can only worry about. It is also the barrow Maelis left an eye in, so the Seeker has a reason to go back that has nothing to do with the village.",
      description: `<p>A low green hummock out in the fen, a good half-day east of the Maker's Road, ringed by black water that never quite freezes and never quite drains. The herders will not graze within sight of it. They say the ground there sounds hollow underfoot, and that a stone laid on top of it in the morning is gone by evening.</p>`
                 + `<p>Under the turf is a <strong>barrow</strong>, and under the barrow is a spring, and the Barrow Builders who raised it were not trying to honour whoever lies inside. They were trying to keep her down.</p>`,
      picks: [
        { key: "theme",             label: "Theme",                  value: "Human sacrifice, blood magic, the courting and open worship of the Things Below" },
        { key: "site",              label: "What kind of site?",     value: "A barrow" },
        { key: "size",              label: "Size",                   value: "Large: a manmade hill, riddled with chambers/passages" },
        { key: "barrowPurpose",     label: "Purpose",                value: "To bind/torment the interred" },
        { key: "barrowElements",    label: "Architectural elements", value: "Built around a spring: water bubbling up/pooling/flowing out" },
        { key: "barrowCondition",   label: "Condition",              value: "Mostly intact, but overgrown or partly buried; easy to miss" },
        { key: "feature",           label: "Feature",                value: "Protective spirit(s)/construct(s)/demon(s)/spell(s)/trap(s)" },
      ],
      connections: [
        "The Cult of the Black Water walk out to it on the moonless nights, and walk back lighter than they went.",
        "Maelis the Seeker took her major arcanum out of the flooded gallery, and left her right eye behind for it.",
        "Yannic the forester has been as far as the threshold stones and will not say what turned him back.",
        "The offerings left at the old marsh-shrine are the same shape as the ones stacked inside.",
      ],
      questions: [
        { prompt: "Who is actually interred here, and is the Crow-Mother her name or her title?",
          answer: "A sorcerer-queen of the Barrow Builders, bound rather than buried. \"Crow-Mother\" is what the village calls the thing that has been whispering out of the fen for three generations; it is not the name carved on the stone." },
        { prompt: "Why does the binding fail now, after three quiet generations?",
          answer: "Because someone has been feeding it. The bindings were never meant to hold against willing offerings, and the cult brings her willing offerings." },
        { prompt: "What did the Barrow Builders bury WITH her, and can it still be used?",
          answer: "" },
        { prompt: "If she gets out, where does she go first, and whose face is she wearing?",
          answer: "" },
      ],
      timeline: [
        { when: "Long ago",           text: "The Barrow Builders raise the hummock over the spring, and bind their queen beneath it rather than burn her." },
        { when: "Centuries later",    text: "The fen creeps in, floods the lower galleries, and swallows the entrance whole. The village forgets there was ever anything out there." },
        { when: "Three generations ago", text: "A child comes back from the reeds talking to someone nobody else can hear. The tale of the Crow-Mother starts here." },
        { when: "Last winter",        text: "The first offerings appear at the old marsh-shrine, and the water in the fen stops freezing." },
        { when: "Last month",         text: "Maelis finds the gallery, takes the arcanum, and loses an eye getting back out." },
      ],
      denizens: [
        { name: "The bound queen",       notes: "Awake, patient, and entirely willing to wait another lifetime if that is what it takes. She cannot leave. She can be heard." },
        { name: "Marsh-ghouls",          notes: "What is left of the offerings that walked out here on their own feet. They keep the galleries and drag the newly given down." },
        { name: "The threshold wardens", notes: "Barrow Builder constructs, still doing the one job they were left: nothing comes OUT past the stones. They have no opinion about anything going in." },
        { name: "Cult pilgrims",         notes: "Villagers, three or four at a time, out on the moonless nights. Some of them are people the party knows." },
      ],
      dangers: [
        "The threshold wardens, which do not care who you are on the way in and care very much on the way out.",
        "Black water that is deeper than it looks and colder than it should be.",
        "Marsh-ghouls in the flooded gallery, patient in the dark.",
        "The voice itself, which knows what you want and can afford to be generous about it.",
      ],
      discoveries: [
        "Barrow Builder grave-goods: bronze, bog-blackened wood, cord-marked pottery.",
        "The binding-stones, and carved on them the rite that set them (and so the rite that would unset them).",
        "A second arcanum, still where the first was lying.",
        "The name carved on the queen's slab, which is not the name the village uses.",
      ],
      outside: [
        "Standing water the colour of strong tea, and no wind on it at all.",
        "Peat that gives underfoot, then does not give back.",
        "Dool trees ringing the hummock, their branches hung with strips of dyed leather.",
        "Birdsong everywhere in the fen except here.",
      ],
      inside: [
        "Packed-dirt floors and walls lined with slabs, low enough that a big man goes on his knees.",
        "Water running somewhere below, always, in every chamber.",
        "The smell of wet stone and something sweeter underneath it.",
        "Cold that gets into the joints rather than the skin.",
      ],
      areas: [
        {
          title:       "The Sunken Approach",
          description: "A hundred paces of floating peat mat with the barrow's crown showing above it. Every third step is water.",
          contents:    "Offerings left on the mat: bread, a knife, a child's shoe. Fresh ones, some of them.",
          exits:       "The fen, west. The threshold stones, east and up.",
        },
        {
          title:       "The Threshold Stones",
          description: "Three dolmens leaning together over a slot of a doorway, half-buried, easy to walk straight past.",
          contents:    "The wardens, dormant in the uprights. Cord-marked pottery stacked in the lee of the stones, some of it new.",
          exits:       "The approach, west. The upper passage, down.",
        },
        {
          title:       "The Drowned Gallery",
          description: "A long chamber flooded to the chest, its slabs carved with the revolt: little stick-figure kings being pulled down off little stick-figure thrones.",
          contents:    "Grave-goods under the water. Marsh-ghouls under the water. Where the first arcanum came out.",
          exits:       "The upper passage, back and up. The spring chamber, through the gap in the north wall.",
        },
        {
          title:       "The Spring Chamber",
          description: "The heart of it: a spring bubbling up through a slab floor into a shallow pool, and the queen's stone set flat in the middle of it with the binding-stones at its corners.",
          contents:    "Her, under the slab. The rite carved around the rim. One binding-stone already cracked.",
          exits:       "The drowned gallery, south. Something that is not on any map, below the spring.",
        },
      ],
      plans: [
        "If the party takes anything out past the threshold stones, the wardens wake and follow them home.",
        "If they crack a second binding-stone, the fen's water starts moving toward Stonetop.",
        "Whoever spends a night in the barrow is offered exactly what they want, by name, in a voice they trust.",
        "The cult's next pilgrimage is in nine days. If the party is inside when it arrives, they meet neighbours.",
      ],
      randomTables: [
        {
          caption: "What the black water gives up",
          rows: [
            "A bronze torc, bog-blackened and still bright at the break.",
            "Somebody's boot, the size a child would wear.",
            "A carved bone whistle that will not sound underwater.",
            "A hand, and no arm attached to it, and it is not cold.",
            "Cord-marked pot-sherds, fitting together into a face.",
            "Nothing at all, and the sense of having been let off.",
          ],
        },
        {
          caption: "What the barrow does when it is disturbed",
          rows: [
            "The water level rises a hand's breadth, everywhere at once.",
            "Every torch gutters green and comes back wrong.",
            "A voice says your name in your mother's voice.",
            "The passage you came in by is a hand's breadth narrower than it was.",
            "The ghouls stop moving and listen, all of them, to something else.",
            "Somewhere below the spring, a slab grinds an inch aside.",
          ],
        },
      ],
    },
    {
      name:        "The Tower on the Heath",
      manner:      "makers",
      mannerLabel: "A Maker-ruin (unsure whose)",
      regionId:    "flats",
      regionLabel: "The Flats",
      terrain:     "Open meadow, grass waist-high or shorter",
      // THE SAME POINT THE EXAMPLE EXPEDITION'S DRAWN WAY ENDS AT. That is the whole shape of
      // this pair of fixtures: the tower stands somewhere the travel table does not price and
      // no letter on the map names, so the trip to it is a way the GM laid out by hand, and its
      // last mark and this pin are one place. Out on the eastern reach of the Flats, between
      // the West Road and where the Vicinity letters "The Flats".
      mapSpot:     { tier: "vicinity", fx: 0.331, fy: 0.792 },
      why: "Somewhere for the Singing Tower to actually stand, so the expedition has a destination the moment a player asks where they are going. Written up only as far as the book asks for a site that is still a rumour: foundation, and the questions I have not answered yet.",
      description: `<p>East of the old ford, out where the treeline gives way to open heath, the herders swear there is a tower standing that was not there last spring. Grey stone, no door they could see, and at dusk it <em>sings</em>: one low wordless note that carries for miles and sets every dog between here and the village howling.</p>`
                 + `<p>Nobody who has walked out to answer it has come back to say what it wanted.</p>`,
      picks: [
        { key: "makers", label: "Makers & site locations", value: "The Tempest Lords: along the Dread River, the Flats, the Ruined Tower, anywhere you want (their sky-islands flew far and wide)" },
      ],
      connections: [],
      questions: [
        { prompt: "Did it arrive, or was it always there and simply not visible?", answer: "" },
        { prompt: "What is the singing FOR, and what happens to whoever answers it?", answer: "" },
      ],
      timeline: [],
      denizens: [],
      dangers: [],
      discoveries: [],
      outside: [],
      inside: [],
      areas: [],
      plans: [],
      randomTables: [],
    },
  ];

  // Random flavour pools for the seeded Player rows' Occupation / Relations / Notes
  // columns. PCs hold an ordinary village trade alongside their playbook, plus a tie to
  // the townsfolk above. Unlike the rest of the macro (deterministic "first option"),
  // these are drawn at RANDOM so a re-run reshuffles the roster's colour — the same
  // deliberate exception the arcana scatter makes with Math.random. The Players table
  // has no Traits column, so no traits pool.
  const PLAYER_OCCUPATIONS = [
    "Farmer", "Hunter", "Blacksmith", "Forester", "Healer", "Brewer",
    "Trapper", "Shepherd", "Fisherman", "Carpenter", "Cooper", "Herbalist",
    "Woodcutter", "Mason", "Tanner", "Fletcher",
  ];
  const PLAYER_RELATIONS = [
    "sweet on Tovia the baker's daughter",
    "apprenticed under Tobin the smith",
    "old drinking companion of Vahid the publican",
    "sworn to look after Maeve's boy Pell",
    "quarrels often with Bronwen the midwife",
    "kin to the horselords out in the Steplands",
    "owes a debt they'd rather not discuss to the Judge",
    "grew up alongside Ennis the cooper",
    "distrusted by the elders, adored by the young",
    "shares a hearth with Yannic the forester",
  ];
  const PLAYER_NOTES = [
    "Rarely seen without a blade close to hand.",
    "Keeps odd hours and stranger company.",
    "The children trail after them across the square.",
    "Has walked further from Stonetop than most ever will.",
    "Quick to volunteer for the dangerous work.",
    "Carries an old wound that aches before the rain.",
    "Speaks little, but folk lean in when they do.",
    "Trusted to keep a secret; asked to keep too many.",
    "Slips off toward the Wood whenever the mood takes them.",
    "Swears they've seen something out past the wall.",
  ];

  // Build the Players table from the created PCs, mirroring _onDropPlayerCharacter's
  // entry shape (id + uuid + name + img, checked). Each PC is dealt a random Occupation /
  // Relations / Notes: shuffle each pool once, then hand them out round-robin so the nine
  // PCs get distinct values. Traits are omitted — the Players table dropped that column.
  // isTest tags them for cleanup.
  const buildTestPlayers = (actors) => {
    const shuffle = (arr) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const occs  = shuffle(PLAYER_OCCUPATIONS);
    const rels  = shuffle(PLAYER_RELATIONS);
    const notes = shuffle(PLAYER_NOTES);
    return actors.map((a, i) => ({
      id:        a.id,
      uuid:      a.uuid,
      name:      a.name,
      img:       a.img ?? "",
      checked:   true,
      occupation: occs[i % occs.length],
      relations: rels[i % rels.length],
      notes:     notes[i % notes.length],
      isTest:    true,
    }));
  };

  // Read the steading singleton's resolved flags (active scope first, then each legacy
  // scope newest-first), matching StonetopSteading._flags / StonetopFlags#resolvedFlags.
  // Returns a deep clone safe to mutate, or null when no steading exists.
  const readSteadingFlags = (steading) => {
    if (!steading) return null;
    let bag = steading.flags?.[FLAG_SCOPE]?.steading;
    for (const scope of LEGACY_SCOPES) bag = bag ?? steading.flags?.[scope]?.steading;
    return foundry.utils.deepClone(bag ?? {});
  };

  // ── Requisition: what the example trips took out of the steading ───────
  // THE TWO HALVES OF ONE FACT, which is the whole reason this is worth a fixture. The trip
  // records what it BORROWED, so the Chronicle can name the wagon months after it came home;
  // the steading records where the wagon IS, so its own sheet can strike the row through and
  // say where it went. Neither is derivable from the other, and only a seeded pair shows that.
  //
  // NAMES ARE NEVER INVENTED HERE, and neither is the list. `takes` is a position among the
  // steading's own NAMED assets, read back through getNamedAssets — which is what applies the
  // shipped defaults (the book's draft horses, plows, carts and wagon) to a steading nobody has
  // edited yet. So a world whose GM rewrote the list gets THEIR rows requisitioned rather than
  // rows this macro made up, a shorter list simply takes fewer, and the macro carries no copy
  // of the defaults to go stale.
  //
  // The write goes through setAssetTaken for the same reason: it is the one place that knows
  // an asset out on a trip loses its on-hand tick as well as gaining a `takenBy`.
  //
  // `takenBy.expedition.id` MUST be the trip's real id, because reconcileHeldAssets sends home
  // anything held by a trip the log does not contain — a mismatched id would see the wagon walk
  // back into the village the first time the walkthrough was opened. The title beside it is
  // expeditionLabel's answer for a titled trip, which is the title itself.
  const seedTripAssets = async (steadingActor, entries) => {
    const steading = steadingActor?.typedActor;
    if (!steading?.getNamedAssets) return { taken: 0, held: 0 };
    const named = steading.getNamedAssets();
    if (!named.length) {
      console.log("[TEST] The steading lists no named assets, so the example trips requisitioned nothing.");
      return { taken: 0, held: 0 };
    }

    let taken = 0;
    let held  = 0;
    for (const [i, entry] of entries.entries()) {
      const seed = TEST_EXPEDITIONS[i];
      const mine = (seed?.takes ?? []).map(at => named[at]).filter(Boolean);
      entry.requisitioned = mine.map(a => ({ index: a.index, name: a.name }));
      taken += mine.length;
      if (!seed?.holds) continue;
      for (const asset of mine) {
        if (await steading.setAssetTaken(asset.index, { expedition: { id: entry.id, title: entry.title } })) held += 1;
      }
    }
    return { taken, held };
  };

  // Shape one TEST_THREATS seed into the `threat` page's system data. Mirrors
  // threat-store.js _shapeSeed, extended with the stakes / nested / custom-player-move
  // arrays that the full card renders (the macro is standalone and can't import the store).
  const shapeThreatSystem = (seed) => ({
    type:      seed.type ?? "villain",
    instinct:  String(seed.instinct ?? ""),
    proximity: seed.proximity ?? "nearby",
    description: String(seed.description ?? ""),
    grimPortents: (seed.grimPortents ?? []).map(p => ({
      text: String(typeof p === "string" ? p : p?.text ?? ""),
      done: !!(p && typeof p === "object" && p.done),
    })),
    impendingDoom: {
      text: String(seed.impendingDoom?.text ?? seed.impendingDoom ?? ""),
      done: !!seed.impendingDoom?.done,
    },
    stakes:  (seed.stakes ?? []).map(String),
    gmMoves: (seed.gmMoves ?? []).map(String),
    nested:  (seed.nested ?? []).map(n => ({
      name: String(n?.name ?? ""), type: String(n?.type ?? ""), instinct: String(n?.instinct ?? ""),
    })),
    customPlayerMoves: (seed.customPlayerMoves ?? []).map(m => ({
      label: String(m?.label ?? ""), text: String(m?.text ?? ""),
    })),
    // Crossed off the tracker (ThreatPageModel's `resolved`): greyed, under its own heading.
    resolved: !!seed.resolved,
  });

  // Shape one TEST_SITES seed into the `site` page's system data. Mirrors
  // module/sites/site-store.js shapeSiteSystem, with its paired lists spelled out (the macro
  // is standalone and can't import site-schema.js). Blank rows are dropped on the same rule
  // the store uses, so a seeded page holds exactly what a wizard-authored one would.
  const shapeSiteSystem = (seed) => {
    const lines = (arr) => (Array.isArray(arr) ? arr : []).map(s => String(s ?? "").trim()).filter(Boolean);
    const rows  = (arr, keys) => (Array.isArray(arr) ? arr : [])
      .map(row => Object.fromEntries(keys.map(k => [k, String(row?.[k] ?? "").trim()])))
      .filter(row => keys.some(k => row[k]));
    return {
      description:  String(seed.description ?? ""),
      why:          String(seed.why ?? "").trim(),
      manner:       String(seed.manner ?? ""),
      mannerLabel:  String(seed.mannerLabel ?? ""),
      // A pick with no result is nothing at all, so those rows go (unlike a question, which
      // is worth keeping unanswered).
      picks:        rows(seed.picks, ["key", "label", "value"]).filter(p => p.value),
      regionId:     String(seed.regionId ?? ""),
      regionLabel:  String(seed.regionLabel ?? ""),
      terrain:      String(seed.terrain ?? "").trim(),
      connections:  lines(seed.connections),
      questions:    rows(seed.questions, ["prompt", "answer"]),
      timeline:     rows(seed.timeline,  ["when", "text"]),
      denizens:     rows(seed.denizens,  ["name", "notes"]),
      dangers:      lines(seed.dangers),
      discoveries:  lines(seed.discoveries),
      outside:      lines(seed.outside),
      inside:       lines(seed.inside),
      areas:        rows(seed.areas, ["title", "description", "contents", "exits"]),
      plans:        lines(seed.plans),
      // A table with a caption but no rows is still worth keeping (it's a note to fill in);
      // one with neither is not.
      randomTables: (Array.isArray(seed.randomTables) ? seed.randomTables : [])
        .map(t => ({ caption: String(t?.caption ?? "").trim(), rows: lines(t?.rows) }))
        .filter(t => t.caption || t.rows.length),
    };
  };

  // Seed one GM-prep page family the way its tab actually stores it: as PAGES appended to the
  // steading's ONE "<name> Threats" / "<name> Sites" journal, which the steading points at via
  // its `threatsEntryId` / `sitesEntryId` flag (module/threats/threat-store.js,
  // module/sites/site-store.js, journal/gm-prep-page-store.js). Mirrors that store's
  // ensureEntry/create: entry ownership NONE (both families are GM prep), entry flagged with
  // the family's own boolean, pages appended after whatever the GM already has filed, each page
  // flagged isTest so only ours are stripped. Returns { entryId, pages }: the entry id to record
  // on the steading pointer flag (or the existing pointer when we're not the GM, since only a GM
  // may create the journal) plus the created PAGE docs, so the example NPC can @UUID-link to one.
  //
  // ONE seeder for both, because the system itself makes both stores out of ONE factory: written
  // twice, the copy that wasn't being looked at would be the one that drifted off the store it
  // is imitating, and drift here is silent — a page in the wrong shape simply never appears on
  // the tab.
  //
  // Getting the shape right is what keeps the NPC's threat cross-link alive: a page uuid
  // (JournalEntry.<entry>.JournalEntryPage.<page>) points at a document the system reads and
  // keeps; the standalone-entry-in-a-folder shape an earlier version of this macro used was
  // invisible to the Threats tab and got swept, leaving the NPC holding a dead entry id.
  //
  // Note the steading, not the GM Toolkit: the Threats and Sites TABS moved to the toolkit, but
  // the storage did not move with them, and passing the toolkit here would mint a second journal
  // and strand the world's real prep.
  const SORT_STEP = 100000;
  const seedTestPrepPages = async ({ steadingActor, sf, pageType, entryFlag, entryFlagId, entrySuffix, defaultName, seeds, shape }) => {
    if (!game.user?.isGM) return { entryId: sf?.[entryFlagId] ?? null, pages: [] };
    const OWN = CONST.DOCUMENT_OWNERSHIP_LEVELS;

    let entry = sf?.[entryFlagId] ? game.journal?.get(sf[entryFlagId]) : null;
    if (!entry) {
      entry = await JournalEntry.create({
        name:      `${steadingActor.name} ${entrySuffix}`,
        ownership: { default: OWN.NONE },
        flags:     { [FLAG_SCOPE]: { [entryFlag]: true } },
      });
    }

    // Strip leftovers so a re-run can't duplicate: our own isTest pages, plus any unflagged
    // page carrying a seed's name (worlds seeded before the pages were flagged ended up with
    // one stale copy per run). Pages the GM named something else are left alone.
    const testNames = new Set(seeds.map(s => s.name));
    const stale = entry.pages
      .filter(p => p.type === pageType && (p.getFlag?.(FLAG_SCOPE, TEST_FLAG) || testNames.has(p.name)))
      .map(p => p.id);
    if (stale.length) await entry.deleteEmbeddedDocuments("JournalEntryPage", stale);

    let sort = entry.pages.reduce((m, p) => Math.max(m, p.sort ?? 0), 0);
    const pages = await entry.createEmbeddedDocuments("JournalEntryPage", seeds.map(seed => ({
      type:   pageType,
      name:   String(seed.name ?? "").trim() || defaultName,
      sort:   (sort += SORT_STEP),
      system: shape(seed),
      // A site's place on the books' maps rides BESIDE its data rather than in it: `shape`
      // above is the Create-a-Site walkthrough's shaper, and it replaces the whole system
      // object every time that wizard saves, so a spot stored in there would be dropped the
      // first time the GM reopened the wizard to add an area. See module/sites/site-map-spots.js
      // (`SITE_MAP_SPOT_FLAG`), which is also why the key is spelled out rather than imported.
      // Threats never carry one; a seed without a spot writes no key at all.
      flags:  { [FLAG_SCOPE]: { [TEST_FLAG]: true, ...(seed.mapSpot ? { mapSpot: seed.mapSpot } : {}) } },
    })));
    return { entryId: entry.id, pages: pages ?? [] };
  };

  const seedTestThreats = (steadingActor, sf) => seedTestPrepPages({
    steadingActor, sf, pageType: "threat", entryFlag: "threat", entryFlagId: "threatsEntryId",
    entrySuffix: "Threats", defaultName: "New Threat", seeds: TEST_THREATS, shape: shapeThreatSystem,
  });

  const seedTestSites = (steadingActor, sf) => seedTestPrepPages({
    steadingActor, sf, pageType: "site", entryFlag: "site", entryFlagId: "sitesEntryId",
    entrySuffix: "Sites", defaultName: "New Site", seeds: TEST_SITES, shape: shapeSiteSystem,
  });

  // ── GM Toolkit: the "I wonder..." list (Book I p.33) ───────────────────
  // The one surface on the GM Toolkit a GM AUTHORS rather than reads, and the only one with
  // nothing to look at until somebody types into it. Stored as a flat array on the toolkit's
  // own `actor.system.wonders` (module/data-models/fields.js), NOT on the steading and NOT on
  // the User: the Threats and Sites tabs next door resolve the steading first because their
  // storage moved there, this list never did.
  //
  // The spread covers every state the tab renders differently (see
  // templates/actor/partials/gm-toolkit-tab-wonder.hbs):
  //   * a dozen entries on the OPEN list, which is the list a GM reads mid-session;
  //   * six of those carrying an answer, so the always-visible <textarea> is seen holding a
  //     settled fact, a partial answer and a bare hunch, which is what the book asks the box
  //     to hold as much as it asks for a final answer;
  //   * six with an empty answer box, so the placeholder is seen too;
  //   * three already ticked into the collapsed Answered fold, which is a whole section that
  //     simply does not render while nothing is in it, and where the question is a static
  //     span rather than an input and the answer a paragraph rather than a box.
  // Questions are one line (the field caps at 300 characters) and lean on the world the rest
  // of this macro seeds, so a GM reading the tab meets the raiders, the tower and the cult the
  // threats and the example NPC already reference.
  const GM_TOOLKIT_TYPE = "gmToolkit";
  const TEST_WONDERS = [
    { question: "What did happen to the Forest Folk, and why will the Wood not say?",
      answer:   "No answer yet, only a shape: everything that touches them goes quiet rather than hostile. Whatever took them is still being polite about it." },
    { question: "Who is arming the Hillfolk, and what are they being armed for?",
      answer:   "Somebody with mail and good steel to spare, which rules out the hills entirely. Coria thinks Marshedge; I think whoever is paying Marshedge." },
    { question: "What stands out on the Flats that was not there last spring?",
      answer:   "" },
    { question: "Why will Yannic not speak of what he found at the old ford?",
      answer:   "" },
    { question: "What is the Cult of the Black Water actually praying to?",
      answer:   "Not a god. Something that answers like one, and that has been answering for a great deal longer than the cult has been asking." },
    { question: "Who showed the raiders the crossing?",
      answer:   "Someone who knew the watch roster, which is a short list. Half an answer at best, and I would rather it stayed half until the table forces it." },
    { question: "What is under the flooded undercroft at Marshedge, and who else is digging?",
      answer:   "" },
    { question: "Why have the bees swarmed early three years running?",
      answer:   "A hunch and nothing more: the Wood is warmer than it should be, and something in it is awake out of season." },
    { question: "What did Maelis leave behind in the barrow, and does it know her name?",
      answer:   "" },
    { question: "How long has Gordin's Delve been sending its ore somewhere other than here?",
      answer:   "" },
    { question: "What did Helior's flame actually take from Sael in exchange?",
      answer:   "Time, I think. He has not aged a day since he took it up, and neither has anything he loves." },
    { question: "If the Judge is wrong about the old ways, who in Stonetop already knows it?",
      answer:   "" },
    // Answered: ticked off the reading list, kept because the answer is now a decision about
    // the world that the rest of the prep rests on.
    { question: "Why did the herders stop taking the high pasture?",
      answer:   "Because two of them did not come back, and the rest agreed among themselves not to say so out loud.",
      settled:  true },
    { question: "Who has been leaving offerings at the shrine after dark?",
      answer:   "Bronwen, every week since the fever. She is not praying for herself and she does not want it known.",
      settled:  true },
    { question: "Was the winter fever natural?",
      answer:   "Yes. Everything since has not been, which is exactly why the village has decided the fever was the start of it.",
      settled:  true },
  ];

  // Does a stored row still hold EXACTLY what was seeded? The schema has no room for a flag of
  // our own (id / question / answer / settled and nothing else), so the seed IS the tag: same
  // question, same answer, same fold. A row the GM reworded, answered, ticked or reopened stops
  // matching and is theirs from then on. Same rule as the steading's Notes and settlement
  // standings, and for the same reason: these live on a SINGLETON the macro must never delete.
  const sameWonder = (row, seed) =>
    (row?.question ?? "") === seed.question
    && (row?.answer ?? "") === (seed.answer ?? "")
    && !!row?.settled === !!seed.settled;

  // The toolkit, its list, and that list minus anything still matching a seed — which is what
  // BOTH passes need: the seed pass drops stale seeds before adding this run's (so a partial
  // run that failed half way does not stack a second copy), and the delete pass drops them and
  // keeps the rest. Written out twice, the two would answer `sameWonder` differently the first
  // time its contract moved, and the delete pass would start leaving rows the seed pass replaces.
  // Null when there is no toolkit, since neither pass has anything to do without one.
  const unseededWonders = () => {
    const toolkit = game.actors?.find(a => a.type === GM_TOOLKIT_TYPE) ?? null;
    if (!toolkit) return null;
    const rows = Array.isArray(toolkit.system?.wonders) ? toolkit.system.wonders : [];
    return { toolkit, rows, keep: rows.filter(row => !TEST_WONDERS.some(seed => sameWonder(row, seed))) };
  };

  const seedGmToolkitWonders = async () => {
    const found = unseededWonders();
    if (!found) return null;
    const { toolkit, keep } = found;
    const seeded = TEST_WONDERS.map(seed => ({
      id:       foundry.utils.randomID(),
      question: seed.question,
      answer:   seed.answer ?? "",
      settled:  !!seed.settled,
    }));
    // The whole array, not a path into it: Foundry diffs an ArrayField by REPLACEMENT.
    await toolkit.update({ "system.wonders": [...keep, ...seeded] });
    return { toolkit, added: seeded.length, kept: keep.length };
  };

  // ── GM Toolkit: prepared Encounters ────────────────────────────────────
  // The toolkit's other authored surface, and the only one in the system that stores POINTERS at
  // documents rather than prose about them. A flat array on the toolkit's own
  // `actor.system.encounters` (module/data-models/fields.js#encountersField), like the
  // "I wonder..." list beside it and unlike the Threats and Sites tabs, whose pages stayed on the
  // steading.
  //
  // Three road encounters follow, one per leg of the trip on the road (see the seeds). The first
  // three cover the states the tab renders differently (gm-toolkit-tab-encounters.hbs and
  // gm-encounters-tab.js#ENCOUNTER_DOC_TYPES):
  //   * one FULL bundle reaching every kind of row the tab collects — a world Actor, a world
  //     Item, a compendium Actor, a compendium JournalEntry, a compendium Macro, and the
  //     world's first Scene and RollTable where it has them — so every icon and kind label has
  //     a fixture;
  //   * one leaning on the prep this macro just seeded (the site page, the threat page, the
  //     monster stat block) plus a compendium Item and a compendium JournalEntryPage, which is
  //     the one uuid shape `fromUuidSync` THROWS on and so the row most worth having a fixture
  //     for;
  //   * one marked USED, which is its own skin, and holding a row whose uuid resolves to
  //     NOTHING: it keeps its cached name, loses its drag and wears `.is-unresolved`. That row
  //     is the whole reason a name and a type are stored beside the uuid, and it is the state a
  //     GM cannot conveniently make on purpose.
  // Notes are spread across them too: per-entry notes on some rows and not others (so the note
  // placeholder shows), rich-text bundle notes on two and none on the third (a whole block that
  // swaps for a single "no notes" line). The EMPTY bundle needs no fixture — that is simply what
  // the Add button gives you.
  //
  // POINTERS ARE RESOLVED AT SEED TIME rather than written down, so every row carries the uuid a
  // drag out of the sidebar would have put there, compendium uuids kept WHOLE. A candidate that
  // does not resolve is dropped: this runs against worlds that may have no scene and no roll
  // table, and a thin world deserves a shorter bundle rather than a row that says nothing.
  //
  // THE ID IS THE TAG. The schema has no room for a flag of our own (id / name / notes / used /
  // entries and nothing else), so every seeded bundle carries an id starting with
  // TEST_ENCOUNTER_ID_PREFIX; that is what a re-seed replaces and what the re-run strips. Note
  // this is a BLUNTER rule than the one the "I wonder..." list uses next door, where a row the GM
  // has since made their own stops matching and stays: a bundle is scaffolding around fixtures
  // that are themselves about to be deleted, so leaving an edited one behind would leave a
  // handful of dead pointers rather than anything worth keeping.
  const TEST_ENCOUNTER_ID_PREFIX = "stonetopTestEnc";

  /** One collected row from a LIVE document, or null when the document didn't resolve. */
  const encounterRow = (doc, note = "") => (doc?.uuid ? {
    uuid: doc.uuid,
    type: doc.documentName,
    name: doc.name ?? "",
    note,
  } : null);

  // Resolve a compendium document by name. Loads the DOCUMENT rather than reading the index
  // entry, because the row wants what a real drag would have carried: a `documentName` answered
  // by the document itself and a name read off it rather than off an index that may be partial.
  // `getIndex()` is called with no `fields`, which is the rule everywhere in this system: a
  // direct field request replaces whatever another caller had already asked the pack to index.
  const packDocByName = async (packId, name) => {
    const pack = game.packs?.get(packId);
    if (!pack) return null;
    const index = await pack.getIndex().catch(() => null);
    const hit   = index?.find(e => e.name === name) ?? null;
    return hit ? await pack.getDocument(hit._id).catch(() => null) : null;
  };

  /** A page of a compendium JournalEntry, by entry name then page name (first page by default). */
  const packPageByName = async (packId, entryName, pageName = null) => {
    const entry = await packDocByName(packId, entryName);
    const pages = entry?.pages?.contents ?? [];
    return (pageName ? pages.find(p => p.name === pageName) : pages[0]) ?? null;
  };

  // Build and store the three bundles. Takes the live fixtures the rest of the run produced —
  // the monster stat blocks, the example NPC, and the threat and site PAGES (the page, never its
  // parent journal: the page is the document the tabs read and keep, so its uuid is the one that
  // stays live). Returns null when the world has no toolkit, matching seedGmToolkitWonders.
  const seedGmToolkitEncounters = async ({ monsters, npc, threatPages, sitePages }) => {
    const toolkit = game.actors?.find(a => a.type === GM_TOOLKIT_TYPE) ?? null;
    if (!toolkit) return null;

    const named = (list, name) => (list ?? []).find(d => d?.name === name) ?? null;
    // Every pack lookup at once: each is a load, and none depends on any other.
    const [packRider, packWight, packArcanum, packSettlement, packRegionPage, packMacro] = await Promise.all([
      packDocByName(BESTIARY_PACK_ID, "Hillfolk Rider"),
      packDocByName(BESTIARY_PACK_ID, "Barrow Wight"),
      packDocByName(ARCANA_PACK_ID,   "A gold ring"),
      packDocByName(JOURNAL_PACK_ID,  "The Village of Stonetop"),
      packPageByName(JOURNAL_PACK_ID, "Ferrier's Fen"),
      packDocByName(MACRO_PACK_ID,    "Run an Expedition"),
    ]);
    // The road encounters' own: the bestiary's road-side people and beasts, and the location page
    // for each leg's end.
    const [packWolf, packBandit, packBanditChief, packCaravanGuard, packRoads, packRuinedTower, packFoothills] = await Promise.all([
      packDocByName(BESTIARY_PACK_ID, "Wolf"),
      packDocByName(BESTIARY_PACK_ID, "Bandit"),
      packDocByName(BESTIARY_PACK_ID, "Bandit Chief"),
      packDocByName(BESTIARY_PACK_ID, "Caravan Guard"),
      packPageByName(JOURNAL_PACK_ID, "The Makers' Roads"),
      packPageByName(JOURNAL_PACK_ID, "The Ruined Tower"),
      packPageByName(JOURNAL_PACK_ID, "The Foothills"),
    ]);
    const worldItem = game.items?.find(i => i.name === "Boar Spear" && i.getFlag(FLAG_SCOPE, TEST_FLAG)) ?? null;
    const scene     = game.scenes?.contents?.[0] ?? null;
    const table     = game.tables?.contents?.[0] ?? null;

    const seeds = [
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}1`,
        name: "Raiders at the Broken Gate",
        used: false,
        notes: `<h3>If they come, they come at the grey hour</h3>`
             + `<p>Open on the watch-horn, not on the raiders: <strong>Coria is already awake and already shouting</strong>, and the question the scene asks is who gets to the gate first.</p>`
             + `<ul>`
             + `<li>Gethin wants the stores, not the village. He will take a hostage and withdraw rather than lose men.</li>`
             + `<li>If the militia holds two rounds, the war-band breaks off. If it doesn't, Pell is the one who falls.</li>`
             + `</ul>`
             + `<p>Damage on the gate itself: <strong>[[/r 2d6]]</strong> hours of work to make it sound again.</p>`,
        entries: [
          encounterRow(named(monsters, "Hillfolk Raider"), "Three of them, and better armed than any hill raider has a right to be."),
          encounterRow(npc, "Only if they push him. He parleys first, and he means it."),
          encounterRow(packRider, "If it turns into a chase out onto the Flats."),
          encounterRow(worldItem, "What gets left in the mud if the war-band breaks and runs."),
          encounterRow(packSettlement, "The gate, the wall, and who is standing on it."),
          encounterRow(packMacro),
          encounterRow(scene, "Whatever map is loaded; swap it for the gate if the world has one."),
          encounterRow(table),
        ],
      },
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}2`,
        name: "Out to the Barrow",
        used: false,
        notes: "",
        entries: [
          encounterRow(named(sitePages, "The Barrow Beneath the Black Water"), "Read the outside impressions before they set foot on the mat."),
          encounterRow(named(threatPages, "The Crow-Mother"), "Two portents ticked. The third is the cult moving openly in the square."),
          encounterRow(named(monsters, "Marsh Ghoul"), "Six of them, in the drowned gallery, patient."),
          encounterRow(packWight, "Only if somebody cracks the second binding-stone."),
          encounterRow(packArcanum, "Lying where the first one was. Concealed until somebody Knows Things about it."),
          encounterRow(packRegionPage, "For the walk out: what the fen looks like on a cold morning."),
        ],
      },
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}3`,
        name: "The Tower at Dusk (run last session)",
        used: true,
        notes: `<p>They answered it on the second verse and it answered back. Wren is still hearing the note; ask her player about it at the top of the session.</p>`
             + `<p><em>Kept for the callback, not to run again.</em></p>`,
        entries: [
          encounterRow(named(monsters, "Echo of the Singing Tower"), "Took four harm and stopped singing. Stopping is not the same as leaving."),
          encounterRow(named(sitePages, "The Tower on the Heath")),
          // Deliberately dangling: a pointer at a stat block the GM has since deleted, which is
          // what the .is-unresolved row is FOR. Nothing resolves "Actor.<id that never existed>",
          // and nothing throws on it either.
          {
            uuid: "Actor.stonetopTestGone",
            type: "Actor",
            name: "The Thing Under the Spring",
            note: "Stat block deleted after the session. The row keeps the name and stops being draggable.",
          },
        ],
      },
      // THE ROAD ENCOUNTERS: one per leg of "Up to the Foothills", the trip on the road, named
      // for the leg so the GM finds the next one at a glance. The leg behind them is USED (they
      // met it); the leg ahead and the one past it are not. A monster listed three times is three
      // rows on purpose: Deploy puts down one token per Actor row, so a pack is a row per wolf.
      // Each fighting leg has its foes, its place and a line on how it starts, which is what
      // "Deploy and fight" needs, and a creature with a disposition, as the walkthrough's prep
      // step asks of an encounter.
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}4`,
        name: "Road, leg 1: Caravan at the Crossroads",
        used: true,
        notes: `<p>Not a fight. A Marshedge caravan camped at the Crossroads, two days late and short a wagon. They saw wolves on the grass to the west, more than usual, and bolder.</p>`,
        entries: [
          encounterRow(packCaravanGuard, "Tired, wary, and glad of company that is not a wolf."),
          encounterRow(packRoads, "The Crossroads, where the Highway meets the West Road."),
        ],
      },
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}5`,
        name: "Road, leg 2: Wolves in the long grass",
        used: false,
        notes: `<h3>The next leg</h3>`
             + `<p>Halfway to the tower, the grass is shoulder high and the wind is wrong. <strong>Three wolves, hungry, testing.</strong> They go for whoever is leading the mule.</p>`
             + `<p>If the party drives one off, the other two follow it. If they kill one, the rest circle until dusk.</p>`,
        entries: [
          encounterRow(packWolf, "The lead wolf. Grey muzzle, one torn ear."),
          encounterRow(packWolf),
          encounterRow(packWolf),
          encounterRow(packRuinedTower, "Where they sleep tonight, if they get there."),
        ],
      },
      {
        id:   `${TEST_ENCOUNTER_ID_PREFIX}6`,
        name: "Road, leg 3: Toll on the ridge",
        used: false,
        notes: `<p>Bandits have taken over the shepherds' summer camp, which is why nobody came down to market. The chief wants a toll and is willing to talk first. Her people are not.</p>`,
        entries: [
          encounterRow(packBanditChief, "Parleys from the ridge. Wants the mule more than a fight."),
          encounterRow(packBandit),
          encounterRow(packBandit),
          encounterRow(packBandit, "Comes round behind once the talking starts."),
          encounterRow(packFoothills, "The climb, and the camp at the top of it."),
        ],
      },
    ];

    // Entry ids are derived from the bundle's, so a re-seed is byte-identical rather than a new
    // set of random ids every run — the rows are addressed by id in the DOM, and a stable id
    // means a re-run leaves an open toolkit looking at the same list it was looking at.
    const rows = seeds.map(enc => ({
      id:      enc.id,
      name:    enc.name,
      notes:   enc.notes ?? "",
      used:    !!enc.used,
      entries: enc.entries.filter(Boolean).map((e, i) => ({ id: `${enc.id}e${String(i + 1).padStart(2, "0")}`, ...e })),
    }));
    const list = Array.isArray(toolkit.system?.encounters) ? toolkit.system.encounters : [];
    const keep = list.filter(enc => !String(enc?.id ?? "").startsWith(TEST_ENCOUNTER_ID_PREFIX));
    // The whole array, not a path into it: Foundry diffs an ArrayField by REPLACEMENT.
    await toolkit.update({ "system.encounters": [...keep, ...rows] });
    return { toolkit, added: rows.length, kept: keep.length, entries: rows.reduce((n, r) => n + r.entries.length, 0) };
  };

  // ── GM Toolkit: prepped Expeditions ────────────────────────────────────
  // THE SAME CARD THE ENCOUNTERS TAB HOLDS, deliberately (actors/gmtoolkit/gm-expeditions-tab.js):
  // one array on the toolkit's own `actor.system.expeditions`, one normalizer, one piece of
  // machinery, and one field of its own — `tripId`, the JOIN to the walkthrough.
  //
  // THAT JOIN IS THE WHOLE REASON THIS FIXTURE EXISTS, and it is the one thing the Encounters
  // seed next door cannot show. Prep lives on the toolkit; what happened at the table lives in
  // the world-scoped `expeditionAnswers` log, keyed by trip. A card carries a pointer from one
  // into the other, written the first time Run is pressed, so that pressing Run again reaches
  // the trip already half-filled in rather than starting the night over. Two of the three cards
  // here are bound to the two example trips this macro seeds into that log (see
  // TEST_EXPEDITIONS), which is why this pass runs LAST of all — the trips have to have ids
  // before a card can name one.
  //
  // A fourth is bound to the trip ON THE ROAD and points at its legs' places. The first three
  // cover the states the tab renders and presses differently:
  //   * one bound to the trip that is STILL OUT, richly noted and gathering everything the walk
  //     needs — the map page, the site, the threat, the monster waiting at the end. Pressing Run
  //     drops the GM back into a half-finished walkthrough;
  //   * one NEVER RUN: no `tripId` and no bundle notes, which is both the ordinary card a GM
  //     builds the week before and the two blank states (the "no notes" line, and a Run that
  //     mints a fresh trip named after the card rather than reopening one);
  //   * one marked USED and bound to the trip that came HOME, which is its own skin and the
  //     callback a GM keeps a card for after the night it was run.
  // A STALE `tripId` NEEDS NO FIXTURE. It renders identically to a live one — the card shows the
  // name it was given, never the trip — and differs only on press, where the next Run mints a
  // fresh trip and writes the new id back. That is the documented repair-by-use, not an error
  // state worth staging.
  //
  // Pointers are resolved at seed time and tagged by id prefix, both for the same reasons the
  // Encounters seed states at length: a row must carry the uuid a real drag would have put there,
  // and a bundle is scaffolding around fixtures that are themselves about to be deleted.
  const TEST_EXPEDITION_ID_PREFIX = "stonetopTestExp";

  // Build and store the three cards. Takes the same live fixtures the Encounters pass does, plus
  // `trips` — the example expeditions already built for the log, which is where `tripId` comes
  // from. An unmatched title yields "", which is exactly what a card that has never been Run
  // carries, so a thin world gets unbound cards rather than dangling ones. Returns null when the
  // world has no toolkit, matching seedGmToolkitWonders.
  const seedGmToolkitExpeditions = async ({ monsters, npc, threatPages, sitePages, trips }) => {
    const toolkit = game.actors?.find(a => a.type === GM_TOOLKIT_TYPE) ?? null;
    if (!toolkit) return null;

    const named  = (list, name) => (list ?? []).find(d => d?.name === name) ?? null;
    const tripId = (title) => (trips ?? []).find(t => t?.title === title)?.id ?? "";

    // Every pack lookup at once: each is a load, and none depends on any other. The location
    // PAGE rather than its entry, on the rule the threat and site rows follow — the page is the
    // document a GM reads aloud from, so its uuid is the one worth storing.
    const [packFlats, packMarshedge, packLake, packSteplands, packChart, packRequisition, packReturn, packRuinedTower, packFoothills, packMakeCamp] = await Promise.all([
      packPageByName(JOURNAL_PACK_ID, "The Flats"),
      packPageByName(JOURNAL_PACK_ID, "Marshedge"),
      packPageByName(JOURNAL_PACK_ID, "Blackwater Lake"),
      packPageByName(JOURNAL_PACK_ID, "The Steplands"),
      packDocByName(PACK_ID, "Chart a Course"),
      packDocByName(PACK_ID, "Requisition"),
      packDocByName(PACK_ID, "Return Triumphant"),
      packPageByName(JOURNAL_PACK_ID, "The Ruined Tower"),
      packPageByName(JOURNAL_PACK_ID, "The Foothills"),
      packDocByName(PACK_ID, "Make Camp"),
    ]);
    const scene = game.scenes?.contents?.[0] ?? null;

    const seeds = [
      {
        id:     `${TEST_EXPEDITION_ID_PREFIX}1`,
        name:   "The Wandering Tower",
        used:   false,
        tripId: tripId("The Wandering Tower"),
        notes: `<h3>They are out there now</h3>`
             + `<p>Prep for the trip already half-run: <strong>press Run and the walkthrough opens where they left it</strong>, route drawn by hand and the requirements already stated.</p>`
             + `<ul>`
             + `<li>Branok takes them as far as the ford and turns back. After that nothing on the heath is a landmark.</li>`
             + `<li>The singing starts on the second night, whichever direction they are facing.</li>`
             + `</ul>`
             + `<p>If they camp within earshot: <strong>[[/r 1d6]]</strong> hours before somebody gets up and walks toward it.</p>`,
        entries: [
          encounterRow(named(sitePages, "The Tower on the Heath"), "Read the outside impressions on the approach, before the mat comes out."),
          encounterRow(named(threatPages, "The Singing Tower"), "The portent that ticks the night they answer it."),
          encounterRow(named(monsters, "Echo of the Singing Tower"), "Waiting at the end, and in no hurry at all."),
          encounterRow(packFlats, "The heath they cross once the treeline is behind them."),
          encounterRow(packChart, "The way was drawn by hand, so the requirements are the GM's to state rather than the table's."),
          encounterRow(scene, "Whatever map is loaded; swap it for the Vicinity crop if the world has one."),
        ],
      },
      {
        id:     `${TEST_EXPEDITION_ID_PREFIX}2`,
        name:   "Downriver to Marshedge",
        used:   false,
        // Never run: Run mints a fresh trip and names it after this card.
        tripId: "",
        notes: "",
        entries: [
          encounterRow(packMarshedge, "Where they are bound, and who wants a word with them when they arrive."),
          encounterRow(packRequisition, "The cart goes out of the common stores, which the steading has to agree to first."),
          encounterRow(named(monsters, "Hillfolk Raider"), "Only if the war-band has moved down onto the road since the last patrol."),
          encounterRow(npc, "If the road meets him, it meets him with a cart to lose."),
        ],
      },
      {
        id:     `${TEST_EXPEDITION_ID_PREFIX}3`,
        name:   "North to Blackwater Lake (run last season)",
        used:   true,
        tripId: tripId("North to Blackwater Lake"),
        notes: `<p>They came home with a rubbing of the stones and no answer. Somebody at the table will remember that the trader who sold them the story has not been seen since.</p>`
             + `<p><em>Kept for the callback, and because the log is still worth reopening.</em></p>`,
        entries: [
          encounterRow(packSteplands, "The long leg, and the outriders who wanted to know whose cart that was."),
          encounterRow(packLake, "The shore, the standing stones, and four days of nothing on the way to them."),
          encounterRow(named(sitePages, "The Barrow Beneath the Black Water"), "What they went looking for. The stones at the lake are the same stones."),
          encounterRow(packReturn, "Rolled at the gate on the way in."),
        ],
      },
      // Bound to the trip ON THE ROAD: Run reopens the walkthrough a leg in, and the notes name
      // which prepared encounter waits on each leg (the Encounters tab's "Road, leg N" bundles).
      {
        id:     `${TEST_EXPEDITION_ID_PREFIX}4`,
        name:   "Up to the Foothills",
        used:   false,
        tripId: tripId("Up to the Foothills"),
        notes: `<h3>On the road now: one leg of three behind them</h3>`
             + `<ul>`
             + `<li><strong>Leg 1, to the Crossroads:</strong> done. They met the caravan.</li>`
             + `<li><strong>Leg 2, to the Ruined Tower:</strong> wolves in the long grass. Encounters tab, "Road, leg 2".</li>`
             + `<li><strong>Leg 3, into the Foothills:</strong> three days, then the bandits at the camp. "Road, leg 3".</li>`
             + `</ul>`
             + `<p>Each night on the road: <strong>[[/r 1d6]]</strong>, and on a 1 something finds the camp.</p>`,
        entries: [
          encounterRow(packRuinedTower, "Tonight's camp, if they reach it."),
          encounterRow(packFoothills, "The last leg and the shepherds' summer camp."),
          encounterRow(packMakeCamp, "Every night of the three in the Foothills."),
          encounterRow(scene, "The map the party is standing on."),
        ],
      },
    ];

    // Entry ids derived from the card's, as the Encounters seed derives its own and for the same
    // reason: a stable id leaves an open toolkit looking at the same list after a re-run.
    const rows = seeds.map(exp => ({
      id:      exp.id,
      name:    exp.name,
      notes:   exp.notes ?? "",
      used:    !!exp.used,
      tripId:  exp.tripId ?? "",
      entries: exp.entries.filter(Boolean).map((e, i) => ({ id: `${exp.id}e${String(i + 1).padStart(2, "0")}`, ...e })),
    }));
    const list = Array.isArray(toolkit.system?.expeditions) ? toolkit.system.expeditions : [];
    const keep = list.filter(exp => !String(exp?.id ?? "").startsWith(TEST_EXPEDITION_ID_PREFIX));
    // The whole array, not a path into it: Foundry diffs an ArrayField by REPLACEMENT.
    await toolkit.update({ "system.expeditions": [...keep, ...rows] });
    return {
      toolkit, added: rows.length, kept: keep.length,
      entries: rows.reduce((n, r) => n + r.entries.length, 0),
      bound:   rows.filter(r => r.tripId).length,
    };
  };

  // ── Toggle: delete existing test fixtures ──────────────────────────────
  // Any actor carrying the test flag — the [TEST] characters, the seeded Monster stat blocks,
  // and the example NPC (as well as any NPC fixtures left by older versions of this macro).
  // Plus any crew member's Person the SHEET made for a test character (crew-people.js): those are
  // made on render, carry no test flag, and would otherwise outlive the Marshal they belong to.
  const testActorUuids = new Set(game.actors.filter(a => a.getFlag(FLAG_SCOPE, TEST_FLAG)).map(a => a.uuid));
  const existing = game.actors.filter(a => a.getFlag(FLAG_SCOPE, TEST_FLAG)
    || testActorUuids.has(a.getFlag(FLAG_SCOPE, "crewMember")?.characterUuid));
  if (existing.length) {
    // Confirm before wiping — deletion is permanent and unrecoverable.
    const names = existing.map(a => a.name).sort((x, y) => x.localeCompare(y));
    const list  = names.map(n => `<li>${foundry.utils.escapeHTML(n)}</li>`).join("");
    const ok = await Dialog.confirm({
      title:   "Delete Test Fixtures",
      content: `<p>This will <strong>permanently delete</strong> ${existing.length} test fixture${existing.length === 1 ? "" : "s"}, any seeded test items and steading threats and sites, and the test Introductions/Expedition data, then prune the matching Chronicle pages.</p>`
             + `<ul>${list}</ul>`
             + `<p><strong>This cannot be undone.</strong> Are you sure?</p>`,
      yes: () => true,
      no:  () => false,
      defaultYes: false,
    });
    if (!ok) { ui.notifications.info("[TEST] Deletion cancelled: nothing was removed."); return; }

    // Drop these PCs' recorded Introductions answers.
    const intro = { ...(game.settings.get(FLAG_SCOPE, "introductionsAnswers") ?? {}) };
    let introChanged = false;
    for (const a of existing) if (a.id in intro) { delete intro[a.id]; introChanged = true; }
    if (introChanged) await game.settings.set(FLAG_SCOPE, "introductionsAnswers", intro);

    // Remove the example expedition(s); keep their ids to prune the matching pages.
    const expLog     = game.settings.get(FLAG_SCOPE, "expeditionAnswers") ?? {};
    const expList    = Array.isArray(expLog.list) ? expLog.list : [];
    const testExpIds = expList.filter(e => e?.isTest).map(e => e.id);
    if (testExpIds.length) {
      const list      = expList.filter(e => !e?.isTest);
      const currentId = list.some(e => e.id === expLog.currentId) ? expLog.currentId : (list.at(-1)?.id ?? null);
      await game.settings.set(FLAG_SCOPE, "expeditionAnswers", { currentId, list });

      // And send home whatever those trips were holding. The steading is the record of where a
      // communal asset IS, and that record does not live in the log we just emptied: left
      // alone, the wagon would stay struck through on the sheet, tagged to a trip that no
      // longer exists. The system heals this itself (reconcileHeldAssets, the next time the
      // walkthrough opens), but a cleanup that leaves the village visibly short until somebody
      // happens to open a dialog is not a cleanup. Matched by TRIP ID, so an asset the GM sent
      // out on a trip of their own is never touched.
      const steadingAssets = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
      const returnable = (steadingAssets?.typedActor?.getNamedAssets?.() ?? [])
        .filter(a => testExpIds.includes(a.takenBy?.expedition?.id));
      for (const asset of returnable) await steadingAssets.typedActor.returnAsset(asset.index);
      if (returnable.length) console.log(`[TEST] Returned ${returnable.length} requisitioned asset(s) to the steading.`);

      // And stop showing the players the way the trip on the road was taking. Only a share that
      // names one of these trips: a route the GM is showing from a trip of their own stays up.
      // Through the system's own reader and writer (macroModules.expedition), so the setting's
      // name and scope are never spelled here.
      const shareApi = await game.stonetop?.macroModules?.expedition?.();
      const shown = shareApi?.readSharedRoute();
      if (shown?.expeditionId && testExpIds.includes(shown.expeditionId)) {
        await shareApi.stopSharingRoute();
        console.log("[TEST] Stopped showing the players the test trip's route.");
      }
    }

    // Take the seeded history back off Stonetop's own thread, which is the world's: only the rows
    // the seed wrote go (by id), and every row the table wrote stays. The test characters' threads
    // go whole, in the prune just below.
    const tlCleanup = await game.stonetop?.macroModules?.timeline?.();
    const steadingTl = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
    const tlRowsCleared = tlCleanup ? await clearTestTimelineRows(tlCleanup, steadingTl) : 0;
    if (tlRowsCleared) console.log(`[TEST] Took ${tlRowsCleared} seeded row(s) off Stonetop's timeline.`);
    // And the seeded Ages off the world's list (by id): the GM's own Ages stay.
    const agesCleared = await clearTestAges(tlCleanup);
    if (agesCleared) console.log(`[TEST] Took ${agesCleared} seeded Age(s) off the timeline.`);

    // Prune the matching Chronicle pages (the test PCs + the example expedition) so the
    // compiled Chronicle keeps no stale test content. Pages carry the stable chronicleKey
    // the compiler stamps: the actor id, or "expedition:<id>". The Chronicle is a "The
    // Chronicle" journal FOLDER holding "Player Introductions" + "Expeditions"; an empty
    // journal (no real pages left) is removed, and an empty folder with it. Real pages
    // (other PCs, Spring Burst) aren't in killKeys, so they're left untouched.
    //
    // The Timeline journal lives in that folder too, one page per thread keyed
    // "timeline:<actor id>", so a test character's thread goes with them. A thread page the
    // seed STAMPED with the test flag goes even when its character is already gone (deleted by
    // hand), since the timeline keeps a deleted character's page on purpose.
    const killKeys = new Set([
      ...existing.map(a => a.id),
      ...existing.map(a => `timeline:${a.id}`),
      ...testExpIds.map(id => `expedition:${id}`),
    ]);
    const pruneJournal = async (journal) => {
      if (!journal) return;
      const pageIds = (journal.pages ?? [])
        .filter(p => killKeys.has(p.getFlag?.(FLAG_SCOPE, "chronicleKey"))
          || (p.type === "timeline" && p.getFlag?.(FLAG_SCOPE, TEST_FLAG)))
        .map(p => p.id);
      if (pageIds.length) await journal.deleteEmbeddedDocuments("JournalEntryPage", pageIds);
      // The Timeline journal keeps the world's custom tags as a flag, so it stays even with no
      // pages left: deleting it would take every tag the table made with it.
      const holdsTags = tlCleanup?.TIMELINE_TAGS_FLAG && journal.getFlag?.(FLAG_SCOPE, tlCleanup.TIMELINE_TAGS_FLAG);
      if (!journal.pages?.size && !holdsTags) await journal.delete();
    };
    const folder = game.folders?.find(f => f.type === "JournalEntry" && f.name === "The Chronicle");
    if (folder) {
      for (const journal of [...folder.contents]) await pruneJournal(journal);
      if (!folder.contents.length) await folder.delete();
    }
    // Legacy single "The Chronicle" journal (pre-folder structure), if one lingers.
    for (const j of (game.journal?.contents ?? []).filter(j => !j.folder && j.name === "The Chronicle")) {
      await pruneJournal(j);
    }

    // Delete any seeded test world items — the "Moves"/"Items" folder content this macro
    // creates, plus any NPC/Move/Insert fixtures left by older versions. (The now-empty
    // "Moves"/"Items"/"Monster" folders are pruned in the flagged-folder sweep below.)
    const testItems = game.items.filter(i => i.getFlag(FLAG_SCOPE, TEST_FLAG));
    if (testItems.length) await Item.deleteDocuments(testItems.map(i => i.id));

    // Delete the seeded test threats and sites. Each is a PAGE of the steading's single
    // "<name> Threats" / "<name> Sites" journal, so drop just the isTest pages plus any scene
    // Note pins that point at them — pins key on entryId + pageId since siblings share the
    // entry, mirroring gm-prep-page-store.deleteGmPrepPage. Prep the GM wrote by hand is left
    // alone; if ours were the last pages, the emptied journal goes too and the steading's
    // pointer with it (setFlag MERGES and can't drop a key, hence the explicit dropKey deletion).
    //
    // One sweep for both families, matching the one seeder above and the one store the system
    // builds both families out of.
    const steadingThreats = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
    const threatsEntryId  = readSteadingFlags(steadingThreats)?.threatsEntryId ?? null;
    const sweepTestPrepPages = async (pageType, entryFlagId) => {
      const entryId = readSteadingFlags(steadingThreats)?.[entryFlagId] ?? null;
      const entry   = entryId ? game.journal?.get(entryId) : null;
      if (!entry) return 0;
      const killPageIds = new Set(entry.pages
        .filter(p => p.type === pageType && p.getFlag?.(FLAG_SCOPE, TEST_FLAG))
        .map(p => p.id));
      if (killPageIds.size) {
        for (const scene of (game.scenes ?? [])) {
          const noteIds = scene.notes
            .filter(n => n.entryId === entry.id && killPageIds.has(n.pageId))
            .map(n => n.id);
          if (noteIds.length) await scene.deleteEmbeddedDocuments("Note", noteIds).catch(() => {});
        }
        await entry.deleteEmbeddedDocuments("JournalEntryPage", [...killPageIds]);
      }
      if (!entry.pages?.size) {
        await entry.delete().catch(() => {});
        await steadingThreats?.update(dropKey(`flags.${FLAG_SCOPE}.steading.${entryFlagId}`));
      }
      return killPageIds.size;
    };
    let testThreatCount = await sweepTestPrepPages("threat", "threatsEntryId");
    const testSiteCount = await sweepTestPrepPages("site",   "sitesEntryId");

    // Legacy sweep: an earlier version of this macro filed each threat as its OWN JournalEntry
    // in a "<name> Threats" FOLDER — a shape the Threats tab never read. Remove any that linger
    // (and their pins) so a world seeded by that version comes back clean.
    const legacyThreatEntries = (game.journal?.contents ?? []).filter(
      j => j.id !== threatsEntryId && j.getFlag(FLAG_SCOPE, "threat") && j.getFlag(FLAG_SCOPE, TEST_FLAG));
    if (legacyThreatEntries.length) {
      const killEntryIds = new Set(legacyThreatEntries.map(e => e.id));
      for (const scene of (game.scenes ?? [])) {
        const noteIds = scene.notes.filter(n => killEntryIds.has(n.entryId)).map(n => n.id);
        if (noteIds.length) await scene.deleteEmbeddedDocuments("Note", noteIds).catch(() => {});
      }
      await JournalEntry.deleteDocuments([...killEntryIds]);
      testThreatCount += killEntryIds.size;
    }

    // Take the fixture back off the relationship map, WITHOUT deleting the map. The map is the
    // world's own (given to it at setup, and what the steading sheet's tab opens on); this macro
    // writes its boards and does not own the entry, so what comes off here is what was written on.
    //
    // WHICH IS WHICH IS A FLAG ON EACH PAGE. Every board the fixture wrote carries the test flag:
    // the "Test" board, which the fixture also MADE and so deletes outright, and the village and
    // party boards, which the system made and which are emptied and left in place with their own
    // marks intact. A board the table drew carries no such flag and is not touched at all.
    //
    // ⚠ EMPTIED IN TWO WRITES, for the reason the fixture wrote them in two: an update MERGES, so
    // handing a board an empty graph leaves every node it had exactly where it was. The flag is
    // dropped through dropKey first and then written back whole.
    //
    // AND A MAP THIS MACRO MADE ITSELF is deleted entry and all: the world had none when the
    // fixture ran, so that map is the fixture's and nothing of the table's was ever on it. The maps
    // folder goes with it, but only if that map was the last thing in it.
    const testMaps = [];
    let testMapPages = 0;
    const emptiedGraph = { version: RELMAP_VERSION, shape: "ring", nodes: {}, edges: {}, groups: {} };
    for (const j of [...(game.journal?.contents ?? [])]) {
      if (!j.getFlag(FLAG_SCOPE, "relationshipMap")) continue;
      if (j.getFlag(FLAG_SCOPE, TEST_FLAG)) {
        testMaps.push(j);
        await j.delete();
        continue;
      }
      for (const page of [...(j.pages?.contents ?? [])]) {
        if (!page.getFlag(FLAG_SCOPE, TEST_FLAG)) continue;
        testMapPages++;
        const isSystemBoard = page.getFlag(FLAG_SCOPE, "relationshipPartyBoard")
          || page.getFlag(FLAG_SCOPE, "relationshipVillageBoard");
        // The board the fixture ADDED. Nothing of the table's was ever on it.
        if (!isSystemBoard) {
          await page.delete();
          continue;
        }
        // The graph AND the fixture's own mark, both dropped rather than overwritten: a flag set
        // back to `false` is a key of ours left on the table's document for ever.
        await page.update({
          ...dropKey(`flags.${FLAG_SCOPE}.relationshipMap`),
          ...dropKey(`flags.${FLAG_SCOPE}.${TEST_FLAG}`),
        });
        const restore = { flags: { [FLAG_SCOPE]: { relationshipMap: emptiedGraph } } };
        // The village board's ledger is emptied with it, so the next open can seat the world's real
        // residents: a ledger still naming the deleted test villagers would offer nobody at all.
        if (page.getFlag(FLAG_SCOPE, "relationshipVillageBoard")) {
          restore.flags[FLAG_SCOPE].relationshipVillageBoard = { seated: [] };
        }
        await page.update(restore);
      }
    }
    const mapsFolder = game.folders?.find(f => f.type === "JournalEntry" && f.name === "Relationship Maps");
    if (mapsFolder && !mapsFolder.contents.length) await mapsFolder.delete().catch(() => {});

    // Defensive: only delete ids that still exist, so a hand-deletion (or any race that
    // slips past the re-entrancy guard) can't throw "Actor id … does not exist".
    const liveIds = existing.map(a => a.id).filter(id => game.actors.has(id));
    // A test settlement made from no roster row (the Hillfolk band) keeps Stonetop's standing with it
    // under its own ACTOR ID, which would outlive the sheet: taken off here, while the id is still known.
    const steadingRels = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
    const settlementRelKill = {};
    for (const a of existing.filter(x => x.type === "settlement")) {
      if (steadingRels?.system?.relationships?.[a.id] !== undefined) {
        Object.assign(settlementRelKill, dropKey(`system.relationships.${a.id}`));
      }
    }
    if (Object.keys(settlementRelKill).length) await steadingRels.update(settlementRelKill);
    // A settlement sheet of the GM's own (one this macro left alone, say their Marshedge) has the
    // test neighbors on its Residents, filed there by their Home. A deleted NPC's row stays on the
    // table under its cached name (settlement-residents.js#plannedResidents), so take ours off
    // first, while their uuids are still known. The test sheets go with the actors below. Through
    // the system's own editSettlementList where it is handed over, so this write takes its turn
    // with a residents sync still in flight rather than landing on top of it.
    const goneUuids = new Set(existing.map(a => a.uuid));
    const residentsApi = await game.stonetop?.macroModules?.settlementResidents?.();
    for (const sheet of game.actors.filter(a => a.type === "settlement" && !a.getFlag(FLAG_SCOPE, TEST_FLAG))) {
      const dropOurs = rows => {
        const kept = rows.filter(r => !goneUuids.has(r?.uuid));
        if (kept.length === rows.length) return false;
        rows.splice(0, rows.length, ...kept);
      };
      if (residentsApi?.editSettlementList) {
        await residentsApi.editSettlementList(sheet, "residents", dropOurs);
      } else {
        const rows = (sheet.system?.residents ?? []).map(r => ({ ...r }));
        if (dropOurs(rows) !== false) await sheet.update({ "system.residents": rows });
      }
    }
    // Their tokens first, on every scene: a token outlives the actor it was made from, and what is
    // left is a nameless figure the GM has to find and delete by hand. The road party and its
    // hidden ambush (seedRoadScene) carry the test flag; anything else made from a test actor (a
    // test monster Deploy put down, a test character dragged on) goes by its actor id.
    const goneActorIds = new Set(liveIds);
    // One delete per scene, all sent together: no scene's tokens wait on another's.
    const tokenSweeps = [...(game.scenes ?? [])]
      .map(scene => [scene, scene.tokens
        .filter(t => t.getFlag?.(FLAG_SCOPE, TEST_FLAG) || (t.actorId && goneActorIds.has(t.actorId)))
        .map(t => t.id)])
      .filter(([, ids]) => ids.length);
    await Promise.all(tokenSweeps.map(([scene, ids]) => scene.deleteEmbeddedDocuments("Token", ids)));
    const tokenCount = tokenSweeps.reduce((sum, [, ids]) => sum + ids.length, 0);
    if (tokenCount) console.log(`[TEST] Took ${tokenCount} test token(s) off the scenes.`);
    if (liveIds.length) await Actor.deleteDocuments(liveIds);

    // Strip the steading's test Residents / Neighbors / Players (anything tagged isTest),
    // leaving members the GM added by hand untouched. The singleton actor is never deleted.
    const steadingDel  = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
    const steadingFlags = readSteadingFlags(steadingDel);
    let strayPeople = 0;
    if (steadingFlags) {
      let memberChanged = false;
      for (const key of ["residents", "neighbors", "players"]) {
        const arr = steadingFlags[key];
        if (!Array.isArray(arr)) continue;
        const next = arr.filter(m => !m?.isTest);
        if (next.length !== arr.length) { steadingFlags[key] = next; memberChanged = true; }
      }
      // Legacy sweep: earlier versions seeded Residents/Neighbors as plain-TEXT rows, and the
      // ready-hook migration (steading-people.js#migrateSteadingPeople) rewrote each of those
      // into an NPC actor + pointer row on the next world load — dropping `isTest` in the
      // process, so neither the row filter above nor the actor sweep can see them and every
      // re-run would stack another copy of the village. Recognise a stray by matching one of
      // our fixtures EXACTLY: same name, sitting in a people folder, and carrying the three
      // columns migration copied verbatim. An NPC the GM wrote would have to match all of
      // that to be caught, at which point it IS one of ours.
      const FIXTURE_PEOPLE  = new Map([...STEADING_TEST_RESIDENTS, ...STEADING_TEST_NEIGHBORS].map(p => [p.name, p]));
      const PEOPLE_FOLDER_NAMES = new Set(["Residents of Stonetop", "Neighbors of Stonetop"]);
      const strayIds = new Set();
      for (const key of ["residents", "neighbors"]) {
        const arr = steadingFlags[key];
        if (!Array.isArray(arr)) continue;
        const next = arr.filter(row => {
          const actor = (row?.id ? game.actors.get(row.id) : null)
            ?? (row?.uuid ? game.actors.find(a => a.uuid === row.uuid) : null);
          const seed  = actor ? FIXTURE_PEOPLE.get(actor.name) : null;
          // No actor (already deleted, or a legacy text row) or a name we never seeded: keep.
          if (!actor || !seed) return true;
          if (actor.getFlag(FLAG_SCOPE, TEST_FLAG)) return true;   // ours, and already handled
          if (!PEOPLE_FOLDER_NAMES.has(actor.folder?.name)) return true;
          const s = actor.system ?? {};
          if ((s.occupation ?? "") !== (seed.occupation ?? "")) return true;
          if ((s.traits ?? "")     !== (seed.traits ?? ""))     return true;
          if ((s.relations ?? "")  !== (seed.relations ?? ""))  return true;
          strayIds.add(actor.id);
          return false;
        });
        if (next.length !== arr.length) { steadingFlags[key] = next; memberChanged = true; }
      }
      if (strayIds.size) await Actor.deleteDocuments([...strayIds]);
      strayPeople = strayIds.size;

      // Clear the seeded formatted Notes only while they still hold this exact test
      // content (leave notes the GM has since edited alone).
      if (steadingFlags.notes === TEST_STEADING_NOTES) { steadingFlags.notes = ""; memberChanged = true; }
      // The seeded Plans, by their id prefix (see TEST_PLANS): plans the table wrote stay, ticks and all.
      if (Array.isArray(steadingFlags.plans)) {
        const ownPlans = steadingFlags.plans.filter(pl => !String(pl?.id ?? "").startsWith(TEST_PLAN_ID_PREFIX));
        if (ownPlans.length !== steadingFlags.plans.length) { steadingFlags.plans = ownPlans; memberChanged = true; }
      }
      // The seeded custom improvement, by its fixed slug (see TEST_CUSTOM_IMPROVEMENT); its ticks go
      // with the hold tray's improvements below, through a deletion, since setFlag merges objects.
      if (Array.isArray(steadingFlags.customImprovements)) {
        const ownCustom = steadingFlags.customImprovements.filter(d => d?.slug !== TEST_CUSTOM_IMPROVEMENT_SLUG);
        if (ownCustom.length !== steadingFlags.customImprovements.length) { steadingFlags.customImprovements = ownCustom; memberChanged = true; }
      }
      if (memberChanged) await steadingDel.setFlag(FLAG_SCOPE, "steading", steadingFlags);

      // Take the seeded hold tray back down. Each of the four held states goes only while it
      // still holds EXACTLY what was seeded — a Fortunes advantage promised by something else,
      // a muster raised in a season the table has since played, a blessing granted for a
      // different season, or a winter debt of the table's own figure all belong to the
      // campaign now and are left alone.
      //
      // The four IMPROVEMENTS go too, but only while they still carry the fixture's own
      // signature: `applied: null` (this macro granted nothing) with a full requirement array.
      // A steading that has since really built its Inn has an `applied` record of what that
      // grant did, and that one is the village's history rather than our demo.
      //
      // The season CLOCK is left stamped either way. It is what the seeded Chronicle entries
      // and the expeditions logged "last season" are dated against, so un-stamping it here
      // would leave the world's own history reading against a season it no longer admits to.
      // It is also a single control in the steading header for the GM to move.
      //
      // setFlag can't drop a key, so each goes through an explicit deletion (dropKey).
      const holdKill = {};
      const holdBase = `flags.${FLAG_SCOPE}.steading`;
      if (steadingFlags.fortunesAdvantage?.source === TEST_HOLD_FORTUNES_SRC) {
        Object.assign(holdKill, dropKey(`${holdBase}.fortunesAdvantage`));
      }
      const seededStamp = steadingDel.getFlag(FLAG_SCOPE, "seasonsCurrent");
      const seededKey   = seededStamp?.season
        ? `${Number(seededStamp.year) || 1}:${seededStamp.season}`
        : null;
      if (steadingFlags.torsBlessing && steadingFlags.torsBlessing === seededKey) {
        Object.assign(holdKill, dropKey(`${holdBase}.torsBlessing`));
      }
      const heldMuster = steadingFlags.musterHold;
      if (heldMuster?.defenses === true && seededStamp?.season
          && heldMuster.season === seededStamp.season
          && Number(heldMuster.year) === (Number(seededStamp.year) || 1)) {
        Object.assign(holdKill, dropKey(`${holdBase}.musterHold`));
        // The seeded muster took the +1 Defenses, so dropping it has to give that point back
        // the way standing it down would. Otherwise the cleanup leaves a stat one too high
        // with nothing left on the sheet to explain it.
        const defNow = Number(
          foundry.utils.getProperty(steadingFlags, "system.stats.defenses.value")
          ?? foundry.utils.getProperty(steadingDel.system, "stats.defenses.value")
          ?? 0);
        holdKill["system.stats.defenses.value"] = defNow - 1;
        holdKill[`${holdBase}.system.stats.defenses.value`] = defNow - 1;
      }
      // Winter's debt, on the same rule: only while it is still the fixture's own number. A
      // table that rolled their own 7-9 has a figure that means something, and it is stored
      // rather than derived, so nothing else would ever clear it for them.
      if (steadingFlags.winterDebt?.amount === TEST_HOLD_WINTER_DEBT
          && String(steadingFlags.winterDebt?.stamp ?? "").endsWith(":winter")) {
        Object.assign(holdKill, dropKey(`${holdBase}.winterDebt`));
      }
      // The fixture's own improvements, by their signature: completed, `applied: null` (it ran
      // no grants, so there are none to take back), and a requirement array of exactly the shape
      // it writes. Two shapes now — the all-ticked one, and the militia's two trained tactics —
      // so a militia the table drilled itself is not mistaken for ours and swept away.
      const fixtureR = (slug, r) => {
        if (!Array.isArray(r)) return false;
        // The militia's shape counts for the militia and for nothing else: an inn that happened
        // to hold six boxes in that pattern is not this fixture's, and must not be swept away.
        if (slug === "wellTrainedMilitia") {
          return r.length === TEST_MILITIA_R.length && r.every((v, i) => v === TEST_MILITIA_R[i]);
        }
        return r.length === 16 && r.every(Boolean);
      };
      for (const slug of [...TEST_HOLD_IMPROVEMENTS, ...TEST_SEASON_IMPROVEMENTS]) {
        const entry = steadingFlags.improvements?.[slug];
        if (!entry?.completed || entry.applied !== null) continue;
        if (!fixtureR(slug, entry.r)) continue;
        Object.assign(holdKill, dropKey(`${holdBase}.improvements.${slug}`));
      }
      if (steadingFlags.improvements?.[TEST_CUSTOM_IMPROVEMENT_SLUG]) {
        Object.assign(holdKill, dropKey(`${holdBase}.improvements.${TEST_CUSTOM_IMPROVEMENT_SLUG}`));
      }
      // The content guidelines, only while every box still holds exactly the seed: a table that
      // has written its own lines into them has made them theirs.
      if (sameGuidelines(steadingFlags.contentGuidelines)) {
        Object.assign(holdKill, dropKey(`${holdBase}.contentGuidelines`));
      }
      if (Object.keys(holdKill).length) await steadingDel.update(holdKill);

      // Clear the seeded "Other Settlements" ratings. Everything else this macro writes
      // rides on a document it deletes; these live in the singleton steading's
      // `system.relationships` and would otherwise outlive every cleanup. Same rule as the
      // Notes above: a slug is dropped only while it still holds EXACTLY what was seeded,
      // so a rating the GM has since moved (or a note they extended) is theirs and stays.
      // An update MERGES, so a key is removed with an explicit deletion (dropKey) rather than by
      // writing the object back without it.
      const relKill = {};
      for (const [slug, seed] of Object.entries(TEST_SETTLEMENT_RELS)) {
        const stored = steadingDel.system?.relationships?.[slug];
        if (stored === undefined) continue;
        if (!sameRelEntry(stored, buildRelEntry(seed))) continue;
        Object.assign(relKill, dropKey(`system.relationships.${slug}`));
      }
      if (Object.keys(relKill).length) await steadingDel.update(relKill);

      // Unmark the seeded debility, on the mirror image of the rule that set it: it goes only
      // while it is still the ONLY one marked, which is the state this macro leaves behind. A
      // steading that has since taken a second debility has a history of its own, and the one
      // this macro marked is no longer distinguishable from one the table earned.
      const debilityMarked = (id) => {
        const mirrored = foundry.utils.getProperty(steadingFlags, `system.attributes.debilities.options.${id}.value`);
        return mirrored !== undefined
          ? !!mirrored
          : !!foundry.utils.getProperty(steadingDel.system, `attributes.debilities.options.${id}.value`);
      };
      const stillOurs = TEST_DEBILITIES.filter(debilityMarked);
      if (stillOurs.length === 1 && stillOurs[0] === TEST_DEBILITY) {
        await steadingDel.update({
          [`system.attributes.debilities.options.${TEST_DEBILITY}.value`]:                              false,
          [`flags.${FLAG_SCOPE}.steading.system.attributes.debilities.options.${TEST_DEBILITY}.value`]: false,
        });
      }
      // Legacy: the "<name> Threats" FOLDER an older version of this macro created, plus the
      // steading's stale pointer to it. Dropped once it's empty; setFlag MERGES (can't drop a
      // key), so the pointer is cleared with an explicit deletion (dropKey). Left intact when the GM
      // has filed something of their own there.
      const threatsFolder = steadingFlags.threatsFolderId ? game.folders?.get(steadingFlags.threatsFolderId) : null;
      if (threatsFolder && !threatsFolder.contents.length) {
        await threatsFolder.delete().catch(() => {});
        await steadingDel.update(dropKey(`flags.${FLAG_SCOPE}.steading.threatsFolderId`));
      }
    }

    // Strip the seeded "I wonder..." questions from the GM Toolkit. Like the steading, the
    // toolkit is a SINGLETON the macro never creates or deletes (hooks/StonetopSingleton.js
    // refuses the delete outright), and its list rides on a document nothing else here takes
    // down, so without this pass every re-run would leave the last run's fifteen questions
    // behind and stack fifteen more on top. A row goes only while it still matches its seed
    // exactly (see sameWonder) — one the GM reworded, answered or ticked is theirs and stays.
    const foundDel = unseededWonders();
    let wonderCount = 0;
    if (foundDel) {
      const { toolkit: toolkitDel, rows, keep } = foundDel;
      wonderCount = rows.length - keep.length;
      if (wonderCount) await toolkitDel.update({ "system.wonders": keep });
    }

    // Strip the seeded Encounters from the same singleton, on the id prefix that tags them (see
    // TEST_ENCOUNTER_ID_PREFIX). Bundles the GM built themselves carry a random id and are left
    // alone. This has to happen even though every document a seeded bundle points AT is deleted
    // moments later: an encounter is a list of pointers, and orphaned pointers don't tidy
    // themselves up — they just render as unresolved rows for ever.
    const toolkitEnc = foundDel?.toolkit ?? game.actors?.find(a => a.type === GM_TOOLKIT_TYPE) ?? null;
    let encounterCount = 0;
    if (toolkitEnc) {
      const encList = Array.isArray(toolkitEnc.system?.encounters) ? toolkitEnc.system.encounters : [];
      const encKeep = encList.filter(e => !String(e?.id ?? "").startsWith(TEST_ENCOUNTER_ID_PREFIX));
      encounterCount = encList.length - encKeep.length;
      if (encounterCount) await toolkitEnc.update({ "system.encounters": encKeep });
    }

    // And the seeded Expeditions off the same singleton, on their own id prefix. The same
    // argument applies twice over: the card points at documents that are about to be deleted,
    // AND it points at a trip in the `expeditionAnswers` log that the pass above has just
    // emptied. Leaving one behind would leave a card of unresolved rows with a Run button that
    // silently mints a brand new trip. Cards the GM prepped themselves carry a random id and
    // are left alone, trip pointer and all.
    let expeditionCount = 0;
    if (toolkitEnc) {
      const expList = Array.isArray(toolkitEnc.system?.expeditions) ? toolkitEnc.system.expeditions : [];
      const expKeep = expList.filter(e => !String(e?.id ?? "").startsWith(TEST_EXPEDITION_ID_PREFIX));
      expeditionCount = expList.length - expKeep.length;
      if (expeditionCount) await toolkitEnc.update({ "system.expeditions": expKeep });
    }

    // Sweep up the old "Stonetop Test Fixtures" folders if a prior run left them behind and
    // they're now empty. (The "PCs" folder is left alone — it may hold real characters; the
    // steading singleton is never touched.)
    for (const type of ["Actor", "Item"]) {
      const f = game.folders?.find(x => x.type === type && x.name === "Stonetop Test Fixtures");
      if (f && !f.contents.length) await f.delete();
    }
    // Prune our own flagged test folders ("Moves"/"Items" Item folders and the "Monster"
    // Actor folder) now that their contents are gone. Only folders this macro created (isTest)
    // and now empty are removed, so a same-named folder the GM made by hand is left intact.
    for (const type of ["Actor", "Item"]) {
      for (const f of (game.folders?.filter(x => x.type === type && x.getFlag(FLAG_SCOPE, TEST_FLAG)) ?? [])) {
        if (!f.contents.length) await f.delete();
      }
    }
    ui.notifications.info(`[TEST] Deleted ${existing.length} test actor(s), ${testItems.length} item(s), ${testThreatCount} threat(s), ${testSiteCount} site(s)${wonderCount ? `, ${wonderCount} "I wonder..." question(s)` : ""}${encounterCount ? `, ${encounterCount} prepared encounter(s)` : ""}${expeditionCount ? `, ${expeditionCount} prepped expedition(s)` : ""}${testMaps.length ? `, ${testMaps.length} relationship map(s)` : ""}${testMapPages ? `, ${testMapPages} relationship-map board(s) cleared` : ""}${strayPeople ? `, ${strayPeople} migrated resident/neighbor NPC(s) an older run left behind` : ""}, and their test data.`);
    return;
  }

  // ── Ask: max out the created characters' level? ────────────────────────
  // Only reached on the CREATE path (the delete branch above returns first). Three
  // outcomes: Max Level → climb every character to exhaustion, season by season; Level 1 → plain
  // freshly-created characters; dismiss (X) → cancel without creating anything. Defaults
  // to "Level 1" so a stray Enter doesn't kick off the slower climb.
  const maxLevel = await new Promise((resolve) => {
    let choice = null; // stays null if dismissed → treated as cancel
    new Dialog({
      title: "Create Test Characters",
      content: `<p>Create one <strong>[TEST]</strong> character per playbook (9 total).</p>`
             + `<p><strong>Max out their level?</strong> This drives the real level-up engine to climb each character until no move remains (level 20+), taking every reachable move, stat increase, invocation and mark along the way. The climb is played out season by season over the three years of the timeline, quick at first and slower later, so each character reaches the top in the third spring with a history behind them. It takes noticeably longer than a plain build.</p>`
             + `<p>Each character is also dealt a random spread of arcana, found and worked out over those years: the major arcana split evenly across the whole roster, plus 3 random minor arcana each.</p>`
             + `<p>Choose <em>Level 1</em> for plain, freshly-created characters.</p>`
             + `<p style="margin-top:8px; padding:8px 10px; border-left:3px solid #b58a3c; background:rgba(181,138,60,0.14); border-radius:3px;">`
             + `<i class="fas fa-triangle-exclamation" style="margin-right:6px; color:#b58a3c;"></i>`
             + `<strong>Maxing out the level takes a while.</strong> Climbing all nine characters through the level-up engine can run a minute or two, and Foundry may look frozen while it works. Please be patient and don't re-run the macro until it finishes.</p>`,
      buttons: {
        max: { icon: '<i class="fas fa-angles-up"></i>', label: "Max Level", callback: () => { choice = true; } },
        one: { icon: '<i class="fas fa-user"></i>',      label: "Level 1",   callback: () => { choice = false; } },
      },
      default: "one",
      close: () => resolve(choice),
    }).render(true);
  });
  if (maxLevel === null) { ui.notifications.info("[TEST] Creation cancelled: nothing was created."); return; }

  // ── Load pack ──────────────────────────────────────────────────────────
  const pack = game.packs.get(PACK_ID);
  if (!pack) { ui.notifications.error(`Pack not found: ${PACK_ID}`); return; }

  const allDocs      = await pack.getDocuments();
  const playbookDocs = allDocs.filter(d =>
    d.type === "playbook" && !SKIP_PLAYBOOKS.has(d.name?.toLowerCase()));
  const allMoveDocs  = allDocs.filter(d => d.type === "move" && d.system?.playbook);
  // Arcana were split into their own (GM-only) compendium; the Major/Minor
  // folder ids are preserved across the move.
  const arcanaPack   = game.packs.get(ARCANA_PACK_ID);
  const arcanaDocs   = arcanaPack ? await arcanaPack.getDocuments() : [];
  const majorArcana  = arcanaDocs.filter(d => (d.folder?.id ?? d.folder) === MAJOR_FOLDER);
  const minorArcana  = arcanaDocs.filter(d => (d.folder?.id ?? d.folder) === MINOR_FOLDER);

  // The two cards Book I works through as examples: the old scroll case that teaches Laoj
  // Daveth's Galvanic Infusion (p.58) and Noruba's Ice Sphere (p.61). Both also ship in the
  // arcana compendium, and the Seeker gets HOMEBREW copies of them (see seedHomebrewArcana
  // below), so the shipped originals are held out of her draw — the same card twice on one
  // Arcana tab reads as a bug rather than as a fixture. Keyed by shipped slug.
  const EXAMPLE_ARCANA  = { major: "norubas-ice-sphere", minor: "old-scroll-case" };
  const EXAMPLE_SLUGS   = new Set(Object.values(EXAMPLE_ARCANA));
  const notAnExample    = (d) => !EXAMPLE_SLUGS.has(d?.flags?.stonetop?.slug);
  const SEEKER_SLUG     = "the-seeker";
  const playbookSlugOf  = (a) => a?.system?.playbook?.slug
    || a?.items?.find(i => i.type === "playbook")?.system?.slug || "";

  // ── Build selections object for one playbook ───────────────────────────
  function buildSelections(pbDoc) {
    const f    = pbDoc.flags?.stonetop ?? {};
    const slug = pbDoc.system?.slug ?? "";
    // This fork's slugs are prefixed "the-"; the PRESET table is keyed by the short slug.
    const preset  = PRESET[slug.replace(/^the-/, "")] ?? DEFAULT_PRESET;

    // Background
    const bgs    = f.backgrounds ?? [];
    // A PRESET may name its background (the Would-Be Hero's Destined); otherwise the first, as ever.
    const selBg  = (preset.background && bgs.find(b => b.slug === preset.background)) || pick(bgs);
    const bSlug  = selBg?.slug ?? "";
    // The background's move grants: its flat `moves` list plus whichever option a
    // move-applying `setup.choices` entry lands on (A Life of Crime grants Burgle OR
    // Light Fingers). `pick` is deterministic, so recomputing it here matches the value
    // bsChoices settles on further down — this just needs it before the move picks.
    const bgMoveNames = new Set(selBg?.moves ?? []);
    for (const c of ((selBg?.setup?.choices) ?? [])) {
      if (c.apply !== "move" || !c.key) continue;
      const chosen = pick(c.options ?? [])?.value;
      if (chosen) bgMoveNames.add(chosen);
    }

    // Instinct — one of two paths (see PRESET). When the preset names an
    // `instinctWord`, select the matching built-in suggestion from the playbook's
    // `instincts` list and compose the sheet's "Word — Description" value from it
    // (mirroring composeInstinct in module/utils/strings.js), so the character reads
    // as having picked a suggestion. Otherwise the character wrote their own: compose the
    // same "Word — Description" value from the preset's one-word `instinct` (reduced to a
    // single token by oneWord — the sheet/onboarding strip the custom word field to one
    // token) and its written `instinctDesc`, so the custom instinct fills BOTH halves the
    // sheet's custom fields expect. An `instinctWord` that no longer matches any suggestion
    // falls back to that word alone (no description), itself already one token.
    const INSTINCT_SEPARATOR = " — ";
    const oneWord = (s) => String(s ?? "").trim().split(/\s+/)[0] ?? "";
    const wantWord = String(preset.instinctWord ?? "").trim().toLowerCase();
    const matchOpt = wantWord
      ? (f.instincts ?? []).find(o => String(o?.word ?? "").trim().toLowerCase() === wantWord)
      : null;
    const instinctValue = matchOpt
      ? [matchOpt.word, matchOpt.description].map(s => String(s ?? "").trim()).filter(Boolean).join(INSTINCT_SEPARATOR)
      : [oneWord(preset.instinct ?? preset.instinctWord), String(preset.instinctDesc ?? "").trim()].filter(Boolean).join(INSTINCT_SEPARATOR);

    // Appearance — one option per line
    const appearance = {};
    (f.appearance ?? []).forEach((opts, i) => { appearance[String(i)] = pick(opts); });

    // Origin — first region. The character NAME comes from the PRESET, not the origin
    // name list, so each playbook always gets the same, recognizable character name.
    const selOrigin    = pick(f.origin ?? []);
    const originRegion = selOrigin?.region ?? "";
    const charName     = String(preset.name ?? "").trim();

    // Stats — the PRESET's fixed per-stat modifiers, so the same playbook always shows
    // the same stat line.
    const stats = Object.fromEntries(STAT_KEYS.map(k => [k, Number(preset.stats?.[k] ?? 0)]));

    // Possessions — pickCount is already the number to choose beyond the
    // preselected ones (e.g. Blessed: "Pick 2, in addition to your sacred
    // pouch"), and possAvail already excludes preselected slugs, so pick
    // pickCount directly — don't subtract preselected again.
    const rawPoss     = f.specialPossessions ?? {};
    const preselected = new Set(rawPoss.preselected ?? []);
    const possAvail   = (rawPoss.options ?? []).map(o => o.slug).filter(s => !preselected.has(s));
    const possessions = pickN(possAvail, rawPoss.pickCount ?? 0);

    // Possession sub-choices: "pick N" bundles (Weapons of war, Symbol of
    // authority…) and "choose 1 per line" flavor groups (the Blessed's sacred
    // pouch). Fill for every possession we own — selected or preselected — that
    // carries them, so the possession step reads complete and the sub-options
    // exercise the layout. Keyed possessionSlug → chosen sub-slugs.
    const ownedPossSlugs    = new Set([...preselected, ...possessions]);
    const possessionChoices = {};
    for (const opt of (rawPoss.options ?? [])) {
      if (!ownedPossSlugs.has(opt.slug)) continue;
      const subPicks = [];
      if (opt.choices?.options?.length) {
        subPicks.push(...pickN(opt.choices.options, opt.choices.pickCount ?? 0).map(o => o.slug));
      }
      for (const cg of (opt.choiceGroups ?? [])) {
        for (const sg of (cg.subgroups ?? [])) {
          const sgOpts = sg.options ?? [];
          if (!sgOpts.length) continue;
          if (sg.multiSelect) subPicks.push(...pickN(sgOpts, 1 + rng(sgOpts.length)).map(o => o.slug));
          else subPicks.push(pick(sgOpts).slug);
        }
      }
      if (subPicks.length) possessionChoices[opt.slug] = subPicks;
    }

    // Moves
    const movePickCount = parseMovePickCount(f.moves?.startingMovesNote);
    const pbMoves       = allMoveDocs.filter(d => {
      const pb = d.system?.playbook;
      return pb === pbDoc.name || pb?.name === pbDoc.name;
    });
    // "Either X OR Y" starting-move groups (e.g. the Heavy's Armored OR Uncanny
    // Reflexes) are granted separately via moveChoices, so keep them out of the
    // free-pick pool — mirroring the onboarding moves step.
    const choiceMoveNames = new Set((f.moves?.choices ?? []).flatMap(g => g.options ?? []));
    // Only moves the character is GUARANTEED to end up with can satisfy a free pick's
    // `requirement.moves` — an either/or option isn't guaranteed (one per group is taken),
    // so a Fox who picked Ambush must not be handed Parry & Riposte, which needs Skill at
    // Arms. Mirrors the onboarding moves step.
    const grantedNames  = new Set([
      ...pbMoves.filter(d => d.system?.isStartingMove && !choiceMoveNames.has(d.name)).map(d => d.name),
      ...bgMoveNames,
    ]);
    const eligible      = pbMoves.filter(d => {
      if (d.system?.isStartingMove)           return false;
      if (bgMoveNames.has(d.name))            return false;
      if (choiceMoveNames.has(d.name))        return false;
      if ((d.system?.requirement?.level ?? 1) > 1) return false;
      return (d.system?.requirement?.moves ?? []).every(r => grantedNames.has(r));
    });
    const moves = pickN(eligible, movePickCount).map(d => d.id);

    // "Either X OR Y" starting-move picks: choose one name per group, resolved to
    // its compendium id and keyed by group index, as the apply step expects.
    const moveByName  = new Map(pbMoves.map(d => [d.name, d]));
    const moveChoices = {};
    (f.moves?.choices ?? []).forEach((group, i) => {
      const chosenName = pick(group.options ?? []);
      const doc = moveByName.get(chosenName) ?? allMoveDocs.find(d => d.name === chosenName);
      if (doc) moveChoices[i] = doc.id;
    });

    // Lore — pick-type sections get random picks; text-type get placeholder answers
    const lorePicks = {};
    const loreTexts = {};
    for (const section of (f.lore ?? [])) {
      const textOpts = (section.options ?? []).filter(o => o.type === "text");
      const pickOpts = (section.options ?? []).filter(o => o.type !== "text");
      if (textOpts.length) {
        for (const opt of textOpts) {
          const k = `${section.slug}:${opt.slug}`;
          loreTexts[k] = answerFor(`lore:${k}`, opt.description);
        }
      } else if (pickOpts.length) {
        const n = parseLorePickMin(section.description);
        for (const opt of pickN(pickOpts, n)) lorePicks[`${section.slug}:${opt.slug}`] = 1;
      }
    }

    // Background setup (choices, free-text fields, neighbor traits + picks)
    const bsChoices        = {};
    const bsTexts          = {};
    const bsNeighborTraits = {};
    const bsNeighborPicks  = {};
    const setup = selBg?.setup ?? null;
    if (setup) {
      for (const c of (setup.choices ?? []))
        bsChoices[c.key] = pick(c.options ?? [{ value: "" }])?.value ?? "";
      for (const t of (setup.texts ?? []))
        bsTexts[t.key] = answerFor(`text:${t.key}`, t.placeholder ?? t.label);
      // Free-text per-neighbor trait fields (e.g. the Ranger's hometown neighbors).
      for (const n of (setup.neighbors ?? []))
        if (n.traitKey) bsNeighborTraits[n.traitKey] = answerFor(`neighbor:${n.traitKey}`, n.traitLabel);
      for (const nc of (setup.neighborChoices ?? []))
        bsNeighborPicks[nc.key] = pickN(nc.options ?? [], nc.count ?? 2).map(o => o.value);
    }

    // Background move choices (e.g. Seeker "Well Versed in…")
    const backgroundChoices = {};
    for (const choice of (selBg?.moveChoices ?? [])) {
      const key = choice.move ?? choice.slug ?? choice.label ?? "";
      if (!key) continue;
      backgroundChoices[key] = {
        label: choice.label ?? key,
        value: choice.value ?? pick(choice.options ?? [""]),
      };
    }

    // Beast-Bonded markable actions (the Ranger): mark the level-1 allotment so the
    // background step reads complete (allowed = milestone levels reached at 1st).
    const markable = selBg?.markableActions;
    const markedActions = markable?.options?.length
      ? pickN(markable.options, (markable.levels ?? [1]).filter(l => l <= 1).length).map(o => o.slug)
      : [];

    const sel = {
      name: charName, backgroundSlug: bSlug, instinctValue,
      appearance, originRegion, stats, possessions, possessionChoices, moves, moveChoices,
      backgroundSetup: { choices: bsChoices, texts: bsTexts, neighborTraits: bsNeighborTraits, neighborPicks: bsNeighborPicks },
      backgroundChoices,
      markedActions,
      lore: { picks: lorePicks, texts: loreTexts },
      notes: TEST_PC_NOTES[slug.replace(/^the-/, "")] ?? "",
    };

    // ── Playbook-specific fields ─────────────────────────────────────────

    // The Blessed (Initiate background only): choose 2–3 initiates
    if (slug === "the-blessed" && bSlug === "initiate") {
      const initData = bgs.find(b => b.slug === "initiate")?.choices ?? {};
      const [mn, mx] = initData.count?.length ? [Math.min(...initData.count), Math.max(...initData.count)] : [2, 3];
      const cnt = mn + rng(mx - mn + 1);
      const initOpts = initData.options ?? [];
      sel.initiates      = pickN(initOpts, cnt).map(o => o.slug);
      // Each chosen initiate also needs its choiceRows answered (pronoun + the
      // remaining rows), or the initiates step reads as incomplete.
      sel.initiateDetails = {};
      for (const iSlug of sel.initiates) {
        const opt = initOpts.find(o => o.slug === iSlug);
        if (!opt) continue;
        const det = { rows: {} };
        (opt.choiceRows ?? []).forEach((row, rowIdx) => {
          const value = pick(row.options ?? [""]);
          if (row.type === "pronoun") det.pronoun = value;
          else det.rows[rowIdx] = value;
        });
        sel.initiateDetails[iSlug] = det;
      }
    }

    // The Lightbearer: pick startingCount invocations
    if (slug === "the-lightbearer") {
      const inv = f.invocations ?? {};
      sel.invocations = pickN(inv.options ?? [], inv.startingCount ?? 2).map(o => o.slug);
    }

    // The Marshal: build crew with background tag + additionalTagCount more tags
    if (slug === "the-marshal") {
      const crew   = f.crew ?? {};
      const bgTag  = crew.backgroundTags?.[bSlug] ?? null;
      const pool   = (crew.availableTags ?? []).filter(t => t !== bgTag);
      sel.crew = {
        name:    pick(["The Stonetop Irregulars", "The Hearthwatch", "Brennan's Old Company"]),
        tags:    pickN(pool, crew.additionalTagCount ?? 2),
        instinct: pick(crew.instincts ?? [""]),
        cost:     pick(crew.costs ?? [""]),
      };
    }

    // The Ranger: pick animal companion type and traits
    if (slug === "the-ranger") {
      const ac   = f.animalCompanion ?? {};
      const type = pick(ac.types ?? [{ slug: "predator", pickCount: 3, traits: [], examples: "wolf" }]);
      // `kind` is a required free-text field; the sheet seeds suggestions from the
      // type's comma-separated `examples` (trailing punctuation stripped), so pick one.
      const kindOpts = String(type.examples ?? "")
        .replace(/[.…]+$/g, "").split(",").map(s => s.trim()).filter(Boolean);
      sel.animalCompanion = {
        type:    type.slug,
        kind:    kindOpts.length ? pick(kindOpts) : "Wolf",
        name:    pick(["Bramble", "Ash", "Whistle", "Old Greycoat", "Pip"]),
        traits:  pickN(type.traits ?? [], type.pickCount ?? 3),
        instinct: pick(ac.instincts ?? [""]),
        cost:     pick(ac.costs ?? [""]),
      };
    }

    // The Seeker: assign major arcanum + draw 3 minor arcana.
    // On the Max-Level path this is skipped: the post-creation pass below scatters
    // arcana across the WHOLE roster (Seeker included), so applying the Seeker's
    // deterministic onboarding draw here as well would double it up.
    // Both draws skip the book's two example cards: she is handed homebrew copies of
    // exactly those, and one card can't be on her tab twice.
    if (slug === SEEKER_SLUG && !maxLevel) {
      const major = pick(majorArcana.filter(notAnExample));
      const drawn = pickN(minorArcana.filter(notAnExample), 3);
      sel.arcana = {
        major:      major?.flags?.stonetop?.slug,
        minorDraw:  drawn.map(d => d.flags?.stonetop?.slug),
        minorRoles: {
          mastered: drawn[0]?.flags?.stonetop?.slug,
          found:    drawn[1]?.flags?.stonetop?.slug,
          lead:     drawn[2]?.flags?.stonetop?.slug,
        },
      };
    }

    return sel;
  }

  // ── Test custom move + follower ────────────────────────────────────────
  // Seed every created character with one player-authored custom "Other" move and
  // one custom follower, both filled out end-to-end, so the Moves tab's custom-move
  // card and the Followers tab's custom-follower card are exercised on every sheet
  // (mirroring how the arcana scatter touches every character). Both live ON the
  // actor — the move is an embedded `move` item (moveType "other", flagged
  // stonetop-pwd.custom), the follower is an actor flag under customFollowers — so the
  // re-run's Actor.deleteDocuments tears them down with the character; no separate
  // cleanup is needed.

  // Raw authoring input for addCustomMove — the same shape CustomMoveDialog._save
  // gathers. buildCustomMoveData forces moveType "other", the custom flag, and the
  // 10+/7-9/6- moveResults sub-object; we only supply raw fields. Every
  // field is populated so all of them render: a +WIS roll with all three result lines,
  // a 3-box resource track, the no-XP-on-miss toggle, and the passive HP/armor/load
  // bonuses.
  const TEST_CUSTOM_MOVE = {
    name: "This is a test",
    description: "A demonstration custom move seeded by the test-fixtures macro. It fills in every field "
               + "the custom-move dialog offers, so you can see how each one renders on a move card.\n\n"
               + "Delete it (or the whole [TEST] roster) whenever you're done looking.",
    rollType: "wis",
    results: {
      success: "You see exactly what a fully filled-out custom move looks like — roll result, outcome lines, resource track, and bonuses all on the card.",
      partial: "You see most of it, but something's a little off. Pick one field you'd tweak and note it.",
      failure: "The example glitches. The GM points out which part looks wrong — and since this move ignores misses, you don't mark XP.",
    },
    noXpOnMiss: true,
    resource: { title: "Test Charges", max: 3, labels: "Spark, Ember, Blaze" },
    hpBonus: "2",
    armorBonus: "1",
    loadBonus: "1",
  };

  // ── Test love letters (Book I p.569) ───────────────────────────────────
  // The four worked love-letter examples from the book, dealt across the roster (see
  // testLoveLettersFor) so the top-of-Moves "Love Letters" section is exercised across
  // everything the feature does:
  //   - Rhianna & Caradoc — shared list + "pick N" (the roll decides how many to pick),
  //     rendered as an interactive checklist on the card
  //   - Vahid & Blodwen  — distinct per-tier 10+/7-9/6- prose, no shared list
  //   - Blodwen also exercises noXpOnMiss (its 6- is the one example that does NOT mark XP)
  // All four carry a "signed" sign-off. Like the custom move they're embedded `move`
  // items living ON the actor — flagged stonetop-pwd.loveLetter (NOT custom, so no
  // player edit UI, and they never land in the "Other Moves" list) — so the re-run's
  // Actor.deleteDocuments tears them down with the character; no separate cleanup.
  //
  // Shaping mirrors buildLoveLetterData (module/actors/character/love-letters.js — this
  // macro is standalone and can't import it): the body is escaped + paragraph-wrapped
  // exactly like formatCustomMoveDescription (escHtml maps ' → &#x27;, so the letter
  // round-trips losslessly through the GM edit dialog), moveType is forced to "other",
  // moveResults follows the { success|partial|failure: { label, value, pick } } shape,
  // and pickOptions / signed / noXpOnMiss carry the newer authoring fields.
  const _LL_HTML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };
  const escLoveLetterBody = (raw) => String(raw ?? "").trim()
    ? String(raw).trim().split(/\n{2,}/)
        .map(p => `<p>${p.replace(/[&<>"']/g, c => _LL_HTML_ESC[c]).replace(/\n/g, "<br>")}</p>`)
        .join("")
    : "";
  const _llPickN = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 20) : 0; };
  const buildLoveLetterItem = ({ name, description, rollType, results, options, picks, signed, noXpOnMiss }) => {
    const rt   = String(rollType ?? "").trim().toLowerCase();
    const stat = STAT_KEYS.includes(rt) ? rt : "";
    const s = String(results?.success ?? "").trim();
    const p = String(results?.partial ?? "").trim();
    const f = String(results?.failure ?? "").trim();
    const opts = Array.isArray(options) ? options.map(o => String(o).trim()).filter(Boolean) : [];
    const pS = _llPickN(picks?.success), pP = _llPickN(picks?.partial), pF = _llPickN(picks?.failure);
    const moveResults = (stat && (s || p || f || pS || pP || pF || opts.length))
      ? {
          success: { label: "10+", value: s, pick: pS },
          partial: { label: "7-9", value: p, pick: pP },
          failure: { label: "6-",  value: f, pick: pF },
        }
      : null;
    return {
      name: String(name ?? "").trim() || "Love Letter",
      type: "move",
      system: {
        moveType: "other",
        description: escLoveLetterBody(description),
        rollType: stat,
        moveResults,
        pickOptions: stat ? opts : [],
        noXpOnMiss: !!noXpOnMiss,
        signed: String(signed ?? "").trim(),
      },
      flags: { [FLAG_SCOPE]: { loveLetter: true } },
    };
  };

  // The four worked examples from Book I p.569, reproduced verbatim (book recipient names
  // kept so Blodwen's "read after Rhianna" cross-references still read true). Em dashes are
  // rewritten as commas/periods to match house style. Two structural notes:
  //   - Rhianna's roll is +Fortunes in the book, but Fortunes is a steading stat the love-
  //     letter roll can't take (only the six character stats), so it's mapped to +WIS here.
  //   - The pick counts live on moveResults.<tier>.pick, so the "on a 10+, pick 1; …" lines
  //     are NOT restated in the body — the card renders them from the tiers + option list.
  const buildTestLoveLetters = () => [
    // Rhianna — shared list + "pick N" (worse roll → more trouble), 6- takes all 3 + marks XP.
    {
      name: "Speaking of Worries",
      description: "Dear Rhianna,\n\n"
        + "You got back from a few days hunting to find everyone talking about Caradoc, Vahid, and their "
        + "trip to the Tower. As if you didn't have enough to worry about. Speaking of worries, roll +WIS.",
      rollType: "wis",
      picks: { success: 1, partial: 2, failure: 3 },
      options: [
        "Owain's been calling for folks to \"do something\" about Vahid. Who has been agreeing with him that you would not have expected?",
        "Wini (Cerys's eldest) has been acting out, badly. How so?",
        "Crinwin jumped one of your crew while out hunting (who?); they're home, but badly hurt (how so?).",
      ],
      signed: "XOXO - your GM",
    },
    // Caradoc — shared list + "pick N" (better roll → more picks), 6- picks 1, marks XP, and
    // adds a fixed complication in the failure prose.
    {
      name: "A Deal at the Greenhouse",
      description: "Dear Caradoc,\n\n"
        + "You and Morwenna are still tied up, but you're at the greenhouse. Tell us what unpleasant truth "
        + "you had to reveal to seal the deal, then roll +CHA.",
      rollType: "cha",
      picks: { success: 2, partial: 1, failure: 1 },
      results: {
        success: "",
        partial: "",
        failure: "Your captors clearly know they're being followed. They're laying a trap!",
      },
      options: [
        "You've slyly loosened your bonds",
        "Morwenna's calm & playing along (else, she's freaking right out)",
        "They haven't separated you and Morwenna yet (else, they have)",
      ],
      signed: "XOXO - your GM",
    },
    // Vahid — per-tier results, no shared list. 6- marks XP (the default).
    {
      name: "A Quiet, Cozy Winter",
      description: "Dear Vahid,\n\n"
        + "It's been a quiet, cozy winter, with plenty of time inside. What unlikely aspect of a personality "
        + "has the Mindgem revealed, now that you've spent so much time with it?\n\n"
        + "Now, ask the Mindgem a question about the Makers, their history, or their arts. You've gleaned a "
        + "clear and useful answer, and even a few follow-up questions. But also, roll +WIS.",
      rollType: "wis",
      results: {
        success: "You've not neglected anyone nor anything.",
        partial: "Tell us who you've let down in some little way.",
        failure: "Tell us who you've let down and why they're still upset.",
      },
      signed: "XOXO - your GM",
    },
    // Blodwen — per-tier results, and the one example whose 6- does NOT mark XP: noXpOnMiss
    // exercises the "Mark XP" toggle in the off position. The disadvantage clause is prose
    // (the reader applies it), since a love letter has no conditional-roll-mode mechanic.
    {
      name: "As for Tierny",
      description: "Dear Blodwen (read after Rhianna),\n\n"
        + "Dawn finds you all hiding in a cart, rattling out into the fields after a sleepless night tending "
        + "to Tierny and the others (with Brin's able help). What personal advice did you give Brin before "
        + "you left?\n\n"
        + "As for Tierny, roll +INT. If Rhianna's turn led to casualties, then roll with disadvantage.",
      rollType: "int",
      results: {
        success: "Tierny has made a full recovery and few will know how close she was to death.",
        partial: "She's up and will recover, but your name will spread as a miracle-worker.",
        failure: "Either she dies and becomes a martyr, or lives on as a husk of her former self (your call).",
      },
      noXpOnMiss: true,
      signed: "XOXO - your GM",
    },
  ];

  // Which of those four a character gets, from its slot in the roster. Seeding all four onto
  // everyone only ever showed the section at its fullest, so the roster is split three ways
  // instead — deterministically, like every other choice this macro makes (position decides,
  // nothing is rolled):
  //   slot % 3 === 0 → TWO, which is the most any test character is given. A GM writes a love
  //                    letter to a player between sessions, not a stack of them, and a sheet
  //                    carrying the whole set reads as a fixture rather than as a game
  //   slot % 3 === 1 → exactly one, so the section is seen holding a single card (and its
  //                    header count reads 1). Which one rotates with the slot, so across a
  //                    full run several different letters are seen standing alone
  //   slot % 3 === 2 → none, so the section is absent entirely and the tab has to lay out
  //                    without it
  // Over the 9-playbook roster that lands 3 characters in each state.
  //
  // COVERAGE MOVED FROM THE SHEET TO THE ROSTER when the cap came down. Every one of the four
  // still has to be seen — both structures, the shared-list checklist and the no-XP-on-miss
  // case — and no single sheet holds them all any more, so the pair (and the lone letter)
  // WINDOW ALONG the list with the slot: the three characters in each state show letters
  // 0+1, 1+2, 2+3 and 0, 1, 2 respectively. Nothing is rolled, and nothing is skipped.
  const testLoveLettersFor = (slot) => {
    const all = buildTestLoveLetters();
    const i   = Number.isFinite(slot) && slot >= 0 ? Math.floor(slot) : 0;
    const at  = Math.floor(i / 3) % all.length;   // where this character's window starts
    switch (i % 3) {
      case 1:  return [all[at]];
      case 2:  return [];
      default: return [all[at], all[(at + 1) % all.length]];
    }
  };

  // Stored shape for a custom follower — matches buildCustomFollower()'s output in
  // module/data/follower-build.js (this macro is standalone and can't import it), with
  // every field filled so the whole card shows: tags, HP, armor, damage, an instinct,
  // moves, a cost, gear (one item pre-checked), notes, and a Loyalty of 2. A single
  // (non-group) follower — the simplest case; group tooling has its own toggle.
  //
  // Every character gets one, so each takes the NEXT name off this list rather than all of
  // them hiring the same person: a roster of a dozen sheets each with "the same" follower read
  // as a fixture, and the timeline's "gained a follower" milestones all said the same thing.
  // The counter runs across BOTH rosters (living and graveyard are each indexed from 0, so a
  // slot can't key it). Fourteen names covers 9 living + 4 graves with one to spare; past
  // that it wraps. None of these names is used by a PC or NPC elsewhere in this macro.
  const TEST_FOLLOWER_NAMES = [
    ["Hedda",   "she/her"],  ["Osric",   "he/him"],   ["Lowri",   "she/her"],
    ["Garreth", "he/him"],   ["Nessa",   "she/her"],  ["Dunstan", "he/him"],
    ["Ilse",    "she/her"],  ["Merrick", "he/him"],   ["Ffion",   "they/them"],
    ["Corwin",  "he/him"],   ["Elspeth", "she/her"],  ["Torvald", "he/him"],
    ["Odile",   "she/her"],  ["Hollis",  "they/them"],
  ];
  let testFollowersSeeded = 0;
  const buildTestFollowerData = () => {
    const [name, pronoun] = TEST_FOLLOWER_NAMES[testFollowersSeeded++ % TEST_FOLLOWER_NAMES.length];
    return { ...TEST_FOLLOWER_BODY, name, pronoun };
  };
  const TEST_FOLLOWER_BODY = {
    typeLabel:    "test follower",
    portraitIcon: "fas fa-user",
    tags:         ["brave", "observant", "sharp-eyed", "stubborn"],
    hpMax:        8,
    hpCurrent:    8,
    armor:        1,
    damage:       "d6 (near, forceful)",
    instinct:     "To wander off and test whether the danger is real",
    moves:        "Notices the thing everyone else missed\nSays the quiet part out loud at the worst possible moment",
    cost:         "Affection, respect (from you)",
    notes:        "A demonstration follower seeded by the test-fixtures macro — every field filled in so you can see how a custom follower's card renders.",
    gear:         [
      { label: "A well-worn spear",        checked: false },
      { label: "A dented shield",          checked: true  },
      { label: "Three days' hard rations", checked: false },
    ],
    butcher:      null,
    loyalty:      2,
    isGroup:      false,
    size:         0,
    sourceUuid:   null,
  };

  // Add the test custom move (via the typed wrapper's authoring API, which does all the
  // shaping) and the test follower (mirroring StonetopCharacterSheet._applyCustomFollower:
  // a customFollowers.<id> flag with a creation-order stamp) to one character. `slot` is the
  // character's position in the roster being built, which is what decides its love letters.
  const seedTestCustomContent = async (actor, slot) => {
    const typed = actor.typedActor;
    // The custom move goes to the FIRST character of each roster only, not to all of them.
    // One card is enough to look at, and this one carries a loadBonus of 1: handed to
    // everybody it raised every character's load caps, so the sheet's load lines and the
    // expedition Outfit readout showed the entire party boosted, which is not a shape a
    // real party ever has. The follower below stays on every sheet — it changes no numbers.
    if (slot === 0 && typed?.addCustomMove) await typed.addCustomMove(TEST_CUSTOM_MOVE);
    // And the three treasures, to that same first character — one sheet holding all three
    // rungs of the identify ladder at once, which is the comparison they exist to make: an
    // unknown one showing nothing but its hint, a partial one that has given up its tags and
    // its Value and still owes its write-up, and one read whole. Spread across the roster they
    // would only ever be seen one at a time.
    //
    // Through addDroppedInventoryItem, which is the REAL drop path off the sidebar: it re-plants
    // the row as an "inventory-custom" copy and carries the treasure marker and the identify
    // state across, so these are the same documents a GM dragging the world copies would get.
    if (slot === 0 && typed?.addDroppedInventoryItem) {
      for (const treasure of TEST_TREASURES) await typed.addDroppedInventoryItem(buildWorldItemItem(treasure));
    }
    // This character's share of the Book I p.569 love letters (embedded move items flagged
    // loveLetter) — two, one, or none, per testLoveLettersFor. Created directly rather
    // than via a typed-wrapper method — a love letter is a plain embedded item; the shaping
    // (buildLoveLetterItem) mirrors buildLoveLetterData.
    const letters = testLoveLettersFor(slot);
    if (letters.length) await actor.createEmbeddedDocuments("Item", letters.map(buildLoveLetterItem));
    const existing = actor.getFlag(FLAG_SCOPE, "customFollowers") ?? {};
    const order    = Object.values(existing).reduce((m, f) => Math.max(m, Number(f?.order) || 0), 0) + 1;
    const id       = foundry.utils.randomID(16);
    await actor.update({
      [`flags.${FLAG_SCOPE}.customFollowers.${id}`]: { ...buildTestFollowerData(), order: Math.max(order, Date.now()) },
    });
  };

  // ── Test world content: Moves / Items / Monsters ───────────────────────
  // Reusable, DRAGGABLE world documents (not embedded on any character), grouped into
  // their own folders so a test world shows the sidebar "Create Item" and "Make a Monster"
  // outputs without hand-authoring them. Each fixture fills the full range of fields its
  // authoring flow offers. All shaping is inlined (this macro is pasted standalone and can't
  // import the module), mirroring the shared builders it stands in for. Every document AND
  // folder carries the test flag, so the re-run cleanup (world-item sweep, actor sweep, and
  // the empty-flagged-folder prune) tears them all down.
  const OBSERVER          = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
  const HOSTILE           = CONST.TOKEN_DISPOSITIONS.HOSTILE;
  const BESTIARY_ICON_DIR = "systems/stonetop-pwd/assets/icons/bestiary";

  // Three custom world moves (moveType "other", flagged custom) spanning the roll types and
  // every Advanced field. Shaping mirrors buildCustomMoveData / worldMoveSaver: the
  // description is escaped + paragraph-wrapped exactly like a custom move (reusing
  // escLoveLetterBody, which equals formatCustomMoveDescription), and moveResults follows the
  // { success|partial|failure: { label, value } } shape rollStat consumes.
  const TEST_WORLD_MOVES = [
    // Stat roll (+WIS) with all three result tiers and a labelled resource track.
    {
      name: "Read the Omens",
      description: "When you take an hour to read the omens, the flights of birds, the set of the wind, the "
        + "guttering of a flame, roll +WIS. On a hit the GM tells you something true and useful about the "
        + "danger ahead. Spend a portent from the track below whenever you want that reading to bear on a "
        + "roll you or an ally are about to make.",
      rollType: "wis",
      results: {
        success: "The signs are clear. Mark two portents and ask the GM one pointed question about what is coming; the answer is honest and helpful.",
        partial: "The signs are muddled. Mark one portent, but the GM also shows you one worrying thing you would rather not have seen.",
        failure: "You read the omens all wrong. The GM tells you what you expected to see, and it is a lie.",
      },
      resource: { title: "Portents", max: 3, labels: ["Whisper", "Sign", "Omen"] },
    },
    // "Ask" roll (choose the stat each time) that never marks XP on a miss.
    {
      name: "Call on the Old Ways",
      description: "When you call on the old ways, the half-remembered rites your grandmother kept, name what "
        + "you mean to accomplish and roll with whichever stat best fits the rite (the GM helps you choose).",
      rollType: "ask",
      results: {
        success: "The old ways answer. It works as you hoped, cleanly and without cost.",
        partial: "The old ways answer, but not for free. It works, and the GM tells you what it stirs up or asks of you in return.",
        failure: "The old ways turn their face from you. It fails, and you have drawn the wrong sort of attention. This move never marks XP on a miss.",
      },
      noXpOnMiss: true,
    },
    // No-roll narrative stance carrying passive HP / armor / load bonuses.
    {
      name: "Bear the Standard",
      description: "While you openly carry Stonetop's standard into danger, those who fight beside you take "
        + "heart from it. This is a stance, not a roll: so long as you bear the standard you stand a little "
        + "sturdier and carry a little more for the weight of what it means.",
      rollType: "",
      hpBonus: 2,
      armorBonus: 1,
      loadBonus: 1,
    },
  ];

  const buildWorldMoveItem = (m) => {
    const rt = STAT_KEYS.includes(String(m.rollType)) || m.rollType === "ask" ? m.rollType : "";
    const s = String(m.results?.success ?? "").trim();
    const p = String(m.results?.partial ?? "").trim();
    const f = String(m.results?.failure ?? "").trim();
    const moveResults = (rt && (s || p || f))
      ? { success: { label: "10+", value: s }, partial: { label: "7-9", value: p }, failure: { label: "6-", value: f } }
      : null;
    const res    = m.resource ?? null;
    const resMax = res ? Math.max(0, Math.min(20, Math.trunc(Number(res.max) || 0))) : 0;
    const resource = resMax > 0
      ? { max: resMax, title: String(res.title ?? "").trim() || null, labels: (res.labels ?? []).map(l => String(l).trim()).filter(Boolean) }
      : null;
    const bonus = (v) => Math.max(0, Math.min(99, Math.trunc(Number(v) || 0)));
    return {
      name: String(m.name ?? "").trim() || "New Move",
      type: "move",
      system: {
        moveType:    "other",
        description: escLoveLetterBody(m.description),
        rollType:    rt,
        moveResults,
        resource,
        noXpOnMiss:  !!m.noXpOnMiss,
        hpBonus:     bonus(m.hpBonus),
        armorBonus:  bonus(m.armorBonus),
        loadBonus:   bonus(m.loadBonus),
      },
      ownership: { default: OBSERVER },
      flags: { [FLAG_SCOPE]: { custom: true, [TEST_FLAG]: true } },
    };
  };

  // Three moves kept to SEND TO CHAT (GM Toolkit > Prep > Moves), one per button a sent card can
  // show: "Roll +DEX", "Roll" with the stat asked for, and "Make this move" for a list with no
  // roll. Shaped as sentMoveSaver keeps one: hidden from the players, no track, no bonuses.
  // `descriptionHtml` is the text as the move editor stores it (formatCustomMoveDescription), since
  // escLoveLetterBody writes neither the bold italic trigger nor a list. No apostrophes or quotes
  // in it: the editor stores those as entities.
  const TEST_SENT_MOVES = [
    {
      name: "Cross the Flooded Ford",
      descriptionHtml: "<p><strong><em>When you wade the ford while the river is in flood</em></strong>, roll +DEX.</p>",
      rollType: "dex",
      results: {
        success: "You make the far bank with everything you carried.",
        partial: "You make the far bank, but the river takes its due: mark a debility, or let go of something you were carrying. Your choice.",
        failure: "The river has you. The GM says where it lets you go, and what it kept.",
      },
    },
    // The list is ticked on the roll's own card, capped by the tier rolled.
    {
      name: "Wake in the Barrow",
      descriptionHtml: "<p><strong><em>When you wake in the dark of the barrow</em></strong>, say how you get your bearings "
        + "and roll with the stat that fits. On a 10+, pick 2; on a 7-9, pick 1:</p>"
        + "<ul><li>You still have your light</li><li>You know which way is out</li>"
        + "<li>Nothing else down here has noticed you</li></ul>",
      rollType: "ask",
      results: {
        success: "You are on your feet and ready before anything else stirs.",
        partial: "You are up, but slow and shaken. The GM tells you what you hear in the dark.",
        failure: "Something found you first. The GM says what, and how close it is. This move never marks XP on a miss.",
      },
      noXpOnMiss: true,
    },
    {
      name: "What the Flood Left Behind",
      descriptionHtml: "<p><strong><em>When the water drops and you walk the fields at first light</em></strong>, "
        + "pick 1 thing the flood left for you to find:</p>"
        + "<ul><li>A boat from upriver, sound and empty</li>"
        + "<li>Tracks in the silt, leading up toward the Old Wall</li>"
        + "<li>Something bronze, half buried and humming faintly</li></ul>",
      rollType: "",
    },
  ];

  const buildSentMoveItem = (m) => {
    const item = buildWorldMoveItem(m);
    item.system.description = m.descriptionHtml;
    item.ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
    return item;
  };

  // Uses/ammo circle track, mirroring buildUsesResource: ammo labels the last two circles
  // "low ammo" / "all out" (or a single circle "all out"); a plain track is unlabelled.
  const buildUses = (n, isAmmo) => {
    const labels = new Array(n).fill("");
    if (isAmmo) {
      if (n >= 2) { labels[n - 2] = "low ammo"; labels[n - 1] = "all out"; }
      else if (n >= 1) { labels[0] = "all out"; }
    }
    return { max: n, title: null, labels };
  };

  // Three regular + three small custom inventory items (moveType "inventory"). Shaping mirrors
  // buildInventoryItemData / worldInventoryItemSaver: regular items carry a weight and (here) a
  // worn-armor value; both columns carry an <em>-wrapped gear-term note (authored pre-wrapped,
  // as the shipped catalog items store it) and an optional uses/ammo track. A drop re-plants
  // each as an "inventory-custom" copy on the character (see addDroppedInventoryItem).
  const TEST_WORLD_ITEMS = [
    { name: "Boar Spear",          column: "regular", weight: 1, note: "<em>close</em>, <em>thrown</em>, +1 damage" },
    { name: "Scout's Buckler",     column: "regular", weight: 1, note: "+1 armor", armor: { modifier: 1 } },
    { name: "Hunter's Bow",        column: "regular", weight: 2, note: "<em>near</em>, <em>far</em>, <em>reload</em>", resource: buildUses(6, true) },
    { name: "Vial of Marsh-Bane",  column: "small",   note: "<em>dangerous</em>, <em>thrown</em>", resource: buildUses(3, false) },
    { name: "Pinch of Salt",       column: "small",   note: "" },
    { name: "Waxed Tinderbox",     column: "small",   note: "<em>slow</em>", resource: buildUses(2, false) },
  ];

  // ── Three treasures, one per rung of the identify ladder ───────────────
  // ARTIFACTS ARE THE ONE PIECE OF GEAR THAT LOOKS DIFFERENT DEPENDING ON WHO IS READING IT,
  // and nothing else in these fixtures has that shape. Book I pp.430-431: the party finds a
  // thing, the GM describes what is obvious at a glance, and the rest — the tags, the Value,
  // the uses track, the write-up — stays behind a "?" until somebody Knows Things about it.
  // The concealment happens as the sheet's snapshot is built (StonetopCharacter, via
  // concealArtifactFields), so a withheld tag never reaches the template at all.
  //
  // The three cover the ladder, one rung each, and they are seeded BOTH ways so both surfaces
  // have a fixture:
  //   * in the world Items folder, which is where the write-up now reads whole on the item's
  //     OWN sheet rather than only once somebody is carrying it;
  //   * planted on the first character of each roster, which is where the concealment, the
  //     hint line and the Know Things roll live.
  // `unknown` shows the hint and nothing else; `partial` is a 7-9 — the tags and the Value are
  // handed over and the write-up is still owed; `known` is a 10+ and reads whole. Two of them
  // carry a ○ track, because the track is one of the things a concealed artifact withholds and
  // a fixture that showed only the tags going missing would only be half the picture.
  //
  // Written for this macro rather than lifted out of Book II: the shipped treasures compendium
  // already carries the book's own, and what is wanted here is three states of one mechanism.
  const TEST_TREASURES = [
    {
      // Tags and a Value and nothing mechanical: the armor the write-up describes is the GM's
      // to hand over once somebody has worked the thing out, so the row makes no claim the
      // item does not implement while it is still concealed.
      name: "A tarnished silver torc", column: "regular", weight: 1, isTreasure: true,
      note: "<em>worn</em>, Value: 40 silver",
      artifact: {
        state: "unknown",
        hint:  "Heavy silver, black with tarnish, the ends worked into two beasts that are biting something the smith did not carve.",
        lore:  "<p>Barrow Builder work, and old even for that. Worn openly it turns a blade the way good mail does, and the wearer sleeps badly: the same dream, a hall under water, and somebody at the far end of it who will not turn around.</p>",
        lead:  "Bronwen has read of a torc like it. So, it turns out, has whoever the cult prays to.",
      },
    },
    {
      name: "A ewer of grey Maker-glass", column: "regular", weight: 1, isTreasure: true,
      note: "<em>slow</em>, Value: 120 silver",
      resource: buildUses(3, false),
      artifact: {
        state: "partial",
        hint:  "A tall grey ewer, cool to the touch whatever the weather, that rings for a long time after it is set down.",
        lore:  "<p>It holds a great deal more than it should, and what is poured out of it comes out clean: brackish water, fouled water, water somebody has died in. Three pourings, and then it has to stand empty a full day.</p>",
        lead:  "The Delve keeps a register of Maker-glass. Caradoc's people would know who to ask.",
      },
    },
    {
      name: "The Ninth Bell of Marchgate", column: "small", isTreasure: true,
      note: "<em>fragile</em>, Value: 200 silver",
      resource: buildUses(1, false),
      artifact: {
        state: "known",
        hint:  "A hand-bell of dull bronze, no bigger than a fist, with no clapper in it.",
        lore:  "<p>Marchgate hung nine bells and rang eight. Shaken where a thing is wearing a face that is not its own, the ninth rings once, and everyone within earshot sees the face under the face for as long as the note lasts.</p>"
             + "<p>Once. Then the bronze goes dead and stays dead, and there is no known way to wake it again.</p>",
        lead:  "",
      },
    },
  ];

  const buildWorldItemItem = (it) => {
    const isRegular = it.column !== "small";
    const system = { moveType: "inventory", inventoryColumn: isRegular ? "regular" : "small" };
    if (isRegular) {
      const w = Number(it.weight);
      system.weight = Math.max(1, Number.isFinite(w) ? w : 1);
    }
    if (it.note) system.note = it.note;
    if (it.resource) system.resource = it.resource;
    if (isRegular && it.armor) system.armor = it.armor;
    // The treasure marker groups the row under "Treasures" rather than among the write-ins;
    // the four artifact fields are the ladder's storage (utils/inventory-item-data.js, which is
    // the one reader for all of this and prefers `system.*` for anything authored in play).
    if (it.isTreasure) system.isTreasure = true;
    if (it.artifact?.state) system.identifyState = it.artifact.state;
    if (it.artifact?.hint)  system.artifactHint  = it.artifact.hint;
    if (it.artifact?.lore)  system.artifactLore  = it.artifact.lore;
    if (it.artifact?.lead)  system.artifactLead  = it.artifact.lead;
    return {
      name: String(it.name ?? "").trim() || "New Item",
      type: "move",
      system,
      ownership: { default: OBSERVER },
      flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } },
    };
  };

  // Three monster stat blocks spanning the three organizations (horde / group / solitary) and
  // sizes (medium / large), each with embedded monsterMove items. Shaping mirrors
  // CreateMonsterDialog._buildActorData; the derived HP/armor/damage/tag values are authored
  // directly (rather than inlining computeMonster) since these are fixed demonstration blocks.
  // `size` stores the size TAG ("" for medium, "large" for large), matching the model.
  const TEST_MONSTERS = [
    {
      name: "Marsh Ghoul",
      creatureType: "undead",
      concept: "The drowned dead of the Lygos marsh, called up out of the black water to drag the living down.",
      organization: "horde", size: "", count: 6,
      hp: 7, armor: { value: 1, source: "waterlogged flesh" },
      damage: { value: "d6 (hand, grabby)", rollFormula: "d6" },
      instinct: "to drag the living down into the black water",
      tags: "horde, undead, grabby",
      qualities: "<p>Feels no pain and no fear. Falls apart when destroyed, only to be knit back together by the marsh come nightfall.</p>",
      moves: [
        { name: "Drag someone under",       description: "It grabs hold and hauls its victim down into the muck and the water." },
        { name: "Rise again from the mire", description: "Come nightfall, the marsh pulls a destroyed ghoul back together." },
      ],
    },
    {
      name: "Hillfolk Raider",
      creatureType: "human-group",
      concept: "War-bands out of the high country, come down to take what Stonetop has stored against the winter.",
      organization: "group", size: "", count: 3,
      hp: 6, armor: { value: 1, source: "hide and horn" },
      damage: { value: "d8+2 (close, forceful)", rollFormula: "d8+2" },
      instinct: "to take what they need and answer to no one",
      tags: "group, cunning, organized",
      qualities: "<p>Fights as a band, not a mob. Better armed than any hill raider has a right to be.</p>",
      moves: [
        { name: "Fight as a war-band",          description: "They coordinate, flank, and cover one another's advance." },
        { name: "Take a hostage",               description: "They seize someone weaker and use them as leverage to withdraw." },
        { name: "Fall back to the high country", description: "When the fight turns, they melt away into ground they know and you don't." },
      ],
    },
    {
      name: "Echo of the Singing Tower",
      creatureType: "emanation",
      concept: "The wordless song of the tower past the old ford, given just enough shape to answer those who come.",
      organization: "solitary", size: "large", count: 1,
      hp: 16, armor: { value: 4, source: "it has no body to wound" },
      damage: { value: "d10+1 (near, area, ignores armor)", rollFormula: "d10+1" },
      instinct: "to be answered, and to draw the curious out past the wall",
      tags: "solitary, large, magical, terrifying",
      qualities: "<p>Has no body, only a sound and a shape half-seen. Physical harm barely troubles it; its true danger is the longing it kindles.</p>",
      moves: [
        { name: "Sing a note that bends the mind",     description: "Its song reaches into the listener and stirs a want they cannot name.", rollFormula: "d10" },
        { name: "Show a vision of what you long for",  description: "It offers a glimpse of the thing you most desire, just past the treeline." },
        { name: "Draw you a step closer",              description: "Before you know it, you have walked closer than you meant to." },
      ],
    },
  ];

  const buildTestMonsterData = (mon) => {
    const img = `${BESTIARY_ICON_DIR}/${mon.creatureType}.svg`;
    return {
      name: mon.name,
      type: "monster",
      img,
      system: {
        attributes: {
          hp:       { value: mon.hp, max: mon.hp },
          armor:    { value: mon.armor?.value ?? 0, source: mon.armor?.source ?? "" },
          damage:   { value: mon.damage?.value ?? "", rollFormula: mon.damage?.rollFormula ?? "" },
          instinct: { value: mon.instinct ?? "" },
        },
        concept:      mon.concept ?? "",
        organization: mon.organization ?? "",
        creatureType: mon.creatureType ?? "",
        size:         mon.size ?? "",
        tags:         mon.tags ?? "",
        qualities:    mon.qualities ?? "",
        notes:        "",
        count:        mon.count ?? 1,
        entry:        "",
      },
      prototypeToken: { name: mon.name, actorLink: false, disposition: HOSTILE, texture: { src: img } },
      items: (mon.moves ?? []).map(mv => ({
        name: mv.name,
        type: "monsterMove",
        system: { description: `<p>${mv.description}</p>`, rollFormula: mv.rollFormula ?? "" },
      })),
      flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } },
    };
  };

  // Find-or-create a test folder of `type` named `name` that carries our test flag, so a
  // re-run reuses our own folder and we never adopt (or later delete) a same-named folder the
  // GM made by hand. Foundry allows duplicate folder names, so this can't collide.
  const ensureTestFolder = async (type, name) => {
    let f = game.folders?.find(x => x.type === type && x.name === name && x.getFlag(FLAG_SCOPE, TEST_FLAG));
    if (!f) f = await Folder.create({ name, type, flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } } });
    return f;
  };

  // Create the three folders and their contents. Monsters pass { stonetopMonsterBuilt: true }
  // so the preCreateActor "make a monster" interception treats them as finished stat blocks
  // (they already carry populated system data, so it would pass them through regardless).
  const seedTestWorldContent = async () => {
    const movesFolder = await ensureTestFolder("Item", "Moves");
    await Item.createDocuments(TEST_WORLD_MOVES.map(m => ({ ...buildWorldMoveItem(m), folder: movesFolder.id })));

    // A folder of their own, so the sidebar tells the hidden ones from the draggable ones.
    const sentFolder = await ensureTestFolder("Item", "Moves to Send");
    await Item.createDocuments(TEST_SENT_MOVES.map(m => ({ ...buildSentMoveItem(m), folder: sentFolder.id })));

    // The plain gear and the three treasures share a folder and a builder: a treasure is an
    // inventory item that happens to carry the marker and the four artifact fields, which is
    // the point — the same drag, the same row, one extra state on it.
    const itemsFolder = await ensureTestFolder("Item", "Items");
    await Item.createDocuments([...TEST_WORLD_ITEMS, ...TEST_TREASURES]
      .map(it => ({ ...buildWorldItemItem(it), folder: itemsFolder.id })));

    const monsterFolder = await ensureTestFolder("Actor", "Monster");
    const monsters = [];
    for (const mon of TEST_MONSTERS) {
      monsters.push(await Actor.create({ ...buildTestMonsterData(mon), folder: monsterFolder.id }, { stonetopMonsterBuilt: true }));
    }
    console.log(`[TEST] Seeded world content: ${TEST_WORLD_MOVES.length} moves, ${TEST_SENT_MOVES.length} moves kept to send to chat, ${TEST_WORLD_ITEMS.length} items + ${TEST_TREASURES.length} treasures, ${TEST_MONSTERS.length} monsters.`);
    return monsters.filter(Boolean);
  };

  // ── Test world content: one fully-filled example NPC ───────────────────
  // A standalone `npc` Actor with EVERY field of the interaction-first sheet populated, so a
  // test world shows the Create-NPC output without hand authoring. Gethin Iron-Hand is the
  // Hillfolk war-chief the Marshal's onboarding war-stories allude to ("their chieftain slipped
  // into the Wood") — placing him here ties the fixtures together. Shaping mirrors the NpcModel
  // schema (module/data-models/NpcModel.js): identity (pronouns / occupation / traits / home /
  // relations / up to 3 impressions / instinct), a lifecycle `status`, the drives (connections /
  // motivations rich text + the GM-only `embodiment` note), a per-PC `relationships` map (char id
  // → { hearts 1-5, notes }), the optional combat overlay (`hasStats` + attributes hp/armor/
  // damage + tags), the `statBlock` / `threat` @UUID cross-links, free-form `notes`, and embedded
  // `npcMove` GM moves (description + optional rollFormula, same schema as monsterMove). Flagged
  // isTest so the re-run's actor sweep tears it down and the empty-flagged "NPCs" folder prunes.
  //
  // Built from the live fixtures so its cross-links resolve: `pcs` are the created characters (for
  // the relationship hearts + @UUID connections), `statBlockDoc` a seeded Monster, `threatDoc` a
  // seeded `threat` JournalEntryPage (NOT its parent journal — the page is the document the Threats
  // tab reads and keeps, so its uuid is the one that stays live). An `@UUID[<uuid>]{Label}` enricher
  // links each; a null doc degrades to plain label text (or an empty cross-link) rather than a
  // dangling reference, and seedTestNpc has already verified each doc resolves.
  const buildTestNpcData = ({ pcs, statBlockDoc, threatDoc }) => {
    const byName   = (n) => (pcs ?? []).find(a => a?.name === n) ?? null;
    const uuidLink = (doc, label) => doc?.uuid ? `@UUID[${doc.uuid}]{${label ?? doc.name}}` : String(label ?? "");
    const coria = byName("Coria");   // the Marshal — his sworn enemy
    const quill = byName("Quill");   // the Fox — the one Stonetopper he'll deal with
    const wren  = byName("Wren");    // the Ranger — the one he might parley with

    // A spread of hearts (1..5) + notes across a few PCs so the Relationships section shows the
    // full range; every other character defaults to 3 hearts on the sheet without being stored.
    const RELS = [
      { name: "Coria",           hearts: 1, notes: "Her militia broke his line at the broken gate. He has not forgotten, and he does not forgive." },
      { name: "Brakkos",         hearts: 2, notes: "A worthy foe. He would sooner test the Heavy in the open than sit and parley with him." },
      { name: "Old Bartholomew", hearts: 2, notes: "The Judge's law means nothing up in the high country, and Gethin tells him so to his face." },
      { name: "Wren",            hearts: 4, notes: "She knows the wild's manners. She alone among them he might sit and talk with." },
      { name: "Quill",           hearts: 5, notes: "The one Stonetopper who ever cut him an honest deal. He keeps a true account with the Fox." },
    ];
    const relationships = {};
    for (const r of RELS) { const pc = byName(r.name); if (pc) relationships[pc.id] = { hearts: r.hearts, notes: r.notes }; }

    const connections =
        `<p>Sworn enemy of ${uuidLink(coria, "Coria")}, the Stonetop marshal whose militia broke his line at the gate.</p>`
      + `<p>Keeps a true account with ${uuidLink(quill, "Quill")}, the one Stonetopper he will still trade with.</p>`
      + (threatDoc ? `<p>Armed and abetted by ${uuidLink(threatDoc, "a patron out of the black water")} he will not name aloud.</p>` : "");

    const notes =
        `<h3>Running Gethin</h3>`
      + `<p>Gethin is not a monster; he is a man with a monster's patron and a people to keep alive through a hard winter. Play him as reasonable right up until reason fails him.</p>`
      + `<ul>`
      + `<li>He will parley, but only with someone he respects (${uuidLink(wren, "Wren")} sooner than most).</li>`
      + (statBlockDoc ? `<li>He fights as ${uuidLink(statBlockDoc, "the Hillfolk Raiders")} do, only harder; reach for that stat block if it comes to blows.</li>` : "")
      + `<li>If the fight turns against him, he withdraws into the high country rather than lose his war-band.</li>`
      + `</ul>`
      + `<blockquote><p>"You broke my line at your gate. The next gate will be mine." — to the marshal, at the parley</p></blockquote>`;

    return {
      name: "Gethin Iron-Hand",
      type: "npc",
      system: {
        pronouns:   "he/him",
        occupation: "war-chief of the high-country Hillfolk",
        traits:     "proud; scarred; iron-handed; slow to trust and quick to strike",
        home:       "The Steplands",
        relations:  "leads the raids on Stonetop's winter stores; secretly armed by a patron he will not name",
        impressions: [
          "A left hand of blackened iron, cold to the touch",
          "A voice like gravel rolling downhill, and just as patient",
          "The blue spiral-marks of the high clans, inked across his brow",
        ],
        instinct:   "to take what his people need, and answer to no one",
        status:     "away",
        connections,
        motivations:
            `<p><strong>Wants:</strong> grain, good iron, and a winter his people live to see the end of.</p>`
          + `<p><strong>Fears:</strong> that his patron's price will come due long before the thaw.</p>`
          + `<p><strong>Longs for:</strong> the old days, before the clans were driven up into the cold.</p>`,
        embodiment: "Voice: gravel rolling downhill. Picture: a wolf that has learned to wait. Trick: he flexes the iron hand, slow, whenever he is deciding whether to kill you.",
        relationships,
        hasStats:   true,
        attributes: {
          hp:     { value: 9, max: 12 },
          armor:  { value: 2, source: "riveted mail" },
          damage: { value: "d8+2 (close, forceful) — a notched war-axe", rollFormula: "d8+2" },
        },
        tags:       "cunning, well-armed, war-leader, terrifying",
        statBlock:  uuidLink(statBlockDoc),
        threat:     uuidLink(threatDoc),
        notes,
      },
      prototypeToken: { name: "Gethin Iron-Hand", displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, actorLink: true, disposition: HOSTILE },
      items: [
        { name: "Sound the war-horn",         type: "npcMove", system: { description: "<p>He winds the great horn and scattered raiders come loping back to his side, wherever they had strayed.</p>", rollFormula: "" } },
        { name: "Challenge to single combat", type: "npcMove", system: { description: "<p>He calls out the strongest among you by name and offers to settle the whole matter, blade to blade.</p>", rollFormula: "d8+2" } },
        { name: "Melt into the high country", type: "npcMove", system: { description: "<p>When the fight turns against him, he and his war-band withdraw into ground they know and you do not.</p>", rollFormula: "" } },
      ],
      flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } },
    };
  };

  // Create the example NPC in a flagged "NPCs" Actor folder, cross-linking it to a seeded Monster
  // stat block ("Hillfolk Raider" — his warriors) and Threat page ("The Crow-Mother" — his hidden
  // patron), falling back to the first available of each so the links resolve even if names drift.
  // Each candidate is round-tripped through fromUuid before its uuid is baked into the NPC's prose:
  // an unresolvable target degrades to plain label text rather than a dangling @UUID chip, so the
  // sheet can never ship with a broken link even if a seeding step above quietly failed.
  const seedTestNpc = async ({ pcs, monsters, threats }) => {
    const folder    = await ensureTestFolder("Actor", "NPCs");
    const resolved  = async (doc) => (doc?.uuid && await fromUuid(doc.uuid).catch(() => null)) ? doc : null;
    const statBlockDoc = await resolved((monsters ?? []).find(m => m?.name === "Hillfolk Raider") ?? (monsters ?? [])[0] ?? null);
    const threatDoc    = await resolved((threats  ?? []).find(t => t?.name === "The Crow-Mother") ?? (threats  ?? [])[0] ?? null);
    const npc = await Actor.create({ ...buildTestNpcData({ pcs, statBlockDoc, threatDoc }), folder: folder.id });
    console.log(`[TEST] Seeded example NPC: ${npc?.name} — ${npc?.items?.size ?? 0} GM moves, stat block → ${statBlockDoc?.name ?? "none"}, threat → ${threatDoc?.name ?? "none"}.`);
    return npc;
  };

  // ── The Judge's brand: a few standing Condemnations ────────────────────
  // Condemn is the only Judge move that leaves state behind — "marked with a mystical brand that
  // cannot be removed or hidden UNTIL YOU DISMISS IT" — so it is also the only one with nothing to
  // look at until somebody has actually been branded. An empty roster renders one line of "nobody",
  // which tells you the window opens and nothing else.
  //
  // Four rows, chosen to cover every way the feature draws rather than to be four names:
  //   • an `npc` Actor (Gethin) and a `monster` stat block (the Hillfolk Raiders) and a fellow
  //     `character` (Quill) — the three BRANDABLE types, each of whose sheets wears the condemned
  //     tag, and each of which resolves back to a portrait + openable link in the roster window;
  //   • a faction with no Actor anywhere (the Cult of the Black Water, the Crow-Mother's people from
  //     the seeded threats) — the name-only row a Proclamation always produces, which lists fine and
  //     deliberately tags nobody.
  // The war-band row is that same Proclamation reach in its other form: branded against the stat
  // block rather than the man, which is what "a group or faction … regardless of distance" looks
  // like once it is written down.
  //
  // WORKS ON BOTH PATHS, showing a different half of showCondemn on each. Condemn is a level 2-5
  // move, so the Level-1 Judge does not own it and the scales appear only because the list is
  // non-empty — exactly the stranded-brands case the header keeps the button for. The maxed Judge
  // owns it, so the same fixture reads as an ordinary Judge holding a list.
  //
  // No cleanup of its own: the brands are one flag array on the Judge, and the re-run's actor sweep
  // deletes that character outright.
  const JUDGE_SLUG = "the-judge";
  const TEST_CONDEMNED = [
    { name: "Gethin Iron-Hand",           note: "Denounced from the steps after the raid on the winter stores. He wears the mark up in the high country and laughs about it." },
    { name: "Hillfolk Raider",            note: "Proclaimed against the war-band, not the man: every raider who came down the Maker's Road carries it." },
    { name: "Quill",                      note: "Caught with the reeve's strongbox key in his boot and no answer for it. The brand stands until he makes the village whole." },
    { name: "The Cult of the Black Water", note: "Named aloud before the whole square. Nobody yet knows which faces in Stonetop are under it." },
  ];

  // Brand each row on the roster's Judge, through the real writer (brandCondemned — which mints the
  // row id, refuses a duplicate and writes the whole array back) rather than by setting the flag by
  // hand. A name that matches an actor this run created is stored as a LINK to them; anything else
  // stores as a name, which is a perfectly good roster row that simply tags no sheet.
  const seedCondemned = async (pcs, targets) => {
    // Slug off the character's stored playbook block, falling back to the embedded playbook Item
    // and finally to the preset name — `||` rather than `??` throughout, since both slug fields are
    // blank-initialised strings and a blank must fall through rather than win.
    const pcSlug = (a) => a?.system?.playbook?.slug || a?.items?.find(i => i.type === "playbook")?.system?.slug || "";
    const judge = (pcs ?? []).find(a => pcSlug(a) === JUDGE_SLUG)
      ?? (pcs ?? []).find(a => a?.name === PRESET.judge.name);
    const typed = judge?.typedActor;
    if (!typed?.brandCondemned) {
      console.log("[TEST] No Judge in the roster — skipped the Condemn brands.");
      return 0;
    }
    // First actor wins a shared name; the Judge himself is never a target (condemnersOf skips self,
    // so a self-brand would sit on the roster tagging nothing).
    const byName = new Map();
    for (const a of (targets ?? []).flat().filter(Boolean)) {
      if (a.id !== judge.id && !byName.has(a.name)) byName.set(a.name, a);
    }
    let branded = 0;
    for (const row of TEST_CONDEMNED) {
      const target = byName.get(row.name) ?? null;
      const added = await typed.brandCondemned({
        name: target?.name ?? row.name,
        uuid: target?.uuid ?? "",
        note: row.note,
      });
      if (added) branded++;
    }
    console.log(`[TEST] Condemned by ${judge.name}: ${branded}/${TEST_CONDEMNED.length} — ${TEST_CONDEMNED.map(r => r.name).join(", ")}.`);
    return branded;
  };

  // ── The relationship map, and the two boards a map comes with ──────────
  // ONE JournalEntry ("Stonetop"), filed in the "Relationship Maps" folder, carrying the two
  // boards the feature makes for itself: the map's own home board (which the system adopts as
  // the VILLAGE board and seats the steading's Residents on) and "The Party". Both arrive here
  // already seated and already MARKED, so the window's own seeding passes find a board that is
  // complete rather than one to fill in, and the lines below are the thing this fixture exists
  // for: a map with nobody on it draws nothing, and every other surface of the feature (the
  // four views, the tie bar, the family tree, the link editor, the caption spreader) has
  // nothing to be looked at against.
  //
  // WHY THE MACRO SEATS THEM RATHER THAN LETTING THE WINDOW DO IT. The window seats both boards
  // on open (RelationshipMapWindow#_ensurePage), and if it did the seating here there would be
  // no node ids to draw a line between until somebody had opened the map once. So the boards
  // are built whole, and the marks that say which board is which are written in the same create:
  //   * on the ENTRY, `relationshipMap: { version, partyBoard, villageBoard }`, which is both the
  //     mark that makes the entry a map at all (listRelationshipMaps goes by it) and the record
  //     that says these two boards have been given, so neither is ever made a second time;
  //   * on the PARTY page, `relationshipPartyBoard: true`;
  //   * on the HOME page, `relationshipVillageBoard: { seated: [...] }`, the ledger of every
  //     resident that board has been handed, so the automatic pass has nobody left to offer and
  //     writes nothing. Without it the next open would seat all eight residents a second time.
  // See module/relmap/relmap-doc.js, relmap-party.js and relmap-village.js, which is where all
  // three shapes are defined; they are spelled out rather than imported because this macro is a
  // standalone Script macro with no imports.
  //
  // WHAT IS DELIBERATELY LEFT TO THE SYSTEM: the party board's INTRODUCTIONS lines. The macro
  // records introductions answers a few passes later, and the window draws one line per answer
  // that names another player character the first time the primary GM opens the map (each
  // stamped `src: "intros"` with the answer's own key). Seeding those here would be this macro
  // imitating the one pass that has to stay idempotent, and drawing them by hand would make the
  // seeder's "is this answer already drawn" question unanswerable. Everything below is drawn by
  // HAND (`src: ""`), which is exactly the class of line the seeder must never touch, so the two
  // sets sit on the same board without either one confusing the other. It also means the party
  // board is seen holding a FAN: our hand line and the seeder's answer line between one pair.
  const RELMAP_MAP_NAME    = "Stonetop";
  const RELMAP_PARTY_PAGE  = "The Party";      // matches stonetop.relmap.pages.party
  const RELMAP_TEST_PAGE   = "Test";           // the third board, and nobody's but ours
  const RELMAP_FOLDER      = { name: "Relationship Maps", color: "#7E6BA8" };
  const RELMAP_SHEET_CLASS = `${FLAG_SCOPE}.StonetopRelationshipMapSheet`;
  const RELMAP_PAGE_SORT   = 100000;           // core's own spacing for sortable documents

  // The board's geometry, mirroring module/utils/relmap-geometry.js (boardMetrics + ringsLayout).
  // Reproduced rather than approximated because the sheet GROWS with its cast: a portrait is a
  // fixed 72 board pixels, so the clearance two faces need is measured against the sheet the
  // board is about to have, and a seating plan that used the plain 1200px sheet would overlap
  // every portrait on an eighteen-person board.
  const RELMAP_ASPECT = 1.25, RELMAP_BOARD_W = 1200, RELMAP_BOARD_MAX = 4800;
  const RELMAP_HOLDS  = 6, RELMAP_NODE_PX = 72, RELMAP_PAD = 3, RELMAP_MAX_RINGS = 8;
  const relRound = (n) => Number(Number(n).toFixed(2));
  const relClamp = (n) => relRound(Math.min(100, Math.max(0, Number(n) || 0)));
  const relSheetR = (wantWidthPx) => {
    const width = Math.min(RELMAP_BOARD_MAX, Math.max(RELMAP_BOARD_W, Math.round(Number(wantWidthPx) || 0)));
    return (100 * (RELMAP_NODE_PX / 2)) / width;
  };
  const relRadiusFor = (people) => relSheetR(RELMAP_BOARD_W * Math.sqrt(Math.max(1, people) / RELMAP_HOLDS));
  const relRingRadius = (r) => Math.max(8, Math.min(50 - r - RELMAP_PAD, 50 / RELMAP_ASPECT - r - RELMAP_PAD));
  const relRingCapacity = (radius, clear) => Math.max(1, Math.floor((2 * Math.PI * radius) / Math.max(0.001, clear)));
  // Twelve o'clock, clockwise: the first person handed over is always at the top, which is what
  // makes the seating plan below predictable to read against the cast list.
  const relRingSeats = (radius, count, turn = 0) => Array.from({ length: Math.max(0, count) }, (_, k) => {
    const angle = -Math.PI / 2 + turn + (k * 2 * Math.PI) / count;
    return {
      left: relClamp(50 + radius * Math.cos(angle)),
      top:  relClamp(50 + radius * RELMAP_ASPECT * Math.sin(angle)),
    };
  });
  const relRingsLayout = (count) => {
    const n = Math.max(0, Math.trunc(Number(count) || 0));
    if (!n) return [];
    if (n === 1) return [{ left: 50, top: 50 }];
    const r = relRadiusFor(n);
    const outer = relRingRadius(r);
    const clear = 2 * r + RELMAP_PAD;
    let rings = 1;
    while (rings < RELMAP_MAX_RINGS) {
      let seats = 0;
      for (let i = 1; i <= rings; i++) seats += relRingCapacity((outer * i) / rings, clear);
      if (seats >= n) break;
      rings += 1;
    }
    const out = [];
    let left = n;
    for (let i = rings; i >= 1 && left > 0; i--) {
      const radius = (outer * i) / rings;
      // The innermost ring takes whatever is left over: it is the smallest circle and the one
      // with the least to lose by being tight.
      const here = i === 1 ? left : Math.min(left, relRingCapacity(radius, clear));
      out.push(...relRingSeats(radius, here, i % 2 ? 0 : Math.PI / here));
      left -= here;
    }
    return out;
  };

  // One board, as the graph a page's flag holds. `cast` is seated in the order it is handed over;
  // `links` name their two ends by the cast's own keys, and a link naming somebody who is not on
  // this board is dropped rather than stored (normalizeGraph would drop it on the way back out
  // anyway, so storing one would only be a lie in the inspector).
  //
  // ⚠ THE CAPTION IS NOT TRIMMED HERE, and that is on purpose: one fixture below is deliberately
  // longer than RELMAP_LABEL_MAX so the "trim on the way out" rule has something to be seen
  // doing. Names and notes ARE trimmed, to the bounds the store keeps (120 / 480). A person's
  // LABEL (`subtitle`, the words under a name) is not trimmed either, for the caption's reason: the
  // Test board stores one over RELMAP_SUBTITLE_MAX, one padded with spaces and one of spaces alone,
  // and `subtitleOf` cutting and trimming them on the way out is the thing to be seen.
  //
  // `groups` name their members by the same cast keys, stored the way the store keeps them: one
  // `members.<nodeId>: true` LEAF per person (module/relmap/relmap-store.js `groupMembersPatch`).
  // A member who is not on this board is dropped, exactly as a link end is. `ghosts: n` adds n
  // membership keys for node ids that stand NOWHERE on the board, which is what taking somebody
  // off the map leaves behind on purpose (`dropNodePatch` does not touch groups, so an undo puts
  // them back in their groups for free) and what `normalizeGraph` filters out on every read. A
  // group's NAME and SHAPE are not gated here either, for the caption's reason.
  const relBoardGraph = (cast, links, groupDefs = [], { unwornChips = [] } = {}) => {
    const seats = relRingsLayout(cast.length);
    const ids = new Map();
    const nodes = {};
    const chipsUsed = new Set(unwornChips);
    cast.forEach((person, i) => {
      const id = foundry.utils.randomID();
      ids.set(person.key, id);
      const spot = seats[i] ?? { left: 50, top: 50 };
      nodes[id] = {
        uuid: person.uuid ?? null,
        name: String(person.name ?? "").slice(0, 120),
        img:  String(person.img ?? ""),
        x:    relClamp(spot.left),
        y:    relClamp(spot.top),
        note: String(person.note ?? "").slice(0, 480),
        subtitle: String(person.subtitle ?? ""),
      };
      // TAG CHIPS, one `chips.<chipId>: true` LEAF per chip (relmap-store.js `nodeChipsPatch`), and
      // Dead on whoever's actor is dead, which is what the system itself puts on a dead arrival.
      const worn = [...(person.chips ?? [])];
      if (person.dead && !worn.includes(RELMAP_DEAD_CHIP)) worn.unshift(RELMAP_DEAD_CHIP);
      if (worn.length) {
        nodes[id].chips = Object.fromEntries(worn.map(chipId => [chipId, true]));
        worn.forEach(chipId => chipsUsed.add(chipId));
      }
    });
    // The board's own copy of every chip it uses (a chip worn that no board defines stays a leaf
    // with nothing behind it: `normalizeGraph` drops it on the way out).
    const chips = {};
    for (const chipId of chipsUsed) if (RELMAP_TEST_CHIP_DEFS[chipId]) chips[chipId] = { ...RELMAP_TEST_CHIP_DEFS[chipId] };
    const edges = {};
    for (const link of links) {
      const a = ids.get(link.a);
      const b = ids.get(link.b);
      if (!a || !b || a === b) continue;
      edges[foundry.utils.randomID()] = {
        a, b,
        label:  String(link.label ?? ""),
        ink:    link.ink  ?? "slate",     // one of RELMAP_INKS, or a #rrggbb of the reader's own
        dir:    link.dir  ?? "none",      // none | a-b | b-a | both
        dash:   link.dash ?? "solid",     // solid | dashed | dotted, a mark the reader made by hand
        // ⚠ NOT CLAMPED HERE, for the reason the caption is not trimmed here: the Test board below
        // stores sizes deliberately outside the bounds so `readSize` holding them to 8..48 — and
        // turning an explicit 16 back into "no size of its own" — is visible against what is stored.
        size:   Number(link.size ?? 0),   // 0 = whatever the sheet sets; else board pixels
        kin:    link.kin  ?? "",          // "" = nobody has been asked; none | parent | child | partner
        src:    link.src  ?? "",          // "" = somebody drew it; "hearts" = the old ratings import
        origin: "",                       // only a seeded introductions line carries one
        note:   String(link.note ?? "").slice(0, 480),
      };
    }
    const groups = {};
    for (const def of groupDefs) {
      const members = {};
      for (const key of def.members ?? []) {
        const id = ids.get(key);
        if (id) members[id] = true;
      }
      for (let k = 0; k < (def.ghosts ?? 0); k++) members[foundry.utils.randomID()] = true;
      // A group nobody on this board is in is dropped here, unless it was MEANT to be one: a group
      // made of ghosts alone is its own fixture (stored, read back empty, drawn as nothing).
      if (!Object.keys(members).length) continue;
      groups[foundry.utils.randomID()] = {
        name:  String(def.name ?? ""),
        shape: def.shape ?? "box",       // box | oval; anything else reads as a box
        ink:   def.ink   ?? "slate",     // one of RELMAP_INKS, or a #rrggbb of the reader's own
        members,
      };
    }
    // `shape` is what Tidy up last put this board into, and a ring is what was actually laid.
    return { version: RELMAP_VERSION, shape: "ring", nodes, edges, groups, chips };
  };

  // ── Tag chips (`graph.chips`, `node.chips`) ──────────────────────────────
  // A chip is defined on each board that uses it, under ONE id across all three, which is what makes
  // it the same chip everywhere (module/relmap/relmap-chips.js): edit Noble on one board and every
  // board's Noble follows. Stored the way the store keeps them: `{name, icon, ink}`, the icon a Font
  // Awesome class from RELMAP_CHIP_ICONS (or "" for none), the ink one of the eight or a #rrggbb.
  // ⚠ NOT GATED HERE, for the caption's reason: the Test board stores a name past the 24-character cap
  // and an icon nobody offers, and the store cutting and dropping them on the way out is the fixture.
  // `dead` is the system's own preset, written the way the system writes it the first time it is worn.
  const RELMAP_DEAD_CHIP = "dead";
  const RELMAP_TEST_CHIP_DEFS = {
    [RELMAP_DEAD_CHIP]: { name: "Dead",      icon: "fa-skull",        ink: "crimson" },
    "fx-noble":         { name: "Noble",     icon: "fa-crown",        ink: "ochre" },
    "fx-healer":        { name: "Healer",    icon: "fa-leaf",         ink: "green" },
    "fx-oathsworn":     { name: "Oathsworn", icon: "fa-handshake",    ink: "rust" },
    "fx-spy":           { name: "Spy",       icon: "fa-user-secret",  ink: "indigo" },
    "fx-debtor":        { name: "Owes a favour", icon: "fa-coins",    ink: "plum" },
    "fx-branded":       { name: "Branded",   icon: "fa-gavel",        ink: "rose" },
    "fx-outcast":       { name: "Outcast",   icon: "",                ink: "#7a3db8" },  // no icon, an ink of the reader's own
    "fx-kin":           { name: "Kin",       icon: "fa-heart",        ink: "slate" },
    // The Test board's edge cases.
    "fx-longest":       { name: "Keeper of the Long Songs", icon: "fa-scroll", ink: "plum" },  // exactly 24, the cap
    "fx-too-long":      { name: "More than twenty-four characters, cut on the way out", icon: "fa-book-open", ink: "indigo" },
    "fx-odd-icon":      { name: "Odd icon",  icon: "fa-not-an-icon",  ink: "green" },  // not on the list: reads as no icon
    "fx-unworn":        { name: "Nobody wears me", icon: "fa-ghost",  ink: "slate" },  // defined, offered, worn by nobody
  };
  // Worn on the Test board and defined on none: a chip leaf with nothing behind it.
  const RELMAP_GHOST_CHIP = "fx-ghost";

  // Whether an actor is dead, by the system's own rule (relmap/relmap-dead.js `isDeadActor`): a
  // character through the Last Door with no insert, or an NPC whose status is Dead. The macro is
  // standalone, so the rule is restated here; keep the two together.
  const relIsDead = (actor) => {
    if (actor?.type === "character") return actor.typedActor?.deathsDoorState === "dead";
    if (actor?.type === "npc") return String(actor.system?.status ?? "").trim().toLowerCase() === "dead";
    return false;
  };

  // THE ORDER THE PARTY IS SEATED IN, on the party board and the Test board alike. A group's outline
  // is worked out from where its members stand, so a group of two people seated on opposite sides of
  // the ring is an outline the width of the board drawn over everybody between them. Seating the
  // party in this order puts every group below round people who sit SIDE BY SIDE (the ring runs
  // clockwise from twelve o'clock and closes back on itself, so Pim sits next to Sael), and leaves
  // the one board-wide group on the Test board as a fixture of its own rather than an accident. A
  // player character not named here is seated after everyone who is.
  const RELMAP_PARTY_SEATS = ["Sael", "Aerin", "Old Bartholomew", "Maelis", "Quill", "Wren", "Coria", "Brakkos", "Pim"];
  const relPartySeat = (name) => {
    const at = RELMAP_PARTY_SEATS.indexOf(name);
    return at < 0 ? RELMAP_PARTY_SEATS.length : at;
  };

  // ── Labels under a name (`node.subtitle`) ───────────────────────────────
  // A label is stored PER BOARD, never on the actor, so the same person can be "The Judge" on the
  // party board and something else on the Test board. Half the party is left without one on each
  // board so labelled and plain people sit side by side. The village board's labels are on the
  // RELMAP_HOME_CAST rows below.
  const RELMAP_PARTY_SUBTITLES = {
    "Old Bartholomew": "The Judge",
    "Brakkos":         "Iron Knight",
    "Pim":             "Squire to Brakkos",
    "Coria":           "Marshal of the watch",
  };
  // Chips on the party board. Brakkos and Coria wear the same chips on the village board, under the
  // same ids, so the two boards share them. Aerin wears one with no label above it.
  const RELMAP_PARTY_CHIPS = {
    "Brakkos": ["fx-noble", "fx-oathsworn"],
    "Pim":     ["fx-oathsworn"],
    "Coria":   ["fx-oathsworn"],
    "Quill":   ["fx-spy"],
    "Aerin":   ["fx-kin"],
  };

  // The Test board, a legend: each label says what it is. WHAT IS DELIBERATELY OUT OF BOUNDS:
  //   * Old Bartholomew's is exactly RELMAP_SUBTITLE_MAX (80), the longest kept untouched;
  //   * Quill's is 109, stored whole and cut to 80 on the way out, and clamped to two lines;
  //   * Wren's is padded with spaces, which the store trims;
  //   * Maelis's is spaces ALONE, which reads as no label at all (an editor sees the "Add a label"
  //     ghost on hover, a player sees nothing).
  // Pim is alone in the "sage" group of one and Brakkos is in the board-wide hexagon, so both group
  // outlines have a labelled member to reach round. Coria is left without one.
  const RELMAP_TEST_SUBTITLES = {
    "Sael":            "a short label",
    "Aerin":           "a label long enough to wrap onto a second line under the name",
    "Old Bartholomew": "exactly eighty characters of a label, the longest one the store keeps untouched.",
    "Quill":           "more than eighty characters, which is more than a label may carry: stored whole, cut to eighty on the way out",
    "Wren":            "   padded with spaces, trimmed on the way out   ",
    "Maelis":          "     ",
    "Pim":             "alone in a group of one",
    "Brakkos":         "inside the board-wide hexagon",
  };
  // The Test board's chips, a legend like its labels:
  //   * Sael wears SEVEN, which is two rows and a "+N" pill naming the rest;
  //   * Aerin's is exactly the 24-character cap, cut with an ellipsis only by the row's width;
  //   * Quill's name is past the cap, stored whole and cut to 24 on the way out;
  //   * Wren's has no icon and an ink of the reader's own;
  //   * Maelis has chips and a label of spaces alone, so the chips hang right under the name;
  //   * Old Bartholomew's 80-character label AND two chips are the deepest a person reaches;
  //   * Pim, alone in a group of one, wears one, so that outline has chips to go round;
  //   * Coria wears an icon nobody offers (read as none) and a chip no board defines (dropped);
  //   * "Nobody wears me" is defined on the board and offered by Add chip, but worn by nobody.
  const RELMAP_TEST_CHIPS = {
    "Sael":            ["fx-noble", "fx-healer", "fx-oathsworn", "fx-spy", "fx-debtor", "fx-branded", "fx-kin"],
    "Aerin":           ["fx-longest"],
    "Quill":           ["fx-too-long"],
    "Wren":            ["fx-outcast"],
    "Maelis":          ["fx-healer", "fx-spy"],
    "Old Bartholomew": ["fx-branded", "fx-noble"],
    "Pim":             ["fx-kin"],
    "Coria":           ["fx-odd-icon", RELMAP_GHOST_CHIP],
  };

  // Who stands on the map's own board. Residents first (they are the village board's own cast and
  // the ones the ledger accounts for), then the people a reader would have added by hand: the
  // example NPC, three of the neighbours, four of the party, and two nodes with NO ACTOR AT ALL.
  // Those last two are their own fixture: a node may be a plain named circle (a faction, a place,
  // somebody nobody has made a sheet for), and everything that resolves a portrait, sorts a
  // chooser or decides who counts as the party has to cope with one.
  //
  // `subtitle` is the label under a name. Short ones, a two-line one (Tierney), one on a person who
  // is a group of one (Gethin, alone in "The Hillfolk"), and one on each actorless circle.
  const RELMAP_HOME_CAST = [
    { name: "Maeve",   subtitle: "Widowed", chips: ["fx-kin"], note: "Still sets a place at the table for her husband. Nobody in the village has ever said a word about it." },
    { name: "Pell" },
    { name: "Tobin",   note: "Has taken in four of Stonetop's orphans over the years, and named none of them out loud as his." },
    { name: "Tovia" },
    { name: "Ennis" },
    { name: "Yannic",  note: "Gone toward the Wood before first light most mornings, and back after dark with his basket full." },
    { name: "Bronwen", subtitle: "Midwife", chips: ["fx-healer"], note: "Knows every birth and every death in this village by heart, and roughly half the parentage." },
    { name: "Vahid",   subtitle: "Keeps the tavern", chips: ["fx-debtor"], note: "Every rumour in Stonetop passes over his bar, and most of them pass back out again improved." },
    { name: "Gethin Iron-Hand", subtitle: "Branded by the Judge", chips: ["fx-branded", "fx-outcast"], note: "Branded by the Judge before the whole square. He wears the mark up in the high country and laughs about it." },
    { name: "Tierney", subtitle: "Whisky runner to the coast, and the only one who knows the bog road at night", chips: ["fx-spy"] },
    { name: "Brogan" },
    { name: "Caradoc" },
    { name: "Wren" },
    { name: "Brakkos", chips: ["fx-noble", "fx-oathsworn"] },
    { name: "Quill" },
    { name: "Coria", chips: ["fx-oathsworn"] },
    // From the Graveyard: through the Last Door with no insert, so dead by the system's rule, and he
    // arrives wearing Dead without this row asking for it (`relIsDead`).
    { name: "Hafgan the Elder", subtitle: "The Judge before Bartholomew", note: "Made his last ruling and stepped through the Last Door. They buried him facing the road." },
    { plain: "The Cult of the Black Water", subtitle: "A faction, not a face", note: "Named aloud by the Judge. Nobody yet knows which faces in Stonetop are under it." },
    { plain: "Marshedge", subtitle: "A place", note:"Not a person. A place two of these people answer to, which is exactly what a nameless node is for." },
  ];

  // The lines on the home board, and between them they reach every field a link has.
  //
  //  * all eight INKS (rose, sage, ochre, indigo, plum, rust, teal, slate);
  //  * all four DIRECTIONS, including `b-a`, which is the one that catches a head drawn at the
  //    wrong end of its own curve;
  //  * both DASHES, with `dotted` used where the table suspects rather than knows;
  //  * all five KIN states: parent, child, partner, an explicit `none`, and the empty string that
  //    means nobody has been asked. Nearly every line carries a real answer, because the link
  //    editor writes one whichever radio is chosen; the unanswered ones are the fixture for a
  //    board drawn before the field existed. Three of THOSE carry a caption with a family word
  //    in it, so "Find family ties" has something to offer and one thing to get WRONG ("wed her
  //    sister" is not a marriage to her), and the explicit `none` sits on a caption thick with
  //    family words, which is the line that button must leave alone however often it is run;
  //  * a FAN of three lines between one pair (Vahid and Quill) and of two between another
  //    (Coria and Pell), which is what spreads a bow and what `edgesBetween` orders;
  //  * a caption of 68 characters, longer than the 60 a caption may be, so the trim that happens
  //    on the way OUT of the store is visible against a stored value nothing has shortened;
  //  * a line with NO caption at all, which draws as a bare stroke;
  //  * three lines stamped `src: "hearts"`, the mark the removed "Pull in ratings" button left
  //    behind. Nothing writes those any more and nothing reads the stamp either — the two controls
  //    that did are gone, and such a line is now drawn, rubbed out and undone like any other — so
  //    what they are still here for is a board carrying the shape a real table's map has.
  const RELMAP_HOME_LINKS = [
    // Family, for the tree. Read as "A is B's ...", which is the direction the editor spells out.
    { a: "Maeve",   b: "Pell",    label: "his mother",                                   ink: "rose",   dir: "a-b",  kin: "parent",  note: "Widowed young and raised him alone. She has never once asked him to leave the watch." },
    { a: "Bronwen", b: "Yannic",  label: "her boy, out the door before she can ask after him", ink: "green", dir: "a-b", kin: "child", note: "Drawn from the son's end on purpose: the same tie as a parent line, stored the other way round." },
    { a: "Ennis",   b: "Wren",    label: "an understanding neither of them has said aloud", ink: "plum", dir: "none", kin: "partner", note: "Ennis is content to let another season go by before either of them says the word." },
    // Family words in the caption, and NOBODY HAS BEEN ASKED. "Find family ties" offers a guess
    // at these three, and is meant to be wrong about the second one.
    { a: "Tobin",   b: "Pell",    label: "as good as a father to the boy after the raid",  ink: "ochre",  dir: "a-b" },
    { a: "Vahid",   b: "Tovia",   label: "wed her sister, and never lets the room forget it", ink: "indigo", dir: "none" },
    { a: "Caradoc", b: "Tobin",   label: "taught his daughter the trade at this forge",     ink: "ochre",  dir: "a-b",  note: "Sends her down from the Delve every spring for a season at the anvil." },
    // Answered "not a family tie", on a caption thick with family words: the one line the guess
    // must never overturn, however many times it is pressed.
    { a: "Bronwen", b: "Maeve",   label: "delivered both her children and neither of them hers", ink: "green", dir: "none", kin: "none", note: "Forty years of midwifery between them and not a drop of blood in common." },

    // The Vahid / Quill fan: three lines between one pair, so the bows spread.
    { a: "Vahid",   b: "Quill",   label: "drinks on credit and pays in stories",           ink: "ochre",  dir: "a-b",  kin: "none", note: "Pays for about a third of what he drinks and is worth every cup of the rest." },
    { a: "Quill",   b: "Vahid",   label: "owes him for a barrel of the good stuff",        ink: "rust",   dir: "a-b",  dash: "dotted", kin: "none", note: "Suspected rather than known. Vahid has not asked and Quill has not offered." },
    { a: "Vahid",   b: "Quill",   label: "",                                              ink: "slate",  dir: "both", kin: "none", note: "Whatever else is between these two, neither has ever put a word to it. This line is drawn without a caption on purpose." },

    // The Coria / Pell fan: two lines, pointing the same way and saying opposite things.
    { a: "Coria",   b: "Pell",    label: "sent him to the gate",                          ink: "indigo", dir: "a-b",  kin: "none", note: "She has never defended the order and she would give it again." },
    { a: "Pell",    b: "Coria",   label: "cannot look at her while he drills",             ink: "rose",   dir: "a-b",  kin: "none",  note: "Three fingers short, on the wall every morning, and civil to her in front of the men." },

    // Deliberately 68 characters, longer than a caption may be drawn at.
    { a: "Ennis",   b: "Quill",   label: "two of his best hoops walked off the yard the week the Fox came home", ink: "rust", dir: "a-b", dash: "dotted", kin: "none", note: "He has never accused him and he has never forgotten." },

    { a: "Brakkos", b: "Pell",    label: "stood over him in the mud",                     ink: "rose",   dir: "a-b",  kin: "none",  note: "Pell knows exactly how close it was. Nobody else does." },
    { a: "Wren",    b: "Yannic",  label: "treat the Wood as a neighbour, not a threat",    ink: "green",  dir: "both", kin: "none", note: "The only two in Stonetop who go in without counting the hours until they are out." },
    { a: "Brogan",  b: "Coria",   label: "turned his riders back at the Maker's Road",     ink: "rust",   dir: "b-a",  kin: "none",  note: "Drawn from Brogan and read the other way: the arrow arrives at him, because this is a thing done TO him." },
    { a: "Vahid",   b: "Bronwen", label: "trade every rumour in the village between them", ink: "indigo", dir: "both" },
    { a: "Vahid",   b: "Tierney", label: "keeps a room for him whenever he passes",        ink: "green",  dir: "a-b" },
    { a: "Vahid",   b: "Maeve",   label: "sends bread up the hill when she will not come", ink: "rose",   dir: "a-b",  kin: "none" },
    { a: "Vahid",   b: "Gethin Iron-Hand", label: "served him once, and has thought about it since", ink: "crimson", dir: "none", dash: "dotted", kin: "none" },
    { a: "Tierney", b: "Marshedge", label: "takes Stonetop's whisky down to the coast",    ink: "slate",  dir: "a-b",  kin: "none" },
    { a: "Brogan",  b: "Marshedge", label: "rides with the Claws who run the watch there", ink: "slate",  dir: "a-b",  kin: "none" },
    { a: "Gethin Iron-Hand", b: "The Cult of the Black Water", label: "suspected, on nothing anyone will say aloud", ink: "plum", dir: "a-b", dash: "dotted", kin: "none", note: "Nobody has proof. The Judge branded him anyway, and the brand is what the village goes by now." },
    { a: "The Cult of the Black Water", b: "Bronwen", label: "she has heard the name three times this season", ink: "plum", dir: "b-a", dash: "dotted", kin: "none" },
    { a: "Gethin Iron-Hand", b: "Brakkos", label: "will settle it one day",                ink: "crimson", dir: "both", kin: "none" },
    { a: "Caradoc", b: "Quill",   label: "would not sell to him twice",                    ink: "ochre",  dir: "a-b",  dash: "dotted", kin: "none" },

    // The old ratings import's own lines. Nothing writes these any more; they are here so the
    // two controls that read them are not left without a fixture. No caption and no note, which
    // is what that button actually drew.
    { a: "Tovia",   b: "Quill",   src: "hearts", ink: "slate", dir: "a-b" },
    { a: "Quill",   b: "Tovia",   src: "hearts", ink: "slate", dir: "a-b" },
    { a: "Tierney", b: "Quill",   src: "hearts", ink: "slate", dir: "a-b" },
  ];

  // The party board's own hand-drawn lines, on top of whatever the introductions seed. Every PC
  // is seated, so a line can be added between any two of them by hand; these cover the fields
  // again on the board that matters most, and put ONE kin tie of each directional kind here too,
  // so the family tree has something to draw on both boards rather than only on the village.
  const RELMAP_PARTY_LINKS = [
    { a: "Sael",    b: "Aerin",   label: "handfasted at midsummer, to nobody's surprise",  ink: "rose",   dir: "none", kin: "partner", note: "Half the village had money on it. Bronwen had money on the year." },
    { a: "Old Bartholomew", b: "Pim", label: "as good as a father to the boy since the raid", ink: "ochre", dir: "a-b", kin: "parent", note: "Answered rather than guessed: the caption would have been guessed the same way, and this line proves the two agree." },
    { a: "Brakkos", b: "Pim",     label: "has stopped shaking the lad off",                ink: "slate",  dir: "a-b",  kin: "none", note: "Short with him in front of others and has twice put himself between Pim and something worse." },
    { a: "Pim",     b: "Brakkos", label: "would take a spear for him, and has said so",    ink: "rose",   dir: "a-b",  kin: "none" },
    { a: "Quill",   b: "Old Bartholomew", label: "under the Judge's brand and unrepentant", ink: "rust",  dir: "a-b",  dash: "dotted", kin: "none", note: "Caught with the reeve's strongbox key in his boot and no answer for it." },
    { a: "Old Bartholomew", b: "Quill", label: "branded him before the whole square",      ink: "rust",   dir: "a-b",  kin: "none" },
    { a: "Aerin",   b: "Maelis",  label: "worries about what the girl is reading",         ink: "indigo", dir: "a-b",  kin: "none" },
    { a: "Maelis",  b: "Aerin",   label: "asks her the questions she cannot answer",       ink: "indigo", dir: "b-a",  kin: "none",  note: "Drawn from Maelis and read back the other way, so the head arrives at the one doing the asking." },
    { a: "Wren",    b: "Coria",   label: "read the ground the same way",                   ink: "green",  dir: "both", kin: "none" },
    { a: "Coria",   b: "Brakkos", label: "counts on him and never says so",                ink: "green",  dir: "a-b",  kin: "none" },
    { a: "Quill",   b: "Wren",    label: "",                                              ink: "plum",   dir: "none", dash: "dotted", kin: "none", note: "Something happened on the road to Marshedge. Neither of them will say what, and this line is here to be asked about." },
  ];

  // ── The third board: "Test" ────────────────────────────────────────────
  // THE WHOLE PARTY AGAIN, AND EVERY WAY A LINE CAN BE DRAWN. The other two boards are pictures of
  // Stonetop, and their lines say what is between two people; the captions here name what the LINE
  // is instead, because this board is a legend rather than a scene. Every one of the four groups
  // the tie bar offers (direction, stroke, ink, caption size) is on it, next to the two fields the
  // bar's own text boxes write (the caption and the note) — so a reader can open the bar on any
  // line here and see the control it came from already showing the answer, and the whole set can be
  // taken in at once instead of a line at a time.
  //
  // WHAT IS DELIBERATELY OUT OF BOUNDS, and why it is not a mistake to be tidied up:
  //   * two lines drawn in "sage" and "teal", the two colours that are no longer offered. Nothing
  //     writes them any more and nothing migrates them either (RELMAP_INK_WAS), so the only way to
  //     see "an old board reads green wherever it is read" is to have an old board;
  //   * a size of 500 and a size of 4, held to 48 and to 8 on the way out, and a size of exactly 16
  //     — the base — which comes back as no size at all. All three are `readSize` doing the one
  //     thing about it that surprises people, against a stored value nothing has shortened;
  //   * a caption over the 60 a caption may be drawn at, and one of exactly 60, and one of none.
  // The macro stores these raw on purpose: `relBoardGraph` neither trims a caption nor clamps a
  // size, so what is in the flag is what was asked for and what is drawn is what the store allows.
  //
  // ⚠ THIS BOARD ARRIVES HIDDEN FROM THE PLAYERS, which is how every board made with "+" arrives
  // (`mapPageData` in module/relmap/relmap-doc.js) and the only fixture the eye in the strip has —
  // the other two boards here are both shown. The GM who runs this macro sees it regardless: a GM
  // tests as OWNER over everything, so `canSeeMapPage` says yes and the eye simply reads as struck
  // through. Press it to hand the board to the table.
  const RELMAP_TEST_LINKS = [
    // The eight inks, each carrying a direction, a stroke and a caption size with it, so the
    // ring reads as one pass through all four groups rather than four passes through one.
    { a: "Aerin",   b: "Quill",   label: "rose · one way · solid",          ink: "rose",   dir: "a-b",  note: "The ordinary line: an ink, a head at the far end, an unbroken stroke and the caption size the sheet sets." },
    { a: "Quill",   b: "Brakkos", label: "green · both ways · dashed",      ink: "green",  dir: "both", dash: "dashed", note: "The middle stroke, and the one a table reaches for most: plainly broken and still plainly a stroke." },
    { a: "Brakkos", b: "Old Bartholomew", label: "ochre · back the other way · dotted", ink: "ochre", dir: "b-a", dash: "dotted", note: "Stored a→b and read b→a, so the head arrives at Brakkos. This is the one that catches an arrow drawn at the wrong end of its own curve." },
    { a: "Old Bartholomew", b: "Sael", label: "indigo · no heads · small",  ink: "indigo", dir: "none", size: 13 },
    { a: "Sael",    b: "Coria",   label: "plum · one way · large",          ink: "plum",   dir: "a-b",  size: 20 },
    { a: "Coria",   b: "Wren",    label: "rust · both ways · very large",   ink: "rust",   dir: "both", size: 24, note: "The two heavier sizes are here beside the two lighter ones on purpose: a size is only legible as a choice next to another one." },
    { a: "Wren",    b: "Maelis",  label: "crimson · dashed · huge",         ink: "crimson", dir: "a-b", dash: "dashed", size: 32 },
    { a: "Maelis",  b: "Pim",     label: "slate · no heads · dotted",       ink: "slate",  dir: "none", dash: "dotted", note: "Slate is the ink a line is drawn in when nobody has chosen one, so this is what the default looks like said out loud." },

    // The two colours that were taken away. Read as green, stored as they were written.
    { a: "Pim",     b: "Aerin",   label: "sage, a colour that is gone",     ink: "sage",   dir: "a-b",  note: "Drawn before there was one green instead of three. Nothing rewrote it; the sanitiser reads it green on every client, and the next edit to it stores the new key by itself." },
    { a: "Pim",     b: "Brakkos", label: "teal, the other one",             ink: "teal",   dir: "none", dash: "dashed", note: "The second of the two. Both read green, which is why a table could not tell them apart in the first place." },

    // A colour of the reader's own: the ninth answer to the ink question, stored in the same field.
    // All three clear the 3:1 the chooser holds a colour to (RELMAP_INK_FLOOR), because what is
    // stored is what `deepenInk` handed back — a hex written by some other route is one nobody vetted.
    { a: "Aerin",   b: "Brakkos", label: "a colour of the reader's own",    ink: "#7a1f5c", dir: "a-b", note: "Not one of the eight. The line carries the hex inline and the class says only that it is custom." },
    { a: "Sael",    b: "Maelis",  label: "custom, dashed, large",           ink: "#0f5f6b", dir: "both", dash: "dashed", size: 20 },
    { a: "Coria",   b: "Pim",     label: "custom, dotted, and quiet",       ink: "#8a3b12", dir: "none", dash: "dotted" },

    // The caption size, at and past the edges of what may be asked for.
    { a: "Quill",   b: "Maelis",  label: "a size nobody offered: 18",       ink: "indigo", dir: "a-b",  size: 18, note: "Off the ladder of five, typed into the field at the foot of the size panel." },
    { a: "Aerin",   b: "Coria",   label: "500, held to 48",                 ink: "rust",   dir: "none", size: 500, note: "A reader who types 500 wants the biggest caption there is, so the number is held to the ceiling rather than thrown away and replaced with the ordinary size." },
    { a: "Brakkos", b: "Wren",    label: "4, held to 8",                    ink: "ochre",  dir: "none", size: 4, note: "The floor is the size below which the board stops drawing captions at all, so nothing can be chosen and then never seen." },
    { a: "Old Bartholomew", b: "Wren", label: "16, the base, read as none", ink: "slate",  dir: "a-b",  size: 16, note: "Stored as an explicit 16 and read back as no size of its own, which is the honest record of choosing the size the sheet already sets. Everything else on this board with no size reads the same way." },

    // The caption itself: over the bound, exactly on it, and absent.
    { a: "Quill",   b: "Sael",    label: "sixty-eight characters, which is eight more than a caption may carry", ink: "plum", dir: "a-b", note: "Stored whole and trimmed on the way out, so the 60 the store keeps is visible against what was written." },
    { a: "Aerin",   b: "Sael",    label: "exactly sixty characters of a caption, counted to the letter", ink: "green", dir: "both", note: "The longest caption that survives the trim untouched." },
    { a: "Brakkos", b: "Maelis",  label: "",                                ink: "crimson", dir: "b-a", dash: "dotted", note: "No caption at all: a bare stroke, and a note that only opens in the tie bar. Every other line here says what it is; this one is what a line with nothing written on it looks like." },

    // A fan of three between one pair and a fan of two between another, which is what spreads the
    // bows apart and what `edgesBetween` puts in order.
    { a: "Old Bartholomew", b: "Coria", label: "one of three",              ink: "rose",   dir: "a-b" },
    { a: "Coria",   b: "Old Bartholomew", label: "two of three",            ink: "indigo", dir: "b-a",  dash: "dashed" },
    { a: "Old Bartholomew", b: "Coria", label: "three of three",            ink: "ochre",  dir: "both", dash: "dotted", size: 13 },
    { a: "Wren",    b: "Pim",     label: "one of two",                      ink: "green",  dir: "a-b" },
    { a: "Pim",     b: "Wren",    label: "two of two, pointing back",       ink: "rust",   dir: "a-b",  note: "Drawn from the other end, so the pair's two heads arrive at opposite portraits." },
  ];

  // ── Named groups: an outline round some people, and what they are ─────
  // A group is a name, a shape (box or oval), an ink, and WHO IS IN IT. Its outline is never stored:
  // the board wraps it round wherever its members stand (`groupOutline` in relmap-geometry.js), so
  // every group below is round people who sit next to each other in the seating order, or the
  // outline would be drawn across the whole board. See RELMAP_PARTY_SEATS for the party's order;
  // the village board seats RELMAP_HOME_CAST in the order it is written.
  //
  // Between the three boards these reach: both shapes; an overlap (one person in two groups that
  // are not one inside the other); NESTING, where an outer outline is drawn round the inner OUTLINES
  // rather than merely round the same faces; a group of one; a group of actorless circles; people in
  // no group at all; and, on the Test board, everything a group can hold that the group bar would
  // never write.

  // The village board. Clockwise from twelve: Maeve, Pell, Tobin | Tovia, Ennis | Yannic (in nothing)
  // | Bronwen, Vahid | Gethin, Tierney, Brogan, Caradoc | the four PCs | the two plain circles.
  const RELMAP_HOME_GROUPS = [
    // Tobin is in both of the first two, which is the overlap: neither group is inside the other.
    { name: "Pell's family, by blood and by raising", shape: "oval", ink: "rose",   members: ["Maeve", "Pell", "Tobin"] },
    { name: "The trades on the square",               shape: "box",  ink: "ochre",  members: ["Tobin", "Tovia", "Ennis"] },
    { name: "Where every rumour goes",                shape: "oval", ink: "indigo", members: ["Bronwen", "Vahid"] },
    // One outer group holding two inner ones side by side, one of them a group of a single person.
    { name: "From beyond the valley",                 shape: "box",  ink: "plum",   members: ["Gethin Iron-Hand", "Tierney", "Brogan", "Caradoc"] },
    { name: "The Hillfolk",                           shape: "oval", ink: "crimson", members: ["Gethin Iron-Hand"] },
    { name: "Marshedge's own",                        shape: "box",  ink: "slate",  members: ["Tierney", "Brogan"] },
    { name: "Those who go out past the Wall",         shape: "oval", ink: "green",  members: ["Wren", "Brakkos", "Quill", "Coria"] },
    // Two circles with no actor behind them, so the outline has nothing to resolve a portrait from.
    { name: "Not a person among them",                shape: "box",  ink: "rust",   members: ["The Cult of the Black Water", "Marshedge"] },
  ];

  // The party board. Sael, Aerin, Old Bartholomew | Maelis, Quill (in nothing) | Wren, Coria,
  // Brakkos, Pim. Coria is in two groups; "Handfasted" sits inside "Who answer to a god".
  const RELMAP_PARTY_GROUPS = [
    { name: "Handfasted",                             shape: "oval", ink: "rose",   members: ["Sael", "Aerin"] },
    { name: "Who answer to a god",                    shape: "box",  ink: "ochre",  members: ["Sael", "Aerin", "Old Bartholomew"] },
    { name: "Read the ground the same way",           shape: "oval", ink: "green",  members: ["Wren", "Coria"] },
    { name: "The shield wall",                        shape: "box",  ink: "rust",   members: ["Coria", "Brakkos", "Pim"] },
  ];

  // The Test board, a legend again: each group's name says what it is. WHAT IS DELIBERATELY OUT OF
  // BOUNDS, for the reasons the lines above are:
  //   * a shape nobody offers ("hexagon"), read as a box, on a group whose two members sit on
  //     opposite sides of the ring, so its outline crosses everyone between them (who must NOT dim
  //     when it is lit: a lit group rings its members and leaves everyone else alone);
  //   * a name of 71 characters, over the 60 a name may be drawn at, on that same group;
  //   * a group drawn in "sage", read as green, as a line in that colour is;
  //   * a membership key for somebody no longer on the board (`ghosts`), and a group made of nothing
  //     else, which is stored, read back empty, and draws no outline at all;
  //   * the same two people in two groups, which is a TIE the board breaks by id so the two still
  //     draw as two outlines rather than one on top of the other. The second of them has no name.
  const RELMAP_TEST_GROUPS = [
    // Three deep: each outline round the one inside it, a step clear of its line and name.
    { name: "one person, an oval",                    shape: "oval", ink: "rose",   members: ["Sael"] },
    { name: "a box round the oval",                   shape: "box",  ink: "ochre",  members: ["Sael", "Aerin"] },
    { name: "an oval round the box: three deep",      shape: "oval", ink: "indigo", members: ["Sael", "Aerin", "Old Bartholomew"] },
    // An overlap at Quill, and the box carries a member who has been taken off the map.
    { name: "a box, and one member taken off the map", shape: "box", ink: "plum",   members: ["Maelis", "Quill"], ghosts: 1 },
    { name: "an oval sharing Quill with the box",     shape: "oval", ink: "crimson", members: ["Quill", "Wren"] },
    // The tie: the same two people, twice. Colours of the reader's own, as a line may carry.
    { name: "the same two, in a colour of the reader's own", shape: "box", ink: "#0f5f6b", members: ["Coria", "Brakkos"] },
    { name: "",                                       shape: "oval", ink: "#7a1f5c", members: ["Coria", "Brakkos"] },
    { name: "sage, a colour no longer offered, read as green", shape: "oval", ink: "sage", members: ["Pim"] },
    { name: "a shape nobody offered, read as a box, round two people the board apart", shape: "hexagon", ink: "slate", members: ["Old Bartholomew", "Brakkos"] },
    { name: "nobody left standing in it: stored, and drawn as nothing", ink: "rust", members: [], ghosts: 2 },
  ];

  // ── The Marshal's crew, as People ──────────────────────────────────────
  // Every NAMED crew member gets a Person of their own (an npc in the "Followers" folder), linked
  // from their roster row by `personUuid` and back by `crewMember` (module/actors/character/
  // crew-people.js), so they can go on the relationship map and keep hearts toward the PCs. The
  // sheet makes them itself the first time it renders; they are made HERE, in the same shape,
  // because the relationship map below needs their uuids now and the macro never renders a sheet.
  //
  // What the fixture covers:
  //   * three named members, each with a linked Person carrying hearts toward some of the PCs, so
  //     renaming one (on the roster's pencil OR the Person's own sheet) and changing a face can be
  //     watched following on the other side;
  //   * a FOURTH named member, Ffion, with NO Person, beside a hand-made "Ffion" Person a GM made
  //     before the feature existed. Opening Coria's sheet makes a second Ffion; the pencil's
  //     "Link a Person…" then points her at the hand-made one and deletes the copy the sheet made,
  //     which is the duplicate the feature was asked for to get rid of;
  //   * two anonymous members left over (the crew is six by default), for "Name them".
  // All four Persons are on the party board, in a "Coria's crew" group, with lines to the party.
  //
  // `hearts` name a PC by preset name; one who was never created is skipped.
  const TEST_CREW_MEMBERS = [
    { name: "Hywel", tag: "old", traits: ["scars", "tells tall tales"],
      hearts: {
        Coria:   { hearts: 5, notes: "Followed her father before her. Would follow her into the Maw and complain the whole way down." },
        Brakkos: { hearts: 4, notes: "Respects a man who holds the line." },
        Pim:     { hearts: 2, notes: "Thinks the boy will get somebody killed. Probably himself." },
      } },
    { name: "Gwenllian", tag: "sharp-eyed", traits: ["whistler", "grudge against Quill"],
      hearts: {
        Coria: { hearts: 4 },
        Quill: { hearts: 1, notes: "Counts her purse every time he walks past, and has been right twice." },
      } },
    { name: "Ifan", tag: "rookie", traits: ["idolizes Brakkos", "nightmares"],
      hearts: {
        Brakkos: { hearts: 5, notes: "Copies the way he stands." },
        Coria:   { hearts: 3, notes: "Afraid of her, which she says is the right start." },
      } },
  ];
  // Named on the roster with no Person yet, and the Person made for her by hand.
  const TEST_CREW_UNLINKED = { name: "Ffion", tag: "kind", traits: ["sings"] };
  const TEST_CREW_HANDMADE = {
    name: "Ffion",
    occupation: "Coria's crew (made by hand)",
    notes: "<p>Made by hand, before crew members had People of their own. Open Coria's sheet, press the pencil beside Ffion on the crew roster, and use <strong>Link a Person…</strong> to make her this Ffion. The copy the sheet made for her is deleted.</p>",
    hearts: { Coria: { hearts: 4, notes: "Sings on the march. Coria has never once asked her to stop." } },
  };
  const TEST_CREW_LINKS = [
    { a: "Coria",     b: "Hywel",     label: "her sergeant in all but name",        ink: "green", dir: "both", kin: "none" },
    { a: "Ifan",      b: "Brakkos",   label: "copies the way he stands",            ink: "ochre", dir: "a-b",  kin: "none" },
    { a: "Gwenllian", b: "Quill",     label: "counts her purse when he walks past", ink: "rust",  dir: "a-b",  kin: "none" },
    { a: "Coria",     b: "Ffion",     label: "has never asked her to stop singing", ink: "rose",  dir: "a-b",  kin: "none" },
  ];
  const TEST_CREW_GROUP = { name: "Coria's crew", shape: "oval", ink: "green", members: ["Hywel", "Gwenllian", "Ifan", "Ffion"] };

  // The crew member's Person as crew-people.js#crewMemberPersonData builds one, plus the test flag
  // (so a re-run deletes it) and the hearts. The stamp says the Person and the roster agree, so
  // the sheet's first render finds nothing to sync.
  const crewPersonOccupation = (whose, crewName) => {
    const base = whose ? `${whose}'s crew` : "Crew";
    return crewName ? `${crewName} (${base})` : base;
  };
  const crewPersonTraits = (row) => [row.tag, ...(row.traits ?? [])].filter(Boolean).join(", ");

  // Returns { marshal, people } (people in roster order, the hand-made Ffion last), or null when no
  // Marshal was created (SKIP_PLAYBOOKS, or a partial run).
  const seedCrewPeople = async (pcs = [], marshal = null) => {
    if (!marshal) return null;
    const pcByName = new Map(pcs.map(pc => [pc.name, pc]));
    const relationshipsFor = (hearts = {}) => {
      const out = {};
      for (const [pcName, entry] of Object.entries(hearts)) {
        const pc = pcByName.get(pcName);
        if (pc) out[pc.id] = buildRelEntry(entry);
      }
      return out;
    };
    const crewName   = marshal.getFlag(FLAG_SCOPE, "crew")?.name ?? "";
    const occupation = crewPersonOccupation(marshal.name, crewName);
    const marker     = `${BESTIARY_ICON_DIR}/human-individual.svg`;
    // The system's own folder (follower-actors.js#ensureFollowerFolder), NOT a test folder: it is
    // where the sheet files every follower's actor, and real ones may already be in it.
    let folder = game.folders?.find(f => f.type === "Actor" && f.name === "Followers");
    if (!folder) folder = await Folder.create({ name: "Followers", type: "Actor", color: "#6b5a3e" });
    const ownership = foundry.utils.deepClone(marshal.ownership ?? {});
    const token = {
      displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
      actorLink: true, texture: { src: marker },
    };

    const people = [];
    const rows = [];
    for (const member of TEST_CREW_MEMBERS) {
      const row = { name: member.name, tag: member.tag, traits: [...member.traits] };
      const traits = crewPersonTraits(row);
      const person = await Actor.create({
        name: member.name, type: "npc", img: marker, folder: folder?.id ?? null, ownership,
        system: { occupation, traits, hasStats: false, relationships: relationshipsFor(member.hearts) },
        prototypeToken: token,
        flags: { [FLAG_SCOPE]: {
          [TEST_FLAG]: true,
          crewMember: { characterUuid: marshal.uuid, made: true },
          crewMemberCard: { name: member.name, img: "", frame: null, occupation, traits },
        } },
      });
      if (!person) continue;
      people.push(person);
      rows.push({ ...row, personUuid: person.uuid });
    }
    rows.push({ name: TEST_CREW_UNLINKED.name, tag: TEST_CREW_UNLINKED.tag, traits: [...TEST_CREW_UNLINKED.traits] });

    // The hand-made one: a plain Person at the sidebar root, on nobody's crew, as a GM would have
    // made her. Not in Followers, and no crew flags, which is what makes her linkable.
    const handmade = await Actor.create({
      name: TEST_CREW_HANDMADE.name, type: "npc", img: marker, ownership,
      system: {
        occupation: TEST_CREW_HANDMADE.occupation, notes: TEST_CREW_HANDMADE.notes,
        relationships: relationshipsFor(TEST_CREW_HANDMADE.hearts),
      },
      prototypeToken: token,
      flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } },
    });
    if (handmade) people.push(handmade);

    // The whole array in one write (a dotted write into an array flag turns it into an object).
    // Quiet: the ledger would otherwise file four "joined the crew" rows dated today.
    await marshal.update({ [`flags.${FLAG_SCOPE}.crew.individuals`]: rows }, { stonetopLedger: true });
    const linked = people.length - (handmade ? 1 : 0);
    console.log(`[TEST] Named ${rows.length} of ${marshal.name}'s crew (${rows.map(r => r.name).join(", ")}): ${linked} have a Person in Followers, Ffion does not yet, and a hand-made "Ffion" waits to be linked.`);
    return { marshal, people };
  };

  // Build all three boards and file them as one map. Returns what was written, or null when there is
  // no party to put on it (a run that created nothing has no map worth making).
  //
  // ⚠ THE PARTY BOARD SORTS IN FRONT of the home board, which is where the system itself puts it
  // (`partySort`, a whole step ahead of the first page). Written that way here so that the first
  // open has nothing to correct: `liftPartyPage` compares before it writes, and a board already
  // at the front costs one comparison instead of a broadcast to the whole table.
  const seedRelationshipMap = async ({ pcs = [], villagers = [], npc = null, graves = [], crew = [] }) => {
    if (!game.user?.isGM || !pcs.length) return null;

    const byName = new Map();
    for (const actor of [...pcs, ...villagers, npc, ...graves].filter(Boolean)) {
      if (!byName.has(actor.name)) byName.set(actor.name, actor);
    }
    // A cast row either points at an actor (and is dropped when that actor was never created, so
    // a partial run still produces a coherent board) or is a plain named circle with no sheet.
    const castRow = (row) => {
      const subtitle = row.subtitle ?? "";
      const chips = row.chips ?? [];
      if (row.plain) return { key: row.plain, uuid: null, name: row.plain, img: "", note: row.note ?? "", subtitle, chips };
      const actor = byName.get(row.name);
      return actor
        ? { key: row.name, uuid: actor.uuid, name: actor.name, img: actor.img ?? "", note: row.note ?? "", subtitle, chips, dead: relIsDead(actor) }
        : null;
    };
    // The party as a cast, with this board's own labels and chips (both per board, never per actor).
    const pcCast = (labels, chips = {}) => seatedPcs.map(pc => ({
      key: pc.name, uuid: pc.uuid, name: pc.name, img: pc.img ?? "", note: "", subtitle: labels[pc.name] ?? "",
      chips: chips[pc.name] ?? [], dead: relIsDead(pc),
    }));

    const homeCast  = RELMAP_HOME_CAST.map(castRow).filter(Boolean);
    // Seated in RELMAP_PARTY_SEATS order, so every party group is round neighbours.
    const seatedPcs = [...pcs].sort((a, b) => relPartySeat(a.name) - relPartySeat(b.name));
    const partyCast = pcCast(RELMAP_PARTY_SUBTITLES, RELMAP_PARTY_CHIPS);
    if (!partyCast.length) return null;
    // The Marshal's crew (seedCrewPeople) after the party, side by side so their group is round
    // neighbours. Their portraits are Persons, so renaming one shows here too.
    for (const person of crew) {
      partyCast.push({ key: person.name, uuid: person.uuid, name: person.name, img: person.img ?? "", note: "", subtitle: "", chips: [] });
    }

    const homeGraph  = relBoardGraph(homeCast, RELMAP_HOME_LINKS, RELMAP_HOME_GROUPS);
    const partyGraph = relBoardGraph(partyCast,
      crew.length ? [...RELMAP_PARTY_LINKS, ...TEST_CREW_LINKS] : RELMAP_PARTY_LINKS,
      crew.length ? [...RELMAP_PARTY_GROUPS, TEST_CREW_GROUP] : RELMAP_PARTY_GROUPS);
    // The Test board seats the SAME cast as the party board and shares nothing else with it: its
    // own node ids, its own ring, its own lines. Built from a second copy of the cast rather than
    // from the party graph, because two boards holding the same person are two nodes — that is
    // what makes a board a board (see the header of module/relmap/relmap-doc.js) — and reusing the
    // party's ids would draw the Test board's lines onto portraits that are not on it.
    const testGraph  = relBoardGraph(pcCast(RELMAP_TEST_SUBTITLES, RELMAP_TEST_CHIPS), RELMAP_TEST_LINKS, RELMAP_TEST_GROUPS, { unwornChips: ["fx-unworn"] });

    // The village board's ledger: every RESIDENT this board has been handed, by the identity the
    // store recognises a person by (their uuid). Only residents, because only residents are what
    // the automatic pass would offer; the neighbours and the party on this board were put there
    // by hand and the ledger has no opinion about them.
    const residentNames = new Set(STEADING_TEST_RESIDENTS.map(p => p.name));
    const seated = homeCast.filter(row => row.uuid && residentNames.has(row.key)).map(row => row.uuid);

    // ── The map this world already has ──────────────────────
    // WRITTEN INTO THE WORLD'S OWN MAP, NEVER INTO A SECOND ONE. Every world is given a
    // relationship map called "Stonetop" during setup (module/relmap/relmap-make.js), filed in the
    // system's own "Relationship Maps" folder. This macro used to create an entry of its own beside
    // it and delete the seeded one only while every board on it was still empty, and the window
    // seats the village and party boards the first time anybody opens the map: so by the time the
    // fixtures were run the seeded map usually was not empty any more, and the sidebar ended up
    // holding TWO entries called "Stonetop". The map is the feature; a fixture on a map of its own
    // is a fixture the steading sheet's own tab never opens on.
    //
    // So: find the map, take its three boards over, and put the fixture on them. A map is created
    // here only when the world genuinely has none (a GM deleted theirs, and the once-only seed
    // latch in relmap-make.js means setup will not offer another), and that one is made exactly as
    // the system makes one: in the system's folder, with the system's sheet class on it.
    //
    // ⚠ THE BOARDS THIS TOUCHES ARE OVERWRITTEN, which is the honest reading of what a fixture
    // macro does: whatever stood on the village and party boards is replaced by the fixture's cast
    // and lines. The cleanup pass EMPTIES them again rather than deleting the map, because the map
    // is the world's and only what is written on it was ever ours.

    // First, any map an OLDER run of this macro left behind. Those carry the test flag and are ours
    // to remove, and removing them is what clears the duplicate "Stonetop" an old run created.
    const strayMaps = (game.journal?.contents ?? []).filter(j => (
      j.getFlag(FLAG_SCOPE, "relationshipMap") && j.getFlag(FLAG_SCOPE, TEST_FLAG)));
    if (strayMaps.length) await JournalEntry.deleteDocuments(strayMaps.map(j => j.id));

    // The map itself: the one named for the steading if there is one, else whichever the world has.
    const maps = (game.journal?.contents ?? []).filter(j => j.getFlag(FLAG_SCOPE, "relationshipMap"));
    let entry = maps.find(j => j.name === RELMAP_MAP_NAME) ?? maps[0] ?? null;
    const made = !entry;
    if (!entry) {
      let folder = game.folders?.find(f => f.type === "JournalEntry" && f.name === RELMAP_FOLDER.name);
      if (!folder) {
        folder = await Folder.create({ name: RELMAP_FOLDER.name, type: "JournalEntry", color: RELMAP_FOLDER.color });
      }
      entry = await JournalEntry.create({
        name:   RELMAP_MAP_NAME,
        folder: folder?.id ?? null,
        // Owned by EVERYBODY, which is the whole reason a map is a JournalEntry: a player may edit
        // a document they own, and the server broadcasts their change to the rest of the table for
        // free. A map created at OBSERVER is one the players can look at and never touch.
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        // Without the sheet class the sidebar row opens a blank prose entry instead of the board.
        flags: { core: { sheetClass: RELMAP_SHEET_CLASS } },
      });
    }
    if (!entry) return null;

    // On the ENTRY this key is the MARK that says "this is a map" plus the record of which
    // self-seating boards it has been given. It is NOT a graph here; the graphs are on the pages.
    // Both meanings share one key on purpose (see RELMAP_FLAG in module/relmap/relmap-store.js): a
    // map found by one key and read through another is a map that can be half-recognised. An UPDATE
    // rather than a create, so a map that already carried a version keeps everything else it had;
    // the two marks say the window's seeding passes have nothing left to do, which is now true.
    //
    // ONLY A MAP THIS MACRO MADE CARRIES THE TEST FLAG, and that is what the cleanup pass goes by:
    // a map of ours is deleted whole, the world's own map is emptied and kept.
    const entryFix = {
      [`flags.${FLAG_SCOPE}.relationshipMap`]: { version: RELMAP_VERSION, partyBoard: true, villageBoard: true },
    };
    if (made) entryFix[`flags.${FLAG_SCOPE}.${TEST_FLAG}`] = true;
    if (entry.getFlag("core", "sheetClass") !== RELMAP_SHEET_CLASS) {
      entryFix["flags.core.sheetClass"] = RELMAP_SHEET_CLASS;
    }
    await entry.update(entryFix);

    // The three boards, found before any is made. The system's two are recognised by their own
    // marks and a board this macro wrote last time by its name; whatever is left over at the front
    // of the strip is the village board, because the map's first board is what the system adopts as
    // one. Resolved in this order so a party board sorted ahead of everything is never mistaken for
    // the village board and quietly renamed.
    const mapPages = (entry.pages?.contents ?? [])
      .filter(page => page.getFlag(FLAG_SCOPE, "relationshipMap"))
      .sort((a, b) => (Number(a.sort) || 0) - (Number(b.sort) || 0));
    const byMark = (mark, name) => mapPages.find(page => page.getFlag(FLAG_SCOPE, mark))
      ?? mapPages.find(page => page.name === name)
      ?? null;
    const partyFound   = byMark("relationshipPartyBoard", RELMAP_PARTY_PAGE);
    const testFound    = mapPages.find(page => page.name === RELMAP_TEST_PAGE) ?? null;
    const villageFound = byMark("relationshipVillageBoard", entry.name)
      ?? mapPages.find(page => page !== partyFound && page !== testFound)
      ?? null;

    // One board that has to exist before it can be written: the one that was found, put under the
    // name and the place in the strip this fixture expects, or a new one.
    //
    // ⚠ CREATED ON THE ENTRY AND NOT INSIDE ITS CREATE, which is what lets core hand the maker
    // their own grant: `ownership[creator] = OWNER` is written into a document created on its own
    // and NOT into one created inside its parent (see `mapPageData` in module/relmap/relmap-doc.js).
    // So the hidden board made here is still one the GM who ran the macro can open.
    const ensurePage = async (page, { name, sort, hidden = false }) => {
      if (page) {
        const fix = {};
        if (page.name !== name) fix.name = name;
        if ((Number(page.sort) || 0) !== sort) fix.sort = sort;
        if (Object.keys(fix).length) await page.update(fix);
        return page;
      }
      const data = { name, type: "text", sort, flags: { [FLAG_SCOPE]: { relationshipMap: relBoardGraph([], []) } } };
      if (hidden) data.ownership = { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE };
      const fresh = await entry.createEmbeddedDocuments("JournalEntryPage", [data]);
      return fresh?.[0] ?? null;
    };

    // ⚠ THE PARTY BOARD SORTS IN FRONT of the village board, which is where the system itself puts
    // it (`partySort`, a whole step ahead of the first page). Written that way here so that the
    // first open has nothing to correct: `liftPartyPage` compares before it writes, and a board
    // already at the front costs one comparison instead of a broadcast to the whole table. The Test
    // board goes on the end, where a board somebody adds by hand lands. The village board is named
    // after the MAP rather than after the steading, which is what `ensureFirstMapPage` calls it.
    const villagePage = await ensurePage(villageFound, { name: entry.name, sort: 0 });
    const partyPage   = await ensurePage(partyFound,   { name: RELMAP_PARTY_PAGE, sort: -RELMAP_PAGE_SORT });
    const testPage    = await ensurePage(testFound,    { name: RELMAP_TEST_PAGE, sort: RELMAP_PAGE_SORT, hidden: true });

    // A board, written whole. TWO WRITES AND NOT ONE, because a document update MERGES: setting the
    // graph over a board that already has people on it would leave every one of their nodes in
    // place under its own id, and the fixture's lines would be drawn across a board holding a
    // crowd. So the flag is dropped outright first, through the dropKey deletion this macro uses
    // everywhere. The test flag rides along on every board this writes: it is what the cleanup pass
    // empties, and it is the only thing that tells the fixture's boards from the table's own.
    const writeBoard = async (page, graph, marks = {}) => {
      if (!page) return null;
      await page.update(dropKey(`flags.${FLAG_SCOPE}.relationshipMap`));
      await page.update({ flags: { [FLAG_SCOPE]: { relationshipMap: graph, [TEST_FLAG]: true, ...marks } } });
      return page;
    };

    // The village board's ledger goes on with its graph: every RESIDENT this board has been handed,
    // by the identity the store recognises a person by (their uuid). Only residents, because only
    // residents are what the automatic pass would offer; the neighbours and the party on this board
    // were put there by hand and the ledger has no opinion about them. Without it the next open
    // would seat all eight residents a second time.
    await writeBoard(villagePage, homeGraph, { relationshipVillageBoard: { seated } });
    await writeBoard(partyPage,   partyGraph, { relationshipPartyBoard: true });
    await writeBoard(testPage,    testGraph);

    const count = (graph) => ({
      people: Object.keys(graph.nodes).length,
      lines:  Object.keys(graph.edges).length,
      groups: Object.keys(graph.groups ?? {}).length,
      labels: Object.values(graph.nodes).filter(n => n.subtitle).length,
      chips:  Object.values(graph.nodes).reduce((sum, n) => sum + Object.keys(n.chips ?? {}).length, 0),
    });
    const home = count(homeGraph);
    const party = count(partyGraph);
    const test = count(testGraph);
    console.log(`[TEST] Relationship map "${entry.name}" (${made ? "created: this world had no map at all" : "the world's own, written into rather than duplicated"}): ${home.people} people, ${home.lines} lines, ${home.groups} groups, ${home.labels} labels and ${home.chips} chips on the village board, ${party.people}, ${party.lines}, ${party.groups}, ${party.labels} and ${party.chips} on "${RELMAP_PARTY_PAGE}", ${test.people}, ${test.lines}, ${test.groups}, ${test.labels} and ${test.chips} on "${RELMAP_TEST_PAGE}" (hidden from the players until the eye is pressed). The introductions lines are seeded by the window on first open.`);
    return { entry, home, party, test };
  };

  // ── Steading people: the Residents / Neighbors NPC actors ──────────────
  // The two Actor folders the steading's people live in, mirroring PEOPLE_FOLDERS in
  // module/actors/steading/steading-people.js — same names and colours, so the seeded NPCs
  // land in the folders the system itself creates on every load and uses for its own add
  // flows. Deliberately NOT flagged isTest: they are the system's folders, not ours, so the
  // empty-flagged-folder prune must leave them (and ensurePeopleFolders puts them back
  // anyway). Only the NPCs inside carry the flag.
  const PEOPLE_FOLDERS = {
    residents: { name: "Residents of Stonetop", color: "#7a5c3e" },
    neighbors: { name: "Neighbors of Stonetop", color: "#5c6b7a" },
  };
  const ensurePeopleFolder = async (list) => {
    const spec = PEOPLE_FOLDERS[list];
    if (!spec) return null;
    let f = game.folders?.find(x => x.type === "Actor" && x.name === spec.name);
    if (!f) f = await Folder.create({ name: spec.name, type: "Actor", color: spec.color });
    return f;
  };

  // Shape one person definition into `npc` Actor data, mirroring createPersonNpc: the roster
  // columns map to system fields, a resident's Home defaults to "Stonetop" (they live there
  // by definition), and the actor carries OBSERVER by default because Residents/Neighbors
  // show on the often player-visible steading sheet — unlike GM-prep monsters and threats.
  // `notes` is an HTMLField rendered through enrichHTML in the roster's Notes cell, so the
  // plain line is paragraph-wrapped rather than dropped in raw. `rels` become the NPC's own
  // per-PC hearts, resolved by character name against the PCs this run created.
  const buildPersonNpcData = (person, list, pcs, folderId) => {
    const relationships = {};
    for (const r of (person.rels ?? [])) {
      const pc = (pcs ?? []).find(a => a?.name === r.name);
      if (!pc) continue;
      const entry = buildRelEntry(r);
      if (Object.keys(entry).length) relationships[pc.id] = entry;
    }
    return {
      name: person.name,
      type: "npc",
      folder: folderId ?? null,
      ownership: { default: OBSERVER },
      system: {
        occupation: person.occupation ?? "",
        traits:     person.traits ?? "",
        relations:  person.relations ?? "",
        home:       person.home ?? (list === "residents" ? "Stonetop" : ""),
        instinct:   person.instinct ?? "",
        notes:      person.notes ? `<p>${person.notes}</p>` : "",
        relationships,
      },
      flags: { [FLAG_SCOPE]: { [TEST_FLAG]: true } },
    };
  };

  // Create every Resident / Neighbor NPC and return both the steading rows that point at
  // them and the actors themselves (the character sheets rate them next). Row shape matches
  // StonetopSteading#addPersonRow exactly — { uuid, id, name, checked } — plus the isTest tag
  // the row-stripping cleanup keys off.
  const seedSteadingPeople = async (pcs) => {
    const out = { residents: [], neighbors: [], actors: [] };
    for (const [list, people] of [["residents", STEADING_TEST_RESIDENTS], ["neighbors", STEADING_TEST_NEIGHBORS]]) {
      const folder = await ensurePeopleFolder(list);
      const docs = await Actor.createDocuments(people.map(p => buildPersonNpcData(p, list, pcs, folder?.id)));
      for (const actor of (docs ?? [])) {
        out[list].push({ uuid: actor.uuid, id: actor.id, name: actor.name, checked: false, isTest: true });
        out.actors.push(actor);
      }
    }
    return out;
  };

  // Write each PC's outgoing relationships (PC_RELATIONSHIPS) onto the character. Keyed per
  // row rather than as one `system.relationships` object so the write merges with anything
  // already stored, exactly as updateRelationship does. Runs after BOTH the characters and
  // the villagers exist, since every key is a live actor id.
  const seedPcRelationships = async (pcs, villagers) => {
    const byName      = new Map([...(pcs ?? []), ...(villagers ?? [])].map(a => [a.name, a]));
    const villagerIds = new Set((villagers ?? []).map(a => a.id));
    let written = 0;
    for (const pc of (pcs ?? [])) {
      const update = {};
      for (const edge of (PC_RELATIONSHIPS[pc.name] ?? [])) {
        const target = byName.get(edge.name);
        if (!target || target.id === pc.id) continue;
        // Steading people start hidden in this section; a rated villager needs the explicit
        // tick or the row never leaves edit mode. An edge that sets `shown` itself wins.
        const shown = edge.shown ?? (villagerIds.has(target.id) ? true : undefined);
        const entry = buildRelEntry({ ...edge, shown });
        if (!Object.keys(entry).length) continue;
        update[`system.relationships.${target.id}`] = entry;
      }
      const keys = Object.keys(update).length;
      if (!keys) continue;
      await pc.update(update);
      written += keys;
    }
    return written;
  };

  // ── Create one character per playbook ──────────────────────────────────
  ui.notifications.info(maxLevel
    ? "[TEST] Creating test characters and playing them up to max level, season by season. This may take a moment…"
    : "[TEST] Creating test characters…");

  // The clock the walk moves (see "The campaign, played forward"), found here rather than with the
  // steading's own seeding further down because the characters are made in its first season. No
  // steading means no clock to walk: everything then happens in the one moment, as it used to, and
  // seedTestTimeline scatters the rows instead.
  const walkSteading = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
  const clockBefore  = walkSteading ? snapshotClock(walkSteading) : null;
  if (walkSteading) {
    pendingClockRestore = () => restoreClock(walkSteading, clockBefore);
    await stampClock(walkSteading, 0);
  }

  // Find or create the "PCs" actor folder so test characters land there.
  let pcFolder = game.folders.find(f => f.type === "Actor" && f.name === "PCs");
  if (!pcFolder) pcFolder = await Folder.create({ name: "PCs", type: "Actor" });

  const created = [];
  // Each character's SHORT playbook slug, the key the timeline's per-playbook rows are written under.
  const createdSlugs = new Map();
  for (const pbDoc of playbookDocs) {
    const sel = buildSelections(pbDoc);

    const actor = await Actor.create({ name: sel.name, type: "character", folder: pcFolder.id });
    await actor.setFlag(FLAG_SCOPE, TEST_FLAG, true);
    createdSlugs.set(actor.id, (pbDoc.system?.slug ?? "").replace(/^the-/, ""));

    const sheet = actor.sheet;
    await sheet._applyPlaybookSelections(pbDoc, sel);

    // Seed the Notes tab with demonstration prose so the tab is exercised on every
    // fixture (onboarding doesn't touch system.notes, so write it directly).
    if (sel.notes) await actor.update({ "system.notes": sel.notes });

    // Mark budgeted starting-move topics (e.g. the Seeker's Well Versed: "Mark 1
    // topic, in addition to the one noted in your Background"). A move carrying both
    // system.markBudget and system.markOptions wants N boxes checked at creation
    // (N = base + perExtra·(ownedCount−1)); onboarding leaves these to the sheet's
    // own checkboxes, so without this the move reads as still needing input. Fill the
    // first N deterministically (matching the macro's "first option" contract) via
    // setCountMark — the same writer the sheet's checkboxes use, which clamps each
    // pick to the move's total budget. Moves with markOptions but NO markBudget (the
    // Would-Be Hero's Potential for Greatness, whose stat slots are marked in play)
    // yield a null budget and are skipped. Keyed by move NAME, so a move owned more
    // than once is processed only once (ownedCount scales the budget instead).
    await applyStartingMoveMarks(actor);

    // Their levels, follower, love letters and (on the Max Level path) arcana come later, in the
    // seasons the walk below plays them in. Created in Spring of Year One, at 1st level.
    console.log(`[TEST] Created: ${actor.name}`);
    created.push(actor);
  }

  // ── Max Level: scatter arcana across the whole roster ──────────────────
  // Only on the Max-Level path. Deal EVERY major arcanum out evenly and at RANDOM
  // across the created characters (18 majors / 9 PCs ⇒ 2 each, every major used
  // exactly once), and give each character 3 randomly drawn minor arcana. DEALT here and
  // PLAYED by the walk below (arcanaSchedule): each card found, worked out and the first minor
  // mastered in seasons of its own, so a sheet's arcana have a history. This is a
  // deliberate exception to the macro's deterministic "first option" contract — the
  // point here is to spread the full set of arcana over the fixtures so the Arcana
  // tab is exercised on every sheet. Arcana are stored only as actor flags (owned/
  // identified/major/minorDraw/minorRoles), so the re-run's Actor.deleteDocuments
  // already tears them down — no separate cleanup needed. Uses Math.random directly
  // (this is a Foundry macro, not a workflow script).
  // actor id → { majors, minors }: what the walk hands each character, and when.
  const dealtArcana = new Map();
  if (maxLevel && created.length) {
    // Fisher–Yates shuffle → a new randomized copy (leaves the source array intact).
    const shuffle = (arr) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    // Round-robin a shuffled item list across `bins` slots so each slot gets an even
    // share (⌊n/bins⌋ or ⌈n/bins⌉), and every item is dealt exactly once.
    const dealEvenly = (items, bins) => {
      const out = Array.from({ length: bins }, () => []);
      shuffle(items).forEach((it, i) => out[i % bins].push(it));
      return out;
    };
    // A random sample of up to n distinct items.
    const sampleN = (arr, n) => shuffle(arr).slice(0, Math.min(n, arr.length));

    const slugOf     = (d) => d.flags?.stonetop?.slug;
    const majorSlugs = majorArcana.map(slugOf).filter(Boolean);
    const minorSlugs = minorArcana.map(slugOf).filter(Boolean);

    if (!majorSlugs.length && !minorSlugs.length) {
      ui.notifications.warn("[TEST] No arcana found in the arcana pack, so the arcana scatter was skipped.");
    } else {
      const majorBins = dealEvenly(majorSlugs, created.length);
      // The Seeker carries homebrew copies of the book's two example cards, so the shipped
      // originals must not also land in her hand. The major is SWAPPED out of her bin rather
      // than dropped, so every major is still dealt exactly once across the roster; her
      // minors are simply sampled from a list without the example in it.
      const seekerIdx = created.findIndex(a => playbookSlugOf(a) === SEEKER_SLUG);
      const seekerBin = seekerIdx >= 0 ? majorBins[seekerIdx] : null;
      for (let k = 0; seekerBin && k < seekerBin.length; k++) {
        if (!EXAMPLE_SLUGS.has(seekerBin[k])) continue;
        const other = majorBins.findIndex((b, i) => i !== seekerIdx && b.some(s => !EXAMPLE_SLUGS.has(s)));
        if (other < 0) break;                                   // a roster too small to swap within
        const j = majorBins[other].findIndex(s => !EXAMPLE_SLUGS.has(s));
        [seekerBin[k], majorBins[other][j]] = [majorBins[other][j], seekerBin[k]];
      }
      for (let i = 0; i < created.length; i++) {
        const actor = created[i];
        if (!actor.typedActor?.addArcanum) continue;
        const majors = majorBins[i] ?? [];
        const minors = sampleN(i === seekerIdx ? minorSlugs.filter(s => !EXAMPLE_SLUGS.has(s)) : minorSlugs, 3);
        dealtArcana.set(actor.id, { majors, minors });
        console.log(`[TEST] Arcana dealt → ${actor.name}: ${majors.length} major (${majors.join(", ") || "none"}), ${minors.length} minor.`);
      }
    }
  }

  // ── The book's two example arcana, authored as HOMEBREW cards ──────────
  // Book I works one card of each tier through as an example: the old scroll case that
  // teaches Laoj Daveth's Galvanic Infusion (p.58) and Noruba's Ice Sphere (p.61). Both
  // ship in the arcana compendium, and copying THOSE two — rather than inventing a pair —
  // is the whole point: the same content, authored the way a GM authors it, has to read on
  // the sheet exactly like the shipped card does, and the book is the reference you hold
  // beside it. Nothing else in these fixtures exercises the homebrew path at all — the card
  // editor, the world-Item branch of the arcana repository, a major that has to declare its
  // own tier and carry its own art rather than inheriting both from a shipped slug.
  //
  // Runs on BOTH paths (1st level and Max Level), since the homebrew path is worth looking
  // at either way. They are world Items, which Actor.deleteDocuments would NOT tear down,
  // so both carry the test flag and the re-run's world-item sweep collects them.
  //
  // These are ADDED to her draw, not swapped into it, so she ends up holding a shipped major
  // and a homebrew one at the same time. A Seeker starts the book with one major, so that is
  // a deliberate deviation: the two cards sitting side by side on one tab is the comparison
  // this fixture exists to make, and at 1st level hers is the only major on any sheet.
  const seedHomebrewArcana = async () => {
    const seeker = created.find(a => playbookSlugOf(a) === SEEKER_SLUG);
    const typed  = seeker?.typedActor;
    if (!typed?.addArcanum) {
      console.log("[TEST] No Seeker in the roster — skipped the homebrew example arcana.");
      return 0;
    }

    // Slugs are FIXED rather than the `arc-<randomID>` the real creator mints. A homebrew
    // slug is random so that renaming a card never orphans the marks saved against it; a
    // fixture wants the opposite — re-runs that land on the same key, and a slug you can
    // recognise in a flag dump. `arc-` keeps them clear of every shipped slug either way.
    // `mastered` is the pair's second half: the minor begins play fully realized and the
    // major stays locked, so between them both states of a homebrew card are on the tab.
    const homebrew = [
      { from: EXAMPLE_ARCANA.major, slug: "arc-test-ice-sphere",  major: true,  mastered: false },
      { from: EXAMPLE_ARCANA.minor, slug: "arc-test-scroll-case", major: false, mastered: true  },
    ];

    const folder  = await ensureTestFolder("Item", "Arcana");
    const payload = [];
    for (const spec of homebrew) {
      const src = arcanaDocs.find(d => d.flags?.stonetop?.slug === spec.from);
      if (!src) { console.warn(`[TEST] Example arcanum not in the pack: ${spec.from}`); continue; }
      payload.push({
        name:   src.name,
        type:   "move",
        img:    src.img,
        folder: folder.id,
        system: { moveType: "arcanum" },
        flags:  {
          // `major` is what makes a homebrew card a major — the shipped cards are majors by
          // virtue of their slug being in the icon registry, which an `arc-` slug never is.
          // This is the flag the editor's Identity checkbox writes.
          stonetop: { ...foundry.utils.deepClone(src.flags.stonetop), slug: spec.slug, major: spec.major },
          core:     { sheetClass: "stonetop.StonetopArcanumSheet" },
          [FLAG_SCOPE]: { [TEST_FLAG]: true },
        },
        // Everyone can read a homebrew card, matching what createArcanumItem writes and what
        // the shipped arcana do — without it the card vanishes from every other player's view
        // of the Seeker's sheet. 2 === OBSERVER.
        ownership: { default: 2 },
      });
    }
    if (!payload.length) return 0;
    await Item.createDocuments(payload);

    // Own + identify both so they sit face-up on her tab, then realize the one marked
    // `mastered`: an unlocked back (the Galvanic Infusion spell) beside a front still
    // carrying its requirements and its ○○○ track.
    for (const spec of homebrew) {
      await typed.addArcanum(spec.slug);
      await typed.identifyArcanum(spec.slug);
      if (spec.mastered) await typed.masterArcanum(spec.slug);
    }
    console.log(`[TEST] Homebrew example arcana → ${seeker.name}: ${homebrew.map(h => h.slug).join(", ")}.`);
    return payload.length;
  };
  const homebrewArcana = await seedHomebrewArcana();

  // ── The walk: the campaign's seasons, played in order ─────────────────
  // See "The campaign, played forward". Spring of Year One was the making of them. From the first
  // summer to the third spring the clock is stamped to each season in turn, and every character
  // plays it, in roster order:
  //   • the demonstration follower, love letters (and on the first character the custom move and
  //     the treasures) in the season followerSeason names;
  //   • on the Max Level path, that season's XP and every level it pays for (climbWithXp), and in
  //     the last season the XP topped up for the rest of the climb, so every character still ends
  //     at the top; a character who runs out of moves early simply stops earning;
  //   • on the Max Level path, the dealt arcana found, worked out and mastered in their seasons
  //     (arcanaSchedule), the Seeker-style roles flag written once the cards it names are held
  //     (rolesSeason).
  // Before the clock moves on, the macro waits out every row the system's hooks are still writing
  // (the timeline's settleTimelineWrites). The Graveyard and everything after it happen in the third spring, the
  // end of the history, until the hold-tray block puts the clock back.
  // `levelAt` (actor id → Map of level → season) is the record seedTestTimeline dates the level
  // rows by. With no steading there is no clock: the seasons are still played in order, in one
  // moment, and `walked` stays false so seedTestTimeline scatters the rows instead.
  const progression = { walked: false, levelAt: new Map() };
  {
    const tl = walkSteading ? await game.stonetop?.macroModules?.timeline?.() : null;
    const walking = Boolean(walkSteading && tl);
    const topped = new Set();
    const plans = new Map(created.map((actor, slot) => {
      const dealt = dealtArcana.get(actor.id);
      return [actor.id, dealt ? arcanaSchedule(slot, dealt.majors, dealt.minors) : []];
    }));

    // One character's season.
    const playSeason = async (actor, slot, p) => {
      const typed = actor.typedActor;
      if (p === followerSeason(slot)) await seedTestCustomContent(actor, slot);
      if (maxLevel && !topped.has(actor.id)) {
        const last = p === TEST_TIMELINE_LAST;
        const { reached, exhausted } = await climbWithXp(actor, seasonXpFor(slot), { topUp: last });
        if (exhausted || last) topped.add(actor.id);
        const at = progression.levelAt.get(actor.id) ?? new Map();
        for (const level of reached) at.set(level, p);
        progression.levelAt.set(actor.id, at);
      }
      const plan = plans.get(actor.id) ?? [];
      if (plan.length && typed?.addArcanum) {
        for (const card of plan.filter(c => c.found === p))      await typed.addArcanum(card.slug);
        for (const card of plan.filter(c => c.identified === p)) await typed.identifyArcanum(card.slug);
        for (const card of plan.filter(c => c.mastered === p))   await typed.masterArcanum(card.slug);
        // The Seeker-style onboarding flags (major card + minor role assignments) so the arcana
        // lore display reads coherently where it renders (the Seeker), written once the cards it
        // names are held (rolesSeason); setFlag MERGES, so this leaves owned/identified untouched.
        // Naming the major is itself a row (`arcana:major`).
        const { majors, minors } = dealtArcana.get(actor.id);
        if (rolesSeason(plan, majors, minors) === p) {
          await actor.setFlag(FLAG_SCOPE, "arcana", {
            major:      majors[0] ?? "",
            minorDraw:  minors,
            minorRoles: { mastered: minors[0] ?? "", found: minors[1] ?? "", lead: minors[2] ?? "" },
          });
        }
      }
    };

    // Every row the system's hooks are still writing, waited out before the clock moves on: a row
    // reads the clock only when it gets to the write (after looking an arcanum's name up, say), so
    // moving it too soon would date the row a season late. The first wait covers the making of the
    // characters and the homebrew arcana, the last one the third spring before anything else moves
    // the clock.
    const settle = () => (walking ? tl.settleTimelineWrites?.() : null);
    for (let p = 1; p <= TEST_TIMELINE_LAST; p++) {
      await settle();
      if (walking) await stampClock(walkSteading, p);
      for (const [slot, actor] of created.entries()) await playSeason(actor, slot, p);
    }
    await settle();
    progression.walked = walking;

    // What each character did when: "Summer Y1 →7, Autumn Y1 →10, … Spring Y3 →23".
    const seasonName = p => {
      const { season, year } = timelinePeriod(p);
      return `${season.charAt(0).toUpperCase()}${season.slice(1)} Y${year}`;
    };
    for (const [slot, actor] of created.entries()) {
      const topBySeason = new Map();
      for (const [level, p] of progression.levelAt.get(actor.id) ?? []) topBySeason.set(p, Math.max(topBySeason.get(p) ?? 0, level));
      const climb = [...topBySeason].sort((a, b) => a[0] - b[0]).map(([p, level]) => `${seasonName(p)} →${level}`).join(", ");
      const cards = (plans.get(actor.id) ?? []).length;
      console.log(`[TEST] ${actor.name}: ${climb || "1st level throughout"}${cards ? `; ${cards} arcana found over the history` : ""}; follower taken on ${seasonName(followerSeason(slot))}.`);
    }
    if (!walking && created.length) {
      console.log(walkSteading
        ? "[TEST] This system build hands the macro no timeline, so the seasons were played without moving the clock."
        : "[TEST] No steading, so no clock to walk: the seasons were played in one moment and the timeline scatters them instead.");
    }
  }

  // ── The Graveyard: four characters past the Last Door ──────────────────
  // The living roster can't exercise any of this. SKIP_PLAYBOOKS keeps the three post-death
  // inserts out of it (they are `playbook` Items, but nobody STARTS as one), so without these
  // four the Death's Door black — the sheet repaint, the chat cards, the Post-Death tab, the
  // header's retired playbook and its `Dead` tag — has no fixture at all.
  //
  // One per fate: the two ways of refusing to go, the one way of being interceded for, and the
  // ending where nobody came back. They live in their own folder because they are not the
  // party: nothing else in this macro should sweep them into the introductions, the steading's
  // player list or the NPC's relationship hearts, and `created` is what all of those read.
  //
  // ALWAYS 1st level, whichever way the modal was answered. A maxed sheet and a dead one are
  // two different things to look at, and stacking them buries the one these fixtures exist for
  // under twenty levels of moves. The climb is simply never run on them.
  const GRAVEYARD = [
    {
      slug: "the-heavy", fate: "revenant", name: "Duvin Ash-Hand",
      purpose: "Ceri, who is still waiting at the ford",
      notes: `<h2>Duvin Ash-Hand</h2><p>Went down under the crinwin at the ford and <strong>would not go</strong>. Came back in his own body, colder than he left it.</p><blockquote><p>"She is still waiting. That is the whole of it."</p></blockquote>`,
    },
    {
      slug: "the-fox", fate: "ghost", name: "Nesta Fell",
      purpose: "Whoever cut the rope",
      tether: "The broken bridge over the gorge, where she fell",
      notes: `<h2>Nesta Fell</h2><p>The rope did not fray; it was <em>cut</em>. Her body is at the bottom of the gorge and she is not done with the question.</p>`,
    },
    {
      slug: "the-ranger", fate: "thrall", name: "Emrys Tal",
      master: "Kel-Sha-Ba, the Bone-Deep Whisper",
      notes: `<h2>Emrys Tal</h2><p>Called a name he should not have known, and something answered. He recovered. <strong>Something is owed.</strong></p>`,
    },
    {
      slug: "the-judge", fate: "dead", name: "Hafgan the Elder",
      notes: `<h2>Hafgan the Elder</h2><p>Made one last move as though he had rolled a 12+, and stepped through the Last Door. There is no saving him.</p>`,
    },
  ];

  // The Revenant's STRANGE APPETITES asks a question of its own ("Pick 1: still-warm blood /
  // dying breaths / …") and its Consequence reads as unanswered until it is settled. Read out
  // of the printed line rather than listed here, exactly as post-death-choices.js does it, so a
  // reworded option is still honoured; the separator is that module's PICK_SEPARATOR.
  const answerSubPick = async (typed, section, option) => {
    const inner = String(option?.description ?? "").match(/\b(?:pick|choose|select)\s+1\s*:\s*([\s\S]*?)<\/p>/i)?.[1];
    if (!inner) return;
    const first = inner.replace(/<[^>]*>/g, "").split(/\s+\/\s+|\s*;?\s*\bOR\b\s+/)[0]?.trim();
    if (first) await typed.setPostDeathLoreText(section, option.slug, first);
  };

  // Everything the insert asks of them, answered by this macro's usual contract: the first
  // option that can actually be taken. THE FINAL CONSEQUENCE is skipped by name — it is
  // inflicted, never chosen, and handing it to a fixture would end the character.
  const fillPostDeath = async (actor, entry) => {
    const typed = actor.typedActor;
    if (!typed) return;

    if (entry.fate === "dead") {
      // Nothing on the sheet changes but the state and the hit points that got them there:
      // the last move is made in the fiction, at the table, as a 12+.
      await actor.update({ "system.attributes.hp.value": 0 });
      await typed.setDeathsDoorState("dead");
      return;
    }

    // Grants the insert's moves and ends the brush with death, in that one call.
    await typed.setPostDeathInsert(entry.fate);

    const firstTakeable = async (section) => (await typed.sectionOptions(section))
      .find(o => !o.blocked && !o.marked && o.slug !== "final-consequence") ?? null;

    if (entry.fate === "thrall") {
      await typed.setPostDeathLoreText("your-master", "master-name", entry.master);
      const impulse = await firstTakeable("impulse");
      if (impulse) await typed.chooseOneSectionOption("impulse", impulse.slug);
      // Marks ACCUMULATE, so this one is marked rather than chosen — see post-death-choices.js.
      const mark = await firstTakeable("marks");
      if (mark) await typed.markSectionOption("marks", mark.slug);
    } else {
      const purpose = await firstTakeable("terrible-purpose");
      if (purpose) {
        await typed.chooseOneSectionOption("terrible-purpose", purpose.slug);
        // "Name the person or persons you refuse to let go of." The answer hangs off the
        // option that was taken, so it can only be written once the pick is made.
        await typed.setPostDeathLoreText("terrible-purpose", purpose.slug, entry.purpose);
      }
      const consequence = await firstTakeable("consequences");
      if (consequence) {
        await typed.markSectionOption("consequences", consequence.slug);
        await answerSubPick(typed, "consequences", consequence);
      }
    }

    // The insert's Instinct REPLACES the playbook's on the Details tab and in the header.
    const instincts = await typed.postDeathInstinctOptions();
    if (instincts[0]) await typed.setPostDeathInstinct(instincts[0].value);
    if (entry.tether) await typed.setTether(entry.tether);

    // A Thrall's first Mark can take 2 off their max HP, and the playbook fill left them at
    // the old maximum — so the sheet would open reading 20/18. Clamp to what the character
    // actually has now (computedMaxHp, never the stored attribute, which is the level-1
    // number and doesn't know about the insert).
    const max = await typed.computedMaxHp?.();
    const hp  = Number(actor.system?.attributes?.hp?.value) || 0;
    if (Number.isFinite(max) && hp > max) await actor.update({ "system.attributes.hp.value": max });
  };

  const graveFolder = await ensureTestFolder("Actor", "Graveyard");
  const buried = [];
  for (const entry of GRAVEYARD) {
    // A fork that renamed a slug still gets four graves rather than a silent gap.
    const pbDoc = playbookDocs.find(d => d.system?.slug === entry.slug)
      ?? playbookDocs[buried.length % playbookDocs.length];
    if (!pbDoc) break;

    const sel = { ...buildSelections(pbDoc), name: entry.name, notes: entry.notes };
    const actor = await Actor.create({ name: sel.name, type: "character", folder: graveFolder.id });
    await actor.setFlag(FLAG_SCOPE, TEST_FLAG, true);
    await actor.sheet._applyPlaybookSelections(pbDoc, sel);
    if (sel.notes) await actor.update({ "system.notes": sel.notes });
    await applyStartingMoveMarks(actor);
    await fillPostDeath(actor, entry);
    // The follower, this slot's love letters, and (on the first grave only) the custom move
    // again, on black paper this time, which is the one place those cards are never otherwise
    // seen. Both rosters are indexed from 0, so each gets exactly one custom-move card.
    await seedTestCustomContent(actor, buried.length);
    buried.push(actor);
    console.log(`[TEST] Graveyard: ${actor.name} — ${pbDoc.name}, ${entry.fate}.`);
  }

  // ── Gone from play: three characters who left it alive ─────────────────
  // Book I p.584, "Retiring PCs": besides the Last Door, a PC leaves play by retiring, by leaving
  // Stonetop, or by crossing the line into villainy. All three are one `leftPlay` flag on the
  // character (module/campaign/left-play.js, `{ how, at, npcUuid?, threatUuid? }`), which counts
  // them out of every party list the way death does, and the sheet says which way they went.
  //
  // WRITTEN AS THE FLAG, not through retireCharacter / makeThreatOf. Those post the epilogue to
  // chat and make the retired PC's NPC, and nothing a re-run cleans up reaches a chat message or
  // a steading row it did not tag; the record is all the sheet, the party lists and Return to
  // Play read. The villain's threat page IS made, as a fifth TEST_THREATS seed written with the
  // other four, because the threat tracker is half of what turning villain looks like. Its page
  // names the character (the book's own origin paragraph, as become-threat.js#threatOriginHtml
  // writes it) and the character's `becameThreat` flag names the page back, once the page exists.
  //
  // Same rules as the Graveyard: 1st level always, their own folder, and kept OUT of `created`,
  // because a character out of play is exactly what the introductions, the steading's player list
  // and the arcana deal must not count.
  const GONE_FROM_PLAY = [
    {
      slug: "the-blessed", how: "retired", name: "Gwenna Thorn",
      notes: `<h2>Gwenna Thorn</h2><p>Retired after the bridge at the gorge, where her knee was broken in two places and set badly. She keeps the shrine at the edge of the fields now, and still walks the boundary stones every dawn, slowly.</p><blockquote><p>"Danu does not need me to run. She needs me to stay."</p></blockquote>`,
      // "They retire after a lasting injury" (p.584): the injury that did it, permanent, on her ledger.
      wound: { text: "Knee broken in two places, badly set", status: "permanent", mechanicalTag: "Can't run; Defy Danger with DEX at disadvantage", reminderMove: "Defy Danger", planNote: "Walk the boundary stones with a staff" },
    },
    {
      slug: "the-lightbearer", how: "left", name: "Idris Vane",
      notes: `<h2>Idris Vane</h2><p>Took Helior's flame south along the Maker's Road the spring after the fever, to find the temple his teacher spoke of. A letter came from Lygos at midsummer. Nothing since.</p>`,
    },
    {
      slug: "the-marshal", how: "villain", name: "Corwen Hale",
      notes: `<h2>Corwen Hale</h2><p>Took the crew up into the high country after the raid, to "settle it". They settled in instead. The raiders answer to him now, and the passes are his.</p>`,
      threat: {
        name: "Corwen Hale, Lord of the Passes",
        instinct: "to take what Stonetop would not give him",
        proximity: "nearby",
        gmMoves: [
          "Make a demand, backed by force",
          "Turn a friend into a rival",
          "Strike where it hurts, then withdraw",
          "Reveal how much he still knows about the village",
        ],
        stakes: ["Will anyone from his old crew come home?"],
      },
    },
  ];

  const goneFolder = await ensureTestFolder("Actor", "Gone from Play");
  const gone = [];
  for (const entry of GONE_FROM_PLAY) {
    const pbDoc = playbookDocs.find(d => d.system?.slug === entry.slug)
      ?? playbookDocs[gone.length % playbookDocs.length];
    if (!pbDoc) break;

    const sel = { ...buildSelections(pbDoc), name: entry.name, notes: entry.notes };
    const actor = await Actor.create({ name: sel.name, type: "character", folder: goneFolder.id });
    await actor.setFlag(FLAG_SCOPE, TEST_FLAG, true);
    await actor.sheet._applyPlaybookSelections(pbDoc, sel);
    if (sel.notes) await actor.update({ "system.notes": sel.notes });
    await applyStartingMoveMarks(actor);
    if (entry.wound) {
      await actor.update({ "system.attributes.wounds": [{
        id: foundry.utils.randomID(), origin: "wound", requirementNote: "", planRequirements: [], healed: false,
        planNote: "", mechanicalTag: "", reminderMove: "", ...entry.wound,
      }] });
    }
    await actor.update({ [`flags.${FLAG_SCOPE}.leftPlay`]: { how: entry.how, at: Date.now(), npcUuid: null } });
    if (entry.threat) {
      const link = `@UUID[${actor.uuid}]{${foundry.utils.escapeHTML(actor.name)}}`;
      TEST_THREATS.push({
        ...entry.threat,
        type: "villain",
        description: `<p>Once a player character: ${link}. They crossed the line from protagonist to villain, and are now a threat under the GM's control (Book I p.584). Use their established moves, possessions, and abilities as inspiration; don't worry about replicating their playbook abilities exactly, and feel free to make them scarier than they were as a PC.</p>`,
        grimPortents: [
          { text: "Herders on the high pasture are told to pay a toll, in his name.", done: true },
          { text: "One of his old crew comes home at night, asking after their family.", done: false },
          { text: "He sends a rider to the Judge with terms.", done: false },
        ],
        impendingDoom: { text: "The passes close, and Stonetop trades with no one he has not allowed.", done: false },
        nested: [], customPlayerMoves: [],
        becameFrom: actor.id,
      });
    }
    gone.push(actor);
    console.log(`[TEST] Gone from play: ${actor.name} — ${pbDoc.name}, ${entry.how}.`);
  }

  // ── The wound ledger on a living character ─────────────────────────────
  // The 3rd and 4th harm types the sheet tracks beside HP and debilities (Book I, "Harm & Healing"),
  // which nothing else in this macro writes. Two on the Heavy, one per state that draws differently:
  // an untreated wound with a lasting tag and a reminder on one move, and a permanent one with a
  // Make-a-Plan list half ticked (p.530: "write the requirements down with tick boxes"). Written
  // whole onto the character, so the re-run's actor sweep takes them with the sheet.
  const woundedPc = created.find(a => createdSlugs.get(a.id) === "heavy") ?? created[0];
  if (woundedPc) {
    await woundedPc.update({ "system.attributes.wounds": [
      {
        id: foundry.utils.randomID(), origin: "wound", status: "problematic", healed: false,
        text: "Cracked ribs from the crinwin's tail",
        requirementNote: "Recover to stabilize it; Convalesce to heal it",
        mechanicalTag: "Clash at disadvantage until it's stabilized",
        reminderMove: "Clash",
        planNote: "", planRequirements: [],
      },
      {
        id: foundry.utils.randomID(), origin: "deaths-door", status: "permanent", healed: false,
        text: "Two fingers gone from the shield hand",
        requirementNote: "",
        mechanicalTag: "Can't use a shield until adapted",
        reminderMove: "*",
        planNote: "Learn to fight with the shield strapped to the forearm",
        planRequirements: [
          { text: "Tobin forges a new strap and brace", done: true },
          { text: "A season of practice in the yard", done: false },
          { text: "Spar with Coria until she says it'll hold", done: false },
        ],
      },
    ] });
    console.log(`[TEST] Wound ledger: two wounds on ${woundedPc.name} (one untreated, one permanent with a plan).`);
  }

  // ── A plan of a character's own ────────────────────────────────────────
  // The Notes tab's Plans on a character sheet (character-plans.js), from the case that asked for
  // them: the Blessed Makes a Plan (Book I p.530) to cleanse a tree corrupted by a thing below. Built
  // from the book's prompts, one box ticked, with what goes undone meanwhile. Written whole onto the
  // character's `plans` flag, so the re-run's actor sweep takes it with the sheet.
  const plannerPc = created.find(a => createdSlugs.get(a.id) === "blessed") ?? created[0];
  if (plannerPc) {
    await plannerPc.setFlag(FLAG_SCOPE, "plans", [{
      id: foundry.utils.randomID(),
      name: "Cleanse the old oak the thing below has corrupted",
      undone: "the spring rites at the standing stones",
      requirements: [
        { text: "You must learn/know/decipher what has its roots in the oak's roots", done: true },
        { text: "You must find/locate/obtain water from the spring at Danu's shrine", done: false },
        { text: "You'll need the help/support/approval of the initiates of Danu", done: false },
        { text: "You must wait until/for the first new moon of spring", done: false },
        { text: "You'll risk the corruption taking root in you instead", done: false },
      ],
    }]);
    console.log(`[TEST] Character plan: "Cleanse the old oak" on ${plannerPc.name}'s Notes tab (1 of 5 requirements met).`);
  }

  // ── Seed reusable world Moves / Items / Monsters ───────────────────────
  // Independent of the level choice and of the characters — draggable world content grouped
  // into "Moves" / "Items" (Item folders) and "Monster" (Actor folder). Torn down on re-run
  // by the world-item + actor sweeps and the empty-flagged-folder prune. The created Monster
  // actors come back so the example NPC below can @UUID-link its stat block to one.
  const testMonsters = await seedTestWorldContent();

  // ── Seed the steading "Stonetop" with test members ─────────────────────
  // Create the thematic Residents / Neighbors as `npc` Actors, file a pointer row for each
  // on the steading, and link the created PCs as Players, so the steading sheet's member
  // tables aren't empty. Merge alongside any existing members (each test row carries isTest,
  // so re-runs replace only our own additions: strip prior isTest rows first to stay
  // idempotent if a partial run left some behind).
  let testThreatPages = [];
  let testSitePages   = [];
  let testVillagers   = [];
  let testSettlements = [];
  const steading = game.actors.find(a => a.type === "stonetop" || a.system?.customType === "stonetop");
  if (steading) {
    const sf = readSteadingFlags(steading);
    const keepReal = (arr) => (Array.isArray(arr) ? arr : []).filter(m => !m?.isTest);
    const people = await seedSteadingPeople(created);
    testVillagers = people.actors;
    sf.residents = [...keepReal(sf.residents), ...people.residents];
    sf.neighbors = [...keepReal(sf.neighbors), ...people.neighbors];
    sf.players   = [...keepReal(sf.players),   ...buildTestPlayers(created)];
    // Seed the demonstration formatted Notes only when the tab is empty (or still holds a
    // prior copy of this exact test content) — never clobber notes the GM wrote by hand.
    const existingNotes = typeof sf.notes === "string" ? sf.notes.trim() : "";
    const notesSeeded   = !existingNotes || sf.notes === TEST_STEADING_NOTES;
    if (notesSeeded) sf.notes = TEST_STEADING_NOTES;
    // Seed the four demonstration threats as pages of the steading's Threats journal,
    // recording the entry pointer on the steading flags (persisted by the setFlag below) so
    // the Threats tab can find them.
    const { entryId: threatsEntryId, pages: threatPages } = await seedTestThreats(steading, sf);
    testThreatPages = threatPages;
    if (threatsEntryId) sf.threatsEntryId = threatsEntryId;
    // The PC who became a threat, and the page they became, now name each other: the character's
    // `becameThreat` and `leftPlay.threatUuid` are what become-threat.js writes, and what keeps the
    // GM's "Becomes a Threat" from offering to make them a second one.
    for (const seed of TEST_THREATS.filter(t => t.becameFrom)) {
      const page  = threatPages.find(p => p.name === seed.name);
      const actor = game.actors.get(seed.becameFrom);
      if (!page || !actor) continue;
      await actor.update({
        [`flags.${FLAG_SCOPE}.becameThreat`]:        page.uuid,
        [`flags.${FLAG_SCOPE}.leftPlay.threatUuid`]: page.uuid,
      });
    }

    // The Notes tab's Plans and content guidelines (see TEST_PLANS). Plans go in beside the table's
    // own, a prior run's copies replaced by id; the guidelines only into four empty boxes (or over
    // a prior copy of this exact seed), on the Notes' never-clobber rule.
    const ownPlans = (Array.isArray(sf.plans) ? sf.plans : [])
      .filter(p => !String(p?.id ?? "").startsWith(TEST_PLAN_ID_PREFIX));
    sf.plans = [...ownPlans, ...structuredClone(TEST_PLANS)];
    // The corrupted oak as a custom improvement (see TEST_CUSTOM_IMPROVEMENT), a prior run's copy
    // replaced by its slug. Its ticks go in with the book improvements' below (sf.improvements).
    sf.customImprovements = [
      ...(Array.isArray(sf.customImprovements) ? sf.customImprovements : []).filter(d => d?.slug !== TEST_CUSTOM_IMPROVEMENT_SLUG),
      structuredClone(TEST_CUSTOM_IMPROVEMENT),
    ];
    const guidelinesSeeded = guidelinesEmpty(sf.contentGuidelines) || sameGuidelines(sf.contentGuidelines);
    if (guidelinesSeeded) sf.contentGuidelines = { ...TEST_CONTENT_GUIDELINES };
    // The two demonstration sites, the same way: `site` pages of the steading's Sites journal,
    // its pointer recorded on the steading flags. Stored on the STEADING, read by the GM
    // Toolkit's Sites tab, which resolves the steading before every store call.
    const { entryId: sitesEntryId, pages: sitePages } = await seedTestSites(steading, sf);
    testSitePages = sitePages;
    if (sitesEntryId) sf.sitesEntryId = sitesEntryId;

    // ── Light the header's hold tray ─────────────────────────────────────────────
    // Every chip the season allows (see TEST_HOLD_* above, which lists what each season shows
    // and why no season shows all nine). Three are state the steading simply holds, one more is
    // stored, and the rest are seasonal obligations that show while unpaid.
    //
    // THE SEASON IS ONLY STAMPED WHEN NOTHING IS STAMPED, on the same rule as the Notes, the
    // settlement standings and the debility below: a steading mid-campaign is playing in a
    // season of its own and rewinding it is not ours to do. On a fresh test world that means
    // spring and its six; on a world already in autumn it means five, correctly, because both
    // of autumn's neighbours have a bill autumn does not. The console line below says which
    // case it was, and names the chips, so a missing one never has to look like a bug.
    //
    // THE YEAR IS RAISED TO THE THIRD, NEVER LOWERED. The timeline seeded at the end of this run
    // is Spring of Year One through Spring of Year Three (TEST_TIMELINE_YEARS), and a clock behind
    // that would date the campaign's own history in its future. A clock already past it is left
    // where it is. The picker's year moves by the same amount, so a winter the clock is in keeps
    // the year-ahead default a completed winter gives it (seasons/current-season.js).
    //
    // The campaign walk has had the clock until now (it is still on the third spring); it goes back
    // to exactly what the GM had first, so everything below reads THEIR clock, as it always did.
    if (pendingClockRestore) {
      await pendingClockRestore();
      pendingClockRestore = null;
    }
    const stampedSeason = steading.getFlag(FLAG_SCOPE, "seasonsCurrent");
    const pickerYear    = Number(steading.getFlag(FLAG_SCOPE, "seasonsCurrentYear")) || 1;
    const clockSeeded   = !stampedSeason?.season;
    const stampedYear   = clockSeeded ? pickerYear : (Number(stampedSeason.year) || 1);
    const holdSeason    = clockSeeded ? TEST_HOLD_SEASON : stampedSeason.season;
    const holdYear      = Math.max(stampedYear, TEST_TIMELINE_YEARS);
    const clockRaised   = !clockSeeded && holdYear !== stampedYear;
    if (clockSeeded || clockRaised) {
      await steading.update({
        [`flags.${FLAG_SCOPE}.seasonsCurrent`]:     { season: holdSeason, year: holdYear },
        [`flags.${FLAG_SCOPE}.seasonsCurrentYear`]: pickerYear + (holdYear - stampedYear),
      });
    }
    const holdStamp  = `${holdYear}:${holdSeason}`;

    // The four the steading HOLDS. The muster takes the "+1 Defenses as long as the muster
    // holds" pick, because that is the half with a revert to exercise: standing it down from
    // the glyph, or letting the Seasons Change lapse it, has to give the point back.
    //
    // And that bonus is APPLIED here, not merely claimed. Recording `defenses: true` without
    // moving the stat would seed a muster whose +1 does not exist, and the first stand-down
    // would then subtract a point the steading never gained.
    //
    // RE-STAMPED TO THE CURRENT CLOCK, not merely seeded when absent, and that is the whole
    // reason this macro can be re-run to fill the tray in a season it did not seed. Three of
    // these expire by ceasing to match the clock rather than by being cleared, so a seed made
    // in spring is silently dead in summer: re-running would find the flag present, leave it,
    // and hand back a tray three chips short with nothing to say why.
    //
    // What is NOT overwritten is a hold that currently MATCHES the clock. A table that really
    // raised a muster this season, or rolled a 7-9 this winter, keeps their own — the re-stamp
    // only ever revives one of these that has already lapsed.
    const holdYearNum  = Number(holdStamp.split(":")[0]);
    const holdDefenses = Number(
      foundry.utils.getProperty(sf, "system.stats.defenses.value")
      ?? foundry.utils.getProperty(steading.system, "stats.defenses.value")
      ?? 0);
    const musterLive = sf.musterHold
      && `${sf.musterHold.year}:${sf.musterHold.season}` === holdStamp;
    // A lapsed muster is only re-dated when it carries the fixture's own signature — the +1
    // Defenses pick — which is the same mark the cleanup uses to tell its seed from a real
    // one. A muster the table raised WITHOUT that pick and then let lapse is theirs, and
    // quietly standing it back up would be reviving a thing their fiction had finished with.
    const musterOurs = sf.musterHold?.defenses === true;
    let musterNote = "";
    if (!sf.musterHold) {
      // No muster at all: raise one, and pay for its +1 the way raising it really would.
      foundry.utils.setProperty(sf, "system.stats.defenses.value", holdDefenses + 1);
      await steading.update({ "system.stats.defenses.value": holdDefenses + 1 });
      sf.musterHold = { year: holdYearNum, season: holdSeason, defenses: true };
    } else if (musterLive) {
      musterNote = "";
    } else if (musterOurs) {
      // Lapsed by the clock, and its +1 is STILL ON THE SHEET — a muster only gives that back
      // when it is stood down or when the Seasons Change folds the lapse into its own write
      // (StonetopSteading#musterLapseChanges). So this re-dates the muster it found rather
      // than raising a new one: applying another +1 here would stack a second point onto one
      // that was never given back, and the first stand-down would hand back only one of them.
      sf.musterHold = { ...sf.musterHold, year: holdYearNum, season: holdSeason };
    } else {
      musterNote = " The muster chip is dark: this steading holds a lapsed muster of its own"
        + " (no +1 Defenses), which is the table's to stand up again, not ours.";
    }
    if (!sf.fortunesAdvantage) sf.fortunesAdvantage = { source: TEST_HOLD_FORTUNES_SRC };
    if (sf.torsBlessing !== holdStamp) sf.torsBlessing = holdStamp;
    // Winter's debt is stamped for WINTER of the hold year rather than for the seeded season:
    // it is the one chip that cannot exist outside winter, so stamping it to a spring clock
    // would seed a debt that is already expired. Re-stamped on the same rule as the muster, so
    // that reaching winter of the NEXT year and re-running lights it again.
    const winterStamp = `${holdYearNum}:winter`;
    if (sf.winterDebt?.stamp !== winterStamp) {
      sf.winterDebt = { stamp: winterStamp, amount: TEST_HOLD_WINTER_DEBT };
    }

    // The four improvements whose obligations the tray reads.
    //
    // `applied: null` EXPLICITLY, rather than leaving it undefined. The grants engine treats an
    // undefined `applied` on a completed improvement as "finished before this engine shipped"
    // and back-fills a presumed footprint on the next toggle — so un-completing the seeded Inn
    // would subtract a Fortune it never granted and strike a resource it never added. Null says
    // the true thing instead: this fixture applied no grants, so there are none to take back.
    // (Which is also why the tray is what these three are for, not their book effects.)
    //
    // `r` is the positional requirement array the tick-boxes read, filled well past any
    // improvement's requirement count so the card does not read as complete-but-unbuilt.
    // Over-long is harmless: improvementRequirementsMet only walks the indices it has items for.
    //
    // And, like the held states above, ONLY WHEN NOT ALREADY BUILT. A steading that really
    // raised its Standing Watch has an `applied` record of what that grant did, and replacing
    // it with the fixture's empty one would orphan the fortification on the next un-complete.
    sf.improvements = { ...(sf.improvements ?? {}) };
    const improvementsSeeded = [];
    for (const slug of [...TEST_HOLD_IMPROVEMENTS, ...TEST_SEASON_IMPROVEMENTS]) {
      if (sf.improvements[slug]?.completed) continue;
      // All-ticked for everything but the militia, whose tactics are the requirement boxes the
      // summer window offers for the losing — see TEST_MILITIA_R.
      //
      // The all-ticked shape also decides Additional Housing's harvest: index 1 of its first
      // section is "Building on parts of the fields, resulting in −1 Surplus generated with each
      // autumn's harvest", so a fixture steading has taken that bargain and autumn is a point
      // shorter for it. That is the branch worth seeing — the untaken one is simply no rule.
      sf.improvements[slug] = {
        completed: true,
        applied: null,
        r: slug === "wellTrainedMilitia" ? [...TEST_MILITIA_R] : Array(16).fill(true),
      };
      improvementsSeeded.push(slug);
    }
    // The corrupted oak, under way: its first requirement met, not built.
    sf.improvements[TEST_CUSTOM_IMPROVEMENT_SLUG] = { completed: false, r: [...TEST_CUSTOM_IMPROVEMENT_R] };

    // The inn's gathering costs 1 Surplus, and a chip for something unaffordable is not an
    // unspent opportunity. Raised only when the steading is actually broke, so a stocked
    // steading keeps its own count.
    //
    // Topped up to TEST_HOLD_SURPLUS rather than to 1, now that a season has more than the
    // gathering to pay for: the watch, the weapons or the militia, the herd's winter feed and
    // winter's own consumption all come out of the same pile, and a steading holding 1 can only
    // ever demonstrate the refusals. Written to BOTH places a steading system value lives, the
    // way the debility below is, because going through setSystemValues would append a ledger
    // entry for a change no move made.
    const holdSurplus = Number(
      foundry.utils.getProperty(sf, "system.attributes.surplus.value")
      ?? foundry.utils.getProperty(steading.system, "attributes.surplus.value")
      ?? 0);
    if (holdSurplus < TEST_HOLD_SURPLUS) {
      foundry.utils.setProperty(sf, "system.attributes.surplus.value", TEST_HOLD_SURPLUS);
      await steading.update({ "system.attributes.surplus.value": TEST_HOLD_SURPLUS });
    }

    // And Population, which is the Market's own gate: "and Population is +1 or better". Raised
    // only when it is below, on the same never-overwrite rule — a steading the GM has run down
    // to −1 is telling the truth about its own winter, and the Market's row explains itself in
    // that case rather than disappearing.
    const holdPopulation = Number(
      foundry.utils.getProperty(sf, "system.attributes.population.value")
      ?? foundry.utils.getProperty(steading.system, "attributes.population.value")
      ?? 0);
    if (holdPopulation < TEST_HOLD_POPULATION) {
      foundry.utils.setProperty(sf, "system.attributes.population.value", TEST_HOLD_POPULATION);
      await steading.update({ "system.attributes.population.value": TEST_HOLD_POPULATION });
    }

    await steading.setFlag(FLAG_SCOPE, "steading", sf);

    // And clear this season's markers for the seasonal steps, so the dues read as unpaid.
    // AFTER the setFlag and through an explicit deletion (dropKey), not by deleting the keys off `sf`:
    // setFlag MERGES, so a sub-key dropped from the object it is handed survives in the stored
    // flags untouched — the same trap the threats-folder pointer in the cleanup above documents.
    //
    // Unlike the Notes and the standings, this one DOES overwrite what is there: a paid step is
    // precisely the state that hides a chip, and showing the tray is the point of the fixture.
    const stepKill = {};
    for (const step of [...TEST_HOLD_STEPS, ...TEST_SEASON_STEPS]) {
      if (sf.seasonSteps?.[step] !== undefined) Object.assign(stepKill, dropKey(`flags.${FLAG_SCOPE}.steading.seasonSteps.${step}`));
    }
    if (Object.keys(stepKill).length) await steading.update(stepKill);

    // Other Settlements — the steading's own relations table, keyed by settlement slug (see
    // TEST_SETTLEMENT_RELS). Written to `system.relationships`, NOT to the steading flags.
    // A slug is seeded only while it is untouched or still holds a prior copy of this exact
    // seed, on the same rule as the Notes above: never overwrite a standing the GM set.
    const relUpdate = {};
    for (const [slug, seed] of Object.entries(TEST_SETTLEMENT_RELS)) {
      const entry  = buildRelEntry(seed);
      const stored = steading.system?.relationships?.[slug];
      if (stored !== undefined && !sameRelEntry(stored, entry)) continue;
      relUpdate[`system.relationships.${slug}`] = entry;
    }
    if (Object.keys(relUpdate).length) await steading.update(relUpdate);

    // ── Settlement sheets: other steadings with sheets of their own ──────
    // Two named places from their Book II stat blocks and one of Book II's typical blocks, made
    // through the system's own settlement-actor.js (handed over on macroModules, like the timeline),
    // so each sheet is exactly what the sidebar's Create Settlement makes. Marshedge and the Delve
    // pick up the standings seeded just above, which are keyed by the same roster slug; the band
    // is nobody's roster row, so its standing is keyed by its own actor id (settlement-actor.js
    // #standingKey) and written here, and taken back off Stonetop by the cleanup.
    //
    // A named place the world already has a sheet for is LEFT ALONE: the chooser offers each place
    // once, and a second Marshedge would split the table's notes across two sheets. A world launched
    // before the subtype existed gets none (createSettlement warns and returns null).
    try {
      const settlementApi = await game.stonetop?.macroModules?.settlement?.();
      if (settlementApi) {
        const made = settlementApi.settlementsBySlug();
        const settlementFolder = await ensureTestFolder("Actor", "Other Settlements");
        for (const seed of TEST_SETTLEMENT_SHEETS) {
          if (seed.book && made.has(seed.book)) continue;
          const data = seed.book
            ? settlementApi.settlementDataFromBook(seed.book)
            : settlementApi.settlementDataFromTemplate(seed.template);
          if (!data) continue;
          if (seed.name) data.name = seed.name;
          if (seed.plans) data.system = { ...data.system, plans: structuredClone(seed.plans) };
          const sheetActor = await settlementApi.createSettlement(data, { folder: settlementFolder.id });
          if (!sheetActor) break;   // the subtype is missing: one warning is enough
          await sheetActor.setFlag(FLAG_SCOPE, TEST_FLAG, true);
          if (seed.standing) {
            await steading.update({ [`system.relationships.${settlementApi.standingKey(sheetActor)}`]: buildRelEntry(seed.standing) });
          }
          testSettlements.push(sheetActor);
        }
      }
    } catch (err) {
      console.error("[TEST] Seeding the settlement sheets failed.", err);
    }

    // One marked debility, so RETURN TRIUMPHANT HAS SOMETHING TO CLEAR. The move is offered on
    // the last step of the expedition walkthrough (and off the steading's own move card), and
    // it has two quite different shapes: with nothing marked it simply raises Fortunes by 1,
    // and with a debility marked it opens the picker that clears one and names it in the
    // ledger. A test world seeds none, so only the first of those was ever reachable.
    //
    // "Lacking" is the one the rest of these fixtures already describe — the black spots on the
    // stored barley, the winter that made the raiders bold.
    //
    // ONLY WHEN NOTHING IS MARKED, on the same rule as the Notes and the standings above: a
    // steading mid-campaign has its own answer to this and it is not ours to overwrite. The
    // value is written to BOTH places a steading system value lives (the actor's own data and
    // the mirrored copy in the steading flag bag), which is what setSystemValues does — done
    // by hand here because going through the wrapper would append a ledger entry, and no move
    // was made. The re-run cleanup clears it again on the mirror-image condition.
    const debilityAt = (id) => `attributes.debilities.options.${id}.value`;
    const debilityOn = (id) => {
      const mirrored = foundry.utils.getProperty(sf, `system.${debilityAt(id)}`);
      return mirrored !== undefined ? !!mirrored : !!foundry.utils.getProperty(steading.system, debilityAt(id));
    };
    const debilitySeeded = !TEST_DEBILITIES.some(debilityOn);
    if (debilitySeeded) {
      await steading.update({
        [`system.${debilityAt(TEST_DEBILITY)}`]:                                  true,
        [`flags.${FLAG_SCOPE}.steading.system.${debilityAt(TEST_DEBILITY)}`]:     true,
      });
    }

    console.log(`[TEST] Seeded steading "${steading.name}": ${people.residents.length} residents, ${people.neighbors.length} neighbors (as NPC actors), ${created.length} players${notesSeeded ? ", formatted Notes" : " (left existing Notes untouched)"}, ${TEST_PLANS.length} plans${guidelinesSeeded ? " and the content guidelines" : " (left the GM's content guidelines untouched)"}${threatsEntryId ? `, ${testThreatPages.length} threats` : ""}${sitesEntryId ? `, ${testSitePages.length} sites` : ""}, ${Object.keys(relUpdate).length}/${Object.keys(TEST_SETTLEMENT_RELS).length} settlement standings${debilitySeeded ? `, the "${TEST_DEBILITY}" debility marked` : " (left the debilities the GM had marked)"}.`);
    // The tray is only as full as the season allows, so say which case this world got rather
    // than leaving a missing chip to look like a bug. Five chips are seasonless; the rest are
    // the season's own, and autumn has none of them.
    const HOLD_ALWAYS   = ["Fortunes advantage", "the muster with its +1 Defenses", "Tor's blessing",
                           "the inn's gathering", "the watch's upkeep"];
    const HOLD_SEASONAL = {
      spring: ["the weapons' upkeep"],
      summer: ["the herd's growth"],
      autumn: [],
      winter: ["the herd's winter feed", "winter's second consumption"],
    };
    const holdChips = [...HOLD_ALWAYS, ...(HOLD_SEASONAL[holdSeason] ?? [])]
      .filter(chip => !(musterNote && chip.startsWith("the muster")));
    console.log(`[TEST] Hold tray: ${holdChips.length} chips lit (${holdChips.join(", ")}). `
      + `${clockSeeded ? `Clock stamped ${TEST_HOLD_SEASON}, year ${holdYear}.`
          : clockRaised ? `Clock moved on to ${holdSeason}, year ${holdYear}, so the ${TEST_TIMELINE_YEARS}-year timeline is behind it.`
          : `Left the GM's clock at ${holdSeason}, year ${holdYear}.`} `
      + `No season lights every chip: the weapons' bill is spring, the herd's growth and the militia's drills are summer, and the herd's feed and winter's debt are both winter. `
      + `Turn the season and re-run to fill the tray for the season you land in.`
      + `${musterNote}`
      + `${improvementsSeeded.length ? ` Built: ${improvementsSeeded.join(", ")}.` : " (every improvement it needs was already built)."}`);

    // The other half of what this seeds, and the half with no glyph to advertise it: nine more
    // improvements whose seasonal clauses the Seasons Change WINDOW reads rather than the tray.
    // Printed separately because a GM about to run the move needs to know what to expect from
    // it, and because "why is autumn rolling three dice?" is a question worth answering before
    // it is asked rather than after.
    console.log(`[TEST] Seasons Change: run the move on the steading to exercise them. `
      + `Surplus ${Math.max(holdSurplus, TEST_HOLD_SURPLUS)}, Population ${Math.max(holdPopulation, TEST_HOLD_POPULATION) >= 0 ? "+" : ""}${Math.max(holdPopulation, TEST_HOLD_POPULATION)}. `
      + `Spring: Market and Township Surplus to take, Harnessing the Stream on a 7+, the weapons' bill, and a line saying the aurochs hunt is open. `
      + `Summer: Market and Township again, Raincatching on a 7+, the herd's growth, and the militia's drills with two tactics trained (forgetting one drops it below 2+, which the window says out loud). `
      + `Autumn: the harvest rolls 1d4 + 1d4 + 1 - 1 (Greater Harvest, Mill, and the fields Additional Housing was built on), plus the Market. `
      + `Winter: 2d6 instead of 1d4 (Township), Population counted a point lower (Additional Housing), one off the total (Stone Wall), then the herd's feed. `
      + `The Inn's own +Fortunes roll is offered in all four. `
      + `A shortfall in winter is likely at this Surplus, which is the path to the four consequences and to winter's debt on the header.`);
  } else {
    ui.notifications.warn("[TEST] No steading actor found, so nothing was seeded for residents/neighbors/players/notes/threats/sites/settlement standings.");
  }

  // ── Seed the GM Toolkit's "I wonder..." list ───────────────────────────
  // Independent of the characters and of the steading: the list is the world's open questions,
  // stored on the toolkit singleton itself. Absent only when the world has not been relaunched
  // since the `gmToolkit` subtype shipped (a new documentType needs a relaunch, not an F5), in
  // which case the ready hook has not been able to mint one either.
  const wonders = await seedGmToolkitWonders();
  if (wonders) {
    const open = TEST_WONDERS.filter(w => !w.settled).length;
    console.log(`[TEST] Seeded the GM Toolkit "${wonders.toolkit.name}" with ${wonders.added} "I wonder..." questions (${open} open, ${wonders.added - open} answered)${wonders.kept ? `, alongside ${wonders.kept} the GM had already written` : ""}.`);
  } else {
    ui.notifications.warn("[TEST] No GM Toolkit actor found, so nothing was seeded for the \"I wonder...\" questions.");
  }

  // ── Relationship hearts on the character sheets ────────────────────────
  // Last of the actor passes, because every key is a live actor id: the PCs above rate one
  // another AND the villagers just created (a villager row also gets an explicit tick, since
  // the steading's people start hidden in that section). Stored on each character, so the
  // re-run's Actor.deleteDocuments takes them down with the sheet — no cleanup of its own.
  const relCount = await seedPcRelationships(created, testVillagers);
  console.log(`[TEST] Seeded ${relCount} relationship ratings across ${created.length} character sheet(s).`);

  // ── Seed the example NPC ───────────────────────────────────────────────
  // One fully-filled `npc` Actor, cross-linked to a seeded Monster stat block + Threat and to
  // the created PCs (relationship hearts + @UUID connections). Torn down on re-run by the actor
  // sweep (isTest) and the empty-flagged "NPCs" folder prune.
  const exampleNpc = await seedTestNpc({ pcs: created, monsters: testMonsters, threats: testThreatPages });

  // ── Seed the GM Toolkit's Encounters tab ───────────────────────────────
  // AFTER the example NPC, and last of the toolkit passes, because every row is a POINTER: the
  // monsters, the NPC, and the threat and site pages all have to exist before a bundle can name
  // them, or the row degrades to an unresolved one. (Exactly one row is unresolved on purpose.)
  const encounters = await seedGmToolkitEncounters({
    monsters: testMonsters, npc: exampleNpc,
    threatPages: testThreatPages, sitePages: testSitePages,
  });
  if (encounters) {
    console.log(`[TEST] Seeded the GM Toolkit "${encounters.toolkit.name}" with ${encounters.added} prepared encounter(s) holding ${encounters.entries} collected row(s)${encounters.kept ? `, alongside ${encounters.kept} the GM had already gathered` : ""}.`);
  }

  // ── The Judge's standing Condemnations ─────────────────────────────────
  // Last of all, because a brand stores a LINK to its target: every actor a row could name — the
  // PCs, the villagers, the monster stat blocks and the example NPC — has to exist before the
  // roster is written, or the row silently degrades to a name-only entry that tags no sheet.
  const brandCount = await seedCondemned(created, [created, testVillagers, testMonsters, [exampleNpc]]);

  // ── Record introductions answers + the example expeditions ─────────────
  // So the GM can run game.stonetop.saveChronicle() (or the Introductions dialog's
  // "Save to the Chronicle" button) and open the Expedition walkthrough to immediately
  // see compiled content. Merge alongside any existing/real data rather than clobbering.
  const introAll = { ...(game.settings.get(FLAG_SCOPE, "introductionsAnswers") ?? {}) };
  for (const actor of created) introAll[actor.id] = buildIntroAnswers(actor.name);
  await game.settings.set(FLAG_SCOPE, "introductionsAnswers", introAll);

  // The trips are built first (each needs an id before anything can be tagged with it), then
  // the requisition pass fills in what they took and marks the steading's copy, and only then
  // is the log written — so the setting lands once, holding both halves already agreed. The
  // switcher opens on the LAST of them, which is the trip on the road.
  const expLog   = game.settings.get(FLAG_SCOPE, "expeditionAnswers") ?? {};
  const keep     = Array.isArray(expLog.list) ? expLog.list.filter(e => !e?.isTest) : [];
  const examples = buildExampleExpeditions();
  const tripKit  = await seedTripAssets(steading, examples);
  const expeditionApi = await game.stonetop?.macroModules?.expedition?.();
  const onRoad   = putTripsOnTheRoad(expeditionApi, examples, created, createdSlugs);
  await game.settings.set(FLAG_SCOPE, "expeditionAnswers", { currentId: examples.at(-1).id, list: [...keep, ...examples] });
  // After the log is written: the share names the trip by id, and a share of a trip the log does
  // not hold yet is one the walkthrough reads as "stale".
  // The share and the scene are independent writes, so they go together.
  const [roadShare, roadScene] = await Promise.all([
    shareTripOnTheRoad(expeditionApi, onRoad, new Set(examples.map(e => e.id)))
      .catch(err => { console.error("[TEST] Sharing the trip on the road failed.", err); return null; }),
    seedRoadScene(onRoad.at(-1)?.party ?? [], testMonsters.find(m => m.name === "Hillfolk Raider") ?? null)
      .catch(err => { console.error("[TEST] Putting the road party on the scene failed.", err); return null; }),
  ]);
  if (onRoad.length) {
    const trip = onRoad.at(-1);
    console.log(`[TEST] "${trip.entry.title}" is on the road: set out with ${trip.party.map(a => a.name).join(", ")}, `
      + `${trip.entry.progress.reached} of ${trip.route?.legs?.length ?? 0} legs travelled`
      + `${roadShare ? `, shown to the players${roadShare.mapped ? "" : " (this world has no copy of the map, so the way is written out)"}` : ""}`
      + `${roadScene ? `, the party standing on "${roadScene.scene.name}" with ${roadScene.hidden} hidden Hillfolk Raiders a few squares east` : ""}. `
      + `Open the walkthrough on Running the journey; the GM Toolkit's Encounters tab has a "Road, leg N" encounter for each leg.`);
  }

  // ── Seed the GM Toolkit's Expeditions tab ──────────────────────────────
  // LAST OF EVERYTHING, and later even than the Encounters pass, because a prepped expedition
  // points at two things rather than one: the documents it gathers (which the passes above
  // created) and the TRIP it is bound to, which does not have an id until the log is written a
  // line above. A card seeded any earlier would have to invent a trip pointer, and inventing one
  // is the same as not binding it at all.
  const expeditions = await seedGmToolkitExpeditions({
    monsters: testMonsters, npc: exampleNpc,
    threatPages: testThreatPages, sitePages: testSitePages, trips: examples,
  });
  if (expeditions) {
    console.log(`[TEST] Seeded the GM Toolkit "${expeditions.toolkit.name}" with ${expeditions.added} prepped expedition(s) holding ${expeditions.entries} collected row(s), ${expeditions.bound} bound to a logged trip${expeditions.kept ? `, alongside ${expeditions.kept} the GM had already prepped` : ""}.`);
  }

  // ── The three-year timeline ────────────────────────────────────────────
  // After the trips are logged (the expedition row is keyed by a trip id), after the sites are
  // seeded (a visit is keyed by a page id), and after the steading block has raised the clock to
  // the third year, so the whole history sits behind the header.
  // Name the years first (TEST_START_YEAR), so the season headings, the clock and the Seasons
  // Change pages all read "Year 1247" onwards from the start. Only on a world that never named
  // them; a build without the setting throws on the read and simply keeps "Year One".
  let startYearNote = "";
  try {
    if (Number(game.settings.get(FLAG_SCOPE, "campaignStartYear")) === 1) {
      await game.settings.set(FLAG_SCOPE, "campaignStartYear", TEST_START_YEAR);
      startYearNote = ` Named play's first year ${TEST_START_YEAR}.`;
    } else {
      startYearNote = ` Kept the world's own start year, ${game.settings.get(FLAG_SCOPE, "campaignStartYear")}.`;
    }
  } catch { /* no campaignStartYear in this build: the years stay "Year One" */ }

  // A throw here is reported, not fatal: the Ages, the relationship map and the Chronicle below do
  // not need the history, and losing them all to one bad row hides what actually broke.
  let timelineTracks = 0;
  try {
    timelineTracks = await seedTestTimeline({
      steading, pcs: created, pcSlugs: createdSlugs, graves: buried, trips: examples, sitePages: testSitePages,
      progression,
    });
  } catch (err) {
    console.error("[TEST] Seeding the timeline failed.", err);
    ui.notifications.error(`[TEST] Seeding the timeline failed (${err?.message ?? err}). See the console; the rest of the fixtures carry on.`);
  }
  if (timelineTracks) {
    console.log(`[TEST] Timeline: ${TEST_TIMELINE_YEARS} years of play (Spring of the first year to Spring of the third) plus ${TEST_TIMELINE_HISTORY.length} rows of history before play on Stonetop's thread, on ${timelineTracks} thread(s).${startYearNote} Open it with game.stonetop.openTimeline().`);
  }
  // The Ages over it: after the history, so the bands have its years to lie under, and after the
  // start year is named, though nothing here depends on it (Ages are stored in play's own years).
  const testAges = await seedTestAges(await game.stonetop?.macroModules?.timeline?.());
  if (testAges) {
    console.log(`[TEST] Named ${testAges} Ages over the timeline (two with nothing written in any of their years, one nested, one across the start of play, one still going). The GM edits them from the timeline's Ages button.`);
  }

  // ── The relationship map ("Stonetop") ────────────────────────────────────
  // LAST OF THE DOCUMENT PASSES, because every portrait on the board is a POINTER at an actor:
  // the party, the residents and neighbours, and the example NPC all have to exist before a node
  // can name one, exactly as an encounter's rows do. It is deliberately later than the
  // introductions above as well, though it does not read them: the party board's answer lines are
  // drawn by the WINDOW on first open, and by then the setting they come from is already written.
  // The Marshal's named crew and their People first: the party board seats them.
  const crewPeople = await seedCrewPeople(created, created.find(a => createdSlugs.get(a.id) === "marshal") ?? null)
    .catch(err => {
      console.error("[TEST] Naming the Marshal's crew failed.", err);
      return null;
    });
  const relmap = await seedRelationshipMap({ pcs: created, villagers: testVillagers, npc: exampleNpc, graves: buried, crew: crewPeople?.people ?? [] });
  if (relmap) {
    console.log(`[TEST] Relationship map ready. Open it from the shared macro, or with game.stonetop.openRelationshipMap("${relmap.entry.name}").`);
  }

  // Compile + open the Chronicle straight away, so the recorded answers are visible
  // without running game.stonetop.saveChronicle() by hand. (Guarded in case the macro
  // is somehow run before onReady wires up the API.)
  await game.stonetop?.saveChronicle?.();

  ui.notifications.info(`[TEST] Done: ${playbookDocs.length} characters${maxLevel ? " (played up to level " + (created[0]?.system?.attributes?.level?.value ?? "?") + "+ over the three years, arcana found along the way)" : ""}, ${buried.length} in the Graveyard (1st level, whatever the roster did), each with a test custom move + follower, ${gone.length} gone from play (retired, left Stonetop, turned threat), ${TEST_WORLD_MOVES.length} world moves, ${TEST_SENT_MOVES.length} moves kept to send to chat, ${TEST_WORLD_ITEMS.length} world items + ${TEST_TREASURES.length} treasures, ${homebrewArcana ? `${homebrewArcana} homebrew example arcana on the Seeker, ` : ""}${TEST_MONSTERS.length} monsters and one example NPC, ${steading ? `${testVillagers.length} resident/neighbor NPCs, seeded steading members, Notes + ${TEST_PLANS.length} plans + content guidelines, ${TEST_THREATS.length} threats (one crossed off) + ${TEST_SITES.length} sites (both pinned on the books' maps), settlement standings, ${testSettlements.length ? `${testSettlements.length} settlement sheets, ` : ""}` : ""}${wonders ? `${wonders.added} "I wonder..." questions on the GM Toolkit, ` : ""}${encounters ? `${encounters.added} prepared encounters (${encounters.entries} collected rows), ` : ""}${expeditions ? `${expeditions.added} prepped expeditions (${expeditions.bound} bound to a logged trip), ` : ""}${timelineTracks ? `a ${TEST_TIMELINE_YEARS}-year timeline on ${timelineTracks} threads${testAges ? ` under ${testAges} Ages` : ""}, ` : ""}${relCount} relationship ratings, ${brandCount} Condemn brands on the Judge, ${relmap ? `a relationship map (${relmap.home.people} people and ${relmap.home.lines} lines on the village board, ${relmap.party.people} and ${relmap.party.lines} on the party board, ${relmap.test.people} and ${relmap.test.lines} on the hidden "Test" board), ` : ""} introductions answers, ${examples.length} example expeditions${tripKit.taken ? ` (${tripKit.taken} steading asset${tripKit.taken === 1 ? "" : "s"} requisitioned, ${tripKit.held} still out)` : ""}, and the compiled Chronicle.`);
  } finally {
    if (pendingClockRestore) {
      await pendingClockRestore().catch(err => console.error("[TEST] Could not put the steading's clock back.", err));
    }
    globalThis.__stonetopTestFixturesRunning = false;
  }
})();
