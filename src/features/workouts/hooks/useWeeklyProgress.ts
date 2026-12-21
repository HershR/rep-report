import { useQuery } from "@tanstack/react-query";
import { startOfWeek } from "date-fns";

import { getWeekProgress } from "@/features/workouts/repositories/workoutRepository";
import { useToday } from "@/hooks/useToday";

/** Weekly goals (Monday-start week). */
export const WEEKLY_SESSION_GOAL = 3;
export const WEEKLY_ACTIVITY_HOURS_GOAL = 3;

export function useWeeklyProgress() {
  // The week is part of the key: with the app left open over Sunday night the
  // key changes at midnight (useToday), so Monday fetches the new week instead
  // of showing last week's bars as "this week".
  const weekStart = startOfWeek(useToday(), { weekStartsOn: 1 }).getTime();

  // Keyed under the "workout-activity" namespace so the existing
  // `invalidateQueries(["workout-activity"])` calls on workout completion
  // refresh this via React Query's prefix matching — no extra invalidations.
  const query = useQuery({
    queryKey: ["workout-activity", "current-week", weekStart],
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
