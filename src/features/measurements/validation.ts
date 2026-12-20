import type { HeightUnit, WeightUnit } from "@/db/schema";
import {
  lengthToText,
  parseDecimal,
  resolveLengthText,
  resolveWeightText,
  toDisplayHeightCm,
  toDisplayWeight,
  toDisplayLengthCm,
  toMetricHeight,
  weightToText,
} from "@/lib/units";

/** How an entry is typed: body weight in the weight unit, lengths in the height unit. */
export type MeasurementScale =
  | { kind: "weight"; unit: WeightUnit }
  | { kind: "length"; unit: HeightUnit };

export type ParsedMeasurement =
  | { ok: true; /** Canonical: kg or cm. */ value: number }
  | { ok: false; error: string };

/**
 * Well past any real body (the heaviest recorded person was ~635 kg, the
 * tallest 272 cm): high enough never to refuse a real entry, low enough to
 * catch a slipped digit ("1800" for 180) that would flatten the chart.
 */
export const MAX_BODY_WEIGHT_KG = 650;
export const MAX_LENGTH_CM = 300;

const EMPTY_ERROR = "Enter a value.";
const NOT_A_NUMBER_ERROR = "Enter a number, like 72.5.";
const NOT_POSITIVE_ERROR = "Enter a value above 0.";

function tooHighError(scale: MeasurementScale): string {
  const limit =
    scale.kind === "weight"
      ? Math.round(toDisplayWeight(MAX_BODY_WEIGHT_KG, scale.unit))
      : Math.round(toDisplayLengthCm(MAX_LENGTH_CM, scale.unit));
  return `That's over ${limit} ${scale.unit} - check the value.`;
}

function checkRange(value: number, scale: MeasurementScale): ParsedMeasurement {
  if (value <= 0) return { ok: false, error: NOT_POSITIVE_ERROR };
  const max = scale.kind === "weight" ? MAX_BODY_WEIGHT_KG : MAX_LENGTH_CM;
  if (value > max) return { ok: false, error: tooHighError(scale) };
  return { ok: true, value };
}

/**
 * Validates one typed value and converts it to canonical units. When editing,
 * pass the stored value as `knownValue`: display text is rounded, so an
 * untouched field must resolve back to exactly what was stored rather than
 * drift by re-parsing.
 */
export function parseMeasurementText(
  text: string,
  scale: MeasurementScale,
  knownValue: number | null = null,
): ParsedMeasurement {
  if (!text.trim()) return { ok: false, error: EMPTY_ERROR };
  if (parseDecimal(text) === null) {
    return { ok: false, error: NOT_A_NUMBER_ERROR };
  }
  const value =
    scale.kind === "weight"
      ? resolveWeightText(text, scale.unit, [knownValue])
      : resolveLengthText(text, scale.unit, [knownValue]);
  if (value === null) return { ok: false, error: NOT_A_NUMBER_ERROR };
  return checkRange(value, scale);
}

/** Height typed as feet + inches; either may be left blank (read as 0). */
export function parseFeetInches(
  feetText: string,
  inchesText: string,
  knownCm: number | null = null,
): ParsedMeasurement {
  if (!feetText.trim() && !inchesText.trim()) {
    return { ok: false, error: EMPTY_ERROR };
  }
  const feet = feetText.trim() ? parseDecimal(feetText) : 0;
  const inches = inchesText.trim() ? parseDecimal(inchesText) : 0;
  if (feet === null || inches === null) {
    return { ok: false, error: NOT_A_NUMBER_ERROR };
  }
  const cm = toMetricHeight(feet * 12 + inches, "in");
  // Same drift guard as `resolveLengthText`: if it reads the same as what is
  // stored, it is what is stored.
  const value =
    knownCm !== null &&
    toDisplayHeightCm(knownCm, "in") === toDisplayHeightCm(cm, "in")
      ? knownCm
      : cm;
  return checkRange(value, { kind: "length", unit: "in" });
}

/** The editable text for a stored (canonical) value. */
export function measurementToText(
  value: number,
  scale: MeasurementScale,
): string {
  return scale.kind === "weight"
    ? weightToText(value, scale.unit)
    : lengthToText(value, scale.unit);
}

/** Feet and inches fields for a stored height in cm, rounded like the display. */
export function heightToFeetInches(valueCm: number): {
  feet: string;
  inches: string;
} {
  const totalInches = Number(toDisplayLengthCm(valueCm, "in").toFixed(1));
  const feet = Math.floor(totalInches / 12);
  const inches = Number((totalInches - feet * 12).toFixed(1));
  return { feet: String(feet), inches: String(inches) };
}
