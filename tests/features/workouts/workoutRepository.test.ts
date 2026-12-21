import * as client from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import {
  addExerciseToWorkout,
  addSetToWorkout,
  deleteSet,
  getActiveWorkoutSession,
  getCompletedWorkoutDailyTotals,
  getCompletedWorkoutVolumeTotals,
  getCompletedWorkoutsByDate,
  removeExerciseFromWorkout,
  renameWorkoutSession,
  restoreSet,
  restoreWorkoutExercise,
  saveCompletedWorkout,
  updateSet,
} from "@/features/workouts/repositories/workoutRepository";
import type { WorkoutSessionDetails } from "@/features/workouts/types";
import {
  withExercise,
  withoutExercise,
  withoutSet,
  withSet,
  withSetValues,
} from "@/features/workouts/utils/activeWorkoutCache";
import {
  addDraftSet,
  toCompletedWorkoutDraft,
  workoutFormValuesFrom,
} from "@/features/workouts/utils/workoutDraft";

import type { TestDrizzle } from "../../helpers/expoDrizzle";

// The repository runs unchanged on node:sqlite with the real migrations.
jest.mock("@/db/client", () =>
  jest
    .requireActual<
      typeof import("../../helpers/expoDrizzle")
    >("../../helpers/expoDrizzle")
    .createTestDrizzle(),
);

const { db, executor, statementCount } = client as unknown as TestDrizzle;

const T = "2026-01-01T00:00:00.000Z";
const NOT_IN_WORKOUT = /not part of the workout in progress/;

beforeEach(() => {
  // Sessions cascade to their exercises and sets; exercises are restricted
  // while referenced, so they go last.
  executor.exec("DELETE FROM workout_sessions; DELETE FROM exercises;");
});

function seedExercise(id: string, name = id): void {
  db.insert(exercises)
    .values({ id, name, source: "custom", createdAt: T, updatedAt: T })
    .run();
}

function seedSession(
  id: string,
  status: "active" | "completed",
  completedAt: string | null = status === "completed" ? T : null,
): void {
  db.insert(workoutSessions)
    .values({
      id,
      name: id,
      startedAt: completedAt ?? T,
      completedAt,
      status,
      createdAt: T,
      updatedAt: T,
    })
    .run();
}

function seedSessionExercise(
  id: string,
  sessionId: string,
  exerciseId: string,
  orderIndex: number,
): void {
  db.insert(workoutSessionExercises)
    .values({
      id,
      workoutSessionId: sessionId,
      exerciseId,
      orderIndex,
      createdAt: T,
      updatedAt: T,
    })
    .run();
}

function seedSet(
  id: string,
  sessionExerciseId: string,
  orderIndex: number,
  values: Partial<typeof workoutSets.$inferInsert> = {},
): void {
  db.insert(workoutSets)
    .values({
      id,
      workoutSessionExerciseId: sessionExerciseId,
      orderIndex,
      reps: 5,
      weight: 100,
      isCompleted: true,
      setType: "normal",
      createdAt: T,
      updatedAt: T,
      ...values,
    })
    .run();
}

async function statementsDuring(
  action: () => Promise<unknown>,
): Promise<number> {
  const before = statementCount();
  await action();
  return statementCount() - before;
}

function shape(session: WorkoutSessionDetails | null) {
  return session?.exercises.map((exercise) => ({
    id: exercise.id,
    sets: exercise.sets.map((set) => set.id),
  }));
}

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
});

