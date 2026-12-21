import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { File } from "expo-file-system";
import {
  defaultDatabaseDirectory,
  openDatabaseSync,
  type SQLiteDatabase,
} from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";

import { db } from "@/db/client";
import {
  exercises,
  measurements,
  profile,
  SINGLETON_ID,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from "@/db/schema";
import { chunk, createUuid, nowUtc } from "@/db/utils";
import {
  isEmptyV1Import,
  parseV1Tables,
  planV1Import,
  summarizeV1Import,
  V1_TABLE_NAMES,
  type V1Data,
  type V1ImportSummary,
  type V1RawTables,
} from "@/features/backup/v1Import";

/** v1's database file, in expo-sqlite's default folder next to v2's. */
const V1_DATABASE_NAME = "workouts";
/** Set once the v1 file has been imported, so it never is twice. */
const V1_IMPORT_DONE_KEY = "v1-import-done";

/** Reads every v1 table the file has; a missing table reads as empty. */
export function readV1Tables(
  database: Pick<SQLiteDatabase, "getAllSync">,
): V1RawTables {
  const present = new Set(
    database
      .getAllSync<{
        name: string;
      }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .map((row) => row.name),
  );
  const tables = {} as V1RawTables;
  for (const name of V1_TABLE_NAMES) {
    tables[name] = present.has(name)
      ? database.getAllSync<unknown>(`SELECT * FROM "${name}"`)
      : [];
  }
  return tables;
}

/**
 * Writes v1's data into the v2 database in one transaction, attaching it to
 * exercises the user already has. Returns what was imported, or null when
 * there was nothing to import.
 */
export function writeV1Import(
  data: V1Data,
  now: string = nowUtc(),
  createId: () => string = createUuid,
): V1ImportSummary | null {
  return db.transaction((tx) => {
    const wgerIds = [...new Set(data.exercises.map((row) => row.id))];
    const existing = chunk(wgerIds).flatMap((ids) =>
      tx
        .select({
          id: exercises.id,
          wgerExerciseId: exercises.wgerExerciseId,
          isFavorite: exercises.isFavorite,
        })
        .from(exercises)
        .where(
          and(
            inArray(exercises.wgerExerciseId, ids),
            isNotNull(exercises.wgerExerciseId),
          ),
        )
        .all(),
    );
    const currentProfile = tx
      .select({ dateOfBirth: profile.dateOfBirth })
      .from(profile)
      .where(eq(profile.id, SINGLETON_ID))
      .get();

    const plan = planV1Import(data, {
      existingExercises: new Map(
        existing.map((row) => [
          row.wgerExerciseId as number,
          { id: row.id, isFavorite: row.isFavorite },
        ]),
      ),
      profileDateOfBirth: currentProfile
        ? currentProfile.dateOfBirth
        : undefined,
      now,
      createId,
    });
    if (isEmptyV1Import(plan)) return null;

    const insertAll = <T>(rows: T[], insert: (batch: T[]) => void) => {
      for (const batch of chunk(rows)) insert(batch);
    };
    insertAll(plan.newExercises, (batch) =>
      tx.insert(exercises).values(batch).run(),
    );
    if (plan.exerciseIdsToFavorite.length > 0) {
      insertAll(plan.exerciseIdsToFavorite, (batch) =>
        tx
          .update(exercises)
          .set({ isFavorite: true, updatedAt: now })
          .where(inArray(exercises.id, batch))
          .run(),
      );
    }
    insertAll(plan.templates, (batch) =>
      tx.insert(workoutTemplates).values(batch).run(),
    );
    insertAll(plan.templateExercises, (batch) =>
      tx.insert(workoutTemplateExercises).values(batch).run(),
    );
    insertAll(plan.templateSets, (batch) =>
      tx.insert(workoutTemplateSets).values(batch).run(),
    );
    insertAll(plan.sessions, (batch) =>
      tx.insert(workoutSessions).values(batch).run(),
    );
    insertAll(plan.sessionExercises, (batch) =>
      tx.insert(workoutSessionExercises).values(batch).run(),
    );
    insertAll(plan.sets, (batch) => tx.insert(workoutSets).values(batch).run());
    insertAll(plan.measurements, (batch) =>
      tx.insert(measurements).values(batch).run(),
    );
    if (plan.dateOfBirth) {
      tx.update(profile)
        .set({ dateOfBirth: plan.dateOfBirth, updatedAt: now })
        .where(and(eq(profile.id, SINGLETON_ID), isNull(profile.dateOfBirth)))
        .run();
    }
    return summarizeV1Import(plan);
  });
}

function closeQuietly(database: SQLiteDatabase | null): void {
  try {
    database?.closeSync();
  } catch {
    // Nothing was written to it; a failed close changes nothing.
  }
}

/**
 * Imports the original app's data the first time v2 starts on a phone that
 * had v1, then never again. v1's file is only read, never changed or deleted,
 * so a failed import loses nothing and is tried again on the next launch.
 *
 * Runs after migrations and before any screen mounts, so no query cache needs
 * refreshing. Returns what was imported, or null when there was nothing (no v1
 * file, an empty one, or already imported).
 */
export function importV1DatabaseOnce(): V1ImportSummary | null {
  if (Storage.getItemSync(V1_IMPORT_DONE_KEY)) return null;
  const file = new File(`file://${defaultDatabaseDirectory}`, V1_DATABASE_NAME);
  if (!file.exists) return null;

  let v1: SQLiteDatabase | null = null;
  let raw: V1RawTables;
  try {
    v1 = openDatabaseSync(V1_DATABASE_NAME, { useNewConnection: true });
    raw = readV1Tables(v1);
  } finally {
    closeQuietly(v1);
  }
  const summary = writeV1Import(parseV1Tables(raw));
  Storage.setItemSync(V1_IMPORT_DONE_KEY, nowUtc());
  return summary;
}

/**
 * `importV1DatabaseOnce` for app start: a failure is logged, not thrown, so a
 * damaged v1 file can never keep the app from opening.
 */
export function importV1DatabaseOnStartup(): V1ImportSummary | null {
  try {
    return importV1DatabaseOnce();
  } catch (error) {
    console.warn("Couldn't import v1 data", error);
    return null;
  }
}
