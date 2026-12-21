import { formatRest } from "@/features/workouts/restTimer/formatRest";

describe("formatRest", () => {
  test.each([
    [0, "0:00"],
    [5, "0:05"],
    [65, "1:05"],
    [90, "1:30"],
    [600, "10:00"],
    [3725, "62:05"],
  ])("%p seconds is %p", (seconds, text) => {
    expect(formatRest(seconds)).toBe(text);
  });

  test("never goes negative", () => {
    expect(formatRest(-3)).toBe("0:00");
  });
});
