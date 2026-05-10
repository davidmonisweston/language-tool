import { AppState, CEFRBand, CanDoStatement, CourseSection, Exercise, GrammarPattern, LanguageItem, Lesson, LessonIntro, PassageType, PlacementTask, UserProfile } from "@/lib/types";

type LessonSeed = {
  id: string;
  sectionId: string;
  title: string;
  cefrBand: CEFRBand;
  chapterLabel: string;
  targetSkills: string[];
  prerequisiteTags: string[];
  itemIds: string[];
  grammarPatternIds: string[];
  stretchPreview: boolean;
  prompts: {
    retrieval: { prompt: string; outputs: string[]; hint?: string };
    input: { prompt: string; outputs: string[]; transcript?: string; passageType?: PassageType; passageText?: string; passageMeta?: Record<string, string> };
    comprehension_task: { prompt: string; outputs: string[]; hint?: string };
    noticing: { prompt: string; outputs: string[]; hint?: string };
    focus_on_form: { prompt: string; outputs: string[]; hint?: string };
    controlled_practice: { prompt: string; outputs: string[]; hint?: string };
    production: { prompt: string; outputs: string[]; hint?: string };
    transfer: { prompt: string; outputs: string[]; hint?: string };
    reflection: { prompt: string; outputs: string[] };
  };
};

export const DEMO_USER_ID = "demo-user";

export const defaultUser: UserProfile = {
  id: DEMO_USER_ID,
  email: "learner@example.com",
  currentBand: "A1 Review",
  goal: "living in NL/BE",
  selfRatedCefr: "A1",
  duolingoStatus: "Finished sections 1-3",
  lessonLength: "10-15",
  skillFocus: ["writing", "listening"],
  overrideB1: false
};

export const courseSections: CourseSection[] = [
  { id: "intro-1-9", phase: "phase_1", label: "Intro Units 1-9", cefrBand: "Intro", ordering: 1 },
  { id: "a1-10-39", phase: "phase_1", label: "A1 Units 10-39", cefrBand: "A1 Review", ordering: 2 },
  { id: "a1-40-69", phase: "phase_1", label: "A1 Units 40-69", cefrBand: "A1 Review", ordering: 3 },
  { id: "a2-70-123", phase: "phase_1", label: "A2 Units 70-123", cefrBand: "A2 Consolidation", ordering: 4 },
  { id: "a2-b1-bridge", phase: "phase_1", label: "A2–B1 Brug: Verbinding, register en mening", cefrBand: "A2 Consolidation", ordering: 5, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-1", phase: "phase_2", label: "B1 Chapter 1: Personal identity and life story", cefrBand: "B1 Bridge", ordering: 6, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-2", phase: "phase_2", label: "B1 Chapter 2: Work, study, and professional routines", cefrBand: "B1 Bridge", ordering: 7, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-3", phase: "phase_2", label: "B1 Chapter 3: Housing, neighbourhoods, and services", cefrBand: "B1 Bridge", ordering: 8, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-4", phase: "phase_2", label: "B1 Chapter 4: Health, wellbeing, and appointments", cefrBand: "B1 Bridge", ordering: 9, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-5", phase: "phase_2", label: "B1 Chapter 5: Travel, transport, and public systems", cefrBand: "B1 Bridge", ordering: 10, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-6", phase: "phase_2", label: "B1 Chapter 6: Education and lifelong learning", cefrBand: "B1 Bridge", ordering: 11, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-7", phase: "phase_2", label: "B1 Chapter 7: Media, news, and digital life", cefrBand: "B1 Bridge", ordering: 12, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-8", phase: "phase_2", label: "B1 Chapter 8: Social relationships and conflict", cefrBand: "B1 Bridge", ordering: 13, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-9", phase: "phase_2", label: "B1 Chapter 9: Opinions, preferences, and arguments", cefrBand: "B1 Bridge", ordering: 14, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-10", phase: "phase_2", label: "B1 Chapter 10: Society, government, and institutions", cefrBand: "B1 Bridge", ordering: 15, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-11", phase: "phase_2", label: "B1 Chapter 11: Money, work rights, and practical administration", cefrBand: "B1 Bridge", ordering: 16, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-12", phase: "phase_2", label: "B1 Chapter 12: Culture, history, and Dutch-speaking regions", cefrBand: "B1 Bridge", ordering: 17, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-13", phase: "phase_2", label: "B1 Chapter 13: Environment, sustainability, and public debate", cefrBand: "B1 Bridge", ordering: 18, prerequisiteBand: "A2 Consolidation" },
  { id: "b1-ch-14", phase: "phase_2", label: "B1 Chapter 14: B1 integration projects", cefrBand: "B1 Bridge", ordering: 19, prerequisiteBand: "A2 Consolidation" }
];

export const languageItems: LanguageItem[] = [
  { id: "item-goedemorgen", text: "Goedemorgen", translation: "Good morning", lemma: "goedemorgen", pos: "chunk", cefr: "A1", source: "duolingo", tags: ["intro", "greeting"], introducedAt: "intro-1-9", notes: "Survival greeting.", audioUrl: "/audio/goedemorgen.mp3" },
  { id: "item-ik-woon", text: "Ik woon in Utrecht.", translation: "I live in Utrecht.", lemma: "wonen", pos: "verb", cefr: "A1", source: "duolingo", tags: ["housing", "identity"], introducedAt: "a1-10-39", notes: "Use for personal introductions." },
  { id: "item-heeft", text: "heeft", translation: "has", lemma: "hebben", pos: "verb", cefr: "A1", source: "duolingo", tags: ["present-tense"], introducedAt: "a1-40-69", notes: "Third-person present tense." },
  { id: "item-gegaan", text: "gegaan", translation: "gone", lemma: "gaan", pos: "verb", cefr: "A2", source: "duolingo", tags: ["perfect-tense", "movement"], introducedAt: "a2-70-123", notes: "Often combines with zijn in perfect tense." },
  { id: "item-afspraak", text: "afspraak", translation: "appointment", lemma: "afspraak", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["health", "services"], introducedAt: "b1-ch-4", notes: "Used for doctor or service appointments." },
  { id: "item-cv", text: "cv", translation: "resume", lemma: "cv", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["work", "study"], introducedAt: "b1-ch-2", notes: "Useful for professional routines and applications." },
  { id: "item-balie", text: "balie", translation: "service desk", lemma: "balie", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["housing", "services"], introducedAt: "b1-ch-3", notes: "Common in municipal and service interactions." },
  { id: "item-overstappen", text: "overstappen", translation: "to change trains or buses", lemma: "overstappen", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["travel", "transport"], introducedAt: "b1-ch-5", notes: "Useful in public transport tasks." },
  { id: "item-opleiding", text: "opleiding", translation: "training course", lemma: "opleiding", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["education"], introducedAt: "b1-ch-6", notes: "Used for study and professional development." },
  { id: "item-bron", text: "bron", translation: "source", lemma: "bron", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["media", "digital-life"], introducedAt: "b1-ch-7", notes: "Useful in media and information literacy tasks." },
  { id: "item-meningsverschil", text: "meningsverschil", translation: "difference of opinion", lemma: "meningsverschil", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["opinions", "conflict"], introducedAt: "b1-ch-8", notes: "Useful in argument and mediation tasks." },
  { id: "item-volgens-mij", text: "volgens mij", translation: "in my opinion", lemma: "volgens", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["opinions", "argument"], introducedAt: "b1-ch-9", notes: "Softens and frames an opinion." },
  { id: "item-gemeente", text: "gemeente", translation: "municipality", lemma: "gemeente", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["society", "government"], introducedAt: "b1-ch-10", notes: "Key public-institution vocabulary." },
  { id: "item-contract", text: "contract", translation: "contract", lemma: "contract", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["money", "rights"], introducedAt: "b1-ch-11", notes: "Useful in work-rights and administration contexts." },
  { id: "item-erfgoed", text: "erfgoed", translation: "heritage", lemma: "erfgoed", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["culture", "history"], introducedAt: "b1-ch-12", notes: "Used in cultural and regional discussions." },
  { id: "item-duurzaam", text: "duurzaam", translation: "sustainable", lemma: "duurzaam", pos: "adjective", cefr: "B1", source: "contact_b1", tags: ["environment", "debate"], introducedAt: "b1-ch-13", notes: "Useful in public debate around sustainability." },
  { id: "item-samenvatting", text: "samenvatting", translation: "summary", lemma: "samenvatting", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["integration", "writing"], introducedAt: "b1-ch-14", notes: "Useful in integrated B1 output tasks." },
  // A1 — family
  { id: "item-moeder", text: "moeder", translation: "mother", lemma: "moeder", pos: "noun", cefr: "A1", source: "duolingo", tags: ["family", "identity"], introducedAt: "a1-10-39", notes: "Core family noun. De moeder (de-word)." },
  { id: "item-vader", text: "vader", translation: "father", lemma: "vader", pos: "noun", cefr: "A1", source: "duolingo", tags: ["family", "identity"], introducedAt: "a1-10-39", notes: "Core family noun. De vader (de-word)." },
  { id: "item-broer", text: "broer", translation: "brother", lemma: "broer", pos: "noun", cefr: "A1", source: "duolingo", tags: ["family", "identity"], introducedAt: "a1-10-39", notes: "De broer. Plurilingual note: zus/broer vs. sister/brother — direct cognates absent." },
  { id: "item-zus", text: "zus", translation: "sister", lemma: "zus", pos: "noun", cefr: "A1", source: "duolingo", tags: ["family", "identity"], introducedAt: "a1-10-39", notes: "De zus. Informal; formal: zuster." },
  // A1 — home
  { id: "item-kamer", text: "kamer", translation: "room", lemma: "kamer", pos: "noun", cefr: "A1", source: "duolingo", tags: ["home", "housing"], introducedAt: "a1-10-39", notes: "De kamer. Er zijn drie kamers." },
  { id: "item-tuin", text: "tuin", translation: "garden", lemma: "tuin", pos: "noun", cefr: "A1", source: "duolingo", tags: ["home", "housing"], introducedAt: "a1-10-39", notes: "De tuin. Common in both NL and BE Dutch." },
  // A1 — modals
  { id: "item-kunnen", text: "kunnen", translation: "to be able to / can", lemma: "kunnen", pos: "verb", cefr: "A1", source: "duolingo", tags: ["modal", "present-tense"], introducedAt: "a1-40-69", notes: "Ik kan, jij kunt, hij kan. Key modal at A1." },
  { id: "item-moeten", text: "moeten", translation: "to have to / must", lemma: "moeten", pos: "verb", cefr: "A1", source: "duolingo", tags: ["modal", "present-tense"], introducedAt: "a1-40-69", notes: "Ik moet, jij moet, hij moet. Irregular in spelling pattern." },
  // A2 — perfect tense (hebben)
  { id: "item-gekocht", text: "gekocht", translation: "bought", lemma: "kopen", pos: "verb", cefr: "A2", source: "duolingo", tags: ["perfect-tense", "shopping"], introducedAt: "a2-70-123", notes: "Past participle of kopen; pairs with heb/heeft/hebben." },
  { id: "item-gezien", text: "gezien", translation: "seen", lemma: "zien", pos: "verb", cefr: "A2", source: "duolingo", tags: ["perfect-tense"], introducedAt: "a2-70-123", notes: "Past participle of zien; irregular strong verb." },
  { id: "item-zou", text: "zou", translation: "would", lemma: "zullen", pos: "verb", cefr: "A2", source: "duolingo", tags: ["conditional", "modal"], introducedAt: "a2-70-123", notes: "Conditional/hypothetical form. Ik zou, jij zou, hij zou. Confusable with zal (future)." },
  // A2–B1 bridge — connectors
  { id: "item-omdat", text: "omdat", translation: "because", lemma: "omdat", pos: "connector", cefr: "A2", source: "duolingo", tags: ["connector", "word-order"], introducedAt: "a2-b1-bridge", notes: "Omdat pushes verb to end of clause. Confusable_with: want (which does not)." },
  { id: "item-hoewel", text: "hoewel", translation: "although", lemma: "hoewel", pos: "connector", cefr: "B1", source: "contact_b1", tags: ["connector", "contrast"], introducedAt: "a2-b1-bridge", notes: "Concessive connector; verb goes to end. Formal register." },
  // B1 — professional identity
  { id: "item-werkzaam", text: "werkzaam als", translation: "working as", lemma: "werkzaam", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "identity"], introducedAt: "b1-ch-1", notes: "Professional chunk. More formal than 'ik werk als'. Common in CVs and introductions." },
  { id: "item-opgroeien", text: "opgroeien", translation: "to grow up", lemma: "opgroeien", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["identity", "past-events"], introducedAt: "b1-ch-1", notes: "Separable verb: op + groeien. Ik ben opgegroeid (perfectum with zijn)." },
  { id: "item-van-plan", text: "van plan zijn om te", translation: "to plan to", lemma: "van plan", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["future-plans", "intention"], introducedAt: "b1-ch-1", notes: "Ik ben van plan om te + infinitive. Common in spoken and written B1." },
  { id: "item-hopen", text: "hopen", translation: "to hope", lemma: "hopen", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["future-plans", "emotion"], introducedAt: "b1-ch-1", notes: "Ik hoop dat... or ik hoop te... Regular verb." },
];

export const grammarPatterns: GrammarPattern[] = [
  { id: "gp-inversion", pattern: "Inversion after time phrase", explanation: "After a time adverbial like gisteren, put the verb before the subject.", prerequisiteIds: [] },
  { id: "gp-perfect-zijn", pattern: "Perfect tense with zijn for movement verbs", explanation: "Movement verbs like gaan often use zijn in the perfect tense.", prerequisiteIds: [] },
  { id: "gp-register-opinion", pattern: "Softening opinions", explanation: "Use ik vind, volgens mij, and misschien to manage register in discussions.", prerequisiteIds: ["gp-inversion"] },
  { id: "gp-possessives", pattern: "Possessive pronouns: mijn/jouw/zijn/haar", explanation: "Use mijn for I, jouw for you, zijn for he, haar for she before a noun.", prerequisiteIds: [] },
  { id: "gp-er-is", pattern: "Er is / er zijn", explanation: "Er is introduces a singular noun; er zijn introduces a plural noun. Used for existence.", prerequisiteIds: [] },
  { id: "gp-modals-a1", pattern: "Modal verbs: kunnen, moeten, willen", explanation: "Modals take an infinitive: Ik kan fietsen. Ik moet werken. They are conjugated; the infinitive is at the end.", prerequisiteIds: ["gp-inversion"] },
  { id: "gp-hebben-perfect", pattern: "Perfect tense with hebben", explanation: "Non-movement, non-state verbs take hebben in the perfect: Ik heb gekocht, gezien, gewerkt. Participle = ge- + stem + -t/d.", prerequisiteIds: ["gp-perfect-zijn"] },
  { id: "gp-conditional", pattern: "Conditional with zou", explanation: "Zou + infinitive expresses hypothetical/conditional: Ik zou graag studeren. Als ik tijd had, zou ik gaan.", prerequisiteIds: ["gp-inversion"] },
  { id: "gp-connectors", pattern: "Subordinating connectors: omdat, hoewel, terwijl", explanation: "These connectors send the verb to the end: Ik fiets, omdat het snel is. Contrast with want (no inversion).", prerequisiteIds: ["gp-inversion"] },
  { id: "gp-u-register", pattern: "Formal register: u instead of jij/jou", explanation: "In formal contexts, use u (you-formal). The verb takes -t: Heeft u een afspraak? Kunt u komen?", prerequisiteIds: [] },
  { id: "gp-opinion-b1", pattern: "Opinion framing: volgens mij, ik vind dat, naar mijn mening", explanation: "Use ik vind dat + clause, or volgens mij / naar mijn mening before an opinion statement. Register varies: volgens mij is neutral; naar mijn mening is more formal.", prerequisiteIds: ["gp-register-opinion"] },
  { id: "gp-future-plans", pattern: "Future and intention: van plan zijn om te, hopen te, gaan", explanation: "Ik ben van plan om te + inf (planned intention). Ik hoop te + inf (hope). Ik ga + inf (near future). All take infinitive at end.", prerequisiteIds: ["gp-modals-a1"] },
  { id: "gp-mediation-relay", pattern: "Indirect speech and relay: hij/zij zegt dat, volgens [naam]", explanation: "To relay someone's words: Thomas zegt dat hij leraar is. Indirect speech shifts verb to end of clause.", prerequisiteIds: ["gp-connectors"] },
];

