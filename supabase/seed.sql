insert into course_sections (id, phase, label, cefr_band, ordering, prerequisite_band) values
('intro-1-9', 'phase_1', 'Intro Units 1-9', 'Intro', 1, null),
('a1-10-39', 'phase_1', 'A1 Units 10-39', 'A1 Review', 2, null),
('a1-40-69', 'phase_1', 'A1 Units 40-69', 'A1 Review', 3, null),
('a2-70-123', 'phase_1', 'A2 Units 70-123', 'A2 Consolidation', 4, null),
('b1-ch-1', 'phase_2', 'B1 Chapter 1: Personal identity and life story', 'B1 Bridge', 5, 'A2 Consolidation'),
('b1-ch-14', 'phase_2', 'B1 Chapter 14: B1 integration projects', 'B1 Bridge', 18, 'A2 Consolidation')
on conflict (id) do nothing;

insert into grammar_patterns (id, pattern, explanation, prerequisite_ids) values
('gp-inversion', 'Inversion after time phrase', 'After a time adverbial like gisteren, put the verb before the subject.', '{}'),
('gp-perfect-zijn', 'Perfect tense with zijn for movement verbs', 'Movement verbs like gaan often use zijn in the perfect tense.', '{}'),
('gp-register-opinion', 'Softening opinions', 'Use ik vind, volgens mij, and misschien to manage register in discussions.', '{"gp-inversion"}')
on conflict (id) do nothing;

insert into language_items (id, text_nl, translation_en, lemma, pos, cefr, source, tags, introduced_at, audio_url, notes, pronunciation_tags) values
('item-goedemorgen', 'Goedemorgen', 'Good morning', 'goedemorgen', 'chunk', 'A1', 'duolingo', '{"intro","greeting"}', 'intro-1-9', '/audio/goedemorgen.mp3', 'Survival greeting.', '{}'),
('item-ik-woon', 'Ik woon in Utrecht.', 'I live in Utrecht.', 'wonen', 'verb', 'A1', 'duolingo', '{"housing","identity"}', 'a1-10-39', null, 'Use for personal introductions.', '{}'),
('item-heeft', 'heeft', 'has', 'hebben', 'verb', 'A1', 'duolingo', '{"present-tense"}', 'a1-40-69', null, 'Third-person present tense.', '{}'),
('item-gegaan', 'gegaan', 'gone', 'gaan', 'verb', 'A2', 'duolingo', '{"perfect-tense","movement"}', 'a2-70-123', null, 'Often combines with zijn in perfect tense.', '{}')
on conflict (id) do nothing;

insert into can_do_statements (id, statement, cefr, linked_section_ids, mastery_state) values
('cando-intro', 'I can greet someone and ask a basic question in Dutch.', 'A1', '{"intro-1-9"}', 'in_progress'),
('cando-home', 'I can say where I live and describe basic routines.', 'A1', '{"a1-10-39","a1-40-69"}', 'in_progress'),
('cando-a2-past', 'I can describe simple past events using common Dutch perfect tense patterns.', 'A2', '{"a2-70-123"}', 'not_started')
on conflict (id) do nothing;
