import { useLocalSearchParams, useRouter } from "expo-router";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/common";
import { Text } from "@/components/ui/text";
import { AddToWorkoutFooter } from "@/features/exercises/components/detail/AddToWorkoutFooter";
import { ExerciseDetailHeader } from "@/features/exercises/components/detail/ExerciseDetailHeader";
import { ExerciseDetailTabs } from "@/features/exercises/components/detail/ExerciseDetailTabs";
import { ExerciseRecordStrip } from "@/features/exercises/components/detail/ExerciseRecordStrip";
import { ExerciseTags } from "@/features/exercises/components/detail/ExerciseTags";
import { useAddExerciseToWorkout } from "@/features/exercises/hooks/useAddExerciseToWorkout";
import {
  useExerciseDetail,
  type ExerciseDetailSource,
} from "@/features/exercises/hooks/useExerciseDetail";
import { useExerciseSavedState } from "@/features/exercises/hooks/useExerciseSavedState";
import { useTrackingTypePicker } from "@/features/exercises/hooks/useExerciseTrackingType";
import { useExercisePersonalRecords } from "@/features/personal-records/hooks/usePersonalRecords";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";

export default function ExerciseDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    exerciseId: string;
    source?: ExerciseDetailSource;
  }>();

  const {
    exercise,
    localExerciseId,
    isLoading,
    isError,
    isUnavailable,
    refetch,
  } = useExerciseDetail(params.source ?? "wger", params.exerciseId);
  const { canSave, isSaved, toggleSaved } = useExerciseSavedState(exercise);
  const onChangeTrackingType = useTrackingTypePicker(exercise);
  const { addToWorkout, isReady, isAdding, hasActiveWorkout } =
    useAddExerciseToWorkout();
  const { records, isLoading: recordsLoading } = useExercisePersonalRecords(
    localExerciseId ?? undefined,
  );
  const { weightUnit } = useAppSettings();
  const isCustom = exercise?.kind === "local" && exercise.source === "custom";

  return (
    <CustomScreen
      scroll
      contentContainerStyle={{ paddingBottom: 16 }}
      stickyFooter={
        exercise ? (
          <AddToWorkoutFooter
            hasActiveWorkout={hasActiveWorkout}
            disabled={!isReady}
            loading={isAdding}
            onPress={() => void addToWorkout(exercise)}
          />
        ) : null
      }
    >
      <ExerciseDetailHeader
        onBack={() => router.back()}
        bookmark={
          exercise && !isCustom
            ? { isSaved, disabled: !canSave, onToggle: toggleSaved }
            : null
        }
      />

      <Text variant="screenTitle" className="mt-1 text-[27px] leading-tight">
        {exercise?.name ?? "Exercise Detail"}
      </Text>

      {exercise ? <ExerciseTags exercise={exercise} /> : null}

      {isLoading ? <LoadingState className="mt-4" /> : null}

      {isError ? (
        <ErrorState
          className="mt-4"
          title={
            isUnavailable
              ? "This exercise needs a connection"
              : "Couldn't load this exercise"
          }
          message={
            isUnavailable
              ? "Save it while online and it'll open offline from then on."
              : undefined
          }
          onRetry={refetch}
        />
      ) : null}

      {!isLoading && !isError && !exercise ? (
        <EmptyState className="mt-4" message="Exercise not found." />
      ) : null}

      {exercise && localExerciseId && records ? (
        <ExerciseRecordStrip records={records} weightUnit={weightUnit} />
      ) : null}

      {exercise ? (
        <ExerciseDetailTabs
          exercise={exercise}
          localExerciseId={localExerciseId}
          records={records}
          recordsLoading={recordsLoading}
          weightUnit={weightUnit}
          onChangeTrackingType={onChangeTrackingType}
        />
      ) : null}
    </CustomScreen>
  );
}
