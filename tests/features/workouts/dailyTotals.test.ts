import {
  bucketDailyTotals,
  bucketDailyVolume,
  localDateKey,
} from "@/features/workouts/utils/dailyTotals";

// Tests run in America/New_York (tests/setup/globalSetup.js).

describe("localDateKey", () => {
  test("a UTC instant lands on the local calendar day", () => {
    expect(localDateKey("2026-03-11T03:30:00.000Z")).toBe("2026-03-10"); // 23:30 EDT
    expect(localDateKey("2026-03-11T04:00:00.000Z")).toBe("2026-03-11"); // 00:00 EDT
  });

  test("around the clocks going back, days follow the wall clock", () => {
    // 2026-11-01: 01:30 EDT, then 01:30 EST an hour later - same day.
    expect(localDateKey("2026-11-01T05:30:00.000Z")).toBe("2026-11-01");
    expect(localDateKey("2026-11-01T06:30:00.000Z")).toBe("2026-11-01");
    // 23:59 EST on the 1st, a 25-hour day.
    expect(localDateKey("2026-11-02T04:59:00.000Z")).toBe("2026-11-01");
  });
});

describe("bucketDailyTotals", () => {
  test("sums sessions and exercises per local day", () => {
    expect(
      bucketDailyTotals([
        { completedAt: "2026-03-10T13:00:00.000Z", exerciseCount: 2 },
        { completedAt: "2026-03-11T13:00:00.000Z", exerciseCount: 0 },
        { completedAt: "2026-03-11T03:30:00.000Z", exerciseCount: 1 },
      ]),
    ).toEqual([
      { dateKey: "2026-03-10", exerciseCount: 3, sessionCount: 2 },
      { dateKey: "2026-03-11", exerciseCount: 0, sessionCount: 1 },
    ]);
  });

  test("nothing in, nothing out", () => {
    expect(bucketDailyTotals([])).toEqual([]);
  });
});

describe("bucketDailyVolume", () => {
  test("sums per local day, oldest first, at local midnight", () => {
    expect(
      bucketDailyVolume([
        { completedAt: "2026-11-02T04:59:00.000Z", volumeKg: 100 },
        { completedAt: "2026-10-30T12:00:00.000Z", volumeKg: 50 },
        { completedAt: "2026-11-01T05:30:00.000Z", volumeKg: 25.5 },
      ]),
    ).toEqual([
      { t: new Date(2026, 9, 30).getTime(), totalVolumeKg: 50 },
      { t: new Date(2026, 10, 1).getTime(), totalVolumeKg: 125.5 },
    ]);
  });

  test("sessions without volume make no point", () => {
    expect(
      bucketDailyVolume([
        { completedAt: "2026-03-10T13:00:00.000Z", volumeKg: 0 },
      ]),
    ).toEqual([]);
  });
});
