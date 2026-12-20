-- Adds CHECK constraints (enums, booleans, single-row tables), the missing
-- exercise_id indexes and a case-insensitive name index, and drops
-- app_settings.theme_mode (the app is dark-only) and measurements.unit (values
-- are canonical: kg for weight, cm for lengths).
-- Every copy below normalizes what it carries over, so a row written before
-- the constraints existed (or restored from an old backup) can't make the
-- migration fail and leave the app unable to start:
--   * exercises: `source` follows the WGER id; unknown tracking types become
--     weight_reps; muscle/equipment lists that aren't JSON arrays become NULL.
--   * unknown set types become 'normal'; an unknown session status becomes
--     completed when the session has an end time, cancelled otherwise.
--   * profile and app_settings keep their oldest row (the one the app already
--     read) under the fixed id 'singleton'; unknown units fall back to defaults.
--   * measurements of a type the app doesn't know are dropped: no screen could
--     show them. Any legacy lb/in row is converted, as 0003 did.
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`measurement_type` text NOT NULL,
	`value` real NOT NULL,
	`measured_at` text NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "measurements_type_check" CHECK("measurement_type" IN ('weight', 'height', 'chest', 'waist', 'hips', 'shoulders', 'left_arm', 'right_arm', 'left_thigh', 'right_thigh'))
);
--> statement-breakpoint
INSERT INTO `__new_measurements`("id", "measurement_type", "value", "measured_at", "notes", "created_at", "updated_at") SELECT "id", "measurement_type", CASE "unit" WHEN 'lb' THEN "value" * 0.45359237 WHEN 'in' THEN "value" * 2.54 ELSE "value" END, "measured_at", "notes", "created_at", "updated_at" FROM `measurements` WHERE "measurement_type" IN ('weight', 'height', 'chest', 'waist', 'hips', 'shoulders', 'left_arm', 'right_arm', 'left_thigh', 'right_thigh');--> statement-breakpoint
DROP TABLE `measurements`;--> statement-breakpoint
ALTER TABLE `__new_measurements` RENAME TO `measurements`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `measurements_type_measured_at_idx` ON `measurements` (`measurement_type`,`measured_at`);--> statement-breakpoint
CREATE TABLE `__new_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`wger_exercise_id` integer,
	`name` text NOT NULL,
	`description` text,
	`category` text,
	`equipment` text,
	`primary_muscles` text,
	`secondary_muscles` text,
	`image_url` text,
	`is_favorite` integer DEFAULT false NOT NULL,
	`source` text DEFAULT 'wger' NOT NULL,
	`tracking_type` text DEFAULT 'weight_reps' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "exercises_source_check" CHECK("source" IN ('wger', 'custom')),
	CONSTRAINT "exercises_tracking_type_check" CHECK("tracking_type" IN ('weight_reps', 'duration_distance')),
	CONSTRAINT "exercises_is_favorite_check" CHECK("is_favorite" IN (0, 1)),
	CONSTRAINT "exercises_source_wger_id_check" CHECK(("source" = 'custom') = ("wger_exercise_id" IS NULL))
);
--> statement-breakpoint
INSERT INTO `__new_exercises`("id", "wger_exercise_id", "name", "description", "category", "equipment", "primary_muscles", "secondary_muscles", "image_url", "is_favorite", "source", "tracking_type", "created_at", "updated_at") SELECT "id", "wger_exercise_id", "name", "description", "category", CASE WHEN json_valid("equipment") AND json_type("equipment") = 'array' THEN "equipment" END, CASE WHEN json_valid("primary_muscles") AND json_type("primary_muscles") = 'array' THEN "primary_muscles" END, CASE WHEN json_valid("secondary_muscles") AND json_type("secondary_muscles") = 'array' THEN "secondary_muscles" END, "image_url", CASE WHEN "is_favorite" THEN 1 ELSE 0 END, CASE WHEN "wger_exercise_id" IS NULL THEN 'custom' ELSE 'wger' END, CASE WHEN "tracking_type" IN ('weight_reps', 'duration_distance') THEN "tracking_type" ELSE 'weight_reps' END, "created_at", "updated_at" FROM `exercises`;--> statement-breakpoint
DROP TABLE `exercises`;--> statement-breakpoint
ALTER TABLE `__new_exercises` RENAME TO `exercises`;--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_wger_exercise_id_uidx` ON `exercises` (`wger_exercise_id`);--> statement-breakpoint
CREATE INDEX `exercises_name_idx` ON `exercises` ("name" COLLATE NOCASE);--> statement-breakpoint
CREATE TABLE `__new_app_settings` (
	`id` text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	`weight_unit` text DEFAULT 'lb' NOT NULL,
	`distance_unit` text DEFAULT 'mi' NOT NULL,
	`height_unit` text DEFAULT 'in' NOT NULL,
	`rest_timer_enabled` integer DEFAULT true NOT NULL,
	`rest_timer_default_seconds` integer DEFAULT 90 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "app_settings_singleton_check" CHECK("id" = 'singleton'),
	CONSTRAINT "app_settings_weight_unit_check" CHECK("weight_unit" IN ('lb', 'kg')),
	CONSTRAINT "app_settings_distance_unit_check" CHECK("distance_unit" IN ('mi', 'km')),
	CONSTRAINT "app_settings_height_unit_check" CHECK("height_unit" IN ('in', 'cm')),
	CONSTRAINT "app_settings_rest_timer_enabled_check" CHECK("rest_timer_enabled" IN (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_app_settings`("id", "weight_unit", "distance_unit", "height_unit", "rest_timer_enabled", "rest_timer_default_seconds", "created_at", "updated_at") SELECT 'singleton', CASE WHEN "weight_unit" IN ('lb', 'kg') THEN "weight_unit" ELSE 'lb' END, CASE WHEN "distance_unit" IN ('mi', 'km') THEN "distance_unit" ELSE 'mi' END, CASE WHEN "height_unit" IN ('in', 'cm') THEN "height_unit" ELSE 'in' END, CASE WHEN "rest_timer_enabled" THEN 1 ELSE 0 END, "rest_timer_default_seconds", "created_at", "updated_at" FROM `app_settings` ORDER BY "created_at" LIMIT 1;--> statement-breakpoint
DROP TABLE `app_settings`;--> statement-breakpoint
ALTER TABLE `__new_app_settings` RENAME TO `app_settings`;--> statement-breakpoint
CREATE TABLE `__new_profile` (
	`id` text PRIMARY KEY DEFAULT 'singleton' NOT NULL,
	`display_name` text NOT NULL,
	`date_of_birth` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "profile_singleton_check" CHECK("id" = 'singleton')
);
--> statement-breakpoint
INSERT INTO `__new_profile`("id", "display_name", "date_of_birth", "created_at", "updated_at") SELECT 'singleton', "display_name", "date_of_birth", "created_at", "updated_at" FROM `profile` ORDER BY "created_at" LIMIT 1;--> statement-breakpoint
DROP TABLE `profile`;--> statement-breakpoint
ALTER TABLE `__new_profile` RENAME TO `profile`;--> statement-breakpoint
CREATE TABLE `__new_workout_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_session_exercise_id` text NOT NULL,
	`order_index` integer DEFAULT 0 NOT NULL,
	`reps` integer,
	`weight` real,
	`duration_seconds` integer,
	`distance` real,
	`is_completed` integer DEFAULT false NOT NULL,
	`set_type` text DEFAULT 'normal' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`workout_session_exercise_id`) REFERENCES `workout_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workout_sets_set_type_check" CHECK("set_type" IN ('normal', 'warmup', 'drop', 'failure')),
	CONSTRAINT "workout_sets_is_completed_check" CHECK("is_completed" IN (0, 1))
);
--> statement-breakpoint
INSERT INTO `__new_workout_sets`("id", "workout_session_exercise_id", "order_index", "reps", "weight", "duration_seconds", "distance", "is_completed", "set_type", "created_at", "updated_at") SELECT "id", "workout_session_exercise_id", "order_index", "reps", "weight", "duration_seconds", "distance", CASE WHEN "is_completed" THEN 1 ELSE 0 END, CASE WHEN "set_type" IN ('normal', 'warmup', 'drop', 'failure') THEN "set_type" ELSE 'normal' END, "created_at", "updated_at" FROM `workout_sets`;--> statement-breakpoint
DROP TABLE `workout_sets`;--> statement-breakpoint
ALTER TABLE `__new_workout_sets` RENAME TO `workout_sets`;--> statement-breakpoint
CREATE INDEX `workout_sets_wse_id_idx` ON `workout_sets` (`workout_session_exercise_id`);--> statement-breakpoint
CREATE INDEX `wse_exercise_id_idx` ON `workout_session_exercises` (`exercise_id`);--> statement-breakpoint
CREATE INDEX `wte_exercise_id_idx` ON `workout_template_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `__new_workout_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text,
	`name` text NOT NULL,
	`started_at` text NOT NULL,
	`completed_at` text,
	`duration_seconds` integer,
	`notes` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `workout_templates`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "workout_sessions_status_check" CHECK("status" IN ('active', 'completed', 'cancelled'))
);
--> statement-breakpoint
INSERT INTO `__new_workout_sessions`("id", "template_id", "name", "started_at", "completed_at", "duration_seconds", "notes", "status", "created_at", "updated_at") SELECT "id", "template_id", "name", "started_at", "completed_at", "duration_seconds", "notes", CASE WHEN "status" IN ('active', 'completed', 'cancelled') THEN "status" WHEN "completed_at" IS NOT NULL THEN 'completed' ELSE 'cancelled' END, "created_at", "updated_at" FROM `workout_sessions`;--> statement-breakpoint
DROP TABLE `workout_sessions`;--> statement-breakpoint
ALTER TABLE `__new_workout_sessions` RENAME TO `workout_sessions`;--> statement-breakpoint
CREATE INDEX `workout_sessions_started_at_idx` ON `workout_sessions` (`started_at`);--> statement-breakpoint
CREATE INDEX `workout_sessions_completed_at_idx` ON `workout_sessions` (`completed_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `workout_sessions_one_active_uidx` ON `workout_sessions` (`status`) WHERE "workout_sessions"."status" = 'active';--> statement-breakpoint
CREATE TABLE `__new_workout_template_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`template_exercise_id` text NOT NULL,
	`order_index` integer DEFAULT 0 NOT NULL,
	`target_reps` integer,
	`target_weight` real,
	`target_duration_seconds` integer,
	`target_distance` real,
	`set_type` text DEFAULT 'normal' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`template_exercise_id`) REFERENCES `workout_template_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workout_template_sets_set_type_check" CHECK("set_type" IN ('normal', 'warmup', 'drop', 'failure'))
);
--> statement-breakpoint
INSERT INTO `__new_workout_template_sets`("id", "template_exercise_id", "order_index", "target_reps", "target_weight", "target_duration_seconds", "target_distance", "set_type", "created_at", "updated_at") SELECT "id", "template_exercise_id", "order_index", "target_reps", "target_weight", "target_duration_seconds", "target_distance", CASE WHEN "set_type" IN ('normal', 'warmup', 'drop', 'failure') THEN "set_type" ELSE 'normal' END, "created_at", "updated_at" FROM `workout_template_sets`;--> statement-breakpoint
DROP TABLE `workout_template_sets`;--> statement-breakpoint
ALTER TABLE `__new_workout_template_sets` RENAME TO `workout_template_sets`;--> statement-breakpoint
CREATE INDEX `wts_template_exercise_id_idx` ON `workout_template_sets` (`template_exercise_id`);