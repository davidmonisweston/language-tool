Below is a developer brief you can hand to a builder.

# **Developer brief: Dutch A1/A2 → B1 web tutor**

## **Product goal**

Build a simple Dutch web app that consolidates and reinforces the full Duolingo Dutch A1/A2 pathway, then extends learners into B1 using a sequenced curriculum modeled on Contact\! nieuw 3\. The app should behave as a **task-oriented language tutor**, not a quiz-only app: each lesson should cycle through input, noticing, retrieval, production, feedback, revision, and spaced reuse. This mirrors the briefing’s recommended loop: “input → noticing → retrieval → production → feedback → revision → spaced reuse in a new context.”

## **Target learner**

Learners who have completed or are completing Duolingo Dutch and want to move from passive A1/A2 recognition toward stronger A2 production and early/mid B1 competence.

Assumed starting point:

* Knows many A1/A2 words from Duolingo.  
* Has gaps in productive grammar, listening, speaking, and free writing.  
* Needs systematic recycling before new B1 load is introduced.

## **Curriculum structure**

### **Phase 0: Placement and calibration**

Ask the learner:

* goal: travel, living in NL/BE, work, study, exam prep, relationships, general learning  
* self-rated CEFR  
* Duolingo completion status  
* preferred lesson length  
* preferred skills focus

Run a short diagnostic:

* vocabulary recall  
* present tense  
* perfect tense  
* word order  
* modal verbs  
* listening gist  
* short written production

Output:

* learner starts at Intro, A1 review, A2 consolidation, or B1 bridge.

---

## **Phase 1: Duolingo reinforcement map**

Use the Duolingo course structure as the A1/A2 spine:

### **Section 1 — Intro, 9 units**

Purpose: essential phrases, simple grammar, basic food/animals/questions/plurals/comparisons.

Main task types:

* survival phrases  
* basic noun/adjective sentences  
* yes/no and WH questions  
* plural recognition and production  
* simple food and animal descriptions

### **Sections 2–3 — A1, 60 units**

Purpose: foundational Dutch for basic conversations.

Key domains:

* clothes, family, home, body, jobs  
* present tense, object pronouns, possession  
* word order and inversion  
* prepositions and position  
* modal verbs  
* calendar, shopping, emergencies, feelings  
* past events, separable verbs, reflexives  
* directions, health, trips, bathroom/home vocabulary

### **Section 4 — A2, 54 units**

Purpose: everyday conversations with more abstract topics.

Key domains:

* nature, traffic, communication  
* buildings, future events, free time  
* school, language, technology  
* passive voice, conditionals, participles  
* art, media, space, world, society  
* business, psychology, politics, economy  
* religion, Dutch history, holidays, Netherlands, Belgium, food

---

## **Phase 2: B1 extension**

After A2 consolidation, introduce B1 in chapters aligned roughly to Contact\! nieuw 3\.

Suggested B1 sequence:

1. Personal identity and life story  
2. Work, study, and professional routines  
3. Housing, neighbourhoods, and services  
4. Health, wellbeing, and appointments  
5. Travel, transport, and public systems  
6. Education and lifelong learning  
7. Media, news, and digital life  
8. Social relationships and conflict  
9. Opinions, preferences, and arguments  
10. Society, government, and institutions  
11. Money, work rights, and practical administration  
12. Culture, history, and Dutch-speaking regions  
13. Environment, sustainability, and public debate  
14. B1 integration projects: role-play, writing, listening, speaking

B1 material should assume A1/A2 vocabulary and add:

* abstract nouns  
* formal verbs  
* connectors  
* opinion language  
* argumentation  
* register control  
* longer listening/reading passages  
* written messages, complaints, summaries, and opinions

---

## **Core lesson loop**

Every lesson should last 10–15 minutes and follow this pattern:

1. **Retrieval warm-up**  
   Recall 5–8 older items from memory. Use typed or spoken production where possible.  
2. **Comprehensible input**  
   Present a short dialogue, message, email, story, sign, or audio clip.  
3. **Noticing task**  
   Ask the learner to identify one grammar, phrase, collocation, word-order, register, or pronunciation feature.  
