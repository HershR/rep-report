/** Every template query key; see `workoutKeys` for why they live in one place. */
export const templateKeys = {
  /** Prefix of every template list: the full list (Saved) and the summaries. */
  lists: () => ["workout-templates"] as const,
  list: () => ["workout-templates", "list"] as const,
  summaries: () => ["workout-templates", "summaries"] as const,
  detail: (templateId: string | undefined) =>
    ["workout-template", templateId] as const,
};
