ALTER TABLE `exercises` ADD `tracking_type` text DEFAULT 'weight_reps' NOT NULL;--> statement-breakpoint
-- Tracking type used to be guessed from the name ("row", "run", ...), which
-- turned barbell rows and crunches into cardio. It now follows the category,
-- which for WGER exercises is WGER's own: their logged sets prove nothing,
-- since the old guess forced time/distance inputs on them.
-- A custom exercise is the user's own, often with no category: one only ever
-- logged or planned with time/distance keeps that mode, so existing cardio
-- history isn't hidden behind empty reps/weight inputs.
-- Anything still wrong can be switched on the exercise's screen.
UPDATE `exercises` SET `tracking_type` = 'duration_distance'
WHERE lower(trim(coalesce(`category`, ''))) = 'cardio'
   OR (`source` = 'custom' AND `id` IN (
     SELECT `exercise_id` FROM (
       SELECT `wse`.`exercise_id`,
              `ws`.`duration_seconds` AS `seconds`, `ws`.`distance` AS `km`,
              `ws`.`reps` AS `reps`, `ws`.`weight` AS `kg`
       FROM `workout_session_exercises` AS `wse`
       JOIN `workout_sets` AS `ws` ON `ws`.`workout_session_exercise_id` = `wse`.`id`
       UNION ALL
       SELECT `wte`.`exercise_id`,
              `wts`.`target_duration_seconds`, `wts`.`target_distance`,
              nullif(`wts`.`target_reps`, 0), `wts`.`target_weight`
       FROM `workout_template_exercises` AS `wte`
       JOIN `workout_template_sets` AS `wts` ON `wts`.`template_exercise_id` = `wte`.`id`
     )
     GROUP BY `exercise_id`
     HAVING max(`seconds` IS NOT NULL OR `km` IS NOT NULL) = 1
        AND max(`reps` IS NOT NULL OR `kg` IS NOT NULL) = 0
   ));
