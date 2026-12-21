import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { WeightUnit } from "@/db/schema";
import { ElapsedClock } from "@/features/workouts/components/ElapsedClock";
import { RestTimerBar } from "@/features/workouts/components/RestTimerBar";
import { toDisplayWeight } from "@/lib/units";

type ActiveWorkoutFooterProps = {
  startedAt: string;
  /** Canonical kg over working sets. */
  volumeKg: number;
  weightUnit: WeightUnit;
  restTimerDefaultSeconds: number;
  onFinish: () => void;
};

/**
 * The live workout's sticky footer: the rest timer, then elapsed time, volume
 * and Finish. Both clocks tick inside their own components, so the workout
 * screen doesn't re-render every second.
 */
export function ActiveWorkoutFooter({
  startedAt,
  volumeKg,
  weightUnit,
  restTimerDefaultSeconds,
  onFinish,
}: ActiveWorkoutFooterProps) {
  return (
    <>
      <RestTimerBar defaultSeconds={restTimerDefaultSeconds} />
      <View className="border-border bg-surface-sunken flex-row items-center gap-5 border-t px-5 pt-3.5 pb-5">
        <View className="gap-1">
          <Text variant="microLabel">ELAPSED</Text>
          <ElapsedClock startedAt={startedAt} className="text-[17px]" />
        </View>
        <View className="gap-1">
          <Text variant="microLabel">VOLUME</Text>
          <Text variant="numeral" className="text-[17px]">
            {Math.round(toDisplayWeight(volumeKg, weightUnit)).toLocaleString()}
          </Text>
        </View>
        <View className="flex-1" />
        <Button onPress={onFinish}>
          <Text>Finish</Text>
        </Button>
      </View>
    </>
  );
}
