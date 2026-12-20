/**
 * The state machine behind `useUnitTextInput`: a text field editing a stored
 * (canonical) number shown in a display unit. Pure, so the rules are tested
 * without rendering anything.
 *
 * - Focus snapshots the stored value. Every parse while the field is focused
 *   resolves against that snapshot, never against a value derived from the
 *   text being typed - re-deriving it per keystroke is how 60 kg drifted to
 *   60.0012 kg.
 * - Each distinct value is committed once: an unchanged field writes nothing,
 *   and an empty one commits null, never 0.
 * - After the field is left, the committed text stays on screen until the
 *   stored value moves, so a write still in flight doesn't flash the old value.
 */

export type UnitTextEditing = {
  text: string;
  /** The stored value when the field was focused. */
  snapshot: number | null;
  /** The last value handed to `onCommit` during this edit (starts at the snapshot). */
  committed: number | null;
};

export type UnitTextSettled = {
  /** The stored value when the field was left; the override lasts while it holds. */
  basis: number | null;
  value: number | null;
};

export type UnitTextConfig = {
  toText: (value: number | null) => string;
  parse: (text: string, snapshot: number | null) => number | null;
  /** Reformats raw input as it is typed (e.g. duration digits into h:mm:ss). */
  formatText?: (text: string) => string;
};

export function beginUnitTextEdit(
  value: number | null,
  config: UnitTextConfig,
): UnitTextEditing {
  return { text: config.toText(value), snapshot: value, committed: value };
}

/**
 * New text for the focused field. With `commitWhileTyping`, also returns the
 * value to commit when it differs from what was last committed, so a save that
 * happens with the field still focused sees what was typed.
 */
export function changeUnitText(
  editing: UnitTextEditing,
  raw: string,
  config: UnitTextConfig,
  commitWhileTyping: boolean,
): { editing: UnitTextEditing; commit: { value: number | null } | null } {
  const text = config.formatText ? config.formatText(raw) : raw;
  if (!commitWhileTyping) {
    return { editing: { ...editing, text }, commit: null };
  }
  const value = config.parse(text, editing.snapshot);
  if (value === editing.committed) {
    return { editing: { ...editing, text }, commit: null };
  }
  return { editing: { ...editing, text, committed: value }, commit: { value } };
}

/**
 * Leaving the field: the final value, committed only if it differs from what
 * was last committed, and the override to show until `storedValue` moves.
 */
export function endUnitTextEdit(
  editing: UnitTextEditing,
  storedValue: number | null,
  config: UnitTextConfig,
): {
  commit: { value: number | null } | null;
  settled: UnitTextSettled | null;
} {
  const value = config.parse(editing.text, editing.snapshot);
  const commit = value === editing.committed ? null : { value };
  const settled = value === storedValue ? null : { basis: storedValue, value };
  return { commit, settled };
}

/** What the field shows right now. */
export function unitTextDisplay(
  editing: UnitTextEditing | null,
  settled: UnitTextSettled | null,
  storedValue: number | null,
  config: UnitTextConfig,
): string {
  if (editing) return editing.text;
  if (settled && settled.basis === storedValue)
    return config.toText(settled.value);
  return config.toText(storedValue);
}
