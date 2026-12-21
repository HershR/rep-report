import { Timer } from "lucide-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useRestTimer } from "@/features/workouts/hooks/useRestTimer";

type RestTimerBarProps = {
  /** What "Start rest" starts. */
  defaultSeconds: number;
};

/** M:SS (minutes unpadded, seconds padded) — reads naturally for a short rest. */
function formatRest(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

/**
 * The rest countdown above the live workout's footer. It subscribes to the
 * shared rest timer itself, so its once-a-second tick re-renders only this bar,
 * not the workout screen around it.
 */
export function RestTimerBar({ defaultSeconds }: RestTimerBarProps) {
  const insets = useSafeAreaInsets();
  const {
    isResting,
    remainingSeconds,
    totalSeconds,
    startRest,
    addTime,
    skipRest,
  } = useRestTimer();
  const ratio =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, remainingSeconds / totalSeconds))
      : 0;

  return (
    <View
      className="border-primary/30 bg-card border-t px-4 pt-3"
      style={{ paddingBottom: insets.bottom + 12 }}
    >
      {isResting ? (
        <View className="gap-2">
          <View className="bg-surface-raised h-1 w-full overflow-hidden rounded-full">
            <View
              className="bg-primary h-full rounded-full"
              style={{ width: `${ratio * 100}%` }}
            />
          </View>

          <View className="flex-row items-center gap-2">
            <View className="flex-row items-center gap-2">
              <Icon as={Timer} className="text-primary size-5" />
              <Text variant="numeral" className="text-[22px]">
                {formatRest(remainingSeconds)}
              </Text>
            </View>

            <View className="ml-auto flex-row items-center gap-2">
              <Button variant="outline" size="sm" onPress={() => addTime(-15)}>
                <Text>-15s</Text>
              </Button>
              <Button variant="outline" size="sm" onPress={() => addTime(15)}>
                <Text>+15s</Text>
              </Button>
              <Button variant="ghost" size="sm" onPress={skipRest}>
                <Text>Skip</Text>
              </Button>
            </View>
          </View>
        </View>
      ) : (
        <Button variant="outline" onPress={() => startRest(defaultSeconds)}>
          <Icon as={Timer} className="text-primary size-5" />
          <Text>{`Start rest · ${formatRest(defaultSeconds)}`}</Text>
        </Button>
      )}
    </View>
  );
}
