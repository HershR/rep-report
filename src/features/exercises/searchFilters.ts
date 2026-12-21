import type {
  Exercise,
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

/** Lower-cased words of a query; an exercise matches when its name has them all. */
function queryWords(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether a name contains every word of the query, in any order and case. */
export function nameMatchesQuery(name: string, query: string): boolean {
  const lowerName = name.toLowerCase();
  return queryWords(query).every((word) => lowerName.includes(word));
}

/**
 * The user's own exercises that match Search's query and filters, in their
 * order. Local rows store names, not WGER ids, so each selected filter id is
 * resolved through the same options the chips use. Like WGER: any of the
 * picked values within a filter, every filter at once, and muscles match
 * primary muscles.
 */
export function filterLibraryExercises(
  exercises: readonly Exercise[],
  state: ExerciseSearchState,
  options: Readonly<Record<SearchFilterKind, readonly ExerciseFilterOption[]>>,
): Exercise[] {
  const namesOf = (filter: SearchFilterKind): ReadonlySet<string> =>
    new Set(
      state[filter].flatMap((id) => {
        const name = options[filter].find((option) => option.id === id)?.name;
        return name ? [name] : [];
      }),
    );
  const categories = namesOf("categoryIds");
  const equipment = namesOf("equipmentIds");
  const muscles = namesOf("muscleIds");
  const anyOf = (picked: ReadonlySet<string>, values: readonly string[]) =>
    picked.size === 0 || values.some((value) => picked.has(value));

  return exercises.filter(
    (exercise) =>
      nameMatchesQuery(exercise.name, state.query) &&
      anyOf(categories, exercise.category ? [exercise.category] : []) &&
      anyOf(equipment, exercise.equipment) &&
      anyOf(muscles, exercise.primaryMuscles),
  );
}

/** How many of the user's own matches Search shows before "Show all". */
export const LOCAL_PREVIEW_COUNT = 3;

/** One row of Search's list: section headers, local and WGER exercises. */
export type SearchListRow =
  | { kind: "header"; key: string; label: string }
  | { kind: "local"; key: string; exercise: Exercise; isFavorite: boolean }
  | { kind: "showAllLocal"; key: string; hiddenCount: number }
  | { kind: "remote"; key: string; row: ExerciseSearchRow };

/**
 * Search's list: "Your exercises" (a preview of `LOCAL_PREVIEW_COUNT` unless
 * expanded) above the WGER results. Without local matches there is only the
 * WGER list, headed by its count as before. `remote` is null when WGER has
 * nothing to show (loading, offline, failed or empty); the screen says why
 * below the list.
 */
export function buildSearchListRows(input: {
  local: readonly Exercise[];
  favoriteWgerIds: ReadonlySet<number> | undefined;
  localExpanded: boolean;
  remote: { rows: readonly ExerciseSearchRow[]; total: number } | null;
}): SearchListRow[] {
  const { local, favoriteWgerIds, localExpanded, remote } = input;
  const rows: SearchListRow[] = [];

  if (local.length > 0) {
    rows.push({
      kind: "header",
      key: "header-local",
      label: `YOUR EXERCISES · ${local.length}`,
    });
    const shown = localExpanded ? local : local.slice(0, LOCAL_PREVIEW_COUNT);
    for (const exercise of shown) {
      rows.push({
        kind: "local",
        key: `local-${exercise.id}`,
        exercise,
        // The ids query flips at once on a tap; the row's own flag only
        // after the write.
        isFavorite:
          exercise.wgerExerciseId !== null && favoriteWgerIds
            ? favoriteWgerIds.has(exercise.wgerExerciseId)
            : exercise.isFavorite,
      });
    }
    if (shown.length < local.length) {
      rows.push({
        kind: "showAllLocal",
        key: "show-all-local",
        hiddenCount: local.length - shown.length,
      });
    }
  }

  if (remote) {
    rows.push({
      kind: "header",
      key: "header-remote",
      label:
        local.length > 0
          ? `EXERCISE LIBRARY · ${remote.total}`
          : `${remote.total} RESULTS`,
    });
    for (const row of remote.rows) {
      rows.push({
        kind: "remote",
        key: `remote-${row.exercise.wgerExerciseId}`,
        row,
      });
    }
  }
  return rows;
}
