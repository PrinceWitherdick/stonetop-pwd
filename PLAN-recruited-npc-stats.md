# PLAN: a follower recruited from an existing NPC gives that NPC the follower's stats

Written for a fresh session. Symbol names are the anchors; line numbers drift. Read `CLAUDE.md` first. Do not commit or push: leave the work in the working tree and report (the user commits). Several sessions share this working tree: re-read any file right before editing it, and never touch changes you did not make.

---

## 1. Goal and constraints

### The bug (live-tested 2026-12-10, rig `z:/tmp/foundry-verify/fol-hp-1210/`)

A player drops an existing `npc` Actor (a GM-made villager, "Give them stats" off) on their character sheet. `NpcToFollowerDialog` builds a custom follower with `followerFromNpc` (6 HP, the dialog's armor and damage) and stores it with `sourceUuid` = the NPC's uuid. Then:

- The NPC is untouched: `system.hasStats` stays `false`, `system.attributes.hp` stays `{value: 0, max: 0}`, armor 0, damage blank.
- But the NPC IS the follower's HP holder: `follower-fate.js#linkedFollowerNpc` resolves `sourceUuid` through `follower-actors.js#followerActorFromLink`, and `follower-hp.js#setFollowerHp` writes HP onto it. Card box writes, token edits and NPC-sheet edits all stay in step, but the NPC sheet reads "5 / 0" and the token bar "2/0", while the card says max 6.
- `syncFollowerActors` (follower-actors.js) only syncs the actor made FOR a card (`actorUuid`). It skips a sourced NPC on purpose: "changing the card is not a licence to rewrite the villager they came from". That rule stays for identity fields.
- The NPC stays GM-owned, so the player cannot use its token or sheet; their card-box writes go through the GM relay (`FOLLOWER_NPC_HP_QUERY`).

A follower made fresh (an NPC made for the card, `actorUuid`) works in every direction. Do not change that path.

### What to build

1. **On recruit:** when a custom follower is stored with a `sourceUuid` that resolves to a world `npc`, give that NPC the stats the player confirmed: `hasStats: true`, and HP max, HP value, armor and damage, but only where the NPC holds nothing (see the fill rule). A player who cannot write the NPC asks the primary GM's client through a new query.
2. **For followers already recruited:** the same fill, run (a) by the character sheet's post-render sweep on any client that owns the NPC (the GM's), and (b) once per version by the primary GM at ready, for every character.

### The fill rule (one PURE function, used by every caller)

Given the NPC and the card's finished snapshot (`snapshot.follower`, the `_followerDragSnapshot` shape):

