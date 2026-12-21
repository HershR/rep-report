import { zodResolver } from "@hookform/resolvers/zod";
import {
  Controller,
  useForm,
  useWatch,
  type FieldErrors,
} from "react-hook-form";
import { useState } from "react";
import { View } from "react-native";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { ChoiceChip } from "@/components/common";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { TRACKING_TYPES, type TrackingType } from "@/db/schema";
import {
  isDurationTracked,
  resolveTrackingType,
  TRACKING_TYPE_OPTIONS,
} from "@/features/exercises/tracking";
import { useExerciseWithSameName } from "@/features/exercises/hooks/useLibraryExercises";
import type { ExerciseFilterOption } from "@/features/exercises/types";
import { WGER_FILTER_OPTIONS } from "@/services/wger/mappers";

/** The same names Search filters on and saved WGER exercises store. */
function optionNames(options: readonly ExerciseFilterOption[]): string[] {
  return Array.from(new Set(options.map((option) => option.name)));
}

/**
 * The options with any already-chosen name they lack put first, so editing an
 * exercise saved under an older name still shows (and can clear) it.
 */
function withChosen(options: readonly string[], chosen: readonly string[]) {
  const extra = chosen.filter((name) => name && !options.includes(name));
  return extra.length > 0 ? [...new Set(extra), ...options] : options;
}

const CATEGORY_OPTIONS = optionNames(WGER_FILTER_OPTIONS.categoryIds);
const EQUIPMENT_OPTIONS = optionNames(WGER_FILTER_OPTIONS.equipmentIds);
const MUSCLE_OPTIONS = optionNames(WGER_FILTER_OPTIONS.muscleIds);

const customExerciseFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  description: z.string(),
  category: z.string().min(1, "Pick a category"),
  equipment: z.array(z.string()),
  primaryMuscles: z.array(z.string()),
  secondaryMuscles: z.array(z.string()),
  /** The user's explicit pick; null follows the category. */
  trackingType: z.enum(TRACKING_TYPES).nullable(),
});

type CustomExerciseFormFields = z.infer<typeof customExerciseFormSchema>;

export type CustomExerciseFormValues = Omit<
  CustomExerciseFormFields,
  "trackingType"
> & { trackingType: TrackingType };

type CustomExerciseFormProps = {
  /** A new exercise's name, typed in Search before getting here. */
  initialName?: string;
  /** An existing exercise to edit; read once, on mount. */
  initialValues?: CustomExerciseFormValues;
  /** The id of the exercise being edited, which doesn't count as a duplicate. */
  exerciseId?: string;
  submitLabel?: string;
  isSaving?: boolean;
  onSave: (value: CustomExerciseFormValues) => void;
};

function getErrorMessage(
  errors: FieldErrors<CustomExerciseFormFields>,
): string | null {
  return errors.name?.message ?? errors.category?.message ?? null;
}

