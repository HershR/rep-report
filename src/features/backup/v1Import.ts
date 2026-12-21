import { z } from "zod";

import type { TrackingType } from "@/db/schema";
import { trackingTypeForCategory } from "@/features/exercises/tracking";
import {
  formatDateOfBirth,
  parseDateOfBirth,
} from "@/features/profile/utils/dateOfBirth";
import { toMetricWeight } from "@/lib/units";

/**
 * Data from the original Rep Report (v1), which kept everything in its own
 * SQLite file named `workouts` and had no export. Installing v2 over it leaves
 * that file in place, so v2 reads it once and copies what it can.
 *
 * This module is pure: it validates the rows read from that file and turns
 * them into v2 rows. `v1ImportRepository` does the reading and writing.
 *
 * How v1 stored things:
 * - `exercises.id` is the WGER exercise id (v1 only ever saved WGER exercises).
 * - A `workouts` row is one exercise logged on one day (`date`, yyyy-MM-dd),
 *   not a whole session. v2 groups a day's rows into one completed workout.
 * - `workout_sets.weight` is in pounds; `duration` is "HH:mm:ss" text, used
 *   when the row's `mode` is 1 (timed) instead of reps and weight.
 * - `routines` are templates without sets.
 * - `weight_history.weight` is in pounds; `user_settings` holds `height` (cm)
 *   and `dob` (an ISO instant).
 */

// ---------------------------------------------------------------------------
// v1 rows, as read from the file. Each row is checked on its own: a bad row is
// skipped (with whatever depends on it) rather than failing the whole import.

const id = z.number().int();
const text = z.string();
const optionalText = z
  .string()
  .nullish()
  .transform((value) => value ?? null);
/**
 * A v1 migration copied `"routine_id"` from a table that didn't have it yet,
 * which older SQLite read as the string 'routine_id'. Anything that isn't a
 * whole number counts as no routine.
 */
const looseId = z
  .unknown()
  .transform((value) =>
    typeof value === "number" && Number.isInteger(value) ? value : null,
  );
const optionalNumber = z
  .unknown()
  .transform((value) =>
    typeof value === "number" && Number.isFinite(value) ? value : null,
  );

const exerciseRow = z
  .object({
    id,
    name: text,
    category: optionalText,
    image: optionalText,
    is_favorite: z.unknown(),
  })
  .transform((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    image: row.image,
    isFavorite: row.is_favorite === 1 || row.is_favorite === true,
  }));

const workoutRow = z
  .object({
    id,
    date_created: text,
    date: text,
    mode: optionalNumber,
    notes: optionalText,
    routine_id: looseId,
    exercise_id: id,
  })
  .transform((row) => ({
    id: row.id,
    dateCreated: row.date_created,
    date: row.date,
    isTimed: row.mode === 1,
    notes: row.notes,
    routineId: row.routine_id,
    exerciseId: row.exercise_id,
  }));

const setRow = z
  .object({
    id,
    workout_id: id,
    order: optionalNumber,
    reps: optionalNumber,
    weight: optionalNumber,
    duration: optionalText,
  })
  .transform((row) => ({
    id: row.id,
    workoutId: row.workout_id,
    order: row.order ?? 0,
    reps: row.reps,
    weight: row.weight,
    duration: row.duration,
  }));

const routineRow = z
  .object({
    id,
    name: text,
    description: optionalText,
    date_created: text,
    last_updated: text,
  })
  .transform((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    dateCreated: row.date_created,
    lastUpdated: row.last_updated,
  }));

const routineExerciseRow = z
  .object({ id, routine_id: id, exercise_id: id, order: optionalNumber })
  .transform((row) => ({
    id: row.id,
    routineId: row.routine_id,
    exerciseId: row.exercise_id,
    order: row.order ?? 0,
  }));

const weightRow = z
  .object({ id, weight: z.number(), date_created: text })
  .transform((row) => ({
    id: row.id,
    weight: row.weight,
    dateCreated: row.date_created,
  }));

const settingRow = z.object({ key: text, value: text });

