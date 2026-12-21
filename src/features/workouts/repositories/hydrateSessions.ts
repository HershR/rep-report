import { type SQL, asc, desc, eq, getTableColumns } from "drizzle-orm";

import { db } from "@/db/client";
import { groupBy } from "@/db/utils";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from "@/db/schema";
import { mapRowToExercise } from "@/features/exercises/repositories/exerciseRepository";
import type { WorkoutSessionDetails } from "@/features/workouts/types";

/**
 * Every session matching `where` (a condition on `workout_sessions`), newest
 * first, with its exercises and sets in order. Three queries however many
 * sessions match: the children are read through a join on the same condition
 * and grouped here, rather than a round of queries per session.
 */
export async function hydrateSessions(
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

export async function hydrateWorkoutSession(
  sessionId: string,
): Promise<WorkoutSessionDetails | null> {
  const [session] = await hydrateSessions(eq(workoutSessions.id, sessionId));
  return session ?? null;
}
