import { FlashList } from "@shopify/flash-list";
import { View } from "react-native";

import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { ExerciseRow } from "@/features/exercises/components/ExerciseRow";
import type { UseExerciseSearchResult } from "@/features/exercises/hooks/useExerciseSearch";
import type { SearchEmptyAction } from "@/features/exercises/searchFilters";
import type {
  ExerciseSearchRow,
  RemoteExercise,
} from "@/features/exercises/types";

type ExerciseSearchResultsProps = {
  results: UseExerciseSearchResult;
  emptyState: { message: string; actions: SearchEmptyAction[] };
  onOpenExercise: (exercise: RemoteExercise) => void;
  onToggleFavorite: (row: ExerciseSearchRow) => void;
  onClearFilters: () => void;
  /** Opens the custom-exercise form, pre-filled with `initialName`. */
  onCreateCustom: (initialName: string) => void;
  onOpenSaved: () => void;
};

/** Search's body: loading, offline, error, empty, or the paged result list. */
export function ExerciseSearchResults({
  results,
  emptyState,
  onOpenExercise,
  onToggleFavorite,
  onClearFilters,
  onCreateCustom,
  onOpenSaved,
}: ExerciseSearchResultsProps) {
  const {
    items,
    total,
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

  if (isLoading) return <LoadingState className="mt-4" />;
  if (isUnavailable) {
    return (
      // The app is offline-first: everything except search keeps working,
      // so point at what does rather than only offering a retry.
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
        message={emptyState.message}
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

  return (
    <View
      className="-mx-4 mt-4 flex-1"
      // Old results stay up while a new search loads; dim them so they
      // don't read as the answer.
      style={{ opacity: isPlaceholderData ? 0.5 : 1 }}
    >
      <FlashList
        data={items}
        keyExtractor={(row) => String(row.exercise.wgerExerciseId)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={fetchNextPage}
        onEndReachedThreshold={0.5}
        contentContainerStyle={{ paddingBottom: 16 }}
        ListHeaderComponent={
          <View className="px-4 pb-2">
            <Text variant="sectionLabel">{`${total} RESULTS`}</Text>
          </View>
        }
        renderItem={({ item: row }) => (
          <ExerciseRow
            name={row.exercise.name}
            category={row.exercise.category}
            imageUrl={row.exercise.imageUrl}
            isFavorite={row.isFavorite}
            onPress={() => onOpenExercise(row.exercise)}
            onToggleFavorite={() => onToggleFavorite(row)}
          />
        )}
        ListFooterComponent={
          isFetchingNextPage ? (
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
          ) : null
        }
      />
    </View>
  );
}
