import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { toast } from "sonner-native";

import { exerciseKeys } from "@/features/exercises/queryKeys";
import { ensureLocalExercise } from "@/features/exercises/repositories/exerciseRepository";
import type { ExerciseDetail } from "@/features/exercises/types";
import {
  localExerciseIdOf,
  toRemoteExercise,
} from "@/features/exercises/utils/exerciseDetail";
import {
  useActiveWorkoutActions,
  useActiveWorkoutQuery,
} from "@/features/workouts/hooks/useActiveWorkout";

/**
 * "Add to workout" from an exercise's detail screen: adds it to the workout in
 * progress (and says so), or starts one with it and opens it.
 *
 * Sessions reference local exercise rows, so a WGER exercise without one gets
 * one on the way in - unsaved: logging it puts it in the user's library (and
 * the pickers) without bookmarking it.
 */
export function useAddExerciseToWorkout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeWorkout, isLoaded } = useActiveWorkoutQuery();
  const { startWorkout, addExerciseToWorkout, isSaving } =
    useActiveWorkoutActions();
  const ensureLocal = useMutation({ mutationFn: ensureLocalExercise });
  const [isAdding, setIsAdding] = useState(false);
  const hasActiveWorkout = activeWorkout?.status === "active";

  const addOrStart = async (exercise: ExerciseDetail): Promise<void> => {
    let localId = localExerciseIdOf(exercise);
    const remote = toRemoteExercise(exercise);
    if (!localId && remote) {
      localId = (await ensureLocal.mutateAsync(remote)).id;
    }
    if (!localId) return;

    const session =
      hasActiveWorkout && activeWorkout
        ? activeWorkout
        : await startWorkout({ name: "Workout" });

    await addExerciseToWorkout({
      workoutSessionId: session.id,
      exerciseId: localId,
    });
    // Now in the library, and this screen can show its local row (and so its
    // records) instead of WGER's copy.
    void queryClient.invalidateQueries({ queryKey: exerciseKeys.library() });
    void queryClient.invalidateQueries({ queryKey: exerciseKeys.details() });

    if (hasActiveWorkout) {
      toast.success(`Added to ${session.name}`);
    } else {
      // A workout that did not exist a moment ago deserves to be shown.
      router.push({
        pathname: "/workout/active",
        params: { sessionId: session.id },
      });
    }
  };

  const addToWorkout = async (exercise: ExerciseDetail): Promise<void> => {
    // Until the active-workout lookup answers, "no workout" can't be told from
    // "not loaded yet", and this would start a workout instead of adding.
    if (!isLoaded || isAdding) return;
    setIsAdding(true);
    try {
      await addOrStart(exercise);
    } catch {
      // Each step is a mutation, so the global mutation toast has already
      // reported the failure; stay on this screen.
    }
    setIsAdding(false);
  };

  return {
    addToWorkout,
    /** The button can't act yet: the active-workout lookup hasn't answered. */
    isReady: isLoaded,
    isAdding: isAdding || isSaving,
    hasActiveWorkout,
  };
}