4. **Guided production**  
   Learner writes or says something using the target forms.  
5. **Feedback and repair**  
   Use prompt-first feedback: hint → retry → model → micro-explanation.  
6. **Transfer task**  
   Use the same language in a new context.  
7. **Spaced scheduling**  
   Add items to the review queue based on success, failure, and latency.

This is directly aligned with the uploaded briefing’s recommended default lesson structure.

---

## **Learner model**

Store four kinds of state:

1. **Known language items**  
   * vocabulary  
   * chunks  
   * grammar patterns  
   * pronunciation targets  
   * communicative functions  
2. **Skill state**  
   * reading  
   * listening  
   * speaking  
   * writing  
3. **Memory state**  
   * unseen  
   * exposed  
   * recalled once  
   * stable  
   * overdue  
   * failed  
   * next review date  
4. **Error state**  
   * spelling  
   * word order  
   * verb form  
   * article/gender  
   * pronunciation  
   * register  
   * pragmatics  
   * recurring learner-specific errors

The briefing explicitly recommends this four-part learner model.

---

## **Exercise templates**

### **Reading**

Use:

* chats  
* signs  
* menus  
* forms  
* short emails  
* social posts  
* short articles

Each reading task should include:

* gist question  
* detail question  
* inference question  
* form noticing  
* recall task

### **Listening**

Progressive support:

1. listen without transcript  
2. answer gist question  
3. listen again for detail  
4. reveal partial transcript  
5. dictation or phrase reconstruction  
6. shadow one phrase  
7. reuse phrase in writing or speech

### **Speaking**

Start structured, then open:

* repeat and compare  
* substitution drill  
* prompted answer  
* role-play  
* repair and re-record  
* fluency round

The app should score communicative success separately from pronunciation accuracy.

### **Writing**

Progression:

* sentence building  
* transformation  
* short answer  
* message writing  
* summary  
* opinion paragraph  
* complaint/request email  
* narrative

Feedback must require revision, not just show the answer. The briefing emphasizes revision-based feedback and warns against “wrong” without repair.

---

## **Feedback engine**

Use a three-layer feedback model:

1. **Communicative feedback**  
   Did the learner complete the task?  
2. **Linguistic feedback**  
   Identify the main issue: grammar, vocabulary, word order, spelling, pronunciation, register, or pragmatics.  
3. **Next action**  
   Retry, compare with model, do mini-lesson, or move on.

Default sequence:

**Prompt → retry → model → explain → reuse later**

Do not explain every error. Prioritize:

* errors blocking meaning  
* errors tied to the lesson target  
* recurring errors in the learner model

---

## **App screens**

Minimum viable screens:

1. **Dashboard**  
   * current level  
   * today’s review queue  
   * skill balance  
   * can-do progress  
2. **Placement**  
   * learner goal  
   * diagnostic tasks  
3. **Lesson player**  
   * warm-up  
   * input  
   * noticing  
   * production  
   * feedback  
   * transfer  
4. **Review queue**  
   * due items  
   * failed items  
   * mixed old/new practice  
5. **Progress map**  
   * Duolingo Intro/A1/A2 reinforcement  
   * B1 bridge chapters  
   * mastered communicative functions  
6. **Item detail page**  
   * word/chunk  
   * examples  
   * audio  
   * grammar notes  
   * review history  
   * learner errors

---

## **Data model**

Core entities:

User  
CourseSection  
Unit  
Lesson  
LanguageItem  
VocabularyItem  
Chunk  
GrammarPattern  
Exercise  
Attempt  
FeedbackEvent  
ReviewSchedule  
ErrorProfile  
CanDoStatement

Important fields for `LanguageItem`:

id  
text\_nl  
translation\_en  
lemma  
part\_of\_speech  
cefr\_level  
source: duolingo | contact\_b1 | custom  
unit\_id  
chapter\_id  
skill\_tags  
function\_tags  
introduced\_at  
review\_status

Important fields for `Attempt`:

user\_id  
exercise\_id  
input\_text  
input\_audio\_url  
correctness\_score  
communicative\_success  
target\_error  
feedback\_type  
retry\_count  
latency\_ms  
created\_at

