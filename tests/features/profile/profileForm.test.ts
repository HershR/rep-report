import {
  EMPTY_PROFILE_FORM,
  isProfileFormComplete,
  profileFormValuesFrom,
  toProfileInput,
} from "@/features/profile/utils/profileForm";
import {
  unitsForSystem,
  unitSystemOf,
} from "@/features/settings/utils/unitSystem";

/** Local time (TZ is pinned to America/New_York in tests/setup/globalSetup.js). */
const local = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe("profile form", () => {
  test("starts blank for onboarding", () => {
    expect(EMPTY_PROFILE_FORM).toEqual({ displayName: "", dateOfBirth: null });
    expect(isProfileFormComplete(EMPTY_PROFILE_FORM)).toBe(false);
  });

  test("pre-fills from the stored profile", () => {
    expect(
      profileFormValuesFrom({ displayName: "Ada", dateOfBirth: "1990-02-28" }),
    ).toEqual({ displayName: "Ada", dateOfBirth: local(1990, 2, 28) });
    expect(
      profileFormValuesFrom({ displayName: "Ada", dateOfBirth: null }),
    ).toEqual({ displayName: "Ada", dateOfBirth: null });
    expect(profileFormValuesFrom(null)).toEqual(EMPTY_PROFILE_FORM);
  });

  test("needs a name that isn't only whitespace", () => {
    expect(
      isProfileFormComplete({ displayName: "  ", dateOfBirth: null }),
    ).toBe(false);
    expect(
      isProfileFormComplete({ displayName: " A ", dateOfBirth: null }),
    ).toBe(true);
  });

  test("saves a trimmed name and the date of birth as a calendar day", () => {
    expect(
      toProfileInput({
        displayName: "  Ada  ",
        dateOfBirth: local(2000, 1, 1),
      }),
    ).toEqual({ displayName: "Ada", dateOfBirth: "2000-01-01" });
    expect(toProfileInput({ displayName: "Ada", dateOfBirth: null })).toEqual({
      displayName: "Ada",
      dateOfBirth: null,
    });
  });
});

describe("unit system", () => {
  test("switches every unit together", () => {
    expect(unitsForSystem("metric")).toEqual({
      weightUnit: "kg",
      heightUnit: "cm",
      distanceUnit: "km",
    });
    expect(unitsForSystem("imperial")).toEqual({
      weightUnit: "lb",
      heightUnit: "in",
      distanceUnit: "mi",
    });
  });

  test("is read from the height unit", () => {
    expect(unitSystemOf("in")).toBe("imperial");
    expect(unitSystemOf("cm")).toBe("metric");
  });
});
