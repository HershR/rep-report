/**
 * Where a set sits in a workout: its exercise, the set and its position. The
 * one "find set by id" walk, shared by the editor and the keypad sheet's
 * target. Pure and generic, so it works on stored sessions and editor drafts
 * alike.
 */

type ExerciseWithSets = { sets: readonly { id: string }[] };

export type SetLocation<TExercise extends ExerciseWithSets> = {
  exercise: TExercise;
  set: TExercise["sets"][number];
  /** Position of the set within its exercise. */
  index: number;
};

export function findSetLocation<TExercise extends ExerciseWithSets>(
  exercises: readonly TExercise[],
  setId: string,
): SetLocation<TExercise> | null {
  for (const exercise of exercises) {
    const index = exercise.sets.findIndex((set) => set.id === setId);
    if (index >= 0) return { exercise, set: exercise.sets[index], index };
  }
  return null;
}