---

## **Sequencing logic**

Each lesson should select content using three constraints:

1. **Readiness**  
   * learner has prerequisite vocabulary/grammar  
2. **Memory need**  
   * due or failed items appear first  
3. **Task usefulness**  
   * items can be used meaningfully in one communicative task

Suggested ratio:

* 50% review  
* 30% current unit/chapter  
* 20% stretch/B1 preview after A2 readiness

For B1:

* never introduce abstract B1 vocabulary in isolation  
* pair new B1 items with known A1/A2 words  
* require output in sentences, not just flashcards

---

## **Readiness tests for the web app**

### **Functional tests**

1. User can complete placement and receive a starting level.  
2. User can start a Duolingo reinforcement lesson.  
3. User can start a B1 lesson only after prerequisites are met or manually overridden.  
4. User can submit text answers.  
5. User can submit audio answers.  
6. App stores attempts and feedback.  
7. Review queue updates after success/failure.  
8. Dashboard reflects completed lessons and due reviews.  
9. User can resume an interrupted lesson.  
10. Admin/developer can add a new vocabulary item, chunk, grammar point, and lesson.

### **Curriculum tests**

1. Every Duolingo unit has at least one lesson.  
2. Every B1 chapter has reading, listening, writing, and speaking tasks.  
3. Every vocabulary item maps to a unit or B1 chapter.  
4. Every lesson has:  
   * input  
   * retrieval  
   * noticing  
   * production  
   * feedback  
   * spaced review scheduling  
5. No B1 lesson introduces more than a configurable number of new items.  
6. B1 lessons recycle A1/A2 items intentionally.  
7. Grammar points have prerequisite relationships.  
8. Abstract B1 words appear inside meaningful contexts.

### **Learning-design tests**

1. At least 60% of exercises require recall or production, not recognition.  
2. Multiple-choice is not the dominant exercise type.  
3. Every correction allows retry.  
4. Feedback includes a next action.  
5. Failed items reappear in later sessions.  
6. Previously mastered items reappear after a delay.  
7. Lessons interleave old and new material.  
8. The same target language appears across at least two skills.

### **Feedback tests**

Use sample learner responses and verify expected feedback.

Example:

Input:

Ik heb gisteren naar de winkel gaan.

Expected:

Hint: Check the past participle after “heb”.  
Retry requested.  
Model after retry: Ik ben gisteren naar de winkel gegaan.  
Short explanation: With “gaan” as movement, Dutch often uses “zijn” in the perfect tense.

Test categories:

* wrong verb form  
* wrong word order  
* wrong article  
* spelling error  
* literal English translation  
* wrong register  
* understandable but non-native phrasing  
* pronunciation intelligible but accented

### **Spaced repetition tests**

1. Correct recall schedules item later.  
2. Failed recall schedules item sooner.  
3. Repeated failure creates mini-lesson recommendation.  
4. Review queue includes mixed skills.  
5. Overdue items are prioritized.  
6. The scheduler does not show the same item too many times in one session.

### **Accessibility tests**

1. Full keyboard navigation.  
2. Captions/transcripts for audio.  
3. Screen-reader labels for all interactive controls.  
4. Color is not the only indicator of correctness.  
5. User can disable audio/speaking tasks.  
6. Mobile layout works at 360px width.

### **Performance tests**

1. Dashboard loads under 2 seconds on normal broadband.  
2. Lesson step changes feel instant after initial load.  
3. Audio playback starts reliably.  
4. Text feedback returns within acceptable latency.  
5. App handles 1,000+ vocabulary items and 100+ units without sluggish filtering.

### **QA acceptance criteria**

The app is MVP-ready when:

* A learner can complete a full 10–15 minute lesson loop.  
* The app remembers their errors.  
* The app schedules future review.  
* Lessons include meaningful input and output.  
* B1 content is sequenced after A1/A2 prerequisites.  
* Feedback requires revision.  
* Dashboard shows communicative progress, not only XP.

The uploaded briefing’s design target is the core acceptance standard: the learner should encounter useful language in context, notice one feature, retrieve it, use it meaningfully, receive focused feedback, revise, and meet it again later in a new context.

