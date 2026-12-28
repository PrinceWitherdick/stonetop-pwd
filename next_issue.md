# Next issue: follower HP and supplies gaps left by the 12-11 follower work

Written 2026-12-11 after a rules check of the uncommitted follower work on `develop` (a player's three
follower reports from 12-10). This file says what is left, what the rules say, and what has to be decided
before anyone fixes it. Line numbers drift; the symbol names are the anchors.

## Status: all five gaps fixed (2026-12-11, uncommitted)

The user approved the recommendations below ("do as you recommend"). For Gap D that meant option 1, food shared
both ways. Unit tests, the full suite and lint pass.

**Live-tested 2026-12-12** (rig `z:/tmp/foundry-verify/fol-live-1212/`, steps b10-b50, world cleaned and shut down):
all five pass. The run found one bug in B, fixed the same day: a named member's Person kept the d6 and armor its own
drag wrote, as if the GM had set them, so Veteran Crew's d8 never reached it. `memberStatsPlan` now stamps what it
wrote on a Person (`flags.<system>.groupMemberStats`, armor and damage) and follows the card while the Person still
holds that; armor moves with its source and clause, damage with its roll. Re-tested live.

- **A:** `module/actors/character/group-member-rows.js#membersApartOn` (new; the row lookup moved here from
  group-member-actors.js so the fight can import it without a cycle) and `utils/crew.js#withoutMembersApart`.
  Read by `fight/fight-vitals.js#followerRoster` (headcount), `fight/group-hits.js#rosterGroupFor` (lone-blow
  target and tally) and `moveRosterHit` (standing after a moved blow). Scene: the combatant's, the group token's,
  else the canvas.
- **B:** `group-member-actors.js#memberStatsPlan`, used at the drag (`memberActorRefresh`) and on every render of
  the character sheet (`syncGroupMemberActors`, beside the follower syncs). Made NPCs follow the card; Persons
  always follow max HP, and take armor and damage only where they hold none. `memberActorData` now parses armor
  like a follower NPC ("2 (0 vs. iron)" was 0).
- **C:** `follower-rest.js#recoverFollowerPlan` pays from all the followers' food (`foodHeld`/`foodPays`, renamed
  from `crewHeld`/`crewPays`); `recoverFoodEaters` makes each body eat their own first. Chat line
  `recover.followersSuppliesSpent` when anyone beside the crew is involved.
- **D:** `camp/camp-store.js#followerFoodOf` is the one model (sources per follower, own first, then the crew's
  grid, then leftovers). `followersOwnSuppliesOf` / `partyOwnSupplyMouths` wrap it. A crew left home no longer
  adds its food. The Road Rations window now prints the purse's own label, not a fixed "Crew supplies".
- **E:** `follower-supplies.js#followerSupplySets`: a custom group's ticked supplies line is a ◇ per member not
  fallen; pips draw one row per ◇ (`.stonetop-follower-supply-set`); camp, road, Recover and Use up count it.

**Left open, all closed 2026-12-12 evening (uncommitted; unit tests, full suite and lint pass; live-tested in the
same rig, steps t10-t50, world cleaned and shut down):**
- *Whose food went.* `followerFoodOf` gained `eaten(left, own)` (`[{key, name, n}]`; `leaving` is built on it).
  The settle writes `from` on the followers' purse (`camp-store.js#withFollowersFoodNamed`, roster names) and the
  card prints "Followers' supplies: 5 uses (1 from Enfys, 4 from The Posse)". The road card
  (`RoadRationsDialog#_apply` → `crewFrom`) and Recover's chat line say the same; the road card no longer calls
  the followers' purse "the crew's" (`supply-cost.js#followersFoodFromText`).
- *Group Fight by scene.* `group-member-rows.js#groupsApartHere`: members with their own token on the viewed
  scene, only while their group's token is there too. The card's casualty line, swarm and exchange counts leave
  them out ("· 1 on their own"); the Roster line counts everyone. `onTokenGroupMember` (createToken,
  deleteToken, canvasReady) redraws an open sheet whose `_groupApartSignature` changed.
