import { registerSettings, getSetting, applyMoveDescriptionBodyClass, isTutorialEnabled, FEATURE_SWITCH_HOOK } from "./module/settings.js";
import { createStonetopActorClass } from "./module/actors/StonetopActor.js";
import { createStonetopItemClass } from "./module/item/StonetopItem.js";
import { createStonetopArcanumSheetClass } from "./module/item/StonetopArcanumSheet.js";
import { createStonetopCharacterSheetClass } from "./module/actors/character/StonetopCharacterSheet.js";
import { createStonetopSteadingSheetClass } from "./module/actors/steading/StonetopSteadingSheet.js";
import { createStonetopMonsterSheetClass } from "./module/actors/monster/StonetopMonsterSheet.js";
import { createStonetopNpcSheetClass } from "./module/actors/npc/StonetopNpcSheet.js";
import { createStonetopGmToolkitSheetClass } from "./module/actors/gmtoolkit/StonetopGmToolkitSheet.js";
import { createStonetopSettlementSheetClass } from "./module/actors/settlement/StonetopSettlementSheet.js";
import { BestiaryPageModel } from "./module/journal/BestiaryPageModel.js";
import { LocationPageModel } from "./module/journal/LocationPageModel.js";
import { CharacterModel } from "./module/data-models/CharacterModel.js";
import { SteadingModel } from "./module/data-models/SteadingModel.js";
import { MonsterModel } from "./module/data-models/MonsterModel.js";
import { NpcModel } from "./module/data-models/NpcModel.js";
import { GmToolkitModel } from "./module/data-models/GmToolkitModel.js";
import { SettlementModel } from "./module/data-models/SettlementModel.js";
import { MoveModel } from "./module/data-models/MoveModel.js";
import { PlaybookModel } from "./module/data-models/PlaybookModel.js";
import { NpcMoveModel } from "./module/data-models/NpcMoveModel.js";
import { MonsterMoveModel } from "./module/data-models/MonsterMoveModel.js";
import { createStonetopBestiaryPageSheetClass } from "./module/journal/StonetopBestiaryPageSheet.js";
import { createStonetopLocationPageSheetClass } from "./module/journal/StonetopLocationPageSheet.js";
import { ThreatPageModel } from "./module/journal/ThreatPageModel.js";
import { createStonetopThreatPageSheetClass } from "./module/journal/StonetopThreatPageSheet.js";
import { HazardPageModel } from "./module/journal/HazardPageModel.js";
import { createStonetopHazardPageSheetClass } from "./module/journal/StonetopHazardPageSheet.js";
import { SitePageModel } from "./module/journal/SitePageModel.js";
import { createStonetopSitePageSheetClass } from "./module/journal/StonetopSitePageSheet.js";
import { TimelinePageModel } from "./module/journal/TimelinePageModel.js";
import { createStonetopTimelinePageSheetClass } from "./module/journal/StonetopTimelinePageSheet.js";
import { createRelationshipMapEntrySheetClass } from "./module/journal/RelationshipMapEntrySheet.js";
import { RELMAP_SHEET_CLASS } from "./module/relmap/relmap-doc.js";
import { RELMAP_LAYER, createRelmapCanvasLayer, installSceneBoardHooks } from "./module/scene/RelmapCanvasLayer.js";
import { installSceneViewRestore } from "./module/scene/scene-view.js";
import { clearArea } from "./module/scene/scene-bars.js";
import { RELMAP_WEIGHT_SETTING } from "./module/relmap/relmap-weights.js";
import { ThreatBoard } from "./module/threats/threat-board.js";
import { onReady, _reconcileSharedCharacterSheets } from "./module/hooks/Ready.js";
import { CHARACTER_SHEETS_SHARED_HOOK } from "./module/actors/character/shared-sheets.js";
import { registerPrecompiledTemplates } from "./module/utils/templates.js";
import { loadTemplates, stampCardTime, syncServerClock, watchServerClock } from "./module/utils/foundry-compat.js";
import { handleImportedJournalArt, ART_INDEX_SETTINGS } from "./module/book2-art/reapply.js";
import { clearArtBrowseCache, ART_BROWSE_INPUTS } from "./module/book2-art/browse.js";
import { onRenderActorSheet } from "./module/hooks/RenderActorSheet.js";
import { onHotbarDrop } from "./module/hooks/HotbarDrop.js";
import { onDropPlaceOfInterest } from "./module/hooks/PlaceOfInterestDrop.js";
import { onDropFollower, linkFollowerTokenOnCreate } from "./module/hooks/FollowerDrop.js";
import { onDropGroupMember, onTokenGroupMember, onUpdateActorGroupMember } from "./module/actors/character/group-member-actors.js";
import { onPreUpdateActorDeathsDoor, onUpdateActorDeathsDoorAutoOpen, onUpdateActorDeathsDoorCard, onUpdateActorDeathsDoorRaised, wireDyingPrompt } from "./module/hooks/DeathsDoorPrompt.js";
import { onUpdateActorUnstoppable } from "./module/actors/character/unstoppable.js";
import { installBattleJoyOnHurt, installBattleJoyEnd, wireBattleJoyResult } from "./module/combat/battle-joy-offer.js";
import { wireInvokeConsequences, wireWielderInvoke, holyRelicOffers, settleHolyRelic, invokeActionRow, TEN_PLUS_FLAG } from "./module/actors/character/invoke-consequences.js";
import { wireOptionDebility } from "./module/actors/character/option-debility.js";
import { wireCensureEnraged } from "./module/actors/character/censure-enraged.js";
import { wireLoyalToTheEnd } from "./module/actors/character/companion-bond.js";
import { wireFollowerDeathsDoor } from "./module/actors/character/follower-deaths-door.js";
import { wireFollowerOrderDamage, reconcileOrderedClashCounter } from "./module/fight/follower-order-attack.js";
import { wireFollowerBalkCard, registerFollowerBalkHooks } from "./module/gm-toolkit/follower-balk.js";
import { FOLLOWER_LOYALTY_QUERY, handleFollowerLoyaltyQuery } from "./module/actors/character/follower-bond.js";
import { FOLLOWER_HANDOFF_QUERY, handleFollowerHandoffQuery } from "./module/actors/character/follower-handoff.js";
import { wireImproviseCard, wireMarkConsequenceCard } from "./module/actors/character/arcana-seeker-moves.js";
import { identifyArcanumAtTier } from "./module/actors/character/arcana-identify.js";
import { wireSendBackCard } from "./module/actors/character/send-them-back.js";
import { wirePouchCards } from "./module/actors/character/sacred-pouch.js";
import { wireInvocationEffects, BATH_QUERY, handleBathQuery } from "./module/actors/character/invocation-apply.js";
import { installBattleHolds } from "./module/combat/battle-holds.js";
import { installSituationalAwareness } from "./module/combat/situational-awareness.js";
import { hideAttackFxForReducedMotion } from "./module/combat/attack-fx.js";
import { deathDripStamp, markDeathDrip } from "./module/hooks/DeathChatDrip.js";
import { installOutOfTheFight } from "./module/fight/out-of-the-fight.js";
import { registerTimelineWatch } from "./module/timeline/timeline-watch.js";
import { onPreCreateThreatNote } from "./module/hooks/ThreatNotePins.js";
import { onUpdateSiteNote } from "./module/sites/site-scene-pins.js";
import { onDrawStonetopNote } from "./module/hooks/StonetopNoteLabels.js";
import { installMapPinNameToggle } from "./module/hooks/MapPinNameToggle.js";
import { registerMapBrightness } from "./module/hooks/map-brightness.js";
import { installTimeBanner } from "./module/seasons/time-banner.js";
import { installLoveLetterNotice } from "./module/actors/character/love-letter-notice.js";
import { syncLoveLetterOutcome, backfillLoveLetterOutcomes } from "./module/actors/character/love-letter-outcome.js";
import { primeArcanaRules } from "./module/actors/character/repositories/FoundryArcanaRepository.js";
import { registerExpeditionRouteHooks } from "./module/hooks/ExpeditionRouteOverlay.js";
import { bumpEncounterNotesGeneration } from "./module/actors/gmtoolkit/gm-encounters-tab.js";
import { gmToolkitActors } from "./module/actors/gmtoolkit/gm-toolkit-actor.js";
import { invalidateMonsterRefIndex } from "./module/bestiary/monster-ref-index.js";
import { ensureLocationSummaryIndex, applyTooltipsThenRestrict } from "./module/locations/location-tooltips.js";
import { hideBrokenJournalArt } from "./module/journal/hide-broken-art.js";
import { addJournalShareButton } from "./module/journal/share-journal.js";
import { patchJournalImagePopoutTitles } from "./module/journal/journal-image-titles.js";
import { patchCoreConfirms } from "./module/hooks/core-confirms.js";
import { registerPauseRules } from "./module/pause-rules/pause-overlay.js";
import { registerBookBroadcast } from "./module/books/book-broadcast.js";
import { registerEndOfSessionBroadcast } from "./module/dialogs/end-of-session-broadcast.js";
import { registerMomentBroadcast } from "./module/moments/moment-broadcast.js";
import { onRenderCompendiumItemIcons } from "./module/hooks/CompendiumItemIcons.js";
import { decoratePortraitRow, onUpdateActorPortraitFrame } from "./module/hooks/ActorDirectoryPortraits.js";
import { decorateNameRow, onUpdateActorPlaybookName } from "./module/hooks/ActorDirectoryNames.js";
import { decorateActorDirectoryRows } from "./module/hooks/actor-directory-rows.js";
import { hideRelationshipMapRows } from "./module/hooks/journal-directory-maps.js";
import { hideTimelineJournalRow, onFeatureSwitched, syncOpenMapButton } from "./module/hooks/feature-switches.js";
import { onUpdateCondemned } from "./module/hooks/CondemnedTag.js";
import { characterFullName } from "./module/utils/playbook-actors.js";
import { registerStonetopSingletonHooks } from "./module/hooks/StonetopSingleton.js";
import { info } from "./module/utils/logger.js";
import { boldMissText } from "./module/utils/strings.js";
import { moveBodyHtml, remarkRolledTier } from "./module/utils/move-tiers.js";
import { hbsTruthy } from "./module/utils/hbs-truthy.js";
import { resourceCheckGroups, resourceCheckItems } from "./module/utils/resource-checks.js";
import { rollSeasonsCard, sign, markMissXpByChoice, reconcileMissXp, pbtaDiceFormula, seasonsRollTable, seasonsRollPicks, syncCountedNotePill, wireDescToggle } from "./module/utils/roll-engine.js";
import { countedResult, rolledRecord, cardCountedTier, cardTierNow } from "./module/utils/counted-tier.js";
import { burnBrightlyAffordable, burnBrightlyTooltipKey } from "./module/actors/character/burn-brightly.js";
import { xpRules } from "./module/utils/xp.js";
import { wireImpetuousYouth, giveItAll, GIVE_IT_ALL_ACTION, HURT_DAMAGE, IMPETUOUS_YOUTH } from "./module/actors/character/impetuous-youth.js";
import { isZeroHpMoveCard } from "./module/actors/character/deaths-door.js";
import { registerRollRewrite } from "./module/utils/roll-rewrite.js";
import { ROLL_CARD_QUERY, handleRollCardQuery, pressRollCard, registerRollCardAction, writeCardRoll } from "./module/utils/roll-card-writer.js";
import { inCardTurn } from "./module/utils/card-queue.js";
import { formatOutcomeDetail, escHtml, stripHtmlToText } from "./module/utils/strings.js";
import { moveChatCard, canRewriteCard, canUserWriteCard, rolledTotalCard, cardMoveName } from "./module/utils/chat.js";
import { grantsWholeList, paintPickTally, pickLimitFor, releaseOverLimit, tierOffersPicks } from "./module/utils/pick-tally.js";
import { wireUndoXpMark, missXpTakenByLift, missXpChoice, MISS_XP_CHOICE_FLAG } from "./module/utils/undo-xp-mark.js";
import { isKnowThings, logbookUses, latestKnowThingsCard, LOGBOOK, STRONG_HIT_TOTAL } from "./module/actors/character/know-things.js";
import { enigmaUses, spendEnigma, ENIGMA_KEY } from "./module/actors/character/enigma.js";
import { possessionTrackUses, BOOKS_AND_SCROLLS, HOLY_RELICS } from "./module/actors/character/possession-tracks.js";
import { INVOKE_THE_SUN_GOD } from "./module/actors/character/holy-light.js";
import { artifactStateForTier } from "./module/actors/character/artifact-identify.js";
import { repeatBoxLocked } from "./module/actors/character/PlaybookMoveEntry.js";
import { wireAttackConfirm, applyGateOnce, wireApplyDamage, wireDamageSeed, wireConditionalArmor, wireUnstoppableMark, wireSufferAmount, wireSufferChoice, rollOptionDamage, APPLY_QUERY, handleApplyQuery, wireRosterHitMove, ROSTER_MOVE_QUERY, handleRosterMoveQuery, reconcileClashCounter, registerCounterAvoidedHooks, wireIgnoresArmorBox, SUFFER_CARD_QUERY, handleSufferCardQuery } from "./module/combat/attack-flow.js";
import { forgetWorldMarkScans } from "./module/actors/character/blessed-marks.js";
import { wireDefendSpends, SPEND_QUERY, handleSpendQuery, CHARM_QUERY, handleCharmQuery, CHARM_SETTLE_QUERY, handleCharmSettleQuery } from "./module/fight/defend-spend.js";
import { HEALERS_ARTS_QUERY, handleHealersArtsQuery } from "./module/actors/character/healers-arts.js";
import { SUPPLY_PAY_QUERY, handleSupplyPayQuery } from "./module/actors/character/supply-payer.js";
import { OWNER_ASK_VERIFY_QUERY, handleOwnerAskVerify } from "./module/utils/owner-ask.js";
import { WINTER_NPC_DEAD_QUERY, handleWinterNpcDeadQuery } from "./module/actors/steading/winter-debt.js";
import { markQuestionBullets } from "./module/utils/question-bullets.js";
import { wrapGlyphTextContainers } from "./module/utils/glyphs.js";
import { applyJournalSpiralBullets, resolveEntry } from "./module/utils/journal-spiral-bullets.js";
import { applyTreasureDrops } from "./module/utils/treasure-drops.js";
import { applyGearTermTooltips } from "./module/utils/gear-term-tooltips.js";
import { SETTING_OVERVIEW_JOURNAL } from "./module/utils/seeded-journals.js";
import { applyJournalCheckboxes } from "./module/utils/journal-checkboxes.js";
import { applyJournalRollTables } from "./module/utils/journal-roll-tables.js";
import { bindSteadingImprovementDrag } from "./module/journal/steading-improvement-cards.js";
import { bindThreatSeedDrag } from "./module/threats/threat-seed-cards.js";
import { remindPotentialForGreatnessOnCard, wirePotentialForGreatnessReminder } from "./module/actors/character/WouldBeHeroAsterisk.js";
import { StonetopSteading } from "./module/actors/steading/StonetopSteading.js";
import { debilityPath } from "./module/actors/steading/steading-debilities.js";
import { readCurrentSeason, readCurrentYear } from "./module/seasons/current-season.js";
import { wireSeasonsReminderResets } from "./module/seasons/seasons-change-reminders.js";
import { onSteadingPeopleUpdate, repaintOpenSteadingRosters } from "./module/actors/steading/steading-people.js";
import { makeDialogsResizable, enableAutoHeightVerticalResize } from "./module/utils/resizable-dialogs.js";
import { registerStonetopWindowTheme, registerStonetopLightTheme } from "./module/utils/window-theme.js";
import { guardDialogClose, trackReaderWindow } from "./module/utils/detached-window.js";
import { registerOrphanedTooltipCleanup } from "./module/utils/tooltip-handoff.js";
import { registerBookCiteLinks } from "./module/books/book-cite-links.js";
import { createStonetopJournalEntryClass } from "./module/journal/section-anchors.js";
import { watchIconOnlyButtons } from "./module/utils/icon-only-buttons.js";
import { watchDragSmoothing } from "./module/utils/drag-smoothing.js";
import { registerUserConfigCharacterFilter } from "./module/hooks/user-config-characters.js";
import { registerAssignToPlayer } from "./module/hooks/assign-to-player.js";
import { registerCampaignActorMenu } from "./module/campaign/campaign-actor-menu.js";
import { registerPrintActorMenu } from "./module/print/print-actor-menu.js";
import { registerHomebrewPlaybookMenu } from "./module/playbooks/homebrew-item-menu.js";
import { registerMissingPlaybookNotice } from "./module/playbooks/homebrew-missing.js";
import { registerMovePossessionGrants } from "./module/actors/character/homebrew-move-possession.js";
import { registerPlaybookLibrary } from "./module/playbooks/playbook-library.js";
import { registerScenePosterMapMenu } from "./module/book2-art/mark-poster-scene.js";
import { installWindowRestore } from "./module/utils/window-restore.js";
import { registerUuidRedirects } from "./module/migration/compat.js";
import { adoptLegacyClientSettings } from "./module/migration/copy-settings.js";
import { StonetopFlags } from "./module/actors/character/StonetopFlags.js";
import { onPreUpdateActorRecoverLock } from "./module/actors/character/recover-lock.js";
import { payableStockSources, mustAskStockSource, stockReceipt, purseLeftNote } from "./module/actors/character/stock-cost.js";
import { askStockSource } from "./module/actors/character/ask-stock-source.js";
import { moveLearnedIn } from "./module/actors/character/owns-move.js";
import { readProvisionsYield, rollProvisions, rollStock, withTrappingGear, TRAPPING_GEAR_SLUG } from "./module/actors/character/provisions.js";
import { askWithButtons, confirmOutcome } from "./module/utils/ask-with-buttons.js";
import { belongsToMessage, optionLabelText, wirePickedOptionButton, claimPickedOption, settlePickedOption, releasePickedOption, pickedOptionRecord, registerPickedOptionClaimQuery } from "./module/utils/picked-option-button.js";
import { readOptionDamage, readOptionDamageChoices } from "./module/utils/damage.js";
import { SYSTEM_ID } from "./module/system-id.js";
import { speakerActor } from "./module/utils/speaker-actor.js";
import { withLateStampLatch, registerCardLatchQuery } from "./module/utils/card-latch.js";
import { bootStep, recordBootPhase, reportBootHealth, bootReport } from "./module/utils/boot-guard.js";
import { watchOwnHelpers } from "./module/utils/foreign-helper-check.js";
import { registerCampHooks } from "./module/camp/camp-store.js";
import { registerVitalsMirrorHooks } from "./module/actors/character/vitals-mirror.js";
import { registerArcanaCardEditHooks } from "./module/hooks/arcana-card-edits.js";
import { registerBronzeLineHooks } from "./module/actors/character/bronze-lines.js";
import { registerPostDeathMoveHooks } from "./module/actors/character/post-death-moves.js";
import { installBodysnatcherHooks } from "./module/actors/character/bodysnatcher.js";
import { installGmPresenceRedraw } from "./module/hooks/gm-presence-redraw.js";
import { installSummonConsequenceHooks } from "./module/actors/character/mindgem-servant.js";
import { loseHp, wirePostDeathMoveCards } from "./module/actors/character/post-death-actions.js";
import { registerRosterFateHooks } from "./module/fight/roster-fate.js";
import { registerLevelUpClaimQuery } from "./module/actors/character/level-up-claim.js";
import { registerSteadingAssetsQuery } from "./module/actors/steading/steading-asset-relay.js";
import { FOLLOWER_NPC_HP_QUERY, handleFollowerNpcHpQuery } from "./module/actors/character/follower-hp.js";
import { RECRUITED_NPC_STATS_QUERY, handleRecruitedNpcStatsQuery } from "./module/actors/character/recruited-npc-stats.js";
import { registerFollowerFateQueries } from "./module/actors/character/follower-fate-pick.js";
import { wireCampCard } from "./module/camp/camp-flow.js";
import { PRACTICE_QUERY, onPracticeQuery, registerPracticeGround } from "./module/tutorial/practice-ground.js";
import { listenForPlay } from "./module/tutorial/tutorial-play.js";
import { registerSharedRouteHooks, wireSharedRouteCard } from "./module/dialogs/SharedRouteWindow.js";
import { registerCampWindowRestore } from "./module/camp/CampWindow.js";
import { registerTimelineWindowRestore } from "./module/dialogs/TimelineWindow.js";
import { registerCreateSiteRestore } from "./module/sites/create-site-restore.js";
import { registerPlaybookBuilderRestore } from "./module/playbooks/playbook-builder-restore.js";
import { registerAuthoringRestore } from "./module/dialogs/authoring-restore.js";
import { registerCreateFollowerRestore } from "./module/actors/character/dialogs/create-follower-restore.js";
import { registerLoveLetterRestore } from "./module/dialogs/love-letter-restore.js";
import { registerStruggleSetupRestore } from "./module/struggle/struggle-setup-restore.js";
import { registerCreateMonsterRestore } from "./module/dialogs/create-monster-restore.js";
import { registerCreateHazardRestore } from "./module/hazards/create-hazard-restore.js";
import { registerTimelineEntryRestore } from "./module/dialogs/timeline-entry-restore.js";
import { registerStruggleHooks } from "./module/struggle/struggle-flow.js";
import { registerPcAskHooks, wirePcAskCard } from "./module/pc-asks/pc-ask-flow.js";
import { registerSentMoveHooks, registerSentMoveMenu, wireSentMoveCard } from "./module/sent-moves/sent-move-flow.js";
import { registerFightTab } from "./module/fight/fight-boot.js";
import { wireRollBoosts, BOOST_QUERY, handleBoostQuery, BLESSING_QUERY, handleBlessingQuery, onUpdateActorDoorPlusOnes } from "./module/actors/character/roll-boosts.js";
import { reconcileTierEffects } from "./module/actors/character/tier-effects.js";
import {
	INSPIRATION_QUERY, handleInspirationQuery, onUpdateActorInspirationAtZero, wireInspirationDamage, wireKeepOneHp, wireSpeechCard,
} from "./module/actors/character/inspiration-flow.js";
import { PREPARATION_DAMAGE_QUERY, handlePreparationDamageQuery, wirePreparationDamage } from "./module/actors/character/preparation-damage.js";
import { wireGmMoveShare } from "./module/gm-toolkit/random-gm-move.js";
import { GIVE_ADVANTAGE_QUERY, handleGiveAdvantageQuery, wireFocusFire, wireGiveAdvantage, wireRapierWit, wireTruthOrConsequences, wireSpeakSoftly } from "./module/actors/character/give-advantage-flow.js";
import { RAPIER_WIT_QUERY, handleRapierWitQuery, CENSURE_ENRAGED_QUERY, handleCensureEnragedQuery } from "./module/fight/hero-moves.js";
import { wireWouldBeHeroCards } from "./module/actors/character/would-be-hero-cards.js";
import { reconcileCriticalOffers } from "./module/actors/character/StonetopCharacter.js";
import { wireSteadingMissXp } from "./module/actors/steading/steading-miss-xp.js";
import { REQUISITION_MISS_COST_FLAG, STEADING_FORTUNES_CARD_ACTIONS, assetFromButton, settleRequisitionMiss, takeRequisitionedAsset } from "./module/actors/steading/steading-card-actions.js";
import { wireTradeItemCard, wireTradePaymentRow } from "./module/actors/steading/steading-trade-card.js";
import { UP_WITH_PEOPLE_QUERY, handleUpWithPeopleQuery } from "./module/actors/character/up-with-people.js";
import {
	DEATHS_DOOR_BOOST_QUERY, DEATHS_DOOR_CLAIM_QUERY, burnBrightlyOnDoorCard, handleDeathsDoorBoostQuery,
	handleDeathsDoorClaimQuery,
} from "./module/actors/character/deaths-door-relay.js";

