import { z } from "zod";

import { runMigrations, type Migration, type SqlExecutor } from "@/db/migrate";
import {
  DISTANCE_UNITS,
  EXERCISE_SOURCES,
  HEIGHT_UNITS,
  SET_TYPES,
  WEIGHT_UNITS,
  WORKOUT_SESSION_STATUSES,
} from "@/db/schema";
import {
  BackupFormatError,
  DAMAGED_BACKUP_MESSAGE,
  NOT_A_BACKUP_MESSAGE,
} from "@/features/backup/errors";

/**
 * v1 backups: a JSON object holding every table's rows, taken at migration
 * 0003. The app no longer writes these, but people already have them.
 *
 * The row schemas below are frozen at that migration: they describe the file,
 * not today's tables. Restoring writes the rows into a database migrated only
 * to 0003 (`writeLegacyBackup`), then hands that file to the SQLite restore
 * path, which migrates it forward like any older backup.
 *
 * Pure (no Expo imports), so tests can drive it with any synchronous SQLite.
 */

export const BACKUP_FORMAT = "rep-report-backup";
export const BACKUP_VERSION = 1;
/** The only schema v1 backups were ever written at. */
export const LEGACY_MIGRATION_TAG = "0003_cool_malcolm_colcord";
/** `app_settings.theme_mode` existed until 0005 (the app is dark-only). */
const LEGACY_THEME_MODES = ["system", "light", "dark"] as const;

const id = z.string().min(1);
const isoText = z.string().min(1);
const optionalText = z.string().nullable();
const optionalId = z.string().min(1).nullable();
const int = z.number().int();
const optionalInt = int.nullable();
const optionalReal = z.number().nullable();
const flag = int.min(0).max(1);
const timestamps = { createdAt: isoText, updatedAt: isoText };

const exerciseRow = z.object({
  id,
  wgerExerciseId: optionalInt,
  name: z.string(),
  description: optionalText,
  category: optionalText,
  equipment: optionalText,
  primaryMuscles: optionalText,
  secondaryMuscles: optionalText,
  imageUrl: optionalText,
  isFavorite: flag,
  source: z.enum(EXERCISE_SOURCES),
  ...timestamps,
});

const workoutTemplateRow = z.object({
  id,
  name: z.string(),
  description: optionalText,
  ...timestamps,
});

const workoutTemplateExerciseRow = z.object({
  id,
  templateId: id,
  exerciseId: id,
  orderIndex: int,
  notes: optionalText,
  ...timestamps,
});

const workoutTemplateSetRow = z.object({
  id,
  templateExerciseId: id,
  orderIndex: int,
  targetReps: optionalInt,
  targetWeight: optionalReal,
  targetDurationSeconds: optionalInt,
  targetDistance: optionalReal,
  setType: z.enum(SET_TYPES),
  ...timestamps,
});

const workoutSessionRow = z.object({
  id,
  templateId: optionalId,
  name: z.string(),
  startedAt: isoText,
  completedAt: isoText.nullable(),
  durationSeconds: optionalInt,
  notes: optionalText,
  status: z.enum(WORKOUT_SESSION_STATUSES),
  ...timestamps,
});

const workoutSessionExerciseRow = z.object({
  id,
  workoutSessionId: id,
  exerciseId: id,
  orderIndex: int,
  notes: optionalText,
  ...timestamps,
});

const workoutSetRow = z.object({
  id,
  workoutSessionExerciseId: id,
  orderIndex: int,
  reps: optionalInt,
  weight: optionalReal,
  durationSeconds: optionalInt,
  distance: optionalReal,
  isCompleted: flag,
  setType: z.enum(SET_TYPES),
  ...timestamps,
});

const profileRow = z.object({
  id,
  displayName: z.string(),
  dateOfBirth: optionalText,
  ...timestamps,
});

const measurementRow = z.object({
  id,
  measurementType: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1),
  measuredAt: isoText,
  notes: optionalText,
  ...timestamps,
});

const appSettingsRow = z.object({
  id,
  weightUnit: z.enum(WEIGHT_UNITS),
  distanceUnit: z.enum(DISTANCE_UNITS),
  heightUnit: z.enum(HEIGHT_UNITS),
  themeMode: z.enum(LEGACY_THEME_MODES),
  restTimerEnabled: flag,
  restTimerDefaultSeconds: int.min(0),
  ...timestamps,
});

