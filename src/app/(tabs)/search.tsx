import { useRouter, type Href } from "expo-router";
import { useReducer, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { FlashList } from "@shopify/flash-list";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { ExerciseRow } from "@/features/exercises/components/ExerciseRow";
import { ExerciseFilterModal } from "@/features/exercises/components/ExerciseFilterModal";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { useExerciseSearch } from "@/features/exercises/hooks/useExerciseSearch";
import {
  activeFilterCount,
  describeEmptySearch,
  exerciseSearchReducer,
  INITIAL_EXERCISE_SEARCH_STATE,
  type SearchEmptyAction,
  type SearchFilterKind,
} from "@/features/exercises/searchFilters";
import type { ExerciseFilterOption } from "@/features/exercises/types";
import {
  wgerCategories,
  wgerEquipment,
  wgerMuscles,
} from "@/services/wger/constants";

function byName(a: ExerciseFilterOption, b: ExerciseFilterOption): number {
  return a.name.localeCompare(b.name);
}

const CATEGORY_OPTIONS: ExerciseFilterOption[] = Object.entries(wgerCategories)
  .map(([id, name]) => ({ id: Number(id), name }))
  .sort(byName);

const EQUIPMENT_OPTIONS: ExerciseFilterOption[] = Object.entries(wgerEquipment)
  .map(([id, name]) => ({ id: Number(id), name }))
  .sort(byName);

const MUSCLE_OPTIONS: ExerciseFilterOption[] = wgerMuscles
  .map((item) => ({ id: item.id, name: item.name_en || item.name }))
  .sort(byName);

const FILTER_OPTIONS: Record<SearchFilterKind, ExerciseFilterOption[]> = {
  categoryIds: CATEGORY_OPTIONS,
  equipmentIds: EQUIPMENT_OPTIONS,
  muscleIds: MUSCLE_OPTIONS,
};

const FILTER_FALLBACK_LABELS: Record<SearchFilterKind, string> = {
  categoryIds: "Category",
  equipmentIds: "Equipment",
  muscleIds: "Muscle",
};

const FILTER_KINDS: SearchFilterKind[] = [
  "categoryIds",
  "equipmentIds",
  "muscleIds",
];

export default function SearchScreen() {
  const router = useRouter();
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [search, dispatch] = useReducer(
    exerciseSearchReducer,
    INITIAL_EXERCISE_SEARCH_STATE,
  );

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
  } = useExerciseSearch(search);
  const { setFavorite } = useFavoriteExercises();

  const filterCount = activeFilterCount(search);
  const clearFilters = () => dispatch({ type: "clearFilters" });
  const createCustomExercise = (initialName: string) =>
    router.push(
      initialName
        ? { pathname: "/exercise/new", params: { initialName } }
        : "/exercise/new",
    );

  const activeFilterChips = FILTER_KINDS.flatMap((filter) =>
    search[filter].map((id) => ({
      key: `${filter}-${id}`,
      label:
        FILTER_OPTIONS[filter].find((option) => option.id === id)?.name ??
        FILTER_FALLBACK_LABELS[filter],
      onRemove: () => dispatch({ type: "removeFilter", filter, id }),
    })),
  );

  const emptyState = describeEmptySearch({
    query: debouncedQuery,
    filterCount,
  });
  const emptyActions = emptyState.actions.map((action: SearchEmptyAction) =>
    action === "clearFilters"
      ? { label: "Clear filters", onPress: clearFilters }
      : {
          label: "Create custom exercise",
          onPress: () => createCustomExercise(debouncedQuery),
        },
  );

  const renderBody = () => {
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
            {
              label: "Saved exercises",
              onPress: () => router.push("/saved" as Href),
            },
            {
              label: "Create custom exercise",
              onPress: () => createCustomExercise(""),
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
    if (items.length === 0) {
      // Empty results from the previous search say nothing about this one.
      return isPlaceholderData ? (
        <LoadingState className="mt-4" />
      ) : (
        <EmptyState
          className="mt-4"
          message={emptyState.message}
          actions={emptyActions}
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
          keyExtractor={(exercise) => String(exercise.wgerExerciseId)}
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
          renderItem={({ item: exercise }) => (
            <ExerciseRow
              name={exercise.name}
              category={exercise.category}
              imageUrl={exercise.imageUrl}
              isFavorite={exercise.isFavorite}
              onPress={() =>
                router.push({
                  pathname: "/exercise/[exerciseId]",
                  params: {
                    exerciseId: String(exercise.wgerExerciseId),
                    source: "wger",
                  },
                })
              }
              onToggleFavorite={() =>
                setFavorite(exercise, !exercise.isFavorite)
              }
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
  };

  return (
    <CustomScreen>
      <View className="h-9 flex-row items-center justify-between">
        <Text variant="screenTitle">Exercises</Text>
        <Text variant="microLabel">WGER</Text>
      </View>

      <View className="border-input bg-surface-raised mt-3.5 h-12 flex-row items-center gap-2.5 rounded-md border px-3.5">
        <Icon as={Search} className="text-text-4 size-[18px]" />
        <Input
          className="h-12 flex-1 border-0 bg-transparent px-0"
          value={search.query}
          onChangeText={(query) => dispatch({ type: "setQuery", query })}
          placeholder="Search exercises"
        />
        {search.query ? (
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2 size-11"
            accessibilityLabel="Clear search"
            onPress={() => dispatch({ type: "setQuery", query: "" })}
          >
            <View className="bg-border-strong size-5 items-center justify-center rounded-full">
              <Icon as={X} className="text-text-2 size-3" />
            </View>
          </Button>
        ) : null}
      </View>

      <View className="mt-3.5 flex-row flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="bg-surface-inset size-11 rounded-full"
          accessibilityLabel="Filters"
          onPress={() => setFilterModalVisible(true)}
        >
          <Icon as={SlidersHorizontal} className="text-text-2 size-[17px]" />
        </Button>

        {activeFilterChips.map((chip) => (
          <Pressable
            key={chip.key}
            role="button"
            accessibilityLabel={`Remove filter ${chip.label}`}
            onPress={chip.onRemove}
            className="bg-primary h-11 flex-row items-center gap-1.5 rounded-full pr-3 pl-4"
          >
            <Text className="text-primary-foreground text-sm font-semibold">
              {chip.label}
            </Text>
            <Icon as={X} className="text-primary-foreground size-3.5" />
          </Pressable>
        ))}

        {filterCount > 1 ? (
          <Button
            variant="ghost"
            className="h-11 rounded-full px-4"
            onPress={clearFilters}
          >
            <Text className="text-text-3 text-sm">Clear</Text>
          </Button>
        ) : null}
      </View>

      {renderBody()}

      <ExerciseFilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        categoryOptions={CATEGORY_OPTIONS}
        equipmentOptions={EQUIPMENT_OPTIONS}
        muscleOptions={MUSCLE_OPTIONS}
        selectedCategoryIds={search.categoryIds}
        selectedEquipmentIds={search.equipmentIds}
        selectedMuscleIds={search.muscleIds}
        onToggleCategory={(id) =>
          dispatch({ type: "toggleFilter", filter: "categoryIds", id })
        }
        onToggleEquipment={(id) =>
          dispatch({ type: "toggleFilter", filter: "equipmentIds", id })
        }
        onToggleMuscle={(id) =>
          dispatch({ type: "toggleFilter", filter: "muscleIds", id })
        }
        onClearAll={clearFilters}
      />
    </CustomScreen>
  );
}
