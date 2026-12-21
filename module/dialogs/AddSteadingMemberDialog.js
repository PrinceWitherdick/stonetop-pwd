import { StonetopDialog } from "../utils/stonetop-dialog.js";
import { OCCUPATIONS, TRAITS, HOMES, STONETOP_NAMES, MARSHEDGE_NAMES, STEPLANDS_NAMES, LYGOS_NAMES } from "../data/steading-members.js";
import { StonetopAutocomplete } from "../utils/autocomplete.js";
import { createInlineActionsDialog } from "../utils/inline-actions-dialog.js";

const HOME_INFO_DIALOG_CLASS = "stonetop-asm-child-dialog";

const NEIGHBOR_NAMES_BY_HOME = {
	"Marshedge": MARSHEDGE_NAMES,
	"The Steplands": STEPLANDS_NAMES,
	"Lygos": LYGOS_NAMES,
};

// Per the Steading playbook's "Notable neighbors" reference, name lists are only
// given for Marshedge, the Steplands, and Lygos — everywhere else either has no
// dedicated list ("Other places: Barrier Pass, the Manmarch, etc.") or explicitly
// says to "choose from other lists" (Gordin's Delve, since "everyone comes ...
// from somewhere else"). Those homes fall back to the full combined name pool.
const NEIGHBOR_NAMES = Object.values(NEIGHBOR_NAMES_BY_HOME).flat();

// Short blurbs drawn from the "World's End" setting overview, for the "About
// these places" info button beside the neighbor's Home dropdown.
const HOME_INFO = {
	"Marshedge": "A proper town with a wooden palisade, market, and town council — though the old bandit Brennan and his gang, the Claws, run the watch.",
	"Gordin's Delve": "A rugged mining town in the Huffel Peaks, named for the Maker-made passages that plunge beneath the mountains. Mask-wearing Ustrina sometimes come up from the depths to trade.",
	"The Steplands": "Rugged wilderness roamed by the nomadic Hillfolk — horselords and shepherds, fierce and barbaric to outsiders.",
	"Lygos": "A city far to the south, reached after a long trek through the arid Manmarch. Steady trade flows between Marshedge, Lygos, and the other southern towns.",
	"Barrier Pass": "A mountain stronghold sealed by a massive wall and gate, held by stoic, unfriendly folk who live on goats and sheep and want little to do with strangers.",
	"The Manmarch": "Sparsely settled southern plains, and the feuding, warlike longhouse-dwellers of the north, who'd be a terror to all the world, should they ever unite.",
};

export class AddSteadingMemberDialog extends StonetopDialog {
	/**
	 * Opens in a popped-out relationship map's browser window when the press that asked for it was made
	 * there (New person's worksheet); see StonetopDialog#_followsReader.
	 */
	get _followsReader() { return true; }

	/**
	 * @param {"resident"|"neighbor"} type  Which worksheet to show (neighbors also pick a Home).
	 * @param {object} [options]  AppV1 options, plus `titleOverride` and `confirmLabel` for
	 *   callers that use the worksheet outside the steading's rosters (the sidebar "Create
	 *   Actor" picker builds an unaffiliated NPC with the neighbor fields). A resident of another
	 *   settlement passes `home` (its name), which picks the name pool a neighbor from there gets.
	 */
	constructor(type, options = {}) {
		super(options);
		this._type = type;
		this._formData = { name: "", occupation: "", traits: "", relations: "", notes: "" };
		if (type === "neighbor") this._formData.home = "";
	}

	static get defaultOptions() {
		return foundry.utils.mergeObject(super.defaultOptions, {
			template: "systems/stonetop-pwd/templates/dialogs/add-steading-member.hbs",
			width: 460,
			height: "auto",
			resizable: true,
			classes: ["stonetop", "stonetop-add-member-dialog"],
		});
	}

	get title() {
		if (this.options?.titleOverride) return this.options.titleOverride;
		return this._type === "neighbor" ? "Add Neighbor" : "Add Resident";
	}

	// promise() resolves with the filled fields, or null if the worksheet was dismissed —
	// see StonetopDialog's result-dialog protocol.

	getData() {
		return {
			isNeighbor: this._type === "neighbor",
			// "Add" for the steading sheet's roster buttons; a caller creating a standalone
			// NPC (the sidebar picker) has nothing to add them to, so it words it its own way.
			confirmLabel: this.options?.confirmLabel ?? "Add",
			names: this._namesForHome(this._formData.home),
			occupations: OCCUPATIONS,
			traits: TRAITS,
			homes: HOMES,
		};
	}