/** The tables read from a v1 file, as raw rows. A missing table is empty. */
export type V1RawTables = {
  exercises: unknown[];
  workouts: unknown[];
  workout_sets: unknown[];
  routines: unknown[];
  routine_exercises: unknown[];
  weight_history: unknown[];
  user_settings: unknown[];
};

export const V1_TABLE_NAMES: readonly (keyof V1RawTables)[] = [
  "exercises",
  "workouts",
  "workout_sets",
  "routines",
  "routine_exercises",
  "weight_history",
  "user_settings",
];

function validRows<T>(schema: z.ZodType<T>, rows: unknown[]): T[] {
  const valid: T[] = [];
  for (const row of rows) {
    const parsed = schema.safeParse(row);
    if (parsed.success) valid.push(parsed.data);
  }
  return valid;
}

export type V1Data = {
  exercises: z.output<typeof exerciseRow>[];
  workouts: z.output<typeof workoutRow>[];
  sets: z.output<typeof setRow>[];
  routines: z.output<typeof routineRow>[];
  routineExercises: z.output<typeof routineExerciseRow>[];
  weights: z.output<typeof weightRow>[];
  settings: ReadonlyMap<string, string>;
};

export function parseV1Tables(raw: V1RawTables): V1Data {
  return {
    exercises: validRows(exerciseRow, raw.exercises),
    workouts: validRows(workoutRow, raw.workouts),
    sets: validRows(setRow, raw.workout_sets),
    routines: validRows(routineRow, raw.routines),
    routineExercises: validRows(routineExerciseRow, raw.routine_exercises),
    weights: validRows(weightRow, raw.weight_history),
    settings: new Map(
      validRows(settingRow, raw.user_settings).map((row) => [
        row.key,
        row.value,
      ]),
    ),
  };
}

// ---------------------------------------------------------------------------
// v2 rows to write. Shapes match the insert types of `src/db/schema.ts`.

type Timestamps = { createdAt: string; updatedAt: string };

export type V1ImportPlan = {
  /** WGER exercises with no local row yet. */
  newExercises: ({
    id: string;
    wgerExerciseId: number;
    source: "wger";
    name: string;
    category: string | null;
    imageUrl: string | null;
    isFavorite: boolean;
    trackingType: TrackingType;
  } & Timestamps)[];
  /** Existing local exercises the user had saved in v1. */
  exerciseIdsToFavorite: string[];
  templates: ({
    id: string;
    name: string;
    description: string | null;
  } & Timestamps)[];
  templateExercises: ({
    id: string;
    templateId: string;
    exerciseId: string;
    orderIndex: number;
  } & Timestamps)[];
  templateSets: ({
    id: string;
    templateExerciseId: string;
    orderIndex: number;
    targetReps: number | null;
    targetWeight: number | null;
    targetDurationSeconds: number | null;
  } & Timestamps)[];
  sessions: ({
    id: string;
    templateId: string | null;
    name: string;
    startedAt: string;
    completedAt: string;
    durationSeconds: number;
    status: "completed";
  } & Timestamps)[];
  sessionExercises: ({
    id: string;
    workoutSessionId: string;
    exerciseId: string;
    orderIndex: number;
    notes: string | null;
  } & Timestamps)[];
  sets: ({
    id: string;
    workoutSessionExerciseId: string;
    orderIndex: number;
    reps: number | null;
    weight: number | null;
    durationSeconds: number | null;
    isCompleted: true;
  } & Timestamps)[];
  measurements: ({
    id: string;
    measurementType: "weight" | "height";
    value: number;
    measuredAt: string;
  } & Timestamps)[];
  /** yyyy-MM-dd, for a profile that has no date of birth yet. */
  dateOfBirth: string | null;
};

export type V1ImportSummary = {
  workouts: number;
  templates: number;
  weighIns: number;
};

