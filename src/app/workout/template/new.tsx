import { useRef, useState } from "react";
import { useRouter } from "expo-router";

import { CustomScreen, ScreenHeader } from "@/components/common";
import { Text } from "@/components/ui/text";
import { useFavoriteExercises } from "@/features/exercises/hooks/useFavoriteExercises";
import { TemplateEditor } from "@/features/templates/components/TemplateEditor";
import { DiscardChangesDialog } from "@/features/templates/components/DiscardChangesDialog";
import { useUnsavedChangesGuard } from "@/features/templates/hooks/useUnsavedChangesGuard";
import { useWorkoutTemplate } from "@/features/templates/hooks/useWorkoutTemplate";
import type { WorkoutTemplateDraft } from "@/features/templates/types";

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

  const onSave = async (draft: WorkoutTemplateDraft) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    let createdId: string;
    try {
      createdId = await saveWorkoutTemplate(draft);
    } catch {
      // The global mutation toast reports it; the form stays as typed.
      submittingRef.current = false;
      return;
    }
    guard.allowLeave();
    router.replace({
      pathname: "/workout/template/[templateId]",
      params: { templateId: createdId },
    });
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

      <DiscardChangesDialog
        guard={guard}
        title="Discard this template?"
        description="It hasn't been saved yet."
      />
    </CustomScreen>
  );
}
