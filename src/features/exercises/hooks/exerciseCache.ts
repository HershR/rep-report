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
 * query prefers the local row, and the search list takes its bookmarks from
 * the ids query rather than WGER.
 */
export async function refreshFavorites(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: exerciseKeys.favorites() }),
    queryClient.invalidateQueries({ queryKey: exerciseKeys.details() }),
  ]);
}
