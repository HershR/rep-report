import {
  type SQL,
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  gte,
  inArray,
  isNotNull,
  lte,
  max,
  ne,
  sql,
} from "drizzle-orm";
import { differenceInCalendarDays, startOfWeek, subWeeks } from "date-fns";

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
import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
  WorkoutSetInput,
} from "@/features/workouts/types";
import {
  bucketDailyTotals,
  bucketDailyVolume,
  type WorkoutDailyTotal,
  type WorkoutVolumePoint,
} from "@/features/workouts/utils/dailyTotals";

export type { WorkoutDailyTotal, WorkoutVolumePoint };

/** A session row without its exercises, as a write to the session returns it. */
export type WorkoutSessionSummary = Omit<WorkoutSessionDetails, "exercises">;

/**
 * Every session matching `where` (a condition on `workout_sessions`), newest
 * first, with its exercises and sets in order. Three queries however many
 * sessions match: the children are read through a join on the same condition
 * and grouped here, rather than a round of queries per session.
 */
async function hydrateSessions(
  where: SQL | undefined,
): Promise<WorkoutSessionDetails[]> {
  const sessions = await db
    .select()
    .from(workoutSessions)
    .where(where)
    .orderBy(
      desc(workoutSessions.completedAt),
      desc(workoutSessions.startedAt),
    );
  if (sessions.length === 0) return [];

  const exerciseRows = await db
    .select({
      sessionExercise: getTableColumns(workoutSessionExercises),
      exercise: getTableColumns(exercises),
    })
    .from(workoutSessionExercises)
    .innerJoin(
      workoutSessions,
      eq(workoutSessions.id, workoutSessionExercises.workoutSessionId),
    )
    .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
    .where(where)
    .orderBy(asc(workoutSessionExercises.orderIndex));

  const setRows =
    exerciseRows.length > 0
      ? await db
          .select(getTableColumns(workoutSets))
          .from(workoutSets)
          .innerJoin(
            workoutSessionExercises,
            eq(
              workoutSessionExercises.id,
              workoutSets.workoutSessionExerciseId,
            ),
          )
          .innerJoin(
            workoutSessions,
            eq(workoutSessions.id, workoutSessionExercises.workoutSessionId),
          )
          .where(where)
          .orderBy(asc(workoutSets.orderIndex))
      : [];

  const exercisesBySession = groupBy(
    exerciseRows,
    (row) => row.sessionExercise.workoutSessionId,
  );
  const setsByExercise = groupBy(
    setRows,
    (row) => row.workoutSessionExerciseId,
  );

  return sessions.map((session) => ({
    ...session,
    exercises: (exercisesBySession.get(session.id) ?? []).map(
      ({ sessionExercise, exercise }) => ({
        ...sessionExercise,
        exercise: mapRowToExercise(exercise),
        sets: setsByExercise.get(sessionExercise.id) ?? [],
      }),
    ),
  }));
}

async function hydrateWorkoutSession(
  sessionId: string,
): Promise<WorkoutSessionDetails | null> {
  const [session] = await hydrateSessions(eq(workoutSessions.id, sessionId));
  return session ?? null;
}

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

export async function getCompletedWorkoutsByDate(
  date: string,
): Promise<WorkoutSessionDetails[]> {
  const startLocal = new Date(`${date}T00:00:00`);
  const endLocal = new Date(`${date}T23:59:59.999`);
  const startUtcIso = startLocal.toISOString();
  const endUtcIso = endLocal.toISOString();

  // ISO-UTC strings sort chronologically, so the range runs in SQL on the
  // `completed_at` index.
  return hydrateSessions(
    and(
      eq(workoutSessions.status, "completed"),
      gte(workoutSessions.completedAt, startUtcIso),
      lte(workoutSessions.completedAt, endUtcIso),
    ),
  );
}

/*
 * History aggregates are summed per session in SQL - one JOIN + GROUP BY -
 * rather than loading every completed session and passing all their ids back
 * in an ever-growing `IN (...)` list. Only the local-day bucketing runs in JS
 * (utils/dailyTotals.ts).
 */
const completedSession = and(
  eq(workoutSessions.status, "completed"),
  isNotNull(workoutSessions.completedAt),
);

/** Completed sessions and their exercises per local calendar day. */
export async function getCompletedWorkoutDailyTotals(): Promise<
  WorkoutDailyTotal[]
