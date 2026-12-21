import { z } from "zod";

import { TRACKING_TYPES, type TrackingType } from "@/db/schema";
import type { WorkoutTemplateDraft } from "@/features/templates/types";

/*
 * The template editor's form: what react-hook-form holds (numbers as text),
 * how it is validated, and how a submitted form becomes the draft the
 * repository saves. Domain types stay in ../types.ts.
 */

export type TemplateEditorSet = {
  id?: string;
  localId: string;
  repsText: string;
  weightText: string;
  durationText: string;
  distanceText: string;
};

export type TemplateEditorExercise = {
  id?: string;
  localId: string;
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  orderIndex: number;
  sets: TemplateEditorSet[];
};

export type TemplateEditorFormValues = {
  name: string;
  description: string;
  exercises: TemplateEditorExercise[];
};

export type TemplateEditorValue = {
  name: string;
  description: string | null;
  exercises: TemplateEditorExercise[];
};

export const templateNameSchema = z
  .string()
  .trim()
  .min(1, "Template name is required");

const REPS_MESSAGE = "Reps must be a whole number, 1 or more";

/** A rep target: a whole number of at least 1, or no target. */
export const targetRepsSchema = z.union([
  z.number().int(REPS_MESSAGE).min(1, REPS_MESSAGE),
  z.null(),
]);

/** Plain digits only - `Number()` alone would take "1.5", "1e3" and "0x10". */
const WHOLE_NUMBER_PATTERN = /^\d+$/;

/** Parses typed reps; null for empty or anything but a whole number >= 1. */
export function parseRepsText(value: string): number | null {
  const trimmed = value.trim();
  if (!WHOLE_NUMBER_PATTERN.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

const optionalRepsTextSchema = z
  .string()
  .refine(
    (value) => !value.trim() || parseRepsText(value) !== null,
    REPS_MESSAGE,
  );

/**
 * Weight, distance and duration text in the editor is written by the set row
 * after it has parsed and converted the input (canonical kg / km / seconds),
 * so it is machine text; only the sign needs checking.
 */
const optionalNonNegativeTextSchema = z.string().refine((value) => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0;
}, "Value must be 0 or greater");

export const templateEditorSetSchema = z.object({
  id: z.string().optional(),
  localId: z.string(),
  repsText: optionalRepsTextSchema,
  weightText: optionalNonNegativeTextSchema,
  durationText: optionalNonNegativeTextSchema,
  distanceText: optionalNonNegativeTextSchema,
});

export const templateEditorExerciseSchema = z.object({
  id: z.string().optional(),
  localId: z.string(),
  exerciseId: z.string().min(1),
  exerciseName: z.string().min(1),
  trackingType: z.enum(TRACKING_TYPES),
  orderIndex: z.number().int().min(0),
  sets: z.array(templateEditorSetSchema),
});

export const templateEditorFormSchema = z.object({
  name: templateNameSchema,
  description: z.string(),
  exercises: z.array(templateEditorExerciseSchema),
});

/** Parses the editor's canonical (machine-written) number text. */
export function parseTemplateNumberText(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** The editor holds numbers as text (weight already in kg, distance in km). */
export function templateDraftFromEditor(
  value: TemplateEditorValue,
): WorkoutTemplateDraft {
  return {
    name: value.name,
    description: value.description,
    exercises: value.exercises.map((exercise) => ({
      id: exercise.id ?? null,
      exerciseId: exercise.exerciseId,
      sets: exercise.sets.map((set) => ({
        id: set.id ?? null,
        targetReps: parseRepsText(set.repsText),
        targetWeight: parseTemplateNumberText(set.weightText),
        targetDurationSeconds: parseTemplateNumberText(set.durationText),
        targetDistance: parseTemplateNumberText(set.distanceText),
      })),
    })),
  };
}
