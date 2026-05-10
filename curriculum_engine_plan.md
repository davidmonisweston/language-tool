# Development Plan for an Evidence-Based Language Tutor Curriculum Engine

> Working artifact for the language-tool project. Targets a software-implementable curriculum system (not a single course) capable of generating, validating, sequencing, reviewing and shipping curriculum across reading, listening, speaking and writing for multiple target languages.
>
> Evidence labels: **[Strong]** = converging meta-analytic / canonical-framework support; **[Moderate]** = consensus or limited replication; **[Weak]** = single-study or theoretical; **[Design]** = engineering inference, not literature. Citations of named authors are drawn from the four evidence briefs prepared for this plan; items flagged [V] need a librarian verification pass before publication.

---

## 1. Executive Summary

The product is a curriculum *engine*, not a curriculum. Its job is to produce, version and serve learner-facing materials whose quality is governed by automated and human pedagogical checks rather than by the taste of an individual author. The engine treats each lesson as a structured artifact derived from explicit objectives (CEFR can-do descriptors), produced through a generation-and-review pipeline, scheduled adaptively for each learner against an evidence-grounded learner model, and evaluated against learning gain — not engagement metrics.

**Design thesis.** Four propositions drive every design decision below:

1. **Productive retrieval, integrated skills, focused feedback, and cumulative spaced review** are the highest-leverage pedagogical mechanics that mainstream apps systematically under-build [Strong]. The engine treats them as defaults, not features.
2. **CEFR can-do descriptors** (Companion Volume 2020, including the four modes: reception, production, interaction, mediation) are the unit of objective; everything (texts, items, rubrics, telemetry, mastery) traces to a descriptor [Strong].
3. **LLM generation is necessary for scale, but not trustworthy unsupervised**: the pipeline must constrain LLMs with curriculum-grounded rubrics, rule references, calibration sets and dialect controls, with adversarial-review and human gates on shipped content [Moderate].
4. **The engine optimises learning gain per active hour, validated by external instruments** at intake and at intervals; engagement metrics are guardrails, not targets [Strong on principle, Moderate on implementability].

The deliverable is a system implementable incrementally: an MVP can ship with a single language, a small descriptor set, a constrained exercise taxonomy, and a thin learner model — provided that the engine's *interfaces* and *quality gates* are correctly shaped from the start so that scope can grow without architectural rework.

---

## 2. Evidence Base

| # | Evidence area | Key finding | Strength | Design implication | Source(s) |
|---|---|---|---|---|---|
| 1 | Effective learning techniques | Practice testing & distributed practice are high utility; rereading & highlighting are low utility | Strong | Default exercise type is productive retrieval; no UI affordance for rereading-as-study | Dunlosky et al. 2013 |
| 2 | Retrieval practice | Productive recall outperforms recognition; testing > restudy at delayed retention (g≈0.5) | Strong | Tap-the-tile and 4-option MCQ are reserved for early acquisition / discrimination only | Roediger & Karpicke 2006; Adesope et al. 2017 |
| 3 | Spaced practice in L2 | Spaced > massed; lag-to-retention-interval ratio ≈ 0.1–0.3; expanding ≈ uniform schedules | Strong (spacing); Moderate (schedule shape) | Per-item per-learner schedule with simple ratio heuristic; do not over-engineer expanding intervals | Cepeda et al. 2008; Kim & Webb 2022; Nakata 2015 |
| 4 | Interleaving | Helps when categories are confusable; can hurt before discrimination is possible | Moderate | Block at first exposure; interleave only confusable items (ser/estar, perfective/imperfective, /r/-/l/) | Birnbaum et al. 2013; Nakata & Suzuki 2019 |
| 5 | Cognitive load theory | Worked examples help novices; expertise-reversal effect at higher proficiency | Strong | Show fully-parsed worked examples at A1; fade by B1; never split attention between audio and answer field | Sweller, Paas & van Merriënboer 2019 |
| 6 | Feedback type & timing | Immediate elaborative > verification; Hattie & Timperley three-question model | Strong (immediate for procedural); Moderate (timing × task) | Every wrong answer gets task- and process-level elaborative feedback; end-of-session summary hits the three questions | Shute 2008; Hattie & Timperley 2007 |
| 7 | Transfer | Far transfer is rare; promoted by varied practice and explicit transfer prompts | Moderate | Same target form practiced across modalities; explicit "use this in a new context" prompts | Barnett & Ceci 2002 |
| 8 | Long-term retention | Sharp early decay, long stable plateau ("permastore") with overlearning + spacing | Strong (qualitative); Moderate (L2 quantitative) | No item goes >30 days without retrieval in first months; lengthen aggressively after stable retrieval | Bahrick 1984; Bahrick & Phelps 1987 |
| 9 | Motivation | SDT (autonomy/competence/relatedness) predicts persistence; expected tangible rewards can erode intrinsic motivation | Strong (SDT); Moderate (overjustification in apps) | No streak-loss dark patterns; informational not controlling competence feedback; user-chosen goals & topics | Ryan & Deci 2017; Deci, Koestner & Ryan 1999 |
| 10 | Ellis's ISLA principles | 10 principles: meaning + form, formulaic + rule, input, output, interaction, individual differences, free + controlled assessment | Strong (as synthesis) | Each lesson must demonstrate adherence on a checklist; engine cannot ship a lesson missing pushed output | Ellis 2005, 2008 |
| 11 | Interactionist CF | Interaction + corrective feedback effective (d≈0.6–0.74); prompts more durable than recasts | Strong | Default to prompt-style feedback; recast for new/complex forms; engineer breakdown-and-repair moments | Mackey & Goo 2007; Li 2010; Lyster & Saito 2010 |
| 12 | Focus on form | Meaning-primary tasks with reactive form attention outperform pure forms or pure meaning | Strong | Lesson primary mode is task-based; form pop-ups during/after the task, not as the lesson's structure | Long 1991, 2015; Spada & Tomita 2010 |
| 13 | Task-based language teaching | TBLT effective overall (Bryfonski & McKay 2019); mixed support for specific complexity-sequencing predictions | Strong (TBLT); Moderate (Robinson) | Each unit is a task with a non-linguistic outcome; resource-directing complexity dial | Long; Ellis 2003; Skehan; Robinson |
| 14 | Formulaic language | Explicit chunk instruction improves fluency and pragmatic competence | Moderate–Strong | Maintain a corpus-frequency-keyed chunk inventory; teach chunks as units with audio + situation | Wray 2002; Boers & Lindstromberg; Martinez & Schmitt 2012 |
| 15 | Vocabulary | Nation's framework; frequency-based selection; productive recall > recognition for depth | Strong | Frequency-banded selection; mixed retrieval formats; explicit fluency-development laps | Nation 2013 |
| 16 | Oral CF meta-analyses | CF effective; prompts > recasts for durability; explicit > implicit | Strong | Prompt-first feedback policy; recast as fallback when target not in developmental reach | Lyster & Saito 2010; Li 2010 |
| 17 | Written CF | Focused (1–2 targets/session) direct WCF produces durable gains on specific structures | Moderate–Strong | Per-session WCF target list; do not blanket-mark | Bitchener & Knoch 2010; Kang & Han 2015 |
| 18 | Output hypothesis | Output forces syntactic processing and noticing-the-gap; input alone insufficient | Strong (consensus) | Every input segment paired with pushed-output task on the same form | Swain 1985, 1995; Schmidt 1990 |
| 19 | Pronunciation | Explicit instruction yields medium–large gains; HVPT generalises to new talkers/words | Strong | Multi-talker audio for contrastive phonemes; intelligibility-based scoring, not nativeness | Saito 2012; Saito & Plonsky 2019; Logan, Lively & Pisoni 1991 |
| 20 | Pragmatics | Explicit instruction has large effects on speech-act competence | Moderate–Strong | Speech-act scenarios with formality/power/distance variables; metapragmatic commentary | Jeon & Kaya 2006; Plonsky & Zhuang 2019 [V] |
| 21 | Individual differences | WM and motivation predict gains; aptitude predicts rate; learning styles unsupported | Strong (WM/motivation); Strong (no styles) | Adapt to performance signals only; do not infer "style"; engage Ideal L2 Self via goals | Linck et al. 2014; Dörnyei 2009; Pashler et al. 2008 [V] |
| 22 | Curriculum design | Richards 7-stage; Nation & Macalister 20 principles | Strong (canonical) | Pipeline stages mirror Richards; Nation's principles encoded as sequencer constraints | Richards 2001/2017; Nation & Macalister 2010/2020 |
| 23 | CEFR Companion 2020 | Action-oriented; 4 modes incl. mediation; plurilingual competence; calibrated descriptors | Strong | Descriptors are the objective primitive; mediation is a first-class task class | Council of Europe 2020 |
| 24 | ACTFL | Proficiency (sustained, unrehearsed) vs performance (rehearsed); IPA cycle | Strong (US) | Distinguish proficiency from performance items; IPA as a recurring assessment template | ACTFL 2012; Adair-Hauck et al. |
| 25 | Materials development | Tomlinson principles: affective + cognitive engagement, rich exposure, output, attention to features | Moderate | "Affective engagement" check on prompts; consciousness-raising as a first-class item type; PPP de-emphasised | Tomlinson 2011, 2013 |
| 26 | Authentic vs adapted texts | Elaboration > simplification for incidental learning at equal comprehension | Moderate | Elaborated (paraphrase + glossing) at lower levels; authentic-with-task-scaffold at higher | Long 1996; Yano, Long & Ross 1994 [V] |
| 27 | Spiral curriculum & recycling | Forced recycling aligns with spacing evidence | Strong (recycling); Moderate (spiral specifics) | Sequencer revisits N prior items per new lesson; recycling per-item-per-learner | Bruner; Nation |
| 28 | Pienemann Processability | Some structures (V2, inversion, 3rd-person -s) cannot be acquired before processing prerequisites | Moderate | Hard-constraint ordering for attested processability prerequisites; gate progression on can-do, not pure structural mastery | Pienemann 1998 |
| 29 | Nation's four strands | ~25/25/25/25 across meaning-focused input, meaning-focused output, language-focused learning, fluency development | Moderate (design recommendation) | Time-budget audit per learner; flag under-served strands | Nation 2007 |
| 30 | Intercultural competence | Byram's five savoirs; CEFR pluricultural | Strong (framework); Moderate (operationalisation) | Cultural content tagged with source + variation note; never universalise; include savoir s'engager tasks | Byram 1997, 2021 |
| 31 | App efficacy literature | Modest effects, mostly on receptive vocabulary; sponsored studies; high attrition | Moderate | Do not over-claim; build measurement infrastructure for credible independent evaluation | Burston 2014, 2015; Loewen et al. 2019; Vesselinov & Grego |
| 32 | LLM-graded feedback | Useful for explanation and generation; hallucinated rules, miscalibration, dialect bias | Moderate (concern level) | Constrain with rubrics, rule reference, calibration sets, disagreement detection; humans-in-loop QA | Practitioner literature 2023–2026 |
| 33 | ASR for L2 | Higher WER on accented speech; over-acceptance fossilises errors; over-rejection demotivates | Moderate | Use ASR for practice + gross-error detection; HVPT-style perception items for segmental learning; intelligibility-based goals | Levis 2005, 2018; HVPT lit |

