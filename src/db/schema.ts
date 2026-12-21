import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const EXERCISE_SOURCES = ["wger", "custom"] as const;
export type ExerciseSource = (typeof EXERCISE_SOURCES)[number];

/**
 * How sets of an exercise are logged: reps × weight, or duration + distance.
 * Drives the set inputs, and keeps duration exercises out of strength records
 * and charts. Derived from the category when an exercise is first stored.
 */
export const TRACKING_TYPES = ["weight_reps", "duration_distance"] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const SET_TYPES = ["normal", "warmup", "drop", "failure"] as const;
export type SetType = (typeof SET_TYPES)[number];

export const WORKOUT_SESSION_STATUSES = [
  "active",
  "completed",
  "cancelled",
] as const;
export type WorkoutSessionStatus = (typeof WORKOUT_SESSION_STATUSES)[number];

export const WEIGHT_UNITS = ["lb", "kg"] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

export const DISTANCE_UNITS = ["mi", "km"] as const;
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

export const HEIGHT_UNITS = ["in", "cm"] as const;
export type HeightUnit = (typeof HEIGHT_UNITS)[number];

export const MEASUREMENT_TYPES = [
  "weight",
  "height",
  "chest",
  "waist",
  "hips",
  "shoulders",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const;
export type MeasurementType = (typeof MEASUREMENT_TYPES)[number];

/** The fixed primary key of the single-row tables (`profile`, `app_settings`). */
export const SINGLETON_ID = "singleton";

/**
 * The settings a fresh install starts with: the `app_settings` column defaults
 * (which seed the row) and what screens show before settings load.
 */
export const DEFAULT_APP_SETTINGS: {
  readonly weightUnit: WeightUnit;
  readonly distanceUnit: DistanceUnit;
  readonly heightUnit: HeightUnit;
  readonly restTimerEnabled: boolean;
  readonly restTimerDefaultSeconds: number;
} = {
  weightUnit: "lb",
  distanceUnit: "mi",
  heightUnit: "in",
  restTimerEnabled: true,
  restTimerDefaultSeconds: 90,
};

/*
 * CHECK constraints are written as raw SQL on bare column names: drizzle-kit
 * renders column references table-qualified, which a table rebuild (CREATE
 * TABLE `__new_x`) can't resolve. Values are this file's own constants, never
 * user input.
 */
function oneOf(column: string, values: readonly string[]) {
  return sql.raw(
    `"${column}" IN (${values.map((value) => `'${value}'`).join(", ")})`,
  );
}

function isBoolean(column: string) {
  return sql.raw(`"${column}" IN (0, 1)`);
}

function isSingleton() {
  return sql.raw(`"id" = '${SINGLETON_ID}'`);
}

const timestampColumns = {
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
};

export const exercises = sqliteTable(
  "exercises",
  {
    id: text("id").primaryKey().notNull(),
    wgerExerciseId: integer("wger_exercise_id"),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category"),
    // JSON arrays of names; NULL when empty.
    equipment: text("equipment", { mode: "json" }).$type<string[]>(),
    primaryMuscles: text("primary_muscles", { mode: "json" }).$type<string[]>(),
    secondaryMuscles: text("secondary_muscles", { mode: "json" }).$type<
      string[]
    >(),
    imageUrl: text("image_url"),
    isFavorite: integer("is_favorite", { mode: "boolean" })
      .notNull()
      .default(false),
    source: text("source", { enum: EXERCISE_SOURCES })
      .notNull()
      .default("wger"),
    trackingType: text("tracking_type", { enum: TRACKING_TYPES })
      .notNull()
      .default("weight_reps"),
    /**
     * Set when a custom exercise the user deleted is still referenced by logged
     * workouts (the foreign keys are RESTRICT): it stays for that history but
     * leaves search, Saved and the exercise pickers. NULL for everything else.
     */
    archivedAt: text("archived_at"),
    ...timestampColumns,
  },
  (table) => [
    uniqueIndex("exercises_wger_exercise_id_uidx").on(table.wgerExerciseId),
    // Names sort case-insensitively ("push day" before "Upper").
    index("exercises_name_idx").on(sql.raw(`"name" COLLATE NOCASE`)),
    check("exercises_source_check", oneOf("source", EXERCISE_SOURCES)),
    check(
      "exercises_tracking_type_check",
      oneOf("tracking_type", TRACKING_TYPES),
    ),
    check("exercises_is_favorite_check", isBoolean("is_favorite")),
    // A WGER exercise always carries its WGER id; a custom one never does.
    check(
      "exercises_source_wger_id_check",
      sql.raw(`("source" = 'custom') = ("wger_exercise_id" IS NULL)`),
    ),
  ],
);

export const workoutTemplates = sqliteTable("workout_templates", {
  id: text("id").primaryKey().notNull(),
  name: text("name").notNull(),
  description: text("description"),
  ...timestampColumns,
});

export const workoutTemplateExercises = sqliteTable(
  "workout_template_exercises",
  {
    id: text("id").primaryKey().notNull(),
    templateId: text("template_id")
      .notNull()
      .references(() => workoutTemplates.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "restrict" }),
    orderIndex: integer("order_index").notNull().default(0),
    notes: text("notes"),
    ...timestampColumns,
  },
  (table) => [
    index("wte_template_id_idx").on(table.templateId),
    index("wte_exercise_id_idx").on(table.exerciseId),
  ],
);

