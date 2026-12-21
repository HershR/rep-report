/** Every exercise query key; see `workoutKeys`. */
export const exerciseKeys = {
  /** Prefix of every WGER search query. */
  searches: () => ["exercise-search"] as const,
  search: (params: {
    query: string;
    categoryIds: readonly number[];
    equipmentIds: readonly number[];
    muscleIds: readonly number[];
  }) =>
    [
      "exercise-search",
      params.query,
      params.categoryIds,
      params.equipmentIds,
      params.muscleIds,
    ] as const,
  /** Prefix of every exercise-detail query. */
  details: () => ["exercise-detail"] as const,
  detail: (source: "local" | "wger", exerciseId: string | undefined) =>
    ["exercise-detail", source, exerciseId] as const,
  /** Prefix of every saved-exercises query. */
  favorites: () => ["favorite-exercises"] as const,
  favoriteList: () => ["favorite-exercises", "list"] as const,
  favoriteWgerIds: () => ["favorite-exercises", "wger-ids"] as const,
  /** Every exercise the user saved, created or used (`listLibraryExercises`). */
  library: () => ["exercise-library"] as const,
  usage: (exerciseId: string) => ["exercise-usage", exerciseId] as const,
};
