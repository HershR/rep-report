import type { WorkoutSessionExerciseWithDetails } from "@/features/workouts/types";
import {
  buildSetEntryTarget,
  logSetLabel,
  parseRepsText,
  resolveSetEntry,
} from "@/features/workouts/utils/setEntry";

const T = "2026-01-01T00:00:00.000Z";

function exerciseWithSets(
  sets: {
    id: string;
    reps: number | null;
    weight: number | null;
    isCompleted: boolean;
  }[],
): WorkoutSessionExerciseWithDetails {
  return {
    id: "e-1",
    workoutSessionId: "s-1",
    exerciseId: "ex-1",
    orderIndex: 0,
    notes: null,
    createdAt: T,
    updatedAt: T,
    exercise: {
      id: "ex-1",
      name: "Squat",
    } as WorkoutSessionExerciseWithDetails["exercise"],
    sets: sets.map((set, index) => ({
      ...set,
      workoutSessionExerciseId: "e-1",
      orderIndex: index,
      durationSeconds: null,
      distance: null,
      setType: "normal" as const,
      createdAt: T,
      updatedAt: T,
    })),
  };
}

const exercises = [
  exerciseWithSets([
    { id: "a", reps: 5, weight: 60, isCompleted: true },
    { id: "b", reps: null, weight: null, isCompleted: false },
  ]),
];

describe("buildSetEntryTarget (review M3)", () => {
  test("an incomplete set opens in log mode, a logged one in edit mode", () => {
    expect(buildSetEntryTarget(exercises, "b", "reps", "kg")?.mode).toBe("log");
    expect(buildSetEntryTarget(exercises, "a", "weight", "kg")?.mode).toBe(
      "edit",
    );
  });

  test("carries the stored kg and the previous set for LAST", () => {
    const target = buildSetEntryTarget(exercises, "b", "weight", "lb");
    expect(target).toMatchObject({
      setNumber: 2,
      setCount: 2,
      exerciseName: "Squat",
      reps: "",
      weight: "",
      weightKg: null,
      previous: { reps: "5", weight: "132.28", weightKg: 60 },
    });
  });

  test("unknown set", () => {
    expect(buildSetEntryTarget(exercises, "zzz", "reps", "kg")).toBeNull();
  });
});

describe("resolveSetEntry", () => {
  test("copying the previous set's weight keeps its exact kg", () => {
    const target = buildSetEntryTarget(exercises, "b", "weight", "lb");
    if (!target) throw new Error("no target");
    expect(
      resolveSetEntry({ reps: "5", weight: "132.28" }, target, "lb"),
    ).toEqual({
      reps: 5,
      weight: 60,
    });
  });

  test("an untouched weight keeps its exact kg; cleared fields are null", () => {
    const target = buildSetEntryTarget(exercises, "a", "reps", "lb");
    if (!target) throw new Error("no target");
    expect(
      resolveSetEntry({ reps: "6", weight: target.weight }, target, "lb"),
    ).toEqual({
      reps: 6,
      weight: 60,
    });
    expect(resolveSetEntry({ reps: "", weight: "" }, target, "lb")).toEqual({
      reps: null,
      weight: null,
    });
  });
});

test("reps are whole numbers; empty is null", () => {
  expect(parseRepsText("")).toBeNull();
  expect(parseRepsText("8")).toBe(8);
  expect(parseRepsText("7.6")).toBe(8);
  expect(parseRepsText("-3")).toBeNull();
});

test("the log label only mentions rest when a rest will start (review M3)", () => {
  expect(logSetLabel(true)).toBe("Log set · start rest");
  expect(logSetLabel(false)).toBe("Log set");
});
