// Steering prompt passed to OpenAI's transcription endpoint as the `prompt`
// field. The transcription model underweights the `language` parameter for
// short clips and drifts to Afrikaans (a very close language) — e.g. "Ek" for "Ik",
// "asseblief" for "alstublieft", "hoofpyn" for "hoofdpijn". Seeding the request
// with representative Dutch text and orthography biases it back to Dutch.
//
// The text is sample Dutch in this app's domain (greetings, appointments,
// symptoms), which is how transcription `prompt` steering is meant to be used —
// it primes vocabulary and spelling, it is not an instruction.
export const prompt = {
  name: "transcription-steer",
  version: 1,
  modelFamily: "openai" as const,
  targetLanguage: "nl" as const,
  cefrBand: "all" as const,
  template: [
    "Dit is Nederlands, geen Afrikaans.",
    "Voorbeelden: Goedemorgen, ik wil graag een afspraak maken.",
    "Ik heb al een paar dagen last van hoofdpijn.",
    "Alstublieft, dank u wel, ik voel me niet goed.",
  ].join(" "),
} as const;
