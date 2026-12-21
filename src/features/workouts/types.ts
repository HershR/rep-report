import { z } from "zod";

import type { SetType, WorkoutSessionStatus } from "@/db/schema";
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
  setCompleted: (
    setId: string,
    isCompleted: boolean,
    values?: SetValuesPatch,
  ) => void;
  deleteSet: (setId: string) => void;
};

/*
 * Domain types, declared here rather than taken from the table definitions:
 * the repository maps rows onto them, so a schema change can't leak into the
 * UI unnoticed. Quantities are canonical (kg, km, seconds).
 */

export type WorkoutSessionSet = {
  id: string;
  workoutSessionExerciseId: string;
  orderIndex: number;
  reps: number | null;
  weight: number | null;
  durationSeconds: number | null;
  distance: number | null;
  isCompleted: boolean;
  setType: SetType;
  createdAt: string;
  updatedAt: string;
};

export type WorkoutSessionExerciseWithDetails = {
  id: string;
  workoutSessionId: string;
  exerciseId: string;
  orderIndex: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  exercise: Exercise;
  sets: WorkoutSessionSet[];
};

export type WorkoutSessionDetails = {
  id: string;
  templateId: string | null;
  name: string;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number | null;
  notes: string | null;
  status: WorkoutSessionStatus;
  createdAt: string;
  updatedAt: string;
  exercises: WorkoutSessionExerciseWithDetails[];
};

/**
 * A set as the shared workout editor shows it. Order is the array order, so
 * the stored `orderIndex` is left out: the history editor's draft never keeps
 * one up to date, and saving numbers rows by position.
 */
export type WorkoutEditorSet = Omit<WorkoutSessionSet, "orderIndex">;

/** An exercise as the shared workout editor shows it (see `WorkoutEditorSet`). */
export type WorkoutEditorExercise = Omit<
  WorkoutSessionExerciseWithDetails,
  "orderIndex" | "sets"
> & { sets: WorkoutEditorSet[] };

export type WorkoutDetailFormValues = {
  name: string;
  notes: string;
  startedAt: string;
  completedAt: string | null;
  exercises: WorkoutEditorExercise[];
};

/** End before start is refused; the editor rolls an end time past midnight forward a day. */
export const WORKOUT_END_BEFORE_START_MESSAGE =
  "End time must be after the start time";

/**
 * The history editor's rules. Only the times have one: the exercises are
 * edited through the draft functions, which keep them well-formed. They are
 * listed (unchecked) only so the resolver's types match the form's.
 */
export const workoutDetailFormSchema = z
  .object({
    // No "required" rule: the repository already saves a blank name as "Workout".
    name: z.string(),
    notes: z.string(),
    startedAt: z.string(),
    completedAt: z.string().nullable(),
    exercises: z.array(z.custom<WorkoutEditorExercise>()),
  })
  .refine(
    (values) =>
      values.completedAt === null ||
      Date.parse(values.completedAt) >= Date.parse(values.startedAt),
    { message: WORKOUT_END_BEFORE_START_MESSAGE, path: ["completedAt"] },
  );
