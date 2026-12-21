import { format } from "date-fns";

/*
 * Per-session totals come out of SQL already summed; these fold them into the
 * user's local calendar days. Pure, so the day boundaries are tested without a
 * database. The bucketing stays in JS on purpose: date-fns decides what "local
 * day" means everywhere else in the app, and SQLite's `localtime` need not agree.
 */

export type WorkoutDailyTotal = {
  dateKey: string;
  exerciseCount: number;
  sessionCount: number;
};

export type WorkoutVolumePoint = {
  /** Epoch ms of the local calendar day — the chart x value. */
  t: number;
  totalVolumeKg: number;
};

/**
 * The local calendar day a UTC `completedAt` falls on - the inverse of
 * useWorkoutHistory's toDateKey, so days match what a user sees.
 */
export function localDateKey(completedAt: string): string {
  return format(new Date(completedAt), "yyyy-MM-dd");
}

/** Sessions and exercises per local day, in the order days first appear. */
export function bucketDailyTotals(
  sessions: readonly { completedAt: string; exerciseCount: number }[],
): WorkoutDailyTotal[] {
  const totalsByDay = new Map<string, WorkoutDailyTotal>();
  for (const session of sessions) {
    const dateKey = localDateKey(session.completedAt);
    const existing = totalsByDay.get(dateKey);
    if (existing) {
      existing.exerciseCount += session.exerciseCount;
      existing.sessionCount += 1;
    } else {
      totalsByDay.set(dateKey, {
        dateKey,
        exerciseCount: session.exerciseCount,
        sessionCount: 1,
      });
    }
  }
  return [...totalsByDay.values()];
}

/** Volume per local day, oldest first; days without volume are left out. */
export function bucketDailyVolume(
  sessions: readonly { completedAt: string; volumeKg: number }[],
): WorkoutVolumePoint[] {
  const volumeByDay = new Map<string, number>();
  for (const session of sessions) {
    if (session.volumeKg <= 0) continue;
    const dateKey = localDateKey(session.completedAt);
    volumeByDay.set(
      dateKey,
      (volumeByDay.get(dateKey) ?? 0) + session.volumeKg,
    );
  }

  return [...volumeByDay.entries()]
    .map(([dateKey, totalVolumeKg]) => ({
      t: Date.parse(`${dateKey}T00:00:00`),
      totalVolumeKg,
    }))
    .filter((point) => !Number.isNaN(point.t))
    .sort((a, b) => a.t - b.t);
}
