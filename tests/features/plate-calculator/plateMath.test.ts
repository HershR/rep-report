import { computePlateLoadout, loadedTotalFromCounts } from "@/features/plate-calculator/plateMath";

const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
const LB_PLATES = [45, 35, 25, 10, 5, 2.5];

describe("computePlateLoadout", () => {
  test("loads fractional plates exactly", () => {
    expect(computePlateLoadout(82.5, 20, KG_PLATES)).toEqual({
      perSide: [
        { size: 25, count: 1 },
        { size: 5, count: 1 },
        { size: 1.25, count: 1 },
      ],
      loadedTotal: 82.5,
      remainder: 0,
      belowBar: false,
    });
  });

  test("uses several of one plate", () => {
    expect(computePlateLoadout(315, 45, LB_PLATES)).toMatchObject({
      perSide: [{ size: 45, count: 3 }],
      loadedTotal: 315,
      remainder: 0,
    });
    expect(computePlateLoadout(140, 20, KG_PLATES).perSide).toEqual([
      { size: 25, count: 2 },
      { size: 10, count: 1 },
    ]);
  });

  test("reports what the plates can't reach", () => {
    const loadout = computePlateLoadout(21, 20, KG_PLATES);
    expect(loadout.perSide).toEqual([]);
    expect(loadout.loadedTotal).toBe(20);
    expect(loadout.remainder).toBe(1);

    expect(computePlateLoadout(83, 20, KG_PLATES)).toMatchObject({ loadedTotal: 82.5, remainder: 0.5 });
  });

  test("the bar alone, below the bar, and non-numeric targets", () => {
    expect(computePlateLoadout(20, 20, KG_PLATES)).toEqual({
      perSide: [],
      loadedTotal: 20,
      remainder: 0,
      belowBar: false,
    });
    expect(computePlateLoadout(15, 20, KG_PLATES)).toMatchObject({ belowBar: true, loadedTotal: 20 });
    expect(computePlateLoadout(0, 20, KG_PLATES)).toMatchObject({ belowBar: false, perSide: [] });
    expect(computePlateLoadout(Number.NaN, 20, KG_PLATES)).toMatchObject({ perSide: [], remainder: 0 });
  });

  test("skips zero and negative plate sizes", () => {
    expect(computePlateLoadout(60, 20, [0, -5, 20]).perSide).toEqual([{ size: 20, count: 1 }]);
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

  test("round-trips a computed loadout", () => {
    for (const target of [42.5, 61.25, 100, 137.5, 200]) {
      const { perSide, loadedTotal } = computePlateLoadout(target, 20, KG_PLATES);
      expect(loadedTotalFromCounts(perSide, 20)).toBe(loadedTotal);
    }
  });
});
