// Content regressions: each row is a lesson-content mistake found while
// walking the lessons in the app (sweeps of 2026-12-12 and 2026-12-13).
// A row pins the corrected value and the wrong value it replaced, so a later
// content edit cannot quietly bring the mistake back. Add a row whenever a
// content bug is fixed.
import { describe, it, expect } from "vitest";
import { initialState } from "@/lib/data";

interface ContentRegression {
  id: string;
  why: string;
  /** Answers the step must accept (case-insensitive, exact entries). */
  accepts?: string[];
  /** Answers the step must not list as correct. */
  rejects?: string[];
  promptIncludes?: string[];
  promptExcludes?: string[];
  passageIncludes?: string[];
  passageExcludes?: string[];
  hasTutorNote?: boolean;
  titleExcludes?: string[];
}

const ROWS: ContentRegression[] = [
  // ── A1/A2: answer keys checked against their reading texts ──
  { id: "lesson-intro-greetings-comprehension_task", why: "a Dutch question takes a Dutch answer", accepts: ["ochtend"], rejects: ["morning"] },
  { id: "lesson-a1-home-description-noticing", why: "'er is' alone is half of the two constructions asked for", accepts: ["er zijn", "er is geen"], rejects: ["er is"] },
  { id: "lesson-a1-word-order-input", why: "the writer has breakfast first, not coffee, and the text never names him Mehmet", accepts: ["ontbijt"], rejects: ["koffie"], promptExcludes: ["Mehmet"] },
  { id: "lesson-a2-hebben-comprehension_task", why: "'saai' is Tom's opinion, not what he did", accepts: ["thuis gewerkt"], rejects: ["saai"] },
  { id: "lesson-a2-mediation-input", why: "the question must match the text: Amara works in Utrecht", accepts: ["Utrecht"], rejects: ["Utrecht verhuisd"], promptIncludes: ["Waar werkt Amara?"] },
  { id: "lesson-bridge-opinion-comprehension_task", why: "the question asks for a time; 'langer open' is not one", accepts: ["tot 21:00"], rejects: ["langer open"] },

  // ── B1 chapter 1 ──
  { id: "lesson-b1-ipa-noticing", why: "the verb after 'mijn droom is om' is part of the answer", accepts: ["mijn droom is om", "te beginnen"] },
  { id: "lesson-b1-mediation-retrieval", why: "no unfillable [Naam] placeholder", promptExcludes: ["[Naam]"], promptIncludes: ["Thomas"] },

  // ── B1 chapter 2: work ──
  { id: "lesson-b1-work-controlled_practice", why: "the chapter's B1 point is vanwege + noun versus omdat + clause, not conjugating werken", accepts: ["omdat"], rejects: ["werk"], promptIncludes: ["vanwege of omdat"], hasTutorNote: true },
  { id: "lesson-b1-work-comprehension_task", why: "the days were already given away by the recall step; ask what he does", accepts: ["op kantoor"], rejects: ["maandag", "dinsdag"] },

  // ── B1 chapter 3: services ──
  { id: "lesson-b1-services-controlled_practice", why: "the formal version needs both kunt u and uw; the old task could be copied from the text", accepts: ["Kunt u uw naam hier invullen?"], rejects: ["Heeft u een afspraak?"], hasTutorNote: true },
  { id: "lesson-b1-services-noticing", why: "'meld' alone is not the polite imperative the question asks about", accepts: ["meld u aan"], rejects: ["meld"] },
  { id: "lesson-b1-services-comprehension_task", why: "'ja' alone does not say when it is open", accepts: ["van 9 tot 12"], rejects: ["ja", "zaterdag open"] },
  { id: "lesson-b1-services-retrieval", why: "instructions in Dutch", promptExcludes: ["Recall"], promptIncludes: ["de balie"] },

  // ── B1 chapter 4: health ──
  { id: "lesson-b1-health-comprehension_task", why: "the patient gives preferred days, not a reason; 'liefst' is not an answer", accepts: ["maandag of dinsdag"], rejects: ["liefst", "voorkeur"] },
  { id: "lesson-b1-health-noticing", why: "'prima' and 'goedemiddag' do not check whether a request is possible", accepts: ["kan dat"], rejects: ["prima", "goedemiddag"] },
  { id: "lesson-b1-health-focus_on_form", why: "the focus is the infinitive at the end after moet, not a wil/moet contrast the text never makes", accepts: ["verzetten"], rejects: ["wil", "moet"] },
  { id: "lesson-b1-health-controlled_practice", why: "a polite question with u takes kunt, and the infinitive goes last", accepts: ["Kunt", "verzetten"], rejects: ["moet"], hasTutorNote: true },

  // ── B1 chapter 5: transport ──
  { id: "lesson-b1-transport-input", why: "the OV-chipkaart is not the action asked for; 'bij het instappen' needs the article", accepts: ["inchecken"], rejects: ["OV-chipkaart"], passageIncludes: ["bij het instappen", "bij het uitstappen"], passageExcludes: ["bij instappen"] },
  { id: "lesson-b1-transport-focus_on_form", why: "'reisadvies' is a het-word ('uit het reisadvies')", promptExcludes: ["uit de reisadvies"] },
  { id: "lesson-b1-transport-controlled_practice", why: "learner instructions say je, and 'bij het instappen' needs the article", accepts: ["inchecken", "uitchecken"], promptIncludes: ["bij het instappen"] },

  // ── B1 chapter 6: learning ──
  { id: "lesson-b1-learning-comprehension_task", why: "'niet altijd makkelijk' does not answer the question", accepts: ["naast mijn werk"], rejects: ["niet altijd makkelijk"] },
  { id: "lesson-b1-learning-focus_on_form", why: "the old prompt contained its own answer ('naast')", accepts: ["werk"], rejects: ["naast"] },
  { id: "lesson-b1-learning-controlled_practice", why: "practise the perfect (heb … gehaald), not any number", accepts: ["heb", "gehaald"], rejects: ["twee", "drie"] },
  { id: "lesson-b1-learning-retrieval", why: "the recall prompt gave away the definition it asked for", promptExcludes: ["een studie of cursus om een beroep te leren"] },

  // ── B1 chapter 7: media ──
  { id: "lesson-b1-media-controlled_practice", why: "the singular 'noemt' could be copied from the text; the plural makes the learner conjugate", accepts: ["noemen"], rejects: ["noemt"] },
  { id: "lesson-b1-media-comprehension_task", why: "'financiering' and 'meerdere bronnen' alone do not answer the question", accepts: ["transparant"], rejects: ["financiering", "meerdere bronnen"] },

  // ── Later B1 chapters: answer keys checked against their texts ──
  { id: "lesson-b1-conflict-comprehension_task", why: "'presentatie' alone does not say who was going to do it", accepts: ["Thomas"], rejects: ["presentatie", "zou doen"] },
  { id: "lesson-b1-conflict-controlled_practice", why: "'Herschrijf directer' means 'rewrite more directly', the opposite of the task; 'misschien' alone skips the phrase asked for", rejects: ["misschien"], promptExcludes: ["directer"], promptIncludes: ["het lijkt erop dat"], hasTutorNote: true },
  { id: "lesson-b1-opinion-controlled_practice", why: "'___ mij' → 'Volgens' was nearly a copy of the text; the B1 point is the verb at the end after 'ik vind dat'", rejects: ["Volgens"], promptIncludes: ["Ik vind dat"], hasTutorNote: true },
  { id: "lesson-b1-professional-controlled_practice", why: "'Ik ___ in 2021 ___' copied the text's 'Ik ben in 2019 afgestudeerd'; third person makes the learner choose 'is'", accepts: ["is", "afgestudeerd"], rejects: ["ben"], hasTutorNote: true },
  { id: "lesson-b1-future-controlled_practice", why: "the prompt named its own answer ('Gebruik … ik ben van plan')", accepts: ["zijn", "plan"], promptExcludes: ["ik ben van plan"] },
  { id: "lesson-b1-learning-controlled_practice", why: "'mijn diploma gehaald' could be copied from the text", promptIncludes: ["rijbewijs"], promptExcludes: ["diploma"] },
  { id: "lesson-b1-institutions-controlled_practice", why: "'Neem uw paspoort mee' was in the letter; a new noun makes the learner build the separable imperative", accepts: ["Neem", "mee"], promptExcludes: ["uw paspoort"], hasTutorNote: true },
  { id: "lesson-b1-institutions-comprehension_task", why: "a two-part question needs an answer that gives both ways", accepts: ["via de website van de IND of persoonlijk bij de balie"] },
  { id: "lesson-b1-rights-focus_on_form", why: "'Het maandsalaris ___ € 2.400' was a copy of the contract", accepts: ["bedraagt"], promptExcludes: ["2.400"] },
  { id: "lesson-b1-culture-focus_on_form", why: "'zijn gebouwd' is the perfect passive, not the past ('werden gebouwd'), and could be copied from the text", accepts: ["werden"], rejects: ["zijn"] },
  { id: "lesson-b1-culture-controlled_practice", why: "'is opgericht' was labelled 'passief verleden tijd'; the past passive is 'werd'", accepts: ["werd", "geopend"], rejects: ["is", "opgericht"], hasTutorNote: true },
  { id: "lesson-b1-culture-input", why: "the title said 'Het Grachtengordel'; it is de grachtengordel", titleExcludes: ["Het Grachtengordel"] },
  { id: "lesson-b1-environment-controlled_practice", why: "'Een duurzame wijk' was in the petition; the de/het contrast is the real B1 point", accepts: ["duurzame", "duurzaam"], promptIncludes: ["gebied"], hasTutorNote: true },
  { id: "lesson-b1-integration-transfer", why: "the situation card is not an article", promptExcludes: ["artikel"] },
  { id: "lesson-b1-rights-controlled_practice", why: "'De werknemer heeft recht op' could be copied from the contract; first person makes the learner conjugate", accepts: ["heb"], rejects: ["heeft"] },
  { id: "lesson-b1-rights-noticing", why: "'wordt uitbetaald' is not in the contract text", accepts: ["bedraagt", "heeft recht op"], rejects: ["wordt uitbetaald"] },
  { id: "lesson-b1-environment-noticing", why: "the demands themselves are not the words that open the request", accepts: ["wij vragen de gemeente om"], rejects: ["meer zonnepanelen", "betere fietsinfrastructuur"] },
];

