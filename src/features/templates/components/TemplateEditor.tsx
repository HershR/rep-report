import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { View } from "react-native";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormSetValue,
} from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { AddExerciseSheet } from "@/features/exercises/components/AddExerciseSheet";
import { TemplateExerciseBlock } from "@/features/templates/components/TemplateExerciseBlock";
import { useTemplateWithSameName } from "@/features/templates/hooks/useWorkoutTemplates";
import type {
  WorkoutTemplate,
  WorkoutTemplateDraft,
} from "@/features/templates/types";
import {
  createLocalId,
  templateDraftFromForm,
  templateEditorFormSchema,
  templateFormValuesFrom,
  type TemplateEditorFormValues,
} from "@/features/templates/utils/templateEditorForm";
import type { Exercise } from "@/features/exercises/types";

type TemplateEditorProps = {
  /**
   * Read once, when the editor mounts: give the editor a `key` that changes
   * with the template (id and updatedAt) to load a newer version.
   */
  initialTemplate?: WorkoutTemplate | null;
  isSaving?: boolean;
  /** Must not reject: the screen catches a failed save and reports it. */
  onSave: (draft: WorkoutTemplateDraft) => Promise<void>;
  /** Whether the form differs from what it was loaded with. */
  onDirtyChange?: (isDirty: boolean) => void;
};

function getErrorMessage(
  errors: FieldErrors<TemplateEditorFormValues>,
): string | null {
  if (errors.name?.message) return errors.name.message;
  if (errors.description?.message) return errors.description.message;
  if (errors.exercises?.message) return errors.exercises.message;

  const exerciseErrors = Array.isArray(errors.exercises)
    ? errors.exercises
    : [];
  for (const exerciseError of exerciseErrors) {
    if (!exerciseError) continue;
    if (exerciseError.message) return exerciseError.message;
    if (exerciseError.exerciseName?.message)
      return exerciseError.exerciseName.message;

    const setErrors = Array.isArray(exerciseError.sets)
      ? exerciseError.sets
      : [];
    for (const setError of setErrors) {
      if (!setError) continue;
      if (setError.message) return setError.message;
      if (setError.repsText?.message) return setError.repsText.message;
      if (setError.weightText?.message) return setError.weightText.message;
      if (setError.durationText?.message) return setError.durationText.message;
      if (setError.distanceText?.message) return setError.distanceText.message;
    }
  }

  return null;
}

type ExerciseFieldProps = {
  control: Control<TemplateEditorFormValues>;
  setValue: UseFormSetValue<TemplateEditorFormValues>;
  index: number;
  onDeleteExercise: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
};

function ExerciseField({
  control,
  setValue,
  index,
  onDeleteExercise,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: ExerciseFieldProps) {
  const exercise = useWatch({
    control,
    name: `exercises.${index}`,
  });

  const { append, remove } = useFieldArray({
    control,
    name: `exercises.${index}.sets`,
  });

  const onAddSet = () => {
    append({
      id: createLocalId(),
      repsText: "",
      weightText: "",
      durationText: "",
      distanceText: "",
    });
  };

  if (!exercise) return null;

  const setIndexOf = (setId: string) =>
    exercise.sets.findIndex((set) => set.id === setId);

  return (
    <TemplateExerciseBlock
      exerciseId={exercise.exerciseId}
      exerciseName={exercise.exerciseName}
      trackingType={exercise.trackingType}
      sets={exercise.sets}
      onAddSet={onAddSet}
      onDeleteExercise={onDeleteExercise}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
      onDeleteSet={(setId) => {
        const setIndex = setIndexOf(setId);
        if (setIndex >= 0) remove(setIndex);
      }}
      onUpdateSet={(setId, field, value) => {
        const setIndex = setIndexOf(setId);
        if (setIndex < 0) return;
        setValue(`exercises.${index}.sets.${setIndex}.${field}`, value, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }}
    />
  );
}

export function TemplateEditor({
  initialTemplate,
  isSaving = false,
  onSave,
  onDirtyChange,
}: TemplateEditorProps) {
  const [showAddExerciseSheet, setShowAddExerciseSheet] = useState(false);
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors, isDirty },
  } = useForm<TemplateEditorFormValues>({
    resolver: zodResolver(templateEditorFormSchema),
    defaultValues: templateFormValuesFrom(initialTemplate ?? null),
  });

  const {
    fields: exerciseFields,
    append,
    remove,
    move,
  } = useFieldArray({
    control,
    name: "exercises",
  });

  const name = useWatch({ control, name: "name" });
  const sameName = useTemplateWithSameName(name, initialTemplate?.id);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const onAddExercise = (exercise: Exercise) => {
    append({
      id: createLocalId(),
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      trackingType: exercise.trackingType,
      sets: [],
    });
  };

  const onSubmit = handleSubmit(async (value) => {
    await onSave(templateDraftFromForm(value));
  });

  const errorMessage = getErrorMessage(errors);

  return (
    <View className="mt-4 gap-3 pb-4">
      <View className="gap-2">
        <Label>Template name</Label>
        <Controller
          control={control}
          name="name"
          render={({ field: { value, onChange } }) => (
            <Input
              value={value}
              onChangeText={onChange}
              placeholder="Template name"
            />
          )}
        />
        {sameName ? (
          <Text variant="body" className="text-text-2 text-sm">
            You already have a template called {sameName.name}.
          </Text>
        ) : null}
      </View>

      <View className="gap-2">
        <Label>Description (optional)</Label>
        <Controller
          control={control}
          name="description"
          render={({ field: { value, onChange } }) => (
            <Textarea
              value={value}
              onChangeText={onChange}
              placeholder="Description (optional)"
              placeholderClassName="text-muted-foreground/50"
            />
          )}
        />
      </View>

      {errorMessage ? (
        <Text className="text-destructive text-sm">{errorMessage}</Text>
      ) : null}

      <Text variant="sectionLabel" className="mt-3">
        EXERCISES
      </Text>

      {exerciseFields.length === 0 ? (
        <Text variant="body" className="text-text-3">
          No exercises added yet.
        </Text>
      ) : (
        <View className="gap-3">
          {exerciseFields.map((exercise, index) => (
            <View key={exercise.id} className="gap-3">
              {index > 0 ? <Separator /> : null}
              <ExerciseField
                control={control}
                setValue={setValue}
                index={index}
                onDeleteExercise={() => remove(index)}
                onMoveUp={() => move(index, index - 1)}
                onMoveDown={() => move(index, index + 1)}
                canMoveUp={index > 0}
                canMoveDown={index < exerciseFields.length - 1}
              />
            </View>
          ))}
        </View>
      )}

      <Button variant="outline" onPress={() => setShowAddExerciseSheet(true)}>
        <Text>Add exercise</Text>
      </Button>

      <Button loading={isSaving} onPress={() => void onSubmit()}>
        <Text>Save template</Text>
      </Button>

      <AddExerciseSheet
        visible={showAddExerciseSheet}
        onClose={() => setShowAddExerciseSheet(false)}
        onAddExercise={onAddExercise}
      />
    </View>
  );
}
