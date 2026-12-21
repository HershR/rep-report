import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import {
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
} from "react-hook-form";

import {
  useWorkoutSession,
  useWorkoutSessionActions,
} from "@/features/workouts/hooks/useWorkoutSession";
import {
  workoutDetailFormSchema,
  type WorkoutEditorExercise,
  type WorkoutDetailFormValues,
  type WorkoutEditorActions,
  type WorkoutSessionDetails,
} from "@/features/workouts/types";
import {
  addDraftExercise,
  addDraftSet,
  deleteDraftSet,
  moveDraftExercise,
  removeDraftExercise,
  toCompletedWorkoutDraft,
  updateDraftSet,
  withEndTime,
  withStartTime,
  withTotalMinutes,
  withWorkoutDay,
  workoutDurationSeconds,
  workoutFormValuesFrom,
} from "@/features/workouts/utils/workoutDraft";

type TimeOfDay = { hours: number; minutes: number };

const EMPTY_VALUES: WorkoutDetailFormValues = {
  name: "",
  notes: "",
  startedAt: new Date(0).toISOString(),
  completedAt: null,
  exercises: [],
};

export type SaveResult = "saved" | "invalid" | "failed";

export type CompletedWorkoutEditor = {
  workoutSession: WorkoutSessionDetails | null;
  isLoading: boolean;
  loadError: Error | null;
  reload: () => void;
  /** A save or delete is running. */
  isSaving: boolean;
  isDirty: boolean;
  control: Control<WorkoutDetailFormValues>;
  errors: FieldErrors<WorkoutDetailFormValues>;
  name: string;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  exercises: WorkoutEditorExercise[];
  actions: WorkoutEditorActions;
  setDay: (day: Date) => void;
  setStartTime: (time: TimeOfDay) => void;
  setEndTime: (time: TimeOfDay) => void;
  setTotalMinutes: (minutes: number) => void;
  /** Validates, then saves the whole draft in one transaction. */
  save: () => Promise<SaveResult>;
  /** Deletes the workout; throws on failure (the global toast reports it). */
  remove: () => Promise<void>;
};

/**
 * A finished workout edited as a draft: nothing is written until `save`,
 * which applies the whole edit atomically through `saveCompletedWorkout`.
 * The same editor actions as the live workout drive it, so both screens edit
 * sets the same way.
 */
export function useCompletedWorkoutEditor(
  sessionId: string | undefined,
): CompletedWorkoutEditor {
  const { workoutSession, isLoading, error, refetch } =
    useWorkoutSession(sessionId);
  const { isSaving, saveCompletedWorkout, deleteWorkoutSession } =
    useWorkoutSessionActions(sessionId);

  const {
    control,
    getValues,
    setValue,
    reset,
    trigger,
    formState: { isDirty, errors },
  } = useForm<WorkoutDetailFormValues>({
    resolver: zodResolver(workoutDetailFormSchema),
    defaultValues: workoutSession
      ? workoutFormValuesFrom(workoutSession)
      : EMPTY_VALUES,
  });

  // Load (or reload) the stored workout into the form - but never over
  // unsaved edits.
  useEffect(() => {
    if (!workoutSession || isDirty) return;
    reset(workoutFormValuesFrom(workoutSession));
  }, [workoutSession, isDirty, reset]);

  const name = useWatch({ control, name: "name" });
  const startedAt = useWatch({ control, name: "startedAt" });
  const completedAt = useWatch({ control, name: "completedAt" });
  const exercises = useWatch({ control, name: "exercises" });

  const editExercises = (
    edit: (current: WorkoutEditorExercise[]) => WorkoutEditorExercise[],
  ) => {
    const current = getValues("exercises");
    const next = edit(current);
    if (next !== current) setValue("exercises", next, { shouldDirty: true });
  };

  const actions: WorkoutEditorActions = {
    addExercise: (exercise) => {
      if (!sessionId) return;
      editExercises((current) =>
        addDraftExercise(current, exercise, sessionId),
      );
    },
    removeExercise: (id) =>
      editExercises((current) => removeDraftExercise(current, id)),
    moveExercise: (from, to) =>
      editExercises((current) => moveDraftExercise(current, from, to)),
    addSet: (id) => editExercises((current) => addDraftSet(current, id)),
    editSet: (setId, values) =>
      editExercises((current) => updateDraftSet(current, setId, values)),
    setCompleted: (setId, isCompleted, values) =>
      editExercises((current) =>
        updateDraftSet(current, setId, { ...values, isCompleted }),
      ),
    deleteSet: (setId) =>
      editExercises((current) => deleteDraftSet(current, setId)),
  };

  const setCompletedAt = (next: string) => {
    setValue("completedAt", next, { shouldDirty: true, shouldValidate: true });
  };

  return {
    workoutSession,
    isLoading,
    loadError: error,
    reload: () => void refetch(),
    isSaving,
    isDirty,
    control,
    errors,
    name,
    startedAt,
    completedAt,
    durationSeconds: workoutDurationSeconds(startedAt, completedAt),
    exercises,
    actions,
    setDay: (day) => {
      const current = getValues();
      if (!current.completedAt) return;
      const next = withWorkoutDay(current.startedAt, current.completedAt, day);
      setValue("startedAt", next.startedAt, { shouldDirty: true });
      setCompletedAt(next.completedAt);
    },
    setStartTime: (time) => {
      setValue("startedAt", withStartTime(getValues("startedAt"), time), {
        shouldDirty: true,
      });
      // The end-before-start rule is reported on the end field.
      void trigger("completedAt");
    },
    setEndTime: (time) =>
      setCompletedAt(withEndTime(getValues("startedAt"), time)),
    setTotalMinutes: (minutes) =>
      setCompletedAt(withTotalMinutes(getValues("startedAt"), minutes)),
    save: async () => {
      if (!(await trigger())) return "invalid";
      try {
        const saved = await saveCompletedWorkout(
          toCompletedWorkoutDraft(getValues()),
        );
        reset(workoutFormValuesFrom(saved));
        return "saved";
      } catch {
        return "failed"; // Reported by the global mutation toast.
      }
    },
    remove: async () => {
      await deleteWorkoutSession();
    },
  };
}
