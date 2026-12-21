import { differenceInSeconds, format } from "date-fns";

import type { DistanceUnit, SetType, WeightUnit } from "@/db/schema";
import { toCsv, type CsvCell } from "@/features/backup/csv";
import type { WorkoutLogEntry } from "@/features/backup/repositories/workoutLogRepository";
import { distanceToText, weightToText } from "@/lib/units";

const SET_TYPE_LABELS: Record<SetType, string> = {
  normal: "Normal",
  warmup: "Warm-up",
  drop: "Drop",
  failure: "Failure",
};

export type WorkoutLogCsvUnits = {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
};

function workoutMinutes(entry: WorkoutLogEntry): number | null {
  const seconds =
    entry.workoutDurationSeconds ??
    (entry.completedAt
      ? differenceInSeconds(
          new Date(entry.completedAt),
          new Date(entry.startedAt),
        )
      : null);
  return seconds === null ? null : Math.round(seconds / 60);
}

/** Display-unit text from units.ts, back to a number so spreadsheets can sum it. */
function toNumberCell(text: string): number | null {
  return text === "" ? null : Number(text);
}

/**
 * One row per set, in the user's current units (the header names them), so the
 * file reads the way the app does. Set numbers are counted here rather than
 * taken from `orderIndex`, which can skip after a set is deleted.
 */
export function buildWorkoutLogCsv(
  entries: readonly WorkoutLogEntry[],
  { weightUnit, distanceUnit }: WorkoutLogCsvUnits,
): string {
  const header = [
    "Date",
    "Workout",
    "Workout duration (min)",
    "Exercise",
    "Set",
    "Set type",
    `Weight (${weightUnit})`,
    "Reps",
    `Distance (${distanceUnit})`,
    "Time (s)",
    "Completed",
    "Workout notes",
    "Exercise notes",
  ];

  let currentExerciseId: string | null = null;
  let setNumber = 0;

  const rows: CsvCell[][] = entries.map((entry) => {
    if (entry.sessionExerciseId !== currentExerciseId) {
      currentExerciseId = entry.sessionExerciseId;
      setNumber = 0;
    }
    setNumber += 1;

    return [
      format(new Date(entry.startedAt), "yyyy-MM-dd HH:mm"),
      entry.workoutName,
      workoutMinutes(entry),
      entry.exerciseName,
      setNumber,
      SET_TYPE_LABELS[entry.setType],
      toNumberCell(weightToText(entry.weightKg, weightUnit)),
      entry.reps,
      toNumberCell(distanceToText(entry.distanceKm, distanceUnit)),
      entry.setDurationSeconds,
      entry.isCompleted ? "Yes" : "No",
      entry.workoutNotes,
      entry.exerciseNotes,
    ];
  });

  return toCsv(header, rows);
}