const legacyBackupData = z.object({
  exercises: z.array(exerciseRow),
  workoutTemplates: z.array(workoutTemplateRow),
  workoutTemplateExercises: z.array(workoutTemplateExerciseRow),
  workoutTemplateSets: z.array(workoutTemplateSetRow),
  workoutSessions: z.array(workoutSessionRow),
  workoutSessionExercises: z.array(workoutSessionExerciseRow),
  workoutSets: z.array(workoutSetRow),
  profile: z.array(profileRow),
  measurements: z.array(measurementRow),
  appSettings: z.array(appSettingsRow),
});

export type LegacyBackupData = z.infer<typeof legacyBackupData>;

const envelope = z.object({
  format: z.unknown(),
  version: z.unknown(),
  migration: z.unknown(),
  data: z.unknown(),
});

/** Validates an untrusted v1 backup, every row included. */
export function parseLegacyBackup(text: string): LegacyBackupData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new BackupFormatError(NOT_A_BACKUP_MESSAGE);
  }

  const outer = envelope.safeParse(parsed);
  if (!outer.success || outer.data.format !== BACKUP_FORMAT) {
    throw new BackupFormatError(NOT_A_BACKUP_MESSAGE);
  }
  if (
    outer.data.version !== BACKUP_VERSION ||
    outer.data.migration !== LEGACY_MIGRATION_TAG
  ) {
    throw new BackupFormatError(
      "This backup was made by a different version of Rep Report and can't be restored here.",
    );
  }

  const data = legacyBackupData.safeParse(outer.data.data);
  if (!data.success) throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
  return data.data;
}

/** Parents before children, so foreign keys hold as each table fills. */
const TABLES: readonly {
  name: string;
  rows: (data: LegacyBackupData) => object[];
}[] = [
  { name: "exercises", rows: (data) => data.exercises },
  { name: "workout_templates", rows: (data) => data.workoutTemplates },
  {
    name: "workout_template_exercises",
    rows: (data) => data.workoutTemplateExercises,
  },
  { name: "workout_template_sets", rows: (data) => data.workoutTemplateSets },
  { name: "workout_sessions", rows: (data) => data.workoutSessions },
  {
    name: "workout_session_exercises",
    rows: (data) => data.workoutSessionExercises,
  },
  { name: "workout_sets", rows: (data) => data.workoutSets },
  { name: "profile", rows: (data) => data.profile },
  { name: "measurements", rows: (data) => data.measurements },
  { name: "app_settings", rows: (data) => data.appSettings },
];

/** Every column at 0003 is the snake_case of its key in the file. */
function columnName(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * Builds the v1 backup's database in `target`, an empty database: migrates it
 * to 0003 with `migrations` (the app's full list), then inserts every row in
 * one transaction. A row SQLite rejects (a broken reference, a second active
 * workout) throws `BackupFormatError`; settings are filled in later by the
 * SQLite restore path if the file has none.
 */
export function writeLegacyBackup(
  target: SqlExecutor,
  data: LegacyBackupData,
  migrations: readonly Migration[],
): void {
  const end = migrations.findIndex(
    (migration) => migration.tag === LEGACY_MIGRATION_TAG,
  );
  if (end === -1) throw new Error(`Missing migration: ${LEGACY_MIGRATION_TAG}`);
  runMigrations(target, migrations.slice(0, end + 1));

  target.exec("BEGIN");
  try {
    for (const table of TABLES) {
      for (const row of table.rows(data)) {
        const entries = Object.entries(row) as [
          string,
          string | number | null,
        ][];
        const columns = entries
          .map(([key]) => `"${columnName(key)}"`)
          .join(", ");
        const placeholders = entries.map(() => "?").join(", ");
        target.run(
          `INSERT INTO "${table.name}" (${columns}) VALUES (${placeholders})`,
          entries.map(([, value]) => value),
        );
      }
    }
    target.exec("COMMIT");
  } catch {
    target.exec("ROLLBACK");
    throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
  }
}
