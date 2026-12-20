import { addDays, set as setDateParts } from "date-fns";

import type { Exercise } from "@/features/exercises/types";
import type { CompletedWorkoutDraft } from "@/features/workouts/repositories/workoutRepository";
import type {
  SetValuesPatch,
  WorkoutDetailFormExercise,
  WorkoutDetailFormSet,
  WorkoutDetailFormValues,
  WorkoutSessionDetails,
} from "@/features/workouts/types";

/**
 * The history editor's draft: a finished workout held in a form and written
 * back in one `saveCompletedWorkout` transaction. Every edit is a pure function
 * over the exercise list, so the editor and the tests share the same rules.
 *
 * Rows added during an edit get a draft id (for React keys and the set-level
 * callbacks); they become null - "create this row" - when the draft is saved.
 * Order is the array order; `orderIndex` on draft rows is never read.
 */

const DRAFT_ID_PREFIX = "draft-";

export function createDraftId(): string {
  return `${DRAFT_ID_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isDraftId(id: string): boolean {
  return id.startsWith(DRAFT_ID_PREFIX);
}

export function workoutFormValuesFrom(
  session: WorkoutSessionDetails,
): WorkoutDetailFormValues {
  return {
    name: session.name,
    notes: session.notes ?? "",
    startedAt: session.startedAt,
    completedAt: session.completedAt ?? null,
    exercises: session.exercises,
  };
}

export function addDraftExercise(
  exercises: WorkoutDetailFormExercise[],
  exercise: Exercise,
  workoutSessionId: string,
  now: string = new Date().toISOString(),
): WorkoutDetailFormExercise[] {
  return [
    ...exercises,
    {
      id: createDraftId(),
      workoutSessionId,
      exerciseId: exercise.id,
      orderIndex: exercises.length,
      notes: null,
      createdAt: now,
      updatedAt: now,
      exercise,
      sets: [],
    },
  ];
}

export function removeDraftExercise(
  exercises: WorkoutDetailFormExercise[],
  workoutSessionExerciseId: string,
): WorkoutDetailFormExercise[] {
  return exercises.filter(
    (exercise) => exercise.id !== workoutSessionExerciseId,
  );
}

export function moveDraftExercise(
  exercises: WorkoutDetailFormExercise[],
  from: number,
  to: number,
): WorkoutDetailFormExercise[] {
  if (from === to || to < 0 || to >= exercises.length) return exercises;
  const next = [...exercises];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function addDraftSet(
  exercises: WorkoutDetailFormExercise[],
  workoutSessionExerciseId: string,
  now: string = new Date().toISOString(),
): WorkoutDetailFormExercise[] {
  return exercises.map((exercise) => {
    if (exercise.id !== workoutSessionExerciseId) return exercise;
    const nextSet: WorkoutDetailFormSet = {
      id: createDraftId(),
      workoutSessionExerciseId,
      orderIndex: exercise.sets.length,
      reps: null,
      weight: null,
      durationSeconds: null,
      distance: null,
      isCompleted: 0,
      setType: "normal",
      createdAt: now,
      updatedAt: now,
    };
    return { ...exercise, sets: [...exercise.sets, nextSet] };
  });
}

export type DraftSetPatch = SetValuesPatch & { isCompleted?: boolean };

/** Applies only the fields present in `patch`; returns the input when nothing changes. */
export function updateDraftSet(
  exercises: WorkoutDetailFormExercise[],
  setId: string,
  patch: DraftSetPatch,
): WorkoutDetailFormExercise[] {
  let changed = false;
  const next = exercises.map((exercise) => {
    if (!exercise.sets.some((set) => set.id === setId)) return exercise;
    return {
      ...exercise,
      sets: exercise.sets.map((set) => {
        if (set.id !== setId) return set;
        const updated: WorkoutDetailFormSet = {
          ...set,
          ...(patch.reps !== undefined ? { reps: patch.reps } : {}),
          ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
          ...(patch.durationSeconds !== undefined
            ? { durationSeconds: patch.durationSeconds }
            : {}),
          ...(patch.distance !== undefined ? { distance: patch.distance } : {}),
          ...(patch.isCompleted !== undefined
            ? { isCompleted: patch.isCompleted ? 1 : 0 }
            : {}),
        };
        changed =
          updated.reps !== set.reps ||
          updated.weight !== set.weight ||
          updated.durationSeconds !== set.durationSeconds ||
          updated.distance !== set.distance ||
          updated.isCompleted !== set.isCompleted;
        return updated;
      }),
    };
  });
  return changed ? next : exercises;
}

export function deleteDraftSet(
  exercises: WorkoutDetailFormExercise[],
  setId: string,
): WorkoutDetailFormExercise[] {
  return exercises.map((exercise) =>
    exercise.sets.some((set) => set.id === setId)
      ? { ...exercise, sets: exercise.sets.filter((set) => set.id !== setId) }
      : exercise,
  );
}

/** The form's values as the repository saves them: draft ids become new rows. */
export function toCompletedWorkoutDraft(
  values: WorkoutDetailFormValues,
): CompletedWorkoutDraft {
  return {
    name: values.name,
    notes: values.notes.trim() || null,
    startedAt: values.startedAt,
    completedAt: values.completedAt,
    exercises: values.exercises.map((exercise) => ({
      id: isDraftId(exercise.id) ? null : exercise.id,
      exerciseId: exercise.exerciseId,
      notes: exercise.notes,
      sets: exercise.sets.map((set) => ({
        id: isDraftId(set.id) ? null : set.id,
        reps: set.reps,
        weight: set.weight,
        durationSeconds: set.durationSeconds,
        distance: set.distance,
        isCompleted: set.isCompleted === 1,
        setType: set.setType,
      })),
    })),
  };
}

// --- Times -----------------------------------------------------------------

export function workoutDurationSeconds(
  startedAt: string,
  completedAt: string | null,
): number {
  if (!completedAt) return 0;
  return Math.max(
    0,
    Math.floor((Date.parse(completedAt) - Date.parse(startedAt)) / 1000),
  );
}

type TimeOfDay = { hours: number; minutes: number };

function atTime(date: Date, time: TimeOfDay): Date {
  return setDateParts(date, {
    hours: time.hours,
    minutes: time.minutes,
    seconds: 0,
    milliseconds: 0,
  });
}

/** Longest workout an end time may roll past midnight to make. */
const MAX_OVERNIGHT_HOURS = 12;

/**
 * A new end time on the start's day. An end earlier in the day than the start
 * usually means the workout ran past midnight (23:00 → 00:30), so it moves to
 * the next day - but only while that makes a plausible workout. 10:00 → 09:00
 * stays before the start, so the form shows the end-before-start error
 * instead of saving a 23-hour workout on the wrong day.
 */
export function withEndTime(startedAt: string, time: TimeOfDay): string {
  const start = new Date(startedAt);
  const sameDay = atTime(start, time);
  if (sameDay >= start) return sameDay.toISOString();
  const nextDay = addDays(sameDay, 1);
  const hours = (nextDay.getTime() - start.getTime()) / 3_600_000;
  return (hours <= MAX_OVERNIGHT_HOURS ? nextDay : sameDay).toISOString();
}

/** A new start time on the start's current day; the end stays where it is. */
export function withStartTime(startedAt: string, time: TimeOfDay): string {
  return atTime(new Date(startedAt), time).toISOString();
}

/**
 * Moves the workout to another calendar day: the end (which places the
 * workout in history) lands on `day`, and the start keeps the same distance
 * before it - so a workout that ran past midnight stays intact.
 */
export function withWorkoutDay(
  startedAt: string,
  completedAt: string,
  day: Date,
): { startedAt: string; completedAt: string } {
  const durationMs = Date.parse(completedAt) - Date.parse(startedAt);
  const end = setDateParts(new Date(completedAt), {
    year: day.getFullYear(),
    month: day.getMonth(),
    date: day.getDate(),
  });
  return {
    startedAt: new Date(end.getTime() - Math.max(0, durationMs)).toISOString(),
    completedAt: end.toISOString(),
  };
}

/** Total minutes drives the end: start + minutes. */
export function withTotalMinutes(startedAt: string, minutes: number): string {
  return new Date(
    Date.parse(startedAt) + Math.max(0, minutes) * 60_000,
  ).toISOString();
}
