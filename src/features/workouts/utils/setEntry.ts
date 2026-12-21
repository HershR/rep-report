import type { WeightUnit } from "@/db/schema";
import type { WorkoutSessionExerciseWithDetails } from "@/features/workouts/types";
import { parseDecimal, resolveWeightText, weightToText } from "@/lib/units";

/**
 * The keypad sheet's model, shared by the live workout and the history
 * editor. Pure, so the commit rules are tested without the sheet.
 */

export type SetEntryField = "reps" | "weight";

/**
 * "log" is for a set not yet done: it can be logged (ticked, which starts rest
 * and checks for a PR during a live workout) or just saved. "edit" is for a
 * set already logged: it only ever saves values, so fixing a typo neither
 * restarts the rest nor re-fires a PR.
 */
export type SetEntryMode = "log" | "edit";

/** How the sheet was committed. "save" writes values only, never ticks. */
export type SetEntryAction = "log" | "save";

export type SetEntryText = { reps: string; weight: string };

export type SetEntryTarget = {
  setId: string;
  exerciseName: string;
  setNumber: number;
  setCount: number;
  field: SetEntryField;
  mode: SetEntryMode;
  reps: string;
  weight: string;
  /**
   * The stored kg behind `weight`. Committing text that still reads as this
   * value keeps it exactly, rather than re-deriving it from rounded text.
   */
  weightKg: number | null;
  /** The set before this one in the same exercise, if there is one. */
  previous: { reps: string; weight: string; weightKg: number | null } | null;
};

function repsToText(reps: number | null): string {
  return reps === null ? "" : String(reps);
}

export function buildSetEntryTarget(
  exercises: readonly WorkoutSessionExerciseWithDetails[],
  setId: string,
  field: SetEntryField,
  weightUnit: WeightUnit,
): SetEntryTarget | null {
  for (const exercise of exercises) {
    const index = exercise.sets.findIndex((item) => item.id === setId);
    if (index < 0) continue;
    const workoutSet = exercise.sets[index];
    const prior = index > 0 ? exercise.sets[index - 1] : null;
    return {
      setId,
      exerciseName: exercise.exercise.name,
      setNumber: index + 1,
      setCount: exercise.sets.length,
      field,
      mode: workoutSet.isCompleted === 1 ? "edit" : "log",
      reps: repsToText(workoutSet.reps),
      weight: weightToText(workoutSet.weight, weightUnit),
      weightKg: workoutSet.weight,
      previous: prior
        ? {
            reps: repsToText(prior.reps),
            weight: weightToText(prior.weight, weightUnit),
            weightKg: prior.weight,
          }
        : null,
    };
  }
  return null;
}

/** Whole reps; empty (or unreadable) is null, never 0. */
export function parseRepsText(text: string): number | null {
  const parsed = parseDecimal(text);
  return parsed === null ? null : Math.round(parsed);
}

/**
 * Canonical values for what the sheet holds. Weight that still reads as the
 * stored value - untouched, or copied from the previous set - keeps that kg
 * exactly; re-parsing rounded display text would drift it.
 */
export function resolveSetEntry(
  text: SetEntryText,
  target: SetEntryTarget,
  weightUnit: WeightUnit,
): { reps: number | null; weight: number | null } {
  return {
    reps: parseRepsText(text.reps),
    weight: resolveWeightText(text.weight, weightUnit, [
      target.weightKg,
      target.previous?.weightKg ?? null,
    ]),
  };
}

/** The log button's label; rest is only mentioned when a rest will start. */
export function logSetLabel(startsRest: boolean): string {
  return startsRest ? "Log set · start rest" : "Log set";
}
