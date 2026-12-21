import { useEffect, useState } from "react";

import {
  beginUnitTextEdit,
  changeUnitText,
  endUnitTextEdit,
  unitTextDisplay,
  type UnitTextConfig,
  type UnitTextEditing,
  type UnitTextSettled,
} from "@/features/workouts/utils/unitTextInput";

/**
 * How long a left field keeps showing what was typed while the stored value
 * hasn't caught up. Well past the 400ms edit debounce plus the write, so it
 * only runs out when the write failed - the field then shows what is stored
 * again instead of an unsaved value that looks saved.
 */
const SETTLED_TIMEOUT_MS = 3000;

export type UseUnitTextInputOptions = UnitTextConfig & {
  /** The stored, canonical value (kg, km, seconds...). */
  value: number | null;
  onCommit: (value: number | null) => void;
  /**
   * Also commit while typing, resolved against the focus snapshot. Needed where
   * a save can happen with the field still focused (a button tap doesn't blur
   * it), so the typed value isn't lost.
   */
  commitWhileTyping?: boolean;
};

export type UnitTextInputBindings = {
  value: string;
  onFocus: () => void;
  onChangeText: (text: string) => void;
  onEndEditing: () => void;
};

/**
 * One numeric field over a canonical value, shared by the workout and template
 * set rows. Spread the result onto an `Input`. See `utils/unitTextInput.ts` for
 * the rules; commits happen on `onEndEditing` only (not also on blur and
 * submit, which tripled every write).
 */
export function useUnitTextInput({
  value,
  onCommit,
  commitWhileTyping = false,
  ...config
}: UseUnitTextInputOptions): UnitTextInputBindings {
  const [editing, setEditing] = useState<UnitTextEditing | null>(null);
  const [settled, setSettled] = useState<UnitTextSettled | null>(null);

  // The stored value moved on (the write landed, or something else changed
  // it): the post-edit override has done its job.
  if (settled && settled.basis !== value) setSettled(null);

  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setSettled(null), SETTLED_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [settled]);

  return {
    value: unitTextDisplay(editing, settled, value, config),
    onFocus: () => {
      // Refocused before the last write landed: carry on from what was typed,
      // not the stored value it is about to replace.
      const start = settled && settled.basis === value ? settled.value : value;
      setSettled(null);
      setEditing(beginUnitTextEdit(start, config));
    },
    onChangeText: (raw) => {
      const current = editing ?? beginUnitTextEdit(value, config);
      const next = changeUnitText(current, raw, config, commitWhileTyping);
      setEditing(next.editing);
      if (next.commit) onCommit(next.commit.value);
    },
    onEndEditing: () => {
      if (!editing) return;
      const result = endUnitTextEdit(editing, value, config);
      setEditing(null);
      setSettled(result.settled);
      if (result.commit) onCommit(result.commit.value);
    },
  };
}
