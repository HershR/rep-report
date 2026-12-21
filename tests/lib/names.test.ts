import { findSameName, normalizeName } from "@/lib/names";

const items = [
  { id: "a", name: "Bench Press" },
  { id: "b", name: "Sled  push" },
];

describe("normalizeName", () => {
  test("ignores case and extra spaces", () => {
    expect(normalizeName("  Bench   PRESS ")).toBe("bench press");
  });
});

describe("findSameName", () => {
  test("finds a name that differs only in case and spacing", () => {
    expect(findSameName("bench  press ", items)).toEqual(items[0]);
    expect(findSameName("Sled Push", items)).toEqual(items[1]);
  });

  test("ignores the item being edited", () => {
    expect(findSameName("Bench Press", items, "a")).toBeNull();
    expect(findSameName("Bench Press", items, "b")).toEqual(items[0]);
  });

  test("a different or blank name matches nothing", () => {
    expect(findSameName("Bench", items)).toBeNull();
    expect(findSameName("   ", [{ id: "c", name: " " }])).toBeNull();
  });
});
