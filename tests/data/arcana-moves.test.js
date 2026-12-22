import { describe, it, expect } from "vitest";
import {
	CONDENSED_MOVE_SLUG, condensedArcanumMove, condensedMoveRetold, condensedMoveTrigger, findArcanumMove, foldCondensedMove,
	markArcanumMoveNames, parseArcanumFrontMoves, parseArcanumMoves,
} from "../../module/data/arcana-moves.js";
import { loadArcanaPackDocs } from "../fakes/sourcePack.js";

const DOCS = loadArcanaPackDocs();
const backOf = slug => DOCS.find(d => d.flags?.stonetop?.slug === slug)?.flags?.stonetop?.back?.description ?? "";

describe("parseArcanumMoves", () => {
	it("reads every mystery the Azure Hand prints, in card order", () => {
		const moves = parseArcanumMoves(backOf("azure-hand"));
		expect(moves.map(m => m.name)).toEqual(["BATTERY", "EYE OF THE STORM", "RESONANCE"]);
	});

	it("keeps a trailing charge track out of the name", () => {
		const moves = parseArcanumMoves(backOf("storm-markings"));
		// The card prints "□ STORM'S FURY ○○○○" — the circles are the move's Fury track.
		expect(moves[0].name).toBe("STORM'S FURY");
		expect(parseArcanumMoves(backOf("azure-hand"))[0].name).toBe("BATTERY");
	});

	it("indexes each move's learned box the way the marker pass does", () => {
		// _injectMarkers numbers □ across the whole back side in document order, so the three
		// Azure Hand mysteries are boxes 0-2 and the Consequences below them carry on from 3.
		expect(parseArcanumMoves(backOf("azure-hand")).map(m => m.boxIndex)).toEqual([0, 1, 2]);
	});

	it("leaves boxIndex null for a move the card prints with no box", () => {
		// Every shipped mystery prints its box (the Lidless Orb's gained its in the 11-04 audit), so a
		// homebrew-style back stands in.
		const [move] = parseArcanumMoves("<h3>Moves</h3><p><strong>GAZE OF THE ORB</strong><br>When you look, roll +WIS.</p>");
		expect(move.name).toBe("GAZE OF THE ORB");
		expect(move.boxIndex).toBeNull();
		expect(parseArcanumMoves(backOf("staff-of-the-lidless-orb"))[0].boxIndex).toBe(0);
	});

	it("finds the stat a move rolls, including the book's flat 'roll +nothing'", () => {
		const azure = parseArcanumMoves(backOf("azure-hand"));
		expect(azure.find(m => m.name === "EYE OF THE STORM").roll).toBe("con");
		expect(azure.find(m => m.name === "RESONANCE").roll).toBe("int");
		// BATTERY is pure text — storing the energy is not a roll.
		expect(azure.find(m => m.name === "BATTERY").roll).toBeNull();
		expect(parseArcanumMoves(backOf("demonhide-cloak"))[0].roll).toBe("nothing");
	});

	it("lifts the move's own option list as its picks", () => {
		const eye = parseArcanumMoves(backOf("azure-hand")).find(m => m.name === "EYE OF THE STORM");
		expect(eye.picks).toHaveLength(3);
		expect(eye.picks[0]).toMatch(/^You suffer no consequence/);
		expect(eye.picksLabel).toMatch(/choose 1:$/i);
	});

	it("names the list from the clause that introduces it", () => {
		const visage = parseArcanumMoves(backOf("demonhide-cloak")).find(m => m.name === "UNHOLY VISAGE");
		expect(visage.picksLabel).toBe("Spend Guise, 1-for-1 to:");
	});

	it("gives each move the prose that follows its name", () => {
		const [battery] = parseArcanumMoves(backOf("azure-hand"));
		expect(battery.description).toMatch(/gather elemental power about the Azure Hand/);
		// …and stops at the next move.
		expect(battery.description).not.toMatch(/EYE OF THE STORM/);
	});

	it("drops the separator a card prints between a name and its text", () => {
		const will = parseArcanumMoves(backOf("norubas-ice-sphere")).find(m => m.name === "A MIGHTY WILL");
		// Printed as "□ A MIGHTY WILL — When you mindwalk, hold +1 Power."
		expect(will.description).toBe("<p>When you mindwalk, hold +1 Power.</p>");
	});

	it("ignores bold runs in the section that are not move names", () => {
		// The Ring of Daagon's Moves section prints a follower's stat block ("Servant of
		// Daagon", "Tags:", "No. Appearing:") alongside its one move.
		expect(parseArcanumMoves(backOf("ring-of-daagon")).map(m => m.name)).toEqual(["CALL UP THE DEEP ONES"]);
	});

	it("is empty for a card with no Moves section", () => {
		expect(parseArcanumMoves(backOf("gold-ring"))).toEqual([]);
		expect(parseArcanumMoves("")).toEqual([]);
		expect(parseArcanumMoves(null)).toEqual([]);
	});

	it("gives colliding names distinct slugs", () => {
		const html = "<h3>Moves</h3><p><strong>□ ECHO</strong><br>One.</p><p><strong>□ ECHO</strong><br>Two.</p>";
		expect(parseArcanumMoves(html).map(m => m.slug)).toEqual(["echo", "echo-2"]);
	});

	it("stops at the section after Moves", () => {
		const azure = parseArcanumMoves(backOf("azure-hand"));
		// The Consequences list below is not a move, and RESONANCE's text does not swallow it.
		expect(azure).toHaveLength(3);
		expect(azure[2].description).not.toMatch(/Consequences/);
	});

	it("reads a section the card heads with a singular Move", () => {
		// The Hec'tumel Codex grants one move and prints "Move" over it. The Spells of the Codex
		// above it are not moves, and the Consequences below do not run into its text.
		const [vessel, ...rest] = parseArcanumMoves(backOf("hectumel-codex"));
		expect(rest).toEqual([]);
		expect(vessel.name).toBe("DARKSOME VESSEL");
		expect(vessel.slug).toBe("darksome-vessel");
		// The four spell boxes come first on the back side, so its learned box is the fifth.
		expect(vessel.boxIndex).toBe(4);
		expect(vessel.description).toMatch(/^<p>When you <strong><em>cast a Codex spell/);
		expect(vessel.description).not.toMatch(/Consequences/);
		expect(markArcanumMoveNames(backOf("hectumel-codex"), "hectumel-codex"))
			.toContain('data-move-slug="darksome-vessel" role="button" tabindex="0">DARKSOME VESSEL</span>');
	});

	it("finds a shipped move on every card the book gives mysteries to", () => {
		const withMoves = DOCS.filter(d => /<h3>Moves?<\/h3>/.test(d.flags?.stonetop?.back?.description ?? ""));
		expect(withMoves.length).toBeGreaterThan(10);
		expect(withMoves.map(d => d.flags.stonetop.slug)).toContain("hectumel-codex");
		for (const doc of withMoves) {
			const moves = parseArcanumMoves(doc.flags.stonetop.back.description);
			expect(moves.length, doc.flags.stonetop.slug).toBeGreaterThan(0);
			for (const move of moves) {
				expect(move.name, doc.flags.stonetop.slug).toMatch(/^[A-Z]/);
				expect(move.slug, doc.flags.stonetop.slug).toBeTruthy();
				expect(move.description, `${doc.flags.stonetop.slug}/${move.slug}`).toMatch(/\S/);
			}
		}
	});
});

