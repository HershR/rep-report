import type { WeightUnit } from "@/db/schema";
import type { ChartPoint } from "@/features/charts/components/ProgressLineChart";
import type { ExerciseSessionPoint } from "@/features/personal-records/types";
import { toDisplayWeight } from "@/lib/units";

export type ExerciseChartMetric = "weight" | "volume" | "e1rm" | "reps";

const WEIGHT_METRICS: readonly ExerciseChartMetric[] = [
  "weight",
  "volume",
  "e1rm",
];

function rawValue(
  point: ExerciseSessionPoint,
  metric: ExerciseChartMetric,
): number {
  switch (metric) {
    case "weight":
      return point.maxWeightKg;
    case "volume":
      return point.sessionVolumeKg;
    case "e1rm":
      return point.maxEpleyKg;
    case "reps":
      return point.maxBodyweightReps;
  }
}

/**
 * The metrics this exercise has something to plot for: the weight metrics
 * once any session had a weighted set, reps once any had a bodyweight set.
 * Weighted first, so a mixed history opens on weight as before.
 */
export function availableMetrics(
  series: ExerciseSessionPoint[],
): ExerciseChartMetric[] {
  const metrics: ExerciseChartMetric[] = [];
  if (series.some((point) => point.maxWeightKg > 0)) {
    metrics.push(...WEIGHT_METRICS);
  }
  if (series.some((point) => point.maxBodyweightReps > 0)) {
    metrics.push("reps");
  }
  return metrics;
}

/**
 * Chart points for one metric, in display units. A session with nothing for
 * the metric (a bodyweight session on the weight chart) is left out rather
 * than drawn as a dip to 0.
 */
export function chartPointsFor(
  series: ExerciseSessionPoint[],
  metric: ExerciseChartMetric,
  weightUnit: WeightUnit,
): ChartPoint[] {
  return series.flatMap((point) => {
    const raw = rawValue(point, metric);
    if (!(raw > 0)) return [];
    const value =
      metric === "reps"
        ? raw
        : Number(toDisplayWeight(raw, weightUnit).toFixed(1));
    return [{ t: point.t, value }];
  });
}
