import { useMemo, useReducer, useState } from "react";

import { useExerciseSearch } from "@/features/exercises/hooks/useExerciseSearch";
import { useFavoriteWgerIds } from "@/features/exercises/hooks/useFavoriteExercises";
import { useLibraryExercises } from "@/features/exercises/hooks/useLibraryExercises";
import { useToggleFavorite } from "@/features/exercises/hooks/useToggleFavorite";
import {
  activeFilterChips,
  activeFilterCount,
  buildSearchListRows,
  describeEmptySearch,
  exerciseSearchReducer,
  filterLibraryExercises,
  INITIAL_EXERCISE_SEARCH_STATE,
  type SearchFilterKind,
  type SearchListRow,
} from "@/features/exercises/searchFilters";
import type { Exercise, ExerciseSearchRow } from "@/features/exercises/types";
import { toRemoteExercise } from "@/features/exercises/utils/exerciseDetail";
import { WGER_FILTER_OPTIONS } from "@/services/wger/mappers";

/**
 * Everything the Search tab shows and does short of navigating: the typed
 * query, the filters (and their sheet and chips), the paged WGER results, the
 * user's own matching exercises and the bookmark toggle.
 *
 * "Your exercises" is read locally, so it answers instantly and offline. It
 * shows once something is typed or filtered - or always while WGER can't be
 * reached, when it is all Search has.
 */
export function useExerciseSearchState() {
  const [search, dispatch] = useReducer(
    exerciseSearchReducer,
    INITIAL_EXERCISE_SEARCH_STATE,
  );
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);
  const results = useExerciseSearch(search);
  const { setFavorite } = useToggleFavorite();
  const { exercises: library } = useLibraryExercises();
  const favoriteWgerIds = useFavoriteWgerIds();
  /** The search "Show all" was pressed for; a new search collapses again. */
  const [expandedFor, setExpandedFor] = useState<string | null>(null);

  const filterCount = activeFilterCount(search);
  const searchSignature = JSON.stringify(search);
  const hasSearch = search.query.trim() !== "" || filterCount > 0;
  const showLocal = hasSearch || results.isUnavailable;
  const localMatches = useMemo(
    () =>
      showLocal
        ? filterLibraryExercises(library, search, WGER_FILTER_OPTIONS)
        : [],
    [showLocal, library, search],
  );
  const hasRemoteRows =
    !results.isLoading && !results.isError && results.items.length > 0;
  const rows: SearchListRow[] = buildSearchListRows({
    local: localMatches,
    favoriteWgerIds,
    localExpanded: results.isUnavailable || expandedFor === searchSignature,
    remote: hasRemoteRows
      ? { rows: results.items, total: results.total }
      : null,
  });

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
    /** Section rows for the list: the user's matches above WGER's. */
    rows,
    hasLocalMatches: localMatches.length > 0,
    showAllLocal: () => setExpandedFor(searchSignature),
    /** Bookmarks or un-bookmarks one of the user's WGER exercises. */
    toggleLocalFavorite: (exercise: Exercise, isFavorite: boolean) => {
      const remote = toRemoteExercise({ kind: "local", ...exercise });
      if (remote) setFavorite(remote, !isFavorite);
    },
  };
}