// -- INIT ------------------------------------------------------
Hooks.once("init", () => {
	info("Initializing");

	// Every stamp a client writes (ledger rows, roll markers, camps) is on the server's clock, learned
	// here, before the first of them; not awaited, since until it answers that is this machine's own.
	// Guarded by tests/utils/server-clock-stamps.test.js and foundry-compat.test.js "serverNow".
	void syncServerClock();

	// Before ANY setting is read: adopt this browser's client-scope preferences from an
	// older system id. localStorage is per-browser, so the GM's migration only ever fixed
	// the GM's own machine; without this every player silently reverts to defaults. Must
	// precede registerSettings and onReady, which applies the sheet font on its first line.
	// Wrapped, like the two steps below it, so a throw here is named and reported rather than only
	// logged by Foundry and forgotten. Foundry catches a hook that throws and carries on with the
	// next listener, so a failure in this run leaves a world that opens, looks right, and has
	// silently registered none of the settings that come after it. See utils/boot-guard.js.
	bootStep("adoptLegacyClientSettings", adoptLegacyClientSettings);

	// Before anything can resolve a UUID: make every compendium link written under an
	// older system id resolve against the current packs. This covers @UUID text, already
	// serialized content-link anchors, embeds and compendiumSource lookups alike, so no
	// stored string has to be rewritten for a renamed system to keep working.
	bootStep("registerUuidRedirects", registerUuidRedirects);

	bootStep("registerSettings", registerSettings);
	registerStonetopSingletonHooks();

	// The Fight tab in place of core's Combat tab, when the world has it on. Right after the settings,
	// because it reads one, and before the interface is drawn, which is when core builds its sidebar
	// tabs from CONFIG.ui. Caught rather than a bootStep: a failure here should leave core's own
	// tracker working, not stop init.
	try { registerFightTab(); }
	catch (err) { console.error("Stonetop | the Fight tab could not be set up; using Foundry's Combat tab", err); }

	// The Tutorial, where it is switched on (settings.js#isTutorialEnabled). Its practice ground's cards are
	// marked as they are posted and its own cards get their buttons (module/tutorial/practice-ground.js), so
	// this comes before the chat log is drawn; what is played is heard once the game is ready, on every client,
	// and ticks a step only while that client has the Tutorial open (module/tutorial/tutorial-play.js).
	if (isTutorialEnabled()) {
		registerPracticeGround();
		Hooks.once("ready", listenForPlay);
	}

	// A player's Apply on a damage card the GM wrote is applied by the GM's client (attack-flow.js).
	if (CONFIG.queries) CONFIG.queries[APPLY_QUERY] = (data, context) => handleApplyQuery(data, context);
	// And a player's Readiness spend on such a card (fight/defend-spend.js).
	if (CONFIG.queries) CONFIG.queries[SPEND_QUERY] = (data, context) => handleSpendQuery(data, context);
	// And a charm's roll asked of the Blessed's player from such a card, whichever tab runs (fight/defend-spend.js).
	if (CONFIG.queries) CONFIG.queries[CHARM_QUERY] = (data, context) => handleCharmQuery(data, context);
	// And using that charm up once the card has recorded it, on a client that can write the Blessed.
	if (CONFIG.queries) CONFIG.queries[CHARM_SETTLE_QUERY] = (data, context) => handleCharmSettleQuery(data, context);
	// And giving a blow a crew member took to another member of the crew (attack-flow.js#wireRosterHitMove).
	if (CONFIG.queries) CONFIG.queries[ROSTER_MOVE_QUERY] = (data, context) => handleRosterMoveQuery(data, context);
	// And the GM-only "Which attack?" / "Name the enemy's damage" cards, posted by the GM's client so no player
	// authors (and so reads) them (attack-flow.js#postGmOnlyCard).
	if (CONFIG.queries) CONFIG.queries[SUFFER_CARD_QUERY] = (data, context) => handleSufferCardQuery(data, context);
	// And Healer's Arts' Stock, asked for a patient's Recover out of a carer the player does not own.
	// Answered by the carer's player, or the GM when none is online (actors/character/healers-arts.js).
	if (CONFIG.queries) CONFIG.queries[HEALERS_ARTS_QUERY] = (data, context) => handleHealersArtsQuery(data, context);
	// And another character's supplies, spent for a patient's Recover (or Tend a debility) out of a pack the
	// player does not own. Answered by the payer's player, or the primary GM (actors/character/supply-payer.js).
	if (CONFIG.queries) CONFIG.queries[SUPPLY_PAY_QUERY] = (data, context) => handleSupplyPayQuery(data, context);
	// A v13 answerer of either ask above checks back with a GM the ask names (utils/owner-ask.js#answerOwnerAsk).
	if (CONFIG.queries) CONFIG.queries[OWNER_ASK_VERIFY_QUERY] = data => handleOwnerAskVerify(data);
	// And a Judge's +1 (Diligence, Sanction, Many Hands) on another player's roll card (roll-boosts.js).
	if (CONFIG.queries) CONFIG.queries[BOOST_QUERY] = (data, context) => handleBoostQuery(data, context, ROLL_BOOST_DEPS);
	// And Piety's Blessing, given to a fellow worshipper the Lightbearer's player does not own (roll-boosts.js).
	if (CONFIG.queries) CONFIG.queries[BLESSING_QUERY] = (data, context) => handleBlessingQuery(data, context);
	// And We Happy Few's Inspiration: given to an ally the Marshal's player does not own, or its 1d6 added
	// to a damage card the holder's player cannot write (inspiration-flow.js).
	if (CONFIG.queries) CONFIG.queries[INSPIRATION_QUERY] = (data, context) => handleInspirationQuery(data, context, INSPIRATION_DEPS);
	// And Bolster's +1 from Preparation on a damage card the holder's player cannot write (preparation-damage.js).
	if (CONFIG.queries) CONFIG.queries[PREPARATION_DAMAGE_QUERY] = (data, context) => handlePreparationDamageQuery(data, context, INSPIRATION_DEPS);
	// And the Tutorial, where it is switched on: a player's practice character and foe are made, and their foe
	// mended, by the GM's client (tutorial/practice-ground.js).
	if (CONFIG.queries && isTutorialEnabled()) CONFIG.queries[PRACTICE_QUERY] = (data, context) => onPracticeQuery(data, context);
	// And Bath of Healing Light, on a patient the Lightbearer's player does not own (invocation-apply.js).
	if (CONFIG.queries) CONFIG.queries[BATH_QUERY] = (data, context) => handleBathQuery(data, context);
	// And "you or an ally gain advantage" (Countermeasures, Sage Advice, Everything Burns, Work With What
	// You've Got), given to a PC the giver's player does not own (give-advantage-flow.js).
	if (CONFIG.queries) CONFIG.queries[GIVE_ADVANTAGE_QUERY] = (data, context) => handleGiveAdvantageQuery(data, context);
	// Rapier Wit's +1d4 spent off a Fox the striker's roller does not own (fight/hero-moves.js#spendRapierWitBlow).
	if (CONFIG.queries) CONFIG.queries[RAPIER_WIT_QUERY] = (data, context) => handleRapierWitQuery(data, context);
	// And a Censure's enraged advantage, spent off a Judge the roller's player does not own (fight/hero-moves.js#spendCensureEnraged).
	if (CONFIG.queries) CONFIG.queries[CENSURE_ENRAGED_QUERY] = (data, context) => handleCensureEnragedQuery(data, context);
	// And Up With People's Rapport, held by (or let go of by) a PC partner the hero's player does not own
	// (actors/character/up-with-people.js).
	if (CONFIG.queries) CONFIG.queries[UP_WITH_PEOPLE_QUERY] = (data, context) => handleUpWithPeopleQuery(data, context);
	// And Death's Door's roll in progress: one owner's claim on it at a time, and Burn Brightly or giving it your
	// all on a private roll's card the owner who took it over was never sent (actors/character/deaths-door-relay.js).
	if (CONFIG.queries) CONFIG.queries[DEATHS_DOOR_CLAIM_QUERY] = (data, context) => handleDeathsDoorClaimQuery(data, context);
	if (CONFIG.queries) CONFIG.queries[DEATHS_DOOR_BOOST_QUERY] = (data, context) => handleDeathsDoorBoostQuery(data, context);
	// And every other player's rewrite of a roll card's dice (Burn Brightly, giving it your all, a Know Things
	// upgrade), written by the GM's client like the +1s above, so one client writes each card (utils/roll-card-writer.js).
	if (CONFIG.queries) CONFIG.queries[ROLL_CARD_QUERY] = (data, context) => handleRollCardQuery(data, context);
	// And a follower's Loyalty moved by a PC who does not lead them, for a follower who follows the party as a
	// whole (Book I p.464; actors/character/follower-bond.js), and a follower handed to a character the player
	// cannot write, with the NPC that stands for them (p.480; actors/character/follower-handoff.js).
	if (CONFIG.queries) CONFIG.queries[FOLLOWER_LOYALTY_QUERY] = (data, context) => handleFollowerLoyaltyQuery(data, context);
	if (CONFIG.queries) CONFIG.queries[FOLLOWER_HANDOFF_QUERY] = (data, context) => handleFollowerHandoffQuery(data, context);
	if (CONFIG.queries) CONFIG.queries[WINTER_NPC_DEAD_QUERY] = (data, context) => handleWinterNpcDeadQuery(data, context);
	// And the HP of a follower's NPC the writing player cannot write (actors/character/follower-hp.js), and
	// who picks a fallen follower's fate and where the GM's pick is settled (follower-fate-pick.js).
	if (CONFIG.queries) CONFIG.queries[FOLLOWER_NPC_HP_QUERY] = (data, context) => handleFollowerNpcHpQuery(data, context);
	// And the stats a recruited NPC takes from the follower they became, which the player cannot write onto
	// the GM's NPC (actors/character/recruited-npc-stats.js).
	if (CONFIG.queries) CONFIG.queries[RECRUITED_NPC_STATS_QUERY] = (data, context) => handleRecruitedNpcStatsQuery(data, context);
	registerFollowerFateQueries(CONFIG.queries);
	// And two clients levelling the same character at once: the GM's client says which one takes the level.
	registerLevelUpClaimQuery(CONFIG.queries);
	// And who takes a card's payout or once-only button first, the same way (utils/gm-claim.js).
	registerPickedOptionClaimQuery(CONFIG.queries);
	registerCardLatchQuery(CONFIG.queries);
	// And a player's Requisition of a steading asset or herd horses, made in the GM's turn (steading-asset-relay.js).
	registerSteadingAssetsQuery(CONFIG.queries);

	// Every window and modal in the system is drag-resizable; the ad-hoc
	// Dialog popups we spawn from sheets default to resizable too. The companion
	// patch lets auto-height windows (most of our modals) be dragged taller/shorter,
	// which core otherwise blocks by refitting auto-height windows to their content.
	makeDialogsResizable();
	enableAutoHeightVerticalResize();

	// Title the click-to-enlarge image popout with the JournalEntry's name (e.g.
	// "Huffel Peaks") instead of the blank fallback core uses for art embedded in
	// page content. See module/journal/journal-image-titles.js.
	patchJournalImagePopoutTitles();

	// Core's yes/no questions met in play (sidebar deletes, clear chat, end combat, the canvas
	// Delete key, Clear All) ask in a bare Yes/No DialogV2; ask them in ours. See
	// module/hooks/core-confirms.js.
	patchCoreConfirms();

	// Skin a curated allowlist of core Foundry windows (e.g. User Configuration)
	// to match our sheets/modals; scoped to a marker class so nothing else moves.
	registerStonetopWindowTheme();

	// Our parchment skin has no dark variant, so hold every Stonetop window to the
	// light theme even in a dark-mode world. Core already does this for AppV1; this
	// covers our ApplicationV2 windows. Native Foundry windows are left alone.
	registerStonetopLightTheme();

	// Which browser window the reader is working in, so a dialog opened from a relationship map popped
	// out into a window of its own (v14) opens there; and an Escape pressed in the main window leaves
	// the questions asked there alone. module/utils/detached-window.js.
	trackReaderWindow();
	guardDialogClose();

	// A window that re-renders under a still pointer takes the tooltipped element out of the page,
	// and Foundry's tooltip, which goes by the pointer, would hang over where it was.
	registerOrphanedTooltipCleanup();

	// "Book I, p.240" in any window or chat card opens that book there, when this reader has the PDF; text otherwise.
	registerBookCiteLinks();

	// A button holding only an icon is marked `data-icon-only`, and stonetop.css takes off the
	// margin core puts after every button icon for a label that isn't there.
	watchIconOnlyButtons();
	// A window of ours moves as one picture while its title bar is held.
	watchDragSmoothing();

	// User Configuration's Character dropdown lists playbook characters only, not
	// NPCs, monsters, the steading or the GM Toolkit. A GM who means to hand a player
	// an NPC does it from the actor's right-click menu instead (Assign to Player…).
	registerUserConfigCharacterFilter();
	registerAssignToPlayer();
	// Retire a PC, a PC or follower become a threat, and back into play (Book I p.584; module/campaign/).
	registerCampaignActorMenu();
	registerPrintActorMenu();
	registerHomebrewPlaybookMenu();
	registerSentMoveMenu();
	registerMissingPlaybookNotice();
	registerMovePossessionGrants();
	registerPlaybookLibrary();
	// "Stonetop map..." on a Scene's right-click menu: mark a GM's own Scene as one of the poster maps.
	registerScenePosterMapMenu();

	// Track open document sheets + their geometry and reopen them at the same spot on
	// the next reload (per-client; toggled by the "Restore Open Windows on Reload"
	// setting). Registers its own render/close tracking hooks and a ready-time restore.
	installWindowRestore();

	// Every helper this system registers sits between here and watchOwnHelpers below, so the
	// watch knows which functions are ours (tests/templates/foreign-helper-names.test.js checks).
	const helpersBeforeOurs = { ...Handlebars.helpers };
	Handlebars.registerHelper("format", (key, options) => game.i18n.format(String(key), options.hash));
	// For the one shape Handlebars can't express on its own: a localised string that carries its
	// own markup (so it has to be emitted with `{{{ }}}`) around a value that does not (so the
	// value has to be escaped before it goes in). Without this, `{{{format …}}}` is a hole and
	// `{{format …}}` prints the string's own <strong> at the reader.
	Handlebars.registerHelper("escapeHtml", value => escHtml(value));
	Handlebars.registerHelper("boldMissText", value => boldMissText(value));
	// A move card's body: the description with its 10+/7-9/6- prose lifted out of the paragraph
	// and re-laid as the labelled tier ladder underneath (utils/move-tiers.js). Every surface
	// that prints a move description calls this in its place.
	//
	// The second argument is OPTIONAL. Only character moves store `system.moveResults`; on an
	// NPC, monster or steading move there is nothing to pass, and `{{{moveBody description}}}`
	// hands Handlebars' own options object through in its place — so anything that isn't a
	// results object is read as absent, and the tiers are parsed out of the description instead.
	// A move whose description names no tier either way comes back untouched.
	//
	// Emitted with {{{ }}} — the ladder is markup, and the tier text is escaped inside it.
	Handlebars.registerHelper("moveBody", (description, moveResults) => {
		const results = moveResults && typeof moveResults === "object" && !moveResults.hash
			? moveResults
			: null;
		return boldMissText(moveBodyHtml(description, results));
	});
	Handlebars.registerHelper("eq", (a, b) => a === b);
	// `hbsTruthy`, never bare `Boolean`: these three sit beside `{{#if}}` in the same
	// expression and have to answer the same way, and an EMPTY ARRAY is the case where
	// plain JS truthiness doesn't — truthy to `Boolean`, falsy to `{{#if}}`. See
	// utils/hbs-truthy.js. `.slice(0, -1)` drops the options object Handlebars appends.
	Handlebars.registerHelper("or", (...args) => args.slice(0, -1).some(hbsTruthy));
	Handlebars.registerHelper("and", (...args) => args.slice(0, -1).every(hbsTruthy));
	Handlebars.registerHelper("not", value => !hbsTruthy(value));
	// No `concat` here on purpose: core already registers one (its own doc example is
	// exactly our use, building an id out of a loop variable), and Handlebars helpers are
	// global to the Foundry runtime — re-registering it would shadow core's for every
	// other package, including the `join=` hash ours wouldn't honour.

	const _STAT_LABEL_KEYS = {
		str: "stonetop.character.stats.strength",
		dex: "stonetop.character.stats.dexterity",
		int: "stonetop.character.stats.intelligence",
		wis: "stonetop.character.stats.wisdom",
		con: "stonetop.character.stats.constitution",
		cha: "stonetop.character.stats.charisma",
	};
	Handlebars.registerHelper("statLabel", key => game.i18n.localize(_STAT_LABEL_KEYS[String(key)] ?? String(key)));

	// A resource track's circles, each with the spoken name its empty button carries
	// (utils/resource-checks.js).
	Handlebars.registerHelper("resourceChecks", resource => resourceCheckItems(resource));

	// Same circles as resourceChecks, but chunked into fixed-size groups (default 5)
	// so a long track (e.g. a fully-upgraded sacred pouch's Stock) reads in fives.
	// Each item keeps its absolute index; groups stay atomic so they never split
	// across a wrapped row and every wrapped row aligns under the first circle.
	Handlebars.registerHelper("resourceGroups", (resource, size) => resourceCheckGroups(resource, size));

	const _flatPoolItems = pool => {
		if (!pool) return [];
		const total = pool.max ?? 9;
		return Array.from({ length: total }, (_, i) => ({ checked: i < pool.current, index: i }));
	};

	Handlebars.registerHelper("poolItems", _flatPoolItems);

	Handlebars.registerHelper("poolGroups", pool => {
		const items = _flatPoolItems(pool);
		const groups = [];
		for (let i = 0; i < items.length; i += 3) groups.push(items.slice(i, i + 3));
		return groups;
	});

	Handlebars.registerHelper("times", n => Array.from({ length: n ?? 0 }, (_, i) => i));

	// Whether an inventory row's own parenthetical or description offers provisions, and how many — a goat's
	// "butcher for ◇ Provisions (6 uses)", a brightberry's "(3 uses)", snowembers' "1d4+4".
	// A helper rather than a snapshot field because the answer is already written on the row: it
	// is the book's sentence, read where it is shown, so a GM-written beast whose note says the
	// same thing grows the same button without being taught to.
	Handlebars.registerHelper("provisionsYield", (note, lore) => readProvisionsYield(note) ?? readProvisionsYield(stripHtmlToText(lore)));

	Handlebars.registerHelper("repeatChecks", move => {
		if (!move?.repeat) return [];
		const { max, current } = move.repeat;
		const lastOwnedId = move.ownedIds[move.ownedIds.length - 1] ?? null;
		// A starting move locks only its first box (see repeatBoxLocked): the Seeker's second Well
		// Versed is ticked here like any repeatable move's.
		return Array.from({ length: max }, (_, i) => ({
			checked:  i < current,
			ownedId:  i < current ? lastOwnedId : null,
			disabled: repeatBoxLocked(i, current, move.isStarting) || move.locked,
		}));
	});

	Handlebars.registerHelper("steadingTrack", (currentValue, defaultValue = 0) => {
		const raw = currentValue?.value ?? currentValue;
		const current = Number(raw ?? defaultValue);
		return Array.from({ length: 5 }, (_, i) => {
			const val = i - 1;
			return { val, label: (val >= 0 ? "+" : "") + val, checked: val === current };
		});
	});
	// Does another module replace one of those helpers, now or at any point later? Looked at
	// again once every module's own `ready` listener has run, for a helper assigned straight
	// onto Handlebars.helpers. See utils/foreign-helper-check.js.
	const checkOwnHelpers = watchOwnHelpers(Object.keys(Handlebars.helpers)
		.filter(name => Handlebars.helpers[name] !== helpersBeforeOurs[name]));
	Hooks.once("ready", () => setTimeout(checkOwnHelpers, 0));

	CONFIG.Actor.documentClass = createStonetopActorClass(CONFIG.Actor.documentClass);
	CONFIG.Item.documentClass  = createStonetopItemClass(CONFIG.Item.documentClass);
	CONFIG.JournalEntry.documentClass = createStonetopJournalEntryClass(CONFIG.JournalEntry.documentClass);

	// System data models for each Actor/Item subtype (replaces template.json).
	CONFIG.Actor.dataModels ??= {};
	CONFIG.Item.dataModels  ??= {};
	CONFIG.Actor.dataModels.character = CharacterModel;
	CONFIG.Actor.dataModels.stonetop  = SteadingModel;
	CONFIG.Actor.dataModels.monster   = MonsterModel;
	CONFIG.Actor.dataModels.npc       = NpcModel;
	CONFIG.Actor.dataModels.gmToolkit = GmToolkitModel;
	CONFIG.Actor.dataModels.settlement = SettlementModel;
	CONFIG.Item.dataModels.move        = MoveModel;
	CONFIG.Item.dataModels.playbook    = PlaybookModel;
	CONFIG.Item.dataModels.npcMove     = NpcMoveModel;
	CONFIG.Item.dataModels.monsterMove = MonsterMoveModel;

	// Compendium rows are built from the pack INDEX, not from Item documents, so they never see
	// StonetopItem#thumbnail. Core indexes _id/name/img/type/sort/folder — enough to know an item
	// is a `move`, but not which KIND, and `move` is the catch-all sub-type that covers gear and
	// arcana too. Index moveType so onRenderCompendiumItemIcons can pick the same marker the
	// sidebar does. See module/utils/item-icon.js.
	CONFIG.Item.compendiumIndexFields ??= [];
	if (!CONFIG.Item.compendiumIndexFields.includes("system.moveType")) {
		CONFIG.Item.compendiumIndexFields.push("system.moveType");
	}

	// V13 moved these off the global scope; the bare globals still resolve but log a deprecation
	// warning on every load, and go away in V15.
	const { ActorSheet, ItemSheet } = foundry.appv1.sheets;
	const { Actors, Items }         = foundry.documents.collections;

	const StonetopCharacterSheet = createStonetopCharacterSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopCharacterSheet, {
		types:       ["character"],
		makeDefault: true,
		label:       "Stonetop Character Sheet",
	});

	const StonetopSteadingSheet = createStonetopSteadingSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopSteadingSheet, {
		types:       ["stonetop"],
		makeDefault: true,
		label:       "Stonetop Steading Sheet",
	});

	const StonetopMonsterSheet = createStonetopMonsterSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopMonsterSheet, {
		types:       ["monster"],
		makeDefault: true,
		label:       "Stonetop Monster Sheet",
	});

	const StonetopNpcSheet = createStonetopNpcSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopNpcSheet, {
		types:       ["npc"],
		makeDefault: true,
		label:       "Stonetop NPC Sheet",
	});

	// The GM's own sheet: the screen-side companion to the GM playbook. Modern layout only
	// (no classic variant), so it takes no `layoutClasses` and registers no per-sheet layout
	// setting. See module/actors/gmtoolkit/StonetopGmToolkitSheet.js.
	const StonetopGmToolkitSheet = createStonetopGmToolkitSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopGmToolkitSheet, {
		types:       ["gmToolkit"],
		makeDefault: true,
		label:       "Stonetop GM Toolkit",
	});

	// A steading that is not Stonetop: Marshedge, the Delve, a Hillfolk band, a homebrew city.
	// See module/actors/settlement/StonetopSettlementSheet.js.
	const StonetopSettlementSheet = createStonetopSettlementSheetClass(ActorSheet);
	Actors.registerSheet(SYSTEM_ID, StonetopSettlementSheet, {
		types:       ["settlement"],
		makeDefault: true,
		label:       "Stonetop Settlement Sheet",
	});

	// Bestiary entry as a custom JournalEntryPage subtype.
	CONFIG.JournalEntryPage.dataModels ??= {};
	CONFIG.JournalEntryPage.dataModels["bestiary"] = BestiaryPageModel;
	const JournalPageSheetV1 = foundry.appv1?.sheets?.JournalPageSheet ?? globalThis.JournalPageSheet;
	const StonetopBestiaryPageSheet = createStonetopBestiaryPageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopBestiaryPageSheet, {
		types:       ["bestiary"],
		makeDefault: true,
		label:       "Stonetop Bestiary Page",
	});

	// Gazetteer places as a structured JournalEntryPage subtype (sectioned, with
	// per-section inline editing) — mirrors the bestiary page above.
	CONFIG.JournalEntryPage.dataModels["location"] = LocationPageModel;
	const StonetopLocationPageSheet = createStonetopLocationPageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopLocationPageSheet, {
		types:       ["location"],
		makeDefault: true,
		label:       "Stonetop Location Page",
	});

	// The Chronicle (session-zero record) reuses the same sectioned page model + sheet,
	// so its Bonds / Asked-of-the-others Q&A is inline-editable like a location's "In
	// Play" questions. Chronicle pages set every section's group to "glance", so no act
	// banners render. See utils/chronicle.js.
	CONFIG.JournalEntryPage.dataModels["chronicle"] = LocationPageModel;
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopLocationPageSheet, {
		types:       ["chronicle"],
		makeDefault: true,
		label:       "Stonetop Chronicle Page",
	});

	// Threats: GM-prep pages (Book I "Threats"). Each threat is a `threat` page inside a
	// GM-only per-steading Threats entry; the sheet is the book-styled interactive card
	// (live doom track), dropped onto scenes as a linked Note. See module/threats/.
	CONFIG.JournalEntryPage.dataModels["threat"] = ThreatPageModel;
	const StonetopThreatPageSheet = createStonetopThreatPageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopThreatPageSheet, {
		types:       ["threat"],
		makeDefault: true,
		label:       "Stonetop Threat Page",
	});

	// Hazards: the environmental half of Book I "Dangers" (pp. 381-389), threats'
	// sibling GM-prep page type. Same one-entry-per-page storage/visibility
	// architecture; authored via the Make-a-Hazard walkthrough. See module/hazards/.
	CONFIG.JournalEntryPage.dataModels["hazard"] = HazardPageModel;
	const StonetopHazardPageSheet = createStonetopHazardPageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopHazardPageSheet, {
		types:       ["hazard"],
		makeDefault: true,
		label:       "Stonetop Hazard Page",
	});

	// Sites: interesting places the PCs can explore (Book I "Sites", pp. 345-377), the third
	// GM-prep page type. Same one-entry-per-page storage/visibility architecture as threats
	// and hazards; authored via the Create-a-Site walkthrough. See module/sites/.
	CONFIG.JournalEntryPage.dataModels["site"] = SitePageModel;
	const StonetopSitePageSheet = createStonetopSitePageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopSitePageSheet, {
		types:       ["site"],
		makeDefault: true,
		label:       "Stonetop Site Page",
	});

	// One track of the narrative timeline: Stonetop's own thread, or one character's. Unlike the
	// three GM-prep types above, these pages are MEANT to be read in the sidebar -- the timeline the
	// sheet draws is the good version, but a journal page is what a table can share and print, and
	// keeping the record legible outside our own UI is half of what makes it a chronicle. The sheet
	// is read-only: everything that writes goes through the entry dialog. See module/timeline/.
	CONFIG.JournalEntryPage.dataModels["timeline"] = TimelinePageModel;
	const StonetopTimelinePageSheet = createStonetopTimelinePageSheetClass(JournalPageSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, SYSTEM_ID, StonetopTimelinePageSheet, {
		types:       ["timeline"],
		makeDefault: true,
		label:       "Stonetop Timeline Page",
	});

	// A relationship map is a JournalEntry, so it has a row in every player's Journal sidebar.
	// Clicking that row must open the BOARD, not Foundry's prose editor on an entry whose only
	// content is a flag, which is a blank window that reads as the map being broken. Each map
	// stamps this class into flags.core.sheetClass, so only OUR entries are affected.
	//
	// makeDefault stays FALSE. Core clears every other sheet's default flag for the type when a
	// new default is registered, so `true` here would hijack every journal in the world.
	const JournalSheetV1 = foundry.appv1?.sheets?.JournalSheet ?? globalThis.JournalSheet;
	const StonetopRelationshipMapSheet = createRelationshipMapEntrySheetClass(JournalSheetV1);
	foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntry, SYSTEM_ID, StonetopRelationshipMapSheet, {
		types:       ["base"],
		makeDefault: false,
		label:       "Stonetop Relationship Map",
	});
	// The id core stores is `scope.ClassName`, and every existing map already carries that string
	// in its own flag. If a rename ever splits the two, those entries fall back to the generic
	// sheet with no error anywhere, so the two halves are checked against each other here.
	if (RELMAP_SHEET_CLASS !== `${SYSTEM_ID}.${StonetopRelationshipMapSheet.name}`) {
		console.error("Stonetop | relationship map sheet id does not match RELMAP_SHEET_CLASS");
	}

	// A MAP'S BOARD ON A SCENE: the canvas layer that draws it there and takes the map's tools, and the
	// hooks that keep it live (module/scene/). Registered with core's own layers, in the interface group
	// beside the tokens; the drawing itself goes under the tokens, in the primary group. Wrapped like the
	// boot steps: a canvas that refuses the layer must not stop the rest of init.
	bootStep("registerRelationshipMapScenes", () => {
		CONFIG.Canvas.layers[RELMAP_LAYER] = { layerClass: createRelmapCanvasLayer(), group: "interface" };
		installSceneBoardHooks();
		// And a board's Scene put back where this reader had it zoomed and panned, after a reload; with
		// nothing saved, opened with the board centred in the room the interface leaves.
		installSceneViewRestore({
			drawn: () => globalThis.canvas?.[RELMAP_LAYER]?.drawnBox?.() ?? null,
			room: () => clearArea(),
		});
		// REDO ON THE SCENE. Core sends Ctrl+Z to the active layer and binds nothing for redo, and it
		// matches modifiers exactly, so Ctrl+Shift+Z reaches only this. The window keeps its own pair.
		game.keybindings.register(SYSTEM_ID, "relmapSceneRedo", {
			name: "stonetop.relmap.scene.redoKey",
			hint: "stonetop.relmap.scene.redoKeyHint",
			editable: [{ key: "KeyZ", modifiers: ["Control", "Shift"] }],
			onDown: () => canvas?.[RELMAP_LAYER]?.redoKey?.() ?? false,
		});
		// UNDO UNDER TOKENS. Core sends Ctrl+Z to the active layer, Tokens there, so this goes ahead of it
		// (PRIORITY) and takes the key only while the reader's newest change on the Scene was the board's,
		// made with the hand under Tokens; any other time core's undo has it, as before.
		game.keybindings.register(SYSTEM_ID, "relmapSceneUndoUnderTokens", {
			name: "stonetop.relmap.scene.undoKey",
			hint: "stonetop.relmap.scene.undoKeyHint",
			editable: [{ key: "KeyZ", modifiers: ["Control"] }],
			precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY,
			onDown: () => canvas?.[RELMAP_LAYER]?.undoKeyUnderTokens?.() ?? false,
		});
	});
	// THE DIALS ARE ONE RECORD IN THIS BROWSER, pressed from any map window, the steading's tab or a
	// Scene's Map tools: every open map follows the last press, wherever it was made (the Scene follows
	// on its own). Popped-out maps are still in `ui.windows`.
	Hooks.on("clientSettingChanged", key => {
		if (key !== `${SYSTEM_ID}.${RELMAP_WEIGHT_SETTING}`) return;
		for (const app of Object.values(globalThis.ui?.windows ?? {})) app?.followWeights?.();
	});

	const StonetopArcanumSheet = createStonetopArcanumSheetClass(ItemSheet);
	Items.registerSheet(SYSTEM_ID, StonetopArcanumSheet, {
		types:       ["move"],
		makeDefault: false,
		label:       "Stonetop Arcanum",
	});

	// Kick off the sheet-partial preload now so the fetches run in parallel during init.
	// Core does NOT await init-hook callbacks (Hooks.callAll discards the returned promise),
	// so awaiting here would order nothing — instead we stash the promise and onReady awaits
	// it before any auto-opening sheet/walkthrough render, which is where a "partial could
	// not be found" race would actually bite.
	game.stonetop ??= {};
	const partials = {
		"stonetop.arcanum-sheet":     "systems/stonetop-pwd/templates/item/arcanum-sheet.hbs",
		"stonetop.arcanum-sheet-edit": "systems/stonetop-pwd/templates/item/arcanum-sheet-edit.hbs",
		"stonetop.actor-header":     "systems/stonetop-pwd/templates/actor/partials/actor-header.hbs",
		"stonetop.portrait-frame-pip": "systems/stonetop-pwd/templates/actor/partials/portrait-frame-pip.hbs",
		"stonetop.condemned-tag":     "systems/stonetop-pwd/templates/actor/partials/condemned-tag.hbs",
		"stonetop.reminder-chips":    "systems/stonetop-pwd/templates/actor/partials/reminder-chips.hbs",
		"stonetop.actor-stats":      "systems/stonetop-pwd/templates/actor/partials/actor-stats.hbs",
		"stonetop.actor-vitals":     "systems/stonetop-pwd/templates/actor/partials/actor-vitals.hbs",
		"stonetop.stat-block":       "systems/stonetop-pwd/templates/actor/partials/stat-block.hbs",
		"stonetop.tab-details":      "systems/stonetop-pwd/templates/actor/partials/tab-details.hbs",
		"stonetop.tab-moves":        "systems/stonetop-pwd/templates/actor/partials/tab-moves.hbs",
		"stonetop.tab-equipment":    "systems/stonetop-pwd/templates/actor/partials/tab-equipment.hbs",
		"stonetop.tab-invocations":  "systems/stonetop-pwd/templates/actor/partials/tab-invocations.hbs",
		"stonetop.tab-followers":    "systems/stonetop-pwd/templates/actor/partials/tab-followers.hbs",
		"stonetop.tab-arcana":       "systems/stonetop-pwd/templates/actor/partials/tab-arcana.hbs",
		"stonetop.tab-post-death":      "systems/stonetop-pwd/templates/actor/partials/tab-post-death.hbs",
		"stonetop.tab-homebrew-insert": "systems/stonetop-pwd/templates/actor/partials/tab-homebrew-insert.hbs",
		"stonetop.tab-special-moves":   "systems/stonetop-pwd/templates/actor/partials/tab-special-moves.hbs",
		"stonetop.tab-notes":           "systems/stonetop-pwd/templates/actor/partials/tab-notes.hbs",
		"stonetop.tab-timeline":        "systems/stonetop-pwd/templates/actor/partials/tab-timeline.hbs",
		"stonetop.tab-preferences":     "systems/stonetop-pwd/templates/actor/partials/tab-preferences.hbs",
		"stonetop.tab-rail-item":       "systems/stonetop-pwd/templates/actor/partials/tab-rail-item.hbs",
		"stonetop.tab-nav-item":        "systems/stonetop-pwd/templates/actor/partials/tab-nav-item.hbs",
		"stonetop.npc-quick-facts":     "systems/stonetop-pwd/templates/actor/partials/npc-quick-facts.hbs",
		"stonetop.npc-tab-nav":         "systems/stonetop-pwd/templates/actor/partials/npc-tab-nav.hbs",
		"stonetop.move-group":           "systems/stonetop-pwd/templates/actor/partials/move-group.hbs",
		// A move card's "Taken as a level pick" box, on move-group.hbs and tab-moves.hbs's Other Moves.
		"stonetop.level-pick-toggle":    "systems/stonetop-pwd/templates/actor/partials/level-pick-toggle.hbs",
		"stonetop.tab-search-control":   "systems/stonetop-pwd/templates/actor/partials/tab-search-control.hbs",
		"stonetop.catalog-shell":        "systems/stonetop-pwd/templates/dialogs/partials/catalog-shell.hbs",
		// One other playbook's move, on the level-up's agreed and cross-playbook steps alike.
		"stonetop.level-up-other-card":  "systems/stonetop-pwd/templates/dialogs/partials/level-up-other-card.hbs",
		"stonetop.relationship-map":       "systems/stonetop-pwd/templates/dialogs/relationship-map.hbs",
		"stonetop.relationship-map-board": "systems/stonetop-pwd/templates/dialogs/partials/relationship-map-board.hbs",
		"stonetop.relationship-map-dial":  "systems/stonetop-pwd/templates/dialogs/partials/relationship-map-dial.hbs",
		"stonetop.intro-match":            "systems/stonetop-pwd/templates/dialogs/intro-match.hbs",
		"stonetop.intro-questions":        "systems/stonetop-pwd/templates/dialogs/intro-questions.hbs",
		"stonetop.person-picker":          "systems/stonetop-pwd/templates/dialogs/person-picker.hbs",
		// The relationship map's Map tools, beside a board's Scene (module/scene/SceneToolsWindow.js).
		"stonetop.scene-tools":            "systems/stonetop-pwd/templates/dialogs/scene-tools.hbs",
		// Rendered by BOTH Death's Door's last step and the standalone Post-Death chooser.
		"stonetop.post-death-choices":   "systems/stonetop-pwd/templates/dialogs/partials/post-death-choices.hbs",
		"stonetop.move-mark-level":      "systems/stonetop-pwd/templates/actor/partials/move-mark-level.hbs",
		"stonetop.sidebar-move-list":    "systems/stonetop-pwd/templates/actor/partials/sidebar-move-list.hbs",
		// The sticky Advantage / Normal / Disadvantage selector, in its two shapes: the stacked
		// radio list for a narrow sidebar and the segmented pill for a section heading. Both are
		// mounted behind the "Ask How to Roll Each Time" client setting — see RollDialog.js.
		"stonetop.roll-mode-radios":     "systems/stonetop-pwd/templates/actor/partials/roll-mode-radios.hbs",
		"stonetop.roll-mode-picker":     "systems/stonetop-pwd/templates/actor/partials/roll-mode-picker.hbs",
		// The pill itself, inside the picker and over each roll the expedition walkthrough makes.
		"stonetop.roll-mode-strip":      "systems/stonetop-pwd/templates/actor/partials/roll-mode-strip.hbs",
		"stonetop.lore-section":          "systems/stonetop-pwd/templates/actor/partials/lore-section.hbs",
		"stonetop.lore-options-edit":     "systems/stonetop-pwd/templates/actor/partials/lore-options-edit.hbs",
		"stonetop.lore-options-readonly": "systems/stonetop-pwd/templates/actor/partials/lore-options-readonly.hbs",
		"stonetop.lore-arcana-image":     "systems/stonetop-pwd/templates/actor/partials/lore-arcana-image.hbs",
		"stonetop.relationships-table":  "systems/stonetop-pwd/templates/actor/partials/relationships-table.hbs",
		"stonetop.relationships-board": "systems/stonetop-pwd/templates/actor/partials/relationships-board.hbs",
		"stonetop.relationships-view":  "systems/stonetop-pwd/templates/actor/partials/relationships-view.hbs",
		"stonetop.relationships-viewbar": "systems/stonetop-pwd/templates/actor/partials/relationships-viewbar.hbs",
		// The settlement sheet's banner and four tabs (templates/actor/settlement.hbs), and the list card
		// two of the tabs share.
		"stonetop.settlement-header":   "systems/stonetop-pwd/templates/actor/settlement/settlement-header.hbs",
		"stonetop.settlement-overview": "systems/stonetop-pwd/templates/actor/settlement/settlement-overview.hbs",
		"stonetop.settlement-people":   "systems/stonetop-pwd/templates/actor/settlement/settlement-people.hbs",
		"stonetop.settlement-moves":    "systems/stonetop-pwd/templates/actor/settlement/settlement-moves.hbs",
		"stonetop.settlement-list":     "systems/stonetop-pwd/templates/actor/settlement/settlement-list.hbs",
		"stonetop.settlement-notes":    "systems/stonetop-pwd/templates/actor/settlement/settlement-notes.hbs",
		// The clickable page citation, shared by every GM Toolkit surface that cites the book.
		"stonetop.book-page-cite":  "systems/stonetop-pwd/templates/actor/partials/book-page-cite.hbs",
		// The Fight tab's rows and its "What the book says" folds (module/fight/FightTracker.js).
		"stonetop.fight-row":   "systems/stonetop-pwd/templates/sidebar/fight-row.hbs",
		"stonetop.fight-rules": "systems/stonetop-pwd/templates/sidebar/fight-rules.hbs",
		// The buttons a click puts round a token in the fight (module/fight/fight-ring.js), cached so
		// the first click of the evening does not wait on a fetch.
		"stonetop.fight-ring":  "systems/stonetop-pwd/templates/hud/fight-ring.hbs",
		"stonetop.section-heading":  "systems/stonetop-pwd/templates/actor/partials/section-heading.hbs",
		"stonetop.section-collapse": "systems/stonetop-pwd/templates/actor/partials/section-collapse.hbs",
		"stonetop.section-randomize": "systems/stonetop-pwd/templates/actor/partials/section-randomize.hbs",
		"stonetop.section-edit-toggle": "systems/stonetop-pwd/templates/actor/partials/section-edit-toggle.hbs",
		"stonetop.details-section-edit-toggle": "systems/stonetop-pwd/templates/actor/partials/details-section-edit-toggle.hbs",
		"stonetop.follower-section-edit": "systems/stonetop-pwd/templates/actor/partials/follower-section-edit.hbs",
		"stonetop.resource-track":   "systems/stonetop-pwd/templates/actor/partials/resource-track.hbs",
		"stonetop.inv-note":         "systems/stonetop-pwd/templates/actor/partials/inv-note.hbs",
		"stonetop.inv-item-regular": "systems/stonetop-pwd/templates/actor/partials/inv-item-regular.hbs",
		"stonetop.inv-item-small":   "systems/stonetop-pwd/templates/actor/partials/inv-item-small.hbs",
		"stonetop.inv-undefined-pool": "systems/stonetop-pwd/templates/actor/partials/inv-undefined-pool.hbs",
		"stonetop.inv-artifact":     "systems/stonetop-pwd/templates/actor/partials/inv-artifact.hbs",
		"stonetop.choice-gear-row":  "systems/stonetop-pwd/templates/actor/partials/choice-gear-row.hbs",
		"stonetop.steading-header-season":    "systems/stonetop-pwd/templates/actor/partials/steading-header-season.hbs",
		"stonetop.steading-section-toggle":   "systems/stonetop-pwd/templates/actor/partials/steading-section-toggle.hbs",
		"stonetop.steading-stats-bar":        "systems/stonetop-pwd/templates/actor/partials/steading-stats-bar.hbs",
		"stonetop.steading-settlements-card": "systems/stonetop-pwd/templates/actor/partials/steading-settlements-card.hbs",
		"stonetop.steading-moves-sidebar":    "systems/stonetop-pwd/templates/actor/partials/steading-moves-sidebar.hbs",
		"stonetop.steading-tab-overview":     "systems/stonetop-pwd/templates/actor/partials/steading-tab-overview.hbs",
		"stonetop.steading-tab-neighbors":    "systems/stonetop-pwd/templates/actor/partials/steading-tab-neighbors.hbs",
		"stonetop.people-header":             "systems/stonetop-pwd/templates/actor/partials/people-header.hbs",
		"stonetop.steading-tab-improvements": "systems/stonetop-pwd/templates/actor/partials/steading-tab-improvements.hbs",
		"stonetop.steading-tab-moves":        "systems/stonetop-pwd/templates/actor/partials/steading-tab-moves.hbs",
		"stonetop.steading-tab-relmap":       "systems/stonetop-pwd/templates/actor/partials/steading-tab-relmap.hbs",
		"stonetop.steading-tab-timeline":     "systems/stonetop-pwd/templates/actor/partials/steading-tab-timeline.hbs",
		"stonetop.steading-tab-notes":        "systems/stonetop-pwd/templates/actor/partials/steading-tab-notes.hbs",
		// The Notes tab's Plans, drawn by Stonetop's and every other settlement's.
		"stonetop.steading-plans":            "systems/stonetop-pwd/templates/actor/partials/steading-plans.hbs",
		"stonetop.gm-toolkit-tab-moves":      "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-moves.hbs",
		"stonetop.gm-toolkit-tab-loop":       "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-loop.hbs",
		"stonetop.gm-toolkit-tab-threats":    "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-threats.hbs",
		// The Prep tab: one rail button over three views, chosen by a switcher at its top
		// (actors/gmtoolkit/gm-prep-views.js). The three after it are its panes, not rail tabs.
		"stonetop.gm-toolkit-tab-prep":       "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-prep.hbs",
		"stonetop.gm-toolkit-tab-sites":      "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-sites.hbs",
		"stonetop.gm-toolkit-tab-letters":    "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-letters.hbs",
		"stonetop.gm-toolkit-tab-custom-moves": "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-custom-moves.hbs",
		"stonetop.gm-toolkit-tab-homefront":  "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-homefront.hbs",
		"stonetop.gm-toolkit-tab-wonder":     "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-wonder.hbs",
		"stonetop.gm-toolkit-tab-encounters": "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-encounters.hbs",
		"stonetop.gm-toolkit-tab-expeditions": "systems/stonetop-pwd/templates/actor/partials/gm-toolkit-tab-expeditions.hbs",
		// One card per bundle tab, printed by BOTH of that tab's lists — the live one and the
		// Completed fold. Two files rather than one partial with a parameter, for the reason
		// gm-expedition-card.hbs gives; both draw the same class names, so they share one
		// stylesheet block and one engine (actors/gmtoolkit/gm-bundle-tab.js).
		"stonetop.gm-encounter-card":         "systems/stonetop-pwd/templates/actor/partials/gm-encounter-card.hbs",
		"stonetop.gm-expedition-card":        "systems/stonetop-pwd/templates/actor/partials/gm-expedition-card.hbs",
		// A gathered document's thumbnail, on both cards and in Plan an Expedition's linked documents.
		"stonetop.gm-entry-thumb":            "systems/stonetop-pwd/templates/actor/partials/gm-entry-thumb.hbs",
		"stonetop.gm-prep-card-tools":        "systems/stonetop-pwd/templates/actor/partials/gm-prep-card-tools.hbs",
		"stonetop.gm-prep-add-bar":           "systems/stonetop-pwd/templates/actor/partials/gm-prep-add-bar.hbs",
		// The Prep tab's three views open on the same one-line bar and, with nothing in them, the
		// same centred empty state; the Threats tab keeps its own foot-of-section add bars above.
		"stonetop.gm-prep-pane-bar":          "systems/stonetop-pwd/templates/actor/partials/gm-prep-pane-bar.hbs",
		"stonetop.gm-prep-empty":             "systems/stonetop-pwd/templates/actor/partials/gm-prep-empty.hbs",
		"stonetop.gm-prep-no-steading":       "systems/stonetop-pwd/templates/actor/partials/gm-prep-no-steading.hbs",
		"stonetop.gm-prep-guide-items":       "systems/stonetop-pwd/templates/actor/partials/gm-prep-guide-items.hbs",
		"stonetop.monster-sheet":             "systems/stonetop-pwd/templates/actor/monster.hbs",
		"stonetop.npc-sheet":                 "systems/stonetop-pwd/templates/actor/npc.hbs",
		"stonetop.settlement-sheet":          "systems/stonetop-pwd/templates/actor/settlement.hbs",
		"stonetop.bestiary-line-list":        "systems/stonetop-pwd/templates/actor/partials/bestiary-line-list.hbs",
		"stonetop.bestiary-page":             "systems/stonetop-pwd/templates/journal/bestiary.hbs",
		"stonetop.location-page":             "systems/stonetop-pwd/templates/journal/location.hbs",
		"stonetop.threat-page":               "systems/stonetop-pwd/templates/journal/threat-page.hbs",
		"stonetop.threat-card":               "systems/stonetop-pwd/templates/journal/partials/threat-card.hbs",
		"stonetop.hazard-page":               "systems/stonetop-pwd/templates/journal/hazard-page.hbs",
		"stonetop.hazard-card":               "systems/stonetop-pwd/templates/journal/partials/hazard-card.hbs",
		"stonetop.site-page":                 "systems/stonetop-pwd/templates/journal/site-page.hbs",
		"stonetop.site-card":                 "systems/stonetop-pwd/templates/journal/partials/site-card.hbs",
		"stonetop.bestiary-section-head":     "systems/stonetop-pwd/templates/journal/partials/bestiary-section-head.hbs",
		"stonetop.bestiary-group-section":    "systems/stonetop-pwd/templates/journal/partials/bestiary-group-section.hbs",
		"stonetop.introductions-dialog":      "systems/stonetop-pwd/templates/dialogs/introductions.hbs",
		"stonetop.guide-toc":                 "systems/stonetop-pwd/templates/dialogs/partials/guide-toc.hbs",
		"stonetop.guide-tabs":                "systems/stonetop-pwd/templates/dialogs/partials/guide-tabs.hbs",
		"stonetop.format-key":                "systems/stonetop-pwd/templates/dialogs/partials/format-key.hbs",
		"stonetop.expedition-load":           "systems/stonetop-pwd/templates/dialogs/partials/expedition-load.hbs",
		"stonetop.expedition-trail":          "systems/stonetop-pwd/templates/dialogs/partials/expedition-trail.hbs",
		// Plan an Expedition's steps, and the plan as Running the journey prints it (dialogs/expedition-plan-steps.js).
		"stonetop.expedition-plan-start":      "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-start.hbs",
		"stonetop.expedition-plan-waypoints":  "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-waypoints.hbs",
		"stonetop.expedition-plan-encounters": "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-encounters.hbs",
		"stonetop.expedition-plan-tables":     "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-tables.hbs",
		"stonetop.expedition-plan-cast":       "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-cast.hbs",
		"stonetop.expedition-plan-review":     "systems/stonetop-pwd/templates/dialogs/partials/expedition-plan-review.hbs",
		"stonetop.expedition-run-sheet":       "systems/stonetop-pwd/templates/dialogs/partials/expedition-run-sheet.hbs",
		"stonetop.expedition-home-assets":    "systems/stonetop-pwd/templates/dialogs/partials/expedition-home-assets.hbs",
		"stonetop.expedition-home-reset":     "systems/stonetop-pwd/templates/dialogs/partials/expedition-home-reset.hbs",
		"stonetop.expedition-journey":        "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey.hbs",
		"stonetop.expedition-journey-pins":   "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey-pins.hbs",
		"stonetop.expedition-journey-line":   "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey-line.hbs",
		"stonetop.shared-route-pins":         "systems/stonetop-pwd/templates/dialogs/partials/shared-route-pins.hbs",
		"stonetop.expedition-journey-controls": "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey-controls.hbs",
		"stonetop.expedition-journey-drawhint": "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey-drawhint.hbs",
		"stonetop.expedition-journey-route":  "systems/stonetop-pwd/templates/dialogs/partials/expedition-journey-route.hbs",
		"stonetop.intros-capture-head":       "systems/stonetop-pwd/templates/dialogs/partials/intros-capture-head.hbs",
		"stonetop.threat-string-list":        "systems/stonetop-pwd/templates/dialogs/partials/threat-string-list.hbs",
		"stonetop.cs-list-frame":             "systems/stonetop-pwd/templates/dialogs/partials/cs-list-frame.hbs",
		"stonetop.cs-line-list":              "systems/stonetop-pwd/templates/dialogs/partials/cs-line-list.hbs",
		"stonetop.cs-pair-list":              "systems/stonetop-pwd/templates/dialogs/partials/cs-pair-list.hbs",
		"stonetop.cs-pick-slots":             "systems/stonetop-pwd/templates/dialogs/partials/cs-pick-slots.hbs",
		"stonetop.settings-toggle-row":       "systems/stonetop-pwd/templates/settings/partials/settings-toggle-row.hbs",
		"stonetop.settings-save-footer":      "systems/stonetop-pwd/templates/settings/partials/settings-save-footer.hbs",
		"stonetop.roster-row":                "systems/stonetop-pwd/templates/dialogs/partials/roster-row.hbs",
		"stonetop.roster-add":                "systems/stonetop-pwd/templates/dialogs/partials/roster-add.hbs",
		"stonetop.timeline-card":             "systems/stonetop-pwd/templates/dialogs/partials/timeline-card.hbs",
		"stonetop.timeline-period":           "systems/stonetop-pwd/templates/dialogs/partials/timeline-period.hbs",
		"stonetop.timeline-period-head":      "systems/stonetop-pwd/templates/dialogs/partials/timeline-period-head.hbs",
		"stonetop.timeline-hperiod":          "systems/stonetop-pwd/templates/dialogs/partials/timeline-hperiod.hbs",
		"stonetop.timeline-year-chip":        "systems/stonetop-pwd/templates/dialogs/partials/timeline-year-chip.hbs",
		"stonetop.timeline-lane-head":        "systems/stonetop-pwd/templates/dialogs/partials/timeline-lane-head.hbs",
		"stonetop.timeline-add-slot":         "systems/stonetop-pwd/templates/dialogs/partials/timeline-add-slot.hbs",
		"stonetop.timeline-entry-tag":        "systems/stonetop-pwd/templates/dialogs/partials/timeline-entry-tag.hbs",
		"stonetop.love-letter-lists":         "systems/stonetop-pwd/templates/dialogs/partials/love-letter-lists.hbs",
		"stonetop.deaths-door-outcomes":      "systems/stonetop-pwd/templates/dialogs/partials/deaths-door-outcomes.hbs",
		"stonetop.deaths-door-dictates":      "systems/stonetop-pwd/templates/dialogs/partials/deaths-door-dictates.hbs",
		"stonetop.artifact-gm":              "systems/stonetop-pwd/templates/dialogs/artifact-gm.hbs",
		"stonetop.header-toggle-glyph":       "systems/stonetop-pwd/templates/actor/partials/header-toggle-glyph.hbs",
		"stonetop.header-count-glyph":        "systems/stonetop-pwd/templates/actor/partials/header-count-glyph.hbs",
		"stonetop.card-head":                 "systems/stonetop-pwd/templates/journal/partials/card-head.hbs",
		"stonetop.card-doom-track":           "systems/stonetop-pwd/templates/journal/partials/card-doom-track.hbs",
		"stonetop.card-gm-moves":             "systems/stonetop-pwd/templates/journal/partials/card-gm-moves.hbs",
		"stonetop.card-player-moves":         "systems/stonetop-pwd/templates/journal/partials/card-player-moves.hbs",
		"stonetop.site-group":                "systems/stonetop-pwd/templates/journal/partials/site-group.hbs",
		// The print document's parts load on the first print (print/print-document.js#PRINT_PARTIALS).
	};
	// A release carries every template precompiled; registering them first leaves loadTemplates
	// nothing to fetch or compile. A checkout carries none, and loads as it always has.
	registerPrecompiledTemplates(partials);
	game.stonetop.templatesReady = loadTemplates(partials);

	// Last line of `init`, so reaching it means the whole run got through. A world that never
	// records this has a partial boot however healthy it looks, which is what reportBootHealth
	// says out loud once the world is up.
	recordBootPhase("init");
});

