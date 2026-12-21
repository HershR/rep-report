import { MEASUREMENT_TYPES, type MeasurementType } from "@/db/schema";

/** Defined with the table, which checks it. */
export const SUPPORTED_MEASUREMENT_TYPES = MEASUREMENT_TYPES;
export type SupportedMeasurementType = MeasurementType;

/** One entry. `value` is canonical: kg for weight, cm for every other type. */
export type Measurement = {
  id: string;
  measurementType: SupportedMeasurementType;
  value: number;
  measuredAt: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

/** The latest entry of each type; a type with no entries is absent. */
export type LatestMeasurements = Partial<
  Record<SupportedMeasurementType, Measurement>
>;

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
