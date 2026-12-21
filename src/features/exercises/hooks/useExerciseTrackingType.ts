import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { TrackingType } from "@/db/schema";
import { updateExercise } from "@/features/exercises/repositories/exerciseRepository";

/**
 * Switches how an exercise is logged. The tracking type is read by the exercise
 * itself, set inputs in workouts and templates, records and charts, so every
 * local query is refreshed; only the remote WGER search is left alone.
 */
export function useExerciseTrackingType() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({
      id,
      trackingType,
    }: {
      id: string;
      trackingType: TrackingType;
    }) => updateExercise(id, { trackingType }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "exercise-search",
      }),
  });

  return {
    setTrackingType: mutation.mutate,
    isUpdating: mutation.isPending,
  };
}