// -- PAUSE SCREEN ----------------------------------------------
// The basic rules, one card at a time, while the game is paused (module/pause-rules/).
registerPauseRules();

// -- ATTACK EFFECTS --------------------------------------------
// Sequencer fires this on every client as it draws an effect, so each reader's own reduced-motion
// setting decides whether they see this system's swings and shots (module/combat/attack-fx.js).
// Registered whether or not Sequencer is installed: without it the hook is simply never called.
Hooks.on("createSequencerEffect", hideAttackFxForReducedMotion);

// -- COMPENDIUM ITEM ICONS -------------------------------------
// Art-less rows in an Item compendium get the same fallback markers the world sidebar gets.
// The sidebar goes through StonetopItem#thumbnail; compendium rows render off the pack index
// and never build a document, so they need this. See module/hooks/CompendiumItemIcons.js.
Hooks.on("renderDocumentDirectory", onRenderCompendiumItemIcons);

// -- ACTORS SIDEBAR ROW DECORATION -----------------------------
// Two features paint these rows and they share one walk over them (the row list and the
// per-row `collection.get` are the cost; doing them twice on the same event is pure waste):
//
//   PORTRAIT FRAMES — a chosen crop is a rect on a flag, so core's bare `<img src>` rows show
//     the uncropped picture. Each framed row's image is wrapped in a clipping box painted with
//     the same style the sheets use, so a person's face is the same face everywhere.
//   PLAYBOOK EPITHETS — name the player characters the way the table does, "Pim The
//     Lightbearer". Appended to the row, never written to the document.
//
// The updateActor halves are not optional: core redraws the directory for name / img / sort /
// folder and nothing else, so a frame (in `flags`) or a playbook (in `system`) would otherwise
// not show up until the world was reloaded. Each repaints its ONE row rather than re-rendering
// the directory, so nobody's scroll position moves. See module/hooks/actor-directory-rows.js.
Hooks.on("renderDocumentDirectory", (app, element) =>
	decorateActorDirectoryRows(app, element, [decoratePortraitRow, decorateNameRow]));

