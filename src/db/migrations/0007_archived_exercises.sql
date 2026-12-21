-- A deleted custom exercise that logged workouts still reference is archived
-- instead (see exercises.archived_at in schema.ts). Existing rows stay NULL.
ALTER TABLE `exercises` ADD `archived_at` text;
