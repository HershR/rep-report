import { useEffect, useState } from "react";

/** Zero-padded `HH:MM:SS` for a seconds count (e.g. 3723 → "01:02:03"). */
export function formatElapsed(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const remainingSeconds = clamped % 60;
  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

/**
 * Live elapsed-seconds counter derived from an ISO `startedAt`, ticking once a
 * second. Returns 0 when `startedAt` is absent. Shared by the active-workout
 * screen and the minimized workout bar so both show the same running clock.
 */
export function useElapsedSeconds(
  startedAt: string | null | undefined,
): number {
  // The clock ticks; elapsed is derived from it, so a new `startedAt` reads
  // right on its first render without resetting any state.
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  if (!startedAt) return 0;
  return Math.max(0, Math.floor((now - Date.parse(startedAt)) / 1000));
}
