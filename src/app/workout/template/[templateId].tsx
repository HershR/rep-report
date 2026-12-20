import { useState } from "react";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { toast } from "sonner-native";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  LoadingState,
  ScreenHeader,
} from "@/components/common";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { TemplateEditor } from "@/features/templates/components/TemplateEditor";
import { useUnsavedChangesGuard } from "@/features/templates/hooks/useUnsavedChangesGuard";
import { useWorkoutTemplate } from "@/features/templates/hooks/useWorkoutTemplate";
import { useDeleteWorkoutTemplate } from "@/features/templates/hooks/useWorkoutTemplates";
import {
  templateDraftFromEditor,
  type TemplateEditorValue,
} from "@/features/templates/types";

export default function TemplateDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ templateId: string }>();
  const templateId = params.templateId;
  const { favorites } = useFavoriteExercises();
  const { template, isLoading, error, refetch, saveWorkoutTemplate, isSaving } =
    useWorkoutTemplate(templateId);
  const { deleteWorkoutTemplate, isDeleting } = useDeleteWorkoutTemplate();
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const guard = useUnsavedChangesGuard(isDirty);

  // Templates open from Home as well as Saved, so leave the way we came.
  const leave = () => {
    guard.allowLeave();
    if (router.canGoBack()) router.back();
    else router.replace("/saved" as Href);
  };

  const onSave = async (value: TemplateEditorValue) => {
    if (!templateId || !template) return;
    try {
      await saveWorkoutTemplate(templateDraftFromEditor(value));
    } catch {
      // The global mutation toast reports it; the edits stay on screen.
      return;
    }
    toast.success("Template saved");
    leave();
  };

  const onDeleteTemplate = async () => {
    if (!templateId) return;
    try {
      await deleteWorkoutTemplate(templateId);
    } catch {
      return;
    }
    leave();
  };

  const notFound = !isLoading && !error && !template;

  return (
    <CustomScreen scroll>
      <ScreenHeader title="Edit template" />
      <Text variant="body" className="text-text-3 mt-2">
        Update name, exercises, and target sets.
      </Text>

      {isLoading ? <LoadingState className="mt-4" /> : null}
      {error ? (
        <ErrorState
          className="mt-4"
          title="Couldn't load this template"
          onRetry={() => void refetch()}
        />
      ) : null}
      {notFound ? (
        <EmptyState
          className="mt-4"
          message="This template no longer exists."
          actions={[{ label: "Go back", onPress: leave }]}
        />
      ) : null}

      {!isLoading && template ? (
        <>
          <TemplateEditor
            initialTemplate={template}
            favorites={favorites}
            isSaving={isSaving}
            onSave={onSave}
            onDirtyChange={setIsDirty}
          />
          <Button
            variant="ghost"
            disabled={isDeleting}
            onPress={() => setDeleteConfirmOpen(true)}
          >
            <Text className="text-destructive">Delete template</Text>
          </Button>
        </>
      ) : null}

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete this template?"
        description="This can't be undone. The template and its target sets will be permanently removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          void onDeleteTemplate();
        }}
      />

      <ConfirmDialog
        open={guard.isConfirmOpen}
        onOpenChange={(open) => {
          if (!open) guard.cancelDiscard();
        }}
        title="Discard changes?"
        description="Your edits to this template haven't been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={guard.confirmDiscard}
      />
    </CustomScreen>
  );
}
