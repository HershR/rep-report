import { FlashList } from "@shopify/flash-list";
import { Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { EmptyState, LoadingState } from "@/components/common";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { ExerciseSearchBar } from "@/features/exercises/components/search/ExerciseSearchBar";
import { useLibraryExercises } from "@/features/exercises/hooks/useLibraryExercises";
import { nameMatchesQuery } from "@/features/exercises/searchFilters";
import type { Exercise } from "@/features/exercises/types";

type AddExerciseSheetProps = {
  visible: boolean;
  onClose: () => void;
  onAddExercise: (exercise: Exercise) => void;
};

/**
 * The workout and template editors' exercise picker: the user's own exercises
 * (saved, custom or used before), filtered by name as they type. Read
 * locally, so it works offline; new WGER exercises come in through Search.
 */
export function AddExerciseSheet({
  visible,
  onClose,
  onAddExercise,
}: AddExerciseSheetProps) {
  const { exercises, isLoading } = useLibraryExercises();
  const [query, setQuery] = useState("");
  const matches = useMemo(
    () =>
      exercises.filter((exercise) => nameMatchesQuery(exercise.name, query)),
    [exercises, query],
  );

  const close = () => {
    setQuery("");
    onClose();
  };

  return (
    <Sheet
      open={visible}
      onOpenChange={(open) => (!open ? close() : undefined)}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Add exercise</SheetTitle>
        </SheetHeader>

        {isLoading ? (
          <LoadingState />
        ) : exercises.length === 0 ? (
          <EmptyState message="No exercises yet. Find some in Search, or create your own from the Saved tab." />
        ) : (
          <>
            <ExerciseSearchBar value={query} onChangeText={setQuery} />
            <View className="mt-2 h-96">
              {matches.length === 0 ? (
                <EmptyState message="None of your exercises match. Search finds more." />
              ) : (
                <FlashList
                  data={matches}
                  keyExtractor={(item) => item.id}
                  keyboardShouldPersistTaps="handled"
                  renderItem={({ item }) => (
                    <Pressable
                      role="button"
                      accessibilityLabel={`Add ${item.name}`}
                      className="border-separator h-14 flex-row items-center gap-3 border-b active:opacity-80"
                      onPress={() => {
                        setQuery("");
                        onAddExercise(item);
                      }}
                    >
                      <View className="flex-1 gap-1">
                        <Text variant="itemTitle" numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text variant="microLabel" numberOfLines={1}>
                          {[
                            item.category || "Uncategorized",
                            item.source === "custom" ? "CUSTOM" : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                            .toUpperCase()}
                        </Text>
                      </View>
                      <Icon as={Plus} className="text-primary size-5" />
                    </Pressable>
                  )}
                />
              )}
            </View>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
