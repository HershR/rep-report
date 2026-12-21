import { z } from "zod";

import type { SetType, WorkoutSession, WorkoutSessionExercise, WorkoutSet } from "@/db/schema";
import type { Exercise } from "@/features/exercises/types";

export type WorkoutSetInput = {
  reps?: number | null;
  weight?: number | null;
  durationSeconds?: number | null;
  distance?: number | null;
  isCompleted?: boolean;
  setType?: SetType;
};

/** The values a set's fields can be edited to; `undefined` leaves one alone. */
export type SetValuesPatch = Pick<
  WorkoutSetInput,
  "reps" | "weight" | "durationSeconds" | "distance"
>;

/**
 * Everything the shared workout editor can do to a workout. The live workout
 * writes each action straight to SQLite; the history editor applies them to a
 * draft that is saved in one transaction.
 */
export type WorkoutEditorActions = {
  addExercise: (exercise: Exercise) => void;
  removeExercise: (workoutSessionExerciseId: string) => void;
  /** Only where exercises can be reordered (the history editor). */
  moveExercise?: (from: number, to: number) => void;
  addSet: (workoutSessionExerciseId: string) => void;
  /** Writes values only: never ticks a set, starts rest or checks for a PR. */
  editSet: (setId: string, values: SetValuesPatch) => void;
  /**
   * Like `editSet`, for a discrete commit (the keypad sheet's Save) that must
   * be visible at once: reopening the sheet reads it straight back. Defaults
   * to `editSet` where edits aren't debounced.
   */
  saveSet?: (setId: string, values: SetValuesPatch) => void;
  /** Ticks (logs) or unticks a set, with any values entered alongside. */
  setCompleted: (setId: string, isCompleted: boolean, values?: SetValuesPatch) => void;
  deleteSet: (setId: string) => void;
};

export type WorkoutSessionSet = WorkoutSet;

export type WorkoutSessionExerciseWithDetails = WorkoutSessionExercise & {
  exercise: Exercise;
  sets: WorkoutSessionSet[];
};

export type WorkoutSessionDetails = WorkoutSession & {
  exercises: WorkoutSessionExerciseWithDetails[];
};

export type WorkoutDetailFormSet = WorkoutSessionSet;

export type WorkoutDetailFormExercise = WorkoutSessionExerciseWithDetails;

export type WorkoutDetailFormValues = {
  name: string;
  notes: string;
  startedAt: string;
  completedAt: string | null;
  exercises: WorkoutDetailFormExercise[];
};

/** End before start is refused; the editor rolls an end time past midnight forward a day. */
export const WORKOUT_END_BEFORE_START_MESSAGE = "End time must be after the start time";

export const workoutDetailFormSchema = z
  .object({
    // No "required" rule: the repository already saves a blank name as "Workout".
    name: z.string(),
    notes: z.string(),
    startedAt: z.string(),
    completedAt: z.string().nullable(),
    exercises: z.array(z.custom<WorkoutDetailFormExercise>()),
  })
  .refine(
    (values) =>
      values.completedAt === null ||
      Date.parse(values.completedAt) >= Date.parse(values.startedAt),
    { message: WORKOUT_END_BEFORE_START_MESSAGE, path: ["completedAt"] },
  );
