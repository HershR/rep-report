import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, MoreHorizontal } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { CustomScreen, ErrorState, LoadingState } from "@/components/common";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useAppSettings } from "@/features/profile/hooks/useAppSettings";
import { RestTimerBar } from "@/features/workouts/components/RestTimerBar";
import { WorkoutEditor } from "@/features/workouts/components/WorkoutEditor";
import {
  useActiveWorkoutBootstrap,
  type ActiveWorkoutParams,
} from "@/features/workouts/hooks/useActiveWorkoutBootstrap";
import { useActiveWorkoutEditor } from "@/features/workouts/hooks/useActiveWorkoutEditor";
import {
  formatElapsed,
  useElapsedSeconds,
} from "@/features/workouts/hooks/useElapsedSeconds";
import { useRestTimer } from "@/features/workouts/hooks/useRestTimer";
import { summarizeWorkoutSets } from "@/features/workouts/setMetrics";
import { toDisplayWeight } from "@/lib/units";

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<ActiveWorkoutParams>();
  const { weightUnit, restTimerEnabled, restTimerDefaultSeconds } =
    useAppSettings();
  const rest = useRestTimer();
  const [showOptions, setShowOptions] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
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
  const elapsedSeconds = useElapsedSeconds(workout?.startedAt);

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

  const totals = summarizeWorkoutSets(workout.exercises);
  const incompleteSetCount = totals.total - totals.done;
  const emptyExerciseCount = workout.exercises.filter(
    (exercise) => exercise.sets.length === 0,
  ).length;
  const cleanupParts: string[] = [];
  if (incompleteSetCount > 0)
    cleanupParts.push(plural(incompleteSetCount, "unmarked set"));
  if (emptyExerciseCount > 0)
    cleanupParts.push(plural(emptyExerciseCount, "empty exercise"));
  const cleanupSummary = `This workout has ${cleanupParts.join(" and ")}.`;

  const closeOptions = () => {
    // Committed on close as well as on submit: swiping the sheet away used to
    // drop a rename that was never blurred.
    editor.rename(nameDraft);
    setShowOptions(false);
  };

  const onFinishPressed = async () => {
    if (workout.exercises.length === 0) {
      setNoExerciseAlertOpen(true);
      return;
    }
    if (incompleteSetCount === 0 && emptyExerciseCount === 0) {
      await editor.finish(false);
      return;
    }
    // Write any just-typed values before asking, so "keep everything" keeps them.
    if (await editor.flushPendingEdits()) setCleanupDialogOpen(true);
  };

  return (
    <CustomScreen
      stickyFooter={
        <>
          <RestTimerBar
            isResting={rest.isResting}
            remainingSeconds={rest.remainingSeconds}
            totalSeconds={rest.totalSeconds}
            defaultSeconds={restTimerDefaultSeconds}
            onStart={(seconds) => rest.startRest(seconds)}
            onAddTime={(delta) => rest.addTime(delta)}
            onSkip={() => rest.skipRest()}
          />
          <View className="border-border bg-surface-sunken flex-row items-center gap-5 border-t px-5 pt-3.5 pb-5">
            <View className="gap-1">
              <Text variant="microLabel">ELAPSED</Text>
              <Text variant="numeral" className="text-[17px]">
                {formatElapsed(elapsedSeconds)}
              </Text>
            </View>
            <View className="gap-1">
              <Text variant="microLabel">VOLUME</Text>
              <Text variant="numeral" className="text-[17px]">
                {Math.round(
                  toDisplayWeight(totals.volumeKg, weightUnit),
                ).toLocaleString()}
              </Text>
            </View>
            <View className="flex-1" />
            <Button onPress={() => void onFinishPressed()}>
              <Text>Finish</Text>
            </Button>
          </View>
        </>
      }
    >
      {/* Header carries identity and position; actions live in the bottom bar. */}
      <View className="-mx-2 flex-row items-center gap-1 pb-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          accessibilityLabel="Hide workout"
          onPress={dismiss}
        >
          <Icon as={ChevronLeft} className="text-foreground" />
        </Button>
        <View className="flex-1 items-center">
          <Text variant="cardTitle" numberOfLines={1} className="text-[16px]">
            {workout.name}
          </Text>
          <Text variant="microLabel" className="mt-0.5">
            {totals.done} OF {totals.total} SETS
          </Text>
        </View>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          accessibilityLabel="Workout options"
          onPress={() => {
            setNameDraft(workout.name);
            setShowOptions(true);
          }}
        >
          <Icon as={MoreHorizontal} className="text-foreground" />
        </Button>
      </View>

      {/* How far through the session you are, at a glance. */}
      <View className="bg-surface-raised -mx-4 h-[3px]">
        <View
          className="bg-primary h-full"
          style={{
            width: `${totals.total ? (totals.done / totals.total) * 100 : 0}%`,
          }}
        />
      </View>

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

      {/* Options: rename the in-progress workout. */}
      <Sheet
        open={showOptions}
        onOpenChange={(open) => {
          if (open) setShowOptions(true);
          else closeOptions();
        }}
      >
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Workout options</SheetTitle>
          </SheetHeader>
          <View className="gap-2">
            <Label>Name</Label>
            <Input
              value={nameDraft}
              onChangeText={setNameDraft}
              onSubmitEditing={closeOptions}
              returnKeyType="done"
              placeholder="Workout"
            />
          </View>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={noExerciseAlertOpen}
        onOpenChange={setNoExerciseAlertOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Add at least one exercise</AlertDialogTitle>
            <AlertDialogDescription>
              Workout needs one exercise before completing.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button onPress={() => setNoExerciseAlertOpen(false)}>
              <Text>OK</Text>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cleanupDialogOpen} onOpenChange={setCleanupDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clean up before finishing?</AlertDialogTitle>
            <AlertDialogDescription>
              {`${cleanupSummary} Discard them, or keep everything?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="outline"
              onPress={() => setCleanupDialogOpen(false)}
            >
              <Text>Cancel</Text>
            </Button>
            <Button
              variant="destructive"
              onPress={() => {
                setCleanupDialogOpen(false);
                void editor.finish(true);
              }}
            >
              <Text>Discard</Text>
            </Button>
            <Button
              onPress={() => {
                setCleanupDialogOpen(false);
                void editor.finish(false);
              }}
            >
              <Text>Keep everything</Text>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
