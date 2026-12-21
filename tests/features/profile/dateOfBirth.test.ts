import {
  ageOn,
  formatDateOfBirth,
  parseDateOfBirth,
} from "@/features/profile/utils/dateOfBirth";

/** Local time (TZ is pinned to America/New_York in tests/setup/globalSetup.js). */
const local = (y: number, m: number, d: number, h = 0) =>
  new Date(y, m - 1, d, h);

describe("date of birth (review L2)", () => {
  test("is stored as the picked local calendar day", () => {
    expect(formatDateOfBirth(local(2000, 1, 1))).toBe("2000-01-01");
    // Late in the evening is still that day, though it's the next day in UTC.
    expect(formatDateOfBirth(local(2000, 1, 1, 22))).toBe("2000-01-01");
  });

  test("the date-only form reads back as local midnight of that day", () => {
    expect(parseDateOfBirth("2000-01-01")).toEqual(local(2000, 1, 1));
    expect(formatDateOfBirth(parseDateOfBirth("1990-02-28") as Date)).toBe(
      "1990-02-28",
    );
  });

  test("a legacy toISOString() value reads as the local day it was picked on", () => {
    // What the old code wrote for local midnight, 1 Jan 2000, in New York.
    const legacy = local(2000, 1, 1).toISOString();
    expect(legacy).toBe("2000-01-01T05:00:00.000Z");
    expect(parseDateOfBirth(legacy)).toEqual(local(2000, 1, 1));
    // A picker time later in the day: the UTC string already reads 2 Jan.
    const evening = local(2000, 1, 1, 21).toISOString();
    expect(evening.startsWith("2000-01-02")).toBe(true);
    expect(parseDateOfBirth(evening)).toEqual(local(2000, 1, 1));
  });

  test("missing or unreadable values are null", () => {
    expect(parseDateOfBirth(null)).toBeNull();
    expect(parseDateOfBirth(undefined)).toBeNull();
    expect(parseDateOfBirth("")).toBeNull();
    expect(parseDateOfBirth("not a date")).toBeNull();
  });

  test("age turns over on the birthday itself", () => {
    const dob = parseDateOfBirth("2000-06-15") as Date;
    expect(ageOn(dob, local(2026, 6, 14))).toBe(25);
    expect(ageOn(dob, local(2026, 6, 15))).toBe(26);
  });
});