// -- THE MAPS ARE NOT JOURNAL FURNITURE ------------------------
// A relationship map is a JournalEntry because that is the only storage a player may write, but it
// is never READ as one: it opens from the steading sheet's own tab and from the hotbar macro,
// straight onto the board. So its rows come out of the Journal sidebar, and the "Relationship Maps"
// folder with them while nothing else is in it, and one "Relationship Map" button goes at the top of
// the tab in their place, opening the map exactly as the macro does. Nothing about the document
// changes. See module/hooks/journal-directory-maps.js.
//
// The button only while the GM has the map switched on, and the Timeline journal's row only while
// the timeline is; flipping either repaints every open sheet and this tab, on every client. See
// module/hooks/feature-switches.js.
Hooks.on("renderDocumentDirectory", (app, element) => {
	hideRelationshipMapRows(app, element);
	syncOpenMapButton(app, element, () => game.stonetop?.openRelationshipMap?.());
	hideTimelineJournalRow(app, element);
});
Hooks.on(FEATURE_SWITCH_HOOK, onFeatureSwitched);

// The GM's switch opening every character to the table, or closing them again. The handler is
// self-gated to the primary GM. See module/actors/character/shared-sheets.js.
Hooks.on(CHARACTER_SHEETS_SHARED_HOOK, () => _reconcileSharedCharacterSheets()
	.catch(err => console.error("Stonetop | shared character sheet reconcile failed", err)));
Hooks.on("updateActor", onUpdateActorPortraitFrame);
Hooks.on("updateActor", onUpdateActorPlaybookName);

// -- THE JUDGE'S BRAND -----------------------------------------
// A Condemn brand is stored on the JUDGE but WORN by the person branded, so core re-renders the
// wrong sheet when one is laid or lifted. Repaint the affected targets by hand.
// See module/hooks/CondemnedTag.js.
Hooks.on("updateActor", onUpdateCondemned);

// -- THE TIMELINE, KEPT UP ---------------------------------------
// A character's milestones (a level, a death, a lasting wound, an arcanum, a follower) written onto
// their thread by the client that made the change; a new character's page minted, a renamed one's
// page renamed. See module/timeline/timeline-watch.js.
registerTimelineWatch();
// And the aggregate timeline window, if it was open when this client reloaded (utils/window-restore.js).
registerTimelineWindowRestore();
// And a Create a Site walkthrough, on the step it was left on with its answers (sites/create-site-restore.js).
registerCreateSiteRestore();
// And the Playbook Builder, with every field typed in it, saved or not (playbooks/playbook-builder-restore.js).
registerPlaybookBuilderRestore();
// And the authoring windows: the Improvement Builder, a custom move and an inventory item, as typed
// (dialogs/authoring-restore.js).
registerAuthoringRestore();
// And Create a Follower, a love letter, and the Struggle as One setup, as typed.
registerCreateFollowerRestore();
registerLoveLetterRestore();
registerStruggleSetupRestore();
// And Make a Monster, Make a Hazard and a timeline entry, as typed; each finishes by itself after a reload.
registerCreateMonsterRestore();
registerCreateHazardRestore();
registerTimelineEntryRestore();

// -- READY -----------------------------------------------------
// FIRST of the ready listeners, deliberately. This one reports whether the startup it is reporting
// on actually finished, so it must not be able to be skipped by a later listener throwing. It is
// registered at module scope like every hook here, which is what lets it still fire on a world
// whose `init` threw — the case it exists for. See utils/boot-guard.js.
Hooks.once("ready", () => {
	reportBootHealth();
	// Callable from the console: game.stonetop.bootReport()
	//
	// Hung off `game` rather than only `game.stonetop`, because `game.stonetop` is built during
	// onReady and a boot broken enough to need this is a boot that may never build it. A GM asked
	// for a bug report can paste the result of one expression instead of being talked through the
	// console, and it answers the question every art report has to answer first: is this world's
	// system actually running?
	game.stonetop ??= {};
	game.stonetop.bootReport = bootReport;
});
Hooks.once("ready", onReady);
// EVERY user, not just the GM: this is the listening half of "Show Players" on a rulebook
// window, and a player who is not listening is the only person the feature is for. Its own
// `ready` hook rather than a line inside onReady, because onReady is a long sweep that can
// throw on a half-migrated world, and a table should not lose the ability to be shown a page
// because a portrait backfill failed. See module/books/book-broadcast.js.
Hooks.once("ready", registerBookBroadcast);
// The same for End of Session: a player's read-only copy of the GM's window, which follows the
// GM's ticks. See module/dialogs/end-of-session-broadcast.js.
Hooks.once("ready", registerEndOfSessionBroadcast);
// Table moments: every user listens, since the players are who the band is for. See
// module/moments/moment-broadcast.js.
Hooks.once("ready", registerMomentBroadcast);
// The server's clock again, once loading is over: the init sync's requests are slow while the page loads,
// and a slow answer only bounds the offset loosely (foundry-compat.js#syncServerClock). Then kept right
// whenever this machine's clock is stepped, by sleep or NTP (watchServerClock). Guarded by
// tests/utils/foundry-compat.test.js, "serverNow: a real date, on the server's clock".
Hooks.once("ready", () => {
	void syncServerClock();
	watchServerClock();
});
Hooks.once("ready", () => applyMoveDescriptionBodyClass(getSetting("showMoveDescriptionsInChat")));

// -- THREAT BOARD (opt-in on-canvas threat cards) --------------
Hooks.once("ready", () => {
	game.stonetop ??= {};
	game.stonetop.threatBoard = new ThreatBoard();
	game.stonetop.threatBoard.install();
	if (globalThis.canvas?.ready) game.stonetop.threatBoard.refresh();
});

// -- RENDER ACTOR SHEET ----------------------------------------
Hooks.on("renderActorSheet", onRenderActorSheet);

// -- HOTBAR DROP -----------------------------------------------
// Turn a learned move dragged from a character sheet onto the macro hotbar into a
// script macro that re-rolls it (game.stonetop.rollMoveMacro, wired in Ready.js).
Hooks.on("hotbarDrop", onHotbarDrop);

// -- PLACE OF INTEREST → SCENE NOTE ----------------------------
// Drag a "Places of Interest" disc from the steading Overview tab onto the canvas to
// drop a lettered map note whose label (the place name) shows on hover.
Hooks.on("dropCanvasData", onDropPlaceOfInterest);

// -- FOLLOWER → SCENE TOKEN ------------------------------------
// Drag a follower card off a character's Followers tab onto the canvas to put that
// follower on the map: the card becomes (or re-uses) an `npc` Actor, and core places
// its token.
Hooks.on("dropCanvasData", onDropFollower);
// One roster row of a group follower, placed as that member with HP tied to the row (group-member-actors.js).
Hooks.on("dropCanvasData", onDropGroupMember);
Hooks.on("updateActor", onUpdateActorGroupMember);
// A member placed apart from their group, or back, on the scene being viewed: the card's Group Fight counts move.
for (const hook of ["createToken", "deleteToken", "canvasReady"]) Hooks.on(hook, doc => onTokenGroupMember(hook === "canvasReady" ? null : doc));
// A one-body follower's token is made linked however it is placed (FollowerDrop.js, audit FOE-2).
Hooks.on("preCreateToken", linkFollowerTokenOnCreate);

// -- BOOK II ART ON JOURNAL IMPORT -----------------------------
// A GM dragging one of our journals in from the compendium mid-version would get an
// art-less world copy (the once-per-version re-apply won't fire again). Embed its Book II
// art right away from the durable folder. Debounced + idempotent (see book2-art/reapply.js),
// so a folder-import burst — and the fresh-world seed's own create storm — collapse to one pass.
Hooks.on("createJournalEntry", handleImportedJournalArt);

// The durable art folder just gained files, so drop the cached listings of it (see
// book2-art/browse.js). Publishing these two indices is the LAST thing the Import Book Art
// macro does, which makes it the one reliable signal that an import finished — the macro is
// a macro, not a module, so nothing here can hook it directly. reapply.js writes the same
// settings, but only when the contents genuinely changed, so a settled world never fires this.
//
// BOTH hooks, deliberately: a world setting has no Setting document until it is first
// written, so the very first import in a fresh world — the case that matters most — is a
// create, not an update.
// Driven off reapply.js's own list rather than naming the indexes again here: a fourth index
// added there and forgotten here would simply never invalidate, and its files would stay unseen
// for the rest of the session.
//
// ...and off browse.js's list of what a cached listing READS, for the same reason from the other
// side. A published index means "the folder changed"; the art prefix means "the question we ask
// the folder changed", and a listing taken before one was known answers nothing about the folder
// a listing taken after would find. Neither module names the other's settings.
//
// Joined ONCE, at module scope, into the fully-qualified keys the hook is actually handed. This
// fires on `createSetting`/`updateSetting`, which is every world-scoped setting write from every
// module and from core, not just ours — a rate this system does not own — and spreading two
// arrays into a fresh `.some` closure per event to answer a membership question is work a Set
// answers in one lookup.
//
// Deliberately an EXACT key match where this used to be a `.endsWith(".${name}")` suffix test.
// Our art cache is invalidated by OUR settings; another package that happens to store something
// it calls `treasureArt` was clearing it too, and now does not. Both writers of these settings
// namespace them with SYSTEM_ID — `setSetting` (module/settings.js) and the import macro, which
// spells `game.settings.set("stonetop-pwd", …)` — so nothing of ours stops being caught.
const _ART_CACHE_KEYS = new Set(
	[...ART_INDEX_SETTINGS, ...ART_BROWSE_INPUTS].map((s) => `${SYSTEM_ID}.${s}`),
);

const _onArtIndexPublished = (setting) => {
	const key = setting?.key ?? "";
	if (_ART_CACHE_KEYS.has(key)) clearArtBrowseCache();
	// ...and repaint the one surface that reads an art index at RENDER time with no document of
	// its own to be repainted by.
	//
	// Every other picture this system imports lands ON a document — an actor's portrait, a
	// journal page's <img> — so the write that places it re-renders whatever is showing it. The
	// GM Toolkit's Core Loop tab has no such document: the two flowcharts point at nothing, and
	// the tab decides between the picture and the "run Import Book Art" placeholder by reading
	// `gmDiagramArt` in getData (module/gm-toolkit/gm-diagrams.js).
	//
	// Which means the GM who presses that placeholder's own Import button, hands over the
	// playbook, and watches the import finish is looking at a sheet that will keep saying "not
	// imported" until it is closed and reopened — the button appearing to do nothing being the
	// exact complaint that put this here. `book2ArtPrefix` counts as well: it does not change
	// WHICH diagrams a world has, but it changes the path they are fetched from, so a hosted
	// world that learns its prefix mid-session is showing two broken images until it repaints.
	if (!key.endsWith(".gmDiagramArt") && !key.endsWith(".book2ArtPrefix")) return;
	// The sheet is an AppV1 bound to its document, so `apps` holds every open copy of it.
	// `render(false)` — never `true` — so this repaints a window that is already up and never
	// conjures one on a GM who has the sheet shut.
	//
	// EVERY toolkit, not `theGmToolkit()`. One per world is the rule and hooks/StonetopSingleton.js
	// vetoes a second create, but that veto only ever ran forward: a world that grew a duplicate
	// before it shipped still has one, and `theGmToolkit()` answers with whichever is first in the
	// collection. Repainting only that one would leave the GM looking at the OTHER sheet with the
	// same stale placeholder this exists to clear, which is the one failure it must not reproduce.
	for (const toolkit of gmToolkitActors()) {
		for (const app of Object.values(toolkit?.apps ?? {})) {
			try { app.render(false); } catch (_) { /* a window mid-close is not a failure */ }
		}
	}
};
Hooks.on("createSetting", _onArtIndexPublished);
Hooks.on("updateSetting", _onArtIndexPublished);

// -- THREAT SCENE PINS -----------------------------------------
// A threat card dragged onto a scene drops a native page-linked Note; give that
// pin the torn-note icon, the threat's name, and global (fog-ignoring) visibility.
Hooks.on("preCreateNote", onPreCreateThreatNote);

// The other direction, for a SITE's pin: where a site stands is stored as a fraction of the
// printed map, and that fraction is what draws the pin — so a GM who drags the pin has moved the
// picture of the fact without moving the fact. The two maps then disagreed silently, and the next
// placement snapped the pin back. This writes the drag home. See sites/site-scene-pins.js.
Hooks.on("updateNote", onUpdateSiteNote);

// Give our lettered Place-of-Interest discs and threat/hazard pins a thick paper text
// halo so their labels stay legible over the illustrated Stonetop maps.
Hooks.on("drawNote", onDrawStonetopNote);

// And the eye button beside the sidebar that quiets those labels on the map you are looking at,
// for you alone. `ready` rather than `init`: it mounts into core's own `#ui-right` row, which
// does not exist until the interface has been rendered. See hooks/MapPinNameToggle.js.
Hooks.once("ready", installMapPinNameToggle);

// The imported maps dimmed for this browser, on the canvas and in the journal pages. Registered
// at load so the first `canvasReady` of a reload is heard. See hooks/map-brightness.js.
registerMapBrightness();

// The weather, the season and the year hung from the top of the screen, read off the steading.
// `ready` for the same reason as the eye: it mounts into core's own `#ui-top`. See
// seasons/time-banner.js.
Hooks.once("ready", installTimeBanner);

// A player's red "a love letter has arrived" notice, hung under that bar; after it, so it finds
// the bar to hang from. See actors/character/love-letter-notice.js.
Hooks.once("ready", installLoveLetterNotice);
// What came of a resolved letter follows its chat card: a Shift, or an option ticked on its list.
Hooks.on("updateChatMessage", message => { void syncLoveLetterOutcome(message); });
Hooks.once("ready", () => { void backfillLoveLetterOutcomes(); });

// The arcana cards whose boxes the fight reads by their printed labels (data/arcana-rules.js), read for the
// characters that hold them so a blow struck before any sheet has opened still finds them; a card gained later
// is read as it is gained.
Hooks.once("ready", () => primeArcanaRules());

// -- EXPEDITION ROUTE ON THE MAP -------------------------------
// A journey put on a poster-map scene from the Run an Expedition walkthrough. The scene
// carries the two place slugs and every client paints the line from them, players included.
registerExpeditionRouteHooks();

// -- BUNDLE NOTES: LINKS FOLLOW A RENAME -----------------------
// The GM Toolkit's Encounters and Expeditions tabs hold each card's notes as already-enriched
// HTML, keyed
// against the prose they were built from. That key cannot see a rename: `enrichHTML` resolves an
// @UUID link to the target's CURRENT name, so renaming a linked monster leaves the prose
// byte-identical and the cached HTML showing the old name for the rest of the session. Bumping a
// counter on any rename of a thing a note can point at is what lets the next paint rebuild. ONE
// counter serves both tabs, since both run on the one cache in gm-bundle-tab.js.
for (const doc of ["Actor", "Item", "JournalEntry", "JournalEntryPage", "Scene", "RollTable", "Macro"]) {
	Hooks.on(`update${doc}`, (_doc, changes) => {
		if ("name" in (changes ?? {})) bumpEncounterNotesGeneration();
	});
}

// -- LOCATION CROSS-LINK TOOLTIPS ------------------------------
// Give cross-links into the Locations pack a useful hover summary instead of the
// default "Journal Entry". Covers the journal sheet/page render hooks across
// Foundry v12–v14; the index warms on ready so the first hover is instant.
Hooks.once("ready", () => ensureLocationSummaryIndex());
const _onJournalRender = (app, html) => {
	// Give cross-links their hover summary FIRST, then neuter any a player can't
	// follow. Tooltips then restriction, in that order and for the reasons written down
	// in applyTooltipsThenRestrict.
	applyTooltipsThenRestrict(html);
	// Drop any book-art image whose file fails to load, so no reader — player or GM —
	// is ever shown an empty frame where a durable illustration went missing.
	hideBrokenJournalArt(html);
	// Spiral bullets / question-spirals for this system's prose journals.
	applyJournalSpiralBullets(app, html);
	// Gear/weapon-tag hover tooltips for the curated Setting Overview prose (the
	// Character Creation FAQ's "various tags," the Gear: Terms & Value page). Scoped
	// to that one journal — other prose's em-emphasis on common words like
	// "near"/"close"/"far" would draw spurious range tooltips. Mirrors what
	// SettingOverviewDialog does when it renders the same pages outside a journal.
	if (resolveEntry(app)?.name === SETTING_OVERVIEW_JOURNAL) {
		const root = html?.jquery ? html[0] : html;
		applyGearTermTooltips(root?.querySelectorAll?.(".journal-page-content") ?? []);
	}
	// Tick-off the requirement check-lists in view mode (state stored on the page).
	applyJournalCheckboxes(app, html);
	// Roll the random tables straight from their "Roll" header.
	applyJournalRollTables(app, html);
	// Make baked steading-improvement cards draggable onto the Stonetop sheet.
	bindSteadingImprovementDrag(html);
	// Make homebrew threat cards draggable onto the steading Threats tab.
	bindThreatSeedDrag(html);
	// Make Book II treasures draggable inventory items (and restore their ◇/○ badges),
	// for any treasure journal that renders through the generic page sheet rather than
	// the custom location page sheet.
	applyTreasureDrops(html, resolveEntry(app)?.name);
};
for (const hook of ["renderJournalSheet", "renderJournalEntrySheet", "renderJournalPageSheet", "renderJournalEntryPageSheet"]) {
	Hooks.on(hook, _onJournalRender);
}

// -- JOURNAL SHARE BUTTON --------------------------------------
// Give the GM a one-click eye button on the journal entry's header bar to toggle
// whether players can see it (and at what access level). Scoped to the whole-entry
// sheet — v12 fires renderJournalSheet, v13+ renderJournalEntrySheet.
for (const hook of ["renderJournalSheet", "renderJournalEntrySheet"]) {
	Hooks.on(hook, addJournalShareButton);
}

// -- BESTIARY CROSS-LINK INDEX ---------------------------------
// Drop the cached creature name index when a world monster is added, removed,
// or renamed/re-conceived so cross-links stay accurate.
Hooks.on("createActor", (actor) => { if (actor?.type === "monster") invalidateMonsterRefIndex(); });
Hooks.on("deleteActor", (actor) => { if (actor?.type === "monster") invalidateMonsterRefIndex(); });
Hooks.on("updateActor", (actor, changes) => {
	if (actor?.type !== "monster") return;
	if ("name" in (changes ?? {}) || changes?.system?.concept !== undefined) invalidateMonsterRefIndex();
});

// -- BLESSED MARKS ---------------------------------------------
// The damage cards keep one scan of the world's Barkskin marks and charm makers
// (blessed-marks.js#worldMarkScan). A mark is a flag on the Blessed and counts only while its move
// is learned, so any actor or move made, changed or deleted drops the scans for the next card to take again.
for (const hook of ["createActor", "updateActor", "deleteActor", "createItem", "updateItem", "deleteItem"]) {
	Hooks.on(hook, forgetWorldMarkScans);
}

// -- CROSS-CLIENT RENDER SYNC ----------------------------------
// Arcana resource-track clicks persist with { render: false } so the masonry doesn't
// repack and jump the tab's scroll (the click handler patches the track's checkboxes in
// place). But Foundry broadcasts that option with the update, so it also suppresses the
// automatic re-render on OTHER clients — leaving a second open sheet of the same actor
// (e.g. the GM's) showing a stale track. Re-render those here: this fires on every client
// after the update, so on the non-initiating clients (the initiator already patched its own
// DOM) we repaint the actor's open sheets. Additive only — it never suppresses a render, so
// it can't reintroduce the scroll jump.
Hooks.on("updateActor", (actor, _changes, options, userId) => {
	if (options?.render !== false || userId === game.user?.id) return;
	// The ledger's own write is render:false too, and no sheet draws it: repainting for it cost
	// every other client a second full repaint per change.
	if (options?.stonetopLedgerWrite) return;
	// Nor does any sheet draw an Introductions draft, saved at every pause in the typing.
	if (options?.stonetopQuiet) return;
	for (const app of Object.values(actor.apps ?? {})) app?.render?.(false);
});

// -- STEADING PEOPLE LIVE-LINK ---------------------------------
// A steading's Residents/Neighbors rows render live off their linked "npc" actors (name,
// occupation, traits, relations, and the rich-notes preview), and its Players rows render
// live off the character's own portrait and playbook. Foundry only auto-re-renders a sheet
// when ITS OWN document changes, so editing a linked NPC — on the NPC sheet or via the
// roster's notes pop-up — or changing a character's picture would leave an open steading
// sheet's roster stale until a reload. Repaint any open steading that actually lists this
// actor so the two surfaces stay in sync both ways. Handed what changed, so a hit point or a
// ledger line, which no row shows, redraws nothing.
Hooks.on("updateActor", repaintOpenSteadingRosters);
// Deletion is the same staleness by another route: the row still points at a document that
// is now gone, and an open roster would keep showing the person until a reload. Repainting
// drops the row to its cached-name "unresolved" state (or, for a player, to the stored
// portrait snapshot) right away, so the GM can see there is something to re-link or remove.
// The actor alone: a deletion hands its options second, which are no list of changes.
Hooks.on("deleteActor", actor => repaintOpenSteadingRosters(actor));

// A roster row written by someone who can't create Actors — a player finishing onboarding
// with a background that names neighbors — arrives as plain text. This broadcast reaches the
// GM's client, which turns it into a real NPC on the spot, so it never matters who made the
// character. See steading-people.js#onSteadingPeopleUpdate.
Hooks.on("updateActor", onSteadingPeopleUpdate);

// -- RECOVER LOCK ----------------------------------------------
// The Recover special move can't be used again until the character takes more
// damage; clear its lock flag the moment damage drops their HP (not HP lost, not a
// max-HP clamp), and a follower body's when their HP box drops (recover-lock.js).
Hooks.on("preUpdateActor", onPreUpdateActorRecoverLock);

// -- DEATH AND DYING -------------------------------------------
// A PC reduced to 0 HP is dying and must face their 0-HP move (Book I p.245). Record that
// state on the same write and announce it, naming the move they actually trigger — Death's
// Door only until they carry a post-death insert.
Hooks.on("preUpdateActor", onPreUpdateActorDeathsDoor);
// The announcement rides the COMMITTED write, not the preUpdate that plans it: an update can
// still be refused after that hook has run, and a card is not taken back when it is.
Hooks.on("updateActor", onUpdateActorDeathsDoorCard);
// And, if the table wants it, open that move's walkthrough on the dying player's own screen.
// A separate hook because it has to run somewhere the preUpdate can't: that fires only on the
// client applying the damage, which is usually the GM's.
Hooks.on("updateActor", onUpdateActorDeathsDoorAutoOpen);
// The other direction: hit points appearing on a sheet that is through the Last Door. Nothing
// walks `dead` back on its own, so this asks whoever made the change whether it was a raising.
Hooks.on("updateActor", onUpdateActorDeathsDoorRaised);
// The Door's card takes the Judge's and the Lightbearer's +1s while its window waits on the tier: redrawn here
// as the roll's marker moves, so the buttons come and go with that wait (roll-boosts.js).
Hooks.on("updateActor", (actor, changes) => onUpdateActorDoorPlusOnes(actor, changes));
// Unstoppable: a Heavy fighting on at 0 HP who "would regain HP" clears a mark instead (decided in
// the preUpdate above); this offers the hit points back to whoever healed them.
Hooks.on("updateActor", onUpdateActorUnstoppable);
// We Happy Few: an ally holding Inspiration in a fight, just reduced to 0 HP, is asked whether to keep 1 HP
// instead, on their own screen; the walkthrough above waits for the answer (inspiration-flow.js).
Hooks.on("updateActor", onUpdateActorInspirationAtZero);

// The Heavy's own blood spilled: a Heavy who loses HP and stays up is asked, on their own screen,
// whether they lose themselves in battle. See module/combat/battle-joy-offer.js.
installBattleJoyOnHurt();
// And the other end of it: the fight over, a Heavy still raging is asked to roll +CON.
installBattleJoyEnd();
// The Marshal going into battle: Stentorian's Command and Front Line Leader's Presence, offered full.
installBattleHolds();
// The Heavy's Situational Awareness: a fight breaking out reminds them of the one question it lets them ask.
installSituationalAwareness();

// The other side of the same moment. A monster reduced to 0 HP has no move to face: it is out of
// the fight, so the GM's client marks it there and then — core's own `defeated`, which is the skull
// on its token and the struck-through row in whichever tracker the world is running. Registered
// here rather than inside registerFightTab because the mark is core's and reads the same with the
// Fight tab off. See module/fight/out-of-the-fight.js.
installOutOfTheFight();

// Every card, ours or core's, is dated on the server's clock, so cardTime compares with serverNow().
Hooks.on("preCreateChatMessage", stampCardTime);