**Honest caveats.** App-efficacy claims for proficiency gain are weakly evidenced. Specific schedule shapes (expanding vs uniform) and far-transfer prescriptions rest more on principle than on tight empirical bounds. Several citations need a librarian pass — these are flagged [V] above and again in §17.

---

## 3. Curriculum Design Doctrine

These are the engine's non-negotiable principles. Each has a rationale and an implementation consequence — i.e., something that must be observable in the code, schemas or pipeline.

1. **Objectives are CEFR can-do descriptors, not topics or grammar items.**
   *Rationale:* Action-oriented descriptors are calibrated, communicatively meaningful, and assessable [Strong]. *Consequence:* Every Lesson, Task and Assessment row stores a `target_descriptor_id`. A lesson without one cannot pass validation.

2. **Tasks are the unit of use; forms are the unit of focus.**
   *Rationale:* Meaning-primary tasks with reactive form attention beat both pure forms and pure meaning [Strong]. *Consequence:* The lesson template is `task → noticing → form practice → repaired task`, not `presentation → practice → production`. Schemas distinguish `Task` (meaning-primary, has a non-linguistic outcome) from `FormFocus` (a brief attention-to-form episode).

3. **Productive retrieval is the default; recognition is the exception.**
   *Rationale:* Productive recall yields more durable learning [Strong]; mainstream apps over-rely on MCQ [Moderate]. *Consequence:* The exercise generator emits MCQ only when justified by a tagged purpose (early acquisition, listening discrimination, minimal pair). A lesson with >40% MCQ items fails QA.

4. **Cumulative spaced review is structural, not optional.**
   *Rationale:* Spacing produces durable retention [Strong]. *Consequence:* Every learned item has a per-learner schedule; every lesson includes a review block drawn from due items; no item exceeds 30 days without retrieval in the first 90 days post-introduction.

5. **Interleave only confusable categories, after discrimination is possible.**
   *Rationale:* Interleaving's benefit is contingent on confusability and discriminability [Moderate]. *Consequence:* Pairs (e.g., ser/estar, perfective/imperfective, hij/zij) are tagged `confusable_with` in the data model and interleaved post-introduction; unrelated content is not shuffled for its own sake.

6. **Pushed output is required in every lesson.**
   *Rationale:* Output forces syntactic processing and noticing-the-gap [Strong]. *Consequence:* The lesson validator rejects any lesson that lacks at least one production exercise targeting the lesson's descriptor.

7. **Feedback is specific, prompt-first, and tied to the learner's actual response.**
   *Rationale:* Prompt-style feedback is more durable than recasts; explicit > implicit; generic feedback under-performs targeted [Strong]. *Consequence:* Feedback rubrics require references to (a) the learner's words, (b) the target form, and (c) one actionable next step; verification-only feedback ("Wrong, try again") is disallowed.

8. **Four strands are time-budgeted.**
   *Rationale:* Nation's four strands ensure balance across meaning-focused input/output, language-focused learning, and fluency development [Moderate]. *Consequence:* The learner's session-time mix is logged and reported back; under-served strands are surfaced to the sequencer.

9. **Pronunciation is taught with HVPT and intelligibility-based scoring.**
   *Rationale:* HVPT generalises across talkers; intelligibility, not nativeness, is the appropriate goal [Strong]. *Consequence:* Phoneme-contrast items use multi-talker audio; ASR scoring caps at intelligibility thresholds, never at native-similarity.

10. **Pragmatics, register, and discourse are first-class.**
    *Rationale:* Explicit pragmatic instruction is effective and almost universally absent in apps [Moderate–Strong]. *Consequence:* Every level has explicit speech-act targets with formality/power/distance variables; pragmatic items have their own rubric.

11. **Materials are elaborated, not simplified.**
    *Rationale:* Elaboration preserves natural features and supports incidental learning [Moderate]. *Consequence:* The text generator produces texts with embedded paraphrase, restatement and glossing rather than vocabulary-truncation simplification, except at Pre-A1/A1 where adaptation is unavoidable.

12. **Cultural content is sourced, varied and contestable.**
    *Rationale:* Cultural tokenism reinforces stereotypes; ICC requires multiple voices and savoir s'engager [Moderate]. *Consequence:* `CulturalNote` rows require a `source` and a `variation_note` field; the engine surfaces internal variation alongside any cultural claim.

13. **The learner model is built from performance signals only.**
    *Rationale:* Working memory and motivation predict gains; "learning styles" are not empirically supported [Strong]. *Consequence:* The model adapts to accuracy, latency, error type, retrieval success and self-reported goal alignment — not to claimed style preferences.

14. **Engagement metrics are guardrails, not targets.**
    *Rationale:* Streak-driven optimisation can substitute for learning gain [Moderate]. *Consequence:* The product OKRs include `learning_gain_per_active_hour` and `delayed_retention_at_30d`; streaks/XP are tracked but cannot constitute goal metrics.

