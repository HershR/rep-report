import {
  chartValue,
  draftFromValue,
  EMPTY_DRAFT,
  formatMeasurement,
  inputModeFor,
  latestLengthText,
  parseDraft,
} from "@/features/measurements/measurementInput";
import {
  isBodyMeasurementType,
  isSupportedMeasurementType,
} from "@/features/measurements/types";
import {
  MAX_BODY_WEIGHT_KG,
  parseFeetInches,
  parseMeasurementText,
} from "@/features/measurements/validation";

const kg = { kind: "weight", unit: "kg" } as const;
const lb = { kind: "weight", unit: "lb" } as const;
const cm = { kind: "length", unit: "cm" } as const;
const inch = { kind: "length", unit: "in" } as const;

describe("parseMeasurementText (review M14)", () => {
  test("accepts a comma decimal and converts to canonical units", () => {
    expect(parseMeasurementText("72,5", kg)).toEqual({ ok: true, value: 72.5 });
    expect(parseMeasurementText("10", inch)).toEqual({ ok: true, value: 25.4 });
    const pounds = parseMeasurementText("100", lb);
    expect(pounds.ok && pounds.value).toBeCloseTo(45.359237);
  });

  test("explains what's wrong instead of clearing the field", () => {
    expect(parseMeasurementText("", kg)).toEqual({
      ok: false,
      error: "Enter a value.",
    });
    expect(parseMeasurementText("abc", kg)).toMatchObject({ ok: false });
    expect(parseMeasurementText("-5", kg)).toMatchObject({ ok: false });
    expect(parseMeasurementText("0", kg)).toEqual({
      ok: false,
      error: "Enter a value above 0.",
    });
  });

  test("refuses a slipped digit", () => {
    expect(parseMeasurementText("1800", cm)).toMatchObject({ ok: false });
    expect(
      parseMeasurementText(String(MAX_BODY_WEIGHT_KG + 1), kg),
    ).toMatchObject({
      ok: false,
    });
    expect(parseMeasurementText("2000", lb)).toEqual({
      ok: false,
      error: "That's over 1433 lb - check the value.",
    });
  });

  test("an untouched edit resolves to the stored value, not its rounded display", () => {
    // 60 kg reads "132.28" lb, which would parse back to 60.0012 kg.
    expect(parseMeasurementText("132.28", lb, 60)).toEqual({
      ok: true,
      value: 60,
    });
  });
});

describe("parseFeetInches", () => {
  test("combines feet and inches; either may be blank", () => {
    expect(parseFeetInches("6", "0")).toEqual({ ok: true, value: 72 * 2.54 });
    expect(parseFeetInches("", "70")).toEqual({ ok: true, value: 70 * 2.54 });
    expect(parseFeetInches("5", "")).toEqual({ ok: true, value: 60 * 2.54 });
  });

  test("rejects empty, non-numeric and zero", () => {
    expect(parseFeetInches("", "")).toMatchObject({ ok: false });
    expect(parseFeetInches("five", "")).toMatchObject({ ok: false });
    expect(parseFeetInches("0", "0")).toMatchObject({ ok: false });
  });

  test("an untouched edit keeps the stored height", () => {
    const storedCm = 180;
    const draft = draftFromValue(storedCm, { kind: "feetInches" });
    expect(draft).toMatchObject({ feet: "5", inches: "10.9" });
    expect(parseDraft(draft, { kind: "feetInches" }, storedCm)).toEqual({
      ok: true,
      value: storedCm,
    });
  });
});

describe("inputModeFor", () => {
  test("weight uses the weight unit; height in inches is feet + inches", () => {
    const units = { weightUnit: "lb", heightUnit: "in" } as const;
    expect(inputModeFor("weight", units)).toEqual({ kind: "value", scale: lb });
    expect(inputModeFor("height", units)).toEqual({ kind: "feetInches" });
    expect(inputModeFor("waist", units)).toEqual({
      kind: "value",
      scale: inch,
    });
    expect(
      inputModeFor("height", { weightUnit: "kg", heightUnit: "cm" }),
    ).toEqual({
      kind: "value",
      scale: cm,
    });
  });
});

describe("display helpers", () => {
  test("format and chart values are in the display unit", () => {
    expect(formatMeasurement(60, { kind: "value", scale: lb })).toBe(
      "132.28 lb",
    );
    expect(formatMeasurement(182.88, { kind: "feetInches" })).toBe("6 ft 0 in");
    expect(chartValue(25.4, { kind: "value", scale: inch })).toBe(10);
  });

  test("an edit pre-fills the stored value's display text", () => {
    expect(draftFromValue(60, { kind: "value", scale: lb })).toEqual({
      ...EMPTY_DRAFT,
      value: "132.28",
    });
  });
});

describe("measurement types (review L3)", () => {
  test("only circumferences belong on the body-measurement screen", () => {
    expect(isBodyMeasurementType("waist")).toBe(true);
    expect(isBodyMeasurementType("weight")).toBe(false);
    expect(isBodyMeasurementType("nope")).toBe(false);
    expect(isBodyMeasurementType(undefined)).toBe(false);
  });

  test("weight and height are supported types, others aren't", () => {
    expect(isSupportedMeasurementType("weight")).toBe(true);
    expect(isSupportedMeasurementType("bmi")).toBe(false);
  });
});

describe("latestLengthText", () => {
  test("shows a stored length in the user's unit, or a dash for none", () => {
    expect(latestLengthText(100, "cm")).toBe("100 cm");
    expect(latestLengthText(25.4, "in")).toBe("10 in");
    expect(latestLengthText(undefined, "cm")).toBe("—");
  });
});
