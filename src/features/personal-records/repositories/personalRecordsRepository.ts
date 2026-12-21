import { and, asc, eq, gte, isNotNull, ne, sql } from "drizzle-orm";

import { db } from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import { isDurationTracked } from "@/features/exercises/tracking";
import {
  computeSessionSeries,
  type RecordSet,
} from "@/features/personal-records/prRules";
import {
  RECORD_CANDIDATES_SQL,
  recordCandidatesForExercise,
  summarizeRecordCandidates,
  type RecordCandidateRow,
} from "@/features/personal-records/recordCandidates";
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
    eq(workoutSets.isCompleted, true),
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
    .where(and(...conditions))
    // In the order the sets were logged, as `RECORD_CANDIDATES_SQL` returns
    // them: a tie within one session then goes to the same set in the chart
    // as in the records.
    .orderBy(
      asc(workoutSessions.completedAt),
      asc(workoutSessions.id),
      asc(workoutSessionExercises.orderIndex),
      asc(workoutSessionExercises.id),
      asc(workoutSets.orderIndex),
      asc(workoutSets.id),
    );

  return rows.flatMap((row) =>
    row.achievedAt === null ? [] : [{ ...row, achievedAt: row.achievedAt }],
  );
}

/** Whether the exercise exists and is logged in weight and reps: duration-tracked ones have no records. */
async function canHoldRecords(exerciseId: string): Promise<boolean> {
  const [row] = await db
    .select({ trackingType: exercises.trackingType })
    .from(exercises)
    .where(eq(exercises.id, exerciseId))
    .limit(1);
  return row !== undefined && !isDurationTracked(row.trackingType);
}

/**
 * One exercise's records, or null when it has none (or is duration-tracked).
 * One query for only the sets that could hold a record, as the Records list
 * does, rather than every set the exercise was ever logged with.
 */
export async function getExercisePersonalRecords(
  exerciseId: string,
): Promise<ExercisePersonalRecords | null> {
  const rows = db.all<RecordCandidateRow>(
    recordCandidatesForExercise(exerciseId),
  );
  const [summary] = summarizeRecordCandidates(rows);
  if (!summary) return null;
  const {
    exerciseName: _name,
    exerciseCategory: _category,
    ...records
  } = summary;
  return records;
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
  if (!(await canHoldRecords(exerciseId))) return [];

  const windowed = await getQualifyingSets({ exerciseId, since: opts?.since });
  if (windowed.length === 0) return [];

  return computeSessionSeries(windowed);
}

/**
 * Every exercise's records, for the Records list: one query that returns only
 * the sets that could hold a record (see `RECORD_CANDIDATES_SQL`), rather than
 * every finished set ever logged.
 */
export async function getAllPersonalRecords(): Promise<
  ExercisePersonalRecordsSummary[]
> {
  const rows = db.all<RecordCandidateRow>(sql.raw(RECORD_CANDIDATES_SQL));
  return summarizeRecordCandidates(rows);
}