15. **LLM-generated content is provisional until it passes QA gates.**
    *Rationale:* LLMs hallucinate grammar rules, miscalibrate severity, and exhibit dialect bias [Moderate]. *Consequence:* Every generated artifact has a `qa_state` (`draft`, `auto_validated`, `expert_reviewed`, `published`) and cannot be served above `auto_validated` until specific gates pass.

16. **Honest measurement is built in from day one.**
    *Rationale:* App efficacy claims are typically methodologically weak [Moderate]. *Consequence:* Pre/post calibrated assessments at intake and 3-month intervals; ITT analytics; no cherry-picking completers.

---

## 4. Curriculum Architecture

The architecture is a **multi-layered, descriptor-anchored, task-spined curriculum** with parallel layers that any single lesson resolves into a tuple.

### 4.1 Layered model

A `Lesson` resolves to a tuple across these parallel layers:

- **Descriptor layer** (the spine): primary CEFR can-do descriptor + 0-2 secondary descriptors.
- **Task layer**: a meaning-primary Task (TBLT-criterion) tied to a non-linguistic outcome.
- **Functional layer**: communicative function(s) (greet, request, narrate-past, hedge, mediate-meaning).
- **Lexical layer**: target chunks and words drawn from a frequency-banded inventory.
- **Grammatical layer**: target construction(s), with Pienemann processability prerequisites attached.
- **Phonological layer**: target phoneme contrasts / prosodic features.
- **Pragmatic layer**: register, politeness, discourse-move targets.
- **Cultural layer**: contextual notes with source attribution and variation.
- **Skill profile**: which of reading/listening/speaking/writing/interaction/mediation are exercised, and at what receptive/productive depth.

Lessons that fail to resolve all layers are not invalid — but the missing layers are explicit, surfaced in the editor, and fed back into the sequencer for later coverage.

### 4.2 Hierarchy

```
Curriculum (target language, target audience)
└── Level (Pre-A1, A1, A2, B1, B2, C1, C2)
    └── Strand (one of: input, output, language-focused, fluency)
        └── Unit (a coherent communicative theme, ~6–10 lessons)
            └── Lesson (one canonical loop, ~15–25 minutes)
                ├── Steps (ordered: prior retrieval, input, noticing, focus-on-form, controlled, guided, transfer, reflection)
                └── Exercises (instances of templates)
```

Three orthogonal axes overlay the hierarchy:

- **Review schedule** (per learner, per item) — review items appear *within* lessons, not as a separate "practice" mode, except for optional self-directed review sessions.
- **Assessment cycle** — Integrated Performance Assessments (IPA) at end of each Unit, calibrated diagnostic at the start of each Level transition.
- **Mediation thread** — at least one mediation task per Unit from A2+ (relay, summarise, facilitate).

### 4.3 Sequencing constraints

Hard constraints (rejected if violated):
- Pienemann processability prerequisites for attested structures.
- Spacing constraints (item due-dates).
- Interference avoidance (do not introduce confusable pair simultaneously).
- Output presence (every lesson contains pushed output).
- Four-strand minimum coverage per Unit.

Soft constraints (warnings):
- Frequency-band priority for vocabulary (top-2k before next band, with leakage allowed for thematic coherence).
- Cultural variation note presence.
- Mediation-task minimum cadence (one per Unit from A2+).

### 4.4 Adaptive paths

The engine maintains a default path per Level, but adapts via:
- **Diagnostic skip**: a diagnostic at intake permits skipping confidently-mastered descriptors (with confirmation tasks).
- **Stretch / consolidation branches**: when a learner under- or over-performs on the canonical path, branches inject easier-recycling (fluency strand) or stretch tasks.
- **Goal-tilted variants**: a learner's declared goal (work, travel, exam) tilts which Units are foregrounded — never the descriptor coverage requirement, but the choice of texts, tasks and chunks within Units.

---

## 5. Canonical Learning Sequence

### 5.1 Default lesson loop (15–25 minutes)

| # | Step | Purpose | Evidence | Default duration |
|---|---|---|---|---|
| 1 | **Prior retrieval** | Cue the schema; spaced review of due items [Strong] | Retrieval, spacing | 2–3 min |
| 2 | **Meaningful input** | Authentic/elaborated text or audio with task-relevant content [Strong] | Comprehensible input; elaboration | 3–4 min |
| 3 | **Comprehension task** | Confirm gist + 1-2 detail / inference / discourse points [Strong] | Reading/listening assessment | 1–2 min |
| 4 | **Noticing** | Direct attention to target form(s) in the input [Strong] | Schmidt; input enhancement | 1 min |
| 5 | **Micro focus-on-form** | Brief explicit treatment, not PPP-style drill [Strong] | Long; Spada & Tomita | 1–2 min |
| 6 | **Controlled practice** | Productive retrieval at high success rate [Strong] | Retrieval; CLT | 2–3 min |
| 7 | **Guided production** | Personalised use of the form in a constrained task [Strong] | Pushed output | 3–5 min |
| 8 | **Feedback & repair** | Prompt-first elaborative feedback; revision attempt [Strong] | Lyster & Saito; Hattie & Timperley | 2–3 min |
| 9 | **Transfer task** | New context, varied parameters, no rehearsal [Moderate] | Barnett & Ceci; varied practice | 2–3 min |
| 10 | **Reflection / self-rating** | Metacognitive consolidation; aligns with Hattie's "where to next" [Moderate] | Hattie & Timperley | 1 min |
| 11 | **Spacing scheduled** (background) | Items entered into per-learner spaced schedule [Strong] | Cepeda et al. | — |
| 12 | **Interleaving plan** (background) | Confusable pairs queued for later mixed practice [Moderate] | Birnbaum et al. | — |

The loop is implemented as a sequence of `Step` objects each with a `step_type` and one or more `Exercises`. Background steps (11, 12) write to the learner's schedule rather than rendering UI.

### 5.2 Variants

- **Pronunciation focus.** Replaces 4–7 with: HVPT discrimination, repeat-with-feedback, minimal-pair production. Keeps 8–10.
- **Pragmatics focus.** Step 2 input is a video/dialogue; step 4 noticing targets register/move; step 5 covers formality/power/distance; step 7 is a role-play with parameter variation; step 9 transfer changes the interlocutor.
- **Mediation focus.** Step 2 provides source material; step 7 is a relay/summary task; step 9 is mediation across modality (text → voice memo).
- **Fluency-development.** All steps below current level; emphasis on speed and re-encounter (4/3/2 speaking; speed reading); no new items introduced; minimal feedback.
- **Assessment (IPA).** Three connected tasks across interpretive, interpersonal, presentational modes on a shared theme; no new content; rubric-based feedback between tasks.
- **Diagnostic.** Adaptive item selection across descriptors to estimate placement; no teaching.

### 5.3 What is *not* in the loop, deliberately

- No PPP-only structure (no decontextualised presentation→drill).
- No "lesson summary" page that re-presents the rule (rereading is low utility [Strong]).
- No streak-loss confirmation; no XP reward stage.
- No "model answer" reveal before the learner has attempted output.

---

## 6. Curriculum Data Model

Below: each major entity, its purpose, core fields, key relationships, an example, validation rules, common failure modes. TypeScript-style sketches are illustrative; SQL/Drizzle migrations would adapt them.

### 6.1 Objectives & frameworks

#### `ProficiencyFramework`
- **Purpose:** Allow CEFR + ACTFL coexistence; allow extension to other frameworks.
- **Fields:** `id`, `name`, `version`, `levels[]`.
- **Failure modes:** Mixing framework versions silently; not preserving version when descriptors update.

#### `ProficiencyLevel`
- Fields: `id`, `framework_id`, `code` (`A1`, `Novice-Mid`), `ordinal`, `description`.

