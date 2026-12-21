import { useQuery } from "@tanstack/react-query";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import {
  getFavoriteExercises,
  getFavoriteWgerExerciseIds,
} from "@/features/exercises/repositories/exerciseRepository";

function toIdSet(ids: number[]): ReadonlySet<number> {
  return new Set(ids);
}

/** Saved exercises, WGER and custom, sorted by name. */
export function useFavoriteExercises() {
  const query = useQuery({
    queryKey: exerciseKeys.favoriteList(),
    queryFn: getFavoriteExercises,
  });

  return {
    favorites: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
}

/**
 * Saved WGER exercise ids as a Set, read locally. Search and the exercise
 * screen take saved state from this rather than from WGER, so a bookmark tap
 * never refetches WGER. Undefined until the first read answers.
 */
export function useFavoriteWgerIds(): ReadonlySet<number> | undefined {
  const query = useQuery({
    queryKey: exerciseKeys.favoriteWgerIds(),
    queryFn: getFavoriteWgerExerciseIds,
    select: toIdSet,
  });
  return query.data;
}
