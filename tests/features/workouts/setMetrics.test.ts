import {
  isWorkingSet,
  setVolumeKg,
  summarizeWorkoutSets,
} from "@/features/workouts/setMetrics";

type TestSet = {
  isCompleted: boolean;
  setType: "normal" | "warmup" | "drop" | "failure";
  reps: number | null;
  weight: number | null;
};

function set(overrides: Partial<TestSet> = {}): TestSet {
  return {
    isCompleted: true,
    setType: "normal",
    reps: 5,
    weight: 100,
    ...overrides,
  };
}

describe("isWorkingSet", () => {
  test("completed non-warm-up sets are work", () => {
    expect(isWorkingSet(set())).toBe(true);
    expect(isWorkingSet(set({ setType: "drop" }))).toBe(true);
    expect(isWorkingSet(set({ setType: "failure" }))).toBe(true);
  });

  test("warm-ups and unticked sets are not", () => {
    expect(isWorkingSet(set({ setType: "warmup" }))).toBe(false);
    expect(isWorkingSet(set({ isCompleted: false }))).toBe(false);
  });
});

describe("setVolumeKg", () => {
  test("weight × reps for a working set", () => {
    expect(setVolumeKg(set({ reps: 8, weight: 60 }))).toBe(480);
  });

  test("0 for warm-ups, unticked sets and missing values", () => {
    expect(setVolumeKg(set({ setType: "warmup" }))).toBe(0);
    expect(setVolumeKg(set({ isCompleted: false }))).toBe(0);
    expect(setVolumeKg(set({ reps: null }))).toBe(0);
    expect(setVolumeKg(set({ weight: null }))).toBe(0);
  });
});

describe("summarizeWorkoutSets", () => {
  test("live footer volume leaves warm-ups out, like the charts (review L7)", () => {
    const summary = summarizeWorkoutSets([
      {
        sets: [
          set({ setType: "warmup", reps: 10, weight: 20 }),
          set({ reps: 5, weight: 100 }),
          set({ isCompleted: false, reps: 5, weight: 100 }),
        ],
      },
      { sets: [set({ reps: 10, weight: 50 })] },
      { sets: [] },
    ]);
    // Warm-ups still count as progress through the session.
    expect(summary).toEqual({ done: 3, total: 4, volumeKg: 1000 });
  });

  test("empty workout", () => {
    expect(summarizeWorkoutSets([])).toEqual({
      done: 0,
      total: 0,
      volumeKg: 0,
    });
  });
});
