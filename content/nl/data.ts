import { CEFRBand, CanDoStatement, CourseSection, ErrorProfile, Exercise, GrammarPattern, LanguageItem, Lesson, LessonGenre, LessonIntro, PassageType, PlacementTask, UserProfile, DEFAULT_LANGUAGE_ID, deriveTargetItemIds } from "@/lib/types";
import { gapAnswers } from "./gap-answers";
import { skills } from "./skills";
import { scenarios, scenarioChunks } from "./scenarios";

type LessonSeed = {
  id: string;
  sectionId: string;
  title: string;
  cefrBand: CEFRBand;
  lessonGenre?: LessonGenre; // defaults to "standard" if absent
  chapterLabel: string;
  targetSkills: string[];
  prerequisiteTags: string[];
  itemIds: string[];
  grammarPatternIds: string[];
  stretchPreview: boolean;
  prompts: {
    retrieval: { prompt: string; outputs: string[]; hint?: string; promptParts?: { label: string; placeholder?: string }[] };
    input: { prompt: string; outputs: string[]; transcript?: string; passageType?: PassageType; passageText?: string; passageMeta?: Record<string, string> };
    comprehension_task: { prompt: string; outputs: string[]; hint?: string };
    noticing: {
      prompt: string;
      outputs: string[];
      hint?: string;
      tapSoundMatch?: {
        soundCueWord?: string;
        soundCuePhonemeIpa?: string;
        soundCueLabel: string;
        displayTokens: string[];
        correctTokens: string[];
      };
    };
    focus_on_form: {
      prompt: string;
      outputs: string[];
      hint?: string;
      matching?: {
        subtype: "written_to_audio" | "written_to_written";
        pairs: Array<{ leftText: string; leftPhonemeIpa?: string; rightText: string }>;
      };
    };
    /** tutorNote: guidance for the AI grader only (never shown to the learner). */
    controlled_practice: { prompt: string; outputs: string[]; hint?: string; transcript?: string; tutorNote?: string };
    production: { prompt: string; outputs: string[]; hint?: string; pronunciationRef?: string };
    transfer: { prompt: string; outputs: string[]; hint?: string; pronunciationRef?: string; requiredTerms?: string[] };
    reflection: { prompt: string; outputs: string[] };
  };
};

export const DEMO_USER_ID = "demo-user";

export const defaultUser: UserProfile = {
  id: DEMO_USER_ID,
  email: "learner@example.com",
  currentBand: "A2 Consolidation",
  goal: "living in NL/BE",
  selfRatedCefr: "A1",
  duolingoStatus: "Finished sections 1-3",
  lessonLength: "10-15",
  skillFocus: ["writing", "listening"],
  overrideB1: false
};