- `system.hasStats` → `true` when it is not already.
- `system.attributes.hp.max` → `followerActorFields(follower).hpMax` when the NPC's max is unset/0 (reuse the `_holdsNothing` meaning: undefined, null, "", or 0 for numeric fields).
- `system.attributes.hp.value`: ONLY when the max was filled in the same plan. Value = the card's current (`follower.hp.value`) when it is a finite number, else the NPC's own value when > 0, else the new max; clamp to `[0, max]`. (The card box mirrors every HP write to the NPC, so the card's value is the latest one.)
- `armor.value`, `armor.source`, `damage.value`, `damage.rollFormula` (paths in `CARD_FIELD_PATHS`: `armor`, `armorSource`, `damage`, `damageRoll`): only when the NPC holds nothing and the card has a non-empty value.
- NEVER: name, token name, img, pronouns, occupation, traits, instinct, tags, notes, moves, ownership, the `followerCard` stamp. The villager keeps their identity; the card governs only the stats a follower needs to fight.
- Returns `null` when there is nothing to write.

### Hard rules

- A field the GM has set on the NPC (non-empty) is never overwritten.
- Writes carry `{ stonetopLedger: true }` (see `silent()` in follower-actors.js: a fresh object every call, never a shared constant).
- Group followers (`isGroup`) recruited from an NPC: same fill. `_followerDragSnapshot` already puts the group pool in `follower.hp`, matching what `followerNpcActorData` gives an NPC made for a group.
- Only `customFollowers.<slug>` carries a recruited NPC (`NpcToFollowerDialog` is the only producer). A monster `sourceUuid` is not an NPC and `followerActorFromLink` already ignores it.
- Comments say why the rule exists and name the test that guards it (CLAUDE.md). Tabs, LF, double quotes. No em dashes in code comments, UI strings or the report.

### Non-goals

- Ownership of the recruited NPC (fix 3, open question 1). Do not change `ownership`.
- Group member placement, per-follower supplies (separate requests).
- Any change to the HP mirror (`fight/roster-fate.js`), `setFollowerHp`, or the fresh-follower sync.

---

## 2. Architecture and file map

| File | Change |
|---|---|
| `module/data/follower-actor.js` | Add the PURE `recruitedNpcStatsPlan(npc, follower)` and move `_holdsNothing` + `NUMERIC_CARD_FIELDS` here from follower-actors.js as exported `holdsNothing` (follower-actors.js imports it back). This module already owns `CARD_FIELD_PATHS` and `followerActorFields` and imports nothing from `module/actors`, so there is no import cycle. |
| `module/actors/character/recruited-npc-stats.js` (NEW) | `recruitedNpc(character, ftype, slug)`; `fillRecruitedNpc(character, snapshot, deps)`; `RECRUITED_NPC_STATS_QUERY = "stonetop.recruitedNpcStats"`; `handleRecruitedNpcStatsQuery(data, context, deps)`. |
| `module/actors/character/follower-actors.js` | Import `holdsNothing` and `recruitedNpcStatsPlan` from `module/data/follower-actor.js`. In `syncFollowerActors`: snapshots whose `actorUuid` does not resolve but whose `sourceUuid` is a world npc the client OWNS get the fill plan, inside the same `sweepOnce(character, "follower-sync", …)` run. |
| `module/actors/character/dialogs/CreateFollowerDialog.js` | `applyCustomFollower(actor, data)`: after its `actor.update`, when `data.sourceUuid` resolves (via `followerActorFromLink({ sourceUuid })`) to an npc, call `fillRecruitedNpc` with the new card's snapshot. Fire-and-forget with `.catch(console.error)` like the sheet's sweeps, so a failed fill never breaks the add. |
| `module/actors/character/StonetopCharacterSheet.js` | New public method `async followerDragSnapshot(ftype, slug = "")`: `(await this._followerCards()).find(...)`, then the module-level `_followerDragSnapshot(card, this.actor)`. Same shape as the existing `followerCardHp`. The GM handler and the ready migration use it to get the card's finished numbers without the Followers tab rendered. |
| `stonetop.js` | Register the query beside `FOLLOWER_NPC_HP_QUERY` (around `CONFIG.queries[FOLLOWER_NPC_HP_QUERY] = …`): `if (CONFIG.queries) CONFIG.queries[RECRUITED_NPC_STATS_QUERY] = (data, context) => handleRecruitedNpcStatsQuery(data, context);` |
| `module/migration/recruited-npc-stats.js` (NEW) | `fillRecruitedNpcs({ actors })`: for every `character` actor, for every `customFollowers` entry with a `sourceUuid` npc and no resolving `actorUuid`, get the snapshot via `actor.sheet.followerDragSnapshot("custom", slug)` and apply the plan. Returns `{ npcs }`. Export `RECRUITED_NPC_STATS_SWEEP = "recruitedNpcStats"`. |
| `module/hooks/Ready.js` | Import it; add `await sweepOnce("giving recruited followers' NPCs their stats", RECRUITED_NPC_STATS_SWEEP, fillRecruitedNpcs);` right after the `linkFollowerTokens` line. `sweepOnce` there is `bestEffort` + `oncePerVersion`, primary GM only. |
| `languages/en.json` | `stonetop.character.followers.npcStats.noGm`: e.g. "{name} keeps their old stats until a GM is connected: their HP, armor and damage are set when one joins." (no em dash). |
| `STYLEGUIDE.md` | No change expected (no new UI). |
| Tests (NEW) | `tests/actors/character/recruited-npc-stats.test.js`, `tests/migration/recruited-npc-stats.test.js`; extend `tests/actors/character/follower-actors.test.js` for the sync branch. |

### Key interfaces

```js
// module/data/follower-actor.js
/** PURE. The update that gives a recruited NPC the follower's stats, or null. */
export function recruitedNpcStatsPlan(npc, follower) -> object|null   // dotted paths, see the fill rule

// module/actors/character/recruited-npc-stats.js

/** The world npc a custom follower was recruited from (sourceUuid), or null when it has its own actorUuid actor or none. */
export function recruitedNpc(character, ftype, slug) -> Actor|null

/** Apply the plan: directly when this client owns the NPC, else ask the primary GM. Returns "npc" | "gm" | null. */
export async function fillRecruitedNpc(character, snapshot, { gm, user } = {}) -> Promise<string|null>

export const RECRUITED_NPC_STATS_QUERY = "stonetop.recruitedNpcStats";
/** Primary GM only. data: { characterUuid, npcUuid, ftype, slug, userId }. Recomputes the plan from the GM's own view; never trusts sent values. */
export async function handleRecruitedNpcStatsQuery(data, context = {}, deps = {}) -> Promise<{written: boolean}|null>
```

Patterns to copy, not reinvent:
- The GM relay: `follower-hp.js#setFollowerHp` (the `askGMClient(gm, QUERY, payload, { fallback: null, what })` call and the no-GM warning) and `#handleFollowerNpcHpQuery` (`isActingPrimaryGM()`, `queryAsker(data, context, users)`, `character.testUserPermission(asker, "OWNER")`, the NPC must be THE one linked to that card, else `null`). Imports: `askGMClient, queryAsker, resolveSync` from `module/utils/foundry-compat.js`, `isActingPrimaryGM` from `module/utils/primary-gm.js`.
- The per-version GM sweep: `module/migration/link-follower-tokens.js` and its Ready.js line.
- Test doubles: `tests/migration/link-follower-tokens.test.js` (`npc(...)` with `update: vi.fn`) and `tests/actors/character/follower-hp.test.js` (query refusal cases).

---

## 3. Implementation tasks (in order)

### Step 1: the pure plan
- In `module/data/follower-actor.js`, add `recruitedNpcStatsPlan(npc, follower)` per the fill rule. Read NPC values with `foundry.utils.getProperty(npc, CARD_FIELD_PATHS[key])`; card values with `followerActorFields(follower)`.
- Move `_holdsNothing` and `NUMERIC_CARD_FIELDS` (with their comment) from follower-actors.js into the same module as exported `holdsNothing`; follower-actors.js imports it. One copy of the rule.
- Comment above the new function: the bug in two sentences, why identity fields are never written (the villager keeps who they are), and the test file name.
- Depends on: nothing.

### Step 2: unit tests for the plan
`tests/actors/character/recruited-npc-stats.test.js`, at least:
- stats-off NPC at 0/0, card 6/6 armor 1 damage "d6": hasStats true, max 6, value 6, armor 1, damage "d6".
- the live case: NPC `{value: 4, max: 0}`, card value 4: max 6, value 4.
- card value 0 (follower down): value 0.
- NPC already statted (max 8, armor 2): no hp or armor keys; hasStats unchanged when already true; returns null when nothing is left to write.
- GM-set damage "d8" kept while the card says "d6".
- never writes name, img, tags, traits, instinct, notes, ownership (assert on the keys).
- group snapshot (hp from the pool): max = pool max.
- Run: `npx vitest run tests/actors/character/recruited-npc-stats.test.js` (from PowerShell, `Set-Location "Z:\Foundry\FoundryVTT\Data\systems\stonetop-pwd"` first: a lowercase `z:` cwd makes every vitest file fail at setup).

### Step 3: the sheet's snapshot accessor
- Add `async followerDragSnapshot(ftype, slug = "")` to the character sheet class next to `followerCardHp`, returning `_followerDragSnapshot(card, this.actor)` or null. Doc comment: for a reader with the Followers tab closed (the GM's relay, the ready sweep).
- Depends on: nothing.

### Step 4: apply + the GM relay
- In the new file: `recruitedNpc`, `fillRecruitedNpc`, `RECRUITED_NPC_STATS_QUERY`, `handleRecruitedNpcStatsQuery`.
- `fillRecruitedNpc`: plan null → return null. `npc.isOwner` → `npc.update(plan, { stonetopLedger: true })`, return "npc". Else `askGMClient(gm, RECRUITED_NPC_STATS_QUERY, { characterUuid, npcUuid, ftype, slug, userId }, { fallback: null, what: "give a recruited follower's NPC their stats" })`; answered → "gm"; no GM → `ui.notifications.warn(format(noGmKey, { name }))`, return null.
- Handler: refuse (return null) unless acting primary GM, asker resolves and owns the character, and `recruitedNpc(character, ftype, slug)` is the same uuid as `npcUuid`. Then `snapshot = await character.sheet.followerDragSnapshot(ftype, slug)`, plan, write with `{ stonetopLedger: true }`, return `{ written: !!plan }`.
- Register the query in `stonetop.js`.
- Add the en.json key.
- Tests in the same test file: owner writes directly; non-owner asks with the right payload; no GM → warning and null; handler refusals (not primary GM, asker not owner, NPC not this card's, card with its own actorUuid); handler writes the recomputed plan, ignoring any stats in `data`.
- Depends on: Steps 1 and 3.

### Step 5: on recruit
- `CreateFollowerDialog.js#applyCustomFollower`: after the update, if `data.sourceUuid` resolves to a world npc via `followerActorFromLink({ sourceUuid: data.sourceUuid })`, then `actor.sheet.followerDragSnapshot("custom", id)` → `fillRecruitedNpc(actor, snapshot)`, `.catch(err => console.error("Stonetop | could not give the recruited NPC their stats", err))`. Comment why here: every NPC recruitment ends in this one function.
- Test (extend an existing applyCustomFollower test file if there is one, `grep -rln applyCustomFollower tests`): a data object with a npc sourceUuid calls the fill once; one without does not.
- Depends on: Step 4.

### Step 6: the sheet's sweep covers recruited NPCs
- `follower-actors.js#syncFollowerActors`: in the scan loop, when `worldActorFromUuid(follower.actorUuid)` is null, take `source = followerActorFromLink({ sourceUuid: follower.sourceUuid })`; if `source?.isOwner` and `recruitedNpcStatsPlan(source, follower)` is non-null, push `{ actor: source, follower, recruited: true }`. In the write loop, a `recruited` entry re-plans with `recruitedNpcStatsPlan` and writes only `update` (no moves, no stamp). Never send a query from here: it runs on every render.
- Update the function's doc comment: identity fields still never reach a recruited NPC, the stats a follower needs do (fill only).
- Tests in `follower-actors.test.js`: a sourced NPC owned by this client is filled once and then idle (steady state costs nothing); one this client does not own is skipped; a sourced NPC never gets name/tags/moves/stamp.
- Depends on: Step 1. follower-actors.js imports only the pure plan from `module/data/follower-actor.js`, never the new effectful file (which imports follower-actors.js), so no cycle.

### Step 7: once per version for existing worlds
- `module/migration/recruited-npc-stats.js#fillRecruitedNpcs` + Ready.js line (see the file map). Skip characters whose sheet cannot build cards (wrap each character in try/catch, log, continue).
- Test `tests/migration/recruited-npc-stats.test.js`: fills a stats-off sourced NPC; leaves a statted one; skips a card with a resolving actorUuid; one character throwing does not stop the next.
- Depends on: Steps 1 and 3.

---

## 4. Verification and acceptance

After each step: `npx vitest run <the step's test files>` (PowerShell, uppercase `Z:` cwd). After Step 7:

1. `npx vitest run tests/actors/character tests/migration tests/hooks` then `npm test` (about three minutes) and `npm run lint`. All green, or report each failure with its output and whether it fails on HEAD too (other sessions' work shares the tree).
2. `npx vitest run tests/styles` (no CSS change expected, so it must stay green).
3. **Live check in Foundry** (the rig used to find the bug):
   - Make sure nothing listens on :30001 (`netstat -ano | grep ":30001 "`), delete `Z:\tmp\foundry-verify\Config\options.json.lock` if present.
   - Sync: `robocopy "Z:\Foundry\FoundryVTT\Data\systems\stonetop-pwd" "Z:\tmp\foundry-verify\Data\systems\stonetop-pwd" /MIR /XD .git node_modules dist .claude "free pdfs" /XF *.pdf` (exit 1-3 is success).
   - Server (background): `node "Z:/Foundry/Foundry Virtual Tabletop/resources/app/main.js" --dataPath=Z:/tmp/foundry-verify --port=30001 --world=verify-bundle`; wait with `curl -s --retry 40 --retry-connrefused --retry-delay 2 http://localhost:30001/api/status`.
   - Clients (background): `cd z:/tmp/foundry-verify/fol-hp-1210 && node host.mjs` (joins Gamemaster + Camp Player A; writes `cmd/READY`). Run steps with `sh run.sh <step>`: `b10-setup` (player recruits "HPT Villager" through the real dialog, plus a fresh follower), `b20-villager` (card box, NPC sheet, token, over-max heal), `b30-fresh`, then `z90-cleanup`. Stop with `echo 'export default async () => {};' > cmd/zz-quit.mjs`, then stop the server task.
   - **Acceptance:** after `b10-setup`, "HPT Villager" has `hasStats: true` and HP 6/6 (the GM wrote it for the player through the query); in `b20-villager` the NPC sheet and token read "/6", not "/0"; `b30-fresh` still passes every check. (b20's checks "3" and "5" read the wrong flag, `v.hp`; the card's current is `customFollowers.<slug>.hpCurrent`. Fix those two checks before trusting them.)
   - Extra case: recruit with the GM disconnected (skip the GM in `host.mjs`): the player sees the noGm warning, and the GM's next login (bump nothing; the sheet sweep runs when the GM opens Camp Aeliana's sheet) fills it.
4. Report: files changed, test results, the live results, and that nothing was committed.

---

## 5. Open questions (ask the user before or while coding; defaults in brackets)

1. **Ownership (fix 3).** Should the follower's player get OWNER on the recruited NPC, the way an NPC made for a follower gets the character's ownership (`shared-sheets.js#followerOwnershipFrom`)? It lets them use the token and sheet directly, but hands a player a GM-made villager. [Default: not done. If yes, it is one more key in the plan, add-only: never lower anyone's level, and only when the GM's client writes it.]
2. **An NPC that already has stats.** The dialog seeds from them and the player can edit HP/armor/damage there. Should a changed value overwrite the NPC's? [Default: no, fill only. The card shows the player's numbers; the NPC keeps the GM's.]
3. **Turning "Give them stats" on.** The fill sets `hasStats: true` even when the NPC had it off on purpose. [Default: yes: a follower fights and takes orders (Book I p.459), which is what that switch is for.]
