import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";

import { CustomScreen, ErrorState, LoadingState } from "@/components/common";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { ActiveWorkoutFooter } from "@/features/workouts/components/ActiveWorkoutFooter";
import { ActiveWorkoutHeader } from "@/features/workouts/components/ActiveWorkoutHeader";
import {
  FinishCleanupDialog,
  NoExercisesAlert,
} from "@/features/workouts/components/FinishWorkoutDialogs";
import { WorkoutEditor } from "@/features/workouts/components/WorkoutEditor";
import { WorkoutOptionsSheet } from "@/features/workouts/components/WorkoutOptionsSheet";
import {
  useActiveWorkoutBootstrap,
  type ActiveWorkoutParams,
} from "@/features/workouts/hooks/useActiveWorkoutBootstrap";
import { useActiveWorkoutEditor } from "@/features/workouts/hooks/useActiveWorkoutEditor";

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<ActiveWorkoutParams>();
  const { weightUnit, restTimerEnabled, restTimerDefaultSeconds } =
    useAppSettings();
  const [showOptions, setShowOptions] = useState(false);
  const [cleanupDialogOpen, setCleanupDialogOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [noExerciseAlertOpen, setNoExerciseAlertOpen] = useState(false);

  /** Closes the active-workout modal, falling back to Home if it's the root. */
  const dismiss = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  };

  const { workout, loadError, reload, startError, retryStart } =
    useActiveWorkoutBootstrap(params, dismiss);
  const editor = useActiveWorkoutEditor(workout, {
    weightUnit,
    restTimerEnabled,
    restTimerDefaultSeconds,
    onEnded: dismiss,
  });

  if (!workout) {
    return (
      <CustomScreen>
        {loadError ? (
          <ErrorState title="Couldn't load this workout" onRetry={reload} />
        ) : startError ? (
          <ErrorState
            title="Couldn't start the workout"
            message="Nothing was saved. Try again, or go back."
            onRetry={retryStart}
            actions={[{ label: "Go back", onPress: dismiss }]}
          />
        ) : (
          <LoadingState />
        )}
      </CustomScreen>
    );
  }

  const onFinishPressed = async () => {
    const next = await editor.requestFinish();
    if (next === "needs-exercise") setNoExerciseAlertOpen(true);
    else if (next === "confirm-cleanup") setCleanupDialogOpen(true);
  };

  return (
    <CustomScreen
      stickyFooter={
        <ActiveWorkoutFooter
          startedAt={workout.startedAt}
          volumeKg={editor.totals.volumeKg}
          weightUnit={weightUnit}
          restTimerDefaultSeconds={restTimerDefaultSeconds}
          onFinish={() => void onFinishPressed()}
        />
      }
    >
      <ActiveWorkoutHeader
        name={workout.name}
        totals={editor.totals}
        onHide={dismiss}
        onOpenOptions={() => setShowOptions(true)}
      />

      <WorkoutEditor
        exercises={workout.exercises}
        actions={editor.actions}
        logStartsRest={restTimerEnabled}
        confirmDeletes
        footer={
          <Button
            variant="ghost"
            className="mt-4"
            onPress={() => setCancelConfirmOpen(true)}
          >
            <Text className="text-destructive">Cancel workout</Text>
          </Button>
        }
      />

      <WorkoutOptionsSheet
        open={showOptions}
        name={workout.name}
        onOpen={() => setShowOptions(true)}
        onClose={(name) => {
          editor.rename(name);
          setShowOptions(false);
        }}
      />

      <NoExercisesAlert
        open={noExerciseAlertOpen}
        onOpenChange={setNoExerciseAlertOpen}
      />

      <FinishCleanupDialog
        open={cleanupDialogOpen}
        onOpenChange={setCleanupDialogOpen}
        summary={editor.cleanup.summary}
        onDiscard={() => void editor.finish(true)}
        onKeep={() => void editor.finish(false)}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Cancel this workout?"
        description="This will discard the entire session — nothing will be saved. This can't be undone."
        confirmLabel="Cancel workout"
        destructive
        onConfirm={() => {
          setCancelConfirmOpen(false);
          void editor.discard();
        }}
      />
    </CustomScreen>
  );
}
