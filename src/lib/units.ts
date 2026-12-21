import type { DistanceUnit, HeightUnit, WeightUnit } from "@/db/schema";

const KM_PER_MILE = 1.609344;
const KG_PER_LB = 0.45359237;
const CM_PER_INCH = 2.54;

/** Digits with at most one decimal point: "12", "12.5", ".5", "12.". */
const DECIMAL_PATTERN = /^(?:\d+\.?\d*|\.\d+)$/;

/**
 * Parses what someone typed into a number field. Accepts a comma as the
 * decimal separator (many locales' keypads only offer ","), and nothing but a
 * plain non-negative decimal: `Number()` alone also takes "0x10", "1e3" and
 * "-5", and turns "62,5" into NaN.
 */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!DECIMAL_PATTERN.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function toMetricDistance(value: number, unit: DistanceUnit): number {
  return unit === "mi" ? value * KM_PER_MILE : value;
}

export function toDisplayDistance(
  valueInKm: number,
  unit: DistanceUnit,
): number {
  return unit === "mi" ? valueInKm / KM_PER_MILE : valueInKm;
}

export function distanceToText(
  valueInKm: number | null,
  unit: DistanceUnit,
): string {
  if (valueInKm === null) return "";
  return String(Number(toDisplayDistance(valueInKm, unit).toFixed(2)));
}

export function textToMetricDistance(
  text: string,
  unit: DistanceUnit,
): number | null {
  const parsed = parseDecimal(text);
  return parsed === null ? null : toMetricDistance(parsed, unit);
}

export function toMetricWeight(value: number, unit: WeightUnit): number {
  return unit === "lb" ? value * KG_PER_LB : value;
}

export function toDisplayWeight(valueInKg: number, unit: WeightUnit): number {
  return unit === "lb" ? valueInKg / KG_PER_LB : valueInKg;
}

export function weightToText(
  valueInKg: number | null,
  unit: WeightUnit,
): string {
  if (valueInKg === null) return "";
  return String(Number(toDisplayWeight(valueInKg, unit).toFixed(2)));
}

export function textToMetricWeight(
  text: string,
  unit: WeightUnit,
): number | null {
  const parsed = parseDecimal(text);
  return parsed === null ? null : toMetricWeight(parsed, unit);
}

export function toMetricHeight(value: number, unit: HeightUnit): number {
  return unit === "in" ? value * CM_PER_INCH : value;
}

export function toDisplayHeightCm(
  valueInCm: number,
  heightUnit: HeightUnit,
): string {
  if (heightUnit === "in") {
    // Round first, so 71.97 in reads "6 ft 0 in" rather than "5 ft 12 in".
    const totalInches = Number((valueInCm / CM_PER_INCH).toFixed(1));
    const feet = Math.floor(totalInches / 12);
    const inches = Number((totalInches - feet * 12).toFixed(1));
    return `${feet} ft ${inches} in`;
  }
  return `${Number(valueInCm.toFixed(2))} cm`;
}

/**
 * Plain decimal cm/in for single-number length measurements (e.g. circumferences)
 * — unlike toDisplayHeightCm, never splits into feet+inches.
 */
export function toDisplayLengthCm(
  valueInCm: number,
  unit: HeightUnit,
): number {
  return unit === "in" ? valueInCm / CM_PER_INCH : valueInCm;
}

export function lengthToText(
  valueInCm: number | null,
  unit: HeightUnit,
): string {
  if (valueInCm === null) return "";
  return String(Number(toDisplayLengthCm(valueInCm, unit).toFixed(2)));
}

export function textToMetricLength(
  text: string,
  unit: HeightUnit,
): number | null {
  const parsed = parseDecimal(text);
  return parsed === null ? null : toMetricHeight(parsed, unit);
}

/**
 * Display text is rounded to two decimals, so parsing it back is lossy: 60 kg
 * shown in lb reads "132.28", which parses to 60.0012 kg. If committed text is
 * numerically what one of `known` displays as - the field was left untouched,
 * or a value was copied from another set - that canonical value is returned
 * unchanged, so viewing data in another unit never rewrites it. Only genuinely
 * new input is parsed.
 */
function resolveText(
  text: string,
  known: readonly (number | null)[],
  toText: (canonical: number) => string,
  parse: (text: string) => number | null,
): number | null {
  const entered = parseDecimal(text);
  if (entered === null) return null;
  for (const value of known) {
    if (value !== null && Number(toText(value)) === entered) return value;
  }
  return parse(text);
}

/** Canonical kg for committed weight text. See `resolveText`. */
export function resolveWeightText(
  text: string,
  unit: WeightUnit,
  knownKg: readonly (number | null)[] = [],
): number | null {
  return resolveText(
    text,
    knownKg,
    (kg) => weightToText(kg, unit),
    (value) => textToMetricWeight(value, unit),
  );
}

/** Canonical km for committed distance text. See `resolveText`. */
export function resolveDistanceText(
  text: string,
  unit: DistanceUnit,
  knownKm: readonly (number | null)[] = [],
): number | null {
  return resolveText(
    text,
    knownKm,
    (km) => distanceToText(km, unit),
    (value) => textToMetricDistance(value, unit),
  );
}

/** Canonical cm for committed length text. See `resolveText`. */
export function resolveLengthText(
  text: string,
  unit: HeightUnit,
  knownCm: readonly (number | null)[] = [],
): number | null {
  return resolveText(
    text,
    knownCm,
    (cm) => lengthToText(cm, unit),
    (value) => textToMetricLength(value, unit),
  );
}
