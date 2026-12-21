import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
  WorkoutSetInput,
} from "@/features/workouts/types";

/*
 * Applies one live-workout write to the cached session, from the row the write
 * returned, so the cache ends up exactly as a re-read would build it without
 * re-reading the whole session after every keystroke. Pure, so it's tested
 * without React or a database. Ordering follows the repository's reads:
 * exercises and sets by `orderIndex` (which can have gaps).
 */

function byOrderIndex(
  a: { orderIndex: number },
  b: { orderIndex: number },
): number {
  return a.orderIndex - b.orderIndex;
}

/** Puts `row` in place of the item with its id, or adds it in order. */
function upsertOrdered<T extends { id: string; orderIndex: number }>(
  items: T[],
  row: T,
): T[] {
  const index = items.findIndex((item) => item.id === row.id);
  if (index === -1) return [...items, row].sort(byOrderIndex);
  const next = [...items];
  next[index] = row;
  return next.sort(byOrderIndex);
}

/** A set added or updated. A set whose exercise isn't cached is ignored. */
export function withSet(
  session: WorkoutSessionDetails,
  set: WorkoutSessionSet,
): WorkoutSessionDetails {
  return {
    ...session,
    exercises: session.exercises.map((exercise) =>
      exercise.id === set.workoutSessionExerciseId
        ? { ...exercise, sets: upsertOrdered(exercise.sets, set) }
        : exercise,
    ),
  };
}

/**
 * A set's fields as a write is about to store them, applied before the write
 * returns (an optimistic update): a tick or a value shows at once instead of
 * after the round trip. `undefined` fields are left alone, as the write
 * leaves them; the returned row replaces this when it lands.
 */
export function withSetValues(
  session: WorkoutSessionDetails,
  setId: string,
  values: WorkoutSetInput,
): WorkoutSessionDetails {
  const defined = Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<WorkoutSessionSet>;
  if (Object.keys(defined).length === 0) return session;
  return {
    ...session,
    exercises: session.exercises.map((exercise) =>
      exercise.sets.some((set) => set.id === setId)
        ? {
            ...exercise,
            sets: exercise.sets.map((set) =>
              set.id === setId ? { ...set, ...defined } : set,
            ),
          }
        : exercise,
    ),
  };
}

export function withoutSet(
  session: WorkoutSessionDetails,
  setId: string,
): WorkoutSessionDetails {
  return {
    ...session,
    exercises: session.exercises.map((exercise) =>
      exercise.sets.some((set) => set.id === setId)
        ? { ...exercise, sets: exercise.sets.filter((set) => set.id !== setId) }
        : exercise,
    ),
  };
}

/** An exercise added (or replaced, sets included). */
export function withExercise(
  session: WorkoutSessionDetails,
  exercise: WorkoutSessionExerciseWithDetails,
): WorkoutSessionDetails {
  return { ...session, exercises: upsertOrdered(session.exercises, exercise) };
}

/** An exercise removed; its sets go with it, as the delete cascades. */
export function withoutExercise(
  session: WorkoutSessionDetails,
  workoutSessionExerciseId: string,
): WorkoutSessionDetails {
  return {
    ...session,
    exercises: session.exercises.filter(
      (exercise) => exercise.id !== workoutSessionExerciseId,
    ),
  };
}