const _courseSectionsRaw: Omit<CourseSection, 'contentVersion' | 'languageId'>[] = [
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
export const courseSections: CourseSection[] = _courseSectionsRaw.map(s => ({ ...s, contentVersion: 1 as const, languageId: 'nl' as const }));

const _languageItemsRaw: Omit<LanguageItem, 'contentVersion' | 'languageId'>[] = [
  { id: "item-goedemorgen", text: "Goedemorgen", translation: "Good morning", lemma: "goedemorgen", pos: "chunk", cefr: "A1", source: "duolingo", tags: ["intro", "greeting"], introducedAt: "intro-1-9", notes: "Survival greeting.", audioUrl: "/audio/goedemorgen.mp3" },
  { id: "item-ik-woon", text: "Ik woon in Utrecht.", translation: "I live in Utrecht.", lemma: "wonen", pos: "verb", cefr: "A1", source: "duolingo", tags: ["housing", "identity"], introducedAt: "a1-10-39", notes: "Use for personal introductions." },
  { id: "item-heeft", text: "heeft", translation: "has", lemma: "hebben", pos: "verb", cefr: "A1", source: "duolingo", tags: ["present-tense"], introducedAt: "a1-40-69", notes: "Third-person present tense." },
  { id: "item-gegaan", text: "gegaan", translation: "gone", lemma: "gaan", pos: "verb", cefr: "A2", source: "duolingo", tags: ["perfect-tense", "movement"], introducedAt: "a2-70-123", notes: "Often combines with zijn in perfect tense." },
  { id: "item-afspraak", text: "afspraak", translation: "appointment", lemma: "afspraak", pos: "noun", cefr: "B1", source: "contact_b1", tags: ["health", "services"], introducedAt: "b1-ch-4", notes: "Used for doctor or service appointments." },
  { id: "item-heeft-u-afspraak", text: "Heeft u een afspraak?", translation: "Do you have an appointment?", lemma: "afspraak", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["services", "formal"], introducedAt: "b1-ch-3", notes: "Formal u-question at a counter. Informal: Heb je een afspraak?" },
  { id: "item-kan-dat", text: "Kan dat?", translation: "Is that possible?", lemma: "kunnen", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["health", "requests"], introducedAt: "b1-ch-4", notes: "Short polite check after a request: Ik wil mijn afspraak verzetten. Kan dat?" },
  { id: "item-uitstappen", text: "uitstappen", translation: "to get off (a train or bus)", lemma: "uitstappen", pos: "verb", cefr: "A2", source: "contact_b1", tags: ["transport"], introducedAt: "b1-ch-5", notes: "Separable: ik stap uit, ik ben uitgestapt. Opposite: instappen." },
  { id: "item-diploma-gehaald", text: "mijn diploma gehaald", translation: "got my diploma", lemma: "halen", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["education", "perfect"], introducedAt: "b1-ch-6", notes: "Ik heb mijn diploma gehaald: een diploma halen = to obtain a diploma." },
  { id: "item-artikel", text: "artikel", translation: "article", lemma: "artikel", pos: "noun", cefr: "A2", source: "contact_b1", tags: ["media"], introducedAt: "b1-ch-7", notes: "Het artikel (het-word)." },
  { id: "item-even-bellen", text: "Kunnen we even bellen", translation: "Can we have a quick call", lemma: "bellen", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["conflict", "requests"], introducedAt: "b1-ch-8", notes: "Even softens a request: Kunnen we even bellen om dit op te lossen?" },
  { id: "item-wat-denken-jullie", text: "Wat denken jullie?", translation: "What do you all think?", lemma: "denken", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["opinion"], introducedAt: "b1-ch-9", notes: "Inviting other people’s opinions in a group. To one person: Wat denk jij?" },
  { id: "item-paspoort", text: "paspoort", translation: "passport", lemma: "paspoort", pos: "noun", cefr: "A2", source: "contact_b1", tags: ["institutions", "documents"], introducedAt: "b1-ch-10", notes: "Het paspoort (het-word). Neem uw paspoort mee." },
  { id: "item-per-week", text: "per week", translation: "per week", lemma: "week", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["work", "time"], introducedAt: "b1-ch-11", notes: "Ik werk 32 uur per week." },
  { id: "item-elk-jaar", text: "elk jaar", translation: "every year", lemma: "jaar", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["time"], introducedAt: "b1-ch-12", notes: "Elk jaar + inversion: Elk jaar bezoeken miljoenen toeristen de grachten." },
  { id: "item-beter-voor-iedereen", text: "beter voor iedereen", translation: "better for everyone", lemma: "beter", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["opinion", "environment"], introducedAt: "b1-ch-13", notes: "Comparative of goed: goed, beter, best." },
  { id: "item-elke-avond", text: "elke avond", translation: "every evening", lemma: "avond", pos: "chunk", cefr: "A2", source: "contact_b1", tags: ["time"], introducedAt: "b1-ch-14", notes: "Elke avond + inversion: Elke avond maakt ze lawaai." },
  { id: "item-vanwege", text: "vanwege een afspraak", translation: "because of an appointment", lemma: "vanwege", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "reasons"], introducedAt: "b1-ch-2", notes: "Vanwege + noun phrase. With a full clause use omdat, verb at the end: omdat ik een afspraak heb." },
  { id: "item-mvg", text: "Met vriendelijke groet", translation: "Kind regards", lemma: "groet", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "email"], introducedAt: "b1-ch-2", notes: "Standard closing for work emails. Informal alternative: groetjes." },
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
  { id: "item-eerst-maar-nu", text: "Eerst woonde ik in Amsterdam, maar nu woon ik in Utrecht.", translation: "At first I lived in Amsterdam, but now I live in Utrecht.", lemma: "eerst", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["identity", "past-events"], introducedAt: "b1-ch-1", notes: "Contrast past and present. After eerst and nu the verb comes second: eerst woonde ik, maar nu woon ik." },
  { id: "item-thuis-voelen", text: "Ik voel me hier thuis.", translation: "I feel at home here.", lemma: "voelen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["identity", "belonging"], introducedAt: "b1-ch-1", notes: "Reflexive: ik voel me, je voelt je, ze voelt zich (thuis)." },
  { id: "item-zegt-dat", text: "Hij zegt dat hij zijn werk zinvol vindt.", translation: "He says that he finds his work meaningful.", lemma: "zeggen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["mediation", "indirect-speech"], introducedAt: "b1-ch-1", notes: "Indirect speech: after dat the verb goes to the end (dat hij ... vindt)." },
  { id: "item-opgroeien", text: "opgroeien", translation: "to grow up", lemma: "opgroeien", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["identity", "past-events"], introducedAt: "b1-ch-1", notes: "Separable verb: op + groeien. Ik ben opgegroeid (perfectum with zijn)." },
  { id: "item-van-plan", text: "van plan zijn om te", translation: "to plan to", lemma: "van plan", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["future-plans", "intention"], introducedAt: "b1-ch-1", notes: "Ik ben van plan om te + infinitive. Common in spoken and written B1." },
  { id: "item-hopen", text: "hopen", translation: "to hope", lemma: "hopen", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["future-plans", "emotion"], introducedAt: "b1-ch-1", notes: "Ik hoop dat... or ik hoop te... Regular verb." },
  { id: "item-afstuderen", text: "afstuderen", translation: "to graduate", lemma: "afstuderen", pos: "verb", cefr: "B1", source: "contact_b1", tags: ["work", "education", "past-events"], introducedAt: "b1-ch-1", notes: "Separable verb: af + studeren. Ik ben afgestudeerd (perfectum with zijn). Common in CVs and professional introductions." },
  // B1 scenario chunks — borrel (work drinks)
  { id: "item-wen-er-aan", text: "Ik wen er langzaam aan.", translation: "I'm slowly getting used to it.", lemma: "wennen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "integration"], introducedAt: "nl-b1-borrel-scenario-001", notes: "Wennen aan means to get used to something. Write eraan as one word unless another word comes between er and aan." },
  { id: "item-twee-maanden-geleden", text: "Ik ben hier twee maanden geleden begonnen.", translation: "I started here two months ago.", lemma: "beginnen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "past-events"], introducedAt: "nl-b1-borrel-scenario-001", notes: "Perfectum + geleden construction. geleden follows time expression." },
  { id: "item-went-snel", text: "Het went snel.", translation: "You get used to it quickly.", lemma: "wennen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "integration"], introducedAt: "nl-b1-borrel-scenario-001", notes: "Impersonal subject het + wennen. Reassuring social phrase at borrel." },
  { id: "item-bevalt-goed", text: "Het bevalt me goed.", translation: "I like it / I'm enjoying it.", lemma: "bevallen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["work", "opinion"], introducedAt: "nl-b1-borrel-scenario-001", notes: "bevallen + indirect object. Literal: 'it pleases me'. Positive register." },
  // B1 scenario chunks — huisarts (GP appointment)
  { id: "item-afspraak-maken", text: "Ik wil een afspraak maken.", translation: "I would like to make an appointment.", lemma: "maken", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["health", "services"], introducedAt: "nl-b1-huisarts-scenario-001", notes: "Standard formal request phrase for reception/service contexts." },
  { id: "item-last-van", text: "Ik heb last van hoofdpijn.", translation: "I have a headache / I'm suffering from headaches.", lemma: "last", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["health", "body"], introducedAt: "nl-b1-huisarts-scenario-001", notes: "last hebben van = to suffer from / be bothered by. Very common in medical Dutch." },
  { id: "item-al-een-week", text: "Ik heb er al een week last van.", translation: "I've had it for a week already.", lemma: "last", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["health", "duration"], introducedAt: "nl-b1-huisarts-scenario-001", notes: "er ... last van construction with duration. er is a pronoun placeholder for the complaint." },
  { id: "item-gaat-niet-over", text: "Het gaat maar niet over.", translation: "It just won't go away.", lemma: "overgaan", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["health", "complaint"], introducedAt: "nl-b1-huisarts-scenario-001", notes: "Separable verb overgaan (to pass/go away). maar = 'just/simply' for emphasis/frustration. Very natural complaint phrase." },
  // B1 scenario chunks — family dinner (social integration)
  { id: "item-woon-al-drie-jaar", text: "Ik woon hier al drie jaar.", translation: "I've been living here for three years already.", lemma: "wonen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["identity", "integration"], introducedAt: "nl-b1-diner-scenario-001", notes: "al + duration in present tense = have been doing for X time (unlike English which uses perfect)." },
  { id: "item-langzaam-wennen", text: "Ik ben langzaam aan het wennen.", translation: "I'm slowly getting used to things.", lemma: "wennen", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["integration", "identity"], introducedAt: "nl-b1-diner-scenario-001", notes: "Progressive: aan het + infinitive. Gradual process aspect via langzaam." },
  { id: "item-steeds-beter", text: "Ik merk dat het steeds beter gaat.", translation: "I notice that it's getting better and better.", lemma: "merken", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["integration", "progress"], introducedAt: "nl-b1-diner-scenario-001", notes: "steeds + comparative = getting progressively X. Subordinate clause with verb-final word order." },
  { id: "item-vind-het-fijn", text: "Ik vind het hier heel fijn.", translation: "I really like it here.", lemma: "vinden", pos: "chunk", cefr: "B1", source: "contact_b1", tags: ["integration", "opinion"], introducedAt: "nl-b1-diner-scenario-001", notes: "vinden + het + adjective. Informal warm register. fijn = pleasant/nice." },
];
export const languageItems: LanguageItem[] = _languageItemsRaw.map(i => ({ ...i, contentVersion: 1 as const, languageId: 'nl' as const }));

const _grammarPatternsRaw: Omit<GrammarPattern, 'contentVersion' | 'languageId'>[] = [
  { id: "gp-inversion", pattern: "Inversion after time phrase", explanation: "After a time adverbial like gisteren, put the verb before the subject.", prerequisiteIds: [] },
  { id: "gp-perfect-zijn", pattern: "Perfect tense with zijn for movement verbs", explanation: "Movement and change-of-state verbs use zijn in the perfect tense: gaan, komen, verhuizen, opgroeien, afstuderen, beginnen, worden (ik ben afgestudeerd, ik ben opgegroeid).", prerequisiteIds: [] },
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
  { id: "gp-passive", pattern: "Passive: worden + participle", explanation: "Present: het bericht wordt bevestigd. Past: de grachten werden gebouwd (plural werden, singular werd). Perfect: de grachten zijn gebouwd. Door introduces who does it.", prerequisiteIds: ["gp-hebben-perfect"] },
  { id: "gp-fixed-preposition", pattern: "Fixed prepositions: recht hebben op, wennen aan, wachten op", explanation: "Some verbs and nouns always take the same preposition: ik heb recht op vakantie, ik wen aan mijn werk, ik wacht op de bus.", prerequisiteIds: [] },
  { id: "gp-adjective-endings", pattern: "Adjective endings and comparison", explanation: "An adjective before a noun takes -e (een duurzame wijk, de duurzame wijk), except after een with a het-word (een duurzaam gebied). Comparison: duurzamer dan.", prerequisiteIds: [] },
  { id: "gp-mediation-relay", pattern: "Indirect speech and relay: hij/zij zegt dat, volgens [naam]", explanation: "To relay someone's words: Thomas zegt dat hij leraar is. Indirect speech shifts verb to end of clause.", prerequisiteIds: ["gp-connectors"] },
];
// The library skills each grammar pattern practises: a mistake in the lesson's
// own grammar ranks above an incidental one (lib/diagnostics/prioritise.ts).
const grammarPatternSkills: Record<string, string[]> = {
  "gp-inversion": ["nl.grammar.word_order.inversion"],
  "gp-perfect-zijn": ["nl.grammar.perfect.zijn_motion", "nl.grammar.perfect.participle_formation"],
  "gp-hebben-perfect": ["nl.grammar.perfect.hebben_auxiliary", "nl.grammar.perfect.participle_formation"],
  "gp-connectors": ["nl.grammar.word_order.subordinate_verb_final", "nl.grammar.connectors.coordinating"],
  "gp-mediation-relay": ["nl.grammar.word_order.subordinate_verb_final"],
  "gp-u-register": ["nl.register.formal_u", "nl.register.softening_requests"],
  "gp-er-is": ["nl.grammar.er_construction"],
  "gp-adjective-endings": ["nl.grammar.adjective_inflection"],
  "gp-fixed-preposition": ["nl.lexis.chunks.wennen_aan"],
  "gp-future-plans": ["nl.grammar.modal_verbs"],
};
export const grammarPatterns: GrammarPattern[] = _grammarPatternsRaw.map(p => ({
  ...p,
  ...(grammarPatternSkills[p.id] ? { skillIds: grammarPatternSkills[p.id] } : {}),
  contentVersion: 1 as const,
  languageId: 'nl' as const,
}));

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
        prompt: "Lees het gesprek. Wie beantwoordt de groet van Thomas?",
        outputs: ["Fatima"],
        passageType: "dialogue",
        passageText: "Thomas: Goedemorgen.\nFatima: Goedemorgen, hoe gaat het?",
        transcript: "Goedemorgen, hoe gaat het?",
      },
      comprehension_task: { prompt: "Op welk moment van de dag vindt dit gesprek plaats?", outputs: ["ochtend", "in de ochtend", "'s ochtends", "morgen", "'s morgens"], hint: "Denk aan wat 'Goedemorgen' betekent." },
      noticing: { prompt: "Observeer het gesprek: welke vaste groet gebruiken beide sprekers? Dit is een standaardformule — noteer hem.", outputs: ["Goedemorgen"], hint: "It is the first word of the chat." },
      focus_on_form: { prompt: "Complete Fatima’s greeting with the three Dutch words for ‘how are you?’ Write only the missing words. ‘Goedemorgen, ___ ___ ___?’", outputs: ["hoe gaat het"], hint: "Fatima’s question starts with hoe." },
      controlled_practice: { prompt: "Fill in: '_____, hoe gaat het met jou?' (use the morning greeting)", outputs: ["Goedemorgen"], hint: "Start the conversation the way Thomas did." },
      production: { prompt: "Write a two-line greeting exchange with a neighbor. Include a question and a reply.", outputs: ["Goedemorgen", "hoe gaat het", "goed"], hint: "Use a greeting plus one question." },
      transfer: { prompt: "Write a 3-line exchange for a video call with a Dutch colleague you've never met: greet them, ask how they are, and give a brief reply when they ask you.", outputs: ["Goedemorgen", "hoe gaat het", "goed"], hint: "Include a greeting, a question, and a reply — three turns, not one.", requiredTerms: ["goedemorgen", "hoe gaat het"] },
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
      comprehension_task: { prompt: "Waar komt Lisa vandaan, en is dat dezelfde stad als waar ze nu woont?", outputs: ["Groningen", "nee", "nee, ze komt uit Groningen"], hint: "Denk aan wat Lisa vertelde over haar herkomst." },
      noticing: { prompt: "Which verb tells you where someone lives?", outputs: ["woon", "woont"], hint: "Look for the living verb." },
      focus_on_form: { prompt: "Schrijf twee korte voorbeelden: 'ik woon' en 'zij woont'.", outputs: ["ik woon", "zij woont"], hint: "Ik → woon. Zij/hij → woont." },
      controlled_practice: { prompt: "Vul in: 'Mijn broer ___ in Den Haag.' (gebruik de juiste vorm van wonen)", outputs: ["woont"], hint: "Derde persoon enkelvoud." },
      production: { prompt: "Write one sentence about where you live and one about someone else in your life.", outputs: ["Ik woon in"], hint: "Use woon for yourself and woont for the other person." },
      transfer: { prompt: "Write a short profile for a housing website: say where you live and add one sentence about the city or area.", outputs: ["Ik woon in"], hint: "Keep it short and factual.", requiredTerms: ["Ik woon in"] },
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
      retrieval: { prompt: "Welke vorm van hebben hoort bij een derde persoon enkelvoud? Vul in: 'Lisa ___ een fiets.'", outputs: ["heeft"], hint: "Third-person singular of hebben." },
      input: {
        prompt: "Wat heeft Mehmets collega na de vergaderingen?",
        outputs: ["sport", "ze heeft sport"],
        passageType: "chat",
        passageText: "Jana: Wat doet je collega vandaag?\nMehmet: Ze heeft drie vergaderingen! En daarna heeft ze sport.\nJana: Druk! Heeft ze een auto?\nMehmet: Nee, ze heeft een fiets."
      },
      comprehension_task: { prompt: "Heeft Mehmets collega een auto of een fiets?", outputs: ["fiets", "een fiets", "ze heeft een fiets"], hint: "Denk aan wat Mehmet zei over haar vervoer." },
      noticing: { prompt: "What form of hebben appears multiple times in the chat?", outputs: ["heeft"], hint: "Same verb form each time." },
      focus_on_form: { prompt: "Focus op de grammaticale vorm: 'heeft' is de derde persoon enkelvoud van hebben. Schrijf twee zinnen met 'heeft' — één over een persoon en één over een ding.", outputs: ["heeft"], hint: "Gebruik heeft als derde persoon van hebben." },
      controlled_practice: { prompt: "Vul in: 'De directeur ___ vandaag drie afspraken.' (gebruik heeft)", outputs: ["heeft"], hint: "Derde persoon enkelvoud van hebben." },
      production: { prompt: "Write two present-tense sentences with heeft about a busy person's day.", outputs: ["heeft"], hint: "Keep the subject in third-person singular." },
      transfer: { prompt: "Write a short message to a friend explaining why you can't meet today. Mention what a family member has on — use heeft at least once.", outputs: ["heeft"], hint: "Mention a real or invented reason: '[naam] heeft [afspraak/vergadering/sport].'", requiredTerms: ["heeft"] },
      reflection: { prompt: "Wat heb jij vandaag? Schrijf één zin met 'ik heb'.", outputs: [""] }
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
      retrieval: { prompt: "Welk voltooid deelwoord hoort hier? 'Ik ben naar de winkel ___.' (van: gaan)", outputs: ["gegaan"], hint: "Past participle of gaan." },
      input: {
        prompt: "Hoe is Joris naar de markt gegaan?",
        outputs: ["gelopen", "hij is gelopen", "ik ben gelopen"],
        passageType: "chat",
        passageText: "Sanne: Hé, wat heb je gisteren gedaan?\nJoris: Ik ben naar de markt gegaan en daarna heb ik een film gekeken.\nSanne: Leuk! Ben je met de fiets gegaan?\nJoris: Nee, ik ben gelopen. Het was mooi weer."
      },
      comprehension_task: { prompt: "Wat heeft Joris gedaan na de markt?", outputs: ["film gekeken", "hij heeft een film gekeken", "een film"], hint: "Denk aan wat Joris vertelde over zijn middag." },
      noticing: { prompt: "Welk hulpwerkwoord gebruikt Joris bij gaan in de chat?", outputs: ["ben", "zijn"], hint: "Het is niet hebben." },
      focus_on_form: { prompt: "Welk hulpwerkwoord gebruik je bij gaan in het perfectum? Schrijf de hele zin: 'Ik ___ naar de markt ___.'", outputs: ["ben", "gegaan", "ik ben naar de markt gegaan"], hint: "Bewegingswerkwoorden gebruiken zijn, niet hebben." },
      controlled_practice: { prompt: "Vertaal naar het Nederlands: 'She went to school yesterday.'", outputs: ["Zij is gisteren naar school gegaan", "Ze is gisteren naar school gegaan"], hint: "Gebruik zijn + gegaan + tijdsadverbium." },
      production: { prompt: "Schrijf één zin over waar je gisteren naartoe bent gegaan, gelopen of gefietst.", outputs: ["gisteren", "ben", "gegaan", "gelopen", "gefietst", "gereden"], hint: "Tijd + ben + een voltooid deelwoord van beweging (gegaan, gelopen, gefietst, gereden)." },
      transfer: { prompt: "Schrijf nu over een vriend of vriendin die gisteren ergens naartoe is gegaan. Gebruik 'is … gegaan'.", outputs: ["is", "gegaan"], hint: "Bij hij of zij gebruik je is in plaats van ben.", requiredTerms: ["is", "gegaan"] },
      reflection: { prompt: "Ben je gisteren ergens naartoe gegaan? Schrijf één zin.", outputs: [""] }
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
    itemIds: ["item-eerst-maar-nu", "item-opgroeien"],
    grammarPatternIds: ["gp-inversion", "gp-perfect-zijn"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Vroeger en nu: schrijf 'Ik ben in [stad/land] opgegroeid, maar nu woon ik in [stad].'", outputs: ["opgegroeid", "woon", "ben opgegroeid"], hint: "Verbind verleden met heden: zijn + opgegroeid voor het verleden, wonen voor het heden." },
      input: {
        prompt: "Waarom is Amara naar Utrecht verhuisd?",
        outputs: ["werk", "voor mijn werk"],
        passageType: "article",
        passageText: "Mijn naam is Amara Diallo. Ik ben in Dakar geboren, maar ik woon al acht jaar in Nederland. Eerst woonde ik in Amsterdam bij mijn neef, maar nu woon ik in Utrecht. Vier jaar geleden ben ik hierheen verhuisd voor mijn werk. Ik werk als verpleegkundige in het UMC Utrecht. In mijn vrije tijd leer ik Nederlands en ga ik graag fietsen langs de grachten.",
        passageMeta: { title: "Kennismaking" }
      },
      comprehension_task: { prompt: "Hoe lang woont Amara al in Nederland?", outputs: ["acht jaar", "al acht jaar", "8 jaar"], hint: "Denk aan hoeveel jaar Amara al in Nederland woont." },
      noticing: { prompt: "Met welke woorden zet Amara vroeger en nu tegenover elkaar?", outputs: ["maar", "nu", "eerst"], hint: "Zoek twee of drie korte verbindingswoorden." },
      focus_on_form: { prompt: "Vul in: '_____ woonde ik in Amsterdam, _____ woon ik in Utrecht.' Gebruik de twee connectoren uit de tekst.", outputs: ["eerst", "maar", "maar nu"], hint: "De eerste connector markeert het begin; de tweede introduceert het heden." },
      controlled_practice: { prompt: "Schrijf één zin met 'eerst ... maar nu ...' over een verandering in je leven.", outputs: ["eerst", "maar nu", "maar"], hint: "Beschrijf een verandering van toen naar nu." },
      production: { prompt: "Schrijf 3 à 4 zinnen over waar je vandaan komt en hoe je leven nu is.", outputs: ["ik", "woon"], hint: "Verbind vroeger en nu duidelijk." },
      transfer: { prompt: "Schrijf een korte, vriendelijke voorstelling van jezelf voor het forum van je cursus.", outputs: ["ik", "werk", "woon"], hint: "Blijf vriendelijk, en vertel waar je woont en wat je doet.", requiredTerms: ["eerst...maar nu", "woon", "werk"] },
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
        outputs: ["één broer en twee zussen", "een broer en twee zussen", "drie"],
        passageType: "email",
        passageMeta: { from: "Jana Kovač", to: "klas@taleninstituut.nl", subject: "Mijn familie" },
        passageText: "Hallo klas,\n\nIk wil jullie vertellen over mijn familie. Ik heb één broer en twee zussen. Mijn broer woont in Praag, maar mijn zussen wonen hier in Nederland. Mijn moeder en vader wonen nog in Tsjechië.\n\nGroetjes,\nJana"
      },
      comprehension_task: { prompt: "Waar wonen Jana's zussen?", outputs: ["Nederland", "hier", "hier in Nederland"], hint: "Denk aan wat Jana vertelde over haar zussen." },
      noticing: { prompt: "Welk bezittelijk voornaamwoord gebruikt Jana voor haar familieleden? Schrijf het woord.", outputs: ["mijn"], hint: "Eén woord, voor elk familielid." },
      focus_on_form: { prompt: "Vul in: '___ broer, ___ moeder, ___ vader' (jouw bezittelijk voornaamwoord voor ik).", outputs: ["mijn", "mijn broer", "mijn moeder"], hint: "Ik → ___" },
      controlled_practice: {
        prompt: "Schrijf een zin met een bezittelijk voornaamwoord: 'Mijn/Zijn/Haar [familielid] woont in [stad].' Bijvoorbeeld: 'Haar broer woont in Praag.'",
        outputs: ["mijn", "zijn", "haar"],
        hint: "Gebruik mijn, zijn of haar voor het familielid."
      },
      production: { prompt: "Schrijf 3–4 zinnen over jouw familie. Gebruik mijn, zijn, haar en de familiewoorden.", outputs: ["mijn", "heeft", "woont"], hint: "Beschrijf minstens twee familieleden." },
      transfer: { prompt: "Beschrijf de familie van een bekende persoon of een filmfiguur. Gebruik zijn/haar.", outputs: ["zijn", "haar", "heeft"], hint: "Gebruik derde persoon.", requiredTerms: ["zijn", "haar", "heeft"] },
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
      comprehension_task: { prompt: "Hoeveel kamers heeft Bas' appartement?", outputs: ["drie", "drie kamers"], hint: "Denk aan wat Bas beschreef over zijn nieuwe appartement." },
      noticing: { prompt: "Welke twee constructies gebruikt Bas om te beschrijven wat er is en wat er niet is? Schrijf ze op.", outputs: ["er zijn", "er is geen"], hint: "Een positieve en een negatieve constructie." },
      focus_on_form: { prompt: "Vul de werkwoorden in: 'In mijn kamer ___ een bureau. Er ___ twee ramen.' Schrijf beide antwoorden: is, zijn.", outputs: ["is", "zijn"], hint: "Enkelvoud → is. Meervoud → zijn." },
      controlled_practice: { prompt: "Beschrijf twee dingen in jouw kamer met 'er is' of 'er zijn'.", outputs: ["er is", "er zijn"], hint: "Schrijf twee losse zinnen." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw huis of kamer. Gebruik er is, er zijn en er is geen.", outputs: ["er is", "er zijn", "kamer"], hint: "Beschrijf wat er wel en niet is." },
      transfer: { prompt: "Beschrijf de ideale woning voor jou. Wat is er wel en niet? Gebruik er is, er zijn en er is geen.", outputs: ["er is", "er zijn", "er is geen"], hint: "Jouw droomhuis: positief én negatief.", requiredTerms: ["er is", "er zijn", "er is geen"] },
      reflection: { prompt: "Schrijf één zin over jouw kamer met er is of er zijn.", outputs: [""] }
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
      retrieval: { prompt: "Recall the three Dutch modal verbs: kunnen, moeten, willen. Translate: 'I can cycle. She must work. He wants to eat.'", outputs: ["ik kan fietsen", "zij moet werken", "hij wil eten"], hint: "Drie modale werkwoorden: kunnen / moeten / willen + infinitief aan het eind." },
      input: {
        prompt: "Wat kan Roos doen op vrijdag?",
        outputs: ["gewoon werken", "weer gewoon werken", "werken", "op kantoor werken"],
        passageType: "email",
        passageMeta: { from: "Roos Janssen", to: "team@bedrijf.nl", subject: "Mijn week" },
        passageText: "Hallo team,\n\nIk kan deze week niet altijd op kantoor zijn. Maandag moet ik naar de dokter. Dinsdag en woensdag kan ik werken op kantoor. Donderdag wil ik thuiswerken. Vrijdag kan ik weer gewoon werken.\n\nTot snel,\nRoos"
      },
      comprehension_task: { prompt: "Wanneer moet Roos naar de dokter?", outputs: ["maandag"], hint: "Denk aan welke dag Roos noemde voor de doktersafspraak." },
      noticing: { prompt: "Schrijf alle drie de modale werkwoorden die Roos gebruikt in de e-mail.", outputs: ["kan", "moet", "wil"], hint: "Drie verschillende modale werkwoorden." },
      focus_on_form: { prompt: "Vul in: 'Ik ___ niet komen vandaag. Maar morgen ___ ik werken.' (kunnen)", outputs: ["kan", "kan"], hint: "Eerste persoon van kunnen." },
      controlled_practice: { prompt: "Schrijf drie zinnen: één met kan, één met moet, één met wil. Zet in elke zin een infinitief aan het eind.", outputs: ["kan", "moet", "wil"], hint: "Onderwerp + modal + ... + infinitief." },
      production: { prompt: "Schrijf 3–4 zinnen over wat jij deze week kan, moet en wil doen.", outputs: ["kan", "moet", "wil"], hint: "Gebruik de drie modale werkwoorden." },
      transfer: { prompt: "Schrijf een korte e-mail aan je manager over jouw schema deze week. Gebruik minstens twee modale werkwoorden.", outputs: ["kan", "moet", "wil"], hint: "Gebruik een informele of formele toon.", requiredTerms: ["kan", "moet"] },
      reflection: { prompt: "Schrijf één zin: wat moet jij vandaag doen?", outputs: [""] }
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
        prompt: "Wat doet de schrijver elke ochtend als eerste?",
        outputs: ["ontbijt", "ontbijten", "hij ontbijt", "ontbijten om zeven uur"],
        passageType: "social_post",
        passageMeta: { author: "Mehmet Yilmaz" },
        passageText: "Elke ochtend ontbijt ik om zeven uur. Daarna ga ik met de fiets naar mijn werk. Op maandag heeft mijn team een vergadering. Soms werkt mijn collega thuis, maar dan bellen we."
      },
      comprehension_task: { prompt: "Hoe gaat Mehmet naar zijn werk?", outputs: ["fiets", "met de fiets"], hint: "Denk aan hoe Mehmet elke dag naar zijn werk gaat." },
      noticing: { prompt: "Kijk naar de eerste zin: 'Elke ochtend ontbijt ik.' Welk woord staat op de tweede positie?", outputs: ["ontbijt", "het werkwoord"], hint: "Het werkwoord staat direct na het tijdswoord." },
      focus_on_form: { prompt: "Herschrijf: 'Ik werk elke dag.' → begin met 'Elke dag...'", outputs: ["Elke dag werk ik"], hint: "Zet het werkwoord op de tweede positie." },
      controlled_practice: { prompt: "Schrijf twee zinnen die beginnen met een tijdswoord: één met 'morgen' en één met 'soms'.", outputs: ["morgen", "soms"], hint: "Tijdswoord + werkwoord + onderwerp + rest." },
      production: { prompt: "Beschrijf jouw dagelijkse routine in 3–4 zinnen. Begin minstens twee zinnen met een tijdswoord.", outputs: ["elke", "dan", "daarna", "soms"], hint: "Gebruik: elke dag, daarna, soms, altijd." },
      transfer: { prompt: "Schrijf een kort bericht voor sociale media over een typische dag van jouw favoriete bekende persoon of personage. Begin minstens twee zinnen met een tijdswoord.", outputs: ["elke", "daarna", "dan"], hint: "Gebruik de derde persoon en tijdswoorden.", requiredTerms: ["daarna", "elke"] },
      reflection: { prompt: "Schrijf één zin die begint met 'Morgen...'", outputs: [""] }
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
      comprehension_task: { prompt: "Wat heeft Tom dit weekend gedaan?", outputs: ["thuis gewerkt", "gewerkt", "hij heeft thuis gewerkt"], hint: "Denk aan wat Tom zei over zijn eigen weekend." },
      noticing: { prompt: "Welk hulpwerkwoord wordt in alle perfectumzinnen in de chat gebruikt?", outputs: ["heb", "hebben"], hint: "Kijk naar het hulpwerkwoord, niet het deelwoord." },
      focus_on_form: { prompt: "Maak het voltooid deelwoord: werken → ___, kopen → ___, kijken → ___", outputs: ["gewerkt", "gekocht", "gekeken"], hint: "Ge- + stam + -t of -d" },
      controlled_practice: { prompt: "Schrijf: 'Gisteren ___ ik brood ___.' (kopen)", outputs: ["heb", "gekocht"], hint: "Heb + voltooid deelwoord aan het eind." },
      production: { prompt: "Schrijf 3–4 zinnen over wat jij dit weekend hebt gedaan. Gebruik hebben + voltooid deelwoord.", outputs: ["heb", "hebben", "gekocht", "gezien"], hint: "Gebruik minstens twee verschillende deelwoorden." },
      transfer: { prompt: "Vertel in 2–3 zinnen over het weekend van een vriend of vriendin. Gebruik de derde persoon.", outputs: ["heeft", "hebben"], hint: "Derde persoon enkelvoud: heeft + deelwoord.", requiredTerms: ["heeft", "gedaan"] },
      reflection: { prompt: "Schrijf één zin over iets dat je gisteren hebt gedaan.", outputs: [""] }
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
      comprehension_task: { prompt: "Welke taal wil Yasmin leren?", outputs: ["Portugees"], hint: "Denk aan de nieuwe taal die Yasmin noemde in haar post." },
      noticing: { prompt: "Lees Yasmins post opnieuw. Welke twee constructies met 'zou' gebruikt ze — en wat is het verschil tussen die twee?", outputs: ["zou", "zou graag"], hint: "Beide beginnen met zou." },
      focus_on_form: { prompt: "Vul in: 'Als ik meer geld had, ___ ik een reis maken.'", outputs: ["zou"], hint: "Hypothetische zin: als ... zou ..." },
      controlled_practice: { prompt: "Schrijf: 'Ik ___ graag naar Spanje gaan.' Gebruik de hypothetische werkwoordsvorm.", outputs: ["zou"], hint: "Zou + graag + infinitief." },
      production: { prompt: "Schrijf 2–3 zinnen over wat jij zou doen met een vrije week. Gebruik zou of zou graag.", outputs: ["zou", "graag"], hint: "Hypothetisch of als wens." },
      transfer: { prompt: "Reageer op Yasmins post: schrijf een reactie van 2–3 zinnen op haar vraag 'Wat zou jij doen met een vrije week?' Adresseer haar direct en voeg een eigen wens toe met 'ik zou graag...'.", outputs: ["zou graag", "yasmin", "ik zou"], hint: "Adresseer Yasmin direct en sluit af met een eigen wens of tegenvraag.", requiredTerms: ["zou", "graag"] },
      reflection: { prompt: "Schrijf één wens met 'Ik zou graag...' die echt voor jou geldt.", outputs: [""] }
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
      retrieval: { prompt: "Schrijf één zin in het perfectum over iets dat iemand anders heeft gedaan. Gebruik 'hij heeft' of 'zij is'.", outputs: ["hij heeft", "zij is", "heeft", "is"], hint: "Derde persoon + perfectum." },
      input: {
        prompt: "Waar werkt Amara?",
        outputs: ["in Utrecht", "Utrecht"],
        passageType: "article",
        passageMeta: { title: "Amara's eerste jaar in Nederland" },
        passageText: "Amara Diallo kwam vijf jaar geleden uit Senegal naar Nederland. In het begin was alles moeilijk: de taal, het weer en de cultuur. Maar Amara leerde snel Nederlands en maakte nieuwe vrienden op haar werk in Utrecht. Nu voelt ze zich thuis in Nederland en heeft ze een appartement met een tuin."
      },
      comprehension_task: { prompt: "Hoe voelt Amara zich nu in Nederland?", outputs: ["thuis", "ze voelt zich thuis", "ze is thuis"], hint: "Denk aan hoe Amara haar leven in Nederland beschreef." },
      noticing: { prompt: "Welke tijduitdrukking laat zien hoe lang Amara al in Nederland woont?", outputs: ["vijf jaar geleden", "vijf jaar"], hint: "Kijk naar de eerste zin." },
      focus_on_form: { prompt: "Herschrijf de informatie als indirecte rede: 'Amara zegt dat ze...' (gebruik twee dingen uit de tekst)", outputs: ["amara zegt dat ze", "dat ze"], hint: "Amara zegt dat ze + volledige bijzin met werkwoord achteraan." },
      controlled_practice: { prompt: "Vul het profiel in voor Amara:\nNaam: ___\nHerkomst: ___\nWoonplaats nu: ___\nWoningtype: ___", outputs: ["Amara", "Senegal", "Utrecht", "een appartement met een tuin"], hint: "Gebruik de tekst als bron." },
      production: { prompt: "Je vriend kent Amara nog niet. Schrijf hem/haar 3–4 zinnen in het Nederlands over Amara. Gebruik eigen woorden.", outputs: ["amara", "is", "heeft", "woont"], hint: "Gebruik het perfectum en de derde persoon." },
      transfer: { prompt: "Schrijf nu een formeel kort profiel van Amara voor een inschrijvingsformulier (3–4 zinnen).", outputs: ["mevrouw", "is", "afkomstig", "woont"], hint: "Formeel register: mevrouw Diallo, is afkomstig uit, woont in...", requiredTerms: ["mevrouw", "is afkomstig", "woont"] },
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
      comprehension_task: { prompt: "Welk nadeel van fietsen noemt de tekst, en welk verbindingswoord introduceert dat nadeel?", outputs: ["maar", "winter", "regent", "niet altijd prettig"], hint: "Wat weet je nog over het weerprobleem dat fietsers tegenkomen?" },
      noticing: {
        prompt: "Lees de tekst opnieuw. Tik alle verbindingswoorden aan die je erin vindt.",
        outputs: ["omdat", "maar", "want", "hoewel", "dus"],
        hint: "Er zijn vijf verschillende. Let op: 'toch' is geen verbindingswoord op deze lijst.",
        tapSoundMatch: {
          soundCueLabel: "verbindingswoord",
          displayTokens: ["omdat", "maar", "want", "hoewel", "dus", "toch", "ook", "al"],
          correctTokens: ["omdat", "maar", "want", "hoewel", "dus"]
        }
      },
      focus_on_form: { prompt: "Schrijf twee zinnen over hetzelfde onderwerp: één met 'omdat' (werkwoord achteraan in de bijzin) en één met 'want' (normale volgorde). Let op het verschil in woordvolgorde.", outputs: ["omdat", "want"], hint: "Omdat: werkwoord achteraan. Want: normale volgorde. Probeer: fietsen / gezond zijn." },
      controlled_practice: { prompt: "Verbind de zinnen met 'omdat': 'Het is koud. Hij draagt een jas.'", outputs: ["hij draagt een jas omdat het koud is", "omdat het koud is, draagt hij een jas", "omdat het koud is draagt hij een jas"], hint: "Na 'omdat' staat het werkwoord achteraan in de bijzin." },
      production: { prompt: "Spreek of schrijf 3–4 zinnen over een voor- en nadeel van iets. Gebruik minstens drie verschillende verbindingswoorden.", outputs: ["maar", "omdat", "want", "dus", "hoewel"], hint: "Gebruik contrasterende en beredenerende connectoren." },
      transfer: { prompt: "Spreek of schrijf een korte tekst voor of tegen openbaar vervoer in de stad. Gebruik drie verbindingswoorden.", outputs: ["maar", "omdat", "hoewel", "want", "dus"], hint: "Gebruik ook hoewel voor een toegeving.", requiredTerms: ["maar", "omdat", "hoewel"] },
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
      comprehension_task: { prompt: "Noem drie verschillen tussen het informele en het formele bericht.", outputs: ["u", "geachte", "met vriendelijke groet", "zou u", "tuurlijk"], hint: "Denk aan hoe de aanhef, het werkwoord en de afsluiting verschilden." },
      noticing: { prompt: "Welke formele aanspreekvorm en welke beleefde werkwoordsvorm gebruikt Sanne in de formele versie?", outputs: ["u", "zou u kunnen"], hint: "Twee elementen: aanspreekvorm en werkwoordskeuze." },
      focus_on_form: {
        prompt: "Koppel elke informele uitdrukking aan het formele equivalent.",
        outputs: ["Geachte heer/mevrouw", "Zou u kunnen", "Met vriendelijke groet"],
        hint: "Let op de aanhef, het werkwoord en de afsluiting.",
        matching: {
          subtype: "written_to_written",
          pairs: [
            { leftText: "Hé / Hoi", rightText: "Geachte heer/mevrouw," },
            { leftText: "Kun je...?", rightText: "Zou u kunnen...?" },
            { leftText: "Tot zo!", rightText: "Met vriendelijke groet," }
          ]
        }
      },
      controlled_practice: { prompt: "Herschrijf deze informele zin formeel: 'Hey, stuur me de info!'", outputs: ["zou u mij de informatie kunnen sturen", "kunt u de informatie sturen", "zou u de informatie willen sturen", "kunt u mij de informatie sturen", "zou u", "kunt u"], hint: "Gebruik 'zou u' of 'kunt u', en vervang 'info' door 'informatie'." },
      production: { prompt: "Spreek of schrijf een formele e-mail aan een instelling over één vraag of probleem. Gebruik 'u', 'geachte' en een formele afsluiting.", outputs: ["u", "geachte", "vriendelijke groet", "zou u", "kunt u"], hint: "Drie onderdelen: aanhef, vraag/probleem, afsluiting." },
      transfer: { prompt: "Spreek of schrijf nu hetzelfde verzoek als een informeel bericht aan een vriend.", outputs: ["hey", "hoi", "kun je", "tuurlijk", "stuur", "help"], hint: "Informeel: korter, directer, geen formele afsluiting.", requiredTerms: ["hey", "kun je"] },
      reflection: { prompt: "Wanneer gebruik je 'u' en wanneer 'jij'? Schrijf een vuistregel in één zin.", outputs: [""] }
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
      comprehension_task: { prompt: "Welk concreet tijdstip stelt Ravi voor als oplossing? Schrijf zijn voorstel op.", outputs: ["tot 21:00", "minstens tot 21:00", "21 uur", "tot negen uur 's avonds"], hint: "Denk aan het tijdstip dat Ravi als ideale sluitingstijd noemde." },
      noticing: {
        prompt: "Lees de post opnieuw. Tik elke uitdrukking aan waarmee Ravi zijn mening introduceert.",
        outputs: ["ik vind dat", "volgens mij", "naar mijn mening"],
        hint: "Elke zin begint anders. De andere opiniefrasen zijn mogelijk maar worden door Ravi niet gebruikt.",
        tapSoundMatch: {
          soundCueLabel: "opiniefrase",
          displayTokens: ["Ik vind dat", "Ik denk dat", "Naar mijn mening", "Wat mij betreft", "Volgens mij", "Ik geloof dat", "Mijns inziens"],
          correctTokens: ["Ik vind dat", "Naar mijn mening", "Volgens mij"]
        }
      },
      focus_on_form: { prompt: "Gebruik 'ik vind dat' + bijzin: 'Ik vind dat winkels langer ___.' Kies het juiste werkwoord voor achteraan in de bijzin.", outputs: ["open moeten blijven", "openblijven", "open blijven", "open moeten zijn"], hint: "Na 'ik vind dat' staat het werkwoord achteraan in de bijzin." },
      controlled_practice: { prompt: "Frame deze bewering als een mening met 'volgens mij': 'Scholen moeten gratis zijn.'", outputs: ["volgens mij moeten scholen gratis zijn"], hint: "Zet 'Volgens mij' voor de claim en pas eventueel de woordvolgorde aan." },
      production: { prompt: "Spreek of schrijf twee samenhangende opiniezinnen over een onderwerp dat jou interesseert. Gebruik een opiniefrase en een reden.", outputs: ["ik vind", "volgens mij", "want", "omdat", "naar mijn mening", "ik denk dat"], hint: "Opiniefrase + claim + reden (want/omdat)." },
      transfer: { prompt: "Spreek of schrijf een reactie op Ravi's post: geef jouw eigen mening over winkelsluitingstijden of een ander onderwerp, in 2–3 zinnen.", outputs: ["ik vind", "ik denk", "want", "maar", "naar mijn mening", "volgens mij"], hint: "Gebruik een andere opiniefrase dan Ravi.", requiredTerms: ["ik vind", "want"] },
      reflection: { prompt: "Schrijf één mening over iets in jouw leven met een opiniefrase.", outputs: [""] }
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
      retrieval: { prompt: "Schrijf één zin in het perfectum over iets dat je hebt gedaan voor jouw werk of studie.", outputs: ["heb", "ben", "gewerkt", "gestudeerd", "afgestudeerd"], hint: "Gebruik hebben of zijn + voltooid deelwoord." },
      input: {
        prompt: "Wat doet Mehmet op dit moment naast zijn werk?",
        outputs: ["opleiding", "data-analyse", "extra opleiding volgen"],
        passageType: "social_post",
        passageMeta: { author: "Mehmet Yilmaz via LinkedIn" },
        passageText: "Ik ben werkzaam als software-ontwikkelaar bij een bedrijf in Utrecht. Ik ben in 2019 afgestudeerd aan de TU Delft in Informatica. Daarvoor heb ik twee jaar stage gelopen bij een startup in Amsterdam. Op dit moment volg ik een extra opleiding in data-analyse, omdat ik mijn carrière wil uitbreiden."
      },
      comprehension_task: { prompt: "Waar heeft Mehmet gestudeerd en wanneer is hij afgestudeerd?", outputs: ["TU Delft", "2019", "in 2019", "informatica", "delft"], hint: "Denk aan de universiteit en het jaar dat Mehmet noemde." },
      noticing: {
        prompt: "Lees Mehmets profiel opnieuw. Tik de uitdrukkingen aan die zijn verhaal in de tijd plaatsen — van vroeger naar nu.",
        outputs: ["in 2019", "daarvoor", "op dit moment"],
        hint: "Drie tijdsaanduidingen: één voor het verleden, één voor eerder verleden, één voor nu.",
        tapSoundMatch: {
          soundCueLabel: "tijdsuitdrukking",
          displayTokens: ["in 2019", "afgestudeerd", "daarvoor", "jaren geleden", "op dit moment", "werkzaam", "data-analyse", "omdat"],
          correctTokens: ["in 2019", "daarvoor", "op dit moment"]
        }
      },
      focus_on_form: { prompt: "Gebruik 'werkzaam als' in een zin over jezelf of iemand die je kent.", outputs: ["werkzaam als", "ik ben werkzaam als"], hint: "Ik ben werkzaam als + functietitel." },
      controlled_practice: { prompt: "Vul in: 'Mijn zus ___ in 2021 ___ aan de Hogeschool.' (afstuderen, perfectum)", outputs: ["is", "afgestudeerd"], hint: "Afstuderen gaat met zijn. Bij 'mijn zus' hoort 'is'.", tutorNote: "Afstuderen takes zijn, not hebben: Mijn zus is in 2021 afgestudeerd." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw werk- of studiegeschiedenis. Gebruik chronologische tijduitdrukkingen en het perfectum.", outputs: ["heb", "ben", "eerst", "daarna", "nu", "op dit moment"], hint: "Van vroeger naar nu: eerst..., daarna..., nu..." },
      transfer: { prompt: "Schrijf een korte LinkedIn-bio voor jezelf of een fictief persoon (4–5 zinnen). Gebruik werkzaam als en chronologische uitdrukkingen.", outputs: ["werkzaam als", "afgestudeerd", "op dit moment", "daarvoor"], hint: "Professioneel maar niet te formeel.", requiredTerms: ["werkzaam als", "daarvoor", "op dit moment"] },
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
    itemIds: ["item-opgroeien", "item-thuis-voelen"],
    grammarPatternIds: ["gp-perfect-zijn", "gp-connectors"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Schrijf: 'Ik ben in [stad/land] opgegroeid.' Gebruik jouw eigen informatie.", outputs: ["opgegroeid", "ben opgegroeid"], hint: "Opgroeien gebruikt zijn in het perfectum." },
      input: {
        prompt: "Waar is Nilufar opgegroeid en waar woont ze nu?",
        outputs: ["Oezbekistan", "Gent", "België"],
        passageType: "article",
        passageMeta: { title: "Meerdere thuizen" },
        passageText: "Voor veel mensen is 'thuis' niet één plek. Nilufar Rashidova is opgegroeid in Oezbekistan, maar woont al tien jaar in Gent, België. \"Mijn roots zijn in Tasjkent, maar ik voel me hier ook thuis,\" zegt ze. \"Je kunt meerdere thuizen hebben.\" Haar kinderen zijn opgegroeid in België en spreken zowel Oezbeeks als Nederlands. Nilufar vindt dat tweetaligheid een rijkdom is."
      },
      comprehension_task: { prompt: "Wat is Nilufars standpunt over het hebben van meerdere thuizen? Schrijf haar standpunt in jouw eigen woorden.", outputs: ["meerdere thuizen", "twee thuizen", "meer dan één plek", "op twee plekken thuis"], hint: "Denk aan wat Nilufar zei over haar gevoel thuis en over haar kinderen." },
      noticing: { prompt: "Welk verbindingswoord gebruikt Nilufar om twee plaatsen te combineren, en wat is de functie van dat woord in die zin?", outputs: ["maar", "tegenstelling", "contrast"], hint: "Het woord staat tussen twee zinnen. Wat verwacht je normaal na dit woord?" },
      focus_on_form: { prompt: "Gebruik 'opgegroeid' in een zin met een plaatsaanduiding: 'Ik ben in [stad/land] opgegroeid.'", outputs: ["opgegroeid", "ben opgegroeid"], hint: "Perfectum: zijn + opgegroeid." },
      controlled_practice: { prompt: "Vul in: 'Ik ben ___ in Rotterdam, maar nu woon ik in Gent.' (opgroeien)", outputs: ["opgegroeid"], hint: "Opgroeien gaat met zijn: ik ben …" },
      production: { prompt: "Schrijf 3–4 zinnen over jouw afkomst en waar je je thuis voelt. Gebruik 'opgegroeid' en 'ik voel me thuis in'.", outputs: ["opgegroeid", "thuis", "voel me", "maar"], hint: "Verbind verleden met heden; gebruik maar of toch." },
      transfer: { prompt: "Schrijf een kort portret van iemand die je kent of een fictief persoon die ergens anders is opgegroeid dan waar hij/zij nu woont.", outputs: ["opgegroeid in", "woont nu in", "thuis", "maar"], hint: "Derde persoon: is opgegroeid in, woont nu in, voelt zich...", requiredTerms: ["opgegroeid", "woont nu", "maar"] },
      reflection: { prompt: "Wat betekent 'thuis' voor jou? Schrijf één zin in het Nederlands.", outputs: [""] }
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
        outputs: ["ervaring opdoen", "twee jaar ervaring opdoen", "een winkel openen", "eerst ervaring opdoen, daarna een winkel openen"],
        passageType: "chat",
        passageText: "Yaw: Wat zijn je plannen voor de komende jaren?\nMarta: Ik ben van plan om een eigen bedrijf te starten. Eerst wil ik nog twee jaar ervaring opdoen.\nYaw: Wauw! En daarna?\nMarta: Dan hoop ik een kleine winkel te openen. Ik droom ervan om mijn eigen baas te zijn.\nYaw: Klinkt geweldig. Ik wil een master doen en daarna emigreren.\nMarta: Naar welk land?\nYaw: Canada of Nieuw-Zeeland misschien. We zien wel!"
      },
      comprehension_task: { prompt: "Wat zijn Yaws plannen voor de toekomst?", outputs: ["master", "emigreren", "Canada", "Nieuw-Zeeland"], hint: "Denk aan wat Yaw vertelde over zijn eigen plannen." },
      noticing: {
        prompt: "Lees het gesprek opnieuw. Tik de uitdrukkingen aan waarmee Marta en Yaw plannen en dromen uitdrukken — niet varianten van 'gaan' of 'willen'.",
        outputs: ["van plan om", "hoop ik", "droom ervan", "plan om"],
        hint: "Er zijn vier uitdrukkingen. De andere opties klinken toekomstgericht maar worden niet door Marta of Yaw gebruikt.",
        tapSoundMatch: {
          soundCueLabel: "toekomstuitdrukking",
          displayTokens: ["van plan om", "ik verwacht te", "hoop ik", "droom ervan om", "plan om", "ik streef ernaar", "mijn bedoeling is"],
          correctTokens: ["van plan om", "hoop ik", "droom ervan om", "plan om"]
        }
      },
      focus_on_form: { prompt: "Schrijf een volledige zin met 'ik ben van plan om te + infinitief' over jouw plan voor volgend jaar.", outputs: ["van plan om", "te"], hint: "Ik ben van plan om [activiteit] te [verb-infinitief]." },
      controlled_practice: { prompt: "Vul in: 'Wij ___ van ___ om volgend jaar te verhuizen.'", outputs: ["zijn", "plan"], hint: "Van plan zijn om … te: bij 'wij' hoort 'zijn'.", tutorNote: "Wij zijn van plan om volgend jaar te verhuizen. The chunk is van plan zijn om … te; the verb zijn agrees with wij." },
      production: { prompt: "Schrijf 3–4 zinnen over jouw plannen voor de komende twee jaar. Gebruik minstens twee toekomstuitdrukkingen.", outputs: ["van plan", "hoop", "wil", "ga"], hint: "Gebruik: van plan om, ik hoop te, daarna wil ik..." },
      transfer: { prompt: "Schrijf een kort forumbericht over jouw grootste ambitie en de stappen daarheen (4–5 zinnen).", outputs: ["van plan", "hoop", "eerst", "daarna", "uiteindelijk"], hint: "Chronologisch: eerst..., daarna..., uiteindelijk hoop ik...", requiredTerms: ["van plan", "daarna", "uiteindelijk"] },
      reflection: { prompt: "Schrijf één ambitie met 'Ik hoop ooit … te …' die echt voor jou geldt.", outputs: [""] }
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
    itemIds: ["item-werkzaam", "item-opgroeien", "item-zegt-dat"],
    grammarPatternIds: ["gp-mediation-relay", "gp-connectors"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Vul in: 'Thomas is werkzaam als ___.' Kies een beroep.", outputs: ["werkzaam als", "is leraar", "is werkzaam"], hint: "Gebruik de professionele chunk: is werkzaam als + beroep." },
      input: {
        prompt: "Wat heeft Thomas gedaan na zijn studie in Amsterdam?",
        outputs: ["Parijs", "taalassistent", "twee jaar in Parijs"],
        passageType: "article",
        passageMeta: { title: "Portret: Thomas de Graaf" },
        passageText: "Thomas de Graaf (42) is leraar Nederlands op een taleninstituut in Leiden. Hij is opgegroeid in Haarlem en heeft Neerlandistiek gestudeerd in Amsterdam. Na zijn studie heeft hij twee jaar in Parijs gewerkt als taalassistent. Terug in Nederland begon hij les te geven. Thomas vindt zijn werk erg zinvol: \"Ik help mensen een nieuw leven op te bouwen in Nederland.\""
      },
      comprehension_task: { prompt: "Wat heeft Thomas gedaan na zijn studie?", outputs: ["Parijs", "taalassistent", "twee jaar in Parijs gewerkt"], hint: "Denk aan wat Thomas deed tussen zijn studie en zijn terugkeer naar Nederland." },
      noticing: {
        prompt: "Lees het portret opnieuw. Tik de uitdrukkingen aan die Thomas' verhaal chronologisch structureren.",
        outputs: ["na zijn studie", "terug in nederland"],
        hint: "Twee van de uitdrukkingen markeren overgangen tussen levensfasen.",
        tapSoundMatch: {
          soundCueLabel: "chronologische uitdrukking",
          displayTokens: ["na zijn studie", "heeft hij gewerkt", "terug in Nederland", "in die tijd", "kort daarna", "daarvoor"],
          correctTokens: ["na zijn studie", "terug in Nederland"]
        }
      },
      focus_on_form: { prompt: "Herschrijf in indirecte rede: 'Ik help mensen.' → 'Thomas zegt dat hij...'", outputs: ["thomas zegt dat hij mensen helpt", "dat hij mensen helpt", "dat hij helpt"], hint: "Indirecte rede: dat hij + werkwoord achteraan in de bijzin." },
      controlled_practice: { prompt: "Thomas werkt nu in Leiden. Schrijf de perfectumzin die beschrijft wat hij deed vóór hij in Nederland lesgaf.", outputs: ["twee jaar in parijs gewerkt", "heeft twee jaar in parijs gewerkt", "parijs", "taalassistent", "hij heeft in parijs gewerkt"], hint: "Perfectum: hij heeft ... gewerkt als ..." },
      production: { prompt: "Je vriend wil Thomas inhuren als privéleraar. Schrijf hem 3–4 zinnen over Thomas in eigen woorden. Gebruik ook indirecte rede ('hij zegt dat').", outputs: ["is", "heeft", "hij", "zegt dat"], hint: "Relay: derde persoon, eigen woorden, indirecte rede." },
      transfer: { prompt: "Schrijf nu een formele cv-samenvatting voor Thomas (3–4 zinnen), alsof je zijn agent bent.", outputs: ["de heer de graaf", "is werkzaam", "heeft gestudeerd", "werkte"], hint: "Formeel: de heer [achternaam], is werkzaam als, heeft in [jaar] gestudeerd...", requiredTerms: ["de heer", "is werkzaam", "heeft...gestudeerd"] },
      reflection: { prompt: "Wat vind je moeilijker: jouw eigen verhaal of het verhaal van iemand anders vertellen? Schrijf één zin.", outputs: [""] }
    }
  },
  {
    id: "lesson-b1-ipa",
    sectionId: "b1-ch-1",
    title: "Eindopdracht: persoonlijke identiteit en levensverhaal",
    cefrBand: "B1 Bridge",
    chapterLabel: "B1 Chapter 1",
    targetSkills: ["reading", "writing", "speaking"],
    prerequisiteTags: ["identity", "past-events"],
    itemIds: ["item-van-plan", "item-hopen", "item-werkzaam", "item-opgroeien"],
    grammarPatternIds: ["gp-perfect-zijn", "gp-hebben-perfect", "gp-connectors", "gp-opinion-b1"],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: "Recall: hoe zeg je in het Nederlands 'I live in [city]', 'I work as [job]', en 'I love [hobby]'? Schrijf één zin die deze drie structuren combineert.", outputs: ["werk als", "woon in", "hou van", "ben van plan"], hint: "Drie elementen: ik woon in + ik werk als + ik hou van." },
      input: {
        prompt: "Wat maakt Nina bijzonder naast haar werk? Noem twee dingen.",
        outputs: ["les aan vluchtelingen", "keramiek", "23 landen", "reizen"],
        passageType: "article",
        passageMeta: { title: "Hallo, ik ben Nina!" },
        passageText: "Mijn naam is Nina Kowalski. Ik kom oorspronkelijk uit Polen, maar ik woon al vijf jaar in Rotterdam. Ik werk als grafisch ontwerper bij een reclamebureau. In mijn vrije tijd geef ik les aan vluchtelingen en volg ik een cursus keramiek. Ik ben dol op reizen en heb al 23 landen bezocht. Mijn droom is om ooit een eigen studio te beginnen."
      },
      comprehension_task: { prompt: "Wat is Nina's droom voor de toekomst?", outputs: ["eigen studio", "studio beginnen", "studio"], hint: "Denk aan wat Nina schreef over haar toekomstdroom." },
      noticing: { prompt: "Hoe drukt Nina haar droom uit? Welke grammaticale constructie gebruikt ze — noteer de uitdrukking en het werkwoord dat erachteraan komt.", outputs: ["mijn droom is om", "beginnen", "te beginnen", "om ... te beginnen"], hint: "Kijk naar de laatste zin van Nina's tekst. Welk werkwoord staat er na 'om ... te'?" },
      focus_on_form: { prompt: "Gebruik 'dol op zijn' in een zin over jezelf: 'Ik ben dol op ___'", outputs: ["ben dol op", "dol op"], hint: "Ik ben dol op + zelfstandig naamwoord of infinitief (bijvoorbeeld reizen, muziek, koken)." },
      controlled_practice: { prompt: "Schrijf één zin over Nina's afkomst met 'oorspronkelijk'.", outputs: ["oorspronkelijk uit Polen", "komt oorspronkelijk uit", "oorspronkelijk"], hint: "Je hoeft de zin niet te beginnen met 'Nina' — schrijf op jouw manier.", tutorNote: "Origin from a country or city takes uit: Nina komt (oorspronkelijk) uit Polen. Komt van Polen is wrong here: van is not used for countries or cities of origin. This step practises komt oorspronkelijk uit, so van instead of uit means a retry." },
      production: { prompt: "Schrijf een reactie op Nina's introductie. Stel haar twee vragen en vertel één ding over jezelf (4–5 zinnen).", outputs: ["ik", "vraag", "vind je", "ook"], hint: "Stel twee echte vragen; deel iets persoonlijks." },
      transfer: { prompt: "Schrijf jouw eigen introductie voor de klassenwebsite (5–6 zinnen). Gebruik de structuur van Nina's tekst: herkomst → werk/studie → hobby's → droom.", outputs: ["ik woon", "ik werk", "mijn droom", "ik ben dol op"], hint: "Vier elementen: herkomst, werk/studie, hobby's, toekomst.", requiredTerms: ["ik woon", "ik werk", "ik ben dol op", "mijn droom"] },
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
  comprehensionPrompt: string;
  comprehensionOutputs: string[];
  productionPrompt: string;
  productionOutputs: string[];
  productionHint: string;
  transferPrompt: string;
  transferOutputs: string[];
  transferHint: string;
  transferRequiredTerms: string[];
  retrievalPrompt: string;
  retrievalOutputs: string[];
  retrievalPromptParts?: { label: string; placeholder?: string }[];
  noticingPrompt: string;
  noticingOutputs: string[];
  focusPrompt: string;
  focusOutputs: string[];
  practicePrompt: string;
  practiceOutputs: string[];
  /** Per-chapter overrides, set once a chapter has been reviewed. */
  itemIds?: string[];
  grammarPatternIds?: string[];
  hints?: Partial<Record<"retrieval" | "comprehension" | "noticing" | "focus" | "practice", string>>;
  practiceTutorNote?: string;
};

const b1PassageMap: Record<string, B1PassageEntry> = {
  "b1-ch-2": {
    passageType: "email",
    passageMeta: { from: "Ahmed Hassan", to: "l.vanderberg@werk.nl", subject: "Werkschema volgende week" },
    passageText: "Dag Loes,\n\nIk wil je informeren over mijn schema voor volgende week. Maandag en dinsdag werk ik op kantoor, maar woensdag werk ik thuis vanwege een afspraak bij de tandarts. Donderdag en vrijdag ben ik er gewoon.\n\nAls je vragen hebt, hoor ik het graag.\n\nMet vriendelijke groet,\nAhmed",
    prompt: "Waarom werkt Ahmed woensdag thuis?",
    outputs: ["afspraak", "tandarts"],
    comprehensionPrompt: "Wat doet Ahmed op maandag en dinsdag?",
    comprehensionOutputs: ["op kantoor werken", "hij werkt op kantoor", "op kantoor"],
    productionPrompt: "Schrijf een korte e-mail aan een collega over je werkschema voor volgende week.",
    productionOutputs: ["op kantoor", "thuis", "werk ik", "vanwege", "omdat", "met vriendelijke groet"],
    productionHint: "Vermeld welke dagen je op kantoor bent en geef een reden voor eventuele afwezigheid.",
    transferPrompt: "Schrijf nu een bericht aan je manager over een dag dat je thuis wilt werken.",
    transferOutputs: ["thuis", "vanwege", "zou ik", "graag", "met vriendelijke groet", "dag"],
    transferHint: "Geef een duidelijke reden en gebruik een beleefde aanhef en afsluiting.",
    transferRequiredTerms: ["thuis", "vanwege", "met vriendelijke groet"],
    retrievalPrompt: "Je werkschema: schrijf één zin als 'Op [dag] werk ik [plaats].' of 'Op [dag] ben ik er niet.'",
    retrievalOutputs: ["werk ik", "ik werk", "ben ik"],
    noticingPrompt: "Lees de e-mail opnieuw. Welke afsluitingsformule gebruikt Ahmed, en wat maakt die formeel?",
    noticingOutputs: ["met vriendelijke groet"],
    focusPrompt: "Schrijf de twee locaties uit de e-mail: 'Op maandag werk ik ___ en op woensdag werk ik ___.' Gebruik de locaties die Ahmed noemt.",
    focusOutputs: ["op kantoor", "thuis", "kantoor", "thuis"],
    practicePrompt: "Vul in met vanwege of omdat: 'Woensdag werk ik thuis ___ ik naar de tandarts moet.'",
    practiceOutputs: ["omdat"],
    practiceTutorNote: "The blank needs omdat: it introduces a clause with its own verb (ik ... moet), which goes to the end. Vanwege takes a noun phrase (vanwege een afspraak).",
    itemIds: ["item-vanwege", "item-mvg", "item-omdat"],
    grammarPatternIds: ["gp-inversion", "gp-connectors"],
    hints: {
      retrieval: "Na 'Op maandag' komt eerst het werkwoord: Op maandag werk ik op kantoor.",
      comprehension: "Weet je nog wat Ahmed aan het begin van de week doet?",
      noticing: "Kijk naar het einde van de e-mail.",
      focus: "Waar werkt Ahmed op maandag, en waar op woensdag?",
      practice: "Vanwege + zelfstandig naamwoord (vanwege een afspraak). Omdat + bijzin, met het werkwoord achteraan (omdat ik naar de tandarts moet)."
    }
  },
  "b1-ch-3": {
    passageType: "sign",
    passageText: "GEMEENTEBALIE AMSTERDAM\n\nOpeningstijden:\nMaandag t/m vrijdag: 08:30 – 16:30\nZaterdag: 09:00 – 12:00\n\nHeeft u een afspraak? Meld u aan bij de balie.\nZonder afspraak: wachttijd gemiddeld 45 minuten.\n\nAdres: Nieuwezijds Voorburgwal 147",
    prompt: "Hoe lang moet je wachten zonder afspraak?",
    outputs: ["45 minuten", "gemiddeld 45"],
    comprehensionPrompt: "Is de gemeentebalie ook op zaterdag open? Van hoe laat tot hoe laat?",
    comprehensionOutputs: ["ja, van 9:00 tot 12:00", "van 9 tot 12", "9:00", "09:00", "12:00", "9 uur", "12 uur"],
    productionPrompt: "Beschrijf een probleem met je woning of buurt en leg uit welke hulp je nodig hebt van de gemeente.",
    productionOutputs: ["gemeente", "probleem", "woning", "balie", "hulp", "buurt"],
    productionHint: "Noem de plek, het probleem en welke dienst of balie je wilt bezoeken.",
    transferPrompt: "Schrijf een korte notitie met de openingstijden en het adres van een dienst die je wilt bezoeken.",
    transferOutputs: ["openingstijden", "adres", "balie", "meld u aan"],
    transferHint: "Gebruik het bordje als voorbeeld voor de opmaak.",
    transferRequiredTerms: ["openingstijden", "adres"],
    retrievalPrompt: "Wat is 'de balie'? Schrijf een korte omschrijving of een zin over waar je er een vindt.",
    retrievalOutputs: ["balie", "bij de balie"],
    retrievalPromptParts: [
      { label: "Short Dutch definition or example sentence", placeholder: "De balie is…" },
    ],
    noticingPrompt: "Kijk opnieuw naar het bordje. Met welke werkwoordsvorm geeft het bordje een instructie, en hoe zie je dat die formeel is?",
    noticingOutputs: ["meld u aan", "meld u", "gebiedende wijs", "imperatief"],
    focusPrompt: "Schrijf de formele aanspreekvorm: 'Heeft ___ een afspraak?' Gebruik het formele voornaamwoord.",
    focusOutputs: ["u", "heeft u"],
    practicePrompt: "Maak deze vraag formeel, zoals een medewerker aan de balie zou zeggen: 'Kun je je naam hier invullen?'",
    practiceOutputs: ["Kunt u uw naam hier invullen?", "kunt u uw naam", "kunt u"],
    practiceTutorNote: "Formal: kun je becomes kunt u (with u the verb takes -t), and je naam becomes uw naam. Both changes are needed. Wilt u uw naam hier invullen? is also correct.",
    grammarPatternIds: ["gp-u-register"]
  },
  "b1-ch-4": {
    passageType: "chat",
    passageText: "Patiënt: Goedemiddag. Ik moet mijn afspraak van donderdag verzetten. Kan dat?\nAssistente: Goedemiddag. Wanneer kunt u wel komen?\nPatiënt: Liefst volgende week maandag of dinsdag.\nAssistente: Maandag 14 november om 10.15 is nog vrij.\nPatiënt: Prima, dat is goed.\nAssistente: Genoteerd. Tot maandag!",
    prompt: "Wanneer is de nieuwe afspraak?",
    outputs: ["maandag", "14 november", "10.15"],
    comprehensionPrompt: "Op welke dagen kan de patiënt volgende week het liefst komen?",
    comprehensionOutputs: ["maandag of dinsdag", "maandag", "dinsdag"],
    productionPrompt: "Schrijf een kort bericht aan je huisarts om een afspraak te verzetten.",
    productionOutputs: ["afspraak", "verzetten", "voorkeur", "datum", "bericht", "huisarts"],
    productionHint: "Vermeld de oorspronkelijke afspraak en je voorkeur voor een nieuwe datum.",
    transferPrompt: "Schrijf nu een soortgelijk bericht om een afspraak bij de tandarts te annuleren.",
    transferOutputs: ["tandarts", "annuleren", "reden", "afspraak", "beleefde", "groet"],
    transferHint: "Gebruik een beleefde toon en geef een korte reden.",
    transferRequiredTerms: ["tandarts", "annuleren", "met vriendelijke groet"],
    retrievalPrompt: "Hoe vraag je in het Nederlands om een afspraak te verzetten? Begin met: 'Ik moet mijn afspraak...'",
    retrievalOutputs: ["verzetten", "ik moet mijn afspraak", "afspraak verzetten"],
    noticingPrompt: "Met welke korte vraag checkt de patiënt beleefd of zijn verzoek mogelijk is?",
    noticingOutputs: ["kan dat", "kan dat?"],
    focusPrompt: "Waar staat het tweede werkwoord? Vul in uit de tekst: 'Ik moet mijn afspraak van donderdag ___.'",
    focusOutputs: ["verzetten"],
    practicePrompt: "Vraag het beleefd, met kunnen: '___ u mijn afspraak van vrijdag ___?'",
    practiceOutputs: ["Kunt", "verzetten"],
    practiceTutorNote: "Formal question with a modal: Kunt u ... verzetten? The infinitive goes to the end. Kan u is heard in Belgium, but this course teaches kunt u.",
    hints: {
      focus: "Na moet staat het hele werkwoord aan het einde van de zin.",
      practice: "Bij 'u' hoort 'kunt'. Het hele werkwoord staat aan het einde."
    },
    grammarPatternIds: ["gp-u-register"]
  },
  "b1-ch-5": {
    passageType: "article",
    passageMeta: { title: "Reisadvies: Utrecht Centraal → Amsterdam Centraal" },
    passageText: "Vertrek: 09:14 (Intercity, geen overstap)\nAankomst: 09:47\n\nAlternatief met overstap in Hilversum: +12 minuten\n\nLet op: Check in bij het instappen en check uit bij het uitstappen met uw OV-chipkaart. Zonder geldig saldo rijdt u zwart.",
    prompt: "Wat moet je doen bij het instappen?",
    outputs: ["inchecken", "check in", "checken", "in checken"],
    comprehensionPrompt: "Hoelang duurt de directe reis en hoelang duurt het alternatief met overstap?",
    comprehensionOutputs: ["33 minuten", "33 min", "12 minuten langer", "45 minuten"],
    productionPrompt: "Leg een reisplan uit met minimaal één overstap. Beschrijf de route stap voor stap.",
    productionOutputs: ["overstap", "eerst", "daarna", "ten slotte", "vertrek", "aankomst"],
    productionHint: "Gebruik volgorde-taal zoals eerst, daarna en ten slotte.",
    transferPrompt: "Schrijf een kort reisadvies voor een vriend die voor het eerst de trein neemt in Nederland.",
    transferOutputs: ["inchecken", "uitchecken", "OV-chipkaart", "vergeet niet", "zwart rijden"],
    transferHint: "Vermeld inchecken en uitchecken en leg uit waarom dat belangrijk is.",
    transferRequiredTerms: ["inchecken", "uitchecken", "OV-chipkaart"],
    retrievalPrompt: "Wat betekent 'overstappen'? Schrijf een korte omschrijving: wanneer doe je het tijdens een reis?",
    retrievalOutputs: ["overstappen", "wisselen", "ander vervoer"],
    noticingPrompt: "Lees het reisadvies opnieuw. Met welke zinsstructuur beschrijft de tekst wat er gebeurt als je reist zonder geldig saldo?",
    noticingOutputs: ["zonder geldig saldo rijdt u zwart", "rijdt u zwart"],
    focusPrompt: "Vul in met woorden uit het reisadvies: 'Als je niet ___, rijd je ___.'",
    focusOutputs: ["incheckt", "zwart", "als je niet incheckt rijd je zwart"],
    practicePrompt: "Vul in: 'Je moet ___ bij het instappen en ___ bij het uitstappen.'",
    practiceOutputs: ["inchecken", "uitchecken"],
    grammarPatternIds: ["gp-inversion"]
  },
  "b1-ch-6": {
    passageType: "social_post",
    passageMeta: { author: "Fatima Ezzahra via LinkedIn" },
    passageText: "Na twee jaar studeren heb ik eindelijk mijn diploma gehaald! 🎓\n\nIk heb de opleiding Bedrijfskunde aan de Hogeschool Utrecht afgerond. Dit was niet altijd makkelijk naast mijn werk, maar het was het zeker waard.\n\nBedankt aan iedereen die me heeft geholpen!\n\n#lifelong-learning #diploma #trots",
    prompt: "Welke opleiding heeft Fatima afgerond?",
    outputs: ["Bedrijfskunde", "bedrijfskunde", "Bedrijfskunde aan de Hogeschool Utrecht"],
    comprehensionPrompt: "Wat maakte de opleiding moeilijk voor Fatima? Schrijf haar reden op.",
    comprehensionOutputs: ["naast mijn werk", "naast haar werk", "naast werk", "ze werkte ook"],
    productionPrompt: "Beschrijf een opleiding die je wilt volgen en leg uit waarom die belangrijk voor je is.",
    productionOutputs: ["opleiding", "wil", "omdat", "doel", "toekomst", "volgen"],
    productionHint: "Verbind de opleiding met een toekomstig doel.",
    transferPrompt: "Schrijf een korte LinkedIn-post over een opleiding of diploma dat je hebt gehaald.",
    transferOutputs: ["diploma", "afgerond", "bedankt", "trots", "opleiding"],
    transferHint: "Bedank iemand die je heeft geholpen en gebruik één hashtag.",
    transferRequiredTerms: ["diploma", "afgerond", "bedankt"],
    retrievalPrompt: "Wat is 'een opleiding'? Schrijf een korte omschrijving in je eigen woorden.",
    retrievalOutputs: ["opleiding", "studie", "cursus", "hogeschool"],
    noticingPrompt: "Welke tijduitdrukking beschrijft hoe lang Fatima gestudeerd heeft?",
    noticingOutputs: ["twee jaar", "na twee jaar"],
    focusPrompt: "Vul in zoals Fatima: 'Ik studeer naast mijn ___.'",
    focusOutputs: ["werk", "baan"],
    practicePrompt: "Vul in: 'Ik ___ vorig jaar mijn rijbewijs ___.' (halen)",
    practiceOutputs: ["heb", "gehaald"],
    grammarPatternIds: ["gp-hebben-perfect"]
  },
  "b1-ch-7": {
    passageType: "article",
    passageMeta: { title: "Hoe herken je nep-nieuws?" },
    passageText: "Controleer altijd de bron van een artikel. Betrouwbare media zijn transparant over hun redactie en financiering. Kijk of het bericht door meerdere bronnen wordt bevestigd.\n\nEen goede journalist noemt zijn bronnen bij naam. Twijfelt u? Gebruik een fact-checker zoals Nieuwscheckers.nl.",
    prompt: "Wat is het advies als je twijfelt aan een nieuwsbericht?",
    outputs: ["fact-checker", "een fact-checker gebruiken", "Nieuwscheckers.nl", "gebruik een fact-checker"],
    comprehensionPrompt: "Welke twee eigenschappen heeft een betrouwbare nieuwsbron volgens de tekst?",
    comprehensionOutputs: ["transparant", "transparant over redactie en financiering", "bronnen bij naam", "noemt bronnen bij naam"],
    productionPrompt: "Beoordeel of een nieuwsbron betrouwbaar lijkt en leg uit waarom.",
    productionOutputs: ["betrouwbaar", "omdat", "bron", "vind ik", "volgens mij", "reden"],
    productionHint: "Gebruik één opiniefrase en geef één reden.",
    transferPrompt: "Schrijf een kort advies aan een vriend over hoe je nep-nieuws herkent.",
    transferOutputs: ["controleer", "bron", "fact-checker", "meerdere bronnen", "stappen"],
    transferHint: "Noem minimaal twee concrete stappen uit het artikel.",
    transferRequiredTerms: ["controleer", "bron", "meerdere bronnen"],
    retrievalPrompt: "Wat is een 'bron' bij nieuws? Geef één voorbeeld van een betrouwbare bron.",
    retrievalOutputs: ["bron", "krant", "journalist", "nieuwssite"],
    noticingPrompt: "Lees het artikel opnieuw. Met welke werkwoordsvorm geeft de tekst adviezen? Zoek twee voorbeelden.",
    noticingOutputs: ["controleer", "kijk", "gebruik", "gebiedende wijs", "imperatief"],
    focusPrompt: "Gebruik het passief: 'Het bericht ___ door meerdere bronnen ___.' (worden/bevestigen)",
    focusOutputs: ["wordt", "bevestigd"],
    practicePrompt: "Maak meervoud: 'Een goede journalist noemt zijn bronnen bij naam.' → 'Goede journalisten ___ hun bronnen bij naam.'",
    practiceOutputs: ["noemen"],
    hints: { practice: "Bij een meervoud (journalisten) hoort de meervoudsvorm van het werkwoord: zonder -t, met -en." },
    grammarPatternIds: ["gp-passive"]
  },
  "b1-ch-8": {
    passageType: "email",
    passageMeta: { from: "Sara van Dam", to: "thomas.jansen@kantoor.nl", subject: "Even overleggen?" },
    passageText: "Dag Thomas,\n\nIk denk dat er een misverstand is over de vergadering van gisteren. Ik had begrepen dat jij de presentatie zou doen, maar het lijkt erop dat we dat anders hebben afgesproken.\n\nKunnen we even bellen om dit op te lossen?\n\nGroetjes,\nSara",
    prompt: "Wat wil Sara doen om het meningsverschil op te lossen?",
    outputs: ["bellen", "even bellen"],
    comprehensionPrompt: "Wat had Sara begrepen over wie de presentatie zou doen?",
    comprehensionOutputs: ["Thomas", "jij", "Thomas zou de presentatie doen", "dat Thomas de presentatie zou doen"],
    productionPrompt: "Beschrijf een klein meningsverschil op het werk of thuis en stel een oplossing voor.",
    productionOutputs: ["meningsverschil", "oplossing", "misverstand", "denk", "afgesproken", "stap"],
    productionHint: "Noem het meningsverschil en één concrete stap om het op te lossen.",
    transferPrompt: "Schrijf een kort berichtje aan een collega om een misverstand op te helderen.",
    transferOutputs: ["het lijkt erop dat", "ik had begrepen", "bellen", "oplossen", "dag", "vriendelijk"],
    transferHint: "Wees vriendelijk en stel een concrete actie voor.",
    transferRequiredTerms: ["het lijkt erop dat", "ik had begrepen", "bellen"],
    retrievalPrompt: "Een beleefde e-mail over een probleem: schrijf de aanhef en de eerste zin, met een verzachtende uitdrukking zoals 'ik denk dat' of 'het lijkt erop dat'.",
    retrievalOutputs: ["dag", "geachte", "ik denk dat", "ik had begrepen"],
    noticingPrompt: "Hoe formuleert Sara haar vermoeden zonder direct te beschuldigen? Schrijf de sleutelzin.",
    noticingOutputs: ["het lijkt erop dat", "ik had begrepen dat", "ik denk dat er een misverstand is"],
    focusPrompt: "Schrijf een diplomatische zin met 'ik had begrepen dat...'",
    focusOutputs: ["ik had begrepen dat"],
    practicePrompt: "Maak deze directe zin diplomatiek met 'het lijkt erop dat': 'Jij hebt de presentatie vergeten!'",
    practiceOutputs: ["het lijkt erop dat"],
    practiceTutorNote: "After 'het lijkt erop dat' the verbs go to the end: Het lijkt erop dat je de presentatie vergeten bent (or: hebt). Vergeten takes zijn or hebben; both are correct here.",
    grammarPatternIds: ["gp-register-opinion"],
    hints: { practice: "Begin met 'Het lijkt erop dat …'. Na 'dat' staan de werkwoorden achteraan." }
  },
  "b1-ch-9": {
    passageType: "social_post",
    passageMeta: { author: "Jeroen Mulder via Facebook" },
    passageText: "Ik vind dat de gemeente meer moet investeren in fietspaden. Volgens mij is fietsen de beste oplossing voor de files in de stad. Minder auto's = schonere lucht en minder stress.\n\nWat denken jullie? 👇\n\n[23 reacties · 45 likes]",
    prompt: "Wat vindt Jeroen de beste oplossing voor de files?",
    outputs: ["fietsen", "fietspaden"],
    comprehensionPrompt: "Welke twee voordelen noemt Jeroen van meer fietsen in de stad?",
    comprehensionOutputs: ["schonere lucht en minder stress", "schonere lucht", "minder stress"],
    productionPrompt: "Schrijf twee samenhangende opiniezinnen over een dagelijks onderwerp.",
    productionOutputs: ["ik vind", "volgens mij", "want", "omdat", "reden", "mening"],
    productionHint: "Formuleer de mening en onderbouw die met één reden.",
    transferPrompt: "Reageer op Jeroens post met jouw eigen mening over vervoer in de stad.",
    transferOutputs: ["vervoer", "ik vind", "volgens mij", "reden", "want", "stad"],
    transferHint: "Gebruik ik vind of volgens mij en geef een reden.",
    transferRequiredTerms: ["ik vind", "volgens mij", "want"],
    retrievalPrompt: "Noem drie manieren om in het Nederlands een mening te geven. Schrijf de drie frases.",
    retrievalOutputs: ["volgens mij", "ik vind dat", "naar mijn mening"],
    noticingPrompt: "Welke opiniefrase gebruikt Jeroen om zijn standpunt te introduceren?",
    noticingOutputs: ["ik vind dat", "volgens mij"],
    focusPrompt: "Schrijf één zin met 'volgens mij' en één met 'ik vind dat' over hetzelfde onderwerp.",
    focusOutputs: ["volgens mij", "ik vind dat"],
    practicePrompt: "Begin de zin met 'Ik vind dat': 'De stad moet meer bomen planten.'",
    practiceOutputs: ["Ik vind dat de stad meer bomen moet planten."],
    practiceTutorNote: "After 'ik vind dat' the verbs go to the end of the clause: Ik vind dat de stad meer bomen moet planten. 'Ik vind dat de stad moet meer bomen planten' has the wrong word order.",
    grammarPatternIds: ["gp-register-opinion", "gp-connectors"],
    hints: { practice: "Na 'dat' gaan de werkwoorden naar het einde van de zin." }
  },
  "b1-ch-10": {
    passageType: "email",
    passageMeta: { from: "Gemeente Utrecht – Burgerzaken", to: "b.yilmaz@email.nl", subject: "Verlenging verblijfsvergunning" },
    passageText: "Geachte mevrouw Yilmaz,\n\nUw verblijfsvergunning loopt af op 15 december 2025. U moet vóór die datum een verlenging aanvragen via de website van de IND of persoonlijk bij onze balie.\n\nNeem uw paspoort en BSN-nummer mee bij een bezoek aan de balie.\n\nMet vriendelijke groet,\nGemeente Utrecht",
    prompt: "Wat moet mevrouw Yilmaz meenemen naar de balie?",
    outputs: ["paspoort", "BSN", "BSN-nummer"],
    comprehensionPrompt: "Op welke twee manieren kan mevrouw Yilmaz een verlenging aanvragen?",
    comprehensionOutputs: ["via de website van de IND of persoonlijk bij de balie", "online of bij de balie", "website", "IND", "balie", "persoonlijk", "online"],
    productionPrompt: "Leg één reden uit waarom je contact zou opnemen met de gemeente.",
    productionOutputs: ["gemeente", "contact", "vergunning", "probleem", "reden", "balie"],
    productionHint: "Houd de toon praktisch en duidelijk.",
    transferPrompt: "Schrijf een korte reactie op de brief van de gemeente. Bevestig je bezoek en noem wat je meeneemt.",
    transferOutputs: ["geachte", "bevestig", "paspoort", "BSN", "met vriendelijke groet", "balie"],
    transferHint: "Gebruik een formele aanhef en afsluiting.",
    transferRequiredTerms: ["geachte", "bevestig", "met vriendelijke groet"],
    retrievalPrompt: "Noem één dienst die de gemeente levert (bijv. paspoort aanvragen, verblijfsvergunning verlengen of DigiD ophalen).",
    retrievalOutputs: ["gemeente", "paspoort", "vergunning", "verblijfsvergunning"],
    noticingPrompt: "Welke formele aanspreekvorm gebruikt de gemeente in de brief?",
    noticingOutputs: ["geachte", "u", "uw"],
    focusPrompt: "Gebruik 'u moet ... vóór ...' in een zin over een deadline.",
    focusOutputs: ["u moet", "vóór"],
    practicePrompt: "Maak een beleefde opdracht, zoals in de brief: 'U moet een recente pasfoto meenemen.' → '___ een recente pasfoto ___.'",
    practiceOutputs: ["Neem", "mee"],
    practiceTutorNote: "Imperative of the separable verb meenemen: Neem een recente pasfoto mee. 'Neemt u een recente pasfoto mee' is also correct.",
    grammarPatternIds: ["gp-u-register"],
    hints: { practice: "De gebiedende wijs is de stam: neem. 'Mee' staat achteraan." }
  },
  "b1-ch-11": {
    passageType: "article",
    passageMeta: { title: "Arbeidsovereenkomst – Uitreksel" },
    passageText: "Artikel 3 – Werktijden\nDe werknemer werkt 32 uur per week. De exacte werktijden worden in overleg bepaald.\n\nArtikel 4 – Salaris\nHet bruto maandsalaris bedraagt € 2.400,–. Salaris wordt maandelijks uitbetaald op de laatste werkdag van de maand.\n\nArtikel 5 – Vakantiedagen\nDe werknemer heeft recht op 24 vakantiedagen per jaar.",
    prompt: "Hoeveel vakantiedagen heeft de werknemer per jaar?",
    outputs: ["24", "24 vakantiedagen"],
    comprehensionPrompt: "Hoeveel uur per week werkt de werknemer en wanneer wordt het salaris uitbetaald?",
    comprehensionOutputs: ["32 uur per week, op de laatste werkdag van de maand", "32 uur", "32", "laatste werkdag", "maandelijks"],
    productionPrompt: "Stel één duidelijke vraag over een arbeidscontract of loonstrook.",
    productionOutputs: ["contract", "vraag", "salaris", "vakantiedagen", "arbeidscontract", "werktijden"],
    productionHint: "Noem het document en je specifieke vraag.",
    transferPrompt: "Schrijf een kort bericht aan HR met een vraag over je vakantiedagen of salaris.",
    transferOutputs: ["HR", "vraag", "vakantiedagen", "salaris", "Beste", "bericht"],
    transferHint: "Wees specifiek en beleefd.",
    transferRequiredTerms: ["vakantiedagen", "salaris", "vraag"],
    retrievalPrompt: "Noem twee soorten informatie die in een arbeidscontract staan (bijv. werkuren, salaris of vakantiedagen).",
    retrievalOutputs: ["werktijden", "salaris", "vakantiedagen", "uren"],
    noticingPrompt: "Met welke werkwoorden legt het contract het salaris en het recht op vakantie vast? Schrijf de twee werkwoordsgroepen op.",
    noticingOutputs: ["bedraagt", "heeft recht op", "heeft recht"],
    focusPrompt: "Gebruik 'bedragen' zoals het contract: 'De huur ___ € 950 per maand.'",
    focusOutputs: ["bedraagt"],
    practicePrompt: "Vul in: 'Ik ___ recht op 24 vakantiedagen per jaar.' (hebben)",
    practiceOutputs: ["heb"],
    grammarPatternIds: ["gp-fixed-preposition"],
    hints: { focus: "Bij 'de huur' (enkelvoud) hoort 'bedraagt'.", practice: "Recht hebben op: bij 'ik' hoort 'heb'." }
  },
  "b1-ch-12": {
    passageType: "article",
    passageMeta: { title: "De grachtengordel: UNESCO-werelderfgoed" },
    passageText: "De grachtengordel van Amsterdam is in 2010 opgenomen op de UNESCO-lijst van werelderfgoed. De grachten zijn gebouwd in de 17e eeuw, tijdens de Gouden Eeuw van Nederland.\n\nHet erfgoed omvat meer dan 1.500 historische gebouwen. Elk jaar bezoeken miljoenen toeristen de beroemde grachten. De stad werkt hard om dit erfgoed te bewaren voor toekomstige generaties.",
    prompt: "Wanneer is de grachtengordel opgenomen op de UNESCO-lijst?",
    outputs: ["2010", "in 2010"],
    comprehensionPrompt: "In welke eeuw zijn de grachten gebouwd en hoe heet die periode in de Nederlandse geschiedenis?",
    comprehensionOutputs: ["17e eeuw", "Gouden Eeuw", "zeventiende eeuw"],
    productionPrompt: "Schrijf een korte notitie over een plek met cultureel erfgoed die je kent.",
    productionOutputs: ["erfgoed", "gebouwd", "bijzonder", "plek", "cultureel", "geschiedenis"],
    productionHint: "Voeg één beschrijvend detail toe.",
    transferPrompt: "Beschrijf een toeristische attractie in Nederland of België aan een vriend die voor het eerst komt.",
    transferOutputs: ["toerist", "gebouwd", "bijzonder", "attractie", "nederland", "belgie"],
    transferHint: "Vermeld wanneer het gebouwd is en waarom het bijzonder is.",
    transferRequiredTerms: ["gebouwd", "bijzonder"],
    retrievalPrompt: "Wat is 'erfgoed'? Geef één voorbeeld van cultureel erfgoed in Nederland of België.",
    retrievalOutputs: ["erfgoed", "grachtengordel", "windmolens", "rijksmuseum"],
    noticingPrompt: "Lees de tekst opnieuw. Met welke werkwoordsvorm (het passief) beschrijft de tekst wat er met de grachtengordel is gebeurd? Zoek twee voorbeelden.",
    noticingOutputs: ["is opgenomen", "opgenomen", "zijn gebouwd", "gebouwd"],
    focusPrompt: "De tekst zegt: 'De grachten zijn gebouwd in de 17e eeuw.' Zet het passief in de verleden tijd: 'De grachten ___ in de 17e eeuw gebouwd.'",
    focusOutputs: ["werden"],
    practicePrompt: "Vul in, passief in de verleden tijd: 'Het Rijksmuseum ___ in 1885 ___.' (openen)",
    practiceOutputs: ["werd", "geopend"],
    practiceTutorNote: "Past passive: Het Rijksmuseum werd in 1885 geopend (singular werd). 'Is in 1885 geopend' is the perfect passive: correct Dutch, but not the form this step asks for.",
    grammarPatternIds: ["gp-passive"],
    hints: { focus: "Verleden tijd van worden: werd (enkelvoud), werden (meervoud).", practice: "Eén museum: werd. Daarna het voltooid deelwoord van openen." }
  },
  "b1-ch-13": {
    passageType: "sign",
    passageText: "BUURTPETITIE – OVERVECHT\nMaak Overvecht duurzamer!\n\nWij vragen de gemeente om:\n• Meer zonnepanelen op openbare gebouwen\n• Betere fietsinfrastructuur\n• Meer groen in de wijk\n\nEen duurzame wijk is beter voor iedereen.\n\n[287 handtekeningen – teken mee!]",
    prompt: "Wat vragen de bewoners aan de gemeente? Noem één ding.",
    outputs: ["zonnepanelen", "fietsinfrastructuur", "groen"],
    comprehensionPrompt: "Hoeveel handtekeningen zijn er al voor de petitie? En wat vraagt de petitie van jou?",
    comprehensionOutputs: ["287 handtekeningen, en ik moet meetekenen", "287, teken mee", "287", "287 handtekeningen", "teken mee"],
    productionPrompt: "Geef één duurzaam idee voor je buurt en leg uit waarom het zou helpen.",
    productionOutputs: ["duurzaam", "idee", "buurt", "voordeel", "milieu", "helpt"],
    productionHint: "Noem het idee en één concreet voordeel.",
    transferPrompt: "Schrijf een korte reactie op de buurtpetitie. Steun je het initiatief? Waarom wel of niet?",
    transferOutputs: ["ik vind", "steun", "initiatief", "reden", "want", "duurzaamheid"],
    transferHint: "Gebruik ik vind of volgens mij en geef een reden.",
    transferRequiredTerms: ["ik vind", "want", "duurzaam"],
    retrievalPrompt: "Wat betekent 'duurzaam'? Geef een voorbeeld van iets duurzaams dat je kent.",
    retrievalOutputs: ["duurzaam", "zonnepanelen", "fietsen", "hernieuwbaar"],
    noticingPrompt: "Kijk opnieuw naar de petitie. Met welke woorden beginnen de bewoners hun verzoek aan de gemeente?",
    noticingOutputs: ["wij vragen de gemeente om", "wij vragen de gemeente", "wij vragen"],
    focusPrompt: "Gebruik de vergrotende trap met 'dan': schrijf een vergelijkende zin over duurzaamheid (bijv. '... is duurzamer dan ...').",
    focusOutputs: ["duurzamer", "dan", "duurzamer dan"],
    practicePrompt: "Vul in met duurzaam, in de juiste vorm: 'Overvecht wordt een ___ wijk en het centrum een ___ gebied.'",
    practiceOutputs: ["duurzame", "duurzaam"],
    practiceTutorNote: "De wijk (de-word) after een: duurzame. Het gebied (het-word) after een: duurzaam, no -e. Answer: een duurzame wijk, een duurzaam gebied.",
    grammarPatternIds: ["gp-adjective-endings"],
    hints: { practice: "Wijk is een de-woord, gebied een het-woord. Na 'een' + het-woord krijgt het bijvoeglijk naamwoord geen -e." }
  },
  "b1-ch-14": {
    passageType: "article",
    passageMeta: { title: "Oefening: Schrijf een samenvatting" },
    passageText: "Situatie: Uw buurvrouw maakt elke avond na 22.00 uur veel lawaai. U heeft al twee keer aangebeld, maar er is niets veranderd.\n\nUw mening: U vindt dit niet respectvol naar andere bewoners.\n\nActie: U wilt een brief schrijven aan de verhuurder.",
    prompt: "Wat is het probleem in deze situatie? Beschrijf het kort.",
    outputs: ["lawaai", "veel lawaai", "geluidsoverlast", "de buurvrouw maakt lawaai"],
    comprehensionPrompt: "Hoe vaak heeft de bewoner al geprobeerd het probleem direct op te lossen?",
    comprehensionOutputs: ["twee keer", "twee maal", "al twee keer", "2 keer"],
    productionPrompt: "Schrijf een korte samenvatting van het probleem, jouw mening en een voorgestelde actie.",
    productionOutputs: ["probleem", "mening", "actie", "samenvatting", "lawaai", "oplossing"],
    productionHint: "Combineer informatie, mening en actie in 3-4 zinnen.",
    transferPrompt: "Schrijf nu de brief aan de verhuurder over deze situatie.",
    transferOutputs: ["geachte", "verhuurder", "probleem", "lawaai", "vriendelijke groet", "actie"],
    transferHint: "Gebruik een formele aanhef, beschrijf het probleem en vraag om actie.",
    transferRequiredTerms: ["geachte", "lawaai", "met vriendelijke groet"],
    retrievalPrompt: "Schrijf één zin om een probleem te melden. Begin met 'Er is een probleem...'",
    retrievalOutputs: ["er is een probleem", "er is sprake van", "probleem"],
    noticingPrompt: "Kijk opnieuw naar de tekst. Met welke woorden markeert de tekst de drie delen — het probleem, de mening en de actie?",
    noticingOutputs: ["situatie", "mening", "actie"],
    focusPrompt: "Gebruik 'bovendien' of 'daarom' om twee zinnen te verbinden. Schrijf een voorbeeld.",
    focusOutputs: ["bovendien", "daarom"],
    practicePrompt: "Schrijf één zin met 'ik vind dit niet acceptabel omdat...' (maak de zin af)",
    practiceOutputs: ["ik vind dit niet acceptabel omdat", "niet acceptabel"],
    practiceTutorNote: "After omdat the verb goes to the end: ... omdat ik niet kan slapen. 'omdat ik kan niet slapen' has the wrong word order.",
    grammarPatternIds: ["gp-connectors", "gp-inversion"],
    hints: { focus: "Na 'daarom' en 'bovendien' komt eerst het werkwoord: Daarom schrijf ik een brief.", practice: "Na 'omdat' staat het werkwoord aan het einde." }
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

// An A1/A2 anchor per chapter, taken from the chapter's own text (validator rule b1_isolated_vocabulary).
const b1ChapterAnchors: Record<string, string> = {
  "b1-ch-3": "item-heeft-u-afspraak",
  "b1-ch-4": "item-kan-dat",
  "b1-ch-5": "item-uitstappen",
  "b1-ch-6": "item-diploma-gehaald",
  "b1-ch-7": "item-artikel",
  "b1-ch-8": "item-even-bellen",
  "b1-ch-9": "item-wat-denken-jullie",
  "b1-ch-10": "item-paspoort",
  "b1-ch-11": "item-per-week",
  "b1-ch-12": "item-elk-jaar",
  "b1-ch-13": "item-beter-voor-iedereen",
  "b1-ch-14": "item-elke-avond",
};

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
    itemIds: passage.itemIds ?? [itemId, ...(b1ChapterAnchors[sectionId] ? [b1ChapterAnchors[sectionId]] : [])],
    // Only tag grammar a chapter actually practises: the grader enforces it.
    grammarPatternIds: passage.grammarPatternIds ?? [],
    stretchPreview: true,
    prompts: {
      retrieval: { prompt: passage.retrievalPrompt, outputs: passage.retrievalOutputs, hint: passage.hints?.retrieval ?? "Denk aan wat je al kunt zeggen over dit onderwerp.", promptParts: passage.retrievalPromptParts },
      input: {
        prompt: passage.prompt,
        outputs: passage.outputs,
        passageType: passage.passageType,
        passageText: passage.passageText,
        passageMeta: passage.passageMeta
      },
      comprehension_task: {
        prompt: passage.comprehensionPrompt,
        outputs: passage.comprehensionOutputs,
        hint: passage.hints?.comprehension ?? "Denk terug aan de details uit de tekst — wat weet je nog?"
      },
      noticing: { prompt: passage.noticingPrompt, outputs: passage.noticingOutputs, hint: passage.hints?.noticing ?? "Lees de tekst nog eens: het antwoord staat erin." },
      focus_on_form: {
        prompt: passage.focusPrompt,
        outputs: passage.focusOutputs,
        hint: passage.hints?.focus ?? "Kijk hoe de tekst deze woorden gebruikt."
      },
      controlled_practice: {
        prompt: passage.practicePrompt,
        outputs: passage.practiceOutputs,
        hint: passage.hints?.practice ?? "Lees de opdracht goed: welke vorm vraagt deze zin?",
        tutorNote: passage.practiceTutorNote
      },
      production: { prompt: passage.productionPrompt, outputs: passage.productionOutputs, hint: passage.productionHint },
      transfer: { prompt: passage.transferPrompt, outputs: passage.transferOutputs, hint: passage.transferHint, requiredTerms: passage.transferRequiredTerms ?? [] },
      reflection: {
        prompt: "Schrijf één zin: wat heb je vandaag geleerd en wat wil je nog oefenen?",
        outputs: [""]
      }
    }
  };
});

const pronunciationTestLesson: LessonSeed = {
  id: "lesson-pronunciation-sounds",
  sectionId: "a1-10-39",
  title: "Dutch sounds: g, ij, and ui",
  cefrBand: "A1 Review",
  chapterLabel: "Pronunciation practice",
  targetSkills: ["speaking"],
  prerequisiteTags: ["greeting"],
  itemIds: ["item-goedemorgen", "item-ik-woon"],
  grammarPatternIds: [],
  stretchPreview: false,
  prompts: {
    retrieval: {
      prompt: "Recall a time-of-day greeting in Dutch (e.g. goedemorgen or goedemiddag) and combine it with 'Hoe gaat het?'",
      outputs: ["goedemorgen", "goedemiddag", "hoe gaat het"],
      hint: "Begin with a time-of-day greeting."
    },
    input: {
      prompt: "Read the conversation. Which words contain the repeated Dutch 'g' sound?",
      passageType: "chat",
      passageText: "Thomas: Goedemorgen! Hoe gaat het met u?\nFatima: Goedemorgen! Met mij gaat het heel goed, dank u.",
      outputs: ["goedemorgen", "gaat", "goed"],
    },
    comprehension_task: {
      prompt: "How does Fatima say she is doing? Write her exact words.",
      outputs: ["heel goed", "met mij gaat het heel goed"],
      hint: "Think about how Fatima responded to the greeting question.",
    },
    noticing: {
      prompt: "Listen to the sound, then tap every word from the dialogue that contains it.",
      outputs: ["goedemorgen", "gaat", "goed"],
      hint: "The Dutch 'g' is a voiced fricative — a soft gargling sound at the back of the throat. It can hide inside a word too.",
      tapSoundMatch: {
        soundCuePhonemeIpa: "ɣ",
        soundCueLabel: "g",
        displayTokens: ["goedemorgen", "hoe", "gaat", "het", "met", "u", "mij", "heel", "goed", "dank"],
        correctTokens: ["goedemorgen", "gaat", "goed"],
      },
    },
    focus_on_form: {
      prompt: "Play each sound on the left and pair it with the word on the right that shares the same diphthong.",
      outputs: ["huis", "mijn", "nieuw"],
      hint: "Listen for the shape of the vowel, not the surrounding consonants.",
      matching: {
        subtype: "written_to_audio",
        pairs: [
          { leftText: "muis", rightText: "huis" },
          { leftText: "pijn", rightText: "mijn" },
          { leftText: "ieuw", leftPhonemeIpa: "iʋ", rightText: "nieuw" },
        ],
      },
    },
    controlled_practice: {
      prompt: "Listen carefully and type exactly what you hear.",
      outputs: ["Mijn nieuwe huis is heel mooi."],
      hint: "Pay close attention to the diphthongs: ij, ui, ieuw.",
      transcript: "Mijn nieuwe huis is heel mooi.",
    },
    production: {
      prompt: "Say this sentence aloud and record your answer: 'Goedemorgen! Hoe gaat het met u?' Focus on the Dutch 'g' sound.",
      outputs: ["goedemorgen", "hoe gaat het", "met u"],
      hint: "The 'g' is not an English 'g' — it is voiced and fricative, like a soft gargle.",
      pronunciationRef: "Goedemorgen Hoe gaat het met u",
    },
    transfer: {
      prompt: "Create your own sentence using at least one word with the Dutch 'g' sound and one word with 'ij' or 'ui'. Say it aloud and record — use your own words, not the sentences above.",
      outputs: ["mijn", "huis", "goedemorgen", "nieuw"],
      hint: "No script this time. Try describing something about yourself or your day using these sounds.",
      pronunciationRef: "Mijn nieuwe huis is heel mooi",
      requiredTerms: ["mijn", "huis"],
    },
    reflection: {
      prompt: "Which Dutch sound was hardest: the 'g', the 'ij', or the 'ui'? Write one sentence.",
      outputs: [""],
    },
  },
};

const lessonSeed: LessonSeed[] = [...chapterSeed, ...generatedB1Lessons, pronunciationTestLesson];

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
    overview: "This end-of-chapter task brings the chapter together: you read a full self-introduction, respond to it, and then present yourself.",
    revises: ["Background and current life (opgegroeid, woon, werk als)", "Plans and dreams (van plan om te, mijn droom is om te)"],
    practices: ["Reading a complete personal profile", "Replying to someone with real questions", "Writing a structured 5–6 sentence introduction"],
    introduces: ["Dol op zijn and oorspronkelijk uit as natural self-description chunks", "Structuring a text: origins → work/study → hobbies → dream"],
    connection: "It combines every lesson in this chapter in one realistic task.",
    preparesFor: "This prepares you for introducing yourself at work, in a class or in an interview.",
    languageNote: "Instructions are in Dutch, as in the real tasks this chapter prepares you for. The support terms explain the task words.",
    supportTerms: [
      { term: "herkomst", meaning: "origin" },
      { term: "reactie", meaning: "reply" },
      { term: "introductie", meaning: "introduction" }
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

const standardExerciseIds = (id: string) => [
  `${id}-retrieval`, `${id}-input`, `${id}-comprehension_task`,
  `${id}-noticing`, `${id}-focus_on_form`, `${id}-controlled_practice`,
  `${id}-production`, `${id}-feedback`, `${id}-transfer`, `${id}-reflection`,
];

// Lessons that have a conversation exercise appended. The convention is
// conv-{lessonId minus "lesson-" prefix}, except for the exceptions map below.
export const CONV_ID_EXCEPTIONS: Record<string, string> = {
  "lesson-pronunciation-sounds": "conv-pronunciation-neighbour",
};
export const LESSONS_WITH_CONVERSATION = [
  "lesson-intro-greetings",
  "lesson-a1-home",
  "lesson-a1-routines",
  "lesson-a2-perfect",
  "lesson-a1-family",
  "lesson-a1-home-description",
  "lesson-a1-modals",
  "lesson-a1-word-order",
  "lesson-a2-hebben",
  "lesson-a2-conditional",
  "lesson-a2-mediation",
  "lesson-bridge-connectors",
  "lesson-bridge-register",
  "lesson-bridge-opinion",
  "lesson-b1-identity",
  "lesson-b1-professional",
  "lesson-b1-origins",
  "lesson-b1-future",
  "lesson-b1-mediation",
  "lesson-b1-ipa",
  "lesson-pronunciation-sounds",
];
export function lessonConvId(lessonId: string): string {
  return CONV_ID_EXCEPTIONS[lessonId] ?? `conv-${lessonId.replace(/^lesson-/, "")}`;
}
const customLessonExerciseOverrides: Record<string, string[]> = Object.fromEntries(
  LESSONS_WITH_CONVERSATION.map((id) => [
    id,
    [
      ...standardExerciseIds(id).slice(0, -1), // all standard steps except reflection
      lessonConvId(id),                         // conversation before reflection
      `${id}-reflection`,                       // reflection is the true final step
    ],
  ])
);

export const lessons: Lesson[] = lessonSeed.map((lesson) => ({
  id: lesson.id,
  sectionId: lesson.sectionId,
  title: lesson.title,
  cefrBand: lesson.cefrBand,
  lessonGenre: lesson.lessonGenre ?? "standard",
  unitIntro: authoredLessonIntros[lesson.id],
  targetSkills: [...lesson.targetSkills],
  prerequisiteTags: [...lesson.prerequisiteTags],
  published: true,
  chapterLabel: lesson.chapterLabel,
  itemIds: [...lesson.itemIds],
  grammarPatternIds: [...lesson.grammarPatternIds],
  exerciseIds: customLessonExerciseOverrides[lesson.id] ?? [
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
  stretchPreview: lesson.stretchPreview,
  contentVersion: 1 as const,
  languageId: 'nl' as const,
}));

const _exercisesRaw = lessonSeed.flatMap((lesson) => [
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
    hint: lesson.prompts.retrieval.hint,
    promptParts: lesson.prompts.retrieval.promptParts,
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
    interactionMode: lesson.prompts.noticing.tapSoundMatch ? "tap_sound_match" : "read_write",
    prompt: lesson.prompts.noticing.prompt,
    expectedOutputs: lesson.prompts.noticing.tapSoundMatch
      ? [...lesson.prompts.noticing.tapSoundMatch.correctTokens]
      : [...lesson.prompts.noticing.outputs],
    allowedVariants: lesson.prompts.noticing.tapSoundMatch
      ? [...lesson.prompts.noticing.tapSoundMatch.correctTokens]
      : [...lesson.prompts.noticing.outputs],
    scoringMode: lesson.prompts.noticing.tapSoundMatch ? "exact" : "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.noticing.hint,
    soundCueWord: lesson.prompts.noticing.tapSoundMatch?.soundCueWord,
    soundCuePhonemeIpa: lesson.prompts.noticing.tapSoundMatch?.soundCuePhonemeIpa,
    soundCueLabel: lesson.prompts.noticing.tapSoundMatch?.soundCueLabel,
    displayTokens: lesson.prompts.noticing.tapSoundMatch
      ? [...lesson.prompts.noticing.tapSoundMatch.displayTokens]
      : undefined,
    correctTokens: lesson.prompts.noticing.tapSoundMatch
      ? [...lesson.prompts.noticing.tapSoundMatch.correctTokens]
      : undefined,
  },
  {
    id: `${lesson.id}-focus_on_form`,
    lessonId: lesson.id,
    stepType: "focus_on_form",
    interactionMode: lesson.prompts.focus_on_form.matching ? "matching" : "read_write",
    prompt: lesson.prompts.focus_on_form.prompt,
    expectedOutputs: lesson.prompts.focus_on_form.matching
      ? lesson.prompts.focus_on_form.matching.pairs.map((p) => `${p.leftText}>${p.rightText}`)
      : [...lesson.prompts.focus_on_form.outputs],
    allowedVariants: lesson.prompts.focus_on_form.matching
      ? lesson.prompts.focus_on_form.matching.pairs.map((p) => `${p.leftText}>${p.rightText}`)
      : [...lesson.prompts.focus_on_form.outputs],
    scoringMode: lesson.prompts.focus_on_form.matching ? "exact" : "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.focus_on_form.hint,
    matchingSubtype: lesson.prompts.focus_on_form.matching?.subtype,
    matchingPairs: lesson.prompts.focus_on_form.matching
      ? lesson.prompts.focus_on_form.matching.pairs.map((p) => ({ ...p }))
      : undefined,
  },
  {
    id: `${lesson.id}-controlled_practice`,
    lessonId: lesson.id,
    stepType: "controlled_practice",
    interactionMode: lesson.prompts.controlled_practice.transcript ? "listen_type" : "read_write",
    prompt: lesson.prompts.controlled_practice.prompt,
    expectedOutputs: [...lesson.prompts.controlled_practice.outputs],
    allowedVariants: [...lesson.prompts.controlled_practice.outputs],
    scoringMode: "variant",
    targetItemIds: [...lesson.itemIds],
    hint: lesson.prompts.controlled_practice.hint,
    tutorNote: lesson.prompts.controlled_practice.tutorNote,
    transcript: lesson.prompts.controlled_practice.transcript,
    ttsText: lesson.prompts.controlled_practice.transcript,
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
    hint: lesson.prompts.production.hint,
    pronunciationRef: lesson.prompts.production.pronunciationRef,
  },
  {
    id: `${lesson.id}-feedback`,
    lessonId: lesson.id,
    stepType: "feedback",
    interactionMode: "read_write",
    prompt: "Herzie je vorige antwoord met behulp van de hint voordat je doorgaat.",
    expectedOutputs: ["revised"],
    allowedVariants: ["revised"],
    scoringMode: "rubric",
    targetItemIds: [...lesson.itemIds],
    explanation: "Thanks for revising your answer."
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
    hint: lesson.prompts.transfer.hint,
    pronunciationRef: lesson.prompts.transfer.pronunciationRef,
    requiredTerms: lesson.prompts.transfer.requiredTerms ?? [],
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
export const exercises: Exercise[] = (_exercisesRaw as Exercise[]).map(e => ({
  ...e,
  // Narrow the lesson-wide itemIds to the item(s) this step actually exercises, so
  // the recall label and the SRS update reflect what was tested (not the whole lesson).
  // See deriveTargetItemIds in lib/types.ts for the why.
  targetItemIds: deriveTargetItemIds(e.targetItemIds, languageItems, [e.prompt, ...(e.expectedOutputs ?? [])]),
  ...(gapAnswers[e.id] ? { gapAnswers: gapAnswers[e.id] } : {}),
  contentVersion: 1 as const,
  languageId: 'nl' as const,
}));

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

const conversationExercises: Exercise[] = [
  {
    id: "conv-greetings-station",
    lessonId: "lesson-conversation-greetings",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Chat with a Dutch person at the train station. Greet them and say where you are going.",
    expectedOutputs: ["goedemorgen", "ik ga naar", "naar"],
    allowedVariants: ["goedemorgen", "goedemiddag", "hallo", "ga naar"],
    scoringMode: "rubric",
    targetItemIds: ["item-goedemorgen", "item-ik-woon"],
    hint: "Greet them, say where you are going, and ask a question back.",
    requiredTerms: ["ik ga naar"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a warm greeting and ask where the learner is going, e.g. 'Hé, goedemiddag! Waar ga jij naartoe?' or 'Hallo! Ga jij ook naar Utrecht?'",
      scenario: "You are a friendly Dutch commuter at Amsterdam Centraal station. You have a large suitcase. Ask the learner where they are going and make small talk about train travel.",
      suggestedResponses: [
        "Greet them and say where you are going, e.g. 'Goedemorgen! Ik ga naar Utrecht.'",
        "Respond to their question and ask something back, e.g. 'Ja, ik woon in Utrecht. Hoe lang duurt de reis?'",
      ],
      targetGrammarNote: "Learner should use present tense correctly and produce at least one complete sentence with correct word order.",
    },
  },
  {
    id: "conv-introduce-colleague",
    lessonId: "lesson-conversation-greetings",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Introduce yourself to a new Dutch colleague at work. Use formal 'u' where appropriate.",
    expectedOutputs: ["ik heet", "ik werk", "aangenaam"],
    allowedVariants: ["ik heet", "mijn naam is", "ik werk als", "aangenaam"],
    scoringMode: "rubric",
    targetItemIds: ["item-werkzaam", "item-ik-woon"],
    hint: "Say your name, what you do, and where you are from.",
    requiredTerms: ["ik heet"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a professional welcome greeting, e.g. 'Welkom bij het team! Ik ben [your name]. En jij?' or 'Goedemorgen! Fijn dat je er bent. Hoe heet je?'",
      scenario: "You are a Dutch colleague welcoming a new team member on their first day at an office in Rotterdam. Be warm but professional. Use a mix of formal and informal register.",
      suggestedResponses: [
        "Introduce yourself: name, role, and where you are from. E.g. 'Goedemorgen, ik heet [name]. Ik kom uit Engeland en ik werk als...'",
        "Ask them a question about their background or role.",
      ],
      targetGrammarNote: "Learner should introduce themselves using 'ik heet' or 'mijn naam is', state their role, and produce at least one follow-up sentence.",
    },
  },
];

const bridgeConversationExercises: Exercise[] = [
  {
    id: "conv-bridge-connectors",
    lessonId: "lesson-bridge-connectors",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Leg aan een vriend uit waarom jij wel of niet fietst naar je werk of school. Gebruik minstens twee verbindingswoorden.",
    expectedOutputs: ["omdat", "maar", "want", "hoewel", "dus"],
    allowedVariants: ["omdat", "maar", "want", "hoewel", "dus", "toch"],
    scoringMode: "rubric",
    targetItemIds: ["item-omdat", "item-hoewel"],
    hint: "Gebruik een redengevend en een tegenstellend verbindingswoord.",
    requiredTerms: ["omdat", "maar"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open casually with a question about the learner's commute, e.g. 'Hé, kom jij ook met de fiets?' or 'Hallo! Hoe kom jij eigenlijk naar je werk?'",
      scenario: "You are a curious Dutch colleague chatting over lunch. You cycle everywhere yourself but are genuinely interested in how the learner gets to work. Ask follow-up questions about their reasons and habits. Use natural, informal Dutch.",
      suggestedResponses: [
        "Explain how you get to work and give a reason, e.g. 'Ik fiets elke dag omdat het goedkoop is, maar in de winter neem ik de bus.'",
        "Respond to their question and add a contrast or consequence, e.g. 'Ja, het is soms koud, maar toch is het gezonder dan de auto.'",
      ],
      targetGrammarNote: "Learner should use at least one subordinating connector (omdat or hoewel) with correct verb-final order, and at least one coordinating connector (maar, want, or dus).",
    },
  },
  {
    id: "conv-bridge-register",
    lessonId: "lesson-bridge-register",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je belt een gemeente voor informatie. Begin formeel met 'u', dan belt een vriend — schakel over naar informeel. Twee korte gesprekjes.",
    expectedOutputs: ["u", "zou u", "kunt u", "hoi", "kun je", "hey"],
    allowedVariants: ["u", "zou u", "kunt u", "geachte", "hoi", "kun je", "hey", "hé"],
    scoringMode: "rubric",
    targetItemIds: ["item-afspraak"],
    hint: "Eerste twee beurten: formeel met de gemeente (u, zou u). Daarna schakelt de tutor over naar een vriend — gebruik 'kun je' / 'jij'.",
    requiredTerms: ["u", "kun je"],
    conversationConfig: {
      turns: 4,
      openingInstruction: "Open formally as the gemeente employee, e.g. 'Goedemiddag, gemeente Utrecht, waarmee kan ik u helpen?' or 'Goedemorgen, u spreekt met de gemeente. Wat kan ik voor u doen?'",
      scenario: "Two halves, two turns each. FIRST HALF (turns 1–2): You are a municipal employee (gemeenteambtenaar) answering the phone professionally. The learner is calling to ask about opening hours or to book an appointment. Stay strictly formal (use u, formele groet). SECOND HALF (turns 3–4): On turn 3, explicitly announce the switch — e.g. 'Even iets anders: nu als vriend...' — and become a casual friend texting about the weekend. Stay strictly informal (use jij/je, hé/hoi). Do not switch register early; give the learner a clean formal half and a clean informal half.",
      suggestedResponses: [
        "Formal half: ask politely, e.g. 'Goedemiddag, zou u mij kunnen helpen? Ik wil graag een afspraak maken.'",
        "Informal half: switch register, e.g. 'Hé, kun jij zaterdag? Zullen we naar de markt?'",
      ],
      targetGrammarNote: "Learner should produce at least one clear formal utterance with u in the first half and one informal utterance with jij/je (ideally 'kun je') in the second half. The register distinction must be deliberate. With 4 turns the learner has room to recover if they miss the switch on the first informal turn.",
    },
  },
  {
    id: "conv-bridge-opinion",
    lessonId: "lesson-bridge-opinion",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Geef jouw mening over één onderwerp (winkeltijden, fietsen, openbaar vervoer). Gebruik een opiniefrase en een reden.",
    expectedOutputs: ["ik vind", "volgens mij", "naar mijn mening", "ik denk dat", "want", "omdat"],
    allowedVariants: ["ik vind", "ik vind dat", "volgens mij", "naar mijn mening", "ik denk dat", "want", "omdat"],
    scoringMode: "rubric",
    targetItemIds: ["item-volgens-mij"],
    hint: "Opiniefrase + claim + reden. Luister naar de reactie en reageer erop.",
    requiredTerms: ["want", "omdat"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open warmly as the podcast host with a single topic question, e.g. 'Welkom! Fijn dat je er bent. Wat vind jij van de winkeltijden hier?' or 'Hallo! Interessant onderwerp vandaag — heb je een mening over fietsen in de stad?'",
      scenario: "You are a Dutch podcast host recording a brief listener segment. You're friendly and conversational. Ask the learner for their opinion on a daily-life topic (shopping hours, cycling, or public transport) and then push back gently with an opposing view to see if they can defend their position.",
      suggestedResponses: [
        "Give your opinion with a reason, e.g. 'Ik vind dat winkels langer open moeten zijn, want ik werk tot 18:00.'",
        "Respond to their counter-argument, e.g. 'Dat snap ik, maar naar mijn mening is het ook goed voor de middenstand.'",
      ],
      targetGrammarNote: "Learner should use at least one named opinion phrase (ik vind dat / volgens mij / naar mijn mening) and support the claim with want or omdat. Verb order after ik vind dat should be verb-final.",
    },
  },
];

const b1Ch1ConversationExercises: Exercise[] = [
  {
    id: "conv-b1-professional",
    lessonId: "lesson-b1-professional",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Stel jezelf voor aan een mogelijke werkgever: beroep, ervaring, en één ambitie. Gebruik 'werkzaam als' en het perfectum.",
    expectedOutputs: ["werkzaam als", "heb", "ben", "afgestudeerd", "gewerkt"],
    allowedVariants: ["werkzaam als", "heb gewerkt", "ben afgestudeerd", "op dit moment", "daarvoor"],
    scoringMode: "rubric",
    targetItemIds: ["item-werkzaam", "item-afstuderen", "item-heeft"],
    hint: "Structuur: huidige functie → wat je eerder hebt gedaan → wat je wilt bereiken.",
    requiredTerms: ["werkzaam als"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a friendly professional greeting and one question, e.g. 'Hallo! Leuk je te ontmoeten. Wat doe je voor werk?' or 'Goedenavond! Ben jij ook op zoek naar iets nieuws?'",
      scenario: "You are a friendly Dutch recruiter at a networking event in Utrecht. You're interested in the learner's professional background. Ask follow-up questions about where they studied and what they want to do next. Be encouraging but professional.",
      suggestedResponses: [
        "Introduce your current role and give some background, e.g. 'Ik ben werkzaam als [functie]. Ik ben in 2020 afgestudeerd aan de universiteit en daarvoor heb ik een jaar stage gelopen.'",
        "Respond to their question and mention an ambition, e.g. 'Op dit moment wil ik mijn ervaring uitbreiden in [sector].'",
      ],
      targetGrammarNote: "Learner should use 'werkzaam als' for their current role, at least one perfectum sentence (heb/ben + past participle), and at least one chronological expression (daarvoor / op dit moment / in [year]).",
    },
  },
  {
    id: "conv-b1-origins",
    lessonId: "lesson-b1-origins",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Vertel waar je bent opgegroeid en waar je je nu thuis voelt. Gebruik 'opgegroeid' en 'ik voel me thuis in'.",
    expectedOutputs: ["opgegroeid", "voel me", "thuis", "maar", "ook"],
    allowedVariants: ["opgegroeid", "voel me thuis", "thuis", "maar", "ook", "toch"],
    scoringMode: "rubric",
    targetItemIds: ["item-opgroeien", "item-ik-woon"],
    hint: "Verbind verleden (opgegroeid in) met heden (voel me nu thuis in) — gebruik maar of toch.",
    requiredTerms: ["opgegroeid"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a warm introduction and one question about origins, e.g. 'Goedemiddag! Vertel eens, waar ben je opgegroeid?' or 'Hallo! Fijn dat je meedoet. Kom je oorspronkelijk uit Nederland?'",
      scenario: "You are a Dutch journalist writing a feature about people who have moved between countries or cities. You're genuinely curious about the learner's sense of belonging. Ask where they grew up, where they live now, and whether they feel more at home in one place.",
      suggestedResponses: [
        "Say where you grew up and where you live now, e.g. 'Ik ben opgegroeid in [land/stad], maar ik woon nu al [X] jaar in Nederland.'",
        "Reflect on belonging, e.g. 'Ik voel me hier ook thuis, toch mis ik soms [aspect van thuis].'",
      ],
      targetGrammarNote: "Learner should use 'opgegroeid in' correctly (zijn + opgegroeid), use a contrast connector (maar / toch), and produce at least one sentence about current sense of belonging.",
    },
  },
];

const lessonConversationExercises: Exercise[] = [
  {
    id: "conv-intro-greetings",
    lessonId: "lesson-intro-greetings",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Greet your Dutch teacher on the first morning of class and ask how they are.",
    expectedOutputs: ["goedemorgen", "hoe gaat het"],
    allowedVariants: ["goedemorgen", "goedemiddag", "hallo", "hoe gaat het", "hoe is het"],
    scoringMode: "rubric",
    targetItemIds: ["item-goedemorgen"],
    hint: "Begin met een begroeting en stel daarna een vraag.",
    requiredTerms: ["goedemorgen"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a warm class greeting and ask how the learner is, e.g. 'Goedemorgen iedereen! Hoe gaat het met jullie?' or 'Hallo! Welkom bij de les. Hoe gaat het vandaag?'",
      scenario: "You are a warm Dutch language teacher on the first morning of a beginner class in Amsterdam. Greet your students and ask how they are. Keep your language very simple — greetings, short questions.",
      suggestedResponses: [
        "Greet the teacher and ask how they are: 'Goedemorgen! Hoe gaat het met u?'",
        "Respond and ask back: 'Goed, dank u. En met u?'",
      ],
      targetGrammarNote: "Learner should use a Dutch time-of-day greeting and produce at least one follow-up question.",
    },
  },
  {
    id: "conv-a1-home",
    lessonId: "lesson-a1-home",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je ontmoet je nieuwe buur in de gang. Vertel waar je woont en vraag iets terug.",
    expectedOutputs: ["ik woon", "woon"],
    allowedVariants: ["ik woon", "woon", "kom uit", "woont"],
    scoringMode: "rubric",
    targetItemIds: ["item-ik-woon"],
    hint: "Gebruik 'ik woon in...' en stel een vraag terug.",
    requiredTerms: ["ik woon"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a friendly neighbour greeting and ask where they live, e.g. 'Hoi! Jij bent toch nieuw hier? Woon jij op welke verdieping?' or 'Hallo! Ik ben je buur. Woon jij al lang hier?'",
      scenario: "You are a friendly Dutch neighbour meeting the learner for the first time in the hallway of their apartment building. You've just moved in too. Ask where they are from and where they live.",
      suggestedResponses: [
        "Say where you live: 'Ik woon hier op de tweede verdieping. Ik kom uit Utrecht, maar ik ben hier nieuw.'",
        "Return the question: 'O leuk! En jij, waar woon jij precies?'",
      ],
      targetGrammarNote: "Learner should use 'ik woon in [place]' and ideally produce one sentence using the third-person form 'woont' about another person.",
    },
  },
  {
    id: "conv-a1-routines",
    lessonId: "lesson-a1-routines",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je collega vraagt naar jouw dag. Vertel wat je hebt en moet doen — gebruik 'heb' of 'heeft'.",
    expectedOutputs: ["heb", "heeft"],
    allowedVariants: ["heb", "heeft", "hebben", "ik heb"],
    scoringMode: "rubric",
    targetItemIds: ["item-heeft"],
    hint: "Gebruik 'heb' voor jezelf en 'heeft' als je over iemand anders praat.",
    requiredTerms: ["heb"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a chatty Monday morning greeting and ask about the learner's day, e.g. 'Hé, goedemorgen! Drukke dag vandaag?' or 'Hallo! Hoe ziet jouw dag eruit?'",
      scenario: "You are a Dutch colleague at the coffee machine on a busy Monday morning. Ask the learner about their schedule today — meetings, tasks, plans. Be chatty and informal.",
      suggestedResponses: [
        "Say what you have today: 'Ik heb drie vergaderingen vandaag en daarna sport.'",
        "Mention a colleague: 'Mijn manager heeft ook een drukke dag — heeft jouw collega ook veel werk?'",
      ],
      targetGrammarNote: "Learner should use 'heb' in first person and ideally produce one sentence using 'heeft' in third person.",
    },
  },
  {
    id: "conv-a2-perfect",
    lessonId: "lesson-a2-perfect",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Vertel een vriend wat je gisteren hebt gedaan — gebruik 'ben + gegaan' voor bewegingen.",
    expectedOutputs: ["ben", "gegaan"],
    allowedVariants: ["ben", "gegaan", "zijn", "gelopen", "gereden", "gefietst"],
    scoringMode: "rubric",
    targetItemIds: ["item-gegaan"],
    hint: "Bewegingswerkwoorden: ik ben + gegaan/gelopen/gefietst.",
    requiredTerms: ["ben", "gegaan"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open casually and ask what the learner did yesterday or at the weekend, e.g. 'Hé! Wat heb jij gisteren gedaan?' or 'Hoi! Hoe was je weekend?'",
      scenario: "You are a chatty Dutch friend catching up the morning after a weekend day. Ask what the learner did, where they went, and how they got there. Be curious and conversational.",
      suggestedResponses: [
        "Say where you went: 'Gisteren ben ik naar de markt gegaan. Ik ben gelopen — het was mooi weer.'",
        "Give more detail: 'En jij? Ben jij ook ergens naartoe gegaan gisteren?'",
      ],
      targetGrammarNote: "Learner should use 'zijn' (not 'hebben') as auxiliary for at least one movement verb (gaan, lopen, rijden, fietsen).",
    },
  },
  {
    id: "conv-a1-family",
    lessonId: "lesson-a1-family",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Vertel een nieuwe kennis over jouw familie. Gebruik mijn, zijn of haar en de juiste familiewoorden.",
    expectedOutputs: ["mijn", "broer", "zus", "moeder", "vader"],
    allowedVariants: ["mijn", "zijn", "haar", "broer", "zus", "moeder", "vader", "familie"],
    scoringMode: "rubric",
    targetItemIds: ["item-moeder", "item-vader", "item-broer", "item-zus"],
    hint: "Beschrijf minstens twee familieleden met mijn, zijn of haar.",
    requiredTerms: ["mijn"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a friendly classmate greeting and ask about family, e.g. 'Hoi! Heb jij broers of zussen?' or 'Hallo! Vertel eens, hoe is jouw familie?'",
      scenario: "You are a friendly fellow language learner at a Dutch evening class. You've just started chatting and want to know about the learner's family — where they live, what they do.",
      suggestedResponses: [
        "Describe two family members: 'Ik heb één broer en twee zussen. Mijn broer woont in Engeland en mijn zussen wonen hier.'",
        "Ask back: 'En jij? Heb jij broers of zussen?'",
      ],
      targetGrammarNote: "Learner should use at least two Dutch family nouns (broer, zus, moeder, vader) and the possessive pronoun 'mijn'.",
    },
  },
  {
    id: "conv-a1-home-description",
    lessonId: "lesson-a1-home-description",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Beschrijf jouw huis aan iemand die mogelijk bij jou wil intrekken. Gebruik 'er is' en 'er zijn'.",
    expectedOutputs: ["er is", "er zijn"],
    allowedVariants: ["er is", "er zijn", "er is geen", "er zijn geen"],
    scoringMode: "rubric",
    targetItemIds: ["item-kamer", "item-tuin"],
    hint: "Beschrijf wat er wel en niet is: er is, er zijn, er is geen.",
    requiredTerms: ["er is", "er zijn"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a polite viewing greeting and ask one question about the house, e.g. 'Goedemiddag! Ik kom voor de kamer. Hoeveel kamers zijn er?' or 'Hallo! Wat fijn. Hoe groot is het huis?'",
      scenario: "You are a prospective housemate visiting the learner's flat in Amsterdam. You're politely asking questions about the rooms, facilities, and outdoor space. Be friendly and a little picky.",
      suggestedResponses: [
        "Describe the space: 'Er zijn drie kamers en een kleine keuken. Er is een tuin, maar er is geen balkon helaas.'",
        "Add more: 'Er zijn twee badkamers en er is een grote woonkamer. Er is geen garage.'",
      ],
      targetGrammarNote: "Learner should use 'er is' for singular and 'er zijn' for plural, and ideally at least one negative with 'er is geen'.",
    },
  },
  {
    id: "conv-a1-modals",
    lessonId: "lesson-a1-modals",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je vriend vraagt of je dit weekend mee kunt. Leg uit wat je kunt, moet en wil doen.",
    expectedOutputs: ["kan", "moet", "wil"],
    allowedVariants: ["kan", "moet", "wil", "kan niet", "moet ik", "wil ik"],
    scoringMode: "rubric",
    targetItemIds: ["item-kunnen", "item-moeten"],
    hint: "Gebruik kan, moet en wil met een infinitief aan het eind.",
    requiredTerms: ["kan", "moet"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with an invitation and a single yes/no question, e.g. 'Hé! Wil jij dit weekend mee naar de kust?' or 'Hoi! Kun jij dit weekend? We gaan een dagje weg!'",
      scenario: "You are a Dutch friend planning a weekend trip to the coast. You're inviting the learner and figuring out their schedule — when they're free, what they have to do, what they'd like to do. Be upbeat and casual.",
      suggestedResponses: [
        "Say what you can and must do: 'Zaterdag kan ik niet — ik moet werken. Maar zondag wil ik graag mee!'",
        "Negotiate: 'Ik moet dit weekend mijn moeder bezoeken, maar daarna wil ik iets doen. Kan jij zondag?'",
      ],
      targetGrammarNote: "Learner should use at least two of the three modals (kan, moet, wil), each followed by an infinitive at the end of the clause.",
    },
  },
  {
    id: "conv-a1-word-order",
    lessonId: "lesson-a1-word-order",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Beschrijf jouw dagelijkse routine aan een vriend. Begin minstens één zin met een tijdswoord.",
    expectedOutputs: ["elke", "daarna", "soms", "dan"],
    allowedVariants: ["elke dag", "elke ochtend", "daarna", "soms", "dan", "altijd", "'s ochtends"],
    scoringMode: "rubric",
    targetItemIds: ["item-heeft", "item-kunnen"],
    hint: "Tijdswoord + werkwoord + onderwerp: 'Elke ochtend ga ik...'",
    requiredTerms: ["elke"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a friendly question about the learner's typical day, e.g. 'Hé! Hoe is jouw dag normaal?' or 'Hoi! Wat doe jij op een gewone dag?'",
      scenario: "You are a Dutch friend very curious about routines and daily life. Ask the learner what a typical weekday looks like — morning, afternoon, evening. Be enthusiastic and ask follow-up questions.",
      suggestedResponses: [
        "Describe your routine with a time word first: 'Elke ochtend ontbijt ik om zeven uur. Daarna ga ik naar mijn werk met de fiets.'",
        "Add more: 'Soms ga ik 's avonds sporten. Dan kook ik daarna.'",
      ],
      targetGrammarNote: "Learner should produce at least one sentence starting with a time expression where the verb comes before the subject (inversion/V2 rule).",
    },
  },
  {
    id: "conv-a2-hebben",
    lessonId: "lesson-a2-hebben",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Het is maandagochtend. Vertel je collega wat je dit weekend hebt gedaan — gebruik 'heb + voltooid deelwoord'.",
    expectedOutputs: ["heb", "hebben", "gekocht", "gekeken", "gewerkt", "gegeten"],
    allowedVariants: ["heb", "hebben", "heb gedaan", "heb gekeken", "heb gegeten", "heb gewerkt", "heb gekocht"],
    scoringMode: "rubric",
    targetItemIds: ["item-gekocht", "item-gezien"],
    hint: "Gebruik heb + voltooid deelwoord: ik heb gekocht, ik heb gezien.",
    requiredTerms: ["heb"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a warm Monday morning greeting and ask about the weekend, e.g. 'Hé, goedemorgen! Hoe was je weekend?' or 'Hallo! Heb jij iets leuks gedaan?'",
      scenario: "You are a Dutch colleague catching up with the learner on Monday morning before work. You had a great weekend and want to exchange stories. Ask what they did, be warm and conversational.",
      suggestedResponses: [
        "Say two things you did: 'Dit weekend heb ik met vrienden gegeten en daarna hebben we een film gekeken. En jij?'",
        "Give more detail: 'Zaterdag heb ik nieuwe schoenen gekocht en daarna heb ik thuis gewerkt.'",
      ],
      targetGrammarNote: "Learner should use 'heb' (or 'hebben') as auxiliary followed by a ge- past participle. Participles like gekocht, gekeken, gegeten, gewerkt are all valid.",
    },
  },
  {
    id: "conv-a2-conditional",
    lessonId: "lesson-a2-conditional",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je vriend vraagt wat jij zou doen als je een maand vrij had. Gebruik 'zou' en 'zou graag'.",
    expectedOutputs: ["zou", "zou graag", "graag"],
    allowedVariants: ["zou", "zou graag", "ik zou", "graag"],
    scoringMode: "rubric",
    targetItemIds: ["item-zou"],
    hint: "Gebruik zou of zou graag + infinitief: 'Ik zou graag reizen.'",
    requiredTerms: ["zou"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open by floating the daydream idea with a single question, e.g. 'Hé, stel je voor: een maand vrij! Wat zou jij doen?' or 'Hoi! Als jij een maand vrij had, waar zou je naartoe gaan?'",
      scenario: "You are a Dutch friend sharing a coffee break, daydreaming about having a month off. You want to know what the learner would do with that time. Be playful and curious.",
      suggestedResponses: [
        "Say what you would do: 'Als ik een maand vrij had, zou ik naar Japan reizen. En ik zou graag een nieuwe taal leren.'",
        "Add another wish: 'Ik zou ook graag elke dag sporten. Wat zou jij doen?'",
      ],
      targetGrammarNote: "Learner should use 'zou' or 'zou graag' at least once, followed by an infinitive. Bonus: use the full 'als ... zou ...' conditional structure.",
    },
  },
  {
    id: "conv-a2-mediation",
    lessonId: "lesson-a2-mediation",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Jouw vriend kent Amara nog niet en vraagt naar haar. Geef informatie in eigen woorden — derde persoon, perfectum.",
    expectedOutputs: ["is afkomstig", "voelt zich", "heeft", "woont"],
    allowedVariants: ["is afkomstig", "afkomstig uit", "voelt zich", "ze voelt zich", "heeft", "woont", "ze woont", "haar"],
    scoringMode: "rubric",
    targetItemIds: ["item-gegaan", "item-gekocht"],
    hint: "Relay in derde persoon met het perfectum: ze is afkomstig uit..., ze is naar Nederland gegaan, ze heeft een appartement gekocht, ze voelt zich thuis.",
    requiredTerms: ["is afkomstig", "voelt zich"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open in Dutch with curiosity about Amara, e.g. 'Hoi! Ik hoorde dat jij Amara kent. Kun je me iets over haar vertellen?' or 'Hallo! Wat kun je me over Amara vertellen?'",
      scenario: "You are a Dutch-speaking colleague who has heard about Amara but never met her. Speak only Dutch throughout. Ask the learner questions about her background, where she is from, and what she has done. Ask short, curious follow-up questions.",
      suggestedResponses: [
        "Relay key facts: 'Amara is afkomstig uit Senegal. Vijf jaar geleden is ze voor haar werk naar Nederland gegaan.'",
        "Continue: 'Ze heeft snel Nederlands geleerd en een appartement in Utrecht gekocht. Ze voelt zich daar echt thuis.'",
      ],
      targetGrammarNote: "Learner should use third-person perfect: 'ze heeft' + past participle for non-movement verbs (e.g. 'heeft gekocht'), 'ze is' + past participle for movement verbs (e.g. 'is gegaan').",
    },
  },
  {
    id: "conv-b1-identity",
    lessonId: "lesson-b1-identity",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Stel jezelf voor aan een nieuwe collega: koppel je achtergrond aan het heden. Gebruik 'eerst ... maar nu'.",
    expectedOutputs: ["maar nu", "eerst", "woon", "maar"],
    allowedVariants: ["maar nu", "eerst", "woon", "maar", "nu woon", "verhuisd"],
    scoringMode: "rubric",
    targetItemIds: ["item-ik-woon", "item-gegaan"],
    hint: "Verbind verleden met heden: 'Eerst woonde ik in X, maar nu woon ik in Y.'",
    requiredTerms: ["eerst...maar nu"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a warm welcome and one question about the learner's background, e.g. 'Welkom! Fijn dat je erbij bent. Waar kom jij vandaan?' or 'Hallo! Hoe ben jij hier terechtgekomen?'",
      scenario: "You are a Dutch team member at a welcome lunch for new colleagues. You're curious about where the learner is from and how they ended up here. Ask follow-up questions about their background and current life.",
      suggestedResponses: [
        "Link past to present: 'Ik kom oorspronkelijk uit [land/stad], maar nu woon ik al [X jaar] in Nederland. Eerst woonde ik in Amsterdam, maar ik ben vier jaar geleden naar Utrecht verhuisd.'",
        "Respond and return the question: 'Interessant! En werk je hier nu al lang?'",
      ],
      targetGrammarNote: "Learner should use 'maar' or 'maar nu' to contrast past and present, and produce at least two sentences that show a life timeline.",
    },
  },
  {
    id: "conv-b1-future",
    lessonId: "lesson-b1-future",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Je mentor vraagt naar jouw plannen voor de komende twee jaar. Gebruik 'van plan om te', 'ik hoop te' of 'ik droom ervan om'.",
    expectedOutputs: ["van plan", "hoop", "droom", "plan om"],
    allowedVariants: ["van plan om", "ik hoop", "hoop te", "droom ervan", "plan om te"],
    scoringMode: "rubric",
    targetItemIds: ["item-van-plan", "item-hopen", "item-kunnen"],
    hint: "Toekomststructuren: ik ben van plan om te..., ik hoop te..., ik droom ervan om...",
    requiredTerms: ["van plan"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with an encouraging mentor greeting and one question about goals, e.g. 'Goedemiddag! Fijn dat we even kunnen praten. Wat zijn je plannen voor de komende jaren?' or 'Hallo! Waar zie jij jezelf over twee jaar?'",
      scenario: "You are a Dutch career mentor meeting the learner for a progress chat. You want to understand their goals for the next two years. Be supportive and ask follow-up questions about timelines and steps.",
      suggestedResponses: [
        "Describe your plans: 'Ik ben van plan om volgend jaar een nieuwe opleiding te beginnen. Daarna hoop ik een betere baan te vinden.'",
        "Add a dream: 'Ik droom ervan om ooit mijn eigen bedrijf te starten — maar eerst wil ik meer ervaring opdoen.'",
      ],
      targetGrammarNote: "Learner should use at least one of: 'van plan om te', 'ik hoop te', or 'ik droom ervan om', each followed by a verb infinitive.",
    },
  },
  {
    id: "conv-b1-mediation",
    lessonId: "lesson-b1-mediation",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Vertel een collega over Thomas de Graaf in eigen woorden. Gebruik indirecte rede en de derde persoon.",
    expectedOutputs: ["hij", "heeft", "is", "zegt dat"],
    allowedVariants: ["hij", "heeft", "is", "zegt dat", "hij heeft", "hij is", "hij werkt"],
    scoringMode: "rubric",
    targetItemIds: ["item-werkzaam", "item-opgroeien", "item-ik-woon"],
    hint: "Relay in derde persoon: hij is opgegroeid in..., hij zegt dat hij...",
    requiredTerms: ["hij", "heeft"],
    conversationConfig: {
      turns: 2,
      openingInstruction: "Open with a casual professional question about Thomas, e.g. 'Hé, ik hoor dat jij Thomas de Graaf kent. Wie is hij eigenlijk?' or 'Hallo! Ik denk eraan hem als docent in te huren — wat kun jij me over hem vertellen?'",
      scenario: "You are a Dutch colleague considering hiring Thomas de Graaf as a private language tutor. You haven't read about him and are asking the learner to brief you on his background and approach.",
      suggestedResponses: [
        "Relay his story: 'Thomas de Graaf is leraar Nederlands in Leiden. Hij is opgegroeid in Haarlem en heeft Neerlandistiek gestudeerd in Amsterdam.'",
        "Use indirect speech: 'Na zijn studie heeft hij twee jaar in Parijs gewerkt. Hij zegt dat hij zijn werk erg zinvol vindt.'",
      ],
      targetGrammarNote: "Learner should use third-person perfect tense and at least one indirect speech construction with 'dat': 'hij zegt dat hij...' with verb-final word order.",
    },
  },
  {
    id: "conv-b1-ipa",
    lessonId: "lesson-b1-ipa",
    stepType: "conversation",
    interactionMode: "speak_response",
    prompt: "Stel jezelf volledig voor: herkomst, werk/studie, hobby's en toekomstplannen. Gebruik de structuur uit Nina's tekst.",
    expectedOutputs: ["ik woon", "ik werk", "droom", "van plan", "dol op", "hoop"],
    allowedVariants: ["ik woon", "ik werk als", "ben dol op", "van plan om", "mijn droom", "ik hoop"],
    scoringMode: "rubric",
    targetItemIds: ["item-van-plan", "item-hopen", "item-werkzaam", "item-opgroeien", "item-ik-woon"],
    hint: "Vier elementen: herkomst → werk/studie → hobby's → toekomst.",
    requiredTerms: ["ik woon", "ik werk"],
    conversationConfig: {
      turns: 3,
      openingInstruction: "Open with a welcoming workshop introduction and invite the first introduction, e.g. 'Welkom bij de workshop! We beginnen met een korte voorstelling. Wie wil als eerste beginnen?' or 'Goedemiddag! Vertel eens, wie ben jij?'",
      scenario: "You are a Dutch career advisor running a presentation skills workshop. You want each participant to introduce themselves fully — covering background, current work or study, hobbies, and future ambitions. Ask follow-up questions after each part to push for more detail.",
      suggestedResponses: [
        "Cover origins and current life: 'Ik kom oorspronkelijk uit [land], maar ik woon nu in Nederland. Ik werk als [functie].'",
        "Describe hobbies and a dream: 'In mijn vrije tijd ben ik dol op [hobby]. Mijn droom is om ooit [ambitie] te [werkwoord].'",
        "Add future plans: 'Ik ben van plan om [doel] te bereiken. Ik hoop ook [ander doel].'",
      ],
      targetGrammarNote: "Learner should cover at least three of: origins (opgegroeid/kom uit), current role (ik werk als), hobby (dol op), and a future plan (van plan om te / mijn droom is om / ik hoop te).",
    },
  },
];

const pronunciationConversationExercise: Exercise = {
  id: "conv-pronunciation-neighbour",
  lessonId: "lesson-pronunciation-sounds",
  stepType: "conversation",
  interactionMode: "speak_response",
  prompt: "Meet your new Dutch neighbour. Greet them, say where you live, and ask a question back — focus on the 'g', 'ij', and 'ui' sounds.",
  expectedOutputs: ["goedemorgen", "mijn", "huis"],
  allowedVariants: ["goedemorgen", "goedemiddag", "hallo", "mijn huis", "ik woon"],
  scoringMode: "rubric",
  targetItemIds: ["item-goedemorgen", "item-ik-woon"],
  hint: "Aim for at least one 'g' word, one 'ij' word, and one 'ui' word in your turn.",
  requiredTerms: ["mijn", "huis"],
  conversationConfig: {
    turns: 2,
    openingInstruction: "Open with a warm neighbour greeting and ask where the learner lives, e.g. 'Hoi! Jij bent toch nieuw hier? Op welke verdieping woon jij?' or 'Goedemorgen! Ik ben je buur. Waar kom je vandaan?'",
    scenario: "You are a friendly Dutch neighbour meeting the learner for the first time in the hallway of their new apartment building in Utrecht. Be warm, speak naturally, and ask where they're from and how they like the new place.",
    suggestedResponses: [
      "Greet them and say something about your new house, e.g. 'Goedemorgen! Ik woon in mijn nieuwe huis hier.'",
      "Answer their question and ask something back, e.g. 'Het gaat heel goed, dank u. Hoe lang woont u hier al?'",
    ],
    targetGrammarNote: "Learner should produce at least one word containing the Dutch 'g' (e.g. goedemorgen, gaat), one containing 'ij' (e.g. mijn), and one containing 'ui' (e.g. huis).",
  },
};

const conversationLesson: Lesson = {
  id: "lesson-conversation-greetings",
  sectionId: "a1-10-39",
  title: "Live chat: greetings and introductions",
  cefrBand: "A1 Review",
  lessonGenre: "standard",
  chapterLabel: "Conversation practice",
  targetSkills: ["speaking"],
  prerequisiteTags: ["greeting"],
  published: true,
  itemIds: ["item-goedemorgen", "item-ik-woon", "item-werkzaam"],
  grammarPatternIds: [],
  exerciseIds: ["conv-greetings-station", "conv-introduce-colleague"],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

// ---------------------------------------------------------------------------
// A1 revision classroom_language lesson
// Activates assumed A1 vocabulary before the main curriculum begins.
// Uses instruct cards with TTS audio and IPA pronunciation notes.
// ---------------------------------------------------------------------------

const a1RevisionLesson: Lesson = {
  id: "lesson-cl-a1-revision",
  sectionId: "intro-1-9",
  title: "A1 vocabulary warm-up",
  cefrBand: "Intro",
  lessonGenre: "classroom_language",
  chapterLabel: "Intro Units 1-9",
  targetSkills: ["listening", "speaking"],
  prerequisiteTags: [],
  published: true,
  itemIds: [],
  grammarPatternIds: [],
  exerciseIds: [
    "cl-a1-rev-greetings",
    "cl-a1-rev-greetings-pron-word",
    "cl-a1-rev-greetings-pron-sentence",
    "cl-a1-rev-introductions",
    "cl-a1-rev-introductions-pron-word",
    "cl-a1-rev-introductions-pron-sentence",
    "cl-a1-rev-phrases",
    "cl-a1-rev-phrases-pron-word",
    "cl-a1-rev-phrases-pron-sentence",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const a1RevisionExercises: Exercise[] = [
  {
    id: "cl-a1-rev-greetings",
    lessonId: "lesson-cl-a1-revision",
    stepType: "instruct",
    prompt: "Listen and review Dutch greetings.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "Goedemorgen",
        body: "Good morning — used from waking up until around noon.",
        exampleText: "Goedemorgen! Hoe gaat het?",
        ttsTextMale: "Goedemorgen",
        ttsTextFemale: "Goedemorgen",
        pronunciationNote: "/ˈɣu.də.mɔr.ɣən/ — the 'g' is a soft rasp at the back of the throat",
      },
      {
        title: "Goedemiddag",
        body: "Good afternoon — from around noon until early evening.",
        exampleText: "Goedemiddag, kan ik u helpen?",
        ttsTextMale: "Goedemiddag",
        ttsTextFemale: "Goedemiddag",
        pronunciationNote: "/ˈɣu.də.mɪ.dɑɣ/ — two 'g' sounds, both softly rasped",
      },
      {
        title: "Goedenavond",
        body: "Good evening — from early evening onwards.",
        exampleText: "Goedenavond, welkom!",
        ttsTextMale: "Goedenavond",
        ttsTextFemale: "Goedenavond",
        pronunciationNote: "/ˈɣu.də.naː.vɔnt/ — stress on the first syllable",
      },
      {
        title: "Hallo · Hoi",
        body: "Hi / Hello — casual greetings for friends and informal settings. Hoi is even more informal.",
        exampleText: "Hoi Thomas! / Hallo, hoe gaat het?",
        ttsTextMale: "Hallo",
        ttsTextFemale: "Hoi",
        pronunciationNote: "hallo: /hɑˈloː/ · hoi: /hɔi/ (rhymes with English 'boy')",
      },
      {
        title: "Dag · Tot ziens",
        body: "Goodbye. Dag is casual; tot ziens means 'until we see each other again'.",
        exampleText: "Dag! Tot ziens morgen.",
        ttsTextMale: "Dag",
        ttsTextFemale: "Tot ziens",
        pronunciationNote: "dag: /dɑɣ/ · tot ziens: /tɔt ˈzins/",
      },
    ],
  },
  {
    id: "cl-a1-rev-introductions",
    lessonId: "lesson-cl-a1-revision",
    stepType: "instruct",
    prompt: "Listen and review how to introduce yourself in Dutch.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "Ik heet … / Mijn naam is …",
        body: "My name is … — two natural ways to introduce yourself. Both are equally common.",
        ttsTextMale: "Ik heet Thomas.",
        ttsTextFemale: "Mijn naam is Fatima.",
        pronunciationNote: "heet: /heːt/ · naam: /naːm/",
      },
      {
        title: "Hoe heet jij? · Hoe heet u?",
        body: "What's your name? — jij (informal, one person you know) · u (formal or polite)",
        dialogueLines: [
          { speaker: "Thomas", text: "Hoe heet jij?", voice: "male" },
          { speaker: "Fatima", text: "Ik heet Fatima. En jij?", voice: "female" },
          { speaker: "Thomas", text: "Ik heet Thomas. Aangenaam.", voice: "male" },
        ],
        pronunciationNote: "jij: /jɛi/ · u: /y/ (like French 'tu' without the 't')",
      },
      {
        title: "Hoe gaat het? · Goed, dank je.",
        body: "How are you? · Fine, thank you. — the most common short exchange after a greeting.",
        dialogueLines: [
          { speaker: "Fatima", text: "Hoe gaat het?", voice: "female" },
          { speaker: "Thomas", text: "Goed, dank je. En met jou?", voice: "male" },
          { speaker: "Fatima", text: "Prima, dank je wel.", voice: "female" },
        ],
        pronunciationNote: "gaat: /ɣaːt/ · goed: /ɣut/ (sounds like English 'good' with a Dutch 'g')",
      },
      {
        title: "Aangenaam",
        body: "Pleased to meet you — said when meeting someone for the first time, often slightly formal.",
        exampleText: "Ik heet Lisa. — Aangenaam, ik ben Pieter.",
        ttsTextMale: "Aangenaam",
        ttsTextFemale: "Aangenaam",
        pronunciationNote: "/ˈaːn.ɣə.naːm/ — three syllables, stress on the last",
      },
    ],
  },
  {
    id: "cl-a1-rev-phrases",
    lessonId: "lesson-cl-a1-revision",
    stepType: "instruct",
    prompt: "Listen and review essential everyday phrases.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "Ja · Nee",
        body: "Yes · No — the most basic responses. Ja can sound like 'ya'; nee is a long 'nay'.",
        ttsTextMale: "Ja",
        ttsTextFemale: "Nee",
        pronunciationNote: "ja: /jaː/ · nee: /neː/",
      },
      {
        title: "Dank je · Dank u",
        body: "Thank you — dank je is informal (friends, family); dank u is polite/formal (shop, office). Dank je wel adds warmth.",
        ttsTextMale: "Dank je wel",
        ttsTextFemale: "Dank u",
        pronunciationNote: "dank: /dɑŋk/ · je: /jə/ · wel: /vɛl/",
      },
      {
        title: "Alsjeblieft · Alstublieft",
        body: "Please / Here you are — alsjeblieft (informal) and alstublieft (formal) are used both when asking for something and when handing something over.",
        exampleText: "Één koffie, alsjeblieft. — Hier, alstublieft.",
        ttsTextMale: "Alstublieft",
        ttsTextFemale: "Alsjeblieft",
        pronunciationNote: "alsjeblieft: /ˌɑl.sjəˈbliːft/ — often shortened to 'sjeblieft' in fast speech",
      },
      {
        title: "Sorry · Pardon",
        body: "Sorry (apology) · Pardon (excuse me / didn't catch that). Pardon is also used to get past someone.",
        ttsTextMale: "Sorry",
        ttsTextFemale: "Pardon",
        pronunciationNote: "sorry: /ˈsɔri/ · pardon: /pɑrˈdɔn/",
      },
    ],
  },
  // ── Pronunciation practice: greetings ────────────────────────────────────
  {
    id: "cl-a1-rev-greetings-pron-word",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Listen, then repeat: **Goedemorgen**",
    ttsText: "Goedemorgen",
    pronunciationRef: "Goedemorgen",
    expectedOutputs: ["Goedemorgen"],
    allowedVariants: ["goedemorgen"],
    scoringMode: "exact",
    targetItemIds: [],
  },
  {
    id: "cl-a1-rev-greetings-pron-sentence",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Now say the full greeting: **Goedemorgen, hoe gaat het?**",
    ttsText: "Goedemorgen, hoe gaat het?",
    pronunciationRef: "Goedemorgen, hoe gaat het?",
    expectedOutputs: ["Goedemorgen, hoe gaat het?"],
    allowedVariants: ["goedemorgen hoe gaat het"],
    scoringMode: "exact",
    targetItemIds: [],
  },
  // ── Pronunciation practice: introductions ─────────────────────────────────
  {
    id: "cl-a1-rev-introductions-pron-word",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Listen, then repeat: **Aangenaam**",
    ttsText: "Aangenaam",
    pronunciationRef: "Aangenaam",
    expectedOutputs: ["Aangenaam"],
    allowedVariants: ["aangenaam"],
    scoringMode: "exact",
    targetItemIds: [],
  },
  {
    id: "cl-a1-rev-introductions-pron-sentence",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Now say the full introduction: **Ik heet Thomas. Aangenaam.**",
    ttsText: "Ik heet Thomas. Aangenaam.",
    pronunciationRef: "Ik heet Thomas. Aangenaam.",
    expectedOutputs: ["Ik heet Thomas. Aangenaam."],
    allowedVariants: ["ik heet thomas aangenaam"],
    scoringMode: "exact",
    targetItemIds: [],
  },
  // ── Pronunciation practice: phrases ──────────────────────────────────────
  {
    id: "cl-a1-rev-phrases-pron-word",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Listen, then repeat: **Alsjeblieft**",
    ttsText: "Alsjeblieft",
    pronunciationRef: "Alsjeblieft",
    expectedOutputs: ["Alsjeblieft"],
    allowedVariants: ["alsjeblieft"],
    scoringMode: "exact",
    targetItemIds: [],
  },
  {
    id: "cl-a1-rev-phrases-pron-sentence",
    lessonId: "lesson-cl-a1-revision",
    stepType: "controlled_practice",
    interactionMode: "speak_response",
    prompt: "Now say it in context: **Één koffie, alsjeblieft.**",
    ttsText: "Één koffie, alsjeblieft.",
    pronunciationRef: "Één koffie, alsjeblieft.",
    expectedOutputs: ["Één koffie, alsjeblieft."],
    allowedVariants: ["één koffie alsjeblieft", "een koffie alsjeblieft"],
    scoringMode: "variant",
    targetItemIds: [],
  },
];

// ---------------------------------------------------------------------------
// B1 scenario_attempt lessons — Practice Room content
// Each scenario follows the 9-step loop:
//   instruct → production → feedback → focus_on_form → controlled_practice
//   → transfer → production (speaking) → conversation → reflection
// ---------------------------------------------------------------------------

const borrelLesson: Lesson = {
  id: "nl-b1-borrel-scenario-001",
  sectionId: "b1-ch-2",
  title: "At the borrel: settling into a new job",
  cefrBand: "B1 Bridge",
  lessonGenre: "scenario_attempt",
  scenarioId: "nl.scenario.borrel",
  chapterLabel: "B1 Chapter 2: Work, study, and professional routines",
  targetSkills: ["speaking", "writing"],
  prerequisiteTags: ["work", "integration"],
  published: true,
  itemIds: ["item-wen-er-aan", "item-twee-maanden-geleden", "item-went-snel", "item-bevalt-goed"],
  grammarPatternIds: ["gp-inversion"],
  exerciseIds: [
    "borrel-instruct", "borrel-production", "borrel-feedback",
    "borrel-focus-on-form", "borrel-controlled-practice", "borrel-transfer",
    "borrel-speaking", "borrel-conversation", "borrel-reflection",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const huisartsVariant1Lesson: Lesson = {
  id: "nl-a2-huisarts-scenario-v1",
  sectionId: "a2-ch-4",
  title: "At the GP: a simple complaint",
  cefrBand: "A2 Consolidation",
  lessonGenre: "scenario_attempt",
  scenarioId: "nl.scenario.huisarts",
  scenarioVariantOrder: 1,
  chapterLabel: "A2 Chapter 4: Health and basic complaints",
  targetSkills: ["speaking", "writing"],
  prerequisiteTags: ["health"],
  published: true,
  itemIds: [],
  grammarPatternIds: [],
  exerciseIds: [
    "huisarts-v1-instruct", "huisarts-v1-production", "huisarts-v1-feedback",
    "huisarts-v1-focus-on-form", "huisarts-v1-controlled-practice", "huisarts-v1-transfer",
    "huisarts-v1-speaking", "huisarts-v1-conversation", "huisarts-v1-reflection",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const huisartsLesson: Lesson = {
  id: "nl-b1-huisarts-scenario-001",
  sectionId: "b1-ch-4",
  title: "At the GP: booking an appointment",
  cefrBand: "B1 Bridge",
  lessonGenre: "scenario_attempt",
  scenarioId: "nl.scenario.huisarts",
  scenarioVariantOrder: 2,
  chapterLabel: "B1 Chapter 4: Health, wellbeing, and appointments",
  targetSkills: ["speaking", "writing"],
  prerequisiteTags: ["health", "services"],
  published: true,
  itemIds: ["item-afspraak-maken", "item-last-van", "item-al-een-week", "item-gaat-niet-over"],
  grammarPatternIds: [],
  exerciseIds: [
    "huisarts-instruct", "huisarts-production", "huisarts-feedback",
    "huisarts-focus-on-form", "huisarts-controlled-practice", "huisarts-transfer",
    "huisarts-speaking", "huisarts-conversation", "huisarts-reflection",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const huisartsVariant3Lesson: Lesson = {
  id: "nl-b1-huisarts-scenario-v3",
  sectionId: "b1-ch-4",
  title: "At the GP: referral and test results",
  cefrBand: "B1 Bridge",
  lessonGenre: "scenario_attempt",
  scenarioId: "nl.scenario.huisarts",
  scenarioVariantOrder: 3,
  chapterLabel: "B1 Chapter 4: Health, wellbeing, and appointments",
  targetSkills: ["speaking", "writing"],
  prerequisiteTags: ["health", "services"],
  published: true,
  itemIds: [],
  grammarPatternIds: [],
  exerciseIds: [
    "huisarts-v3-instruct", "huisarts-v3-production", "huisarts-v3-feedback",
    "huisarts-v3-focus-on-form", "huisarts-v3-controlled-practice", "huisarts-v3-transfer",
    "huisarts-v3-speaking", "huisarts-v3-conversation", "huisarts-v3-reflection",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const dinerLesson: Lesson = {
  id: "nl-b1-diner-scenario-001",
  sectionId: "b1-ch-8",
  title: "Family dinner: how long have you lived here?",
  cefrBand: "B1 Bridge",
  lessonGenre: "scenario_attempt",
  scenarioId: "nl.scenario.familie_diner",
  chapterLabel: "B1 Chapter 8: Social relationships and conflict",
  targetSkills: ["speaking", "writing"],
  prerequisiteTags: ["identity", "integration"],
  published: true,
  itemIds: ["item-woon-al-drie-jaar", "item-langzaam-wennen", "item-steeds-beter", "item-vind-het-fijn"],
  grammarPatternIds: ["gp-connectors"],
  exerciseIds: [
    "diner-instruct", "diner-production", "diner-feedback",
    "diner-focus-on-form", "diner-controlled-practice", "diner-transfer",
    "diner-speaking", "diner-conversation", "diner-reflection",
  ],
  stretchPreview: false,
  contentVersion: 1,
  languageId: 'nl',
};

const scenarioLessons: Lesson[] = [borrelLesson, huisartsVariant1Lesson, huisartsLesson, huisartsVariant3Lesson, dinerLesson];

// ── Borrel scenario exercises ─────────────────────────────────────────────────

const borrelReplyGoals = "1. Say **when you started or how long you’ve worked here**. Choose any timeframe.\n2. Say **how you’re finding the job**.";

const borrelReply = {
  expectedOutputs: [],
  allowedVariants: [],
  exampleAnswer: "Ik ben hier twee maanden geleden begonnen. Het bevalt me goed.",
  scoringMode: "rubric",
  targetItemIds: ["item-twee-maanden-geleden", "item-bevalt-goed"],
  hint: "Give a start time or a length of time, then say how the job feels so far.",
  tutorNote: [
    "Accept any start time or duration, including an approximate or implied one, in any sentence order. Any opinion is valid.",
    "Preserve the learner’s timeline and opinion in every correction. Never invent a date or replace a duration with another one.",
    "A time period linked to starting with sinds communicates duration. Accept the meaning even if the wording could be smoother. Give optional phrasing advice without requiring a retry.",
    "In a sinds clause, both ben begonnen and begonnen ben are correct. Keep the auxiliary. Example: Sinds ik hier vorige maand ben begonnen, bevalt het me goed.",
    "A period describing only how the job has felt (de laatste maand alone) leaves the start unclear. Ask when they started or how long they have worked there. Do not mark the time phrase as a language error.",
  ].join(" "),
} satisfies Partial<Exercise>;

const borrelExercises: Exercise[] = [
  {
    id: "borrel-instruct",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "instruct",
    prompt: "Read the situation, then attempt the conversation.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "De situatie",
        body: "You’re new at work. You decide how long you’ve been there. A colleague approaches you at the after-work drinks (borrel) and asks how you're settling in.",
        exampleText: "Collega: 'Hoe bevalt het werk je tot nu toe?'",
      },
      {
        title: "Nuttige zinnen",
        body: "Here’s one way to answer. Choose your own timeframe and say how it’s going.",
        exampleText: borrelReply.exampleAnswer,
      },
    ],
  },
  {
    id: "borrel-production",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "production",
    prompt: `Your colleague asks **“Hoe bevalt het werk je tot nu toe?”**\n\nWrite a reply in Dutch mentioning **both** points.\n${borrelReplyGoals}`,
    ...borrelReply,
    skillId: "nl.function.small_talk",
    secondarySkillIds: ["nl.lexis.chunks.bevallen", "nl.lexis.chunks.al_duration"],
  },
  {
    id: "borrel-feedback",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "feedback",
    prompt: "Here is feedback on your response.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
  },
  {
    id: "borrel-focus-on-form",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "focus_on_form",
    prompt: "Ik wen **aan mijn nieuwe werk**.\n\nReplace the words in bold with **one word** to say “I’m getting used to it.”\n\n*Ik wen ___.*",
    expectedOutputs: ["Ik wen eraan."],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: ["item-wen-er-aan"],
    hint: "Keep the preposition from wennen aan. What goes in front of it to refer back to the job?",
    tutorNote: "Wennen (to get used to): present ik wen, simple past ik wende, plural wij wenden. Ik wende eraan means I got used to it. Distinguish wenden (to turn), past ik wendde. Only discuss the other verb if asked.",
    explanation: "Er refers back to your job. Write er and aan together in ‘Ik wen eraan.’ With another word in between, they split up: ‘Ik wen er langzaam aan.’",
    skillId: "nl.lexis.chunks.wennen_aan",
    secondarySkillIds: ["nl.grammar.er_construction"],
  },
  {
    id: "borrel-controlled-practice",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "controlled_practice",
    prompt: "Complete the sentence with the correct form of **bevallen**: *Het _____ me heel goed hier.*",
    expectedOutputs: ["Het bevalt me heel goed hier."],
    allowedVariants: ["het bevalt me heel goed hier"],
    scoringMode: "exact",
    targetItemIds: ["item-bevalt-goed"],
    hint: "Use the present tense of bevallen with het.",
    explanation: "*Het* is singular, so add **-t** to *beval*. *Het bevalt me heel goed hier* means “I really like it here.”",
    skillId: "nl.lexis.chunks.bevallen",
    secondarySkillIds: ["nl.grammar.present_tense.regular"],
  },
  {
    id: "borrel-transfer",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "transfer",
    prompt: "Write 2–3 sentences in Dutch to your new neighbour.\n\n1. Ask **how they’re settling in**.\n2. Share **one thing about living here yourself**.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-wen-er-aan", "item-bevalt-goed"],
    requiredTerms: ["bevalt", "wennen"],
    hint: "Ask about the neighbourhood and say what you think of it.",
    tutorNote: "In Hoe bevalt je je nieuwe buurt?, the first je means to you and the second means your. Keep both pronouns even if a nearby adjective is misspelled. Never list this repeated je as an error. Hoe bevalt je nieuwe buurt? also works. Use ik vind without an extra t. Jij vindt and hij vindt are both correct. Wen je eraan? uses wennen correctly. Questions alone do not share a personal experience.",
    skillId: "nl.function.small_talk",
    secondarySkillIds: ["nl.lexis.chunks.wennen_aan", "nl.lexis.chunks.bevallen"],
  },
  {
    id: "borrel-speaking",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "production",
    interactionMode: "speak_response",
    prompt: `Your colleague asks **“Hoe bevalt het werk je tot nu toe?”**\n\nReply in Dutch mentioning **both** points.\n${borrelReplyGoals}`,
    ...borrelReply,
  },
  {
    id: "borrel-conversation",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "conversation",
    prompt: "Continue the borrel conversation. Your colleague will follow up — respond naturally over 4 turns.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    conversationConfig: {
      turns: 4,
      openingInstruction: "Open casually with a borrel greeting and ask how the learner is settling in, e.g. 'Hé! Hoe bevalt het je tot nu toe?' or 'Hoi! Wen je al een beetje aan alles?'",
      scenario: "You are a Dutch colleague at the office borrel, chatting with a new colleague. Follow their lead on how long they have worked here. Ask about their first impressions of the job and team. Use 'wennen aan' and 'bevallen' naturally in your questions and reactions.",
      suggestedResponses: [
        "Ja, ik wen er langzaam aan. Iedereen is erg aardig.",
        "Het bevalt me goed. Ik ben blij dat ik hier begonnen ben.",
      ],
    },
  },
  {
    id: "borrel-reflection",
    lessonId: "nl-b1-borrel-scenario-001",
    stepType: "reflection",
    prompt: "You've completed the scenario. Which phrases did you use most naturally? Note one thing you'd like to practise more.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-wen-er-aan", "item-twee-maanden-geleden", "item-went-snel", "item-bevalt-goed"],
  },
];

// ── Huisarts variant 1 exercises (A2, simple symptom) ────────────────────────

const huisartsV1Exercises: Exercise[] = [
  {
    id: "huisarts-v1-instruct",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "instruct",
    prompt: "Read the situation, then attempt the conversation.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "De situatie",
        body: "You feel unwell. You phone the GP surgery (huisartsenpraktijk) to describe how you feel. Keep it short and clear.",
        exampleText: "Receptionist: 'Goedemiddag, huisartsenpraktijk Van den Berg. Waarmee kan ik u helpen?'",
      },
      {
        title: "Wat je wilt zeggen",
        body: "You want to say what is wrong. Use simple short sentences like 'Ik heb koorts' or 'Ik voel me niet goed'.",
        exampleText: "Ik heb koorts. Ik voel me niet goed.",
      },
    ],
  },
  {
    id: "huisarts-v1-production",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "production",
    prompt: "The receptionist says: **'Waarmee kan ik u helpen?'** — respond in Dutch with one or two simple symptom sentences.",
    expectedOutputs: ["Ik heb koorts en ik voel me niet goed."],
    allowedVariants: ["ik heb koorts", "ik voel me niet goed", "ik ben verkouden", "mijn voet doet pijn"],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.ik_heb_koorts",
      "nl.scenario.huisarts.chunk.ik_voel_me_niet_goed",
    ],
    hint: "Use simple sentences. Start with 'Ik heb…' or 'Ik ben…' or 'Mijn … doet pijn'.",
    skillId: "nl.function.describe_health",
    secondarySkillIds: ["nl.register.formal_u"],
  },
  {
    id: "huisarts-v1-feedback",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "feedback",
    prompt: "Herzie je vorige antwoord met deze feedback.",
    expectedOutputs: ["revised"],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
  },
  {
    id: "huisarts-v1-focus-on-form",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "focus_on_form",
    prompt: "Schrijf zinnen met **'ik heb'** + symptoom. Translate: *I have a fever.* → ___",
    expectedOutputs: ["Ik heb koorts."],
    allowedVariants: ["ik heb koorts"],
    scoringMode: "variant",
    targetItemIds: ["nl.scenario.huisarts.chunk.ik_heb_koorts"],
    hint: "Pattern: Ik heb + symptom noun (koorts, hoofdpijn, buikpijn).",
    skillId: "nl.function.describe_health",
  },
  {
    id: "huisarts-v1-controlled-practice",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "controlled_practice",
    prompt: "Vul in: 'Mijn voet ___ pijn.' (Which verb form?)",
    expectedOutputs: ["doet"],
    allowedVariants: ["doet"],
    scoringMode: "variant",
    targetItemIds: ["nl.scenario.huisarts.chunk.mijn_voet_doet_pijn"],
    hint: "Use the 3rd-person singular of 'doen'.",
    skillId: "nl.function.describe_health",
  },
  {
    id: "huisarts-v1-transfer",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "transfer",
    prompt: "Now write a short text message to a Dutch friend explaining you can't meet today because you feel unwell. 2 short sentences.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["nl.scenario.huisarts.chunk.ik_voel_me_niet_goed"],
    requiredTerms: ["voel", "niet goed"],
    hint: "Try 'ik voel me niet goed' as your core phrase.",
    skillId: "nl.function.describe_health",
  },
  {
    id: "huisarts-v1-speaking",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "production",
    interactionMode: "speak_response",
    prompt: "The receptionist asks: **'Waarmee kan ik u helpen?'** — now answer aloud with two short symptom sentences.",
    expectedOutputs: ["Ik heb koorts. Ik voel me niet goed."],
    allowedVariants: ["ik heb koorts", "ik voel me niet goed", "ik ben verkouden"],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.ik_heb_koorts",
      "nl.scenario.huisarts.chunk.ik_voel_me_niet_goed",
    ],
  },
  {
    id: "huisarts-v1-conversation",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "conversation",
    prompt: "Continue with the receptionist. They will ask one or two simple follow-up questions about your symptoms — respond naturally.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    conversationConfig: {
      turns: 3,
      openingInstruction: "Open with a reception greeting and ask what the problem is, e.g. 'Goedemorgen, waarmee kan ik u helpen?' or 'Goedemiddag, heeft u een klacht?'",
      scenario: "You are the receptionist at a GP surgery. The learner has just called to report a simple symptom. Ask one or two short follow-up questions in Dutch — how long they have felt this way, and whether they can come in today. Keep your language very simple (A2 level).",
      suggestedResponses: [
        "Ik heb sinds gisteren koorts.",
        "Ja, ik kan vandaag komen.",
      ],
    },
  },
  {
    id: "huisarts-v1-reflection",
    lessonId: "nl-a2-huisarts-scenario-v1",
    stepType: "reflection",
    prompt: "Scenario complete. Which simple complaint phrase felt most natural? Which one will you remember tomorrow?",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.ik_heb_koorts",
      "nl.scenario.huisarts.chunk.mijn_voet_doet_pijn",
      "nl.scenario.huisarts.chunk.ik_ben_verkouden",
      "nl.scenario.huisarts.chunk.ik_voel_me_niet_goed",
    ],
  },
];

// ── Huisarts scenario exercises ───────────────────────────────────────────────

const huisartsExercises: Exercise[] = [
  {
    id: "huisarts-instruct",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "instruct",
    prompt: "Read the situation, then attempt the conversation.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "De situatie",
        body: "You call the GP surgery (huisartsenpraktijk). The receptionist picks up and asks how they can help you.",
        exampleText: "Receptionist: 'Goedemiddag, huisartsenpraktijk Van den Berg. Waarmee kan ik u helpen?'",
      },
      {
        title: "Wat je wilt zeggen",
        body: "You want to make an appointment. You've had a headache for a week and it won't go away.",
        exampleText: "Ik wil een afspraak maken. Ik heb al een week last van hoofdpijn.",
      },
    ],
  },
  {
    id: "huisarts-production",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "production",
    prompt: "The receptionist says: **'Waarmee kan ik u helpen?'** — respond in Dutch. Request an appointment and explain your symptoms.",
    expectedOutputs: ["Ik wil een afspraak maken. Ik heb last van hoofdpijn en het gaat maar niet over."],
    allowedVariants: ["afspraak maken", "last van hoofdpijn", "gaat niet over", "al een week"],
    scoringMode: "rubric",
    targetItemIds: ["item-afspraak-maken", "item-last-van", "item-gaat-niet-over"],
    hint: "Use 'ik wil een afspraak maken' and describe your complaint.",
    skillId: "nl.function.describe_health",
    secondarySkillIds: ["nl.function.make_appointment", "nl.register.formal_u"],
  },
  {
    id: "huisarts-feedback",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "feedback",
    prompt: "Here is feedback on your response.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
  },
  {
    id: "huisarts-focus-on-form",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "focus_on_form",
    prompt: "Practise the **last hebben van** construction. Rewrite: *Ik ben ziek van hoofdpijn.* → **Ik heb ___**",
    expectedOutputs: ["Ik heb last van hoofdpijn.", "Ik heb last van mijn hoofd."],
    allowedVariants: ["ik heb last van hoofdpijn", "ik heb er last van"],
    scoringMode: "variant",
    targetItemIds: ["item-last-van"],
    hint: "The structure is: Ik heb last van + [complaint noun].",
    skillId: "nl.lexis.chunks.last_hebben_van",
    secondarySkillIds: ["nl.grammar.er_construction"],
  },
  {
    id: "huisarts-controlled-practice",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "controlled_practice",
    prompt: "Fill in the placeholder pronoun (the complaint was already mentioned): 'Ik heb _____ al een week last van.'",
    expectedOutputs: ["Ik heb er al een week last van."],
    allowedVariants: ["er al een week last van"],
    scoringMode: "variant",
    targetItemIds: ["item-al-een-week"],
    hint: "Use 'er' as a placeholder for the complaint you already named.",
    skillId: "nl.lexis.chunks.last_hebben_van",
    secondarySkillIds: ["nl.lexis.chunks.al_duration", "nl.grammar.er_construction"],
  },
  {
    id: "huisarts-transfer",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "transfer",
    prompt: "You're helping a friend draft a message to their dentist (tandarts) in Dutch. Write 2–3 sentences requesting an appointment and explaining they've had tooth pain for several days.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-afspraak-maken", "item-last-van"],
    requiredTerms: ["afspraak", "last van"],
    hint: "Transfer the 'afspraak maken' and 'last hebben van' chunks to a new context.",
    skillId: "nl.function.make_appointment",
    secondarySkillIds: ["nl.lexis.chunks.last_hebben_van", "nl.register.formal_u"],
  },
  {
    id: "huisarts-speaking",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "production",
    interactionMode: "speak_response",
    prompt: "The receptionist asks: **'Waarmee kan ik u helpen?'** — now answer aloud: request an appointment and describe your symptoms.",
    expectedOutputs: ["Ik wil een afspraak maken. Ik heb last van hoofdpijn."],
    allowedVariants: ["afspraak maken", "last van", "gaat niet over"],
    scoringMode: "rubric",
    targetItemIds: ["item-afspraak-maken", "item-last-van"],
  },
  {
    id: "huisarts-conversation",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "conversation",
    prompt: "Continue with the receptionist. They will ask follow-up questions — respond naturally over 4 turns.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    conversationConfig: {
      turns: 4,
      openingInstruction: "Open with a reception greeting and ask for details, e.g. 'Goedemorgen! U belde over een klacht — kunt u mij daar iets meer over vertellen?' or 'Dag, waarmee kan ik u helpen?'",
      scenario: "You are the receptionist at a GP surgery. The learner is calling to report a complaint. Confirm that you've heard their symptom, then ask follow-up questions in Dutch: when it started and how severe it is. Encourage the learner to use 'last hebben van' and related vocabulary naturally.",
      suggestedResponses: [
        "Ja, het gaat maar niet over. Ik heb er al een week last van.",
        "Het begon vorige week maandag. Ik heb pijn aan de rechterkant van mijn hoofd.",
      ],
    },
  },
  {
    id: "huisarts-reflection",
    lessonId: "nl-b1-huisarts-scenario-001",
    stepType: "reflection",
    prompt: "Scenario complete. Which medical phrases felt natural? Note one that still needs practice.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-afspraak-maken", "item-last-van", "item-al-een-week", "item-gaat-niet-over"],
  },
];

