import { useMemo } from "react";

import { useWorkoutActivity } from "@/features/workouts/hooks/useWorkoutActivity";
import {
  buildActivityCalendarMarks,
  type ActivityCalendarMarks,
} from "@/features/workouts/utils/activityCalendar";
import { THEME } from "@/lib/theme";

/** The history calendar's marks: activity tint per day, the selected day outlined. */
export function useWorkoutCalendarMarks(
  selectedDateKey: string,
): ActivityCalendarMarks {
  const { dailyTotals } = useWorkoutActivity();
  return useMemo(
    () => buildActivityCalendarMarks(dailyTotals, selectedDateKey, THEME),
    [dailyTotals, selectedDateKey],
  );
}
