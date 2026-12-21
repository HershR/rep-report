import { useQuery } from "@tanstack/react-query";
import { subMonths } from "date-fns";

import { chartKeys } from "@/features/charts/queryKeys";
import { getExerciseSessionSeries } from "@/features/personal-records/repositories/personalRecordsRepository";
import { useToday } from "@/hooks/useToday";

/**
 * Recent-window per-exercise progress series (last 3 months). The day is part
 * of the key: queries don't go stale on their own, so without it a screen
 * reopened days later would keep the old window.
 */
export function useExerciseChart(exerciseId?: string) {
  const today = useToday().getTime();
  return useQuery({
    queryKey: chartKeys.exercise(exerciseId, today),
    enabled: Boolean(exerciseId),
    queryFn: () =>
      getExerciseSessionSeries(exerciseId as string, {
        since: subMonths(today, 3).toISOString(),
      }),
  });
}
