import {
  usePreventRemove,
  type NavigationAction,
} from "@react-navigation/native";
import { useNavigation } from "expo-router";
import { useRef, useState } from "react";

export type UnsavedChangesGuard = {
  /** Lets the next navigation away through - call it right before navigating
   *  after a successful save or delete. */
  allowLeave: () => void;
  /** A back/swipe was held because of unsaved changes; ask before leaving. */
  isConfirmOpen: boolean;
  confirmDiscard: () => void;
  cancelDiscard: () => void;
};

/**
 * Holds back, swipe-back and any other removal of this screen while it has
 * unsaved changes, so the screen can ask first. The screen's own navigation
 * after a save goes through `allowLeave`.
 */
export function useUnsavedChangesGuard(
  hasUnsavedChanges: boolean,
): UnsavedChangesGuard {
  const navigation = useNavigation();
  const leavingRef = useRef(false);
  const [pendingAction, setPendingAction] = useState<NavigationAction | null>(
    null,
  );

  usePreventRemove(hasUnsavedChanges, ({ data }) => {
    if (leavingRef.current) {
      // React Navigation marks this action as already checked for this
      // screen, so dispatching it again does not loop back here. Deferred so
      // it isn't dispatched from inside the dispatch being held.
      setTimeout(() => navigation.dispatch(data.action), 0);
      return;
    }
    setPendingAction(data.action);
  });

  return {
    allowLeave: () => {
      leavingRef.current = true;
    },
    isConfirmOpen: pendingAction !== null,
    confirmDiscard: () => {
      const action = pendingAction;
      setPendingAction(null);
      if (!action) return;
      leavingRef.current = true;
      navigation.dispatch(action);
    },
    cancelDiscard: () => setPendingAction(null),
  };
}
