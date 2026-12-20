import type {
  TemplateCounts,
  WorkoutTemplate,
} from "@/features/templates/types";

/** A loaded template's counts, as `getTemplateSummaries` returns them. */
export function countTemplate(template: WorkoutTemplate): TemplateCounts {
  return {
    exerciseCount: template.exercises.length,
    setCount: template.exercises.reduce(
      (total, exercise) => total + exercise.sets.length,
      0,
    ),
  };
}

/**
 * The one-line "what is in this template" summary, shared by the Saved card,
 * the Home shortcut and the start sheet so they cannot describe the same
 * template differently.
 *
 * The mockup also carries an estimated duration ("~52 MIN"); that is left off
 * until there is something real to base it on rather than a guess presented in
 * the same voice as the counts.
 */
export function summarizeTemplate({
  exerciseCount,
  setCount,
}: TemplateCounts): string {
  return `${exerciseCount} EX · ${setCount} SET${setCount === 1 ? "" : "S"}`;
}
