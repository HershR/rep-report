import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { getCompletedWorkoutDailyTotals } from "@/features/workouts/repositories/workoutHistoryRepository";
import { workoutKeys } from "@/features/workouts/queryKeys";

export function useWorkoutActivity() {
  const query = useQuery({
    queryKey: workoutKeys.dailyTotals(),
    queryFn: getCompletedWorkoutDailyTotals,
  });

  const dailyTotals = useMemo(() => query.data ?? [], [query.data]);

  return {
    dailyTotals,
    isLoading: query.isLoading,
    error: query.error ?? null,
  };
}
