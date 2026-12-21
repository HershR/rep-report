import {
  getCompletedWorkoutDailyTotals,
  getCompletedWorkoutVolumeTotals,
  getCompletedWorkoutsByDate,
  getFirstCompletedWorkoutAt,
} from "@/features/workouts/repositories/workoutHistoryRepository";
import type { WorkoutSessionDetails } from "@/features/workouts/types";

import {
  resetWorkoutTables,
  seedExercise,
  seedSession,
  seedSessionExercise,
  seedSet,
  shape,
  statementsDuring,
} from "../../helpers/workoutRows";

// The repositories run unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

beforeEach(resetWorkoutTables);

describe("getCompletedWorkoutsByDate", () => {
  // 2026-03-10 is after the US switch to EDT (UTC-4).
  test("hydrates every session of the local day in three queries, in order", async () => {
    seedExercise("bench");
    seedExercise("squat");
    seedSession("morning", "completed", "2026-03-10T13:00:00.000Z");
    // 23:30 local - already the 11th in UTC.
    seedSession("late", "completed", "2026-03-11T03:30:00.000Z");
    seedSession("next-day", "completed", "2026-03-11T13:00:00.000Z");
    seedSession("live", "active");
    // Inserted out of order, with gaps a delete leaves behind.
    seedSessionExercise("m-2", "morning", "squat", 4);
    seedSessionExercise("m-1", "morning", "bench", 1);
    seedSet("m-1-b", "m-1", 7);
    seedSet("m-1-a", "m-1", 2);
    seedSessionExercise("l-1", "late", "bench", 0);
    seedSet("l-1-a", "l-1", 0);
    seedSessionExercise("n-1", "next-day", "bench", 0);
    seedSessionExercise("live-1", "live", "bench", 0);

    let sessions: WorkoutSessionDetails[] = [];
    const statements = await statementsDuring(async () => {
      sessions = await getCompletedWorkoutsByDate("2026-03-10");
    });

    expect(statements).toBe(3);
    expect(sessions.map((session) => session.id)).toEqual(["late", "morning"]);
    expect(shape(sessions[1])).toEqual([
      { id: "m-1", sets: ["m-1-a", "m-1-b"] },
      { id: "m-2", sets: [] },
    ]);
    expect(shape(sessions[0])).toEqual([{ id: "l-1", sets: ["l-1-a"] }]);
    expect(sessions[1].exercises[0].exercise.name).toBe("bench");
    expect(sessions[1].exercises[0].sets[0].isCompleted).toBe(true);
  });

  test("no sessions that day: one query", async () => {
    const statements = await statementsDuring(() =>
      getCompletedWorkoutsByDate("2026-03-10"),
    );
    expect(statements).toBe(1);
  });
});

describe("history aggregates", () => {
  beforeEach(() => {
    seedExercise("bench");
    seedExercise("squat");
  });

  test("daily totals count sessions and exercises per local day", async () => {
    seedSession("a", "completed", "2026-03-10T13:00:00.000Z");
    seedSessionExercise("a-1", "a", "bench", 0);
    seedSessionExercise("a-2", "a", "squat", 1);
    seedSet("a-1-1", "a-1", 0);
    seedSet("a-1-2", "a-1", 1); // Sets don't multiply the exercise count.
    // 23:30 local on the 10th.
    seedSession("b", "completed", "2026-03-11T03:30:00.000Z");
    seedSessionExercise("b-1", "b", "bench", 0);
    seedSession("empty", "completed", "2026-03-12T13:00:00.000Z");
    seedSession("live", "active");
    seedSessionExercise("live-1", "live", "bench", 0);

    const totals = await getCompletedWorkoutDailyTotals();

    expect(totals.sort((x, y) => x.dateKey.localeCompare(y.dateKey))).toEqual([
      { dateKey: "2026-03-10", exerciseCount: 3, sessionCount: 2 },
      { dateKey: "2026-03-12", exerciseCount: 0, sessionCount: 1 },
    ]);
  });

  test("volume follows setVolumeKg: completed, non-warm-up sets with weight and reps", async () => {
    seedSession("a", "completed", "2026-03-10T13:00:00.000Z");
    seedSessionExercise("a-1", "a", "bench", 0);
    seedSessionExercise("a-2", "a", "squat", 1);
    seedSet("a-1-1", "a-1", 0, { weight: 100, reps: 5 }); // 500
    seedSet("a-1-2", "a-1", 1, { weight: 60, reps: 10, setType: "warmup" });
    seedSet("a-1-3", "a-1", 2, { weight: 100, reps: 5, isCompleted: false });
    seedSet("a-1-4", "a-1", 3, { weight: null, reps: 20 });
    seedSet("a-2-1", "a-2", 0, { weight: 140, reps: 3, setType: "failure" }); // 420
    // Same local day (23:30 on the 10th).
    seedSession("b", "completed", "2026-03-11T03:30:00.000Z");
    seedSessionExercise("b-1", "b", "bench", 0);
    seedSet("b-1-1", "b-1", 0, { weight: 50, reps: 2, setType: "drop" }); // 100
    // Only warm-ups: no volume, no point.
    seedSession("c", "completed", "2026-03-12T13:00:00.000Z");
    seedSessionExercise("c-1", "c", "bench", 0);
    seedSet("c-1-1", "c-1", 0, { setType: "warmup" });
    seedSession("live", "active");
    seedSessionExercise("live-1", "live", "bench", 0);
    seedSet("live-1-1", "live-1", 0);

    expect(await getCompletedWorkoutVolumeTotals()).toEqual([
      { t: new Date(2026, 2, 10).getTime(), totalVolumeKg: 1020 },
    ]);
  });

  test("volume respects the since cutoff", async () => {
    seedSession("old", "completed", "2026-03-01T13:00:00.000Z");
    seedSessionExercise("old-1", "old", "bench", 0);
    seedSet("old-1-1", "old-1", 0);
    seedSession("new", "completed", "2026-03-10T13:00:00.000Z");
    seedSessionExercise("new-1", "new", "bench", 0);
    seedSet("new-1-1", "new-1", 0, { weight: 80, reps: 1 });

    expect(
      await getCompletedWorkoutVolumeTotals({
        since: "2026-03-05T00:00:00.000Z",
      }),
    ).toEqual([{ t: new Date(2026, 2, 10).getTime(), totalVolumeKg: 80 }]);
  });

  test("the first completed workout is the earliest finish, whatever it logged", async () => {
    expect(await getFirstCompletedWorkoutAt()).toBeNull();

    seedSession("live", "active");
    expect(await getFirstCompletedWorkoutAt()).toBeNull();

    seedSession("later", "completed", "2026-03-10T13:00:00.000Z");
    // No sets at all: it still marks when the user's history starts.
    seedSession("first", "completed", "2026-02-01T13:00:00.000Z");
    expect(await getFirstCompletedWorkoutAt()).toBe("2026-02-01T13:00:00.000Z");
  });
});
