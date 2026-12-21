/** Every settings query key; see `workoutKeys`. */
export const settingsKeys = {
  appSettings: () => ["app-settings"] as const,
  /** Dev-only: whether the demo data is in the database (`DeveloperSection`). */
  demoDataSeeded: () => ["demo-data-seeded"] as const,
};
