import {
  availableMetrics,
  chartPointsFor,
} from "@/features/charts/exerciseProgress";
import type { ExerciseSessionPoint } from "@/features/personal-records/types";

const point = (
  t: number,
  maxWeightKg: number,
  maxBodyweightReps = 0,
): ExerciseSessionPoint => ({
  t,
  maxWeightKg,
  sessionVolumeKg: maxWeightKg * 5,
  maxEpleyKg: maxWeightKg * 1.1,
  maxBodyweightReps,
});

describe("chartPointsFor (review M15)", () => {
  test("drops sessions with nothing for the metric instead of plotting 0", () => {
    const series = [point(1, 60), point(2, 0, 10), point(3, 70)];
    expect(chartPointsFor(series, "weight", "kg")).toEqual([
      { t: 1, value: 60 },
      { t: 3, value: 70 },
    ]);
    expect(chartPointsFor(series, "volume", "kg").map((p) => p.t)).toEqual([
      1, 3,
    ]);
    expect(chartPointsFor(series, "reps", "kg")).toEqual([{ t: 2, value: 10 }]);
  });

  test("converts weights to the display unit, but not reps", () => {
    const series = [point(1, 100, 12)];
    expect(chartPointsFor(series, "weight", "lb")).toEqual([
      { t: 1, value: 220.5 },
    ]);
    expect(chartPointsFor(series, "reps", "lb")).toEqual([{ t: 1, value: 12 }]);
  });
});

describe("availableMetrics", () => {
  test("a bodyweight exercise offers reps only", () => {
    expect(availableMetrics([point(1, 0, 8), point(2, 0, 10)])).toEqual([
      "reps",
    ]);
  });

  test("a weighted exercise offers the weight metrics", () => {
    expect(availableMetrics([point(1, 60)])).toEqual([
      "weight",
      "volume",
      "e1rm",
    ]);
  });

  test("a mixed history offers both, weight first", () => {
    expect(availableMetrics([point(1, 0, 8), point(2, 20)])).toEqual([
      "weight",
      "volume",
      "e1rm",
      "reps",
    ]);
  });

  test("nothing logged offers nothing", () => {
    expect(availableMetrics([])).toEqual([]);
  });
});
