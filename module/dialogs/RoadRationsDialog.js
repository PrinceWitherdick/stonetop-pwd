import { StonetopDialog } from "../utils/stonetop-dialog.js";
import {
	campVitalsFor, followerNameMap, followersOwnSuppliesOf, fastsTonight, isUnliving, mealSpendTarget, packResources,
	partyFollowerMouths,
} from "../camp/camp-store.js";
import { FASTING_NEEDS, UNLIVING_NEEDS, count, purseSpendUpdate } from "../camp/camp-rules.js";
import { orphanedPartyFollowers, partyFollowersOf } from "../actors/character/follower-roster.js";
import { isOutOfPlaySafe } from "../actors/character/deaths-door-actor.js";
import { orphanedFollowersLines } from "../camp/camp-view.js";
import { partyCharacters } from "../utils/playbook-actors.js";
import { postMoveToChat } from "../utils/chat.js";
import { crewRoadText, ledgerAsPaid, roadLedger, roadSummaryRows, spendWords } from "../utils/road-rations.js";
import { countOf, plural } from "../utils/plural.js";
import { joinNames } from "../utils/strings.js";
import { CREW_SUPPLIES_LABEL, followerFoodWhose } from "../actors/character/supply-cost.js";

/** The ledger's name for the write, so the character's history says where the food went. */
const ON_THE_ROAD = "On the road";

/**
 * DAYS ON THE ROAD: the GM's "N days pass" from the Expedition walkthrough (Book I p.89, p.304).
 * The rules are utils/road-rations.js; this reads the packs, lets the GM move any figure, and
 * spends.
 *
 * The GM writes every pack at once, which a camp never does (camp-store.js writes each share from
 * its owner's client). That is the right call here and not there: a camp is the players deciding
 * at the fire who eats from whose pack, while glossed travel is the GM moving the clock on, and the
 * GM can write every character. Nothing is spent until the GM presses the button, and every figure
 * on the way is theirs to change.
 */
/**
 * Why a Ghost's or Revenant's Eats box starts unticked, or, once the GM ticks it, that they now cost
 * a mouth. Followers are named only when some travel with them.
 */
function unlivingRoadText(row) {
	// The prayer beads feed their holder while they hold Preparation (camp-rules.js#FASTING_NEEDS), said the same way.
	const needs = row.unliving ? UNLIVING_NEEDS : row.fasting ? FASTING_NEEDS : "";
	if (!needs) return "";
	if (row.eats) return `${needs}, but counted as a mouth here: untick Eats to leave them out.`;
	if (!row.followers) return `${needs}.`;
	return `${needs}; ${plural(row.followers, "their follower still eats", "their followers still eat")}.`;
}

/**
 * The ledger as it actually landed: a row whose write was refused paid nothing, so what it would have
 * covered is the party's shortfall on the card, not a meal it never ate. PURE.
 *
 * @param {object} ledger   ledgerAsPaid's answer
 * @param {Array<{status: string}>} results  the settled writes, one per ledger row
 */
export function landedLedger(ledger, results = []) {
	const rows = ledger.rows.map((row, i) => (results[i]?.status === "rejected"
		? { ...row, spend: [], crewSpend: [], crewFrom: [], pays: 0, crewPays: 0 }
		: row));
	const crewPaid = rows.reduce((sum, r) => sum + (r.crewPays ?? 0), 0);
	const paid = crewPaid + rows.reduce((sum, r) => sum + (r.pays ?? 0), 0);
	return {
		...ledger, rows, crewPaid, paid,
		short: Math.max(0, ledger.bill - paid),
		over:  Math.max(0, paid - ledger.bill),
	};
}