// -- CHAT SPEAKER: ALIAS AND DEATH -----------------------------
// Two stamps a character's message carries from the moment it is created: the playbook in the
// speaker's name, and — for a PC past the Last Door — the kind of death behind them, which the
// render pass turns into the fringe under the card. Both are written in one updateSource so a
// message costs one source edit, not two.
Hooks.on("preCreateChatMessage", (message) => {
	const actor = speakerActor(message);
	if (!actor || actor.type !== "character") return;

	const changes = {};
	// The same long name the Actors sidebar and the steading's roster show — including the
	// Would-Be Hero's mid-campaign rename, which this used to miss by reading the stored
	// playbook name directly (a crossed-off hero spoke as "Would-Be" forever).
	const fullName = characterFullName(actor);
	if (fullName !== actor.name) changes["speaker.alias"] = fullName;
	Object.assign(changes, deathDripStamp(actor) ?? {});

	if (Object.keys(changes).length) message.updateSource(changes);
});

// -- BLIND / PRIVATE ROLLS -------------------------------------
// Our roll cards print the rolled total (and result tier) in the message flavor,
// which Foundry renders for everyone regardless of whether the roll's result is
// visible to them. So for a viewer who isn't allowed to see the result (blind GM
// rolls, private rolls), drop our card entirely: that lets the `:has(.stonetop-roll-card)`
// rule stop hiding Foundry's own native dice block, which renders as a "??? = ?"
// hidden-roll placeholder. Runs before the button-wiring hooks below so they no-op.
function _chatStripBlindRoll(message, html) {
	if (message.isContentVisible) return;
	html.querySelector(".stonetop-roll-card")?.remove();
}

// -- CHAT-CARD PROSE TREATMENT ---------------------------------
function _chatProseTreatment(message, html) {
	markQuestionBullets(html);
	// Swap inline ◇/◆/○/●/□ ASCII for this system's styled glyphs in our chat-card
	// prose — matching the sheets and journals. The shared container list only names
	// our own cards, so a literal glyph someone types in chat is left alone.
	wrapGlyphTextContainers(html);
}

// -- STARTUP CARD: OPEN WELCOME GUIDE --------------------------
// The new-install welcome card carries a button into the first-session guide.
// The card is visible to everyone, but the guide is a GM tool, so hide it for
// players and wire it up for the GM.
function _chatWireStartupWelcome(message, html) {
	const btn = html.querySelector(".stonetop-startup-open-welcome");
	if (!btn) return;
	// The Tutorial's button is everybody's: its lessons are a player's as much as a GM's. A card posted
	// while the Tutorial was switched on loses it once it is off.
	const tutorial = html.querySelector(".stonetop-startup-open-tutorial");
	if (isTutorialEnabled()) tutorial?.addEventListener("click", () => game.stonetop?.openTutorial?.());
	else tutorial?.remove();
	if (!game.user.isGM) { btn.style.display = "none"; return; }
	btn.addEventListener("click", () => game.stonetop?.openWelcome?.());
}

// -- ART-IMPORT REMINDER CARD: LAUNCH IMPORT MACRO -------------
// Both whispered GM cards that launch the Import Book Art macro carry this button: the one-time
// "Import Your Book Art" reminder for a world that never imported, and "Finish Your Art Import"
// for one whose run fell short of the manifest (hooks/Ready.js _postBook2ArtReminderOnce and
// _offerPartialArtImportOnce). They are mutually exclusive by construction — one needs no art on
// disk, the other needs some — so a single generic wiring serves both and a third card offering
// the same macro would need no change here.
// GM-only cards, but hide/guard the button for players defensively like the startup card.
function _chatWireBook2ArtReminder(message, html) {
	const btn = html.querySelector(".stonetop-import-art-open");
	if (!btn) return;
	if (!game.user.isGM) { btn.style.display = "none"; return; }
	btn.addEventListener("click", () => game.stonetop?.importBookArt?.());
}

// -- SHEET LAYOUT OFFER CARD ----------------------------------
// The card that tells an upgraded world its sheets stayed on the classic layout, and the
// one offering the way back that pressing its button posts (utils/sheet-layout.js). One
// handler for both: the target layout rides on the button's data-layout.
//
// The setting it writes is world-scoped, so this really is GM-only rather than defensively
// so; the card is whispered to GMs, and the footer points everyone else at their own row in
// Configure Settings.
//
// There is ONE such card per world and the flip EDITS it, so pressing the button rewrites the
// very card it sits on — headline, prose and button all flip to the other direction. Which is
// why nothing here has to report success: the update re-renders the message, this handler runs
// again on the new markup, and the button the user is looking at is already the way back. Only
// the failure path touches the DOM (re-enable), and the in-flight disable is there so a double
// click cannot start a second write against a card that is about to be replaced.
function _chatWireLayoutSwitch(message, html) {
	const btn = html.querySelector(".stonetop-layout-switch");
	if (!btn) return;
	if (!game.user.isGM) { btn.style.display = "none"; return; }
	btn.addEventListener("click", async () => {
		if (btn.disabled) return;
		btn.disabled = true;
		const { setWorldSheetLayout } = await import("./module/utils/sheet-layout.js");
		if (await setWorldSheetLayout(btn.dataset.layout)) return;
		btn.disabled = false;   // refused (not a GM after all) - leave the card usable
	});
}

// -- REBUILD BOOK ART CARD -------------------------------------
// The one-time offer to cut the finer pictures — People detail portraits, square faces and
// creature token squares — out of art the GM already imported (hooks/Ready.js
// _offerBookArtRebuildOnce). Runs in the browser off files already on disk, so it needs no PDF —
// but it does write files, hence GM-only. Disable the button while it runs so an impatient second
// click can't start a duplicate pass over the same 200-odd images.
function _chatWireRebuildCrops(message, html) {
	const btn = html.querySelector(".stonetop-rebuild-crops-run");
	if (!btn) return;
	if (!game.user.isGM) { btn.style.display = "none"; return; }
	btn.addEventListener("click", async () => {
		if (btn.disabled) return;
		const { runBookArtRebuildFromButton } = await import("./module/book2-art/run-rebuild.js");
		// Owns the disable, the counting spinner, the notification and the restore-on-error;
		// what is left here is only what this card says once the run is over.
		const res = await runBookArtRebuildFromButton(btn);
		if (!res) return;   // threw — the label is already back
		if (res.failed) {
			// A partial run leaves work undone, so the card has to stay usable: pressing it
			// again re-plans from disk, which now skips everything just written and retries
			// only the parents that failed. Latching it closed on "Rebuilt N" would make a
			// reload the only way back to the remainder.
			btn.disabled = false;
			btn.innerHTML = `<i class="fas fa-rotate-right" aria-hidden="true"></i> Retry ${res.failed}`;
		} else {
			btn.innerHTML = `<i class="fas fa-check" aria-hidden="true"></i> Rebuilt ${res.written}`;
		}
	});
}

// -- MOVE DESCRIPTION TOGGLE -----------------------------------
function _chatWireDescToggle(message, html) {
	wireDescToggle(html);
}

// -- DEBILITY DISADVANTAGE ANNOTATION -------------------------
// When a roll was penalised by a debility, annotate the
// "Disadvantage" condition in the chat card with the debility name.
function _chatAnnotateDebility(message, html) {
	const opts = message.rolls?.[0]?.options ?? {};
	const { stonetopDebility: debility, stonetopDebilityTooltip: tooltip } = opts;
	if (!debility) return;
	const pill = html.querySelector(".stonetop-roll-card .stonetop-condition-disadvantage");
	if (pill) {
		const hint = tooltip
			? `<span class="stonetop-debility-hint" data-tooltip="${tooltip}" data-tooltip-direction="UP">${debility}</span>`
			: debility;
		pill.innerHTML = `Disadvantage (${hint})`;
	}
}

// -- ROLL RESULT SHIFTING --------------------------------------
function _chatWireRollShifting(message, html) {
	// Only actual roll results can be shifted (_onRollShift operates on message.rolls).
	// Skip roll-less cards that merely reuse the .stonetop-card-buttons row — the
	// "ask the most hopeful to roll" prompt and the Become-a-Hero prompt — so they
	// don't get dead Shift Up/Down buttons injected.
	if (!message.rolls?.length) return;
	const cardButtons = html.querySelector(".stonetop-roll-card .stonetop-card-buttons");
	if (!cardButtons) return;

	// Shift Up/Down is a GM-only tool for bumping a roll's tier, and off by default —
	// most tables never touch it. When disabled, don't inject or reveal the buttons, and
	// hide any the roll card pre-rendered; the shared .stonetop-card-buttons row is left
	// for Burn Brightly (wired next) to claim if the owner qualifies.
	// Not on any 0-HP move's card, Death's Door included (deaths-door.js#isZeroHpMoveCard): its window
	// applies the tier the dice gave and hears nothing after, so a shift would relabel the card under a
	// tier already written to the sheet (a 6- shifted to a 7-9 would still owe a fate there).
	const showShift = game.user.isGM && getSetting("chatShiftButtons") && !isZeroHpMoveCard(message);

	if (showShift && !cardButtons.querySelector("[data-action='shiftUp']")) {
		cardButtons.insertAdjacentHTML("afterbegin", `
			<button data-action="shiftUp">Shift Up</button>
			<button data-action="shiftDown">Shift Down</button>
		`);
	}

	for (const button of cardButtons.querySelectorAll("[data-action='shiftUp'], [data-action='shiftDown']")) {
		button.style.display = showShift ? "" : "none";
		if (showShift) button.addEventListener("click", ev => _onRollShift(ev, message));
	}
	cardButtons.style.display = showShift ? "flex" : "none";
}

// -- BURN BRIGHTLY ---------------------------------------------
// The words live beside the Special Moves tab's (languages/en.json). The Would-Be Hero's Driven background
// has its own tooltip: any 2 XP will do (actors/character/burn-brightly.js).
const BURN_BRIGHTLY_KEY = "stonetop.specialMoves.burnBrightly";

function _chatWireBurnBrightly(message, html) {
	const cardButtons = html.querySelector(".stonetop-roll-card .stonetop-card-buttons");
	if (!cardButtons) return;

	const actor = speakerActor(message);

	if (!actor || actor.type !== "character" || !actor.isOwner) return;

	const alreadyBurned = message.getFlag(SYSTEM_ID, "burnBrightly") ?? false;
	// The world's XP rules, read once: each read is four settings lookups, and this runs on every roll card's render.
	const rules = xpRules();
	if (!alreadyBurned) {
		// Not on a 0-HP move's card while unspent: Death's Door's window offers Burn Brightly before it settles the
		// tier, and Undying's and Dark Succor's apply the tier the dice gave, so a +1 here afterwards would relabel
		// the card and change nothing (deaths-door.js#isZeroHpMoveCard). A spend made there still shows here, spent.
		if (isZeroHpMoveCard(message)) return;
		const xp    = actor.system?.attributes?.xp?.value    ?? 0;
		const level = actor.system?.attributes?.level?.value ?? 1;
		if (!burnBrightlyAffordable(actor, xp, level, rules)) return;
		// Less the XP this card's own miss marked, when the +1 would lift it off the miss: that XP is taken back
		// by the very burn it would pay for (undo-xp-mark.js#missXpTakenByLift). Asked last, as it can read the
		// whole chat log, and on every render of every roll card.
		const lifted = (Number(message.rolls?.at?.(0)?.total) || 0) + 1;
		if (!burnBrightlyAffordable(actor, xp - missXpTakenByLift(message, lifted), level, rules)) return;
	}

	const btn = document.createElement("button");
	btn.className = "stonetop-burn-brightly-btn";
	btn.innerHTML = `<span class="stonetop-burn-brightly-icon"></span> ${escHtml(game.i18n.localize(`${BURN_BRIGHTLY_KEY}.button`))}`;
	btn.dataset.tooltip = game.i18n.localize(`${BURN_BRIGHTLY_KEY}.${burnBrightlyTooltipKey(actor, rules)}`);
	btn.dataset.tooltipDirection = "UP";
	btn.disabled = alreadyBurned;

	cardButtons.appendChild(btn);
	cardButtons.style.display = "flex";

	if (alreadyBurned) return;

	btn.addEventListener("click", async () => {
		btn.disabled = true;
		try {
			// On the card's writer, the GM's client while one is connected (_burnBrightlyOnCard below).
			const done = await pressRollCard(message, BURN_BRIGHTLY_ACTION);
			if (done?.burned || done?.spent) return;
			// The writer says why it refused (_burnBrightlyOnCard): XP is only one of the reasons.
			const refused = { notYours: "notYours", zeroHp: "zeroHp" }[done?.reason] ?? "notEnoughXp";
			ui.notifications.warn(done ? game.i18n.localize(`${BURN_BRIGHTLY_KEY}.${refused}`) : _writerSilent());
			btn.disabled = false;
		} catch (err) {
			console.error("Stonetop | Error burning brightly:", err);
			btn.disabled = false;
		}
	});
}

// -- +1 TO A ROLL JUST MADE ------------------------------------
// The Judge's Diligence (Chronicler of Stonetop) and Sanction (Commune with Aratis), and Many Hands Make
// Light Work: buttons on the roll card that shift its total by one, the way Burn Brightly does. What they
// need from here is the same shift the GM's Shift Up makes. See module/actors/character/roll-boosts.js.
const ROLL_BOOST_DEPS = {
	shiftRoll:  (roll, shift) => _shiftRoll(roll, shift),
	cardFlavor: (flavor, total, formula) => _shiftRollCardFlavor(flavor, total, formula),
	// A shifted Know Things card identifying an arcanum carries the new tier's disclosure, as Shift Up does,
	// and the tier's effects on the roller follow it. On the GM's client for a relayed +1 (BOOST_QUERY).
	afterShift: (message, total) => _resyncRewrittenTotal(message, speakerActor(message), total),
};

// We Happy Few's 1d6 on a plain damage card redraws its total the way a Shift does
// (module/actors/character/inspiration-flow.js#addInspirationDie).
const INSPIRATION_DEPS = {
	cardFlavor: (flavor, total, formula) => _shiftRollCardFlavor(flavor, total, formula),
};

// -- KNOW THINGS: the moves that reach back into a landed roll --
//
// Two Seeker moves act on a Know Things roll AFTER the dice land, so both live on the card:
//   Never at a Loss — "you may choose to not mark XP" on a 6-. The automatic mark was suppressed
//     at roll time (see StonetopItem.roll), so one of these two buttons has to be pressed for the
//     XP to happen at all. Rendered as failure-tier actions, so a GM Shift Up hides them.
//   Logbook — "expend a use ... treat the result as a 10+". Spends a use and pads the roll's
//     shift term up to exactly 10, reusing the same term math the GM's Shift buttons use.
//
// Caveat worth knowing: a later GM Shift Down can take a padded 10 back to 9 and revoke the
// guarantee, because _shiftRollCardFlavor derives the tier from the total (and the bends the roll
// carried) and has no notion of a locked tier. That's a GM overriding a player's spend, which is their call to make.

/** The move a roll card came from, as stamped by StonetopItem.roll. Null for non-move rolls. */
function _cardMoveName(message) {
	return message.getFlag(SYSTEM_ID, "move") ?? null;
}

/**
 * Bring an arcanum's identification up to the card's CURRENT tier.
 *
 * Identifying a face-down arcanum by Knowing Things about it commits its outcome at roll time
 * (_onArcanumKnowThings), which is right for the roll and wrong for everything that rewrites the
 * tier afterwards: the Logbook's "expend a use … treat the result as a 10+" re-labelled the card a
 * Strong Hit and said "You read the card, front and back" while leaving the arcanum front-only with
 * its back still owed — the player spent a limited resource and got exactly what the 7-9 had
 * already given them. A GM Shift Up out of a 6- read the same way, promising a card nobody had
 * been shown. The slug rides on the message (see the roll's messageFlags) so both routes can
 * finish the job here rather than each keeping their own copy of p.440's ladder.
 *
 * UPGRADES ONLY. A Shift Down may take a padded 10 back to 9 — that's a GM overriding a player's
 * spend, and their call — but it cannot un-read a card the player has already been shown, and
 * re-applying the weak hit's outcome would re-open a settled back debt. So a tier at or below what
 * the arcanum already carries writes nothing.
 */
async function _syncArcanumIdentification(message, actor, total) {
	const slug = message.getFlag(SYSTEM_ID, "arcanum");
	const character = actor?.typedActor;
	if (!slug || !character) return;

	// The tier the card COUNTS as, which a roll's own "treat a 7-9 as a 10+" bends (utils/counted-tier.js).
	const key  = cardCountedTier(message, Number(total) || 0, SYSTEM_ID);
	const opts = { stonetopMove: "Know Things" };
	try {
		// What to write is arcana-identify.js's: nothing for a card this character no longer holds (a Shift on
		// an old card after it was removed must not hand it back face-up), nothing a higher tier already gave,
		// and no back debt for a 7-9 on a card whose back is readable already.
		if (!(await identifyArcanumAtTier(character, slug, key, opts))) return;
		actor.sheet?.render(false);
	} catch (err) {
		console.error("Stonetop | Error re-applying the arcanum's identification:", err);
	}
}

/**
 * The same job for an artifact (Book I pp.430-431), which rides on the message as an ITEM ID
 * rather than a pack slug: an artifact is a document the character owns, so there is one to name.
 *
 * Upgrades only, and for the same reason as the arcanum above — a Shift Down must not take back a
 * write-up the player has already read. `setArtifactState` enforces that itself, so this only has
 * to translate the tier and hand it over. A Shift Down that lands on a 6- translates to no state
 * at all and writes nothing, which leaves the artifact exactly as the better roll left it.
 */
async function _syncArtifactIdentification(message, actor, total) {
	const itemId = message.getFlag(SYSTEM_ID, "artifact");
	const character = actor?.typedActor;
	// Seek Insight also stamps `artifact` (so a card can say which thing it was about), but it
	// never settles the ladder — p.430 leaves those answers with the GM. Only Know Things writes.
	if (!itemId || !character || !isKnowThings(_cardMoveName(message))) return;

	const state = artifactStateForTier(cardCountedTier(message, Number(total) || 0, SYSTEM_ID));
	if (!state) return;
	try {
		if (await character.setArtifactState(itemId, state, { upgradeOnly: true })) {
			actor.sheet?.render(false);
		}
	} catch (err) {
		console.error("Stonetop | Error re-applying the artifact's identification:", err);
	}
}

/**
 * Every kind of thing a Know Things roll can be identifying.
 *
 * The two bodies stay separate because they genuinely differ (the arcanum walks p.440's ladder
 * with per-tier skip guards; the artifact hands one state to `setArtifactState`, which enforces
 * upgrade-only itself). What is shared is the DISPATCH: every place that rewrites a roll's total
 * has to re-apply it to whatever the roll was about. Listing them here means a third identifiable
 * thing is one entry rather than another line at each rewrite site — and a rewrite site that
 * forgot one failed silently, promising a 10+ and delivering a 7-9's disclosure.
 */
const IDENTIFY_SYNCERS = [_syncArcanumIdentification, _syncArtifactIdentification];

/** Re-apply a rewritten roll total to whatever that roll was identifying. */
async function _resyncIdentification(message, actor, total) {
	for (const sync of IDENTIFY_SYNCERS) await sync(message, actor, total);
}

/**
 * Everything a roll card's total owes to what it moved, called by every place that rewrites one (a GM's
 * Shift, Burn Brightly, a +1 pressed on the card, a logbook's 10+): what it was identifying, and what its
 * tier did to the roller (We Happy Few's nerves, Prepare a Welcome's Surprise, Commune with Aratis's
 * Sanction, the holy light, Defend's Readiness: actors/character/tier-effects.js), and, for a Would-Be Hero
 * whose card it lifts to a 10+ (as it now COUNTS), the Potential for Greatness reminder the roll itself would
 * have posted, once per card (WouldBeHeroAsterisk.js). And a 12+ line taken on the roll (A Force to Be
 * Reckoned With): its hook runs on a card lifted onto a 12+, and is taken back on one dropped off it.
 */
async function _resyncRewrittenTotal(message, actor, total) {
	await _resyncIdentification(message, actor, total);
	await reconcileTierEffects(message, total, { actor });
	// "On a 12+ you turn the tables" follows the FINAL total, both ways (the user's ruling, 2026-10-18): the
	// note shows with the total (_shiftRollCardFlavor), and its hook, the Would-be it crosses off included,
	// follows here (StonetopCharacter.js#reconcileCriticalOffers).
	try {
		await reconcileCriticalOffers(message, actor, total);
	} catch (err) {
		console.error("Stonetop | Error matching a rewritten roll's 12+ lines:", err);
	}
	// "On a miss, mark XP" follows the total the card now shows (roll-engine.js#reconcileMissXp).
	try {
		await reconcileMissXp(message, total, { actor });
	} catch (err) {
		console.error("Stonetop | Error matching a rewritten roll's miss XP:", err);
	}
	try {
		await remindPotentialForGreatnessOnCard(message, actor, total);
	} catch (err) {
		console.error("Stonetop | Error reminding of Potential for Greatness after a rewritten roll:", err);
	}
	// A Clash moved down onto a 6- suffers the enemy's attack it never took; one lifted off a 6- keeps the
	// blow it already took, and its Confirm strikes no second one (combat/attack-flow.js#reconcileClashCounter).
	try {
		await reconcileClashCounter(message, actor, total);
	} catch (err) {
		console.error("Stonetop | Error matching a rewritten Clash's counter-attack:", err);
	}
	// And an ORDERED Clash's, struck once per order card (fight/follower-order-attack.js, audit FOE-1).
	try {
		await reconcileOrderedClashCounter(message, actor, total);
	} catch (err) {
		console.error("Stonetop | Error matching a rewritten ordered Clash's counter-attack:", err);
	}
}

// Impetuous Youth's "give it your all" (actors/character/impetuous-youth.js): the same lift every other
// rewrite makes, and "you get hurt" rolls its 2d4 at the hero on the move-option damage card.
const IMPETUOUS_YOUTH_DEPS = {
	...ROLL_BOOST_DEPS,
	hurt: actor => rollOptionDamage(actor, { move: IMPETUOUS_YOUTH.label, damage: HURT_DAMAGE }),
};
// The same hands for Death's Door's own window, which offers Burn Brightly and giving it your all before it
// settles the tier, and rewrites its card through them (utils/roll-rewrite.js, dialogs/DeathsDoorDialog.js).
registerRollRewrite(IMPETUOUS_YOUTH_DEPS);

// -- A CARD'S DICE, REWRITTEN ON ONE CLIENT ---------------------
// The presses that rewrite a roll card and had no relay of their own, run on the card's writer: here for a GM
// (or a player on their own card with no GM connected), on the primary GM's client for every other player's
// press (utils/roll-card-writer.js). Each checks the asker plays the character speaking the card.
const BURN_BRIGHTLY_ACTION = "burnBrightly";
const KNOW_THINGS_UPGRADE_ACTION = "knowThingsUpgrade";
// What a press says when the GM's client did not answer: nothing was spent, and the button comes back.
const _writerSilent = () => game.i18n.localize("stonetop.rollCard.writerSilent");

/** The character speaking the card, when `user` plays them. */
function _cardCharacterFor(message, user) {
	const actor = speakerActor(message);
	return actor?.type === "character" && actor.testUserPermission?.(user, "OWNER") ? actor : null;
}

registerRollCardAction(BURN_BRIGHTLY_ACTION, ({ message, user }) => _burnBrightlyOnCard(message, user));
registerRollCardAction(GIVE_IT_ALL_ACTION, async ({ message, user, data }) => {
	const actor = _cardCharacterFor(message, user);
	// No `hurt`: the presser rolls the 2d4 on their own client once this answers (impetuous-youth.js#rollGiveItAllHurt).
	// `press` marks the card with this press, so a presser whose answer never came back can tell it landed.
	return !!actor && giveItAll(message, actor, data?.cost, { ...IMPETUOUS_YOUTH_DEPS, hurt: null, press: data?.press ?? null });
});
registerRollCardAction(KNOW_THINGS_UPGRADE_ACTION, ({ message, user, data }) => _upgradeKnowThings(message, user, data?.source));

/**
 * Burn Brightly from the roll card's button: the one spend (deaths-door-relay.js#burnBrightlyOnDoorCard), the XP
 * inside the write queue, then the +1 through the same dice-term math and card redraw the ± roll-shift buttons
 * use. Not on a 0-HP move's card (see _chatWireBurnBrightly). `{burned}`, or `{spent}` when the card was burned
 * already. A refusal carries its `reason` ("notYours", "zeroHp", "xp"), so the button does not blame the XP for
 * every one of them.
 */
async function _burnBrightlyOnCard(message, user) {
	const actor = _cardCharacterFor(message, user);
	if (!actor) return { burned: false, reason: "notYours" };
	if (isZeroHpMoveCard(message)) return { burned: false, reason: "zeroHp" };
	if (message.getFlag(SYSTEM_ID, "burnBrightly")) return { burned: false, spent: true };
	const burned = await burnBrightlyOnDoorCard(message, actor, ROLL_BOOST_DEPS);
	return burned ? { burned: true } : { burned: false, spent: !!message.getFlag(SYSTEM_ID, "burnBrightly"), reason: "xp" };
}


function _chatWireKnowThings(message, html) {
	const card = html.querySelector(".stonetop-roll-card");
	if (!card || !isKnowThings(_cardMoveName(message))) return;
	const actor = speakerActor(message);
	if (!canRewriteCard(message, actor)) return;
	_wireNeverAtALoss(message, html, actor);
	_wireLogbook(message, html, actor, card);
}

