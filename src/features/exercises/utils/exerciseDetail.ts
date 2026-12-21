import type {
  ExerciseDetail,
  RemoteExercise,
} from "@/features/exercises/types";
import type {
  ExercisePersonalRecords,
  PersonalRecordEntry,
} from "@/features/personal-records/types";

/**
 * The WGER exercise saving needs, or null for a custom exercise (nothing to
 * save: it is already a local row).
 */
export function toRemoteExercise(
  exercise: ExerciseDetail,
): RemoteExercise | null {
  if (exercise.wgerExerciseId === null) return null;
  return {
    wgerExerciseId: exercise.wgerExerciseId,
    name: exercise.name,
    description: exercise.description,
    category: exercise.category,
    equipment: exercise.equipment,
    primaryMuscles: exercise.primaryMuscles,
    secondaryMuscles: exercise.secondaryMuscles,
    imageUrl: exercise.imageUrl,
    trackingType: exercise.trackingType,
  };
}

/** The local row id, when the exercise has one; history, records and charts hang off it. */
export function localExerciseIdOf(
  exercise: ExerciseDetail | null | undefined,
): string | null {
  return exercise?.kind === "local" ? exercise.id : null;
}

/**
 * Whether the exercise is saved. The favorite-ids query flips at once on a
 * tap while the detail query only catches up after the write, so it wins once
 * it has answered; until then a local row's own flag is the best guess.
 */
export function isExerciseSaved(
  exercise: ExerciseDetail | null | undefined,
  favoriteWgerIds: ReadonlySet<number> | undefined,
): boolean {
  if (!exercise) return false;
  if (exercise.wgerExerciseId !== null && favoriteWgerIds) {
    return favoriteWgerIds.has(exercise.wgerExerciseId);
  }
  return exercise.kind === "local" ? exercise.isFavorite : false;
}

/** When the exercise's latest personal record was set, or null if it has none. */
export function mostRecentAchievedAt(
  records: ExercisePersonalRecords,
): string | null {
  const dates = [
    records.heaviestWeight,
    records.bestSetVolume,
    records.bestSessionVolume,
    records.mostReps,
    records.bestEstimated1RM,
  ]
    .filter((entry): entry is PersonalRecordEntry => entry !== null)
    .map((entry) => entry.achievedAt);
  if (dates.length === 0) return null;
  return dates.sort().at(-1) ?? null;
}