describe("findArcanumMove", () => {
	it("resolves a move by its parsed slug", () => {
		expect(findArcanumMove(backOf("azure-hand"), "eye-of-the-storm").name).toBe("EYE OF THE STORM");
	});

	it("answers null for a slug the card does not print", () => {
		expect(findArcanumMove(backOf("azure-hand"), "no-such-move")).toBeNull();
	});
});

describe("markArcanumMoveNames", () => {
	const marked = markArcanumMoveNames(backOf("azure-hand"), "azure-hand");

	it("wraps each move name in a handle carrying its card and move slugs", () => {
		expect(marked).toContain('<span class="stonetop-arcanum-move-name" data-arcanum-slug="azure-hand"'
			+ ' data-move-slug="eye-of-the-storm" role="button" tabindex="0">EYE OF THE STORM</span>');
	});

	it("leaves the learned box and the charge track outside the handle", () => {
		// The □ still has to reach the marker pass as a bare glyph, and the ○ track after
		// BATTERY is the move's own resource, not part of what you click.
		expect(marked).toContain("<strong>□ <span class=\"stonetop-arcanum-move-name\"");
		expect(markArcanumMoveNames(backOf("storm-markings"), "storm-markings"))
			.toContain("STORM'S FURY</span> ○○○○</strong>");
	});

	it("changes no glyph counts, so the marker pass still indexes the same boxes", () => {
		const glyphs = html => (html.match(/[□○◇]/g) ?? []).join("");
		for (const doc of DOCS) {
			const back = doc.flags?.stonetop?.back?.description ?? "";
			expect(glyphs(markArcanumMoveNames(back, doc.flags.stonetop.slug)), doc.flags.stonetop.slug)
				.toBe(glyphs(back));
		}
	});

	it("touches nothing outside the Moves section", () => {
		const back = backOf("azure-hand");
		const tail = back.slice(back.indexOf("<h3>Consequences</h3>"));
		expect(marked).toContain(tail);
	});

	it("returns the description unchanged when the card prints no moves", () => {
		const back = backOf("gold-ring");
		expect(markArcanumMoveNames(back, "gold-ring")).toBe(back);
	});
});

