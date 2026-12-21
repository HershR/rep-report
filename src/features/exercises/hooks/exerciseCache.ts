import type { QueryClient } from "@tanstack/react-query";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import type { Exercise } from "@/features/exercises/types";

/** The favorites caches as they were before an optimistic update. */
export type FavoritesSnapshot = {
  wgerIds: number[] | undefined;
  favorites: Exercise[] | undefined;
};

/** Stops in-flight favorites reads and remembers what the caches held. */
export async function snapshotFavorites(
  queryClient: QueryClient,
): Promise<FavoritesSnapshot> {
  await queryClient.cancelQueries({ queryKey: exerciseKeys.favorites() });
  return {
    wgerIds: queryClient.getQueryData<number[]>(exerciseKeys.favoriteWgerIds()),
    favorites: queryClient.getQueryData<Exercise[]>(
      exerciseKeys.favoriteList(),
    ),
  };
}

/** Rolls an optimistic update back. */
export function restoreFavorites(
  queryClient: QueryClient,
  snapshot: FavoritesSnapshot | undefined,
): void {
  if (!snapshot) return;
  queryClient.setQueryData(exerciseKeys.favoriteWgerIds(), snapshot.wgerIds);
  queryClient.setQueryData(exerciseKeys.favoriteList(), snapshot.favorites);
}

/**
 * Re-reads what a saved-state change touches. Local reads only: the detail
 * query prefers the local row, the library includes saved exercises, and the
 * search list takes its bookmarks from the ids query rather than WGER.
 */
export async function refreshFavorites(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: exerciseKeys.favorites() }),
    queryClient.invalidateQueries({ queryKey: exerciseKeys.details() }),
    queryClient.invalidateQueries({ queryKey: exerciseKeys.library() }),
  ]);
}

/**
 * After an exercise itself changed (renamed, re-categorized, tracked another
 * way, deleted): every local query, since workouts, templates, records and
 * charts all show it. Only the remote WGER search is left alone.
 *
 * `refetchDetails: false` only marks the exercise screens stale, for a delete:
 * that screen is about to leave, and a refetch would flash "not found".
 */
export async function invalidateLocalExerciseQueries(
  queryClient: QueryClient,
  { refetchDetails = true }: { refetchDetails?: boolean } = {},
): Promise<void> {
  const searchRoot = exerciseKeys.searches()[0];
  const detailRoot = exerciseKeys.details()[0];
  await Promise.all([
    queryClient.invalidateQueries({
      predicate: (query) =>
        query.queryKey[0] !== searchRoot && query.queryKey[0] !== detailRoot,
    }),
    queryClient.invalidateQueries({
      queryKey: exerciseKeys.details(),
      refetchType: refetchDetails ? "active" : "none",
    }),
  ]);
}
