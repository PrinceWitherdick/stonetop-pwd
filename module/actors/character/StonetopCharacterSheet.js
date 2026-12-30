import {MoveResourceButton} from "./elements/move-resource-button.js";
import { inSpenderTurn } from "../../utils/spender-queue.js";
import { noteDrawAsked, renderAfterWrite } from "../../utils/render-after-write.js";
import { setTooltip } from "../../utils/set-tooltip.js";
import { confirmOutcome, askWithButtons } from "../../utils/ask-with-buttons.js";
import { parseMovePickCount, backgroundMoveNames, backgroundPossessionSlugs, splitMarkedActions } from "./StonetopCharacter.js";
import {BackgroundInputChoice} from "./elements/background-input-choice.js";
import {PossessionUseButton} from "./elements/possession-use-button.js";
import {OutfitMoveDialog} from "./dialogs/OutfitMoveDialog.js";
import {FollowerOutfitter, followerOutfitSnapshot} from "./follower-outfit.js";
import {followerHasInventoryToClear, pcHasInventoryToClear} from "./homecoming-reset.js";
import {RequisitionDialog} from "./dialogs/RequisitionDialog.js";
import {CustomMoveDialog, characterMoveSaver} from "./dialogs/CustomMoveDialog.js";
import {AddInventoryItemDialog, characterInventoryItemSaver} from "./dialogs/AddInventoryItemDialog.js";
import {LoveLetterDialog} from "../../dialogs/LoveLetterDialog.js";
import {LoveLetterReadDialog} from "../../dialogs/LoveLetterReadDialog.js";
import {isLoveLetter, setLoveLetterResolved, sendLoveLetter} from "./love-letters.js";
import {findLoveLetterCard, loveLetterOutcomeFromCard} from "./love-letter-outcome.js";
import {prefersReducedMotion} from "../../utils/reduced-motion.js";
import {LevelUpDialog} from "./dialogs/LevelUpDialog.js";
import {attachLevelPickToggles, isLevelPick} from "./level-pick-toggle.js";
import {insertInertNote, insertZeroHpMoveName} from "./insert-inert-note.js";
import {openOrFocus} from "../../utils/open-or-focus.js";
import {moveChoiceKey} from "./dialogs/well-versed-topics.js";
import {CREATION_MARK_MOVES, creationMarkCopies, creationMarkCrewTags, VETERAN_CREW_MOVE} from "./dialogs/creation-marks.js";
import {crewWriteInTagBoxes, crewWriteInOverflow, crewTagsWithWriteIns, crewWrittenGear, addCrewWrittenGear, removeCrewWrittenGearUpdate} from "./crew-write-ins.js";
import {PossessionChoicesDialog} from "./dialogs/PossessionChoicesDialog.js";
import {DeathsDoorDialog, tradeHardToKillDebility} from "./dialogs/DeathsDoorDialog.js";
import {UndeathDialog, swapRevenantForGhost} from "./dialogs/UndeathDialog.js";
import {comeBack, keepsHpOnReturn, returnHp} from "./undeath-return.js";
import {buildPostDeathChoices, choiceWriteIns, sectionReader} from "./post-death-choices.js";
import {moveActionsFor, runPostDeathAction} from "./post-death-actions.js";
import {arcanumMoveDamageActions} from "./arcana-move-damage.js";
import {lieInWaitActionsFor, isLieInWaitAction, lieInWait} from "../../combat/battle-holds.js";
import {
	buildPostDeathTabView, callTentacle, completeMasterTask, gainFavor, gainThrallMark, runPostDeathOutcome, setFavorFromPip,
	setRavenousMaw, tickInsertLore,
} from "./post-death-outcomes.js";
import {DEATHS_DOOR_STATE, HARD_TO_KILL, HARD_TO_KILL_TRADE_FLAG, PAST_DEATH_KINDS, POST_DEATH_INSERT_SLUGS, UNDEATH_MOVE_NAMES, pastDeathClasses, pastDeathKind, hardToKillTradeOpen, zeroHpMove} from "./deaths-door.js";
import {WoundDialog} from "./dialogs/WoundDialog.js";
import {WOUND_STATUS_GLYPH, WOUND_STATUS_LABEL} from "./wound-display.js";
import { planProgressOf } from "../../model/WoundSnapshot.js";
import {normalizeWound, normalizeWoundList} from "./wound-record.js";
import {PlaybookPickerDialog} from "./dialogs/PlaybookPickerDialog.js";
import {ANIMAL_COMPANION_TRAIT_GLOSSARY, CharacterOnboardingDialog} from "./dialogs/CharacterOnboardingDialog.js";
import {CreateFollowerDialog, applyCustomFollower} from "./dialogs/CreateFollowerDialog.js";
import {backgroundFollowerOffer} from "./homebrew-roll-bends.js";
import {occultDrawsOwed, runOccultDraw} from "./occult-draw.js";
import {capitalizeFirst} from "../../utils/strings.js";
import {MonsterToFollowerDialog} from "./dialogs/MonsterToFollowerDialog.js";
import {NpcToFollowerDialog} from "./dialogs/NpcToFollowerDialog.js";
import {OrderFollowersDialog} from "./dialogs/OrderFollowersDialog.js";
import {FollowerFateDialog} from "./dialogs/FollowerFateDialog.js";
import {openFollowerFate, postFollowerOutOfAction} from "./follower-fate-pick.js";
import {withRosterShift, rosterRef, resolveRosterRef} from "./follower-roster-shifts.js";
import {CrewSetupDialog, crewSetupLimit, crewSetupUpdate} from "./dialogs/CrewSetupDialog.js";
import {FOLLOWER_FATE_TYPES, linkedFollowerNpc, linkedNpcHp, followerDeadPath, SIR_PERMISSION_TO_DIE, isCrewMemberRow, isCustomMemberRow, followerFateHpPath, followerFateLoyaltyType, wasStanding, crewMemberFateName, customMemberFateName, sirPermissionOffer, crewIndividualRemovalUpdate, crewMemberDeathUpdate, customMemberDeathUpdate, customMemberStruckOff, postLetGoReceipt} from "./follower-fate.js";
import {setFollowerHp} from "./follower-hp.js";
import {CallUpDeepOnesDialog} from "./dialogs/CallUpDeepOnesDialog.js";
import {BackgroundNeighborsDialog, storedNeighborPicks, storedNeighborTraits, traitedNeighbors} from "./dialogs/BackgroundNeighborsDialog.js";
import {BackgroundAnswersDialog, backgroundSetupAsks} from "./dialogs/BackgroundAnswersDialog.js";
import {SeekerMajorArcanumDialog} from "./dialogs/SeekerMajorArcanumDialog.js";
import {giveSeekerMajor, pickOtherSeekerMajor} from "./seeker-major-grant.js";
import {pipRow, readinessPips} from "../../utils/resource-checks.js";
import {minorArcanaHeldElsewhere} from "./seeker-collection.js";
import {RING_SOURCE_UUID, SERVANT_SOURCE_UUID, buildServantFollower, findRingFollower, loyaltyOwnerId, RING_ARCANUM_SLUG} from "../../data/servant-of-daagon.js";
import {characterSummonBlocker, followerReadinessBonus, summonBlockedMessage, summonHeldElsewhere, summonHeldElsewhereText, summonHoldersBySource} from "../../data/arcana-summon-gates.js";
import {SEND_THEM_BACK, sendBackRollOptions} from "./send-them-back.js";
import {grantedWeaponForMove, weaponTraitText} from "../../data/weapons.js";
import {grantedWeaponAttackFor, rollCharacterDamageAt, rollFollowerDamageAt, crewBlow, sufferEnemyAttack} from "../../combat/attack-flow.js";
import {endBattleJoyUnrolled} from "../../combat/battle-joy-offer.js";
import {ownDamageMode, toughLoveHeld, callOut, workedItOut, leapIn, HERO_MOVES} from "../../fight/hero-moves.js";
import {ASTERISK_MOVES, asteriskUseCounts, asteriskMoveUsed, canRestoreWouldBe, restoreWouldBe} from "./WouldBeHeroAsterisk.js";
import {followerInFight, customFollowerOutOfOrders} from "../../fight/follower-fight.js";
import {orderedFoeBodies, orderedBlowFormula, followerUsesAmmo, strikeOrderCounter, followerIsDown} from "../../fight/follower-order-attack.js";
import {altStatGrantsFor, altStatNotes} from "../../data/alt-stat-grants.js";
import {readOnboardingResume, writeOnboardingResume, clearOnboardingResume, resumeHasUnsavedWork} from "./onboarding-resume.js";
import {trackCreationFlow} from "./creation-flow.js";
import {CREATION_FINISHED_FLAG, isMidCreation} from "./onboarding-progress.js";
import {CharacterLedger} from "./CharacterLedger.js";
import {wireTabSearch} from "../../utils/tab-search.js";
import {createPacker, fitColumns, makeColumns, packShortest, wireMasonry} from "../../utils/masonry.js";
import {mountTabRail} from "../../utils/tab-rail.js";
import { closeTimelineTab, detachTimelineTab, holdTimelineTabView, syncTimelineTab, TIMELINE_TAB, timelineTabView } from "../../timeline/timeline-tab.js";
import {buildPreferenceGroups} from "../../utils/sheet-preferences.js";
import {showsPreferencesTab, withPreferencesTab} from "../../utils/preferences-tab.js";
import {injectHeaderToggle} from "../../utils/sheet-chrome.js";
import {mountScrollFrost} from "../../utils/scroll-frost.js";
import {withSheetSizeMemory} from "../../utils/sheet-size.js";
import { personalSymbolAction, displayPersonalSymbol } from "./personal-symbol.js";
import { sacredPouchPanel, storeInPouch, takeFromPouch, replenishPouch } from "./sacred-pouch.js";
import { attachPossessionChoicesOwed, possessionChoicesOwedView } from "./possession-choices-owed.js";
import { crewExists, crewBackgroundTag, crewTagsOwed, effectiveCrewSize, customGroupSize, crewAnonymousCount, crewAnonMemberLabel, crewIndividualLabel, customGroupMemberLabel, customGroupPresent, groupFollowerMembers, groupFollowerStanding, withoutMembersApart, CREW_SIZE_MAX } from "../../utils/crew.js";
import {resolvedFlags, readableFlags, resolvedFlagProperty, STONETOP_SCOPE, ITEM_FLAG_SCOPE, HP_CEILING_OPTION} from "./StonetopFlags.js";
import { askFollowerBalk } from "../../gm-toolkit/follower-balk.js";
import { USE_UP_RESOURCES, useUpChoices, useUpUpdate } from "./follower-use-up.js";
import { FOLLOWER_FLAGS as _FOLLOWER_FLAGS, fillFollowerSlug as _fillSlug, followerDetailBase as _followerDetailBase, clampFollowerHp as _clampHp, intOverrideOrNull as _intOverrideOrNull, companionBase, crewMemberHpMax, followerHpMaxOverride, ownedBeastSlugs, orderedCustomFollowers } from "./follower-roster.js";
import {createArcanumItem} from "../../item/createArcanum.js";
import {rollStat, sign, classifyResult, messageOfRoll} from "../../utils/roll-engine.js";
import { recordTierEffects, settleFollowerReadiness, insertFormRollFor } from "./tier-effects.js";
import {defendReadinessHold} from "../../combat/defend-readiness.js";
import {dieFromDamage, printedBlow} from "../../utils/damage.js";
import {normalizeDamageDie} from "../../utils/damage-die.js";
import {normalizeRollType} from "../../utils/roll-types.js";
import {moveRollable} from "../../utils/move-rollable.js";
import {escHtml, isDefaultImg, normalizePlaybookGlyphs, composeInstinct, stripHtmlToText} from "../../utils/strings.js";
import {partyCharacters, playerOf} from "../../utils/playbook-actors.js";
import {wireOpenFolds} from "../../utils/open-folds.js";
import { playbookAvatar, isHomebrewPlaybookItem, isHomebrewPublished, homebrewPlaybookBySlug, homebrewPlaybookInserts } from "../../playbooks/playbook-catalog.js";
import { INSERT_FORM_DEFAULTS } from "../../playbooks/homebrew-bundle.js";
import { carriedCopyOf } from "../../playbooks/homebrew-missing.js";
import {cardButtonFace, postMoveToChat, moveChatCard, pickableMoveDescription, whisperedAs} from "../../utils/chat.js";
import {moveBodyHtml, moveCardBody} from "../../utils/move-tiers.js";
import {statApproaches} from "../../utils/stat-approaches.js";
import {wirePickTally} from "../../utils/pick-tally.js";
import {canPayStock, defaultStockSource, payableStockSources, mustAskStockSource, stockSourceChoiceLabel, stockReceipt, vesselHpFormula, stockCostFromDescription, purseLeftNote, RITES_OF_THE_LAND} from "./stock-cost.js";
import {defaultSupplyPurse, followerFoodWhose, followersFoodFromText, SUPPLY_PURPOSE, SUPPLY_SLUGS, spreadSupplySpend} from "./supply-cost.js";
import {supplyPayersFor, payOthersSupplies, spendPayerSupplies, ownSupplySpend, behalfSpendRow} from "./supply-payer.js";
import {canRetire, openRetireDialog} from "../../campaign/retire-pc.js";
import {hurtFollowerBodies, restFollowers, followerRestRow, recoverFollowerPlan, recoverFoodEaters, recoverFoodKey, recoverFoodLimit, recoverFoodOf} from "./follower-rest.js";
import {openMakeCamp} from "../../camp/camp-flow.js";
import {magpieReminderRows} from "../../camp/camp-store.js";
import {EXPEDITION_LOG_SETTING} from "../../campaign/level-up-at-home.js";
import {openStruggleAsOne} from "../../struggle/struggle-flow.js";
import {beginAid} from "../../pc-asks/pc-ask-flow.js";
import {STRUGGLE_MOVE} from "../../struggle/struggle-rules.js";
import {rollProvisions, ON_THE_HOOF} from "./provisions.js";
import {buildMoveTierResults} from "../../utils/move-results.js";
import {knowThingsRollChoices, seekInsightRollChoices, advantageRollOptions, KNOW_THINGS_STAT, KNOW_THINGS_ADVANTAGE_MOVES, SEEK_INSIGHT_STAT, identifyArcanumAtTier} from "./arcana-identify.js";
import {movePickBonusesFor, withMovePickBonuses} from "./move-pick-bonuses.js";
import {statRuleIssues} from "./stat-rules.js";
import {ARTIFACT_STATE, artifactStateForTier, knowThingsArtifactResults, seekInsightArtifactResults,
	ARTIFACT_LEAD_SUGGESTIONS} from "./artifact-identify.js";
import {knowThingsRollOptions, latestMoveCard} from "./know-things.js";
import {enigmaForItem, enigmaHeld, gainEnigma, spendEnigma, ENIGMA_MAX, WANDERING_ENIGMA} from "./enigma.js";
import {readInventoryItemData} from "../../utils/inventory-item-data.js";
import {getStonetopSteadingActor} from "../../utils/world.js";
import { isPractice } from "../../tutorial/practice.js";
import {openChroniclePageForActor} from "../../utils/chronicle.js";
import {getDragEventData, deletionEntry, enrichHTML, imagePopout, renderTemplate, currentChatMode} from "../../utils/foundry-compat.js";
import { enrichWriteup } from "../../utils/enrich-writeup.js";
import {STEADING_DEFAULTS, StonetopSteading} from "../steading/StonetopSteading.js";
import {settleSteadingRoll} from "../steading/steading-roll.js";
import {readCurrentSeason, readCurrentYear} from "../../seasons/current-season.js";
import {loveLetterDater} from "./love-letter-date.js";
import {laboratoryNewlySelected, rollNaphthaYield} from "../../seasons/seasons-change-reminders.js";
import {markWildWaysXp, wildWaysState} from "./wild-ways.js";
import {openRitesOfTheLand} from "./rites-of-the-land.js";
import {HEALERS_ARTS, HEALERS_ARTS_STOCK, HEALERS_ARTS_STOCK_HP, recoverCarerActors, carerWis, recoverHeal, recoverBreakdown, recoverOutOfPlayReason, recoverRefusal, canReachCarerStock, payHealersArtsStock, spendsCarerStockDirectly} from "./healers-arts.js";
import {isOutOfPlaySafe, isUnliving, recoveredHpTo, slowToHeal} from "./deaths-door-actor.js";
import {createCharacterForUser} from "./create-character.js";
import {peopleNames, steadingPeopleActors, usedPersonPortraits, createPersonNpc, isActorRow, personRowActor, personRowKey, personRowIdentity, rebasePersonRows, addCharacterToSteadingPlayers} from "../steading/steading-people.js";
import {openPeoplePortraitPicker} from "../steading/PeopleGalleryDialog.js";
import {getBooleanSetting, getHoverDescriptionSetting, getObjectSetting,getRollStatChipsSetting, getCrewSectionsOpen, setCrewSectionsOpen, getMovesSectionsCollapsed, setMovesSectionsCollapsed, getArcanaSectionsCollapsed, setArcanaSectionsCollapsed, getArcanaContentExpanded, setArcanaContentExpanded, getArcanaCardsCollapsed, setArcanaCardsCollapsed, getFollowerCardsCollapsed, setFollowerCardsCollapsed, getInventoryLoreExpanded, setInventoryLoreExpanded, getSidebarCollapsed, setSidebarCollapsed, getOpenSheetsInEditMode, getAskRollModeEachRollSetting, isClassicLayout, isTimelineTabShown, layoutClasses, stampLayoutClass} from "../../settings.js";
import {bringDialogToFront} from "../../utils/front-on-open.js";
import {wireSidebarToggle} from "../../utils/sidebar-toggle.js";
import {openLedgerDialog} from "../../utils/ledger-dialog.js";
import {promptRoll, rollDamagePrompted, UNPROMPTED_ROLL} from "../../dialogs/RollDialog.js";
import {withSectionEditing} from "../../utils/section-editing.js";
import {applyLabelTooltips} from "../../utils/label-tooltips.js";
import {annotateInvocationEffects, splitEmpoweredEffect} from "./invocation-effects.js";
import {CONSECRATED_FLAME, INVOKE_THE_SUN_GOD, EMPOWERED_INVOCATIONS, showHolyLight} from "./holy-light.js";
import {ownedMoveNames, ownedMove, ownedLearnedMove, ownsLearnedMoveNamed, bookMoveName, moveLearnedIn} from "./owns-move.js";
import {FRONT_LINE_LEADER, PURSE_FIELD, presenceFor, spendPresence, paysWithPresence, purseChoiceHtml, pickedPurse} from "./front-line-presence.js";
import { crewIsExceptional, crewIsInured, crewInuredNote, companionIsExceptional, companionUniqueTraitOwed, BEAST_OF_LEGEND, EXCEPTIONAL_FROM_MOVE, HEROES_TO_THE_LAST } from "./follower-masters.js";
import { followerInPartyFlags, followerPartyPath, followerWholePartyPath, followsPartyAsWhole } from "./follower-party.js";
import { FOLLOWER_LOYALTY_MAX, SPEND_LOYALTY, changeFollowerLoyalty, costPaidSince, followerLoyalty, followerLoyaltyPath, loyaltyMover, strengthenBond, RADIANT_COUNTENANCE } from "./follower-bond.js";
import { handOffTargets, requestHandOff, unlinkRemovedFollower } from "./follower-handoff.js";
import { followerDoorCardHtml } from "./follower-deaths-door.js";
import { ANIMAL_COMPANION_MOVE, COMPANION_TRAIT_PICKS_PER_SPECIMEN, MAGNIFICENT_SPECIMEN_MOVE, companionPaidTraits, companionTagOptions, companionTraitAllowance } from "./animal-companion.js";
import { LOYAL_TO_THE_END, beastBondActions, companionConditions, lendStrength, loyalToTheEndTierActions } from "./companion-bond.js";
import { FOLLOWER_DEBILITIES, followerConditions, removeFollowerCondition, toggleFollowerCondition } from "./follower-conditions.js";
import { CompanionSetupDialog, companionSetupUpdate } from "./dialogs/CompanionSetupDialog.js";
import {GLORIOUS_SERVANT, INVOKE_CONSEQUENCE_BULLETS, TEN_PLUS_FLAG, consequenceBullet, debilityPayments, invokeCardFlags, invokeTenPlusCardBody, payDebility} from "./invoke-consequences.js";
import {DANCING_LIGHT, invocationLabel, invocationLabels, invokeWindowNotice, readOngoing, resolveInvocationUse} from "./ongoing-invocation.js";
import {invocationCountArgs, invocationCountCue} from "./invocation-count.js";
import {showJudgeMarks, condemnedContext, CONDEMN, CENSURE, CASTIGATE} from "./condemn.js";
import {PIETY, BOLSTER, PREPARATION_ARCANA, holdBlessing, shareBlessing} from "./roll-boosts.js";
import {giveAdvantageCardHtml, seekInsightQuestionsFor} from "./give-advantage.js";
import {IRON_WILL, UNFETTERED, ironWill, unfettered} from "./will-and-restraint.js";
import {openBolster, bolsterCardData, editPreparationFor, dropPreparation, preparationChip} from "./bolster.js";
import {openSteadingPlans, planBookCites, plansView, wireSteadingNotesTab} from "../steading/steading-plans.js";
import {editSteadingPlan} from "../steading/SteadingPlanDialog.js";
import {characterPlanStore} from "./character-plans.js";
import {inOverYourHeadCardHtml} from "./would-be-hero-cards.js";
import {pickPersonOnMap} from "../../dialogs/RelationshipLinkDialog.js";
import {readyRulebookIcon, openSharedRulebook} from "../../books/rulebook-icons.js";
import {PLAYER_RULEBOOK} from "../../books/rulebooks.js";
import { countOf, plural } from "../../utils/plural.js";

import {BINDING_ARBITRATION} from "./oaths.js";
import {CondemnedDialog} from "./dialogs/CondemnedDialog.js";
import {showBattleJoy, BATTLE_JOY, battleJoyEndsUnrolled} from "./battle-joy.js";
import {fightStateGlyphs, fightStateForStem, fightStateOn, setFightState, revealOnAttack, FIGHT_STATES, ownShakenName} from "./fight-states.js";
import {fearlessWords, inspirationChip, inspirationHeld} from "./inspiration.js";
import {actFearlessly} from "./inspiration-flow.js";
import {
	UP_WITH_PEOPLE, SOMEONE_ELSE, afterHeroPip, conversationPartners, converse, partnerSpendWords, rapportChips, rapportHeld,
	spendPartnerRapport, toggleNpcRapport, upWithPeopleCard,
} from "./up-with-people.js";
import {promptForText, ContentPickerDialog, pickContentOption} from "../../dialogs/content-picker.js";
import {onboardingWriteIns} from "./CharacterPossessions.js";
import {
	showBlessedMarks, BARKSKIN, TRACKLESS_STEP, SHARED_SOULS, AMULETS_TALISMANS, WARDS_BINDINGS,
	POTENT_WORKINGS, NATURES_WRATH, CHARM_POTENCY, charmSpentByRoll, charmPotencyText,
} from "./blessed-marks.js";
import {cardTierNow} from "../../utils/counted-tier.js";
import {BlessedMarksDialog} from "./dialogs/BlessedMarksDialog.js";
import {wrapGlyphTextContainers, wrapStonetopGlyphsInEl} from "../../utils/glyphs.js";
import {prepareMoveHoverBody} from "../../utils/move-hover.js";
import {StonetopAutocomplete} from "../../utils/autocomplete.js";
import {canAuthorCustomMoves, canAuthorCustomMovesOn, canCreateArcana} from "../../utils/authoring-gates.js";
import {enrichMoveRefsInEl, fetchMoveRef} from "../../utils/move-refs.js";
import {buildRelationshipRows, wireRelationshipTable, wireRelationshipLinks, relationshipDropResult, relationshipDropNotice} from "../../utils/relationship-hearts.js";
import {wireDropHighlight} from "../../utils/drop-highlight.js";
import {wireAvatarPreview, removeAvatarPreview} from "../../utils/avatar-preview.js";
import {relationshipViewContext, wireRelationshipBoard} from "../../utils/relationship-board.js";
import {BEAST_CATALOG} from "../../data/beasts.js";
import {parseFollowerArmor, followerArmorWithClause, buildCustomFollower, readinessCap, SHIELD_WALL_MOVE, wireFightingInNumbers, groupFightCardSummaries, nextFollowerOrder, crewGearArmor, crewBearsShield, applyTagEdits, editTagLayer, editTagList, orderedMoveName, isOrderedAttack} from "../../data/follower-build.js";
import {crewReadinessCap, formedInShieldWall, settleShieldWallOnOrder, shieldWallDefendBonus} from "../../fight/shield-wall.js";
import {settleFollowerReadinessOnAttack} from "../../combat/readiness-loss.js";
import {LOAD_LEVEL_LIMITS, poolCountFromClick, poolAtLimitKey} from "../../utils/load.js";
import {arcanaSummonFollowers, summonAsks, summonChoiceGroups, summonPickTicks, summonPicksComplete, resolveSummonChoices} from "../../data/arcana-summons.js";
import {isArcanumFrontMoveSlug} from "../../data/arcana-moves.js";
import {rolledTrackTouched, rolledUsesCount} from "./CharacterArcana.js";
import {contentElement} from "../../utils/dialogv2-content.js";
import {ArcanaSummonDialog} from "./dialogs/ArcanaSummonDialog.js";
import {offerSummonRepairs} from "./summon-repair.js";
import {IMPROVISE, RING_OF_DAAGON, arcanumAltRolls, arcanumCastingPenalty, chooseUnlockChoices, improviseOffer, improviseRollOptions, markConsequenceButton, mindOverMagicRoll, orderMissConsequenceActions, settleArcanumBoxTick} from "./arcana-seeker-moves.js";
import {joinNames} from "../../utils/strings.js";
import {availablePossessionFollowers} from "../../data/possession-followers.js";
import {FOLLOWER_MOVES} from "../../data/follower-moves.js";
import {FOLLOWER_DRAG_TYPE, splitFollowerName} from "../../data/follower-actor.js";
import { followerSupplySets, gearLineTicked, supplyLinePips } from "./follower-supplies.js";
import { groupMemberDragPayload, syncGroupMemberActors } from "./group-member-actors.js";
import { apartSignature, groupsApartHere } from "./group-member-rows.js";
import {CREW_INDIVIDUAL_NAMES, CREW_INDIVIDUAL_TAGS, CREW_INDIVIDUAL_TRAITS} from "../../data/steading-members.js";
import {resolvePortrait, portraitActionLabel} from "../../utils/portrait-frame.js";
import {displayPortraitSrc} from "../../book2-art/people-portraits.js";
import {followerFrameHandle, rosterMemberFrameHandle, followerPortraitPickUpdate, followerPortraitClearUpdate} from "../../utils/portrait-frame-handles.js";
import {clearRosterPortrait, readRosterPortrait, rosterAvatarContext, rosterPortraitList, rosterPortraitListPath, writeRosterPortrait} from "./roster-portraits.js";
import {openPortraitFrameEditor} from "../../utils/PortraitFrameDialog.js";
import {headerPortraitContext, usedActorPortraits, wirePortraitPopout, pointImagePopoutAt} from "../../utils/actor-portrait-picker.js";
import {addPopoutHeaderControl, addPortraitFrameControl, addTokenizerControl} from "../../utils/popout-header-control.js";
import {canOpenTokenizer, openTokenizer} from "../../utils/portrait-tokenizer.js";
import {ensureFollowerActors, followerActorFromLink, syncFollowerActors} from "./follower-actors.js";
import {adoptCrewPerson, crewPersonFor, ensureCrewMemberPeople, linkableCrewPeople, markCrewPersonDead, releaseCrewPerson, replaceCrewPerson, syncCrewMemberPeople} from "./crew-people.js";
import {INITIATE_BACKGROUND, activeInitiateOptions, backgroundChoicePatch, initiateBackground, initiateExceptional, initiateGearSeedData, initiateMoves, initiateOption} from "./initiates.js";
import {markLoreCaps, loreTickFits} from "./lore-pick-count.js";
import {barkskinMarks, wearsBarkskin, MOVE_ARMOR_BASE} from "./move-armor.js";
import {CLEARS_ON, clearTracksData, snapshotTracksClearedBy} from "./background-tracks.js";
import {askWalkItOffInstead, debilityData} from "./walk-it-off.js";
import {STARTING_INVOCATIONS_FLAG, learnedInvocations, rerunInvocations, startingInvocations} from "./starting-invocations.js";
import {chipsFrom, normalizeReminders} from "./gear-reminders.js";
import {localize, format} from "../../utils/i18n.js";
import {promptRaiseFromDead} from "../../hooks/DeathsDoorPrompt.js";
import { wireKeyboardButtons } from "../../utils/keyboard-buttons.js";
import { replaceKeepingTooltip, dropTooltipWithin, restoreTooltip } from "../../utils/tooltip-handoff.js";
import { INSERT_TAB_PREFIX, INSERT_FORM_STEM, insertFormGlyph } from "./homebrew-inserts.js";
import { personOptionDetail, personOptionLabel } from "../../utils/people-groups.js";
import { fitNamePlate, releaseNamePlate } from "./name-plate-fit.js";

const _STAT_KEYS = new Set(["str", "dex", "con", "int", "wis", "cha"]);
const _STAT_CHOICES = [..._STAT_KEYS].map(k => [k, k.toUpperCase()]);

const STAT_TOOLTIPS = {
	str: "Your physical power and ability to use it. Roll +STR to Clash, or to Defy Danger with raw might or power.",
	dex: "Your grace and fine motor control. Roll +DEX to Let Fly, or to Defy Danger with speed, agility, finesse.",
	int: "Your memory, learning, and quick thinking. Roll +INT to Know Things, or to Defy Danger via expertise or a clever plan.",
	wis: "Your intuition, self-control, and awareness. Roll +WIS to Seek Insight, or when you rely on your willpower or senses to Defy Danger.",
	con: "Your stamina, grit, determination, and endurance. Roll +CON to Defend, or to Defy Danger by holding steady or enduring hardship.",
	cha: "Your ability to charm and connect with others, and to get a read on what others want. Roll +CHA to Persuade, or to Defy Danger socially.",
};

// Hover tooltips for the vitals row (Damage/HP/Armor/XP/Level), keyed by the
// label's data-vital attribute. Gated by hoverDescriptionsVitals.
const VITAL_TOOLTIPS = {
	damage: "Your damage die. Roll it when you deal damage; moves, gear, and tags can raise or lower it.",
	hp:     "Hit points. Lose them when you take damage; at 0 HP you're dying and must face Death's Door. Your max is set by your playbook and CON.",
	armor:  "Reduces the damage you take: subtract it from each hit. Computed from the gear you're wearing.",
	xp:     "Experience. Mark 1 XP on a miss (roll 6-) and from some moves; when the track fills, spend it to level up.",
	level:  "Your character level. Higher levels let you learn advanced moves and raise the XP needed to advance.",
};

// Suggested "where their armor comes from" values for the follower armor row.
// Free-type: these are autocomplete hints only — a player can pick one, combine
// them, type their own, or leave it blank (no source is a perfectly valid state).
const FOLLOWER_ARMOR_SOURCES = [
	"Leather armor",
	"Padded armor",
	"Thick hides",
	"Scale armor",
	"Chainmail",
	"Brigandine",
	"Shield",
	"Helm",
	"Natural (tough hide)",
];

const _esc = escHtml;

// What a wound carries past its name, one line each: that it is a Death's Door mark, what it still
// needs, the plan to adapt to it, and its lasting tag. One list for the wound line's hover tooltip
// and the wound's own window, so neither drops a field the other shows. Each line is `{label, text}`
// (label may be ""), plus an optional `icon`; woundDetailsHtml draws them. The Death's Door line carries
// the sheet line's skull, which the template draws itself and so never reached the window or the hover.
// Reads a WoundSnapshot or a stored record alike.
function woundDetails(w) {
	const lines = [];
	if (w.origin === "deaths-door") lines.push({ label: "", text: "Death's Door mark", icon: "fa-skull" });
	if (w.requirementNote) lines.push({ label: "Needs", text: w.requirementNote });
	const progress = planProgressOf(w.planRequirements);
	if (w.planNote || progress.total) {
		const done = progress.total ? `(${progress.done}/${progress.total} done)` : "";
		lines.push({ label: "Plan", text: [w.planNote, done].filter(Boolean).join(" ") });
	}
	if (w.mechanicalTag) lines.push({ label: "", text: w.mechanicalTag });
	return lines;
}

// How a wound shows (wound-display.js): a healed one as a scar, an unknown status as problematic.
function woundShownStatus(w) {
	if (w.healed) return "scar";
	return w.status in WOUND_STATUS_GLYPH ? w.status : "problematic";
}

// The details as escaped HTML, an element per line with its label bold: `cls` names the line's
// class, `tag` its element (a span in the tooltip, whose sanitizer, core's cleanHTML, keeps span, strong
// and an <i> with its class and aria-hidden). The icon takes the line's own ink: the sheet's
// `.stonetop-wound-dd` grey is for paper and would sink into the tooltip's dark ground.
function woundDetailsHtml(lines, cls, tag = "span") {
	return lines.map(({ label, text, icon }) => `<${tag} class="${cls}">${icon ? `<i class="fas ${icon}" aria-hidden="true"></i> ` : ""}${label ? `<strong>${_esc(label)}:</strong> ` : ""}${_esc(text)}</${tag}>`).join("");
}

// "You start knowing 2" (the Invocations insert): how many Invocations onboarding gives with this
// playbook, a playbook Item or the character's playbook data. 0 for one with no Invocations of its
// own, whose character (a borrower through Invoke the Sun God) learns them all at level-up.
function _startingInvocationCount(playbook) {
	const raw = playbook?.flags?.stonetop?.invocations ?? playbook?.invocations;
	return raw?.options?.length ? (raw.startingCount ?? 2) : 0;
}

// Whether the playbook a character has (`system.playbook`: { name, slug }) is the playbook Item
// `doc`. By slug where both carry one, since a Would-be Hero can retitle their playbook's NAME;
// by name otherwise. A change of playbook clears the old one's data (clearPlaybookData), so the
// same one again must never read as a change.
function _isSamePlaybook(current, doc) {
	const slug = doc?.system?.slug;
	if (current?.slug && slug) return current.slug === slug;
	return (current?.name ?? "") === (doc?.name ?? "");
}

/**
 * Every move in a snapshot's movelist, flattened — basic, expedition, playbook, learned, the
 * "other" moves both flat and in their custom groups, post-death, and love letters.
 *
 * One enumeration because two callers need the same one and would drift apart: the wound
 * reminder's name list, and `_printedMoveSource`, which has to find a row's SOURCE text whether
 * or not that row is an owned item. A section added to the sheet and missed here goes quiet in
 * both — no reminder to attach a wound to, and a card that falls back to scraping the DOM.
 *
 * `loveLetters: false` leaves the letters out, for a reader who is not the sheet's owner: a letter
 * is for the one player it was written to, and every player may read every sheet (shared-sheets.js).
 */
function* _movelistMoves(movelist, { loveLetters = true } = {}) {
	if (!movelist) return;
	yield* movelist.basicMoves ?? [];
	yield* movelist.expeditionMoves ?? [];
	yield* movelist.playbookMoves ?? [];
	yield* movelist.learnedMoves ?? [];
	yield* movelist.otherMoves ?? [];
	for (const group of movelist.otherGroups ?? []) yield* group?.moves ?? [];
	yield* movelist.postDeathGroup?.moves ?? [];
	if (loveLetters) yield* movelist.loveLetters ?? [];
}

function _formatResultLine(text) {
	return _esc(text).replace(/^(7\+|10\+|7-9|6-):/, "<strong>$1:</strong>");
}

// Whether a guided move has anything to open a dialog FOR. A move that only rolls opens one to
// ask how; a move that neither rolls nor is rollable has nothing to decide, so its name-click
// posts its text to chat instead.
function _guidedCharacterMoveHasAction(guide, rollable = null) {
	return Boolean(rollable || guide?.roll);
}

// The most draws in a row a render asked for mid-draw may chain (StonetopCharacterSheet#_render).
const RENDER_AGAIN_LIMIT = 3;

/**
 * Potent Workings' offer in the Amulets & Talismans crafting window: "you may spend 1 additional
 * Stock to choose 1", so "neither" is the default and the two options are radios. `cost` is the
 * WHOLE price with the extra Stock (a _stockCostView); when the purse cannot cover it the options
 * are shown disabled with the reason, as a missing button would be unexplained.
 */
export function _potentWorkingsHtml(cost) {
	const off = cost?.affordable ? "" : " disabled";
	const option = (value, label, extra = "") => `<label class="stonetop-homestead-choice">
		<input type="radio" name="potentWorkings" value="${value}"${value === "" ? " checked" : off}>
		<span>${_esc(label)}</span>${extra}
	</label>`;
	const [harm, retains] = CHARM_POTENCY;
	return `<div class="stonetop-homestead-reference stonetop-potent-workings">
		<strong>${_esc(POTENT_WORKINGS)}: spend 1 additional ${_esc(cost?.label ?? "Stock")} to choose 1</strong>
		<div class="stonetop-homestead-choice-list">
			${option("", "Neither")}
			${option(harm.key, harm.label, ` <input type="text" name="potentHarm" placeholder="fire, poison, falling..."${off}>`)}
			${option(retains.key, retains.label)}
		</div>
		${cost?.affordable ? "" : `<p class="stonetop-move-cost-warn">Not enough ${_esc(cost?.label ?? "Stock")} for the additional ${cost?.amount ?? 2}.</p>`}
	</div>`;
}

/**
 * The Potent Workings choice off the crafting window: null for "neither", `{ extraHarm, retains }`
 * for a choice (the charm row's own two fields), or `{ invalid: true }` for "an additional type of
 * harm" with no harm named, which would buy nothing.
 */
export function _readPotentWorkings(html) {
	const root = html?.[0] ?? html;
	const choice = root?.querySelector?.('[name="potentWorkings"]:checked')?.value ?? "";
	if (choice === "retains") return { extraHarm: "", retains: true };
	if (choice !== "harm") return null;
	const harm = String(root?.querySelector?.('[name="potentHarm"]')?.value ?? "").trim();
	return harm ? { extraHarm: harm, retains: false } : { invalid: true };
}

/**
 * What a deferred-spend move may buy on top of its own price, keyed by the BOOK move it rides on;
 * _deferredStockGuide hangs the entry on the guide as `spendExtra`, so the guided-move window names
 * no move itself. `ownsLearned` is the move that unlocks the offer (LEARNED only), `amount` the extra
 * it costs, `html(cost)` draws the offer priced at the whole of it, `read(html)` takes the choice off
 * the form (null for none, `{ invalid: true }` for one that buys nothing, warned with `invalid`), and
 * `receipt(choice)` is the line the card says it with.
 */
// A Map, so a move named after an Object.prototype key finds nothing.
const DEFERRED_SPEND_EXTRAS = new Map([
	// Potent Workings (level 6, requires Amulets & Talismans): "When you craft a protective charm, you
	// may spend 1 additional Stock to choose 1". The choice rides the charm laid next (MOVE_ROLL_EFFECTS).
	[AMULETS_TALISMANS, {
		ownsLearned: POTENT_WORKINGS,
		amount:      1,
		html:        _potentWorkingsHtml,
		read:        _readPotentWorkings,
		invalid:     "Potent Workings: name the additional type of harm, or choose the other option.",
		receipt:     potency => `${POTENT_WORKINGS}: this charm ${charmPotencyText(potency)}`,
	}],
]);

/**
 * Whether a move's posted card may carry the chat "Spend N Stock" button: only for a MOVE this
 * actor itself owns (one of its own items, not a compendium document or another sheet's) and has
 * LEARNED (owns-move.js#moveLearnedIn). A player's own move counts: its text is what it costs.
 */
export function _stockSpendOffered(actor, item) {
	if (!actor || item?.type !== "move") return false;
	const items = actor.items;
	const id = item.id ?? item._id;
	const own = id != null && (items?.get?.(id) ?? [...(items ?? [])].find(i => (i?.id ?? i?._id) === id));
	return !!own && (own === item || item.parent === actor) && moveLearnedIn(own, items);
}

/**
 * The moves that open a dialog before they roll, keyed by move name.
 *
 * THREE entries, and that is the whole reachable population. A guide is found either by
 * _guidedMoveForRollable — which needs the move to have a rollType, since a move without one
 * has no `.rollable` on its title (see tab-moves.hbs) — or by a caller that names it outright, which only
 * Recover's own button does.
 *
 * The table used to carry 24 more: every playbook and expedition move with a "pick 1" list in
 * its text. Not one of them could ever be reached, because none of them rolls. They were a
 * second, abbreviated copy of prose that already ships in the compendium, behind a door with no
 * handle — and they had already drifted from it (A Safe Place's three separate "reveal" options
 * are one sentence in the printed move).
 *
 * Their lists were not lost with them, and are not wired up here either. A move that never rolls
 * now offers its choices on the card its text is posted to (chat.js#pickableMoveDescription):
 * the move's OWN printed list, made tickable, persisted on the message like a roll card's. That
 * covers every such move rather than the 24 someone got to, needs no second click, and has no
 * copy to drift.
 *
 * A guide is REFERENCE plus, at most, what has to be answered before the dice: `trigger`,
 * `results` and `note` are read, and `roll` is a stat key ("wis") or "ask" to pick one in the
 * dialog. No free-text boxes — nothing stored what was typed into them (the homefront dialogs on
 * the steading sheet lost theirs for the same reason) — and no pre-roll tick lists: Forage's
 * "10+ pick 2, 7-9 pick 1" cannot be chosen before the dice have said which, and its four
 * options are printed on the result card with the tier's count above them, so ticking them in
 * the dialog only asked for a guess. (To make those a real checklist on the card, give the
 * Forage ITEM a `system.pickOptions` — the roll engine renders and persists one from that.)
 */
/**
 * The moves that CHARGE before they roll — `cost` makes the dialog say the price, show what is
 * in the purse, and refuse the dice when it cannot be paid (see _stockCostView).
 *
 * Only a move whose ONE trigger both spends and rolls belongs here. Eleven shipped moves cost
 * Stock and five of those roll, but three of the five spend at one moment and roll at quite
 * another: Amulets & Talismans and Wards & Bindings pay when the charm is crafted or the
 * boundary marked, and roll later — when that harm actually comes, when those wards are tested —
 * and Veil pays at the veiling and rolls when the deception is scrutinised. Gating THOSE rolls
 * on Stock would refuse a Blessed the roll for a charm they already paid for, possibly sessions
 * ago. They get a `spend` instead, built for them off their own printed text — the same price,
 * the same purse, the same missing-button gate, on a button of their own that leaves the roll
 * alone (see _deferredStockGuide). The remaining six Stock moves (Barkskin, Call the Spirits,
 * Healer's Arts, Potent Workings, Shared Souls, Trackless Step) never roll at all, so there is no dialog to open; they
 * pay on the card their name-click posts (see _stockSpendButtonHtml).
 */
export const GUIDED_CHARACTER_MOVES = {
	"Danu's Grasp": {
		trigger: "When you call on the world itself to bind a spirit or a perversion of nature, spend 1 Stock and roll +WIS.",
		results: [
			"10+: as 7-9, but both apply.",
			"7-9: roots, vines, and earth pull at them, and they pick 1.",
			"6-: the GM makes a move.",
		],
		cost: { amount: 1, label: "Stock" },
		note: "The Stock is spent when you roll. If this brings them to 0 HP, they are pulled into the earth and bound in rune-etched stone.",
		// Nature's Wrath (level 6, requires Danu's Grasp): "Danu's Grasp gains the area tag and can
		// affect any creature. A mortal reduced to 0 HP is subdued or killed (your choice) rather
		// than bound in stone." Read per opening, LEARNED only; the area tag rides the 2d4 damage
		// card (combat/attack-flow.js#rollOptionDamage).
		noteFor: actor => ownsLearnedMoveNamed(actor, NATURES_WRATH)
			? "The Stock is spent when you roll. Nature's Wrath: this can affect any creature, and its damage has the area tag. "
				+ "A mortal brought to 0 HP is subdued or killed (your choice); anything else is pulled into the earth and bound in rune-etched stone."
			: null,
		roll: "wis",
	},
	"Suck the Poison Out": {
		trigger: "When you draw a malady from a patient's body, mind, or soul, spend 1 Stock and roll +WIS.",
		results: [
			"10+: you remove the malady and can discard it or store it in your pouch (taking the space of 1 Stock).",
			"7-9: you remove it, but choose 1: lingering harm to your patient; you suffer some of its effects; or it is dangerous to discard.",
			"6-: the GM makes a move.",
		],
		cost: { amount: 1, label: "Stock" },
		// The 10+'s "store it in your sacred pouch" is a button on the roll card (sacred-pouch.js): the
		// malady is only drawn once the dice have said so.
		note: "The Stock is spent when you roll. On a 10+, the roll card offers to store the malady in your pouch, where it takes the space of 1 Stock until you discard it or inflict it on another.",
		roll: "wis",
	},
	// No cost to gate: the roll is for USING the borrowed power. The loan comes first and is not a roll,
	// so this window carries the "store it" button (`pouchStore`, sacred-pouch.js); the 7-9's "lose the
	// power" is a button on the roll card.
	"Borrow Power": {
		trigger: "When a spirit or beast loans you power, ask the GM for one of its tags or moves. Store it in your pouch in place of 1 Stock. When you use the borrowed tag or move, roll +WIS.",
		results: [
			"10+: you do it and can use the power again.",
			"7-9: you do it, but lose the power.",
			"6-: the GM makes a move.",
		],
		note: "The borrowed power takes the space of 1 Stock in your pouch. Store it here when it is loaned; on a 7-9 the roll card offers to lose it.",
		pouchStore: { kind: "power", label: "Store the borrowed power" },
		roll: "wis",
	},
	"Forage": {
		trigger: "When you spend a few hours seeking food in the wild, roll +WIS. In winter, you have disadvantage.",
		// The move prints no miss of its own (Book I p.79); p.336's GM advice is what the card offers (ROAD-11),
		// the same words as the pack's moveResults so the dialog and the card agree.
		results: ["10+: pick 2.", "7-9: pick 1.", "6-: The GM makes a move. Maybe the land is barren or picked clean, the whole party marks a debility from hunger, or you stumble into danger."],
		note: "Provisions can substitute for supplies when you Make Camp, 1-for-1. The four options are on the result card; take as many as the roll allows. In winter the disadvantage is added to the roll for you, from the steading's season. A Blessed Raised by Wolves has advantage, also added for them; in winter the two cancel and the roll goes straight.",
		roll: "wis",
	},
	"Recover": {
		trigger: "When you take time to catch your breath and tend to what ails you, expend 1 use of supplies and regain HP equal to 4 + Prosperity.",
		results: ["You can't gain this benefit again until you take more damage."],
		note: "When you tend to a debility or problematic wound, say how. The GM will say it's taken care of, or tell you what else is required. Under the care of someone with Healer's Arts, you recover extra HP equal to their WIS; if they also spend 1 Stock, you heal 5 more and your wounds are stabilized.",
	},
	// Kept so every way into the move still arrives at _openGuidedCharacterMove, which hands it to the
	// shared window (module/struggle/) before this text is ever drawn: the move is the party's, not
	// one character's roll.
	"Struggle as One": {
		trigger: "When you Defy Danger as a group, establish the party's approach and each roll +STAT (per Defy Danger).",
		results: [
			"10+: you do well enough to get someone else out of a spot, if you can tell us how.",
			"7-9: you pull your weight.",
			"6-: you find yourself in a spot — the GM will describe it or ask you to.",
		],
		note: "If you roll a 6- but someone saves you, don't mark XP.",
		roll: "ask",
	},
};

// Expedition moves that open their own bespoke dialog instead of the generic
// guided modal. Keyed by move name so the click handler stays a single lookup.
const EXPEDITION_MOVE_HANDLERS = {
	Requisition: sheet => sheet._onRequisition(),
	Outfit:      sheet => sheet._onOutfitOpen(),
	"Make Camp": sheet => sheet._onMakeCampOpen(),
};

// Description-only moves whose USE does something beyond posting their text. These have no
// rollType, so they fall through every roll path to the "post it to chat" tail — and posting
// the text IS using them. Keyed by move name so both tails (the move-name click and the hotbar
// macro) stay one lookup, and so a fourth playbook adds a row here rather than another method
// plus a call at each site, where the two can silently drift apart.
//
// Matched on the resolved ITEM, never the row's text: an un-owned playbook row posts its text
// with no item id at all, and a player-authored custom move can carry any name. Each handler
// does its own gating (editable, and the move LEARNED: an un-learned move is kept on the sheet
// switched off, so clicking it posts its text and does nothing more).
const MAKE_A_PLAN = "Make a Plan";
const ARCANE_ADEPT = "Arcane Adept";
const MOVE_USE_EFFECTS = {
	[CONSECRATED_FLAME]:  sheet => sheet._consecrateFlame(),
	[CONDEMN]:            sheet => sheet._openCondemnedIfJudge(CONDEMN),
	// Censure is where Castigate's 1d4 lands, and clicking Castigate is the same act: the player is
	// reaching for the damage, and the damage only ever comes from a Censure. One method, so the two
	// cannot drift into rolling twice or not at all.
	[CENSURE]:            sheet => sheet._censure(CENSURE),
	[CASTIGATE]:          sheet => sheet._censure(CASTIGATE),
	[BINDING_ARBITRATION]: sheet => sheet._openCondemnedIfJudge(BINDING_ARBITRATION),
	// The Blessed's three description-only marking moves. Using one IS laying a mark, and a
	// Blessed handed no way to write it down is back to keeping the list in their head.
	[BARKSKIN]:           sheet => sheet._openBlessedMarksIfBlessed(BARKSKIN),
	[TRACKLESS_STEP]:     sheet => sheet._openBlessedMarksIfBlessed(TRACKLESS_STEP),
	[SHARED_SOULS]:       sheet => sheet._openBlessedMarksIfBlessed(SHARED_SOULS),
	// Rites of the Land holds the Boon on the character, may spend a Surplus and clear a debility
	// on the steading, and can promise advantage on a Fortunes roll nobody has made yet. Three
	// documents and a fourth thing to remember next season — so it gets a walkthrough.
	[RITES_OF_THE_LAND]:  sheet => sheet._openRitesOfTheLand(),
	// A Ranger On the Hoof procures the day's food while the party walks. There is no roll tier
	// to it, so using the move IS collecting: the prompt asks the one question its text asks
	// (winter or barren terrain?) and rolls the 1d6 accordingly.
	[ON_THE_HOOF]:        sheet => sheet._onTheHoof(),
	// Piety's worship holds the Lightbearer 1 Blessing and 1 for each faithful PC who took part,
	// which is a question only the player can answer, so using the move asks it.
	[PIETY]:              sheet => sheet._piety(),
	// Bolster (homefront, Book I p.524): how long they prepared, and so how much Preparation they hold.
	[BOLSTER]:            sheet => sheet.isEditable && openBolster(sheet.actor),
	// Iron Will's 1d4 at themselves, asked; Unfettered's debility, picked (will-and-restraint.js).
	[IRON_WILL]:          sheet => sheet.isEditable && ironWill(sheet.actor),
	[UNFETTERED]:         sheet => sheet.isEditable && unfettered(sheet.actor),
	// Make a Plan (homefront, Book I p.530): the GM's requirements are written down with tick boxes, so
	// using it opens this character's plan editor. Arcane Adept is "Make a Plan to invent it" (the Seeker).
	[MAKE_A_PLAN]:        sheet => sheet.isEditable && editSteadingPlan(characterPlanStore(sheet.actor)),
	[ARCANE_ADEPT]:       sheet => sheet.isEditable && ownsLearnedMoveNamed(sheet.actor, ARCANE_ADEPT) && editSteadingPlan(characterPlanStore(sheet.actor)),
};

// The same idea for moves that ROLL: their use does not fall through to the post-it-to-chat tail,
// so MOVE_USE_EFFECTS never sees them. Only the Blessed's two +INT marking moves are here — both
// lay something that stands afterwards, and both are ordinary fixed-stat rolls, so consulting this
// once the roll has resolved catches every way of making them. BOTH roll entry points do it: the
// Moves tab's click and rollMoveById, which is where a move on the hotbar arrives.
//
// `ctx.phase` is which of a deferred-spend move's two moments this is (_deferredStockGuide):
// "spend" at the crafting, "roll" (the default) once the dice have landed. Amulets & Talismans
// tells them apart: the crafting lays a charm (with any Potent Workings choice paid for beside it),
// and the roll USES one, "it loses its potency after 1 use" (_charmUsedByRoll).
const MOVE_ROLL_EFFECTS = {
	[AMULETS_TALISMANS]: (sheet, ctx = {}) => ctx.phase === "spend"
		? sheet._openBlessedMarksIfBlessed(AMULETS_TALISMANS, { pendingCharm: ctx.potency ?? null })
		: sheet._charmUsedByRoll(ctx),
	[WARDS_BINDINGS]:    sheet => sheet._openBlessedMarksIfBlessed(WARDS_BINDINGS),
};

// Moves whose roll IS another move's roll, and so open that one INSTEAD of rolling. Hard to Kill
// is "when you are at Death's Door, you can roll +CON": the Death's Door walkthrough already folds
// it in (+CON, the 7-9 trade), so a plain +CON card of its own changed nothing and doubled the
// real roll. Asked first in _resolveMoveRollPrompts, the one ladder every roll path walks (the
// Moves tab, the hotbar, the fight ring). Each answers whether it took the roll over; false lets the
// plain roll go ahead.
//
// An Invoke the Sun God roll that has not said which Invocation it is for (no pick context: the Moves
// tab, the hotbar, the fight ring) asks that first and goes the way a tap on that Invocation does
// (_invokeWhichInvocation); the invoke window's own roll always carries one, and is not asked again.
//
// The inserts' own 0-HP moves are the same case as Hard to Kill: Undying, Tethered and Dark Succor are
// resolved by their walkthrough (UndeathDialog), which marks the costs, and a plain card from the hotbar or
// the Moves tab resolved nothing (Undying's even paid +1 XP on the miss the walkthrough does not).
const MOVE_ROLL_INSTEAD = {
	[HARD_TO_KILL]:       async sheet => { await sheet._rollHardToKill(); return true; },
	[INVOKE_THE_SUN_GOD]: (sheet, { shiftKey, pickContext }) => !pickContext && sheet._invokeWhichInvocation({ shiftKey }),
	...Object.fromEntries(UNDEATH_MOVE_NAMES.map(name => [name, sheet => sheet._rollUndeathMove(name)])),
};

// The Death's Door card's words for someone who left play without passing the Last Door
// (deaths-door.js#lostToTheGm), by how. Anyone else who is `dead` reads the plain deadHint.
const _LOST_HINT = { monster: "monsterHint", threat: "threatHint" };

/** Which sentence the scales' tooltip says, given what the Judge is actually holding. */
function _judgeMarksTooltipKey(brands, oaths) {
	if (brands && oaths) return "stonetop.condemn.bothTooltip";
	if (brands) return "stonetop.condemn.someTooltip";
	if (oaths) return "stonetop.condemn.oathsTooltip";
	return "stonetop.condemn.noneTooltip";
}

/**
 * What the two TOGGLE glyphs in the header say, per state. The candle and the Battle Joy are the
 * same control twice — one state, flipped, with a read-only face for a viewer who cannot write —
 * and the only thing that differs between them is these six strings.
 *
 * Spelled out per glyph rather than derived from a stem because the two key families are not
 * symmetric (`litLabel` against `onLabel`, `readOnlyLit` against `readOnlyOn`). Naming them once
 * here is what lets the markup be shared; renaming the keys to match would be a bigger change to
 * make in the language files than it saves.
 */
const HOLY_LIGHT_GLYPH = {
	label:    { on: "stonetop.holyLight.litLabel",    off: "stonetop.holyLight.unlitLabel" },
	tooltip:  { on: "stonetop.holyLight.litTooltip",  off: "stonetop.holyLight.unlitTooltip" },
	readOnly: { on: "stonetop.holyLight.readOnlyLit", off: "stonetop.holyLight.readOnlyUnlit" },
};
const BATTLE_JOY_GLYPH = {
	label:    { on: "stonetop.battleJoy.onLabel",     off: "stonetop.battleJoy.offLabel" },
	tooltip:  { on: "stonetop.battleJoy.onTooltip",   off: "stonetop.battleJoy.offTooltip" },
	readOnly: { on: "stonetop.battleJoy.readOnlyOn",  off: "stonetop.battleJoy.readOnlyOff" },
};

/**
 * Which of a toggle glyph's sentences apply right now.
 *
 * Picked here rather than branched in the template: it is a FOUR-way choice — on or off, crossed
 * with writable or read-only — and four nested `{{#if}}`s inside an HTML attribute is exactly how
 * these two glyphs came to be written out in full twice over.
 */
function _toggleGlyphKeys(keys, on, editable) {
	const state = on ? "on" : "off";
	return { labelKey: keys.label[state], tooltipKey: (editable ? keys.tooltip : keys.readOnly)[state] };
}

/**
 * Recover's "regain HP equal to 4+Prosperity" (Book I p.328), off the snapshot's OUTFIT, where
 * buildSnapshot puts 4+Prosperity (InventorySnapshot is { outfit, possessions, ... }). It used to be
 * read off the inventory itself, which never has it, so every Recover healed the fallback 4. 4+0
 * when Prosperity can't be read ("+0 by default", p.88), which the snapshot already answers
 * (StonetopCharacter#getSmallItemLimit).
 */
function _recoverHealBase(snapshot) {
	return snapshot.inventory.outfit.smallItemLimit;
}

/**
 * What a rest (Recover, Convalesce) would see to of the character's own, off `snapshot`: their active
 * debilities, their open wounds, and the marked tracks that `clears` (background-tracks.js#CLEARS_ON)
 * empties. All empty for the Unliving: a Ghost or a Revenant gains nothing from either, and only the
 * followers who rest with them do (the user's ruling, 2026-10-27).
 */
function _ownRestNeeds(snapshot, { unliving = false, clears = null } = {}) {
	if (unliving) return { debilities: [], openWounds: [], tracks: [] };
	return {
		debilities: (snapshot.debilities ?? []).filter(d => d.active),
		openWounds: (snapshot.wounds ?? []).filter(w => !w.healed),
		tracks:     clears ? snapshotTracksClearedBy(snapshot, clears).filter(t => t.marked) : [],
	};
}

/**
 * The "pay with…" field shared by every dialog that spends a use of supplies.
 *
 * A single eligible purse renders as a sentence, not a radio: there is nothing to choose, and a
 * lone radio button that cannot be unpicked is a control pretending to be one. Two or more render
 * as radios, defaulting to the first (supply-cost.js#defaultSupplyPurse drains the printed rows
 * before a larder or a vial).
 *
 * Whatever is being carried but CANNOT pay is listed underneath with the reason, because that is
 * the question the field actually raises: a player with four uses of provisions looking at a
 * Recover dialog wants to know why they are not on the list, and "they are not on the list" is
 * not an answer. See supply-cost.js for both directions of that rule.
 */
function _supplyPurseFieldHtml(purses, legend, { others = [], note = "" } = {}) {
	const { eligible, ineligible } = purses;
	// `others` are further rows, `{value, label, remaining}`, that someone else pays from (_payWithFieldHtml):
	// with any of them there is a choice, so even a lone purse of one's own is a radio.
	const rows = [...eligible.map(p => ({ value: p.slug, label: p.label, remaining: p.remaining })), ...others];
	const body = rows.length === 1 && !others.length
		? `<p class="stonetop-supply-purse-only">${_esc(rows[0].label)} <span class="stonetop-supply-purse-left">(${rows[0].remaining} left)</span></p>`
		: rows.map((p, i) => `<label class="stonetop-supply-purse">
				<input type="radio" name="supplyPurse" value="${_esc(p.value)}"${i === 0 ? " checked" : ""}>
				<span>${_esc(p.label)} <span class="stonetop-supply-purse-left">(${p.remaining} left)</span></span>
			</label>`).join("");
	const refused = ineligible.map(p => `<li><strong>${_esc(p.label)}</strong> (${p.remaining}): ${_esc(p.reason)}</li>`).join("");
	return `<div class="stonetop-supply-purses">
		<p class="stonetop-homestead-subhead">${_esc(legend)}</p>
		${body}
		${refused ? `<ul class="stonetop-supply-purse-refused">${refused}</ul>` : ""}
		${note ? `<p class="stonetop-homestead-note">${_esc(note)}</p>` : ""}
	</div>`;
}

/**
 * The "Pay with" field when someone else could pay as well ("or someone else must expend a use on their
 * behalf", Book I p.246): this character's own purses first, then each other character's
 * (supply-payer.js#supplyPayersFor), one radio each, and what of their own cannot pay still listed with
 * why. A payer's value is `id::slug`. With nobody else to pay it is the plain field above.
 */
function _payWithFieldHtml(purses, payers, legend) {
	if (!payers?.length) return _supplyPurseFieldHtml(purses, legend);
	const others = payers.flatMap(payer => payer.purses.eligible.map(p => ({
		value: `${payer.id}::${p.slug}`, label: `${payer.name}'s ${p.label.toLowerCase()}`, remaining: p.remaining,
	})));
	return _supplyPurseFieldHtml(purses, legend, { others, note: game.i18n.localize("stonetop.specialMoves.recover.otherPayerNote") });
}

/**
 * Which purse, and whose, the "Pay with" field answers: `{purse, payer}`, `payer` the paying character's
 * entry from supplyPayersFor or null for this character's own. The first own purse (else the first
 * payer's) when the field offered no choice. `html` is the window's jQuery, or its form element.
 */
function _chosenPayWith(html, purses, payers = []) {
	const field = 'input[name="supplyPurse"]:checked';
	const value = String((typeof html?.querySelector === "function" ? html.querySelector(field)?.value : html?.find?.(field)?.val()) ?? "");
	const [id, slug] = value.includes("::") ? value.split("::") : [null, value];
	if (id) {
		const payer = payers.find(p => p.id === id) ?? null;
		const purse = payer?.purses.eligible.find(p => p.slug === slug) ?? null;
		if (payer && purse) return { purse, payer };
	}
	const own = purses.eligible.find(p => p.slug === slug) ?? defaultSupplyPurse(purses);
	if (own) return { purse: own, payer: null };
	const first = payers.find(p => p.purses.eligible.length) ?? null;
	return first ? { purse: first.purses.eligible[0], payer: first } : { purse: null, payer: null };
}

/**
 * The followers a Recover or Convalesce can take along: one unticked box per body below max (follower-rest.js).
 * `food` (follower-rest.js#recoverFoodLimit) when the followers' own food is all there is to pay with.
 */
export function restFollowersHtml(bodies, { legend, gain, food = null }) {
	if (!bodies?.length) return "";
	// Some set of ticks the food can't pay for: said, and wireRestFollowerLimit keeps the ticks within it. The
	// worst set is everyone their own food at home does not cover.
	const home = new Map((food?.home ?? []).map(s => [s.key, s]));
	const healable = bodies.filter(b => b.healable !== false);
	const unfed = Object.entries(recoverFoodEaters(healable)).reduce((n, [key, count]) => n + Math.max(0, count - (home.get(key)?.held ?? 0)), 0);
	const capped = !!food && unfed > food.party;
	const total = capped ? food.party + [...home.values()].reduce((n, s) => n + s.held, 0) : 0;
	const notes = [];
	if (capped && total < healable.length) notes.push(game.i18n.format("stonetop.specialMoves.recover.followersFoodLimit", { count: total }));
	if (capped && home.size && healable.some(b => !home.has(recoverFoodKey(b)))) {
		notes.push(game.i18n.format("stonetop.specialMoves.recover.followersFoodHome", { names: joinNames([...home.values()].map(s => s.name)) }));
	}
	const foodData = b => {
		const own = capped ? home.get(recoverFoodKey(b)) : null;
		return own ? ` data-rest-food-key="${_esc(own.key)}" data-rest-food="${own.held}"` : "";
	};
	return `<div class="stonetop-rest-followers"${capped ? ` data-rest-limit="${food.party}"` : ""}>
		<p class="stonetop-homestead-subhead">${_esc(legend)}</p>
		${notes.map(note => `<p class="stonetop-homestead-note">${_esc(note)}</p>`).join("")}
		<ul class="stonetop-rest-follower-list">
			${bodies.map(b => `<li><label class="stonetop-rest-follower"${b.healable === false ? ` data-tooltip="${_esc(game.i18n.localize("stonetop.specialMoves.recover.followerNeedsGm"))}"` : ""}>
				<input type="checkbox" class="stonetop-check stonetop-rest-follower-check" name="restFollower" value="${_esc(b.id)}"${foodData(b)}${b.healable === false ? " disabled" : ""}>
				<span>${_esc(b.name)} <span class="stonetop-supply-purse-left">(${b.from}/${b.max} HP &rarr; ${gain(b)})</span></span>
			</label></li>`).join("")}
		</ul>
	</div>`;
}

/**
 * A list with a `data-rest-limit` (restFollowersHtml) never takes more ticks than the food pays for: that many,
 * and what each follower who stayed home carries (`data-rest-food`) while they are ticked themselves. A box the
 * food could not pay for as things stand is disabled, and unticking a carrier takes off the ticks their food was
 * paying for. A box disabled from the start (a body only the GM can heal) stays so.
 * Guarded by tests/actors/character/recover-food-limit.test.js.
 */
export function wireRestFollowerLimit(html) {
	const box = (html?.[0] ?? html)?.querySelector?.(".stonetop-rest-followers[data-rest-limit]");
	if (!box) return;
	const party = Number(box.dataset.restLimit) || 0;
	const checks = [...box.querySelectorAll('input[name="restFollower"]')].filter(el => !el.disabled);
	// A group's members share their group's food, so it is counted once however many of them are ticked.
	const heldFor = on => {
		const home = new Map(on.filter(el => el.dataset.restFoodKey).map(el => [el.dataset.restFoodKey, Number(el.dataset.restFood) || 0]));
		return [...home.values()].reduce((n, held) => n + held, party);
	};
	const sync = () => {
		const on = checks.filter(el => el.checked);
		while (on.length > heldFor(on)) {
			// Someone carrying nothing first: taking a carrier off would take their food as well.
			const i = on.findLastIndex(el => !el.dataset.restFoodKey);
			const [off] = on.splice(i < 0 ? on.length - 1 : i, 1);
			off.checked = false;
		}
		for (const el of checks) el.disabled = !el.checked && on.length + 1 > heldFor([...on, el]);
	};
	box.addEventListener("change", sync);
	sync();
}

/** The follower bodies ticked in that list. */
function _chosenRestFollowers(html) {
	return html?.find?.('input[name="restFollower"]:checked')?.map?.((_i, el) => el.value)?.get?.() ?? [];
}

/**
 * Whether a wound still gives Convalesce something to do (Book I p.249): one that can heal, or a
 * permanent injury with no plan yet (no goal, no tick boxes) to "retire or Make a Plan" about. A
 * scar, or a permanent injury already planned for, does not keep the move open on its own.
 */
function _woundKeepsConvalesceOpen(w) {
	if (!w || w.healed) return false;
	if (w.status !== "permanent") return true;
	return !String(w.planNote ?? "").trim() && !(w.planRequirements ?? []).length;
}

/**
 * The wound editor's answer as a patch of only what the player changed from the record the window
 * opened on (`opened`, read as the sheet reads it). Text the editor trims is compared trimmed, so
 * a stored trailing space isn't a change; the tick-box list is compared whole.
 */
export function woundEditPatch(opened, edited) {
	const before = normalizeWound(opened);
	const patch = {};
	for (const [key, value] of Object.entries(edited ?? {})) {
		const was = before[key];
		const same = key === "planRequirements"
			? JSON.stringify(was ?? []) === JSON.stringify(value ?? [])
			: typeof was === "string" && typeof value === "string" ? was.trim() === value.trim() : was === value;
		if (!same) patch[key] = value;
	}
	return patch;
}

// ── Healer's Arts on the Recover window (actors/character/healers-arts.js) ──────────────────────
// Who is tending the Recover, whether their Stock is spent, and out of which purse. The select
// starts on "No one", so a Recover nobody tends reads and heals exactly as it always did.

/** The care fields. `carers` as StonetopCharacterSheet#_recoverCarers reads them. */
function _recoverCareHtml(carers) {
	return `<div class="stonetop-recover-care">
		<label class="stonetop-homestead-field stonetop-recover-carer"><span>Under the care of</span>
			<select name="recoverCarer">
				<option value="">No one</option>
				${carers.map(c => `<option value="${_esc(c.id)}">${_esc(c.name)} (${_esc([c.detail, `WIS ${sign(c.wis)}`].filter(Boolean).join(", "))})</option>`).join("")}
			</select>
		</label>
		<label class="stonetop-homestead-choice stonetop-recover-stock" style="display:none">
			<input type="checkbox" class="stonetop-check" name="recoverStock">
			<span class="stonetop-recover-stock-label"></span>
		</label>
		<label class="stonetop-homestead-field stonetop-move-cost-pick stonetop-recover-stock-pick" style="display:none"><span>Spend from</span>
			<select name="recoverStockSource"></select>
		</label>
		<p class="stonetop-homestead-note stonetop-recover-stock-why" style="display:none"></p>
	</div>`;
}

/** What the care fields say now: `{carer, stock, sourceKey}`, or null when nobody is tending. */
function _chosenRecoverCare(html, carers) {
	const root = html?.[0] ?? html;
	const id = root?.querySelector?.('[name="recoverCarer"]')?.value ?? "";
	const carer = carers.find(c => c.id === id);
	if (!carer) return null;
	const tick = root.querySelector('[name="recoverStock"]');
	const stock = !!tick?.checked && !tick.disabled && carer.canPay;
	// The purse is this window's to pick only when this client pays; otherwise the carer's side picks it.
	const sourceKey = stock && carer.direct ? (root.querySelector('[name="recoverStockSource"]')?.value || null) : null;
	return { carer, stock, sourceKey };
}

/**
 * Keep the window's readout, the Stock tick and the Recover button in step with the care fields.
 * The tick is offered only when the carer can pay, and says why not when they cannot.
 */
function _wireRecoverCare(html, { hp, base, carers, slow = false, selfPart = true }) {
	const root = html?.[0] ?? html;
	const form = root?.querySelector?.(".stonetop-recover-dialog") ?? root;
	if (!form?.querySelector?.('[name="recoverCarer"]')) return;
	const tickRow = form.querySelector(".stonetop-recover-stock");
	const tick = form.querySelector('[name="recoverStock"]');
	const pick = form.querySelector(".stonetop-recover-stock-pick");
	const why = form.querySelector(".stonetop-recover-stock-why");
	const show = (el, on) => { if (el) el.style.display = on ? "" : "none"; };

	const paint = () => {
		const care = _chosenRecoverCare(html, carers);
		const carer = care?.carer ?? null;
		// A Recover for followers alone: their carer's WIS rides each body's heal, the Stock does not (the
		// user's ruling E11), so neither the tick nor the character's own readout is drawn.
		show(tickRow, !!carer && selfPart);
		if (!selfPart) {
			if (tick) tick.checked = false;
			show(pick, false);
			show(why, false);
			return;
		}
		if (carer) {
			tick.disabled = !carer.canPay;
			if (!carer.canPay) tick.checked = false;
			// A carer this client does not own decides for themselves (healers-arts.js#payHealersArtsStock),
			// so the tick asks rather than spends.
			form.querySelector(".stonetop-recover-stock-label").textContent = carer.direct
				? `Spend ${HEALERS_ARTS_STOCK} of ${carer.name}'s Stock: +${HEALERS_ARTS_STOCK_HP} HP and stabilize wounds`
				: `Ask ${carer.name} to spend ${HEALERS_ARTS_STOCK} Stock: +${HEALERS_ARTS_STOCK_HP} HP and stabilize wounds`;
		}
		// Which purse, asked exactly when the sheet's own "Spend from" asks it (stock-cost.js). Only
		// for a carer this client pays for; an asked carer picks their own purse.
		const asking = !!carer && !!care.stock && carer.direct && mustAskStockSource(carer.payable);
		if (asking) {
			const select = pick.querySelector("select");
			const keys = carer.payable.map(s => s.key).join("|");
			if (select.dataset.keys !== keys) {
				select.innerHTML = carer.payable
					.map(s => `<option value="${_esc(s.key)}">${_esc(stockSourceChoiceLabel(s, HEALERS_ARTS_STOCK))}</option>`).join("");
				select.dataset.keys = keys;
			}
		}
		show(pick, asking);
		const reason = carer && !carer.canPay ? carer.whyNot : "";
		if (why) why.textContent = reason;
		show(why, !!reason);

		const heal = recoverHeal({ base, hp: hp.value, max: hp.max, wis: carer ? carer.wis : null, stock: !!care?.stock, slow });
		const newHp = form.querySelector(".stonetop-recover-new-hp");
		if (newHp) newHp.textContent = String(heal.newHp);
		const breakdown = form.querySelector(".stonetop-recover-breakdown");
		if (breakdown) breakdown.textContent = recoverBreakdown(heal, carer?.name ?? "");
		const button = form.closest?.(".app, .application")?.querySelector?.("button[data-button='recover']");
		if (button) button.textContent = `Recover (+${heal.gained} HP)`;
	};
	form.querySelector('[name="recoverCarer"]').addEventListener("change", paint);
	tick?.addEventListener("change", paint);
	paint();
}

// The GM's artifact control (_onArtifactGmControl). The rungs in ladder order, weakest first,
// and the three text fields in the order p.430-431 introduces them — the hint that stands in
// for the tags, the write-up a 10+ hands over, the lead a miss leaves. `key` is both the
// knowledge field read out and the form control's name, so the harvest needs no second table.
const ARTIFACT_GM_TEMPLATE = "systems/stonetop-pwd/templates/dialogs/artifact-gm.hbs";
const ARTIFACT_GM_STATES = [
	ARTIFACT_STATE.NONE, ARTIFACT_STATE.UNKNOWN, ARTIFACT_STATE.PARTIAL, ARTIFACT_STATE.KNOWN,
];
const ARTIFACT_GM_FIELDS = [
	{ key: "hint", labelKey: "stonetop.artifact.fieldHint", hintKey: "stonetop.artifact.fieldHintNote" },
	{ key: "lore", labelKey: "stonetop.artifact.fieldLore", hintKey: "stonetop.artifact.fieldLoreNote", rich: true },
	{ key: "lead", labelKey: "stonetop.artifact.fieldLead", hintKey: "stonetop.artifact.fieldLeadNote" },
];

// What the invoke window says about the Invocation already running, keyed by the kinds
// invokeNotice reports. The whole point of the window growing this line: the rule that one
// Invocation ends another is enforced silently a beat later, and a player who has forgotten what
// they were holding would only find out by noticing it stopped working in the fiction.
//
// Only "start" is a plain statement; the other three name a cost that is about to be paid, so
// each says WHICH Invocation is at stake rather than "your ongoing Invocation" — hence the
// {name} placeholder in three of the four.
//
// Localised, unlike this file's roll-card flavor: nothing persists these sentences and nothing
// parses them back (the reason the tier text is an English literal is that a settled roll card's
// flavor is stored and re-read by the GM's Shift Up/Down — see roll-engine `_shiftRollCardFlavor`).
// A window that explains what a chip means has to speak the same language as the chip.
const INVOCATION_NOTICE_KEYS = {
	start:     "stonetop.invocations.noticeStart",
	renew:     "stonetop.invocations.noticeRenew",
	replace:   "stonetop.invocations.noticeReplace",
	interrupt: "stonetop.invocations.noticeInterrupt",
	// A Burn Twice pair taking hold: both of it ongoing, or only the one named.
	startPair: "stonetop.invocations.noticeStartPair",
	startOne:  "stonetop.invocations.noticeStartOne",
	// An empowered Dancing Light carrying this one; the second key when it also lets one go.
	through:        "stonetop.invocations.noticeThrough",
	throughReplace: "stonetop.invocations.noticeThroughReplace",
};

// Burn Twice as Bright: "When you Invoke the Sun God, you may mark a debility to use 2 Invocations
// at once. Roll once, and apply any consequences to both Invocations."
const BURN_TWICE_AS_BRIGHT = "Burn Twice as Bright";

// Why an Invocation stopped, said in the chat card that reports it. The Invocation ending is a
// thing that happens in the fiction — a wall of light drops, a blinding glare gutters — so unlike
// the candle (a tracker correction, which posts nothing) every ending is spoken aloud. The two
// reasons are whole sentences rather than a stem plus a suffix, so a translator can put the
// because-clause wherever their language wants it.
const INVOCATION_ENDED_KEYS = {
	byHand: "stonetop.invocations.endedByHand",
	light:  "stonetop.invocations.endedLight",
};

// Rides an Invocation's chat card when the player bought the empowered effect, so the
// table can see the price was paid rather than inferring it from the stronger text. Names the
// consequence when the window picked one (`bullet`, the printed line); without one (an Empowered
// "Use it" with no roll) it says only that the price is an extra consequence. A holy relic marked
// in its place later is the ROLL card's to say (invoke-consequences.js), not this one's.
function empoweredNoteHtml(bullet = "") {
	const text = bullet
		? game.i18n.format("stonetop.invocations.empoweredNoteChosen", { consequence: `<em>${escHtml(bullet)}</em>` })
		: game.i18n.localize("stonetop.invocations.empoweredNote");
	return `<p class="stonetop-chat-empowered-note"><i class="fas fa-sun" aria-hidden="true"></i> ${text}</p>`;
}

function _titleCase(value) {
	return String(value ?? "").toLowerCase().replace(/\b\p{L}/gu, char => char.toUpperCase());
}

function _animalCompanionTraitTooltip(trait) {
	const key = String(trait ?? "").trim().toLowerCase();
	return ANIMAL_COMPANION_TRAIT_GLOSSARY[key]
		?? ANIMAL_COMPANION_TRAIT_GLOSSARY[key.replace(/\s*\(.*/, "")]
		?? null;
}

// Each pip carries its own spoken name ("Loyalty 2 of 3"): a pip is an empty button, and its
// tooltip ("Set Loyalty") is the same on every one, so the name is what tells them apart for a
// screen reader. tests/templates/icon-conventions.test.js keeps every empty control named.
function _makeLoyaltyPips(val, max = 3) {
	return pipRow("Loyalty", val, max);
}

// Readiness circles (Defend, p.216 / followers p.469) are resource-checks.js#readinessPips. The
// Defend move holds up to 3 (10+) or 1 (7-9); a borne shield adds +1 to either, so the cap is 4
// with a shield, 3 without.

// An Order button's tag and move lists: trimmed text, blanks dropped.
const cleanList = (list) => (list ?? []).map(v => String(v ?? "").trim()).filter(Boolean);
// The same list as the button's `data-tags` / `data-moves` carry it, pipe-joined. No follower tag
// contains a pipe; a move line is free text, so a pipe in one becomes a slash rather than split it
// into two chips.
const orderCsv = (list) => cleanList(list).map(v => v.replace(/\|/g, "/")).join("|");
// And back off the dataset.
const fromOrderCsv = (raw) => cleanList(String(raw ?? "").split("|"));

// A follower "bears a shield" (+1 Readiness on a 7+ Defend) if any checked gear
// entry names a shield. Gear labels are free text on every follower type, so a
// simple name match covers animal companions, initiates, beasts and customs; the
// crew detects its shield from its structured inventory instead (see below).
function _followerBearsShield(gear) {
	return (gear ?? []).some(g => g?.checked && /shield/i.test(g?.label ?? ""));
}

// Followers that can gain the "exceptional" tag, and the playbook move that
// grants it (Book I p.462: the crew "requires Heroes to the Last"; the Ranger's
// animal companion gets it from Beast of Legend). Other follower types have no
// such option in the rulebook, so they never show the exceptional control.
const FOLLOWER_EXCEPTIONAL = {
	"crew":             { move: EXCEPTIONAL_FROM_MOVE["crew"],             noun: "crew" },
	"animal-companion": { move: EXCEPTIONAL_FROM_MOVE["animal-companion"], noun: "animal companion" },
};

// The box on a move's card whose tick owes something at once, and the sheet method that asks for it
// (_afterMarkTicked): Veteran Crew's "Select 2 new tags" opens the crew's tag picker, Beast of
// Legend's "They develop some unique ability or trait" opens the companion's card to write it.
const MARK_FOLLOW_UPS = new Map([
	[`${VETERAN_CREW_MOVE}:tags`,  "_maybeOpenCrewTagsForMarks"],
	[`${BEAST_OF_LEGEND}:unique`,  "_maybeOpenCompanionUniqueTrait"],
]);

// The moves whose take owes something on a follower's card at once, and the sheet methods that ask for
// it, in order (_afterMoveTaken). A freed possession choice is asked after every move, so it isn't here.
const MOVE_FOLLOW_UPS = new Map([
	[MAGNIFICENT_SPECIMEN_MOVE, ["_maybeOpenCompanionTraitsForMove"]],
	[VETERAN_CREW_MOVE,         ["_maybeOpenCrewTagsForMarks", "_offerCrewReselect"]],
	[BEAST_OF_LEGEND,           ["_maybeOpenCompanionUniqueTrait"]],
]);

// Per-follower-type presentation constants, spread into each card builder in
// _buildFollowersData so a type's icon / damage-type tag / capability flags /
// default damage pronoun live in one place instead of being re-typed across the
// four builders. Only genuinely constant fields go here; per-instance values (a
// named companion's pronoun, a beast's follower-vs-livestock icon and label) are
// set after the spread and override these. A type omits a key when it has no
// constant for it — crew has static HP so no `hpFollower`; the beast's icon is
// per-instance so it sets `portraitIcon` itself.
const FOLLOWER_FTYPE_DEFAULTS = {
	"animal-companion": { ftype: "animal-companion", portraitIcon: "fas fa-paw",      damageType: "animal",   hpFollower: "animal-companion", showGear: true,  nameEditable: true, namePlaceholder: "Animal Companion" },
	"crew":             { ftype: "crew",             portraitIcon: "fas fa-users",    damageType: "crew",     damagePronoun: "they",          showGear: false, nameEditable: true, namePlaceholder: "Crew" },
	"initiate":         { ftype: "initiate",         portraitIcon: "fas fa-seedling", damageType: "initiate", hpFollower: "initiate",         showGear: true },
	"beast":            { ftype: "beast",            damageType: "beast",             damagePronoun: "it",    hpFollower: "beast",            showGear: true },
	"custom":           { ftype: "custom",           portraitIcon: "fas fa-user",     damageType: "custom",   damagePronoun: "they",  hpFollower: "custom",   showGear: true,  nameEditable: true, pronounEditable: true, namePlaceholder: "Follower" },
};

// Common, hand-editable follower fields shared by every card type on the
// Followers tab (matching the rulebook's blank Follower card): the exceptional
// toggle, free-text Moves and Notes, and a diamond Gear checklist. Each follower
// stores these under its own flag namespace (see _followerDetailBase); `d` is
// that raw object (may be undefined).
function _followerExtras(d = {}) {
	const moves   = String(d?.moves ?? "");
	const gearArr = Array.isArray(d?.gear) ? d.gear : [];
	const storedImg = String(d?.img ?? "").trim();
	const portrait  = resolvePortrait(storedImg, d?.portraitFrame);
	return {
		exceptional: !!d?.exceptional,
		// Marked "Dead" by the 0-HP fate (follower-fate.js#followerDeadPath): a custom follower's record
		// carries it too, and the card shows "Fallen" and takes no orders either way.
		dead:        !!d?.dead,
		moves,
		movesLines:  moves.split("\n").map(s => s.trim()).filter(Boolean),
		// `uses`: what a supplies line has left (follower-supplies.js); withOrderData draws its pips.
		gear:        gearArr.map((g, i) => ({ index: i, label: g?.label ?? "", checked: !!g?.checked, uses: g?.uses ?? null })),
		notes:       String(d?.notes ?? ""),
		// The card's portrait, chosen from the People of Stonetop gallery (or carried over
		// from the actor a follower was recruited from — see buildCustomFollower). It rides
		// with the other hand-edited extras because it is stored and written exactly like
		// them: read out of this same `.details` object, written back through
		// _followerDetailBase, so every follower type gains a portrait in one place.
		// Empty means "no portrait" and the card falls back to the type's glyph.
		//
		// `img` is what the card RENDERS, which differs from the stored path in exactly one
		// case: a shipped square framed against its higher-resolution illustration, which is the
		// picture the rect was measured on and therefore the one it must be applied to.
		img:         portrait.src,
		imgStyle:    portrait.style,
		// The path on the flag, for anything that must hand a PATH on rather than paint it —
		// the drag snapshot, which seeds a token.
		storedImg,
		// The raw rect, so a follower dragged onto the map carries its frame across.
		portraitFrame: d?.portraitFrame ?? null,
		// The Actor this follower has already been placed on the map as, if any (written by
		// the canvas-drop hook the first time the card is dragged onto a scene — see
		// module/hooks/FollowerDrop.js). Stored beside the portrait because it is stored
		// exactly like it: one value on the follower's own `.details` object, so every
		// follower type gains the link in one place. Empty is the normal state.
		actorUuid:   String(d?.actorUuid ?? "").trim(),
	};
}

// The per-follower-type flag layout (_FOLLOWER_FLAGS) lives in follower-roster.js, beside the
// readers the camp and the expedition use, so the cards and those readers resolve the same paths.

// Who a follower already IS, and what making them an actor means, both live in
// actors/character/follower-actors.js — one place, because the sweep that makes them and the
// pips that act on them have to agree about it.

// Type-root path for a structurally-stored field (name / pronoun / instinct / cost), or null.
function _followerStructuralPath(ftype, field) { return _FOLLOWER_FLAGS[ftype]?.structural?.[field] ?? null; }

/**
 * What a follower card carries with it when it's dragged onto the canvas: everything the
 * drop hook needs to find — or build — the Actor it becomes (module/hooks/FollowerDrop.js).
 *
 * Read off the FINISHED card, after the override / exceptional / order passes, so the token
 * gets the numbers the player is looking at rather than the raw stored ones. `detailBase`
 * rides along so the hook can write the new actor's uuid back onto this same follower
 * without having to know this file's flag layout.
 *
 * @param {object} card    a finalized follower card
 * @param {Actor} actor    the character whose follower it is
 */
function _followerDragSnapshot(card, actor) {
	if (!card?.ftype) return null;
	// The crew and a custom group both fight as one combatant with a pooled HP track
	// (p.470), so that pool — not one member's HP — is what their token carries.
	const isGroup = !!card.isGroup || card.groupHpMax != null;
	// The CARD's own max (`hpCardMax`, set when withNpcHp shows the linked NPC's max instead): this
	// snapshot is what syncs the NPC, and sending the NPC's own max back would compare it with itself,
	// so a pencil edit or a level-up never reached the token.
	const hp = isGroup
		? { value: card.groupHpCurrent, max: card.groupHpMax }
		: { value: card.hpCurrent, max: card.hpCardMax ?? card.hpMax ?? (Number(card.hpStaticValue) || 0) };
	return {
		type:          FOLLOWER_DRAG_TYPE,
		characterUuid: actor?.uuid ?? null,
		characterName: actor?.name ?? null,
		ftype:         card.ftype,
		slug:          card.slug ?? "",
		detailBase:    _followerDetailBase(card.ftype, card.slug),
		follower: {
			// withOrderData already settled the display name (an initiate carries theirs as
			// an epithet, an unnamed card falls back to its type), so reuse it rather than
			// restating that fallback.
			name:        card.orderName,
			// `storedImg`, not `img`: the card RENDERS the illustration when a shipped square has
			// been framed against it, and a token wants the path on the flag rather than the one
			// being painted. The frame rides along so the NPC this becomes keeps the same face.
			img:           card.storedImg ?? card.img ?? "",
			portraitFrame: card.portraitFrame ?? null,
			// The glyph the card falls back to when it has no portrait (a paw, a sprout, a
			// crowd). Carried so the Actor can wear the matching mark instead of Foundry's
			// mystery-man — see followerMarkerImg.
			portraitIcon: card.portraitIcon ?? "",
			pronoun:     card.pronoun ?? "",
			typeLabel:   card.typeLabel ?? "",
			tags:        (card.tags ?? []).map(t => (typeof t === "string" ? t : t?.label)).filter(Boolean),
			hp,
			armor:       card.armor,
			armorSource: card.armorSource ?? "",
			damage:      card.damage ?? "",
			damageRoll:  card.damageRoll ?? "",
			instinct:    card.instinct ?? "",
			moves:       card.movesLines ?? [],
			notes:       card.notes ?? "",
			cost:        card.cost ?? "",
			gear:        card.gear ?? [],
			isGroup,
			// Where this follower came from, and where they've already been placed: an
			// actorUuid means the card has been dropped before and that actor IS them.
			sourceUuid:  card.sourceUuid ?? null,
			actorUuid:   card.actorUuid ?? "",
		},
	};
}

/** Each card's drag snapshot, keyed by its `${ftype}:${slug}` (the pair a card wrapper carries). */
function _followerDragSnapshots(cards, actor) {
	return new Map(cards.filter(card => card?.ftype)
		.map(card => [`${card.ftype}:${card.slug ?? ""}`, _followerDragSnapshot(card, actor)]));
}

// Effective crew headcount: the stored size, else the rulebook's default
// half-dozen (Crew insert, p.144), but never fewer than the named individuals.
// Only a genuinely unset (null/undefined/non-numeric) size defaults to 6 — an
// explicit 0 is honoured, so emptying the roster doesn't spring back to six.
// Shared by the read side (_buildFollowersData) and the resize/delete handlers.

// Flag path where a follower type holds Readiness (held when it Defends, p.469).
// One card-body row drives every type: the crew's entry is the group's common
// pool (p.473) rather than one member's, but it reads and writes the same way.
function _followerReadinessPath(ftype, slug) { return _fillSlug(_FOLLOWER_FLAGS[ftype]?.readiness, slug); }

// Flag path for a follower's ammo track (0 = full, 1 = low ammo, 2 = all out) — the
// ◇ low ammo / ◇ all out marks a ranged follower carries (Moves & Gear).
function _followerAmmoPath(ftype, slug) { return _fillSlug(_FOLLOWER_FLAGS[ftype]?.ammo, slug); }

// Pull the rollable die and parenthetical "form" (e.g. "forceful") out of a
// free-text damage string like "d8 (forceful)". `band`→`hand` repairs a common
// OCR slip from the transcribed stat blocks.
function _parseFollowerDamage(str) {
	const s = String(str ?? "");
	return {
		damageRoll: dieFromDamage(s),
		damageForm: (s.match(/\(([^)]+)\)/)?.[1] ?? "").replace(/\bband\b/gi, "hand") || null,
	};
}

// The card lines a picked stat sets in motion (an identify picker's `statNotes`, Penitent's "the GM
// asks who you wronged"), spread into the roll's options, or nothing when it owes none.
function _pickedStatNotes(choices, stat) {
	return choices.statNotes?.[stat]?.length ? { conditionNotes: [...choices.statNotes[stat]] } : {};
}

// Tabs that sit at the foot of the rail, in this order, whatever order a player dragged the rest
// into. Notes is the last page about the character (user's call, 2026-10-10), and Settings, which
// is not about the character at all, stays below even that (user's call, 2026-10-03). A saved order
// is only a snapshot: one saved after Timeline arrived holds Timeline below Notes, and one saved
// before Settings existed would slot it in after Timeline, wherever Timeline had been dragged. So
// the merge pins both, and neither is dragged nor dropped on.
export const PINNED_LAST_TABS = Object.freeze(["notes", "preferences"]);

export function createStonetopCharacterSheetClass(Base) {
	// Details-tab sections (Background, Instinct, Appearance, Origin, Lore) each
	// carry their own edit pencil via the shared section-editing mixin, tracked
	// independently of the global header-wrench `_editMode`.
	//
	// withSheetSizeMemory: reopen at the size this user last left this character's sheet. Both
	// dimensions are restored independently — a sheet carried over from when only width was
	// remembered has no stored height, and keeps the default one.
	//
	// withPreferencesTab: the Preferences tab's three delegated handlers, shared with the GM
	// Toolkit sheet, which carries the same tab. The tab's rows and values come from
	// module/utils/sheet-preferences.js either way; the mixin is only the wiring.
	return class StonetopCharacterSheet extends withPreferencesTab(withSectionEditing(withSheetSizeMemory(Base))) {
		_stonetopCharacter;
		_editMode = false;
		// The playbook's Invocation list as of the last render, so a click can name one without
		// re-reading the playbook document. Empty until then, and for anyone without Invocations
		// (everyone but a Lightbearer or a character who learned Invoke the Sun God).
		_invocationOptions = [];

		constructor(...args) {
			super(...args);
			this._stonetopCharacter = this.actor.typedActor;

			// Honor the "Open Sheets in Edit Mode" client setting on first open; the
			// header wrench still toggles modes per-sheet afterward. Owners only, as on the NPC
			// sheet: a player reading someone else's character (shared-sheets.js) has no wrench to
			// leave edit mode with, and would be shown the owner's edit-only rows and buttons.
			this._editMode = this.actor.isOwner ? getOpenSheetsInEditMode() : false;

			// Reopen the collapsible crew sections (Inventory / Roster / Group Fight)
			// in the state this user last left them — persisted per-actor, per-user.
			this._openCrewSections = new Set(getCrewSectionsOpen(this.actor?.id));

			// Likewise the sidebar move groups (Basic / Expedition), which default to
			// expanded, so we track the ones left collapsed.
			this._collapsedMoveSections = new Set(getMovesSectionsCollapsed(this.actor?.id));

			// And the Arcana sections (Major / Minor arcanum), which also default to
			// expanded; we track the ones left collapsed.
			this._collapsedArcanaSections = new Set(getArcanaSectionsCollapsed(this.actor?.id));

			// Reverse-side arcanum content folds (the "Consequences" section on major
			// arcana). Unlike the sections above these default to COLLAPSED, so we track
			// the ones left EXPANDED (absence = collapsed).
			this._expandedArcanaContent = new Set(getArcanaContentExpanded(this.actor?.id));

			// And the individual arcanum cards (clamped to their title bar). Like the
			// sections they default to expanded; we track the slugs left collapsed.
			this._collapsedArcanaCards = new Set(getArcanaCardsCollapsed(this.actor?.id));

			// And the follower cards folded down to their header strip. Like the arcanum
			// cards these default to expanded, so we track the ids left FOLDED.
			this._collapsedFollowerCards = new Set(getFollowerCardsCollapsed(this.actor?.id));

			// And the write-ups on the gear rows (a treasure's printed sidebar, a GM's artifact
			// notes). Unlike everything above these default to FOLDED — prose that long belongs
			// behind a caret in a one-line-per-row column — so we track the item ids left open.
			this._expandedItemLore = new Set(getInventoryLoreExpanded(this.actor?.id));
		}

		// Persist the current crew-section open state so it survives a sheet reopen.
		_persistCrewSections() {
			setCrewSectionsOpen(this.actor?.id, [...(this._openCrewSections ?? [])]);
		}

		// Persist which sidebar move groups are collapsed so it survives a reopen.
		_persistMoveSections() {
			setMovesSectionsCollapsed(this.actor?.id, [...(this._collapsedMoveSections ?? [])]);
		}

		// Persist which Arcana sections are collapsed so it survives a reopen.
		_persistArcanaSections() {
			setArcanaSectionsCollapsed(this.actor?.id, [...(this._collapsedArcanaSections ?? [])]);
		}

		// Persist which reverse-side arcanum content folds (Consequences) are expanded.
		_persistArcanaContent() {
			setArcanaContentExpanded(this.actor?.id, [...(this._expandedArcanaContent ?? [])]);
		}

		// Persist which individual arcanum cards are collapsed so it survives a reopen.
		_persistArcanaCards() {
			setArcanaCardsCollapsed(this.actor?.id, [...(this._collapsedArcanaCards ?? [])]);
		}

		// Persist which follower cards are folded to their header strip.
		_persistFollowerCards() {
			setFollowerCardsCollapsed(this.actor?.id, [...(this._collapsedFollowerCards ?? [])]);
		}

		// Persist which gear rows have their write-up unfolded (these default folded).
		_persistItemLore() {
			setInventoryLoreExpanded(this.actor?.id, [...(this._expandedItemLore ?? [])]);
		}

		// Wire a custom collapse/expand toggle for a set of collapsible sections. Used
		// by both the sidebar move groups and the Arcana sections — both use a custom
		// toggle (not <details>) so the content keeps contributing layout, and both
		// track COLLAPSED ids (default expanded). `getSet` returns the live Set to
		// mutate; `persist` writes it back. (Native <details> folds use wireOpenFolds.)
		//
		// `tracksExpanded` flips which half of the state the Set holds, for a fold that defaults
		// SHUT rather than open (the gear rows' write-ups): the id goes in when the fold is
		// OPENED, so absence means folded. Nothing else changes — the state a render STARTS in
		// comes from the template either way, and this only decides what gets remembered.
		_wireCollapsible(html, { summarySel, collapsibleSel, getSet, persist, onToggle, tracksExpanded = false }) {
			const toggle = el => {
				const wrap = el.closest(collapsibleSel);
				const id   = wrap?.dataset.section;
				if (!id) return;
				const collapsed = wrap.classList.toggle("is-collapsed");
				el.setAttribute("aria-expanded", String(!collapsed));
				const set = getSet();
				if (tracksExpanded ? !collapsed : collapsed) set.add(id);
				else                                         set.delete(id);
				persist();
				onToggle?.(wrap, collapsed);
			};
			html.find(summarySel).on("click", ev => toggle(ev.currentTarget));
		}

		static get defaultOptions() {
			return foundry.utils.mergeObject(super.defaultOptions, {
				// `stonetop-layout-classic` when this user reads character sheets in the
				// classic layout. Set here so the FIRST paint already has it (defaultOptions is
				// read at construction), and re-stamped in _render below — `_replaceHTML` only
				// swaps `.window-content`, so a live flip would otherwise leave the old mode's
				// class on the frame forever. Every classic rule COMPOUNDS this with the four
				// classes beside it; none descends from it.
				classes: ["pbta", "stonetop", "sheet", "actor", "character", ...layoutClasses("character")],
				width: 960,
				minWidth: 800,
				height: 1050,
				// Mirrors the CSS floor in stonetop.css. Core clamps a resize against the
				// COMPUTED min-height, never this option, so the CSS is what actually stops
				// the drag — this copy exists for sheet-size.js's save guard, which reads it.
				minHeight: 620,
				tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "moves" }],
				// `:not(.move-unlearned)` because an un-learned custom move must not leave the
				// sheet: core's DragDrop#bind runs this selector through querySelectorAll and only
				// the matches get `draggable="true"`, so an inactive move simply never starts a
				// drag — rather than starting one that a listener elsewhere has to cancel. The row
				// keeps its `.item` class, and so its card styling and its click handlers.
				dragDrop: [{ dragSelector: ".items-list .item:not(.move-unlearned)" }],
				// Each tab is its own scrollport and the moves sidebar has another. Register
				// both so Foundry saves/restores scrollTop across re-renders — otherwise
				// adding an item / arcanum / follower (which re-renders the sheet) snaps the
				// user back to the top.
				//
				// These selectors must resolve from INSIDE the form: on a re-render Foundry
				// hands _restoreScrollPositions the freshly rendered inner form, not the outer
				// frame, so a `.window-content` entry (which lives above the form) saves fine
				// and then silently restores nothing.
				scrollY: [".sheet-body > .tab.active", ".stonetop-sidebar-body"],
			});
		}

		get template() {
			return "systems/stonetop-pwd/templates/actor/character.hbs";
		}

		/**
		 * Where the reader had got to in the Timeline tab, saved with this sheet by
		 * utils/window-restore.js and handed back to `_render` as `options.view` after a reload.
		 */
		get restoreView() {
			return timelineTabView(this);
		}

		async _render(force, options) {
			// This one latched or not: the latch below draws for it.
			noteDrawAsked(this);
			// Core drops a render asked for while one is still drawing (application-v1.mjs returns on
			// RENDERING), so a write landing mid-draw never showed until something else redrew the
			// sheet: Level Up's mark on the move it had just added read "0 / 1 chosen" until reopened.
			// Note it, draw once more when this draw is done, and leave the draw in progress alone
			// (the work below would pull the timeline out from under it). The latest options ride along.
			const states = this.constructor.RENDER_STATES;
			if (states && this._state === states.RENDERING) {
				this._renderAgain = { force: !!force || !!this._renderAgain?.force, options: { ...this._renderAgain?.options, ...options } };
				return;
			}
			// How many draws in a row the latch has asked for: a write made during every draw that never
			// settles would otherwise redraw forever, so the chain stops at RENDER_AGAIN_LIMIT.
			const chain = this._renderAgainChain ?? 0;
			this._renderAgainChain = 0;
			// Foundry replaces the whole window content on every render, so a fresh
			// <img> portrait is built and the browser must re-fetch/decode it before
			// it paints — a visible flicker on each data-only re-render (toggling
			// supplies pips, rapport "hold" circles, etc.). Carry the already-decoded
			// portrait element forward when its src has not changed, so it never reloads.
			//
			// Reuse keeps the listener bound to the OLD node and discards the one this render
			// just wired to the new one. That used to make an edit-mode flip unsafe, and the
			// check guarded it by comparing `data-edit` — but the click handler now reads
			// `this._editMode` when it fires rather than being wired per mode, and the attribute
			// is gone (see actor-header.hbs).
			//
			// Found through the SLOT, not `img.stonetop-portrait`: a framed portrait moves that
			// class onto the clipping span around the image, so the old selector matched nothing
			// there and every re-render made a cropped face reload.
			//
			// The STYLE has to match as well as the src, and this is not belt-and-braces: a
			// re-frame changes only the style — same picture, new rect — so comparing the src
			// alone would carry the old node forward and pin the previous crop on screen until
			// something else forced a full render.
			const portraitOf = (root) => root?.querySelector(".stonetop-portrait-slot img");
			const oldImg = portraitOf(this.element?.[0]);
			const oldSrc = oldImg?.getAttribute("src");
			const oldStyle = oldImg?.getAttribute("style") ?? "";
			// The art hover preview is a document.body singleton, so a re-render while the
			// cursor is over a card's art tears out the anchor without firing mouseleave —
			// clear it up front so no orphaned floating preview is left stuck on screen.
			removeAvatarPreview();
			// The timeline comes OUT before the body is replaced and goes back in at the foot of this
			// method, the same element across a re-render. Rebuilding it would throw away where the
			// reader had scrolled to in a campaign's worth of entries, on every write to this actor.
			// See timeline/timeline-tab.js.
			detachTimelineTab(this);
			holdTimelineTabView(this, options?.view);
			try {
				await super._render(force, options);
			} catch (err) {
				// A draw that failed draws nothing more: a latch left armed would fire on some later render.
				this._renderAgain = null;
				throw err;
			}
			const newImg = portraitOf(this.element?.[0]);
			if (oldImg && newImg
				&& oldSrc === newImg.getAttribute("src")
				&& oldStyle === (newImg.getAttribute("style") ?? "")) {
				// The portrait's tooltip is its name (actor-header.hbs), and a rename keeps the picture.
				setTooltip(oldImg, newImg.getAttribute("data-tooltip-text"), { text: true });
				oldImg.alt = newImg.alt;
				newImg.replaceWith(oldImg);
			}
			this._injectHeaderToggle();
			this.element[0]?.classList.toggle("stonetop-edit-mode", this._editMode);
			stampLayoutClass(this, "character");
			this._stampPastDeath();
			// After the classes above, which can restyle the header: the name plate shrinks until it
			// ends on the portrait's bottom edge (name-plate-fit.js).
			fitNamePlate(this);
			// Deferred one-shot: switch to a named tab after the re-render that puts it there — a
			// dropped card's Arcana tab (_onDropItemCreate), the Post-Death tab a fate is about to
			// be chosen on (_onPostDeathTabOpen). Instance-scoped so a sibling sheet's render can't
			// consume it, and cleared BEFORE the activate so a throw can't leave it armed.
			if (this._activateTabOnRender) {
				const tab = this._activateTabOnRender;
				this._activateTabOnRender = null;
				this._tabs?.[0]?.activate?.(tab);
			}
			// The other one-shot love-letters.js#openLoveLetterOnSheet arms: unfold the Love Letters
			// section if the reader had folded it, and bring it (or the letter it names) into view.
			if (this._revealLoveLettersOnRender) {
				const target = this._revealLoveLettersOnRender;
				this._revealLoveLettersOnRender = false;
				this._revealLoveLetters(typeof target === "string" ? target : null);
			}
			// Offer to put right a follower summoned before its card's picks were asked for (the
			// beautiful scroll's tulpa; summon-repair.js). Fire-and-forget: it asks through its own
			// window, and remembers per session what it has asked, so a re-render never re-asks.
			offerSummonRepairs(this.actor).catch(err => console.error("Stonetop | summon repair failed", err));
			// ⚠ HERE AND NOT IN `activateListeners`, WHICH IS TOO EARLY. Whether the timeline is
			// wanted depends on which tab is showing, and a sheet reopened after a reload does not
			// know that yet at listener time: utils/window-restore.js puts the reader back on the tab
			// they left from the RENDER hook, which core fires after `activateListeners` has run.
			// It also has to come after the one-shot activate above, which is the other way this sheet
			// arrives on a tab nobody clicked. Cheap and idempotent otherwise: a panel already mounted
			// is moved into the tab this render built, and one never opened is not built now either.
			syncTimelineTab(this, this.element?.[0]);
			// A render asked for while this one drew (above): draw again, now that it may.
			const again = this._renderAgain;
			this._renderAgain = null;
			if (again && this.rendered) {
				if (chain >= RENDER_AGAIN_LIMIT) console.warn(`Stonetop | ${this.actor?.name}'s sheet kept being asked to redraw while drawing; stopped after ${RENDER_AGAIN_LIMIT}.`);
				else {
					this._renderAgainChain = chain + 1;
					this.render(again.force, again.options);
				}
			}
		}

		/**
		 * ⚠ `super` FIRST AND NOTHING ELSE ABOUT SIZE. What is added is the one thing a tab
		 * change can mean here: a reader arriving on the timeline for the first time, which is when
		 * it is built rather than on every render.
		 *
		 * Nothing here resizes the sheet, and nothing here may: moving between tabs never changes a
		 * window's size in this system (tests/actors/tabbed-sheet-height.test.js).
		 */
		_onChangeTab(event, tabs, active) {
			super._onChangeTab(event, tabs, active);
			if (active === TIMELINE_TAB) syncTimelineTab(this, this.element?.[0]);
		}

		/**
		 * A sheet past the Last Door wears the Death's Door black — see "the sheet of someone who
		 * came back" in stonetop.css. All four kinds: the three inserts, which say every session
		 * that this isn't the person it used to be, and a plain death, which takes the base grey
		 * with no wash over it because nothing brought them back.
		 *
		 * Read off the flags rather than the render context so it survives a re-render that
		 * doesn't rebuild the context, and stamped on the ROOT so the frame and title bar turn
		 * over with the body — same reasoning as the dialog's moods. Read THROUGH the character
		 * rather than off the actor's flags directly, so the flag paths stay named in one place.
		 */
		_stampPastDeath() {
			const root = this.element?.[0];
			if (!root) return;
			// The class PAIR comes from pastDeathClasses, which owns the naming so the sheet frame
			// and the dialogs opened from it (_pastDeathWindowClasses) can never disagree about
			// which tint the paper takes. Rebuilding `stonetop-past-death--${kind}` here made that
			// one decision two.
			// Every kind is cleared and only what this character is now goes back on, so one raised
			// out of `dead` (or handed an insert) doesn't keep the modifier of what they used to be.
			root.classList.remove("stonetop-past-death",
				...PAST_DEATH_KINDS.map(k => `stonetop-past-death--${k}`));
			root.classList.add(...pastDeathClasses(this._pastDeathKind()));
		}

		/** What this character is past the Door: an insert slug, "dead", or null. */
		_pastDeathKind() {
			return pastDeathKind({
				state:      this._stonetopCharacter.deathsDoorState,
				insertSlug: this._stonetopCharacter.postDeathSlug,
			});
		}

		/**
		 * Window classes for a dialog opened FROM this sheet, carrying the same black if the
		 * character came back wearing an insert. A move played out of a black sheet used to open a
		 * bone-parchment window on top of it, which read as someone else's move: the sheet, the
		 * dialog and the chat card it posts are one action and should be one surface.
		 *
		 * Takes the window's own classes rather than being spread onto them by the caller, because
		 * AppV1 REPLACES an array option instead of merging it — a dialog handed `classes` loses the
		 * ones its defaultOptions declared, and for our windows that includes the bare `stonetop`
		 * that draws all of the chrome.
		 */
		_pastDeathWindowClasses(base = []) {
			return [...base, ...pastDeathClasses(this._pastDeathKind())];
		}

		/**
		 * Pack every grid matching `selector` and keep it packed, registering the wiring so one
		 * teardown covers every grid (a new grid can't leak an observer by being forgotten here).
		 * Returns the on-demand repack for the callers that have to invalidate the width guard.
		 */
		_wireMasonry(pack, selector, html) {
			const wiring = wireMasonry(pack, html[0].querySelectorAll(selector));
			this._masonries.push(wiring);
			return wiring.repack;
		}

		async close(options) {
			// ⚠ THE TIMELINE REGISTERS THREE GLOBAL JOURNAL HOOKS AND ONLY ITS OWN `close` TAKES
			// THEM OFF. Left registered they fire on every journal write at the table for the rest of
			// the session, once for every character sheet anybody ever opened on that tab.
			closeTimelineTab(this);
			this._masonries?.forEach(m => m.disconnect());
			// The name plate's fitter (name-plate-fit.js); a re-render drops it too.
			releaseNamePlate(this);
			// The basic-move panel and the move cross-reference tooltip both live on
			// document.body. activateListeners replaces them per render, but a sheet that is
			// closed rather than re-rendered never reaches that, so both go here.
			this._movePanel?.remove();
			this._movePanel = null;
			this._moveRefPanel?.remove();
			this._moveRefPanel = null;
			// The art hover preview lives on document.body, so it survives the sheet's DOM
			// being torn down — clear it or it orphans if the sheet closes (e.g. Escape) while
			// the cursor is still over a card's art and no mouseleave ever fires.
			removeAvatarPreview();
			return super.close(options);
		}

		_injectHeaderToggle() {
			// Shared with the steading, NPC and monster sheets — see utils/sheet-chrome.js. The
			// hand-rolled copy this replaced bailed on `!this.isEditable`, so a character opened
			// from a compendium showed no toggle and no reason why; the shared one draws a lock
			// that explains it.
			injectHeaderToggle(this, "Character", { lockLabel: "Lock Sheet" });
		}

		/** Repaint once `work` settles, and surface a failed write instead of dropping it (utils/render-after-write.js). */
		_renderAfter(work) {
			return renderAfterWrite(this, work, "character sheet");
		}

		/**
		 * `_renderAfter` for one ordinary write to THIS actor, which core draws by itself: repaints only
		 * where that write failed or changed nothing. ⚠ Never for a write to another document, in two
		 * steps, or with `render: false` (utils/render-after-write.js says why).
		 */
		_renderAfterOwn(write) {
			return renderAfterWrite(this, write, "character sheet", { drawsItself: true });
		}

		// Jump to this character's page in the shared "Player Introductions" Chronicle
		// journal (see utils/chronicle.js for the seeding/notice behaviour).
		_openChroniclePage() {
			return openChroniclePageForActor(this.actor);
		}

		_openLedgerDialog() {
			openLedgerDialog(this.actor, CharacterLedger);
		}

		_getHeaderButtons() {
			const buttons  = super._getHeaderButtons().filter(b => b.class !== "configure-sheet");
			const steading = this._stonetopCharacter?.getSteadingActor();
			buttons.unshift({
				label:   steading?.name ?? "",
				class:   "stonetop-open-steading" + (steading ? "" : " stonetop-open-steading--unset"),
				icon:    "fas fa-map-marker-alt",
				onclick: () => {
					if (steading) steading.sheet.render(true, { focus: true });
					else ui.notifications.warn(game.i18n.localize("stonetop.steading.notLinked"));
				},
			});
			buttons.unshift({
				label:   game.i18n.localize("stonetop.newCharacter.buttonLabel"),
				class:   "stonetop-new-character",
				icon:    "fas fa-user-plus",
				onclick: () => this._onNewCharacter(),
			});
			const steadingIdx = buttons.findIndex(b => b.class?.startsWith("stonetop-open-steading"));
			buttons.splice(steadingIdx + 1, 0,
				{
					label:   "Ledger",
					class:   "stonetop-ledger-button",
					icon:    "fas fa-scroll",
					onclick: () => this._openLedgerDialog(),
				},
				{
					label:   "Chronicle",
					class:   "stonetop-chronicle-button",
					icon:    "fas fa-book",
					onclick: () => this._openChroniclePage(),
				},
			);
			return buttons;
		}

		/**
		 * Every move name this character owns, built ONCE per render.
		 *
		 * Three places in a single repaint ask the same question of the same items — the header
		 * glyphs, the crew's Shield-Wall check, and the per-card "exceptional" gate — from three
		 * different methods, and each answering for itself was three full walks of the collection.
		 * The cache is dropped at the top of getData rather than kept on the sheet, so a move
		 * added between renders is seen: it is a within-one-pass memo, not a lifetime one.
		 */
		_ownedMoveNames() {
			return (this._ownedMoveNameCache ??= ownedMoveNames(this.actor));
		}

		/**
		 * Every move name this character has LEARNED, built ONCE per render: `has(name)` answers
		 * exactly what ownsLearnedMoveNamed(actor, name) does (a move, by that name, learned with its
		 * granter chain switched on), for the half-dozen rules getData and the Followers tab ask in one
		 * pass. Dropped at the top of getData with the owned-names memo, for the same reason.
		 */
		_learnedMoveNames() {
			const items = this.actor?.items;
			return (this._learnedMoveNameCache ??= new Set(
				[...(items ?? [])].filter(i => i.type === "move" && moveLearnedIn(i, items)).map(i => i.name),
			));
		}

		async getData() {
			this._ownedMoveNameCache = null;
			this._learnedMoveNameCache = null;
			const context = await super.getData();
			// A COPY, never the document's own `system`: the computed vitals are mirrored into it below for
			// the inputs, and writing them into the live DataModel changed the document in memory on this
			// client only. That hid the stored numbers from StonetopCharacter#syncStoredVitals here and
			// left them stale everywhere else. Core's own copy (`context.data`, a fresh toObject) when there
			// is one; else the live one with `attributes`, the subtree the mirror writes into, cloned.
			const liveSystem = this.actor.system ?? {};
			context.system ??= context.data?.system
				?? { ...liveSystem, attributes: foundry.utils.deepClone(liveSystem.attributes ?? {}) };
			context.isCharacter = this.actor.type === "character";
			// The viewer reaches the snapshot because a hidden artifact's tags are concealed
			// while it's built, not while it's rendered (Book I p.430) — the GM sees what they
			// wrote, nobody else does, and the withheld text never enters the DOM.
			// `isGM` comes back ON the snapshot (it drives the GM-only artifact control on each
			// gear row), from the same `viewerIsGM` the concealment reads — one fact, told once.
			context.stonetop = await this._stonetopCharacter.buildSnapshot({ viewerIsGM: game.user.isGM });
			// Notes tab: raw source (for the editor to serialize) + enriched HTML (for
			// the read-only preview, resolving @UUID links, inline rolls, etc.).
			context.stonetop.notes = this.actor.system?.notes ?? "";
			context.stonetop.enrichedNotes = context.stonetop.notes
				? await foundry.applications.ux.TextEditor.enrichHTML(context.stonetop.notes)
				: "";
			// Notes tab: this character's own plans (Make a Plan, p.530; character-plans.js), and whether
			// there is a steading whose Notes tab holds the village's shared plans, for the pointer under them.
			context.stonetop.plans = plansView(characterPlanStore(this.actor)._flags.plans);
			context.stonetop.planCites = planBookCites();
			context.stonetop.hasSteading = !!getStonetopSteadingActor();
			context.stonetop.movelist ??= {};
			// Kept for the name-click, which needs a move's SOURCE text to build its card and
			// cannot read it off an item: a playbook move you have not taken is rendered from
			// this list and owns no document. Held from the render that drew the rows, so what
			// the card is built from is exactly what the reader clicked on.
			this._renderedMovelist = context.stonetop.movelist;
			const overageKey = context.stonetop.movelist.levelMovesOverageKey ?? null;
			const dismissedOverageKey = this.actor.getFlag(STONETOP_SCOPE, "moves.dismissedLevelOverage");
			context.stonetop.movelist.showLevelMovesOverLimit =
				!!context.stonetop.movelist.levelMovesOverLimit && overageKey !== dismissedOverageKey;
			// Per-section edit flags: a section is editable when the global wrench is
			// on OR its own pencil is toggled.
			const sectionEdit = section => this.isSectionEditable(section);
			context.stonetop.statsNoteDisplay = sectionEdit("stats") ? context.stonetop.playbook?.statsNote ?? null : null;
			context.stonetop.movelist.startingMovesNoteDisplay = sectionEdit("moves") ? context.stonetop.movelist.startingMovesNote ?? null : null;
			// Sidebar move groups default to expanded; a group is open unless this
			// user collapsed it (persisted per-actor in _collapsedMoveSections).
			const collapsedMoves = this._collapsedMoveSections ?? new Set();
			context.stonetop.movesOpen = {
				basicMoves:      !collapsedMoves.has("basicMoves"),
				expeditionMoves: !collapsedMoves.has("expeditionMoves"),
			};
			// Arcana sections (Major / Minor arcanum) default to expanded; a section is
			// open unless this user collapsed it (persisted in _collapsedArcanaSections).
			const collapsedArcana = this._collapsedArcanaSections ?? new Set();
			context.stonetop.arcanaOpen = {
				major: !collapsedArcana.has("arcanaMajor"),
				minor: !collapsedArcana.has("arcanaMinor"),
			};
			// The write-up on a gear row folds, and unlike the sections above it defaults SHUT
			// (a treasure carries the book's whole sidebar, several paragraphs down a column of
			// one-line rows), so we stamp the rows this user has OPENED. Every row the two row
			// partials draw is here (regularSegments holds the regularItems again); the rows the equipment tab writes out by hand (the
			// two-column grid, possession gear) render no write-up, so they have none to fold.
			const openLore = this._expandedItemLore ?? new Set();
			const outfit   = context.stonetop.inventory?.outfit ?? {};
			const loreRows = [
				...(outfit.regularItems ?? []),
				...(outfit.smallItems ?? []),
				...(outfit.treasureRegular ?? []),
				...(outfit.treasureSmall ?? []),
			];
			await Promise.all(loreRows.filter(row => row?.artifact?.lore).map(async row => {
				row.artifact.loreExpanded = openLore.has(row.slug);
				// The write-ups link what the journals describe; RenderActorSheet.js takes the links
				// a player can't follow back out.
				row.artifact.lore = await enrichWriteup(row.artifact.lore);
			}));
			// Whether the whole moves sidebar is collapsed (defaults to expanded),
			// persisted per-actor, per-user.
			context.stonetop.sidebarCollapsed = getSidebarCollapsed(this.actor?.id);
			// Which layout this user reads this sheet in: the pre-rail one (stat block pinned
			// above a horizontal tab strip) or today's. Client-scoped and per sheet type — see
			// isClassicLayout in module/settings.js. The nav-item partial reads this same key
			// off whichever sheet's context it lands in, which is why all three sheets name it
			// `stonetop.classicLayout` with no sheet suffix.
			context.stonetop.classicLayout = isClassicLayout("character");
			// The GM's world switch for the Timeline tab (everywhere, steading only, or off), and this
			// player's own (module/settings.js). Either can take the tab out of the rail, and the
			// panel goes with it (utils/mounted-panel-slot.js).
			context.stonetop.timelineShown = isTimelineTabShown("character");
			// A sheet left on the Timeline tab when it goes (the switch, or the classic layout) would
			// otherwise re-render with `active` naming a tab that is not drawn, and Tabs.activate
			// shows no body at all. Clamp before the paint, as the NPC sheet does for its own tabs.
			if (this._tabs?.[0]?.active === "timeline"
				&& !(context.stonetop.timelineShown && !context.stonetop.classicLayout)) {
				this._tabs[0].active = "moves";
			}
			// The same for a homebrew insert's tab whose insert has closed (its opening move went).
			const activeTab = this._tabs?.[0]?.active ?? "";
			if (activeTab.startsWith(INSERT_TAB_PREFIX)
				&& !(context.stonetop.homebrewInserts ?? []).some(i => i.tabKey === activeTab)) {
				this._tabs[0].active = "moves";
			}
			context.stonetop.hideUnselected = this.actor.getFlag(STONETOP_SCOPE, "hideUnselected") ?? true;
			// "Organize by category": whether the Playbook Moves section heads each of the
			// playbook's three onboarding clusters, or draws one flat owned / un-owned list.
			// Defaults to ON — the clusters are how the section has always read, and the
			// toggle exists to get back to the flat list, not to opt into the split.
			context.stonetop.groupMovesByCategory =
				this.actor.getFlag(STONETOP_SCOPE, "groupMovesByCategory") ?? true;
			context.stonetop.editMode = this._editMode;
			context.stonetop.canEdit = this.isEditable;
			// Raised by Wolves' once-per-session XP button under the background (wild-ways.js); null otherwise.
			context.stonetop.wildWays = wildWaysState(this.actor);
			// Magpie's reminder beside the Inventory tab's undefined pool: marking an item there IS Have What
			// You Need, and no card is posted for it to ride on (camp-store.js#magpieReminderRows is the
			// card's copy). The Outfit dialog leaves it off: packing for the road is not Have What You Need.
			context.stonetop.magpie = this._learnedMoveNames().has("Magpie");
			// The header portrait and the two pips over it, answered once for all three sheets
			// that draw them (utils/actor-portrait-picker.js). Framed if this character's face has
			// been cropped — the same square the steading roster, the relationship rows and the
			// token now show, just larger. Without this, framing your own PC changed every surface
			// in the system EXCEPT the sheet you framed it on. `framed` picks the markup: an
			// unframed portrait stays the bare <img> it has always been, so nothing about the
			// common case moves. The whole picture is still one click away, in the portrait window.
			// The stored img rather than a stripped one, so an art-less character still draws the
			// placeholder it is wearing.
			Object.assign(context.stonetop, headerPortraitContext(this, this.actor.img));
			context.stonetop.detailsEdit = {
				background: sectionEdit("background"),
				instinct:   sectionEdit("instinct"),
				appearance: sectionEdit("appearance"),
				origin:     sectionEdit("origin"),
				lore:       sectionEdit("lore"),
				relationships: sectionEdit("relationships"),
			};
			await this._capLoreLists(context.stonetop.playbook?.lore);
			// Play mode is a fair copy of the sheet: a Details section the player never
			// filled in would be a bare heading and a pencil, so drop it entirely. Edit
			// mode (the wrench, or the section's own pencil) always shows it — that's how
			// an empty section gets filled in, and the wrench is the way back to a hidden one.
			const pb = context.stonetop.playbook;
			const detailsFilled = {
				lore:       !!pb?.lore?.hasReadonlyContent,
				background: !!(pb?.background?.selected && pb.background.options?.some(o => o.selected)),
				// An insert's Instinct replaces the playbook's, and it is what this section reads
				// out — so it counts as filled even for a character whose playbook Instinct was
				// never set, who would otherwise choose one at Death's Door and see no sign of it.
				instinct:   !!pb?.instinct?.hasSelection
				         || !!context.stonetop.postDeathInsert?.activeInsert?.instinct?.selected,
				appearance: !!pb?.appearance?.summary,
				origin:     !!(pb?.origin?.selected && pb.origin.selectedOption),
			};
			context.stonetop.detailsShow = Object.fromEntries(Object.entries(detailsFilled)
				.map(([section, filled]) => [section, filled || context.stonetop.detailsEdit[section]]));
			// A homebrew playbook's own Level Up (its advances, ticked as marked) and its notes for
			// the table, which were otherwise seen only once, on character creation's first page.
			const hbPlaybook = homebrewPlaybookBySlug(this.actor.system?.playbook?.slug)?.asPlaybook?.() ?? null;
			context.stonetop.homebrewNotes = hbPlaybook?.notes ?? "";
			context.stonetop.detailsEdit.advancement = sectionEdit("advancement");
			context.stonetop.advancement = _advancementContext(hbPlaybook?.advancement, this._stonetopCharacter.homebrewAdvances, this.actor.system?.stats);
			const relRows = this._buildRelationshipRows();
			const relEditing = context.stonetop.detailsEdit.relationships;
			context.stonetop.relationships    = relEditing ? relRows : relRows.filter(r => r.shown);
			context.stonetop.hasRelationships = context.stonetop.relationships.length > 0;
			// Everyone is unticked: say so, and point at the pencil — otherwise a section
			// with candidates reads identically to a world with nobody in it.
			context.stonetop.relationshipsAllHidden = !context.stonetop.hasRelationships && relRows.length > 0;
			// Table or standings board, remembered per table in localStorage beside the
			// column widths — a reading preference, not world data.
			context.stonetop.rel = relationshipViewContext("characterRelationships", context.stonetop.relationships);
			context.stonetop.statsEdit       = sectionEdit("stats");
			// A stat box takes any number anyone types and always will: nothing here rejects,
			// clamps or rewrites a score. What it does is say so, for the stats the rules as
			// written can't account for (stat-rules.js works out which, and why). Built only
			// while the section is being edited, because that is the one time the reader is in
			// a position to act on it, and a caution ring around a number nobody is editing is
			// just noise on a sheet being played from. The items say how far each Improved /
			// Superior Stat pick reaches; without them every pick reads as reaching +3.
			context.stonetop.statIssues = context.stonetop.statsEdit
				? statRuleIssues({
					stats:     this.actor.system?.stats,
					flags:     resolvedFlags(this.actor),
					statsNote: context.stonetop.playbook?.statsNote ?? null,
					items:     this.actor.items,
				})
				: {};
			context.stonetop.movesEdit       = sectionEdit("moves");
			context.stonetop.possessionsEdit = sectionEdit("possessions");
			// The Marshal's personal symbol: its row's "Display it" button, or null (personal-symbol.js).
			context.stonetop.personalSymbol  = personalSymbolAction(this.actor);
			// The sacred pouch's row: what it holds besides Stock, and the downtime refill (sacred-pouch.js).
			context.stonetop.sacredPouch     = sacredPouchPanel(this.actor, { editable: this.isEditable, usable: await this._stonetopCharacter.sacredPouchMax?.() });
			context.stonetop.invocationsEdit = sectionEdit("invocations");
			// The two Arcana sections (Major / Minor) each get their own pencil, like every
			// other section. The per-tier "Create arcanum" buttons live at the foot of their
			// own section (gated on canCreateArcana, in and out of edit mode) — see tab-arcana.hbs.
			context.stonetop.arcanaEdit = {
				major: sectionEdit("arcanaMajor"),
				minor: sectionEdit("arcanaMinor"),
			};
			context.stonetop.followersEdit   = sectionEdit("followers");
			context.stonetop.showRollStatChips = getRollStatChipsSetting();
			// Whether the sidebar draws the sticky Roll Modifier selector at all. Off means the
			// pre-roll window is asking instead (RollDialog.js), and two controls answering one
			// question is how a player ends up rolling with an Advantage they cannot see.
			context.stonetop.showRollModeControl = !getAskRollModeEachRollSetting();
			// The Preferences tab: this PLAYER's client settings, grouped, with each row's label,
			// hint and control shape read off its registration rather than restated. Built fresh
			// every render so a value changed in Foundry's settings menu (or on another sheet's
			// copy of this tab) is what the tab draws. Not gated on `editable`: none of it is
			// actor data, so a player reading a locked sheet still owns their own font size.
			//
			// It IS gated on whose character this is (`showsPreferencesTab`). The settings behind
			// it are the reader's own wherever they are changed from, so the tab belongs on the
			// one sheet that is theirs: a GM opening a player's character found their OWN font
			// size sitting on it, reading as the player's. A GM's copy is wherever their own
			// `user.character` points — the GM Toolkit for a full GM, and this very sheet for an
			// assistant gamemaster who also plays a character at the table.
			//
			// Nothing is built for a reader who is not being offered the tab: the rows come from
			// `game.settings` on every render, and this sheet re-renders often.
			context.stonetop.showPreferences = showsPreferencesTab(this.actor);
			context.stonetop.preferences = context.stonetop.showPreferences ? buildPreferenceGroups() : [];
			// The tab carries the active insert — and, when there isn't one, the "Choose Your Fate"
			// picker, which is the manual route for a table who resolved Death's Door away from the
			// sheet. Edit mode is NOT reason enough to draw it: a tab about being dead would open on
			// every living character whose player touches the wrench. So the empty tab needs a
			// reason, and there are three, all meaning "a fate is being decided for this character":
			//
			//   · they had an insert and it was just removed (setPostDeathInsert requests the tab,
			//     since the picker is the whole point of removing one), until Remove Post-Death Tab
			//     takes it back;
			//   · the Death's Door card's own "Choose Your Fate" asks for it — which is what makes
			//     the picker reachable AT ALL for the case its hint text describes, a table who
			//     resolved the Door in conversation and left no state behind for the rule below to
			//     fire on. Same flag, so the tab's foot still takes it away again; and
			//   · they are through the Last Door or owe a fate for it right now.
			//
			// A worn insert answers on its own and outranks all three.
			const pdState = this._stonetopCharacter.deathsDoorState;
			const pdFateOwed = pdState === DEATHS_DOOR_STATE.FATE_PENDING || pdState === DEATHS_DOOR_STATE.DEAD;
			// Stepped through the Last Door and took no insert. The header says so in a tag beside
			// the playbook, because the black paper alone can't tell that apart from the three
			// returns — and "The Heavy" with nothing else on the line is exactly what a character
			// who is still being played looks like.
			context.stonetop.isDead = pdState === DEATHS_DOOR_STATE.DEAD;
			context.stonetop.showPostDeath = !!context.stonetop.postDeathInsert?.activeSlug
				|| (context.stonetop.editMode && (!!this._stonetopCharacter.postDeathTabRequested || pdFateOwed));
			// Whether the tab's foot offers to send it away. Only while the REQUEST is the only thing
			// holding it open: a character who is through the Last Door or owes a fate for it has a
			// tab that pdFateOwed re-draws on the next render, so the button wrote nothing (the flag
			// it clears is already unset) and the tab came straight back — a control that could never
			// do what it says for the very characters most likely to press it.
			context.stonetop.canHidePostDeathTab = !pdFateOwed;
			// Built for its write-in rows alone. The tab used to carry a button into the chooser,
			// labelled with what was still outstanding; that went, and the label / count / flag it
			// needed went with it. The full view model is still what the rows are derived from, so
			// this stays a build rather than a narrower query.
			//
			// Who the Terrible Purpose is about, what a Revenant with STRANGE APPETITES eats: free
			// text hung off a pick, with no box on the printed insert, so it would otherwise live
			// only inside the window that collected it.
			//
			// `open` decides ask-or-print, on exactly the rule postDeathInstinctOpen uses below:
			// edit mode, or an answer that has never been given. Death's Door's chooser is a
			// one-shot step and three routes to an insert (its own advice to finish on this tab,
			// the Choose Your Fate buttons, an Item drop) never pass through it, so a question left
			// unanswered has to stay askable here or it can never be answered at all.
			// Gated on the tab actually being drawn. This is the most expensive thing in getData for
			// an undead character — four steps' worth of sectionOptions plus the Instinct list, each
			// reaching the insert repository — and it was being paid on EVERY render: every hit point,
			// every checkbox, every flag write, every follower-sweep re-render, whether or not the one
			// template that reads it was on screen. `showPostDeath` is the same condition character.hbs
			// puts on both the tab button and the panel, so nothing can consume this when it is false.
			// One read of each of the insert's sections for this render, shared with the tab's buttons below.
			const pdSections = context.stonetop.showPostDeath ? sectionReader(this._stonetopCharacter) : null;
			const pdChoices = pdSections
				? await buildPostDeathChoices(this._stonetopCharacter, { sections: pdSections })
				: null;
			context.stonetop.postDeathChoices = pdChoices ? {
				writeIns: choiceWriteIns(pdChoices).map(row => ({
					...row,
					open: !!context.stonetop.editMode || !String(row.value ?? "").trim(),
				})),
			} : null;
			// Suffix for the tab's radio `name`s. Radio grouping is document-global, so two undead
			// PCs' sheets open at once would otherwise share one group and a click on either would
			// clear the other's answer — the same reason the chooser partial carries `choices.group`.
			context.stonetop.postDeathRadioGroup = this.actor?.id ?? "";
			// Whether the tab prints the Instinct as a QUESTION rather than as an answer. Open in
			// edit mode, as it always was — and open, in ordinary play, while it has never been
			// answered at all. That second case used to be a dead end: the tab said "turn on edit
			// mode to choose one" and the chooser button beside it was the way nobody had to. With
			// the button gone, a character whose Death's Door was resolved away from the sheet had
			// no route to their own Instinct.
			//
			// Deliberately NOT open once an answer exists: changing one is an edit, and the
			// playbook Instinct on the Details tab has always drawn the line in the same place.
			context.stonetop.postDeathInstinctOpen = !!context.stonetop.editMode
				|| !context.stonetop.postDeathInsert?.activeInsert?.instinct?.selected;
			// The heading is the same heading either way — same title, same fold id — so it is
			// printed once and only its note changes. Resolved here because Handlebars can't pick
			// between two partial arguments without printing the whole call twice, and the two
			// copies then drift (a retitled section that folds under two different ids).
			context.stonetop.postDeathInstinctNote = context.stonetop.postDeathInstinctOpen
				? game.i18n.localize("stonetop.character.selection.chooseOne") : "";
			// What the tab lets them DO with the insert (post-death-outcomes.js): the outcome buttons a
			// Terrible Purpose or a Consequence earns in play, the Thrall's Favor as pips, the GM's hand
			// on a Thrall's Marks, and edit mode's cautions. Built only while the tab is drawn, on the same
			// grounds as the choices above: it reads the insert's lists from the repository.
			context.stonetop.postDeathTab = context.stonetop.showPostDeath
				? await buildPostDeathTabView(this._stonetopCharacter, context.stonetop.postDeathInsert?.activeInsert, {
					editMode:  !!context.stonetop.editMode,
					canEdit:   this.isEditable,
					isGM:      !!game.user?.isGM,
					outOfPlay: pdState === DEATHS_DOOR_STATE.DEAD,
					hp:        context.stonetop.vitals?.hp?.value,
					maxHp:     context.stonetop.vitals?.hp?.max,
					sections:  pdSections,
				})
				: null;
			// Mirror computed vitals back onto system attributes for the sheet's inputs.
			// HP-max is playbook-derived, so it only applies with a playbook — keeps
			// onboarding-built characters from showing the stale template default. Damage
			// mirrors whenever there is a die to show, since a hand-set override stands
			// without a playbook behind it.
			const v = context.stonetop.vitals;
			const vitalsToSystem = {
				"attributes.armor.value": v.armor,
				"attributes.xp.max":      v.xp.max,
				...(context.stonetop.playbook ? { "attributes.hp.max": v.hp.max } : {}),
				...(v.damage ? { "attributes.damage.value": v.damage } : {}),
			};
			for (const [path, value] of Object.entries(vitalsToSystem)) {
				foundry.utils.setProperty(context.system, path, value);
			}
			// Kept for the post-render mirror (_syncStoredDerived). That write needs the computed max
			// and this is the one place it has already been worked out — asking for it again would
			// rebuild the whole snapshot on every render. 0 means "no playbook, nothing to mirror".
			this._computedMaxHp = context.stonetop.playbook ? v.hp.max : 0;
			// Same deal for armor (the same mirror), and for a sharper reason: the setProperty
			// above writes only this render's copy of `system` (see the top of getData), which
			// persists nothing. The combat flow reads the STORED
			// `attributes.armor.value` off the document — on the GM's client, who has never opened
			// the player's sheet, that was the schema initial of 0, so a PC in mail and a shield
			// soaked nothing. Unlike max HP, 0 is a legitimate computed armor (unarmored), so this
			// carries `null` for "no snapshot, nothing to mirror" rather than overloading 0.
			this._computedArmor = Number.isFinite(Number(v.armor)) ? Number(v.armor) : null;
			this._computedUnpierceable = Number(v.unpierceableArmor) || 0;
			// The fiction-gated slice travels with the total it is part of. Mirrored on every
			// render alongside it, because the mirror writes the whole armor group in one update:
			// leaving these out wrote the schema defaults back and took the damage card's
			// "the fiction says otherwise" tick box off a Barkskin'd character on every render.
			this._computedConditional = Number(v.conditionalArmor) || 0;
			this._computedConditionalSource = v.conditionalArmorSource ?? "";
			// And the wearer tags on the carried gear, mirrored in the same write for the roll card,
			// the Fight tab and the steading (./gear-reminders.js).
			this._computedGearTags = Array.isArray(context.stonetop.gearTags) ? context.stonetop.gearTags : null;
			// A permanent max-HP change (an arcanum's soul-wound, a Mark's boon) is otherwise
			// invisible once applied — the field just shows a number that disagrees with the
			// playbook. Marked and spelled out here so a GM reading the sheet months later can
			// see there IS one and how big it is, rather than suspecting a stale value.
			const hpAdjust = context.stonetop.playbook ? v.hp.max - v.hpBase : 0;
			context.stonetop.hpMaxAdjusted = hpAdjust !== 0;
			context.stonetop.hpMaxNote = hpAdjust
				? `Max HP ${hpAdjust > 0 ? "+" : "−"}${Math.abs(hpAdjust)} permanently (your playbook gives ${v.hpBase}). Type a new max to change it, or ${v.hpBase} to clear it.`
				: (context.stonetop.editMode ? "Type a new max to change it permanently. The difference is kept as you level." : "");
			// Same for a hand-set armor adjustment. Spelled out rather than left as a number
			// that silently disagrees with the gear listed on the sheet.
			const armorAdjust = this._stonetopCharacter.armorAdjustment;
			// Off the snapshot's own derived number rather than the clamped total minus the
			// adjustment: see VitalsSnapshot#armorBase. The note names the number the player types
			// to clear the adjustment, so getting it wrong hands them a number that doesn't clear.
			const armorDerived = Number(v.armorBase) || 0;
			context.stonetop.armorAdjusted = armorAdjust !== 0;
			context.stonetop.armorNote = armorAdjust
				? `Armor ${armorAdjust > 0 ? "+" : "−"}${Math.abs(armorAdjust)} by hand (your gear and moves give ${armorDerived}). Type a new total to change it, or ${armorDerived} to clear it.`
				: (context.stonetop.editMode ? "Type a new total to set it by hand. The difference is kept as your gear changes." : "");
			// Followers tab — build data from flags + playbook definition.
			// Pass the Prosperity from the already-computed snapshot so crew gear
			// uses the exact same prosperity value as outfit inventory items.
			const playbookDoc = await this._stonetopCharacter.playbook();
			// Moves that grant a possession sub-choice (Big Magic → sacred-pouch trait):
			// move name → possession slug, so those move cards show an "edit" affordance.
			context.stonetop.possessionTriggerMoves = this._stonetopCharacter.possessionTriggerMoves(playbookDoc);
			// Picks those moves still owe (Big Magic's extra trait): the "needs your input" cue, on the move
			// cards and the possession rows that show it.
			attachPossessionChoicesOwed(_movelistMoves(context.stonetop.movelist),
				context.stonetop.inventory?.possessions?.items,
				possessionChoicesOwedView(this._stonetopCharacter.possessionChoicesOwed(playbookDoc)));
			// A homebrew move's draw still to make (the Familiar Face's Occult Interest, occult-draw.js): its hand.
			const occultOwed = occultDrawsOwed(this.actor);
			for (const m of _movelistMoves(context.stonetop.movelist)) {
				if (m && typeof m === "object") m.occultDrawOwed = m.owned && occultOwed.has(m.name) ? { count: occultOwed.get(m.name) } : null;
			}
			// Tough Love's card, by move name as the template looks it up: the PCs this hero has called on
			// it, while the move is learned (fight/hero-moves.js#toughLoveHeld).
			context.stonetop.toughLove = this._learnedMoveNames().has(HERO_MOVES.TOUGH_LOVE)
				? { [HERO_MOVES.TOUGH_LOVE]: { held: toughLoveHeld(this.actor) } }
				: {};
			// Up With People's card, the same way: who the hero is talking with, and an NPC's "theirs" pip
			// (./up-with-people.js#upWithPeopleCard).
			context.stonetop.upWithPeople = this._learnedMoveNames().has(UP_WITH_PEOPLE)
				? { [UP_WITH_PEOPLE]: upWithPeopleCard(this.actor, { editable: this.isEditable }) }
				: {};
			// A post-death move's own buttons, by move name the same way (Poltergeist's Get angry and its Fury
			// spends, Red Wrath's Favor roll: ./post-death-actions.js#moveActionsFor). The owner's alone.
			// Prepare a Welcome's "lie in wait" holds ride the same row (combat/battle-holds.js#lieInWaitActionsFor).
			context.stonetop.moveActions = this.isEditable ? { ...moveActionsFor(this.actor), ...lieInWaitActionsFor(this.actor) } : {};
			// The Would-Be Hero's starred moves, by name, whose use would still cross off "Would-be": the
			// "I used it" button for a use the sheet cannot see (WouldBeHeroAsterisk.js#asteriskUseCounts).
			// The owner's alone.
			context.stonetop.asteriskUse = this.isEditable
				? Object.fromEntries(ASTERISK_MOVES.filter(name => asteriskUseCounts(this.actor, name)).map(name => [name, true]))
				: {};
			// The header's way back from a crossing-off made by mistake, beside "The Hero". Drawn for the
			// owner whenever there is one to undo, shown in edit mode alone (actor-header.hbs).
			context.stonetop.wouldBeRestorable = this.isEditable && canRestoreWouldBe(this.actor);
			// A homebrew playbook this world doesn't have (deleted here, or the character came from
			// another world): said beside the empty name, and the GM may bring it back from the copy
			// the character carries (playbooks/homebrew-store.js#restoreCarriedPlaybook).
			const recorded = this.actor.system?.playbook;
			if (recorded?.slug && !context.stonetop.playbook) {
				context.stonetop.playbookMissing = {
					name: recorded.name || "This character's playbook",
					canRestore: !!game.user?.isGM && !!carriedCopyOf(this.actor),
				};
			}
			const selections = playbookDoc ? this._readSelectionsFromActor(playbookDoc) : null;
			context.stonetop.hasIncompleteBackgroundQuestions = playbookDoc
				? CharacterOnboardingDialog.hasIncompleteQuestions(playbookDoc, selections)
				: false;
			if (CONFIG.debug?.stonetop) {
				this._logOnboardingQuestionDiagnostics(
					CharacterOnboardingDialog.questionCompletionDiagnostics(playbookDoc, selections),
				);
			}
			const crewStats               = context.stonetop.crewBonuses ?? { memberHp: 6, armor: 0, damageDie: "d6", rollMod: 1 };
			// Kept for onboarding, which caps the crew's tag picks with Veteran Crew's extras too, and
			// is only ever launched from a sheet that has rendered.
			this._crewTagBonus            = crewStats.tagBonus ?? 0;
			const companionBonuses        = context.stonetop.companionBonuses ?? { hp: 0, armor: 0, traitPicks: 0 };
			// Kept for onboarding the same way: a re-run allows the companion the options the learned
			// Magnificent Specimens already give, so it can't trap a level-up pick.
			this._companionTraitPicks     = companionBonuses.traitPicks ?? 0;
			// The Crew insert the crew card is drawn from: the Marshal's own, or the one a learned
			// Crew borrows (StonetopCharacter#crewSource), as the snapshot worked it out.
			const crewDef                 = context.stonetop.crewDef ?? null;
			// And the Animal Companion insert the companion card is drawn from: the Ranger's own, or the
			// one a learned Animal Companion borrows (StonetopCharacter#companionSource).
			const companionDef            = context.stonetop.companionDef ?? null;
			// 4+Prosperity lives on the snapshot's OUTFIT (InventorySnapshot is { outfit, possessions, ... }).
			context.stonetop.followers    = this._buildFollowersData(playbookDoc, context.stonetop.inventory?.outfit?.prosperity ?? null, crewStats, companionBonuses, crewDef, companionDef, this._learnedMoveNames());
			// Who stood apart from their group when this was drawn (group-member-actors.js#onTokenGroupMember).
			this._groupApartSignature = context.stonetop.followers?.apartSignature ?? "";
			context.stonetop.hasFollowers = !!(
				context.stonetop.followers.animalCompanion ||
				context.stonetop.followers.crew ||
				context.stonetop.followers.initiates?.length ||
				context.stonetop.followers.beasts?.length ||
				context.stonetop.followers.custom?.length
			);
			// The Inventory tab's Reset Inventory (p.89): shown in play, not only under the wrench, whenever
			// the character or one of their followers has something to set down. The followers it offers
			// are the cards that would show their own Reset button (withOutfit's `canReset`).
			const fol = context.stonetop.followers;
			this._inventoryResetFollowers = [fol.animalCompanion, fol.crew, ...(fol.initiates ?? []), ...(fol.beasts ?? []), ...(fol.custom ?? [])]
				.filter(card => card?.canReset)
				.map(card => ({ ftype: card.ftype, slug: card.slug ?? "", name: card.orderName, isGroup: !!card.isGroup }));
			context.stonetop.inventoryReset = {
				show: this.isEditable && (pcHasInventoryToClear(readableFlags(this.actor)) || this._inventoryResetFollowers.length > 0),
			};
			// Owners can always reach the tab (even with no followers yet) so they can
			// run the Create-a-Follower walkthrough or drop a monster to convert it;
			// non-owners only see it once the character actually has followers. The
			// add/convert controls themselves are gated on editability.
			context.stonetop.showFollowersTab = context.stonetop.hasFollowers || this.isEditable;
			context.stonetop.canAddFollower   = this.isEditable;
			// Universal "Follower Special Moves" (same for every character), rendered
			// read-only from the follower-moves items via their build export.
			context.stonetop.followerSpecialMoves = FOLLOWER_MOVES;
			// The Ranger's Animal Companion insert carries its own special move (Loyal
			// to the End, p.143), not universal, so it shows only while the character actually
			// has a companion card (companionSource's insert, the move held).
			context.stonetop.animalCompanionMoves = context.stonetop.followers.animalCompanion
				? (companionDef?.moves ?? [])
				: [];
			// A Seeker whose background's major arcanum is still to choose ("Choose later" on the
			// Details tab's ask): the Arcana tab carries the cue and its button, for whoever may
			// edit the sheet, and shows even while it holds no card yet.
			context.stonetop.seekerMajorOwed = this.isEditable
				&& !!(await this._stonetopCharacter.seekerMajorOwed?.(playbookDoc));
			// The GM's "Give a major arcanum" row, on a playbook whose backgrounds grant a major (the
			// Seeker's): the grant's card name, or "" for none (seeker-major-grant.js#giveSeekerMajor).
			context.stonetop.seekerMajorGrant = await this._seekerMajorGrantRow(playbookDoc);
			context.stonetop.hasArcana = !!(
				context.stonetop.arcana?.minor?.hasOwned ||
				context.stonetop.arcana?.major?.hasOwned ||
				context.stonetop.seekerMajorOwed
			);
			// Decorate summoning arcana (those whose reverse "Treats it/them as a
			// follower") with what the "Add as follower" button needs: its label and
			// whether the creature(s) are already on the Followers tab (matched by the
			// stable sourceUuid marker). See module/data/arcana-summons.js.
			const summonedUuids = new Set(
				Object.values(this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {})
					.map(f => f?.sourceUuid).filter(Boolean)
			);
			// Other characters' summoned followers (A16 caution), read from the world once, on first need.
			let summonHolders = null;
			// Per-card arcana back visibility. Two independent things gate whether the back
			// panel renders beside the front: PERMISSION (may this viewer see the back at
			// all) and the per-card "show both" toggle (a view preference, default off, so
			// cards read front-only until spread). Permission: the GM always may. The card's
			// OWNER may once it's UNLOCKED — filling every unlock spot earns the back, no
			// setting required. The world setting arcanaPlayersSeeBothSides is a separate
			// "peek" switch: when on, players may open the back of a card they HAVEN'T unlocked
			// yet (an open table that lets you read the whole card); when off, an un-earned
			// back stays hidden until the GM reveals that specific card. The toggle is an
			// edit-mode, PER-USER preference — stored on the viewing user (not the actor), so
			// the GM's spread choices are independent of the owning player's and each client
			// renders its own. It persists so a spread stays open while reading in play mode,
			// and can never expose a back the viewer isn't permitted to see. canReveal drives
			// the GM-only reveal toggle, meaningful only in secretive mode for a still-LOCKED
			// card. isSpread marks a card that renders both sides, laid out full-width by the
			// masonry. See settings.js and tab-arcana.hbs.
			const playersSeeBothArcana = game.settings.get(STONETOP_SCOPE, "arcanaPlayersSeeBothSides");
			const viewerIsGM           = game.user.isGM;
			// True when the viewing user owns this actor (GMs own everything, but they're
			// already covered by viewerIsGM). An unlocked back is the owner's earned reward,
			// so it's shown to the owner regardless of the world setting.
			const viewerOwnsActor      = this.actor.isOwner;
			const revealedArcana       = this._stonetopCharacter.revealedArcanaSlugs;
			// Keyed by actor id since one user (esp. the GM) may view several character sheets.
			const showBothArcana       = new Set(
				(game.user.getFlag(STONETOP_SCOPE, "arcanaShowBoth") ?? {})[this.actor.id] ?? []
			);
			// The single-side flip (front ⇄ back) is a second, independent per-user view
			// preference, stored the same way. It only takes effect when the card isn't
			// already laid open as a spread (show-both wins), and never on a card whose back
			// this viewer isn't permitted to see.
			const showBackArcana       = new Set(
				(game.user.getFlag(STONETOP_SCOPE, "arcanaShowBack") ?? {})[this.actor.id] ?? []
			);
			for (const [section, sectionEditable] of [
				[context.stonetop.arcana?.major, context.stonetop.arcanaEdit.major],
				[context.stonetop.arcana?.minor, context.stonetop.arcanaEdit.minor],
			]) {
				const collapsedCards = this._collapsedArcanaCards ?? new Set();
				for (const item of (section?.items ?? [])) {
					// Card footers (Remove / reveal / show-both) show when this card's section
					// is editable — via the global wrench or that section's own pencil.
					item.sectionEditable   = sectionEditable;
					// Whether this user left this card clamped (persisted).
					item.collapsed         = collapsedCards.has(item.slug);
					// Collapsed preview: the front description's lead — its first paragraph
					// (the flavor text before the mechanics). Shown in place of the full body
					// when the card is collapsed, on every view including a back-only flip
					// (where the front panel isn't otherwise rendered). Strip any injected
					// track inputs so the preview stays a clean, read-only snippet.
					const frontLead        = item.front?.description?.match(/<p\b[^>]*>[\s\S]*?<\/p>/i);
					item.frontLead         = frontLead ? frontLead[0].replace(/<input\b[^>]*>/gi, "") : "";
					const revealed         = revealedArcana.has(item.slug);
					// Owner sees a back they've unlocked (earned, no setting needed) or one the GM
					// has revealed to them; both are owner-scoped, so a non-owning viewer (e.g. an
					// Observer-permission player) never sees another character's hidden back. The
					// world setting is the separate peek switch: on → any player may open the back
					// without unlocking it. Otherwise a locked back waits on the GM's reveal.
					// The owner's part is CharacterArcana#backOpenToOwner, read here off the
					// snapshot (revealed, item.unlocked) rather than awaited per card.
					const permittedBack    = viewerIsGM || playersSeeBothArcana
						|| (viewerOwnsActor && (revealed || item.unlocked));
					item.showBoth          = showBothArcana.has(item.slug);
					item.showBack          = showBackArcana.has(item.slug);
					const spread           = permittedBack && item.showBoth;
					// Back-only: the viewer flipped this card to its reverse. Suppressed while
					// spread (both already shown). Front hides only in this single-side view.
					const backOnly         = permittedBack && !spread && item.showBack;
					item.frontVisible      = !backOnly;
					item.backVisible       = spread || backOnly;
					item.isSpread          = item.identified && spread;
					// Surface the back's Consequences onto the front (Hec'tumel / Redwood) only
					// when the front is the sole visible side — in a spread or a back-only flip the
					// back panel already carries the section, so we don't want a second copy. The
					// snapshot only sets item.consequences for the front-referencing cards.
					item.showFrontConsequences = !!item.consequences && item.frontVisible && !item.backVisible;
					item.revealedToPlayers = revealed;
					// The GM's reveal toggle only matters in secretive mode (setting off) for a
					// still-LOCKED back: an unlocked back is already seen by its owner, and with
					// the setting on every player can peek anyway. The exception is a 7-9's owed
					// back: revealArcanum is the only thing that clears backOwed, so the toggle
					// stays offered even with the peek switch on. Otherwise the debt would be
					// stranded, to resurface the day the switch went off as a claim about a back
					// the player read sessions ago.
					item.canReveal         = viewerIsGM && !item.unlocked && (!playersSeeBothArcana || item.backOwed);
					// The show-both toggle is only meaningful when the viewer may see the back.
					item.canToggleBoth     = permittedBack;
					// The flip button shows whenever the back is permitted and the card isn't
					// already a spread (nothing to flip when both sides are open).
					item.canFlip           = permittedBack && !spread;
					// Book I p.440: handing a card over without a roll is the GM's move ("just
					// give the player(s) the card and have them read it, front and back"). The
					// player's own route to a face-down card is the Know Things roll.
					item.canGiveCard       = viewerIsGM;
					// The 7-9 debt ("show them the back when they have some time to study it or
					// learn more"), shown to the OWNER while the back is still withheld from them.
					// Scoped to the owner and not merely to "may not see the back", because a
					// non-owning viewer (an Observer-permission player on somebody else's sheet)
					// fails permittedBack too — and the strip addresses its reader in the second
					// person over a "Study it" button that _onArcanumStudyBack drops on the spot
					// (!isEditable). The GM settles it with the footer's reveal toggle (canReveal).
					item.showBackOwed      = item.backOwed && !permittedBack && viewerOwnsActor;
					// The player's own note on the card (A6): editable by whoever may edit the sheet,
					// readable by any viewer once written, on every view of an identified card.
					item.canEditNotes      = !!this.isEditable;
					item.showNotes         = !!item.identified && (item.canEditNotes || !!item.notes);

					// The plain "Add as follower" button manifests only the directly-summoned
					// followers. `viaCallUp` followers (the Ring of Daagon's Servants) are rolled
					// and shaped through the Call Up the Deep Ones dialog on the Ring's follower
					// card instead, so they're excluded here — the Ring's button adds just the Ring.
					const followers = (item.summonFollowers ?? []).filter(f => !f.viaCallUp);
					if (!followers.length) continue;
					// Every summon waits on the back being realised (A4): identified and unlocked, and the
					// Demonhide Cloak on its "becomes a follower" Consequence too (arcana-summon-gates.js).
					if (await characterSummonBlocker(this._stonetopCharacter, item.slug, {
						identified: !!item.identified, unlocked: !!item.unlocked,
					})) continue;
					const names   = joinNames(followers.map(f => f.name));
					const plural  = followers.length > 1;
					// A repeatable follower (the Ring's Servants) can always be summoned
					// again, so the button never reads "added" / disables while one exists.
					const hasRepeatable = followers.some(f => f.repeatable);
					const addedAll = !hasRepeatable && followers.every(f => summonedUuids.has(f.sourceUuid));
					item.summon = {
						added: addedAll,
						label: addedAll
							? `${names} ${plural ? "are" : "is"} in your Followers`
							: `Add ${names} as ${plural ? "followers" : "a follower"}`,
						// Another character already has this creature (A16): a gold caution, never a block.
						caution: addedAll ? "" : summonHeldElsewhereText(summonHeldElsewhere(null, this.actor.id, followers, {
							holders: summonHolders ??= summonHoldersBySource(globalThis.game?.actors ?? [], this.actor.id, { scope: STONETOP_SCOPE }),
						})),
					};
				}
			}
			// The Lightbearer's own, or the Lightbearer's list for anyone else with Invoke the Sun
			// God (a Would-be Hero through Versatile) — see StonetopCharacter#invocationSource.
			context.stonetop.invocations          = this._buildInvocationsData(
				await this._stonetopCharacter.invocationSource(playbookDoc),
				{ borrowed: !playbookDoc?.invocations?.options?.length },
			);
			// Only when there's something in it — an empty group renders as a bare heading over
			// an empty list, which no other move group does (they all hide themselves when
			// empty). Creating a move doesn't need the section standing by: the "Create a move"
			// button sits outside it, and saving re-renders the sheet with the section present.
			context.stonetop.showOtherMovesSection = !!(context.stonetop.movelist?.otherMoves?.length);
			// "Taken as a level pick" on a move from outside the playbook's list (C4, Book I p.528), in edit
			// mode, for the owner or the GM: the level move budget then counts it (level-pick-toggle.js).
			attachLevelPickToggles(context.stonetop.movelist, this.actor.items, !!(context.stonetop.movesEdit && this.isEditable));
			// Authoring custom moves can be restricted to the GM (world setting). When
			// restricted, players still see/roll existing custom moves but get no "+"
			// button or edit pencils. Existing moves always render regardless.
			// And only on a sheet this viewer can write: the handlers refuse a read-only sheet, so an
			// observer is not shown a "Create a move" button that does nothing.
			context.stonetop.canAuthorCustomMoves = canAuthorCustomMovesOn(this.isEditable);
			// An Instinct that holds until the next Level Up (the grwgnach, the wolf pelt), shown over
			// the chosen one on the Details tab (CharacterInstincts#temporary).
			context.stonetop.temporaryInstinct = this._stonetopCharacter?.instinct?.temporary ?? null;
			// Love letters are GM prep (Book I p.568): only the GM gets the edit/delete
			// affordances on a letter's card. Players read and resolve their own letters.
			context.stonetop.canAuthorLoveLetters = game.user.isGM;
			// A resolved letter is kept, not deleted: it leaves the cards for the Past letters
			// fold below them, one line each, with what came of it. And a letter is for the one
			// player it was written to: the rest of the table may read this sheet (see
			// shared-sheets.js) but never sees its letters, past ones included.
			// A draft is the GM's until it's sent (the model already leaves it out for a player).
			// The cards and Past letters split one list: a sent, resolved letter is past.
			const letters = (game.user.isGM || this.actor.isOwner) ? (context.stonetop.movelist?.loveLetters ?? []) : [];
			const isPast = letter => letter.resolved && !letter.draft;
			context.stonetop.loveLetters = letters.filter(letter => !isPast(letter) && (game.user.isGM || !letter.draft));
			// Newest first. Which rows the reader has unfolded is the sheet's to remember: a
			// <details> forgets it on every re-render (see the toggle handler).
			const openFolds = this._openLoveLetterFolds ??= new Set();
			// Dated in the campaign's calendar ("Autumn, Year 1249"), never the real-world day it was
			// answered: love-letter-date.js reads the season off the steading's season log.
			const past = letters.filter(isPast);
			const dateOf = past.length ? loveLetterDater() : () => "";
			context.stonetop.pastLoveLetters = past
				.map(letter => ({
					...letter,
					open: openFolds.has(letter.ownedId),
					dateLabel: dateOf(letter.outcome?.at),
				}))
				.sort((a, b) => (b.outcome?.at ?? 0) - (a.outcome?.at ?? 0));
			context.stonetop.pastLoveLettersOpen = openFolds.has("archive");
			// Creating homebrew arcana can be restricted to the GM independently of
			// custom moves (arcanaCreationGmOnly). When restricted, players don't see
			// the per-tier "Create arcanum" buttons, but still edit cards they own.
			context.stonetop.canCreateArcana = canCreateArcana();
			// The model's rule, so the cue and the apply never disagree (an out-of-play PC has neither).
			context.stonetop.canLevelUp = !!this._stonetopCharacter.canLevelUp;
			// Only someone who can write the sheet can open it (its handlers are wired past the isEditable
			// guard): anyone else sees the cue as a picture that says so, not a button that does nothing.
			context.stonetop.levelUpCanOpen = context.stonetop.canLevelUp && !!this.isEditable;
			context.stonetop.levelUpOutOfPlay = !!this._stonetopCharacter.levelUpBlockedOutOfPlay;
			context.stonetop.deathsDoor = this._buildDeathsDoorData(context.stonetop);
			// Followers who could Recover or Convalesce with them light those cards too (follower-rest.js; never
			// throws). Read only when there are followers, and from the playbook, inserts and bonuses the
			// Followers tab was just built from, so a render does not work them all out a second time.
			const hurtBodies = context.stonetop.hasFollowers
				? await hurtFollowerBodies(this.actor, { inputs: { playbookDoc, crewDef, companionDef, crewStats, companionBonuses } })
				: [];
			const hurtFollowers = hurtBodies.length;
			// Recover leaves out a body whose Recover is spent until it takes more damage (audit ROAD-4); the
			// followers' own food can pay for them (ROAD-3): follower-rest.js#recoverFollowerPlan, as the
			// window and the press read them. Convalesce counts every hurt body.
			const recoverPlan = recoverFollowerPlan(this.actor, hurtBodies);
			context.stonetop.recover = this._buildRecoverData(context.stonetop, {
				hurtFollowers: recoverPlan.bodies.length,
				followerFoodHeld: recoverPlan.foodHeld,
			});
			context.stonetop.convalesce = this._buildConvalesceData(context.stonetop, { hurtFollowers });
			// Bolster's card says what Preparation is held now, and for what (bolster.js holds it).
			context.stonetop.bolster = bolsterCardData(this.actor);
			// Retiring is the owner's or the GM's call, while still in play (Book I p.584; campaign/retire-pc.js).
			context.stonetop.canRetire = canRetire(this.actor);
			context.stonetop.woundsView = this._buildWoundsView(context.stonetop.wounds, context.editable);
			// Which of the header glyphs this character has EARNED, all five from one walk of the
			// items — asking each one separately is five to seven traversals of the collection per
			// render, and most sheets own none of these moves and so pay every one in full.
			const ownsGlyph = this._stonetopCharacter.headerGlyphOwnership(this._ownedMoveNames());
			// The header candle. `show` is not just "is a Lightbearer": a LIT light is shown on
			// any sheet, so one stranded by a playbook swap can still be snuffed.
			const holyLit = this._stonetopCharacter.holyLight;
			context.stonetop.holyLight = {
				show: showHolyLight({ owns: ownsGlyph.holyLight, lit: holyLit }),
				lit:  holyLit,
				..._toggleGlyphKeys(HOLY_LIGHT_GLYPH, holyLit, context.editable),
			};
			// And what that light is currently shaped into. In the HEADER, not only on the
			// Invocations tab: the tab is one of nine, an ongoing Invocation lasts until something
			// ends it, and the player who most needs to see it is the one whose sheet is sitting on
			// Moves reaching for the next thing to do.
			context.stonetop.ongoingInvocation = this._ongoingInvocationContext();
			// And the second, when two run at once (Burn Twice as Bright, or one going through an
			// empowered Dancing Light): its own chip, with its own End it.
			context.stonetop.ongoingInvocationSecond = this._ongoingInvocationContext("second");
			// The header scales, on the same terms: shown once the Judge owns Condemn or Binding
			// Arbitration, and kept on a sheet that no longer does while rows are still standing, so
			// they can be lifted. The two lists are read fresh by the dialog rather than carried
			// through here, since it is the dialog that re-renders when they change.
			//
			// The BADGE is the total of both, because it answers "how much am I holding" at a
			// glance; the tooltip breaks it down. Only the brands turn the glyph red — a brand is a
			// public mark of chaos, an oath is a promise somebody made, and colouring them alike
			// would say the Judge had condemned everyone who ever swore anything.
			const brands = this._stonetopCharacter.condemned;
			const oaths  = this._stonetopCharacter.oaths;
			context.stonetop.condemn = {
				show: showJudgeMarks({
					ownsCondemn: ownsGlyph.condemn, brandCount: brands.length,
					ownsOaths:   ownsGlyph.oaths,   oathCount: oaths.length,
				}),
				count:  brands.length + oaths.length,
				brands: brands.length,
				oaths:  oaths.length,
				// Picked here rather than branched in the template: "2 branded, 0 sworn" is a worse
				// sentence than "2 bearing your brand", and four nested {{#if}}s in an attribute is
				// a worse template. The key is resolved by the `localize` helper, which formats
				// with the hash arguments beside it.
				tooltipKey: _judgeMarksTooltipKey(brands.length, oaths.length),
			};
			// The Heavy's Battle Joy. `raging` is the glyph's state (the bare flag). The three debility
			// boxes grey out on `debilitiesIgnored` instead, the very read that stops them biting in the
			// roll path (StonetopCharacter#ignoresDebilities: raging AND the move learned), so a rage
			// flag left on an un-learned Battle Joy cannot show "ignored" while the dice still take them.
			const raging = this._stonetopCharacter.battleJoy;
			context.stonetop.battleJoy = {
				show:   showBattleJoy({ owns: ownsGlyph.battleJoy, raging }),
				raging,
				debilitiesIgnored: this._stonetopCharacter.ignoresDebilities,
				..._toggleGlyphKeys(BATTLE_JOY_GLYPH, raging, context.editable),
			};
			// Three more on/off states a fight turns on: the Marshal's shaken nerves, the Storm Markings'
			// anger, a Fox's or Ranger's being unseen. Same glyph, same terms (./fight-states.js).
			context.stonetop.fightStates = fightStateGlyphs(this.actor, { editable: context.editable });
			// A homebrew playbook's other form (an insert with a Transform switch: the Stranger's monster
			// within), on the same terms: the insert tab's own switch, shown here as well because the form
			// changes the whole sheet (its weapons and armor, the lines a roll offers) and the tab is one of
			// many (./homebrew-inserts.js#insertFormGlyph).
			context.stonetop.insertFormGlyphs = (context.stonetop.insertForms ?? []).map(state => insertFormGlyph(state, { editable: context.editable }));
			// Inspiration an ally holds from a Marshal's We Happy Few (./inspiration.js): shown only while
			// held, with the count in words, and pressed to act fearlessly (the other two spends have cards).
			context.stonetop.inspiration = inspirationChip(this.actor, { editable: context.editable });
			// The Rapport this PC holds with a Would-Be Hero who conversed with them (Up With People), one
			// chip per hero, pressed to spend it on a question (./up-with-people.js).
			context.stonetop.rapport = rapportChips(this.actor, { editable: context.editable });
			// Bolster's Preparation, on the same pill: held for weeks of play and read by any roll the efforts
			// apply to, so it is in sight, not only on the Special Moves tab. Pressed to change what it is for
			// (./bolster.js) or let it go; it is spent from a roll's card.
			context.stonetop.preparation = preparationChip(this.actor, { editable: context.editable });
			// An advantage HELD over the next roll — a peaceful camp, so far (p.334). Shown for the
			// same reason the steading shows its own promised +Fortunes advantage: the roll it is
			// owed to has not been made yet, possibly not this session, and a promise nobody can
			// see is a promise the table forgets it made. Not gated on owning any move — anything
			// may come to promise one — so it appears only while one is actually held, and takes
			// itself off the header the moment a roll spends it.
			//
			// The tooltip is BUILT here rather than resolved from a key in the template: the whole
			// value of storing what promised it is saying so, and that argument does not belong in
			// either shared glyph partial for the one caller that has it.
			//
			// Its other half is a DISADVANTAGE held over the next roll, which Interfere lays when the
			// foiled character goes ahead anyway (pc-asks/). Same reasons, same place, same release.
			const held = {
				heldAdvantage:    this._stonetopCharacter.heldAdvantage(),
				heldDisadvantage: this._stonetopCharacter.heldDisadvantage(),
			};
			for (const [key, promise] of Object.entries(held)) {
				context.stonetop[key] = {
					show:    !!promise,
					label:   game.i18n.localize(`stonetop.${key}.label`),
					tooltip: format(`stonetop.${key}.${context.editable ? "tooltip" : "readOnlyTooltip"}`, { source: promise?.source ?? "" }),
				};
			}
			// And the Blessed's marks, on the candle's and the scales' terms exactly.
			const marks = this._stonetopCharacter.blessedMarks;
			context.stonetop.blessedMarks = {
				show:  showBlessedMarks({ owns: ownsGlyph.blessed, count: marks.length }),
				count: marks.length,
				// Picked here for the reason the scales' is, and so that the two COUNT glyphs answer
				// the question the same way — this one had kept an inline template ladder while the
				// scales resolved theirs in JS, which is how the pair drifted apart.
				tooltipKey: marks.length ? "stonetop.blessedMarks.someTooltip" : "stonetop.blessedMarks.noneTooltip",
			};
			// And the other side of it: a brand this character is WEARING. A PC is as Censurable as
			// anyone — Aratis does not exempt the party — and condemnersOf already skips self, so a
			// Judge cannot brand themself into their own header.
			context.stonetop.condemned = condemnedContext(this.actor);
			// What the table should keep in mind about this character: the wearer tags on the gear
			// they carry (a cumbersome hauberk, a warm cloak) and anything typed on the header's own "+"
			// chip (./gear-reminders.js). From THIS render's gear, not the mirrored copy, so a tick on the
			// inventory shows here at once. Each typed chip carries its index in system.reminders, for
			// the header's x (#_onReminderRemove).
			context.stonetop.reminders = normalizeReminders(this.actor.system?.reminders);
			let reminderIndex = 0;
			context.stonetop.reminderChips = chipsFrom(context.stonetop.gearTags, context.stonetop.reminders)
				.map(c => (c.kind === "note" ? { ...c, index: reminderIndex++ } : c));
			// Book I, at the end of the playbook row, but ONLY once the GM has pointed this world
			// at a copy. `readyRulebookIcon` answers null until then and the row draws nothing:
			// a player cannot add the file, so the dimmed "press me to fix this" state the GM
			// Toolkit wears would be an icon offering them a window their account refuses. It
			// appears for the whole table the moment the GM sets one.
			//
			// Book I only. Book II is the gazetteer, which is the GM's side of the screen.
			context.stonetop.book = readyRulebookIcon(PLAYER_RULEBOOK);
			return context;
		}

		/**
		 * The Death's Door card's state (Book I p.245). Being at 0 HP is not the whole story:
		 * a 7-9 leaves the character at 0 HP and expressly no longer dying, and once they carry
		 * a post-death insert the move they trigger at 0 HP is their insert's, not this one —
		 * so the card names that move instead of offering a roll the rules don't allow.
		 */
		_buildDeathsDoorData(snapshot) {
			const state = this._stonetopCharacter?.deathsDoorState ?? null;
			// zeroHpMove()'s own fallback is Death's Door, which is also the right answer for a
			// character model that predates these accessors.
			const move  = this._stonetopCharacter?.zeroHpMove ?? zeroHpMove(null);
			const isDeathsDoor = move.dialog;
			const isOutOfAction = state === DEATHS_DOOR_STATE.OUT_OF_ACTION;
			const isDead        = state === DEATHS_DOOR_STATE.DEAD;
			const isFatePending = state === DEATHS_DOOR_STATE.FATE_PENDING;
			const canFace       = isDeathsDoor && !!this._stonetopCharacter?.canFaceDeathsDoor;
			// Someone past the Door who is out of the action doesn't merely wake up: they come back
			// with half their max HP (the user's ruling, 2026-09-27), so the "clear" control is really
			// a return and says so. A dispersed Ghost's is the book's own reform at their tether. The
			// snapshot's max is the computed one (move bonuses, a Thrall's Marks); the persisted
			// attribute is the level-1 number and would understate it. Torment's Blessing does not halve
			// it (a return, not a heal: _onDeathsDoorClear), and it never lowers HP already above it.
			const resolution = this._stonetopCharacter?.zeroHpResolution ?? null;
			const hpNow = Number(snapshot.vitals.hp.value) || 0;
			// Undying's own "out of the action" cost already gave them their HP, so coming back keeps it
			// (undeath-return.js).
			const backHp = isOutOfAction && resolution
				? returnHp({ hpNow, maxHp: snapshot.vitals.hp.max, keepsHp: keepsHpOnReturn(this.actor, resolution) })
				: null;
			const reform = backHp !== null && resolution.disperses ? backHp : null;
			// How a character past the Door left play, when it was not through the Last Door.
			const lost = isDead ? (this._stonetopCharacter?.lostToTheGm ?? null) : null;

			// What's true right now, in the order the card says it: the state they're in wins,
			// and the "which move do I trigger" hint only matters while they're up. Built here
			// rather than as a conditional ladder in the template, like every other special-move
			// card's hint, so a new state is one row rather than two Handlebars chains.
			const l = (key, data) => (data
				? game.i18n.format(`stonetop.specialMoves.deathsDoor.${key}`, data)
				: game.i18n.localize(`stonetop.specialMoves.deathsDoor.${key}`));
			let hint = null;
			if (isDead)             hint = { icon: "fa-door-closed",    text: l(_LOST_HINT[lost] ?? "deadHint"), isState: true };
			else if (isFatePending) hint = { icon: "fa-hourglass-half", text: l("fatePendingHint"), isState: true };
			else if (isOutOfAction) hint = { icon: "fa-bed",            isState: true,
				text: reform ? l("dispersedHint", { hp: reform })
					: backHp !== null ? l("backOnFeetHint", { hp: backHp }) : l("outOfActionHint") };
			else if (!isDeathsDoor) hint = { icon: "fa-skull",          text: l("supersededHint", { move: move.name }) };
			else if (!canFace)      hint = { icon: "fa-lock",           text: l("lockedHint") };

			// The one control the card carries, in the same order. "Choose fate" reopens the
			// dialog on the three fates (the roll is spent); clearing a lingering state is the
			// return (a Ghost's reform) for anyone past the Door; an insert's own 0-HP move is
			// rolled from the sheet instead, and only while they are DYING: at 0 HP out of the
			// action (an insert just taken, a Tethered dispersal) the move is spent, not owed.
			let action;
			if (isFatePending)             action = { cls: "stonetop-deathsdoor-open-btn",  icon: "fa-scale-unbalanced", label: l("chooseFate") };
			else if (isOutOfAction || isDead) action = { cls: "stonetop-deathsdoor-clear-btn", icon: "fa-rotate-left",
				label: l(reform ? "reform" : backHp !== null ? "backOnFeet" : "clear") };
			else if (!isDeathsDoor)        action = { cls: "stonetop-deathsdoor-open-btn",  icon: "fa-skull",     label: move.name, disabled: state !== DEATHS_DOOR_STATE.DYING };
			else                           action = { cls: "stonetop-deathsdoor-open-btn",  icon: "fa-door-open", label: l("button"), disabled: !canFace };

			return {
				hint,
				action,
				// Only Death's Door opens the walkthrough, and only while it's actually theirs to
				// face; a 6- awaiting its fate is the other way the card is live, since the roll
				// is spent but the choice isn't made.
				canFace,
				isFatePending,
				// A way OFF `fate-pending` for a table who settled the 6- away from this window —
				// played the fate out in conversation, or retconned the roll entirely. Nothing else
				// walks that state back: nextDeathsDoorState returns it unchanged for every HP
				// change thereafter, so the character is healed, plays on, and is never recognised
				// as dying again, while the card's only control goes on offering "Choose fate".
				// Choosing one is still the ordinary way out, which is why this sits BESIDE that
				// button rather than replacing it, and only in edit mode — the same terms as the
				// Post-Death route below, and for the same reason: whoever is holding the wrench has
				// already said they are changing the sheet.
				clearFate: isFatePending && !!snapshot.editMode,
				// Hard to Kill's 7-9 trade, still open once the window that rolled it has gone (closed, or the GM's
				// fallback window): "mark a debility of your choice to regain 1 HP" (p.114). The debilities still
				// unmarked, each a button; latched by the 7-9 (HARD_TO_KILL_TRADE_FLAG) and spent by the trade. A
				// move's mark, so Auspicious Birth's circle may stand in (debilityMarkChoices).
				hardToKillTrade: this.isEditable && this._hardToKillTradeIsOpen(this._stonetopCharacter, state)
					? (this._stonetopCharacter.debilityMarkChoices ?? []).filter(d => !d.marked) : null,
				// The way to the Post-Death tab for a table who resolved the Door in conversation.
				// That tab is opt-in (showPostDeath), and until this control existed the only thing
				// that ever opted in was REMOVING an insert — so the "Choose Your Fate" picker, whose
				// own hint text advertises it for exactly this case, could not be reached by a
				// character who had never worn one. Offered in edit mode, where whoever is holding
				// the wrench has already said they're changing the sheet, and only while the tab
				// isn't already there.
				openPostDeath: !!snapshot.editMode && !snapshot.showPostDeath,
			};
		}

		// Recover (special move): expend 1 use of supplies, regain HP equal to
		// 4+Prosperity. The benefit is locked after use until the character takes
		// damage again (cleared by the preUpdateActor hook in stonetop.js).
		//
		// The same move tends a debility (Book I p.78, p.247), which neither the lock nor full HP nor
		// supplies stand in the way of, and heals followers who are hurt (p.240, p.473), so the card opens
		// for either even when this character's own HP can't be recovered. `hurtFollowers` counts the
		// follower bodies below max (follower-rest.js#hurtFollowerBodies).
		_buildRecoverData(snapshot, { hurtFollowers = 0, followerFoodHeld = 0 } = {}) {
			const locked      = !!this.actor.getFlag(STONETOP_SCOPE, "recover.spent");
			// Only what may actually pay for a Recover is counted: a pack full of provisions is
			// not an answer to "can you Recover?" (supply-cost.js, Book I p.89), and counting it
			// here would light the button and then have the dialog refuse it. Nor is a supplies
			// row nobody marked, or uses past the row's current size (StonetopCharacter#supplyPurses).
			// The size is the snapshot's own uses per ◆, so a render does not read the steading again.
			const suppliesLeft = this._stonetopCharacter.supplyPurses(SUPPLY_PURPOSE.RECOVER, {
				usesPerSupply: snapshot.inventory?.outfit?.usesPerSupply,
			}).total;
			const healAmount  = _recoverHealBase(snapshot);
			const hp          = snapshot.vitals.hp;
			const atFullHp    = hp.value >= hp.max;
			// A Ghost or a Revenant: "You gain no benefit from ... Recover." First, because nothing
			// else on the card could change that.
			const unliving    = isUnliving(this.actor);
			// The dying, a fate still to choose, or out of play (audit ROAD-6): _recoverBarHint.
			const dyingHint   = this._recoverBarHint();

			const able        = !unliving && !dyingHint;
			// Their followers are not Unliving, and Recover on their own (p.240, p.473): the card stays open for
			// them, follower-only (the user's ruling, 2026-10-27). The dying still can't see to anyone.
			const followersAble = !dyingHint;
			// "Or someone else must expend a use on their behalf" (p.246): with nothing of their own, another
			// character's supplies can still pay. Only asked when it could matter, and asked as the Recover
			// window asks it (supply-payer.js#supplyPayersFor: in play, and someone here can answer for them),
			// so the card never lights for a payer the window then leaves out.
			const wantsUses   = (!unliving && !locked && !atFullHp) || hurtFollowers > 0;
			const othersPay   = followersAble && (able || hurtFollowers > 0) && suppliesLeft <= 0 && wantsUses
				&& supplyPayersFor(this.actor, SUPPLY_PURPOSE.RECOVER).length > 0;
			const canPay      = suppliesLeft > 0 || othersPay;
			const canRecover  = able && !locked && canPay && !atFullHp;
			const canTend     = able && (snapshot.debilities ?? []).some(d => d.active);
			// Followers pay for their Recover from their own food first (Book I p.472-473, audit ROAD-3).
			const followersCanRecover = followersAble && hurtFollowers > 0 && (canPay || followerFoodHeld > 0);

			let hint = null;
			if (unliving)               hint = { icon: "fa-ghost",               text: game.i18n.localize(`stonetop.specialMoves.recover.${followersCanRecover ? "unlivingFollowersHint" : "unlivingHint"}`) };
			else if (dyingHint)         hint = dyingHint;
			else if (locked)            hint = { icon: "fa-lock",                text: game.i18n.localize("stonetop.specialMoves.recover.lockedHint") };
			else if (!canPay)           hint = { icon: "fa-triangle-exclamation", text: game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint") };
			else if (atFullHp)          hint = { icon: "fa-heart",               text: game.i18n.localize("stonetop.specialMoves.recover.fullHpHint") };

			return {
				locked,
				suppliesLeft,
				healAmount,
				atFullHp,
				hint,
				canRecover,
				canTend,
				followersCanRecover,
				// The card's button: anything at all this move can do for them now.
				canOpen: canRecover || canTend || followersCanRecover,
			};
		}

		// Book I p.240: a PC out of the action at 0 HP "can't save themselves"; p.245: whoever tends a
		// dying PC is Aiding their Death's Door roll. So while the 0-HP move is still to face, the
		// character's OWN Recover and Convalesce are locked with this hint (null when not dying).
		// Somebody else's healing move (receiveHealing) is theirs to give and stays open.
		_dyingHint() {
			const char = this._stonetopCharacter;
			if (!char?.canFaceDeathsDoor) return null;
			return {
				icon: "fa-skull",
				text: format("stonetop.specialMoves.dyingHint", { move: char.zeroHpMove?.name ?? "Death's Door" }),
			};
		}

		// The press-time refusal for the same lock: warns with the hint and answers true while dying.
		_refuseIfDying() {
			const dying = this._dyingHint();
			if (dying) ui.notifications?.warn(dying.text);
			return !!dying;
		}

		// Recover (HP, a debility or a wound tended) refuses more than the dying (audit ROAD-6): a character
		// whose Death's Door fate is pending ("your time has come", Book I p.244) or who is out of play (dead,
		// p.245) has nothing to Recover. Null when Recover may go ahead; the hint says why otherwise.
		_recoverBarHint() {
			const dying = this._dyingHint();
			if (dying) return dying;
			const gone = recoverOutOfPlayReason(this.actor);
			return gone ? { icon: "fa-skull", text: gone } : null;
		}

		// The press-time refusal for Recover's bar: warns with the hint and answers true when barred.
		_refuseRecover() {
			const barred = this._recoverBarHint();
			if (barred) ui.notifications?.warn(barred.text);
			return !!barred;
		}

		// Convalesce (homefront move): rest a few days in safety and comfort to
		// recover ALL HP and clear ALL debilities. Unlike Recover there's no supply
		// cost and no once-per-damage lock — it's a downtime move, available whenever
		// there's something to restore (HP below max or any debility marked).
		// `hurtFollowers`: follower bodies below max, who rest back to full alongside them (Book I p.240).
		_buildConvalesceData(snapshot, { hurtFollowers = 0 } = {}) {
			const hp               = snapshot.vitals.hp;
			const atFullHp         = hp.value >= hp.max;
			const activeDebilities = (snapshot.debilities ?? []).filter(d => d.active);
			const hasDebility      = activeDebilities.length > 0;
			// Convalesce also heals wounds that can heal, and is where a permanent injury gets its
			// Make-a-Plan note, so it's available when either is outstanding, even at full HP with no
			// debilities. A permanent injury that already HAS a plan (a goal or tick boxes) is
			// settled: it no longer keeps the card live, or every survivor of Death's Door's 10+
			// would carry a Convalesce that never locks.
			const openWounds       = (snapshot.wounds ?? []).filter(_woundKeepsConvalesceOpen);
			// And a marked background track it clears (Auspicious Birth's circle), which stands in
			// for a debility, so it is often the only thing marked.
			const markedTracks     = snapshotTracksClearedBy(snapshot, CLEARS_ON.CONVALESCE).filter(t => t.marked);
			// A Ghost or a Revenant: "You gain no benefit from ... Convalesce", HP, debilities and wounds alike.
			// The followers who rest with them still do (the user's ruling, 2026-10-27): follower-only.
			const unliving         = isUnliving(this.actor);
			const dyingHint        = this._dyingHint();
			const canConvalesce    = !dyingHint && (unliving
				? hurtFollowers > 0
				: (!atFullHp || hasDebility || openWounds.length > 0 || markedTracks.length > 0 || hurtFollowers > 0));
			let hint = null;
			if (unliving)            hint = { icon: "fa-ghost", text: game.i18n.localize(`stonetop.specialMoves.convalesce.${canConvalesce ? "unlivingFollowersHint" : "unlivingHint"}`) };
			else if (dyingHint)      hint = dyingHint;
			else if (!canConvalesce) hint = { icon: "fa-heart", text: game.i18n.localize("stonetop.specialMoves.convalesce.nothingHint") };
			return {
				atFullHp,
				hasDebility,
				activeDebilities,
				canConvalesce,
				hint,
			};
		}

		// Tending a wound IS Recover: a Ghost or Revenant gains nothing from it, and the dying can't
		// save themselves (the same lock as the Recover card, _dyingHint).
		_canTendWounds(editable) {
			return !!editable && !isUnliving(this.actor) && !this._recoverBarHint();
		}

		// Shape the wound snapshot for the sheet block: split the active list from healed
		// "scars", and precompute each row's glyph/label. `show` keeps the whole block out
		// of the DOM when there's nothing to show and no way to add.
		_buildWoundsView(wounds = [], editable = false) {
			const isGM = game.user.isGM;
			const decorate = (w) => {
				// The inline chip shows only the wound text; its detail (Death's Door mark /
				// requirement / plan / lasting tag) is the hover, headed by the wound's name with a
				// line per detail (user's call: one run-on line joined by bullets was hard to read).
				// The skull before the text is aria-hidden with no tooltip of its own (one would hide
				// this one on hover), so the hover says what it marks. No detail, no hover: the name
				// alone is already on the line.
				const details = woundDetails(w);
				const tooltipHtml = details.length
					? `<span class="stonetop-titled-tip-name">${_esc(w.text || "Unnamed wound")}</span>${woundDetailsHtml(details, "stonetop-titled-tip-text")}`
					: "";
				const status = woundShownStatus(w);
				return {
					id: w.id,
					text: w.text,
					status,
					isDeathsDoor: w.origin === "deaths-door",
					statusLabel: WOUND_STATUS_LABEL[status],
					glyph: WOUND_STATUS_GLYPH[status],
					canOpen: editable,
					tooltipHtml,
				};
			};
			const visible = wounds ?? [];
			const active = visible.filter(w => !w.healed).map(decorate);
			const scars  = visible.filter(w =>  w.healed).map(decorate);
			return {
				canEdit: editable,
				isGM,
				active,
				scars,
				scarCount: scars.length,
				// The wounds block only renders when there's a wound to show; the
				// "add wound" affordance lives by the HP label (gated by canEdit),
				// so an editable-but-woundless sheet shows no block under the vitals.
				show: active.length > 0 || scars.length > 0,
			};
		}

		/** Opening a card's editor queues its name input to grab focus on the next
		 *  render (see activateListeners). Opening a crew collapsible's editor (or the
		 *  whole Followers tab) also expands that <details> so the controls being
		 *  edited are visible. This expansion is in-memory only (for the current
		 *  render); it is NOT persisted, so entering edit mode never overwrites the
		 *  user's saved collapse preference — only an explicit <details> toggle does. */
		_onSectionEditOpened(section) {
			section ??= "";
			const m = /^follower-card:([^:]*):(.*)$/.exec(section);
			if (m) this._pendingFollowerFocus = `follower-name:${m[1]}:${m[2]}`;
			this._openCrewSections ??= new Set();
			if (section === "followers") this._openCrewSections.add("inventory").add("roster").add("groupFight");
			else if (/^follower-individuals:crew:/.test(section)) this._openCrewSections.add("roster");
		}

		// `crewDef` is the Crew insert the crew card is drawn from (StonetopCharacter#crewSource): the
		// Marshal's own, or the one a learned Crew borrows. Null draws no crew card, whatever is
		// stored, so a Crew switched off hides it and its flags wait for it to come back.
		// `companionDef` is the Animal Companion insert the companion card is drawn from
		// (StonetopCharacter#companionSource), the same way: null draws no card. The card also asks
		// that Animal Companion is held (the panel rule), so a companion whose move has gone keeps its
		// flags for the move's return.
		// `prosperity` is the snapshot's (OutfitSnapshot#prosperity), null when it can't be read, which
		// leaves the crew gear's "x piercing" literal.
		// `learned` is getData's per-render Set of learned move names (_learnedMoveNames); a caller
		// outside a render passes none, and each rule asks ownsLearnedMoveNamed for itself.
		_buildFollowersData(playbookDoc, prosperity = null, crewStats = { memberHp: 6, armor: 0, damageDie: "d6", rollMod: 1 }, companionBonuses = { hp: 0, armor: 0, traitPicks: 0 }, crewDef = playbookDoc?.crew ?? null, companionDef = playbookDoc?.animalCompanion ?? null, learned = null) {
			const ownsLearned = learned ? name => learned.has(name) : name => ownsLearnedMoveNamed(this.actor, name);
			const sf = resolvedFlags(this.actor);
			// A ◇ of supplies, for the crew's grid and the pips under a follower's ticked supplies line. Read once: it reads the steading.
			let usesPerSupply = 4;
			try { usesPerSupply = this._stonetopCharacter.getUsesPerSupply() || 4; } catch { /* a character with no steading reader: the book's 4 */ }
			// Members on their own on the scene their group is on leave its Group Fight counts, as they leave the
			// fight's (group-member-rows.js#groupsApartHere, Book I p.416). The signature lets a token placed or
			// removed redraw the sheet only when it changes these (onTokenGroupMember).
			const apartHere = groupsApartHere(this.actor);
			const fightTally = (card, standing, size) => withoutMembersApart({ standing, size }, sf, card, apartHere.get(`${card.ftype}:${card.slug}`));
			// Which collapsible crew sections are expanded. Seeded from the persisted
			// per-actor setting in the constructor (so it survives a sheet reopen);
			// the ??= is just a defensive fallback.
			this._openCrewSections ??= new Set();
			// Per-member HP / armor derive from the Marshal's crew bonuses, but a
			// hand-edited override (crew.details.hpMax / .armor — the same flags the
			// shared stat-override layer reads) wins, so the player can adjust the
			// crew as it grows (Updating followers, p.480).
			const _crewOverride = (field) => _intOverrideOrNull(sf.crew?.details?.[field]);
			const crewMaxHp = crewMemberHpMax(sf, crewStats);
			// Stash the per-member HP max for the roster handlers. It is also the whole
			// abstracted group-fight pool (ONE member's HP, whatever the crew's size), so
			// it is the ceiling clampStoredGroupHp pulls a stored pool back under.
			this._crewMemberHpMax = crewMaxHp;
			// Armor: a hand-set override wins; otherwise it is DERIVED in the crew block below from
			// the carried kit (thick hides, shield) on top of the playbook's base.
			const crewArmorOverride = _crewOverride("armor");
			const crewDamageDie = crewStats.damageDie ?? "d6";
			const crewRollMod = crewStats.rollMod ?? 1;
			// Edit state for follower cards. One card-level pencil (top-right of the
			// card) makes the whole body — name, stats, moves, notes, gear — editable
			// at once; it is on when the whole Followers tab is in edit mode (global
			// wrench or the tab's pencil) or that card's own pencil has been opened,
			// tracked as `follower-card:<ftype>:<slug>` in the section-editing mixin.
			// The crew's Roster keeps its own separate pencil (`follower-individuals:…`).
			const followersEditing = this.isSectionEditable("followers");
			const cardEditing = (ftype, slug) =>
				followersEditing || this._editingSections.has(`follower-card:${ftype}:${slug}`);
			const withSectionEdits = (card) => {
				if (!card) return card;
				const { ftype, slug } = card;
				const cardOn = cardEditing(ftype, slug);
				card.edit = {
					card:  cardOn,
					name:  cardOn,
					stats: cardOn,
					moves: cardOn,
					notes: cardOn,
					gear:  cardOn,
					// Roster: governed by its own pencil (or the whole-tab edit), not the card button.
					individuals: followersEditing || this._editingSections.has(`follower-individuals:${ftype}:${slug}`),
				};
				// A face is never behind the card's pencil. It is chosen from a gallery rather
				// than typed, so no stray keystroke can disturb it, and it stays as editable
				// while READING the card as the sheet's own header portrait is while reading
				// the sheet (utils/actor-portrait-picker.js, openActorPortraitFromSheet).
				//
				// What the pencil changes is only what a TAP means, the same split every other
				// portrait in the system makes: with the pencil open — the mode you are in to
				// change things — a tap goes straight to the gallery; reading the card, it
				// ENLARGES the picture instead, because most taps on a face are someone wanting
				// to see it. The window that opens carries "Edit Photo" and "Frame Face" of its
				// own (see _onFollowerPortraitView), so nothing is out of reach either way.
				//
				// A follower with no face yet has nothing to enlarge, so their tap opens the
				// gallery in both modes: an avatar that does nothing when clicked is exactly
				// the state someone most needs it from.
				const canWritePortrait = this.isEditable;
				card.portraitEditable = canWritePortrait && (cardOn || !card.img);
				card.portraitViewable = !!card.img && !card.portraitEditable;
				// The crop pip, drawn in BOTH modes on the terms the header's pips use: real art
				// to frame, and a viewer who may write it. Framing is not an edit-mode act — it
				// is a reading choice about a picture that already exists.
				card.portraitFrameable = canWritePortrait && !!card.img;
				// Its neighbour, for the TOKEN — the same pair, in the same order, a sheet header
				// carries. A follower has a token to make once they exist as an Actor, which is
				// normally the moment they were added (ensureFollowerActors below). Never offered
				// where clicking it would have to CREATE that actor: a card whose actor has been
				// deliberately deleted keeps its stale link and is left alone, and a 20px pip is
				// not the place to quietly overrule that.
				card.portraitTokenizable = card.portraitFrameable && canOpenTokenizer(followerActorFromLink(card));
				// One class drives the cursor and the hover ring for both jobs; the handler
				// decides which by mode. A card with no portrait that nobody may change does
				// nothing, so it gets neither.
				card.portraitInteractive = card.portraitEditable || card.portraitViewable;
				return card;
			};
			// The stat-block editor lets the player override Damage / Instinct / Cost with
			// free text, stored on the same per-follower detail flags as moves/notes (see
			// followerDetailPath). An empty override keeps the rules-derived default; a set
			// Damage override also re-derives its rollable die + parenthetical form.
			// Instinct / Cost are skipped for types that store them structurally (animal
			// companion / crew): those edit the type-root value directly so it can be
			// cleared, instead of layering an override that an empty value can't unset.
			const detailFlagsFor = (ftype, slug) => {
				const base = _followerDetailBase(ftype, slug);
				return base ? (foundry.utils.getProperty(sf, base) ?? {}) : {};
			};
			const withStatOverrides = (card) => {
				if (!card) return card;
				const d = detailFlagsFor(card.ftype, card.slug);
				const has = (v) => v != null && String(v).trim() !== "";
				if (!_followerStructuralPath(card.ftype, "instinct") && has(d.instinct)) card.instinct = d.instinct;
				if (!_followerStructuralPath(card.ftype, "cost")     && has(d.cost))     card.cost     = d.cost;
				if (has(d.damage)) {
					card.damage = String(d.damage).trim();
					const parsed = _parseFollowerDamage(card.damage);
					card.damageForm = parsed.damageForm;
					// Keep the rules-derived rollable die if the override has no die of
					// its own (e.g. a free-text "special"), so the damage roll button —
					// and the crew Group Fight roll — never goes empty.
					if (parsed.damageRoll) card.damageRoll = parsed.damageRoll;
				}
				// Hand-edited Armor / Max HP overrides (Updating followers, p.480: a
				// follower can grow more resilient or better armored). The crew also
				// re-derives crewMaxHp / crewArmor from the same flags up top so its
				// roster + group-fight pool stay in step; here we just apply to the
				// card so every type's stat block + HP box reflect the override.
				if (has(d.armor)) {
					const a = _intOverrideOrNull(d.armor);
					if (a !== null) card.armor = a;
				}
				if (has(d.hpMax)) {
					const m = followerHpMaxOverride(d);
					if (m !== null) {
						card.hpMax = m;
						if (typeof card.hpCurrent === "number") card.hpCurrent = Math.min(card.hpCurrent, m);
						// Crew shows its per-member HP in the static octagon slot.
						if (card.hpStaticValue != null) card.hpStaticValue = m;
					}
				}
				// The `armor` field can be a placeholder ("—") or, on legacy/converted
				// data, a book-format string ("2 (0 vs. iron)") — fine for the read-only
				// value span, but it must never reach the <input type="number">. Give the
				// number input its own always-numeric value.
				card.armorInput = parseFollowerArmor(card.armor);
				// Optional free-text "where their armor comes from" note (leather, shield,
				// hides…). Purely descriptive — never feeds the numeric armor value.
				card.armorSource = has(d.armorSource) ? String(d.armorSource).trim() : "";
				return card;
			};
			// A group's fighting-in-numbers readouts (the crew, a custom warband). The inputs are
			// recorded where each roster is built, but the readouts wait for finalize, after
			// withStatOverrides: built beside the roster they rolled the rules die, so a crew whose
			// Damage was hand-edited to d8 offered a "d6+5" button until a count was typed.
			const groupFightInputs = new WeakMap();
			const withGroupFight = (card) => {
				const input = card && groupFightInputs.get(card);
				if (input) Object.assign(card, groupFightCardSummaries({ ...input, damageRoll: card.damageRoll }));
				return card;
			};

			// -- Animal Companion (Ranger) ------------------------------
			let animalCompanion = null;
			const acSlug = sf.animalCompanion?.type;
			// Which companion, its options and its stats (the type's line, each held option's effects,
			// Beast of Legend's bonuses): follower-roster.js, the reading the camp and the expedition share.
			const acBase = companionBase(this.actor, sf, companionDef, companionBonuses);
			if (acBase) {
				const { typeData, traits, stats } = acBase;
				// The type's mandatory trait (Bird/Critter "tiny", etc.) is auto-included
				// and free; it's stat-neutral, so it doesn't affect derived stats, but it
				// must still show as a locked chip and never count toward the pick budget.
				const mandatoryTrait = typeData?.mandatoryTrait ?? null;
				const displayTraits  = (mandatoryTrait && !traits.includes(mandatoryTrait))
					? [mandatoryTrait, ...traits] : traits;
				const kind = sf.animalCompanion?.kind ?? "";
				const typeLabel = typeData?.label ?? acSlug;
				const loyaltyVal = sf.animalCompanion?.loyalty ?? 0;
				const hpMax = acBase.hpMax;
				const acArmor = stats?.armor ?? "—";
				const hpRaw = sf.animalCompanion?.hpCurrent;
				const showTraitHover = getHoverDescriptionSetting("hoverDescriptionsTraits");
				const acName = sf.animalCompanion?.name ?? "";
				const acPronoun = sf.animalCompanion?.pronoun ?? "";
				// Base trait allowance + Magnificent Specimen's "+2 options" per learned copy, and
				// what of it is still unpicked (the card's cue, and the picker's "Pick N more").
				const pickCount   = companionTraitAllowance(typeData) + (companionBonuses.traitPicks ?? 0);
				const extraCount  = companionPaidTraits(typeData, traits).length;
				const unpicked    = typeData ? Math.max(0, pickCount - extraCount) : 0;
				// Edit mode: the type's trait list as a pick-up-to-pickCount picker
				// (the rulebook's animal-companion build). Traits drive HP / armor /
				// damage via companionStats, so toggling one re-derives the card's
				// stats. Only built when editing; view mode shows the trait chips.
				let acTraitChoices = null;
				if (cardEditing("animal-companion", "")) {
					const acTypeTraits = typeData?.traits ?? [];
					const selectedSet  = new Set(traits);
					const atLimit      = pickCount > 0 && extraCount >= pickCount;
					// An option the type no longer lists (the Brute's old "cautious") that this
					// companion took: offered ticked, so it is kept until unticked, and gone then.
					const legacy       = (typeData?.legacyTraits ?? []).filter(t => selectedSet.has(t) && !acTypeTraits.includes(t));
					// The insert's blank write-in trait: a selected trait that isn't one of
					// the type's listed options (nor the mandatory one). Surfaced as an
					// editable field so it survives — and stays editable — after creation.
					const customTrait  = [...selectedSet].find(t => t !== mandatoryTrait && !acTypeTraits.includes(t) && !legacy.includes(t)) ?? "";
					if (acTypeTraits.length) acTraitChoices = {
						limit:   pickCount,
						remaining: unpicked,
						customTrait,
						customTraitDisabled: !customTrait && atLimit,
						options: [...acTypeTraits, ...legacy].map(value => {
							const isMandatory = value === mandatoryTrait;
							const selected    = isMandatory || selectedSet.has(value);
							return { value, selected, mandatory: isMandatory, disabled: isMandatory || (!selected && atLimit) };
						}),
					};
				}
				animalCompanion = {
					...FOLLOWER_FTYPE_DEFAULTS["animal-companion"],
					slug:         "",
					name:         acName,
					pronoun:      acPronoun,
					pronounEditable: true,
					typeLabel:    kind ? `${_titleCase(kind)} (${String(typeLabel).toLowerCase()})` : String(typeLabel),
					// Its options, then its conditions (Loyal to the End's "injured", companion-bond.js):
					// a condition is a tag with its own remove button, apart from the options it was built with.
					// Only the tag options: a stat option ("+4 HP", "Damage is messy, 1 piercing") is in the
					// HP / armor / damage line already, and is no tag for Order Followers' +1 (animal-companion.js).
					tags:         [
						...companionTagOptions(typeData, displayTraits).map(label => ({ label, tooltip: showTraitHover ? _animalCompanionTraitTooltip(label) : null })),
						...companionConditions(sf).map(label => ({
							label, cls: "stonetop-follower-tag--condition", removable: true,
							removeLabel: game.i18n.format("stonetop.character.followers.companion.removeCondition", { tag: label }),
						})),
					],
					traitChoices: acTraitChoices,
					// Options the allowance still owes (a Magnificent Specimen taken since the build).
					traitsNote:   unpicked ? `${countOf(unpicked, "option")} unpicked` : null,
					hpSlug:       "",
					hpMax,
					hpCurrent:    _clampHp(hpRaw, hpMax),
					armor:        acArmor,
					// The derived line carries the options' +N, die, tags and piercing, so the card,
					// the NPC that copies it (follower-actors.js) and the fight (printedBlow) agree.
					damage:       stats?.damage || "—",
					..._parseFollowerDamage(stats?.damage),
					// "attacks with its hand": the type's own form, not every tag an option added.
					...(stats?.damageForm ? { damageForm: stats.damageForm } : {}),
					damageKind:   kind || String(typeLabel).toLowerCase(),
					damageName:   acName,
					damagePronoun: acPronoun,
					instinct:     sf.animalCompanion?.instinct ?? "",
					cost:         sf.animalCompanion?.cost     ?? "",
					loyalty:      _makeLoyaltyPips(loyaltyVal),
					loyaltySlug:  "",
					..._followerExtras(sf.animalCompanion?.details),
					// Beast of Legend's "They are exceptional" pick, and only that (the crew's
					// shape): a stored animalCompanion.details.exceptional is not read.
					exceptional:  companionIsExceptional(this.actor),
					// Beast of Legend's "They develop some unique ability or trait" (Book I p.131) picked and
					// not yet written on the card: the "needs your input" cue (follower-masters.js).
					uniqueTraitOwed: companionUniqueTraitOwed(this.actor, sf.animalCompanion?.details),
				};
				// Beast-Bonded's marked actions, listed read-only while that background is the one taken
				// (the marks are made on the Details tab); "Lend it your strength" marked is a button
				// (companion-bond.js). Offered at full HP too, with a note that the HP would be wasted.
				const bondBackground = (playbookDoc?.backgrounds ?? []).find(b => b.slug === sf.background?.selected) ?? null;
				const bondActions = beastBondActions(bondBackground, sf.background?.markedActions);
				if (bondActions) {
					animalCompanion.bond = {
						actions: bondActions,
						canLend: this.isEditable && bondActions.some(a => a.lend),
						atFull:  animalCompanion.hpCurrent >= hpMax,
					};
				}
			}

			// -- Crew (Marshal) -----------------------------------------
			let crew = null;
			if (crewDef && crewExists(sf.crew)) {
				const loyaltyVal      = sf.crew?.loyalty ?? 0;
				const gearFlags       = sf.crew?.gear ?? {};
				// The Crew insert's Inventory (packs/src .../the-marshal.json `crew.inventory`).
				const inventoryDef    = crewDef.inventory ?? [];
				// The crew's armor, from the kit they carry (the insert's "Armor: Starts at 0").
				const crewArmor       = crewArmorOverride ?? crewGearArmor(inventoryDef, gearFlags, crewStats.armor ?? 0);
				// Supplies: one set per crew member, each set being one ◇ of supplies. A ◇ holds
				// "4 uses, but you add Stonetop's current Prosperity to that" (p.88) — the same
				// arithmetic the small-item allotment uses (p.306). Two separate rules that happen to
				// agree, so keep both citations: errata to either one stops them agreeing. The
				// steading's Mill is where they already part: it adds 1 use to each ◇ of supplies, and
				// nothing to the small items (StonetopCharacter#getUsesPerSupply, 4+0 unread).
				const pipsPerSet      = usesPerSupply;
				const suppliesRaw     = sf.crew?.supplies;
				// A short (or absent) stored array just reads as unfilled sets — every lookup below
				// defaults to 0 — so it never needs padding out to the roster's length here.
				const suppliesArr     = Array.isArray(suppliesRaw) ? suppliesRaw : [];
				// Same piercing substitution used for outfit items on the character sheet.
				// Crew gear labels use plain "x piercing"; outfit item notes use "x <em>piercing</em>".
				const applyPiercing   = (label) => {
					if (!label?.includes('x piercing')) return label;
					if (prosperity === null) return label;
					const html      = label.includes('x <em>piercing</em>');
					const token     = html ? 'x <em>piercing</em>' : 'x piercing';
					const removalRe = html ? /(, )?x <em>piercing<\/em>(, )?/ : /(, )?x piercing(, )?/;
					if (prosperity <= -1) return label.replace(token, html ? '<em>crude</em>' : 'crude');
					if (prosperity === 0)  return label.replace(removalRe, (_, pre, post) => post ? (pre ?? '') : '').trim();
					const val = Math.min(prosperity, 2);
					return label.replace(token, html ? `${val} <em>piercing</em>` : `${val} piercing`);
				};
				// Whether the Roster's own pencil is open, computed here rather than read off
				// card.edit.individuals: withSectionEdits runs on the finished card, and the rows
				// inside it are built first. Same expression, one source — see withSectionEdits.
				const crewRosterEditing = followersEditing || this._editingSections.has("follower-individuals:crew:");
				const crewIndividuals = (sf.crew?.individuals ?? []).map((ind, idx) => {
					const indHpRaw = (sf.crew?.individualsHp ?? {})[idx];
					return {
						...ind, index: idx, hpMax: crewMaxHp, hpCurrent: _clampHp(indHpRaw, crewMaxHp),
						// A named individual keeps their face on their own row, beside their name
						// and traits (see roster-portraits.js), so it rides the splice when the
						// crew shrinks instead of needing the index re-key individualsHp does.
						...rosterAvatarContext(ind, { name: ind?.name, canWrite: this.isEditable, rosterEditing: crewRosterEditing }),
					};
				});
				// Roster: the crew is "a half-dozen strong by default" (Crew insert,
				// p.144). Named individuals are the members who've "stood out"; the
				// rest are tracked as anonymous members. Every member has their own
				// current HP against the one shared max (NPCs & Followers, p.470/472).
				const crewNamedCount = crewIndividuals.length;
				const crewSize       = effectiveCrewSize(sf.crew?.size, crewNamedCount);
				const crewAnonCount  = Math.max(0, crewSize - crewNamedCount);
				const crewMemberHp   = Array.isArray(sf.crew?.memberHp) ? sf.crew.memberHp : [];
				// An anonymous member has no row of their own to hang a face on, so their portrait
				// is its own array slot, parallel to memberHp and moved with it.
				const crewMemberImg  = Array.isArray(sf.crew?.memberPortrait) ? sf.crew.memberPortrait : [];
				const crewAnonMembers = this._anonRosterMembers(crewAnonCount, {
					hp: crewMemberHp, img: crewMemberImg, hpMax: crewMaxHp,
					editing: crewRosterEditing,
					labelFor: (i) => crewAnonMemberLabel(crewNamedCount, i),
				});
				const crewAliveCount = crewIndividuals.filter(m => m.hpCurrent > 0).length
				                     + crewAnonMembers.filter(m => m.hpCurrent > 0).length;
				const crewFight = fightTally({ ftype: "crew", slug: "" }, crewAliveCount, crewSize);
				// Abstracted "treat the whole group as one combatant" pool, tracked
				// independently of per-member HP (Followers in Fights, p.409/473).
				//
				// ONE MEMBER'S HP, not the roster's total. "Each group deals damage and has
				// HP/armor as per a single individual member" — the pool is small on purpose,
				// because damage to it is read as CASUALTIES rather than as wounds: losing half
				// of it puts half the crew out of the action, and emptying it routs them. A
				// size x HP pool (what this used to be) is the un-abstracted total the roster
				// below already tracks member by member, so as an "abstraction" it made the
				// crew roughly `size` times harder to break than the rule it was named after.
				const crewGroupHpMax     = crewMaxHp;
				const crewGroupHpRaw     = Number(sf.crew?.groupHp);
				const crewGroupHpCurrent = _clampHp(crewGroupHpRaw, crewGroupHpMax);
				// Readiness held when the crew Defends (common pool, p.473). A shield in
				// the crew's kit raises the cap from 3 to 4 (+1 Readiness on a 7+ Defend,
				// p.216); the shield is "equipped" when all its load pips are filled.
				const crewReadiness  = Math.max(0, Number(sf.crew?.readiness) || 0);
				// A non-number gear flag is already the "fully equipped" boolean; a
				// number is filled load pips and counts as equipped once it meets weight
				// (crewBearsShield, the same rule the crew's armor and its Defend read).
				const crewHasShield  = crewBearsShield(inventoryDef, gearFlags);
				// "Shield Wall" (Marshal) upgrades the shield's Readiness bonus from +1 to
				// +2, so a crew with shields can hold up to 5 WHILE FORMED in the wall (fight/shield-wall.js),
				// not merely because the move is learned. A RULE, so it asks for the move LEARNED (an
				// un-learned Shield Wall stays on the sheet and changes nothing), as orderFollower's own
				// Shield Wall offer already does.
				const crewHasShieldWall = ownsLearned(SHIELD_WALL_MOVE) && formedInShieldWall(sf);
				const crewReadinessPips = readinessPips(crewReadiness, crewReadinessCap({ hasShield: crewHasShield, formed: crewHasShieldWall }));
				// Crew shares the common card body but supplies its own gear (the
				// inventory section below), so spread the shared extras then override
				// `gear`. Details live under crew.details so they don't collide with the
				// inventory pip map stored at crew.gear (see _followerDetailBase).
				const crewExtras = _followerExtras(sf.crew?.details);
				// Playbook-defined tag / instinct / cost options (the lists printed on
				// the Crew sheet), surfaced as pickers in edit mode. Tags store the raw
				// option string (one auto tag from the chosen background is locked on);
				// instinct/cost store the glyph-normalized text, matching onboarding.
				// Only the edit-mode pickers consume these, and each entry runs the
				// glyph normalizer, so skip the whole build outside edit mode.
				// The background-granted "auto" tag is DERIVED from the active background,
				// never baked into crew.tags — so changing background swaps it cleanly
				// instead of leaving the old one stranded in storage. crew.tags holds
				// only the player's chosen tags.
				// The Marshal's alone: a borrowed crew gets none (crewBackgroundTag).
				const crewBgTag = crewBackgroundTag(playbookDoc, crewDef, sf.background?.selected);
				const crewChosenTags = (sf.crew.tags ?? []).filter(t => t !== crewBgTag);
				let crewTagOptions = null, crewInstinctOptions = null, crewCostOptions = null;
				let crewTagLimit = 2;
				// Write-in values (the Crew insert's blank rows): a tag / instinct / cost the
				// player typed rather than picked from the list. Surfaced as editable fields.
				let crewTagCustom = "", crewTagCustomDisabled = false, crewInstinctCustom = "", crewCostCustom = "";
				let crewTagCustoms = [];
				if (cardEditing("crew", "")) {
					const crewOpts     = crewDef;
					// Base allowance (playbook data) + extra tags unlocked by Veteran Crew's
					// "Select 2 new tags" picks (tagBonus, from the marked-move bonuses).
					crewTagLimit       = crewSetupLimit(crewOpts, crewStats.tagBonus);
					const crewTagSet   = new Set(sf.crew.tags ?? []);
					const crewTagsAtLimit = [...crewTagSet].filter(t => t !== crewBgTag).length >= crewTagLimit;
					crewTagOptions = (crewOpts.availableTags ?? []).map(tag => {
						const isAuto     = tag === crewBgTag;
						const isSelected = isAuto || crewTagSet.has(tag);
						return { value: tag, label: normalizePlaybookGlyphs(tag), isAuto, isSelected, disabled: isAuto || (!isSelected && crewTagsAtLimit) };
					});
					crewInstinctOptions = (crewOpts.instincts ?? []).map(v => {
						const value = normalizePlaybookGlyphs(v);
						return { value, selected: (sf.crew.instinct ?? "") === value };
					});
					crewCostOptions = (crewOpts.costs ?? []).map(v => {
						const value = normalizePlaybookGlyphs(v);
						return { value, selected: (sf.crew.cost ?? "") === value };
					});
					const knownTags = new Set(crewOpts.availableTags ?? []);
					crewTagCustom = [...crewTagSet].find(t => t !== crewBgTag && !knownTags.has(t)) ?? "";
					crewTagCustomDisabled = !crewTagCustom && crewTagsAtLimit;
					// The insert's three blank tag lines (p.144), one box each; a crew from the one-box
					// card fills the first (crew-write-ins.js).
					crewTagCustoms = crewWriteInTagBoxes(sf.crew.tags, crewOpts, crewBgTag, crewTagLimit);
					crewInstinctCustom =crewInstinctOptions.some(o => o.selected) ? "" : (sf.crew.instinct ?? "");
					crewCostCustom     = crewCostOptions.some(o => o.selected)     ? "" : (sf.crew.cost ?? "");
				}
				crew = {
					...FOLLOWER_FTYPE_DEFAULTS["crew"],
					slug:      "",
					name:      sf.crew.name     ?? "",
					typeLabel: "group follower",
					// The crew is a group follower (p.144: "group" leads its tag line, before the
					// background's tag and the picks), so the chip the edit hint promises is drawn.
					tags:      ["group", ...(crewBgTag ? [crewBgTag] : []), ...crewChosenTags.filter(t => String(t).toLowerCase() !== "group")]
						.map(t => ({ label: normalizePlaybookGlyphs(t) })),
					tagOptions: crewTagOptions?.length ? crewTagOptions : null,
					tagLimit:   crewTagLimit,
					tagAutoLabel: crewBgTag ? normalizePlaybookGlyphs(crewBgTag) : null,
					// Tags still to pick (Veteran Crew's "Select 2 new tags"): the card's "needs your input" cue.
					tagsOwed:   crewTagsOwed(sf.crew, crewDef, crewStats.tagBonus, crewBgTag),
					tagCustom:  crewTagCustom,
					tagCustomDisabled: crewTagCustomDisabled,
					tagCustoms: crewTagCustoms,
					instinct:  sf.crew.instinct ?? "",
					instinctOptions: crewInstinctOptions?.length ? crewInstinctOptions : null,
					instinctCustom: crewInstinctCustom,
					cost:      sf.crew.cost     ?? "",
					costOptions: crewCostOptions?.length ? crewCostOptions : null,
					costCustom: crewCostCustom,
					loyalty:   _makeLoyaltyPips(loyaltyVal),
					loyaltySlug: "",
					hpStaticValue: crewMaxHp,
					hpStaticSuffix: "each",
					damage:    crewDamageDie,
					damageRoll: crewDamageDie,
					damageKind: "",
					damageName: sf.crew.name || "Crew",
					damageForm: "",
					...crewExtras,        // moves / movesLines / notes (exceptional and gear overridden below)
					// Heroes to the Last's "They are exceptional" pick, and only that (the user's
					// ruling): the same pick raises the Roll +N below, so the two cannot disagree. A
					// stored crew.details.exceptional from the old hand toggle is not read.
					exceptional: crewIsExceptional(this.actor),
					// Heroes to the Last's "They are inured to terror & horror" pick: a chip beside
					// exceptional, read-only, read the same way (follower-masters.js#crewIsInured).
					inured:      crewIsInured(this.actor),
					inuredHint:  `From ${HEROES_TO_THE_LAST}'s pick “They are inured to terror & horror.”`,
					// The printed kit, then the items written in on the insert's blank lines (p.144,
					// crew-write-ins.js): their pips sit in the same pip map, so they load the crew
					// like the printed rows. A written-in name is the player's, so it is escaped (the
					// row's label is drawn as HTML for the printed kit's markup).
					gear:      [
						...inventoryDef,
						...crewWrittenGear(sf.crew?.writtenGear).map(row => ({ slug: row.id, label: escHtml(row.label), weight: row.weight, writeIn: true })),
					].map(item => {
						// A weightless entry still gets one pip, so it's toggleable (matches
						// the data-weight `|| 1` fallback in the gear-check handler).
						const weight      = Number(item.weight) || 1;
						const flagVal     = gearFlags[item.slug];
						// backward-compat: old boolean true ? all pips filled
						const filledCount = typeof flagVal === "number" ? flagVal : (flagVal ? weight : 0);
						return {
							...item,
							weight,
							label:   item.writeIn ? item.label : applyPiercing(item.label),
							checked: filledCount >= weight,
							pips:    Array.from({ length: weight }, (_, i) => ({ index: i, filled: i < filledCount })),
						};
					}),
					// One ◇ of supplies per member, so the grid tracks the roster: a crew of four
					// shows four sets, not the Marshal's default "six or so" (Crew, p.126).
					supplySets: Array.from({ length: crewSize }, (_, setIdx) => {
						const filled = suppliesArr[setIdx] ?? 0;
						return {
							index: setIdx,
							pips:  Array.from({ length: pipsPerSet }, (_, pipIdx) => ({
								setIndex: setIdx,
								pipIndex: pipIdx,
								filled:   pipIdx < filled,
							})),
						};
					}),
					// What members have produced with Have What They Need (p.472). It reuses the
					// free-text gear checklist every other follower card carries — crew.details.gear,
					// which the crew otherwise leaves empty because `gear` above is its inventory pip
					// map — so the shared toggle / rename / remove handlers act on it unchanged.
					produced:          crewExtras.gear,
					individuals:       crewIndividuals,
					individualOptions: crewDef.individualOptions ?? {},
					namedCount:        crewNamedCount,
					size:              crewSize,
					anonMembers:       crewAnonMembers,
					memberCount:       crewFight.standing,
					groupHpCurrent:    crewGroupHpCurrent,
					groupHpMax:        crewGroupHpMax,
					readinessPips:     crewReadinessPips,
					readinessValue:    crewReadiness,
					readinessHasShield: crewHasShield,
					readinessShieldWall: crewHasShieldWall,
					sectionsOpen:      {
						inventory:  this._openCrewSections.has("inventory"),
						roster:     this._openCrewSections.has("roster"),
						groupFight: this._openCrewSections.has("groupFight"),
					},
					memberHp:          crewMaxHp,
					armor:             crewArmor,
					rollMod:           crewRollMod,
				};
				// What each closed section says about itself. A fold that reports nothing is a
				// fold players leave open to read a number off it, which is how this card grew
				// too tall in the first place — so every summary carries its own state.
				// Load: the Inventory subtitle's own ladder, counted in filled pips so a 2-weight
				// item tells the truth about what it costs. The cutoffs come from the shared load
				// caps rather than being written out again here, so a crew's subtitle can never
				// disagree with the character's own load readout if the caps are ever errata'd.
				const crewLoad = crew.gear.reduce((n, g) => n + g.pips.filter(pip => pip.filled).length, 0);
				const crewBand = crewLoad <= LOAD_LEVEL_LIMITS.light  ? "light"
					:            crewLoad <= LOAD_LEVEL_LIMITS.normal ? "normal"
					:                                                   "heavy";
				crew.inventorySummary = `${crewLoad} \u2713 \u00b7 ${crewBand} load`;
				// "Clashes or Lets Fly at a single foe … roll one attacker's damage, +1 per
				// each additional attacker." The swarm count defaults to the members still ON
				// THEIR FEET, since a member out of the action is not one of the attackers.
				// Read in finalize (withGroupFight), once a hand-edited Damage has replaced the
				// rules die the bonus is folded into.
				groupFightInputs.set(crew, {
					roster:         [...crewIndividuals, ...crewAnonMembers],
					aliveCount:     crewAliveCount,
					size:           crewSize,
					fightAlive:     crewFight.standing,
					fightSize:      crewFight.size,
					groupHpCurrent: crewGroupHpCurrent,
					groupHpMax:     crewGroupHpMax,
				});
			}

			// -- Initiates of Danu (Blessed + Initiate background) ------
			let initiates = null;
			const initiatesLoyalty = sf.initiatesLoyalty  ?? {};
			const initiatesHp      = sf.initiatesHp       ?? {};
			const sfInitiateDetails = sf.initiateDetails  ?? {};
			const initiateBg       = initiateBackground(playbookDoc?.backgrounds);
			if (initiateBg?.choices?.options?.length) {
				// Only while the Initiate background is the one taken (initiates.js). The picks and
				// each initiate's details are kept through a change of background, so a return to
				// Initiate brings these cards back as they were.
				const selected = activeInitiateOptions(playbookDoc?.backgrounds, sf);
				if (selected.length) {
					initiates = selected.map(opt => {
						const det = sfInitiateDetails[opt.slug] ?? {};
						// Collect non-pronoun row selections as display tags
						const choiceDetails = (opt.choiceRows ?? [])
							.map((row, rowIdx) => row.type !== "pronoun" ? det.rows?.[rowIdx] : null)
							.filter(Boolean);
						const initHpMax = Number(opt.hp) || 0;
						const initHpRaw = initiatesHp[opt.slug];
						// Break the comma-separated epithet name onto one line per
						// segment (keeping the trailing comma); the pronoun rides
						// on the final line.
						const labelParts = String(opt.label ?? "").split(",").map(s => s.trim()).filter(Boolean);
						const labelLines = (labelParts.length ? labelParts : [String(opt.label ?? "")])
							.map((text, i, arr) => ({
								text:    i < arr.length - 1 ? `${text},` : text,
								pronoun: i === arr.length - 1 ? (det.pronoun ?? null) : null,
							}));
						const subtitleTags = (opt.subtitle ?? "").split(", ").map(t => t.trim()).filter(Boolean);
						// Edit mode: the rulebook's "pick 1 on each line". One radio row
						// per non-pronoun choiceRow (the pronoun line is edited up in the
						// name section). Selections persist to initiateDetails.<slug>.rows,
						// the same store onboarding writes — see the trait-option handler.
						let initTraitRows = null;
						if (cardEditing("initiate", opt.slug)) {
							initTraitRows = (opt.choiceRows ?? [])
								.map((row, rowIdx) => row.type === "pronoun" ? null : {
									slug:    opt.slug,
									rowIdx,
									label:   row.label ?? null,
									options: (row.options ?? []).map(value => ({ value, selected: (det.rows?.[rowIdx] ?? "") === value })),
								})
								.filter(Boolean);
							if (!initTraitRows.length) initTraitRows = null;
						}
						return {
							...FOLLOWER_FTYPE_DEFAULTS["initiate"],
							slug:          opt.slug,
							label:         opt.label,
							nameLines:     labelLines,
							typeLabel:     "initiate of Danu",
							// subtitle tags plus any non-pronoun choice rows, flagged so the
							// card can tint the chosen details differently.
							tags:          [
								...subtitleTags.map(label => ({ label })),
								...choiceDetails.map(label => ({ label, cls: "stonetop-follower-tag--detail" })),
							],
							subtitleTags:  subtitleTags.map(label => ({ label })),
							traitRows:     initTraitRows,
							hpSlug:        opt.slug,
							hpMax:         initHpMax,
							hpCurrent:     _clampHp(initHpRaw, initHpMax),
							armor:         opt.armor   ?? "—",
							damage:        opt.damage  ?? "—",
							..._parseFollowerDamage(opt.damage),
							damageKind:    "",
							damageName:    opt.label,
							damagePronoun: det.pronoun ?? "",
							instinct:      opt.instinct ?? null,
							cost:          opt.cost    ?? null,
							pronoun:       det.pronoun ?? null,
							choiceDetails,
							loyalty:       _makeLoyaltyPips(initiatesLoyalty[opt.slug] ?? 0),
							loyaltySlug:   opt.slug,
							// The insert prints each initiate's three moves and Seren's "Exceptional";
							// both stand until the player writes their own (initiates.js).
							..._followerExtras({ ...det, moves: initiateMoves(det, opt), exceptional: initiateExceptional(det, opt) }),
						};
					});
				}
			}

			// -- Livestock & Beasts (any playbook; from added special items) --
			// A character "owns" a beast when its slug is in inventory.addedSpecial
			// (the Add Special Item picker). HP and Loyalty track per-slug, mirroring
			// the initiate flags. Follower beasts (dog/mule/horse) earn Loyalty and
			// pay a Cost; the rest are livestock (butcher note, no Loyalty).
			const beastHpFlags      = sf.beastHp      ?? {};
			const beastLoyaltyFlags = sf.beastLoyalty ?? {};
			const beastDetailFlags  = sf.beastDetails ?? {};
			const beasts = ownedBeastSlugs(sf)
				.map(slug => {
					const b     = BEAST_CATALOG[slug];
					const hpMax = Number(b.hp) || 0;
					const hpRaw = beastHpFlags[slug];
					const card  = {
						...FOLLOWER_FTYPE_DEFAULTS["beast"],
						slug,
						portraitIcon: b.follower ? "fas fa-dog" : "fas fa-wheat-awn",
						name:         b.name,
						typeLabel:    b.follower ? "beast follower" : "livestock",
						isFollower:   !!b.follower,
						hpSlug:       slug,
						hpMax,
						hpCurrent:    _clampHp(hpRaw, hpMax),
						armor:        b.armor ?? 0,
						damage:       b.damage + (b.damageForm ? ` (${b.damageForm})` : ""),
						damageRoll:   b.damage ?? null,
						damageForm:   b.damageForm ?? null,
						damageKind:   "",
						damageName:   b.name,
						tags:         (b.traits ?? []).map(label => ({ label })),
						traitsNote:   b.traitsNote ?? null,
						instinct:     b.instinct ?? "",
						cost:         b.cost ?? "",
						butcher:      b.butcher ?? null,
						..._followerExtras(beastDetailFlags[slug]),
					};
					if (b.follower) {
						card.loyalty = _makeLoyaltyPips(beastLoyaltyFlags[slug] ?? 0);
						card.loyaltySlug = slug;
					}
					return card;
				});

			// -- Custom followers (any playbook; built via the Create-a-Follower
			// walkthrough or by converting a dropped monster) -----------------
			// Each is a self-contained card stored under customFollowers.<id>. Its
			// structural stats (tags, max HP, armor) live alongside the hand-edited
			// fields (name, damage, instinct, cost, moves, gear, notes), Loyalty and
			// current HP in that one object — the same object the shared detail /
			// override / loyalty / HP handlers resolve through _FOLLOWER_FLAGS["custom"].
			// Ordered by their stored `order` (creation time) so the list is stable.
			const customMap = sf.customFollowers ?? {};
			// The Ring of Daagon and its Servants share one Loyalty pool (Book II: "sharing a
			// pool of Loyalty with the Ring itself"), so a Servant batch's Loyalty pips + Spend
			// button act on the Ring's track, not its own.
			const { id: ringId, loyalty: ringLoyaltyVal } = findRingFollower(customMap);
			const customFollowers = orderedCustomFollowers(sf)
				.map(([id, c]) => {
					const hpMax  = Number(c?.hpMax) || 0;
					const damage = String(c?.damage ?? "");
					const card = {
						...FOLLOWER_FTYPE_DEFAULTS["custom"],
						slug:         id,
						hpSlug:       id,
						portraitIcon: c?.portraitIcon || "fas fa-user",
						name:         c?.name ?? "",
						pronoun:      c?.pronoun ?? "",
						typeLabel:    c?.typeLabel || (c?.isGroup ? "group follower" : "follower"),
						isFollower:   true,
						removable:    true,
						party:        !!c?.party,
						// A follower marked "Dead" from the 0-HP fate dialog keeps its card as a
						// record (greyed out, with a Remove button), until the player clears it or
						// revives them. See _resolveFollowerFate / the HP-change revival clear.
						dead:         !!c?.dead,
						hpMax,
						hpCurrent:    _clampHp(c?.hpCurrent, hpMax),
						// "4 (0 vs. bronze)" kept whole: the clause becomes their NPC's damage-card box (follower-build.js).
						armor:        followerArmorWithClause(c?.armor),
						damage,
						..._parseFollowerDamage(damage),
						damageKind:   "",
						damageName:   c?.name || "follower",
						tags:         (Array.isArray(c?.tags) ? c.tags : []).map(label => ({ label })),
						instinct:     c?.instinct ?? "",
						cost:         c?.cost ?? "",
						butcher:      c?.butcher ?? null,
						loyalty:      _makeLoyaltyPips(c?.loyalty ?? 0),
						loyaltySlug:  id,
						..._followerExtras(c),
					};
					// Ring of Daagon identity — drives the card's Call Up / Send Them Back actions
					// (templates/actor/partials/tab-followers.hbs) and the shared-Loyalty link.
					card.sourceUuid = c?.sourceUuid ?? null;
					card.isRing     = card.sourceUuid === RING_SOURCE_UUID;
					card.isServant  = card.sourceUuid === SERVANT_SOURCE_UUID;
					card.brokenFree = !!c?.brokenFree;   // a Servant batch that broke free (Send Them Back 6-)
					// A Servant batch holds no Loyalty of its own — it draws on the Ring's pool
					// (Book II: "sharing a pool of Loyalty with the Ring itself"). Point its pips +
					// Spend button at the Ring's track so spending a Servant's Loyalty decrements the
					// Ring, and Call Up pays from the same pool. Readiness/ammo stay on the batch's own
					// id (they key off card.slug), so only Loyalty is shared.
					if (card.isServant && card.brokenFree) {
						// "This batch breaks free of your control and are no longer followers" (Book II
						// p.561): no Loyalty, shared or own, and so no Order (canOrder rides the Loyalty
						// track below) and no seat in a Struggle as One. The card stays as a record.
						card.loyalty = null;
					} else if (card.isServant && ringId) {
						card.sharedLoyalty = true;
						card.loyalty       = _makeLoyaltyPips(ringLoyaltyVal);
						card.loyaltySlug   = ringId;
					}
					// Group follower (NPCs & Followers p.470): the same shared stats as a
					// single follower, plus a roster where every member tracks their own
					// current HP against the shared max, an abstracted "one combatant"
					// group-HP pool (a SINGLE member's HP — see the crew's note above), and
					// both fighting-in-numbers calculators. The crew is the built-in example;
					// this brings the same tools to a hired warband, an arcana-summoned
					// group, or a converted group monster.
					if (c?.isGroup) {
						const memberHpMax = hpMax || 1;
						const size = customGroupSize(c);
						const memberHpRaw  = Array.isArray(c?.memberHp) ? c.memberHp : [];
						// Faces, on the crew roster's terms: an array parallel to memberHp, trimmed
						// with it by the size stepper. This roster has no named individuals, so
						// every row is an anonymous slot.
						const memberImgRaw = Array.isArray(c?.memberPortrait) ? c.memberPortrait : [];
						const groupEditing = cardEditing("custom", id);
						const anonMembers = this._anonRosterMembers(size, {
							hp: memberHpRaw, img: memberImgRaw, hpMax: memberHpMax,
							// Members marked fallen at the group's two-member floor (follower-fate.js).
							dead: Array.isArray(c?.memberDead) ? c.memberDead : [],
							editing: groupEditing,
							labelFor: customGroupMemberLabel,
						});
						const groupHpMax     = memberHpMax;
						const groupHpCurrent = _clampHp(Number(c?.groupHp), groupHpMax);
						card.isGroup        = true;
						card.groupSize      = size;
						card.groupMembers   = anonMembers;
						card.groupHpCurrent = groupHpCurrent;
						card.groupHpMax     = groupHpMax;
						card.groupMemberHp  = memberHpMax;
						const groupAlive    = anonMembers.filter(m => m.hpCurrent > 0 && !m.dead).length;
						const groupFight    = fightTally({ ftype: "custom", slug: id }, groupAlive, size);
						card.memberCount    = groupFight.standing;
						card.groupSectionsOpen = {
							roster:     this._openCrewSections.has(`roster:custom:${id}`),
							groupFight: this._openCrewSections.has(`groupFight:custom:${id}`),
						};
						// Same self-reporting summaries the crew's folds carry, so a closed
						// section on a warband reads as informatively as one on the crew. Built
						// in finalize (withGroupFight), after any hand-edited Damage.
						groupFightInputs.set(card, {
							roster:     anonMembers,
							aliveCount: groupAlive,
							size,
							fightAlive: groupFight.standing,
							fightSize:  groupFight.size,
							groupHpCurrent,
							groupHpMax,
						});
					}
					return card;
				});

			// "exceptional" is a gated tag (see FOLLOWER_EXCEPTIONAL): for the crew and the
			// animal companion it is a move's pick, reported by the chip and never toggled.
			// Surfaced per-card so the tags-row chip can say where it comes from.
			const withExceptional = (card) => {
				if (!card) return card;
				const def = FOLLOWER_EXCEPTIONAL[card.ftype];
				if (def) {
					// The crew's and the animal companion's are DERIVED (crewIsExceptional /
					// companionIsExceptional, set on the card above): the chip only reports it, and
					// nothing on the card switches it. Heroes to the Last's / Beast of Legend's pick does.
					card.exceptionalAvailable = true;
					card.exceptionalDerived   = true;
					card.exceptionalHint      = card.exceptional
						? `Exceptional from ${def.move}'s pick “They are exceptional.”`
						: `Your ${def.noun} becomes exceptional when you take ${def.move} and pick “They are exceptional.”`;
					return card;
				}
				// Book I (p.462) lets the GM declare any truly outstanding follower
				// exceptional. The crew and animal companion earn it through a move
				// (above); every other true follower can simply be toggled — no gate.
				// Livestock (a beast that isn't a follower) can't be ordered, so it never
				// shows the chip.
				const ungated = card.ftype === "custom" || card.ftype === "initiate"
					|| (card.ftype === "beast" && card.isFollower);
				card.exceptionalAvailable = ungated;
				return card;
			};
			// Hand-edited tags (Updating followers, p.480): tags added to a card and derived tags
			// dropped from it. Applied here, ahead of withOrderData, so the Order dialog, the fight
			// and the follower's NPC (all read off card.tags) see the tags the card shows. Under the
			// pencil every tag drawn as a plain chip gets a remove button, and a card whose tags are
			// drawn as a picker (crew, companion, initiate) lists its added ones beside the add field.
			// A companion's conditions keep their own remove button, outside edit mode too.
			const hasPicker = v => (Array.isArray(v) ? v.length > 0 : !!v);
			const withTagEdits = (card) => {
				if (!card?.ftype) return card;
				if (card.ftype !== "custom") card.tags = applyTagEdits(card.tags, detailFlagsFor(card.ftype, card.slug));
				else card.tags = (card.tags ?? []).map(t => (typeof t === "string" ? { label: t } : t));
				// An initiate's fixed tags are drawn apart from its picker too, so they drop with the rest.
				const kept = new Set(card.tags.map(t => String(t.label).toLowerCase()));
				if (Array.isArray(card.subtitleTags)) card.subtitleTags = card.subtitleTags.filter(t => kept.has(String(t?.label ?? t).toLowerCase()));
				if (!card.edit?.stats || !this.isEditable) return card;
				const removeLabel = tag => format("stonetop.character.followers.tags.remove", { tag });
				for (const tag of [...card.tags, ...(card.subtitleTags ?? [])]) {
					if (tag && typeof tag === "object" && !tag.removable) Object.assign(tag, { editRemovable: true, editRemoveLabel: removeLabel(tag.label) });
				}
				const picker = hasPicker(card.tagOptions) || hasPicker(card.traitChoices) || hasPicker(card.traitRows);
				card.tagEdit = {
					added: picker ? card.tags.filter(t => t.added) : [],
					placeholder: localize("stonetop.character.followers.tags.addPlaceholder"),
					addLabel:    localize("stonetop.character.followers.tags.addLabel"),
				};
				return card;
			};
			// Stash the data the Order button (and its dialog) needs as plain values:
			// a clean tag list, the exceptional flag, and a display name. Initiates carry
			// their epithet in `label`, not `name`, so fall through to it. Also derives
			// the Loyalty total for the Spend button. The lists are arrays for every JS
			// reader (crewMemberCard, orderableFollowers); the Order button's dataset
			// carries them pipe-joined (orderCsv), the one place they become a string.
			const withOrderData = (card) => {
				if (!card) return card;
				// The crew's gear is its pip map and its Supplies its own grid; everyone else's supplies are gear lines,
				// a ◇ per member on a custom group's (follower-supplies.js#followerSupplySets). Use up reads the two numbers.
				if (card.ftype !== "crew" && Array.isArray(card.gear)) {
					card.ownSupplyPerSet = usesPerSupply;
					card.ownSupplySets   = followerSupplySets(sf, card.ftype, card.slug ?? "");
					for (const line of card.gear) line.supplyPips = supplyLinePips(line, usesPerSupply, card.ownSupplySets);
				}
				const tags = cleanList((card.tags ?? []).map(t => (typeof t === "string" ? t : t?.label)));
				card.orderTags    = tags;
				card.orderTagsCsv = orderCsv(tags);
				// A follower's moves earn the same +1/+2 as a tag ("at least one
				// appropriate tag or move", p.462), so the Order dialog chips them
				// alongside the tags.
				const moves = cleanList(card.movesLines ?? []);
				card.orderMoves    = moves;
				card.orderMovesCsv = orderCsv(moves);
				card.orderName    = card.name || card.label || card.namePlaceholder || card.typeLabel || "Follower";
				// The instinct as the card reads it, a sentence ("To covet"), however it was written; the
				// book's lists are lowercase. Display only. tests/actors/instinct-display.test.js.
				card.instinctDisplay = capitalizeFirst(String(card.instinct ?? "").trim());
				// Worded by the shared labeller, so the card and the roster row cannot end up
				// describing the same act two ways (see portraitActionLabel).
				card.portraitLabel = portraitActionLabel(card.orderName,
					{ editable: card.portraitEditable, hasPortrait: !!card.img });
				card.portraitFrameLabel = `Frame ${card.orderName}'s face`;
				if (Array.isArray(card.loyalty) && card.loyalty.length) {
					card.loyaltyValue = card.loyalty.filter(p => p.filled).length;
					// Strengthen Your Bond doesn't trigger at 3 (p.464), so its button greys there.
					card.loyaltyAtMax = card.loyaltyValue >= FOLLOWER_LOYALTY_MAX;
					// Paid since the last End of Session: said on the button, never refused (p.464's
					// "significant scene 'on camera'" is the table's to judge; follower-bond.js).
					card.costPaidRecently = costPaidSince(sf, card.ftype, card.loyaltySlug ?? card.slug ?? "", lastSessionAt);
					// Radiant Countenance learned: a second way to Strengthen Your Bond, beside Pay cost.
					card.radiantCountenance = radiantCountenance;
					// A Loyalty track marks a true follower (every orderable type has one;
					// livestock doesn't), so it gates the Order button the same way it
					// gates the readiness stepper below — no Order action on a butcher beast.
					// Nor on a follower marked Dead by the 0-HP fate: their card stays as a record,
					// but nobody orders the fallen (wave 3 audit FOL-9), nor a Servant batch that broke free (FO-3).
					card.canOrder = !card.dead && !card.brokenFree;
					// "Have what they need" (p.326) adds an item to a follower's gear on the fly,
					// reached the way any player move is: "when you direct your follower to do
					// something that would trigger a player move, and they do it, they trigger the
					// move" (Order Followers, p.462). Every orderable follower can, the crew included
					// — the crew is in fact the one type the book names for it.
					// A custom group whose every member is marked fallen (follower-fate.js) has nobody left
					// to produce anything, so the button goes rather than opening a dialog with no one in it.
					card.canHaveNeed = !(card.isGroup && Array.isArray(card.groupMembers)
						&& card.groupMembers.length && card.groupMembers.every(m => m.dead));
					// A group produces for ONE of its members, not all of them: "the PC can direct one
					// crew member to Have What They Need and add an item to their inventory, WITHOUT
					// the rest of the crew each producing the same item" (p.472). That holds for any
					// group follower, not just the built-in crew, so both ask who first.
					card.haveNeedPicksMember = card.ftype === "crew" || !!card.isGroup;
					// Readiness circles. Only true followers — which is exactly the set
					// that has a Loyalty track — so livestock is excluded. A borne shield
					// raises the cap from 3 to 4 (+1 Readiness on a 7+ Defend, p.216).
					// The crew's Readiness is a COMMON POOL for the whole group (p.473)
					// rather than a per-follower track, and its pips/cap (shields, Shield
					// Wall) are built in the crew block above — so here it only gets wired
					// to the same row, with readinessIsPool switching the wording.
					if (card.ftype === "crew") {
						card.showReadiness     = true;
						card.readinessFollower = "crew";
						card.readinessSlug     = "";
						card.readinessIsPool   = true;
						// Front Line Leader's Presence pays for the crew in their Loyalty's or Readiness's place
						// (front-line-presence.js), so their Spend buttons stay live at 0 while the Marshal holds some.
						card.presenceHeld      = this.actor.isOwner ? presenceFor(this.actor, "crew") : 0;
					} else if (card.ftype) {
						// Readiness lives on the follower's OWN id (card.slug), never the (possibly
						// shared) loyaltySlug — a Servant of Daagon shares the Ring's Loyalty but
						// holds its own Readiness. For every other type card.slug === loyaltySlug, so
						// this is behaviour-preserving; the singular types ignore {slug} entirely.
						const rSlug = card.slug ?? "";
						card.showReadiness     = true;
						card.readinessFollower = card.ftype;
						card.readinessSlug     = rSlug;
						card.readinessValue    = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, _followerReadinessPath(card.ftype, rSlug))) || 0);
						card.readinessHasShield = _followerBearsShield(card.gear);
						// The Bronze Protector's "+1 Readiness on a 7+ to Defend" prints Readiness ○○○○ (p.533).
						card.readinessPips      = readinessPips(card.readinessValue,
							readinessCap(card.readinessHasShield) + this._followerReadinessBonus(card.ftype, rSlug));
					}
					// The two pip tracks reserve the same number of slots so their Spend
					// buttons start at the same x, however many circles each row draws (a
					// borne shield gives Readiness a 4th, and an over-held pool more still,
					// while Loyalty is always 3). The card's widest count wins; the CSS
					// turns it into a fixed grid column. See --st-follower-pip-slots.
					card.pipSlots = Math.max(card.loyalty.length, card.readinessPips?.length ?? 0);
					// Ammo track (◇ low ammo, ◇ all out) — opt-in per follower via the
					// "uses ammo" toggle in the Damage section (a ranged weapon: bow,
					// sling, thrown — Moves & Gear). canUseAmmo shows that toggle (every
					// true follower, the crew included, may carry one — the crew bow tracks
					// ammo too, p.144); usesAmmo gates the ◇ low ammo / ◇ all out circles.
					// Two cumulative checks: 0 full → 1 low → 2 out.
					const aSlug = card.slug ?? "";   // ammo keys off the follower's own id, not the shared loyaltySlug
					card.canUseAmmo = true;
					card.usesAmmo   = !!detailFlagsFor(card.ftype, card.slug).usesAmmo;
					if (card.usesAmmo) {
						const ammoVal = Math.max(0, Math.min(2, Number(this.actor.getFlag(STONETOP_SCOPE, _followerAmmoPath(card.ftype, aSlug))) || 0));
						card.ammoFollower = card.ftype;
						card.ammoSlug     = aSlug;
						card.ammoValue    = ammoVal;
						card.ammoChecks   = [
							{ index: 0, label: "low ammo", checked: ammoVal >= 1 },
							{ index: 1, label: "all out",  checked: ammoVal >= 2 },
						];
					}
				}
				// A named crew member can be directed on their own — their unique tag +
				// traits apply on top of the group's shared tags (NPCs & Followers p.471).
				// Build each member's Order data from the crew's tags plus their own.
				if (card.ftype === "crew" && Array.isArray(card.individuals)) {
					card.individuals = card.individuals.map(ind => {
						const orderTags = cleanList([...tags, ind.tag, ...(Array.isArray(ind.traits) ? ind.traits : [])]);
						return {
							...ind,
							orderName:    ind.name || crewIndividualLabel(ind.index),
							orderTags,
							orderTagsCsv: orderCsv(orderTags),
							// The crew's moves belong to every member of it, so a member
							// ordered on their own can still lean on one.
							orderMoves:    moves,
							orderMovesCsv: card.orderMovesCsv,
							exceptional:  !!card.exceptional,
						};
					});
				}
				return card;
			};
			// Folding. A card rests as its header strip plus the live vitals band (Armor /
			// Damage / Loyalty / Readiness — the numbers a fight touches); the reference half
			// of the stat block (instinct, cost, moves, gear, notes) sits behind a Details
			// fold, and the crew's Inventory / Roster / Group Fight behind their own. Folds
			// are per card, per user, per actor, and default SHUT.
			//
			// A card being EDITED overrides both its fold and the card fold: no pencil ever
			// opens onto a field the fold is hiding. That override is render-only — it never
			// reaches the persisted set — so leaving edit mode restores what the player chose.
			const withFolds = (card) => {
				if (!card) return card;
				const cardId     = `${card.ftype}:${card.slug}`;
				const editing    = !!card.edit?.card;
				card.foldId      = cardId;
				card.detailsOpen = editing || this._openCrewSections.has(`details:${cardId}`);
				// Open only because of the pencil. The template marks it, so the toggle handler
				// does not record the pencil's doing as the player's own choice.
				card.detailsForced = editing && !this._openCrewSections.has(`details:${cardId}`);
				card.cardFolded  = !editing && this._collapsedFollowerCards.has(cardId);
				// Nothing to fold away: no Details summary is drawn at all, rather than a caret
				// onto an empty box. In edit mode it always shows — that is where the blank
				// fields to fill in live.
				// The instinct is not among them: it is read on its own line above the band.
				const hasReference = !!(card.cost || card.movesLines?.length || card.canOutfit
					|| card.butcher || (card.showGear && card.gear?.length) || card.notes);
				card.hasDetails = editing || hasReference;
				return card;
			};
			// A Blessed's Barkskin on a follower: "when you mark another with 1 Stock, they gain this
			// benefit", 2 armor while touching the earth. A BASE, so it shows only where it beats the
			// follower's own armor. Said on the Armor line; the NUMBER stays the card's own, because
			// that is what the follower's NPC carries, and the damage row reads the mark itself, live
			// (combat/attack-flow.js#wornArmor). Matched as the marks roster matches people: the
			// follower's actor, or a mark laid on their name (move-armor.js#wearsBarkskin).
			let barkskinIndex = null;
			const withBarkskin = (card) => {
				if (!card?.ftype) return card;
				barkskinIndex ??= barkskinMarks(globalThis.game?.actors ?? []);
				if (!barkskinIndex.ids.size && !barkskinIndex.names.size) return card;
				const name = card.name || splitFollowerName(card.label).name;
				const marked = wearsBarkskin(barkskinIndex, { name }, { byName: true })
					|| [card.actorUuid, card.sourceUuid].some(uuid => uuid && wearsBarkskin(barkskinIndex, { uuid }));
				if (marked && parseFollowerArmor(card.armor) < MOVE_ARMOR_BASE) {
					card.armorGateNote = format("stonetop.fight.heroMoves.armorGate.barkskin", { armor: MOVE_ARMOR_BASE });
				}
				return card;
			};
			// Whether the follower travels with the party (follower-party.js, the one reading of the
			// toggle every card carries): it eats at Make Camp and heals there (p.79, p.248), packs on
			// the expedition, and starts in a Struggle as One. Unset, the companion and the crew are in.
			const withParty = (card) => {
				if (card?.ftype) card.party = followerInPartyFlags(sf, card.ftype, card.slug ?? "");
				// And, a separate question, whether they follow the party as a whole (p.464: any PC may
				// then pay their cost or spend their Loyalty). Custom followers only.
				if (card?.ftype) card.wholeParty = followsPartyAsWhole(sf, card.ftype, card.slug ?? "");
				return card;
			};
			// When the last End of Session paid out, the one session boundary the system records.
			// (dialogs/EndOfSessionDialog.js#LAST_AWARD_SETTING, read by name to keep that window's imports off this sheet).
			const lastSessionAt = Number(getObjectSetting("lastEndOfSession").at) || 0;
			// Asked once for every card: whether the Lightbearer's Radiant Countenance is learned (follower-bond.js).
			const radiantCountenance = ownsLearned(RADIANT_COUNTENANCE);
			// A follower's conditions (follower-conditions.js): the debilities a follower can be given as
			// temporary tags (p.243), drawn among their tags with a remove button of their own, outside edit
			// mode too. The companion's are drawn with its options already (Loyal to the End's "injured").
			// Under the pencil, the three debilities are offered as toggles. Livestock is not a follower.
			const withConditions = (card) => {
				if (!card?.ftype || (card.ftype === "beast" && !card.isFollower)) return card;
				const held = followerConditions(sf, card.ftype, card.slug ?? "");
				if (card.ftype !== "animal-companion" && held.length) {
					const shown = new Set((card.tags ?? []).map(t => String(t?.label ?? t).toLowerCase()));
					card.tags = [...(card.tags ?? []), ...held.filter(tag => !shown.has(tag.toLowerCase())).map(label => ({
						label, cls: "stonetop-follower-tag--condition", removable: true,
						removeLabel: game.i18n.format("stonetop.character.followers.companion.removeCondition", { tag: label }),
					}))];
				}
				if (card.edit?.stats && this.isEditable) {
					card.debilityToggles = FOLLOWER_DEBILITIES.map(tag => ({ tag, held: held.includes(tag) }));
				}
				return card;
			};
			// A follower Outfits as a character does (p.306, p.310; follower-outfit.js): any follower with a
			// gear list, but not the crew, whose load is its pip list, nor livestock or the fallen. The load
			// and reserves the last Outfit made are said under the list.
			const withOutfit = (card) => {
				if (!card?.ftype) return card;
				card.canOutfit = !!card.showGear && card.ftype !== "crew" && !card.dead
					&& !(card.ftype === "beast" && !card.isFollower) && this.isEditable;
				const outfit = detailFlagsFor(card.ftype, card.slug)?.outfit;
				if (outfit && typeof outfit === "object") {
					const parts = [
						outfit.load ? format("stonetop.character.followers.outfit.load", { load: outfit.load }) : "",
						Number(outfit.regular) > 0 ? format("stonetop.character.followers.outfit.regular", { count: outfit.regular }) : "",
						Number(outfit.small) > 0 ? format("stonetop.character.followers.outfit.small", { count: outfit.small }) : "",
					].filter(Boolean);
					card.outfitLine = parts.join(" · ");
				}
				// Reset Inventory, back home (p.89, homecoming-reset.js): offered only while there is
				// something to set down, so a card already unpacked has no button to wonder about.
				card.canReset = this.isEditable && !card.dead && followerHasInventoryToClear(sf, card.ftype, card.slug ?? "");
				return card;
			};
			// A one-body follower whose HP is their NPC's (follower-fate.js#linkedFollowerNpc) shows the NPC's max as
			// well as its value: Recover, Make Camp and the token all heal to the NPC's max, so the box must count to it.
			// The card's own max stays for the pencil's field (`hpCardMax`), and the tooltip says where the number comes from.
			const withNpcHp = (card) => {
				if (!card || card.isGroup || !card.hpFollower || typeof card.hpMax !== "number") return card;
				const npc = linkedFollowerNpc(sf, card.ftype, card.slug ?? "", followerActorFromLink);
				const hp = linkedNpcHp(npc);
				const max = hp?.max;
				if (!hp || max === card.hpMax) return card;
				card.hpCardMax = card.hpMax;
				card.hpMax = max;
				card.hpCurrent = hp.value;
				card.hpNpcNote = game.i18n.format("stonetop.character.followers.npcHp.maxFromNpc", { name: npc.name ?? "", max, card: card.hpCardMax });
				return card;
			};
			const finalize = (card) => withParty(withFolds(withOrderData(withExceptional(withOutfit(withConditions(withTagEdits(withSectionEdits(withBarkskin(withNpcHp(withGroupFight(withStatOverrides(card))))))))))));
			// Playbook possession-followers (the Would-be Hero's dog, the Ranger's Hounds,
			// the Blessed's Mastiffs) ship as gear text; offer to materialize any the PC
			// holds but hasn't added yet as a follower card (deduped by sourceUuid, like
			// arcana summons). Selected = preselected free gear + the player's picks.
			const ownedPossessions = [
				...(playbookDoc?.specialPossessions?.preselected ?? []),
				...(sf.possessions?.selected ?? []),
			];
			const presentSources = new Set(Object.values(customMap).map(f => f?.sourceUuid).filter(Boolean));
			const possessionFollowerOffers = availablePossessionFollowers(ownedPossessions, presentSources)
				.map(f => ({ slug: f.slug, name: f.name, isGroup: !!f.isGroup }));
			const groups = {
				animalCompanion: finalize(animalCompanion),
				crew:            finalize(crew),
				initiates:       initiates?.map(finalize) ?? null,
				beasts:          beasts.map(finalize),
				custom:          customFollowers.map(finalize),
			};
			// Flat index of the faces this character's own followers wear, for the People
			// gallery's "already assigned" marking (_followerPortraitsInUse). Stamped here
			// because this is where a card's portrait and its display name are both settled;
			// deriving it later would mean re-walking five flag stores and restating
			// withOrderData's name fallback.
			this._followerPortraits = Object.values(groups).flat()
				.filter(card => card?.img)
				// storedImg: this index answers "is this portrait already taken", which is a
				// question about the stored path, not about what is currently painted.
				.map(card => ({ ftype: card.ftype, slug: card.slug ?? "", img: card.storedImg ?? card.img, name: card.orderName }));
			// The payload each card hands to the canvas when it's dragged there, keyed by the
			// (ftype, slug) pair the card wrapper carries in its dataset. Built here for the
			// same reason the portrait index is: this is where a card is finished, and the
			// dragstart handler must be able to answer synchronously.
			this._followerDragData = _followerDragSnapshots(Object.values(groups).flat(), this.actor);
			// A crew the character is owed but has never been given: Crew learned through another
			// playbook's move (which onboarding never asks about), or a Marshal whose onboarding
			// stopped short of its crew step. The add bar offers "Create your crew" (_onCreateCrew).
			const crewSetupOffer = !!crewDef && !crewExists(sf.crew);
			// Likewise a companion: Animal Companion LEARNED and none stored. Taken at a level-up or on
			// the Moves tab, a mid-play switch to Beast-Bonded, or learned through another playbook's
			// move: onboarding asks about none of those. "Create your companion" (_onCreateCompanion).
			const companionSetupOffer = !!companionDef && !acSlug && ownsLearned(ANIMAL_COMPANION_MOVE);
			// And the follower a homebrew background gives ("work with the GM to create a monstrous follower.
			// They start with loyalty 2"), until one made from it is on the sheet (homebrew-roll-bends.js).
			const backgroundFollower = backgroundFollowerOffer(playbookDoc, this._stonetopCharacter?.background?.selectedSlug, customMap);
			this._backgroundFollower = backgroundFollower;
			return { ...groups, possessionFollowerOffers, crewSetupOffer, companionSetupOffer, backgroundFollower, apartSignature: apartSignature(apartHere) };
		}

		// `borrowed`: the list is the Lightbearer's, drawn on through Invoke the Sun God by someone
		// else, who starts knowing none (StonetopCharacter#invocationSource) rather than the
		// insert's 2.
		_buildInvocationsData(raw, { borrowed = false } = {}) {
			// The Invocation list (StonetopCharacter#invocationSource), kept for the paths that need to name an Invocation
			// without rebuilding the tab: the click handler, the header chip, and the chat line
			// that says which one just ended. Stashed BEFORE the early return, so a sheet whose
			// playbook no longer has Invocations still gets an (empty) list rather than a stale one
			// left over from the playbook it used to have.
			this._invocationOptions = raw?.options ?? [];
			if (!raw?.options?.length) return null;
			const selected = new Set(this.actor.getFlag(STONETOP_SCOPE, "invocations.selected") ?? []);
			const showEffectTips = getHoverDescriptionSetting("hoverDescriptionsInvocations");
			const running = new Set(this._runningInvocations());
			// The Invoke consequence "You must bask in sunlight ... before using that Invocation again".
			const needsSun = new Set(this._stonetopCharacter.invocationsNeedingSun ?? []);
			const options = raw.options.map(opt => {
				const description = opt.description ?? "";
				return {
					slug:        opt.slug,
					label:       opt.label,
					description: showEffectTips ? annotateInvocationEffects(description) : description,
					known:       selected.has(opt.slug),
					ongoing:     !!opt.ongoing,
					// `ongoing` is what this Invocation IS; `active` is what it is DOING. Only the
					// running cards (one, or two at once) carry `active`, and it replaces the type badge
					// there: a card that is visibly running does not also need telling that it is the
					// running kind.
					active:      running.has(opt.slug),
					// A cue with a Basked button to clear it, never a block on using it.
					needsSun:    needsSun.has(opt.slug),
				};
			});
			// "N of M": how many they know against how many their level expects. A cue, never a
			// block (invocation-count.js).
			const count = invocationCountArgs(this.actor, raw, { borrowed });
			const { startingCount } = count;
			const countCue = invocationCountCue(count);
			// Known first, then alphabetically — mirrors the moves tab's owned-first order. The one
			// order the tab has: an A–Z alternative used to be offered here as a dropdown, but the
			// list is ten cards long and the hide-un-learned toggle already answers "just show me
			// mine", so the choice bought nothing the toolbar didn't already do.
			options.sort((a, b) => {
				if (a.known !== b.known) return a.known ? -1 : 1;
				return a.label.localeCompare(b.label);
			});
			return {
				startingCount,
				hideUnknown:   this.actor.getFlag(STONETOP_SCOPE, "hideUnknownInvocations") ?? false,
				// The banner over the grid. Named here as well as on its own card because the
				// hide-un-learned toggle and the search can both push that card out of sight, and
				// the rule the banner restates is the one that costs you an Invocation.
				concentrating: this._ongoingInvocationContext(),
				concentratingSecond: this._ongoingInvocationContext("second"),
				countCue,
				options,
			};
		}

		/** An Invocation being held open, for the header chip and the tab's banner: the first slot,
		 *  or with "second" the second (see ongoing-invocation.js). */
		_ongoingInvocationContext(slot = "first") {
			const raw = slot === "second" ? this._stonetopCharacter.ongoingInvocationSecond : this._stonetopCharacter.ongoingInvocation;
			const slug = readOngoing(raw);
			return { active: !!slug, slug, label: this._invocationLabel(slug) };
		}

		/** Every running Invocation's slug, first slot first. */
		_runningInvocations() {
			return [this._stonetopCharacter.ongoingInvocation, this._stonetopCharacter.ongoingInvocationSecond]
				.map(readOngoing).filter(Boolean);
		}

		/** An Invocation's printed name, from whichever playbook the last render read. */
		_invocationLabel(slug) {
			return invocationLabel(slug, this._invocationOptions);
		}

		// Every candidate row for the Details tab's Relationships section, in display
		// order. Shared by getData (which filters to the shown ones in play mode) and the
		// drop handler (which needs to know whether a dropped actor is already a row).
		//
		// Three sources, differing only in whether a row starts visible:
		//  • the other player characters — your party, so they start shown. Prefer the
		//    player-owned ones when any exist, but fall back to all of them so the section
		//    still populates while a GM preps before players are assigned.
		//  • everyone on the steading sheet — the whole roster would swamp the section, so
		//    they start hidden until someone picks the ones this character has feelings about.
		//  • anyone already stored in system.relationships who isn't covered above — that's
		//    how a dropped stranger becomes a row and stays one.
		// Self is always excluded; you don't rate yourself.
		_buildRelationshipRows() {
			return buildRelationshipRows(this.actor, [
				{ actors: partyCharacters({ exclude: this.actor.id }), defaultShown: true },
				{ actors: steadingPeopleActors(getStonetopSteadingActor()), defaultShown: false },
			]);
		}

		activateListeners(html) {
			super.activateListeners(html);

			// Enter and Space press every role="button" on the sheet (utils/keyboard-buttons.js).
			wireKeyboardButtons(html);

			// Hang the tab rail off the window's right edge. Done first so everything below —
			// notably _activateTabDragDrop — sees it in its final home rather than wiring the
			// copy that is about to move. See module/utils/tab-rail.js.
			mountTabRail(this, html);

			// Frost the seam under the pinned header while the tab is scrolled. After the rail
			// mount: the tab-change watcher binds to the rail in its final home on the frame.
			mountScrollFrost(this, html);

			// Notes tab: the core <prose-mirror> element fires a bubbling `change` on
			// save/blur carrying the serialized HTML on ev.target.value. Persist it to
			// the character's system.notes field. Stop propagation so the sheet's own
			// form-submit change handling doesn't double-process it.
			html[0].addEventListener("change", ev => {
				const pm = ev.target.closest("prose-mirror.character-notes-editor");
				if (!pm) return;
				ev.stopPropagation();
				const value = pm.value ?? "";
				if (value === (this.actor.system?.notes ?? "")) return;
				// Caught, not dropped: a failed persist here left the editor showing text the
				// player believed was saved, with nothing logged.
				this.actor.update({ "system.notes": value }).catch(err => {
					console.error("Stonetop | could not save the character's notes", err);
					ui.notifications?.error("Those notes could not be saved.");
				});
			}, true);
			// The Notes tab's Plans (steading-plans.js), for whoever can write this character. Its tick
			// handler stops the change before the sheet's submit-on-change sees it.
			if (this.isEditable) {
				const store = characterPlanStore(this.actor);
				wireSteadingNotesTab(html[0], store, { within: ".character-notes", editPlan: planId => editSteadingPlan(store, planId) });
			}
			// The pointer to the village's plans and the Plans hint's page, for readers too: opening the steading or the book is not a write.
			// Core has already disabled every button on a sheet the reader cannot write (FormApplication#_disableFields),
			// so the pointer is enabled again, as the citation pass does for the cites (books/book-cite-links.js). Guarded by
			// character-plans.test.js.
			const toSteadingPlans = html[0].querySelector("[data-open-steading-plans]");
			if (toSteadingPlans) {
				toSteadingPlans.disabled = false;
				toSteadingPlans.addEventListener("click", () => openSteadingPlans());
			}

			html.find(".stonetop-create-character-btn").on("click", () => this._onNewCharacter());
			html.find("[data-onboarding-start]").on("click", ev => {
				this._openEditCharacterOnboarding({ startAtStep: ev.currentTarget.dataset.onboardingStart });
			});
			html.find(".stonetop-moves-level-notice-dismiss").on("click", async ev => {
				const key = ev.currentTarget.dataset.overageKey;
				await this._renderAfterOwn(key ? this.actor.setFlag(STONETOP_SCOPE, "moves.dismissedLevelOverage", key) : null);
			});

			// Reveal the "Drop a playbook here" hint only while a drag is actually
			// over the sheet — a blank sheet shouldn't show a confusing dashed box,
			// but the player can still drop a playbook anywhere on it. The playbook zone
			// itself lights up while the drag is over it, and so does the Relationships
			// section. All three count the drag's nesting depth through the shared helper,
			// so none flickers off as the pointer crosses a child (the zone's instinct
			// badge), and all three clears are folded into clearDropHint because the
			// sheet-wide drop handler runs in the capture phase and stops propagation before
			// a listener on any of them would ever see the drop.
			const clearDraggingHint = wireDropHighlight(html[0], "stonetop-dragging-playbook");
			const clearPlaybookZone = wireDropHighlight(
				html[0].querySelector(".stonetop-playbook-drop-zone"), "drag-over");
			const clearRelHighlight = wireDropHighlight(
				html[0].querySelector(".stonetop-character-relationships"));
			const clearDropHint = () => {
				clearDraggingHint();
				clearPlaybookZone();
				clearRelHighlight();
			};

			html[0].addEventListener("dragover", (ev) => ev.preventDefault());
			html[0].addEventListener("drop", async (ev) => {
				clearDropHint();
				if (ev.target.closest(".sheet-tabs")) return;
				// Cancel the browser's own drop action for everything this handler consumes.
				// stopImmediatePropagation() below cuts off core's DragDrop._handleDrop, which
				// is what would otherwise do this — so without it a drop landing on a text
				// field pastes the raw drag payload (`{"type":"JournalEntry","uuid":…}`) into
				// it, and on the relationships table the change handler saves that as a note.
				// Gecko gates only on the DROP event, so the dragover cancel above is not
				// enough there. Must be SYNCHRONOUS: after an `await` the default has already
				// run, and it has to cover every payload type, not just the ones we route.
				ev.preventDefault();
				ev.stopImmediatePropagation();
				const data = this._getDragEventData(ev);
				if (!data) return;
				// A sheet this viewer may only read takes no drop: every branch below writes to the
				// actor, and every player can open every character (shared-sheets.js), so dragging
				// gear from one's own sheet onto a friend's is a natural slip. An ACTOR dropped on the
				// relationships table is the exception, because that branch answers a read-only drop
				// with a notice of its own; an item dropped there would still reach the writing below.
				const onRelationships = !!ev.target.closest(".stonetop-character-relationships");
				if (!this.isEditable && !(data?.type === "Actor" && onRelationships)) return;
				if (data?.type === "Actor") {
					const doc = await fromUuid(data.uuid);
					// Dropped ON the Relationships section: put them on the list. Checked first
					// and always consumed, because this same handler turns any NPC dropped
					// elsewhere on the sheet into a follower — landing on the relationships
					// table should never start that conversion instead.
					if (onRelationships) {
						const result = await relationshipDropResult(this.actor, doc, this._buildRelationshipRows(), {
							editable: this.isEditable,
						});
						const [level, message] = relationshipDropNotice(result, this.actor, doc);
						ui.notifications?.[level]?.(message);
						return;
					}
					if (doc?.system?.customType === "stonetop") {
						await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "steadingId", doc.id));
					} else if (doc?.type === "monster") {
						// Dropping a monster offers to convert it to a follower (NPCs &
						// Followers, p.475): keep its stats, add tags, choose a cost.
						this._onMonsterDropConvert(doc);
					} else if (doc?.type === "npc") {
						// Dropping an NPC offers to make it this PC's follower (p.475: a
						// follower "is first an NPC") — carrying its identity over and
						// linking the card back to the actor via sourceUuid.
						this._onNpcDropConvert(doc);
					}
					return;
				}
				if (data?.type === "Item") {
					if (data.uuid) {
						const doc = await fromUuid(data.uuid);
						if (doc?.type === "playbook") {
							await this._onDropPlaybook(doc);
							return;
						}
					}
					// Resolve the dropped item and route it through our own creation
					// handler. We can't rely on the inherited _onDropItem → _onDropItemCreate
					// chain (deprecated AppV1 plumbing), so call _onDropItemCreate directly;
					// fall back to the base handler only for re-ordering an item already on
					// this actor.
					const item = await Item.implementation.fromDropData(data);
					if (!item) return;
					if (item.parent?.uuid === this.actor.uuid) {
						await this._onDropItem(ev, data);
						return;
					}
					await this._onDropItemCreate(item.toObject());
				}
			}, true);

			html.find(".cell--stats .stat-value").each((_, el) => {
				el.value = el.value.replace(/^\+/, "");
			});
			applyLabelTooltips(html, {
				selector: ".cell--stats .stat[data-stat]", datasetKey: "stat",
				table: STAT_TOOLTIPS, settingKey: "hoverDescriptionsStats", direction: "DOWN",
			});
			applyLabelTooltips(html, {
				selector: ".cell__title[data-vital]", datasetKey: "vital",
				table: VITAL_TOOLTIPS, settingKey: "hoverDescriptionsVitals", direction: "DOWN",
			});

			html.find(".stonetop-hide-unselected-check").on("change", async (ev) => {
				await this.actor.setFlag(STONETOP_SCOPE, "hideUnselected", ev.currentTarget.checked);
			});

			html.find(".stonetop-group-by-category-check").on("change", async (ev) => {
				await this.actor.setFlag(STONETOP_SCOPE, "groupMovesByCategory", ev.currentTarget.checked);
			});

			html.find(".stonetop-hide-unknown-invocations-check").on("change", async (ev) => {
				await this.actor.setFlag(STONETOP_SCOPE, "hideUnknownInvocations", ev.currentTarget.checked);
			});

			// Live text filters (shared wireTabSearch): a round magnifying-glass button beside a
			// header that expands into a filter box (tab-search-control.hbs). Each call is scoped
			// to the container that holds both the box and the items it hides, so scoping to a
			// whole tab filters the tab and scoping to one column filters just that column.
			//
			// Every one of them is handed `searchTerms`, which lives on the SHEET rather than in
			// the DOM: a live filter has to survive the re-render that follows rolling a move from
			// its title, or any other write, instead of dumping the reader back into the whole
			// unfiltered list at the top of it. One slot per control, so sibling sections that
			// each carry a box (the two arcana sections, the two gear columns) keep them apart.
			// It is not a flag: the filter is a way of reading the page just now, and reopening
			// the sheet should start clean.
			const searchTerms = (this._tabSearchTerms ??= {});
			wireTabSearch(html[0].querySelector(".tab.moves"), {
				itemSel: ".stonetop-item",
				textFor: li => li.textContent,
				// Hiding / revealing cards changes the column balance, so re-pack the masonry
				// for the new visible set (defined further down, with the packer itself).
				onFilter: () => this._repackMoves?.(),
				memory: searchTerms, key: "moves",
			});
			// Invocations tab (Lightbearer): one filter over the whole tab, matched on each card's
			// name and description. Scoped to the tab element, which is also the one carrying
			// `hide-unknown-invocations` — so an active term flags it `.is-searching` and suspends
			// that hide, surfacing a matching invocation whether or not it's learned.
			wireTabSearch(html[0].querySelector(".tab.stonetop-invocations"), {
				itemSel: ".stonetop-invocation-card",
				textFor: card => [".stonetop-invocation-name", ".stonetop-invocation-desc"]
					.map(sel => card.querySelector(sel)?.textContent ?? "").join(" "),
				memory: searchTerms, key: "invocations",
			});
			// Arcana tab: the Major and Minor sections each get their own filter, scoped to that
			// section, so each search only hides its own cards. An active term flags the section
			// `.is-searching`, which force-opens it if collapsed (see stonetop.css) so a match is
			// never hidden. Match on title(s) + front/back body only, skipping the footer button
			// labels (Remove / Reveal / Flip) so a term like "remove" doesn't match every card.
			const arcanaCardText = card => [...card.querySelectorAll(".stonetop-arcanum-title, .stonetop-arcanum-body")]
				.map(el => el.textContent).join(" ");
			for (const section of ["arcanaMajor", "arcanaMinor"]) {
				wireTabSearch(html[0].querySelector(`.stonetop-arcana-section[data-section="${section}"]`), {
					itemSel: ".stonetop-arcanum-card",
					textFor: arcanaCardText,
					memory: searchTerms, key: section,
				});
			}
			// Inventory tab: each gear column gets its OWN filter, scoped to that column, so the
			// Items search never touches Small Items and vice-versa. Match on the row's name AND
			// its note/tags (the tags live in a sibling `.stonetop-inv-note`, so matching the label
			// span alone would miss a search for a visible gear tag like "near" or "piercing").
			const invLabelText = el => [".stonetop-inv-label", ".stonetop-inv-note"]
				.map(sel => el.querySelector(sel)?.textContent ?? "")
				.join(" ").trim() || el.textContent;
			for (const col of [".stonetop-inventory-regular", ".stonetop-inventory-small"]) {
				wireTabSearch(html[0].querySelector(col), {
					itemSel: ".stonetop-inv-item",
					textFor: invLabelText,
					memory: searchTerms, key: col,
				});
			}
			// Followers tab: one filter over the follower cards, matched by name / type / tags.
			// The shared reference cards ("… Moves") are excluded so they always stay visible.
			wireTabSearch(html[0].querySelector(".tab.followers"), {
				itemSel: ".stonetop-follower-card:not(.stonetop-follower-card--rules)",
				textFor: card => {
					const text = [...card.querySelectorAll(
						".stonetop-follower-name, .stonetop-follower-name-line, .stonetop-follower-type, .stonetop-follower-tag"
					)].map(el => el.textContent).join(" ");
					const inputs = [...card.querySelectorAll(".stonetop-follower-name-field")].map(el => el.value).join(" ");
					return `${text} ${inputs}`;
				},
				memory: searchTerms, key: "followers",
			});

			// The sticky Roll Modifier selector in the Moves sidebar (roll-mode-radios.hbs). A real
			// radio group, so `change` rather than a delegated click: the browser owns the
			// deselection, and change only fires on the one that became checked. Nothing renders
			// explicitly — setFlag is a document update, and `updateActor` re-renders this sheet.
			//
			// Bound unconditionally. The control is only DRAWN when "Ask How to Roll Each Time" is
			// off (see `showRollModeControl`), so with the window doing the asking this simply
			// matches nothing; a guard here would be a second place for the same setting to be
			// read and to disagree with the first.
			html.find(".stonetop-roll-mode-input").on("change", async (ev) => {
				await this._stonetopCharacter.setRollMode(ev.currentTarget.value);
			});

			// The header portrait's own click and the two pips over it, wired the same way the
			// stat-block sheets wire theirs — one header, one behaviour. A PC's face appears in
			// the steading roster and in everyone else's relationship rows, so it wants framing
			// for the same reason an NPC's does, and this is the entry point a non-GM routinely
			// uses on their own document, which is the check that this feature never needs isGM.
			wirePortraitPopout(this, html[0]);

			html[0].addEventListener("click", async ev => {
				const nameEl = ev.target.closest(".stonetop-item-name");
				if (!nameEl) return;
				// Move names stay "play-like" (open guided move / roll / post to chat) even in
				// edit mode — only moves live inside a `.stonetop-move-group`. Other item names
				// (equipment, details) keep the edit-mode guard so a stray click there doesn't
				// fire a chat post while you're editing the sheet.
				if (this._editMode && !nameEl.closest(".stonetop-move-group")) return;
				// A love letter is single-use: it resolves (and self-consumes) only via its own
				// Read & Resolve / Roll button, never a name-click that would post it to chat
				// without removing it. Its edit/delete pencils have their own handlers.
				if (nameEl.closest(".stonetop-love-letter")) return;
				// An un-learned custom move is inactive — its title does not roll, bonuses off — but its TEXT
				// is still readable, so a name-click posts it to chat like any other move. That
				// matches an un-owned playbook move, which posts to chat without being owned;
				// the roll is what's gated, not the reading.
				ev.preventDefault();
				const li = nameEl.closest("li");
				const name = nameEl.textContent.trim();
				// A player-authored move (the custom-move flag; a GM-dropped foreign move is
				// "other" too and still the book's) that happens to share a guided move's name
				// acts as itself, never the built-in dialog — the same rule the dice path
				// applies in _guidedMoveForRollable.
				// The row's own item, when it has one — an un-owned playbook row has none. Read
				// once here: the authorship check below and _maybeConsecrateFlame both want it.
				const item = li?.dataset.itemId ? this.actor.items.get(li.dataset.itemId) : null;
				// Aid is made on someone else's roll: ask whom, and post the card the GM answers on
				// (pc-asks/). Only for someone who can act for this character; a reader gets the text.
				if (this.isEditable && await beginAid(this.actor, item)) return;
				const guide = GUIDED_CHARACTER_MOVES[bookMoveName(item, name)];
				// A ROLLABLE MOVE NEVER REACHES HERE. Its name element IS the `.rollable` now
				// (see move-group.hbs), and the rollable handler below runs in the CAPTURE phase
				// on this same root — it takes the click and stops it before this bubble-phase
				// listener is ever asked. So what this handler answers is exactly the rows that
				// do not roll: a description-only move, an un-owned row, an un-learned custom
				// move — and any row at all for an observer, whose clicks the rollable handler
				// declines on `isEditable`, leaving them the move's text and no dice.
				//
				// There used to be a forwarding branch here, dispatching a synthetic click at
				// the dice icon when the "Hide Rollable Icon" setting had hidden it. Nothing to
				// forward to any more: the die is gone from every move row, the name does the
				// rolling itself, and the Shift state is the real click's rather than one copied
				// onto a MouseEvent by hand.
				const rollable = li?.querySelector(".rollable");
				// Only on a sheet this viewer can write, as the arcanum guide is: the guide's buttons
				// roll as this character and spend from it.
				if (guide && this.isEditable && _guidedCharacterMoveHasAction(guide, rollable)) {
					this._openGuidedCharacterMove({ name, guide }, rollable);
					return;
				}
				// A move whose whole offer is "this counts as a weapon" (Purifying Flames) has no
				// roll of its own, so using it IS the attack it grants — run below, after the tail,
				// with the weapon already in hand.
				//
				// AFTER, not INSTEAD. Having no rollType means the title does not roll, so this
				// name-click is the move's ONLY surface: a shortcut that took the click would be
				// the one move on the sheet its owner cannot show the table. So it does both, in
				// the order they read — here is what Purifying Flames says, and here is the Clash
				// at +WIS it turns into. Answered here rather than at the call itself so the
				// editability gate sits with the decision it gates: an observer gets the card and
				// no roll, which is the same tail every other move gives them.
				const grantedAttack = this.isEditable ? grantedWeaponAttackFor(this.actor, item) : null;
				// BUILT FROM THE SOURCE, NOT FROM THE ROW. The row's `.stonetop-item-description`
				// has already been through `moveBody`, so scraping it composed the card in the
				// opposite order from every other surface: the ladder had lifted "on a 10+, pick
				// 2; on a 7-9, pick 1:" out before the ticks were added, and that sentence is
				// where the cap is read from. Fourteen shipped moves posted an option list with
				// no limit at all (Forage, Let Fly, Muster, Ambush, Burgle…) and ten more got one
				// flat cap where the move gives a different count per tier (Seek Insight offers
				// 3 on a 10+ and 1 on a 7-9; the card said 3 either way).
				const source = this._printedMoveSource(name, item);
				const playbookName = html[0].querySelector(".stonetop-playbook-drop-zone:not(.empty)")?.textContent?.trim() ?? "";
				const speaker = ChatMessage.getSpeaker({ actor: this.actor });
				speaker.alias = playbookName ? `${this.actor.name} ${playbookName}` : this.actor.name;
				// A description-only move has no result card to choose on, so the options it
				// prints become ticks on THIS card (persisted to the message, like a roll card's).
				// Mighty Thews' "pick 1", Keep Company's questions, Censure's four reactions —
				// the move's own list, tickable where the table can see it. `moveCardBody` ticks
				// and lays the ladder in the one order those can happen in.
				//
				// A row whose name is in neither the actor's items nor the render's movelist
				// falls back to the rendered text: that card keeps the layout it always had
				// rather than losing its body over a lookup that came back empty.
				const stockBody = source?.description ?? li.querySelector(".stonetop-item-description")?.innerHTML ?? "";
				const printed = source
					? moveCardBody(source.description, source.moveResults)
					: pickableMoveDescription(stockBody);
				ChatMessage.create({
					// And the "Give advantage to..." button of a move that gives it (Countermeasures, Sage Advice),
					// and In Over Your Head's Mark XP.
					content: moveChatCard(name, printed, { actions: this._stockSpendButtonHtml(stockBody, item) + giveAdvantageCardHtml(this.actor, name, item) + inOverYourHeadCardHtml(this.actor, name, item) }),
					speaker,
				});
				// A description-only move has no rollType, so it falls all the way through to
				// here — and posting its text IS using it. MOVE_USE_EFFECTS is what "using it"
				// then means (lighting a holy light, opening the Judge's roster).
				await this._onDescriptionMoveUsed(item);
				// …and for the handful whose text is an offer of a weapon, using it is also that
				// weapon's attack. See grantedAttack above.
				if (grantedAttack) await this._rollGrantedWeaponAttack(item, grantedAttack, { shiftKey: ev.shiftKey });
			});

			// THE ROLLABLE CLICK HANDLER — replaces PbtA's built-in listener, and the one place a
			// move roll starts from a click on the sheet.
			//
			// A move's TITLE is its `.rollable` now — no move row draws a dice icon any more — so
			// this is what a click on a move's name reaches. CAPTURE phase, and it stops the click
			// it takes: that is what keeps the name handler above off a rollable move while leaving
			// it every row that does not roll (a description-only move, an un-owned row, an
			// un-learned custom move), which it posts to chat.
			// Restricted to owners/GMs (isEditable) so observers cannot roll on others' actors —
			// their click falls through to that handler and gets the move's text instead.
			// Registered below, behind the in-flight guard (_guardRollableClick).
			const rollFromClick = async ev => {
				// Don't intercept clicks on enabled inputs (e.g. editing a stat value).
				if (ev.target.tagName === "INPUT" && !ev.target.disabled && !ev.target.readOnly) return;
				// The "+STAT" chip beside a title rolls the move too: it reads as part of the same
				// label, so it answers like one.
				const chip = ev.target.closest(".stonetop-move-roll-chip");
				const rollable = ev.target.closest(".rollable")
					?? chip?.closest("li")?.querySelector(".rollable");
				if (!rollable || !this.isEditable) return;
				ev.stopPropagation();
				// AN EXPEDITION MOVE OPENS ITS OWN DOOR FIRST — Requisition's assets, Outfit's
				// load, Forage's guided step. That used to belong to the row handler below,
				// because the row's NAME was not the rollable: the die rolled and the name did
				// this, and the two were different answers to the same move. One door now, so it
				// has to be this one, or Requisition would open the stat picker its icon opened
				// and never the dialog its name did.
				if (this._openExpeditionMoveDoor(rollable.closest("li"))) return;
				// Guided move, the two stat pickers, then the roll prompt — the same ladder the
				// hotbar path walks. See _resolveMoveRollPrompts.
				const prompted = await this._resolveMoveRollPrompts(rollable, { shiftKey: ev.shiftKey });
				if (prompted === "handled" || prompted === "cancel") return;
				const handled = await this._stonetopCharacter.onRoll({ currentTarget: rollable }, prompted);
				// What rolling this move DOES beyond the roll — see MOVE_ROLL_EFFECTS. Only after
				// the roll actually happened, so a cancelled weapon/target prompt opens nothing:
				// that is the `"cancel"` half of onRoll's answer, which is truthy (nothing else may
				// run for this rollable) but is not a roll.
				if (handled && handled !== "cancel") await this._onRollableRolled(rollable);
				if (!handled) {
					const roll = rollable.dataset.roll;
					if (!roll) return;
					if (_STAT_KEYS.has(roll)) {
						// Stat roll (STR, DEX, etc.)
						await this._stonetopCharacter.onDirectStatRoll(roll, prompted);
					} else if ("ownDamage" in rollable.dataset) {
						// The character's own damage, with the weapon in hand (asked as Clash asks): at their
						// targets, or whoever they are fighting on the map, on the damage card whose Apply takes
						// the foe's armor off (combat/attack-flow.js#rollCharacterDamageAt).
						// Dealing it holding Readiness asks whether they went on the offense (p.216).
						await rollCharacterDamageAt(this.actor, { label: rollable.dataset.label ?? "Damage", shiftKey: ev.shiftKey });
					} else if (rollable.classList.contains("stonetop-follower-damage-roll")) {
						const followerType   = rollable.dataset.followerType ?? "";
						const followerName   = (rollable.dataset.followerName   ?? "").trim();
						const followerKind   = (rollable.dataset.followerKind   ?? "").trim();
						const followerPronoun = (rollable.dataset.followerPronoun ?? "").trim().toLowerCase().split(/[\s/]/)[0];
						const damageForm     = (rollable.dataset.damageForm     ?? "").trim();
						const possessive = { he: "his", she: "her", they: "their" }[followerPronoun] ?? "its";
						const formPart   = damageForm ? ` with ${possessive} ${damageForm}` : "";
						// The follower is who swings, so it names the damage window as well as the
						// card; the actor in hand is only the PC whose sheet this is. An animal
						// companion goes by its own name, every other follower as the PC's.
						const attacker = followerType === "animal"
							? (followerName || followerKind || "animal companion")
							: `${this.actor.name}'s ${followerName || { initiate: "initiate", beast: "beast", custom: "follower" }[followerType] || "crew"}`;
						const label = `${attacker} attacks${formPart}`;
						const card = rollable.closest(".stonetop-follower-card");
						const which = { ftype: card?.dataset.ftype ?? "", slug: card?.dataset.slug ?? "" };
						await this._rollFollowerCardDamage(which, {
							roll, baseRoll: rollable.dataset.baseRoll || roll, label, attacker,
							// The Swarm and Group-vs-group rows carry their own +N in the formula.
							seeded: !("numbersRoll" in rollable.dataset),
							shiftKey: ev.shiftKey,
						});
					} else {
						// A raw formula IS a damage roll (e.g. damage die "d8"), so it gets the damage
						// window rather than the move prompt, which asked it nothing upstream (see
						// _resolveMoveRollPrompts). Shift on the originating click skips it, exactly as it
						// skips the move prompt.
						// Still the character's own damage, and owed what the Damage button's is
						// (combat/attack-flow.js#rollCharacterDamageAt): shaken nerves and Dangerous on the
						// roll, and an unseen Fox or Ranger seen. No Battle Joy: a plain card is applied to
						// nobody, and blood is spilled when HP is lost (p.239, combat/battle-joy-offer.js).
						const label = rollable.dataset.label ?? roll;
						const rolled = await rollDamagePrompted(roll, this.actor, { label, rollMode: ownDamageMode(this.actor, ""), shiftKey: ev.shiftKey });
						if (rolled) await revealOnAttack(this.actor, label);
					}
				}
			};
			html[0].addEventListener("click", ev => this._guardRollableClick(ev, rollFromClick), true);

			// The whole basic/expedition row is tappable, not just its title.
			// The title and the "+stat" chip roll via the capture handler above
			// (which stopPropagation()s), so a click only reaches here when it lands
			// on empty row space, or on a row whose move does not roll.
			html.find(".stonetop-move-item").on("click", async ev => {
				if (!this.isEditable) return;
				// A tap on Defend's Readiness circles adjusts held Readiness — it must never
				// fall through to rolling the move (its own handler adjusts the pool). Nor may Big
				// Damn Hero's Leap in, whose whole point is that nobody rolls.
				if (ev.target.closest(".stonetop-move-readiness, .stonetop-leap-in")) return;
				const li     = ev.currentTarget;
				const nameEl = li.querySelector(".stonetop-move-name");
				if (!nameEl) return;

				// Expedition moves each do something on click: a bespoke dialog
				// (Requisition assets, Outfit), a guided step/roll modal, a direct
				// roll, or — failing those — posting the move text to chat. Shared with the
				// rollable handler above, which is where the same click lands when it is the
				// TITLE that was tapped rather than the empty space beside it.
				if (this._openExpeditionMoveDoor(li)) return;

				const rollable = li.querySelector(".rollable");
				// Re-dispatched with the Shift state rather than a bare `.click()`, which reports
				// `shiftKey: false` however the row was clicked — see the Moves tab's own
				// name-click above. Shift-clicking a move here is meant to skip the roll prompt.
				if (rollable) {
					rollable.dispatchEvent(new MouseEvent("click", {
						bubbles: true, cancelable: true, shiftKey: ev.shiftKey,
					}));
					return;
				}
				const { compendiumId } = nameEl.dataset;
				if (!compendiumId) return;
				const doc = await this._stonetopCharacter._moveRepo.getBasicMoveDocument(compendiumId);
				if (!doc) return;
				// Aid asks whom it helps and posts the card the GM answers on (pc-asks/). This list is
				// where a character's basic moves are, so it is where Aid is most often reached.
				if (await beginAid(this.actor, doc)) return;
				// Tickable for the same reason the Moves tab's name-click is: this is the move's
				// printed text, and a move that never rolls has nowhere else to record a choice.
				this._postPrintedMove(doc);
			});

			// Defend's Readiness circles (p.216). Clicking a circle sets held Readiness to
			// its position; clicking the highest filled one clears back to it (matching the
			// follower Loyalty/Readiness pips). stopPropagation so the tap doesn't bubble to
			// the row handler above and fire a Defend roll.
			html.find("button.stonetop-move-readiness-pip").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const idx     = Number(ev.currentTarget.dataset.index);
				const current = this._stonetopCharacter.defendReadiness;
				await this._renderAfterOwn(this._stonetopCharacter.setDefendReadiness(current === idx + 1 ? idx : idx + 1));
			});

			// Big Damn Hero's leap, beside Defend: no roll, Defend's 10+ applied, once per fight
			// (fight/hero-moves.js#leapIn). The fight ring carries the same button.
			html.find("button.stonetop-leap-in").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				ev.currentTarget.disabled = true;
				await this._renderAfter(leapIn(this.actor, { character: this._stonetopCharacter }));
			});

			// A post-death move's own buttons (move-group.hbs): what its rule costs or spends, and the rolls
			// it makes with a number of its own. The pre-roll window is this sheet's, so a Hurl or a Red Wrath
			// is asked what any other roll is asked. Disabled while it runs, so a double click is one spend.
			html.find("button.stonetop-move-action").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const btn = ev.currentTarget;
				const shiftKey = ev.shiftKey;
				btn.disabled = true;
				try {
					// Prepare a Welcome's lie-in-wait holds (combat/battle-holds.js#lieInWait); the rest are post-death.
					if (isLieInWaitAction(btn.dataset.moveAction)) await lieInWait(this.actor, btn.dataset.moveAction);
					else await runPostDeathAction(this.actor, btn.dataset.moveAction, {
						prompt: ({ title, offersFor }) => this._promptRollOptions({ shiftKey, title, offersFor }),
					});
				} catch (err) {
					console.error("Stonetop | a post-death move's button failed", err);
				} finally {
					btn.disabled = false;
				}
			});

			// Tough Love's card: call another PC on it, or clear one "once you two work it out".
			html.find("button.stonetop-tough-love-call").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const called = new Set(toughLoveHeld(this.actor).map(entry => entry.id));
				const others = partyCharacters({ exclude: this.actor.id, beside: this.actor }).filter(actor => !called.has(actor.id));
				if (!others.length) {
					ui.notifications?.info(localize("stonetop.fight.heroMoves.toughLove.nobody"));
					return;
				}
				const id = await pickPersonOnMap({
					options: others.map(actor => ({ id: actor.id, name: actor.name, actor })),
					title: HERO_MOVES.TOUGH_LOVE,
					hint: localize("stonetop.fight.heroMoves.toughLove.ask"),
					icon: "fa-hand-point-up",
					buttonLabel: localize("stonetop.fight.heroMoves.toughLove.callButton"),
					formatLabel: name => format("stonetop.fight.heroMoves.toughLove.callNamed", { other: name }),
				});
				const pc = others.find(actor => actor.id === id);
				if (pc && await callOut(this.actor, pc)) this.render(false);
			});
			html.find("button.stonetop-tough-love-clear").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				if (await workedItOut(this.actor, ev.currentTarget.dataset.pcId)) this.render(false);
			});

			// Up With People's card: converse with someone (a PC, a person with a sheet, or somebody named
			// here), and the NPC's "theirs" pip (./up-with-people.js).
			html.find("button.stonetop-up-with-people-converse").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const options = conversationPartners(this.actor);
				const id = await pickPersonOnMap({
					options,
					title: UP_WITH_PEOPLE,
					hint: localize("stonetop.upWithPeople.pickHint"),
					icon: "fa-comments",
					buttonLabel: localize("stonetop.upWithPeople.converseButton"),
					formatLabel: name => format("stonetop.upWithPeople.pickNamed", { name }),
				});
				if (!id) return;
				let partner = options.find(row => row.id === id && id !== SOMEONE_ELSE) ?? null;
				if (id === SOMEONE_ELSE) {
					const name = await promptForText({
						title: localize("stonetop.upWithPeople.nameTitle"),
						buttonLabel: localize("stonetop.upWithPeople.nameButton"),
						placeholder: localize("stonetop.upWithPeople.namePlaceholder"),
					});
					if (name) partner = { name, actor: null };
				}
				if (partner && await converse(this.actor, partner)) this.render(false);
			});
			html.find("button.stonetop-up-with-people-theirs").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				if (await toggleNpcRapport(this.actor)) this.render(false);
			});

			// A starred move used where the sheet cannot see it: cross off "Would-be" by hand. Asked
			// first, since nothing puts it back (WouldBeHeroAsterisk.js#asteriskMoveUsed).
			html.find("button.stonetop-asterisk-used").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const moveName = ev.currentTarget.dataset.moveName;
				const ok = await confirmOutcome({
					title:   moveName,
					content: `<p>${escHtml(format("stonetop.wouldBeHero.asteriskConfirm", { move: moveName }))}</p>`,
					yes:     { label: localize("stonetop.wouldBeHero.asteriskYes"), icon: "fa-star" },
					no:      { label: localize("stonetop.wouldBeHero.asteriskNo") },
				});
				if (ok && await asteriskMoveUsed(this.actor, moveName)) this.render(false);
			});
			// A homebrew playbook this world doesn't have, brought back from the copy the character
			// carries (GM only: it writes world Items).
			html.find("button.stonetop-playbook-restore").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!game.user?.isGM) return;
				const { restoreCarriedPlaybook } = await import("../../playbooks/homebrew-store.js");
				try {
					const item = await restoreCarriedPlaybook(this.actor);
					if (item) ui.notifications.info(`Restored ${item.name}. It's hidden from players' picker until you open the eye at the top of the Playbook Builder.`);
					this.render(false);
				} catch (err) {
					console.error("Stonetop | couldn't restore that playbook", err);
					ui.notifications.error(err?.message || "Couldn't restore the playbook.");
				}
			});
			// ...and put back when that was a mistake (WouldBeHeroAsterisk.js#restoreWouldBe).
			html.find("button.stonetop-would-be-restore").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const ok = await confirmOutcome({
					title:   localize("stonetop.wouldBeHero.restoreTitle"),
					content: `<p>${escHtml(localize("stonetop.wouldBeHero.restoreConfirm"))}</p>`,
					yes:     { label: localize("stonetop.wouldBeHero.restoreYes"), icon: "fa-rotate-left" },
					no:      { label: localize("stonetop.wouldBeHero.restoreNo") },
				});
				if (ok && await restoreWouldBe(this.actor)) this.render(false);
			});

			// -- Basic move hover panel --------------------------------------------
			// Runs for all users (not gated by isEditable).
			// We use a custom fixed panel rather than data-tooltip because the move
			// descriptions are rich HTML and Foundry's TooltipManager escapes content.

			// One floating panel per sheet instance; replace stale one on re-render.
			this._movePanel?.remove();
			if (getHoverDescriptionSetting("hoverDescriptionsBasicMoves")) {
				const panel = document.createElement("div");
				this._movePanel = panel;
				panel.className = "stonetop-basic-move-panel";
				panel.hidden = true;
				document.body.appendChild(panel);

				html.find(".stonetop-move-item").on("mouseenter", ev => {
					const li = ev.currentTarget;
					const descEl = li.querySelector(".stonetop-basic-move-desc");
					if (!descEl) return;
					const nameText = li.querySelector(".stonetop-move-name")?.textContent?.trim() ?? "";
					// Use DOM manipulation so nameText is never treated as HTML.
					const nameEl = document.createElement("strong");
					nameEl.className = "stonetop-basic-move-panel-name";
					nameEl.textContent = nameText;
					const descClone = descEl.cloneNode(true);
					panel.replaceChildren(nameEl, ...Array.from(descClone.childNodes));
					// The shared hover-panel pass: drop the collapsibles this panel can't open,
					// redraw the ◇/□ a move like Outfit is written with. Run on the PANEL rather
					// than on the clone because the spread above keeps the clone's children and
					// discards its `.stonetop-basic-move-desc` wrapper.
					prepareMoveHoverBody(panel);
					panel.hidden = false;
					const rect = li.getBoundingClientRect();
					panel.style.top   = `${Math.max(4, Math.min(rect.top, window.innerHeight - panel.offsetHeight - 8))}px`;
					panel.style.right = `${window.innerWidth - rect.left + 8}px`;
				}).on("mouseleave", () => {
					panel.hidden = true;
				});
			}

			// -- Move cross-reference tooltips ---------------------------------
			this._moveRefPanel?.remove();
			const showMoveRefHover = getHoverDescriptionSetting("hoverDescriptionsPlaybookMoves");
			let moveRefPanel = null;
			if (showMoveRefHover) {
				moveRefPanel = document.createElement("div");
				this._moveRefPanel = moveRefPanel;
				moveRefPanel.className = "stonetop-word-tooltip";
				moveRefPanel.hidden = true;
				document.body.appendChild(moveRefPanel);
			}

			// Link move names inside move prose. Sheet-only, and it runs before the glyph pass
			// below so a wrapped glyph can never land inside a freshly-made move-ref link.
			html.find(".stonetop-item-description").each((_, el) => {
				if (el.dataset.moveRefsEnriched) return;
				el.dataset.moveRefsEnriched = "1";
				enrichMoveRefsInEl(el);
			});
			// Render inline glyphs (◇ Conduit tracks, ○ marks, □ boxes, ▶ arrows) as SVG across
			// every read-only container. The list is shared with onboarding, chat and the item
			// sheets — see GLYPH_TEXT_CONTAINERS, which is also where the display-only rule that
			// keeps a <textarea>'s value safe is written down.
			wrapGlyphTextContainers(html[0]);

			// Fold the long, secondary "Consequences" section behind a collapsible heading
			// (like the basic-moves sidebar groups), defaulting to collapsed. It lives inside
			// the card's authored back HTML, so we wrap it at render time: the
			// <h3>Consequences</h3> becomes a clickable summary and everything after it (until
			// the next heading) folds into the body. Expanded state is per-user/per-actor and
			// persisted, so marking a consequence — which re-renders the sheet — doesn't refold
			// it. This runs on the BACK body, and also on the FRONT body of the cards that
			// surface their Consequences there (Hec'tumel / Redwood — see showFrontConsequences);
			// the front-only view and the spread's back panel are mutually exclusive, so the same
			// `${slug}:consequences` fold id is never in the DOM twice at once. Runs before the
			// masonry below so cards are measured at their folded height.
			html[0].querySelectorAll(".stonetop-arcanum-side--back .stonetop-arcanum-body, .stonetop-arcanum-side--front .stonetop-arcanum-body").forEach(body => {
				const slug = body.closest(".stonetop-arcanum-card")?.dataset.slug;
				if (!slug) return;
				const isFront = !!body.closest(".stonetop-arcanum-side--front");
				// Fold stops at the next heading or at template-appended siblings (the back
				// move trigger / "Add as follower" button that follow the authored HTML),
				// so folding the last section never swallows them.
				const isFoldBoundary = n => n.nodeType === 1 && (
					n.tagName === "H3" ||
					n.classList.contains("stonetop-arcanum-move-trigger") ||
					n.classList.contains("stonetop-arcanum-summon")
				);
				let foldedConsequences = false;
				for (const heading of [...body.children].filter(n => n.tagName === "H3")) {
					if (heading.textContent.trim().toLowerCase() !== "consequences") continue;

					// Everything from just after the heading up to the next boundary is the fold body.
					const bodyNodes = [];
					for (let n = heading.nextSibling; n && !isFoldBoundary(n); ) {
						const next = n.nextSibling;
						bodyNodes.push(n);
						n = next;
					}

					const id = `${slug}:consequences`;
					const expanded = this._expandedArcanaContent?.has(id);
					const fold = document.createElement("div");
					fold.className = `stonetop-arcanum-foldable${expanded ? "" : " is-collapsed"}`;
					fold.dataset.section = id;
					const summary = document.createElement("div");
					summary.className = "stonetop-arcanum-foldable-summary";
					summary.setAttribute("role", "button");
					summary.setAttribute("tabindex", "0");
					summary.setAttribute("aria-expanded", String(!!expanded));
					const foldBody = document.createElement("div");
					foldBody.className = "stonetop-arcanum-foldable-body";

					heading.replaceWith(fold);
					summary.appendChild(heading);      // move the heading into the summary
					bodyNodes.forEach(n => foldBody.appendChild(n));
					fold.append(summary, foldBody);
					foldedConsequences = true;
				}

				// With the section now surfaced below the front text, the front's own pointer
				// "mark a consequence (see reverse)" should read "(see below)". Only rewrite when
				// the fold is actually present (front-only view); in a spread the front keeps
				// "(see reverse)" pointing at the visible back panel. Scoped to the description
				// prose so the unlock's "(see reverse)" pointers (to spells / named moves) are
				// left alone.
				if (isFront && foldedConsequences) {
					const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_TEXT);
					for (let node = walker.nextNode(); node; node = walker.nextNode()) {
						if (!node.nodeValue.includes("(see reverse)")) continue;
						if (node.parentElement?.closest(".stonetop-arcanum-unlock-lead, .stonetop-arcanum-unlock-list, .stonetop-arcanum-foldable")) continue;
						node.nodeValue = node.nodeValue.replace(/\(see reverse\)/g, "(see below)");
					}
				}
			});

			// Toggle a "Consequences" fold (see above). Tracks EXPANDED ids since these
			// default collapsed; persisted per-user/per-actor.
			const toggleArcanaFold = summary => {
				const fold = summary.closest(".stonetop-arcanum-foldable");
				const id   = fold?.dataset.section;
				if (!id) return;
				const collapsed = fold.classList.toggle("is-collapsed");
				summary.setAttribute("aria-expanded", String(!collapsed));
				const set = (this._expandedArcanaContent ??= new Set());
				if (collapsed) set.delete(id); else set.add(id);
				this._persistArcanaContent();
			};
			html[0].addEventListener("click", ev => {
				const summary = ev.target.closest(".stonetop-arcanum-foldable-summary");
				if (!summary) return;
				ev.stopPropagation();
				toggleArcanaFold(summary);
			}, true);

			// Three card grids, all packed by the shared masonry helper (utils/masonry.js): it
			// owns the card capture, the per-width guard, the ResizeObserver and the teardown,
			// so only the placement itself is written per grid.
			(this._masonries ??= []).forEach(m => m.disconnect());
			this._masonries = [];

			// Arcana: lay cards out by measured height, preserving authored order. A both-sides
			// "spread" card (front | back) spans the full grid width; the narrower front-only
			// cards pack two-up. The cards are walked into ordered segments — each spread its own
			// full-width segment, and each run of consecutive narrow cards into a two-column
			// block. A short card never leaves a big row-gap beside a tall one.
			//
			// No layoutKey: the wide-promotion below judges each card against the width it
			// actually rendered at, so this grid's layout varies continuously with width.
			const packArcanaMasonry = createPacker({
				cards: ".stonetop-arcanum-card",
				// Reset to a flat grid (narrow cards fall back to one track) and clear any
				// prior width-promotion, so every front-only card measures at its narrow,
				// one-column width — the width the "too tall" test below judges it at.
				reset: (grid, cards) => {
					for (const card of cards) card.classList.remove("stonetop-arcanum-card--wide");
					grid.replaceChildren(...cards);
				},
				place: (cards) => {
					if (!cards[0].offsetHeight) return null; // not measurable yet (tab still hidden)

					// Measure every card at its narrow width in one pass (reads before any style
					// write, so no per-card reflow), then promote any front-only card that renders
					// more than twice as tall as it is wide to span the full grid width: an
					// over-long arcanum reads better as one short, wide card than a skinny
					// sliver. Genuine both-sides spreads are already full-width and left alone.
					// Skip the promotion when the normal masonry column is already comfortably
					// wide; at that point the card should stay in the balanced column flow.
					const WIDE_PROMOTION_MAX_COLUMN_PX = 460;
					const measured = cards.map(card => ({ card, h: card.offsetHeight, w: card.offsetWidth }));
					const heights = new Map();
					for (const { card, h, w } of measured) {
						heights.set(card, h);
						if (card.classList.contains("stonetop-arcanum-card--spread")) continue;
						if (h > w * 2 && w < WIDE_PROMOTION_MAX_COLUMN_PX) card.classList.add("stonetop-arcanum-card--wide");
					}

					// Walk cards into ordered segments: a full-width card (a spread, or one
					// promoted wide above) stands alone; consecutive narrow cards accumulate into
					// a two-column array to balance.
					// A collapsed card is clamped to a header + lead, so it always packs as a
					// narrow one-column card — even a spread, whose full-width span is dropped
					// (both in CSS and here) while collapsed.
					const isFullWidth = card =>
						!card.classList.contains("is-collapsed") &&
						(card.classList.contains("stonetop-arcanum-card--spread") ||
						 card.classList.contains("stonetop-arcanum-card--wide"));
					const segments = [];
					let run = null;
					for (const card of cards) {
						if (isFullWidth(card)) {
							run = null;
							segments.push(card);
						} else {
							if (!run) segments.push(run = []);
							run.push(card);
						}
					}

					return segments.map(seg => {
						if (!Array.isArray(seg)) return seg; // a full-width card (spread or promoted)
						const block = document.createElement("div");
						block.className = "stonetop-arcana-masonry";
						const cols = makeColumns(2, "stonetop-arcana-col");
						packShortest(seg, cols, card => heights.get(card) ?? card.offsetHeight);
						block.append(...cols);
						return block;
					});
				},
			});
			// Collapsing / expanding a card changes its height but not the grid width, so the
			// width-guarded observer won't re-balance the two columns on its own.
			this._repackArcana = this._wireMasonry(packArcanaMasonry, ".stonetop-arcana-grid", html);

			// Special moves: distribute the few, variable-height cards ROW-MAJOR into as many
			// equal-width column tracks as the tab is wide enough to hold (card i → column i % N).
			// Unlike CSS multi-column — which balances by height and, with only a handful of
			// cards, can leave a right-hand column holding more rows than one to its left — this
			// keeps the fill strictly left-weighted while each track stays a tight,
			// natural-height stack.
			const SPECIAL_MOVE_COLS = { minPx: 280, gapPx: 12 };
			const packSpecialMoves = createPacker({
				cards: ".stonetop-special-move-card",
				layoutKey: width => fitColumns(width, SPECIAL_MOVE_COLS),
				place: (cards, width) => {
					const cols = makeColumns(
						Math.min(cards.length, fitColumns(width, SPECIAL_MOVE_COLS)),
						"stonetop-special-move-col");
					cards.forEach((card, i) => cols[i % cols.length].appendChild(card));
					return cols;
				},
			});
			this._wireMasonry(packSpecialMoves, ".stonetop-special-move-grid", html);

			// Moves: the same problem the arcana grid has, and the same answer. CSS multi-column
			// never bin-packs, so a card taller than the balanced column height starts the next
			// column and everything after it stacks BELOW it there — leaving the column to its
			// left half empty (the Lightbearer's "Invoke the Sun God" starting column 2, so
			// "Purifying Flames" lands under it while "Consecrated Flame" sits alone on the left).
			// Width numbers match `column-width` / `column-gap` / `column-count` on
			// .stonetop-move-group .items-list; keep them in step.
			const MOVE_COLS = { minPx: 240, gapPx: 16, max: 4 };
			const packMoveMasonry = createPacker({
				cards: ".stonetop-item",
				layoutKey: width => fitColumns(width, MOVE_COLS),
				// Back to the flat CSS-column list first, so every card measures at one
				// column's width — the width it will have in a packed track, so the heights
				// we balance on are the heights it will actually render at.
				reset: (list, cards) => {
					list.classList.remove("is-packed");
					list.replaceChildren(...cards);
				},
				place: (cards, width, list) => {
					// A card hidden by "Hide un-learned moves" or by an active search measures 0.
					// Those are kept OUT of the balance (they take no room) but stay in the tree,
					// parked at the end, so the next pack still sees them — the search re-runs
					// this whenever the visible set changes.
					const heights = new Map(cards.map(card => [card, card.offsetHeight]));
					const visible = cards.filter(card => heights.get(card) > 0);
					if (!visible.length) return null; // nothing measurable yet (tab still hidden, or all filtered out)

					const colCount = Math.min(visible.length, fitColumns(width, MOVE_COLS));
					// One column is what the flat list already is; leave it in CSS's hands rather
					// than wrapping a single track around it.
					if (colCount < 2) return cards;

					const tracks = makeColumns(colCount, "stonetop-move-col", "li").map(track => {
						const inner = document.createElement("ul");
						inner.className = "stonetop-move-col-list";
						track.appendChild(inner);
						return track;
					});
					packShortest(visible, tracks, card => heights.get(card),
						(track, card) => track.firstChild.appendChild(card));
					tracks.at(-1).firstChild.append(...cards.filter(card => !heights.get(card)));
					list.classList.add("is-packed");
					return tracks;
				},
			});
			// Filtering the tab (typing in the Moves search, clearing it, Escape) changes which
			// cards have height without changing any list's width, so the width guard would hold
			// the stale packing; the search's onFilter calls this back. Wired here rather than at
			// the wireTabSearch call above because that runs before this packer exists; the
			// callback only ever fires on user input, long after both.
			this._repackMoves = this._wireMasonry(
				packMoveMasonry, ".tab.moves .stonetop-move-group .items-list", html);

			if (showMoveRefHover) {
				let _moveRefHovered = null;
				html.find(".stonetop-move-ref").on("mouseenter", async ev => {
					const anchor = ev.currentTarget;
					_moveRefHovered = anchor;
					const name = anchor.dataset.moveName;
					const desc = await fetchMoveRef(name);
					if (_moveRefHovered !== anchor || !desc) return;
					moveRefPanel.innerHTML =
						`<p class="stonetop-word-tooltip-name">${name}</p>` +
						`<div class="stonetop-word-tooltip-desc">${desc}</div>`;
					// The same hover-panel pass the basic-move panel gets: collapsibles this
					// tooltip can't open go, and the glyphs are redrawn. This body is written
					// straight from a compendium description, so it never went past the sheet's
					// own pass below.
					prepareMoveHoverBody(moveRefPanel);
					moveRefPanel.hidden = false;
					const ar = anchor.getBoundingClientRect();
					const pr = moveRefPanel.getBoundingClientRect();
					let top  = ar.top - pr.height - 6;
					let left = ar.left;
					if (top < 8) top = ar.bottom + 6;
					left = Math.max(8, Math.min(left, window.innerWidth - pr.width - 8));
					moveRefPanel.style.top  = `${top}px`;
					moveRefPanel.style.left = `${left}px`;
				}).on("mouseleave", () => {
					_moveRefHovered = null;
					moveRefPanel.hidden = true;
				});
			}

			// Details-tab Relationships: hearts + notes stay interactive in normal view
			// (a live affinity tracker, adjusted during play, not an authoring step).
			// Wired ABOVE the editability gate because the helper's column drag-resize and
			// click-to-sort are VIEW features — a non-owner reading someone else's sheet
			// still gets them, exactly as they do on the NPC and steading sheets. The
			// `editable` flag is what gates the writes.
			wireRelationshipTable(html[0], this.actor, { editable: this.isEditable });
			// Same split for the board: the Table/Board toggle is a view feature and wires
			// for everyone; only the lane controls are gated on `editable`.
			wireRelationshipBoard(html[0], this.actor, { editable: this.isEditable });
			// Click a name to open that actor's sheet, hover a portrait for a full-size
			// preview. Ungated: neither writes anything, and both serve a player reading a
			// sheet they can't edit. Covers whichever of the two views is rendered.
			wireRelationshipLinks(html[0]);

			// Followers tab, a follower card's face: hovering a real portrait pops the
			// enlarged copy, and clicking opens the People of Stonetop gallery to (re)assign
			// one. Wired here, ABOVE the editability gate below, because the preview belongs
			// to every viewer for the same reason the relationship portraits' does — looking
			// at a face is not an edit, and a player reading a sheet they can't edit is
			// exactly who most wants a better look at it.
			//
			// The --editable class marks a portrait that DOES something on a tap, in either
			// mode; which of the two it does is data-portrait-mode, and the writing routes
			// (the gallery, the framer) carry their own isEditable check in getData, where the
			// class and the tabindex are decided together. So the pointer path and the keyboard
			// path are gated by one fact, in one place, and this call site needs no second check.
			wireAvatarPreview(html[0], ".stonetop-follower-portrait-img");
			const pickFollowerPortrait = ev => {
				const portrait = ev.target.closest?.(".stonetop-follower-portrait--editable");
				if (!portrait) return;
				ev.preventDefault();
				ev.stopPropagation();
				// The two pips sit inside the portrait and do their own job instead of the
				// gallery's. Checked after the portrait lookup so they inherit the same guards,
				// and each carries tabindex="-1" so neither takes the card's tab stop.
				if (ev.target.closest?.(".stonetop-follower-portrait-frame")) {
					this._onFollowerPortraitFrame(portrait);
					return;
				}
				if (ev.target.closest?.(".stonetop-follower-portrait-tokenize")) {
					this._onFollowerTokenize(portrait);
					return;
				}
				// Reading the card, a tap enlarges the face; editing it — or with no face yet to
				// enlarge — it opens the gallery. Stated as an attribute rather than inferred
				// from what else is on the card: the crop pip is now drawn in both modes, so
				// nothing in the DOM distinguishes them any more.
				if (portrait.dataset.portraitMode === "pick") this._onFollowerPortraitPick(portrait);
				else this._onFollowerPortraitView(portrait);
			};
			html[0].addEventListener("click", pickFollowerPortrait, true);

			// The same two things, for the faces on a group follower's ROSTER — the crew's named
			// individuals and anonymous members, and a custom group's members. A separate wiring
			// rather than a widened selector because a roster row resolves its store from
			// (roster kind, slug, index) where a card resolves its from (ftype, slug); pooling
			// them would mean one handler branching on which dataset it found. The hover preview
			// IS pooled, though — wireAvatarPreview joins selectors into one listener pair.
			wireAvatarPreview(html[0], ".stonetop-roster-avatar-img");
			const pickRosterAvatar = ev => {
				const avatar = ev.target.closest?.(".stonetop-roster-avatar--editable");
				if (!avatar) return;
				ev.preventDefault();
				ev.stopPropagation();
				if (avatar.dataset.portraitMode === "pick") this._onRosterAvatarPick(avatar);
				else this._onRosterAvatarView(avatar);
			};
			html[0].addEventListener("click", pickRosterAvatar, true);

			// Every follower on this sheet becomes an `npc` Actor, made here rather than at each of
			// the dozen places a follower can arrive from (the walkthrough, a converted monster or
			// NPC, a possession, an arcana summon, the onboarding dialog's animal companion, crew
			// and initiates). All of them end in a render of this sheet, and this is the first
			// point at which a card is finished enough to become an actor: its numbers come from
			// the playbook and the override passes, not from the raw flags.
			//
			// Fired and forgotten. Nothing on screen waits for it — the cards are already drawn —
			// and the write it makes at the end re-renders the sheet with the links in place. It
			// does nothing at all once every follower has one, which is the state after the first
			// pass; see ensureFollowerActors for the rest of the guards.
			//
			// Its companion keeps that actor MATCHING the card afterwards. Making it once was not
			// enough: a follower renamed or given a portrait later kept the name and the stand-in
			// disc on their NPC and on the token dropped onto a scene. Same call site for the same
			// reason — a card can be edited from a dozen places, and all of them end here.
			//
			// Both carry their own guards, and both get a `.catch` here as well: a fire-and-forget
			// promise with nothing attached turns any throw they ever grow into an unhandled
			// rejection on every render of this sheet, which is a console warning nobody connects
			// to the sheet in front of them.
			const followerSnapshots = [...(this._followerDragData?.values() ?? [])];
			ensureFollowerActors(this.actor, followerSnapshots)
				.catch(err => console.error("Stonetop | follower actor creation failed", err));
			syncFollowerActors(this.actor, followerSnapshots)
				.catch(err => console.error("Stonetop | follower actor sync failed", err));
			// A group member placed on their own keeps the group's max HP, armor and damage (group-member-actors.js).
			syncGroupMemberActors(this.actor, followerSnapshots)
				.catch(err => console.error("Stonetop | group member sync failed", err));
			// The crew's NAMED members are people of their own, beside the crew's group actor: each
			// gets a Person in Followers, kept in step both ways (crew-people.js). In that order, so a
			// member named this render is linked before anything tries to sync them.
			ensureCrewMemberPeople(this.actor)
				.then(() => syncCrewMemberPeople(this.actor))
				.catch(err => console.error("Stonetop | crew member People failed", err));

			// The token's HP bar reads the PERSISTED max and combat reads the PERSISTED armor,
			// neither of which the sheet itself ever does. Same call site and the same
			// fire-and-forget shape as the follower sweeps above, for the same reason: every route
			// that can move either number (a level, a Marshal's marked move, a Thrall's Marks, an
			// insert's penalty; equipping a shield, an arcanum's cloak, a move's bonus) ends in a
			// render of this sheet. ONE write for both: they go stale together on the first open
			// of an existing character, and two updates would mean two broadcasts and two more
			// renders racing on the same document.
			this._syncStoredDerived()
				.catch(err => console.error("Stonetop | derived vitals mirror failed", err));

			// Followers tab: drag a card onto the canvas to put that follower on the map as a
			// token (module/hooks/FollowerDrop.js turns the payload below into an Actor).
			// Ungated, like the steading's NPC-row drag: dragging writes nothing here, and what
			// a drop is allowed to do is gated at the far end by the core token/actor
			// permissions — not by whether this viewer may edit the sheet.
			html[0].addEventListener("dragstart", (ev) => {
				const card = ev.target.closest?.(".stonetop-follower-card[data-ftype]");
				if (!card || !ev.dataTransfer) return;
				// A drag that begins inside a control is that control's own: dragging a value out
				// of a number field, or selected text out of a textarea, must not be hijacked into
				// dropping a token. The grip and the rest of the card body still start the drag.
				if (ev.target.closest?.("input, textarea, select, button, a, [contenteditable]")) return;
				// A roster row places that ONE member, as an NPC of their own (group-member-actors.js); the rest of
				// a group's card places the group.
				const member = ev.target.closest?.("[data-member-follower]");
				// A fallen member stays on the roster only to keep the group's floor: nobody to put on the map.
				if (member?.classList.contains("is-dead")) { ev.preventDefault(); ev.stopPropagation(); return; }
				const memberPayload = member ? this._groupMemberDragPayload(member, card) : null;
				if (memberPayload) {
					ev.stopPropagation();
					ev.dataTransfer.setData("text/plain", JSON.stringify(memberPayload));
					ev.dataTransfer.effectAllowed = "copy";
					return;
				}
				const payload = this._followerDragData?.get(`${card.dataset.ftype}:${card.dataset.slug ?? ""}`);
				if (!payload) { ev.preventDefault(); return; }
				ev.stopPropagation();
				ev.dataTransfer.setData("text/plain", JSON.stringify(payload));
				ev.dataTransfer.effectAllowed = "copy";
			});

			// The fold caret on every section heading. Two shapes count as a heading
			// here: the row that pairs a title with its edit pencil, and a bare title
			// (Inventory's columns, the Moves tab's groups) where the caret sits inside
			// the title itself. Listing both lets one wiring serve them — `closest`
			// resolves nearest-first, so a caret beside a pencil finds its row while one
			// inside a title finds the title. Above the isEditable guard on purpose:
			// folding is a reading preference, and a player reading another PC's sheet
			// (or their own in play mode) wants it just as much.
			// `.stonetop-moves-collapsible` is in the list as a STOP, not an anchor: a
			// sidebar move group has no caret of its own (clicking its title already
			// folds it), but the sidebar lays Roll Modifier and those groups out as one
			// flat run, so without it the Roll Modifier fold would swallow them all.
			this._wireSectionCollapse(html,
				".stonetop-details-heading-row, .stonetop-move-group-title, .stonetop-moves-collapsible");

			// The Preferences tab. Above the isEditable guard with the fold carets and for the same
			// reason: nothing on that tab is actor data, so a player looking at a locked sheet - or
			// at somebody else's - still gets to set their own font size from it.
			this._wirePreferences(html);

			// Strengthen Your Bond and, for a follower of the whole party, Spend Loyalty: above the guard,
			// since any PC may move such a follower's Loyalty (p.464; _wireFollowerBond).
			this._wireFollowerBond(html);

			// The Arcana tab's Show back / Show both: above the guard, since they write only the VIEWER's
			// own user flags (a reading preference), so an Observer with the peek setting on can use
			// the buttons they are shown (A18).
			this._wireArcanaViewToggles(html);

			if (!this.isEditable) return;

			// Details-tab per-section edit pencils: toggle just that section's edit
			// state, independent of the global header-wrench edit mode.
			this._wireSectionEditToggle(html, ".stonetop-details-section-edit-toggle");

			// Arcana-tab per-section edit pencils (Major / Minor). Same mechanism; the
			// pencil sits in the collapsible section's summary, so its capture-phase
			// handler stops the click before the collapse toggle sees it.
			this._wireSectionEditToggle(html, ".stonetop-arcana-section-edit-toggle");

			// The "needs your input" hand on a move card (shown when a budgeted move still
			// has unspent picks) is a one-tap shortcut into moves-edit — same as hitting the
			// section pencil — so the player can make the pending pick immediately. Open-only:
			// it never toggles edit OFF (the hand only shows while a choice is outstanding).
			const openMovesEditFromHand = ev => {
				const hand = ev.target.closest(".stonetop-move-choice-needed");
				if (!hand) return;
				ev.preventDefault();
				ev.stopPropagation();
				if (this.isSectionEditable("moves")) return; // already editable — nothing to do
				this._editingSections.add("moves");
				this._onSectionEditOpened("moves");
				this.render(false);
			};
			html[0].addEventListener("click", openMovesEditFromHand, true);

			// The stat-choice hand on an Improved/Superior Stat card whose stat was never
			// chosen: open the +1 picker straight away for the first unfilled owned instance
			// (a repeatable move can have several). Distinct from the budgeted-move hand above
			// because there's no on-card control to pick a stat — it needs the dialog.
			const fillStatChoiceFromHand = async ev => {
				const hand = ev.target.closest(".stonetop-move-stat-choice-needed");
				if (!hand) return;
				ev.preventDefault();
				ev.stopPropagation();
				const itemId = hand.closest("[data-item-id]")?.dataset.itemId;
				const item = itemId ? this.actor.items.get(itemId) : null;
				if (!item) return;
				const choices = this.actor.getFlag(STONETOP_SCOPE, "improvedStatChoices") ?? {};
				const unfilled = this.actor.items.find(i =>
					i.type === "move" && i.name === item.name && i.system?.cap != null && !choices[i.id]);
				if (unfilled) await this._promptFillStatIncrease(unfilled);
			};
			html[0].addEventListener("click", fillStatChoiceFromHand, true);

			// The hand on a card whose background answer is the player's to pick and still empty
			// (the Witch Hunter's Well Versed topic): ask it (_askBackgroundAnswers).
			const askBackgroundAnswerFromHand = async ev => {
				const hand = ev.target.closest(".stonetop-move-background-answer-needed");
				if (!hand) return;
				ev.preventDefault();
				ev.stopPropagation();
				await this._askBackgroundAnswers();
			};
			html[0].addEventListener("click", askBackgroundAnswerFromHand, true);

			// Followers tab: per-card, per-section edit pencils. Same per-section toggle
			// mechanism, keyed on `follower-<section>:<ftype>:<slug>`; opening a text
			// section (name/moves/notes) focuses its input.
			this._wireSectionEditToggle(html, ".stonetop-follower-edit, .stonetop-follower-done");
			if (this._pendingFollowerFocus) {
				const m = /^follower-(\w+):([^:]*):(.*)$/.exec(this._pendingFollowerFocus);
				this._pendingFollowerFocus = null;
				if (m) {
					const [, field, ftype, slug] = m;
					const el = html.find(`[data-field="${field}"][data-ftype="${ftype}"][data-slug="${slug}"]`)[0];
					if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) { el.focus(); el.select(); }
				}
			}

			// A homebrew insert's move list with a pick still owed is open without edit mode (the
			// Stranger's first monster move, right after Otherkin; CharacterHomebrewInserts `pickable`).
			// Its boxes take the move handler then too; in edit mode the block below binds every box.
			if (!this.hasActiveEdits) {
				html.find(".stonetop-hb-insert .stonetop-move-check:not([disabled]), .stonetop-hb-insert .stonetop-repeat-check:not([disabled])")
					.on("change", this._onMoveCheck.bind(this));
			}
			// The Details-tab change handlers below are wired whenever any section is
			// editable — either the global wrench or an individual section pencil.
			if (this.hasActiveEdits) {
				html.find("[name=stonetop-background]").on("change", this._onBackgroundChange.bind(this));
				html.find("[name=stonetop-instinct]").on("change", ev => {
					html.find(".stonetop-instinct-custom-word, .stonetop-instinct-custom-desc").val("");
					this._stonetopCharacter.instinct.select(ev.currentTarget.value);
				});
				this._wireInstinctWriteIn(html, {
					word: ".stonetop-instinct-custom-word", desc: ".stonetop-instinct-custom-desc",
					radios: "[name=stonetop-instinct]", save: value => this._stonetopCharacter.instinct.select(value),
				});
				// The temporary Instinct (until the next Level Up): its text and where it came from.
				// A blank text removes it.
				html.find(".stonetop-instinct-temporary-value, .stonetop-instinct-temporary-source").on("change", () => {
					this._stonetopCharacter.instinct.setTemporary(
						html.find(".stonetop-instinct-temporary-value").val(),
						html.find(".stonetop-instinct-temporary-source").val());
				});
				html.find(".stonetop-appearance-radio").on("change", this._onAppearanceChange.bind(this));
				// Written-in appearance lines, the same trade the Instinct pair makes just above:
				// each line holds ONE value, so ticking a suggestion empties that row's write-in
				// box and typing in it unticks the row's radios. Scoped to the row (data-line),
				// since all four rows are on screen together.
				html.find(".stonetop-appearance-custom").on("change", this._onAppearanceCustomChange.bind(this));
				// A different region asks a different question, so its answer starts empty (as onboarding does).
				html.find("[name=stonetop-origin]").on("change", ev => {
					const origin = this._stonetopCharacter.origin;
					const region = ev.currentTarget.value;
					return origin.select(region, region !== origin.selected ? { answer: "" } : {});
				});
				html.find(".stonetop-origin-name-check").on("change", this._onOriginNameClick.bind(this));
				// A homebrew playbook's question for the place, and the place a player wrote in.
				html.find(".stonetop-origin-answer").on("change", ev => this._stonetopCharacter.origin.setAnswer(ev.currentTarget.value));
				// A homebrew playbook's advances, marked by hand ("mark one of the following before play").
				html.find(".stonetop-advancement-check").on("change", this._onAdvanceCheck.bind(this));
				html.find(".stonetop-origin-place").on("change", ev => this._stonetopCharacter.origin.setPlace(ev.currentTarget.value));
				// A regular move check and a repeatable-move check run the identical
				// add/remove-plus-prompts flow, so both bind to the one handler.
				html.find(".stonetop-move-check, .stonetop-repeat-check").on("change", this._onMoveCheck.bind(this));
				html.find(".stonetop-bg-choice").on("change", this._onBgChoiceChange.bind(this));
			}
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-item-resource-check");
				if (!btn) return;
				ev.stopPropagation();
				ev.stopImmediatePropagation();
				if (btn.classList.contains("stonetop-bg-resource-check")) {
					this._onBackgroundResourceChange({ currentTarget: btn });
				} else if (btn.dataset.moveName !== undefined) {
					this._onMoveResourceChange({ currentTarget: btn });
				} else {
					this._onPossessionUseChange({ currentTarget: btn });
				}
			}, true);
			// Beast-Bonded markable actions stay interactive in normal view (marked
			// during play as levels unlock more), not just under the edit pencil.
			html.find(".stonetop-bg-action-check").on("change", this._onBackgroundActionCheck.bind(this));
			// The Itinerant Mystic's Enigma, beside its track (enigma.js).
			html.find(".stonetop-enigma-return").on("click", this._onEnigmaReturn.bind(this));
			html.find(".stonetop-enigma-wander").on("click", this._onEnigmaWander.bind(this));
			html.find(".stonetop-wild-ways-xp").on("click", this._onWildWaysXp.bind(this));
			html.find(".stonetop-inventory-item-check").on("change", this._onInventoryItemCheck.bind(this));
			html.find(".stonetop-regular-pool-btn, .stonetop-small-pool-display").on("change", this._onInventoryPoolEdit.bind(this));
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-inventory-resource-btn");
				if (!btn) return;
				this._onInventoryResource({ currentTarget: btn });
			}, true);
			html.find(".stonetop-inv-add-btn").on("click", this._onAddInventoryItem.bind(this));
			html.find(".stonetop-inv-delete").on("click", this._onDeleteCustomInventoryItem.bind(this));
			html.find(".stonetop-inv-remove-special").on("click", this._onRemoveSpecialItem.bind(this));
			html.find(".stonetop-inv-harvest").on("click", this._onHarvestProvisions.bind(this));
			// Identifying artifacts (Book I pp.430-431): the player's magnifier rolls, the GM's
			// mask hands the thing over (or hides it in the first place).
			html.find(".stonetop-inv-artifact-identify").on("click", ev =>
				this._onArtifactIdentify(ev.currentTarget.dataset.ownedId, { shiftKey: ev.shiftKey }));
			html.find(".stonetop-inv-artifact-gm").on("click", ev =>
				this._onArtifactGmControl(ev.currentTarget.dataset.ownedId));
			// And the caret that unfolds a row's write-up. Tracks the rows left OPEN, since
			// these fold shut by default; persisted per user, per actor.
			this._wireCollapsible(html, {
				summarySel:     ".stonetop-inv-lore-toggle",
				collapsibleSel: ".stonetop-inv-artifact-fold",
				getSet:         () => (this._expandedItemLore ??= new Set()),
				persist:        () => this._persistItemLore(),
				tracksExpanded: true,
			});
			html.find(".stonetop-possession-check").on("change", this._onPossessionCheck.bind(this));
			html.find(".stonetop-possession-custom-remove").on("click", this._onRemoveCustomPossession.bind(this));
			html.find(".stonetop-possession-custom-add").on("click", this._onAddCustomPossession.bind(this));
			// The Marshal's personal symbol, displayed: crew +1 Loyalty (max 3). Disabled for the
			// write so a double click cannot count twice; the render that follows redraws it, and
			// _renderAfter reports the write if it fails (and never rethrows, so the button comes back).
			html.find(".stonetop-personal-symbol-btn").on("click", async ev => {
				const btn = ev.currentTarget;
				if (btn.disabled) return;
				btn.disabled = true;
				await this._renderAfter(displayPersonalSymbol(this.actor));
				btn.disabled = false;
			});
			// The sacred pouch's row (sacred-pouch.js): an entry taken out (discarded, inflicted, a power
			// lost), and the downtime refill. Disabled for the ask, as the symbol's button is.
			const pouchAction = run => async ev => {
				const btn = ev.currentTarget;
				if (!this.isEditable || btn.disabled) return;
				btn.disabled = true;
				try {
					await run(btn);
				} finally {
					btn.disabled = false;
					this.render(false);
				}
			};
			html.find(".stonetop-pouch-slot-remove").on("click", pouchAction(btn => takeFromPouch(this.actor, btn.dataset.slotId)));
			html.find(".stonetop-pouch-replenish").on("click", pouchAction(() => replenishPouch(this.actor)));
			html.find(".stonetop-possession-sub-check").on("change", this._onPossessionSubCheck.bind(this));
			// Weapons-of-war ◇/□ rows: ticking a diamond picks the weapon (a sub-choice) and
			// marks it carried in one move — the pick IS the load mark.
			html.find(".stonetop-possession-choice-gear-check").on("change", this._onPossessionChoiceGearCheck.bind(this));
			// The inline ammo track ("○ low ammo, ○ all out") has to live INSIDE the row's
			// label span so it flows and wraps with the weapon's line — but that means its
			// status WORDS are non-interactive content inside a <label>, so clicking one
			// forwards to the label's first labelable descendant: the ◇ carry mark. Reading
			// the ammo status would silently change the character's load. The circles are
			// <button>s (interactive content, never forwarded), so cancelling the label's
			// activation here leaves the track working and only makes its words inert.
			html[0].addEventListener("click", ev => {
				if (ev.target.closest(".stonetop-choice-gear-statuses")) ev.preventDefault();
			}, true);
			// Fill-in blank inside a bundle sub-option (the Would-Be Hero's personal token):
			// saved on blur, keyed possession:choice, mirroring the onboarding write-in.
			html.find(".stonetop-possession-sub-fill").on("change", ev => {
				const { possessionSlug, choiceSlug } = ev.currentTarget.dataset;
				this._stonetopCharacter.setPossessionChoiceText(possessionSlug, choiceSlug, ev.currentTarget.value.trim());
			});
			// "Edit sacred pouch" affordances (Big Magic move card + gear-tab pencil):
			// open the standalone choiceGroups editor for the named possession.
			html.find("[data-possession-choices]").on("click", ev => {
				ev.preventDefault();
				ev.stopPropagation();
				this._openPossessionChoices(ev.currentTarget.dataset.possessionChoices);
			});
			// The "needs your input" cue for a pick still owed (Big Magic's extra trait), on the move
			// card and the pouch row: the add-only editor, as taking the move opens it.
			html[0].addEventListener("click", ev => {
				const cue = ev.target.closest("[data-possession-choices-owed]");
				if (!cue) return;
				ev.preventDefault();
				ev.stopPropagation();
				// A possession's own pick (Weapons of War's "Choose 1") is made on its card, in edit mode.
				if (cue.dataset.possessionChoicesInline) {
					this._editingSections.add("possessions");
					this.render(false);
					return;
				}
				this._openPossessionChoices(cue.dataset.possessionChoicesOwed, { addOnly: true });
			}, true);
			html.find(".stonetop-levelup-open-btn").on("click", this._onLevelUpOpen.bind(this));
			html.find(".stonetop-levelup-icon").on("click", this._onLevelUpOpen.bind(this));
			html.find(".stonetop-deathsdoor-open-btn").on("click", this._onDeathsDoorOpen.bind(this));
			html.find(".stonetop-deathsdoor-clear-btn").on("click", this._onDeathsDoorClear.bind(this));
		html.find(".stonetop-deathsdoor-htk-btn").on("click", ev => this._onHardToKillTrade(ev));
			html.find(".stonetop-deathsdoor-postdeath-btn").on("click", this._onPostDeathTabOpen.bind(this));
			// The `Dead` tag in the header. The other way into the raise question is putting hit
			// points on a dead sheet, and a table that plays the resurrection out in the fiction
			// first has no reason to have touched HP yet.
			html.find(".stonetop-dead-tag").on("click", this._onDeadTagClick.bind(this));
			// Book I at the end of the playbook row. Wired for READERS as well as owners, like
			// the scales below and unlike the candle: opening the rules is looking, not writing.
			// Only ever drawn once the GM has pointed the world at a copy (see getData).
			html.find(".stonetop-open-book").on("click", () => openSharedRulebook(PLAYER_RULEBOOK));
			// The header candle. `button.` on purpose: the read-only copy is a <span> and must
			// not be wired, so nothing offers a click that would do nothing.
			html.find("button.stonetop-holy-light").on("click", this._onHolyLightToggle.bind(this));
			// "End it" — one class, wired once, wherever it is drawn: the header chip beside the
			// candle and the banner over the Invocations grid are the same control in two places a
			// player might look for it. Only ever rendered where the sheet is editable.
			html.find("button.stonetop-invocation-end").on("click", this._onEndOngoingInvocation.bind(this));
			// "Basked": clear an Invocation's needs-sun cue (the Invoke consequence). Editable only.
			html.find("button.stonetop-invocation-basked").on("click", this._onInvocationBasked.bind(this));
			// The header scales. Unlike the candle this is wired for READERS too — the span/button
			// split is about who may WRITE, and opening a list of who has been branded is looking,
			// not writing. The dialog itself withholds its add and dismiss controls (see
			// CondemnedDialog), so a player reading a GM's Judge gets the roster and nothing else.
			html.find(".stonetop-condemn").on("click", this._onCondemnOpen.bind(this));
			// The Blessed's triquetra, on the same terms as the scales: a reader may open the
			// roster, and the dialog withholds the writing.
			html.find(".stonetop-blessed-marks").on("click", this._onBlessedMarksOpen.bind(this));
			// The Heavy's Battle Joy, on the CANDLE's terms: `button.` on purpose, since the
			// read-only copy is a <span> and must not be wired.
			html.find("button.stonetop-battle-joy").on("click", this._onBattleJoyToggle.bind(this));
			html.find(Object.values(FIGHT_STATES).map(def => `button.${def.stem}`).join(", "))
				.on("click", this._onFightStateToggle.bind(this));
			// A homebrew insert's form, on the same `button.` terms.
			html.find(`button.${INSERT_FORM_STEM}`).on("click", this._onInsertFormToggle.bind(this));
			// Releasing a held advantage, on the same `button.` terms: the read-only copy is a
			// <span> and must not be wired.
			html.find("button.stonetop-held-advantage").on("click", this._onReleaseHeldAdvantage.bind(this));
			// We Happy Few's Inspiration chip: act fearlessly. Only ever a <button> where the sheet is editable.
			html.find("button.stonetop-inspiration-chip").on("click", this._onActFearlessly.bind(this));
			// Up With People's Rapport chip, held with a hero: spend it on a question. Same `button.` terms.
			html.find("button.stonetop-rapport-chip").on("click", this._onSpendRapport.bind(this));
			// Bolster's Preparation chip: change what it is for, or let it go. Same `button.` terms.
			html.find("button.stonetop-preparation-chip").on("click", () => editPreparationFor(this.actor, { offerDrop: true }));
			html.find("button.stonetop-held-disadvantage").on("click", this._onReleaseHeldDisadvantage.bind(this));
			html.find(".stonetop-recover-open-btn").on("click", this._onRecoverOpen.bind(this));
			html.find(".stonetop-convalesce-open-btn").on("click", this._onConvalesceOpen.bind(this));
			html.find(".stonetop-bolster-open-btn").on("click", () => openBolster(this.actor));
			html.find(".stonetop-bolster-edit-btn").on("click", () => editPreparationFor(this.actor));
			html.find(".stonetop-bolster-drop-btn").on("click", () => dropPreparation(this.actor));
			html.find(".stonetop-retire-open-btn").on("click", () => openRetireDialog(this.actor));

			// Wounds (4th harm track): add / edit / remove. Status transitions are otherwise
			// move-gated (Recover stabilizes, Convalesce heals); the edit dialog is the manual
			// override. The row's data-wound-id resolves which record an action targets.
			html.find(".stonetop-wound-add").on("click", this._onWoundAdd.bind(this));
			// The header's reminder chips (./gear-reminders.js): the "+" that writes one, the x that strikes one.
			html.find(".stonetop-reminder-chip--add").on("click", ev => this._onReminderChipAdd(ev));
			html.find(".stonetop-reminder-chip-remove").on("click", ev => this._onReminderRemove(ev));
			html.find(".stonetop-wound-open").on("click", ev => this._onWoundOpen(this._woundIdFromEvent(ev)));

			// Damage die, typed by hand in edit mode. Saved as an override rather than through
			// the form, since the field's rendered value is the computed die (see actor-vitals.hbs).
			html.find("[data-damage-die]").on("change", this._onDamageDieEdit.bind(this));

			// Max HP, same story: the rendered number is computed, so a hand-typed one is banked
			// as a permanent adjustment instead of being written straight to the stale field.
			html.find("[data-hp-max]").on("change", this._onMaxHpEdit.bind(this));

			// Armor, same story again: derived from carried gear + move bonuses, so a hand-typed
			// total is banked as a signed adjustment rather than pinning the derived number.
			html.find("[data-armor]").on("change", this._onArmorEdit.bind(this));

			// A debility box ticked by hand while Walk It Off stands ready asks which to mark first.
			html.find('input[name^="system.attributes.debilities.options."]').on("change", this._onDebilityBoxTick.bind(this));

			// -- Followers tab: shared follower-card fields ----------------
			// Common, hand-editable fields on every follower card (name,
			// exceptional/group toggles, free-text Moves/Notes, diamond Gear
			// checklist). The flag path per (ftype, slug, field) is resolved here;
			// see _followerExtras / _buildFollowersData for how they are read back.
			const followerDetailPath = (ftype, slug, field) => {
				const base = _followerDetailBase(ftype, slug);
				return base ? `${base}.${field}` : null;
			};
			// Name / pronoun and free-text Moves / Notes / stat fields. Structural
			// fields (name, pronoun, and instinct/cost on the types that store them)
			// write to the type root so they can be cleared; everything else is a
			// `.details` override field. _followerStructuralPath decides which.
			html.find(".stonetop-follower-name-field, .stonetop-follower-text, .stonetop-follower-stat-input").on("change", async ev => {
				const el   = ev.currentTarget;
				const path = _followerStructuralPath(el.dataset.ftype, el.dataset.field)
					?? followerDetailPath(el.dataset.ftype, el.dataset.slug, el.dataset.field);
				if (!path) return;
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, el.value.trim()));
			});
			// Armor-source field: a free-type input with a suggestion dropdown (leather,
			// shield, hides…). Picking a suggestion fires `change`, saved by the handler
			// above; the field stays free-type, so "type your own" and "leave blank" both
			// just work. Uses our custom popup (native <datalist> has no scrollbar).
			html.find(".stonetop-follower-armor-source-input").each((_, input) =>
				StonetopAutocomplete.attach(input, FOLLOWER_ARMOR_SOURCES));
			// Exceptional tag chip (edit mode): a plain toggle, for the types with no move behind it
			// (custom, initiate, a beast follower). The crew's and the animal companion's come from
			// a move's pick and are never a button (withExceptional).
			html.find(".stonetop-exceptional-toggle").on("click", async ev => {
				const el   = ev.currentTarget;
				const path = followerDetailPath(el.dataset.ftype, el.dataset.slug, "exceptional");
				if (!path) return;
				const turnOn = !el.classList.contains("is-selected");
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, turnOn));
			});
			// Crew tag picker + its custom write-in row: store only the player's chosen tags
			// plus the write-in. The background-auto tag is the disabled option, so
			// `:not(:disabled)` excludes it — it's re-derived from the active background at
			// render, never persisted, so a later background change can't strand a stale auto
			// tag in crew.tags. The pick limit is enforced on render by disabling the unchecked
			// options once full. Rebuilding from all checked boxes plus the write-ins means
			// editing either never drops the other. The write-ins are the insert's three blank
			// tag lines, read in order, each spending a pick (crew-write-ins.js); any stored
			// beyond the three boxes stay as they were.
			html.find(".stonetop-crew-tag-option, .stonetop-crew-tag-custom").on("change", async ev => {
				const listed   = html.find(".stonetop-crew-tag-option:checked:not(:disabled)").toArray().map(el => el.value);
				const boxes    = html.find(".stonetop-crew-tag-custom").toArray().map(el => el.value);
				const limit    = Number(ev.currentTarget.closest(".stonetop-crew-tag-picker")?.dataset.tagLimit);
				const printed  = html.find(".stonetop-crew-tag-option").toArray().map(el => el.value);
				const overflow = crewWriteInOverflow(this.actor.getFlag(STONETOP_SCOPE, "crew.tags"), { availableTags: printed });
				const tags = crewTagsWithWriteIns(listed, boxes, Number.isFinite(limit) ? limit : Infinity, overflow);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.tags", tags));
			});
			// Animal-companion trait picker + its custom write-in row: pick up to the type's
			// pickCount. Same "checked, not disabled" gather as the crew tags; the limit is
			// enforced on render by disabling unchecked options once full. Traits drive the
			// companion's HP / armor / damage, so a re-render re-derives those stats.
			html.find(".stonetop-ac-trait-option, .stonetop-ac-trait-custom").on("change", async () => {
				const traits = html.find(".stonetop-ac-trait-option:checked:not(:disabled)").toArray().map(el => el.value);
				const custom = html.find(".stonetop-ac-trait-custom").val()?.trim();
				if (custom) traits.push(custom);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "animalCompanion.traits", traits));
			});
			// Initiate of Danu trait lines: "pick 1 on each line". Each radio row writes
			// its choice to initiateDetails.<slug>.rows[rowIdx] — the same object store
			// onboarding fills — so the two stay in sync (the pronoun line is edited up
			// in the name section, never here).
			html.find(".stonetop-initiate-trait-option").on("change", async ev => {
				const el     = ev.currentTarget;
				const slug   = el.dataset.slug;
				const rowIdx = Number(el.dataset.rowIdx);
				if (!slug || !Number.isInteger(rowIdx)) return;
				const path = `initiateDetails.${slug}.rows`;
				const rows = foundry.utils.deepClone(this.actor.getFlag(STONETOP_SCOPE, path) ?? {});
				rows[rowIdx] = el.value;
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, rows));
			});
			// Crew instinct / cost pickers (pick one from the playbook list)
			html.find(".stonetop-crew-instinct-option").on("change", async ev => {
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.instinct", ev.currentTarget.value));
			});
			html.find(".stonetop-crew-cost-option").on("change", async ev => {
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.cost", ev.currentTarget.value));
			});
			// Crew instinct / cost write-ins (the insert's blank rows): save the typed value
			// verbatim; picking a radio above overwrites it, matching onboarding.
			html.find(".stonetop-crew-instinct-custom").on("change", async ev => {
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.instinct", ev.currentTarget.value.trim()));
			});
			html.find(".stonetop-crew-cost-custom").on("change", async ev => {
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.cost", ev.currentTarget.value.trim()));
			});
			// Gear checklist: toggle carried, rename, add, remove
			const readFollowerGear = (ftype, slug) => {
				const path = followerDetailPath(ftype, slug, "gear");
				const cur  = path ? this.actor.getFlag(STONETOP_SCOPE, path) : null;
				return { path, list: Array.isArray(cur) ? foundry.utils.deepClone(cur) : [] };
			};
			html.find(".stonetop-follower-gear-check").on("change", async ev => {
				const el = ev.currentTarget;
				const { path, list } = readFollowerGear(el.dataset.ftype, el.dataset.slug);
				const i = Number(el.dataset.index);
				if (!path || !list[i]) return;
				// A supplies line ticked empty is a fresh ◇ (follower-supplies.js#gearLineTicked).
				list[i] = gearLineTicked(list[i], el.checked);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, list));
			});
			// A follower's own supplies, one pip per use on the ticked supplies line (follower-supplies.js): a pip
			// ticked fills to it, unticked empties down to it, as the crew's grid does.
			html.find(".stonetop-follower-supply-pip").on("change", async ev => {
				const el = ev.currentTarget;
				const { path, list } = readFollowerGear(el.dataset.ftype, el.dataset.slug);
				const i = Number(el.dataset.index);
				const pip = Number(el.dataset.pip);
				if (!path || !list[i] || !Number.isInteger(pip)) return;
				list[i] = { ...list[i], uses: el.checked ? pip + 1 : pip };
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, list));
			});
			html.find(".stonetop-follower-gear-label").on("change", async ev => {
				const el = ev.currentTarget;
				const { path, list } = readFollowerGear(el.dataset.ftype, el.dataset.slug);
				const i = Number(el.dataset.index);
				if (!path || !list[i]) return;
				list[i].label = el.value.trim();
				await this.actor.setFlag(STONETOP_SCOPE, path, list);
				// no re-render: the typed value already shows; avoids a focus jump
			});
			html.find(".stonetop-follower-gear-add").on("click", async ev => {
				const el = ev.currentTarget;
				const { path, list } = readFollowerGear(el.dataset.ftype, el.dataset.slug);
				if (!path) return;
				list.push({ label: "", checked: false });
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, list));
			});
			html.find(".stonetop-follower-gear-remove").on("click", async ev => {
				const el = ev.currentTarget;
				const { path, list } = readFollowerGear(el.dataset.ftype, el.dataset.slug);
				const i = Number(el.dataset.index);
				if (!path) return;
				list.splice(i, 1);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, list));
			});

			// Tapping one of a follower's own moves posts it to chat, spoken with the
			// follower's name (mirrors how basic moves / Invocations post to chat). Only
			// the read-only list is clickable; edit mode shows a textarea instead.
			html.find(".stonetop-follower-moves-list li").on("click", ev => {
				const moveText = ev.currentTarget.textContent.trim();
				if (!moveText) return;
				const card   = ev.currentTarget.closest(".stonetop-follower-card");
				// Read the name without its pronoun span so the type label doesn't
				// double up the parentheses (e.g. "Brindle (follower)", not "(she) (follower)").
				const nameEl = card?.querySelector(".stonetop-follower-name")?.cloneNode(true);
				nameEl?.querySelectorAll(".stonetop-follower-pronoun").forEach(n => n.remove());
				const name = (nameEl?.textContent.trim().replace(/\s+/g, " ")) || "Follower";
				const type = card?.querySelector(".stonetop-follower-type")?.textContent.trim();
				const title = type ? `${name} (${type})` : name;
				this._postMoveCard(title, `<p>${escHtml(moveText)}</p>`);
			});

			// Create a follower via the Book I walkthrough (NPCs & Followers, p.474).
			html.find(".stonetop-create-follower-btn").on("click", () => this._onCreateFollowerOpen());
			// The follower a homebrew background gives (backgroundFollowerOffer): the same walkthrough, its
			// type filled in, and the Loyalty it starts with set on the card it makes.
			html.find(".stonetop-create-bg-follower").on("click", () => this._onCreateFollowerOpen({ fromBackground: this._backgroundFollower }));
			// A homebrew move's Minor Arcana draw still owed (occult-draw.js): draw, keep one, unlocked.
			html.find(".stonetop-move-occult-draw").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				if (!this.isEditable) return;
				const name = ev.currentTarget.dataset.moveName;
				const count = Number(ev.currentTarget.dataset.count) || 3;
				if (await runOccultDraw(this.actor, name, { count, held: this._heldMinorArcana() })) this.render(false);
			});
			// Materialize a playbook possession-follower (dog / Hounds / Mastiffs) as a card.
			html.find(".stonetop-add-possession-follower").on("click", ev =>
				this._onAddPossessionFollower(ev.currentTarget.dataset.slug));
			// A crew the character is owed but has never set up (crewSetupOffer).
			html.find(".stonetop-create-crew").on("click", () => this._onCreateCrew());
			// Tags a crew is still owed (Veteran Crew): the cue opens the crew card's tag picker.
			html.find(".stonetop-crew-tags-owed").on("click", ev => {
				ev.preventDefault();
				this._maybeOpenCrewTagsForMarks(VETERAN_CREW_MOVE);
			});
			// Beast of Legend's unique ability or trait still to write: the cue opens the companion's card.
			html.find(".stonetop-companion-unique-owed").on("click", ev => {
				ev.preventDefault();
				this._maybeOpenCompanionUniqueTrait(BEAST_OF_LEGEND);
			});
			// ...and a companion (companionSetupOffer).
			html.find(".stonetop-create-companion").on("click", () => this._onCreateCompanion());
			// Beast-Bonded's "Lend it your strength", on the companion card (companion-bond.js).
			html.find(".stonetop-companion-lend").on("click", ev => this._onLendStrength(ev));
			// A condition's remove button (Loyal to the End's "injured", a debility given as a tag, p.243).
			html.find(".stonetop-follower-tag-remove").on("click", async ev => {
				if (!this.isEditable) return;
				const { ftype, slug, tag } = ev.currentTarget.dataset;
				await this._renderAfter(removeFollowerCondition(this.actor, ftype || "animal-companion", slug ?? "", tag));
			});
			// Outfit a follower (follower-outfit.js), from their card's gear list.
			html.find(".stonetop-follower-outfit").on("click", ev => {
				const { ftype, slug, followerName } = ev.currentTarget.dataset;
				this._onFollowerOutfit(ftype, slug ?? "", followerName).catch(err => console.error("Stonetop | outfitting a follower failed", err));
			});
			// Reset a follower's (or the crew's) Inventory, back home (homecoming-reset.js).
			html.find(".stonetop-follower-reset").on("click", ev => {
				const { ftype, slug, followerName } = ev.currentTarget.dataset;
				this._onFollowerReset(ftype, slug ?? "", followerName).catch(err => console.error("Stonetop | resetting a follower's inventory failed", err));
			});
			// The three debilities a follower can be given (p.243), toggled under the card's pencil.
			html.find(".stonetop-follower-debility-toggle").on("click", async ev => {
				if (!this.isEditable) return;
				const { ftype, slug, tag } = ev.currentTarget.dataset;
				await this._renderAfter(toggleFollowerCondition(this.actor, ftype, slug ?? "", tag));
			});
			// The tag editor under a follower card's pencil (Updating followers, p.480): remove a
			// tag, or add one (or several, comma-separated) from the field.
			html.find(".stonetop-follower-tag-drop").on("click", ev => {
				const { ftype, slug, tag } = ev.currentTarget.dataset;
				this._onFollowerTagEdit(ftype, slug, "remove", tag);
			});
			const addFollowerTag = (input) => {
				if (!input?.value.trim()) return;
				const { ftype, slug } = input.dataset;
				this._onFollowerTagEdit(ftype, slug, "add", input.value);
			};
			html.find(".stonetop-follower-tag-add").on("click", ev =>
				addFollowerTag(ev.currentTarget.closest(".stonetop-follower-tag-editor")?.querySelector(".stonetop-follower-tag-input")));
			html.find(".stonetop-follower-tag-input").on("keydown", ev => {
				if (ev.key !== "Enter") return;
				ev.preventDefault();
				addFollowerTag(ev.currentTarget);
			});
			// Expand/collapse-all caret on a rules card header (Animal Companion Moves /
			// Follower Special Moves): open every move's <details> when any is collapsed,
			// otherwise close them all. Open state is ephemeral (resets on re-render), like
			// the individual summaries, so nothing is persisted.
			html.find(".stonetop-follower-rules-toggle").on("click", ev => {
				ev.preventDefault();
				const btn   = ev.currentTarget;
				const rules = [...(btn.closest(".stonetop-follower-card--rules")?.querySelectorAll(".stonetop-follower-rule") ?? [])];
				if (!rules.length) return;
				const expand = rules.some(d => !d.open);
				rules.forEach(d => { d.open = expand; });
				btn.setAttribute("aria-expanded", String(expand));
				btn.classList.toggle("is-expanded", expand);
			});
			// Remove a custom follower (built by the walkthrough or converted from a
			// monster) entirely — drops its whole customFollowers.<id> object.
			html.find(".stonetop-follower-remove").on("click", async ev => {
				const slug = ev.currentTarget.dataset.slug;
				if (!slug) return;
				const name = this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}.name`) || "this follower";
				const ok = await confirmOutcome({
					title:   "Remove follower",
					content: `<p>Remove <strong>${escHtml(name)}</strong> from your followers? This can't be undone.</p>`,
					yes:     { label: "Remove the follower", icon: "fa-user-minus" },
					no:      { label: "Keep them" },
				});
				if (ok) await this._removeCustomFollower(slug);
			});
			// Hand a custom follower off to another PC (p.480).
			html.find(".stonetop-follower-handoff").on("click", ev => {
				const slug = ev.currentTarget.dataset.slug;
				if (!slug) return;
				const name = ev.currentTarget.dataset.followerName
					|| this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}.name`) || "this follower";
				this._onHandOffFollower(slug, name);
			});
			// The card's two party switches: "with the party" (who travels, eats and joins a
			// Struggle as One) and, on a custom follower, "follows the party as a whole" (p.464),
			// which lets any player move its Loyalty (follower-bond.js#mayMoveLoyalty). Both
			// live on this PC.
			html.find(".stonetop-follower-party-check").on("change", ev => this._onFollowerPartyToggle(ev));

			// -- Followers tab: crew interactions --------------------------
			// Loyalty pips (all follower types). The pip's data-loyalty carries its
			// ftype; clicking a filled pip clears up to it, an empty one fills up to it.
			html.find("button.stonetop-loyalty-pip").on("click", async ev => {
				const { loyalty: ftype, slug } = ev.currentTarget.dataset;
				const path = followerLoyaltyPath(ftype, slug);
				if (!path) return;
				const idx     = Number(ev.currentTarget.dataset.index);
				const current = Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0;
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, path, current === idx + 1 ? idx : idx + 1));
			});
			// Spend Loyalty / Readiness (p.464 / p.469): open a small chooser for the
			// rulebook's spend options, decrement the track, and post a chat note.
			html.find(".stonetop-spend-loyalty").on("click", ev => {
				const { ftype, slug, followerName, instinct } = ev.currentTarget.dataset;
				this._onSpendLoyalty(ftype, slug ?? "", followerName, { instinct });
			});
			html.find(".stonetop-spend-readiness").on("click", ev => {
				const { ftype, slug, followerName } = ev.currentTarget.dataset;
				this._onSpendReadiness(ftype, slug ?? "", followerName);
			});
			// Ring of Daagon — Call Up the Deep Ones (roll & shape a fresh Servant batch)
			// and Send Them Back (+CHA to dismiss a batch). See the Daagon actions in
			// tab-followers.hbs; both live on the Ring's / Servant's custom-follower card.
			html.find(".stonetop-callup-deep-ones").on("click", () => this._onCallUpDeepOnes());
			html.find(".stonetop-send-back").on("click", ev => {
				const { slug, followerName } = ev.currentTarget.dataset;
				this._onSendServantsBack(slug, followerName, { shiftKey: ev.shiftKey });
			});
			// Have What They Need (a follower produces an item) / restock the crew's Supplies.
			html.find(".stonetop-follower-have-need").on("click", ev => {
				const { ftype, slug, followerName } = ev.currentTarget.dataset;
				this._onHaveWhatTheyNeed(ftype, slug ?? "", followerName);
			});
			html.find(".stonetop-crew-restock").on("click", () => this._onRestockCrewSupplies());
			// The GM's levers, on the card for the GM and the leader's player alike: They balk (p.466) and
			// Use up their resources (p.182).
			html.find(".stonetop-follower-balk").on("click", ev => {
				const { ftype, slug = "", loyaltySlug = slug, followerName = "" } = ev.currentTarget.dataset;
				askFollowerBalk({ character: this.actor, ftype, slug, loyaltySlug, name: followerName })
					.catch(err => console.error("Stonetop | a follower's balk failed", err));
			});
			html.find(".stonetop-follower-use-up").on("click", ev => {
				const { ftype, slug = "", followerName = "" } = ev.currentTarget.dataset;
				this._onUseUpResources(ftype, slug, followerName).catch(err => console.error("Stonetop | using up a follower's resources failed", err));
			});

			// Crew gear pip circles. An inventory item is carried as a unit — its
			// pips just show its load weight — so a multi-pip ("double diamond")
			// item like the Shield or Thick hides is either fully equipped or not
			// at all. Toggling any pip fills or clears all of that item's pips
			// together (data-weight is the item's pip count).
			html.find(".stonetop-crew-gear-check").on("change", async ev => {
				const { slug, weight } = ev.currentTarget.dataset;
				const checked = ev.currentTarget.checked;
				// Flip every pip of this item (and its label styling) in the same
				// frame as the clicked one, so a double-diamond item reads as a
				// single toggle instead of one pip lagging behind the async persist.
				const pips = ev.currentTarget.closest(".stonetop-crew-gear-pips");
				if (pips) pips.querySelectorAll(".stonetop-crew-gear-check").forEach(cb => { cb.checked = checked; });
				ev.currentTarget.closest(".stonetop-crew-gear-item")?.classList.toggle("is-checked", checked);
				const gear    = foundry.utils.deepClone(this.actor.getFlag(STONETOP_SCOPE, "crew.gear") ?? {});
				gear[slug]    = checked ? (Number(weight) || 1) : 0;
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.gear", gear));
			});
			// The insert's blank inventory lines (p.144): write an item in (a name and 1 or 2 ◇), or
			// strike one off, its pips leaving the crew's load with it (crew-write-ins.js).
			const addCrewItem = async row => {
				const nameEl = row?.querySelector(".stonetop-crew-gear-add-name");
				const rows = addCrewWrittenGear(this.actor.getFlag(STONETOP_SCOPE, "crew.writtenGear"), {
					label:  nameEl?.value,
					weight: row?.querySelector(".stonetop-crew-gear-add-weight")?.value,
				}, foundry.utils.randomID(8));
				if (!rows) { nameEl?.focus(); return; }
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.writtenGear", rows));
			};
			html.find(".stonetop-crew-gear-add").on("click", ev => addCrewItem(ev.currentTarget.closest(".stonetop-crew-gear-add-row")));
			html.find(".stonetop-crew-gear-add-name").on("keydown", ev => {
				if (ev.key !== "Enter") return;
				ev.preventDefault();
				addCrewItem(ev.currentTarget.closest(".stonetop-crew-gear-add-row"));
			});
			html.find(".stonetop-crew-gear-remove").on("click", async ev => {
				ev.preventDefault();
				ev.stopPropagation();
				const id = ev.currentTarget.dataset.slug;
				if (!id) return;
				await this._renderAfterOwn(this.actor.update(removeCrewWrittenGearUpdate(this.actor.getFlag(STONETOP_SCOPE, "crew.writtenGear"), id, STONETOP_SCOPE)));
			});
			// Crew supplies pip circles — one set (one ◇ of supplies) per member, stored as an
			// array of use counts. The array grows to reach whichever set was clicked rather than
			// to a fixed length, so it tracks the roster the way the rendered grid does. Only the crew's grid: a
			// follower's supplies pips wear the same skin and write their own gear line (.stonetop-follower-supply-pip).
			html.find(".stonetop-crew-supplies-grid .stonetop-crew-supplies-pip").on("change", async ev => {
				const setIdx = Number(ev.currentTarget.dataset.set);
				const pipIdx = Number(ev.currentTarget.dataset.pip);
				const newVal = ev.currentTarget.checked ? pipIdx + 1 : pipIdx;
				const current = this.actor.getFlag(STONETOP_SCOPE, "crew.supplies");
				const arr = Array.isArray(current) ? [...current] : [];
				while (arr.length <= setIdx) arr.push(0);
				arr[setIdx] = newVal;
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "crew.supplies", arr));
			});
			// Clamp a stored group-fight pool that now sits over its max. The pool is ONE
			// member's HP (the abstraction's own rule — see the crew card's note), so the
			// roster size no longer moves the ceiling; what does move it is the per-member
			// HP, and a pool saved under the old size × HP ceiling is over it on sight.
			// Only an explicitly-set value is touched — an unset groupHp tracks the max.
			const clampStoredGroupHp = (update) => {
				const raw = Number(this.actor.getFlag(STONETOP_SCOPE, "crew.groupHp"));
				if (!Number.isFinite(raw)) return;
				const max = this._crewMemberHpMax ?? 6;
				if (raw > max) update["flags.stonetop-pwd.crew.groupHp"] = max;
			};
			// Delete individual crew member
			html.find(".stonetop-crew-delete-individual").on("click", async ev => {
				const idx = Number(ev.currentTarget.dataset.index);
				const crew = this.actor.getFlag(STONETOP_SCOPE, "crew") ?? {};
				// The same write as the fate dialog's "Dead" (follower-fate.js): out of the crew
				// entirely, HP re-keyed, the headcount down by one.
				const update = crewIndividualRemovalUpdate(crew, idx);
				if (!update) return;
				const row  = crew.individuals[idx];
				const name = row?.name || "this crew member";
				clampStoredGroupHp(update);
				// A member with a Person of their own (crew-people.js) is asked about it too: the
				// Person may carry hearts and a place on the relationship map worth keeping.
				const person = crewPersonFor(row);
				let deletePerson = false;
				if (person) {
					const answer = await askWithButtons({
						title:   "Remove crew member",
						content: `<p>Remove <strong>${escHtml(name)}</strong> from the crew? This can't be undone.</p>`
							+ `<p>They have a Person of their own in the Followers folder.</p>`,
						buttons: [
							{ key: "keepPerson", label: "Remove them, keep their Person", icon: "fa-user-minus", value: "keep" },
							{ key: "deletePerson", label: "Remove them and delete their Person", icon: "fa-trash", value: "delete" },
							{ key: "no", label: "Keep them", icon: "fa-xmark", value: null },
						],
						defaultKey: "no",
					});
					if (!answer) return;
					deletePerson = answer === "delete";
				} else {
					const ok = await confirmOutcome({
						title:   "Remove crew member",
						content: `<p>Remove <strong>${escHtml(name)}</strong> from the crew? This can't be undone.</p>`,
						yes:     { label: "Remove them from the crew", icon: "fa-user-minus" },
						no:      { label: "Keep them" },
					});
					if (!ok) return;
				}
				// One promise for both writes, so a failure in either is reported and the sheet repaints.
				await this._renderAfter((async () => {
					await this.actor.update(update);
					if (person) await releaseCrewPerson(row, { remove: deletePerson });
				})());
			});

			// Crew roster size — total headcount; never below the number of named
			// individuals. Trims trailing anonymous-member HP entries when shrinking.
			const setCrewSize = async (size) => {
				const namedCount = (this.actor.getFlag(STONETOP_SCOPE, "crew.individuals") ?? []).length;
				const clamped    = Math.min(CREW_SIZE_MAX, Math.max(namedCount, Math.max(0, size)));
				const anonCount  = Math.max(0, clamped - namedCount);
				const memberHp   = (this.actor.getFlag(STONETOP_SCOPE, "crew.memberHp") ?? []).slice(0, anonCount);
				const update = {
					"flags.stonetop-pwd.crew.size":     clamped,
					"flags.stonetop-pwd.crew.memberHp": memberHp,
				};
				// The anonymous members' faces are an array parallel to their HP, so they are trimmed
				// by the same cut. Only written when there is something to trim: an untouched roster
				// has no portrait store at all, and seeding an empty array here would leave one
				// behind on every crew that never picked a face.
				const memberPortrait = rosterPortraitList(this.actor, "crew-member");
				if (memberPortrait.length > anonCount) {
					update["flags.stonetop-pwd.crew.memberPortrait"] = memberPortrait.slice(0, anonCount);
				}
				clampStoredGroupHp(update);
				await this._renderAfterOwn(this.actor.update(update));
			};
			html.find(".stonetop-crew-size-step").on("click", ev => {
				const delta = Number(ev.currentTarget.dataset.delta) || 0;
				const input = ev.currentTarget.parentElement.querySelector(".stonetop-crew-size-input");
				setCrewSize((parseInt(input?.value, 10) || 0) + delta);
			});
			html.find(".stonetop-crew-size-input").on("change", ev => {
				const v = parseInt(ev.currentTarget.value, 10);
				// Blank/non-numeric input: revert to the current size rather than
				// collapsing the roster to the named count (which would drop every
				// anonymous member's tracked HP).
				if (!Number.isFinite(v)) return this.render(false);
				setCrewSize(v);
			});

			// Readiness circles (crew Defend pool + each non-crew follower — p.469:
			// held when they Defend; spend to suffer an attack for a ward, halve it,
			// draw all attention, or strike back). The crew's pips carry ftype "crew",
			// so the same handler resolves both via _followerReadinessPath. Clicking a
			// circle sets Readiness to its position; clicking the highest filled one
			// clears back to it (matching the Loyalty-pip toggle).
			html.find("button.stonetop-readiness-pip").on("click", async ev => {
				const { ftype, slug } = ev.currentTarget.dataset;
				const path = _followerReadinessPath(ftype, slug);
				if (!path) return;
				const idx     = Number(ev.currentTarget.dataset.index);
				const current = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0);
				await this._renderAfterOwn(this.actor.update({ [`flags.stonetop-pwd.${path}`]: current === idx + 1 ? idx : idx + 1 }));
			});
			// "Uses ammo" toggle (Damage section, edit mode): opts a ranged follower
			// into the ◇ low ammo / ◇ all out track. Turning it off clears any marked
			// ammo, so a later re-enable starts fresh at full.
			html.find(".stonetop-follower-uses-ammo-input").on("change", async ev => {
				const { ftype, slug } = ev.currentTarget.dataset;
				const path = followerDetailPath(ftype, slug ?? "", "usesAmmo");
				if (!path) return;
				const on = ev.currentTarget.checked;
				const update = { [`flags.stonetop-pwd.${path}`]: on };
				if (!on) {
					const ammoPath = _followerAmmoPath(ftype, slug ?? "");
					if (ammoPath) update[`flags.stonetop-pwd.${ammoPath}`] = 0;
				}
				await this._renderAfterOwn(this.actor.update(update));
			});
			// Follower ammo checks (◇ low ammo, ◇ all out): a cumulative 0→1→2 track, so
			// checking "all out" implies "low ammo" and clearing "low" resets to full.
			html.find(".stonetop-follower-ammo-input").on("change", async ev => {
				const { ftype, slug, index } = ev.currentTarget.dataset;
				const path = _followerAmmoPath(ftype, slug ?? "");
				if (!path) return;
				const idx    = Number(index);
				const newVal = ev.currentTarget.checked ? idx + 1 : idx;
				await this._renderAfterOwn(this.actor.update({ [`flags.stonetop-pwd.${path}`]: newVal }));
			});

			// Restore the abstracted group-fight pool to full (clears the override).
			// A data-slug marks a custom group's pool; without one it's the crew's.
			html.find(".stonetop-group-hp-reset").on("click", async ev => {
				const slug = ev.currentTarget.dataset.slug;
				await this._renderAfterOwn(slug
					? this.actor.update({ [`flags.stonetop-pwd.customFollowers.${slug}.groupHp`]: null })
					: this.actor.unsetFlag(STONETOP_SCOPE, "crew.groupHp"));
			});

			// Custom group roster size (mirrors the crew size stepper): _setCustomGroupSize.
			html.find(".stonetop-custom-group-size-step").on("click", ev => {
				const { slug, delta } = ev.currentTarget.dataset;
				const cur = customGroupSize({ size: this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}.size`) });
				this._setCustomGroupSize(slug, cur + Number(delta));
			});
			html.find(".stonetop-custom-group-size-input").on("change", ev => this._onCustomGroupSizeInput(ev));

			// Remember which collapsible follower sections (a card's Details fold, the
			// crew's Inventory / Roster / Group Fight) are open across re-renders and, via
			// the persisted per-actor setting, across sheet reopens. Native <details>
			// already updates the DOM, so we only record the state (no re-render) for the
			// next render to honour.
			//
			// Each fold opens and shuts on its own: opening one never closes its neighbours
			// (the user's call; an accordion that did was taken out).
			wireOpenFolds(html[0], this._openCrewSections ??= new Set(), {
				selector: ".stonetop-crew-collapsible",
				key:      "section",
				persist:  () => this._persistCrewSections(),
			});

			// And the caret that folds a whole follower card down to its header strip —
			// portrait, name, HP, tags and the live vitals band — clamping the folds and the
			// Order row away. Same custom toggle the arcanum cards use (cards default to
			// expanded, so the Set holds the FOLDED ones), persisted per user, per actor.
			this._wireCollapsible(html, {
				summarySel:     ".stonetop-follower-card-fold",
				collapsibleSel: ".stonetop-follower-card",
				getSet:         () => (this._collapsedFollowerCards ??= new Set()),
				persist:        () => this._persistFollowerCards(),
			});

			// Collapse / expand the sidebar move groups (Basic / Expedition). A custom
			// toggle rather than <details> keeps the move list in normal flow and
			// contributing its width, so the sidebar doesn't reflow (jitter) when a
			// group collapses. Collapsed ids are persisted (default expanded).
			this._wireCollapsible(html, {
				summarySel:     ".stonetop-moves-summary",
				collapsibleSel: ".stonetop-moves-collapsible",
				getSet:         () => (this._collapsedMoveSections ??= new Set()),
				persist:        () => this._persistMoveSections(),
			});

			// Collapse / expand the Arcana sections (Major / Minor arcanum). Same custom-
			// toggle approach as the move groups: the heading is the summary and the card
			// grid below clamps to zero height (keeping its masonry packing intact).
			this._wireCollapsible(html, {
				summarySel:     ".stonetop-arcana-summary",
				collapsibleSel: ".stonetop-arcana-collapsible",
				getSet:         () => (this._collapsedArcanaSections ??= new Set()),
				persist:        () => this._persistArcanaSections(),
			});

			// Collapse / expand an individual arcanum card down to its title bar. The
			// corner chevron is the summary; the card body/footer clamp away. Re-pack the
			// masonry after each toggle so the two columns re-balance for the card's new
			// height. Collapsed card slugs persist per actor (default expanded).
			this._wireCollapsible(html, {
				summarySel:     ".stonetop-arcanum-collapse-btn",
				collapsibleSel: ".stonetop-arcanum-card",
				getSet:         () => (this._collapsedArcanaCards ??= new Set()),
				persist:        () => this._persistArcanaCards(),
				onToggle:       () => this._repackArcana?.(),
			});

			// Collapse / expand the whole moves sidebar. Shared with the steading sheet and the
			// expedition walkthrough's rail (utils/sidebar-toggle.js); the state is persisted
			// per actor, so the sidebar reopens the way it was left.
			wireSidebarToggle(html, {
				expandLabel:   "Expand moves sidebar",
				collapseLabel: "Collapse moves sidebar",
				persist:       collapsed => setSidebarCollapsed(this.actor?.id, collapsed),
			});

			// One window, two jobs. With `anonIndex` it names an anonymous crew member: promotes
			// them to a named individual, carrying their current HP and face across (each member's
			// "Name them" button). With `individualIndex` it edits a named member in place, filled
			// in with what they have, because crew members gain and lose tags and traits in play
			// (the pencil beside a named member's Remove). Both only show in roster edit mode.
			const openCrewMemberDialog = async ({ anonIndex = null, individualIndex = null } = {}) => {
				const editing = individualIndex != null;
				const current = editing
					? (this.actor.getFlag(STONETOP_SCOPE, "crew.individuals") ?? [])[individualIndex]
					: null;
				if (editing && !current) return;
				// The Person they already have (crew-people.js), shown so a hand-made one can be
				// linked in its place instead of keeping two of them.
				const currentPerson = editing ? crewPersonFor(current) : null;
				const currentTraits = Array.isArray(current?.traits) ? current.traits.filter(t => typeof t === "string" && t.trim()) : [];
				// Fall back to the shared crew suggestion lists (module/data/steading-members.js)
				// when the playbook pack doesn't carry its own crew.individualOptions.
				// The Crew insert's own lists, the Marshal's or the one a learned Crew borrows (crewSource).
				const indOpts     = (await this._stonetopCharacter.crewSource())?.individualOptions ?? {};
				const names  = indOpts.names?.length  ? indOpts.names  : CREW_INDIVIDUAL_NAMES;
				const tags   = indOpts.tags?.length   ? indOpts.tags   : CREW_INDIVIDUAL_TAGS;
				const traits = indOpts.traits?.length ? indOpts.traits : CREW_INDIVIDUAL_TRAITS;

				const namesHtml = names.map(n => `<option value="${n}">`).join("");
				const tagsHtml  = tags.map(t => `<option value="${t}"></option>`).join("");

				// -- Trait tokenizer ---------------------------------------
				// Splits a trait into: text | standalone __ | slash-option group
				// e.g. "missing eye/finger/hand/__" ?
				//   [text:"missing "], [opts:["eye","finger","hand","__"]]
				// e.g. "__'s kid/sibling/parent/cousin/__" ?
				//   [blank], [text:"'s "], [opts:["kid","sibling","parent","cousin","__"]]
				const tokenize = str => {
					const tokens = [];
					// Greedy: standalone __, then slash-group, then whitespace, then word
					const re = /__|(?:[^\s/]+(?:\/[^\s/]+)+)|[^\s/]+|\s+/g;
					let m;
					while ((m = re.exec(str)) !== null) {
						if (m[0] === "__")         tokens.push({ type: "blank" });
						else if (m[0].includes("/")) tokens.push({ type: "opts", opts: m[0].split("/") });
						else                         tokens.push({ type: "text", text: m[0] });
					}
					return tokens;
				};

				// Build one chip's inner HTML from its tokens, tracking slot indices.
				// Slash-option slots are free-type combos: the slash choices become
				// <datalist> suggestions, but you can type anything (replacing the old
				// "___ (type your own)" select option). traitIndex keeps datalist ids unique.
				const buildChipInner = (tokens, safeVal, traitIndex) => {
					let html    = `<input type="checkbox" class="stonetop-check" name="traits" value="${safeVal}">`;
					let slotIdx = 0;
					for (const tok of tokens) {
						if (tok.type === "text") {
							html += `<span class="stonetop-trait-text">${tok.text}</span>`;
						} else if (tok.type === "blank") {
							const s = slotIdx++;
							html += `<span class="stonetop-trait-blank">___</span>`;
							html += `<input type="text" class="stonetop-trait-fill" data-slot="${s}" style="display:none" placeholder="…">`;
						} else { // opts
							const s        = slotIdx++;
							const realOpts = tok.opts.filter(o => o !== "__");
							const display  = tok.opts.map(o => o === "__" ? "___" : o).join("/");
							const listId   = `trait-opts-${traitIndex}-${s}`;
							const optHtml  = realOpts.map(o => `<option value="${o.replace(/"/g, "&quot;")}"></option>`).join("");
							html += `<span class="stonetop-trait-blank">${display}</span>`;
							html += `<input type="text" class="stonetop-trait-select" data-slot="${s}" list="${listId}" style="display:none" placeholder="…" autocomplete="off">`;
							html += `<datalist id="${listId}">${optHtml}</datalist>`;
						}
					}
					return html;
				};

				// A trait the member already has, or one typed in, kept exactly as written. Marked
				// `data-literal` so Save takes the text whole rather than re-reading it as a
				// template: a filled-in "Fiona's parent" is done, and a typed "he/him" is not a
				// pick list to collapse to its first option.
				const literalChip = (text, checked = true) => `<span class="stonetop-trait-chip-group">
					<label class="stonetop-individual-trait-chip">
						<input type="checkbox" class="stonetop-check" name="traits" data-literal="1" value="${escHtml(text)}"${checked ? " checked" : ""}> ${escHtml(text)}
					</label>
				</span>`;
				// The member's traits that are a plain suggestion just tick that chip. Everything
				// else they have (a filled-in template, or one of their own) leads the grid, ticked,
				// so unticking it is how a trait is lost.
				const simpleSuggestions = new Set(traits.filter(t => tokenize(t).every(tok => tok.type === "text")));
				const ownTraitsHtml = currentTraits.filter(t => !simpleSuggestions.has(t)).map(t => literalChip(t)).join("");

				const traitsHtml = ownTraitsHtml + traits.map((t, ti) => {
					const safeVal = t.replace(/"/g, "&quot;");
					const tokens  = tokenize(t);
					const simple  = tokens.every(tok => tok.type === "text");
					if (simple) {
						const checked = currentTraits.includes(t) ? " checked" : "";
						return `<span class="stonetop-trait-chip-group">
							<label class="stonetop-individual-trait-chip">
								<input type="checkbox" class="stonetop-check" name="traits" value="${safeVal}"${checked}> ${t}
							</label>
						</span>`;
					}
					return `<span class="stonetop-trait-chip-group" data-trait="${safeVal}">
						<label class="stonetop-individual-trait-chip">
							${buildChipInner(tokens, safeVal, ti)}
						</label>
					</span>`;
				}).join("");

				const content = `
					<form class="stonetop-individual-form">
						<div class="form-group">
							<label>Name</label>
							<input type="text" name="ind-name" list="ind-names" placeholder="Enter a name…" value="${escHtml(current?.name ?? "")}">
							<datalist id="ind-names">${namesHtml}</datalist>
						</div>
						<div class="form-group stonetop-individual-person">
							<label>Person</label>
							<div class="stonetop-field-btns">
								<input type="text" class="stonetop-individual-person-name" readonly tabindex="-1" placeholder="A new Person is made for them" value="${escHtml(currentPerson?.name ?? "")}">
								<button type="button" class="stonetop-individual-person-link stonetop-inline-btn"><i class="fas fa-link" aria-hidden="true"></i> Link a Person…</button>
							</div>
							<input type="hidden" name="ind-person" value="${escHtml(currentPerson?.uuid ?? "")}">
						</div>
						<div class="form-group">
							<label>Tag</label>
							<input type="text" name="ind-tag" list="ind-tags" placeholder="Choose or type a tag…" autocomplete="off" value="${escHtml(current?.tag ?? "")}">
							<datalist id="ind-tags">${tagsHtml}</datalist>
						</div>
						<div class="form-group stonetop-individual-traits-group">
							<label>Traits <em>(choose one or more)</em></label>
							<div class="stonetop-individual-traits-grid">${traitsHtml}</div>
							<div class="stonetop-trait-custom-row stonetop-field-btns">
								<input type="text" class="stonetop-trait-custom-input" placeholder="Add a trait of your own…" autocomplete="off">
								<button type="button" class="stonetop-trait-custom-add stonetop-inline-btn"><i class="fas fa-plus" aria-hidden="true"></i> Add</button>
							</div>
						</div>
					</form>`;

				new Dialog({
					title:   editing ? `Edit ${current.name || "Crew Member"}` : "Name this Crew Member",
					content,
					// One button, keyed `save`. NOT `add`: that key is in the global affirmative list
					// (`.vtt .dialog .dialog-buttons [data-button="add"]`), which pushes its button to
					// the far LEFT with `margin-right: auto` so a Cancel can sit opposite it. With
					// nothing to sit opposite, that rule would strand the lone button on the left.
					// Closing the window is the cancel — the titlebar ✕ already does it.
					buttons: {
						save: {
							icon:  "<i class='fas fa-user-pen' aria-hidden='true'></i>",
							label: "Save",
							callback: async (dlgHtml) => {
								// Editing keeps the old name when the field is cleared: a member
								// who has stood out does not go back to being nobody by accident.
								const name = dlgHtml.find("[name='ind-name']").val().trim() || (current?.name ?? "");
								if (!name) return;
								const tag    = dlgHtml.find("[name='ind-tag']").val().trim();
								// A Person linked by hand goes on this crew before the row points at
								// them; the one it replaces is deleted if the crew made it, else let go.
								const personUuid = String(dlgHtml.find("[name='ind-person']").val() ?? "").trim();
								const priorUuid  = String(current?.personUuid ?? "").trim();
								const relinked   = !!personUuid && personUuid !== priorUuid;
								if (relinked) {
									const picked = globalThis.fromUuidSync?.(personUuid, { strict: false });
									if (!(await adoptCrewPerson(picked, this.actor))) return;
								}
								const traits = [];
								dlgHtml.find("[name='traits']:checked").each((_, cb) => {
									if (cb.dataset.literal) {
										const text = cb.value.trim();
										if (text && !traits.includes(text)) traits.push(text);
										return;
									}
									const group  = cb.closest(".stonetop-trait-chip-group");
									const tokens = tokenize(cb.value);
									let slotIdx  = 0;
									let result   = "";
									for (const tok of tokens) {
										if (tok.type === "text") {
											result += tok.text;
										} else if (tok.type === "blank") {
											const s  = slotIdx++;
											const el = group.querySelector(`.stonetop-trait-fill[data-slot="${s}"]`);
											result  += el?.value.trim() || "__";
										} else { // opts
											const s   = slotIdx++;
											const sel = group.querySelector(`.stonetop-trait-select[data-slot="${s}"]`);
											const val = sel?.value.trim();
											result += val || tok.opts.find(o => o !== "__") || tok.opts[0];
										}
									}
									if (!traits.includes(result)) traits.push(result);
								});
								const individuals   = [...(this.actor.getFlag(STONETOP_SCOPE, "crew.individuals") ?? [])];
								// Edit in place. The whole array is written (a dotted write into an
								// array flag would turn it into an object), and the row is spread so
								// their face and anything else on it stays. HP lives in its own map
								// by index, which an in-place edit does not move.
								if (editing) {
									if (!individuals[individualIndex]) return;
									individuals[individualIndex] = { ...individuals[individualIndex], name, tag, traits };
									if (relinked) individuals[individualIndex].personUuid = personUuid;
									await this._renderAfter((async () => {
										await this.actor.update({ "flags.stonetop-pwd.crew.individuals": individuals });
										if (relinked && priorUuid) await replaceCrewPerson(priorUuid, this.actor);
									})());
									return;
								}
								// Promote the targeted anonymous member: append the named
								// individual, carry its current HP over, and drop it from
								// the anonymous-member HP list.
								const newIndex      = individuals.length;
								const memberHp      = [...(this.actor.getFlag(STONETOP_SCOPE, "crew.memberHp") ?? [])];
								const carriedHp     = memberHp[anonIndex];
								const individualsHp = { ...(this.actor.getFlag(STONETOP_SCOPE, "crew.individualsHp") ?? {}) };
								if (carriedHp != null) individualsHp[newIndex] = carriedHp;
								memberHp.splice(anonIndex, 1);
								// The face comes with them. Standing out is the moment a body on the
								// roster becomes a person, so losing the portrait here would be the
								// one point in the crew's life where a chosen face is thrown away.
								// It moves OUT of the parallel array and ONTO the new row, which is
								// where a named individual keeps theirs (roster-portraits.js).
								const memberPortrait = rosterPortraitList(this.actor, "crew-member");
								const [carriedFace]  = memberPortrait.splice(anonIndex, 1);
								const named = { name, tag, traits };
								if (relinked) named.personUuid = personUuid;
								if (carriedFace?.img)           named.img           = carriedFace.img;
								if (carriedFace?.portraitFrame) named.portraitFrame = carriedFace.portraitFrame;
								const update = {
									"flags.stonetop-pwd.crew.individuals":   [...individuals, named],
									"flags.stonetop-pwd.crew.individualsHp": individualsHp,
									"flags.stonetop-pwd.crew.memberHp":      memberHp,
									// The tail moves up one, and this member is now a named row: logged, so a card that
									// remembered either by index still finds them (follower-roster-shifts.js, audit FOE-2).
									"flags.stonetop-pwd.crew.rosterShifts":  withRosterShift(this.actor.getFlag(STONETOP_SCOPE, "crew.rosterShifts"), "crew-member", anonIndex, { row: "crew-individual", index: newIndex }),
								};
								// Only when the store exists: a crew that has never picked a face
								// should not gain an empty array the first time it names somebody.
								if (memberPortrait.length || carriedFace !== undefined) {
									update["flags.stonetop-pwd.crew.memberPortrait"] = memberPortrait;
								}
								await this._renderAfterOwn(this.actor.update(update));
							},
						},
					},
					default: "save",
					render: (dlgHtml) => {
						bringDialogToFront(dlgHtml);
						// Swap the name/tag/trait combos' native <datalist> popups (which
						// lose their scrollbar when long, crbug.com/375637) for our
						// scrollable one. See utils/autocomplete.js.
						StonetopAutocomplete.upgradeAll(dlgHtml);
						// Checkbox toggle: expand/collapse a chip that has blanks to fill. Delegated
						// from the grid so a trait added below gets it too. A plain chip has nothing
						// to open, so it stays a pill rather than taking the whole row.
						const grid = dlgHtml[0].querySelector(".stonetop-individual-traits-grid");
						grid?.addEventListener("change", ev => {
							if (ev.target.name !== "traits") return;
							const group   = ev.target.closest(".stonetop-trait-chip-group");
							if (!group?.querySelector(".stonetop-trait-blank")) return;
							const checked = ev.target.checked;
							group.classList.toggle("is-selected", checked);
							group?.querySelectorAll(".stonetop-trait-blank").forEach(el =>
								el.style.display = checked ? "none" : ""
							);
							group?.querySelectorAll(".stonetop-trait-fill, .stonetop-trait-select").forEach(el => {
								el.style.display = checked ? "inline-block" : "none";
								if (!checked) el.value = "";
							});
						});
						// A trait of their own, for one gained in play that is not on the list.
						// It joins the member's other own traits at the top of the grid, ticked.
						// Typing one that is already there just ticks it.
						const customInput = dlgHtml[0].querySelector(".stonetop-trait-custom-input");
						const addCustomTrait = () => {
							const text = customInput?.value.trim();
							if (!text || !grid) return;
							const existing = [...grid.querySelectorAll("[name='traits']")].find(cb => cb.value === text);
							if (existing) existing.checked = true;
							else {
								const lastOwn = [...grid.querySelectorAll("[data-literal]")].pop()?.closest(".stonetop-trait-chip-group");
								if (lastOwn) lastOwn.insertAdjacentHTML("afterend", literalChip(text));
								else grid.insertAdjacentHTML("afterbegin", literalChip(text));
							}
							customInput.value = "";
							customInput.focus();
						};
						dlgHtml[0].querySelector(".stonetop-trait-custom-add")?.addEventListener("click", addCustomTrait);
						// Link a Person who already exists (one made by hand before the crew made its
						// own), rather than a new one. Their name fills the Name field, which is
						// what the roster and the Person will then share.
						dlgHtml[0].querySelector(".stonetop-individual-person-link")?.addEventListener("click", async () => {
							const keep   = dlgHtml[0].querySelector("[name='ind-person']")?.value ?? "";
							const people = linkableCrewPeople(keep);
							if (!people.length) {
								ui.notifications?.info("There is nobody in the world to link: every Person is already on a crew or is a follower.");
								return;
							}
							const uuid = await pickPersonOnMap({
								options:     people.map(actor => ({ id: actor.uuid, name: actor.name, actor })),
								title:       "Link a Person",
								hint:        "Who is this crew member? Their Person keeps the same name and face as the roster.",
								icon:        "fa-link",
								buttonLabel: "Link",
								formatLabel: who => `Link ${who}`,
							});
							const picked = people.find(actor => actor.uuid === uuid);
							if (!picked) return;
							dlgHtml[0].querySelector("[name='ind-person']").value = picked.uuid;
							dlgHtml[0].querySelector(".stonetop-individual-person-name").value = picked.name;
							const nameInput = dlgHtml[0].querySelector("[name='ind-name']");
							if (nameInput) nameInput.value = picked.name;
						});
						customInput?.addEventListener("keydown", ev => {
							if (ev.key !== "Enter") return;
							// Stop here: the dialog listens for Enter on the document to Save.
							ev.preventDefault();
							ev.stopPropagation();
							addCustomTrait();
						});
					},
					// "stonetop" is what carries our window CHROME — the header bar, the content
					// parchment, the focus glow — all of which is scoped to that class so it cannot
					// bleed onto core or another module's windows. Without it this dialog kept
					// Foundry's default dark header and textured body while still picking up its own
					// `.stonetop-individual-dialog` form and button rules, which is why it looked
					// half-styled rather than plainly unstyled.
					// height "auto", not a fixed 580: this dialog is three short fields and a chip
					// list, so a fixed height left ~226px of dead air between the traits and the
					// footer. The trait grid caps itself at 340px and scrolls, so "auto" cannot run
					// away on a crew with a long trait list. Resizing the window taller still keeps
					// Save in the bottom-right corner — that is what the footer's margin-top:auto is
					// for, and it now only does work when there IS slack to take up.
				}, { width: 540, height: "auto", classes: ["dialog", "stonetop", "stonetop-individual-dialog"] }).render(true);
			};
			html.find(".stonetop-crew-name-member").on("click", ev => {
				openCrewMemberDialog({ anonIndex: Number(ev.currentTarget.dataset.index) });
			});
			html.find(".stonetop-crew-edit-individual").on("click", ev => {
				openCrewMemberDialog({ individualIndex: Number(ev.currentTarget.dataset.index) });
			});
			html.find(".stonetop-inventory-reset-btn").on("click", this._onInventoryReset.bind(this));

			// -- Followers: fighting-in-numbers calculators, one per rule (follower-build.js) --
			// Built on the group's actual damage die (carried in data-base-roll, which honours
			// any Damage override), not a hardcoded d6.
			wireFightingInNumbers(html[0], { rollKey: "roll", baseKey: "baseRoll" });

			// -- Followers: Order (direct any follower to make a move, p.462) --
			// Every card button comes through here: the per-card Order button, a named crew
			// member's own button, and both groups' Clash / Let Fly. The crew's
			// group-fight buttons used to shortcut straight to a roll on the pre-baked
			// `rollMod` the card shows, which meant a group could never come out with
			// disadvantage even when a shared tag was plainly in the way — and that
			// modifier is only ever "+1 if a tag applies, +2 if exceptional", which is
			// exactly what the dialog derives anyway.
			//
			// This reads the card's own dataset and hands it to `orderFollower`, which is where the
			// dialog is actually opened — a follower's token on the map reaches the same method.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-follower-order");
				if (!btn) return;
				ev.stopPropagation();
				this.orderFollower({
					name:        btn.dataset.followerName || "Follower",
					tags:        fromOrderCsv(btn.dataset.tags),
					// Their moves count toward the same bonus as their tags (p.462).
					moves:       fromOrderCsv(btn.dataset.moves),
					exceptional: btn.dataset.exceptional === "true",
					// A group-fight Clash/Let Fly button pre-selects that move; the plain
					// Order button leaves it at the default (Defy Danger).
					moveKey:     btn.dataset.moveKey || null,
					// A crew individual's own button is already one member's order, so the
					// dialog does not offer to pick a member (its tags are theirs already).
					member:      btn.dataset.member || null,
				}, { ftype: btn.dataset.ftype, slug: btn.dataset.slug ?? "" });
			}, true);

			html.find(".stonetop-invocation-check").on("change", async ev => {
				const { slug } = ev.currentTarget.dataset;
				const current = this.actor.getFlag(STONETOP_SCOPE, "invocations.selected") ?? [];
				const updated = ev.currentTarget.checked
					? [...current, slug]
					: current.filter(s => s !== slug);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "invocations.selected", updated));
			});
			// Tapping an Invocation's title uses it: the window asks whether to Invoke the Sun
			// God (+WIS) and whether to empower it, then posts the card and rolls.
			html.find(".stonetop-invocation-name").on("click", ev => {
				const card = ev.currentTarget.closest(".stonetop-invocation-card");
				if (!card) return;
				const name = ev.currentTarget.textContent.trim();
				const description = card.querySelector(".stonetop-invocation-desc")?.innerHTML ?? "";
				// The whole list is on the tab, learned or not — a 1st-level Lightbearer knows 2
				// of 10 — and Invoke the Sun God is "choose an Invocation YOU KNOW and roll +WIS".
				// So an un-learned one is still readable (tap it, get the text) but is not
				// offered the roll: the same line this sheet draws for moves, where the roll is
				// what's gated and the reading is not.
				const known = !card.classList.contains("is-unknown");
				// Which Invocation this is, and whether it is one of the seven that keep running,
				// read off the card rather than matched by name, since the name in the DOM is the
				// printed label and the state is keyed by slug.
				const { slug = "", ongoing } = card.dataset;
				// Shift is "skip the roll prompt" everywhere a roll starts; carry it through so
				// the Invocation's roll honours it too.
				this._postInvocationCard(name, description, {
					shiftKey: ev.shiftKey, known, slug, ongoing: ongoing === "1",
				});
			});
			html.find(".stonetop-other-move-delete").on("click", async ev => {
				const { itemId } = ev.currentTarget.dataset;
				const item = this.actor.items.get(itemId);
				// Custom moves are read-only for players when authoring is GM-only — don't
				// let them delete a GM-authored custom move either (matches the hidden +/pencil).
				if (item?.flags?.[STONETOP_SCOPE]?.custom && !canAuthorCustomMoves()) return;
				// Always asked here, stakes or none: an Other Move has no box to tick it back with.
				const stakes = await this._stonetopCharacter.moveRemovalStakes?.(itemId);
				if (await this._confirmRemoveMove(item?.name, stakes)) await this._stonetopCharacter.removeMove(itemId);
			});

			const openCustomMove = (item = null) => {
				if (!this.isEditable || !canAuthorCustomMoves()) return;
				new CustomMoveDialog(characterMoveSaver(this._stonetopCharacter), {
					item,
					onSaved: () => this.render(false),
				}).render(true);
			};
			// Learned toggle on an Other Moves row: un-checking keeps it on the sheet but
			// inactive (not rollable, bonuses off); re-checking re-learns it. The authoring gate
			// applies to CUSTOM moves only — it exists so a player can't alter a GM-authored
			// homebrew when authoring is GM-only. A shipped move that landed here (a foreign
			// playbook move dropped on the sheet) isn't anyone's homebrew, so it answers to
			// isEditable alone — the same rule the delete affordance beside it already uses.
			html.find(".stonetop-other-move-learned").on("change", async ev => {
				if (!this.isEditable) return;
				const itemId = ev.currentTarget.dataset.itemId;
				const item   = this.actor.items.get(itemId);
				if (item?.flags?.[STONETOP_SCOPE]?.custom && !canAuthorCustomMoves()) return;
				await this._renderAfter(this._stonetopCharacter.setMoveLearned(itemId, ev.currentTarget.checked));
			});
			html.find(".stonetop-level-pick-check").on("change", async ev => {
				if (!this.isEditable) return;
				const { itemId } = ev.currentTarget.dataset;
				const on = ev.currentTarget.checked;
				await this._stonetopCharacter.setLevelPick(itemId, on);
				// A write re-renders the sheet itself; only a refused one leaves the box to put back.
				if (isLevelPick(this.actor.items.get(itemId)) !== on) this.render(false);
			});
			html.find(".stonetop-add-custom-move").on("click", () => openCustomMove());
			html.find(".stonetop-custom-move-edit").on("click", ev => {
				const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
				if (item) openCustomMove(item);
			});

			// The Past letters fold and each letter in it, remembered for this sheet's life.
			wireOpenFolds(html[0], this._openLoveLetterFolds ??= new Set(), { selector: ".stonetop-fold", key: "fold" });
			// Love letters (Book I p.568). "Read letter" opens the letter in a reader modal;
			// resolving from there rolls/posts it like any move, then moves it to Past letters
			// (single-use, but never deleted: the GM can Resend it). Edit, delete and resend are
			// GM-only affordances (canAuthorLoveLetters gates the markup too).
			html.find(".stonetop-love-letter-read").on("click", ev => {
				const itemId = ev.currentTarget.dataset.itemId;
				const item = this.actor.items.get(itemId);
				if (!item) return void ui.notifications.warn("That love letter is no longer on this character.");
				new LoveLetterReadDialog({
					item,
					actor: this.actor,
					onResolve: () => this._onResolveLoveLetter(itemId),
				}).render(true);
			});
			html.find(".stonetop-love-letter-edit").on("click", ev => {
				if (!game.user.isGM) return;
				const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
				if (item) LoveLetterDialog.edit({ item, actor: this.actor, onSaved: () => this.render(false) });
			});
			html.find(".stonetop-love-letter-delete").on("click", async ev => {
				if (!game.user.isGM) return;
				const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
				if (!item) return;
				const ok = await confirmOutcome({
					title:   game.i18n.localize("stonetop.character.moves.loveLetter.deleteMove"),
					content: `<p>${game.i18n.format("stonetop.character.moves.loveLetter.deleteConfirm", { name: escHtml(item.name) })}</p>`,
					yes:     { label: game.i18n.localize("stonetop.character.moves.loveLetter.deleteYes"), icon: "fa-trash" },
					no:      { label: game.i18n.localize("stonetop.character.moves.loveLetter.deleteNo") },
				});
				if (ok) await item.delete();
			});
			html.find(".stonetop-love-letter-resend").on("click", async ev => {
				if (!game.user.isGM) return;
				const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
				if (!item) return;
				const button = ev.currentTarget;
				button.disabled = true;
				try {
					await setLoveLetterResolved(item, false);
				} catch (err) {
					// The button comes back so the GM can try again, and is told the letter did not go.
					console.error("Stonetop | Love letter: could not resend", err);
					button.disabled = false;
					ui.notifications.error(game.i18n.format("stonetop.character.moves.loveLetter.sendFailed", { name: this.actor.name }));
					return;
				}
				ui.notifications.info(game.i18n.format("stonetop.character.moves.loveLetter.resent", { name: this.actor.name }));
			});
			// A draft's Send: it reaches the player now, envelope and all.
			html.find(".stonetop-love-letter-send").on("click", async ev => {
				if (!game.user.isGM) return;
				const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
				if (!item) return;
				const button = ev.currentTarget;
				button.disabled = true;
				try {
					await sendLoveLetter(item);
				} catch (err) {
					console.error("Stonetop | Love letter: could not send", err);
					button.disabled = false;
					ui.notifications.error(game.i18n.format("stonetop.character.moves.loveLetter.sendFailed", { name: this.actor.name }));
					return;
				}
				ui.notifications.info(game.i18n.format("stonetop.character.moves.loveLetter.created", { name: this.actor.name }));
			});

			html[0].addEventListener("click", ev => {
				const title = ev.target.closest(".stonetop-arcanum-title--clickable");
				if (!title) return;
				ev.stopPropagation();
				const { slug, flipped } = title.dataset;
				this._stonetopCharacter.getArcanumChatContent(slug, flipped === "true").then(async content => {
					if (!content) return;
					// The chat mode applied the way core applies it (chat.js#whisperedAs); passing
					// rollMode as a create-data key alone does nothing, so a "Private GM Roll"
					// setting would still broadcast a referenced card back to every player. A back
					// the card's owner may not read yet goes to the GM alone (_arcanumChatData).
					return ChatMessage.create(await this._arcanumChatData(slug, {
						content,
						speaker: ChatMessage.getSpeaker({ actor: this.actor }),
					}, { back: flipped === "true" }));
				}).catch(err => console.error("Stonetop | could not post the arcanum card", err));
			}, true);

			// A mystery on a card's back is a move, so its NAME behaves like a move's name on the
			// moves tab: click it to open the move (options to tick, dice when it rolls), or to
			// post it to chat when there is nothing to choose. The handles are wrapped into the
			// card's own prose at snapshot time — see data/arcana-moves.js.
			html[0].addEventListener("click", ev => {
				const handle = ev.target.closest(".stonetop-arcanum-move-name");
				if (!handle) return;
				ev.stopPropagation();
				this._onArcanumMoveName(handle.dataset.arcanumSlug, handle.dataset.moveSlug);
			}, true);

			// The front's cue for a mark that still owes a choice (the Hec'tumel Codex's spells):
			// the same ask a newly ticked circle makes (arcana-seeker-moves.js#chooseUnlockChoices).
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-unlock-choice-btn");
				if (!btn) return;
				ev.stopPropagation();
				if (!this.isEditable) return;
				chooseUnlockChoices(this.actor, btn.dataset.slug)
					.catch(err => console.error("Stonetop | choosing an arcanum's unlock choice failed", err));
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-identify-btn");
				if (!btn) return;
				ev.stopPropagation();
				this._onArcanumKnowThings(btn.dataset.slug, { shiftKey: ev.shiftKey });
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-givecard-btn");
				if (!btn) return;
				ev.stopPropagation();
				this._onArcanumGiveCard(btn.dataset.slug);
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-backowed-btn");
				if (!btn) return;
				ev.stopPropagation();
				this._onArcanumStudyBack(btn.dataset.slug);
			}, true);

			html[0].addEventListener("click", async ev => {
				const btn = ev.target.closest(".stonetop-arcanum-discover-btn");
				if (!btn) return;
				ev.stopPropagation();
				if (!this.isEditable) return;
				const { slug } = btn.dataset;
				const ok = await confirmOutcome({
					title:   game.i18n.localize("stonetop.arcana.discoverTitle"),
					content: `<p>${game.i18n.localize("stonetop.arcana.discoverConfirm")}</p>`,
					yes:     { label: game.i18n.localize("stonetop.arcana.discoverYes"), icon: "fa-eye" },
					no:      { label: game.i18n.localize("stonetop.arcana.discoverNo") },
					// Revealing a card the party has found destroys nothing, so Enter goes ahead.
					defaultYes: true,
				});
				if (!ok) return;
				await this._renderAfter(this._stonetopCharacter.discoverArcanum(slug));
			}, true);

			// The Seeker's owed major arcanum (the tab's cue): the Details tab's own ask, again.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-seeker-major-owed-btn");
				if (!btn) return;
				ev.stopPropagation();
				this._onSeekerMajorOwed().catch(err => console.error("Stonetop | choosing the major arcanum failed", err));
			}, true);

			// The GM's "Give a major arcanum" (the tab's GM-only row).
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-seeker-major-grant-btn");
				if (!btn) return;
				ev.stopPropagation();
				this._onGiveSeekerMajor().catch(err => console.error("Stonetop | giving the major arcanum failed", err));
			}, true);

			html[0].addEventListener("click", ev => {
				const thumb = ev.target.closest(".stonetop-arcanum-thumb, .stonetop-lore-arcana-img");
				if (!thumb) return;
				ev.stopPropagation();
				imagePopout({ src: thumb.src, title: thumb.dataset.name })?.render(true);
			}, true);

			// Hovering a card's art pops a larger preview beside it (click still opens the
			// full ImagePopout, above), through the same shared util the relationship and
			// steading portraits use — placed to the RIGHT because the thumb sits at the far
			// left of each card, where there is room beside it.
			wireAvatarPreview(html[0], ".stonetop-arcanum-thumb, .stonetop-lore-arcana-img",
				{ placement: "right", variant: "stonetop-avatar-preview--art" });

			// Show both / Show back: wired above the isEditable guard (_wireArcanaViewToggles).

			// GM-only: in secretive mode (setting off), toggle whether the owning player can
			// peek at a still-LOCKED card's back (the button is hidden once unlocked — the
			// owner sees it then — and hidden entirely when the peek setting is on). Writing
			// the actor flag propagates to the player's open sheet, which re-renders.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-reveal-btn");
				if (!btn || !game.user.isGM) return;
				ev.stopPropagation();
				const { slug, revealed } = btn.dataset;
				const action = revealed === "true"
					? this._stonetopCharacter.hideArcanum(slug)
					: this._stonetopCharacter.revealArcanum(slug);
				this._renderAfter(action);
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-summon-btn");
				if (!btn || btn.disabled) return;
				ev.stopPropagation();
				this._onArcanaSummon(btn.dataset.slug);
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-resource-btn");
				if (!btn) return;
				ev.stopPropagation();
				const { slug, index, resourceKind } = btn.dataset;
				const isChecked = btn.classList.contains("is-checked");
				const newVal = isChecked ? Number(index) : Number(index) + 1;
				// The prayer beads' pips ARE Bolster's Preparation (roll-boosts.js#PREPARATION_ARCANA), which the
				// header pill and the Special Moves card show too, so that click is written as a change from what
				// the card showed and redraws the sheet (here and on every client), unlike any other track.
				if (resourceKind !== "item" && PREPARATION_ARCANA.includes(slug)) {
					const shown = btn.parentElement.querySelectorAll(".stonetop-arcanum-resource-btn.is-checked").length;
					this._stonetopCharacter.setArcanumResource(slug, newVal, { from: shown })
						.then(wrote => { if (!wrote) this.render(false); })
						.catch(err => {
							console.error("Stonetop | prayer beads write failed", err);
							this.render(false);
						});
					return;
				}
				// Reflect the new fill in place and persist WITHOUT a re-render. An arcana
				// resource track is self-contained — nothing else on the sheet derives from its
				// count — and a full re-render repacks the arcana masonry, which jumps the tab's
				// scroll position on every click. Toggle the track's own buttons directly (a
				// button at index i is filled when i < count, matching the resourceChecks helper).
				btn.parentElement.querySelectorAll(".stonetop-arcanum-resource-btn").forEach(b =>
					b.classList.toggle("is-checked", Number(b.dataset.index) < newVal));
				// The pip's data-slug IS the track's key (CharacterArcana.js#arcanumItemResourceKey, set on
				// the snapshot's resource): a back item's track on a card that also has a back-power track
				// is "<slug>:item", every other track the bare slug. A refused write repaints what stored.
				this._stonetopCharacter.setArcanumResource(slug, newVal, { render: false })
					.catch(err => this._arcanaWriteRefused(err));
			}, true);

			// "Roll 1d4+8" on a track whose size is rolled when it is found (the Time-worn Missive's
			// pouch, A9): a Foundry Roll posted to chat, then the uses it did not give marked as used.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-roll-uses-btn");
				if (!btn) return;
				ev.stopPropagation();
				btn.disabled = true;
				this._renderAfter(this._onArcanumRollUses(btn.dataset));
			}, true);

			// The card's notes box (A6): saved on change, as its own sub-key, with no re-render (the
			// text is already on screen; another client re-renders from the update as usual).
			html[0].addEventListener("change", ev => {
				const box = ev.target.closest(".stonetop-arcanum-notes-input");
				if (!box) return;
				ev.stopPropagation();
				this._stonetopCharacter.setArcanumNote(box.dataset.slug, box.value, { render: false })
					.catch(err => {
						console.error("Stonetop | saving an arcanum note failed", err);
						ui.notifications?.error(game.i18n.localize("stonetop.arcana.engine.notesSaveFailed"));
					});
			}, true);

			html[0].addEventListener("click", async ev => {
				const btn = ev.target.closest(".stonetop-arcanum-delete");
				if (!btn) return;
				ev.stopPropagation();
				const { slug } = btn.dataset;
				const title = btn.closest(".stonetop-arcanum-card")
					?.querySelector(".stonetop-arcanum-title")?.textContent?.trim() || "this arcanum";
				const answer = await this._askRemoveArcanum(slug, title);
				if (!answer) return;
				// render(false) via _renderAfter, not render(true): every sibling handler
				// repaints in place, while force re-opens the window and resets its position.
				// The catch matters more — a failed removal used to leave the card the user
				// was just told was gone sitting on the sheet with nothing logged.
				await this._renderAfter((async () => {
					await this._pruneArcanumUserPrefs(slug);
					// The followers go in the card's own update; their NPCs are unlinked after, read before.
					const unlinks = answer.followers.map(id => unlinkRemovedFollower(this.actor, id));
					await this._stonetopCharacter.removeArcanum(slug, answer);
					await Promise.all(unlinks.map(unlink => this._unlinkRemovedFollowerNpc(unlink)));
				})());
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcana-create");
				if (!btn) return;
				ev.stopPropagation();
				this._onArcanaCreate(btn.dataset.major === "true");
			}, true);

			html[0].addEventListener("change", ev => {
				const cb = ev.target.closest(".stonetop-arcanum-unlock-check");
				if (!cb) return;
				const { arcanumSlug, optionSlug, index } = cb.dataset;
				const newCount = cb.checked ? Number(index) + 1 : Number(index);
				// A refused write (no permission, a lost connection) repaints what stored, rather than
				// leaving the box ticked over nothing.
				this._stonetopCharacter.setArcanumUnlockCount(arcanumSlug, optionSlug, newCount)
					.catch(err => this._arcanaWriteRefused(err));
			}, true);

			html[0].addEventListener("change", ev => {
				const cb = ev.target.closest(".stonetop-arcanum-box, .stonetop-arcanum-circle, .stonetop-arcanum-diamond");
				if (!cb) return;
				ev.stopPropagation();
				const { arcanumSlug, context, index } = cb.dataset;
				// Through the Seeker's seam (arcana-seeker-moves.js): a tick of a major arcanum's
				// Consequence asks first when Conduit of Power or Overchannel can take it instead,
				// and a mark made elsewhere leaves this box clear. Everything else writes as before.
				settleArcanumBoxTick(this.actor, { slug: arcanumSlug, context, index: Number(index), checked: cb.checked })
					.then(result => { if (result === "diverted" || result === "cancelled") cb.checked = false; })
					.catch(err => this._arcanaWriteRefused(err));
			}, true);

			// Every lore list's boxes and write-ins (lore-options-edit.hbs), whichever store keeps them: the
			// list's container names it (`data-lore-store`, _loreStore).
			html[0].addEventListener("change", ev => {
				const cb = ev.target.closest(".stonetop-lore-option-check");
				const ta = cb ? null : ev.target.closest(".stonetop-lore-option-text");
				const store = (cb || ta) && this._loreStore(cb ?? ta);
				if (!store) return;
				if (cb) store.setCount(cb);
				else store.setText(ta);
			}, true);

			// Taking on an insert's form, or leaving it, from its tab: its gear is the character's while worn.
			// The header glyph's path (_onInsertFormToggle), so a move that brings the form out is offered
			// here too.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest("[data-hb-insert-form]");
				if (!btn || !this.isEditable) return;
				btn.disabled = true;
				this._onInsertFormToggle(ev, btn)
					.catch(err => {
						console.error("Stonetop | couldn't change the insert's form", err);
						ui.notifications?.error("Couldn't change form. See the console for details.");
					})
					.finally(() => { btn.disabled = false; });
			}, true);

			html[0].addEventListener("change", ev => {
				const sel = ev.target.closest(".stonetop-lore-arcana-select");
				if (!sel) return;
				this._stonetopCharacter.setMinorArcanumRole(sel.dataset.role, sel.value);
			}, true);

			html[0].addEventListener("change", ev => {
				const cb = ev.target.closest(".stonetop-move-mark-check");
				if (cb) {
					const { moveName, markSlug, idx } = cb.dataset;
					const marked = this._stonetopCharacter.setCountMark(moveName, markSlug, cb.checked ? Number(idx) + 1 : Number(idx));
					if (cb.checked) Promise.resolve(marked).then(() => this._afterMarkTicked(moveName, markSlug)).catch(err => console.error(err));
					return;
				}
				const sel = ev.target.closest(".stonetop-move-mark-stat");
				if (sel) {
					const { moveName, markSlug, idx } = sel.dataset;
					this._stonetopCharacter.setStatSlot(moveName, markSlug, Number(idx), sel.value);
					return;
				}
				const lvl = ev.target.closest(".stonetop-move-mark-level");
				if (lvl) {
					const { moveName, markSlug, idx } = lvl.dataset;
					this._stonetopCharacter.setMarkLevel(moveName, markSlug, Number(idx), parseInt(lvl.value, 10));
					return;
				}
				// A write-in mark's words ("Something else: ___").
				const writeIn = ev.target.closest(".stonetop-move-mark-writein");
				if (writeIn) this._stonetopCharacter.setMarkText(writeIn.dataset.moveName, writeIn.dataset.markSlug, writeIn.value);
			}, true);

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-pdi-activate");
				if (!btn) return;
				ev.stopPropagation();
				this._renderAfter(this._stonetopCharacter.setPostDeathInsert(btn.dataset.slug));
			}, true);

			// The Ghost's tether. Saved on blur (not per keystroke) so naming it doesn't re-render
			// the sheet out from under the cursor.
			html.find(".stonetop-pdi-tether-input").on("change", ev => {
				this._renderAfterOwn(this._stonetopCharacter.setTether(ev.currentTarget.value));
			});

			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-pdi-remove");
				if (!btn) return;
				ev.stopPropagation();
				this._renderAfter(this._stonetopCharacter.setPostDeathInsert(null));
			}, true);

			// Send the whole tab away. The tab it is drawn on goes with it, so the re-render lands
			// on another one — core's Tabs#activate falls back to the first when the stored tab is
			// no longer in the nav.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-pdi-hide-tab");
				if (!btn) return;
				ev.stopPropagation();
				if (!this.isEditable) return;
				this._renderAfterOwn(this._stonetopCharacter.setPostDeathTabRequested(false));
			}, true);

			// These radios now render in ordinary play too, not just edit mode (an unanswered
			// Instinct — see postDeathInstinctOpen), so the write needs the editability guard the
			// edit-mode-only version got for free from the tab never drawing them.
			html[0].addEventListener("change", ev => {
				const radio = ev.target.closest(".stonetop-pdi-instinct");
				if (!radio) return;
				if (!this.isEditable) return;
				html.find(".stonetop-pdi-instinct-custom-word, .stonetop-pdi-instinct-custom-desc").val("");
				this._stonetopCharacter.setPostDeathInstinct(radio.value);
			}, true);

			this._wirePostDeathInstinctWriteIn(html);

			// The write-in answers hung off a post-death pick: who the Terrible Purpose is about,
			// what a Revenant with STRANGE APPETITES eats. Live outside edit mode while unanswered,
			// for the same reason the Instinct above is — Death's Door's chooser is a one-shot step
			// and there are three routes to an insert that never pass through it. Text saves on
			// blur, not per keystroke, so naming your Purpose doesn't re-render out from under the
			// cursor; the radios re-render to move the tick.
			html[0].addEventListener("change", ev => {
				const el = ev.target.closest(".stonetop-pdi-writein, .stonetop-pdi-writein-pick");
				if (!el) return;
				if (!this.isEditable) return;
				this._renderAfter(this._stonetopCharacter
					.setPostDeathLoreText(el.dataset.section, el.dataset.option, el.value));
			}, true);

			// The tab's own controls, in play and in edit mode alike: the outcome buttons, the Favor pips,
			// the GM's Mark controls and the master's task. One delegated handler keyed by the button's
			// `data-pdi-action`, so a control added to the tab needs no listener of its own.
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest("[data-pdi-action]");
				if (!btn) return;
				ev.preventDefault();
				ev.stopPropagation();
				this._onPostDeathControl(btn);
			}, true);

			// (Pronoun is a structural field routed through the shared
			// .stonetop-follower-name-field change handler above.)

			// -- Followers tab: HP tracking --------------------------------
			html[0].addEventListener("change", async ev => {
				const input = ev.target.closest(".stonetop-follower-hp-input");
				if (!input) return;
				const max = Number(input.max);
				// Clamp to the field's max on write, not just on the next render's
				// display — otherwise a typed over-max value (the max= attribute is
				// advisory) would persist and resurface if the max later grows.
				let val = Math.max(0, parseInt(input.value, 10) || 0);
				if (Number.isFinite(max) && max > 0) val = Math.min(val, max);
				const { follower, slug, index } = input.dataset;
				// Watch for a follower (animal companion / initiate / beast / custom, or one
				// member of the crew's or a custom group's roster; not livestock, not a group's
				// pooled HP) crossing
				// from alive to 0 HP, so we can prompt for its fate (p.469 + Loyal to the End)
				// after the write. See follower-fate.js.
				const fateEligible = val === 0
					&& FOLLOWER_FATE_TYPES.has(follower)
					&& !input.closest(".stonetop-follower-card--livestock");
				// "unset" HP means full (see _clampHp), so an unset previous value counts
				// as alive; only an explicit 0 means they were already down.
				const wasAlive = fateEligible
					&& wasStanding(this.actor.getFlag(STONETOP_SCOPE, followerFateHpPath(follower, slug, index)));
				// The one HP writer (follower-hp.js#setFollowerHp). A one-body follower with an NPC: the
				// NPC's HP is theirs (wave 3 audit FOL-1), so it is the NPC that is written, and
				// fight/roster-fate.js#onUpdateActorFollowerHp mirrors it back here and asks their fate on
				// a drop to 0, once; this handler's own fate path never fires for them. Anyone else's box
				// is written with the revive it makes: a fallen custom follower (or a custom group's member
				// marked fallen) raised above 0 is no longer marked, one rule with Bath of Healing Light's
				// heal of a card. In the HP's own write: one update, one re-render. Nothing written (an NPC
				// nobody here could write) redraws the box as it stands.
				const written = await setFollowerHp(this.actor, { follower, slug, index }, val);
				if (written !== "box") {
					if (!written) this.render(false);
					return;
				}
				// Capture the follower's display name off the live card BEFORE the
				// re-render detaches this input from the DOM. A crew member, or a custom
				// group's, is named by their own roster row, never by the card (which would
				// name the whole group).
				const fateName = !wasAlive ? null
					: isCrewMemberRow(follower)
						? crewMemberFateName(this.actor.getFlag(STONETOP_SCOPE, "crew"), follower, index)
					: isCustomMemberRow(follower)
						? customMemberFateName(index)
						: (input.closest(".stonetop-follower-card")?.querySelector(".stonetop-follower-order")?.dataset.followerName
							|| input.closest(".stonetop-follower-card")?.querySelector(".stonetop-spend-loyalty")?.dataset.followerName
							|| "Your follower");
				this.render(false);
				// Now that the 0 is committed, offer the fate choice (Loyal to the End /
				// Death's Door / dying / dead) for a follower who just went down.
				// The GM's pick when a GM is here, the player's otherwise (follower-fate-pick.js, FOE-8).
				// `stamp`: the roster's number now, so a cut made before the pick is answered finds this member again (FOE-2).
				if (wasAlive) openFollowerFate(this.actor, rosterRef(resolvedFlags(this.actor), { follower, slug, index, name: fateName })).catch(err => console.error("Stonetop | Could not open the follower's fate:", err));
			}, true);

			this._activateTabDragDrop(html);
		}

		_activateTabDragDrop(html) {
			// Scope to the window FRAME rather than the form: mountTabRail has moved the rail
			// out of the form and onto the frame, which still contains `.window-content` (and so
			// `.sheet-body`), making it the one root that resolves BOTH halves of a reorder.
			const root = this.element?.[0] ?? html[0];
			const nav = root.querySelector(".sheet-tabs");
			if (!nav) return;

			this._applyTabOrder(root);

			let dragSource = null;

			const pinned = tab => PINNED_LAST_TABS.includes(tab?.dataset?.tab);
			nav.querySelectorAll(".item[data-tab]").forEach(tab => { tab.draggable = !pinned(tab); });

			nav.addEventListener("dragstart", ev => {
				dragSource = ev.target.closest(".item[data-tab]");
				if (!dragSource || pinned(dragSource)) { dragSource = null; return; }
				ev.dataTransfer.setData("text/plain", dragSource.dataset.tab);
				ev.dataTransfer.effectAllowed = "move";
				dragSource.classList.add("stonetop-tab-dragging");
			});

			nav.addEventListener("dragover", ev => {
				const target = ev.target.closest(".item[data-tab]");
				// No preventDefault over a pinned tab: the browser shows it as no drop target.
				if (pinned(target)) return;
				ev.preventDefault();
				ev.dataTransfer.dropEffect = "move";
				if (!target || target === dragSource) return;
				nav.querySelectorAll(".item[data-tab]").forEach(t => t.classList.remove("stonetop-tab-drag-over"));
				target.classList.add("stonetop-tab-drag-over");
			});

			nav.addEventListener("dragleave", ev => {
				if (!nav.contains(ev.relatedTarget)) {
					nav.querySelectorAll(".item[data-tab]").forEach(t => t.classList.remove("stonetop-tab-drag-over"));
				}
			});

			nav.addEventListener("drop", async ev => {
				ev.preventDefault();
				const target = ev.target.closest(".item[data-tab]");
				nav.querySelectorAll(".item[data-tab]").forEach(t => t.classList.remove("stonetop-tab-drag-over", "stonetop-tab-dragging"));
				if (!target || target === dragSource || !dragSource || pinned(target)) return;
				const tabs = [...nav.querySelectorAll(".item[data-tab]")];
				if (tabs.indexOf(dragSource) < tabs.indexOf(target)) target.after(dragSource);
				else target.before(dragSource);
				const newOrder = [...nav.querySelectorAll(".item[data-tab]")].map(t => t.dataset.tab);
				this._applyTabOrder(root, newOrder);
				await this._renderAfterOwn(this.actor.setFlag(STONETOP_SCOPE, "tabOrder", newOrder));
				dragSource = null;
			});

			nav.addEventListener("dragend", () => {
				nav.querySelectorAll(".item[data-tab]").forEach(t => t.classList.remove("stonetop-tab-dragging", "stonetop-tab-drag-over"));
				dragSource = null;
			});
		}

		_applyTabOrder(root, order = null) {
			const nav = root.querySelector(".sheet-tabs");
			const body = root.querySelector(".sheet-body");
			if (!nav) return;
			const savedOrder = order ?? this.actor.getFlag(STONETOP_SCOPE, "tabOrder");
			if (!savedOrder?.length) return;
			const tabs = [...nav.querySelectorAll(".item[data-tab]")];
			const tabMap = new Map(tabs.map(t => [t.dataset.tab, t]));
			const panels = body ? [...body.children].filter(el => el.matches?.(".tab[data-tab]")) : [];
			const panelMap = new Map(panels.map(panel => [panel.dataset.tab, panel]));
			for (const key of this._mergeTabOrder(savedOrder, tabs.map(t => t.dataset.tab))) {
				const tab = tabMap.get(key);
				if (tab) nav.appendChild(tab);
				const panel = panelMap.get(key);
				if (panel) body.appendChild(panel);
			}
		}

		/**
		 * Fold the tabs a player has never seen into the order they saved.
		 *
		 * A saved order is a snapshot of the rail as it stood the day it was dragged, so any
		 * tab added since is missing from it. Appending those at the end (what this used to do)
		 * quietly buries a new page at the bottom of the rail for exactly the players who use
		 * it most — the ones who reorder. Instead each unknown tab keeps its TEMPLATE position
		 * relative to the tabs around it: it lands just after the nearest tab above it in the
		 * template that the player did place, or first if there is none. A page written first
		 * in character.hbs therefore arrives first for everyone; drag it and that choice sticks
		 * from then on.
		 *
		 * Conditional tabs (Arcana, Followers, Post-Death) drop in and out of the template
		 * freely — a key in `savedOrder` with no tab rendered is simply skipped by the caller.
		 *
		 * PINNED_LAST_TABS (Notes, Settings) ignore both: whatever was saved, they go last, in
		 * template order.
		 *
		 * @param {string[]} savedOrder   tab keys in the order the player last dragged them
		 * @param {string[]} templateOrder tab keys as the template rendered them, in DOM order
		 * @returns {string[]} the merged order
		 */
		_mergeTabOrder(savedOrder, templateOrder) {
			const isPinned = key => PINNED_LAST_TABS.includes(key);
			const merged = savedOrder.filter(key => templateOrder.includes(key) && !isPinned(key));
			for (let i = 0; i < templateOrder.length; i++) {
				const key = templateOrder[i];
				if (merged.includes(key) || isPinned(key)) continue;
				// Nearest template sibling ABOVE this one that already has a place.
				let at = 0;
				for (let j = i - 1; j >= 0; j--) {
					const found = merged.indexOf(templateOrder[j]);
					if (found >= 0) { at = found + 1; break; }
				}
				merged.splice(at, 0, key);
			}
			return [...merged, ...templateOrder.filter(isPinned)];
		}

		_getDragEventData(ev) {
			return getDragEventData(ev);
		}

		// Initial HP for a newly-assigned playbook (full HP). max is also synced in
		// getData, but the current value must be seeded here or it stays at the default.
		_playbookHpInit(playbookDoc) {
			const hp = playbookDoc.flags?.stonetop?.hp;
			return hp ? { "system.attributes.hp.max": hp, "system.attributes.hp.value": hp } : {};
		}

		/**
		 * A homebrew playbook travels with the character who takes it, by a drop or by onboarding, so
		 * another world (or this one, should it be deleted) can bring it back (playbooks/homebrew-store.js).
		 */
		async _carryHomebrewCopy(actor, playbookDoc) {
			if (!isHomebrewPlaybookItem(playbookDoc)) return;
			const { carryPlaybookCopy, readHomebrewBundle } = await import("../../playbooks/homebrew-store.js");
			await carryPlaybookCopy(actor, readHomebrewBundle(playbookDoc));
		}

		async _onDropPlaybook(playbookDoc) {
			if (!this.isEditable) return;
			// The three post-death inserts are `type: "playbook"` Items too, so this one handler
			// receives both and has to tell them apart. It used to ask "does it carry lore?" —
			// which is true of EVERY shipped playbook (the Heavy has four lore sections of its
			// own), so dropping a playbook set the character's post-death insert to their
			// playbook: no playbook was assigned, the Post-Death tab appeared, and the prune
			// below measured their recorded answers against the Heavy's lore keys and deleted
			// the lot. Ask the only question that actually separates them instead.
			const slug = playbookDoc.system?.slug;
			// A homebrew playbook the GM hasn't shown to players is the GM's to hand out: the picker
			// hides it, and a drag from the Items sidebar doesn't get round that.
			if (!game.user?.isGM && isHomebrewPlaybookItem(playbookDoc) && !isHomebrewPublished(playbookDoc)) {
				ui.notifications?.warn?.(`The GM isn't showing ${playbookDoc.name} to players yet.`);
				return;
			}
			// Through the same redirect every other drop uses: on a legacy UNLINKED token's sheet
			// `this.actor` is the token's own copy, so an insert dropped there wrote the slug and
			// the three granted move Items onto that one token — the player's own sheet showed no
			// insert, no Post-Death tab and no black paper. A playbook drop had it too.
			const { character: target, unlinkedFrom, redirectedTo } = this._dropTarget();
			const actor = redirectedTo ?? this.actor;
			if (unlinkedFrom) {
				ui.notifications?.info?.(`Dropped onto ${unlinkedFrom}'s unlinked token: written to the character instead.`);
			}
			if (POST_DEATH_INSERT_SLUGS.includes(slug)) {
				const sheet = redirectedTo?.sheet ?? this;
				// A Revenant becoming a Ghost (the Pale Hunter's "linger on") is asked what Undying's swap asks:
				// what is lost, the maimings, then a fresh first Consequence (audit GM-3). A no writes nothing.
				if (slug === "ghost" && target.postDeathSlug === "revenant") {
					const swap = await swapRevenantForGhost(target, slug);
					if (swap) await DeathsDoorDialog.openChoices(target, () => sheet.render(false), { carried: swap.carried, taken: "undying" });
				} else {
					await target.setPostDeathInsert(slug);
				}
				sheet.render(false);
				return;
			}
			// A DIFFERENT playbook clears what came with the old one (the user's ruling), once the
			// player has been told what that is. The same one dropped again clears nothing.
			const oldPlaybook = actor.system?.playbook;
			// HP starts full only with a new playbook, as in onboarding (_applyPlaybookSelections):
			// the same one dropped again leaves the damage taken, and a dying PC stays dying.
			const newPlaybook = !oldPlaybook?.name || !_isSamePlaybook(oldPlaybook, playbookDoc);
			if (oldPlaybook?.name && newPlaybook) {
				const go = await confirmOutcome({
					title:   localize("stonetop.newCharacter.changePlaybookTitle"),
					content: `<p>${_esc(format("stonetop.newCharacter.changePlaybookContent", { name: actor.name, old: oldPlaybook.name, new: playbookDoc.name }))}</p>`,
					yes:     { label: format("stonetop.newCharacter.changePlaybookYes", { new: playbookDoc.name }) },
					no:      { label: format("stonetop.newCharacter.changePlaybookNo", { old: oldPlaybook.name }) },
				});
				if (!go) return;
				await target.clearPlaybookData(oldPlaybook.name);
			}
			await actor.update({
				"system.playbook": {
					uuid: playbookDoc.uuid,
					name: playbookDoc.name,
					slug: slug ?? "",
				},
				...(newPlaybook ? this._playbookHpInit(playbookDoc) : {}),
			});
			await this._carryHomebrewCopy(actor, playbookDoc);
			await target.ensureStartingMoves();
			// The playbook's preselected possessions (the Judge's Scribe's tools) are held from
			// now on, whether or not onboarding runs, so their gear arrives with the drop.
			await target.ensurePossessionGrants();
			// The drop seeded the playbook's printed HP; play starts at the REAL max (Book I p.53).
			if (newPlaybook) await target.startAtFullHp();
			(redirectedTo?.sheet ?? this).render(false);
		}

		/**
		 * The character a drop should be written to, and the name to blame if that isn't the
		 * one whose sheet is on screen.
		 *
		 * A sheet opened by double-clicking a token is backed by the TOKEN's actor. When the
		 * token is unlinked that actor is a private copy living in the token's ActorDelta, so
		 * everything dropped here saves to that one token and nowhere else — the player opens
		 * their character from the sidebar and finds nothing. Characters created from now on
		 * link their prototype token (StonetopActor._preCreate), but tokens already placed in
		 * an existing world stay unlinked forever, so the drop has to resolve its own target.
		 *
		 * Redirect rather than refuse: a `character` actor is somebody's PC, and a GM dropping
		 * gear on one always means "give this to that character", never "give this to this one
		 * copy of them". The toast names where it landed, so nothing moves silently.
		 *
		 * `isToken` is true ONLY for the synthetic case — a linked token hands back the world
		 * actor itself — so this costs nothing on the sheet opened from the sidebar.
		 */
		_dropTarget() {
			const base = this.actor?.isToken ? this.actor.token?.baseActor : null;
			const character = base?.typedActor;
			if (!character || character === this._stonetopCharacter) {
				return { character: this._stonetopCharacter, unlinkedFrom: null, redirectedTo: null };
			}
			// The Actor document as well as the character: the write lands on THAT one, so it is
			// also the one with a sheet worth re-drawing afterwards.
			return { character, unlinkedFrom: base.name, redirectedTo: base };
		}

		async _onDropItemCreate(itemData) {
			const items     = Array.isArray(itemData) ? itemData : [itemData];
			const arcana    = items.filter(i => i.type === "move" && i.system?.moveType === "arcanum");
			const inventory = items.filter(i => i.type === "move" && i.system?.moveType === "inventory");
			const moves     = items.filter(i => i.type === "move" && !["arcanum", "inventory"].includes(i.system?.moveType));
			const others    = items.filter(i => i.type !== "move");
			// Everything below writes through `target`, not `this._stonetopCharacter`, so a drop
			// onto an unlinked token's sheet still reaches the character the player opens.
			const { character: target, unlinkedFrom, redirectedTo } = this._dropTarget();
			let anyAdded = false;
			// A dropped arcanum is added UNIDENTIFIED — a face-down "mystery" card the player
			// Knows Things about in play (drop is the only path that plants a mystery;
			// onboarding, level-up, and the homebrew creator all identify on add). Because that
			// card shows only its name, no art and none of its text, and can land on a tab you
			// aren't looking at, a silent add reads as "nothing happened". So collect the freshly
			// added ones (skip arcana already owned — a re-drop is a no-op) to toast and reveal
			// the Arcana tab.
			const ownedArcana = target.ownedArcanaSlugs;
			const addedArcana = [];
			for (const item of arcana) {
				const slug = item.flags?.stonetop?.slug;
				if (!slug) continue;
				const name = item.name || item.flags?.stonetop?.front?.title || "an arcanum";
				// A re-drop is never silent (ENG-10): a lead dropped again is the card found, so
				// Discover is offered; a card already in hand says so.
				if (ownedArcana.has(slug)) {
					await this._onArcanumRedropped(target, slug, name);
					continue;
				}
				// A card no pack or world arcanum answers to (a homebrew card dragged from a world
				// compendium, never imported) would land as a "missing" stub at once: warn instead.
				if (!(await target.getArcanum?.(slug))) {
					ui.notifications?.warn?.(game.i18n.format("stonetop.arcana.engine.dropUnresolved", { name }));
					continue;
				}
				await target.addArcanum(slug);
				addedArcana.push(name);
				anyAdded = true;
			}
			// onDropMove refuses a move the character already owns by NAME and returns false.
			// That refusal used to be entirely silent — no card, no toast, no console error —
			// which reads exactly like the drop was ignored, and sends you hunting for a bug in
			// the drop handler when the answer is "it's already on this sheet somewhere". A
			// foreign move makes that worse: the owned copy ALSO hides its name from the
			// cross-playbook picker (which skips owned names), so it looks missing from both
			// places at once while in fact being present.
			const skippedMoves = [];
			for (const item of moves) {
				if (await target.onDropMove(item)) anyAdded = true;
				else skippedMoves.push(item.name || "that move");
			}
			// Gear lands on a tab the GM usually isn't looking at (they drop from a journal or the
			// Items sidebar, onto whichever tab happens to be open), and a treasure joins a
			// "Treasures" heading partway down a long column. So a silent add reads as "nothing
			// happened" — the same reason the arcana branch above toasts. Naming the character is
			// what makes a drop onto the wrong actor, or onto a token copy, visible immediately.
			const addedInventory = [];
			// "When the PCs find an artifact, describe it! Tell them what they've found, and
			// what's obvious at a glance" (Book I p.430). A world that turns this on has every
			// dropped Book II treasure land with its tags and Value withheld, ready for a Know
			// Things; off (the default) a drop reads exactly as it always has, and the GM hides
			// individual artifacts by hand from the row's own control.
			const hideArtifact = game.settings.get(STONETOP_SCOPE, "artifactsStartUnidentified");
			for (const item of inventory) {
				await target.addDroppedInventoryItem(item, { hideArtifact });
				addedInventory.push(item.name || "an item");
				anyAdded = true;
			}
			// `others` (non-move documents) stays with the base handler, which writes to
			// this.actor — so on an unlinked token it lands on the token copy. Nothing on a
			// character sheet drops down that branch today; revisit it if something ever does.
			if (others.length) await super._onDropItemCreate(others);
			if (addedInventory.length) {
				const names = joinNames(addedInventory.map(n => `"${n}"`));
				ui.notifications?.info?.(unlinkedFrom
					? format("stonetop.inventory.dropAddedUnlinked", { names, actor: unlinkedFrom })
					: format("stonetop.inventory.dropAdded", { names, actor: this.actor?.name ?? "this character" }));
			}
			if (skippedMoves.length) {
				const names = joinNames(skippedMoves.map(n => `"${n}"`));
				ui.notifications?.warn?.(
					`${names} ${skippedMoves.length === 1 ? "is" : "are"} already on ${unlinkedFrom ?? this.actor?.name ?? "this character"}: nothing was added. Check the Moves tab, including Learned Moves and Other Moves.`);
			}
			// Where the write actually LANDED, which on a redirect is NOT this sheet: this one is
			// backed by the token's ActorDelta copy, which the drop deliberately did not touch. Both
			// the re-render and the Arcana-tab reveal below belong to that sheet — re-drawing this
			// one shows a sheet still visibly missing what the toast has just said was added, on the
			// one path where the redirect most needs to read clearly. `render(false)` refreshes the
			// base actor's sheet if it happens to be open and does nothing if it isn't, which is
			// what "don't open windows nobody asked for" wants.
			const landedOn = redirectedTo ? redirectedTo.sheet : this;
			if (addedArcana.length) {
				const one = addedArcana.length === 1;
				ui.notifications?.info?.(
					`Added ${joinNames(addedArcana)} to the Arcana tab, face-down: Know Things about ${one ? "it" : "them"} to learn what ${one ? "it is" : "they are"}.`,
				);
				// Reveal the Arcana tab so the new (face-down) card is visible — but do it AFTER
				// the re-render lands, as a cheap DOM toggle, not by presetting active before a
				// render. The flag write above schedules its own auto-render, which races the
				// explicit render(false) below; presetting active lost that race intermittently,
				// leaving the card on a hidden tab until the sheet was reopened. An instance flag
				// consumed by _render makes the switch deterministic regardless of which render
				// wins — and, unlike a global Hooks.once(render…), can't be swallowed by another
				// open character sheet that happens to re-render first.
				if (landedOn) landedOn._activateTabOnRender = "arcana";
			}
			if (anyAdded) landedOn?.render(false);
		}

		// Roll one of this character's owned moves by its embedded item id, running the
		// exact same dispatch a click on the move's title would — guided-move dialog,
		// "ask"/alt-stat picker, and the pre-roll prompt all included.
		// This is the entry point used by the hotbar move-macros (drag a move onto the
		// hotbar): it works whether or not the sheet is currently rendered, because it
		// builds a detached stand-in for the row's rollable (see _makeSyntheticRollable)
		// and feeds it to the same helpers the inline click handler uses — literally the same
		// ladder, via _resolveMoveRollPrompts, so the two can no longer fall out of step.
		// `pickContext` is what was decided for this roll before it (an Invocation empowered for an
		// extra consequence): held by the model around the roll, for the card's pick caps. See
		// StonetopCharacter#withPickContext.
		async rollMoveById(itemId, { shiftKey = false, pickContext = null } = {}) {
			const item = this.actor?.items?.get(itemId);
			// `false` on a refusal, as on a backed-out roll (below): a caller that latches on a roll (the Omens
			// reminder's button, destined.js#rollOmensOfFate) must not read "nothing rolled" as a roll.
			if (!item) { ui.notifications.warn("That move is no longer on this character."); return false; }
			if (!this.isEditable) return false;

			// A +Fortunes love letter rolls the steading's Fortunes, settled as every steading roll
			// is, from the hotbar as from the reader.
			if (isLoveLetter(item) && normalizeRollType(item.system?.rollType) === "fortunes") {
				return (await this._rollLoveLetterFortunes(item)) ? undefined : false;
			}

			// A weapon-granting move (Purifying Flames) has no rollType of its own, so it belongs
			// in the description branch — and it is steered there rather than merely landing there,
			// so that a granting move which one day DOES carry a rollType still acts as the weapon
			// it offers, exactly as the Moves tab's name-click has it.
			const grantedAttack = grantedWeaponAttackFor(this.actor, item);

			const rollable = grantedAttack ? null : this._makeSyntheticRollable(item);
			if (!rollable) {                     // description-only move → post to chat
				// Aid asks whom first, exactly as the Moves tab's click does (pc-asks/).
				if (await beginAid(this.actor, item)) return;
				// With the same Spend button the Moves tab's name-click puts on the card: a Stock
				// move made from the hotbar or the fight ring is paid for there, or nowhere.
				// Through item.roll rather than around it, so the card keeps the `move` stamp that
				// option damage reads.
				const posted = await item.roll({ actions: this._stockSpendButtonHtml(item.system?.description ?? "", item) +giveAdvantageCardHtml(this.actor, item.name, item) + inOverYourHeadCardHtml(this.actor, item.name, item) });
				// The other half: a move dragged to the hotbar is used from there just as truly
				// as from the sheet, so it gets the same effects.
				await this._onDescriptionMoveUsed(item);
				// And the third, for a move whose text is an offer of a weapon: its card, then the
				// attack it grants. Both halves, in the same order the sheet does them, so a move
				// on the hotbar and the same move on the tab do the same thing.
				if (grantedAttack) await this._rollGrantedWeaponAttack(item, grantedAttack, { shiftKey });
				return posted;
			}

			// The same ladder the Moves tab's own dice click walks, which is the point: a move on
			// the hotbar must ask what the sheet asks. See _resolveMoveRollPrompts. The pick context
			// goes with it: an Invoke the Sun God roll that carries one has its Invocation already.
			const prompted = await this._resolveMoveRollPrompts(rollable, { shiftKey, pickContext });
			// `false` when the player backed out, so a caller that latches on a roll (the Omens reminder's
			// button) knows none happened.
			if (prompted === "cancel") return false;
			if (prompted === "handled") return;
			const roll = () => this._stonetopCharacter.onRoll({ currentTarget: rollable }, prompted);
			const handled = pickContext
				? await this._stonetopCharacter.withPickContext(item.name, pickContext, roll)
				: await roll();
			// What rolling this move DOES beyond the roll — the same effects the Moves tab's own
			// click fires, and gated the same way, so a weapon/target prompt backed out of here
			// fires nothing either. A move dragged to the hotbar is rolled from there just as truly
			// as from the sheet, and this path had been getting the roll without them: a Blessed who
			// put Amulets & Talismans on their bar laid a charm the roster never heard about. The
			// description-only branch above already reasons this way for MOVE_USE_EFFECTS.
			if (handled === "cancel") return false;
			await this._onMoveRolled(item);
		}

		// Resolve a love letter (Book I p.568): post it like any move, then consume it.
		// A stat letter asks the standard roll prompt and rolls through the standard engine
		// (same chat card, XP-on-miss); a +Fortunes letter rolls the steading's Fortunes the way
		// Requisition does; a no-roll letter posts its body as a description card. The letter is
		// marked resolved (moved to the Past letters fold, where the GM has a Resend) only once
		// its card has posted, so backing out of the prompt keeps it. What the card shows is
		// recorded on the letter as its outcome (love-letter-outcome.js), in the same write.
		// Returns true when resolved, false when the player backed out (the reader stays open).
		async _onResolveLoveLetter(itemId) {
			const item = this.actor?.items?.get(itemId);
			if (!item) { ui.notifications.warn("That love letter is no longer on this character."); return false; }
			if (!this.isEditable) return false;

			// The cards already in the log, so the one this resolve posts can be told from them.
			const before = new Set(game.messages?.keys?.() ?? []);
			let rolled;
			try {
				rolled = await this._rollLoveLetter(item);
			} catch (err) {
				console.error("Stonetop | Error resolving love letter:", err);
				ui.notifications.error("Could not resolve that love letter: see the console for details.");
				// Rethrow so the reader dialog keeps itself open and re-enables its button; the
				// letter is left unresolved so it isn't silently spent.
				throw err;
			}
			if (!rolled) return false;

			// No card found leaves a rolled letter `unrecorded` (shown as Resolved, not as read aloud).
			const card = findLoveLetterCard(item, this.actor, { skip: before });
			await setLoveLetterResolved(item, true, loveLetterOutcomeFromCard(item, card));
			return true;
		}

		// Post the letter's card. False when a prompt was backed out of, so nothing posted.
		async _rollLoveLetter(item) {
			const stat = normalizeRollType(item.system?.rollType);
			if (!stat) {
				await item.roll({ descriptionOnly: true });
				return true;
			}
			if (stat === "fortunes") return this._rollLoveLetterFortunes(item);

			return this._promptThenRoll(item, this._makeSyntheticRollable(item));
		}

		// Ask the roll prompt for a move, then roll it. `carried` rides to onRoll as it is. False when
		// either was backed out of, so nothing posted.
		async _promptThenRoll(item, rollable, { shiftKey = false, carried = null } = {}) {
			const prompted = await this._promptRollOptions({ shiftKey, rollable, title: item.name, moveItem: item });
			if (!prompted) return false;
			const handled = await this._stonetopCharacter.onRoll({ currentTarget: rollable }, { ...prompted, ...carried });
			return !!handled && handled !== "cancel";
		}

		// +Fortunes: the PC rolls the steading's Fortunes, settled as every steading roll is (a
		// held Rites of the Land advantage is spent here, by someone who can write the steading).
		// Posted as the character, so the letter's own "Mark XP on a miss" applies.
		async _rollLoveLetterFortunes(item) {
			const steadingActor = this._stonetopCharacter.getSteadingActor();
			if (!steadingActor) {
				ui.notifications.warn("This letter rolls +Fortunes, but this character isn't linked to a steading.");
				return false;
			}
			const prompted = await promptRoll({ title: item.name });
			if (!prompted) return false;
			const steading = new StonetopSteading(steadingActor);
			const terms = await settleSteadingRoll(steading, {
				moveName: item.name, statKey: "fortunes",
				chosenMode: prompted.rollMode ?? steadingActor.getFlag(STONETOP_SCOPE, "rollMode"),
				// This character is the one rolling: We Happy Few's shaken nerves bite here too (fight-states.js).
				answers: { nerves: ownShakenName(this.actor) },
				canSpend: !!steadingActor.isOwner,
			});
			await terms.spend();
			await item.roll({
				statOverride: "fortunes",
				statValue: steading.getStatValue("fortunes"),
				rollMode: terms.rollMode,
				modifier: prompted.situational ?? 0,
				...(terms.missAsPartial ? { missCountsAsPartial: terms.missAsPartial } : {}),
				...(terms.conditionNotes.length ? { conditionNotes: terms.conditionNotes } : {}),
			});
			return true;
		}

		// Roll a move this character does not hold: one the GM sent to chat (sent-moves/sent-move-flow.js),
		// handed over as an unsaved Item whose parent is this actor. The standard prompt and engine, as a
		// love letter's roll, and never _resolveMoveRollPrompts, whose name-keyed branches belong to the
		// book's moves. `messageFlags` stamps the roll's card. False when nothing was rolled. Settles only
		// once the roll is made or backed out of, the stat chooser included: the caller holds off a second
		// press until then.
		async rollBorrowedMove(item, { shiftKey = false, messageFlags = null } = {}) {
			if (!item || !this.isEditable) return false;
			const rollable = this._makeSyntheticRollable(item);
			if (!rollable) return false;
			const carried = { borrowed: item, messageFlags };
			if (normalizeRollType(item.system?.rollType) === "ask") return this._promptStatChoice(item, rollable, undefined, { shiftKey, carried });
			return this._promptThenRoll(item, rollable, { shiftKey, carried });
		}

		// The detached stand-in for a move row's rollable title (utils/move-rollable.js#moveRollable): null
		// for a move with no rollType (nothing to roll).
		_makeSyntheticRollable(item) {
			return moveRollable(item);
		}

		/**
		 * Use a move that grants a weapon: roll the attack it rides on, with that weapon already
		 * in hand. Purifying Flames is the whole case today — the Lightbearer's holy light
		 * "counts as a weapon (d10 damage, hand, close, area, 2 piercing) and you can choose to
		 * roll +WIS to Clash" — so clicking it Clashes with the light at +WIS, which is exactly
		 * the state a player used to reach by clicking Clash, picking +WIS, and then picking the
		 * light out of the weapon prompt.
		 *
		 * The other combination the move allows (the light in hand while rolling +STR) is still
		 * reachable the old way, since the weapon prompt offers the light whichever stat was
		 * chosen — so this shortcut costs nothing to leave un-asked.
		 *
		 * `moveItem` is the move the player CLICKED; `attack.item` is the Clash it becomes. The
		 * roll prompt is titled with the former (it's what they asked for), while the roll,
		 * its card, and the effects of having rolled all belong to the latter.
		 *
		 * BOTH CALLERS POST THE MOVE'S TEXT FIRST and then call this. A granting move has no
		 * rollType, so its title never rolls and a name-click is its only surface; taking that
		 * click for the attack alone would leave it the one move on the sheet its owner cannot show
		 * the table. The card then reads as the reason for the roll under it.
		 *
		 * THE CALLER OWNS THE EDITABILITY GATE, and deliberately: rollMoveById has already returned
		 * for a read-only sheet, while the Moves tab resolves the attack only when editable, so an
		 * observer gets the move's text and no roll. A guard here would swallow the difference.
		 */
		async _rollGrantedWeaponAttack(moveItem, attack, { shiftKey = false } = {}) {
			const rollable = this._makeSyntheticRollable(attack.item);
			if (!rollable) return;              // the attack move has no rollType — nothing to roll
			// Said, not enforced: whether the granted weapon is ready — a holy light actually
			// burning — and whether the foe is a creature of darkness are the table's call, the
			// same call the weapon picker already leaves them. WHICH state to look at and what to
			// say both come from the weapon's own row (data/weapons.js, via grantedWeaponAttackFor),
			// so the second granted weapon is a table entry rather than a branch here.
			if (attack.readyWhen && !this._stonetopCharacter?.[attack.readyWhen]) {
				ui.notifications?.info(game.i18n.localize(attack.unreadyNotice));
			}
			// Offered the lines of the Clash it becomes (rollOffers off `attack.item`, always an owned move,
			// see grantedWeaponAttackFor), as an ordinary Clash is; onRoll folds the ticked ones and pays for them.
			const prompted = await this._promptRollOptions({ shiftKey, title: moveItem.name, moveItem: attack.item });
			if (!prompted) return;              // player cancelled the roll prompt
			const handled = await this._stonetopCharacter.onRoll({ currentTarget: rollable }, {
				statOverride: attack.stat, ...prompted, weaponSlug: attack.weaponSlug,
			});
			// The same guard both other roll paths use. The weapon is pre-answered here, but the
			// TARGET prompt is not, and backing out of it is a roll that never happened — an
			// effect fired on one would be a mark laid, or a roster opened, for nothing.
			if (handled !== "cancel") await this._onMoveRolled(attack.item);
		}

		/**
		 * The rollable click handler, behind an in-flight guard: a double-click is ONE roll. The same
		 * rollable pressed again while its first press is still asking or rolling is stopped and let go,
		 * so it neither rolls twice nor falls through to the row's own handler. Keyed by what the rollable
		 * rolls rather than by its element, since the first press's writes re-render the sheet under the
		 * second; and per rollable, so another move can still be rolled while these dice animate (what the
		 * two would share, the +forward and a held promise, the character claims one roll at a time:
		 * StonetopCharacter#_claimNextRollOwed).
		 *
		 * @param {MouseEvent} ev
		 * @param {(ev: MouseEvent) => Promise<void>} handler  the click handler proper
		 * @returns {Promise<void>|undefined}
		 */
		_guardRollableClick(ev, handler) {
			const target = ev?.target;
			const rollable = target?.closest?.(".rollable")
				?? target?.closest?.(".stonetop-move-roll-chip")?.closest("li")?.querySelector(".rollable");
			const key = rollable && this.isEditable
				? [rollable.closest(".item")?.dataset?.itemId, rollable.dataset?.roll, rollable.dataset?.label, rollable.textContent?.trim()]
					.map(part => part ?? "").join("|")
				: null;
			this._rollablesInFlight ??= new Set();
			if (key !== null && this._rollablesInFlight.has(key)) {
				// Not an input being edited: those the handler leaves alone, and so does this.
				if (!(target.tagName === "INPUT" && !target.disabled && !target.readOnly)) ev.stopPropagation();
				return undefined;
			}
			if (key !== null) this._rollablesInFlight.add(key);
			const done = handler(ev);
			if (key === null) return done;
			return done.finally(() => this._rollablesInFlight.delete(key));
		}

		/**
		 * Everything a move roll has to ASK before the dice are thrown: the guided-move dialog,
		 * the "ask" stat picker, the alt-stat picker, then the pre-roll prompt (how to roll it,
		 * and any one-off modifier).
		 *
		 * One ladder, because it has to BE one — dragging a move to the hotbar must ask exactly
		 * what clicking its title on the sheet asks. It used to be written out twice, with a
		 * comment on the second copy telling the reader to keep the branch order in step with the
		 * first by hand; that instruction is what this replaces.
		 *
		 * Returns:
		 *   "handled"    a dialog took the roll over and owns it from here — the caller stops;
		 *   "cancel"     the player backed out of the roll prompt;
		 *   an object    { rollMode, situational } — spread straight into the roll call.
		 *
		 * The roll prompt is only for 2d6 move/stat rolls, never a raw formula (a damage die, a
		 * follower's attack) — so this answers correctly for ANY rollable on the sheet, which is
		 * what lets the general rollable handler share it with the move-only hotbar path.
		 *
		 * `pickContext` is what rollMoveById was handed for this roll (see MOVE_ROLL_INSTEAD).
		 */
		async _resolveMoveRollPrompts(rollable, { shiftKey = false, pickContext = null } = {}) {
			const insteadItem = this.actor.items.get(rollable.closest(".item")?.dataset?.itemId ?? "");
			// The book's moves only: a player's or GM's own move that shares a name (a homebrew "Hard to
			// Kill") rolls as itself, as _guidedMoveForRollable already keeps.
			const instead = insteadItem?.type === "move" ? MOVE_ROLL_INSTEAD[bookMoveName(insteadItem)] : null;
			if (instead && await instead(this, { shiftKey, pickContext })) return "handled";

			const guided = this._guidedMoveForRollable(rollable);
			if (guided) { this._openGuidedCharacterMove(guided, rollable); return "handled"; }

			const askItem = this._statChoiceMoveForRollable(rollable);
			if (askItem) { this._promptStatChoice(askItem, rollable, undefined, { shiftKey }); return "handled"; }

			const altChoice = await this._altStatChoiceForRollable(rollable);
			if (altChoice) {
				this._promptStatChoice(altChoice.item, rollable, altChoice.stats, { shiftKey, grants: altChoice.grants, rows: altChoice.rows });
				return "handled";
			}

			// A bare stat (the +CON on the stat block) with a blanket grant keyed to it: the same picker.
			const bareChoice = await this._bareStatAltChoice(rollable);
			if (bareChoice) {
				this._promptStatChoice(null, rollable, bareChoice.stats, { shiftKey, grants: bareChoice.grants, rows: bareChoice.rows });
				return "handled";
			}

			// A raw formula rollable is not a 2d6 move roll: there is nothing to ask about, so
			// nothing is asked and it goes out on the defaults.
			if (!rollable.classList.contains("move-rollable") && !_STAT_KEYS.has(rollable.dataset.roll)) {
				return { ...UNPROMPTED_ROLL };
			}
			return (await this._promptRollOptions({ shiftKey, rollable })) ?? "cancel";
		}

		_statChoiceMoveForRollable(rollable) {
			const itemId = rollable.closest(".item")?.dataset.itemId;
			if (!itemId) return null;
			const item = this.actor.items.get(itemId);
			if (!item || normalizeRollType(item.system?.rollType) !== "ask") return null;
			return item;
		}

		// A fixed-stat move (e.g. Clash +STR) becomes a stat choice when the actor owns a
		// move that grants an alternate stat for it (e.g. Skill at Arms → +DEX). Returns
		// { item, stats: [default, ...alts], grants: [grantingMove, …] } or null — the
		// granting moves come back so the picker can show the rule that earned the extra
		// stat (their own text carries the fictional trigger). See ALT_STAT_GRANTS. And the
		// matched `rows`, for the card line a stat's row owes once picked (altStatNotes).
		//
		// Only a LEARNED move grants: an un-learned Skill at Arms is kept on the sheet switched
		// off, and must not go on offering +DEX on a Clash. A background row (the Fox's The
		// Natural) grants to the character who took it, and is quoted by the background's own
		// sentence about the move, read off the playbook.
		//
		// Both sides are the BOOK's (owns-move.js#bookMoveName): a move a player wrote under a book move's
		// name acts as itself, so a homebrew "Clash" is offered no +DEX, and a homebrew "Skill at Arms"
		// grants none.
		async _altStatChoiceForRollable(rollable) {
			const itemId = rollable.closest(".item")?.dataset.itemId;
			if (!itemId) return null;
			const item = this.actor.items.get(itemId);
			if (!item || item.type !== "move" || bookMoveName(item) == null) return null;
			const defaultStat = normalizeRollType(item.system?.rollType);
			if (!defaultStat || !_STAT_KEYS.has(defaultStat)) return null; // skip "ask"/formula moves
			const found = await this._altStatRows({ moveName: item.name, defaultStat }, item.name);
			if (!found) return null;
			return { item, stats: [defaultStat, ...found.rows.map(g => g.altStat)], ...found };
		}

		// A BARE stat rollable (the stat block's +CON, no move behind it) becomes a stat choice when a
		// blanket grant is keyed to that stat: the Fox's Laugh at Danger, "When you are about to roll
		// +CON and you make a joke about the adversity you face, you can roll +CHA instead", which is
		// every +CON roll, not only a move's. Returns { stats, grants } as _altStatChoiceForRollable
		// does, or null. Only the `whenDefaultStat` rows can match, since there is no move to name.
		async _bareStatAltChoice(rollable) {
			const stat = rollable?.dataset?.roll;
			if (!_STAT_KEYS.has(stat) || rollable.closest?.(".item")?.dataset?.itemId) return null;
			const found = await this._altStatRows({ defaultStat: stat }, `+${stat.toUpperCase()}`);
			if (!found) return null;
			return { stats: [stat, ...found.rows.map(g => g.altStat)], ...found };
		}

		/**
		 * The ALT_STAT_GRANTS rows this character's LEARNED book moves and background match for `roll`
		 * (altStatGrantsFor's first argument), each with what granted it: the learned move, or the
		 * background's own sentence about `quotedAs` (_backgroundGrantQuote). `{ rows, grants }`, or null
		 * when no row matches.
		 */
		async _altStatRows(roll, quotedAs) {
			const learned = new Map(this.actor.items.filter(i => i.type === "move" && bookMoveName(i) != null && moveLearnedIn(i, this.actor.items)).map(i => [i.name, i]));
			const rows = altStatGrantsFor(roll, {
				learnedMoveNames: learned.keys(),
				...this._altStatBackground(),
			});
			const grants = [];
			for (const g of rows) {
				grants.push(g.ownsMove ? learned.get(g.ownsMove) : await this._backgroundGrantQuote(g.background, quotedAs));
			}
			// A homebrew move's or background's own "roll +CHA instead" for this move (homebrew-roll-bends.js),
			// beside the book's: a stat a book row already grants is offered once.
			if (roll.moveName) {
				for (const { altStat, grant } of (await this._stonetopCharacter?.homebrewStatGrants?.(roll.moveName, roll.defaultStat)) ?? []) {
					if (rows.some(r => r.altStat === altStat)) continue;
					rows.push({ whenMove: roll.moveName, altStat, ownsMove: grant.name });
					grants.push(grant);
				}
			}
			if (!rows.length) return null;
			return { rows, grants };
		}

		/** Who this character is, as an ALT_STAT_GRANTS background row asks it. */
		_altStatBackground() {
			return {
				playbook:   this.actor.system?.playbook?.name ?? null,
				background: this._stonetopCharacter?.background?.selectedSlug || null,
			};
		}

		/**
		 * A background that grants an alternate stat, shaped as the stat picker quotes a granting
		 * move: its label, and the paragraph of its text that names `moveName` (the rest of a
		 * background is who the character was, not the rule). A basic move's parenthetical is the
		 * sheet's, not the book's: Blood-Soaked Past says "Persuade", never "Persuade (vs. NPCs)".
		 */
		async _backgroundGrantQuote(background, moveName) {
			const found = ((await this._stonetopCharacter?.playbook?.())?.backgrounds ?? [])
				.find(b => b.slug === background.slug);
			const paragraphs = String(found?.description ?? "").match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? [];
			const named = String(moveName ?? "").replace(/\s*\([^)]*\)\s*$/, "");
			const rule = paragraphs.filter(p => stripHtmlToText(p).includes(named)).join("");
			return { name: background.label, system: { description: rule } };
		}

		// The pre-roll prompt (RollDialog.js), titled with whatever this sheet knows the roll by.
		// Returns an object to spread straight into a roll — `{ situational }`, plus `rollMode`
		// only when the window actually asked for one — or null when the player cancels so the
		// caller can abort. Shift skips the window. Pass a `rollable` to derive the title from
		// its move/stat, or an explicit `title`.
		//
		// TITLE DERIVATION IS ALL THIS ADDS. The window, the Shift shortcut, the two client
		// settings that decide which halves it asks and whether it opens at all, and the shape of
		// the answer all belong to promptRoll, which the steading sheet and the Requisition dialog
		// call for themselves — this is not a second front door to them.
		//
		// And the lines the character could spend on this roll (StonetopCharacter#rollOffers: a skin
		// of fine whisky on a Persuade), off the move the rollable sits on or the `moveItem` passed.
		// A roll with no move item behind it (onDirectStatRoll's) is offered its lines by the name it
		// is rolled under, `offersFor` (a guided move, Improvise, Know Things about an arcanum), less
		// the `offersExcept` sources the caller's own picker has already asked; and a bare stat
		// rollable the lines of no move (StonetopCharacter#directRollOffers).
		_promptRollOptions({ shiftKey = false, rollable = null, title = null, moveItem = null, offersFor = null, offersExcept = [] } = {}) {
			const moveName = rollable?.closest(".stonetop-item")?.querySelector(".stonetop-item-name")?.textContent?.trim();
			const statKey  = rollable?.dataset?.roll;
			const itemId   = rollable?.closest?.(".item")?.dataset?.itemId;
			const item     = moveItem ?? (itemId ? this.actor.items.get(itemId) : null);
			const ask = (offers = []) => promptRoll({
				shiftKey,
				title: title
					|| moveName
					|| (statKey && _STAT_KEYS.has(statKey) ? `Roll +${statKey.toUpperCase()}` : "Roll"),
				...(offers.length ? { offers } : {}),
			});
			const character = this._stonetopCharacter;
			const bareStat = !item && !offersFor && _STAT_KEYS.has(statKey);
			// A roll with nothing to offer asks at once rather than a tick later. The offers ride the
			// answer to onRoll or onDirectStatRoll (`offered`), which settles the ticked ones without
			// working them out a second time.
			const lines = item ? character?.rollOffers?.(item)
				: (offersFor || bareStat) ? character?.directRollOffers?.(offersFor, { except: offersExcept })
				: null;
			if (!lines) return ask();
			return Promise.resolve(lines).then(async offers => {
				const answer = await ask(offers ?? []);
				return answer && typeof answer === "object" ? { ...answer, offered: offers ?? [] } : answer;
			});
		}

		// `grants` are the moves that opened this choice up (empty for a move whose own
		// rollType is "ask"). Their text is quoted under the question so the player can
		// see the rule — and its fictional trigger, which we don't enforce — before picking.
		//
		// A null `item` is a bare stat roll (the stat block's +CON, opened up by Laugh at Danger):
		// no move behind it, so the stat picked is rolled straight, as the stat click rolls it.
		//
		// `rows` are the ALT_STAT_GRANTS rows that opened it: the one that granted the stat picked may owe
		// the card a line (Penitent's "the GM asks who you wronged back then"), passed as a condition note.
		//
		// `carried` rides to onRoll as it is: a move this character does not hold, and its card's stamp (rollBorrowedMove).
		//
		// Resolves once the chooser is done with: true when it rolled, false when it, the roll prompt or the
		// roll was backed out of.
		_promptStatChoice(item, rollable, statKeys = _STAT_KEYS, { shiftKey = false, grants = [], rows = [], carried = null } = {}) {
			const stats = this.actor.system?.stats ?? {};
			let settle;
			const settled = new Promise(resolve => { settle = resolve; });
			// The first press is the roll: core leaves the buttons live while the window closes, so a fast
			// double click presses twice (borrowed-move-roll.test.js).
			let rolling;
			const buttons = {};
			for (const key of statKeys) {
				const value = stats[key]?.value ?? 0;
				const label = Handlebars.helpers.statLabel(key);
				const notes = altStatNotes(rows, key);
				const noted = notes.length ? { conditionNotes: notes } : {};
				// Offer the roll prompt once the stat is chosen, mirroring the inline roll
				// path; Shift on the original click skips it, a cancel aborts the roll.
				const roll = async () => {
					if (!item) {
						const prompted = await this._promptRollOptions({ shiftKey, rollable, title: `Roll +${key.toUpperCase()}` });
						if (!prompted) return false;
						await this._stonetopCharacter.onDirectStatRoll(key, { ...prompted, ...noted });
						return true;
					}
					const prompted = await this._promptRollOptions({ shiftKey, title: item.name, moveItem: item });
					if (!prompted) return false;
					const handled = await this._stonetopCharacter.onRoll({ currentTarget: rollable }, { statOverride: key, ...prompted, ...noted, ...carried });
					return !!handled && handled !== "cancel";
				};
				buttons[key] = {
					// Settled with the roll as it starts, so the window closing behind it changes nothing.
					callback: () => { settle(rolling ??= roll()); return settled; },
					label: `${label} (${sign(value)})`,
				};
			}
			const whyHtml = grants.filter(Boolean).map(grant => {
				// A move that also turns something into a weapon (Purifying Flames' holy light)
				// changes the damage, not just the stat — spell that out here, since the damage
				// die is the part that's easy to miss in the move's prose.
				const granted = grantedWeaponForMove(grant.name);
				const weaponNote = granted
					? `<p class="stonetop-stat-picker-weapon"><i class="fas fa-dice-d10" aria-hidden="true"></i>
						Choosing ${_esc(Handlebars.helpers.statLabel(granted.whenStat))} means the
						<strong>${_esc(granted.meta.name)}</strong> is your weapon: 
						<strong>${_esc(weaponTraitText(granted.meta))}</strong>, in place of your own damage die.</p>`
					: "";
				return `<div class="stonetop-stat-picker-why">
					<strong>${_esc(grant.name)}</strong>
					${grant.system?.description ?? ""}
					${weaponNote}
				</div>`;
			}).join("");
			// What the move itself says each stat means here — Defy Danger's and Interfere's six
			// printed approaches, read off the move rather than restated (see statApproaches).
			// Without them this window asks "which stat?" and shows six abbreviations, when the
			// answer the player needs is on the move in front of them.
			const approaches = statApproaches(item?.system?.description);
			const listed = [...statKeys].filter(key => approaches[key]);
			const approachHtml = listed.length
				? `<ul class="stonetop-stat-picker-approaches">${listed.map(key =>
					`<li><strong>${_esc(Handlebars.helpers.statLabel(key))}</strong> ${_esc(approaches[key])}</li>`).join("")}</ul>`
				: "";
			new Dialog({
				title: `${item?.name ?? `Roll +${String([...statKeys][0] ?? "").toUpperCase()}`}: Choose a Stat`,
				content: `<p>Which stat are you rolling with?</p>${approachHtml}${whyHtml}`,
				buttons,
				render: bringDialogToFront,
				close: () => settle(false),
			}, { width: 480, classes: ["dialog", "stonetop", "stonetop-stat-picker-dialog"] }).render(true);
			return settled;
		}

		/**
		 * What an EXPEDITION move opens before any dice, given the row's name element: its own
		 * bespoke dialog (Requisition's assets, Outfit's load) or its guided step. Answers true
		 * when it took the click, false when the move has neither and the ordinary roll should
		 * go ahead.
		 *
		 * ONE COPY, TWO CALLERS, and they are two halves of the same click. The row's title is a
		 * `.rollable` now, so tapping it lands in the rollable handler while tapping the empty
		 * space beside it lands in the row handler — and both have to give the same answer, or
		 * Requisition means the assets dialog or the stat picker depending on which pixel was
		 * hit. That is exactly the split this replaced: the old dice icon rolled and the old
		 * name opened the dialog, and which one a player got was which one they aimed at.
		 *
		 * Guarded on the class rather than the name table alone: `stonetop-expedition-move-open`
		 * is only on the sidebar's expedition rows (character.hbs), so a playbook move that
		 * happens to share a name with one of these cannot borrow its door.
		 */
		_openExpeditionMoveDoor(li) {
			// Takes the ROW, because the row is what both callers already hold and what this
			// needs anyway: it reads the name off it and then the rollable beside it. Handed the
			// name element instead, the rollable path had to walk li → name → li to get back
			// here, which on the sidebar rows means starting from the element it ended at.
			const nameEl = li?.querySelector?.(".stonetop-move-name");
			if (!nameEl?.classList?.contains("stonetop-expedition-move-open")) return false;
			const moveName = nameEl.textContent.trim();
			const handler = EXPEDITION_MOVE_HANDLERS[moveName];
			if (handler) { handler(this); return true; }
			const guide = GUIDED_CHARACTER_MOVES[moveName];
			const rollable = li.querySelector(".rollable");
			if (guide && _guidedCharacterMoveHasAction(guide, rollable)) {
				this._openGuidedCharacterMove({ name: moveName, guide }, rollable);
				return true;
			}
			return false;
		}

		_guidedMoveForRollable(rollable) {
			const li = rollable.closest(".stonetop-item");
			const name = li?.querySelector(".stonetop-item-name")?.textContent?.trim()
				?? rollable.dataset.label?.trim();
			// A player-authored custom move (the custom-move flag, not moveType "other", which a
			// GM-dropped foreign move also carries) that happens to share a guided move's name
			// should roll as itself, not hijack the built-in dialog — and its text is its own, so
			// it never earns a deferred-spend door off it either.
			const item = li?.dataset.itemId ? this.actor.items.get(li.dataset.itemId) : null;
			if (bookMoveName(item, name) == null) return null;
			// The hand-written table first, so the two moves that spend AND roll on one trigger
			// keep the gate that refuses their dice; anything left is asked whether its own
			// printed text charges Stock at a trigger of its own.
			const guide = GUIDED_CHARACTER_MOVES[name] ?? this._deferredStockGuide(name, item);
			return guide ? { name, guide } : null;
		}

		/**
		 * The dialog a move gets when it SPENDS at one trigger and ROLLS at another.
		 *
		 * Three shipped moves are that shape, all the Blessed's: Veil pays at the veiling and
		 * rolls when the deception is scrutinised; Amulets & Talismans pays at the crafting and
		 * rolls when that harm actually comes; Wards & Bindings pays at the marking and rolls
		 * when the wards are first tested. Because they roll, their title IS the `.rollable`, so
		 * a click on it went straight to the dice and the Stock they cost had no surface anywhere
		 * on the sheet — the card's Spend button only ever reaches a move that does NOT roll. A
		 * Blessed could veil all session and never be asked to pay, and one with an empty pouch
		 * was never told they could not veil at all.
		 *
		 * DERIVED, NOT LISTED. The price is read off the move's own printed text, by the same
		 * reader the chat card's Spend button uses, so this family is "rolls, and says it costs
		 * Stock" rather than a roll-call of three names to drift from the book.
		 *
		 * `spend` rather than `cost`, and the difference is the whole point: a `cost` refuses the
		 * ROLL when it cannot be paid, and refusing THESE rolls would deny a Blessed the roll for
		 * a charm they paid for sessions ago. A `spend` gates its own button and nothing else.
		 */
		_deferredStockGuide(name, item) {
			const source = this._printedMoveSource(name, item);
			const spend  = stockCostFromDescription(source?.description);
			if (!spend) return null;
			return {
				spend,
				// The move's OWN body, laid out exactly as its row and its card lay it out. A
				// hand-written trigger line here would be a third copy of prose that already
				// ships in the compendium — the thing the guide table shed 24 entries to stop.
				bodyHtml: moveBodyHtml(source.description, source.moveResults ?? null),
				printed:  source,
				// ⚠ CARRIED SO THE DIALOG CAN FIRE WHAT MAKING THE MOVE DOES. Both roll entry
				// points consult MOVE_ROLL_EFFECTS themselves, and both stop at this guide: a move
				// that opens a dialog answers "handled" and never reaches their tail. Without this
				// the two Blessed marking moves that spend — Amulets & Talismans and Wards &
				// Bindings, which are the whole of that table — would lay a charm the roster never
				// heard about. Null for an un-owned playbook row, which lays nothing.
				item:     item ?? null,
				// What the spend may buy on top, off the item's BOOK name (DEFERRED_SPEND_EXTRAS: Amulets
				// & Talismans' Potent Workings). Null for an un-owned row, which buys nothing extra either.
				spendExtra: DEFERRED_SPEND_EXTRAS.get(bookMoveName(item)) ?? null,
				// The one thing the window has to explain, and the reason the Roll button is not
				// gated beside the Spend one: this move has two moments, and the dice belong to
				// the later of them. It reads under the price in both states, so a Blessed with
				// an empty pouch is told what they can still do as well as what they cannot.
				note: `The ${spend.label} is spent at the first trigger; the roll comes at the second. `
					+ `Roll on its own when you are rolling for a use you have already paid for.`,
			};
		}

		/**
		 * The guide behind an arcanum's back-side move, so a mystery opens the same dialog a
		 * playbook move does. `bodyHtml` carries the move's own authored prose (a playbook guide
		 * carries a hand-written `trigger` line instead), the card's options become the tickable
		 * list, and `card` is what a "Send to chat" or a roll posts. Rolling is gated on the
		 * move's □ being marked — an unlearned mystery reads, it does not yet act. A move printed
		 * on the card's FRONT has no □ and is gated on the card being identified instead
		 * (CharacterArcana#getArcanumMove).
		 *
		 * Two Seeker moves reach in here (arcana-seeker-moves.js): Mind Over Magic adds a +INT roll
		 * beside the printed stat, and Improvise offers an un-learned mystery a roll of its own
		 * (`improvise`), which needs the card's slug to mark its 10+ step. So does the Fox's Laugh at
		 * Danger, a +CHA roll beside a printed +CON. Each swap is a roll of its own (`altRolls`).
		 */
		_arcanumMoveGuide(move, arcanumSlug = null) {
			// The options list renders as ticks below, so drop the printed copy of it from the
			// body rather than showing the same list twice.
			const body = move.picks.length && move.listHtml
				? move.description.replace(move.listHtml, "")
				: move.description;
			const roll = (move.learned && this.isEditable) ? move.roll : null;
			const improvise = improviseOffer(this.actor, move, arcanumSlug, { editable: this.isEditable });
			return {
				altRolls:   roll ? arcanumAltRolls(this.actor, roll) : [],
				improvise,
				...(improvise ? { note: "Not unlocked yet. To Improvise it, ask the GM what fool risks it requires "
					+ "and what consequences you'll incur; if you go for it, roll +INT." } : {}),
				bodyHtml:   body,
				card:       move.description,
				picks:      move.picks,
				picksLabel: move.picksLabel,
				// How many of that list the mystery allows, read off its own lead-in — the
				// denominator in the tally over the boxes (see _openGuidedCharacterMove).
				pickMax:    move.pickMax,
				roll,
				// "(and don't mark XP)" on its 6- (the Timeless Vault): the roll marks none (data/arcana-moves.js).
				...(move.noXpOnMiss ? { noXpOnMiss: true } : {}),
				post:       "Send to chat",
			};
		}

		/**
		 * A guided move's dialog: what the move says, its result tiers, whatever it asks you to
		 * choose from, and the button that rolls it. Deliberately holds no free-text boxes —
		 * nothing would store what was typed into them, so they only stood between the move and
		 * its roll (the homefront dialogs on the steading sheet lost theirs for the same reason).
		 */
		// ASYNC because the Stock purse is read live (see _stockCostView). Every caller opens it and
		// moves on, so none of them waits on the window.
		async _openGuidedCharacterMove({ name, guide }, rollable) {
			// Struggle as One is the whole party's move, not one character's roll: it goes to the shared
			// window (module/struggle/), from every way the move can be reached.
			if (name === STRUGGLE_MOVE) return this._onStruggleAsOne();
			const resultsHtml = guide.results?.length
				? `<div class="stonetop-homestead-reference">
					<strong>Results</strong>
					<ul>${guide.results.map(result => `<li>${_formatResultLine(result)}</li>`).join("")}</ul>
				</div>`
				: "";
			const picksHtml = guide.picks?.length
				? `<div class="stonetop-homestead-reference">
					<strong>${_esc(guide.picksLabel ?? "Choose")}</strong>
					<div class="stonetop-homestead-choice-list">
						${guide.picks.map((pick, index) => `<label class="stonetop-homestead-choice">
							<input type="checkbox" class="stonetop-check" name="pick.${index}" value="${_esc(pick)}">
							<span>${_esc(pick)}</span>
						</label>`).join("")}
					</div>
				</div>`
				: "";

			// A guide may roll without an owned item (e.g. expedition moves): `guide.roll`
			// is a stat key, or "ask" to let the player pick a stat in the dialog.
			const askStat = !rollable && guide.roll === "ask";
			const statPickerHtml = askStat
				? `<label class="stonetop-homestead-field stonetop-guided-stat-pick">
					<span>Roll with</span>
					<select name="guidedRollStat">${_STAT_CHOICES.map(([key, label]) => `<option value="${key}">+${label}</option>`).join("")}</select>
				</label>`
				: "";

			// A move that CHARGES before it rolls (Danu's Grasp: "spend 1 Stock and roll +WIS").
			// `cost` is null for every other guide, and then none of this applies.
			const cost = guide.cost ? await this._stockCostView(guide.cost) : null;
			// A move that spends at ONE trigger and rolls at ANOTHER (Veil, Amulets & Talismans,
			// Wards & Bindings — see _deferredStockGuide). Priced and gated the same way, out of
			// the same purse, but it gates its OWN button only: the roll below belongs to the
			// second trigger, and a Blessed rolling for a veil they paid for last session must
			// still be able to make it with an empty pouch.
			const spend = guide.spend ? await this._stockCostView(guide.spend) : null;
			// What the spend may buy on top (`spendExtra`, DEFERRED_SPEND_EXTRAS: Potent Workings in the
			// Amulets & Talismans crafting window). Offered while its move is LEARNED, priced at the whole
			// of what the spend would then cost, so the same purse (pouch, Boon, a Vessel's HP) pays for
			// both in one go. Null everywhere else.
			const extra = guide.spendExtra ?? null;
			const extraCost = spend && extra && ownsLearnedMoveNamed(this.actor, extra.ownsLearned)
				? await this._stockCostView({ ...guide.spend, amount: spend.amount + extra.amount })
				: null;

			const buttons = {
				cancel: { label: "Cancel" },
			};
			// Borrow Power's loan: "Store it in your pouch in place of 1 Stock" (sacred-pouch.js). The first
			// of the move's two moments, so it sits before the roll, the same way a deferred spend does.
			// LEARNED only, and for a sheet this user may write.
			if (guide.pouchStore && this.isEditable && ownsLearnedMoveNamed(this.actor, name)) {
				buttons.pouchStore = {
					label: guide.pouchStore.label,
					callback: async () => {
						await this._renderAfter(storeInPouch(this.actor, guide.pouchStore.kind, { moveName: name }));
					},
				};
			}
			// Declared BEFORE the roll so it sits leftmost of the affirmatives: making the move is
			// the first of its two moments and rolling is the later one, and that is the order the
			// player reads them in. Built only when the purse can cover it — the gate is the
			// missing button, exactly as it is for Danu's Grasp, and the readout above says why.
			if (spend?.affordable) {
				buttons.spend = {
					label: `Spend ${spend.amount} ${spend.label}`,
					callback: async html => {
						// The extra's choice (a Potent Workings potency), when it was offered and
						// taken: the price grows by its amount, and what the spend lays carries it.
						const potency = extraCost ? extra.read(html) : null;
						if (potency?.invalid) {
							ui.notifications?.warn(extra.invalid);
							return;
						}
						const price = potency ? { ...spend, amount: spend.amount + extra.amount } : spend;
						// The purse is re-read in there, so a pouch emptied on the sheet behind
						// this non-modal dialog pays nothing and posts nothing.
						const paid = await this._spendStockCost(price, html, name);
						if (!paid) return;
						// The card is the table's record that the move was made — the same reason
						// the Stock moves that never roll pay on theirs. It carries no Spend
						// button of its own (_postMoveCard's default), or this one use of the move
						// could be charged for twice.
						await this._postMoveCard(name,
							moveCardBody(guide.printed?.description ?? "", guide.printed?.moveResults ?? null)
							+ (potency ? `<p class="stonetop-move-cost-receipt">${_esc(extra.receipt(potency))}.</p>` : "")
							+ `<p class="stonetop-move-cost-receipt">${_esc(stockReceipt(paid, price.amount, paid.lost))}.</p>`);
						// AND WHAT MAKING IT DOES BEYOND THE CARD. This is the first of the move's
						// two moments and the one the fiction lays something at: the charm is
						// crafted here, and the roster is where a charm laid is written down. See
						// MOVE_ROLL_EFFECTS, and `item` on the guide for why it is asked here.
						await this._onMoveRolled(guide.item, { phase: "spend", potency });
					},
				};
			}
			if (rollable && (!cost || cost.affordable)) {
				buttons.roll = {
					label: `Roll +${(rollable.dataset.roll ?? "").toUpperCase()}`,
					// Ask how to roll it before posting, so cancelling is a clean abort (nothing
					// hits the chat). Title comes from the rollable's move/stat.
					//
					// The cost is paid AFTER the prompt and BEFORE the dice: backing out of the
					// prompt spends nothing, and any roll that happens has been paid for.
					callback: async html => {
						const prompted = await this._promptRollOptions({ rollable });
						if (!prompted) return;
						if (cost && !(await this._spendStockCost(cost, html, name))) return;
						await this._postGuidedCharacterMove(name, guide, html);
						// The chat as it stood before the dice, so an effect that reads this roll's
						// card (an Amulets charm used up on the tier) cannot take an older one for it:
						// every message but those created from here on, watched rather than copied.
						const fresh = new Set();
						const watch = Hooks.on("createChatMessage", m => fresh.add(m.id));
						const seen = { has: id => !fresh.has(id) };
						try {
							const made = await this._stonetopCharacter.onRoll({ currentTarget: rollable }, prompted);
							// A weapon or target prompt backed out of threw no dice, and fires nothing.
							if (!made || made === "cancel") return;
							// The same tail the Moves tab's own click and the hotbar both run after a
							// roll, and for the same reason: a guided move reaches the dice through
							// here instead of through them. `_onMoveRolled` answers for a guide that
							// carries no item: every one of them but the deferred-spend family.
							await this._onMoveRolled(guide.item ?? null, { phase: "roll", seen });
						} finally {
							Hooks.off("createChatMessage", watch);
						}
					},
				};
			} else if (guide.roll && !cost) {
				const fixedStat = askStat ? null : guide.roll;
				const rollWith = chosenStat => async html => {
					const stat = chosenStat ?? html[0]?.querySelector('[name="guidedRollStat"]')?.value ?? "wis";
					// A move roll with no item behind it: offered its lines by the move's name.
					const prompted = await this._promptRollOptions({ title: name, offersFor: name });
					if (!prompted) return;
					await this._postGuidedCharacterMove(name, guide, html, { withText: !guide.card });
					// "roll +nothing" (the Demonhide Cloak's The Flesh Remembers) is a flat 2d6:
					// no stat stands behind it, so the value is spelled out rather than looked up.
					const flat = stat === "nothing" ? { statValue: 0 } : {};
					// The move's own ladder on the roll card (an arcanum mystery's printed text, `guide.card`),
					// so the card marks the rung the dice landed on as an item move's card does.
					const ladder = guide.card ? { moveDescription: moveCardBody(guide.card, null) } : {};
					// A move whose 6- says "don't mark XP" (an arcanum's, from _arcanumMoveGuide) marks none on a miss.
					const noXp = guide.noXpOnMiss ? { noXpOnMiss: true } : {};
					// A penalty the card marks against this move (the Hec'tumel Codex's Casting penalty), folded into
					// the roll's one-off modifier and named on the card beside it.
					const penalty = guide.penalty ? {
						situational:    (Number(prompted.situational) || 0) + guide.penalty.value,
						conditionNotes: [...(prompted.conditionNotes ?? []), guide.penalty.note],
					} : {};
					// A back mystery the card's owner may not read yet rolls to the GM alone, as its post does.
					const hidden = await this._arcanumRollWhisper(guide.chatAs);
					// The damage the move's own words deal on a hit ("the Scepter deals 2d4 damage (messy, ignores
					// armor)"), as a damage button on that tier's row (arcana-move-damage.js; audit EDG-4).
					const dealt = guide.card ? arcanumMoveDamageActions(guide.card, name) : null;
					const damage = dealt ? { tierActions: { ...(prompted.tierActions ?? {}), ...dealt } } : {};
					await this._stonetopCharacter.onDirectStatRoll(stat, { moveName: name, ...ladder, ...flat, ...noXp, ...prompted, ...penalty, ...hidden, ...damage });
				};
				buttons.roll = {
					// "roll +nothing" is a flat 2d6, so its button is a plain "Roll", not "Roll +NOTHING".
					label: fixedStat && fixedStat !== "nothing" ? `Roll +${fixedStat.toUpperCase()}` : "Roll",
					callback: rollWith(fixedStat),
				};
				// Mind Over Magic's "+INT instead of the stat you'd normally roll", Laugh at Danger's
				// "+CHA instead" of a +CON: a button each beside the printed one, named for the move, so
				// the choice is made by the press.
				if (fixedStat) {
					(guide.altRolls ?? []).forEach((alt, i) => {
						buttons[i ? `rollAlt${i}` : "rollAlt"] = { label: alt.label, callback: rollWith(alt.stat) };
					});
				}
			}
			// Improvise, for a mystery not yet learned: its own +INT roll, whose card carries the
			// "use it this once" and the 10+'s step (arcana-seeker-moves.js).
			if (guide.improvise) {
				buttons.improvise = {
					label:    `${IMPROVISE} (roll +INT)`,
					callback: () => this._rollImprovise(guide.improvise, guide.chatAs),
				};
			}

			// Declared after the roll so it sits to its right (the shared dialog-button rules
			// order affirmatives by source, cancel last). An arcanum move with options but no
			// dice would otherwise offer nothing but Cancel; one that DOES roll still wants a
			// way to read itself out to the table without spending the roll.
			if (guide.post) {
				buttons.post = {
					label: guide.post,
					callback: html => this._postGuidedCharacterMove(name, guide, html),
				};
			}

			new Dialog({
				title: name,
				content: `<form class="stonetop-homestead-dialog stonetop-character-move-dialog">
					${guide.bodyHtml
						? `<div class="stonetop-arcanum-move-body">${guide.bodyHtml}</div>`
						: `<p class="stonetop-homestead-trigger"><em>${_esc(guide.trigger)}</em></p>`}
					${cost ? this._stockCostHtml(cost) : ""}
					${spend ? this._stockCostHtml(spend, { deferred: true }) : ""}
					${extraCost ? extra.html(extraCost) : ""}
					${statPickerHtml ? `<div class="stonetop-homestead-fields">${statPickerHtml}</div>` : ""}
					${resultsHtml}
					${picksHtml}
					${(guide.noteFor?.(this.actor) ?? guide.note) ? `<p class="stonetop-homestead-note">${_esc(guide.noteFor?.(this.actor) ?? guide.note)}</p>` : ""}
				</form>`,
				buttons,
				// Read off the buttons that were actually BUILT, never off the guide: a rollable
				// move whose cost is unaffordable (a Blessed opening Danu's Grasp with an empty
				// pouch) has no `roll` button, and naming a missing one makes Enter submit
				// `undefined`, which throws inside Dialog#submit.
				default: buttons.roll ? "roll" : (buttons.post ? "post" : "cancel"),
				// An arcanum move's body is the card's own prose, so its ◇/○/□ want the same
				// styled glyphs the card gives them. A playbook guide's text is plain and has none.
				render: html => {
					bringDialogToFront(html);
					if (guide.bodyHtml) wrapStonetopGlyphsInEl(html[0]);
					// The same tally a chat card's pick list carries. A mystery makes its choice
					// HERE rather than in chat — it is the one move surface where the list is not
					// on a card — so without this it is the one place a player still has to count
					// their own ticks. Its cap comes off the mystery's own lead-in (arcana-moves.js
					// reads it), and is 0 for a guide that never had a count to read.
					// `enforce`, because these boxes have no handler of their own: a chat card's pick
					// list releases an over-cap tick from the handler that persists it, and a
					// mystery that says "choose 2" must not quietly submit three.
					wirePickTally(html[0]?.querySelector(".stonetop-homestead-choice-list"), guide.pickMax, { enforce: true });
				},
			}, { width: 520, classes: ["dialog", "stonetop", "stonetop-character-move-dialog"] }).render(true);
		}

		/**
		 * Rites of the Land. Reaches the steading because two of the move's three effects land
		 * there; opens anyway without one, so a Blessed in a world with no steading yet can still
		 * hold their Boon (the walkthrough simply offers nothing that needs a steading).
		 */
		_openRitesOfTheLand() {
			// LEARNED, as _onTheHoof is: a Rites kept switched off holds no Boon, sacrifices no
			// Surplus and promises no advantage. Clicking it posts its text and nothing more.
			if (!this.isEditable || !ownsLearnedMoveNamed(this.actor, RITES_OF_THE_LAND)) return;
			const steadingActor = this._stonetopCharacter.getSteadingActor();
			const steading = steadingActor ? new StonetopSteading(steadingActor) : null;
			openRitesOfTheLand({
				character: this._stonetopCharacter,
				steading,
				// "Once per season" is per overseer: the marker is keyed by this character.
				actorId: this.actor.id,
				year: steadingActor ? readCurrentYear(steadingActor) : 1,
				seasonId: steadingActor ? (readCurrentSeason(steadingActor)?.season ?? "") : "",
				onApplied: () => {
					this.render(false);
					for (const sheet of Object.values(steadingActor?.apps ?? {})) sheet.render(false);
				},
			});
		}

		/**
		 * What this character can pay a Stock cost out of, right now.
		 *
		 * Both tracks store checks SPENT, not held (see stock-cost.js), so what is left is
		 * `max - spent` in each. The Boon only appears for a Blessed who owns Rites of the Land,
		 * whose last line is "Spend Boon in lieu of Stock, 1-for-1" — without it, a Blessed
		 * holding Boon and an empty pouch would be refused a move the book grants them. A Vessel
		 * gets a third, their HP, which never runs dry.
		 */
		async _stockCostView({ amount = 1, label = "Stock" } = {}) {
			// THROUGH StonetopCharacter#stockSources, the reader the chat card's Spend button asks
			// too, so the two can never disagree about what the purse holds. It is read LIVE: the
			// render snapshot's pouch max existed only once the sheet had drawn, so a window opened
			// from the hotbar after a reload priced a raised pouch at its printed 3.
			const sources = await this._stonetopCharacter.stockSources();
			return {
				amount, label, sources,
				affordable: canPayStock(sources, amount),
				payable: payableStockSources(sources, amount),
			};
		}

		/**
		 * The price, the purse, and — when the pouch is empty — why there is no button.
		 * A purse the character has but cannot pay from is still SHOWN: "Stock 0 of 3" is the
		 * sentence that explains the missing button, where hiding it would read as a bug.
		 *
		 * `deferred` for a move that spends at one trigger and rolls at another, where the two
		 * sentences have to say something different: which of the move's two moments the price
		 * belongs to, and — when it cannot be paid — that the ROLL is still there, because it is
		 * for the later trigger and a use already paid for. Said the gating way round, the window
		 * would tell a Blessed that a veil they cast last session cannot be rolled for.
		 */
		_stockCostHtml(cost, { deferred = false } = {}) {
			// A homebrew move's prices in place of Stock (Witchcraft's) read as one line naming the move; the
			// picker below lists each.
			const insteadFrom = [...new Set(cost.sources.filter(s => s.standIn).map(s => s.standIn.from).filter(Boolean))];
			const purses = cost.sources.filter(s => !s.standIn).map(s =>
				`<span class="stonetop-move-cost-purse${s.remaining >= cost.amount ? "" : " is-empty"}">`
				// A Vessel's HP has no count to show; it reads as the trade the background offers.
				+ (s.vessel
					? `or lose <strong>${vesselHpFormula(cost.amount)}</strong> HP (Vessel)`
					: `${_esc(s.label)} <strong>${s.remaining}</strong> of ${s.max}`)
				+ `</span>`).join("")
				+ (insteadFrom.length ? `<span class="stonetop-move-cost-purse">or pay in its place, as ${_esc(insteadFrom.join(" or "))} says</span>` : "");
			// Only asked when there is genuinely a choice; one payable purse is spent silently.
			// Always asked when the Vessel's HP is on offer, even alone: the book says a Vessel
			// "may choose" to bleed, so it is never taken without being named. The pouch sits
			// first, so the select starts on it.
			const picker = mustAskStockSource(cost.payable)
				? `<label class="stonetop-homestead-field stonetop-move-cost-pick"><span>Spend from</span>
					<select name="stockCostSource">${cost.payable
						.map(s => `<option value="${_esc(s.key)}">${_esc(stockSourceChoiceLabel(s, cost.amount))}</option>`).join("")}</select>
				</label>`
				: "";
			const lead = deferred
				? `Costs ${cost.amount} ${_esc(cost.label)}, spent when you make the move, not when you roll.`
				: `Costs ${cost.amount} ${_esc(cost.label)}.`;
			const warn = deferred
				? `No ${_esc(cost.label)} left to spend, so you cannot make this move now.`
				: `No ${_esc(cost.label)} left to spend, so this move cannot be made. Replenish the pouch first.`;
			return `<div class="stonetop-move-cost${cost.affordable ? "" : " is-unaffordable"}">
				<p class="stonetop-move-cost-line"><strong>${lead}</strong> ${purses}</p>
				${cost.affordable ? picker : `<p class="stonetop-move-cost-warn">${warn}</p>`}
			</div>`;
		}

		/**
		 * Pay the cost. Returns false — and rolls nothing — if the purse emptied between the
		 * dialog opening and the button being pressed, which a non-modal dialog left open beside
		 * the sheet makes perfectly possible.
		 *
		 * On success it hands back the PURSE it charged, which is still truthy for the gated
		 * callers that only ask whether it was paid, and is what the deferred spend needs to say
		 * "Spent 1 Boon" on its card rather than guessing which of the two it took.
		 *
		 * Spending INCREMENTS the pouch and DECREMENTS the Boon — the purse is asked (see
		 * stock-cost.js), because the two count in opposite directions. A Vessel's HP is paid by
		 * a visible 2d4 roll (StonetopCharacter#spendStock), and the purse handed back carries the
		 * HP it took as `lost`, for the receipt.
		 */
		async _spendStockCost(cost, html, moveName) {
			const chosen = html?.[0]?.querySelector('[name="stockCostSource"]')?.value ?? null;
			const live = await this._stockCostView(cost);
			const source = live.payable.find(s => s.key === chosen) ?? defaultStockSource(live.sources, cost.amount);
			if (!source) {
				ui.notifications?.warn(`No ${cost.label} left to spend on ${moveName}.`);
				return false;
			}
			const { lost } = await this._stonetopCharacter.spendStock(source, cost.amount, { moveName });
			const left = purseLeftNote(source, cost.amount);
			ui.notifications?.info(`${moveName}: ${stockReceipt(source, cost.amount, lost)}${left}.`);
			this.render(false);
			return { ...source, lost };
		}

		/**
		 * A clicked move name on an arcanum's back. Resolves the move off the card, then takes
		 * the same fork a playbook move's name-click takes: a move with something to decide (a
		 * roll, a list to pick from) opens its dialog; one that is pure text posts straight to
		 * chat. Reading is never gated — an unlearned mystery posts like an un-owned playbook
		 * move — only the dice are (see _arcanumMoveGuide).
		 *
		 * `improvised` is an Improvise card's 7+ ("trigger the move ... as if you'd unlocked it"):
		 * the mystery opens as if learned, this once. An un-learned mystery that Improvise could
		 * reach opens its dialog even when it is pure text, since that is where the offer sits.
		 */
		async _onArcanumMoveName(arcanumSlug, moveSlug, { improvised = false } = {}) {
			const found = await this._stonetopCharacter.getArcanumMove(arcanumSlug, moveSlug);
			if (!found) return void ui.notifications.warn("That move is no longer on this arcanum.");
			const move = improvised ? { ...found, learned: true } : found;
			const guide = this._arcanumMoveGuide(move, arcanumSlug);
			// Where its "Send to chat" goes (_postGuidedCharacterMove): a back's move, to the GM alone
			// while the owner may not read the back.
			guide.chatAs ??= { slug: arcanumSlug, back: !isArcanumFrontMoveSlug(moveSlug) };
			// A penalty the card's own track puts on this move (the Hec'tumel Codex's Casting penalty ○○○○○,
			// -1 per mark, Book II p.556), on the roll and named on its card (arcana-seeker-moves.js).
			if (guide.roll) {
				const penalty = arcanumCastingPenalty(await this._stonetopCharacter.getArcanum?.(arcanumSlug), move,
					this._stonetopCharacter.arcanaBoxStates ?? {});
				if (penalty) {
					guide.penalty = penalty;
					guide.note ??= `${penalty.note}: ${penalty.value} on this roll, from the marks on the card.`;
				}
			}
			if (guide.roll || guide.picks.length || guide.improvise) {
				this._openGuidedCharacterMove({ name: move.name, guide }, null);
				return;
			}
			// A move read off an arcanum's back has no `system.moveResults` to draw on: it is prose
			// parsed out of the card (data/arcana-moves), so its outcomes are only ever in the
			// sentence. `moveBodyHtml` reads them back out of it, which is the same ladder the
			// arcana tab prints for the same move.
			await ChatMessage.create(await this._arcanumChatData(arcanumSlug, {
				content: moveChatCard(move.name, moveBodyHtml(move.description, null)),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
			}, guide.chatAs));
		}

		/**
		 * Chat data for a post read off an arcanum: to the GM alone when it shows the card's BACK and
		 * the card's owner may not read that back yet (a GM, or a peeking viewer, clicking a locked
		 * back), else in the poster's chat mode (whisperedAs), so "Private GM Roll" is honoured.
		 */
		async _arcanumChatData(slug, data, { back = true } = {}) {
			if (back && slug && !(await this._arcanumBackOpenToOwner(slug))) {
				data.whisper = ChatMessage.getWhisperRecipients("GM").map(u => u.id);
				return data;
			}
			return whisperedAs(data, null, currentChatMode());
		}

		/**
		 * The roll-card half of _arcanumChatData: `{whisper}` to the GM alone for a roll of a back
		 * mystery (`chatAs`, the guide's) the card's owner may not read yet, else {} (the roll follows
		 * the chat mode as any roll does).
		 */
		async _arcanumRollWhisper(chatAs) {
			if (!chatAs?.back || !chatAs.slug || await this._arcanumBackOpenToOwner(chatAs.slug)) return {};
			return { whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id) };
		}

		/** Whether the card's owner may read its back: the peek setting, or the owner's own rule (a GM reveal, or the card unlocked). */
		async _arcanumBackOpenToOwner(slug) {
			if (getBooleanSetting("arcanaPlayersSeeBothSides")) return true;
			return !!(await this._stonetopCharacter.arcanumBackOpenToOwner?.(slug));
		}

		/**
		 * Improvise an un-learned mystery (the button _arcanumMoveGuide's `improvise` puts on its
		 * dialog): the move's own +INT roll, whose card names the mystery and carries the 7+'s
		 * "use it this once" and the 10+'s step (arcana-seeker-moves.js#wireImproviseCard).
		 */
		async _rollImprovise(offer, chatAs = null) {
			if (!offer || !this.isEditable) return;
			const prompted = await this._promptRollOptions({ title: IMPROVISE, offersFor: IMPROVISE });
			if (!prompted) return;
			// Aimed at the mystery, not at whoever is still targeted on the map.
			// The move's text gets its tier ladder from rollStat (move-tiers.js#rollCardBody).
			const improvised = improviseRollOptions(this.actor, offer);
			// The card names a back mystery: to the GM alone while the owner may not read that back.
			const hidden = await this._arcanumRollWhisper(chatAs);
			await this._stonetopCharacter.onDirectStatRoll("int", { ...improvised, ...prompted, targets: [], ...hidden });
		}

		async _postGuidedCharacterMove(name, guide, html, { withText = true } = {}) {
			const form = html[0]?.querySelector(".stonetop-character-move-dialog");
			if (!form) return;
			const data = Object.fromEntries(new FormData(form));
			const selected = Object.entries(data)
				.filter(([key]) => key.startsWith("pick."))
				.map(([, value]) => String(value ?? "").trim())
				.filter(Boolean);
			// An arcanum move posts as a move card — its printed text, plus whatever was ticked —
			// so it reads in chat exactly like the playbook move whose name-click it mirrors. A
			// playbook guide has no card of its own and posts what was ticked on its own.
			if (guide.card) {
				const picked = selected.length
					? `<ul class="stonetop-arcanum-move-picks">${selected.map(pick => `<li>${_esc(pick)}</li>`).join("")}</ul>`
					: "";
				// A ROLLED mystery's roll card carries the printed text and its ladder already (rollWith
				// in _openGuidedCharacterMove), so the card posted ahead of it keeps only what was
				// ticked, and is not posted at all when nothing was.
				if (!withText && !picked) return;
				const data = {
					// Laid out with its tier ladder, as the same move's text-only post is (_onArcanumMoveName).
					content: moveChatCard(name, (withText ? moveBodyHtml(guide.card, null) : "") + picked),
					speaker: ChatMessage.getSpeaker({ actor: this.actor }),
				};
				// No `chatAs` (a playbook guide): `back: false` is the plain chat-mode post.
				await ChatMessage.create(await this._arcanumChatData(guide.chatAs?.slug, data, guide.chatAs ?? { back: false }));
				return;
			}
			postMoveToChat(this.actor, name, selected.length ? [{ label: "Selected", value: selected.join("\n") }] : []);
		}

		// A new background takes back the old one's move and grants its own (settleBackgroundMoves),
		// and the same for the special possessions and the arcanum it hands over (settleBackgroundPossessions,
		// settleBackgroundArcana). When the move going has something on it, a held track (Rites of the
		// Land's Boon) or marks, the player is told first and may stay; nothing else about a change asks.
		// An arcanum with play on it never goes, so it has nothing to warn about.
		// The neighbors it names are filed on the steading too (_fileBackgroundNeighbors). Neighbors
		// are the steading's, not the character's, so a change AWAY takes none of them back.
		//
		// A background with setup choices (A Life of Crime: "either Burgle or Light Fingers (your
		// choice) as an extra move, and either burglar tools or a hidden stash (your choice) as an
		// additional special possession. Go mark them now.") asks them before anything is settled, so
		// the settle steps grant the picks as onboarding's do; the picks are stored with the background
		// in one write. A change away from one drops its picks in that write too, or switching back
		// would regrant them unasked. The warning about a move going comes before the picks: a player
		// who stays on the old background has answered nothing for the new one. It is asked of the
		// switch with no picks made yet (a move the old background gave that only a new pick would give
		// back is warned about), so it never waits on them.
		async _onBackgroundChange(ev) {
			const slug = ev.currentTarget.value;
			const character = this._stonetopCharacter;
			const previous = character.backgroundState();
			const unpicked = (slug ?? "") === (previous.slug ?? "") ? previous : { slug, setupChoices: {} };
			const dropping = await character.backgroundMovesDropped(previous, unpicked);
			if (dropping.length && !(await this._confirmBackgroundMovesDropped(previous.slug, slug, dropping))) {
				this.render(false);
				return;
			}
			const setupChoices = await this._askBackgroundSetupChoices(slug, previous);
			if (setupChoices) await character.background.selectBackground(slug, { setupChoices });
			else await character.background.selectBackground(slug);
			await character.settleBackgroundMoves(previous);
			await character.settleBackgroundPossessions(previous);
			await character.settleBackgroundArcana(previous);
			// Mid-play, so the new background's tracks start empty (no "start of play" Enigma).
			await character.settleBackgroundResources(previous);
			if (slug && slug !== previous.slug) {
				await this._fileBackgroundNeighbors(slug);
				// A background that leaves an answer to the player (the Witch Hunter's Well Versed topic)
				// asks it, the answer kept from the old background pre-picked when it is among the offers.
				await this._askBackgroundAnswers();
				// The Seeker's backgrounds each list 3 major arcana: the old major goes while untouched,
				// and 1 of the new list is asked for with its mark.
				await this._askSeekerMajorArcanum();
			}
		}

		/**
		 * The Seeker's major arcanum after a background switch (StonetopCharacter#
		 * settleSeekerMajorOnBackground, user ruling 2026-09-26): a major the new background lists
		 * stays; an as-granted one not listed is released and 1 of the new list asked for with its
		 * mark (SeekerMajorArcanumDialog), as is a first background with no major held; a played one
		 * stays, with a notice, and no second one is offered. "Choose later" leaves no major.
		 */
		async _askSeekerMajorArcanum() {
			const character = this._stonetopCharacter;
			const { plan, background, offered, locked, major } = await character.settleSeekerMajorOnBackground();
			if (plan === "stays") {
				const name = (await character.getArcanum(major))?.front?.title ?? major;
				ui.notifications?.info?.(format("stonetop.seekerMajor.stays", { major: name }));
				return;
			}
			if (plan !== "ask" && plan !== "replace") return;
			const cards = (await Promise.all(offered.map(slug => character.getArcanum(slug)))).filter(Boolean);
			// The world's "any major" switch adds "Choose a different arcanum"; never beside a GM's grant.
			const other = !locked && getBooleanSetting("seekerAnyMajorArcanum");
			let pick = await SeekerMajorArcanumDialog.ask(background, cards, { other });
			if (pick?.other) pick = await this._askOtherSeekerMajor(background);
			if (pick?.major) await character.chooseSeekerMajor(pick.major, pick.marks);
		}

		// "Choose a different arcanum" from the Details tab's ask (pickOtherSeekerMajor), then the same
		// ask for its 1 mark. A GM pressing it sees what a player would; the GM's full list is the
		// Arcana tab's "Give a major arcanum".
		async _askOtherSeekerMajor(background) {
			const slug = await pickOtherSeekerMajor({ background });
			const card = slug ? await this._stonetopCharacter.getArcanum(slug) : null;
			return card ? SeekerMajorArcanumDialog.ask(background, [card]) : null;
		}

		/**
		 * The Arcana tab's "Choose your major arcanum" (the cue StonetopCharacter#seekerMajorOwed
		 * raises after "Choose later"): the same ask the background switch makes, applied the same
		 * way. Owner or GM only.
		 */
		async _onSeekerMajorOwed() {
			if (!this.isEditable) return;
			if (!(await this._stonetopCharacter.seekerMajorOwed())) return;
			await this._askSeekerMajorArcanum();
			this.render(false);
		}

		/**
		 * The Arcana tab's GM row: `{ shown, name }`, shown to a GM in edit mode on a playbook whose
		 * backgrounds list major arcana, `name` the given card's front title or "". Edit mode only:
		 * it is a setup control, and in play it sat at the top of every Seeker's tab.
		 */
		async _seekerMajorGrantRow(playbookDoc) {
			const character = this._stonetopCharacter;
			if (!game.user?.isGM || !this._editMode) return { shown: false, name: "" };
			// A character still being made has no playbook yet: the one its player's walkthrough is on,
			// so the GM can give the major while the player's window is open (it redraws on the grant).
			const playbook = playbookDoc ?? await character.playbookInCreation?.();
			const shown = (playbook?.backgrounds ?? []).some(bg => bg?.majorArcana?.length);
			// A grant whose card is gone reads as none here too, as it does to the offer: the bare slug
			// of a deleted card is no name (`liveSeekerMajorGrant`; this row is GM-only).
			const grant = shown ? (character.seekerMajorGrant?.() ?? "") : "";
			const card = grant ? await character.getArcanum(grant) : null;
			const name = card ? normalizePlaybookGlyphs(card.front?.title ?? grant) : "";
			return { shown, name };
		}

		/** The GM row's button: give, change or take back this Seeker's starting major. */
		async _onGiveSeekerMajor() {
			const character = this._stonetopCharacter;
			const written = await giveSeekerMajor(character, { background: await character.selectedBackground(), name: this.actor.name });
			if (written) this.render(false);
		}

		/**
		 * Ask the current background's answers that are the player's to pick (StonetopCharacter#
		 * backgroundAnswerAsks: the Witch Hunter's "Well Versed in (pick 1) ..."), the answer held now
		 * pre-picked, and write what is picked. "Choose later" writes nothing, and the card's cue
		 * stays until it is answered. Self-contained, so another background ask can run beside it.
		 */
		async _askBackgroundAnswers() {
			const character = this._stonetopCharacter;
			const asks = await character.backgroundAnswerAsks();
			if (!asks.length) return;
			const background = await character.selectedBackground();
			const picks = await BackgroundAnswersDialog.ask(background, asks);
			for (const [key, value] of Object.entries(picks ?? {})) await character.setBackgroundAnswer(key, value);
		}

		/**
		 * The setup picks a switch to background `slug` stores (_onBackgroundChange), or null to leave
		 * the stored ones as they are. Data-driven: any background whose `setup.choices` offers options
		 * asks them (BackgroundAnswersDialog.askSetup), a pick held now pre-picked while it is still on
		 * offer, and only an offered option is kept. Closed unanswered, it records none, so the settle
		 * steps grant nothing for it. A background with no setup choices drops the old one's picks
		 * (`{}`). Re-choosing the background held now asks nothing.
		 */
		async _askBackgroundSetupChoices(slug, previous) {
			if ((slug ?? "") === (previous?.slug ?? "")) return null;
			const held = previous?.setupChoices ?? {};
			const background = ((await this._stonetopCharacter.playbook?.())?.backgrounds ?? []).find(b => b.slug === slug);
			const asks = backgroundSetupAsks(background, held);
			if (!asks.length) return Object.keys(held).length ? {} : null;
			const picks = await BackgroundAnswersDialog.askSetup(background, asks);
			const chosen = {};
			for (const ask of asks) {
				const value = picks?.[ask.key];
				if (ask.options.some(o => o.value === value)) chosen[ask.key] = value;
			}
			return chosen;
		}

		/**
		 * File the neighbors background `slug` names, as onboarding does on its background step: the
		 * Judge's Missionary puts Devin and Haeris on the Neighbors list and asks for 2 more. The fixed
		 * ones go on whether the "pick N more" is answered or closed. Never removes anyone, and
		 * _applyBackgroundNeighbors matches a neighbor already listed rather than adding them twice,
		 * so switching back and forth files each person once.
		 *
		 * The Ranger's Wide Wanderer names five with "choosing 1 trait for each": the same dialog asks
		 * a trait per neighbor (the earlier answer filled in), and the NPCs are filed wearing them.
		 * Closed, they are filed with none.
		 *
		 * The answers are stored where onboarding stores them (background.neighborPicks,
		 * background.neighborTraits), so a later onboarding run reads them back.
		 */
		async _fileBackgroundNeighbors(slug) {
			const background = ((await this._stonetopCharacter.playbook())?.backgrounds ?? []).find(b => b.slug === slug);
			const setup = background?.setup;
			if (!setup?.neighbors?.length && !setup?.neighborChoices?.length) return;
			const stored = foundry.utils.deepClone(resolvedFlags(this.actor).background ?? {});
			const asksTraits = traitedNeighbors(setup).length > 0;
			let neighborPicks  = {};
			let neighborTraits = stored.neighborTraits ?? {};
			if (setup.neighborChoices?.length || asksTraits) {
				const answer = await BackgroundNeighborsDialog.ask(background, stored.neighborPicks ?? {}, stored.neighborTraits ?? {});
				neighborPicks = answer?.picks ?? {};
				const flags = {};
				if (setup.neighborChoices?.length) flags["background.neighborPicks"] = storedNeighborPicks(setup, neighborPicks);
				if (asksTraits) {
					neighborTraits = storedNeighborTraits(setup, answer?.traits);
					if (answer) flags["background.neighborTraits"] = neighborTraits;
				}
				await this._batchFlagSetOrUnset(flags);
			}
			await this._applyBackgroundNeighbors(setup, {
				backgroundSetup: { neighborTraits, neighborPicks },
			}, { previousTraits: stored.neighborTraits ?? {} });
		}

		// True to go ahead. Asks only when a move going holds something (see _onBackgroundChange).
		async _confirmBackgroundMovesDropped(oldSlug, newSlug, dropping) {
			const held  = this._stonetopCharacter.moveResources?.getMoveResources?.() ?? {};
			const marks = this._stonetopCharacter.moveResources?.getMarks?.() ?? {};
			const holding = dropping.flatMap(item => {
				const count = Number(held[item.name]) || 0;
				if (count > 0 && item.system?.resource) {
					return [format("stonetop.changeBackground.held", { move: item.name, count, track: item.system.resource.title ?? "" })];
				}
				if (Object.values(marks[item.name] ?? {}).some(v => Array.isArray(v) ? v.length : Number(v) > 0)) {
					return [format("stonetop.changeBackground.marked", { move: item.name })];
				}
				return [];
			});
			if (!holding.length) return true;
			const backgrounds = (await this._stonetopCharacter.playbook())?.backgrounds ?? [];
			const label = slug => backgrounds.find(b => b.slug === slug)?.label ?? slug;
			return !!(await confirmOutcome({
				title:   localize("stonetop.changeBackground.title"),
				content: `<p>${_esc(format("stonetop.changeBackground.content", { old: label(oldSlug), moves: joinNames(holding) }))}</p>`,
				yes:     { label: format("stonetop.changeBackground.yes", { new: label(newSlug) }) },
				no:      { label: format("stonetop.changeBackground.no", { old: label(oldSlug) }) },
			}));
		}

		async _onAppearanceChange(ev) {
			const el   = ev.currentTarget;
			const line = Number(el.dataset.line);
			// A suggestion wins the line: clear the row's write-in box so the two can't both
			// look chosen until the next render settles it.
			const custom = this._appearanceRow(el)?.querySelector(".stonetop-appearance-custom");
			if (custom) custom.value = "";
			await this._stonetopCharacter.appearance.select(line, el.value);
		}

		// A written-in appearance line. Stored exactly like a ticked suggestion (the line holds
		// one string either way), so an emptied box clears the line rather than saving "".
		async _onAppearanceCustomChange(ev) {
			const el    = ev.currentTarget;
			const line  = Number(el.dataset.line);
			const value = el.value.trim();
			el.value = value;
			this._appearanceRow(el)?.querySelectorAll(".stonetop-appearance-radio")
				.forEach(r => { r.checked = false; });
			await this._stonetopCharacter.appearance.select(line, value);
		}

		/**
		 * The one appearance line an input belongs to — its suggestions and its write-in box.
		 * Optional-called: the saving half of both handlers is what matters, and a detached
		 * element (or a unit test's plain-object event) simply has no row to tidy.
		 */
		_appearanceRow(el) {
			return el?.closest?.(".stonetop-appearance-row") ?? null;
		}

		// A homebrew advance ticked or unticked on the Details tab. A stat advance asks which stat
		// first (its select beside the box), since the mark raises it.
		async _onAdvanceCheck(ev) {
			const box = ev.currentTarget;
			const slug = box.dataset.slug;
			if (box.checked) {
				const stat = box.closest(".stonetop-advancement-option")?.querySelector(".stonetop-advancement-stat")?.value ?? null;
				if (box.dataset.kind === "stat" && !stat) {
					box.checked = false;
					ui.notifications?.warn?.("Pick the stat it raises first, in the list beside it.");
					return;
				}
				await this._stonetopCharacter.markHomebrewAdvance(slug, { stat });
			} else {
				await this._stonetopCharacter.unmarkHomebrewAdvance(slug);
			}
		}

		async _onOriginNameClick(ev) {
			await this._stonetopCharacter.updateName(ev.currentTarget.value);
		}

		// Custom group roster size (mirrors the crew size stepper). Clamps the
		// abstracted group-HP pool down when the group shrinks, and drops any
		// per-member HP entries beyond the new size, so nothing stale is left.
		async _setCustomGroupSize(slug, next) {
			const c = this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`);
			if (!c) return;
			const size = customGroupSize({ size: next });
			const memberHpMax = Math.max(1, Math.trunc(Number(c.hpMax) || 0) || 1);
			const update = { [`flags.stonetop-pwd.customFollowers.${slug}.size`]: size };
			// Trim per-member HP to the new roster length.
			if (Array.isArray(c.memberHp) && c.memberHp.length > size) {
				update[`flags.stonetop-pwd.customFollowers.${slug}.memberHp`] = c.memberHp.slice(0, size);
			}
			// And their faces, which are an array parallel to that HP (roster-portraits.js).
			if (Array.isArray(c.memberPortrait) && c.memberPortrait.length > size) {
				update[`flags.stonetop-pwd.customFollowers.${slug}.memberPortrait`] = c.memberPortrait.slice(0, size);
			}
			// And the fallen marks, parallel the same way (follower-fate.js#customMemberDeathUpdate).
			if (Array.isArray(c.memberDead) && c.memberDead.length > size) {
				update[`flags.stonetop-pwd.customFollowers.${slug}.memberDead`] = c.memberDead.slice(0, size);
			}
			// Clamp an explicitly-set group pool to its max (unset tracks full). The pool
			// is ONE member's HP, so resizing the roster no longer moves that ceiling —
			// but a pool stored under the old size × HP ceiling is over it, and this is
			// where such a value gets brought back down.
			const rawPool = Number(c.groupHp);
			if (Number.isFinite(rawPool) && rawPool > memberHpMax) {
				update[`flags.stonetop-pwd.customFollowers.${slug}.groupHp`] = memberHpMax;
			}
			await this._renderAfterOwn(this.actor.update(update));
		}

		// The custom group's size box. Blank/non-numeric input reverts to the current size rather than
		// collapsing the group (customGroupSize reads it as 2), which would drop every member past the
		// second's HP, face and fallen mark: the crew's size box guards the same way.
		async _onCustomGroupSizeInput(ev) {
			const v = parseInt(ev.currentTarget.value, 10);
			if (!Number.isFinite(v)) return this.render(false);
			return this._setCustomGroupSize(ev.currentTarget.dataset.slug, v);
		}

		async _onMoveCheck(ev) {
			const el = ev.currentTarget;
			if (el.checked) {
				// Settled around the add, as un-ticking is (removeMove): a Big Magic ticked here grows
				// the pouch with EMPTY room. Not in addMove itself, which onboarding also calls, and a
				// character made at any level starts with a full pouch.
				const added = await this._stonetopCharacter.withPouchSettled(
					() => this._stonetopCharacter.addMove(el.dataset.compendiumId));
				await this._maybePromptStatIncrease(added);
				await this._maybePromptForeignMove(added);
				if (added) await this._afterMoveTaken(added.name);
				return;
			}
			// Un-ticking runs the same cascade as the Other Moves trash (removeMove), so it asks the same
			// question, but only when something would go that ticking it again doesn't give back. A "keep"
			// puts the tick back: nothing was written, so no re-render would.
			const ownedId = el.dataset.ownedId;
			const stakes  = await this._stonetopCharacter.moveRemovalStakes?.(ownedId);
			if (stakes && !stakes.isEmpty && !(await this._confirmRemoveMove(stakes.name, stakes))) {
				el.checked = true;
				return;
			}
			await this._stonetopCharacter.removeMove(ownedId);
		}

		/**
		 * The one question before a move is removed (removeMove), from the Moves tab's untick and the
		 * Other Moves trash alike. `stakes` (StonetopCharacter#moveRemovalStakes) says what goes with it;
		 * a repeatable with copies left is asked about the one copy. True to go ahead.
		 */
		async _confirmRemoveMove(name, stakes = null) {
			const who = `<strong>${escHtml(name || "this move")}</strong>`;
			const copiesLeft = stakes?.copiesLeft ?? 0;
			const lines = [];
			if (stakes?.granted?.length) {
				lines.push(`the move${stakes.granted.length === 1 ? "" : "s"} it gave you: ${joinNames(stakes.granted.map(n => `<strong>${escHtml(n)}</strong>`))}`);
			}
			if (stakes?.statPick) lines.push(`the +1 ${escHtml(String(stakes.statPick).toUpperCase())} it gave you`);
			if (stakes?.marks) lines.push(copiesLeft ? "the options marked on it that your other copies don't pay for" : "the options marked on it");
			for (const label of stakes?.possessionPicks ?? []) lines.push(`a pick on your ${escHtml(label)}`);
			if (stakes?.possession) lines.push(`the ${escHtml(stakes.possession)} it brought, and what's in it`);
			if (stakes?.startGear) lines.push("the starting gear it came with");
			if (stakes?.companionTraits) lines.push("the companion trait it paid for");
			if (stakes?.invocations) lines.push("your Invocations");
			const ask = copiesLeft
				? `<p>Remove one copy of ${who}? You'd still have ${copiesLeft}.</p>`
				: `<p>Remove ${who} from your moves?</p>`;
			const lost = lines.length
				? `<p>It takes with it:</p><ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul><p>Ticking it again won't bring these back.</p>`
				: "<p>This can't be undone.</p>";
			return !!(await confirmOutcome({
				title:   copiesLeft ? "Remove one copy of this move?" : "Remove this move?",
				content: ask + lost,
				yes:     { label: copiesLeft ? "Remove one copy" : "Remove the move", icon: "fa-trash", className: "stonetop-dialog-btn--danger" },
				no:      { label: "Keep the move" },
			}));
		}

		// Ticking an Improved/Superior Stat box on the moves tab has to collect the same
		// "+1 to which stat?" choice the level-up flow does — otherwise the box just reads as
		// mysteriously checked with no stat bumped. Offer the stats still below the move's cap;
		// picking one records + applies it (the "+1 STR" chip then renders). Closing without a
		// pick un-ticks the box (removeMove), since a stat move with no choice does nothing.
		// Fill in the stat for an ALREADY-OWNED Improved/Superior Stat instance that never
		// had one chosen (a character imported/created before onboarding collected it — the
		// move-card "needs your input" hand routes here). Reuses the picker but must NOT
		// delete the move on cancel: the player already owns it, they're just completing it.
		async _promptFillStatIncrease(item) {
			return this._maybePromptStatIncrease(item, { removeOnCancel: false });
		}

		async _maybePromptStatIncrease(addedItem, { removeOnCancel = true } = {}) {
			if (!addedItem) return;
			const cap = addedItem.system?.cap ?? null;
			if (cap == null) return; // not a stat-increase move
			const stats    = this.actor.system?.stats ?? {};
			const eligible = _STAT_CHOICES.filter(([key]) => (stats[key]?.value ?? 0) < cap);
			if (!eligible.length) {
				ui.notifications?.warn(format("stonetop.specialMoves.levelUp.tickPicker.statAllMaxed", { move: addedItem.name, cap }));
				if (removeOnCancel) await this._stonetopCharacter.removeMove(addedItem.id);
				return;
			}
			const maxed = _STAT_CHOICES
				.filter(([key]) => (stats[key]?.value ?? 0) >= cap)
				.map(([, label]) => label);
			const note = maxed.length
				? `<p class="notes">${_esc(format("stonetop.specialMoves.levelUp.tickPicker.statMaxed", { cap, stats: maxed.join(", ") }))}</p>`
				: "";
			let picked = false;
			const buttons = {};
			for (const [key, label] of eligible) {
				const value = stats[key]?.value ?? 0;
				buttons[key] = {
					label: format("stonetop.specialMoves.levelUp.tickPicker.statOption", { stat: label, from: sign(value), to: sign(value + 1) }),
					callback: async () => {
						picked = true;
						await this._stonetopCharacter._applyStatIncreaseChoice(addedItem, key, cap);
					},
				};
			}
			new Dialog({
				title:   format("stonetop.specialMoves.levelUp.tickPicker.statTitle", { move: addedItem.name }),
				content: `<p>${_esc(format("stonetop.specialMoves.levelUp.tickPicker.statPrompt", { cap }))}</p>${note}`,
				buttons,
				render:  bringDialogToFront,
				// Closed without choosing (window ✕): for a freshly-ticked box, treat it as never
				// ticked (remove); for an existing owned move being filled in, just leave it be.
				close:   async () => { if (!picked && removeOnCancel) await this._stonetopCharacter.removeMove(addedItem.id); },
			}, { width: 480, classes: ["dialog", "stonetop", "stonetop-stat-picker-dialog"] }).render(true);
		}

		// Ticking a cross-playbook move (Versatile / Worldly / Dabbler / Wild Soul / Seasoned
		// Warrior / Arts of War / Initiate of the Secret Arts) on the moves tab has to collect
		// the same "which move from another playbook?" pick the level-up flow does — otherwise
		// the box just reads as checked while granting nothing (and, for Initiate, without its
		// Sacred Pouch). Offer the qualifying foreign moves; picking one grants it (tagged
		// "Granted by …" under Learned Moves) plus any bundled possession. Closing without a
		// pick un-ticks the box; dropping the move later cascades the grant away (removeMove).
		async _maybePromptForeignMove(addedItem) {
			if (!addedItem) return;
			const crossPlaybook = addedItem.system?.crossPlaybook ?? null;
			if (!crossPlaybook) return; // not a cross-playbook move
			const grantsPossession = crossPlaybook.grantsPossession ?? null;
			const level   = this.actor.system?.attributes?.level?.value ?? 1;
			const foreign = await this._stonetopCharacter.getForeignMovesForLevelUp(crossPlaybook, level,
				{ grantedBy: addedItem.system?.description ?? "", grantedByName: addedItem.name ?? "" });
			// Only on the take that brings the pouch: a second Initiate finds it already held.
			const newPossession = !!grantsPossession && !(await this._stonetopCharacter.holdsPossession(grantsPossession));
			// Nothing new qualifies (e.g. a repeat take that already scooped every eligible move).
			// Kept only for a possession it newly brings (a first Initiate's Sacred Pouch); anything
			// else would give nothing, so the box un-ticks, as the Level Up window refuses it.
			if (!foreign.length) {
				const key = newPossession ? "foreignPouchOnly" : "foreignNothing";
				const text = format(`stonetop.specialMoves.levelUp.tickPicker.${key}`, { move: addedItem.name });
				if (newPossession) {
					await this._stonetopCharacter._applyForeignMoveChoice(addedItem, null, grantsPossession);
					ui.notifications?.info(text);
				} else {
					ui.notifications?.warn(text);
					await this._stonetopCharacter.removeMove(addedItem.id);
				}
				return;
			}
			const insertMove = insertZeroHpMoveName(this._stonetopCharacter);
			// The list arrives sorted playbook-then-name; fold it into an <optgroup> per playbook.
			let optionsHtml = "", lastPb = null;
			for (const m of foreign) {
				if (m.playbook !== lastPb) {
					if (lastPb !== null) optionsHtml += "</optgroup>";
					optionsHtml += `<optgroup label="${_esc(m.playbook)}">`;
					lastPb = m.playbook;
				}
				// A Stock move offered to someone with no pouch says so (getForeignMovesForLevelUp's
				// `stockNote`), on the option as well as under the text: it is still theirs to pick. A move that
				// works on the pouch without spending Stock (Big Magic, Borrow Power) says "needs a pouch".
				const noteKey = m.stockNoteKind === "pouch" ? "needsPouch" : "costsStock";
				const optionName = m.stockNote ? format(`stonetop.specialMoves.levelUp.tickPicker.${noteKey}`, { move: m.name }) : m.name;
				optionsHtml += `<option value="${_esc(m.compendiumId)}">${_esc(optionName)}</option>`;
			}
			if (lastPb !== null) optionsHtml += "</optgroup>";
			// The move's text, its prerequisites, a Stock note, and the insert note the Level Up
			// window shows (a Death's Door move an insert takes away: insert-inert-note.js).
			const descFor = id => {
				const m = foreign.find(x => x.compendiumId === id);
				if (!m) return "";
				const note = text => text ? `<p class="stonetop-move-note">${_esc(text)}</p>` : "";
				const req = m.requiresLabel ? `${localize("stonetop.specialMoves.levelUp.requiresPrefix")} ${m.requiresLabel}` : "";
				return `${m.description ?? ""}${note(req)}${note(m.stockNote)}${note(insertInertNote(m.name, insertMove))}`;
			};
			const pouchNote = newPossession
				? `<p class="notes">${_esc(format("stonetop.specialMoves.levelUp.tickPicker.foreignPouch", { move: addedItem.name }))}</p>`
				: "";
			const content = `
				<form class="stonetop-foreign-move-picker">
					<p>${_esc(localize("stonetop.specialMoves.levelUp.tickPicker.foreignPrompt"))}</p>
					${pouchNote}
					<select class="stonetop-foreign-move-select" aria-label="${_esc(localize("stonetop.specialMoves.levelUp.tickPicker.foreignSelectLabel"))}">${optionsHtml}</select>
					<div class="stonetop-foreign-move-desc" aria-live="polite">${descFor(foreign[0].compendiumId)}</div>
				</form>`;
			let picked = false;
			new Dialog({
				title:   format("stonetop.specialMoves.levelUp.tickPicker.foreignTitle", { move: addedItem.name }),
				content,
				buttons: {
					learn: {
						icon:  "<i class='fas fa-book' aria-hidden='true'></i>",
						label: localize("stonetop.specialMoves.levelUp.tickPicker.learn"),
						callback: async html => {
							const id = html.find(".stonetop-foreign-move-select").val();
							if (!id) return;
							picked = true;
							await this._stonetopCharacter._applyForeignMoveChoice(addedItem, id, grantsPossession);
							// Big Magic learned through Initiate frees a remarkable trait on the
							// pouch, same as taking it on its home playbook.
							// Magnificent Specimen through Wild Soul or Versatile owes the companion its 2 more
							// options, Veteran Crew through Seasoned Warrior its "reselect their Instinct and Cost".
							const learned = foreign.find(m => m.compendiumId === id);
							if (learned) await this._afterMoveTaken(learned.name);
						},
					},
					cancel: { label: localize("stonetop.specialMoves.levelUp.tickPicker.cancel") },
				},
				default: "learn",
				render: html => {
					bringDialogToFront(html);
					// Live-preview the highlighted move's text as the selection changes.
					const sel  = html.find(".stonetop-foreign-move-select");
					const desc = html.find(".stonetop-foreign-move-desc");
					sel.on("change", () => desc.html(descFor(sel.val())));
				},
				// Closed without learning anything (Cancel / window ✕) → un-tick the box.
				close: async () => { if (!picked) await this._stonetopCharacter.removeMove(addedItem.id); },
			}, { width: 520, classes: ["dialog", "stonetop", "stonetop-foreign-move-dialog"] }).render(true);
		}

		async _onMoveResourceChange(ev) {
			const button = new MoveResourceButton(ev);
			// Up With People: a Rapport pip unticked is a question asked, so its four go to chat.
			const rapport = button.moveName === UP_WITH_PEOPLE ? rapportHeld(this.actor) : null;
			// In the character's spending turn (utils/spender-queue.js), so a pip clicked while a card spends from
			// the same track lands after that spend rather than in the middle of it.
			await inSpenderTurn(this.actor, () => this._stonetopCharacter.moveResources.add(button));
			if (rapport !== null) await afterHeroPip(this.actor, rapport);
		}

		async _onBackgroundResourceChange(ev) {
			const { key, index } = ev.currentTarget.dataset;
			if (!key) return;
			const value = ev.currentTarget.classList.contains("is-checked") ? Number(index) : Number(index) + 1;
			await this._stonetopCharacter.background.setSetupResource(key, value);
		}

		/**
		 * Itinerant Mystic: "Spend Enigma 1-for-1 to: return from your wandering exactly when and where you
		 * are needed, fully Outfitted." One Enigma spent, said in chat, then the character's own Outfit window.
		 */
		async _onEnigmaReturn(ev) {
			ev?.preventDefault?.();
			const left = await spendEnigma(this.actor);
			if (left === null) return void ui.notifications?.warn(game.i18n.localize("stonetop.lightbearer.enigma.none"));
			await ChatMessage.create({
				content: moveChatCard(game.i18n.localize("stonetop.lightbearer.enigma.title"),
					`<p>${game.i18n.format("stonetop.lightbearer.enigma.return.chat", { name: _esc(this.actor.name), held: left })}</p>`),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
			});
			await this._onOutfitOpen();
		}

		/**
		 * Itinerant Mystic: "When you go off a-wandering, hold 1 Enigma if you're gone for days, 2 if you're
		 * gone for weeks, or 3 if you're gone for months." Asked how long, added up to the track's size, said.
		 */
		async _onEnigmaWander(ev) {
			ev?.preventDefault?.();
			const key = "stonetop.lightbearer.enigma.wander";
			const length = await askWithButtons({
				title:   game.i18n.localize(`${key}.title`),
				content: `<p>${game.i18n.format(`${key}.body`, { held: enigmaHeld(this.actor) })}</p>`,
				buttons: [
					...Object.entries(WANDERING_ENIGMA).map(([len, gain]) => ({
						key: len, label: game.i18n.format(`${key}.${len}`, { gain }), value: len,
					})),
					{ key: "cancel", label: game.i18n.localize(`${key}.cancel`), value: null },
				],
			});
			if (!length) return;
			const gained = await gainEnigma(this.actor, WANDERING_ENIGMA[length]);
			if (!gained) return;
			const added = gained.after - gained.before;
			await ChatMessage.create({
				content: moveChatCard(game.i18n.localize("stonetop.lightbearer.enigma.title"),
					`<p>${game.i18n.format(`${key}.chat`, {
						name: _esc(this.actor.name), length: game.i18n.localize(`${key}.lengths.${length}`), added, held: gained.after,
					})}${added < WANDERING_ENIGMA[length] ? ` ${game.i18n.format(`${key}.capped`, { max: ENIGMA_MAX })}` : ""}</p>`),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
			});
		}

		/**
		 * Raised by Wolves: "Once per session, when your wild ways offend or alienate you from someone,
		 * mark XP." Disabled while the write runs; the session's circle (wild-ways.js) keeps it so after.
		 */
		async _onWildWaysXp(ev) {
			ev?.preventDefault?.();
			const btn = ev?.currentTarget;
			if (btn?.disabled) return;
			if (btn) btn.disabled = true;
			try {
				await markWildWaysXp(this.actor);
			} catch (err) {
				console.error("Stonetop | Could not mark the wild ways' XP:", err);
				ui.notifications?.error?.("The XP could not be marked. See the console for details.");
				if (btn) btn.disabled = false;
			}
		}

		async _onBgChoiceChange(ev) {
			const choice = new BackgroundInputChoice(ev);
			await this._stonetopCharacter.background.addChoice(choice);
			// An initiate ticked here gets the insert's starting Gear too (Olwin's shield, initiates.js).
			if (choice.isChecked) {
				const seed = initiateGearSeedData((await this._stonetopCharacter.playbook())?.backgrounds, resolvedFlags(this.actor), [choice.slug], STONETOP_SCOPE);
				if (Object.keys(seed).length) await this.actor.update(seed);
			}
		}

		// The Details tab's playbook lore lists stop at the book's most ("choose 2, maybe 3"), as a
		// background's list does: markLoreCaps disables what is left unticked once a list is full.
		// The caps are kept from the render that drew the boxes, for the tick guard below. The
		// post-death insert's lore is not passed here; its picks have their own rules.
		async _capLoreLists(lore) {
			this._loreCaps = lore?.entries?.length
				? markLoreCaps(lore.entries, (await this._stonetopCharacter.playbook())?.lore)
				: new Map();
		}

		// One playbook lore box ticked or unticked: box N ticked is N+1 takes, unticked is N. A tick
		// past the list's cap is refused and the box put back (the disabled boxes refuse it already;
		// this catches one that lands before the re-render). Short of the count is never refused.
		_onLoreOptionCheck(cb) {
			const { loreSlug, optionSlug, idx } = cb.dataset;
			const newCount = cb.checked ? Number(idx) + 1 : Number(idx);
			const max = this._loreCaps?.get(loreSlug);
			if (max != null && !loreTickFits(max, this._loreSectionCounts(loreSlug), optionSlug, newCount)) {
				cb.checked = false;
				return;
			}
			return this._stonetopCharacter.setLoreOptionCount(loreSlug, optionSlug, newCount);
		}

		/**
		 * The store a lore list's box or write-in writes to, named by its container's `data-lore-store`:
		 *  - "lore": the playbook's own (Details tab), its ticks held to the list's cap (_onLoreOptionCheck).
		 *  - "insert": a homebrew insert's (tab-homebrew-insert.hbs), never refused, as a list over its count
		 *    is flagged on the sheet instead (homebrew-inserts.js); editors only.
		 *  - "pdi": a post-death insert's (Post-Death tab), each tick an option taken or given back
		 *    (_onInsertLoreTick).
		 * `{setCount(checkbox), setText(field)}`, or null for a list this user cannot write.
		 */
		_loreStore(el) {
			const character = this._stonetopCharacter;
			const text = write => ta => write(ta.dataset.loreSlug, ta.dataset.optionSlug, ta.value);
			switch (el.closest("[data-lore-store]")?.dataset.loreStore ?? "lore") {
				case "insert":
					return this.isEditable ? {
						setCount: cb => {
							const { loreSlug, optionSlug, idx } = cb.dataset;
							return character.setInsertLoreCount(loreSlug, optionSlug, cb.checked ? Number(idx) + 1 : Number(idx));
						},
						setText: text((lore, option, value) => character.setInsertLoreText(lore, option, value)),
					} : null;
				case "pdi":
					return {
						setCount: cb => this._onInsertLoreTick(cb),
						setText: text((lore, option, value) => character.setPostDeathLoreText(lore, option, value)),
					};
				default:
					return {
						setCount: cb => this._onLoreOptionCheck(cb),
						setText: text((lore, option, value) => character.setLoreOptionText(lore, option, value)),
					};
			}
		}

		// One lore section's stored counts, by option slug (stored flat as "section:option").
		_loreSectionCounts(loreSlug) {
			const prefix = `${loreSlug}:`;
			return Object.fromEntries(Object.entries(resolvedFlags(this.actor).lore?.counts ?? {})
				.filter(([key]) => key.startsWith(prefix))
				.map(([key, n]) => [key.slice(prefix.length), n]));
		}

		async _onBackgroundActionCheck(ev) {
			const cb = ev.currentTarget;
			const { slug } = cb.dataset;
			if (!slug) return;
			if (cb.checked) {
				// Enforce the level-gated limit directly, not just via the rendered disabled
				// attribute — otherwise rapid clicks before the re-render lands could mark
				// more than allowed. Revert the checkbox if the limit is already reached.
				const allowed = await this._stonetopCharacter.allowedMarkedActions();
				const marked  = this._stonetopCharacter.background.markedActions;
				if (!marked.includes(slug) && marked.length >= allowed) {
					cb.checked = false;
					return;
				}
				await this._stonetopCharacter.background.markAction(slug);
			} else {
				await this._stonetopCharacter.background.unmarkAction(slug);
			}
		}

		async _onPossessionCheck(ev) {
			const el = ev.currentTarget;
			const { slug } = el.dataset;
			if (el.checked) {
				await this._stonetopCharacter.selectPossession(slug);
				return;
			}
			// Un-ticking forgets the picks, the marked uses and the gear it gave (deselectPossession), so
			// it asks first when any of those is there. A "keep" puts the tick back: nothing was written,
			// so no re-render would.
			const stakes = await this._stonetopCharacter.possessionRemovalStakes?.(slug);
			if (stakes && !stakes.isEmpty && !(await this._confirmRemovePossession(stakes))) {
				el.checked = true;
				return;
			}
			await this._stonetopCharacter.deselectPossession(slug);
		}

		/** Ask before a special possession is un-ticked; `stakes` is StonetopCharacter#possessionRemovalStakes. */
		async _confirmRemovePossession(stakes) {
			const lines = [];
			if (stakes.picks) lines.push(stakes.picks === 1 ? "the pick you made on it" : `the ${stakes.picks} picks you made on it`);
			if (stakes.uses)  lines.push(stakes.uses === 1 ? "the use marked off it" : `the ${stakes.uses} uses marked off it`);
			if (stakes.items.length) lines.push(`the gear it gave you: ${joinNames(stakes.items.map(n => `<strong>${escHtml(n)}</strong>`))}`);
			return !!(await confirmOutcome({
				title:   "Remove this special possession?",
				content: `<p>Untick <strong>${escHtml(stakes.label)}</strong>?</p>`
					+ `<p>It takes with it:</p><ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul>`
					+ "<p>Ticking it again starts it fresh.</p>",
				yes:     { label: "Remove the possession", icon: "fa-trash", className: "stonetop-dialog-btn--danger" },
				no:      { label: "Keep the possession" },
			}));
		}

		async _onRemoveCustomPossession(ev) {
			await this._stonetopCharacter.removeCustomPossession(ev.currentTarget.dataset.slug);
		}

		// Every playbook's list ends "______ (discuss with GM)", and the sheet takes one in at any
		// time, not only during onboarding (the user's ruling). It spends a pick like a listed
		// possession; one too many is flagged under the list, never refused (_buildPossessionsSnapshot).
		async _onAddCustomPossession(ev) {
			ev?.preventDefault?.();
			if (!this.isEditable) return;
			const label = await promptForText({
				title:       localize("stonetop.character.gear.addPossessionTitle"),
				buttonLabel: localize("stonetop.character.gear.addPossessionButton"),
				placeholder: localize("stonetop.character.gear.addPossessionPlaceholder"),
			});
			if (!label) return;
			await this._stonetopCharacter.addCustomPossession(label);
		}

		async _onPossessionUseChange(ev) {
			const btn = new PossessionUseButton(ev);
			const newVal = btn.isChecked() ? btn.index : btn.index + 1;
			if (btn.choiceSlug) {
				await this._stonetopCharacter.setSubChoiceUses(btn.possessionSlug, btn.choiceSlug, newVal);
			} else {
				await this._stonetopCharacter.setPossessionUses(btn.possessionSlug, newVal);
			}
		}

		async _onPossessionSubCheck(ev) {
			const { possessionSlug, choiceSlug } = ev.currentTarget.dataset;
			if (ev.currentTarget.checked) {
				await this._stonetopCharacter.selectSubChoice(possessionSlug, choiceSlug);
			} else {
				await this._stonetopCharacter.deselectSubChoice(possessionSlug, choiceSlug);
			}
		}

		// Weapons-of-war style gear (see tab-equipment.hbs): the options a possession's `choices`
		// bundle has already had chosen, rendered as ◇/□ rows. Ticking a diamond marks that
		// weapon as carried — the pick itself lives on the edit-mode checklist — and load
		// re-derives on the re-render. Marked in the field it is Have What You Need, so it draws
		// from the undefined marks like the possession's granted gear (StonetopCharacter#
		// setChoiceGearCarried).
		async _onPossessionChoiceGearCheck(ev) {
			const el = ev.currentTarget;
			const { possessionSlug, choiceSlug } = el.dataset;
			// A ◇◇ weapon renders one diamond per point of weight, all bound to one carried/not
			// state; the browser only flips the clicked box, so mirror it onto its siblings and
			// the wrapper now — otherwise the rest visibly lags until the async re-render lands.
			const group = el.closest(".stonetop-inv-diamonds");
			if (group) for (const box of group.querySelectorAll(".stonetop-inv-diamond")) box.checked = el.checked;
			el.closest(".stonetop-inv-item")?.classList.toggle("is-checked", el.checked);
			const marked = await this._stonetopCharacter.setChoiceGearCarried(possessionSlug, choiceSlug, el.checked);
			// Drawn from the undefined pool: Have What You Need, said on a card (the user's ruling E12).
			if (el.checked) this._postHadAllAlong(this._inventoryRowName(el), marked?.drawn ?? 0, !(Number(el.dataset.weight) > 0));
			this.render(false);
		}

		async _onInventoryItemCheck(ev) {
			// Have What You Need: marking an item spends marks from the undefined pool
			// (its weight, or 1 for a small item); any shortfall adds to your load as
			// loot. Un-marking returns the marks. The derived load updates on re-render.
			const el = ev.currentTarget;
			if (!el.dataset.slug) return; // ignore the slug-less undefined-pool diamonds
			// A multi-weight item renders one diamond per point of weight, all bound to the
			// single carried/not-carried state. The browser only toggles the clicked diamond,
			// so mirror its state onto the sibling diamonds and the wrapper now — otherwise the
			// rest of the track visibly lags until the async re-render below lands.
			const group = el.closest(".stonetop-inv-diamonds");
			if (group) for (const box of group.querySelectorAll(".stonetop-inv-diamond")) box.checked = el.checked;
			el.closest(".stonetop-inv-item")?.classList.toggle("is-checked", el.checked);
			// Small items in the columns sit inside `.stonetop-inventory-small`; the same
			// items rendered inside a possession card carry `data-small` instead (they're
			// outside that column but must still draw from the small pool).
			const smallColumn = el.closest(".stonetop-inventory-small");
			const small = el.dataset.small === "true" || !!smallColumn;
			const unmark = () => {
				if (group) for (const box of group.querySelectorAll(".stonetop-inv-diamond")) box.checked = false;
				el.checked = false;
				el.closest(".stonetop-inv-item")?.classList.remove("is-checked");
				this.render(false);
			};
			// An Itinerant Mystic with no undefined mark left to pay for this one may spend an Enigma on it
			// (enigma.js), asked before anything else; past the small allotment that is one more answer in
			// _haveExtraSmallItem's window instead. "skip" goes on as any other mark would.
			const enigmaHeldForItem = el.checked ? this._enigmaForItemMark(el, small) : 0;
			if (enigmaHeldForItem && !(smallColumn && el.dataset.writeIn !== "true" && this._smallAllotmentPassed(smallColumn) != null)) {
				const answer = await this._askEnigmaItem(this._inventoryRowName(el), enigmaHeldForItem, small);
				if (answer === null) return unmark();
				if (answer === "enigma") {
					if (!(await this._spendEnigmaForItem(this._inventoryRowName(el)))) return unmark();
					// Produced by the Enigma, so an empty ◆ of supplies comes full (`packed`, supply-cost.js#suppliesUsesOnMark).
					return void await this._stonetopCharacter.toggleCarriedItem(el.dataset.slug, true, {
						small, weight: Number(el.dataset.weight ?? 1), loot: true, packed: true,
					});
				}
			}
			// A written-in item or a treasure could have been there all along (Have What You Need: a
			// treasure kept from an earlier trip is a possession now, Book I p.89) or be something new,
			// so marking one asks which (StonetopCharacter#markWriteInCarried). A closed window marks
			// nothing, so the boxes go back to unmarked.
			if (el.checked && el.dataset.writeIn === "true") {
				const poolBefore = this._undefinedPool(small);
				const answer = await this._stonetopCharacter.markWriteInCarried(el.dataset.slug, {
					name:   el.dataset.name ?? "",
					small,
					weight: Number(el.dataset.weight ?? 1),
				});
				// A mark is one actor update, which re-renders the sheet itself; a closed window wrote
				// nothing, so only that case draws again here.
				if (answer === null) return unmark();
				this._postHadAllAlong(this._inventoryRowName(el), poolBefore - this._undefinedPool(small), small);
				return;
			}
			// Past the allotment with no undefined □ left: the extra small item is paid for (supplies, or an
			// Itinerant Mystic's Enigma), found out here, or not marked at all (_haveExtraSmallItem). A closed
			// window marks nothing.
			let found = false;
			if (small && el.checked && smallColumn) {
				const extra = await this._haveExtraSmallItem(smallColumn, el.dataset.name ?? "", enigmaHeldForItem);
				if (extra === null) return unmark();
				found = extra === "found" || extra === "enigma";
			}
			// A ◆ item with no undefined ◆ to draw (audit ROAD-2 and ROAD-9, the user's rulings E9 and E12). An
			// empty supplies row asks where its food came from (or, eaten empty on the road, is picked up empty);
			// anything else whose weight the undefined ◆ can't cover is "Found it out here" or not marked.
			let packed = false;
			if (el.checked && !small && !found && el.dataset.loot !== "true") {
				const choice = await this._markWithoutUndefined(el);
				if (choice === null) return unmark();
				packed = choice === "packed";
				found = choice === "found";
			}
			// One actor update (StonetopCharacter#toggleCarriedItem), whose re-render redraws the load.
			const marked = await this._stonetopCharacter.toggleCarriedItem(el.dataset.slug, el.checked, {
				small,
				weight: Number(el.dataset.weight ?? 1),
				// The provisions a Forage brought in are weight gained in the field, not something had
				// all along: they draw nothing from the undefined pool (inv-item-*.hbs).
				loot:   found || el.dataset.loot === "true",
				packed,
			});
			if (el.checked) this._postHadAllAlong(this._inventoryRowName(el), marked?.drawn ?? 0, small);
		}

		/** The undefined marks left in the pool a mark of this kind draws on (□ for a small item, ◆ otherwise). */
		_undefinedPool(small) {
			const character = this._stonetopCharacter;
			return small ? character.undefinedSmallMarks : (character.undefinedRegularMarks ?? 0);
		}

		/**
		 * Marking a ◆ row the undefined ◆ can't pay for, asked before anything is written (the user's rulings
		 * E9 and E12):
		 *  · an empty printed supplies row never set down emptied: "Packed it at home" / "Bought it" pack it
		 *    full (supply-cost.js#suppliesMarkNeedsAsk); one eaten empty on the road is picked up empty, said so;
		 *  · any other item heavier than the undefined ◆ left: "Found it out here" (new weight, draws nothing).
		 * Resolves "packed", "found", "mark" (go on as an ordinary mark) or null (closed: mark nothing).
		 */
		async _markWithoutUndefined(el) {
			const slug = el.dataset.slug;
			const name = this._inventoryRowName(el);
			const character = this._stonetopCharacter;
			const supplies = character.suppliesMarkAsk?.(slug) ?? { ask: false, emptied: false };
			const key = k => `stonetop.inventory.${k}`;
			if (supplies.ask) {
				const answer = await askWithButtons({
					title:   game.i18n.localize(key("suppliesSource.title")),
					content: game.i18n.format(key("suppliesSource.body"), { name: _esc(name), uses: character.getUsesPerSupply?.() ?? 4 }),
					buttons: [
						{ key: "packed", label: game.i18n.localize(key("suppliesSource.packed")), value: "packed", icon: "fa-house" },
						{ key: "bought", label: game.i18n.localize(key("suppliesSource.bought")), value: "packed", icon: "fa-coins" },
						{ key: "cancel", label: game.i18n.localize(key("suppliesSource.cancel")), value: null },
					],
					defaultKey: "packed",
				});
				return answer ?? null;
			}
			if (supplies.emptied) {
				ui.notifications?.info(game.i18n.format(key("suppliesEmptied"), { name }));
				return "mark";
			}
			if (SUPPLY_SLUGS.includes(slug)) return "mark";
			const weight = Math.max(0, Number(el.dataset.weight ?? 1) || 0);
			const pool = this._undefinedPool(false);
			if (weight <= pool) return "mark";
			const answer = await askWithButtons({
				title:   game.i18n.localize(key("noUndefinedMark.title")),
				content: game.i18n.format(key("noUndefinedMark.body"), { name: _esc(name || game.i18n.localize(key("extraSmall.thisItem"))), weight, pool }),
				buttons: [
					{ key: "found",  label: game.i18n.localize(key("noUndefinedMark.found")), value: "found", icon: "fa-hand-holding" },
					{ key: "cancel", label: game.i18n.localize(key("noUndefinedMark.cancel")), value: null },
				],
				defaultKey: "found",
			});
			return answer ?? null;
		}

		/**
		 * HAVE WHAT YOU NEED's card, one line, whenever a mark DREW from the undefined pool (the user's ruling
		 * E12): "The GM or any player can veto unreasonable items" (Book I p.78) needs the table to hear what
		 * was produced. Nothing when nothing was drawn (loot, an Outfit-defined item picked back up).
		 */
		_postHadAllAlong(itemName, drew, small) {
			if (!(drew > 0)) return;
			const key = k => `stonetop.inventory.hadAllAlong.${k}`;
			const mark = game.i18n.localize(key(small ? "smallMark" : "regularMark"));
			postMoveToChat(this.actor, "Have What You Need", [{
				label: itemName || game.i18n.localize("stonetop.inventory.extraSmall.thisItem"),
				value: game.i18n.format(key("receipt"), { marks: `${drew} ${mark}`, left: this._undefinedPool(small) }),
			}, ...magpieReminderRows(this.actor)]);
		}

		/**
		 * HAVE WHAT YOU NEED, one small item past the allotment (Book I p.78): "Alternately, you can expend a
		 * use of supplies to mark an additional small item/slot". Asked at the point the undefined □ are all
		 * spent and this mark goes past the 4+Prosperity allotment: spend a use of supplies (supplies only:
		 * supply-cost.js's HAVE_WHAT_YOU_NEED), or say it was found out here, loot that draws on nothing
		 * ("Small items ... don't count against a character's load", p.326). With undefined □ still in hand
		 * the mark is an ordinary one and only the old over-allotment warning is said. An Itinerant Mystic
		 * holding Enigma (`enigma`, from _enigmaForItemMark) is offered "Spend 1 Enigma" too: "Have What You
		 * Need to produce an oddly specific yet mundane item of Value 1 or less", which costs no supplies.
		 *
		 * @returns {Promise<"ok"|"spent"|"found"|"enigma"|null>}  null: closed, or the use could not be spent; mark nothing
		 */
		async _haveExtraSmallItem(smallColumn, itemName = "", enigma = 0) {
			const allotment = this._smallAllotmentPassed(smallColumn);
			if (allotment == null) return "ok";
			if (this._stonetopCharacter.undefinedSmallMarks > 0) {
				// Small items don't count toward load and have no hard limit (Book I p.84/326), so marking past
				// the 4+Prosperity Outfit allotment is allowed, but flagged, so the player remembers to expend
				// supplies or square it with the GM.
				ui.notifications.warn(game.i18n.format("stonetop.inventory.smallOverAllotment", { limit: allotment }));
				return "ok";
			}
			const purse = defaultSupplyPurse(this._stonetopCharacter.supplyPurses(SUPPLY_PURPOSE.HAVE_WHAT_YOU_NEED));
			const key = "stonetop.inventory.extraSmall";
			const answer = await askWithButtons({
				title:   game.i18n.localize(`${key}.title`),
				content: `<p>${game.i18n.format(`${key}.body`, { limit: allotment, item: _esc(itemName || game.i18n.localize(`${key}.thisItem`)) })}</p>`
					+ (purse ? "" : `<p>${game.i18n.localize(`${key}.noSupplies`)}</p>`),
				buttons: [
					...(purse ? [{ key: "spend", label: game.i18n.format(`${key}.spend`, { purse: purse.label, left: purse.remaining }), value: "spend", icon: "fa-basket-shopping" }] : []),
					...(enigma > 0 ? [{ key: "enigma", label: game.i18n.format("stonetop.lightbearer.enigma.item.spend", { held: enigma }), value: "enigma", icon: "fa-route" }] : []),
					{ key: "found", label: game.i18n.localize(`${key}.found`), value: "found" },
					{ key: "cancel", label: game.i18n.localize(`${key}.cancel`), value: null },
				],
				defaultKey: purse ? "spend" : "found",
			});
			if (answer === "enigma") return (await this._spendEnigmaForItem(itemName)) ? "enigma" : null;
			if (answer !== "spend") return answer ?? null;
			return (await this._spendExtraSmallItemSupply(purse, itemName)) ? "spent" : null;
		}

		/**
		 * The Enigma an Itinerant Mystic could spend on marking `el` (enigma.js#enigmaForItem), or 0: only when
		 * the undefined pool the mark draws on can't cover it (□ for a small item, ◇ by weight), since with a mark
		 * in hand Have What You Need needs nothing else, and never for loot (it draws on nothing). The item's
		 * Value is read off its stored tag line; a catalog row has no Item and prints none.
		 */
		_enigmaForItemMark(el, small) {
			if (el.dataset.loot === "true") return 0;
			const character = this._stonetopCharacter;
			const cost = small ? 1 : Math.max(0, Number(el.dataset.weight ?? 1) || 0);
			const pool = small ? character.undefinedSmallMarks : (character.undefinedRegularMarks ?? 0);
			if (cost <= 0 || pool >= cost) return 0;
			const item = this.actor.items?.get?.(el.dataset.slug) ?? null;
			const read = item ? readInventoryItemData(item) : null;
			return enigmaForItem(this.actor, {
				note: read?.note ?? "",
				treasure: !!read?.isTreasure || !!el.closest(".stonetop-inv-treasure"),
			});
		}

		/** The name an inventory row shows, for a window or a chat line about it. */
		_inventoryRowName(el) {
			return el.dataset.name || el.closest(".stonetop-inv-item")?.querySelector(".stonetop-inv-label")?.textContent?.trim() || "";
		}

		/**
		 * Have What You Need with no undefined mark left, for an Itinerant Mystic: spend 1 Enigma to produce it,
		 * mark it as any other mark would go, or don't mark it.
		 *
		 * @returns {Promise<"enigma"|"skip"|null>}  null: closed, mark nothing
		 */
		async _askEnigmaItem(itemName, held, small) {
			const key = "stonetop.lightbearer.enigma.item";
			const item = _esc(itemName || game.i18n.localize("stonetop.inventory.extraSmall.thisItem"));
			return askWithButtons({
				title:   game.i18n.localize(`${key}.title`),
				content: `<p>${game.i18n.format(`${key}.body`, { item, marks: game.i18n.localize(`${key}.${small ? "smallMarks" : "regularMarks"}`) })}</p>`,
				buttons: [
					{ key: "enigma", label: game.i18n.format(`${key}.spend`, { held }), value: "enigma", icon: "fa-route" },
					{ key: "skip", label: game.i18n.localize(`${key}.skip`), value: "skip" },
					{ key: "cancel", label: game.i18n.localize("stonetop.inventory.extraSmall.cancel"), value: null },
				],
				defaultKey: "enigma",
			});
		}

		/** Spend the Enigma an item costs, read live, and say so; false when none was left to spend. */
		async _spendEnigmaForItem(itemName = "") {
			const left = await spendEnigma(this.actor);
			if (left === null) {
				ui.notifications?.warn(game.i18n.localize("stonetop.lightbearer.enigma.none"));
				return false;
			}
			postMoveToChat(this.actor, "Have What You Need", [{
				label: game.i18n.localize("stonetop.lightbearer.enigma.title"),
				value: game.i18n.format("stonetop.lightbearer.enigma.item.receipt", {
					item: itemName || game.i18n.localize("stonetop.inventory.extraSmall.thisItem"), held: left,
				}),
			}]);
			return true;
		}

		/** The use of supplies an extra small item costs, out of `purse` read live; false when it no longer holds one. */
		async _spendExtraSmallItemSupply(purse, itemName = "") {
			const paid = purse?.slug ? await spendPayerSupplies(this.actor, {
				slug: purse.slug, purpose: SUPPLY_PURPOSE.HAVE_WHAT_YOU_NEED, moveName: "Have What You Need",
			}) : null;
			if (!paid) {
				ui.notifications?.warn(game.i18n.localize("stonetop.inventory.extraSmall.noSupplies"));
				return false;
			}
			postMoveToChat(this.actor, "Have What You Need", [{
				label: paid.label,
				value: game.i18n.format("stonetop.inventory.extraSmall.receipt", { item: itemName || game.i18n.localize("stonetop.inventory.extraSmall.thisItem"), left: paid.left }),
			}, ...magpieReminderRows(this.actor)]);
			return true;
		}

		/**
		 * The allotment this small-column mark has gone past, or null. The allotment is the □ track's own
		 * size, 4+Prosperity, or 4+0 when Prosperity can't be read; the clicked box is already checked, so
		 * the live count includes it.
		 */
		_smallAllotmentPassed(smallColumn) {
			const raw = smallColumn?.dataset?.smallAllotment;
			if (raw == null || raw === "") return null;
			const allotment = Number(raw);
			if (!Number.isFinite(allotment)) return null;
			const checkedSmall = smallColumn.querySelectorAll(".stonetop-inventory-item-check[data-slug]:checked").length;
			return checkedSmall > allotment ? allotment : null;
		}

		async _onInventoryResource(ev) {
			const { slug, index } = ev.currentTarget.dataset;
			const isChecked = ev.currentTarget.classList.contains("is-checked");
			const newVal = isChecked ? Number(index) : Number(index) + 1;
			await this._renderAfterOwn(this._stonetopCharacter.setInventoryResource(slug, newVal));
		}

		async _onAddInventoryItem(ev) {
			const column = ev.currentTarget.dataset.column === "small" ? "small" : "regular";
			new AddInventoryItemDialog(characterInventoryItemSaver(this._stonetopCharacter), {
				column,
				onSaved: () => this.render(false),
			}).render(true);
		}


		async _onDeleteCustomInventoryItem(ev) {
			await this._stonetopCharacter.removeCustomInventoryItem(ev.currentTarget.dataset.ownedId);
		}

		async _onRemoveSpecialItem(ev) {
			await this._stonetopCharacter.removeSpecialItem(ev.currentTarget.dataset.slug);
		}

		/**
		 * ON THE HOOF (the Ranger): 1d6 uses of provisions for a day's travel, "with disadvantage
		 * in winter or barren terrain". Disadvantage on a single d6 is the lower of two, which is
		 * what `2d6kl` rolls — the same shape the roll dialog's adv/dis uses on 2d6, applied to
		 * this move's one die.
		 *
		 * Gated on having the move LEARNED, like every other MOVE_USE_EFFECTS handler: the row posts
		 * its text for anyone reading another playbook's page, and only a Ranger actually procures.
		 *
		 * The box starts ticked in winter, read off the same clock as Forage's winter
		 * (StonetopCharacter#currentSeason, the home steading's when the PC's own has none stamped).
		 * Barren terrain is the player's to tick.
		 */
		async _onTheHoof() {
			if (!this.isEditable || !ownsLearnedMoveNamed(this.actor, ON_THE_HOOF)) return;
			const winter = this._stonetopCharacter?.currentSeason?.()?.season === "winter";
			new Dialog({
				title: ON_THE_HOOF,
				content: `<form class="stonetop-homestead-dialog">
					<p class="stonetop-homestead-trigger"><em>When you travel through the wilderness, you can procure 1d6 uses of ◇ provisions each day.</em></p>
					<label class="stonetop-camp-extra"><input type="checkbox" class="stonetop-camp-extra-check" name="lean"${winter ? " checked" : ""}>
						<span>Winter, or barren terrain: roll with <strong>disadvantage</strong></span></label>
				</form>`,
				buttons: {
					cancel:  { label: "Cancel" },
					procure: {
						label: "Procure the day's food",
						callback: (html) => this._procureProvisions(html.find('[name="lean"]').is(":checked")),
					},
				},
				default: "procure",
				render: bringDialogToFront,
			}, { width: 460, classes: this._pastDeathWindowClasses(["dialog", "stonetop"]) }).render(true);
		}

		async _procureProvisions(lean) {
			const { uses, larder } = await rollProvisions(this.actor, {
				formula: lean ? "2d6kl" : "1d6",
				carry:   true,
				title:   ON_THE_HOOF,
				// The formula chip on the card shows "2d6kl1", which is HOW the disadvantage was
				// rolled and not that it was one; the note says which of the two the move's own
				// parenthetical was answered with.
				note:    lean ? "Winter or barren terrain: rolled with disadvantage" : "",
			});
			if (larder) ui.notifications.info(`Procured ${uses} uses of provisions (${larder.held} in the pack).`);
			this.render(false);
		}

		/**
		 * Butcher the goat, harvest the brightberries: turn a carried thing into uses of
		 * provisions. One handler for every such row, because what is on offer is read off the
		 * row's own printed note rather than a list of slugs kept somewhere else.
		 *
		 * The source is deliberately NOT consumed. A goat butchered is a goat gone, but a
		 * brightberry bush is not, snowembers are picked "with a few hours' effort" and the note
		 * says nothing about the shrub, and guessing wrong either way silently destroys a
		 * player's gear or silently duplicates food. The ◇ is one click away on the same row.
		 */
		async _onHarvestProvisions(ev) {
			ev.preventDefault();
			const btn = ev.currentTarget;
			const { formula, roll: isRoll, name } = btn.dataset;
			if (!formula) return;
			btn.disabled = true;
			try {
				// Always claims the ◇: this food is going into the pack as its own load, which is
				// what "◇ Provisions" in every one of these notes means.
				const { uses, larder } = await rollProvisions(this.actor, {
					formula,
					announce: isRoll === "1",
					carry:    true,
					title:    name || "Provisions",
				});
				// A thrown harvest already announced itself on the roll card, total and pack and
				// all; only a FLAT one (a butchered goat's printed 6 uses) has nothing posted yet,
				// and gets the one-line receipt.
				if (larder && isRoll !== "1") {
					postMoveToChat(this.actor, "Provisions", [
						{ label: name || "Harvested",
						  value: `+${countOf(uses, "use")} (${larder.held} in the pack)` },
					]);
				}
				this.render(false);
			} catch (err) {
				console.error("Stonetop | Error harvesting provisions:", err);
				btn.disabled = false;
			}
		}

		/**
		 * Reset Inventory, back home (Book I p.89): the character's own marks, reserves and supplies, and, ticked
		 * beside them, each follower and the crew with something marked (p.310), all in ONE update. With no
		 * follower to offer it is the plain yes-or-no it always was. Read again here, so a mark set or cleared
		 * since the sheet drew is counted as it is now.
		 */
		async _onInventoryReset() {
			const flags = readableFlags(this.actor);
			const self = pcHasInventoryToClear(flags);
			const followers = (this._inventoryResetFollowers ?? [])
				.filter(f => followerHasInventoryToClear(flags, f.ftype, f.slug));
			const yes = { label: game.i18n.localize("stonetop.inventory.resetYes"), icon: "fa-eraser", className: "stonetop-dialog-btn--danger" };
			const no  = { label: game.i18n.localize("stonetop.inventory.resetNo") };
			if (!followers.length) {
				const ok = await confirmOutcome({
					title:   game.i18n.localize("stonetop.inventory.resetTitle"),
					content: `<p>${game.i18n.localize("stonetop.inventory.resetConfirm")}</p>`,
					yes, no,
				});
				if (!ok) return;
				// One actor update, which re-renders the sheet.
				await this._stonetopCharacter.resetInventorySelections();
				return;
			}
			// The shared opt-in row beside a question (.stonetop-ask-check), one per body, each ticked, with
			// who they are beside the name: the character, or which kind of follower.
			const check = (name, text, kind) => `<label class="stonetop-camp-check stonetop-ask-check"><input type="checkbox" class="stonetop-check" name="${name}" checked><span>${escHtml(text)} <span class="stonetop-ask-check-sub">(${escHtml(kind)})</span></span></label>`;
			const kindOf = f => game.i18n.localize(`stonetop.inventory.resetKind.${f.ftype === "custom" && f.isGroup ? "group" : f.ftype}`);
			const body = `<p>${game.i18n.localize("stonetop.inventory.resetWho")}</p>`
				+ (self ? check("self", this.actor.name, game.i18n.localize("stonetop.inventory.resetKind.self")) : "")
				+ followers.map((f, i) => check(`follower-${i}`, f.name, kindOf(f))).join("");
			const answer = await askWithButtons({
				title:   game.i18n.localize("stonetop.inventory.resetTitle"),
				content: contentElement(body),
				buttons: [
					{ key: "yes", ...yes, value: form => ({
						pc: self && !!form?.elements?.namedItem?.("self")?.checked,
						followers: followers.filter((_, i) => form?.elements?.namedItem?.(`follower-${i}`)?.checked)
							.map(({ ftype, slug }) => ({ ftype, slug })),
					}) },
				],
				// The ticks are the choice, and the window's X keeps everything; Enter presses nothing, since
				// the one answer clears marks.
				defaultKey: false,
			});
			if (!answer || typeof answer !== "object") return;
			if (!answer.pc && !answer.followers.length) return;
			await this._stonetopCharacter.resetForHomecoming(answer);
		}

		async _onInventoryPoolEdit(ev) {
			// The undefined ◇/□ pools are freely editable tracks: clicking a diamond
			// sets the reserve count (click a filled one to clear back to it).
			const el = ev.currentTarget;
			const index    = Number(el.dataset.index);
			const isSmall  = el.classList.contains("stonetop-small-pool-display");
			const track    = el.closest(".stonetop-supplies-pool-diamonds");
			// Cap = room left under the load limit after the items already marked. The track
			// always shows the full capacity, so it includes empty slots past the cap; a
			// click that would reserve beyond it is clamped to the cap. filledBefore = the
			// reserve already showing (the .is-checked diamonds — that class is render-time,
			// so the just-clicked box isn't counted yet), which tells us if there was room.
			const cap = Number(track?.dataset.poolCap ?? Infinity);
			const filledBefore = track?.querySelectorAll(".is-checked").length ?? 0;
			const { count: newCount, atLimit } = poolCountFromClick({ index, checked: el.checked, cap, before: filledBefore });
			if (atLimit) ui.notifications.warn(game.i18n.localize(poolAtLimitKey(isSmall)));
			await this._renderAfterOwn(isSmall
				? this._stonetopCharacter.setInventorySmallPool(newCount)
				: this._stonetopCharacter.setInventoryRegularPool(newCount));
		}

		_onRequisition() {
			// The assets are the campaign's steading's, and one taken would stay marked out after the
			// practice ground is put away (tutorial/practice.js).
			if (isPractice(this.actor)) {
				ui.notifications.info(localize("stonetop.tutorial.ground.noRequisition"));
				return;
			}
			const steading = this._stonetopCharacter?.getSteadingActor();
			if (!steading) {
				ui.notifications.warn("This character isn't linked to a steading.");
				return;
			}
			new RequisitionDialog(
				this._stonetopCharacter,
				this.actor,
				steading,
				() => this.render(false),
				{ classes: this._pastDeathWindowClasses(RequisitionDialog.defaultOptions.classes) },
			).render(true);
		}

		/**
		 * Outfit a follower (Book I p.306: "Followers need to Outfit, too!"): the character's own Outfit window
		 * over the village catalog, writing to the follower's gear list (follower-outfit.js).
		 */
		async _onFollowerOutfit(ftype, slug = "", name = "") {
			if (!this.isEditable) return;
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			const pcOutfit = snapshot?.inventory?.outfit ?? null;
			const details = foundry.utils.getProperty(resolvedFlags(this.actor), _followerDetailBase(ftype, slug)) ?? {};
			new OutfitMoveDialog(
				new FollowerOutfitter(this.actor, ftype, slug, pcOutfit),
				followerOutfitSnapshot(pcOutfit, details.gear, details.outfit),
				() => this.render(false),
				{
					classes: this._pastDeathWindowClasses(OutfitMoveDialog.defaultOptions.classes),
					title: format("stonetop.character.followers.outfit.title", { name: name || "Follower" }),
				},
			).render(true);
		}

		/**
		 * Reset a follower's Inventory, back home (Book I p.89, p.310): their carried gear set down, the
		 * reserve their Outfit held forgotten, and for the crew its pips and Supplies emptied. Asked first,
		 * as every wipe of several marks is; the lines on their list stay.
		 */
		async _onFollowerReset(ftype, slug = "", name = "") {
			if (!this.isEditable || !ftype) return;
			const ok = await confirmOutcome({
				title:   game.i18n.localize("stonetop.character.followers.reset.title"),
				content: `<p>${format(`stonetop.character.followers.reset.${ftype === "crew" ? "confirmCrew" : "confirm"}`, { name: escHtml(name || "this follower") })}</p>`,
				yes:     { label: game.i18n.localize("stonetop.inventory.resetYes"), icon: "fa-eraser", className: "stonetop-dialog-btn--danger" },
				no:      { label: game.i18n.localize("stonetop.inventory.resetNo") },
			});
			if (!ok) return;
			await this._stonetopCharacter.resetForHomecoming({ pc: false, followers: [{ ftype, slug }] });
		}

		async _onOutfitOpen() {
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			new OutfitMoveDialog(
				this._stonetopCharacter,
				snapshot.inventory.outfit,
				() => this.render(false),
				{ classes: this._pastDeathWindowClasses(OutfitMoveDialog.defaultOptions.classes) },
			).render(true);
		}

		async _onLevelUpOpen() {
			// One window per character, raised if already open. openOrFocus also holds the id while the
			// level-up's data is read and the window draws, so a second press then opens nothing more.
			return openOrFocus(LevelUpDialog.idFor(this.actor.id), () => this._openLevelUpDialog());
		}

		async _openLevelUpDialog() {
			const levelUpData = await this._stonetopCharacter.getLevelUpData();
			return new LevelUpDialog(
				this._stonetopCharacter,
				levelUpData,
				(addedMoveName, { applied = false, foreignMoveName = null, switchPlaybook = false } = {}) => {
					this.render(false);
					// The Standout's Level Up: "switch to a different playbook". The level is taken; the
					// new playbook is picked and built as in creation (a change of playbook clears the old).
					if (applied && switchPlaybook) {
						this._onNewCharacter({ switchPlaybook: true }).catch(err => console.error(err));
						return;
					}
					// What the new move owes at once (a Big Magic's freed trait, Veteran Crew's tags…).
					// Learned through a cross-playbook move (the Seeker's Initiate, Wild Soul, Versatile),
					// it's the foreign move that owes it.
					if (applied) this._afterMoveTaken([addedMoveName, foreignMoveName]).catch(err => console.error(err));
					// Book I p.528: "If a PC has enough XP to Level Up twice, then they Level Up
					// twice right away." So the next one opens straight after.
					if (applied && this._stonetopCharacter.canLevelUp) {
						ui.notifications?.info(game.i18n.localize("stonetop.specialMoves.levelUp.again"));
						this._onLevelUpOpen();
					}
				},
				{ classes: this._pastDeathWindowClasses(LevelUpDialog.defaultOptions.classes) },
			).render(true);
		}

		/**
		 * Hard to Kill's roll is Death's Door's (MOVE_ROLL_INSTEAD): open the walkthrough when they
		 * are at the Door, where +CON is offered beside +nothing, and otherwise say why nothing
		 * rolls. "At the Door" is the dialog's own gate (a dying character, or a 6- still choosing
		 * its fate) for a character whose 0-HP move is Death's Door at all.
		 */
		async _rollHardToKill() {
			const char = this._stonetopCharacter;
			const pending = char.deathsDoorState === DEATHS_DOOR_STATE.FATE_PENDING;
			if (char.zeroHpMove.dialog && (pending || char.canFaceDeathsDoor)) return this._onDeathsDoorOpen();
			ui.notifications?.info(format("stonetop.unstoppable.hardToKillNotDying", { name: this.actor.name }));
		}

		/**
		 * Whether Hard to Kill's 7-9 trade is open for `char` in Death's Door `state` (deaths-door.js#hardToKillTradeOpen):
		 * the Death's Door card's buttons and the trade they make ask the same question. The moves are read (every
		 * owned item filtered) only once the 7-9's latch is set and they are out of the action, the one case their
		 * answer can change.
		 */
		_hardToKillTradeIsOpen(char, state) {
			const latched = !!this.actor.getFlag?.(STONETOP_SCOPE, HARD_TO_KILL_TRADE_FLAG);
			if (!latched || state !== DEATHS_DOOR_STATE.OUT_OF_ACTION) return false;
			return hardToKillTradeOpen({ state, latched, hardToKill: !!char?.deathsDoorRollOptions?.()?.hardToKill });
		}

		/**
		 * Hard to Kill's 7-9 trade from the Death's Door card (_buildDeathsDoorData's hardToKillTrade), for a Heavy
		 * whose Death's Door window is gone: the same trade the window makes (DeathsDoorDialog.js#
		 * tradeHardToKillDebility), asked again here so a stale card cannot trade twice.
		 */
		async _onHardToKillTrade(event) {
			event?.preventDefault?.();
			const button = event?.currentTarget;
			const key = button?.dataset?.debility;
			const char = this._stonetopCharacter;
			if (!key || !this.isEditable || !char) return;
			if (!this._hardToKillTradeIsOpen(char, char.deathsDoorState)) return void this.render(false);
			if (button) button.disabled = true;
			try {
				await tradeHardToKillDebility(char, key);
			} finally {
				this.render(false);
			}
		}

		/**
		 * An insert's 0-HP move rolled from the Moves tab or the hotbar (MOVE_ROLL_INSTEAD): its walkthrough
		 * when it is this character's move and they are dying, else a notice saying why nothing rolls. Whether
		 * it took the roll over; a move with no walkthrough to go to (a homebrew insert's copy) rolls plain.
		 */
		async _rollUndeathMove(name) {
			const char = this._stonetopCharacter;
			if (!char?.zeroHpResolution || char.zeroHpMove?.name !== name) return false;
			if (char.deathsDoorState === DEATHS_DOOR_STATE.DYING) await this._onDeathsDoorOpen();
			else ui.notifications?.info(format("stonetop.specialMoves.deathsDoor.undeathNotDying", { name: this.actor.name, move: name }));
			return true;
		}

		/**
		 * Open the Death's Door walkthrough — but only when Death's Door is the move this
		 * character actually triggers. A PC carrying a post-death insert has their own 0-HP
		 * move (Undying / Tethered / Dark Succor), so they get pointed at it instead of a
		 * dialog that would walk them through the wrong rules.
		 */
		async _onDeathsDoorOpen() {
			const move = this._stonetopCharacter.zeroHpMove;
			// A character with an insert faces their insert's 0-HP move, which has its own
			// walkthrough — it marks consequences, gains and crosses off Marks, and resets Favor.
			// Gated the same way the card's own button is (_buildDeathsDoorData): a dying chat
			// card stays in the log forever and comes through here too, so without this an old
			// one re-opens the move — and hands out half their max HP again — for a Revenant who
			// is back on their feet, or a second time for a Ghost still dispersed. DYING and nothing
			// else (the user's ruling, 2026-09-27): 0 HP alone is also a character just back from the
			// Door, out of the action, whose move is not owed.
			if (!move.dialog) {
				if (this._stonetopCharacter.deathsDoorState !== DEATHS_DOOR_STATE.DYING) return;
				return this._onUndeathOpen();
			}
			// A spent 6- still opens the dialog — not to roll again, but to choose the fate it
			// left hanging; the dialog resumes on that step.
			const pending = this._stonetopCharacter.deathsDoorState === DEATHS_DOOR_STATE.FATE_PENDING;
			if (!pending && !this._stonetopCharacter.canFaceDeathsDoor) return;
			new DeathsDoorDialog(
				this._stonetopCharacter,
				() => this.render(false),
			).render(true);
		}

		/**
		 * Open the walkthrough for an insert's 0-HP move (Undying / Tethered / Dark Succor).
		 * Falls back to simply rolling the move for a homebrew insert we have no spec for, so an
		 * unrecognised insert still gets its move rather than a dead button.
		 */
		async _onUndeathOpen() {
			const move = this._stonetopCharacter.zeroHpMove;
			if (!this._stonetopCharacter.zeroHpResolution) return this.rollMoveByName(move.name);
			// One window per character, raised if already open: the auto-open and the dying card's button
			// both come here, and a second window minted under the same id painted over the first, roll
			// and all. A roll already landed is resumed from the actor whichever window asks (UndeathDialog).
			await openOrFocus(UndeathDialog.idFor(this.actor.id),
				() => UndeathDialog.open(this._stonetopCharacter, () => this.render(false)));
		}

		/**
		 * The insert Instinct written in on the Post-Death tab (Level Up, p.528: "Feel free to make up new
		 * options"), the same pair as the playbook's on Details (_wireInstinctWriteIn). Its own method, wired
		 * from activateListeners, so the wiring can be tested.
		 */
		_wirePostDeathInstinctWriteIn(html) {
			this._wireInstinctWriteIn(html, {
				word: ".stonetop-pdi-instinct-custom-word", desc: ".stonetop-pdi-instinct-custom-desc",
				radios: ".stonetop-pdi-instinct", save: value => this._stonetopCharacter.setPostDeathInstinct(value),
			});
		}

		/**
		 * An Instinct written in as a word and what it means: the word kept to one token as it is typed, and
		 * the pair saved composed as "Word — Description", as a printed one is, unticking the printed radios.
		 * Both boxes emptied clears the written-in Instinct. Details and the Post-Death tab both wire theirs here.
		 */
		_wireInstinctWriteIn(html, { word, desc, radios, save }) {
			html.find(word).on("input", ev => {
				ev.currentTarget.value = ev.currentTarget.value.replace(/\s+/g, "");
			});
			html.find(`${word}, ${desc}`).on("change", () => {
				if (!this.isEditable) return;
				html.find(radios).prop("checked", false);
				save(composeInstinct(html.find(word).val(), html.find(desc).val()));
			});
		}

		/**
		 * Roll (or post) one of the character's own moves by name — the entry point the dying
		 * chat card uses to hand an undead PC their insert's 0-HP move. Falls back to a notice
		 * rather than silence when the move isn't on the sheet, since that means the insert's
		 * moves failed to embed.
		 */
		async rollMoveByName(name, opts = {}) {
			const item = this.actor?.items?.find(i => i.type === "move" && i.name === name);
			if (!item) { ui.notifications.warn(`${name} isn't on this character's sheet.`); return false; }
			return this.rollMoveById(item.id, opts);
		}

		/**
		 * Clear a lingering death state. The 7-9 leaves the character out of the action "until
		 * you say otherwise" (p.245) — this is the GM (or the player) saying otherwise. Also
		 * un-does a mistaken "stepped through the Last Door", which nothing else reverses.
		 */
		async _onDeathsDoorClear() {
			if (!this.isEditable) return;
			// Someone past the Door doesn't just wake up: they are back on their feet with half their
			// max HP, rounded up (the user's ruling, 2026-09-27; a dispersed Ghost's is the book's own
			// "you reform near your tether with half your max HP"), except after Undying's own "out of
			// the action" cost, which already gave them their HP (2026-10-27). A dispersed Ghost is asked
			// first whether their tether still stands. Only from out of the action: a `dead` cleared here
			// is a mistake being undone, not a return. The rules: undeath-return.js#comeBack.
			const char = this._stonetopCharacter;
			// One click would put a dead PC back in play, so that one is asked first. Every other state
			// this clears (out of the action, a return) is the next thing to happen anyway.
			if (char?.deathsDoorState === DEATHS_DOOR_STATE.DEAD && !(await this._confirmClearDead())) return;
			const done = await comeBack(char, { askTetherIntact: tether => askWithButtons({
				title:   localize("stonetop.specialMoves.deathsDoor.tetherIntactTitle"),
				content: `<p>${_esc(format("stonetop.specialMoves.deathsDoor.tetherIntactBody",
					{ tether: tether || localize("stonetop.specialMoves.deathsDoor.tetherUnnamed") }))}</p>`,
				buttons: [
					{ key: "intact",    label: localize("stonetop.specialMoves.deathsDoor.tetherIntactYes"), icon: "fa-anchor", value: true },
					{ key: "destroyed", label: localize("stonetop.specialMoves.deathsDoor.tetherIntactNo"), icon: "fa-skull",
						className: "stonetop-dialog-btn--danger", value: false },
					{ key: "cancel",    label: localize("stonetop.specialMoves.deathsDoor.tetherIntactLater"), icon: "fa-xmark", value: null },
				],
				defaultKey: "intact",
			}) });
			if (done !== null) this.render(false);
		}

		/** Ask before "Clear" takes a PC who is past the Last Door back into play. True to go ahead. */
		async _confirmClearDead() {
			return !!(await confirmOutcome({
				title:   localize("stonetop.specialMoves.deathsDoor.clearDeadTitle"),
				content: `<p>${format("stonetop.specialMoves.deathsDoor.clearDeadBody", { name: _esc(this.actor?.name ?? "") })}</p>`,
				yes:     { label: localize("stonetop.specialMoves.deathsDoor.clearDeadYes"), icon: "fa-rotate-left", className: "stonetop-dialog-btn--danger" },
				no:      { label: localize("stonetop.specialMoves.deathsDoor.clearDeadNo") },
			}));
		}

		/**
		 * Unfold the Moves tab's Love Letters section if the reader folded it, and scroll it (or
		 * the letter `itemId` in it) into view: where the love-letter notice's tap and the GM's All
		 * letters rows land. The fold is unfolded by clicking its own caret, so the stored
		 * preference changes the way a reader's click would change it.
		 */
		_revealLoveLetters(itemId = null) {
			const section = this.element?.[0]?.querySelector(".tab.moves .stonetop-love-letters-section");
			if (!section) return;
			const caret = section.querySelector(".stonetop-section-collapse");
			if (caret && this._isSectionCollapsed?.(caret)) caret.click();
			const letter = itemId ? section.querySelector(`.stonetop-love-letter[data-item-id="${CSS.escape(itemId)}"]`) : null;
			(letter ?? section).scrollIntoView?.({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
		}

		/**
		 * Put the Post-Death tab on this sheet, and go to it.
		 *
		 * The manual counterpart to Death's Door granting an insert on its 6-: a table that played
		 * the Last Door out in conversation leaves no state behind, so nothing else on the sheet
		 * ever asks for the tab, and the "Choose Your Fate" picker its own hint text advertises for
		 * exactly that case could not be reached. Writes the same request flag that removing an
		 * insert writes, so the tab's foot still takes it away again.
		 *
		 * Deliberately does NOT touch deathsDoorState: whether this character owes a fate is the
		 * table's account of what happened, and asking to see the picker is not a claim about it.
		 */
		async _onPostDeathTabOpen() {
			if (!this.isEditable) return;
			await this._stonetopCharacter.setPostDeathTabRequested(true);
			// Consumed by _render, for the reason the dropped-arcanum switch is: the flag write
			// schedules its own auto-render, which races the explicit one below, and presetting the
			// active tab loses that race intermittently.
			this._activateTabOnRender = "post-death";
			this.render(false);
		}

		/**
		 * An edit-mode tick on the insert's lists (post-death-outcomes.js#tickInsertLore): THE FINAL
		 * CONSEQUENCE asks and sets `dead` with it, and a Consequence or Mark is one option taken or given
		 * back. Always re-rendered after, which is also what puts a box back when its confirmation was
		 * declined.
		 */
		_onInsertLoreTick(cb) {
			const { loreSlug, optionSlug, idx } = cb.dataset;
			const count = cb.checked ? Number(idx) + 1 : Number(idx);
			return this._renderAfter(tickInsertLore(this._stonetopCharacter, { section: loreSlug, option: optionSlug, count }));
		}

		/**
		 * One of the Post-Death tab's controls (see the listener). Owners only, and the Mark controls
		 * the GM's alone: "the GM will choose", "ask the GM to choose a Mark that you don't have". The
		 * button is disabled while its write runs so a second press can't land it twice; the render
		 * that follows draws it afresh.
		 */
		_onPostDeathControl(btn) {
			// `aria-disabled`, not `disabled`, on an outcome with nothing to do: it stays focusable so its
			// reason can be read, and so it can be pressed. This is where that press stops.
			if (!this.isEditable || btn.getAttribute("aria-disabled") === "true") return null;
			const { pdiAction: action, source = "", slug = "", index } = btn.dataset;
			const character = this._stonetopCharacter;
			// Crossing off is the GM's ("ask the GM to choose a Mark that you don't have"); gaining one
			// is the owner's too (Favor's "Gain a new Mark of your choice").
			const gmOnly = action === "cross-off" || action === "uncross";
			if (gmOnly && !game.user?.isGM) return null;
			btn.disabled = true;
			switch (action) {
				case "favor-pip":
					return this._renderAfter(setFavorFromPip(character, Number(index), btn.getAttribute("aria-pressed") === "true"));
				case "task-complete": return this._renderAfter(completeMasterTask(character));
				case "gain-mark":     return this._renderAfter(gainThrallMark(character));
				case "cross-off":     return this._renderAfter(character.crossOffMark(slug));
				case "uncross":       return this._renderAfter(character.restoreCrossedOffMark(slug));
				// The Thrall's Favor buttons beside the pips (post-death-outcomes.js#_favorView).
				case "favor-gain":     return this._renderAfter(gainFavor(character));
				case "favor-tentacle": return this._renderAfter(callTentacle(character));
				case "favor-maw":      return this._renderAfter(setRavenousMaw(character, true));
				case "favor-maw-away": return this._renderAfter(setRavenousMaw(character, false));
				default:              return this._renderAfter(runPostDeathOutcome(character, action, { source }));
			}
		}

		/**
		 * The `Dead` tag in the header: ask whether they're being brought back.
		 *
		 * The same question the hit-point route asks, from the same place, so the two can't come to
		 * disagree about what a raise does — it is the prompt's own module that owns both the wording
		 * and the write. Nothing happens here if they say no, and the sheet re-renders either way
		 * because the answer decides whether this tag and the black paper are still true.
		 */
		async _onDeadTagClick() {
			if (!this.isEditable) return;
			await promptRaiseFromDead(this.actor);
			if (this.rendered) this.render(false);
		}

		/**
		 * The header candle: snuff the light, or light it by hand. A manual toggle is the
		 * player correcting the tracker (the flame guttered out, the GM says it's out), so it
		 * posts nothing to chat — the same convention Defend's Readiness pips follow.
		 */
		async _onHolyLightToggle(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			const lit = this._stonetopCharacter.holyLight;
			// "An Invocation will end immediately if your holy light is extinguished." Read its name
			// FIRST, because by the time the write returns there is nothing left to tell the table
			// what went out — and then END IT HERE, so the chat card is gated on the write that
			// actually did it. The model drops it too, and must (no future way of putting a light
			// out may strand a Lightbearer concentrating on nothing), but its own boolean conflates
			// "the light changed" with "an Invocation went with it" and only the second is news.
			// Dropping it first makes the model's own drop a no-op, so this is still two writes.
			// Every running one: both slots go out with the light.
			const ending = lit ? this._runningInvocations().map(slug => this._invocationLabel(slug)) : [];
			const ended  = ending.length > 0 && await this._stonetopCharacter.setOngoingInvocation("");
			const snuffed = await this._stonetopCharacter.setHolyLight(!lit);
			if (snuffed || ended) this.render(false);
			// The candle itself still posts nothing — snuffing it is the player correcting the
			// tracker. The Invocation it took with it is a different thing: that one was affecting
			// the fiction, and its ending is news. Said ONCE: a second click that found the
			// Invocation already gone wrote nothing, so it has nothing to announce.
			if (ended) await this._postInvocationEnded(ending, "light");
		}

		/**
		 * End the Invocation being held open — the "End it" control on the tab banner and on the
		 * header chip. "You can end an Invocation whenever you wish", so there is nothing to
		 * confirm and nothing to roll; it is one click, and re-invoking is one more.
		 *
		 * The card is posted only when the write actually ended something. There are two controls
		 * for the one act (the header chip and the tab banner) plus however many clients have this
		 * sheet open, so "it was running when I read it" is not the same question as "I am the one
		 * who stopped it" — and the table should hear it stop once.
		 */
		async _onEndOngoingInvocation(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			// Each control names the Invocation it ends (two can run at once); one without a slug
			// ends the first.
			const slug = readOngoing(ev.currentTarget?.dataset?.slug) || readOngoing(this._stonetopCharacter.ongoingInvocation);
			if (!slug) return;
			// The model decides what else goes with it (the half going through an empowered Dancing
			// Light), and pays a "light is snuffed" stamp, so the card names what the WRITE ended.
			const result = await this._stonetopCharacter.endOngoingInvocation(slug);
			if (!result?.changed || !result.ended?.length) return;
			this.render(false);
			await this._postInvocationEnded(result.ended.map(s => this._invocationLabel(s)), result.snuffed ? "light" : "byHand");
		}

		/** The Basked button: this Invocation's wait on the sun is over. Clears the cue; nothing posts. */
		async _onInvocationBasked(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			const slug = readOngoing(ev.currentTarget?.dataset?.slug);
			if (!slug) return;
			if ((await this._stonetopCharacter.clearNeedsSun([slug]))?.length) this.render(false);
		}

		/** Tell the table an Invocation stopped (or several did, one line each), and why: the reason
		 *  rides the last line, so "The holy light is out" is said once. */
		_postInvocationEnded(labels, reason) {
			const key = INVOCATION_ENDED_KEYS[reason] ?? INVOCATION_ENDED_KEYS.byHand;
			const list = (Array.isArray(labels) ? labels : [labels]).filter(Boolean);
			const body = list.map((label, i) => `<p>${game.i18n.format(i === list.length - 1 ? key : INVOCATION_ENDED_KEYS.byHand,
				{ name: escHtml(label) })}</p>`).join("");
			return this._postMoveCard(game.i18n.localize("stonetop.invocations.endedTitle"), body);
		}

		/**
		 * The header scales: open the roster of everyone this Judge has branded.
		 *
		 * A window rather than a tab. Condemn is not a thing the Judge does every session, the list
		 * is usually three or four names, and a whole tab standing empty on every Judge who has not
		 * taken the move yet (or has dismissed everybody) is worse than a button that appears when
		 * there is something to see — the same call the post-death walkthrough made when its tab
		 * button was cut.
		 *
		 * One window PER CHARACTER (perDocumentOptions): two Judges at one table is an ordinary
		 * evening, and two dialogs sharing one AppV1 id paint into each other's frame.
		 */
		async _onCondemnOpen(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			await this._openCondemned();
		}

		_openCondemned() {
			return new CondemnedDialog(this.actor, this._stonetopCharacter, { editable: this.isEditable }).render(true);
		}

		/**
		 * Using the move opens the roster — the Judge's half of the Consecrated Flame hook above.
		 * Neither move has a rollType, so posting its text IS using it and both fall through to
		 * the description-only path that calls this.
		 *
		 * BOTH moves, not just Condemn. Condemn is passive — it never fires on its own, it amends
		 * what Censure does ("When you Censure someone, they ARE marked"). So the moment a brand is
		 * actually laid is a Censure, and a Judge who denounced somebody and was handed no way to
		 * write it down would be back to keeping the list in their head, which is the thing this
		 * feature exists to stop. Reading Condemn itself opens it too, since that is where a player
		 * goes looking for what the move is doing.
		 *
		 * Gated on OWNING Condemn: a Judge who has not taken it brands nobody when they Censure, so
		 * the roster is not theirs to open.
		 */
		async _openCondemnedIfJudge(moveName = null) {
			// The move being USED must be learned: a switched-off Condemn or Binding Arbitration
			// posts its text and opens no window to brand or bind anybody with.
			if (moveName && !ownsLearnedMoveNamed(this.actor, moveName)) return;
			// Either move is enough. Condemn and Censure open the brands; Binding Arbitration opens
			// the same window for its own half, which is the whole reason the two lists share one.
			if (!this._stonetopCharacter.canCondemn && !this._stonetopCharacter.canBindOaths) return;
			await this._openCondemned();
		}

		/**
		 * Using Censure (or Castigate, which is the same act): Castigate's blow first, then the roster.
		 *
		 * The blow is HERE, at the use of the move, and nowhere else. It used to ride the brand being
		 * written (StonetopCharacter#brandCondemned), so a Judge with Castigate but not yet Condemn
		 * (level 2+ against 6+) never dealt it, since nothing opened the window that lays brands. It
		 * also means a Censure followed by a brand laid in the window rolls once, not twice.
		 *
		 * Only an editable sheet rolls, like every other effect here that acts on the character's
		 * behalf; the roster still opens, read-only, for anyone else.
		 */
		async _censure(moveName = CENSURE) {
			// Learned, whichever of the two was clicked: a switched-off Censure denounces nobody,
			// and a switched-off Castigate deals no 1d4 (the blow itself also asks canCastigate).
			if (!ownsLearnedMoveNamed(this.actor, moveName)) return;
			if (this.isEditable) await this._castigateCensured();
			await this._openCondemnedIfJudge();
		}

		/**
		 * Castigate's 1d4 at whoever was Censured, one card each (StonetopCharacter#castigate).
		 *
		 * Censure denounces "an individual", so ONE person, unless the Judge has learned Proclamation:
		 * that applies Censure "to every member of that group", so several targets are each hit.
		 */
		async _castigateCensured() {
			const character = this._stonetopCharacter;
			if (!character.canCastigate) return;
			for (const target of await this._whoWasCensured({ group: character.canProclaim })) {
				await character.castigate(target);
			}
		}

		/**
		 * The token documents a Censure lands on, or an empty list when nobody was chosen.
		 *
		 * The player's single target when there is one, or every target under Proclamation. Otherwise
		 * the people picker asks: over the targets when there are several, and over this scene's
		 * tokens when there are none (Castigate is near, so the person is here). Under Proclamation
		 * with nobody targeted it picks SEVERAL, since the group's members are each hit. Backing out
		 * of the picker is "never mind", and deals nothing. The Judge is never offered to themself.
		 */
		async _whoWasCensured({ group = false } = {}) {
			const own = this.actor?.id;
			const other = doc => !!doc?.actor && doc.actor.id !== own;
			const targeted = [...(game.user?.targets ?? [])].map(token => token.document).filter(other);
			if (targeted.length === 1 || (group && targeted.length > 1)) return targeted;
			const pool = targeted.length ? targeted
				: [...(game.scenes?.viewed?.tokens ?? [])].filter(doc => other(doc) && (!doc.hidden || game.user?.isGM));
			if (!pool.length) {
				ui.notifications?.info(localize("stonetop.condemn.castigateNobody"));
				return [];
			}
			const picked = await pickPersonOnMap({
				options: pool.map(doc => ({ id: doc.id, name: doc.name, actor: doc.actor })),
				multiple: group,
				title: localize("stonetop.condemn.castigateTitle"),
				hint: localize(group ? "stonetop.condemn.castigateGroupHint" : "stonetop.condemn.castigateHint"),
				icon: "fa-bullhorn",
				buttonLabel: localize("stonetop.condemn.castigateChoose"),
				formatLabel: name => format("stonetop.condemn.castigateNamed", { name }),
				formatManyLabel: count => format("stonetop.condemn.castigateNamedCount", { count }),
			});
			const ids = Array.isArray(picked) ? picked : [picked];
			return pool.filter(doc => ids.includes(doc.id));
		}

		/**
		 * Using Piety: "When you spend at least an hour in proper worship to Helior, hold 1 Blessing.
		 * Other faithful PCs who partake in this worship also hold 1 Blessing."
		 *
		 * The Lightbearer's own Blessing goes on Piety's pip; then the people picker asks which of the
		 * party took part, several at once, and each of them holds 1 as a flag (roll-boosts.js#
		 * shareBlessing, through the GM's client for a character this player does not own). Closing
		 * the picker is "nobody else". Whether they were faithful is the table's call, not the sheet's.
		 * Every Blessing is spent from its holder's own roll card (roll-boosts.js).
		 *
		 * Gated on Piety LEARNED, like every rule here: a Piety kept switched off holds nothing.
		 */
		async _piety() {
			if (!this.isEditable || !ownsLearnedMoveNamed(this.actor, PIETY)) return;
			await holdBlessing(this.actor);
			const party = partyCharacters({ exclude: this.actor.id, beside: this.actor });
			if (!party.length) return;
			const ids = await pickPersonOnMap({
				options: party.map(actor => ({ id: actor.id, name: actor.name, actor })),
				multiple: true,
				title: localize("stonetop.rollBoosts.piety.title"),
				hint: localize("stonetop.rollBoosts.piety.hint"),
				icon: "fa-sun",
				buttonLabel: localize("stonetop.rollBoosts.piety.choose"),
				formatLabel: name => format("stonetop.rollBoosts.piety.named", { name }),
				formatManyLabel: count => format("stonetop.rollBoosts.piety.namedCount", { count }),
			});
			const chosen = party.filter(actor => Array.isArray(ids) && ids.includes(actor.id));
			if (!chosen.length) return;
			const { blessed, missed } = await shareBlessing(this.actor, chosen);
			const names = list => joinNames(list.map(actor => actor.name));
			if (blessed.length) ui.notifications?.info(format("stonetop.rollBoosts.piety.blessed", { names: names(blessed) }));
			if (missed.length) ui.notifications?.warn(format("stonetop.rollBoosts.piety.missed", { names: names(missed) }));
		}

		/**
		 * The Blessed's roster of standing marks, from the header glyph.
		 *
		 * A window rather than a tab, for the reason the Judge's is: five moves that a Blessed uses
		 * a handful of times a session, usually two or three rows, and a permanent tab standing
		 * empty on every Blessed who has taken none of the five is worse than a glyph that appears
		 * when there is something to see.
		 *
		 * One window PER CHARACTER (perDocumentOptions): two Blessed at one table is unusual but
		 * legal, and two dialogs sharing one AppV1 id paint into each other's frame.
		 */
		async _onBlessedMarksOpen(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			await this._openBlessedMarks();
		}

		// `pendingCharm` is a Potent Workings choice just paid for, which the next charm laid in the
		// window carries (BlessedMarksDialog's constructor).
		_openBlessedMarks({ pendingCharm = null } = {}) {
			return new BlessedMarksDialog(this.actor, this._stonetopCharacter, {
				editable: this.isEditable, ...(pendingCharm ? { pendingCharm } : {}),
			}).render(true);
		}

		/**
		 * Using any of the five marking moves opens the roster — the Blessed's half of the
		 * Consecrated Flame and Condemn hooks above. Three of the five are description-only and
		 * arrive through MOVE_USE_EFFECTS; the other two roll +INT and arrive through
		 * MOVE_ROLL_EFFECTS. Both land here.
		 *
		 * Gated on the move USED being LEARNED: reading an un-owned move's text off the playbook
		 * list opens nothing, and nor does clicking one kept switched off (its marks still open
		 * from the header glyph, where they can be lifted). With no name, owning any of the five.
		 */
		async _openBlessedMarksIfBlessed(moveName = null, { pendingCharm = null } = {}) {
			if (moveName ? !ownsLearnedMoveNamed(this.actor, moveName) : !this._stonetopCharacter.canMarkBlessed) return;
			await this._openBlessedMarks({ pendingCharm });
		}

		/**
		 * Amulets & Talismans, once its roll has resolved: "it loses its potency after 1 use". The
		 * charm the harm tested comes off the roster, unless Potent Workings' "On a 10+, the charm
		 * retains its potency" was bought for it and the roll was a 10+ (blessed-marks.js#charmSpentByRoll).
		 *
		 * WHICH charm is ASKED, never guessed: the roll card names the move, not the bearer, and a
		 * Blessed may have charmed half the party. One charm on the roster is offered as the default,
		 * several start on "none of these". The tier is read off the roll card itself (`seen` is the
		 * chat as it stood before the dice, so an older Amulets card is never taken for this one),
		 * as it reads NOW, after any Shift already on it. No card found: the roster opens instead,
		 * so the charm is lifted by hand rather than by a guess at the tier.
		 */
		async _charmUsedByRoll({ seen = null } = {}) {
			if (!this.isEditable || !ownsLearnedMoveNamed(this.actor, AMULETS_TALISMANS)) return;
			const charms = this._stonetopCharacter.blessedMarks.filter(m => m.kind === "charm");
			if (!charms.length) return;
			const card = this._latestMoveCard(AMULETS_TALISMANS, seen);
			const tier = card ? cardTierNow(card, STONETOP_SCOPE) : null;
			if (!tier) {
				ui.notifications?.info(`${AMULETS_TALISMANS}: a charm loses its potency after 1 use. Lift it on the roster.`);
				return this._openBlessedMarks();
			}
			const NONE = "none";
			const picked = await pickContentOption({
				title: `${AMULETS_TALISMANS}: which charm was tested?`,
				options: [
					...charms.map(c => ({
						id: c.id, label: c.name, icon: "fa-gem",
						hint: [c.note, charmPotencyText(c)].filter(Boolean).join("; "),
					})),
					{ id: NONE, label: "None of these (it is not on the roster)", icon: "fa-xmark" },
				],
				buttonLabel: "That charm",
				selected: charms.length === 1 ? charms[0].id : NONE,
			});
			const row = charms.find(c => c.id === picked);
			if (!row) return;
			if (!charmSpentByRoll(row, tier)) {
				ui.notifications?.info(`${row.name}'s charm retains its potency (Potent Workings, on a 10+).`);
				return;
			}
			if (await this._stonetopCharacter.liftBlessedMark(row.id)) {
				ui.notifications?.info(`${row.name}'s charm has lost its potency.`);
				this.render(false);
			}
		}

		/**
		 * The newest roll card this character posted for `moveName` (the `move` stamp StonetopItem#roll
		 * puts on it), skipping every message in `seen`, or null.
		 */
		_latestMoveCard(moveName, seen = null) {
			// The array, so the scan runs from the end and the first `seen` message stops it.
			return latestMoveCard(game.messages?.contents ?? [], this.actor.id, moveName, { seen });
		}

		/**
		 * What rolling a move does beyond rolling it. Resolved from the ITEM rather than the row's
		 * text, for the reason MOVE_USE_EFFECTS is: an un-owned playbook row carries no item id at
		 * all, and a player-authored custom move can be called anything (bookMoveName: theirs is null).
		 *
		 * `ctx` goes to the effect: `phase` "spend" from a deferred-spend move's crafting, "roll"
		 * (the default) once its dice have landed, plus whatever that moment hands over (the Potent
		 * Workings choice, the chat as it stood before the roll). See MOVE_ROLL_EFFECTS.
		 */
		async _onMoveRolled(item, ctx = {}) {
			const name = item?.name ? bookMoveName(item) : null;
			const effect = name ? MOVE_ROLL_EFFECTS[name] : null;
			if (effect) await effect(this, { phase: "roll", ...ctx });
		}

		/** The same, for a caller that has only the clicked row. */
		async _onRollableRolled(rollable) {
			const itemId = rollable?.closest(".item")?.dataset?.itemId;
			return this._onMoveRolled(itemId ? this.actor.items.get(itemId) : null);
		}

		/**
		 * The header's Battle Joy glyph: lose yourself in the fight, or come out of it.
		 *
		 * TURNING IT ON writes nothing else. It is a fictional state the player declares, exactly
		 * as consecrating a flame is, and it posts nothing to chat for the same reason the candle
		 * doesn't.
		 *
		 * TURNING IT OFF is a different thing, because the move attaches a roll to that moment:
		 * "when the action stops, roll +CON". So this asks rather than assuming — a Heavy who
		 * ticked the glyph by mistake, or whose GM has already resolved it in the fiction, must be
		 * able to simply stop. Answering yes rolls Battle Joy itself, which is also the path a
		 * player gets by clicking the move on the Moves tab; both go through the model, which drops
		 * the state before building the roll so their debilities are back in play for it.
		 */
		/**
		 * Let go of a held advantage without rolling for it.
		 *
		 * The promise is ordinarily spent by the next roll and needs no control at all. This is
		 * for the table that decides it does not apply after all — the peaceful night was three
		 * sessions ago, or the GM rules the promise lapsed — because the alternative was rolling
		 * something unimportant to burn it off, which is worse than a button.
		 *
		 * CONFIRMED, unlike the candle and the Heavy's rage, because it is not a toggle: those two
		 * put back what a mis-click took, and this puts back nothing. The prompt names what is
		 * being given up, since by the time it is being released the source may be the only record
		 * anyone still has of it.
		 */
		async _onReleaseHeldAdvantage(ev) {
			const character = this._stonetopCharacter;
			return this._releaseHeldMode(ev, "stonetop.heldAdvantage", character.heldAdvantage(), () => character.clearHeldAdvantage());
		}

		/** The same release for a held disadvantage (Interfere's), which is just as likely to lapse. */
		async _onReleaseHeldDisadvantage(ev) {
			const character = this._stonetopCharacter;
			return this._releaseHeldMode(ev, "stonetop.heldDisadvantage", character.heldDisadvantage(), () => character.clearHeldDisadvantage());
		}

		/** Ask, then let go of a held advantage or disadvantage. `keys` is its string family. */
		async _releaseHeldMode(ev, keys, held, clear) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable || !held) return;
			const release = await confirmOutcome({
				title:   localize(`${keys}.releaseTitle`),
				content: `<p>${escHtml(format(`${keys}.releasePrompt`, { source: held.source }))}</p>`,
				yes:     { label: localize(`${keys}.releaseConfirm`) },
				no:      { label: localize(`${keys}.releaseCancel`) },
			});
			if (!release) return;
			await clear();
			this.render(false);
		}

		async _onBattleJoyToggle(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			const raging = this._stonetopCharacter.battleJoy;
			if (!raging) {
				if (await this._stonetopCharacter.setBattleJoy(true)) this.render(false);
				return;
			}
			await this._endBattleJoy({ shiftKey: ev.shiftKey });
		}

		/**
		 * One of the three fight states (./fight-states.js), flipped. No question either way: each is the
		 * player's to say (they share their nerves, calm down, step out of hiding), and the other ways
		 * each one ends (We Happy Few's 6- turning nerves on, an attack revealing the unseen) are
		 * handled where they happen.
		 */
		async _onFightStateToggle(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			const key = [...ev.currentTarget.classList].map(fightStateForStem).find(Boolean);
			if (!key) return;
			if (await setFightState(this.actor, key, !fightStateOn(this.actor, key))) this.render(false);
		}

		/**
		 * A homebrew insert's form, from the header glyph (`data-insert-form-key`, which flips it) or the
		 * insert tab's switch (`data-hb-insert-form`, whose `data-on` says which way). Taking it off is plain
		 * (what it costs to revert is the playbook's rule, said at the table). Taking it on asks first when
		 * a move of the character's puts it on by its roll (the Stranger's Metamorphosis,
		 * tier-effects.js#insertFormRollFor): roll that, through the Moves tab's own path, whose result puts
		 * the form on; or take it on without rolling. With no such move it simply switches.
		 *
		 * @param {Event} ev
		 * @param {HTMLElement} [el]  the control clicked, for a delegated listener (default `ev.currentTarget`)
		 */
		async _onInsertFormToggle(ev, el = ev.currentTarget) {
			ev.preventDefault();
			ev.stopPropagation();
			if (!this.isEditable) return;
			const key = el?.dataset?.insertFormKey ?? el?.dataset?.hbInsertForm;
			if (!key) return;
			const shiftKey = ev.shiftKey;
			const on = el.dataset.on != null ? el.dataset.on === "true" : !this._stonetopCharacter.wearingInsertForm(key);
			if (!on) {
				await this._renderAfterOwn(this._stonetopCharacter.setInsertForm(key, false));
				return;
			}
			const roller = this.actor.items.find(i => i.type === "move" && insertFormRollFor(this.actor, i.name)?.key === key);
			if (roller) {
				const ins = homebrewPlaybookInserts(this.actor.system?.playbook?.slug).find(i => i?.key === key);
				const on = ins?.form?.on || INSERT_FORM_DEFAULTS.on;
				const how = await askWithButtons({
					title: `${on}: ${ins?.name || "your other form"}`,
					content: `<p><strong>${escHtml(roller.name)}</strong> is the move that brings this form out. Roll it, and its result puts the form on; or take the form on without rolling, if the roll was made at the table or the GM says so.</p>`,
					buttons: [
						{ key: "roll", label: `Roll ${roller.name}`, icon: "fa-dice", value: "roll" },
						{ key: "take", label: `${on} without rolling`, icon: "fa-person-rays", value: "take" },
					],
					defaultKey: "roll",
				});
				if (how === "roll") return this.rollMoveById(roller.id, { shiftKey });
				if (how !== "take") return;
			}
			await this._renderAfterOwn(this._stonetopCharacter.setInsertForm(key, true));
		}

		/**
		 * We Happy Few: "Act fearlessly in the face of terror or overwhelming odds", 1 Inspiration. The
		 * fiction is the table's; the sheet asks, spends one and says so in chat (./inspiration-flow.js).
		 */
		async _onActFearlessly(ev) {
			ev?.preventDefault?.();
			ev?.stopPropagation?.();
			if (!this.isEditable || inspirationHeld(this.actor) <= 0) return;
			const words = fearlessWords(this.actor);
			const spend = await confirmOutcome({
				title: words.title,
				content: `<p>${escHtml(words.ask)}</p>`,
				yes: { label: words.spend, icon: "fa-bullhorn" },
				no:  { label: words.keep },
				defaultYes: true,
			});
			if (spend !== true) return;
			if (await actFearlessly(this.actor)) this.render(false);
		}

		/**
		 * Up With People, from the partner's side: spend the 1 Rapport held with a hero to ask them one of
		 * the four questions. Asked first, then spent and posted (./up-with-people.js#spendPartnerRapport).
		 */
		async _onSpendRapport(ev) {
			ev?.preventDefault?.();
			ev?.stopPropagation?.();
			const heroId = ev?.currentTarget?.dataset?.heroId;
			if (!this.isEditable || !heroId) return;
			const words = partnerSpendWords(this.actor, heroId);
			const spend = await confirmOutcome({
				title: words.title,
				content: `<p>${escHtml(words.ask)}</p>`,
				yes: { label: words.spend, icon: "fa-comments" },
				no:  { label: words.keep },
				defaultYes: true,
			});
			if (spend !== true) return;
			if (await spendPartnerRapport(this.actor, heroId)) this.render(false);
		}

		/**
		 * "When the action stops, roll +CON." Asks, then rolls or simply comes out of it. Two ways in:
		 * the lit glyph, and a fight ending with the Heavy still raging (combat/battle-joy-offer.js),
		 * which calls this on the Heavy's own screen whether or not the sheet is open.
		 */
		async _endBattleJoy({ shiftKey = false } = {}) {
			if (!this._stonetopCharacter.battleJoy) return;
			// Down at 0 HP (or past it): they stopped fighting when they dropped, so it ends with no
			// +CON roll (battle-joy.js#battleJoyEndsUnrolled).
			if (battleJoyEndsUnrolled(this.actor)) {
				if (await endBattleJoyUnrolled(this.actor)) this.render(false);
				return;
			}
			const item = this.actor.items.find(i => i.type === "move" && i.name === BATTLE_JOY);
			// No move on the sheet means this state was stranded by a playbook swap: there is
			// nothing to roll, so the only thing left to offer is putting it out.
			const rolled = item && await confirmOutcome({
				title:   game.i18n.localize("stonetop.battleJoy.endTitle"),
				content: `<p>${game.i18n.localize("stonetop.battleJoy.endPrompt")}</p>`,
				yes:     { label: game.i18n.localize("stonetop.battleJoy.endRoll"), icon: "fa-dice" },
				no:      { label: game.i18n.localize("stonetop.battleJoy.endNoRoll"), icon: "fa-person-walking" },
				defaultYes: true,
			});
			// Cancelled with Escape or the X — leave the Heavy exactly as they were, still raging.
			if (rolled === null) return;
			if (rolled) {
				// Rolling it IS leaving it: the model clears the state on the way into the roll.
				// Through the shared stand-in builder, so the header drives the same roll path the
				// Moves tab does.
				const rollable = this._makeSyntheticRollable(item);
				if (rollable) {
					// …and through the same pre-roll ladder, so the header asks what the Moves tab
					// asks. Without it this was the one 2d6 move on the sheet that could never be
					// rolled with advantage, disadvantage, or a one-off modifier — the sticky sheet
					// control that used to carry those is gone, and this window is where they live
					// now. Shift on the glyph skips it, exactly as it does on a move's title.
					const prompted = await this._resolveMoveRollPrompts(rollable, { shiftKey });
					// "handled" — a dialog owns the roll from here and will run it through the same
					// model call, which drops the raging state itself. "cancel" — they backed out of
					// the roll prompt, so the roll never happened and neither did the leaving: still
					// raging, the same answer Escape on the confirm above gives.
					if (prompted === "handled" || prompted === "cancel") return;
					await this._stonetopCharacter.onRoll({ currentTarget: rollable }, prompted);
					this.render(false);
					return;
				}
				// Null for a Battle Joy carrying no rollType — a hand-edited, imported or homebrew
				// one; the packaged move has `rollType: "con"`. `onRoll` declines that too, so
				// there is genuinely nothing to roll. But the player answered "end it", and simply
				// repainting an unchanged raging state is a click that did nothing and said
				// nothing, leaving the only way out a second click and a "No". So: honour the half
				// that can be honoured, and say why the other half did not happen.
				ui.notifications?.warn(game.i18n.localize("stonetop.battleJoy.noRollType"));
				if (await this._stonetopCharacter.setBattleJoy(false)) this.render(false);
				return;
			}
			if (await this._stonetopCharacter.setBattleJoy(false)) this.render(false);
		}

		/**
		 * Consecrating a flame lights the holy light. Called on both paths by which a
		 * description-only owned move is used — the move-name click and the hotbar macro — and
		 * matched on the resolved ITEM, never on the row's text: an un-owned playbook row posts
		 * its text with no item id at all, and a player-authored custom move can carry any name.
		 *
		 * One slot, so re-consecrating writes nothing (setHolyLight returns false) and the sheet
		 * doesn't re-render. No chat card either: the move's own card has already posted.
		 *
		 * Except for what the OLD flame was carrying. Consecrating a new flame while one is lit puts
		 * the old one out, and an Invocation running on it ends with it ("it will end immediately if
		 * your holy light is extinguished"), so that is asked first, naming what ends, the ending
		 * answer first. A Dancing Light is exempt, "untethered from its fuel", and so is whatever is
		 * going through an empowered one. Declining leaves everything as it was.
		 */
		async _consecrateFlame() {
			// Learned, like every MOVE_USE_EFFECTS handler: a Consecrated Flame kept switched off lights nothing.
			if (!this.isEditable || !ownsLearnedMoveNamed(this.actor, CONSECRATED_FLAME)) return;
			const model = this._stonetopCharacter;
			const tethered = model.holyLight ? this._tetheredInvocations() : [];
			if (tethered.length) {
				const names = invocationLabels(tethered, this._invocationOptions);
				const ok = await confirmOutcome({
					title:   "Consecrate a new flame",
					content: `<p>This puts out the old flame and ends <strong>${escHtml(names)}</strong>.</p>`,
					yes:     { label: tethered.length > 1 ? "End them and consecrate" : "End it and consecrate", icon: "fa-fire" },
					no:      { label: "Keep the old flame" },
					classes: ["stonetop"],
				});
				if (!ok) return;
				const ended = [];
				for (const slug of tethered) {
					const result = await model.endOngoingInvocation(slug);
					for (const s of result?.ended ?? []) if (!ended.includes(s)) ended.push(s);
				}
				if (ended.length) await this._postInvocationEnded(ended.map(s => this._invocationLabel(s)), "byHand");
				// A "snuffed when complete" stamp on what ended has put the light out; the new flame
				// is lit all the same.
				await model.setHolyLight(true);
				this.render(false);
				return;
			}
			if (await model.setHolyLight(true)) this.render(false);
		}

		/** The running Invocations that burn on the flame itself: all but a Dancing Light, which is
		 *  "untethered from its fuel", and whatever is going through an empowered one. */
		_tetheredInvocations() {
			const model = this._stonetopCharacter;
			const running = this._runningInvocations();
			const carried = running[0] === DANCING_LIGHT && model.ongoingInvocationEmpowered === true ? running[1] : "";
			return running.filter(slug => slug !== DANCING_LIGHT && slug !== carried);
		}

		/**
		 * Run whatever using this description-only move does beyond posting its text — see
		 * MOVE_USE_EFFECTS. One lookup, called from both tails that post a move to chat. A player's own
		 * move of a book move's name posts its text and does nothing more (bookMoveName).
		 */
		async _onDescriptionMoveUsed(item) {
			if (item?.type !== "move") return;
			await MOVE_USE_EFFECTS[bookMoveName(item)]?.(this);
		}

		// Open the Create-a-Follower walkthrough (Book I, NPCs & Followers, p.474).
		// On finish it hands back buildCustomFollower() data, which we persist.
		async _onCreateFollowerOpen({ fromBackground = null } = {}) {
			if (!this.isEditable) return;
			const typeLabel = fromBackground ? capitalizeFirst(fromBackground.kind) : "";
			new CreateFollowerDialog(
				this.actor,
				(data) => this._applyCustomFollower(data),
				// Recruit a villager: offer the linked steading's residents as name
				// suggestions on the walkthrough's first step (NPCs & Followers p.474). A background's
				// follower keeps where it came from (so the offer goes) and starts at its Loyalty; the
				// walkthrough adds both itself, so one a reload brought back does too.
				{
					residentNames: this._steadingResidentNames(),
					...(typeLabel ? { preset: { typeLabel } } : {}),
					...(fromBackground ? { fromBackground: { slug: fromBackground.slug, loyalty: fromBackground.loyalty } } : {}),
				},
			).render(true);
		}

		// Names of the linked steading's residents (+ neighbors), for the Create-a-Follower
		// name datalist. Best-effort — a missing/unlinked steading just yields no hints.
		// steading-people.js owns where the people rows live, so the storage path stays there.
		_steadingResidentNames() {
			return peopleNames(this._stonetopCharacter?.getSteadingActor?.());
		}

		// Offer to convert a dropped monster into a follower (keep its stats, add
		// tags, choose a cost — p.475). Cancelling the modal does nothing.
		_onMonsterDropConvert(monsterDoc) {
			if (!this.isEditable || !monsterDoc) return;
			new MonsterToFollowerDialog(
				this.actor,
				monsterDoc,
				(data) => this._applyCustomFollower(data),
			).render(true);
		}

		// Offer to make a dropped NPC this PC's follower (carry its identity + stats,
		// add tags, choose a cost — p.475). The built card links back to the NPC actor
		// via sourceUuid. Cancelling the modal does nothing.
		_onNpcDropConvert(npcDoc) {
			if (!this.isEditable || !npcDoc) return;
			new NpcToFollowerDialog(
				this.actor,
				npcDoc,
				(data) => this._applyCustomFollower(data),
			).render(true);
		}

		/**
		 * "Show both sides" ⇄ "show front only", and the single-side "Show back" ⇄ "Show front" flip.
		 * Each persists a PER-USER display preference (the viewing user's flags, never the actor), so
		 * the GM's and the owner's choices are independent and a viewer who cannot edit the sheet can
		 * still use them. Neither overrides back permission: the buttons render only for a back this
		 * viewer may already see.
		 */
		_wireArcanaViewToggles(html) {
			html[0].addEventListener("click", ev => {
				const btn = ev.target.closest(".stonetop-arcanum-showboth-btn, .stonetop-arcanum-flip-btn");
				if (!btn) return;
				ev.stopPropagation();
				const { slug, show } = btn.dataset;
				const toggle = btn.classList.contains("stonetop-arcanum-showboth-btn")
					? this._toggleArcanumShowBoth(slug, show !== "true")
					: this._toggleArcanumShowBack(slug, show !== "true");
				this._renderAfter(toggle);
			}, true);
		}

		/**
		 * A held card dropped on the sheet again: a lead offers Discover (the same end state as the
		 * card's own button), anything else a toast that it is already held.
		 */
		async _onArcanumRedropped(target, slug, name) {
			const actor = target?.name ?? this.actor.name;
			if (!target?.leadArcanaSlugs?.has?.(slug)) {
				ui.notifications?.info?.(game.i18n.format("stonetop.arcana.engine.dropAlreadyHeld", { actor, name }));
				return;
			}
			const ok = await confirmOutcome({
				title:   game.i18n.format("stonetop.arcana.engine.dropLeadTitle", { name }),
				content: `<p>${game.i18n.format("stonetop.arcana.engine.dropLeadBody", { actor: escHtml(actor), name: escHtml(name) })}</p>`,
				yes:     { label: game.i18n.localize("stonetop.arcana.discoverYes"), icon: "fa-eye" },
				no:      { label: game.i18n.localize("stonetop.arcana.discoverNo") },
				defaultYes: true,
			});
			if (ok) await this._renderAfter(target.discoverArcanum(slug));
		}

		/** A refused Arcana-tab write: logged, said, and the sheet repainted from what stored (ENG-13). */
		_arcanaWriteRefused(err) {
			console.error("Stonetop | an arcanum write failed", err);
			ui.notifications?.error(game.i18n.localize("stonetop.arcana.engine.writeRefused"));
			this.render(false);
		}

		/**
		 * The Remove confirm (A5, A16): names the card's marked Consequences with "Keep its Consequence
		 * marks" (ticked), and each follower summoned from the card with "Also remove ..." (unticked).
		 * Answers `{ keepConsequences, followers: [id] }`, or null when the card stays.
		 */
		async _askRemoveArcanum(slug, title) {
			const t = (key, data) => (data ? format : localize)(`stonetop.arcana.engine.${key}`, data);
			const marked = (await this._stonetopCharacter.markedArcanumConsequences(slug)) ?? [];
			const arcanum = await this._stonetopCharacter.getArcanum(slug);
			const sources = new Set((arcanaSummonFollowers(arcanum) ?? []).map(f => f.sourceUuid).filter(Boolean));
			const followers = Object.entries(this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {})
				.filter(([, f]) => f && sources.has(f.sourceUuid))
				.map(([id, f]) => ({ id, name: String(f.name ?? "").trim() || id }));
			// The shared opt-in row beside a question (.stonetop-ask-check, as ExpeditionDialog's).
			const check = (name, text, checked) => `<label class="stonetop-camp-check stonetop-ask-check"><input type="checkbox" class="stonetop-check" name="${name}"${checked ? " checked" : ""}><span>${escHtml(text)}</span></label>`;
			let body = `<p>${t("removeBody", { name: escHtml(title) })}</p>`;
			if (marked.length) {
				body += `<p class="stonetop-arcanum-remove-marked">${escHtml(t("removeMarked"))}</p>`
					+ `<ul class="stonetop-arcanum-remove-marked-list">${marked.map(c => `<li>${escHtml(c.label || "")}</li>`).join("")}</ul>`
					+ check("keepConsequences", t("removeKeep"), true);
			}
			followers.forEach((f, i) => { body += check(`follower-${i}`, t("removeFollower", { name: f.name }), false); });
			const answer = await askWithButtons({
				title:   t("removeTitle"),
				content: contentElement(body),
				classes: ["stonetop-remove-arcanum-dialog"],
				buttons: [
					{ key: "yes", label: t("removeYes"), icon: "fa-trash", value: form => ({
						keepConsequences: !!form?.elements?.namedItem?.("keepConsequences")?.checked,
						followers: followers.filter((_, i) => form?.elements?.namedItem?.(`follower-${i}`)?.checked).map(f => f.id),
					}) },
					{ key: "no", label: t("removeNo"), icon: "fa-xmark", value: false },
				],
				// Enter keeps the card: removing it cannot be undone.
				defaultKey: "no",
			});
			return answer && typeof answer === "object" ? answer : null;
		}

		/**
		 * "Roll 1d4+8" (A9): roll the formula as a Foundry Roll, post it, and mark the uses the roll
		 * did not give as used (max - total, clamped). Only while the track is untouched: the button
		 * is drawn then and nowhere else, and this checks again against what is stored. A stored 0
		 * counts as touched (a roll of the full 12 writes 0), so the size is rolled once.
		 */
		async _onArcanumRollUses({ slug: key, formula, max } = {}) {
			if (!this.isEditable || !key || !formula) return;
			if (rolledTrackTouched(this.actor.getFlag(STONETOP_SCOPE, "inventory.resources"), key)) return;
			const roll = await new Roll(String(formula)).evaluate();
			await roll.toMessage(whisperedAs({
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
				flavor:  game.i18n.format("stonetop.arcana.engine.rollUsesFlavor", { name: escHtml(this.actor.name), formula: escHtml(formula) }),
			}, null, currentChatMode()));
			await this._stonetopCharacter.setArcanumResource(key, rolledUsesCount(Number(max) || 0, roll.total));
		}

		// Toggle the viewing user's "show both sides" preference for one arcanum. Kept as a
		// User flag (not on the actor) so the GM's spread choices stay independent of the
		// owning player's — each client renders its own. Keyed by actor id, since one user
		// may view several character sheets. Writing only this actor's key lets Foundry's
		// mergeObject preserve preferences for the user's other sheets.
		async _toggleArcanumShowBoth(slug, show) {
			const set = new Set((game.user.getFlag(STONETOP_SCOPE, "arcanaShowBoth") ?? {})[this.actor.id] ?? []);
			if (show) set.add(slug); else set.delete(slug);
			await game.user.setFlag(STONETOP_SCOPE, "arcanaShowBoth", { [this.actor.id]: [...set] });
			// Collapsing a spread ("Show front only") returns to the front, so clear any lingering
			// back-only flip on this card — otherwise it would land on the back, belying the label.
			if (!show) await this._toggleArcanumShowBack(slug, false);
		}

		// Toggle the viewing user's single-side "show back" preference for one arcanum. Stored
		// exactly like show-both (a per-user, per-actor User flag) so each client renders its own
		// flip state and the GM's choices stay independent of the owning player's.
		async _toggleArcanumShowBack(slug, show) {
			const set = new Set((game.user.getFlag(STONETOP_SCOPE, "arcanaShowBack") ?? {})[this.actor.id] ?? []);
			if (show) set.add(slug); else set.delete(slug);
			await game.user.setFlag(STONETOP_SCOPE, "arcanaShowBack", { [this.actor.id]: [...set] });
		}

		// Drop a removed arcanum's slug from this user's per-actor show-both / show-back view
		// preferences, so a re-acquired card doesn't re-open as a spread the user never requested
		// and the flag arrays don't accumulate dead slugs. Per-user by nature — only the acting
		// user's prefs are reachable here (others prune their own on their next removal/toggle).
		async _pruneArcanumUserPrefs(slug) {
			// The two prefs are independent flags, so prune them concurrently.
			await Promise.all(["arcanaShowBoth", "arcanaShowBack"].map(flag => {
				const all = game.user.getFlag(STONETOP_SCOPE, flag);
				const forActor = all?.[this.actor.id];
				if (!Array.isArray(forActor) || !forActor.includes(slug)) return null;
				return game.user.setFlag(STONETOP_SCOPE, flag, { ...all, [this.actor.id]: forActor.filter(s => s !== slug) });
			}));
		}

		// Add or remove a follower card's tags (Updating followers, p.480). A custom follower's
		// tags are its own list; every other type's are derived from the rules, so its edits go
		// to the `extraTags` / `droppedTags` layer on its details (applyTagEdits reads it back).
		async _onFollowerTagEdit(ftype, slug, action, tags) {
			if (!this.isEditable) return;
			const base = _followerDetailBase(ftype, slug);
			if (!base) return;
			const stored = this.actor.getFlag(STONETOP_SCOPE, base);
			// A custom follower removed on another screen since this card was drawn: writing its
			// tags would bring it back as a card holding nothing else.
			if (ftype === "custom" && !stored) return;
			const current = stored ?? {};
			const path = `flags.${STONETOP_SCOPE}.${base}`;
			const update = ftype === "custom"
				? { [`${path}.tags`]: editTagList(current.tags, action, tags) }
				: Object.fromEntries(Object.entries(editTagLayer(current, action, tags)).map(([k, v]) => [`${path}.${k}`, v]));
			await this.actor.update(update);
		}

		// Manifest an arcanum's bound creature(s) as followers (the arcana whose reverse
		// says "Treat it/them as a follower" — see ARCANA_SUMMONS). Triggered by the
		// "Add as follower" button on the arcanum's back side. Adds any not already present —
		// matched by their stable sourceUuid marker so re-summoning never piles up duplicate
		// cards. A follower whose card prints picks (the beautiful scroll's tulpa) asks for
		// them, and the ask is the confirmation; the rest are confirmed first, since the
		// button adds cards to the Followers tab.
		async _onArcanaSummon(slug) {
			if (!this.isEditable) return;
			const arcanum = await this._stonetopCharacter.getArcanum(slug);
			// `viaCallUp` followers (the Ring of Daagon's Servants) aren't manifested by this
			// button — they're rolled through the Call Up the Deep Ones dialog. The Ring's
			// button adds just the Ring itself.
			const followers = arcanaSummonFollowers(arcanum)?.filter(f => !f.viaCallUp);
			if (!followers?.length) return;
			// Every summon waits on the back being realised (A4; Book I p.444 "by a PC who unlocks its mysteries",
			// the Ring's "When you make the last mark ... The ring itself becomes a follower", Book II p.560), and
			// the Demonhide Cloak on its "becomes a follower" Consequence (arcana-summon-gates.js). Read live.
			const blocker = await characterSummonBlocker(this._stonetopCharacter, slug, { arcanum });
			if (blocker) {
				ui.notifications?.warn?.(summonBlockedMessage(blocker, { slug, title: arcanum?.front?.title ?? "", names: joinNames(followers.map(f => f.name)) }));
				return;
			}
			const existing = this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {};
			const present  = new Set(Object.values(existing).map(f => f?.sourceUuid).filter(Boolean));
			// `repeatable` followers (e.g. the Ring of Daagon's Servants) can be
			// summoned again and again, so they're never deduped by sourceUuid.
			const toAdd = followers.filter(f => f.repeatable || !present.has(f.sourceUuid));
			if (!toAdd.length) {
				ui.notifications?.info?.(`${joinNames(followers.map(f => f.name))} ${followers.length > 1 ? "are" : "is"} already on your Followers tab.`);
				return;
			}

			const inputs = [];
			const ticks  = {};
			// Marks stored against an older printing of the card move first, so they are read right.
			if (toAdd.some(summonAsks)) await this._stonetopCharacter.settleArcanumBoxLayouts({ slug });
			const card = { backDescription: arcanum?.back?.description ?? "", slug, boxStates: this._stonetopCharacter.arcanaBoxStates ?? {} };
			for (const follower of toAdd.filter(summonAsks)) {
				const groups = summonChoiceGroups(follower, card);
				const answer = await ArcanaSummonDialog.ask(follower, groups, arcanum?.front?.title ?? "");
				if (!answer) return;
				// Settled when every pick was made; one left short is offered again next session
				// (summon-repair.js), where the player can also keep it as it is.
				const resolved = resolveSummonChoices(follower, answer.picks, { name: answer.name });
				inputs.push({ ...resolved, picksSettled: summonPicksComplete(resolved, follower) });
				// The card is the record of what was picked: tick what was, clear what wasn't.
				Object.assign(ticks, summonPickTicks(groups, answer.picks));
			}
			const plain = toAdd.filter(f => !summonAsks(f));
			if (plain.length && !inputs.length) {
				const names = joinNames(plain.map(f => f.name));
				const plural = plain.length > 1;
				// Another character already has this creature (A16): said, never refused.
				const caution = summonHeldElsewhereText(summonHeldElsewhere(globalThis.game?.actors ?? [], this.actor.id, plain, { scope: STONETOP_SCOPE }));
				const confirmed = await confirmOutcome({
					title:   "Manifest follower",
					content: `<p>Manifest <strong>${escHtml(names)}</strong> and add ${plural ? "them" : "it"} to your Followers tab?</p>`
						+ (caution ? `<p class="stonetop-arcanum-summon-caution">${escHtml(caution)}</p>` : ""),
					yes:     { label: `Add ${plural ? "them" : "it"} to Followers`, icon: "fa-user-plus" },
					no:      { label: "Not now" },
				});
				if (!confirmed) return;
			}
			inputs.push(...plain);

			const update = {};
			let order = this._nextFollowerOrder();
			for (const input of inputs) {
				const id = foundry.utils.randomID(16);
				const settled = input.picksSettled ? { picksSettled: true } : {};
				update[`flags.stonetop-pwd.customFollowers.${id}`] = { ...buildCustomFollower(input), ...settled, order: order++ };
			}
			if (Object.keys(update).length) await this.actor.update(update);
			// After the follower lands, so a failed add never leaves the card ticked for no one.
			if (Object.keys(ticks).length) await this._stonetopCharacter.setArcanumBoxesChecked(slug, "back", ticks);
			this.render(false);
		}

		// ── Ring of Daagon: Call Up the Deep Ones / Send Them Back ───────────────────
		// The Ring's Servants aren't a fixed summon — each Call Up rolls five d4s and
		// shapes a fresh batch (see servant-of-daagon.js / CallUpDeepOnesDialog). The
		// batch shares the Ring's Loyalty pool, so both live as linked custom followers.

		// The Ring-of-Daagon follower on this sheet (or a null-ish stub), for the shared
		// Loyalty pool that Call Up spends and a Servant's Spend button draws on.
		_ringFollowerEntry() {
			return findRingFollower(this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {});
		}

		// Open the Call Up the Deep Ones roller. Requires the Ring itself to be a follower
		// (its mysteries unlocked) — the Servants share its Loyalty pool.
		async _onCallUpDeepOnes() {
			if (!this.isEditable) return;
			const ring = this._ringFollowerEntry();
			if (!ring.hasRing) {
				ui.notifications?.warn?.("Add the Ring of Daagon as a follower first, then Call Up the Deep Ones.");
				return;
			}
			// "When you make the last mark, you unlock the ring's mysteries and may Call Up the Deep Ones"
			// (Book II p.560): a Ring follower added before then does not open the door early.
			// The Ring prints no box gate, so this reads only identified and unlocked.
			if (await characterSummonBlocker(this._stonetopCharacter, RING_ARCANUM_SLUG)) {
				ui.notifications?.warn?.("Make the last mark on the Ring of Daagon first: then you may Call Up the Deep Ones.");
				return;
			}
			new CallUpDeepOnesDialog(this.actor, ring, ({ input, cost }) => this._applyCallUp(input, cost)).render(true);
		}

		// Manifest a rolled Servant batch as a fresh custom follower and pay Call Up's cost
		// (spend 1 of the Ring's Loyalty, or mark a consequence). Re-reads the Ring live —
		// the roller is non-modal, so its Loyalty may have moved since it opened.
		async _applyCallUp(input, cost) {
			const ring   = this._ringFollowerEntry();
			const id     = foundry.utils.randomID(16);
			const update = {
				[`flags.stonetop-pwd.customFollowers.${id}`]: { ...buildServantFollower(input), order: this._nextFollowerOrder() },
			};
			let costLine;
			// The consequence is the Ring's own: the card carries a button that asks which one to mark
			// (arcana-seeker-moves.js#markArcanumConsequence, Conduit of Power / Overchannel asked).
			let actions = markConsequenceButton(RING_OF_DAAGON, "Ring of Daagon");
			if (cost?.kind === "loyalty" && ring.id && ring.loyalty > 0) {
				update[`flags.stonetop-pwd.customFollowers.${ring.id}.loyalty`] = ring.loyalty - 1;
				costLine = `<p>You spend <strong>1 Loyalty</strong> from ${escHtml(ring.name)} (now ${ring.loyalty - 1}).</p>`;
				actions = "";
			} else if (cost?.kind === "loyalty") {
				costLine = `<p>${escHtml(ring.name)} holds no Loyalty, so you <strong>mark a consequence</strong> to call them up.</p>`;
			} else {
				costLine = `<p>You <strong>mark a consequence</strong> to call them up.</p>`;
			}
			await this.actor.update(update, { stonetopMove: "Call Up the Deep Ones" });

			const rolls = [
				Array.isArray(cost?.dice) && cost.dice.length ? `5d4: ${cost.dice.join(", ")}` : "",
				cost?.countRoll ? `${cost.countRoll.formula}: ${cost.countRoll.total}` : "",
			].filter(Boolean);
			const diceStr = rolls.length ? ` <span class="stonetop-callup-dice">(${escHtml(rolls.join("; "))})</span>` : "";
			const tagLine = [...input.tags, ...(input.exceptional ? ["exceptional"] : [])].join(", ");
			const body =
				`<p>From heavy fog and deep water you call up <strong>${escHtml(input.name)}</strong>${diceStr}: <em>${escHtml(tagLine)}</em>.</p>`
				+ `<p>HP ${input.hp}${input.isGroup ? ` each &middot; ${input.size} strong` : ""}, Armor ${input.armor}, damage ${escHtml(input.damage)}.</p>`
				+ (input.moves ? `<p><strong>Moves:</strong> ${escHtml(input.moves.replace(/\n/g, "; "))}</p>` : "")
				+ costLine;
			await this._postMoveCard("Call Up the Deep Ones", body, { actions });
			this.render(false);
		}

		// Send Them Back (Book II p.561): a +CHA roll like any other, through the one path every direct
		// roll takes (StonetopCharacter#onDirectStatRoll: the sticky mode or the pre-roll window's, ongoing,
		// what the next roll is owed, the debilities). What the result does is settled on the card's own
		// buttons, which read the tier the card ends on (send-them-back.js), not in a window opened now.
		async _onSendServantsBack(slug, name, { shiftKey = false } = {}) {
			if (!this.isEditable || !slug) return;
			const batch = this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`);
			// "This batch breaks free of your control and are no longer followers": nothing left to send back.
			if (!batch || batch.brokenFree) return;
			const who = name || batch.name || "the servants of Daagon";
			// A use of the Ring, so Mind Over Magic may swap its +CHA for +INT: asked only when it can.
			const alt = mindOverMagicRoll(this.actor, "cha");
			const stat = alt
				? await askWithButtons({
					title:   SEND_THEM_BACK,
					content: `<p>Which stat do you roll to send <strong>${escHtml(who)}</strong> back?</p>`,
					buttons: [
						{ key: "cha", label: "Roll +CHA", icon: "fa-dice", value: "cha" },
						{ key: "int", label: alt.label, icon: "fa-dice", value: alt.stat },
					],
				})
				: "cha";
			if (!stat) return;
			// The pre-roll window every other roll gets; absent `rollMode` in its answer, the sticky selector decides.
			const prompted = await promptRoll({ title: SEND_THEM_BACK, shiftKey });
			if (!prompted) return;
			return this._stonetopCharacter.onDirectStatRoll(stat, {
				...prompted,
				...sendBackRollOptions(slug),
				// Aimed at nobody, whatever is targeted on the map.
				targets: [],
				// The book's text says +CHA; the card's pills say why this roll is +INT.
				...(stat !== "cha" ? { conditionNotes: [`Rolled +INT instead (${alt.source})`] } : {}),
			});
		}

		// `updateOptions` names the move that removed it, for the ledger (Send Them Back's card).
		async _removeCustomFollower(slug, updateOptions = {}) {
			// The NPC made for the card stays in the sidebar (deleting it is the GM's call), but stops
			// answering to this card: an orphaned stamp sent the ring's Order to a card that was gone
			// (wave 3 audit FOL-3, follower-handoff.js#unlinkRemovedFollower). Read before the card goes.
			const unlink = unlinkRemovedFollower(this.actor, slug);
			const [key, val] = deletionEntry(`flags.${STONETOP_SCOPE}.customFollowers.${slug}`);
			await this.actor.update({ [key]: val }, updateOptions);
			await this._unlinkRemovedFollowerNpc(unlink);
			this.render(false);
		}

		/** Apply an unlinkRemovedFollower answer (null for none) to the NPC, when this user owns it. */
		async _unlinkRemovedFollowerNpc(unlink) {
			if (!unlink?.npc?.isOwner) return;
			await unlink.npc.update(unlink.update, { stonetopLedger: true })
				.catch(err => console.warn("Stonetop | could not unlink the removed follower's NPC", err));
		}

		/**
		 * Post a RECEIPT to chat, spoken by this actor: one thing that already happened, as a
		 * hand-built `<p>` ("Readiness lost", "Follower Down", "Send Them Back"). Returns the
		 * create promise.
		 *
		 * No ticks and no tier ladder, because a receipt has neither a choice left to make nor
		 * rungs to lay out. A move's PRINTED TEXT goes through `_postPrintedMove` instead — the
		 * two were one method wearing three flags that only ever moved together, which read as
		 * three independent features and left seventeen callers carrying options they never used.
		 */
		// `stockSpend` is the MOVE ITEM whose Spend button the card should carry (see
		// _stockSpendButtonHtml for why it has to be the item, owned and learned), or falsy for none.
		_postMoveCard(title, body, { stockSpend = null, actions = "" } = {}) {
			return ChatMessage.create({
				content: moveChatCard(title, body, { actions: (stockSpend ? this._stockSpendButtonHtml(body, stockSpend) : "") + actions }),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
			});
		}

		/**
		 * A move's SOURCE text and stored outcomes, by the name its row shows.
		 *
		 * An owned move answers from its own document. A playbook move you have not taken owns
		 * no document at all — its row is drawn from the render's movelist — so that list is
		 * where the question is really asked, and it holds both kinds.
		 *
		 * Returns null for a name in neither, which is the caller's cue to fall back.
		 */
		_printedMoveSource(name, item = null) {
			if (item?.system?.description) {
				return { description: item.system.description, moveResults: item.system?.moveResults ?? null };
			}
			for (const m of _movelistMoves(this._renderedMovelist, { loveLetters: this.actor.isOwner })) {
				if (m?.name === name && typeof m.description === "string") {
					return { description: m.description, moveResults: m.moveResults ?? null };
				}
			}
			return null;
		}

		/**
		 * Post a move document's PRINTED TEXT, composed the one way it is composed everywhere:
		 * its options made tickable, then its outcomes re-laid as the tier ladder. `moveCardBody`
		 * (utils/move-tiers.js) does both, in the order they have to happen in.
		 *
		 * Takes the DOCUMENT rather than a handful of loose fields, so the next thing a printed
		 * card needs from it is read here instead of destructured at the call site.
		 *
		 * The Stock button reads the ORIGINAL description, not the composed body: it is looking
		 * for the move's cost, and should not have to care how the outcomes were laid out around
		 * it.
		 */
		_postPrintedMove(doc) {
			const description = doc?.system?.description ?? "";
			return ChatMessage.create({
				content: moveChatCard(doc?.name ?? "", moveCardBody(description, doc?.system?.moveResults ?? null),
					{ actions: this._stockSpendButtonHtml(description, doc) }),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
			});
		}

		/**
		 * The "Spend 1 Stock" button a Stock-costing move's card carries, or "" for every move
		 * that costs nothing.
		 *
		 * WHY THE CARD and not the sheet: Stock is the one cost with no home on the move itself.
		 * Nerve, Command, Resolve, Blessing, Precaution, Protection, Presence, Rapport and Boon
		 * each have a track of their own, so the pips sit right there on the move and the player
		 * ticks them. Stock lives on the sacred POUCH, several tabs away, so a Blessed making
		 * Call the Spirits had the move in front of them and the purse nowhere in sight. The
		 * card is the record that the move was made, which makes it the honest place to pay.
		 *
		 * NO MOVE THAT ROLLS REACHES HERE, and both kinds are already paid for elsewhere. The two
		 * that spend and roll on one trigger (Danu's Grasp, Suck the Poison Out) are charged by
		 * their guided dialog before the dice; the three that spend at one trigger and roll at
		 * another (Veil, Amulets & Talismans, Wards & Bindings) are charged by the Spend button on
		 * theirs, which posts a card through `_postMoveCard` with this deliberately left off. A
		 * rollable move's name-click opens that dialog and returns, so neither can be
		 * double-charged by a card.
		 *
		 * AND ONLY FOR A MOVE THIS CHARACTER OWNS AND HAS LEARNED (`item`, see _stockSpendOffered).
		 * Reading an un-owned move off the playbook list, or clicking one kept switched off, posts
		 * its text: nothing was made, so there is nothing to pay for.
		 */
		_stockSpendButtonHtml(description, item = null) {
			if (!_stockSpendOffered(this.actor, item)) return "";
			const cost = stockCostFromDescription(description);
			if (!cost) return "";
			return `<div class="card-buttons stonetop-roll-actions">
				<button type="button" class="stonetop-spend-stock" data-action="spendStock" data-amount="${cost.amount}" data-move-id="${_esc(item.id ?? item._id ?? "")}">
					${cardButtonFace("fa-mortar-pestle", `Spend ${cost.amount} ${cost.label}`)}
				</button>
			</div>`;
		}

		/**
		 * Identify a face-down arcanum by Knowing Things about it (Book I, Discoveries p.440):
		 * "prompt them to Know Things about the arcanum: on a 10+, give them the card and have
		 * them read both sides; on a 7-9, have them read the front, and show them the back when
		 * they have some time to study it or learn more; on a 6-, either have them read the
		 * front and then have something bad happen, or hint at the arcanum's power and tell them
		 * how they could learn more."
		 *
		 * The two hit tiers write themselves — the book is emphatic that you should be generous
		 * with arcana info — while the miss deliberately writes nothing: both of its branches are
		 * GM calls, and the GM's own "Give the card" button covers the first of them. The roll
		 * goes through onDirectStatRoll rather than rollStat so the character's forward, ongoing,
		 * debility downgrade and global advantage toggle all apply, and so a miss marks XP.
		 */
		async _onArcanumKnowThings(slug, { shiftKey = false } = {}) {
			if (!this.isEditable || !slug) return;
			return this._underIdentifyLatch(`arcanum:${slug}`,
				() => this._knowThingsAboutArcanum(slug, { shiftKey }));
		}

		/**
		 * Run a one-shot identify action under an in-flight latch, keyed by the thing being
		 * identified.
		 *
		 * Every identify path's first await is a DIALOG, and nothing before it does more than stop
		 * the event — so without this, two quick clicks on an identify button opened two stat
		 * pickers, posted two roll cards and wrote the same flags twice, in whichever order the two
		 * rolls happened to land. Keyed rather than global because identifying a DIFFERENT thing
		 * meanwhile is a real second action; the key carries its kind so an arcanum slug and an item
		 * id can never be taken for each other.
		 */
		async _underIdentifyLatch(key, fn) {
			this._identifyLatch ??= new Set();
			if (this._identifyLatch.has(key)) return;
			this._identifyLatch.add(key);
			try {
				return await fn();
			} finally {
				this._identifyLatch.delete(key);
			}
		}

		/**
		 * Roll Know Things about a particular thing, and hand back what the dice said.
		 *
		 * Both identify paths make the SAME roll — an arcanum's card (p.440) and an artifact's item
		 * (p.430): the same stat/advantage picker over the character's Know Things moves, the same
		 * Never at a Loss / Logbook plumbing, and onDirectStatRoll rather than rollStat so forward,
		 * ongoing, the debility downgrade and the global advantage toggle all apply and a miss marks
		 * XP. They differ only in what the tiers SAY and what they settle, so that is all a caller
		 * passes, and the settling stays with the caller.
		 *
		 * `subject` is stamped on the message and is what makes the tier RE-APPLIABLE: the outcome
		 * commits at roll time, but the Logbook ("treat the result as a 10+") and a GM Shift both
		 * rewrite the card's tier afterwards, and without it there is nothing left to tell them which
		 * thing the new tier is about. See _resyncIdentification in stonetop.js.
		 *
		 * Resolves `{ roll }`, or null when the player backed out of one of the prompts — which is
		 * NOT the same as a roll that came back empty, and the callers settle only the latter.
		 */
		async _rollKnowThingsAbout({ subject, results, shiftKey }) {
			// The character's own Know Things move carries the text the "?" toggle shows. Every
			// character owns it (ensureStartingMoves grants all basic moves), but fall back to
			// the trigger sentence rather than an empty card if a sheet somehow lacks it.
			const moves = this.actor.items.filter(i => i.type === "move");
			const owned = moves.find(i => i.name === "Know Things");

			// A character with a move that bends this roll (Well-Read's +WIS, Polyglot's and
			// Naturalist's advantage) gets asked which apply, since every one of those triggers
			// is fiction the system can't see. Everyone else rolls straight through, so the
			// ordinary case stays a single click.
			// LEARNED moves only: one switched off on the sheet bends nothing.
			const choices = knowThingsRollChoices(moves.filter(i => moveLearnedIn(i, this.actor.items)).map(i => i.name), this._altStatBackground());
			const picked  = choices.hasChoice
				// Quotes only when a background grants a stat: with none, the picker opens in this same tick.
				? await this._promptIdentifyRoll(choices, moves, {
					quotes: choices.grantBackgrounds?.length ? await this._identifyGrantQuotes(choices, "Know Things") : [],
				})
				: { stat: KNOW_THINGS_STAT, advantage: false };
			if (!picked) return null;               // player closed the picker

			// The lines a Know Things is offered (Constant Vigilance, Legacy, an oathbreaker's), less the
			// advantage moves the picker above has already asked, so neither is offered twice.
			const prompted = await this._promptRollOptions({
				shiftKey, title: "Know Things", offersFor: "Know Things", offersExcept: KNOW_THINGS_ADVANTAGE_MOVES,
			});
			if (!prompted) return null;             // player cancelled the roll prompt

			const roll = await this._stonetopCharacter.onDirectStatRoll(picked.stat, {
				situational: prompted.situational,
				// About an arcanum or an artifact, never at someone: map targets left over from a fight
				// must not fold (or use up) the advantages owed against them.
				targets:     [],
				takenOffers: prompted.takenOffers,
				offered:     prompted.offered,
				// The move's own advantage (Polyglot, Naturalist) stacks on top of whatever the
				// roll was already going to be, which is what advantageRollOptions is for: it lifts
				// Disadvantage to Normal and Normal to Advantage rather than overwriting either, and
				// hands over both sides so a debility laid on after cannot tip a cancelled pair.
				// What it lifts is the prompt's answer when the prompt asked for a mode, and the
				// sheet's sticky selector when it did not: this roll passes an explicit mode, so
				// the fallback onDirectStatRoll would have applied has to be spelled out here.
				...advantageRollOptions(prompted.rollMode ?? this._stonetopCharacter.rollMode, picked.advantage),
				// This roll bypasses StonetopItem.roll, so it has to stamp the move identity and
				// pick up Never at a Loss / the Logbook itself — otherwise the card's post-roll
				// buttons would work from the Moves tab but not from here.
				messageFlags: { [STONETOP_SCOPE]: { move: "Know Things", ...subject } },
				...(knowThingsRollOptions(this.actor) ?? {}),
				// What rolling the picked stat sets in motion (Penitent's "the GM asks who you wronged"), on the card.
				..._pickedStatNotes(choices, picked.stat),
				moveName:        "Know Things",
				// And what the roller brings to the card, as StonetopItem.roll lays it: Well Versed's
				// follow-up question, "even on a 6-" (move-pick-bonuses.js).
				// Laid out as StonetopItem.roll lays it too (`moveCardBody`): the tier ladder, so the
				// card marks the rung the dice landed on.
				moveDescription: withMovePickBonuses(moveCardBody(owned?.system?.description
					?? `<p>When you <strong><em>consult your accumulated knowledge</em></strong>, roll +INT.</p>`,
				owned?.system?.moveResults ?? null), this.actor, "Know Things"),
				moveResults: buildMoveTierResults(results),
			});
			return { roll };
		}

		/** The body of the roll above, so the latch is a plain try/finally around one call. */
		async _knowThingsAboutArcanum(slug, { shiftKey }) {
			const outcome = await this._rollKnowThingsAbout({
				subject: { arcanum: slug },
				// Arcana-specific outcomes, not the generic Know Things ones: p.440 spells out
				// what each tier means for a card. English literals, because the flavor string is
				// persisted and re-parsed by the GM's Shift Up/Down (see roll-engine.js).
				results: {
					success: "You read the card, front and back.",
					partial: "You read the front. The GM will show you the back when you've had time to study it or learn more.",
					failure: "The GM makes a move: read the front and something bad happens, or you get only a hint of its power and how you could learn more.",
				},
				shiftKey,
			});
			if (!outcome) return;

			const opts = { stonetopMove: "Know Things" };
			// The tier the card COUNTS as NOW, not the dice's: a Shift or +1 pressed on the card while its dice
			// were still rolling has already re-applied its own tier (stonetop.js#_syncArcanumIdentification),
			// and the raw 7-9 written over it would owe a back the player was just shown. What is written, and
			// whether anything is (the card removed meanwhile, a back already readable), is arcana-identify.js's.
			const message = messageOfRoll(outcome.roll);
			const tier = (message ? cardTierNow(message, STONETOP_SCOPE) : null) ?? classifyResult(Number(outcome.roll?.total) || 0).key;
			await identifyArcanumAtTier(this._stonetopCharacter, slug, tier, opts);
			this.render(false);
		}

		/**
		 * Ask which of the character's Know Things moves apply to this arcanum: the stat (a
		 * button per option, +INT first) and any advantage grants (a checkbox, since Polyglot and
		 * Naturalist can both be in play at once). Each contributing move is quoted so the player
		 * can read its fictional trigger before deciding, exactly as the inline stat picker does.
		 *
		 * Resolves `{ stat, advantage }`, or null if the player closes the dialog. Only the first
		 * settle counts, so the close handler can safely cancel after a button already answered.
		 *
		 * `quotes` are the background grants, shaped as a move is quoted (_identifyGrantQuotes), so
		 * the Fox's The Natural reads its own sentence beside +INT as a granting move would. `title`
		 * and `prompt` default to the Know Things wording; Seek Insight about an artifact passes its own.
		 */
		_promptIdentifyRoll(choices, moves, { title = null, prompt = null, quotes = [] } = {}) {
			const byName = new Map([...moves.map(i => [i.name, i]), ...quotes.map(q => [q.name, q])]);
			const stats  = this.actor.system?.stats ?? {};
			const quote  = name => {
				const move = byName.get(name);
				if (!move) return "";
				return `<div class="stonetop-stat-picker-why"><strong>${_esc(name)}</strong>${move.system?.description ?? ""}</div>`;
			};
			const advRow = choices.advantageMoves.length
				? `<label class="stonetop-identify-adv-row">
						<input type="checkbox" class="stonetop-identify-adv">
						<span>${_esc(game.i18n.localize("stonetop.arcana.identifyAdvantage"))}</span>
					</label>`
				: "";
			const content = `<p>${_esc(prompt ?? game.i18n.localize("stonetop.arcana.identifyPrompt"))}</p>`
				+ advRow
				+ [...choices.statGrants, ...choices.advantageMoves].map(quote).join("");

			return new Promise(resolve => {
				const answer = html => {
					const root = html?.[0] ?? html;
					return !!root?.querySelector?.(".stonetop-identify-adv")?.checked;
				};
				const buttons = {};
				for (const key of choices.stats) {
					buttons[key] = {
						label: `${Handlebars.helpers.statLabel(key)} (${sign(stats[key]?.value ?? 0)})`,
						callback: html => resolve({ stat: key, advantage: answer(html) }),
					};
				}
				buttons.cancel = { label: "Cancel", callback: () => resolve(null) };
				new Dialog({
					title:   `${title ?? game.i18n.localize("stonetop.arcana.identify")}: ${this.actor.name}`,
					content,
					buttons,
					default: choices.stats[0],
					close:   () => resolve(null),
					render:  bringDialogToFront,
				}, { width: 480, classes: ["dialog", "stonetop", "stonetop-stat-picker-dialog"] }).render(true);
			});
		}

		/**
		 * The background grants among `choices` (knowThingsRollChoices / seekInsightRollChoices), each
		 * shaped as the identify picker quotes a move: the background's label and its own sentence
		 * about `moveName`, as the inline stat picker quotes it (_backgroundGrantQuote).
		 */
		async _identifyGrantQuotes(choices, moveName) {
			const quotes = [];
			for (const background of choices?.grantBackgrounds ?? []) {
				quotes.push(await this._backgroundGrantQuote(background, moveName));
			}
			return quotes;
		}

		/**
		 * The GM's no-roll hand-over (p.440: "just give the player(s) the card and have them read
		 * it, front and back"). Front-only is the same bullet's lesser form, and the reachable
		 * shape of a 6-'s "have them read the front and then have something bad happen".
		 */
		_onArcanumGiveCard(slug) {
			if (!game.user.isGM || !slug) return;
			const give = async both => {
				const opts = { stonetopMove: "Give the card" };
				if (both) await this._stonetopCharacter.identifyAndRevealArcanum(slug, opts);
				else      await this._stonetopCharacter.identifyArcanum(slug, opts);
				this.render(false);
			};
			new Dialog({
				title:   game.i18n.localize("stonetop.arcana.giveCardTitle"),
				content: `<p>${game.i18n.localize("stonetop.arcana.giveCardPrompt")}</p>`,
				buttons: {
					both:   { label: game.i18n.localize("stonetop.arcana.giveCardBoth"),  callback: () => give(true) },
					front:  { label: game.i18n.localize("stonetop.arcana.giveCardFront"), callback: () => give(false) },
					cancel: { label: "Cancel" },
				},
				default: "both",
				render:  bringDialogToFront,
			}, { width: 420, classes: ["dialog", "stonetop"] }).render(true);
		}

		/**
		 * Ask for a 7-9's outstanding back. The owner's button posts the request to chat, since
		 * the reveal is the GM's to make (the card footer's reveal toggle) and this system has no
		 * player-to-GM socket.
		 */
		async _onArcanumStudyBack(slug) {
			if (!this.isEditable || !slug) return;
			const item = await this._stonetopCharacter.getArcanum(slug);
			const name = item?.front?.title ?? slug;
			await this._postMoveCard(game.i18n.localize("stonetop.arcana.backOwedTitle"),
				`<p><strong>${escHtml(this.actor.name)}</strong> takes the time to study <strong>${escHtml(name)}</strong>, and is owed its reverse.</p>`);
		}

		// ── Identifying artifacts (Book I, Discoveries pp.430-431) ─────────────────
		// The arcana ladder above is p.440's; this is its sibling for ordinary treasure. The
		// two are deliberately separate: an arcanum is a pack card with a front and a back and
		// per-character flags, an artifact is an inventory Item whose own fields carry the
		// state, and neither's controls should ever appear on the other.

		/**
		 * The player's magnifier: pick a move, roll it, settle what it tells them.
		 *
		 * p.430 names two moves, and they do different jobs. Know Things settles the ladder —
		 * "on a 7+, tell them some combo of what it is, what it does, what it's worth" — so its
		 * tier writes the item. Seek Insight buys questions and answers, which are the GM's to
		 * give at the table, so it rolls, posts the question list scoped to this artifact, and
		 * deliberately writes nothing: the GM settles it with their own control if the answers
		 * amounted to figuring the thing out.
		 */
		async _onArtifactIdentify(ownedId, { shiftKey = false } = {}) {
			if (!this.isEditable || !ownedId) return;
			return this._underIdentifyLatch(`artifact:${ownedId}`, async () => {
				const knowledge = this._stonetopCharacter.artifactKnowledge(ownedId);
				if (!knowledge) return;
				const move = await this._promptArtifactMove(knowledge);
				if (!move) return;
				if (move === "know")  await this._knowThingsAboutArtifact(knowledge, { shiftKey });
				if (move === "seek")  await this._seekInsightAboutArtifact(knowledge, { shiftKey });
			});
		}

		/**
		 * Which move the player is making about this artifact. Each is quoted from the book's own
		 * paragraph so the choice is made on what the move will actually do, not on its name.
		 * Resolves "know" | "seek", or null if the dialog is closed.
		 */
		_promptArtifactMove(knowledge) {
			const owed = knowledge.state === ARTIFACT_STATE.PARTIAL;
			const content =
				`<p>${_esc(game.i18n.format("stonetop.artifact.promptIntro", { name: knowledge.name }))}</p>`
				+ (owed ? `<p class="stonetop-artifact-owed">${_esc(game.i18n.localize("stonetop.artifact.promptOwed"))}</p>` : "")
				+ `<div class="stonetop-stat-picker-why"><strong>${_esc(game.i18n.localize("stonetop.artifact.knowThings"))}</strong>`
				+ `<p>${_esc(game.i18n.localize("stonetop.artifact.knowThingsWhy"))}</p></div>`
				+ `<div class="stonetop-stat-picker-why"><strong>${_esc(game.i18n.localize("stonetop.artifact.seekInsight"))}</strong>`
				+ `<p>${_esc(game.i18n.localize("stonetop.artifact.seekInsightWhy"))}</p></div>`;
			return new Promise(resolve => {
				new Dialog({
					title:   `${game.i18n.localize("stonetop.artifact.identify")}: ${knowledge.name}`,
					content,
					buttons: {
						know:   { label: game.i18n.localize("stonetop.artifact.knowThings"),  callback: () => resolve("know") },
						seek:   { label: game.i18n.localize("stonetop.artifact.seekInsight"), callback: () => resolve("seek") },
						cancel: { label: "Cancel", callback: () => resolve(null) },
					},
					default: "know",
					close:   () => resolve(null),
					render:  bringDialogToFront,
				}, { width: 520, classes: ["dialog", "stonetop", "stonetop-stat-picker-dialog"] }).render(true);
			});
		}

		/**
		 * Know Things about an artifact (p.430). The roll is the arcanum identify's twin — same
		 * stat/advantage picker, same Never at a Loss / Logbook plumbing, same onDirectStatRoll so
		 * forward, ongoing, debilities and the global advantage toggle all apply — and differs
		 * only in what the tiers say and what they settle.
		 */
		async _knowThingsAboutArtifact(knowledge, { shiftKey }) {
			const outcome = await this._rollKnowThingsAbout({
				subject: { artifact: knowledge.id },
				results: knowThingsArtifactResults(),
				shiftKey,
			});
			if (!outcome) return;

			const tier  = classifyResult(Number(outcome.roll?.total) || 0).key;
			const state = artifactStateForTier(tier);
			if (state) {
				await this._stonetopCharacter.setArtifactState(knowledge.id, state, { upgradeOnly: true });
			}
			// A miss leaves the item alone — both of p.430's answers there are the GM's to make —
			// but it must not leave the table with nothing, so the lead the GM already wrote (or a
			// reminder that they owe one) goes to chat where the roll card can be read beside it.
			else await this._postArtifactLeadCard(knowledge);
			this.render(false);
		}

		/**
		 * Seek Insight about an artifact (p.430: "resolve the move! On a 7+, answer their
		 * question(s) honestly and helpfully"). Rolls +WIS and posts the question list alongside,
		 * scoped to this thing. It never writes the ladder: the answers are the GM's, and how much
		 * of the artifact they gave away is the GM's call to record with their own control.
		 *
		 * It is the move the roller makes anywhere else, so what bends their Seek Insight bends this
		 * one: The Natural's "you may roll +INT instead of +WIS" is offered in the same picker the
		 * Know Things beside it uses, and the list and its counts are the roller's (Perceptive's "ask 1
		 * additional question. Even on a 6-, you can ask 1 question"; The Natural's "add 'What
		 * opportunity does no one else see?' to the list of possible questions").
		 */
		async _seekInsightAboutArtifact(knowledge, { shiftKey }) {
			const moves = this.actor.items.filter(i => i.type === "move");
			const owned = moves.find(i => i.name === "Seek Insight");
			// LEARNED moves only, as the Know Things picker reads them: one switched off grants nothing.
			const choices = seekInsightRollChoices(moves.filter(i => moveLearnedIn(i, this.actor.items)).map(i => i.name), this._altStatBackground());
			const picked  = choices.hasChoice
				? await this._promptIdentifyRoll(choices, moves, {
					title:  game.i18n.localize("stonetop.artifact.seekInsight"),
					prompt: game.i18n.localize("stonetop.artifact.seekInsightStatPrompt"),
					quotes: await this._identifyGrantQuotes(choices, "Seek Insight"),
				})
				: { stat: SEEK_INSIGHT_STAT };
			if (!picked) return;                    // player closed the picker
			const prompted = await this._promptRollOptions({ shiftKey, title: "Seek Insight", offersFor: "Seek Insight" });
			if (!prompted) return;
			const bonuses = movePickBonusesFor(this.actor, "Seek Insight");
			const roll = await this._stonetopCharacter.onDirectStatRoll(picked.stat, {
				...prompted,
				targets:      [],   // about the artifact, never at whoever is still targeted on the map
				messageFlags: { [STONETOP_SCOPE]: { move: "Seek Insight", artifact: knowledge.id } },
				// A granted stat's card line, as the Know Things picker passes it (none on Seek Insight today).
				..._pickedStatNotes(choices, picked.stat),
				moveName:        "Seek Insight",
				// With its tier ladder (`moveCardBody`), so the card marks the rung the dice landed on,
				// and what the roller brings to the list laid over it as StonetopItem.roll lays it.
				moveDescription: withMovePickBonuses(moveCardBody(owned?.system?.description
					?? `<p>When you <strong><em>study a situation or person, looking to the GM for insight</em></strong>, roll +WIS.</p>`,
				owned?.system?.moveResults ?? null), this.actor, "Seek Insight"),
				moveResults: buildMoveTierResults(seekInsightArtifactResults(bonuses)),
			});
			// A miss asks nothing, unless the roller asks one "even on a 6-" (Perceptive).
			if (classifyResult(Number(roll?.total) || 0).key === "failure" && !bonuses.some(b => b.missFloor)) return;
			await this._postMoveCard(
				game.i18n.format("stonetop.artifact.insightTitle", { name: knowledge.name }),
				`<ul>${seekInsightQuestionsFor(this.actor).map(q => `<li>${escHtml(q)}</li>`).join("")}</ul>`);
		}

		/** What a 6- leaves behind: the GM's written lead, or a nudge that p.431 wants one. */
		async _postArtifactLeadCard(knowledge) {
			const body = knowledge.lead
				? `<p>${escHtml(knowledge.lead)}</p>`
				: `<p><em>${escHtml(game.i18n.localize("stonetop.artifact.leadMissing"))}</em></p>`
					+ `<ul>${ARTIFACT_LEAD_SUGGESTIONS.map(s => `<li>${escHtml(s)}</li>`).join("")}</ul>`;
			await this._postMoveCard(
				game.i18n.format("stonetop.artifact.leadTitle", { name: knowledge.name }), body);
		}

		/**
		 * The GM's control. Two jobs in one window, because they're the same decision seen from
		 * either end: how much of this artifact the player may read, and what there is to read.
		 *
		 * The state select is p.430's ladder run by hand — "Once a PC figures an artifact out,
		 * give the player its tags, write-up, and any custom moves" is a thing the GM does at the
		 * table as often as a roll settles it, and hiding a thing in the first place has no roll
		 * at all. The three text fields are the artifact's own copy of p.430-431: the hint that
		 * stands in for its tags, the write-up a 10+ hands over, and the lead a miss leaves.
		 *
		 * The rungs are a SELECT rather than one button each: four states plus a cancel is five
		 * buttons crammed into one dialog row, and the choice reads better as "how much may they
		 * read?" answered once than as five verbs to pick between.
		 *
		 * The body is a TEMPLATE (templates/dialogs/artifact-gm.hbs), like every other GM editor in
		 * the system. It was thirty-odd lines of HTML built here with a local string helper, which
		 * is how the one value that isn't escaped came to be un-escaped by accident rather than on
		 * purpose: in a template escaping is the default, and the single raw field says why.
		 */
		async _onArtifactGmControl(ownedId) {
			if (!game.user.isGM || !ownedId) return;
			const knowledge = this._stonetopCharacter.artifactKnowledge(ownedId);
			if (!knowledge) return;
			const loc = key => game.i18n.localize(`stonetop.artifact.${key}`);
			const content = await renderTemplate(ARTIFACT_GM_TEMPLATE, {
				note:   knowledge.note,
				states: ARTIFACT_GM_STATES.map(state => ({
					value:    state,
					labelKey: `stonetop.artifact.state.${state || "none"}`,
					selected: state === knowledge.state,
				})),
				// The write-up opens in a live editor, so it is handed BOTH forms: the raw HTML
				// the element edits, and the enriched copy it paints until the custom element
				// upgrades. Every other field is a one-line string and needs neither.
				fields: await Promise.all(ARTIFACT_GM_FIELDS.map(async field => ({
					...field,
					value:    knowledge[field.key],
					enriched: field.rich ? await enrichHTML(knowledge[field.key] ?? "") : "",
				}))),
			});

			// Every declared DialogV1 button closes the window, so the fields have to be
			// harvested by the Save button rather than written as they're edited. Read off the
			// same table the template was built from, so a fourth field is one entry, not three.
			//
			// The write-up needs no special case here even though it is a <prose-mirror> rather
			// than a textarea: the element is form-associated and answers `.value` with the
			// SERIALIZED LIVE DOCUMENT while its editor is active (elements/prosemirror-editor.mjs
			// _getValue), and DialogV1 runs a button callback while the content is still in the
			// DOM. So the same one-line read gets what the GM has typed, unsaved keystrokes and
			// all, with no dependency on the editor firing its own change first.
			const save = async html => {
				const root = html?.[0] ?? html;
				const read = name => root?.querySelector?.(`[name="${name}"]`)?.value ?? "";
				await this._stonetopCharacter.updateArtifactKnowledge(ownedId, {
					state: read("state"),
					...Object.fromEntries(ARTIFACT_GM_FIELDS.map(f => [f.key, read(f.key)])),
				});
				this.render(false);
			};
			new Dialog({
				title:   `${loc("gmTitle")}: ${knowledge.name}`,
				content,
				buttons: {
					save:   { label: loc("saveOnly"), callback: save },
					cancel: { label: "Cancel" },
				},
				default: "save",
				render:  bringDialogToFront,
			}, { width: 560, height: 620, classes: ["dialog", "stonetop", "stonetop-artifact-dialog"], resizable: true }).render(true);
		}

		/**
		 * Use an Invocation (the tap on its title). Every Lightbearer starts with Invoke the Sun
		 * God, so using one is a MOVE — imbue your holy light with Helior's power, roll +WIS,
		 * take a consequence — and not just a card. The window asks the two questions the rules
		 * put before the roll, together:
		 *
		 *  • roll +WIS or not (some tables narrate an Invocation without a roll, and the "just
		 *    show it" path is also how anyone reads the text out to the table)
		 *  • empower it or not, for a Lightbearer who has Empowered Invocations
		 *
		 * The empowered effect is left OFF the card unless it was bought: it isn't part of what
		 * the Invocation does, it's what it does IF you pay an extra consequence for it, and
		 * printed alongside the normal effect it just muddies what actually happened.
		 *
		 * It is also where the ongoing Invocation is picked up and put down. That happens on the
		 * AFFIRMATIVE button only — "Invoke the Sun God" / "Use it" is the player saying they use
		 * this, where "Just show it" is reading the text out to the table, and reading an
		 * Invocation aloud must not silently drop the one they are holding.
		 *
		 * When there is nothing to ask, the window is skipped and the use is simply taken as read.
		 * The bookkeeping is NOT skipped with it: owning Invoke the Sun God is what earns the roll,
		 * not what makes an Invocation take hold, so a character who has Invocations without that
		 * move (a cross-playbook pick through Versatile, a Lightbearer whose starting move was
		 * dropped) has to be tracked like any other — otherwise the header chip, the banner and the
		 * "you can't use another while one is ongoing" rule are dead for them forever.
		 *
		 * `asTenPlus` is Wielder of the White Flame's "Invoke the Sun God right now as if you rolled a
		 * 10+" (_invokeAsTenPlus): the same window and bookkeeping, and in place of the roll a card of
		 * Invoke's consequences to choose 1 from. Answers null then unless it was invoked, so the
		 * Wielder card's button is given back for a "Just show it".
		 */
		async _postInvocationCard(name, description, { shiftKey = false, known = true, slug = "", ongoing = false, asTenPlus = false } = {}) {
			const { base, empowered } = splitEmpoweredEffect(description);
			// `known` first: an Invocation this character hasn't learned can be read but not
			// invoked, so neither question is worth asking about one. rollMoveById also bails
			// silently when the sheet isn't editable, so an observer must never be offered a
			// roll button that would do nothing.
			// Rules ask whether the move is LEARNED: an un-learned Invoke the Sun God or Empowered
			// Invocations is kept on the sheet switched off, and must not go on offering its roll.
			const canInvoke  = known && this.isEditable && ownsLearnedMoveNamed(this.actor, INVOKE_THE_SUN_GOD);
			const canEmpower = known && !!empowered && ownsLearnedMoveNamed(this.actor, EMPOWERED_INVOCATIONS);
			// Whether this tap is a USE at all, which is the narrower question the two gates above
			// answer for the roll and the empower checkbox. An un-learned Invocation is being read
			// out; a sheet nobody can write is being looked at; anything else is being used.
			const canUse = known && this.isEditable;
			// Burn Twice as Bright rides the Invoke roll, and needs another known Invocation to pair
			// with this one, and a debility (or the Auspicious Birth circle) to pay with.
			const partners = canInvoke && ownsLearnedMoveNamed(this.actor, BURN_TWICE_AS_BRIGHT)
				? this._burnTwicePartners(slug) : [];
			const prices = partners.length ? this._burnTwicePrices() : [];

			const model = this._stonetopCharacter;
			// Nothing to decide — no window, and the affirmative is assumed, because a tap with no
			// question attached to it is still the player saying they use this.
			let answer = { roll: false, used: canUse, empower: false, burnTwice: null };
			if (canInvoke || canEmpower) {
				answer = await this._promptInvokeInvocation({
					name, empoweredHtml: empowered, canInvoke, canEmpower, partners, prices, asTenPlus,
					lit:    model.holyLight,
					// What it ends or takes hold of, for what is ticked in the window: re-read as the
					// Empower box and Burn Twice's partner change, since both change the answer.
					noticeFor: ({ empower = false, partner = null } = {}) => invokeWindowNotice({
						current: model.invocationState, used: { slug, ongoing }, empower, partner, options: this._invocationOptions }),
					// "You must bask in sunlight ... before using that Invocation again": said, never enforced.
					sunNotice: slug && (model.invocationsNeedingSun ?? []).includes(slug) ? this._invocationLabel(slug) : "",
				});
				if (answer === null) return null;   // dismissed — the Invocation isn't used at all
			}
			const partner = answer.burnTwice ? partners.find(p => p.slug === answer.burnTwice.slug) ?? null : null;
			// Empowered, as the window answered: an empowered Cleansing Light is ongoing
			// (ongoing-invocation.js#usesOngoing reads `empowered` for that), and an empowered
			// Dancing Light carries another Invocation.
			const used = { slug, ongoing, empowered: !!answer.empower,
				...(partner ? { also: { slug: partner.slug, ongoing: !!partner.ongoing } } : {}) };

			// What using it does to the Invocations already running. Worked out BEFORE the card is
			// built, because what it displaces is named on that card: the ending belongs in the
			// same post as the thing that caused it, not in a second card the table has to pair up
			// with the first.
			const use = answer.used ? resolveInvocationUse({ current: model.invocationState, used }) : null;
			const lead = (use?.ended ?? []).map(s =>
				`<p class="stonetop-chat-invocation-ended"><em>${escHtml(this._invocationLabel(s))} ends.</em></p>`).join("");

			// The price of Burn Twice as Bright, paid before the dice: "you may mark a debility to use
			// 2 Invocations at once. Roll once". Marked first, so a debility on the roll's own stat
			// counts against it, as the book's order has it. Named on the card.
			const paid = partner ? await this._payBurnTwicePrice(answer.burnTwice.price) : "";

			// Card first, roll second: the card is the statement and the roll is how it goes.
			// It also means a cancelled roll prompt (which fires INSIDE rollMoveById) leaves
			// the Invocation posted rather than losing everything.
			const title = (partner ? `${name} + ${partner.label}` : name) + (answer.empower ? " (Empowered)" : "");
			let body = lead;
			if (partner) {
				body += `<p class="stonetop-chat-burn-twice"><i class="fas fa-fire" aria-hidden="true"></i> `
					+ `<em>${escHtml(game.i18n.localize("stonetop.invocations.burnTwiceCard"))}</em>`
					+ (paid ? ` ${escHtml(paid)}` : "") + `</p>`;
				body += `<h4 class="stonetop-chat-invocation-heading">${escHtml(name)}</h4>`;
			}
			body += answer.empower ? base + empoweredNoteHtml(answer.empoweredConsequence) + empowered : base;
			if (partner) {
				const split = splitEmpoweredEffect(partner.description);
				body += `<h4 class="stonetop-chat-invocation-heading">${escHtml(partner.label)}</h4>`
					+ split.base + (answer.empower && split.empowered ? split.empowered : "");
			}
			const card = await this._postMoveCard(title, body);
			// Written before the roll, deliberately. A 6- is the GM's to narrate — it may or may not
			// mean the Invocation failed to take hold — so the sheet records what the player did and
			// leaves "it didn't work" to one click on End it, rather than guessing from a die.
			if (use?.changed) await model.setInvocationState(use.state);
			// Used again: whatever sun it was waiting on is behind it (the window said so first).
			const invocations = [slug, partner?.slug].map(readOngoing).filter(Boolean);
			const basked = answer.used && invocations.length ? await model.clearNeedsSun?.(invocations) : [];
			// The empower and Burn Twice choices reach the roll card, whose consequence caps they
			// change (move-pick-bonuses.js), and so does which Invocation(s) it is for, which the
			// card's consequences act on (invoke-consequences.js). ALWAYS handed over, even naming
			// nothing: a roll that carries a pick context is one whose Invocation was already chosen,
			// and the roll ladder asks "Which Invocation?" of any Invoke the Sun God roll that arrives
			// without one (_invokeWhichInvocation). This one must not be asked again.
			// Empowered's extra consequence, chosen in the window, goes with them: the card takes it on
			// every result, and for both of a Burn Twice pair.
			const pickContext = { empowered: !!answer.empower,
				...(answer.empower && answer.empoweredConsequence ? { empoweredConsequence: answer.empoweredConsequence } : {}),
				burnTwice: !!partner, ...(invocations.length ? { invocations } : {}) };
			if (answer.roll && asTenPlus) await this._postInvokeTenPlus(pickContext);
			else if (answer.roll) await this.rollMoveByName(INVOKE_THE_SUN_GOD, { shiftKey, pickContext });
			// The banner, the header chip and the card's badge are all read at render time, so the
			// flag write above shows up only once the sheet repaints. Left until AFTER the roll —
			// re-rendering mid-roll would pull the roll prompt out from under it — and guarded
			// on the sheet still being open, since the roll is an await and it may have been closed.
			if ((use?.changed || partner || basked?.length) && this.rendered) this.render(false);
			return asTenPlus && !answer.roll ? null : card;
		}

		/**
		 * Wielder of the White Flame's 10+: "you may Invoke the Sun God right now as if you rolled a
		 * 10+" (the button on its roll card, invoke-consequences.js#wireWielderInvoke). Asks which
		 * known Invocation (straight on when there is one), then the ordinary invoke path with no
		 * roll. Answers the posted card, or null when nothing was invoked.
		 */
		async _invokeAsTenPlus() {
			const choices = await this._knownInvocationChoices();
			if (!choices.length) {
				ui.notifications?.warn?.(game.i18n.localize("stonetop.invocations.wielderNoneKnown"));
				return null;
			}
			const chosen = await this._pickKnownInvocation(choices, {
				title: game.i18n.localize("stonetop.invocations.tenPlusTitle"),
				prompt: game.i18n.localize("stonetop.invocations.wielderPick"),
			});
			if (!chosen) return null;
			return this._postInvocationCard(chosen.label, chosen.description ?? "",
				{ known: true, slug: chosen.slug, ongoing: !!chosen.ongoing, asTenPlus: true });
		}

		/**
		 * An Invoke the Sun God roll that names no Invocation (the Moves tab, a hotbar macro, the fight
		 * ring: every roll that walks _resolveMoveRollPrompts without a pick context). The move is
		 * "choose an Invocation you know and roll +WIS", so it asks which (straight on when one is
		 * known) and then goes exactly the way a tap on that Invocation's title goes, window and all
		 * (_postInvocationCard): Empower, Burn Twice, what it ends, and a roll card that names it, so
		 * its snuffing and its sun have an Invocation to act on.
		 *
		 * Answers true when it took the roll over (closing the picker included: nothing is rolled),
		 * false to let the plain roll go ahead: a character who knows no Invocations, or whose Invoke
		 * the Sun God is switched off, rolls it as before, and the card says to settle it at the table.
		 * Works on a sheet that has never been drawn (the hotbar's), reading the list off the playbook.
		 */
		async _invokeWhichInvocation({ shiftKey = false } = {}) {
			if (!ownsLearnedMoveNamed(this.actor, INVOKE_THE_SUN_GOD)) return false;
			const choices = await this._knownInvocationChoices();
			if (!choices.length) return false;
			const chosen = await this._pickKnownInvocation(choices, {
				title: game.i18n.localize("stonetop.invocations.whichTitle"),
				prompt: game.i18n.localize("stonetop.invocations.whichPrompt"),
			});
			if (chosen) {
				await this._postInvocationCard(chosen.label, chosen.description ?? "",
					{ shiftKey, known: true, slug: chosen.slug, ongoing: !!chosen.ongoing });
			}
			return true;
		}

		/** The Invocations this character KNOWS, as the playbook's options, in its order. */
		async _knownInvocationChoices() {
			const source = await this._stonetopCharacter.invocationSource?.();
			const options = source?.options ?? [];
			// Named from the playbook even on a sheet that has never been drawn.
			if (!this._invocationOptions?.length) this._invocationOptions = options;
			const known = new Set(this.actor.getFlag(STONETOP_SCOPE, "invocations.selected") ?? []);
			return options.filter(opt => opt?.slug && known.has(opt.slug));
		}

		/**
		 * Which of `choices` (known Invocations): the one, when there is only one, else asked, one
		 * button each, an Invocation still waiting on the sun marked so. Null when the picker is closed.
		 */
		async _pickKnownInvocation(choices, { title, prompt }) {
			if (choices.length === 1) return choices[0];
			const sun = new Set(this._stonetopCharacter.invocationsNeedingSun ?? []);
			const slug = await askWithButtons({
				title,
				content: `<p>${escHtml(prompt)}</p>`,
				buttons: choices.map(opt => ({ key: opt.slug, icon: "fa-sun", value: opt.slug,
					label: sun.has(opt.slug) ? game.i18n.format("stonetop.invocations.partnerNeedsSun", { name: opt.label }) : opt.label })),
			});
			return choices.find(opt => opt.slug === slug) ?? null;
		}

		/** The "as if you rolled a 10+" card: Invoke the Sun God's consequences, choose 1, no roll. */
		_postInvokeTenPlus(pickContext = null) {
			const invoke = ownedLearnedMove(this.actor, INVOKE_THE_SUN_GOD) ?? ownedMove(this.actor, INVOKE_THE_SUN_GOD);
			return ChatMessage.create({
				content: moveChatCard(game.i18n.localize("stonetop.invocations.tenPlusTitle"),
					invokeTenPlusCardBody(invoke?.system?.description ?? "", this.actor, pickContext)),
				speaker: ChatMessage.getSpeaker({ actor: this.actor }),
				// Stamped like a rolled card, so the same consequence wiring acts on its ticks, and as the
				// 10+ it stands for, so what a rolled 7+ offers (the holy relics, an Invocation's own
				// button) is offered here without a roll to read it off. The Empowered consequence chosen
				// in the window too, which this card pays as a rolled one does.
				flags: { [STONETOP_SCOPE]: { move: INVOKE_THE_SUN_GOD, [TEN_PLUS_FLAG]: true, ...invokeCardFlags(pickContext) } },
			});
		}

		/** The other Invocations this character KNOWS, for Burn Twice as Bright's picker. */
		_burnTwicePartners(slug) {
			const known = new Set(this.actor.getFlag(STONETOP_SCOPE, "invocations.selected") ?? []);
			const sun = new Set(this._stonetopCharacter.invocationsNeedingSun ?? []);
			return (this._invocationOptions ?? [])
				.filter(opt => opt?.slug && opt.slug !== slug && known.has(opt.slug))
				.map(opt => ({ slug: opt.slug, label: opt.label, ongoing: !!opt.ongoing, description: opt.description ?? "",
					needsSun: sun.has(opt.slug) }));
		}

		/** What Burn Twice as Bright can be paid with (invoke-consequences.js#debilityPayments). */
		_burnTwicePrices() {
			return debilityPayments(this.actor).map(p => ({ value: p.key, label: p.circle
				? game.i18n.localize("stonetop.invocations.burnTwiceCircle")
				: game.i18n.format("stonetop.invocations.burnTwiceDebility", { debility: p.name }) }));
		}

		/** Pay Burn Twice as Bright's price; answers the card's line saying what was marked, or "". */
		async _payBurnTwicePrice(price) {
			const paid = await payDebility(this.actor, price, BURN_TWICE_AS_BRIGHT);
			if (!paid) return "";
			return paid.circle
				? game.i18n.localize("stonetop.invocations.burnTwicePaidCircle")
				: game.i18n.format("stonetop.invocations.burnTwicePaidDebility", { debility: paid.name });
		}

		/**
		 * The Invocation window. Resolves {roll, used, empower, empoweredConsequence, burnTwice}, or
		 * null if it was dismissed: the choices are made BEFORE the roll, so backing out means the
		 * Invocation was never used and nothing is posted. `empoweredConsequence` is the printed bullet
		 * Empowered Invocations chose ("choose an extra consequence before you roll"), or null.
		 * `burnTwice` is `{slug, price}` (the second Invocation and what pays for it) or null.
		 *
		 * TWO FIXED BUTTONS, always the same two. Empowering is a modifier of invoking, not a
		 * third alternative, so it rides a checkbox: this window now opens on every single
		 * Invocation use, and a button set that grows at 6th level would break the muscle memory
		 * of every use before it. It also folds what would otherwise be two sequential dialogs
		 * into one. Burn Twice as Bright is a checkbox for the same reason.
		 *
		 * `noticeFor({empower, partner})` answers the ongoing-Invocation notice for what is ticked
		 * (ongoing-invocation.js#invokeWindowNotice), and is asked again whenever those controls
		 * change.
		 */
		_promptInvokeInvocation({ name, empoweredHtml, canInvoke, canEmpower, lit, noticeFor = null, partners = [], prices = [], asTenPlus = false, sunNotice = "" }) {
			return new Promise(resolve => {
				let answer = null;
				const value = (html, field) => html.find(`[name="${field}"]`)[0]?.value ?? "";
				const read = (html, roll, used) => {
					const burn = roll && partners.length && prices.length && !!html.find('[name="burnTwice"]')[0]?.checked;
					const slug = burn ? value(html, "burnTwicePartner") : "";
					const price = burn ? value(html, "burnTwicePrice") : "";
					const empower = !!html.find('[name="empower"]')[0]?.checked;
					// The extra consequence Empowered Invocations chooses "before you roll", as its printed
					// bullet: it rides the roll to its card (move-pick-bonuses.js, invoke-consequences.js).
					const kind = empower && roll ? html.find('[name="empowerConsequence"]:checked')[0]?.value ?? "" : "";
					return {
						roll,
						used,
						empower,
						empoweredConsequence: consequenceBullet(kind),
						burnTwice: slug && price && partners.some(p => p.slug === slug) && prices.some(p => p.value === price)
							? { slug, price } : null,
					};
				};
				// Glorious Servant: "on a 10+, you need not choose a consequence; on a 7-9, you choose a
				// consequence but the GM does not". The lead says the counts this Lightbearer really owes.
				const servant = ownsLearnedMoveNamed(this.actor, GLORIOUS_SERVANT);
				let content = "";
				if (canInvoke && asTenPlus) {
					// Wielder of the White Flame's 10+: no roll, the 10+'s one consequence.
					content += `<p>${game.i18n.localize(servant ? "stonetop.invocations.tenPlusWindowServant" : "stonetop.invocations.tenPlusWindow")}</p>`;
				} else if (canInvoke) {
					content += `<p>${game.i18n.localize(servant ? "stonetop.invocations.invokeLeadServant" : "stonetop.invocations.invokeLead")}</p>`;
				}
				if (canInvoke) {
					// Not a block: whether a light is at hand is the table's call, and the sheet's
					// candle is only ever as current as someone kept it. Say it and move on.
					if (!lit) content += `<p class="stonetop-invoke-nolight">`
						+ `<i class="fas fa-triangle-exclamation" aria-hidden="true"></i> `
						+ `No holy light is lit on this sheet: consecrate a flame, or check with your GM.</p>`;
				}
				// What this does to the Invocation already running — OUTSIDE the canInvoke block,
				// because the affirmative button takes hold of the Invocation either way and the
				// window must never change that state without having said so. Also not a block:
				// ending one Invocation to use another is a legal, ordinary thing to do, it just
				// has to be a decision rather than a discovery.
				// In a holder of its own, because it is LIVE: ticking Empower (an empowered Cleansing
				// Light is ongoing) or pairing a Burn Twice partner changes what ends, so the render
				// hook below re-reads it from the window and swaps the line in place.
				const noticeLine = n => {
					const kind = n?.kind === "through" && n.ending ? "throughReplace" : n?.kind;
					const key  = n && INVOCATION_NOTICE_KEYS[kind];
					const line = key ? game.i18n.format(key, { name: escHtml(n.ending) }) : "";
					return line ? `<p class="stonetop-invoke-ongoing${["start", "startPair", "startOne", "through"].includes(kind) ? "" : " is-ending"}">`
						+ `<i class="fas fa-sun" aria-hidden="true"></i> ${line}</p>` : "";
				};
				// What the window's controls say right now, as noticeFor takes it.
				const ticked = html => {
					const burn = partners.length && prices.length && !!html.find('[name="burnTwice"]')[0]?.checked;
					const partner = burn ? partners.find(p => p.slug === value(html, "burnTwicePartner")) ?? null : null;
					return { empower: !!html.find('[name="empower"]')[0]?.checked, partner };
				};
				content += `<div class="stonetop-invoke-notice">${noticeLine(noticeFor?.())}</div>`;
				// The Invoke consequence "You must bask in sunlight for an hour or so before using that
				// Invocation again", still standing. A reminder, not a block: the table knows whether
				// they basked, and using it clears the cue.
				if (sunNotice) content += `<p class="stonetop-invoke-needs-sun">`
					+ `<i class="fas fa-cloud-sun" aria-hidden="true"></i> `
					+ `${game.i18n.format("stonetop.invocations.noticeNeedsSun", { name: escHtml(sunNotice) })}</p>`;
				if (canEmpower) {
					const loc = key => escHtml(game.i18n.localize(key));
					content += `<label class="stonetop-invoke-empower"><input type="checkbox" class="stonetop-check stonetop-invoke-check" name="empower"> `
						+ `<span>${loc("stonetop.invocations.empowerLabel")}</span></label>`
						+ `<div class="stonetop-empower-effect">${empoweredHtml}</div>`;
					// Which one, asked here because the move asks it here: only a roll pays it, so only
					// a window that rolls asks. The first is ticked, so an empowered roll always names one.
					if (canInvoke) {
						content += `<fieldset class="stonetop-empower-consequences" hidden>`
							+ `<legend>${loc("stonetop.invocations.empowerWhich")}</legend>`
							+ INVOKE_CONSEQUENCE_BULLETS.map((b, i) => `<label class="stonetop-empower-consequence">`
								+ `<input type="radio" name="empowerConsequence" value="${escHtml(b.kind)}"${i === 0 ? " checked" : ""}> `
								+ `<span>${escHtml(b.text)}</span></label>`).join("")
							+ `<p class="stonetop-empower-cost">${loc("stonetop.invocations.empowerCost")}`
							+ (partners.length ? ` ${loc("stonetop.invocations.empowerCostBoth")}` : "") + `</p>`
							+ `</fieldset>`;
					}
				}
				// Burn Twice as Bright: another known Invocation at once, one roll, and a debility (or
				// the Auspicious Birth circle) as the price. Offered but unusable when every debility is
				// already marked and there is no circle to mark instead: said, rather than hidden.
				if (canInvoke && partners.length) {
					const loc = key => escHtml(game.i18n.localize(key));
					const opts = list => list.map(o => `<option value="${escHtml(o.value)}">${escHtml(o.label)}</option>`).join("");
					content += `<label class="stonetop-invoke-burn-twice"><input type="checkbox" class="stonetop-check stonetop-invoke-check" name="burnTwice"${prices.length ? "" : " disabled"}> `
						+ `<span>${loc("stonetop.invocations.burnTwiceLabel")}</span></label>`;
					content += prices.length
						? `<div class="stonetop-burn-twice-fields">`
							+ `<label>${loc("stonetop.invocations.burnTwicePartner")} <select name="burnTwicePartner">`
							+ opts(partners.map(p => ({ value: p.slug,
								label: p.needsSun ? game.i18n.format("stonetop.invocations.partnerNeedsSun", { name: p.label }) : p.label }))) + `</select></label>`
							+ `<label>${loc("stonetop.invocations.burnTwicePrice")} <select name="burnTwicePrice">`
							+ opts(prices) + `</select></label></div>`
						: `<p class="stonetop-burn-twice-unpaid">${loc("stonetop.invocations.burnTwiceNoPrice")}</p>`;
				}
				new Dialog({
					title:   canInvoke ? `${name}: Invoke the Sun God${asTenPlus ? " as a 10+" : ""}?` : `${name}: Empower it?`,
					content,
					buttons: {
						// The affirmative key is declared first and is in the shared left-side list,
						// so it sits opposite "Just show it".
						roll: {
							icon:     '<i class="fas fa-sun" aria-hidden="true"></i>',
							label:    !canInvoke ? "Use it"
								: asTenPlus ? game.i18n.localize("stonetop.invocations.tenPlusButton") : "Invoke the Sun God (+WIS)",
							callback: html => { answer = read(html, canInvoke, true); },
						},
						no: {
							icon:     '<i class="fas fa-comment" aria-hidden="true"></i>',
							label:    "Just show it",
							// `used: false` is the load-bearing half of this button. Showing an
							// Invocation's text is not using it, so it must not take hold of a new one
							// or let go of the one already running.
							callback: html => { answer = read(html, false, false); },
						},
					},
					default: "roll",
					render:  html => {
						bringDialogToFront(html);
						// Re-derived from the whole window on any change, never patched per control, so
						// the line always says what the affirmative button would do as ticked. The
						// Empowered consequence's choices show while Empower is ticked.
						const refresh = () => {
							const which = html.find(".stonetop-empower-consequences")[0];
							if (which) which.hidden = !html.find('[name="empower"]')[0]?.checked;
							const holder = noticeFor ? html.find(".stonetop-invoke-notice")[0] : null;
							if (holder) holder.innerHTML = noticeLine(noticeFor(ticked(html)));
						};
						html.find('[name="empower"], [name="burnTwice"], [name="burnTwicePartner"]').on("change", refresh);
					},
					// Runs on every path out, button or ✕, so it is the one place that answers.
					// A promise resolved only from the button callbacks would hang on a dismiss.
					close:   () => resolve(answer),
				}, { width: 460, classes: this._pastDeathWindowClasses(["dialog", "stonetop", "stonetop-empower-dialog", "stonetop-invoke-dialog"]) }).render(true);
			});
		}

		// Materialize a playbook possession-follower (the Would-be Hero's dog, the
		// Ranger's Hounds, the Blessed's Mastiffs) as an editable follower card. Mirrors
		// the arcana "Add as follower" flow: build from the catalog and dedupe by
		// sourceUuid so it can't be added twice. Groups (Hounds/Mastiffs) land as a group, of the
		// headcount the player picks from the printed range ("Hounds, 2-3 followers"); a closed
		// ask adds the smaller.
		async _onAddPossessionFollower(slug) {
			if (!this.isEditable || !slug) return;
			const { possessionFollower, possessionFollowerSizeChoices } = await import("../../data/possession-followers.js");
			// The dog's retriever / herder pick lives on the possession, not the catalog.
			const picked = resolvedFlags(this.actor).possessions?.subChoices?.[slug] ?? [];
			const base = possessionFollower(slug, picked);
			if (!base) return;
			const existing = this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {};
			if (Object.values(existing).some(f => f?.sourceUuid === base.sourceUuid)) return;
			const sizes = possessionFollowerSizeChoices(slug);
			const kind  = String(base.typeLabel || base.name).toLowerCase();
			const size  = sizes.length ? await askWithButtons({
				title:   base.name,
				content: `<p>How many ${escHtml(kind)}?</p>`,
				buttons: sizes.map(n => ({ key: String(n), label: `${n} ${kind}`, icon: "fa-dog", value: n })),
			}) : null;
			const input = possessionFollower(slug, picked, { size });
			const id = foundry.utils.randomID(16);
			await this._renderAfterOwn(this.actor.update({
				[`flags.stonetop-pwd.customFollowers.${id}`]: { ...buildCustomFollower(input), order: this._nextFollowerOrder() },
			}));
		}

		// "Create your crew" (crewSetupOffer): the Crew insert's picks, for a character who has
		// learned Crew through another playbook's move, or a Marshal whose onboarding never reached
		// its crew step. Writes the same crew.* flags onboarding does. Resolves to whether it did.
		async _onCreateCrew() {
			if (!this.isEditable) return false;
			const playbookDoc = await this._stonetopCharacter.playbook();
			const crewDef = await this._stonetopCharacter.crewSource(playbookDoc);
			if (!crewDef) return false;
			const sf = resolvedFlags(this.actor);
			const { crewStats } = await this._stonetopCharacter.followerCardBonuses(playbookDoc, crewDef);
			const picks = await new CrewSetupDialog({
				crewDef,
				bgTag:    crewBackgroundTag(playbookDoc, crewDef, sf.background?.selected),
				tagBonus: crewStats?.tagBonus ?? 0,
				stored:   sf.crew ?? {},
			}).promise();
			if (!picks) return false;
			return this._savedSetup(crewSetupUpdate(picks));
		}

		// "Create your companion" (companionSetupOffer): the Animal Companion insert's picks, for a
		// character who has learned Animal Companion anywhere but onboarding (a level-up, the Moves tab,
		// a switch to Beast-Bonded, another playbook's move). Writes the same animalCompanion.* flags
		// onboarding does. Resolves to whether it did.
		async _onCreateCompanion() {
			if (!this.isEditable) return false;
			const playbookDoc = await this._stonetopCharacter.playbook();
			const companionDef = await this._stonetopCharacter.companionSource(playbookDoc);
			if (!companionDef) return false;
			const { companionBonuses } = await this._stonetopCharacter.followerCardBonuses(playbookDoc);
			const picks = await new CompanionSetupDialog({
				companionDef,
				traitBonus: companionBonuses?.traitPicks ?? 0,
				stored:     resolvedFlags(this.actor).animalCompanion ?? {},
			}).promise();
			if (!picks) return false;
			return this._savedSetup(companionSetupUpdate(picks));
		}

		/** Save a setup window's picks and repaint. Whether they were saved: a failure is reported, not thrown. */
		async _savedSetup(update) {
			let saved = false;
			await this._renderAfterOwn((async () => {
				await this.actor.update(update);
				saved = true;
			})());
			return saved;
		}

		// Beast-Bonded's "Lend it your strength" (companion-bond.js#lendStrength): lose 1d6 HP, the
		// companion regains as much up to its max. Only while the action is marked (the card's button).
		async _onLendStrength(ev) {
			if (!this.isEditable) return;
			const btn = ev?.currentTarget ?? null;
			if (btn) btn.disabled = true;
			try {
				await lendStrength(this.actor);
			} finally {
				if (btn) btn.disabled = false;
				this.render(false);
			}
		}

		// Open a blank homebrew arcanum (minor or major) in the editor as a draft. It's added
		// to this character only when the author clicks Save & Done (see _createAndAddArcanum).
		async _onArcanaCreate(major = false) {
			if (!this.isEditable || !canCreateArcana()) return;
			await this._createAndAddArcanum({ name: major ? "New Arcanum" : "New Minor Arcanum", major });
		}

		// Create a homebrew arcanum world Item (optionally pre-filled) and open its editor as a
		// DRAFT — it is NOT added to this character until the author clicks Save & Done in the
		// editor, at which point `attach` runs: adds it by slug, marks it identified (the author
		// made it — no mystery to solve), and re-renders so the arcana tab shows the finished
		// card (resolved via the world-item path of FoundryArcanaRepository). Closing the editor
		// without saving offers to discard the draft. Returns the created Item.
		async _createAndAddArcanum({ name, major = false, front } = {}) {
			const attach = async (item) => {
				const slug = item?.flags?.[ITEM_FLAG_SCOPE]?.slug;
				if (!slug) return;
				await this._stonetopCharacter.addArcanum(slug);
				await this._stonetopCharacter.identifyArcanum(slug);
				if (this.rendered) this.render(false);
			};
			return createArcanumItem({ name, major, front, onSave: attach });
		}

		/**
		 * Portraits already spoken for, as `{ src -> who wears it }`, for the People gallery's
		 * "already assigned" marking and its unused-only filter.
		 *
		 * Two rosters feed it. The steading's residents and neighbors are the bigger pool by
		 * far and the more useful answer — a follower is usually somebody the village already
		 * knows — and the other follower cards on this very sheet cover the near miss of
		 * handing two of a character's own people the same face.
		 *
		 * Reads the index `_buildFollowersData` stamps as it finalizes the cards, so the answer
		 * comes from the same place the cards themselves do — including `orderName`, whose
		 * fallback chain (name → label → placeholder → type) lives there and is not worth
		 * restating. Not scraped back off the rendered markup: a collapsed section, a renamed
		 * class or a lazily-drawn tab would silently empty the map and the "Unused" filter
		 * would quietly lie.
		 *
		 * `exclude` is the card being edited (`{ftype, slug}`, straight off its dataset): its
		 * own portrait is this follower's, not somebody else's.
		 *
		 * The steading is merged last so a face a named resident wears reads as theirs.
		 */
		_followerPortraitsInUse({ ftype, slug, own } = {}) {
			const used = {};
			for (const p of this._followerPortraits ?? []) {
				if (p.ftype === ftype && p.slug === (slug ?? "")) continue;
				used[p.img] ??= p.name || "another follower";
			}
			// Three scans, nearest first: this character's other followers, then every actor in
			// the world (which reaches player characters and any NPC, both of which can now pick
			// from this gallery on their own sheet), then the steading's roster last so a named
			// resident wins the label over the same person's bare actor entry. A follower
			// recruited from an NPC shares that NPC's portrait on purpose, and the gallery does
			// not read a person's own current face as taken from them.
			const all = { ...used, ...usedActorPortraits(), ...usedPersonPortraits(getStonetopSteadingActor()) };
			// `own` is the same "this one is already mine" the (ftype, slug) skip above expresses,
			// for a caller that cannot express it that way. A ROSTER member has no such pair, and
			// their face is claimed by the world scan (usedActorPortraits reaches it through
			// claimRosterPortraits) — so without this the gallery told a crew member the picture
			// they are wearing belongs to somebody else and dropped it out of "Unused".
			if (own) delete all[own];
			return all;
		}

		/**
		 * Give a follower a face: open the People of Stonetop gallery on their card's portrait
		 * and store the pick. `portrait` is the card's .stonetop-follower-portrait element,
		 * whose data-ftype / data-slug resolve the same per-follower flag namespace the card's
		 * other hand-edited fields write to — so a portrait is saved exactly like a note is,
		 * and every follower type works through this one path.
		 *
		 * "Use default" writes "" rather than deleting the key: an empty string is already the
		 * card's "no portrait" state (see _followerExtras), so clearing needs no `-=` dance and
		 * cannot leave a half-removed flag behind.
		 */
		/**
		 * Choose which square of a follower's portrait the 75px card circle shows.
		 *
		 * Stored beside the portrait as a rect rather than cut to a file, which is what lets a
		 * PLAYER do this on their own follower: cutting a file needs FILES_UPLOAD, and most
		 * worlds do not grant it. See module/utils/portrait-frame.js.
		 */
		/**
		 * Enlarge a follower's portrait, the way tapping any other face in the system does.
		 *
		 * Opens the WHOLE illustration when the stored path is a People-of-Stonetop square, for
		 * the same reason the NPC header and the hover preview do: the square is a small face cut
		 * out of a standing figure, so popping it out would answer "show me this bigger" with a
		 * picture smaller than the one just tapped.
		 *
		 * The window carries the same two controls a sheet's own portrait window does — "Edit
		 * Photo", which opens the People of Stonetop gallery, and "Frame Face" — so a follower's
		 * face can be changed or re-framed while READING the card, without first opening its
		 * pencil. That is the whole reason a tap here enlarges rather than picks: the picker is
		 * one control away, so making the common intent (see it) the default costs nothing.
		 */
		_onFollowerPortraitView(portrait) {
			if (!portrait) return;
			const imgEl = portrait.querySelector(".stonetop-follower-portrait-img");
			const stored = imgEl?.getAttribute("src");
			if (!stored) return;
			// The popup is portaled to <body> and would otherwise hang over the popout.
			removeAvatarPreview();
			const name = imgEl.dataset.name || "Follower";
			const popout = imagePopout({ src: displayPortraitSrc(stored), title: name });
			if (!popout) return;
			popout.render(true);

			this._hangFollowerPortraitControls(popout, portrait, name);
		}

		/**
		 * The two controls a follower's portrait window carries, hung as a unit so a window that
		 * had to re-render — which builds a fresh header and drops what was on the old one — can
		 * have them put back with one call.
		 *
		 * `card` is the .stonetop-follower-portrait element the window was opened from; it is only
		 * read for the (ftype, slug) pair, since the live element is re-looked-up per click.
		 */
		_hangFollowerPortraitControls(popout, card, name) {
			if (!popout || !card) return;
			const { ftype, slug } = card.dataset;
			// The element is re-looked-up per click rather than captured: picking a new face
			// re-renders the sheet under this window, and the one in the closure is by then a
			// detached copy still carrying the OLD portrait — so a second Edit Photo would open
			// the gallery with the previous face marked as the one in use. The captured element
			// remains the fallback for when the sheet itself has been closed behind the window;
			// its ftype/slug are all the picker needs to write.
			const liveCard = () => this._followerPortraitEl(ftype, slug) ?? card;

			// The same "Edit Photo" the sheet headers and the steading roster put on a photo,
			// opening the same gallery, so the control means one thing wherever it is met.
			//
			// A follower's face is a flag on this character rather than a document's own `img`, so
			// there is no updateActor/img change for the window to follow (what
			// bindImagePopoutToActor gives a sheet header's). It is pointed at the new picture from
			// the pick itself, and re-hung when that patch had to fall back to a re-render. A
			// CLEARED portrait leaves nothing to show, so the window closes rather than sit there
			// displaying a face nobody wears any more.
			if (this.isEditable) {
				addPopoutHeaderControl(popout, {
					key: "stonetop-edit-follower-photo",
					icon: "fa-camera",
					label: localize("stonetop.portraitPicker.popout"),
					onClick: () => this._onFollowerPortraitPick(liveCard(), {
						onPicked: (src) => {
							if (!pointImagePopoutAt(popout, displayPortraitSrc(src))) {
								this._hangFollowerPortraitControls(popout, card, name);
							}
						},
						onCleared: () => popout.close(),
					}),
				});
			}
			// Tokenizer, for the TOKEN — the same control the sheet headers' window carries, on
			// the same terms as this card's own Tokenizer pip. TWO handles rather than one,
			// because a follower's two portraits are genuinely two things: the face on the card
			// is a flag on this character (what the framer edits), while the token is made for
			// the Actor they were placed on the map as. addTokenizerControl reads only these two
			// fields and gates itself on both. Registered BEFORE the framing control so it lands
			// to its left, matching the order of the pips.
			addTokenizerControl(popout, {
				canWrite: this.isEditable,
				actor: this._followerLinkedActor(ftype, slug),
			});
			// Which square of this portrait the small round surfaces show. The handle answers both
			// "is there anything to frame" and "may this viewer write it", so the control gates
			// itself; a follower type with no flag namespace yields none and gets nothing.
			const base = _followerDetailBase(ftype, slug);
			const handle = base ? followerFrameHandle(this.actor, base, { editable: this.isEditable }) : null;
			addPortraitFrameControl(popout, handle, {
				name,
				// A frame write touches neither `img` nor anything the sheet watches, so nothing
				// re-renders on its own.
				onSaved: () => this.render(false),
			});
		}

		/**
		 * The Actor a follower card has already become, if any — what its Tokenizer pip and the
		 * matching control on its portrait window both act on. Reads the card's stored link out
		 * of the flags rather than the DOM, so it is right after a re-render and after a drop
		 * that wrote the link while the sheet was open.
		 */
		_followerLinkedActor(ftype, slug) {
			const base = _followerDetailBase(ftype, slug);
			if (!base) return null;
			const detail = foundry.utils.getProperty(resolvedFlags(this.actor), base) ?? {};
			return followerActorFromLink(detail);
		}

		/**
		 * Open Tokenizer on the Actor this follower already is. Never creates one — the pip is
		 * rendered only where that Actor exists (see withSectionEdits), so a missing one here is
		 * a card whose link went stale (the actor deleted) rather than a case to make it up.
		 */
		_onFollowerTokenize(portrait) {
			if (!this.isEditable || !portrait) return;
			const actor = this._followerLinkedActor(portrait.dataset.ftype, portrait.dataset.slug);
			if (!actor) {
				ui.notifications?.warn?.(localize("stonetop.portraitFrame.noTokenizeTarget"));
				return;
			}
			openTokenizer(actor);
		}

		/**
		 * The live element for a follower card's portrait, by the same (ftype, slug) pair every
		 * other follower handler resolves its flag paths through. Null once the sheet is closed.
		 */
		_followerPortraitEl(ftype, slug) {
			const root = this.element?.[0] ?? this.element;
			if (!root?.querySelector || !ftype) return null;
			const esc = globalThis.CSS?.escape ?? (s => s);
			return root.querySelector(`.stonetop-follower-portrait[data-ftype="${esc(ftype)}"][data-slug="${esc(slug ?? "")}"]`);
		}

		_onFollowerPortraitFrame(portrait) {
			if (!this.isEditable || !portrait) return;
			const base = _followerDetailBase(portrait.dataset.ftype, portrait.dataset.slug);
			if (!base) {
				console.warn("stonetop | no follower flag namespace for", portrait.dataset.ftype, portrait.dataset.slug);
				return;
			}
			// No early return on a null handle: openPortraitFrameEditor reports why it cannot
			// open, which is the difference between a diagnosable message and a dead button.
			const handle = followerFrameHandle(this.actor, base, { editable: this.isEditable });
			// The same title the framer carries everywhere else (addPortraitFrameControl builds
			// it for the window control this card's portrait ALSO offers), so the two routes to
			// framing one follower cannot come to disagree about what the window is called.
			const name = portrait.querySelector(".stonetop-follower-portrait-img")?.dataset.name || "Follower";
			openPortraitFrameEditor({
				handle,
				img: handle?.img,
				title: format("stonetop.portraitFrame.title", { name }),
				// A frame write touches neither `img` nor anything the sheet watches, so nothing
				// re-renders on its own.
				onSaved: () => this.render(false)
			});
		}

		/**
		 * `onPicked` / `onCleared` are for a caller with something of its own to keep in step —
		 * the portrait window this same face can be edited from, which sits open across the pick
		 * and would otherwise go on showing the picture that has just been replaced.
		 */
		_onFollowerPortraitPick(portrait, { onPicked, onCleared } = {}) {
			if (!this.isEditable || !portrait) return;
			const base = _followerDetailBase(portrait.dataset.ftype, portrait.dataset.slug);
			if (!base) return;
			// getAttribute, not `.src`: the DOM resolves that to an absolute URL, which would
			// match none of the gallery's relative tile paths, so the portrait already in use
			// would not read as selected.
			const current = portrait.querySelector(".stonetop-follower-portrait-img")?.getAttribute("src") ?? "";

			// The gallery opens over the sheet; a preview raised by the hover that led to the
			// click would be left floating on top of it with nothing to anchor to.
			removeAvatarPreview();
			// Picture and frame in ONE update, both ways — see followerPortraitPickUpdate and its
			// clear, which own where a card keeps its face and why the two move together.
			// The caller hears of it only once it is saved, so a failed write leaves its window alone.
			const save = (update, saved) => this._renderAfterOwn((async () => {
				await this.actor.update(update);
				saved?.();
			})());
			const apply = (src, { frame = null } = {}) =>
				save(followerPortraitPickUpdate(base, src, { frame }), () => onPicked?.(src ?? ""));
			openPeoplePortraitPicker({
				current,
				used: this._followerPortraitsInUse(portrait.dataset),
				onPick: apply,
				onClear: () => save(followerPortraitClearUpdate(base), onCleared),
				// A browsed file is exactly the case with no sensible default framing, so offer
				// the framer the moment one is chosen.
				onFrame: () => this._onFollowerPortraitFrame(portrait),
			});
		}

		/**
		 * Which roster member an avatar belongs to, straight off its dataset: the store `kind`, the
		 * custom follower's `slug` where there is one, and the row `index`. One reader, so the four
		 * handlers below cannot come to disagree about how a roster row names itself.
		 */
		_rosterAvatarRef(avatar) {
			const kind  = avatar?.dataset?.roster;
			const slug  = avatar?.dataset?.slug ?? "";
			const index = Number(avatar?.dataset?.index);
			if (!kind || !Number.isInteger(index) || index < 0) return null;
			// rosterPortraitListPath is the whitelist: an unknown kind, or a custom member with no
			// follower id, resolves to no store and so to no ref at all.
			return rosterPortraitListPath(kind, slug) ? { kind, slug, index } : null;
		}

		/**
		 * The anonymous rows of a group roster — the crew's unnamed tail, and every member of a
		 * custom group (which names none of its own).
		 *
		 * Both rosters are the same row: an index, a label, HP clamped against the shared max, and
		 * the avatar context that gives it a face. Built in one place so a field added to the row
		 * cannot land on one roster and be forgotten on the other.
		 *
		 * `labelFor` is the only real difference — the crew counts past its named members, a custom
		 * group counts from one. `dead` (a custom group's `memberDead`, parallel to `hp`) marks a
		 * member fallen at the group's two-member floor: the row greys with a "Fallen" badge.
		 */
		_anonRosterMembers(count, { hp = [], img = [], dead = [], hpMax, editing, labelFor }) {
			return Array.from({ length: count }, (_, i) => {
				const label = labelFor(i);
				return {
					index:     i,
					label,
					hpMax,
					hpCurrent: _clampHp(hp[i], hpMax),
					dead:      !!dead[i],
					...rosterAvatarContext(img[i], {
						name: label, canWrite: this.isEditable, rosterEditing: editing,
					}),
				};
			});
		}

		/** The name a roster row's avatar captions its windows with. */
		_rosterAvatarName(avatar) {
			return avatar?.querySelector?.(".stonetop-roster-avatar-img")?.dataset.name || "this member";
		}

		/**
		 * DOM adapter for the in-sheet click path. Everything below works from the `ref` alone —
		 * see _pickRosterPortrait for why.
		 */
		_onRosterAvatarPick(avatar) {
			const ref = this._rosterAvatarRef(avatar);
			if (ref) this._pickRosterPortrait(ref, this._rosterAvatarName(avatar));
		}

		/**
		 * Give a roster member a face: the same People of Stonetop gallery every other portrait in
		 * the system opens, writing to that member's own slot (see roster-portraits.js).
		 *
		 * Keyed on the REF — `{kind, slug, index}` — and never on an element, which is the whole
		 * reason this is split from the click handler above. The follower card's equivalent has to
		 * re-look-up its portrait element per click (a pick re-renders the sheet, leaving the
		 * captured node detached and still showing the old face) and then fall back to the stale
		 * node for when the sheet has been CLOSED behind the portrait window. A ref needs neither
		 * dance: it does not go stale, it survives the sheet closing, and the store read below is
		 * always current. Without this split, "Edit Photo" on a roster member's portrait window
		 * died silently the moment the sheet behind it was closed, while "Frame Face" beside it —
		 * which already worked from the ref — kept working.
		 *
		 * `onPicked` / `onCleared` are for a caller with something of its own to keep in step: that
		 * same window, which would otherwise go on showing the picture just replaced.
		 */
		_pickRosterPortrait(ref, name, { onPicked, onCleared } = {}) {
			if (!this.isEditable || !ref) return;
			// Asked of the STORE rather than read back off the image on screen: a member wearing
			// only the drawn placeholder has no stored path at all, and reading `src` would hand the
			// gallery a placeholder to mark as the face in use. (It is also why this needs none of
			// the follower card's getAttribute care — nothing here has been through the DOM's URL
			// resolution.)
			const current = readRosterPortrait(this.actor, ref.kind, ref.slug, ref.index).img;

			// The gallery opens over the sheet; a preview raised by the hover that led to the click
			// would be left floating on top of it with nothing to anchor to.
			removeAvatarPreview();
			openPeoplePortraitPicker({
				current,
				// The roster's own faces are in this scan (usedActorPortraits sweeps them through
				// claimRosterPortraits), so two crew members cannot be handed one face without the
				// gallery saying so — and `own` takes THIS member's back out again, since the same
				// sweep is what would otherwise report their current face as another person's.
				used: this._followerPortraitsInUse({ own: current }),
				// Both branches follow through only on a write that LANDED. The store refuses,
				// silently, a ref that has fallen off the end of its roster — the reachable case
				// being this very window, kept open across a crew shrinking beneath it (see
				// roster-portraits.js). Telling the window about a face that was never stored is
				// the one outcome worse than the refusal: it would show the new picture, and the
				// sheet behind it would still be showing the old one.
				onPick: async (src, { frame = null } = {}) => {
					// Picture and frame in the one array rewrite, for the reason the follower card
					// above spells out: the 26px disc crops to the frame, and a picture stored
					// without one falls back to a blind top slice. `undefined` is the store's own
					// delete signal, which is exactly what a browsed file (no square) should leave.
					if (!await writeRosterPortrait(this.actor, ref.kind, ref.slug, ref.index,
						{ img: src ?? "", portraitFrame: frame ?? undefined })) return;
					this.render(false);
					onPicked?.(src ?? "");
				},
				// Drops the frame with the picture, in one write, for the reason the follower card's
				// clear spells out: an orphan rect would otherwise sit there forever with nothing
				// left to ever clear it.
				onClear: async () => {
					if (!await clearRosterPortrait(this.actor, ref.kind, ref.slug, ref.index)) return;
					this.render(false);
					onCleared?.();
				},
				// A browsed file is exactly the case with no hand-cut square behind it, so offer the
				// framer the moment one is chosen. Carries the ref, not the element, so the chain
				// survives the same closed-sheet case the pick itself does.
				onFrame: () => this._frameRosterPortrait(ref, name),
			});
		}

		/** Which square of a roster member's portrait the small round avatar shows. Ref-keyed too. */
		_frameRosterPortrait(ref, name) {
			if (!this.isEditable || !ref) return;
			// No early return on a null handle: openPortraitFrameEditor reports why it cannot open,
			// which is the difference between a diagnosable message and a dead control.
			openPortraitFrameEditor({
				handle: rosterMemberFrameHandle(this.actor, ref, { editable: this.isEditable }),
				title:  format("stonetop.portraitFrame.title", { name }),
				// A frame write touches nothing the sheet watches, so nothing re-renders on its own.
				onSaved: () => this.render(false),
			});
		}

		/**
		 * Enlarge a roster member's portrait, the way tapping any other face in the system does —
		 * carrying the same "Edit Photo" and "Frame Face", so the face can be changed or re-framed
		 * while READING the roster, without first opening its pencil. That is the whole reason a tap
		 * here enlarges rather than picks.
		 */
		_onRosterAvatarView(avatar) {
			const ref = this._rosterAvatarRef(avatar);
			if (!ref) return;
			const stored = readRosterPortrait(this.actor, ref.kind, ref.slug, ref.index).img;
			if (!stored) return;
			// The popup is portaled to <body> and would otherwise hang over the popout.
			removeAvatarPreview();
			const name = this._rosterAvatarName(avatar);
			// displayPortraitSrc: a People-of-Stonetop square is a small face cut out of a standing
			// figure, so popping the square itself would answer "show me this bigger" with a picture
			// smaller than the one just tapped.
			const popout = imagePopout({ src: displayPortraitSrc(stored), title: name });
			if (!popout) return;
			popout.render(true);
			this._hangRosterAvatarControls(popout, ref, name);
		}

		/**
		 * The two controls a roster member's portrait window carries, hung as a unit so a window
		 * that had to re-render — which builds a fresh header and drops what was on the old one —
		 * can have them put back with one call. No Tokenizer, unlike a follower card's: a roster
		 * member is a row in a flag array and never an Actor, so there is nothing to token.
		 *
		 * BOTH controls are built from the `ref` and touch no DOM, so this window keeps working
		 * after the sheet behind it is closed — which is the normal way to look at a face
		 * unobstructed, and used to leave "Edit Photo" dead beside a live "Frame Face".
		 */
		_hangRosterAvatarControls(popout, ref, name) {
			if (!popout || !ref || !this.isEditable) return;
			addPopoutHeaderControl(popout, {
				key:   "stonetop-edit-roster-photo",
				icon:  "fa-camera",
				label: localize("stonetop.portraitPicker.popout"),
				onClick: () => this._pickRosterPortrait(ref, name, {
					onPicked: (src) => {
						if (!pointImagePopoutAt(popout, displayPortraitSrc(src))) {
							this._hangRosterAvatarControls(popout, ref, name);
						}
					},
					// A cleared portrait leaves nothing to show, so the window closes rather than
					// sit there displaying a face nobody wears any more.
					onCleared: () => popout.close(),
				}),
			});
			addPortraitFrameControl(popout, rosterMemberFrameHandle(this.actor, ref, { editable: this.isEditable }), {
				name,
				onSaved: () => this.render(false),
			});
		}

		// Persist a built custom follower, which core redraws this sheet for. Stored by applyCustomFollower
		// (CreateFollowerDialog.js), which a walkthrough a reload brought back calls too.
		// ⚠ NOT through _renderAfterOwn, which swallows a failed write: the window that built the follower
		// has to hear of it, or it closes on what was typed (dialogs/hand-over-follower.js).
		async _applyCustomFollower(data) {
			await applyCustomFollower(this.actor, data);
		}

		// Next creation-order stamp for a custom follower: one past the largest existing
		// `order`, so two followers added in the same millisecond still sort by insertion
		// (the clock alone can tie). serverNow() is the floor for the first follower.
		_nextFollowerOrder() {
			return nextFollowerOrder(this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {});
		}

		// Open the fate dialog for a follower row that has just gone to 0 HP. `follower` is
		// the HP row's own type (crew rows included, see follower-fate.js), `index` the roster
		// row for a crew member or a custom group's. Loyalty is read off the follower's own
		// track, the crew's shared one for a crew member, the group's for a group member.
		// `door`: opened from a Death's Door 6- card (_followerDoorDeath), Dead and the spare only; `onSettled`
		// hears whether a fate was chosen (true, once it is applied) or the window closed without one (false).
		// `gmDead`: the GM picked Dead (follower-fate-pick.js), so the door window is worded for that and closing it lets them die.
		_openFollowerFate({ follower, slug, index, name, stamp = null, door = false, gmDead = false, onSettled = null } = {}) {
			const loyalty = this._followerFateLoyalty(follower, slug);
			// Loyal to the End is the Ranger's animal-companion move (p.469 → p.143):
			// it replaces the standard fate choice, and only the companion gets it.
			const dialog = new FollowerFateDialog(this.actor, {
				name, loyalty, door, gmDead,
				isAnimalCompanion: follower === "animal-companion",
				isCrewMember:      isCrewMemberRow(follower),
				isGroupMember:     isCustomMemberRow(follower),
				sir:              sirPermissionOffer(this.actor, loyalty, { ftype: followerFateLoyaltyType(follower) }),
				// Closed with nothing chosen. From a Door card, that card gives its button back (onSettled); a fall's
				// own window is "not lethal / decide later" (p.469), said on a card that can open it again (FOE-5).
				onDismiss:        () => {
					if (onSettled) onSettled(false);
					else if (!door) postFollowerOutOfAction(this.actor, { follower, slug, index, name, stamp }).catch(err => console.error("Stonetop | saying a follower is out of the action failed", err));
				},
			}, async (action, { letGo = false } = {}) => {
				try {
					await this._resolveFollowerFate(action, { name, loyalty, follower, slug, index, stamp, letGo });
				} finally {
					onSettled?.(true);
				}
			});
			dialog.render(true);
			return dialog;
		}

		// The Loyalty a fate row's follower holds: their own track, the crew's for a crew member, the
		// group's for a group member.
		_followerFateLoyalty(follower, slug) {
			const type = followerFateLoyaltyType(follower);
			const loyaltyPath = followerLoyaltyPath(type, this._loyaltySlug(type, slug));
			return loyaltyPath ? Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, loyaltyPath)) || 0) : 0;
		}

		/**
		 * A follower's Death's Door 6-, from the card's "Mark dead" (follower-deaths-door.js): they "would die".
		 * With SIR, PERMISSION TO DIE, SIR learned that is the Marshal's move ("When one of your followers would
		 * die, you can spend 1 of their Loyalty to have them survive (out of the action, but alive). If you let
		 * them go, mark XP."), so the fate dialog opens on its Dead and its spare, let-go box pre-ticked, exactly
		 * as for any other fall; without it, Dead is written as before. Answers whether a fate was applied
		 * (false gives the card its button back).
		 */
		async _followerDoorDeath({ follower, slug = "", index = null, name = "", stamp = null, gmDead = false } = {}) {
			const loyalty = this._followerFateLoyalty(follower, slug);
			if (!sirPermissionOffer(this.actor, loyalty).letGo) {
				return (await this._resolveFollowerFate("dead", { name, loyalty, follower, slug, index, stamp })) !== false;
			}
			return new Promise(resolve => this._openFollowerFate({ follower, slug, index, name, stamp, door: true, gmDead, onSettled: resolve }));
		}

		// Apply the fate chosen for a follower that hit 0 HP (FollowerFateDialog).
		// "roll" is the Ranger's animal-companion move Loyal to the End (p.143): roll +0
		// (advantage if it holds Loyalty) and the result card carries the 10+/7-9/6-
		// outcome. "spare" is the Marshal's SIR, PERMISSION TO DIE, SIR: 1 Loyalty spent,
		// they stay at 0 HP (out of the action, which the fight already reads off 0 HP) but
		// alive. Every other follower's "action" posts a note recording the GM's call; Dead
		// also strikes a crew member (or a custom group's) off the roster, and marks the Marshal's XP when they
		// let them go (`letGo`, the dialog's pre-ticked box).
		async _resolveFollowerFate(action, { name, loyalty, follower, slug, index, stamp = null, letGo = false } = {}) {
			const plainWho = name || "Your follower";
			// A roster member is remembered by index, and a cut made since (another member struck off or named) moves
			// the rows after it (follower-roster-shifts.js, round-2 audit FOE-2): read the row back through those cuts.
			// Gone from the roster since: nothing is written about somebody else. Answers false then.
			if (stamp != null) {
				const now = resolveRosterRef(resolvedFlags(this.actor), { follower, slug, index, stamp });
				if (!now) {
					ui.notifications?.warn?.(game.i18n.format("stonetop.character.followers.fate.crewStale", { name: plainWho }));
					return false;
				}
				({ follower, index } = now);
			}
			const who = escHtml(plainWho);
			// The spare paid with Front Line Leader's Presence in the crew's Loyalty's place (follower-fate.js).
			if (action === "sparePresence") {
				if (!sirPermissionOffer(this.actor, 0, { ftype: followerFateLoyaltyType(follower) }).presence) {
					ui.notifications?.warn?.(game.i18n.localize("stonetop.character.followers.fate.sparePresenceNone"));
					return;
				}
				const step = await spendPresence(this.actor);
				if (!step) return;
				await this._postMoveCard(SIR_PERMISSION_TO_DIE,
					`<p>${game.i18n.format("stonetop.character.followers.fate.sparePresenceCard", { name: `<strong>${who}</strong>`, presence: step.to })}</p>`);
				this.render(false);
				return;
			}
			if (action === "spare") {
				if (!ownsLearnedMoveNamed(this.actor, SIR_PERMISSION_TO_DIE)) return;
				const type = followerFateLoyaltyType(follower);
				const path = followerLoyaltyPath(type, this._loyaltySlug(type, slug));
				// Decrement the LIVE track, not the count the dialog opened with.
				const live = path ? Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0) : 0;
				if (live <= 0) {
					ui.notifications?.warn?.(game.i18n.format("stonetop.character.followers.fate.spareNone", { name: plainWho }));
					return;
				}
				await this.actor.update({ [`flags.stonetop-pwd.${path}`]: live - 1 }, { stonetopMove: SIR_PERMISSION_TO_DIE });
				await this._postMoveCard(SIR_PERMISSION_TO_DIE,
					`<p>${game.i18n.format("stonetop.character.followers.fate.spareCard", { name: `<strong>${who}</strong>`, loyalty: live - 1 })}</p>`);
				this.render(false);
				return;
			}
			if (action === "roll") {
				await rollStat("", this.actor, {
					statValue:   0,
					moveName:    LOYAL_TO_THE_END,
					rollMode:    loyalty > 0 ? "adv" : "normal",
					// A 6- marks XP ("If they roll a 6-, the player marks XP"): the Death's Door no-XP house rule is for the PC's own dying, not the companion's.
					moveDescription: `<p>When your <strong><em>companion is at 0 HP</em></strong>, roll +0, with advantage if it holds Loyalty.</p>`,
					// Plain text, and the unescaped name: the card escapes these itself (and
					// persists them into a data-outcome-* attribute), so tags would print as
					// literal markup and a pre-escaped "&" would come out as "&amp;".
					moveResults: {
						success: { label: "10+", value: `${plainWho} will be fine once it regains any HP.` },
						partial: { label: "7–9", value: `${plainWho} survives but takes the "injured" tag.` },
						failure: { label: "6–", value: `${plainWho} is injured and will die soon unless someone saves it.` },
					},
					// The 7-9's and the 6-'s "injured" as a button, spent once (companion-bond.js).
					tierActions: loyalToTheEndTierActions(),
				});
				this.render(false);
				return;
			}
			let body;
			if (action === "deathsdoor") {
				// "Their PC's player rolls" (p.469): the card carries the +nothing roll (follower-deaths-door.js).
				body = followerDoorCardHtml(rosterRef(resolvedFlags(this.actor), { follower, slug, index, name: plainWho }), this.actor.name);
			} else if (action === "dying") {
				body = `<p><strong>${who}</strong> is dying: out of the action; they'll die or hit Death's Door soon if no one intervenes.</p>`;
			} else if (action === "dead") {
				body = `<p><strong>${who}</strong> is dead.</p>`;
				// Mark a single follower fallen so their card stays on the sheet as a record —
				// greyed out, "Fallen", taking no orders — rather than lingering as if nothing
				// happened: a custom follower on its record (with a Remove button), a companion,
				// initiate or beast on their card's details (follower-fate.js#followerDeadPath).
				// Reviving them (HP back above 0) clears the mark.
				const deadPath = followerDeadPath(follower, slug ?? "");
				if (deadPath) await this.actor.update({ [`flags.stonetop-pwd.${deadPath}`]: true });
				// A crew member is struck off the roster (follower-fate.js#crewMemberDeathUpdate).
				// Checked against the LIVE roster: a row healed or shifted since the dialog opened
				// is left alone rather than erasing whoever now sits at that index.
				if (isCrewMemberRow(follower)) {
					const crewNow = this.actor.getFlag(STONETOP_SCOPE, "crew");
					// Read before the update splices them out: a named member's Person stays, marked
					// Dead, so the relationship map and their sheet keep them (crew-people.js).
					const fallenRow = follower === "crew-individual" ? crewNow?.individuals?.[Number(index)] : null;
					const update = crewMemberDeathUpdate(crewNow, follower, index);
					if (update) {
						await this.actor.update(update);
						if (fallenRow) await markCrewPersonDead(fallenRow);
						body += `<p>${escHtml(game.i18n.localize("stonetop.character.followers.fate.crewDeadCard"))}</p>`;
					} else {
						ui.notifications?.warn?.(game.i18n.format("stonetop.character.followers.fate.crewStale", { name: plainWho }));
					}
				}
				// A custom group's member likewise (follower-fate.js#customMemberDeathUpdate), off the
				// live record; a group down to its last two keeps their slots, the dead one marked fallen.
				if (isCustomMemberRow(follower)) {
					const update = customMemberDeathUpdate(this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`), slug, index);
					if (update) {
						await this.actor.update(update);
						const card = customMemberStruckOff(update, slug) ? "groupDeadCard" : "groupFloorCard";
						body += `<p>${escHtml(game.i18n.localize(`stonetop.character.followers.fate.${card}`))}</p>`;
					} else {
						ui.notifications?.warn?.(game.i18n.format("stonetop.character.followers.fate.crewStale", { name: plainWho }));
					}
				}
				// Announced, for the timeline (timeline/timeline-watch.js puts it on the character's
				// thread). Here and not off a flag diff: the companion, an initiate and a beast keep no
				// stored record of dying at all, and this is the one moment that knows a death from a
				// dismissal. Before the let-go return below, which skips the card.
				Hooks.callAll("stonetop.followerDied", this.actor, { follower, slug, index, name: plainWho });
				// SIR, PERMISSION TO DIE, SIR: "If you let them go, mark XP." One card, death and receipt.
				if (letGo && ownsLearnedMoveNamed(this.actor, SIR_PERMISSION_TO_DIE)) {
					await postLetGoReceipt(this.actor, body);
					this.render(false);
					return;
				}
			} else {
				return;
			}
			await this._postMoveCard("Follower Down", body);
			this.render(false);
		}

		// The crew's headcount, for the Supplies restock outside _buildFollowersData. Same
		// arithmetic the roster is drawn with, so a
		// crew that has never had its size set still reads as the Marshal's "six or so" (p.126).
		_crewRosterSize() {
			const named = this.actor.getFlag(STONETOP_SCOPE, "crew.individuals");
			return effectiveCrewSize(this.actor.getFlag(STONETOP_SCOPE, "crew.size"),
				Array.isArray(named) ? named.length : 0);
		}

		// A GROUP follower's members, by the names their roster rows carry — the ones who have
		// "stood out" and been named (p.470) first, then the anonymous tail, numbered the way
		// those rows number it. Empty for a singular follower, who IS the member.
		_followerMemberNames(ftype, slug) {
			if (ftype === "crew") {
				const crew  = this.actor.getFlag(STONETOP_SCOPE, "crew");
				const named = Array.isArray(crew?.individuals) ? crew.individuals : [];
				const list  = named.map((ind, i) => String(ind?.name ?? "").trim() || crewIndividualLabel(i));
				// Both labellers take the NAMED count and a 0-based offset into the tail, exactly
				// as _anonRosterMembers calls them for the roster rows, so the two agree on what
				// "Crew member 4" means.
				const anonCount = crewAnonymousCount(crew);
				for (let i = 0; i < anonCount; i++) list.push(crewAnonMemberLabel(named.length, i));
				return list;
			}
			// A custom group has no named individuals — every row is an anonymous slot. A member marked
			// fallen produces nothing; one who is only down still can. Labels keep their roster numbers.
			const custom = ftype === "custom" ? this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`) : null;
			return customGroupPresent(custom).map(i => customGroupMemberLabel(i));
		}

		// Have What They Need (p.326) run for a follower, per Order Followers (p.462): "when you
		// direct your follower to do something that would trigger a player move, and they do it,
		// they trigger the move". No roll — the move is a declaration — so this only asks what
		// they produce and writes it down.
		//
		// A group is the case the book spells out, and it is emphatically NOT the whole
		// group: "the PC can direct one crew member to Have What They Need and add an item to
		// their inventory, WITHOUT the rest of the crew each producing the same item" (p.472). So
		// a group picks a member first, and the item is filed under the book's own notation for
		// it — Rhianna writes "◇ ◇ litter (Lowri)" on her crew's inventory list (p.473).
		_onHaveWhatTheyNeed(ftype, slug, name) {
			const base = _followerDetailBase(ftype, slug);
			const gearPath = base ? `${base}.gear` : null;
			if (!gearPath) return;
			// Only a group has members to choose between; a singular follower IS the member.
			const members = this._followerMemberNames(ftype, slug);
			// A custom group with every member fallen has no one to direct (the button is hidden then,
			// but the sheet can be stale); never fall through to the singular wording for a group.
			if (!members.length && ftype === "custom" && this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`)?.isGroup) {
				ui.notifications?.warn(`${name || "This group"}: every member has fallen, so no one can Have What They Need.`);
				return;
			}
			const picker  = members.length
				? `<p class="stonetop-hwtn-who"><label>Which of them?`
					+ `<select class="stonetop-hwtn-member stonetop-cf-input">`
					+ members.map(m => `<option value="${escHtml(m)}">${escHtml(m)}</option>`).join("")
					+ `</select></label></p>`
				: "";
			const subject = members.length ? "one of them" : escHtml(name || "they");
			new Dialog({
				title:   `${name || "Follower"}: Have What They Need`,
				content: `<form class="stonetop-spend-form">${picker}`
					+ `<p>What does <strong>${subject}</strong> produce?</p>`
					+ `<input type="text" class="stonetop-hwtn-item stonetop-cf-input" placeholder="an item, some supplies…" style="width:100%"></form>`,
				buttons: {
					add: { icon: '<i class="fas fa-sack" aria-hidden="true"></i>', label: "Add to their gear",
						callback: async html => {
							const form = html?.[0];
							const item = String(form?.querySelector(".stonetop-hwtn-item")?.value ?? "").trim();
							if (!item) return;
							// Whose it is rides in the label, because that is where the book puts it and
							// because the row stays hand-editable afterwards ("Keeping track of this is
							// the player's responsibility, though!", p.472).
							const who   = String(form?.querySelector(".stonetop-hwtn-member")?.value ?? "").trim();
							const label = who ? `${item} (${who})` : item;
							const cur = foundry.utils.deepClone(this.actor.getFlag(STONETOP_SCOPE, gearPath) ?? []);
							cur.push({ label, checked: true });
							await this.actor.setFlag(STONETOP_SCOPE, gearPath, cur);
							await this._postMoveCard("Have What They Need",
								`<p><strong>${escHtml(who || name || "Your follower")}</strong> produces <em>${escHtml(item)}</em>: added to their gear.</p>`);
							this.render(false);
						} },
					cancel: { label: "Cancel" },
				},
				default: "add",
				render:  bringDialogToFront,
			}, { classes: this._pastDeathWindowClasses(["dialog", "stonetop"]) }).render(true);
		}

		/**
		 * USE UP THEIR RESOURCES (p.182) on one follower: a chooser of what this follower has to lose, read off
		 * their finished card (follower-use-up.js#useUpChoices), then the write under the move's name and a card
		 * saying what went and, if typed, how it shows.
		 */
		async _onUseUpResources(ftype, slug, name) {
			const KEY = "stonetop.character.followers.useUp";
			const card = (await this._followerCards()).find(c => c?.ftype === ftype && (c.slug ?? "") === (slug ?? ""));
			const who = name || card?.orderName || "Follower";
			const choices = useUpChoices(card);
			if (!choices.length) { ui.notifications?.info?.(format(`${KEY}.nothing`, { name: who })); return; }
			const row = (c, i) => {
				const radio = `<input type="radio" class="stonetop-spend-radio" name="use-up" value="${c.key}"${i === 0 ? " checked" : ""}>`;
				let extra = "";
				if (c.key === "supplies") extra = ` <label class="stonetop-use-up-count">${escHtml(localize(`${KEY}.count`))} <input type="number" class="stonetop-use-up-n" min="1" max="${c.left}" value="1"></label>`;
				if (c.key === "gear") extra = ` <select class="stonetop-use-up-item">${c.items.map(it => `<option value="${escHtml(it.ref)}">${escHtml(it.label)}</option>`).join("")}</select>`;
				return `<label class="stonetop-spend-choice">${radio} <span>${escHtml(c.label)}</span>${extra}</label>`;
			};
			const content = `<form class="stonetop-spend-form">`
				+ `<p>${escHtml(format(`${KEY}.lead`, { name: who }))}</p>`
				+ choices.map(row).join("")
				+ `</form>`;
			new Dialog({
				title:   format(`${KEY}.title`, { name: who }),
				content,
				buttons: {
					use: { icon: '<i class="fas fa-box-open" aria-hidden="true"></i>', label: localize(`${KEY}.confirm`),
						callback: html => this._applyUseUp(card, who, html?.[0]) },
					cancel: { label: localize(`${KEY}.cancel`) },
				},
				default: "use",
				render:  bringDialogToFront,
			}, { classes: this._pastDeathWindowClasses(["dialog", "stonetop"]) }).render(true);
		}

		async _applyUseUp(card, who, form) {
			const KEY = "stonetop.character.followers.useUp";
			const key = form?.querySelector('input[name="use-up"]:checked')?.value;
			let what = "";
			if (key === "loyalty") {
				const step = await changeFollowerLoyalty(this.actor, { ftype: card.ftype, slug: card.loyaltySlug ?? card.slug ?? "", delta: -1, move: USE_UP_RESOURCES });
				if (!step) { ui.notifications?.warn?.(format(`${KEY}.loyaltyFailed`, { name: who })); return; }
				what = format(`${KEY}.loyalty`, { loyalty: step.to });
			} else {
				const pick = {
					key,
					count: Number(form?.querySelector(".stonetop-use-up-n")?.value) || 1,
					ref:   form?.querySelector(".stonetop-use-up-item")?.value ?? "",
				};
				const out = useUpUpdate(card, resolvedFlags(this.actor), pick, STONETOP_SCOPE);
				if (!out) return;
				await this.actor.update(out.update, { stonetopMove: USE_UP_RESOURCES });
				what = out.what;
			}
			await this._postMoveCard(USE_UP_RESOURCES,
				`<p><strong>${escHtml(who)}</strong>: ${escHtml(what)}.</p>`);
			this.render(false);
		}

		// Restock the crew's Supplies: one full ◇ of supplies per member. This is ONE SLICE of
		// Outfit, not the move — Outfit (p.306) sets a follower's whole load, the gear ◇ and the
		// undefined ones both ("Followers need to Outfit, too!", p.307), and the crew's load lives
		// in the pip list above this section. So the button says what it does; widening it to the
		// whole move would mean a crew equivalent of OutfitMoveDialog, not a bigger fill() here.
		async _onRestockCrewSupplies() {
			// Uses per ◇ is "4 + Prosperity" (p.88), +1 with a Mill — a synchronous read; no need to
			// build the whole sheet snapshot just to pull one scalar off it. Same value, same reasoning
			// as the pipsPerSet the grid is drawn with.
			const pipsPerSet = this._stonetopCharacter.getUsesPerSupply();
			const size       = this._crewRosterSize();
			await this.actor.setFlag(STONETOP_SCOPE, "crew.supplies", Array(size).fill(pipsPerSet));
			const who = size === 1 ? "its one member" : `all ${size} members`;
			await this._postMoveCard("Restock supplies",
				`<p>The crew restocks: ${who} carry a full ◇ of Supplies (${pipsPerSet} uses each).</p>`);
			this.render(false);
		}


		// Whether a follower bears a shield (+1 Readiness on a 7+ Defend). Gear-based types
		// match a "shield" gear label; the crew reads the shield row of its structured kit, carried
		// in full (follower-build.js#crewBearsShield, the rule its card's armor and Readiness pips read),
		// so the caller hands it the Crew insert's inventory rows (`crewInventory`).
		_followerHasShield(ftype, slug, crewInventory = []) {
			if (ftype === "crew") return crewBearsShield(crewInventory, this.actor.getFlag(STONETOP_SCOPE, "crew.gear") ?? {});
			const detail = this.actor.getFlag(STONETOP_SCOPE, _followerDetailBase(ftype, slug));
			return _followerBearsShield(detail?.gear);
		}

		// Readiness a follower holds beyond the usual on a 7+ Defend, which raises its cap too: an arcana
		// summon's own (the Bronze Protector's +1, arcana-summon-gates.js#followerReadinessBonus). 0 for most.
		_followerReadinessBonus(ftype, slug) {
			if (ftype !== "custom" || !slug) return 0;
			return followerReadinessBonus((this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {})[slug]);
		}

		/**
		 * Direct one follower to make a move, and roll what the dialog decides (p.462).
		 *
		 * THE ONE DOOR IN. The Followers tab's buttons come through here, and so does a follower's
		 * own token on the map (fight/follower-fight.js), so a follower ordered from the map is
		 * ordered exactly as they are from their card — the same tag chips, the same +1/+2, and the
		 * same Readiness held when a Defend lands.
		 *
		 * A GROUP ordered as a whole is offered its members too, so one of them can be directed on
		 * their own (p.471): the crew's token on the map, and the crew's and a custom group's buttons
		 * on the card, all get the Who row from here. An order that already names one member (a
		 * crew individual's own button) does not.
		 *
		 * @param {{name: string, tags: string[], moves: string[], exceptional: boolean, moveKey: ?string, member?: ?string}} follower
		 *   what the dialog weighs; `moveKey` starts it on a move, or null for its own default;
		 *   `member` is set when the order is already one member's
		 * @param {{ftype: string, slug: string}} card  whose Readiness a Defend writes to
		 */
		async orderFollower(follower, { ftype = "", slug = "" } = {}) {
			// Both doors (the card and the map) meet here: the fallen and a batch that broke free take no orders
			// (Book II p.561 "no longer followers"; fight/follower-fight.js#customFollowerOutOfOrders).
			if (customFollowerOutOfOrders(resolvedFlags(this.actor), ftype, slug)) return;
			const members = follower?.member ? [] : groupFollowerMembers(resolvedFlags(this.actor), { ftype, slug });
			if (members.length) follower = { ...follower, members };
			// An initiate the insert prints "Exceptional" (Seren) is exceptional until their player says
			// otherwise. That default is playbook data, which the token's door cannot read synchronously
			// (fight/follower-fight.js reads the stored toggle only), so it is settled here, where both
			// doors meet, and only when nobody has set the toggle.
			if (ftype === "initiate") {
				const det = foundry.utils.getProperty(resolvedFlags(this.actor), _followerDetailBase(ftype, slug)) ?? {};
				if (det.exceptional == null) {
					const opt = initiateOption((await this._stonetopCharacter?.playbook?.())?.backgrounds, slug);
					follower = { ...follower, exceptional: initiateExceptional(det, opt) };
				}
			}
			// The crew's exceptional is Heroes to the Last's pick, whichever door the order came through
			// (the card's button, a crew member's own, or the token on the map), so it is settled here.
			// Heroes to the Last's "inured to terror & horror" rides along the same way: a note in the
			// window, beside the balk's "too scared to follow" (follower-masters.js#crewInuredNote).
			if (ftype === "crew") follower = { ...follower, exceptional: crewIsExceptional(this.actor), inuredNote: crewInuredNote(this.actor) };
			// And the animal companion's is Beast of Legend's, by the same rule.
			if (ftype === "animal-companion") follower = { ...follower, exceptional: companionIsExceptional(this.actor) };
			// Every follower's conditions (the companion's "injured", a debility given as a tag, p.243) are tags
			// too, offered already marked in the way, whichever door (follower-conditions.js).
			const conditions = followerConditions(resolvedFlags(this.actor), ftype, slug);
			if (conditions.length) {
				follower = { ...follower, tags: [...new Set([...(follower.tags ?? []), ...conditions])], hinderingTags: conditions };
			}
			// Shield Wall is the Marshal's order to THEIR crew, so only the crew is offered it.
			if (ftype === "crew" && ownsLearnedMoveNamed(this.actor, SHIELD_WALL_MOVE)) follower = { ...follower, shieldWall: true };
			// Who they are, read off the finished card whichever door the order came through: the instinct
			// and cost the window shows beside the chips, and the Loyalty a balk spends (p.464, p.466).
			const loyaltySlug = this._loyaltySlug(ftype, slug);
			const hasTrack = !!followerLoyaltyPath(ftype, loyaltySlug);
			const card = (await this._followerCardSnapshot(ftype, slug))?.follower ?? {};
			// From the map, the card's own tags and moves win over the NPC's (fight/follower-fight.js):
			// the card is where the stats are kept, and the token's copy can drift once edited on its own.
			// A companion's conditions, added above, stay among them.
			if (follower.fromMap && Array.isArray(card.tags)) {
				follower = {
					...follower,
					tags:  [...new Set([...card.tags, ...(follower.hinderingTags ?? [])])],
					moves: Array.isArray(card.moves) ? [...card.moves] : (follower.moves ?? []),
				};
			}
			follower = {
				...follower,
				instinct: follower.instinct ?? card.instinct ?? "",
				cost:     follower.cost ?? card.cost ?? "",
				loyalty:  hasTrack ? followerLoyalty(this.actor, ftype, loyaltySlug) : null,
				// Front Line Leader's Presence, which pays a crew's balk in their Loyalty's place (p.126).
				presence: this.actor.isOwner ? presenceFor(this.actor, ftype) : 0,
			};
			// A whole group at ONE foe "effectively Aid themselves" (p.414; p.473 "likely with advantage"): its
			// Clash or Let Fly opens with that advantage ticked, removable (audit FOE-10).
			const standing = this._groupStandingHere({ ftype, slug });
			if (standing > 1 && !follower.member) {
				follower = { ...follower, groupAid: orderedFoeBodies({ character: this.actor, fighter: followerInFight(this.actor, { ftype, slug }) }) <= 1 };
			}
			// At 0 HP, or a group with nobody standing, they are "out of the action" (Book I p.469): said in the window,
			// never refused (stat rules flag, never block; round-2 audit FOE-3).
			if (followerIsDown(card, groupFollowerStanding(resolvedFlags(this.actor), { ftype, slug }), { member: follower.member })) {
				follower = { ...follower, downNote: format("stonetop.character.followers.order.downNote", { name: follower.name || card.name || "" }) };
			}
			new OrderFollowersDialog(this.actor, follower,
				async (result) => {
					// They balked and the player spends 1 Loyalty so they do it anyway, before the dice: or 1 of
					// Front Line Leader's Presence in its place, for the crew.
					const who = result?.followerName || follower.name || "";
					// Clash and Let Fly lose Readiness on the offense and carry a damage button on their hit.
					const attacking = isOrderedAttack(result?.moveKey);
					const viaPresence = !!result?.spendLoyalty && !!result?.payWithPresence && presenceFor(this.actor, ftype) > 0;
					const presenceSpent = viaPresence ? await spendPresence(this.actor) : null;
					const loyaltySpent = result?.spendLoyalty && !viaPresence
						? await changeFollowerLoyalty(this.actor, { ftype, slug: loyaltySlug, delta: -1, move: SPEND_LOYALTY })
						: null;
					if (result?.spendLoyalty && !loyaltySpent && !presenceSpent) ui.notifications?.warn?.(format("stonetop.character.followers.order.balkFailed", { name: who }));
					// Ordered to Clash or Let Fly holding Readiness: going on the offense loses it, holding their ground
					// keeps it, asked as a character's own attack asks, once the order is made and before the dice
					// (combat/readiness-loss.js). The damage button that follows asks nothing more: one action, one
					// question. A crew in a shield wall is asked whether it holds the wall (keeps it) or breaks formation
					// to charge (loses it, and the wall with it, so settleShieldWallOnOrder below has nothing to break).
					if (attacking) {
						await settleFollowerReadinessOnAttack(this.actor, { ftype, slug, name: who }, orderedMoveName(result.moveKey) || result.moveName || "");
					}
					// The Mindgem's Mighty Servant marks a Consequence on a 6- (Book II p.549): a button on that tier.
					const missActions = ftype === "custom" ? orderMissConsequenceActions((this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {})[slug]) : "";
					// A Clash or Let Fly carries a damage button on its hit (fight/follower-order-attack.js).
					// One member ordered on their own strikes as one attacker (FOE-5); a card that tracks ammo gets Let
					// Fly's 7-9 deplete button (FOE-10).
					const attack = attacking ? {
						ftype, slug, name: who,
						member: result?.member || follower.member || "",
						memberName: result?.member || follower.member ? who : "",
						usesAmmo: followerUsesAmmo(resolvedFlags(this.actor), ftype, slug),
					} : null;
					const roll = await this._stonetopCharacter.onOrderFollowersRoll({
						...result, loyaltySpent, ...(presenceSpent ? { presenceSpent } : {}),
						...(missActions ? { missActions } : {}),
						...(attack ? { attack } : {}),
					});
					// The crew's shield wall forms on a Shield Wall Defend, and breaks on any order made out of the line.
					if (ftype === "crew" && roll) await settleShieldWallOnOrder(this.actor, result);
					// "On a 6-, ... suffer the enemy's attack" (Clash, p.215): a stated consequence, struck at once.
					// Latched on the card, so a Shift that lifts it onto a 7-9 strikes no second blow (FOE-1). The tier the card
					// counts as, which a bend may already have moved.
					const orderCard = messageOfRoll(roll);
					const tierNow = orderCard ? cardTierNow(orderCard, STONETOP_SCOPE) : (Number.isFinite(roll?.total) ? classifyResult(roll.total).key : null);
					if (result?.moveKey === "clash" && tierNow === "failure") {
						await strikeOrderCounter(orderCard, this.actor, attack ?? { ftype, slug });
					}
					await this._maybeHoldReadinessOnDefend(ftype, slug, result, roll);
				},
				{ classes: this._pastDeathWindowClasses(OrderFollowersDialog.defaultOptions.classes) },
			).render(true);
		}

		/**
		 * How many of a group follower's members are standing and fighting as the group, as its card's Group Fight
		 * counts them: less those with a token of their own on the scene the group is on (group-member-rows.js
		 * #groupsApartHere, Book I p.416), so an order's pile-on and Aid match the Swarm row and the token's die.
		 */
		_groupStandingHere(which) {
			const sf = resolvedFlags(this.actor);
			const apart = groupsApartHere(this.actor).get(`${which.ftype}:${which.slug ?? ""}`);
			return withoutMembersApart(groupFollowerStanding(sf, which), sf, which, apart)?.standing ?? 0;
		}

		/**
		 * A follower's blow, off their card: aimed like every other damage roll, as the follower's own token
		 * when they have one in the fight, else by this character's fight (combat/attack-flow.js
		 * #rollFollowerDamageAt). The tags and armor clause come off the card's own damage line, read as an
		 * NPC's is, and the crew deals it with one of the weapons its card has ticked, asked as a character's
		 * own damage asks, so the weapon's piercing and tags reach Apply. Answers whether damage was rolled.
		 *
		 * @param {{ftype: string, slug: string}} which
		 * @param {{roll: string, baseRoll?: string, label: string, attacker: string, seeded?: boolean,
		 *   move?: ?("clash"|"let-fly"), shiftKey?: boolean, offense?: boolean}} blow  `offense` false for a blow
		 *   whose order already asked about the follower's Readiness (_rollOrderedFollowerDamage)
		 */
		async _rollFollowerCardDamage(which, { roll, baseRoll = roll, label, attacker, seeded = true, move = null, shiftKey = false, offense = true, lone = false }) {
			const printed = (await this._followerCardSnapshot(which.ftype, which.slug))?.follower?.damage ?? "";
			const printedLine = printedBlow(printed, baseRoll);
			const { rollMode } = printedLine;
			let { keywords, weapon } = printedLine;
			let blowLabel = label;
			if (which.ftype === "crew") {
				const blow = await crewBlow(this.actor, { label, weapon, keywords, move });
				if (!blow) return false;
				({ label: blowLabel, weapon, keywords } = blow);
			}
			return !!(await rollFollowerDamageAt(this.actor, {
				// `lone`: one member of a group ordered on their own (FOE-5). Not the group's token, which strikes as
				// all of them, and not a group's blow: a lone attacker's, which hits one member of a group it lands on.
				fighter: lone ? null : followerInFight(this.actor, which),
				formula: roll, label: blowLabel, attacker,
				keywords, weapon, rollMode, seeded,
				group: !lone && this._groupStandingHere(which) > 1,
				shiftKey,
				// Which follower strikes, so a Focus Fire order is answered once by them (the crew as one).
				which: { ftype: which.ftype, slug: which.slug },
				// Their blow is them going on the offense: holding Readiness, they are asked (combat/readiness-loss.js).
				offense,
			}));
		}

		/**
		 * An ordered Clash or Let Fly that hit: the follower deals their damage, from the button on the order's
		 * card (fight/follower-order-attack.js), once the player has made the move's picks. A Clash at 7-9, or a
		 * 10+ that strikes hard (`extraDice` its 1d6), then suffers the enemy's attack, as the move says, on the
		 * follower's own token; a follower with no token in the fight is the GM's to place, so nothing is struck
		 * for them. A whole group at one foe rolls one attacker's die +1 for each other standing (p.473, FOE-3);
		 * one `member` ordered on their own rolls their own blow (FOE-5). Answers whether damage was rolled.
		 */
		async _rollOrderedFollowerDamage(ftype, slug = "", { move = null, counter = false, shiftKey = false, extraDice = [], member = "", memberName = "", message = null } = {}) {
			const which = { ftype, slug: slug ?? "" };
			const card = (await this._followerCardSnapshot(ftype, slug))?.follower ?? null;
			const die = String(card?.damageRoll || "").trim();
			if (!die) {
				ui.notifications?.warn?.(format("stonetop.character.followers.order.noDamage", { name: card?.name || "This follower" }));
				return false;
			}
			const lone = !!member;
			const attacker = (lone && memberName) || card.name || `${this.actor.name}'s follower`;
			const standing = lone ? 1 : this._groupStandingHere(which);
			const foes = standing > 1 ? orderedFoeBodies({ character: this.actor, fighter: followerInFight(this.actor, which) }) : 1;
			const roll = orderedBlowFormula(die, { standing, foes, member: lone, extraDice });
			const piled = standing > 1 && foes <= 1;
			let label = piled
				? format("stonetop.character.followers.order.swarmLabel", { name: attacker, count: standing, bonus: standing - 1 })
				: format("stonetop.character.followers.order.attacks", { name: attacker });
			if (extraDice.length) label = format("stonetop.character.followers.order.strikeHardLabel", { label });
			// The order asked about their Readiness before the dice (orderFollower): one action, one question. The
			// +N is in the die already, so the fight adds none of its own (seeded off).
			const rolled = await this._rollFollowerCardDamage(which, { roll, baseRoll: die, label, attacker, move, shiftKey, offense: false, lone, seeded: !piled });
			// Struck once per card (follower-order-attack.js#strikeOrderCounter, FOE-1).
			if (rolled && counter) await strikeOrderCounter(message, this.actor, { ...which, name: card.name ?? "", member, memberName });
			return rolled;
		}

		/**
		 * Clash's "suffer the enemy's attack" on an ordered follower's own token in the fight. `counterOf` names the
		 * order card, and `member` the one of a group ordered alone, whom Apply lands the blow on (combat/attack-flow.js,
		 * the damage card's `memberKey`). A follower with no single token in the fight is the GM's to place: the table is
		 * told the attack is owed, rather than the move's stated consequence going quiet (round-2 audit FOE-1). Answers
		 * whether a blow was struck.
		 */
		async _followerSuffersCounter(which, { name = "", counterOf = "", member = "" } = {}) {
			const fighter = followerInFight(this.actor, which);
			if (!fighter) {
				await this._postMoveCard("Clash", `<p>${escHtml(format("stonetop.character.followers.order.counterNoToken", { name: name || "Your follower" }))}</p>`);
				return false;
			}
			await sufferEnemyAttack(fighter, { targets: [], counterOf, memberKey: member });
			return true;
		}

		/**
		 * What a named crew member's Person sheet shows, read off the finished crew card: the crew's
		 * tags, instinct and cost, and the member's own tag, traits, HP and Order data (the same fields
		 * their "Order <name>" button on the card carries). Built fresh, never from the drag cache, which
		 * is only as new as this sheet's last render. Null when no row points at that Person.
		 *
		 * @param {string} personUuid
		 */
		async crewMemberCard(personUuid) {
			if (!personUuid) return null;
			const crew = await this._sharedCrewCard();
			const member = (crew?.individuals ?? []).find(ind => ind?.personUuid === personUuid);
			if (!member) return null;
			const text = v => String(v ?? "").trim();
			return {
				crew: {
					name:     text(crew.name),
					// With each tag's own chip class and tooltip, as the card draws them (a condition, a
					// debility given as a tag, p.243, is marked by its class).
					tags:     (crew.tags ?? [])
						.map(t => typeof t === "string"
							? { label: text(t), cls: "", tooltip: "" }
							: { label: text(t?.label), cls: text(t?.cls), tooltip: text(t?.tooltip) })
						.filter(t => t.label),
					instinct: text(crew.instinct),
					cost:     text(crew.cost),
					// Heroes to the Last's two picks, which the card draws as chips of their own beside
					// its tags (never in `tags`), each with a tooltip naming the pick.
					exceptional:     !!crew.exceptional,
					exceptionalHint: text(crew.exceptionalHint),
					inured:          !!crew.inured,
					inuredHint:      text(crew.inuredHint),
				},
				member: {
					index:         member.index,
					orderName:     member.orderName,
					tag:           text(member.tag),
					traits:        (Array.isArray(member.traits) ? member.traits : []).map(text).filter(Boolean),
					hpCurrent:     member.hpCurrent,
					hpMax:         member.hpMax,
					orderTags:     [...(member.orderTags ?? [])],
					orderMoves:    [...(member.orderMoves ?? [])],
					exceptional:   !!member.exceptional,
				},
			};
		}

		/**
		 * The finished crew card, ONE build for every member sheet that asks while it is being built:
		 * a change to the character redraws each open member sheet, and each would otherwise build
		 * the whole Followers tab again. Dropped once settled, so a later ask builds from the state
		 * then, and by forgetCrewCard when the character changes mid-build.
		 */
		_sharedCrewCard() {
			if (this._crewCardBuild) return this._crewCardBuild;
			const build = this._followerCards().then(cards => cards.find(card => card?.ftype === "crew") ?? null);
			// Its own rejection is the caller's (crewMemberCard's reader catches it); this only lets go.
			build.catch(() => {}).finally(() => { if (this._crewCardBuild === build) this._crewCardBuild = null; });
			this._crewCardBuild = build;
			return build;
		}

		/** Forget a crew card still being built: the character changed, so the next ask builds anew. */
		forgetCrewCard() {
			this._crewCardBuild = null;
		}

		/**
		 * A roster row's drag payload (group-member-actors.js#groupMemberDragPayload), read off the row as drawn
		 * (its name, face and HP box) and the group's card (armor, damage), with the roster's number now, so the
		 * drop finds the same member if someone above them is struck off meanwhile. Null when the row is not
		 * one this sheet drew.
		 *
		 * @param {HTMLElement} el    the row, carrying data-member-follower / -slug / -index / -name
		 * @param {HTMLElement} card  its card, carrying data-ftype / data-slug
		 */
		_groupMemberDragPayload(el, card) {
			const { memberFollower: follower, memberSlug: slug = "", memberIndex, memberName = "" } = el.dataset;
			const index = Number(memberIndex);
			if (!follower || !Number.isInteger(index)) return null;
			const group = this._followerDragData?.get(`${card.dataset.ftype}:${card.dataset.slug ?? ""}`)?.follower ?? {};
			const box = el.querySelector(".stonetop-follower-hp-input");
			// The STORED face and its frame, not the drawn <img>: a member with no face is drawn with the roster's
			// placeholder (roster-portraits.js#rosterAvatar, never stored), and a framed one draws its crop by style.
			const avatarRef = this._rosterAvatarRef(el.querySelector(".stonetop-roster-avatar"));
			const face = avatarRef ? readRosterPortrait(this.actor, avatarRef.kind, avatarRef.slug, avatarRef.index) : { img: "", portraitFrame: null };
			const groupName = card.dataset.ftype === "crew"
				? String(this.actor.getFlag(STONETOP_SCOPE, "crew.name") ?? "").trim()
				: String(group.name ?? "").trim();
			return groupMemberDragPayload({
				characterUuid: this.actor.uuid,
				ref: rosterRef(readableFlags(this.actor), { follower, slug, index }),
				name: memberName,
				groupName,
				img: face.img,
				portraitFrame: face.portraitFrame,
				hp: { value: Number(box?.value), max: Number(box?.max) },
				group,
			});
		}

		/**
		 * One follower's finished card, as the drag-to-scene payload carries it (_followerDragSnapshot):
		 * built with the tab, so a sheet never rendered this session (an order from the token on the map)
		 * builds its cards first (_followerCards, the tab's own build without the rest of the sheet). Null
		 * when there is no such card.
		 */
		async _followerCardSnapshot(ftype, slug = "") {
			const key = `${ftype}:${slug ?? ""}`;
			if (!this._followerDragData?.has(key)) {
				try { await this._followerCards(); } catch (err) { console.warn("Stonetop | follower card data", err); }
			}
			return this._followerDragData?.get(key) ?? null;
		}

		// When a follower is Ordered to Defend and rolls 7+, they hold Readiness (p.469):
		// 1 on a 7–9, 3 on a 10+ (a shield adds +1 — the player can click one more). We
		// set the base hold automatically off the Order Followers result and post a note.
		//
		// SETTLED, NOT FIRED (wave 3 audit FOL-5): the hold is written through tier-effects.js
		// #settleFollowerReadiness and RECORDED on the order's card (`followerReadiness`), for any total,
		// so a Shift or a +1 that moves the card later brings the pool to the new tier, the way a PC's
		// own Defend is kept (reconcileTierEffects). A 6- shifted to 7-9 holds 1; a 10+ shifted down
		// gives back what it raised, and Readiness spent since stays spent.
		async _maybeHoldReadinessOnDefend(ftype, slug, result, roll) {
			const total = Number(roll?.total);
			if (!Number.isFinite(total)) return;
			// The dialog reports the chosen move + follower name structurally, so we don't
			// have to sniff "defend" out of (or split ":" from) the flattened moveName.
			if (result?.moveKey !== "defend") return;
			const path = _followerReadinessPath(ftype, slug ?? "");
			if (!path) return;
			const who = result?.followerName || "Your follower";
			// Never REDUCE an already-held pool: a follower who held 3 (or clicked a 4th pip
			// for their shield) and then Defends again at 7–9 keeps the higher pool rather
			// than being silently knocked down to 1.
			const existing = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0);
			const tier = classifyResult(total).key;
			// The crew's shield row (its weight) is on the Crew insert it is drawn from.
			let crewInventory = [];
			if (ftype === "crew") {
				try { crewInventory = (await this._stonetopCharacter?.crewSource?.())?.inventory ?? []; } catch { crewInventory = []; }
			}
			const bearsShield = this._followerHasShield(ftype, slug ?? "", crewInventory);
			// SHIELD WALL (p.126): "on a 7+ they hold +2 Readiness (instead of the usual +1 for shields)". A crew
			// formed bearing shields gets it on its own, kept on the card's record so a Shift settles the same
			// hold (tier-effects.js#settleFollowerReadiness). Only the Marshal's crew is offered the wall.
			const wallBonus = ftype === "crew" ? shieldWallDefendBonus({ shieldWall: !!result?.shieldWall, hasShield: bearsShield }) : 0;
			// And a summon's own (the Bronze Protector "holds +1 Readiness on a 7+ to Defend", Book II p.533).
			const ownBonus = this._followerReadinessBonus(ftype, slug ?? "");
			const bonus = wallBonus + ownBonus;
			const record = await settleFollowerReadiness(this.actor, tier, { path, prior: existing, set: existing, name: who, ...(bonus ? { bonus } : {}) });
			await recordTierEffects(messageOfRoll(roll), { followerReadiness: record });
			if (total < 7) return;
			// Base hold via the shared, unit-tested tier→hold table (defend-readiness.js), so PC
			// and follower Defend holds can't drift. The follower path leaves a plain shield's +1 as a
			// manual pip (advertised in shieldNote below). The pool it settled at is the higher of
			// the two (defend-readiness.js#readinessForTier's `set`).
			const held = defendReadinessHold(tier) + bonus;
			const next = record.set;
			// Only advertise the shield's +1 when the follower actually bears one, and only
			// when this Defend set the (fresh) base hold, not when we kept a higher pool.
			// Formed up in a shield wall, the shields' +2 is already in the hold, and the card says so.
			const shieldNote = (!bearsShield || next !== held ? ""
				: wallBonus ? ` (with the shield wall's +${wallBonus})` : ` (${held + 1} with their shield)`)
				+ (ownBonus && next === held ? ` (with its own +${ownBonus})` : "");
			const wallLine = result?.shieldWall && ftype === "crew" ? `<p>${escHtml(localize("stonetop.shieldWall.formed"))}</p>` : "";
			await this._postMoveCard("Defend: Readiness held",
				`<p><strong>${escHtml(who)}</strong> holds <strong>${next}</strong> Readiness${shieldNote}.</p>`
				+ `<p>Spend it to suffer the damage/effects of an attack for a ward, or to draw all attention to themselves.</p>`
				+ wallLine);
			if (next !== existing) this.render(false);
		}

		// Radio-option markup shared by the Spend Loyalty / Spend Readiness choosers:
		// one <label> per reason, the first pre-checked, keyed by the given input name. A reason's
		// `note` (the crew inured to terror & horror, beside "Overcome their fear") rides in the
		// choice alone, never in the card's wording of what was bought.
		_spendRadioOptions(name, reasons) {
			return reasons.map((r, i) =>
				`<label class="stonetop-spend-choice"><input type="radio" class="stonetop-spend-radio" name="${name}" value="${r.key}"${i === 0 ? " checked" : ""}> <span>${escHtml(r.label)}${r.note ? ` <em class="stonetop-spend-note">(${escHtml(r.note)})</em>` : ""}</span></label>`
			).join("");
		}

		/**
		 * The purse half of a follower's Spend Loyalty or Spend Readiness window: the Presence the leader's own
		 * player may pay with instead (FRONT LINE LEADER, p.126, the crew only), the "which purse" choice and the
		 * window's opening line. Null, after the warning, when neither purse holds any.
		 *
		 * @param {{ftype: string, own: number, name: string, track: string, presenceLead: string,
		 *   presenceLabel: (held: number) => string}} p  `track` names the follower's own ("Loyalty");
		 *   `presenceLead` is the opening line's words between "1 Presence" and their name
		 */
		_spendPurse({ ftype, own, name, track, presenceLead, presenceLabel }) {
			const presence = this.actor.isOwner ? presenceFor(this.actor, ftype) : 0;
			if (own <= 0 && presence <= 0) { ui.notifications?.warn?.(`${name || "This follower"} holds no ${track} to spend.`); return null; }
			const who = `<strong>${escHtml(name || "them")}</strong>`;
			return {
				presence,
				purse: purseChoiceHtml({
					own, ownLabel: `Spend 1 of their ${track} (${own} held)`,
					presence, presenceLabel: presenceLabel(presence),
				}),
				lead: presence > 0
					? `<p>Spend <strong>1 ${track}</strong>, or <strong>1 Presence</strong> ${presenceLead} ${who}:</p>`
					: `<p>Spend <strong>1 ${track}</strong> (${own} held) to have ${who}:</p>`,
			};
		}

		/**
		 * The other half, once the window is answered: FRONT LINE LEADER's Presence spent in the follower's own
		 * track's place, when it was picked (or is the only purse left), with the move's card. `card(step, own)`
		 * words it off the spend and the follower's own track as it stands now (`ownPath`). True when the spend
		 * was Presence's to make, paid or not (a warning when none is held any more), so the caller stops.
		 */
		async _payWithPresence(ownPath, ftype, html, card) {
			if (!this.actor.isOwner) return false;
			const own = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, ownPath)) || 0);
			if (!paysWithPresence(own, presenceFor(this.actor, ftype), pickedPurse(html?.[0]))) return false;
			const step = await spendPresence(this.actor);
			if (!step) { ui.notifications?.warn?.("You no longer hold any Presence to spend."); return true; }
			await this._postMoveCard(FRONT_LINE_LEADER, card(step, own));
			this.render(false);
			return true;
		}

		// Spend 1 Loyalty (Strengthen Your Bond, p.464): a follower overcomes fear,
		// resists their instinct, or does something they'd rather not. Decrements the
		// Loyalty track by one (attributed so the ledger reads "via Spend Loyalty") and
		// posts a chat note naming what it bought.
		// FRONT LINE LEADER (Marshal, p.126): "Spend Presence in lieu of your crew's Loyalty". For the crew, while
		// the Marshal holds Presence, the window opens even at 0 Loyalty and asks which to pay
		// (front-line-presence.js). Only the leader's own player: it is their hold.
		_onSpendLoyalty(ftype, slug, name, { instinct = "" } = {}) {
			const path = followerLoyaltyPath(ftype, slug);
			if (!path) return;
			const current = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0);
			const paying = this._spendPurse({ ftype, own: current, name, track: "Loyalty", presenceLead: "in its place, to have",
				presenceLabel: held => `Pay with Presence instead (${held} held, Front Line Leader)` });
			if (!paying) return;
			const { presence, purse, lead } = paying;
			const reasons = [
				// Heroes to the Last's "They are inured to terror & horror" (follower-masters.js#crewIsInured):
				// the crew's terror is not the fear this buys past, so the choice says so.
				{ key: "fear",      label: "Overcome their fear to do as you say", note: ftype === "crew" ? crewInuredNote(this.actor) : "" },
				// Their instinct quoted, so the choice names the trouble it heads off (p.464).
				{ key: "instinct",  label: `Resist acting on their instinct${String(instinct).trim() ? ` (${String(instinct).trim()})` : ""} / tags / traits` },
				{ key: "unwilling", label: "Do something they don't want to do (as long as it's not abhorrent or suicidal)" },
			];
			const opts = this._spendRadioOptions("spend-loyalty", reasons);
			new Dialog({
				title:   `Spend ${name || "follower"}'s Loyalty`,
				content: `<form class="stonetop-spend-form">${lead}${opts}${purse}</form>`,
				buttons: {
					spend:  { icon: '<i class="fas fa-hand-holding-heart" aria-hidden="true"></i>', label: presence > 0 ? "Spend 1" : "Spend 1 Loyalty",
						callback: html => this._applySpendLoyalty(path, name, reasons, html, { ftype, slug }) },
					cancel: { label: "Cancel" },
				},
				default: "spend",
				render:  bringDialogToFront,
			}, { classes: this._pastDeathWindowClasses(["dialog", "stonetop"]) }).render(true);
		}

		async _applySpendLoyalty(path, name, reasons, html, { ftype = "", slug = "" } = {}) {
			const key    = html?.[0]?.querySelector('input[name="spend-loyalty"]:checked')?.value ?? reasons[0].key;
			const reason = reasons.find(r => r.key === key)?.label ?? "";
			// Front Line Leader's Presence in the crew's Loyalty's place, when asked for (or the only purse left).
			if (await this._payWithPresence(path, ftype, html, (step, liveLoyalty) =>
				`<p>You spend <strong>1 Presence</strong> in place of the crew's Loyalty to have <strong>${escHtml(name || "them")}</strong> <em>${escHtml(reason.toLowerCase())}</em>.</p>`
				+ `<p>You hold <strong>${step.to}</strong> Presence; they still hold <strong>${liveLoyalty}</strong> Loyalty.</p>`)) return;
			// A follower who follows the party as a whole (p.464) can have their Loyalty spent by any PC:
			// a player viewing the leader's sheet without writing it spends through the GM (follower-bond.js).
			if (!this.actor.isOwner) {
				const step = await changeFollowerLoyalty(this.actor, { ftype, slug, delta: -1, move: SPEND_LOYALTY });
				if (!step) { ui.notifications?.warn?.(`${name || "This follower"}'s Loyalty could not be spent.`); return; }
				await this._postMoveCard(SPEND_LOYALTY,
					`<p>You spend <strong>1 Loyalty</strong> to have <strong>${escHtml(name || "them")}</strong> <em>${escHtml(reason.toLowerCase())}</em>.</p>`
					+ `<p>They now hold <strong>${step.to}</strong> Loyalty.</p>`);
				return;
			}
			// Decrement the LIVE value, not the count captured when this (non-modal) dialog
			// opened — the track may have changed since, and writing captured−1 would clobber it.
			const live = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, path)) || 0);
			if (live <= 0) { ui.notifications?.warn?.(`${name || "This follower"} no longer holds any Loyalty to spend.`); return; }
			await this.actor.update({ [`flags.stonetop-pwd.${path}`]: live - 1 }, { stonetopMove: "Spend Loyalty" });
			await this._postMoveCard("Spend Loyalty",
				`<p>You spend <strong>1 Loyalty</strong> to have <strong>${escHtml(name || "them")}</strong> <em>${escHtml(reason.toLowerCase())}</em>.</p>`
				+ `<p>They now hold <strong>${live - 1}</strong> Loyalty.</p>`);
			this.render(false);
		}

		/**
		 * STRENGTHEN YOUR BOND (p.464): "When you pay your follower's cost, and you haven't done so
		 * recently, they hold +1 Loyalty (max 3)." The Pay cost button by the Loyalty pips: +1, a card
		 * naming the move, the ledger's "via Strengthen Your Bond" (follower-bond.js#strengthenBond).
		 */
		async _onPayCost({ ftype = "", slug = "", followerName = "", cost = "" } = {}) {
			await strengthenBond(this.actor, { ftype, slug, name: followerName, cost });
			this.render(false);
		}

		/**
		 * Radiant Countenance's "Strengthen Your Bond (as if you paid their cost)", the button beside Pay
		 * cost while the move is learned: the same bookkeeping, a card worded for the fond attention.
		 */
		async _onRadiantBond({ ftype = "", slug = "", followerName = "" } = {}) {
			await strengthenBond(this.actor, { ftype, slug, name: followerName, radiant: true });
			this.render(false);
		}

		/**
		 * The Loyalty buttons, wired ABOVE the sheet's isEditable gate: a follower who follows the party
		 * as a whole (p.464, `data-whole-party`) may have their cost paid or Loyalty spent by any PC, so a
		 * player viewing the leader's sheet gets those two buttons back from core's read-only disabling
		 * (follower-bond.js#mayMoveLoyalty, asked through one loyaltyMover for the pass), at the same bounds the
		 * template draws them at.
		 */
		_wireFollowerBond(html) {
			const root = html?.[0];
			if (!root) return;
			if (!this.isEditable) {
				const mayMove = loyaltyMover(this.actor, game.user);
				for (const btn of root.querySelectorAll(".stonetop-pay-cost[data-whole-party], .stonetop-spend-loyalty[data-whole-party]")) {
					const { ftype, slug } = btn.dataset;
					const held = Number(btn.dataset.loyaltyValue) || 0;
					const open = btn.classList.contains("stonetop-pay-cost") ? held < FOLLOWER_LOYALTY_MAX : held > 0;
					if (open && !("dead" in btn.dataset) && mayMove(ftype, slug ?? "")) btn.disabled = false;
				}
				html.find(".stonetop-spend-loyalty[data-whole-party]").on("click", ev => {
					const { ftype, slug, followerName } = ev.currentTarget.dataset;
					this._onSpendLoyalty(ftype, slug ?? "", followerName);
				});
			}
			html.find(".stonetop-pay-cost").on("click", ev => this._onPayCost(ev.currentTarget.dataset));
			html.find(".stonetop-radiant-bond").on("click", ev => this._onRadiantBond(ev.currentTarget.dataset));
		}

		// The slug of the Loyalty track a follower spends: a Servant of Daagon batch draws on the
		// Ring's pool (Book II p.561) though its Readiness and HP stay on its own id.
		_loyaltySlug(ftype, slug) {
			if (ftype !== "custom") return slug;
			return loyaltyOwnerId(this.actor.getFlag(STONETOP_SCOPE, "customFollowers") ?? {}, slug);
		}

		// Spend 1 Readiness (Followers in Fights, p.469/473): a follower ordered to Defend
		// holds Readiness on Defend's own terms (p.216), all four spends. If they wouldn't
		// want to, the player must also spend 1 Loyalty (p.469) — surfaced as a checkbox.
		// In a fight the damage card offers the halving and the taking-it-for-them on the
		// blow itself, and the ring the strike back (fight/defend-spend.js, fight-ring.js).
		// FRONT LINE LEADER (Marshal, p.126): "Spend Presence ... as Readiness (as if you Defended them)". For the
		// crew, while the Marshal holds Presence, the window opens even at 0 Readiness and offers Presence: the
		// Marshal acting as their Defender, so the crew's "wouldn't want to" Loyalty does not come into it.
		_onSpendReadiness(ftype, slug, name) {
			const rPath = _followerReadinessPath(ftype, slug);
			if (!rPath) return;
			const readiness = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, rPath)) || 0);
			const paying = this._spendPurse({ ftype, own: readiness, name, track: "Readiness", presenceLead: "as Readiness, for",
				presenceLabel: held => `Spend 1 Presence as Readiness instead (${held} held, Front Line Leader): as if you had Defended them, so it is you who takes the blow for them, halves it, draws the attention, or strikes back` });
			if (!paying) return;
			const { presence, purse, lead } = paying;
			const lPath   = followerLoyaltyPath(ftype, this._loyaltySlug(ftype, slug));
			const loyalty = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, lPath)) || 0);
			const reasons = [
				{ key: "suffer",     label: "Suffer the damage/effects of an attack for a ward" },
				{ key: "halve",      label: "Halve an attack's effect or damage" },
				{ key: "attention",  label: "Draw all attention from a ward to themselves" },
				{ key: "strikeBack", label: "Strike back at an attacker (deal their damage, with disadvantage)" },
			];
			const opts = this._spendRadioOptions("spend-readiness", reasons);
			const unwilling = loyalty > 0
				? `<label class="stonetop-spend-choice stonetop-spend-choice--unwilling"><input type="checkbox" class="stonetop-spend-unwilling"> <span>…and they wouldn't want to (also spend <strong>1 Loyalty</strong>)</span></label>`
				: `<p class="stonetop-spend-note"><em>If they wouldn't want to, you'd also spend 1 Loyalty: but they hold none.</em></p>`;
			// The "wouldn't want to" Loyalty is the crew's own unwillingness: it goes while Presence is picked.
			const showUnwilling = html => {
				const root = html?.[0];
				const own = pickedPurse(root) !== "presence";
				for (const el of root?.querySelectorAll?.(".stonetop-spend-choice--unwilling, .stonetop-spend-note") ?? []) el.style.display = own ? "" : "none";
			};
			new Dialog({
				title:   `Spend ${name || "follower"}'s Readiness`,
				content: `<form class="stonetop-spend-form">${lead}${opts}${unwilling}${purse}</form>`,
				buttons: {
					spend:  { icon: '<i class="fas fa-shield" aria-hidden="true"></i>', label: presence > 0 ? "Spend 1" : "Spend Readiness",
						callback: html => this._applySpendReadiness({ rPath, readiness, lPath, loyalty, name, reasons, html, ftype }) },
					cancel: { label: "Cancel" },
				},
				default: "spend",
				render:  html => {
					bringDialogToFront(html);
					if (presence <= 0) return;
					showUnwilling(html);
					html.find?.(`input[name="${PURSE_FIELD}"]`)?.on?.("change", () => showUnwilling(html));
				},
			}, { classes: this._pastDeathWindowClasses(["dialog", "stonetop"]) }).render(true);
		}

		async _applySpendReadiness({ rPath, lPath, name, reasons, html, ftype = "" }) {
			const key       = html?.[0]?.querySelector('input[name="spend-readiness"]:checked')?.value ?? reasons[0].key;
			const reason    = reasons.find(r => r.key === key)?.label ?? "";
			// Front Line Leader's Presence, spent as Readiness as if the Marshal had Defended the crew: the card
			// says what the Marshal does for them, and their own Readiness and Loyalty are left alone.
			const asDefender = {
				suffer:     "suffer the damage/effects of an attack instead of them",
				halve:      "halve an attack's effect or damage on them",
				attention:  "draw all attention from them to yourself",
				strikeBack: "strike back at their attacker (deal your damage, with disadvantage)",
			};
			if (await this._payWithPresence(rPath, ftype, html, step =>
				`<p>You spend <strong>1 Presence</strong> as Readiness, as if you had Defended <strong>${escHtml(name || "them")}</strong>, to <em>${escHtml(asDefender[key] ?? reason.toLowerCase())}</em>.</p>`
				+ `<p>You hold <strong>${step.to}</strong> Presence.</p>`)) return;
			// Decrement the LIVE tracks, not the counts captured when this (non-modal) dialog
			// opened — either may have changed since, and writing captured−1 would clobber it.
			const liveReadiness = Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, rPath)) || 0);
			if (liveReadiness <= 0) { ui.notifications?.warn?.(`${name || "This follower"} no longer holds any Readiness to spend.`); return; }
			const wantsUnwilling = !!html?.[0]?.querySelector(".stonetop-spend-unwilling")?.checked;
			const liveLoyalty = lPath ? Math.max(0, Number(this.actor.getFlag(STONETOP_SCOPE, lPath)) || 0) : 0;
			// Only charge the "wouldn't want to" Loyalty if they still hold some to pay it.
			const unwilling = wantsUnwilling && !!lPath && liveLoyalty > 0;
			const update = { [`flags.stonetop-pwd.${rPath}`]: liveReadiness - 1 };
			if (unwilling) update[`flags.stonetop-pwd.${lPath}`] = liveLoyalty - 1;
			await this.actor.update(update, { stonetopMove: "Spend Readiness" });
			const costLine = unwilling
				? `<p>They didn't want to, so you also spent <strong>1 Loyalty</strong> (${liveLoyalty - 1} left).</p>`
				: wantsUnwilling
					? `<p>They didn't want to, but hold no Loyalty left to spend.</p>`
					: "";
			await this._postMoveCard("Spend Readiness",
				`<p>You spend <strong>1 Readiness</strong> to have <strong>${escHtml(name || "them")}</strong> <em>${escHtml(reason.toLowerCase())}</em>.</p>`
				+ `<p>They now hold <strong>${liveReadiness - 1}</strong> Readiness.</p>${costLine}`);
			this.render(false);
		}

		// Hand a custom follower off to another PC (NPCs & Followers p.480: "they shift their loyalty
		// from one PC to another (or their current leader passes off responsibility for them to another
		// PC)"). Only custom followers transfer: the built-in ones are tied to a playbook / background /
		// inventory item. EVERY other character is offered; one this player cannot write, and the NPC's
		// ownership, are written by the GM's client (follower-handoff.js#requestHandOff).
		_onHandOffFollower(slug, name) {
			const targets = handOffTargets(this.actor);
			if (!targets.length) {
				ui.notifications?.warn?.("No other character is available to take this follower.");
				return;
			}
			const opts = targets.map(a => `<option value="${a.id}">${escHtml(personOptionLabel(a))}</option>`).join("");
			new Dialog({
				title:   `Hand off ${name}`,
				content: `<p>Move <strong>${escHtml(name)}</strong>, with their Loyalty, current HP, and notes, to another character:</p>
					<div class="form-group stonetop-handoff-row"><label>Character</label>
						<select class="stonetop-handoff-target">${opts}</select></div>`,
				buttons: {
					handoff: { icon: '<i class="fas fa-people-arrows" aria-hidden="true"></i>', label: "Hand off",
						callback: html => this._handOffFollower(slug, html.find(".stonetop-handoff-target").val()) },
					cancel:  { label: "Cancel" },
				},
				default: "handoff",
				render:  bringDialogToFront,
			}, { classes: ["dialog", "stonetop"] }).render(true);
		}

		async _handOffFollower(slug, targetId) {
			const data   = this.actor.getFlag(STONETOP_SCOPE, `customFollowers.${slug}`);
			const target = game.actors.get(targetId);
			if (!data || !target) return;
			const done = await requestHandOff(this.actor, target, slug);
			if (!done) {
				ui.notifications?.warn?.(game.i18n.format("stonetop.character.followers.handoff.failed", { name: data.name || "This follower", target: target.name }));
				return;
			}
			if (!done.npcOwnership && !game.user?.isGM && data.actorUuid) {
				ui.notifications?.info?.(game.i18n.localize("stonetop.character.followers.handoff.npcWaits"));
			}
			await this._postMoveCard("Follower Handed Off",
				`<p><strong>${escHtml(data.name || "A follower")}</strong> now follows <strong>${escHtml(target.name)}</strong>.</p>`);
			this.render(false);
		}

		async _onRecoverOpen() {
			// A Ghost or a Revenant gains nothing from Recover, so the window is their followers' alone (the
			// user's ruling, 2026-10-27): no HP, no tend, no Healer's Arts for the character.
			const unliving = isUnliving(this.actor);
			// Nor for the dying, who can't save themselves (Book I p.240), a fate still to choose or out of play
			// (audit ROAD-6): said, since a press got here.
			if (this._refuseRecover()) return;
			const purses    = this._stonetopCharacter.supplyPurses(SUPPLY_PURPOSE.RECOVER);
			// "Or someone else must expend a use on their behalf" (Book I p.246): another character's
			// supplies, whoever this user can reach to pay them (supply-payer.js).
			const payers    = supplyPayersFor(this.actor, SUPPLY_PURPOSE.RECOVER);
			const canPay    = purses.total > 0 || payers.length > 0;
			// Followers who are hurt Recover too, a use each (p.240, p.473), whatever the PC's own HP; not one whose
			// Recover is spent until they take more damage (audit ROAD-4), and none when the followers' own food
			// (Book I p.472-473, audit ROAD-3) is all there is to pay with and it is gone (recoverFollowerPlan).
			const plan      = recoverFollowerPlan(this.actor, await hurtFollowerBodies(this.actor), { canPay });
			const bodies    = plan.bodies;
			// The Unliving with no follower to Recover for: said before the snapshot is built, since only
			// the character's own part reads it. Hurt followers and nothing to pay for them is the supplies' fault,
			// not the insert's, and is said so.
			if (unliving && !bodies.length) {
				const unpaid = !canPay && plan.hurt.length > 0;
				return void ui.notifications?.warn(game.i18n.localize(unpaid
					? "stonetop.specialMoves.recover.noSuppliesHint" : "stonetop.specialMoves.recover.unlivingHint"));
			}
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			const hp = snapshot.vitals.hp;
			const locked = !!this.actor.getFlag(STONETOP_SCOPE, "recover.spent");
			// Their own HP: not once the Recover is spent, nor at full HP.
			const self      = !unliving && canPay && !locked && hp.value < hp.max;
			const { debilities } = _ownRestNeeds(snapshot, { unliving });
			// Nothing to heal, only a debility to tend: straight to that (p.78), which needs none of the above.
			if (!self && !bodies.length) {
				if (debilities.length) this._onTendDebility();
				return;
			}

			const healAmount = _recoverHealBase(snapshot);
			// Torment's Blessing halves whatever the Recover would heal; the breakdown says so.
			const slow       = slowToHeal(this.actor);
			const plain      = recoverHeal({ base: healAmount, hp: hp.value, max: hp.max, slow });
			const guide      = GUIDED_CHARACTER_MOVES.Recover;
			// Healer's Arts: whoever could be tending this Recover (healers-arts.js). None, and the
			// window is the plain Recover it always was. Tended followers get the carer's WIS too (E11).
			const carers     = self || bodies.length ? await this._recoverCarers() : [];
			const selfRows = self
				? `<li>Expend <strong>1 use of supplies</strong>.</li>
					<li>Regain HP: <strong>${hp.value} &rarr; <span class="stonetop-recover-new-hp">${plain.newHp}</span></strong> (<span class="stonetop-recover-breakdown">${_esc(recoverBreakdown(plain))}</span>).</li>`
				: `<li>${_esc(game.i18n.localize(unliving ? "stonetop.specialMoves.recover.unlivingHint"
					: locked ? "stonetop.specialMoves.recover.lockedHint" : "stonetop.specialMoves.recover.fullHpHint"))}</li>`;

			const buttons = {
				recover: {
					label: self ? `Recover (+${plain.gained} HP)` : game.i18n.localize("stonetop.specialMoves.recover.followersButton"),
					callback: (html) => {
						// What the window SHOWED is not what is written: the HP, the purse and the
						// lock are all read again when the button is pressed (see _applyRecover).
						const { purse, payer } = _chosenPayWith(html, purses, payers);
						return this._applyRecover({
							purse, payer, self,
							base:      healAmount,
							slow,
							care:      carers.length ? _chosenRecoverCare(html, carers) : null,
							followers: _chosenRestFollowers(html),
						});
					},
				},
			};
			// A debility can be tended in the same breath (p.78): its own window, as a wound's is.
			if (debilities.length) {
				buttons.tend = { label: game.i18n.localize("stonetop.specialMoves.recover.tendDebility"), callback: () => this._onTendDebility() };
			}
			buttons.cancel = { label: "Cancel" };

			new Dialog({
				title: "Recover",
				content: `<form class="stonetop-homestead-dialog stonetop-recover-dialog">
					<p class="stonetop-homestead-trigger"><em>${_esc(guide.trigger)}</em></p>
					<div class="stonetop-homestead-reference">
						<ul>${selfRows}</ul>
					</div>
					${_payWithFieldHtml(purses, payers, "Pay with")}
					${carers.length ? _recoverCareHtml(carers) : ""}
					${restFollowersHtml(bodies, {
						legend: game.i18n.format("stonetop.specialMoves.recover.followersLegend", { heal: healAmount }),
						gain:   b => Math.min(b.max, b.from + healAmount),
						// With no pack to pay from, the followers' own food is all there is (recoverFollowerPlan).
						food:   canPay ? null : recoverFoodLimit(this.actor, plan.healing),
					})}
					<p class="stonetop-homestead-note">${_esc(guide.note)} You can't gain this benefit again until you take more damage.</p>
				</form>`,
				buttons,
				default: "recover",
				render: html => {
					bringDialogToFront(html);
					wireRestFollowerLimit(html);
					if (carers.length) _wireRecoverCare(html, { hp, base: healAmount, carers, slow, selfPart: self });
				},
			}, { width: 480, classes: this._pastDeathWindowClasses(["dialog", "stonetop", "stonetop-recover-dialog"]) }).render(true);
		}

		/**
		 * Every character who could be tending this Recover: Healer's Arts LEARNED, this character
		 * included ("someone Recovers under your care" does not exclude the carer). Each carries its
		 * WIS and the purses that could pay the Stock, read LIVE through the carer's own
		 * StonetopCharacter#stockSources, and whether this client can reach them at all. `direct`
		 * when this user decides on the carer's Stock and so spends it itself
		 * (healers-arts.js#spendsCarerStockDirectly); otherwise the carer's player (or the GM) is
		 * asked (healers-arts.js#payHealersArtsStock).
		 */
		async _recoverCarers() {
			// In play, not dying, and on the patient's trip while one is under way (audit ROAD-8, the user's ruling E11).
			const actors = recoverCarerActors(game.actors?.contents ?? game.actors ?? [], this.actor, { log: getObjectSetting(EXPEDITION_LOG_SETTING) });
			return Promise.all(actors.map(async actor => {
				const sources = (await actor.typedActor?.stockSources?.()) ?? [];
				const payable = payableStockSources(sources, HEALERS_ARTS_STOCK);
				const reachable = canReachCarerStock(actor, { patient: this.actor });
				return {
					id: actor.id, name: actor.name, detail: personOptionDetail(actor), wis: carerWis(actor), payable, direct: spendsCarerStockDirectly(actor, { patient: this.actor }),
					canPay: payable.length > 0 && reachable,
					whyNot: !payable.length
						? `${actor.name} has no Stock left to spend.`
						: reachable ? "" : `Spending ${actor.name}'s Stock needs ${actor.name}'s player or the GM here.`,
				};
			}));
		}

		/**
		 * `care` is the Recover window's Healer's Arts answer (`_chosenRecoverCare`): the carer's WIS rides the heal, and a ticked Stock is paid out of the CARER's purse
		 * (healers-arts.js#payHealersArtsStock) for 5 more HP and every open wound stabilized.
		 *
		 * The Stock is paid FIRST, and a Stock that could not be paid spends nothing at all: the
		 * player ticked it for the 5 HP, so a Recover quietly made without it would be the wrong
		 * one. A carer who KEEPS their Stock is different: it was theirs to keep, so the Recover goes
		 * ahead under their care without the 5 HP or the stabilizing, and says so. And the HP is
		 * re-read after, because a Vessel tending their own Recover has just bled 2d4 for that
		 * Stock, and an asked carer may have taken a while to answer.
		 *
		 * Nothing the window showed is trusted at the press, with or without a carer: a camp, a
		 * blow or another window can have moved the HP, emptied the purse or spent the Recover
		 * since. So the lock, the purse, the HP and the computed max are all read LIVE here, the
		 * heal is worked out from them, and a Recover that can no longer be made spends nothing.
		 * `base` is 4+Prosperity and `slow` is Torment's Blessing, as the window worked them out.
		 *
		 * `self` false is a Recover made only for `followers` (the follower bodies ticked, follower-rest.js):
		 * the character's own HP, lock and wounds are left alone. Each body that regains HP costs a use
		 * (Book I p.473), so the purse must hold one for the character and one per follower.
		 * `payer` is another character paying "on their behalf" (p.246, supply-payer.js), whose uses are
		 * spent FIRST, through their own player when it is theirs to decide: a "no" spends and heals nothing.
		 */
		async _applyRecover({ purse, base = 4, slow = false, care = null, payer = null, self = true, followers = [] }) {
			// Dying since the window opened: they can't save themselves (Book I p.240); nor with a fate still to
			// choose, or out of play (audit ROAD-6).
			if (this._refuseRecover()) return;
			const picked = Array.isArray(followers) ? followers.filter(Boolean) : [];
			// Unliving, now or since the window opened: their own part does them no good, so nothing is spent
			// on it, and the Recover goes ahead for the followers ticked alone (the user's ruling, 2026-10-27).
			// A carer still tends the followers (their WIS, never the Stock: the user's ruling E11).
			if (isUnliving(this.actor)) {
				if (!picked.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.unlivingHint"));
				self = false;
				care = care ? { ...care, stock: false } : null;
			}
			if (!self && !picked.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.nothingPicked"));
			// The character's own part, read live: spent already (by a second window or a second press), or
			// at full HP since the window opened. With followers ticked, the Recover goes ahead for them
			// alone, the way a Recover opened for followers only does; without, nothing is spent.
			const max = await this._stonetopCharacter.computedMaxHp();
			if (self) {
				const selfBlocked = this.actor.getFlag(STONETOP_SCOPE, "recover.spent") ? "lockedHint"
					: this._stonetopCharacter.hp >= max ? "fullHpHint" : null;
				if (selfBlocked && !picked.length) return void ui.notifications?.warn(game.i18n.localize(`stonetop.specialMoves.recover.${selfBlocked}`));
				if (selfBlocked) self = false;
			}
			// The followers ticked, worked out as the window's were (recoverFollowerPlan) but read again now: one
			// healed meanwhile is not paid for. restFollowers reads them again at the heal, since a carer or payer
			// may take minutes to answer in between.
			const plan = recoverFollowerPlan(this.actor, picked.length ? await hurtFollowerBodies(this.actor) : [], { ids: picked });
			// A body whose Recover is spent (by a second window meanwhile) is left out until it takes more damage
			// (audit ROAD-4, the user's ruling E10), and said so.
			if (plan.locked.length) {
				ui.notifications?.warn(game.i18n.format("stonetop.specialMoves.recover.followersLocked", { names: joinNames(plan.locked.map(b => b.name)) }));
			}
			// A follower whose HP is an NPC this client cannot write needs the GM's client to heal them. With no
			// GM here they are left out now, before a use is spent on a heal that could not land.
			if (plan.waiting.length) {
				ui.notifications?.warn(game.i18n.format("stonetop.specialMoves.recover.followersNeedGm", { names: plan.waiting.map(b => b.name).join(", ") }));
			}
			const followerIds = plan.healing.map(b => b.id);
			if (!self && !followerIds.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.nothingPicked"));
			// Followers pay out of their own food first (plan.foodPays); only what it can't cover falls to a pack.
			const foodPays = plan.foodPays;
			const uses = (self ? 1 : 0) + followerIds.length - foodPays;
			// Whose purse: this character's, or the payer's, read live either way.
			const payerActor = payer && uses > 0 ? (game.actors?.get?.(payer.id) ?? null) : null;
			if (payer && uses > 0 && !payerActor) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint"));
			const purseOwner = payerActor?.typedActor ?? this._stonetopCharacter;
			// Out of the purse picked first, then the owner's others (supply-cost.js#spreadSupplySpend, audit ROAD-7).
			const livePurse = () => uses <= 0
				|| !!spreadSupplySpend(purseOwner.supplyPurses(SUPPLY_PURPOSE.RECOVER).eligible, { slug: purse?.slug ?? null, n: uses });
			if (!livePurse()) {
				return void ui.notifications?.warn(uses > 1
					? game.i18n.format("stonetop.specialMoves.recover.notEnoughSupplies", { uses })
					: game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint"));
			}
			let paid = null;
			let kept = null;
			let wounds = { update: {}, stabilized: [] };
			if (self && care) {
				if (care.stock) {
					const answer = await payHealersArtsStock({ carer: game.actors?.get(care.carer.id), patient: this.actor, sourceKey: care.sourceKey });
					if (!answer) {
						ui.notifications?.warn(`${care.carer.name}'s Stock could not be spent, so nothing was. Recover again without it, or once it can be.`);
						return;
					}
					if (answer.declined) {
						kept = answer;
						ui.notifications?.info(answer.unanswered
							? `No answer came about ${care.carer.name}'s Stock, so none was spent: you recover without the extra ${HEALERS_ARTS_STOCK_HP} HP, and your wounds are not stabilized.`
							: `${care.carer.name} kept their Stock: you recover without the extra ${HEALERS_ARTS_STOCK_HP} HP, and your wounds are not stabilized.`);
					} else {
						paid = answer;
						wounds = this._stonetopCharacter.stabilizeOpenWoundsUpdate();
					}
				}
			}
			// Asking the carer can take a while (and working out the max is awaited too), so a camp or a
			// second window may have spent the last use or the Recover itself meanwhile: checked again,
			// so a Recover is never made for free. A Stock already paid is gone by then, so the warning
			// says so for the table to settle.
			const stockGone = why => (paid ? `${why} ${care.carer.name}'s Stock was already spent.` : why);
			if (!livePurse() || (self && this.actor.getFlag(STONETOP_SCOPE, "recover.spent"))) {
				const why = livePurse() ? game.i18n.localize("stonetop.specialMoves.recover.lockedHint") : game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint");
				ui.notifications?.warn(stockGone(why));
				return;
			}
			// A Vessel tending their own Recover can pay the Stock in their own blood (2d4 HP), and that can
			// drop them to 0 HP and onto Death's Door: "A character disabled this way can't save themselves"
			// (Book I p.240), so the Recover the payment was for is refused now, the Stock already gone.
			const dying = this._dyingHint();
			if (dying) {
				ui.notifications?.warn(stockGone(dying.text));
				return;
			}
			// Someone else's supplies (p.246), paid before anything here is written: through their own player
			// when it is theirs to decide (supply-payer.js). Kept, unanswered or unpayable, nothing is healed.
			// Otherwise this character's own, read as the purse is now, into the one write below.
			const own = payerActor || uses <= 0 ? null : ownSupplySpend(this._stonetopCharacter, { slug: purse?.slug ?? null, n: uses, purpose: SUPPLY_PURPOSE.RECOVER });
			if (!payerActor && uses > 0 && !own) return void ui.notifications?.warn(stockGone(game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint")));
			// Asking the payer can take a while too, and meanwhile a second window may have made this Recover, or
			// a blow may have put this character on Death's Door ("can't save themselves", Book I p.240). The payer's
			// turn checks that just before it pays (recoverRefusal): refused, it pays for the followers alone.
			const paidBy = payerActor
				? await this._payOnBehalf(payerActor, { slug: purse?.slug ?? null, n: uses, kept: stockGone, recover: { self } })
				: null;
			const spentRow = payerActor ? paidBy?.row : own?.row ?? null;
			if (uses > 0 && !spentRow) return;
			// The followers' share, out of their own food, read live at the write; each eats their own first
			// (follower-rest.js#recoverFoodOf: those travelling and those healed, never one who stayed home unhurt).
			const foodNow = foodPays > 0 ? recoverFoodOf(this.actor, plan.healing) : null;
			const foodLeft = foodNow ? Math.max(0, foodNow.held - foodPays) : 0;
			// Eaten meanwhile (a camp, another Recover): the pack has paid already, so the uses the food no longer
			// holds are heals nobody paid for, and that many followers go without, the last ticked first.
			const foodShort = foodNow ? Math.max(0, foodPays - foodNow.held) : 0;
			const healIds = foodShort ? followerIds.slice(0, Math.max(0, followerIds.length - foodShort)) : followerIds;
			const fed = plan.healing.filter(b => healIds.includes(b.id));
			if (foodShort) {
				const unfed = plan.healing.filter(b => !healIds.includes(b.id));
				ui.notifications?.warn(game.i18n.format("stonetop.specialMoves.recover.followersFoodShort", {
					names: joinNames(unfed.map(b => b.name)), count: unfed.length === 1 ? "was" : "were",
				}));
			}
			if (paidBy?.refused) {
				ui.notifications?.warn(stockGone(paidBy.refused));
				self = false;
			}
			// Checked again here as well, for the moment the payer's answer took to come back. The uses are gone
			// by then, so the warning says so, and any followers they paid for are still healed.
			if (self && payerActor) {
				const why = recoverRefusal(this.actor, { self: true });
				if (why) {
					ui.notifications?.warn(stockGone(`${why} ${payerActor.name}'s supplies were already spent.`));
					if (!healIds.length) return;
					self = false;
				}
			}
			// Read after any Stock was paid, for the reasons above.
			const oldHp = this._stonetopCharacter.hp;
			const newHp = self ? recoverHeal({
				base, hp: oldHp, max, wis: care ? care.carer.wis : null, stock: !!paid, slow: !!slow,
			}).newHp : oldHp;

			// One write, named for the ledger: the supply spent and the HP, lock and wounds alike ("via Recover").
			// A payer's uses were their own write; a Recover for followers alone leaves this character's HP be.
			const update = {
				...(own?.update ?? {}),
				...(foodNow ? foodNow.leaving(foodLeft, recoverFoodEaters(fed)) : {}),
				...(self ? {
					"system.attributes.hp.value": newHp,
					"flags.stonetop-pwd.recover.spent": true,
					...wounds.update,
				} : {}),
			};
			if (Object.keys(update).length) await this.actor.update(update, { stonetopMove: "Recover" });
			// The followers, by the same 4+Prosperity, as read above (follower-rest.js: their boxes in one write),
			// and a carer's WIS on top for each (Healer's Arts, the user's ruling E11; never less than nothing).
			const followerWis = care ? Math.max(0, Math.trunc(Number(care.carer.wis) || 0)) : 0;
			// Each body healed has had its Recover until it takes more damage (audit ROAD-4, E10): `lock` writes that
			// in the same update as their boxes.
			const healed = healIds.length
				? await restFollowers(this.actor, healIds, { heal: base + followerWis, moveName: "Recover", lock: true })
				: [];

			const rows = spentRow ? [spentRow] : [];
			if (foodNow) {
				const whose = followerFoodWhose(foodNow.label);
				// Whose food went, named as the window named the bodies (camp-store.js#followerFoodOf `eaten`).
				const names = new Map(plan.healing.filter(b => !b.card).map(b => [b.id, b.name]));
				const from = whose === "followers"
					? followersFoodFromText(foodNow.eaten(foodLeft, recoverFoodEaters(fed), names))
					: "";
				rows.push({
					label: game.i18n.localize(`stonetop.specialMoves.recover.${whose}SuppliesRow`),
					value: game.i18n.format(`stonetop.specialMoves.recover.${whose}SuppliesSpent`, {
						uses: countOf(Math.min(foodPays, foodNow.held), "use"), left: foodLeft, from: from ? `: ${from}` : "",
					}),
				});
			}
			if (self) rows.push({ label: "HP", value: `${oldHp} → ${newHp} (+${newHp - oldHp})` });
			if (self && newHp > oldHp && slowToHeal(this.actor)) rows.push({ label: "Torment's Blessing", value: "Slow to heal: only half the HP, rounded up" });
			const followerRow = followerRestRow(healed);
			if (followerRow) rows.push(followerRow);
			if (!self && care && healed.length) {
				rows.push({ label: HEALERS_ARTS, value: `Under ${care.carer.name}'s care: +${followerWis} HP (WIS) each` });
			}
			if (self && care) {
				rows.push({ label: HEALERS_ARTS, value: `Under ${care.carer.name}'s care: +${Math.max(0, care.carer.wis)} HP (WIS)` });
				if (paid) {
					rows.push({ label: `${care.carer.name}'s Stock`, value: `${stockReceipt(paid, HEALERS_ARTS_STOCK, paid.lost)}: +${HEALERS_ARTS_STOCK_HP} HP` });
					rows.push({
						label: "Wounds stabilized",
						value: wounds.stabilized.length ? wounds.stabilized.map(w => w.text || "(unnamed wound)").join(", ") : "None open",
					});
				} else if (kept) {
					rows.push({
						label: `${care.carer.name}'s Stock`,
						value: `${kept.unanswered ? "Not answered" : "Kept"}, not spent: no extra ${HEALERS_ARTS_STOCK_HP} HP, wounds not stabilized`,
					});
				}
			}
			postMoveToChat(this.actor, "Recover", rows);

			this.render(false);
		}

		/**
		 * Recover, applied to a debility (Book I p.78, p.247): "When you tend to a debility or a problematic
		 * wound, say how. The GM will either say that it's taken care of or tell you what's required to do
		 * so (Defying Danger, expending supplies or some other resource, finding ___, Making Camp, etc.)."
		 * The same shape as tending a wound (_onWoundTend): the "how" is said aloud, and the debility clears
		 * only on the GM's "It's taken care of". Expending supplies is one requirement among many, so its box
		 * starts UNTICKED and is ticked only when the GM asks for it; paid by this character or by someone on
		 * their behalf (p.246). Neither the HP Recover's lock nor full HP stands in the way: that lock is on
		 * regaining HP ("You can't gain this benefit again"), not on tending.
		 */
		async _onTendDebility() {
			if (isUnliving(this.actor)) {
				return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.unlivingHint"));
			}
			if (this._refuseRecover()) return;
			const marked = this._stonetopCharacter.debilityChoices.filter(d => d.marked);
			if (!marked.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.noDebility"));
			const purses = this._stonetopCharacter.supplyPurses(SUPPLY_PURPOSE.RECOVER);
			const payers = supplyPayersFor(this.actor, SUPPLY_PURPOSE.RECOVER);
			const canPay = purses.total > 0 || payers.length > 0;
			const i18n = key => _esc(game.i18n.localize(`stonetop.specialMoves.recover.tend.${key}`));
			const body = `<div class="stonetop-homestead-dialog stonetop-debility-tend-form">
				<p class="stonetop-homestead-trigger"><em>${i18n("trigger")}</em></p>
				<p class="stonetop-homestead-subhead">${i18n("which")}</p>
				${marked.map((d, i) => `<label class="stonetop-supply-purse">
					<input type="radio" name="tendDebility" value="${_esc(d.key)}"${i === 0 ? " checked" : ""}>
					<span>${_esc(d.name)}</span>
				</label>`).join("")}
				<p class="stonetop-homestead-note">${i18n("gmNote")}</p>
				${canPay ? `<label class="stonetop-camp-extra"><input type="checkbox" class="stonetop-camp-extra-check" name="tendSpend"> <span>${i18n("spend")}</span></label>
					${_payWithFieldHtml(purses, payers, "Pay with")}` : ""}
			</div>`;
			// The shared chooser window (dialogs/content-picker.js, a StonetopDialog): "It's taken care of" is
			// its one button and closing it is the cancel. What was picked is read off the form at the press.
			const answer = await ContentPickerDialog.ask({
				title:       game.i18n.localize("stonetop.specialMoves.recover.tend.title"),
				buttonLabel: game.i18n.localize("stonetop.specialMoves.recover.tend.done"),
				width:       460,
				classes:     this._pastDeathWindowClasses(["stonetop", "stonetop-content-picker-dialog", "stonetop-debility-tend-dialog"]),
				body,
				read: form => {
					const spend = canPay && !!form.querySelector('[name="tendSpend"]')?.checked;
					const { purse, payer } = spend ? _chosenPayWith(form, purses, payers) : { purse: null, payer: null };
					return { key: form.querySelector('[name="tendDebility"]:checked')?.value ?? null, spend, purse, payer };
				},
			});
			if (answer) return this._applyTendDebility(answer);
		}

		/**
		 * Clear the tended debility `key`, and spend the use of supplies the GM asked for when `spend`: out of
		 * this character's `purse` in the same write, or first out of `payer`'s (supply-payer.js), where a
		 * "no" clears nothing. Everything is read again here, so a debility cleared meanwhile spends nothing.
		 */
		async _applyTendDebility({ key, spend = false, purse = null, payer = null }) {
			if (isUnliving(this.actor) || this._refuseRecover()) return;
			const debility = this._stonetopCharacter.debilityChoices.find(d => d.key === key && d.marked);
			if (!debility) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.noDebility"));
			const update = debilityData(debility.key, false);
			const rows = [{ label: game.i18n.localize("stonetop.specialMoves.recover.tend.cleared"), value: debility.name }];
			if (spend) {
				const payerActor = payer ? (game.actors?.get?.(payer.id) ?? null) : null;
				if (payerActor) {
					// The payer can take minutes to answer: the debility may be tended meanwhile (a camp, the GM, another
					// window), or this character put on Death's Door. The payer's turn checks that just before it pays.
					const paidBy = await this._payOnBehalf(payerActor, { slug: purse?.slug ?? null, n: 1, recover: { tend: debility.key } });
					const row = paidBy?.row;
					if (!row) return;
					// Read again for the moment the answer took to come back; the use is gone by then, so the card
					// says it was spent and that nothing was tended.
					const why = recoverRefusal(this.actor, { tend: debility.key });
					if (why) {
						ui.notifications?.warn(`${why} ${payerActor.name}'s supplies were already spent.`);
						postMoveToChat(this.actor, "Recover", [row, { label: game.i18n.localize("stonetop.specialMoves.recover.tend.notTended"), value: why }]);
						return;
					}
					rows.push(row);
				} else {
					const own = ownSupplySpend(this._stonetopCharacter, { slug: purse?.slug, n: 1, purpose: SUPPLY_PURPOSE.RECOVER });
					if (!own) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.noSuppliesHint"));
					Object.assign(update, own.update);
					rows.push(own.row);
				}
			}
			await this.actor.update(update, { stonetopMove: "Recover" });
			postMoveToChat(this.actor, "Recover", rows);
			this.render(false);
		}

		/**
		 * `n` uses of `payerActor`'s supplies for this character's Recover or tended debility, "on their behalf"
		 * (Book I p.246), paid before anything here is written: through the payer's own player when it is
		 * theirs to decide (supply-payer.js#payOthersSupplies). `recover` is what they pay for, checked in the
		 * payer's turn (healers-arts.js#recoverRefusal). Answers `{row, refused}`: the chat row that says what
		 * was paid, and why the character's own part was refused when the uses paid for their followers alone.
		 * Null when they kept them, never answered, could not pay, or nothing could be paid for, which is said
		 * (`kept` adds what the warning must carry).
		 */
		async _payOnBehalf(payerActor, { slug = null, n = 1, kept = why => why, recover = null } = {}) {
			const answer = await payOthersSupplies({
				payer: payerActor, patient: this.actor, slug, n, purpose: SUPPLY_PURPOSE.RECOVER, moveName: "Recover", recover,
			});
			if (answer?.refused && !answer.spent) {
				ui.notifications?.warn(kept(answer.refused));
				return null;
			}
			if (!answer || answer.declined) {
				ui.notifications?.warn(kept(game.i18n.format("stonetop.specialMoves.recover.payerKept", { name: payerActor.name })));
				return null;
			}
			return { row: behalfSpendRow(payerActor.name, answer, this.actor.name), refused: answer.refused ?? null };
		}

		async _onConvalesceOpen() {
			// A Ghost or a Revenant gains nothing from Convalesce: HP, debilities, wounds and tracks alike. The
			// followers who rest with them still do, so the window is theirs alone (the user's ruling, 2026-10-27).
			const unliving = isUnliving(this.actor);
			// And for the dying, who can't save themselves (Book I p.240): said, since a press got here.
			if (this._refuseIfDying()) return;
			// Followers rest too: "A PC or follower regains HP when ... they have a few days of downtime and
			// Convalesce" (Book I p.240). Offered unticked, since which of them rested with the PC is the table's to say.
			const bodies = await hurtFollowerBodies(this.actor);
			// The Unliving with no follower to rest: said before the snapshot is built, since only the
			// character's own part reads it.
			if (unliving && !bodies.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.convalesce.unlivingHint"));
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			const hp = snapshot.vitals.hp;
			// Auspicious Birth's track among them: "Clear it when you Make Camp or Convalesce."
			const { debilities: activeDebilities, openWounds, tracks } = _ownRestNeeds(snapshot, { unliving, clears: CLEARS_ON.CONVALESCE });
			const healable   = openWounds.filter(w => w.status !== "permanent");
			const permanent  = openWounds.filter(w => w.status === "permanent");
			// The same "anything left to do" the card asks (_buildConvalesceData): a planned permanent
			// injury is listed below for its note, but does not open the window on its own.
			const outstanding = openWounds.filter(_woundKeepsConvalesceOpen);
			if (hp.value >= hp.max && activeDebilities.length === 0 && outstanding.length === 0 && tracks.length === 0 && !bodies.length) return;

			// Torment's Blessing: "all your HP" is only half of what was missing, rounded up.
			const slow  = slowToHeal(this.actor);
			const newHp = recoveredHpTo(hp.value, hp.max, slow);
			const hpRow = unliving
				? `<li>${_esc(game.i18n.localize("stonetop.specialMoves.convalesce.unlivingHint"))}</li>`
				: hp.value < hp.max
					? `<li>Recover all HP: <strong>${hp.value} &rarr; ${newHp}</strong>${slow ? " (halved, rounded up: Torment's Blessing)" : ""}.</li>`
					: `<li>HP already full.</li>`;
			const debilityRow = unliving ? ""
				: activeDebilities.length
					? `<li>Clear ${plural(activeDebilities.length, "debility", "debilities")}: <strong>${_esc(activeDebilities.map(d => d.name).join(", "))}</strong>.</li>`
					: `<li>No debilities marked.</li>`;
			const trackRow = tracks.length
				? `<li>Clear <strong>${_esc(tracks.map(t => t.name).join(", "))}</strong>.</li>`
				: "";

			// Wounds that can heal → an OPT-IN checklist (unchecked by default): healing them
			// is Convalesce's stricter "few weeks under a healer" tier, distinct from the "few
			// days" HP/debility reset above, so the player asserts it deliberately rather than
			// having it ride along on every reset. Healing keeps a wound as a scar, not deletion.
			const healSection = healable.length
				? `<div class="stonetop-convalesce-wounds">
						<p class="stonetop-homestead-subhead">Heal wounds that can heal (weeks under a healer):</p>
						<ul class="stonetop-convalesce-wound-list">
							${healable.map(w => `<li><label class="stonetop-convalesce-wound"><input type="checkbox" class="stonetop-convalesce-wound-check" name="heal" value="${_esc(w.id)}"> <span>${_esc(w.text || "(unnamed wound)")}</span></label></li>`).join("")}
						</ul>
					</div>`
				: "";
			// Permanent injuries can't heal. Split them by origin so each gets the right framing:
			// a real impairment (lost limb, shattered knee) prompts "retire or Make a Plan"; a
			// purely narrative Death's-Door mark is just carried and never gets the retire framing.
			const permRow = (w) => `<li class="stonetop-convalesce-permanent-row">
					<span class="stonetop-convalesce-permanent-text"><i class="fas fa-lock" aria-hidden="true"></i> ${_esc(w.text || "(unnamed injury)")}</span>
					<input type="text" name="plan-${_esc(w.id)}" value="${_esc(w.planNote ?? "")}" placeholder="Make a Plan to adapt (a prosthetic, learn to compensate…)">
				</li>`;
			const permBlock = (title, list) => list.length
				? `<div class="stonetop-convalesce-permanent">
						<p class="stonetop-homestead-subhead">${title}</p>
						<ul class="stonetop-convalesce-wound-list">${list.map(permRow).join("")}</ul>
					</div>`
				: "";
			// The goal input here is a quick capture; the full plan (tick-box requirements +
			// any interim penalty like "Let Fly at disadvantage until practiced") lives on the
			// wound's own edit form, so point there rather than duplicating that editor.
			const permHint = permanent.length
				? `<p class="stonetop-homestead-note">Add tick-box requirements and any interim penalty via the wound's <i class="fas fa-pencil" aria-hidden="true"></i> edit on the sheet.</p>`
				: "";
			const permSection =
				permBlock("Permanent injury: retire or Make a Plan to adapt:", permanent.filter(w => w.origin !== "deaths-door")) +
				permBlock("A lasting mark: Make a Plan to carry it, or just bring it up in play:", permanent.filter(w => w.origin === "deaths-door")) +
				permHint;

			new Dialog({
				title: "Convalesce",
				content: `<form class="stonetop-homestead-dialog stonetop-convalesce-dialog">
					<p class="stonetop-homestead-trigger"><em>When you rest for a few days, in safety and comfort…</em></p>
					<div class="stonetop-homestead-reference">
						<ul>${hpRow}${debilityRow}${trackRow}</ul>
					</div>
					${unliving ? "" : `<p class="stonetop-homestead-note"><em>When you rest for a few weeks under the care of a healer,</em> heal any problematic wounds that can heal. If you have suffered a permanent injury or impairment, either retire or Make a Plan to adapt to it.</p>`}
					${healSection}
					${permSection}
					${restFollowersHtml(bodies, { legend: game.i18n.localize("stonetop.specialMoves.convalesce.followersLegend"), gain: b => b.max })}
				</form>`,
				buttons: {
					convalesce: {
						label: "Convalesce",
						callback: (html) => {
							const healIds = html.find('input[name="heal"]:checked').map((_i, el) => el.value).get();
							// Only carry a plan note when it actually changed — the inputs are
							// pre-filled with the stored note, so an untouched permanent wound would
							// otherwise trigger a redundant wound write (and a spurious "via
							// Convalesce" ledger entry) every time HP/debilities are the real point.
							const planNotes = {};
							for (const w of permanent) {
								const next = (html.find(`[name="plan-${w.id}"]`).val() ?? "").trim();
								if (next !== (w.planNote ?? "")) planNotes[w.id] = next;
							}
							// The HP is worked out again at the press, from the hit points then (see _applyConvalesce).
							this._applyConvalesce({ debilities: activeDebilities, tracks, healable, healIds, planNotes, followers: _chosenRestFollowers(html) });
						},
					},
					cancel: { label: "Cancel" },
				},
				default: "convalesce",
				render: bringDialogToFront,
			}, { width: 480, classes: this._pastDeathWindowClasses(["dialog", "stonetop", "stonetop-convalesce-dialog"]) }).render(true);
		}

		// `tracks`: the marked background tracks Convalesce clears (background-tracks.js), in the same write.
		//
		// The HP is read LIVE, with the computed max, at the press rather than when the window opened:
		// a heal or a blow landing in between would otherwise be written over by a number worked out
		// before it (and a Thrall's halved "all your HP" could then LOWER them).
		// `followers`: the follower bodies ticked to rest back to their max with them (follower-rest.js).
		async _applyConvalesce({ debilities, tracks = [], healable = [], healIds = [], planNotes = {}, followers = [] }) {
			// Dying since the window opened: they can't save themselves (Book I p.240).
			if (this._refuseIfDying()) return;
			// Unliving, now or since the window opened: the rest does THEM no good at all, so only the followers
			// ticked are rested (the user's ruling, 2026-10-27), and with none ticked nothing is written.
			const unliving = isUnliving(this.actor);
			if (unliving) {
				if (!followers?.length) return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.convalesce.unlivingHint"));
				debilities = [];
				tracks = [];
				healIds = [];
				planNotes = {};
			}
			const oldHp = this._stonetopCharacter.hp;
			let newHp = oldHp;
			if (!unliving) {
				// Torment's Blessing: "all your HP" is only half of what was missing, rounded up.
				newHp = recoveredHpTo(oldHp, await this._stonetopCharacter.computedMaxHp(), slowToHeal(this.actor));
				const update = { "system.attributes.hp.value": newHp };
				// Walk It Off's box among them (walk-it-off.js), cleared as a debility is.
				for (const d of debilities) Object.assign(update, debilityData(d.key, false));
				Object.assign(update, clearTracksData(tracks, STONETOP_SCOPE));
				await this.actor.update(update, { stonetopMove: "Convalesce" });
			}

			// Heal checked wounds (→ scars) and stamp any Make-a-Plan notes, in one write.
			const hasPlanNotes = Object.keys(planNotes).length > 0;
			if (healIds.length || hasPlanNotes) {
				await this._stonetopCharacter.convalesceWounds({ healIds, planNotes });
			}
			const healedNames = healIds.map(id => {
				const w = healable.find(x => x.id === id);
				return w?.text || "a wound";
			});

			const rows = [];
			if (newHp > oldHp)       rows.push({ label: "HP", value: `${oldHp} → ${newHp} (+${newHp - oldHp})` });
			if (debilities.length)   rows.push({ label: "Debilities cleared", value: debilities.map(d => d.name).join(", ") });
			if (tracks.length)       rows.push({ label: "Cleared", value: tracks.map(t => t.name).join(", ") });
			if (healedNames.length)  rows.push({ label: `${plural(healedNames.length, "Wound")} healed`, value: healedNames.join(", ") });
			// The followers who rested with them, back to their max through the one follower HP writer.
			const followerRow = followers?.length ? followerRestRow(await restFollowers(this.actor, followers, { moveName: "Convalesce" })) : null;
			if (followerRow)         rows.push(followerRow);
			if (!rows.length)        rows.push({ label: "Convalesce", value: "Rested in safety and comfort." });
			postMoveToChat(this.actor, "Convalesce", rows);

			this.render(false);
		}

		/**
		 * MAKE CAMP (expedition move, Book I p.334), made around one fire by everyone sitting at it.
		 *
		 * The camp is shared: its window is open on every client at the fire, each player shares food
		 * from their own pack and picks their own night, and whoever opened the camp settles it for
		 * everyone. All of that lives in module/camp/, with camp-flow.js as the way in; the sheet only
		 * says whose Make Camp this is.
		 */
		_onMakeCampOpen() {
			return openMakeCamp(this.actor);
		}

		/**
		 * STRUGGLE AS ONE (expedition move, Book I p.78 and p.328), rolled by the whole party at once.
		 * The GM calls it; a player asks the GM to. It all lives in module/struggle/, with
		 * struggle-flow.js as the way in.
		 */
		_onStruggleAsOne() {
			return openStruggleAsOne(this.actor);
		}

		/**
		 * The followers who could roll alongside this character in a Struggle as One: every card that
		 * takes orders (p.462) and is not dead, in the shape the struggle's setup reads. Built from the
		 * same cards the Followers tab draws, so a follower's name, tags and exceptional flag are the
		 * ones the Order button would use.
		 */
		async orderableFollowers() {
			return (await this._followerCards())
				.filter(card => card?.ftype && card.canOrder && !card.dead)
				.map(card => ({
					ftype:       card.ftype,
					slug:        card.slug ?? "",
					name:        card.orderName,
					img:         card.storedImg ?? card.img ?? "",
					tags:        [...(card.orderTags ?? []), ...(card.orderMoves ?? [])],
					exceptional: !!card.exceptional,
					isGroup:     !!card.isGroup || card.groupHpMax != null,
					party:       !!card.party,
				}));
		}

		/**
		 * One follower card's HP box as the Followers tab draws it, `{max, current}`, or null for no such
		 * card. Built from the same cards and the same move bonuses a render uses, so the max is the HP
		 * input's own `max` (the stat override, Beast of Legend's +4) and an unset HP reads full. For a
		 * reader outside the tab that raises the box (Bath of Healing Light, invocation-apply.js).
		 */
		async followerCardHp(ftype, slug = "") {
			const card = (await this._followerCards()).find(c => c?.ftype === ftype && (c.slug ?? "") === (slug ?? ""));
			if (!card || typeof card.hpMax !== "number") return null;
			return { max: card.hpMax, current: card.hpCurrent };
		}

		/**
		 * One follower card's drag snapshot (`_followerDragSnapshot`), or null for no such card: the card's
		 * finished numbers, for a reader with the Followers tab closed. The GM's client giving a recruited
		 * NPC their follower's stats reads it (recruited-npc-stats.js), and so does the sweep that does the
		 * same for followers recruited before that existed (migration/recruited-npc-stats.js).
		 */
		async followerDragSnapshot(ftype, slug = "") {
			const card = (await this._followerCards()).find(c => c?.ftype === ftype && (c.slug ?? "") === (slug ?? ""));
			return card ? _followerDragSnapshot(card, this.actor) : null;
		}

		/**
		 * Every follower card's drag snapshot, keyed `${ftype}:${slug}`, from ONE build of the cards: for
		 * a reader that wants several (the recruited-NPC sweep), which would otherwise rebuild every card
		 * once per follower it asks about.
		 */
		async followerDragSnapshots() {
			return _followerDragSnapshots(await this._followerCards(), this.actor);
		}

		/**
		 * Every follower card as the Followers tab draws it, one flat list, for a reader with the tab
		 * closed: the same cards, the same move bonuses, and the crew a learned Crew borrows (crewSource)
		 * and the companion a learned Animal Companion does (companionSource).
		 */
		async _followerCards() {
			const playbookDoc = await this._stonetopCharacter.playbook();
			const crewDef = await this._stonetopCharacter.crewSource(playbookDoc);
			const companionDef = await this._stonetopCharacter.companionSource(playbookDoc);
			const { crewStats, companionBonuses } = await this._stonetopCharacter.followerCardBonuses(playbookDoc, crewDef);
			return this._flatFollowerCards(this._buildFollowersData(playbookDoc, null, crewStats, companionBonuses, crewDef, companionDef));
		}

		/**
		 * Every follower card this character has, flat, as the Followers tab draws them, from a snapshot
		 * and playbook the caller already has (the print pages, print/print-document.js): the snapshot carries the
		 * crew and companion bonuses and sources the tab's render reads, so they are not worked out twice.
		 * The cards carry the sheet's own edit and fold state too, which such a reader ignores.
		 */
		followerCards(snapshot, playbookDoc) {
			const groups = this._buildFollowersData(playbookDoc, snapshot.inventory?.outfit?.prosperity ?? null,
				snapshot.crewBonuses ?? undefined, snapshot.companionBonuses ?? undefined, snapshot.crewDef, snapshot.companionDef);
			return this._flatFollowerCards(groups).filter(Boolean);
		}

		_flatFollowerCards(groups) {
			return [groups.animalCompanion, groups.crew, ...(groups.initiates ?? []), ...groups.beasts, ...groups.custom];
		}

		/**
		 * The "in the party" toggle on any follower card (follower-party.js): stored as an explicit
		 * boolean beside that kind's other flags, so a companion ticked OUT stays out though its kind
		 * defaults in. Quiet in the ledger, as the custom toggle always was (CharacterLedger.js).
		 */
		async _onFollowerPartyToggle(ev) {
			const el = ev.currentTarget;
			// The custom card's second switch, "follows the party as a whole" (p.464), names itself.
			const pathFor = el.dataset.switch === "wholeParty" ? followerWholePartyPath : followerPartyPath;
			const path = pathFor(el.dataset.ftype || "custom", el.dataset.slug ?? "");
			if (!path) return;
			await this._renderAfterOwn(this.actor.update({ [`flags.${STONETOP_SCOPE}.${path}`]: !!el.checked }));
		}

		// ── Damage die ─────────────────────────────────────────────────────────────
		// Hand-editing the Damage field. It has to end up as a "d#" the roller can use, so
		// loose spellings are tidied ("8", "D8", "1d8" → "d8") and anything that isn't a
		// single die is refused with the old value put back rather than half-saved. Typing
		// the playbook's own die, or clearing the field, drops the override so the die
		// follows the playbook (and its move bonuses) again.
		async _onDamageDieEdit(ev) {
			const el = ev.currentTarget;
			if (!this.isEditable) return;
			const typed = String(el.value ?? "").trim();
			const base  = el.dataset.damageBase || null;
			if (typed) {
				const die = normalizeDamageDie(typed);
				if (!die) {
					ui.notifications?.warn(`"${typed}" isn't a damage die: write a single die, like d8.`);
					el.value = this.actor.system?.attributes?.damage?.value ?? base ?? "";
					return;
				}
				await this._renderAfterOwn(this._stonetopCharacter.setDamageDieOverride(die === base ? "" : die, { base }));
			} else {
				await this._renderAfterOwn(this._stonetopCharacter.setDamageDieOverride("", { base }));
			}
		}

		// ── Current HP, never over the max ─────────────────────────────────────────
		// "Your current HP can never go higher than your max" (Book I p.53). The HP box is a named
		// input, so a typed number reaches the document through the form's own submit; it is capped
		// here at the max this render worked out (_computedMaxHp, 0 with no playbook: nothing to cap
		// against). The box is put right too, so it never shows a number that was not saved. A cap is
		// not damage taken, even where it takes an old number over a fallen max down (HP_CEILING_OPTION).
		_getSubmitData(updateData = {}) {
			const data = super._getSubmitData(updateData);
			const path = "system.attributes.hp.value";
			const max = Number(this._computedMaxHp) || 0;
			this._hpCapped = false;
			if (max > 0 && data && path in data && Number(data[path]) > max) {
				data[path] = max;
				this._hpCapped = true;
				const input = this.form?.querySelector?.(`input[name="${path}"]`);
				if (input) input.value = String(max);
			}
			return data;
		}

		async _updateObject(event, formData) {
			// A level typed by hand moves the sacred pouch's max just as a level-up does, so it is
			// settled the same way (withPouchSettled): the new room arrives empty, a smaller pouch
			// loses empty space first (the user's rulings). Only when the level really changed, since the
			// form submits on every field.
			const level = formData?.["system.attributes.level.value"];
			const levelMoved = level !== undefined
				&& Number(level) !== Number(this.actor?.system?.attributes?.level?.value);
			const save = () => this._saveForm(event, formData);
			return levelMoved && this._stonetopCharacter ? this._stonetopCharacter.withPouchSettled(save) : save();
		}

		async _saveForm(event, formData) {
			if (!this._hpCapped) return super._updateObject(event, formData);
			this._hpCapped = false;
			if (!this.object?.id) return;
			return this.object.update(formData, { [HP_CEILING_OPTION]: true });
		}

		// ── Max HP ─────────────────────────────────────────────────────────────────
		// Hand-editing the max-HP field. The number in the box is derived (playbook + move
		// bonuses - a Thrall's Marks), so the difference between it and what was typed is what
		// gets stored: that way a soul-wound taken at level 3 is still the same wound at level
		// 8, instead of pinning max HP to a number the character has since outgrown. Typing the
		// derived number back in clears the adjustment. Blank or nonsense puts the old value
		// back rather than half-saving.
		async _onMaxHpEdit(ev) {
			const el = ev.currentTarget;
			if (!this.isEditable) return;
			const typed = Number(String(el.value ?? "").trim());
			const base  = Number(el.dataset.hpBase) || 0;
			if (!Number.isFinite(typed) || String(el.value ?? "").trim() === "" || typed < 1) {
				if (String(el.value ?? "").trim() !== "") {
					ui.notifications?.warn("Max HP has to be a whole number of 1 or more.");
				}
				// Back to the number this field was RENDERED with, which `defaultValue` still holds
				// however much has been typed over it since. NOT `system.attributes.hp.max`: getData
				// mirrors the computed max into the render context, so the box shows the real number
				// while the persisted field is the stale one — reverting to that showed a Heavy with
				// move bonuses their level-1 max and then left it there, since this branch returns
				// without a re-render to put it right.
				el.value = el.defaultValue || String(base || "");
				return;
			}
			await this._renderAfterOwn(this._stonetopCharacter.setMaxHp(typed, { base }));
		}

		// ── Armor ──────────────────────────────
		// Hand-editing the armor field, on exactly the terms the max-HP field above uses: the
		// number in the box is derived from carried gear and move bonuses, so what gets stored
		// is the DIFFERENCE between it and what was typed. That way a boon or a curse keeps its
		// size when the gear underneath it changes, instead of pinning a total the next equip
		// would fight. Typing the derived number back in clears the adjustment; blank or
		// nonsense puts the rendered value back rather than half-saving.
		async _onArmorEdit(ev) {
			const el = ev.currentTarget;
			if (!this.isEditable) return;
			const raw = String(el.value ?? "").trim();
			const typed = Number(raw);
			if (!Number.isFinite(typed) || raw === "" || typed < 0) {
				if (raw !== "") ui.notifications?.warn("Armor has to be a whole number of 0 or more.");
				// `defaultValue` is what this field was RENDERED with, which is the derived total;
				// the persisted field is only a mirror of it and can lag a render behind.
				el.value = el.defaultValue || "0";
				return;
			}
			await this._renderAfterOwn(this._stonetopCharacter.setArmor(typed));
		}

		// Walk It Off: "When you'd mark a debility, you can mark this move instead". A box ticked on
		// the sheet while the move is learned and clear is held back from the form's save and asked
		// about (walk-it-off.js#askWalkItOffInstead); the answer is marked through markDebility, the
		// seam every other "mark a debility" goes through. Decided before the first await, since the
		// form's own change handler runs as soon as this one returns. Unticking, and a character
		// with nothing to stand in, save as the form always did.
		//
		// Auspicious Birth (the Lightbearer's background): "When one of your moves has you mark a
		// debility, you may mark this background's circle instead, to no ill effect." A hand tick can be
		// the GM's "mark a debility" or one of the character's moves, so with the circle clear the player
		// is asked which (_askAuspiciousBirthInstead), and the circle is marked through markDebility as the
		// moves offering it mark it (StonetopCharacter#debilityMarkChoices). Asked AFTER Walk It Off,
		// which answers for any debility however it came: the circle's question comes up only while the
		// player still means to mark the debility itself. Closing either window marks nothing.
		_onDebilityBoxTick(ev) {
			const el = ev.currentTarget;
			if (!el.checked || !this.isEditable) return;
			const key = String(el.name ?? "").split(".")[4];
			const model = this._stonetopCharacter;
			const choices = model.debilityChoices;
			const debility = choices.find(d => d.key === key && !d.standIn);
			if (!debility) return;
			const walkItOff = choices.some(d => d.standIn && !d.marked);
			const circle = model.debilityMarkChoices.find(d => d.circle && !d.marked) ?? null;
			if (!walkItOff && !circle) return;
			ev.stopPropagation();
			el.checked = false;
			(async () => {
				let chosen = walkItOff ? await askWalkItOffInstead(debility) : key;
				if (chosen === key && circle) chosen = await this._askAuspiciousBirthInstead(debility, circle.key);
				if (chosen) await model.markDebility(chosen);
				else this.render(false);
			})().catch(err => console.error("Stonetop | marking a debility failed", err));
		}

		/**
		 * A debility box about to be ticked by hand while the Auspicious Birth circle is clear: did one of
		 * the character's moves have them mark it? Resolves to `circleKey` (mark the circle instead), the
		 * debility's own `key`, or null when the window is closed without an answer.
		 */
		async _askAuspiciousBirthInstead({ key, name }, circleKey) {
			const instead = await confirmOutcome({
				title:   localize("stonetop.invocations.circleAskTitle"),
				content: `<p>${format("stonetop.invocations.circleAsk", { debility: `<strong>${escHtml(name)}</strong>` })}</p>`,
				yes:     { label: localize("stonetop.invocations.circleAskYes"), icon: "fa-sun" },
				no:      { label: localize("stonetop.invocations.circleAskNo"), icon: "fa-heart-crack" },
				defaultYes: true,
			});
			if (instead === null) return null;
			return instead ? circleKey : key;
		}

		/**
		 * Mirror the computed max HP and armor onto the persisted `hp.max` and `armor`.
		 *
		 * The stored field is stale by design (StonetopCharacter#computedMaxHp sets out why) and
		 * this sheet never reads it — getData mirrors the computed number into the render context
		 * instead. The TOKEN reads it: `system.json` names `attributes.hp` as the primary token
		 * attribute and this system links PC prototype tokens, so the bar over a character's head
		 * is drawn from the stored max and nothing else. A Heavy whose marked moves took them to 24
		 * had a bar that showed full at 20; a Thrall whose Marks cut them to 16 had one that could
		 * never fill.
		 *
		 * Until this release the blanket form submit pushed the mirrored value back on any sheet
		 * edit, so the field converged by accident. Dropping `name` from the max input — so typing
		 * there banks a permanent adjustment rather than pinning the number — took that away and
		 * put nothing in its place.
		 *
		 * The write itself is StonetopCharacter#syncStoredVitals, the one writer of these fields
		 * (actors/character/vitals-mirror.js calls it too), handed the numbers this render already
		 * worked out. It writes only on a genuine difference, so it settles in one pass and costs a
		 * comparison on every render after that.
		 */
		async _syncStoredDerived() {
			// `isEditable` as well as ownership. Ownership alone is true in two places this must
			// not write: a character previewed inside a LOCKED compendium, where the update throws
			// and leaves one console error per render forever; and an unlinked token's sheet,
			// where it would push a stored max into that token's ActorDelta — override data for a
			// field the token was reading off the actor perfectly well. isEditable is the sheet's
			// own answer to "may this be written", and it already accounts for both.
			if (!this.actor?.isOwner || !this.isEditable) return;
			// null armor means the snapshot had none to mirror; 0 max HP, no playbook.
			await this._stonetopCharacter.syncStoredVitals({
				armor: this._computedArmor,
				unpierceable: this._computedUnpierceable,
				conditional: this._computedConditional,
				conditionalSource: this._computedConditionalSource,
				maxHp: this._computedMaxHp,
				...(this._computedGearTags ? { gearTags: this._computedGearTags } : {}),
			});
		}

		// ── Reminders (header chips) ───────────────────────────────────────────────
		// Short lines the table wants kept in view, shown beside the gear tags in the header, on roll
		// cards, on the Fight tab and in the steading's PC table (./gear-reminders.js).

		/**
		 * The header's "+" chip: swap it for a box of the same shape, in place. Enter saves (the save
		 * re-renders the sheet, which draws the new chip, and the "+" after it); Escape, or leaving it
		 * empty, puts the "+" back. Leaving it with text in it saves, so a typed line is never lost
		 * to a stray click. A save that fails leaves the box as it is, text and all, live again: Enter
		 * tries once more, Escape gives the "+" back.
		 */
		_onReminderChipAdd(ev) {
			ev.preventDefault();
			const chip = ev.currentTarget;
			const input = document.createElement("input");
			input.type = "text";
			input.maxLength = 120;
			input.className = "stonetop-reminder-chip stonetop-reminder-chip--input";
			input.placeholder = game.i18n.localize("stonetop.reminders.placeholder");
			input.setAttribute("aria-label", game.i18n.localize("stonetop.reminders.inputLabel"));
			input.dataset.tooltipText = game.i18n.format("stonetop.reminders.inputTooltip", { places: game.i18n.localize("stonetop.reminders.places") });
			input.dataset.tooltipDirection = "UP";
			let done = false;
			const finish = async save => {
				if (done) return;
				done = true;
				const text = input.value.trim();
				if (save && text) {
					// _saveReminders takes the box's tooltip down before the re-render, and the new
					// line joins the list as it stands when the write runs.
					if (!(await this._saveReminders(list => [...list, text]))) done = false;
					return;
				}
				replaceKeepingTooltip(input, chip);
				chip.focus();
			};
			input.addEventListener("keydown", e => {
				if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); finish(true); }
				else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
			});
			input.addEventListener("blur", () => finish(true));
			replaceKeepingTooltip(chip, input);
			input.focus();
		}

		async _onReminderRemove(ev) {
			ev.preventDefault();
			ev.stopPropagation();
			const index = Number(ev.currentTarget.dataset.index);
			const shown = normalizeReminders(this.actor.system?.reminders);
			if (!Number.isInteger(index) || index < 0 || index >= shown.length) return;
			// The x names a line, not a slot: by the time the write runs, a line typed into the box
			// (saved as this click blurred it) may have joined the list, or a second click on the
			// same x may already have struck it.
			const text = shown[index];
			await this._saveReminders(list => {
				const at = list[index] === text ? index : list.indexOf(text);
				return at < 0 ? null : list.toSpliced(at, 1);
			});
		}

		/**
		 * Write the reminders; resolves whether it saved (a failure is said, never thrown). `next` is
		 * the new list, or a function from the list as it stands when this write runs to the new one
		 * (null: nothing to write). Writes run one after another, so a box saved on blur and an x
		 * clicked in the same gesture each build on the other's result instead of the last one to
		 * land undoing the first. The save re-renders the header's chip row, so a tooltip open on
		 * this sheet's chips (the box, or the chip whose x was clicked) is taken down first, and put
		 * back if the save fails and leaves it under the pointer.
		 */
		_saveReminders(next) {
			const tipOn = dropTooltipWithin(this.element?.[0] ?? this.element, ".stonetop-reminder-chips");
			const write = async () => {
				const list = typeof next === "function" ? next(normalizeReminders(this.actor.system?.reminders)) : next;
				if (!list) return true;
				try {
					await this.actor.update({ "system.reminders": list });
					return true;
				} catch (err) {
					console.error("Stonetop | could not save the character's reminders", err);
					ui.notifications?.error(game.i18n.localize("stonetop.reminders.saveFailed"));
					restoreTooltip(tipOn);
					return false;
				}
			};
			const run = (this._reminderWrites ?? Promise.resolve()).then(write);
			this._reminderWrites = run.catch(() => false);
			return run;
		}

		// ── Wounds (4th harm track) ────────────────────────────────────────────────
		_woundIdFromEvent(ev) {
			return ev.currentTarget.closest("[data-wound-id]")?.dataset.woundId ?? null;
		}

		// The current wound record (freshest source) for prefilling the edit dialog, read through the
		// same normalizing the sheet rows are (wound-record.js), so a record stored with a blank id is
		// found by the stand-in id its row carries.
		_woundRecord(id) {
			return normalizeWoundList(this.actor.system?.attributes?.wounds).find(w => w.id === id) ?? null;
		}

		// Every move name the character can roll — basic, expedition, playbook,
		// cross-playbook, "other" (both the flat list and any custom category groups),
		// love letters, post-death. A superset of actor.items, since basic/expedition
		// moves aren't embedded documents. Sourced from the same snapshot the sheet
		// renders, so a stored reminderMove matches the moveName that rollStat passes when
		// that move is rolled (that's what the echo keys on).
		_woundReminderMoveNames(snapshot) {
			const names = new Set();
			for (const m of _movelistMoves(snapshot?.movelist, { loveLetters: this.actor.isOwner })) if (m?.name) names.add(m.name);
			return [...names].sort((a, b) => a.localeCompare(b));
		}

		async _onWoundAdd() {
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			return this._openWoundDialog({ isNew: true, moveNames: this._woundReminderMoveNames(snapshot) });
		}

		// Pressing a wound's name on the sheet: a window that says what the wound is and offers what
		// can be done with it. Not buttons revealed beside the wound on hover: showing them reflowed the
		// comma-separated line under the pointer. Tend is offered for a problematic wound only, and only
		// while Recover is open to them (_canTendWounds).
		async _onWoundOpen(id) {
			const wound = this._woundOrWarn(id);
			if (!wound) return;
			const status = woundShownStatus(wound);
			const content = `<p class="stonetop-wound-menu-status stonetop-wound-menu-status--${status}"><i class="fas ${WOUND_STATUS_GLYPH[status]}" aria-hidden="true"></i> ${_esc(WOUND_STATUS_LABEL[status])}</p>`
				+ woundDetailsHtml(woundDetails(wound), "stonetop-wound-menu-detail", "p");
			const canTend = !wound.healed && wound.status === "problematic" && this._canTendWounds(this.isEditable);
			const choice = await askWithButtons({
				title:   wound.text || "Wound",
				content,
				buttons: [
					...(canTend ? [{ key: "tend", label: "Tend to it (Recover)", icon: "fa-hand-holding-heart", value: "tend" }] : []),
					{ key: "edit",   label: "Edit the wound",   icon: "fa-pencil", value: "edit" },
					{ key: "remove", label: "Remove the wound", icon: "fa-trash",  value: "remove", className: "stonetop-dialog-btn--danger" },
				],
				classes: ["stonetop-wound-menu-dialog", "stonetop-ask--pairs"],
			});
			if (choice === "tend")   return this._onWoundTend(id);
			if (choice === "edit")   return this._onWoundEdit(id);
			if (choice === "remove") return this._onWoundRemove(id);
		}

		// The stored wound a row names. Gone since the sheet drew it (removed from another window):
		// say so, rather than open an empty editor whose Save would quietly go nowhere, or tend nothing.
		_woundOrWarn(id) {
			if (!id) return null;
			const wound = this._woundRecord(id);
			if (!wound) ui.notifications?.warn("That wound is no longer on the sheet.");
			return wound;
		}

		async _onWoundEdit(id) {
			const wound = this._woundOrWarn(id);
			if (!wound) return;
			const snapshot = await this._stonetopCharacter.buildSnapshot();
			return this._openWoundDialog({ isNew: false, wound, moveNames: this._woundReminderMoveNames(snapshot) });
		}

		// Recover, applied to one wound: "say how you tend to it," then stabilize it —
		// Recover only ever *stabilizes* (clearing any stored requirement); healing is
		// Convalesce. If the GM says it isn't handled yet, cancel and note what's still
		// required on the wound via Edit.
		_onWoundTend(id) {
			if (!id) return;
			// Tending a wound is Recover, and a Ghost or Revenant "gain[s] no benefit from ... Recover"
			// (their Unliving move). The wound's window offers no Tend to them (_canTendWounds); this is any other way in.
			if (isUnliving(this.actor)) {
				return void ui.notifications?.warn(game.i18n.localize("stonetop.specialMoves.recover.unlivingHint"));
			}
			// Nor while dying: Book I p.240, they can't save themselves; nor with a fate to choose or out of play (ROAD-6).
			if (this._refuseRecover()) return;
			const wound = this._woundOrWarn(id);
			if (!wound) return;
			const label = wound.text || "(unnamed wound)";
			const chatLabel = label;
			// No inputs: "say how" is table narration (said out loud; the trigger line
			// prompts it), and nothing here would persist a typed value. The action is a
			// single confirm — the GM says it's handled, and the wound stabilizes.
			const content = `<form class="stonetop-homestead-dialog stonetop-wound-tend-form">
				<p class="stonetop-homestead-trigger"><em>When you tend to a problematic wound, say how.</em></p>
				<p class="stonetop-wound-tend-target"><i class="fas fa-droplet" aria-hidden="true"></i> <strong>${_esc(label)}</strong></p>
				<p class="stonetop-homestead-note">The GM will say it's taken care of, or tell you what's still required. Stabilizing isn't healing — that takes Convalesce.</p>
			</form>`;

			const stabilize = async () => {
				// Re-asked at confirm: HP can drop to 0 while the dialog is open.
				if (isUnliving(this.actor) || this._refuseRecover()) return;
				await this._stonetopCharacter.updateWound(id, { status: "stabilized", requirementNote: "" }, { moveName: "Recover" });
				postMoveToChat(this.actor, "Recover", [{ label: "Wound stabilized", value: chatLabel }]);
				this.render(false);
			};

			new Dialog({
				title: "Recover: tend to a wound",
				content,
				buttons: {
					stabilize: { label: "It's taken care of", callback: stabilize },
					cancel:    { label: "Cancel" },
				},
				default: "stabilize",
				render: bringDialogToFront,
			}, { width: 460, classes: ["dialog", "stonetop", "stonetop-wound-tend-dialog"] }).render(true);
		}

		async _onWoundRemove(id) {
			const wound = this._woundOrWarn(id);
			if (!wound) return;
			const label = wound.text ? `“${wound.text}”` : "this wound";
			const ok = await confirmOutcome({
				title:   "Remove Wound",
				content: `<p>Remove ${_esc(label)} from the sheet? This deletes it entirely: to keep its fiction as a healed scar instead, edit it and tick “Healed, move to Scars.”</p>`,
				yes:     { label: "Remove the wound", icon: "fa-trash" },
				no:      { label: "Keep it" },
				classes: ["stonetop-remove-wound-dialog"],
			});
			if (!ok) return;
			await this._renderAfterOwn(this._stonetopCharacter.removeWound(id));
		}

		// Shared add/edit form — the left-rail wound editor (WoundDialog), which groups the
		// record's eight fields into four panels: the wound, its treatment, its lasting
		// effects, and the Make-a-Plan tick boxes. Status/healed are settable there as a
		// manual override; the normal path is move-gated (Recover stabilizes, Convalesce
		// heals → scar). The "Healed, move to Scars" toggle is the manual heal path (the
		// Remove dialog points here to keep a wound's fiction as a scar).
		//
		// An edit writes only the fields the player CHANGED (woundEditPatch). The window can stay
		// open a while, and a Tend, a Convalesce or a Bath of Healing Light landing meanwhile would
		// otherwise be written back over with the status and the scar box as they were at opening.
		async _openWoundDialog({ isNew, wound = null, moveNames = [] }) {
			const data = await new WoundDialog({ isNew, wound, moveNames }).promise();
			if (!data) return;
			const patch = isNew || !wound?.id ? {} : woundEditPatch(wound, data);
			const write = isNew ? this._stonetopCharacter.addWound(data)
				: Object.keys(patch).length ? this._stonetopCharacter.updateWound(wound.id, patch)
				: null;
			await this._renderAfterOwn(write);
		}

		// Stamp the character with where the player is in creation, so the GM's
		// first-session Welcome roster can show their progress. `state` is one of
		// "picker" (choosing a playbook), "onboarding" (with 1-based step + total),
		// or "exited" (closed mid-creation). Fire-and-forget — a failed write must
		// never interrupt the player's creation flow.
		_setOnboardingState(state, extra = {}) {
			// A character deleted mid-creation (its picker closing as it goes) has nothing to stamp.
			if (!globalThis.game?.actors?.has?.(this.actor.id)) return;
			this.actor.setFlag(STONETOP_SCOPE, "onboardingProgress", { state, ...extra })
				.catch(err => console.error("Stonetop | failed to record onboarding progress", err));
		}

		// Drop the progress flag once creation is finished, so the roster stops
		// showing progress for a completed character.
		_clearOnboardingProgress() {
			return this.actor.unsetFlag(STONETOP_SCOPE, "onboardingProgress").catch(() => {});
		}

		async _onNewCharacter(options = {}) {
			// Rebuilds this character from scratch, so only for one this viewer may write.
			if (!this.actor.isOwner) return;
			// Launched from the player's first-session intro (CharacterCreationDialog),
			// the sheet is still closed — `openSheetWhenDone` asks us to pop it open once
			// the player lands at the end of the flow, so they never face an empty sheet.
			// The in-sheet button leaves it false: the sheet is already on screen.
			const openSheetWhenDone = options.openSheetWhenDone ?? false;
			let sheetOpened = false;
			const openSheetOnce = () => {
				if (!openSheetWhenDone || sheetOpened) return;
				sheetOpened = true;
				this.render(true);
			};

			const openPicker = () => {
				// Did this picker hand off to onboarding? Closing it without a pick means
				// the player backed all the way out, so fall back to opening their sheet.
				let picked = false;
				this._setOnboardingState("picker");
				// Tracked against the character being built: it isn't a document sheet, so
				// nothing else would close it if that character were deleted out from under
				// the player mid-creation. See creation-flow.js.
				trackCreationFlow(new PlaybookPickerDialog(
					async (playbookDoc) => {
						picked = true;
						this._launchOnboarding(playbookDoc, { openSheetOnce, openPicker });
					},
					// Closing the picker without picking is leaving creation entirely. `actorId`
					// keeps this character's own playbook out of the cards' "Taken by" notes.
					{
						onClose: () => { if (!picked) { this._setOnboardingState("exited"); openSheetOnce(); } },
						actorId: this.actor.id,
					},
				), this.actor.id).render(true);
			};

			const existingPlaybook = this.actor.system?.playbook?.slug;

			// Resume an interrupted creation straight into onboarding at the saved page.
			// The picked playbook + selections live in client-local storage (not
			// system.playbook) because creation isn't committed until the player
			// finishes — so the character still "has no playbook" until then, which is
			// what the reload sweep in hooks/Ready.js keys off to re-offer creation.
			// We also resume when re-entered from the sheet's own button (no explicit
			// `resume`) for a still-uncommitted character that has saved progress, so a
			// player who closed the walkthrough and clicked "Create Character" again
			// continues where they left off instead of starting over and losing answers.
			if (options.resume || !existingPlaybook) {
				const snap = readOnboardingResume(this.actor);
				const playbookDoc = snap?.playbookUuid ? await fromUuid(snap.playbookUuid) : null;
				if (playbookDoc && snap?.selections) {
					this._launchOnboarding(playbookDoc, {
						openSheetOnce, openPicker,
						initialSelections: snap.selections,
						startAtStep:       snap.stepType ?? null,
					});
					return;
				}
				// A snapshot that can't be used (playbook deleted / re-imported, or no
				// selections) — drop it so a stale entry can't shadow a fresh start, then
				// fall through to a normal pick.
				if (snap) clearOnboardingResume(this.actor);
			}

			// A character who has left play (dead, lost to the GM, retired) is a record, not a
			// sheet to rebuild: a new PC is a NEW character at level 1 (Book I p.53), minted
			// through the same add/replace flow as everywhere else. This sheet stays as it is.
			if (existingPlaybook && isOutOfPlaySafe(this.actor)) {
				const answer = await askWithButtons({
					title:   localize("stonetop.newCharacter.outOfPlayTitle"),
					content: `<p>${_esc(format("stonetop.newCharacter.outOfPlayContent", { name: this.actor.name }))}</p>`,
					buttons: [
						{ key: "mint", label: localize("stonetop.newCharacter.outOfPlayMint"), icon: "fa-user-plus", value: "mint" },
						{ key: "edit", label: localize("stonetop.newCharacter.confirmEdit"),   icon: "fa-pencil",      value: "edit" },
						{ key: "keep", label: localize("stonetop.newCharacter.confirmKeep"),   icon: "fa-xmark",     value: null },
					],
					defaultKey: "keep",
					classes:    ["stonetop-new-character-confirm"],
				});
				if (answer === "mint") await createCharacterForUser(this._newCharacterPlayerId(), { folder: this.actor.folder?.id ?? null });
				else if (answer === "edit") await this._openEditCharacterOnboarding();
				return;
			}

			// A Level Up that switches playbook (the Standout's) has said so already: straight to the picker.
			if (existingPlaybook && options.switchPlaybook) {
				openPicker();
				return;
			}

			if (existingPlaybook) {
				// Says what a different playbook clears; the clearing itself runs when the new one
				// is applied (_applyPlaybookSelections → clearPlaybookData), and only if it differs.
				const answer = await askWithButtons({
					title:   localize("stonetop.newCharacter.confirmTitle"),
					content: `<p>${_esc(localize("stonetop.newCharacter.confirmContent"))}</p>`,
					buttons: [
						{ key: "new",  label: localize("stonetop.newCharacter.confirmNew"),  icon: "fa-rotate-left",  value: "new" },
						{ key: "edit", label: localize("stonetop.newCharacter.confirmEdit"), icon: "fa-pencil",  value: "edit" },
						{ key: "keep", label: localize("stonetop.newCharacter.confirmKeep"), icon: "fa-xmark", value: null },
					],
					defaultKey: "keep",
					classes:    ["stonetop-new-character-confirm"],
				});
				if (answer === "new") openPicker();
				else if (answer === "edit") await this._openEditCharacterOnboarding();
			} else {
				openPicker();
			}
		}

		// Who a new character replacing this out-of-play one is for: a player pressing it makes
		// their own; a GM makes it for the player of this one (playerOf), or unassigned when
		// nobody plays it.
		_newCharacterPlayerId() {
			if (!game.user?.isGM) return game.user?.id ?? null;
			return playerOf(this.actor)?.id ?? null;
		}

		// Open the guided onboarding for a chosen playbook, wired into the full
		// creation flow: commit on finish, step back to the picker, land on the sheet
		// when done, and keep a resume snapshot so a reload can reopen this page (see
		// _onNewCharacter's `resume`). The heavy snapshot (playbook + selections) goes
		// to cheap client-local storage; only the small page number reaches the actor
		// flag (and only on page change, not per keystroke) for the GM's roster.
		// `initialSelections` / `startAtStep` resume an interrupted creation.
		// Move name → count owned by the actor. Threaded into onboarding so a sub-choice
		// cap that grows with a move (the Blessed's sacred-pouch remarkable traits, +1 per
		// Big Magic) is correct when re-opening onboarding after taking that move.
		_ownedMoveCounts() {
			return this._stonetopCharacter.ownedMoveCounts();
		}

		// The minor arcana held across the world's characters, which the Seeker's draw leaves out
		// (seeker-collection.js#minorArcanaHeldElsewhere): this character's own last draw stays drawable.
		_heldMinorArcana() {
			const actors = game.actors?.contents ?? [...(game.actors ?? [])];
			const characters = actors
				.filter(a => a.type === "character")
				.map(a => ({ id: a.id, arcana: resolvedFlags(a)?.arcana ?? {} }));
			return [...minorArcanaHeldElsewhere(characters, this.actor.id)];
		}

		// Open the standalone sacred-pouch (possession choiceGroups) editor. `addOnly`
		// restricts it to the just-freed remarkable-trait slot (the level-up surface);
		// the default full editor (gear-tab pencil) exposes flavor + all traits.
		_openPossessionChoices(possessionSlug, { addOnly = false } = {}) {
			if (!possessionSlug) return;
			new PossessionChoicesDialog(
				this._stonetopCharacter,
				possessionSlug,
				{ onDone: () => this.render(false), addOnly },
			).render(true);
		}

		// Everything taking a move can owe at once, asked the same way by every path that grants one:
		// the Moves-tab tick, a cross-playbook pick, the Level Up, onboarding's free pick. Past the
		// pouch, a move asks only what MOVE_FOLLOW_UPS lists for it. Onboarding asks only the pouch's
		// freed trait: its walkthrough is still open and sets the followers up at their own steps.
		async _afterMoveTaken(names, { onboarding = false } = {}) {
			for (const name of [names].flat().filter(Boolean)) {
				await this._maybeOpenPossessionChoicesForMove(name);
				if (onboarding) continue;
				for (const opener of MOVE_FOLLOW_UPS.get(name) ?? []) await this[opener](name);
			}
		}

		// A box just ticked on a move's card that owes something at once (MARK_FOLLOW_UPS).
		async _afterMarkTicked(moveName, markSlug) {
			const opener = MARK_FOLLOW_UPS.get(`${moveName}:${markSlug}`);
			if (opener) await this[opener](moveName);
		}

		// After gaining a move, auto-open the possession editor if that move just freed a
		// sub-choice slot (a Blessed taking Big Magic → an additional remarkable trait).
		// Add-only: the player adds just the new trait, not re-edit the whole pouch.
		async _maybeOpenPossessionChoicesForMove(moveName) {
			const slug = await this._stonetopCharacter.possessionWithOpenChoiceFor(moveName);
			if (slug) this._openPossessionChoices(slug, { addOnly: true });
		}

		// After gaining Magnificent Specimen, open the animal companion's trait picker (its card's
		// own pencil, on the Followers tab) so its "2 additional options" are picked right away,
		// as Big Magic opens the pouch above. Only for a companion already built: one with no type
		// yet gets every option at its setup. Returns whether it opened.
		_maybeOpenCompanionTraitsForMove(moveName) {
			if (moveName !== MAGNIFICENT_SPECIMEN_MOVE) return false;
			if (!resolvedFlags(this.actor)?.animalCompanion?.type) return false;
			this._openFollowerCardEdit("animal-companion");
			return true;
		}

		// The tags an existing crew is still owed (utils/crew.js#crewTagsOwed), worked out now rather
		// than from the last render, which a level-up has just made stale.
		async _crewTagsOwedNow() {
			const char = this._stonetopCharacter;
			const playbook = await char.playbook();
			const crewDef = await char.crewSource(playbook);
			if (!crewDef) return 0;
			const sf = resolvedFlags(this.actor);
			const stats = await char._crewStatsFor(playbook, char._buildOwnedMovesMap());
			return crewTagsOwed(sf?.crew, crewDef, stats?.tagBonus ?? 0, crewBackgroundTag(playbook, crewDef, sf?.background?.selected));
		}

		// After Veteran Crew is taken or its "Select 2 new tags" box is ticked, open the crew card's
		// tag picker (its own pencil, on the Followers tab) while tags are owed, as Magnificent
		// Specimen opens the companion's. A crew never set up gets its tags at "Create your crew".
		// Returns whether it opened.
		async _maybeOpenCrewTagsForMarks(moveName) {
			if (moveName !== VETERAN_CREW_MOVE) return false;
			if (!(await this._crewTagsOwedNow())) return false;
			this._openFollowerCardEdit("crew");
			return true;
		}

		// Open one follower card's edit (its own pencil) on the Followers tab.
		_openFollowerCardEdit(ftype) {
			const section = `follower-card:${ftype}:`;
			if (!this._editingSections.has(section)) {
				this._editingSections.add(section);
				this._onSectionEditOpened(section);
			}
			this._activateTabOnRender = "followers";
			this.render(false);
		}

		// After any take of Veteran Crew: "You can also choose to reselect their Instinct and Cost"
		// (Book I p.126). Offered, never asked: the crew card opens for editing (where its Instinct and
		// Cost are picked) with a note saying why. A crew never set up gets both at "Create your crew".
		// Returns whether it was offered.
		async _offerCrewReselect(moveName) {
			if (moveName !== VETERAN_CREW_MOVE || !this.isEditable) return false;
			const char = this._stonetopCharacter;
			const crewDef = await char.crewSource(await char.playbook());
			if (!crewDef || !crewExists(resolvedFlags(this.actor)?.crew)) return false;
			this._openFollowerCardEdit("crew");
			ui.notifications?.info(game.i18n.localize("stonetop.character.followers.veteranCrewReselect"));
			return true;
		}

		// After Beast of Legend's "They develop some unique ability or trait" (Book I p.131) is picked,
		// with nothing written on the companion's card yet: open the card for it, with a note saying
		// where it goes (follower-masters.js#companionUniqueTraitOwed). Returns whether it opened.
		_maybeOpenCompanionUniqueTrait(moveName) {
			if (moveName !== BEAST_OF_LEGEND || !this.isEditable) return false;
			if (!companionUniqueTraitOwed(this.actor, resolvedFlags(this.actor)?.animalCompanion?.details)) return false;
			this._openFollowerCardEdit("animal-companion");
			ui.notifications?.info(game.i18n.localize("stonetop.character.followers.companion.uniqueOwedNotice"));
			return true;
		}

		// The resume-snapshot writer both walkthroughs share. `committed` marks answers the
		// walkthrough's Save has just written to the character, so a reload can tell a snapshot
		// that holds more than the character does from one that holds nothing new
		// (onboarding-resume.js#resumeHasUnsavedWork).
		_resumeSaver(playbookDoc) {
			return (info, { committed = false } = {}) => writeOnboardingResume(this.actor, {
				playbookUuid: playbookDoc.uuid,
				stepType:     info?.stepType ?? null,
				selections:   info?.selections,
			}, { committed });
		}

		_launchOnboarding(playbookDoc, { openSheetOnce, openPicker, initialSelections = null, startAtStep = null } = {}) {
			const saveResume = this._resumeSaver(playbookDoc);
			// Tracked against the character being built (see openPicker, and creation-flow.js).
			trackCreationFlow(new CharacterOnboardingDialog(
				playbookDoc,
				async (selections) => {
					await this._applyPlaybookSelections(playbookDoc, selections);
					await this._clearOnboardingProgress();
					clearOnboardingResume(this.actor);
					// A finished character belongs on the village roster, however they were
					// made — the first-session guide, the sidebar picker, or this sheet's own
					// "Create Character" button. Last, after the character is committed, so
					// the row points at a sheet that is actually filled in. Only the
					// completion callback files them: re-opening onboarding to EDIT a
					// finished character runs a different path (_openEditCharacterOnboarding),
					// so a GM who takes a departed player off the roster keeps them off.
					await this._addToSteadingRoster();
					await this._markCreationFinished();
				},
				{
					initialSelections,
					startAtStep,
					ownedMoveCounts: this._ownedMoveCounts(),
					restoredPickCounts: this._restoredPickCounts(playbookDoc),
					characterLevel: this.actor.system?.attributes?.level?.value ?? 1,
					retiredMoveNames: this._stonetopCharacter._retiredMoveNames(),
					retiredCreationPicks: this._stonetopCharacter.retiredCreationPickCount(),
					crewTagBonus: this._crewTagBonusBeyondCreation(),
					companionTraitBonus: this._companionTraitBonusBeyondCreation(playbookDoc),
					heldMinorArcana: this._heldMinorArcana(),
					actor: this.actor,
					onBack: openPicker,
					onSave: async (selections, info) => {
						await this._applyPlaybookSelections(playbookDoc, selections);
						saveResume({ ...info, selections }, { committed: true });
					},
					// Finishing, saving-and-closing, or closing onboarding all land the
					// player on their now-populated sheet. Back-navigation to the picker
					// suppresses this (see CharacterOnboardingDialog._goBack).
					onClose: openSheetOnce,
					// Page change: update the GM's "page X of Y" (small flag) and snapshot.
					// Stamp the chosen playbook onto the flag too — it lives only in the
					// player's local resume snapshot otherwise, which the GM can't read, so
					// the Welcome roster has no other way to name the in-progress playbook.
					onProgress: info => {
						// The slug too, so a GM can give a Seeker's major mid-creation (_seekerMajorGrantRow).
						this._setOnboardingState("onboarding", { step: info.step + 1, total: info.total, playbook: playbookDoc.name, playbookSlug: playbookDoc.system?.slug ?? "" });
						saveResume(info);
					},
					// Every edit (debounced): just the local snapshot — no network — so a
					// dropped connection mid-page still leaves the writing recoverable.
					onLiveSave: saveResume,
					// Closing mid-creation keeps the snapshot so a reload can resume here.
					onExit: info => {
						this._setOnboardingState("exited", { playbook: playbookDoc.name, playbookSlug: playbookDoc.system?.slug ?? "" });
						saveResume(info);
					},
				},
			), this.actor.id).render(true);
		}

		// File the freshly-finished character on the steading's Player Characters roster
		// and say so, since the roster is on the steading sheet rather than in front of the
		// player who just finished. Silent when there's nothing to report: already listed
		// (a re-run of creation), no steading in the world yet, or a world where the player
		// can't write it. Never throws — the helper reports its own failures to the console.
		async _addToSteadingRoster() {
			const added = await addCharacterToSteadingPlayers(this.actor);
			if (!added) return;
			const steading = getStonetopSteadingActor();
			ui.notifications?.info?.(`${this.actor.name} joins the people of ${steading?.name || "Stonetop"}.`);
		}

		// Stamp the character as really finished (onboarding-progress.js#CREATION_FINISHED_FLAG):
		// a committed playbook alone is not, because "Save & close" commits one part-way through.
		// Never throws: the character is already committed, and a failed stamp only leaves the
		// roster reading the last page the player was on.
		async _markCreationFinished() {
			try {
				await this.actor.setFlag(STONETOP_SCOPE, CREATION_FINISHED_FLAG, true);
			} catch (err) {
				console.error("Stonetop | failed to mark character creation finished", err);
			}
		}

		async _openEditCharacterOnboarding(options = {}) {
			const playbookUuid = this.actor.system?.playbook?.uuid;
			if (!playbookUuid) return;
			const playbookDoc = await fromUuid(playbookUuid);
			if (!playbookDoc) return;

			// Track live progress for the GM's Welcome roster only while creation is
			// still unfinished — re-opening onboarding to tweak a completed character
			// shouldn't make the roster claim they're mid-creation again.
			const selections = this._readSelectionsFromActor(playbookDoc);
			const trackProgress = CharacterOnboardingDialog.hasIncompleteQuestions(playbookDoc, selections);

			// The walkthrough a "Save & close" left part-way: its playbook is committed but its
			// first real Finish has not happened yet, so it lands HERE (the sheet's banner) rather
			// than in _launchOnboarding's completion. That Finish is the creation's own, and files
			// the character on the steading as _launchOnboarding's does; a character already
			// finished keeps the GM's roster edits, as before. Read as isMidCreation (no stamp AND a
			// live progress flag, which "Save & close" always leaves), not as the stamp's absence alone:
			// a character made before the stamp existed has none either, and is not being created.
			const firstFinish = isMidCreation(this.actor);

			// Part-way through, the walkthrough's answers after its last Save live only in this
			// client's resume snapshot: a player who saved, carried on, then closed the window has
			// more there than on the sheet. Pick up from the snapshot when it holds answers the
			// character does not, for this same playbook; otherwise the sheet is the newer copy
			// (it also carries anything edited on the sheet since). While unfinished, this pass
			// keeps the snapshot current the way the first pass does, so a reload resumes it too.
			let initialSelections = selections;
			let startAtStep = options.startAtStep ?? null;
			const saveResume = firstFinish ? this._resumeSaver(playbookDoc) : null;
			if (firstFinish) {
				const snap = readOnboardingResume(this.actor);
				if (resumeHasUnsavedWork(snap) && snap.playbookUuid === playbookUuid) {
					initialSelections = snap.selections;
					startAtStep = snap.stepType ?? startAtStep;
				}
			}
			const tracking = trackProgress || firstFinish;

			// Note: _applyPlaybookSelections updates the prototype token image but not
			// any already-placed tokens; those are left for the GM to sync manually.
			//
			// Tracked against the character, like the first-pass walkthrough: a delete closes it
			// rather than leaving it open over a dead actor, and a greeting can't open on top of it.
			trackCreationFlow(new CharacterOnboardingDialog(
				playbookDoc,
				async (sel) => {
					await this._applyPlaybookSelections(playbookDoc, sel);
					if (tracking) await this._clearOnboardingProgress();
					if (firstFinish) {
						clearOnboardingResume(this.actor);
						await this._addToSteadingRoster();
						await this._markCreationFinished();
					}
				},
				{
					initialSelections,
					startAtStep,
					ownedMoveCounts: this._ownedMoveCounts(),
					restoredPickCounts: this._restoredPickCounts(playbookDoc),
					characterLevel: this.actor.system?.attributes?.level?.value ?? 1,
					retiredMoveNames: this._stonetopCharacter._retiredMoveNames(),
					retiredCreationPicks: this._stonetopCharacter.retiredCreationPickCount(),
					crewTagBonus: this._crewTagBonusBeyondCreation(),
					companionTraitBonus: this._companionTraitBonusBeyondCreation(playbookDoc),
					heldMinorArcana: this._heldMinorArcana(),
					actor: this.actor,
					onSave: async (sel, info) => {
						await this._applyPlaybookSelections(playbookDoc, sel);
						saveResume?.({ ...info, selections: sel }, { committed: true });
					},
					...(tracking
						? {
							onProgress: info => {
								this._setOnboardingState("onboarding", { step: info.step + 1, total: info.total });
								saveResume?.(info);
							},
							onExit: info => {
								this._setOnboardingState("exited");
								saveResume?.(info);
							},
						}
						: {}),
					...(saveResume ? { onLiveSave: saveResume } : {}),
				},
				// no onBack ? back button is hidden
			), this.actor.id).render(true);
		}

		_logOnboardingQuestionDiagnostics(diagnostics = null) {
			if (!diagnostics || !console?.groupCollapsed) return;
			const actorName = this.actor?.name ?? "(unknown actor)";
			const incomplete = diagnostics.incomplete;
			console.groupCollapsed(
				`[Stonetop] Background question diagnostics: ${actorName} (${incomplete.length} incomplete)`,
			);
			console.info("Playbook:", diagnostics.playbook);
			console.info("First incomplete:", diagnostics.firstIncomplete ?? "none");
			if (incomplete.length) {
				console.table(incomplete.map(step => ({
					index: step.index,
					stepType: step.stepType,
					label: step.label,
					details: JSON.stringify(step.details),
				})));
			} else {
				console.info("All resume/question steps are complete.");
			}
			console.debug("All question steps:", diagnostics.steps);
			console.groupEnd();
		}

		// Restore each "either X OR Y" starting-move pick (e.g. the Heavy's Armored OR
		// Uncanny Reflexes) by the owned move's NAME — its compendium id isn't knowable
		// from the actor alone. The onboarding dialog swaps the name for the id once its
		// move list loads, so the moves step shows the choice already made rather than
		// forcing a re-pick. Keyed by choice-group index. The option the character STARTED
		// with (StonetopCharacter#startingChoiceItems), not merely the first one held: a Fox who
		// took Skill at Arms at a level-up after starting with Ambush restores Ambush, so
		// confirming the re-run changes nothing.
		_restoreOwnedMoveChoices(playbookDoc) {
			const groups = playbookDoc?.flags?.stonetop?.moves?.choices ?? [];
			const picks = {};
			this._stonetopCharacter.startingChoiceItems(groups).forEach((item, i) => {
				if (item) picks[i] = item.name;
			});
			return picks;
		}

		// Onboarding's extra mark on each move the background answers (Well Versed's "1 topic, in
		// addition to the one noted in your Background"): the option marked at 1st level
		// (StonetopCharacter#creationMarkOption), so a re-run shows it picked.
		_restoreBackgroundMoveMarks(background) {
			const out = {};
			for (const choice of background?.moveChoices ?? []) {
				const move = moveChoiceKey(choice);
				const slug = move ? this._stonetopCharacter.creationMarkOption(move) : "";
				if (slug) out[move] = slug;
			}
			return out;
		}

		// Onboarding's "pick 1" for each copy of a move creation gave (Veteran Crew's "Go mark it now",
		// creation-marks.js): the options marked at 1st level (StonetopCharacter#creationMarkOptions).
		_restoreCreationMoveMarks() {
			const out = {};
			for (const move of Object.keys(CREATION_MARK_MOVES)) {
				const picks = this._stonetopCharacter.creationMarkOptions(move);
				if (picks.length) out[move] = picks;
			}
			return out;
		}

		// The crew tags Veteran Crew's marks allow beyond onboarding's own picks (a copy taken at a
		// level-up), which onboarding adds on top of the picks it re-shows (_crewTagLimit), so a re-run
		// doesn't count creation's "Select 2 new tags" twice.
		_crewTagBonusBeyondCreation() {
			const creation = creationMarkCrewTags(this._restoreCreationMoveMarks());
			return Math.max(0, (this._crewTagBonus ?? 0) - creation);
		}

		// Onboarding's free picks as the character holds them (StonetopCharacter#creationPickItems).
		// `playbookDoc` is the playbook Item, or the StonetopPlaybook getData hands over.
		_creationPickItemsOf(playbookDoc) {
			if (!playbookDoc) return [];
			const st      = playbookDoc.flags?.stonetop;
			const choices = st ? st.moves?.choices : playbookDoc.startingMoveChoices;
			return this._stonetopCharacter.creationPickItems(playbookDoc.name, (st ?? playbookDoc).backgrounds ?? [], choices ?? []);
		}

		// The companion options onboarding's companion step allows beyond its own picks: 2 for each
		// learned Magnificent Specimen that is NOT one of those free picks (a copy taken at a level-up).
		// A free-pick Specimen is re-shown as a pick and counted there (_companionTraitLimit), so
		// un-ticking it lowers the limit.
		_companionTraitBonusBeyondCreation(playbookDoc) {
			const creationSpecimens = this._creationPickItemsOf(playbookDoc)
				.filter(item => item.name === MAGNIFICENT_SPECIMEN_MOVE).length;
			return Math.max(0, (this._companionTraitPicks ?? 0) - COMPANION_TRAIT_PICKS_PER_SPECIMEN * creationSpecimens);
		}

		// The LEARNED copies a re-run shows again as its own picks (the free picks and the either/or
		// starting moves), by name. Onboarding counts those from its selections, so they come off the
		// owned counts there (_effectiveMoveCounts) rather than count twice: a free-pick Big Magic
		// freed one extra remarkable trait, not two (Book I p.106).
		_restoredPickCounts(playbookDoc) {
			if (!playbookDoc) return {};
			const st = playbookDoc.flags?.stonetop;
			const choices = (st ? st.moves?.choices : playbookDoc.startingMoveChoices) ?? [];
			const items = [...this._creationPickItemsOf(playbookDoc), ...this._stonetopCharacter.startingChoiceItems(choices).filter(Boolean)];
			const out = {};
			for (const item of new Set(items)) {
				if (moveLearnedIn(item, this.actor.items)) out[item.name] = (out[item.name] ?? 0) + 1;
			}
			return out;
		}

		// Restore onboarding's free picks (StonetopCharacter#creationPickItems) by the owned move's
		// NAME, with the "+1 to which stat?" each stat move recorded, keyed the same way. The dialog
		// swaps both for compendium ids once its move list loads (_reconcileMoveChoices), and the
		// apply resolves any name still standing. Returns { moves, moveStatChoices }.
		// `playbookDoc` is the playbook Item, or the StonetopPlaybook getData hands over.
		_restoreCreationPicks(playbookDoc, f) {
			const picks = this._creationPickItemsOf(playbookDoc);
			const statChoices = f.improvedStatChoices ?? {};
			return {
				moves:           picks.map(item => item.name),
				moveStatChoices: Object.fromEntries(picks
					.filter(item => item.system?.cap != null && statChoices[item._id])
					.map(item => [item.name, statChoices[item._id]])),
			};
		}

		_readSelectionsFromActor(playbookDoc = null) {
			const f  = resolvedFlags(this.actor);

			// Major arcanum: use the saved flag if present, otherwise infer from owned arcana
			// cross-referenced with the background's allowed list.
			const bgSlug       = f.background?.selected ?? "";
			const backgrounds  = playbookDoc?.flags?.stonetop?.backgrounds ?? [];
			const bg           = backgrounds.find(b => b.slug === bgSlug);
			const allowedMajors = new Set(bg?.majorArcana ?? []);
			let majorArcanum   = f.arcana?.major ?? "";
			if (!majorArcanum && allowedMajors.size) {
				const ownedSlugs = f.arcana?.owned ?? [];
				majorArcanum = ownedSlugs.find(s => allowedMajors.has(s)) ?? "";
			}

			// Ranger animal companion: the type's mandatory trait (Bird/Critter "tiny",
			// Brute "tough", Predator "fierce", Steed "large") is auto-included and never
			// counts toward "pick N more", so keep it out of the editable selection — it's
			// re-added for display and is stat-neutral. Stripping here also self-heals any
			// legacy character that stored it as one of its picks.
			const acType      = f.animalCompanion?.type ?? "";
			const acTypes     = playbookDoc?.flags?.stonetop?.animalCompanion?.types ?? [];
			// A renamed option's old spelling comes back under its current label (the type's
			// `aliases`), so the re-run shows it ticked.
			const acTypeData  = acTypes.find(t => t.slug === acType) ?? null;
			const acTraits    = companionPaidTraits(acTypeData, f.animalCompanion?.traits ?? []);
			const markedSplit = splitMarkedActions(bg?.markableActions, f.background?.markedActions);
			// The background picks ticked, from the one flat `background.choices` map every background shares.
			const tickedChoices = Object.entries(f.background?.choices ?? {})
				.filter(([, v]) => v === true)
				.map(([k]) => k);

			return {
				backgroundSlug:  f.background?.selected ?? "",
				instinctValue:   f.instinct?.selected ?? "",
				appearance:      foundry.utils.deepClone(f.appearance?.selected ?? {}),
				originRegion:    f.origin?.selected ?? "",
				originPlace:     f.origin?.place ?? "",
				originAnswer:    f.origin?.answer ?? "",
				name:            this.actor.name ?? "",
				stats: (s => Object.fromEntries(
					["str","dex","con","int","wis","cha"].map(k => [k, k in s ? s[k] : null])
				))(f.onboardingStats ?? {}),
				possessions:     [...(f.possessions?.selected ?? [])],
				possessionChoices: foundry.utils.deepClone(f.possessions?.subChoices ?? {}),
				possessionChoiceTexts: foundry.utils.deepClone(f.possessions?.choiceTexts ?? {}),
				customPossession: f.possessions?.custom?.[0]?.label ?? "",
				// The write-ins after the first, which the apply keeps whatever the box says (onboardingWriteIns
				// with nothing written is exactly those): the dialog counts them, as the sheet does.
				keptWriteIns:    onboardingWriteIns("", f.possessions?.custom),
				// The free picks already taken, by NAME as the either/or picks are, so a re-run shows
				// them picked and confirming again changes nothing (see _restoreCreationPicks).
				...this._restoreCreationPicks(playbookDoc, f),
				moveChoices:     this._restoreOwnedMoveChoices(playbookDoc),
				// Only the pair onboarding gave: the step asks for exactly those. The ones learned at
				// level-up ride along as known and locked, and the apply keeps them (starting-invocations.js).
				invocations:     startingInvocations(f.invocations?.selected, f.invocations?.starting, _startingInvocationCount(playbookDoc)),
				learnedInvocations: learnedInvocations(f.invocations?.selected, f.invocations?.starting, _startingInvocationCount(playbookDoc)),
				initiates:       tickedChoices,
				// Every other background's own "choose N" list (the Would-Be Hero's Driven and Destined)
				// reads the same flat map; the dialog shows only the taken background's slugs from it. A
				// copy, since the dialog pushes onto `initiates` in place.
				backgroundPicks: [...tickedChoices],
				initiateDetails: foundry.utils.deepClone(f.initiateDetails ?? {}),
				crew: {
					name:     f.crew?.name ?? "",
					tags:     [...(f.crew?.tags ?? [])],
					instinct: f.crew?.instinct ?? "",
					cost:     f.crew?.cost ?? "",
				},
				animalCompanion: {
					type:     acType,
					kind:     f.animalCompanion?.kind ?? "",
					traits:   acTraits,
					name:     f.animalCompanion?.name ?? "",
					instinct: f.animalCompanion?.instinct ?? "",
					cost:     f.animalCompanion?.cost ?? "",
				},
				backgroundChoices: foundry.utils.deepClone(f.moves?.backgroundAnswers ?? {}),
				// Well Versed's topic beside the background's: the one marked at 1st level.
				backgroundMoveMarks: this._restoreBackgroundMoveMarks(bg),
				// Veteran Crew's "Go mark it now", the copies' picks marked at 1st level.
				creationMoveMarks: this._restoreCreationMoveMarks(),
				backgroundSetup: {
					choices:        foundry.utils.deepClone(f.background?.setupChoices ?? {}),
					texts:          foundry.utils.deepClone(f.background?.setupTexts ?? {}),
					neighborTraits: foundry.utils.deepClone(f.background?.neighborTraits ?? {}),
					neighborPicks:  foundry.utils.deepClone(f.background?.neighborPicks ?? {}),
				},
				// Only the 1st level's marks: the step asks for exactly those. The ones marked at a level-up
				// ride along as marked and locked, and the apply keeps them (StonetopCharacter#splitMarkedActions).
				markedActions:        markedSplit.starting,
				learnedMarkedActions: markedSplit.later,
				lore: {
					picks: foundry.utils.deepClone(f.lore?.counts ?? {}),
					texts: foundry.utils.deepClone(f.lore?.texts ?? {}),
				},
				arcana: {
					major:      majorArcanum,
					minorDraw:  [...(f.arcana?.minorDraw ?? [])],
					minorRoles: foundry.utils.deepClone(
						f.arcana?.minorRoles ?? { mastered: "", found: "", lead: "" }
					),
					// Stamp majorMarksFor to the restored major so getData keeps these marks
					// instead of re-defaulting them (it only resets when the major changes).
					majorMarks:    [...(f.arcana?.majorMarks ?? [])],
					majorMarksFor: majorArcanum,
				},
			};
		}

		_backgroundSetupNeighbors(backgroundSetup, selections) {
			const out = [];
			// Playbook backgrounds author a neighbor's place of origin as `origin` and
			// their trait as `trait`; the steading's Neighbors table stores these under
			// `home` and `traits` (see _onNeighborChange / the neighbors partial), so map
			// them across — the location belongs in the Home column, not Occupation.
			for (const neighbor of (backgroundSetup?.neighbors ?? [])) {
				if (!neighbor.name) continue;
				out.push({
					name: neighbor.name,
					home: neighbor.origin ?? "",
					traits: neighbor.traitKey
						? selections.backgroundSetup?.neighborTraits?.[neighbor.traitKey]?.trim() ?? ""
						: neighbor.trait ?? "",
					checked: true,
				});
			}
			for (const choice of (backgroundSetup?.neighborChoices ?? [])) {
				const selected = new Set(selections.backgroundSetup?.neighborPicks?.[choice.key] ?? []);
				for (const option of (choice.options ?? [])) {
					if (!selected.has(option.value)) continue;
					out.push({
						name: option.name ?? option.value,
						home: option.origin ?? "",
						traits: option.trait ?? "",
						checked: true,
					});
				}
			}
			return out;
		}

		/**
		 * Where a neighbor this background names already sits on the roster, or -1.
		 *
		 * An exact name-and-Home match first; failing that, someone of the same name with no
		 * Home recorded at all — a hand-added "Ennis" with an empty Home is the Ennis of
		 * Marshedge the background means, and the fill below is what finally writes his
		 * origin down. Two Ennises with two different Homes stay two people.
		 *
		 * A pointer row whose NPC has since been deleted is passed over, and that is not an
		 * oversight: it keys off its cached name with no Home ("ennis|"), so it would win the
		 * name-only match — but there is nothing left to fill in. Its Home and Traits live on
		 * an actor that is gone, and the roster renders it as unresolved either way, so
		 * matching it would quietly swallow the neighbor. Better to list a live one beside it.
		 */
		_findBackgroundNeighbor(neighbors, addition) {
			const fillable = neighbor => !isActorRow(neighbor) || !!personRowActor(neighbor);
			const key = personRowKey(addition);
			const exact = neighbors.findIndex(n => fillable(n) && personRowKey(n) === key);
			if (exact >= 0) return exact;
			const nameOnly = `${addition.name.trim().toLowerCase()}|`;
			return neighbors.findIndex(n => fillable(n) && personRowKey(n) === nameOnly);
		}

		/**
		 * A neighbor this background names is already on the roster: don't add them twice,
		 * just fill in whatever the roster left blank and tick them as known. Actor-backed
		 * rows keep Home and Traits on the NPC, so the fill has to go there — writing them
		 * onto the pointer row would store fields nothing ever reads back. Skipped without
		 * complaint when the current user can't update that NPC (a player has OBSERVER on
		 * roster NPCs, not OWNER): the person is already listed, which is the part that
		 * matters.
		 *
		 * Mutates `neighbors[idx]` in place — the caller rebases the whole array once.
		 *
		 * Traits the neighbor still wears exactly as this background filed them (`previousTraits`:
		 * the trait stored for them before this pass, Wide Wanderer's background.neighborTraits) were
		 * never touched since, so a changed answer replaces them. Traits edited since stay.
		 */
		async _fillExistingBackgroundNeighbor(neighbors, idx, addition, previousTraits = null) {
			const row = neighbors[idx];
			const actor = personRowActor(row);
			const takesTraits = current => {
				const now = String(current ?? "").trim();
				return !!addition.traits && (!now || (!!previousTraits?.trim() && now === previousTraits.trim()));
			};
			if (!actor) {
				// Legacy plain-text row: its own fields are what the roster renders. Only ever a
				// row with no actor pointer at all — _findBackgroundNeighbor refuses to match a
				// pointer row whose NPC was deleted, which would land here and write fields the
				// unresolved branch of resolvePersonRow never reads back.
				neighbors[idx] = {
					...row,
					home: addition.home || row.home || "",
					traits: takesTraits(row.traits) ? addition.traits : (row.traits || ""),
					checked: true,
				};
				return;
			}
			const update = {};
			if (addition.home && !String(actor.system?.home ?? "").trim()) update["system.home"] = addition.home;
			if (takesTraits(actor.system?.traits) && addition.traits !== actor.system?.traits) update["system.traits"] = addition.traits;
			if (Object.keys(update).length && actor.isOwner) {
				try { await actor.update(update); }
				catch (err) { console.warn("Stonetop | Could not fill in background details for", actor.name, err); }
			}
			neighbors[idx] = { ...row, checked: true };
		}

		/**
		 * File the neighbors a background names (the Ranger's Wide Wanderer names five) on the
		 * steading's roster, as the NPC actors every other roster row is backed by.
		 *
		 * Gated on the ACTOR_CREATE permission rather than on isGM: this system grants that to
		 * players once per world (Ready.js#_ensurePlayerActorCreationGrant) precisely so the
		 * actor-backed roster works for them, so whoever is at the keyboard normally creates
		 * the NPCs right here. The plain-text fallback is for a world whose GM has since
		 * revoked the permission — the row still renders (resolvePersonRow has a legacy branch)
		 * and a GM's client converts it, live on the next steading write or at their next load.
		 * See steading-people.js#onSteadingPeopleUpdate / #migrateSteadingPeople.
		 *
		 * `previousTraits`: the background.neighborTraits stored before this pass (read before it was
		 * overwritten), so a neighbor already listed takes a changed trait only while still wearing
		 * the old one (_fillExistingBackgroundNeighbor).
		 */
		async _applyBackgroundNeighbors(backgroundSetup, selections, { previousTraits = {} } = {}) {
			// A practice character's neighbors are nobody's: the steading is the campaign's (tutorial/practice.js).
			if (isPractice(this.actor)) return;
			const additions = this._backgroundSetupNeighbors(backgroundSetup, selections);
			if (!additions.length) return;
			const previousByName = new Map((backgroundSetup?.neighbors ?? [])
				.filter(n => n.name && n.traitKey)
				.map(n => [n.name, previousTraits?.[n.traitKey] ?? null]));
			const steadingActor = getStonetopSteadingActor();
			if (!steadingActor) {
				ui.notifications?.warn?.("No Stonetop steading actor was found, so background neighbors were not added.");
				return;
			}
			const stonetopSteading = steadingActor.typedActor ?? new StonetopSteading(steadingActor);
			const liveNeighbors = () => {
				const rows = (resolvedFlagProperty(steadingActor, "steading") ?? {}).neighbors;
				return Array.isArray(rows) ? rows : STEADING_DEFAULTS.neighbors;
			};
			const neighbors = foundry.utils.deepClone(liveNeighbors());
			const canCreateActors = Actor.canUserCreate?.(game.user) ?? !!game.user?.isGM;
			// What this pass changed, addressed by WHO each row is rather than by where it sat:
			// see rebasePersonRows. Every branch below awaits, and onboarding is exactly when a
			// second player is likely to be doing the same thing to the same roster.
			const filled = new Map();
			const added = [];

			for (const addition of additions) {
				if (!addition.name?.trim()) continue;
				const idx = this._findBackgroundNeighbor(neighbors, addition);
				if (idx >= 0) {
					const identity = personRowIdentity(neighbors[idx]);
					await this._fillExistingBackgroundNeighbor(neighbors, idx, addition, previousByName.get(addition.name) ?? null);
					// A one-entry queue (see rebasePersonRows), overwritten rather than appended:
					// two additions naming the same person both resolve to that one roster row, so
					// the later fill is the whole of what that row becomes.
					filled.set(identity, [neighbors[idx]]);
					continue;
				}
				if (!canCreateActors) { neighbors.push(addition); added.push(addition); continue; }
				const actor = await createPersonNpc("neighbors", addition).catch(err => {
					console.error("Stonetop | Could not create the NPC for background neighbor", addition.name, err);
					return null;
				});
				// Creation failed: fall back to the text row so the neighbor still reaches the
				// roster, and let the load-time sweep retry the conversion.
				const row = actor
					? { uuid: actor.uuid, id: actor.id, name: actor.name, checked: true }
					: addition;
				// Kept on the working copy too, so a later addition of the same name matches this
				// one instead of making a second NPC for them.
				neighbors.push(row);
				added.push(row);
			}
			await stonetopSteading.setFlags({ neighbors: rebasePersonRows(liveNeighbors(), filled, added) });
		}

		async _applyPlaybookSelections(playbookDoc, selections) {
			const slug = playbookDoc.system?.slug ?? "";
			const character = this._stonetopCharacter;
			const st = playbookDoc.flags?.stonetop ?? {};
			// "New" onto a character who already had a DIFFERENT playbook: what came with the old one
			// goes first (the confirm in _onNewCharacter said so). The same playbook clears nothing.
			const oldPlaybook = this.actor.system?.playbook;
			const newPlaybook = !oldPlaybook?.name || !_isSamePlaybook(oldPlaybook, playbookDoc);
			if (oldPlaybook?.name && newPlaybook) {
				// The GM may have given this Seeker's major during this walkthrough, and the grant sits
				// on the actor with the old playbook's flags. It is the new playbook's, so it outlives
				// the clear, or the given card is applied unlocked and a background change replaces it.
				const grant = character.seekerMajorGrant();
				await character.clearPlaybookData(oldPlaybook.name);
				const listsMajors = (st.backgrounds ?? []).some(bg => bg?.majorArcana?.length);
				if (grant && listsMajors) await character.setSeekerMajorGrant(grant);
			}
			// Read before anything below changes it: the moves the old background gave go
			// (settleBackgroundMoves), and the free picks the player didn't pick again go too. The
			// neighbor traits as filed last time, so a changed one reaches a neighbor still wearing
			// the old (_applyBackgroundNeighbors).
			const previousBackground = character.backgroundState();
			const previousNeighborTraits = foundry.utils.deepClone(resolvedFlags(this.actor).background?.neighborTraits ?? {});
			// Picks arrive as compendium ids, or by name when a re-run restored them and the moves
			// step was never opened to swap them (_restoreCreationPicks).
			const { idByName, nameById } = await character.playbookMoveIndex(playbookDoc.name);
			const pickedIds = (selections.moves ?? []).map(pick => idByName.get(pick) ?? pick);
			if (parseMovePickCount(st.moves?.startingMovesNote) > 0) {
				const keep = new Set(pickedIds.map(id => nameById.get(id)).filter(Boolean));
				await character.dropCreationPicksExcept(keep, playbookDoc.name, st.backgrounds ?? [], st.moves?.choices ?? []);
			}
			// HP starts full only with a new playbook. A re-run of the same one (tweaking a finished
			// character, or Save part-way through creation) leaves the damage they've taken.
			const updates = {
				"system.playbook": { uuid: playbookDoc.uuid, name: playbookDoc.name, slug },
				...(newPlaybook ? this._playbookHpInit(playbookDoc) : {}),
			};
			if (slug && isDefaultImg(this.actor.img)) {
				const icon = playbookAvatar(slug, playbookDoc);
				updates.img = icon;
				updates["prototypeToken.texture.src"] = icon;
			}
			const statFlagObj = {};
			for (const [key, value] of Object.entries(selections.stats ?? {})) {
				if (value !== null && value !== undefined) {
					updates[`system.stats.${key}.value`] = Number(value);
					statFlagObj[key] = Number(value);
				}
			}
			updates[`flags.${STONETOP_SCOPE}.onboardingStats`] = statFlagObj;
			await this.actor.update(updates);
			await this._carryHomebrewCopy(this.actor, playbookDoc);

			if (selections.backgroundSlug) {
				await this._stonetopCharacter.background.selectBackground(selections.backgroundSlug);
			}

			const { flagUpd, selectedBackground, backgroundSetup } =
				await this._applyCommonSelections(playbookDoc, selections);
			// Once the background AND its setup picks are stored (A Life of Crime's Burgle OR Light
			// Fingers is one): the old background's move goes, and the starting moves are granted.
			await character.settleBackgroundMoves(previousBackground);
			// And the old background's arcanum goes while untouched, and the new one's is given.
			await character.settleBackgroundArcana(previousBackground);

			// Apply-specific: create owned possession items, add moves, bg extras.
			const rawPossessions = playbookDoc.flags?.stonetop?.specialPossessions;
			// The possessions' sub-choices, written once the moves below are in: a pouch's remarkable
			// traits are capped at 1 + one per Big Magic held (setPossessionSubChoices holds them to it).
			let pendingSubChoices = [];
			if (rawPossessions) {
				const slugsToSelect = [
					...(rawPossessions.preselected ?? []),
					...(selections.possessions ?? []),
				];
				// A re-run takes back a possession the player unticked, with the gear it granted
				// (deselectPossession). Not the playbook's own gear, nor what the background hands
				// over (selected below), nor one only a move grants (the Seeker's Initiate pouch).
				const kept = new Set([
					...slugsToSelect,
					...backgroundPossessionSlugs(selectedBackground, selections.backgroundSetup?.choices),
					...this.actor.items.filter(i => i.type === "move").map(i => i.system?.crossPlaybook?.grantsPossession).filter(Boolean),
				]);
				const heldBefore = [...character.possessions.selected];
				for (const slug of heldBefore) {
					if (kept.has(slug) || (rawPossessions.options ?? []).find(o => o.slug === slug)?.grantOnly) continue;
					await character.deselectPossession(slug);
				}
				for (const slug of slugsToSelect) {
					await this._stonetopCharacter.selectPossession(slug);
				}
				// The Laboratory: "Every season, produce d4-1 uses of naphtha." Its first d4-1 is rolled when
				// this apply takes it (the user's ruling of 2026-10-18), so it does not start on a full ○○○;
				// a re-run or a Save part-way that kept it rolled already and does not roll again.
				if (laboratoryNewlySelected(heldBefore, slugsToSelect)) {
					try {
						await this.actor.update(await rollNaphthaYield(this.actor, { addTo: false }), { stonetopMove: "Laboratory" });
					} catch (err) {
						console.error("Stonetop | Could not roll the Laboratory's first naphtha:", err);
					}
				}
				// "Pick N" bundles (Weapons of war, Symbol of authority…): replace the
				// chosen sub-options wholesale, but only for possessions actually selected.
				// Replacing (not adding) drops picks the player deselected on a re-run.
				// A possession the background hands over counts too (the Standout's Veteran gets Weapons
				// of War, and picks its weapon on the possessions page): it is selected further down.
				const selectedSet = new Set([...slugsToSelect, ...backgroundPossessionSlugs(selectedBackground, selections.backgroundSetup?.choices)]);
				pendingSubChoices = Object.entries(selections.possessionChoices ?? {}).filter(([possessionSlug]) => selectedSet.has(possessionSlug));
				// Fill-in blanks written into a sub-option (the Would-Be Hero's personal token),
				// persisted for the selected possessions the same way as their picks above.
				for (const [key, value] of Object.entries(selections.possessionChoiceTexts ?? {})) {
					const [possessionSlug, choiceSlug] = key.split(":");
					if (!selectedSet.has(possessionSlug)) continue;
					if (value?.trim()) await this._stonetopCharacter.setPossessionChoiceText(possessionSlug, choiceSlug, value.trim());
				}
				// Write-in "something else (discuss with GM)" possession. Replace rather
				// than append so re-running onboarding doesn't duplicate it. Onboarding has the
				// one box, opened on the FIRST stored write-in (_readSelectionsFromActor), so
				// it rewrites only that one: any more the sheet's Inventory tab added are kept.
				await this._stonetopCharacter.setCustomPossessions(
					onboardingWriteIns(selections.customPossession, character.possessions.custom),
				);
			}
			const addedPicks = [];
			for (const compendiumId of pickedIds) {
				const added = await this._stonetopCharacter.addMove(compendiumId, { skipIfOwned: true });
				// Stamped as the free pick, so a later re-run can replace it (creationPickItems).
				const pickedName = added?.name ?? nameById.get(compendiumId);
				if (pickedName) await character.markCreationPick(pickedName);
				// A stat-increase move picked at creation (the Would-Be Hero's Improved Stat)
				// carries a "+1 to which stat?" choice made in onboarding — apply it against the
				// owned instance (freshly added or already present), bumping the chosen stat and
				// recording the pick exactly as the level-up path does. This must NOT gate on
				// addMove's return: on a re-run the move is already owned (addMove returns null)
				// and the base-stat write above just reset the stat, so gating there would drop
				// the +1. applyCreationStatChoice is idempotent (base reset first, +1 capped).
				await this._stonetopCharacter.applyCreationStatChoice(
					compendiumId, selections.moveStatChoices?.[compendiumId] ?? selections.moveStatChoices?.[pickedName],
				);
				if (added) addedPicks.push(added.name);
			}
			// The base stats written above wiped every +1 earned since creation (a level-up's Improved
			// Stat, a Potential for Greatness slot) while their records stayed. Back on, after the free
			// pick's own +1, as the character earned them.
			await character.restoreEarnedStatBonuses(Object.keys(statFlagObj));
			// "Either X OR Y" starting-move choices (e.g. the Heavy's Armored OR
			// Uncanny Reflexes) — ensureStartingMoves skips these, so add the picks and
			// drop any previously-chosen alternative so re-running doesn't leave both.
			await this._stonetopCharacter.applyStartingMoveChoices(
				playbookDoc.flags?.stonetop?.moves?.choices ?? [],
				// A restored pick is still a name until the moves step swaps it for its id.
				Object.fromEntries(Object.entries(selections.moveChoices ?? {}).map(([group, pick]) => [group, idByName.get(pick) ?? pick])),
			);
			for (const [possessionSlug, choiceSlugs] of pendingSubChoices) {
				await this._stonetopCharacter.setPossessionSubChoices(possessionSlug, choiceSlugs);
			}
			// Big Magic as the free pick frees a second remarkable trait, but the possession
			// step ran before the moves step and allowed only one. Ask for it now, as the
			// level-up and Moves-tab paths do.
			await this._afterMoveTaken(addedPicks, { onboarding: true });
			for (const slug of (selectedBackground?.extraPossessions ?? [])) {
				await this._stonetopCharacter.selectPossession(slug);
			}
			for (const choice of (backgroundSetup?.choices ?? [])) {
				const value = selections.backgroundSetup?.choices?.[choice.key];
				if (!value) continue;
				if (choice.apply === "move") {
					await this._stonetopCharacter.addPlaybookMoveByName(playbookDoc.name, value);
				} else if (choice.apply === "possession") {
					await this._stonetopCharacter.selectPossession(value);
				}
			}
			const existingSetupResources = resolvedFlagProperty(this.actor, "background.setupResources") ?? {};
			const backgroundSetupResources = {};
			for (const resource of (backgroundSetup?.resources ?? [])) {
				if (!resource.key) continue;
				backgroundSetupResources[resource.key] = existingSetupResources[resource.key] ?? resource.value ?? 0;
			}
			if (Object.keys(backgroundSetupResources).length) {
				flagUpd[`flags.${STONETOP_SCOPE}.background.setupResources`] = backgroundSetupResources;
			}

			// Seeker arcana: the Collection as this run chose it, settled against what the last run
			// (or a Save part-way) stored, so a changed major, role or draw REPLACES the old cards
			// rather than adding beside them (StonetopCharacter#settleSeekerArcana). Read here, after
			// clearPlaybookData, so a new playbook starts from nothing.
			await character.settleSeekerArcana(character.seekerCreationState(), selections.arcana);

			if (Object.keys(flagUpd).length) await this.actor.update(flagUpd);
			// Well Versed's "1 topic, in addition to the one noted in your Background", once the
			// background's answer is stored (its box is the background's, never this pick). The 1st
			// level's mark: a re-run replaces it, and the level-up marks stay (setCreationMark).
			for (const choice of (selectedBackground?.moveChoices ?? [])) {
				const move = moveChoiceKey(choice);
				const pick = move ? selections.backgroundMoveMarks?.[move] : null;
				if (pick) await character.setCreationMark(move, pick);
			}
			// Veteran Crew's "Go mark it now" (Book I p.125), one pick for each copy this creation gave,
			// once the copies are in (the budget reads them). Its 1st level's marks: a re-run replaces
			// them, a copy given back takes its pick along, and the level-up marks stay (setCreationMarks).
			const markCopies = creationMarkCopies(
				backgroundMoveNames(selectedBackground, selections.backgroundSetup?.choices),
				pickedIds.map(id => nameById.get(id) ?? id),
			);
			for (const move of Object.keys(CREATION_MARK_MOVES)) {
				const copies = markCopies.find(c => c.move === move)?.copies ?? 0;
				const picks  = (selections.creationMoveMarks?.[move] ?? []).slice(0, copies).filter(Boolean);
				if (picks.length || character.creationMarkOptions(move).length) await character.setCreationMarks(move, picks);
			}
			await this._applyBackgroundNeighbors(backgroundSetup, selections, { previousTraits: previousNeighborTraits });
			// Once the stats, moves and possessions are all in: a new playbook starts at its REAL max
			// HP, not the printed number seeded above (Book I p.53).
			if (newPlaybook) await character.startAtFullHp();
			this.render(false);
		}

		// Core of _applyPlaybookSelections (used for both "Save" and final apply).
		// Handles character-method calls (instinct, appearance, origin, name),
		// background-setup flag writes, initiates, and lore.
		// Returns { flagUpd, selectedBackground, backgroundSetup } for callers to extend.
		async _applyCommonSelections(playbookDoc, selections) {
			if (selections.instinctValue) {
				await this._stonetopCharacter.instinct.select(selections.instinctValue);
			}
			for (const [lineIdx, value] of Object.entries(selections.appearance ?? {})) {
				if (value?.trim()) await this._stonetopCharacter.appearance.select(Number(lineIdx), value.trim());
			}
			if (selections.originRegion) {
				await this._stonetopCharacter.origin.select(selections.originRegion, {
					place: selections.originPlace ?? "", answer: selections.originAnswer ?? "",
				});
			}
			if (selections.name?.trim()) {
				await this._stonetopCharacter.updateName(selections.name.trim());
			}

			const selectedBackground = (playbookDoc.flags?.stonetop?.backgrounds ?? [])
				.find(bg => bg.slug === selections.backgroundSlug);
			const backgroundSetup = selectedBackground?.setup ?? null;
			if (selectedBackground) {
				const backgroundSetupTexts    = {};
				const backgroundSetupChoices  = {};
				const backgroundNeighborTraits = {};
				for (const text of (backgroundSetup?.texts ?? [])) {
					const value = selections.backgroundSetup?.texts?.[text.key]?.trim();
					if (value) backgroundSetupTexts[text.key] = value;
				}
				for (const choice of (backgroundSetup?.choices ?? [])) {
					const value = selections.backgroundSetup?.choices?.[choice.key];
					if (value) backgroundSetupChoices[choice.key] = value;
				}
				for (const neighbor of (backgroundSetup?.neighbors ?? [])) {
					const value = selections.backgroundSetup?.neighborTraits?.[neighbor.traitKey]?.trim();
					if (neighbor.traitKey && value) backgroundNeighborTraits[neighbor.traitKey] = value;
				}
				// Beast-Bonded marked actions, filtered to the selected background's list: the 1st level's
				// marks first, then the ones a re-run kept from level-ups (learnedMarkedActions).
				const markableSlugs = new Set((selectedBackground.markableActions?.options ?? []).map(o => o.slug));
				const backgroundMarkedActions = [...new Set([...(selections.markedActions ?? []), ...(selections.learnedMarkedActions ?? [])])]
					.filter(s => markableSlugs.has(s));
				await this._batchFlagSetOrUnset({
					"background.setupChoices":   backgroundSetupChoices,
					"background.setupTexts":     backgroundSetupTexts,
					"background.neighborTraits": backgroundNeighborTraits,
					"background.neighborPicks":  storedNeighborPicks(backgroundSetup, selections.backgroundSetup?.neighborPicks),
					"background.markedActions":  backgroundMarkedActions,
				});
			}

			const backgroundAnswers = {};
			for (const choice of (selectedBackground?.moveChoices ?? [])) {
				const key = moveChoiceKey(choice);
				if (!key) continue;
				const answer = selections.backgroundChoices?.[key];
				if (answer?.value) backgroundAnswers[key] = answer;
			}

			// The initiates are a SET: the ones picked are ticked and every other initiate is crossed
			// off, so re-running onboarding without Enfys drops her rather than keeping her beside her
			// replacement. Only when Initiate is the background being applied: a trip through another
			// background leaves the picks alone, for a return to Initiate to restore (initiates.js).
			// Any other background's own list (the Would-Be Hero's "What was it?" and destiny words) is a
			// set the same way, over that background's options only; another background's picks stay.
			const initiate = selectedBackground?.slug === INITIATE_BACKGROUND;
			const backgroundPicks = initiate ? selections.initiates : selections.backgroundPicks;
			if (initiate || (selectedBackground?.choices?.options?.length && Array.isArray(backgroundPicks))) {
				const patch = backgroundChoicePatch(playbookDoc.flags?.stonetop?.backgrounds, selectedBackground.slug, backgroundPicks);
				if (Object.keys(patch).length) await this._stonetopCharacter.background.setChoices(patch);
				// The insert's starting Gear (Olwin's shield) onto each picked initiate's card (initiates.js).
				if (initiate) {
					const seed = initiateGearSeedData(playbookDoc.flags?.stonetop?.backgrounds, resolvedFlags(this.actor), backgroundPicks, STONETOP_SCOPE);
					if (Object.keys(seed).length) await this.actor.update(seed);
				}
			}
			// Each of the playbook's pick lists is set WHOLESALE, its unticked options written as 0: the
			// counts merge on write, so writing only the ticked ones kept every earlier pick beside its
			// replacement, and a "choose 1" shrine came back from a re-run with two. Only the playbook's
			// own sections, which are the ones onboarding shows; other lore on the actor is left alone.
			if (selections.lore) {
				const picks = selections.lore.picks ?? {};
				for (const section of (playbookDoc.flags?.stonetop?.lore ?? [])) {
					const pickOptions = (section.options ?? []).filter(o => o.type !== "text");
					if (!section.slug || !pickOptions.length) continue;
					const counts = Object.fromEntries(pickOptions.map(o => [o.slug, Math.max(0, Number(picks[`${section.slug}:${o.slug}`]) || 0)]));
					await this._stonetopCharacter.setLoreSectionCounts(section.slug, counts);
				}
			}
			// A written answer the player emptied is emptied on the sheet too, rather than kept.
			const storedLoreTexts = this._stonetopCharacter.loreTexts ?? {};
			for (const [key, value] of Object.entries(selections.lore?.texts ?? {})) {
				const [sectionSlug, optionSlug] = key.split(":");
				if (value?.trim()) await this._stonetopCharacter.setLoreOptionText(sectionSlug, optionSlug, value.trim());
				else if (storedLoreTexts[key]) await this._stonetopCharacter.setLoreOptionText(sectionSlug, optionSlug, "");
			}

			const flagUpd = {};
			const f = key => `flags.${STONETOP_SCOPE}.${key}`;
			if (Object.keys(backgroundAnswers).length)                flagUpd[f("moves.backgroundAnswers")] = backgroundAnswers;
			// The Invocations step replaces only the pair onboarding gave: the ones learned at level-up
			// are kept, and the new pair is stamped so the next re-run tells them apart. An ongoing
			// Invocation no longer known is ended (starting-invocations.js).
			const startingCount = _startingInvocationCount(playbookDoc);
			if (startingCount > 0 && selections.invocations?.length) {
				const next = rerunInvocations({
					selected: resolvedFlagProperty(this.actor, "invocations.selected"),
					starting: resolvedFlagProperty(this.actor, STARTING_INVOCATIONS_FLAG),
					startingCount,
					picks:    selections.invocations,
				});
				flagUpd[f("invocations.selected")]    = next.selected;
				flagUpd[f(STARTING_INVOCATIONS_FLAG)] = next.starting;
				const known = new Set(next.selected);
				for (const slug of this._stonetopCharacter.ongoingInvocations ?? []) {
					if (!known.has(slug)) await this._stonetopCharacter.endOngoingInvocation(slug);
				}
			}
			// Initiate onboarding owns only each initiate's pronoun + per-row choices.
			// Write those with dotted paths (Foundry merges, leaving sibling keys intact)
			// so a hand-edit of the same initiate's moves / notes / gear / stat overrides
			// — which share the initiateDetails.<slug> namespace — is never clobbered.
			for (const [slug, det] of Object.entries(selections.initiateDetails ?? {})) {
				if (det?.pronoun != null) flagUpd[f(`initiateDetails.${slug}.pronoun`)] = det.pronoun;
				if (det?.rows)            flagUpd[f(`initiateDetails.${slug}.rows`)]    = det.rows;
			}
			if (selections.crew?.instinct || selections.crew?.cost || selections.crew?.tags?.length || selections.crew?.name) {
				flagUpd[f("crew.name")]     = selections.crew.name?.trim() ?? "";
				// Store only the chosen tags; the background-auto tag is derived from the
				// active background at render (see _buildFollowersData), so baking it in
				// here would strand a stale copy if the background later changes.
				flagUpd[f("crew.tags")]     = [...selections.crew.tags];
				flagUpd[f("crew.instinct")] = selections.crew.instinct ?? "";
				flagUpd[f("crew.cost")]     = selections.crew.cost     ?? "";
			}
			if (selections.animalCompanion?.type) {
				const ac = selections.animalCompanion;
				flagUpd[f("animalCompanion.type")]     = ac.type;
				flagUpd[f("animalCompanion.kind")]     = ac.kind?.trim() ?? "";
				flagUpd[f("animalCompanion.traits")]   = ac.traits;
				flagUpd[f("animalCompanion.instinct")] = ac.instinct ?? "";
				flagUpd[f("animalCompanion.cost")]     = ac.cost     ?? "";
				if (ac.name?.trim()) flagUpd[f("animalCompanion.name")] = ac.name.trim();
			}
			// The Seeker's arcana bookkeeping (arcana.major, minorDraw, minorRoles, majorMarks) is
			// settleSeekerArcana's to store, beside the cards it changes.

			return { flagUpd, selectedBackground, backgroundSetup };
		}

		// Builds a single actor.update() from a {flagKey: valueObj} map.
		// Each entry is set when the object is non-empty, unset otherwise.
		async _batchFlagSetOrUnset(entries) {
			const upd = {};
			for (const [key, obj] of Object.entries(entries)) {
				if (Object.keys(obj).length) {
					upd[`flags.${STONETOP_SCOPE}.${key}`] = obj;
				} else {
					const [updKey, val] = deletionEntry(`flags.${STONETOP_SCOPE}.${key}`);
					upd[updKey] = val;
				}
			}
			if (Object.keys(upd).length) await this.actor.update(upd);
		}
	};
}

const _ADVANCE_STATS = [["str", "STR"], ["dex", "DEX"], ["int", "INT"], ["wis", "WIS"], ["con", "CON"], ["cha", "CHA"]];

/**
 * A homebrew playbook's own Level Up for the Details tab: each advance, ticked when marked, with the
 * level it was marked at and the stat a stat advance raised; a stat advance not yet marked offers
 * the stats it could still raise. Null for a playbook without one.
 */
function _advancementContext(adv, marked = {}, stats = {}) {
	if (adv?.switchPlaybook) return { switchPlaybook: true, note: String(adv.note ?? ""), replacesUsual: false, options: [] };
	if (!adv?.options?.length) return null;
	return {
		note: String(adv.note ?? ""),
		replacesUsual: !!adv.replacesUsual,
		switchFromLevel: Number(adv.switchFromLevel) || 0,
		options: adv.options.map(o => {
			const m = marked?.[o.slug] ?? null;
			const statName = m?.stat ? (_ADVANCE_STATS.find(([k]) => k === m.stat)?.[1] ?? "") : "";
			const cap = Number(o.max) || 3;
			return {
				slug: o.slug, label: o.label, kind: o.kind, checked: !!m,
				isStat: o.kind === "stat",
				markedNote: m ? [m.atLevelUp ? `level ${m.level}` : "before play", statName ? `+1 ${statName}` : ""].filter(Boolean).join(", ") : "",
				stats: o.kind === "stat" && !m
					? _ADVANCE_STATS.map(([key, abbr]) => ({ key, abbr, atCap: (Number(stats?.[key]?.value) || 0) >= cap }))
					: [],
			};
		}),
	};
}
