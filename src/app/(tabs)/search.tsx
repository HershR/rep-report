import { useRouter } from "expo-router";
import { View } from "react-native";

import { CustomScreen } from "@/components/common";
import { Text } from "@/components/ui/text";
import { ExerciseFilterModal } from "@/features/exercises/components/ExerciseFilterModal";
import { ActiveFilterBar } from "@/features/exercises/components/search/ActiveFilterBar";
import { ExerciseSearchBar } from "@/features/exercises/components/search/ExerciseSearchBar";
import { ExerciseSearchResults } from "@/features/exercises/components/search/ExerciseSearchResults";
import { useExerciseSearchState } from "@/features/exercises/hooks/useExerciseSearchState";

export default function SearchScreen() {
  const router = useRouter();
  const search = useExerciseSearchState();

  return (
    <CustomScreen>
      <View className="h-9 flex-row items-center justify-between">
        <Text variant="screenTitle">Exercises</Text>
        <Text variant="microLabel">WGER</Text>
      </View>

      <ExerciseSearchBar value={search.query} onChangeText={search.setQuery} />

      <ActiveFilterBar
        chips={search.filterChips}
        onOpenFilters={search.openFilterSheet}
        onRemove={(chip) => search.removeFilter(chip.filter, chip.id)}
        onClearAll={search.clearFilters}
      />

      <ExerciseSearchResults
        results={search.results}
        rows={search.rows}
        hasLocalMatches={search.hasLocalMatches}
        emptyState={search.emptyState}
        onToggleFavorite={search.toggleFavorite}
        onToggleLocalFavorite={search.toggleLocalFavorite}
        onShowAllLocal={search.showAllLocal}
        onClearFilters={search.clearFilters}
        onOpenExercise={(exercise) =>
          router.push({
            pathname: "/exercise/[exerciseId]",
            params: {
              exerciseId: String(exercise.wgerExerciseId),
              source: "wger",
            },
          })
        }
        onOpenLocalExercise={(exercise) =>
          router.push({
            pathname: "/exercise/[exerciseId]",
            params: { exerciseId: exercise.id, source: "local" },
          })
        }
        onCreateCustom={(initialName) =>
          router.push(
            initialName
              ? { pathname: "/exercise/new", params: { initialName } }
              : "/exercise/new",
          )
        }
        onOpenSaved={() => router.push("/saved")}
      />

      <ExerciseFilterModal
        visible={search.isFilterSheetOpen}
        onClose={search.closeFilterSheet}
        options={search.filterOptions}
        selected={search.selectedFilters}
        onToggle={search.toggleFilter}
        onClearAll={search.clearFilters}
      />
    </CustomScreen>
  );
}