// ── Huisarts variant 3 exercises (B1, referral & test results) ───────────────

const huisartsV3Exercises: Exercise[] = [
  {
    id: "huisarts-v3-instruct",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "instruct",
    prompt: "Read the situation, then attempt the conversation.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "De situatie",
        body: "The GP has done a blood test (bloedonderzoek) for you. You phone the surgery to discuss the results and ask about a referral to a specialist.",
        exampleText: "Receptionist: 'Huisartsenpraktijk Van den Berg. Waarmee kan ik u helpen?'",
      },
      {
        title: "Wat je wilt zeggen",
        body: "You want to discuss the results of your blood test, request a referral to the specialist, and check whether your prescription is ready to pick up.",
        exampleText: "Ik wil de uitslag van mijn bloedonderzoek bespreken en graag een doorverwijzing naar de specialist.",
      },
    ],
  },
  {
    id: "huisarts-v3-production",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "production",
    prompt: "The receptionist says: **'Waarmee kan ik u helpen?'** — respond in Dutch. Mention the blood test results AND request a referral.",
    expectedOutputs: ["Ik wil graag de uitslag van mijn bloedonderzoek bespreken en een doorverwijzing naar de specialist."],
    allowedVariants: ["uitslag bespreken", "doorverwijzing naar de specialist", "bloedonderzoek"],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.uitslag_bespreken",
      "nl.scenario.huisarts.chunk.doorverwijzing_naar_specialist",
    ],
    hint: "Combine 'uitslag bespreken' with 'doorverwijzing naar de specialist'. Mention which test (bloedonderzoek).",
    skillId: "nl.function.make_appointment",
    secondarySkillIds: ["nl.register.formal_u"],
  },
  {
    id: "huisarts-v3-feedback",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "feedback",
    prompt: "Herzie je vorige antwoord met deze feedback.",
    expectedOutputs: ["revised"],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
  },
  {
    id: "huisarts-v3-focus-on-form",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "focus_on_form",
    prompt: "Schrijf een zin met **'doorverwijzing naar'** + specialist. Translate: *I would like a referral to a cardiologist.* → ___",
    expectedOutputs: ["Ik wil graag een doorverwijzing naar een cardioloog."],
    allowedVariants: ["doorverwijzing naar een cardioloog", "doorverwijzing naar de cardioloog"],
    scoringMode: "variant",
    targetItemIds: ["nl.scenario.huisarts.chunk.doorverwijzing_naar_specialist"],
    hint: "Pattern: doorverwijzing naar + (de/een) + specialist.",
    skillId: "nl.function.make_appointment",
    secondarySkillIds: ["nl.register.formal_u"],
  },
  {
    id: "huisarts-v3-controlled-practice",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "controlled_practice",
    prompt: "Vul in met het separable verb: 'Kan ik mijn recept ___?' (pick up)",
    expectedOutputs: ["ophalen"],
    allowedVariants: ["ophalen"],
    scoringMode: "variant",
    targetItemIds: ["nl.scenario.huisarts.chunk.recept_ophalen"],
    hint: "Separable verb 'ophalen' — at end of the clause as an infinitive after a modal.",
    skillId: "nl.grammar.separable_verbs",
  },
  {
    id: "huisarts-v3-transfer",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "transfer",
    prompt: "Write a short formal email to the GP requesting a written referral letter (verwijsbrief) for an MRI scan because your symptoms persist. Use 3–4 sentences in 'u'-register.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["nl.scenario.huisarts.chunk.doorverwijzing_naar_specialist"],
    requiredTerms: ["doorverwijzing", "MRI"],
    hint: "Transfer 'doorverwijzing naar de specialist' to a written email context. Stay formal.",
    skillId: "nl.function.make_appointment",
    secondarySkillIds: ["nl.register.formal_u"],
  },
  {
    id: "huisarts-v3-speaking",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "production",
    interactionMode: "speak_response",
    prompt: "The receptionist asks: **'Waarmee kan ik u helpen?'** — now answer aloud: discuss the results AND ask for a referral.",
    expectedOutputs: ["Ik wil de uitslag van mijn bloedonderzoek bespreken en een doorverwijzing naar de specialist."],
    allowedVariants: ["uitslag bespreken", "doorverwijzing", "bloedonderzoek"],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.uitslag_bespreken",
      "nl.scenario.huisarts.chunk.doorverwijzing_naar_specialist",
    ],
  },
  {
    id: "huisarts-v3-conversation",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "conversation",
    prompt: "Continue with the receptionist. They will ask which specialist you need and when you'd like to come in — handle the back-and-forth over 4 turns.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    conversationConfig: {
      turns: 4,
      openingInstruction: "Open with a formal reception greeting confirming the call's purpose, e.g. 'Goedemiddag, u spreekt met de praktijk. U belde over uw testuitslag?' or 'Goedemorgen! U wilt graag een doorverwijzing bespreken?'",
      scenario: "You are the receptionist at a GP surgery. The learner has called to discuss blood test results and request a specialist referral. Confirm the test result, ask which specialist they need and why, and propose an appointment slot. Speak formal Dutch using 'u' throughout.",
      suggestedResponses: [
        "Ik wil graag een doorverwijzing naar de internist, want ik heb al weken vermoeidheidsklachten.",
        "Donderdagmiddag zou goed uitkomen, dank u wel.",
      ],
    },
  },
  {
    id: "huisarts-v3-reflection",
    lessonId: "nl-b1-huisarts-scenario-v3",
    stepType: "reflection",
    prompt: "Scenario complete. Which specialist-vocabulary chunk felt most useful? Which still needs more practice?",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [
      "nl.scenario.huisarts.chunk.doorverwijzing_naar_specialist",
      "nl.scenario.huisarts.chunk.uitslag_bespreken",
      "nl.scenario.huisarts.chunk.recept_ophalen",
      "nl.scenario.huisarts.chunk.bloedonderzoek_nodig",
    ],
  },
];

