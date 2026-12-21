/**
 * Every workouts query key. Hooks build keys only through here, and other
 * features import these to invalidate, so a renamed key can't silently break
 * someone else's refresh.
 */
export const workoutKeys = {
  /** The workout in progress (or null). */
  active: () => ["active-workout"] as const,
  /** Prefix of every finished-session query. */
  sessions: () => ["workout-session"] as const,
  session: (sessionId: string | undefined) =>
    ["workout-session", sessionId] as const,
  /** Prefix of every history-day query. */
  histories: () => ["workout-history"] as const,
  history: (dateKey: string) => ["workout-history", dateKey] as const,
  /** Prefix of the activity queries below. */
  activity: () => ["workout-activity"] as const,
  dailyTotals: () => ["workout-activity", "daily-totals"] as const,
  weekProgress: (weekStart: number) =>
    ["workout-activity", "week-progress", weekStart] as const,
};
