import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";

import { useFavoriteWgerIds } from "@/features/exercises/hooks/useFavoriteExercises";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import {
  mergeSearchPages,
  type ExerciseSearchState,
} from "@/features/exercises/searchFilters";
import type { ExerciseSearchRow } from "@/features/exercises/types";
import {
  EXERCISE_PAGE_SIZE,
  searchWgerExercises,
  shouldRetryWgerRequest,
  WGER_GC_TIME_MS,
  WGER_STALE_TIME_MS,
  WgerUnavailableError,
  wgerRetryDelay,
} from "@/services/wger/client";

const QUERY_DEBOUNCE_MS = 300;
const NO_FAVORITES: ReadonlySet<number> = new Set();

export type UseExerciseSearchResult = {
  /** The query the shown results are for (the typed one, debounced). */
  debouncedQuery: string;
  items: ExerciseSearchRow[];
  total: number;
  /** Nothing to show yet: the first page of the first search is loading. */
  isLoading: boolean;
  /** The shown results belong to the previous search while a new one loads. */
  isPlaceholderData: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  /** The search itself failed, so there are no results to show. */
  isError: boolean;
  /** Loading another page failed; the pages already loaded stay. */
  isNextPageError: boolean;
  /** WGER couldn't be reached (offline or timed out), as opposed to a bad response. */
  isUnavailable: boolean;
  error: Error | null;
  refetch: () => void;
};

function sortedIds(ids: number[]): number[] {
  return [...ids].sort((a, b) => a - b);
}

/**
 * WGER search as an infinite list. The query key is the debounced query plus
 * the filters, so changing any of them starts again from page 1. The search is
 * purely remote; saved state comes from the local favorites query and is merged
 * in here, so toggling a bookmark never refetches WGER.
 */
export function useExerciseSearch(
  filters: ExerciseSearchState,
): UseExerciseSearchResult {
  const trimmedQuery = filters.query.trim();
  const [debouncedQuery, setDebouncedQuery] = useState(trimmedQuery);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmedQuery);
    }, QUERY_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmedQuery]);

  const categoryIds = sortedIds(filters.categoryIds);
  const equipmentIds = sortedIds(filters.equipmentIds);
  const muscleIds = sortedIds(filters.muscleIds);

  const query = useInfiniteQuery({
    queryKey: exerciseKeys.search({
      query: debouncedQuery,
      categoryIds,
      equipmentIds,
      muscleIds,
    }),
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      searchWgerExercises(
        {
          query: debouncedQuery,
          page: pageParam,
          limit: EXERCISE_PAGE_SIZE,
          categoryIds,
          equipmentIds,
          muscleIds,
        },
        { signal },
      ),
    getNextPageParam: (lastPage) => lastPage.nextPage ?? undefined,
    // Keep the old results on screen while a new search loads, rather than
    // flashing a spinner on every keystroke or filter tap.
    placeholderData: keepPreviousData,
    retry: shouldRetryWgerRequest,
    retryDelay: wgerRetryDelay,
    staleTime: WGER_STALE_TIME_MS,
    gcTime: WGER_GC_TIME_MS,
  });

  const favoriteWgerIds = useFavoriteWgerIds() ?? NO_FAVORITES;
  const pages = query.data?.pages;
  const items = useMemo(
    () => mergeSearchPages(pages ?? [], favoriteWgerIds),
    [pages, favoriteWgerIds],
  );

  return {
    debouncedQuery,
    items,
    total: pages?.[0]?.total ?? 0,
    isLoading: query.isPending,
    isPlaceholderData: query.isPlaceholderData,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: () => {
      if (query.hasNextPage && !query.isFetching) void query.fetchNextPage();
    },
    // A failed background refetch or next page keeps the results already
    // shown; only a search with nothing to show is an error state.
    isError: query.isLoadingError,
    isNextPageError: query.isFetchNextPageError,
    isUnavailable:
      query.isLoadingError && query.error instanceof WgerUnavailableError,
    error: query.error ?? null,
    refetch: () => {
      void query.refetch();
    },
  };
}