// The two failure-tier buttons. The choice latches on the message so a re-render (or a second
// click) can't mark the XP twice.
function _wireNeverAtALoss(message, html, actor) {
	const buttons = html.querySelectorAll(".stonetop-know-things-xp");
	if (!buttons.length) return;
	// The latch is the generic miss-XP choice (undo-xp-mark.js#MISS_XP_CHOICE_FLAG), which a rewrite lifting
	// the card off the miss takes off with the XP; an old card's Know Things latch reads the same.
	const chosen = missXpChoice(message);
	for (const btn of buttons) {
		if (chosen) {
			btn.disabled = true;
			btn.classList.toggle("is-chosen", btn.dataset.choice === chosen);
			continue;
		}
		btn.addEventListener("click", async () => {
			for (const b of buttons) b.disabled = true;
			const choice = btn.dataset.choice;
			let latched = false;
			try {
				await message.setFlag(SYSTEM_ID, MISS_XP_CHOICE_FLAG, choice);
				latched = true;
				// Tied to the card, so a Logbook's 10+, a Burn Brightly or a Shift that lifts it off the miss takes
				// the XP back and offers the choice again (roll-engine.js#markMissXpByChoice), and its receipt goes
				// where the roll went.
				if (choice === "mark") return void await markMissXpByChoice(message, actor, "Know Things");
				await ChatMessage.create({
					content: moveChatCard("Never at a Loss",
						`<p><strong>${escHtml(actor.name)}</strong> declines the XP. The GM tells them nothing`
						+ ` interesting or useful about the subject &mdash; but does tell them how they could learn more.</p>`),
					speaker: ChatMessage.getSpeaker({ actor }),
				});
			} catch (err) {
				console.error("Stonetop | Error resolving Never at a Loss:", err);
				// Take the latch back off. It is written FIRST so a second click (or a re-render
				// arriving mid-flight) cannot mark the XP twice — but that also means a failure
				// after it lands leaves the choice recorded and the XP unmarked, with both buttons
				// rendering disabled from here on and no way to ask again. Re-enabling the DOM is
				// not enough on its own: the next render reads the flag, not these buttons.
				if (latched) {
					await message.unsetFlag(SYSTEM_ID, MISS_XP_CHOICE_FLAG)
						.catch(e => console.error("Stonetop | Could not release the Never at a Loss latch:", e));
				}
				for (const b of buttons) b.disabled = false;
			}
		});
	}
}

// "expend a use ... treat the result as a 10+". Two things buy it: the Logbook move and the
// books & scrolls possession, each offered while the card is still below a strong hit and its
// track still has a use in it. Spending either settles the card, so both buttons go with it.
// "A Know Things roll you JUST made": only on the character's newest Know Things card, never on
// an old miss further up the log (_isLatestKnowThingsCard).
function _wireLogbook(message, html, actor, card) {
	if (message.getFlag(SYSTEM_ID, "knowThingsUpgrade")) return;
	if (_knowThingsCountsAsStrongHit(message)) return;
	// The tracks first: most characters hold none of them, and reading them is cheaper than walking the log.
	const offers = _knowThingsUpgradeSources(actor)
		.map(source => ({ source, uses: source.read() }))
		.filter(({ uses }) => uses && uses.left > 0);
	if (!offers.length) return;
	if (!_isLatestKnowThingsCard(message)) return;

	const cardButtons = card.querySelector(".stonetop-card-buttons");
	if (!cardButtons) return;
	for (const { source, uses } of offers) {
		const btn = document.createElement("button");
		btn.className = "stonetop-logbook-btn";
		btn.innerHTML = `<i class="fas ${source.icon}" aria-hidden="true"></i> ${escHtml(source.button)}`;
		btn.dataset.tooltip = source.tooltip?.(uses)
			?? `Expend a use (${uses.left} of ${uses.max} left) to ignore this roll and treat the result as a 10+.`;
		btn.dataset.tooltipDirection = "UP";
		cardButtons.appendChild(btn);
		cardButtons.style.display = "flex";
		btn.addEventListener("click", () => _spendKnowThingsUpgrade(message, actor, cardButtons, btn, source));
	}
}

// Each speaker's newest Know Things roll card, as the log last said it: walked once per speaker, not once per
// card drawn, which on a long log's load made every one of their cards walk the whole log again. A card made
// or deleted forgets only its speaker's; an edit only when it could change the answer (its roll, its move
// stamp, who spoke it), since card flags are written all the time and each clear meant a walk.
const _latestKnowThings = new Map();
for (const hook of ["createChatMessage", "deleteChatMessage"]) Hooks.on(hook, message => _latestKnowThings.delete(message.speaker?.actor));
Hooks.on("updateChatMessage", (message, changes) => {
	if ("speaker" in changes) return _latestKnowThings.clear();
	if ("rolls" in changes || foundry.utils.hasProperty(changes, `flags.${SYSTEM_ID}.move`)) _latestKnowThings.delete(message.speaker?.actor);
});

/**
 * Whether `message` is the newest Know Things roll card its speaker made (know-things.js#latestKnowThingsCard).
 * Drawing reads the remembered answer; a card NEWER than the one remembered asks the log again, since a new
 * card can draw before the hook that clears it. `fresh` always asks the log: the spend's own check.
 */
function _isLatestKnowThingsCard(message, { fresh = false } = {}) {
	const actorId = message.speaker?.actor;
	let latest = fresh ? undefined : _latestKnowThings.get(actorId);
	if (latest === undefined || (message.timestamp ?? 0) > (latest?.timestamp ?? -Infinity)) {
		// Read from the newest end, stopping at the first match: a copy of the references is cheaper than
		// testing every card in a long log, and the card asked about is nearly always at the bottom.
		latest = latestKnowThingsCard(game.messages?.contents ?? [], actorId) ?? null;
		if (actorId) _latestKnowThings.set(actorId, latest);
	}
	return latest?.id === message.id;
}

/**
 * What can turn a Know Things roll into a 10+, each read and spent through the store it lives
 * in. The two use tracks count uses SPENT, so expending one increments; the Itinerant Mystic's
 * Enigma is a count HELD (enigma.js), so its spend takes one off, and it says its own tooltip and
 * chat line since it is not "a use" of anything.
 */
function _knowThingsUpgradeSources(actor) {
	return [
		{
			key: LOGBOOK, title: "Logbook", icon: "fa-book", button: "Consult your logbook",
			noun: "their logbook", empty: "Your logbook has no uses left.",
			read:  () => logbookUses(actor, actor.typedActor?.moveResources?.getMoveResources?.() ?? {}),
			// Routed through the class that owns the move-track storage shape — the same door the
			// sheet's pips use — so the flag path is spelled out in one place. Attributed for the
			// ledger.
			spend: now => actor.typedActor.moveResources.setUses(LOGBOOK, now.spent + 1, { stonetopMove: LOGBOOK }),
		},
		{
			key: BOOKS_AND_SCROLLS.slug, title: "Books & Scrolls", icon: "fa-scroll", button: "Consult your books & scrolls",
			noun: "their collection", empty: "Your books & scrolls have no uses left.",
			read:  () => possessionTrackUses(_possessionFlags(actor), BOOKS_AND_SCROLLS),
			spend: now => actor.typedActor.possessions.setUses(BOOKS_AND_SCROLLS.slug, now.spent + 1),
		},
		// "Spend Enigma 1-for-1 to: ... Know Things as if you rolled a 10+, drawing on what you learned
		// while away." Null (no button) for anyone but an Itinerant Mystic; none at 0 held.
		{
			key: ENIGMA_KEY, title: game.i18n.localize("stonetop.lightbearer.enigma.title"), icon: "fa-route",
			button: game.i18n.localize("stonetop.lightbearer.enigma.knowThings.button"),
			noun: "their wanderings", empty: game.i18n.localize("stonetop.lightbearer.enigma.knowThings.empty"),
			read:  () => enigmaUses(actor),
			spend: () => spendEnigma(actor),
			tooltip: uses => game.i18n.format("stonetop.lightbearer.enigma.knowThings.tooltip", { held: uses.left }),
			spentLine: now => game.i18n.format("stonetop.lightbearer.enigma.knowThings.spent",
				{ name: escHtml(actor.name), held: now.left - 1 }),
		},
	];
}

async function _spendKnowThingsUpgrade(message, actor, cardButtons, btn, source) {
	btn.disabled = true;
	try {
		// Re-read at click time: the track may have been spent elsewhere since this rendered.
		const now = source.read();
		if (!now || now.left <= 0) {
			ui.notifications.warn(source.empty);
			return;
		}
		// On the card's writer, the GM's client while one is connected (_upgradeKnowThings below).
		const done = await pressRollCard(message, KNOW_THINGS_UPGRADE_ACTION, { source: source.key });
		if (!done?.upgraded) {
			ui.notifications.warn(!done ? _writerSilent() : done.empty ? source.empty
				: done.stale ? "Only the Know Things roll you just made can be treated as a 10+." : "This roll is already a 10+.");
			// Only a press nobody answered can be tried again: a refusal is the card or the track saying no.
			btn.disabled = !!done;
			return;
		}
		// The other source's button, if any: the card is a 10+ now, with nothing left to buy.
		for (const other of cardButtons.querySelectorAll(".stonetop-logbook-btn")) other.disabled = true;
		actor.sheet?.render(false);
	} catch (err) {
		console.error(`Stonetop | Error consulting ${source.noun}:`, err);
		btn.disabled = false;
	}
}

/**
 * A Know Things upgrade on the card's writer: in the card's turn, one use of `sourceKey` spent and the roll padded
 * to exactly 10, for the character speaking the card when `user` plays them. `{upgraded}`; `{empty}` when the
 * track has no use left; `{stale}` when a newer Know Things card of theirs has replaced it; none of them when the
 * card is already settled at 10+.
 */
async function _upgradeKnowThings(message, user, sourceKey) {
	const actor = _cardCharacterFor(message, user);
	const source = actor ? _knowThingsUpgradeSources(actor).find(s => s.key === sourceKey) : null;
	if (!source) return { upgraded: false };
	return inCardTurn(message, async () => {
		if (message.getFlag(SYSTEM_ID, "knowThingsUpgrade") || _knowThingsCountsAsStrongHit(message)) return { upgraded: false };
		// A button left on a card a newer Know Things roll has since replaced: not the roll "you just made".
		if (!_isLatestKnowThingsCard(message, { fresh: true })) return { upgraded: false, stale: true };
		const now = source.read();
		if (!now || now.left <= 0) return { upgraded: false, empty: true };
		await source.spend(now);
		// Pad to exactly 10. _shiftRoll only steps by one, and stopping at 10 keeps the card
		// off the 12+ "critical" label a bigger pad would earn. Its afterShift (_resyncRewrittenTotal):
		// if this roll was identifying an arcanum or an artifact, the 10+ the use just bought has to
		// actually hand the thing over, since the outcome was committed when the dice landed.
		await writeCardRoll(message, async shifted => { while (shifted.total < STRONG_HIT_TOTAL) await _shiftRoll(shifted, 1); },
			ROLL_BOOST_DEPS, { flags: { [SYSTEM_ID]: { knowThingsUpgrade: source.key } } });
		await ChatMessage.create({
			content: moveChatCard(source.title, source.spentLine ? `<p>${source.spentLine(now)}</p>`
				: `<p><strong>${escHtml(actor.name)}</strong> consults ${source.noun} and expends a use`
				+ ` (${now.left - 1} of ${now.max} left), treating that roll as a 10+.</p>`),
			speaker: ChatMessage.getSpeaker({ actor }),
		});
		return { upgraded: true };
	});
}

/**
 * Whether a rolled card COUNTS as a 6- now: its (shifted) total, bent by the rules stamped on it (a "count a miss
 * as a 7-9" lifts it off the miss, counted-tier.js). A card with no roll has not missed.
 */
function _invokeCardMissed(message) {
	return cardTierNow(message, SYSTEM_ID) === "failure";
}

/**
 * Whether a Know Things card already COUNTS as a 10+ (its shifted total, or a 7-9 a rule on the card treats as a
 * 10+), so a Logbook or books & scrolls use would buy nothing. A card with no roll has nothing to upgrade.
 */
function _knowThingsCountsAsStrongHit(message) {
	const tier = cardTierNow(message, SYSTEM_ID);
	return tier == null || tier === "success";
}

/** The `possessions` flag bag a possession track is read from, off a bare Actor. */
function _possessionFlags(actor) {
	const possessions = new StonetopFlags(actor, "possessions");
	return { selected: possessions.getFlag("selected") ?? [], uses: possessions.getFlag("uses") ?? {} };
}

// -- HOLY RELICS: A USE IN LIEU OF A CONSEQUENCE ----------------
/**
 * The Lightbearer's holy relics (○○○ uses): "if you have one in inventory when you Invoke the Sun
 * God, you can mark a use in lieu of choosing a consequence." Invoke the Sun God's roll card lists
 * the consequences to choose on a 7+, so the relic is offered there, as the Logbook is on a Know
 * Things card. One use for each consequence the PLAYER owes (invoke-consequences.js#holyRelicOffers):
 * their pick from the list on a 7+ (none on a Glorious Servant's 10+; the GM's pick on a 7-9 is still
 * theirs to make), and the extra one Empowered Invocations chose before the roll, on any result, which
 * a relic cancels. The card counts the uses it has had (HOLY_RELIC_FLAG), so every client shows the
 * same card, and each button goes once what it stands in for is paid or the track is empty.
 *
 * Wielder of the White Flame's "Invoke the Sun God right now as if you rolled a 10+" posts a card with
 * the 10+'s list and no roll (invoke-consequences.js#invokeCardChoosesConsequence), so the relic goes
 * in that card's own action row: it has no shared button row, and making one would invite a Shift and
 * a Burn Brightly onto a card with no roll to shift.
 */
function _chatWireHolyRelics(message, html) {
	const tenPlus = !!message.getFlag(SYSTEM_ID, TEN_PLUS_FLAG);
	const card = html.querySelector(tenPlus ? ".stonetop-chat-move" : ".stonetop-roll-card");
	if (!card || _cardMoveName(message) !== INVOKE_THE_SUN_GOD) return;
	if (card.querySelector(".stonetop-holy-relic-btn")) return;
	const actor = speakerActor(message);
	const total = message.rolls?.at(0)?.total ?? null;
	// A 6- has no list for the player to choose from (the GM says what happens), but an Empowered
	// consequence chosen before the roll is owed on it all the same.
	const owed = holyRelicOffers(message, actor, { total });
	if (!owed.list && !owed.prePick) return;
	if (!canRewriteCard(message, actor)) return;
	const relics = possessionTrackUses(_possessionFlags(actor), HOLY_RELICS);
	if (!relics || relics.left <= 0) return;
	// Found (or, on the 10+ card, made) only now that there is a button to put in it.
	const cardButtons = tenPlus ? invokeActionRow(html) : card.querySelector(".stonetop-card-buttons");
	if (!cardButtons) return;

	const i18n = (key, data) => game.i18n.format(key, data);
	// One button per kind still owed: the player's pick from the list, and the Empowered consequence.
	const kinds = [...(owed.list > 0 ? [false] : []), ...(owed.prePick ? [true] : [])];
	const buttons = kinds.map(prePick => {
		const btn = document.createElement("button");
		btn.className = "stonetop-logbook-btn stonetop-holy-relic-btn";
		btn.dataset.prePick = prePick ? "1" : "";
		btn.innerHTML = `<i class="fas fa-sun" aria-hidden="true"></i> ${escHtml(i18n(prePick ? "stonetop.invocations.relicButtonEmpowered" : "stonetop.invocations.relicButton"))}`;
		btn.dataset.tooltip = i18n(prePick ? "stonetop.invocations.relicTooltipEmpowered" : "stonetop.invocations.relicTooltip",
			{ left: relics.left, max: relics.max });
		btn.dataset.tooltipDirection = "UP";
		cardButtons.appendChild(btn);
		return btn;
	});
	cardButtons.style.display = "flex";

	for (const btn of buttons) {
		const prePick = btn.dataset.prePick === "1";
		btn.addEventListener("click", async () => {
			const who = speakerActor(message);
			// The count is a flag on the CARD, which only the GM or whoever posted it may write.
			if (!who?.isOwner || who.type !== "character" || !canUserWriteCard(message, game.user, { whenUnknown: !!game.user?.isGM })) {
				ui.notifications.warn(game.i18n.localize("stonetop.invocations.relicNoPermission"));
				return;
			}
			for (const b of buttons) b.disabled = true;
			// The track found empty at click time: nothing left to mark, so the buttons go rather than come back.
			let usedUp = false;
			try {
				const done = await settleHolyRelic(message, who, { prePick, total, spend: async () => {
					// Re-read at click time: the track may have been marked elsewhere since this rendered.
					const now = possessionTrackUses(_possessionFlags(who), HOLY_RELICS);
					if (!now || now.left <= 0) {
						ui.notifications.warn(game.i18n.localize("stonetop.invocations.relicNone"));
						usedUp = true;
						return false;
					}
					await who.typedActor.possessions.setUses(HOLY_RELICS.slug, now.spent + 1);
					await ChatMessage.create({
						content: moveChatCard("Holy Relics", `<p>${i18n(prePick ? "stonetop.invocations.relicMarkedEmpowered" : "stonetop.invocations.relicMarked",
							{ name: escHtml(who.name), left: now.left - 1, max: now.max })}</p>`),
						speaker: ChatMessage.getSpeaker({ actor: who }),
					});
					return true;
				} });
				if (done) {
					// The card re-renders off its own flag writes and draws whatever is still owed.
					for (const b of buttons) b.remove();
					for (const sheet of Object.values(who.apps ?? {})) sheet.render(false);
					return;
				}
			} catch (err) {
				console.error("Stonetop | Error marking a holy relic:", err);
			}
			if (usedUp) for (const b of buttons) b.remove();
			else for (const b of buttons) b.disabled = false;
		});
	}
}


// -- REQUISITION: apply miss cost from the roll card ------------
// Whose Actor a card acts on now lives in utils/speaker-actor.js (`speakerActor`), which carries
// the account of why a character does not resolve the way a goblin does — and, being a module of
// its own rather than a local in this hook-registering entry point, can be tested.

/**
 * Wire a one-shot steading button on a chat card — or a group of them that settle together.
 *
 * The skeleton every such button needs, written once: latch on a flag stamped on the MESSAGE
 * (one card is one use of the move, however many clients render it), disable while the write
 * is in flight, refuse politely without permission, go through StonetopSteading so the write
 * lands in BOTH `system.*` and the mirrored steading flag the sheet actually reads from (a raw
 * `actor.update` of `system.*` alone leaves the mirror stale and the change invisible), then
 * re-render the steading's open sheets and say what happened. The card is latched BEFORE the work
 * (card-latch.js#withLateStampLatch), so a client that can pay but cannot write the card never pays
 * twice; any throw gives the latch and the buttons back.
 *
 * @param {ChatMessage} message
 * @param {HTMLElement[]} btns          the buttons; they enable and disable as one
 * @param {object} opts
 * @param {string} opts.flag            message flag that latches the card as used
 * @param {Function} opts.onSettled     (storedFlag, btns) => void, relabels an already-used card;
 *                                      `storedFlag` is `true` while the work is in flight
 * @param {string} opts.warn            what to say to someone without permission
 * @param {string} opts.errorNote       console context if the write throws
 * @param {Function} opts.run           (subject, btn) => {stamp?, notice?, abort?} — does the work
 * @param {string} [opts.actorType]     which actor subtype may press it; "stonetop" by default
 * @param {Function} [opts.subject]     actor => what `run` is handed; a StonetopSteading by default
 *
 * `abort: true` from `run` means it declined to do anything: the buttons come back and the card's
 * latch is taken off again, which is what a purse that emptied between render and click needs.
 */
function _wireSteadingCardButtons(message, btns, {
	flag, onSettled, warn, errorNote, run,
	actorType = "stonetop",
	subject = actor => new StonetopSteading(actor),
}) {
	if (!btns.length) return;

	const already = message.getFlag(SYSTEM_ID, flag);
	if (already) {
		for (const b of btns) b.disabled = true;
		onSettled(already, btns);
		return;
	}

	for (const btn of btns) {
		btn.addEventListener("click", async () => {
			try {
				const actor = speakerActor(message);
				if (!actor?.isOwner || actor.type !== actorType) {
					ui.notifications.warn(warn);
					return;
				}
				// The latch is a flag on the CARD, which only the GM or whoever posted it may write. Owning
				// the actor is not enough: a player pressing a button on a card the GM posted for them would
				// have the latch's write throw, and nothing but the console would say so.
				if (!canUserWriteCard(message, game.user, { whenUnknown: !!game.user?.isGM })) {
					ui.notifications.warn(game.i18n.localize("stonetop.rollCard.notCardWriter"));
					return;
				}
				const done = await withLateStampLatch(message, flag, btns, () => run(subject(actor), btn));
				if (!done) return;
				for (const sheet of Object.values(actor.apps ?? {})) sheet.render(false);
				if (done.notice) ui.notifications.info(done.notice);
			} catch (err) {
				console.error(`Stonetop | ${errorNote}:`, err);
				for (const b of btns) b.disabled = false;
			}
		});
	}
}

// Requisition's 6- take: its Fortunes through Meet with Disaster's floor, and the asset the card names
// marked out (actors/steading/steading-card-actions.js). The 10+/7-9 take from the steading's own window
// marks the asset out alone. A character's Requisition window stamps the same miss flag when its Take
// pays the cost, so the card cannot charge it twice.
function _chatWireRequisitionMissCost(message, html) {
	const btn = html.querySelector(".stonetop-requisition-miss-cost");
	_wireSteadingCardButtons(message, btn ? [btn] : [], {
		flag: REQUISITION_MISS_COST_FLAG,
		onSettled: (_already, [b]) => { b.textContent = "Miss cost applied"; },
		warn: "You need permission to update the steading's Fortunes.",
		errorNote: "Error applying Requisition miss cost",
		run: (steading, b) => settleRequisitionMiss(steading, { asset: assetFromButton(b) }),
	});
	const take = html.querySelectorAll(".stonetop-requisition-take-asset");
	_wireSteadingCardButtons(message, [...take], {
		flag: "requisitionAssetTaken",
		onSettled: (_already, btns) => { for (const b of btns) b.textContent = "Taken"; },
		warn: "You need permission to update the steading's assets.",
		errorNote: "Error marking a requisitioned asset out",
		run: (steading, b) => takeRequisitionedAsset(steading, { asset: assetFromButton(b) }),
	});
}

// -- A STEADING MOVE'S FORTUNES, from its card --------------------
// Muster's cost when it was left to the card, its pitch-in give-back, and Pull Together's 7-9
// "reduce Fortunes by 1": one latch each, the writes in actors/steading/steading-card-actions.js.
function _chatWireSteadingFortunes(message, html) {
	for (const action of STEADING_FORTUNES_CARD_ACTIONS) {
		const btns = [...html.querySelectorAll(action.selector)];
		_wireSteadingCardButtons(message, btns, {
			flag: action.flag,
			onSettled: (_already, all) => { for (const b of all) b.textContent = action.settled; },
			warn: action.warn,
			errorNote: `Error settling ${action.flag}`,
			run: action.run,
		});
	}
}

// -- MARK DIMINISHED from the roll card ----------------------------
// "Injuries abound; the steading marks diminished" is one of the consequences a Deploy (and an
// Aurochs Hunt) can pick after the dice, so the button that applies it rides the card beside the
// list it comes from, not the pre-roll dialog. `data-move` names the move for the ledger.
function _chatWireDeployMarkDiminished(message, html) {
	const btn = html.querySelector(".stonetop-deploy-mark-diminished");
	_wireSteadingCardButtons(message, btn ? [btn] : [], {
		flag: "deployDiminishedApplied",
		onSettled: (_already, [b]) => { b.textContent = "Marked diminished"; },
		warn: "You need permission to update the steading's debilities.",
		errorNote: "Error marking the steading diminished",
		run: async (steading, b) => {
			await steading.setSystemValue(debilityPath("diminished"), true, { stonetopMove: b.dataset.move || "Deploy" });
			return { notice: "Stonetop marked diminished." };
		},
	});
}

// -- THE AUROCHS HUNT's card (the Aurochs Hunting improvement) ----
// The hunt's Surplus, and the two consequences that write something: horses lost from a tracked
// herd, and a herd left weak, which next spring's hunt window warns about. Each settles once per
// card, like every steading card button.
function _chatWireAurochsHunt(message, html) {
	const surplus = html.querySelector(".stonetop-aurochs-surplus");
	_wireSteadingCardButtons(message, surplus ? [surplus] : [], {
		flag: "aurochsSurplus",
		onSettled: (already, [b]) => { b.textContent = already.gained ? `Gained ${already.gained} Surplus` : "Surplus gained"; },
		warn: "You need permission to update the steading's Surplus.",
		errorNote: "Error gaining the aurochs hunt's Surplus",
		run: async steading => {
			const roll = await new Roll("1d4").evaluate();
			await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: steading._actor }), flavor: rolledTotalCard(roll, "Aurochs Hunt", "Surplus gained") });
			const live = steading.getStatValue("surplus");
			await steading.applyChanges({ system: { "attributes.surplus.value": live + roll.total } }, { stonetopMove: "Aurochs Hunt" });
			return { stamp: { gained: roll.total }, notice: `The hunt brings home ${roll.total} Surplus (${live + roll.total} now).` };
		},
	});
	const horses = html.querySelector(".stonetop-aurochs-horses");
	_wireSteadingCardButtons(message, horses ? [horses] : [], {
		flag: "aurochsHorses",
		onSettled: (already, [b]) => { b.textContent = already.rolled ? `${already.rolled} horses lamed or killed` : "Horses lamed or killed"; },
		warn: "You need permission to update the steading's herd.",
		errorNote: "Error rolling the aurochs hunt's lost horses",
		run: async steading => {
			const roll = await new Roll("1d4").evaluate();
			await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: steading._actor }), flavor: rolledTotalCard(roll, "Aurochs Hunt", "horses lamed or killed") });
			const lost = await steading.loseHorses(roll.total, { stonetopMove: "Aurochs Hunt" });
			return {
				stamp: { rolled: roll.total },
				notice: lost === null
					? `${roll.total} of the town's horses are lamed or killed. With no Herd of Horses, strike them from the Assets list by hand.`
					: `${lost} horses taken from the herd.`,
			};
		},
	});
	const weak = html.querySelector(".stonetop-aurochs-weak");
	_wireSteadingCardButtons(message, weak ? [weak] : [], {
		flag: "aurochsWeak",
		onSettled: (_already, [b]) => { b.textContent = "Next spring will warn: the herd is weak"; },
		warn: "You need permission to update the steading.",
		errorNote: "Error remembering the weak aurochs herd",
		run: async steading => {
			const season = readCurrentSeason(steading._actor);
			await steading.markAurochsWeak(season?.year ?? readCurrentYear(steading._actor));
			return { notice: "Remembered: hunt the aurochs next year and the herd will be wiped out." };
		},
	});
}

