import { useState } from "react";

import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { useToggleFavorite } from "@/features/exercises/hooks/useToggleFavorite";
import type { Exercise } from "@/features/exercises/types";
import {
  savedExerciseRows,
  savedListCount,
  savedTemplateRows,
  type SavedListState,
  type SavedTab,
} from "@/features/exercises/utils/savedRows";
import {
  useDeleteWorkoutTemplate,
  useWorkoutTemplates,
} from "@/features/templates/hooks/useWorkoutTemplates";
import type { WorkoutTemplate } from "@/features/templates/types";

/**
 * The Saved tab: saved exercises and templates as list rows, and the two
 * confirmations (un-save an exercise, delete a template). Neither action
 * navigates afterwards, so both fire and forget: a failure rolls the list back
 * and the global mutation toast reports it.
 */
export function useSavedLists() {
  const [tab, setTab] = useState<SavedTab>("exercises");
  const { favorites, isLoading, error } = useFavoriteExercises();
  const { removeFavorite } = useToggleFavorite();
  const {
    templates,
    isLoading: templatesLoading,
    error: templatesError,
  } = useWorkoutTemplates();
  const { deleteTemplate } = useDeleteWorkoutTemplate();
  const [exerciseToRemove, setExerciseToRemove] = useState<Exercise | null>(
    null,
  );
  const [templateToDelete, setTemplateToDelete] =
    useState<WorkoutTemplate | null>(null);

  const exercises: SavedListState<Exercise> = {
    items: favorites,
    isLoading,
    error,
  };
  const templateList: SavedListState<WorkoutTemplate> = {
    items: templates,
    isLoading: templatesLoading,
    error: templatesError,
  };

  return {
    tab,
    setTab,
    rows:
      tab === "exercises"
        ? savedExerciseRows(exercises)
        : savedTemplateRows(templateList),
    exerciseCount: savedListCount(exercises),
    templateCount: savedListCount(templateList),

    exerciseToRemove,
    askToRemoveExercise: setExerciseToRemove,
    cancelRemoveExercise: () => setExerciseToRemove(null),
    confirmRemoveExercise: () => {
      if (!exerciseToRemove) return;
      setExerciseToRemove(null);
      removeFavorite({
        id: exerciseToRemove.id,
        wgerExerciseId: exerciseToRemove.wgerExerciseId,
      });
    },

    templateToDelete,
    askToDeleteTemplate: setTemplateToDelete,
    cancelDeleteTemplate: () => setTemplateToDelete(null),
    confirmDeleteTemplate: () => {
      if (!templateToDelete) return;
      setTemplateToDelete(null);
      deleteTemplate(templateToDelete.id);
    },
  };
}
