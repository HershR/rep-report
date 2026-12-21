import type { Exercise } from "@/features/exercises/types";
import type { WorkoutTemplate } from "@/features/templates/types";

export type SavedTab = "exercises" | "templates";

/** One FlashList row of the Saved tab: content, or the list's state. */
export type SavedRow =
  | { key: string; kind: "loading" }
  | { key: string; kind: "error"; message: string }
  | { key: string; kind: "empty"; message: string }
  | { key: string; kind: "exercise"; exercise: Exercise }
  | { key: string; kind: "template"; template: WorkoutTemplate };

export type SavedListState<T> = {
  items: readonly T[];
  isLoading: boolean;
  error: Error | null;
};

type ListCopy = { error: string; empty: string };

function listRows<T>(
  prefix: string,
  state: SavedListState<T>,
  copy: ListCopy,
  toRow: (item: T) => SavedRow,
): SavedRow[] {
  if (state.isLoading) return [{ key: `${prefix}-loading`, kind: "loading" }];
  if (state.error) {
    return [{ key: `${prefix}-error`, kind: "error", message: copy.error }];
  }
  if (state.items.length === 0) {
    return [{ key: `${prefix}-empty`, kind: "empty", message: copy.empty }];
  }
  return state.items.map(toRow);
}

export function savedExerciseRows(state: SavedListState<Exercise>): SavedRow[] {
  return listRows(
    "exercises",
    state,
    {
      error: "Could not load saved exercises.",
      empty: "No saved exercises yet. Search and tap Favorite.",
    },
    (exercise) => ({
      key: `exercise-${exercise.id}`,
      kind: "exercise",
      exercise,
    }),
  );
}

export function savedTemplateRows(
  state: SavedListState<WorkoutTemplate>,
): SavedRow[] {
  return listRows(
    "templates",
    state,
    {
      error: "Could not load templates.",
      empty: "No workout templates yet. Create one to start faster.",
    },
    (template) => ({
      key: `template-${template.id}`,
      kind: "template",
      template,
    }),
  );
}

/** The count a tab shows, once its list has loaded. */
export function savedListCount<T>(
  state: SavedListState<T>,
): number | undefined {
  return state.isLoading || state.error ? undefined : state.items.length;
}
