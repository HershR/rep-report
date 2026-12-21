import { FlashList } from "@shopify/flash-list";
import type { ReactElement } from "react";
import { View } from "react-native";

import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { ExerciseRow } from "@/features/exercises/components/ExerciseRow";
import type { UseExerciseSearchResult } from "@/features/exercises/hooks/useExerciseSearch";
import type {
  SearchEmptyAction,
  SearchListRow,
} from "@/features/exercises/searchFilters";
import type {
  Exercise,
  ExerciseSearchRow,
  RemoteExercise,
} from "@/features/exercises/types";

type ExerciseSearchResultsProps = {
  results: UseExerciseSearchResult;
  /** The list's rows: the user's matching exercises, then WGER's results. */
  rows: SearchListRow[];
  hasLocalMatches: boolean;
  emptyState: { message: string; actions: SearchEmptyAction[] };
  onOpenExercise: (exercise: RemoteExercise) => void;
  onOpenLocalExercise: (exercise: Exercise) => void;
  onToggleFavorite: (row: ExerciseSearchRow) => void;
  onToggleLocalFavorite: (exercise: Exercise, isFavorite: boolean) => void;
  onShowAllLocal: () => void;
  onClearFilters: () => void;
  /** Opens the custom-exercise form, pre-filled with `initialName`. */
  onCreateCustom: (initialName: string) => void;
  onOpenSaved: () => void;
};

/**
 * Search's body: the user's own matching exercises (read locally, so they show
 * offline too) above the paged WGER results, or - when WGER has nothing to show
 * - why: loading, offline, error or no results.
 */
export function ExerciseSearchResults({
  results,
  rows,
  hasLocalMatches,
  emptyState,
  onOpenExercise,
  onOpenLocalExercise,
  onToggleFavorite,
  onToggleLocalFavorite,
  onShowAllLocal,
  onClearFilters,
  onCreateCustom,
  onOpenSaved,
}: ExerciseSearchResultsProps) {
  const {
    items,
    isLoading,
    isPlaceholderData,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isError,
    isNextPageError,
    isUnavailable,
    debouncedQuery,
    refetch,
  } = results;

  /** Why WGER shows no rows, or null when it has rows to show. */
  const remoteStatus = (): ReactElement | null => {
    if (isLoading) return <LoadingState className="mt-4" />;
    if (isUnavailable) {
      // The app is offline-first: everything except WGER search keeps
      // working, so point at what does rather than only offering a retry.
      return hasLocalMatches ? (
        <ErrorState
          className="mt-4"
          title="The exercise library needs a connection"
          message="Showing only your own exercises."
          onRetry={refetch}
        />
      ) : (
        <ErrorState
          className="mt-4"
          title="Search needs a connection"
          message="Your saved exercises, templates and history all work offline."
          onRetry={refetch}
          actions={[
            { label: "Saved exercises", onPress: onOpenSaved },
            {
              label: "Create custom exercise",
              onPress: () => onCreateCustom(""),
            },
          ]}
        />
      );
    }
    if (isError) {
      return (
        <ErrorState
          className="mt-4"
          title="Couldn't load exercises"
          message="The exercise service returned an error."
          onRetry={refetch}
        />
      );
    }
    // A page can come back empty and still have a next one: results with no
    // English name are dropped. Only an empty last page means "no results".
    if (items.length === 0 && (isPlaceholderData || !hasNextPage)) {
      // Empty results from the previous search say nothing about this one.
      return isPlaceholderData ? (
        <LoadingState className="mt-4" />
      ) : (
        <EmptyState
          className="mt-4"
          message={
            hasLocalMatches
              ? "Nothing more in the exercise library."
              : emptyState.message
          }
          actions={emptyState.actions.map((action) =>
            action === "clearFilters"
              ? { label: "Clear filters", onPress: onClearFilters }
              : {
                  label: "Create custom exercise",
                  onPress: () => onCreateCustom(debouncedQuery),
                },
          )}
        />
      );
    }
    return null;
  };

  const status = remoteStatus();
  if (status && !hasLocalMatches) return status;

  const pagingFooter = isFetchingNextPage ? (
    <LoadingState className="mt-2" label="Loading more" />
  ) : isNextPageError ? (
    <ErrorState
      className="mt-2"
      title="Couldn't load more exercises"
      onRetry={fetchNextPage}
    />
  ) : hasNextPage ? (
    <View className="mt-4 px-4">
      <Button variant="outline" onPress={fetchNextPage}>
        <Text>Load more</Text>
      </Button>
    </View>
  ) : null;

  const renderRow = (row: SearchListRow): ReactElement => {
    switch (row.kind) {
      case "header":
        return (
          <View className="px-4 pt-2 pb-2">
            <Text variant="sectionLabel">{row.label}</Text>
          </View>
        );
      case "local":
        return (
          <ExerciseRow
            name={row.exercise.name}
            category={row.exercise.category}
            imageUrl={row.exercise.imageUrl}
            source={row.exercise.source}
            isFavorite={row.isFavorite}
            onPress={() => onOpenLocalExercise(row.exercise)}
            onToggleFavorite={() =>
              onToggleLocalFavorite(row.exercise, row.isFavorite)
            }
          />
        );
      case "showAllLocal":
        return (
          <View className="px-4 py-2">
            <Button variant="ghost" onPress={onShowAllLocal}>
              <Text className="text-primary">{`Show ${row.hiddenCount} more`}</Text>
            </Button>
          </View>
        );
      case "remote":
        return (
          // Old results stay up while a new search loads; dim them so they
          // don't read as the answer.
          <View style={{ opacity: isPlaceholderData ? 0.5 : 1 }}>
            <ExerciseRow
              name={row.row.exercise.name}
              category={row.row.exercise.category}
              imageUrl={row.row.exercise.imageUrl}
              isFavorite={row.row.isFavorite}
              onPress={() => onOpenExercise(row.row.exercise)}
              onToggleFavorite={() => onToggleFavorite(row.row)}
            />
          </View>
        );
    }
  };

  return (
    <View className="-mx-4 mt-4 flex-1">
      <FlashList
        data={rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        // On by default in FlashList v2: when "Your exercises" rows appear
        // above the WGER list, it would keep the WGER header in place and
        // scroll the new section off the top. A new search starts at the top.
        maintainVisibleContentPosition={{ disabled: true }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={status ? undefined : fetchNextPage}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ paddingBottom: 16 }}
        renderItem={({ item }) => renderRow(item)}
        ListFooterComponent={status ?? pagingFooter}
      />
    </View>
  );
}
