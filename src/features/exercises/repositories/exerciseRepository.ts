import {
  and,
  countDistinct,
  eq,
  exists,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { db } from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutTemplateExercises,
  workoutTemplates,
  type TrackingType,
} from "@/db/schema";
import { createUuid, nowUtc } from "@/db/utils";
import { trackingTypeForCategory } from "@/features/exercises/tracking";
import type { Exercise, RemoteExercise } from "@/features/exercises/types";

type ExerciseDetails = {
  name: string;
  description?: string | null;
  category?: string | null;
  equipment?: string[];
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  imageUrl?: string | null;
  isFavorite?: boolean;
  /** Defaults to what the category implies. */
  trackingType?: TrackingType;
};

/** A WGER exercise always carries its WGER id; a custom one never does (the schema checks it). */
export type CreateExerciseInput = ExerciseDetails &
  (
    | { source: "wger"; wgerExerciseId: number }
    | { source: "custom"; wgerExerciseId?: null }
  );

/** What can change on an existing exercise: never its source or WGER id. */
export type ExercisePatch = Partial<ExerciseDetails>;

/** Names sort case-insensitively ("push day" before "Upper"); the name index matches. */
const byName = sql`${exercises.name} COLLATE NOCASE`;

/** Lists are stored as JSON arrays, NULL when empty. */
function listOrNull(value: string[] | undefined): string[] | null {
  return value && value.length > 0 ? value : null;
}

