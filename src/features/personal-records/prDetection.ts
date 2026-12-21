import { isDurationTracked } from "@/features/exercises/tracking";
import { detectSetPr, type PrSet } from "@/features/personal-records/prRules";
import { getExercisePersonalRecords } from "@/features/personal-records/repositories/personalRecordsRepository";
import type { SetPrResult } from "@/features/personal-records/types";
import type {
  WorkoutSessionDetails,
  WorkoutSessionExerciseWithDetails,
  WorkoutSessionSet,
} from "@/features/workouts/types";

/**
 * Determines whether a just-completed set is a new personal record for its
 * exercise — used to fire a live "New PR!" toast during an active workout.
 *
 * The rules live in `detectSetPr` (prRules.ts), shared with the Records
 * screen. This gathers its inputs: the records from finished workouts (via
 * `getExercisePersonalRecords`, which excludes the still-active session) and
 * this session's other completed working sets of the same exercise, in every
 * block of it. Returns `null` when there's nothing to celebrate so callers can
 * early-return.
 */
export async function checkSetPersonalRecord(
  session: WorkoutSessionDetails,
  setId: string,
): Promise<SetPrResult | null> {
  let targetExercise: WorkoutSessionExerciseWithDetails | undefined;
  let targetSet: WorkoutSessionSet | undefined;
  for (const exercise of session.exercises) {
    const found = exercise.sets.find((set) => set.id === setId);
    if (found) {
      targetExercise = exercise;
      targetSet = found;
      break;
    }
  }
  if (!targetExercise || !targetSet) return null;

  // Records are computed from working sets only; a warmup that out-reps them
  // would otherwise fire a toast the Records screen then contradicts.
  if (targetSet.setType === "warmup") return null;

  if (isDurationTracked(targetExercise.exercise.trackingType)) return null;

  const sessionSets: PrSet[] = [];
  for (const exercise of session.exercises) {
    if (exercise.exerciseId !== targetExercise.exerciseId) continue;
    for (const set of exercise.sets) {
      if (set.id === setId) continue;
      if (set.isCompleted !== 1) continue;
      if (set.setType === "warmup") continue;
      sessionSets.push({ weight: set.weight, reps: set.reps });
    }
  }

  // Best from prior *completed* sessions (never includes the active session).
  const history = await getExercisePersonalRecords(targetExercise.exerciseId);
  const flags = detectSetPr({
    target: { weight: targetSet.weight, reps: targetSet.reps },
    sessionSets,
    history,
  });
  if (!flags) return null;

  return {
    exerciseName: targetExercise.exercise.name,
    ...flags,
    weightKg: targetSet.weight,
    reps: targetSet.reps,
  };
}