	/** Names available depend on which "Home" is selected — see the Steading playbook's "Notable neighbors" reference. */
	_namesForHome(home) {
		if (this._type !== "neighbor") {
			const settlement = this.options?.home;
			return settlement ? (NEIGHBOR_NAMES_BY_HOME[settlement] ?? NEIGHBOR_NAMES) : STONETOP_NAMES;
		}
		return NEIGHBOR_NAMES_BY_HOME[home] ?? NEIGHBOR_NAMES;
	}

	_showHomeInfo() {
		const entries = HOMES.map(home => `
			<div class="stonetop-asm-home-info-entry">
				<h3>${home}</h3>
				<p>${HOME_INFO[home] ?? ""}</p>
			</div>`).join("");
		// No footer button: a page to read closes from its header × (STYLEGUIDE §8, no-extra-close-buttons.test.js).
		createInlineActionsDialog({
			title: "Notable Places",
			content: `<div class="stonetop-asm-home-info">${entries}</div>`,
			buttons: {},
			// "stonetop" carries our window chrome (header bar, content parchment, focus glow),
			// which is scoped to that class so it cannot bleed onto core or another module's
			// windows. Without it this kept Foundry's default dark header while still picking up
			// its own `.stonetop-asm-home-info-dialog` rules — half-styled rather than unstyled.
		}, { width: 480, classes: ["dialog", "stonetop", "stonetop-asm-home-info-dialog", HOME_INFO_DIALOG_CLASS] }).render(true);
	}

	/**
	 * The name field is a free-type combo box, so we only refresh its suggestion
	 * list when the Home changes — whatever the user has typed is left untouched.
	 */
	_refreshNameOptions(root) {
		const list = root.querySelector("#asm-list-name");
		if (!list) return;
		const names = this._namesForHome(this._formData.home);
		// _namesForHome returns a stable array reference per resolved home, so the
		// suggestion set only actually changes when the typed value resolves to a
		// different known home. Skip the option-node teardown/rebuild otherwise —
		// the listener fires on every keystroke, but most keystrokes stay on the
		// same (default) pool.
		if (names === this._lastNameOptions) return;
		this._lastNameOptions = names;
		list.replaceChildren(...names.map(n => {
			const o = document.createElement("option");
			o.value = n;
			return o;
		}));
	}

	activateListeners(html) {
		super.activateListeners(html);
		const root = html[0];

		// Replace the combo fields' native <datalist> popups with our scrollable one —
		// Chromium's native popup has no scrollbar for long lists. The <datalist>s stay
		// as the (live-refreshed) option source; see utils/autocomplete.js.
		StonetopAutocomplete.upgradeAll(html);
		// Track the suggestion set the template already rendered, so the first home
		// keystroke that stays on the same pool doesn't trigger a needless rebuild.
		this._lastNameOptions = this._namesForHome(this._formData.home);

		// Every field is a free-type input now (combos are inputs backed by a
		// <datalist>), so listen on "input" to capture typing live as well as picks.
		root.querySelectorAll(".asm-input").forEach(el => {
			el.addEventListener("input", () => {
				this._formData[el.name] = el.value;
			});
		});

		// The pool of suggested names depends on which "Home" is selected (see the
		// Steading playbook's "Notable neighbors" reference) — refilter when it changes.
		root.querySelector('.asm-combo[name="home"]')?.addEventListener("input", () => {
			this._refreshNameOptions(root);
		});

		root.querySelector(".asm-info[data-info='home']")?.addEventListener("click", () => this._showHomeInfo());

		root.querySelectorAll(".asm-randomize").forEach(btn => {
			btn.addEventListener("click", () => {
				const input = root.querySelector(`.asm-combo[name="${btn.dataset.target}"]`);
				if (!input) return;
				// The `list` attribute is gone (upgradeAll suppresses the native popup),
				// so read the suggestions straight off the still-present <datalist>.
				const datalist = root.querySelector(`#asm-list-${btn.dataset.target}`);
				const options = datalist
					? Array.from(datalist.options).map(o => o.value).filter(Boolean)
					: [];
				if (!options.length) return;
				input.value = options[Math.floor(Math.random() * options.length)];
				input.dispatchEvent(new Event("input"));
			});
		});

		root.querySelector(".asm-confirm")?.addEventListener("click", () => {
			if (!this._formData.name.trim()) {
				ui.notifications?.warn("Name is required.");
				return;
			}
			this._resolveWith({ ...this._formData });
		});

		root.querySelector(".asm-cancel")?.addEventListener("click", () => this.close());
	}
}
