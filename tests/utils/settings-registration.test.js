import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { WEATHER_FX_PARTS } from "../../module/seasons/weather-fx-parts.js";
import { PRINT_PAPERS, PRINT_WRITTEN_STYLES, printOptionLabel } from "../../module/print/print-options.js";

// Structural guards on module/settings.js. Settings drift quietly: a hint keeps
// describing behaviour that moved, a key outlives the feature it gated, a new
// user-facing toggle ships with an unlocalized name. None of that fails at runtime —
// Foundry happily renders a raw i18n path as a label and happily stores a value nobody
// reads. So the checks live here.
//
// `moduleVersion` is why the dead-key check exists: it was registered, documented as
// "used to detect when migrations need to run", and never once read or written.

const ROOT = path.resolve(__dirname, "../..");
const SETTINGS_SRC = fs.readFileSync(path.join(ROOT, "module/settings.js"), "utf8");
const EN = JSON.parse(fs.readFileSync(path.join(ROOT, "languages/en.json"), "utf8"));

/** Flatten en.json to dotted paths so an i18n key can be looked up directly. */
const I18N = (() => {
	const flat = {};
	(function walk(obj, prefix) {
		for (const [k, v] of Object.entries(obj)) {
			const key = prefix ? `${prefix}.${k}` : k;
			if (v && typeof v === "object" && !Array.isArray(v)) walk(v, key);
			else flat[key] = v;
		}
	})(EN, "");
	return flat;
})();

/**
 * Every `game.settings.register(SYSTEM_ID, "<key>", { … })` block.
 *
 * Matched on the SYSTEM_ID identifier rather than the literal it resolves to: the namespace is
 * imported from system-id.js now, so the string "stonetop-pwd" no longer appears in this file.
 */
