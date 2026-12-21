import {
  addExerciseToWorkout,
  addSetToWorkout,
  deleteSet,
  getActiveWorkoutSession,
  removeExerciseFromWorkout,
  renameWorkoutSession,
  restoreSet,
  restoreWorkoutExercise,
  updateSet,
} from "@/features/workouts/repositories/activeWorkoutRepository";
import { getCompletedWorkoutsByDate } from "@/features/workouts/repositories/workoutHistoryRepository";
import type { WorkoutSessionDetails } from "@/features/workouts/types";
import {
  withExercise,
  withoutExercise,
  withoutSet,
  withSet,
  withSetValues,
} from "@/features/workouts/utils/activeWorkoutCache";

import {
  executor,
  resetWorkoutTables,
  seedLiveAndDoneWorkouts,
  seedSessionExercise,
  setRow,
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

const NOT_IN_WORKOUT = /not part of the workout in progress/;

describe("live-workout writes", () => {
  beforeEach(seedLiveAndDoneWorkouts);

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
});
