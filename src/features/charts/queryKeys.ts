/** Every chart query key; see `workoutKeys`. */
export const chartKeys = {
  /** Prefix of every chart query. */
  all: () => ["charts"] as const,
  /** `day` is the local day the window ends on, so it moves at midnight. */
  exercise: (exerciseId: string | undefined, day: number) =>
    ["charts", "exercise", exerciseId, day] as const,
  weeklyVolume: (weeks: number, weekStart: number) =>
    ["charts", "weekly-volume", weeks, weekStart] as const,
};
