import { format } from "date-fns";
import { View } from "react-native";

import { EmptyState, LoadingState } from "@/components/common";
import { Text } from "@/components/ui/text";
import type { WeightUnit } from "@/db/schema";
import { ExerciseStat } from "@/features/exercises/components/detail/ExerciseStat";
import { mostRecentAchievedAt } from "@/features/exercises/utils/exerciseDetail";
import type { ExercisePersonalRecords } from "@/features/personal-records/types";
import { toDisplayWeight } from "@/lib/units";

type ExerciseRecordsPanelProps = {
  localExerciseId: string | null;
  records: ExercisePersonalRecords | null;
  isLoading: boolean;
  weightUnit: WeightUnit;
};

function volumeText(
  volumeKg: number | null | undefined,
  unit: WeightUnit,
): string {
  return volumeKg != null
    ? Math.round(toDisplayWeight(volumeKg, unit)).toLocaleString()
    : "—";
}

/**
 * The "Records" tab. The headline records sit in the strip above the tabs;
 * this holds the volume records that don't fit there.
 */
export function ExerciseRecordsPanel({
  localExerciseId,
  records,
  isLoading,
  weightUnit,
}: ExerciseRecordsPanelProps) {
  if (!localExerciseId) {
    return (
      <EmptyState message="Save or log this exercise to start tracking personal records." />
    );
  }
  if (isLoading) return <LoadingState />;
  if (!records) {
    return (
      <EmptyState message="Log a workout with this exercise to see personal records." />
    );
  }

  const lastPrDate = mostRecentAchievedAt(records);
  const unitLabel = weightUnit.toUpperCase();
  return (
    <View className="gap-3 pt-2">
      <View className="flex-row gap-2">
        <ExerciseStat
          label={`BEST SET · ${unitLabel}`}
          value={volumeText(records.bestSetVolume?.volume, weightUnit)}
        />
        <ExerciseStat
          label={`BEST SESSION · ${unitLabel}`}
          value={volumeText(records.bestSessionVolume?.volume, weightUnit)}
        />
      </View>
      {lastPrDate ? (
        <Text variant="meta" className="text-text-3 text-center">
          {`LAST PR ${format(new Date(lastPrDate), "PP").toUpperCase()}`}
        </Text>
      ) : null}
    </View>
  );
}
