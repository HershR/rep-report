/**
 * The workout in progress: starting or repeating one, every edit made while it
 * runs, and finishing or discarding it. Writes only touch a session while it
 * is still `active`. Finished workouts are workoutHistoryRepository.ts (lists
 * and stats) and completedWorkoutRepository.ts (editing or deleting one).
 */
import { type SQL, and, asc, eq, exists, inArray, max } from "drizzle-orm";

import { db } from "@/db/client";
import { chunk, createUuid, groupBy, nowUtc } from "@/db/utils";
import {
  type SetType,
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  type WorkoutSession,
} from "@/db/schema";
import { mapRowToExercise } from "@/features/exercises/repositories/exerciseRepository";
import { getTemplateExercises } from "@/features/templates/repositories/templateRepository";
import { hydrateSessions } from "@/features/workouts/repositories/hydrateSessions";
import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
  WorkoutSetInput,
} from "@/features/workouts/types";

/** A session row without its exercises, as a write to the session returns it. */
export type WorkoutSessionSummary = Omit<WorkoutSessionDetails, "exercises">;

/**
 * The next order index among `rows`, read inside the caller's transaction so
 * two adds can never both see the same maximum and insert the same index.
 */
function nextOrderIndex(row: { maxIndex: number | null } | undefined): number {
  return (row?.maxIndex ?? -1) + 1;
}

/** The exercises and sets a new session starts with, already in order. */
type SessionSeed = {
  exerciseId: string;
  orderIndex: number;
  notes: string | null;
  sets: {
    orderIndex: number;
    reps: number | null;
    weight: number | null;
    durationSeconds: number | null;
    distance: number | null;
    setType: SetType;
  }[];
}[];

async function loadTemplateSeed(templateId: string): Promise<SessionSeed> {
  const templateExercises = await getTemplateExercises(templateId);
  return templateExercises.map((row) => ({
    exerciseId: row.exerciseId,
    orderIndex: row.orderIndex,
    notes: row.notes,
    sets: row.sets.map((set) => ({
      orderIndex: set.orderIndex,
      reps: set.targetReps,
      weight: set.targetWeight,
      durationSeconds: set.targetDurationSeconds,
      distance: set.targetDistance,
      setType: set.setType,
    })),
  }));
}

async function loadSessionSeed(sessionId: string): Promise<SessionSeed> {
  const exerciseRows = await db
    .select()
    .from(workoutSessionExercises)
    .where(eq(workoutSessionExercises.workoutSessionId, sessionId))
    .orderBy(asc(workoutSessionExercises.orderIndex));
  if (exerciseRows.length === 0) return [];

  const setRows = await db
    .select()
    .from(workoutSets)
    .where(
      inArray(
        workoutSets.workoutSessionExerciseId,
        exerciseRows.map((row) => row.id),
      ),
    )
    .orderBy(asc(workoutSets.orderIndex));
  const setsByExercise = groupBy(
    setRows,
    (row) => row.workoutSessionExerciseId,
  );

  return exerciseRows.map((row) => ({
    exerciseId: row.exerciseId,
    orderIndex: row.orderIndex,
    notes: row.notes,
    sets: (setsByExercise.get(row.id) ?? []).map((set) => ({
      orderIndex: set.orderIndex,
      reps: set.reps,
      weight: set.weight,
      durationSeconds: set.durationSeconds,
      distance: set.distance,
      setType: set.setType,
    })),
  }));
}

/**
 * Creates the in-progress session and everything it starts with, in one
 * transaction - so a crash or a throw can never leave a half-copied template
 * behind as the live workout. Does nothing if a session is already in progress.
 *
 * `db.transaction` on expo-sqlite is SYNCHRONOUS: it commits the moment this
 * callback returns, and an async callback would commit before its statements
 * ran, with no error. So everything inside is `.get()`/`.run()`, nothing
 * awaits, and callers do their async reads first and hand in plain rows.
 */
