import type { SetType } from "@/db/schema";
import type { Exercise } from "@/features/exercises/types";

export type WorkoutTemplateSet = {
  id: string;
  templateExerciseId: string;
  orderIndex: number;
  targetReps: number | null;
  targetWeight: number | null;
  targetDurationSeconds: number | null;
  targetDistance: number | null;
  setType: SetType;
  createdAt: string;
  updatedAt: string;
};

export type WorkoutTemplateExercise = {
  id: string;
  templateId: string;
  exerciseId: string;
  orderIndex: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  exercise: Exercise;
  sets: WorkoutTemplateSet[];
};

export type WorkoutTemplate = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  exercises: WorkoutTemplateExercise[];
};

/** How much a template holds: what its one-line summary shows. */
export type TemplateCounts = {
  exerciseCount: number;
  setCount: number;
};

/** A template as the Home shortcuts and the start sheet list it. */
export type WorkoutTemplateSummary = TemplateCounts & {
  id: string;
  name: string;
};

/** A template as the editor saves it: plain numbers, in display order. */
export type WorkoutTemplateDraft = {
  name: string;
  description: string | null;
  exercises: {
    /**
     * The existing row to keep. Null - or any id the template doesn't have,
     * like the editor's local ids - saves a new row.
     */
    id: string | null;
    exerciseId: string;
    sets: {
      /** As for the exercise: an existing row's id keeps that row. */
      id: string | null;
      targetReps: number | null;
      /** Canonical kg. */
      targetWeight: number | null;
      targetDurationSeconds: number | null;
      /** Canonical km. */
      targetDistance: number | null;
    }[];
  }[];
};
