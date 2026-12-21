-- One vocabulary for muscle and equipment names (see src/services/wger/constants.ts).
-- Saved WGER exercises used to store WGER's Latin muscle names ("Quadriceps
-- femoris") and WGER's own equipment spellings ("Incline bench",
-- "none (bodyweight exercise)"), while search filters and the custom-exercise
-- form use the snapshot names ("Quads", "Incline Bench", "Bodyweight"). This
-- rewrites stored names to the snapshot's, element by element:
--   * only names the snapshot maps change; unknown names stay as they are;
--   * NULL lists, and anything that isn't a JSON array, are left untouched
--     (0005 already normalized those; the guards only keep this from failing);
--   * updated_at is left alone: this is a data fix, not a user edit;
--   * order is kept, and a name that now appears twice keeps its first place.
-- Muscles whose WGER English name is "" (Brachialis, Serratus anterior,
-- Soleus) already store their Latin name, which is their canonical name.
WITH muscle_names(old_name, new_name) AS (
	VALUES
		('Anterior deltoid', 'Shoulders'),
		('Biceps brachii', 'Biceps'),
		('Biceps femoris', 'Hamstrings'),
		('Gastrocnemius', 'Calves'),
		('Gluteus maximus', 'Glutes'),
		('Latissimus dorsi', 'Lats'),
		('Obliquus externus abdominis', 'Obliques'),
		('Pectoralis major', 'Chest'),
		('Quadriceps femoris', 'Quads'),
		('Rectus abdominis', 'Abs'),
		('Trapezius', 'Traps'),
		('Triceps brachii', 'Triceps')
)
UPDATE `exercises`
SET
	`primary_muscles` = CASE
		WHEN CASE WHEN json_valid(`primary_muscles`) THEN CASE json_type(`primary_muscles`) WHEN 'array' THEN `primary_muscles` END END IS NULL THEN `primary_muscles`
		ELSE (
			SELECT json_group_array(`name`) FROM (
				SELECT COALESCE(m.new_name, j.value) AS `name`, MIN(j.key) AS `position`
				FROM json_each(CASE WHEN json_valid(`primary_muscles`) THEN CASE json_type(`primary_muscles`) WHEN 'array' THEN `primary_muscles` END END) AS j
				LEFT JOIN muscle_names AS m ON m.old_name = j.value
				GROUP BY 1
				ORDER BY `position`
			)
		)
	END,
	`secondary_muscles` = CASE
		WHEN CASE WHEN json_valid(`secondary_muscles`) THEN CASE json_type(`secondary_muscles`) WHEN 'array' THEN `secondary_muscles` END END IS NULL THEN `secondary_muscles`
		ELSE (
			SELECT json_group_array(`name`) FROM (
				SELECT COALESCE(m.new_name, j.value) AS `name`, MIN(j.key) AS `position`
				FROM json_each(CASE WHEN json_valid(`secondary_muscles`) THEN CASE json_type(`secondary_muscles`) WHEN 'array' THEN `secondary_muscles` END END) AS j
				LEFT JOIN muscle_names AS m ON m.old_name = j.value
				GROUP BY 1
				ORDER BY `position`
			)
		)
	END
WHERE EXISTS (
		SELECT 1 FROM json_each(CASE WHEN json_valid(`primary_muscles`) THEN CASE json_type(`primary_muscles`) WHEN 'array' THEN `primary_muscles` END END) AS j
		JOIN muscle_names AS m ON m.old_name = j.value
	)
	OR EXISTS (
		SELECT 1 FROM json_each(CASE WHEN json_valid(`secondary_muscles`) THEN CASE json_type(`secondary_muscles`) WHEN 'array' THEN `secondary_muscles` END END) AS j
		JOIN muscle_names AS m ON m.old_name = j.value
	);
--> statement-breakpoint
WITH equipment_names(old_name, new_name) AS (
	VALUES
		('Gym mat', 'Gym Mat'),
		('Incline bench', 'Incline Bench'),
		('none (bodyweight exercise)', 'Bodyweight')
)
UPDATE `exercises`
SET
	`equipment` = CASE
		WHEN CASE WHEN json_valid(`equipment`) THEN CASE json_type(`equipment`) WHEN 'array' THEN `equipment` END END IS NULL THEN `equipment`
		ELSE (
			SELECT json_group_array(`name`) FROM (
				SELECT COALESCE(e.new_name, j.value) AS `name`, MIN(j.key) AS `position`
				FROM json_each(CASE WHEN json_valid(`equipment`) THEN CASE json_type(`equipment`) WHEN 'array' THEN `equipment` END END) AS j
				LEFT JOIN equipment_names AS e ON e.old_name = j.value
				GROUP BY 1
				ORDER BY `position`
			)
		)
	END
WHERE EXISTS (
		SELECT 1 FROM json_each(CASE WHEN json_valid(`equipment`) THEN CASE json_type(`equipment`) WHEN 'array' THEN `equipment` END END) AS j
		JOIN equipment_names AS e ON e.old_name = j.value
	);