function insertActiveSession(input: {
  name: string;
  templateId: string | null;
  notes: string | null;
  seed: SessionSeed;
}): void {
  const sessionId = createUuid();
  const timestamp = nowUtc();

  const exerciseRows: (typeof workoutSessionExercises.$inferInsert)[] = [];
  const setRows: (typeof workoutSets.$inferInsert)[] = [];
  for (const exercise of input.seed) {
    const sessionExerciseId = createUuid();
    exerciseRows.push({
      id: sessionExerciseId,
      workoutSessionId: sessionId,
      exerciseId: exercise.exerciseId,
      orderIndex: exercise.orderIndex,
      notes: exercise.notes,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    for (const set of exercise.sets) {
      setRows.push({
        id: createUuid(),
        workoutSessionExerciseId: sessionExerciseId,
        ...set,
        isCompleted: false,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }
  }

  db.transaction((tx) => {
    // Re-checked inside the transaction; the partial unique index on `status`
    // is the backstop if anything slips between this and the insert.
    const existing = tx
      .select({ id: workoutSessions.id })
      .from(workoutSessions)
      .where(eq(workoutSessions.status, "active"))
      .get();
    if (existing) return;

    tx.insert(workoutSessions)
      .values({
        id: sessionId,
        templateId: input.templateId,
        name: input.name,
        startedAt: timestamp,
        completedAt: null,
        durationSeconds: null,
        notes: input.notes,
        status: "active",
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .run();
    for (const batch of chunk(exerciseRows)) {
      tx.insert(workoutSessionExercises).values(batch).run();
    }
    for (const batch of chunk(setRows)) {
      tx.insert(workoutSets).values(batch).run();
    }
  });
}

async function requireActiveSession(): Promise<WorkoutSessionDetails> {
  const session = await getActiveWorkoutSession();
  if (!session) throw new Error("Failed to start workout");
  return session;
}

async function getWorkoutSessionById(
  id: string,
): Promise<WorkoutSession | null> {
  const [row] = await db
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.id, id))
    .limit(1);
  return row ?? null;
}

export async function getActiveWorkoutSession(): Promise<WorkoutSessionDetails | null> {
  // The partial unique index on `status` allows at most one.
  const [active] = await hydrateSessions(eq(workoutSessions.status, "active"));
  return active ?? null;
}

/**
 * Starts the workout - or, if one is already in progress, returns that one
 * instead. Only one workout can be in progress, so "start" when one exists can
 * only sensibly mean "take me to it"; doing that here means no caller, however
 * stale its cache, can create a second.
 */
export async function startWorkout(input?: {
  name?: string;
  templateId?: string | null;
  notes?: string | null;
}): Promise<WorkoutSessionDetails> {
  const existing = await getActiveWorkoutSession();
  if (existing) return existing;

  const templateId = input?.templateId ?? null;
  insertActiveSession({
    name: input?.name?.trim() || "Workout",
    templateId,
    notes: input?.notes ?? null,
    seed: templateId ? await loadTemplateSeed(templateId) : [],
  });
  return requireActiveSession();
}

/** Starts a new workout pre-filled from a completed one. Same rule as `startWorkout`. */
export async function repeatWorkout(
  sourceSessionId: string,
): Promise<WorkoutSessionDetails> {
  const existing = await getActiveWorkoutSession();
  if (existing) return existing;

  const source = await getWorkoutSessionById(sourceSessionId);
  if (!source || source.status !== "completed") {
    throw new Error("Can only repeat a completed workout");
  }

  insertActiveSession({
    name: source.name,
    templateId: source.templateId,
    notes: null,
    seed: await loadSessionSeed(sourceSessionId),
  });
  return requireActiveSession();
}

export type FinishWorkoutOutcome = "completed" | "discarded";

/**
 * Ends the workout in progress, in one transaction.
 *
 * With `discardUnlogged`, sets never ticked off are dropped first, then any
 * exercise left with no sets; if that leaves nothing, the session itself is
 * deleted and the outcome is "discarded" rather than saving an empty workout.
 * Without it, everything is kept as-is.
 *
 * Duration is measured from this session's own `startedAt`.
 */
export async function finishWorkout(
  sessionId: string,
  options: { discardUnlogged: boolean },
): Promise<FinishWorkoutOutcome> {
  const completedAt = nowUtc();

  return db.transaction((tx) => {
    const session = tx
      .select({ startedAt: workoutSessions.startedAt })
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.id, sessionId),
          eq(workoutSessions.status, "active"),
        ),
      )
      .get();
    if (!session) throw new Error("No workout in progress with that id");

    if (options.discardUnlogged) {
      const exerciseIds = tx
        .select({ id: workoutSessionExercises.id })
        .from(workoutSessionExercises)
        .where(eq(workoutSessionExercises.workoutSessionId, sessionId))
        .all()
        .map((row) => row.id);

      if (exerciseIds.length > 0) {
        tx.delete(workoutSets)
          .where(
            and(
              inArray(workoutSets.workoutSessionExerciseId, exerciseIds),
              eq(workoutSets.isCompleted, false),
            ),
          )
          .run();
      }

      const idsWithSets = new Set(
        exerciseIds.length > 0
          ? tx
              .select({ id: workoutSets.workoutSessionExerciseId })
              .from(workoutSets)
              .where(inArray(workoutSets.workoutSessionExerciseId, exerciseIds))
              .all()
              .map((row) => row.id)
          : [],
      );
      const emptyIds = exerciseIds.filter((id) => !idsWithSets.has(id));
      if (emptyIds.length > 0) {
        tx.delete(workoutSessionExercises)
          .where(inArray(workoutSessionExercises.id, emptyIds))
          .run();
      }

      if (emptyIds.length === exerciseIds.length) {
        tx.delete(workoutSessions)
          .where(eq(workoutSessions.id, sessionId))
          .run();
        return "discarded";
      }
    }

    tx.update(workoutSessions)
      .set({
        status: "completed",
        completedAt,
        durationSeconds: Math.max(
          0,
          Math.floor(
            (Date.parse(completedAt) - Date.parse(session.startedAt)) / 1000,
          ),
        ),
        updatedAt: completedAt,
      })
      .where(eq(workoutSessions.id, sessionId))
      .run();
    return "completed";
  });
}

/*
 * Live-workout writes. Each names the session it was made from and only
 * touches rows of that session while it is still in progress, so a stale
 * screen can't write into a workout that has since been finished or discarded.
 * A write that matches nothing throws `notInActiveWorkout`: callers fire and
 * forget, and the global mutation toast is what tells the user it didn't save
 * (failing silently would leave the screen showing a change that never landed).
 *
 * Each returns the row it wrote (`RETURNING`) rather than the whole re-read
 * session; useActiveWorkout patches its cache from it.
 *
 * Order indexes can have gaps after a delete: every read orders by them and
 * every insert takes MAX + 1, so nothing is renumbered.
 */

function notInActiveWorkout(what: string): Error {
  return new Error(`${what} is not part of the workout in progress`);
}

/** True while `sessionId` is the workout in progress. */
function sessionIsActive(sessionId: string): SQL {
  return exists(
    db
      .select({ id: workoutSessions.id })
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.id, sessionId),
          eq(workoutSessions.status, "active"),
        ),
      ),
  );
}

