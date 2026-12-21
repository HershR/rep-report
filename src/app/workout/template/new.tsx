import { useRef, useState } from "react";
import { useRouter, type Href } from "expo-router";

import { CustomScreen, ScreenHeader } from "@/components/common";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Text } from "@/components/ui/text";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { TemplateEditor } from "@/features/templates/components/TemplateEditor";
import { useUnsavedChangesGuard } from "@/features/templates/hooks/useUnsavedChangesGuard";
import { useWorkoutTemplate } from "@/features/templates/hooks/useWorkoutTemplate";
import {
  templateDraftFromEditor,
  type TemplateEditorValue,
} from "@/features/templates/types";

export default function NewTemplateScreen() {
  const router = useRouter();
  const { favorites } = useFavoriteExercises();
  const { saveWorkoutTemplate, isSaving } = useWorkoutTemplate();
  const [isDirty, setIsDirty] = useState(false);
  const guard = useUnsavedChangesGuard(isDirty);
  /**
   * Set from the first tap until the screen is replaced: the button is enabled
   * again as soon as the save settles, and a second tap during the transition
   * would create the template twice.
   */
  const submittingRef = useRef(false);

  const onSave = async (value: TemplateEditorValue) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    let createdId: string;
    try {
      createdId = await saveWorkoutTemplate(templateDraftFromEditor(value));
    } catch {
      // The global mutation toast reports it; the form stays as typed.
      submittingRef.current = false;
      return;
    }
    guard.allowLeave();
    router.replace(`/workout/template/${createdId}` as Href);
  };

  return (
    <CustomScreen scroll>
      <ScreenHeader title="New template" />
      <Text variant="body" className="text-text-3 mt-2">
        Build template using saved exercises.
      </Text>
      <TemplateEditor
        favorites={favorites}
        isSaving={isSaving}
        onSave={onSave}
        onDirtyChange={setIsDirty}
      />

      <ConfirmDialog
        open={guard.isConfirmOpen}
        onOpenChange={(open) => {
          if (!open) guard.cancelDiscard();
        }}
        title="Discard this template?"
        description="It hasn't been saved yet."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={guard.confirmDiscard}
      />
    </CustomScreen>
  );
}
