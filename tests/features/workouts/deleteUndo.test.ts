import type {
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
} from "@/features/workouts/types";
import {
  offersUndoForExercise,
  offersUndoForSet,
  withPendingValues,
} from "@/features/workouts/utils/deleteUndo";

const T = "2026-01-01T00:00:00.000Z";

function set(overrides: Partial<WorkoutSessionSet> = {}): WorkoutSessionSet {
  return {
    id: "s",
    workoutSessionExerciseId: "e",
    orderIndex: 0,
    reps: null,
    weight: null,
    durationSeconds: null,
    distance: null,
    isCompleted: false,
    setType: "normal",
    createdAt: T,
    updatedAt: T,
    ...overrides,
  };
}

function exercise(
  sets: WorkoutSessionSet[],
): WorkoutSessionExerciseWithDetails {
  return {
    id: "e",
    workoutSessionId: "w",
    exerciseId: "x",
    orderIndex: 0,
    notes: null,
    createdAt: T,
    updatedAt: T,
    exercise: {} as WorkoutSessionExerciseWithDetails["exercise"],
    sets,
  };
}

// Logged deletes are confirmed first, so undo covers only the one-tap ones
// that lose something (review L8).
test("undo is offered for an unlogged set with values", () => {
  expect(offersUndoForSet(set({ reps: 8 }))).toBe(true);
  expect(offersUndoForSet(set({ distance: 0 }))).toBe(true);
  expect(offersUndoForSet(set())).toBe(false);
  expect(offersUndoForSet(set({ reps: 8, isCompleted: true }))).toBe(false);
});

test("undo is offered for an exercise with sets but none logged", () => {
  expect(offersUndoForExercise(exercise([set()]))).toBe(true);
  expect(offersUndoForExercise(exercise([]))).toBe(false);
  expect(
    offersUndoForExercise(exercise([set(), set({ isCompleted: true })])),
  ).toBe(false);
});

test("the undo snapshot keeps edits still waiting for their debounce", () => {
  const stored = set({ reps: 5, weight: 100 });
  expect(withPendingValues(stored, { reps: 8, distance: undefined })).toEqual({
    ...stored,
    reps: 8,
  });
  expect(withPendingValues(stored, { weight: null })).toEqual({
    ...stored,
    weight: null,
  });
  expect(withPendingValues(stored, {})).toEqual(stored);
});