/** The ids of `sessionId`'s exercises, while it is the workout in progress. */
function activeSessionExerciseIds(sessionId: string) {
  return db
    .select({ id: workoutSessionExercises.id })
    .from(workoutSessionExercises)
    .innerJoin(
      workoutSessions,
      eq(workoutSessions.id, workoutSessionExercises.workoutSessionId),
    )
    .where(
      and(
        eq(workoutSessionExercises.workoutSessionId, sessionId),
        eq(workoutSessions.status, "active"),
      ),
    );
}

export async function renameWorkoutSession(
  id: string,
  name: string,
): Promise<WorkoutSessionSummary> {
  const [row] = await db
    .update(workoutSessions)
    .set({ name: name.trim() || "Workout", updatedAt: nowUtc() })
    .where(
      and(eq(workoutSessions.id, id), eq(workoutSessions.status, "active")),
    )
    .returning();
  if (!row) throw notInActiveWorkout("That workout");
  return row;
}

/**
 * Discards the workout in progress. One statement, so it is atomic, and the
 * schema's cascades take the exercises and sets with it. Scoped to `active`, so
 * it can never delete finished history; on anything else it is a no-op.
 */
export async function cancelWorkout(sessionId: string): Promise<void> {
  await db
    .delete(workoutSessions)
    .where(
      and(
        eq(workoutSessions.id, sessionId),
        eq(workoutSessions.status, "active"),
      ),
    );
}

