import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addExerciseToWorkout,
  addSetToWorkout,
  cancelWorkout,
  deleteSet,
  finishWorkout,
  getActiveWorkoutSession,
  removeExerciseFromWorkout,
  renameWorkoutSession,
  repeatWorkout,
  startWorkout,
  updateSet,
} from "@/features/workouts/repositories/workoutRepository";
import { invalidateWorkoutDerivedQueries } from "@/features/workouts/hooks/invalidateWorkoutDerivedQueries";
import type { WorkoutSessionDetails, WorkoutSetInput } from "@/features/workouts/types";
import {
  withExercise,
  withoutExercise,
  withoutSet,
  withSet,
} from "@/features/workouts/utils/activeWorkoutCache";

export const ACTIVE_WORKOUT_QUERY_KEY = ["active-workout"] as const;

/** The workout in progress as currently cached (what the screen shows). */
export function readActiveWorkoutCache(queryClient: QueryClient): WorkoutSessionDetails | null {
  return queryClient.getQueryData<WorkoutSessionDetails | null>(ACTIVE_WORKOUT_QUERY_KEY) ?? null;
}

export function useActiveWorkout() {
  const queryClient = useQueryClient();

  const activeQuery = useQuery({
    queryKey: ACTIVE_WORKOUT_QUERY_KEY,
    queryFn: getActiveWorkoutSession,
  });

  const setActiveWorkoutCache = (data: Awaited<ReturnType<typeof getActiveWorkoutSession>>) => {
    queryClient.setQueryData(ACTIVE_WORKOUT_QUERY_KEY, data);
  };

  const startMutation = useMutation({
    mutationFn: (input?: { name?: string; templateId?: string | null; notes?: string | null }) =>
      startWorkout(input),
    onSuccess: (data) => {
      setActiveWorkoutCache(data);
    },
  });

  const repeatMutation = useMutation({
    mutationFn: (sourceSessionId: string) => repeatWorkout(sourceSessionId),
    onSuccess: (data) => {
      setActiveWorkoutCache(data);
    },
  });

  const finishMutation = useMutation({
    mutationFn: (input: { sessionId: string; discardUnlogged: boolean }) =>
      finishWorkout(input.sessionId, { discardUnlogged: input.discardUnlogged }),
    // The workout screen says what failed and stays put.
    meta: { handlesErrors: true },
    onSuccess: async (outcome) => {
      setActiveWorkoutCache(null);
      // A discarded workout never reached history, so nothing derived changed.
      if (outcome === "completed") await invalidateWorkoutDerivedQueries(queryClient);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (sessionId: string) => cancelWorkout(sessionId),
    meta: { handlesErrors: true },
    onSuccess: () => {
      setActiveWorkoutCache(null);
    },
  });

  /**
   * Live-workout writes return just the row they wrote; this applies it to the
   * cached session, so the screen updates without re-reading the session. If
   * the cache doesn't hold that session (it was reset meanwhile), it's re-read
   * instead.
   */
  const patchActiveWorkoutCache = (
    sessionId: string,
    patch: (session: WorkoutSessionDetails) => WorkoutSessionDetails,
  ) => {
    const current = readActiveWorkoutCache(queryClient);
    if (current?.id === sessionId) {
      queryClient.setQueryData(ACTIVE_WORKOUT_QUERY_KEY, patch(current));
    } else {
      void queryClient.invalidateQueries({ queryKey: ACTIVE_WORKOUT_QUERY_KEY });
    }
  };

  /**
   * A live-workout write that failed may have failed because the workout ended
   * elsewhere (the repository refuses to write into it), so re-read what's
   * really in progress. The global mutation toast reports the failure.
   */
  const resyncActiveWorkout = () => {
    void queryClient.invalidateQueries({ queryKey: ACTIVE_WORKOUT_QUERY_KEY });
  };

  const renameMutation = useMutation({
    mutationFn: (input: { sessionId: string; name: string }) =>
      renameWorkoutSession(input.sessionId, input.name),
    onSuccess: (row) => {
      patchActiveWorkoutCache(row.id, (session) => ({ ...session, ...row }));
    },
    onError: resyncActiveWorkout,
  });

  const addExerciseMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; exerciseId: string }) => addExerciseToWorkout(input),
    onSuccess: (exercise) => {
      patchActiveWorkoutCache(exercise.workoutSessionId, (session) =>
        withExercise(session, exercise),
      );
    },
    onError: resyncActiveWorkout,
  });

  const addSetMutation = useMutation({
    mutationFn: (
      input: { workoutSessionId: string; workoutSessionExerciseId: string } & WorkoutSetInput,
    ) => addSetToWorkout(input),
    onSuccess: (set, input) => {
      patchActiveWorkoutCache(input.workoutSessionId, (session) => withSet(session, set));
    },
    onError: resyncActiveWorkout,
  });

  const removeExerciseMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; workoutSessionExerciseId: string }) =>
      removeExerciseFromWorkout(input.workoutSessionId, input.workoutSessionExerciseId),
    onSuccess: (_, input) => {
      patchActiveWorkoutCache(input.workoutSessionId, (session) =>
        withoutExercise(session, input.workoutSessionExerciseId),
      );
    },
    onError: resyncActiveWorkout,
  });

  const updateSetMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; setId: string } & WorkoutSetInput) =>
      updateSet(input.workoutSessionId, input.setId, input),
    onSuccess: (set, input) => {
      patchActiveWorkoutCache(input.workoutSessionId, (session) => withSet(session, set));
    },
    onError: resyncActiveWorkout,
  });

  const deleteSetMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; setId: string }) =>
      deleteSet(input.workoutSessionId, input.setId),
    onSuccess: (_, input) => {
      patchActiveWorkoutCache(input.workoutSessionId, (session) =>
        withoutSet(session, input.setId),
      );
    },
    onError: resyncActiveWorkout,
  });

  return {
    activeWorkout: activeQuery.data ?? null,
    isLoading: activeQuery.isLoading,
    /**
     * Whether the active-workout lookup has actually answered. Callers must not read
     * `activeWorkout === null` as "there is no workout" until this is true — while the
     * query is still in flight the value is also null.
     */
    isLoaded: activeQuery.isSuccess,
    error: activeQuery.error ?? null,
    refetch: activeQuery.refetch,
    startWorkout: startMutation.mutateAsync,
    repeatWorkout: repeatMutation.mutateAsync,
    renameWorkout: renameMutation.mutateAsync,
    finishWorkout: finishMutation.mutateAsync,
    cancelWorkout: cancelMutation.mutateAsync,
    addExerciseToWorkout: addExerciseMutation.mutateAsync,
    addSetToWorkout: addSetMutation.mutateAsync,
    removeExerciseFromWorkout: removeExerciseMutation.mutateAsync,
    updateSet: updateSetMutation.mutateAsync,
    deleteSet: deleteSetMutation.mutateAsync,
    isSaving:
      startMutation.isPending ||
      repeatMutation.isPending ||
      renameMutation.isPending ||
      finishMutation.isPending ||
      cancelMutation.isPending ||
      addExerciseMutation.isPending ||
      addSetMutation.isPending ||
      removeExerciseMutation.isPending ||
      updateSetMutation.isPending ||
      deleteSetMutation.isPending,
  };
}
