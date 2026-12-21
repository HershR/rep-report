import type { Exercise } from "@/features/exercises/types";
import {
  WORKOUT_END_BEFORE_START_MESSAGE,
  workoutDetailFormSchema,
  type WorkoutEditorExercise,
  type WorkoutDetailFormValues,
} from "@/features/workouts/types";
import {
  addDraftExercise,
  addDraftSet,
  deleteDraftSet,
  moveDraftExercise,
  removeDraftExercise,
  toCompletedWorkoutDraft,
  updateDraftSet,
  withEndTime,
  withStartTime,
  withTotalMinutes,
  withWorkoutDay,
  workoutDurationSeconds,
} from "@/features/workouts/utils/workoutDraft";

const T = "2026-03-10T15:00:00.000Z";

const bench = {
  id: "ex-bench",
  name: "Bench press",
  trackingType: "weight_reps",
} as unknown as Exercise;

function exercise(id: string, setIds: string[]): WorkoutEditorExercise {
  return {
    id,
    workoutSessionId: "s-1",
    exerciseId: bench.id,
    notes: null,
    createdAt: T,
    updatedAt: T,
    exercise: bench,
    sets: setIds.map((setId) => ({
      id: setId,
      workoutSessionExerciseId: id,
      reps: 5,
      weight: 100,
      durationSeconds: null,
      distance: null,
      isCompleted: true,
      setType: "normal" as const,
      createdAt: T,
      updatedAt: T,
    })),
  };
}

function values(
  overrides: Partial<WorkoutDetailFormValues> = {},
): WorkoutDetailFormValues {
  return {
    name: "Push",
    notes: "",
    startedAt: "2026-03-10T14:00:00.000Z",
    completedAt: "2026-03-10T15:00:00.000Z",
    exercises: [exercise("e-1", ["s-a", "s-b"])],
    ...overrides,
  };
}

describe("draft edits", () => {
  test("adding a set to a past workout gives an editable, unticked row (review H3)", () => {
    const next = addDraftSet([exercise("e-1", ["s-a"])], "e-1");
    const added = next[0].sets[1];
    expect(added.id).not.toBe("s-a");
    expect(added).toMatchObject({
      reps: null,
      weight: null,
      isCompleted: false,
      setType: "normal",
    });

    const edited = updateDraftSet(next, added.id, { reps: 8, weight: 60 });
    expect(edited[0].sets[1]).toMatchObject({
      reps: 8,
      weight: 60,
      isCompleted: false,
    });
  });

  test("updates apply only the fields given, and are a no-op when nothing changes", () => {
    const start = [exercise("e-1", ["s-a"])];
    expect(updateDraftSet(start, "s-a", { reps: 5 })).toBe(start);
    expect(updateDraftSet(start, "missing", { reps: 1 })).toBe(start);

    const next = updateDraftSet(start, "s-a", {
      weight: null,
      isCompleted: false,
    });
    expect(next[0].sets[0]).toMatchObject({
      reps: 5,
      weight: null,
      isCompleted: false,
    });
  });

  test("delete, remove and move", () => {
    const start = [exercise("e-1", ["s-a", "s-b"]), exercise("e-2", [])];
    expect(deleteDraftSet(start, "s-a")[0].sets.map((set) => set.id)).toEqual([
      "s-b",
    ]);
    expect(removeDraftExercise(start, "e-1").map((row) => row.id)).toEqual([
      "e-2",
    ]);
    expect(moveDraftExercise(start, 0, 1).map((row) => row.id)).toEqual([
      "e-2",
      "e-1",
    ]);
    expect(moveDraftExercise(start, 1, 2)).toBe(start);
  });

  test("an added exercise starts empty with an id of its own", () => {
    const next = addDraftExercise([], bench, "s-1");
    const again = addDraftExercise(next, bench, "s-1");
    expect(next).toHaveLength(1);
    expect(again[1].id).not.toBe(next[0].id);
    expect(next[0]).toMatchObject({ exerciseId: bench.id, sets: [] });
  });
});