const chapterSeed: LessonSeed[] = [
  {
    id: "lesson-intro-greetings",
    sectionId: "intro-1-9",
    title: "Essential greetings and simple questions",
    cefrBand: "Intro",
    chapterLabel: "Intro Units 1-9",
    targetSkills: ["reading", "writing", "listening", "speaking"],
    prerequisiteTags: [],
    itemIds: ["item-goedemorgen"],
    grammarPatternIds: [],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Type the Dutch for 'Good morning'.", outputs: ["Goedemorgen"], hint: "Start with goed..." },
      input: {
        prompt: "Listen and type exactly what you hear.",
        outputs: ["Goedemorgen, hoe gaat het?"],
        transcript: "Goedemorgen, hoe gaat het?",
      },
      comprehension_task: { prompt: "Wie stelt de vraag 'hoe gaat het'?", outputs: ["Fatima"], hint: "Kijk naar de tweede regel." },
      noticing: { prompt: "What fixed greeting opens the exchange?", outputs: ["Goedemorgen"], hint: "It is the first word of the chat." },
      focus_on_form: { prompt: "Welke vaste begroeting opent het gesprek? Schrijf alleen dat woord.", outputs: ["Goedemorgen"], hint: "Het is het eerste woord van het gesprek." },
      controlled_practice: { prompt: "Vul in: '_____, hoe gaat het met jou?' (gebruik de ochtendbegroeting)", outputs: ["Goedemorgen"], hint: "Begin het gesprek zoals Thomas deed." },
      production: { prompt: "Write a two-line greeting exchange with a neighbor. Include a question and a reply.", outputs: ["Goedemorgen, hoe gaat het?"], hint: "Use a greeting plus one question." },
      transfer: { prompt: "Use Goedemorgen to greet a shop assistant in the morning and add a follow-up question.", outputs: ["Goedemorgen"], hint: "Start with Goedemorgen, then optionally ask hoe gaat het." },
      reflection: { prompt: "Wat was vandaag moeilijk? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-a1-home",
    sectionId: "a1-10-39",
    title: "Talking about where you live",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 10-39",
    targetSkills: ["writing", "reading"],
    prerequisiteTags: ["identity"],
    itemIds: ["item-ik-woon"],
    grammarPatternIds: [],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Translate into Dutch: 'I live in Utrecht.'", outputs: ["Ik woon in Utrecht."], hint: "Start with Ik..." },
      input: {
        prompt: "Waar woont Lisa's zus?",
        outputs: ["Rotterdam"],
        passageType: "email",
        passageText: "Hallo klas,\n\nMijn naam is Lisa. Ik woon in Utrecht, maar ik kom uit Groningen. Mijn zus woont in Rotterdam. We zien elkaar elke maand.\n\nGroetjes,\nLisa",
        passageMeta: { from: "Lisa de Vries", to: "klas@taleninstituut.nl", subject: "Even voorstellen" }
      },
      comprehension_task: { prompt: "Waar woont Lisa's zus?", outputs: ["Rotterdam"], hint: "Kijk naar de tweede zin." },
      noticing: { prompt: "Which verb tells you where someone lives?", outputs: ["woon", "woont"], hint: "Look for the living verb." },
      focus_on_form: { prompt: "Schrijf twee korte voorbeelden: 'ik woon' en 'zij woont'.", outputs: ["ik woon", "zij woont"], hint: "Ik → woon. Zij/hij → woont." },
      controlled_practice: { prompt: "Vul in: 'Mijn broer ___ in Den Haag.' (gebruik de juiste vorm van wonen)", outputs: ["woont"], hint: "Derde persoon enkelvoud." },
      production: { prompt: "Write one sentence about where you live and one about someone else in your life.", outputs: ["Ik woon in"], hint: "Use woon for yourself and woont for the other person." },
      transfer: { prompt: "Write a short profile sentence for a housing website introducing where you live.", outputs: ["Ik woon in"], hint: "Keep it short and factual." },
      reflection: { prompt: "Welke vorm van 'wonen' is het moeilijkst voor jou? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-a1-routines",
    sectionId: "a1-40-69",
    title: "Present tense routines and possession",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 40-69",
    targetSkills: ["writing", "speaking"],
    prerequisiteTags: ["present-tense"],
    itemIds: ["item-heeft"],
    grammarPatternIds: [],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Fill the missing word: 'Lisa ___ een fiets.'", outputs: ["heeft"], hint: "Third-person singular of hebben." },
      input: {
        prompt: "Wat heeft Mehmets collega na de vergaderingen?",
        outputs: ["sport", "ze heeft sport"],
        passageType: "chat",
        passageText: "Jana: Wat doet je collega vandaag?\nMehmet: Ze heeft drie vergaderingen! En daarna heeft ze sport.\nJana: Druk! Heeft ze een auto?\nMehmet: Nee, ze heeft een fiets."
      },
      comprehension_task: { prompt: "Wat heeft Mehmets collega na de vergaderingen?", outputs: ["sport", "ze heeft sport"], hint: "Kijk naar de tweede zin." },
      noticing: { prompt: "What form of hebben appears multiple times in the chat?", outputs: ["heeft"], hint: "Same verb form each time." },
      focus_on_form: { prompt: "Schrijf twee zinnen met 'heeft': één over een persoon en één over een ding.", outputs: ["heeft"], hint: "Gebruik heeft als derde persoon van hebben." },
      controlled_practice: { prompt: "Vul in: 'De directeur ___ vandaag drie afspraken.' (gebruik heeft)", outputs: ["heeft"], hint: "Derde persoon enkelvoud van hebben." },
      production: { prompt: "Write two present-tense sentences with heeft about a busy person's day.", outputs: ["heeft"], hint: "Keep the subject in third-person singular." },
      transfer: { prompt: "Describe a family member's busy day using heeft at least once.", outputs: ["heeft"], hint: "Add one object after the verb." },
      reflection: { prompt: "Wat heb jij vandaag? Schrijf één zin met 'ik heb'.", outputs: ["ik heb"] }
    }
  },
  {
    id: "lesson-a2-perfect",
    sectionId: "a2-70-123",
    title: "Talking about yesterday with movement verbs",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2 Units 70-123",
    targetSkills: ["writing", "listening"],
    prerequisiteTags: ["perfect-tense", "movement"],
    itemIds: ["item-gegaan"],
    grammarPatternIds: ["gp-inversion", "gp-perfect-zijn"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Complete: 'Ik ben naar de winkel ___.'", outputs: ["gegaan"], hint: "Past participle of gaan." },
      input: {
        prompt: "Hoe is Joris naar de markt gegaan?",
        outputs: ["gelopen", "ik ben gelopen"],
        passageType: "chat",
        passageText: "Sanne: Hé, wat heb je gisteren gedaan?\nJoris: Ik ben naar de markt gegaan en daarna heb ik een film gekeken.\nSanne: Leuk! Ben je met de fiets gegaan?\nJoris: Nee, ik ben gelopen. Het was mooi weer."
      },
      comprehension_task: { prompt: "Hoe is Joris naar de markt gegaan?", outputs: ["gelopen", "ik ben gelopen", "hij is gelopen", "te voet"], hint: "Kijk naar de laatste twee regels." },
      noticing: { prompt: "Which auxiliary verb is used with the movement verb gaan in the chat?", outputs: ["ben", "zijn"], hint: "It is not hebben." },
      focus_on_form: { prompt: "Welk hulpwerkwoord gebruik je bij gaan in de perfectum? Schrijf de hele zin: 'Ik ___ naar de markt ___.'", outputs: ["ben", "gegaan", "ik ben naar de markt gegaan"], hint: "Bewegingswerkwoorden gebruiken zijn, niet hebben." },
      controlled_practice: { prompt: "Vertaal naar het Nederlands: 'She went to school yesterday.'", outputs: ["Zij is gisteren naar school gegaan", "Ze is gisteren naar school gegaan"], hint: "Gebruik zijn + gegaan + tijdsadverbium." },
      production: { prompt: "Describe one movement action you did yesterday in Dutch.", outputs: ["gisteren", "ben", "gegaan"], hint: "Time phrase + ben + past participle." },
      transfer: { prompt: "Now write about a friend who went somewhere yesterday. Switch to third person.", outputs: ["is", "gegaan"], hint: "Use is instead of ben for third person singular." },
      reflection: { prompt: "Ben je gisteren ergens naartoe gegaan? Schrijf één zin.", outputs: ["ben", "gegaan"] }
    }
  },
  {
    id: "lesson-b1-identity",
    sectionId: "b1-ch-1",
    title: "Life story snapshots",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-ik-woon", "item-gegaan"],
    grammarPatternIds: ["gp-register-opinion"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf: 'Ik ben in [stad/land] opgegroeid, maar nu woon ik in [stad].'", outputs: ["opgegroeid", "woon", "ben opgegroeid"], hint: "Verbind verleden met heden." },
      input: {
        prompt: "Waarom is Amara naar Utrecht verhuisd?",
        outputs: ["werk", "voor mijn werk"],
        passageType: "article",
        passageText: "Mijn naam is Amara Diallo. Ik ben in Dakar geboren, maar ik woon al acht jaar in Nederland. Eerst woonde ik in Amsterdam bij mijn neef, maar vier jaar geleden ben ik naar Utrecht verhuisd voor mijn werk. Ik werk als verpleegkundige in het UMC Utrecht. In mijn vrije tijd leer ik Nederlands en ga ik graag fietsen langs de grachten.",
        passageMeta: { title: "Kennismaking" }
      },
      comprehension_task: { prompt: "Waarom is Amara naar Utrecht verhuisd?", outputs: ["werk", "voor mijn werk", "voor haar werk"], hint: "Kijk naar de derde zin." },
      noticing: { prompt: "Which connectors help the writer contrast past and present in the article?", outputs: ["maar", "nu", "eerst"], hint: "Look for two or three short linking words." },
      focus_on_form: { prompt: "Welke twee connectoren in de tekst verbinden verleden en heden? Schrijf ze op.", outputs: ["maar", "nu", "eerst"], hint: "Let op de zinnen die een verandering beschrijven." },
      controlled_practice: { prompt: "Schrijf één zin met 'eerst ... maar nu ...' over een verandering in je leven.", outputs: ["eerst", "maar nu", "maar"], hint: "Beschrijf een verandering van toen naar nu." },
      production: { prompt: "Write 3-4 sentences introducing your background and current routine.", outputs: ["ik", "woon"], hint: "Link past and present clearly." },
      transfer: { prompt: "Write a short self-introduction for a class forum in a friendly but complete tone.", outputs: ["ik", "werk", "woon"], hint: "Keep the tone friendly but include where you live and what you do." },
      reflection: { prompt: "Wat vond je moeilijk in deze les? Schrijf één zin in het Nederlands.", outputs: [""] }
    }
  },
  {
    id: "lesson-a1-family",
    sectionId: "a1-10-39",
    title: "Familie en relaties",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 10-39",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["identity"],
    itemIds: ["item-moeder", "item-vader", "item-broer", "item-zus"],
    grammarPatternIds: ["gp-possessives"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Hoe zeg je 'mother', 'father', 'brother' en 'sister' in het Nederlands? Schrijf alle vier.", outputs: ["moeder", "vader", "broer", "zus"], hint: "Vier familiewoorden." },
      input: {
        prompt: "Hoeveel broers en zussen heeft Jana?",
        outputs: ["één broer", "twee zussen", "broer en twee zussen"],
        passageType: "email",
        passageMeta: { from: "Jana Kovač", to: "klas@taleninstituut.nl", subject: "Mijn familie" },
        passageText: "Hallo klas,\n\nIk wil jullie vertellen over mijn familie. Ik heb één broer en twee zussen. Mijn broer woont in Praag, maar mijn zussen wonen hier in Nederland. Mijn moeder en vader wonen nog in Tsjechië.\n\nGroetjes,\nJana"
      },
      comprehension_task: { prompt: "Waar wonen Jana's zussen?", outputs: ["Nederland", "hier", "hier in Nederland"], hint: "Kijk naar de derde zin." },
      noticing: { prompt: "Welk bezittelijk voornaamwoord gebruikt Jana voor haar familieleden? Schrijf het woord.", outputs: ["mijn"], hint: "Eén woord, voor elk familielid." },
      focus_on_form: { prompt: "Vul in: '___ broer, ___ moeder, ___ vader' (jouw bezittelijk voornaamwoord voor ik).", outputs: ["mijn", "mijn broer", "mijn moeder"], hint: "Ik → ___" },
      controlled_practice: {
        prompt: "Schrijf een zin met een bezittelijk voornaamwoord: 'Mijn/Zijn/Haar [familielid] woont in [stad].' Bijvoorbeeld: 'Haar broer woont in Praag.'",
        outputs: ["mijn", "zijn", "haar"],
        hint: "Gebruik mijn, zijn of haar voor het familielid."
      },
      production: { prompt: "Schrijf 3–4 zinnen over jouw familie. Gebruik mijn, zijn, haar en de familiewoorden.", outputs: ["mijn", "heeft", "woont"], hint: "Beschrijf minstens twee familieleden." },
      transfer: { prompt: "Beschrijf de familie van een bekende persoon of een filmfiguur. Gebruik zijn/haar.", outputs: ["zijn", "haar", "heeft"], hint: "Gebruik derde persoon." },
      reflection: { prompt: "Welk familiewoord wil je het meest oefenen? Schrijf één zin ermee.", outputs: [""] }
    }
  },
  {
    id: "lesson-a1-home-description",
    sectionId: "a1-10-39",
    title: "Jouw huis beschrijven",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 10-39",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["housing"],
    itemIds: ["item-kamer", "item-tuin"],
    grammarPatternIds: ["gp-er-is"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Hoe zeg je 'there is' en 'there are' in het Nederlands?", outputs: ["er is", "er zijn"], hint: "Twee constructies: enkelvoud en meervoud." },
      input: {
        prompt: "Wat heeft Bas' appartement niet?",
        outputs: ["balkon", "geen balkon"],
        passageType: "chat",
        passageText: "Lena: Hoe is je nieuwe appartement?\nBas: Super! Er zijn drie kamers en een kleine tuin.\nLena: Heb je een keuken met ramen?\nBas: Ja, de keuken is groot. Maar er is geen balkon helaas.\nLena: Dat is jammer. Toch fijn!"
      },
      comprehension_task: { prompt: "Wat heeft Bas' appartement niet?", outputs: ["balkon", "geen balkon"], hint: "Kijk naar de vierde regel." },
      noticing: { prompt: "Welke twee constructies gebruikt Bas om te beschrijven wat er is en wat er niet is? Schrijf ze op.", outputs: ["er zijn", "er is geen", "er is"], hint: "Een positieve en een negatieve constructie." },
      focus_on_form: { prompt: "Vul de werkwoorden in: 'In mijn kamer ___ een bureau. Er ___ twee ramen.' Schrijf beide antwoorden: is, zijn.", outputs: ["is", "zijn"], hint: "Enkelvoud → is. Meervoud → zijn." },
      controlled_practice: { prompt: "Beschrijf twee dingen in jouw kamer met 'er is' of 'er zijn'.", outputs: ["er is", "er zijn"], hint: "Schrijf twee losse zinnen." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw huis of kamer. Gebruik er is, er zijn en er is geen.", outputs: ["er is", "er zijn", "kamer"], hint: "Beschrijf wat er wel en niet is." },
      transfer: { prompt: "Beschrijf de ideale woning voor jou. Wat is er wel en niet? Gebruik er is, er zijn en er is geen.", outputs: ["er is", "er zijn", "er is geen"], hint: "Jouw droomhuis: positief én negatief." },
      reflection: { prompt: "Schrijf één zin over jouw kamer met er is of er zijn.", outputs: ["er is", "er zijn"] }
    }
  },
  {
    id: "lesson-a1-modals",
    sectionId: "a1-40-69",
    title: "Kunnen, moeten en willen",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 40-69",
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["present-tense"],
    itemIds: ["item-kunnen", "item-moeten"],
    grammarPatternIds: ["gp-modals-a1"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Vertaal naar het Nederlands: 'I can cycle. She must work. He wants to eat.'", outputs: ["ik kan fietsen", "zij moet werken", "hij wil eten"], hint: "Drie modale werkwoorden." },
      input: {
        prompt: "Wat kan Roos doen op vrijdag?",
        outputs: ["werken", "vrijdag thuiswerken", "thuis werken"],
        passageType: "email",
        passageMeta: { from: "Roos Janssen", to: "team@bedrijf.nl", subject: "Mijn week" },
        passageText: "Hallo team,\n\nIk kan deze week niet altijd op kantoor zijn. Maandag moet ik naar de dokter. Dinsdag en woensdag kan ik werken op kantoor. Donderdag wil ik thuiswerken. Vrijdag kan ik weer gewoon werken.\n\nTot snel,\nRoos"
      },
      comprehension_task: { prompt: "Wanneer moet Roos naar de dokter?", outputs: ["maandag"], hint: "Kijk naar de tweede zin." },
      noticing: { prompt: "Schrijf alle drie de modale werkwoorden die Roos gebruikt in de e-mail.", outputs: ["kan", "moet", "wil"], hint: "Drie verschillende modale werkwoorden." },
      focus_on_form: { prompt: "Vul in: 'Ik ___ niet komen vandaag. Maar morgen ___ ik werken.' (kunnen)", outputs: ["kan", "kan"], hint: "Eerste persoon van kunnen." },
      controlled_practice: { prompt: "Schrijf drie zinnen: één met kan, één met moet, één met wil. Zet in elke zin een infinitief aan het eind.", outputs: ["kan", "moet", "wil"], hint: "Onderwerp + modal + ... + infinitief." },
      production: { prompt: "Schrijf 3–4 zinnen over wat jij deze week kan, moet en wil doen.", outputs: ["kan", "moet", "wil"], hint: "Gebruik de drie modale werkwoorden." },
      transfer: { prompt: "Schrijf een korte e-mail aan je manager over jouw schema deze week. Gebruik minstens twee modale werkwoorden.", outputs: ["kan", "moet", "wil"], hint: "Gebruik een informele of formele toon." },
      reflection: { prompt: "Schrijf één zin: wat moet jij vandaag doen?", outputs: ["moet"] }
    }
  },
  {
    id: "lesson-a1-word-order",
    sectionId: "a1-40-69",
    title: "Woordvolgorde: inversie na tijdsuitdrukkingen",
    cefrBand: "A1 Review",
    chapterLabel: "A1 Units 40-69",
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["present-tense", "word-order"],
    itemIds: ["item-heeft", "item-kunnen"],
    grammarPatternIds: ["gp-inversion"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Schrijf: 'Gisteren + ik + werken' als een correcte Nederlandse zin.", outputs: ["Gisteren werkte ik", "Gisteren heb ik gewerkt"], hint: "Het werkwoord komt vóór het onderwerp na een tijdswoord." },
      input: {
        prompt: "Wat doet Mehmet elke ochtend als eerste?",
        outputs: ["ontbijt", "hij ontbijt", "koffie"],
        passageType: "social_post",
        passageMeta: { author: "Mehmet Yilmaz" },
        passageText: "Elke ochtend ontbijt ik om zeven uur. Daarna ga ik met de fiets naar mijn werk. Op maandag heeft mijn team een vergadering. Soms werkt mijn collega thuis, maar dan bellen we."
      },
      comprehension_task: { prompt: "Hoe gaat Mehmet naar zijn werk?", outputs: ["fiets", "met de fiets"], hint: "Kijk naar de tweede zin." },
      noticing: { prompt: "Kijk naar de eerste zin: 'Elke ochtend ontbijt ik.' Welk woord staat op de tweede positie?", outputs: ["ontbijt", "het werkwoord"], hint: "Het werkwoord staat direct na het tijdswoord." },
      focus_on_form: { prompt: "Herschrijf: 'Ik werk elke dag.' → begin met 'Elke dag...'", outputs: ["Elke dag werk ik"], hint: "Zet het werkwoord op de tweede positie." },
      controlled_practice: { prompt: "Schrijf twee zinnen die beginnen met een tijdswoord: één met 'morgen' en één met 'soms'.", outputs: ["morgen", "soms"], hint: "Tijdswoord + werkwoord + onderwerp + rest." },
      production: { prompt: "Beschrijf jouw dagelijkse routine in 3–4 zinnen. Begin minstens twee zinnen met een tijdswoord.", outputs: ["elke", "dan", "daarna", "soms"], hint: "Gebruik: elke dag, daarna, soms, altijd." },
      transfer: { prompt: "Schrijf een bericht over het dagschema van een collega of vriend. Begin minstens twee zinnen met een tijdswoord.", outputs: ["elke", "daarna", "dan"], hint: "Gebruik de derde persoon en tijdswoorden." },
      reflection: { prompt: "Schrijf één zin die begint met 'Morgen...'", outputs: ["morgen"] }
    }
  },
  {
    id: "lesson-a2-hebben",
    sectionId: "a2-70-123",
    title: "Perfectum met hebben: weekendactiviteiten",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2 Units 70-123",
    targetSkills: ["writing", "reading"],
    prerequisiteTags: ["perfect-tense"],
    itemIds: ["item-gekocht", "item-gezien"],
    grammarPatternIds: ["gp-hebben-perfect"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Schrijf de perfectumvorm: 'Ik (kopen) nieuwe schoenen.'", outputs: ["heb gekocht", "ik heb gekocht"], hint: "Hebben + ge- + stam + -t" },
      input: {
        prompt: "Wat heeft Roos zaterdag gedaan? Noem twee dingen.",
        outputs: ["gegeten", "film gekeken", "met vrienden gegeten"],
        passageType: "chat",
        passageText: "Tom: Wat heb jij dit weekend gedaan?\nRoos: Ik heb veel gedaan! Zaterdag heb ik met vrienden gegeten, en daarna hebben we een film gekeken.\nTom: Leuk! Heb je ook gewinkeld?\nRoos: Ja, ik heb nieuwe schoenen gekocht. En jij?\nTom: Ik heb thuis gewerkt... saai."
      },
      comprehension_task: { prompt: "Wat heeft Roos zaterdag gedaan? Noem twee dingen.", outputs: ["gegeten", "film gekeken", "schoenen gekocht"], hint: "Kijk naar de tweede en derde regel." },
      noticing: { prompt: "Welk hulpwerkwoord wordt in alle perfectumzinnen in de chat gebruikt?", outputs: ["heb", "hebben"], hint: "Kijk naar het hulpwerkwoord, niet het deelwoord." },
      focus_on_form: { prompt: "Maak het voltooid deelwoord: werken → ___, kopen → ___, kijken → ___", outputs: ["gewerkt", "gekocht", "gekeken"], hint: "Ge- + stam + -t of -d" },
      controlled_practice: { prompt: "Schrijf: 'Gisteren ___ ik brood ___.' (kopen)", outputs: ["heb", "gekocht"], hint: "Heb + voltooid deelwoord aan het eind." },
      production: { prompt: "Schrijf 3–4 zinnen over wat jij dit weekend hebt gedaan. Gebruik hebben + voltooid deelwoord.", outputs: ["heb", "hebben", "gekocht", "gezien"], hint: "Gebruik minstens twee verschillende deelwoorden." },
      transfer: { prompt: "Vertel in 2–3 zinnen over het weekend van een vriend of vriendin. Gebruik de derde persoon.", outputs: ["heeft", "hebben"], hint: "Derde persoon enkelvoud: heeft + deelwoord." },
      reflection: { prompt: "Schrijf één zin over iets dat je gisteren hebt gedaan.", outputs: ["heb", "heeft"] }
    }
  },
  {
    id: "lesson-a2-conditional",
    sectionId: "a2-70-123",
    title: "Zou en graag: wensen en hypothetische situaties",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2 Units 70-123",
    targetSkills: ["writing", "reading"],
    prerequisiteTags: ["modal"],
    itemIds: ["item-zou"],
    grammarPatternIds: ["gp-conditional"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Hoe zeg je 'I would like to' in het Nederlands? Schrijf twee varianten.", outputs: ["ik zou graag", "ik zou willen"], hint: "Gebruik zou + graag of willen." },
      input: {
        prompt: "Wat zou Yasmin doen als ze meer tijd had? Noem twee dingen.",
        outputs: ["yoga", "taal leren", "Portugees", "elke dag yoga"],
        passageType: "social_post",
        passageMeta: { author: "Yasmin El Kadi" },
        passageText: "Als ik meer tijd had, zou ik elke dag yoga doen. 🧘\nEn ik zou graag een nieuwe taal leren — misschien Portugees!\nWat zou jij doen met een vrije week? 👇\n[44 reacties]"
      },
      comprehension_task: { prompt: "Wat zou Yasmin doen als ze meer tijd had? Noem twee dingen.", outputs: ["yoga", "taal leren", "Portugees"], hint: "Kijk naar de eerste twee regels." },
      noticing: { prompt: "Welke twee constructies gebruikt Yasmin om een wens of hypothetische situatie te beschrijven?", outputs: ["zou", "zou graag"], hint: "Beide beginnen met zou." },
      focus_on_form: { prompt: "Vul in: 'Als ik meer geld had, ___ ik een reis maken.'", outputs: ["zou"], hint: "Hypothetische zin: als ... zou ..." },
      controlled_practice: { prompt: "Schrijf: 'Ik ___ graag naar Spanje gaan.' (zou)", outputs: ["zou"], hint: "Zou + graag + infinitief." },
      production: { prompt: "Schrijf 2–3 zinnen over wat jij zou doen met een vrije week. Gebruik zou of zou graag.", outputs: ["zou", "graag"], hint: "Hypothetisch of als wens." },
      transfer: { prompt: "Reageer op Yasmin's post: vertel wat jij zou doen met een vrije week, in 2–3 zinnen.", outputs: ["zou", "ik zou"], hint: "Schrijf een sociale reactie, informeel maar correct." },
      reflection: { prompt: "Schrijf één wens met 'Ik zou graag...' die echt voor jou geldt.", outputs: ["zou graag"] }
    }
  },
  {
    id: "lesson-a2-mediation",
    sectionId: "a2-70-123",
    title: "Mediation: een verhaal doorgeven",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2 Units 70-123",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["perfect-tense", "identity"],
    itemIds: ["item-gegaan", "item-gekocht"],
    grammarPatternIds: ["gp-hebben-perfect", "gp-perfect-zijn"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf één zin in de perfectum over iets dat iemand anders heeft gedaan. Gebruik 'hij heeft' of 'zij is'.", outputs: ["hij heeft", "zij is", "heeft", "is"], hint: "Derde persoon + perfectum." },
      input: {
        prompt: "Waar is Amara naartoe gegaan voor haar werk?",
        outputs: ["Utrecht", "Utrecht verhuisd", "naar Utrecht"],
        passageType: "article",
        passageMeta: { title: "Amara's eerste jaar in Nederland" },
        passageText: "Amara Diallo kwam vijf jaar geleden uit Senegal naar Nederland. In het begin was alles moeilijk: de taal, het weer en de cultuur. Maar Amara leerde snel Nederlands en maakte nieuwe vrienden op haar werk in Utrecht. Nu voelt ze zich thuis in Nederland en heeft ze een appartement met een tuin."
      },
      comprehension_task: { prompt: "In de derde zin staan twee dingen die Amara hielpen in Nederland. Welke twee zijn dat?", outputs: ["ze leerde snel Nederlands en maakte nieuwe vrienden", "ze leerde snel Nederlands", "ze maakte nieuwe vrienden", "Nederlands en nieuwe vrienden"], hint: "Kijk alleen naar de derde zin: één antwoord gaat over taal, één over mensen." },
      noticing: { prompt: "Welke tijduitdrukking laat zien hoe lang Amara al in Nederland woont?", outputs: ["vijf jaar geleden", "vijf jaar"], hint: "Kijk naar de eerste zin." },
      focus_on_form: { prompt: "Herschrijf de informatie als indirecte rede: 'Amara zegt dat ze...' (gebruik twee dingen uit de tekst)", outputs: ["amara zegt dat ze", "dat ze"], hint: "Amara zegt dat ze + volledige bijzin met werkwoord achteraan." },
      controlled_practice: { prompt: "Vul het profiel in voor Amara:\nNaam: ___\nHerkomst: ___\nWoonplaats nu: ___\nWoningtype: ___", outputs: ["Amara", "Senegal", "Utrecht", "een appartement met een tuin"], hint: "Gebruik de tekst als bron." },
      production: { prompt: "Je vriend spreekt geen Nederlands. Schrijf hem/haar 3–4 zinnen in het Nederlands over Amara. Gebruik eigen woorden.", outputs: ["amara", "is", "heeft", "woont"], hint: "Gebruik de perfectum en de derde persoon." },
      transfer: { prompt: "Schrijf nu een formeel kort profiel van Amara voor een inschrijvingsformulier (3–4 zinnen).", outputs: ["mevrouw", "is", "afkomstig", "woont"], hint: "Formeel register: mevrouw Diallo, is afkomstig uit, woont in..." },
      reflection: { prompt: "Wat vind je moeilijker: jouw eigen verhaal of het verhaal van iemand anders vertellen? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-bridge-connectors",
    sectionId: "a2-b1-bridge",
    title: "Verbindingswoorden: ideeën samenvoegen",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2–B1 Brug",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["word-order"],
    itemIds: ["item-omdat", "item-hoewel"],
    grammarPatternIds: ["gp-connectors", "gp-inversion"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Welke twee woorden gebruik je om een reden te geven: één met werkwoord-achteraan en één zonder? Schrijf beide.", outputs: ["omdat", "want"], hint: "Omdat → verb final. Want → not." },
      input: {
        prompt: "Waarom fietsen veel mensen naar hun werk? Noem twee redenen uit de tekst.",
        outputs: ["snel", "goedkoop"],
        passageType: "article",
        passageMeta: { title: "Fietsen in de stad: voor- en nadelen" },
        passageText: "Veel mensen fietsen naar hun werk, omdat het snel en goedkoop is. Maar in de winter is het niet altijd prettig, want het regent vaak. Hoewel fietsen goed is voor het milieu, zijn niet alle wegen even veilig. Toch kiezen steeds meer mensen voor de fiets, dus de gemeente bouwt nieuwe fietspaden."
      },
      comprehension_task: { prompt: "Waarom fietsen veel mensen naar hun werk? Noem twee redenen.", outputs: ["snel", "goedkoop"], hint: "Kijk naar de eerste zin." },
      noticing: { prompt: "Schrijf alle verbindingswoorden op die je in de tekst ziet.", outputs: ["omdat", "maar", "want", "hoewel", "dus"], hint: "Er zijn vijf verschillende." },
      focus_on_form: { prompt: "Wat is het verschil in woordvolgorde? Schrijf twee zinnen: één met 'omdat' en één met 'want' over hetzelfde onderwerp.", outputs: ["omdat", "want"], hint: "Omdat: werkwoord achteraan. Want: normale volgorde." },
      controlled_practice: { prompt: "Verbind de zinnen met 'omdat': 'Het regent. Ik neem de bus.' Schrijf: 'Ik neem de bus omdat het regent.'", outputs: ["ik neem de bus omdat het regent", "omdat het regent"], hint: "Na omdat staat het werkwoord achteraan: omdat het regent." },
      production: { prompt: "Schrijf 3–4 zinnen over een voor- en nadeel van iets. Gebruik minstens drie verschillende verbindingswoorden.", outputs: ["maar", "omdat", "want", "dus", "hoewel"], hint: "Gebruik contrasterende en beredenerende connectoren." },
      transfer: { prompt: "Schrijf een korte tekst voor of tegen openbaar vervoer in de stad. Gebruik drie verbindingswoorden.", outputs: ["maar", "omdat", "hoewel", "want", "dus"], hint: "Gebruik ook hoewel voor een toegeving." },
      reflection: { prompt: "Welk verbindingswoord wil je meer oefenen? Schrijf één zin ermee.", outputs: [""] }
    }
  },
  {
    id: "lesson-bridge-register",
    sectionId: "a2-b1-bridge",
    title: "Formeel en informeel: register aanpassen",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2–B1 Brug",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["identity"],
    itemIds: ["item-afspraak"],
    grammarPatternIds: ["gp-u-register"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Hoe zeg je 'you' formeel en informeel in het Nederlands? Schrijf beide vormen.", outputs: ["u", "jij", "je"], hint: "Eén formeel, twee informeel." },
      input: {
        prompt: "Wat vraagt Sanne in beide berichten? Is het hetzelfde verzoek?",
        outputs: ["helpen", "formulier", "ja", "hetzelfde"],
        passageType: "article",
        passageMeta: { title: "Twee berichten, één verzoek" },
        passageText: "Informeel:\nSanne: Hé Bas! Kun je me helpen? Ik weet niet hoe je dat formulier invult.\nBas: Tuurlijk! Stuur me een foto.\n\nFormeel:\nGeachte heer De Vries,\nZou u mij kunnen helpen met het invullen van het formulier? Ik weet helaas niet hoe ik te werk moet gaan.\nMet vriendelijke groet,\nSanne van der Berg"
      },
      comprehension_task: { prompt: "Noem drie verschillen tussen het informele en het formele bericht.", outputs: ["u", "geachte", "met vriendelijke groet", "zou u", "tuurlijk"], hint: "Kijk naar de aanhef, het werkwoord en de afsluiting." },
      noticing: { prompt: "Welke formele aanspreekvorm en welke beleefde werkwoordsvorm gebruikt Sanne in de formele versie?", outputs: ["u", "zou u kunnen"], hint: "Twee elementen: aanspreekvorm en werkwoordskeuze." },
      focus_on_form: { prompt: "Herschrijf 'Kun je me helpen?' als formele vraag met 'u'.", outputs: ["Zou u mij kunnen helpen?", "Kunt u mij helpen?"], hint: "Gebruik zou u of kunt u." },
      controlled_practice: { prompt: "Herschrijf deze informele zin formeel: 'Hey, stuur me de info!'", outputs: ["Zou u mij de informatie kunnen sturen?", "Kunt u de informatie sturen?"], hint: "Gebruik u, zou u, en een beleefde afsluiting." },
      production: { prompt: "Schrijf een formele e-mail aan een instelling over één vraag of probleem. Gebruik u, geachte en een formele afsluiting.", outputs: ["u", "geachte", "vriendelijke groet", "zou u"], hint: "Drie onderdelen: aanhef, vraag/probleem, afsluiting." },
      transfer: { prompt: "Schrijf nu hetzelfde verzoek als een informeel bericht aan een vriend.", outputs: ["hey", "hoi", "kun je", "tuurlijk"], hint: "Informeel: korter, directer, geen formele afsluiting." },
      reflection: { prompt: "Wanneer gebruik je 'u' en wanneer 'jij'? Schrijf een vuistregel in één zin.", outputs: ["u", "jij"] }
    }
  },
  {
    id: "lesson-bridge-opinion",
    sectionId: "a2-b1-bridge",
    title: "Mening geven en onderbouwen",
    cefrBand: "A2 Consolidation",
    chapterLabel: "A2–B1 Brug",
    targetSkills: ["reading", "writing"],
    prerequisiteTags: ["identity"],
    itemIds: ["item-volgens-mij"],
    grammarPatternIds: ["gp-opinion-b1", "gp-connectors"],
    stretchPreview: false,
    prompts: {
      retrieval: { prompt: "Noem drie manieren om in het Nederlands een mening te beginnen.", outputs: ["ik vind", "volgens mij", "naar mijn mening", "ik denk dat"], hint: "Drie verschillende opiniefrases." },
      input: {
        prompt: "Wat vindt Ravi een probleem met de winkelsluitingstijden?",
        outputs: ["te vroeg", "tot 18:00", "werken tot 18:00", "sluit te vroeg"],
        passageType: "social_post",
        passageMeta: { author: "Ravi Sharma" },
        passageText: "Ik vind dat Nederlandse winkels te vroeg sluiten. Volgens mij is dit slecht voor mensen die werken tot 18:00. Naar mijn mening zouden de winkels minstens tot 21:00 open moeten zijn.\nWat denken jullie? #Nederland #winkeltijden\n[38 reacties · 91 likes]"
      },
      comprehension_task: { prompt: "Wat vindt Ravi een probleem met de winkelsluitingstijden?", outputs: ["te vroeg", "tot 18:00", "werken tot 18:00"], hint: "Kijk naar de eerste twee zinnen." },
      noticing: { prompt: "Schrijf de drie opiniefrases op die Ravi in zijn post gebruikt.", outputs: ["ik vind dat", "volgens mij", "naar mijn mening"], hint: "Drie verschillende frases in drie zinnen." },
      focus_on_form: { prompt: "Gebruik 'ik vind dat' + bijzin: 'Ik vind dat winkels langer ___.' (openblijven)", outputs: ["open moeten blijven", "openblijven", "open blijven"], hint: "Na 'ik vind dat' staat het werkwoord achteraan." },
      controlled_practice: { prompt: "Schrijf één zin met 'volgens mij' over openbaar vervoer, onderwijs of werk.", outputs: ["volgens mij"], hint: "Volgens mij + claim. Voeg een reden toe met want of omdat." },
      production: { prompt: "Schrijf twee samenhangende opiniezinnen over een onderwerp dat jou interesseert. Gebruik een opiniefrase en een reden.", outputs: ["ik vind", "volgens mij", "want", "omdat"], hint: "Opiniefrase + claim + reden (want/omdat)." },
      transfer: { prompt: "Reageer op Ravi's post: geef jouw eigen mening over winkelsluitingstijden of een ander onderwerp, in 2–3 zinnen.", outputs: ["ik vind", "ik denk", "want", "maar"], hint: "Gebruik een andere opiniefrase dan Ravi." },
      reflection: { prompt: "Schrijf één mening over iets in jouw leven met een opiniefrase.", outputs: ["ik vind", "volgens mij", "naar mijn mening"] }
    }
  },
  {
    id: "lesson-b1-professional",
    sectionId: "b1-ch-1",
    title: "Werk en studie: jouw professionele verhaal",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-werkzaam", "item-afstuderen"],
    grammarPatternIds: ["gp-hebben-perfect", "gp-perfect-zijn"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf één zin in de perfectum over iets dat je hebt gedaan voor jouw werk of studie.", outputs: ["heb", "ben", "gewerkt", "gestudeerd", "afgestudeerd"], hint: "Gebruik hebben of zijn + voltooid deelwoord." },
      input: {
        prompt: "Wat doet Mehmet op dit moment naast zijn werk?",
        outputs: ["opleiding", "data-analyse", "extra opleiding volgen"],
        passageType: "social_post",
        passageMeta: { author: "Mehmet Yilmaz via LinkedIn" },
        passageText: "Ik ben werkzaam als software-ontwikkelaar bij een bedrijf in Utrecht. Ik heb in 2019 afgestudeerd aan de TU Delft in Informatica. Daarvoor heb ik twee jaar stage gelopen bij een startup in Amsterdam. Op dit moment volg ik een extra opleiding in data-analyse, omdat ik mijn carrière wil uitbreiden."
      },
      comprehension_task: { prompt: "Wat doet Mehmet op dit moment naast zijn werk?", outputs: ["opleiding", "data-analyse", "extra opleiding"], hint: "Kijk naar de laatste zin." },
      noticing: { prompt: "Welke drie chronologische tijduitdrukkingen helpen Mehmet zijn verhaal in volgorde te vertellen?", outputs: ["in 2019", "daarvoor", "op dit moment"], hint: "Van vroeger naar nu." },
      focus_on_form: { prompt: "Gebruik 'werkzaam als' in een zin over jezelf of iemand die je kent.", outputs: ["werkzaam als", "ik ben werkzaam als"], hint: "Ik ben werkzaam als + functietitel." },
      controlled_practice: { prompt: "Vul in: 'Ik ___ in 2021 ___ aan de Hogeschool.' (afstuderen, perfectum met zijn)", outputs: ["ben", "afgestudeerd"], hint: "Afstuderen gebruikt zijn in de perfectum." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw werk- of studiegeschiedenis. Gebruik chronologische tijduitdrukkingen en de perfectum.", outputs: ["heb", "ben", "eerst", "daarna", "nu", "op dit moment"], hint: "Van vroeger naar nu: eerst..., daarna..., nu..." },
      transfer: { prompt: "Schrijf een korte LinkedIn-bio voor jezelf of een fictief persoon (4–5 zinnen). Gebruik werkzaam als en chronologische uitdrukkingen.", outputs: ["werkzaam als", "afgestudeerd", "op dit moment", "daarvoor"], hint: "Professioneel maar niet te formeel." },
      reflection: { prompt: "Welk onderdeel van je professionele verhaal is het moeilijkst in het Nederlands? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-b1-origins",
    sectionId: "b1-ch-1",
    title: "Herkomst en thuis voelen",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-opgroeien", "item-ik-woon"],
    grammarPatternIds: ["gp-perfect-zijn", "gp-connectors"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf: 'Ik ben in [stad/land] opgegroeid.' Gebruik jouw eigen informatie.", outputs: ["opgegroeid", "ben opgegroeid"], hint: "Opgroeien gebruikt zijn in de perfectum." },
      input: {
        prompt: "Waar is Nilufar opgegroeid en waar woont ze nu?",
        outputs: ["Oezbekistan", "Gent", "België"],
        passageType: "article",
        passageMeta: { title: "Meerdere thuis" },
        passageText: "Voor veel mensen is 'thuis' niet één plek. Nilufar Rashidova is opgegroeid in Oezbekistan, maar woont al tien jaar in Gent, België. \"Mijn roots zijn in Tasjkent, maar ik voel me hier ook thuis,\" zegt ze. \"Je kunt meerdere thuizen hebben.\" Haar kinderen zijn opgegroeid in België en spreken zowel Oezbeeks als Nederlands. Nilufar vindt dat tweetaligheid een rijkdom is."
      },
      comprehension_task: { prompt: "Waar is Nilufar opgegroeid en waar woont ze nu?", outputs: ["Oezbekistan", "Gent", "België", "Tasjkent"], hint: "Kijk naar de tweede zin." },
      noticing: { prompt: "Hoe combineert Nilufar twee thuizen in één zin? Schrijf de zin op.", outputs: ["mijn roots zijn in tasjkent maar ik voel me hier ook thuis", "maar", "ook"], hint: "Let op de twee plaatsen en het verbindingswoord." },
      focus_on_form: { prompt: "Gebruik 'opgegroeid' in een zin met een tijdsindicator: 'Ik ben [wanneer/waar] opgegroeid.'", outputs: ["opgegroeid", "ben opgegroeid"], hint: "Perfectum: zijn + opgegroeid." },
      controlled_practice: { prompt: "Vul in: 'Haar kinderen zijn ___ in België ___.' (opgroeien, perfectum)", outputs: ["opgegroeid"], hint: "Zijn + opgegroeid." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw afkomst en waar je je thuis voelt. Gebruik 'opgegroeid' en 'ik voel me thuis in'.", outputs: ["opgegroeid", "thuis", "voel me", "maar"], hint: "Verbind verleden met heden; gebruik maar of toch." },
      transfer: { prompt: "Schrijf een kort portret van iemand die je kent of een fictief persoon die ergens anders is opgegroeid dan waar hij/zij nu woont.", outputs: ["opgegroeid in", "woont nu in", "thuis", "maar"], hint: "Derde persoon: is opgegroeid in, woont nu in, voelt zich..." },
      reflection: { prompt: "Wat betekent 'thuis' voor jou? Schrijf één zin in het Nederlands.", outputs: ["thuis", "voel me"] }
    }
  },
  {
    id: "lesson-b1-future",
    sectionId: "b1-ch-1",
    title: "Toekomstplannen en ambities",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["identity"],
    itemIds: ["item-van-plan", "item-hopen"],
    grammarPatternIds: ["gp-future-plans"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Hoe zeg je 'I plan to...' in het Nederlands? Schrijf de constructie volledig.", outputs: ["ik ben van plan om te", "van plan om te"], hint: "Ik ben van plan om te + infinitief." },
      input: {
        prompt: "Wat wil Marta eerst doen en wat daarna?",
        outputs: ["ervaring opdoen", "winkel openen", "eigen bedrijf starten"],
        passageType: "chat",
        passageText: "Yaw: Wat zijn je plannen voor de komende jaren?\nMarta: Ik ben van plan om een eigen bedrijf te starten. Eerst wil ik nog twee jaar ervaring opdoen.\nYaw: Wauw! En daarna?\nMarta: Dan hoop ik een kleine winkel te openen. Ik droom ervan om mijn eigen baas te zijn.\nYaw: Klinkt geweldig. Ik plan om een master te doen en daarna te emigreren.\nMarta: Naar welk land?\nYaw: Canada of Nieuw-Zeeland misschien. We zien wel!"
      },
      comprehension_task: { prompt: "Wat wil Marta eerst doen en wat daarna?", outputs: ["ervaring opdoen", "winkel openen", "eerst ervaring"], hint: "Lees de tweede en vierde regel van Marta." },
      noticing: { prompt: "Schrijf drie uitdrukkingen die Marta en Yaw gebruiken om toekomstplannen te beschrijven.", outputs: ["van plan om", "hoop", "plan om", "droom ervan"], hint: "Niet gaan of willen — drie andere uitdrukkingen." },
      focus_on_form: { prompt: "Schrijf een volledige zin met 'ik ben van plan om te + infinitief' over jouw plan voor volgend jaar.", outputs: ["van plan om", "te"], hint: "Ik ben van plan om [activiteit] te [verb-infinitief]." },
      controlled_practice: { prompt: "Vul in: 'Ik ___ van ___ om dit jaar een cursus te volgen.' (zijn/plan)", outputs: ["ben", "plan"], hint: "Ik ben van plan om..." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw plannen voor de komende twee jaar. Gebruik minstens twee toekomstuitdrukkingen.", outputs: ["van plan", "hoop", "wil", "ga"], hint: "Gebruik: van plan om, ik hoop te, daarna wil ik..." },
      transfer: { prompt: "Schrijf een kort forumbericht over jouw grootste ambitie en de stappen daarheen (4–5 zinnen).", outputs: ["van plan", "hoop", "eerst", "daarna", "uiteindelijk"], hint: "Chronologisch: eerst..., daarna..., uiteindelijk hoop ik..." },
      reflection: { prompt: "Schrijf één ambitie met 'Ik hoop ooit om...' die echt voor jou geldt.", outputs: ["hoop"] }
    }
  },
  {
    id: "lesson-b1-mediation",
    sectionId: "b1-ch-1",
    title: "Mediation: iemands verhaal doorgeven",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["reading", "writing"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-werkzaam", "item-opgroeien", "item-ik-woon"],
    grammarPatternIds: ["gp-mediation-relay", "gp-connectors"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf één zin die iemands beroep beschrijft: '[Naam] is werkzaam als ___'", outputs: ["werkzaam als", "is leraar", "is werkzaam"], hint: "Gebruik de professionele chunk." },
      input: {
        prompt: "Wat heeft Thomas gedaan na zijn studie in Amsterdam?",
        outputs: ["Parijs", "taalassistent", "twee jaar in Parijs"],
        passageType: "article",
        passageMeta: { title: "Portret: Thomas de Graaf" },
        passageText: "Thomas de Graaf (42) is leraar Nederlands op een taleninstituut in Leiden. Hij is opgegroeid in Haarlem en heeft Neerlandistiek gestudeerd in Amsterdam. Na zijn studie heeft hij twee jaar in Parijs gewerkt als taalassistent. Terug in Nederland begon hij les te geven. Thomas vindt zijn werk erg zinvol: \"Ik help mensen een nieuw leven op te bouwen in Nederland.\""
      },
      comprehension_task: { prompt: "Wat heeft Thomas gedaan na zijn studie?", outputs: ["Parijs", "taalassistent", "twee jaar in Parijs gewerkt"], hint: "Kijk naar de derde zin." },
      noticing: { prompt: "Welke drie chronologische uitdrukkingen structureren het verhaal van vroeger naar nu?", outputs: ["na zijn studie", "terug in nederland", "na zijn"], hint: "Van studie naar werk naar nu." },
      focus_on_form: { prompt: "Herschrijf in indirecte rede: 'Ik help mensen.' → 'Thomas zegt dat hij...'", outputs: ["thomas zegt dat hij mensen helpt", "dat hij helpt"], hint: "Indirecte rede: dat hij + werkwoord achteraan." },
      controlled_practice: { prompt: "Vul het profiel in voor Thomas: Naam: ___, Leeftijd: ___, Beroep: ___, Woonplaats vroeger: ___, Bijzonder feit: ___", outputs: ["Thomas", "42", "leraar", "Haarlem", "Parijs"], hint: "Gebruik de tekst als bron." },
      production: { prompt: "Je vriend wil Thomas inhuren als privéleraar. Schrijf hem 3–4 zinnen over Thomas in eigen woorden. Gebruik ook indirecte rede ('hij zegt dat').", outputs: ["is", "heeft", "hij", "zegt dat"], hint: "Relay: derde persoon, eigen woorden, indirecte rede." },
      transfer: { prompt: "Schrijf nu een formeel CV-samenvatting voor Thomas (3–4 zinnen), alsof je zijn agent bent.", outputs: ["de heer de graaf", "is werkzaam", "heeft gestudeerd", "werkte"], hint: "Formeel: de heer [achternaam], is werkzaam als, heeft in [jaar] gestudeerd..." },
      reflection: { prompt: "Wat vind je moeilijker: jouw eigen verhaal of het verhaal van iemand anders vertellen? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-b1-ipa",
    sectionId: "b1-ch-1",
    title: "IPA: Persoonlijke identiteit en levensverhaal",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-van-plan", "item-hopen", "item-werkzaam", "item-opgroeien"],
    grammarPatternIds: ["gp-perfect-zijn", "gp-hebben-perfect", "gp-connectors", "gp-opinion-b1"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Beschrijf jezelf in één zin: beroep, woonplaats, en één hobby of plan.", outputs: ["werk als", "woon in", "hou van", "ben van plan"], hint: "Drie elementen in één zin." },
      input: {
        prompt: "Wat maakt Nina bijzonder naast haar werk? Noem twee dingen.",
        outputs: ["les aan vluchtelingen", "keramiek", "23 landen", "reizen"],
        passageType: "article",
        passageMeta: { title: "Hallo, ik ben Nina!" },
        passageText: "Mijn naam is Nina Kowalski. Ik kom oorspronkelijk uit Polen, maar ik woon al vijf jaar in Rotterdam. Ik werk als grafisch ontwerper bij een reclamebureau. In mijn vrije tijd geef ik les aan vluchtelingen en volg ik een cursus keramiek. Ik ben dol op reizen en heb al 23 landen bezocht. Mijn droom is om ooit een eigen studio te beginnen."
      },
      comprehension_task: { prompt: "Wat maakt Nina bijzonder naast haar werk? Noem twee dingen.", outputs: ["les aan vluchtelingen", "keramiek", "23 landen"], hint: "Kijk naar de vierde en vijfde zin." },
      noticing: { prompt: "Schrijf de zin op die Nina's toekomstdroom beschrijft.", outputs: ["mijn droom is om ooit een eigen studio te beginnen", "mijn droom is om"], hint: "Eén zin, aan het einde van de tekst." },
      focus_on_form: { prompt: "Gebruik 'dol op zijn' in een zin: 'Ik ben dol op ___'", outputs: ["dol op"], hint: "Ik ben dol op + zelfstandig naamwoord." },
      controlled_practice: { prompt: "Schrijf één zin over Nina's afkomst met 'komt oorspronkelijk uit': 'Nina ___'", outputs: ["komt oorspronkelijk uit", "oorspronkelijk uit Polen"], hint: "Nina komt oorspronkelijk uit..." },
      production: { prompt: "Interpersoonlijk: schrijf een reactie op Nina's introductie. Stel haar twee vragen en vertel één ding over jezelf (4–5 zinnen).", outputs: ["ik", "vraag", "vind je", "ook"], hint: "Stel twee echte vragen; deel iets persoonlijks." },
      transfer: { prompt: "Presentationeel: schrijf jouw eigen introductie voor de klassenwebsite (5–6 zinnen). Gebruik de structuur van Nina's tekst: herkomst → werk/studie → hobby's → droom.", outputs: ["ik woon", "ik werk", "mijn droom", "ik ben dol op"], hint: "Vier elementen: herkomst, werk/studie, hobby's, toekomst." },
      reflection: { prompt: "Beoordeel jezelf: hoe goed kan ik mezelf voorstellen in het Nederlands? Schrijf één zin.", outputs: [""] }
    }
  }
];

type B1PassageEntry = {
  passageType: PassageType;
  passageText: string;
  passageMeta?: Record<string, string>;
  prompt: string;
  outputs: string[];
  productionPrompt: string;
  productionHint: string;
  transferPrompt: string;
  transferHint: string;
  retrievalPrompt: string;
  retrievalOutputs: string[];
  noticingPrompt: string;
  noticingOutputs: string[];
  focusPrompt: string;
  focusOutputs: string[];
  practicePrompt: string;
  practiceOutputs: string[];
};

const b1PassageMap: Record<string, B1PassageEntry> = {
  "b1-ch-2": {
    passageType: "email",
    passageMeta: { from: "Ahmed Hassan", to: "l.vanderberg@werk.nl", subject: "Werkschema volgende week" },
    passageText: "Dag Loes,\n\nIk wil je informeren over mijn schema voor volgende week. Maandag en dinsdag werk ik op kantoor, maar woensdag werk ik thuis vanwege een afspraak bij de tandarts. Donderdag en vrijdag ben ik er gewoon.\n\nAls je vragen hebt, hoor ik het graag.\n\nMet vriendelijke groet,\nAhmed",
    prompt: "Waarom werkt Ahmed woensdag thuis?",
    outputs: ["afspraak", "tandarts"],
    productionPrompt: "Schrijf een korte e-mail aan een collega over je werkschema voor volgende week.",
    productionHint: "Vermeld welke dagen je op kantoor bent en geef een reden voor eventuele afwezigheid.",
    transferPrompt: "Schrijf nu een bericht aan je manager over een dag dat je thuis wilt werken.",
    transferHint: "Geef een duidelijke reden en gebruik een beleefde aanhef en afsluiting.",
    retrievalPrompt: "Schrijf één zin over uw werkschema: 'Op maandag werk ik...' of 'Op woensdag ben ik...'",
    retrievalOutputs: ["werk ik", "ik werk", "ben ik"],
    noticingPrompt: "Welke formele afsluitingsfrase gebruikt Ahmed in de e-mail?",
    noticingOutputs: ["met vriendelijke groet"],
    focusPrompt: "Schrijf de twee locaties uit de e-mail: 'Op maandag werk ik ___ en op woensdag werk ik ___.' (kantoor/thuis)",
    focusOutputs: ["op kantoor", "thuis", "kantoor", "thuis"],
    practicePrompt: "Vul in: 'Woensdag ___ ik thuis vanwege een afspraak.' (werken)",
    practiceOutputs: ["werk"]
  },
  "b1-ch-3": {
    passageType: "sign",
    passageText: "GEMEENTEBALIE AMSTERDAM\n\nOpeningstijden:\nMaandag t/m vrijdag: 08:30 – 16:30\nZaterdag: 09:00 – 12:00\n\nHeeft u een afspraak? Meld u aan bij de balie.\nZonder afspraak: wachttijd gemiddeld 45 minuten.\n\nAdres: Nieuwezijds Voorburgwal 147",
    prompt: "Hoe lang moet je wachten zonder afspraak?",
    outputs: ["45 minuten", "gemiddeld 45"],
    productionPrompt: "Beschrijf een probleem met uw woning of buurt en leg uit welke hulp u nodig heeft van de gemeente.",
    productionHint: "Vermeld de locatie, het probleem en welke dienst of balie u wilt bezoeken.",
    transferPrompt: "Schrijf een korte notitie met de openingstijden en het adres van een dienst die u wilt bezoeken.",
    transferHint: "Gebruik het bordje als voorbeeld voor de opmaak.",
    retrievalPrompt: "Wat betekent 'de balie'? Gebruik het in een zin.",
    retrievalOutputs: ["balie", "bij de balie"],
    noticingPrompt: "Welke instructie op het bordje helpt je als je geen afspraak hebt?",
    noticingOutputs: ["wachttijd", "45 minuten", "meld u aan"],
    focusPrompt: "Schrijf de formele aanspreekvorm: 'Heeft ___ een afspraak?' (u)",
    focusOutputs: ["u", "heeft u"],
    practicePrompt: "Vul in: '___ u een afspraak?' (formele ja/nee vraag met hebben)",
    practiceOutputs: ["Heeft"]
  },
  "b1-ch-4": {
    passageType: "chat",
    passageText: "Patiënt: Goedemiddag. Ik moet mijn afspraak van donderdag verzetten. Kan dat?\nAssistente: Goedemiddag. Wanneer kunt u wel komen?\nPatiënt: Liefst volgende week maandag of dinsdag.\nAssistente: Maandag 14 november om 10.15 is nog vrij.\nPatiënt: Prima, dat is goed.\nAssistente: Genoteerd. Tot maandag!",
    prompt: "Wanneer is de nieuwe afspraak?",
    outputs: ["maandag", "14 november", "10.15"],
    productionPrompt: "Schrijf een kort bericht aan uw huisarts om een afspraak te verzetten.",
    productionHint: "Vermeld de oorspronkelijke afspraak en uw voorkeur voor een nieuwe datum.",
    transferPrompt: "Schrijf nu een soortgelijk bericht om een afspraak bij de tandarts te annuleren.",
    transferHint: "Gebruik een beleefde toon en geef een korte reden.",
    retrievalPrompt: "Hoe vraag je in het Nederlands om een afspraak te verzetten? Begin met: 'Ik moet mijn afspraak...'",
    retrievalOutputs: ["verzetten", "ik moet mijn afspraak", "afspraak verzetten"],
    noticingPrompt: "Welke beleefde formuleringen gebruikt de patiënt om zijn verzoek te beginnen en te sluiten?",
    noticingOutputs: ["kan dat", "prima", "liefst", "goedemiddag"],
    focusPrompt: "Wat is het verschil? Schrijf beide: 'Ik wil een afspraak.' en 'Ik moet mijn afspraak verzetten.'",
    focusOutputs: ["wil", "moet", "verzetten"],
    practicePrompt: "Vul in: 'Ik ___ mijn afspraak van vrijdag _____.' (moeten/verzetten)",
    practiceOutputs: ["moet", "verzetten"]
  },
  "b1-ch-5": {
    passageType: "article",
    passageMeta: { title: "Reisadvies: Utrecht Centraal → Amsterdam Centraal" },
    passageText: "Vertrek: 09:14 (Intercity, geen overstap)\nAankomst: 09:47\n\nAlternatief met overstap in Hilversum: +12 minuten\n\nLet op: Check in bij instappen en check uit bij uitstappen met uw OV-chipkaart. Zonder geldig saldo rijdt u zwart.",
    prompt: "Wat moet je doen bij het instappen?",
    outputs: ["inchecken", "check in", "OV-chipkaart"],
    productionPrompt: "Leg een reisplan uit met minimaal één overstap. Beschrijf de route stap voor stap.",
    productionHint: "Gebruik volgorde-taal zoals eerst, daarna en ten slotte.",
    transferPrompt: "Schrijf een kort reisadvies voor een vriend die voor het eerst de trein neemt in Nederland.",
    transferHint: "Vermeld inchecken en uitchecken en leg uit waarom dat belangrijk is.",
    retrievalPrompt: "Wat betekent 'overstappen'? Beschrijf in één zin wanneer je dat doet.",
    retrievalOutputs: ["overstappen", "wisselen", "ander vervoer"],
    noticingPrompt: "Welke waarschuwing geeft het reisadvies over de OV-chipkaart?",
    noticingOutputs: ["zwart rijden", "check uit", "geldig saldo", "zonder geldig saldo"],
    focusPrompt: "Schrijf de volledige regel: 'Als je niet ___, rijd je ___.' (inchecken/zwart)",
    focusOutputs: ["incheckt", "zwart", "als je niet incheckt rijd je zwart"],
    practicePrompt: "Vul in: 'U moet ___ bij instappen en ___ bij uitstappen.'",
    practiceOutputs: ["inchecken", "uitchecken"]
  },
  "b1-ch-6": {
    passageType: "social_post",
    passageMeta: { author: "Fatima Ezzahra via LinkedIn" },
    passageText: "Na twee jaar studeren heb ik eindelijk mijn diploma gehaald! 🎓\n\nIk heb de opleiding Bedrijfskunde aan de Hogeschool Utrecht afgerond. Dit was niet altijd makkelijk naast mijn werk, maar het was het zeker waard.\n\nBedankt aan iedereen die me heeft geholpen!\n\n#lifelong-learning #diploma #trots",
    prompt: "Welke opleiding heeft Fatima afgerond?",
    outputs: ["Bedrijfskunde", "Hogeschool Utrecht"],
    productionPrompt: "Beschrijf een opleiding die je wilt volgen en leg uit waarom die belangrijk voor je is.",
    productionHint: "Verbind de opleiding met een toekomstig doel.",
    transferPrompt: "Schrijf een korte LinkedIn-post over een opleiding of diploma dat je hebt gehaald.",
    transferHint: "Bedank iemand die je heeft geholpen en gebruik één hashtag.",
    retrievalPrompt: "Wat is een 'opleiding'? Noem één voorbeeld van een opleiding.",
    retrievalOutputs: ["opleiding", "studie", "cursus", "hogeschool"],
    noticingPrompt: "Welke tijduitdrukking beschrijft hoe lang Fatima gestudeerd heeft?",
    noticingOutputs: ["twee jaar", "na twee jaar"],
    focusPrompt: "Gebruik 'naast' in een zin: 'Ik doe X naast mijn ___'",
    focusOutputs: ["naast mijn werk", "naast"],
    practicePrompt: "Vul in: 'Na ___ jaar studie heb ik eindelijk mijn diploma gehaald.' (getal)",
    practiceOutputs: ["twee", "drie", "vier", "vijf"]
  },
  "b1-ch-7": {
    passageType: "article",
    passageMeta: { title: "Hoe herken je nep-nieuws?" },
    passageText: "Controleer altijd de bron van een artikel. Betrouwbare media zijn transparant over hun redactie en financiering. Kijk of het bericht door meerdere bronnen wordt bevestigd.\n\nEen goede journalist noemt zijn bronnen bij naam. Twijfelt u? Gebruik een fact-checker zoals Nieuwscheckers.nl.",
    prompt: "Wat is het advies als je twijfelt aan een nieuwsbericht?",
    outputs: ["fact-checker", "Nieuwscheckers", "bronnen controleren"],
    productionPrompt: "Beoordeel of een nieuwsbron betrouwbaar lijkt en leg uit waarom.",
    productionHint: "Gebruik één opiniefrase en geef één reden.",
    transferPrompt: "Schrijf een kort advies aan een vriend over hoe je nep-nieuws herkent.",
    transferHint: "Noem minimaal twee concrete stappen uit het artikel.",
    retrievalPrompt: "Wat is een 'bron' bij nieuws? Geef één voorbeeld van een betrouwbare bron.",
    retrievalOutputs: ["bron", "krant", "journalist", "nieuwssite"],
    noticingPrompt: "Welke twee concrete adviezen geeft het artikel om nep-nieuws te herkennen?",
    noticingOutputs: ["meerdere bronnen", "fact-checker", "bronnen bij naam", "nieuwscheckers"],
    focusPrompt: "Gebruik de passief: 'Het bericht ___ door meerdere bronnen ___.' (worden/bevestigen)",
    focusOutputs: ["wordt", "bevestigd"],
    practicePrompt: "Vul in: 'Een betrouwbare journalist ___ zijn bronnen bij naam.' (noemen)",
    practiceOutputs: ["noemt"]
  },
  "b1-ch-8": {
    passageType: "email",
    passageMeta: { from: "Sara van Dam", to: "thomas.jansen@kantoor.nl", subject: "Even overleggen?" },
    passageText: "Dag Thomas,\n\nIk denk dat er een misverstand is over de vergadering van gisteren. Ik had begrepen dat jij de presentatie zou doen, maar het lijkt erop dat we dat anders hebben afgesproken.\n\nKunnen we even bellen om dit op te lossen?\n\nGroetjes,\nSara",
    prompt: "Wat wil Sara doen om het meningsverschil op te lossen?",
    outputs: ["bellen", "even bellen"],
    productionPrompt: "Beschrijf een kleine meningsverschil op het werk of thuis en stel een oplossing voor.",
    productionHint: "Noem het meningsverschil en één concrete stap om het op te lossen.",
    transferPrompt: "Schrijf een kort berichtje aan een collega om een misverstand op te helderen.",
    transferHint: "Wees vriendelijk en stel een concrete actie voor.",
    retrievalPrompt: "Hoe begin je een beleefde e-mail over een probleem? Schrijf de aanhef en de eerste zin.",
    retrievalOutputs: ["dag", "geachte", "ik denk dat", "ik had begrepen"],
    noticingPrompt: "Hoe formuleert Sara haar vermoeden zonder direct te beschuldigen? Schrijf de sleutelzin.",
    noticingOutputs: ["het lijkt erop dat", "ik had begrepen dat", "ik denk dat er een misverstand is"],
    focusPrompt: "Schrijf een diplomatische zin met 'ik had begrepen dat...'",
    focusOutputs: ["ik had begrepen dat"],
    practicePrompt: "Herschrijf directer 'Jij hebt de presentatie vergeten!' als diplomatische zin met 'het lijkt erop dat...'",
    practiceOutputs: ["het lijkt erop dat", "misschien", "het lijkt erop"]
  },
  "b1-ch-9": {
    passageType: "social_post",
    passageMeta: { author: "Jeroen Mulder via Facebook" },
    passageText: "Ik vind dat de gemeente meer moet investeren in fietspaden. Volgens mij is fietsen de beste oplossing voor de files in de stad. Minder auto's = schonere lucht en minder stress.\n\nWat denken jullie? 👇\n\n[23 reacties · 45 likes]",
    prompt: "Wat vindt Jeroen de beste oplossing voor de files?",
    outputs: ["fietsen", "fietspaden"],
    productionPrompt: "Schrijf twee samenhangende opiniezinnen over een dagelijks onderwerp.",
    productionHint: "Formuleer de mening en onderbouw die met één reden.",
    transferPrompt: "Reageer op Jeroen's post met jouw eigen mening over vervoer in de stad.",
    transferHint: "Gebruik ik vind of volgens mij en geef een reden.",
    retrievalPrompt: "Noem drie manieren om in het Nederlands een mening te geven. Schrijf de drie frases.",
    retrievalOutputs: ["volgens mij", "ik vind dat", "naar mijn mening"],
    noticingPrompt: "Welke opiniefrase gebruikt Jeroen om zijn standpunt te introduceren?",
    noticingOutputs: ["ik vind dat", "volgens mij"],
    focusPrompt: "Schrijf één zin met 'volgens mij' en één met 'ik vind dat' over hetzelfde onderwerp.",
    focusOutputs: ["volgens mij", "ik vind dat"],
    practicePrompt: "Vul in: '___ mij is fietsen beter dan autorijden in de stad.'",
    practiceOutputs: ["Volgens"]
  },
  "b1-ch-10": {
    passageType: "email",
    passageMeta: { from: "Gemeente Utrecht – Burgerzaken", to: "b.yilmaz@email.nl", subject: "Verlenging verblijfsvergunning" },
    passageText: "Geachte mevrouw Yilmaz,\n\nUw verblijfsvergunning loopt af op 15 december 2025. U moet vóór die datum een verlenging aanvragen via de website van de IND of persoonlijk bij onze balie.\n\nNeem uw paspoort en BSN-nummer mee bij een bezoek aan de balie.\n\nMet vriendelijke groet,\nGemeente Utrecht",
    prompt: "Wat moet mevrouw Yilmaz meenemen naar de balie?",
    outputs: ["paspoort", "BSN", "BSN-nummer"],
    productionPrompt: "Leg één reden uit waarom u contact zou opnemen met de gemeente.",
    productionHint: "Houd de toon praktisch en duidelijk.",
    transferPrompt: "Schrijf een korte reactie op de brief van de gemeente. Bevestig uw bezoek en vermeld wat u meeneemt.",
    transferHint: "Gebruik een formele aanhef en afsluiting.",
    retrievalPrompt: "Wat is 'de gemeente'? Noem één dienst of situatie waarbij je contact opneemt met de gemeente.",
    retrievalOutputs: ["gemeente", "paspoort", "vergunning", "verblijfsvergunning"],
    noticingPrompt: "Welke formele aanspreekvorm gebruikt de gemeente in de brief?",
    noticingOutputs: ["geachte", "u", "uw"],
    focusPrompt: "Gebruik 'u moet ... vóór ...' in een zin over een deadline.",
    focusOutputs: ["u moet", "vóór"],
    practicePrompt: "Vul in: '___ uw paspoort mee naar de balie.' (meenemen, beleefde opdrachtvorm)",
    practiceOutputs: ["Neem"]
  },
  "b1-ch-11": {
    passageType: "article",
    passageMeta: { title: "Arbeidsovereenkomst – Uitreksel" },
    passageText: "Artikel 3 – Werktijden\nDe werknemer werkt 32 uur per week. De exacte werktijden worden in overleg bepaald.\n\nArtikel 4 – Salaris\nHet bruto maandsalaris bedraagt € 2.400,–. Salaris wordt maandelijks uitbetaald op de laatste werkdag van de maand.\n\nArtikel 5 – Vakantiedagen\nDe werknemer heeft recht op 24 vakantiedagen per jaar.",
    prompt: "Hoeveel vakantiedagen heeft de werknemer per jaar?",
    outputs: ["24", "24 vakantiedagen"],
    productionPrompt: "Stel één duidelijke vraag over een arbeidscontract of loonstrook.",
    productionHint: "Noem het document en uw specifieke vraag.",
    transferPrompt: "Schrijf een kort bericht aan HR met een vraag over uw vakantiedagen of salaris.",
    transferHint: "Wees specifiek en beleefd.",
    retrievalPrompt: "Wat staat er in een arbeidscontract? Noem twee dingen.",
    retrievalOutputs: ["werktijden", "salaris", "vakantiedagen", "uren"],
    noticingPrompt: "Welk artikel beschrijft het salaris en wanneer het wordt uitbetaald?",
    noticingOutputs: ["artikel 4", "salaris", "laatste werkdag", "maandelijks"],
    focusPrompt: "Gebruik 'bedragen' in een zin: 'Het maandsalaris ___ € 2.400,–.'",
    focusOutputs: ["bedraagt"],
    practicePrompt: "Vul in: 'De werknemer ___ recht op 24 vakantiedagen per jaar.' (hebben)",
    practiceOutputs: ["heeft"]
  },
  "b1-ch-12": {
    passageType: "article",
    passageMeta: { title: "Het Grachtengordel: UNESCO-werelderfgoed" },
    passageText: "De grachtengordel van Amsterdam is in 2010 opgenomen op de UNESCO-lijst van werelderfgoed. De grachten zijn gebouwd in de 17e eeuw, tijdens de Gouden Eeuw van Nederland.\n\nHet erfgoed omvat meer dan 1.500 historische gebouwen. Elk jaar bezoeken miljoenen toeristen de beroemde grachten. De stad werkt hard om dit erfgoed te bewaren voor toekomstige generaties.",
    prompt: "Wanneer is de grachtengordel opgenomen op de UNESCO-lijst?",
    outputs: ["2010", "in 2010"],
    productionPrompt: "Schrijf een korte notitie over een plek met cultureel erfgoed die u kent.",
    productionHint: "Voeg één beschrijvend detail toe.",
    transferPrompt: "Beschrijf een toeristische attractie in Nederland of België aan een vriend die voor het eerst komt.",
    transferHint: "Vermeld wanneer het gebouwd is en waarom het bijzonder is.",
    retrievalPrompt: "Wat is 'erfgoed'? Geef één voorbeeld van cultureel erfgoed in Nederland of België.",
    retrievalOutputs: ["erfgoed", "grachtengordel", "windmolens", "rijksmuseum"],
    noticingPrompt: "In welk jaar en onder welke naam is de grachtengordel opgenomen op de werelderfgoedlijst?",
    noticingOutputs: ["2010", "unesco", "werelderfgoed"],
    focusPrompt: "Gebruik de passief verleden tijd: 'De grachten ___ in de 17e eeuw ___.' (bouwen)",
    focusOutputs: ["zijn", "gebouwd"],
    practicePrompt: "Vul in: 'Het museum ___ in 1895 ___.' (oprichten, passief verleden tijd)",
    practiceOutputs: ["is", "opgericht"]
  },
  "b1-ch-13": {
    passageType: "sign",
    passageText: "BUURTPETITIE – OVERVECHT\nMaak Overvecht duurzamer!\n\nWij vragen de gemeente om:\n• Meer zonnepanelen op openbare gebouwen\n• Betere fietsinfrastructuur\n• Meer groen in de wijk\n\nEen duurzame wijk is beter voor iedereen.\n\n[287 handtekeningen – teken mee!]",
    prompt: "Wat vragen de bewoners aan de gemeente? Noem één ding.",
    outputs: ["zonnepanelen", "fietsinfrastructuur", "groen"],
    productionPrompt: "Geef één duurzaam idee voor uw buurt en leg uit waarom het zou helpen.",
    productionHint: "Noem het idee en één concreet voordeel.",
    transferPrompt: "Schrijf een korte reactie op de buurtpetitie. Steun je het initiatief? Waarom wel of niet?",
    transferHint: "Gebruik ik vind of volgens mij en geef een reden.",
    retrievalPrompt: "Wat betekent 'duurzaam'? Geef een voorbeeld van iets duurzaams dat je kent.",
    retrievalOutputs: ["duurzaam", "zonnepanelen", "fietsen", "hernieuwbaar"],
    noticingPrompt: "Schrijf de drie eisen die de bewoners stellen aan de gemeente.",
    noticingOutputs: ["zonnepanelen", "fietsinfrastructuur", "groen", "bomen"],
    focusPrompt: "Gebruik 'meer ... dan': schrijf een vergelijkende zin over duurzaamheid.",
    focusOutputs: ["meer", "dan", "meer duurzaam dan"],
    practicePrompt: "Vul in: 'Een ___ wijk is beter voor het milieu en voor iedereen.' (duurzaam, juiste vorm)",
    practiceOutputs: ["duurzame"]
  },
  "b1-ch-14": {
    passageType: "article",
    passageMeta: { title: "Oefening: Schrijf een samenvatting" },
    passageText: "Situatie: Uw buurvrouw maakt elke avond na 22.00 uur veel lawaai. U heeft al twee keer aangebeld, maar er is niets veranderd.\n\nUw mening: U vindt dit niet respectvol naar andere bewoners.\n\nActie: U wilt een brief schrijven aan de verhuurder.",
    prompt: "Wat is het probleem in deze situatie? Beschrijf het kort.",
    outputs: ["lawaai", "buurvrouw", "na 22 uur"],
    productionPrompt: "Schrijf een korte samenvatting van het probleem, jouw mening en een voorgestelde actie.",
    productionHint: "Combineer informatie, mening en actie in 3-4 zinnen.",
    transferPrompt: "Schrijf nu de brief aan de verhuurder vanuit de situatie in het artikel.",
    transferHint: "Gebruik een formele aanhef, beschrijf het probleem en vraag om actie.",
    retrievalPrompt: "Schrijf één zin om een probleem te melden. Begin met 'Er is een probleem...'",
    retrievalOutputs: ["er is een probleem", "er is sprake van", "probleem"],
    noticingPrompt: "Schrijf de drie elementen die in de tekst staan: probleem, mening en actie.",
    noticingOutputs: ["probleem", "mening", "actie"],
    focusPrompt: "Gebruik 'bovendien' of 'daarom' om twee zinnen te verbinden. Schrijf een voorbeeld.",
    focusOutputs: ["bovendien", "daarom"],
    practicePrompt: "Schrijf één zin met 'ik vind dit niet acceptabel omdat...' (maak de zin af)",
    practiceOutputs: ["ik vind dit niet acceptabel omdat", "niet acceptabel"]
  }
};

const b1ChapterLessons = [
  ["lesson-b1-work", "b1-ch-2", "B1 Chapter 2", "Work, study, and professional routines", "item-cv"],
  ["lesson-b1-services", "b1-ch-3", "B1 Chapter 3", "Housing, neighbourhoods, and services", "item-balie"],
  ["lesson-b1-health", "b1-ch-4", "B1 Chapter 4", "Health, wellbeing, and appointments", "item-afspraak"],
  ["lesson-b1-transport", "b1-ch-5", "B1 Chapter 5", "Travel, transport, and public systems", "item-overstappen"],
  ["lesson-b1-learning", "b1-ch-6", "B1 Chapter 6", "Education and lifelong learning", "item-opleiding"],
  ["lesson-b1-media", "b1-ch-7", "B1 Chapter 7", "Media, news, and digital life", "item-bron"],
  ["lesson-b1-conflict", "b1-ch-8", "B1 Chapter 8", "Social relationships and conflict", "item-meningsverschil"],
  ["lesson-b1-opinion", "b1-ch-9", "B1 Chapter 9", "Opinions, preferences, and arguments", "item-volgens-mij"],
  ["lesson-b1-institutions", "b1-ch-10", "B1 Chapter 10", "Society, government, and institutions", "item-gemeente"],
  ["lesson-b1-rights", "b1-ch-11", "B1 Chapter 11", "Money, work rights, and practical administration", "item-contract"],
  ["lesson-b1-culture", "b1-ch-12", "B1 Chapter 12", "Culture, history, and Dutch-speaking regions", "item-erfgoed"],
  ["lesson-b1-environment", "b1-ch-13", "B1 Chapter 13", "Environment, sustainability, and public debate", "item-duurzaam"],
  ["lesson-b1-integration", "b1-ch-14", "B1 Chapter 14", "B1 integration projects", "item-samenvatting"]
] as const;

const generatedB1Lessons: LessonSeed[] = b1ChapterLessons.map(([id, sectionId, chapterLabel, title, itemId]) => {
  const passage = b1PassageMap[sectionId];
  return {
    id,
    sectionId,
    title,
    cefrBand: "B1 Bridge" as const,
    chapterLabel,
    targetSkills: ["writing", "reading", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-ik-woon", "item-gegaan", itemId],
    grammarPatternIds: ["gp-register-opinion"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: passage.retrievalPrompt, outputs: passage.retrievalOutputs, hint: "Gebruik de tekst en uw eigen kennis." },
      input: {
        prompt: passage.prompt,
        outputs: passage.outputs,
        passageType: passage.passageType,
        passageText: passage.passageText,
        passageMeta: passage.passageMeta
      },
      comprehension_task: {
        prompt: passage.prompt,
        outputs: passage.outputs,
        hint: "Lees de tekst nog eens en zoek het antwoord."
      },
      noticing: { prompt: passage.noticingPrompt, outputs: passage.noticingOutputs, hint: "Focus op taal, niet alleen inhoud." },
      focus_on_form: {
        prompt: passage.focusPrompt,
        outputs: passage.focusOutputs,
        hint: "Gebruik het gemarkeerde B1-woord of de constructie."
      },
      controlled_practice: {
        prompt: passage.practicePrompt,
        outputs: passage.practiceOutputs,
        hint: "Schrijf een complete zin."
      },
      production: { prompt: passage.productionPrompt, outputs: ["ik", "woon", "ben"], hint: passage.productionHint },
      transfer: { prompt: passage.transferPrompt, outputs: ["ik", "omdat"], hint: passage.transferHint },
      reflection: {
        prompt: "Schrijf één zin: wat heb je vandaag geleerd en wat wil je nog oefenen?",
        outputs: [""]
      }
    }
  };
});

const lessonSeed: LessonSeed[] = [...chapterSeed, ...generatedB1Lessons];

const authoredLessonIntros: Record<string, LessonIntro> = {
  "lesson-intro-greetings": {
    overview: "This opening unit turns the simplest Dutch greeting into a usable mini-exchange.",
    revises: ["Recognising a fixed greeting", "Answering a very short spoken prompt"],
    practices: ["Typing a short phrase accurately", "Building a two-line greeting exchange"],
    introduces: ["Goedemorgen as a morning greeting", "Hoe gaat het? as a basic follow-up question"],
    connection: "It assumes no Dutch grammar knowledge and starts with whole useful chunks before analysing form.",
    preparesFor: "You will use the same pattern later when short dialogues become longer everyday conversations."
  },
  "lesson-a1-home": {
    overview: "This unit checks whether you can state where you live and notice the third-person form.",
    revises: ["Ik woon in ...", "Reading a short personal introduction"],
    practices: ["Answering factual questions from an email", "Contrasting ik woon with zij/hij woont"],
    introduces: ["The -t ending in woont for someone else", "Short profile-style sentences"],
    connection: "It builds from personal identity language into talking about another person.",
    preparesFor: "This prepares you for family, housing, and profile tasks where you describe other people clearly."
  },
  "lesson-a1-routines": {
    overview: "This unit strengthens present-tense routines through the high-frequency verb heeft.",
    revises: ["Basic present-tense statements", "Reading a short chat for specific details"],
    practices: ["Using heeft with a third-person subject", "Describing a busy day with objects after the verb"],
    introduces: ["Heeft as the third-person form of hebben", "Possession and scheduled activities in everyday Dutch"],
    connection: "It connects earlier identity sentences to daily routine language.",
    preparesFor: "You will need heeft for family descriptions, schedules, appointments, and later perfect-tense patterns."
  },
  "lesson-a2-perfect": {
    overview: "This unit revisits past actions and focuses on movement verbs that take zijn in the perfect tense.",
    revises: ["Gegaan as the past participle of gaan", "Using a time phrase such as gisteren"],
    practices: ["Choosing ben/is with movement", "Writing short past-tense movement sentences"],
    introduces: ["The pattern zijn + gegaan", "Switching from first person to third person in the perfect tense"],
    connection: "It links simple present travel/location language to talking about where someone went.",
    preparesFor: "This prepares you for A2 mediation and B1 life-story tasks where past movement matters."
  },
  "lesson-b1-identity": {
    overview: "This bridge unit moves from basic identity facts to a fuller life-story snapshot.",
    revises: ["Wonen and movement language", "Contrasting past and present"],
    practices: ["Reading a short profile", "Writing 3-4 connected sentences about background and routine"],
    introduces: ["Eerst ... maar nu ... for life changes", "A more complete class-forum self-introduction"],
    connection: "It reuses A1/A2 identity language but asks for stronger coherence and tone.",
    preparesFor: "This prepares you for B1 chapters about work, housing, education, and personal history."
  },
  "lesson-a1-family": {
    overview: "This unit makes family descriptions more precise by combining family nouns with possessives.",
    revises: ["Moeder, vader, broer, zus", "Reading a short personal email"],
    practices: ["Using mijn, zijn, and haar before family nouns", "Writing where family members live"],
    introduces: ["Possessive pronouns as required target forms", "Describing another person's family, not only your own"],
    connection: "It builds directly on identity and wonen, but adds ownership/relationship language.",
    preparesFor: "This prepares you for longer A1 profile writing and later B1 mediation about other people.",
    languageNote: "From here, more task instructions appear in Dutch. You can still answer simply; the Dutch instructions are part of the practice, not a separate test.",
    supportTerms: [
      { term: "familielid", meaning: "family member" },
      { term: "bezittelijk voornaamwoord", meaning: "possessive word such as mijn, zijn, haar" },
      { term: "zin", meaning: "sentence" }
    ]
  },
  "lesson-a1-home-description": {
    overview: "This unit turns room and house vocabulary into simple descriptions of what exists.",
    revises: ["Housing vocabulary such as kamer and tuin", "Positive and negative factual statements"],
    practices: ["Choosing er is or er zijn", "Describing what a home has and does not have"],
    introduces: ["Er is geen for absence", "Using singular/plural meaning to choose is or zijn"],
    connection: "It extends where-you-live language into describing the space itself.",
    preparesFor: "This prepares you for housing-service texts and practical descriptions at A2/B1.",
    languageNote: "Some instructions now use classroom Dutch, such as vul in and beschrijf. Treat these as repeated task words you will learn by seeing them.",
    supportTerms: [
      { term: "vul in", meaning: "fill in" },
      { term: "beschrijf", meaning: "describe" },
      { term: "enkelvoud / meervoud", meaning: "singular / plural" }
    ]
  },
  "lesson-a1-modals": {
    overview: "This unit checks whether you can use common modal verbs to describe obligations, wishes, and ability.",
    revises: ["Present-tense subject + verb patterns", "Reading a short work email"],
    practices: ["Using kan, moet, and wil", "Putting the infinitive at the end"],
    introduces: ["Modal + infinitive word order", "Writing about a weekly schedule with constraints"],
    connection: "It adds a second verb to the simple sentences you already know.",
    preparesFor: "This prepares you for plans, appointments, requests, and B1 intention language.",
    languageNote: "The prompts increasingly use Dutch grammar labels. The support terms below translate the labels used in this unit.",
    supportTerms: [
      { term: "modaal werkwoord", meaning: "modal verb: can, must, want" },
      { term: "infinitief", meaning: "infinitive, the dictionary form of a verb" },
      { term: "aan het eind", meaning: "at the end" }
    ]
  },
  "lesson-a1-word-order": {
    overview: "This unit focuses on Dutch word order when a sentence starts with a time expression.",
    revises: ["Routine language", "Time words such as elke ochtend, daarna, morgen, and soms"],
    practices: ["Putting the finite verb in second position", "Writing routine sentences that begin with time words"],
    introduces: ["Inversion after a fronted time phrase", "Noticing verb position instead of translating word-for-word"],
    connection: "It takes familiar present-tense material and tightens sentence structure.",
    preparesFor: "This prepares you for connectors, past-tense narration, and more natural B1 paragraph writing.",
    languageNote: "This unit asks about word order in Dutch. The task wording is partly Dutch because recognising these classroom terms will help future lessons.",
    supportTerms: [
      { term: "woordvolgorde", meaning: "word order" },
      { term: "tijdswoord", meaning: "time word, e.g. morgen or elke dag" },
      { term: "werkwoord", meaning: "verb" },
      { term: "onderwerp", meaning: "subject" }
    ]
  },
  "lesson-a2-hebben": {
    overview: "This unit consolidates the perfect tense with hebben for ordinary completed actions.",
    revises: ["Weekend activity vocabulary", "Past participles such as gekocht and gezien"],
    practices: ["Using heb/heeft/hebben with a past participle", "Writing short accounts of what happened"],
    introduces: ["The participle pattern ge- + stem + -t/-d", "Third-person perfect-tense reporting"],
    connection: "It complements the earlier zijn + gegaan movement pattern.",
    preparesFor: "This prepares you for mediation and B1 storytelling where you report completed events.",
    languageNote: "This unit uses Dutch grammar terms for the perfect tense. Use the glossary if the instruction wording is harder than the answer itself.",
    supportTerms: [
      { term: "perfectum", meaning: "perfect tense, e.g. I have bought" },
      { term: "voltooid deelwoord", meaning: "past participle, e.g. gekocht" },
      { term: "hulpwerkwoord", meaning: "auxiliary verb, e.g. heb or ben" }
    ]
  },
  "lesson-a2-conditional": {
    overview: "This unit introduces a safe way to express wishes and hypothetical situations.",
    revises: ["Modal-style sentence frames", "Infinitives at the end of the clause"],
    practices: ["Using zou and zou graag", "Writing about what you would do with more time"],
    introduces: ["Als ... zou ... for hypothetical meaning", "Social-post style responses"],
    connection: "It builds on modal verbs but shifts from real plans to imagined possibilities.",
    preparesFor: "This prepares you for polite requests, opinions, and B1 argument tasks.",
    languageNote: "The Dutch prompts use words for wishes and hypothetical situations. The support terms translate the main task language.",
    supportTerms: [
      { term: "wens", meaning: "wish" },
      { term: "hypothetisch", meaning: "hypothetical, imagined rather than real" },
      { term: "als", meaning: "if" }
    ]
  },
  "lesson-a2-mediation": {
    overview: "This unit asks you to pass on information about someone else rather than only answer for yourself.",
    revises: ["Perfect tense with hebben and zijn", "Third-person description"],
    practices: ["Extracting profile details from a text", "Rewriting information for a different reader or form"],
    introduces: ["Mediation as relaying meaning in your own words", "A more formal profile style"],
    connection: "It combines earlier life-story and perfect-tense work into one practical task.",
    preparesFor: "This prepares you for B1 tasks where you summarise, report, or adapt information.",
    languageNote: "This unit deliberately asks more questions in Dutch. That is part of the bridge to B1, but the supports translate the key instruction words.",
    supportTerms: [
      { term: "geleerd", meaning: "learned" },
      { term: "verandering", meaning: "change" },
      { term: "tijduitdrukking", meaning: "time expression" },
      { term: "indirecte rede", meaning: "indirect speech, e.g. she says that..." }
    ]
  },
  "lesson-bridge-connectors": {
    overview: "This bridge unit makes short ideas into connected arguments using Dutch linking words.",
    revises: ["Basic word order", "Giving reasons with want"],
    practices: ["Using omdat, maar, want, hoewel, and dus", "Noticing when the verb moves to the end"],
    introduces: ["Subordinating connector word order", "Although/reason/result relationships"],
    connection: "It turns single A2 sentences into the connected writing expected at B1.",
    preparesFor: "This prepares you for opinion, debate, and public-service texts.",
    languageNote: "At bridge level, Dutch instruction language becomes normal. The support terms keep the grammar labels visible.",
    supportTerms: [
      { term: "verbindingswoord", meaning: "connector/linking word" },
      { term: "reden", meaning: "reason" },
      { term: "werkwoord achteraan", meaning: "verb at the end" }
    ]
  },
  "lesson-bridge-register": {
    overview: "This unit contrasts informal and formal Dutch so you choose the right tone for the situation.",
    revises: ["Questions and requests", "Everyday service vocabulary"],
    practices: ["Using u and polite request forms", "Reading formal service language"],
    introduces: ["Register as a language choice, not only politeness", "Formal email and appointment phrasing"],
    connection: "It builds on simple questions but changes the relationship between speaker and listener.",
    preparesFor: "This prepares you for B1 health, municipality, work-rights, and administration tasks.",
    languageNote: "This unit uses Dutch words for tone and politeness because those words matter in service situations.",
    supportTerms: [
      { term: "formeel", meaning: "formal" },
      { term: "informeel", meaning: "informal" },
      { term: "beleefd", meaning: "polite" },
      { term: "aanhef", meaning: "greeting/opening of an email" }
    ]
  },
  "lesson-bridge-opinion": {
    overview: "This unit strengthens opinion language so your views sound clear and appropriately softened.",
    revises: ["Connector use for reasons and contrast", "Basic opinion phrases"],
    practices: ["Using ik vind dat and volgens mij", "Adding a reason after an opinion"],
    introduces: ["More controlled opinion framing", "Balancing clarity with tone"],
    connection: "It links connector work to expressing a personal position.",
    preparesFor: "This prepares you for B1 social, media, transport, and debate units.",
    languageNote: "The task wording now expects you to recognise common Dutch labels for opinions and reasons.",
    supportTerms: [
      { term: "mening", meaning: "opinion" },
      { term: "standpunt", meaning: "position/viewpoint" },
      { term: "onderbouw", meaning: "support with a reason" }
    ]
  },
  "lesson-b1-professional": {
    overview: "This B1 unit moves into professional identity and more formal self-description.",
    revises: ["Present-tense self-introduction", "Work and routine language"],
    practices: ["Reading a professional profile", "Writing about role, skills, and routine"],
    introduces: ["Werkzaam als and CV-style phrasing", "A more complete professional tone"],
    connection: "It upgrades A1 identity language into workplace-ready Dutch.",
    preparesFor: "This prepares you for B1 work, study, HR, and application-related tasks.",
    languageNote: "B1 units normally use Dutch task instructions. Use the support terms to keep the instruction language from blocking the actual answer.",
    supportTerms: [
      { term: "werkzaam als", meaning: "working as" },
      { term: "functie", meaning: "role/job title" },
      { term: "vaardigheden", meaning: "skills" }
    ]
  },
  "lesson-b1-origins": {
    overview: "This unit focuses on origin, upbringing, and changes over time.",
    revises: ["Perfect tense and life-story facts", "Past/present contrast"],
    practices: ["Using opgegroeid and verhuisd", "Writing a short biography-style account"],
    introduces: ["Nu, eerst, later, and maar for organising life events", "More natural sequencing in personal history"],
    connection: "It deepens the earlier identity unit by adding chronology.",
    preparesFor: "This prepares you for mediation, interviews, and longer B1 personal narratives.",
    languageNote: "This unit uses Dutch words for sequencing life events. These terms help you follow biography-style prompts.",
    supportTerms: [
      { term: "herkomst", meaning: "origin" },
      { term: "opgegroeid", meaning: "grown up" },
      { term: "verleden / heden", meaning: "past / present" }
    ]
  },
  "lesson-b1-future": {
    overview: "This unit teaches you to express plans and hopes with more nuance than simple future meaning.",
    revises: ["Modal verbs and infinitives", "Basic future statements with gaan"],
    practices: ["Using van plan zijn om te and hopen te", "Explaining realistic next steps"],
    introduces: ["Intention versus hope", "Linking future plans to reasons"],
    connection: "It extends A1 modal work into B1 planning language.",
    preparesFor: "This prepares you for study, work, housing, and integration-project writing.",
    languageNote: "The prompts distinguish plans, hopes, and intentions. The support terms translate those distinctions.",
    supportTerms: [
      { term: "van plan zijn", meaning: "to be planning to" },
      { term: "hopen", meaning: "to hope" },
      { term: "toekomst", meaning: "future" }
    ]
  },
  "lesson-b1-mediation": {
    overview: "This unit practises relaying someone else's information with B1-level structure and accuracy.",
    revises: ["Third-person reporting", "Connectors and perfect tense"],
    practices: ["Summarising a speaker's situation", "Using zegt dat to relay information"],
    introduces: ["Indirect speech with dat", "Keeping meaning accurate while changing perspective"],
    connection: "It raises the earlier A2 mediation task into more complete B1 reporting.",
    preparesFor: "This prepares you for practical mediation tasks: messages, summaries, and form-style explanations.",
    languageNote: "B1 mediation instructions are in Dutch because the skill includes understanding what a Dutch task asks you to do.",
    supportTerms: [
      { term: "samenvatten", meaning: "summarise" },
      { term: "doorgeven", meaning: "pass on/relay" },
      { term: "eigen woorden", meaning: "your own words" }
    ]
  },
  "lesson-b1-ipa": {
    overview: "This pronunciation unit links spelling, sound, and intelligibility for key Dutch contrasts.",
    revises: ["Listening carefully to short words and chunks", "Self-monitoring spoken output"],
    practices: ["Noticing sounds that affect meaning", "Producing short spoken or written responses with sound awareness"],
    introduces: ["A light IPA-style way to discuss pronunciation", "Using pronunciation notes as feedback, not as theory for its own sake"],
    connection: "It supports all previous speaking and listening tasks by making sound contrasts explicit.",
    preparesFor: "This prepares you for clearer spoken answers and future conversation-heavy units.",
    languageNote: "Pronunciation tasks may use Dutch labels for sounds and listening. The support terms explain the task words rather than the full phonetics.",
    supportTerms: [
      { term: "uitspraak", meaning: "pronunciation" },
      { term: "klank", meaning: "sound" },
      { term: "luister", meaning: "listen" }
    ]
  }
};

const speakerVoices: Record<string, "female" | "male" | "child" | "neutral"> = {
  Amara: "female",
  Assistente: "female",
  Bas: "male",
  Fatima: "female",
  Jana: "female",
  Joris: "male",
  Lena: "female",
  Marta: "female",
  Mehmet: "male",
  "Mevrouw Yilmaz": "female",
  Nilufar: "female",
  Nina: "female",
  "Patiënt": "neutral",
  Ravi: "male",
  Roos: "female",
  Sanne: "female",
  Sara: "female",
  Thomas: "male",
  Tom: "male",
  Yaw: "child",
  Yasmin: "female",
};

function dialogueLinesFromPassage(lesson: LessonSeed) {
  if (lesson.id === "lesson-intro-greetings") {
    return [
      { speaker: "Thomas", text: "Goedemorgen.", voice: "male" as const },
      { speaker: "Fatima", text: "Goedemorgen, hoe gaat het?", voice: "female" as const }
    ];
  }

  if (lesson.prompts.input.passageType !== "chat" && lesson.prompts.input.passageType !== "dialogue") {
    return undefined;
  }

  return lesson.prompts.input.passageText
    ?.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separatorIndex = line.indexOf(": ");
      if (separatorIndex === -1) {
        return { speaker: "", text: line, voice: "neutral" as const };
      }
      const speaker = line.slice(0, separatorIndex);
      return {
        speaker,
        text: line.slice(separatorIndex + 2),
        voice: speakerVoices[speaker] ?? "neutral"
      };
    })
    .filter((line) => line.text.trim().length > 0);
}

export const lessons: Lesson[] = lessonSeed.map((lesson) => ({
  id: lesson.id,
  sectionId: lesson.sectionId,
  title: lesson.title,
  cefrBand: lesson.cefrBand,
  unitIntro: authoredLessonIntros[lesson.id],
  targetSkills: [...lesson.targetSkills],
  prerequisiteTags: [...lesson.prerequisiteTags],
  published: true,
  chapterLabel: lesson.chapterLabel,
  itemIds: [...lesson.itemIds],
  grammarPatternIds: [...lesson.grammarPatternIds],
  exerciseIds: [
    `${lesson.id}-retrieval`,
    `${lesson.id}-input`,
    `${lesson.id}-comprehension_task`,
    `${lesson.id}-noticing`,
    `${lesson.id}-focus_on_form`,
    `${lesson.id}-controlled_practice`,
    `${lesson.id}-production`,
    `${lesson.id}-feedback`,
    `${lesson.id}-transfer`,
    `${lesson.id}-reflection`,
  ],
  stretchPreview: lesson.stretchPreview
}));

export const exercises: Exercise[] = lessonSeed.flatMap((lesson) => [
  {
    id: `${lesson.id}-retrieval`,
    lessonId: lesson.id,
    stepType: "retrieval",
    interactionMode: "read_write",
    prompt: lesson.prompts.retrieval.prompt,
    expectedOutputs: [...lesson.prompts.retrieval.outputs],
    allowedVariants: [...lesson.prompts.retrieval.outputs],
    scoringMode: "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.retrieval.hint
  },
  {
    id: `${lesson.id}-input`,
    lessonId: lesson.id,
    stepType: "input",
    interactionMode: lesson.prompts.input.passageText
      ? "read_write"
      : "listen_type",
    prompt: lesson.prompts.input.passageText
      ? lesson.prompts.input.prompt
      : lesson.prompts.input.transcript
        ? "Listen to the audio and type exactly what you hear."
        : lesson.prompts.input.prompt,
    expectedOutputs: lesson.prompts.input.passageText
      ? [...lesson.prompts.input.outputs]
      : lesson.prompts.input.transcript
        ? [lesson.prompts.input.transcript]
        : [...lesson.prompts.input.outputs],
    allowedVariants: lesson.prompts.input.passageText
      ? [...lesson.prompts.input.outputs]
      : lesson.prompts.input.transcript
        ? [lesson.prompts.input.transcript]
        : [...lesson.prompts.input.outputs],
    scoringMode: lesson.prompts.input.passageText
      ? "rubric"
      : lesson.prompts.input.transcript ? "variant" : "rubric",
    targetItemIds: [...lesson.itemIds],
    transcript: lesson.prompts.input.transcript,
    ttsText: lesson.prompts.input.transcript,
    passageType: lesson.prompts.input.passageType,
    passageText: lesson.prompts.input.passageText,
    passageMeta: lesson.prompts.input.passageMeta,
    dialogueLines: dialogueLinesFromPassage(lesson)
  },
  {
    id: `${lesson.id}-comprehension_task`,
    lessonId: lesson.id,
    stepType: "comprehension_task",
    interactionMode: "read_write",
    prompt: lesson.prompts.comprehension_task.prompt,
    expectedOutputs: [...lesson.prompts.comprehension_task.outputs],
    allowedVariants: [...lesson.prompts.comprehension_task.outputs],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.comprehension_task.hint,
  },
  {
    id: `${lesson.id}-noticing`,
    lessonId: lesson.id,
    stepType: "noticing",
    interactionMode: "read_write",
    prompt: lesson.prompts.noticing.prompt,
    expectedOutputs: [...lesson.prompts.noticing.outputs],
    allowedVariants: [...lesson.prompts.noticing.outputs],
    scoringMode: "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.noticing.hint
  },
  {
    id: `${lesson.id}-focus_on_form`,
    lessonId: lesson.id,
    stepType: "focus_on_form",
    interactionMode: "read_write",
    prompt: lesson.prompts.focus_on_form.prompt,
    expectedOutputs: [...lesson.prompts.focus_on_form.outputs],
    allowedVariants: [...lesson.prompts.focus_on_form.outputs],
    scoringMode: "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.focus_on_form.hint,
  },
  {
    id: `${lesson.id}-controlled_practice`,
    lessonId: lesson.id,
    stepType: "controlled_practice",
    interactionMode: "read_write",
    prompt: lesson.prompts.controlled_practice.prompt,
    expectedOutputs: [...lesson.prompts.controlled_practice.outputs],
    allowedVariants: [...lesson.prompts.controlled_practice.outputs],
    scoringMode: "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.controlled_practice.hint,
  },
  {
    id: `${lesson.id}-production`,
    lessonId: lesson.id,
    stepType: "production",
    interactionMode: lesson.targetSkills.includes("speaking") ? "speak_response" : "read_write",
    prompt: lesson.prompts.production.prompt,
    expectedOutputs: [...lesson.prompts.production.outputs],
    allowedVariants: [...lesson.prompts.production.outputs],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.production.hint
  },
  {
    id: `${lesson.id}-feedback`,
    lessonId: lesson.id,
    stepType: "feedback",
    interactionMode: "read_write",
    prompt: "Revise your previous answer using the hint before you continue.",
    expectedOutputs: ["revised"],
    allowedVariants: ["revised"],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
    explanation: "Revision is mandatory in this tutor before transfer."
  },
  {
    id: `${lesson.id}-transfer`,
    lessonId: lesson.id,
    stepType: "transfer",
    interactionMode: lesson.targetSkills.includes("speaking") ? "speak_response" : "read_write",
    prompt: lesson.prompts.transfer.prompt,
    expectedOutputs: [...lesson.prompts.transfer.outputs],
    allowedVariants: [...lesson.prompts.transfer.outputs],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.transfer.hint
  },
  {
    id: `${lesson.id}-reflection`,
    lessonId: lesson.id,
    stepType: "reflection",
    interactionMode: "read_write",
    prompt: lesson.prompts.reflection.prompt,
    expectedOutputs: [...lesson.prompts.reflection.outputs],
    allowedVariants: [...lesson.prompts.reflection.outputs],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
  }
]);

export const canDoStatements: CanDoStatement[] = [
  { id: "cando-intro", statement: "I can greet someone and ask a basic question in Dutch.", cefr: "A1", linkedSectionIds: ["intro-1-9"], masteryState: "in_progress", mode: "interaction", evidenceCriteria: "Learner produces a greeting and at least one follow-up question in a two-line exchange without prompting." },
  { id: "cando-a1-home", statement: "I can say where I live and who lives there using wonen and er is/er zijn.", cefr: "A1", linkedSectionIds: ["a1-10-39"], masteryState: "in_progress", mode: "production", evidenceCriteria: "Learner writes at least two accurate sentences using wonen in first and third person, and uses er is or er zijn to describe a space." },
  { id: "cando-a1-family", statement: "I can describe my family using possessive pronouns and family nouns.", cefr: "A1", linkedSectionIds: ["a1-10-39"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes three or more sentences describing family members using mijn, zijn, haar and core family nouns correctly." },
  { id: "cando-a1-routines", statement: "I can describe daily routines and activities using present tense.", cefr: "A1", linkedSectionIds: ["a1-40-69"], masteryState: "in_progress", mode: "production", evidenceCriteria: "Learner writes or says at least two sentences using hebben and kunnen or moeten accurately in context." },
  { id: "cando-a1-modals", statement: "I can say what I can, must, and want to do using modal verbs.", cefr: "A1", linkedSectionIds: ["a1-40-69"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner produces three sentences, one each with kunnen, moeten, and willen, with correct word order and infinitive placement." },
  { id: "cando-a2-past", statement: "I can describe simple past events using the Dutch perfect tense.", cefr: "A2", linkedSectionIds: ["a2-70-123"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner produces at least two correct perfect-tense sentences, using zijn for a movement verb and hebben for a non-movement verb." },
  { id: "cando-a2-conditional", statement: "I can express wishes and hypothetical situations using zou.", cefr: "A2", linkedSectionIds: ["a2-70-123"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes a conditional sentence with als ... zou ... and a wish sentence with ik zou graag..." },
  { id: "cando-bridge-connectors", statement: "I can link ideas using connectors like omdat, maar, hoewel, and dus.", cefr: "A2", linkedSectionIds: ["a2-b1-bridge"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes a text using at least three different connectors correctly, including at least one subordinating connector with correct verb-final order." },
  { id: "cando-bridge-register", statement: "I can distinguish formal and informal Dutch and adapt my register to the situation.", cefr: "B1", linkedSectionIds: ["a2-b1-bridge"], masteryState: "not_started", mode: "interaction", evidenceCriteria: "Learner rewrites an informal message as a formal one, correctly using u, geachte, and a formal closing." },
  { id: "cando-b1-opinion", statement: "I can give a supported opinion in Dutch using opinion phrases.", cefr: "B1", linkedSectionIds: ["a2-b1-bridge", "b1-ch-9"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes two linked opinion sentences using volgens mij or ik vind dat, supported by omdat or want, without error in word order." },
  { id: "cando-b1-identity", statement: "I can introduce myself, describe my background, and link past and present.", cefr: "B1", linkedSectionIds: ["b1-ch-1"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes a 4–5 sentence self-introduction linking origins, current life, and at least one future plan, using connectors correctly." },
  { id: "cando-b1-professional", statement: "I can describe professional background and career plans in Dutch.", cefr: "B1", linkedSectionIds: ["b1-ch-1", "b1-ch-2"], masteryState: "not_started", mode: "production", evidenceCriteria: "Learner writes a short professional introduction using werkzaam als, chronological connectors, and one future intention with van plan zijn." },
  { id: "cando-b1-mediation", statement: "I can relay information from a Dutch text to a different audience in my own words.", cefr: "B1", linkedSectionIds: ["b1-ch-1"], masteryState: "not_started", mode: "mediation", evidenceCriteria: "Learner produces an accurate 3–4 sentence relay or profile summary of a source text, using indirect speech and appropriate connectors." },
];

export const placementTasks: PlacementTask[] = [
  { id: "pt-1", type: "vocab", prompt: "Translate into Dutch: 'I live in Amsterdam.'", expectedKeywords: ["ik", "woon"] },
  { id: "pt-2", type: "grammar", prompt: "Correct this: 'Ik heb gisteren naar school gaan.'", expectedKeywords: ["ben", "gegaan"] },
  { id: "pt-3", type: "writing", prompt: "Write 2-3 Dutch sentences introducing yourself and one recent activity.", expectedKeywords: ["ik", "woon", "ben"] }
];

export const initialState: AppState = {
  users: [defaultUser],
  courseSections,
  lessons,
  languageItems,
  grammarPatterns,
  exercises,
  lessonSessions: [],
  attempts: [],
  feedbackEvents: [],
  reviewSchedules: languageItems.slice(0, 4).map((item, index) => ({
    id: `review-${item.id}`,
    itemId: item.id,
    userId: DEMO_USER_ID,
    status: index < 2 ? "overdue" : "exposed",
    intervalDays: index < 2 ? 1 : 3,
    dueAt: new Date(Date.now() - index * 86400000).toISOString(),
    lastResult: index < 2 ? "failure" : "new",
    timesSeen: index + 1,
    consecutiveSuccesses: 0,
    lapsesCount: index < 2 ? 1 : 0,
  })),
  errorProfiles: [
    { id: "err-1", userId: DEMO_USER_ID, errorType: "verb_form", frequency: 3, recentExamples: ["Ik heb gisteren naar de winkel gaan."] },
    { id: "err-2", userId: DEMO_USER_ID, errorType: "word_order", frequency: 2, recentExamples: ["Gisteren ik ben thuis gebleven."] }
  ],
  canDoStatements,
  placementTasks
};
