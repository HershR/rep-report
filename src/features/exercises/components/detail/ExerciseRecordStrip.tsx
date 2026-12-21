import { View } from "react-native";

import type { WeightUnit } from "@/db/schema";
import { ExerciseStat } from "@/features/exercises/components/detail/ExerciseStat";
import type { ExercisePersonalRecords } from "@/features/personal-records/types";
import { weightToText } from "@/lib/units";

type ExerciseRecordStripProps = {
  records: ExercisePersonalRecords;
  weightUnit: WeightUnit;
};

/** The headline records above the tabs. */
export function ExerciseRecordStrip({
  records,
  weightUnit,
}: ExerciseRecordStripProps) {
  return (
    <View className="mt-4 flex-row gap-2">
      <ExerciseStat
        label="EST. 1RM"
        accent
        value={
          records.bestEstimated1RM
            ? weightToText(
                records.bestEstimated1RM.estimatedOneRepMaxKg,
                weightUnit,
              )
            : "—"
        }
      />
      <ExerciseStat
        label="HEAVIEST"
        value={
          records.heaviestWeight
            ? weightToText(records.heaviestWeight.weight, weightUnit)
            : "—"
        }
      />
      {/* Bodyweight sets only, so it is empty for loaded exercises. */}
      {records.mostReps ? (
        <ExerciseStat label="MOST REPS" value={String(records.mostReps.reps)} />
      ) : null}
    </View>
  );
}
