import type { WorkoutDailyTotal } from "@/features/workouts/utils/dailyTotals";

/*
 * The history calendar's day marks: each day with a finished workout is tinted
 * by how many exercises it held, and the selected day is outlined. Pure (the
 * colors come in as tokens), so the shading rules are tested without the
 * calendar.
 */

/** Exercises-per-day at which the calendar cell reaches full color intensity. */
export const FULL_GRADIENT_EXERCISES = 10;
/** Floor so any activity day stays visible even with a single exercise. */
export const MIN_ALPHA = 0.2;
/** From this tint up the day's number switches to the on-primary color. */
const DARK_TEXT_ALPHA = 0.5;
const CELL_RADIUS = 16;

export type ActivityDayMark = {
  customStyles: {
    container: {
      backgroundColor?: string;
      borderRadius: number;
      borderWidth?: number;
      borderColor?: string;
    };
    text: { color: string };
  };
};

/** Marks by `yyyy-MM-dd`, the shape react-native-calendars' `markedDates` takes. */
export type ActivityCalendarMarks = Record<string, ActivityDayMark>;

export type ActivityCalendarColors = {
  primary: string;
  primaryForeground: string;
  foreground: string;
};

/** Reformats a `"hsl(h s% l%)"` token into `"hsla(h, s%, l%, a)"` (legacy comma syntax). */
export function withAlpha(hsl: string, alpha: number): string {
  const inner = hsl
    .replace(/^hsl\(/, "")
    .replace(/\)$/, "")
    .trim();
  const [h, s, l] = inner.split(/\s+/);
  return `hsla(${h}, ${s}, ${l}, ${alpha})`;
}

/** Tint strength for a day: MIN_ALPHA for one exercise, 1 from FULL_GRADIENT_EXERCISES on. */
export function intensityAlpha(exerciseCount: number): number {
  const ratio =
    Math.min(exerciseCount, FULL_GRADIENT_EXERCISES) / FULL_GRADIENT_EXERCISES;
  return MIN_ALPHA + (1 - MIN_ALPHA) * ratio;
}

export function buildActivityCalendarMarks(
  dailyTotals: readonly WorkoutDailyTotal[],
  selectedDateKey: string,
  colors: ActivityCalendarColors,
): ActivityCalendarMarks {
  const marks: ActivityCalendarMarks = {};
  for (const day of dailyTotals) {
    const alpha = intensityAlpha(day.exerciseCount);
    marks[day.dateKey] = {
      customStyles: {
        container: {
          backgroundColor: withAlpha(colors.primary, alpha),
          borderRadius: CELL_RADIUS,
        },
        text: {
          color:
            alpha >= DARK_TEXT_ALPHA
              ? colors.primaryForeground
              : colors.foreground,
        },
      },
    };
  }

  const existing = marks[selectedDateKey];
  marks[selectedDateKey] = {
    customStyles: {
      container: {
        ...(existing?.customStyles.container ?? {}),
        borderWidth: 2,
        borderColor: colors.foreground,
        borderRadius: CELL_RADIUS,
      },
      text: existing?.customStyles.text ?? { color: colors.foreground },
    },
  };

  return marks;
}
