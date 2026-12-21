import {
  beatsHeaviest,
  computeRecords,
  computeSessionSeries,
  detectSetPr,
  E1RM_MAX_REPS,
  estimateOneRepMax,
  type RecordSet,
} from "@/features/personal-records/prRules";

let counter = 0;
/** A working set from session `session`, finished on day `day` of Jan 2026. */
const set = (
  weight: number | null,
  reps: number | null,
  session = "s1",
  day = 1,
): RecordSet => {
  counter += 1;
  return {
    weight,
    reps,
    workoutSessionId: session,
    achievedAt: `2026-01-${String(day).padStart(2, "0")}T12:00:${String(counter % 60).padStart(2, "0")}.000Z`,
  };
};

describe("estimateOneRepMax", () => {
  test("a single is its own max", () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
  });

  test("uses Epley below the cap", () => {
    expect(estimateOneRepMax(100, 6)).toBeCloseTo(120);
  });

  test(`caps reps at ${E1RM_MAX_REPS} (review M2)`, () => {
    expect(estimateOneRepMax(50, 30)).toBeCloseTo(estimateOneRepMax(50, 12));
  });
});

describe("beatsHeaviest", () => {
  test("heavier wins; float noise from a unit round trip does not", () => {
    expect(
      beatsHeaviest({ weight: 102.5, reps: 1 }, { weight: 100, reps: 5 }),
    ).toBe(true);
    expect(
      beatsHeaviest({ weight: 60.0012, reps: 5 }, { weight: 60, reps: 5 }),
    ).toBe(false);
  });

  test("on a weight tie, more reps wins (review M2)", () => {
    expect(
      beatsHeaviest({ weight: 100, reps: 5 }, { weight: 100, reps: 3 }),
    ).toBe(true);
    expect(
      beatsHeaviest({ weight: 100, reps: 3 }, { weight: 100, reps: 5 }),
    ).toBe(false);
    expect(
      beatsHeaviest({ weight: 100, reps: 3 }, { weight: 100, reps: 3 }),
    ).toBe(false);
  });
});

describe("computeRecords (review M2)", () => {
  test("a 0-rep attempt counts for nothing", () => {
    const records = computeRecords("bench", [
      set(100, 5),
      set(200, 0),
      set(220, null),
    ]);
    expect(records.heaviestWeight?.weight).toBe(100);
    expect(records.bestEstimated1RM?.weight).toBe(100);
    // Epley: 100 * (1 + 5 / 30)
    expect(records.bestEstimated1RM?.estimatedOneRepMaxKg).toBeCloseTo(
      116.67,
      2,
    );
    expect(records.bestSetVolume?.volume).toBe(500);
  });

  test("bodyweight sets are not a 'heaviest 0' (review L17)", () => {
    const records = computeRecords("pullup", [set(0, 12), set(null, 10)]);
    expect(records.heaviestWeight).toBeNull();
    expect(records.bestSetVolume).toBeNull();
    expect(records.bestEstimated1RM).toBeNull();
    expect(records.bestSessionVolume).toBeNull();
    expect(records.mostReps?.reps).toBe(12);
  });

  test("a light back-off set doesn't become 'most reps'", () => {
    const records = computeRecords("bench", [set(100, 8), set(40, 15)]);
    expect(records.mostReps).toBeNull();
    expect(records.heaviestWeight).toMatchObject({ weight: 100, reps: 8 });
  });

  test("mixed history: weighted and bodyweight records stay apart", () => {
    const records = computeRecords("pullup", [set(null, 12), set(20, 6)]);
    expect(records.heaviestWeight).toMatchObject({ weight: 20, reps: 6 });
    expect(records.mostReps?.reps).toBe(12);
  });

  test("a heavier tie with more reps takes the heaviest record", () => {
    const first = set(100, 3, "s1", 1);
    const later = set(100, 5, "s2", 8);
    const records = computeRecords("bench", [later, first]);
    expect(records.heaviestWeight).toMatchObject({
      weight: 100,
      reps: 5,
      workoutSessionId: "s2",
    });
  });

  test("an equal tie keeps the date it was first achieved", () => {
    const records = computeRecords("bench", [
      set(100, 5, "s2", 8),
      set(100, 5, "s1", 1),
    ]);
    expect(records.heaviestWeight?.workoutSessionId).toBe("s1");
  });

  test("a high-rep set can't dominate e1RM", () => {
    const records = computeRecords("calf", [set(100, 5), set(60, 30)]);
    // 60 × (1 + 12/30) = 84 < 100 × (1 + 5/30) = 116.7
    expect(records.bestEstimated1RM?.weight).toBe(100);
  });

  test("session volume adds up the same exercise logged twice in one workout", () => {
    const records = computeRecords("bench", [
      set(100, 5, "s1", 1),
      set(100, 5, "s1", 1),
      set(120, 5, "s2", 8),
    ]);
    expect(records.bestSessionVolume).toMatchObject({
      volume: 1000,
      workoutSessionId: "s1",
    });
  });
});

