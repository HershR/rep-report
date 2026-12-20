import { useRouter } from "expo-router";
import { ChevronUp, Dumbbell } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  formatElapsed,
  useElapsedSeconds,
} from "@/features/workouts/hooks/useElapsedSeconds";
import { useActiveWorkout } from "@/features/workouts/hooks/useActiveWorkout";
import { useRestTimer } from "@/features/workouts/hooks/useRestTimer";

/**
 * Collapsed representation of an in-progress workout, pinned just above the
 * bottom tab bar (see `(tabs)/_layout.tsx`). Only rendered inside the tabs
 * navigator, so it never appears on nested stack screens. Tapping it re-opens
 * the active-workout modal.
 */
export function MiniWorkoutBar() {
  const router = useRouter();
  const { activeWorkout } = useActiveWorkout();
  const elapsed = useElapsedSeconds(activeWorkout?.startedAt);
  const rest = useRestTimer();

  if (!activeWorkout || activeWorkout.status !== "active") return null;

  // A rest is the more urgent number while it runs; "01:05", not "00:01:05".
  const status = rest.isResting
    ? `RESTING · ${formatElapsed(rest.remainingSeconds).replace(/^00:/, "")}`
    : `IN PROGRESS · ${formatElapsed(elapsed)}`;

  return (
    <Pressable
      accessibilityLabel="Resume workout"
      className="border-border bg-card border-t px-4 py-3 active:opacity-80"
      onPress={() =>
        router.navigate({
          pathname: "/workout/active",
          params: { sessionId: activeWorkout.id },
        })
      }
    >
      <View className="flex-row items-center gap-3">
        <Icon as={Dumbbell} className="text-primary" size={20} />
        <View className="flex-1">
          <Text variant="itemTitle" numberOfLines={1}>
            {activeWorkout.name}
          </Text>
          <Text variant="meta" className="text-primary">
            {status}
          </Text>
        </View>
        <Icon as={ChevronUp} className="text-text-3" size={20} />
      </View>
    </Pressable>
  );
}
