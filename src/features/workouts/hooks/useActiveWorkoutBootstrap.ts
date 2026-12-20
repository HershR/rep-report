import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import {
  repeatWorkout,
  startWorkout,
} from "@/features/workouts/repositories/workoutRepository";
import {
  ACTIVE_WORKOUT_QUERY_KEY,
  useActiveWorkout,
} from "@/features/workouts/hooks/useActiveWorkout";
import type { WorkoutSessionDetails } from "@/features/workouts/types";

export type ActiveWorkoutParams = {
  templateId?: string;
  name?: string;
  sessionId?: string;
  repeatSessionId?: string;
};

export type ActiveWorkoutBootstrap = {
  /**
   * The workout in progress. After it ends (finish or discard clear the
   * cache) this keeps the last snapshot, so the screen - and any dialog still
   * animating closed - isn't ripped out from under itself on the way out.
   */
  workout: WorkoutSessionDetails | null;
  /** The active-workout lookup failed. */
  loadError: Error | null;
  reload: () => void;
  /** Starting (or repeating) a workout failed; shown instead of a spinner. */
  startError: Error | null;
  retryStart: () => void;
};

/**
 * Decides, once per mount, what the active-workout screen shows: the workout
 * already in progress, a new one (empty, from a template, or repeating a past
 * one), or - asked to resume one that has since ended - nothing, via
 * `onNothingToResume`.
 */
export function useActiveWorkoutBootstrap(
  params: ActiveWorkoutParams,
  onNothingToResume: () => void,
): ActiveWorkoutBootstrap {
  const queryClient = useQueryClient();
  const { activeWorkout, isLoaded, error, refetch } = useActiveWorkout();

  const {
    mutate: start,
    error: startError,
    reset: resetStart,
  } = useMutation({
    mutationFn: (input: ActiveWorkoutParams) =>
      input.repeatSessionId
        ? repeatWorkout(input.repeatSessionId)
        : startWorkout({
            name: input.name ?? "Workout",
            templateId: input.templateId ?? null,
          }),
    // The screen shows the failure in place of the workout.
    meta: { handlesErrors: true },
    onSuccess: (data) => {
      queryClient.setQueryData(ACTIVE_WORKOUT_QUERY_KEY, data);
    },
  });

  /**
   * Guards the bootstrap so it decides exactly once per mount. Without it the
   * screen reads every empty cache as "no workout yet" and starts one - so
   * cancelling or finishing (both of which deliberately clear the cache) would
   * immediately spawn a phantom session, and a reload would duplicate the live
   * one before the lookup had a chance to answer.
   */
  const didBootstrapRef = useRef(false);
  const { templateId, name, sessionId, repeatSessionId } = params;

  useEffect(() => {
    if (didBootstrapRef.current) return;
    // Until the lookup answers, `activeWorkout` is null for "still loading" as
    // well as "nothing in progress" - acting on it here starts a duplicate.
    if (!isLoaded) return;
    didBootstrapRef.current = true;

    if (activeWorkout?.status === "active") return;
    if (sessionId) {
      // Asked to resume a particular workout, but nothing is in progress: it
      // was finished or discarded elsewhere. There is nothing to show.
      onNothingToResume();
      return;
    }
    start({ templateId, name, repeatSessionId });
  }, [
    activeWorkout?.status,
    isLoaded,
    name,
    onNothingToResume,
    repeatSessionId,
    sessionId,
    start,
    templateId,
  ]);

  const [lastWorkout, setLastWorkout] = useState(activeWorkout);
  if (activeWorkout && activeWorkout !== lastWorkout)
    setLastWorkout(activeWorkout);

  return {
    workout: activeWorkout ?? lastWorkout,
    loadError: error,
    reload: () => void refetch(),
    startError: startError ?? null,
    retryStart: () => {
      resetStart();
      start({ templateId, name, repeatSessionId });
    },
  };
}
