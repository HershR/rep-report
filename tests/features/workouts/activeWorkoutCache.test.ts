import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
} from "@/features/workouts/types";
import {
  withExercise,
  withoutExercise,
  withoutSet,
  withSet,
} from "@/features/workouts/utils/activeWorkoutCache";

const T = "2026-01-01T00:00:00.000Z";

function set(
  id: string,
  exerciseId: string,
  orderIndex: number,
): WorkoutSessionSet {
  return {
    id,
    workoutSessionExerciseId: exerciseId,
    orderIndex,
    reps: null,
    weight: null,
    durationSeconds: null,
    distance: null,
    isCompleted: false,
    setType: "normal",
    createdAt: T,
    updatedAt: T,
  };
}

function exercise(
  id: string,
  orderIndex: number,
  sets: WorkoutSessionSet[] = [],
): WorkoutSessionExerciseWithDetails {
  return {
    id,
    workoutSessionId: "s",
    exerciseId: "bench",
    orderIndex,
    notes: null,
    createdAt: T,
    updatedAt: T,
    exercise: {
      id: "bench",
      wgerExerciseId: null,
      name: "Bench",
      description: null,
      category: null,
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      imageUrl: null,
      isFavorite: false,
      archivedAt: null,
      source: "custom",
      trackingType: "weight_reps",
      createdAt: T,
      updatedAt: T,
    },
    sets,
  };
}

function session(
  exercises: WorkoutSessionExerciseWithDetails[],
): WorkoutSessionDetails {
  return {
    id: "s",
    templateId: null,
    name: "Workout",
    startedAt: T,
    completedAt: null,
    durationSeconds: null,
    notes: null,
    status: "active",
    createdAt: T,
    updatedAt: T,
    exercises,
  };
}

function ids(value: WorkoutSessionDetails) {
  return value.exercises.map((item) => [item.id, item.sets.map((s) => s.id)]);
}

test("withSet replaces a set in place, or adds it in order index order", () => {
  const before = session([
    exercise("a", 0, [set("a1", "a", 0), set("a3", "a", 5)]),
  ]);
  const updated = { ...set("a1", "a", 0), reps: 8 };

  expect(withSet(before, updated).exercises[0].sets[0].reps).toBe(8);
  expect(ids(withSet(before, set("a2", "a", 2)))).toEqual([
    ["a", ["a1", "a2", "a3"]],
  ]);
  // An exercise the cache doesn't hold: nothing to patch.
  expect(withSet(before, set("x1", "x", 0))).toEqual(before);
});

test("withoutSet and withoutExercise leave the rest alone", () => {
  const before = session([
    exercise("a", 0, [set("a1", "a", 0), set("a2", "a", 1)]),
    exercise("b", 3, [set("b1", "b", 0)]),
  ]);

  expect(ids(withoutSet(before, "a1"))).toEqual([
    ["a", ["a2"]],
    ["b", ["b1"]],
  ]);
  expect(ids(withoutExercise(before, "a"))).toEqual([["b", ["b1"]]]);
});

test("withExercise adds after the highest index, gaps and all", () => {
  const before = session([exercise("a", 0), exercise("b", 4)]);
  expect(ids(withExercise(before, exercise("c", 5)))).toEqual([
    ["a", []],
    ["b", []],
    ["c", []],
  ]);
});
