import { useQuery } from "@tanstack/react-query";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import { listLibraryExercises } from "@/features/exercises/repositories/exerciseRepository";
import { findSameName } from "@/lib/names";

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

/**
 * The user's exercise already called `name`, other than `excludeId` (the one
 * being edited), for a duplicate-name warning; null if there's none.
 */
export function useExerciseWithSameName(name: string, excludeId?: string) {
  const { exercises } = useLibraryExercises();
  return findSameName(name, exercises, excludeId);
}