const byId = new Map(initialState.exercises.map((e) => [e.id, e]));
const lower = (xs: string[]) => xs.map((x) => x.toLowerCase());

describe("content regressions: corrected lesson content stays corrected", () => {
  it.each(ROWS)("$id: $why", (row) => {
    const ex = byId.get(row.id);
    expect(ex, `exercise ${row.id} no longer exists; move this row to its replacement`).toBeDefined();
    const outputs = lower(ex!.expectedOutputs);
    for (const a of row.accepts ?? []) expect(outputs, `should accept "${a}"`).toContain(a.toLowerCase());
    for (const r of row.rejects ?? []) expect(outputs, `should not accept "${r}"`).not.toContain(r.toLowerCase());
    for (const p of row.promptIncludes ?? []) expect(ex!.prompt).toContain(p);
    for (const p of row.promptExcludes ?? []) expect(ex!.prompt).not.toContain(p);
    for (const p of row.passageIncludes ?? []) expect(ex!.passageText ?? "").toContain(p);
    for (const p of row.passageExcludes ?? []) expect(ex!.passageText ?? "").not.toContain(p);
    for (const t of row.titleExcludes ?? []) expect(ex!.passageMeta?.title ?? "").not.toContain(t);
    if (row.hasTutorNote) expect(ex!.tutorNote, "the grader needs its note for this step").toBeTruthy();
  });
});
