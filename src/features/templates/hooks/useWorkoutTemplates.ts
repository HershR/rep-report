import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  invalidateTemplateQueries,
  TEMPLATE_LIST_QUERY_KEY,
  TEMPLATE_SUMMARIES_QUERY_KEY,
} from "@/features/templates/hooks/templateQueryKeys";
import {
  deleteWorkoutTemplate,
  getTemplateSummaries,
  getWorkoutTemplates,
} from "@/features/templates/repositories/templateRepository";

/** Deleting a template, without loading any list. */
export function useDeleteWorkoutTemplate() {
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (templateId: string) => deleteWorkoutTemplate(templateId),
    onSuccess: (_data, templateId) =>
      invalidateTemplateQueries(queryClient, { templateId, deleted: true }),
  });

  return {
    /** For flows that continue (e.g. navigate) only once the delete landed. */
    deleteWorkoutTemplate: deleteMutation.mutateAsync,
    /** Fire-and-forget; a failure surfaces through the global mutation toast. */
    deleteTemplate: deleteMutation.mutate,
    isDeleting: deleteMutation.isPending,
  };
}

/** Every template with its exercises and target sets, for the Saved tab. */
export function useWorkoutTemplates() {
  const deletion = useDeleteWorkoutTemplate();
  const templatesQuery = useQuery({
    queryKey: TEMPLATE_LIST_QUERY_KEY,
    queryFn: getWorkoutTemplates,
  });

  return {
    templates: templatesQuery.data ?? [],
    isLoading: templatesQuery.isLoading,
    error: templatesQuery.error ?? null,
    refetch: templatesQuery.refetch,
    ...deletion,
  };
}

/**
 * Every template's name and counts, in the same order as the full list - all
 * Home and the start sheet show, without loading every exercise and set.
 */
export function useTemplateSummaries() {
  const summariesQuery = useQuery({
    queryKey: TEMPLATE_SUMMARIES_QUERY_KEY,
    queryFn: getTemplateSummaries,
  });

  return {
    templates: summariesQuery.data ?? [],
    isLoading: summariesQuery.isLoading,
  };
}
