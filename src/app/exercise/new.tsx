import { useRef } from "react";
import { useRouter, useLocalSearchParams } from "expo-router";

import { CustomScreen, ScreenHeader } from "@/components/common";
import { Text } from "@/components/ui/text";
import {
  CustomExerciseForm,
  type CustomExerciseFormValues,
} from "@/features/exercises/components/CustomExerciseForm";
import { useCreateCustomExercise } from "@/features/exercises/hooks/useCreateCustomExercise";

export default function NewCustomExerciseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ initialName?: string }>();
  const { createCustomExercise, isCreating } = useCreateCustomExercise();
  /**
   * Set from the first tap until the screen is replaced: the button is enabled
   * again as soon as the insert settles, and a second tap during the transition
   * would create the exercise twice.
   */
  const submittingRef = useRef(false);

  const onSave = async (value: CustomExerciseFormValues) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      const created = await createCustomExercise({
        name: value.name,
        description: value.description.trim() || null,
        category: value.category,
        equipment: value.equipment,
        primaryMuscles: value.primaryMuscles,
        secondaryMuscles: value.secondaryMuscles,
        trackingType: value.trackingType,
      });
      router.replace({
        pathname: "/exercise/[exerciseId]",
        params: { exerciseId: created.id, source: "local" },
      });
    } catch {
      // The global mutation toast reports it; the form stays as typed.
      submittingRef.current = false;
    }
  };

  return (
    <CustomScreen scroll>
      <ScreenHeader title="New custom exercise" />
      <Text variant="body" className="text-text-3 mt-2">
        Add an exercise not found in the exercise library.
      </Text>
      <CustomExerciseForm
        initialName={params.initialName}
        isSaving={isCreating}
        onSave={(value) => void onSave(value)}
      />
    </CustomScreen>
  );
}