function registrations() {
	const out = [];
	const re = /game\.settings\.register\(SYSTEM_ID,\s*"([A-Za-z0-9_]+)",\s*\{/g;
	for (const m of SETTINGS_SRC.matchAll(re)) {
		// Slice to the end of the options object (the first line that closes it at
		// the register call's indentation).
		const from = m.index + m[0].length;
		const end = SETTINGS_SRC.indexOf("\n\t});", from);
		out.push({ key: m[1], body: SETTINGS_SRC.slice(from, end === -1 ? undefined : end) });
	}
	return out;
}

/** The keys generated from HOVER_DESCRIPTION_SETTING_KEYS (registered in a loop). */
function hoverKeys() {
	const block = /HOVER_DESCRIPTION_SETTING_KEYS = \[([\s\S]*?)\n\];/.exec(SETTINGS_SRC);
	expect(block, "HOVER_DESCRIPTION_SETTING_KEYS not found").not.toBeNull();
	return [...block[1].matchAll(/"([A-Za-z0-9_]+)"/g)].map(m => m[1]);
}

/**
 * The code that could read a setting key, excluding settings.js itself: the entry point Foundry
 * loads, the module tree it imports, and the templates it renders.
 *
 * Named roots, not a walk of the repo root, which is what this was. The root also holds dist/,
 * whose bundle repeats every one of settings.js's register calls, so once a build had run every key
 * counted as read and the dead-key check below could not fail. It holds tests/ too, which names
 * keys without reading them.
 */
function searchCorpus() {
	const out = [];
	const walk = (dir) => {
		for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
			const rel = `${dir}/${entry.name}`;
			if (entry.isDirectory()) walk(rel);
			else if (/\.(js|hbs)$/.test(entry.name) && rel !== "module/settings.js") {
				out.push({ file: rel, src: fs.readFileSync(path.join(ROOT, rel), "utf8") });
			}
		}
	};
	walk("module");
	walk("templates");
	out.push({ file: "stonetop.js", src: fs.readFileSync(path.join(ROOT, "stonetop.js"), "utf8") });
	return out;
}

/** The settings menus' own templates, which localize copy that belongs to a menu, not a key. */
function settingsTemplates() {
	const dir = path.join(ROOT, "templates/settings");
	if (!fs.existsSync(dir)) return [];
	return fs.readdirSync(dir)
		.filter(name => name.endsWith(".hbs"))
		.map(name => fs.readFileSync(path.join(dir, name), "utf8"));
}

const REGISTRATIONS = registrations();
const HOVER_KEYS = hoverKeys();
// The per-effect weather switches, registered in a loop off their own table rather than one
// literal at a time, so the scan above cannot see them: the register call names `part.setting`.
// Imported rather than parsed back out of settings.js, since the table is a plain leaf module.
const WEATHER_FX_KEYS = WEATHER_FX_PARTS.map(part => part.setting);
const CORPUS = searchCorpus();

describe("settings registration", () => {
	it("parses the registrations at all (guards the scan itself)", () => {
		expect(REGISTRATIONS.length).toBeGreaterThan(30);
		expect(HOVER_KEYS.length).toBeGreaterThan(10);
	});

	// The dead-key check counts a key as read when any corpus file quotes it, so nothing in the
	// corpus may repeat settings.js's own register calls. A register call found here means the
	// corpus has taken in a copy of settings.js (the dist/ bundle is one), or a setting is being
	// registered outside settings.js, where none of these checks can see it.
	it("searches code that registers no settings itself (guards the dead-key scan)", () => {
		expect(CORPUS.length, "the corpus found no source to search").toBeGreaterThan(100);
		const registering = CORPUS.filter(({ src }) => /\.settings\.register\(/.test(src)).map(({ file }) => file);
		expect(registering, `corpus files that register settings:\n  ${registering.join("\n  ")}`).toEqual([]);
	});

	// `registerMenu` throws unless its type is a FormApplication or ApplicationV2, and the throw stops
	// registerSettings partway: every setting after the menu goes unregistered. The mocked
	// game.settings in other tests never checks, so the rule is held here: every menu's type comes
	// from one of settings.js's `_create…App()` factories, each of which extends FormApplication.
	it("every menu type is built by a FormApplication factory", () => {
		const menus = [...SETTINGS_SRC.matchAll(/game\.settings\.registerMenu\(SYSTEM_ID,\s*"([A-Za-z0-9_]+)",\s*\{([\s\S]*?)\n\t\}\);/g)];
		expect(menus.length, "no registerMenu calls found").toBeGreaterThan(0);
		for (const [, key, body] of menus) {
			const factory = /type:\s*(_create[A-Za-z]+App)\(\)/.exec(body)?.[1];
			expect(factory, `menu "${key}" does not take its type from a _create…App() factory`).toBeTruthy();
			const start = SETTINGS_SRC.indexOf(`function ${factory}(`);
			expect(start, `${factory} is not defined in settings.js`).toBeGreaterThan(-1);
			const fn = SETTINGS_SRC.slice(start, SETTINGS_SRC.indexOf("\n}\n", start));
			expect(fn, `${factory} builds no FormApplication`).toMatch(/extends FormApplication|_createSettingsMenuApp\(/);
		}
	});

	it("localizes every setting shown in the config menu", () => {
		// A `config: true` setting renders its name/hint straight into Foundry's settings
		// window; an unlocalized one shows the raw "stonetop.settings.x.name" path.
		const bad = [];
		for (const { key, body } of REGISTRATIONS) {
			if (!/config:\s*true/.test(body)) continue;
			for (const field of ["name", "hint"]) {
				// A label may be chosen at registration (`fightWindowAuto` reads differently in a world
				// with the Fight tab off), so every key the line can hand Foundry is checked.
				const line = new RegExp(`${field}:\\s*(.+)`).exec(body);
				const paths = [...(line?.[1] ?? "").matchAll(/"([^"]+)"/g)].map(m => m[1]);
				// A hint may be left out (Foundry then draws none); a named one must resolve.
				if (!paths.length) {
					if (field === "name") bad.push(`${key}.${field} is missing`);
					continue;
				}
				for (const path of paths) {
					if (!path.startsWith("stonetop.settings.")) bad.push(`${key}.${field} is a bare string, not an i18n key`);
					else if (!(path in I18N)) bad.push(`${key}.${field} -> ${path} (no such key in en.json)`);
				}
			}
		}
		expect(bad, `Config-visible settings with missing/unlocalized labels:\n  ${bad.join("\n  ")}`).toEqual([]);
	});

	it("localizes every hover-description toggle", () => {
		// These are config:false but rendered by the "On Hover Info" menu, which
		// localizes them by convention rather than from the registration.
		const bad = [];
		for (const key of HOVER_KEYS) {
			for (const field of ["name", "hint"]) {
				const i18nKey = `stonetop.settings.${key}.${field}`;
				if (!(i18nKey in I18N)) bad.push(i18nKey);
			}
		}
		expect(bad, `Hover toggles missing en.json entries:\n  ${bad.join("\n  ")}`).toEqual([]);
	});

	it("localizes every weather-effect switch", () => {
		// Same situation as the hover toggles: registered in a loop, so their names and hints are
		// built from the key and there is no literal in settings.js for the scan to find.
		const bad = [];
		for (const key of WEATHER_FX_KEYS) {
			for (const field of ["name", "hint"]) {
				const i18nKey = `stonetop.settings.${key}.${field}`;
				if (!(i18nKey in I18N)) bad.push(i18nKey);
			}
		}
		expect(bad, `Weather-effect switches missing en.json entries:\n  ${bad.join("\n  ")}`).toEqual([]);
	});

	it("has no orphaned stonetop.settings.* strings in en.json", () => {
		const declared = new Set();
		for (const m of SETTINGS_SRC.matchAll(/"(stonetop\.settings\.[A-Za-z0-9_.]+)"/g)) declared.add(m[1]);
		// A settings MENU renders its own template, and copy that belongs to the menu rather than
		// to any one key (a note above the rows, the labels on a tristate select) is localized
		// there and named nowhere else. Those are references too, and a scan that could not see
		// them would report every one as an orphan and push it into being a bare string.
		for (const src of settingsTemplates()) {
			for (const m of src.matchAll(/"(stonetop\.settings\.[A-Za-z0-9_.]+)"/g)) declared.add(m[1]);
		}
		for (const key of [...HOVER_KEYS, ...WEATHER_FX_KEYS]) {
			declared.add(`stonetop.settings.${key}.name`);
			declared.add(`stonetop.settings.${key}.hint`);
		}
		// The print settings' choices, built from print/print-options.js's values.
		for (const value of PRINT_PAPERS) declared.add(printOptionLabel("printPaper", value));
		for (const value of PRINT_WRITTEN_STYLES) declared.add(printOptionLabel("printWrittenStyle", value));
		const orphans = Object.keys(I18N)
			.filter(k => k.startsWith("stonetop.settings.") && !declared.has(k));
		expect(orphans, `en.json strings no setting references:\n  ${orphans.join("\n  ")}`).toEqual([]);
	});

	it("has no registered setting that nothing reads", () => {
		// A setting only "behaves as described" if something consults it. Anything
		// deliberately kept for backward compatibility belongs in KEPT below, with the
		// reason, so the exemption is a decision rather than an oversight.
		//
		// Currently empty, and worth keeping that way. The one entry it held —
		// `peopleCropRebuildOffered` — was exempted on the grounds that a world still
		// holding the value needed it registered to read without throwing. Nothing read it,
		// so it is now simply unregistered (Foundry ignores a stored value whose key it does
		// not know); settings.js names the retired key in a comment so it is not reused.
		const KEPT = new Set([]);
		// settings.js's own exported accessors (getSheetSize, getCrewSectionsOpen,
		// …) name their key rather than going through getSetting, so the accessor region —
		// everything after registerSettings() closes — counts as a reference too.
		const accessorRegion = SETTINGS_SRC.slice(SETTINGS_SRC.indexOf("export const HOVER_DESCRIPTION_SETTING_KEYS"));
		expect(accessorRegion, "accessor region not found — did settings.js reorganize?").not.toBe("");
		const unused = [];
		for (const { key } of REGISTRATIONS) {
			if (KEPT.has(key)) continue;
			const referenced = CORPUS.some(({ src }) => src.includes(`"${key}"`)) || accessorRegion.includes(`"${key}"`);
			if (!referenced) unused.push(key);
		}
		expect(unused, `Registered settings nothing reads:\n  ${unused.join("\n  ")}`).toEqual([]);
	});
});

// Every settings SUBMENU is a Stonetop window, and our chrome — the header bar, the content
// background, the focus glow, `--stonetop-font-scale` — is scoped to the `stonetop` class on
// purpose. `FormApplication` contributes only `["form"]`, and nothing adds ours at runtime: the
// system's one `classList.add("stonetop")` is for actor sheets. So a menu that omits it opens in
// core's dark chrome while its OWN form rules still apply, which reads as half-styled rather than
// unstyled and is easy to ship without noticing. Read out of the source because there is no
// FormApplication here to instantiate.
describe("settings menu windows", () => {
	it("dresses every settings submenu as one of ours", () => {
		const start = SETTINGS_SRC.indexOf("function _createSettingsMenuApp(");
		expect(start, "_createSettingsMenuApp not found — did settings.js reorganize?").toBeGreaterThan(-1);
		const body = SETTINGS_SRC.slice(start, SETTINGS_SRC.indexOf("\n}", start));
		// The whole DECLARATION line, not a bracket scan: the value contains its own `[]` in the
		// spread default, and a scan that stopped at the first `]` read only as far as that.
		const classes = /^\s*classes:.*$/m.exec(body);
		expect(classes, "the shared settings-menu app declares no classes").not.toBeNull();
		expect(classes[0]).toContain('"stonetop"');
		// And core's own class survives: mergeObject REPLACES an array where it merges an object,
		// so listing the two names out rather than spreading would drop `form` silently.
		expect(classes[0]).toContain("base.classes");
	});

	// A settings window minted WITHOUT going through the shared factory would miss the class
	// again, which is the whole failure this guards.
	// OpenFateTablesWindow is the one exemption: it draws no window of its own (its render hands
	// over to the Die of Fate tables window), so there is no class for it to miss.
	it("mints every settings window through that one factory", () => {
		const extended = [...SETTINGS_SRC.matchAll(/class\s+(\w+)\s+extends\s+FormApplication/g)]
			.filter(m => m[1] !== "OpenFateTablesWindow");
		expect(extended.length, "a settings window sidesteps _createSettingsMenuApp").toBe(1);
	});
});

// The sheet-font maps. applySheetFont resolves ONE key and reads both of them with it, so a face
// present in one and missing from the other silently sets `--st-caps-nudge: undefined` — which
// does not throw, does not log, and surfaces only as uppercase pills sitting high on that one
// font. A near-miss of exactly that shape already shipped: the nudge was a single constant in the
// stylesheet, tuned against a face that is not the default, so it was wrong for everybody who had
// not changed the setting.
describe("sheet font maps", () => {
	/** Keys of an object literal declared as `const <name> = { … }` in settings.js. */
	function literalKeys(name) {
		const start = SETTINGS_SRC.indexOf(`const ${name} = {`);
		expect(start, `${name} not found in settings.js`).toBeGreaterThan(-1);
		const body = SETTINGS_SRC.slice(start, SETTINGS_SRC.indexOf("};", start));
		return [...body.matchAll(/^\s*"([^"]+)":/gm)].map(m => m[1]).sort();
	}

	it("gives every sheet font a caps nudge, and every nudge a font", () => {
		expect(literalKeys("_FONT_CAPS_NUDGE")).toEqual(literalKeys("_FONT_MAP"));
	});

	// The stylesheet's fallback is what a client paints with before applySheetFont runs, and what
	// it keeps for good if that never happens. It has to agree with the default face's entry, or
	// every capitalised pill shifts the moment the setting lands.
	it("matches the stylesheet fallback to the default font's nudge", () => {
		const dflt = SETTINGS_SRC.match(/const _DEFAULT_FONT = "([^"]+)"/)?.[1];
		expect(dflt, "_DEFAULT_FONT not found in settings.js").toBeTruthy();

		const nudgeStart = SETTINGS_SRC.indexOf("const _FONT_CAPS_NUDGE = {");
		const nudgeBody  = SETTINGS_SRC.slice(nudgeStart, SETTINGS_SRC.indexOf("};", nudgeStart));
		const nudge = nudgeBody.match(new RegExp(`"${dflt}":\\s*"([^"]+)"`))?.[1];
		expect(nudge, `no _FONT_CAPS_NUDGE entry for the default font "${dflt}"`).toBeTruthy();

		const css = fs.readFileSync(path.join(ROOT, "styles/stonetop.css"), "utf8");
		const fallback = css.match(/--st-caps-nudge:\s*([^;]+);/)?.[1]?.trim();
		expect(fallback, "--st-caps-nudge is not declared in stonetop.css").toBeTruthy();
		expect(fallback).toBe(nudge);
	});
});
