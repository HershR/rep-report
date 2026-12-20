import { and, eq, isNotNull, like, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { exercises, type TrackingType } from "@/db/schema";
import { createUuid, nowUtc } from "@/db/utils";
import { trackingTypeForCategory } from "@/features/exercises/tracking";
import type { Exercise, ExerciseSearchResult } from "@/features/exercises/types";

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
  ({ source: "wger"; wgerExerciseId: number } | { source: "custom"; wgerExerciseId?: null });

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
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function createExercise(input: CreateExerciseInput): Promise<Exercise> {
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
      trackingType: input.trackingType ?? trackingTypeForCategory(input.category),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning();
  if (!row) throw new Error("Failed to create the exercise");
  return mapRowToExercise(row);
}

export async function getExerciseById(id: string): Promise<Exercise | null> {
  const [row] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1);
  return row ? mapRowToExercise(row) : null;
}

/**
 * The local copy of a WGER exercise, saved or not. An exercise gets a local row
 * the first time it is saved or logged and keeps it after being unsaved, so
 * this is what ties a WGER id to the user's own history.
 */
export async function getExerciseByWgerId(wgerExerciseId: number): Promise<Exercise | null> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(eq(exercises.wgerExerciseId, wgerExerciseId))
    .limit(1);
  return row ? mapRowToExercise(row) : null;
}

export async function listExercises(search?: string): Promise<Exercise[]> {
  const term = search?.trim();
  const rows = await db
    .select()
    .from(exercises)
    .where(term ? like(exercises.name, `%${term}%`) : undefined)
    .orderBy(byName);
  return rows.map(mapRowToExercise);
}

/** Fields left `undefined` keep their value. */
export async function updateExercise(id: string, input: ExercisePatch): Promise<Exercise | null> {
  const [row] = await db
    .update(exercises)
    .set({
      name: input.name,
      description: input.description,
      category: input.category,
      equipment: input.equipment === undefined ? undefined : listOrNull(input.equipment),
      primaryMuscles:
        input.primaryMuscles === undefined ? undefined : listOrNull(input.primaryMuscles),
      secondaryMuscles:
        input.secondaryMuscles === undefined ? undefined : listOrNull(input.secondaryMuscles),
      imageUrl: input.imageUrl,
      isFavorite: input.isFavorite,
      trackingType: input.trackingType,
      updatedAt: nowUtc(),
    })
    .where(eq(exercises.id, id))
    .returning();
  return row ? mapRowToExercise(row) : null;
}

export async function getFavoriteExerciseByWgerId(
  wgerExerciseId: number,
): Promise<Exercise | null> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.wgerExerciseId, wgerExerciseId), eq(exercises.isFavorite, true)))
    .limit(1);
  return row ? mapRowToExercise(row) : null;
}

/**
 * Bookmarks a WGER exercise: one upsert on its WGER id. An existing local copy
 * gets WGER's current details but keeps its id (and so its history) and the
 * tracking type the user may have chosen.
 */
export async function saveFavoriteExercise(input: ExerciseSearchResult): Promise<Exercise> {
  const timestamp = nowUtc();
  const details = {
    name: input.name,
    description: input.description,
    category: input.category,
    equipment: listOrNull(input.equipment),
    primaryMuscles: listOrNull(input.primaryMuscles),
    secondaryMuscles: listOrNull(input.secondaryMuscles),
    imageUrl: input.imageUrl,
    isFavorite: true,
  };
  const [row] = await db
    .insert(exercises)
    .values({
      id: createUuid(),
      wgerExerciseId: input.wgerExerciseId,
      source: "wger",
      trackingType: input.trackingType,
      ...details,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .onConflictDoUpdate({
      target: exercises.wgerExerciseId,
      set: { ...details, updatedAt: timestamp },
    })
    .returning();
  if (!row) throw new Error("Failed to save the exercise");
  return mapRowToExercise(row);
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
  await db.update(exercises).set({ isFavorite: false, updatedAt: nowUtc() }).where(target);
}

/** WGER ids of saved exercises - all the search list needs to mark bookmarks. */
export async function getFavoriteWgerExerciseIds(): Promise<number[]> {
  const rows = await db
    .select({ wgerExerciseId: exercises.wgerExerciseId })
    .from(exercises)
    .where(and(eq(exercises.isFavorite, true), isNotNull(exercises.wgerExerciseId)));
  return rows
    .map((row) => row.wgerExerciseId)
    .filter((id): id is number => id !== null);
}

export async function getFavoriteExercises(): Promise<Exercise[]> {
  const rows = await db
    .select()
    .from(exercises)
    .where(eq(exercises.isFavorite, true))
    .orderBy(byName);
  return rows.map(mapRowToExercise);
}