#### `CanDoDescriptor`
- **Purpose:** Atomic objective. Every learning artefact ties to one or more.
- **Fields:** `id`, `framework_id`, `level_id`, `mode` (`reception`/`production`/`interaction`/`mediation`), `skill` (`reading`/`listening`/`speaking`/`writing`/`mixed`), `text`, `evidence_criteria` (rubric: what observable performance counts as evidence).
- **Example:** *"Can write a short, simple message in response to a personal email, e.g., to thank, apologise, or invite. (CEFR B1, written interaction.)"*
- **Validation:** `evidence_criteria` not empty; level matches framework's level set.
- **Failure modes:** Phantom CEFR labels with no evidence rubric; descriptors over-loaded with multiple constructs.

#### `TargetSituation`
- **Purpose:** Map descriptors to real-world contexts for the learner's goal.
- **Fields:** `id`, `domain` (`personal`/`public`/`occupational`/`educational`), `setting`, `roles`, `texts`, `events`, `language_demands`.

### 6.2 Language items

#### `VocabularyItem`
- Fields: `id`, `language`, `lemma`, `pos`, `senses[]`, `frequency_rank`, `frequency_band`, `cefr_level`, `pronunciation_ipa`, `audio_assets[]`, `collocations[]`, `interferes_with[]` (e.g., false friends), `confusable_with[]` (homophones, near-spellings), `cultural_note_id?`.
- Validation: `frequency_rank` mandatory for top-5k; `senses[]` non-empty.
- Failure modes: Single L1 gloss treated as the meaning; missing collocations; mis-assigned CEFR level.

#### `LexicalChunk`
- Fields: `id`, `language`, `surface_form`, `pattern`, `function` (e.g., `request_polite`), `register`, `frequency_evidence` (corpus + figure), `cefr_level`, `audio_assets[]`, `slots?` (e.g., `Could you ___ please?`), `interferes_with[]`.
- Failure modes: Treating a chunk as decomposable grammar; teaching chunks without situation/audio.

#### `GrammarConstruction`
- Fields: `id`, `language`, `name`, `cefr_level`, `processability_prerequisites[]`, `confusable_with[]`, `meaning_function`, `form_description`, `common_errors[]` (Error tags), `worked_examples[]`.
- Failure modes: Listing a structure without prerequisites; missing common-error annotations.

#### `PronunciationTarget`
- Fields: `id`, `language`, `feature` (`segmental_contrast`/`stress`/`intonation`/`rhythm`), `target` (e.g., Dutch `g/ch`), `confusable_with[]`, `intelligibility_threshold`, `talkers[]` (multi-talker audio set), `minimal_pairs[]`.
- Failure modes: Single-talker audio (defeats HVPT); native-similarity scoring.

#### `PragmaticFeature`
- Fields: `id`, `function` (`request`, `apology`, `refusal`, `complaint`, `compliment`, `hedge`), `parameters` (`formality`, `power`, `distance`, `imposition`), `realisations[]` (chunks/strategies indexed by parameter values), `cefr_level`.

#### `DiscourseMove`
- Fields: `id`, `genre` (e.g., job-interview, customer-complaint, classroom-discussion), `move` (`open`, `topic-shift`, `clarify`, `repair`, `close`), `markers[]`, `cefr_level`.

#### `CulturalNote`
- Fields: `id`, `topic`, `claim`, `source`, `variation_note` (intra-cultural variation), `framing` (`practice`/`product`/`perspective`), `cefr_level`.
- Validation: `source` and `variation_note` required.

### 6.3 Texts, dialogues, audio

#### `Text`
- Fields: `id`, `language`, `genre`, `length_words`, `cefr_level`, `authenticity` (`authentic`/`elaborated`/`adapted`/`generated`), `modification_type` (`simplified`/`elaborated`/`glossed`), `source`, `body`, `glossed_spans[]`, `vocabulary_coverage` (% top-2k, % top-5k, etc.), `target_descriptor_ids[]`.
- Validation: For `cefr_level` ≤ A2, `authenticity` ∈ {`adapted`, `elaborated`, `generated`}; for ≥ B1 default authentic-with-elaboration.

#### `AudioAsset`
- Fields: `id`, `language`, `dialect`, `talker_id`, `talker_metadata` (gender, age range, region, speech rate), `transcript`, `duration_ms`, `text_id?`, `quality_checks[]`.
- Validation: For `PronunciationTarget` use, ≥ 4 talkers per contrast.

#### `Dialogue`
- Fields: `id`, `participants[]` (with role parameters: formality, power, distance), `turns[]` (each: speaker, utterance, function, discourse_move, register), `setting`, `genre`.

### 6.4 Tasks & exercises

#### `Task`
- **Purpose:** A meaning-primary unit of use (Ellis 2003 criteria).
- **Fields:** `id`, `name`, `non_linguistic_outcome` (e.g., "decide which apartment to rent"), `gap_type` (`information`/`reasoning`/`opinion`), `inputs[]` (texts, dialogues, images), `target_descriptor_ids[]`, `target_constructions[]`, `target_chunks[]`, `complexity_dial` (`+/- here-and-now`, `+/- single-task`, `+/- prior-knowledge`), `pre_task_planning_seconds`, `success_criteria[]`.
- Validation: All four Ellis criteria must hold; `success_criteria` references rubric items.

#### `ExerciseTemplate`
- **Purpose:** Parametrised generator for instances.
- **Fields:** `id`, `template_type` (see §7), `skill`, `interaction_mode` (`read_write`/`speak_listen`/`mixed`), `input_contract`, `output_contract`, `difficulty_knobs`, `expected_answer_spec` (incl. `acceptable_variants` and `dialect_set`), `feedback_policy_id`, `scoring_strategy`, `accessibility_notes`, `anti_patterns[]`.

#### `ExerciseInstance`
- **Purpose:** Concrete exercise rendered to a learner.
- **Fields:** `id`, `template_id`, `lesson_id`, `step_type`, `prompt`, `inputs[]`, `expected_outputs[]`, `acceptable_variants[]`, `hint`, `model_answer`, `target_descriptor_ids[]`, `target_form_ids[]` (constructions/chunks/phonemes/pragmatic features), `difficulty_score`, `version`, `qa_state`.
- Validation: `target_descriptor_ids[]` not empty; if `step_type ∈ {production, transfer}` then `expected_outputs[]` non-empty.

### 6.5 Learner & response

#### `LearnerProfile`
- Fields: `id`, `target_languages[]`, `l1[]`, `other_lx[]`, `goal_situation`, `time_budget_minutes_per_week`, `accessibility_needs`, `motivation_signals` (Ideal L2 Self prompts), `consent_state`.
- Failure modes: Ignoring plurilingual repertoire; mis-handling under-13 consent.

#### `LearnerResponse`
- Fields: `id`, `learner_id`, `exercise_instance_id`, `submitted_at`, `latency_ms`, `raw_input`, `normalised_input`, `transcription?` (for ASR), `ASR_confidence?`, `score`, `error_tags[]`, `feedback_id`, `repair_attempt_id?`, `final_outcome` (`correct`/`partial`/`incorrect`), `subjective_difficulty?`.

#### `FeedbackMove`
- Fields: `id`, `response_id`, `feedback_type` (`prompt_clarification`/`prompt_metalinguistic`/`prompt_elicitation`/`recast`/`explicit_correction`/`explicit_with_metalinguistic`), `targets[]` (which forms), `text`, `actionable_next_step`, `rubric_evidence`, `grading_source` (`rule`/`anthropic`/`human`).

#### `ErrorTag`
- Fields: `id`, `category` (`verb_form`/`word_order`/`article`/`spelling`/`register`/`vocabulary`/`meaning`/`pragmatic_inappropriateness`/`pronunciation_segmental`/`prosody`/`discourse_move`/`pluricultural_misframe`), `subcategory`, `severity_default` (`meaning_blocking`/`form`/`stylistic`).
- Validation: Severity defaults overridable per descriptor (e.g., article errors are stylistic at A1, form-grade at B1).

#### `MasteryEstimate`
- Fields: `learner_id`, `target_id` (descriptor / construction / chunk / vocab item / phoneme contrast / pragmatic feature), `estimate` (0–1), `last_practiced_at`, `next_due_at`, `recent_outcomes[]` (sliding window), `lapses_count`, `consecutive_successes`.

