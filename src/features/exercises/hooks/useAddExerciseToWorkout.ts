import { useRouter } from "expo-router";
import { useState } from "react";
import { toast } from "sonner-native";

import {
  toWgerSnapshot,
  type ExerciseDetail,
} from "@/features/exercises/hooks/useExerciseDetail";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { useActiveWorkout } from "@/features/workouts/hooks/useActiveWorkout";

/**
 * "Add to workout" from an exercise's detail screen: adds it to the workout in
 * progress (and says so), or starts one with it and opens it.
 *
 * Sessions reference local exercise rows, and a WGER exercise only gets one by
 * being saved - which is also how the workout picker finds it later. So an
 * unsaved exercise is saved on the way in, and the toast says so.
 */
export function useAddExerciseToWorkout() {
  const router = useRouter();
  const {
    activeWorkout,
    isLoaded,
    startWorkout,
    addExerciseToWorkout,
    isSaving,
  } = useActiveWorkout();
  const { saveFavoriteExercise } = useFavoriteExercises();
  const [isAdding, setIsAdding] = useState(false);
  const hasActiveWorkout = activeWorkout?.status === "active";

  const addOrStart = async (
    exercise: ExerciseDetail,
    localExerciseId: string | null,
  ): Promise<void> => {
    let localId = localExerciseId;
    let didSave = false;

    const snapshot = toWgerSnapshot(exercise);
    if (!localId && snapshot) {
      const saved = await saveFavoriteExercise(snapshot);
      localId = saved.id;
      didSave = true;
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

    if (hasActiveWorkout) {
      toast.success(
        didSave
          ? `Saved and added to ${session.name}`
          : `Added to ${session.name}`,
      );
    } else {
      // A workout that did not exist a moment ago deserves to be shown.
      router.push({
        pathname: "/workout/active",
        params: { sessionId: session.id },
      });
    }
  };

  const addToWorkout = async (
    exercise: ExerciseDetail,
    localExerciseId: string | null,
  ): Promise<void> => {
    // Until the active-workout lookup answers, "no workout" can't be told from
    // "not loaded yet", and this would start a workout instead of adding.
    if (!isLoaded || isAdding) return;
    setIsAdding(true);
    try {
      await addOrStart(exercise, localExerciseId);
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
