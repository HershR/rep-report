import type {
  Exercise,
  ExerciseDetail,
  RemoteExercise,
} from "@/features/exercises/types";
import {
  isExerciseSaved,
  localExerciseIdOf,
  mostRecentAchievedAt,
  toRemoteExercise,
} from "@/features/exercises/utils/exerciseDetail";
import type {
  ExercisePersonalRecords,
  PersonalRecordEntry,
} from "@/features/personal-records/types";

const T = "2026-01-01T00:00:00.000Z";

const REMOTE: RemoteExercise = {
  wgerExerciseId: 73,
  name: "Bench Press",
  description: "Press.",
  category: "Chest",
  equipment: ["Barbell", "Bench"],
  primaryMuscles: ["Chest"],
  secondaryMuscles: ["Triceps"],
  imageUrl: "https://wger.de/media/a.png",
  trackingType: "weight_reps",
};

const LOCAL: Exercise = {
  ...REMOTE,
  id: "local-uuid",
  source: "wger",
  isFavorite: true,
  trackingType: "duration_distance",
  createdAt: T,
  updatedAt: T,
};

const CUSTOM: Exercise = {
  ...LOCAL,
  id: "custom-uuid",
  wgerExerciseId: null,
  source: "custom",
};

const remote: ExerciseDetail = { kind: "remote", ...REMOTE };
const local: ExerciseDetail = { kind: "local", ...LOCAL };
const custom: ExerciseDetail = { kind: "local", ...CUSTOM };

describe("toRemoteExercise (A10)", () => {
  test("a WGER exercise, remote or local, becomes the snapshot saving needs", () => {
    expect(toRemoteExercise(remote)).toEqual(REMOTE);
    // The local copy's own tracking type travels with it.
    expect(toRemoteExercise(local)).toEqual({
      ...REMOTE,
      trackingType: "duration_distance",
    });
  });

  test("carries no local id, source or saved flag", () => {
    const snapshot = toRemoteExercise(local);
    expect(snapshot).not.toHaveProperty("id");
    expect(snapshot).not.toHaveProperty("source");
    expect(snapshot).not.toHaveProperty("isFavorite");
    expect(snapshot).not.toHaveProperty("kind");
  });

  test("a custom exercise has nothing to save", () => {
    expect(toRemoteExercise(custom)).toBeNull();
  });
});

describe("localExerciseIdOf (A10)", () => {
  test("only a local row has an id", () => {
    expect(localExerciseIdOf(local)).toBe("local-uuid");
    expect(localExerciseIdOf(custom)).toBe("custom-uuid");
    expect(localExerciseIdOf(remote)).toBeNull();
    expect(localExerciseIdOf(null)).toBeNull();
  });
});

describe("isExerciseSaved", () => {
  test("the favorite-ids query decides once it has answered", () => {
    expect(isExerciseSaved(remote, new Set([73]))).toBe(true);
    expect(isExerciseSaved(local, new Set())).toBe(false);
  });

  test("until then, a local row's flag; a remote exercise isn't saved", () => {
    expect(isExerciseSaved(local, undefined)).toBe(true);
    expect(isExerciseSaved(remote, undefined)).toBe(false);
  });

  test("a custom exercise follows its own flag", () => {
    expect(isExerciseSaved(custom, new Set([73]))).toBe(true);
    expect(isExerciseSaved(null, new Set([73]))).toBe(false);
  });
});

function entry(achievedAt: string): PersonalRecordEntry {
  return {
    weight: 100,
    reps: 5,
    volume: 500,
    achievedAt,
    workoutSessionId: "s",
  };
}

function records(
  overrides: Partial<ExercisePersonalRecords> = {},
): ExercisePersonalRecords {
  return {
    exerciseId: "local-uuid",
    heaviestWeight: null,
    bestSetVolume: null,
    bestSessionVolume: null,
    mostReps: null,
    bestEstimated1RM: null,
    ...overrides,
  };
}

describe("mostRecentAchievedAt", () => {
  test("the latest date across every record", () => {
    expect(
      mostRecentAchievedAt(
        records({
          heaviestWeight: entry("2026-03-01T10:00:00.000Z"),
          bestSessionVolume: entry("2026-05-02T10:00:00.000Z"),
          mostReps: entry("2026-04-01T10:00:00.000Z"),
        }),
      ),
    ).toBe("2026-05-02T10:00:00.000Z");
  });

  test("null when there are no records", () => {
    expect(mostRecentAchievedAt(records())).toBeNull();
  });
});