#### `ReviewScheduleItem`
- Fields: `id`, `learner_id`, `target_id`, `due_at`, `lag_days`, `priority`.

### 6.6 Lessons, units, assessments

#### `CurriculumUnit`
- Fields: `id`, `level_id`, `theme`, `target_descriptor_ids[]`, `lesson_ids[]`, `ipa_assessment_id`, `estimated_minutes`.

#### `Lesson`
- Fields: `id`, `unit_id`, `target_descriptor_ids[]`, `step_ids[]` (ordered), `estimated_minutes`, `prerequisites[]`, `qa_state`, `version`.
- Validation: Loop step types present (or marked as a documented variant); pushed output present; spacing-review block present.

#### `AssessmentRubric`
- Fields: `id`, `target_descriptor_id`, `dimensions[]` (each with criterion text, level descriptors, weight), `evidence_required`, `task_template_ids[]`.
- Validation: Dimensions align to descriptor evidence_criteria; total weight = 1.

#### `AssessmentEvent` (IPA)
- Fields: `id`, `learner_id`, `unit_id`, `tasks[]` (interpretive/interpersonal/presentational), `responses[]`, `scores[]`, `narrative_feedback`, `descriptor_evidence_records[]`.

### 6.7 Cross-cutting

#### `QAState`
Enum: `draft`, `auto_validated`, `expert_reviewed`, `published`, `deprecated`. Every artefact above carries one.

#### `Version`
Every shipped artefact is content-addressed. Editing creates a new version; learner responses link to the version they encountered. Necessary for analytics and rollback.

---

## 7. Exercise Taxonomy

For each skill, ≥ 8 templates. Each entry: **purpose | prerequisites | input | output | feedback strategy | scoring | difficulty knobs | example | anti-patterns**.

### 7.1 Reading

1. **Gist comprehension.** *Purpose:* extract main idea. *Pre:* lexical coverage ≥ 95% [V]. *Input:* text. *Output:* short selected/typed gist. *Feedback:* compare to gold gist with rubric criteria. *Scoring:* rubric (3-pt). *Knobs:* text length, abstractness, distractor plausibility. *Example:* 200-word email; "Why is the sender writing?" *Anti-patterns:* 4-option MCQ that can be solved by keyword spotting.
2. **Detail comprehension.** *Purpose:* locate specific information. *Output:* short extraction. *Knobs:* number of details, paraphrase distance from text. *Anti-pattern:* questions answered by surface match.
3. **Inference.** *Purpose:* extract implied meaning. *Output:* free response with rubric. *Knobs:* inference depth, distractor inference plausibility.
4. **Scanning.** *Purpose:* fluent locating in time-pressured task. *Output:* timed extraction. *Knobs:* time limit, text density.
5. **Discourse-marker tracking.** *Purpose:* notice cohesion devices. *Output:* tag/explain marker function. *Knobs:* marker type, density.
6. **Form noticing.** *Purpose:* directed attention to target form in text. *Output:* identify all instances; explain function. *Anti-pattern:* generic "find the verb" without target relevance.
7. **Sentence reconstruction.** *Purpose:* productive use of reading content. *Input:* a paragraph removed; learner reconstructs from notes. *Knobs:* note granularity, paraphrase requirement.
8. **Read-to-write transfer.** *Purpose:* integrate reading into writing on the same theme. *Output:* summary or response. *Anti-pattern:* sentence-level copying.

### 7.2 Listening

1. **Gist listening.** As reading-gist with audio.
2. **Detail listening.** *Knobs:* speech rate (0.85×–1.0×), single vs multi-talker.
3. **Dictation / partial dictation.** *Purpose:* phonological + orthographic mapping. *Output:* typed transcription. *Scoring:* phoneme- or word-level edit distance with stop-list.
4. **Minimal-pair discrimination.** *Purpose:* HVPT segmental contrast. *Input:* multi-talker audio across multiple words. *Output:* same/different or which-word. *Knobs:* talker variability, cohort size.
5. **Transcript gap-fill.** *Knobs:* gap density, target-form focus vs random.
6. **Shadowing.** *Purpose:* prosody & fluency. *Input:* short audio. *Output:* recorded shadowing. *Scoring:* timing match + intelligibility. *Anti-pattern:* requiring native-similarity.
7. **Prosody noticing.** *Purpose:* attention to stress/intonation. *Output:* mark intonation pattern.
8. **Listen-to-speak transfer.** *Purpose:* integrate listening into speaking task on same theme.

### 7.3 Speaking

1. **Repeat after model.** *Purpose:* segmental + suprasegmental encoding. *Scoring:* intelligibility + ASR. *Knobs:* utterance length.
2. **Substitution with meaning.** *Purpose:* productive flexibility. *Input:* model + slot. *Output:* spoken substitution that matches a meaning constraint. *Anti-pattern:* surface substitution that ignores meaning.
3. **Prompted response.** *Purpose:* situational productive use. *Input:* situational prompt. *Output:* extended utterance.
4. **Role-play.** *Purpose:* pragmatic + interactive competence. *Input:* role brief with formality/power/distance variables. *Output:* multi-turn exchange (with LLM interlocutor). *Anti-pattern:* scripted prompts that don't require reformulation.
5. **Picture/situation description.** *Purpose:* spontaneous production with controlled content domain.
6. **Repair after feedback.** *Purpose:* uptake. *Input:* prompt-style CF on prior turn. *Output:* revised utterance. *Scoring:* uptake success.
7. **Fluency sprint (4/3/2).** *Purpose:* automatisation. *Output:* same talk in decreasing time. *Scoring:* words-per-minute and intelligibility.
8. **Interactive clarification.** *Purpose:* engineered breakdown-and-repair. *Input:* tutor "doesn't understand"; learner must reformulate. *Scoring:* successful negotiation reach.

### 7.4 Writing

1. **Sentence construction.** *Purpose:* controlled production at sentence level. *Anti-pattern:* translation-equivalence drilling.
2. **Transformation.** *Purpose:* form practice (active↔passive, tense shift). *Use sparingly; tied to target form.
3. **Short response.** *Purpose:* pragmatically appropriate response to a prompt (an SMS, an email line). *Knobs:* register, situation parameters.
4. **Message writing.** *Purpose:* genre-appropriate written interaction (email, message, post). *Scoring:* descriptor-aligned rubric.
5. **Summary.** *Purpose:* mediation of a text. *Knobs:* compression ratio, audience.
6. **Guided paragraph.** *Purpose:* extended writing with structural scaffold (topic sentence, supporting points). *Knobs:* scaffold visibility, topic novelty.
7. **Revision after feedback.** *Purpose:* WCF uptake. *Output:* revised version with tracked changes.
8. **Pragmatic/register rewrite.** *Purpose:* change a text's register/audience. *Knobs:* parameter shift magnitude.

### 7.5 Cross-cutting requirements per template

- A `feedback_policy_id` referencing a written rubric that covers prompt-first elicitation, recast fallback, and elaborative explanation.
- A `dialect_set` declaring which varieties are acceptable (e.g., for Dutch: NL/BE; for Spanish: peninsular vs LATAM clusters).
- A `failure_mode_audit` block: explicit checks against the §7 anti-patterns at generation time.

---

## 8. Feedback and Assessment Model

### 8.1 Error taxonomy

Hierarchical:

- **Meaning** (meaning-blocking): `meaning_unclear`, `wrong_referent`, `pragmatic_misfire_blocking`.
- **Pragmatics**: `register_mismatch`, `politeness_off`, `discourse_move_missing`.
- **Form**: `verb_form` (subcategories: tense, aspect, agreement, mood), `word_order`, `article`, `preposition`, `agreement`, `negation`, `clitic_pos`, etc.
- **Lexis**: `wrong_word`, `collocation`, `false_friend`, `register_word`.
- **Spelling/orthography**.
- **Pronunciation**: `segmental`, `prosody`, `intelligibility_blocking`.
- **Discourse**: `cohesion`, `coherence`, `rhetorical_move_missing`.

Each error has a default `severity` and a `severity_overrides_by_descriptor` map. *Rationale:* the same misuse may be meaning-blocking at A1 and stylistic at B2; severity must be context-sensitive.

