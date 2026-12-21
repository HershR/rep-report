import { msUntilNextLocalMidnight } from "@/hooks/useToday";

/** Local time (TZ is pinned to America/New_York in tests/setup/globalSetup.js). */
const local = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min);

describe("msUntilNextLocalMidnight (review M10)", () => {
  test("counts to the coming local midnight", () => {
    expect(msUntilNextLocalMidnight(local(2026, 1, 11, 23, 30))).toBe(
      30 * 60_000,
    );
  });

  test("lands on midnight across a daylight-saving change", () => {
    // 2026-03-08 is 23 hours long in New York.
    expect(msUntilNextLocalMidnight(local(2026, 3, 8))).toBe(23 * 3600_000);
    // 2026-11-01 is 25 hours long.
    expect(msUntilNextLocalMidnight(local(2026, 11, 1))).toBe(25 * 3600_000);
  });
});
