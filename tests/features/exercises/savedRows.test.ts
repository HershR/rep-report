import type { Exercise } from "@/features/exercises/types";
import {
  savedExerciseRows,
  savedListCount,
  savedTemplateRows,
} from "@/features/exercises/utils/savedRows";
import type { WorkoutTemplate } from "@/features/templates/types";

const bench = { id: "e-1", name: "Bench" } as Exercise;
const push = { id: "t-1", name: "Push" } as WorkoutTemplate;

describe("savedExerciseRows", () => {
  test("loading, then error, then empty, before any content", () => {
    expect(
      savedExerciseRows({
        items: [bench],
        isLoading: true,
        error: new Error(),
      }),
    ).toEqual([{ key: "exercises-loading", kind: "loading" }]);
    expect(
      savedExerciseRows({ items: [], isLoading: false, error: new Error() }),
    ).toEqual([
      {
        key: "exercises-error",
        kind: "error",
        message: "Could not load saved exercises.",
      },
    ]);
    expect(
      savedExerciseRows({ items: [], isLoading: false, error: null }),
    ).toMatchObject([{ key: "exercises-empty", kind: "empty" }]);
  });

  test("one row per saved exercise", () => {
    expect(
      savedExerciseRows({ items: [bench], isLoading: false, error: null }),
    ).toEqual([{ key: "exercise-e-1", kind: "exercise", exercise: bench }]);
  });
});

describe("savedTemplateRows", () => {
  test("one row per template, or the list's state", () => {
    expect(
      savedTemplateRows({ items: [push], isLoading: false, error: null }),
    ).toEqual([{ key: "template-t-1", kind: "template", template: push }]);
    expect(
      savedTemplateRows({ items: [], isLoading: false, error: new Error() }),
    ).toMatchObject([{ kind: "error", message: "Could not load templates." }]);
  });
});

describe("savedListCount", () => {
  test("a count only once the list has loaded", () => {
    expect(
      savedListCount({ items: [bench], isLoading: false, error: null }),
    ).toBe(1);
    expect(
      savedListCount({ items: [], isLoading: true, error: null }),
    ).toBeUndefined();
    expect(
      savedListCount({ items: [], isLoading: false, error: new Error() }),
    ).toBeUndefined();
  });
});
