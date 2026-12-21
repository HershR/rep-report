import { ChevronLeft, MoreHorizontal } from "lucide-react-native";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { WorkoutSetSummary } from "@/features/workouts/setMetrics";

type ActiveWorkoutHeaderProps = {
  name: string;
  totals: WorkoutSetSummary;
  onHide: () => void;
  onOpenOptions: () => void;
};

/**
 * The live workout's header: hide, name and sets done, options - then a thin
 * bar for how far through the session you are. Actions live in the footer.
 */
export function ActiveWorkoutHeader({
  name,
  totals,
  onHide,
  onOpenOptions,
}: ActiveWorkoutHeaderProps) {
  return (
    <>
      <View className="-mx-2 flex-row items-center gap-1 pb-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          accessibilityLabel="Hide workout"
          onPress={onHide}
        >
          <Icon as={ChevronLeft} className="text-foreground" />
        </Button>
        <View className="flex-1 items-center">
          <Text variant="cardTitle" numberOfLines={1} className="text-[16px]">
            {name}
          </Text>
          <Text variant="microLabel" className="mt-0.5">
            {totals.done} OF {totals.total} SETS
          </Text>
        </View>
        <Button
          variant="ghost"
          size="icon"
          className="size-11"
          accessibilityLabel="Workout options"
          onPress={onOpenOptions}
        >
          <Icon as={MoreHorizontal} className="text-foreground" />
        </Button>
      </View>

      {/* How far through the session you are, at a glance. */}
      <View className="bg-surface-raised -mx-4 h-[3px]">
        <View
          className="bg-primary h-full"
          style={{
            width: `${totals.total ? (totals.done / totals.total) * 100 : 0}%`,
          }}
        />
      </View>
    </>
  );
}