export const workoutTemplateSets = sqliteTable(
  "workout_template_sets",
  {
    id: text("id").primaryKey().notNull(),
    templateExerciseId: text("template_exercise_id")
      .notNull()
      .references(() => workoutTemplateExercises.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    targetReps: integer("target_reps"),
    targetWeight: real("target_weight"),
    targetDurationSeconds: integer("target_duration_seconds"),
    targetDistance: real("target_distance"),
    setType: text("set_type", { enum: SET_TYPES }).notNull().default("normal"),
    ...timestampColumns,
  },
  (table) => [
    index("wts_template_exercise_id_idx").on(table.templateExerciseId),
    check("workout_template_sets_set_type_check", oneOf("set_type", SET_TYPES)),
  ],
);

export const workoutSessions = sqliteTable(
  "workout_sessions",
  {
    id: text("id").primaryKey().notNull(),
    templateId: text("template_id").references(() => workoutTemplates.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    startedAt: text("started_at").notNull(),
    completedAt: text("completed_at"),
    durationSeconds: integer("duration_seconds"),
    notes: text("notes"),
    status: text("status", { enum: WORKOUT_SESSION_STATUSES })
      .notNull()
      .default("active"),
    ...timestampColumns,
  },
  (table) => [
    index("workout_sessions_started_at_idx").on(table.startedAt),
    index("workout_sessions_completed_at_idx").on(table.completedAt),
    // The app supports exactly one workout in progress. Enforcing it here rather
    // than in UI code means no caller - however stale its cache - can create a
    // second one: the insert fails instead.
    uniqueIndex("workout_sessions_one_active_uidx")
      .on(table.status)
      .where(sql`${table.status} = 'active'`),
    check(
      "workout_sessions_status_check",
      oneOf("status", WORKOUT_SESSION_STATUSES),
    ),
  ],
);

export const workoutSessionExercises = sqliteTable(
  "workout_session_exercises",
  {
    id: text("id").primaryKey().notNull(),
    workoutSessionId: text("workout_session_id")
      .notNull()
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "restrict" }),
    orderIndex: integer("order_index").notNull().default(0),
    notes: text("notes"),
    ...timestampColumns,
  },
  (table) => [
    index("wse_workout_session_id_idx").on(table.workoutSessionId),
    index("wse_exercise_id_idx").on(table.exerciseId),
  ],
);

