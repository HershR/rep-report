import type {
  SetValuesPatch,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
} from "@/features/workouts/types";

/*
 * Which live-workout deletes offer an undo toast. The editor asks before
 * deleting anything logged (a ticked set, an exercise with one), so undo
 * covers the one-tap deletes - and only those that lose something: an empty
 * set or an exercise with no sets is gone without a toast.
 */

function hasValues(set: WorkoutSessionSet): boolean {
  return (
    set.reps !== null ||
    set.weight !== null ||
    set.durationSeconds !== null ||
    set.distance !== null
  );
}

export function offersUndoForSet(set: WorkoutSessionSet): boolean {
  return !set.isCompleted && hasValues(set);
}

export function offersUndoForExercise(
  exercise: WorkoutSessionExerciseWithDetails,
): boolean {
  return (
    exercise.sets.length > 0 && !exercise.sets.some((set) => set.isCompleted)
  );
}

/**
 * A set as an undo should bring it back: what is stored plus edits still
 * waiting for their debounce, which the delete drops unwritten.
 */
export function withPendingValues(
  set: WorkoutSessionSet,
  pending: SetValuesPatch,
): WorkoutSessionSet {
  const next = { ...set };
  if (pending.reps !== undefined) next.reps = pending.reps;
  if (pending.weight !== undefined) next.weight = pending.weight;
  if (pending.durationSeconds !== undefined) {
    next.durationSeconds = pending.durationSeconds;
  }
  if (pending.distance !== undefined) next.distance = pending.distance;
  return next;
}
