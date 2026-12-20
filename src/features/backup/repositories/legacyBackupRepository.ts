import { z } from "zod";

import { db } from "@/db/client";
import { APP_MIGRATIONS } from "@/db/init";
import {
  appSettings,
  DISTANCE_UNITS,
  EXERCISE_SOURCES,
  exercises,
  HEIGHT_UNITS,
  measurements,
  profile,
  SET_TYPES,
  THEME_MODES,
  WEIGHT_UNITS,
  WORKOUT_SESSION_STATUSES,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from "@/db/schema";
import { chunk } from "@/db/utils";
import {
  deleteEverything,
  insertDefaultSettingsIfMissing,
} from "@/features/backup/repositories/backupRepository";
import {
  BackupFormatError,
  DAMAGED_BACKUP_MESSAGE,
  NOT_A_BACKUP_MESSAGE,
} from "@/features/backup/errors";

/**
 * Restore for v1 backups: a JSON object holding every table's rows. The app
 * no longer writes these, but people already have them. They only restore
 * into the schema they were taken at, which is the migration tag they record.
 *
 * The row schemas below are that schema. `satisfies` ties each one to the
 * table's row type, so `tsc` fails here when a migration changes a table:
 * these files then need a converter (rows into a database at their migration,
 * then the SQLite restore path, which migrates forward) instead of a direct
 * insert.
 */

export const BACKUP_FORMAT = "rep-report-backup";
export const BACKUP_VERSION = 1;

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
}) satisfies z.ZodType<typeof exercises.$inferSelect>;

const workoutTemplateRow = z.object({
  id,
  name: z.string(),
  description: optionalText,
  ...timestamps,
}) satisfies z.ZodType<typeof workoutTemplates.$inferSelect>;

const workoutTemplateExerciseRow = z.object({
  id,
  templateId: id,
  exerciseId: id,
  orderIndex: int,
  notes: optionalText,
  ...timestamps,
}) satisfies z.ZodType<typeof workoutTemplateExercises.$inferSelect>;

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
}) satisfies z.ZodType<typeof workoutTemplateSets.$inferSelect>;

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
}) satisfies z.ZodType<typeof workoutSessions.$inferSelect>;

const workoutSessionExerciseRow = z.object({
  id,
  workoutSessionId: id,
  exerciseId: id,
  orderIndex: int,
  notes: optionalText,
  ...timestamps,
}) satisfies z.ZodType<typeof workoutSessionExercises.$inferSelect>;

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
}) satisfies z.ZodType<typeof workoutSets.$inferSelect>;

const profileRow = z.object({
  id,
  displayName: z.string(),
  dateOfBirth: optionalText,
  ...timestamps,
}) satisfies z.ZodType<typeof profile.$inferSelect>;

const measurementRow = z.object({
  id,
  measurementType: z.string().min(1),
  value: z.number(),
  unit: z.string().min(1),
  measuredAt: isoText,
  notes: optionalText,
  ...timestamps,
}) satisfies z.ZodType<typeof measurements.$inferSelect>;

const appSettingsRow = z.object({
  id,
  weightUnit: z.enum(WEIGHT_UNITS),
  distanceUnit: z.enum(DISTANCE_UNITS),
  heightUnit: z.enum(HEIGHT_UNITS),
  themeMode: z.enum(THEME_MODES),
  restTimerEnabled: flag,
  restTimerDefaultSeconds: int.min(0),
  ...timestamps,
}) satisfies z.ZodType<typeof appSettings.$inferSelect>;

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
  const currentTag = APP_MIGRATIONS[APP_MIGRATIONS.length - 1].tag;
  if (outer.data.version !== BACKUP_VERSION || outer.data.migration !== currentTag) {
    throw new BackupFormatError(
      "This backup was made by a different version of Rep Report and can't be restored here.",
    );
  }

  const data = legacyBackupData.safeParse(outer.data.data);
  if (!data.success) throw new BackupFormatError(DAMAGED_BACKUP_MESSAGE);
  return data.data;
}

/**
 * Replaces everything on the device with a v1 backup, in one transaction: a
 * row the database rejects (a broken reference, a second active workout)
 * rolls the whole restore back, leaving the current data exactly as it was.
 *
 * `db.transaction` on expo-sqlite is synchronous - nothing inside awaits.
 */
export function importLegacyBackup(data: LegacyBackupData): void {
  db.transaction((tx) => {
    deleteEverything(tx);
    // Parents before children.
    for (const batch of chunk(data.exercises)) tx.insert(exercises).values(batch).run();
    for (const batch of chunk(data.workoutTemplates)) {
      tx.insert(workoutTemplates).values(batch).run();
    }
    for (const batch of chunk(data.workoutTemplateExercises)) {
      tx.insert(workoutTemplateExercises).values(batch).run();
    }
    for (const batch of chunk(data.workoutTemplateSets)) {
      tx.insert(workoutTemplateSets).values(batch).run();
    }
    for (const batch of chunk(data.workoutSessions)) tx.insert(workoutSessions).values(batch).run();
    for (const batch of chunk(data.workoutSessionExercises)) {
      tx.insert(workoutSessionExercises).values(batch).run();
    }
    for (const batch of chunk(data.workoutSets)) tx.insert(workoutSets).values(batch).run();
    for (const batch of chunk(data.profile)) tx.insert(profile).values(batch).run();
    for (const batch of chunk(data.measurements)) tx.insert(measurements).values(batch).run();
    for (const batch of chunk(data.appSettings)) tx.insert(appSettings).values(batch).run();
    // A backup without settings still needs them.
    insertDefaultSettingsIfMissing(tx);
  });
}
