import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  addExerciseToWorkout,
  addSetToWorkout,
  cancelWorkout,
  deleteSet,
  finishWorkout,
  getActiveWorkoutSession,
  removeExerciseFromWorkout,
  renameWorkoutSession,
  restoreSet,
  restoreWorkoutExercise,
  startWorkout,
  updateSet,
} from "@/features/workouts/repositories/activeWorkoutRepository";
import { invalidateWorkoutDerivedQueries } from "@/features/workouts/hooks/invalidateWorkoutDerivedQueries";
import { workoutKeys } from "@/features/workouts/queryKeys";
import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
  WorkoutSetInput,
} from "@/features/workouts/types";
import {
  withExercise,
  withoutExercise,
  withoutSet,
  withSet,
  withSetValues,
} from "@/features/workouts/utils/activeWorkoutCache";

/** The workout in progress as currently cached (what the screen shows). */
export function readActiveWorkoutCache(
  queryClient: QueryClient,
): WorkoutSessionDetails | null {
  return (
    queryClient.getQueryData<WorkoutSessionDetails | null>(
      workoutKeys.active(),
    ) ?? null
  );
}

/** Replaces the cached workout in progress (null once it has ended). */
export function setActiveWorkoutCache(
  queryClient: QueryClient,
  session: WorkoutSessionDetails | null,
): void {
  queryClient.setQueryData(workoutKeys.active(), session);
}

/**
 * Live-workout writes return just the row they wrote; this applies it to the
 * cached session, so the screen updates without re-reading the session. If
 * the cache doesn't hold that session (it was reset meanwhile), it's re-read
 * instead.
 */
function patchActiveWorkoutCache(
  queryClient: QueryClient,
  sessionId: string,
  patch: (session: WorkoutSessionDetails) => WorkoutSessionDetails,
): void {
  const current = readActiveWorkoutCache(queryClient);
  if (current?.id === sessionId) {
    setActiveWorkoutCache(queryClient, patch(current));
  } else {
    void queryClient.invalidateQueries({ queryKey: workoutKeys.active() });
  }
}

/**
 * A live-workout write that failed may have failed because the workout ended
 * elsewhere (the repository refuses to write into it), so re-read what's
 * really in progress. The global mutation toast reports the failure.
 */
function resyncActiveWorkout(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: workoutKeys.active() });
}

/**
 * The workout in progress, read-only. Use this wherever the workout is only
 * shown or checked; `useActiveWorkoutActions` is for the places that write.
 */
export function useActiveWorkoutQuery() {
  const activeQuery = useQuery({
    queryKey: workoutKeys.active(),
    queryFn: getActiveWorkoutSession,
  });
  const activeWorkout = activeQuery.data ?? null;

  return {
    activeWorkout,
    /** `activeWorkout`, only while it is still in progress. */
    inProgress: activeWorkout?.status === "active" ? activeWorkout : null,
    isLoading: activeQuery.isLoading,
    /**
     * Whether the active-workout lookup has actually answered. Callers must not read
     * `activeWorkout === null` as "there is no workout" until this is true — while the
     * query is still in flight the value is also null.
     */
    isLoaded: activeQuery.isSuccess,
    error: activeQuery.error ?? null,
    refetch: activeQuery.refetch,
  };
}

/**
 * Every write to the workout in progress. Each one patches the cached session
 * from the row it wrote, and re-reads the workout if the write was refused.
 */
