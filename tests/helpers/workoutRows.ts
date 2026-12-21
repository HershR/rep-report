import * as client from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import type { WorkoutSessionDetails } from "@/features/workouts/types";

import type { TestDrizzle } from "./expoDrizzle";

/*
 * Rows and checks shared by the workout repository tests. A test file that uses
 * them must mock `@/db/client` with `createTestDrizzle()` (see expoDrizzle.ts);
 * this module then reads and writes that same in-memory database.
 */

const { db, executor, statementCount } = client as unknown as TestDrizzle;

export { executor };

const T = "2026-01-01T00:00:00.000Z";

export function resetWorkoutTables(): void {
  // Sessions cascade to their exercises and sets; exercises are restricted
  // while referenced, so they go last.
  executor.exec("DELETE FROM workout_sessions; DELETE FROM exercises;");
}

export function seedExercise(id: string, name = id): void {
  db.insert(exercises)
    .values({ id, name, source: "custom", createdAt: T, updatedAt: T })
    .run();
}

export function seedSession(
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

export function seedSessionExercise(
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

export function seedSet(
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

export async function statementsDuring(
  action: () => Promise<unknown>,
): Promise<number> {
  const before = statementCount();
  await action();
  return statementCount() - before;
}

export function shape(session: WorkoutSessionDetails | null) {
  return session?.exercises.map((exercise) => ({
    id: exercise.id,
    sets: exercise.sets.map((set) => set.id),
  }));
}

/** A workout in progress ("live") and a finished one ("done"), both on bench. */
export function seedLiveAndDoneWorkouts(): void {
  seedExercise("bench");
  seedExercise("squat");
  seedSession("live", "active");
  seedSessionExercise("live-1", "live", "bench", 0);
  seedSet("live-1-a", "live-1", 0, { isCompleted: false });
  seedSet("live-1-b", "live-1", 1, { isCompleted: false });
  seedSession("done", "completed");
  seedSessionExercise("done-1", "done", "bench", 0);
  seedSet("done-1-a", "done-1", 0);
}

export function setRow(id: string) {
  return executor.all<{ reps: number; is_completed: number }>(
    "SELECT reps, is_completed FROM workout_sets WHERE id = ?",
    [id],
  )[0];
}
