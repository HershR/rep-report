import {
  mapWgerExercise,
  mapWgerExerciseToSearchResult,
  mapWgerSearchResponse,
  WGER_FILTER_OPTIONS,
} from "@/services/wger/mappers";
import type { WgerExerciseInfo } from "@/services/wger/types";

const FULL: WgerExerciseInfo = {
  id: 73,
  category: { id: 11, name: "Chest" },
  muscles: [{ id: 4, name: "Pectoralis major", name_en: "Chest" }, 99],
  muscles_secondary: [{ id: 5, name: "Triceps brachii", name_en: "Triceps" }],
  equipment: [
    { id: 1, name: "Barbell" },
    { id: 8, name: "Bench" },
  ],
  images: [
    { image: "https://wger.de/media/a.png", is_main: false },
    { image: "https://wger.de/media/main.png", is_main: true },
  ],
  translations: [
    { language: 4, name: "Bankdrücken", description: "<p>Deutsch</p>" },
    {
      language: 2,
      name: " Bench Press ",
      description: "<p>Lie on the   bench.</p>\n<ul><li>Press</li></ul>",
    },
  ],
};

/** The one field an exercise needs to be shown. */
const ENGLISH_NAME = {
  translations: [{ language: 2, name: "Exercise" }],
} satisfies Partial<WgerExerciseInfo>;

describe("mapWgerExerciseToSearchResult", () => {
  test("maps a full exercise, preferring the English translation", () => {
    expect(mapWgerExerciseToSearchResult(FULL)).toEqual({
      wgerExerciseId: 73,
      name: "Bench Press",
      description: "Lie on the bench. Press",
      category: "Chest",
      equipment: ["Barbell", "Bench"],
      primaryMuscles: ["Chest"],
      secondaryMuscles: ["Triceps"],
      imageUrl: "https://wger.de/media/main.png",
      trackingType: "weight_reps",
    });
  });

  test("tracks cardio-category exercises by duration, whatever the name", () => {
    const rowing = mapWgerExerciseToSearchResult({
      ...FULL,
      category: { id: 15, name: "Cardio" },
      translations: [{ language: 2, name: "Rowing machine" }],
    });
    expect(rowing.trackingType).toBe("duration_distance");

    // Review H2: "row" in the name used to make this cardio.
    const barbellRow = mapWgerExerciseToSearchResult({
      ...FULL,
      category: { id: 12, name: "Back" },
      translations: [{ language: 2, name: "Barbell Row" }],
    });
    expect(barbellRow.trackingType).toBe("weight_reps");
  });

  // Review A2: the app is English-only. These used to show as "Kniebeuge"
  // or "Exercise 9".
  test("an exercise with no English name maps to null", () => {
    expect(
      mapWgerExercise({
        id: 1,
        translations: [{ language: 4, name: "Kniebeuge" }],
      }),
    ).toBeNull();
    expect(mapWgerExercise({ id: 9 })).toBeNull();
    expect(
      mapWgerExercise({
        id: 10,
        translations: [
          { language: 2, name: "   " },
          { language: 4, name: "Kniebeuge" },
        ],
      }),
    ).toBeNull();
  });

  test("an English name is enough; everything else may be missing", () => {
    expect(
      mapWgerExercise({
        id: 9,
        translations: [{ language: 2, name: "Squat" }],
      }),
    ).toEqual({
      wgerExerciseId: 9,
      name: "Squat",
      description: null,
      category: null,
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      imageUrl: null,
      trackingType: "weight_reps",
    });
  });

  test("mapWgerExerciseToSearchResult throws where mapWgerExercise is null", () => {
    expect(() => mapWgerExerciseToSearchResult({ id: 9 })).toThrow(
      "WGER exercise 9 has no English name",
    );
  });

  test("uses the first image when none is main, and ignores id-only categories", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 2,
      ...ENGLISH_NAME,
      category: 11,
      images: [{ image: "https://wger.de/media/first.png" }],
    });
    expect(result.imageUrl).toBe("https://wger.de/media/first.png");
    expect(result.category).toBeNull();
  });

  test("HTML-only descriptions become null", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 3,
      translations: [{ language: 2, name: "X", description: "<p> </p>" }],
    });
    expect(result.description).toBeNull();
  });
});

