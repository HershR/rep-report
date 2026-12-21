import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { invalidateLocalExerciseQueries } from "@/features/exercises/hooks/exerciseCache";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import {
  deleteCustomExercise,
  getExerciseUsage,
  updateCustomExercise,
  type ExercisePatch,
} from "@/features/exercises/repositories/exerciseRepository";

/**
 * Where a custom exercise is used, for the delete confirmation. Read fresh
 * each time it is asked for: workouts logged since the last ask change it.
 */
export function useExerciseUsage(exerciseId: string | null) {
  const query = useQuery({
    queryKey: exerciseKeys.usage(exerciseId ?? ""),
    queryFn: () => getExerciseUsage(exerciseId ?? ""),
    enabled: exerciseId !== null,
    staleTime: 0,
  });
  return { usage: query.data ?? null, isLoading: query.isLoading };
}

/** Editing a custom exercise: workouts, templates and records all show it. */
export function useUpdateCustomExercise() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ExercisePatch }) =>
      updateCustomExercise(id, patch),
    onSuccess: () => invalidateLocalExerciseQueries(queryClient),
  });
  return {
    updateCustomExercise: mutation.mutateAsync,
    isUpdating: mutation.isPending,
  };
}

/**
 * Deleting a custom exercise; resolves with whether it was deleted or, being
 * in logged workouts, archived. The exercise screen leaves afterwards, so its
 * own query is only marked stale.
 */
export function useDeleteCustomExercise() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (id: string) => deleteCustomExercise(id),
    onSuccess: () =>
      invalidateLocalExerciseQueries(queryClient, { refetchDetails: false }),
  });
  return {
    deleteCustomExercise: mutation.mutateAsync,
    isDeleting: mutation.isPending,
  };
}
