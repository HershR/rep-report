import {
  fitPlatesPerSide,
  loadedTotalFromCounts,
  loadoutStatus,
} from "@/features/plate-calculator/plateMath";

const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const LB_PLATES = [45, 35, 25, 10, 5, 2.5];

describe("fitPlatesPerSide", () => {
  test("loads fractional plates exactly", () => {
    expect(fitPlatesPerSide(82.5, 20, KG_PLATES)).toEqual([
      { size: 25, count: 1 },
      { size: 5, count: 1 },
      { size: 1.25, count: 1 },
    ]);
  });

  test("uses several of one plate", () => {
    expect(fitPlatesPerSide(315, 45, LB_PLATES)).toEqual([
      { size: 45, count: 3 },
    ]);
    expect(fitPlatesPerSide(140, 20, KG_PLATES)).toEqual([
      { size: 25, count: 2 },
      { size: 10, count: 1 },
    ]);
  });

  test("the bar alone, below the bar, and non-numeric targets load nothing", () => {
    expect(fitPlatesPerSide(20, 20, KG_PLATES)).toEqual([]);
    expect(fitPlatesPerSide(21, 20, KG_PLATES)).toEqual([]);
    expect(fitPlatesPerSide(15, 20, KG_PLATES)).toEqual([]);
    expect(fitPlatesPerSide(0, 20, KG_PLATES)).toEqual([]);
    expect(fitPlatesPerSide(Number.NaN, 20, KG_PLATES)).toEqual([]);
  });

  test("skips zero and negative plate sizes", () => {
    expect(fitPlatesPerSide(60, 20, [0, -5, 20])).toEqual([
      { size: 20, count: 1 },
    ]);
  });
});

describe("loadedTotalFromCounts", () => {
  test("is bar + 2 × plates, cents-exact", () => {
    expect(
      loadedTotalFromCounts(
        [
          { size: 25, count: 1 },
          { size: 1.25, count: 1 },
        ],
        20,
      ),
    ).toBe(72.5);
    expect(loadedTotalFromCounts([{ size: 2.5, count: 3 }], 15)).toBe(30);
    expect(loadedTotalFromCounts([], 45)).toBe(45);
  });

  test("a fitted loadout reaches its target", () => {
    for (const target of [42.5, 62.5, 100, 137.5, 200]) {
      const perSide = fitPlatesPerSide(target, 20, KG_PLATES);
      expect(loadedTotalFromCounts(perSide, 20)).toBe(target);
    }
  });
});

describe("loadoutStatus", () => {
  test("an exact fit leaves nothing over", () => {
    const perSide = fitPlatesPerSide(82.5, 20, KG_PLATES);
    expect(loadoutStatus(82.5, 20, perSide)).toEqual({
      loadedTotal: 82.5,
      remainder: 0,
      belowBar: false,
    });
  });

  test("reports what the plates can't reach", () => {
    expect(loadoutStatus(21, 20, fitPlatesPerSide(21, 20, KG_PLATES))).toEqual({
      loadedTotal: 20,
      remainder: 1,
      belowBar: false,
    });
    expect(
      loadoutStatus(83, 20, fitPlatesPerSide(83, 20, KG_PLATES)),
    ).toMatchObject({ loadedTotal: 82.5, remainder: 0.5 });
  });

  test("below the bar, and with nothing typed", () => {
    expect(loadoutStatus(15, 20, [])).toEqual({
      loadedTotal: 20,
      remainder: 0,
      belowBar: true,
    });
    expect(loadoutStatus(null, 20, [])).toEqual({
      loadedTotal: 20,
      remainder: 0,
      belowBar: false,
    });
  });

  test("measures plates added by hand, not the fit", () => {
    expect(loadoutStatus(60, 20, [{ size: 25, count: 1 }])).toEqual({
      loadedTotal: 70,
      remainder: -10,
      belowBar: false,
    });
  });
});
