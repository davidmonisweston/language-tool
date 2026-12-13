-- Mistake-library ids (content/nl/misconceptions.ts) detected in a step answer.
-- Lets the misconception engine count how often a learner has made the same
-- mistake before. Nullable: older rows, and answers with no detected mistake,
-- have none.
alter table step_attempts add column if not exists error_tags text[];
