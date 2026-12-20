import { addDays, startOfDay } from "date-fns";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

/**
 * Milliseconds from `now` until the next local midnight. Calendar arithmetic,
 * not a fixed 24 h, so a daylight-saving day (23 or 25 hours) still lands on
 * midnight.
 */
export function msUntilNextLocalMidnight(now: Date): number {
  return addDays(startOfDay(now), 1).getTime() - now.getTime();
}

/** Overshoot so the timer can't fire a hair before midnight and re-arm for it. */
const MIDNIGHT_SLACK_MS = 1000;

/**
 * Local midnight of the current day, as a Date that keeps its identity all
 * day. It moves on at midnight while the app is open, and on return from the
 * background (timers don't run there), so anything keyed or memoised on it -
 * "this week", "today" - follows the calendar instead of the day the screen
 * was first rendered.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => startOfDay(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const refresh = () => {
      const next = startOfDay(new Date());
      setToday((current) =>
        current.getTime() === next.getTime() ? current : next,
      );
    };

    const scheduleMidnight = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(
        () => {
          refresh();
          scheduleMidnight();
        },
        msUntilNextLocalMidnight(new Date()) + MIDNIGHT_SLACK_MS,
      );
    };

    scheduleMidnight();
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "active") return;
      refresh();
      scheduleMidnight();
    });

    return () => {
      if (timer !== undefined) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
