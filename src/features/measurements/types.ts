export const SUPPORTED_MEASUREMENT_TYPES = [
  "weight",
  "height",
  "chest",
  "waist",
  "hips",
  "shoulders",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const;
export type SupportedMeasurementType =
  (typeof SUPPORTED_MEASUREMENT_TYPES)[number];

export function isSupportedMeasurementType(
  value: string,
): value is SupportedMeasurementType {
  return (SUPPORTED_MEASUREMENT_TYPES as readonly string[]).includes(value);
}

/** Circumferences: one plain length each, on the shared body-measurement screen. */
export const BODY_MEASUREMENT_TYPES = [
  "chest",
  "waist",
  "hips",
  "shoulders",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
] as const satisfies readonly SupportedMeasurementType[];

export type BodyMeasurementType = (typeof BODY_MEASUREMENT_TYPES)[number];

/**
 * For a route param: only the circumferences belong on the body-measurement
 * screen. Weight and height have screens of their own (and units: weight
 * isn't a length).
 */
export function isBodyMeasurementType(
  value: string | undefined,
): value is BodyMeasurementType {
  return (
    value !== undefined &&
    (BODY_MEASUREMENT_TYPES as readonly string[]).includes(value)
  );
}

export const MEASUREMENT_LABELS: Record<SupportedMeasurementType, string> = {
  weight: "Weight",
  height: "Height",
  chest: "Chest",
  waist: "Waist",
  hips: "Hips",
  shoulders: "Shoulders",
  left_arm: "Left arm",
  right_arm: "Right arm",
  left_thigh: "Left thigh",
  right_thigh: "Right thigh",
};