describe("toCompletedWorkoutDraft", () => {
  test("every row keeps its id (draft ids too), in display order", () => {
    let exercises = [exercise("e-1", ["s-a"])];
    exercises = addDraftSet(exercises, "e-1");
    exercises = addDraftExercise(exercises, bench, "s-1");
    exercises = moveDraftExercise(exercises, 1, 0);

    const draft = toCompletedWorkoutDraft(values({ exercises, notes: "  " }));
    expect(draft.notes).toBeNull();
    // The repository saves ids the workout doesn't have as new rows.
    expect(draft.exercises.map((row) => row.id)).toEqual([
      exercises[0].id,
      "e-1",
    ]);
    expect(draft.exercises[1].sets.map((set) => set.id)).toEqual([
      "s-a",
      exercises[1].sets[1].id,
    ]);
    expect(draft.exercises[1].sets[0]).toMatchObject({
      isCompleted: true,
      reps: 5,
      weight: 100,
    });
  });
});

describe("workoutDetailFormSchema (review M4)", () => {
  test('a blank name is allowed - the repository saves it as "Workout"', () => {
    expect(
      workoutDetailFormSchema.safeParse(values({ name: "" })).success,
    ).toBe(true);
  });

  test("an end before the start is refused, on the end-time field", () => {
    const result = workoutDetailFormSchema.safeParse(
      values({
        startedAt: "2026-03-10T23:00:00.000Z",
        completedAt: "2026-03-10T00:30:00.000Z",
      }),
    );
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["completedAt"],
      message: WORKOUT_END_BEFORE_START_MESSAGE,
    });
  });
});

describe("workout times", () => {
  // TZ is pinned to America/New_York for the test run.
  const start = new Date(2026, 2, 10, 23, 0).toISOString();

  test("an end time earlier in the day than the start rolls to the next day", () => {
    const end = withEndTime(start, { hours: 0, minutes: 30 });
    expect(new Date(end)).toEqual(new Date(2026, 2, 11, 0, 30));
    expect(workoutDurationSeconds(start, end)).toBe(90 * 60);
  });

  test("an end far before the start stays put, so the form can reject it", () => {
    const morning = new Date(2026, 2, 10, 10, 0).toISOString();
    const end = withEndTime(morning, { hours: 9, minutes: 0 });
    expect(new Date(end)).toEqual(new Date(2026, 2, 10, 9, 0));
  });

  test("an end time later the same day stays on that day", () => {
    const end = withEndTime(start, { hours: 23, minutes: 45 });
    expect(new Date(end)).toEqual(new Date(2026, 2, 10, 23, 45));
  });

  test("a start time stays on the start's day", () => {
    expect(new Date(withStartTime(start, { hours: 22, minutes: 15 }))).toEqual(
      new Date(2026, 2, 10, 22, 15),
    );
  });

  test("moving the day keeps a past-midnight workout intact", () => {
    const end = new Date(2026, 2, 11, 0, 30).toISOString();
    const moved = withWorkoutDay(start, end, new Date(2026, 2, 20));
    expect(new Date(moved.completedAt)).toEqual(new Date(2026, 2, 20, 0, 30));
    expect(new Date(moved.startedAt)).toEqual(new Date(2026, 2, 19, 23, 0));
  });

  test("total minutes sets the end from the start", () => {
    expect(new Date(withTotalMinutes(start, 45))).toEqual(
      new Date(2026, 2, 10, 23, 45),
    );
    expect(withTotalMinutes(start, -5)).toBe(start);
  });

  test("duration is never negative", () => {
    expect(workoutDurationSeconds(start, null)).toBe(0);
    expect(
      workoutDurationSeconds(start, new Date(2026, 2, 10, 22, 0).toISOString()),
    ).toBe(0);
  });
});
