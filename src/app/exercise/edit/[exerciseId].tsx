import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef } from "react";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenHeader,
} from "@/components/common";
import {
  CustomExerciseForm,
  type CustomExerciseFormValues,
} from "@/features/exercises/components/CustomExerciseForm";
import { useUpdateCustomExercise } from "@/features/exercises/hooks/useCustomExerciseActions";
import { useExerciseDetail } from "@/features/exercises/hooks/useExerciseDetail";
import { customExerciseFormValues } from "@/features/exercises/utils/exerciseDetail";

export default function EditCustomExerciseScreen() {
  const router = useRouter();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const { exercise, isLoading, isError, refetch } = useExerciseDetail(
    "local",
    exerciseId,
  );
  const { updateCustomExercise, isUpdating } = useUpdateCustomExercise();
  /** Set from the first tap until the screen leaves, like the create screen. */
  const submittingRef = useRef(false);
  const initialValues = exercise ? customExerciseFormValues(exercise) : null;

  const onSave = async (value: CustomExerciseFormValues) => {
    if (!exerciseId || submittingRef.current) return;
    submittingRef.current = true;
    try {
      await updateCustomExercise({
        id: exerciseId,
        patch: {
          name: value.name,
          description: value.description.trim() || null,
          category: value.category,
          equipment: value.equipment,
          primaryMuscles: value.primaryMuscles,
          secondaryMuscles: value.secondaryMuscles,
          trackingType: value.trackingType,
        },
      });
      router.back();
    } catch {
      // The global mutation toast reports it; the form stays as typed.
      submittingRef.current = false;
    }
  };

  return (
    <CustomScreen scroll>
      <ScreenHeader title="Edit exercise" />
      {isLoading ? (
        <LoadingState className="mt-4" />
      ) : isError ? (
        <ErrorState
          className="mt-4"
          title="Couldn't load this exercise"
          onRetry={refetch}
        />
      ) : initialValues ? (
        <CustomExerciseForm
          initialValues={initialValues}
          exerciseId={exerciseId}
          submitLabel="Save changes"
          isSaving={isUpdating}
          onSave={(value) => void onSave(value)}
        />
      ) : (
        <EmptyState
          className="mt-4"
          message="Only your own custom exercises can be edited."
        />
      )}
    </CustomScreen>
  );
}
