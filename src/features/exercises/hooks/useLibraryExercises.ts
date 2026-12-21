import { useQuery } from "@tanstack/react-query";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import { listLibraryExercises } from "@/features/exercises/repositories/exerciseRepository";

/**
 * The user's own exercises (saved, custom or used), sorted by name and read
 * locally, so they are there offline. Search's "Your exercises" section and
 * the add-exercise pickers filter this one list in memory.
 */
export function useLibraryExercises() {
  const query = useQuery({
    queryKey: exerciseKeys.library(),
    queryFn: listLibraryExercises,
  });
  return {
    exercises: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
}
