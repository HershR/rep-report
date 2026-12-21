import type { TrackingType } from "@/db/schema";

/** WGER's "Cardio" category - and the one custom exercises pick for cardio. */
const CARDIO_CATEGORY = "cardio";

/**
 * The tracking type an exercise starts with. The category is the only signal:
 * the old name heuristic ("row", "run", ...) misfiled barbell rows, crunches and
 * narrow-grip presses as cardio.
 */
export function trackingTypeForCategory(
  category: string | null | undefined,
): TrackingType {
  return category?.trim().toLowerCase() === CARDIO_CATEGORY
    ? "duration_distance"
    : "weight_reps";
}

/** Sets are logged as time + distance rather than reps × weight. */
export function isDurationTracked(trackingType: TrackingType): boolean {
  return trackingType === "duration_distance";
}

/** What the custom-exercise picker offers, in display order. */
export const TRACKING_TYPE_OPTIONS: readonly {
  value: TrackingType;
  label: string;
}[] = [
  { value: "weight_reps", label: "Weight & reps" },
  { value: "duration_distance", label: "Time & distance" },
];

/**
 * The tracking type a form shows: the user's explicit pick once they've made
 * one, otherwise whatever the chosen category implies.
 */
export function resolveTrackingType(
  category: string | null | undefined,
  explicit: TrackingType | null,
): TrackingType {
  return explicit ?? trackingTypeForCategory(category);
}
