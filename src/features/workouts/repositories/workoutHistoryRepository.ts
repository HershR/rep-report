/**
 * Reads over completed workouts: one day's sessions, and the aggregates the
 * history, Today and trend screens show (daily totals, weekly progress, volume).
 */
import { and, count, eq, gte, isNotNull, lte, min, ne, sql } from "drizzle-orm";
import { differenceInCalendarDays, startOfWeek, subWeeks } from "date-fns";

import { db } from "@/db/client";
import {
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import { hydrateSessions } from "@/features/workouts/repositories/hydrateSessions";
import type { WorkoutSessionDetails } from "@/features/workouts/types";
import {
  bucketDailyTotals,
  bucketDailyVolume,
  type WorkoutDailyTotal,
  type WorkoutVolumePoint,
} from "@/features/workouts/utils/dailyTotals";

export type { WorkoutDailyTotal, WorkoutVolumePoint };

export async function getCompletedWorkoutsByDate(
  date: string,
): Promise<WorkoutSessionDetails[]> {
  const startLocal = new Date(`${date}T00:00:00`);
  const endLocal = new Date(`${date}T23:59:59.999`);
  const startUtcIso = startLocal.toISOString();
  const endUtcIso = endLocal.toISOString();

  // ISO-UTC strings sort chronologically, so the range runs in SQL on the
  // `completed_at` index.
  return hydrateSessions(
    and(
      eq(workoutSessions.status, "completed"),
      gte(workoutSessions.completedAt, startUtcIso),
      lte(workoutSessions.completedAt, endUtcIso),
    ),
  );
}

/*
 * History aggregates are summed per session in SQL - one JOIN + GROUP BY -
 * rather than loading every completed session and passing all their ids back
 * in an ever-growing `IN (...)` list. Only the local-day bucketing runs in JS
 * (utils/dailyTotals.ts).
 */
const completedSession = and(
  eq(workoutSessions.status, "completed"),
  isNotNull(workoutSessions.completedAt),
);

/** Completed sessions and their exercises per local calendar day. */
export async function getCompletedWorkoutDailyTotals(): Promise<
  WorkoutDailyTotal[]
> {
  const sessions = await db
    .select({
      completedAt: workoutSessions.completedAt,
      exerciseCount: count(workoutSessionExercises.id),
    })
    .from(workoutSessions)
    .leftJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .where(completedSession)
    .groupBy(workoutSessions.id);
  return bucketDailyTotals(
    sessions.flatMap(({ completedAt, exerciseCount }) =>
      completedAt ? [{ completedAt, exerciseCount }] : [],
    ),
  );
}

export type WeeklyProgress = {
  /** Active seconds per weekday, Monday first - drives the week strip. */
  dailySeconds: number[];
  /** Completed workouts since Monday. */
  sessionCount: number;
  /** Completed workouts in the week before, for the week-over-week delta. */
  previousSessionCount: number;
  /** Total workout duration (seconds) since Monday. */
  activitySeconds: number;
};

/**
 * Totals for the Monday-start week (local time) containing `day` - pass the
 * day held in the query key, so the query and its answer always agree on which
 * week. `completedAt` is a UTC ISO instant, so comparing against the local
 * Monday-midnight instant as ISO text scopes to the week: ISO-UTC strings sort
 * chronologically.
 */
export async function getWeekProgress(day: Date): Promise<WeeklyProgress> {
  const weekStart = startOfWeek(day, { weekStartsOn: 1 });
  const weekStartIso = weekStart.toISOString();
  const previousWeekStartIso = subWeeks(weekStart, 1).toISOString();

  const sessionRows = await db
    .select({
      id: workoutSessions.id,
      completedAt: workoutSessions.completedAt,
      durationSeconds: workoutSessions.durationSeconds,
    })
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.status, "completed"),
        gte(workoutSessions.completedAt, previousWeekStartIso),
      ),
    );

  const sessions = sessionRows.filter(
    (session) => session.completedAt && session.completedAt >= weekStartIso,
  );
  const previousSessionCount = sessionRows.filter(
    (session) =>
      session.completedAt &&
      session.completedAt >= previousWeekStartIso &&
      session.completedAt < weekStartIso,
  ).length;
  const dailySeconds = [0, 0, 0, 0, 0, 0, 0];
  for (const session of sessions) {
    // Calendar days, not 24h blocks: in a week where the clocks go back,
    // Sunday is 25 hours long and a late-Sunday session would otherwise land
    // on a nonexistent eighth day and vanish from the strip.
    const dayIndex = differenceInCalendarDays(
      new Date(session.completedAt as string),
      weekStart,
    );
    if (dayIndex >= 0 && dayIndex < 7) {
      dailySeconds[dayIndex] += session.durationSeconds ?? 0;
    }
  }

  const activitySeconds = sessions.reduce(
    (total, session) => total + (session.durationSeconds ?? 0),
    0,
  );

  return {
    dailySeconds,
    sessionCount: sessions.length,
    previousSessionCount,
    activitySeconds,
  };
}

/**
 * When the earliest completed workout finished (UTC ISO), or null with none:
 * how far back the user's history reaches.
 */
export async function getFirstCompletedWorkoutAt(): Promise<string | null> {
  const [row] = await db
    .select({ completedAt: min(workoutSessions.completedAt) })
    .from(workoutSessions)
    .where(completedSession);
  return row?.completedAt ?? null;
}

/**
 * Total training volume per local calendar day, oldest→newest, limited to
 * `opts.since` (ISO cutoff) in the query layer. Volume follows setMetrics.ts
 * (`setVolumeKg`): weight × reps over completed sets that aren't warm-ups and
 * have both values. A session with no such set has no volume.
 */
export async function getCompletedWorkoutVolumeTotals(opts?: {
  since?: string;
}): Promise<WorkoutVolumePoint[]> {
  const since = opts?.since;
  const sessions = await db
    .select({
      completedAt: workoutSessions.completedAt,
      volumeKg:
        sql<number>`sum(${workoutSets.weight} * ${workoutSets.reps})`.mapWith(
          Number,
        ),
    })
    .from(workoutSessions)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .innerJoin(
      workoutSets,
      and(
        eq(workoutSets.workoutSessionExerciseId, workoutSessionExercises.id),
        eq(workoutSets.isCompleted, true),
        ne(workoutSets.setType, "warmup"),
        isNotNull(workoutSets.weight),
        isNotNull(workoutSets.reps),
      ),
    )
    .where(
      since
        ? and(completedSession, gte(workoutSessions.completedAt, since))
        : completedSession,
    )
    .groupBy(workoutSessions.id);
  return bucketDailyVolume(
    sessions.flatMap(({ completedAt, volumeKg }) =>
      completedAt ? [{ completedAt, volumeKg }] : [],
    ),
  );
}
