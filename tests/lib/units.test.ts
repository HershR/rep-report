import {
  parseDecimal,
  distanceToText,
  lengthToText,
  resolveDistanceText,
  resolveLengthText,
  resolveWeightText,
  textToMetricDistance,
  textToMetricLength,
  textToMetricWeight,
  toDisplayDistance,
  formatHeight,
  toDisplayLength,
  toDisplayWeight,
  toMetricDistance,
  toMetricLength,
  toMetricWeight,
  weightToText,
} from "@/lib/units";

describe("weight", () => {
  test("converts lb <-> kg with the exact international pound", () => {
    expect(toMetricWeight(100, "lb")).toBeCloseTo(45.359237, 12);
    expect(toMetricWeight(100, "kg")).toBe(100);
    expect(toDisplayWeight(45.359237, "lb")).toBeCloseTo(100, 12);
    expect(toDisplayWeight(80, "kg")).toBe(80);
  });

  test("formats to at most two decimals without trailing zeros", () => {
    expect(weightToText(60, "lb")).toBe("132.28");
    expect(weightToText(60, "kg")).toBe("60");
    expect(weightToText(62.5, "kg")).toBe("62.5");
    expect(weightToText(null, "kg")).toBe("");
  });

  test("parses text, rejecting blanks and garbage", () => {
    expect(textToMetricWeight(" 100 ", "kg")).toBe(100);
    expect(textToMetricWeight("100", "lb")).toBeCloseTo(45.359237, 12);
    expect(textToMetricWeight("", "kg")).toBeNull();
    expect(textToMetricWeight("   ", "kg")).toBeNull();
    expect(textToMetricWeight("abc", "kg")).toBeNull();
    expect(textToMetricWeight("Infinity", "kg")).toBeNull();
  });

  test("re-parsing rounded display text drifts (why resolveWeightText exists)", () => {
    const reparsed = textToMetricWeight(weightToText(60, "lb"), "lb");
    expect(reparsed).not.toBe(60);
    // 132.28 lb is 60.0012 kg (the comment in units.ts says 60.0004).
    expect(reparsed).toBeCloseTo(60.0012, 4);
  });

  test("resolveWeightText returns the stored value when the text is what it displays as", () => {
    expect(resolveWeightText("132.28", "lb", [60])).toBe(60);
    // Numerically equal text counts too.
    expect(resolveWeightText("132.280", "lb", [60])).toBe(60);
    // Any of several known values (e.g. copied from the previous set).
    expect(resolveWeightText("132.28", "lb", [null, 50, 60])).toBe(60);
  });

  test("resolveWeightText parses genuinely new input", () => {
    expect(resolveWeightText("135", "lb", [60])).toBeCloseTo(
      135 * 0.45359237,
      12,
    );
    expect(resolveWeightText("70", "kg")).toBe(70);
    expect(resolveWeightText("", "kg", [60])).toBeNull();
    expect(resolveWeightText("abc", "kg", [60])).toBeNull();
  });

  // Review M1: many locales type a comma as the decimal separator (and some
  // keyboards only offer a comma); "62,5" is currently rejected as null.
  test("accepts a comma decimal separator (review M1)", () => {
    expect(textToMetricWeight("62,5", "kg")).toBe(62.5);
    expect(resolveWeightText("62,5", "kg")).toBe(62.5);
  });
});

describe("distance", () => {
  test("converts mi <-> km", () => {
    expect(toMetricDistance(1, "mi")).toBe(1.609344);
    expect(toMetricDistance(5, "km")).toBe(5);
    expect(toDisplayDistance(1.609344, "mi")).toBeCloseTo(1, 12);
    expect(toDisplayDistance(5, "km")).toBe(5);
  });

  test("formats and parses", () => {
    expect(distanceToText(5, "mi")).toBe("3.11");
    expect(distanceToText(5, "km")).toBe("5");
    expect(distanceToText(null, "km")).toBe("");
    expect(textToMetricDistance("3.1", "mi")).toBeCloseTo(3.1 * 1.609344, 12);
    expect(textToMetricDistance("", "mi")).toBeNull();
    expect(textToMetricDistance("x", "mi")).toBeNull();
  });

  test("resolveDistanceText guards stored values from rounding drift", () => {
    expect(resolveDistanceText("3.11", "mi", [5])).toBe(5);
    expect(resolveDistanceText("3.2", "mi", [5])).toBeCloseTo(
      3.2 * 1.609344,
      12,
    );
  });
});

describe("height and length", () => {
  test("converts in -> cm", () => {
    expect(toMetricLength(10, "in")).toBe(25.4);
    expect(toMetricLength(180, "cm")).toBe(180);
  });

  test("shows height as feet and inches", () => {
    expect(formatHeight(180, "in")).toBe("5 ft 10.9 in");
    expect(formatHeight(152.4, "in")).toBe("5 ft 0 in");
    expect(formatHeight(180.25, "cm")).toBe("180.25 cm");
  });

  // Review L1: 182.8 cm is 71.97 in; the inches round up to 12.0 after the
  // feet were floored, giving "5 ft 12 in" instead of carrying into the feet.
  test("carries rounded-up inches into the feet (review L1)", () => {
    expect(formatHeight(182.8, "in")).toBe("6 ft 0 in");
  });

  test("lengths stay plain decimals", () => {
    expect(toDisplayLength(76.2, "in")).toBeCloseTo(30, 12);
    expect(lengthToText(76.2, "in")).toBe("30");
    expect(lengthToText(81.3, "cm")).toBe("81.3");
    expect(lengthToText(null, "in")).toBe("");
    expect(textToMetricLength("30", "in")).toBeCloseTo(76.2, 12);
    expect(textToMetricLength("", "in")).toBeNull();
  });

  test("resolveLengthText guards stored values from rounding drift", () => {
    // 80 cm -> 31.496 in -> "31.5" -> 80.01 cm if re-parsed.
    expect(textToMetricLength(lengthToText(80, "in"), "in")).not.toBe(80);
    expect(resolveLengthText("31.5", "in", [80])).toBe(80);
  });
});

describe("parseDecimal (review M1)", () => {
  test.each([
    ["12", 12],
    [" 12.5 ", 12.5],
    ["62,5", 62.5],
    [".5", 0.5],
    ["12.", 12],
    ["0", 0],
  ])("%p parses to %p", (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });

  test.each([
    "",
    "  ",
    "-5",
    "1e3",
    "0x10",
    "Infinity",
    "1.2.3",
    "1,2,3",
    "12 kg",
    ".",
    ",",
  ])("%p is rejected", (text) => {
    expect(parseDecimal(text)).toBeNull();
  });
});
