import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  deleteWorkoutSession,
  getWorkoutSessionDetailsById,
  saveCompletedWorkout,
  type CompletedWorkoutDraft,
} from "@/features/workouts/repositories/completedWorkoutRepository";
import { invalidateWorkoutDerivedQueries } from "@/features/workouts/hooks/invalidateWorkoutDerivedQueries";
import { workoutKeys } from "@/features/workouts/queryKeys";

/** A finished workout, for viewing and editing in history. */
export function useWorkoutSession(sessionId?: string) {
  const sessionQuery = useQuery({
    queryKey: workoutKeys.session(sessionId),
    enabled: Boolean(sessionId),
    queryFn: () => getWorkoutSessionDetailsById(sessionId as string),
  });

  return {
    workoutSession: sessionQuery.data ?? null,
    isLoading: sessionQuery.isLoading,
    error: sessionQuery.error ?? null,
    refetch: sessionQuery.refetch,
  };
}

/** Saving or deleting a finished workout; both refresh everything derived from history. */
export function useWorkoutSessionActions(sessionId?: string) {
  const queryClient = useQueryClient();

  const saveMutation = useMutation({
    mutationFn: (draft: CompletedWorkoutDraft) =>
      saveCompletedWorkout(sessionId as string, draft),
    onSuccess: async (data) => {
      queryClient.setQueryData(workoutKeys.session(sessionId), data);
      await invalidateWorkoutDerivedQueries(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteWorkoutSession(sessionId as string),
    onSuccess: async () => {
      queryClient.setQueryData(workoutKeys.session(sessionId), null);
      await invalidateWorkoutDerivedQueries(queryClient);
    },
  });

  return {
    saveCompletedWorkout: saveMutation.mutateAsync,
    deleteWorkoutSession: deleteMutation.mutateAsync,
    isSaving: saveMutation.isPending || deleteMutation.isPending,
  };
}
