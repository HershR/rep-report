import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { ExerciseRow } from "@/features/exercises/components/ExerciseRow";
import type { Exercise } from "@/features/exercises/types";
import type { SavedRow } from "@/features/exercises/utils/savedRows";
import { TemplateCard } from "@/features/templates/components/TemplateCard";
import type { WorkoutTemplate } from "@/features/templates/types";
import { templateMarker } from "@/features/templates/utils/templateMarker";

type SavedRowItemProps = {
  row: SavedRow;
  index: number;
  onOpenExercise: (exercise: Exercise) => void;
  onRemoveExercise: (exercise: Exercise) => void;
  onOpenTemplate: (template: WorkoutTemplate) => void;
  onDeleteTemplate: (template: WorkoutTemplate) => void;
};

/** One row of the Saved list, whatever its kind. */
export function SavedRowItem({
  row,
  index,
  onOpenExercise,
  onRemoveExercise,
  onOpenTemplate,
  onDeleteTemplate,
}: SavedRowItemProps) {
  switch (row.kind) {
    case "loading":
      return <LoadingState />;
    case "error":
      return <ErrorState title={row.message} />;
    case "empty":
      return <EmptyState message={row.message} />;
    case "exercise":
      return (
        <ExerciseRow
          name={row.exercise.name}
          category={row.exercise.category}
          imageUrl={row.exercise.imageUrl}
          isFavorite
          source={row.exercise.source}
          onPress={() => onOpenExercise(row.exercise)}
          // A custom exercise is always saved: there's nothing to un-save.
          onToggleFavorite={
            row.exercise.source === "custom"
              ? undefined
              : () => onRemoveExercise(row.exercise)
          }
        />
      );
    case "template":
      return (
        <TemplateCard
          template={row.template}
          marker={templateMarker(index)}
          onPress={() => onOpenTemplate(row.template)}
          onDelete={() => onDeleteTemplate(row.template)}
        />
      );
  }
}