export async function addExerciseToWorkout(input: {
  workoutSessionId: string;
  exerciseId: string;
  notes?: string | null;
}): Promise<WorkoutSessionExerciseWithDetails> {
  const [exerciseRow] = await db
    .select()
    .from(exercises)
    .where(eq(exercises.id, input.exerciseId))
    .limit(1);
  if (!exerciseRow) throw new Error("Exercise not found");

  const timestamp = nowUtc();
  // Synchronous on expo-sqlite - see insertActiveSession. Reading the next
  // index and inserting in one transaction keeps concurrent adds distinct.
  const row = db.transaction((tx) => {
    // One row - the session's highest index - only while it's in progress.
    const target = tx
      .select({ maxIndex: max(workoutSessionExercises.orderIndex) })
      .from(workoutSessions)
      .leftJoin(
        workoutSessionExercises,
        eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
      )
      .where(
        and(
          eq(workoutSessions.id, input.workoutSessionId),
          eq(workoutSessions.status, "active"),
        ),
      )
      .groupBy(workoutSessions.id)
      .get();
    if (!target) throw notInActiveWorkout("That workout");

    return tx
      .insert(workoutSessionExercises)
      .values({
        id: createUuid(),
        workoutSessionId: input.workoutSessionId,
        exerciseId: input.exerciseId,
        orderIndex: nextOrderIndex(target),
        notes: input.notes ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get();
  });

  return { ...row, exercise: mapRowToExercise(exerciseRow), sets: [] };
}

/** Removes an exercise from the workout in progress; its sets cascade with it. */
export async function removeExerciseFromWorkout(
  workoutSessionId: string,
  workoutSessionExerciseId: string,
): Promise<void> {
  const [removed] = await db
    .delete(workoutSessionExercises)
    .where(
      and(
        eq(workoutSessionExercises.id, workoutSessionExerciseId),
        eq(workoutSessionExercises.workoutSessionId, workoutSessionId),
        sessionIsActive(workoutSessionId),
      ),
    )
    .returning({ id: workoutSessionExercises.id });
  if (!removed) throw notInActiveWorkout("That exercise");
}

export async function addSetToWorkout(
  input: {
    workoutSessionId: string;
    workoutSessionExerciseId: string;
  } & WorkoutSetInput,
): Promise<WorkoutSessionSet> {
  const timestamp = nowUtc();

  // Synchronous on expo-sqlite - see insertActiveSession.
  return db.transaction((tx) => {
    // One row - the exercise's highest set index - only while the exercise
    // belongs to the named session and that session is in progress.
    const target = tx
      .select({ maxIndex: max(workoutSets.orderIndex) })
      .from(workoutSessionExercises)
      .innerJoin(
        workoutSessions,
        eq(workoutSessions.id, workoutSessionExercises.workoutSessionId),
      )
      .leftJoin(
        workoutSets,
        eq(workoutSets.workoutSessionExerciseId, workoutSessionExercises.id),
      )
      .where(
        and(
          eq(workoutSessionExercises.id, input.workoutSessionExerciseId),
          eq(workoutSessionExercises.workoutSessionId, input.workoutSessionId),
          eq(workoutSessions.status, "active"),
        ),
      )
      .groupBy(workoutSessionExercises.id)
      .get();
    if (!target) throw notInActiveWorkout("That exercise");

    return tx
      .insert(workoutSets)
      .values({
        id: createUuid(),
        workoutSessionExerciseId: input.workoutSessionExerciseId,
        orderIndex: nextOrderIndex(target),
        reps: input.reps ?? null,
        weight: input.weight ?? null,
        durationSeconds: input.durationSeconds ?? null,
        distance: input.distance ?? null,
        isCompleted: input.isCompleted ?? false,
        setType: input.setType ?? "normal",
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .returning()
      .get();
  });
}

/** Writes the given fields of a set in the workout in progress; `undefined` leaves one alone. */
export async function updateSet(
  workoutSessionId: string,
  setId: string,
  input: WorkoutSetInput,
): Promise<WorkoutSessionSet> {
  const [row] = await db
    .update(workoutSets)
    .set({
      ...(input.reps !== undefined ? { reps: input.reps } : {}),
      ...(input.weight !== undefined ? { weight: input.weight } : {}),
      ...(input.durationSeconds !== undefined
        ? { durationSeconds: input.durationSeconds }
        : {}),
      ...(input.distance !== undefined ? { distance: input.distance } : {}),
      ...(input.isCompleted !== undefined
        ? { isCompleted: input.isCompleted }
        : {}),
      ...(input.setType !== undefined ? { setType: input.setType } : {}),
      updatedAt: nowUtc(),
    })
    .where(
      and(
        eq(workoutSets.id, setId),
        inArray(
          workoutSets.workoutSessionExerciseId,
          activeSessionExerciseIds(workoutSessionId),
        ),
      ),
    )
    .returning();
  if (!row) throw notInActiveWorkout("That set");
  return row;
}

export async function deleteSet(
  workoutSessionId: string,
  setId: string,
): Promise<void> {
  const [removed] = await db
    .delete(workoutSets)
    .where(
      and(
        eq(workoutSets.id, setId),
        inArray(
          workoutSets.workoutSessionExerciseId,
          activeSessionExerciseIds(workoutSessionId),
        ),
      ),
    )
    .returning({ id: workoutSets.id });
  if (!removed) throw notInActiveWorkout("That set");
}

function setRowValues(set: WorkoutSessionSet, updatedAt: string) {
  return {
    id: set.id,
    workoutSessionExerciseId: set.workoutSessionExerciseId,
    orderIndex: set.orderIndex,
    reps: set.reps,
    weight: set.weight,
    durationSeconds: set.durationSeconds,
    distance: set.distance,
    isCompleted: set.isCompleted,
    setType: set.setType,
    createdAt: set.createdAt,
    updatedAt,
  };
}

/**
 * Undoes `deleteSet`: puts the set back as it was - same id, place and values
 * - if its exercise is still in the workout in progress.
 */
export async function restoreSet(
  workoutSessionId: string,
  set: WorkoutSessionSet,
): Promise<WorkoutSessionSet> {
  const timestamp = nowUtc();
  // Synchronous on expo-sqlite - see insertActiveSession.
  return db.transaction((tx) => {
    const target = tx
      .select({ id: workoutSessionExercises.id })
      .from(workoutSessionExercises)
      .innerJoin(
        workoutSessions,
        eq(workoutSessions.id, workoutSessionExercises.workoutSessionId),
      )
      .where(
        and(
          eq(workoutSessionExercises.id, set.workoutSessionExerciseId),
          eq(workoutSessionExercises.workoutSessionId, workoutSessionId),
          eq(workoutSessions.status, "active"),
        ),
      )
      .get();
    if (!target) throw notInActiveWorkout("That exercise");
    return tx
      .insert(workoutSets)
      .values(setRowValues(set, timestamp))
      .returning()
      .get();
  });
}

/**
 * Undoes `removeExerciseFromWorkout`: puts the exercise back with its sets,
 * same ids, place and values, if the workout is still in progress.
 */
export async function restoreWorkoutExercise(
  workoutSessionId: string,
  removed: WorkoutSessionExerciseWithDetails,
): Promise<WorkoutSessionExerciseWithDetails> {
  const timestamp = nowUtc();
  // Synchronous on expo-sqlite - see insertActiveSession.
  return db.transaction((tx) => {
    const session = tx
      .select({ id: workoutSessions.id })
      .from(workoutSessions)
      .where(
        and(
          eq(workoutSessions.id, workoutSessionId),
          eq(workoutSessions.status, "active"),
        ),
      )
      .get();
    if (!session) throw notInActiveWorkout("That workout");

    const row = tx
      .insert(workoutSessionExercises)
      .values({
        id: removed.id,
        workoutSessionId,
        exerciseId: removed.exerciseId,
        orderIndex: removed.orderIndex,
        notes: removed.notes,
        createdAt: removed.createdAt,
        updatedAt: timestamp,
      })
      .returning()
      .get();
    const sets =
      removed.sets.length > 0
        ? tx
            .insert(workoutSets)
            .values(removed.sets.map((set) => setRowValues(set, timestamp)))
            .returning()
            .all()
            .sort((a, b) => a.orderIndex - b.orderIndex)
        : [];
    return { ...row, exercise: removed.exercise, sets };
  });
}
