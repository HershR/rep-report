import { format } from "date-fns";

import type { HeightUnit, WeightUnit } from "@/db/schema";
import { ageOn, parseDateOfBirth } from "@/features/profile/utils/dateOfBirth";
import { toDisplayHeightCm, toDisplayWeight, weightToText } from "@/lib/units";

/** What a readout shows when there's nothing to show. */
export const EMPTY_STAT = "—";

/** Up to two initials from the display name, or a dash for none. */
export function initialsOf(displayName: string | null | undefined): string {
  return (
    (displayName ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || EMPTY_STAT
  );
}

/**
 * The line under the name: when the profile was made and how many workouts
 * were finished since, already uppercased for a mono label.
 */
export function memberSinceLabel(
  createdAt: string | null | undefined,
  sessionTotal: number,
): string {
  if (!createdAt) return "SET UP YOUR PROFILE";
  return [
    `TRAINING SINCE ${format(new Date(createdAt), "MMM yyyy").toUpperCase()}`,
    sessionTotal > 0
      ? `${sessionTotal} SESSION${sessionTotal === 1 ? "" : "S"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Whole years old on `today`, from the stored date of birth. */
export function ageLabel(
  storedDateOfBirth: string | null | undefined,
  today: Date,
): string {
  const dateOfBirth = parseDateOfBirth(storedDateOfBirth);
  return dateOfBirth ? String(ageOn(dateOfBirth, today)) : EMPTY_STAT;
}

/** A body weight (canonical kg) with its unit. */
export function weightLabel(
  valueInKg: number | null,
  unit: WeightUnit,
): string {
  return valueInKg === null
    ? EMPTY_STAT
    : `${weightToText(valueInKg, unit)} ${unit}`;
}

/**
 * The change from the previous weigh-in to the latest, signed and rounded to
 * 0.1 in the display unit; undefined when there's no change to show.
 */
export function weightChangeLabel(
  latestKg: number | null,
  previousKg: number | null,
  unit: WeightUnit,
): string | undefined {
  if (latestKg === null || previousKg === null) return undefined;
  const change =
    toDisplayWeight(latestKg, unit) - toDisplayWeight(previousKg, unit);
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return undefined;
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)} ${unit}`;
}

/** A height (canonical cm) as the profile shows it: ft/in or cm. */
export function heightLabel(
  valueInCm: number | null,
  unit: HeightUnit,
): string {
  return valueInCm === null ? EMPTY_STAT : toDisplayHeightCm(valueInCm, unit);
}