> {
  const sessions = await db
    .select({
      completedAt: workoutSessions.completedAt,
      exerciseCount: count(workoutSessionExercises.id),
    })
    .from(workoutSessions)
    .leftJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .where(completedSession)
    .groupBy(workoutSessions.id);
  return bucketDailyTotals(
    sessions.flatMap(({ completedAt, exerciseCount }) =>
      completedAt ? [{ completedAt, exerciseCount }] : [],
    ),
  );
}

export type WeeklyProgress = {
  /** Active seconds per weekday, Monday first - drives the week strip. */
  dailySeconds: number[];
  /** Completed workouts since Monday. */
  sessionCount: number;
  /** Completed workouts in the week before, for the week-over-week delta. */
  previousSessionCount: number;
  /** Total workout duration (seconds) since Monday. */
  activitySeconds: number;
};

/**
 * Totals for the Monday-start week (local time) containing `day` - pass the
 * day held in the query key, so the query and its answer always agree on which
 * week. `completedAt` is a UTC ISO instant, so comparing against the local
 * Monday-midnight instant as ISO text scopes to the week: ISO-UTC strings sort
 * chronologically.
 */
export async function getWeekProgress(day: Date): Promise<WeeklyProgress> {
  const weekStart = startOfWeek(day, { weekStartsOn: 1 });
  const weekStartIso = weekStart.toISOString();
  const previousWeekStartIso = subWeeks(weekStart, 1).toISOString();

  const sessionRows = await db
    .select({
      id: workoutSessions.id,
      completedAt: workoutSessions.completedAt,
      durationSeconds: workoutSessions.durationSeconds,
    })
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.status, "completed"),
        gte(workoutSessions.completedAt, previousWeekStartIso),
      ),
    );

  const sessions = sessionRows.filter(
    (session) => session.completedAt && session.completedAt >= weekStartIso,
  );
  const previousSessionCount = sessionRows.filter(
    (session) =>
      session.completedAt &&
      session.completedAt >= previousWeekStartIso &&
      session.completedAt < weekStartIso,
  ).length;
  const dailySeconds = [0, 0, 0, 0, 0, 0, 0];
  for (const session of sessions) {
    // Calendar days, not 24h blocks: in a week where the clocks go back,
    // Sunday is 25 hours long and a late-Sunday session would otherwise land
    // on a nonexistent eighth day and vanish from the strip.
    const dayIndex = differenceInCalendarDays(
      new Date(session.completedAt as string),
      weekStart,
    );
    if (dayIndex >= 0 && dayIndex < 7) {
      dailySeconds[dayIndex] += session.durationSeconds ?? 0;
    }
  }

  const activitySeconds = sessions.reduce(
    (total, session) => total + (session.durationSeconds ?? 0),
    0,
  );

  return {
    dailySeconds,
    sessionCount: sessions.length,
    previousSessionCount,
    activitySeconds,
  };
}

/**
 * Total training volume per local calendar day, oldest→newest, limited to
 * `opts.since` (ISO cutoff) in the query layer. Volume follows setMetrics.ts
 * (`setVolumeKg`): weight × reps over completed sets that aren't warm-ups and
 * have both values. A session with no such set has no volume.
 */
export async function getCompletedWorkoutVolumeTotals(opts?: {
  since?: string;
}): Promise<WorkoutVolumePoint[]> {
  const since = opts?.since;
  const sessions = await db
    .select({
      completedAt: workoutSessions.completedAt,
      volumeKg:
        sql<number>`sum(${workoutSets.weight} * ${workoutSets.reps})`.mapWith(
          Number,
        ),
    })
    .from(workoutSessions)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .innerJoin(
      workoutSets,
      and(
        eq(workoutSets.workoutSessionExerciseId, workoutSessionExercises.id),
        eq(workoutSets.isCompleted, true),
        ne(workoutSets.setType, "warmup"),
        isNotNull(workoutSets.weight),
        isNotNull(workoutSets.reps),
      ),
    )
    .where(
      since
        ? and(completedSession, gte(workoutSessions.completedAt, since))
        : completedSession,
    )
    .groupBy(workoutSessions.id);
  return bucketDailyVolume(
    sessions.flatMap(({ completedAt, volumeKg }) =>
      completedAt ? [{ completedAt, volumeKg }] : [],
    ),
  );
}

export async function getWorkoutSessionDetailsById(
  id: string,
): Promise<WorkoutSessionDetails | null> {
  return hydrateWorkoutSession(id);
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

  // Synchronous on expo-sqlite - see insertActiveSession.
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
