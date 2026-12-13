export const repair = {
  prompt: {
    verb_form: "Check the verb form — does the tense or auxiliary match the context?",
    word_order: "Review Dutch word order: the verb goes in position 2 in main clauses.",
    article: "Check the article (de/het) for this noun.",
    spelling: "Check the spelling carefully.",
    register: "Consider whether the level of formality matches the context.",
    vocabulary: "Is there a more natural Dutch word or phrase for this meaning?",
    de_het: "Check whether this noun takes 'de' or 'het'.",
    negation: "Review where 'niet' or 'geen' should go in this sentence.",
    conjunction_word_order: "After a subordinating conjunction, the verb goes to the end of the clause.",
    separable_verb: "Remember that separable verbs split in main clauses — the prefix goes to the end.",
    other: "Review this part of your answer carefully.",
  },
  severity: {
    high: "High priority",
    medium: "Worth noting",
    low: "Minor",
  },
  allGood: "Good — nothing major to fix.",
  seenBefore: "{count, plural, one{You've made this mistake once before.} other{You've made this mistake # times before.}}",
  button: {
    noted: "I’ve noted this — retry",
    showNatural: "Show me the natural version",
    continue: "Continue",
  },
  naturalVersion: {
    label: "Natural version",
  },
} as const;
