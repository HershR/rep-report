import { startOfWeek, subWeeks } from "date-fns";

import type { WorkoutVolumePoint } from "@/features/workouts/repositories/workoutHistoryRepository";

export type WeekBucket = {
  /** Epoch ms of the week's local Monday midnight. */
  weekStart: number;
  volumeKg: number;
};

export type WeeklyVolume = {
  /** Oldest first, ending with the current week; empty weeks are zero. */
  weeks: WeekBucket[];
  /** Total of the same number of weeks immediately before `weeks`. */
  previousTotalKg: number;
};

/** Local midnight of the Monday starting `date`'s week - the app's week. */
export const mondayOf = (date: Date): Date =>
  startOfWeek(date, { weekStartsOn: 1 });

/** The earliest instant `bucketByWeek(…, now, weekCount)` reads from. */
export function weeklyVolumeSince(now: Date, weekCount: number): Date {
  return subWeeks(mondayOf(now), weekCount * 2 - 1);
}

/**
 * Whether the user's history reaches back to the start of the weeks before
 * `bucketByWeek`'s window, so the two windows can be compared. Someone who
 * started partway through those weeks would have their first few weeks set
 * against a full window, and the trend would show a gain that only reflects
 * when they started using the app.
 */
export function coversPreviousWindow(
  firstWorkoutAt: Date | null,
  now: Date,
  weekCount: number,
): boolean {
  return (
    firstWorkoutAt !== null &&
    mondayOf(firstWorkoutAt).getTime() <=
      weeklyVolumeSince(now, weekCount).getTime()
  );
}

/**
 * Buckets per-day volume into Monday-start weeks. Week boundaries come from
 * date-fns calendar arithmetic on local dates, never fixed 7-day millisecond
 * steps, so a daylight-saving change can't shift a session into the wrong week.
 */
export function bucketByWeek(
  points: WorkoutVolumePoint[],
  now: Date,
  weekCount: number,
): WeeklyVolume {
  const currentMonday = mondayOf(now);
  const weeks: WeekBucket[] = [];
  for (let back = weekCount - 1; back >= 0; back -= 1) {
    weeks.push({
      weekStart: subWeeks(currentMonday, back).getTime(),
      volumeKg: 0,
    });
  }
  const indexByStart = new Map(
    weeks.map((week, index) => [week.weekStart, index] as const),
  );
  const firstRecent = weeks[0].weekStart;
  const firstPrevious = weeklyVolumeSince(now, weekCount).getTime();

  let previousTotalKg = 0;
  for (const point of points) {
    const weekStart = mondayOf(new Date(point.t)).getTime();
    const index = indexByStart.get(weekStart);
    if (index !== undefined) {
      weeks[index].volumeKg += point.totalVolumeKg;
    } else if (weekStart >= firstPrevious && weekStart < firstRecent) {
      previousTotalKg += point.totalVolumeKg;
    }
  }

  return { weeks, previousTotalKg };
}