// -- RAISE THE MUSTER from its card -----------------------------
// Muster's 7+ leaves the steading "alert and ready for action until the threat passes, the
// Seasons Change, or you cease to oversee the muster" — the one steading move whose result is a
// STATE rather than a change, which is why it gets a glyph in the sheet header and a button
// here to put it there.
//
// The optional half is "+1 Defenses as long as the muster holds", carried on `data-defenses`.
// Taking it through raiseMuster (rather than nudging the stat by hand) is what records that it
// was taken, so standing the muster down gives it back.
function _chatWireMusterRaise(message, html) {
	// TWO buttons that settle together, which is why the shared wiring takes a list: a muster
	// must not be raisable twice at different Defenses. The stamp is an object rather than
	// `true` so a re-rendered card can relabel the button that was actually pressed.
	_wireSteadingCardButtons(message, [...html.querySelectorAll(".stonetop-muster-raise")], {
		flag: "musterRaised",
		onSettled: (already, btns) => {
			const chosen = btns.find(b => !!b.dataset.defenses === !!already.defenses) ?? btns[0];
			chosen.textContent = already.capped ? "Muster raised (Defenses already +3)"
				: already.defenses ? "Muster raised, +1 Defenses" : "Muster raised";
		},
		warn: "You need permission to update the steading.",
		errorNote: "Error raising the muster",
		run: async (steading, btn) => {
			const defenses = !!btn.dataset.defenses;
			// Taking it through raiseMuster (rather than nudging the stat by hand) is what
			// records that the +1 was taken, so standing the muster down gives it back. At +3 it
			// adds nothing (Defenses "can range from -1 to +3", p.512) and records as much.
			const { capped = false } = await steading.raiseMuster({ defenses }) ?? {};
			return {
				stamp: { defenses, capped },
				notice: capped
					? "The muster is up: Stonetop is alert. Defenses is already +3, so the muster adds nothing to it."
					: defenses
					? "The muster is up: Stonetop is alert, with +1 Defenses while it holds."
					: "The muster is up: Stonetop is alert and ready for action.",
			};
		},
	});
}

// -- SPEND STOCK from a move's card -----------------------------
// The Blessed's Stock is the one move cost with no home on the move itself: every other pool
// (Nerve, Command, Resolve, Blessing, Precaution, Protection, Presence, Rapport, Boon) has its
// own track, so its pips sit on the move and the player ticks them. Stock lives on the sacred
// POUCH, several tabs away — so a card that says "spend 1 Stock" carries the button that does it.
//
// Rites of the Land's "Spend Boon in lieu of Stock, 1-for-1" applies here exactly as it does to
// the gated moves, and so does a Vessel's "lose 2d4 HP instead", through the same reader
// (StonetopCharacter#stockSources), so the dialog and this button can never disagree about what
// is in the purse.
function _chatWireSpendStock(message, html) {
	const btn = html.querySelector(".stonetop-spend-stock");
	// Through the same skeleton as the steading's card buttons — the latch, the permission
	// check, the re-render and the put-the-button-back-on-a-throw are one sequence, and this
	// was the fourth copy of it. Only the actor subtype and the purse differ.
	_wireSteadingCardButtons(message, btn ? [btn] : [], {
		// Stamped on the message, not inferred from the button: a card is one use of the move,
		// and one use is paid for once however many clients render it.
		flag: "stockSpent",
		// The stamp is shaped like a purse ({ label, vessel }) so the receipt reads off it the way
		// the sheet's reads off the purse it charged. An older stamp has no `vessel` and reads as Stock.
		onSettled: (already, [b]) => { b.textContent = stockReceipt(already, already.amount, already.lost); },
		warn: "You need permission to spend this character's Stock.",
		errorNote: "Error spending Stock",
		actorType: "character",
		subject: actor => actor,
		run: async (actor, button) => {
			const amount = Math.max(1, Number(button.dataset.amount) || 1);
			const character = actor.typedActor;
			const moveName = _cardMoveName(message) ?? html.querySelector(".stonetop-chat-move-name")?.textContent?.trim() ?? "";
			// Offered only for a move this character owns and has learned (_stockSpendOffered), and asked
			// again at the click: a move switched off, or taken off the sheet, since the card was posted was
			// never made, so there is nothing to pay. A card from before the button carried its move's id has
			// nothing to check against and pays as it always did.
			const moveId = button.dataset.moveId;
			if (moveId) {
				const move = actor.items?.get?.(moveId);
				if (!move || !moveLearnedIn(move, actor.items)) {
					ui.notifications.warn(`${actor.name} no longer has ${moveName || "this move"} learned, so there is no Stock to spend for it.`);
					return { abort: true };
				}
			}
			// Read LIVE: the pouch's real max and whether it is held (preselected included), a
			// learned Rites of the Land's Boon, and a Vessel's HP.
			const payable = payableStockSources(await character.stockSources(), amount);
			if (!payable.length) {
				ui.notifications.warn("No Stock or Boon left to spend.");
				return { abort: true };
			}
			// Which purse, asked exactly as the sheet's "Spend from" picker asks it: only when
			// there is a choice, and always when the Vessel's HP is one of them.
			const source = mustAskStockSource(payable) ? await askStockSource(payable, amount, moveName) : payable[0];
			// Closed, or left unpaid: nothing spent, and the button comes back for later.
			if (!source) return { abort: true };
			const { lost } = await character.spendStock(source, amount, { moveName, speaker: message.speaker });
			const receipt = stockReceipt(source, amount, lost);
			return {
				stamp: { amount, label: source.label, vessel: !!source.vessel, ...(source.standIn ? { standIn: source.standIn } : {}), lost },
				notice: `${receipt}${purseLeftNote(source, amount)}.`,
			};
		},
	});
}

// -- ROLL CARD PICK LIST ---------------------------------------
// A move that says "pick 1" renders its options as a checklist on the roll card (see
// rollStat's pickListHtml) — a love letter's shared pool, or a homefront move's per-tier
// list, whose boxes are made once for every tier and revealed with it. Restore any saved
// ticks and wire the boxes so a click persists to the message flag (author/GM) and always
// toggles locally. The message is the only home the checked state has: a love letter item
// is consumed on resolve, and a homefront move never had an item to write to.
/**
 * Ticking past what the move allows releases the EARLIEST tick — the shared rule
 * (utils/pick-tally.js#releaseOverLimit, which explains why it releases rather than refuses),
 * plus the one thing that is this surface's own: a released row loses its picked styling.
 *
 * Scoped to the box's OWN list, so a card carrying more than one (a love letter's pool beside a
 * per-tier list) keeps them independent.
 */
function _releasePicksOverLimit(justChecked) {
	const list = justChecked.closest(".stonetop-picklist");
	for (const box of releaseOverLimit(list, justChecked, pickLimitFor(list))) {
		box.closest(".stonetop-picklist-item")?.classList.remove("is-picked");
	}
}

/**
 * The tally above a chat card's pick list — the shared readout (utils/pick-tally.js), handed the
 * cap this card's list actually carries.
 *
 * Painted on the CLIENT rather than built into the card's HTML, for two reasons: it is derived
 * state (it would go stale the moment anyone ticked a box), and every card already posted gets it
 * on its next render without a migration. Nothing here is ever persisted — `_shiftRollCardFlavor`
 * rewrites the STORED flavor string in a detached element, never this live DOM.
 *
 * Repainted rather than wired: these boxes already have a listener of their own (it persists the
 * tick to the message flag), so the tally rides that one instead of adding a second.
 *
 * AND A TIER THAT NEVER REACHED THE LIST SHOWS NEITHER. Helior's Unblinking Eye on a 6- is "the
 * GM makes a move" — the roll ended the question, and printing its three options under a "0
 * options selected" offered a choice nobody has. Hidden rather than removed, and hidden HERE
 * rather than in the card's markup, because the tier is not settled: a GM's Shift Up/Down
 * re-renders the card and this runs again, so the list comes back with the tier that grants it,
 * ticks and all (utils/pick-tally.js#tierOffersPicks).
 */
function _paintPickCount(list) {
	if (!list) return;
	const offered = tierOffersPicks(list);
	const readout = paintPickTally(list, pickLimitFor(list));
	list.hidden = !offered;
	if (readout) readout.hidden = !offered;
}

/**
 * Whether a chat-log element belongs to THIS message and no other.
 *
 * The hook hands over one message's element, so `html` should never reach another card — but
 * "should never" is what a card wearing the previous card's ticks looks like from the outside,
 * and the cost of proving it here is one comparison. An element whose nearest message id is not
 * this message is somebody else's: it is neither read from this flag nor written into it, so one
 * card's state cannot be stamped onto another however broad `html` turns out to be.
 *
 * Shared by both passes over a card's pick list — the ticks and the provisions buttons run over
 * the same nodes, so one guard rather than two copies of it.
 */
function _chatWireRollCardPicks(message, html) {
	const boxes = [...html.querySelectorAll(".stonetop-picklist-check")]
		.filter(box => belongsToMessage(box, message));
	if (!boxes.length) return;

	const saved   = message.getFlag(SYSTEM_ID, "pickChecked") ?? [];
	const canSave = message.canUserModify?.(game.user, "update") ?? game.user.isGM;

	// A ROLL THAT LEAVES NOTHING TO CHOOSE COMES TICKED. Danger Sense's 10+ asks the GM BOTH of
	// its two questions, Formidable's is "on a 10+, both", Danu's Grasp's is "as a 7-9, but both
	// apply", and Dark Succor's and Undying's 6- is "all 3 apply" — five tiers whose cap covers
	// the whole list (utils/pick-tally.js#grantsWholeList), where asking the player to tick every
	// box by hand is asking them to make a choice the dice already made. It is the same rule the
	// Undying / Dark Succor walkthrough applies to that 6- (dialogs/UndeathDialog.js).
	//
	// DERIVED, not written: the cap, the tier and the boxes are all on the card, so every client
	// works it out identically and nothing is persisted that a GM's Shift Up/Down would then have
	// to unpick. Once anyone ticks anything the flag exists and it is theirs — including a tick
	// they took back off, which is why the test is whether the flag was written at all rather than
	// whether it holds a `true`.
	// Asked only where nothing has been ticked yet, which is the same test the read below makes:
	// once the flag exists the answer is the reader's, and every one of these walks would be work
	// whose result cannot be looked at.
	const wholeList = new Map();
	if (!saved.length) {
		for (const list of new Set(boxes.map(b => b.closest(".stonetop-picklist")))) {
			wholeList.set(list, grantsWholeList(list));
		}
	}

	for (const box of boxes) {
		const idx  = Number(box.dataset.index);
		const item = box.closest(".stonetop-picklist-item");
		const on   = saved.length
			? !!saved[idx]
			: !!wholeList.get(box.closest(".stonetop-picklist"));
		box.checked = on;
		item?.classList.toggle("is-picked", on);

		// Bound ONCE per element. A message re-renders whenever its flag is written, and where
		// Foundry patches the log in place rather than replacing the node, a second binding would
		// leave every click writing the flag twice — two racing updates over one array, the later
		// of which can carry a state read before the earlier landed.
		if (box.dataset.picksWired === "1") continue;
		box.dataset.picksWired = "1";

		box.addEventListener("change", async () => {
			if (box.checked) _releasePicksOverLimit(box);
			item?.classList.toggle("is-picked", box.checked);
			// After the release, not before: a tick that pushed the list over its cap has just let
			// an earlier one go, and a tally painted first would read one too many.
			_paintPickCount(box.closest(".stonetop-picklist"));
			if (!canSave) return;
			// Written by data-index, not DOM order: the two agree today, but a card whose
			// hidden per-tier lists were ever reordered would silently rewrite the flag
			// against the wrong boxes.
			const arr = [];
			for (const b of boxes) arr[Number(b.dataset.index)] = !!b.checked;
			try {
				await message.setFlag(SYSTEM_ID, "pickChecked", Array.from(arr, v => !!v));
			} catch (err) {
				console.error("Stonetop | Error saving roll-card picks:", err);
			}
		});
	}

	// One tally per list, painted OUTSIDE the loop above — that loop skips any box already wired,
	// which on a re-render (a GM Shift Up/Down moves the cap with the tier) is every box on the
	// card. A card can carry more than one list, so they are collected rather than assumed single.
	for (const list of new Set(boxes.map(b => b.closest(".stonetop-picklist")))) _paintPickCount(list);
}

// -- FORAGE: THE PROVISIONS A TICK OWES YOU ---------------------
/**
 * Two of Forage's four options pay out in provisions and neither says how many until a d6 is
 * thrown: "You acquire ◇ provisions (1d6 uses)" and "You acquire an extra 1d6 uses of provisions".
 * Ticking one is choosing it; this hangs the die on that choice, so the roll happens on the card
 * that owes it and lands in the character's larder rather than being announced and forgotten.
 *
 * The button appears only while its option is ticked, because an untaken option owes nothing —
 * and once thrown it stays put, showing what it paid, whatever happens to the tick afterwards.
 * Untaking the option does not take the food back out of the pack: the ○ track on the sheet is
 * where a larder is corrected, the same as when it is eaten.
 *
 * Which options qualify is read off their text (see provisions.js#readProvisionsYield) rather than
 * declared, so a world that has reworded Forage — or a homebrew move that pays in provisions —
 * gets the same die. The ◇ in the first option is what makes it claim a point of load; the
 * second tops up a pack that is already being carried.
 */
// The card flag a Forage payout is latched under, by option index (picked-option-button.js).
const PROVISIONS_FLAG = "provisionsRolled";

function _chatWireProvisionsPicks(message, html) {
	wirePickedOptionButton(message, html, {
		flagKey:      PROVISIONS_FLAG,
		wiredKey:     "provisionsWired",
		buttonClass:  "stonetop-provisions-roll",
		readoutClass: "stonetop-provisions-paid",
		read:         readProvisionsYield,
		// An option that names a flat number has nothing to throw — the icon and the verb both
		// say so, rather than offering to "roll" a 6.
		icon:    pick => (pick.isRoll ? "fas fa-dice-d6" : "fas fa-basket-shopping"),
		label:   pick => (pick.isRoll ? ` Roll ${pick.formula} uses` : ` Take ${pick.formula} uses`),
		readout: paid => _provisionsPaidEl(paid.uses, paid.stock, paid.pending),
		onPress: (btn, index, pick) => _onRollProvisions(message, btn, index, pick),
	});
}

/**
 * The static readout a rolled option wears from then on: provisions, or Stock for a pouch. While
 * the payout is CLAIMED but not yet in (picked-option-button.js#claimPickedOption) it says so, so
 * nobody else is offered the button meanwhile.
 */
function _provisionsPaidEl(uses, stock = false, pending = false) {
	const el = document.createElement("span");
	el.className = "stonetop-provisions-paid";
	el.textContent = pending ? "Being taken…"
		: stock ? `+${uses} Stock` : `+${uses} ${uses === 1 ? "use" : "uses"}`;
	return el;
}

// The move whose payouts trapping gear and a sacred pouch reach into (see _onRollProvisions).
const FORAGE = "Forage";

/**
 * A sacred pouch "can produce Stock instead of provisions" when its owner Forages, so a payout
 * asks which, while the pouch has room. Null when there is no choice to make (no pouch, a full
 * one, or not a Forage); otherwise `{ pouchMax }` for Stock, false for provisions, and undefined
 * when the window was closed without an answer.
 */
async function _forageIntoPouch(message, actor, pick) {
	if (_cardMoveName(message) !== FORAGE) return null;
	// The one Stock reader (StonetopCharacter#stockSources): whether the pouch is held, its real max,
	// and its count clamped to that max, so a count past it (Big Magic removed after it was spent
	// into) never reads as a pouch holding negative Stock.
	const pouch = (await actor.typedActor?.stockSources?.())?.find(s => s.key === "stock");
	if (!pouch?.max || pouch.stored <= 0) return null;
	const pouchMax = pouch.max;
	const answer = await askWithButtons({
		title: "Forage",
		content: `<p>Your sacred pouch holds ${pouch.remaining} of ${pouchMax} Stock. `
			+ `You can produce Stock instead of provisions: the same ${escHtml(pick.formula)}.</p>`,
		buttons: [
			{ key: "stock",      label: "Restock the pouch", icon: "fa-seedling",       value: "stock" },
			{ key: "provisions", label: "Take provisions",   icon: "fa-basket-shopping", value: "provisions" },
		],
	});
	if (answer === null) return undefined;
	return answer === "stock" ? { pouchMax } : false;
}

async function _onRollProvisions(message, btn, index, pick) {
	btn.disabled = true;
	// Claimed on the card before anything is paid (picked-option-button.js, "CLAIM, PAY, SETTLE"),
	// and released again if nothing ends up paid, so the button comes back for a retry.
	let claimed = false;
	let paid = false;
	try {
		const actor = speakerActor(message);
		if (!actor?.isOwner || actor.type !== "character") {
			ui.notifications.warn("You need permission to add provisions to this character.");
			btn.disabled = false;
			return;
		}
		// The payout is stamped on the card, which only the GM or whoever rolled it may write: a
		// player taking food off a card the GM rolled for them used to be paid and never stamped,
		// so the button came back and paid again.
		if (!canRewriteCard(message, actor)) {
			ui.notifications.warn("Only the GM or whoever rolled this card can take what it pays out.");
			btn.disabled = false;
			return;
		}
		claimed = await claimPickedOption(message, PROVISIONS_FLAG, index);
		if (!claimed) {
			btn.disabled = false;
			return;
		}

		// A sacred pouch may take this haul as Stock instead. Closing the window pays nothing yet.
		const intoPouch = await _forageIntoPouch(message, actor, pick);
		if (intoPouch === undefined) {
			await releasePickedOption(message, PROVISIONS_FLAG, index);
			btn.disabled = false;
			return;
		}
		if (intoPouch) {
			const { produced, held } = await rollStock(actor, { formula: pick.formula, pouchMax: intoPouch.pouchMax, speaker: message.speaker });
			paid = true;
			btn.replaceWith(_provisionsPaidEl(produced, true));
			for (const sheet of Object.values(actor.apps ?? {})) sheet.render(false);
			ui.notifications.info(`${actor.name} produced ${produced} Stock (${held} in the pouch).`);
			await settlePickedOption(message, PROVISIONS_FLAG, index, { uses: produced, formula: pick.formula, stock: true });
			return;
		}

		// Trapping gear's "+1 use of provisions" is once per Forage: the first provisions payout on
		// the card carries it, and the stamp below says which one did.
		const paidBefore = Object.values(message.getFlag(SYSTEM_ID, PROVISIONS_FLAG) ?? {});
		const trapping = _cardMoveName(message) === FORAGE
			&& !paidBefore.some(p => p?.trapping)
			&& !!(await actor.typedActor?.holdsPossession?.(TRAPPING_GEAR_SLUG));
		const formula = trapping ? withTrappingGear(pick.formula) : pick.formula;

		// Rolled to chat rather than quietly: how much food the party came back with is a number
		// the whole table plays off, and a die nobody saw is a number they have to take on faith.
		// A flat count has no such doubt and posts nothing — a card announcing a rolled "6" out of
		// a formula that is the literal 6 is noise.
		const { uses, larder } = await rollProvisions(actor, {
			formula,
			announce: pick.isRoll,
			carry:    pick.claimsLoad,
			speaker:  message.speaker,
			note:     trapping ? "+1 from trapping gear" : "",
		});
		paid = true;
		btn.replaceWith(_provisionsPaidEl(uses));
		for (const sheet of Object.values(actor.apps ?? {})) sheet.render(false);
		if (larder) ui.notifications.info(`${actor.name} gained ${uses} uses of provisions (${larder.held} in the pack).`);

		await settlePickedOption(message, PROVISIONS_FLAG, index, { uses, formula, ...(trapping ? { trapping: true } : {}) });
	} catch (err) {
		console.error("Stonetop | Error rolling provisions:", err);
		// Nothing landed: give the claim back so the option can be pressed again. A payout that
		// DID land keeps its claim, so it is never offered twice.
		if (claimed && !paid) await releasePickedOption(message, PROVISIONS_FLAG, index).catch(() => {});
		// Paid but not stamped: this client keeps the claim (picked-option-button.js), so it is not offered again here.
		else if (paid) ui.notifications.warn("The provisions were taken, but the card could not be marked. Don't take them again.");
		btn.disabled = false;
	}
}

// -- A MOVE OPTION THAT DEALS DAMAGE ---------------------------
/**
 * Danu's Grasp binds a spirit and offers two things it may pick, and one of them is "They take
 * 2d4 damage (ignores armor)". That is a whole damage roll the move owes, stated in the move's
 * own text: no weapon, no damage die, nothing the attack flow knows about. Until this the only
 * way to pay it was to roll a d4 twice somewhere off-card and hand-edit the target's HP, which
 * leaves no record of the blow anywhere the table can see.
 *
 * So a ticked option that names its own damage grows a button, exactly the way a ticked Forage
 * option grows the die it owes (_chatWireProvisionsPicks above, whose shape this follows to the
 * letter). Pressing it rolls onto the shared damage card, with the per-target totals, the armor
 * fine print and the one Apply button every other damage roll in the system already lands on
 * (combat/attack-flow.js#rollOptionDamage).
 *
 * WHICH OPTIONS QUALIFY IS READ OFF THEIR TEXT (utils/damage.js#readOptionDamage) rather than
 * listed here, so the Red Scepter's "suffer painful burns (2d4 damage, ignores armor)", the
 * cracked femur's "take 2d4 damage", and a move a world wrote that burns someone for 1d6 all get
 * the same button with nobody wiring them up one at a time. What that reader REFUSES is the other
 * half of the rule: a "+1d4" or a "1d6 extra damage" rides a damage roll you are already making,
 * and the five attack moves fold theirs into the single Confirm their card carries
 * (attack-flow.js#PICK_EFFECTS). A second button beside those bullets would be the two-list
 * miscount over again, in dice this time.
 *
 * The button appears only while its option is ticked, because an untaken option owes nothing, and
 * once thrown it stays put showing what it dealt, whatever happens to the tick afterwards. Untaking
 * the option does not un-hit anybody: the damage card below it is the record, and its own Apply
 * button is where HP actually moves.
 */
function _chatWireOptionDamage(message, html) {
	// Most cards carry no options: skip the lookups below for them, since this runs on every chat render.
	if (!html.querySelector(".stonetop-picklist-item")) return;
	const move = cardMoveName(message, html);
	// The roll is CLAIMED on the card before it is thrown (_onRollOptionDamage), so only a viewer who may
	// rewrite the card (its author or the GM, owning its speaker) is offered the button at all.
	const usable = _mayRollOptionDamage(message, speakerActor(message));

	wirePickedOptionButton(message, html, {
		usable,
		flagKey:      "optionDamageRolled",
		wiredKey:     "optionDamageWired",
		buttonClass:  "stonetop-option-damage-roll",
		readoutClass: "stonetop-option-damage-dealt",
		read:         readOptionDamage,
		// An option that names a flat number has nothing to throw, and the icon and the verb both
		// say so rather than offering to "roll" a 3.
		icon:    dealt => (dealt.isRoll ? "fas fa-dice-d6" : "fas fa-burst"),
		// HP lost is not damage and says so (Bodysnatcher's "lose 2d4 HP"): it comes off the one who picked
		// it through the plain HP writer, with nothing a blow meets in between (post-death-actions.js#loseHp),
		// once a confirmation naming them has been answered (_onRollOptionDamage).
		label:   dealt => (dealt.hpLoss ? ` Lose ${dealt.formula} HP` : `${dealt.isRoll ? " Roll" : " Deal"} ${dealt.formula} damage`),
		readout: paid => _optionDamageDealtEl(paid.totals, paid.hpLoss, paid.pending),
		onPress: (btn, index, dealt) => _onRollOptionDamage(message, btn, index, { move, dealt }),
	});
	_chatWireOptionDamageChoices(message, html, move, { usable });
}

/**
 * A ticked option that deals damage but lets the fiction pick the die: Work With What You've Got's
 * "Deal damage appropriate to the source (d4 for bruises/scrapes, d6 for bloodshed, d8 if it'd break
 * bones, d10 if it'd kill a common person)" (utils/damage.js#readOptionDamageChoices). One button
 * per die, and the bullet is still ONE option: the same `optionDamageRolled` stamp latches it, so
 * rolling any of them retires them all.
 *
 * Runs after wirePickedOptionButton above and wears its classes, so that pass strips these buttons
 * and readouts before it reads a row, and the stylesheet dresses them alike. That pass skips these
 * rows (its reader finds no single die), which leaves the readout and the tick toggle to this one.
 *
 * Both readers here read the option's OWN WORDS (optionLabelText), never the row: by now the pass
 * above has hung its live " Roll 1d6 damage" on a single-die row, and "It adds to the chaos: they
 * take 1d6 damage Roll" is a bonus to readOptionDamage ("adds ... damage roll"), so the row read as
 * owing nothing and the line below took that live button off.
 */
function _chatWireOptionDamageChoices(message, html, move, { usable = true } = {}) {
	const items = [...html.querySelectorAll(".stonetop-picklist-item")]
		.filter(item => belongsToMessage(item, message));
	if (!items.length) return;
	const done = message.getFlag(SYSTEM_ID, "optionDamageRolled") ?? {};

	for (const item of items) {
		const box = item.querySelector(".stonetop-picklist-check");
		const words = optionLabelText(item);
		// Only a line that says "damage" can offer a choice of dice (readOptionDamageChoices wants the word).
		if (!box || !/damage/i.test(words) || readOptionDamage(words)) continue;
		item.querySelectorAll(".stonetop-option-damage-roll, .stonetop-option-damage-dealt").forEach(el => el.remove());
		const choices = readOptionDamageChoices(words);
		if (!choices) continue;
		const index = box.dataset.index;

		const paid = pickedOptionRecord(message, OPTION_DAMAGE_FLAG, index, done);
		if (paid) {
			item.appendChild(_optionDamageDealtEl(paid.totals, paid.hpLoss, paid.pending));
			continue;
		}
		// A viewer who may not rewrite the card could not claim the roll, so is offered none.
		if (!usable) continue;

		const buttons = choices.map(dealt => {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "stonetop-option-damage-roll";
			const glyph = document.createElement("i");
			glyph.className = "fas fa-dice-d6";
			glyph.setAttribute("aria-hidden", "true");
			btn.append(glyph, ` Roll ${dealt.formula} (${dealt.label})`);
			btn.hidden = !box.checked;
			item.appendChild(btn);
			return { btn, dealt };
		});

		if (item.dataset.optionDamageChoicesWired !== "1") {
			item.dataset.optionDamageChoicesWired = "1";
			box.addEventListener("change", () => {
				item.querySelectorAll(".stonetop-option-damage-roll").forEach(el => { el.hidden = !box.checked; });
			});
		}

		for (const { btn, dealt } of buttons) {
			btn.addEventListener("click", async () => {
				// The others go quiet while this one rolls, so a second click cannot roll the bullet twice.
				const others = buttons.map(b => b.btn).filter(b => b !== btn);
				others.forEach(b => { b.disabled = true; });
				await _onRollOptionDamage(message, btn, index, { move, dealt });
				// Rolled: the readout replaced this button and the stamp retires the rest. Not rolled
				// (no character, an error): all of them come back.
				if (btn.isConnected) others.forEach(b => { b.disabled = false; });
				else others.forEach(b => b.remove());
			});
		}
	}
}

