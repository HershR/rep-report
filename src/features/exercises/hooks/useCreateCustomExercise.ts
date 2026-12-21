import { useMutation, useQueryClient } from "@tanstack/react-query";

import { refreshFavorites } from "@/features/exercises/hooks/exerciseCache";
import {
  createExercise,
  type CreateExerciseInput,
} from "@/features/exercises/repositories/exerciseRepository";

export type CreateCustomExerciseInput = Omit<
  CreateExerciseInput,
  "source" | "wgerExerciseId" | "isFavorite"
>;

/** Creates a custom exercise; it starts out saved, so it shows on Saved. */
export function useCreateCustomExercise() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: CreateCustomExerciseInput) =>
      createExercise({
        ...input,
        source: "custom",
        wgerExerciseId: null,
        isFavorite: true,
      }),
    onSuccess: () => refreshFavorites(queryClient),
  });

  return {
    createCustomExercise: mutation.mutateAsync,
    isCreating: mutation.isPending,
  };
}
