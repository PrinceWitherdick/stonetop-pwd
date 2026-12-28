import { DEFAULT_ROOT as DEFAULT_BOOK2_ART_ROOT } from "./book2-art/art-root.js";
import { RULEBOOKS_SETTING, FORGOTTEN_RULEBOOKS_SETTING } from "./books/rulebooks.js";
import { FORGOTTEN_LIBRARY_SETTING } from "./playbooks/playbook-library.js";
import { POSTER_MAPS, posterMapSlugOf } from "./book2-art/poster-map-catalog.js";
import { SYSTEM_ID } from "./system-id.js";
import { START_YEAR_CHANGED_HOOK, forgetStartYear } from "./seasons/campaign-year.js";
import { WEATHER_FX_PARTS, WEATHER_FX_SETTING } from "./seasons/weather-fx-parts.js";
import { isPrimaryGM } from "./utils/primary-gm.js";
import { CHARACTER_SHEETS_SHARED_HOOK } from "./actors/character/shared-sheets.js";
import { localize } from "./utils/i18n.js";
import { PALETTE_CLASSES, PALETTE_HOOK } from "./utils/palette.js";
import { MIN_MAP_BRIGHTNESS } from "./hooks/map-brightness.js";
import { applyTimelineKindColours, normalizeKindColours } from "./timeline/timeline-colours.js";
import { AGES_CHANGED_HOOK, agesToStored, normalizeAges } from "./timeline/timeline-ages.js";
import { STANDARD_XP_RULES, XP_RULE_SETTINGS } from "./utils/xp.js";
import { PRINT_PAPERS, PRINT_WRITTEN_STYLES, printChoices } from "./print/print-options.js";

/**
 * A weather-effect setting changed, so the canvas has to catch up with it: unticking Fog must
 * take the fog off the map it is already drifting across, not wait for the next posted weather.
 *
 * Reached through `game.stonetop` rather than by importing seasons/current-weather.js, which is
 * how everything in this file reaches outward (see the threat board's onChange below):
 * current-weather.js reads settings.js, so an import back the other way would be a cycle.
 *
 * ONE client does the work. onChange fires on every connected client and what it leads to is a
 * scene update, so without the guard every GM at the table races the same write.
 *
 * ONE pass per save, too. This hangs off all eight weather switches, and core's SettingsConfig
 * applies a form one `game.settings.set` at a time — so a GM who unticks Fog, Hail and Snow and
 * presses Save fired three of these in a row, each a scene write, a broadcast, and a teardown and
 * rebuild of every emitter on every connected client's canvas, when only the last one's state was
 * ever visible. Debounced the way the rest of the codebase does it (IntroductionsDialog,
 * WelcomeDialog), so a save is one reconcile however many boxes it touched.
 */
let _debouncedReconcile = null;
function reconcileWeatherFx() {
	// Built on first call rather than at module load. This file is evaluated while the system's
	// entry point is still pulling its imports in, and reaching into `foundry.utils` that early
	// would fail at load time — where there is no setting change to blame it on — instead of at a
	// moment a reader could act on.
	_debouncedReconcile ??= foundry.utils.debounce(() => {
		if (isPrimaryGM()) globalThis.game?.stonetop?.refreshWeatherFx?.();
	}, 100);
	return _debouncedReconcile();
}

/**
 * The settings that decide whether a Stonetop map pin wears its name.
 *
 * Named here, beside the registrations, because they are ALSO what the sidebar eye watches for
 * (hooks/MapPinNameToggle.js). Stated in both files, a fourth setting or a rename leaves the
 * button showing a stale eye with nothing failing anywhere, and the file that knows about the
 * change has no reason to look in hooks/.
 */

export const MAP_PIN_NAME_SETTINGS = Object.freeze([
	"alwaysShowMapPinNames", "mapPinNamesByMap", "mapPinNamesLocal",
]);

