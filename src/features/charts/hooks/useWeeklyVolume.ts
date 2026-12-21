import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { chartKeys } from "@/features/charts/queryKeys";
import {
  bucketByWeek,
  coversPreviousWindow,
  mondayOf,
  weeklyVolumeSince,
} from "@/features/charts/weeklyVolume";
import {
  getCompletedWorkoutVolumeTotals,
  getFirstCompletedWorkoutAt,
} from "@/features/workouts/repositories/workoutHistoryRepository";
import { useToday } from "@/hooks/useToday";

export const WEEKLY_VOLUME_WEEKS = 8;

/**
 * Training volume per week for the last eight weeks, plus the eight before for
 * the trend. One query over both windows; the split is a bucketing step.
 * `previousTotalKg` is null when the user's history doesn't reach back to the
 * start of the earlier window, since a partial window isn't comparable.
 *
 * Kept under the charts key prefix so `invalidateWorkoutDerivedQueries`
 * refreshes it after every finished or edited workout. The current week is
 * part of the key, and the bucketing follows `useToday`, so an app left open
 * over Sunday night moves on to the new week instead of labelling last week's
 * bar as this one.
 */
export function useWeeklyVolume() {
  const today = useToday();
  const currentWeekStart = mondayOf(today).getTime();

  const query = useQuery({
    queryKey: chartKeys.weeklyVolume(WEEKLY_VOLUME_WEEKS, currentWeekStart),
    queryFn: async () => {
      const [points, firstWorkoutAt] = await Promise.all([
        getCompletedWorkoutVolumeTotals({
          since: weeklyVolumeSince(
            new Date(currentWeekStart),
            WEEKLY_VOLUME_WEEKS,
          ).toISOString(),
        }),
        getFirstCompletedWorkoutAt(),
      ]);
      return { points, firstWorkoutAt };
    },
  });

  const volume = useMemo(() => {
    const { weeks, previousTotalKg } = bucketByWeek(
      query.data?.points ?? [],
      today,
      WEEKLY_VOLUME_WEEKS,
    );
    const firstWorkoutAt = query.data?.firstWorkoutAt;
    const comparable = coversPreviousWindow(
      firstWorkoutAt ? new Date(firstWorkoutAt) : null,
      today,
      WEEKLY_VOLUME_WEEKS,
    );
    return { weeks, previousTotalKg: comparable ? previousTotalKg : null };
  }, [query.data, today]);

  return {
    ...volume,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}
