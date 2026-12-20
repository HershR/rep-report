import {
  durationDisplayToSeconds,
  parseDurationText,
  formatDurationInput,
  secondsToDurationDisplay,
} from "@/features/workouts/utils/durationInput";

describe("formatDurationInput", () => {
  test.each([
    ["", ""],
    ["abc", ""],
    ["5", "5"],
    ["45", "45"],
    ["130", "1:30"],
    ["1:30", "1:30"],
    ["10000", "1:00:00"],
    ["12345", "1:23:45"],
    ["123456", "12:34:56"],
    // Digits past six are dropped.
    ["1234567", "12:34:56"],
    // Leading zeros fold away.
    ["0005", "5"],
  ])("%p -> %p", (input, expected) => {
    expect(formatDurationInput(input)).toBe(expected);
  });
});

describe("secondsToDurationDisplay", () => {
  test.each([
    [null, ""],
    [0, ""],
    [5, "5"],
    [90, "1:30"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
    [59.9, "59"],
    [-5, "0"],
  ])("%p -> %p", (seconds, expected) => {
    expect(secondsToDurationDisplay(seconds)).toBe(expected);
  });
});

describe("durationDisplayToSeconds", () => {
  test.each([
    ["", 0],
    ["5", 5],
    ["1:30", 90],
    ["1:02:05", 3725],
    ["12:34:56", 12 * 3600 + 34 * 60 + 56],
  ])("%p -> %p", (display, expected) => {
    expect(durationDisplayToSeconds(display)).toBe(expected);
  });

  test("round-trips with secondsToDurationDisplay", () => {
    for (const seconds of [1, 59, 60, 61, 599, 3599, 3600, 86_399, 359_999]) {
      expect(durationDisplayToSeconds(secondsToDurationDisplay(seconds))).toBe(
        seconds,
      );
    }
  });

  test("typed minutes/seconds over 59 are accepted as-is", () => {
    // "90" is ninety seconds; "1:90" is 1 min + 90 s.
    expect(durationDisplayToSeconds(formatDurationInput("90"))).toBe(90);
    expect(durationDisplayToSeconds(formatDurationInput("190"))).toBe(150);
  });
});

describe("parseDurationText", () => {
  test.each([
    ["", null],
    ["   ", null],
    ["0", null],
    ["0:00", null],
    ["5", 5],
    ["1:30", 90],
  ])("%p -> %p (review M8: empty is null, not 0)", (display, expected) => {
    expect(parseDurationText(display)).toBe(expected);
  });
});