/** The one row → `Exercise` mapping; other repositories reuse it. */
export function mapRowToExercise(row: typeof exercises.$inferSelect): Exercise {
  return {
    id: row.id,
    wgerExerciseId: row.wgerExerciseId,
    name: row.name,
    description: row.description,
    category: row.category,
    equipment: row.equipment ?? [],
    primaryMuscles: row.primaryMuscles ?? [],
    secondaryMuscles: row.secondaryMuscles ?? [],
    imageUrl: row.imageUrl,
    source: row.source,
    trackingType: row.trackingType,
    isFavorite: row.isFavorite,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createExercise(
  input: CreateExerciseInput,
): Promise<Exercise> {
  const timestamp = nowUtc();
  const [row] = await db
    .insert(exercises)
    .values({
      id: createUuid(),
      name: input.name,
      wgerExerciseId: input.source === "wger" ? input.wgerExerciseId : null,
      description: input.description ?? null,
      category: input.category ?? null,
      equipment: listOrNull(input.equipment),
      primaryMuscles: listOrNull(input.primaryMuscles),
      secondaryMuscles: listOrNull(input.secondaryMuscles),
      imageUrl: input.imageUrl ?? null,
      isFavorite: input.isFavorite ?? false,
      source: input.source,
      trackingType:
        input.trackingType ?? trackingTypeForCategory(input.category),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning();
  if (!row) throw new Error("Failed to create the exercise");
  return mapRowToExercise(row);
}

export async function getExerciseById(id: string): Promise<Exercise | null> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(eq(exercises.id, id))
    .limit(1);
  return row ? mapRowToExercise(row) : null;
}

/**
 * The local copy of a WGER exercise, saved or not. An exercise gets a local row
 * the first time it is saved or logged and keeps it after being unsaved, so
 * this is what ties a WGER id to the user's own history.
 */
export async function getExerciseByWgerId(
  wgerExerciseId: number,
): Promise<Exercise | null> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(eq(exercises.wgerExerciseId, wgerExerciseId))
    .limit(1);
  return row ? mapRowToExercise(row) : null;
}

/** Fields left `undefined` keep their value. */
export async function updateExercise(
  id: string,
  input: ExercisePatch,
): Promise<Exercise | null> {
  const [row] = await db
    .update(exercises)
    .set({
      name: input.name,
      description: input.description,
      category: input.category,
      equipment:
        input.equipment === undefined ? undefined : listOrNull(input.equipment),
      primaryMuscles:
        input.primaryMuscles === undefined
          ? undefined
          : listOrNull(input.primaryMuscles),
      secondaryMuscles:
        input.secondaryMuscles === undefined
          ? undefined
          : listOrNull(input.secondaryMuscles),
      imageUrl: input.imageUrl,
      isFavorite: input.isFavorite,
      trackingType: input.trackingType,
      updatedAt: nowUtc(),
    })
    .where(eq(exercises.id, id))
    .returning();
  return row ? mapRowToExercise(row) : null;
}

/**
 * The one write that gives a WGER exercise a local row: an upsert on its WGER
 * id. An existing local copy gets WGER's current details but keeps its id (and
 * so its history) and the tracking type the user may have chosen. `isFavorite`
 * is written only when given; left out, a new row starts unsaved and an
 * existing one keeps its saved state.
 */
async function upsertWgerExercise(
  input: RemoteExercise,
  isFavorite: true | undefined,
): Promise<Exercise> {
  const timestamp = nowUtc();
  const details = {
    name: input.name,
    description: input.description,
    category: input.category,
    equipment: listOrNull(input.equipment),
    primaryMuscles: listOrNull(input.primaryMuscles),
    secondaryMuscles: listOrNull(input.secondaryMuscles),
    imageUrl: input.imageUrl,
  };
  const [row] = await db
    .insert(exercises)
    .values({
      id: createUuid(),
      wgerExerciseId: input.wgerExerciseId,
      source: "wger",
      trackingType: input.trackingType,
      isFavorite: isFavorite ?? false,
      ...details,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .onConflictDoUpdate({
      target: exercises.wgerExerciseId,
      set: { ...details, isFavorite, updatedAt: timestamp },
    })
    .returning();
  if (!row) throw new Error("Failed to save the exercise");
  return mapRowToExercise(row);
}

/** Bookmarks a WGER exercise, creating its local row if it has none. */
export async function saveFavoriteExercise(
  input: RemoteExercise,
): Promise<Exercise> {
  return upsertWgerExercise(input, true);
}

/**
 * The local row of a WGER exercise, created if needed, without bookmarking
 * it: logging an exercise or planning it in a template needs a row to point
 * at, but being saved is the user's own choice.
 */
export async function ensureLocalExercise(
  input: RemoteExercise,
): Promise<Exercise> {
  return upsertWgerExercise(input, undefined);
}

export async function removeFavoriteExercise(input: {
  id?: string;
  wgerExerciseId?: number;
}): Promise<void> {
  const target =
    input.id !== undefined
      ? eq(exercises.id, input.id)
      : input.wgerExerciseId !== undefined
        ? eq(exercises.wgerExerciseId, input.wgerExerciseId)
        : undefined;
  if (!target) return;
  await db
    .update(exercises)
    .set({ isFavorite: false, updatedAt: nowUtc() })
    .where(target);
}

/** WGER ids of saved exercises - all the search list needs to mark bookmarks. */
export async function getFavoriteWgerExerciseIds(): Promise<number[]> {
  const rows = await db
    .select({ wgerExerciseId: exercises.wgerExerciseId })
    .from(exercises)
    .where(
      and(eq(exercises.isFavorite, true), isNotNull(exercises.wgerExerciseId)),
    );
  return rows
    .map((row) => row.wgerExerciseId)
    .filter((id): id is number => id !== null);
}

export async function getFavoriteExercises(): Promise<Exercise[]> {
  const rows = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.isFavorite, true), isNull(exercises.archivedAt)))
    .orderBy(byName);
  return rows.map(mapRowToExercise);
}

/**
 * The user's own exercises, sorted by name: every one they saved, created, or
 * used in a workout or template - archived ones excluded. This is what the
 * workout and template pickers offer and what "Your exercises" searches, so
 * an exercise logged once stays easy to find without being bookmarked. A WGER
 * exercise un-saved before it was ever used drops out.
 */
export async function listLibraryExercises(): Promise<Exercise[]> {
  const usedInWorkouts = exists(
    db
      .select({ one: sql`1` })
      .from(workoutSessionExercises)
      .where(eq(workoutSessionExercises.exerciseId, exercises.id)),
  );
  const usedInTemplates = exists(
    db
      .select({ one: sql`1` })
      .from(workoutTemplateExercises)
      .where(eq(workoutTemplateExercises.exerciseId, exercises.id)),
  );
  const rows = await db
    .select()
    .from(exercises)
    .where(
      and(
        isNull(exercises.archivedAt),
        or(
          eq(exercises.isFavorite, true),
          eq(exercises.source, "custom"),
          usedInWorkouts,
          usedInTemplates,
        ),
      ),
    )
    .orderBy(byName);
  return rows.map(mapRowToExercise);
}

/** Where an exercise is used: what deleting it would touch. */
export type ExerciseUsage = {
  /** Workouts (finished or in progress) that logged or planned it. */
  workoutCount: number;
  templateCount: number;
};

export async function getExerciseUsage(id: string): Promise<ExerciseUsage> {
  const [workouts] = await db
    .select({ count: countDistinct(workoutSessionExercises.workoutSessionId) })
    .from(workoutSessionExercises)
    .where(eq(workoutSessionExercises.exerciseId, id));
  const [templates] = await db
    .select({ count: countDistinct(workoutTemplateExercises.templateId) })
    .from(workoutTemplateExercises)
    .where(eq(workoutTemplateExercises.exerciseId, id));
  return {
    workoutCount: workouts?.count ?? 0,
    templateCount: templates?.count ?? 0,
  };
}

/** Edits a custom exercise; WGER exercises and archived ones are refused. */
export async function updateCustomExercise(
  id: string,
  input: ExercisePatch,
): Promise<Exercise> {
  const [current] = await db
    .select({ source: exercises.source, archivedAt: exercises.archivedAt })
    .from(exercises)
    .where(eq(exercises.id, id))
    .limit(1);
  if (current?.source !== "custom" || current.archivedAt !== null) {
    throw new Error("Only a custom exercise in use can be edited");
  }
  const updated = await updateExercise(id, input);
  if (!updated) throw new Error("Exercise not found");
  return updated;
}

/** What deleting a custom exercise did. */
export type DeleteCustomExerciseOutcome =
  /** Nothing had logged it: the row is gone. */
  | "deleted"
  /** Logged workouts still reference it: kept for them, hidden everywhere else. */
  | "archived";

/**
 * Deletes a custom exercise in one transaction. Templates lose it (their
 * planned sets cascade). Logged workouts keep their history, so an exercise
 * they reference is archived rather than deleted - the foreign keys are
 * RESTRICT, and a hard delete would fail.
 */
export async function deleteCustomExercise(
  id: string,
): Promise<DeleteCustomExerciseOutcome> {
  const timestamp = nowUtc();
  // Synchronous on expo-sqlite: only .get()/.all()/.run() inside.
  return db.transaction((tx) => {
    const current = tx
      .select({ source: exercises.source })
      .from(exercises)
      .where(and(eq(exercises.id, id), isNull(exercises.archivedAt)))
      .get();
    if (current?.source !== "custom") {
      throw new Error("Only a custom exercise in use can be deleted");
    }

    const templateIds = tx
      .selectDistinct({ id: workoutTemplateExercises.templateId })
      .from(workoutTemplateExercises)
      .where(eq(workoutTemplateExercises.exerciseId, id))
      .all()
      .map((row) => row.id);
    if (templateIds.length > 0) {
      tx.delete(workoutTemplateExercises)
        .where(eq(workoutTemplateExercises.exerciseId, id))
        .run();
      tx.update(workoutTemplates)
        .set({ updatedAt: timestamp })
        .where(inArray(workoutTemplates.id, templateIds))
        .run();
    }

    const logged = tx
      .select({ one: sql`1` })
      .from(workoutSessionExercises)
      .where(eq(workoutSessionExercises.exerciseId, id))
      .limit(1)
      .get();
    if (logged) {
      tx.update(exercises)
        .set({ archivedAt: timestamp, isFavorite: false, updatedAt: timestamp })
        .where(eq(exercises.id, id))
        .run();
      return "archived";
    }
    tx.delete(exercises).where(eq(exercises.id, id)).run();
    return "deleted";
  });
}
