import { SlidersHorizontal, X } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { ActiveFilterChip } from "@/features/exercises/searchFilters";

type ActiveFilterBarProps = {
  chips: readonly ActiveFilterChip[];
  onOpenFilters: () => void;
  onRemove: (chip: ActiveFilterChip) => void;
  onClearAll: () => void;
};

/** The filters button, one removable chip per active filter, and "Clear" once there are two. */
export function ActiveFilterBar({
  chips,
  onOpenFilters,
  onRemove,
  onClearAll,
}: ActiveFilterBarProps) {
  return (
    <View className="mt-3.5 flex-row flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        className="bg-surface-inset size-11 rounded-full"
        accessibilityLabel="Filters"
        onPress={onOpenFilters}
      >
        <Icon as={SlidersHorizontal} className="text-text-2 size-[17px]" />
      </Button>

      {chips.map((chip) => (
        <Pressable
          key={chip.key}
          role="button"
          accessibilityLabel={`Remove filter ${chip.label}`}
          onPress={() => onRemove(chip)}
          className="bg-primary h-11 flex-row items-center gap-1.5 rounded-full pr-3 pl-4"
        >
          <Text className="text-primary-foreground text-sm font-semibold">
            {chip.label}
          </Text>
          <Icon as={X} className="text-primary-foreground size-3.5" />
        </Pressable>
      ))}

      {chips.length > 1 ? (
        <Button
          variant="ghost"
          className="h-11 rounded-full px-4"
          onPress={onClearAll}
        >
          <Text className="text-text-3 text-sm">Clear</Text>
        </Button>
      ) : null}
    </View>
  );
}
