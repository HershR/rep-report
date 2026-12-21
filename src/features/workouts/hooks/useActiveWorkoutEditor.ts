import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { toast } from "sonner-native";

import type { WeightUnit } from "@/db/schema";
import { checkSetPersonalRecord } from "@/features/personal-records/prDetection";
import {
  toastPersonalRecord,
  toastWorkoutEnded,
} from "@/features/workouts/components/workoutToasts";
import {
  readActiveWorkoutCache,
  useActiveWorkoutActions,
} from "@/features/workouts/hooks/useActiveWorkout";
import {
  skipRest,
  startRest,
} from "@/features/workouts/restTimer/restTimerStore";
import type {
  SetValuesPatch,
  WorkoutEditorActions,
  WorkoutSessionDetails,
} from "@/features/workouts/types";
import {
  summarizeWorkoutSets,
  type WorkoutSetSummary,
} from "@/features/workouts/setMetrics";
import {
  offersUndoForExercise,
  offersUndoForSet,
  withPendingValues,
} from "@/features/workouts/utils/deleteUndo";
import { SetUpdateQueue } from "@/features/workouts/utils/setUpdateQueue";
import {
  finishCleanup,
  type FinishCleanup,
} from "@/features/workouts/utils/workoutSummary";

/** Set-field edits wait this long for more typing before they are written. */
export const SET_UPDATE_DEBOUNCE_MS = 400;

/** How long a delete's undo toast stays up. */
const UNDO_TOAST_MS = 5000;

type ActiveWorkoutEditorOptions = {
  weightUnit: WeightUnit;
  restTimerEnabled: boolean;
  restTimerDefaultSeconds: number;
  /** Leave the screen once the workout has ended. */
  onEnded: () => void;
};

/** Where pressing Finish leads. */
export type FinishRequest =
  /** Nothing to finish yet: ask for an exercise first. */
  | "needs-exercise"
  /** Unticked sets or empty exercises are left: ask whether to discard them. */
  | "confirm-cleanup"
  /** Finished (or failed, already reported), or nothing to do. */
  | "handled";

export type ActiveWorkoutEditor = {
  actions: WorkoutEditorActions;
  /** Sets done, total and volume, for the header and footer. */
  totals: WorkoutSetSummary;
  /** What finishing would leave unlogged, for the clean-up dialog. */
  cleanup: FinishCleanup;
  /**
   * Finish pressed: finishes at once when everything is logged, otherwise
   * writes pending edits and says which question to ask first.
   */
  requestFinish: () => Promise<FinishRequest>;
  /** Writes any debounced edits now. False if one failed (already reported). */
  flushPendingEdits: () => Promise<boolean>;
  /** Ends the session; `discardUnlogged` drops unticked sets and empty exercises first. */
  finish: (discardUnlogged: boolean) => Promise<void>;
  /** Deletes the session outright. */
  discard: () => Promise<void>;
  rename: (name: string) => void;
};

/**
 * The live workout's side of the shared editor: every action is written
 * straight through to SQLite (the source of truth for a workout in progress).
 * Field edits are debounced; logging a set commits at once, starts the rest
 * timer and checks for a PR. Editing values never does either.
 */
