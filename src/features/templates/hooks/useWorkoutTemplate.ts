import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { invalidateTemplateQueries } from "@/features/templates/hooks/invalidateTemplateQueries";
import { templateKeys } from "@/features/templates/queryKeys";
import {
  getWorkoutTemplateById,
  saveWorkoutTemplate,
} from "@/features/templates/repositories/templateRepository";
import {
  templateDraftFromEditor,
  type TemplateEditorValue,
} from "@/features/templates/utils/templateEditorForm";

/**
 * One template for the editor. `saveWorkoutTemplate` takes the submitted form
 * and resolves to the saved id; with no template id it creates one.
 */
export function useWorkoutTemplate(templateId?: string) {
  const queryClient = useQueryClient();

  const templateQuery = useQuery({
    queryKey: templateKeys.detail(templateId),
    enabled: Boolean(templateId),
    queryFn: () => getWorkoutTemplateById(templateId as string),
  });

  const saveMutation = useMutation({
    mutationFn: (value: TemplateEditorValue) =>
      saveWorkoutTemplate(templateId ?? null, templateDraftFromEditor(value)),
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
