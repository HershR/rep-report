import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  refreshFavorites,
  restoreFavorites,
  snapshotFavorites,
} from "@/features/exercises/hooks/exerciseCache";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import {
  removeFavoriteExercise,
  saveFavoriteExercise,
} from "@/features/exercises/repositories/exerciseRepository";
import type { Exercise, RemoteExercise } from "@/features/exercises/types";

/** A saved exercise to un-save: by local id, or by WGER id. */
export type RemoveFavoriteInput = {
  id?: string;
  wgerExerciseId?: number | null;
};

/**
 * Saving and un-saving exercises. Both update the favorites caches at once; a
 * failed write rolls them back and the global mutation toast reports it.
 */
export function useToggleFavorite() {
  const queryClient = useQueryClient();

  const saveMutation = useMutation({
    mutationFn: (exercise: RemoteExercise) => saveFavoriteExercise(exercise),
    onMutate: async (exercise) => {
      const snapshot = await snapshotFavorites(queryClient);
      queryClient.setQueryData<number[]>(
        exerciseKeys.favoriteWgerIds(),
        (ids) =>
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

      queryClient.setQueryData<Exercise[]>(
        exerciseKeys.favoriteList(),
        (favorites) => favorites?.filter((exercise) => !matches(exercise)),
      );
      if (removedWgerId !== null) {
        queryClient.setQueryData<number[]>(
          exerciseKeys.favoriteWgerIds(),
          (ids) => ids?.filter((id) => id !== removedWgerId),
        );
      }
      return snapshot;
    },
    onError: (_error, _payload, snapshot) => {
      restoreFavorites(queryClient, snapshot);
    },
    onSettled: () => refreshFavorites(queryClient),
  });

  /** Bookmarks or un-bookmarks a WGER exercise; the icon flips at once. */
  const setFavorite = (exercise: RemoteExercise, favorite: boolean) => {
    if (favorite) {
      saveMutation.mutate(exercise);
    } else {
      removeMutation.mutate({ wgerExerciseId: exercise.wgerExerciseId });
    }
  };

  return {
    setFavorite,
    /** Saves and resolves with the local row - for flows that need its id. */
    saveFavorite: saveMutation.mutateAsync,
    removeFavorite: removeMutation.mutate,
    isSaving: saveMutation.isPending,
    isRemoving: removeMutation.isPending,
  };
}
