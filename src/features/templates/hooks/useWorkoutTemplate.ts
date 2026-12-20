import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  invalidateTemplateQueries,
  templateQueryKey,
} from "@/features/templates/hooks/templateQueryKeys";
import {
  getWorkoutTemplateById,
  saveWorkoutTemplate,
} from "@/features/templates/repositories/templateRepository";
import type { WorkoutTemplateDraft } from "@/features/templates/types";

/** One template for the editor. With no id, `saveWorkoutTemplate` creates one. */
export function useWorkoutTemplate(templateId?: string) {
  const queryClient = useQueryClient();

  const templateQuery = useQuery({
    queryKey: templateQueryKey(templateId),
    enabled: Boolean(templateId),
    queryFn: () => getWorkoutTemplateById(templateId as string),
  });

  const saveMutation = useMutation({
    mutationFn: (draft: WorkoutTemplateDraft) =>
      saveWorkoutTemplate(templateId ?? null, draft),
    onSuccess: (savedId) =>
      invalidateTemplateQueries(queryClient, {
        templateId: savedId,
        deleted: false,
      }),
  });

  return {
    template: templateQuery.data ?? null,
    isLoading: templateQuery.isLoading,
    error: templateQuery.error ?? null,
    refetch: templateQuery.refetch,
    saveWorkoutTemplate: saveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
  };
}
