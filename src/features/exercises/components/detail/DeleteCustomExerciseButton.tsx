import { useState } from "react";
import { toast } from "sonner-native";

import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import {
  useDeleteCustomExercise,
  useExerciseUsage,
} from "@/features/exercises/hooks/useCustomExerciseActions";
import { describeExerciseDeletion } from "@/features/exercises/utils/exerciseDetail";

type DeleteCustomExerciseButtonProps = {
  exerciseId: string;
  name: string;
  /** Leave the exercise screen once it is deleted. */
  onDeleted: () => void;
};

/**
 * The exercise screen's "Delete exercise" for a custom exercise, with its
 * confirmation. The dialog reads where the exercise is used when it opens, so
 * it can say what will happen to workouts and templates.
 */
export function DeleteCustomExerciseButton({
  exerciseId,
  name,
  onDeleted,
}: DeleteCustomExerciseButtonProps) {
  const [open, setOpen] = useState(false);
  const { usage } = useExerciseUsage(open ? exerciseId : null);
  const { deleteCustomExercise, isDeleting } = useDeleteCustomExercise();

  const onConfirm = async () => {
    setOpen(false);
    try {
      await deleteCustomExercise(exerciseId);
      toast.success(`Deleted ${name}`);
      onDeleted();
    } catch {
      // Reported by the global mutation toast; stay on the exercise.
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        className="mt-6"
        disabled={isDeleting}
        onPress={() => setOpen(true)}
      >
        <Text className="text-destructive">Delete exercise</Text>
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Delete ${name}?`}
        description={describeExerciseDeletion(usage)}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void onConfirm()}
      />
    </>
  );
}