export class RoadRationsDialog extends StonetopDialog {
	/**
	 * @param {Actor[]} actors  the PCs on this trip
	 * @param {{days?: number, routeDays?: number|null}} [opts]  `routeDays`: what the charted route
	 *   says the trip takes, for the hint beside the field
	 */
	constructor(actors = [], { days = 1, routeDays = null, packAnimal = false } = {}, options = {}) {
		super(options);
		this._actors = actors.filter(Boolean);
		this._days = Math.max(1, count(days) || 1);
		this._routeDays = routeDays;
		// Both the GM's to say, so never assumed. A mess kit "requires water and fire" and counts only "if
		// someone has and uses" one (Book I p.304, p.89): carrying it is not cooking with it.
		this._messKit = false;
		// The pack-animal tick starts on when the trip loaded Surplus onto a cart on the Requisition step
		// (ruling E7, p.305), and is still the GM's to untick.
		this._packAnimal = !!packAnimal;
		this._paid = {};           // actorId -> the GM's own figure
		this._eats = {};           // actorId -> false for a mouth the GM sends without
		this._followers = {};      // actorId -> followers fed, as the GM set it
		this._members = null;      // read once, on the first render
		this._rosters = new Map(); // each member's party followers as read then, so the write pays the purse the window showed
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			id:        "stonetop-road-rations",
			title:     "Days on the Road",
			template:  "systems/stonetop-pwd/templates/dialogs/road-rations.hbs",
			classes:   ["stonetop", "stonetop-road-rations-dialog"],
			width:     520,
			height:    "auto",
			resizable: true,
		});
	}

	get _focusKeyAttribute() { return "data-road-focus"; }

	/**
	 * Each PC as road-rations.js reads them, from their sheet. Who carries a mess kit and how many
	 * followers travel with them come from the same reads Make Camp makes (camp-store.js), so the
	 * two never count a party two ways; so do how many of those followers are the crew's and what the
	 * crew's own supplies hold, which pay the crew's mouths first (road-rations.js).
	 */
	async _readMembers() {
		return Promise.all(this._actors.map(async actor => {
			const [vitals, party] = await Promise.all([
				campVitalsFor(actor),
				partyFollowersOf(actor).catch(() => null),
			]);
			this._rosters.set(actor.id, party);
			const food = followersOwnSuppliesOf(actor, undefined, party);
			return {
				actorId:   actor.id,
				name:      actor.name,
				img:       actor.img ?? "",
				unliving:  isUnliving(actor),
				// No meal on the road for the prayer beads' holder (Book II p.526).
				fasting:   fastsTonight(actor, vitals),
				messKit:   !!vitals?.messKit,
				followers: partyFollowerMouths(actor, party),
				crewMouths: food.mouths,
				crew:      { held: food.held, label: food.label },
				// The followers by name, for the card saying whose food went (_apply).
				followerNames: followerNameMap(party),
				resources: packResources(actor),
			};
		}));
	}

	/** The members with the GM's changes laid over what their sheets said. */
	_seated() {
		return (this._members ?? []).map(m => ({
			...m,
			eats:      this._eats[m.actorId] ?? !(m.unliving || m.fasting),
			followers: this._followers[m.actorId] ?? m.followers,
		}));
	}

	_ledger() {
		return roadLedger(this._seated(), {
			days: this._days, messKit: !!this._messKit, packAnimal: this._packAnimal, paid: this._paid,
		});
	}

	async getData() {
		this._members ??= await this._readMembers();
		// Who carries one is only named beside the box, which starts unticked (see the constructor).
		const cooks = this._members.filter(m => m.messKit).map(m => m.name);
		const ledger = this._ledger();
		return {
			days:       this._days,
			routeDays:  this._routeDays,
			messKit:    !!this._messKit,
			cooks:      cooks.join(", "),
			packAnimal: this._packAnimal,
			hasMembers: ledger.rows.length > 0,
			rows: ledger.rows.map(r => ({
				...r,
				changed: this._paid[r.actorId] !== undefined,
				spend:   r.pays ? spendWords(r.spend) : "",
				// The crew's own supplies pay the crew by themselves: a sentence, never a figure to set.
				crewText: crewRoadText(r),
				crewLabel: r.crew?.label || CREW_SUPPLIES_LABEL,
				unlivingText: unlivingRoadText(r),
			})),
			bill:      ledger.bill,
			billText:  ledger.packAnimal
				? "No meals to count: they re-Outfit from the stash."
				: `${countOf(ledger.mouths, "mouth")}: ${countOf(ledger.perDay, "use")} a day, ${countOf(ledger.bill, "use")} in all.`,
			shortText: ledger.short ? `${countOf(ledger.short, "use")} short: someone goes without (deprivation, p.335).` : "",
			overText:  ledger.over ? `${countOf(ledger.over, "use")} more than the bill.` : "",
			// Followers whose PC is out of play, still on the road with nobody counting them (audit ROAD-13).
			orphansLines: orphanedFollowersLines(orphanedPartyFollowers(partyCharacters(), { outOfPlay: isOutOfPlaySafe }), { where: "row" }),
		};
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];
		const on = (sel, type, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener(type, fn));
		on(".road-days", "change", ev => { this._days = Math.max(1, count(ev.currentTarget.value) || 1); this.render(false); });
		on(".road-mess-kit", "change", ev => { this._messKit = ev.currentTarget.checked; this.render(false); });
		on(".road-pack-animal", "change", ev => { this._packAnimal = ev.currentTarget.checked; this.render(false); });
		on(".road-eats", "change", ev => { this._eats[ev.currentTarget.dataset.actorId] = ev.currentTarget.checked; this.render(false); });
		on(".road-followers", "change", ev => { this._followers[ev.currentTarget.dataset.actorId] = count(ev.currentTarget.value); this.render(false); });
		on(".road-pays", "change", ev => { this._paid[ev.currentTarget.dataset.actorId] = count(ev.currentTarget.value); this.render(false); });
		on(".road-reset", "click", () => { this._paid = {}; this.render(false); });
		on(".road-apply", "click", ev => this._guardBusy(ev, () => this._apply()));
		on(".road-cancel", "click", () => this.close());
	}

	/**
	 * Spend what the ledger says, pack by pack and the crew's supplies with them, from what each holds
	 * NOW (camp-rules.js#purseSpendUpdate, through the same target Make Camp pays from,
	 * camp-store.js#mealSpendTarget), and tell the table. Days with a laden pack animal or cart cost
	 * nothing and write nothing, but the card still says the days went by.
	 */
	async _apply() {
		const byId = new Map(this._actors.map(a => [a.id, a]));
		// The packs were read when the window opened: each purse pays what it holds NOW (ledgerAsPaid), so the
		// card names only what was eaten, and what a pack no longer had is the party's shortfall.
		const targets = new Map(this._actors.filter(a => a?.typedActor).map(a => [a.id, mealSpendTarget(a, this._rosters.get(a.id) ?? null)]));
		const asPaid = ledgerAsPaid(this._ledger(), actorId => targets.get(actorId)?.resources ?? {});
		// Whose food the followers' purse pays with, as the write below eats it (camp-store.js#followerFoodOf).
		const planned = { ...asPaid, rows: asPaid.rows.map(row => {
			const food = row.crewPays > 0 && followerFoodWhose(row.crew?.label) === "followers" ? targets.get(row.actorId)?.food : null;
			if (!food) return row;
			const crewFrom = food.eaten(food.held - row.crewPays, null, row.followerNames).map(({ name, n }) => ({ name, n }));
			return { ...row, crewFrom };
		}) };
		// Each pack is its own actor, so the writes go out together, and SETTLED rather than all-or-
		// nothing: one refused write (a sheet deleted while the window was open) used to reject the lot
		// after the others had landed, post no card, and leave the button live, so a second press
		// spent the packs that had already paid a second time.
		const results = await Promise.allSettled(planned.rows.map(row => {
			const actor = row.pays || row.crewPays ? byId.get(row.actorId) : null;
			const target = targets.get(row.actorId);
			if (!actor || !target) return null;
			const { update } = purseSpendUpdate([...row.crewSpend, ...row.spend], target);
			return Object.keys(update).length ? actor.update(update, { stonetopMove: ON_THE_ROAD }) : null;
		}));
		const ledger = landedLedger(planned, results);
		const failed = planned.rows.filter((_, i) => results[i].status === "rejected").map(r => r.name);
		if (failed.length) {
			console.warn("Stonetop | Days on the road: some packs could not be written", results.filter(r => r.status === "rejected").map(r => r.reason));
			ui.notifications?.warn?.(`Couldn't spend from ${joinNames(failed)}: what they would have eaten is on the card as gone short.`);
		}
		postMoveToChat(null, "Days on the road", roadSummaryRows(ledger));
		await this.close();
		return ledger;
	}
}
