import { useQuery } from "@tanstack/react-query";
import { startOfWeek } from "date-fns";

import { getWeekProgress } from "@/features/workouts/repositories/workoutHistoryRepository";
import { workoutKeys } from "@/features/workouts/queryKeys";
import { useToday } from "@/hooks/useToday";

/** Weekly goals (Monday-start week). */
export const WEEKLY_SESSION_GOAL = 3;
export const WEEKLY_ACTIVITY_HOURS_GOAL = 3;

export function useWeeklyProgress() {
  // The week is part of the key: with the app left open over Sunday night the
  // key changes at midnight (useToday), so Monday fetches the new week instead
  // of showing last week's bars as "this week".
  const weekStart = startOfWeek(useToday(), { weekStartsOn: 1 }).getTime();

  // Keyed under `workoutKeys.activity()`, so finishing or editing a workout
  // (invalidateWorkoutDerivedQueries) refreshes this through prefix matching.
  const query = useQuery({
    queryKey: workoutKeys.weekProgress(weekStart),
    queryFn: () => getWeekProgress(new Date(weekStart)),
  });

  return {
    sessionCount: query.data?.sessionCount ?? 0,
    previousSessionCount: query.data?.previousSessionCount ?? 0,
    activitySeconds: query.data?.activitySeconds ?? 0,
    dailySeconds: query.data?.dailySeconds ?? [0, 0, 0, 0, 0, 0, 0],
    isLoading: query.isLoading,
  };
}
