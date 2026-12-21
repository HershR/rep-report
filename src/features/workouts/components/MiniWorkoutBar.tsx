import { useRouter } from "expo-router";
import { ChevronUp, Dumbbell } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import {
  formatElapsed,
  useElapsedSeconds,
} from "@/features/workouts/hooks/useElapsedSeconds";
import { useActiveWorkoutQuery } from "@/features/workouts/hooks/useActiveWorkout";
import { useRestTimer } from "@/features/workouts/hooks/useRestTimer";
import { formatRest } from "@/features/workouts/restTimer/formatRest";

/**
 * The bar's status line. It owns both 1 Hz clocks (elapsed and rest), so their
 * ticks re-render only this text.
 */
function MiniWorkoutStatus({ startedAt }: { startedAt: string }) {
  const elapsed = useElapsedSeconds(startedAt);
  const rest = useRestTimer();

  // A rest is the more urgent number while it runs; read like the rest bar's.
  const status = rest.isResting
    ? `RESTING · ${formatRest(rest.remainingSeconds)}`
    : `IN PROGRESS · ${formatElapsed(elapsed)}`;

  return (
    <Text variant="meta" className="text-primary">
      {status}
    </Text>
  );
}

/**
 * Collapsed representation of an in-progress workout, pinned just above the
 * bottom tab bar (see `(tabs)/_layout.tsx`). Only rendered inside the tabs
 * navigator, so it never appears on nested stack screens. Tapping it re-opens
 * the active-workout modal.
 */
export function MiniWorkoutBar() {
  const router = useRouter();
  const { inProgress } = useActiveWorkoutQuery();

  if (!inProgress) return null;

  return (
    <Pressable
      accessibilityLabel="Resume workout"
      className="border-border bg-card border-t px-4 py-3 active:opacity-80"
      onPress={() =>
        router.navigate({
          pathname: "/workout/active",
          params: { sessionId: inProgress.id },
        })
      }
    >
      <View className="flex-row items-center gap-3">
        <Icon as={Dumbbell} className="text-primary" size={20} />
        <View className="flex-1">
          <Text variant="itemTitle" numberOfLines={1}>
            {inProgress.name}
          </Text>
          <MiniWorkoutStatus startedAt={inProgress.startedAt} />
        </View>
        <Icon as={ChevronUp} className="text-text-3" size={20} />
      </View>
    </Pressable>
  );
}
