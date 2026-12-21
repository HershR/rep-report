/**
 * One finished workout: loading it, saving what the history editor changed,
 * and deleting it. The workout in progress is activeWorkoutRepository.ts.
 */
import { and, eq, inArray, ne } from "drizzle-orm";

import { db } from "@/db/client";
import { chunk, createUuid, nowUtc } from "@/db/utils";
import {
  type SetType,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import { hydrateWorkoutSession } from "@/features/workouts/repositories/hydrateSessions";
import type { WorkoutSessionDetails } from "@/features/workouts/types";

export async function getWorkoutSessionDetailsById(
  id: string,
): Promise<WorkoutSessionDetails | null> {
  return hydrateWorkoutSession(id);
}

/** An edited past workout, as the history editor hands it over. */
export type CompletedWorkoutDraft = {
  name: string;
  notes: string | null;
  startedAt: string;
  completedAt: string | null;
  /** In display order. */
  exercises: {
    /**
     * The existing row to keep. Any id the workout doesn't have (the editor's
     * draft ids for rows added in this edit) is saved as a new row.
     */
    id: string;
    exerciseId: string;
    notes: string | null;
    /** In display order; ids as for the exercise. */
    sets: {
      id: string;
      reps: number | null;
      weight: number | null;
      durationSeconds: number | null;
      distance: number | null;
      isCompleted: boolean;
      setType: SetType;
    }[];
  }[];
};

/**
 * Applies an edited past workout in one transaction: the session row, then its
 * exercises and sets replaced wholesale from the draft, in draft order.
 *
 * Replacing rather than diffing is safe because nothing references a
 * session-exercise or set id - personal records point at the session - and rows
 * that survive the edit keep their id and `createdAt`. Duration is derived here
 * from the edited times rather than trusted from the caller.
 */
export async function saveCompletedWorkout(
  sessionId: string,
  draft: CompletedWorkoutDraft,
): Promise<WorkoutSessionDetails> {
  const timestamp = nowUtc();

  const existingExercises = await db
    .select({
      id: workoutSessionExercises.id,
      createdAt: workoutSessionExercises.createdAt,
    })
    .from(workoutSessionExercises)
    .where(eq(workoutSessionExercises.workoutSessionId, sessionId));
  const existingSets =
    existingExercises.length > 0
      ? await db
          .select({ id: workoutSets.id, createdAt: workoutSets.createdAt })
          .from(workoutSets)
          .where(
            inArray(
              workoutSets.workoutSessionExerciseId,
              existingExercises.map((row) => row.id),
            ),
          )
      : [];
  // Only ids that already belong to this session are reused; anything else
  // (the editor's draft ids, a stray id from elsewhere) becomes a fresh row.
  const createdAtById = new Map(
    [...existingExercises, ...existingSets].map(
      (row) => [row.id, row.createdAt] as const,
    ),
  );
  const keepOrCreate = (id: string) =>
    createdAtById.has(id) ? id : createUuid();

  const exerciseRows: (typeof workoutSessionExercises.$inferInsert)[] = [];
  const setRows: (typeof workoutSets.$inferInsert)[] = [];
  for (const [exerciseIndex, exercise] of draft.exercises.entries()) {
    const exerciseRowId = keepOrCreate(exercise.id);
    exerciseRows.push({
      id: exerciseRowId,
      workoutSessionId: sessionId,
      exerciseId: exercise.exerciseId,
      orderIndex: exerciseIndex,
      notes: exercise.notes,
      createdAt: createdAtById.get(exerciseRowId) ?? timestamp,
      updatedAt: timestamp,
    });
    for (const [setIndex, set] of exercise.sets.entries()) {
      const setRowId = keepOrCreate(set.id);
      setRows.push({
        id: setRowId,
        workoutSessionExerciseId: exerciseRowId,
        orderIndex: setIndex,
        reps: set.reps,
        weight: set.weight,
        durationSeconds: set.durationSeconds,
        distance: set.distance,
        isCompleted: set.isCompleted,
        setType: set.setType,
        createdAt: createdAtById.get(setRowId) ?? timestamp,
        updatedAt: timestamp,
      });
    }
  }

  const durationSeconds = draft.completedAt
    ? Math.max(
        0,
        Math.floor(
          (Date.parse(draft.completedAt) - Date.parse(draft.startedAt)) / 1000,
        ),
      )
    : null;

  // Synchronous on expo-sqlite - see insertActiveSession in
  // activeWorkoutRepository.ts.
  db.transaction((tx) => {
    const session = tx
      .select({ status: workoutSessions.status })
      .from(workoutSessions)
      .where(eq(workoutSessions.id, sessionId))
      .get();
    if (!session || session.status !== "completed") {
      throw new Error("Can only edit completed workouts");
    }

    tx.update(workoutSessions)
      .set({
        name: draft.name.trim() || "Workout",
        notes: draft.notes,
        startedAt: draft.startedAt,
        completedAt: draft.completedAt,
        durationSeconds,
        updatedAt: timestamp,
      })
      .where(eq(workoutSessions.id, sessionId))
      .run();

    // Cascades to the sets.
    tx.delete(workoutSessionExercises)
      .where(eq(workoutSessionExercises.workoutSessionId, sessionId))
      .run();
    for (const batch of chunk(exerciseRows)) {
      tx.insert(workoutSessionExercises).values(batch).run();
    }
    for (const batch of chunk(setRows)) {
      tx.insert(workoutSets).values(batch).run();
    }
  });

  const hydrated = await hydrateWorkoutSession(sessionId);
  if (!hydrated) throw new Error("Failed to save workout");
  return hydrated;
}

/**
 * Deletes a finished workout from history. The workout in progress is ended
 * through `cancelWorkout`/`finishWorkout` instead, so this skips it.
 */
export async function deleteWorkoutSession(id: string): Promise<void> {
  await db
    .delete(workoutSessions)
    .where(
      and(eq(workoutSessions.id, id), ne(workoutSessions.status, "active")),
    );
}
