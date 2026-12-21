/** Every personal-record query key; see `workoutKeys`. */
export const personalRecordKeys = {
  /** Prefix of every records query. */
  all: () => ["personal-records"] as const,
  list: () => ["personal-records", "list"] as const,
  exercise: (exerciseId: string | undefined) =>
    ["personal-records", "exercise", exerciseId] as const,
};
