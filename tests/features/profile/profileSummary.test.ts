import {
  ageLabel,
  EMPTY_STAT,
  heightLabel,
  initialsOf,
  memberSinceLabel,
  weightChangeLabel,
  weightLabel,
} from "@/features/profile/utils/profileSummary";

/** Local time (TZ is pinned to America/New_York in tests/setup/globalSetup.js). */
const local = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe("initialsOf", () => {
  test("takes the first letter of up to two words, uppercased", () => {
    expect(initialsOf("ada lovelace")).toBe("AL");
    expect(initialsOf("  Grace   Brewster Hopper ")).toBe("GB");
    expect(initialsOf("Cher")).toBe("C");
  });

  test("is a dash without a name", () => {
    expect(initialsOf("")).toBe(EMPTY_STAT);
    expect(initialsOf("   ")).toBe(EMPTY_STAT);
    expect(initialsOf(null)).toBe(EMPTY_STAT);
    expect(initialsOf(undefined)).toBe(EMPTY_STAT);
  });
});

describe("memberSinceLabel", () => {
  test("asks for a profile when there is none", () => {
    expect(memberSinceLabel(null, 3)).toBe("SET UP YOUR PROFILE");
  });

  test("shows the start month and the session count", () => {
    const createdAt = "2026-03-15T12:00:00.000Z";
    expect(memberSinceLabel(createdAt, 0)).toBe("TRAINING SINCE MAR 2026");
    expect(memberSinceLabel(createdAt, 1)).toBe(
      "TRAINING SINCE MAR 2026 · 1 SESSION",
    );
    expect(memberSinceLabel(createdAt, 12)).toBe(
      "TRAINING SINCE MAR 2026 · 12 SESSIONS",
    );
  });
});

describe("ageLabel", () => {
  test("is whole years on the given day", () => {
    expect(ageLabel("2000-06-15", local(2026, 6, 14))).toBe("25");
    expect(ageLabel("2000-06-15", local(2026, 6, 15))).toBe("26");
  });

  test("is a dash without a valid date of birth", () => {
    expect(ageLabel(null, local(2026, 1, 1))).toBe(EMPTY_STAT);
    expect(ageLabel("not a date", local(2026, 1, 1))).toBe(EMPTY_STAT);
  });
});

describe("weightLabel and heightLabel", () => {
  test("convert canonical values into the display unit", () => {
    expect(weightLabel(80, "kg")).toBe("80 kg");
    expect(weightLabel(45.359237, "lb")).toBe("100 lb");
    expect(heightLabel(180, "cm")).toBe("180 cm");
    expect(heightLabel(182.88, "in")).toBe("6 ft 0 in");
  });

  test("are a dash with nothing logged", () => {
    expect(weightLabel(null, "kg")).toBe(EMPTY_STAT);
    expect(heightLabel(null, "in")).toBe(EMPTY_STAT);
  });
});

describe("weightChangeLabel", () => {
  test("is signed and rounded to 0.1 in the display unit", () => {
    expect(weightChangeLabel(81.25, 80, "kg")).toBe("+1.3 kg");
    expect(weightChangeLabel(79, 80, "kg")).toBe("−1 kg");
    expect(weightChangeLabel(80, 80 + 0.45359237, "lb")).toBe("−1 lb");
  });

  test("is absent without two weigh-ins or with no visible change", () => {
    expect(weightChangeLabel(80, null, "kg")).toBeUndefined();
    expect(weightChangeLabel(null, 80, "kg")).toBeUndefined();
    expect(weightChangeLabel(80.02, 80, "kg")).toBeUndefined();
  });
});
