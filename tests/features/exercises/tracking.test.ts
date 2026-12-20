import { TRACKING_TYPES } from "@/db/schema";
import {
  isDurationTracked,
  resolveTrackingType,
  TRACKING_TYPE_OPTIONS,
  trackingTypeForCategory,
} from "@/features/exercises/tracking";

describe("trackingTypeForCategory", () => {
  test.each(["Cardio", "cardio", " CARDIO "])(
    "%p is tracked by duration",
    (category) => {
      expect(trackingTypeForCategory(category)).toBe("duration_distance");
    },
  );

  // Review H2: the name no longer matters, so these stay weight × reps.
  test.each([null, undefined, "", "Back", "Abs", "Chest", "Cardio circuit"])(
    "%p is tracked by weight and reps",
    (category) => {
      expect(trackingTypeForCategory(category)).toBe("weight_reps");
    },
  );
});

test("isDurationTracked", () => {
  expect(isDurationTracked("duration_distance")).toBe(true);
  expect(isDurationTracked("weight_reps")).toBe(false);
});

describe("resolveTrackingType (review H2 picker)", () => {
  test("follows the category until the user picks", () => {
    expect(resolveTrackingType("Cardio", null)).toBe("duration_distance");
    expect(resolveTrackingType("Back", null)).toBe("weight_reps");
    expect(resolveTrackingType("", null)).toBe("weight_reps");
  });

  test("an explicit pick wins over the category", () => {
    expect(resolveTrackingType("Cardio", "weight_reps")).toBe("weight_reps");
    expect(resolveTrackingType("Legs", "duration_distance")).toBe(
      "duration_distance",
    );
  });

  test("the picker offers every tracking type once", () => {
    expect(TRACKING_TYPE_OPTIONS.map((option) => option.value).sort()).toEqual(
      [...TRACKING_TYPES].sort(),
    );
  });
});