### 8.2 Feedback policy

For each `LearnerResponse`, the feedback engine selects a `FeedbackMove` per the following policy (in priority order):

1. **Meaning-blocking errors first.** Engineer a clarification request prompt: "I didn't understand — can you say that another way?" *Evidence:* interactionist negotiation [Strong].
2. **Lesson-target errors next.** Use a *prompt* (elicitation or metalinguistic clue) before recast: "What was the past form of *gaan*?" *Evidence:* prompts > recasts for durability [Strong].
3. **Recurring-pattern errors next.** If the learner has a tracked recurring error, surface it once per session.
4. **Other errors:** brief recast + one-line explanation tied to the learner's words.
5. **No errors:** specific positive feedback that names what worked ("you used `Ik woon in` correctly with the location").

Feedback text rubric requires:
- Reference to the learner's actual response.
- Reference to the target form.
- One actionable next step (≤ 12 words).

Verification-only feedback ("Wrong, try again") and unrelated rule recitations are disallowed by lint check.

### 8.3 Repair flow

Every production exercise must allow at least one repair attempt:

1. Submit → score → feedback move.
2. If `final_outcome ∈ {partial, incorrect}` and feedback type is a prompt: learner sees feedback + retry input.
3. Repair attempt scored; uptake recorded.
4. After second attempt (or one repair), reveal model answer and continue.

This converts a single-shot exercise into an interaction loop, mirroring negotiation evidence [Strong].

### 8.4 Rubrics

`AssessmentRubric` rows define per-descriptor scoring dimensions; example for B1 written interaction:

