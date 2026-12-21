import {
  canonicalEquipmentName,
  canonicalMuscleName,
  muscleDisplayName,
  wgerMuscles,
} from "@/services/wger/constants";

describe("muscleDisplayName (A8)", () => {
  test("WGER's English name, else the Latin one", () => {
    expect(
      muscleDisplayName({ name: "Quadriceps femoris", name_en: "Quads" }),
    ).toBe("Quads");
    expect(muscleDisplayName({ name: "Brachialis", name_en: "" })).toBe(
      "Brachialis",
    );
    expect(muscleDisplayName({ name: "Soleus", name_en: null })).toBe("Soleus");
    expect(muscleDisplayName({ name: null })).toBe("");
  });

  test("every snapshot muscle has a name, and no two share one", () => {
    const names = wgerMuscles.map((muscle) => muscleDisplayName(muscle));
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("canonicalMuscleName", () => {
  test("the snapshot wins for a known id", () => {
    expect(canonicalMuscleName({ id: 9, name: "Trapezius", name_en: "" })).toBe(
      "Traps",
    );
  });

  test("an unknown id falls back to WGER's own names", () => {
    expect(
      canonicalMuscleName({ id: 99, name: "Musculus", name_en: "New" }),
    ).toBe("New");
    expect(canonicalMuscleName({ id: 99, name: "Musculus" })).toBe("Musculus");
  });
});

describe("canonicalEquipmentName", () => {
  test("the snapshot's name for a known id, WGER's otherwise", () => {
    expect(
      canonicalEquipmentName({ id: 7, name: "none (bodyweight exercise)" }),
    ).toBe("Bodyweight");
    expect(canonicalEquipmentName({ id: 12, name: "Cable machine" })).toBe(
      "Cable machine",
    );
    expect(canonicalEquipmentName({ id: 13, name: null })).toBe("");
  });
});
