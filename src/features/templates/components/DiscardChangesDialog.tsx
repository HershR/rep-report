import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import type { UnsavedChangesGuard } from "@/features/templates/hooks/useUnsavedChangesGuard";

type DiscardChangesDialogProps = {
  guard: UnsavedChangesGuard;
  title: string;
  description: string;
};

/** Asks before leaving an editor that `useUnsavedChangesGuard` held back. */
export function DiscardChangesDialog({
  guard,
  title,
  description,
}: DiscardChangesDialogProps) {
  return (
    <ConfirmDialog
      open={guard.isConfirmOpen}
      onOpenChange={(open) => {
        if (!open) guard.cancelDiscard();
      }}
      title={title}
      description={description}
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      destructive
      onConfirm={guard.confirmDiscard}
    />
  );
}