export function useActiveWorkoutActions() {
  const queryClient = useQueryClient();

  const startMutation = useMutation({
    mutationFn: (input?: {
      name?: string;
      templateId?: string | null;
      notes?: string | null;
    }) => startWorkout(input),
    onSuccess: (data) => {
      setActiveWorkoutCache(queryClient, data);
    },
  });

  const finishMutation = useMutation({
    mutationFn: (input: { sessionId: string; discardUnlogged: boolean }) =>
      finishWorkout(input.sessionId, {
        discardUnlogged: input.discardUnlogged,
      }),
    // The workout screen says what failed and stays put.
    meta: { handlesErrors: true },
    onSuccess: async (outcome) => {
      setActiveWorkoutCache(queryClient, null);
      // A discarded workout never reached history, so nothing derived changed.
      if (outcome === "completed")
        await invalidateWorkoutDerivedQueries(queryClient);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (sessionId: string) => cancelWorkout(sessionId),
    meta: { handlesErrors: true },
    onSuccess: () => {
      setActiveWorkoutCache(queryClient, null);
    },
  });

  const renameMutation = useMutation({
    mutationFn: (input: { sessionId: string; name: string }) =>
      renameWorkoutSession(input.sessionId, input.name),
    onSuccess: (row) => {
      patchActiveWorkoutCache(queryClient, row.id, (session) => ({
        ...session,
        ...row,
      }));
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const addExerciseMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; exerciseId: string }) =>
      addExerciseToWorkout(input),
    onSuccess: (exercise) => {
      patchActiveWorkoutCache(
        queryClient,
        exercise.workoutSessionId,
        (session) => withExercise(session, exercise),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const addSetMutation = useMutation({
    mutationFn: (
      input: {
        workoutSessionId: string;
        workoutSessionExerciseId: string;
      } & WorkoutSetInput,
    ) => addSetToWorkout(input),
    onSuccess: (set, input) => {
      patchActiveWorkoutCache(queryClient, input.workoutSessionId, (session) =>
        withSet(session, set),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const removeExerciseMutation = useMutation({
    mutationFn: (input: {
      workoutSessionId: string;
      workoutSessionExerciseId: string;
    }) =>
      removeExerciseFromWorkout(
        input.workoutSessionId,
        input.workoutSessionExerciseId,
      ),
    onSuccess: (_, input) => {
      patchActiveWorkoutCache(queryClient, input.workoutSessionId, (session) =>
        withoutExercise(session, input.workoutSessionExerciseId),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const updateSetMutation = useMutation({
    mutationFn: (
      input: { workoutSessionId: string; setId: string } & WorkoutSetInput,
    ) => updateSet(input.workoutSessionId, input.setId, input),
    // Shown before the write lands, so a tick or a typed value never sits on
    // the old value for a round trip. A refused write re-reads the workout.
    onMutate: ({ workoutSessionId, setId, ...values }) => {
      patchActiveWorkoutCache(queryClient, workoutSessionId, (session) =>
        withSetValues(session, setId, values),
      );
    },
    onSuccess: (set, input) => {
      patchActiveWorkoutCache(queryClient, input.workoutSessionId, (session) =>
        withSet(session, set),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const deleteSetMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; setId: string }) =>
      deleteSet(input.workoutSessionId, input.setId),
    onSuccess: (_, input) => {
      patchActiveWorkoutCache(queryClient, input.workoutSessionId, (session) =>
        withoutSet(session, input.setId),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  // Undo for a delete: puts the row back as the delete found it.
  const restoreSetMutation = useMutation({
    mutationFn: (input: { workoutSessionId: string; set: WorkoutSessionSet }) =>
      restoreSet(input.workoutSessionId, input.set),
    onSuccess: (set, input) => {
      patchActiveWorkoutCache(queryClient, input.workoutSessionId, (session) =>
        withSet(session, set),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  const restoreExerciseMutation = useMutation({
    mutationFn: (input: {
      workoutSessionId: string;
      exercise: WorkoutSessionExerciseWithDetails;
    }) => restoreWorkoutExercise(input.workoutSessionId, input.exercise),
    onSuccess: (exercise) => {
      patchActiveWorkoutCache(
        queryClient,
        exercise.workoutSessionId,
        (session) => withExercise(session, exercise),
      );
    },
    onError: () => resyncActiveWorkout(queryClient),
  });

  return {
    startWorkout: startMutation.mutateAsync,
    renameWorkout: renameMutation.mutateAsync,
    finishWorkout: finishMutation.mutateAsync,
    cancelWorkout: cancelMutation.mutateAsync,
    addExerciseToWorkout: addExerciseMutation.mutateAsync,
    addSetToWorkout: addSetMutation.mutateAsync,
    removeExerciseFromWorkout: removeExerciseMutation.mutateAsync,
    updateSet: updateSetMutation.mutateAsync,
    deleteSet: deleteSetMutation.mutateAsync,
    restoreSet: restoreSetMutation.mutateAsync,
    restoreExercise: restoreExerciseMutation.mutateAsync,
    isSaving:
      startMutation.isPending ||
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
