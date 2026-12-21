import {
  usePreventRemove,
  type NavigationAction,
} from "@react-navigation/native";
import { format } from "date-fns";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { MoreHorizontal } from "lucide-react-native";
import { useRef, useState } from "react";
import { View } from "react-native";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenHeader,
} from "@/components/common";
import { ConfirmDialog } from "@/components/ConfirmDialog";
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
import { useCompletedWorkoutEditor } from "@/features/workouts/hooks/useCompletedWorkoutEditor";
import { useStartWorkout } from "@/features/workouts/hooks/useStartWorkout";

export default function WorkoutDetailScreen() {
  const params = useLocalSearchParams<{ workoutId: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const startWorkout = useStartWorkout();
  const editor = useCompletedWorkoutEditor(params.workoutId);

  const [showOptions, setShowOptions] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  /** The back action held while the unsaved-changes dialog is open. */
  const pendingActionRef = useRef<NavigationAction | null>(null);
  /**
   * Set just before this screen navigates away on purpose (after a save or a
   * delete). The guard's state only updates on the next render, so without
   * this the deliberate exit would be caught as an unsaved one.
   */
  const leavingRef = useRef(false);

  // usePreventRemove (not a bare beforeRemove listener) also blocks the iOS
  // swipe-back gesture natively, which otherwise drops unsaved edits.
  usePreventRemove(editor.isDirty, ({ data }) => {
    if (leavingRef.current) {
      navigation.dispatch(data.action);
      return;
    }
    pendingActionRef.current = data.action;
    setShowExitModal(true);
  });

  /** Leaves along `action` (or back), past the unsaved-changes guard. */
  const leave = (action: NavigationAction | null) => {
    leavingRef.current = true;
    setIsLeaving(true);
    if (action) navigation.dispatch(action);
    else if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  };

  const onExitModalChange = (open: boolean) => {
    setShowExitModal(open);
    // A back action the user cancelled must never fire later (after a Save).
    if (!open) pendingActionRef.current = null;
  };

  const save = async (): Promise<boolean> => {
    setIsBusy(true);
    // Never throws: failures come back as a result (and the global toast).
    const result = await editor.save();
    setIsBusy(false);
    // The time error is shown in the details sheet.
    if (result === "invalid") setShowOptions(true);
    return result === "saved";
  };

  const onSaveAndLeave = async () => {
    const action = pendingActionRef.current;
    onExitModalChange(false);
    if (await save()) leave(action);
  };

  const onDiscardAndLeave = () => {
    const action = pendingActionRef.current;
    onExitModalChange(false);
    leave(action);
  };

  const onDelete = async () => {
    setIsBusy(true);
    // Before the delete lands: it empties the cache, and the screen should
    // leave rather than flash "no longer exists" or ask about unsaved edits.
    leavingRef.current = true;
    setIsLeaving(true);
    const deleted = await editor.remove().then(
      () => true,
      // Reported by the global mutation toast; stay on the workout.
      () => false,
    );
    setIsBusy(false);
    if (deleted) {
      leave(null);
      return;
    }
    leavingRef.current = false;
    setIsLeaving(false);
  };

  const onRepeat = async () => {
    if (!params.workoutId) return;
    if (editor.isDirty && !(await save())) return;
    startWorkout({ kind: "repeat", sessionId: params.workoutId });
  };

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
    } else if (!editor.isLoading && !isLeaving) {
      body = (
        <EmptyState
          className="flex-1 justify-center"
          message="This workout no longer exists."
          actions={[{ label: "Go back", onPress: () => leave(null) }]}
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

  const endDate = editor.completedAt ? new Date(editor.completedAt) : null;
  const summary = `${endDate ? format(endDate, "PP") : "No date"} · ${Math.round(editor.durationSeconds / 60)} min`;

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
                loading={editor.isSaving || isBusy}
                onPress={() => void save()}
              >
                <Text>Save</Text>
              </Button>
            </>
          }
        />
        <Text variant="meta" className="text-text-3 mt-2">
          {summary.toUpperCase()}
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
        isBusy={editor.isSaving || isBusy}
        onRepeat={() => {
          setShowOptions(false);
          void onRepeat();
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
          void onDelete();
        }}
      />

      <Dialog open={showExitModal} onOpenChange={onExitModalChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Unsaved changes</DialogTitle>
            <DialogDescription>
              Save changes before leaving this workout?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onPress={() => onExitModalChange(false)}>
              <Text>Cancel</Text>
            </Button>
            <Button variant="destructive" onPress={onDiscardAndLeave}>
              <Text>Discard</Text>
            </Button>
            <Button loading={isBusy} onPress={() => void onSaveAndLeave()}>
              <Text>Save</Text>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </CustomScreen>
  );
}