- *Recover over-offer.* With no pack and no payer, the list carries `data-rest-limit` and a note ("covers N:
  tick up to N"); `wireRestFollowerLimit` shuts the unticked boxes once N are ticked.
- *Recruited-NPC max.* `withNpcHp` in the sheet's finalize: a one-body follower whose HP is their NPC's shows the
  NPC's max and current HP, with a tooltip naming it; the pencil's field still edits the card's own max
  (`hpCardMax`). A card max edit does not reach a recruited NPC (fill-only, as before).
- *Shared food.* After everyone eats their own, the rest is taken a use at a time from whoever holds the most
  (ties to the crew, then card order). Live: Hob ate from The Posse, Enfys kept her last use.
- *Stray crew record.* `followersFromFlags` and `followerFoodOf` count a crew only when `crewExists`, as the
  roster does.
- *Person placed before the stamp.* No code: the unstamped writer only ever existed uncommitted (12-11 to 12-12),
  so no released world holds such a Person. A test world's can be fixed by clearing its stats.

Closed 2026-12-24: disabled Recover checkboxes looked the same as enabled ones. `.stonetop-rest-follower-check` is
now in the shared skin's `:disabled` list, so they fade. Nothing here is still open.

## Where things stand

The working tree holds two finished, uncommitted features (full suite and lint passed when they were built,
and both were live-tested and recorded under `z:/tmp/foundry-verify/fol-hp-1211/`):

- **One group member on the map** (`module/actors/character/group-member-actors.js`). Dragging a roster row
  (named crew, unnamed crew, or a custom group's member) places that one member as an NPC with a linked token
  whose HP is the row's, both ways. A named crew member uses their existing Person (`crew-people.js`); anyone
  else gets an NPC made on the first drag, flagged `groupMember`.
- **A single follower's own supplies** (`module/actors/character/follower-supplies.js`). A ticked "Supplies",
  "More supplies" or "Even more supplies" gear line on a one-person follower holds uses (unset means a full ◇
  of 4+Prosperity). Pips on the card, Outfit and the homecoming reset handle it, "Use up their resources"
  offers it, and Make Camp and the road (`camp/camp-store.js#followersOwnSuppliesOf`) spend it before any pack.

Nothing in either contradicts the rules. The gaps below are places where the rules are silent and the code
picked something, or where a rule is only half carried through.

## What the rules say (Book I)

- **Members of a group, p.469:** "Members of a group have the same tags, max HP, armor, damage, instinct,
  moves, and cost. They hold a common pool of Loyalty, but each have their own current HP. They typically
  Outfit with the same gear."
- **Taking damage, p.472:** "Each member of a group has their own HP, and they take damage and lose HP
  individually. If multiple members of the group take damage at once, roll damage separately for each member."
  The worked example rolls six dice for six members, named or not.
- **Naming, p.469:** a member gets a name, trait and maybe a tag only "when a member of the group first stands
  out". Unnamed members still have HP.
- **Acting alone, p.471:** "When a PC directs an individual member of a group, they can trigger moves as if
  they were a follower themselves."
- **Abstracting groups, p.416 (optional):** a group fighting another group "deals damage and has HP and armor as
  though it was one individual member of the group" (the crew of six has 8 HP, not 48). "Damage represents
  casualties": lose half the HP and about half are out of the action. Also: "Foes that are engaged by individual
  PCs aren't really part of a group."
- **The Crew insert, p.144:** one HP box reading "Starts at 6 ea." (the shared max), six name slots with no HP box,
  and "Supplies (4+Prosperity uses per crew member)".
- **Gear and supplies, p.472:** "Members of a group usually Outfit with the same gear, but the player can have
  individuals load up with different items if they're willing to do the extra bookkeeping." The example has the
  rest of the crew "each turn one undefined ◇ into ◇ supplies, for 20 uses total (five followers, 4 uses each)".
  Also: "don't worry about small items or which member is carrying exactly how many uses of supplies ... If it
  becomes important later (like, if one of the crew members gets separated from the group), we can decide then
  who was carrying what."
- **Group moves, p.473:** "When a group ... Recovers, then each member who regains HP must consume 1 use of
  Supplies."
- **Followers Outfit, p.310:** "Followers Outfit (page 306) just like PCs."
- **Make Camp:** "Each member of the party must consume 1 use of supplies or provisions; if you use a mess kit
  (requires fire & water), then 1 use can provide for up to four people." It does not say whose supplies.
- **Recover:** "expend 1 use of supplies and recover HP equal to 4+Prosperity." It does not say whose supplies
  either. p.472's example has the followers Recover "using bandages and whisky and food that the followers
  brought with them".

What the sheet already gets right: every member (named or not) has their own HP box with the shared max ("N HP
each"); Group HP lives in the separate Group Fight section as the p.416 abstraction, and its max is one member's
HP; single followers have their own HP. None of that needs changing.

---

## Gap A: a member placed on their own is still counted as part of the group

**What happens now.** Rhianna drags her crew of six onto the map, then drags Glaw onto the tree by himself.
There are now two tokens that both include Glaw:

- The fight counts the crew's bodies off the roster (`fight/fight-sides.js#bodiesFor`), so the group token still
  counts six, and Glaw's own token makes a seventh combatant. Pile-on (+1 damage per extra attacker) and the
  outnumber bonus (p.416) both read one body too many.
- A lone attacker's blow on the group token lands on "the first still standing" member of the roster
  (`fight/group-hits.js`, header comment and `memberHit`). That member can be Glaw, who is up a tree somewhere
  else.
- The group's casualty line (`data/follower-build.js#groupCasualties`) and Group Fight readouts also count him.

The header comment of `group-member-actors.js` already lists the double count as a known gap.

**What the rules point to.** p.416: someone engaged on their own "isn't really part of a group". p.472: you
decide who was carrying what "if one of the crew members gets separated from the group". So a member with their
own token should drop out of the group's numbers while they are apart, and rejoin when they come back.

**Options.**
1. **Leave members with their own token on the fight's scene out of the group.** `bodiesFor`, the lone-blow
   target in `group-hits.js`, and the group's standing count skip any roster row whose member NPC
   (`memberActorsOf`) has a token on that scene. Removing the token puts them back. Closest to the book.
2. **Warn only.** When a member is placed while the group token is on the same scene, post a notice ("Glaw is
   still counted with the crew; remove him from the group token's fight or ...") and change no arithmetic.
3. **Leave it, documented.** The table zooms in and out by hand, as p.416 describes.

**Things to weigh for option 1.**
- *Which scene counts.* Only the scene the fight is on, or any scene? A member left standing on another map
  should probably still count with the group on this one. The fight scene is the natural answer.
- *Cost.* `memberActorsOf` walks every world actor. `bodiesFor` runs often during a fight, so the set of
  "rows with a token here" wants working out once per fight update (or cached per scene and invalidated on
  token create/delete), not per call.
- *The pool.* Group HP's max is one member's HP and does not change with headcount, but the casualty arithmetic
  divides by count. Taking Glaw out mid-fight changes "x of 6 standing" to "x of 5": decide whether the pool's
  current HP is rescaled or left alone. Leaving it alone is simplest and matches "adjust the bonuses ...
  accordingly" (p.416), which talks about bonuses, not HP.
- *Hits on the member token.* These already go to Glaw's row only (`onUpdateActorGroupMember`), which is right.
- *A member who drops to 0 on their own token* already gets the fate prompt via `ROSTER_FATE_OPTION`. No change.
- *The roster can shift* (members struck off). Rows are resolved through `follower-roster-shifts.js`
  (`resolveRosterRef`); anything new must go through it too, never through a raw index.

**Recommendation.** Option 1, limited to the fight's scene. Ask the user first: it changes fight arithmetic.

**Tests to extend.** `tests/actors/character/group-member-actors.test.js`, the fight-sides and group-hits tests
under `tests/fight/`.

---

## Gap B: a member's NPC does not keep the group's stats

Three related problems, all in `group-member-actors.js`.

**B1. A named crew member's Person gets no armor or damage at all.** `placeGroupMember` uses the row's Person
when it exists (`memberActorFor`), and readies it with `memberActorRefresh`, which sets `hasStats`, HP max, HP
value, `actorLink` and (for made NPCs only) the name. It never sets armor or damage. Persons are made by
`crew-people.js` with `hasStats: false` and no attributes, so Glaw's token fights with armor 0 and no damage die.
The unit test for `memberActorRefresh` (`tests/actors/character/group-member-actors.test.js`, "the drag and the
NPC it makes") asserts exactly that update, so it locks the gap in. Found by reading the code on 12-11; not seen
live.

**B2. Max HP goes stale.** The member NPC's max is written only at a drag. After Veteran Crew ("Increase their
max HP by 2 each") the card reads 8 while a placed member's NPC still reads 6. `rowsToMemberActors` then caps the
row's value at the NPC's stale max (`memberRowHp(flags, row, hp.max)`), so a full row (unset, meaning 8) shows
6/6 on the token; and `memberHpToRow` uses the NPC's max to decide whether a write is "full".

**B3. Armor and damage go stale on made NPCs too.** `memberActorData` copies armor and damage when the NPC is
first made, and `memberActorRefresh` never updates them. Veteran Crew's d6 to d8, or the crew Outfitting thick
hides, never reach a member already made.

**What the rules point to.** p.469: members share max HP, armor and damage. p.472: individuals can carry
different gear "if they're willing to do the extra bookkeeping", so a member's own armor can legitimately differ.

**Options.**
1. **Made NPCs (`groupMember` flag) follow the card always.** On every roster write (`onUpdateActorGroupMember`
   for a character, which already runs `rowsToMemberActors`) and on every drag, write max HP, armor and damage
   from the card. They exist only to stand for the row, so nothing of the GM's is lost.
2. **Persons: max HP always, armor and damage fill-only.** Max HP is shared by the rules, so it follows the card.
   Armor and damage are written only where the Person holds nothing (the same `holdsNothing` fill rule the
   recruited-NPC fix uses, `data/follower-actor.js`), so a GM who gave Glaw his own shield keeps it.
3. **Everything at drag time only.** Smallest change: fix B1 by copying armor and damage at drag, and refresh all
   three on each re-drag. Leaves B2/B3 stale between drags.

**Things to weigh.**
- *Where the card's numbers come from.* `rowsToMemberActors` has only the flags, not the finished card. The sheet
  has `followerDragSnapshot(ftype, slug)` (built for the recruited-NPC fix); the member payload is built from the
  card's drag snapshot in `_groupMemberDragPayload`. A roster write on a client without the sheet rendered still
  needs a way to get armor and damage; the snapshot method builds the cards without rendering the tab.
- *Who writes.* Same rule as now: the primary GM while one is connected, else whoever answers for the character
  (`keepsInStep`). A player cannot write a GM-owned Person.
- *Loops.* Writes carry `silent()` so the ledger and the crew-person sync skip them. Check that a max-HP write on
  the NPC does not bounce back as an HP write to the row (`memberHpToRow` reacts to HP value only, via
  `writtenHp`, but confirm).
- *Related rough edge (separate feature).* A recruited NPC whose max differs from its card's (GM set 9, card 7)
  reads x/7 on the card and x/9 on the NPC. Same family of problem; fix it the same way or note it again.

**Recommendation.** Option 1 for made NPCs plus option 2 for Persons. B1 is a plain bug and should be fixed even
if the rest waits.

**Tests to extend.** `tests/actors/character/group-member-actors.test.js` (change the `memberActorRefresh`
expectation; add Veteran Crew max change, damage die change, GM-set armor kept on a Person).

---

## Gap C: Recover ignores a single follower's own supplies

**What happens now.** Make Camp and the road spend a single follower's supplies line first. Recover does not:
`follower-rest.js#recoverFollowerPlan` lets only the crew pay out of its own Supplies (`crewPays`), and every
other follower's use comes out of the PC's pack, or a payer's (`StonetopCharacterSheet.js`, the Recover press
around `const crewPays = plan.crewPays`). With no pack to pay from (`canPay: false`), only crew members can be
picked, so Enfys cannot Recover on her own five uses at all.

The docstring of `camp-store.js#followersOwnSuppliesOf` gives the reason as "Recover reads the crew's alone
(follower-rest.js), since a follower's food heals only them". That reason argues for using a follower's food
for their own Recover, not against it. It reads like a scope cut written up as a rule.

**What the rules point to.** Recover costs "1 use of supplies" and does not say whose. p.472's followers Recover
on "food that the followers brought with them". A follower spending their own food on their own Recover is the
plain reading, and it matches what Make Camp now does.

**Options.**
1. **A single follower's own line pays their own Recover first.** `recoverFollowerPlan` gains an `ownPays` (per
   body: the follower has a supplies use left), the press spends it with `followerSuppliesLeaving`, and only the
   rest falls to the pack. With `canPay: false`, followers with their own food can still be picked.
2. **Leave it**, and fix the comment so it states the real reason (scope).

**Things to weigh for option 1.**
- *Bodies vs followers.* Plan entries are bodies (`hurtFollowerBodies`); a single follower is one body, so map the
  body back to its follower's details path (`followerDetailBase`) and gear.
- *NPC-held followers* (a recruited NPC, or a follower with an NPC of their own) heal on the NPC
  (`setFollowerHp`). Paying is on the card's gear regardless; only the heal path differs. Do not spend a use on a
  body in `plan.waiting` (no GM here to write the NPC).
- *The Recover lock* (`recoverFollowers` flag, once until more damage, ruling E10) is unchanged.
- *Text.* The chat line uses `stonetop.specialMoves.recover.crewSuppliesSpent`; it needs a wording that covers a
  follower's own food, or a second line. The Recover window's summary of who pays needs the same.
- *Cross-paying.* Should the crew's grid ever pay a single follower's Recover, or the other way round? That is the
  same question as Gap D; answer it once for both.
- *Twisting Pine sap* and other RECOVER-only purses belong to the PC's pack; no change.

**Recommendation.** Option 1. Low risk, and it makes Recover agree with Make Camp.

**Tests to extend.** `tests/actors/character/follower-rest.test.js` (or wherever `recoverFollowerPlan` is
tested), plus a sheet-level test of the press if one exists.

---

## Gap D: followers' food is one pooled purse, and it only flows one way

**What happens now.** `followersOwnSuppliesOf` merges the crew's grid and every single follower's supplies into
one purse (labelled "Followers' supplies" once any single follower holds food). Its `leaving()` eats in this order:
each single follower's own one use, then the crew's grid, then whatever the single followers have left over. The
mouths it pays for (`partyOwnSupplyMouths`) are the crew's plus each single follower carrying food.

Example, no mess kit: the crew's grid is empty, six crew eat, Enfys carries 5 uses. The bill is 7. The purse pays 5:
Enfys eats 1 of her own, and her other 4 feed four crew members. The last 2 come out of the PC's pack, and Enfys
leaves camp with nothing. The strict alternative would have Enfys eat 1, the crew's six meals come from the pack,
and Enfys keep 4.

It is also lopsided. A single follower's spare food feeds the crew, but the crew's spare food never feeds a single
follower who has none: a follower with no food of their own is not in `ownMouths`, so their meal always comes from
the pack even while the crew's grid is full.

**What the rules point to.** Nothing either way. Make Camp says each member eats one use. p.472 says not to fuss
over "which member is carrying exactly how many uses of supplies", which leans towards pooling.

**Options.**
1. **Keep pooling and make it two-way.** Every party follower's meal (with food or not) is billed to the purse
   first, so the crew's spare food feeds a hungry initiate as well. One purse, one rule, closest to p.472's "don't
   worry about it".
2. **Strict, each purse pays its own.** The crew's grid pays crew mouths only; a single follower's line pays that
   follower only. More bookkeeping, and food is never moved between followers without the player choosing to.
3. **Keep it as it is.** Document that it flows one way and why.

**Things to weigh.**
- *Mess kit.* With a mess kit one use feeds four (`campUsesNeeded`). In a pooled purse that works out cleanly over
  all mouths. Split per purse, "whose use fed the table of four" has no good answer, and the strict option ends
  up paying more uses than a pooled one would.
- *What the player sees.* The camp card and road rations show one "Followers' supplies" line with a total. With
  pooling, a player may be surprised that the initiate's food is gone. Saying whose food went in the settled card
  (`camp/camp-view.js#shareRow`, `utils/road-rations.js#crewRoadText`) helps whichever option is chosen.
- *Recover (Gap C)* should use the same answer. If food pools at camp, a follower with spare food could fairly pay
  a crew member's Recover too; if not, not.
- *Write order.* `leaving()` drains the last supplies line first within each follower (as the crew's grid does).
  Keep that.
- *Records from before.* The camp record's `crewMouths` was renamed in meaning only (it now counts singles with
  food too). `readCampRecord` reads 0 for old records; check that a camp opened before the change and settled
  after it still bills correctly.

**Recommendation.** Ask the user. Option 1 is the simplest and the most faithful to p.472; option 2 is the most
literal. Either way, make the settled card say whose food was eaten.

**Tests to extend.** `tests/camp/camp-crew-supplies.test.js`, `tests/dialogs/road-rations-dialog.test.js`,
`tests/actors/character/follower-supplies.test.js`.

---

## Gap E: custom group followers carry no supplies at all

**What happens now.** The crew has its supplies grid (`crew.supplies`, a ◇ per member). Single followers now have
supplies lines. A custom group (the posse of villagers, the trio of wraiths, a recruited band) has neither:
`ownSupplyFollowers` drops any custom follower with `isGroup`, `crewSuppliesOf` is crew-only, and
`recoverFollowerPlan` lets only the crew pay. A custom group with "Supplies" ticked on its gear list counts no
uses, so its members always eat and Recover out of the PC's pack.

**What the rules point to.** p.469 and p.472: members of a group usually Outfit with the same gear, and the
example counts supplies per member ("five followers, 4 uses each"). p.473: when a group Recovers, each member who
regains HP consumes a use. The Crew insert's "4+Prosperity uses per crew member" is the crew's version of the
same rule. So a custom group's ticked Supplies line should mean a ◇ for each member, like the crew's.

**Options.**
1. **A ticked supplies line on a group holds one ◇ per standing member.** Stored as per-member sets, reusing the
   crew's rule (`supply-cost.js#crewSuppliesHeld` / `crewSuppliesLeaving`: sets capped at a ◇, last member's set
   eaten first). The custom group joins `followersOwnSuppliesOf` and Recover the way the crew does.
2. **Give custom groups the crew's supplies grid outright**, as a new section on the custom group card.
3. **One ◇ for the whole group.** Simplest, but against the rules' per-member counting.

**Things to weigh.**
- *UI width.* Six members times 4+Prosperity pips is 30 or more pips. The single-follower pips already take the
  full row (`.stonetop-follower-gear-item:has(.stonetop-follower-supply-pips)`); a group needs the crew's grid
  layout (a row of pips per member) rather than one long run.
- *Members falling or being struck off.* The crew's grid sizes off the roster (`effectiveCrewSize`); a custom
  group's off `groupFollowerMembers` / standing. p.472: decide who was carrying what only when it matters, so
  dropping the fallen member's set (or keeping it with the group) is a choice. The crew's existing behaviour is
  the model; match it.
- *Mouths.* Check that `follower-party.js#followerMouths` already counts a custom group by members (it bills the
  pack for them today), so the purse's bill and the mouths agree.
- *Outfit, homecoming reset, Use up their resources* all need the group case, as they got the single case.
- *Have What They Need* already lets a group produce for one member (`item (Member)`, p.472); nothing to change
  there.

**Recommendation.** Option 1 if the user wants groups to carry food; it reuses the crew's rule end to end. This is
the largest of the five and can wait behind A to D.

---

## Decisions needed from the user

1. **Gap A:** should a member with their own token on the fight's scene leave the group's count and lone-blow
   targeting while they are apart? (Recommended: yes.)
2. **Gap B:** may a named crew member's Person have its max HP kept in step with the card always, and armor and
   damage filled only where the Person has none? (Recommended: yes; made NPCs follow the card fully.)
3. **Gap D:** should followers' food pool both ways, stay one-way, or be strict per purse? This also settles
   whether food crosses between followers at Recover.
4. **Gap E:** should custom groups carry supplies per member like the crew, and is it wanted now or later?

Gap C needs no decision beyond Gap D's answer; it can go ahead.

## Suggested order

1. B1 (Person gets no armor or damage): a plain bug, small.
2. C (Recover pays from a follower's own food), using D's answer for cross-paying.
3. B2 and B3 (stale max HP, armor and damage).
4. D (whichever way the user picks), plus whose-food wording on the settled card.
5. A (fight arithmetic), after the user agrees.
6. E (custom group supplies).

## Checking the work

- Style and unit tests: `npx vitest run tests/actors/character tests/camp tests/dialogs tests/fight`
  (run from `Z:`, not `z:`). Full suite `npm test` (about three minutes) and `npm run lint` before handing back.
- Live: the rig at `z:/tmp/foundry-verify/fol-hp-1211/` (`rec-member.mjs`, `rec-supplies.mjs`, `rec-lib.mjs`,
  `perms.mjs`, `cleanup.mjs`). Players in that bundle have no TOKEN_CREATE until `perms.mjs` grants it.
- The card's supply pips are checkboxes with no text, so the text-centring measurement does not apply to them;
  any new chip, button or label added for these gaps does need it.
