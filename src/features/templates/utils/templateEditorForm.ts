import { z } from "zod";

import { TRACKING_TYPES, type TrackingType } from "@/db/schema";
import type {
  WorkoutTemplate,
  WorkoutTemplateDraft,
} from "@/features/templates/types";

/*
 * The template editor's form: what react-hook-form holds (numbers as text),
 * how it is loaded from a template, how it is validated, and how a submitted
 * form becomes the draft the repository saves. Domain types stay in
 * ../types.ts. Order is the array order.
 */

export type TemplateEditorSet = {
  /**
   * The stored row's id, or a local one for a set added in this edit. The
   * repository keeps only ids the template already has, so a local id is
   * saved as a new row.
   */
  id: string;
  repsText: string;
  /** Canonical kg as text. */
  weightText: string;
  /** Seconds as text. */
  durationText: string;
  /** Canonical km as text. */
  distanceText: string;
};

/** A set field the set row edits. */
export type TemplateSetTextField = Exclude<keyof TemplateEditorSet, "id">;

export type TemplateEditorExercise = {
  /** The stored row's id, or a local one (see `TemplateEditorSet.id`). */
  id: string;
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  sets: TemplateEditorSet[];
};

export type TemplateEditorFormValues = {
  name: string;
  description: string;
  exercises: TemplateEditorExercise[];
};

/** An id for a row added in the editor; never one the template already has. */
export function createLocalId(): string {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function numberToText(value: number | null): string {
  return value === null ? "" : String(value);
}

/** The form for a template, or an empty one for a new template. */
export function templateFormValuesFrom(
  template: WorkoutTemplate | null,
): TemplateEditorFormValues {
  if (!template) return { name: "", description: "", exercises: [] };

  return {
    name: template.name,
    description: template.description ?? "",
    exercises: template.exercises.map((templateExercise) => ({
      id: templateExercise.id,
      exerciseId: templateExercise.exerciseId,
      exerciseName: templateExercise.exercise.name,
      trackingType: templateExercise.exercise.trackingType,
      sets: templateExercise.sets.map((set) => ({
        id: set.id,
        // Older templates could store 0, which the editor no longer accepts:
        // open it as "no target" rather than blocking Save.
        repsText: numberToText(set.targetReps || null),
        weightText: numberToText(set.targetWeight),
        durationText: numberToText(set.targetDurationSeconds),
        distanceText: numberToText(set.targetDistance),
      })),
    })),
  };
}

const templateNameSchema = z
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
  id: z.string(),
  repsText: optionalRepsTextSchema,
  weightText: optionalNonNegativeTextSchema,
  durationText: optionalNonNegativeTextSchema,
  distanceText: optionalNonNegativeTextSchema,
});

const templateEditorExerciseSchema = z.object({
  id: z.string(),
  exerciseId: z.string().min(1),
  exerciseName: z.string().min(1),
  trackingType: z.enum(TRACKING_TYPES),
  sets: z.array(templateEditorSetSchema),
});

export const templateEditorFormSchema = z.object({
  name: templateNameSchema,
  description: z.string(),
  exercises: z.array(templateEditorExerciseSchema),
});

/** Parses the editor's canonical (machine-written) number text. */
function parseTemplateNumberText(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** The submitted form as the repository saves it, in display order. */
export function templateDraftFromForm(
  value: TemplateEditorFormValues,
): WorkoutTemplateDraft {
  return {
    name: value.name.trim(),
    description: value.description.trim() || null,
    exercises: value.exercises.map((exercise) => ({
      id: exercise.id,
      exerciseId: exercise.exerciseId,
      sets: exercise.sets.map((set) => ({
        id: set.id,
        targetReps: parseRepsText(set.repsText),
        targetWeight: parseTemplateNumberText(set.weightText),
        targetDurationSeconds: parseTemplateNumberText(set.durationText),
        targetDistance: parseTemplateNumberText(set.distanceText),
      })),
    })),
  };
}
