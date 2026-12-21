import { format } from "date-fns";

import { summarizeWorkoutSets } from "@/features/workouts/setMetrics";

/*
 * The short text summaries the workout screens show: the live workout's
 * "clean up before finishing" check, a history row's line and a finished
 * workout's date and length. Pure, so they're tested without the screens.
 */

/** Exercises with the set fields the totals read. */
type ExercisesForSummary = Parameters<typeof summarizeWorkoutSets>[0];

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export type FinishCleanup = {
  /** Sets not ticked off; finishing can discard them. */
  incompleteSetCount: number;
  /** Exercises with no sets at all. */
  emptyExerciseCount: number;
  /** Whether there is anything to offer to clean up before finishing. */
  needsCleanup: boolean;
  /** "This workout has 2 unmarked sets and 1 empty exercise." */
  summary: string;
};

/** What finishing a live workout would leave behind unlogged. */
export function finishCleanup(exercises: ExercisesForSummary): FinishCleanup {
  const totals = summarizeWorkoutSets(exercises);
  const incompleteSetCount = totals.total - totals.done;
  const emptyExerciseCount = exercises.filter(
    (exercise) => exercise.sets.length === 0,
  ).length;
  const parts: string[] = [];
  if (incompleteSetCount > 0)
    parts.push(plural(incompleteSetCount, "unmarked set"));
  if (emptyExerciseCount > 0)
    parts.push(plural(emptyExerciseCount, "empty exercise"));
  return {
    incompleteSetCount,
    emptyExerciseCount,
    needsCleanup: incompleteSetCount > 0 || emptyExerciseCount > 0,
    summary: `This workout has ${parts.join(" and ")}.`,
  };
}

/** "45 MIN", "1H", "1H 5M". Durations were rendering as raw seconds ("3120s"). */
export function formatWorkoutMinutes(seconds: number | null): string {
  const mins = Math.round((seconds ?? 0) / 60);
  if (mins < 60) return `${mins} MIN`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest === 0 ? `${hours}H` : `${hours}H ${rest}M`;
}

/** A history row's line: "3 EX · 12 SETS · 45 MIN". */
export function workoutHistoryLine(workout: {
  exercises: readonly { sets: readonly unknown[] }[];
  durationSeconds: number | null;
}): string {
  const setCount = workout.exercises.reduce(
    (total, exercise) => total + exercise.sets.length,
    0,
  );
  return `${workout.exercises.length} EX · ${setCount} SETS · ${formatWorkoutMinutes(workout.durationSeconds)}`;
}

/** A finished workout's header line: "Mar 4, 2026 · 52 min" (uppercased at the call site). */
export function completedWorkoutSummary(
  completedAt: string | null,
  durationSeconds: number,
): string {
  const endDate = completedAt ? new Date(completedAt) : null;
  return `${endDate ? format(endDate, "PP") : "No date"} · ${Math.round(durationSeconds / 60)} min`;
}