- **Task fulfilment** (does the message accomplish its purpose?) — weight 0.35
- **Pragmatic appropriateness** (register, politeness) — 0.20
- **Range** (variety of structures and lexis) — 0.15
- **Accuracy on target forms** (the lesson's targeted construction(s)) — 0.20
- **Coherence/cohesion** — 0.10

Each dimension has a 0–4 scale with descriptor-aligned anchors. *Rationale:* aligns assessment to the descriptor's evidence_criteria; avoids reducing speaking/writing to grammar correction.

### 8.5 Evidence of mastery

Mastery is multi-source:

- **Recent productive performance** (rolling window) on the descriptor's exercises.
- **Spaced-retrieval success** at increasing lags.
- **IPA performance** at end of unit.
- **Delayed retention check** at +30, +90 days.
- **Calibrated external instruments** at intake and intervals.

A descriptor is `mastery_provisional` after sustained productive success; `mastery_confirmed` after delayed retention + IPA evidence. The dashboard surfaces both states.

### 8.6 Grading sources

Three tiers, with required gating:

- **Rule-based**: deterministic checks (exact match, normalised match, edit distance, ASR confidence threshold). Used for controlled retrieval, dictation, minimal pairs.
- **LLM (Anthropic)**: rubric-aligned grading for production/transfer. Constraints: rubric in system prompt; reference grammar excerpt for the target structure; calibration set baked into prompt; JSON-only output; explicit dialect set; explicit "do not penalise minor spelling if communicative goal is met."
- **Human review** for sampled responses (per §10) to drift-monitor LLM grading.

Inter-rater statistics (LLM vs human on a calibration set) tracked per language per descriptor; if Cohen's κ < 0.6, the LLM grading for that slice is auto-suspended pending re-prompting.

---

## 9. Adaptive Sequencing Logic

### 9.1 Mastery estimation

Per `(learner, target)` we maintain a `MasteryEstimate` updated on each response. Two practical model options, in priority order:

1. **Bayesian Knowledge Tracing (BKT) with item-difficulty extension** (default). Four parameters per target: `p_init`, `p_transit`, `p_slip`, `p_guess`. Cheap, interpretable, well-supported in ITS literature [Strong].
2. **Item Response Theory (1PL/2PL) for descriptor-level placement**. Used in diagnostics where many items inform a level estimate. Heavier; bring in only when calibration data exists.

Avoid initially: learner-level deep-knowledge-tracing models (DKT). They predict performance well but don't yield interpretable mastery states usable by the sequencer or learner-facing dashboard.

### 9.2 Spacing algorithm

A simple three-band schedule per item with per-learner adjustment:

- **Acquisition band** (last_lapse_within_7_days OR consecutive_successes < 3): review at 1d, 2d, 4d.
- **Consolidation band** (3 ≤ consecutive_successes < 6): 7d, 14d, 30d.
- **Maintenance band** (consecutive_successes ≥ 6 and last_lapse > 60d): 60d, 120d, 240d.

Adjustment rule: any lapse demotes by one band. Lag-to-retention-interval ratio kept ≈ 0.1–0.3 per Cepeda et al. [Strong]. Avoid over-engineering expanding intervals beyond this — evidence does not warrant it [Moderate].

### 9.3 Interleaving rules

For any pair tagged `confusable_with`, after both members have entered consolidation band, the sequencer interleaves them within the same review block ≥ 1× per week until both reach maintenance band. Unrelated content is *not* shuffled.

### 9.4 Prerequisite gating

Hard gates on Pienemann processability prerequisites, where attested. For other sequencing, soft gates that produce "stretch" warnings rather than blocks. Rationale: progression is gated by can-do achievement, not pure structural mastery [Strong].

### 9.5 Forgetting and re-introduction

If `MasteryEstimate.next_due_at` has passed by > 14 days and not retrieved, the item is automatically queued at top priority and the item's worked example is re-attached to its next review (reduce extraneous load on re-encoding).

### 9.6 Transfer slots

Each lesson includes a transfer slot (step 9). The sequencer selects a transfer task that:

- Targets the same descriptor in a *different* context (modality, situation, register).
- Avoids repeating the lesson's specific texts/items.
- Has at least one untaught lexical demand to encourage incidental learning at i+1.

### 9.7 Personalisation boundaries

- **Allowed**: difficulty calibration (success-rate target ~70–85%), topic selection from declared interests, pace control, fluency-strand triggering when accuracy lags.
- **Disallowed**: inferred "learning styles" (no evidence base [Strong]), inferred aptitude without instrument, life-event personalisation that the learner did not consent to surface.

### 9.8 Edge cases

- **Cold-start**: 10–15-item adaptive diagnostic across descriptors at intake; conservative placement (round down on uncertainty).
- **Long absence**: if last_session > 21 days, next session begins with a calibrated review sweep before any new content.
- **Learner self-skip**: learner can mark a descriptor as "already known" → triggers a confirmation IPA-mini before skip is honoured.

---

## 10. Materials Generation Pipeline

### 10.1 Stages

```
[Brief]      → BriefSpec (target descriptor, level, theme, constraints)
[Plan]       → LessonPlan (loop variant, target forms, target chunks, text-genre)
[Generate]   → DraftArtifacts (Text, Dialogue, Audio, Exercise instances)
[Auto-QA]    → Lint reports (alignment, frequency, anti-patterns, dialect, license, safety)
[Calibrate]  → CEFR-checker, frequency-coverage, readability indices
[Adversarial] → Subagent reviewers (per §11) — applied to a sample, gated for full review on fail
[Expert]     → Human reviewer queue, with diff vs prior version and rubric
[Publish]    → Promote QA state; emit content-addressed version
```

### 10.2 BriefSpec

A `BriefSpec` is a structured input — never a free-text "make me a lesson" prompt. Fields:

- `target_descriptor_ids[]`
- `level`
- `unit_theme`
- `loop_variant` (default | pronunciation | pragmatics | mediation | fluency | IPA | diagnostic)
- `target_constructions[]`, `target_chunks[]`, `target_vocabulary[]`, `target_pronunciation[]`, `target_pragmatics[]`
- `four_strands_balance` (target proportions for this lesson)
- `dialect_set`
- `cultural_notes_required[]`
- `time_budget_minutes`
- `accessibility_requirements`

BriefSpecs are produced by the curriculum sequencer, not by humans by default.

### 10.3 LLM constraints

System-prompt scaffolding for any generation call includes:

- The relevant CEFR descriptor text + evidence_criteria.
- The list of target constructions and their attested errors.
- The list of target chunks with surface forms and registers.
- The required dialect set.
- The required register/formality/distance parameters.
- The required readability targets (level-appropriate by language).
- Forbidden patterns (e.g., translation-as-meaning, generic explanations, native-similarity language).
- The required output JSON schema (validated at parse time).

Generation calls are model-agnostic but versioned: `generation_prompt_version` is a field on every artefact; A/B testing of prompt variants is built in.

### 10.4 Auto-QA lint suite

Automated checks before any artefact reaches a human:

- **Schema validity** (parse + required fields).
- **Descriptor alignment**: claimed descriptor matches at least one evidence-criterion present in items.
- **Frequency coverage**: vocabulary distribution within ±10% of target band.
- **Readability**: target-language readability index in expected range.
- **Anti-pattern audit**: no MCQ-where-tile-spotting-suffices; no translation-as-meaning; no nativeness language; no PPP-only structure.
- **Output presence**: at least one production exercise targeting the descriptor.
- **Dialect compliance**: no out-of-set forms.
- **Safety**: no PII, no flagged content, no medical/legal claims.
- **Cultural framing**: cultural notes have source + variation_note.
- **License/IP**: any quoted text has a source and license.

Lint failures block promotion to `auto_validated`.

### 10.5 Calibration

For each language, maintain a calibration set:

- ~200 expert-rated CEFR-tagged texts per level.
- ~200 expert-rated learner responses per descriptor with rubric scores.
- ~50 minimal pairs and 4-talker recordings per phoneme contrast.

LLM calibration: classification accuracy on text level, scoring agreement with experts on responses. Drift alerts when monthly slice κ < threshold.

### 10.6 Localization & cultural review

- Native-speaker reviewers per language and major dialect cluster.
- Cultural reviewer with explicit brief: variation, source, framing as practice/product/perspective; flag tokenism.
- Reviewer time-budget tracked; reviewer disagreement logged for arbitration.

### 10.7 Authoring tools

- An **editor** that renders the lesson loop with embedded rubric checks, descriptor alignment view, and four-strand time-budget meter.
- A **diff viewer** showing changes vs prior version + which QA gates re-fire.
- A **sandbox runner** to execute the lesson as a learner with synthetic personas (low-WM, advanced, dialect-X).
- A **trace viewer** showing the generation prompt, calibration evidence, lint results, reviewer comments per artefact.

### 10.8 Versioning

Every artefact is content-addressed (hash of normalised content); learner responses link to the specific version. Versioning supports rollback, A/B, and longitudinal analytics across content changes.

---

## 11. Adversarial Review Workflow

### 11.1 Roles

Separate, context-isolated reviewer agents (LLM or human) with role-specific briefs. None receive the author's intended outcome; each receives only the artefact, the success criteria, and a critique brief asking for failure analysis.

- **Evidence Auditor**: identifies unsupported claims; asks for the source for any pedagogical assertion.
- **Curriculum Design Critic**: tests coherence — are objectives, materials, items, assessments aligned?
- **SLA Mechanism Critic**: checks input/output/interaction/focus-on-form/feedback policy.
- **Learning Science Critic**: checks retrieval/spacing/interleaving/load/feedback timing.
- **Materials Design Critic**: checks affective + cognitive engagement, scaffolding, level-appropriateness, anti-PPP.
- **Assessment Critic**: checks rubric-descriptor alignment, validity, reliability.
- **Product/Engineering Critic**: checks data structures, pipeline feasibility, observability, cost.
- **Learner Experience Critic**: checks clarity, burden, accessibility, error recovery, agency.
- **Adversarial Skeptic**: argues why the artefact will fail learners.

### 11.2 Gates

- **Tier 1**: every published lesson passes the auto-QA lint suite and the Curriculum Design + SLA + Learning Science critics.
- **Tier 2**: spot-check (e.g., 10% sample) by Materials, Assessment, and LX critics.
- **Tier 3**: every new lesson template (not instance) and every new prompt version is reviewed by all nine roles before adoption.
- **Tier 4**: major framework changes (level transitions, IPA designs) include a human curriculum panel.

### 11.3 Review prompts

Each reviewer receives a prompt skeleton:

```
You are a {role}. Critique the artefact below against {success criteria}.
Identify omissions, false assumptions, weak evidence, implementation risks, quality failures.
Do not praise. Do not propose answers; identify failures and propose concrete fixes.
Return: [{ severity, location, issue, suggested_fix, blocking? }]
```

### 11.4 Revision protocol

1. Collect critiques; deduplicate.
2. Author addresses each `blocking: true` item or files an explicit rationale-for-rejection.
3. Re-run lint suite + relevant critics on the revised artefact.
4. Log all critiques and resolutions; link to artefact version.

### 11.5 Anti-contamination

- Reviewer prompts never include the author's preferred outcome or the prior version.
- Reviewer LLM calls are stateless (no shared cache).
- Reviewer agents do not see each other's outputs until the author has revised.

---

## 12. Engineering Roadmap

### Phase 0: Evidence pack and design doctrine (2–3 weeks)

- Deliverables: this document; a curriculum quality rubric; a frozen evidence-citation register; a non-negotiable-principles document; the descriptor selection (e.g., CEFR Companion 2020 for the launch language).
- Risks: scope creep into "the perfect doctrine"; mitigate by time-boxing.

### Phase 1: Curriculum ontology and schemas (3–4 weeks)

- Build out entities in §6 as DB schemas + TS types.
- Author seed data for one language at A1–A2 (10–20 descriptors).
- Build descriptor and rubric editors.
- Build basic versioning + content-addressing.

### Phase 2: Scope and sequence generator (3–4 weeks)

- Implement layered curriculum tuple resolver.
- Implement hard-constraint + soft-constraint sequencer.
- Implement initial spacing algorithm (BKT + 3-band schedule).
- Author seed sequence for one language A1.

### Phase 3: Exercise-template engine (4–5 weeks)

- Implement ≥ 4 templates per skill (16 total) covering retrieval, dictation, role-play, message-writing, etc.
- Define generation contracts and rendering components.
- Ship lesson-loop renderer (default variant) integrated with the existing app.

### Phase 4: Feedback and assessment engine (3–4 weeks)

- Implement feedback policy (priority order; rubric-required).
- Implement repair flow.
- Implement rubric-based LLM grading with prompt scaffolding + JSON validation.
- Implement deterministic graders for controlled items.
- Add inter-rater calibration harness.

### Phase 5: Content generation and review pipeline (4–6 weeks)

- BriefSpec → LessonPlan → DraftArtifacts pipeline.
- Lint suite (§10.4).
- Adversarial reviewer harness (§11), starting with Curriculum Design + SLA + Learning Science critics.
- Authoring editor with descriptor-alignment + four-strand meters.
- Human reviewer queue + diff viewer.

### Phase 6: Adaptive learner model (3–4 weeks)

- BKT + per-item per-learner schedule.
- Diagnostic at intake.
- Long-absence handling, lapse handling, transfer slot selection.
- Learner-facing mastery dashboard.

### Phase 7: Evaluation and experimentation (ongoing)

- Pre/post calibrated assessment infrastructure.
- 30/90-day delayed retention check pipeline.
- A/B framework with prompt-version + content-version + sequencer-policy axes.
- Efficacy study design with independent evaluator.

### Phase 8: MVP build plan (parallel)

See §13.

### Cross-phase work

- **Observability**: per-artefact event stream (generation, lint, review, exposure, response, feedback, repair, retention).
- **Privacy & ethics**: data minimisation, consent state, child-safety policy, deletion APIs.
- **Multi-language scaffolding**: separate language-general pedagogy (sequencer, rubric structure, exercise templates) from language-specific content (vocab inventory, grammar refs, calibration sets).

---

## 13. MVP Recommendation

A "minimal but genuinely effective" tutor for one language at A1–A2 with the following:

**In:**

- 10–20 CEFR can-do descriptors with rubrics.
- 30–60 lessons covering one Unit's worth of content per descriptor cluster.
- 4 reading + 4 listening + 4 speaking + 4 writing exercise templates (16 total).
- Default lesson loop + Pronunciation variant (HVPT minimal pairs with 4-talker audio).
- Prompt-first feedback policy + repair flow.
- Rule-based grading for controlled items + LLM rubric grading for production.
- BKT + 3-band spacing.
- One IPA per Unit.
- Calibration set (200 expert-rated texts + 200 expert-rated responses).
- Pre/post LexTALE-equivalent at intake and 30 days.

**Out (deferred):**

- Mediation tasks (added at A2+ when the curriculum reaches it).
- Multiple dialects / second language.
- Deep-knowledge-tracing models.
- VR/AR or video-heavy content.
- Community correction features.
- Streaks / XP gamification (deliberately out for MVP — re-evaluate post-efficacy data).

**Why this is "exceptional minimum":** every item the learner does is productive retrieval, scheduled, integrated with feedback that references their actual response, and tied to a calibrated descriptor. The MVP can be small in *content scope* without compromising on *pedagogical doctrine*.

---

## 14. Metrics and Evaluation Plan

### 14.1 Learning metrics

- **Pre/post gain on calibrated instrument** (primary). Examples: LexTALE-equivalent, X-Lex / Y-Lex, CEFR-aligned receptive C-test, productive elicited imitation.
- **Delayed retention at 30, 90 days** on sampled descriptors.
- **Per-descriptor mastery curve**: time from first exposure to confirmed mastery.
- **Productive performance index**: rubric scores on production tasks across the IPA cycle.
- **Uptake rate**: proportion of feedback prompts that produce successful repair.
- **Transfer success**: rubric scores on transfer tasks vs guided production for the same descriptor.

### 14.2 Product metrics (guardrails, not targets)

- Active hours per active learner.
- Session completion and abandonment by step type.
- Streak / XP (logged but not optimised).
- NPS / satisfaction (necessary but insufficient).

### 14.3 Content metrics

- Time-from-brief-to-published lesson.
- Lint pass rate per generation prompt version.
- Reviewer disagreement rate per language / dialect / descriptor.
- LLM-grader κ vs human raters per slice.
- Lapse rate per item (item-difficulty signal).

### 14.4 Efficacy study design (post-MVP)

- Independent evaluator (academic partner).
- Pre-registered design, ITT analysis, 12-week minimum, calibrated outcome measures.
- Active comparison condition (textbook + structured self-study, not "no treatment").
- Honest reporting of attrition and effect sizes.
- Funded with a budget for negative findings.

---

## 15. Risks and Failure Modes

| Risk | Type | Mitigation |
|---|---|---|
| Phantom CEFR labels (claimed level diverges from instrument-measured level) | Educational | Calibration set; lint check; A/B against external instrument |
| LLM hallucinates grammar rules / dialect-biased grading | Educational + ethical | Prompt scaffolding with reference grammar; calibration κ monitoring; auto-suspend on drift; human QA loops |
| Recognition / translation creep in exercise design | Educational | MCQ ratio cap; anti-pattern lint; default to productive retrieval |
| Streak gamification creep | Educational | Doctrine principle 14; OKRs target gain not engagement; no streak-loss dark patterns |
| Single-talker audio (defeats HVPT) | Educational | Multi-talker requirement in `PronunciationTarget` schema; lint check |
| Generation cost runaway | Operational | Cache lessons by content hash; cap generation per learner per day; reuse calibration items |
| ASR over-acceptance fossilising errors | Educational | Two-tier scoring (transcription + intelligibility rubric); HVPT perception items separate from production |
| Cultural tokenism / stereotyping | Ethical | Source + variation_note required; cultural reviewer; framing as practices/products/perspectives |
| Privacy: voice recordings, free writing | Legal/ethical | Data minimisation; explicit retention policy; deletion API; under-13 protections |
| Reviewer fatigue | Operational | Sample-based reviews; tier reviews per artefact criticality; reviewer time budgets |
| Schema sprawl across languages | Engineering | Separate language-general sequencer/templates from language-specific content; per-language plug-in points |
| Sequencer over-personalisation creating unproven adaptive paths | Educational | Adaptation only on performance signals; pre-register adaptive policies; A/B test |
| Learner-model breakage on cold-start / sparse data | Engineering | Conservative placement; explicit cold-start diagnostic; default to easier branch on uncertainty |
| Delayed retention testing burdens learners | UX | Pre-announced check-ins; opt-in for non-instructional retention probes; integrate retention items into normal review |
| Over-claim in marketing | Reputational + ethical | Marketing claims tied to evaluation register; standing review by curriculum lead |

---

## 16. Acceptance Checklist

A team must check all of the following before shipping a lesson, a unit, or a curriculum increment.

**Per lesson:**

- [ ] Targets at least one CEFR can-do descriptor with `evidence_criteria`.
- [ ] Loop steps present (or the variant is documented and validated).
- [ ] Pushed-output exercise present, targeting the descriptor.
- [ ] Prior-retrieval block populated from due items.
- [ ] No more than 40% MCQ; each MCQ tagged with a justified purpose.
- [ ] Feedback policy attached; rubric requires reference-to-learner-response and one actionable next step.
- [ ] Repair flow available on production exercises.
- [ ] Pronunciation items use multi-talker audio.
- [ ] Cultural notes have source + variation_note.
- [ ] Dialect set declared and respected.
- [ ] Auto-QA lint passes.
- [ ] Tier-1 adversarial review passes.
- [ ] Versioned and content-addressed.

**Per unit:**

- [ ] Coverage of the unit's descriptors achieved across lessons.
- [ ] At least one mediation task from A2+.
- [ ] IPA assessment defined with rubric tied to descriptors.
- [ ] Four-strand time budget within tolerance.
- [ ] Confusable pairs scheduled for interleaved review post-introduction.

**Per curriculum increment / language:**

- [ ] Calibration set (texts + responses) in place; LLM-grader κ ≥ threshold per slice.
- [ ] Native-speaker review completed for each major dialect.
- [ ] Pre/post calibrated instrument selected and integrated.
- [ ] Diagnostic at intake calibrated for placement.
- [ ] Privacy / consent / accessibility policies signed off.

**Per adaptive policy:**

- [ ] Pre-registered hypothesis.
- [ ] Adaptation based on performance signals only.
- [ ] A/B framework configured with primary outcome = learning-gain proxy.
- [ ] Roll-back plan defined.

---

## 17. Open Questions

These require expert decision, empirical testing, or language-specific research; the engine should not pretend to have answered them.

1. **Optimal lag-to-retention-interval per skill class.** Cepeda et al. give an order-of-magnitude estimate; per-skill (vocab vs grammar vs pronunciation vs pragmatics) parameters need empirical tuning.
2. **Pienemann processability orderings outside the well-studied languages.** For target languages without strong PT evidence, ordering must rely on practitioner consensus + empirical drift detection.
3. **LLM grading fairness across dialects.** Per-language calibration sets need investment before a language can ship; the time cost is a real product constraint.
4. **Speech grading reliability.** ASR + LLM rubric pipelines for speaking lack tight inter-rater bounds. Need internal validation per language and an explicit "intelligibility-only" scoring contract for shipping.
5. **Mediation tasks at scale.** Mediation is a high-value differentiator but its task design is under-codified compared with classical four-skill pedagogy.
6. **Long-term engagement without dark patterns.** Empirical evidence that SDT-aligned design sustains engagement at app scale is moderate; requires in-product testing.
7. **Citations flagged [V] in §2.** Several specific attributions need a librarian verification pass before publication.
8. **Adaptive complexity in TBLT.** Robinson's complexity dial has mixed empirical support; in-product A/B can clarify which dimensions actually move productive complexity.
9. **Pluricultural assessment.** CEFR Companion's pluricultural scales are new; rubric design and evidence collection are under-developed.
10. **Efficacy benchmarks.** What learning-gain-per-active-hour should the team target? No published benchmark is credible enough to set as a target; the team should establish its own internal baseline and iterate.

---

*End of plan. Next operational step: socialise §3 (Doctrine) and §16 (Acceptance Checklist) with the team, then prioritise Phase 0–2 deliverables against the existing language-tool codebase.*
