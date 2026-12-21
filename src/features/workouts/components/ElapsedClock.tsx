import { Text } from "@/components/ui/text";
import {
  formatElapsed,
  useElapsedSeconds,
} from "@/features/workouts/hooks/useElapsedSeconds";

type ElapsedClockProps = {
  /** ISO start of the workout; the clock reads 00:00:00 without one. */
  startedAt: string | null | undefined;
  className?: string;
};

/**
 * The workout's running `HH:MM:SS`. It owns the once-a-second tick, so only
 * this text re-renders each second, not the screen that shows it.
 */
export function ElapsedClock({ startedAt, className }: ElapsedClockProps) {
  const elapsedSeconds = useElapsedSeconds(startedAt);
  return (
    <Text variant="numeral" className={className}>
      {formatElapsed(elapsedSeconds)}
    </Text>
  );
}
