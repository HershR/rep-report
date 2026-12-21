import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { invalidateTemplateQueries } from "@/features/templates/hooks/invalidateTemplateQueries";
import { templateKeys } from "@/features/templates/queryKeys";
import {
  deleteWorkoutTemplate,
  getTemplateSummaries,
  getWorkoutTemplates,
} from "@/features/templates/repositories/templateRepository";
import { findSameName } from "@/lib/names";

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
  const templatesQuery = useQuery({
    queryKey: templateKeys.list(),
    queryFn: getWorkoutTemplates,
  });

  return {
    templates: templatesQuery.data ?? [],
    isLoading: templatesQuery.isLoading,
    error: templatesQuery.error ?? null,
    refetch: templatesQuery.refetch,
  };
}

/**
 * Every template's name and counts, in the same order as the full list - all
 * Home and the start sheet show, without loading every exercise and set.
 */
export function useTemplateSummaries() {
  const summariesQuery = useQuery({
    queryKey: templateKeys.summaries(),
    queryFn: getTemplateSummaries,
  });

  return {
    templates: summariesQuery.data ?? [],
    isLoading: summariesQuery.isLoading,
  };
}

/**
 * The template already called `name`, other than `excludeId` (the one being
 * edited), for a duplicate-name warning; null if there's none.
 */
export function useTemplateWithSameName(name: string, excludeId?: string) {
  const { templates } = useTemplateSummaries();
  return findSameName(name, templates, excludeId);
}
