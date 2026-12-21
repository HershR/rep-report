import type {
  ExerciseFilterOption,
  ExerciseSearchPage,
  ExerciseSearchRow,
} from "@/features/exercises/types";

/** The list filters Search offers; each maps to a WGER filter in the client. */
export type SearchFilterKind = "categoryIds" | "equipmentIds" | "muscleIds";

/**
 * Everything that decides which results Search shows. Paging is deliberately
 * not part of it: pages belong to the infinite query, which is keyed on this
 * state, so any change here starts again from the first page.
 */
export type ExerciseSearchState = {
  query: string;
  categoryIds: number[];
  equipmentIds: number[];
  muscleIds: number[];
};

export type ExerciseSearchAction =
  | { type: "setQuery"; query: string }
  | { type: "toggleFilter"; filter: SearchFilterKind; id: number }
  | { type: "removeFilter"; filter: SearchFilterKind; id: number }
  | { type: "clearFilters" };

export const INITIAL_EXERCISE_SEARCH_STATE: ExerciseSearchState = {
  query: "",
  categoryIds: [],
  equipmentIds: [],
  muscleIds: [],
};

export function exerciseSearchReducer(
  state: ExerciseSearchState,
  action: ExerciseSearchAction,
): ExerciseSearchState {
  switch (action.type) {
    case "setQuery":
      return state.query === action.query
        ? state
        : { ...state, query: action.query };
    case "toggleFilter": {
      const current = state[action.filter];
      return {
        ...state,
        [action.filter]: current.includes(action.id)
          ? current.filter((id) => id !== action.id)
          : [...current, action.id],
      };
    }
    case "removeFilter": {
      const current = state[action.filter];
      if (!current.includes(action.id)) return state;
      return {
        ...state,
        [action.filter]: current.filter((id) => id !== action.id),
      };
    }
    case "clearFilters":
      return activeFilterCount(state) === 0
        ? state
        : { ...state, categoryIds: [], equipmentIds: [], muscleIds: [] };
  }
}

export function activeFilterCount(
  state: Pick<ExerciseSearchState, SearchFilterKind>,
): number {
  return (
    state.categoryIds.length +
    state.equipmentIds.length +
    state.muscleIds.length
  );
}

export const SEARCH_FILTER_KINDS: readonly SearchFilterKind[] = [
  "categoryIds",
  "equipmentIds",
  "muscleIds",
];

/** What a chip says for an id the options don't know. */
const FILTER_FALLBACK_LABELS: Record<SearchFilterKind, string> = {
  categoryIds: "Category",
  equipmentIds: "Equipment",
  muscleIds: "Muscle",
};

export type ActiveFilterChip = {
  key: string;
  filter: SearchFilterKind;
  id: number;
  label: string;
};

/** One removable chip per selected filter, categories first, in pick order. */
export function activeFilterChips(
  state: Pick<ExerciseSearchState, SearchFilterKind>,
  options: Readonly<Record<SearchFilterKind, readonly ExerciseFilterOption[]>>,
): ActiveFilterChip[] {
  return SEARCH_FILTER_KINDS.flatMap((filter) =>
    state[filter].map((id) => ({
      key: `${filter}-${id}`,
      filter,
      id,
      label:
        options[filter].find((option) => option.id === id)?.name ??
        FILTER_FALLBACK_LABELS[filter],
    })),
  );
}

export type SearchEmptyAction = "clearFilters" | "createCustom";

/**
 * What an empty result list says, for the query and filters that produced
 * it. With filters on, the filters are the likely culprit - telling someone
 * to "type an exercise name" when they've picked three chips is wrong.
 */
export function describeEmptySearch(input: {
  query: string;
  filterCount: number;
}): { message: string; actions: SearchEmptyAction[] } {
  const query = input.query.trim();
  const hasFilters = input.filterCount > 0;

  if (query && hasFilters) {
    return {
      message: `No exercises match "${query}" with these filters.`,
      actions: ["clearFilters", "createCustom"],
    };
  }
  if (hasFilters) {
    return {
      message: "No exercises match these filters.",
      actions: ["clearFilters"],
    };
  }
  if (query) {
    return {
      message: "No exercises found. Try another keyword.",
      actions: ["createCustom"],
    };
  }
  return {
    message: "No exercises found.",
    actions: ["createCustom"],
  };
}

/**
 * Flattens loaded pages into one list and marks saved exercises. WGER pages by
 * offset, so a catalog change between two page loads can repeat a row; the
 * first copy wins (FlashList needs unique keys).
 */
export function mergeSearchPages(
  pages: readonly ExerciseSearchPage[],
  favoriteWgerIds: ReadonlySet<number>,
): ExerciseSearchRow[] {
  const seen = new Set<number>();
  const rows: ExerciseSearchRow[] = [];
  for (const page of pages) {
    for (const exercise of page.items) {
      if (seen.has(exercise.wgerExerciseId)) continue;
      seen.add(exercise.wgerExerciseId);
      rows.push({
        exercise,
        isFavorite: favoriteWgerIds.has(exercise.wgerExerciseId),
      });
    }
  }
  return rows;
}
