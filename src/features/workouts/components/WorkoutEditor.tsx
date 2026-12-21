import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { EmptyState } from "@/components/common";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { AddSavedExerciseSheet } from "@/features/templates/components/AddSavedExerciseSheet";
import { SetEntrySheet } from "@/features/workouts/components/SetEntrySheet";
import { WorkoutExerciseBlock } from "@/features/workouts/components/WorkoutExerciseBlock";
import type {
  WorkoutEditorActions,
  WorkoutSessionExerciseWithDetails,
} from "@/features/workouts/types";
import {
  buildSetEntryTarget,
  resolveSetEntry,
  type SetEntryTarget,
} from "@/features/workouts/utils/setEntry";
import { findSetLocation } from "@/features/workouts/utils/findSet";

type PendingDelete =
  | { kind: "set"; setId: string }
  | { kind: "exercise"; id: string; name: string; loggedSets: number };

type WorkoutEditorProps = {
  exercises: WorkoutSessionExerciseWithDetails[];
  actions: WorkoutEditorActions;
  /** Logging a set starts the rest timer here (the live workout, rest on). */
  logStartsRest: boolean;
  /**
   * Ask before deleting logged sets. The live workout deletes for good at
   * once; the history editor's deletes are only a draft until Save, and
   * leaving offers to discard them.
   */
  confirmDeletes: boolean;
  /** Below the "Add exercise" button (e.g. the live workout's cancel). */
  footer?: ReactNode;
};

/**
 * The one workout editor, shared by the live workout and the history editor:
 * exercise blocks, the keypad sheet (log or edit), adding exercises and
 * deleting sets. What an edit does - write straight through, or change a
 * draft - comes from `actions`.
 */
export function WorkoutEditor({
  exercises,
  actions,
  logStartsRest,
  confirmDeletes,
  footer,
}: WorkoutEditorProps) {
  const { weightUnit, distanceUnit } = useAppSettings();
  const { favorites } = useFavoriteExercises();
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [entryTarget, setEntryTarget] = useState<SetEntryTarget | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );

  const requestDeleteSet = (setId: string) => {
    const logged = findSetLocation(exercises, setId)?.set.isCompleted ?? false;
    if (confirmDeletes && logged) setPendingDelete({ kind: "set", setId });
    else actions.deleteSet(setId);
  };

  const requestRemoveExercise = (id: string) => {
    const exercise = exercises.find((item) => item.id === id);
    const loggedSets =
      exercise?.sets.filter((set) => set.isCompleted).length ?? 0;
    if (confirmDeletes && exercise && loggedSets > 0) {
      setPendingDelete({
        kind: "exercise",
        id,
        name: exercise.exercise.name,
        loggedSets,
      });
    } else {
      actions.removeExercise(id);
    }
  };

  const confirmPendingDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "set") actions.deleteSet(pendingDelete.setId);
    else actions.removeExercise(pendingDelete.id);
    setPendingDelete(null);
  };

  const moveExercise = actions.moveExercise;

  return (
    <>
      {/* Exercises are the focus — they scroll, everything else is chrome. */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {exercises.length === 0 ? (
          <EmptyState message="No exercises yet. Add one below to get started." />
        ) : (
          exercises.map((workoutExercise, index) => (
            <View key={workoutExercise.id} className="gap-3">
              {index > 0 ? <Separator /> : null}
              <WorkoutExerciseBlock
                workoutExercise={workoutExercise}
                weightUnit={weightUnit}
                distanceUnit={distanceUnit}
                onAddSet={actions.addSet}
                onRemoveExercise={requestRemoveExercise}
                onEditValue={(setId, field) =>
                  setEntryTarget(
                    buildSetEntryTarget(exercises, setId, field, weightUnit),
                  )
                }
                onEditValues={actions.editSet}
                onToggleCompleted={(setId, isCompleted) =>
                  actions.setCompleted(setId, isCompleted)
                }
                onDeleteSet={requestDeleteSet}
                onMoveUp={
                  moveExercise
                    ? () => moveExercise(index, index - 1)
                    : undefined
                }
                onMoveDown={
                  moveExercise
                    ? () => moveExercise(index, index + 1)
                    : undefined
                }
                canMoveUp={index > 0}
                canMoveDown={index < exercises.length - 1}
              />
            </View>
          ))
        )}

        <Button
          variant="outline"
          className="mt-2"
          onPress={() => setShowAddExercise(true)}
        >
          <Text>Add exercise</Text>
        </Button>

        {footer}
      </ScrollView>

      <SetEntrySheet
        target={entryTarget}
        weightUnit={weightUnit}
        logStartsRest={logStartsRest}
        onClose={() => setEntryTarget(null)}
        onCommit={(target, text, action) => {
          const values = resolveSetEntry(text, target, weightUnit);
          if (action === "log")
            actions.setCompleted(target.setId, true, values);
          else (actions.saveSet ?? actions.editSet)(target.setId, values);
          setEntryTarget(null);
        }}
      />

      <AddSavedExerciseSheet
        visible={showAddExercise}
        favorites={favorites}
        onClose={() => setShowAddExercise(false)}
        onAddExercise={(exercise) => {
          setShowAddExercise(false);
          actions.addExercise(exercise);
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={
          pendingDelete?.kind === "exercise"
            ? `Remove ${pendingDelete.name}?`
            : "Delete this set?"
        }
        description={
          pendingDelete?.kind === "exercise"
            ? `Its ${pendingDelete.loggedSets} logged set${pendingDelete.loggedSets === 1 ? "" : "s"} will be deleted. This can't be undone.`
            : "This set is already logged. Deleting it can't be undone."
        }
        confirmLabel={pendingDelete?.kind === "exercise" ? "Remove" : "Delete"}
        destructive
        onConfirm={confirmPendingDelete}
      />
    </>
  );
}