describe("live-workout writes", () => {
  beforeEach(() => {
    seedExercise("bench");
    seedExercise("squat");
    seedSession("live", "active");
    seedSessionExercise("live-1", "live", "bench", 0);
    seedSet("live-1-a", "live-1", 0, { isCompleted: false });
    seedSet("live-1-b", "live-1", 1, { isCompleted: false });
    seedSession("done", "completed");
    seedSessionExercise("done-1", "done", "bench", 0);
    seedSet("done-1-a", "done-1", 0);
  });

  function setRow(id: string) {
    return executor.all<{ reps: number; is_completed: number }>(
      "SELECT reps, is_completed FROM workout_sets WHERE id = ?",
      [id],
    )[0];
  }

  test("updateSet writes and returns the row in one statement", async () => {
    let row: Awaited<ReturnType<typeof updateSet>> | undefined;
    const statements = await statementsDuring(async () => {
      row = await updateSet("live", "live-1-a", { reps: 8, isCompleted: true });
    });

    expect(statements).toBe(1);
    expect(row).toMatchObject({
      id: "live-1-a",
      reps: 8,
      weight: 100,
      isCompleted: true,
    });
    expect(setRow("live-1-a")).toEqual({ reps: 8, is_completed: 1 });
  });

  test("writes into a finished workout, or under the wrong session, are refused", async () => {
    await expect(updateSet("done", "done-1-a", { reps: 1 })).rejects.toThrow(
      NOT_IN_WORKOUT,
    );
    await expect(updateSet("live", "done-1-a", { reps: 1 })).rejects.toThrow(
      NOT_IN_WORKOUT,
    );
    await expect(deleteSet("done", "done-1-a")).rejects.toThrow(NOT_IN_WORKOUT);
    await expect(
      addSetToWorkout({
        workoutSessionId: "done",
        workoutSessionExerciseId: "done-1",
      }),
    ).rejects.toThrow(NOT_IN_WORKOUT);
    await expect(
      addSetToWorkout({
        workoutSessionId: "live",
        workoutSessionExerciseId: "done-1",
      }),
    ).rejects.toThrow(NOT_IN_WORKOUT);
    await expect(
      addExerciseToWorkout({ workoutSessionId: "done", exerciseId: "squat" }),
    ).rejects.toThrow(NOT_IN_WORKOUT);
    await expect(removeExerciseFromWorkout("done", "done-1")).rejects.toThrow(
      NOT_IN_WORKOUT,
    );
    await expect(removeExerciseFromWorkout("live", "done-1")).rejects.toThrow(
      NOT_IN_WORKOUT,
    );
    await expect(renameWorkoutSession("done", "Renamed")).rejects.toThrow(
      NOT_IN_WORKOUT,
    );

    expect(setRow("done-1-a")).toEqual({ reps: 5, is_completed: 1 });
    expect(
      executor.all(
        "SELECT id FROM workout_session_exercises WHERE workout_session_id = 'done'",
      ),
    ).toHaveLength(1);
    expect(
      executor.all("SELECT name FROM workout_sessions WHERE id = 'done'"),
    ).toEqual([{ name: "done" }]);
  });

  test("deletes leave gaps; inserts go after the highest index", async () => {
    await deleteSet("live", "live-1-a");
    const added = await addSetToWorkout({
      workoutSessionId: "live",
      workoutSessionExerciseId: "live-1",
    });
    expect(added.orderIndex).toBe(2);

    seedSessionExercise("live-2", "live", "squat", 1);
    await removeExerciseFromWorkout("live", "live-1");
    const exercise = await addExerciseToWorkout({
      workoutSessionId: "live",
      exerciseId: "bench",
    });
    expect(exercise).toMatchObject({
      orderIndex: 2,
      sets: [],
      exercise: { id: "bench" },
    });

    // The removed exercise's sets went with it.
    expect(
      executor.all(
        "SELECT id FROM workout_sets WHERE workout_session_exercise_id = 'live-1'",
      ),
    ).toEqual([]);
    expect(shape(await getActiveWorkoutSession())).toEqual([
      { id: "live-2", sets: [] },
      { id: exercise.id, sets: [] },
    ]);
  });

  test("patching the cache with what each write returns matches a re-read", async () => {
    let cached = (await getActiveWorkoutSession()) as WorkoutSessionDetails;

    const exercise = await addExerciseToWorkout({
      workoutSessionId: "live",
      exerciseId: "squat",
    });
    cached = withExercise(cached, exercise);
    const set = await addSetToWorkout({
      workoutSessionId: "live",
      workoutSessionExerciseId: exercise.id,
      weight: 140,
    });
    cached = withSet(cached, set);
    cached = withSet(
      cached,
      await updateSet("live", set.id, { reps: 3, isCompleted: true }),
    );
    await deleteSet("live", "live-1-a");
    cached = withoutSet(cached, "live-1-a");
    const extra = await addSetToWorkout({
      workoutSessionId: "live",
      workoutSessionExerciseId: "live-1",
    });
    cached = withSet(cached, extra);
    cached = { ...cached, ...(await renameWorkoutSession("live", "  Push  ")) };

    expect(cached).toEqual(await getActiveWorkoutSession());

    await removeExerciseFromWorkout("live", "live-1");
    cached = withoutExercise(cached, "live-1");
    expect(cached).toEqual(await getActiveWorkoutSession());
  });

  test("undo puts a deleted set and a removed exercise back as they were", async () => {
    const before = (await getActiveWorkoutSession()) as WorkoutSessionDetails;
    const exercise = before.exercises[0];
    const [firstSet] = exercise.sets;

    await deleteSet("live", firstSet.id);
    let cached = withoutSet(before, firstSet.id);
    cached = withSet(cached, await restoreSet("live", firstSet));
    const afterSet = await getActiveWorkoutSession();
    expect(cached).toEqual(afterSet);
    expect(shape(afterSet)).toEqual(shape(before));

    await removeExerciseFromWorkout("live", exercise.id);
    cached = withoutExercise(cached, exercise.id);
    cached = withExercise(
      cached,
      await restoreWorkoutExercise("live", exercise),
    );
    const afterExercise = await getActiveWorkoutSession();
    expect(cached).toEqual(afterExercise);
    expect(afterExercise?.exercises[0]).toMatchObject({
      id: exercise.id,
      orderIndex: exercise.orderIndex,
      sets: exercise.sets.map((set) => ({
        id: set.id,
        orderIndex: set.orderIndex,
        reps: set.reps,
        weight: set.weight,
        isCompleted: set.isCompleted,
      })),
    });
  });

  test("undo is refused once the workout has ended", async () => {
    const done = (await getCompletedWorkoutsByDate("2025-12-31"))[0];
    const doneExercise = done.exercises[0];
    await expect(
      restoreSet("done", { ...doneExercise.sets[0], id: "new-set" }),
    ).rejects.toThrow(NOT_IN_WORKOUT);
    await expect(
      restoreWorkoutExercise("done", { ...doneExercise, id: "new-exercise" }),
    ).rejects.toThrow(NOT_IN_WORKOUT);
  });

  test("an optimistic patch matches what the write then stores", async () => {
    const cached = (await getActiveWorkoutSession()) as WorkoutSessionDetails;
    const values = { reps: 9, isCompleted: true, weight: undefined };
    const optimistic = withSetValues(cached, "live-1-a", values);
    await updateSet("live", "live-1-a", values);
    const reread = await getActiveWorkoutSession();
    const strip = (session: WorkoutSessionDetails | null) =>
      session?.exercises.map((exercise) =>
        exercise.sets.map(({ updatedAt: _updatedAt, ...set }) => set),
      );
    expect(strip(optimistic)).toEqual(strip(reread));
    // An empty patch changes nothing, not even the object.
    expect(withSetValues(cached, "live-1-a", {})).toBe(cached);
  });

  test("the history editor still saves a finished workout", async () => {
    const [done] = await getCompletedWorkoutsByDate("2025-12-31");
    expect(done.id).toBe("done");
    const draft = toCompletedWorkoutDraft(workoutFormValuesFrom(done));
    draft.exercises[0].sets[0].reps = 12;

    const saved = await saveCompletedWorkout("done", draft);

    expect(saved.exercises[0].sets[0].reps).toBe(12);
    expect(setRow("done-1-a")).toEqual({ reps: 12, is_completed: 1 });
  });

  test("a set added in the history editor is saved as a new row", async () => {
    const [done] = await getCompletedWorkoutsByDate("2025-12-31");
    const values = workoutFormValuesFrom(done);
    const blockId = values.exercises[0].id;
    const before = values.exercises[0].sets.map((set) => set.id);
    values.exercises = addDraftSet(values.exercises, blockId);
    const draftId = values.exercises[0].sets.at(-1)?.id;

    const saved = await saveCompletedWorkout(
      "done",
      toCompletedWorkoutDraft(values),
    );

    const savedIds = saved.exercises[0].sets.map((set) => set.id);
    expect(saved.exercises[0].id).toBe(blockId);
    expect(savedIds.slice(0, -1)).toEqual(before);
    expect(savedIds).toHaveLength(before.length + 1);
    expect(savedIds).not.toContain(draftId);
  });
});
