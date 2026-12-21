import { useLocalSearchParams } from "expo-router";
import { MoreHorizontal } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenHeader,
} from "@/components/common";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { WorkoutDetailsSheet } from "@/features/workouts/components/WorkoutDetailsSheet";
import { WorkoutEditor } from "@/features/workouts/components/WorkoutEditor";
import { useCompletedWorkoutScreen } from "@/features/workouts/hooks/useCompletedWorkoutScreen";

export default function WorkoutDetailScreen() {
  const params = useLocalSearchParams<{ workoutId: string }>();
  const [showOptions, setShowOptions] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const screen = useCompletedWorkoutScreen(params.workoutId, {
    onInvalid: () => setShowOptions(true),
  });
  const { editor } = screen;

  if (!editor.workoutSession) {
    let body = <LoadingState className="flex-1 justify-center" />;
    if (editor.loadError) {
      body = (
        <ErrorState
          className="flex-1 justify-center"
          title="Couldn't load this workout"
          onRetry={editor.reload}
        />
      );
    } else if (!editor.isLoading && !screen.isLeaving) {
      body = (
        <EmptyState
          className="flex-1 justify-center"
          message="This workout no longer exists."
          actions={[{ label: "Go back", onPress: screen.goBack }]}
        />
      );
    }
    return (
      <CustomScreen>
        <ScreenHeader title="Workout" />
        {body}
      </CustomScreen>
    );
  }

  return (
    <CustomScreen>
      {/* Fixed header: back + name, options and Save trailing, summary below. */}
      <View className="pb-3">
        <ScreenHeader
          title={editor.name.trim() ? editor.name : "Workout"}
          right={
            <>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                accessibilityLabel="Workout options"
                onPress={() => setShowOptions(true)}
              >
                <Icon as={MoreHorizontal} className="text-foreground" />
              </Button>
              <Button
                size="sm"
                loading={editor.isSaving}
                onPress={() => void screen.save()}
              >
                <Text>Save</Text>
              </Button>
            </>
          }
        />
        <Text variant="meta" className="text-text-3 mt-2">
          {screen.summary.toUpperCase()}
        </Text>
      </View>

      <WorkoutEditor
        exercises={editor.exercises}
        actions={editor.actions}
        logStartsRest={false}
        confirmDeletes={false}
      />

      <WorkoutDetailsSheet
        open={showOptions}
        onOpenChange={setShowOptions}
        control={editor.control}
        startedAt={editor.startedAt}
        completedAt={editor.completedAt}
        durationSeconds={editor.durationSeconds}
        timeError={editor.errors.completedAt?.message}
        onChangeDay={editor.setDay}
        onChangeStartTime={editor.setStartTime}
        onChangeEndTime={editor.setEndTime}
        onChangeTotalMinutes={editor.setTotalMinutes}
        isBusy={editor.isSaving}
        onRepeat={() => {
          setShowOptions(false);
          void screen.repeat();
        }}
        onDelete={() => {
          setShowOptions(false);
          setShowDeleteConfirm(true);
        }}
      />

      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete workout?"
        description="This will permanently remove this completed workout."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setShowDeleteConfirm(false);
          void screen.remove();
        }}
      />

      <Dialog
        open={screen.exitPromptOpen}
        onOpenChange={screen.setExitPromptOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unsaved changes</DialogTitle>
            <DialogDescription>
              Save changes before leaving this workout?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onPress={() => screen.setExitPromptOpen(false)}
            >
              <Text>Cancel</Text>
            </Button>
            <Button variant="destructive" onPress={screen.discardAndLeave}>
              <Text>Discard</Text>
            </Button>
            <Button
              loading={editor.isSaving}
              onPress={() => void screen.saveAndLeave()}
            >
              <Text>Save</Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CustomScreen>
  );
}
