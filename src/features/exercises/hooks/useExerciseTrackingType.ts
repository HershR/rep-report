import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { TrackingType } from "@/db/schema";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import { updateExercise } from "@/features/exercises/repositories/exerciseRepository";
import type { ExerciseDetail } from "@/features/exercises/types";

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
        predicate: (query) => query.queryKey[0] !== exerciseKeys.searches()[0],
      }),
  });

  return {
    setTrackingType: mutation.mutate,
    isUpdating: mutation.isPending,
  };
}

/**
 * The exercise screen's "Track as" picker: a handler for a local exercise, null
 * for one only on WGER (it has no sets to log yet). Picking the current type,
 * or picking again while a change is being written, does nothing.
 */
export function useTrackingTypePicker(
  exercise: ExerciseDetail | null,
): ((trackingType: TrackingType) => void) | null {
  const { setTrackingType, isUpdating } = useExerciseTrackingType();
  if (exercise?.kind !== "local") return null;
  const { id, trackingType: current } = exercise;
  return (trackingType) => {
    if (isUpdating || trackingType === current) return;
    setTrackingType({ id, trackingType });
  };
}
