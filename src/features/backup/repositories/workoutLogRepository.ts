import { asc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  type SetType,
} from "@/db/schema";

/** One logged set with the workout and exercise it belongs to. Canonical units. */
export type WorkoutLogEntry = {
  workoutId: string;
  workoutName: string;
  startedAt: string;
  completedAt: string | null;
  workoutDurationSeconds: number | null;
  workoutNotes: string | null;
  sessionExerciseId: string;
  exerciseName: string;
  exerciseNotes: string | null;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  distanceKm: number | null;
  setDurationSeconds: number | null;
  isCompleted: boolean;
};

/**
 * Every set from every finished workout, oldest workout first, then in the
 * order the exercises and sets appear in that workout. The workout in progress
 * and cancelled workouts are left out.
 */
export async function getWorkoutLogEntries(): Promise<WorkoutLogEntry[]> {
  const rows = await db
    .select({
      workoutId: workoutSessions.id,
      workoutName: workoutSessions.name,
      startedAt: workoutSessions.startedAt,
      completedAt: workoutSessions.completedAt,
      workoutDurationSeconds: workoutSessions.durationSeconds,
      workoutNotes: workoutSessions.notes,
      sessionExerciseId: workoutSessionExercises.id,
      exerciseName: exercises.name,
      exerciseNotes: workoutSessionExercises.notes,
      setType: workoutSets.setType,
      weightKg: workoutSets.weight,
      reps: workoutSets.reps,
      distanceKm: workoutSets.distance,
      setDurationSeconds: workoutSets.durationSeconds,
      isCompleted: workoutSets.isCompleted,
    })
    .from(workoutSets)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSets.workoutSessionExerciseId, workoutSessionExercises.id),
    )
    .innerJoin(
      workoutSessions,
      eq(workoutSessionExercises.workoutSessionId, workoutSessions.id),
    )
    .innerJoin(exercises, eq(workoutSessionExercises.exerciseId, exercises.id))
    .where(eq(workoutSessions.status, "completed"))
    // Ids break ties so two workouts started in the same second never interleave.
    .orderBy(
      asc(workoutSessions.startedAt),
      asc(workoutSessions.id),
      asc(workoutSessionExercises.orderIndex),
      asc(workoutSessionExercises.id),
      asc(workoutSets.orderIndex),
      asc(workoutSets.id),
    );

  return rows.map((row) => ({ ...row, isCompleted: row.isCompleted }));
}
