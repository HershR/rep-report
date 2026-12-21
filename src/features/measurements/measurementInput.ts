import type { HeightUnit, WeightUnit } from "@/db/schema";
import type { SupportedMeasurementType } from "@/features/measurements/types";
import {
  heightToFeetInches,
  measurementToText,
  parseFeetInches,
  parseMeasurementText,
  type MeasurementScale,
  type ParsedMeasurement,
} from "@/features/measurements/validation";
import {
  lengthToText,
  toDisplayHeightCm,
  toDisplayLengthCm,
  toDisplayWeight,
  weightToText,
} from "@/lib/units";

/**
 * How a measurement is typed: one number in the user's unit, or - for height
 * in imperial - feet and inches.
 */
export type MeasurementInputMode =
  | { kind: "value"; scale: MeasurementScale }
  | { kind: "feetInches" };

/** What's in the fields; `value` for one number, `feet`/`inches` for height. */
export type MeasurementDraft = { value: string; feet: string; inches: string };

export const EMPTY_DRAFT: MeasurementDraft = {
  value: "",
  feet: "",
  inches: "",
};

export function inputModeFor(
  type: SupportedMeasurementType,
  units: { weightUnit: WeightUnit; heightUnit: HeightUnit },
): MeasurementInputMode {
  if (type === "weight") {
    return { kind: "value", scale: { kind: "weight", unit: units.weightUnit } };
  }
  if (type === "height" && units.heightUnit === "in") {
    return { kind: "feetInches" };
  }
  return { kind: "value", scale: { kind: "length", unit: units.heightUnit } };
}

/** Canonical value (kg/cm) for a draft; `knownValue` is the stored value when editing. */
export function parseDraft(
  draft: MeasurementDraft,
  mode: MeasurementInputMode,
  knownValue: number | null = null,
): ParsedMeasurement {
  return mode.kind === "feetInches"
    ? parseFeetInches(draft.feet, draft.inches, knownValue)
    : parseMeasurementText(draft.value, mode.scale, knownValue);
}

/** The fields pre-filled from a stored (canonical) value, for editing. */
export function draftFromValue(
  value: number,
  mode: MeasurementInputMode,
): MeasurementDraft {
  return mode.kind === "feetInches"
    ? { ...EMPTY_DRAFT, ...heightToFeetInches(value) }
    : { ...EMPTY_DRAFT, value: measurementToText(value, mode.scale) };
}

/** A stored value as the history list shows it, unit included. */
export function formatMeasurement(
  value: number,
  mode: MeasurementInputMode,
): string {
  if (mode.kind === "feetInches") return toDisplayHeightCm(value, "in");
  const { scale } = mode;
  return scale.kind === "weight"
    ? `${weightToText(value, scale.unit)} ${scale.unit}`
    : `${lengthToText(value, scale.unit)} ${scale.unit}`;
}

/** A circumference's latest value for a summary row, or "—" if none is logged. */
export function latestLengthText(
  valueInCm: number | undefined,
  unit: HeightUnit,
): string {
  return valueInCm === undefined
    ? "—"
    : `${lengthToText(valueInCm, unit)} ${unit}`;
}

/** A stored value in the unit the chart's axis is labelled in. */
export function chartValue(value: number, mode: MeasurementInputMode): number {
  const display =
    mode.kind === "feetInches"
      ? toDisplayLengthCm(value, "in")
      : mode.scale.kind === "weight"
        ? toDisplayWeight(value, mode.scale.unit)
        : toDisplayLengthCm(value, mode.scale.unit);
  return Number(display.toFixed(1));
}

/** The unit `chartValue` is in, for the chart caption. */
export function chartUnit(mode: MeasurementInputMode): string {
  return mode.kind === "feetInches" ? "in" : mode.scale.unit;
}