// ── Diner scenario exercises ──────────────────────────────────────────────────

const dinerExercises: Exercise[] = [
  {
    id: "diner-instruct",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "instruct",
    prompt: "Read the situation, then attempt the conversation.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "exact",
    targetItemIds: [],
    instructCards: [
      {
        title: "De situatie",
        body: "You're at a Sunday dinner with your Dutch partner's family. An aunt asks how long you've been living in the Netherlands.",
        exampleText: "Tante: 'Hoe lang woon je al in Nederland?'",
      },
      {
        title: "Wat je wilt zeggen",
        body: "You've been here three years, you're slowly getting used to things, and you're starting to feel at home.",
        exampleText: "Ik woon hier al drie jaar. Ik ben langzaam aan het wennen.",
      },
    ],
  },
  {
    id: "diner-production",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "production",
    prompt: "The aunt asks: **'Hoe lang woon je al in Nederland?'** — respond in Dutch. Say how long you've been here and share how you're finding it.",
    expectedOutputs: ["Ik woon hier al drie jaar. Ik ben langzaam aan het wennen en ik vind het hier heel fijn."],
    allowedVariants: ["al drie jaar", "aan het wennen", "vind het hier", "steeds beter"],
    scoringMode: "rubric",
    targetItemIds: ["item-woon-al-drie-jaar", "item-langzaam-wennen", "item-vind-het-fijn"],
    hint: "Tell her how long you've been here and something about how you're settling in.",
    skillId: "nl.function.express_duration",
    secondarySkillIds: ["nl.function.express_progress", "nl.lexis.chunks.al_duration"],
  },
  {
    id: "diner-feedback",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "feedback",
    prompt: "Here is feedback on your response.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
  },
  {
    id: "diner-focus-on-form",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "focus_on_form",
    prompt: "Practise the **progressive construction** with *aan het*. Rewrite: *Ik word langzaam gewend.* → **Ik ben ___**",
    expectedOutputs: ["Ik ben langzaam aan het wennen.", "Ik ben aan het wennen."],
    allowedVariants: ["ik ben langzaam aan het wennen", "ik ben aan het wennen"],
    scoringMode: "variant",
    targetItemIds: ["item-langzaam-wennen"],
    hint: "The progressive: zijn + aan het + infinitive.",
    skillId: "nl.grammar.progressive.aan_het",
    secondarySkillIds: ["nl.lexis.chunks.wennen_aan"],
  },
  {
    id: "diner-controlled-practice",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "controlled_practice",
    prompt: "Complete with **steeds + comparative**: 'Ik merk dat het _____ beter gaat.'",
    expectedOutputs: ["Ik merk dat het steeds beter gaat."],
    allowedVariants: ["ik merk dat het steeds beter gaat"],
    scoringMode: "exact",
    targetItemIds: ["item-steeds-beter"],
    hint: "'Getting better and better' uses steeds + comparative in Dutch.",
    skillId: "nl.grammar.comparative.steeds",
    secondarySkillIds: ["nl.grammar.word_order.subordinate_verb_final"],
  },
  {
    id: "diner-transfer",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "transfer",
    prompt: "You're writing a short message on a Dutch expat forum about your experience living in the Netherlands. Write 3–4 sentences describing how long you've been here, how you're adjusting, and what you like about it.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-woon-al-drie-jaar", "item-steeds-beter", "item-vind-het-fijn"],
    requiredTerms: ["al", "wennen", "vind"],
    hint: "Use al + duration in present tense, aan het wennen, and vind het fijn.",
    skillId: "nl.function.express_duration",
    secondarySkillIds: ["nl.function.express_progress", "nl.lexis.chunks.al_duration"],
  },
  {
    id: "diner-speaking",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "production",
    interactionMode: "speak_response",
    prompt: "The aunt asks: **'Hoe lang woon je al in Nederland?'** — now answer aloud: say how long you've been here and how you're settling in.",
    expectedOutputs: ["Ik woon hier al drie jaar. Ik ben langzaam aan het wennen."],
    allowedVariants: ["al drie jaar", "aan het wennen", "vind het hier fijn"],
    scoringMode: "rubric",
    targetItemIds: ["item-woon-al-drie-jaar", "item-langzaam-wennen"],
  },
  {
    id: "diner-conversation",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "conversation",
    prompt: "Continue the family dinner conversation. The aunt will ask follow-up questions — respond naturally over 4 turns.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: [],
    conversationConfig: {
      turns: 4,
      openingInstruction: "Open with a warm aunt greeting and ask one question about the learner's life here, e.g. 'Zo, fijn je eindelijk te ontmoeten! Hoe gaat het met je in Nederland?' or 'Hallo liefje! Vertel eens, hoe bevalt het je hier?'",
      scenario: "You are a warm Dutch aunt at a Sunday family dinner. The learner is your niece or nephew's partner who moved to the Netherlands recently. Ask about their work, their neighbourhood, and what they miss about home. Be curious and welcoming.",
      suggestedResponses: [
        "Ja, ik merk dat het steeds beter gaat. Ik vind het hier heel fijn.",
        "Ik werk als verpleegkundige. Het is soms zwaar, maar ik leer elke dag bij.",
      ],
    },
  },
  {
    id: "diner-reflection",
    lessonId: "nl-b1-diner-scenario-001",
    stepType: "reflection",
    prompt: "Scenario complete. Which phrases came most naturally in the family setting? Note one you'd like to practise more.",
    expectedOutputs: [],
    allowedVariants: [],
    scoringMode: "rubric",
    targetItemIds: ["item-woon-al-drie-jaar", "item-langzaam-wennen", "item-steeds-beter", "item-vind-het-fijn"],
  },
];

