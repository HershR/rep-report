import { useFavoriteWgerIds } from "@/features/exercises/hooks/useFavoriteExercises";
import { useToggleFavorite } from "@/features/exercises/hooks/useToggleFavorite";
import type { ExerciseDetail } from "@/features/exercises/types";
import {
  isExerciseSaved,
  toRemoteExercise,
} from "@/features/exercises/utils/exerciseDetail";

/**
 * The exercise screen's bookmark. Only a WGER exercise can be saved or
 * un-saved; a custom one is always on Saved.
 */
export function useExerciseSavedState(exercise: ExerciseDetail | null) {
  const favoriteWgerIds = useFavoriteWgerIds();
  const { setFavorite } = useToggleFavorite();
  const remote = exercise ? toRemoteExercise(exercise) : null;
  const isSaved = isExerciseSaved(exercise, favoriteWgerIds);

  return {
    canSave: remote !== null,
    isSaved,
    toggleSaved: () => {
      if (remote) setFavorite(remote, !isSaved);
    },
  };
}
