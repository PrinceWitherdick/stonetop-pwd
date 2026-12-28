// The book's own love letters: the one written for the first adventure (Book I, p.266) and the four
// under "Writing love letters" (p.569). The Write a Love Letter window offers them to start from
// (actors/character/love-letter-start.js), to be changed there; nobody's world has a Rhianna.
//
// Each is what the window's fields would hold for it (love-letters.js#buildLoveLetterData's input),
// with `to` (who the book addresses it to) and `page` for the chooser's row.
//
// HOW THE BOOK'S ONE BLOCK OF TEXT IS SPLIT. A letter that says "on a 10+, pick 1; on a 7-9, pick 2"
// over a list holds that as its options and pick counts, and one that says what each result means
// holds those words as its results, so neither is said again in the text: the reader's window and
// the roll card print them from the fields. Words a result adds to its picks ("...and your captors
// know they're being followed") are that result's own.
//
// "Mark XP" is as each letter prints it: three say it on their 6- and two (both Blodwen's) do not.
//
// The book's titles are ours: it gives a letter none, and the window asks for one. Each is a phrase
// out of its letter. Its long dashes are commas and colons here, as everywhere in the system's words.
//
// ⚠ Seren's creatures keep the book's asterisks, never dashes. Dashed lines are a list, and the
// first list in a rolled move's text is ticked from on its roll card (utils/chat.js
// #pickableMoveDescription): four creatures to tick, on a letter that asks for no pick.

const SIGNED = "XOXO - your GM";

export const BOOK_LOVE_LETTERS = Object.freeze([
	{
		id: "seren",
		to: "Blodwen",
		page: 266,
		name: "Seren's Tales",
		description: [
			"Dear Blodwen,",
			"Seren the Crone has told you countless tales of unnatural creatures in the Wood. Lately, though, she's been bringing up things that steal away children, such as:\n"
				+ "* Fae, like the White Billies (eternal revelers), Blush-of-Dawn (who seeks adoration), and Auntie Sallow (who \"protects\" the innocent)\n"
				+ "* The glasbren, beautiful tree spirits who've been known to entrance comely mortals\n"
				+ "* Swyn, big snakes with monkey-like faces, hypnotic eyes, and mesmerizing voices\n"
				+ "* The Fomoraij, of which she barely whispers, ancient evils hiding in the earth",
			"Old Seren does drone on, and she rarely tells a story the same way twice, so let's see how well you've been listening. Roll +INT.",
			"When you spend 1 Story and tell us the name of one of Seren's tales, ask the GM a question about one of the creatures described above. The GM will tell you something interesting, useful, and relevant, as revealed by the tale.",
		].join("\n\n"),
		rollType: "int",
		results: {
			success: "Hold 2 Stories.",
			partial: "Hold 1 Story.",
			failure: "Hold 1 Story, but when you spend it, the GM will tell you two versions of the story with conflicting information, only one of which is true.",
		},
		noXpOnMiss: true,
		signed: "xoxo - your GM",
	},
	{
		id: "rhianna",
		to: "Rhianna",
		page: 569,
		name: "Speaking of Worries",
		description: [
			"Dear Rhianna,",
			"You got back from a few days hunting to find everyone talking about Caradoc, Vahid, and their trip to the Tower. As if you didn't have enough to worry about. Speaking of worries, roll +Fortunes.",
		].join("\n\n"),
		rollType: "fortunes",
		options: [
			"Owain's been calling for folks to \"do something\" about Vahid. Who has been agreeing with him, that you would not have expected?",
			"Wini (Cerys's eldest) has been acting out, badly. How so?",
			"Crinwin jumped one of your crew while out hunting (who?); they're home, but badly hurt (how so?)",
		],
		picks: { success: 1, partial: 2, failure: 3 },
		signed: SIGNED,
	},
	{
		id: "caradoc",
		to: "Caradoc",
		page: 569,
		name: "A Deal at the Greenhouse",
		description: [
			"Dear Caradoc,",
			"You and Morwenna are still tied up, but you're at the greenhouse. Tell us what unpleasant truth you had to reveal to seal the deal, then roll +CHA.",
		].join("\n\n"),
		rollType: "cha",
		options: [
			"You've slyly loosened your bonds",
			"Morwenna's calm & playing along (else, she's freaking right out)",
			"They haven't separated you and Morwenna yet (else, they have)",
		],
		picks: { success: 2, partial: 1, failure: 1 },
		results: {
			success: "",
			partial: "",
			failure: "Your captors clearly know they're being followed: they're laying a trap!",
		},
		signed: SIGNED,
	},
	{
		id: "vahid",
		to: "Vahid",
		page: 569,
		name: "A Quiet, Cozy Winter",
		description: [
			"Dear Vahid,",
			"It's been a quiet, cozy winter, with plenty of time inside. What unlikely aspect of a personality has the Mindgem revealed, now that you've spent so much time with it?",
			"Now, ask the Mindgem a question about the Makers, their history, or their arts. You've gleaned a clear and useful answer, and even a few follow-up questions. But also, roll +WIS.",
		].join("\n\n"),
		rollType: "wis",
		results: {
			success: "You've not neglected anyone nor anything.",
			partial: "Tell us who you've let down in some little way.",
			failure: "Tell us who you've let down and why they're still upset.",
		},
		signed: SIGNED,
	},
	{
		id: "tierny",
		to: "Blodwen",
		page: 569,
		name: "As for Tierny",
		description: [
			"Dear Blodwen (read after Rhianna),",
			"Dawn finds you all hiding in a cart, rattling out into the fields after a sleepless night tending to Tierny and the others (with Brin's able help). What personal advice did you give Brin before you left?",
			"As for Tierny, roll +INT. If Rhianna's turn led to casualties, then roll with disadvantage.",
		].join("\n\n"),
		rollType: "int",
		results: {
			success: "Tierny has made a full recovery and few will know how close she was to death.",
			partial: "She's up and will recover, but your name will spread as a miracle-worker.",
			failure: "Either she dies and becomes a martyr, or lives on as a husk of her former self (your call).",
		},
		noXpOnMiss: true,
		signed: SIGNED,
	},
]);
