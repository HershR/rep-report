import type { QueryClient } from "@tanstack/react-query";

import { chartKeys } from "@/features/charts/queryKeys";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import { personalRecordKeys } from "@/features/personal-records/queryKeys";
import { workoutKeys } from "@/features/workouts/queryKeys";

/**
 * Every query whose answer is computed from completed workout history. Any
 * write that changes that history - finishing a workout, editing or deleting a
 * past one - refreshes them all through here, so a new derived view adds its
 * key once instead of at every write site. Each entry is a prefix, so it
 * covers every query under it.
 */
function workoutDerivedQueryKeys() {
  return [
    workoutKeys.histories(),
    workoutKeys.sessions(),
    workoutKeys.activity(),
    personalRecordKeys.all(),
    chartKeys.all(),
    // Exercises used in a workout belong to the library; deleting the last
    // workout that used one can take it out.
    exerciseKeys.library(),
  ] as const;
}

export async function invalidateWorkoutDerivedQueries(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all(
    workoutDerivedQueryKeys().map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}