export function summarizeV1Import(plan: V1ImportPlan): V1ImportSummary {
  return {
    workouts: plan.sessions.length,
    templates: plan.templates.length,
    weighIns: plan.measurements.filter(
      (measurement) => measurement.measurementType === "weight",
    ).length,
  };
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** "Brought over 34 workouts, 2 templates and 12 weigh-ins from v1." */
export function v1ImportMessage(summary: V1ImportSummary): string {
  const parts = [
    summary.workouts > 0 && countLabel(summary.workouts, "workout", "workouts"),
    summary.templates > 0 &&
      countLabel(summary.templates, "template", "templates"),
    summary.weighIns > 0 &&
      countLabel(summary.weighIns, "weigh-in", "weigh-ins"),
  ].filter((part): part is string => Boolean(part));
  if (parts.length === 0) return "Brought over your saved exercises from v1.";
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  return `Brought over ${list} from v1.`;
}

/** Whether the plan writes anything at all. */
export function isEmptyV1Import(plan: V1ImportPlan): boolean {
  return (
    plan.newExercises.length === 0 &&
    plan.exerciseIdsToFavorite.length === 0 &&
    plan.templates.length === 0 &&
    plan.sessions.length === 0 &&
    plan.measurements.length === 0 &&
    plan.dateOfBirth === null
  );
}

export type V1ImportContext = {
  /** Local exercises by WGER id, so v1 history attaches to them. */
  existingExercises: ReadonlyMap<number, { id: string; isFavorite: boolean }>;
  /** The v2 profile's date of birth; `undefined` when there's no profile yet. */
  profileDateOfBirth: string | null | undefined;
  now: string;
  createId: () => string;
};

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DEFAULT_WORKOUT_NAME = "Workout";
const DEFAULT_TEMPLATE_NAME = "Routine";

/** An ISO instant, or null for text that isn't a date. */
function toIso(value: string): string | null {
  const millis = Date.parse(value);
  return Number.isNaN(millis) ? null : new Date(millis).toISOString();
}

/** The local calendar day of an instant, as yyyy-MM-dd. */
function localDay(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local noon of a yyyy-MM-dd day: a time that is on that day in any view. */
function localNoon(day: string): string | null {
  const match = DATE_ONLY.exec(day);
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * v1 durations: "HH:mm:ss", left-padded from what was typed, so "00:00130"
 * (130 typed) also turns up. Read right to left as seconds, minutes, hours.
 */
export function parseV1Duration(value: string | null): number | null {
  if (!value) return null;
  const parts = value.trim().split(":");
  if (parts.length > 3 || parts.some((part) => !/^\d+$/.test(part))) {
    return null;
  }
  const seconds = parts
    .reverse()
    .reduce((total, part, index) => total + Number(part) * 60 ** index, 0);
  return seconds > 0 ? seconds : null;
}

function positiveOrNull(value: number | null): number | null {
  return value !== null && value > 0 ? value : null;
}

function poundsToKg(value: number | null): number | null {
  const pounds = positiveOrNull(value);
  return pounds === null ? null : toMetricWeight(pounds, "lb");
}

type V1Set = V1Data["sets"][number];

function setValues(set: V1Set, isTimed: boolean) {
  return isTimed
    ? {
        reps: null,
        weight: null,
        durationSeconds: parseV1Duration(set.duration),
      }
    : {
        reps: positiveOrNull(set.reps),
        weight: poundsToKg(set.weight),
        durationSeconds: null,
      };
}

function byOrderThenId(
  a: { order: number; id: number },
  b: { order: number; id: number },
) {
  return a.order - b.order || a.id - b.id;
}

export function planV1Import(
  data: V1Data,
  context: V1ImportContext,
): V1ImportPlan {
  const { now, createId } = context;
  const stamp = { createdAt: now, updatedAt: now };

  const v1Exercises = new Map(data.exercises.map((row) => [row.id, row]));
  const workouts = data.workouts.filter(
    (row) => v1Exercises.has(row.exerciseId) && DATE_ONLY.test(row.date),
  );
  const setsByWorkout = new Map<number, V1Set[]>();
  for (const set of data.sets) {
    const list = setsByWorkout.get(set.workoutId) ?? [];
    list.push(set);
    setsByWorkout.set(set.workoutId, list);
  }
  for (const list of setsByWorkout.values()) list.sort(byOrderThenId);

  const routines = new Map(data.routines.map((row) => [row.id, row]));
  const routineExercises = data.routineExercises.filter(
    (row) => routines.has(row.routineId) && v1Exercises.has(row.exerciseId),
  );

  // Exercises: every one that history, a routine or a bookmark refers to.
  const referenced = new Set<number>([
    ...workouts.map((row) => row.exerciseId),
    ...routineExercises.map((row) => row.exerciseId),
    ...data.exercises.filter((row) => row.isFavorite).map((row) => row.id),
  ]);
  const exerciseIds = new Map<number, string>();
  const newExercises: V1ImportPlan["newExercises"] = [];
  const exerciseIdsToFavorite: string[] = [];
  for (const wgerId of referenced) {
    const v1 = v1Exercises.get(wgerId);
    if (!v1) continue;
    const existing = context.existingExercises.get(wgerId);
    if (existing) {
      exerciseIds.set(wgerId, existing.id);
      if (v1.isFavorite && !existing.isFavorite) {
        exerciseIdsToFavorite.push(existing.id);
      }
      continue;
    }
    const logged = workouts.filter((row) => row.exerciseId === wgerId);
    // How it was actually logged wins; the category only decides for
    // exercises that were never logged.
    const trackingType: TrackingType =
      logged.length > 0
        ? logged.every((row) => row.isTimed)
          ? "duration_distance"
          : "weight_reps"
        : trackingTypeForCategory(v1.category);
    const id = createId();
    exerciseIds.set(wgerId, id);
    newExercises.push({
      id,
      wgerExerciseId: wgerId,
      source: "wger",
      name: v1.name.trim() || `Exercise ${wgerId}`,
      category: v1.category?.trim() || null,
      imageUrl: v1.image?.trim() || null,
      isFavorite: v1.isFavorite,
      trackingType,
      ...stamp,
    });
  }

  // The latest logged sets of each exercise seed the template sets.
  const latestWorkoutByExercise = new Map<number, (typeof workouts)[number]>();
  for (const row of workouts) {
    const current = latestWorkoutByExercise.get(row.exerciseId);
    if (
      !current ||
      row.date > current.date ||
      (row.date === current.date && row.id > current.id)
    ) {
      latestWorkoutByExercise.set(row.exerciseId, row);
    }
  }

  // Templates from routines.
  const templateIds = new Map<number, string>();
  const templates: V1ImportPlan["templates"] = [];
  const templateExercises: V1ImportPlan["templateExercises"] = [];
  const templateSets: V1ImportPlan["templateSets"] = [];
  const sortedRoutines = [...routines.values()].sort((a, b) => a.id - b.id);
  for (const routine of sortedRoutines) {
    const templateId = createId();
    templateIds.set(routine.id, templateId);
    templates.push({
      id: templateId,
      name: routine.name.trim() || DEFAULT_TEMPLATE_NAME,
      description: routine.description?.trim() || null,
      createdAt: toIso(routine.dateCreated) ?? now,
      updatedAt: toIso(routine.lastUpdated) ?? now,
    });
    const entries = routineExercises
      .filter((row) => row.routineId === routine.id)
      .sort(byOrderThenId);
    entries.forEach((entry, orderIndex) => {
      const exerciseId = exerciseIds.get(entry.exerciseId);
      if (!exerciseId) return;
      const templateExerciseId = createId();
      templateExercises.push({
        id: templateExerciseId,
        templateId,
        exerciseId,
        orderIndex,
        ...stamp,
      });
      const latest = latestWorkoutByExercise.get(entry.exerciseId);
      const seeds = latest
        ? (setsByWorkout.get(latest.id) ?? []).map((set) =>
            setValues(set, latest.isTimed),
          )
        : [];
      const planned =
        seeds.length > 0
          ? seeds
          : [{ reps: null, weight: null, durationSeconds: null }];
      planned.forEach((values, setIndex) => {
        templateSets.push({
          id: createId(),
          templateExerciseId,
          orderIndex: setIndex,
          targetReps: values.reps,
          targetWeight: values.weight,
          targetDurationSeconds: values.durationSeconds,
          ...stamp,
        });
      });
    });
  }

  // Workouts: one completed session per logged day.
  const days = new Map<string, typeof workouts>();
  for (const row of workouts) {
    const list = days.get(row.date) ?? [];
    list.push(row);
    days.set(row.date, list);
  }
  const sessions: V1ImportPlan["sessions"] = [];
  const sessionExercises: V1ImportPlan["sessionExercises"] = [];
  const sets: V1ImportPlan["sets"] = [];
  for (const day of [...days.keys()].sort()) {
    const entries = (days.get(day) ?? []).sort(
      (a, b) =>
        (toIso(a.dateCreated) ?? "").localeCompare(
          toIso(b.dateCreated) ?? "",
        ) || a.id - b.id,
    );
    const noon = localNoon(day);
    if (!noon || entries.length === 0) continue;

    // Entries logged on the day itself bracket the workout; anything logged
    // later (back-dated) says nothing about when it happened.
    const sameDay = entries
      .map((row) => toIso(row.dateCreated))
      .filter((iso): iso is string => iso !== null && localDay(iso) === day)
      .sort();
    const startedAt = sameDay[0] ?? noon;
    const completedAt = sameDay[sameDay.length - 1] ?? noon;

    const routineIds = new Set(entries.map((row) => row.routineId));
    const [onlyRoutine] = routineIds;
    const routine =
      routineIds.size === 1 && onlyRoutine != null
        ? routines.get(onlyRoutine)
        : undefined;

    const sessionId = createId();
    const sessionStamp = { createdAt: startedAt, updatedAt: completedAt };
    sessions.push({
      id: sessionId,
      templateId: routine ? (templateIds.get(routine.id) ?? null) : null,
      name: routine?.name.trim() || DEFAULT_WORKOUT_NAME,
      startedAt,
      completedAt,
      durationSeconds: Math.max(
        0,
        Math.floor((Date.parse(completedAt) - Date.parse(startedAt)) / 1000),
      ),
      status: "completed",
      ...sessionStamp,
    });
    entries.forEach((entry, orderIndex) => {
      const exerciseId = exerciseIds.get(entry.exerciseId);
      if (!exerciseId) return;
      const sessionExerciseId = createId();
      sessionExercises.push({
        id: sessionExerciseId,
        workoutSessionId: sessionId,
        exerciseId,
        orderIndex,
        notes: entry.notes?.trim() || null,
        ...sessionStamp,
      });
      const values = (setsByWorkout.get(entry.id) ?? [])
        .map((set) => setValues(set, entry.isTimed))
        .filter(
          (set) =>
            set.reps !== null ||
            set.weight !== null ||
            set.durationSeconds !== null,
        );
      values.forEach((set, setIndex) => {
        sets.push({
          id: createId(),
          workoutSessionExerciseId: sessionExerciseId,
          orderIndex: setIndex,
          ...set,
          isCompleted: true,
          ...sessionStamp,
        });
      });
    });
  }

  // Body weight history and height.
  const measurements: V1ImportPlan["measurements"] = [];
  for (const row of data.weights) {
    const measuredAt = toIso(row.dateCreated);
    const value = poundsToKg(row.weight);
    if (!measuredAt || value === null) continue;
    measurements.push({
      id: createId(),
      measurementType: "weight",
      value,
      measuredAt,
      ...stamp,
    });
  }
  const height = Number(data.settings.get("height"));
  if (Number.isFinite(height) && height > 0) {
    measurements.push({
      id: createId(),
      measurementType: "height",
      value: height,
      measuredAt: now,
      ...stamp,
    });
  }

  const birthDate = parseDateOfBirth(data.settings.get("dob"));
  const dateOfBirth =
    context.profileDateOfBirth === null && birthDate
      ? formatDateOfBirth(birthDate)
      : null;

  return {
    newExercises,
    exerciseIdsToFavorite,
    templates,
    templateExercises,
    templateSets,
    sessions,
    sessionExercises,
    sets,
    measurements,
    dateOfBirth,
  };
}