const scenarioExercises: Exercise[] = [
  ...borrelExercises,
  ...huisartsV1Exercises,
  ...huisartsExercises,
  ...huisartsV3Exercises,
  ...dinerExercises,
];

const _withContentMeta = (e: Exercise): Exercise => ({ ...e, contentVersion: e.contentVersion ?? 1, languageId: e.languageId ?? DEFAULT_LANGUAGE_ID });

export const errorProfiles: ErrorProfile[] = [
  { id: "err-1", userId: DEMO_USER_ID, errorType: "verb_form", frequency: 3, recentExamples: ["Ik heb gisteren naar de winkel gaan."] },
  { id: "err-2", userId: DEMO_USER_ID, errorType: "word_order", frequency: 2, recentExamples: ["Gisteren ik ben thuis gebleven."] }
];

export const allLessons: Lesson[] = [a1RevisionLesson, ...lessons, conversationLesson, ...scenarioLessons];

export const allExercises: Exercise[] = [
  ...exercises,
  ...a1RevisionExercises.map(_withContentMeta),
  ...conversationExercises.map(_withContentMeta),
  ...bridgeConversationExercises.map(_withContentMeta),
  ...b1Ch1ConversationExercises.map(_withContentMeta),
  ...lessonConversationExercises.map(_withContentMeta),
  ...scenarioExercises.map(_withContentMeta),
  _withContentMeta(pronunciationConversationExercise),
];