// A minor arcanum's structured back.move ("When you use ink of powdered cinnabar…") as a move
// record, so its trigger opens and rolls the way a mystery's name does.
describe("condensedArcanumMove", () => {
	const missive = () => DOCS.find(d => d.flags?.stonetop?.slug === "time-worn-missive").flags.stonetop.back.move;

	it("rolls the stat the card names, as a clickable move record", () => {
		const move = condensedArcanumMove(missive());
		expect(move.slug).toBe(CONDENSED_MOVE_SLUG);
		expect(move.roll).toBe("int");
		expect(move.boxIndex).toBe(null);
		expect(move.name).toMatch(/^When you use ink of powdered cinnabar/);
	});

	it("reads the stat off the text when the card sets none, and none when the text rolls none", () => {
		expect(condensedArcanumMove({ name: "When you pray", description: "<p>roll +WIS: on a 10+…</p>" }).roll).toBe("wis");
		expect(condensedArcanumMove({ name: "When you pray", rollType: "CHA", description: "<p>roll +WIS</p>" }).roll).toBe("cha");
		expect(condensedArcanumMove({ name: "When you listen", description: "<p>You hear it.</p>" }).roll).toBe(null);
	});

	// Book II p.518: the Timeless Vault's runes, "on a 6- ... (and don't mark XP)". The clause is only in the
	// back's prose, not the condensed move's own text.
	it("marks no XP on the Timeless Vault's 6-, read off its back", () => {
		const vault = DOCS.find(d => d.flags?.stonetop?.slug === "timeless-vault").flags.stonetop.back;
		expect(condensedArcanumMove(vault.move, { backDescription: vault.description }).noXpOnMiss).toBe(true);
		expect(condensedArcanumMove(missive(), { backDescription: backOf("time-worn-missive") }).noXpOnMiss).toBe(false);
		expect(condensedArcanumMove({ name: "When you", description: "<p>roll +CON: on a 6-, don't mark XP.</p>" }).noXpOnMiss).toBe(true);
		// A back with a Moves section is other moves' prose, not this one's.
		expect(condensedArcanumMove({ name: "When you", description: "<p>roll +CON</p>" },
			{ backDescription: "<h3>Moves</h3><p><strong>□ OTHER</strong> on a 6-, don't mark XP.</p>" }).noXpOnMiss).toBe(false);
	});

	it("is null for a card with no condensed move", () => {
		expect(condensedArcanumMove(null)).toBe(null);
		expect(condensedArcanumMove({ name: "", description: "" })).toBe(null);
	});

	it("can never collide with a mystery's slug", () => {
		for (const d of DOCS) {
			for (const m of parseArcanumMoves(d.flags?.stonetop?.back?.description ?? "")) expect(m.slug).not.toBe(CONDENSED_MOVE_SLUG);
		}
	});
});

