import { mapWgerExerciseToSearchResult, mapWgerSearchResponse } from "@/services/wger/mappers";
import type { WgerExerciseInfo } from "@/services/wger/types";

const FULL: WgerExerciseInfo = {
  id: 73,
  category: { id: 11, name: "Chest" },
  muscles: [{ id: 4, name: "Pectoralis major" }, 99],
  muscles_secondary: [{ id: 5, name: "Triceps brachii" }],
  equipment: [{ id: 1, name: "Barbell" }, { id: 8, name: "Bench" }],
  images: [
    { image: "https://wger.de/media/a.png", is_main: false },
    { image: "https://wger.de/media/main.png", is_main: true },
  ],
  translations: [
    { id: 1, language: 4, name: "Bankdrücken", description: "<p>Deutsch</p>" },
    {
      id: 2,
      language: 2,
      name: " Bench Press ",
      description: "<p>Lie on the   bench.</p>\n<ul><li>Press</li></ul>",
    },
  ],
};

describe("mapWgerExerciseToSearchResult", () => {
  test("maps a full exercise, preferring the English translation", () => {
    expect(mapWgerExerciseToSearchResult(FULL)).toEqual({
      id: "73",
      wgerExerciseId: 73,
      name: "Bench Press",
      description: "Lie on the bench. Press",
      category: "Chest",
      equipment: ["Barbell", "Bench"],
      primaryMuscles: ["Pectoralis major"],
      secondaryMuscles: ["Triceps brachii"],
      imageUrl: "https://wger.de/media/main.png",
      source: "wger",
      isFavorite: false,
      trackingType: "weight_reps",
    });
  });

  test("tracks cardio-category exercises by duration, whatever the name", () => {
    const rowing = mapWgerExerciseToSearchResult({
      ...FULL,
      category: { id: 15, name: "Cardio" },
      translations: [{ id: 3, language: 2, name: "Rowing machine" }],
    });
    expect(rowing.trackingType).toBe("duration_distance");

    // Review H2: "row" in the name used to make this cardio.
    const barbellRow = mapWgerExerciseToSearchResult({
      ...FULL,
      category: { id: 12, name: "Back" },
      translations: [{ id: 4, language: 2, name: "Barbell Row" }],
    });
    expect(barbellRow.trackingType).toBe("weight_reps");
  });

  test("falls back to the first translation, then to a placeholder name", () => {
    const german = mapWgerExerciseToSearchResult({
      id: 1,
      translations: [{ id: 1, language: 4, name: "Kniebeuge" }],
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
    expect(mapWgerExerciseToSearchResult({ ...FULL, name: "Flat Bench" }).name).toBe("Flat Bench");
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
      translations: [{ id: 1, language: 2, name: "X", description: "<p> </p>" }],
    });
    expect(result.description).toBeNull();
  });
});

describe("mapWgerSearchResponse", () => {
  test("derives page numbers from next/previous URLs", () => {
    const page = mapWgerSearchResponse({
      count: 100,
      next: "https://wger.de/api/v2/exerciseinfo/?language__code=en&limit=20&offset=60",
      previous: "https://wger.de/api/v2/exerciseinfo/?language__code=en&limit=20&offset=20",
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
