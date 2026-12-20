import { useState } from "react";
import { View } from "react-native";

import { EmptyState, ErrorState, LoadingState } from "@/components/common";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { WeightUnit } from "@/db/schema";
import { ProgressLineChart } from "@/features/charts/components/ProgressLineChart";
import {
  availableMetrics,
  chartPointsFor,
  type ExerciseChartMetric,
} from "@/features/charts/exerciseProgress";
import { useExerciseChart } from "@/features/charts/hooks/useExerciseChart";

type ExerciseProgressChartProps = {
  exerciseId: string;
  weightUnit: WeightUnit;
  /** Cardio is excluded from strength progress, so there is nothing to chart. */
  isCardio?: boolean;
};

const TAB_LABEL: Record<ExerciseChartMetric, string> = {
  weight: "Max weight",
  volume: "Volume",
  e1rm: "Est. 1RM",
  reps: "Reps",
};

const METRIC_LABEL: Record<ExerciseChartMetric, string> = {
  weight: "Heaviest set",
  volume: "Session volume",
  e1rm: "Estimated 1RM",
  reps: "Most reps",
};

const EMPTY_MESSAGE =
  "Log at least two sessions with this exercise to see progress.";

export function ExerciseProgressChart({
  exerciseId,
  weightUnit,
  isCardio = false,
}: ExerciseProgressChartProps) {
  const { data, isLoading, isError, refetch } = useExerciseChart(exerciseId);
  const [picked, setPicked] = useState<ExerciseChartMetric | null>(null);

  if (isCardio) {
    return (
      <EmptyState message="Progress charts track strength work, so cardio isn't charted." />
    );
  }
  if (isLoading) return <LoadingState />;
  if (isError) {
    return (
      <ErrorState
        title="Couldn't load this chart"
        onRetry={() => void refetch()}
      />
    );
  }

  const series = data ?? [];
  const metrics = availableMetrics(series);
  // A bodyweight exercise has no weight series, so it opens on reps.
  const metric =
    picked !== null && metrics.includes(picked)
      ? picked
      : (metrics[0] ?? "weight");
  const points = chartPointsFor(series, metric, weightUnit);
  const caption =
    metric === "reps"
      ? `${METRIC_LABEL[metric]} · last 3 months`
      : `${METRIC_LABEL[metric]} · ${weightUnit} · last 3 months`;

  return (
    <View className="gap-3">
      {metrics.length > 1 ? (
        <Tabs
          value={metric}
          onValueChange={(value) => setPicked(value as ExerciseChartMetric)}
        >
          <TabsList className="w-full">
            {metrics.map((option) => (
              <TabsTrigger key={option} value={option} className="flex-1">
                <Text>{TAB_LABEL[option]}</Text>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : null}

      <ProgressLineChart
        points={points}
        emptyMessage={EMPTY_MESSAGE}
        formatY={(value) => `${Math.round(value)}`}
      />
      <Text variant="meta" className="text-text-3 text-center">
        {caption.toUpperCase()}
      </Text>
    </View>
  );
}