export function useActiveWorkoutEditor(
  workout: WorkoutSessionDetails | null,
  {
    weightUnit,
    restTimerEnabled,
    restTimerDefaultSeconds,
    onEnded,
  }: ActiveWorkoutEditorOptions,
): ActiveWorkoutEditor {
  const {
    updateSet,
    deleteSet,
    restoreSet,
    restoreExercise,
    addSetToWorkout,
    addExerciseToWorkout,
    removeExerciseFromWorkout,
    renameWorkout,
    finishWorkout,
    cancelWorkout,
  } = useActiveWorkoutActions();
  const queryClient = useQueryClient();
  // Every write names the session it was made from: the repository refuses to
  // write into one that is no longer in progress.
  const sessionId = workout?.id ?? null;

  const [queue] = useState(
    () =>
      new SetUpdateQueue(
        (setId, values) =>
          sessionId
            ? updateSet({ workoutSessionId: sessionId, setId, ...values })
            : Promise.reject(new Error("No workout in progress")),
        SET_UPDATE_DEBOUNCE_MS,
      ),
  );
  useEffect(() => {
    queue.setCommit((setId, values) =>
      sessionId
        ? updateSet({ workoutSessionId: sessionId, setId, ...values })
        : Promise.reject(new Error("No workout in progress")),
    );
  }, [queue, sessionId, updateSet]);

  // Leaving the screen mid-edit still saves what was typed.
  useEffect(() => () => void queue.flush().catch(() => {}), [queue]);

  // So does leaving the app: once in the background it may be killed before
  // a debounce timer fires.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") void queue.flush().catch(() => {});
    });
    return () => subscription.remove();
  }, [queue]);

  /**
   * Finishing and discarding both tear the session down for good, so a second
   * trigger (a double tap, or the other dialog action) would write against an
   * already-deleted row. Reset on failure so the user can try again.
   */
  const isEndingRef = useRef(false);

  const setCompleted = async (
    setId: string,
    isCompleted: boolean,
    values: SetValuesPatch = {},
  ) => {
    if (!workout) return;
    // Any just-typed values land in the same write, so the PR check below
    // never reads a stale value.
    const pending = queue.take(setId);
    try {
      await updateSet({
        workoutSessionId: workout.id,
        setId,
        ...pending,
        ...values,
        isCompleted,
      });
    } catch {
      return; // Reported by the global mutation toast.
    }
    if (!isCompleted) return;
    if (restTimerEnabled) startRest(restTimerDefaultSeconds);
    // The write is already in the cached session (the mutation patches it
    // before resolving), so this sees the set exactly as saved.
    const session = readActiveWorkoutCache(queryClient);
    if (session?.id !== workout.id) return;
    const pr = await checkSetPersonalRecord(session, setId).catch(() => null);
    if (pr) toastPersonalRecord(pr, weightUnit);
  };

  const ignore = () => {}; // Failures are reported by the global mutation toast.

  const actions: WorkoutEditorActions = {
    addExercise: (exercise) => {
      if (!workout) return;
      addExerciseToWorkout({
        workoutSessionId: workout.id,
        exerciseId: exercise.id,
      }).catch(ignore);
    },
    removeExercise: (workoutSessionExerciseId) => {
      if (!workout) return;
      const workoutSessionId = workout.id;
      const found = workout.exercises.find(
        (item) => item.id === workoutSessionExerciseId,
      );
      // Pending edits are dropped unwritten; the undo snapshot keeps them.
      const removed = found && {
        ...found,
        sets: found.sets.map((set) =>
          withPendingValues(set, queue.take(set.id)),
        ),
      };
      removeExerciseFromWorkout({ workoutSessionId, workoutSessionExerciseId })
        .then(() => {
          if (!removed || !offersUndoForExercise(removed)) return;
          toast(`Removed ${removed.exercise.name}`, {
            duration: UNDO_TOAST_MS,
            action: {
              label: "Undo",
              onClick: () => {
                restoreExercise({ workoutSessionId, exercise: removed }).catch(
                  ignore,
                );
              },
            },
          });
        })
        .catch(ignore);
    },
    addSet: (workoutSessionExerciseId) => {
      if (!workout) return;
      addSetToWorkout({
        workoutSessionId: workout.id,
        workoutSessionExerciseId,
      }).catch(ignore);
    },
    editSet: (setId, values) => queue.schedule(setId, values),
    saveSet: (setId, values) => {
      if (!workout) return;
      updateSet({
        workoutSessionId: workout.id,
        setId,
        ...queue.take(setId),
        ...values,
      }).catch(ignore);
    },
    setCompleted: (setId, isCompleted, values) => {
      void setCompleted(setId, isCompleted, values);
    },
    deleteSet: (setId) => {
      if (!workout) return;
      const workoutSessionId = workout.id;
      const found = workout.exercises
        .flatMap((exercise) => exercise.sets)
        .find((set) => set.id === setId);
      // Pending edits are dropped unwritten; the undo snapshot keeps them.
      const pending = queue.take(setId);
      const deleted = found && withPendingValues(found, pending);
      deleteSet({ workoutSessionId, setId })
        .then(() => {
          if (!deleted || !offersUndoForSet(deleted)) return;
          toast("Set deleted", {
            duration: UNDO_TOAST_MS,
            action: {
              label: "Undo",
              onClick: () => {
                restoreSet({ workoutSessionId, set: deleted }).catch(ignore);
              },
            },
          });
        })
        .catch(ignore);
    },
  };

  const flushPendingEdits = async () => {
    try {
      await queue.flush();
      return true;
    } catch {
      return false;
    }
  };

  const finish = async (discardUnlogged: boolean) => {
    if (!workout || isEndingRef.current) return;
    isEndingRef.current = true;
    try {
      if (!(await flushPendingEdits())) {
        isEndingRef.current = false;
        return;
      }
      const outcome = await finishWorkout({
        sessionId: workout.id,
        discardUnlogged,
      });
      skipRest();
      toastWorkoutEnded(outcome);
      onEnded();
    } catch (error) {
      isEndingRef.current = false;
      console.error("Finishing the workout failed", error);
      toast.error("Couldn't finish the workout", {
        description: "Please try again.",
      });
    }
  };

  const discard = async () => {
    if (!workout || isEndingRef.current) return;
    isEndingRef.current = true;
    // Held back while the session is deleted, and put back if that fails, so
    // nothing typed is lost and nothing writes to rows being deleted.
    const pending = queue.takeAll();
    try {
      await cancelWorkout(workout.id);
      // The rest timer outlives this screen; don't let it alert for a workout
      // that no longer exists.
      skipRest();
      onEnded();
    } catch (error) {
      isEndingRef.current = false;
      queue.restore(pending);
      console.error("Discarding the workout failed", error);
      toast.error("Couldn't discard the workout", {
        description: "Please try again.",
      });
    }
  };

  const exercises = workout?.exercises ?? [];
  const totals = summarizeWorkoutSets(exercises);
  const cleanup = finishCleanup(exercises);

  const requestFinish = async (): Promise<FinishRequest> => {
    if (!workout) return "handled";
    if (workout.exercises.length === 0) return "needs-exercise";
    if (!cleanup.needsCleanup) {
      await finish(false);
      return "handled";
    }
    // Write any just-typed values before asking, so "keep everything" keeps them.
    return (await flushPendingEdits()) ? "confirm-cleanup" : "handled";
  };

  const rename = (name: string) => {
    if (!workout) return;
    const next = name.trim() || "Workout";
    if (next === workout.name) return;
    renameWorkout({ sessionId: workout.id, name: next }).catch(ignore);
  };

  return {
    actions,
    totals,
    cleanup,
    requestFinish,
    flushPendingEdits,
    finish,
    discard,
    rename,
  };
}
