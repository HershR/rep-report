import { findSetLocation } from "@/features/workouts/utils/findSet";

const exercises = [
  { id: "e-1", sets: [{ id: "s-1" }, { id: "s-2" }] },
  { id: "e-2", sets: [] },
  { id: "e-3", sets: [{ id: "s-3" }] },
];

describe("findSetLocation", () => {
  test("finds the set, its exercise and its position", () => {
    expect(findSetLocation(exercises, "s-2")).toEqual({
      exercise: exercises[0],
      set: { id: "s-2" },
      index: 1,
    });
    expect(findSetLocation(exercises, "s-3")).toEqual({
      exercise: exercises[2],
      set: { id: "s-3" },
      index: 0,
    });
  });

  test("returns the very objects it was given", () => {
    const found = findSetLocation(exercises, "s-1");
    expect(found?.exercise).toBe(exercises[0]);
    expect(found?.set).toBe(exercises[0].sets[0]);
  });

  test("an unknown id, or no exercises, is null", () => {
    expect(findSetLocation(exercises, "nope")).toBeNull();
    expect(findSetLocation([], "s-1")).toBeNull();
  });
});
