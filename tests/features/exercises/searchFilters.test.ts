import {
  activeFilterChips,
  activeFilterCount,
  describeEmptySearch,
  exerciseSearchReducer,
  INITIAL_EXERCISE_SEARCH_STATE,
  mergeSearchPages,
  type ExerciseSearchState,
} from "@/features/exercises/searchFilters";
import type {
  ExerciseFilterOption,
  ExerciseSearchPage,
  RemoteExercise,
} from "@/features/exercises/types";

function state(
  overrides: Partial<ExerciseSearchState> = {},
): ExerciseSearchState {
  return { ...INITIAL_EXERCISE_SEARCH_STATE, ...overrides };
}

describe("exerciseSearchReducer", () => {
  test("toggles a filter on and off", () => {
    const on = exerciseSearchReducer(state(), {
      type: "toggleFilter",
      filter: "muscleIds",
      id: 4,
    });
    expect(on.muscleIds).toEqual([4]);
    const off = exerciseSearchReducer(on, {
      type: "toggleFilter",
      filter: "muscleIds",
      id: 4,
    });
    expect(off.muscleIds).toEqual([]);
  });

  test("keeps the other filters and the query when one filter changes", () => {
    const before = state({
      query: "press",
      categoryIds: [11],
      equipmentIds: [1],
    });
    const after = exerciseSearchReducer(before, {
      type: "toggleFilter",
      filter: "categoryIds",
      id: 13,
    });
    expect(after).toEqual({ ...before, categoryIds: [11, 13] });
  });

  test("removes a single chip", () => {
    const after = exerciseSearchReducer(state({ equipmentIds: [1, 3] }), {
      type: "removeFilter",
      filter: "equipmentIds",
      id: 1,
    });
    expect(after.equipmentIds).toEqual([3]);
  });

  test("removing a filter that isn't set returns the same state", () => {
    const before = state({ equipmentIds: [3] });
    expect(
      exerciseSearchReducer(before, {
        type: "removeFilter",
        filter: "equipmentIds",
        id: 9,
      }),
    ).toBe(before);
  });

  test("clearFilters keeps the query", () => {
    const after = exerciseSearchReducer(
      state({
        query: "row",
        categoryIds: [12],
        equipmentIds: [1],
        muscleIds: [4],
      }),
      { type: "clearFilters" },
    );
    expect(after).toEqual(state({ query: "row" }));
  });

  test("an unchanged query or empty clear returns the same state (no new search key)", () => {
    const before = state({ query: "row" });
    expect(
      exerciseSearchReducer(before, { type: "setQuery", query: "row" }),
    ).toBe(before);
    expect(exerciseSearchReducer(before, { type: "clearFilters" })).toBe(
      before,
    );
  });

  // Review M6: there is no page in this state at all - the infinite query is
  // keyed on it, so every change above starts again from page 1.
  test("holds no paging state", () => {
    expect(Object.keys(INITIAL_EXERCISE_SEARCH_STATE).sort()).toEqual([
      "categoryIds",
      "equipmentIds",
      "muscleIds",
      "query",
    ]);
  });
});

test("activeFilterCount", () => {
  expect(activeFilterCount(state())).toBe(0);
  expect(
    activeFilterCount(state({ categoryIds: [1, 2], muscleIds: [3] })),
  ).toBe(3);
});

describe("describeEmptySearch (review M6)", () => {
  test("with filters on, it never asks to type a name", () => {
    const result = describeEmptySearch({ query: "", filterCount: 2 });
    expect(result.message).toBe("No exercises match these filters.");
    expect(result.message).not.toMatch(/type an exercise name/i);
    expect(result.actions).toEqual(["clearFilters"]);
  });

  test("query and filters together", () => {
    const result = describeEmptySearch({ query: " curl ", filterCount: 1 });
    expect(result.message).toBe(
      'No exercises match "curl" with these filters.',
    );
    expect(result.actions).toEqual(["clearFilters", "createCustom"]);
  });

  test("query only offers a custom exercise", () => {
    expect(describeEmptySearch({ query: "zercher", filterCount: 0 })).toEqual({
      message: "No exercises found. Try another keyword.",
      actions: ["createCustom"],
    });
  });

  test("nothing typed and no filters", () => {
    expect(describeEmptySearch({ query: "  ", filterCount: 0 }).message).toBe(
      "No exercises found.",
    );
  });
});

function result(wgerExerciseId: number): RemoteExercise {
  return {
    wgerExerciseId,
    name: `Exercise ${wgerExerciseId}`,
    description: null,
    category: null,
    equipment: [],
    primaryMuscles: [],
    secondaryMuscles: [],
    imageUrl: null,
    trackingType: "weight_reps",
  };
}

function page(ids: number[]): ExerciseSearchPage {
  return {
    items: ids.map(result),
    total: 99,
    nextPage: null,
    previousPage: null,
  };
}

describe("mergeSearchPages (review M7)", () => {
  test("flattens pages in order and marks favorites from the local set", () => {
    const rows = mergeSearchPages([page([1, 2]), page([3])], new Set([2, 3]));
    expect(
      rows.map((row) => [row.exercise.wgerExerciseId, row.isFavorite]),
    ).toEqual([
      [1, false],
      [2, true],
      [3, true],
    ]);
  });

  test("drops a row repeated across pages", () => {
    const rows = mergeSearchPages([page([1, 2]), page([2, 3])], new Set());
    expect(rows.map((row) => row.exercise.wgerExerciseId)).toEqual([1, 2, 3]);
  });

  test("doesn't copy or mutate the cached exercises", () => {
    const cached = page([5]);
    const [row] = mergeSearchPages([cached], new Set([5]));
    expect(row.exercise).toBe(cached.items[0]);
    expect(cached.items[0]).not.toHaveProperty("isFavorite");
  });
});

const OPTIONS: Record<
  "categoryIds" | "equipmentIds" | "muscleIds",
  ExerciseFilterOption[]
> = {
  categoryIds: [{ id: 11, name: "Chest" }],
  equipmentIds: [{ id: 1, name: "Barbell" }],
  muscleIds: [{ id: 10, name: "Quads" }],
};

describe("activeFilterChips", () => {
  test("one chip per selected id, categories first, in pick order", () => {
    expect(
      activeFilterChips(
        state({ muscleIds: [10], equipmentIds: [1], categoryIds: [11] }),
        OPTIONS,
      ),
    ).toEqual([
      { key: "categoryIds-11", filter: "categoryIds", id: 11, label: "Chest" },
      {
        key: "equipmentIds-1",
        filter: "equipmentIds",
        id: 1,
        label: "Barbell",
      },
      { key: "muscleIds-10", filter: "muscleIds", id: 10, label: "Quads" },
    ]);
  });

  test("an id the options don't know gets the filter's generic label", () => {
    expect(
      activeFilterChips(state({ muscleIds: [99] }), OPTIONS).map(
        (chip) => chip.label,
      ),
    ).toEqual(["Muscle"]);
  });

  test("no filters, no chips", () => {
    expect(activeFilterChips(state(), OPTIONS)).toEqual([]);
  });
});
