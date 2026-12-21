import { View } from "react-native";

import { Text } from "@/components/ui/text";

type ExerciseChipGroupProps = {
  title: string;
  items: string[];
};

/** A labelled row of muscle or equipment chips; nothing when the list is empty. */
export function ExerciseChipGroup({ title, items }: ExerciseChipGroupProps) {
  if (items.length === 0) return null;
  return (
    <View className="gap-2.5">
      <Text variant="sectionLabel">{title.toUpperCase()}</Text>
      <View className="flex-row flex-wrap gap-2">
        {items.map((item) => (
          <View
            key={item}
            className="border-border bg-surface-inset h-8 justify-center rounded-full border px-3"
          >
            <Text className="text-text-2 text-xs font-medium">{item}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