// Most shipped minors carry the book's card text AND a shorter retelling of the same move
// (`back.move`), and every view of the back printed both, one after the other: a player asked
// whether the card was meant to repeat its first paragraph. A retold move is dropped where nothing
// rolls it (item sheet, chat card, print), and on the Arcana tab its handle moves onto the back's
// own trigger, so the card still rolls the move with no second copy printed.
describe("a condensed move the back already prints", () => {
	const minors = DOCS.filter(d => d.flags?.stonetop?.back?.move && !d.flags.stonetop.major);
	const triggerText = (back, at) => back.slice(at.start, at.end);

	it("is judged retold on the shipped cards that retell, and kept on the ones that add a move", () => {
		const retold = minors.filter(d => condensedMoveRetold(d.flags.stonetop.back.move, d.flags.stonetop.back.description));
		expect(retold.length).toBeGreaterThanOrEqual(55);
		// Measured 2026-12-08: these state a move the back never prints in full.
		for (const slug of ["huge-wooden-sphere", "small-strange-book", "carvings-in-a-cave", "half-buried-plaque"]) {
			const { back } = DOCS.find(d => d.flags.stonetop.slug === slug).flags.stonetop;
			expect(condensedMoveRetold(back.move, back.description), slug).toBe(false);
		}
	});

	it("finds a trigger in the back for every shipped move it judges retold", () => {
		for (const d of minors) {
			const { back, slug } = d.flags.stonetop;
			if (!condensedMoveRetold(back.move, back.description)) continue;
			expect(condensedMoveTrigger(back.move, back.description), slug).not.toBe(null);
		}
	});

	// The trigger regex is shared and global: a front parse that stops partway must not leave
	// condensedMoveTrigger starting past the back's trigger (the move would print twice).
	it("finds the trigger no matter what was parsed before it", () => {
		const move = { name: "When you wear the ring at dawn" };
		const back = "<p>When you <strong><em>wear the ring at dawn</em></strong>, it glows.</p>";
		parseArcanumFrontMoves("<p>When you <strong><em>hold the ring to the light</em></strong>, roll +WIS. On a 10+, you see.</p>"
			+ "<p>Later, and more words to pad this paragraph out. When you <strong><em>speak the word of the ring aloud in the dark</em></strong>, it hums.</p>");
		expect(condensedMoveTrigger(move, back)).not.toBe(null);
	});

	it("hangs the handle on the trigger the move names, not on a later one", () => {
		const ring = DOCS.find(d => d.flags.stonetop.slug === "gold-ring").flags.stonetop.back;
		expect(triggerText(ring.description, condensedMoveTrigger(ring.move, ring.description)))
			.toBe("spend the better part of a day wearing the ring and worshipping Helior in full sunlight");
		// An aside the name leaves out, and two runs of one sentence joined in the name.
		const vellum = DOCS.find(d => d.flags.stonetop.slug === "stretched-vellum").flags.stonetop.back;
		expect(triggerText(vellum.description, condensedMoveTrigger(vellum.move, vellum.description))).toMatch(/^hold forth a bit of one beast \(fur/);
		const cave = DOCS.find(d => d.flags.stonetop.slug === "creepy-cave").flags.stonetop.back;
		expect(triggerText(cave.description, condensedMoveTrigger(cave.move, cave.description))).toBe("cruelly kill a warm-blooded being in the cave");
	});

	// A homebrew back long enough to hold every common word of a short move must not swallow it:
	// with no trigger printed as one, the move says something the back never says.
	it("keeps a move the back never prints as a trigger, however many of its words the back holds", () => {
		const back = "<p>A plain gold ring. When you wear it, the night is quiet; ask the old ones what the ring was, at a "
			+ "question of the GM's choosing, and they ask you one in turn.</p>";
		const move = { name: "When you wear the ring at night", description: "<p>Ask the GM a question.</p>" };
		expect(condensedMoveRetold(move, back)).toBe(false);
		expect(foldCondensedMove(back, move, "x")).toBe(null);
	});

	it("hangs the handle on the run that covers the name, not an earlier phrase sharing a few of its words", () => {
		const back = "<p>Hold <strong><em>the ring</em></strong> to the light and it glows.</p>"
			+ "<p>When you <strong><em>wear the ring at dawn</em></strong>, you see true until noon.</p>";
		const move = { name: "When you wear the ring at dawn", description: "<p>You see true until noon.</p>" };
		expect(triggerText(back, condensedMoveTrigger(move, back))).toBe("wear the ring at dawn");
		// Nothing but the short phrase: no trigger, so the move stays printed.
		const onlyPhrase = "<p>Hold <strong><em>the ring</em></strong> to the light. When you wear the ring at dawn, you see true until noon.</p>";
		expect(condensedMoveTrigger(move, onlyPhrase)).toBe(null);
		expect(condensedMoveRetold(move, onlyPhrase)).toBe(false);
	});

	it("takes the first run of a trigger the name joins from two (the Bow with No String)", () => {
		const bow = DOCS.find(d => d.flags.stonetop.slug === "bow-with-no-string").flags.stonetop.back;
		expect(triggerText(bow.description, condensedMoveTrigger(bow.move, bow.description))).toBe("speak the secret word");
	});

	it("folds the handle into the back's prose, adding no words and no glyphs", () => {
		const ring = DOCS.find(d => d.flags.stonetop.slug === "gold-ring").flags.stonetop.back;
		const folded = foldCondensedMove(ring.description, ring.move, "gold-ring");
		expect(folded).toContain(`<strong><em><span class="stonetop-arcanum-move-name" data-arcanum-slug="gold-ring" data-move-slug="${CONDENSED_MOVE_SLUG}" role="button" tabindex="0">spend the better part`);
		expect(folded.replace(/<[^>]+>/g, "")).toBe(ring.description.replace(/<[^>]+>/g, ""));
	});

	it("is null where the move must stay printed: a move of its own, or no trigger to hang it on", () => {
		const sphere = DOCS.find(d => d.flags.stonetop.slug === "huge-wooden-sphere").flags.stonetop.back;
		expect(foldCondensedMove(sphere.description, sphere.move, "huge-wooden-sphere")).toBe(null);
		const move = { name: "When you wake it", description: "<p>It wakes.</p>" };
		expect(foldCondensedMove("<p>When you wake it, it wakes.</p>", move, "x")).toBe(null);
		expect(foldCondensedMove("<p>Anything.</p>", null, "x")).toBe(null);
	});
});
