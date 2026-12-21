import {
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

  test("falls back to the first translation, then to a placeholder name", () => {
    const german = mapWgerExerciseToSearchResult({
      id: 1,
      translations: [{ language: 4, name: "Kniebeuge" }],
    });
    expect(german.name).toBe("Kniebeuge");
    expect(german.description).toBeNull();

    const bare = mapWgerExerciseToSearchResult({ id: 9 });
    expect(bare).toMatchObject({
      name: "Exercise 9",
      description: null,
      category: null,
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      imageUrl: null,
    });
  });

  test("a top-level name wins over the translation", () => {
    expect(
      mapWgerExerciseToSearchResult({ ...FULL, name: "Flat Bench" }).name,
    ).toBe("Flat Bench");
  });

  test("uses the first image when none is main, and ignores id-only categories", () => {
    const result = mapWgerExerciseToSearchResult({
      id: 2,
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
  test("derives page numbers from next/previous URLs", () => {
    const page = mapWgerSearchResponse({
      count: 100,
      next: "https://wger.de/api/v2/exerciseinfo/?language__code=en&limit=20&offset=60",
      previous:
        "https://wger.de/api/v2/exerciseinfo/?language__code=en&limit=20&offset=20",
      results: [FULL],
    });
    expect(page.total).toBe(100);
    expect(page.nextPage).toBe(4);
    expect(page.previousPage).toBe(2);
    expect(page.items).toHaveLength(1);
  });

  test("a previous URL without offset is page 1; missing or bad URLs are null", () => {
    expect(
      mapWgerSearchResponse({
        count: 0,
        next: "not a url",
        previous: "https://wger.de/api/v2/exerciseinfo/?limit=20",
        results: [],
      }),
    ).toEqual({ items: [], total: 0, nextPage: null, previousPage: 1 });
    expect(
      mapWgerSearchResponse({
        count: 0,
        next: "https://wger.de/api/v2/exerciseinfo/?limit=0&offset=20",
        previous: null,
        results: [],
      }),
    ).toMatchObject({ nextPage: null, previousPage: null });
  });
});
