-- The original app's (v1) final schema: its 14 drizzle migrations applied in
-- order, then dumped. Used to build v1 databases for the import tests.
CREATE TABLE "routines" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `name` text NOT NULL,
  `description` text,
  `date_created` text NOT NULL,
  `last_updated` text NOT NULL
);
CREATE TABLE "exercises" (
  `id` integer PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `category` text NOT NULL,
  `image` text
, `is_favorite` integer DEFAULT false);
CREATE TABLE "routine_exercises" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `routine_id` integer NOT NULL,
  `exercise_id` integer NOT NULL,
  `order` integer DEFAULT 0,
  FOREIGN KEY (`routine_id`) REFERENCES `routines`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict
);
CREATE TABLE "routine_schedule" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `routine_id` integer NOT NULL,
  `day` integer NOT NULL,
  FOREIGN KEY (`routine_id`) REFERENCES `routines`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE TABLE "workout_sets" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `workout_id` integer NOT NULL,
  `order` integer NOT NULL,
  `reps` integer,
  `weight` real,
  `duration` text,
  FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade
);
CREATE TABLE "workouts" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `date_created` text NOT NULL,
  `last_updated` text NOT NULL,
  `date` text NOT NULL,
  `mode` integer DEFAULT 0 NOT NULL,
  `notes` text,
  `routine_id` integer,
  `exercise_id` integer NOT NULL,
  FOREIGN KEY (`routine_id`) REFERENCES `routines`(`id`) ON UPDATE no action ON DELETE set null,
  FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict
);
CREATE TABLE "weight_history" (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `weight` real NOT NULL,
  `date_created` text NOT NULL
);
CREATE TABLE `user_settings` (
  `key` text PRIMARY KEY NOT NULL,
  `value` text NOT NULL
);
