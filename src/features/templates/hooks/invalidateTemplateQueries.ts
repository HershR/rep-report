import type { QueryClient } from "@tanstack/react-query";

import { templateKeys } from "@/features/templates/queryKeys";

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
    queryClient.invalidateQueries({ queryKey: templateKeys.lists() }),
    queryClient.invalidateQueries({
      queryKey: templateKeys.detail(change.templateId),
      refetchType: change.deleted ? "none" : "active",
    }),
  ]);
}
