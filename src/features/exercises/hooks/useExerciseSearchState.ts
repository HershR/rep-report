import { useReducer, useState } from "react";

import { useExerciseSearch } from "@/features/exercises/hooks/useExerciseSearch";
import { useToggleFavorite } from "@/features/exercises/hooks/useToggleFavorite";
import {
  activeFilterChips,
  activeFilterCount,
  describeEmptySearch,
  exerciseSearchReducer,
  INITIAL_EXERCISE_SEARCH_STATE,
  type SearchFilterKind,
} from "@/features/exercises/searchFilters";
import type { ExerciseSearchRow } from "@/features/exercises/types";
import { WGER_FILTER_OPTIONS } from "@/services/wger/mappers";

/**
 * Everything the Search tab shows and does short of navigating: the typed
 * query, the filters (and their sheet and chips), the paged results and the
 * bookmark toggle.
 */
export function useExerciseSearchState() {
  const [search, dispatch] = useReducer(
    exerciseSearchReducer,
    INITIAL_EXERCISE_SEARCH_STATE,
  );
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);
  const results = useExerciseSearch(search);
  const { setFavorite } = useToggleFavorite();

  const filterCount = activeFilterCount(search);

  return {
    query: search.query,
    setQuery: (query: string) => dispatch({ type: "setQuery", query }),
    filterOptions: WGER_FILTER_OPTIONS,
    selectedFilters: search,
    filterCount,
    filterChips: activeFilterChips(search, WGER_FILTER_OPTIONS),
    toggleFilter: (filter: SearchFilterKind, id: number) =>
      dispatch({ type: "toggleFilter", filter, id }),
    removeFilter: (filter: SearchFilterKind, id: number) =>
      dispatch({ type: "removeFilter", filter, id }),
    clearFilters: () => dispatch({ type: "clearFilters" }),
    isFilterSheetOpen,
    openFilterSheet: () => setFilterSheetOpen(true),
    closeFilterSheet: () => setFilterSheetOpen(false),
    results,
    /** What an empty result list says, for the search that produced it. */
    emptyState: describeEmptySearch({
      query: results.debouncedQuery,
      filterCount,
    }),
    toggleFavorite: (row: ExerciseSearchRow) =>
      setFavorite(row.exercise, !row.isFavorite),
  };
}