export const workoutSets = sqliteTable(
  "workout_sets",
  {
    id: text("id").primaryKey().notNull(),
    workoutSessionExerciseId: text("workout_session_exercise_id")
      .notNull()
      .references(() => workoutSessionExercises.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    reps: integer("reps"),
    weight: real("weight"),
    durationSeconds: integer("duration_seconds"),
    distance: real("distance"),
    isCompleted: integer("is_completed", { mode: "boolean" })
      .notNull()
      .default(false),
    setType: text("set_type", { enum: SET_TYPES }).notNull().default("normal"),
    ...timestampColumns,
  },
  (table) => [
    index("workout_sets_wse_id_idx").on(table.workoutSessionExerciseId),
    check("workout_sets_set_type_check", oneOf("set_type", SET_TYPES)),
    check("workout_sets_is_completed_check", isBoolean("is_completed")),
  ],
);

/** A single row, id `SINGLETON_ID`. */
export const profile = sqliteTable(
  "profile",
  {
    id: text("id").primaryKey().notNull().default(SINGLETON_ID),
    displayName: text("display_name").notNull(),
    dateOfBirth: text("date_of_birth"),
    ...timestampColumns,
  },
  () => [check("profile_singleton_check", isSingleton())],
);

export const measurements = sqliteTable(
  "measurements",
  {
    id: text("id").primaryKey().notNull(),
    measurementType: text("measurement_type", {
      enum: MEASUREMENT_TYPES,
    }).notNull(),
    // Canonical: kg for weight, cm for every other type.
    value: real("value").notNull(),
    measuredAt: text("measured_at").notNull(),
    notes: text("notes"),
    ...timestampColumns,
  },
  (table) => [
    // Every read is one type in date order.
    index("measurements_type_measured_at_idx").on(
      table.measurementType,
      table.measuredAt,
    ),
    check(
      "measurements_type_check",
      oneOf("measurement_type", MEASUREMENT_TYPES),
    ),
  ],
);

/** A single row, id `SINGLETON_ID`. */
export const appSettings = sqliteTable(
  "app_settings",
  {
    id: text("id").primaryKey().notNull().default(SINGLETON_ID),
    weightUnit: text("weight_unit", { enum: WEIGHT_UNITS })
      .notNull()
      .default(DEFAULT_APP_SETTINGS.weightUnit),
    distanceUnit: text("distance_unit", { enum: DISTANCE_UNITS })
      .notNull()
      .default(DEFAULT_APP_SETTINGS.distanceUnit),
    heightUnit: text("height_unit", { enum: HEIGHT_UNITS })
      .notNull()
      .default(DEFAULT_APP_SETTINGS.heightUnit),
    restTimerEnabled: integer("rest_timer_enabled", { mode: "boolean" })
      .notNull()
      .default(DEFAULT_APP_SETTINGS.restTimerEnabled),
    restTimerDefaultSeconds: integer("rest_timer_default_seconds")
      .notNull()
      .default(DEFAULT_APP_SETTINGS.restTimerDefaultSeconds),
    ...timestampColumns,
  },
  () => [
    check("app_settings_singleton_check", isSingleton()),
    check("app_settings_weight_unit_check", oneOf("weight_unit", WEIGHT_UNITS)),
    check(
      "app_settings_distance_unit_check",
      oneOf("distance_unit", DISTANCE_UNITS),
    ),
    check("app_settings_height_unit_check", oneOf("height_unit", HEIGHT_UNITS)),
    check(
      "app_settings_rest_timer_enabled_check",
      isBoolean("rest_timer_enabled"),
    ),
  ],
);

export type Exercise = typeof exercises.$inferSelect;
export type WorkoutTemplate = typeof workoutTemplates.$inferSelect;
export type WorkoutTemplateExercise =
  typeof workoutTemplateExercises.$inferSelect;
export type WorkoutTemplateSet = typeof workoutTemplateSets.$inferSelect;
export type WorkoutSession = typeof workoutSessions.$inferSelect;
export type Profile = typeof profile.$inferSelect;
export type Measurement = typeof measurements.$inferSelect;
export type AppSettings = typeof appSettings.$inferSelect;
