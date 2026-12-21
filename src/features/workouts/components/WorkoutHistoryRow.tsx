import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { WorkoutSessionDetails } from "@/features/workouts/types";
import { workoutHistoryLine } from "@/features/workouts/utils/workoutSummary";

type WorkoutHistoryRowProps = {
  workout: WorkoutSessionDetails;
  onPress: () => void;
};

/** One finished workout in the history list: name, then exercises, sets and length. */
export function WorkoutHistoryRow({
  workout,
  onPress,
}: WorkoutHistoryRowProps) {
  return (
    <Pressable
      className="border-separator -mx-4 h-[66px] flex-row items-center gap-3 border-b px-4 active:opacity-80"
      onPress={onPress}
    >
      <View className="flex-1 gap-1">
        <Text variant="itemTitle" numberOfLines={1}>
          {workout.name}
        </Text>
        <Text variant="microLabel">{workoutHistoryLine(workout)}</Text>
      </View>
      <Icon as={ChevronRight} className="text-text-4 size-4" />
    </Pressable>
  );
}
