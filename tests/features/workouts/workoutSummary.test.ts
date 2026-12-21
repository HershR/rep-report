import {
  completedWorkoutSummary,
  finishCleanup,
  formatWorkoutMinutes,
  plural,
  workoutHistoryLine,
} from "@/features/workouts/utils/workoutSummary";

type TestSet = {
  isCompleted: boolean;
  setType: "normal" | "warmup";
  reps: number | null;
  weight: number | null;
};

function set(isCompleted: boolean): TestSet {
  return { isCompleted, setType: "normal", reps: 5, weight: 100 };
}

describe("plural", () => {
  test("adds an s for anything but one", () => {
    expect(plural(0, "set")).toBe("0 sets");
    expect(plural(1, "set")).toBe("1 set");
    expect(plural(2, "empty exercise")).toBe("2 empty exercises");
  });
});

describe("finishCleanup", () => {
  test("everything logged needs no clean-up", () => {
    const cleanup = finishCleanup([{ sets: [set(true), set(true)] }]);
    expect(cleanup).toMatchObject({
      incompleteSetCount: 0,
      emptyExerciseCount: 0,
      needsCleanup: false,
    });
  });

  test("counts unticked sets and empty exercises", () => {
    expect(
      finishCleanup([
        { sets: [set(true), set(false), set(false)] },
        { sets: [] },
      ]),
    ).toEqual({
      incompleteSetCount: 2,
      emptyExerciseCount: 1,
      needsCleanup: true,
      summary: "This workout has 2 unmarked sets and 1 empty exercise.",
    });
  });

  test("names only what is there", () => {
    expect(finishCleanup([{ sets: [set(false)] }]).summary).toBe(
      "This workout has 1 unmarked set.",
    );
    expect(finishCleanup([{ sets: [] }, { sets: [] }]).summary).toBe(
      "This workout has 2 empty exercises.",
    );
  });
});

describe("formatWorkoutMinutes", () => {
  test("minutes under an hour, hours and minutes after", () => {
    expect(formatWorkoutMinutes(null)).toBe("0 MIN");
    expect(formatWorkoutMinutes(3120)).toBe("52 MIN");
    expect(formatWorkoutMinutes(3600)).toBe("1H");
    expect(formatWorkoutMinutes(3900)).toBe("1H 5M");
  });

  test("rounds to the nearest minute", () => {
    expect(formatWorkoutMinutes(89)).toBe("1 MIN");
    expect(formatWorkoutMinutes(3570)).toBe("1H");
  });
});

describe("workoutHistoryLine", () => {
  test("counts exercises and every set, then the length", () => {
    expect(
      workoutHistoryLine({
        exercises: [{ sets: [1, 2, 3] }, { sets: [] }, { sets: [1] }],
        durationSeconds: 2700,
      }),
    ).toBe("3 EX · 4 SETS · 45 MIN");
  });
});

describe("completedWorkoutSummary", () => {
  test("the local day it ended and its length", () => {
    // Tests run in America/New_York: 02:00 UTC is still the 4th there.
    expect(completedWorkoutSummary("2026-03-05T02:00:00.000Z", 3120)).toBe(
      "Mar 4, 2026 · 52 min",
    );
  });

  test("no end date", () => {
    expect(completedWorkoutSummary(null, 0)).toBe("No date · 0 min");
  });
});
