import { and, eq, gte, inArray, isNotNull, ne } from "drizzle-orm";

import { db } from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import { isDurationTracked } from "@/features/exercises/tracking";
import {
  computeRecords,
  computeSessionSeries,
  hasAnyRecord,
  type RecordSet,
} from "@/features/personal-records/prRules";
import type {
  ExercisePersonalRecords,
  ExercisePersonalRecordsSummary,
  ExerciseSessionPoint,
} from "@/features/personal-records/types";

export type { ExerciseSessionPoint };

type QualifyingSet = RecordSet & { exerciseId: string };

/**
 * Completed, non-warmup sets from finished workouts, optionally narrowed to one
 * exercise and/or a `since` cutoff (ISO). One join, so the filters run in SQL
 * on indexed columns - rather than loading every finished session and passing
 * all their ids back through an ever-growing `IN (...)` list, which this used
 * to do on every set completion.
 */
async function getQualifyingSets(
  filter: { exerciseId?: string; since?: string } = {},
): Promise<QualifyingSet[]> {
  const conditions = [
    eq(workoutSessions.status, "completed"),
    isNotNull(workoutSessions.completedAt),
    eq(workoutSets.isCompleted, 1),
    ne(workoutSets.setType, "warmup"),
  ];
  if (filter.exerciseId) {
    conditions.push(eq(workoutSessionExercises.exerciseId, filter.exerciseId));
  }
  if (filter.since) {
    conditions.push(gte(workoutSessions.completedAt, filter.since));
  }

  const rows = await db
    .select({
      exerciseId: workoutSessionExercises.exerciseId,
      workoutSessionId: workoutSessions.id,
      achievedAt: workoutSessions.completedAt,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
    })
    .from(workoutSets)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSets.workoutSessionExerciseId, workoutSessionExercises.id),
    )
    .innerJoin(
      workoutSessions,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .where(and(...conditions));

  return rows.flatMap((row) =>
    row.achievedAt === null ? [] : [{ ...row, achievedAt: row.achievedAt }],
  );
}

export async function getExercisePersonalRecords(
  exerciseId: string,
): Promise<ExercisePersonalRecords | null> {
  const [exerciseRow] = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      category: exercises.category,
      trackingType: exercises.trackingType,
    })
    .from(exercises)
    .where(eq(exercises.id, exerciseId))
    .limit(1);
  if (!exerciseRow || isDurationTracked(exerciseRow.trackingType)) return null;

  const sets = await getQualifyingSets({ exerciseId });
  if (sets.length === 0) return null;

  const records = computeRecords(exerciseId, sets);
  return hasAnyRecord(records) ? records : null;
}

/**
 * Per-session progress series for one exercise, oldest→newest, limited to
 * `opts.since` (ISO cutoff) in the query layer. Reuses the same qualifying-set
 * pipeline as personal records (completed, non-warmup working sets).
 */
export async function getExerciseSessionSeries(
  exerciseId: string,
  opts?: { since?: string },
): Promise<ExerciseSessionPoint[]> {
  const [exerciseRow] = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      category: exercises.category,
      trackingType: exercises.trackingType,
    })
    .from(exercises)
    .where(eq(exercises.id, exerciseId))
    .limit(1);
  if (!exerciseRow || isDurationTracked(exerciseRow.trackingType)) return [];

  const windowed = await getQualifyingSets({ exerciseId, since: opts?.since });
  if (windowed.length === 0) return [];

  return computeSessionSeries(windowed);
}

export async function getAllPersonalRecords(): Promise<
  ExercisePersonalRecordsSummary[]
> {
  const sets = await getQualifyingSets();
  if (sets.length === 0) return [];

  const setsByExerciseId = new Map<string, QualifyingSet[]>();
  for (const set of sets) {
    const list = setsByExerciseId.get(set.exerciseId) ?? [];
    list.push(set);
    setsByExerciseId.set(set.exerciseId, list);
  }

  const exerciseRows = await db
    .select({
      id: exercises.id,
      name: exercises.name,
      category: exercises.category,
      trackingType: exercises.trackingType,
    })
    .from(exercises)
    .where(inArray(exercises.id, [...setsByExerciseId.keys()]));

  const summaries: ExercisePersonalRecordsSummary[] = [];
  for (const exerciseRow of exerciseRows) {
    if (isDurationTracked(exerciseRow.trackingType)) continue;

    const exerciseSets = setsByExerciseId.get(exerciseRow.id);
    if (!exerciseSets || exerciseSets.length === 0) continue;

    const records = computeRecords(exerciseRow.id, exerciseSets);
    if (!hasAnyRecord(records)) continue;

    summaries.push({
      ...records,
      exerciseName: exerciseRow.name,
      exerciseCategory: exerciseRow.category,
    });
  }

  summaries.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
  return summaries;
}