export function CustomExerciseForm({
  initialName,
  initialValues,
  exerciseId,
  submitLabel = "Create exercise",
  isSaving = false,
  onSave,
}: CustomExerciseFormProps) {
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomExerciseFormFields>({
    resolver: zodResolver(customExerciseFormSchema),
    defaultValues: initialValues ?? {
      name: initialName ?? "",
      description: "",
      category: "",
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      trackingType: null,
    },
  });
  // From the values loaded, not the live ones, so chips don't jump around.
  const [options] = useState(() => ({
    category: withChosen(CATEGORY_OPTIONS, [initialValues?.category ?? ""]),
    equipment: withChosen(EQUIPMENT_OPTIONS, initialValues?.equipment ?? []),
    primaryMuscles: withChosen(
      MUSCLE_OPTIONS,
      initialValues?.primaryMuscles ?? [],
    ),
    secondaryMuscles: withChosen(
      MUSCLE_OPTIONS,
      initialValues?.secondaryMuscles ?? [],
    ),
  }));
  const name = useWatch({ control, name: "name" });
  const sameName = useExerciseWithSameName(name, exerciseId);
  const category = useWatch({ control, name: "category" });
  const explicitTrackingType = useWatch({ control, name: "trackingType" });
  const trackingTypeHint = isDurationTracked(
    resolveTrackingType(category, explicitTrackingType),
  )
    ? "Sets are logged as time and distance."
    : "Sets are logged as reps and weight.";

  const onSubmit = handleSubmit((value) =>
    onSave({
      ...value,
      trackingType: resolveTrackingType(value.category, value.trackingType),
    }),
  );
  const errorMessage = getErrorMessage(errors);

  return (
    <View className="mt-4 gap-4 pb-8">
      <View className="gap-2">
        <Label>Name</Label>
        <Controller
          control={control}
          name="name"
          render={({ field: { value, onChange } }) => (
            <Input
              value={value}
              onChangeText={onChange}
              placeholder="Exercise name"
            />
          )}
        />
        {sameName ? (
          <Text variant="body" className="text-text-2 text-sm">
            You already have an exercise called {sameName.name}.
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
            />
          )}
        />
      </View>

      <View className="gap-2">
        <Label>Category</Label>
        <Controller
          control={control}
          name="category"
          render={({ field: { value, onChange } }) => (
            <View className="flex-row flex-wrap gap-2">
              {options.category.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={value === option}
                  onPress={() => onChange(option)}
                />
              ))}
            </View>
          )}
        />
      </View>

      <View className="gap-2">
        <Label>Track as</Label>
        <Controller
          control={control}
          name="trackingType"
          render={({ field: { value, onChange } }) => {
            const current = resolveTrackingType(category, value);
            return (
              <View className="flex-row flex-wrap gap-2">
                {TRACKING_TYPE_OPTIONS.map((option) => (
                  <ChoiceChip
                    key={option.value}
                    label={option.label}
                    selected={current === option.value}
                    onPress={() => onChange(option.value)}
                  />
                ))}
              </View>
            );
          }}
        />
        <Text variant="body" className="text-text-3 text-sm">
          {trackingTypeHint}
        </Text>
      </View>

      <View className="gap-2">
        <Label>Equipment (optional)</Label>
        <Controller
          control={control}
          name="equipment"
          render={({ field: { value, onChange } }) => (
            <View className="flex-row flex-wrap gap-2">
              {options.equipment.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={value.includes(option)}
                  onPress={() =>
                    onChange(
                      value.includes(option)
                        ? value.filter((item) => item !== option)
                        : [...value, option],
                    )
                  }
                />
              ))}
            </View>
          )}
        />
      </View>

      <View className="gap-2">
        <Label>Primary muscles (optional)</Label>
        <Controller
          control={control}
          name="primaryMuscles"
          render={({ field: { value, onChange } }) => (
            <View className="flex-row flex-wrap gap-2">
              {options.primaryMuscles.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={value.includes(option)}
                  onPress={() =>
                    onChange(
                      value.includes(option)
                        ? value.filter((item) => item !== option)
                        : [...value, option],
                    )
                  }
                />
              ))}
            </View>
          )}
        />
      </View>

      <View className="gap-2">
        <Label>Secondary muscles (optional)</Label>
        <Controller
          control={control}
          name="secondaryMuscles"
          render={({ field: { value, onChange } }) => (
            <View className="flex-row flex-wrap gap-2">
              {options.secondaryMuscles.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={value.includes(option)}
                  onPress={() =>
                    onChange(
                      value.includes(option)
                        ? value.filter((item) => item !== option)
                        : [...value, option],
                    )
                  }
                />
              ))}
            </View>
          )}
        />
      </View>

      {errorMessage ? (
        <Text className="text-destructive text-sm">{errorMessage}</Text>
      ) : null}

      <Button loading={isSaving} onPress={() => void onSubmit()}>
        <Text>{submitLabel}</Text>
      </Button>
    </View>
  );
}