export function registerSettings() {
	// -- WORLD SETTINGS ------------------------------------------

	// NB: there is no general "moduleVersion" stamp. Each versioned pass owns the version
	// it last ran for — `journalSyncVersion` (seeded journal refresh), `book2ArtSyncVersion`
	// (durable art re-apply), `idMigrationFinishedFor` (the id sweep) — so one pass shipping
	// a new version can't silently mark the others as already done for it.

	// Whether the one-time import of the JournalEntry compendiums into the world
	// has run (see hooks/SeedCompendiums.js). Set true after the first GM load so
	// the gazetteer is seeded exactly once and never re-duplicated.
	game.settings.register(SYSTEM_ID, "seedingComplete", {
		name: "Compendium Seeding Complete",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Which system id the Phase 3 id-migration sweep last completed for. Stores the id
	// rather than a boolean so a future rename re-runs it, and so a brand-new world (which
	// has nothing to sweep) can be stamped without pretending a migration happened.
	game.settings.register(SYSTEM_ID, "idMigrationFinishedFor", {
		name: "System ID Migration Completed For",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// Whether the one-time import of the Monsters (stonetop-bestiary) actor compendium
	// into the world's Actors sidebar has run (see hooks/SeedActors.js). Independent of
	// `seedingComplete` (which covers the JournalEntry packs) so an established world whose
	// journals were seeded long ago still imports the monster sheets on the first load
	// after this shipped. Set true after the first GM load so the bestiary is seeded once.
	game.settings.register(SYSTEM_ID, "bestiaryActorsSeeded", {
		name: "Bestiary Actors Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether this world has had the retired "The World" wrapper folder un-nested (see
	// hooks/SeedCompendiums.unnestSeededWorldRootOnce). Older seeds grouped the four
	// gazetteer trees under a single "The World" folder, which pushed the deep Bestiary
	// codex past Foundry's folder-render depth; the migration lifts the trees to the
	// sidebar root and deletes the wrapper. Set true once it has run (no-op on fresh worlds).
	game.settings.register(SYSTEM_ID, "worldRootUnnested", {
		name: "World Root Un-nested",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the seeded world Bestiary's actor subfolders have been collapsed (see
	// hooks/SeedActors.collapseBestiaryActorSubfoldersOnce). The tree was seeded
	// Bestiary > section > region > creature > actor; that depth hid the deepest monsters
	// past Foundry's folder-render limit, so the migration flattens it to Bestiary > section
	// > actor. Set true once it has run (no-op on worlds seeded from the collapsed compendium).
	game.settings.register(SYSTEM_ID, "bestiaryActorFoldersCollapsed", {
		name: "Bestiary Actor Folders Collapsed",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the lettered Place-of-Interest pins already on this world's scenes have been
	// opened up to players (see hooks/PlaceOfInterestDrop.js revealLandmarkNotesOnce, run by the
	// primary GM's sweeps in hooks/Ready.js onReady). They were written
	// without global visibility and owned by the GM who placed them, which Foundry 14 reads
	// as "GM's private note"; new pins are written public at creation. Once per world rather
	// than every load, so a GM who later hides a pin on purpose keeps that decision.
	game.settings.register(SYSTEM_ID, "landmarkNotesRevealed", {
		name: "Landmark Map Pins Revealed",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time import of the Book II "Treasures & Wonders" items from the
	// stonetop-items compendium into the world's Items sidebar has run (see
	// hooks/SeedItems.js). Independent of the journal/bestiary seeds so an established
	// world still gets the treasure library on the first load after this shipped. Set
	// true after the first GM load so the treasures are seeded once and never duplicated.
	game.settings.register(SYSTEM_ID, "treasureItemsSeeded", {
		name: "Treasure Items Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether this world has had the system's new-world core setting defaults applied.
	// Used to seed Foundry's Automatic Token Rotation world setting off only during a
	// fresh world's first GM load, without surprising already-established worlds.
	game.settings.register(SYSTEM_ID, "coreSettingDefaultsApplied", {
		name: "Core Setting Defaults Applied",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether this world has had players granted Foundry's ACTOR_CREATE permission
	// (see hooks/Ready.js _ensurePlayerActorCreationGrant). Independent of the fresh-
	// world gate above so ESTABLISHED worlds — which skip the new-world defaults —
	// still get the grant the actor-backed steading roster depends on. One-time: once
	// set, a GM who later revokes the permission keeps it revoked.
	game.settings.register(SYSTEM_ID, "playerActorCreationGranted", {
		name: "Player Actor Creation Granted",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// The system version whose shipped journal content was last rolled into the
	// world's seeded copies (see hooks/SeedCompendiums.js). When this trails the
	// running version, the update pass refreshes pristine (un-edited) seeded
	// journals and records the new version here.
	game.settings.register(SYSTEM_ID, "journalSyncVersion", {
		name: "Journal Sync Version",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// The system version each ONE-TIME REPAIR SWEEP last completed under, keyed by the sweep's own
	// name: `{ arcanumSlugs: "1.5.3", … }`. See migration/once-per-version.js.
	//
	// ONE registration for all of them, rather than a setting apiece. These sweeps arrive a couple
	// at a time and each is a full-world scan — every Item in the sidebar, every Note on every
	// Scene, every embedded item on every Actor — run on the primary GM's blocking `onReady`. They
	// were added ungated on the argument that each is idempotent, which is true and is not the
	// same as free: idempotent buys correctness, not the scan. Worse, an ungated sweep records
	// nothing about having run, so no later maintainer can tell a sweep that is still needed from
	// one that has been a no-op in every world for a year, and none of them can ever be deleted.
	//
	// Keyed by version rather than latched to a boolean so a sweep that is really "bring this up
	// to the CURRENT design" runs again after an upgrade that changes the design — which is what
	// the pin refits actually are.
	game.settings.register(SYSTEM_ID, "repairSweepVersions", {
		name: "Repair Sweep Versions",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// The world monsters whose Group fight switch this world unticked when the Fight tab was turned
	// on (hooks/Ready.js#_reconcileWorldGroupFights), so turning the tab back OFF can put them back.
	//
	// The untick itself is necessary — with the tab on, a group's scale is a per-token question and
	// the sheet stops drawing the switch, so a ticked sidebar monster hands a scale to every token
	// dragged out of it with no box left to untick. What was NOT necessary was making it a one-way
	// door: a GM who had ticked a dozen bestiary entries lost all twelve to a setting they could
	// switch straight back, with nothing anywhere recording what had been taken.
	game.settings.register(SYSTEM_ID, "groupFightUnticked", {
		name: "Group Fight Unticked",
		scope: "world",
		config: false,
		type: Array,
		default: []
	});

	// Fingerprint of the seeded gazetteer folder colour scheme last applied in this
	// world (see hooks/SeedCompendiums.syncSeededFolderColors). When it trails the
	// current scheme — a fresh install, or a system update that added/retinted a
	// category — the sync recolours any still-default folders and records the new
	// signature. A content signature rather than a one-shot flag so later colour
	// changes propagate; the sync recolours folders at the default or still holding a colour
	// from the previous scheme, so re-running can't fight a GM's own tint.
	game.settings.register(SYSTEM_ID, "seededFolderColorsSignature", {
		name: "Seeded Folder Colours Signature",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// Whether the GM wants the automatic start-of-session chat reminders (currently
	// the Destined "+Omens" roll, see hooks/StonetopSingleton.js remindDestinedOmenRoll).
	// World-scoped: showing the table its session-start upkeep is a per-world decision,
	// and only the GM posts the card, so a per-browser client toggle would never match
	// who actually fires it. Defaults on; GMs who don't want the nudge can untick it.
	game.settings.register(SYSTEM_ID, "startOfSessionReminders", {
		name: "stonetop.settings.startOfSessionReminders.name",
		hint: "stonetop.settings.startOfSessionReminders.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// Posts a chat card the moment a PC is reduced to 0 HP, naming the 0-HP move they
	// actually trigger (Death's Door, or their post-death insert's own move). On by default:
	// the book has the whole table react to a PC going down, and without it the moment can
	// pass unnoticed. The card never forces the roll — the book explicitly allows holding it
	// off "until the scene wraps up" — so a GM who wants the moment kept quiet turns it off.
	game.settings.register(SYSTEM_ID, "deathsDoorPrompt", {
		name: "stonetop.settings.deathsDoorPrompt.name",
		hint: "stonetop.settings.deathsDoorPrompt.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// Opens the 0-HP walkthrough on the dying player's own screen as well as posting the card,
	// so the moment doesn't wait on someone noticing a line of chat. Subordinate to the setting
	// above: a table that has turned the announcement off doesn't want a window either.
	//
	// The dialog is still only an invitation — its Cancel closes it and the card stays in chat —
	// so the book's "hold the roll off until the scene wraps up" is intact. Turn this off to
	// leave the card as the only nudge.
	game.settings.register(SYSTEM_ID, "deathsDoorAutoOpen", {
		name: "stonetop.settings.deathsDoorAutoOpen.name",
		hint: "stonetop.settings.deathsDoorAutoOpen.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// Adds the "Shift Up" / "Shift Down" buttons to move roll cards in chat, letting the
	// GM bump a roll's result to a higher or lower tier (see _chatWireRollShifting /
	// _onRollShift in stonetop.js). Only the GM ever sees them. Off by default — it's a
	// niche GM tool most tables never reach for, and the buttons add a row to every roll
	// card. World-scoped: whether the table uses tier-shifting is a per-world call, and
	// only the GM acts on it.
	game.settings.register(SYSTEM_ID, "chatShiftButtons", {
		name: "stonetop.settings.chatShiftButtons.name",
		hint: "stonetop.settings.chatShiftButtons.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// The problematic-wound prompt a 7-9 or a 6- roll card carries for a wounded character
	// (Book I p.243, "Problematic wounds in play"; built in utils/roll-engine.js). ON by default,
	// because the prompt is the book's own advice and a table that has never seen it cannot know
	// to go looking for the switch. The switch exists because the prompt is UNCONDITIONAL on those
	// two tiers: 9- is where most 2d6 rolls land, and a permanent injury never heals, so a
	// character who lost a hand in session three carries this block on most of their cards for the
	// rest of the campaign. That is exactly right for some tables and wallpaper for others.
	// World-scoped: whether the table wants the nudge is a table-wide call, like the shift buttons.
	game.settings.register(SYSTEM_ID, "chatWoundPrompt", {
		name: "stonetop.settings.chatWoundPrompt.name",
		hint: "stonetop.settings.chatWoundPrompt.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// Advancement variants (Book I p.582, "Slowing the rate"), owned and read by utils/xp.js#xpRules.
	// Every default is the book's standard rule (p.528), so a world that never opens these plays as
	// it always has. World-scoped: how fast the PCs advance is the table's call, made once. A change
	// redraws the open sheets, whose XP max is drawn from the curve.
	game.settings.register(SYSTEM_ID, XP_RULE_SETTINGS.base, {
		name: "stonetop.settings.xpLevelUpBase.name",
		hint: "stonetop.settings.xpLevelUpBase.hint",
		scope: "world",
		config: true,
		type: Number,
		// Keys spelled out (not built from XP_BASE_CHOICES) so the orphaned-strings scan can see them.
		choices: { 6: "stonetop.settings.xpLevelUpBase.choice6", 10: "stonetop.settings.xpLevelUpBase.choice10" },
		default: STANDARD_XP_RULES.base,
		onChange: () => _rerenderActorSheets(),
	});
	game.settings.register(SYSTEM_ID, XP_RULE_SETTINGS.perLevel, {
		name: "stonetop.settings.xpLevelUpPerLevel.name",
		hint: "stonetop.settings.xpLevelUpPerLevel.hint",
		scope: "world",
		config: true,
		type: Number,
		choices: { 2: "stonetop.settings.xpLevelUpPerLevel.choice2", 3: "stonetop.settings.xpLevelUpPerLevel.choice3" },
		default: STANDARD_XP_RULES.perLevel,
		onChange: () => _rerenderActorSheets(),
	});
	game.settings.register(SYSTEM_ID, XP_RULE_SETTINGS.resetOnLevelUp, {
		name: "stonetop.settings.xpResetOnLevelUp.name",
		hint: "stonetop.settings.xpResetOnLevelUp.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: STANDARD_XP_RULES.resetOnLevelUp,
		onChange: () => _rerenderActorSheets(),
	});
	game.settings.register(SYSTEM_ID, XP_RULE_SETTINGS.alwaysBurn, {
		name: "stonetop.settings.burnBrightlyAlways.name",
		hint: "stonetop.settings.burnBrightlyAlways.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: STANDARD_XP_RULES.alwaysBurn,
		onChange: () => _rerenderActorSheets(),
	});

	// When on (the default), only the GM may author custom moves — players don't see
	// the "+ Custom Move" button or the edit pencils, and the create/edit handlers are
	// no-ops for them. Existing custom moves still display and roll for everyone; this
	// only gates AUTHORING. Off lets any player author on their own character.
	game.settings.register(SYSTEM_ID, "customMovesGmOnly", {
		name: "stonetop.settings.customMovesGmOnly.name",
		hint: "stonetop.settings.customMovesGmOnly.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// As customMovesGmOnly, but for homebrew arcana (minor & major). When on (the
	// default), only the GM sees the per-tier "Create arcanum" buttons at the foot
	// of the arcana tab's Major / Minor sections; existing arcana still render and
	// the editor still opens for whoever owns the card. (The Artifact Creation
	// inspiration wizard now lives in the sidebar "Create Item → Arcanum" chooser,
	// which is GM-side.) Kept independent of customMovesGmOnly so a GM can permit
	// one and not the other.
	game.settings.register(SYSTEM_ID, "arcanaCreationGmOnly", {
		name: "stonetop.settings.arcanaCreationGmOnly.name",
		hint: "stonetop.settings.arcanaCreationGmOnly.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// When on (the default), creating a blank Monster from "Create Actor" opens the
	// guided worksheet (Book I "Dangers") that computes HP/armor/damage from tag
	// picks. Off drops straight to a blank stat block. Imports, compendium drops,
	// and duplicates are never intercepted, only manual blank creates.
	game.settings.register(SYSTEM_ID, "monsterBuilderEnabled", {
		name: "stonetop.settings.monsterBuilderEnabled.name",
		hint: "stonetop.settings.monsterBuilderEnabled.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// The relationship map and the timeline, each switched off for the whole table at once: the
	// steading's tab, the Journal sidebar's button and row, the hotbar macro and any window open on
	// one go with it. Nothing stored is touched, and the timeline goes on recording underneath, so
	// switching back on finds everything where it was. No reload: hooks/feature-switches.js repaints
	// what is open. World scope, so only someone with SETTINGS_MODIFY can change it.
	// ⚠ A NEW KEY, NOT THE OLD "...Enabled" ONE. That was the dark-launch switch the timeline shipped
	// out from behind, and a world from that release may still hold a `false` under it, which would hide the timeline
	// from a table that never asked. tests/timeline/timeline-shipped.test.js keeps the name retired.
	game.settings.register(SYSTEM_ID, "showRelationshipMap", {
		name: "stonetop.settings.showRelationshipMap.name",
		hint: "stonetop.settings.showRelationshipMap.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: value => Hooks.callAll(FEATURE_SWITCH_HOOK, "relationshipMap", value),
	});
	// The rule cards on the pause screen (pause-rules/pause-overlay.js), taken off for the whole table:
	// every screen goes back to the plain Game Paused banner. Named for what ticking it does, since
	// the cards are on by default and each player already has a switch of their own (`pauseRules`)
	// worded the other way. World scope, so only someone with SETTINGS_MODIFY can change it, and no
	// reload: the overlay follows the hook. Read through isPauseRulesShown, which asks both.
	game.settings.register(SYSTEM_ID, "pauseRulesDisabled", {
		name: "stonetop.settings.pauseRulesDisabled.name",
		hint: "stonetop.settings.pauseRulesDisabled.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
		onChange: () => Hooks.callAll(PAUSE_RULES_SWITCH_HOOK),
	});
	// IS THE TUTORIAL PART OF THIS WORLD? Off, and shipped off: it is built (module/tutorial/) but not
	// ready for the public. `config: false`, so no table can switch on unfinished work from the settings
	// window. It is thrown from the console by a GM, and read at load, so everybody reloads after:
	//
	//     await game.settings.set("stonetop-pwd", "tutorialEnabled", true)
	//
	// Put the practice ground away before switching it off again: the button that does so goes with it.
	// tests/tutorial/tutorial-flag.test.js lists every door it shuts, and what to do when it ships.
	game.settings.register(SYSTEM_ID, "tutorialEnabled", {
		scope: "world",
		config: false,
		type: Boolean,
		default: false,
	});
	// The timeline's switch is a three-way choice (TIMELINE_REACH): everywhere, the steading sheet
	// only (character sheets lose their tab; the steading's tab, the journal and the window stay), or
	// off. It was a Boolean until 2026-10-31, and worlds from before then still store `true`/`false`
	// under this key, which Foundry hands back as the strings "true"/"false" now the type is String.
	// timelineReachOf reads those as "all"/"off", so a world is right before migrateTimelineReach
	// (hooks/Ready.js) rewrites the stored value, and the settings window's dropdown shows it after.
	game.settings.register(SYSTEM_ID, "showTimeline", {
		name: "stonetop.settings.showTimeline.name",
		hint: "stonetop.settings.showTimeline.hint",
		scope: "world",
		config: true,
		type: String,
		choices: {
			"all":      "stonetop.settings.showTimeline.all",
			"steading": "stonetop.settings.showTimeline.steading",
			"off":      "stonetop.settings.showTimeline.off",
		},
		default: "all",
		// The hook still says on or off: going to or from "steading" only repaints, and the sheets
		// it repaints read the reach themselves.
		onChange: value => Hooks.callAll(FEATURE_SWITCH_HOOK, "timeline", timelineReachOf(value) !== "off"),
	});

	// Whether every player may open every character's sheet, read-only (actors/character/shared-sheets.js).
	// On by default: Stonetop is played at one table and the playbooks are no secret. Moves each
	// character's `ownership.default` between NONE and OBSERVER, but only while the switch still looks
	// after it: a level the GM sets by hand in Configure Ownership takes that character off it for good.
	// No reload: core re-renders the Actors sidebar and any open sheet when ownership changes. The writing is the
	// primary GM's, in the hook's handler (hooks/Ready.js), so every client firing it is harmless.
	game.settings.register(SYSTEM_ID, "characterSheetsShared", {
		name: "stonetop.settings.characterSheetsShared.name",
		hint: "stonetop.settings.characterSheetsShared.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: value => Hooks.callAll(CHARACTER_SHEETS_SHARED_HOOK, value),
	});

	// Whether players may PEEK at a card's BACK before unlocking it. A card's OWNER always
	// sees its back once unlocked (every spot filled), regardless of this setting —
	// unlocking is their own achievement. This switch is the separate peek: on lets
	// players open the back of a not-yet-unlocked card; off (the default) keeps an
	// un-unlocked back hidden until the GM clicks "Reveal back to player" on it. The GM
	// always sees both sides. See the per-card visibility model in
	// StonetopCharacterSheet.getData / CharacterArcana.
	game.settings.register(SYSTEM_ID, "arcanaPlayersSeeBothSides", {
		name: "stonetop.settings.arcanaPlayersSeeBothSides.name",
		hint: "stonetop.settings.arcanaPlayersSeeBothSides.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// Book I p.136, the Seeker's minor arcana: "Draw 3 at random". Off (the default) draws from
	// the shipped deck only; on, the world's finished homebrew minors join it (ruling A19). Read at
	// the draw, CharacterOnboardingDialog#_loadArcanaOptions. On the Preferences tab as a GM row.
	game.settings.register(SYSTEM_ID, "arcanaSeekerDrawsHomebrew", {
		name: "stonetop.settings.arcanaSeekerDrawsHomebrew.name",
		hint: "stonetop.settings.arcanaSeekerDrawsHomebrew.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// A Seeker's starting major from outside the background's 3, for a table bringing a character
	// over. Off (the default) is the book's rule. Read through seekerOfferedMajors, by onboarding's
	// Major Arcanum step and the Details tab's ask. On the Preferences tab as a GM row.
	game.settings.register(SYSTEM_ID, "seekerAnyMajorArcanum", {
		name: "stonetop.settings.seekerAnyMajorArcanum.name",
		hint: "stonetop.settings.seekerAnyMajorArcanum.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// Whether the players' picker under the switch above lists the world's homebrew majors
	// (seeker-major-grant.js#playersSeeHomebrewMajors). The GM's picker and a GM's grant never
	// depend on it.
	game.settings.register(SYSTEM_ID, "seekerAnyMajorHomebrew", {
		name: "stonetop.settings.seekerAnyMajorHomebrew.name",
		hint: "stonetop.settings.seekerAnyMajorHomebrew.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// Identifying artifacts, Book I pp.430-431. When on, a Book II treasure dropped onto a
	// character sheet lands with its tags, Value and ○ uses withheld, so the table plays out
	// "describe it… hint at more than meets the eye" and a PC has to Know Things about it.
	// Off by default: that's how every existing world already behaves, and a GM who prefers to
	// hand treasure over plainly can still hide individual pieces from the row's own control.
	game.settings.register(SYSTEM_ID, "artifactsStartUnidentified", {
		name: "stonetop.settings.artifactsStartUnidentified.name",
		hint: "stonetop.settings.artifactsStartUnidentified.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
	});

	// The flagship "threats on the map" option. When on, each threat pin also draws its
	// full book card on the canvas, anchored to the pin and panning/zooming with the
	// scene, with a live doom track the GM ticks right there. Off by default: the safe
	// path is a pin that opens the card in a window (works everywhere, no canvas overlay).
	game.settings.register(SYSTEM_ID, "threatOnCanvasCards", {
		name: "stonetop.settings.threatOnCanvasCards.name",
		hint: "stonetop.settings.threatOnCanvasCards.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
		onChange: () => game.stonetop?.threatBoard?.refresh?.(),
	});

	// Foundry's Combat tab becomes the Fight tab: no initiative, rounds or turns, and each
	// engagement shown with the rule that applies (module/fight/). Read ONCE, at init, where it
	// decides which class the sidebar builds its tab from, so changing it needs a reload.
	// Off switches everything the Fight tab brings (the map lines, the damage pre-fill, Deploy
	// and fight) back to core's own tracker for a table that runs an initiative module.
	game.settings.register(SYSTEM_ID, "fightTab", {
		name: "stonetop.settings.fightTab.name",
		hint: "stonetop.settings.fightTab.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		requiresReload: true,
	});

	// Whether the combat tab pops out into a window of its own when a fight starts on the map this
	// reader is looking at, and closes when it ends (module/fight/fight-window.js). Per client: a GM
	// on a wide monitor and a player on a laptop want different things. Offered in both kinds of
	// world, because the window is the one piece of the Fight tab that works over core's own tracker
	// too; the wording follows whichever tab this world has. `fightTab` is registered above and a
	// world setting reads fine at init.
	game.settings.register(SYSTEM_ID, "fightWindowAuto", {
		name: isFightTabEnabled() ? "stonetop.settings.fightWindowAuto.name" : "stonetop.settings.fightWindowAuto.combatName",
		hint: isFightTabEnabled() ? "stonetop.settings.fightWindowAuto.hint" : "stonetop.settings.fightWindowAuto.combatHint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// Where this reader last left the Fight window, and the fight they closed it on, so it stays shut
	// for that fight across a reload (module/fight/fight-window.js). Never shown.
	game.settings.register(SYSTEM_ID, "fightWindow", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Whether a plain click on a token in the fight puts its moves and damage dice round it
	// (module/fight/fight-ring.js). Per client: a GM who clicks tokens all evening to move them may
	// want it off while the players keep it. Listed only with the Fight tab on, like the one above.
	game.settings.register(SYSTEM_ID, "fightRing", {
		name: "stonetop.settings.fightRing.name",
		hint: "stonetop.settings.fightRing.hint",
		scope: "client",
		config: isFightTabEnabled(),
		type: Boolean,
		default: true,
	});

	// Whether the one-time "Welcome to Stonetop" fresh-start CHAT card has been posted in
	// this world (hooks/Ready.js _postStartupWelcomeMessageOnce). Distinct from
	// `gmWelcomeShown` (registered further down) despite the similar name: that one records that the GM
	// dismissed the Welcome GUIDE's auto-pop-up, this one that the orientation card has
	// been posted to chat. World-scoped — the card is public, and only the GM posts it.
	game.settings.register(SYSTEM_ID, "startupWelcomeShown", {
		name: "Startup Welcome Chat Card Posted",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// The last End of Session group award, `{at, xp, ids}` (dialogs/EndOfSessionDialog.js): when, how
	// much, and to whom. World-scoped so a second GM, or the same GM reopening the window, is asked
	// before the session's XP is handed out again.
	game.settings.register(SYSTEM_ID, "lastEndOfSession", {
		name: "Last End of Session Award",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Whether the "(TEST ONLY) Populate World" dev macro has been seeded into the
	// world's Macro Directory (see hooks/Ready.js _ensureTestPopulateMacro). Set true
	// after the first GM load so it's added exactly once — a GM who later deletes it
	// keeps it gone rather than having it reappear every reload.
	game.settings.register(SYSTEM_ID, "testPopulateMacroSeeded", {
		name: "Test Populate Macro Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the "Print Sheets" macro has been seeded into this world's Macro Directory
	// (hooks/Ready.js _ensurePrintMacro). Set after the first GM load, so a GM who deletes the
	// macro keeps it gone.
	game.settings.register(SYSTEM_ID, "printMacroSeeded", {
		name: "Print Sheets Macro Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the "Import Book II Art" macro has been seeded into the world's Macro
	// Directory (see hooks/Ready.js _ensureBook2ArtMacro). Set true after the first
	// GM load so it's added exactly once — a GM who later deletes it keeps it gone.
	game.settings.register(SYSTEM_ID, "book2ArtMacroSeeded", {
		name: "Book II Art Macro Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "you can import your book art" chat reminder has been posted
	// (see hooks/Ready.js _postBook2ArtReminderOnce). Resolved exactly once for a GM who
	// is past the first-session Welcome guide (finished session zero or ticked "Don't show
	// this again"): the card is whispered if no art is on disk yet, otherwise it's simply
	// marked done. World-scoped — "has this world been nudged" is world state, and only the
	// GM posts/acts on it.
	game.settings.register(SYSTEM_ID, "book2ArtReminderShown", {
		name: "Book Art Import Reminder Shown",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "you could have weather on the map" chat card has been posted
	// (see seasons/fxmaster-suggestion.js). Same shape and the same gate as the art reminder
	// above: resolved once for a GM who is past the Welcome guide, whispered when FXMaster is
	// absent and simply marked done when it is already installed. World-scoped for the same
	// reason: "has this world been told" is world state, and only a GM can act on it.
	game.settings.register(SYSTEM_ID, "fxMasterSuggestionShown", {
		name: "Weather Effects Module Suggestion Shown",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "your attacks could be seen and heard" chat card has been posted
	// (see combat/attack-fx-suggestion.js). For worlds greeted before the greeting card named
	// Sequencer, JB2A and SoundFx Library; a world greeted since is marked done unposted.
	game.settings.register(SYSTEM_ID, "attackFxSuggestionShown", {
		name: "Attack Effects Module Suggestion Shown",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// RETIRED KEY: "peopleCropRebuildOffered". Superseded by bookArtRebuildOffered below and
	// no longer registered — nothing reads it, and Foundry simply ignores a stored value whose
	// key it does not know, so leaving it registered bought nothing. Named here so the key is
	// not reused: a world upgraded from an older build still HOLDS a `true` under it, and a new
	// setting reusing the name would silently start out latched shut in exactly those worlds.

	// RETIRED KEY: "peopleArtRebuildOffered". Superseded by bookArtRebuildOffered below, for the
	// same reason and by the same rule as the retirement above. Named here so it is not reused.

	// Whether the one-time "this book art can be rebuilt from pictures you already have" offer has
	// been made (hooks/Ready.js _offerBookArtRebuildOnce). World-scoped: it is a property of this
	// world's art folder, not of whoever happens to be logged in.
	//
	// A NEW key rather than reusing either of the two above, deliberately, and this is now the
	// THIRD time the same trap has come up. Each earlier flag was set the moment a world was
	// offered the work that existed THEN — detail portraits, then square faces — so reusing one
	// would latch every world that already answered shut against work that did not exist yet, and
	// the new pictures would silently never be cut. Nothing throws; the offer is simply never made.
	// Re-asking costs one card in the worlds that have new work; staying latched costs the feature
	// entirely. THE RULE: when this offer grows to cover a new kind of cut, mint a new key.
	//
	// Safe to re-ask: findWork returns falsy when there is nothing left to cut, so a world that
	// is already complete stays silent and never sets this at all.
	game.settings.register(SYSTEM_ID, "bookArtRebuildOffered", {
		name: "Book Art Rebuild Offered",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "your import did not finish — want to pick up the rest?" offer has been
	// made (hooks/Ready.js _offerPartialArtImportOnce). World-scoped like its siblings: it is a
	// property of this world's art folder, not of whoever is logged in.
	//
	// Unlike the rebuild above, saying yes needs the GM's PDFs again, because the missing pictures
	// were never extracted and nothing on disk can stand in for them. That is also why the offer
	// exists at all: a run that fails on some illustrations reports success, the failures scroll
	// past in the console, and what the GM is left with is a few entries that never got a picture
	// and no reason to connect the two.
	//
	// Safe to re-ask: findWork returns falsy for a complete import, so a world with nothing missing
	// stays silent and never sets this.
	game.settings.register(SYSTEM_ID, "partialArtImportOffered", {
		name: "Partial Art Import Offered",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "the GM playbook is a source too" offer has been made in this world
	// (hooks/Ready.js _offerGmPlaybookArtOnce). A world that imported before that PDF was wired in
	// has no way to learn it: the art it would add is BETTER copies of maps that already look
	// fine, plus two diagrams on a tab whose placeholder they may never open.
	//
	// Safe to re-ask, and the reason is the same as the partial import above: findWork returns
	// falsy for a world that already has the playbook art (and for one that has imported nothing
	// at all, which the "Import Your Book Art" nudge owns), so neither latches this.
	game.settings.register(SYSTEM_ID, "gmPlaybookArtOffered", {
		name: "GM Playbook Art Offered",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the one-time "you already have these poster maps — want them as Scenes?" offer
	// has been made in this world (hooks/WorldSetup.js offerPosterMapScenesOnce). The map
	// images live in the durable art folder, which outlives the world they were imported in,
	// so a brand-new world can find them waiting and rebuild the Scenes without a second PDF
	// import. World-scoped, and only set once the offer has ACTUALLY been made, so a GM who
	// supplies maps later still gets asked.
	game.settings.register(SYSTEM_ID, "posterMapScenesOffered", {
		name: "Poster Map Scenes Offered",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether this world has been given the relationship map it comes with (see
	// relmap/relmap-make.js seedRelationshipMapOnce). A fresh world arrives with one map, named
	// "Stonetop", so the steading sheet's Relationship Map tab opens on a board rather than on an
	// invitation to make one.
	//
	// LATCHED, AND THAT IS THE POINT OF IT. The seed runs on every GM load like every other lane
	// here, so without this a GM who deletes the map would find it back on the next load, which is
	// a map nobody can be rid of. Set once the map exists -- and set WITHOUT making one on a world
	// that already had a map of its own, so an established world is not given a second.
	game.settings.register(SYSTEM_ID, "relationshipMapSeeded", {
		name: "Relationship Map Seeded",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Where this world's copies of the rulebooks are, as a { book number -> path } record, so
	// the GM Toolkit's two book icons have something to open. Nothing is shipped and nothing is
	// extracted here: this is a POINTER to a PDF the GM already owns, handed to the pdf.js
	// reader Foundry itself bundles. See module/books/rulebooks.js for the whole model.
	//
	// `config: false` because a path typed into a settings row is a path typed wrong. It is set
	// through the "Your rulebooks" window (module/books/RulebooksDialog.js), which browses.
	//
	// One record rather than a key per book: `book: 3` is already a number this codebase cites
	// (the free GM playbook, see gm-toolkit/book-ref.js), so a third book should be a row in
	// RULEBOOKS and nothing else.
	//
	// Redraws the open sheets on every client because their book icons are drawn at render: a book
	// picked up at ready (books/adopt-stored-rulebooks.js), or kept or forgotten by the GM, would
	// otherwise leave an open GM Toolkit dimmed and a player's sheet without its icon.
	game.settings.register(SYSTEM_ID, RULEBOOKS_SETTING, {
		name: "Your Rulebook PDFs",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: () => _rerenderActorSheets(),
	});

	// The books the GM has Forgotten in this world, so a copy left in stonetop-books/ is not
	// picked up again on the next load (see books/adopt-stored-rulebooks.js).
	game.settings.register(SYSTEM_ID, FORGOTTEN_RULEBOOKS_SETTING, {
		name: "Forgotten Rulebook PDFs",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// The homebrew playbooks the GM deleted from THIS world, so the playbook library
	// (playbooks/playbook-library.js) doesn't bring them back on the next load. `{ [slug]: true }`.
	game.settings.register(SYSTEM_ID, FORGOTTEN_LIBRARY_SETTING, {
		name: "Homebrew Playbooks Deleted From This World",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// The durable folder (a top-level data path, OUTSIDE the system folder) the "Import
	// Book Art" macro writes extracted illustrations to. Living outside systems/stonetop-pwd
	// is what keeps the art across a system update or reinstall; the runtime re-apply
	// (hooks/Ready.js -> book2-art/reapply.js) re-points documents at it after an update.
	game.settings.register(SYSTEM_ID, "book2ArtRoot", {
		name: "Book II Art Folder",
		scope: "world",
		config: false,
		type: String,
		// Shared with book2ArtRoot()'s fallback, so a world that never set this and a world
		// whose setting can't be read resolve art to the same folder.
		default: DEFAULT_BOOK2_ART_ROOT
	});

	// What a browse of that folder says sits in FRONT of it on this host, learned from a real
	// listing and published so clients that cannot browse can still resolve art.
	//
	// Empty on a self-hosted Foundry: the art folder is served straight out of the user data path,
	// so `<root>/assets/people/x.webp` is both the identity and the URL. Not empty where user files
	// live elsewhere — The Forge redirects a `data` upload into its Assets Library and serves it
	// from `https://assets.forge-vtt.com/<userId>/`, so the bare path 404s and every art index
	// computed by comparing the two comes out empty. Vendor-neutral by construction: the value is
	// whatever the host actually returned, never a hostname this system knows about.
	//
	// World-scoped because the People gallery and the treasure drop both run on PLAYER clients,
	// which have no way to browse and so no way to work this out for themselves.
	game.settings.register(SYSTEM_ID, "book2ArtPrefix", {
		name: "Book Art URL Prefix",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// Whether every Stonetop map pin wears its name, or waits for the cursor.
	//
	// ON by default, because the poster maps this system labels are the UNLABELLED printing of
	// artwork the books print labelled, and a name you have to go hunting for with a mouse is not
	// a name on a map. Off gives core's own behaviour back, which is the right answer for a table
	// that would rather look at the drawing, or one running a scene where the map is on screen
	// for its own sake.
	//
	// This is the DEFAULT rather than the whole answer: `mapPinNamesByMap` below overrides it per
	// poster map, and this is what every map without an override of its own follows, including
	// every scene that is not a poster map at all (a dungeon the GM drew, with site pins on it).
	//
	// Still one switch for every FAMILY of pin, though. The lettered discs, the place markers and
	// the threat/hazard/site pins share a treatment (the cream-on-pill label in
	// hooks/StonetopNoteLabels.js) and differ only in WHEN it shows, so a GM who wants a quieter
	// map wants a quieter map, not a quieter third of one.
	//
	// `config: false` because it is shown inside the Map Pin Names menu registered below, next to
	// the per-map rows it is the fallback for. Split across two places in the settings window, a
	// GM turning "always show names" off and watching one map ignore them would have no way to
	// see why.
	game.settings.register(SYSTEM_ID, "alwaysShowMapPinNames", {
		name: "stonetop.settings.alwaysShowMapPinNames.name",
		hint: "stonetop.settings.alwaysShowMapPinNames.hint",
		scope: "world",
		config: false,
		type: Boolean,
		default: true,
		onChange: () => applyMapPinLabelMode(),
	});

	// Per-map overrides of the switch above, as a { poster map slug -> boolean } map.
	//
	// SPARSE ON PURPOSE, and that is the whole design: a slug is present only once a GM has said
	// something about that map, so absent means "follow the world default" rather than "off". A
	// dense record of all five would freeze whatever the default happened to be on the day the
	// setting was first written, and a GM who later flipped the default would watch every map
	// ignore it.
	//
	// Keyed by SLUG rather than Scene id, so the answer survives deleting a poster map's Scene
	// and building it again from the same artwork, which the ready-flow offer does routinely.
	// It is the same shape and the same keys as `regionalMapMarkers`, for the same reason.
	//
	// Only the five poster maps are switchable. Every other scene follows the world default,
	// because there is nothing to list it under: this is a settings menu, not a per-scene sheet,
	// and a world can hold any number of scenes with our pins on them.
	game.settings.register(SYSTEM_ID, "mapPinNamesByMap", {
		name: "Map Pin Names By Map",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: () => applyMapPinLabelMode(),
	});

	// ONE READER'S OWN ANSWER, per scene — what the eye button beside the sidebar writes
	// (hooks/MapPinNameToggle.js). Overrides both settings above, for this browser only.
	//
	// CLIENT-scoped, and that is the point rather than an implementation detail. The two settings
	// above are a world's configuration and only a GM may write them, so a player who finds the
	// names crowding the artwork has no recourse at all: their only options are to ask the GM to
	// change it for the whole table or to live with it. This is the quiet-my-own-screen switch,
	// and it costs the world nothing — nothing is broadcast, and the GM's configuration is still
	// there underneath, untouched, for every scene the reader has not spoken about.
	//
	// A CLIENT setting sits here among the world ones deliberately: it is the third and narrowest
	// answer to one question, and the resolution order in showMapPinNamesOn is only legible if
	// all three are read together. Split across the file it would be an orphan.
	//
	// Keyed by SCENE ID, not by poster-map slug. The per-map record is a settings menu that can
	// only list the five maps it ships, but this is a button on the canvas: whatever scene is on
	// screen is a scene it has to be able to answer for, poster map or a dungeon the GM drew.
	//
	// SPARSE, for the same reason `mapPinNamesByMap` is: an absent scene means "follow whatever
	// the GM configured", so a GM who later flips the world default moves every scene this reader
	// has not overridden. Right-clicking the eye deletes the key and hands the scene back.
	//
	// Nested under the WORLD ID, which client settings have to do for themselves: they live in
	// browser localStorage under `namespace.key` alone, with no world in the path, so a flat
	// { sceneId: bool } blob would accumulate every scene of every world opened in this browser.
	// Scene ids are random enough not to collide, so nothing would misread — the record would
	// just grow forever with keys naming scenes this world has never heard of. Same fix, and the
	// same `worldKey()`, as `walkthroughResume` and `settingOverviewShown`. Shape:
	//   { "<worldId>": { "<sceneId>": true | false } }
	game.settings.register(SYSTEM_ID, "mapPinNamesLocal", {
		name: "Map Pin Names (This Browser)",
		scope: "client",
		config: false,
		type: Object,
		default: {},
		// Core fires a client setting's onChange synchronously from `set`, and skips it when the
		// written value is identical — so this is the whole repaint path, and the writers below
		// deliberately do not repaint again on top of it.
		onChange: () => applyMapPinLabelMode(),
	});

	game.settings.registerMenu(SYSTEM_ID, "mapPinNameSettings", {
		name: "stonetop.settings.mapPinNameSettings.name",
		label: "stonetop.settings.mapPinNameSettings.label",
		hint: "stonetop.settings.mapPinNameSettings.hint",
		icon: "fas fa-map-signs",
		type: _createMapPinNameSettingsApp(),
		// World-scoped, so only a GM can write it. An unrestricted menu would open for players
		// and then throw on save, which is worse than not offering it.
		restricted: true,
	});

	// Which poster maps have had their named-place markers laid down, as a { map slug -> keys }
	// map. Per MAP rather than one flag for the set, and that is the whole point of the shape:
	// the Scenes can arrive years apart (a GM who imported the Vicinity, then the World's End
	// with the next book), and a single latch would have marked whichever existed first and left
	// the others bare forever.
	//
	// The KEY still says "regional" because it is already written into every world that has run
	// this pass, and it covered exactly the regional maps when it was named. Renaming it would
	// orphan every record, which reads as "nothing has ever been marked here" and re-lays every
	// pin the GM has since deleted on purpose.
	//
	// Latched at all, rather than re-checked every load, for the same reason
	// `landmarkNotesRevealed` is: after the first pass a GM who DELETES a marker meant it —
	// a place the party has not found yet, or a name they would rather write themselves — and a
	// pass that puts it back on every reload is arguing with them. A slug is recorded only once
	// a Scene for that map has actually been visited, so a map with no Scene yet, or one whose
	// picture the positions do not fit, stays pending rather than being written off.
	game.settings.register(SYSTEM_ID, "regionalMapMarkers", {
		name: "Regional Map Markers Placed",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Which Book II treasures have their illustration on disk under `book2ArtRoot`, as a
	// { catalog slug -> path within the art folder } map (module/data/treasure-catalog.js).
	// Unlike every other kind of book art, a treasure is not a document: its Item is built
	// the moment a player drags the line off a journal, so there is nothing to write art
	// onto ahead of time. This index is the answer to "does this world have art for that
	// treasure, and where?" — the GM-side passes (the Import Book Art macro and
	// book2-art/reapply.js) browse the folder and publish it here, and treasure-drops.js
	// reads it synchronously when building the drop. World-scoped so players (who cannot
	// browse files) get it broadcast like any setting.
	game.settings.register(SYSTEM_ID, "treasureArt", {
		name: "Treasure Art On Disk",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Which of the GM playbook's flowcharts have been extracted to disk under `book2ArtRoot`, as a
	// { diagram slug -> path within the art folder } map. The same shape and the same reason as
	// `treasureArt`: nothing in any compendium points at these two pictures, so the only way the
	// GM Toolkit's Core Loop tab can tell "imported" from "not imported" is to read an index the
	// GM-side passes publish. World-scoped like the rest, though this one is read only on a GM's
	// own sheet — a broadcast setting costs nothing and keeps the four indexes alike.
	game.settings.register(SYSTEM_ID, "gmDiagramArt", {
		name: "GM Playbook Diagrams On Disk",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Which "People of Stonetop" portraits have their illustration on disk under `book2ArtRoot`,
	// as a { manifest out path -> display name } map. Like a treasure, a resident/neighbor
	// portrait points at no document: the steading sheet's image gallery reads this broadcast
	// index so even players (who cannot browse files) can pick from it. The GM-side passes (the
	// Import Book Art macro and book2-art/reapply.js) browse the folder and publish it here.
	// World-scoped so it reaches every client like any setting.
	game.settings.register(SYSTEM_ID, "peopleArt", {
		name: "People Art On Disk",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Which of those portraits also have their hand-authored SQUARE face on disk, as a
	// { illustration out path -> square out path } map. A SECOND index rather than richer values
	// in `peopleArt`, deliberately: that setting's shape is `{ out -> name }` in every world that
	// already has one, and consumers join the two by `out`, so nothing needs migrating and a
	// world whose GM has not re-run the rebuild simply has no entries here and keeps offering the
	// whole illustration. Same publishers as `peopleArt`.
	game.settings.register(SYSTEM_ID, "peoplePortraitArt", {
		name: "People Square Portraits On Disk",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// The system version whose Book II art was last re-applied to the compendia. When
	// this trails the running version, the re-apply pass re-points documents at the
	// durable art on disk and records the new version here (see book2-art/reapply.js).
	game.settings.register(SYSTEM_ID, "book2ArtSyncVersion", {
		name: "Book II Art Sync Version",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// Whether the GM has dismissed the "first session" Welcome guide's automatic
	// pop-up (see dialogs/WelcomeDialog.js). While false, the guide opens for the
	// GM on every world load; ticking "Don't show this again" sets it true.
	game.settings.register(SYSTEM_ID, "gmWelcomeShown", {
		name: "GM Welcome Guide Dismissed",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Which session-zero walkthroughs THIS world has finished (Character Introductions
	// and Let Spring Burst Forth). Set when a walkthrough's final button is pressed;
	// once both are true the Welcome guide stops auto-opening (sessionZeroComplete in
	// dialogs/walkthrough-resume.js). World-scoped on purpose: "has this world finished
	// its first session" is world state, so a fresh world starts over — unlike the
	// client-scoped `walkthroughResume` below, which would leak completion across every
	// world opened in the same browser. Shape: { introductions: <bool>, springBurst: <bool> }.
	game.settings.register(SYSTEM_ID, "sessionZeroDone", {
		name: "Session Zero Walkthroughs Complete",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Answers the GM records in the "Let spring burst forth" walkthrough (see
	// dialogs/SpringBurstDialog.js) — the first-session notes that have no document
	// of their own (who's most hopeful, the season's chosen gain/hook, and what
	// excites each player about their PC). Shape: { hopeful, gain, excites: { <actorId>: text } }.
	game.settings.register(SYSTEM_ID, "springBurstAnswers", {
		name: "Let Spring Burst Forth Answers",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// Answers recorded in the guided Character Introductions (see
	// dialogs/IntroductionsDialog.js) — what each PC established about themselves and
	// Stonetop. GM-written (only a GM can write a world setting): the primary GM HARVESTS
	// each PC's own `flags.stonetop-pwd.intro` flag (the narration rounds and the answer/ask
	// steps, all written by the player, or by the GM with or for them) into here for the Chronicle. Compiled into the
	// shared "Chronicle" journal (utils/chronicle.js). Shape, keyed by actor id:
	//   { <actorId>: {
	//       r1, r2, r3: "<text>",                    // narration rounds (harvested from intro.narration)
	//       x0, x1, …: "<text>",                     // the GM's own narration prompts, by index
	//       step4: { answers: [ { q: <questionIndex>, a: "<text>" }, … ], passed: <bool> },
	//       step6: { answers: [ { q, a }, … ], passed: <bool> },   // ask step
	//       r4..r7: { q, a }                          // LEGACY single-answer rounds, read-only
	//   } }
	// step4 folds the old r4/r5 "answer" rounds into one looping step (up to 4 answers,
	// one per playbook question); step6 folds r6/r7. The compiler reads both the step
	// lists and the legacy r4–r7 keys, so already-run worlds keep compiling unchanged.
	game.settings.register(SYSTEM_ID, "introductionsAnswers", {
		name: "Character Introductions Answers",
		scope: "world",
		config: false,
		type: Object,
		default: {}
	});

	// GM-driven session cursor for the guided Character Introductions — whose turn it is
	// and which step (see dialogs/IntroductionsDialog.js). Only the PRIMARY GM writes it;
	// every client reacts through this registered onChange (which fires on all clients, GM
	// and player, on the first write too — unlike Hooks.on("updateSetting")) to open/focus/
	// close the dialog on the active player's screen. `nonce` bumps on every write so a
	// Back-to-the-same-step still fires onChange (Foundry suppresses equal-value writes).
	// `pcOrder` is the turn order the running session began with (actor ids), so every client
	// follows the same table even if the saved order below is edited mid-session. Shape:
	//   { active: <bool>, phase: <0-6>, activeActorId: "<id>",
	//     activeUserId: "<owning player's user id>", pcOrder: [ "<id>", … ], nonce: <int> }.
	game.settings.register(SYSTEM_ID, "introCursor", {
		name: "Character Introductions Cursor",
		scope: "world",
		config: false,
		type: Object,
		default: { active: false, phase: 0, activeActorId: "", activeUserId: "", pcOrder: [], nonce: 0 },
		onChange: value => game.stonetop?.onIntroCursor?.(value),
	});

	// The order Character Introductions go around the table in, set on the pre-check screen
	// (Randomize, or move someone up or down). A GM writes it; everyone reads it, and the
	// onChange redraws an open pre-check on every client. `adopted` records that the world's
	// old Combat-tracker order has been copied across ("combat") or that there was none
	// ("none"), so that copy happens once. See utils/introductions-order.js. Shape:
	//   { ids: [ "<actor id>", … ], adopted: "combat" | "none" }.
	game.settings.register(SYSTEM_ID, "introductionsOrder", {
		name: "Character Introductions Order",
		scope: "world",
		config: false,
		type: Object,
		default: { ids: [] },
		onChange: value => game.stonetop?.onIntroductionsOrder?.(value),
	});

	// The GM's own "Bonds & ties" (step4) and "Asking the others" (step6) questions for a book
	// playbook, edited in dialogs/IntroQuestionsDialog.js. A GM writes it; everyone reads it.
	// Also the narration rounds' prompts.
	// Shape: { "<book playbook slug>": { step3?, step4?, step6?: Entry[] },
	//          narration: { r1?, r2?, added?: Entry[] } }, Entry by position.
	// Answers store a question's INDEX, so a list never reorders: removing leaves a tombstone,
	// adding appends. The shape and that rule live in dialogs/introductions-questions.js.
	game.settings.register(SYSTEM_ID, "introductionsQuestions", {
		name: "Character Introductions Questions",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: () => game.stonetop?.onIntroQuestions?.(),
	});

	// Notes the GM records in the Expedition walkthrough (see dialogs/ExpeditionDialog.js).
	// Expeditions recur, so this is a growing log of trips, each compiled into its own
	// "Expedition: …" page in the shared Chronicle (utils/chronicle-core.js). Shape:
	//   { currentId: "<id>",                     // the trip the dialog is editing
	//     list: [ { id, title, createdAt,
	//               journey: { origin, destination },  // slugs into module/data/travel-times.js
	//               chart: { route, checks: { warmClothes: true }, notes },
	//               outfit, requisition, prep, running,   // single-text step notes
	//               home: { checks, notes } }, … ] }      // oldest trip first
	// Only the two journey SLUGS are stored, never the solved route: the travel graph is frozen
	// compile-time data, so recomputing costs nothing and there is no snapshot to go stale.
	game.settings.register(SYSTEM_ID, "expeditionAnswers", {
		name: "Expedition Walkthrough Notes",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		// An open walkthrough holds its own copy of the log, so a second GM's write has to reach
		// it or the next save here writes the old copy back over theirs. The writer's id comes
		// with it, so a client can tell its own echo from somebody else's change.
		onChange: (value, _options, userId) => game.stonetop?.onExpeditionLog?.(value, userId),
	});

	// The world's own Die of Fate tables (dialogs/FateTablesWindow.js): the GM's tables for a perilous
	// leg and for Make Camp, rolled on every expedition in place of the book's unless the trip's plan
	// has its own (utils/fate-table-sources.js). Shape: `{ tables: [plan-shaped table] }`, each
	// `{ id, use, title, die, rollTable, rows: [{ text, span }] }` (dialogs/expedition-plan.js).
	// World-scoped, so every GM's walkthrough rolls the same tables.
	game.settings.register(SYSTEM_ID, "worldFateTables", {
		name: "Die of Fate Tables",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: (_value, _options, userId) => game.stonetop?.onWorldFateTables?.(userId),
	});

	// The same window from Configure Settings, beside the system's other GM setups. The class opens
	// it through `game.stonetop.openFateTables` (Ready.js): settings.js loads before the dialogs, and
	// the menu cannot be pressed before ready.
	game.settings.registerMenu(SYSTEM_ID, "worldFateTablesMenu", {
		name: "stonetop.settings.fateTables.name",
		label: "stonetop.settings.fateTables.label",
		hint: "stonetop.settings.fateTables.hint",
		icon: "fas fa-dice-d6",
		type: _createOpenFateTablesMenuApp(),
		restricted: true,
	});

	// The route the GM has SHOWN THE PLAYERS from the Run an Expedition walkthrough (its "Show
	// players" button), for the player's own view of it: the chat card and the steading sheet's
	// "See the route" button (utils/shared-route.js, dialogs/SharedRouteWindow.js). Separate from
	// `expeditionAnswers` because that log holds the GM's prep and notes, and from the Scene flag
	// because the GM may show a route without drawing it on any scene. Shape:
	//   { id, sharedAt, expeditionId, title, journey: { origin, destination, custom }, tier,
	//     art: { src, out, frame, aspect } | null }   — or {} when nothing is shown.
	// `art` is there because a player cannot browse the art folder to find the map's file; the GM's
	// client resolves it and hands it on. A fresh `id` on every share makes a re-share a change.
	// The onChange fires on every client, players included, so their views follow it.
	game.settings.register(SYSTEM_ID, "sharedRoute", {
		name: "Route Shown to Players",
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: value => globalThis.Hooks?.callAll?.(SHARED_ROUTE_HOOK, value),
	});

	// The system-macro hotbar layout version this client has been snapped to (see
	// hooks/Ready.js _SYSTEM_MACROS / _reorderSystemMacros). Bumping _HOTBAR_LAYOUT_VERSION
	// re-snaps the system macros into their new canonical slots once, then leaves the
	// GM's own arrangement alone again. Per-client because the hotbar is per-user;
	// starts at 0 so a fresh world (and any pre-versioning world) arranges on first load.
	game.settings.register(SYSTEM_ID, "systemHotbarLayoutVersion", {
		name: "System Hotbar Layout Version",
		scope: "client",
		config: false,
		type: Number,
		default: 0
	});

	// Optional FXMaster integration: when the GM posts a weather from the picker, put the
	// matching particles on the scene the table is on (module/seasons/weather-fx.js).
	//
	// Registered whether or not FXMaster is installed, because a setting cannot be added later
	// in the load without the world's saved value being read before it exists. The hint says
	// what it needs; without the module the toggle is simply inert, which is cheaper than a
	// config screen that changes shape depending on what else is installed.
	//
	// Default ON. It only ever fires on an explicit "Post the weather", it writes nothing but
	// its own keys, and a GM who has FXMaster and rolls Stonetop's weather is the person this
	// was built for. Off leaves the canvas entirely alone.
	//
	// The Weather picker shows this same switch as a Pause button (dialogs/WeatherDialog.js),
	// which is where a GM will actually reach for it: mid-session, with a blizzard on the map.
	// ONE setting behind both, so "why is nothing happening on the map" has one answer. The
	// button does the extra half a checkbox cannot: it takes what is already falling off the
	// scene on the way down, and puts the world's current sky back on the way up.
	// The key comes from the same leaf the seven parts below it come from, and NOT from a literal
	// here: weather-fx.js reads it through `WEATHER_FX_SETTING`, and a rename that touched only one
	// of the two failed in the worst direction there is — the box still on the settings screen and
	// ticked, `getSetting` answering undefined, `weatherFxPaused` reading that as paused, and the
	// canvas weather simply dead with nothing anywhere to say why.
	// The KEY comes from the constant; the two i18n strings stay literals, because the registration
	// suite greps this file for them to find en.json entries nothing declares.
	game.settings.register(SYSTEM_ID, WEATHER_FX_SETTING, {
		name: "stonetop.settings.weatherSceneFx.name",
		hint: "stonetop.settings.weatherSceneFx.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: reconcileWeatherFx,
	});

	// The parts of the sky, one switch each, sitting directly under the main one: a table that
	// cannot stand the fog can put the fog out and keep the rain. Registered in a loop off
	// WEATHER_FX_PARTS in that table's own order, which IS the order they appear in Configure
	// Settings, so the seven read as a block under the switch they hang off rather than as seven
	// unrelated checkboxes. Their names and hints are derived from the key for the same reason:
	// a row added to the table is a row on the screen, with nothing here to keep in step.
	//
	// Default ON, every one. Off is a thing a table asks for, and the world that has never been
	// asked gets the whole sky.
	for (const part of WEATHER_FX_PARTS) {
		game.settings.register(SYSTEM_ID, part.setting, {
			name: `stonetop.settings.${part.setting}.name`,
			hint: `stonetop.settings.${part.setting}.hint`,
			scope: "world",
			config: true,
			type: Boolean,
			default: true,
			onChange: reconcileWeatherFx,
		});
	}

	// Swings, shots and hits drawn on the map and heard at the table (combat/attack-fx.js). A world
	// switch rather than a reader's, because the effects are BROADCAST: one player's blow plays on
	// every screen, so whether a table has them is the table's call. Default ON, and harmless where
	// the modules it needs are missing; each reader who wants the motion gone has their system's
	// reduced-motion setting, Sequencer's own Enable Effects, and core's Photosensitive Mode.
	game.settings.register(SYSTEM_ID, "attackFx", {
		name: "stonetop.settings.attackFx.name",
		hint: "stonetop.settings.attackFx.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// Table moments (moments/moment-broadcast.js): a world switch, as attackFx is, because a moment
	// plays on every screen. A reader who wants it still has Reduce Motion, which stills it.
	game.settings.register(SYSTEM_ID, "tableMoments", {
		name: "stonetop.settings.tableMoments.name",
		hint: "stonetop.settings.tableMoments.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
	});

	// The season last picked in the Weather roll dialog (see dialogs/WeatherDialog.js),
	// so it reopens to where the GM left off. Client-scoped — it's a GM convenience,
	// not shared world state.
	//
	// `{ key, for }`: the WEATHER_SEASONS key picked, and the campaign season (a SEASON_IDS
	// key, or null in a world with no Seasons Change stamped) it was picked under. The pair
	// is what lets the steading's clock take over the moment the season turns while still
	// honouring a deliberate pick within a season — see defaultWeatherSeason in utils/weather.js.
	// Untyped rather than Object so the bare-string value written by builds before the pairing
	// survives the upgrade; the resolver reads both shapes.
	game.settings.register(SYSTEM_ID, "weatherSeason", {
		name: "Weather Roll Season",
		scope: "client",
		config: false,
		default: {}
	});

	// Reload-resume state for the GM walkthroughs — the session-zero pair (Character
	// Introductions, Let Spring Burst Forth) and Run an Expedition (see
	// dialogs/walkthrough-resume.js). The dialogs don't
	// survive a browser refresh, so each records where it is and whether it's open, and
	// hooks/Ready.js reopens any that were still open at the page they were on. Client-
	// scoped because this is per-user, local UI state (which browser had a dialog open).
	// Completion lives in the world-scoped `sessionZeroDone` setting above instead, so it
	// doesn't leak across worlds. Records are keyed by world id (this client blob would
	// otherwise reopen an open dialog in every world opened in this browser; see
	// walkthrough-resume.js). Shape:
	//   { "<worldId>": {
	//       introductions: { open: <bool>, phase: <0-8>, pcIndex: <int> },
	//       springBurst:   { open: <bool>, step: <int>, delegated: <bool> },
	//       expedition:    { open: <bool>, step: <int> } } }
	game.settings.register(SYSTEM_ID, "walkthroughResume", {
		name: "Walkthrough Resume State",
		scope: "client",
		config: false,
		type: Object,
		default: {}
	});

	// Which rulebook readers this browser had open when it last unloaded, so they come back
	// (module/books/reader-resume.js). Same reasoning as the record above and the same shape of
	// answer: the reader is a plain Application, a reload never runs its `close`, so a book still
	// listed here is one that was open. CLIENT-scoped because it is this browser's window state,
	// not the world's — a GM reloading must not open a book on a player's screen. Keyed by world
	// id for the same reason the walkthroughs are: a flat blob would reopen a book in every world
	// opened in this browser, including ones with no copy of it. Shape:
	//   { "<worldId>": [1, 2] }
	// The PAGE is deliberately absent: pdf.js keeps its own view history and restores the exact
	// scroll and zoom, which is more than a page number could say.
	game.settings.register(SYSTEM_ID, "bookReaderResume", {
		name: "Rulebook Reader Resume State",
		scope: "client",
		config: false,
		type: Object,
		default: {}
	});

	// One reader's own bookmarks in the rulebooks, listed in a tab of the viewer's own sidebar
	// (module/books/reader-bookmarks-tab.js). Shape:
	//   { "1": [ { id, label, page, hash, created } ], "2": [ ... ] }
	//
	// USER-scoped, which is neither of the two scopes the settings above use, and deliberately.
	// WORLD would put every reader's marks in one list and let only a GM write it. CLIENT would
	// tie a player's marks to the browser they made them in and lose them on the laptop they
	// play from next week. `user` is stored in the world's settings database keyed by the user,
	// which is exactly what a bookmark is a fact about — and being per-world already, it needs
	// none of the world-id nesting the client-scoped records above have to do for themselves.
	game.settings.register(SYSTEM_ID, "bookBookmarks", {
		name: "Rulebook Bookmarks",
		scope: "user",
		config: false,
		type: Object,
		default: {}
	});

	// -- CLIENT SPECIFIC SETTINGS --------------------------------

	// Which worlds this user has had the Setting Overview journal auto-opened in (see
	// hooks/Ready.js). Per-client so each player gets the fresh-start orientation the first
	// time they connect, GM included, without re-popping every load.
	//
	// Keyed by world id, NOT a bare boolean. Client settings live in browser localStorage
	// under namespace.key alone, so a flat `true` leaked across worlds: open a second world
	// in the same browser and the gate read already-set, and nobody who had seen the
	// Overview once ever got their new world's orientation. Same fix, and same reason, as
	// the world-keyed `walkthroughResume` below. Shape: { "<worldId>": true }.
	// A legacy flat `true` is folded under the current world by migrateFlatSettingOverviewShown.
	game.settings.register(SYSTEM_ID, "settingOverviewShown", {
		name: "Setting Overview Shown",
		scope: "client",
		config: false,
		type: Object,
		default: {}
	});

	// NB: the GM's default-character auto-assignment once-gate is NOT a setting — it's a
	// per-user WORLD flag on the GM's own User document, `gmToolkitAssigned` (see hooks/Ready.js
	// _assignGmToolkitToGm). The assignment used to hand the GM the steading, under the flag
	// `gmSteadingAssigned`, which that function still reads to move such a GM onto the toolkit.
	// The gate was a client-scoped setting here once, but those live in browser localStorage
	// keyed only by namespace.key, so it leaked across worlds and a fresh world read it
	// already-set — silently skipping the assignment.

	game.settings.register(SYSTEM_ID, "sheetFont", {
		name: "stonetop.settings.sheetFont.name",
		hint: "stonetop.settings.sheetFont.hint",
		scope: "client",
		config: true,
		type: String,
		choices: {
			"libre-caslon":   "stonetop.settings.sheetFont.libreCaslon",
			"im-fell-english": "stonetop.settings.sheetFont.imFellEnglish",
			"signika":         "stonetop.settings.sheetFont.signika",
		},
		// Shared with applySheetFont's fallback (see _DEFAULT_FONT) so "the default font"
		// means one thing.
		default: _DEFAULT_FONT,
		onChange: value => applySheetFont(value),
	});

	// A SLIDER, not a dropdown, and the same one the pencil-reveal delay below uses. Text size is
	// the setting a reader adjusts by feel: they want the size that works, not the nearest of five
	// named stops, and five stops is what the choice list could offer without becoming a list
	// nobody reads. The bounds keep every value the dropdown offered (0.9, 1, 1.1, 1.25, 1.4 all
	// land on the 0.05 grid) and fill in the gaps between them.
	//
	// The value is a MULTIPLIER on the sheet's own text size, written straight into
	// --stonetop-font-scale by applySheetFontScale, so 1 is the size the sheets were drawn at.
	//
	// SWITCHING FROM String TO Number NEEDS NO MIGRATION. The choice keys were already the
	// numbers ("1.25"), and a client setting is cast to its registered type on every read
	// (Setting#_castType), so a stored "1.25" comes back as 1.25 the first time this build reads
	// it. The registration is the only thing that had to change.
	game.settings.register(SYSTEM_ID, "sheetFontScale", {
		name: "stonetop.settings.sheetFontScale.name",
		hint: "stonetop.settings.sheetFontScale.hint",
		scope: "client",
		config: true,
		type: Number,
		range: { min: 0.9, max: 1.4, step: 0.05 },
		default: 1,
		onChange: value => applySheetFontScale(value),
	});

	// THE ACCESSIBILITY PAIR. Both client-scoped, both applied by a class on the document root, and
	// both here because they are what a low-vision player reaches for first.
	//
	// They exist because a player at a real table could not read their sheet. Their words: "the off
	// white background combined with the faint pattern in the background sometimes makes it hard for
	// him to read especially when its the lighter grey text". Every part of that is measurable and
	// every part of it was true:
	//   - the paper a sheet actually paints is sheet-bg.webp, an OPAQUE near-white grain whose
	//     luminance runs 0.936-1.000, so the page a reader tracks along is not one tone but a field
	//     that moves by ~7% under the words;
	//   - --st-text-muted (#777) measured 4.38:1 on it and --st-text-faint (#999) measured 2.79:1,
	//     against WCAG AA's 4.5:1 for body text. The "lighter grey text" was failing, by the numbers.
	//
	// KEPT APART, AND FULLY APART, because they answer different complaints and a reader can want
	// either alone: one takes the grain off and changes no colour, the other repitches every ink and
	// changes no grain. Folding the grain into the contrast switch would have meant a reader who
	// simply wants a flat page has to accept a repainted one to get it.
	//
	// The palette USED to take the grain off as well, on the reasoning that a reader who got this
	// far has already said the pattern defeats them. Two things were wrong with that. It made
	// "Paper Texture" a switch that saved a value and moved nothing while this was on, which reads
	// as broken rather than as overridden; and it decided for a reader who wants the parchment AND
	// the darker greys that they cannot have both. Uncoupled 2026-08-28 at the user's request. The
	// grain costs about 0.3:1 at the faintest step (7.27:1 on the image against 7.57:1 on bare
	// white), so both ways round still clear AAA and the choice is genuinely the reader's.
	game.settings.register(SYSTEM_ID, "sheetContrast", {
		name: "stonetop.settings.sheetContrast.name",
		hint: "stonetop.settings.sheetContrast.hint",
		scope: "client",
		config: true,
		type: String,
		// A CHOICE: which PAGE, parchment or one of the dark ones. High contrast is NOT one of
		// them any more; it is the `highContrast` checkbox below, worn over whichever page this
		// picks (user, 2026-10-04). It used to be four more values here ("high", "dark-high",
		// "slate-high", "auto-high"), one per page, which made a reader pick from a list of every
		// combination; splitLegacyHighContrast carries a value stored that way across on load.
		// Configure Settings and the Preferences tab on the character sheet and the GM Toolkit all
		// read these choices off the registration.
		choices: {
			"normal":     "stonetop.settings.sheetContrast.normal",
			"dark":       "stonetop.settings.sheetContrast.dark",
			"slate":      "stonetop.settings.sheetContrast.slate",
			"auto":       "stonetop.settings.sheetContrast.auto",
		},
		default: "normal",
		// NO re-render, unlike most of the settings below it: the palette is tokens on the document
		// root, so every open window repaints itself with no help. There was one, for the
		// Preferences tab: this used to draw the "Paper Texture" row disabled, and that state is
		// decided when the tab is BUILT, so nothing would grey or un-grey it until the sheet was
		// next drawn for some other reason. The row is never disabled now (see the note above), so
		// the re-render had nothing left to keep in step and every open sheet was being rebuilt to
		// produce identical markup.
		onChange: value => applySheetContrast(value),
	});

	// HIGH CONTRAST, its own switch over whichever page the setting above picks: plain white
	// paper or the darker dark page, every grey and coloured ink pitched to 7:1, and the focus
	// ring, underlined links and heavier hairlines that come with it. The two are independent
	// axes (two classes on the root, see applySheetContrast), so a checkbox each is the honest
	// shape. Client-scoped like the page, and offered beside it on the Preferences tab.
	game.settings.register(SYSTEM_ID, "highContrast", {
		name: "stonetop.settings.highContrast.name",
		hint: "stonetop.settings.highContrast.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
		onChange: value => applyHighContrast(value),
	});

	// The imported poster maps, as Scenes, in the Setting Overview pages and on the expedition's
	// route map, turned down for this browser (hooks/map-brightness.js). A PERCENT slider rather than a multiplier like the font
	// size's, because "75" is what a reader means by "a bit darker" and "0.75" is not. Its own
	// setting rather than part of the palette above: a map can glare in the light palette at night
	// as much as in the dark one. No onChange: the hook module hears the change by key and repaints
	// the canvas, the journal figures and the route maps itself.
	game.settings.register(SYSTEM_ID, "mapBrightness", {
		name: "stonetop.settings.mapBrightness.name",
		hint: "stonetop.settings.mapBrightness.hint",
		scope: "client",
		config: true,
		type: Number,
		range: { min: MIN_MAP_BRIGHTNESS, max: 100, step: 5 },
		default: 100,
	});

	game.settings.register(SYSTEM_ID, "sheetTexture", {
		name: "stonetop.settings.sheetTexture.name",
		hint: "stonetop.settings.sheetTexture.hint",
		scope: "client",
		config: true,
		type: Boolean,
		// ON, because the grain is the system's look and nobody who has not been bothered by it
		// should have to turn it back on.
		default: true,
		onChange: value => applySheetTexture(value),
	});

	// How faint the grain is while it is on. A PERCENT, like the map brightness above, and read the
	// way a reader asks for it: higher is MORE transparent. 0 is the image at full strength; the
	// default 30 is the level the parchment was knocked back to on 2026-10-04, so nobody's sheets
	// move. Capped short of 100 because a full veil is just "Paper Texture" off by another route.
	// Written into --st-paper-veil-strength by applySheetTextureFade (see --st-paper-veil).
	game.settings.register(SYSTEM_ID, "sheetTextureFade", {
		name: "stonetop.settings.sheetTextureFade.name",
		hint: "stonetop.settings.sheetTextureFade.hint",
		scope: "client",
		config: true,
		type: Number,
		range: { min: 0, max: SHEET_TEXTURE_FADE_MAX, step: 5 },
		default: SHEET_TEXTURE_FADE_DEFAULT,
		onChange: value => applySheetTextureFade(value),
	});

	// ITALICS OFF. A third setting in the same family, and kept apart from the other two for the
	// same reason they are kept apart from each other: it answers a complaint neither of them
	// touches. A slanted face is harder to resolve than an upright one -- the strokes a reader
	// tracks a letter by are the ones the slant moves -- and a magnifier makes that worse rather
	// than better, because it magnifies the slant along with the letter.
	//
	// WHOLE CLIENT, not just our windows. Every other setting in this family stops at the system's
	// own surfaces, because that is where the system's own paper and palette are. This one does
	// not, and should not: italics are no easier to read in the sidebar, in a module's window or
	// in core's own hints than they are on a sheet, and a reader who has said the slant costs them
	// has not said it costs them only on the character sheet. The stylesheet block pays for that
	// reach with an unscoped !important -- see the comment there for why nothing smaller reaches.
	//
	// WHAT IT COSTS, stated in the hint rather than hidden: italic is a real signal in this system
	// (a move's fiction, a hint under a field, an empty-list note), and turning it off flattens
	// those into the text around them wherever colour is not already carrying the distinction too.
	// That is a trade the reader is making knowingly, which is why the setting is theirs and
	// defaults OFF.
	game.settings.register(SYSTEM_ID, "noItalics", {
		name: "stonetop.settings.noItalics.name",
		hint: "stonetop.settings.noItalics.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
		onChange: value => applyNoItalics(value),
	});

	// CLASSIC vs MODERN sheet layout: the table's answer, one person's override of it, and
	// one toggle per sheet.
	//
	// MODERN is what ships: the vertical icon tab rail hung off the window's edge, the
	// character's stat block at the head of its Moves tab, the steading's stat band at the
	// head of Overview with its homefront moves on a tab of their own, and the NPC's quick
	// facts inside Details. CLASSIC is the layout before that: a horizontal text tab strip
	// inside the sheet body, with each of those blocks pinned above it.
	//
	// `worldSheetLayout` is the table's answer, and the one the chat card's buttons flip. It
	// defaults to MODERN, which is what a world created on this release gets. A world that
	// already existed when the redesign landed is stamped CLASSIC on its first load instead,
	// so nobody's sheets rearrange themselves under them mid-campaign — see
	// utils/sheet-layout.js, which also whispers the GM the offer to try the new one.
	//
	// `sheetLayout` is one person's override of that, defaulting to "world" (follow the
	// table). It has to be a tri-state rather than a checkbox, because a client setting lives
	// in browser localStorage keyed only by namespace.key and so is SHARED by every world on
	// this browser (the same trap settingOverviewShown documents above). A boolean here would
	// mean a GM running an old campaign and a new one on one browser could not have classic
	// in the first and modern in the second: whichever world they opened last would win. Only
	// an explicit override lives per browser; the real answer lives per world.
	//
	// Effective classic for a sheet is then `<resolved master> && classicLayout<Sheet>` (see
	// isClassicLayout below). A modern master is modern everywhere however the children are
	// set; a classic master is classic on every sheet whose own box is still ticked. That is
	// why the children default TRUE: one flip brings the whole old layout back, and nothing
	// moves for anyone who never opens the settings window.
	//
	// The Monster sheet has no tabs and never took part in the redesign, so it gets no toggle.
	game.settings.register(SYSTEM_ID, "worldSheetLayout", {
		name: "stonetop.settings.worldSheetLayout.name",
		hint: "stonetop.settings.worldSheetLayout.hint",
		scope: "world",
		config: true,
		type: String,
		choices: {
			"modern":  "stonetop.settings.worldSheetLayout.modern",
			"classic": "stonetop.settings.worldSheetLayout.classic",
		},
		default: "modern",
		onChange: () => _rerenderActorSheets(),
	});

	// Whether this world's layout has been answered once (see stampWorldLayoutBaseline).
	// Stamped on the first GM load after the redesign shipped, fresh world or not, so the
	// stamp never runs twice and can never overwrite a choice the GM has since made.
	game.settings.register(SYSTEM_ID, "worldSheetLayoutChosen", {
		name: "World Sheet Layout Chosen",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// Whether the "your sheets stayed classic, here is how to try the new ones" card has been
	// whispered to this world's GMs. Its own flag rather than riding on the stamp above: chat
	// is not always up that early in a load, and that card is the only notice an upgraded
	// table ever gets that the modern layout exists, so a lost one has to be re-offered.
	game.settings.register(SYSTEM_ID, "classicLayoutNoticeShown", {
		name: "Classic Layout Notice Shown",
		scope: "world",
		config: false,
		type: Boolean,
		default: false
	});

	// The id of that card, so every later flip EDITS it instead of posting another one. There is
	// exactly one layout card in a world's chat log at a time and it always shows the layout
	// currently in force; flipping back and forth would otherwise leave a trail of cards, most
	// of them describing a state the table left. Empty until the card is first posted, and
	// re-filled if it is ever deleted. See utils/sheet-layout.js showLayoutCard.
	game.settings.register(SYSTEM_ID, "layoutCardId", {
		name: "Sheet Layout Card Message Id",
		scope: "world",
		config: false,
		type: String,
		default: ""
	});

	// RETIRED KEY: "classicLayout". This is the same switch, re-registered as the tri-state
	// described above rather than the boolean it started as. It never shipped, so no world is
	// carrying a value that needs migrating, but a browser that ran a pre-release build still
	// holds one in localStorage (client settings outlive their registration there) — so the
	// name is named here rather than reused, and _classicMaster reads any unrecognized value
	// as "follow the world".
	game.settings.register(SYSTEM_ID, "sheetLayout", {
		name: "stonetop.settings.sheetLayout.name",
		hint: "stonetop.settings.sheetLayout.hint",
		scope: "client",
		config: true,
		type: String,
		choices: {
			"world":   "stonetop.settings.sheetLayout.world",
			"modern":  "stonetop.settings.sheetLayout.modern",
			"classic": "stonetop.settings.sheetLayout.classic",
		},
		default: "world",
		onChange: () => _rerenderActorSheets(),
	});

	// The three per-sheet boxes are WORLD, for the reason `sheetLayout` above is a tri-state and
	// not a checkbox: a client setting lives in browser localStorage keyed only by namespace.key,
	// so a boolean one is shared by every world on that browser. Registered as client, these were
	// exactly the trap that comment warns about — a GM running an upgraded campaign and a new one
	// side by side who unticked "Classic Layout: NPC Sheets" in the second silently took the first
	// one's NPC sheets modern too, with no setting anywhere that could let the two differ. Pressing
	// "Go Back to the Classic Layout" in either world re-ticked the box for both.
	//
	// They belong with the master they qualify: effective classic is `<world master> && <this box>`,
	// so both halves are the table's answer. The per-person escape hatch is `sheetLayout`, which
	// stays client-scoped and still overrides the lot. Only a GM writes these, which the one caller
	// (utils/sheet-layout.js setWorldSheetLayout) already gates on.
	game.settings.register(SYSTEM_ID, "classicLayoutCharacter", {
		name: "stonetop.settings.classicLayoutCharacter.name",
		hint: "stonetop.settings.classicLayoutCharacter.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: () => _rerenderActorSheets(),
	});

	game.settings.register(SYSTEM_ID, "classicLayoutSteading", {
		name: "stonetop.settings.classicLayoutSteading.name",
		hint: "stonetop.settings.classicLayoutSteading.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: () => _rerenderActorSheets(),
	});

	game.settings.register(SYSTEM_ID, "classicLayoutNpc", {
		name: "stonetop.settings.classicLayoutNpc.name",
		hint: "stonetop.settings.classicLayoutNpc.hint",
		scope: "world",
		config: true,
		type: Boolean,
		default: true,
		onChange: () => _rerenderActorSheets(),
	});

	// How long you must hover a section before its edit pencil fades in (seconds).
	// Drives the --st-edit-reveal-delay CSS variable. The pencils stay clickable
	// while still invisible, so this only affects when they become visible.
	game.settings.register(SYSTEM_ID, "editPencilRevealDelay", {
		name: "stonetop.settings.editPencilRevealDelay.name",
		hint: "stonetop.settings.editPencilRevealDelay.hint",
		scope: "client",
		config: true,
		type: Number,
		range: { min: 0, max: 3, step: 0.1 },
		default: 1,
		onChange: value => applyEditPencilRevealDelay(value),
	});

	// What the campaign's first year of play is CALLED ("Year 1247"), for the whole table. Every year
	// the system stores is counted from play's first year, and every label reads this to name it
	// (seasons/campaign-year.js), so a GM who changes it moves everything recorded at once, history
	// included, with nothing rewritten. 1 is the old "Year One". Set from the time banner's Set the
	// Year and from the session-zero walkthrough's first spring, never from the settings window.
	game.settings.register(SYSTEM_ID, "campaignStartYear", {
		scope: "world",
		config: false,
		type: Number,
		default: 1,
		onChange: value => {
			forgetStartYear();
			globalThis.Hooks?.callAll?.(START_YEAR_CHANGED_HOOK, value);
		},
	});

	// The weather, the season and the year hung from the top of the screen (seasons/time-banner.js).
	// Per browser: it sits over the map for everybody, and a player who finds it in the way takes
	// it down for themselves without asking the GM to take it down for the table. No onChange: the
	// bar listens for `clientSettingChanged` itself, since this file cannot import it back.
	game.settings.register(SYSTEM_ID, "timeBannerShown", {
		name: "stonetop.settings.timeBannerShown.name",
		hint: "stonetop.settings.timeBannerShown.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// The basic rules shown one card at a time while the game is paused (pause-rules/pause-overlay.js).
	// Per browser, as the bar above is: with it off, this reader sees core's own Game Paused banner.
	// No onChange for the same reason: the overlay listens for `clientSettingChanged` itself.
	// The GM's `pauseRulesDisabled` takes them off every screen whatever this says.
	game.settings.register(SYSTEM_ID, "pauseRules", {
		name: "stonetop.settings.pauseRules.name",
		hint: "stonetop.settings.pauseRules.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// Whether this player's character and steading sheets carry a Timeline tab. Per browser, beside
	// the GM's `showTimeline`: the GM's switch takes the timeline away from the whole table, this one
	// only takes the TAB off one player's sheets. The Timeline journal and its window stay theirs to
	// open, and recording is untouched. Read through isTimelineTabShown, which asks both.
	game.settings.register(SYSTEM_ID, "timelineTabShown", {
		name: "stonetop.settings.timelineTabShown.name",
		hint: "stonetop.settings.timelineTabShown.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
		onChange: () => _rerenderActorSheets(),
	});

	// The bells the love-letter notice rings as it drops in (actors/character/love-letter-notice.js).
	// Per browser, and only the sound: the red notice still comes, so a player who finds the
	// jingle too much doesn't also stop being told a letter arrived. Read each time it would ring.
	game.settings.register(SYSTEM_ID, "loveLetterJingle", {
		name: "stonetop.settings.loveLetterJingle.name",
		hint: "stonetop.settings.loveLetterJingle.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// NO "HIDE ROLLABLE ICON" SETTING. It used to sit here, between the pencil delay and the
	// roll-mode switch, and it hid the dice icon on move rows and stat rows. Both icons are
	// gone outright: a move is rolled by its TITLE and a stat by its whole CELL, so the switch
	// had nothing left to hide but the labels themselves. A registered setting that changes
	// nothing is worse than no setting — it reads as a promise the sheet does not keep.
	//
	// Nothing needs cleaning up on a world that had it set: an unregistered client setting is
	// simply never read again, and the root class it drove is no longer applied by anything.

	// WHERE advantage and disadvantage are chosen, and it is one place or the other.
	//
	// OFF (the default) is how the system shipped for most of its life: a sticky Advantage /
	// Normal / Disadvantage selector on the character sheet's Moves sidebar and on the
	// steading's Homefront Moves, written to a flag on the actor and applying to every roll
	// until it is put back. ON hides both selectors and asks in the pre-roll window instead,
	// which starts at Normal every time (module/dialogs/RollDialog.js) — a question that is
	// asked cannot be forgotten, at the price of a window on every roll.
	//
	// Per-client, because it decides what THIS user's sheets draw and what THIS user's clicks
	// open. The mode itself stays a flag on the actor, so a table can mix the two safely: the
	// window's answer overrides the selector for that one roll and never writes to it.
	game.settings.register(SYSTEM_ID, "askRollModeEachRoll", {
		name: "stonetop.settings.askRollModeEachRoll.name",
		hint: "stonetop.settings.askRollModeEachRoll.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
		// The selectors are rendered, so turning this on or off has to repaint the sheets that
		// carry them — otherwise the control the setting just hid stays on screen and writable.
		onChange: () => _rerenderActorSheets(),
	});

	// Prompt for a one-off situational modifier before each 2d6 move/stat roll on the
	// character sheet (a held bonus, a GM-granted +1, etc.). Read at roll time (RollDialog.js);
	// Shift-clicking the roll skips the prompt.
	//
	// Only consulted when the window is not already opening for the mode: "Ask How to Roll
	// Each Time" carries the stepper with it. So both off is no window at all, this one alone
	// is the stepper alone, and the other one is both halves whatever this says.
	game.settings.register(SYSTEM_ID, "promptRollModifier", {
		name: "stonetop.settings.promptRollModifier.name",
		hint: "stonetop.settings.promptRollModifier.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
	});

	// Open the damage window before a damage roll (module/dialogs/RollDialog.js#promptDamage):
	// advantage/disadvantage on the damage die, a flat modifier, and extra dice.
	//
	// Its own switch rather than a share of the two above, because it is a different question
	// asked at a different moment. Those two are about a 2d6 move roll and fire on every stat
	// click; this one fires only when damage is actually rolled, which is rare enough that the
	// window is worth having open by default — and it is the ONLY way a bonus the sheet cannot
	// know about ("when you roil with anger, you do +1 damage until you calm down") reaches the
	// dice instead of being applied by hand to the target's HP afterwards.
	//
	// Defaults ON for that reason; Shift-clicking the roll skips it for one roll, and a table
	// that never adjusts damage unticks it once. Per-client, like both of its neighbours: it
	// decides what THIS user's clicks open and nothing about the world.
	game.settings.register(SYSTEM_ID, "promptDamageModifier", {
		name: "stonetop.settings.promptDamageModifier.name",
		hint: "stonetop.settings.promptDamageModifier.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// Open actor sheets (character / steading / monster / NPC) in Edit mode instead of
	// Play mode. Read once when the sheet is constructed; the header wrench still
	// toggles modes per-sheet afterward. The NPC sheet additionally requires ownership
	// (a non-owner has nothing to edit), so it opens in Play mode for everyone else.
	game.settings.register(SYSTEM_ID, "openSheetsInEditMode", {
		name: "stonetop.settings.openSheetsInEditMode.name",
		hint: "stonetop.settings.openSheetsInEditMode.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
	});

	// HOW THIS READER LAYS THE TIMELINE OUT: across the page ("horizontal", one axis with the seasons
	// strung along it; the default since 2026-10-03) or down it ("vertical"). Per client, because it is a way of
	// READING the record, not a fact about it. `config: false` because the switch sits in the
	// timeline's own toolbar, and a second one in the settings window would be a disagreeing copy.
	game.settings.register(SYSTEM_ID, "timelineOrientation", {
		scope: "client",
		config: false,
		type: String,
		default: "horizontal",
	});

	// WHICH KINDS OF ROW THIS READER HAS HIDDEN (kills, level-ups, ...): the sources they unticked in
	// the timeline's "Filter" menu. Stored as what is HIDDEN rather than what is shown, so a kind added
	// in a later release shows up for everybody instead of being silently missing. Per client and
	// `config: false` for the same reasons as the orientation above.
	game.settings.register(SYSTEM_ID, "timelineHiddenSources", {
		scope: "client",
		config: false,
		type: Array,
		default: [],
	});

	// WHICH THREADS THIS READER HAS HIDDEN off the aggregate timeline, as track ids, from the Filter
	// menu's Threads section. Hidden rather than shown for the reason above: a character made later
	// joins the board for everybody. Per client, `config: false`.
	game.settings.register(SYSTEM_ID, "timelineHiddenTracks", {
		scope: "client",
		config: false,
		type: Array,
		default: [],
	});

	// HAS THIS READER CHOSEN THEIR THREADS YET? Until a PLAYER ticks a thread or presses Show
	// everything, the aggregate opens on their own characters' threads alone (user, 2026-10-03),
	// worked out fresh each render so a character joining later stays off it too; the list above
	// is only read once this is true. A GM is never defaulted. Per client, `config: false`.
	game.settings.register(SYSTEM_ID, "timelineThreadsChosen", {
		scope: "client",
		config: false,
		type: Boolean,
		default: false,
	});

	// THE COLOURS A GM REPAINTED THE TIMELINE'S KINDS IN, keyed by kind, `#rrggbb` each; a kind not
	// in it wears the stylesheet's shipped colour. WORLD-scoped and so GM-only to write: a kind's
	// colour is part of how the whole table reads the record, not one reader's taste. Set from the
	// timeline toolbar's Colours window, so `config: false`. Foundry fires `onChange` on EVERY
	// client for a world setting, which is what repaints the table the moment the GM saves.
	game.settings.register(SYSTEM_ID, "timelineKindColours", {
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: value => applyTimelineKindColours(value),
	});

	// THE WORLD'S AGES: named runs of years laid over the timeline as bands along its foot
	// (timeline/timeline-ages.js), keyed by id, years STORED. World-scoped and so GM-only to write,
	// as the campaign's year is: an Age is how the whole table reads its history. Set from the
	// timeline toolbar's Ages window, so `config: false`. onChange fires on every client, which is
	// what repaints every open timeline the moment the GM saves.
	game.settings.register(SYSTEM_ID, "timelineAges", {
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: () => globalThis.Hooks?.callAll?.(AGES_CHANGED_HOOK),
	});

	// WHERE THE AGES' COLOUR WALK HAS GOT TO (timeline-ages.js#nextAgeColour). Only ever moves on, so a
	// colour once given to an Age is never given to another, even after the first is deleted
	// (user, 2026-10-07). World-scoped with the Ages themselves.
	game.settings.register(SYSTEM_ID, "timelineAgeColourSeq", {
		scope: "world",
		config: false,
		type: Number,
		default: 0,
	});

	// WHETHER THE BOOK'S AGES HAVE BEEN ADDED to this world (timeline/timeline-book-ages.js). Once
	// only, so an Age of the book's that the GM deletes stays deleted.
	game.settings.register(SYSTEM_ID, "timelineBookAgesAdded", {
		scope: "world",
		config: false,
		type: Boolean,
		default: false,
	});

	// WHETHER THIS READER SEES THE AGES' BANDS. Per client, from the Filter menu: the bands lie over
	// the timeline's foot, and a reader who wants every pixel of it back can have it.
	game.settings.register(SYSTEM_ID, "timelineShowAges", {
		scope: "client",
		config: false,
		type: Boolean,
		default: true,
	});

	// Reopen the document sheets (characters, steadings, monsters, NPCs, items, journals)
	// this user had open when they reload, at the same position and size. Per-client
	// because window layout is personal, not shared world state. Defaults on. The
	// live tracking + restore lives in utils/window-restore.js.
	game.settings.register(SYSTEM_ID, "restoreWindowsOnReload", {
		name: "stonetop.settings.restoreWindowsOnReload.name",
		hint: "stonetop.settings.restoreWindowsOnReload.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// PRINTING (module/print/). Each is the reader's own, because the paper in their printer and
	// the type they can read are theirs: a player on A4 at a table that prints Letter sets it once
	// and every printout follows. Read by the print window, which offers the same controls beside
	// its preview; values and labels from print/print-options.js.
	game.settings.register(SYSTEM_ID, "printPaper", {
		name: "stonetop.settings.printPaper.name",
		hint: "stonetop.settings.printPaper.hint",
		scope: "client",
		config: true,
		type: String,
		choices: printChoices("printPaper", PRINT_PAPERS),
		default: PRINT_PAPERS[0],
	});
	// The style of what a character WROTE (their answers, names, what fills a blank), apart from the
	// book's own words: the book sets it in italic, which not every reader finds easy.
	game.settings.register(SYSTEM_ID, "printWrittenStyle", {
		name: "stonetop.settings.printWrittenStyle.name",
		scope: "client",
		config: true,
		type: String,
		choices: printChoices("printWrittenStyle", PRINT_WRITTEN_STYLES),
		default: PRINT_WRITTEN_STYLES[0],
	});
	// A monster's own picture under its stat block. On unless a GM turns it off (the user's call);
	// off, a stat block is the book's words alone, as Book II sets one. The print window offers it
	// only when a monster it prints has art.
	game.settings.register(SYSTEM_ID, "printMonsterArt", {
		name: "stonetop.settings.printMonsterArt.name",
		hint: "stonetop.settings.printMonsterArt.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});
	// A major arcanum's art heading its card. On unless turned off; off, a card is its words alone.
	// Anyone's, not a GM's alone as printMonsterArt is: the art is the card's own, and a player
	// prints the cards their characters hold. The print window offers it only when a card it prints
	// has art.
	game.settings.register(SYSTEM_ID, "printArcanaArt", {
		name: "stonetop.settings.printArcanaArt.name",
		hint: "stonetop.settings.printArcanaArt.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
	});

	// Snapshot of the sheets this user had open at last reload, keyed by document
	// uuid -> { left, top, width, height, minimized, tabs, editMode } (see
	// utils/window-restore.js).
	// Internal (not shown in the settings menu); rewritten continuously as windows
	// open, close, and move. Nested by world id for the reason `lastRelationshipBoard` below
	// is. Shape: { "<worldId>": { "<document uuid>": snapshot } }; a flat record from before
	// that is read as the current world's.
	game.settings.register(SYSTEM_ID, "openWindowsState", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Internal: where each relationship board's Scene was zoomed and panned to, for its first draw after
	// a reload, nested by world id as the windows are, under the same "Restore Open Windows on Reload".
	// Shape: { "<worldId>": { "<scene id>": {x, y, scale, at} } }. See scene/scene-view.js.
	game.settings.register(SYSTEM_ID, "sceneViews", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Which relationship board this client last had open, so the hotbar macro can go straight
	// there instead of asking. Internal, per client (where somebody is reading is theirs, not the
	// world's), and nested by world id because a client setting has no world in its localStorage
	// key. Shape: { "<worldId>": { entryId, pageId } }. See relmap/relmap-last.js.
	game.settings.register(SYSTEM_ID, "lastRelationshipBoard", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// How big this client last asked the writing on a relationship line to be, in board pixels, so
	// that the next line they draw is set in it. Internal, per client (a reader on a magnifier and
	// a reader at 1:1 want different answers, and neither is the map's business), and NOT nested by
	// world: it holds a number rather than an id, and how big somebody likes their type is the same
	// fact in every world. Zero means they never said. See relmap/relmap-size.js.
	game.settings.register(SYSTEM_ID, "lastCaptionSize", {
		scope: "client",
		config: false,
		type: Number,
		default: 0,
	});

	// How heavily this client wants a relationship board drawn: the arrowheads, the strokes and the
	// writing, each as a whole percentage of what the stylesheet sets. Internal, per client (how
	// much magnification one pair of eyes needs is not a fact about the map, and storing it on the
	// board would have one reader rewriting another's window), and NOT nested by world: it holds
	// three numbers rather than an id, and that need is the same in every world they open. Shape:
	// { head, line, word, name }. See relmap/relmap-weights.js.
	game.settings.register(SYSTEM_ID, "relmapWeights", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// How hard the lines pull their people together while this client has Arrange on, as a whole
	// percentage. The reader's own, like the weights: Arrange moves nothing for anybody else until
	// Kept. See relmap/relmap-forces.js.
	game.settings.register(SYSTEM_ID, "relmapForcePull", {
		scope: "client",
		config: false,
		type: Number,
		default: 100,
	});

	// Strip the decorative animations, transitions, and hover-zoom image popups
	// from Stonetop UI for users who find them distracting or are motion-sensitive.
	// Drives the `stonetop-reduce-motion` root class.
	game.settings.register(SYSTEM_ID, "reduceMotion", {
		name: "stonetop.settings.reduceMotion.name",
		hint: "stonetop.settings.reduceMotion.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: false,
		onChange: value => applyReduceMotion(value),
	});

	// Superseded by "sheetSizes" below, which remembers height as well and covers every
	// actor sheet rather than just the character. Still registered, and still READ as a
	// fallback, so a user who had a width remembered here keeps it — the value moves over
	// the first time they resize. Nothing writes to it any more.
	game.settings.register(SYSTEM_ID, "characterSheetWidths", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers each actor sheet's SIZE so it reopens as the user last left it — character,
	// steading, monster and NPC alike. Per-user (client) and per-actor: a map of actor id ->
	// {width, height}. Actor ids are unique across types, so one map serves them all.
	// Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "sheetSizes", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which collapsible crew follower sections (Inventory / Roster /
	// Group Fight) each character left expanded, so the sheet reopens in the same
	// state. Per-user (client) and per-actor: a map of actor id -> array of open
	// section ids. Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "crewSectionsOpen", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which sidebar move groups (Basic Moves / Expedition Moves) each
	// character left collapsed, so the sheet reopens in the same state. These
	// default to expanded, so we store the *collapsed* ids (absence = open).
	// Per-user (client) and per-actor: a map of actor id -> array of collapsed
	// section ids. Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "movesSectionsCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which Arcana sections (Major / Minor arcanum) each character left
	// collapsed, so the sheet reopens in the same state. These default to expanded,
	// so we store the *collapsed* ids (absence = open). Per-user (client) and
	// per-actor: a map of actor id -> array of collapsed section ids. Internal.
	game.settings.register(SYSTEM_ID, "arcanaSectionsCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which reverse-side arcanum content sections (e.g. "Consequences") each
	// character left EXPANDED. Unlike the Major / Minor sections above, these default to
	// COLLAPSED — they're long, secondary reference — so we store the *expanded* ids
	// (absence = collapsed). Per-user (client) and per-actor: a map of actor id -> array
	// of expanded section ids. Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "arcanaContentExpanded", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which individual arcanum CARDS each character left collapsed (clamped to
	// just their title bar). Like the Major / Minor sections, cards default to EXPANDED, so
	// a card id (its slug) present here means that card should reopen collapsed. Per-user
	// (client) and per-actor: a map of actor id -> array of collapsed card slugs. Internal.
	game.settings.register(SYSTEM_ID, "arcanaCardsCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which follower CARDS each character left folded down to their header
	// strip (portrait, name, HP, tags and the live vitals band — everything below it is
	// clamped away). Cards default to EXPANDED, so an id present here means that card
	// should reopen folded. Keyed "<ftype>:<slug>", which is what the card carries.
	// Per-user (client) and per-actor: a map of actor id -> array of folded card ids.
	game.settings.register(SYSTEM_ID, "followerCardsCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which gear rows each character left with their write-up UNFOLDED. A Book II
	// treasure arrives carrying the book's whole printed sidebar (data/treasure-catalog.js),
	// which is several paragraphs down a column whose other rows are one line each, so the
	// write-up folds away and the row rests at what the book prints in the margin: the name
	// and the tags beside it. Like arcanaContentExpanded above, the fold defaults SHUT, so
	// this is the EXPANDED list — an id present here means that row reopens showing its
	// write-up. Keyed by the owned Item's id, which is what the row carries. Per-user
	// (client) and per-actor: a map of actor id -> array of item ids. Internal.
	game.settings.register(SYSTEM_ID, "inventoryLoreExpanded", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers which sheet sections each actor's viewer folded shut with the heading
	// caret (the one beside the section edit pencil) — character AND steading, keyed by
	// the caret's own collapse id rather than the edit-section id, since two groups can
	// share one edit section. Sections default to expanded, so we store the *collapsed*
	// ids (absence = open). Per-user (client) and per-actor: a map of actor id -> array
	// of collapsed section ids. Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "sheetSectionsCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	// Remembers whether each character left the whole moves sidebar (Roll Modifier
	// + Basic / Expedition move lists) collapsed, so the sheet reopens the same way.
	// The sidebar defaults to expanded. Per-user (client) and per-actor: a map of
	// actor id -> boolean. Internal (not shown in the settings menu).
	game.settings.register(SYSTEM_ID, "characterSidebarCollapsed", {
		scope: "client",
		config: false,
		type: Object,
		default: {},
	});

	game.settings.register(SYSTEM_ID, "showRollStatChips", {
		name: "stonetop.settings.showRollStatChips.name",
		hint: "stonetop.settings.showRollStatChips.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
		onChange: () => _rerenderActorSheets(),
	});

	game.settings.register(SYSTEM_ID, "showMoveDescriptionsInChat", {
		name: "stonetop.settings.showMoveDescriptionsInChat.name",
		hint: "stonetop.settings.showMoveDescriptionsInChat.hint",
		scope: "client",
		config: true,
		type: Boolean,
		default: true,
		onChange: value => applyMoveDescriptionBodyClass(value),
	});

	game.settings.register(SYSTEM_ID, "hoverDescriptionsEnabled", {
		name: "stonetop.settings.hoverDescriptionsEnabled.name",
		hint: "stonetop.settings.hoverDescriptionsEnabled.hint",
		scope: "client",
		config: false,
		type: Boolean,
		default: true,
	});

	for (const key of HOVER_DESCRIPTION_SETTING_KEYS) {
		game.settings.register(SYSTEM_ID, key, {
			name: `stonetop.settings.${key}.name`,
			hint: `stonetop.settings.${key}.hint`,
			scope: "client",
			config: false,
			type: Boolean,
			default: true,
		});
	}

	game.settings.registerMenu(SYSTEM_ID, "hoverDescriptionSettings", {
		name: "stonetop.settings.hoverDescriptionSettings.name",
		label: "stonetop.settings.hoverDescriptionSettings.label",
		hint: "stonetop.settings.hoverDescriptionSettings.hint",
		icon: "fas fa-circle-info",
		type: _createHoverDescriptionSettingsApp(),
		restricted: false,
	});
}

export const HOVER_DESCRIPTION_SETTING_KEYS = [
	"hoverDescriptionsStats",
	"hoverDescriptionsBasicMoves",
	"hoverDescriptionsPlaybookMoves",
	"hoverDescriptionsTraits",
	"hoverDescriptionsGearTags",
	"hoverDescriptionsMonsterRefs",
	"hoverDescriptionsInvocations",
	"hoverDescriptionsVitals",
	"hoverDescriptionsMonsterTags",
	"hoverDescriptionsSteadingStats",
	"hoverDescriptionsValues",
	"hoverDescriptionsDebilities",
	// The two below are what make `hoverDescriptionsEnabled` a true master switch. Both
	// were previously ungated, so turning every listed toggle off still left cross-link
	// summaries hovering in journals, on sheets and in the session-zero dialogs.
	"hoverDescriptionsJournalLinks",
	"hoverDescriptionsLoreTerms",
];

/**
 * A settings SUBMENU application, from the four things that actually differ between them.
 *
 * Every one of these is the same window: 520 wide, height to content, resizable, closing on
 * submit, rendering one template under `templates/settings/` and writing what it collected. Only
 * the id, the title, the template and the two data methods are the menu's own, so only those are
 * asked for.
 *
 * The template path is built from SYSTEM_ID rather than written out. Two of these used to hard-
 * code `systems/stonetop-pwd/...` and one did not, which is exactly the kind of disagreement a
 * package rename turns into a blank window with nothing logged.
 *
 * `classes` CARRIES "stonetop", which is what dresses the window: the header bar, the content
 * background, the focus glow and `--stonetop-font-scale` are all scoped to that class on purpose.
 * `FormApplication` contributes only `["form"]` and nothing adds ours at runtime — the one
 * `classList.add("stonetop")` in the system is for actor sheets — so a menu without it opened in
 * core's dark chrome while its own form rules still applied, which reads as half-styled rather
 * than unstyled and is easy to live with without noticing. The id rides along as the second class
 * so a menu can still be reached on its own for anything particular to it.
 */
function _createSettingsMenuApp({ id, titleKey, template, getData, update }) {
	return class StonetopSettingsMenuApp extends FormApplication {
		static get defaultOptions() {
			const base = super.defaultOptions;
			return foundry.utils.mergeObject(base, {
				id,
				// SPREAD RATHER THAN LISTED, because `mergeObject` REPLACES an array where it
				// merges an object: writing the two names out would quietly drop core's own `form`
				// class, which is what its field and button layout hangs off.
				classes: [...(base.classes ?? []), "stonetop", id],
				title: game.i18n.localize(titleKey),
				template: `systems/${SYSTEM_ID}/templates/settings/${template}`,
				width: 520,
				height: "auto",
				resizable: true,
				closeOnSubmit: true,
			});
		}

		async getData() { return getData(); }

		async _updateObject(_event, formData) { return update(formData); }
	};
}

function _createHoverDescriptionSettingsApp() {
	return _createSettingsMenuApp({
		id: "stonetop-hover-description-settings",
		titleKey: "stonetop.settings.hoverDescriptionSettings.title",
		template: "hover-descriptions.hbs",
		getData: () => ({
			enabled: getSetting("hoverDescriptionsEnabled"),
			settings: HOVER_DESCRIPTION_SETTING_KEYS.map(key => ({
				key,
				name: game.i18n.localize(`stonetop.settings.${key}.name`),
				hint: game.i18n.localize(`stonetop.settings.${key}.hint`),
				enabled: getHoverDescriptionSetting(key, { ignoreMaster: true }),
			})),
		}),
		update: async (formData) => {
			await setSetting("hoverDescriptionsEnabled", !!formData.hoverDescriptionsEnabled);
			for (const key of HOVER_DESCRIPTION_SETTING_KEYS) {
				await setSetting(key, !!formData[key]);
			}
			_rerenderActorSheets();
		},
	});
}

/**
 * The three answers a poster map can give about its pins' names, as the values its select carries.
 *
 * "Follow the world setting" is the EMPTY one on purpose: it is the absence of an override, and
 * the record it decodes to is sparse, so a map that has never been switched keeps following the
 * default after the default itself changes. A dense record would have frozen whatever the default
 * happened to be on the day the menu was first saved.
 */
export const MAP_PIN_NAME_CHOICES = Object.freeze({ follow: "", always: "on", hover: "off" });

/**
 * Each choice's wire value against the label that offers it, IN MENU ORDER.
 *
 * The template renders this rather than spelling the three values out again. It used to do the
 * latter, and the encoding then lived in two places that a test had to scrape the .hbs to hold
 * together — because the failure was silent: change a value on one side only and every row
 * decodes as "follow", so opening the menu and saving it wipes every override the world holds.
 */
const MAP_PIN_NAME_OPTIONS = Object.freeze([
	[MAP_PIN_NAME_CHOICES.follow, "stonetop.settings.mapPinNameSettings.followDefault"],
	[MAP_PIN_NAME_CHOICES.always, "stonetop.settings.mapPinNameSettings.alwaysShow"],
	[MAP_PIN_NAME_CHOICES.hover, "stonetop.settings.mapPinNameSettings.hoverOnly"],
]);

/**
 * One row per poster map for the menu's template, from the stored record.
 *
 * The two explicit options are selected only by an actual override, never by the default. A
 * following map's row has to read "follow the world setting", or a GM could not tell which maps
 * they have switched from which are merely agreeing with the default today.
 */
export function mapPinNameRows(perMap = {}) {
	return POSTER_MAPS.map(map => {
		const override = perMap?.[map.slug];
		// ONE value, not three booleans that have to stay mutually exclusive by hand.
		const chosen = override === true ? MAP_PIN_NAME_CHOICES.always
			: override === false ? MAP_PIN_NAME_CHOICES.hover
				: MAP_PIN_NAME_CHOICES.follow;
		return {
			slug: map.slug,
			// The map's own shipped name, which is what its Scene is called, so a row and the
			// scene it governs are recognisably the same thing. Not localized, for the same
			// reason the Scene's name is not.
			name: map.name,
			chosen,
			options: MAP_PIN_NAME_OPTIONS.map(([value, labelKey]) => ({
				value, labelKey, selected: value === chosen,
			})),
		};
	});
}

/**
 * The record to store, from the menu's submitted form.
 *
 * Rebuilt rather than merged into what is already stored, so a map handed back to the default is
 * REMOVED. Merging would leave a stale override in place under a row now reading "follow the
 * world setting", which is the one bug this shape exists to prevent.
 *
 * Anything that is not one of the two explicit answers means "follow", which covers both the
 * empty option and a row the form did not carry at all.
 *
 * The rows are named `map.<slug>`, and BOTH shapes that name can arrive in are read. v13's
 * FormApplication hands `_updateObject` a FormDataExtended's `object`, which keys by the raw
 * field name and so stays flat; anything that dot-expands it on the way (a core change, or a
 * subclass that calls expandObject) would deliver `{map: {<slug>: ...}}` instead. Reading only
 * the flat one and being wrong would not throw and would not log: every row would decode as
 * "follow", so the next save would quietly wipe every override the world holds. Reading both
 * costs one `??`.
 */
export function mapPinNameRecord(formData = {}) {
	const perMap = {};
	for (const map of POSTER_MAPS) {
		const choice = formData?.[`map.${map.slug}`] ?? formData?.map?.[map.slug];
		if (choice === MAP_PIN_NAME_CHOICES.always) perMap[map.slug] = true;
		else if (choice === MAP_PIN_NAME_CHOICES.hover) perMap[map.slug] = false;
	}
	return perMap;
}

/**
 * The settings menu's door to the Die of Fate tables window. Core constructs the menu's `type` and
 * renders it; this hands over to the window (see the menu's registration).
 *
 * A FormApplication subclass, not a plain class: `registerMenu` throws on any type that is not a
 * FormApplication or ApplicationV2, and that throw stops `registerSettings` partway, leaving every
 * later setting unregistered (settings-registration.test.js, "every menu type"). Built in a
 * function because FormApplication does not exist when this module loads under the tests.
 */
function _createOpenFateTablesMenuApp() {
	return class OpenFateTablesWindow extends FormApplication {
		render() {
			game.stonetop?.openFateTables?.();
			return this;
		}
	};
}

/**
 * The Map Pin Names menu: the world default, then one row per poster map.
 *
 * Thin on purpose: the tristate the rows encode and decode is in mapPinNameRows/mapPinNameRecord
 * above, where it can be checked without standing up a FormApplication.
 *
 * Mirrors _createHoverDescriptionSettingsApp: same FormApplication shape, same save-and-apply
 * ending, so the two menus behave alike for a GM who has used either.
 */
function _createMapPinNameSettingsApp() {
	return _createSettingsMenuApp({
		id: "stonetop-map-pin-name-settings",
		titleKey: "stonetop.settings.mapPinNameSettings.title",
		template: "map-pin-names.hbs",
		getData: () => ({
			enabled: getAlwaysShowMapPinNames(),
			maps: mapPinNameRows(getObjectSetting("mapPinNamesByMap")),
		}),
		update: async (formData) => {
			// ONLY WHAT ACTUALLY CHANGED. `game.settings.set` broadcasts whatever it is handed,
			// identical value or not, and each of these fires `applyMapPinLabelMode` on every
			// connected client — a full walk of the notes layer setting `refreshState` on each
			// pin. Pressing Save without touching anything used to repaint every client twice;
			// changing one switch repainted for the other as well.
			const wantDefault = !!formData.alwaysShowMapPinNames;
			if (wantDefault !== getAlwaysShowMapPinNames()) {
				await setSetting("alwaysShowMapPinNames", wantDefault);
			}
			const wantMaps = mapPinNameRecord(formData);
			if (!foundry.utils.objectsEqual(wantMaps, getObjectSetting("mapPinNamesByMap"))) {
				await setSetting("mapPinNamesByMap", wantMaps);
			}
			// No repaint here: both settings are world-scoped, so core broadcasts each write and
			// fires its onChange on every connected client. Repainting from the form as well
			// would leave the saving GM doing it twice and every player once, which is the same
			// picture for more work.
		},
	});
}

const _FONT_MAP = {
	"libre-caslon":    '"Libre Caslon Text", serif',
	"im-fell-english": '"IM Fell English", serif',
	"signika":         "Signika, sans-serif",
};

/**
 * How far a run of UPPERCASE has to be pushed DOWN, per face, to sit optically centred in a box
 * that centres its EM box — published as `--st-caps-nudge` for any letterspaced small-caps pill
 * to read (the Condemned brand is the first).
 *
 * Why it cannot be one number in the stylesheet: capitals have no descenders, so their ink fills
 * only the upper part of the em box and centring that box leaves the empty descender space pooling
 * underneath. The size of that gap is `(capHeight + descent - ascent) / 2`, which is a property of
 * the FACE. Signika needs 0.073em. Libre Caslon and IM Fell English need almost nothing: their
 * @font-face overrides balance ascent and descent on the capitals, so what is left is Blink placing
 * the line on whole pixels. Caslon 0.016em (re-measured 2026-10-24 on the Dead pill with text-box
 * off, root 12-24px: -0.32px mean against -0.37px for the trimmed pill); IM Fell 0.012em (it needed
 * 0.155em before its override; caps-nudge-probe.mjs, 2026-11-11, untrimmed caps in a
 * line-box-centred pill, roots 12-24px). A constant tuned on either
 * is visibly wrong on the other, which is exactly how the brand pill came to sit high for everyone
 * on the default font while measuring perfect against the one it had been tuned against.
 *
 * CSS has no way to ask a font for its cap height that is safe to rely on yet (`1cap` gets close,
 * but centring caps also needs ascent and descent, and `text-box-trim` is newer still) — so the
 * numbers are measured per face and travel with the font that needs them.
 * Measured with condemn-tag-fonts.mjs in the verify harness; re-measure if a face is added here.
 */
const _FONT_CAPS_NUDGE = {
	"libre-caslon":    "0.016em",
	"im-fell-english": "0.012em",
	"signika":         "0.073em",
};

// The registered default for `sheetFont`. Shared with the fallback below so an
// unreadable/unrecognized value lands on the same font a fresh client gets, rather
// than a second, different "default" only the fallback path can produce.
const _DEFAULT_FONT = "signika";

export function applySheetFont(value) {
	// One resolved key for both properties, so an unrecognised setting cannot land on one font's
	// family with another font's caps nudge — which would be worse than either on its own.
	const key = _FONT_MAP[value] ? value : _DEFAULT_FONT;
	document.documentElement.style.setProperty("--font-stonetop", _FONT_MAP[key]);
	document.documentElement.style.setProperty("--st-caps-nudge", _FONT_CAPS_NUDGE[key]);
}

// A stored font scale as it is drawn: a positive number, or 1 (as drawn). The one sanitizer, so the
// CSS variable and a reader sizing text in JS (getSheetFontScale) cannot disagree on a bad value.
function _safeFontScale(value) {
	const scale = Number(value);
	return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** This reader's sheet font scale (1 = as drawn), what `--stonetop-font-scale` is set from. */
export function getSheetFontScale() {
	return _safeFontScale(_readSetting("sheetFontScale"));
}

export function applySheetFontScale(value) {
	document.documentElement.style.setProperty("--stonetop-font-scale", String(_safeFontScale(value)));
}

export function applyEditPencilRevealDelay(value) {
	const seconds = Number(value);
	const safe    = Number.isFinite(seconds) && seconds >= 0 ? seconds : 1;
	document.documentElement.style.setProperty("--st-edit-reveal-delay", `${safe}s`);
}

let _reduceMotionSetting = false;
let _osReducedMotion = null;

/**
 * Two root classes, because they promise different things.
 * - `stonetop-reduce-motion` is the setting alone. Its blanket zeroes every duration inside
 *   `.stonetop` and hides the hover-zoom popups, which only the setting's hint promises.
 * - `stonetop-less-motion` is the setting OR the OS asking. Every motion rule keys on this one class,
 *   so no rule can honour one exit and forget the other (tests/styles/reduced-motion-exits.test.js).
 * The OS query is watched once, so turning reduced motion on in the OS reaches an open table.
 */
export function applyReduceMotion(value) {
	_reduceMotionSetting = !!value;
	if (!_osReducedMotion && typeof globalThis.matchMedia === "function") {
		_osReducedMotion = globalThis.matchMedia("(prefers-reduced-motion: reduce)") ?? null;
		_osReducedMotion?.addEventListener?.("change", () => applyReduceMotion(_reduceMotionSetting));
	}
	const root = document.documentElement;
	root.classList.toggle("stonetop-reduce-motion", _reduceMotionSetting);
	root.classList.toggle("stonetop-less-motion", _reduceMotionSetting || _osReducedMotion?.matches === true);
}

/**
 * The high-contrast palette, as a class on the document ROOT.
 *
 * The root and not the sheet, because the tokens it re-points are declared on `:root` and every
 * surface a player reads inherits them from there — the sheets, our dialogs, the chat cards where
 * the dice land, the journal pages, the themed core windows. A class on a sheet would repaint the
 * sheet and leave the card reporting its roll in the greys the reader could not read.
 *
 * `.stonetop-high-contrast` on the same element `:root` matches, so the block that answers to it
 * beats the base tokens on specificity (0,2,0 against 0,1,0) with no `!important` anywhere. Scopes
 * that re-point those tokens on a DESCENDANT — the Death's Door moods, an undead character's
 * sheet — still win inside themselves, which is right: those are already light-on-black and
 * already well past AA.
 *
 * The dark palette is a second class, `.stonetop-dark`, rather than a third exclusive value of the
 * first: "dark" and "high contrast" are two independent axes, so "dark-high" turns on BOTH, and
 * everything high contrast does that is not colour (the focus ring, underlined links, heavier
 * hairlines) comes along for free. The stylesheet's `:root.stonetop-dark.stonetop-high-contrast`
 * block then re-pitches the colours for the dark page.
 *
 * Slate is a third class, `.stonetop-slate`, worn WITH `.stonetop-dark`: the same dark mode with
 * the warm tokens re-pointed cool, so everything the dark palette does still applies to it.
 *
 * "auto" is not a palette of its own. It resolves, here and on every change of Foundry's theme
 * (see watchFoundryTheme), to Lamplit or parchment.
 *
 * `value` is the PAGE (the `sheetContrast` setting) and `high` the `highContrast` checkbox, read
 * off the setting when not passed. The page values that once carried high contrast with them
 * ("dark-high" and the rest) are not read here: Ready runs splitLegacyHighContrast first.
 *
 * Fires PALETTE_HOOK when the classes actually change, for whatever paints in the palette's ink
 * outside the stylesheet's reach (utils/palette.js).
 *
 * Compared as strings against the values that mean "on", so an unreadable or retired setting
 * lands on the normal palette rather than on a half-applied one.
 */
export function applySheetContrast(value, high = getBooleanSetting("highContrast")) {
	let palette = String(value ?? "");
	if (palette === "auto") palette = foundryAppsAreDark() ? "dark" : "normal";
	const root = document.documentElement;
	const worn = () => PALETTE_CLASSES.map(name => root.classList.contains(name)).join();
	const before = worn();
	root.classList.toggle("stonetop-high-contrast", high === true);
	root.classList.toggle("stonetop-dark", palette === "dark" || palette === "slate");
	root.classList.toggle("stonetop-slate", palette === "slate");
	if (worn() !== before) globalThis.Hooks?.callAll?.(PALETTE_HOOK);
}

/** The `highContrast` checkbox, applied over whatever page the reader has picked. */
export function applyHighContrast(value) {
	let page = "";
	try { page = getSetting("sheetContrast"); } catch { /* not registered yet */ }
	applySheetContrast(page, value === true);
}

/** The page values that carried high contrast with them before it was its own checkbox. */
const _LEGACY_HIGH_CONTRAST = { "high": "normal", "dark-high": "dark", "slate-high": "slate", "auto-high": "auto" };

/**
 * Carry a page value stored with high contrast folded into it ("dark-high" and the rest) across
 * to the two settings it means now: the page, and the `highContrast` checkbox ticked. Called once
 * from Ready; a no-op for a value already split.
 *
 * ⚠ THE PAGE FIRST. Each write's onChange paints from both settings, and the checkbox's reads the
 * page back: ticked while the page still says "dark-high", it would paint the light page (no
 * "dark" in it) for a moment before the second write put the dark one back.
 */
export async function splitLegacyHighContrast() {
	const stored = String(getSetting("sheetContrast") ?? "");
	const page = _LEGACY_HIGH_CONTRAST[stored];
	if (page === undefined) return;
	await setSetting("sheetContrast", page);
	await setSetting("highContrast", true);
}

/**
 * Whether Foundry is drawing its applications dark: core's own "Applications" colour scheme
 * (Configure Settings → Core → User Interface), and, when that is left at its blank "browser
 * default", the operating system's preference, resolved the way core resolves it. What "auto"
 * follows. Reads as light before core's setting is registered.
 */
export function foundryAppsAreDark() {
	let scheme = "";
	try { scheme = game.settings.get("core", "uiConfig")?.colorScheme?.applications ?? ""; }
	catch { /* not registered yet, or no game at all */ }
	if (scheme) return scheme === "dark";
	return !!globalThis.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
}

/**
 * Re-resolve "auto" when Foundry's theme changes under it: core's setting, which fires
 * `clientSettingChanged` as "core.uiConfig", or the OS's, which core itself also listens to. Called
 * once, from Ready. A reader on any other value is left alone.
 */
export function watchFoundryTheme(hooks = globalThis.Hooks) {
	const reapply = () => {
		const value = String(getSetting("sheetContrast") ?? "");
		if (value === "auto") applySheetContrast(value);
	};
	hooks?.on("clientSettingChanged", key => { if (key === "core.uiConfig") reapply(); });
	globalThis.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", reapply);
}

/**
 * The paper grain, likewise — but keyed on the class being ABSENT from the normal case, so the
 * markup carries a class only for the reader who has turned something off.
 *
 * NB the stylesheet moves the paper COLOUR along with the grain, and has to. sheet-bg.webp is
 * opaque and near-white (mean rgb(251, 250, 250)), so it does not tint `--stonetop-bg` — it hides
 * it. Dropping the image without lifting the colour would drop the page from ~0.977 luminance to
 * the token's 0.875 and make every grey on it HARDER to read, which is the opposite of why anyone
 * reaches for this. See the `--stonetop-bg-texture` comment in stonetop.css.
 */
export function applySheetTexture(value) {
	document.documentElement.classList.toggle("stonetop-no-texture", !value);
}

// The `sheetTextureFade` default, shared with the fallback below so an unreadable value lands
// on the same fade a fresh client gets.
export const SHEET_TEXTURE_FADE_DEFAULT = 30;
// Its top, shared with the clamp below for the same reason.
export const SHEET_TEXTURE_FADE_MAX = 90;

/**
 * How far the paper grain is faded toward the page, as a percent on the document root. The image
 * is opaque, so it cannot be made translucent itself; the stylesheet lays a wash of the page
 * colour over it at this strength instead (--st-paper-veil). Clamped to the setting's own range.
 */
export function applySheetTextureFade(value) {
	const percent = Number(value);
	const safe    = Number.isFinite(percent) ? Math.min(Math.max(percent, 0), SHEET_TEXTURE_FADE_MAX) : SHEET_TEXTURE_FADE_DEFAULT;
	document.documentElement.style.setProperty("--st-paper-veil-strength", `${safe}%`);
}

/**
 * Italics off, as a class on the document ROOT -- and the one skin in this family that is
 * deliberately not scoped to our own windows.
 *
 * The class goes on when the setting is ON, the opposite way round from applySheetTexture above,
 * because here the default IS the absent class: nobody who has not asked for this should carry a
 * marker for it.
 *
 * Nothing is written inline and nothing is rewritten in the DOM. The whole of the change lives in
 * the stylesheet block keyed on this class, so turning it back off restores every slant with no
 * second pass over anything.
 */
export function applyNoItalics(value) {
	document.documentElement.classList.toggle("stonetop-no-italics", !!value);
}

// Whether the pre-roll window asks how the roll is going out (Advantage / Normal /
// Disadvantage) instead of the sticky selector on the character and steading sheets.
// The two are exclusive by design: whichever one is answering, the other is not drawn.
export function getAskRollModeEachRollSetting() {
	return getBooleanSetting("askRollModeEachRoll", false);
}

// Whether to prompt for a one-off situational modifier before a move/stat roll. Ignored
// while the mode is being asked per roll, since that window carries the stepper anyway.
export function getPromptRollModifierSetting() {
	return getBooleanSetting("promptRollModifier", false);
}

// Whether the damage window opens before a damage roll (how to roll it, plus a one-off
// modifier and extra dice). Defaults TRUE here as well as at registration, so a client that
// asks before the setting is registered — a macro firing early, a test — gets the shipped
// behaviour rather than silently losing the window.
export function getPromptDamageModifierSetting() {
	return getBooleanSetting("promptDamageModifier", true);
}

// Whether actor sheets should open in Edit mode rather than Play mode.
export function getOpenSheetsInEditMode() {
	return getBooleanSetting("openSheetsInEditMode", false);
}

/**
 * Is the Fight tab on in this world? Read once, at init (module/fight/fight-boot.js). Tolerates an
 * unregistered key, so a test that never registered settings reads it as off.
 */
export function isFightTabEnabled() {
	return getBooleanSetting("fightTab", false);
}

/**
 * Is the Tutorial switched on in this world? Defaults to no, unregistered included, and no is what
 * ships. Asked only by the doors to it: what keeps practice characters off the campaign's lists
 * (tutorial/practice.js) works either way, for a world with a practice ground still set out.
 */
export function isTutorialEnabled() {
	return getBooleanSetting("tutorialEnabled", false);
}

/**
 * Fired by the two switches below on every client when the GM flips one, with the feature's name
 * and its new value. A hook rather than an import, so this file never has to load the windows it
 * closes. See hooks/feature-switches.js.
 */
export const FEATURE_SWITCH_HOOK = "stonetopFeatureSwitched";

/**
 * Fired on every client when the route shown to the players changes, with the setting's new value.
 * A hook for the same reason as the one above: this file never loads the windows that follow it.
 * See dialogs/SharedRouteWindow.js `registerSharedRouteHooks`.
 */
export const SHARED_ROUTE_HOOK = "stonetopSharedRouteChanged";

/** Is the relationship map on in this world? Defaults to yes, unregistered included. */
export function isRelationshipMapShown() {
	return getBooleanSetting("showRelationshipMap", true);
}

/** May every player open every character's sheet? Defaults to yes, unregistered included. */
export function areCharacterSheetsShared() {
	return getBooleanSetting("characterSheetsShared", true);
}

/** The three places the GM can leave the timeline: everywhere, the steading sheet only, or off. */
const TIMELINE_REACH = Object.freeze(["all", "steading", "off"]);

/**
 * A stored `showTimeline` value as one of TIMELINE_REACH. The pre-2026-10-31 Boolean (`true`/`false`,
 * or the strings Foundry casts them to) reads as "all"/"off"; anything else unknown reads as the default.
 */
export function timelineReachOf(value) {
	const text = String(value);
	if (TIMELINE_REACH.includes(text)) return text;
	return text === "false" ? "off" : "all";
}

/** Where the GM has the timeline in this world. Defaults to "all", unregistered included. */
export function getTimelineReach() {
	return timelineReachOf(_readSetting("showTimeline"));
}

/** Is the timeline on in this world, anywhere? Defaults to yes, unregistered included. */
export function isTimelineShown() {
	return getTimelineReach() !== "off";
}

/**
 * Does this kind of sheet draw a Timeline tab for this player? Only while the GM has the timeline
 * on, on a character sheet only while it is on "all" rather than "steading", and only while this
 * player has not hidden the tab for themselves (`timelineTabShown`). Defaults to yes.
 *
 * @param {"character"|"steading"} sheetType
 */
export function isTimelineTabShown(sheetType) {
	const reach = getTimelineReach();
	if (reach === "off") return false;
	if (sheetType === "character" && reach === "steading") return false;
	return getBooleanSetting("timelineTabShown", true);
}

/**
 * Fired on every client when the GM takes the pause screen's rule cards off the table or puts them
 * back. A hook because this file never loads the overlay that follows it (it imports this one).
 */
export const PAUSE_RULES_SWITCH_HOOK = "stonetopPauseRulesSwitched";

/**
 * Does this reader see the rule cards while the game is paused? Only while the GM has not taken
 * them off the table (`pauseRulesDisabled`) and this reader has not hidden them for themselves
 * (`pauseRules`). Defaults to yes.
 */
export function isPauseRulesShown() {
	if (getBooleanSetting("pauseRulesDisabled", false)) return false;
	return getBooleanSetting("pauseRules", true);
}

/**
 * Rewrite a world's pre-2026-10-31 Boolean `showTimeline` as its TIMELINE_REACH choice, once.
 *
 * Reading needs none of this (timelineReachOf takes the old values), but the settings window's
 * dropdown matches the stored value against its choices, and "true"/"false" match none. Primary GM
 * only, since it writes a world setting; a world with nothing stored, or a choice already, is left alone.
 *
 * @returns {Promise<string|null>} the value written, or null when nothing needed writing
 */
export async function migrateTimelineReach({ game = globalThis.game } = {}) {
	if (!game?.user?.isGM || !isPrimaryGM()) return null;
	// The Setting document itself, as adoptClassicLayoutScope reads it: `get` would hand back the
	// default for a world that never stored the key, and that needs no rewrite.
	const worldStore = game.settings?.storage?.get?.("world");
	if (!worldStore) return null;
	const doc = [...worldStore].find(d => d?.key === `${SYSTEM_ID}.showTimeline`);
	if (!doc || TIMELINE_REACH.includes(doc.value)) return null;
	const reach = timelineReachOf(doc.value);
	await game.settings.set(SYSTEM_ID, "showTimeline", reach);
	return reach;
}

/**
 * The guard every way into a switched-off feature opens with: true, after a notice saying why,
 * while the GM has it off.
 *
 * @param {"relationshipMap"|"timeline"} feature
 */
export function refuseHiddenFeature(feature) {
	const relmap = feature === "relationshipMap";
	if (relmap ? isRelationshipMapShown() : isTimelineShown()) return false;
	globalThis.ui?.notifications?.info?.(localize(relmap ? "stonetop.relmap.disabled" : "stonetop.timeline.disabled"));
	return true;
}

/** Does this reader want the Fight window to open by itself when a fight starts? Defaults to yes. */
export function isFightWindowAuto() {
	return getBooleanSetting("fightWindowAuto", true);
}

/** Does a click on a token in the fight put its fight buttons round it, for this reader? Defaults to yes. */
export function isFightRingOn() {
	return getBooleanSetting("fightRing", true);
}

/** Does this world draw and sound its attacks (combat/attack-fx.js)? Defaults to yes. */
export function isAttackFxOn() {
	return getBooleanSetting("attackFx", true);
}

/** Does this world show its table moments (moments/moment-broadcast.js)? Defaults to yes. */
export function isTableMomentsOn() {
	return getBooleanSetting("tableMoments", true);
}

/** This reader's timeline layout: "horizontal" (the default) or "vertical". */
export function getTimelineOrientation() {
	const value = _readSetting("timelineOrientation");
	return value === "vertical" ? "vertical" : "horizontal";
}

/** Remember this reader's layout. Client-scoped, so it never reaches anybody else at the table. */
export function setTimelineOrientation(orientation) {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineOrientation", orientation === "vertical" ? "vertical" : "horizontal");
}

/** The kinds of timeline row this reader has hidden, as source names. */
export function getTimelineHiddenSources() {
	return getArraySetting("timelineHiddenSources").filter(s => typeof s === "string" && s);
}

/** Remember which kinds this reader has hidden. */
export function setTimelineHiddenSources(sources) {
	const clean = [...new Set((Array.isArray(sources) ? sources : []).filter(s => typeof s === "string" && s))];
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineHiddenSources", clean);
}

/** The threads this reader has hidden off the aggregate timeline, as track ids. */
export function getTimelineHiddenTracks() {
	return getArraySetting("timelineHiddenTracks").filter(s => typeof s === "string" && s);
}

/** Remember which threads this reader has hidden. */
export function setTimelineHiddenTracks(trackIds) {
	const clean = [...new Set((Array.isArray(trackIds) ? trackIds : []).filter(s => typeof s === "string" && s))];
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineHiddenTracks", clean);
}

/** Has this reader picked their own threads, or is the aggregate still on its default? */
export function getTimelineThreadsChosen() {
	return _readSetting("timelineThreadsChosen") === true;
}

/** Remember that this reader has picked their threads; the default never applies again. */
export function setTimelineThreadsChosen(chosen) {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineThreadsChosen", !!chosen);
}

/** The kinds the GM has repainted for this world, cleaned: `{kind: "#rrggbb"}`. */
export function getTimelineKindColours() {
	return normalizeKindColours(_readSetting("timelineKindColours"));
}

/** Repaint the world's kinds. World-scoped: only a GM's write is accepted. */
export function setTimelineKindColours(colours) {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineKindColours", normalizeKindColours(colours));
}

/** The world's Ages, cleaned and in order (timeline-ages.js#normalizeAges). */
export function getTimelineAges() {
	return normalizeAges(getObjectSetting("timelineAges"));
}

/**
 * Replace the world's Ages, whole: a setting's value is stored as one JSON string, so an Age left out
 * is gone. World-scoped: only a GM's write is accepted.
 */
export function setTimelineAges(ages) {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineAges", agesToStored(ages));
}

/** Where the Ages' colour walk stands: the next step to try. */
export function getTimelineAgeColourSeq() {
	const seq = Math.trunc(Number(_readSetting("timelineAgeColourSeq")));
	return Number.isFinite(seq) && seq > 0 ? seq : 0;
}

/** Move the colour walk on. Never back: a lower value than the world's is ignored. */
export function setTimelineAgeColourSeq(seq) {
	const next = Math.trunc(Number(seq));
	if (!Number.isFinite(next) || next <= getTimelineAgeColourSeq()) return null;
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineAgeColourSeq", next);
}

/** Have the book's Ages been added to this world yet (timeline/timeline-book-ages.js)? */
export function getTimelineBookAgesAdded() {
	return getBooleanSetting("timelineBookAgesAdded", false);
}

/** Mark the book's Ages added, for good. World-scoped: only a GM's write is accepted. */
export function setTimelineBookAgesAdded() {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineBookAgesAdded", true);
}

/** Does this reader see the Ages' bands? On unless they turned them off. */
export function getTimelineShowAges() {
	return getBooleanSetting("timelineShowAges", true);
}

/** Show or hide the Ages' bands for this reader. */
export function setTimelineShowAges(shown) {
	return globalThis.game?.settings?.set?.(SYSTEM_ID, "timelineShowAges", !!shown);
}

/**
 * Which sheets have a CLASSIC toggle, and what each one's setting is called.
 *
 * Spelled out rather than built from the argument: the settings suite proves every
 * registered key is read by searching the source for the quoted key, so a key assembled
 * at runtime is invisible to it and the setting fails the build as dead.
 * See tests/utils/settings-registration.test.js.
 */
export const CLASSIC_LAYOUT_KEYS = {
	character: "classicLayoutCharacter",
	steading:  "classicLayoutSteading",
	npc:       "classicLayoutNpc",
};

/**
 * The resolved master switch: is this client's sheet layout CLASSIC?
 *
 * The personal `sheetLayout` override wins whenever it names a layout; "world" (its default)
 * defers to the table's `worldSheetLayout`, which is what makes a fresh world modern and an
 * upgraded one classic on a browser that opens both. Any OTHER stored value is read as
 * "follow the world" rather than guessed at, so a value left behind by a build that kept a
 * boolean under this key resolves to the world's answer instead of pinning a layout nobody
 * chose.
 *
 * Throws if either key is unregistered; its one caller owns the try/catch. See isClassicLayout.
 */
function _classicMaster(settings) {
	const mine = settings.get(SYSTEM_ID, "sheetLayout");
	if (mine === "classic") return true;
	if (mine === "modern")  return false;
	return settings.get(SYSTEM_ID, "worldSheetLayout") === "classic";
}

/**
 * Should this sheet render the CLASSIC layout - a horizontal text tab strip with the stat
 * block / stat band / quick facts pinned above it - rather than the MODERN one, where the
 * tabs are an icon rail off the window's edge and those blocks live on a tab?
 *
 * Two switches, ANDed: the resolved master (above) and the sheet's own toggle. A modern
 * master is modern everywhere, whatever the children say.
 *
 * Answers false for an unrecognized sheet and for a game whose settings are not registered:
 * a sheet class is constructible in a unit test, and MODERN is what ships, so "modern" is
 * the right answer when there is nothing to read.
 *
 * The try/catch is what actually delivers that second promise, and `??` cannot stand in for
 * it: core's `ClientSettings#get` THROWS on a key it has no registration for rather than
 * returning undefined. `layoutClasses` is called from the static `defaultOptions` getter of all
 * three sheet classes — i.e. at construction — so any sheet built before `registerSettings()`
 * has finished (a module erroring inside its own `init` hook, a partially failed system init)
 * would otherwise throw on open instead of quietly rendering modern.
 *
 * @param {"character"|"steading"|"npc"} sheet
 * @returns {boolean}
 */
export function isClassicLayout(sheet) {
	const key = CLASSIC_LAYOUT_KEYS[sheet];
	if (!key) return false;
	const settings = globalThis.game?.settings;
	if (typeof settings?.get !== "function") return false;
	try {
		if (!_classicMaster(settings)) return false;
		return !!settings.get(SYSTEM_ID, key);
	} catch {
		return false;
	}
}

/**
 * The frame marker the conditional CSS hangs off, ready to spread into a sheet's
 * `defaultOptions.classes`. Empty in the modern layout.
 *
 * Every classic CSS rule COMPOUNDS this with the sheet's own frame classes
 * (`.stonetop-layout-classic.pbta.sheet.actor.character`), never descends from it - the
 * marker lands on the same element as those classes, not on an ancestor.
 */
export function layoutClasses(sheet) {
	return isClassicLayout(sheet) ? ["stonetop-layout-classic"] : [];
}

/**
 * Re-stamp that same marker on a rendered sheet's frame. The other half of the pair, and the
 * load-bearing one: `layoutClasses` seeds `defaultOptions` at construction, but `_replaceHTML`
 * only replaces the contents of `.window-content` and never rebuilds the frame's class list —
 * so without this, flipping the setting on an open sheet re-renders classic markup under modern
 * CSS (or the reverse) until it is closed and reopened.
 *
 * Call from `_render`, after `super._render`.
 *
 * @param {Application} app
 * @param {"character"|"steading"|"npc"} sheet
 */
export function stampLayoutClass(app, sheet) {
	app?.element?.[0]?.classList.toggle("stonetop-layout-classic", isClassicLayout(sheet));
}

/**
 * A setting read that survives being asked too early, and caches only a real answer.
 *
 * Two rules, both learned the hard way and both easy to get subtly wrong a second time, so they
 * are written once here rather than at each reader.
 *
 * READ IN A TRY. Optional chaining is not the guard this needs: `game.settings` exists long
 * before our keys are on it, and `get` THROWS for a key it has never been told about. These are
 * asked from inside a PIXI refresh pass that can run before registration (a Scene painted during
 * startup), and that throw would come out mid-pass and take the note redraw with it.
 *
 * NEVER CACHE A READ THAT HAD NOTHING TO GIVE. Before the setting is registered the read comes
 * back undefined, and caching the fallback then would freeze the shipped default over whatever
 * the world actually wants for the rest of the session. `isValid` is what tells the two apart,
 * so it must accept every real answer — an EMPTY record is one (a world where no map has been
 * switched yet), a missing one is not.
 */
const _settingCache = new Map();
function _cachedSetting(key, isValid, fallback) {
	if (_settingCache.has(key)) return _settingCache.get(key);
	const value = _readSetting(key);
	if (!isValid(value)) return fallback;
	_settingCache.set(key, value);
	return value;
}

/**
 * Do this world's map pins wear their names by default, or wait for the cursor?
 *
 * The DEFAULT, not the last word: showMapPinNamesOn below is what the drawing code asks, and a
 * poster map with an answer of its own overrides this one. Read it directly only to show or set
 * the default itself.
 *
 * TRUE when there is nothing to read: the harmless answer before registration is the shipped
 * default rather than a silently quieter map.
 */
export function getAlwaysShowMapPinNames() {
	return _cachedSetting("alwaysShowMapPinNames", v => typeof v === "boolean", true);
}

/**
 * Do the pins on THIS scene wear their names, or wait for the cursor?
 *
 * The question every map pin actually asks, and the one the drawing code should be asking:
 * a label is painted onto a scene, and which scene it is is what decides the answer.
 *
 * Narrowest answer first, three deep. This reader's own override for this very scene wins over
 * everything (the eye button beside the sidebar wrote it, and it is about their screen). Failing
 * that, if the scene is one of the five poster maps and that map has an override recorded, the
 * override wins. Otherwise the world default answers, which is also the answer for every scene
 * that is not a poster map at all.
 *
 * The local record is asked FIRST rather than last for the obvious reason and a less obvious one:
 * a reader who has just pressed the button is entitled to see it take effect on the map they are
 * looking at, whatever the GM has configured for it — and because the record is sparse, asking it
 * first costs one missing-key lookup on every scene nobody has spoken about, which is most of
 * them.
 *
 * Cached beside the default it falls back to, and dropped by the same applyMapPinLabelMode: this
 * runs once per pin per refresh pass, on every note on the canvas, so it is on the hot path of
 * something that repaints whenever the cursor moves over a pin.
 *
 * All three reads go through `_cachedSetting`, which is what keeps them safe to ask from a PIXI
 * refresh before the settings are registered: a failed read there lands on the shipped default
 * rather than painting a silently quieter map.
 */
export function showMapPinNamesOn(scene) {
	const mine = localMapPinNameOverride(scene);
	if (typeof mine === "boolean") return mine;
	const slug = posterMapSlugOf(scene);
	if (slug) {
		const override = _perMapPinNames()[slug];
		if (typeof override === "boolean") return override;
	}
	return getAlwaysShowMapPinNames();
}

/**
 * THIS reader's own answer for this scene, or undefined when they have not given one.
 *
 * Distinct from `showMapPinNamesOn` and both are needed: that one says what to paint, this one
 * says whether the reader has overruled the world — which is what lets the button offer to hand
 * the scene back, and lets it say so in its tooltip. Collapsing the two would make "following the
 * GM, who says show" and "I said show" indistinguishable.
 */
export function localMapPinNameOverride(scene) {
	const sceneId = scene?.id;
	if (!sceneId) return undefined;
	const mine = _localMapPinNames()[sceneId];
	return typeof mine === "boolean" ? mine : undefined;
}

/** The empty answer, shared. This runs once per pin per canvas refresh and a world with no local
 *  overrides at all - the common case - would otherwise mint a throwaway object for every note. */
const _NO_LOCAL_PIN_NAMES = Object.freeze({});

/** This world's slice of the local record, cached, and tolerant of every shape but the right one. */
function _localMapPinNames() {
	const all = _cachedSetting(
		"mapPinNamesLocal",
		v => !!v && typeof v === "object" && !Array.isArray(v),
		{},
	);
	const mine = all[worldKey()];
	return !!mine && typeof mine === "object" && !Array.isArray(mine) ? mine : _NO_LOCAL_PIN_NAMES;
}

/**
 * Record (or clear) this reader's own answer for one scene, and repaint.
 *
 * `null` CLEARS rather than storing a third value: the record is sparse, and absent is what means
 * "follow whatever the GM configured". Storing a null would make an override that reads as no
 * override to `localMapPinNameOverride` and yet keeps the scene listed forever.
 *
 * Written back through the whole blob because that is the only shape a setting has — the nesting
 * under `worldKey()` is ours, so the other worlds' slices have to be carried through by hand.
 * No repaint here: this is a client setting, so core fires its onChange from the write above,
 * and that is `applyMapPinLabelMode`.
 */
export async function setLocalMapPinNames(scene, value) {
	const sceneId = scene?.id;
	if (!sceneId) return;
	const world = worldKey();
	// Copied a level at a time rather than deep-cloned: only this world's slice is edited, and
	// the other worlds' slices are carried through by reference because nothing here mutates them.
	const all = { ...getObjectSetting("mapPinNamesLocal") };
	const mine = { ...(all[world] ?? {}) };
	if (value === null) delete mine[sceneId];
	else mine[sceneId] = !!value;
	// An emptied slice is dropped rather than left as `{}`, so a reader who turns every override
	// back off leaves the same record they started with instead of a husk per world.
	if (Object.keys(mine).length) all[world] = mine;
	else delete all[world];
	await setSetting("mapPinNamesLocal", all);
}

/**
 * Flip what this reader sees on one scene, and return what they now see.
 *
 * Flips the EFFECTIVE answer, not a stored boolean — which is why it reads `showMapPinNamesOn`
 * rather than the override. On a map the GM has set to hover-only, an override of "false" would
 * already be the picture on screen, so a button that toggled the stored value would have to be
 * pressed twice to do anything the first time. Flipping what is actually painted means one press
 * always changes the map.
 *
 * ⚠ AND `showing` IS HOW THE CALLER SAYS WHAT IS PAINTED, because this setting is not the whole
 * answer: a site pin wears its name whatever the setting says and stops only on an override of
 * false (hooks/StonetopNoteLabels.js#mapPinNameShown). On a scene carrying only site pins the names
 * are up while this reads false, so left to itself the first press would write `true` and change
 * nothing — the exact dead control the exemption was written to avoid. The eye passes what it can
 * see; the default is for a caller with no notes in front of it.
 */
export async function toggleLocalMapPinNames(scene, { showing = null } = {}) {
	const next = !(showing ?? showMapPinNamesOn(scene));
	await setLocalMapPinNames(scene, next);
	return next;
}

/** The stored per-map record, cached, and never cached from a read that had nothing to give. */
function _perMapPinNames() {
	return _cachedSetting(
		"mapPinNamesByMap",
		v => !!v && typeof v === "object" && !Array.isArray(v),
		{},
	);
}

/**
 * Push the label setting onto the notes already drawn, so flipping it takes effect on the map the
 * GM is looking at rather than on their next reload.
 *
 * `refreshState` is the narrowest flag that does it: core recomputes tooltip visibility from the
 * cursor in Note#_refreshState, and our wrapper rides that same pass, so one flag both turns the
 * labels on and hands them back to core when the switch goes off.
 *
 * Registered as the `onChange` of BOTH settings behind the decision, the world default and the
 * per-map overrides, which is what makes it the right place to drop the cached answers: every
 * change to either comes through here, and nothing else can change them.
 */
export function applyMapPinLabelMode() {
	_settingCache.clear();
	for (const note of globalThis.canvas?.notes?.placeables ?? []) {
		if (note?.renderFlags?.set) note.renderFlags.set({ refreshState: true });
		else note?.refresh?.();
	}
}

export function getSetting(key) {
	return game.settings.get(SYSTEM_ID, key);
}

/**
 * Any setting's stored value, or `undefined` when there is nothing to read: no `game` yet, or a
 * key this world never registered (core's `ClientSettings#get` THROWS on one rather than
 * returning undefined, so `?.` and `??` alone do not cover it). The raw read under the getters
 * here that shape their own value, each of which then answers with its own default.
 */
function _readSetting(key) {
	try {
		return globalThis.game?.settings?.get?.(SYSTEM_ID, key);
	} catch (_) {
		return undefined;
	}
}

/**
 * A plain-object setting, read tolerantly: `{}` rather than a throw when the key is not
 * registered in this world (an older build, or a unit test that never called registerSettings),
 * and `{}` rather than a surprise when the stored value is a scalar or an array.
 *
 * The broadcast art indexes (`treasureArt`, `peopleArt`, `peoplePortraitArt`) are all read this
 * way, from several unrelated consumers — the People gallery, the portrait re-point pass — each
 * of which had grown its own copy of this try/catch and its own shape guard.
 */
export function getObjectSetting(key) {
	const value = _readSetting(key);
	return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

/** A list setting, read with the same tolerance getObjectSetting reads an object one with. */
export function getArraySetting(key) {
	const value = _readSetting(key);
	return Array.isArray(value) ? value : [];
}

/**
 * A boolean setting, read tolerantly: `fallback` rather than a throw when the key is not
 * registered in this world, and `fallback` rather than a surprise when the stored value is not a
 * boolean.
 *
 * The same argument `getObjectSetting` makes above, for the other shape. It matters most for a
 * setting read while BUILDING something rather than while handling a click: a chat card is
 * composed in a unit test that never called registerSettings, and in a world one build behind the
 * one that added the key, and neither should lose the card to a thrown setting lookup.
 */
export function getBooleanSetting(key, fallback = false) {
	const value = _readSetting(key);
	return typeof value === "boolean" ? value : fallback;
}

/** A choice setting, read with the same tolerance: its stored value when `values` holds it, else `values[0]`. */
export function getChoiceSetting(key, values) {
	const value = _readSetting(key);
	return values.includes(value) ? value : values[0];
}

/**
 * The key a world-keyed setting stores its records under.
 *
 * Client settings live in browser localStorage under `namespace.key` alone, with no world in
 * the path — so any client-scoped "have they seen this yet?" flag leaks across every world
 * opened in the same browser unless it nests its records by world itself. Two settings do
 * exactly that (`walkthroughResume`, `settingOverviewShown`), and they have to agree on what
 * the key IS, so it is defined once here.
 */
export function worldKey() {
	return globalThis.game?.world?.id ?? "";
}

// ── Setting Overview once-gate (per client, per world) ─────────────────────────
// Stored world-keyed so seeing the Overview in one world can't suppress it in the
// next (see the registration above).

function _settingOverviewStore() {
	return _readSetting("settingOverviewShown");
}

/** The stored world map, or null when the value is absent or still the legacy shape. */
function _settingOverviewMap(stored) {
	return stored?.constructor === Object ? stored : null;
}

/**
 * Is `stored` the pre-world-keying value — a bare `true` that applied to every world?
 *
 * Not simply `stored === true`. The setting is now declared `type: Object`, and Foundry
 * casts a stored value to its declared type by CONSTRUCTING it (Setting#_castType falls
 * through to `new Object(value)` for any non-primitive type), so a legacy boolean comes
 * back as a Boolean WRAPPER object, not a boolean. It answers to valueOf() either way.
 */
function _settingOverviewLegacyShown(stored) {
	if (stored === null || stored === undefined) return false;
	if (_settingOverviewMap(stored)) return false;
	return !!stored.valueOf?.();
}

/** Has this client already been shown the Overview in THIS world? */
export function getSettingOverviewShown() {
	const stored = _settingOverviewStore();
	// A legacy value still answers for every world until the migration below has run, so
	// an upgrade mid-session can't re-pop the Overview on the very next load.
	if (_settingOverviewLegacyShown(stored)) return true;
	return !!_settingOverviewMap(stored)?.[worldKey()];
}

export function markSettingOverviewShown() {
	const map = { ..._settingOverviewMap(_settingOverviewStore()) };
	map[worldKey()] = true;
	return setSetting("settingOverviewShown", map);
}

/**
 * One-time migration of the pre-world-keying flat shape. It carried no world attribution,
 * so — as with migrateFlatWalkthroughResume — attribute it to the world this browser is in
 * now, which is where it was most likely written. Every OTHER world then correctly
 * re-offers the Overview once, which is the whole point of the fix. Idempotent: after it
 * runs the value is a world map and this is a no-op.
 */
export function migrateFlatSettingOverviewShown() {
	if (!_settingOverviewLegacyShown(_settingOverviewStore())) return;
	return markSettingOverviewShown();
}

/**
 * The three per-sheet layout boxes, which shipped CLIENT-scoped and are now WORLD-scoped
 * (see their registration above for why they had to move).
 */
export const CLASSIC_LAYOUT_SETTINGS = Object.freeze([
	"classicLayoutCharacter",
	"classicLayoutSteading",
	"classicLayoutNpc",
]);

// The registered default for all three. Only a stored value that DISAGREES with it is worth
// carrying over — agreeing with the default is exactly what an absent world setting already
// means, and writing it would create a Setting document that says nothing.
const _CLASSIC_LAYOUT_DEFAULT = true;

/**
 * Which of the three still need their old client value carried into the world scope.
 *
 * Pure — takes the storage and the set of world Setting keys that already exist, returns
 * `[{key, value}]` — so the rule can be tested without a Foundry world.
 *
 * Two things it must never do:
 *  - OVERWRITE. A world Setting document for the key means the GM has already answered under
 *    the new scope; the localStorage entry beside it is a fossil.
 *  - GUESS. Only the two exact JSON booleans a Boolean client setting can hold are acted on.
 */
export function planClassicLayoutAdoption({ storage, worldKeys, systemId = SYSTEM_ID, keys = CLASSIC_LAYOUT_SETTINGS } = {}) {
	if (!storage) return [];
	const already = worldKeys instanceof Set ? worldKeys : new Set(worldKeys ?? []);
	const plan = [];
	for (const key of keys) {
		const storedKey = `${systemId}.${key}`;
		if (already.has(storedKey)) continue;
		const raw = storage.getItem?.(storedKey);
		if (raw !== "true" && raw !== "false") continue;
		const value = raw === "true";
		if (value === _CLASSIC_LAYOUT_DEFAULT) continue;
		plan.push({ key, value });
	}
	return plan;
}

/**
 * Carry a GM's pre-move choice for the three layout boxes into the world scope, once.
 *
 * A world-scoped setting never reads localStorage, so without this a GM who had unticked
 * "Classic Layout: Character Sheets" to run the modern sheet got the registered default `true`
 * back on the upgrade, and every sheet in the world silently reverted to classic. The old value
 * is still sitting in their browser under the same `<namespace>.<key>` string, unread.
 *
 * GM-only but deliberately NOT primary-GM-only: the value lives in whichever GM's BROWSER it was
 * set from, so gating it to the elected primary would throw the choice away whenever that is not
 * the GM who made it. Two GMs adopting at once write the same key; the no-overwrite rule above
 * makes that idempotent, and a genuine disagreement between two browsers has no better answer
 * than last-write-wins.
 *
 * `copy-settings.js` does not cover this: that migration re-namespaces settings for the system-id
 * rename, and a change of SCOPE moves the value between two different stores entirely.
 */
export async function adoptClassicLayoutScope({ game = globalThis.game, storage = globalThis.localStorage } = {}) {
	if (!game?.user?.isGM) return { adopted: 0 };
	// The Setting documents themselves — ClientSettings has no API for "is this key stored?",
	// and `get` would hand back the registered default without saying it was a default. Nothing
	// to read means nothing can be told apart, and guessing would clobber a real choice.
	const worldStore = game.settings?.storage?.get?.("world");
	if (!worldStore) return { adopted: 0 };
	const plan = planClassicLayoutAdoption({ storage, worldKeys: new Set([...worldStore].map(doc => doc?.key)) });
	// Written through the same `game` the plan was read from, rather than the module-level
	// `setSetting`, so the read and the write can never end up talking to different worlds.
	for (const { key, value } of plan) await game.settings.set(SYSTEM_ID, key, value);
	return { adopted: plan.length };
}

/** A positive, whole pixel count, or null for anything that isn't one. */
function _px(v) {
	const n = Math.round(Number(v));
	return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Last-used size for a given actor sheet as `{width, height}`, either of which may be null
 * if nothing usable is stored. Never returns null itself, so callers can destructure.
 *
 * Falls back to the retired "characterSheetWidths" map for the width, so upgrading doesn't
 * throw away a width the user had already established. Height has no legacy source — a
 * sheet that only ever stored a width reopens at its default height, once. That map only
 * ever held characters; other actor types simply never match it.
 */
export function getSheetSize(actorId) {
	if (!actorId) return { width: null, height: null };
	const size = getObjectSetting("sheetSizes")[actorId];
	const legacy = getObjectSetting("characterSheetWidths")[actorId];
	return {
		width: _px(size?.width) ?? _px(legacy),
		height: _px(size?.height),
	};
}

/**
 * Store an actor sheet's size. Each dimension is validated and kept independently, so a
 * caller that only knows one of them (or whose window is mid-animation and reports a junk
 * value for the other) can't wipe the good one.
 */
export function setSheetSize(actorId, { width, height } = {}) {
	if (!actorId) return;
	const w = _px(width), h = _px(height);
	if (w === null && h === null) return;

	const current = getSheetSize(actorId);
	const next = { width: w ?? current.width, height: h ?? current.height };
	// Avoid redundant writes: settings.set round-trips through the server for the
	// client store and this is called off a debounce on every resize frame.
	if (next.width === current.width && next.height === current.height) return;

	const map = getObjectSetting("sheetSizes");
	return game.settings.set(SYSTEM_ID, "sheetSizes", { ...map, [actorId]: next });
}

// Per-actor, per-user list of collapsible section ids (sorted, de-duped), or []
// if nothing stored yet. Shared by the crew follower sections and the sidebar
// move groups, which differ only in the setting key they persist under.
function getSectionList(key, actorId) {
	if (!actorId) return [];
	const arr = getObjectSetting(key)[actorId];
	return Array.isArray(arr) ? arr : [];
}

function setSectionList(key, actorId, sections) {
	if (!actorId) return;
	const next = Array.from(new Set(sections ?? [])).sort();
	const map  = getObjectSetting(key);
	const prev = Array.isArray(map[actorId]) ? [...map[actorId]].sort() : [];
	if (next.join("|") === prev.join("|")) return; // avoid redundant writes
	return game.settings.set(SYSTEM_ID, key, { ...map, [actorId]: next });
}

// The collapsible crew follower sections a character left expanded.
export function getCrewSectionsOpen(actorId) {
	return getSectionList("crewSectionsOpen", actorId);
}

export function setCrewSectionsOpen(actorId, sections) {
	return setSectionList("crewSectionsOpen", actorId, sections);
}

// The sidebar move groups a character left collapsed. Move groups default to
// expanded, so an id present here means that group should reopen collapsed.
export function getMovesSectionsCollapsed(actorId) {
	return getSectionList("movesSectionsCollapsed", actorId);
}

export function setMovesSectionsCollapsed(actorId, sections) {
	return setSectionList("movesSectionsCollapsed", actorId, sections);
}

// The Arcana sections (Major / Minor) a character left collapsed. They default to
// expanded, so an id present here means that section should reopen collapsed.
export function getArcanaSectionsCollapsed(actorId) {
	return getSectionList("arcanaSectionsCollapsed", actorId);
}

export function setArcanaSectionsCollapsed(actorId, sections) {
	return setSectionList("arcanaSectionsCollapsed", actorId, sections);
}

// The reverse-side arcanum content sections (e.g. Consequences) a character left
// expanded. These default to collapsed, so an id present here means that section
// should reopen expanded.
export function getArcanaContentExpanded(actorId) {
	return getSectionList("arcanaContentExpanded", actorId);
}

export function setArcanaContentExpanded(actorId, sections) {
	return setSectionList("arcanaContentExpanded", actorId, sections);
}

// The individual arcanum cards a character left collapsed (clamped to their title
// bar). They default to expanded, so a card slug present here means that card should
// reopen collapsed.
export function getArcanaCardsCollapsed(actorId) {
	return getSectionList("arcanaCardsCollapsed", actorId);
}

export function setArcanaCardsCollapsed(actorId, slugs) {
	return setSectionList("arcanaCardsCollapsed", actorId, slugs);
}

// The follower cards this user folded down to their header strip. Cards default to
// expanded, so an id ("<ftype>:<slug>") present here means that card reopens folded.
export function getFollowerCardsCollapsed(actorId) {
	return getSectionList("followerCardsCollapsed", actorId);
}

export function setFollowerCardsCollapsed(actorId, cardIds) {
	return setSectionList("followerCardsCollapsed", actorId, cardIds);
}

// The gear rows whose artifact / treasure write-up this user left unfolded. Write-ups
// default to folded away, so an owned Item id present here means that row reopens with
// its write-up showing.
export function getInventoryLoreExpanded(actorId) {
	return getSectionList("inventoryLoreExpanded", actorId);
}

export function setInventoryLoreExpanded(actorId, itemIds) {
	return setSectionList("inventoryLoreExpanded", actorId, itemIds);
}

// The sheet sections (character and steading alike) this user folded shut with the
// heading caret. They default to expanded, so an id present here means that section
// should reopen collapsed.
export function getSheetSectionsCollapsed(actorId) {
	return getSectionList("sheetSectionsCollapsed", actorId);
}

export function setSheetSectionsCollapsed(actorId, sections) {
	return setSectionList("sheetSectionsCollapsed", actorId, sections);
}

// Whether a character left the whole moves sidebar collapsed (defaults to false /
// expanded). Per-actor, per-user.
export function getSidebarCollapsed(actorId) {
	if (!actorId) return false;
	return !!getObjectSetting("characterSidebarCollapsed")[actorId];
}

export function setSidebarCollapsed(actorId, collapsed) {
	if (!actorId) return;
	const next = !!collapsed;
	const map  = getObjectSetting("characterSidebarCollapsed");
	if (next === !!map[actorId]) return; // avoid redundant writes
	return game.settings.set(SYSTEM_ID, "characterSidebarCollapsed", { ...map, [actorId]: next });
}

// Both default ON, unregistered included: a tooltip built before registration (or in a test)
// shows, which is what ships.
export function getHoverDescriptionSetting(key, { ignoreMaster = false } = {}) {
	const masterEnabled = ignoreMaster || getBooleanSetting("hoverDescriptionsEnabled", true);
	return masterEnabled && getBooleanSetting(key, true);
}

export function getRollStatChipsSetting() {
	return getBooleanSetting("showRollStatChips", true);
}

export function applyMoveDescriptionBodyClass(show) {
	document.body.classList.toggle("stonetop-hide-roll-descriptions", !show);
}

export function setSetting(key, value) {
	return game.settings.set(SYSTEM_ID, key, value);
}

/**
 * Write a setting whose FAILURE IS NOT WORTH TELLING ANYONE ABOUT -- the per-client "remember what
 * this reader was doing" records (relmap/relmap-last.js, relmap/relmap-size.js).
 *
 * Those writes are a convenience laid over something that has already worked: a board that opened,
 * a line that was drawn. Losing the record costs the reader one re-pick and nothing else, so it
 * goes to the console and never to `ui.notifications`.
 *
 * BOTH WAYS IT CAN FAIL are caught, because `game.settings.set` can throw synchronously (no such
 * setting, no world yet) as well as reject. A caller that handled only the promise would take the
 * whole gesture down with it on the one path that does not return one.
 *
 * @param {string} key  The setting to write.
 * @param {*} value  What to write.
 * @param {string} message  The console line, already prefixed by the caller's own subject.
 * @returns {Promise|null} The write in flight, or null when it failed on the spot.
 */
export function setSettingQuietly(key, value, message) {
	try {
		return Promise.resolve(setSetting(key, value)).catch(err => console.error(message, err));
	} catch (err) {
		console.error(message, err);
		return null;
	}
}

/**
 * Write a setting that MAY be world-scoped, from a place a non-GM could reach.
 *
 * Only a GM may write a world setting: core rejects a player-side call outright rather than
 * quietly no-opping, so every dialog that persists GM-prep answers had grown its own
 * `if (!game.user?.isGM) return` beside its own `setSetting`. Four copies of one rule is four
 * places for the fifth caller not to look — and forgetting it does not degrade, it throws.
 *
 * The scope is read off the registration rather than assumed, so this is safe to use for any
 * key: a client-scoped one is written normally whoever is asking.
 *
 * Silent by design. These are autosave paths on prep tools a player has no business writing;
 * the console line is for whoever is debugging why a write did not land.
 */
export function setWorldSetting(key, value) {
	const scope = globalThis.game?.settings?.settings?.get?.(`stonetop-pwd.${key}`)?.scope;
	if (scope === "world" && !globalThis.game?.user?.isGM) {
		console.debug(`Stonetop | skipped world-setting write to "${key}": not a GM.`);
		return Promise.resolve();
	}
	return setSetting(key, value);
}

function _rerenderActorSheets() {
	for (const app of Object.values(globalThis.ui?.windows ?? {})) {
		// A sheet, or a character's own window (Death's Door, Level Up), which keeps its character as
		// `_character` and reads what Burn Brightly costs as it draws.
		if (app?.actor || app?._character) app.render(false);
	}
}
