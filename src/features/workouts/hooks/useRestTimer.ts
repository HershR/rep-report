import {
  addRestTime,
  skipRest,
  startRest,
  useRestTimerStore,
} from "@/features/workouts/restTimer/restTimerStore";

export type RestTimer = {
  isResting: boolean;
  remainingSeconds: number;
  /** Duration the current rest was started with, for the progress-bar ratio. */
  totalSeconds: number;
  /** Start (or restart) a rest to a full duration. */
  startRest: (seconds: number) => void;
  /** Add/subtract time to the running rest; remaining is clamped at 0. */
  addTime: (deltaSeconds: number) => void;
  /** End the rest immediately without announcing it. */
  skipRest: () => void;
};

/**
 * The shared rest countdown (see `restTimerStore`). The end is announced
 * outside any screen - an in-app toast (registered in the root layout) in the
 * foreground, a local notification in the background - so it still fires after
 * the workout screen is hidden. This re-renders every second while resting, so
 * call it from small leaf components only.
 */
export function useRestTimer(): RestTimer {
  const endsAt = useRestTimerStore((state) => state.endsAt);
  const remainingSeconds = useRestTimerStore((state) => state.remainingSeconds);
  const totalSeconds = useRestTimerStore((state) => state.totalSeconds);

  return {
    isResting: endsAt !== null,
    remainingSeconds,
    totalSeconds,
    startRest,
    addTime: addRestTime,
    skipRest,
  };
}
