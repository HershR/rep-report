import type { QueryClient } from "@tanstack/react-query";

/**
 * Every template list lives under this prefix - the full list (Saved) and the
 * summaries (Home, the start sheet) - so one invalidation refreshes them all.
 */
const TEMPLATE_LISTS_KEY = ["workout-templates"] as const;
export const TEMPLATE_LIST_QUERY_KEY = [...TEMPLATE_LISTS_KEY, "list"] as const;
export const TEMPLATE_SUMMARIES_QUERY_KEY = [
  ...TEMPLATE_LISTS_KEY,
  "summaries",
] as const;

export function templateQueryKey(templateId?: string) {
  return ["workout-template", templateId] as const;
}

/**
 * After a template is saved or deleted: every list, and that template's own
 * query. Queries don't go stale by themselves, so a write that skipped one of
 * these would leave it showing the old template until the app restarted.
 *
 * A deleted template's query is only marked stale, not refetched: its editor
 * is on screen and about to leave, and a refetch would flash "not found".
 */
export async function invalidateTemplateQueries(
  queryClient: QueryClient,
  change: { templateId: string; deleted: boolean },
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: TEMPLATE_LISTS_KEY }),
    queryClient.invalidateQueries({
      queryKey: templateQueryKey(change.templateId),
      refetchType: change.deleted ? "none" : "active",
    }),
  ]);
}
