import {
  parsePersistedRest,
  secondsUntil,
  serializeRest,
} from "@/features/workouts/restTimer/restTimerSnapshot";

const NOW = 1_800_000_000_000;

describe("parsePersistedRest (review M9)", () => {
  test("a rest still running is restored with its remaining time", () => {
    const raw = serializeRest({ endsAt: NOW + 45_500, totalSeconds: 90 });
    expect(parsePersistedRest(raw, NOW)).toEqual({
      kind: "running",
      rest: { endsAt: NOW + 45_500, totalSeconds: 90 },
      remainingSeconds: 46,
    });
  });

  test("a rest that ended while the app was closed is expired", () => {
    const raw = serializeRest({ endsAt: NOW - 1, totalSeconds: 90 });
    expect(parsePersistedRest(raw, NOW)).toEqual({ kind: "expired" });
    expect(
      parsePersistedRest(serializeRest({ endsAt: NOW, totalSeconds: 90 }), NOW),
    ).toEqual({
      kind: "expired",
    });
  });

  test.each([
    [null],
    [""],
    ["not json"],
    ["null"],
    ["42"],
    [JSON.stringify({ endsAt: "soon", totalSeconds: 90 })],
    [JSON.stringify({ endsAt: NOW + 1000, totalSeconds: 0 })],
    [JSON.stringify({ endsAt: NOW + 1000 })],
  ])("nothing usable in %p means no rest", (raw) => {
    expect(parsePersistedRest(raw, NOW)).toEqual({ kind: "none" });
  });
});

test("secondsUntil rounds up and never goes negative", () => {
  expect(secondsUntil(NOW + 1, NOW)).toBe(1);
  expect(secondsUntil(NOW + 60_000, NOW)).toBe(60);
  expect(secondsUntil(NOW - 5000, NOW)).toBe(0);
});
