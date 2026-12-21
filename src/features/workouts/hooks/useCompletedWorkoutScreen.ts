import {
  usePreventRemove,
  type NavigationAction,
} from "@react-navigation/native";
import { useNavigation, useRouter } from "expo-router";
import { useRef, useState } from "react";

import {
  useCompletedWorkoutEditor,
  type CompletedWorkoutEditor,
} from "@/features/workouts/hooks/useCompletedWorkoutEditor";
import { useStartWorkout } from "@/features/workouts/hooks/useStartWorkout";
import { completedWorkoutSummary } from "@/features/workouts/utils/workoutSummary";

type CompletedWorkoutScreenOptions = {
  /** Save was refused by validation; the time error is shown in the details sheet. */
  onInvalid: () => void;
};

export type CompletedWorkoutScreen = {
  editor: CompletedWorkoutEditor;
  /** "Mar 4, 2026 · 52 min" - the date and length under the title. */
  summary: string;
  /** A save or delete is running. */
  isBusy: boolean;
  /** Leaving on purpose (after a save or delete): don't flash "no longer exists". */
  isLeaving: boolean;
  /** The unsaved-changes prompt, raised by a back action while the draft is dirty. */
  exitPromptOpen: boolean;
  setExitPromptOpen: (open: boolean) => void;
  /** Saves the draft; true once it's stored. */
  save: () => Promise<boolean>;
  /** Unsaved-changes prompt: save, then carry on with the held back action. */
  saveAndLeave: () => Promise<void>;
  /** Unsaved-changes prompt: drop the edits and carry on. */
  discardAndLeave: () => void;
  /** Deletes the workout and leaves; stays put if the delete fails. */
  remove: () => Promise<void>;
  /** Starts a new workout from this one, saving pending edits first. */
  repeat: () => Promise<void>;
  /** Back (or Home), past the unsaved-changes guard. */
  goBack: () => void;
};

/**
 * Everything the finished-workout screen does beyond drawing: the draft
 * editor, the unsaved-changes guard on leaving, and saving, deleting and
 * repeating around it.
 */
export function useCompletedWorkoutScreen(
  workoutId: string | undefined,
  { onInvalid }: CompletedWorkoutScreenOptions,
): CompletedWorkoutScreen {
  const navigation = useNavigation();
  const router = useRouter();
  const startWorkout = useStartWorkout();
  const editor = useCompletedWorkoutEditor(workoutId);

  const [exitPromptOpen, setExitPromptShown] = useState(false);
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
    setExitPromptShown(true);
  });

  /** Leaves along `action` (or back), past the unsaved-changes guard. */
  const leave = (action: NavigationAction | null) => {
    leavingRef.current = true;
    setIsLeaving(true);
    if (action) navigation.dispatch(action);
    else if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/home");
  };

  const setExitPromptOpen = (open: boolean) => {
    setExitPromptShown(open);
    // A back action the user cancelled must never fire later (after a Save).
    if (!open) pendingActionRef.current = null;
  };

  const save = async (): Promise<boolean> => {
    setIsBusy(true);
    // Never throws: failures come back as a result (and the global toast).
    const result = await editor.save();
    setIsBusy(false);
    if (result === "invalid") onInvalid();
    return result === "saved";
  };

  const saveAndLeave = async () => {
    const action = pendingActionRef.current;
    setExitPromptOpen(false);
    if (await save()) leave(action);
  };

  const discardAndLeave = () => {
    const action = pendingActionRef.current;
    setExitPromptOpen(false);
    leave(action);
  };

  const remove = async () => {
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

  const repeat = async () => {
    if (!workoutId) return;
    if (editor.isDirty && !(await save())) return;
    startWorkout({ kind: "repeat", sessionId: workoutId });
  };

  return {
    editor,
    summary: completedWorkoutSummary(
      editor.completedAt,
      editor.durationSeconds,
    ),
    isBusy,
    isLeaving,
    exitPromptOpen,
    setExitPromptOpen,
    save,
    saveAndLeave,
    discardAndLeave,
    remove,
    repeat,
    goBack: () => leave(null),
  };
}
