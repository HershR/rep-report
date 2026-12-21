import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import {
  createExercise,
  getFavoriteExerciseByWgerId,
  getFavoriteExercises,
  getFavoriteWgerExerciseIds,
  removeFavoriteExercise,
  saveFavoriteExercise,
  type CreateExerciseInput,
} from "@/features/exercises/repositories/exerciseRepository";
import type {
  Exercise,
  ExerciseSearchResult,
} from "@/features/exercises/types";

export type CreateCustomExerciseInput = Omit<
  CreateExerciseInput,
  "source" | "wgerExerciseId" | "isFavorite"
>;

/** Prefix of every favorites query; invalidating it refreshes all of them. */
const FAVORITES_KEY = ["favorite-exercises"] as const;
/** Just the WGER ids of saved exercises - what the search list reads. */
const FAVORITE_WGER_IDS_KEY = ["favorite-exercises", "wger-ids"] as const;

type RemoveFavoriteInput = { id?: string; wgerExerciseId?: number | null };

type FavoriteSnapshot = {
  wgerIds: number[] | undefined;
  favorites: Exercise[] | undefined;
};

function toIdSet(ids: number[]): ReadonlySet<number> {
  return new Set(ids);
}

/**
 * Saved WGER exercise ids as a Set, read locally. Search merges this into the
 * remote results so a bookmark tap never refetches WGER.
 */
export function useFavoriteWgerIds(): ReadonlySet<number> | undefined {
  const query = useQuery({
    queryKey: FAVORITE_WGER_IDS_KEY,
    queryFn: getFavoriteWgerExerciseIds,
    select: toIdSet,
  });
  return query.data;
}

async function snapshotFavorites(
  queryClient: QueryClient,
): Promise<FavoriteSnapshot> {
  await queryClient.cancelQueries({ queryKey: FAVORITES_KEY });
  return {
    wgerIds: queryClient.getQueryData<number[]>(FAVORITE_WGER_IDS_KEY),
    favorites: queryClient.getQueryData<Exercise[]>(FAVORITES_KEY),
  };
}

function restoreFavorites(
  queryClient: QueryClient,
  snapshot: FavoriteSnapshot | undefined,
): void {
  if (!snapshot) return;
  queryClient.setQueryData(FAVORITE_WGER_IDS_KEY, snapshot.wgerIds);
  queryClient.setQueryData(FAVORITES_KEY, snapshot.favorites);
}

async function refreshFavorites(queryClient: QueryClient): Promise<void> {
  // Local reads only: the detail query prefers the local row, and the search
  // list takes its bookmarks from the ids query rather than WGER.
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: FAVORITES_KEY }),
    queryClient.invalidateQueries({ queryKey: ["exercise-detail"] }),
  ]);
}

export function useFavoriteExercises() {
  const queryClient = useQueryClient();

  const favoritesQuery = useQuery({
    queryKey: FAVORITES_KEY,
    queryFn: getFavoriteExercises,
  });

  const saveMutation = useMutation({
    mutationFn: (exercise: ExerciseSearchResult) =>
      saveFavoriteExercise(exercise),
    onMutate: async (exercise) => {
      const snapshot = await snapshotFavorites(queryClient);
      queryClient.setQueryData<number[]>(FAVORITE_WGER_IDS_KEY, (ids) =>
        ids?.includes(exercise.wgerExerciseId)
          ? ids
          : [...(ids ?? []), exercise.wgerExerciseId],
      );
      return snapshot;
    },
    onError: (_error, _exercise, snapshot) => {
      restoreFavorites(queryClient, snapshot);
    },
    onSettled: () => refreshFavorites(queryClient),
  });

  const removeMutation = useMutation({
    mutationFn: (payload: RemoveFavoriteInput) =>
      removeFavoriteExercise({
        id: payload.id,
        wgerExerciseId: payload.wgerExerciseId ?? undefined,
      }),
    onMutate: async (payload) => {
      const snapshot = await snapshotFavorites(queryClient);
      const matches = (exercise: Exercise) =>
        payload.id !== undefined
          ? exercise.id === payload.id
          : payload.wgerExerciseId != null &&
            exercise.wgerExerciseId === payload.wgerExerciseId;
      const removedWgerId =
        payload.wgerExerciseId ??
        snapshot.favorites?.find(matches)?.wgerExerciseId ??
        null;

      queryClient.setQueryData<Exercise[]>(FAVORITES_KEY, (favorites) =>
        favorites?.filter((exercise) => !matches(exercise)),
      );
      if (removedWgerId !== null) {
        queryClient.setQueryData<number[]>(FAVORITE_WGER_IDS_KEY, (ids) =>
          ids?.filter((id) => id !== removedWgerId),
        );
      }
      return snapshot;
    },
    onError: (_error, _payload, snapshot) => {
      restoreFavorites(queryClient, snapshot);
    },
    onSettled: () => refreshFavorites(queryClient),
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateCustomExerciseInput) =>
      createExercise({
        ...input,
        source: "custom",
        wgerExerciseId: null,
        isFavorite: true,
      }),
    onSuccess: () => refreshFavorites(queryClient),
  });

  /**
   * Bookmarks or un-bookmarks a WGER exercise. The icon flips at once; a
   * failed write rolls it back and the global mutation toast reports it.
   */
  const setFavorite = (exercise: ExerciseSearchResult, favorite: boolean) => {
    if (favorite) {
      saveMutation.mutate(exercise);
    } else {
      removeMutation.mutate({ wgerExerciseId: exercise.wgerExerciseId });
    }
  };

  return {
    favorites: favoritesQuery.data ?? [],
    isLoading: favoritesQuery.isLoading,
    error: favoritesQuery.error ?? null,
    refetch: favoritesQuery.refetch,
    setFavorite,
    saveFavoriteExercise: saveMutation.mutateAsync,
    removeFavorite: removeMutation.mutate,
    removeFavoriteExercise: removeMutation.mutateAsync,
    createCustomExercise: createMutation.mutateAsync,
    getFavoriteExerciseByWgerId,
    isSaving: saveMutation.isPending,
    isRemoving: removeMutation.isPending,
    isCreating: createMutation.isPending,
  };
}