describe("computeSessionSeries (review M15)", () => {
  test("weightless sessions leave the weight metrics at 0 and record reps", () => {
    const series = computeSessionSeries([
      set(60, 5, "s1", 1),
      set(null, 10, "s2", 3),
      set(0, 12, "s2", 3),
      set(70, 0, "s3", 5),
    ]);
    expect(series).toEqual([
      expect.objectContaining({
        maxWeightKg: 60,
        sessionVolumeKg: 300,
        maxBodyweightReps: 0,
      }),
      expect.objectContaining({
        maxWeightKg: 0,
        sessionVolumeKg: 0,
        maxBodyweightReps: 12,
      }),
      expect.objectContaining({
        maxWeightKg: 0,
        maxEpleyKg: 0,
        maxBodyweightReps: 0,
      }),
    ]);
  });

  test("is sorted oldest first", () => {
    const series = computeSessionSeries([
      set(80, 5, "late", 9),
      set(60, 5, "early", 2),
    ]);
    expect(series.map((point) => point.maxWeightKg)).toEqual([60, 80]);
  });
});

describe("detectSetPr (review M2)", () => {
  const history = computeRecords("bench", [set(100, 3, "old", 1)]);

  test("no toast without prior history", () => {
    expect(
      detectSetPr({
        target: { weight: 60, reps: 5 },
        sessionSets: [],
        history: null,
      }),
    ).toBeNull();
    // Earlier sets of the same first workout aren't history either.
    expect(
      detectSetPr({
        target: { weight: 70, reps: 5 },
        sessionSets: [{ weight: 60, reps: 5 }],
        history: null,
      }),
    ).toBeNull();
  });

  test("a heavier set is a weight PR", () => {
    expect(
      detectSetPr({
        target: { weight: 105, reps: 1 },
        sessionSets: [],
        history,
      }),
    ).toEqual({
      isWeightPr: true,
      isRepsPr: false,
    });
  });

  test("the same weight for more reps is a PR on both", () => {
    expect(
      detectSetPr({
        target: { weight: 100, reps: 5 },
        sessionSets: [],
        history,
      }),
    ).toEqual({
      isWeightPr: true,
      isRepsPr: true,
    });
  });

  test("a back-off set with more reps is not a PR", () => {
    expect(
      detectSetPr({
        target: { weight: 40, reps: 15 },
        sessionSets: [],
        history,
      }),
    ).toBeNull();
  });

  test("a 0-rep set or an empty set is never a PR", () => {
    expect(
      detectSetPr({
        target: { weight: 200, reps: 0 },
        sessionSets: [],
        history,
      }),
    ).toBeNull();
    expect(
      detectSetPr({
        target: { weight: null, reps: null },
        sessionSets: [],
        history,
      }),
    ).toBeNull();
  });

  test("this session's other sets - from any block - must be beaten too", () => {
    expect(
      detectSetPr({
        target: { weight: 105, reps: 3 },
        sessionSets: [{ weight: 105, reps: 3 }],
        history,
      }),
    ).toBeNull();
    expect(
      detectSetPr({
        target: { weight: 110, reps: 1 },
        sessionSets: [{ weight: 105, reps: 3 }],
        history,
      }),
    ).toEqual({ isWeightPr: true, isRepsPr: false });
  });

  test("bodyweight sets compete on reps against bodyweight history", () => {
    const pullups = computeRecords("pullup", [
      set(null, 10, "old", 1),
      set(20, 5, "old", 1),
    ]);
    expect(
      detectSetPr({
        target: { weight: null, reps: 11 },
        sessionSets: [],
        history: pullups,
      }),
    ).toEqual({
      isWeightPr: false,
      isRepsPr: true,
    });
    expect(
      detectSetPr({
        target: { weight: 0, reps: 10 },
        sessionSets: [],
        history: pullups,
      }),
    ).toBeNull();
    expect(
      detectSetPr({
        target: { weight: null, reps: 11 },
        sessionSets: [{ weight: null, reps: 12 }],
        history: pullups,
      }),
    ).toBeNull();
  });

  test("a weighted set needs weighted history, a bodyweight set bodyweight history", () => {
    const weightedOnly = computeRecords("bench", [set(100, 5, "old", 1)]);
    expect(
      detectSetPr({
        target: { weight: null, reps: 20 },
        sessionSets: [],
        history: weightedOnly,
      }),
    ).toBeNull();
    const bodyweightOnly = computeRecords("pullup", [set(null, 10, "old", 1)]);
    expect(
      detectSetPr({
        target: { weight: 5, reps: 5 },
        sessionSets: [],
        history: bodyweightOnly,
      }),
    ).toBeNull();
  });
});
