import {
  differenceInYears,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";

/**
 * A date of birth is a calendar date, not an instant, so it is stored as plain
 * `yyyy-MM-dd` and read back as that day's local midnight. Storing a UTC
 * instant (`toISOString()`) would shift the day: east of UTC, local midnight
 * on 1 Jan is still 31 Dec in UTC, so the age could read one year off. Older
 * rows were stored that way, which is why `parseDateOfBirth` reads both.
 */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** The stored form of a picked date: its local calendar day. */
export function formatDateOfBirth(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Reads either stored form, as local midnight of the intended day.
 *
 * Older rows hold a full ISO instant, from `toISOString()` on the picker's
 * Date - local midnight (or another time that day) on the device that wrote
 * it. The intended day is that instant's *local* date, not the date written
 * in the string: for 1 Jan picked in Berlin the string reads
 * "1999-12-31T23:00:00.000Z", and only converting back to local time gives
 * 1 Jan. This assumes the device's time zone hasn't changed since; nothing
 * better can be recovered from an instant. Saving the profile again rewrites
 * it in the date-only form.
 */
export function parseDateOfBirth(
  stored: string | null | undefined,
): Date | null {
  if (!stored) return null;
  const trimmed = stored.trim();
  const parsed = DATE_ONLY.test(trimmed)
    ? parseISO(trimmed)
    : startOfDay(new Date(trimmed));
  return isValid(parsed) ? parsed : null;
}

/** Whole years old on `today`. */
export function ageOn(dateOfBirth: Date, today: Date): number {
  return differenceInYears(today, dateOfBirth);
}
