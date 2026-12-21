import {
  bucketByWeek,
  coversPreviousWindow,
  weeklyVolumeSince,
} from "@/features/charts/weeklyVolume";

/** Local time (TZ is pinned to America/New_York in tests/setup/globalSetup.js). */
const local = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

const point = (t: number, totalVolumeKg: number) => ({ t, totalVolumeKg });

test("the time zone is pinned", () => {
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(
    "America/New_York",
  );
  // 2026-03-08 is the spring-forward day there: 23 hours long.
  expect(local(2026, 3, 9) - local(2026, 3, 8)).toBe(23 * 3600_000);
});

describe("bucketByWeek", () => {
  test("buckets into Monday-start weeks, oldest first, ending with the current week", () => {
    const now = new Date(2026, 0, 14, 12); // Wednesday 14 Jan 2026
    const { weeks, previousTotalKg } = bucketByWeek(
      [
        point(local(2026, 1, 12), 100), // Monday, current week
        point(local(2026, 1, 18, 23, 59), 50), // Sunday night, current week
        point(local(2026, 1, 11, 23, 59), 30), // Sunday before: last week
        point(local(2026, 1, 5), 20),
      ],
      now,
      3,
    );
    expect(weeks).toEqual([
      { weekStart: local(2025, 12, 29), volumeKg: 0 },
      { weekStart: local(2026, 1, 5), volumeKg: 50 },
      { weekStart: local(2026, 1, 12), volumeKg: 150 },
    ]);
    expect(previousTotalKg).toBe(0);
  });

  test("totals the same number of weeks immediately before into previousTotalKg", () => {
    const now = new Date(2026, 0, 14, 12);
    const since = weeklyVolumeSince(now, 2);
    // Recent weeks: 5 and 12 Jan. Previous weeks: 22 and 29 Dec.
    expect(since.getTime()).toBe(local(2025, 12, 22));

    const { weeks, previousTotalKg } = bucketByWeek(
      [
        point(local(2025, 12, 21, 23, 59), 1000), // before the window: ignored
        point(local(2025, 12, 22), 10), // first previous week
        point(local(2026, 1, 4, 23), 5), // second previous week
        point(local(2026, 1, 5), 7), // first recent week
        point(local(2026, 1, 19), 9999), // next week (future): ignored
      ],
      now,
      2,
    );
    expect(weeks.map((week) => week.volumeKg)).toEqual([7, 0]);
    expect(previousTotalKg).toBe(15);
  });

  test("week starts stay on local midnight across the spring-forward change", () => {
    const now = new Date(2026, 2, 11, 12); // Wednesday after DST started (Sun 8 Mar)
    const { weeks } = bucketByWeek(
      [
        point(local(2026, 3, 8), 40), // Sunday of the DST change: previous week
        point(local(2026, 3, 8, 23, 30), 2), // still Sunday
        point(local(2026, 3, 9), 60), // Monday local midnight: this week
      ],
      now,
      2,
    );
    expect(weeks).toEqual([
      { weekStart: local(2026, 3, 2), volumeKg: 42 },
      { weekStart: local(2026, 3, 9), volumeKg: 60 },
    ]);
    // Not a fixed 7 × 24 h apart.
    expect(weeks[1].weekStart - weeks[0].weekStart).toBe(
      7 * 24 * 3600_000 - 3600_000,
    );
  });

  test("and across the fall-back change", () => {
    const now = new Date(2026, 10, 4, 12); // Wednesday after DST ended (Sun 1 Nov)
    const { weeks, previousTotalKg } = bucketByWeek(
      [
        point(local(2026, 11, 1, 23), 3), // Sunday 23:00 after the extra hour
        point(local(2026, 11, 2), 4),
        point(local(2026, 10, 25, 23, 30), 8), // previous window
      ],
      now,
      1,
    );
    expect(weeks).toEqual([{ weekStart: local(2026, 11, 2), volumeKg: 4 }]);
    // Week of 26 Oct is the single "previous" week; 25 Oct is before it.
    expect(previousTotalKg).toBe(3);
  });

  test("empty input gives zeroed weeks", () => {
    const { weeks, previousTotalKg } = bucketByWeek(
      [],
      new Date(2026, 5, 1),
      4,
    );
    expect(weeks).toHaveLength(4);
    expect(weeks.every((week) => week.volumeKg === 0)).toBe(true);
    expect(previousTotalKg).toBe(0);
  });
});

describe("coversPreviousWindow", () => {
  const now = new Date(2026, 0, 14, 12); // Wednesday 14 Jan 2026
  // With two weeks per window the earlier one starts Monday 22 Dec.
  const covers = (firstWorkoutAt: Date | null) =>
    coversPreviousWindow(firstWorkoutAt, now, 2);

  test("no workouts: nothing to compare", () => {
    expect(covers(null)).toBe(false);
  });

  test("history from before the earlier window, or within its first week, covers it", () => {
    expect(covers(new Date(2025, 10, 3, 18))).toBe(true);
    expect(covers(new Date(2025, 11, 22, 0, 0))).toBe(true);
    // Sunday night of that first week still counts as that week.
    expect(covers(new Date(2025, 11, 28, 23, 59))).toBe(true);
  });

  test("a first workout after the earlier window's first week doesn't", () => {
    expect(covers(new Date(2025, 11, 29, 0, 0))).toBe(false);
    expect(covers(new Date(2026, 0, 13, 18))).toBe(false);
  });
});
