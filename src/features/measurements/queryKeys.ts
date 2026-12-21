import type { SupportedMeasurementType } from "@/features/measurements/types";

/** Every measurement query key; see `workoutKeys`. */
export const measurementKeys = {
  /** Prefix of every measurement query. */
  all: () => ["measurements"] as const,
  /** One type's history, oldest first; its latest entry is the last one. */
  history: (type: SupportedMeasurementType) =>
    ["measurements", type, "history"] as const,
  /** The latest value of every type, in one query. */
  latestByType: () => ["measurements", "latest-by-type"] as const,
};