/**
 * The static readout a rolled option wears from then on: what the blow came to, per target, or the HP lost.
 * While the roll is CLAIMED but not yet in (`pending`), it says so, and nobody else is offered the button.
 */
function _optionDamageDealtEl(totals, hpLoss = false, pending = false) {
	const el = document.createElement("span");
	el.className = "stonetop-option-damage-dealt";
	if (pending) {
		el.textContent = "Being rolled…";
		return el;
	}
	const nums = (Array.isArray(totals) ? totals : [totals]).filter(n => Number.isFinite(Number(n)));
	el.textContent = `${nums.join(", ") || "0"} ${hpLoss ? "HP lost" : "damage"}`;
	return el;
}

/** The message flag a ticked option's damage roll is claimed and stamped under, by the checkbox's index. */
const OPTION_DAMAGE_FLAG = "optionDamageRolled";

/**
 * Whether this user may roll a card's option damage: own its speaker, and be able to write the card, which
 * holds the claim. Any speaker, not only a character (canRewriteCard's rule): an NPC's or a follower's card
 * owes its option damage too, rolled by the GM.
 */
function _mayRollOptionDamage(message, actor) {
	return !!actor?.isOwner && canUserWriteCard(message, game.user, { whenUnknown: !!game.user?.isGM });
}

async function _onRollOptionDamage(message, btn, index, { move, dealt }) {
	btn.disabled = true;
	// CLAIM, PAY, SETTLE (picked-option-button.js): the roll is claimed on the card before any die is thrown,
	// so a second press (here or on another screen) finds the claim, and a client that cannot write the card
	// rolls nothing. A roll that ends up thrown keeps its claim; one that never was gives it back.
	let claimed = false;
	let paid = false;
	try {
		const actor = speakerActor(message);
		if (!actor) {
			ui.notifications.warn("This card has no character behind it to roll damage for.");
			btn.disabled = false;
			return;
		}
		if (!_mayRollOptionDamage(message, actor)) {
			ui.notifications.warn(dealt.hpLoss
				? game.i18n.format("stonetop.optionHpLoss.notOwner", { name: actor.name })
				: "Only the GM or whoever rolled this card can roll the damage it owes.");
			btn.disabled = false;
			return;
		}

		if (dealt.hpLoss) {
			// The deliberate second click a damage card's Apply button gives a blow (utils/damage.js
			// #readOptionDamage's two-click rule), asked up front since nothing here waits on a card.
			const who = { name: escHtml(actor.name), formula: escHtml(dealt.formula) };
			const ok = await confirmOutcome({
				title:   game.i18n.format("stonetop.optionHpLoss.title", who),
				content: game.i18n.format("stonetop.optionHpLoss.body", who),
				yes:     { label: game.i18n.localize("stonetop.optionHpLoss.yes"), icon: "fa-heart-crack" },
				no:      { label: game.i18n.localize("stonetop.optionHpLoss.no") },
			});
			if (!ok) {
				btn.disabled = false;
				return;
			}
		}

		claimed = await claimPickedOption(message, OPTION_DAMAGE_FLAG, index);
		if (!claimed) {
			btn.disabled = false;
			return;
		}

		let totals;
		if (dealt.hpLoss) {
			const { lost } = await loseHp(actor, dealt.formula, { moveName: move });
			totals = [lost];
		} else {
			const results = await rollOptionDamage(actor, { move: move || "Damage", damage: dealt });
			// Null: the damage window (a Marshal's Battlefield Grace) was closed, so nothing was rolled.
			if (results === null) {
				await releasePickedOption(message, OPTION_DAMAGE_FLAG, index);
				btn.disabled = false;
				return;
			}
			totals = (results ?? []).map(r => r.raw);
		}
		paid = true;
		btn.replaceWith(_optionDamageDealtEl(totals, dealt.hpLoss));
		await settlePickedOption(message, OPTION_DAMAGE_FLAG, index, { totals, formula: dealt.formula, ...(dealt.hpLoss ? { hpLoss: true } : {}) });
	} catch (err) {
		console.error("Stonetop | Error rolling a move option's damage:", err);
		// Nothing thrown: give the claim back so the option can be pressed again. A roll that DID land keeps
		// its claim, so it is never offered twice.
		if (claimed && !paid) await releasePickedOption(message, OPTION_DAMAGE_FLAG, index).catch(() => {});
		// Rolled but not stamped: this client keeps the claim (picked-option-button.js), so it is not offered again here.
		else if (paid) ui.notifications.warn("The damage was rolled, but the card could not be marked. Don't roll it again.");
		btn.disabled = false;
	}
}

// One render hook drives all of the above, in this order: the blind-roll strip
// MUST run first (it removes our card so the button-wiring helpers below no-op
// for viewers who can't see the result), then the message-root passes, then prose
// treatment, then the button and annotation passes. A single dispatch beats nine
// separate hook registrations each re-scanning the same message DOM on every chat
// render.
Hooks.on("renderChatMessageHTML", (message, html) => {
	_chatStripBlindRoll(message, html);
	markDeathDrip(message, html);
	_chatProseTreatment(message, html);
	_chatWireStartupWelcome(message, html);
	_chatWireBook2ArtReminder(message, html);
	_chatWireRebuildCrops(message, html);
	_chatWireLayoutSwitch(message, html);
	_chatWireDescToggle(message, html);
	_chatAnnotateDebility(message, html);
	_chatWireRollShifting(message, html);
	_chatWireBurnBrightly(message, html);
	// Beside Burn Brightly: a Would-Be Hero's Impetuous Youth, giving it their all on their own move card.
	wireImpetuousYouth(message, html);
	// Potential for Greatness's reminder card: its "mark this box" buttons, for the character's owners.
	wirePotentialForGreatnessReminder(message, html, { actor: speakerActor(message) });
	// Beside Burn Brightly, in the same row: a Judge's +1 on this roll, and the +1s already added.
	wireRollBoosts(message, html, ROLL_BOOST_DEPS);
	// After the roll-shift pass (which hides the button row from non-GMs) and after Burn
	// Brightly, so the logbook pill sits to its right in the shared button row.
	_chatWireKnowThings(message, html);
	// Battle Joy's ending roll: the 10+'s 1d4 HP and the 6-'s debility, each spent once per card.
	wireBattleJoyResult(message, html);
	// Wielder of the White Flame's 10+: Invoke the Sun God now, as a 10+, once per card.
	wireWielderInvoke(message, html);
	// Loyal to the End's 7-9 and 6-: the companion's "injured" tag, added once per card.
	wireLoyalToTheEnd(message, html);
	// A follower's Death's Door card: the +nothing roll, then 10+ back to 1 HP or 6- dead (follower-deaths-door.js).
	wireFollowerDeathsDoor(message, html);
	wireFollowerOrderDamage(message, html);
	wireFollowerBalkCard(message, html);
	// Improvise, rolled from an un-learned mystery: its 7+'s "use it this once" and its 10+'s step.
	wireImproviseCard(message, html);
	// "Mark a consequence" as a move's cost (the Ring of Daagon's Call Up and Send Them Back):
	// the Ring's next Consequence, through Conduit of Power / Overchannel's ask, once per card.
	wireMarkConsequenceCard(message, html);
	// Send Them Back (the Ring of Daagon's servants): the row of the tier the card ends on settles the
	// batch, once per card.
	wireSendBackCard(message, html);
	// The sacred pouch's roll-card buttons: Suck the Poison Out's 10+ stores the malady, Borrow Power's 7-9
	// loses the power, once per card (actors/character/sacred-pouch.js).
	wirePouchCards(message, html);
	// We Happy Few, every tier: who heard the speech holds its Inspiration, once per card.
	wireSpeechCard(message, html);
	// "You or an ally gain advantage" (Everything Burns' 10+, Work With What You've Got's 7+, and the posted
	// cards of Countermeasures and Sage Advice): who holds it, once per card.
	wireGiveAdvantage(message, html);
	// The Marshal's Focus Fire, on its own posted card: the order at the one foe targeted, once per card.
	wireFocusFire(message, html);
	// The Fox's Rapier Wit, on its own posted card: "They attack" at the NPC targeted, once per card.
	wireRapierWit(message, html);
	// The Judge's Truth or Consequences, on its own posted card: "They said Yes" and "I deceived them", each at whom.
	wireTruthOrConsequences(message, html);
	// The Marshal's Speak Softly, on its own posted card: "They refused", at whom.
	wireSpeakSoftly(message, html);
	// The Would-Be Hero's card buttons: Speak Truth to Power's "They refused: +1 Resolve", In Over Your
	// Head's "Mark XP", Voice of Experience's "Ask it" (actors/character/would-be-hero-cards.js).
	wireWouldBeHeroCards(message, html);
	// A steading roll's miss: "Mark XP" for whoever made the move (actors/steading/steading-miss-xp.js).
	wireSteadingMissXp(message, html);
	// Same row, same reason: a spend that rewrites what the roll costs the player.
	_chatWireHolyRelics(message, html);
	// The XP receipt's own row, not the shared button row the two above claim — a card with no
	// roll behind it never grows a Shift or a Burn Brightly, and this never lands on one that has.
	wireUndoXpMark(message, html);
	_chatWireRequisitionMissCost(message, html);
	_chatWireDeployMarkDiminished(message, html);
	_chatWireAurochsHunt(message, html);
	_chatWireMusterRaise(message, html);
	_chatWireSteadingFortunes(message, html);
	// Trade & Barter's 10+/7-9: the special item handed over, once per card.
	wireTradeItemCard(message, html);
	// ...and its payment row (Surplus, coin, an artifact), on every 10+ and 7-9 with or without a handout item.
	wireTradePaymentRow(message, html);
	_chatWireSpendStock(message, html);
	_chatWireSeasonsRoll(message, html);
	// The Seasons Change reminder card's "Reset logbook", for the Seeker's own player.
	wireSeasonsReminderResets(message, html);
	_chatWireRollCardPicks(message, html);
	// Invoke the Sun God's consequences: a ticked debility grows its buttons, the snuffing and the
	// sun act on the Invocation the card names. After the picks pass, for the same reason as below.
	wireInvokeConsequences(message, html);
	// A ticked "(mark a debility)" option (Mighty Thews' toll) opens the debility window, and says what it marked.
	wireOptionDebility(message, html);
	// Censure's enraged reaction, ticked: who was Censured, so the next roll against them has advantage.
	wireCensureEnraged(message, html);
	// ...and the Invocation's own button (Bath of Healing Light's heal, Go Back to the Shadow's
	// damage), which reads the Reduced tick the picks pass restored. A 6- grows none.
	wireInvocationEffects(message, html, { missed: _invokeCardMissed(message) });
	// After the picks pass, which is what restores each box's ticked state — the provisions
	// button is shown or hidden by exactly that.
	_chatWireProvisionsPicks(message, html);
	// ...and beside it, on the same ticked bullets and for the same reason: a move option that
	// states a damage roll is a number the card owes, and a table with no button for it reaches
	// for a calculator and the target's HP field.
	_chatWireOptionDamage(message, html);
	// A post-death move's roll card: Poltergeist's "deal your damage" and "lose 1d4 HP", the pin's HP, Red
	// Wrath's and Torment's Blessing's printed damage (actors/character/post-death-actions.js).
	wirePostDeathMoveCards(message, html);
	wireDyingPrompt(message, html);
	// ...and beside Face Death's Door, We Happy Few's "Keep 1 HP" while the character still could.
	wireKeepOneHp(message, html);
	wireAttackConfirm(message, html);
	const damageGate = applyGateOnce(message);
	wireApplyDamage(message, html, damageGate);
	// ...and the GM's "Ignores armor" tick beside it, for a blow the fiction says armor cannot stop (Book I p.239).
	wireIgnoresArmorBox(message, html);
	// ...and beside Apply, the fight's "Leave off the +N" for several attackers, which also repaints the
	// card's totals from its flag on every client (attack-flow.js#wireDamageSeed).
	wireDamageSeed(message, html, damageGate);
	// ...and We Happy Few's "+1d6 (Inspiration)" on the holder's own damage card, AFTER the seed pass so the
	// die's redraw of the totals reads the same rows it did (inspiration-flow.js#wireInspirationDamage).
	wireInspirationDamage(message, html, INSPIRATION_DEPS);
	// ...and Bolster's "Preparation: +1" on the holder's own damage card, the same way (preparation-damage.js).
	wirePreparationDamage(message, html, INSPIRATION_DEPS);
	// ...and the tick box for armor a move grants on a clause only the fiction can answer: Barkskin
	// while touching the earth, a holy light held by someone otherwise unarmed.
	wireConditionalArmor(message, html, damageGate);
	// ...and Unstoppable's "mark 1" for a Heavy fighting on at 0 HP, ticked, for the same reason.
	wireUnstoppableMark(message, html, damageGate);
	// ...and, once a lone blow on a crew's token has landed on one member of its roster, which member
	// took it, with the others still standing to give it to instead (fight/group-hits.js).
	wireRosterHitMove(message, html, damageGate);
	// Defend's Readiness, spent on the blow before it lands: halve it, or take it for your ward
	// (fight/defend-spend.js). Pressed by anyone who can write the card, for a defender of theirs.
	wireDefendSpends(message, html);
	wireSufferAmount(message, html);
	// ...and the GM-whispered "Which attack?" card a foe with more than one printed attack posts
	// instead of guessing which die it swung (attack-flow.js#postSufferChoiceCard).
	wireSufferChoice(message, html);
	// The card a new camp posts: its Join button, or how the camp ended (camp/camp-flow.js).
	wireCampCard(message, html);
	// The card a GM posts when they show the players the route: its See the route button opens the
	// route the card carries (dialogs/SharedRouteWindow.js).
	wireSharedRouteCard(message, html);
	// Aid, Interfere and Persuade (vs. PCs): the other person's answer, drawn where the move asks
	// for it (pc-asks/pc-ask-flow.js).
	wirePcAskCard(message, html);
	// A move the GM sent to chat: who has made it, and the button for whoever it is for
	// (sent-moves/sent-move-flow.js).
	wireSentMoveCard(message, html);
	// A GM move card, drawn or clicked off the GM Toolkit or the expedition rail: its "Share with
	// Players", for a GM while the card is still whispered (gm-toolkit/random-gm-move.js).
	wireGmMoveShare(message, html);
});

// -- MAKE CAMP, SHARED -----------------------------------------
// On every client, window or no window: a camp's cards redraw when it changes state, and when one
// is settled, each character's share is paid by the one client elected to pay it. See
// module/camp/camp-store.js.
registerCampHooks();
// On every client: the players' route windows, the steading sheets' See the route button and the
// GM's walkthrough all follow the route the GM has shown the players (dialogs/SharedRouteWindow.js).
registerSharedRouteHooks();
// A character's stored armor and max HP, re-mirrored whenever they or their gear change, sheet open or not.
registerVitalsMirrorHooks();
// A world arcanum held by characters: a delete asks first and leaves each holder the card's name,
// and an edit repaints the holders' open sheets.
registerArcanaCardEditHooks();
// A bronze weapon's line deleted from the sheet takes its "which weapon?" answer with it.
registerBronzeLineHooks();
// And a character's post-death Consequence and Mark moves (Poltergeist, Red Wrath), kept to what is marked
// on whichever client marked it, with Home to Vermin's follower offered there.
registerPostDeathMoveHooks();
// A Ghost's Bodysnatcher: the damage their host takes, lost as HP; the possession ended at 0 HP or once it lapses.
installBodysnatcherHooks();
// The latest cards redrawn when a GM comes or goes: their buttons are gated on who is connected (hooks/gm-presence-redraw.js).
installGmPresenceRedraw();
// And a summoned follower changed as its card's marked Consequences say, the Mindgem's Mighty Servant (actors/character/mindgem-servant.js).
installSummonConsequenceHooks();
// A crew member a lone blow drops in a fight is asked their fate on the Marshal's player's screen.
registerRosterFateHooks();
// And a camp window open when this client reloaded comes back with the sheets, where it was left
// (utils/window-restore.js, installed in the init hook).
registerCampWindowRestore();

// -- STRUGGLE AS ONE, SHARED -----------------------------------
// On every client: the window opens when the GM calls a struggle or shares its results, a player's
// ask reaches the GM, and a window open at reload comes back. See module/struggle/struggle-flow.js.
registerStruggleHooks();

// -- AID, INTERFERE, PERSUADE (VS. PCS) -----------------------
// On every client: an answer posted to one of these cards (or deleted) redraws the card it answers.
registerPcAskHooks();
// A move sent to chat: a card made from it (or deleted) redraws it, on every client.
registerSentMoveHooks();
registerFollowerBalkHooks();

// -- CLASH: A COUNTER-ATTACK THE 10+ AVOIDED ------------------
// On every client: a Clash card whose struck counter-attack turns avoided (or not) redraws that blow's
// damage card, so its "Take this damage" stands down or comes back (combat/attack-flow.js).
registerCounterAvoidedHooks();

// -- SEASONS CHANGE: "ask the most hopeful to roll" -----------
// Wire the roll button on a spring Seasons Change prompt card (postSeasonsRollPrompt):
// any player can click it to make the +Fortunes roll for the table. The result posts
// its own card; we just disable the button locally so a stray double-click can't fire
// two rolls.
function _chatWireSeasonsRoll(message, html) {
	const btn = html.querySelector(".stonetop-seasons-roll-btn");
	if (!btn) return;

	btn.addEventListener("click", async () => {
		btn.disabled = true;
		const fortunes = Number(btn.dataset.fortunes) || 0;
		// The carried name ("Seasons Change — <season>") heads the result card; the
		// speaker is left to default to whoever clicked (see rollSeasonsCard).
		const title    = btn.dataset.alias || "Seasons Change — Spring";
		// The mode rides on the card because it was decided on the GM's machine when the roll was
		// handed over — a Rites of the Land sacrifice buys advantage on the steading's next
		// +Fortunes roll, and spring's is only ever made from here. This used to be a flat 2d6,
		// which quietly dropped that advantage on the one roll it was bought for.
		const dice     = pbtaDiceFormula(btn.dataset.rollMode);
		// And the one-off modifier and forced 6- the GM settled when handing it over (Bolstered
		// Preparation, a storm's curse). Cards from before either existed carry neither.
		const mod      = Math.trunc(Number(btn.dataset.mod)) || 0;
		const countsAsMiss = btn.dataset.countsAsMiss || "";
		const formula  = `${dice} ${sign(fortunes)}${mod ? ` ${sign(mod)}` : ""}`;
		// Which ladder the total is read against. Two rolls are handed to the table this way now
		// — spring's Seasons Change and the Inn's questions — and they share everything but their
		// outcomes. A card from before the Inn's roll existed carries no id and gets spring's.
		const table    = seasonsRollTable(btn.dataset.table);
		// And what it lets the table pick: spring's seasonal gains, listed on the result so the
		// players can see their options (to say aloud; the GM enters them in the Seasons Change
		// window). The Inn's questions have no list.
		const picks    = seasonsRollPicks(btn.dataset.table);
		try {
			await rollSeasonsCard({
				formula, title, resultTable: table, ...picks, countsAsMiss,
				conditionNotes: mod ? [`Situational: ${sign(mod)}`] : [],
				// The season the roll is for, so its record can say how it went (SEASONS_ROLL_FLAG).
				seasonKey: btn.dataset.seasonKey || "",
			});
		} catch (err) {
			console.error("Stonetop | Error rolling Seasons Change from chat:", err);
			btn.disabled = false;
		}
	});
}

async function _onRollShift(event, message) {
	event.preventDefault();
	const button = event.currentTarget;
	button.disabled = true;

	try {
		if (!message.rolls?.at(0)) return;

		const shift = button.dataset.action === "shiftUp" ? 1 : -1;
		// In the card's turn and through the one write every rewrite of a card's dice takes
		// (utils/roll-card-writer.js), so a Shift and a player's +1 relayed here land one after the other.
		// Its afterShift is the resync every rewrite owes: a shifted Know Things card that was identifying
		// an arcanum has to carry the new tier's disclosure with it, or a Shift Up says "You read the card,
		// front and back" over a card still face down; and what the tier did to the roller follows it: a
		// We Happy Few lifted off its 6- steadies the nerves.
		await inCardTurn(message, () => writeCardRoll(message, roll => _shiftRoll(roll, shift), ROLL_BOOST_DEPS));
	} catch (err) {
		console.error("Stonetop | Error shifting roll result:", err);
	} finally {
		button.disabled = false;
	}
}

async function _shiftRoll(roll, shift) {
	const shiftMap = { 1: "+", "-1": "-" };
	let opTerm = roll.terms.find(term => term instanceof foundry.dice.terms.OperatorTerm && term.options.rollShifting);
	let numTerm = roll.terms.find(term => term instanceof foundry.dice.terms.NumericTerm && term.options.rollShifting);
	let originalValue = `${opTerm?.operator ?? ""}${numTerm?.number ?? ""}`;
	if (originalValue !== "" && !Number.isNaN(Number(originalValue))) originalValue = Number(originalValue);

	if (!numTerm) {
		roll.terms.push(
			opTerm = new foundry.dice.terms.OperatorTerm({ operator: shiftMap[shift], options: { rollShifting: true } }),
			numTerm = new foundry.dice.terms.NumericTerm({ number: 1, options: { rollShifting: true } })
		);
	} else {
		numTerm.number = Math.abs(Roll.safeEval(`${opTerm.operator}${numTerm.number} + ${shift}`));
	}

	if (numTerm.number === 1 && originalValue === 0 && opTerm.operator !== shiftMap[shift]) {
		opTerm.operator = shiftMap[shift];
	} else if (numTerm.number === 0) {
		opTerm.operator = "+";
	}

	roll.resetFormula();
	await roll._evaluate();
}

function _shiftRollCardFlavor(flavor, total, formula = null) {
	if (!flavor) return flavor;

	const wrapper = document.createElement("div");
	wrapper.innerHTML = flavor;

	// Keep our own total + formula (which stand in for Foundry's hidden dice block)
	// in sync with the shifted roll. This runs for every roll card, including damage
	// cards that have no result tier. (The die-faces tooltip is left as-is: a shift
	// only adjusts the rollShifting modifier term, never the rolled d6 faces.)
	const numberEl = wrapper.querySelector(".stonetop-roll-card .stonetop-roll-result-number");
	if (numberEl) numberEl.textContent = total;
	if (formula != null) {
		const formulaEl = wrapper.querySelector(".stonetop-roll-card .stonetop-roll-formula");
		if (formulaEl) formulaEl.textContent = formula;
	}

	const resultEl = wrapper.querySelector(".stonetop-roll-card .stonetop-roll-result");
	const resultLabel = resultEl?.querySelector(".stonetop-roll-result-label");
	let result = null;
	if (resultEl && resultLabel) {
		// The tier the new total COUNTS as, not its own: a roll that treats a 7-9 as a 10+ (Let's Make a
		// Deal) or a 6- as a 7-9 (Destined, Herd of Horses) carries that bend on its result block, by the
		// rule's name (roll-engine.js#_rollCard), and a lift inside the bent tier leaves it the tier it was.
		result = countedResult(total, rolledRecord("", resultEl.dataset));
		resultEl.classList.remove("success", "partial", "failure", "critical");
		resultEl.classList.add(result.key);
		resultLabel.textContent = result.label;

		// Keep the per-tier outcome line (if any) in sync with the shifted tier. The
		// three outcomes are stashed on the result block as data-outcome-* by _rollCard.
		const details = resultEl.querySelector(".stonetop-roll-result-details");
		if (details) {
			const tierKey = result.key === "critical" ? "success" : result.key;
			const outcome = {
				success: resultEl.dataset.outcomeSuccess,
				partial: resultEl.dataset.outcomePartial,
				failure: resultEl.dataset.outcomeFailure,
			}[tierKey];
			// `introOnly` on the tiers whose options the card lists as checkboxes below (stamped by
			// _rollCard as data-picked-tiers): a shift onto one of those must not start reprinting
			// the list inside the result block that the boxes below already carry.
			const picked = (resultEl.dataset.pickedTiers ?? "").split(" ").filter(Boolean);
			if (outcome !== undefined) {
				details.innerHTML = formatOutcomeDetail(outcome, { introOnly: picked.includes(tierKey) });
			}
		}
	}

	// Anything the card holds one of per tier — the Requisition miss-cost button and Deploy's
	// "mark diminished" (.stonetop-roll-tier-actions), the homefront moves' pick lists
	// (.stonetop-roll-tier-picklists) — shows the row matching the shifted tier and hides the rest.
	if (result) {
		const activeTier = result.key === "critical" ? "success" : result.key;

		// The move's tier ladder marks the rung the roll landed on rather than hiding the other
		// two (utils/move-tiers.js `markRolledTier`), so it moves the mark instead of joining the
		// hide/show loop below: the ladder is the move's printed text, and a Shift Down must not
		// take two thirds of it off a card the table has already read.
		remarkRolledTier(wrapper, activeTier);

		for (const group of wrapper.querySelectorAll(".stonetop-roll-card [data-active-tier]")) {
			group.dataset.activeTier = activeTier;
			for (const row of group.querySelectorAll(":scope > [data-tier]")) {
				// Set the VALUED attribute, not the `.hidden` property: this innerHTML is written back
				// to the message's flavor (an HTMLField), and Foundry v14's sanitize-html strips
				// valueless boolean attributes — a bare/empty `hidden` would vanish and reveal every tier.
				// A 12+'s own row (`data-critical`, A Force to Be Reckoned With's note) shows on a 12+ alone,
				// not on the 10 or 11 of the same tier (roll-engine.js#_rollCard).
				const shown = row.dataset.tier === activeTier && (row.dataset.critical == null || result.key === "critical");
				if (shown) row.removeAttribute("hidden");
				else row.setAttribute("hidden", "hidden");
			}
		}

		// And the pill naming the bend, as rollStat said it: off when the new total counts as itself, on (or
		// reworded) when it moves into the bent tier, and the "Conditions Applied" row with it.
		syncCountedNotePill(wrapper, result.note);
	}

	return wrapper.innerHTML;
}
