import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useState } from "react";

import { getCompletedWorkoutsByDate } from "@/features/workouts/repositories/workoutHistoryRepository";
import { workoutKeys } from "@/features/workouts/queryKeys";
import { useToday } from "@/hooks/useToday";

function toDateKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function useWorkoutHistory() {
  const today = useToday();
  // Until the user picks a day the selection follows today, so a screen left
  // open past midnight moves on with the calendar.
  const [pickedDate, setPickedDate] = useState<Date | null>(null);
  const selectedDate = pickedDate ?? today;
  const selectedDateKey = toDateKey(selectedDate);

  const historyQuery = useQuery({
    queryKey: workoutKeys.history(selectedDateKey),
    queryFn: () => getCompletedWorkoutsByDate(selectedDateKey),
  });

  return {
    selectedDate,
    selectedDateKey,
    setSelectedDate: (date: Date) => setPickedDate(date),
    workouts: historyQuery.data ?? [],
    isLoading: historyQuery.isLoading,
    error: historyQuery.error ?? null,
    refetch: historyQuery.refetch,
  };
}
