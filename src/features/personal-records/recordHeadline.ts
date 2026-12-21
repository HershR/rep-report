import type { WeightUnit } from "@/db/schema";
import type { ExercisePersonalRecordsSummary } from "@/features/personal-records/types";
import { weightToText } from "@/lib/units";

/**
 * The one figure the Records list shows for an exercise: its heaviest set
 * ("100 kg × 5"), or its most reps when it has no weighted set, or "—".
 */
export function recordHeadline(
  record: Pick<ExercisePersonalRecordsSummary, "heaviestWeight" | "mostReps">,
  weightUnit: WeightUnit,
): string {
  if (record.heaviestWeight) {
    const weightText = `${weightToText(record.heaviestWeight.weight, weightUnit)} ${weightUnit}`;
    return record.heaviestWeight.reps !== null
      ? `${weightText} × ${record.heaviestWeight.reps}`
      : weightText;
  }
  if (record.mostReps) {
    return `${record.mostReps.reps} reps`;
  }
  return "—";
}