describe("names in the app's one vocabulary (A8)", () => {
  test("muscles resolve through the snapshot by id, whatever WGER sends", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 615,
      ...ENGLISH_NAME,
      // The seed fixture and older payloads carry only the Latin name; WGER's
      // live English name for Trapezius is "" while the snapshot says "Traps".
      muscles: [
        { id: 10, name: "Quadriceps femoris" },
        { id: 9, name: "Trapezius", name_en: "" },
      ],
      // No English name anywhere: the Latin name is the canonical one.
      muscles_secondary: [{ id: 15, name: "Soleus", name_en: "" }],
    });
    expect(result.primaryMuscles).toEqual(["Quads", "Traps"]);
    expect(result.secondaryMuscles).toEqual(["Soleus"]);
  });

  test("an unknown muscle keeps WGER's English name, else its Latin name", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 1,
      ...ENGLISH_NAME,
      muscles: [
        { id: 99, name: "Musculus novus", name_en: "Newish" },
        { id: 98, name: "Musculus alter", name_en: "" },
        { id: 97, name: null },
      ],
    });
    expect(result.primaryMuscles).toEqual(["Newish", "Musculus alter"]);
  });

  test("equipment takes the filter names; unknown equipment keeps WGER's", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 1,
      ...ENGLISH_NAME,
      equipment: [
        { id: 9, name: "Incline bench" },
        { id: 7, name: "none (bodyweight exercise)" },
        { id: 12, name: "Cable machine" },
      ],
    });
    expect(result.equipment).toEqual([
      "Incline Bench",
      "Bodyweight",
      "Cable machine",
    ]);
  });

  test("filter options use the same names, sorted", () => {
    const muscles = WGER_FILTER_OPTIONS.muscleIds.map((option) => option.name);
    expect(muscles).toContain("Quads");
    expect(muscles).toContain("Brachialis");
    expect(muscles).not.toContain("Quadriceps femoris");
    expect(muscles).toEqual([...muscles].sort((a, b) => a.localeCompare(b)));
    expect(WGER_FILTER_OPTIONS.equipmentIds).toContainEqual({
      id: 7,
      name: "Bodyweight",
    });
    expect(WGER_FILTER_OPTIONS.categoryIds).toContainEqual({
      id: 15,
      name: "Cardio",
    });
  });
});

describe("mapWgerSearchResponse", () => {
  const list = (count: number | null, results = [FULL]) => ({
    count,
    results,
  });

  // Review A7: paging comes from `count`, not from parsing the next URL.
  test("there is a next page while offset + limit is short of count", () => {
    const page = mapWgerSearchResponse(list(100), { page: 3, limit: 20 });
    expect(page.total).toBe(100);
    expect(page.nextPage).toBe(4);
    expect(page.items).toHaveLength(1);

    expect(
      mapWgerSearchResponse(list(61), { page: 3, limit: 20 }).nextPage,
    ).toBe(4);
  });

  test("the page that reaches count is the last", () => {
    expect(
      mapWgerSearchResponse(list(60), { page: 3, limit: 20 }).nextPage,
    ).toBeNull();
    expect(mapWgerSearchResponse(list(0, []), { page: 1, limit: 20 })).toEqual({
      items: [],
      total: 0,
      nextPage: null,
    });
    expect(
      mapWgerSearchResponse(list(null, []), { page: 1, limit: 20 }),
    ).toEqual({ items: [], total: 0, nextPage: null });
  });

  // Review A2: dropped results don't change paging, which follows WGER's count.
  test("drops exercises with no English name but keeps paging", () => {
    const german = {
      id: 2,
      translations: [{ language: 4, name: "Kniebeuge" }],
    };
    const page = mapWgerSearchResponse(list(45, [german, FULL, { id: 3 }]), {
      page: 1,
      limit: 3,
    });
    expect(page.items.map((item) => item.wgerExerciseId)).toEqual([73]);
    expect(page.total).toBe(45);
    expect(page.nextPage).toBe(2);

    const empty = mapWgerSearchResponse(list(45, [german]), {
      page: 1,
      limit: 1,
    });
    expect(empty.items).toEqual([]);
    expect(empty.nextPage).toBe(2);
  });
});
