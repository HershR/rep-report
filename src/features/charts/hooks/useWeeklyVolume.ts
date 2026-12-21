import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { chartKeys } from "@/features/charts/queryKeys";
import {
  bucketByWeek,
  mondayOf,
  weeklyVolumeSince,
} from "@/features/charts/weeklyVolume";
import { getCompletedWorkoutVolumeTotals } from "@/features/workouts/repositories/workoutHistoryRepository";
import { useToday } from "@/hooks/useToday";

export const WEEKLY_VOLUME_WEEKS = 8;

/**
 * Training volume per week for the last eight weeks, plus the eight before for
 * the trend. One query over both windows; the split is a bucketing step.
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
    queryFn: () =>
      getCompletedWorkoutVolumeTotals({
        since: weeklyVolumeSince(
          new Date(currentWeekStart),
          WEEKLY_VOLUME_WEEKS,
        ).toISOString(),
      }),
  });

  const volume = useMemo(
    () => bucketByWeek(query.data ?? [], today, WEEKLY_VOLUME_WEEKS),
    [query.data, today],
  );

  return {
    ...volume,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
}
