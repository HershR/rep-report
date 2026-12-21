import { sql, type SQL } from "drizzle-orm";

import type { TrackingType } from "@/db/schema";
import { groupBy } from "@/db/utils";
import { isDurationTracked } from "@/features/exercises/tracking";
import {
  computeRecords,
  hasAnyRecord,
  type RecordSet,
} from "@/features/personal-records/prRules";
import type { ExercisePersonalRecordsSummary } from "@/features/personal-records/types";

/**
 * The Records list used to load every finished set ever logged into JS and run
 * `computeRecords` over all of them, on every Progress visit. Instead SQL keeps
 * only the sets that could hold a record, and `computeRecords` - still the one
 * place the rules live - decides among those. A set that can't win is dropped;
 * one that might is kept, so the rules see every contender.
 *
 * Per exercise, a set is kept if it is:
 * - the heaviest weighted set for its rep count. Set volume (weight × reps)
 *   and the Epley estimate both grow with weight at a fixed rep count, so
 *   their winners are among these whatever the formula or the rep cap.
 * - within `HEAVIEST_MARGIN_KG` of the exercise's heaviest weighted set. The
 *   heaviest-set rule treats weights within `WEIGHT_EPSILON_KG` as equal and
 *   then wants the most reps, so near-ties have to come along. The margin is
 *   far wider than that epsilon: the rule can only drift below it through a
 *   run of sets each within 0.01 kg of the last with ever more reps, which
 *   plate increments (0.25 lb is 0.11 kg) rule out.
 * - a bodyweight set with the exercise's most bodyweight reps.
 * - any set of a session whose weighted volume is the exercise's best (with a
 *   hair of tolerance, since SQL may add the sets up in another order than
 *   `computeRecords` does). Whole sessions are kept so their totals add up the
 *   same in JS.
 *
 * Sets without at least one rep count for nothing and are left out up front.
 * Rows come in the order the sets were logged, so `computeRecords` breaks a tie
 * within one session the same way every time (the first set logged wins).
 */
const HEAVIEST_MARGIN_KG = 1;
const SESSION_VOLUME_TOLERANCE_KG = 1e-6;

/** Where the one-exercise query narrows `qualifying` to its exercise. */
const EXERCISE_FILTER = "/* exercise filter */";

const RECORD_CANDIDATES_TEMPLATE = `
WITH qualifying AS (
  SELECT
    wse.exercise_id AS exercise_id,
    ws.id AS session_id,
    ws.completed_at AS completed_at,
    wse.order_index AS exercise_order,
    wse.id AS session_exercise_id,
    s.order_index AS set_order,
    s.id AS set_id,
    s.weight AS weight,
    s.reps AS reps
  FROM workout_sets s
  JOIN workout_session_exercises wse ON wse.id = s.workout_session_exercise_id
  JOIN workout_sessions ws ON ws.id = wse.workout_session_id
  WHERE ws.status = 'completed'
    AND ws.completed_at IS NOT NULL
    AND s.is_completed = 1
    AND s.set_type <> 'warmup'
    AND s.reps >= 1
    ${EXERCISE_FILTER}
),
measured AS (
  SELECT
    q.*,
    MAX(CASE WHEN weight > 0 THEN weight END)
      OVER (PARTITION BY exercise_id) AS top_weight,
    MAX(CASE WHEN weight > 0 THEN weight END)
      OVER (PARTITION BY exercise_id, reps) AS top_weight_for_reps,
    MAX(CASE WHEN weight IS NULL OR weight <= 0 THEN reps END)
      OVER (PARTITION BY exercise_id) AS top_bodyweight_reps,
    SUM(CASE WHEN weight > 0 THEN weight * reps ELSE 0 END)
      OVER (PARTITION BY exercise_id, session_id) AS session_volume
  FROM qualifying q
),
ranked AS (
  SELECT
    m.*,
    MAX(session_volume) OVER (PARTITION BY exercise_id) AS top_session_volume
  FROM measured m
)
SELECT
  r.exercise_id AS exerciseId,
  e.name AS exerciseName,
  e.category AS exerciseCategory,
  e.tracking_type AS trackingType,
  r.session_id AS workoutSessionId,
  r.completed_at AS achievedAt,
  r.weight AS weight,
  r.reps AS reps
FROM ranked r
JOIN exercises e ON e.id = r.exercise_id
WHERE (
    r.weight > 0
    AND (
      r.weight = r.top_weight_for_reps
      OR r.weight >= r.top_weight - ${HEAVIEST_MARGIN_KG}
    )
  )
  OR ((r.weight IS NULL OR r.weight <= 0) AND r.reps = r.top_bodyweight_reps)
  OR (
    r.session_volume > 0
    AND r.session_volume >= r.top_session_volume - ${SESSION_VOLUME_TOLERANCE_KG}
  )
ORDER BY
  r.completed_at,
  r.session_id,
  r.exercise_order,
  r.session_exercise_id,
  r.set_order,
  r.set_id
`;

const [BEFORE_EXERCISE_FILTER, AFTER_EXERCISE_FILTER] =
  RECORD_CANDIDATES_TEMPLATE.split(EXERCISE_FILTER);

/** Every exercise's candidate sets, for the Records list. */
export const RECORD_CANDIDATES_SQL =
  BEFORE_EXERCISE_FILTER + AFTER_EXERCISE_FILTER;

/**
 * One exercise's candidate sets, for its screen and the live PR check: the
 * same narrowing and order as the Records list, so both show the same records.
 */
export function recordCandidatesForExercise(exerciseId: string): SQL {
  return sql`${sql.raw(BEFORE_EXERCISE_FILTER)}AND wse.exercise_id = ${exerciseId}${sql.raw(AFTER_EXERCISE_FILTER)}`;
}

/** One row of `RECORD_CANDIDATES_SQL`. */
export type RecordCandidateRow = RecordSet & {
  exerciseId: string;
  exerciseName: string;
  exerciseCategory: string | null;
  trackingType: TrackingType;
};

/**
 * Every exercise's records from its candidate sets, sorted by exercise name.
 * Duration-tracked exercises and exercises with nothing that qualifies are
 * left out.
 */
export function summarizeRecordCandidates(
  rows: RecordCandidateRow[],
): ExercisePersonalRecordsSummary[] {
  const byExercise = groupBy(rows, (row) => row.exerciseId);
  const summaries: ExercisePersonalRecordsSummary[] = [];
  for (const [exerciseId, sets] of byExercise) {
    const [{ exerciseName, exerciseCategory, trackingType }] = sets;
    if (isDurationTracked(trackingType)) continue;

    const records = computeRecords(
      exerciseId,
      sets.map(({ workoutSessionId, achievedAt, weight, reps }) => ({
        workoutSessionId,
        achievedAt,
        weight,
        reps,
      })),
    );
    if (!hasAnyRecord(records)) continue;
    summaries.push({ ...records, exerciseName, exerciseCategory });
  }

  summaries.sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
  return summaries;
}
