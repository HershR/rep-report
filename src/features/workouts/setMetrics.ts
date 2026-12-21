import type { WorkoutSessionSet } from "@/features/workouts/types";

/**
 * The set rules every volume figure shares. Charts and records count only
 * completed working sets (warm-ups excluded, in SQL); the live workout footer
 * reads the same rules from here so its number agrees with them afterwards.
 */

type SetForWorkCheck = Pick<WorkoutSessionSet, "isCompleted" | "setType">;
type SetForVolume = SetForWorkCheck &
  Pick<WorkoutSessionSet, "reps" | "weight">;

/** A completed set that counts as work: not a warm-up. */
export function isWorkingSet(set: SetForWorkCheck): boolean {
  return set.isCompleted === 1 && set.setType !== "warmup";
}

/** Weight × reps in kg for a working set; 0 for anything else. */
export function setVolumeKg(set: SetForVolume): number {
  if (!isWorkingSet(set) || set.reps === null || set.weight === null) return 0;
  return set.reps * set.weight;
}

export type WorkoutSetSummary = {
  /** Sets ticked off, warm-ups included - this is progress, not work. */
  done: number;
  total: number;
  /** Canonical kg over working sets only. */
  volumeKg: number;
};

export function summarizeWorkoutSets(
  exercises: readonly { sets: readonly SetForVolume[] }[],
): WorkoutSetSummary {
  let done = 0;
  let total = 0;
  let volumeKg = 0;
  for (const exercise of exercises) {
    for (const set of exercise.sets) {
      total += 1;
      if (set.isCompleted === 1) done += 1;
      volumeKg += setVolumeKg(set);
    }
  }
  return { done, total, volumeKg };
}
