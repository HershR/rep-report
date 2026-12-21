import {
  buildActivityCalendarMarks,
  FULL_GRADIENT_EXERCISES,
  intensityAlpha,
  MIN_ALPHA,
  withAlpha,
} from "@/features/workouts/utils/activityCalendar";

const colors = {
  primary: "hsl(75 100% 60%)",
  primaryForeground: "hsl(76 100% 2.94%)",
  foreground: "hsl(60 8.3% 95.29%)",
};

describe("withAlpha", () => {
  test("turns a space-separated hsl token into legacy hsla", () => {
    expect(withAlpha("hsl(75 100% 60%)", 0.5)).toBe("hsla(75, 100%, 60%, 0.5)");
    expect(withAlpha("hsl( 240 7.3% 8.04% )", 1)).toBe(
      "hsla(240, 7.3%, 8.04%, 1)",
    );
  });
});

describe("intensityAlpha", () => {
  test("starts at the floor and saturates at the full-gradient count", () => {
    expect(intensityAlpha(0)).toBe(MIN_ALPHA);
    expect(intensityAlpha(FULL_GRADIENT_EXERCISES)).toBe(1);
    expect(intensityAlpha(FULL_GRADIENT_EXERCISES * 3)).toBe(1);
  });

  test("grows linearly in between", () => {
    expect(intensityAlpha(5)).toBeCloseTo(0.6);
  });
});

describe("buildActivityCalendarMarks", () => {
  test("tints each active day, with dark text once the tint is strong", () => {
    const marks = buildActivityCalendarMarks(
      [
        { dateKey: "2026-03-02", exerciseCount: 1, sessionCount: 1 },
        { dateKey: "2026-03-03", exerciseCount: 10, sessionCount: 2 },
      ],
      "2026-03-20",
      colors,
    );
    expect(marks["2026-03-02"].customStyles).toEqual({
      container: {
        backgroundColor: withAlpha(colors.primary, intensityAlpha(1)),
        borderRadius: 16,
      },
      text: { color: colors.foreground },
    });
    expect(marks["2026-03-03"].customStyles.text).toEqual({
      color: colors.primaryForeground,
    });
  });

  test("outlines the selected day, keeping its tint", () => {
    const marks = buildActivityCalendarMarks(
      [{ dateKey: "2026-03-03", exerciseCount: 10, sessionCount: 1 }],
      "2026-03-03",
      colors,
    );
    expect(marks["2026-03-03"].customStyles).toEqual({
      container: {
        backgroundColor: withAlpha(colors.primary, 1),
        borderRadius: 16,
        borderWidth: 2,
        borderColor: colors.foreground,
      },
      text: { color: colors.primaryForeground },
    });
  });

  test("outlines a selected day with no workouts", () => {
    const marks = buildActivityCalendarMarks([], "2026-03-03", colors);
    expect(marks).toEqual({
      "2026-03-03": {
        customStyles: {
          container: {
            borderWidth: 2,
            borderColor: colors.foreground,
            borderRadius: 16,
          },
          text: { color: colors.foreground },
        },
      },
    });
  });
});
