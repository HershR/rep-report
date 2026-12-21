import { View } from "react-native";

import { Text } from "@/components/ui/text";
import type { ExerciseDetail } from "@/features/exercises/types";

/** Category, main equipment and a "Custom" marker, as small pills. */
export function ExerciseTags({ exercise }: { exercise: ExerciseDetail }) {
  const isCustom = exercise.kind === "local" && exercise.source === "custom";
  const labels = [
    exercise.category,
    exercise.equipment[0],
    isCustom ? "Custom" : null,
  ].filter((label): label is string => Boolean(label));

  return (
    <View className="mt-2.5 flex-row flex-wrap gap-2">
      {labels.map((label) => (
        <View
          key={label}
          className="bg-surface-raised h-[26px] justify-center rounded-full px-3"
        >
          <Text variant="microLabel" className="text-text-2">
            {label.toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}
